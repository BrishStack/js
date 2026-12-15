import { render } from '@brishstack/web';
import { html } from '@brishstack/web/html';
import { PeopleTable } from './components/table.js';
import { DEPARTMENTS, makePeople } from './people.js';
import { createTable } from './state/table.js';

function App({ people }) {
  const table = createTable(people);
  return html`
    <h1>People</h1>
    <div class="toolbar">
      <input type="search" aria-label="Filter by name" placeholder="Filter by name" value=${table.query}
        onInput=${(e) => table.setQuery(e.currentTarget.value)} />
      <select aria-label="Department" value=${table.department} onChange=${(e) => table.setDepartment(e.currentTarget.value)}>
        <option value="">All departments</option>
        ${DEPARTMENTS.map((name) => html`<option>${name}</option>`)}
      </select>
      <span role="status">${() => `${table.total()} people`}</span>
      <button type="button" disabled=${() => table.selectedCount() === 0} onClick=${() => table.removeSelected()}>
        ${() => `Remove ${table.selectedCount()} selected`}
      </button>
    </div>
    ${PeopleTable({ table })}
    <nav class="pager">
      <button type="button" disabled=${() => table.page() === 1} onClick=${() => table.goTo(table.page() - 1)}>Previous</button>
      <span>${() => `Page ${table.page()} of ${table.pages()}`}</span>
      <button type="button" disabled=${() => table.page() === table.pages()} onClick=${() => table.goTo(table.page() + 1)}>Next</button>
    </nav>
  `;
}

/** Render the table into `root`, with `people` (a thousand made-up ones by default). */
export function mount(root, { people = makePeople() } = {}) {
  return render(() => App({ people }), root);
}
