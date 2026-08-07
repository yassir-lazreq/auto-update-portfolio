import type { Metadata } from "next";
import Link from "next/link";
import { getPublicSite } from "@/lib/config";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page does not exist or has been moved.",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  const { name } = getPublicSite();
  return (
    <section className="relative flex min-h-[60vh] flex-col items-center justify-center px-6 py-24 text-center">
      <div className="bg-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative">
        <p className="mb-6 font-mono text-sm uppercase tracking-[0.3em] text-muted-foreground">
          404 · Not Found
        </p>
        <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
          This page went <span className="gradient-text">missing</span>
        </h1>
        <p className="mx-auto mt-6 max-w-md text-muted-foreground">
          The page you are looking for does not exist or has been moved. Let&apos;s get
          you back to {name}&apos;s work.
        </p>
        <Link
          href="/"
          className="mt-10 inline-flex h-12 items-center rounded-lg bg-primary px-8 text-base font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 hover:shadow-md hover:shadow-primary/25"
        >
          Back to home
        </Link>
      </div>
    </section>
  );
}