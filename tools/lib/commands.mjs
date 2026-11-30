// The browser tools, by name. Each one is { usage, summary, run(args, env) } and resolves to an exit code.
import * as commitAuthor from '../commands/commit-author.mjs';
import * as compare from '../commands/compare.mjs';
import * as createAdmin from '../commands/create-admin.mjs';
import * as editField from '../commands/edit-field.mjs';
import * as signIn from '../commands/sign-in.mjs';
import * as users from '../commands/users.mjs';
import * as waitForText from '../commands/wait-for-text.mjs';

export const COMMANDS = {
  'sign-in': signIn,
  'edit-field': editField,
  'wait-for-text': waitForText,
  compare,
  users,
  'commit-author': commitAuthor,
  'create-admin': createAdmin,
};

export const usage = () =>
  ['Usage: content-kit-browser <command>', '', ...Object.values(COMMANDS).flatMap((command) => [`  ${command.usage}`, `      ${command.summary}`]), '',
    'Settings (environment): EDITOR_SITE  the address of the site, e.g. https://www.example.com',
    '                        EDITOR_LOGIN a JSON file holding { "username", "password" }',
    '                        ADMIN_SECRET_FILE a JSON file holding { "ADMIN_SECRET" } (create-admin only)'].join('\n');
