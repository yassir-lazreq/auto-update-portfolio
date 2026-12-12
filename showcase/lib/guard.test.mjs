import { describe, expect, it } from "vitest";
import { coverageCheck } from "./guard.mjs";

describe("coverageCheck", () => {
  it("accepts a normal run", () => {
    expect(coverageCheck({ discovered: 48, previous: 48 })).toEqual({ ok: true });
    expect(coverageCheck({ discovered: 30, previous: 48 })).toEqual({ ok: true });
  });

  it("accepts the first run, when there is no manifest yet", () => {
    expect(coverageCheck({ discovered: 1, previous: 0 })).toEqual({ ok: true });
  });

  it("refuses a token that only sees one repository", () => {
    const result = coverageCheck({ discovered: 1, previous: 48 });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("SHOWCASE_GITHUB_TOKEN");
  });

  it("refuses a suspiciously small discovery", () => {
    expect(coverageCheck({ discovered: 10, previous: 48 }).ok).toBe(false);
  });

  it("can be overridden for a real mass deletion", () => {
    expect(coverageCheck({ discovered: 1, previous: 48, allowShrink: true }).ok).toBe(true);
  });

  it("honours a stricter coverage threshold", () => {
    expect(coverageCheck({ discovered: 40, previous: 48, minCoverage: 0.9 }).ok).toBe(false);
  });
});
