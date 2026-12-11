import { expect, test } from 'vitest';
import { ENGINE_API_NAMES, type EngineApi } from '../../src/reactive/engines/api.js';
import * as array from '../../src/reactive/engines/array.js';
import * as linked from '../../src/reactive/engines/linked.js';

// Type-level check: each engine module implements every EngineApi signature.
const engines = { array, linked } satisfies Record<string, EngineApi>;

test.each(Object.entries(engines))(
  'every engine module exports exactly the names in engines/api.ts (%s)',
  (_name, mod) => {
    expect(Object.keys(mod).sort()).toEqual([...ENGINE_API_NAMES].sort());
  },
);
