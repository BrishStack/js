import { For } from '@brishstack/js';
import { render } from '@brishstack/web';
import { PeopleTable } from './components/table.js';
import { DEPARTMENTS, makePeople, type Person } from './people.js';
import { createTable } from './state/table.js';

function App(props: { people: Person[] }) {
  const table = createTable(props.people);
  return (
    <>
      <h1>People</h1>
      <div class="toolbar">
        <input
          type="search"
          aria-label="Filter by name"
          placeholder="Filter by name"
          value={table.query()}
          onInput={(e) => table.setQuery(e.currentTarget.value)}
        />
        <select
          aria-label="Department"
          value={table.department()}
          onChange={(e) => table.setDepartment(e.currentTarget.value)}
        >
          <option value="">All departments</option>
          <For each={DEPARTMENTS}>{(name: string) => <option>{name}</option>}</For>
        </select>
        <span role="status">{table.total()} people</span>
        <button type="button" disabled={table.selectedCount() === 0} onClick={() => table.removeSelected()}>
          Remove {table.selectedCount()} selected
        </button>
      </div>
      <PeopleTable table={table} />
      <nav class="pager">
        <button type="button" disabled={table.page() === 1} onClick={() => table.goTo(table.page() - 1)}>
          Previous
        </button>
        <span>
          Page {table.page()} of {table.pages()}
        </span>
        <button type="button" disabled={table.page() === table.pages()} onClick={() => table.goTo(table.page() + 1)}>
          Next
        </button>
      </nav>
    </>
  );
}

/** Render the table into `root`, with `people` (a thousand made-up ones by default). */
export function mount(root: Element, options: { people?: Person[] } = {}) {
  return render(() => <App people={options.people ?? makePeople()} />, root);
}
