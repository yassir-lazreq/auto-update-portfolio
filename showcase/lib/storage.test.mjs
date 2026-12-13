import { describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { LocalStorage, assetKey } from "./storage.mjs";

const tempDir = () => mkdtempSync(path.join(tmpdir(), "showcase-storage-"));

describe("storage", () => {
  it("writes assets and reports their public URL", async () => {
    const dir = tempDir();
    try {
      const storage = new LocalStorage(dir);
      await storage.init();
      const stored = await storage.put("repo-abc.png", Buffer.from([1, 2, 3]));
      expect(stored.url).toBe("/showcase/repo-abc.png");
      expect(stored.bytes).toBe(3);
      expect(existsSync(path.join(dir, "repo-abc.png"))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("does not touch the disk in a dry run", async () => {
    const dir = tempDir();
    try {
      const storage = new LocalStorage(dir, { dryRun: true });
      await storage.init();
      const stored = await storage.put("repo-abc.png", Buffer.from([1, 2, 3]));
      expect(stored.url).toBe("/showcase/repo-abc.png");
      expect(readdirSync(dir)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("prunes assets the manifest no longer references", async () => {
    const dir = tempDir();
    try {
      const storage = new LocalStorage(dir);
      await storage.init();
      await storage.put("keep-1.png", Buffer.from([1]));
      await storage.put("drop-1.png", Buffer.from([2]));
      const result = await storage.prune(["/showcase/keep-1.png"]);
      expect(result.removed).toBe(1);
      expect(readdirSync(dir)).toEqual(["keep-1.png"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("builds content-addressed keys", () => {
    expect(assetKey("My_Repo", "abcdef1234567", "png", "deadbeefcafe")).toBe(
      "my_repo-abcdef12-deadbe.png"
    );
    expect(assetKey("repo", null, "png")).toMatch(/^repo-[a-z0-9]+\.png$/);
  });
});
