import { describe, expect, it } from "vitest";
import { TOPIC_LIMIT, inferTopics, mergeTopics, normalizeTopic } from "./topics.mjs";

describe("normalizeTopic", () => {
  it("lowercases, slugifies separators and trims punctuation", () => {
    expect(normalizeTopic("  Machine_Learning  ")).toBe("machine-learning");
    expect(normalizeTopic("C++ / ML!!")).toBe("c-ml");
    expect(normalizeTopic("--Next.js--")).toBe("nextjs");
  });

  it("caps the length at GitHub's limit", () => {
    expect(normalizeTopic("a".repeat(80))).toHaveLength(50);
  });

  it("returns an empty string for unusable input", () => {
    expect(normalizeTopic(null)).toBe("");
    expect(normalizeTopic("   ")).toBe("");
    expect(normalizeTopic("!!!")).toBe("");
  });
});

describe("mergeTopics", () => {
  it("preserves existing topics and appends only new inferred ones", () => {
    const result = mergeTopics(["python", "fastapi"], ["fastapi", "docker", "logistics"]);
    expect(result.next).toEqual(["docker", "fastapi", "logistics", "python"]);
    expect(result.added).toEqual(["docker", "logistics"]);
    expect(result.overflow).toEqual([]);
  });

  it("never exceeds the GitHub limit and reports overflow", () => {
    const existing = Array.from({ length: TOPIC_LIMIT - 1 }, (_, i) => `old-${i}`);
    const result = mergeTopics(existing, ["new-a", "new-b", "new-c"]);
    expect(result.next).toHaveLength(TOPIC_LIMIT);
    expect(result.added).toEqual(["new-a"]);
    expect(result.overflow).toEqual(["new-b", "new-c"]);
  });

  it("deduplicates existing and inferred topics after normalization", () => {
    const result = mergeTopics(["Python", "python"], ["PYTHON", "Machine_Learning"]);
    expect(result.next).toEqual(["machine-learning", "python"]);
    expect(result.added).toEqual(["machine-learning"]);
  });
});

describe("inferTopics", () => {
  it("infers language, framework, database and domain topics for a FastAPI app", () => {
    const topics = inferTopics({
      name: "SmartLogi_SDMS_FastAPI",
      owner: "yassir-lazreq",
      description:
        "Smart Delivery Management System — FastAPI backend for parcel logistics, with JWT auth and a chatbot.",
      language: "Python",
      paths: [
        "Dockerfile",
        "alembic.ini",
        "app/main.py",
        "app/core/security.py",
        "README.md",
      ],
      readme:
        "# SmartLogi SDMS\nA FastAPI backend for logistics and parcel tracking using PostgreSQL and SQLAlchemy.\nLLM chatbot powered by Gemini.\n",
      requirements:
        "fastapi==0.115.6\npydantic==2.10.4\nSQLAlchemy==2.0.36\nalembic==1.14.0\npsycopg[binary]==3.2.3\npwdlib[argon2]==0.2.1\npython-jose[cryptography]==3.3.0\n",
    });

    expect(topics).toEqual(
      expect.arrayContaining([
        "alembic",
        "authentication",
        "chatbot",
        "docker",
        "fastapi",
        "gemini",
        "jwt",
        "llm",
        "logistics",
        "postgresql",
        "pydantic",
        "python",
        "sqlalchemy",
      ])
    );
    expect(topics).not.toContain("nextjs");
  });

  it("infers LLM fine-tuning topics from a notebook repository", () => {
    const topics = inferTopics({
      name: "chatbot-service-client-LMM",
      description:
        "Fine-tuning a Qwen2.5-1.5B customer-support chatbot with LoRA and QLoRA.",
      language: "Jupyter Notebook",
      paths: [
        "notebooks/01_data_exploration.ipynb",
        "notebooks/02_evaluation.ipynb",
        "app/streamlit_app.py",
        "app/Dockerfile",
        "requirements.txt",
      ],
      requirements:
        "torch>=2.1\ntransformers>=4.45\npeft>=0.12\nstreamlit\npandas\n",
    });

    expect(topics).toEqual(
      expect.arrayContaining([
        "chatbot",
        "customer-support",
        "docker",
        "fine-tuning",
        "jupyter-notebook",
        "llm",
        "lora",
        "peft",
        "pytorch",
        "python",
        "qlora",
        "streamlit",
        "transformers",
      ])
    );
  });

  it("detects a console C app and contact management from source hints", () => {
    const topics = inferTopics({
      name: "gestion_contact",
      language: "C",
      paths: ["gestion_contact.c"],
      sourceText:
        '#include <stdio.h>\nstruct contact { char nom[50]; };\nint main() { printf("Entrez le nom: "); scanf("%s", nom); return 0; }',
    });

    expect(topics).toEqual(["c", "console-app", "contact-management"]);
  });

  it("detects exercise repositories from file names", () => {
    const topics = inferTopics({
      name: "yassir-sas-2025",
      language: "C",
      paths: ["boucles2/ex14.c", "boucles2/ex15.c"],
    });
    expect(topics).toEqual(["c", "exercises"]);
  });

  it("handles the GitHub profile README repository without scanning its skill badges", () => {
    const topics = inferTopics({
      name: "yassir-lazreq",
      owner: "yassir-lazreq",
      description: "Data Science & Machine Learning Student · Python · ML · Data Engineering",
      paths: [".github/workflows/activity.yml", ".github/workflows/stats.yml", "README.md"],
      readme: "Badges: React, Laravel, Docker, Kubernetes, Rust, Go",
    });

    expect(topics).toEqual([
      "data-engineering",
      "data-science",
      "github-actions",
      "github-profile",
      "machine-learning",
      "python",
    ]);
  });

  it("prefers TypeScript over incidental JavaScript config files", () => {
    const topics = inferTopics({
      name: "my-app",
      paths: ["src/index.tsx", "vite.config.js", "package.json"],
      packageJson: JSON.stringify({
        dependencies: { react: "^19.0.0", next: "^16.0.0" },
        devDependencies: { typescript: "^5.0.0", vite: "^7.0.0", tailwindcss: "^4.0.0" },
      }),
    });

    expect(topics).toEqual(
      expect.arrayContaining(["nextjs", "react", "tailwindcss", "typescript", "vite"])
    );
    expect(topics).not.toContain("javascript");
  });

  it("infers PHP/Laravel and extension topics from manifests and files", () => {
    const topics = inferTopics({
      name: "Brigade-API",
      paths: ["artisan", "composer.json", "app/Models/Restaurant.php", "routes/api.php"],
      composerJson: JSON.stringify({
        require: { "php": "^8.2", "laravel/framework": "^11.0" },
      }),
      packageJson: JSON.stringify({ devDependencies: { tailwindcss: "^4.0.0", vite: "^7.0.0" } }),
    });

    expect(topics).toEqual(
      expect.arrayContaining(["laravel", "php", "tailwindcss", "vite", "javascript"])
    );
  });

  it("detects a browser extension manifest", () => {
    const topics = inferTopics({
      name: "extension_save_movies",
      language: "TypeScript",
      paths: ["manifest.json", "src/background.ts"],
      manifestJson: JSON.stringify({ manifest_version: 3, name: "Save Movies" }),
      description: "Chrome extension that remembers video position",
    });

    expect(topics).toEqual(
      expect.arrayContaining(["browser-extension", "chrome-extension", "manifest-v3", "typescript"])
    );
  });

  it("returns an empty list for an unknown empty repository", () => {
    expect(inferTopics({ name: "empty-repo", paths: [] })).toEqual([]);
  });
});
