// Content files are edited by a site owner in a form, so every value is checked before a site uses
// it. A bad edit must be reported with a message that names the field.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choice, email, group, image, lines, link, richText, text, toggle, video } from '../src/fields.mjs';
import { ContentError, parseContent } from '../src/load.mjs';
import { validateContent } from '../src/validate.mjs';

const media = { output: '/uploads' };
const check = (value, fields, fileProblem) => validateContent(value, fields, { media, fileProblem });

test('a complete, well-formed value has no problems', () => {
  const fields = [text('title', 'Title'), link('href', 'Link'), group('card', 'Card', [lines('body', 'Body')])];
  assert.deepEqual(check({ title: 'Hello', href: '/about', card: { body: 'One\nTwo' } }, fields), []);
});

test('text must be a non-empty string within its length limit, and single-line text has no line break', () => {
  const fields = [text('title', 'Title', { max: 10 })];
  assert.deepEqual(check({}, fields), ['title: is missing']);
  assert.deepEqual(check({ title: '   ' }, fields), ['title: is empty']);
  assert.deepEqual(check({ title: 42 }, fields), ['title: must be text']);
  assert.deepEqual(check({ title: 'x'.repeat(11) }, fields), ['title: is longer than 10 characters']);
  assert.deepEqual(check({ title: 'a\nb' }, fields), ['title: must be a single line']);
  assert.deepEqual(check({ title: 'a\nb' }, [lines('title', 'Title')]), []);
});

test('links must stay on the site, or use https or mailto, and may not be half-typed', () => {
  const fields = [link('href', 'Link')];
  for (const ok of ['#shop', '/#shop', '/about', '/', 'https://example.com/a?b=1', 'mailto:hi@example.com']) assert.deepEqual(check({ href: ok }, fields), [], ok);
  for (const bad of ['javascript:alert(1)', 'http://example.com', '//evil.example', '/\\evil.example', 'about', 'https://exa mple.com', ' /about', 'https://', 'mailto:', '#']) {
    assert.deepEqual(check({ href: bad }, fields), ['href: must start with /, #, https:// or mailto: and contain no spaces'], bad);
  }
});

test('an email address must look like one and contain only safe characters', () => {
  const fields = [email('contact', 'Contact')];
  assert.deepEqual(check({ contact: 'hello+shop@example.co.uk' }, fields), []);
  for (const bad of ['hello', 'hello@', 'hello@example', 'hello @example.com', '@example.com', '"><script>@example.com']) {
    assert.deepEqual(check({ contact: bad }, fields), ['contact: must be an email address'], bad);
  }
});

test('placeholders in text must be ones the field knows, spelled exactly', () => {
  const fields = [text('note', 'Note', { tokens: ['shipDate'] })];
  assert.deepEqual(check({ note: 'Ships {shipDate} · order now' }, fields), []);
  for (const typo of ['Ships {shipdate}', 'Ships { shipDate }', 'Ships {shipDate', 'Ships shipDate}']) {
    assert.deepEqual(check({ note: typo }, fields), ['note: may only use curly brackets for {shipDate}'], typo);
  }
  assert.deepEqual(check({ note: 'Curly {brackets} are fine here' }, [text('note', 'Note')]), []);
});

test('pictures and videos must be uploaded files of the right type, inside the site’s uploads folder', () => {
  const fields = [image('photo', 'Photo'), video('clip', 'Clip')];
  assert.deepEqual(check({ photo: '/uploads/a/banner.WEBP', clip: '/uploads/intro.mp4' }, fields), []);
  for (const bad of ['https://example.com/a.jpg', '/uploads/../secret/a.jpg', '/uploads/a..b.jpg', '/uploads/a.gif', '/assets/a.jpg', '/uploads/a b.jpg', '/uploads/jpg', 'a.jpg']) {
    assert.deepEqual(check({ photo: bad, clip: '/uploads/intro.mp4' }, fields), ['photo: must be a JPG, JPEG, PNG, WEBP file in /uploads'], bad);
  }
  assert.deepEqual(check({ photo: '/uploads/a.jpg', clip: '/uploads/a.jpg' }, fields), ['clip: must be a MP4, WEBM, MOV file in /uploads']);
  const other = validateContent({ photo: '/assets/uploads/a.jpg' }, [image('photo', 'Photo')], { media: { output: '/assets/uploads' } });
  assert.deepEqual(other, [], 'each site names its own uploads folder');
});

test('uploaded files are only looked up on disk when a checker is supplied', () => {
  const fields = [image('photo', 'Photo')];
  assert.deepEqual(check({ photo: '/uploads/not-on-disk.png' }, fields), []);
  const missing = (path, kind) => `${kind} not found: ${path}`;
  assert.deepEqual(check({ photo: '/uploads/gone.png' }, fields, missing), ['photo: image not found: /uploads/gone.png']);
});

test('formatted text is a long piece of Markdown', () => {
  const fields = [richText('body', 'Body')];
  assert.deepEqual(check({ body: '## Heading\n\nA paragraph with **bold** and a [link](/about).\n\n- one\n- two' }, fields), []);
  assert.deepEqual(check({ body: '   ' }, fields), ['body: is empty']);
  assert.deepEqual(check({ body: 'x'.repeat(60001) }, fields), ['body: is longer than 60000 characters']);
  assert.deepEqual(check({ body: ['not text'] }, fields), ['body: must be text']);
});

test('choices, tick boxes and optional fields', () => {
  const fields = [choice('mood', 'Mood', [{ value: 'calm', label: 'Calm' }, { value: 'bold', label: 'Bold' }]), toggle('on', 'On'), text('note', 'Note', { optional: true, max: 5 })];
  assert.deepEqual(check({ mood: 'bold', on: false }, fields), []);
  assert.deepEqual(check({ mood: 'bold', on: false, note: '   ' }, fields), [], 'only spaces counts as blank');
  assert.deepEqual(check({ mood: 'loud', on: 'yes', note: 'too long' }, fields), ['mood: must be one of calm, bold', 'on: must be ticked or unticked', 'note: is longer than 5 characters']);
  assert.deepEqual(check({ mood: 'calm' }, fields), ['on: is missing']);
});

test('lists check their size and every item, and groups report every problem with its full path', () => {
  const fields = [text('tags', 'Tags', { list: { min: 1, max: 2 } }), group('steps', 'Steps', [text('name', 'Name'), link('href', 'Link')], { list: { min: 0, max: 3 } })];
  assert.deepEqual(check({ tags: ['a'], steps: [] }, fields), []);
  assert.deepEqual(check({ tags: 'a', steps: [] }, fields), ['tags: must be a list']);
  assert.deepEqual(check({ tags: [], steps: [] }, fields), ['tags: needs at least 1 item']);
  assert.deepEqual(check({ tags: ['a', 'b', 'c'], steps: [] }, fields), ['tags: allows at most 2 items']);
  assert.deepEqual(check({ tags: ['a', ''], steps: [{ name: 'ok', href: 'nope' }, {}, 'x'] }, fields), [
    'tags[2]: is empty',
    'steps[1].href: must start with /, #, https:// or mailto: and contain no spaces',
    'steps[2].name: is missing',
    'steps[2].href: is missing',
    'steps[3]: must be a group of fields',
  ]);
  assert.deepEqual(check(null, fields), ['content must be a group of fields']);
  assert.deepEqual(check({ tags: ['a'], steps: [], leftover: 1 }, fields), [], 'keys the fields do not describe are ignored');
});

test('parseContent returns a frozen copy of valid content, and names the file and fields otherwise', () => {
  const fields = [group('hero', 'Banner', [text('title', 'Title')]), text('tags', 'Tags', { list: { min: 1, max: 3 } })];
  const content = parseContent('content/x.json', '{"hero":{"title":"Hi"},"tags":["a"]}', fields, { media });
  assert.deepEqual(content, { hero: { title: 'Hi' }, tags: ['a'] });
  assert.ok(Object.isFrozen(content) && Object.isFrozen(content.hero) && Object.isFrozen(content.tags));
  assert.throws(() => parseContent('content/x.json', '{"hero": ', fields, { media }), (e) => e instanceof ContentError && /content\/x\.json is not valid JSON/.test(e.message));
  assert.throws(
    () => parseContent('content/x.json', '{"hero":{"title":""},"tags":[]}', fields, { media }),
    (e) => e instanceof ContentError && /content\/x\.json has 2 problems:\n  - hero\.title: is empty\n  - tags: needs at least 1 item$/.test(e.message),
  );
});

test('a field named like a built-in object property is missing when the content leaves it out', async () => {
  const { validateContent: check, text: field } = await import('../src/index.mjs');
  assert.deepEqual(check({}, [field('constructor', 'C'), field('toString', 'T', { optional: true })], { media: { output: '/uploads' } }), ['constructor: is missing']);
});
