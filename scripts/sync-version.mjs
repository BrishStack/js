#!/usr/bin/env node
// The engine knows its own version, to name it when a second copy is loaded.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const { version } = JSON.parse(readFileSync(new URL('packages/signals/package.json', root), 'utf8'));
const file = new URL('packages/signals/src/version.ts', root);
writeFileSync(file, readFileSync(file, 'utf8').replace(/VERSION = '[^']*'/, `VERSION = '${version}'`));
