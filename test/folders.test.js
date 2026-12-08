// A folder of entries: content the owner can add to, such as blog posts. Each entry is one JSON file,
// named after its title when it is created, and checked like any other content file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ContentError, ENTRY_NAME_PATTERN, checkSite, date, defineSite, editorForm, editorFormData, lines, loadSite, text, toggle, validateContent } from '../src/index.mjs';

const FIXTURE = fileURLToPath(new URL('./fixture-site', import.meta.url));
const CLI = fileURLToPath(new URL('../bin/content-kit.mjs', import.meta.url));
const site = await loadSite(FIXTURE);
const EDITOR = { repo: 'owner/site', loginUrl: 'https://login.example/t/site' };
const POSTS = { name: 'posts', label: 'Blog posts', itemLabel: 'Post', path: 'content/posts', fields: [text('title', 'Title'), date('date', 'Date')] };
const withFolder = (changes = {}) => defineSite({ editor: EDITOR, files: [], folders: [{ ...POSTS, ...changes }] });

/** A throwaway copy of the fixture site's content that a test can break. */
function copyOfSite() {
  const dir = mkdtempSync(join(tmpdir(), 'content-kit-'));
  cpSync(FIXTURE, dir, { recursive: true });
  return dir;
}
const post = (dir, file, value) => writeFileSync(join(dir, 'content/posts', file), typeof value === 'string' ? value : JSON.stringify(value));
const GOOD_POST = { title: 'Third', date: '2026-12-05', summary: 'S', body: 'B', published: true };

test('a date is a real calendar day, written year-month-day', () => {
  const problems = (value) => validateContent({ day: value }, [date('day', 'Day')], { media: { output: '/uploads' } });
  assert.deepEqual(problems('2026-12-08'), []);
  assert.deepEqual(problems('2024-02-29'), [], 'a leap day');
  for (const bad of ['2026-02-30', '2026-13-01', '08/12/2026', '2026-12-08T10:00:00Z', '2026-1-8', '']) assert.equal(problems(bad).length, 1, bad);
  assert.deepEqual(problems('2026-02-30'), ['day: must be a date, like 2026-01-31']);
  assert.deepEqual(problems(20261208), ['day: must be text']);
  assert.deepEqual(validateContent({}, [date('day', 'Day', { optional: true })], { media: { output: '/uploads' } }), []);
});

test('a date is edited with a day picker in the owner’s own time zone, starting at today unless it may be left blank', () => {
  const field = editorFormData(site).collections.find((c) => c.name === 'posts').fields.find((f) => f.name === 'date');
  assert.deepEqual(field, { name: 'date', label: 'Date', widget: 'datetime', type: 'date', default: '{{now}}' });
  const optional = withFolder({ fields: [text('title', 'Title'), date('until', 'Until', { optional: true })] });
  assert.deepEqual(editorFormData(optional).collections[0].fields[1], { name: 'until', label: 'Until', required: false, widget: 'datetime', type: 'date' });
});

test('a folder gets the usual defaults', () => {
  const [folder] = withFolder().folders;
  assert.deepEqual([folder.title, folder.add, folder.remove, folder.sort], ['title', true, true, null]);
  assert.deepEqual(defineSite({ editor: EDITOR, files: [] }).folders, [], 'a site without folders has none');
  assert.deepEqual(site.folders[0].sort, { field: 'date', newestFirst: true });
});

test('a folder that could not work is rejected', () => {
  assert.throws(() => withFolder({ name: 'Blog Posts' }), /folder name "Blog Posts" must be lower-case letters, numbers and hyphens/);
  assert.throws(() => withFolder({ label: '' }), /folder "posts" needs a label/);
  assert.throws(() => withFolder({ itemLabel: undefined }), /folder "posts" needs an itemLabel/);
  for (const path of ['/content/posts', 'content/../posts', 'content/posts/', '', 'content//posts', 'content\\posts']) assert.throws(() => withFolder({ path }), /folder "posts": path must be a folder inside the site/, path);
  assert.throws(() => withFolder({ title: 'headline' }), /folder "posts": title must name one of its text fields \(it has: title\)/);
  assert.throws(() => withFolder({ title: 'date' }), /title must name one of its text fields/);
  assert.throws(() => withFolder({ fields: [text('title', 'Title', { optional: true })] }), /title must name one of its text fields/);
  assert.throws(() => withFolder({ fields: [text('title', 'Title', { list: { min: 1, max: 2 } })] }), /title must name one of its text fields/);
  assert.throws(() => withFolder({ fields: [text('title', 'Title'), text('slug', 'Slug')] }), /folder "posts" may not have a field called "slug"/);
  assert.throws(() => withFolder({ sort: { field: 'when' } }), /folder "posts": sort\.field must name one of its fields/);
  assert.throws(() => withFolder({ colour: 'red' }), /folder "posts" has no setting "colour"/);
  assert.throws(() => withFolder({ summary: ['title', 'when'] }), /folder "posts": summary must list its fields \(it has: title, date\)/);
  assert.throws(() => withFolder({ summary: 'title' }), /summary must list its fields/);
  assert.throws(() => withFolder({ filters: [{ label: 'Old', field: 'when', is: 'x' }] }), /folder "posts": each filter needs a label, one of its fields and the value to show/);
  assert.throws(() => withFolder({ filters: [{ field: 'title', is: 'x' }] }), /each filter needs a label/);
  assert.throws(() => withFolder({ filters: [{ label: 'Any', field: 'title' }] }), /each filter needs a label/);
  const file = { name: 'posts', label: 'Posts page', path: 'content/posts.json', fields: [] };
  assert.throws(() => defineSite({ editor: EDITOR, files: [file], folders: [POSTS] }), /"posts" is the name of both a content file and a folder/);
  assert.throws(() => defineSite({ editor: EDITOR, files: [], folders: [POSTS, POSTS] }), /two folders are named "posts"/);
  assert.throws(() => defineSite({ editor: EDITOR, files: [], groups: { posts: 'Posts' }, folders: [POSTS] }), /"posts" is the name of both a group and a folder/);
  assert.throws(() => defineSite({ editor: EDITOR, files: [], folders: [POSTS, { ...POSTS, name: 'news' }] }), /folders "posts" and "news" use the same path/);
  assert.throws(() => defineSite({ editor: EDITOR, files: [], folders: 'posts' }), /folders must be a list/);
});

test('checkSite returns a folder’s entries, each with the name of its file, in file-name order', () => {
  const { posts } = checkSite(site, FIXTURE);
  assert.deepEqual(posts.map((p) => [p.slug, p.title, p.date, p.published]), [['first-post', 'First post', '2026-11-02', true], ['second-post', 'Second post', '2026-12-01', false]]);
  assert.equal(posts[1].picture, '/uploads/photo.webp');
  assert.ok(Object.isFrozen(posts) && Object.isFrozen(posts[0]));
});

test('a folder that does not exist yet has no entries', () => {
  const dir = copyOfSite();
  try {
    rmSync(join(dir, 'content/posts'), { recursive: true });
    assert.deepEqual(checkSite(site, dir).posts, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every problem in a folder is reported by file and field', () => {
  const dir = copyOfSite();
  try {
    post(dir, 'third.json', { ...GOOD_POST, date: 'tomorrow', picture: '/uploads/gone.webp' });
    post(dir, 'broken.json', '{ not json');
    post(dir, 'Loud Name.json', GOOD_POST);
    post(dir, 'notes.txt', 'hello');
    mkdirSync(join(dir, 'content/posts/drafts'));
    assert.throws(
      () => checkSite(site, dir),
      (e) =>
        e instanceof ContentError &&
        e.message.includes('content/posts/third.json has 2 problems:\n  - date: must be a date, like 2026-01-31\n  - picture: file not found: /uploads/gone.webp') &&
        e.message.includes('content/posts/broken.json is not valid JSON') &&
        e.message.includes('content/posts/Loud Name.json: the file name must be lower-case letters and numbers, with hyphens between words, and end in .json') &&
        e.message.includes('content/posts/notes.txt: the file name must be') &&
        e.message.includes('content/posts/drafts: only entry files belong in this folder'),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an entry’s file name is safe to use as a web address', () => {
  for (const good of ['a', 'first-post', '2026-12-08-nourish-4f9a', 'post_2']) assert.ok(ENTRY_NAME_PATTERN.test(good), good);
  for (const bad of ['', '-a', 'a-', 'a--b', 'A', 'a b', 'a.b', '../a', 'a/b', 'é']) assert.ok(!ENTRY_NAME_PATTERN.test(bad), bad);
});

test('a folder is a section of the editor where the owner adds, edits and deletes entries', () => {
  const form = editorFormData(site);
  assert.deepEqual(form.collections.map((c) => c.name), ['pages', 'products', 'posts'], 'folders come after the fixed screens');
  const { fields, ...posts } = form.collections[2];
  assert.deepEqual(posts, {
    name: 'posts',
    label: 'Blog posts',
    label_singular: 'Post',
    folder: 'content/posts',
    format: 'json',
    create: true,
    delete: true,
    identifier_field: 'title',
    summary: '{{title}}',
    sortable_fields: [{ field: 'date', default_sort: 'desc' }, 'title'],
    editor: { preview: false },
  });
  assert.deepEqual(fields.map((f) => f.name), ['title', 'date', 'summary', 'body', 'picture', 'published']);
  // New files are named in plain lower-case letters, so their names work as web addresses.
  assert.deepEqual(form.slug, { encoding: 'ascii', clean_accents: true });
  assert.match(editorForm(site), /\n {2}- name: "posts"\n {4}label: "Blog posts"\n/);
  assert.match(editorForm(site), /\n {4}sortable_fields:\n {6}- field: "date"\n {8}default_sort: "desc"\n {6}- "title"\n/);
});

test('a folder can be closed to adding or deleting, sorted oldest first, and named after another field', () => {
  const closed = defineSite({
    editor: EDITOR,
    files: [],
    folders: [
      {
        name: 'reviews',
        label: 'Reviews',
        itemLabel: 'Review',
        path: 'content/reviews',
        title: 'name',
        add: false,
        remove: false,
        sort: { field: 'name' },
        summary: ['name', 'quote'],
        filters: [{ label: 'Waiting for approval', field: 'approved', is: false }, { label: 'From Ann', field: 'name', is: 'Ann (A.)' }],
        fields: [text('name', 'Name'), lines('quote', 'Quote'), toggle('approved', 'Show')],
      },
    ],
  });
  const [reviews] = editorFormData(closed).collections;
  assert.deepEqual([reviews.create, reviews.delete, reviews.identifier_field, reviews.summary], [false, false, 'name', '{{name}} · {{quote}}']);
  assert.deepEqual(reviews.sortable_fields, [{ field: 'name', default_sort: 'asc' }]);
  assert.deepEqual(reviews.view_filters, [{ label: 'Waiting for approval', field: 'approved', pattern: false }, { label: 'From Ann', field: 'name', pattern: '^Ann \\(A\\.\\)$' }]);
  assert.equal(editorFormData(site).collections[2].view_filters, undefined, 'no filters unless the folder lists some');
  assert.equal(editorFormData(defineSite({ editor: EDITOR, files: [] })).slug, undefined, 'a site without folders has the same form as before');
});

test('the command-line tool counts the entries it checked', () => {
  assert.match(execFileSync('node', [CLI, 'check', FIXTURE], { encoding: 'utf8' }), /Content OK: 2 files and 2 entries checked/);
});

test('an entry is only its declared fields and the name of its file, whatever else the file holds', () => {
  const dir = copyOfSite();
  try {
    post(dir, 'third.json', { ...GOOD_POST, slug: '../../evil', extra: 'x', ['__proto__']: { a: 1 } });
    writeFileSync(join(dir, 'content/posts/fourth.json'), JSON.stringify(GOOD_POST).replace('{', '{"__proto__":{"polluted":true},'));
    const posts = checkSite(site, dir).posts;
    const third = posts.find((p) => p.slug === 'third');
    assert.deepEqual(Object.keys(third).sort(), ['body', 'date', 'published', 'slug', 'summary', 'title']);
    assert.equal(posts.find((p) => p.slug === 'fourth').polluted, undefined);
    assert.equal({}.polluted, undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('placeholder files are skipped, but a file named like a hidden entry is reported', () => {
  const dir = copyOfSite();
  try {
    post(dir, '.DS_Store', 'x');
    post(dir, '.json', GOOD_POST);
    post(dir, '.hello.json', GOOD_POST);
    assert.throws(() => checkSite(site, dir), (e) => e.message.includes('content/posts/.json: the file name must') && e.message.includes('content/posts/.hello.json: the file name must') && !e.message.includes('.DS_Store'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a folder may not overlap another folder, a content file, or the public folder', () => {
  const file = { name: 'home', label: 'Home', path: 'content/home.json', fields: [] };
  const news = { ...POSTS, name: 'news' };
  assert.throws(() => defineSite({ editor: EDITOR, files: [file], folders: [{ ...POSTS, path: 'content' }] }), /folder "posts" \(content\) holds the content file "home"/);
  assert.throws(() => defineSite({ editor: EDITOR, files: [], folders: [POSTS, { ...news, path: 'content/posts/old' }] }), /folders "posts" and "news" overlap/);
  assert.throws(() => defineSite({ editor: EDITOR, files: [], folders: [{ ...POSTS, path: 'content/posts/old' }, { ...news, path: 'content/posts' }] }), /folders "posts" and "news" overlap/);
  for (const path of ['public/posts', 'public']) assert.throws(() => withFolder({ path }), /folder "posts" may not be inside public, where every file is published as it is/, path);
  for (const path of ['.hidden', 'content/.git']) assert.throws(() => withFolder({ path }), /path must be a folder inside the site/, path);
  assert.ok(defineSite({ editor: EDITOR, files: [file], folders: [POSTS, { ...news, path: 'content/postscript' }] }), 'a folder whose name only starts the same is fine');
});

test('a folder named like a built-in object property is checked like any other', () => {
  assert.equal(withFolder({ name: 'constructor' }).folders[0].name, 'constructor');
});

test('sort, summary and filters must use fields that make sense for them', () => {
  const fields = [text('title', 'Title'), toggle('published', 'Show'), text('tags', 'Tags', { list: { min: 0, max: 3 } })];
  assert.throws(() => withFolder({ fields, sort: { field: 'tags' } }), /sort\.field must name one of its fields/);
  assert.throws(() => withFolder({ fields, sort: { field: 'title', newestFirst: 'yes' } }), /sort\.newestFirst must be true or false/);
  assert.throws(() => withFolder({ fields, summary: ['tags'] }), /summary must list its fields/);
  assert.throws(() => withFolder({ fields, filters: [{ label: 'X', field: 'published', is: 'no' }] }), /each filter needs a label/);
  assert.throws(() => withFolder({ fields, filters: [{ label: 'X', field: 'title', is: true }] }), /each filter needs a label/);
  assert.ok(withFolder({ fields, filters: [{ label: 'X', field: 'published', is: false }] }));
});
