// A stand-in for a server: answers after a delay, fails for "error", and stops when aborted.
export interface Country {
  code: string;
  name: string;
  region: string;
  capital: string;
  millions: number;
}

export interface Api {
  search(query: string, options?: { signal?: AbortSignal }): Promise<Country[]>;
  country(code: string, options?: { signal?: AbortSignal }): Promise<Country>;
}

const COUNTRIES: Country[] = (
  [
    ['BD', 'Bangladesh', 'Asia', 'Dhaka', 173],
    ['BR', 'Brazil', 'Americas', 'Brasília', 216],
    ['CA', 'Canada', 'Americas', 'Ottawa', 40],
    ['CN', 'China', 'Asia', 'Beijing', 1410],
    ['EG', 'Egypt', 'Africa', 'Cairo', 112],
    ['FI', 'Finland', 'Europe', 'Helsinki', 6],
    ['FR', 'France', 'Europe', 'Paris', 68],
    ['DE', 'Germany', 'Europe', 'Berlin', 84],
    ['IN', 'India', 'Asia', 'New Delhi', 1430],
    ['ID', 'Indonesia', 'Asia', 'Jakarta', 278],
    ['JP', 'Japan', 'Asia', 'Tokyo', 124],
    ['KE', 'Kenya', 'Africa', 'Nairobi', 55],
    ['MX', 'Mexico', 'Americas', 'Mexico City', 129],
    ['NL', 'Netherlands', 'Europe', 'Amsterdam', 18],
    ['NZ', 'New Zealand', 'Oceania', 'Wellington', 5],
    ['NG', 'Nigeria', 'Africa', 'Abuja', 224],
    ['NO', 'Norway', 'Europe', 'Oslo', 6],
    ['PK', 'Pakistan', 'Asia', 'Islamabad', 240],
    ['PE', 'Peru', 'Americas', 'Lima', 34],
    ['ZA', 'South Africa', 'Africa', 'Pretoria', 62],
    ['ES', 'Spain', 'Europe', 'Madrid', 48],
    ['SE', 'Sweden', 'Europe', 'Stockholm', 11],
    ['GB', 'United Kingdom', 'Europe', 'London', 68],
    ['US', 'United States', 'Americas', 'Washington', 335],
  ] as const
).map(([code, name, region, capital, millions]) => ({ code, name, region, capital, millions }));

function later<T>(signal: AbortSignal | undefined, delay: number, answer: () => T): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      try {
        resolve(answer());
      } catch (error) {
        reject(error);
      }
    }, delay);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('The search was replaced', 'AbortError'));
    });
  });
}

export const api: Api = {
  /** The countries whose name contains `query`. */
  search(query, { signal } = {}) {
    return later(signal, 300, () => {
      if (query.toLowerCase() === 'error') throw new Error('The server is not reachable');
      const wanted = query.toLowerCase();
      return COUNTRIES.filter((country) => country.name.toLowerCase().includes(wanted));
    });
  },
  /** One country, with what the list leaves out. */
  country(code, { signal } = {}) {
    return later(signal, 200, () => {
      const found = COUNTRIES.find((country) => country.code === code);
      if (!found) throw new Error(`No country ${code}`);
      return found;
    });
  },
};
