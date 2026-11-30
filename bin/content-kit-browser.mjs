#!/usr/bin/env node
// content-kit-browser <command>: drives a site's editor in a real browser, to set it up and to check
// that it works end to end. See tools/ and the "Browser tools" part of the README.
import { COMMANDS, usage } from '../tools/lib/commands.mjs';
import { SettingsError } from '../tools/lib/settings.mjs';
import { SignInError } from '../tools/lib/sign-in.mjs';
import { StepError, UsageError } from '../tools/lib/steps.mjs';

const [name, ...args] = process.argv.slice(2);

if (!Object.hasOwn(COMMANDS, name ?? '')) {
  process.stderr.write(`${usage()}\n`);
  process.exit(2);
}

/**
 * Errors that explain themselves are shown as they are. For anything else only the first line is
 * shown: the rest of a browser error can quote what was typed into a page. CONTENT_KIT_DEBUG=1
 * shows the whole trace, for use on a machine where that is acceptable.
 */
function describe(error) {
  if ([SettingsError, SignInError, StepError].some((kind) => error instanceof kind)) return error.message;
  if (process.env.CONTENT_KIT_DEBUG) return error.stack || String(error);
  return `${String(error.message ?? error).split('\n')[0]} (set CONTENT_KIT_DEBUG=1 for the full trace)`;
}

try {
  process.exitCode = (await COMMANDS[name].run(args, process.env)) ?? 0;
} catch (error) {
  if (error instanceof UsageError) {
    process.stderr.write(`Usage: content-kit-browser ${error.message}\n`);
    process.exitCode = 2;
  } else {
    process.stderr.write(`content-kit-browser ${name} failed: ${describe(error)}\n`);
    process.exitCode = 1;
  }
}
