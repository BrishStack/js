import { For, Show, effect, onCleanup } from '@brishstack/js';
import { html, live } from '@brishstack/web/html';
import {
  MODES,
  completePhase,
  currentMode,
  formatTime,
  isMode,
  pomodoro,
  progress,
  resetTimer,
  running,
  secondsLeft,
  setShowSettings,
  setTaskTitle,
  showSettings,
  switchMode,
  taskTitle,
  tick,
  toggleRunning,
} from '../state/timer.js';

const RING_RADIUS = 96;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function TimerCard() {
  effect(() => {
    if (!running()) return;
    const id = setInterval(tick, 1000);
    onCleanup(() => clearInterval(id));
  });

  const activeLabel = () => MODES.find((m) => m.id === currentMode())?.label ?? 'Focus';
  const dashOffset = () => String(RING_CIRCUMFERENCE * (1 - progress()));

  return html`
    <section class="card timer-card" data-mode="${currentMode}" aria-label="Pomodoro timer">
      <div class="mode-tabs" role="group" aria-label="Timer mode">
        ${For(
          live(
            { each: () => MODES },
            {
              children: (mode) => html`
                <button
                  type="button"
                  class="mode-tab"
                  aria-pressed="${() => String(isMode(mode.id))}"
                  onClick="${() => switchMode(mode.id)}"
                >
                  ${mode.label}
                </button>
              `,
            },
          ),
        )}
      </div>

      <div class="ring-wrap">
        <svg class="ring" viewBox="0 0 216 216" aria-hidden="true">
          <circle class="ring-track" cx="108" cy="108" r="${RING_RADIUS}"></circle>
          <circle
            class="ring-progress"
            cx="108"
            cy="108"
            r="${RING_RADIUS}"
            stroke-dasharray="${RING_CIRCUMFERENCE}"
            stroke-dashoffset="${dashOffset}"
          ></circle>
        </svg>
        <div class="ring-label">
          <div class="clock" data-test="clock" role="timer" aria-live="off">${() => formatTime(secondsLeft())}</div>
          <div class="phase-label" data-test="mode">${activeLabel}</div>
        </div>
      </div>

      <form class="task-form" onSubmit="${(event) => event.preventDefault()}">
        <label for="focus-task" class="empty-note" style="display:block;margin-bottom:0.25rem;">Current task</label>
        <input
          id="focus-task"
          class="task-input"
          name="task"
          type="text"
          placeholder="What are you focusing on?"
          .value="${taskTitle}"
          onInput="${(event) => setTaskTitle(event.currentTarget.value)}"
        />
      </form>

      <div class="controls">
        <button type="button" class="btn btn-primary" data-test="toggle" onClick="${toggleRunning}">
          ${() => (running() ? 'Pause' : 'Start')}
        </button>
        <button type="button" class="btn" data-test="reset" onClick="${resetTimer}">Reset</button>
        <button type="button" class="btn" data-test="skip" onClick="${completePhase}">Complete</button>
        <button
          type="button"
          class="btn"
          aria-expanded="${() => String(showSettings())}"
          onClick="${() => setShowSettings((open) => !open)}"
        >
          Durations
        </button>
      </div>

      ${Show(
        live(
          { when: showSettings },
          {
            children: () => html`
              <div class="settings-grid" data-test="settings">
                ${For(
                  live(
                    { each: () => MODES },
                    {
                      children: (mode) => html`
                        <label class="setting-field">
                          <span>${mode.label} (min)</span>
                          <input
                            type="number"
                            min="1"
                            max="120"
                            name="${`duration-${mode.id}`}"
                            .value="${() => String(pomodoro.state.durations[mode.id])}"
                            onChange="${(event) => pomodoro.setDuration(mode.id, event.currentTarget.value)}"
                          />
                        </label>
                      `,
                    },
                  ),
                )}
              </div>
            `,
          },
        ),
      )}
    </section>
  `;
}
