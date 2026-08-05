import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { classifyWebhookEvent, verifySignature, type WebhookPayload } from "@/lib/webhook";

const SECRET = "super-secret-webhook";

function sign(body: string): string {
  return `sha256=${createHmac("sha256", SECRET).update(body).digest("hex")}`;
}

const ownPayload: WebhookPayload = {
  repository: { name: "my-repo", full_name: "yassir/my-repo" },
};

describe("verifySignature", () => {
  const body = '{"hello":"world"}';

  it("accepts a correct signature", () => {
    expect(verifySignature(SECRET, body, sign(body))).toBe(true);
  });

  it("rejects a tampered body", () => {
    expect(verifySignature(SECRET, body + " ", sign(body))).toBe(false);
  });

  it("rejects a tampered signature", () => {
    const good = sign(body);
    const bad = good.slice(0, -1) + (good.endsWith("a") ? "b" : "a");
    expect(verifySignature(SECRET, body, bad)).toBe(false);
  });

  it("rejects a signature made with the wrong secret", () => {
    expect(verifySignature("another-secret", body, sign(body))).toBe(false);
  });

  it("rejects missing or malformed headers", () => {
    expect(verifySignature(SECRET, body, null)).toBe(false);
    expect(verifySignature(SECRET, body, "md5=abc")).toBe(false);
    expect(verifySignature(SECRET, body, "sha256=")).toBe(false);
  });
});

describe("classifyWebhookEvent", () => {
  it("acknowledges ping without invalidating", () => {
    expect(classifyWebhookEvent("ping", ownPayload, "yassir")).toEqual({ invalidate: "none" });
  });

  it("ignores unrelated events like stars", () => {
    expect(classifyWebhookEvent("star", ownPayload, "yassir")).toEqual({ invalidate: "none" });
  });

  it("invalidates a single repo on push", () => {
    expect(classifyWebhookEvent("push", ownPayload, "yassir")).toEqual({
      invalidate: "repo",
      repo: "my-repo",
    });
  });

  it("invalidates a single repo on release", () => {
    expect(classifyWebhookEvent("release", ownPayload, "yassir")).toEqual({
      invalidate: "repo",
      repo: "my-repo",
    });
  });

  it("ignores pushes to foreign repositories (org webhook)", () => {
    const foreign: WebhookPayload = {
      repository: { name: "other-repo", full_name: "someone-else/other-repo" },
    };
    expect(classifyWebhookEvent("push", foreign, "yassir")).toEqual({ invalidate: "none" });
  });

  it("invalidates the repo list on repository lifecycle events", () => {
    expect(classifyWebhookEvent("repository", { action: "created", ...ownPayload }, "yassir")).toEqual({
      invalidate: "list",
      repo: "my-repo",
    });
    expect(classifyWebhookEvent("public", ownPayload, "yassir")).toEqual({
      invalidate: "list",
      repo: "my-repo",
    });
  });

  it("invalidates the list for create/delete of a repository ref type", () => {
    for (const event of ["create", "delete"]) {
      expect(classifyWebhookEvent(event, { ref_type: "repository", ...ownPayload }, "yassir")).toEqual({
        invalidate: "list",
        repo: "my-repo",
      });
    }
  });

  it("ignores create/delete of non-repository ref types (tags, branches)", () => {
    for (const event of ["create", "delete"]) {
      expect(classifyWebhookEvent(event, { ref_type: "tag", ...ownPayload }, "yassir")).toEqual({
        invalidate: "none",
      });
    }
  });
});
