import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * Rebuild the private config folder from `PRIVATE_CONFIG_BUNDLE`.
 *
 * Deployments built from Git never contain `private/` (it is git-ignored), so
 * the same files travel as one base64 JSON blob in an encrypted environment
 * variable. The bundle is unpacked into a writable temp folder on first use and
 * the folder name is content-addressed, so a changed bundle never reuses a
 * half-written directory.
 *
 * Entries are `"<relative path>": "<text>"` for text files or
 * `"<relative path>": { base64: "<data>" }` for binaries.
 */
export function materializeBundle(raw: string): string | null {
  try {
    const bundle = JSON.parse(Buffer.from(raw, "base64").toString("utf8")) as Record<
      string,
      string | { base64?: string }
    >;
    if (!bundle || typeof bundle !== "object" || Array.isArray(bundle)) return null;

    const digest = createHash("sha256").update(raw).digest("hex").slice(0, 12);
    const dir = path.join(tmpdir(), `portfolio-private-${digest}`);
    const marker = path.join(dir, ".complete");
    if (existsSync(marker)) return dir;

    mkdirSync(dir, { recursive: true });
    for (const [relative, value] of Object.entries(bundle)) {
      const safe = relative.replace(/\\/g, "/");
      if (!safe || safe.startsWith("/") || safe.includes("..")) continue;
      const target = path.join(dir, safe);
      mkdirSync(path.dirname(target), { recursive: true });
      if (typeof value === "string") {
        writeFileSync(target, value, "utf8");
      } else if (value && typeof value.base64 === "string") {
        writeFileSync(target, Buffer.from(value.base64, "base64"));
      }
    }
    // Marker written last: a crash mid-unpack can never look like a good folder.
    writeFileSync(marker, digest, "utf8");
    return dir;
  } catch {
    return null;
  }
}
