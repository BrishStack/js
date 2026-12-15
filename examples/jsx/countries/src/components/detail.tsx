// Loaded only when a country is first opened.
import { resource } from '@brishstack/js/async';
import { api } from '../api.js';
import { selected } from '../state/search.js';

export default function Detail() {
  const [country] = resource(selected, (code, { signal }) => api.country(code, { signal }));
  return (
    <article>
      <h2>{country()?.name}</h2>
      <p>Capital: {country()?.capital}</p>
      <p>About {country()?.millions} million people</p>
    </article>
  );
}
