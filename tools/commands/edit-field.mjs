import { editor } from '../lib/editor.mjs';
import { UsageError, options, say, withEditor } from '../lib/session.mjs';

export const usage = 'edit-field "<screen>" <field path> "<new text>" [--section "<sidebar section>"]';
export const summary = 'set one text field (for example hero.title) and save';

export function run(args, env) {
  const { values, positionals } = options(args, { section: { type: 'string' } }, usage);
  const [screen, path, text] = positionals;
  if (positionals.length !== 3) throw new UsageError(usage);
  return withEditor(env, async ({ page }) => {
    const form = editor(page);
    await form.openScreen(screen, values.section);
    const box = form.at(path).getByRole('textbox');
    await form.reach(box);
    say(`was: ${await box.inputValue()}`);
    await box.fill(text);
    const result = await form.save();
    say(result.saved ? `saved in ${result.ms} ms` : `did NOT save: ${result.reason}`);
    return result.saved ? 0 : 1;
  });
}
