import { NextResponse, type NextRequest } from "next/server";
import {
  detectLocale,
  isLocale,
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  stripLocale,
} from "@/lib/i18n/config";

/**
 * Clean-URL internationalization.
 *
 * Every page lives under `app/[lang]`, but visitors never see the segment:
 * the proxy rewrites `/projects` to `/fr/projects` (or `/en/projects`) based on
 * the saved cookie or the browser's `Accept-Language`. Open `/fr/...` or
 * `/en/...` explicitly and the proxy remembers the choice and redirects to the
 * canonical, prefix-free URL.
 */

const COOKIE_OPTIONS = {
  path: "/",
  maxAge: LOCALE_COOKIE_MAX_AGE,
  sameSite: "lax" as const,
};

const LOCALE_PREFIX = /^\/(fr|en)(?=\/|$)/;

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;

  // Canonicalize explicit locale prefixes: remember the choice, drop the prefix.
  const prefixed = pathname.match(LOCALE_PREFIX);
  if (prefixed) {
    const url = request.nextUrl.clone();
    url.pathname = stripLocale(pathname);
    const response = NextResponse.redirect(url);
    response.cookies.set(LOCALE_COOKIE, prefixed[1], COOKIE_OPTIONS);
    return response;
  }

  const saved = isLocale(cookieLocale) ? cookieLocale : null;
  const locale = saved ?? detectLocale(request.headers.get("accept-language"));

  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;

  const response = NextResponse.rewrite(url);
  if (!saved) {
    response.cookies.set(LOCALE_COOKIE, locale, COOKIE_OPTIONS);
  }
  response.headers.append("Vary", "Accept-Language");
  return response;
}

export const config = {
  // Skip API routes, Next internals, the root OG image and static assets.
  matcher: ["/((?!api/|_next/|_vercel/|opengraph-image|.*\\..*).*)"],
};
