// Saving a new login where only its owner can read it. An existing file is never replaced: a saved
// password that gets overwritten is a login nobody can use any more.
import { randomBytes } from 'node:crypto';
import { accessSync, constants, existsSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { SettingsError } from './settings.mjs';

const PASSWORD_BYTES = 18;

export const newPassword = () => randomBytes(PASSWORD_BYTES).toString('base64url');

/** Checked before anything is created in the editor, so a new password always has somewhere to go. */
export function mustBeFree(path) {
  if (existsSync(path)) throw new SettingsError(`${path} already exists: choose a new file so the saved login in it is not lost`);
  const folder = dirname(resolve(path));
  try {
    accessSync(folder, constants.W_OK);
  } catch {
    throw new SettingsError(`The folder ${folder} does not exist or cannot be written to`);
  }
}

/** @param {string} path @param {{username: string, password: string, temporary?: boolean}} login */
export function saveLogin(path, login) {
  writeFileSync(path, `${JSON.stringify(login)}\n`, { mode: 0o600, flag: 'wx' });
}
