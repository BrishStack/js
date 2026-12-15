// Loaded only when a country is first opened.
import { resource } from '@brishstack/js/async';
import type { Api } from '../api.js';

export default function Detail(props: { api: Api; code: string }) {
  const [country] = resource(
    () => props.code,
    (code, { signal }) => props.api.country(code, { signal }),
  );
  return (
    <article>
      <h2>{country()?.name}</h2>
      <p>Capital: {country()?.capital}</p>
      <p>About {country()?.millions} million people</p>
    </article>
  );
}
