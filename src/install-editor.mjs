// Puts the editor into a site: the editor page, a fixed copy of Sveltia CMS, the site's form, its
// look (if it has one) and a note of the version, all under <publicDir>/admin. The files are
// generated (add public/admin to .gitignore): the editor's version is this package's, so updating
// the package updates every site's editor.
import { readFileSync, statSync } from 'node:fs';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { THEME_FILE, barHtml, themeCss } from './brand.mjs';
import { editorForm } from './editor-form.mjs';
import { esc } from './format.mjs';

export const EDITOR_VERSION = '5.0.6';
const EDITOR_FILES = fileURLToPath(new URL(`../editor/sveltia-cms-${EDITOR_VERSION}`, import.meta.url));
const VENDOR = `vendor/sveltia-cms-${EDITOR_VERSION}`;
/** Served at /admin/version.json: which version of this package and of the editor the site runs. */
export const VERSION_FILE = 'version.json';

/** This package's version. Read when asked, not on import, so a server that only loads content never needs the file. */
export const kitVersion = () => JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

const PAGE_TITLE = 'Edit the website';

const NO_BRAND = Object.freeze({ logo: null, color: null, background: null, bar: null });

/** One more line inside the page, indented like the rest, or nothing. */
const line = (html) => (html ? `\n    ${html}` : '');

/**
 * @param {string} [siteName] added to the title shown in the browser tab, e.g. "Edit the website · Acme"
 * @param {ReturnType<typeof import('./brand.mjs').defineBrand>} [brand] the site's look: colours and a bar across the top
 */
export const editorPage = (siteName = '', brand = NO_BRAND) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="robots" content="noindex" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(siteName ? `${PAGE_TITLE} · ${siteName}` : PAGE_TITLE)}</title>
    <!-- The form is generated from content.config.mjs by content-kit. -->
    <link href="/admin/config.yml" type="application/yaml" rel="cms-config-url" />${line(themeCss(brand) ? `<link rel="stylesheet" href="/admin/${THEME_FILE}" />` : '')}
  </head>
  <body>${line(barHtml(brand))}
    <!-- A fixed copy of Sveltia CMS served from this site, so it only changes when content-kit does. -->
    <script src="/admin/${VENDOR}/sveltia-cms.js"></script>
  </body>
</html>
`;

/** The logo is served from the site, so it has to be one of the site's public files. */
function checkLogo(site, root) {
  const { logo } = site.brand;
  if (logo && !statSync(join(root, site.publicDir, logo), { throwIfNoEntry: false })?.isFile()) throw new Error(`content config: brand.logo (${logo}) is not a file in ${site.publicDir}`);
}

/**
 * @param {ReturnType<typeof import('./site.mjs').defineSite>} site
 * @param {string} root the site's folder
 * @returns {Promise<string>} the folder the editor was written to
 */
export async function installEditor(site, root) {
  checkLogo(site, root);
  const theme = themeCss(site.brand);
  const target = join(root, site.publicDir, 'admin');
  await rm(target, { recursive: true, force: true });
  await mkdir(join(target, 'vendor'), { recursive: true });
  await cp(EDITOR_FILES, join(target, VENDOR), { recursive: true });
  await writeFile(join(target, 'index.html'), editorPage(site.name, site.brand));
  if (theme) await writeFile(join(target, THEME_FILE), theme);
  await writeFile(join(target, 'config.yml'), editorForm(site));
  await writeFile(join(target, VERSION_FILE), `${JSON.stringify({ contentKit: kitVersion(), editor: EDITOR_VERSION })}\n`);
  return target;
}
