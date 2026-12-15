import { For } from '@brishstack/js';
import { html, live } from '@brishstack/web/html';
import { table } from '../state/table.js';

const COLUMNS = [
  ['id', '#'],
  ['name', 'Name'],
  ['department', 'Department'],
  ['salary', 'Salary'],
  ['started', 'Started'],
];
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function PeopleTable() {
  const ariaSort = (key) => () =>
    table.sort().key === key ? (table.sort().direction === 1 ? 'ascending' : 'descending') : 'none';
  const onPage = () => table.rows().filter((person) => table.selected[person.id]).length;

  const row = (person) => html`
    <tr class=${() => (table.selected[person.id] ? 'selected' : '')}>
      <td>
        <input type="checkbox" aria-label=${`Select ${person.name}`} checked=${() => Boolean(table.selected[person.id])}
          onChange=${() => table.toggle(person.id)} />
      </td>
      <td>${person.id}</td>
      <td>${person.name}</td>
      <td>${person.department}</td>
      <td class="number">${money.format(person.salary)}</td>
      <td>${person.started}</td>
    </tr>
  `;

  return html`
    <table>
      <thead>
        <tr>
          <th>
            <input type="checkbox" aria-label="Select the page"
              checked=${() => table.rows().length > 0 && onPage() === table.rows().length}
              prop:indeterminate=${() => onPage() > 0 && onPage() < table.rows().length}
              onChange=${() => table.toggleAll()} />
          </th>
          ${COLUMNS.map(
            ([key, label]) => html`
              <th aria-sort=${ariaSort(key)}>
                <button type="button" onClick=${() => table.sortBy(key)}>${label}</button>
              </th>
            `,
          )}
        </tr>
      </thead>
      <tbody>${For(live({ each: table.rows }, { children: row }))}</tbody>
    </table>
  `;
}
