// For React sites: shows owner-written text with its line breaks and *italics*. React escapes text
// itself, so nothing typed into the editing form can become markup.
import { Fragment, createElement } from 'react';
import { EMPHASIS } from './format.mjs';

/** Splits "a *b* c" into ["a ", <em>b</em>, " c"]. */
function emphasised(line, keyPrefix) {
  const parts = [];
  let last = 0;
  for (const match of line.matchAll(EMPHASIS)) {
    if (match.index > last) parts.push(line.slice(last, match.index));
    parts.push(createElement('em', { key: `${keyPrefix}-em-${match.index}` }, match[1]));
    last = match.index + match[0].length;
  }
  if (last < line.length) parts.push(line.slice(last));
  return parts;
}

/**
 * @param {{ text: string }} props owner-written text: line breaks are kept, *starred words* are italic
 * @returns a fragment to place inside any element, e.g. <p><Rich text={content.intro} /></p>
 */
export function Rich({ text }) {
  const lines = String(text ?? '').split(/\r?\n/);
  return createElement(
    Fragment,
    null,
    lines.flatMap((line, i) => [...(i > 0 ? [createElement('br', { key: `br-${i}` })] : []), ...emphasised(line, i)]),
  );
}
