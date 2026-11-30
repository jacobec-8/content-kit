// Reads a content file, checks it, and returns it read-only. Any problem is reported with a message
// that names the file and the field, so a bad edit never reaches the live site.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateContent } from './validate.mjs';

export class ContentError extends Error {
  name = 'ContentError';
}

function deepFreeze(value) {
  if (value !== null && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/**
 * @param {string} file site-relative path, used in error messages
 * @param {string} raw the file's text
 * @param {ReadonlyArray<import('./fields.mjs').Field>} fields
 * @param {Parameters<typeof validateContent>[2]} context
 * @returns {Readonly<Record<string, any>>}
 * @throws {ContentError}
 */
export function parseContent(file, raw, fields, context) {
  let value;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    throw new ContentError(`${file} is not valid JSON: ${error.message}`);
  }
  const problems = validateContent(value, fields, context);
  if (problems.length) {
    const count = `${problems.length} problem${problems.length === 1 ? '' : 's'}`;
    throw new ContentError(`${file} has ${count}:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  }
  return deepFreeze(value);
}

/**
 * @param {string} root the site's folder
 * @param {{ path: string, fields: ReadonlyArray<import('./fields.mjs').Field> }} contentFile
 * @param {Parameters<typeof validateContent>[2]} context
 * @returns {Readonly<Record<string, any>>}
 * @throws {ContentError}
 */
export function loadContent(root, { path, fields }, context) {
  let raw;
  try {
    raw = readFileSync(join(root, path), 'utf8');
  } catch (error) {
    throw new ContentError(`${path} could not be read: ${error.message}`);
  }
  return parseContent(path, raw, fields, context);
}
