import { z } from "zod";
import { NextResponse } from "next/server";
import "@/lib/env";
import { rateLimitByIp } from "@/lib/rate-limit";
import { getKnowledgeProject, loadPortfolioKnowledge } from "@/lib/ai/knowledge";
import { isAiConfigured, streamAssistantReply, UNAVAILABLE_MESSAGE } from "@/lib/ai/ask";

/**
 * POST /api/ai/ask — the "Ask Yassir" chat endpoint.
 *
 * Body:
 *   { mode: "explore" | "recruiter",
 *     messages: [{ role, content }],
 *     projectSlug?: string,    // validated server-side against real projects
 *     jobDescription?: string }// recruiter-only job-match analysis
 *
 * Responses: 200 = SSE stream of `data: {type:"delta"|"done"|"error"}`
 * frames; 429 rate-limited; 503 AI unconfigured / knowledge load failed;
 * 502 provider unavailable. The browser never sees the AI provider, API
 * key, prompts, or knowledge data.
 */

export const requestSchema = z
  .object({
    mode: z.enum(["explore", "recruiter"]),
    messages: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().min(1).max(4000),
        })
      )
      .min(1)
      .max(20),
    projectSlug: z.string().max(128).optional(),
    jobDescription: z.string().min(1).max(12000).optional(),
  })
  .superRefine((data, ctx) => {
    const totalChars = data.messages.reduce((sum, m) => sum + m.content.length, 0);
    if (totalChars > 12_000) {
      ctx.addIssue({
        code: "custom",
        path: ["messages"],
        message: "Conversation too large",
      });
    }
    if (data.jobDescription && data.mode !== "recruiter") {
      ctx.addIssue({
        code: "custom",
        path: ["jobDescription"],
        message: "Job description analysis requires recruiter mode",
      });
    }
  });

export async function POST(request: Request) {
  const limited = rateLimitByIp(request, "ai");
  if (limited) return limited;

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  const { mode, messages, projectSlug, jobDescription } = parsed.data;

  if (!isAiConfigured()) {
    return NextResponse.json(
      { error: UNAVAILABLE_MESSAGE, code: "ai-unconfigured" },
      { status: 503 }
    );
  }

  let loaded;
  try {
    loaded = await loadPortfolioKnowledge();
  } catch (error) {
    console.error("[ask] knowledge load failed:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: UNAVAILABLE_MESSAGE, code: "knowledge" },
      { status: 503 }
    );
  }

  // Project context is attached only for genuinely known project slugs.
  const project = projectSlug ? getKnowledgeProject(loaded.knowledge, projectSlug) : null;
  const projectForPrompt = project
    ? {
        name: project.name,
        description: project.description,
        language: project.language,
        topics: project.topics,
        stars: project.stars,
        forks: project.forks,
        commits: project.commits,
      }
    : null;

  const stream = await streamAssistantReply({
    mode,
    context: loaded.ctx,
    history: messages,
    project: projectForPrompt,
    jobDescription: jobDescription ?? null,
  }).catch((error) => {
    console.error("[ask] AI unavailable:", error instanceof Error ? error.message : error);
    return null;
  });

  if (!stream) {
    return NextResponse.json(
      { error: UNAVAILABLE_MESSAGE, code: "ai-error" },
      { status: 502 }
    );
  }

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}