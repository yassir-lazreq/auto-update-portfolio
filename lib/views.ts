import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const VIEWS_FILE = path.join(process.cwd(), "data", ".cache", "views.json");

type ViewsStore = Record<string, number>;

let memory: ViewsStore | null = null;

function load(): ViewsStore {
  if (memory) return memory;
  try {
    if (existsSync(VIEWS_FILE)) {
      memory = JSON.parse(readFileSync(VIEWS_FILE, "utf-8"));
    }
  } catch {
    // ignore
  }
  memory ??= {};
  return memory;
}

function save() {
  try {
    mkdirSync(path.dirname(VIEWS_FILE), { recursive: true });
    writeFileSync(VIEWS_FILE, JSON.stringify(memory ?? {}, null, 2), "utf-8");
  } catch {
    // best-effort persistence (works locally; ephemeral on serverless)
  }
}

async function kvGet(key: string): Promise<number | null> {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  try {
    const res = await fetch(`${url}/get/${key}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const json = (await res.json()) as { result: string | null };
    return json.result ? Number(json.result) : null;
  } catch {
    return null;
  }
}

async function kvIncr(key: string): Promise<number> {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return 0;
  try {
    const res = await fetch(`${url}/incr/${key}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return 0;
    const json = (await res.json()) as { result: number };
    return json.result ?? 0;
  } catch {
    return 0;
  }
}

/** Increment the view counter for a project. Returns the new total (0 if counting is unavailable). */
export async function incrementViews(slug: string): Promise<number> {
  if (process.env.KV_REST_API_URL) return kvIncr(`views:${slug}`);
  const store = load();
  const next = (store[slug] ?? 0) + 1;
  store[slug] = next;
  save();
  return next;
}

export async function getViews(slug: string): Promise<number> {
  if (process.env.KV_REST_API_URL) return (await kvGet(`views:${slug}`)) ?? 0;
  return load()[slug] ?? 0;
}
