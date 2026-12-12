import { describe, expect, it } from "vitest";
import {
  analyzeRepo,
  appVariable,
  collectDependencies,
  detectFramework,
  moduleName,
  parsePyproject,
  parseRequirements,
  rankEntryPaths,
  requiredEnvVars,
} from "./detect.mjs";

const baseRepo = { sizeKb: 1024 };

function analyze(overrides = {}) {
  return analyzeRepo({
    repo: baseRepo,
    paths: ["app.py", "requirements.txt", "README.md", "LICENSE"],
    requirements: "gradio==4.44.0\n",
    pyproject: null,
    entryFiles: [{ path: "app.py", text: "import gradio as gr\n\ndemo = gr.Interface(lambda x: x, 'text', 'text')\ndemo.launch()\n" }],
    ...overrides,
  });
}

describe("parseRequirements", () => {
  it("normalises names, extras and comments", () => {
    const deps = parseRequirements(
      ["# comment", "Gradio[oauth]>=4.0", "torch==2.2.0", "-r other.txt", "requests", ""].join("\n")
    );
    expect(deps.map((dep) => dep.name)).toEqual(["gradio", "torch", "requests"]);
    expect(deps[0].pinned).toBe(true);
    expect(deps[2].pinned).toBe(false);
  });
});

describe("parsePyproject", () => {
  it("reads PEP 621 dependencies", () => {
    const text = '[project]\nname = "demo"\ndependencies = [\n  "fastapi>=0.110",\n  "uvicorn[standard]",\n]\n';
    expect(parsePyproject(text).map((dep) => dep.name)).toEqual(["fastapi", "uvicorn"]);
  });

  it("reads Poetry dependencies and skips python", () => {
    const text = '[tool.poetry.dependencies]\npython = "^3.11"\nstreamlit = "^1.30"\n';
    expect(parsePyproject(text).map((dep) => dep.name)).toEqual(["streamlit"]);
  });

  it("ignores development dependency groups", () => {
    const text = [
      "[project]",
      'name = "demo"',
      'dependencies = ["gradio>=4"]',
      "",
      "[project.optional-dependencies]",
      'dev = ["pytest>=8"]',
      "",
      "[tool.poetry.group.dev.dependencies]",
      'ruff = "^0.5"',
    ].join("\n");
    expect(parsePyproject(text).map((dep) => dep.name)).toEqual(["gradio"]);
  });
});

describe("collectDependencies", () => {
  it("merges manifests and prefers a pinned entry", () => {
    const deps = collectDependencies({
      requirements: "streamlit\npandas==2.2.0\n",
      pyproject: '[project]\ndependencies = ["streamlit==1.35.0"]\n',
    });
    const streamlit = deps.find((dep) => dep.name === "streamlit");
    expect(streamlit.pinned).toBe(true);
    expect(deps).toHaveLength(2);
  });
});

describe("detectFramework", () => {
  it("prefers gradio over streamlit", () => {
    const detected = detectFramework(
      collectDependencies({ requirements: "streamlit\ngradio\n" })
    );
    expect(detected.framework).toBe("gradio");
    expect(detected.paidPlan).toBe(false);
  });

  it("marks streamlit as requiring a paid plan", () => {
    const detected = detectFramework(collectDependencies({ requirements: "streamlit\n" }));
    expect(detected.sdk).toBe("docker");
    expect(detected.paidPlan).toBe(true);
  });
});

describe("moduleName / appVariable", () => {
  it("converts file paths to import paths", () => {
    expect(moduleName("app.py")).toBe("app");
    expect(moduleName("app/main.py")).toBe("app.main");
    expect(moduleName("pkg/__init__.py")).toBe("pkg");
  });

  it("finds the bound app variable", () => {
    expect(appVariable("app = FastAPI()", "fastapi")).toBe("app");
    expect(appVariable("server = FastAPI(title='x')", "fastapi")).toBe("server");
    expect(appVariable("api = Flask(__name__)", "flask")).toBe("api");
    expect(appVariable("", "fastapi")).toBe("app");
  });
});

describe("requiredEnvVars", () => {
  it("ignores fallbacks and platform variables", () => {
    const text = [
      'os.getenv("OPENAI_API_KEY")',
      'os.getenv("MODEL_ID", "default")',
      'os.environ["SPACE_ID"]',
      'os.environ["DATABASE_URL"]',
    ].join("\n");
    expect(requiredEnvVars(text).sort()).toEqual(["DATABASE_URL", "OPENAI_API_KEY"]);
  });
});

describe("rankEntryPaths", () => {
  it("puts app.py first and drops tests and setup scripts", () => {
    const ranked = rankEntryPaths([
      "tests/test_app.py",
      "setup.py",
      "src/train.py",
      "app.py",
      "main.py",
    ]);
    expect(ranked[0]).toBe("app.py");
    expect(ranked).not.toContain("setup.py");
    expect(ranked).not.toContain("tests/test_app.py");
  });
});

describe("analyzeRepo", () => {
  it("accepts a launchable Gradio app", () => {
    const verdict = analyze();
    expect(verdict.deployable).toBe(true);
    expect(verdict.framework).toBe("gradio");
    expect(verdict.sdk).toBe("gradio");
    expect(verdict.requiresPaidPlan).toBe(false);
    expect(verdict.entrypoint).toBe("app.py");
    expect(verdict.command).toBe("python app.py");
  });

  it("rejects a Gradio app that never launches", () => {
    const verdict = analyze({
      entryFiles: [{ path: "app.py", text: "import gradio as gr\n\ndemo = gr.Interface(lambda x: x, 'text', 'text')\n" }],
    });
    expect(verdict.deployable).toBe(false);
    expect(verdict.blockers.map((b) => b.code)).toContain("no_launch_call");
  });

  it("accepts Streamlit and builds a bound command", () => {
    const verdict = analyze({
      paths: ["dashboard.py", "requirements.txt"],
      requirements: "streamlit==1.35.0\n",
      entryFiles: [{ path: "dashboard.py", text: "import streamlit as st\nst.title('hi')\n" }],
    });
    expect(verdict.deployable).toBe(true);
    expect(verdict.sdk).toBe("docker");
    expect(verdict.requiresPaidPlan).toBe(true);
    expect(verdict.command).toContain("streamlit run dashboard.py");
    expect(verdict.command).toContain("--server.port 7860");
  });

  it("builds a uvicorn command for FastAPI", () => {
    const verdict = analyze({
      paths: ["main.py", "requirements.txt"],
      requirements: "fastapi\nuvicorn\n",
      entryFiles: [{ path: "main.py", text: "from fastapi import FastAPI\n\napp = FastAPI()\n" }],
    });
    expect(verdict.command).toBe("uvicorn main:app --host 0.0.0.0 --port 7860");
  });

  it("rejects notebook-only repositories", () => {
    const verdict = analyze({
      paths: ["analysis.ipynb", "requirements.txt"],
      entryFiles: [],
    });
    expect(verdict.deployable).toBe(false);
    expect(verdict.blockers.map((b) => b.code)).toContain("notebook_only");
  });

  it("refuses to publish committed secrets", () => {
    const verdict = analyze({ paths: ["app.py", "requirements.txt", ".env"] });
    expect(verdict.deployable).toBe(false);
    expect(verdict.blockers.map((b) => b.code)).toContain("committed_secrets");
  });

  it("allows a committed .env.example", () => {
    const verdict = analyze({ paths: ["app.py", "requirements.txt", ".env.example"] });
    expect(verdict.blockers.map((b) => b.code)).not.toContain("committed_secrets");
  });

  it("blocks apps that need unset secrets", () => {
    const verdict = analyze({
      entryFiles: [
        {
          path: "app.py",
          text: "import gradio as gr\nimport os\nKEY = os.environ['OPENAI_API_KEY']\ngr.Interface(lambda x: x, 'text', 'text').launch()\n",
        },
      ],
    });
    expect(verdict.deployable).toBe(false);
    expect(verdict.blockers.map((b) => b.code)).toContain("needs_config");
  });

  it("blocks oversized repositories", () => {
    const verdict = analyze({ repo: { sizeKb: 400 * 1024 } });
    expect(verdict.deployable).toBe(false);
    expect(verdict.blockers.map((b) => b.code)).toContain("repo_too_large");
  });

  it("warns about unpinned dependencies", () => {
    const verdict = analyze({ requirements: "gradio\n" });
    expect(verdict.deployable).toBe(true);
    expect(verdict.warnings.map((w) => w.code)).toContain("unpinned_dependencies");
  });

  it("rejects unsupported frameworks", () => {
    const verdict = analyze({
      paths: ["app.py", "requirements.txt"],
      requirements: "dash==2.17.0\n",
      entryFiles: [{ path: "app.py", text: "from dash import Dash\napp = Dash(__name__)\n" }],
    });
    expect(verdict.deployable).toBe(false);
    expect(verdict.blockers.map((b) => b.code)).toContain("unsupported_framework");
  });
});
