// Checks owner-edited content against its field definitions. Content files are written by a person
// in a form, so nothing in them is trusted: every value is checked before the site uses it.
import { DATE_RULE, EMAIL_PATTERN, EMAIL_RULE, LINK_PATTERN, LINK_RULE, isDate, isUpload, tokenPattern, tokenRule, uploadRule } from './fields.mjs';

/** @typedef {import('./fields.mjs').Field} Field */
/**
 * @typedef {{ media: { output: string }, fileProblem: (sitePath: string, kind: 'image' | 'video') => string | null }} Context
 *   `fileProblem` looks an uploaded file up on disk (see files.mjs). Without it only the file's
 *   address is checked, which is what a server without the uploads needs.
 */

const isGroup = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isMissing = (value) => value === undefined || value === null;
const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

/** @returns {string | null} */
function stringProblem(value, field) {
  if (typeof value !== 'string') return 'must be text';
  if (!value.trim()) return 'is empty';
  if (value.length > field.max) return `is longer than ${field.max} characters`;
  return null;
}

/** @returns {string | null} */
function singleLineProblem(value, field) {
  if (/[\r\n]/.test(value)) return 'must be a single line';
  if (field.tokens && !tokenPattern(field.tokens).test(value)) return tokenRule(field.tokens);
  return null;
}

const uploadProblem = (kind) => (value, field, context) =>
  stringProblem(value, field) ?? (isUpload(value, kind, context.media) ? context.fileProblem(value, kind) : uploadRule(kind, context.media));

/** One check per field kind: returns what is wrong with the value, or null. */
const CHECKS = Object.freeze({
  text: (value, field) => stringProblem(value, field) ?? singleLineProblem(value, field),
  lines: stringProblem,
  richText: stringProblem,
  link: (value, field) => stringProblem(value, field) ?? (LINK_PATTERN.test(value) ? null : LINK_RULE),
  email: (value, field) => stringProblem(value, field) ?? (EMAIL_PATTERN.test(value) ? null : EMAIL_RULE),
  date: (value) => (typeof value !== 'string' ? 'must be text' : isDate(value) ? null : DATE_RULE),
  image: uploadProblem('image'),
  video: uploadProblem('video'),
  choice: (value, field) => (field.values.some((option) => option.value === value) ? null : `must be one of ${field.values.map((o) => o.value).join(', ')}`),
  toggle: (value) => (typeof value === 'boolean' ? null : 'must be ticked or unticked'),
});

/** An optional field left out, or left blank in the form. */
const isLeftBlank = (value, field) => field.optional === true && (isMissing(value) || (typeof value === 'string' && !value.trim()));

/** @returns {string[]} */
function validateOne(value, field, path, context) {
  if (isLeftBlank(value, field)) return [];
  if (isMissing(value)) return [`${path}: is missing`];
  if (field.kind === 'group') return isGroup(value) ? validateFields(value, field.fields, path, context) : [`${path}: must be a group of fields`];
  const problem = CHECKS[field.kind](value, field, context);
  return problem ? [`${path}: ${problem}`] : [];
}

/** @returns {string[]} */
function validateList(value, field, path, context) {
  if (isMissing(value)) return [`${path}: is missing`];
  if (!Array.isArray(value)) return [`${path}: must be a list`];
  const { min, max } = field.list;
  if (value.length < min) return [`${path}: needs at least ${plural(min, 'item')}`];
  if (value.length > max) return [`${path}: allows at most ${plural(max, 'item')}`];
  return value.flatMap((item, i) => validateOne(item, field, `${path}[${i + 1}]`, context));
}

/** @returns {string[]} */
function validateFields(value, fields, prefix, context) {
  return fields.flatMap((field) => {
    const path = prefix ? `${prefix}.${field.name}` : field.name;
    // Only the content's own values: a field named "constructor" must not find the built-in one.
    const own = Object.hasOwn(value, field.name) ? value[field.name] : undefined;
    return field.list ? validateList(own, field, path, context) : validateOne(own, field, path, context);
  });
}

/**
 * @param {unknown} value the parsed content file
 * @param {ReadonlyArray<Field>} fields
 * @param {{ media: { output: string }, fileProblem?: Context['fileProblem'] }} context
 * @returns {string[]} one line per problem, e.g. "hero.buttonLink: is empty"; empty when the content is valid
 */
export function validateContent(value, fields, { media, fileProblem = () => null }) {
  if (!isGroup(value)) return ['content must be a group of fields'];
  return validateFields(value, fields, '', { media, fileProblem });
}
