import { afterEach, beforeEach, expect, test, vi } from 'vitest';

let dispose;
let root;

beforeEach(() => {
  // The state lives in modules: each test loads them anew.
  vi.resetModules();
});

async function start() {
  const { mount } = await import('../src/app.tsx');
  root = document.body.appendChild(document.createElement('div'));
  dispose = mount(root);
}

afterEach(() => {
  dispose();
  root.remove();
});

const rows = () => [...root.querySelectorAll('tbody tr')];
const column = (index) => rows().map((tr) => tr.children[index].textContent);
const button = (label) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === label);
const status = () => root.querySelector('[role=status]').textContent;
const pageInfo = () => root.querySelector('.pager span').textContent;

function input(selector, value, type = 'input') {
  const element = root.querySelector(selector);
  element.value = value;
  element.dispatchEvent(new Event(type, { bubbles: true }));
}

test('shows the first page of a thousand people', async () => {
  await start();
  expect(rows()).toHaveLength(25);
  expect(column(1).slice(0, 3)).toEqual(['1', '2', '3']);
  expect([status(), pageInfo()]).toEqual(['1000 people', 'Page 1 of 40']);
  expect(button('Previous').disabled).toBe(true);
});

test('sorts by a column and back, moving rows instead of making them again', async () => {
  await start();
  button('Salary').click();
  const salaries = column(4).map((text) => Number(text.replace(/\D/g, '')));
  expect(salaries).toEqual([...salaries].sort((a, b) => a - b));
  expect(root.querySelector('th:nth-child(5)').getAttribute('aria-sort')).toBe('ascending');
  // A few people, all on one page: each row's element must survive a change of order.
  input('input[type=search]', 'grace hopper');
  button('#').click();
  const before = new Map(rows().map((tr) => [tr.children[1].textContent, tr]));
  button('#').click();
  expect(root.querySelector('th:nth-child(2)').getAttribute('aria-sort')).toBe('descending');
  const ids = column(1).map(Number);
  expect(ids).toEqual([...ids].sort((a, b) => b - a));
  expect(rows().every((tr) => before.get(tr.children[1].textContent) === tr)).toBe(true);
});

test('filters by name and department, starting again from the first page', async () => {
  await start();
  button('Next').click();
  expect(pageInfo()).toBe('Page 2 of 40');
  input('input[type=search]', 'ada');
  expect(pageInfo()).toMatch(/^Page 1 of /);
  expect(column(2).every((name) => name.toLowerCase().includes('ada'))).toBe(true);
  input('select', 'Sales', 'change');
  expect(column(3).every((department) => department === 'Sales')).toBe(true);
  expect(status()).toBe(`${Number.parseInt(status(), 10)} people`);
  input('input[type=search]', 'nobody at all');
  expect([rows().length, pageInfo()]).toEqual([0, 'Page 1 of 1']);
});

test('selects rows, a whole page, and removes them', async () => {
  await start();
  const boxes = () => rows().map((tr) => tr.querySelector('input'));
  boxes()[0].click();
  boxes()[1].click();
  const pageBox = root.querySelector('thead input');
  expect([pageBox.checked, pageBox.indeterminate]).toEqual([false, true]);
  expect(button('Remove 2 selected').disabled).toBe(false);
  pageBox.click();
  expect([pageBox.checked, pageBox.indeterminate]).toEqual([true, false]);
  expect(rows().every((tr) => tr.className === 'selected')).toBe(true);
  button('Remove 25 selected').click();
  expect([status(), column(1)[0], button('Remove 0 selected').disabled]).toEqual(['975 people', '26', true]);
});

test('pages forwards and back, and stops at the ends', async () => {
  await start();
  for (let i = 0; i < 39; i++) button('Next').click();
  expect([pageInfo(), rows().length, button('Next').disabled]).toEqual(['Page 40 of 40', 25, true]);
  button('Previous').click();
  expect(pageInfo()).toBe('Page 39 of 40');
});
