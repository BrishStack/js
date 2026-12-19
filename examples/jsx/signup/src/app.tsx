import { bx } from '@brishstack/css/merge';
import { For, Show } from '@brishstack/js';
import { render } from '@brishstack/web';
import { TextField } from './components/field.js';
import { type Name, reset, set, touch, touchAll, values } from './state/form.js';
import { type Availability, availability } from './state/name.js';
import { errors, shown, strength } from './state/rules.js';
import { done, register, send } from './state/send.js';

const COUNTRIES = ['Bangladesh', 'Canada', 'Germany', 'India', 'Japan', 'Kenya', 'Peru'];
const STRENGTH = ['', 'weak', 'fair', 'good', 'strong'];
const PLANS = { free: 'Free', pro: 'Pro, 5 USD a month' } as const;
const NAME_STATE: Record<Availability, string> = {
  checking: 'Checking the name…',
  available: 'The name is free.',
  taken: '',
  unknown: '',
};

function App() {
  let form: HTMLFormElement | undefined;
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    touchAll();
    const first = Object.keys(errors())[0] as Name | undefined;
    if (first) (form?.elements.namedItem(first) as HTMLElement | null)?.focus();
    else void send();
  };

  return (
    <div class="grid gap-5">
      <header class="grid gap-1 text-center">
        <h1 class="text-2xl font-bold tracking-tight text-slate-900">Create an account</h1>
        <p class="text-sm text-slate-500">Reactive validation &amp; async checks styled with @brishstack/css.</p>
      </header>

      <Show when={done()}>
        <p role="status" class="alert alert-success text-sm">
          {done()}
        </p>
      </Show>

      <form
        ref={form}
        novalidate
        onSubmit={submit}
        class="card bg-white border border-slate-200 rounded-xl shadow-sm p-6 grid gap-4"
      >
        <TextField name="username" label="User name" autocomplete="username">
          <p
            class={bx(
              'hint text-xs font-medium',
              availability() === 'available' ? 'text-emerald-600' : 'text-slate-500',
            )}
            aria-live="polite"
          >
            {NAME_STATE[availability()]}
          </p>
        </TextField>
        <TextField name="email" label="Email" type="email" autocomplete="email" />
        <TextField name="password" label="Password" type="password" autocomplete="new-password">
          <div class="flex items-center gap-2">
            <meter min={0} max={4} value={strength(values.password)} class="flex-1 h-2" />
            <span class="hint text-xs font-semibold capitalize text-slate-600 min-w-12 text-right">
              {STRENGTH[strength(values.password)]}
            </span>
          </div>
        </TextField>
        <TextField name="confirm" label="Repeat the password" type="password" autocomplete="new-password" />

        <div class="field grid gap-1.5">
          <label for="country" class="label text-sm font-medium text-slate-800">
            Country
          </label>
          <select
            id="country"
            name="country"
            class={bx('select w-full bg-white', shown('country') && 'input-error')}
            value={values.country}
            aria-invalid={shown('country') ? 'true' : 'false'}
            aria-describedby="country-error"
            onChange={(e) => set('country', e.currentTarget.value)}
            onBlur={() => touch('country')}
          >
            <option value="">Choose…</option>
            <For each={COUNTRIES}>{(country: string) => <option>{country}</option>}</For>
          </select>
          <p class="error text-xs font-medium text-red-600 min-h-4" id="country-error">
            {shown('country') ?? ''}
          </p>
        </div>

        <fieldset class="fieldset rounded-lg border border-slate-200 p-3.5 grid gap-2">
          <legend class="px-1 text-xs font-semibold uppercase tracking-wide text-slate-600">Plan</legend>
          <For each={Object.keys(PLANS) as (keyof typeof PLANS)[]}>
            {(plan: keyof typeof PLANS) => (
              <label class="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                <input
                  type="radio"
                  name="plan"
                  class="radio"
                  value={plan}
                  checked={values.plan === plan}
                  onChange={() => set('plan', plan)}
                />
                {PLANS[plan]}
              </label>
            )}
          </For>
        </fieldset>

        <div class="grid gap-2.5 pt-1">
          <label class="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              name="newsletter"
              class="checkbox"
              checked={values.newsletter}
              onChange={(e) => set('newsletter', e.currentTarget.checked)}
            />
            Send me the newsletter
          </label>
          <div class="field grid gap-1">
            <label class="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                name="terms"
                class="checkbox"
                aria-describedby="terms-error"
                checked={values.terms}
                onChange={(e) => {
                  set('terms', e.currentTarget.checked);
                  touch('terms');
                }}
              />
              I accept the terms
            </label>
            <p class="error text-xs font-medium text-red-600 min-h-4" id="terms-error">
              {shown('terms') ?? ''}
            </p>
          </div>
        </div>

        <Show when={register.error()}>
          <p role="alert" class="alert alert-danger text-sm">
            {(register.error() as Error | undefined)?.message}
          </p>
        </Show>

        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button type="button" class="btn btn-outline" onClick={reset}>
            Clear
          </button>
          <button type="submit" class="btn btn-primary" disabled={register.pending() || availability() === 'checking'}>
            {register.pending() ? 'Creating…' : 'Create account'}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Render the form into `root`. Returns a function that removes it. */
export function mount(root: Element) {
  return render(() => <App />, root);
}
