import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { getContact } from "@/lib/config";
import { rateLimitByIp } from "@/lib/rate-limit";
import { safeEqual } from "@/lib/secure-compare";
import { getProjects, readOverrides, writeOverrides, OVERRIDES_PATH } from "@/lib/projects";
import type { Overrides } from "@/lib/types";

const overridesSchema = z.object({
  featured: z.array(z.string()).default([]),
  hidden: z.array(z.string()).default([]),
  pinned: z.array(z.string()).default([]),
  visible: z.array(z.string()).default([]),
  order: z.array(z.string()).default([]),
  covers: z.record(z.string(), z.string()).default({}),
  descriptions: z.record(z.string(), z.string()).default({}),
  demos: z.record(z.string(), z.string()).default({}),
  showForks: z.boolean().nullable().default(null),
  threshold: z.number().int().min(0).max(200).nullable().default(null),
});

function isAuthorized(request: Request): boolean {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) {
    // The dashboard is only open without a password in local development;
    // in production it must be explicitly enabled via ADMIN_PASSWORD.
    return process.env.NODE_ENV !== "production";
  }
  const token = request.headers.get("x-admin-token");
  return Boolean(token && safeEqual(token, password));
}

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized — ADMIN_PASSWORD is set on the server." }, { status: 401 });
}

/** Full project list with scores and visibility reasons — powers the dashboard. */
export async function GET(request: Request) {
  const limited = rateLimitByIp(request, "admin");
  if (limited) return limited;
  if (!isAuthorized(request)) return unauthorized();
  const [projects, overrides] = await Promise.all([getProjects(), Promise.resolve(readOverrides())]);
  return NextResponse.json({
    overrides,
    projects: projects.map((p) => ({
      name: p.name,
      slug: p.slug,
      description: p.description,
      language: p.language,
      stars: p.stars,
      score: p.score,
      breakdown: p.breakdown,
      autoVisible: p.autoVisible,
      visibility: p.visibility,
      isVisible: p.isVisible,
      isFeatured: p.isFeatured,
      isFork: p.isFork,
      isArchived: p.isArchived,
      commitCount: p.commitCount,
      updatedAt: p.updatedAt,
      override: p.override,
    })),
  });
}

/** Persist overrides to data/overrides.json and, when configured, commit to GitHub. */
export async function POST(request: Request) {
  const limited = rateLimitByIp(request, "admin");
  if (limited) return limited;
  if (!isAuthorized(request)) return unauthorized();
  const parsed = overridesSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid overrides payload", details: parsed.error.flatten() }, { status: 400 });
  }
  const overrides = parsed.data as Overrides;

  const fileResult = writeOverrides(overrides);

  let githubResult: { committed: boolean; url?: string; error?: string } | null = null;
  const repo = process.env.GITHUB_REPO;
  const token = process.env.GITHUB_TOKEN;
  if (repo && token) {
    githubResult = await commitToGitHub(repo, token, overrides);
  }

  revalidateTag("github", "max");
  const parts: string[] = [];
  if (fileResult.ok) parts.push("Saved locally to data/overrides.json.");
  else parts.push(`Local save unavailable on this server (${fileResult.error}).`);
  if (githubResult?.committed) parts.push("Committed to GitHub.");
  else if (githubResult) parts.push(githubResult.error ?? "GitHub commit failed.");
  else parts.push("Set GITHUB_REPO to also commit overrides to your repository.");

  return NextResponse.json({
    ok: true,
    savedTo: OVERRIDES_PATH,
    github: githubResult,
    message: parts.join(" "),
  });
}

async function commitToGitHub(
  repo: string,
  token: string,
  overrides: Overrides
): Promise<{ committed: boolean; url?: string; error?: string }> {
  const branch = process.env.GITHUB_BRANCH ?? "main";
  const path = "data/overrides.json";
  const api = `https://api.github.com/repos/${repo}/contents/${path}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "portfolio-admin",
  };
  try {
    const existing = await fetch(api + `?ref=${branch}`, { headers });
    let sha: string | undefined;
    if (existing.ok) {
      const json = (await existing.json()) as { sha: string };
      sha = json.sha;
    } else if (existing.status !== 404) {
      // A 404 just means the file does not exist yet (create path); any
      // other failure is a real error (bad token, wrong repo, ...).
      if (existing.status === 401 || existing.status === 403) {
        return { committed: false, error: "GitHub rejected the token (401/403) — check GITHUB_TOKEN's repo access." };
      }
      return {
        committed: false,
        error: `Could not read data/overrides.json on ${branch} (GitHub ${existing.status}).`,
      };
    }
    const res = await fetch(api, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        message: "chore: update portfolio overrides",
        content: Buffer.from(JSON.stringify(overrides, null, 2) + "\n").toString("base64"),
        sha,
        branch,
        committer: { name: "Portfolio Admin", email: getContact().email },
      }),
    });
    if (res.status === 409) {
      // The file changed since we read its SHA — the admin should retry.
      return { committed: false, error: "Conflict — data/overrides.json changed since it was read; retry the save." };
    }
    if (!res.ok) {
      const detail = await res.text();
      // GitHub error bodies never echo the token; still truncate to keep
      // the message compact and avoid echoing unrelated response internals.
      return { committed: false, error: `GitHub update failed (${res.status}): ${detail.slice(0, 200)}` };
    }
    const json = (await res.json()) as { content?: { html_url?: string } };
    return { committed: true, url: json.content?.html_url };
  } catch (error) {
    return { committed: false, error: error instanceof Error ? error.message : "network error" };
  }
}
