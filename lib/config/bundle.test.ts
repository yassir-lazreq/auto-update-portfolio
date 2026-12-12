import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { materializeBundle } from "./bundle";

const encode = (value: unknown) => Buffer.from(JSON.stringify(value), "utf8").toString("base64");

describe("materializeBundle", () => {
  it("unpacks text and binary entries", () => {
    const dir = materializeBundle(
      encode({
        "profile.json": '{"name":"Real Person"}',
        "images/avatar.png": { base64: Buffer.from([0, 1, 2, 3]).toString("base64") },
      })
    );

    expect(dir).toBeTruthy();
    expect(readFileSync(path.join(dir!, "profile.json"), "utf8")).toBe('{"name":"Real Person"}');
    expect([...readFileSync(path.join(dir!, "images/avatar.png"))]).toEqual([0, 1, 2, 3]);
    expect(existsSync(path.join(dir!, ".complete"))).toBe(true);
  });

  it("reuses the same folder for the same bundle", () => {
    const bundle = encode({ "profile.json": "{}" });
    expect(materializeBundle(bundle)).toBe(materializeBundle(bundle));
  });

  it("uses a different folder when the bundle changes", () => {
    expect(materializeBundle(encode({ "a.json": "1" }))).not.toBe(
      materializeBundle(encode({ "a.json": "2" }))
    );
  });

  it("ignores traversal paths instead of writing outside the folder", () => {
    const dir = materializeBundle(encode({ "../../escape.json": "nope", "ok.json": "yes" }));
    expect(dir).toBeTruthy();
    expect(existsSync(path.join(dir!, "ok.json"))).toBe(true);
    expect(existsSync(path.join(dir!, "..", "..", "escape.json"))).toBe(false);
  });

  it("returns null for unusable input so startup can fall back", () => {
    expect(materializeBundle("not-base64-json")).toBeNull();
    expect(materializeBundle(encode(["array", "not", "object"]))).toBeNull();
    expect(materializeBundle(encode({ "a.json": 42 }))).toBeTruthy();
  });

  it("cleans up", () => {
    const dir = materializeBundle(encode({ "profile.json": "{}" }));
    if (dir) rmSync(dir, { recursive: true, force: true });
    expect(true).toBe(true);
  });
});
