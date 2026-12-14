// The browser's entry point: find the page's element and give the app its storage.
import { mount } from './app.js';

mount(document.getElementById('app'), localStorage);
