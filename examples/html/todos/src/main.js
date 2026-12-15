// The browser's entry point: find the page's element and give the app its storage. A function,
// because reading `localStorage` throws when the browser blocks site data.
import { mount } from './app.js';

mount(document.getElementById('app'), () => localStorage);
