"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function GlobalError({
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
    <html lang="en">
      <body>
        <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
          <p className="font-mono text-sm uppercase tracking-[0.3em] text-muted-foreground">
            500 · Fatal error
          </p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            The site hit a <span className="gradient-text">snag</span>
          </h1>
          <p className="mt-6 max-w-md text-muted-foreground">
            A fatal error occurred while rendering this page. The incident has been
            logged.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-10 inline-flex h-12 items-center rounded-lg bg-primary px-8 text-base font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
          >
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}