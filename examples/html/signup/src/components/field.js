import { html } from '@brishstack/web/html';
import { set, touch, values } from '../state/form.js';
import { shown } from '../state/rules.js';

/** A labelled text field with its error. Its input is named `name`, its error `name-error`. */
export function TextField({ name, label, type = 'text', autocomplete, hint }) {
  return html`
    <div class="field">
      <label for=${name}>${label}</label>
      <input
        id=${name}
        name=${name}
        type=${type}
        autocomplete=${autocomplete}
        value=${() => values[name]}
        aria-invalid=${() => String(Boolean(shown(name)))}
        aria-describedby=${`${name}-error`}
        onInput=${(e) => set(name, e.currentTarget.value)}
        onBlur=${() => touch(name)}
      />
      ${hint}
      <p class="error" id=${`${name}-error`}>${() => shown(name) ?? ''}</p>
    </div>
  `;
}
