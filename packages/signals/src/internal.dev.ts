// `@brishstack/signals/internal` under the `development` export condition: the same, with warnings
// for common mistakes turned on. An import map serves either file; nothing else is needed.
export * from './internal.js';
export { DEV } from './env.dev.js';
