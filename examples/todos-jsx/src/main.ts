// The browser's entry point. A function, because reading `localStorage` throws when site data is blocked.
import { mount } from './app.js';

mount(document.getElementById('app')!, () => localStorage);
