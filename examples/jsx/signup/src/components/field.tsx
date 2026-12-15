import type { Renderable } from '@brishstack/js';
import { type Name, set, touch, values } from '../state/form.js';
import { shown } from '../state/rules.js';

/** A labelled text field with its error. Its input is named `name`, its error `name-error`. */
export function TextField(props: {
  name: Name;
  label: string;
  type?: string;
  autocomplete?: string;
  children?: Renderable;
}) {
  const { name } = props;
  return (
    <div class="field">
      <label for={name}>{props.label}</label>
      <input
        id={name}
        name={name}
        type={props.type ?? 'text'}
        autocomplete={props.autocomplete}
        value={String(values[name])}
        aria-invalid={shown(name) ? 'true' : 'false'}
        aria-describedby={`${name}-error`}
        onInput={(e) => set(name, e.currentTarget.value)}
        onBlur={() => touch(name)}
      />
      {props.children}
      <p class="error" id={`${name}-error`}>
        {shown(name) ?? ''}
      </p>
    </div>
  );
}
