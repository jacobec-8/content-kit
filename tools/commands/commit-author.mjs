import { COMMIT_AUTHORS, setCommitAuthor } from '../lib/administration.mjs';
import { UsageError, say, withEditor } from '../lib/session.mjs';

export const usage = 'commit-author app|person';
export const summary = "as an admin: set who GitHub records as the author of the editor's saves (Vercel's free plan needs \"app\")";

export function run([choice], env) {
  if (!COMMIT_AUTHORS[choice]) throw new UsageError(usage);
  return withEditor(env, async ({ page, admin }) => {
    const chosen = await setCommitAuthor(page, admin, choice);
    say(`commit author is now: ${chosen.join(', ') || 'unknown'}`);
    return chosen.length === 1 && chosen[0] === choice ? 0 : 1;
  });
}
