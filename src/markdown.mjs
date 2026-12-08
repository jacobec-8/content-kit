// Turns formatted text (richText fields, stored as Markdown) into safe HTML, for sites that are not
// built with React. Headings, bold, italics, links and lists (the editor's toolbar), and quotes,
// rules and struck-through text (which its typing shortcuts can make) get through. Anything else
// typed, including HTML, tables and code, is shown as text.
import { Marked } from 'marked';
import { LINK_PATTERN } from './fields.mjs';
import { esc } from './format.mjs';

/** A page's own title is its h1, so formatted text uses the next two sizes. */
const LARGEST_HEADING = 2;
const SMALLEST_HEADING = 3;

/** Set while a link's own text is being written, so a link inside it is shown as text. */
let insideLink = false;

/** Block-level Markdown the site does not format, shown as the owner typed it. */
const asTypedBlock = ({ raw }) => `<p>${esc(raw.trim()).replace(/\n/g, '<br>')}</p>\n`;

const renderer = {
  table: asTypedBlock,
  code: asTypedBlock,
  /** `code` written with backticks: the words, without the backticks. */
  codespan: ({ text }) => text,
  /** HTML typed by hand is shown as it was typed. */
  html: ({ text }) => esc(text),
  /** A picture cannot be placed from formatted text: its description is shown instead. */
  image: ({ text }) => esc(text),
  heading({ tokens, depth }) {
    const level = Math.min(Math.max(depth, LARGEST_HEADING), SMALLEST_HEADING);
    return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`;
  },
  /** Only the links a link field would accept; any other is shown as its text. */
  link({ href, tokens }) {
    if (insideLink) return this.parser.parseInline(tokens);
    insideLink = true;
    let text;
    try {
      text = this.parser.parseInline(tokens);
    } finally {
      insideLink = false;
    }
    if (!LINK_PATTERN.test(href)) return text;
    return `<a href="${esc(href)}"${href.startsWith('https://') ? ' rel="noopener noreferrer"' : ''}>${text}</a>`;
  },
};

const marked = new Marked({ gfm: true, breaks: true, renderer });

/**
 * @param {string | null | undefined} text Markdown from a richText field
 * @returns {string} HTML that is safe to place in a page
 */
export const markdown = (text) => marked.parse(String(text ?? ''));
