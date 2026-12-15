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
    <>
      <h1>Create an account</h1>
      <Show when={done()}>
        <p role="status">{done()}</p>
      </Show>
      <form ref={form} novalidate onSubmit={submit}>
        <TextField name="username" label="User name" autocomplete="username">
          <p class="hint" aria-live="polite">
            {NAME_STATE[availability()]}
          </p>
        </TextField>
        <TextField name="email" label="Email" type="email" autocomplete="email" />
        <TextField name="password" label="Password" type="password" autocomplete="new-password">
          <meter min={0} max={4} value={strength(values.password)} />
          <span class="hint">{STRENGTH[strength(values.password)]}</span>
        </TextField>
        <TextField name="confirm" label="Repeat the password" type="password" autocomplete="new-password" />
        <div class="field">
          <label for="country">Country</label>
          <select
            id="country"
            name="country"
            value={values.country}
            aria-invalid={shown('country') ? 'true' : 'false'}
            aria-describedby="country-error"
            onChange={(e) => set('country', e.currentTarget.value)}
            onBlur={() => touch('country')}
          >
            <option value="">Choose…</option>
            <For each={COUNTRIES}>{(country: string) => <option>{country}</option>}</For>
          </select>
          <p class="error" id="country-error">
            {shown('country') ?? ''}
          </p>
        </div>
        <fieldset>
          <legend>Plan</legend>
          <For each={Object.keys(PLANS) as (keyof typeof PLANS)[]}>
            {(plan: keyof typeof PLANS) => (
              <label>
                <input
                  type="radio"
                  name="plan"
                  value={plan}
                  checked={values.plan === plan}
                  onChange={() => set('plan', plan)}
                />
                {PLANS[plan]}
              </label>
            )}
          </For>
        </fieldset>
        <label>
          <input
            type="checkbox"
            name="newsletter"
            checked={values.newsletter}
            onChange={(e) => set('newsletter', e.currentTarget.checked)}
          />
          Send me the newsletter
        </label>
        <div class="field">
          <label>
            <input
              type="checkbox"
              name="terms"
              aria-describedby="terms-error"
              checked={values.terms}
              onChange={(e) => {
                set('terms', e.currentTarget.checked);
                touch('terms');
              }}
            />
            I accept the terms
          </label>
          <p class="error" id="terms-error">
            {shown('terms') ?? ''}
          </p>
        </div>
        <Show when={register.error()}>
          <p role="alert">{(register.error() as Error | undefined)?.message}</p>
        </Show>
        <button type="submit" disabled={register.pending() || availability() === 'checking'}>
          {register.pending() ? 'Creating…' : 'Create account'}
        </button>
        <button type="button" onClick={reset}>
          Clear
        </button>
      </form>
    </>
  );
}

/** Render the form into `root`. Returns a function that removes it. */
export function mount(root: Element) {
  return render(() => <App />, root);
}
