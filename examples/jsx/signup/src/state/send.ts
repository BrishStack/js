// Sending the account to the server.
import { signal } from '@brishstack/js';
import { asyncAction } from '@brishstack/store/define';
import { type Account, api } from '../api.js';
import { reset, values } from './form.js';

export const [done, setDone] = signal('');
export const register = asyncAction((account: Account) => api.register(account));

/** Send what was typed; on success, say so and start again. A failure is in `register.error()`. */
export async function send() {
  const { confirm: _, ...account } = values;
  try {
    await register({ ...account });
    setDone(`Welcome, ${account.username}!`);
    reset();
  } catch {
    // Shown from `register.error()`.
  }
}
