import { Show, signal } from '@brishstack/js';
import { resource } from '@brishstack/js/async';
import { asyncAction } from '@brishstack/store/define';
import { render } from '@brishstack/web';
import { html, live } from '@brishstack/web/html';
import { TextField } from './components/field.js';
import { debounced } from './lib/debounce.js';
import { createForm, strength } from './state/form.js';

const COUNTRIES = ['Bangladesh', 'Canada', 'Germany', 'India', 'Japan', 'Kenya', 'Peru'];
const STRENGTH = ['', 'weak', 'fair', 'good', 'strong'];

function App({ api, delay }) {
  // The name is checked once typing pauses and it has the right form.
  const [name, setName] = signal('');
  const typed = debounced(name, delay);
  const [check] = resource(
    () => /^[a-z0-9_]{3,20}$/i.test(typed()) && typed(),
    (wanted, { signal: abort }) => api.available(wanted, { signal: abort }),
  );
  const availability = () => {
    if (name() !== typed() || check.loading) return 'checking';
    if (check.state !== 'ready') return 'unknown';
    return check() ? 'available' : 'taken';
  };
  const form = createForm(availability);
  const [done, setDone] = signal('');
  const send = asyncAction((account) => api.register(account));
  let element;

  const submit = async (event) => {
    event.preventDefault();
    form.touchAll();
    const first = Object.keys(form.errors())[0];
    if (first) {
      element.elements.namedItem(first)?.focus();
      return;
    }
    const { confirm, ...account } = form.values;
    try {
      await send({ ...account });
      setDone(`Welcome, ${account.username}!`);
      form.reset();
      setName('');
    } catch {
      // Shown from `send.error()`.
    }
  };

  const nameState = html`
    <p class="hint" aria-live="polite">
      ${() =>
        ({ checking: 'Checking the name…', available: 'The name is free.', taken: '', unknown: '' })[availability()]}
    </p>
  `;

  return html`
    <h1>Create an account</h1>
    ${Show(live({ when: done }, { children: () => html`<p role="status">${done}</p>` }))}
    <form ref=${(el) => (element = el)} novalidate onSubmit=${submit} onInput=${(e) => {
      if (e.target.name === 'username') setName(e.target.value);
    }}>
      ${TextField({ form, name: 'username', label: 'User name', autocomplete: 'username', hint: nameState })}
      ${TextField({ form, name: 'email', label: 'Email', type: 'email', autocomplete: 'email' })}
      ${TextField({
        form,
        name: 'password',
        label: 'Password',
        type: 'password',
        autocomplete: 'new-password',
        hint: html`<meter min="0" max="4" value=${() => strength(form.values.password)}></meter>
          <span class="hint">${() => STRENGTH[strength(form.values.password)]}</span>`,
      })}
      ${TextField({ form, name: 'confirm', label: 'Repeat the password', type: 'password', autocomplete: 'new-password' })}
      <div class="field">
        <label for="country">Country</label>
        <select id="country" name="country" value=${() => form.values.country}
          aria-invalid=${() => String(Boolean(form.shown('country')))} aria-describedby="country-error"
          onChange=${(e) => form.set('country', e.currentTarget.value)} onBlur=${() => form.touch('country')}>
          <option value="">Choose…</option>
          ${COUNTRIES.map((country) => html`<option>${country}</option>`)}
        </select>
        <p class="error" id="country-error">${() => form.shown('country') ?? ''}</p>
      </div>
      <fieldset>
        <legend>Plan</legend>
        ${['free', 'pro'].map(
          (plan) => html`
            <label>
              <input type="radio" name="plan" value=${plan} checked=${() => form.values.plan === plan}
                onChange=${() => form.set('plan', plan)} />
              ${plan === 'free' ? 'Free' : 'Pro, 5 USD a month'}
            </label>
          `,
        )}
      </fieldset>
      <label>
        <input type="checkbox" name="newsletter" checked=${() => form.values.newsletter}
          onChange=${(e) => form.set('newsletter', e.currentTarget.checked)} />
        Send me the newsletter
      </label>
      <div class="field">
        <label>
          <input type="checkbox" name="terms" aria-describedby="terms-error" checked=${() => form.values.terms}
            onChange=${(e) => {
              form.set('terms', e.currentTarget.checked);
              form.touch('terms');
            }} />
          I accept the terms
        </label>
        <p class="error" id="terms-error">${() => form.shown('terms') ?? ''}</p>
      </div>
      ${Show(live({ when: () => send.error() }, { children: () => html`<p role="alert">${() => send.error()?.message}</p>` }))}
      <button disabled=${() => send.pending() || availability() === 'checking'}>
        ${() => (send.pending() ? 'Creating…' : 'Create account')}
      </button>
      <button type="button" onClick=${() => {
        form.reset();
        setName('');
      }}>Clear</button>
    </form>
  `;
}

/** Render the form into `root`. `delay` is how long typing must pause before the name is checked. */
export function mount(root, { api, delay = 300 }) {
  return render(() => App({ api, delay }), root);
}
