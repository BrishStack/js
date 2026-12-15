import type { Renderable } from '@brishstack/js';
import type { Form, Name } from '../state/form.js';

/** A labelled text field with its error. Its input is named `name`, its error `name-error`. */
export function TextField(props: {
  form: Form;
  name: Name;
  label: string;
  type?: string;
  autocomplete?: string;
  children?: Renderable;
}) {
  const { form, name } = props;
  return (
    <div class="field">
      <label for={name}>{props.label}</label>
      <input
        id={name}
        name={name}
        type={props.type ?? 'text'}
        autocomplete={props.autocomplete}
        value={String(form.values[name])}
        aria-invalid={form.shown(name) ? 'true' : 'false'}
        aria-describedby={`${name}-error`}
        onInput={(e) => form.set(name, e.currentTarget.value)}
        onBlur={() => form.touch(name)}
      />
      {props.children}
      <p class="error" id={`${name}-error`}>
        {form.shown(name) ?? ''}
      </p>
    </div>
  );
}
