// Loaded only when a country is first opened.
import { resource } from '@brishstack/js/async';
import { html } from '@brishstack/web/html';
import { api } from '../api.js';
import { selected } from '../state/search.js';

export default function Detail() {
  const [country] = resource(selected, (wanted, { signal }) => api.country(wanted, { signal }));
  return html`
    <article>
      <h2>${() => country()?.name}</h2>
      <p>Capital: ${() => country()?.capital}</p>
      <p>About ${() => country()?.millions} million people</p>
    </article>
  `;
}
