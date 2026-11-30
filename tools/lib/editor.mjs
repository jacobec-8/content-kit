// Driving the editor's form as a site owner would: open a screen, find a field, save.

const onList = () => /collections\/[^/]+$/.test(location.hash);

export function editor(page) {
  /** The form control for a field, by its path in the content file, e.g. "hero.title" or "flavors.0.name". */
  const at = (path) => page.locator(`[data-key-path="${path}"]`);

  /** The form draws fields as they scroll into view, so wheel down until the wanted one exists. */
  async function reach(locator) {
    await page.mouse.move(640, 500);
    for (let turn = 0; turn < 80 && !(await locator.count()); turn += 1) {
      await page.mouse.wheel(0, 500);
      await page.waitForTimeout(100);
    }
    await locator.first().scrollIntoViewIfNeeded();
  }

  /** The names of the screens listed in the sidebar section that is open. */
  const screens = async () => (await page.getByRole('gridcell').allInnerTexts()).map((name) => name.trim()).filter(Boolean);

  /** @param {string} name the screen's name @param {string} [section] the sidebar section it is under */
  async function openScreen(name, section) {
    await page.waitForFunction(onList, null, { timeout: 30000 });
    if (section) {
      await page.getByText(section, { exact: true }).first().click();
      await page.waitForTimeout(600);
    }
    await page.getByRole('gridcell', { name, exact: true }).click();
    await page.waitForFunction(() => location.hash.includes('/entries/'), null, { timeout: 20000 });
    await page.waitForTimeout(1500);
  }

  /** Saves, waits until the editor is back on its list of screens, and says how long that took. */
  async function save() {
    const button = page.getByRole('button', { name: 'Save', exact: true });
    if (!(await button.isEnabled())) return { saved: false, reason: 'Save is disabled: nothing was changed' };
    const started = Date.now();
    await button.click();
    const saved = await page.waitForFunction(onList, null, { timeout: 60000 }).then(() => true, () => false);
    if (saved) return { saved, ms: Date.now() - started };
    const alerts = await page.locator('[role=alert], [role=alertdialog]').allInnerTexts();
    return { saved, reason: alerts.join(' | ').slice(0, 300) || 'the editor stayed on the form' };
  }

  return { at, reach, screens, openScreen, save };
}
