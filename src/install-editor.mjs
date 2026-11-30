// Puts the editor into a site: the editor page, a fixed copy of Sveltia CMS and the site's form, all
// under <publicDir>/admin. The files are generated (add public/admin to .gitignore): the editor's
// version is this package's, so updating the package updates every site's editor.
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { editorForm } from './editor-form.mjs';

export const EDITOR_VERSION = '5.0.6';
const EDITOR_FILES = fileURLToPath(new URL(`../editor/sveltia-cms-${EDITOR_VERSION}`, import.meta.url));
const VENDOR = `vendor/sveltia-cms-${EDITOR_VERSION}`;

/** @param {string} title shown in the browser tab */
export const editorPage = (title = 'Edit the website') => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="robots" content="noindex" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title.replace(/[&<>"]/g, '')}</title>
    <!-- The form is generated from content.config.mjs by content-kit. -->
    <link href="/admin/config.yml" type="application/yaml" rel="cms-config-url" />
  </head>
  <body>
    <!-- A fixed copy of Sveltia CMS served from this site, so it only changes when content-kit does. -->
    <script src="/admin/${VENDOR}/sveltia-cms.js"></script>
  </body>
</html>
`;

/**
 * @param {ReturnType<typeof import('./site.mjs').defineSite>} site
 * @param {string} root the site's folder
 * @returns {Promise<string>} the folder the editor was written to
 */
export async function installEditor(site, root) {
  const target = join(root, site.publicDir, 'admin');
  await rm(target, { recursive: true, force: true });
  await mkdir(join(target, 'vendor'), { recursive: true });
  await cp(EDITOR_FILES, join(target, VENDOR), { recursive: true });
  await writeFile(join(target, 'index.html'), editorPage());
  await writeFile(join(target, 'config.yml'), editorForm(site));
  return target;
}
