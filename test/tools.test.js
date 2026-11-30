// The browser tools (tools/) drive a real editor, so they are exercised against a real site. These
// tests cover the parts that need no browser: reading the settings and comparing two page snapshots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SettingsError, adminSecret, adminUrl, parseLogin, readLogin, siteUrl } from '../tools/lib/settings.mjs';
import { comparePages, firstDifference, parsePaths, relativeLinks } from '../tools/lib/compare.mjs';
import { COMMANDS, usage } from '../tools/lib/commands.mjs';

const scratch = () => mkdtempSync(join(tmpdir(), 'content-kit-tools-'));

test('siteUrl reads EDITOR_SITE and drops a trailing slash', () => {
  assert.equal(siteUrl({ EDITOR_SITE: 'https://www.example.com/' }), 'https://www.example.com');
  assert.equal(siteUrl({ EDITOR_SITE: ' http://localhost:4711 ' }), 'http://localhost:4711');
  assert.equal(adminUrl('https://www.example.com'), 'https://www.example.com/admin');
});

test('siteUrl says what to set when the address is missing or wrong', () => {
  assert.throws(() => siteUrl({}), (error) => error instanceof SettingsError && /Set EDITOR_SITE/.test(error.message));
  assert.throws(() => siteUrl({ EDITOR_SITE: 'example' }), /not a web address/);
  assert.throws(() => siteUrl({ EDITOR_SITE: 'ftp://example.com' }), /not a web address/);
});

test('parseLogin accepts a username and password and nothing less', () => {
  assert.deepEqual(parseLogin('{"username":"ann","password":"p w","extra":1}', 'x.json'), { username: 'ann', password: 'p w' });
  assert.throws(() => parseLogin('not json', 'x.json'), /x\.json is not JSON/);
  assert.throws(() => parseLogin('{"username":"ann"}', 'x.json'), /x\.json must hold a "username" and a "password"/);
  assert.throws(() => parseLogin('{"username":"","password":"p"}', 'x.json'), /must hold/);
});

test('a problem with a login file never repeats what is in the file', () => {
  const error = (() => { try { parseLogin('{"username":"ann","password":12345}', 'x.json'); } catch (e) { return e; } return null; })();
  assert.ok(error instanceof SettingsError);
  assert.ok(!error.message.includes('12345') && !error.message.includes('ann'));
});

test('readLogin reads the file named by EDITOR_LOGIN', () => {
  const file = join(scratch(), 'login.json');
  writeFileSync(file, JSON.stringify({ username: 'ann', password: 'secret' }));
  assert.deepEqual(readLogin({ EDITOR_LOGIN: file }), { username: 'ann', password: 'secret' });
  assert.throws(() => readLogin({}), /Set EDITOR_LOGIN/);
  assert.throws(() => readLogin({ EDITOR_LOGIN: join(scratch(), 'missing.json') }), /Cannot read the login file/);
});

test('adminSecret comes from ADMIN_SECRET or from the file named by ADMIN_SECRET_FILE', () => {
  const file = join(scratch(), 'secret.json');
  writeFileSync(file, JSON.stringify({ ADMIN_SECRET: 'from-file' }));
  assert.equal(adminSecret({ ADMIN_SECRET: 'from-env' }), 'from-env');
  assert.equal(adminSecret({ ADMIN_SECRET_FILE: file }), 'from-file');
  assert.throws(() => adminSecret({}), /Set ADMIN_SECRET_FILE/);
  writeFileSync(file, '{}');
  assert.throws(() => adminSecret({ ADMIN_SECRET_FILE: file }), /must hold "ADMIN_SECRET"/);
});

test('firstDifference finds where two texts part ways', () => {
  assert.equal(firstDifference('same', 'same'), null);
  assert.deepEqual(firstDifference('one two three', 'one twx three', 4, 6), { at: 6, before: 'e two thre', after: 'e twx thre' });
  assert.deepEqual(firstDifference('abc', 'abcdef'), { at: 3, before: 'abc', after: 'abcdef' });
});

test('relativeLinks removes the site address and sorts', () => {
  assert.deepEqual(relativeLinks(['https://a.example/shop', '/about', 'https://other.example/x', null], 'https://a.example'), ['/about', '/shop', 'https://other.example/x']);
});

test('comparePages reports text and link differences', () => {
  const page = { text: 'Hello there', links: ['/a', '/b'] };
  assert.deepEqual(comparePages(page, page), { same: true, text: null, onlyBefore: [], onlyAfter: [] });
  const changed = comparePages(page, { text: 'Hello here', links: ['/a', '/c'] });
  assert.equal(changed.same, false);
  assert.equal(changed.text.at, 6);
  assert.deepEqual(changed.onlyBefore, ['/b']);
  assert.deepEqual(changed.onlyAfter, ['/c']);
});

test('parsePaths reads one page per line, skipping blanks and comments', () => {
  assert.deepEqual(parsePaths('/\n\n# shop\n/shop \n/about\n/shop\n'), ['/', '/shop', '/about']);
  assert.throws(() => parsePaths('/ok\nshop\n'), /must start with "\/": shop/);
});

test('every browser command has a usage line', () => {
  assert.deepEqual(Object.keys(COMMANDS).sort(), ['commit-author', 'compare', 'create-admin', 'edit-field', 'sign-in', 'users', 'wait-for-text']);
  for (const [name, command] of Object.entries(COMMANDS)) {
    assert.ok(command.usage.startsWith(name), name);
    assert.ok(usage().includes(command.usage), name);
  }
});

test('a new login is saved for its owner only, and never over an existing file', async () => {
  const { statSync, readFileSync } = await import('node:fs');
  const { mustBeFree, newPassword, saveLogin } = await import('../tools/lib/login-file.mjs');
  const file = join(scratch(), 'new-login.json');
  mustBeFree(file);
  saveLogin(file, { username: 'ann', password: newPassword() });
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(parseLogin(readFileSync(file, 'utf8'), file).username, 'ann');
  assert.throws(() => mustBeFree(file), (error) => error instanceof SettingsError && /already exists/.test(error.message));
  assert.throws(() => saveLogin(file, { username: 'bob', password: 'x' }), /EEXIST/);
  assert.notEqual(newPassword(), newPassword());
  assert.ok(newPassword().length >= 24);
});

test('the command line explains itself and refuses wrong arguments without opening a browser', async () => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const cli = fileURLToPath(new URL('../bin/content-kit-browser.mjs', import.meta.url));
  const call = (args, env = {}) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });
  const none = call([]);
  assert.equal(none.status, 2);
  assert.match(none.stderr, /Usage: content-kit-browser <command>/);
  assert.match(none.stderr, /EDITOR_LOGIN/);
  assert.equal(call(['compare', 'not-an-address', 'https://b.example']).status, 2);
  assert.match(call(['commit-author', 'nobody']).stderr, /Usage: content-kit-browser commit-author app\|person/);
  assert.match(call(['edit-field', 'Home']).stderr, /Usage: content-kit-browser edit-field/);
  assert.match(call(['wait-for-text', 'no-slash', 'x'], { EDITOR_SITE: 'https://a.example' }).stderr, /Usage: content-kit-browser wait-for-text/);
  const noSite = call(['sign-in'], { EDITOR_LOGIN: '/nonexistent/login.json' });
  assert.equal(noSite.status, 1);
  assert.match(noSite.stderr, /Cannot read the login file|Set EDITOR_SITE/);
  assert.match(call(['create-admin', 'jacob'], { EDITOR_SITE: 'https://a.example' }).stderr, /Set EDITOR_LOGIN/);
});

test('a page with no links at all is treated as missing, not as a match', async () => {
  const { looksMissing } = await import('../tools/lib/compare.mjs');
  assert.equal(looksMissing({ text: 'Page not found', links: [] }), true);
  assert.equal(looksMissing({ text: 'Home', links: ['/shop'] }), false);
});

test('the commit author report names only the commit author options', async () => {
  const { COMMIT_AUTHORS, commitAuthorChosen } = await import('../tools/lib/administration.mjs');
  const checked = ['Administration', 'The GitHub App, with the person as co-author'];
  assert.deepEqual(commitAuthorChosen(checked), ['app']);
  assert.deepEqual(commitAuthorChosen(['Administration', 'The person who made the change']), ['person']);
  assert.deepEqual(commitAuthorChosen(['Administration']), []);
  assert.deepEqual(Object.keys(COMMIT_AUTHORS), ['app', 'person']);
});

test('a step that types a password fails without repeating what was typed', async () => {
  const { StepError, typing } = await import('../tools/lib/session.mjs');
  const playwrightStyle = Object.assign(new Error('locator.fill: Timeout 30000ms exceeded.\nCall log:\n  - fill("hunter2-secret")'), { name: 'TimeoutError' });
  const error = await typing('sign in', async () => { throw playwrightStyle; }).then(() => null, (e) => e);
  assert.ok(error instanceof StepError);
  assert.match(error.message, /Could not sign in \(TimeoutError\)/);
  assert.ok(!error.message.includes('hunter2') && !String(error.stack).includes('hunter2'));
  assert.equal(await typing('sign in', async () => 'done'), 'done');
});

test('wrong options are a usage problem, not a crash', async () => {
  const { UsageError, options } = await import('../tools/lib/session.mjs');
  assert.deepEqual(options(['a', '--gone'], { gone: { type: 'boolean' } }, 'x').positionals, ['a']);
  assert.throws(() => options(['--nope'], { gone: { type: 'boolean' } }, 'the usage line'), (error) => error instanceof UsageError && error.message === 'the usage line');
});

test('a login is chosen for deletion by its exact name only', async () => {
  const { positionOfUser } = await import('../tools/lib/administration.mjs');
  const names = ['Joanna Smith', 'Ann', 'Hannah'];
  assert.equal(positionOfUser(names, 'Ann'), 1);
  assert.equal(positionOfUser(names, 'ann'), -1);
  assert.equal(positionOfUser(names, 'Smith'), -1);
  assert.throws(() => positionOfUser(['Ann', 'Ann'], 'Ann'), /2 logins are named Ann/);
});

test('a new login file needs a folder that exists', async () => {
  const { mustBeFree } = await import('../tools/lib/login-file.mjs');
  assert.throws(() => mustBeFree(join(scratch(), 'no-such-folder', 'login.json')), (error) => error instanceof SettingsError && /folder .* does not exist or cannot be written/.test(error.message));
});

test('an address that is not a web address is not repeated back (it could hold a password)', () => {
  const error = (() => { try { siteUrl({ EDITOR_SITE: 'user:pw@host' }); } catch (e) { return e; } return null; })();
  assert.ok(error instanceof SettingsError && !error.message.includes('pw'));
});

test('an unknown command, even one named like a built-in property, gets the usage', async () => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  for (const bin of ['content-kit-browser.mjs', 'content-kit.mjs']) {
    const outcome = spawnSync(process.execPath, [fileURLToPath(new URL(`../bin/${bin}`, import.meta.url)), 'constructor'], { encoding: 'utf8' });
    assert.equal(outcome.status, 2, bin);
    assert.match(outcome.stderr, /Usage: content-kit/, bin);
  }
  const cli = fileURLToPath(new URL('../bin/content-kit-browser.mjs', import.meta.url));
  const badOption = spawnSync(process.execPath, [cli, 'wait-for-text', '/', 'x', '--nope'], { encoding: 'utf8', env: { PATH: process.env.PATH, EDITOR_SITE: 'https://a.example' } });
  assert.equal(badOption.status, 2);
  assert.match(badOption.stderr, /Usage: content-kit-browser wait-for-text/);
});
