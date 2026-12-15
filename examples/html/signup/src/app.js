import { Show } from '@brishstack/js';
import { render } from '@brishstack/web';
import { html, live } from '@brishstack/web/html';
import { TextField } from './components/field.js';
import { reset, set, touch, touchAll, values } from './state/form.js';
import { availability } from './state/name.js';
import { errors, shown, strength } from './state/rules.js';
import { done, register, send } from './state/send.js';

const COUNTRIES = ['Bangladesh', 'Canada', 'Germany', 'India', 'Japan', 'Kenya', 'Peru'];
const STRENGTH = ['', 'weak', 'fair', 'good', 'strong'];
const NAME_STATE = { checking: 'Checking the name…', available: 'The name is free.', taken: '', unknown: '' };

function App() {
  let form;
  const submit = (event) => {
    event.preventDefault();
    touchAll();
    const first = Object.keys(errors())[0];
    if (first) form.elements.namedItem(first)?.focus();
    else send();
  };

  return html`
    <h1>Create an account</h1>
    ${Show(live({ when: done }, { children: () => html`<p role="status">${done}</p>` }))}
    <form ref=${(el) => (form = el)} novalidate onSubmit=${submit}>
      ${TextField({
        name: 'username',
        label: 'User name',
        autocomplete: 'username',
        hint: html`<p class="hint" aria-live="polite">${() => NAME_STATE[availability()]}</p>`,
      })}
      ${TextField({ name: 'email', label: 'Email', type: 'email', autocomplete: 'email' })}
      ${TextField({
        name: 'password',
        label: 'Password',
        type: 'password',
        autocomplete: 'new-password',
        hint: html`<meter min="0" max="4" value=${() => strength(values.password)}></meter>
          <span class="hint">${() => STRENGTH[strength(values.password)]}</span>`,
      })}
      ${TextField({ name: 'confirm', label: 'Repeat the password', type: 'password', autocomplete: 'new-password' })}
      <div class="field">
        <label for="country">Country</label>
        <select id="country" name="country" value=${() => values.country}
          aria-invalid=${() => String(Boolean(shown('country')))} aria-describedby="country-error"
          onChange=${(e) => set('country', e.currentTarget.value)} onBlur=${() => touch('country')}>
          <option value="">Choose…</option>
          ${COUNTRIES.map((country) => html`<option>${country}</option>`)}
        </select>
        <p class="error" id="country-error">${() => shown('country') ?? ''}</p>
      </div>
      <fieldset>
        <legend>Plan</legend>
        ${['free', 'pro'].map(
          (plan) => html`
            <label>
              <input type="radio" name="plan" value=${plan} checked=${() => values.plan === plan}
                onChange=${() => set('plan', plan)} />
              ${plan === 'free' ? 'Free' : 'Pro, 5 USD a month'}
            </label>
          `,
        )}
      </fieldset>
      <label>
        <input type="checkbox" name="newsletter" checked=${() => values.newsletter}
          onChange=${(e) => set('newsletter', e.currentTarget.checked)} />
        Send me the newsletter
      </label>
      <div class="field">
        <label>
          <input type="checkbox" name="terms" aria-describedby="terms-error" checked=${() => values.terms}
            onChange=${(e) => {
              set('terms', e.currentTarget.checked);
              touch('terms');
            }} />
          I accept the terms
        </label>
        <p class="error" id="terms-error">${() => shown('terms') ?? ''}</p>
      </div>
      ${Show(live({ when: () => register.error() }, { children: () => html`<p role="alert">${() => register.error()?.message}</p>` }))}
      <button disabled=${() => register.pending() || availability() === 'checking'}>
        ${() => (register.pending() ? 'Creating…' : 'Create account')}
      </button>
      <button type="button" onClick=${reset}>Clear</button>
    </form>
  `;
}

/** Render the form into `root`. Returns a function that removes it. */
export function mount(root) {
  return render(App, root);
}
