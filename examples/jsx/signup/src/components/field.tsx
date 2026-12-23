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
  placeholder?: string;
  children?: Renderable;
}) {
  const { name } = props;
  return (
    <div class="field flex flex-col gap-1.5">
      <label for={name} class="label text-xs font-semibold uppercase tracking-wide text-ink-muted leading-none">
        {props.label}
      </label>
      <input
        id={name}
        name={name}
        type={props.type ?? 'text'}
        autocomplete={props.autocomplete}
        placeholder={props.placeholder}
        class={bx(
          'input w-full h-10 bg-surface-subtle border-line-subtle text-ink transition-colors',
          shown(name) && 'input-error border-chili-500',
        )}
        value={String(values[name])}
        aria-invalid={shown(name) ? 'true' : 'false'}
        aria-describedby={`${name}-error`}
        onInput={(e) => set(name, e.currentTarget.value)}
        onBlur={() => touch(name)}
      />
      {props.children}
      <p class="error text-xs font-medium text-chili-600 dark:text-chili-400 empty:hidden" id={`${name}-error`}>
        {shown(name) ?? ''}
      </p>
    </div>
  );
}
