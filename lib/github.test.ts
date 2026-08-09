import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchCommitActivity,
  fetchContributors,
  fetchLatestRelease,
  fetchLanguages,
  fetchReadme,
  fetchReposGraphQL,
  fetchReposREST,
  getOgImage,
  githubFetchRaw,
  languageColor,
} from "@/lib/github";
import { extractOgImage } from "@/lib/og-image";

vi.mock("next/cache", () => ({
  unstable_cache: <T>(fn: T) => fn,
}));

describe("languageColor", () => {
  it("returns the known color for mapped languages", () => {
    expect(languageColor("TypeScript")).toBe("#3178c6");
    expect(languageColor("Python")).toBe("#3572A5");
    expect(languageColor("Rust")).toBe("#dea584");
  });

  it("returns a deterministic hsl fallback for unknown languages", () => {
    expect(languageColor("Zig")).toBe(languageColor("Zig"));
    expect(languageColor("Zig")).toMatch(/^hsl\(\d+, 65%, 55%\)$/);
  });

  it("returns null for missing names", () => {
    expect(languageColor(null)).toBeNull();
    expect(languageColor(undefined as never)).toBeNull();
  });
});

describe("extractOgImage", () => {
  it("extracts og:image with property before content", () => {
    const html = '<meta property="og:image" content="https://x.dev/img.png" />';
    expect(extractOgImage(html)).toBe("https://x.dev/img.png");
  });

  it("extracts og:image with content before property (order-independent)", () => {
    const html = '<meta content="https://x.dev/img.png" property="og:image" />';
    expect(extractOgImage(html)).toBe("https://x.dev/img.png");
  });

  it("returns null when no og:image is present", () => {
    expect(extractOgImage("<html><head><title>hi</title></head></html>")).toBeNull();
  });
});

describe("githubFetchRaw", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("returns the response on success", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    const res = await githubFetchRaw("/repos/x/y");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("{}");
  });

  it("throws immediately on 404", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    await expect(githubFetchRaw("/repos/x/y")).rejects.toThrow(/404/);
  });

  it("passes through 304 without throwing", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 304 })));
    const res = await githubFetchRaw("/repos/x/y");
    expect(res.status).toBe(304);
  });

  it("treats 403 as final without retrying", async () => {
    const fetchMock = vi.fn(async () => new Response("", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(githubFetchRaw("/repos/x/y")).rejects.toThrow(/403/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries 5xx with exponential backoff then gives up", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("boom", { status: 500 })));
    vi.useFakeTimers();
    const promise = githubFetchRaw("/repos/x/y").catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await promise).toContain("500");
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(3);
  });

  it("recovers when a retry succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 500 }))
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.useFakeTimers();
    const promise = githubFetchRaw("/repos/x/y").then((r) => r.json());
    await vi.advanceTimersByTimeAsync(1000);
    expect(await promise).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries on 429 and honors a capped backoff", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 429 })));
    vi.useFakeTimers();
    const promise = githubFetchRaw("/repos/x/y").catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await promise).toContain("429");
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(3);
  });
});

function restPage(repos: unknown[], etag?: string) {
  const headers: Record<string, string> = {};
  if (etag) headers["etag"] = etag;
  return new Response(JSON.stringify(repos), { status: 200, headers });
}

describe("fetchReposREST", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("normalizes REST responses and skips private/disabled repos", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        restPage(
          [
            {
              name: "public-repo", description: "desc", homepage: "https://x.dev",
              html_url: "https://github.com/u/public-repo", archived: false, fork: false,
              private: false, disabled: false, stargazers_count: 3, forks_count: 1,
              watchers_count: 1, open_issues_count: 0, pushed_at: "2026-01-01T00:00:00Z",
              created_at: "2024-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
              license: { spdx_id: "MIT" }, language: "TypeScript", topics: ["a"],
              size: 10, default_branch: "main",
            },
            { name: "secret", private: true, disabled: false },
            { name: "disabled", private: false, disabled: true },
          ],
          '"etag-abc"'
        )
      )
      .mockResolvedValueOnce(restPage([]));
    vi.stubGlobal("fetch", fetchMock);

    const { repos, etag, notModified } = await fetchReposREST();
    expect(repos).toHaveLength(1);
    expect(repos[0].name).toBe("public-repo");
    expect(repos[0].stars).toBe(3);
    expect(repos[0].languageColor).toBe("#3178c6");
    expect(repos[0].license).toBe("MIT");
    expect(repos[0].hasReadme).toBe(false);
    expect(etag).toBe('"etag-abc"');
    expect(notModified).toBe(false);
  });

  it("returns notModified when the etag matches", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 304 }));
    vi.stubGlobal("fetch", fetchMock);
    const { repos, notModified } = await fetchReposREST('"etag-abc"');
    expect(notModified).toBe(true);
    expect(repos).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("fetchReposGraphQL", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps nodes and honors pagination", async () => {
    const node = (name: string) => ({
      name, description: "d", url: `https://github.com/u/${name}`, homepageUrl: null,
      isArchived: false, isFork: false, isPrivate: false, isDisabled: false,
      stargazerCount: 7, forkCount: 2, watchers: { totalCount: 2 },
      pushedAt: "2026-01-01T00:00:00Z", createdAt: "2024-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z", licenseInfo: { spdxId: "Apache-2.0" },
      primaryLanguage: { name: "Python", color: "#3572A5" },
      repositoryTopics: { nodes: [{ topic: { name: "api" } }] },
      defaultBranchRef: { name: "main", target: { history: { totalCount: 42 } } },
      releases: { totalCount: 1 },
      object: { entries: [{ name: "README.md" }, { name: "src" }] },
      diskUsage: 99, issues: { totalCount: 3 },
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              user: {
                repositories: {
                  pageInfo: { hasNextPage: true, endCursor: "cur2" },
                  nodes: [node("first")],
                },
              },
            },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              user: {
                repositories: {
                  pageInfo: { hasNextPage: false, endCursor: null },
                  nodes: [node("second")],
                },
              },
            },
          }),
          { status: 200 }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    const repos = await fetchReposGraphQL();
    expect(repos.map((r) => r.name)).toEqual(["first", "second"]);
    expect(repos[0].hasReadme).toBe(true);
    expect(repos[0].commitCount).toBe(42);
    expect(repos[0].topics).toEqual(["api"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("per-repo detail fetchers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetchReadme returns null on failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    expect(await fetchReadme("repo")).toBeNull();
  });

  it("fetchReadme requests the raw media type", async () => {
    const fetchMock = vi.fn();
    fetchMock.mockResolvedValue(new Response("# Readme", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchReadme("repo")).toBe("# Readme");
    const init = fetchMock.mock.calls[0][1] as RequestInit | undefined;
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(headers.Accept).toBe("application/vnd.github.raw+json");
  });

  it("fetchReadme decodes the Contents API file object instead of leaking metadata", async () => {
    const readmeMd = "# Auto Update Portfolio\n\nA description of the project...";
    const fileObject = {
      name: "README.md",
      path: "README.md",
      sha: "abc123",
      url: "https://api.github.com/repos/u/r/contents/README.md",
      html_url: "https://github.com/u/r/blob/main/README.md",
      content: Buffer.from(readmeMd).toString("base64"),
      encoding: "base64",
      type: "file",
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(fileObject), { status: 200 })));
    expect(await fetchReadme("repo")).toBe(readmeMd);
  });

  it("fetchReadme returns null for metadata without content", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ name: "README.md", path: "README.md" }), { status: 200 })
      )
    );
    expect(await fetchReadme("repo")).toBeNull();
  });

  it("fetchContributors maps the fields", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify([
            { login: "a", avatar_url: "http://a.png", contributions: 12, html_url: "http://a" },
          ]),
          { status: 200 }
        )
      )
    );
    const contributors = await fetchContributors("repo");
    expect(contributors).toEqual([
      { login: "a", avatarUrl: "http://a.png", contributions: 12, url: "http://a" },
    ]);
  });

  it("fetchLatestRelease falls back to the tag name", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            name: "", tag_name: "v1.0.0", published_at: "2026-01-01T00:00:00Z",
            html_url: "http://release", body: "notes",
          }),
          { status: 200 }
        )
      )
    );
    const release = await fetchLatestRelease("repo");
    expect(release?.name).toBe("v1.0.0");
    expect(release?.tagName).toBe("v1.0.0");
    expect(release?.body).toBe("notes");
  });

  it("fetchCommitActivity maps weekly totals", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify([{ total: 3, week: 1 }, { total: 8, week: 2 }]), {
          status: 200,
        })
      )
    );
    expect(await fetchCommitActivity("repo")).toEqual([3, 8]);
  });

  it("fetchLanguages returns the raw record", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ TypeScript: 90, CSS: 10 }), { status: 200 }))
    );
    expect(await fetchLanguages("repo")).toEqual({ TypeScript: 90, CSS: 10 });
  });
});

describe("getOgImage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns null when the page has no og:image", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html><head><title>x</title></head></html>", { status: 200 }))
    );
    expect(await getOgImage("https://example.com/project")).toBeNull();
  });

  it("returns null on network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    expect(await getOgImage("https://example.com/project")).toBeNull();
  });
});
