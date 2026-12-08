#!/usr/bin/env node
// content-kit <command> [site folder]
//   check    check every content file and folder entry, including that uploaded pictures and videos exist
//   editor   write the editor (page, editor files, form) into the site's public/admin folder
//   prepare  check, then editor: run this before a site's build and dev server
//   policy   print the Content-Security-Policy for the site's /admin page
import { resolve } from 'node:path';
import { ContentError, checkSite, editorPolicy, installEditor, loadSite } from '../src/index.mjs';

const USAGE = 'Usage: content-kit <check|editor|prepare|policy> [site folder]';
const [command, folder = '.'] = process.argv.slice(2);
const root = resolve(folder);

const COMMANDS = {
  async check(site) {
    const content = checkSite(site, root);
    const entries = site.folders.reduce((count, folder) => count + content[folder.name].length, 0);
    const counted = `${site.files.length} files${site.folders.length ? ` and ${entries} ${entries === 1 ? 'entry' : 'entries'}` : ''}`;
    process.stdout.write(`Content OK: ${counted} checked\n`);
  },
  async editor(site) {
    process.stdout.write(`Editor written to ${await installEditor(site, root)}\n`);
  },
  async prepare(site) {
    await COMMANDS.check(site);
    await COMMANDS.editor(site);
  },
  async policy(site) {
    process.stdout.write(`${editorPolicy(site.editor.loginUrl)}\n`);
  },
};

if (!Object.hasOwn(COMMANDS, command ?? '')) {
  process.stderr.write(`${USAGE}\n`);
  process.exit(2);
}

try {
  await COMMANDS[command](await loadSite(root));
} catch (error) {
  // A content problem is the site owner's to fix, so show only the message; anything else is a bug.
  process.stderr.write(`content-kit ${command} failed: ${error instanceof ContentError ? error.message : error.stack || error}\n`);
  process.exit(1);
}
