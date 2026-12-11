import { expect, test } from 'vitest';
import { ENGINE_API_NAMES } from '../../src/reactive/engines/api.js';
import * as array from '../../src/reactive/engines/array.js';

const engines = { array };

test.each(Object.entries(engines))(
  'every engine module exports exactly the names in engines/api.ts (%s)',
  (_name, mod) => {
    expect(Object.keys(mod).sort()).toEqual([...ENGINE_API_NAMES].sort());
  },
);
