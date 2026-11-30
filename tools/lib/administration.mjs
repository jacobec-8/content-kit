// The editor's Administration pages, which only an admin login can open: the people who can sign
// in, and how the editor records its saves on GitHub. Also the setup wizard a new site starts with.
import { open } from './browser.mjs';
import { fillSignIn } from './sign-in.mjs';
import { StepError, typing } from './steps.mjs';

const OPTIONS_BUTTON = /Show Options for/;
const CONFIRM_BUTTON = /^(Delete User|Delete|OK|Confirm)$/;
const nameOnButton = (label) => label.replace(/[^\x20-\x7E]/g, '').replace('Show Options for ', '').trim();

export const COMMIT_AUTHORS = {
  // Vercel's free plan only deploys commits made by the site's owner or by a GitHub App.
  app: /The GitHub App, with the person as co-author/,
  person: /The person who made the change/,
};

/** Which commit author options are among the checked options on the page (other controls there are radios too). */
export const commitAuthorChosen = (checked) => Object.keys(COMMIT_AUTHORS).filter((choice) => checked.some((label) => COMMIT_AUTHORS[choice].test(label)));

/**
 * Where in the list the login with exactly this name is; -1 when there is none.
 * @throws {StepError} when several logins share the name, since only one of them was meant
 */
export function positionOfUser(names, name) {
  const matches = names.flatMap((listed, position) => (listed === name ? [position] : []));
  if (matches.length > 1) throw new StepError(`${matches.length} logins are named ${name}: delete the right one by hand in Administration`);
  return matches.length ? matches[0] : -1;
}

export async function openUsers(page, admin) {
  await page.goto(`${admin}#/admin/users`);
  await page.getByRole('button', { name: 'Add User' }).waitFor({ timeout: 20000 });
  // The list of people loads a moment after the page does.
  await page.getByRole('button', { name: OPTIONS_BUTTON }).first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(800);
}

/** The names in the list of people who can sign in, in the order shown. */
export async function listedUsers(page) {
  const labels = await page.getByRole('button', { name: OPTIONS_BUTTON }).evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label') || button.innerText));
  return labels.map(nameOnButton);
}

/** Adds a login and returns the temporary password the editor made for it (read from the clipboard). */
export async function addUser({ page, context, site }, { username, name }) {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: site });
  // Emptied first, so that whatever is read afterwards can only be the new password.
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: 'Add User' }).click();
  const dialog = page.getByRole('dialog').last();
  await dialog.getByLabel('Username').fill(username);
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Copy Password' }).click({ timeout: 15000 });
  await page.waitForTimeout(400);
  return page.evaluate(() => navigator.clipboard.readText());
}

/** A new login must pick its own password the first time: do that in a separate browser. */
export async function firstSignIn(admin, { username, temporary, password }) {
  const { browser, page } = await open();
  try {
    await fillSignIn(page, admin, { username, password: temporary });
    await typing('choose the new password', () => page.getByLabel('New password').fill(password));
    await page.getByRole('button', { name: 'Change Password' }).click();
    await page.waitForFunction(() => location.hash.includes('collections'), null, { timeout: 60000 });
  } finally {
    await browser.close().catch(() => {});
  }
}

/** Deletes the login with exactly this name. @returns {Promise<boolean>} false when nobody in the list has it */
export async function deleteUser(page, name) {
  const position = positionOfUser(await listedUsers(page), name);
  if (position === -1) return false;
  await page.getByRole('button', { name: OPTIONS_BUTTON }).nth(position).click();
  await page.getByRole('menuitem', { name: 'Delete User' }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: CONFIRM_BUTTON }).last().click();
  await page.waitForTimeout(2500);
  return true;
}

const checkedOptions = (page) =>
  page.getByRole('radio').evaluateAll((radios) =>
    radios
      .filter((radio) => (radio.getAttribute('aria-checked') ?? String(radio.checked)) === 'true')
      .map((radio) => (radio.getAttribute('aria-label') || radio.closest('label')?.innerText || radio.parentElement?.innerText || '').trim().slice(0, 60)),
  );

/** Sets who GitHub records as the author of the editor's saves. @returns {Promise<string[]>} what is now chosen: 'app' or 'person' */
export async function setCommitAuthor(page, admin, choice) {
  await page.goto(`${admin}#/admin/github`);
  await page.getByText('Commit Author').first().waitFor({ timeout: 20000 });
  await page.getByText(COMMIT_AUTHORS[choice]).first().click();
  await page.waitForTimeout(2500);
  const saveButton = page.getByRole('button', { name: /^Save/ });
  if (await saveButton.count()) {
    await saveButton.first().click();
    await page.waitForTimeout(2000);
  }
  return commitAuthorChosen(await checkedOptions(page));
}

/**
 * Setup wizard: unlocks it with the login service's admin secret and fills in the first admin,
 * stopping before "Create Admin" is pressed. Nothing exists on the login service yet when this returns.
 * @throws {StepError} when the wizard does not show its first step (the site may already have an admin)
 */
export async function fillFirstAdmin(page, admin, secret, { username, password }) {
  await page.goto(admin, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Use Admin Secret' }).click();
  await typing('enter the admin secret', () => page.locator('input[type=password]').first().fill(secret));
  await page.getByRole('button', { name: 'Continue' }).click();
  const atFirstStep = await page.getByText('Step 1 of 2').waitFor({ timeout: 15000 }).then(() => true, () => false);
  if (!atFirstStep) throw new StepError(`The setup at ${admin} did not show its first step. Either the admin secret was refused, or this site already has an admin. Nothing was created.`);
  await typing('fill in the new admin', async () => {
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('New password').fill(password);
  });
}

/** Presses "Create Admin". @returns {Promise<boolean>} whether the wizard moved on to its GitHub step */
export async function submitFirstAdmin(page) {
  await page.getByRole('button', { name: 'Create Admin' }).click();
  return page.getByRole('button', { name: 'Connect to GitHub' }).waitFor({ timeout: 20000 }).then(() => true, () => false);
}
