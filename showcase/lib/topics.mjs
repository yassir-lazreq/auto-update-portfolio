/**
 * Deterministic GitHub topic inference.
 *
 * Pure and side-effect free: it takes repository metadata plus the text of its
 * manifests/README/source excerpt and returns lowercase kebab-case topics.
 * No network, no LLM, no filesystem access — so it is cheap to test and safe to
 * run over every repository on every scheduled sync.
 *
 * The rule set is intentionally conservative and only ever ADDS missing topics;
 * `mergeTopics` preserves whatever topics already exist on GitHub.
 */
import { collectDependencies } from "./detect.mjs";

export const TOPIC_LIMIT = 20;
export const TOPIC_MAX_LENGTH = 50;

const LANGUAGE_TOPICS = {
  "c": "c",
  "c++": "cpp",
  "c#": "csharp",
  "python": "python",
  "jupyter notebook": "jupyter-notebook",
  "javascript": "javascript",
  "typescript": "typescript",
  "php": "php",
  "html": "html",
  "css": "css",
  "scss": "sass",
  "sass": "sass",
  "blade": "laravel",
  "shell": "shell",
  "powershell": "powershell",
  "java": "java",
  "kotlin": "kotlin",
  "go": "go",
  "rust": "rust",
  "ruby": "ruby",
  "dart": "dart",
  "swift": "swift",
  "r": "r",
  "sql": "sql",
  "dockerfile": "docker",
  "vue": "vue",
  "svelte": "svelte",
};

const EXTENSION_TOPICS = {
  ".py": "python",
  ".ipynb": "jupyter-notebook",
  ".js": "javascript",
  ".jsx": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".ts": "typescript",
  ".tsx": "typescript",
  ".php": "php",
  ".c": "c",
  ".h": "c",
  ".cpp": "cpp",
  ".cc": "cpp",
  ".hpp": "cpp",
  ".cs": "csharp",
  ".java": "java",
  ".kt": "kotlin",
  ".go": "go",
  ".rs": "rust",
  ".rb": "ruby",
  ".dart": "dart",
  ".swift": "swift",
  ".sql": "sql",
  ".sh": "shell",
  ".ps1": "powershell",
  ".html": "html",
  ".htm": "html",
  ".css": "css",
  ".scss": "sass",
  ".sass": "sass",
  ".vue": "vue",
  ".svelte": "svelte",
  ".r": "r",
  ".tf": "terraform",
};

const IGNORED_PATH_SEGMENTS = new Set([
  "node_modules",
  ".next",
  "dist",
  "build",
  "coverage",
  "vendor",
  "venv",
  ".venv",
  "__pycache__",
  ".git",
]);

const NODE_DEP_TOPICS = {
  "next": "nextjs",
  "react": "react",
  "vue": "vue",
  "nuxt": "nuxt",
  "svelte": "svelte",
  "@sveltejs/kit": "sveltekit",
  "astro": "astro",
  "vite": "vite",
  "tailwindcss": "tailwindcss",
  "@tailwindcss/postcss": "tailwindcss",
  "@tailwindcss/vite": "tailwindcss",
  "typescript": "typescript",
  "express": "express",
  "fastify": "fastify",
  "mongoose": "mongodb",
  "pg": "postgresql",
  "mysql2": "mysql",
  "better-sqlite3": "sqlite",
  "prisma": "prisma",
  "@prisma/client": "prisma",
  "three": "threejs",
  "electron": "electron",
};

const PYTHON_DEP_TOPICS = {
  "fastapi": "fastapi",
  "streamlit": "streamlit",
  "gradio": "gradio",
  "flask": "flask",
  "django": "django",
  "pandas": "pandas",
  "numpy": "numpy",
  "scikit-learn": "scikit-learn",
  "scipy": "scipy",
  "torch": "pytorch",
  "torchvision": "pytorch",
  "tensorflow": "tensorflow",
  "keras": "keras",
  "transformers": "transformers",
  "peft": "peft",
  "huggingface-hub": "huggingface",
  "huggingface_hub": "huggingface",
  "vllm": "vllm",
  "openai": "openai",
  "langchain": "langchain",
  "sentence-transformers": "sentence-transformers",
  "opencv-python": "opencv",
  "opencv-python-headless": "opencv",
  "opencv-contrib-python": "opencv",
  "pillow": "pillow",
  "matplotlib": "matplotlib",
  "seaborn": "seaborn",
  "plotly": "plotly",
  "sqlalchemy": "sqlalchemy",
  "alembic": "alembic",
  "pydantic": "pydantic",
  "pydantic-settings": "pydantic",
  "psycopg": "postgresql",
  "psycopg2": "postgresql",
  "psycopg2-binary": "postgresql",
  "asyncpg": "postgresql",
  "pymongo": "mongodb",
  "redis": "redis",
  "mysqlclient": "mysql",
  "pymysql": "mysql",
  "airflow": "airflow",
  "apache-airflow": "airflow",
  "dbt-core": "dbt",
  "prefect": "prefect",
  "dagster": "dagster",
  "xgboost": "xgboost",
  "lightgbm": "lightgbm",
  "catboost": "catboost",
  "nltk": "nltk",
  "spacy": "spacy",
  "ultralytics": "yolo",
  "yolov8": "yolo",
  "yolov5": "yolo",
  "python-jose": "jwt",
  "pyjwt": "jwt",
  "passlib": "authentication",
  "pwdlib": "authentication",
  "bcrypt": "authentication",
  "celery": "celery",
  "scrapy": "web-scraping",
  "beautifulsoup4": "web-scraping",
};

const COMPOSER_DEP_TOPICS = {
  "laravel/framework": "laravel",
  "livewire/livewire": "livewire",
};

/**
 * Keyword rules applied to repo name/description/README/manifest descriptions.
 * Only match when the project actually mentions the concept — no guessing from
 * a single generic word like "app" or "student".
 */
const TEXT_RULES = [
  ["python", /\bpython\b/],
  ["streamlit", /\bstreamlit\b/],
  ["fastapi", /\bfastapi\b/],
  ["flask", /\bflask\b/],
  ["django", /\bdjango\b/],
  ["gradio", /\bgradio\b/],
  ["laravel", /\blaravel\b/],
  ["livewire", /\blivewire\b/],
  ["nextjs", /\bnext\.?js\b/],
  ["react", /\breact(?:\.js)?\b/],
  ["vue", /\bvue(?:\.js)?\b/],
  ["tailwindcss", /\btailwind(?:\s*css)?\b/],
  ["typescript", /\btypescript\b/],
  ["pytorch", /\bpytorch\b|\btorch\b/],
  ["tensorflow", /\btensorflow\b/],
  ["scikit-learn", /\bscikit[- ]learn\b|\bsklearn\b/],
  ["pandas", /\bpandas\b/],
  ["numpy", /\bnumpy\b/],
  ["docker", /\bdocker\b/],
  ["kubernetes", /\bkubernetes\b|\bk8s\b/],
  ["postgresql", /\bpostgres(?:ql)?\b/],
  ["mysql", /\bmysql\b/],
  ["mongodb", /\bmongodb\b|\bmongo\b/],
  ["sqlite", /\bsqlite\b/],
  ["redis", /\bredis\b/],
  ["rest-api", /\brest(?:\s|-)?api\b|\brestful\b|\bapi endpoints?\b/],
  ["graphql", /\bgraphql\b/],
  ["authentication", /\bauthentication\b|\buser auth\b/],
  ["jwt", /\bjwt\b/],
  ["websocket", /\bwebsockets?\b|\bsocket\.io\b/],
  ["machine-learning", /\bmachine learning\b|\bml model\b/],
  ["deep-learning", /\bdeep learning\b|\bneural networks?\b/],
  ["nlp", /\bnatural language processing\b|\bnlp\b|\btext classification\b|\bsentiment analysis\b/],
  ["computer-vision", /\bcomputer vision\b|\bimage classification\b|\bobject detection\b|\bimage segmentation\b/],
  ["data-science", /\bdata science\b|\bdata scientist\b/],
  ["data-engineering", /\bdata engineering\b|\bdata engineer\b/],
  ["data-analysis", /\bdata analysis\b|\bexploratory data analysis\b|\beda\b/],
  ["data-pipeline", /\bdata pipelines?\b/],
  ["etl", /\betl\b/],
  ["airflow", /\bairflow\b/],
  ["fine-tuning", /\bfine[- ]?tuning\b|\bfinetun(?:e|ed|ing)\b/],
  ["lora", /\blora\b/],
  ["qlora", /\bqlora\b/],
  ["llm", /\bllms?\b|\blarge language models?\b|\b(?:qwen|llama|mistral|gemma|gpt|claude)[\w.-]*/],
  ["chatbot", /\bchat\s?bots?\b|\bconversational (?:ai|assistant|agent)\b/],
  ["customer-support", /\bcustomer[- ]support\b/],
  ["rag", /\bretrieval[- ]augmented\b|\brag\b/],
  ["vllm", /\bvllm\b/],
  ["huggingface", /\bhugging\s?face\b/],
  ["openai", /\bopenai\b/],
  ["gemini", /\bgemini\b/],
  ["prompt-engineering", /\bprompt engineering\b/],
  ["logistics", /\blogistics\b|\bparcel\b|\bshipment\b|\bdelivery management\b|\bdelivery tracking\b/],
  ["weather", /\bweather\b|\bmeteo\b|\bmétéo\b|\bforecast\b/],
  ["healthcare", /\bhealthcare\b|\bmedical\b|\bpatient\b|\bclinic\b|\bhospital\b/],
  ["medical-imaging", /\bmedical imaging\b|\bmri\b|\bct scan\b|\bx-ray\b/],
  ["education", /\beducation\b|\bschool\b|\buniversity\b|\be-learning\b/],
  ["quiz", /\bquiz(?:zes)?\b/],
  ["game", /\bgame\b|\btic[- ]tac[- ]toe\b|\bhangman\b/],
  ["calculator", /\bcalculator\b|\bcalculatrice\b/],
  ["portfolio", /\bportfolio\b/],
  ["website", /\bwebsite\b|\bweb site\b/],
  ["blog", /\bblog\b/],
  ["dashboard", /\bdashboard\b/],
  ["automation", /\bautomation\b/],
  ["cli", /\bcommand[- ]line\b|\bcli\b/],
  ["web-scraping", /\bweb scrap(?:ing|er)\b|\bscraper\b|\bcrawler\b/],
  ["e-commerce", /\be-?commerce\b/],
  ["banking", /\bbanking\b|\bbank (?:app|application|system)\b/],
  ["movies", /\bmovies?\b|\btmdb\b|\bfilm\b/],
  ["food", /\bfood\b|\brecipes?\b|\brestaurant\b|\bmeal\b/],
  ["real-estate", /\breal estate\b|\bhouse prices?\b|\bimmobilier\b/],
  ["task-manager", /\btask manager\b|\bkanban\b|\bto-?do\b/],
  ["hackathon", /\bhackathon\b/],
  ["browser-extension", /\bbrowser extension\b/],
  ["chrome-extension", /\bchrome extension\b/],
  ["manifest-v3", /\bmanifest v3\b/],
  ["github-api", /\bgithub api\b/],
  ["git", /\bgit\b/],
  ["console-app", /\bconsole (?:app|application)\b/],
  ["contact-management", /\bcontact[- ]management\b|\bgestion[- ]contacts?\b/],
  ["student-management", /\bstudent (?:management|records?|information system)\b/],
];

/** One-line source-code rules — used only when a repo has no README/description. */
function addSourceHints(code, add) {
  if (!code) return;
  if (/\bint\s+main\s*\(/.test(code) && /\b(?:printf|scanf|puts|getchar|fgets)\s*\(/.test(code)) {
    add("console-app");
  }
  if (/\bcontacts?\b/.test(code)) add("contact-management");
  if (/\bchat\s?bot\b/.test(code)) add("chatbot");
  if (/\b(?:etudiant|étudiant|student)\b/.test(code) && /\b(?:cours|course|struct)\b/.test(code)) {
    add("student-management");
  }
  if (/\b(?:attempts?|guess|deviner)\b/.test(code) && /\b(?:word|mot)\b/.test(code)) {
    add("word-game");
  }
}

export function normalizeTopic(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, TOPIC_MAX_LENGTH)
    .replace(/-+$/g, "");
}

/**
 * Union existing topics with inferred ones, preserving existing topics first.
 * GitHub enforces a 20-topic limit, so extras are reported as `overflow`.
 */
export function mergeTopics(existing, inferred, { limit = TOPIC_LIMIT } = {}) {
  const seen = new Set();
  const current = [];
  for (const raw of existing ?? []) {
    const topic = normalizeTopic(raw);
    if (!topic || seen.has(topic)) continue;
    seen.add(topic);
    current.push(topic);
  }

  const added = [];
  const overflow = [];
  for (const raw of inferred ?? []) {
    const topic = normalizeTopic(raw);
    if (!topic || seen.has(topic)) continue;
    seen.add(topic);
    if (current.length + added.length >= limit) {
      overflow.push(topic);
      continue;
    }
    added.push(topic);
  }

  return {
    next: [...current, ...added].sort(),
    added: added.sort(),
    overflow: overflow.sort(),
  };
}

function parseJson(text) {
  if (!text) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function cleanPaths(paths) {
  return (Array.isArray(paths) ? paths : [])
    .filter((p) => typeof p === "string" && p.length > 0)
    .filter((p) => {
      const parts = p.toLowerCase().split("/");
      return !parts.some((part) => IGNORED_PATH_SEGMENTS.has(part));
    });
}

function hasExercisePaths(lowerPaths) {
  let matches = 0;
  for (const p of lowerPaths) {
    const parts = p.split("/");
    const base = parts[parts.length - 1] ?? "";
    const dirs = parts.slice(0, -1);
    const fileMatch =
      /^(?:ex(?:ercise|ercice)?|challenge)[ _-]?\d+\.[a-z0-9]+$/i.test(base) ||
      /^(?:boucles?|conditions?)[ _-]?\d*$/.test(dirs.join("/"));
    if (fileMatch) matches++;
    if (matches >= 2) return true;
  }
  return false;
}

/**
 * @param {object} input
 * @param {string} input.name
 * @param {string|null} [input.owner]
 * @param {string|null} [input.description]
 * @param {string|null} [input.language]
 * @param {string[]} [input.paths]
 * @param {string|null} [input.readme]
 * @param {string|null} [input.sourceText]
 * @param {string|null} [input.packageJson]
 * @param {string|null} [input.requirements]
 * @param {string|null} [input.pyproject]
 * @param {string|null} [input.composerJson]
 * @param {string|null} [input.manifestJson]
 * @returns {string[]}
 */
export function inferTopics(input = {}) {
  const {
    name = "",
    owner = null,
    description = null,
    language = null,
    paths = [],
    readme = null,
    sourceText = null,
    packageJson = null,
    requirements = null,
    pyproject = null,
    composerJson = null,
    manifestJson = null,
  } = input;

  const topics = new Set();
  const add = (value) => {
    const topic = normalizeTopic(value);
    if (topic) topics.add(topic);
  };

  const profileRepo = Boolean(owner && name && name.toLowerCase() === owner.toLowerCase());
  if (profileRepo) add("github-profile");

  const cleanedPaths = cleanPaths(paths);
  const lowerPaths = cleanedPaths.map((p) => p.toLowerCase());

  if (language) {
    const mapped = LANGUAGE_TOPICS[String(language).toLowerCase()];
    if (mapped) add(mapped);
  }

  for (const p of lowerPaths) {
    const base = p.split("/").pop() ?? "";
    const dot = base.lastIndexOf(".");
    const ext = dot > 0 ? base.slice(dot) : "";
    if (EXTENSION_TOPICS[ext]) add(EXTENSION_TOPICS[ext]);
  }
  // A TypeScript repo usually has a few plain .js config files too; don't tag
  // it as JavaScript just because of those.
  if (topics.has("typescript")) topics.delete("javascript");

  if (lowerPaths.some((p) => /(^|\/)dockerfile$/i.test(p) || /(^|\/)docker-compose\.ya?ml$/i.test(p))) {
    add("docker");
  }
  if (lowerPaths.some((p) => p.startsWith(".github/workflows/"))) add("github-actions");
  if (lowerPaths.includes("alembic.ini")) add("alembic");
  if (lowerPaths.some((p) => /^next\.config\./.test(p))) add("nextjs");
  if (lowerPaths.some((p) => /^vite\.config\./.test(p))) add("vite");
  if (lowerPaths.some((p) => /^tailwind\.config\./.test(p))) add("tailwindcss");
  if (lowerPaths.includes("tsconfig.json")) add("typescript");
  if (lowerPaths.includes("artisan")) {
    add("laravel");
    add("php");
  }
  if (lowerPaths.includes("manage.py")) add("django");
  if (lowerPaths.includes("cargo.toml")) add("rust");
  if (lowerPaths.includes("go.mod")) add("go");
  if (lowerPaths.includes("pubspec.yaml")) {
    add("flutter");
    add("dart");
  }
  if (lowerPaths.some((p) => p.endsWith(".sql"))) add("sql");
  if (hasExercisePaths(lowerPaths)) add("exercises");

  const pkg = parseJson(packageJson);
  if (pkg) {
    const deps = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
      ...Object.keys(pkg.peerDependencies ?? {}),
    ];
    for (const dep of deps) {
      if (NODE_DEP_TOPICS[dep]) add(NODE_DEP_TOPICS[dep]);
    }
    if (!topics.has("typescript")) add("javascript");
  }

  if (requirements || pyproject) {
    add("python");
    for (const dep of collectDependencies({ requirements, pyproject })) {
      if (PYTHON_DEP_TOPICS[dep.name]) add(PYTHON_DEP_TOPICS[dep.name]);
    }
  }

  const composer = parseJson(composerJson);
  if (composer) {
    add("php");
    const deps = [
      ...Object.keys(composer.require ?? {}),
      ...Object.keys(composer["require-dev"] ?? {}),
    ];
    for (const dep of deps) {
      if (COMPOSER_DEP_TOPICS[dep]) add(COMPOSER_DEP_TOPICS[dep]);
    }
  }

  const manifest = parseJson(manifestJson);
  if (manifest && manifest.manifest_version) {
    add("browser-extension");
    if (Number(manifest.manifest_version) === 3) add("manifest-v3");
  }

  const keywordSource = [
    name,
    description,
    profileRepo ? "" : readme,
    pkg?.description,
    composer?.description,
    manifest?.description,
  ]
    .filter((part) => typeof part === "string" && part.trim().length > 0)
    .join("\n")
    .toLowerCase()
    .replace(/[_/]+/g, " ");

  if (keywordSource) {
    for (const [topic, pattern] of TEXT_RULES) {
      if (pattern.test(keywordSource)) add(topic);
    }
  }

  if (sourceText) addSourceHints(String(sourceText).toLowerCase(), add);

  return [...topics].sort();
}
