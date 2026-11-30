// The editor wearing a site's look: its name and logo, its colours, and an optional bar across the top.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineSite, editorForm, editorFormData, installEditor } from '../src/index.mjs';
import { THEME_FILE, barHtml, contrastWithWhite, defineBrand, hslOf, readable, themeCss } from '../src/brand.mjs';
import { editorPage } from '../src/install-editor.mjs';

const FIXTURE = fileURLToPath(new URL('./fixture-site', import.meta.url));
const BASE = { editor: { repo: 'owner/site', loginUrl: 'https://login.example/t/site' }, files: [] };
const OLIVE = '#343b23';
const CREAM = '#f8f5ed';
const BAR = { title: 'Website editor', note: 'Built by Example Studio' };

/** A throwaway copy of the fixture site's files (not its config: the test passes its own site). */
function copyOfFiles() {
  const dir = mkdtempSync(join(tmpdir(), 'content-kit-brand-'));
  cpSync(FIXTURE, dir, { recursive: true });
  return dir;
}

test('a site without a look has none, and the editor page is the plain one', () => {
  const site = defineSite(BASE);
  assert.deepEqual(site.brand, { logo: null, color: null, background: null, bar: null });
  assert.equal(themeCss(site.brand), '');
  const page = editorPage('', site.brand);
  assert.equal(page, editorPage(), 'no look changes nothing on the page');
  assert.doesNotMatch(page, /theme\.css|editor-bar|nc-root/);
  assert.ok(!('app_title' in editorFormData(site)) && !('logo' in editorFormData(site)));
});

test('the look is checked: a typo or a value that could not work is refused with the reason', () => {
  const brand = (value) => () => defineSite({ ...BASE, brand: value });
  assert.throws(brand({ colour: OLIVE }), /brand has no setting "colour" \(it has: logo, color, background, bar\)/);
  assert.throws(brand({ color: 'olive' }), /brand\.color must be a colour like "#343b23"/);
  assert.throws(brand({ color: '#343' }), /brand\.color must be a colour like/);
  assert.throws(brand({ background: CREAM }), /brand\.background needs brand\.color/);
  assert.throws(brand({ color: OLIVE, background: 'cream' }), /brand\.background must be a colour like/);
  assert.throws(brand({ logo: 'https://example.com/logo.png' }), /brand\.logo must be a picture on the site/);
  assert.throws(brand({ logo: '/logo.gif' }), /brand\.logo must be a picture on the site/);
  assert.throws(brand({ logo: '/../secret.png' }), /brand\.logo must be a picture on the site/);
  assert.throws(brand({ logo: '/uploads/logo.png' }), /brand\.logo must not be in the uploads folder \(\/uploads\)/);
  assert.throws(brand({ logo: '/Uploads/logo.png' }), /brand\.logo must not be in the uploads folder/, 'whatever the capitals');
  assert.throws(() => defineBrand({ logo: '/uploads/logo.png' }, '/uploads/'), /brand\.logo must not be in the uploads folder/, 'whatever the trailing slash');
  assert.throws(brand({ logo: '//elsewhere.example/logo.png' }), /brand\.logo must be a picture on the site/);
  assert.throws(brand({ logo: '/img//logo.png' }), /with no "\.\." or "\/\/" in it/);
  assert.throws(brand({ bar: 'Website editor' }), /brand\.bar must be \{ title, note \}/);
  assert.throws(brand({ bar: { note: 'Built by us' } }), /brand\.bar\.title must be text/);
  assert.throws(brand({ bar: { title: 'x'.repeat(81) } }), /brand\.bar\.title must be 80 characters or fewer/);
  assert.throws(brand({ bar: { title: 'Editor', help: 'me' } }), /brand\.bar has no setting "help"/);
  assert.throws(brand('olive'), /brand must be a set of settings/);
  assert.deepEqual(defineSite({ ...BASE, brand: null }).brand, defineSite(BASE).brand, 'null means no look, as it does for each setting');
  const fine = defineSite({ ...BASE, brand: { logo: '/favicon.svg', color: OLIVE, background: CREAM, bar: BAR } });
  assert.deepEqual(fine.brand, { logo: '/favicon.svg', color: OLIVE, background: CREAM, bar: { title: 'Website editor', note: 'Built by Example Studio' } });
  assert.ok(Object.isFrozen(fine.brand) && Object.isFrozen(fine.brand.bar));
  assert.deepEqual(defineBrand({ bar: { title: 'Editor' } }, '/uploads').bar, { title: 'Editor', note: '' });
});

test('a colour is read as hue, saturation and lightness', () => {
  assert.deepEqual(hslOf('#ffffff'), { h: 0, s: 0, l: 100 });
  assert.deepEqual(hslOf('#000000'), { h: 0, s: 0, l: 0 });
  assert.deepEqual(hslOf('#ff0000'), { h: 0, s: 100, l: 50 });
  assert.deepEqual(hslOf('#0000FF'), { h: 240, s: 100, l: 50 });
  assert.deepEqual(hslOf(OLIVE), { h: 78, s: 26, l: 18 });
  assert.deepEqual(hslOf('#ff0001'), { h: 0, s: 100, l: 50 }, 'a red just short of a full turn is hue 0, not 360');
});

test('a button colour is darkened just enough for white writing on it to be easy to read', () => {
  const pale = hslOf('#f8e08a');
  assert.ok(contrastWithWhite(pale) < 4.5, 'white on pale yellow is hard to read');
  const fixed = readable(pale);
  assert.ok(contrastWithWhite(fixed) >= 4.5);
  assert.ok(contrastWithWhite({ ...fixed, l: fixed.l + 1 }) < 4.5, 'no darker than it has to be');
  assert.deepEqual({ h: fixed.h, s: fixed.s }, { h: pale.h, s: pale.s }, 'the hue is kept');
  assert.deepEqual(readable(hslOf(OLIVE)), hslOf(OLIVE), 'a colour that already reads well is left alone');
  // Every kind of colour ends up readable: greys, white, black, and the hues white shows up worst on.
  for (const hex of ['#ffffff', '#000000', '#808080', '#ffff00', '#00ff00', '#00ffff', '#ff8800', '#ff00ff', '#fafad2', '#7fff00']) {
    const colour = readable(hslOf(hex));
    assert.ok(contrastWithWhite(colour) >= 4.5, `${hex} became hsl(${colour.h} ${colour.s}% ${colour.l}%)`);
  }
});

test('the colours become the editor’s theme, in light and in dark', () => {
  const css = themeCss(defineBrand({ color: OLIVE, background: CREAM }, '/uploads'));
  // Greys and borders lean towards the background colour; buttons and highlights are the brand colour.
  assert.match(css, /html:root \{ --sui-base-hue: 44; \}/);
  assert.match(css, /html:root\[data-theme="light"\] \{[^}]*--sui-background-color-3-hsl: 44 44% 94%;/);
  assert.match(css, /@media \(prefers-color-scheme: light\) \{\n  html:root:not\(\[data-theme\]\) \{[^}]*--sui-background-color-3-hsl: 44 44% 94%;/);
  assert.match(css, /html:root\[data-theme="light"\] \{[^}]*--sui-primary-accent-color: hsl\(78 26% 18%\);/);
  assert.match(css, /--sui-primary-accent-color-translucent: hsl\(78 26% 18% \/ 60%\);/);
  // In the dark a very dark button would vanish, so it is lifted; the backgrounds stay the editor's own.
  const dark = /html:root\[data-theme="dark"\] \{([^}]*)\}/.exec(css)[1];
  assert.match(dark, /--sui-primary-accent-color: hsl\(78 26% 38%\);/);
  assert.doesNotMatch(dark, /background-color/);
  assert.match(css, /@media \(prefers-color-scheme: dark\) \{\n  html:root:not\(\[data-theme\]\) \{/);
  assert.doesNotMatch(css, /editor-bar|nc-root/, 'no bar unless one is asked for');
  // Without a background colour the backgrounds are a soft tint of the brand colour.
  assert.match(themeCss(defineBrand({ color: OLIVE }, '/uploads')), /--sui-base-hue: 78;[\s\S]*--sui-background-color-3-hsl: 78 25% 94%;/);
  // A grey brand colour has no hue to lend, so the pages stay grey rather than turning pink.
  assert.match(themeCss(defineBrand({ color: '#808080' }, '/uploads')), /--sui-background-color-3-hsl: 0 0% 94%;/);
  // A vivid background is toned down so the form stays calm.
  assert.match(themeCss(defineBrand({ color: OLIVE, background: '#ff0000' }, '/uploads')), /--sui-background-color-3-hsl: 0 60% 94%;/);
});

test('the bar sits above the editor, shows its words as text, and the editor fills the rest', () => {
  const brand = defineBrand({ bar: { title: 'Website <editor>', note: 'Built by A & B' } }, '/uploads');
  assert.equal(barHtml(brand), '<header id="editor-bar"><strong>Website &lt;editor&gt;</strong><span>Built by A &amp; B</span></header>\n    <div id="nc-root"></div>');
  assert.equal(barHtml(defineBrand({ bar: { title: 'Editor' } }, '/uploads')), '<header id="editor-bar"><strong>Editor</strong></header>\n    <div id="nc-root"></div>');
  assert.equal(barHtml(defineBrand({}, '/uploads')), '');
  const css = themeCss(brand);
  assert.match(css, /#editor-bar \{/);
  // The editor's own full-screen parts must stay under the bar, not over it.
  assert.match(css, /#nc-root \{[^}]*contain: layout;/);
  assert.doesNotMatch(css, /--sui-/, 'a bar alone changes no colours');
  const page = editorPage('Acme', brand);
  assert.ok(page.includes(`<link rel="stylesheet" href="/admin/${THEME_FILE}" />`));
  assert.ok(page.indexOf('id="nc-root"') < page.indexOf('<script'), 'the editor’s place exists before the editor starts');
  assert.doesNotMatch(page, /https?:\/\//, 'nothing is loaded from another site');
});

test('the editor is named after the site and shows its logo', () => {
  const site = defineSite({ ...BASE, name: 'Grace & Tallow', brand: { logo: '/favicon.svg' } });
  const form = editorFormData(site);
  assert.equal(form.app_title, 'Grace & Tallow website editor');
  assert.deepEqual(form.logo, { src: '/favicon.svg' });
  assert.ok(!('logo' in editorFormData(defineSite({ ...BASE, name: 'Acme' }))));
  // A name with quotes or a line break stays one value in the settings file.
  const odd = editorForm(defineSite({ ...BASE, name: 'Acme "Best"\nlogo: x' }));
  assert.ok(odd.includes('app_title: "Acme \\"Best\\"\\nlogo: x website editor"\n'));
  assert.doesNotMatch(odd, /^logo:/m);
  // A site described by hand, without defineSite, has no look rather than an error.
  const { brand: _none, ...plain } = site;
  assert.ok(!('logo' in editorFormData(plain)));
});

test('installing the editor writes the theme, and refuses a logo that is not there', async () => {
  const dir = copyOfFiles();
  try {
    writeFileSync(join(dir, 'public/logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
    const branded = defineSite({ ...BASE, name: 'Acme', brand: { logo: '/logo.svg', color: OLIVE, bar: BAR } });
    const target = await installEditor(branded, dir);
    assert.equal(readFileSync(join(target, THEME_FILE), 'utf8'), themeCss(branded.brand));
    assert.equal(readFileSync(join(target, 'index.html'), 'utf8'), editorPage('Acme', branded.brand));
    await installEditor(defineSite({ ...BASE, name: 'Acme' }), dir);
    assert.ok(!existsSync(join(target, THEME_FILE)), 'no look, no theme file');
    const missing = defineSite({ ...BASE, brand: { logo: '/nowhere.png' } });
    await assert.rejects(installEditor(missing, dir), /brand\.logo \(\/nowhere\.png\) is not a file in public/);
    mkdirSync(join(dir, 'public/folder.png'));
    await assert.rejects(installEditor(defineSite({ ...BASE, brand: { logo: '/folder.png' } }), dir), /brand\.logo \(\/folder\.png\) is not a file in public/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
