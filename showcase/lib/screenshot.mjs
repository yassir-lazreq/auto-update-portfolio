/**
 * Headless screenshot capture with a sanity gate.
 *
 * A 200 response is not proof that a page works, so every capture is checked
 * for blank/error/login-wall output before it is allowed into the manifest.
 * Rejected captures fall through to the next source (README image, cover).
 */

const ERROR_PATTERNS = [
  /application error/i,
  /internal server error/i,
  /something went wrong/i,
  /this page (could not|can['’]t) be found/i,
  /page not found/i,
  /404 not found/i,
  /this site can['’]t be reached/i,
  /deployment (not found|has been disabled)/i,
  /there isn['’]t a github pages site here/i,
  /site not found/i,
  /repository not found/i,
  /503 service (temporarily )?unavailable/i,
  /502 bad gateway/i,
];

let browserPromise = null;

async function getBrowser() {
  if (!browserPromise) {
    browserPromise = (async () => {
      const { chromium } = await import("playwright");
      return chromium.launch({
        headless: true,
        args: ["--disable-dev-shm-usage", "--no-first-run", "--disable-extensions"],
      });
    })();
  }
  return browserPromise;
}

export async function closeBrowser() {
  if (!browserPromise) return;
  try {
    const browser = await browserPromise;
    await browser.close();
  } catch {
    // already closed
  } finally {
    browserPromise = null;
  }
}

/**
 * @returns {Promise<{ok: boolean, reason?: string, buffer?: Buffer, meta?: object}>}
 */
export async function captureUrl(url, { width = 1280, height = 720, timeoutMs = 35_000 } = {}) {
  const browser = await getBrowser();
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    locale: "en-US",
    colorScheme: "light",
    ignoreHTTPSErrors: false,
    reducedMotion: "no-preference",
  });

  const page = await context.newPage();
  page.setDefaultTimeout(timeoutMs);

  try {
    const response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: timeoutMs,
    });
    if (response && response.status() >= 400) {
      return { ok: false, reason: `http_${response.status()}` };
    }

    // Wait for webfonts so text is not captured mid-swap.
    await page.evaluate(() => document.fonts?.ready).catch(() => {});

    // Walk the page once so lazy-loaded images and reveal-on-scroll sections
    // actually render, then return to the top for a stable composition.
    await page
      .evaluate(async () => {
        const step = Math.round(window.innerHeight * 0.9);
        const limit = Math.min(document.documentElement.scrollHeight, step * 6);
        for (let y = 0; y < limit; y += step) {
          window.scrollTo(0, y);
          await new Promise((resolve) => setTimeout(resolve, 220));
        }
        window.scrollTo(0, 0);
        await new Promise((resolve) => setTimeout(resolve, 250));
      })
      .catch(() => {});

    // Give in-flight images a bounded chance to finish.
    await page
      .waitForFunction(
        () => Array.from(document.images).every((img) => img.complete || img.loading === "lazy"),
        { timeout: 4_000 }
      )
      .catch(() => {});

    await page.waitForLoadState("networkidle", { timeout: 6_000 }).catch(() => {});
    await page.waitForTimeout(900);

    const meta = await page.evaluate(() => {
      window.scrollTo(0, 0);
      const body = document.body;
      const text = (body?.innerText || "").replace(/\s+/g, " ").trim();
      const elements = body ? body.querySelectorAll("*").length : 0;
      const passwordInputs = body ? body.querySelectorAll('input[type="password"]').length : 0;
      const images = body ? body.querySelectorAll("img").length : 0;
      const canvas = body ? body.querySelectorAll("canvas,svg,video").length : 0;
      const scrollHeight = Math.max(
        document.documentElement?.scrollHeight || 0,
        body?.scrollHeight || 0
      );
      return {
        title: document.title || "",
        url: location.href,
        textLength: text.length,
        elements,
        passwordInputs,
        images,
        canvas,
        scrollHeight,
        sample: text.slice(0, 400),
      };
    });

    const haystack = `${meta.title} ${meta.sample}`;
    const errorPattern = ERROR_PATTERNS.find((pattern) => pattern.test(haystack));
    if (errorPattern) {
      return { ok: false, reason: `error_page:${errorPattern.source.slice(0, 40)}`, meta };
    }
    if (meta.textLength < 40 && meta.images === 0 && meta.canvas === 0) {
      return { ok: false, reason: "blank_page", meta };
    }
    if (meta.elements < 8) {
      return { ok: false, reason: "near_empty_page", meta };
    }
    if (meta.passwordInputs > 0 && meta.textLength < 400) {
      return { ok: false, reason: "login_wall", meta };
    }

    const buffer = await page.screenshot({
      type: "png",
      fullPage: false,
      animations: "disabled",
      caret: "hide",
    });

    if (buffer.byteLength < 8_000) {
      return { ok: false, reason: "screenshot_too_small", meta, buffer };
    }

    return {
      ok: true,
      buffer,
      meta: { ...meta, width, height, bytes: buffer.byteLength },
    };
  } catch (error) {
    return { ok: false, reason: `capture_failed:${error.message.slice(0, 120)}` };
  } finally {
    await page.close().catch(() => {});
    await context.close().catch(() => {});
  }
}
