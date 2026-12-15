// What the table shows and the only code that changes it. Components import `table` from here.
import { batch, memo, signal } from '@brishstack/js';
import { store } from '@brishstack/store';
import { makePeople } from '../people.js';
import type { Person } from '../people.js';

export type Key = keyof Person;

export const PAGE_SIZE = 25;

function createTable(initial: Person[]) {
  const [people, setPeople] = signal(initial);
  const [query, setQueryRaw] = signal('');
  const [department, setDepartmentRaw] = signal('');
  const [sort, setSort] = signal<{ key: Key; direction: 1 | -1 }>({ key: 'id', direction: 1 });
  const [page, setPage] = signal(1);
  // One key per selected id: a row's checkbox reads only its own key.
  const [selected, setSelected] = store<Record<number, true | undefined>>({});

  const filtered = memo(() => {
    const wanted = query().trim().toLowerCase();
    return people().filter(
      (person) =>
        (!wanted || person.name.toLowerCase().includes(wanted)) &&
        (!department() || person.department === department()),
    );
  });
  const sorted = memo(() => {
    const { key, direction } = sort();
    // A copy: the same objects in a new order, so that the rows keep their elements.
    return [...filtered()].sort((a, b) => (a[key] < b[key] ? -direction : a[key] > b[key] ? direction : 0));
  });
  const pages = memo(() => Math.max(1, Math.ceil(sorted().length / PAGE_SIZE)));
  const rows = memo(() => sorted().slice((page() - 1) * PAGE_SIZE, page() * PAGE_SIZE));
  const selectedCount = memo(() => Object.keys(selected).length);

  return {
    rows,
    pages,
    page,
    sort,
    query,
    department,
    selected,
    selectedCount,
    total: () => filtered().length,
    // A new filter starts again from the first page.
    setQuery(value: string) {
      batch(() => {
        setQueryRaw(value);
        setPage(1);
      });
    },
    setDepartment(value: string) {
      batch(() => {
        setDepartmentRaw(value);
        setPage(1);
      });
    },
    sortBy(key: Key) {
      setSort((now) => ({ key, direction: now.key === key ? (-now.direction as 1 | -1) : 1 }));
    },
    goTo: (n: number) => setPage(Math.min(Math.max(1, n), pages())),
    toggle: (id: number) => setSelected(id, (on) => (on ? undefined : true)),
    /** Select every row on the page, or none of them when all are selected already. */
    toggleAll() {
      const ids = rows().map((person) => person.id);
      const all = ids.every((id) => selected[id]);
      setSelected(Object.fromEntries(ids.map((id) => [id, all ? undefined : true])));
    },
    removeSelected() {
      batch(() => {
        setPeople((list) => list.filter((person) => !selected[person.id]));
        setSelected(Object.fromEntries(Object.keys(selected).map((id) => [id, undefined])));
        setPage((n) => Math.min(n, pages()));
      });
    },
  };
}

export const table = createTable(makePeople());
