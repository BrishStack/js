// The currency prices are shown in. Components import it.
import { signal } from '@brishstack/js';

export const currencies = {
  USD: { rate: 1, locale: 'en-US' },
  EUR: { rate: 0.92, locale: 'de-DE' },
  BDT: { rate: 117, locale: 'bn-BD' },
};
export type CurrencyCode = keyof typeof currencies;

export const [currency, setCurrency] = signal<CurrencyCode>('USD');

/** An amount in dollars, in the chosen currency. Read in JSX, it follows a change of currency. */
export function money(dollars: number): string {
  const { rate, locale } = currencies[currency()];
  return new Intl.NumberFormat(locale, { style: 'currency', currency: currency() }).format(dollars * rate);
}
