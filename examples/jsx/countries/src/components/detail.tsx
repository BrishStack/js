// Loaded only when a country is first opened.
import { resource } from '@brishstack/js/async';
import { api } from '../api.js';
import { selected } from '../state/search.js';

export default function Detail() {
  const [country] = resource(selected, (code, { signal }) => api.country(code, { signal }));
  return (
    <article class="card bg-white border border-steel-200 rounded-xl shadow-sm p-5 grid gap-3">
      <div class="border-b border-steel-100 pb-3">
        <p class="text-xs font-semibold uppercase tracking-wide text-steel-500">Country detail</p>
        <h2 class="mt-0.5 text-xl font-bold text-steel-900">{country()?.name}</h2>
      </div>
      <div class="grid gap-2 text-sm">
        <p class="text-steel-700">
          <span class="font-semibold text-steel-900">Capital:</span> {country()?.capital}
        </p>
        <p class="text-steel-700 tabular-nums">About {country()?.millions} million people</p>
      </div>
    </article>
  );
}
