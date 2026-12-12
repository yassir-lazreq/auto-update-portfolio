import { describe, expect, it } from "vitest";
import { demoIndex, deploymentStats, indexDeployments, publishedDemoUrl, upsertDeployment } from "./deployments.mjs";
import { buildDockerfile, buildSpaceFiles, spaceSlug } from "./spaces.mjs";

describe("spaceSlug", () => {
  it("lowercases and dashes everything", () => {
    expect(spaceSlug("MediCare_V2.final")).toBe("medicare-v2-final");
    expect(spaceSlug("--Warm_up1--")).toBe("warm-up1");
    expect(spaceSlug("A".repeat(100))).toHaveLength(64);
  });
});

describe("publishedDemoUrl", () => {
  const published = {
    status: "published",
    visibility: "public",
    app_url: "https://user-demo.hf.space",
  };

  it("only links verified public deployments", () => {
    expect(publishedDemoUrl(published)).toBe("https://user-demo.hf.space");
    expect(publishedDemoUrl({ ...published, status: "building" })).toBeNull();
    expect(publishedDemoUrl({ ...published, visibility: "private" })).toBeNull();
    expect(publishedDemoUrl({ ...published, app_url: null })).toBeNull();
    expect(publishedDemoUrl(null)).toBeNull();
  });
});

describe("demoIndex", () => {
  it("maps repo names to verified demo URLs", () => {
    const ledger = {
      deployments: [
        { repo: "a", status: "published", visibility: "public", app_url: "https://a.hf.space" },
        { repo: "b", status: "failed", visibility: "public", app_url: "https://b.hf.space" },
        { repo: "c", status: "running", visibility: "private", app_url: "https://c.hf.space" },
      ],
    };
    const index = demoIndex(ledger);
    expect([...index.keys()]).toEqual(["a"]);
  });
});

describe("indexDeployments / upsertDeployment / stats", () => {
  it("replaces an existing entry instead of duplicating it", () => {
    const list = [
      { repo: "a", status: "blocked", attempts: 1 },
      { repo: "b", status: "published", attempts: 1 },
    ];
    const next = upsertDeployment(list, { repo: "a", status: "published", attempts: 2 });
    expect(next).toHaveLength(2);
    expect(next[0]).toMatchObject({ repo: "a", status: "published", attempts: 2 });

    const indexed = indexDeployments({ deployments: next });
    expect(indexed.get("a").status).toBe("published");

    const stats = deploymentStats({ deployments: next });
    expect(stats).toMatchObject({ total: 2, published: 2, blocked: 0 });
  });
});

describe("buildSpaceFiles", () => {
  const repo = {
    name: "My Demo",
    owner: "owner",
    url: "https://github.com/owner/my-demo",
    description: "A demo of a model",
  };
  const verdict = {
    framework: "gradio",
    sdk: "gradio",
    entrypoint: "app.py",
    command: "python app.py",
    dependencies: [{ name: "gradio", pinned: true }],
    nativeBuild: false,
  };

  it("writes a Gradio Space card with app_file", () => {
    const files = buildSpaceFiles({
      repo,
      verdict,
      requirementsText: "gradio==4.44.0\n",
      readmeText: "---\ntitle: old\n---\n\n# Original readme\n",
      commitSha: "abcdef1234567890",
    });
    const readme = files.find((file) => file.path === "README.md").content;
    expect(readme).toContain("sdk: gradio");
    expect(readme).toContain("app_file: app.py");
    expect(readme).not.toContain("app_port");
    expect(readme).toContain("# Original readme");
    expect(readme).not.toContain("title: old");
    expect(readme).toContain("abcdef1");
    expect(files.some((file) => file.path === "Dockerfile")).toBe(false);
  });

  it("writes a Dockerfile and fixed port for the Docker SDK", () => {
    const files = buildSpaceFiles({
      repo,
      verdict: { ...verdict, framework: "streamlit", sdk: "docker", command: "streamlit run app.py" },
      requirementsText: "streamlit==1.35.0\n",
      readmeText: "# x\n",
      commitSha: "abcdef1234567890",
    });
    const readme = files.find((file) => file.path === "README.md").content;
    const dockerfile = files.find((file) => file.path === "Dockerfile").content;
    expect(readme).toContain("sdk: docker");
    expect(readme).toContain("app_port: 7860");
    expect(dockerfile).toContain("EXPOSE 7860");
    expect(dockerfile).toContain("streamlit run app.py");
  });
});

describe("buildDockerfile", () => {
  it("adds build tools only when needed", () => {
    const plain = buildDockerfile({
      command: "python app.py",
      nativeBuild: false,
      dependencies: [],
    });
    const native = buildDockerfile({
      command: "python app.py",
      nativeBuild: true,
      dependencies: [],
    });
    expect(plain).not.toContain("build-essential");
    expect(native).toContain("build-essential");
  });
});
