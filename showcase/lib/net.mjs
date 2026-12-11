/**
 * Network guardrails.
 *
 * Every outbound URL in this pipeline is untrusted input (README links,
 * homepage fields, redirects). Before fetching anything we require http(s),
 * resolve the hostname, and reject loopback / private / link-local targets.
 *
 * This also protects the machine running the pipeline (and, in CI, the
 * runner's metadata endpoint).
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const BLOCKED_HOSTS = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
]);

const MAX_REDIRECTS = 4;

function ipv4ToInt(ip) {
  return ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function isPrivateIPv4(ip) {
  const n = ipv4ToInt(ip);
  const inRange = (base, bits) => {
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (n & mask) === (ipv4ToInt(base) & mask);
  };
  return (
    inRange("0.0.0.0", 8) ||
    inRange("10.0.0.0", 8) ||
    inRange("100.64.0.0", 10) ||
    inRange("127.0.0.0", 8) ||
    inRange("169.254.0.0", 16) ||
    inRange("172.16.0.0", 12) ||
    inRange("192.0.0.0", 24) ||
    inRange("192.0.2.0", 24) ||
    inRange("192.168.0.0", 16) ||
    inRange("198.18.0.0", 15) ||
    inRange("198.51.100.0", 24) ||
    inRange("203.0.113.0", 24) ||
    inRange("224.0.0.0", 4) ||
    inRange("240.0.0.0", 4)
  );
}

function isPrivateIPv6(ip) {
  const normalized = ip.toLowerCase().split("%")[0];
  if (normalized === "::1" || normalized === "::") return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // fc00::/7
  if (normalized.startsWith("fe8") || normalized.startsWith("fe9") ||
      normalized.startsWith("fea") || normalized.startsWith("feb")) return true; // fe80::/10
  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice("::ffff:".length);
    if (isIP(mapped) === 4) return isPrivateIPv4(mapped);
  }
  return false;
}

export function isPrivateAddress(address) {
  const version = isIP(address);
  if (version === 4) return isPrivateIPv4(address);
  if (version === 6) return isPrivateIPv6(address);
  return true;
}

export class BlockedUrlError extends Error {
  constructor(reason) {
    super(`blocked URL: ${reason}`);
    this.name = "BlockedUrlError";
  }
}

/**
 * Validate a URL and confirm every resolved address is public.
 * Returns the parsed URL.
 */
export async function assertPublicUrl(input, { allowPrivate = false } = {}) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new BlockedUrlError("not a valid absolute URL");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new BlockedUrlError(`unsupported protocol ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new BlockedUrlError("credentials in URL");
  }

  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!hostname || hostname.includes("\0")) throw new BlockedUrlError("empty hostname");
  if (BLOCKED_HOSTS.has(hostname)) throw new BlockedUrlError(`blocked host ${hostname}`);
  if (hostname.endsWith(".localhost") || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new BlockedUrlError(`blocked host ${hostname}`);
  }

  // A literal IP is checked directly; hostnames are resolved first.
  if (isIP(hostname)) {
    if (!allowPrivate && isPrivateAddress(hostname)) {
      throw new BlockedUrlError(`private address ${hostname}`);
    }
    return url;
  }

  if (allowPrivate) return url;

  let records;
  try {
    records = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new BlockedUrlError(`DNS lookup failed for ${hostname}`);
  }
  if (!records.length) throw new BlockedUrlError(`no DNS records for ${hostname}`);
  for (const record of records) {
    if (isPrivateAddress(record.address)) {
      throw new BlockedUrlError(`${hostname} resolves to private address ${record.address}`);
    }
  }
  return url;
}

/**
 * Download a URL as bytes with SSRF checks, redirect re-validation,
 * timeout, content-type allow-list and a hard size cap.
 */
export async function safeFetchBuffer(input, options = {}) {
  const {
    maxBytes = 5 * 1024 * 1024,
    timeoutMs = 20_000,
    allowedTypes = null,
    accept = "*/*",
    allowPrivate = false,
  } = options;

  let current = await assertPublicUrl(input, { allowPrivate });

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(current, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; PortfolioShowcase/1.0)",
          Accept: accept,
        },
      });
    } catch (error) {
      clearTimeout(timer);
      throw new Error(`fetch failed for ${current.hostname}: ${error.message}`);
    }
    clearTimeout(timer);

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) throw new Error(`redirect without location from ${current.hostname}`);
      current = await assertPublicUrl(new URL(location, current).toString(), { allowPrivate });
      continue;
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${current.hostname}`);
    }

    const contentType = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (allowedTypes && !allowedTypes.includes(contentType)) {
      throw new Error(`unexpected content-type "${contentType}" from ${current.hostname}`);
    }

    const declared = Number(res.headers.get("content-length") || 0);
    if (declared > maxBytes) {
      throw new Error(`asset too large (${declared} bytes) from ${current.hostname}`);
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.byteLength > maxBytes) {
      throw new Error(`asset too large (${buffer.byteLength} bytes) from ${current.hostname}`);
    }

    return { buffer, contentType, finalUrl: current.toString(), status: res.status };
  }

  throw new Error("too many redirects");
}

/** Lightweight liveness probe. Returns true only on a 2xx HTML response. */
export async function probeUrl(input, { timeoutMs = 15_000 } = {}) {
  let current = await assertPublicUrl(input);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(current, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; PortfolioShowcase/1.0)",
          Accept: "text/html,application/xhtml+xml",
        },
      });
    } catch {
      clearTimeout(timer);
      return { ok: false, reason: "unreachable" };
    }
    clearTimeout(timer);

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return { ok: false, reason: "bad_redirect" };
      try {
        current = await assertPublicUrl(new URL(location, current).toString());
      } catch {
        return { ok: false, reason: "redirect_blocked" };
      }
      continue;
    }

    if (!res.ok) return { ok: false, reason: `http_${res.status}`, status: res.status };
    const type = (res.headers.get("content-type") || "").toLowerCase();
    if (!type.includes("text/html") && !type.includes("application/xhtml")) {
      return { ok: false, reason: `content_type_${type || "unknown"}`, status: res.status };
    }
    return { ok: true, finalUrl: current.toString(), status: res.status };
  }
  return { ok: false, reason: "too_many_redirects" };
}
