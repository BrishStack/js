import { For } from '@brishstack/js';
import type { Person } from '../people.js';
import type { Key, Table } from '../state/table.js';

const COLUMNS: [Key, string][] = [
  ['id', '#'],
  ['name', 'Name'],
  ['department', 'Department'],
  ['salary', 'Salary'],
  ['started', 'Started'],
];
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function PeopleTable(props: { table: Table }) {
  const { table } = props;
  const ariaSort = (key: Key) =>
    table.sort().key === key ? (table.sort().direction === 1 ? 'ascending' : 'descending') : 'none';
  const onPage = () => table.rows().filter((person) => table.selected[person.id]).length;

  return (
    <table>
      <thead>
        <tr>
          <th>
            <input
              type="checkbox"
              aria-label="Select the page"
              checked={table.rows().length > 0 && onPage() === table.rows().length}
              prop:indeterminate={onPage() > 0 && onPage() < table.rows().length}
              onChange={() => table.toggleAll()}
            />
          </th>
          <For each={COLUMNS}>
            {([key, label]: [Key, string]) => (
              <th aria-sort={ariaSort(key)}>
                <button type="button" onClick={() => table.sortBy(key)}>
                  {label}
                </button>
              </th>
            )}
          </For>
        </tr>
      </thead>
      <tbody>
        <For each={table.rows()}>
          {(person: Person) => (
            <tr class={table.selected[person.id] ? 'selected' : ''}>
              <td>
                <input
                  type="checkbox"
                  aria-label={`Select ${person.name}`}
                  checked={Boolean(table.selected[person.id])}
                  onChange={() => table.toggle(person.id)}
                />
              </td>
              <td>{person.id}</td>
              <td>{person.name}</td>
              <td>{person.department}</td>
              <td class="number">{money.format(person.salary)}</td>
              <td>{person.started}</td>
            </tr>
          )}
        </For>
      </tbody>
    </table>
  );
}
