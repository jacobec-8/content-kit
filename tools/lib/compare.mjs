// Comparing two copies of a site page by page: what a visitor reads and where every link goes.
// Used to prove that moving wording out of code and into content files changed nothing.

/** Where two texts first differ, with a little of each around that point; null when they are the same. */
export function firstDifference(before, after, context = 40, length = 80) {
  if (before === after) return null;
  const shorter = Math.min(before.length, after.length);
  const firstMismatch = [...before.slice(0, shorter)].findIndex((character, index) => character !== after[index]);
  const at = firstMismatch === -1 ? shorter : firstMismatch;
  const from = Math.max(0, at - context);
  return { at, before: before.slice(from, at + length), after: after.slice(from, at + length) };
}

/** A page's links with the site's own address removed, so two copies of a site can be compared. */
export const relativeLinks = (links, base) => links.filter(Boolean).map((href) => href.replace(base, '')).sort();

/** @param {{text: string, links: string[]}} before @param {{text: string, links: string[]}} after */
export function comparePages(before, after) {
  const text = firstDifference(before.text, after.text);
  const onlyBefore = before.links.filter((link) => !after.links.includes(link));
  const onlyAfter = after.links.filter((link) => !before.links.includes(link));
  return { same: !text && !onlyBefore.length && !onlyAfter.length, text, onlyBefore, onlyAfter };
}

/**
 * Every real page links somewhere (its menu at least). One with no links is the site's "page not
 * found" screen, and two of those matching proves nothing: usually the address was mistyped.
 */
export const looksMissing = (page) => page.links.length === 0;

/** The pages to compare: one path per line; blank lines and lines starting with # are skipped. */
export function parsePaths(text) {
  const paths = text.split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
  const wrong = paths.find((path) => !path.startsWith('/'));
  if (wrong) throw new Error(`Every page must start with "/": ${wrong}`);
  return [...new Set(paths)];
}
