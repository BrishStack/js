// A function: reading `localStorage` throws when the browser blocks site data.
import { mount } from './app.js';

mount(document.getElementById('app')!, { storage: () => localStorage });
