// Turns owner-written text into safe HTML. The text is escaped first, so nothing typed into the
// editing form can become markup; then the two things an owner can type for formatting are applied.

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapes text for safe interpolation into HTML. @param {unknown} value @returns {string} */
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ESCAPES[ch]);

/** *Whole words* only: stars inside a word, around spaces, or used as footnote marks stay as typed. */
export const EMPHASIS = /(?<![\w*])\*(\S(?:[^*\n]*\S)?)\*(?![\w*])/g;
const LINE_BREAK = /\r?\n/g;
const TOKEN = /\{(\w+)\}/g;

/**
 * Escaped text with line breaks kept and *starred words* in italics.
 * @param {string} text
 * @returns {string} HTML
 */
export const rich = (text) => esc(text).replace(EMPHASIS, '<em>$1</em>').replace(LINE_BREAK, '<br>');

/**
 * Replaces {name} placeholders the site knows; anything else is left exactly as typed.
 * @param {string} text
 * @param {Readonly<Record<string, string>>} tokens e.g. { shipDate: 'May 1' }
 * @returns {string} plain text (not yet escaped)
 */
export const fill = (text, tokens) => text.replace(TOKEN, (match, key) => (Object.hasOwn(tokens, key) ? tokens[key] : match));
