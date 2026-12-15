import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// The app imports its server and its timing from these modules: here they are under the test's
// control. `available` answers at once; `register` waits for the test.
const server = vi.hoisted(() => ({ sent: [] }));
vi.mock('../src/config.ts', () => ({ NAME_DELAY: 0 }));
vi.mock('../src/api.ts', () => ({
  api: {
    available: async (name) => !['admin', 'ada'].includes(name),
    register: (account) =>
      new Promise((resolve, reject) => {
        server.sent.push({ account, resolve, reject });
      }),
  },
}));

const later = () => new Promise((resolve) => setTimeout(resolve, 10));
let dispose;
let root;

beforeEach(() => {
  // The state lives in modules: each test loads them anew.
  vi.resetModules();
  server.sent = [];
});

async function start() {
  const { mount } = await import('../src/app.tsx');
  root = document.body.appendChild(document.createElement('div'));
  dispose = mount(root);
  return server;
}

afterEach(() => {
  dispose();
  root.remove();
});

const field = (name) => root.querySelector(`[name=${name}]`);
const error = (name) => root.querySelector(`#${name}-error`)?.textContent ?? '';
const button = (label) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === label);

async function fill(name, value) {
  const input = field(name);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('blur'));
  await later();
}

function choose(name, value) {
  const input = value === undefined ? field(name) : root.querySelector(`[name=${name}][value="${value}"]`);
  if (input.tagName === 'SELECT') input.value = value;
  else input.checked = !input.checked || input.type === 'radio';
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

async function fillAll() {
  await fill('username', 'grace');
  await fill('email', 'grace@example.test');
  await fill('password', 'Correct-Horse-9');
  await fill('confirm', 'Correct-Horse-9');
  const country = field('country');
  country.value = 'Kenya';
  country.dispatchEvent(new Event('change', { bubbles: true }));
  choose('terms');
}

test('shows an error only once its field has been left', async () => {
  await start();
  const email = field('email');
  email.value = 'nope';
  email.dispatchEvent(new Event('input', { bubbles: true }));
  expect(error('email')).toBe('');
  email.dispatchEvent(new Event('blur'));
  expect(error('email')).toBe('Enter an email address.');
  expect(email.getAttribute('aria-invalid')).toBe('true');
  await fill('email', 'a@b.co');
  expect(error('email')).toBe('');
});

test('sending with mistakes shows every error and moves to the first wrong field', async () => {
  const { sent } = await start();
  button('Create account').click();
  expect(error('username')).toBe('Use 3 to 20 letters, digits or _.');
  expect(error('country')).toBe('Choose a country.');
  expect(error('terms')).toBe('Accept the terms to go on.');
  expect(document.activeElement).toBe(field('username'));
  expect(sent).toEqual([]);
});

test('checks whether the name is free once typing pauses', async () => {
  await start();
  await fill('username', 'ada');
  expect(error('username')).toBe('This name is taken.');
  await fill('username', 'ada_lovelace');
  expect(error('username')).toBe('');
  expect(root.querySelector('.hint').textContent.trim()).toBe('The name is free.');
});

test('rates the password and compares the copy', async () => {
  await start();
  await fill('password', 'abcdefgh');
  expect(error('password')).toBe('Mix in capitals, digits or symbols.');
  await fill('password', 'Correct-Horse-9');
  expect(root.querySelector('meter + .hint').textContent).toBe('strong');
  await fill('confirm', 'Correct-Horse-8');
  expect(error('confirm')).toBe('The passwords differ.');
});

test('sends the account, waits for the answer and starts again', async () => {
  const { sent } = await start();
  await fillAll();
  choose('plan', 'pro');
  button('Create account').click();
  await later();
  expect(sent).toHaveLength(1);
  expect(sent[0].account).toEqual({
    username: 'grace',
    email: 'grace@example.test',
    password: 'Correct-Horse-9',
    country: 'Kenya',
    plan: 'pro',
    newsletter: false,
    terms: true,
  });
  expect(button('Creating…').disabled).toBe(true);
  sent[0].resolve({ id: 1 });
  await later();
  expect(root.querySelector('[role=status]').textContent).toBe('Welcome, grace!');
  expect(field('username').value).toBe('');
  expect(root.querySelector('[name=plan][value=free]').checked).toBe(true);
  expect(error('email')).toBe('');
});

test('shows what the server refused, and keeps what was typed', async () => {
  const { sent } = await start();
  await fillAll();
  button('Create account').click();
  await later();
  sent[0].reject(new Error('This email address cannot be used.'));
  await later();
  expect(root.querySelector('[role=alert]').textContent).toBe('This email address cannot be used.');
  expect(field('email').value).toBe('grace@example.test');
});
