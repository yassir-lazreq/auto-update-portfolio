/**
 * File-presence classification.
 *
 * Deliberately deterministic: no LLM, no network beyond the file list it is
 * given. The type only drives metadata and the demo/README fallback choice —
 * the capture priority is the same for every class.
 */

const WEB_DEPS = [
  "next",
  "vite",
  "react",
  "react-dom",
  "vue",
  "nuxt",
  "svelte",
  "@sveltejs/kit",
  "astro",
  "remix",
  "@remix-run/react",
  "gatsby",
  "angular",
  "@angular/core",
  "ember-source",
  "solid-js",
  "@builder.io/qwik",
];

const PY_APP_DEPS = ["streamlit", "gradio", "dash", "panel", "nicegui", "flet"];

function rootFiles(paths) {
  return new Set(paths.filter((p) => !p.includes("/")));
}

function hasExtension(paths, ext) {
  return paths.some((p) => p.toLowerCase().endsWith(ext));
}

function parsePackageDeps(text) {
  if (!text) return [];
  try {
    const pkg = JSON.parse(text);
    return [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
      ...Object.keys(pkg.peerDependencies ?? {}),
    ];
  } catch {
    return [];
  }
}

function parsePythonDeps(text) {
  if (!text) return [];
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/#.*$/, "").trim().toLowerCase())
    .filter(Boolean)
    .map((line) => line.split(/[=<>!~\[; ]/)[0]);
}

/**
 * @param {{paths: string[], packageJson?: string|null, requirements?: string|null, pyproject?: string|null}} input
 */
export function classifyRepo({ paths, packageJson, requirements, pyproject }) {
  const files = rootFiles(paths);
  const all = paths.map((p) => p.toLowerCase());

  const hasStreamlitEntry =
    files.has("streamlit_app.py") ||
    files.has("app.py") ||
    files.has("main.py") ||
    all.some((p) => p.endsWith("streamlit_app.py"));

  const pyDeps = [...parsePythonDeps(requirements), ...parsePythonDeps(pyproject)];
  const pyFramework = PY_APP_DEPS.find((dep) => pyDeps.some((d) => d === dep || d.startsWith(`${dep}-`)));

  if (hasStreamlitEntry && pyFramework) {
    return { type: "ml_app", evidence: `python entry + ${pyFramework}` };
  }

  if (files.has("package.json")) {
    const deps = parsePackageDeps(packageJson);
    const framework = WEB_DEPS.find((dep) => deps.includes(dep));
    if (framework) return { type: "web_app", evidence: `package.json + ${framework}` };
  }

  if (files.has("index.html") || [...files].some((f) => f.toLowerCase().endsWith(".html"))) {
    return { type: "static_web", evidence: "html entry at repository root" };
  }

  if (hasExtension(all, ".ipynb")) {
    return { type: "notebook", evidence: "notebook files" };
  }

  if (files.has("dockerfile") || files.has("docker-compose.yml") || files.has("docker-compose.yaml") || files.has("compose.yml")) {
    return { type: "container", evidence: "container definition" };
  }

  if (files.has("package.json")) {
    return { type: "web_app", evidence: "package.json without a recognised framework" };
  }

  if (hasExtension(all, ".py")) {
    return { type: "python", evidence: "python sources" };
  }

  return { type: "other", evidence: "no recognised entry point" };
}
