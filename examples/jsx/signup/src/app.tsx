import { For, Show, signal } from '@brishstack/js';
import { resource } from '@brishstack/js/async';
import { asyncAction } from '@brishstack/store/define';
import { render } from '@brishstack/web';
import type { Account, Api } from './api.js';
import { TextField } from './components/field.js';
import { debounced } from './lib/debounce.js';
import { type Availability, createForm, type Name, strength } from './state/form.js';

const COUNTRIES = ['Bangladesh', 'Canada', 'Germany', 'India', 'Japan', 'Kenya', 'Peru'];
const STRENGTH = ['', 'weak', 'fair', 'good', 'strong'];
const PLANS = { free: 'Free', pro: 'Pro, 5 USD a month' } as const;

function App(props: { api: Api; delay: number }) {
  // The name is checked once typing pauses and it has the right form.
  const [name, setName] = signal('');
  const typed = debounced(name, props.delay);
  const [check] = resource(
    () => /^[a-z0-9_]{3,20}$/i.test(typed()) && typed(),
    (wanted, { signal: abort }) => props.api.available(wanted, { signal: abort }),
  );
  const availability = (): Availability => {
    if (name() !== typed() || check.loading) return 'checking';
    if (check.state !== 'ready') return 'unknown';
    return check() ? 'available' : 'taken';
  };
  const form = createForm(availability);
  const [done, setDone] = signal('');
  const send = asyncAction((account: Account) => props.api.register(account));
  let element: HTMLFormElement | undefined;

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    form.touchAll();
    const first = Object.keys(form.errors())[0] as Name | undefined;
    if (first) {
      (element?.elements.namedItem(first) as HTMLElement | null)?.focus();
      return;
    }
    const { confirm: _, ...account } = form.values;
    try {
      await send({ ...account });
      setDone(`Welcome, ${account.username}!`);
      form.reset();
      setName('');
    } catch {
      // Shown from `send.error()`.
    }
  };
  const clear = () => {
    form.reset();
    setName('');
  };
  const messages: Record<Availability, string> = {
    checking: 'Checking the name…',
    available: 'The name is free.',
    taken: '',
    unknown: '',
  };

  return (
    <>
      <h1>Create an account</h1>
      <Show when={done()}>
        <p role="status">{done()}</p>
      </Show>
      <form
        ref={element}
        novalidate
        onSubmit={submit}
        onInput={(e) => {
          const target = e.target as HTMLInputElement;
          if (target.name === 'username') setName(target.value);
        }}
      >
        <TextField form={form} name="username" label="User name" autocomplete="username">
          <p class="hint" aria-live="polite">
            {messages[availability()]}
          </p>
        </TextField>
        <TextField form={form} name="email" label="Email" type="email" autocomplete="email" />
        <TextField form={form} name="password" label="Password" type="password" autocomplete="new-password">
          <meter min={0} max={4} value={strength(form.values.password)} />
          <span class="hint">{STRENGTH[strength(form.values.password)]}</span>
        </TextField>
        <TextField form={form} name="confirm" label="Repeat the password" type="password" autocomplete="new-password" />
        <div class="field">
          <label for="country">Country</label>
          <select
            id="country"
            name="country"
            value={form.values.country}
            aria-invalid={form.shown('country') ? 'true' : 'false'}
            aria-describedby="country-error"
            onChange={(e) => form.set('country', e.currentTarget.value)}
            onBlur={() => form.touch('country')}
          >
            <option value="">Choose…</option>
            <For each={COUNTRIES}>{(country: string) => <option>{country}</option>}</For>
          </select>
          <p class="error" id="country-error">
            {form.shown('country') ?? ''}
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
                  checked={form.values.plan === plan}
                  onChange={() => form.set('plan', plan)}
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
            checked={form.values.newsletter}
            onChange={(e) => form.set('newsletter', e.currentTarget.checked)}
          />
          Send me the newsletter
        </label>
        <div class="field">
          <label>
            <input
              type="checkbox"
              name="terms"
              aria-describedby="terms-error"
              checked={form.values.terms}
              onChange={(e) => {
                form.set('terms', e.currentTarget.checked);
                form.touch('terms');
              }}
            />
            I accept the terms
          </label>
          <p class="error" id="terms-error">
            {form.shown('terms') ?? ''}
          </p>
        </div>
        <Show when={send.error()}>
          <p role="alert">{(send.error() as Error | undefined)?.message}</p>
        </Show>
        <button type="submit" disabled={send.pending() || availability() === 'checking'}>
          {send.pending() ? 'Creating…' : 'Create account'}
        </button>
        <button type="button" onClick={clear}>
          Clear
        </button>
      </form>
    </>
  );
}

/** Render the form into `root`. `delay` is how long typing must pause before the name is checked. */
export function mount(root: Element, options: { api: Api; delay?: number }) {
  return render(() => <App api={options.api} delay={options.delay ?? 300} />, root);
}
