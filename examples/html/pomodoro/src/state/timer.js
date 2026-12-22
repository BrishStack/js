// The app's state and the only code that changes it. Components import what they need from here.
import { batch, createSelector, signal } from '@brishstack/js';
import { defineStore } from '@brishstack/store/define';
import { persisted } from '@brishstack/store/persist';
import { storage } from '../lib/storage.js';

export const MODES = [
  { id: 'focus', label: 'Focus' },
  { id: 'short', label: 'Short break' },
  { id: 'long', label: 'Long break' },
];

const DEFAULT_DURATIONS = {
  focus: 25,
  short: 5,
  long: 15,
};

const isSession = (item) =>
  typeof item?.id === 'number' &&
  (item.mode === 'focus' || item.mode === 'short' || item.mode === 'long') &&
  typeof item.minutes === 'number' &&
  typeof item.task === 'string' &&
  typeof item.completedAt === 'number';

const isDurations = (d) =>
  d &&
  typeof d.focus === 'number' &&
  d.focus >= 1 &&
  typeof d.short === 'number' &&
  d.short >= 1 &&
  typeof d.long === 'number' &&
  d.long >= 1;

const isSaved = (data) =>
  isDurations(data?.durations) && Array.isArray(data?.sessions) && data.sessions.every(isSession);

export const pomodoro = defineStore(
  {
    durations: { ...DEFAULT_DURATIONS },
    sessions: [],
  },
  (set, state) => ({
    setDuration(mode, minutes) {
      const clamped = Math.max(1, Math.min(120, Math.round(Number(minutes) || DEFAULT_DURATIONS[mode])));
      set('durations', mode, clamped);
      if (!running() && currentMode() === mode) {
        setSecondsLeft(clamped * 60);
      }
    },
    logSession(mode, task) {
      const id = Math.max(0, ...state.sessions.map((s) => s.id)) + 1;
      const entry = {
        id,
        mode,
        minutes: state.durations[mode],
        task: task.trim() || (mode === 'focus' ? 'Deep work' : 'Break'),
        completedAt: Date.now(),
      };
      set('sessions', (list) => [entry, ...list].slice(0, 20));
    },
    clearSessions() {
      set('sessions', []);
    },
  }),
  {
    derived: (state) => ({
      focusCount: () => state.sessions.filter((s) => s.mode === 'focus').length,
      focusMinutes: () => state.sessions.filter((s) => s.mode === 'focus').reduce((sum, s) => sum + s.minutes, 0),
    }),
    middleware: [persisted({ key: 'pomodoro', storage, validate: isSaved })],
  },
);

export const [currentMode, setCurrentMode] = signal('focus');
export const isMode = createSelector(currentMode);
export const [secondsLeft, setSecondsLeft] = signal(pomodoro.state.durations.focus * 60);
export const [running, setRunning] = signal(false);
export const [taskTitle, setTaskTitle] = signal('');
export const [showSettings, setShowSettings] = signal(false);

export const totalSeconds = () => pomodoro.state.durations[currentMode()] * 60;
export const progress = () => {
  const total = totalSeconds();
  return total === 0 ? 0 : Math.min(1, Math.max(0, (total - secondsLeft()) / total));
};

export function formatTime(total) {
  const safe = Math.max(0, Math.floor(total));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function switchMode(mode) {
  batch(() => {
    setRunning(false);
    setCurrentMode(mode);
    setSecondsLeft(pomodoro.state.durations[mode] * 60);
  });
}

export function toggleRunning() {
  if (secondsLeft() <= 0) {
    setSecondsLeft(totalSeconds());
  }
  setRunning((value) => !value);
}

export function resetTimer() {
  batch(() => {
    setRunning(false);
    setSecondsLeft(totalSeconds());
  });
}

export function completePhase() {
  const doneMode = currentMode();
  pomodoro.logSession(doneMode, taskTitle());
  const nextMode = doneMode === 'focus' ? (pomodoro.focusCount() % 4 === 0 ? 'long' : 'short') : 'focus';
  switchMode(nextMode);
}

export function tick() {
  const left = secondsLeft();
  if (left <= 1) {
    completePhase();
    return;
  }
  setSecondsLeft(left - 1);
}
