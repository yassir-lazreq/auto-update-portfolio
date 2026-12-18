/**
 * Headless screenshot capture with a sanity gate.
 *
 * A 200 response is not proof that a page works, so every capture is checked
 * for blank/error/login-wall output before it is allowed into the manifest.
 * Rejected captures fall through to the next source (README image, cover).
 *
 * Streamlit Community Cloud needs special care on three counts:
 *  - the app is rendered inside an iframe (`…/~/+/`), so the outer document
 *    looks empty even when the demo is fine;
 *  - it paints grey placeholder blocks before the script runs;
 *  - its footer ("Created by … Hosted with Streamlit") appears long before the
 *    app does, which is enough text to fool a naive blank-page check.
 * A capture that fails for any of those reasons is retried before giving up.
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
  // Streamlit renders uncaught script errors inside the app frame; never
  // capture a traceback as a project cover.
  /encountered an error/i,
  /error running app/i,
  /traceback \(most recent call last\)/i,
];

/** Placeholder blocks painted before a client-rendered app mounts. */
const SKELETON_SELECTOR = '[data-testid="stSkeleton"], .stSkeleton, [class*="skeleton"]';
/** Spinner Streamlit shows while the script runs. */
const SPINNER_SELECTOR = '[data-testid="stSpinner"], .stSpinner';
/** Present on every Streamlit Community Cloud page, even before the app runs. */
const STREAMLIT_MARKER = '[data-testid="appCreatorAvatar"]';
/** Where Streamlit serves the app itself, inside the page's iframe. */
const STREAMLIT_FRAME_HINT = "/~/+/";

/** Failures worth another attempt; real error pages are not. */
const RETRYABLE = /^(skeleton_visible|app_not_painted|blank_page|near_empty_page|capture_failed|asleep)/;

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

async function isStreamlitShell(page) {
  return page.evaluate((selector) => !!document.querySelector(selector), STREAMLIT_MARKER).catch(() => false);
}

/**
 * Streamlit Community Cloud serves the app in an iframe. The DOM marker is not
 * present on every deployment, so trust the hostname first.
 */
function isStreamlitUrl(url) {
  try {
    const host = new URL(url).hostname;
    return host === "streamlit.app" || host.endsWith(".streamlit.app");
  } catch {
    return false;
  }
}

/** The frame that actually holds the Streamlit app, or null while it boots. */
function streamlitFrame(page) {
  return page.frames().find((frame) => frame.url().includes(STREAMLIT_FRAME_HINT)) ?? null;
}

/**
 * Streamlit Community Cloud puts idle apps to sleep behind a "Yes, get this app
 * back up!" button. Clicking it is what a visitor does, and it is the only way
 * to capture the app instead of the sleep notice. Returns "woke" after a click,
 * "asleep" when the notice is up but no button was found, "awake" otherwise.
 */
async function wakeIfAsleep(page) {
  return page
    .evaluate(() => {
      const text = document.body?.innerText || "";
      if (!/has gone to sleep|get this app back up/i.test(text)) return "awake";
      const button =
        document.querySelector('[data-testid="wakeup-button-viewer"]') ??
        Array.from(document.querySelectorAll("button, [role='button'], a")).find((el) =>
          /get this app back up|wake/i.test(el.innerText || "")
        );
      if (!button) return "asleep";
      if (button.dataset.captureClicked) return "asleep";
      button.dataset.captureClicked = "1";
      button.click();
      return "woke";
    })
    .catch(() => "awake");
}

/** Read the parts of the DOM the gate cares about, from page or frame. */
async function readDom(target) {
  return target
    .evaluate(
      ({ skeletonSelector, spinnerSelector }) => {
        const text = (document.body?.innerText || "").replace(/\s+/g, " ").trim();
        return {
          textLength: text.length,
          skeletons: document.querySelectorAll(skeletonSelector).length,
          spinners: document.querySelectorAll(spinnerSelector).length,
          elements: document.querySelectorAll("*").length,
          images: document.querySelectorAll("img").length,
          canvas: document.querySelectorAll("canvas,svg,video").length,
          passwordInputs: document.querySelectorAll('input[type="password"]').length,
          sleeping: /has gone to sleep|get this app back up/i.test(text),
          sample: text.slice(0, 400),
        };
      },
      { skeletonSelector: SKELETON_SELECTOR, spinnerSelector: SPINNER_SELECTOR }
    )
    .catch(() => null);
}

/**
 * Wait until the page has painted something a person could look at: the app
 * frame exists, holds real text, and no skeleton or spinner is on screen.
 */
async function waitForAppPaint(page, streamlit, budgetMs) {
  const deadline = Date.now() + budgetMs;
  while (Date.now() < deadline) {
    // The wake notice can render a moment after load, so check on every pass
    // rather than once up front.
    if (streamlit) await wakeIfAsleep(page);
    const target = streamlit ? streamlitFrame(page) : page;
    const dom = target ? await readDom(target) : null;
    const ready =
      dom !== null && dom.skeletons === 0 && dom.spinners === 0 && (!streamlit || dom.textLength >= 40);
    if (ready) {
      // Confirm it stayed: a rerun can flash the skeleton back.
      await page.waitForTimeout(700);
      const again = await readDom(streamlit ? (streamlitFrame(page) ?? page) : page);
      if (again && again.skeletons === 0 && again.spinners === 0) return true;
    }
    await page.waitForTimeout(500);
  }
  return false;
}

/** One navigation + capture. Returns the same shape as `captureUrl`. */
async function attemptCapture(page, url, { width, height, timeoutMs }) {
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
  if (response && response.status() >= 400) {
    return { ok: false, reason: `http_${response.status()}` };
  }

  // Wait for webfonts so text is not captured mid-swap.
  await page.evaluate(() => document.fonts?.ready).catch(() => {});

  const streamlit = isStreamlitUrl(url) || (await isStreamlitShell(page));

  // A sleeping app answers 200 with a wake button. The paint wait presses it
  // and allows for the cold start, so the budget covers sleep + wake + boot.
  const paintBudget = streamlit
    ? Math.max(120_000, timeoutMs)
    : Math.max(15_000, timeoutMs - 5_000);
  const painted = await waitForAppPaint(page, streamlit, paintBudget);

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

  const title = await page.title().catch(() => "");

  // Still showing the wake button after the wait: the app never booted.
  if (
    streamlit &&
    (await page
      .evaluate(() => /has gone to sleep|get this app back up/i.test(document.body?.innerText || ""))
      .catch(() => false))
  ) {
    return { ok: false, reason: "asleep", meta: { title, url } };
  }

  // Measure the thing the visitor sees: the app frame on Streamlit, the page
  // everywhere else.
  const target = streamlit ? (streamlitFrame(page) ?? null) : page;
  const dom = target ? await readDom(target) : null;

  if (!dom) {
    return { ok: false, reason: "app_not_painted", meta: { title, url } };
  }

  const meta = {
    title,
    url: page.url(),
    streamlit,
    ...dom,
    width,
    height,
  };

  const haystack = `${title} ${dom.sample}`;
  const errorPattern = ERROR_PATTERNS.find((pattern) => pattern.test(haystack));
  if (errorPattern) {
    return { ok: false, reason: `error_page:${errorPattern.source.slice(0, 40)}`, meta };
  }
  if (dom.skeletons > 0 || !painted) {
    return { ok: false, reason: "skeleton_visible", meta };
  }
  if (dom.spinners > 0) {
    return { ok: false, reason: "app_not_painted", meta };
  }
  // The outer Streamlit shell is not the app; require real content in the frame.
  if (streamlit && dom.textLength < 40) {
    return { ok: false, reason: "app_not_painted", meta };
  }
  if (dom.textLength < 40 && dom.images === 0 && dom.canvas === 0) {
    return { ok: false, reason: "blank_page", meta };
  }
  if (dom.elements < 8) {
    return { ok: false, reason: "near_empty_page", meta };
  }
  if (dom.passwordInputs > 0 && dom.textLength < 400) {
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
    meta: { ...meta, bytes: buffer.byteLength },
  };
}

/**
 * @returns {Promise<{ok: boolean, reason?: string, buffer?: Buffer, meta?: object}>}
 */
export async function captureUrl(url, { width = 1280, height = 720, timeoutMs = 35_000, attempts = 3 } = {}) {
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
    let last = { ok: false, reason: "capture_failed:no_attempt" };
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        last = await attemptCapture(page, url, { width, height, timeoutMs });
      } catch (error) {
        last = { ok: false, reason: `capture_failed:${error.message.slice(0, 120)}` };
      }
      if (last.ok) return last;
      if (!RETRYABLE.test(last.reason ?? "") || attempt === attempts) break;
      await page.waitForTimeout(1_500);
    }
    return last;
  } finally {
    await page.close().catch(() => {});
    await context.close().catch(() => {});
  }
}
