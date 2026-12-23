import { bx } from '@brishstack/css/merge';
import { For, Show, signal } from '@brishstack/js';
import { render } from '@brishstack/web';
import { TextField } from './components/field.js';
import { type Name, reset, set, touch, touchAll, values } from './state/form.js';
import { type Availability, availability } from './state/name.js';
import { errors, shown, strength } from './state/rules.js';
import { done, register, send } from './state/send.js';

const COUNTRIES = ['Bangladesh', 'Canada', 'Germany', 'India', 'Japan', 'Kenya', 'Peru'];
const STRENGTH = ['', 'weak', 'fair', 'good', 'strong'];
const STRENGTH_COLOR = [
  'text-ink-muted',
  'text-chili-600 dark:text-chili-400',
  'text-mango-600 dark:text-mango-400',
  'text-cobalt-600 dark:text-cobalt-400',
  'text-jade-600 dark:text-jade-400',
];
const PLANS = {
  free: { label: 'Free', desc: 'Personal projects and core features' },
  pro: { label: 'Pro, 5 USD a month', desc: 'Priority support and unlimited history' },
} as const;
const NAME_STATE: Record<Availability, string> = {
  checking: 'Checking the name…',
  available: 'The name is free.',
  taken: '',
  unknown: '',
};

function App() {
  let form: HTMLFormElement | undefined;
  const [dark, setDark] = signal(document.documentElement.classList.contains('dark'));

  const toggleTheme = () => {
    const next = !dark();
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
  };

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    touchAll();
    const first = Object.keys(errors())[0] as Name | undefined;
    if (first) (form?.elements.namedItem(first) as HTMLElement | null)?.focus();
    else void send();
  };

  return (
    <div class="grid gap-6">
      <header class="flex items-start justify-between gap-4">
        <div class="flex items-center gap-3.5">
          <div
            class="h-11 w-11 rounded-2xl bg-cobalt-600 text-white grid place-items-center shadow-sm shrink-0 transition-transform hover:scale-105"
            aria-hidden="true"
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <line x1="19" y1="8" x2="19" y2="14" />
              <line x1="22" y1="11" x2="16" y2="11" />
            </svg>
          </div>
          <div>
            <h1 class="text-2xl font-bold tracking-tight text-ink leading-tight">Create an account</h1>
            <p class="mt-0.5 text-sm text-ink-muted">Reactive validation &amp; async checks with @brishstack/css</p>
          </div>
        </div>

        <button
          type="button"
          class="btn btn-outline btn-sm border-line-subtle bg-surface text-ink hover:bg-surface-subtle hover:border-line gap-1.5 shrink-0 transition-colors"
          aria-label={dark() ? 'Switch to light mode' : 'Switch to dark mode'}
          onClick={toggleTheme}
        >
          {dark() ? 'Light' : 'Dark'}
        </button>
      </header>

      <Show when={done()}>
        <p role="status" class="alert alert-success text-sm font-medium rounded-xl shadow-xs">
          {done()}
        </p>
      </Show>

      <form ref={form} novalidate onSubmit={submit} class="signup-card overflow-hidden">
        <div class="p-6 sm:p-7 flex flex-col gap-5">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <TextField name="username" label="User name" autocomplete="username" placeholder="ada_lovelace">
              <p
                class={bx(
                  'hint text-xs font-medium empty:hidden',
                  availability() === 'available' ? 'text-jade-600 dark:text-jade-400' : 'text-ink-muted',
                )}
                aria-live="polite"
              >
                {NAME_STATE[availability()]}
              </p>
            </TextField>

            <TextField name="email" label="Email" type="email" autocomplete="email" placeholder="you@example.com" />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <TextField
              name="password"
              label="Password"
              type="password"
              autocomplete="new-password"
              placeholder="At least 8 characters"
            >
              <div class="flex items-center gap-2.5 pt-0.5">
                <meter
                  min={0}
                  max={4}
                  value={strength(values.password)}
                  data-strength={String(strength(values.password))}
                  class="strength-meter flex-1"
                />
                <span
                  class={bx(
                    'hint text-xs font-semibold capitalize shrink-0',
                    strength(values.password) > 0 ? 'min-w-11 text-right' : 'hidden',
                    STRENGTH_COLOR[strength(values.password)],
                  )}
                >
                  {STRENGTH[strength(values.password)]}
                </span>
              </div>
            </TextField>

            <TextField
              name="confirm"
              label="Repeat the password"
              type="password"
              autocomplete="new-password"
              placeholder="Repeat password"
            />
          </div>

          <div class="field flex flex-col gap-1.5">
            <label
              for="country"
              class="label text-xs font-semibold uppercase tracking-wide text-ink-muted leading-none"
            >
              Country
            </label>
            <select
              id="country"
              name="country"
              class={bx(
                'select w-full h-10 bg-surface-subtle border-line-subtle text-ink transition-colors',
                shown('country') && 'input-error border-chili-500',
              )}
              value={values.country}
              aria-invalid={shown('country') ? 'true' : 'false'}
              aria-describedby="country-error"
              onChange={(e) => set('country', e.currentTarget.value)}
              onBlur={() => touch('country')}
            >
              <option value="">Choose…</option>
              <For each={COUNTRIES}>{(country: string) => <option>{country}</option>}</For>
            </select>
            <p class="error text-xs font-medium text-chili-600 dark:text-chili-400 empty:hidden" id="country-error">
              {shown('country') ?? ''}
            </p>
          </div>

          <fieldset class="flex flex-col gap-2.5 border-0 p-0 m-0">
            <legend class="text-xs font-semibold uppercase tracking-wide text-ink-muted leading-none mb-2">Plan</legend>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
              <For each={Object.keys(PLANS) as (keyof typeof PLANS)[]}>
                {(plan: keyof typeof PLANS) => (
                  <label class={bx('plan-option h-full', values.plan === plan && 'plan-option-selected')}>
                    <input
                      type="radio"
                      name="plan"
                      class="radio mt-0.5 shrink-0"
                      value={plan}
                      checked={values.plan === plan}
                      onChange={() => set('plan', plan)}
                    />
                    <span class="flex flex-col gap-0.5">
                      <span class="text-sm font-semibold text-ink leading-snug">{PLANS[plan].label}</span>
                      <span class="text-xs text-ink-muted leading-relaxed">{PLANS[plan].desc}</span>
                    </span>
                  </label>
                )}
              </For>
            </div>
          </fieldset>

          <div class="flex flex-col gap-1 pt-4 border-t border-line-subtle">
            <label class="checkbox-row text-sm text-ink">
              <input
                type="checkbox"
                name="newsletter"
                class="checkbox shrink-0"
                checked={values.newsletter}
                onChange={(e) => set('newsletter', e.currentTarget.checked)}
              />
              <span>Send me the newsletter</span>
            </label>
            <div class="field flex flex-col gap-1">
              <label class="checkbox-row text-sm text-ink">
                <input
                  type="checkbox"
                  name="terms"
                  class="checkbox shrink-0"
                  aria-describedby="terms-error"
                  checked={values.terms}
                  onChange={(e) => {
                    set('terms', e.currentTarget.checked);
                    touch('terms');
                  }}
                />
                <span>I accept the terms</span>
              </label>
              <p
                class="error text-xs font-medium text-chili-600 dark:text-chili-400 px-2 empty:hidden"
                id="terms-error"
              >
                {shown('terms') ?? ''}
              </p>
            </div>
          </div>

          <Show when={register.error()}>
            <p role="alert" class="alert alert-danger text-sm rounded-xl">
              {(register.error() as Error | undefined)?.message}
            </p>
          </Show>
        </div>

        <footer class="flex items-center justify-between gap-3 px-6 sm:px-7 py-4 bg-surface-subtle border-t border-line-subtle">
          <button
            type="button"
            class="btn btn-outline border-line-subtle bg-surface text-ink hover:bg-canvas hover:border-line transition-colors"
            onClick={reset}
          >
            Clear
          </button>
          <button
            type="submit"
            class="btn btn-primary hover:bg-cobalt-700 transition-colors gap-2"
            disabled={register.pending() || availability() === 'checking'}
          >
            <Show when={register.pending()}>
              <span class="spinner" aria-hidden="true" />
            </Show>
            {register.pending() ? 'Creating…' : 'Create account'}
          </button>
        </footer>
      </form>
    </div>
  );
}

/** Render the form into `root`. Returns a function that removes it. */
export function mount(root: Element) {
  return render(() => <App />, root);
}
