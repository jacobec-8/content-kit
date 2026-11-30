import { addUser, deleteUser, firstSignIn, listedUsers, openUsers } from '../lib/administration.mjs';
import { mustBeFree, newPassword, saveLogin } from '../lib/login-file.mjs';
import { StepError, UsageError, options, say, withEditor } from '../lib/session.mjs';

export const usage = 'users list | users add <username> "<full name>" <file for the new login> [--first-sign-in] | users delete "<name in the list>"';
export const summary = 'as an admin: see, add or remove the people who can sign in';

const ACTIONS = {
  async list({ page }) {
    say(`people who can sign in: ${(await listedUsers(page)).join(', ')}`);
    return 0;
  },

  /**
   * Saves the new login to a file instead of printing it. For a real person the file holds the
   * temporary password to pass on (they choose their own the first time). With --first-sign-in that
   * first sign-in is done here with a generated password, which gives a login a test can use.
   */
  async add(session, [username, name, file], { 'first-sign-in': finish }) {
    if (!username || !name || !file) throw new UsageError(usage);
    mustBeFree(file);
    const temporary = await addUser(session, { username, name });
    if (!temporary) throw new StepError(`${username} was added, but its temporary password could not be read. Use Reset Password on it in Administration.`);
    const keepTemporary = () => saveLogin(file, { username, password: temporary, temporary: true });
    if (!finish) {
      keepTemporary();
      say(`added ${username}; the temporary password is saved in ${file} (they choose their own the first time they sign in)`);
      return 0;
    }
    const password = newPassword();
    const finished = await firstSignIn(session.admin, { username, temporary, password }).then(() => true, () => false);
    if (!finished) {
      // The login exists either way, so keep the one password that is known to open it.
      keepTemporary();
      throw new StepError(`${username} was added, but its first sign-in did not finish. Its temporary password is saved in ${file}; if that is refused, use Reset Password in Administration.`);
    }
    saveLogin(file, { username, password });
    say(`added ${username} and finished its first sign-in; the login is saved in ${file}`);
    return 0;
  },

  async delete({ page }, [name]) {
    if (!name) throw new UsageError(usage);
    const deleted = await deleteUser(page, name);
    say(deleted ? `deleted; people who can sign in now: ${(await listedUsers(page)).join(', ')}` : `nobody in the list is named ${name}`);
    return deleted ? 0 : 1;
  },
};

export function run(args, env) {
  const { values, positionals } = options(args, { 'first-sign-in': { type: 'boolean' } }, usage);
  const [action, ...rest] = positionals;
  if (!ACTIONS[action]) throw new UsageError(usage);
  return withEditor(env, async (session) => {
    await openUsers(session.page, session.admin);
    return ACTIONS[action](session, rest, values);
  });
}
