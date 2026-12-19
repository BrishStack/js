import { render } from '@brishstack/web';
import { html } from '@brishstack/web/html';
import { SessionHistory } from './components/session-history.js';
import { TimerCard } from './components/timer-card.js';
import { pomodoro } from './state/timer.js';

function App() {
  return html`
    <header class="app-header">
      <h1>Pomodoro</h1>
      <span class="streak" data-test="summary">
        ${() => `${pomodoro.focusCount()} focus · ${pomodoro.focusMinutes()} min`}
      </span>
    </header>
    ${TimerCard()} ${SessionHistory()}
  `;
}

/** Render the app into `root`. Returns a function that removes it. */
export function mount(root) {
  return render(App, root);
}
