// One signed-in visit to a site's editor: open Chrome, sign in, do the work, always close.
import { open } from './browser.mjs';
import { adminUrl, readLogin, siteUrl } from './settings.mjs';
import { signIn } from './sign-in.mjs';
import { say } from './steps.mjs';

export { StepError, UsageError, options, say, typing } from './steps.mjs';

/** Opens the editor's address in a fresh browser without signing in. */
export async function withBrowser(env, work) {
  const site = siteUrl(env);
  const session = await open();
  try {
    return await work({ ...session, site, admin: adminUrl(site) });
  } finally {
    const problems = session.problems();
    if (problems.length) say(`problems on the page: ${JSON.stringify(problems)}`);
    // A browser that will not close must not hide what went wrong before it.
    await session.browser.close().catch(() => {});
  }
}

/** Signs in with the login EDITOR_LOGIN names, then runs the work. */
export async function withEditor(env, work) {
  const login = readLogin(env);
  return withBrowser(env, async (session) => {
    await signIn(session.page, session.admin, login);
    return work({ ...session, login });
  });
}
