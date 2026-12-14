import { VERSION } from './version.js';

/** True in source; the development build (a later milestone) strips it. */
export const DEV: boolean = true;

// Every entry point imports this module, so it runs once per installed copy.
// package.json must not set `"sideEffects": false`, or bundlers tree-shake the check away.
const KEY = Symbol.for('brishstack.signals');
const registry = globalThis as { [KEY]?: { version: string } };
const other = registry[KEY];

if (other) {
  console.warn(
    `@brishstack/signals: two copies are loaded (versions ${other.version} and ${VERSION}). ` +
      'Two copies break reactivity: signals from one are not tracked by the other. ' +
      'Install a single copy of @brishstack/signals.',
  );
} else {
  registry[KEY] = { version: VERSION };
}
