import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Geist, Geist_Mono } from "next/font/google";
import { MotionConfig } from "framer-motion";
import { Analytics } from "@vercel/analytics/react";
import { site, siteUrl } from "@/config/site";
import { getCachedVisibleProjects } from "@/lib/projects";
import { ThemeProvider } from "@/components/theme-provider";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { CommandPaletteLoader, type PaletteProject } from "@/components/command-palette-loader";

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
    { media: "(prefers-color-scheme: light)", color: "#fbfbfd" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1d22" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${site.name} — ${site.title}`,
    template: `%s · ${site.name}`,
  },
  description: site.shortBio,
  keywords: [...site.keywords],
  authors: [{ name: site.name, url: `https://github.com/${site.githubUsername}` }],
  creator: site.name,
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteUrl,
    siteName: site.name,
    title: `${site.name} — ${site.title}`,
    description: site.shortBio,
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: site.name }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${site.name} — ${site.title}`,
    description: site.shortBio,
    images: ["/opengraph-image"],
  },
  alternates: {
    canonical: "/",
    types: { "application/rss+xml": "/feed.xml" },
  },
  icons: [{ rel: "icon", url: "/icon.svg", type: "image/svg+xml" }],
  manifest: "/manifest.webmanifest",
};

function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const projects = await getCachedVisibleProjects();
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
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-base focus:font-medium focus:text-primary-foreground focus:shadow-sm"
        >
          Skip to content
        </a>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
          storageKey="portfolio-theme"
        >
          <MotionConfig reducedMotion="user">
            <Navbar />
            <main id="main" className="flex-1">{children}</main>
            <Footer />
            <CommandPaletteLoader projects={paletteProjects} />
          </MotionConfig>
        </ThemeProvider>
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "Person",
                "@id": `${siteUrl}/#person`,
                name: site.name,
                url: siteUrl,
                image: `https://github.com/${site.githubUsername}.png`,
                sameAs: [
                  `https://github.com/${site.githubUsername}`,
                  site.linkedin,
                  site.twitter,
                ],
                jobTitle: site.title,
                email: `mailto:${site.email}`,
              },
              {
                "@type": "WebSite",
                "@id": `${siteUrl}/#website`,
                url: siteUrl,
                name: site.name,
                description: site.shortBio,
                publisher: { "@id": `${siteUrl}/#person` },
              },
            ],
          }}
        />
        <Analytics />
      </body>
    </html>
  );
}
