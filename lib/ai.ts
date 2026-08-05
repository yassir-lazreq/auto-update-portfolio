import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const CACHE_DIR = path.join(process.cwd(), "data", ".cache");

function cachePath(repo: string) {
  return path.join(CACHE_DIR, `summary-${repo.replace(/[^a-zA-Z0-9_-]/g, "_")}.txt`);
}

function readCache(repo: string): string | null {
  try {
    const p = cachePath(repo);
    if (!existsSync(p)) return null;
    const [expires, ...rest] = readFileSync(p, "utf-8").split("\n");
    if (Number(expires) < Date.now()) return null;
    return rest.join("\n").trim();
  } catch {
    return null;
  }
}

function writeCache(repo: string, summary: string) {
  try {
    mkdirSync(CACHE_DIR, { recursive: true });
    const ttl = 7 * 24 * 3600 * 1000;
    writeFileSync(cachePath(repo), `${Date.now() + ttl}\n${summary}`, "utf-8");
  } catch {
    // cache is best-effort
  }
}

/**
 * Generate a short, human-friendly summary of a repository using its README.
 * Requires OPENAI_API_KEY. Falls back to a plain excerpt of the README.
 * Results are cached locally to avoid repeated API costs.
 */
export async function getAiSummary(
  repo: string,
  readme: string | null
): Promise<string | null> {
  if (!readme) return null;
  const cached = readCache(repo);
  if (cached) return cached;

  const apiKey = process.env.OPENAI_API_KEY;
  const baseUrl = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
  const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

  if (apiKey) {
    try {
      const excerpt = readme.replace(/```[\s\S]*?```/g, " ").slice(0, 6000);
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              content:
                "You summarize GitHub READMEs for a developer portfolio. Respond with 2-3 concise sentences (max 280 characters) describing what the project does and why it matters. No markdown, no emojis, no lead-ins like 'This project'.",
            },
            { role: "user", content: excerpt },
          ],
          max_tokens: 160,
          temperature: 0.4,
        }),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`AI ${res.status}`);
      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const summary = json.choices?.[0]?.message?.content?.trim();
      if (summary) {
        writeCache(repo, summary);
        return summary;
      }
    } catch {
      // fall through to excerpt
    }
  }

  return excerpt(readme);
}

function excerpt(readme: string): string | null {
  const plain = readme
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_|~`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return null;
  return plain.length > 320 ? `${plain.slice(0, 320).trimEnd()}…` : plain;
}
