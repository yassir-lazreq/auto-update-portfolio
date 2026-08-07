"use client";

import { createContext, useContext } from "react";
import type { PublicSite } from "@/lib/config/schemas";

/**
 * Serialized site configuration for client components. Fed once by the server
 * layout via getPublicSite() — the smallest slice of the private configuration
 * the frontend needs, keeping personal data out of client bundles by design.
 */
const SiteContext = createContext<PublicSite | null>(null);

export function SiteProvider({
  site,
  children,
}: {
  site: PublicSite;
  children: React.ReactNode;
}) {
  return <SiteContext.Provider value={site}>{children}</SiteContext.Provider>;
}

/** Read the public site configuration from a client component. */
export function useSite(): PublicSite {
  const site = useContext(SiteContext);
  if (!site) {
    throw new Error("useSite must be used within a <SiteProvider>");
  }
  return site;
}