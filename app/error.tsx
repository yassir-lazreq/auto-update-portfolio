"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <section className="relative flex min-h-[60vh] flex-col items-center justify-center px-6 py-24 text-center">
      <div className="bg-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative">
        <p className="mb-6 font-mono text-sm uppercase tracking-[0.3em] text-muted-foreground">
          500 · Something broke
        </p>
        <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
          This page hit a <span className="gradient-text">snag</span>
        </h1>
        <p className="mx-auto mt-6 max-w-md text-muted-foreground">
          An unexpected error occurred. The incident has been logged — try again, and
          it will likely be back to normal.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-10 inline-flex h-12 items-center rounded-lg bg-primary px-8 text-base font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 hover:shadow-md hover:shadow-primary/25"
        >
          Try again
        </button>
      </div>
    </section>
  );
}