import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site";
import { getCachedVisibleProjects } from "@/lib/projects";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const projects = await getCachedVisibleProjects();
  const now = new Date();

  return [
    { url: siteUrl, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${siteUrl}/projects`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/stats`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    ...projects.map((p) => ({
      url: `${siteUrl}/projects/${p.slug}`,
      lastModified: new Date(p.pushedAt ?? p.updatedAt),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
