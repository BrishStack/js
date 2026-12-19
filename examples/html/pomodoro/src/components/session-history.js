import { For, Show } from '@brishstack/js';
import { html, live } from '@brishstack/web/html';
import { MODES, pomodoro } from '../state/timer.js';

const modeLabel = (id) => MODES.find((m) => m.id === id)?.label ?? id;

export function SessionHistory() {
  return html`
    <section class="card" aria-label="Completed sessions">
      <div class="section-head">
        <h2>Recent sessions</h2>
        ${Show(
          live(
            { when: () => pomodoro.state.sessions.length > 0 },
            {
              children: () => html`
                <button type="button" class="btn btn-small" data-test="clear" onClick="${() => pomodoro.clearSessions()}">
                  Clear
                </button>
              `,
            },
          ),
        )}
      </div>

      ${Show(
        live(
          {
            when: () => pomodoro.state.sessions.length > 0,
            fallback: () => html`<p class="empty-note" data-test="empty">No completed sessions yet.</p>`,
          },
          {
            children: () => html`
              <ul class="history-list">
                ${For(
                  live(
                    { each: () => pomodoro.state.sessions },
                    {
                      children: (entry) => html`
                        <li class="history-item">
                          <span class="history-meta">
                            <span class="pill" data-mode="${entry.mode}">${modeLabel(entry.mode)}</span>
                            <span class="history-task">${entry.task}</span>
                          </span>
                          <span class="history-duration">${entry.minutes} min</span>
                        </li>
                      `,
                    },
                  ),
                )}
              </ul>
            `,
          },
        ),
      )}
    </section>
  `;
}
