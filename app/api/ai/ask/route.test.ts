import { afterEach, describe, expect, it, vi } from "vitest";
import { POST, requestSchema } from "./route";
import type { PortfolioKnowledge } from "@/lib/ai/knowledge";

/**
 * Route-level tests for POST /api/ai/ask.
 * The knowledge layer is mocked so the tests never touch the filesystem or
 * GitHub; the OpenAI call is replaced with a fake SSE stream.
 */

vi.mock("@/lib/ai/knowledge", () => {
  const knowledge: PortfolioKnowledge = {
  profile: {
    name: "Ada Mace",
    title: "Engineer",
    headline: "I build things.",
    shortBio: "Engineer.",
    bio: ["Long bio."],
    location: "London",
    availability: "Open",
    githubUsername: "ada-mace",
  },
  skills: [{ category: "Languages", skills: ["TypeScript"] }],
  experience: [],
  education: [],
  projects: [
    {
      name: "Alpha",
      slug: "alpha",
      description: null,
      homepage: null,
      language: null,
      topics: [],
      stars: 0,
      forks: 0,
      commits: 0,
      isFeatured: false,
    },
  ],
  github: null,
  contact: { email: "ada@example.com" },
  resume: { available: false, url: null },
  links: { github: "https://github.com/ada-mace", linkedin: null },
};

  return {
    loadPortfolioKnowledge: vi.fn().mockResolvedValue({ knowledge, ctx: "Context text" }),
    getKnowledgeProject: (loaded: PortfolioKnowledge, slug: string | undefined) =>
      loaded.projects.find((p) => p.slug === slug) ?? null,
  };
});

function askRequest(body: unknown, ip = "203.0.113.10"): Request {
  return new Request("http://localhost/api/ai/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

function choicesFrame(content: string): string {
  return `{"choices":[{"index":0,"delta":{"content":${JSON.stringify(content)}}}]}`;
}

function sseResponse(): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(`data: ${choicesFrame("Hi")}\n\ndata: [DONE]\n\n`));
        controller.close();
      },
    }),
    { status: 200, headers: { "Content-Type": "text/event-stream" } }
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("validation", () => {
  const valid = { mode: "explore", messages: [{ role: "user", content: "Hello" }] };

  it("accepts a valid payload", () => {
    expect(requestSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects unknown modes", () => {
    expect(requestSchema.safeParse({ ...valid, mode: "pirate" }).success).toBe(false);
  });

  it("rejects empty or oversized conversations", () => {
    expect(requestSchema.safeParse({ ...valid, messages: [] }).success).toBe(false);
    const huge = Array.from({ length: 21 }, (_, i) => ({ role: "user", content: `m${i}` }));
    expect(requestSchema.safeParse({ ...valid, messages: huge }).success).toBe(false);
    const heavy = { role: "user", content: "x".repeat(4001) };
    expect(requestSchema.safeParse({ ...valid, messages: [heavy] }).success).toBe(false);
  });

  it("rejects overloaded message history", () => {
    const messages = Array.from({ length: 10 }, () => ({ role: "user", content: "x".repeat(1300) }));
    expect(requestSchema.safeParse({ ...valid, messages }).success).toBe(false);
  });

  it("only allows job descriptions with recruiter mode", () => {
    expect(
      requestSchema.safeParse({ ...valid, jobDescription: "React job" }).success
    ).toBe(false);
    expect(
      requestSchema.safeParse({ mode: "recruiter", messages: valid.messages, jobDescription: "React job" })
        .success
    ).toBe(true);
  });
});

describe("POST /api/ai/ask", () => {
  it("returns 400 for malformed payloads", async () => {
    const res = await POST(askRequest({ mode: "explore", messages: [] }));
    expect(res.status).toBe(400);
  });

  it("returns 503 when the AI is not configured", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const res = await POST(
      askRequest({ mode: "explore", messages: [{ role: "user", content: "Hi" }] })
    );
    expect(res.status).toBe(503);
    expect((await res.json() as { code?: string }).code).toBe("ai-unconfigured");
  });

  it("returns 502 when the AI provider fails", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("provider down")));
    const res = await POST(
      askRequest({ mode: "explore", messages: [{ role: "user", content: "Hi" }] })
    );
    expect(res.status).toBe(502);
  });

  it("streams an SSE reply and forwards the right provider call", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    const fetchMock = vi.fn().mockResolvedValue(sseResponse());
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      askRequest(
        { mode: "explore", messages: [{ role: "user", content: "Hi" }], projectSlug: "alpha" },
        "203.0.113.20"
      )
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/event-stream");

    const text = await res.text();
    expect(text).toContain('"text":"Hi"');
    expect(text).toContain('"type":"done"');

    const call = fetchMock.mock.calls[0] as [string, RequestInit];
    const providerBody = JSON.parse(call[1].body as string);
    expect(providerBody.messages[0].content).toContain("Context text");
    expect(providerBody.messages[1].content).toContain('the project page for "Alpha"');
  });

  it("does not attach project context for unknown slugs", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    const fetchMock = vi.fn().mockResolvedValue(sseResponse());
    vi.stubGlobal("fetch", fetchMock);
    await POST(
      askRequest(
        { mode: "explore", messages: [{ role: "user", content: "Hi" }], projectSlug: "nope" },
        "203.0.113.21"
      )
    );
    const body = JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string);
    expect(body.messages[1].content).not.toContain("project page");
  });

  it("includes the job description as data in recruiter mode", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    const fetchMock = vi.fn().mockResolvedValue(sseResponse());
    vi.stubGlobal("fetch", fetchMock);
    await POST(
      askRequest(
        {
          mode: "recruiter",
          messages: [{ role: "user", content: "Is Ada a fit?" }],
          jobDescription: "We want Rails.",
        },
        "203.0.113.22"
      )
    );
    const call = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(call[1].body as string);
    expect(body.messages[0].content).toContain("compatibility analysis");
    expect(body.messages.at(-1).content).toContain("We want Rails.");
  });

  it("returns 429 after the per-IP limit", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubGlobal("fetch", vi.fn(() => sseResponse()));
    const body = { mode: "explore", messages: [{ role: "user", content: "Hi" }] };
    const ip = "203.0.113.30";
    let last: Response | null = null;
    for (let i = 0; i < 13; i += 1) {
      last = await POST(askRequest(body, ip));
    }
    expect(last?.status).toBe(429);
  });
});