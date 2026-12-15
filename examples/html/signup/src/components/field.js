import { html } from '@brishstack/web/html';

/** A labelled text field with its error. Its input is named `name`, its error `name-error`. */
export function TextField({ form, name, label, type = 'text', autocomplete, hint }) {
  return html`
    <div class="field">
      <label for=${name}>${label}</label>
      <input
        id=${name}
        name=${name}
        type=${type}
        autocomplete=${autocomplete}
        value=${() => form.values[name]}
        aria-invalid=${() => String(Boolean(form.shown(name)))}
        aria-describedby=${`${name}-error`}
        onInput=${(e) => form.set(name, e.currentTarget.value)}
        onBlur=${() => form.touch(name)}
      />
      ${hint}
      <p class="error" id=${`${name}-error`}>${() => form.shown(name) ?? ''}</p>
    </div>
  `;
}
