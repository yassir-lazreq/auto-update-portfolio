/**
 * README parsing: images worth mirroring, and links that might be a live demo.
 *
 * Both are heuristics, so every candidate carries a score and the reason it
 * scored. Nothing is trusted until it is fetched and validated downstream.
 */

const IMAGE_MD = /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g;
const IMAGE_HTML = /<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi;
const LINK_MD = /(?<!!)\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g;
const LINK_BARE = /\bhttps?:\/\/[^\s<>)"'\]}]+/g;

const DEMO_HOSTS = [
  { test: /\.github\.io$/i, weight: 4 },
  { test: /\.vercel\.app$/i, weight: 5 },
  { test: /\.netlify\.app$/i, weight: 5 },
  { test: /\.pages\.dev$/i, weight: 5 },
  { test: /\.streamlit\.app$/i, weight: 6 },
  { test: /\.hf\.space$/i, weight: 6 },
  { test: /\.onrender\.com$/i, weight: 5 },
  { test: /\.herokuapp\.com$/i, weight: 4 },
  { test: /\.railway\.app$/i, weight: 5 },
  { test: /\.fly\.dev$/i, weight: 5 },
  { test: /\.web\.app$/i, weight: 4 },
  { test: /\.firebaseapp\.com$/i, weight: 4 },
  { test: /\.surge\.sh$/i, weight: 4 },
  { test: /\.glitch\.me$/i, weight: 3 },
  { test: /\.pythonanywhere\.com$/i, weight: 3 },
  { test: /\.azurewebsites\.net$/i, weight: 3 },
  { test: /\.run\.app$/i, weight: 3 },
];

const BAD_IMAGE_HOSTS = [
  "shields.io",
  "badgen.net",
  "badge.fury.io",
  "travis-ci.org",
  "travis-ci.com",
  "codecov.io",
  "coveralls.io",
  "circleci.com",
  "app.codacy.com",
  "api.codacy.com",
  "snyk.io",
  "deepsource.io",
  "scrutinizer-ci.com",
  "goreportcard.com",
  "readthedocs.org",
  "visitor-badge",
  "komarev.com",
  "hits.sh",
  "profile-counter",
  "img.buymeacoffee.com",
  "ko-fi.com",
  "opencollective.com",
];

const BAD_NAME = /(badge|badges|logo|logos|icon|icons|favicon|avatar|sprite|banner|shield|profile[-_]?counter|visitor)/i;
const GOOD_NAME = /(screenshot|screen[-_]?shot|capture|preview|demo|dashboard|interface|app|ui|home|accueil|result|resultat)/i;

function stripCode(text) {
  return text
    .replace(/```[\s\S]*?```/g, "")
    .replace(/~~~[\s\S]*?~~~/g, "")
    .replace(/`[^`\n]*`/g, "");
}

function isBadImageUrl(raw) {
  const lower = raw.toLowerCase();
  if (lower.startsWith("data:")) return true;
  if (BAD_IMAGE_HOSTS.some((host) => lower.includes(host))) return true;
  if (/(^|\/)badge[-_.]?/i.test(lower)) return true;
  return BAD_NAME.test(lower);
}

function resolveUrl(raw, baseUrl) {
  try {
    return new URL(raw, baseUrl).toString();
  } catch {
    return null;
  }
}

export function readmeBaseUrl(owner, repo, branch, readmePath = "README.md") {
  const dir = readmePath.includes("/") ? readmePath.slice(0, readmePath.lastIndexOf("/") + 1) : "";
  return `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${dir}`;
}

/**
 * Extract image candidates from README markdown.
 * Returns them best-first, relative URLs already resolved against raw.githubusercontent.
 */
export function extractReadmeImages(text, baseUrl) {
  if (!text) return [];
  const cleaned = stripCode(text);
  const seen = new Set();
  const candidates = [];

  const push = (rawSrc, alt) => {
    if (!rawSrc) return;
    const src = rawSrc.trim();
    if (!src || isBadImageUrl(src)) return;
    const absolute = resolveUrl(src, baseUrl);
    if (!absolute) return;
    let parsed;
    try {
      parsed = new URL(absolute);
    } catch {
      return;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return;
    const key = absolute.split("#")[0];
    if (seen.has(key)) return;
    seen.add(key);

    let score = 0;
    const path = `${parsed.pathname}${parsed.search}`.toLowerCase();
    if (GOOD_NAME.test(path)) score += 4;
    if (BAD_NAME.test(path)) score -= 10;
    if (path.endsWith(".png")) score += 2;
    else if (path.endsWith(".webp")) score += 2;
    else if (path.endsWith(".jpg") || path.endsWith(".jpeg")) score += 1;
    else if (path.endsWith(".gif")) score += 1;
    else if (path.endsWith(".svg")) score -= 20;
    if (/(screenshot|demo|preview|capture|docs|assets|images|img)/i.test(path)) score += 1;
    if (parsed.hostname !== "raw.githubusercontent.com") score -= 1;
    if (alt && GOOD_NAME.test(alt)) score += 1;

    candidates.push({ url: absolute, alt: alt?.trim() || "", score, sourceUrl: absolute });
  };

  for (const match of cleaned.matchAll(IMAGE_MD)) push(match[2], match[1]);
  for (const match of cleaned.matchAll(IMAGE_HTML)) push(match[1], "");

  return candidates.sort((a, b) => b.score - a.score);
}

function hostWeight(url) {
  const host = url.hostname.toLowerCase();
  for (const rule of DEMO_HOSTS) {
    if (rule.test.test(host)) return rule.weight;
  }
  return 0;
}

function looksLikeAsset(url) {
  const path = url.pathname.toLowerCase();
  return /\.(png|jpe?g|gif|svg|webp|ico|css|js|json|xml|txt|md|zip|pdf)$/.test(path);
}

/**
 * Collect live-demo candidates from the homepage field, a verified deployment,
 * and README links.
 * Returns a de-duplicated list, best-first, with the reason for each score.
 */
export function findDemoCandidates({ homepage, text, repoName, owner, extra = [] }) {
  const seen = new Map();

  const add = (rawUrl, source, extraScore = 0, { trustedSource = false, verified = false } = {}) => {
    if (!rawUrl) return;
    let url;
    try {
      url = new URL(rawUrl);
    } catch {
      return;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return;

    const host = url.hostname.toLowerCase();
    if (host === "github.com" || host.endsWith(".github.com")) return;
    if (host === "raw.githubusercontent.com" || host.endsWith("githubusercontent.com")) return;
    if (host === "user-images.githubusercontent.com") return;
    if (host.endsWith("shields.io") || host.endsWith("badgen.net")) return;
    if (looksLikeAsset(url)) return;

    // A demo we deployed ourselves, or one the owner recorded in hosted.json,
    // is trusted regardless of how popular the host is.
    const trusted = trustedSource || source === "homepage";
    const weight = hostWeight(url);
    if (weight === 0 && !trusted) return;

    let score = weight + extraScore;
    if (source === "homepage") score += 10;
    const haystack = `${host}${url.pathname}`.toLowerCase();
    if (repoName && haystack.includes(repoName.toLowerCase())) score += 6;
    if (owner && haystack.includes(owner.toLowerCase())) score += 2;
    if (url.pathname === "/" || url.pathname === "") score += 1;

    const key = `${url.origin}${url.pathname}`.replace(/\/$/, "");
    const existing = seen.get(key);
    if (existing && existing.score >= score) return;
    seen.set(key, { url: url.toString(), score, source, host, verified });
  };

  // A demo we deployed and verified, or one the owner recorded, outranks a
  // README link: it is known to be ours and known to be serving.
  for (const candidate of extra) {
    add(candidate.url, candidate.source ?? "huggingface_space", 20, { trustedSource: true, verified: true });
  }
  add(homepage, "homepage", 0);

  if (text) {
    const cleaned = stripCode(text);
    for (const match of cleaned.matchAll(LINK_MD)) add(match[2], "readme-link", 0);
    for (const match of cleaned.matchAll(LINK_BARE)) {
      const bare = match[0].replace(/[.,;:]+$/, "");
      add(bare, "readme-text", 0);
    }
  }

  return [...seen.values()].sort((a, b) => b.score - a.score);
}
