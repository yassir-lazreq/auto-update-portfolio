"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pin,
  Save,
  ShieldAlert,
  Star,
} from "lucide-react";
import type { Overrides, ScoreBreakdown } from "@/lib/types";
import { formatNumber } from "@/lib/utils";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

type AdminProject = {
  name: string;
  slug: string;
  description: string | null;
  language: string | null;
  stars: number;
  score: number;
  breakdown: ScoreBreakdown;
  autoVisible: boolean;
  visibility: string[];
  isVisible: boolean;
  isFeatured: boolean;
  isFork: boolean;
  isArchived: boolean;
  commitCount: number;
  updatedAt: string;
  override: {
    featured: boolean;
    pinned: boolean;
    hidden: boolean;
    forceVisible: boolean;
    cover: string | null;
    customDescription: string | null;
    demo: string | null;
    order: number;
  };
};

type ApiResponse = {
  overrides: Overrides;
  projects: AdminProject[];
};

const EMPTY: Overrides = {
  featured: [],
  hidden: [],
  pinned: [],
  visible: [],
  order: [],
  covers: {},
  descriptions: {},
  demos: {},
  showForks: null,
  threshold: null,
};

function move<T>(list: T[], from: number, to: number): T[] {
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

export default function AdminPage() {
  const [token, setToken] = React.useState<string>(() => {
    if (typeof window === "undefined") return "";
    return sessionStorage.getItem("admin-token") ?? "";
  });
  const [authorized, setAuthorized] = React.useState<boolean | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [projects, setProjects] = React.useState<AdminProject[]>([]);
  const [overrides, setOverrides] = React.useState<Overrides>(EMPTY);
  const [query, setQuery] = React.useState("");
  const [saveMessage, setSaveMessage] = React.useState<string | null>(null);
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({});

  const load = React.useCallback(async (authToken: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin", {
        headers: authToken ? { "x-admin-token": authToken } : {},
      });
      if (res.status === 401) {
        setAuthorized(false);
        return;
      }
      if (!res.ok) throw new Error("failed");
      const data = (await res.json()) as ApiResponse;
      setOverrides(data.overrides);
      setProjects(data.projects);
      setAuthorized(true);
    } catch {
      setAuthorized(false);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    // Restore the saved admin session and load data once on mount — a genuine
    // external-system sync (the fetch inside `load` sets state asynchronously).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(token);
  }, [load, token]);

  const submitAuth = (e: React.FormEvent) => {
    e.preventDefault();
    sessionStorage.setItem("admin-token", token);
    setToken(token);
  };

  const update = (patch: Partial<Overrides>) => setOverrides((o) => ({ ...o, ...patch }));

  const toggleInList = (key: "featured" | "hidden" | "pinned" | "visible", name: string) => {
    const list = overrides[key];
    update({ [key]: list.includes(name) ? list.filter((n) => n !== name) : [...list, name] });
  };

  const toggleExpanded = (name: string) =>
    setExpanded((e) => ({ ...e, [name]: !e[name] }));

  const save = async () => {
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "x-admin-token": token } : {}),
        },
        body: JSON.stringify(overrides),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      setSaveMessage(res.ok ? (json.message ?? "Saved.") : `Error: ${json.error ?? res.status}`);
    } catch {
      setSaveMessage("Network error — changes not saved.");
    } finally {
      setSaving(false);
    }
  };

  const filtered = projects.filter((p) =>
    `${p.name} ${p.description ?? ""} ${p.language ?? ""}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 sm:py-28">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            Pin, feature, hide or reorder repositories — no code changes needed. Overrides are
            saved to <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">data/overrides.json</code>{" "}
            and committed back to GitHub when configured.
          </p>
        </div>
        {authorized && (
          <Button onClick={save} disabled={saving} variant="gradient">
            {saving ? <Loader2 className="animate-spin" /> : <Save />}
            Save changes
          </Button>
        )}
      </div>

      <AnimatePresence>
        {saveMessage && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-6 flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-4 py-3 text-sm"
            role="status"
          >
            <Check className="size-4 shrink-0 text-primary" />
            {saveMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {authorized === false && (
        <Card className="mx-auto max-w-md p-8">
          <form onSubmit={submitAuth} className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <KeyRound className="size-5" />
              </span>
              <div>
                <p className="font-semibold">Admin access</p>
                <p className="text-xs text-muted-foreground">
                  This server is protected by ADMIN_PASSWORD.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-token">Password</Label>
              <Input
                id="admin-token"
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="••••••••"
                autoFocus
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="animate-spin" />}
              Unlock dashboard
            </Button>
          </form>
        </Card>
      )}

      {authorized && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <Card className="flex items-center justify-between p-4">
              <span className="text-sm text-muted-foreground">Repositories</span>
              <span className="font-mono text-lg font-semibold tabular-nums">
                {projects.length}
              </span>
            </Card>
            <Card className="flex items-center justify-between p-4">
              <span className="text-sm text-muted-foreground">Visible</span>
              <span className="font-mono text-lg font-semibold tabular-nums text-primary">
                {projects.filter((p) => p.isVisible).length}
              </span>
            </Card>
            <Card className="flex items-center justify-between p-4">
              <span className="text-sm text-muted-foreground">Featured</span>
              <span className="font-mono text-lg font-semibold tabular-nums text-primary">
                {overrides.featured.length + overrides.pinned.length}
              </span>
            </Card>
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter repositories…"
              className="max-w-xs"
              aria-label="Filter repositories"
            />
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Show forks
              <Switch
                checked={overrides.showForks ?? false}
                onCheckedChange={(checked) => update({ showForks: checked })}
              />
            </label>
          </div>

          <div className="space-y-3">
            {filtered.map((project) => {
              const expandedState = expanded[project.name];
              const orderPos = overrides.order.indexOf(project.name);
              return (
                <Card key={project.name} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleExpanded(project.name)}
                          className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold hover:text-primary"
                          aria-expanded={expandedState}
                        >
                          {project.name}
                          {expandedState ? (
                            <ChevronUp className="size-3.5 text-muted-foreground" />
                          ) : (
                            <ChevronDown className="size-3.5 text-muted-foreground" />
                          )}
                        </button>
                        {project.isFork && <Badge variant="muted">fork</Badge>}
                        {project.isArchived && <Badge variant="muted">archived</Badge>}
                        {project.isFeatured && <Badge variant="soft">featured</Badge>}
                        {!project.isVisible && <Badge variant="muted">hidden</Badge>}
                        {project.isVisible && (
                          <Badge className="bg-primary/10 text-primary">visible</Badge>
                        )}
                      </div>
                      <p className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Star className="size-3" />
                          {formatNumber(project.stars)}
                        </span>
                        {project.language && <span>{project.language}</span>}
                        <span>score {project.score}</span>
                        <span>
                          updated <TimeAgo iso={project.updatedAt} />
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={orderPos <= 0}
                        onClick={() =>
                          update({
                            order: move(overrides.order, orderPos, orderPos - 1),
                          })
                        }
                        className="flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30"
                        aria-label={`Move ${project.name} up`}
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={orderPos < 0 || orderPos >= overrides.order.length - 1}
                        onClick={() =>
                          update({
                            order: move(overrides.order, orderPos, orderPos + 1),
                          })
                        }
                        className="flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30"
                        aria-label={`Move ${project.name} down`}
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-4">
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Bookmark className="size-3.5" />
                        Featured
                        <Switch
                          checked={project.override.featured}
                          onCheckedChange={() => toggleInList("featured", project.name)}
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Pin className="size-3.5" />
                        Pin
                        <Switch
                          checked={project.override.pinned}
                          onCheckedChange={() => toggleInList("pinned", project.name)}
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Eye className="size-3.5" />
                        Show
                        <Switch
                          checked={project.override.forceVisible}
                          onCheckedChange={() => toggleInList("visible", project.name)}
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <EyeOff className="size-3.5" />
                        Hide
                        <Switch
                          checked={project.override.hidden}
                          onCheckedChange={() => toggleInList("hidden", project.name)}
                        />
                      </label>
                    </div>
                  </div>

                  <AnimatePresence>
                    {expandedState && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
                          <div className="space-y-1.5">
                            <Label className="text-xs text-muted-foreground">Cover image URL</Label>
                            <Input
                              value={overrides.covers[project.name] ?? ""}
                              onChange={(e) =>
                                update({
                                  covers: {
                                    ...overrides.covers,
                                    [project.name]: e.target.value,
                                  },
                                })
                              }
                              placeholder="https://…/cover.png"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-xs text-muted-foreground">
                              Custom description
                            </Label>
                            <Input
                              value={overrides.descriptions[project.name] ?? ""}
                              onChange={(e) =>
                                update({
                                  descriptions: {
                                    ...overrides.descriptions,
                                    [project.name]: e.target.value,
                                  },
                                })
                              }
                              placeholder="One-liner used on cards"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-xs text-muted-foreground">Demo URL</Label>
                            <Input
                              value={overrides.demos[project.name] ?? ""}
                              onChange={(e) =>
                                update({
                                  demos: { ...overrides.demos, [project.name]: e.target.value },
                                })
                              }
                              placeholder="https://…"
                            />
                          </div>
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                          <span className="text-xs text-muted-foreground">Auto-visibility:</span>
                          {project.visibility.map((reason) => (
                            <Badge
                              key={reason}
                              variant={project.isVisible ? "soft" : "muted"}
                              className="font-normal"
                            >
                              {reason}
                            </Badge>
                          ))}
                          <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <ShieldAlert className="size-3.5" />
                            breakdown:
                            {Object.entries(project.breakdown)
                              .map(([key, value]) => `${key} +${value}`)
                              .join(", ") || " —"}
                          </span>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </Card>
              );
            })}
            {filtered.length === 0 && (
              <p className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                No repositories match “{query}”.
              </p>
            )}
          </div>
        </>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading repositories…
        </div>
      )}
    </div>
  );
}
