/**
 * Attribute, property, class and style writes: what compiled code and `html` templates call, once
 * or on every change of the value. None of them parses markup or turns a string into code.
 */

const URL_NAMES = /^((xlink:)?href|src|(form)?action)$/;
// What SVG `<animate>` and `<set>` write into the attribute they target, which may be a link's `href`.
const ANIMATION_NAMES = /^(to|from|values)$/;
// C0 and C1 controls, spaces and line breaks: browsers skip them inside and around a URL scheme.
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching control characters is the point.
const IGNORED_IN_URL = /[\u0000- \u007f-\u009f\s]+/g;
const SCRIPT_URL = /^(java|vb)script:/i;
const DATA_URL = /^data:/i;
const SAFE_DATA_URL = /^data:image\/(png|jpeg|gif|webp|avif|x-icon|bmp)(?:;[^,]*)?,/i;
// The boolean attributes whose property can stop following the attribute once the user acts.
const BOOLEAN_PROPS = /^(checked|selected|disabled|muted|multiple)$/;
const XLINK = 'http://www.w3.org/1999/xlink';

// Chromium and WebKit write `style` to the attribute lazily after a CSSOM change, and a removal
// before that write is lost. Reading the attribute first makes them write it.
function removeAttribute(el: Element, name: string): void {
  if (el.hasAttribute(name)) el.removeAttribute(name);
}

/**
 * `raw`, or `#` when it is a `javascript:`, `vbscript:`, or non-raster-image `data:` URL,
 * however it is spelled.
 */
export function sanitizeUrl(raw: string): string {
  const normalized = raw.replace(IGNORED_IN_URL, '');
  if (SCRIPT_URL.test(normalized)) return '#';
  if (DATA_URL.test(normalized) && !SAFE_DATA_URL.test(normalized)) return '#';
  return raw;
}

/** `raw` as the value of `name`. A blocked `src` or `data` is an empty page: `#` would load the page inside itself. */
export function safeUrl(name: string, raw: string): string {
  const url = sanitizeUrl(raw);
  return url !== raw && /^(src|data)$/.test(name) ? 'about:blank' : url;
}

/**
 * Set the attribute `name`. `null`, `undefined` and `false` remove it and `true` sets it empty.
 * URL attributes (and `data`) are sanitised; `to`, `from` and `values` become `#` if any `;`-separated part is a
 * script URL. `on…` names are ignored (listeners are never attributes), and so is `srcdoc`, which
 * runs its value as a document: like `innerHTML`, it can only be set explicitly, as `prop:srcdoc`.
 * `value` (on elements that have the property) and `prop:name` set properties instead.
 */
export function setAttribute(el: Element, name: string, value: unknown): void {
  if (name.startsWith('prop:')) {
    setProp(el, name.slice(5), value);
    return;
  }
  const lower = name.toLowerCase();
  if (lower.startsWith('on') || lower === 'srcdoc') return;
  const absent = value == null || value === false;
  if (name === 'value' && 'value' in el) {
    el.value = absent ? '' : String(value);
    if (absent) el.removeAttribute(name);
    return;
  }
  if (BOOLEAN_PROPS.test(lower) && lower in el) (el as unknown as Record<string, boolean>)[lower] = !absent;
  const xlink = lower.startsWith('xlink:');
  if (absent) {
    if (xlink) el.removeAttributeNS(XLINK, name.slice(6));
    else removeAttribute(el, name);
    return;
  }
  let text = value === true ? '' : String(value);
  // `data` too (`<object data>`); only as an attribute, so `prop:data` of a custom element keeps its object.
  if (URL_NAMES.test(lower) || lower === 'data') text = safeUrl(lower, text);
  else if (ANIMATION_NAMES.test(lower) && text.split(';').some((part) => sanitizeUrl(part) !== part)) text = '#';
  if (xlink) el.setAttributeNS(XLINK, name, text);
  else el.setAttribute(name, text);
}

/**
 * Set the DOM property `name`. URL properties are sanitised, a `protocol` cannot name a script scheme, and an `on…` property never gets a
 * string. Other values are written as they are: `innerHTML` parses its value as markup.
 */
export function setProp(el: Element, name: string, value: unknown): void {
  const lower = name.toLowerCase();
  if (lower.startsWith('on') && typeof value === 'string') return;
  let next = value != null && URL_NAMES.test(lower) ? safeUrl(lower, String(value)) : value;
  // A link's `protocol` rewrites the scheme of a URL that has already passed the check.
  if (name === 'protocol' && next != null) {
    next = String(next);
    if (sanitizeUrl(`${next}:`) === '#') return;
  }
  (el as unknown as Record<string, unknown>)[name] = next;
}

/** Set the whole `class` attribute; nothing (`null`, `undefined`, booleans, `''`) removes it. */
export function className(el: Element, value: unknown): void {
  if (value == null || typeof value === 'boolean' || value === '') el.removeAttribute('class');
  else el.setAttribute('class', String(value));
}

/**
 * Add each class whose value is truthy and remove the others, leaving classes that are not keys
 * alone. Pass the object from the last call as `prev` (a different object, not the same one
 * changed in place) so that classes whose keys are gone are removed. A key may hold several class
 * names, separated by spaces.
 */
export function classList(
  el: Element,
  value: Record<string, unknown> | null | undefined,
  prev?: Record<string, unknown>,
): void {
  const list = el.classList;
  const toggle = (key: string, on: boolean) => {
    for (const name of key.split(/[\t\n\f\r ]/)) if (name) list.toggle(name, on);
  };
  if (prev) {
    for (const key of Object.keys(prev)) {
      if (prev[key] && !(value && Object.hasOwn(value, key))) toggle(key, false);
    }
  }
  if (value) {
    for (const key of Object.keys(value)) toggle(key, !!value[key]);
  }
}

/** Set one style property by its CSS name (`--x`, `padding-top`) or DOM name (`paddingTop`). */
function setStyle(css: CSSStyleDeclaration, key: string, value: unknown): void {
  const text = value == null || value === false ? '' : String(value);
  if (key.includes('-')) css.setProperty(key, text);
  else (css as unknown as Record<string, string>)[key] = text;
}

/**
 * Style `el` from CSS text or from an object of properties; `null` removes the `style` attribute.
 * Pass the last value as `prev` (for an object, a different object, not the same one changed in
 * place) so that removed keys are cleared; styles set by other code are left alone between objects.
 */
export function style(el: Element, value: string | Record<string, unknown> | null | undefined, prev?: unknown): void {
  if (value == null) {
    removeAttribute(el, 'style');
    return;
  }
  const css = (el as HTMLElement).style;
  // Written through the CSSOM, which a Content-Security-Policy without 'unsafe-inline' allows.
  if (typeof value === 'string') {
    css.cssText = value;
    return;
  }
  if (typeof prev === 'string') css.cssText = '';
  else if (prev && typeof prev === 'object') {
    for (const key of Object.keys(prev as Record<string, unknown>)) {
      if (!Object.hasOwn(value, key)) setStyle(css, key, '');
    }
  }
  for (const key of Object.keys(value)) setStyle(css, key, value[key]);
}
