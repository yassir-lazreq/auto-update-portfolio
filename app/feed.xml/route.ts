import { getProfile, siteUrl } from "@/lib/config";
import { getCachedVisibleProjects } from "@/lib/projects";
import { stripMarkdown } from "@/lib/utils";

export async function GET() {
  const projects = await getCachedVisibleProjects();
  const profile = getProfile();
  const now = new Date().toUTCString();

  const items = projects
    .map((p) => {
      const description = stripMarkdown(p.description ?? `Open-source project by ${profile.name}`, 300);
      return `
  <item>
    <title><![CDATA[${p.name}]]></title>
    <link>${siteUrl}/projects/${p.slug}</link>
    <guid>${siteUrl}/projects/${p.slug}</guid>
    <description><![CDATA[${description}]]></description>
    <pubDate>${new Date(p.pushedAt ?? p.updatedAt).toUTCString()}</pubDate>
  </item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${profile.name} — Projects</title>
    <link>${siteUrl}</link>
    <description>${profile.shortBio}</description>
    <language>en-us</language>
    <lastBuildDate>${now}</lastBuildDate>
    <atom:link href="${siteUrl}/feed.xml" rel="self" type="application/rss+xml"/>${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "s-maxage=3600, stale-while-revalidate",
    },
  });
}
