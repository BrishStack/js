// Loaded as a module inside an iframe whose policy is
// `script-src 'self' <origin>; require-trusted-types-for 'script'; trusted-types bs` (see html.test.ts).
// It hands the library of the iframe's own realm to the test, so templates parse under that policy.
import { html, live, svg } from '../../src/html/index.js';
import { For, Show } from '@brishstack/js';
import { render } from '../../src/index.js';
import { signal } from '@brishstack/signals';

const violations: string[] = [];
document.addEventListener('securitypolicyviolation', (e) => violations.push(`${e.violatedDirective} ${e.blockedURI}`));

Object.assign(window, { bs: { html, svg, live, For, Show, render, signal }, violations });
