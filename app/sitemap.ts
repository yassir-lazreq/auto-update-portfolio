import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/config";
import { getCachedVisibleProjects, resolveCover } from "@/lib/projects";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const projects = await getCachedVisibleProjects();
  const now = new Date();

  const projectEntries = await Promise.all(
    projects.map(async (p) => {
      const cover = await resolveCover(p);
      return {
        url: `${siteUrl}/projects/${p.slug}`,
        lastModified: new Date(p.pushedAt ?? p.updatedAt),
        changeFrequency: "weekly" as const,
        priority: 0.6,
        images: cover && /^https?:\/\//.test(cover) ? [cover] : undefined,
      };
    })
  );

  return [
    { url: siteUrl, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${siteUrl}/projects`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/stats`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    { url: `${siteUrl}/ask`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
    ...projectEntries,
  ];
}
