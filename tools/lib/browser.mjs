// Opens the installed Chrome, headless, and notes anything that goes wrong on the page.
// Playwright is an optional extra: only these tools need it, never a site's build.

const INSTALL_HELP = 'The browser tools need Playwright. Install it where you run them: npm install --no-save playwright';

/** Requests the editor makes that are expected to fail and say nothing about the site. */
const NOISE = [/unpkg\.com/, /net::ERR_ABORTED/];

async function playwright() {
  try {
    return await import('playwright');
  } catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND') throw new Error(INSTALL_HELP);
    throw error;
  }
}

export async function launch() {
  const { chromium } = await playwright();
  return chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'chrome', headless: true });
}

async function newPage(browser, viewport) {
  const context = await browser.newContext({ viewport });
  return { context, page: await context.newPage() };
}

/** @returns {Promise<{browser, context, page, problems: () => string[]}>} problems() lists page errors seen so far */
export async function open({ width = 1280, height = 1000 } = {}) {
  const browser = await launch();
  const { context, page } = await newPage(browser, { width, height }).catch(async (error) => {
    await browser.close().catch(() => {});
    throw error;
  });
  const seen = [];
  page.on('console', (message) => { if (message.type() === 'error') seen.push(`console: ${message.text().slice(0, 200)}`); });
  page.on('pageerror', (error) => seen.push(`pageerror: ${String(error).slice(0, 200)}`));
  page.on('requestfailed', (request) => seen.push(`failed: ${request.url().slice(0, 120)} ${request.failure()?.errorText}`));
  const problems = () => seen.filter((problem) => !NOISE.some((pattern) => pattern.test(problem)));
  return { browser, context, page, problems };
}

/** What a visitor reads on a page, and where its links go. */
export async function snapshot(browser, base, path) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  try {
    await page.goto(base + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim();
    const links = await page.locator('a[href]').evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute('href')));
    return { text, links };
  } finally {
    await page.close();
  }
}
