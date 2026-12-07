import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Geist, Geist_Mono } from "next/font/google";
import { MotionConfig } from "framer-motion";
import { Analytics } from "@vercel/analytics/react";
import { siteUrl, getSEO, getSocials, getProfile, getPublicSite, getTwitterHandle } from "@/lib/config";
import { getCachedVisibleProjects } from "@/lib/projects";
import { ThemeProvider } from "@/components/theme-provider";
import { SiteProvider } from "@/components/site-provider";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { CommandPaletteLoader, type PaletteProject } from "@/components/command-palette-loader";
import { AssistantLauncher } from "@/components/assistant/assistant-launcher";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f1ea" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0e11" },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  const profile = getProfile();
  const seo = getSEO();
  const githubUrl = `https://github.com/${profile.githubUsername}`;
  const origin = seo.canonicalUrl ?? siteUrl;
  const description = seo.description ?? profile.shortBio;
  const title = seo.title ?? `${profile.name} — ${profile.title}`;
  const ogImage = seo.ogImage ? `/api/assets/${encodeURIComponent(seo.ogImage)}` : "/opengraph-image";
  const twitterHandle = getTwitterHandle();
  const languages =
    seo.alternateLocales.length > 0
      ? Object.fromEntries(seo.alternateLocales.map((locale) => [locale, `${origin}/`]))
      : undefined;
  return {
    metadataBase: new URL(origin),
    title: {
      default: title,
      template: seo.titleTemplate ?? `%s — ${profile.name}`,
    },
    description,
    keywords: [...seo.keywords],
    authors: [{ name: profile.name, url: githubUrl }],
    creator: profile.name,
    publisher: profile.name,
    robots: { index: !seo.noindex, follow: !seo.noindex },
    openGraph: {
      type: seo.ogType,
      locale: seo.locale,
      ...(seo.alternateLocales.length > 0 && { alternateLocale: seo.alternateLocales }),
      url: `${origin}/`,
      siteName: profile.name,
      title,
      description,
      images: [{ url: ogImage, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      site: twitterHandle,
      creator: twitterHandle,
      title,
      description,
      images: [ogImage],
    },
    alternates: {
      canonical: "/",
      ...(languages && { languages }),
      types: { "application/rss+xml": "/feed.xml" },
    },
    manifest: "/manifest.webmanifest",
  };
}

function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [projects, site] = await Promise.all([
    getCachedVisibleProjects().catch(() => []),
    Promise.resolve(getPublicSite()),
  ]);
  const profile = getProfile();
  const socials = getSocials();
  const seo = getSEO();
  const githubUrl = `https://github.com/${profile.githubUsername}`;
  const pageLang = (seo.locale.split(/[_-]/)[0] || "en").toLowerCase();
  const paletteProjects: PaletteProject[] = projects
    .map((p) => ({
      name: p.name,
      slug: p.slug,
      description: p.description,
      language: p.language,
      languageColor: p.languageColor,
      stars: p.stars,
    }))
    .sort((a, b) => b.stars - a.stars)
    .slice(0, 60);

  return (
    <html
      lang={pageLang}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-base focus:font-medium focus:text-primary-foreground focus:shadow-sm"
        >
          Skip to content
        </a>
        <SiteProvider site={site}>
          <ThemeProvider
            attribute="class"
            defaultTheme="dark"
            enableSystem={false}
            disableTransitionOnChange
            storageKey="portfolio-theme"
          >
            <MotionConfig reducedMotion="user">
              <Navbar />
              <main id="main" className="flex-1">
                {children}
              </main>
              <Footer />
              <CommandPaletteLoader projects={paletteProjects} />
              <AssistantLauncher
                site={{
                  name: site.name,
                  title: site.title,
                  githubUrl: `https://github.com/${site.githubUsername}`,
                  email: site.email,
                  linkedin: site.linkedin,
                  resumeUrl: site.resumeUrl,
                }}
                projects={paletteProjects}
              />
            </MotionConfig>
          </ThemeProvider>
        </SiteProvider>
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "Person",
                "@id": `${siteUrl}/#person`,
                name: profile.name,
                url: siteUrl,
                image: `${githubUrl}.png`,
                sameAs: [githubUrl, socials.linkedin, socials.twitter].filter(
                  (url): url is string => Boolean(url)
                ),
                jobTitle: profile.title,
                description: profile.shortBio,
                email: `mailto:${site.email}`,
                address: profile.country ? { "@type": "PostalAddress", addressCountry: profile.country } : undefined,
                knowsAbout: seo.keywords.length > 0 ? [...seo.keywords] : undefined,
              },
              {
                "@type": "WebSite",
                "@id": `${siteUrl}/#website`,
                url: siteUrl,
                name: profile.name,
                description: profile.shortBio,
                inLanguage: pageLang,
                publisher: { "@id": `${siteUrl}/#person` },
              },
              {
                "@type": "WebPage",
                "@id": `${siteUrl}/#webpage`,
                url: siteUrl,
                name: profile.name,
                description: profile.shortBio,
                isPartOf: { "@id": `${siteUrl}/#website` },
                about: { "@id": `${siteUrl}/#person` },
              },
            ],
          }}
        />
        <Analytics />
      </body>
    </html>
  );
}