// What every browser tool shares: saying things, and failing in a way that explains itself.
import { parseArgs } from 'node:util';

/** Wrong arguments: the message is the command's usage line. */
export class UsageError extends Error {}

/** A step failed for a reason the message explains in full; no trace is needed. */
export class StepError extends Error {}

/**
 * Runs a step that types a password or a secret. A browser error can quote what was typed, so if
 * the step fails, that error is dropped and a new one is raised that cannot contain it.
 */
export async function typing(what, step) {
  try {
    return await step();
  } catch (error) {
    throw new StepError(`Could not ${what} (${error.name ?? 'Error'}). The editor may be slow or its page may have changed; nothing typed is shown here.`);
  }
}

/** Reads a command's options. @throws {UsageError} with the usage line when one is unknown or malformed */
export function options(args, spec, usage) {
  try {
    return parseArgs({ args, options: spec, allowPositionals: true });
  } catch (error) {
    if (error.code?.startsWith('ERR_PARSE_ARGS')) throw new UsageError(usage);
    throw error;
  }
}

export function say(line) {
  process.stdout.write(`${line}\n`);
}
