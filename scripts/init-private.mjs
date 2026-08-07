#!/usr/bin/env node
/**
 * Scaffolds the git-ignored `private/` folder from the committed
 * `private.example/` template (personal data for this portfolio).
 *
 *   npm run private:init
 *
 * Safe to run repeatedly: existing private files are never overwritten,
 * missing ones are copied from the template.
 */
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const exampleDir = path.join(root, "private.example");
const privateDir = path.join(root, "private");

if (!existsSync(exampleDir)) {
  console.error("[private:init] private.example/ is missing — cannot scaffold.");
  process.exit(1);
}

mkdirSync(privateDir, { recursive: true });

const copied = [];
let skipped = 0;
for (const entry of readdirSync(exampleDir)) {
  const src = path.join(exampleDir, entry);
  const dest = path.join(privateDir, entry);
  if (existsSync(dest)) {
    skipped++;
    continue;
  }
  cpSync(src, dest, { recursive: true });
  copied.push(entry);
}

console.log(`[private:init] Created ${privateDir}`);
if (copied.length > 0) console.log(`[private:init]   copied: ${copied.join(", ")}`);
if (skipped > 0) console.log(`[private:init]   kept existing: ${skipped} file(s) — edit them with your data.`);
console.log("[private:init] Remember: private/ is git-ignored; never commit real personal data.");
