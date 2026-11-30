import { launch } from '../lib/browser.mjs';
import { siteUrl } from '../lib/settings.mjs';
import { UsageError, options, say } from '../lib/session.mjs';

export const usage = 'wait-for-text <page> "<text>" [--gone] [--timeout <seconds>]';
export const summary = 'wait until a page of the site shows (or, with --gone, stops showing) some text, e.g. after a save';

const DEFAULT_TIMEOUT_SECONDS = 180;
const PAUSE_MS = 5000;

/** A fresh visitor each time, so nothing is answered from the browser's cache. */
async function pageText(browser, address) {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(address, { waitUntil: 'networkidle' });
    return (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  } finally {
    await context.close();
  }
}

export async function run(args, env) {
  const { values, positionals } = options(args, { gone: { type: 'boolean' }, timeout: { type: 'string' } }, usage);
  const [path, text] = positionals;
  const seconds = Number(values.timeout ?? DEFAULT_TIMEOUT_SECONDS);
  if (positionals.length !== 2 || !path.startsWith('/') || !(seconds > 0)) throw new UsageError(usage);
  const address = siteUrl(env) + path;
  const wanted = text.replace(/\s+/g, ' ');
  const browser = await launch();
  const started = Date.now();
  try {
    while (Date.now() - started < seconds * 1000) {
      const shown = (await pageText(browser, address)).includes(wanted);
      if (shown !== Boolean(values.gone)) {
        say(`${address} ${values.gone ? 'no longer shows' : 'shows'} the text after ${Math.round((Date.now() - started) / 1000)} s`);
        return 0;
      }
      await new Promise((done) => setTimeout(done, PAUSE_MS));
    }
    say(`${address} ${values.gone ? 'still shows' : 'does not show'} the text after ${seconds} s`);
    return 1;
  } finally {
    await browser.close().catch(() => {});
  }
}
