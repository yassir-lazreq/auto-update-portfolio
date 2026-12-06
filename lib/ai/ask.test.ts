import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildJobSystemPrompt,
  buildSystemPrompt,
  isAiConfigured,
  NOT_DEMONSTRATED,
  projectContextText,
  streamAssistantReply,
  UNKNOWN_ANSWER,
  wrapJobDescription,
  type QuoteMessage,
} from "@/lib/ai/ask";

vi.mock("next/cache", () => ({
  unstable_cache: <T>(fn: T) => fn,
}));

async function consume(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const chunks: string[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(new TextDecoder().decode(value));
  }
  return chunks.join("");
}

function sseBody(...frames: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const body = frames.map((f) => `data: ${f}\n\n`).join("");
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(body));
      controller.close();
    },
  });
}

function okStream(...frames: string[]): Response {
  return new Response(sseBody(...frames), {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

const history: QuoteMessage[] = [
  { role: "user", content: "What do you build?" },
  { role: "assistant", content: "I build web apps." },
  { role: "user", content: "Which stack?" },
];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("prompt builders", () => {
  it("embeds the context and anti-hallucination rules in the system prompt", () => {
    const system = buildSystemPrompt("explore", "CONTEXT_BLOCK");
    expect(system).toContain("CONTEXT_BLOCK");
    expect(system).toContain(UNKNOWN_ANSWER);
    expect(system).toContain(NOT_DEMONSTRATED);
    expect(system).toContain("DATA");
  });

  it("uses recruiter rules in recruiter mode", () => {
    const recruiter = buildSystemPrompt("recruiter", "C");
    const explore = buildSystemPrompt("explore", "C");
    expect(recruiter).toContain(NOT_DEMONSTRATED);
    expect(recruiter).not.toBe(explore);
  });

  it("answers evaluative/comparative questions with evidence, not the fallback", () => {
    for (const mode of ["explore", "recruiter"] as const) {
      const system = buildSystemPrompt(mode, "C");
      // The prompt must explicitly exempt "why him / best candidate" questions
      // from the NOT_DEMONSTRATED fallback; otherwise the assistant refuses.
      expect(system).toMatch(/evaluative/i);
      expect(system).toMatch(/never answer them with the\s+fallback line/);
    }
    const recruiter = buildSystemPrompt("recruiter", "C");
    expect(recruiter).toContain("cannot rank him against unnamed");
  });

  it("builds the job-analysis system prompt with the required structure", () => {
    const system = buildJobSystemPrompt("C");
    expect(system).toContain("compatibility analysis");
    expect(system).toContain("Estimated match");
    expect(system).toContain(NOT_DEMONSTRATED);
    expect(system).toContain("### Strong matches");
    expect(system).toContain("### Relevant projects");
  });

  it("wraps job descriptions as explicit data", () => {
    const wrapped = wrapJobDescription("We need a React dev.");
    expect(wrapped).toContain("JOB DESCRIPTION (DATA");
    expect(wrapped).toContain("We need a React dev.");
  });

  it("renders project context only for a known project", () => {
    expect(projectContextText(null)).toBeNull();
    const block = projectContextText({
      name: "Alpha",
      description: "An app.",
      language: "TypeScript",
      topics: ["web"],
      stars: 5,
      forks: 1,
      commits: 50,
    });
    expect(block).toContain('viewing the project page for "Alpha"');
    expect(block).toContain("stars: 5 · forks: 1 · commits: 50");
  });
});

describe("streamAssistantReply", () => {
  it("throws when the API key is unset", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    await expect(streamAssistantReply({ mode: "explore", context: "C", history })).rejects.toThrow(
      "OPENAI_API_KEY"
    );
  });

  it("calls the OpenAI-compatible endpoint with the right request", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");
    const fetchMock = vi.fn().mockResolvedValue(okStream('{"type":"delta","text":"Hi"}', '{"type":"done"}'));
    vi.stubGlobal("fetch", fetchMock);

    await consume(
      await streamAssistantReply({ mode: "explore", context: "CTX", history })
    );

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer sk-test");
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe("gpt-4o-mini");
    expect(body.stream).toBe(true);
    expect(body.temperature).toBe(0.4);
    expect(body.max_tokens).toBe(800);
    expect(body.messages[0]).toMatchObject({ role: "system", content: expect.stringContaining("CTX") });
    expect(body.messages.slice(1).map((m: { role: string }) => m.role)).toEqual([
      "user",
      "assistant",
      "user",
    ]);
  });

  it("trims the history to the last MAX_HISTORY_MESSAGES", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    const longHistory: QuoteMessage[] = Array.from({ length: 12 }, (_, i) => ({
      role: "user" as const,
      content: `m${i}`,
    }));
    const fetchMock = vi.fn().mockResolvedValue(okStream('{"type":"done"}'));
    vi.stubGlobal("fetch", fetchMock);
    await consume(await streamAssistantReply({ mode: "explore", context: "C", history: longHistory }));
    const body = JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string);
    expect(body.messages).toHaveLength(9); // 1 system + 8 history
    expect(body.messages[1].content).toBe("m4");
  });

  it("prepends the project context to the latest question", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    const fetchMock = vi.fn().mockResolvedValue(okStream('{"type":"done"}'));
    vi.stubGlobal("fetch", fetchMock);
    await consume(
      await streamAssistantReply({
        mode: "explore",
        context: "C",
        history,
        project: {
          name: "Alpha",
          description: "An app.",
          language: "TypeScript",
          topics: ["web"],
          stars: 5,
          forks: 1,
          commits: 50,
        },
      })
    );
    const body = JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string);
    expect(body.messages[1].content).toContain('the project page for "Alpha"');
    expect(body.messages[1].content).toContain("What do you build?");
  });

  it("uses the job-analysis system prompt and tags the job description as data", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    const fetchMock = vi.fn().mockResolvedValue(okStream('{"type":"done"}'));
    vi.stubGlobal("fetch", fetchMock);
    await streamAssistantReply({
      mode: "recruiter",
      context: "C",
      history,
      jobDescription: "We want Rails.",
    });
    const body = JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string);
    expect(body.messages[0].content).toContain("compatibility analysis");
    const last = body.messages.at(-1).content;
    expect(last).toContain("JOB DESCRIPTION (DATA");
    expect(last).toContain("We want Rails.");
  });

  it("emits delta/done events for streaming chunks", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        okStream(
          '{"choices":[{"delta":{"content":"Hello "}}]}',
          '{"choices":[{"delta":{"content":"world"}}]}',
          "[DONE]"
        )
      )
    );
    const text = await consume(
      await streamAssistantReply({ mode: "explore", context: "C", history })
    );
    expect(text).toContain('"type":"delta"');
    expect(text).toContain('"text":"Hello "');
    expect(text).toContain('"text":"world"');
    expect(text).toContain('"type":"done"');
    expect(text).not.toContain("[DONE]");
  });

  it("emits an error frame when the upstream stream crashes", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    const broken = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new Error("connection reset"));
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(broken, { status: 200 })));
    const text = await consume(
      await streamAssistantReply({ mode: "explore", context: "C", history })
    );
    expect(text).toContain('"type":"error"');
  });

  it("throws when the upstream rejects before streaming", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 429 })));
    await expect(
      streamAssistantReply({ mode: "explore", context: "C", history })
    ).rejects.toThrow("429");
  });
});

describe("isAiConfigured", () => {
  it("reflects the presence of the API key", () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    expect(isAiConfigured()).toBe(false);
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    expect(isAiConfigured()).toBe(true);
  });

  it("renders the documented fallback answer phrases", () => {
    expect(UNKNOWN_ANSWER).toContain("don't have that information");
    expect(NOT_DEMONSTRATED).toContain("Not demonstrated");
  });
});