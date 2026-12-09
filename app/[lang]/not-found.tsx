import type { Metadata } from "next";
import Link from "next/link";
import { getPublicSite } from "@/lib/config";
import { getTranslator } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return {
    title: t("notFound.title"),
    description: t("notFound.description"),
    robots: { index: false, follow: false },
  };
}

export default async function NotFound() {
  const { locale, t } = await getTranslator();
  const { name } = getPublicSite(locale);
  return (
    <section className="relative flex min-h-[60vh] flex-col items-center justify-center px-6 py-24 text-center">
      <div className="bg-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative">
        <p className="mb-6 font-mono text-sm uppercase tracking-[0.3em] text-muted-foreground">
          {t("notFound.code")} · {t("notFound.title")}
        </p>
        <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
          {t("notFound.lead")}{" "}
          <span className="gradient-text">{t("notFound.leadAccent")}</span>
        </h1>
        <p className="mx-auto mt-6 max-w-md text-muted-foreground">
          {t("notFound.body", { name })}
        </p>
        <Link
          href="/"
          className="mt-10 inline-flex h-12 items-center rounded-lg bg-primary px-8 text-base font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 hover:shadow-md hover:shadow-primary/25"
        >
          {t("notFound.back")}
        </Link>
      </div>
    </section>
  );
}
