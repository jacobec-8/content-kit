import { fillFirstAdmin, submitFirstAdmin } from '../lib/administration.mjs';
import { mustBeFree, newPassword, saveLogin } from '../lib/login-file.mjs';
import { adminSecret, loginFile } from '../lib/settings.mjs';
import { UsageError, say, withBrowser } from '../lib/session.mjs';

export const usage = 'create-admin <username>';
export const summary = "a new site's first step: with the login service's admin secret, create its first admin and save that login to the EDITOR_LOGIN file";

export function run([username], env) {
  if (!username) throw new UsageError(usage);
  const file = loginFile(env);
  const secret = adminSecret(env);
  mustBeFree(file);
  return withBrowser(env, async ({ page, admin }) => {
    const login = { username, password: newPassword() };
    // If this fails, nothing has been created and nothing has been saved: just run it again.
    await fillFirstAdmin(page, admin, secret, login);
    // Saved before the button is pressed: a password that only the editor knows could never be recovered.
    saveLogin(file, login);
    const atGitHubStep = await submitFirstAdmin(page).catch(() => false);
    say(atGitHubStep
      ? `admin ${username} created; the login is saved in ${file}. Next, in your own browser: open ${admin}, choose "Use Admin Secret" and then "Connect to GitHub".`
      : `"Create Admin" was pressed, but the setup did not go on to its GitHub step, so it is not known whether ${username} exists. Try the login saved in ${file} at ${admin}: if it is refused, delete that file and run this again.`);
    return atGitHubStep ? 0 : 1;
  });
}
