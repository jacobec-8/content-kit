// Field definitions for owner-editable content. One definition drives both the build's checks
// (validate.mjs) and the editing form (sveltia-config.mjs), so they cannot disagree.

/**
 * A link stays on the site ("/about", "#shop") or uses https or mailto. Nothing else can be typed in.
 * "/" may not be followed by "/" or "\\" (browsers read both as another website), and "#", "https://"
 * and "mailto:" need something after them, so a half-typed link is caught.
 */
export const LINK_PATTERN = /^(?:\/(?![/\\])\S*|#\S+|https:\/\/\S+|mailto:\S+)$/;
export const LINK_RULE = 'must start with /, #, https:// or mailto: and contain no spaces';

/** An email address, limited to characters that are safe anywhere on a page or in a mailto: link. */
export const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
export const EMAIL_RULE = 'must be an email address';

/** File types the owner may upload, by field kind. */
export const UPLOAD_TYPES = Object.freeze({
  image: Object.freeze(['jpg', 'jpeg', 'png', 'webp']),
  video: Object.freeze(['mp4', 'webm', 'mov']),
});

/**
 * Whether a value is the address of an uploaded file of the right type: inside the site's uploads
 * folder, with a web-safe name and no ".." anywhere in it.
 * @param {string} value e.g. "/uploads/banner.webp"
 * @param {'image' | 'video'} kind
 * @param {{ output: string }} media the site's uploads folder as served, e.g. { output: '/uploads' }
 */
export function isUpload(value, kind, media) {
  const prefix = `${media.output}/`;
  if (!value.startsWith(prefix) || value.includes('..')) return false;
  const rest = value.slice(prefix.length);
  const extension = rest.split('.').pop().toLowerCase();
  return /^[\w.-]+(?:\/[\w.-]+)*$/.test(rest) && rest.includes('.') && UPLOAD_TYPES[kind].includes(extension);
}

/** @param {'image' | 'video'} kind @param {{ output: string }} media */
export const uploadRule = (kind, media) => `must be a ${UPLOAD_TYPES[kind].join(', ').toUpperCase()} file in ${media.output}`;

/**
 * Text that may contain {placeholders} must use only the ones it lists, spelled exactly, so a typo
 * such as {shipdate} is caught instead of appearing on the page.
 * @param {ReadonlyArray<string>} tokens e.g. ['shipDate']
 */
export const tokenPattern = (tokens) => new RegExp(`^(?:[^{}]|\\{(?:${tokens.join('|')})\\})*$`);
/** @param {ReadonlyArray<string>} tokens */
export const tokenRule = (tokens) => `may only use curly brackets for ${tokens.map((t) => `{${t}}`).join(' or ')}`;

/** A calendar day, written year-month-day, so days sort in order as plain text. */
export const DATE_RULE = 'must be a date, like 2026-01-31';
/** @param {string} value @returns {boolean} whether it is a real day written as YYYY-MM-DD */
export function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}

/** What the editing form says when a link, email or placeholder is typed wrongly. */
export const LINK_FORM_MESSAGE = 'Start with / or # for a page on this site, or https:// for another website.';
export const EMAIL_FORM_MESSAGE = 'Type an email address, like name@example.com.';
/** @param {ReadonlyArray<string>} tokens */
export const tokenFormMessage = (tokens) => `Curly brackets are only for ${tokens.map((t) => `{${t}}`).join(' or ')}, spelled exactly like that.`;

const SHORT_TEXT_MAX = 200;
const LONG_TEXT_MAX = 1200;
const DOCUMENT_MAX = 60000;

/**
 * @typedef {{ description?: string, max?: number, optional?: boolean, list?: { min: number, max: number },
 *   tokens?: ReadonlyArray<string>, itemLabel?: string, summary?: string }} FieldOptions
 *   `optional` lets the owner leave the field blank; `itemLabel` names one item of a list ("Question");
 *   `summary` is the field shown on a collapsed list item.
 * @typedef {{ name: string, kind: 'text' | 'lines' | 'richText' | 'link' | 'email' | 'date' | 'image' | 'video' | 'choice' | 'toggle' | 'group',
 *   label: string, description?: string, max?: number, optional?: boolean, list?: { min: number, max: number },
 *   tokens?: ReadonlyArray<string>, itemLabel?: string, summary?: string,
 *   values?: ReadonlyArray<{ value: string, label: string }>, fields?: ReadonlyArray<Field> }} Field
 */

const define = (kind, defaults = {}) => (name, label, options = {}) => Object.freeze({ name, kind, label, ...defaults, ...options });

/** One line of text. */
export const text = define('text', { max: SHORT_TEXT_MAX });
/** Text that may run over several lines. */
export const lines = define('lines', { max: LONG_TEXT_MAX });
/**
 * A long piece of formatted text (headings, bold, italics, links, lists), such as a policy page.
 * Stored as Markdown: render it with a Markdown component that does not pass raw HTML through.
 */
export const richText = define('richText', { max: DOCUMENT_MAX });
/** Where a button or picture leads. */
export const link = define('link', { max: SHORT_TEXT_MAX });
/** An email address. */
export const email = define('email', { max: SHORT_TEXT_MAX });
/** A calendar day, chosen from a day picker and stored as "2026-01-31". */
export const date = define('date');
/** A picture chosen from, or uploaded to, the uploads folder. */
export const image = define('image', { max: SHORT_TEXT_MAX });
/** A short video chosen from, or uploaded to, the uploads folder. */
export const video = define('video', { max: SHORT_TEXT_MAX });
/** A tick box: true or false. */
export const toggle = define('toggle');

/**
 * One of a fixed set of values.
 * @param {string} name @param {string} label
 * @param {ReadonlyArray<{ value: string, label: string }>} values @param {FieldOptions} [options]
 * @returns {Field}
 */
export const choice = (name, label, values, options = {}) => Object.freeze({ name, kind: 'choice', label, values, ...options });

/**
 * A named set of fields edited together.
 * @param {string} name @param {string} label @param {ReadonlyArray<Field>} fields @param {FieldOptions} [options]
 * @returns {Field}
 */
export const group = (name, label, fields, options = {}) => Object.freeze({ name, kind: 'group', label, fields, ...options });
