import { expect, test } from 'vitest';
import * as js from '@brishstack/js';

test('entry module loads', () => expect(typeof js).toBe('object'));
