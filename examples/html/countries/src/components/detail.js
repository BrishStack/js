// Loaded only when a country is first opened.
import { resource } from '@brishstack/js/async';
import { html } from '@brishstack/web/html';

export default function Detail({ api, code }) {
  const [country] = resource(code, (wanted, { signal }) => api.country(wanted, { signal }));
  return html`
    <article>
      <h2>${() => country()?.name}</h2>
      <p>Capital: ${() => country()?.capital}</p>
      <p>About ${() => country()?.millions} million people</p>
    </article>
  `;
}
