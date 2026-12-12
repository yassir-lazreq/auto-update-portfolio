/**
 * Deployment suitability analysis.
 *
 * Pure and deterministic: it takes a file list plus the contents of a few
 * candidate entry files and decides whether the repository can be built into a
 * Hugging Face Space. No network, no filesystem access, no code execution.
 *
 * The detector is deliberately conservative. A false positive publishes a
 * broken app under the owner's name, so anything ambiguous is a blocker and
 * the reason is recorded instead of guessed.
 */

/** Port every Hugging Face Space app must listen on. */
export const HF_APP_PORT = 7860;

/** Repository size cap (GitHub reports KB). Keeps uploads and builds sane. */
export const MAX_REPO_MB = 250;

/** Per-file and total upload caps. */
export const MAX_FILE_MB = 100;
export const MAX_UPLOAD_MB = 250;

/**
 * Frameworks we can build a deterministic launch command for.
 *
 * `paidPlan` mirrors Hugging Face's rules: Gradio Spaces can run on the free
 * ZeroGPU allowance, while Docker Spaces (Streamlit, FastAPI, Flask, Dash)
 * require a PRO plan on personal accounts.
 */
export const FRAMEWORKS = {
  gradio: { deps: ["gradio"], sdk: "gradio", paidPlan: false },
  streamlit: { deps: ["streamlit"], sdk: "docker", paidPlan: true },
  fastapi: { deps: ["fastapi"], sdk: "docker", paidPlan: true },
  flask: { deps: ["flask"], sdk: "docker", paidPlan: true },
  dash: { deps: ["dash"], sdk: "docker", paidPlan: true, unsupported: true },
};

/** Dependencies that make a build heavy but are still allowed (warned). */
const HEAVY_DEPS = [
  "torch",
  "torchvision",
  "torchaudio",
  "tensorflow",
  "keras",
  "jax",
  "jaxlib",
  "transformers",
  "diffusers",
  "sentence-transformers",
  "accelerate",
  "xgboost",
  "lightgbm",
  "catboost",
  "onnxruntime",
  "onnxruntime-gpu",
  "opencv-python",
  "opencv-python-headless",
  "spacy",
];

/** Packages normally needing a compiler / system headers at install time. */
const NATIVE_BUILD_HINTS = [
  "pycocotools",
  "insightface",
  "faiss-cpu",
  "faiss-gpu",
  "dlib",
  "basemap",
  "pyaudio",
  "psycopg2",
  "mysqlclient",
  "rasterio",
  "cartopy",
];

/** Committed files that must never be uploaded to a public Space. */
const SECRET_FILE_PATTERNS = [
  /^\.env$/i,
  /^\.env\.(?!example$|sample$|template$)/i,
  /(^|\/)id_rsa$/i,
  /(^|\/)id_ed25519$/i,
  /\.pem$/i,
  /\.p12$/i,
  /\.pfx$/i,
  /(^|\/)credentials\.json$/i,
  /(^|\/)secrets?\.json$/i,
  /(^|\/)\.npmrc$/i,
  /(^|\/)\.pypirc$/i,
];

const ENTRY_PRIORITY = [
  "streamlit_app.py",
  "app.py",
  "main.py",
  "demo.py",
  "gradio_app.py",
  "run.py",
  "server.py",
  "ui.py",
];

/** Environment variables the Space platform provides itself. */
const PLATFORM_ENV = new Set([
  "SPACE_ID",
  "SPACE_HOST",
  "SPACE_AUTHOR_NAME",
  "SPACE_REPO_NAME",
  "SPACE_TITLE",
  "HF_SPACE_ID",
  "HF_SPACE_HOST",
  "HF_SPACE_OWNER",
  "HF_SPACE_REPO_NAME",
  "HF_SPACE_TITLE",
  "HF_SPACE_SUBDOMAIN",
  "HF_SPACE_FLAVOR",
  "HF_HOME",
  "PYTHONUNBUFFERED",
  "PYTHONDONTWRITEBYTECODE",
  "PORT",
]);

const MODULE_SKIP = /^(setup|conftest|manage|wsgi|asgi|fabfile)\.py$/i;
const MODULE_SKIP_DIR = /^(tests?|docs?|examples?|scripts?|notebooks?|\.github|node_modules|venv|\.venv)\//i;

/**
 * Candidate entry files, best-first. The deployer fetches only this short list
 * instead of every Python file in the repository.
 */
export function rankEntryPaths(paths) {
  return paths
    .filter((p) => /\.py$/i.test(p))
    .filter((p) => p.split("/").length <= 3)
    .filter((p) => !MODULE_SKIP.test(p.split("/").pop()) && !MODULE_SKIP_DIR.test(p))
    .map((p) => {
      const base = p.split("/").pop().toLowerCase();
      const index = ENTRY_PRIORITY.indexOf(base);
      const depth = p.split("/").length - 1;
      return { path: p, score: (index === -1 ? 0 : 100 - index) - depth * 2 };
    })
    .sort((a, b) => b.score - a.score)
    .map((item) => item.path);
}

function stripComment(line) {
  return line.replace(/(^|\s)#.*$/, "").trim();
}

/** Normalise one requirement line down to its distribution name. */
export function requirementName(line) {
  const cleaned = stripComment(line);
  if (!cleaned || cleaned.startsWith("-")) return null;
  const name = cleaned.split(/[<>=!~\[;,\s]/)[0].trim().toLowerCase();
  if (!name || name.includes("/") || name.endsWith(".txt")) return null;
  return name;
}

/** Parse requirements.txt / pip-style dependency lists. */
export function parseRequirements(text) {
  if (!text) return [];
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const name = requirementName(raw);
    if (!name) continue;
    out.push({
      name,
      pinned: /(===|==|~=|>=|<=|!=|>|<)/.test(stripComment(raw)),
      line: stripComment(raw),
    });
  }
  return out;
}

/** Slice the contents of a TOML array, respecting quotes and nested brackets. */
function extractTomlArray(text, key) {
  const match = new RegExp(`\\b${key}\\s*=\\s*\\[`).exec(text);
  if (!match) return null;
  const start = match.index + match[0].length;
  let depth = 1;
  let quote = null;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (quote) {
      if (char === "\\") i++;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "[") {
      depth++;
    } else if (char === "]") {
      depth--;
      if (depth === 0) return text.slice(start, i);
    }
  }
  return null;
}

/** Raw lines of one exact `[section]` (not a nested `[section.sub]`). */
function tomlSection(text, name) {
  let active = false;
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const header = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if (header) {
      active = header[1].trim() === name;
      continue;
    }
    if (active) out.push(line);
  }
  return out.join("\n");
}

/** Parse dependencies from pyproject.toml (PEP 621 and Poetry layouts). */
export function parsePyproject(text) {
  if (!text) return [];
  const lines = [];

  const dependencies = extractTomlArray(tomlSection(text, "project"), "dependencies");
  if (dependencies) {
    for (const match of dependencies.matchAll(/["']([^"']+)["']/g)) lines.push(match[1]);
  }

  const poetryIndex = text.indexOf("[tool.poetry.dependencies]");
  if (poetryIndex !== -1) {
    const block = text.slice(poetryIndex).split(/\n(?=\[)/)[0];
    for (const line of block.split(/\r?\n/).slice(1)) {
      const match = line.match(/^([A-Za-z0-9_.-]+)\s*=/);
      if (match && match[1].toLowerCase() !== "python") lines.push(line);
    }
  }

  return lines
    .map((line) => {
      const name = requirementName(line) ?? (line.match(/^([A-Za-z0-9_.-]+)/) ?? [])[1];
      if (!name) return null;
      return {
        name: name.toLowerCase(),
        pinned: /(===|==|~=|>=|<=|!=|>|<)/.test(line) || /\{"?version"?\s*=/.test(line),
        line: stripComment(line),
      };
    })
    .filter(Boolean);
}

/** Unique dependency set from every manifest we could read. */
export function collectDependencies({ requirements, pyproject }) {
  const merged = new Map();
  for (const dep of [...parseRequirements(requirements), ...parsePyproject(pyproject)]) {
    const existing = merged.get(dep.name);
    if (!existing) merged.set(dep.name, dep);
    else if (dep.pinned && !existing.pinned) merged.set(dep.name, dep);
  }
  return [...merged.values()];
}

/**
 * Pick the framework from declared dependencies. Order is by specificity:
 * a repo that lists both gradio and streamlit is a Gradio app far more often.
 */
export function detectFramework(deps) {
  const names = new Set(deps.map((dep) => dep.name));
  for (const key of ["gradio", "streamlit", "fastapi", "flask", "dash"]) {
    if (FRAMEWORKS[key].deps.some((dep) => names.has(dep))) {
      return { framework: key, ...FRAMEWORKS[key] };
    }
  }
  return null;
}

/** True when the file looks like a runnable entry point for the framework. */
function entryScore(path, text, framework) {
  const base = path.split("/").pop().toLowerCase();
  let score = 0;
  const index = ENTRY_PRIORITY.indexOf(base);
  if (index !== -1) score += 40 - index * 3;
  if (path.split("/").length === 1) score += 6;
  if (!text) return score;

  if (framework === "gradio") {
    if (/\.launch\s*\(/.test(text)) score += 60;
    if (/\bgr\.(Interface|Blocks|ChatInterface)\s*\(/.test(text)) score += 20;
    if (/import\s+gradio/i.test(text)) score += 10;
  } else if (framework === "streamlit") {
    if (/\bst\./.test(text)) score += 40;
    if (/import\s+streamlit/i.test(text)) score += 20;
  } else if (framework === "fastapi") {
    if (/^\s*\w+\s*=\s*FastAPI\s*\(/m.test(text)) score += 40;
    if (/from\s+fastapi\s+import/i.test(text)) score += 10;
  } else if (framework === "flask") {
    if (/^\s*\w+\s*=\s*Flask\s*\(/m.test(text)) score += 40;
    if (/from\s+flask\s+import/i.test(text)) score += 10;
  } else if (framework === "dash") {
    if (/^\s*\w+\s*=\s*Dash\s*\(/m.test(text)) score += 40;
  }
  return score;
}

/** Module path uvicorn/flask expect: `app/main.py` -> `app.main`. */
export function moduleName(filePath) {
  const withoutExt = filePath.replace(/\.py$/i, "");
  const parts = withoutExt.split("/");
  if (parts[parts.length - 1] === "__init__") parts.pop();
  return parts.join(".");
}

/** The variable a FastAPI/Flask/Dash app is bound to. */
export function appVariable(text, framework) {
  const ctor = framework === "fastapi" ? "FastAPI" : framework === "flask" ? "Flask" : "Dash";
  const match = text?.match(new RegExp(`^\\s*([A-Za-z_]\\w*)\\s*=\\s*${ctor}\\s*\\(`, "m"));
  return match?.[1] ?? "app";
}

/** Entry file, chosen by name and by what it actually does. */
export function selectEntrypoint(entryFiles, framework) {
  let best = null;
  for (const file of entryFiles) {
    const score = entryScore(file.path, file.text, framework);
    if (!best || score > best.score) best = { ...file, score };
  }
  return best;
}

/** Environment variables the app reads without a fallback. */
export function requiredEnvVars(text) {
  const found = new Set();
  if (!text) return [];
  for (const match of text.matchAll(/os\.environ\[\s*["']([A-Z][A-Z0-9_]*)["']\s*\]/g)) {
    found.add(match[1]);
  }
  for (const match of text.matchAll(/os\.getenv\(\s*["']([A-Z][A-Z0-9_]*)["']\s*\)/g)) {
    found.add(match[1]);
  }
  return [...found].filter((name) => !PLATFORM_ENV.has(name));
}

/** The exact command the container runs. */
export function launchCommand({ framework, entrypoint, appVar }) {
  switch (framework) {
    case "streamlit":
      return `streamlit run ${entrypoint} --server.port ${HF_APP_PORT} --server.address 0.0.0.0 --server.headless true --browser.gatherUsageStats false`;
    case "fastapi":
      return `uvicorn ${moduleName(entrypoint)}:${appVar} --host 0.0.0.0 --port ${HF_APP_PORT}`;
    case "flask":
      return `flask --app ${moduleName(entrypoint)} run --host 0.0.0.0 --port ${HF_APP_PORT}`;
    case "gradio":
      return `python ${entrypoint}`;
    default:
      return null;
  }
}

/**
 * @param {object} input
 * @param {{sizeKb?: number}} input.repo
 * @param {string[]} input.paths       every file path in the repository
 * @param {string|null} input.requirements
 * @param {string|null} input.pyproject
 * @param {Array<{path: string, text: string|null}>} input.entryFiles
 */
export function analyzeRepo({ repo, paths, requirements, pyproject, entryFiles = [] }) {
  const blockers = [];
  const warnings = [];
  const checks = {};

  const lowerPaths = paths.map((p) => p.toLowerCase());
  const sizeMb = (repo?.sizeKb ?? 0) / 1024;
  const hasPython = lowerPaths.some((p) => p.endsWith(".py"));
  const hasNotebook = lowerPaths.some((p) => p.endsWith(".ipynb"));

  checks.python = hasPython;
  checks.repoSize = sizeMb <= MAX_REPO_MB;
  if (!hasPython) {
    blockers.push(
      hasNotebook
        ? { code: "notebook_only", message: "Only notebooks found; a deployable app entry point is required." }
        : { code: "not_python", message: "No Python sources found." }
    );
  }
  if (!checks.repoSize) {
    blockers.push({
      code: "repo_too_large",
      message: `Repository is ${Math.round(sizeMb)} MB; the limit is ${MAX_REPO_MB} MB.`,
    });
  }

  const secretHit = paths.find((p) => SECRET_FILE_PATTERNS.some((pattern) => pattern.test(p)));
  checks.secrets = !secretHit;
  if (secretHit) {
    blockers.push({
      code: "committed_secrets",
      message: `Refusing to upload ${secretHit} to a public Space.`,
    });
  }

  checks.license = lowerPaths.some((p) => /^licen[cs]e(\.|$)/.test(p));
  if (!checks.license) {
    warnings.push({ code: "no_license", message: "No LICENSE file; the Space shows no license badge." });
  }

  const deps = collectDependencies({ requirements, pyproject });
  checks.dependencies = deps.length > 0;
  if (!checks.dependencies) {
    blockers.push({
      code: "no_dependencies",
      message: "No requirements.txt or pyproject.toml dependencies to install.",
    });
  }

  const detected = detectFramework(deps);
  checks.framework = Boolean(detected);
  if (!detected) {
    blockers.push({
      code: "no_framework",
      message: "No supported Python app framework (gradio, streamlit, fastapi, flask, dash).",
    });
  }
  if (detected?.unsupported) {
    blockers.push({ code: "unsupported_framework", message: `${detected.framework} is not supported yet.` });
  }

  const entry = detected ? selectEntrypoint(entryFiles, detected.framework) : null;

  // Only trust an entry point that actually looks like one. A file named app.py
  // with no framework usage would start, do nothing, and time out.
  const usableEntry =
    entry &&
    (detected.framework === "streamlit"
      ? /\bst\.|import\s+streamlit/i.test(entry.text ?? "")
      : detected.framework === "gradio"
        ? /\.launch\s*\(/.test(entry.text ?? "")
        : new RegExp(`\\b${detected.framework === "fastapi" ? "FastAPI" : detected.framework === "flask" ? "Flask" : "Dash"}\\s*\\(`).test(
            entry.text ?? ""
          ));

  checks.entrypoint = Boolean(usableEntry);
  if (detected && !usableEntry) {
    blockers.push(
      detected.framework === "gradio"
        ? { code: "no_launch_call", message: "Gradio app found no `.launch()` call in any entry file." }
        : { code: "no_entrypoint", message: `No ${detected.framework} entry point could be identified.` }
    );
  }

  const envRequired = usableEntry ? requiredEnvVars(entry.text) : [];
  checks.config = envRequired.length === 0;
  if (envRequired.length) {
    blockers.push({
      code: "needs_config",
      message: `App requires unset environment variables (${envRequired.join(", ")}); secrets are never auto-provisioned.`,
    });
  }

  const heavy = deps.filter((dep) => HEAVY_DEPS.includes(dep.name)).map((dep) => dep.name);
  const unpinned = deps.filter((dep) => !dep.pinned).map((dep) => dep.name);
  checks.reproducible = unpinned.length === 0;
  if (unpinned.length) {
    warnings.push({
      code: "unpinned_dependencies",
      message: `${unpinned.length} unpinned dependencies (${unpinned.slice(0, 5).join(", ")}${unpinned.length > 5 ? ", …" : ""}); builds can drift.`,
    });
  }
  if (heavy.length) {
    warnings.push({
      code: "heavy_dependencies",
      message: `Heavy dependencies (${heavy.join(", ")}); first build will take a while.`,
    });
  }

  const framework = detected?.framework ?? null;
  const appVar = framework && usableEntry ? appVariable(entry.text, framework) : null;
  const command =
    framework && usableEntry
      ? launchCommand({ framework, entrypoint: entry.path, appVar })
      : null;

  return {
    deployable: blockers.length === 0,
    framework,
    sdk: detected?.sdk ?? null,
    requiresPaidPlan: Boolean(detected?.paidPlan),
    entrypoint: usableEntry ? entry.path : null,
    appVar,
    command,
    dependencies: deps.map((dep) => ({ name: dep.name, pinned: dep.pinned })),
    heavy,
    unpinned,
    envRequired,
    nativeBuild: deps.some((dep) => NATIVE_BUILD_HINTS.includes(dep.name)),
    sizeMb: Math.round(sizeMb),
    blockers,
    warnings,
    checks,
  };
}
