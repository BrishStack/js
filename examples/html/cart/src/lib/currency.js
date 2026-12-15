import { createContext, useContext } from '@brishstack/js';

export const currencies = {
  USD: { rate: 1, locale: 'en-US' },
  EUR: { rate: 0.92, locale: 'de-DE' },
  BDT: { rate: 117, locale: 'bn-BD' },
};

/** The chosen currency code, as an accessor, so that prices follow a change. */
export const Currency = createContext(() => 'USD');

/** A formatter for amounts in dollars, in the currency of the surrounding provider. */
export function useMoney() {
  const code = useContext(Currency);
  return (dollars) => {
    const { rate, locale } = currencies[code()];
    return new Intl.NumberFormat(locale, { style: 'currency', currency: code() }).format(dollars * rate);
  };
}
