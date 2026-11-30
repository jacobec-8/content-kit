import { editor } from '../lib/editor.mjs';
import { say, withEditor } from '../lib/session.mjs';

export const usage = 'sign-in';
export const summary = 'sign in and list the screens the editor opens on';

export const run = (_args, env) =>
  withEditor(env, async ({ page, login }) => {
    const screens = await editor(page).screens();
    say(`signed in as ${login.username}; the editor opened on ${screens.length} screens: ${screens.join(', ')}`);
    return screens.length ? 0 : 1;
  });
