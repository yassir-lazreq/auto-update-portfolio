"use client";

import dynamic from "next/dynamic";
import type { PaletteProject } from "@/components/command-palette";

export type { PaletteProject } from "@/components/command-palette";

/**
 * Lazy-loads the command palette so its chunk (radix dialog, search, icons)
 * is not part of the initial bundle of every page. The palette is a
 * Cmd/Ctrl-K affordance — never needed for first paint.
 */
const CommandPalette = dynamic(
  () => import("@/components/command-palette").then((m) => m.CommandPalette),
  {
    ssr: false,
    loading: () => null,
  }
);

export function CommandPaletteLoader({ projects }: { projects: PaletteProject[] }) {
  return <CommandPalette projects={projects} />;
}
