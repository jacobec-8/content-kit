// A site's content setup: which files the owner can edit, where uploads live, and where the editor
// saves and signs in. Each site describes itself in content.config.mjs with defineSite().
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineBrand } from './brand.mjs';
import { fileProblemIn } from './files.mjs';
import { defineFolders, loadFolder } from './folders.mjs';
import { ContentError, loadContent } from './load.mjs';

export const CONFIG_FILE = 'content.config.mjs';
const DEFAULT_GROUP = 'pages';

/**
 * @typedef {{ name: string, label: string, path: string, group?: string, fields: ReadonlyArray<import('./fields.mjs').Field> }} ContentFile
 * @typedef {{
 *   name?: string,
 *   brand?: Parameters<typeof defineBrand>[0],
 *   editor: { repo: string, branch?: string, loginUrl: string },
 *   media?: { input: string, output: string },
 *   publicDir?: string,
 *   groups?: Record<string, string>,
 *   files: ReadonlyArray<ContentFile>,
 *   folders?: ReadonlyArray<import('./folders.mjs').ContentFolder>,
 * }} SiteConfig
 *   `name` is the site's name: the editor is called "<name> website editor". `brand` is the editor's
 *   look: the site's logo and colours and an optional bar across the top (see brand.mjs).
 *   `editor.repo` is the GitHub repository ("owner/name") the editor saves to and `editor.loginUrl` this
 *   site's space in the login service. `media.input` is the uploads folder in the repository and
 *   `media.output` the address it is served at. `groups` are the editor's sidebar sections. `files` are
 *   the fixed screens; `folders` are content the owner can add entries to, such as posts (folders.mjs).
 */

/**
 * Fills in the defaults and checks the setup for mistakes a developer could make.
 * @param {SiteConfig} config
 * @returns {Readonly<Required<SiteConfig>>}
 */
export function defineSite(config) {
  const media = config.media ?? { input: 'public/uploads', output: '/uploads' };
  const site = {
    name: config.name ?? '',
    brand: defineBrand(config.brand, media.output),
    editor: { branch: 'main', ...config.editor },
    media,
    publicDir: config.publicDir ?? 'public',
    groups: config.groups ?? { [DEFAULT_GROUP]: 'Website content' },
    files: (config.files ?? []).map((file) => ({ group: DEFAULT_GROUP, ...file })),
  };
  if (typeof site.name !== 'string') throw new Error('content config: name must be text');
  if (!/^[\w.-]+\/[\w.-]+$/.test(site.editor.repo ?? '')) throw new Error('content config: editor.repo must be "owner/name"');
  if (!/^https:\/\//.test(site.editor.loginUrl ?? '')) throw new Error('content config: editor.loginUrl must be an https address');
  if (join(site.publicDir, site.media.output) !== join(site.media.input)) {
    throw new Error(`content config: media.input (${site.media.input}) must be media.output (${site.media.output}) inside publicDir (${site.publicDir})`);
  }
  const names = site.files.map((file) => file.name);
  const repeated = names.find((name, i) => names.indexOf(name) !== i);
  if (repeated) throw new Error(`content config: two content files are named "${repeated}"`);
  const unknown = site.files.find((file) => !Object.hasOwn(site.groups, file.group));
  if (unknown) throw new Error(`content config: "${unknown.name}" is in group "${unknown.group}", which is not listed in groups`);
  return Object.freeze({ ...site, folders: defineFolders(config.folders, site) });
}

/**
 * Loads a site's content.config.mjs.
 * @param {string} root the site's folder
 * @returns {Promise<ReturnType<typeof defineSite>>}
 */
export async function loadSite(root) {
  const file = join(resolve(root), CONFIG_FILE);
  let loaded;
  try {
    loaded = await import(pathToFileURL(file).href);
  } catch (error) {
    throw new Error(`Could not load ${CONFIG_FILE} from ${resolve(root)}: ${error.message}`);
  }
  if (!loaded.default) throw new Error(`${CONFIG_FILE} must have a default export: export default defineSite({ ... })`);
  return loaded.default;
}

/**
 * Checks every content file of a site, and every entry in its folders, including that each uploaded
 * picture and video exists.
 * @param {ReturnType<typeof defineSite>} site
 * @param {string} root the site's folder
 * @returns {Record<string, any>} the checked content: a file's values under its name, and a folder's
 *   entries (a list) under the folder's name
 * @throws {ContentError} listing the problems in every file, so they can all be fixed in one go
 */
export function checkSite(site, root) {
  const context = { media: site.media, fileProblem: fileProblemIn(join(root, site.publicDir)) };
  const problems = [];
  const content = {};
  const sources = [...site.files.map((file) => [file.name, () => loadContent(root, file, context)]), ...site.folders.map((folder) => [folder.name, () => loadFolder(root, folder, context)])];
  for (const [name, load] of sources) {
    try {
      content[name] = load();
    } catch (error) {
      if (!(error instanceof ContentError)) throw error;
      problems.push(error.message);
    }
  }
  if (problems.length) throw new ContentError(problems.join('\n\n'));
  return content;
}
