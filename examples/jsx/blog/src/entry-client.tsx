import { hydrate } from '@brishstack/web/hydrate';
import { App } from './app.js';

hydrate(() => <App />, document.getElementById('app')!);
