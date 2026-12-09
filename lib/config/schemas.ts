import { z } from "zod";

/**
 * Zod schemas for the private configuration layer (`private/`, with
 * `private.example/` as the committed fallback template).
 *
 * Every schema is strict: unknown keys produce a validation error with the
 * offending field name instead of being silently ignored, catching typos the
 * moment a file is loaded.
 *
 * All public types are inferred from these schemas — there are no hand-written
 * interfaces duplicating the configuration shape.
 */

/** A single navigation entry rendered in the navbar and footer. */
export const navItemSchema = z.object({
  label: z.string().min(1),
  href: z.string().min(1),
});
export type NavItem = z.infer<typeof navItemSchema>;

/**
 * `private/profile.json` — the core identity of the site owner.
 * `githubUsername` is the handle used for every GitHub API call and link; the
 * social section derives the profile URL from it, keeping it the single source
 * of truth.
 */
export const profileSchema = z
  .object({
    /** Full display name, e.g. "Yassir Lazreq". */
    name: z.string().min(1).describe("Full display name"),
    /** Short initials for the navbar/OG badge, e.g. "YL". Defaults to name initials. */
    monogram: z.string().min(1).max(4).optional(),
    /** Job title shown in the hero, metadata and about card, e.g. "Full-Stack Software Engineer". */
    title: z.string().min(1),
    /** One-line hook shown in the hero. */
    headline: z.string().min(1),
    /** One or two sentence summary used for SEO, RSS and cards. */
    shortBio: z.string().min(1),
    /** Long-form biography paragraphs shown in the About section. */
    bio: z.array(z.string().min(1)).min(1),
    /** Free-form location, e.g. "Algeria". Also readable as city/country below. */
    location: z.string().min(1),
    /** Optional structured location fields. */
    country: z.string().optional(),
    city: z.string().optional(),
    timezone: z.string().optional(),
    /** Availability badge in the hero, e.g. "Open to new opportunities". Omit to hide. */
    availability: z.string().optional(),
    /** GitHub handle — feeds every API call, link and the "@handle" in nav/footer. */
    githubUsername: z.string().min(1).regex(/^[a-zA-Z0-9-]+$/),
    /** Optional; currently informational only. */
    birthday: z.string().optional(),
    /**
     * Per-locale overrides for the narrative fields. The base fields stay in
     * the default language; visitors switching language get these values.
     */
    translations: z
      .object({
        en: z
          .object({
            title: z.string().min(1).optional(),
            headline: z.string().min(1).optional(),
            shortBio: z.string().min(1).optional(),
            bio: z.array(z.string().min(1)).optional(),
            availability: z.string().optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type ProfileConfig = z.infer<typeof profileSchema>;

/**
 * `private/social.json` — social platform links. All optional; only the ones
 * present are rendered. Unknown keys are captured in `extra` and exposed via
 * `getSocials()` so new platforms can be added without schema changes.
 */
export const socialSchema = z
  .object({
    github: z.url().optional(),
    linkedin: z.url().optional(),
    twitter: z.url().optional(),
    instagram: z.url().optional(),
    discord: z.string().optional(),
    youtube: z.url().optional(),
    medium: z.url().optional(),
    devto: z.url().optional(),
  })
  .catchall(z.string());
export type SocialConfig = z.infer<typeof socialSchema>;

/**
 * `private/contact.json` — direct contact channels. Email is required and is
 * the recipient of the contact form (`/api/contact`).
 */
export const contactSchema = z
  .object({
    email: z.email().describe("Recipient of the contact form and mailto links"),
    phone: z.string().optional(),
    whatsapp: z.string().optional(),
    /** A site or project website different from the portfolio URL. */
    website: z.url().optional(),
    /** Postal address, optional. */
    address: z.string().optional(),
  })
  .strict();
export type ContactConfig = z.infer<typeof contactSchema>;

/**
 * `private/seo.json` — search-engine metadata not already covered by profile
 * and social (identity, locations and links live there; this file only adds
 * what is missing). Keep keywords honest and targeted — no keyword stuffing.
 */
export const seoSchema = z
  .object({
    /** Site-wide title; defaults to `${profile.name} — ${profile.title}`. */
    title: z.string().min(1).optional(),
    /** Child-page title template; `%s` is replaced by the page title. Defaults to `%s — ${profile.name}`. */
    titleTemplate: z.string().min(1).optional(),
    /** Search keywords: name/role/location phrases. Merged with profile defaults. */
    keywords: z.array(z.string().min(1)).default([]),
    /** Optional override of `profile.shortBio` for the meta description. */
    description: z.string().min(1).optional(),
    /** Page language and og:locale, e.g. "en_US". */
    locale: z.string().default("en_US"),
    /** Locales with translated versions of the same pages (emits hreflang). Empty = none. */
    alternateLocales: z.array(z.string()).default([]),
    /** Canonical origin override; defaults to NEXT_PUBLIC_SITE_URL. */
    canonicalUrl: z.url().optional(),
    /** Twitter/X handle ("@name" or "name"); defaults to the handle from social.json. */
    twitterHandle: z
      .string()
      .regex(/^@?[A-Za-z0-9_]{1,15}$/)
      .optional(),
    /** OpenGraph type, defaults to "website". */
    ogType: z
      .enum([
        "website",
        "article",
        "book",
        "profile",
        "music.song",
        "music.album",
        "music.playlist",
        "music.radio_station",
        "video.movie",
        "video.episode",
        "video.tv_show",
        "video.other",
      ])
      .default("website"),
    /** Optional filename (from private/images or private.example/images) for the OG image. */
    ogImage: z.string().min(1).optional(),
    /** Set true to keep the whole site out of search indexes (staging, etc.). */
    noindex: z.boolean().default(false),
  })
  .strict();
export type SeoConfig = z.infer<typeof seoSchema>;

/**
 * `private/analytics.json` — analytics provider configuration. Identifiers
 * rendered into public HTML are fine here; API *secrets* (Sentry DSN,
 * Resend, OpenAI, GitHub tokens) belong in the environment, never here.
 */
export const analyticsSchema = z
  .object({
    vercel: z
      .object({
        enabled: z.boolean().default(false),
      })
      .optional(),
    plausible: z
      .object({
        enabled: z.boolean().default(false),
        /** Public Plausible share name, e.g. "your-site". Travels into the snippet URL. */
        site: z.string().min(1).optional(),
        /** Optional custom script origin. */
        src: z.url().optional(),
      })
      .optional(),
    umami: z
      .object({
        enabled: z.boolean().default(false),
        websiteId: z.string().min(1).optional(),
        src: z.url().optional(),
      })
      .optional(),
    gtag: z
      .object({
        enabled: z.boolean().default(false),
        id: z.string().min(1).optional(),
      })
      .optional(),
  })
  .strict();
export type AnalyticsConfig = z.infer<typeof analyticsSchema>;

/** A single work history entry (`private/experience.json`). */
export const experienceEntrySchema = z
  .object({
    role: z.string().min(1),
    company: z.string().min(1),
    companyUrl: z.url().optional(),
    period: z.string().min(1),
    location: z.string().optional(),
    current: z.boolean().default(false),
    description: z.string().min(1),
    stack: z.array(z.string()).default([]),
    translations: z
      .object({
        en: z
          .object({
            role: z.string().min(1).optional(),
            description: z.string().min(1).optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type ExperienceEntry = z.infer<typeof experienceEntrySchema>;
export const experienceSchema = z.array(experienceEntrySchema).default([]);

/** A single entry in `private/education.json`. */
export const educationEntrySchema = z
  .object({
    degree: z.string().min(1),
    school: z.string().min(1),
    period: z.string().min(1),
    location: z.string().optional(),
    description: z.string().min(1),
    current: z.boolean().default(false),
    translations: z
      .object({
        en: z
          .object({
            degree: z.string().min(1).optional(),
            description: z.string().min(1).optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type EducationEntry = z.infer<typeof educationEntrySchema>;
export const educationSchema = z.array(educationEntrySchema).default([]);

/**
 * `private/projects.json` — optional *manual* curation layer. Applied as
 * defaults, so anything the admin dashboard writes to `data/overrides.json`
 * wins. Mirrors the `Overrides` shape used by the admin tooling.
 */
export const overridesSchema = z
  .object({
    featured: z.array(z.string()).default([]),
    hidden: z.array(z.string()).default([]),
    pinned: z.array(z.string()).default([]),
    visible: z.array(z.string()).default([]),
    order: z.array(z.string()).default([]),
    covers: z.record(z.string(), z.string().min(1)).default({}),
    descriptions: z.record(z.string(), z.string().min(1)).default({}),
    demos: z.record(z.string(), z.string().min(1)).default({}),
    showForks: z.boolean().nullable().default(null),
    threshold: z.number().nullable().default(null),
  })
  .strict();
export type OverridesConfig = z.infer<typeof overridesSchema>;

/** The serializable slice of configuration sent to client components. */
export const publicSiteSchema = z.object({
  name: z.string(),
  monogram: z.string(),
  title: z.string(),
  shortBio: z.string(),
  headline: z.string(),
  availability: z.string().nullable(),
  location: z.string(),
  email: z.string(),
  githubUsername: z.string(),
  linkedin: z.string().nullable(),
  twitter: z.string().nullable(),
  resumeUrl: z.string().nullable(),
  /** Always resolved: a private `images/avatar.*` file or the GitHub profile photo. */
  avatar: z.string(),
  nav: z.array(navItemSchema),
});
export type PublicSite = z.infer<typeof publicSiteSchema>;