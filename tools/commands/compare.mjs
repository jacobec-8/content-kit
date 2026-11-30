import { readFileSync } from 'node:fs';
import { launch, snapshot } from '../lib/browser.mjs';
import { comparePages, looksMissing, parsePaths, relativeLinks } from '../lib/compare.mjs';
import { UsageError, say } from '../lib/session.mjs';

export const usage = 'compare <address before> <address after> [file listing the pages]';
export const summary = 'check that two copies of a site read the same and link to the same places, page by page';

const SHOWN_LINKS = 5;
const isAddress = (value) => URL.canParse(value ?? '') && /^https?:$/.test(new URL(value).protocol);

async function pageOf(browser, base, path) {
  const { text, links } = await snapshot(browser, base, path);
  return { text, links: relativeLinks(links, base) };
}

function report(path, before, after) {
  if (looksMissing(before) || looksMissing(after)) {
    say(`NOT A PAGE ${path}: ${looksMissing(after) ? 'the second' : 'the first'} site shows no links there, so it is probably "page not found". Check the address.`);
    return false;
  }
  const result = comparePages(before, after);
  if (result.same) {
    say(`same   ${path.padEnd(40)} ${after.text.length} characters, ${after.links.length} links`);
    return true;
  }
  say(`DIFFER ${path}`);
  if (result.text) say(`   before: …${result.text.before}\n   after:  …${result.text.after}`);
  if (result.onlyBefore.length) say(`   links only before: ${result.onlyBefore.slice(0, SHOWN_LINKS).join(' , ')}`);
  if (result.onlyAfter.length) say(`   links only after:  ${result.onlyAfter.slice(0, SHOWN_LINKS).join(' , ')}`);
  return false;
}

export async function run(args) {
  const [before, after, file] = args;
  if (args.length < 2 || args.length > 3 || !isAddress(before) || !isAddress(after)) throw new UsageError(usage);
  const [from, to] = [before, after].map((address) => address.replace(/\/+$/, ''));
  const paths = file ? parsePaths(readFileSync(file, 'utf8')) : ['/'];
  const browser = await launch();
  try {
    // One page at a time, so the two sites are never asked for more than a page each at once.
    const different = await paths.reduce(async (count, path) => {
      const soFar = await count;
      const [was, now] = await Promise.all([pageOf(browser, from, path), pageOf(browser, to, path)]);
      return report(path, was, now) ? soFar : soFar + 1;
    }, Promise.resolve(0));
    say(`\n${paths.length} pages compared, ${different} differ or are missing`);
    return different ? 1 : 0;
  } finally {
    await browser.close().catch(() => {});
  }
}
