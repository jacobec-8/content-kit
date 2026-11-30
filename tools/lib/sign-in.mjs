// Signing in to a site's editor the way its owner does.
import { typing } from './steps.mjs';

/** Signing in failed for a reason the message explains. */
export class SignInError extends Error {}

const ANSWER_TIMEOUT_MS = 90000;

/**
 * Runs in the page. Once the sign-in has been answered, says how: the editor is open (it has read
 * the site from GitHub, so "Loading Site Data…" is gone), or the sign-in page is showing a reason.
 */
function answer() {
  const text = document.body.innerText;
  const onSignInPage = text.includes('Use Admin Secret');
  if (!onSignInPage && location.hash.length > 2 && !text.includes('Loading Site Data')) return { open: true };
  const refusal = onSignInPage ? document.querySelector('[role="alert"]')?.innerText.replace(/^error\s*/, '').trim() : '';
  return refusal ? { refusal } : null;
}

export async function fillSignIn(page, admin, { username, password }) {
  await page.goto(admin, { waitUntil: 'networkidle' });
  await typing('fill in the sign-in form', async () => {
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
  });
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
}

/** Signs in and waits until the editor is open. @throws {SignInError} with the editor's own reason when it refuses */
export async function signIn(page, admin, login) {
  await fillSignIn(page, admin, login);
  const answered = await page.waitForFunction(answer, null, { timeout: ANSWER_TIMEOUT_MS }).then((handle) => handle.jsonValue(), () => null);
  if (!answered) throw new SignInError(`The editor at ${admin} neither opened nor said why within ${ANSWER_TIMEOUT_MS / 1000} seconds.`);
  if (answered.refusal) throw new SignInError(`The editor did not open: ${answered.refusal}`);
  await page.waitForTimeout(800);
}
