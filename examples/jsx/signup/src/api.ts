// A stand-in for a server.
export interface Account {
  username: string;
  email: string;
  password: string;
  country: string;
  plan: 'free' | 'pro';
  newsletter: boolean;
  terms: boolean;
}

export interface Api {
  available(name: string, options?: { signal?: AbortSignal }): Promise<boolean>;
  register(account: Account): Promise<{ id: number }>;
}

const TAKEN = new Set(['admin', 'root', 'ada']);

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });

export const api: Api = {
  async available(name, { signal } = {}) {
    await wait(400, signal);
    return !TAKEN.has(name.toLowerCase());
  },
  async register(account) {
    await wait(700);
    if (account.email.endsWith('@blocked.test')) throw new Error('This email address cannot be used.');
    return { id: Math.floor(Math.random() * 1e6) };
  },
};
