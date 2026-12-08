// A folder of entries: content the owner can add to, such as blog posts or customer reviews. Each
// entry is one JSON file in the folder, named after its title when the owner creates it.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ContentError, parseContent } from './load.mjs';

/**
 * An entry's file name without ".json": lower-case letters and numbers, with single hyphens or
 * underscores between words, so a site can use it as the entry's web address.
 */
export const ENTRY_NAME_PATTERN = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;
const ENTRY_NAME_RULE = 'the file name must be lower-case letters and numbers, with hyphens between words, and end in .json';
const EXTENSION = '.json';
/** Added to every entry: the name of its file. A field may not use it. */
const ENTRY_NAME_KEY = 'slug';
const DEFAULT_TITLE = 'title';
const SETTINGS = Object.freeze(['name', 'label', 'itemLabel', 'path', 'title', 'add', 'remove', 'sort', 'summary', 'filters', 'fields']);

/**
 * @typedef {{ name: string, label: string, itemLabel: string, path: string, title?: string, add?: boolean, remove?: boolean,
 *   sort?: { field: string, newestFirst?: boolean }, summary?: ReadonlyArray<string>,
 *   filters?: ReadonlyArray<{ label: string, field: string, is: string | boolean }>,
 *   fields: ReadonlyArray<import('./fields.mjs').Field> }} ContentFolder
 *   `name` is the key the entries are returned under; `label` the editor's section and `itemLabel` one
 *   entry ("Post"). `path` is the folder in the repository. `title` names the text field a new entry's
 *   file is named after (default "title"). `add` and `remove` say whether the owner may create and
 *   delete entries (default yes). `sort` orders the editor's list, `summary` is the fields shown on
 *   each row of it, and `filters` are ready-made views of it, such as the entries still hidden.
 */

const isText = (value) => typeof value === 'string' && value.trim() !== '';
/** Plain folder names joined by "/": no "..", no hidden folders, no leading or trailing slash. */
const isFolderPath = (path) => isText(path) && path.split('/').every((part) => /^[\w-][\w.-]*$/.test(part));
/** Whether one path is the other or sits inside it. */
const isWithin = (path, folder) => path === folder || path.startsWith(`${folder}/`);
/** A field a list row or a sort can use: one value, not a group or a list. */
const isSingleValue = (field) => field.kind !== 'group' && !field.list;

/** @param {ContentFolder} folder @returns {string | null} what is wrong with the folder's setup */
function setupProblem(folder) {
  const fields = folder.fields ?? [];
  const names = fields.map((field) => field.name);
  const has = (name) => names.includes(name);
  const unknown = Object.keys(folder).find((key) => !SETTINGS.includes(key));
  if (unknown) return ` has no setting "${unknown}" (it has: ${SETTINGS.join(', ')})`;
  if (!isText(folder.label)) return ' needs a label';
  if (!isText(folder.itemLabel)) return ' needs an itemLabel';
  if (!isFolderPath(folder.path)) return ': path must be a folder inside the site, like "content/posts"';
  if (has(ENTRY_NAME_KEY)) return ` may not have a field called "${ENTRY_NAME_KEY}": that is the name of each entry's file`;
  const titles = fields.filter((field) => field.kind === 'text' && !field.optional && !field.list).map((field) => field.name);
  if (!titles.includes(folder.title ?? DEFAULT_TITLE)) return `: title must name one of its text fields (it has: ${titles.join(', ') || 'none'})`;
  const single = fields.filter(isSingleValue).map((field) => field.name);
  const kindOf = (name) => fields.find((field) => field.name === name)?.kind;
  if (folder.sort && !single.includes(folder.sort.field)) return ': sort.field must name one of its fields';
  if (folder.sort && !['undefined', 'boolean'].includes(typeof folder.sort.newestFirst)) return ': sort.newestFirst must be true or false';
  if (folder.summary && !(Array.isArray(folder.summary) && folder.summary.length && folder.summary.every((name) => single.includes(name)))) return `: summary must list its fields (it has: ${single.join(', ')})`;
  // A tick box is filtered by true or false, any other field by its text.
  const isFilter = (filter) => isText(filter?.label) && single.includes(filter.field) && typeof filter.is === (kindOf(filter.field) === 'toggle' ? 'boolean' : 'string');
  if (folder.filters && !(Array.isArray(folder.filters) && folder.filters.every(isFilter))) return ': each filter needs a label, one of its fields and the value to show';
  return null;
}

/**
 * Fills in a site's folders' defaults and checks them for mistakes a developer could make.
 * @param {ReadonlyArray<ContentFolder> | undefined} folders
 * @param {{ files: ReadonlyArray<{ name: string, path: string }>, groups: Record<string, string>, publicDir: string }} site
 *   what is already taken: file names and paths, group names, and the folder the site publishes as is
 * @returns {ReadonlyArray<Readonly<Required<ContentFolder>>>}
 */
export function defineFolders(folders = [], site) {
  if (!Array.isArray(folders)) throw new Error('content config: folders must be a list');
  folders.forEach((folder, i) => {
    if (!ENTRY_NAME_PATTERN.test(folder?.name ?? '')) throw new Error(`content config: folder name "${folder?.name}" must be lower-case letters, numbers and hyphens`);
    const problem = setupProblem(folder);
    if (problem) throw new Error(`content config: folder "${folder.name}"${problem}`);
    const clash = placeProblem(folder, folders.slice(0, i), site);
    if (clash) throw new Error(`content config: ${clash}`);
  });
  return Object.freeze(folders.map((folder) => Object.freeze({ title: DEFAULT_TITLE, add: true, remove: true, sort: null, summary: null, filters: null, ...folder })));
}

/** @returns {string | null} what clashes between this folder and the rest of the site */
function placeProblem(folder, earlier, { files, groups, publicDir }) {
  if (earlier.some((other) => other.name === folder.name)) return `two folders are named "${folder.name}"`;
  const sharing = earlier.find((other) => other.path === folder.path);
  if (sharing) return `folders "${sharing.name}" and "${folder.name}" use the same path`;
  const nested = earlier.find((other) => isWithin(folder.path, other.path) || isWithin(other.path, folder.path));
  if (nested) return `folders "${nested.name}" and "${folder.name}" overlap: one is inside the other`;
  if (isWithin(folder.path, publicDir)) return `folder "${folder.name}" may not be inside ${publicDir}, where every file is published as it is (hidden entries too)`;
  const held = files.find((file) => isWithin(file.path, folder.path));
  if (held) return `folder "${folder.name}" (${folder.path}) holds the content file "${held.name}": give the folder a path of its own`;
  if (files.some((file) => file.name === folder.name)) return `"${folder.name}" is the name of both a content file and a folder`;
  if (Object.hasOwn(groups, folder.name)) return `"${folder.name}" is the name of both a group and a folder`;
  return null;
}

/** The folder's contents, or nothing when the folder does not exist yet (no entry has been added). */
function listed(root, path) {
  try {
    return readdirSync(join(root, path), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw new ContentError(`${path} could not be read: ${error.message}`);
  }
}

/** Files such as .gitkeep or .DS_Store are not content. A hidden file ending in .json is reported instead. */
const isPlaceholder = (name) => name.startsWith('.') && !name.endsWith(EXTENSION);

/** One entry, checked, with the name of its file. */
function loadEntry(root, file, name, fields, context) {
  let raw;
  try {
    raw = readFileSync(join(root, file), 'utf8');
  } catch (error) {
    throw new ContentError(`${file} could not be read: ${error.message}`);
  }
  const checked = parseContent(file, raw, fields, context);
  // Only the declared fields, then the file's own name, so nothing in a file can change its address.
  const declared = fields.filter((field) => Object.hasOwn(checked, field.name)).map((field) => [field.name, checked[field.name]]);
  return Object.freeze(Object.fromEntries([...declared, [ENTRY_NAME_KEY, name]]));
}

/**
 * Reads and checks every entry in a folder.
 * @param {string} root the site's folder
 * @param {{ path: string, fields: ReadonlyArray<import('./fields.mjs').Field> }} folder
 * @param {Parameters<typeof parseContent>[3]} context
 * @returns {ReadonlyArray<Readonly<Record<string, any>>>} the entries in file-name order, each with `slug`, the name of its file
 * @throws {ContentError} listing the problems in every entry
 */
export function loadFolder(root, { path, fields }, context) {
  const problems = [];
  const entries = [];
  for (const item of listed(root, path).filter((each) => !isPlaceholder(each.name))) {
    const file = `${path}/${item.name}`;
    const name = item.name.endsWith(EXTENSION) ? item.name.slice(0, -EXTENSION.length) : '';
    if (!item.isFile()) problems.push(`${file}: only entry files belong in this folder`);
    else if (!ENTRY_NAME_PATTERN.test(name)) problems.push(`${file}: ${ENTRY_NAME_RULE}`);
    else {
      try {
        entries.push(loadEntry(root, file, name, fields, context));
      } catch (error) {
        if (!(error instanceof ContentError)) throw error;
        problems.push(error.message);
      }
    }
  }
  if (problems.length) throw new ContentError(problems.join('\n\n'));
  return Object.freeze(entries);
}
