/**
 * Free hosting that the pipeline cannot create itself.
 *
 * Streamlit Community Cloud (and a few similar hosts) have no public API to
 * create an app: the owner connects the repository once in their dashboard and
 * the host then rebuilds on every `git push` by itself. Hugging Face, by
 * contrast, is fully automatic but charges for Docker Spaces, which is what a
 * Streamlit app needs — so on the free plan those repositories would stay
 * `blocked` forever.
 *
 * `data/showcase/hosted.json` bridges the two: the owner records a host it
 * already created (`npm run showcase:hosted claim`), the capture pipeline links
 * and screenshots it, and the deployer stops trying to build a Space for it.
 * Every run re-probes the URL, so a deleted app drops out of the site instead
 * of linking a 404.
 *
 * The file is committed and hand-reviewable on purpose: it is a claim about
 * something the pipeline cannot verify at creation time, and the CLI records
 * when it was claimed and when it was last seen serving.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./env.mjs";
import { probePage } from "./net.mjs";

export const HOSTED_PATH = path.join(DATA_DIR, "hosted.json");
export const HOSTED_SCHEMA_VERSION = 1;

/**
 * `source` is what ends up in the manifest as `demo_source`, so the site can
 * say where the demo lives. `suffix` is the host the provider serves apps on —
 * it is how a pasted URL is checked against the provider the owner picked.
 */
export const PROVIDERS = {
  "streamlit-cloud": {
    label: "Streamlit Community Cloud",
    source: "streamlit_cloud",
    suffix: "streamlit.app",
    // The public URL answers with a 303 to Streamlit's auth endpoint, which sets
    // a cookie and bounces back — painful to replay outside a browser. The app's
    // own asset root answers directly: 200 when the app exists, 404 when not.
    healthPath: "/~/+/",
  },
  render: { label: "Render", source: "render", suffix: "onrender.com" },
  koyeb: { label: "Koyeb", source: "koyeb", suffix: "koyeb.app" },
  "cloud-run": { label: "Google Cloud Run", source: "cloud_run", suffix: "run.app" },
  "fly-io": { label: "Fly.io", source: "fly_io", suffix: "fly.dev" },
  railway: { label: "Railway", source: "railway", suffix: "up.railway.app" },
  custom: { label: "Custom host", source: "hosted", suffix: null },
};

/** States a re-probe can produce. `dead` entries are not linked from the site. */
export const HOSTED_STATES = ["live", "asleep", "dead"];

export function emptyHosted() {
  return {
    schema_version: HOSTED_SCHEMA_VERSION,
    generated_at: null,
    apps: [],
  };
}

export function readHosted() {
  if (!existsSync(HOSTED_PATH)) return null;
  try {
    const parsed = JSON.parse(readFileSync(HOSTED_PATH, "utf8"));
    if (!parsed || typeof parsed !== "object") return null;
    if (!Array.isArray(parsed.apps)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeHosted(hosted) {
  mkdirSync(DATA_DIR, { recursive: true });
  const ordered = {
    schema_version: HOSTED_SCHEMA_VERSION,
    generated_at: hosted.generated_at ?? null,
    apps: [...hosted.apps].sort((a, b) => String(a.repo).localeCompare(String(b.repo))),
  };
  writeFileSync(HOSTED_PATH, `${JSON.stringify(ordered, null, 2)}\n`, "utf8");
  return ordered;
}

export function upsertHosted(list, entry) {
  const index = list.findIndex((item) => item.repo === entry.repo);
  if (index === -1) return [...list, entry];
  const next = [...list];
  next[index] = { ...next[index], ...entry };
  return next;
}

export function removeHosted(list, repo) {
  return list.filter((item) => item.repo !== repo);
}

/** True when a claim should be linked from the portfolio right now. */
export function hostedIsLinkable(entry) {
  return Boolean(entry?.url) && entry.state !== "dead";
}

/** repo name -> {url, source, provider} for every linkable claim. */
export function hostedIndex(hosted) {
  const map = new Map();
  for (const entry of hosted?.apps ?? []) {
    if (!entry?.repo || !hostedIsLinkable(entry)) continue;
    const provider = PROVIDERS[entry.provider] ?? PROVIDERS.custom;
    map.set(entry.repo, {
      url: entry.url,
      source: provider.source,
      provider: entry.provider ?? "custom",
    });
  }
  return map;
}

/**
 * True when a cached manifest entry was captured from one of the demos the
 * pipeline can vouch for. A claim that appeared (or changed) since the last run
 * fails this check, so the repository is re-captured instead of keeping an old
 * cover forever. A redirect off the claimed URL still counts.
 */
export function entryMatchesDemos(entry, demos = []) {
  if (!demos.length) return true;

  let seen;
  try {
    seen = new URL(String(entry?.demo_url ?? ""));
  } catch {
    return false;
  }

  return demos.some((demo) => {
    let claimed;
    try {
      claimed = new URL(String(demo?.url ?? ""));
    } catch {
      return false;
    }
    if (seen.origin !== claimed.origin) return false;
    // A redirect below the claimed path still belongs to the same app; a
    // lookalike host (app.streamlit.app.evil.com) never shares the origin.
    const prefix = claimed.pathname.replace(/\/$/, "");
    return seen.pathname === claimed.pathname || seen.pathname.startsWith(`${prefix}/`);
  });
}

/**
 * Validate a URL against the provider that is supposed to serve it.
 * Returns the canonical form (no trailing slash, no fragment) so the ledger and
 * the manifest compare equal.
 */
export function validateHostedUrl(rawUrl, provider = "custom") {
  let url;
  try {
    url = new URL(String(rawUrl ?? "").trim());
  } catch {
    return { ok: false, reason: "not a valid URL" };
  }
  if (url.protocol !== "https:") return { ok: false, reason: "must use https" };
  if (url.username || url.password) return { ok: false, reason: "must not embed credentials" };

  const spec = PROVIDERS[provider];
  if (!spec) {
    return { ok: false, reason: `unknown provider "${provider}" (${Object.keys(PROVIDERS).join(", ")})` };
  }
  if (spec.suffix) {
    const host = url.hostname.toLowerCase();
    if (host !== spec.suffix && !host.endsWith(`.${spec.suffix}`)) {
      return { ok: false, reason: `${spec.label} serves apps on *.${spec.suffix}, not ${host}` };
    }
  }

  url.hash = "";
  url.search = "";
  const canonical = url.pathname === "/" ? url.origin : `${url.origin}${url.pathname}`.replace(/\/$/, "");
  return { ok: true, url: canonical };
}

const ASLEEP_MARKERS =
  /gone to sleep|zzzz|due to inactivity|application loading|is starting|waking up|starting up/i;

/**
 * Map an HTTP response to a state. A sleeping app is not a broken app: Streamlit
 * answers with its "this app has gone to sleep" page (HTTP 200) and wakes on the
 * next visit, and a spun-down container usually answers 502/503 while booting.
 */
export function classifyHostedProbe({ status, body = "" }) {
  if (status === 200) {
    return ASLEEP_MARKERS.test(String(body)) ? "asleep" : "live";
  }
  // Streamlit Cloud answers a sleeping app's asset root (`/~/+/`) with an
  // empty 400; its public URL then shows the wake notice. A deleted app gets a
  // 404 instead, so an empty 400 means "asleep", not "gone".
  if (status === 400 && !String(body).trim()) return "asleep";
  if (status === 502 || status === 503 || status === 504) return "asleep";
  return "dead";
}

/**
 * URLs to try, cheapest first. A provider may answer its public URL with an
 * auth dance that only a browser completes, while its asset root answers the
 * question directly.
 */
export function probeUrlsFor(url, provider = "custom") {
  const spec = PROVIDERS[provider] ?? PROVIDERS.custom;
  const urls = [];
  if (spec.healthPath) urls.push(new URL(spec.healthPath, `${url.replace(/\/$/, "")}/`).toString());
  urls.push(url);
  return urls;
}

/** Fetch a hosted app and report what it answered. Never throws. */
export async function probeHostedApp(url, { provider = "custom", timeoutMs = 20000 } = {}) {
  const started = Date.now();
  let last = { state: "dead", status: 0, title: "", final_url: url, ms: 0 };

  for (const target of probeUrlsFor(url, provider)) {
    const probe = await probePage(target, { timeoutMs });
    if (probe.status === undefined) {
      last = { state: "dead", status: 0, title: "", final_url: url, ms: Date.now() - started, error: probe.reason };
      continue;
    }

    const title = (String(probe.body ?? "").match(/<title[^>]*>([^<]{0,120})/i)?.[1] ?? "").trim();
    const state = classifyHostedProbe({ status: probe.status, body: probe.body });
    last = { state, status: probe.status, title, final_url: url, ms: Date.now() - started };
    if (state !== "dead") return last;
  }

  return last;
}
