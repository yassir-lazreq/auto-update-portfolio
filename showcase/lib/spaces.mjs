/**
 * Hugging Face Spaces client.
 *
 * Thin wrapper over `@huggingface/hub` plus the parts that package only exposes
 * as low-level calls: waiting for a build, and deciding whether the app is
 * actually serving. Nothing here executes repository code — the build happens
 * on Hugging Face infrastructure.
 */
import { commit, createRepo, listSpaces, spaceInfo, whoAmI, HubApiError } from "@huggingface/hub";
import { HF_APP_PORT } from "./detect.mjs";

export const SPACE_URL = "https://huggingface.co/spaces";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Space names are lowercase alphanumerics with dashes, max 64 chars. */
export function spaceSlug(repoName) {
  return repoName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function spaceId(namespace, repoName) {
  return `${namespace}/${spaceSlug(repoName)}`;
}

/** Token identity: namespace, and whether the account can create Docker Spaces. */
export async function hfIdentity(token) {
  const me = await whoAmI({ accessToken: token });
  return {
    name: me.name,
    type: me.type,
    isPro: Boolean(me.isPro),
    orgs: (me.orgs ?? []).map((org) => org.name),
  };
}

/** Every Space owned by the account, with runtime state. */
export async function listOwnedSpaces(namespace, token) {
  const spaces = [];
  for await (const space of listSpaces({
    search: { owner: namespace },
    additionalFields: ["runtime", "subdomain", "private"],
    accessToken: token,
  })) {
    spaces.push(space);
  }
  return spaces;
}

/** Number of Spaces that consume the free ZeroGPU allowance. */
export function zeroGpuUsage(spaces) {
  return spaces.filter(
    (space) =>
      space.sdk === "gradio" || space.runtime?.hardware?.requested === "zero-a10g"
  ).length;
}

function isNotFound(error) {
  return error instanceof HubApiError && error.statusCode === 404;
}

/**
 * Reuse the Space when it already exists, create it otherwise. Creation is the
 * only step that needs a paid plan for Docker Spaces; re-pushing to an existing
 * Space is always allowed.
 */
export async function ensureSpace({ id, token, sdk, hardware, visibility }) {
  try {
    const info = await spaceInfo({
      name: id,
      additionalFields: ["private", "subdomain"],
      accessToken: token,
    });
    return {
      created: false,
      private: Boolean(info.private),
      subdomain: info.subdomain ?? null,
    };
  } catch (error) {
    if (!isNotFound(error)) throw error;
  }

  await createRepo({
    repo: { type: "space", name: id },
    accessToken: token,
    visibility,
    sdk,
    ...(hardware ? { hardware } : {}),
  });

  return { created: true, private: visibility === "private", subdomain: null };
}

/** Push the generated file set to the Space repository. */
export async function pushSpaceFiles({ id, token, files, title }) {
  const operations = files.map((file) => ({
    operation: "addOrUpdate",
    path: file.path,
    content: new Blob([file.content]),
  }));

  return commit({
    repo: { type: "space", name: id },
    accessToken: token,
    title: title ?? "Deploy from portfolio showcase",
    operations,
    maxFolderDepth: 12,
  });
}

/** Current runtime state of a Space. */
export async function getSpaceState(id, token) {
  const info = await spaceInfo({
    name: id,
    additionalFields: ["runtime", "private", "subdomain", "sha"],
    accessToken: token,
  });
  return {
    stage: info.runtime?.stage ?? null,
    error: info.runtime?.errorMessage ?? null,
    private: Boolean(info.private),
    subdomain: info.subdomain ?? null,
    sha: info.sha ?? null,
  };
}

/** Stages after which polling is pointless. */
const TERMINAL = new Set(["RUNNING", "BUILD_ERROR", "RUNTIME_ERROR", "CONFIG_ERROR", "NO_APP_FILE"]);

/**
 * Poll until the build reaches a terminal stage or the deadline passes.
 * A timeout is not an error: the next run simply re-checks the Space.
 */
export async function waitForSpace({
  id,
  token,
  timeoutMs = 15 * 60 * 1000,
  intervalMs = 10_000,
  onTick = () => {},
}) {
  const deadline = Date.now() + timeoutMs;
  let state = await getSpaceState(id, token).catch(() => null);

  while (state && !TERMINAL.has(state.stage) && Date.now() < deadline) {
    onTick(state);
    await sleep(intervalMs);
    state = await getSpaceState(id, token).catch(() => state);
  }

  return state;
}

export function spaceAppUrl({ subdomain, id }) {
  const slug = subdomain ?? id.replace("/", "-");
  return `https://${slug}.hf.space`;
}

/**
 * Verify the app actually serves before it is linked from the portfolio.
 *
 * A Space can report RUNNING while the container is still booting, and a broken
 * app can return 200 with an error page. Both are retried/rejected here so the
 * portfolio never links a dead demo.
 */
export async function smokeCheck(url, { timeoutMs = 120_000, intervalMs = 5_000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last = { ok: false, reason: "unreachable" };

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(20_000),
        headers: { "User-Agent": "showcase-deployer" },
      });

      if (response.status === 503 || response.status === 502 || response.status === 504) {
        last = { ok: false, reason: `http_${response.status}` };
        await sleep(intervalMs);
        continue;
      }
      if (response.status >= 400) {
        return { ok: false, reason: `http_${response.status}`, status: response.status };
      }

      const text = (await response.text()).slice(0, 8_000);
      if (/<title>\s*space is (building|starting|sleeping)/i.test(text) || /is not running yet/i.test(text)) {
        last = { ok: false, reason: "starting" };
        await sleep(intervalMs);
        continue;
      }
      if (/(runtime|build|config) error/i.test(text)) {
        return { ok: false, reason: "error_page", status: response.status };
      }

      return { ok: true, status: response.status };
    } catch {
      last = { ok: false, reason: "unreachable" };
      await sleep(intervalMs);
    }
  }

  return last;
}

/* ── file generation ─────────────────────────────────────────────────── */

function stripFrontmatter(text) {
  if (!text) return "";
  const match = text.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  return match ? text.slice(match[0].length) : text;
}

function truncate(text, length) {
  const value = (text ?? "").replace(/\s+/g, " ").trim();
  return value.length <= length ? value : `${value.slice(0, length - 1).trimEnd()}…`;
}

function yamlString(value) {
  return JSON.stringify(String(value));
}

/** Dockerfile for frameworks that need the Docker SDK (paid plan). */
export function buildDockerfile(verdict) {
  const tools = verdict.nativeBuild
    ? "RUN apt-get update && apt-get install -y --no-install-recommends build-essential curl git \\\n    && rm -rf /var/lib/apt/lists/*\n\n"
    : "";

  return `FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \\
    PYTHONUNBUFFERED=1 \\
    PIP_NO_CACHE_DIR=1 \\
    HF_HOME=/tmp/huggingface \\
    GRADIO_ANALYTICS_ENABLED=False

WORKDIR /app

${tools}COPY requirements.txt ./requirements.txt
RUN pip install --no-cache-dir --upgrade pip \\
    && pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE ${HF_APP_PORT}

CMD ${JSON.stringify(["sh", "-c", verdict.command])}
`;
}

/** Requirements file used when the repository has none (pyproject-only). */
export function buildRequirements(verdict) {
  return `${verdict.dependencies.map((dep) => dep.name).join("\n")}\n`;
}

/**
 * Space card + Dockerfile/requirements.
 *
 * The README frontmatter is what configures the Space; the body keeps the
 * repository's own README so the Space page is not a blank shell.
 */
export function buildSpaceFiles({
  repo,
  verdict,
  requirementsText,
  readmeText,
  license,
  commitSha,
}) {
  const appFile = verdict.entrypoint;
  const frontmatter = [
    "---",
    `title: ${yamlString(truncate(repo.name, 60))}`,
    `emoji: ${verdict.framework === "gradio" ? "🤗" : "🚀"}`,
    "colorFrom: indigo",
    "colorTo: purple",
    `sdk: ${verdict.sdk}`,
    ...(verdict.sdk === "gradio" ? [`app_file: ${appFile}`] : [`app_port: ${HF_APP_PORT}`]),
    "pinned: false",
    ...(license ? [`license: ${license}`] : []),
    `short_description: ${yamlString(truncate(repo.description ?? `Automated demo of ${repo.name}`, 60))}`,
    "---",
    "",
  ].join("\n");

  const provenance = [
    "",
    "---",
    "",
    `_Deployed automatically from [${repo.owner}/${repo.name}](${repo.url}) at \`${(commitSha ?? "").slice(0, 7)}\` by the portfolio showcase pipeline._`,
    "",
  ].join("\n");

  const files = [
    {
      path: "README.md",
      content: `${frontmatter}${stripFrontmatter(readmeText).trim()}\n${provenance}`,
    },
    {
      path: "requirements.txt",
      content: requirementsText ?? buildRequirements(verdict),
    },
  ];

  if (verdict.sdk === "docker") {
    files.push({ path: "Dockerfile", content: buildDockerfile(verdict) });
  }

  return files;
}
