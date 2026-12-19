import { bx } from '@brishstack/css/merge';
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
    <div class="field grid gap-1.5">
      <label for={name} class="label text-sm font-medium text-slate-800">
        {props.label}
      </label>
      <input
        id={name}
        name={name}
        type={props.type ?? 'text'}
        autocomplete={props.autocomplete}
        class={bx('input w-full bg-white', shown(name) && 'input-error')}
        value={String(values[name])}
        aria-invalid={shown(name) ? 'true' : 'false'}
        aria-describedby={`${name}-error`}
        onInput={(e) => set(name, e.currentTarget.value)}
        onBlur={() => touch(name)}
      />
      {props.children}
      <p class="error text-xs font-medium text-red-600 min-h-4" id={`${name}-error`}>
        {shown(name) ?? ''}
      </p>
    </div>
  );
}
