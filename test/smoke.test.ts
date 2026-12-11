import { expect, test } from 'vitest';
import * as js from '../src/index.js';

test('entry module loads', () => expect(typeof js).toBe('object'));
