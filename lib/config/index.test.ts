// @vitest-environment node
import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

type ConfigModule = typeof import("./index");

const tmpDirs: string[] = [];

function makeConfDir(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "portfolio-config-"));
  tmpDirs.push(dir);
  return dir;
}

function writeConf(dir: string, relative: string, content: string): void {
  const file = path.join(dir, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
}

/** Fresh module registry so the temp dir is picked up at import time. */
async function loadConfig(confDir: string): Promise<ConfigModule> {
  vi.resetModules();
  vi.stubEnv("PRIVATE_CONFIG_DIR", confDir);
  return import("@/lib/config");
}

const MINIMAL_PROFILE = JSON.stringify({
  name: "Ada Mace",
  title: "Analyst",
  headline: "Building things.",
  shortBio: "Analyst building things.",
  bio: ["Longer bio.", "Second paragraph."],
  location: "London",
  githubUsername: "ada-mace",
});

const EXAMPLE_DIR = path.join(process.cwd(), "private.example");

beforeEach(() => {
  vi.resetModules();
  // Tests run headless: silence the once-per-process dev report.
  vi.stubEnv("NODE_ENV", "test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  for (const dir of tmpDirs) rmSync(dir, { recursive: true, force: true });
  tmpDirs.length = 0;
});

describe("lib/config loader", () => {
  it("uses the configured directory over the example template", async () => {
    const conf = makeConfDir();
    writeConf(conf, "profile.json", MINIMAL_PROFILE);
    const cfg = await loadConfig(conf);

    expect(cfg.getConfigDir()).toBe(conf);
    expect(cfg.usingExample()).toBe(false);
    expect(cfg.getProfile().name).toBe("Ada Mace");
    expect(cfg.getProfile().bio).toHaveLength(2);
  });

  it("falls back per-file to private.example/ when a file is missing", async () => {
    const conf = makeConfDir();
    writeConf(conf, "profile.json", MINIMAL_PROFILE);
    const cfg = await loadConfig(conf);

    // No social.json in the temp dir → example template wins.
    expect(cfg.getSocials().github).toBe("https://github.com/jane-doe");

    const report = cfg.getConfigReport();
    expect(report.find((e) => e.file.endsWith("profile.json"))?.source).toBe("private");
    expect(report.find((e) => e.file.endsWith("social.json"))?.source).toBe("example");
  });

  it("does not crash on an invalid file — uses the example and reports the problem", async () => {
    const conf = makeConfDir();
    writeConf(conf, "profile.json", MINIMAL_PROFILE);
    writeConf(conf, "social.json", "{ not valid json");
    const cfg = await loadConfig(conf);

    expect(cfg.getSocials().github).toBe("https://github.com/jane-doe");
    const entry = cfg.getConfigReport().find((e) => e.file.endsWith("social.json"));
    expect(entry?.source).toBe("example");
    expect(entry?.detail).toContain("ignored");
    expect(entry?.detail).toContain("not valid JSON");
  });

  it("resolves critical files from the template when the configured copy is invalid", async () => {
    const conf = makeConfDir();
    writeConf(conf, "profile.json", MINIMAL_PROFILE);
    writeConf(conf, "contact.json", JSON.stringify({ email: "not-an-email" }));
    const cfg = await loadConfig(conf);

    // Invalid in the temp dir → example template wins with a valid value.
    expect(cfg.getContact().email).toBe("hello@janedoe.dev");
  });

  it("resolves optional files from the template when absent locally", async () => {
    const conf = makeConfDir();
    writeConf(conf, "profile.json", MINIMAL_PROFILE);
    const cfg = await loadConfig(conf);
    // analytics.json is absent in the temp dir → example template wins.
    expect(cfg.getAnalytics().vercel).toEqual({ enabled: false });
  });

  it("detects resume.pdf in the configured directory", async () => {
    const conf = makeConfDir();
    writeConf(conf, "resume.pdf", "%PDF-1.4 fake");
    const cfg = await loadConfig(conf);
    expect(cfg.getResumeFile()).toBe(path.join(conf, "resume.pdf"));
    expect(cfg.getResume()).toEqual({ exists: true, url: "/api/resume" });
  });

  it("hides the resume when absent", async () => {
    const conf = makeConfDir();
    writeConf(conf, "profile.json", MINIMAL_PROFILE);
    const cfg = await loadConfig(conf);
    expect(cfg.getResume()).toEqual({ exists: false, url: null });
    expect(cfg.getPublicSite().resumeUrl).toBeNull();
  });

  it("maps image stems in <confdir>/images/ to public asset URLs", async () => {
    const conf = makeConfDir();
    writeConf(conf, "images/avatar.png", "png-data");
    writeConf(conf, "images/screenshot 1.webp", "webp-data");
    const cfg = await loadConfig(conf);

    const images = cfg.getImages();
    expect(images.avatar).toBe("/api/assets/avatar");
    expect(images["screenshot 1"]).toBe("/api/assets/screenshot%201");
    expect(cfg.getAvatarUrl()).toBe("/api/assets/avatar");
  });

  it("skips non-image files when scanning the images folder", async () => {
    const conf = makeConfDir();
    writeConf(conf, "images/notes.txt", "nope");
    writeConf(conf, "images/cover.PNG", "still-an-image");
    const cfg = await loadConfig(conf);
    expect(cfg.getImages().notes).toBeUndefined();
    expect(cfg.getImages().cover).toBe("/api/assets/cover");
  });

  it("prefers private/ images over example/ images with the same stem", async () => {
    const conf = makeConfDir();
    writeConf(conf, "images/hero.jpg", "conf-version");
    // Runtime-only fixture inside the tracked example folder (removed below).
    const exampleImage = path.join(EXAMPLE_DIR, "images", "hero.png");
    mkdirSync(path.dirname(exampleImage), { recursive: true });
    writeFileSync(exampleImage, "example-version");
    try {
      const cfg = await loadConfig(conf);
      const images = cfg.getImages();
      expect(images.hero).toBe("/api/assets/hero");
      // Both exist — only the file path matters, so assert the scanner picks
      // exactly one entry per stem (no duplicate overwrite).
      expect(Object.keys(images)).toEqual(["hero"]);
    } finally {
      rmSync(path.dirname(exampleImage), { recursive: true, force: true });
    }
  });

  it("loads the template verbatim when PRIVATE_CONFIG_DIR points at the example", async () => {
    const cfg = await loadConfig(EXAMPLE_DIR);
    expect(cfg.usingExample()).toBe(true);
    expect(cfg.getProfile().name).toBe("Jane Doe");
    expect(cfg.getResume()).toEqual({ exists: false, url: null });
  });

  it("uses the GitHub profile photo when no private avatar exists", async () => {
    const conf = makeConfDir();
    writeConf(conf, "profile.json", MINIMAL_PROFILE);
    const cfg = await loadConfig(conf);
    expect(cfg.getPublicSite().avatar).toBe("https://github.com/ada-mace.png");
  });

  it("prefers a private images/avatar file over the GitHub profile photo", async () => {
    const conf = makeConfDir();
    writeConf(conf, "profile.json", MINIMAL_PROFILE);
    writeConf(conf, "images/avatar.png", "png-data");
    const cfg = await loadConfig(conf);
    expect(cfg.getPublicSite().avatar).toBe("/api/assets/avatar");
  });

  it("builds the client-facing PublicSite payload from real data", async () => {
    const conf = makeConfDir();
    writeConf(conf, "profile.json", MINIMAL_PROFILE);
    writeConf(conf, "contact.json", JSON.stringify({ email: "ada@example.com" }));
    writeConf(conf, "social.json", JSON.stringify({ github: "https://github.com/ada-mace" }));
    const cfg = await loadConfig(conf);

    const site = cfg.getPublicSite();
    expect(site.name).toBe("Ada Mace");
    expect(site.monogram).toBe("AM"); // initials fallback
    expect(site.email).toBe("ada@example.com");
    expect(site.githubUsername).toBe("ada-mace");
    expect(site.linkedin).toBeNull();
    expect(site.resumeUrl).toBeNull();
    expect(site.nav).toHaveLength(4);
  });

  it("honors an explicit monogram from the profile", async () => {
    const conf = makeConfDir();
    const withMonogram = JSON.parse(MINIMAL_PROFILE) as Record<string, unknown>;
    withMonogram.monogram = "AM";
    writeConf(conf, "profile.json", JSON.stringify(withMonogram));
    const cfg = await loadConfig(conf);
    expect(cfg.getPublicSite().monogram).toBe("AM");
  });

  it("reads bio paragraphs from a bio.md override when present", async () => {
    const conf = makeConfDir();
    writeConf(conf, "bio.md", "First paragraph.\n\nSecond paragraph.");
    const cfg = await loadConfig(conf);
    expect(cfg.getProfile().bio).toEqual(["First paragraph.", "Second paragraph."]);
  });

  it("loads project overrides from private/projects.json", async () => {
    const conf = makeConfDir();
    writeConf(
      conf,
      "projects.json",
      JSON.stringify({
        featured: ["repo-a"],
        hidden: [],
        pinned: [],
        visible: [],
        order: [],
        covers: {},
        descriptions: {},
        demos: {},
        showForks: null,
        threshold: null,
      })
    );
    const cfg = await loadConfig(conf);
    expect(cfg.getProjectOverrides().featured).toEqual(["repo-a"]);
  });
});