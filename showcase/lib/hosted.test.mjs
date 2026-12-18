import { describe, expect, it } from "vitest";
import {
  HOSTED_SCHEMA_VERSION,
  classifyHostedProbe,
  emptyHosted,
  entryMatchesDemos,
  hostedIndex,
  hostedIsLinkable,
  probeUrlsFor,
  removeHosted,
  upsertHosted,
  validateHostedUrl,
} from "./hosted.mjs";

describe("validateHostedUrl", () => {
  it("accepts a Streamlit Community Cloud app", () => {
    const result = validateHostedUrl("https://sante-mhealty.streamlit.app/", "streamlit-cloud");
    expect(result).toEqual({ ok: true, url: "https://sante-mhealty.streamlit.app" });
  });

  it("rejects a URL served by a different provider", () => {
    const result = validateHostedUrl("https://example.com/app", "streamlit-cloud");
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("streamlit.app");
  });

  it("does not treat a suffix lookalike as the provider", () => {
    expect(validateHostedUrl("https://streamlit.app.evil.com", "streamlit-cloud").ok).toBe(false);
    expect(validateHostedUrl("https://notstreamlit.app", "streamlit-cloud").ok).toBe(false);
  });

  it("requires https and no embedded credentials", () => {
    expect(validateHostedUrl("http://app.streamlit.app", "streamlit-cloud").ok).toBe(false);
    expect(validateHostedUrl("https://user:pass@app.streamlit.app", "streamlit-cloud").ok).toBe(false);
    expect(validateHostedUrl("not a url", "streamlit-cloud").ok).toBe(false);
  });

  it("rejects an unknown provider but allows a custom host", () => {
    expect(validateHostedUrl("https://app.example.com", "heroku").ok).toBe(false);
    expect(validateHostedUrl("https://app.example.com/x/", "custom")).toEqual({
      ok: true,
      url: "https://app.example.com/x",
    });
  });

  it("drops the fragment and query so entries compare equal", () => {
    expect(validateHostedUrl("https://app.streamlit.app/?foo=1#bar", "streamlit-cloud")).toEqual({
      ok: true,
      url: "https://app.streamlit.app",
    });
  });
});

describe("classifyHostedProbe", () => {
  it("treats a normal page as live", () => {
    expect(classifyHostedProbe({ status: 200, body: "<title>Mental health</title>" })).toBe("live");
  });

  it("recognises the Streamlit sleeping page", () => {
    expect(
      classifyHostedProbe({ status: 200, body: "This app has gone to sleep due to inactivity." })
    ).toBe("asleep");
  });

  it("treats a spinning-up container as asleep, not broken", () => {
    expect(classifyHostedProbe({ status: 503, body: "" })).toBe("asleep");
  });

  it("treats Streamlit's empty 400 asset root as asleep", () => {
    // Sleeping apps answer /~/+/ with an empty 400; deleted apps get a 404.
    expect(classifyHostedProbe({ status: 400, body: "" })).toBe("asleep");
    expect(classifyHostedProbe({ status: 400, body: "bad request" })).toBe("dead");
  });

  it("treats a missing app as dead", () => {
    expect(classifyHostedProbe({ status: 404, body: "not found" })).toBe("dead");
    expect(classifyHostedProbe({ status: 401, body: "" })).toBe("dead");
  });
});

describe("probeUrlsFor", () => {
  it("checks Streamlit's asset root before its auth-redirecting URL", () => {
    expect(probeUrlsFor("https://demo.streamlit.app", "streamlit-cloud")).toEqual([
      "https://demo.streamlit.app/~/+/",
      "https://demo.streamlit.app",
    ]);
  });

  it("probes the plain URL for providers without a health path", () => {
    expect(probeUrlsFor("https://demo.onrender.com", "render")).toEqual(["https://demo.onrender.com"]);
    expect(probeUrlsFor("https://example.com/app", "custom")).toEqual(["https://example.com/app"]);
  });

  it("treats an unknown provider like a custom host", () => {
    expect(probeUrlsFor("https://example.com", "mystery")).toEqual(["https://example.com"]);
  });
});

describe("hostedIndex", () => {
  const claim = (overrides = {}) => ({
    repo: "demo-app",
    provider: "streamlit-cloud",
    url: "https://demo.streamlit.app",
    state: "live",
    ...overrides,
  });

  it("exposes a linkable claim with its provider as source", () => {
    const index = hostedIndex({ apps: [claim()] });
    expect(index.get("demo-app")).toEqual({
      url: "https://demo.streamlit.app",
      source: "streamlit_cloud",
      provider: "streamlit-cloud",
    });
  });

  it("keeps a sleeping app linkable", () => {
    expect(hostedIndex({ apps: [claim({ state: "asleep" })] }).size).toBe(1);
  });

  it("drops dead apps so the site never links a 404", () => {
    expect(hostedIndex({ apps: [claim({ state: "dead" })] }).size).toBe(0);
    expect(hostedIsLinkable(claim({ state: "dead" }))).toBe(false);
    expect(hostedIsLinkable(claim({ url: "" }))).toBe(false);
  });

  it("falls back to a generic source for an unknown provider", () => {
    const index = hostedIndex({ apps: [claim({ provider: "mystery" })] });
    expect(index.get("demo-app").source).toBe("hosted");
  });

  it("reads an empty ledger safely", () => {
    expect(hostedIndex(null).size).toBe(0);
    expect(hostedIndex(emptyHosted()).size).toBe(0);
    expect(emptyHosted().schema_version).toBe(HOSTED_SCHEMA_VERSION);
  });
});

describe("entryMatchesDemos", () => {
  const demos = [{ url: "https://demo.streamlit.app", source: "streamlit_cloud" }];

  it("accepts a capture taken from the claimed demo", () => {
    expect(entryMatchesDemos({ demo_url: "https://demo.streamlit.app" }, demos)).toBe(true);
  });

  it("accepts a redirect that keeps the claimed origin", () => {
    expect(entryMatchesDemos({ demo_url: "https://demo.streamlit.app/?embedded=true" }, demos)).toBe(true);
  });

  it("invalidates a capture taken from somewhere else", () => {
    expect(entryMatchesDemos({ demo_url: "https://old.example.com" }, demos)).toBe(false);
    expect(entryMatchesDemos({ demo_url: null }, demos)).toBe(false);
  });

  it("does not invalidate anything when there is nothing to match", () => {
    expect(entryMatchesDemos({ demo_url: null }, [])).toBe(true);
  });

  it("does not match a lookalike origin", () => {
    expect(entryMatchesDemos({ demo_url: "https://demo.streamlit.app.evil.com" }, demos)).toBe(false);
  });
});

describe("upsertHosted / removeHosted", () => {
  it("replaces a claim for the same repository and appends new ones", () => {
    const first = upsertHosted([], { repo: "a", url: "https://a.streamlit.app", state: "live" });
    const second = upsertHosted(first, { repo: "a", url: "https://a.streamlit.app", state: "asleep" });
    expect(second).toHaveLength(1);
    expect(second[0].state).toBe("asleep");
    expect(upsertHosted(second, { repo: "b", url: "https://b.streamlit.app" })).toHaveLength(2);
  });

  it("removes only the requested claim", () => {
    const list = [
      { repo: "a", url: "https://a.streamlit.app" },
      { repo: "b", url: "https://b.streamlit.app" },
    ];
    expect(removeHosted(list, "a")).toEqual([list[1]]);
    expect(removeHosted(list, "missing")).toEqual(list);
  });
});
