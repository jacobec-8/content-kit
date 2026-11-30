// Where the browser tools point and who they sign in as. All of it comes from the environment, so
// no address, password or secret is ever written into a script or printed.
import { readFileSync } from 'node:fs';

/** A setting is missing or wrong: the message says what to set. */
export class SettingsError extends Error {}

function need(env, name, why) {
  const value = env[name]?.trim();
  if (!value) throw new SettingsError(`Set ${name}: ${why}`);
  return value;
}

function readFile(path, what) {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    throw new SettingsError(`Cannot read the ${what} ${path}: ${error.code ?? error.message}`);
  }
}

function parseJson(text, source) {
  try {
    return JSON.parse(text);
  } catch {
    throw new SettingsError(`${source} is not JSON`);
  }
}

const filled = (value) => typeof value === 'string' && value.length > 0;

/** The address of the site whose editor the tools drive, without a trailing slash. */
export function siteUrl(env = process.env) {
  const value = need(env, 'EDITOR_SITE', 'the address of the site, for example https://www.example.com');
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || !['http:', 'https:'].includes(url.protocol)) throw new SettingsError('EDITOR_SITE is not a web address: it must start with https:// (or http:// for a local copy)');
  return url.href.replace(/\/+$/, '');
}

/** The editor's address. No trailing slash: Vercel redirects /admin/ to /admin. */
export const adminUrl = (site) => `${site}/admin`;

/** A saved login is a JSON file holding { "username", "password" }. Its contents are never echoed. */
export function parseLogin(text, source) {
  const { username, password } = parseJson(text, source) ?? {};
  if (!filled(username) || !filled(password)) throw new SettingsError(`${source} must hold a "username" and a "password"`);
  return { username, password };
}

/** The file EDITOR_LOGIN names: where a login is read from, or where a new one is saved. */
export const loginFile = (env = process.env) => need(env, 'EDITOR_LOGIN', 'the path of a JSON file holding { "username", "password" }');

export function readLogin(env = process.env) {
  const path = loginFile(env);
  return parseLogin(readFile(path, 'login file'), path);
}

/** The login service's admin secret: ADMIN_SECRET, or the JSON file { "ADMIN_SECRET" } that ADMIN_SECRET_FILE names. */
export function adminSecret(env = process.env) {
  if (filled(env.ADMIN_SECRET)) return env.ADMIN_SECRET;
  const path = need(env, 'ADMIN_SECRET_FILE', 'the path of a JSON file holding { "ADMIN_SECRET" } (or set ADMIN_SECRET itself)');
  const secret = parseJson(readFile(path, 'admin secret file'), path)?.ADMIN_SECRET;
  if (!filled(secret)) throw new SettingsError(`${path} must hold "ADMIN_SECRET"`);
  return secret;
}
