// A site describes its content setup in content.config.mjs. These tests use the small site in
// test/fixture-site: checking its content, generating its editing form, and installing its editor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ContentError, EMAIL_PATTERN, LINK_PATTERN, checkSite, defineSite, editorForm, editorFormData, editorPolicy, imageDimensions, installEditor, isEditorPath, loadSite, text } from '../src/index.mjs';
import { EDITOR_VERSION, VERSION_FILE, kitVersion } from '../src/install-editor.mjs';

const FIXTURE = fileURLToPath(new URL('./fixture-site', import.meta.url));
const CLI = fileURLToPath(new URL('../bin/content-kit.mjs', import.meta.url));
const site = await loadSite(FIXTURE);

/** A throwaway copy of the fixture site that a test can break. */
function copyOfSite() {
  const dir = mkdtempSync(join(tmpdir(), 'content-kit-'));
  cpSync(FIXTURE, dir, { recursive: true });
  // The copy's config must import the package from its real place.
  const config = readFileSync(join(dir, 'content.config.mjs'), 'utf8').replace("'../../src/index.mjs'", JSON.stringify(fileURLToPath(new URL('../src/index.mjs', import.meta.url))));
  writeFileSync(join(dir, 'content.config.mjs'), config);
  return dir;
}

test('defineSite fills in the usual defaults', () => {
  const minimal = defineSite({ editor: { repo: 'owner/site', loginUrl: 'https://login.example/t/site' }, files: [{ name: 'home', label: 'Home', path: 'content/home.json', fields: [text('title', 'Title')] }] });
  assert.deepEqual(minimal.media, { input: 'public/uploads', output: '/uploads' });
  assert.equal(minimal.editor.branch, 'main');
  assert.equal(minimal.files[0].group, 'pages');
  assert.deepEqual(minimal.groups, { pages: 'Website content' });
});

test('defineSite rejects a setup that could not work', () => {
  const base = { editor: { repo: 'owner/site', loginUrl: 'https://login.example/t/site' }, files: [] };
  assert.throws(() => defineSite({ ...base, editor: { ...base.editor, repo: 'just-a-name' } }), /editor\.repo must be "owner\/name"/);
  assert.throws(() => defineSite({ ...base, editor: { ...base.editor, loginUrl: 'http://login.example' } }), /loginUrl must be an https address/);
  assert.throws(() => defineSite({ ...base, media: { input: 'static/img', output: '/uploads' } }), /media\.input .* must be media\.output/);
  const file = { name: 'home', label: 'Home', path: 'content/home.json', fields: [] };
  assert.throws(() => defineSite({ ...base, files: [file, file] }), /two content files are named "home"/);
  assert.throws(() => defineSite({ ...base, files: [{ ...file, group: 'shop' }] }), /group "shop", which is not listed/);
});

test('checkSite returns every content file, checked, including that uploads exist', () => {
  const content = checkSite(site, FIXTURE);
  assert.deepEqual(Object.keys(content), ['home', 'product-one', 'posts']);
  assert.equal(content.home.title, 'Hello & welcome');
  assert.ok(Object.isFrozen(content.home));
  assert.deepEqual(imageDimensions(join(FIXTURE, 'public'), content.home.photo), { width: 640, height: 427 });
});

test('checkSite reports the problems in every file at once, naming files and fields', () => {
  const dir = copyOfSite();
  try {
    writeFileSync(join(dir, 'content/home.json'), JSON.stringify({ ...JSON.parse(readFileSync(join(dir, 'content/home.json'), 'utf8')), photo: '/uploads/gone.webp', clip: '/uploads/gone.mp4', more: 'javascript:x' }));
    rmSync(join(dir, 'content/products/one.json'));
    assert.throws(
      () => checkSite(site, dir),
      (e) =>
        e instanceof ContentError &&
        /content\/home\.json has 3 problems:\n  - more: must start with[^\n]+\n  - photo: file not found: \/uploads\/gone\.webp\n  - clip: file not found: \/uploads\/gone\.mp4\n\ncontent\/products\/one\.json could not be read/.test(e.message),
    );
    writeFileSync(join(dir, 'public/uploads/photo.webp'), 'not a picture');
    assert.throws(() => checkSite(defineSite({ ...site, files: [site.files[1]] }), dir), /could not be read|is not a readable JPG, PNG or WebP/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the editing form has one screen per content file, under its sidebar section, saving to the site’s repository', () => {
  const form = editorFormData(site);
  assert.deepEqual(form.backend, { name: 'github', repo: 'owner/site', branch: 'main', auth_type: 'additions', base_url: 'https://login.example.workers.dev/t/site' });
  assert.deepEqual(form.collections.filter((c) => c.files).map((c) => [c.label, c.files.map((f) => f.file)]), [['Website content', ['content/home.json']], ['Products', ['content/products/one.json']]]);
  assert.equal(form.media_folder, '/public/uploads');
  assert.equal(form.public_folder, '/uploads');
  assert.deepEqual(form.media_libraries.stock_assets, { providers: [] });
  assert.equal(form.media_libraries.default.config.transformations.raster_image.format, 'webp');
});

test('each kind of field becomes the right control, with the same rules as the build', () => {
  const fields = Object.fromEntries(editorFormData(site).collections[0].files[0].fields.map((f) => [f.name, f]));
  assert.equal(fields.title.widget, 'string');
  assert.ok(new RegExp(fields.banner.pattern[0]).test('Ships {shipDate}') && !new RegExp(fields.banner.pattern[0]).test('Ships {shipdate}'));
  assert.equal(fields.banner.hint, 'Write {shipDate} for the date.');
  assert.equal(fields.intro.widget, 'text');
  assert.deepEqual([fields.terms.widget, fields.terms.modes, fields.terms.editor_components], ['richtext', ['rich_text'], []]);
  assert.ok(fields.terms.buttons.includes('link') && fields.terms.buttons.includes('heading-two') && !fields.terms.buttons.includes('code'));
  assert.equal(fields.more.pattern[0], LINK_PATTERN.source);
  assert.ok(new RegExp(fields.contact.pattern[0]).test('a@b.co'));
  assert.deepEqual([fields.photo.widget, fields.photo.accept, fields.photo.choose_url], ['image', '.jpg,.jpeg,.png,.webp', false]);
  assert.deepEqual([fields.clip.widget, fields.clip.accept, fields.clip.required], ['file', '.mp4,.webm,.mov', false]);
  assert.deepEqual(fields.mood.options, [{ value: 'calm', label: 'Calm' }, { value: 'bold', label: 'Bold' }]);
  assert.deepEqual([fields.featured.widget, fields.featured.required, fields.featured.default], ['boolean', false, false]);
  assert.deepEqual([fields.tags.widget, fields.tags.min, fields.tags.field.widget, fields.tags.field.label], ['list', 0, 'string', 'Tag']);
  assert.deepEqual([fields.faq.widget, fields.faq.summary, fields.faq.label_singular, fields.faq.fields.length], ['list', '{{question}}', 'Question', 2]);
  assert.equal(fields.title.required, undefined, 'required is the editor’s default');
  assert.match(editorForm(site), /^# Editing form for Sveltia CMS[^\n]*\n# Generated[^\n]*\nbackend:\n  name: "github"\n/);
});

test('installing the editor writes its page, a fixed copy of the editor and the site’s form', async () => {
  const dir = copyOfSite();
  try {
    writeFileSync(join(dir, 'public/stale-marker'), '');
    const target = await installEditor(site, dir);
    assert.equal(target, join(dir, 'public/admin'));
    const page = readFileSync(join(target, 'index.html'), 'utf8');
    assert.ok(page.includes(`<script src="/admin/vendor/sveltia-cms-${EDITOR_VERSION}/sveltia-cms.js"></script>`));
    assert.ok(page.includes('<link href="/admin/config.yml" type="application/yaml" rel="cms-config-url" />'));
    assert.match(page, /<meta name="robots" content="noindex"/);
    assert.doesNotMatch(page, /https?:\/\//, 'nothing is loaded from another site');
    assert.ok(existsSync(join(target, `vendor/sveltia-cms-${EDITOR_VERSION}/sveltia-cms.js`)));
    assert.ok(existsSync(join(target, `vendor/sveltia-cms-${EDITOR_VERSION}/LICENSE.txt`)));
    assert.equal(readFileSync(join(target, 'config.yml'), 'utf8'), editorForm(site));
    // The site says which version it runs, so one check can tell whether every site is up to date.
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    assert.deepEqual(JSON.parse(readFileSync(join(target, VERSION_FILE), 'utf8')), { contentKit: pkg.version, editor: EDITOR_VERSION });
    assert.equal(kitVersion(), pkg.version);
    writeFileSync(join(target, 'leftover.txt'), 'old');
    await installEditor(site, dir);
    assert.ok(!existsSync(join(target, 'leftover.txt')), 'a second install replaces the folder');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the rules for links and email addresses are available to a site’s own tests', () => {
  assert.ok(LINK_PATTERN.test('/about') && !LINK_PATTERN.test('javascript:alert(1)'));
  assert.ok(EMAIL_PATTERN.test('a@b.co') && !EMAIL_PATTERN.test('nope'));
});

test('the editor page is titled with the site name, and the name is shown as text', async () => {
  const { editorPage } = await import('../src/install-editor.mjs');
  assert.match(editorPage(), /<title>Edit the website<\/title>/);
  assert.match(editorPage('Grace & Tallow'), /<title>Edit the website · Grace &amp; Tallow<\/title>/);
  assert.match(editorPage('</title><script>x'), /<title>Edit the website · &lt;\/title&gt;&lt;script&gt;x<\/title>/);
  const named = defineSite({ name: 'Grace & Tallow', editor: { repo: 'owner/site', loginUrl: 'https://login.example/t/site' }, files: [] });
  assert.equal(named.name, 'Grace & Tallow');
  assert.equal(site.name, '', 'a site without a name has an empty one');
  assert.throws(() => defineSite({ name: 5, editor: { repo: 'owner/site', loginUrl: 'https://login.example/t/site' }, files: [] }), /name must be text/);
});

test('the editor page may reach GitHub and the login service, and loads no outside code', () => {
  const policy = editorPolicy('https://login.example.workers.dev/t/site');
  assert.match(policy, /script-src 'self';/);
  assert.match(policy, /connect-src [^;]*https:\/\/api\.github\.com[^;]* https:\/\/login\.example\.workers\.dev wss:\/\/login\.example\.workers\.dev/);
  assert.match(policy, /form-action 'self' https:\/\/github\.com$/);
  assert.doesNotMatch(policy, /unsafe-eval|\*/);
  for (const path of ['/admin', '/admin/', '/admin/config.yml', '/admin?x=1']) assert.equal(isEditorPath(path), true, path);
  for (const path of ['/', '/administrator', '/assets/admin/x.js']) assert.equal(isEditorPath(path), false, path);
});

test('the command-line tool checks a site and installs its editor', () => {
  const dir = copyOfSite();
  try {
    assert.match(execFileSync('node', [CLI, 'check', dir], { encoding: 'utf8' }), /Content OK: 2 files and 2 entries checked/);
    assert.match(execFileSync('node', [CLI, 'prepare', dir], { encoding: 'utf8' }), /Content OK[\s\S]*Editor written to/);
    assert.ok(existsSync(join(dir, 'public/admin/config.yml')));
    assert.match(execFileSync('node', [CLI, 'policy', dir], { encoding: 'utf8' }), /^default-src 'self';/);
    writeFileSync(join(dir, 'content/products/one.json'), '{"name": ""}');
    const failed = spawnSync('node', [CLI, 'check', dir], { encoding: 'utf8' });
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /content-kit check failed: content\/products\/one\.json has 2 problems:\n  - name: is empty\n  - image: is missing/);
    assert.doesNotMatch(failed.stderr, /\n\s+at /, 'no stack trace for a content problem');
    assert.equal(spawnSync('node', [CLI, 'nonsense'], { encoding: 'utf8' }).status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
