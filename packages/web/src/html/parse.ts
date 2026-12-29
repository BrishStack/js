/**
 * Turn the static strings of an `html` literal into a parsed template and a list of where each
 * `${…}` goes. Only the literal's own strings are parsed, never the values: those are written later
 * through `insert` and the attribute and event helpers.
 */
import { parse } from '../dom/template.js';

/**
 * Where a slot or a special attribute goes, found again in each clone by `path` (child indexes from
 * the root, walked with `firstChild`/`nextSibling`).
 *   name null: a node slot; parts is ['', slot, ''] and `path` ends at its comment marker.
 *   name a string: an attribute (its name as written, case kept) of the element at `path`; parts
 *   alternate static text (even indexes) and slot numbers (odd indexes).
 */
export type Binding = [path: number[], name: string | null, parts: (string | number)[]];

export interface Compiled {
  content: DocumentFragment;
  /** The bindings, in the order they are applied (see `compile`). */
  bindings: Binding[];
  /**
   * null when the template is one element, returned as itself. Otherwise one entry per top-level
   * node: the slot number of a top-level `${…}` (which is returned as the value itself, so it stays
   * live wherever the nodes are inserted), or -1 for a node of the template.
   */
  top: number[] | null;
}

// Attributes whose name the parser would lowercase or that never stay attributes: they are renamed to
// a marker in the markup and their written name is kept here.
const SPECIAL = /^(on|prop:|attr:|use:|ref$|classlist$|\.\.\.$)/i;
// Elements whose content the parser reads as text. A slot is an error in the first group and text in
// textarea and title, whose value is then set as text.
const RAW_TEXT = /^(script|style|xmp|iframe|noembed|noframes|noscript|plaintext|textarea|title)$/;
const RCDATA = /^(textarea|title)$/;
const SPACE = /[\t\n\f\r ]/;

// Tokenizer states.
const DATA = 0;
const TAG_NAME = 1;
const BEFORE_ATTR = 2;
const ATTR_NAME = 3;
const AFTER_ATTR_NAME = 4;
const BEFORE_VALUE = 5;
const QUOTED = 6;
const UNQUOTED = 7;
const COMMENT = 8;
const BOGUS = 9;
const RAW = 10;

function fail(where: string, before: string): never {
  throw new SyntaxError(`@brishstack/js: html: a \${…} cannot be in ${where} (after "${before.slice(-30)}")`);
}

/**
 * The markup of `strings` with a marker for each slot: a comment `<!--$<key>N$-->` for a node, the
 * text `$<key>N$` in an attribute value or in a textarea or title. An attribute that has a slot or a
 * special name is renamed `$<key>K`, where `names[K]` is its written name. `key` is random for each
 * literal, so static text in the template cannot pass for a marker. The browser and the server both
 * read a literal through here, so what is not a readable template literal is refused here.
 */
export function markup(strings: readonly string[], names: string[], key: string): string {
  // Only a template literal's own strings are parsed as markup: a forged or parsed array (from
  // JSON, or user text) must not reach the parser through the `bs` policy.
  if (!Array.isArray(strings) || !Object.hasOwn(strings, 'raw') || !Object.isFrozen(strings)) {
    throw new TypeError('@brishstack/js: html must be called as a tagged template');
  }
  // A tagged template gets `undefined` for text with an escape it cannot read.
  if ((strings as readonly unknown[]).includes(undefined)) {
    throw new SyntaxError('@brishstack/js: html: invalid escape sequence in the template (such as \\u or \\01)');
  }
  let out = '';
  let state = DATA;
  let tag = '';
  let closing = false;
  let quote = '';
  let name = '';
  let nameAt = 0;
  let slotted = false;

  const endAttr = () => {
    if (slotted || SPECIAL.test(name)) {
      out = `${out.slice(0, nameAt)}$${key}${names.push(name) - 1}${out.slice(nameAt + name.length)}`;
    }
    state = BEFORE_ATTR;
  };
  const endTag = () => {
    state = !closing && RAW_TEXT.test(tag) ? RAW : DATA;
  };

  for (let i = 0; i < strings.length; i++) {
    const s = strings[i]!;
    for (let j = 0; j < s.length; j++) {
      const c = s[j]!;
      switch (state) {
        case DATA:
          if (c === '<') {
            const next = s[j + 1];
            if (s.startsWith('<!--', j)) {
              state = COMMENT;
              out += '<!--';
              j += 3;
              continue;
            }
            if (next === '!' || next === '?') state = BOGUS;
            else if (next === '/' || (next && /[a-z]/i.test(next))) {
              state = TAG_NAME;
              closing = next === '/';
              tag = '';
              if (closing) {
                out += '</';
                j++;
                continue;
              }
            } else if (next === undefined && i < strings.length - 1) fail('a tag name', out + c);
          }
          break;
        case TAG_NAME:
          if (SPACE.test(c) || c === '/' || c === '>') {
            if (c === '>') endTag();
            else state = closing ? BOGUS : BEFORE_ATTR;
          } else tag += c.toLowerCase();
          break;
        case BEFORE_ATTR:
          if (c === '>') endTag();
          else if (!SPACE.test(c) && c !== '/') {
            state = ATTR_NAME;
            name = c;
            nameAt = out.length;
            slotted = false;
          }
          break;
        case ATTR_NAME:
        case AFTER_ATTR_NAME:
          if (c === '=') state = BEFORE_VALUE;
          else if (SPACE.test(c)) state = AFTER_ATTR_NAME;
          else if (c === '>' || c === '/') {
            endAttr();
            if (c === '>') endTag();
          } else if (state === ATTR_NAME) name += c;
          else {
            endAttr();
            state = ATTR_NAME;
            name = c;
            nameAt = out.length;
            slotted = false;
          }
          break;
        case BEFORE_VALUE:
          if (c === '"' || c === "'") {
            state = QUOTED;
            quote = c;
          } else if (c === '>') {
            endAttr();
            endTag();
          } else if (!SPACE.test(c)) state = UNQUOTED;
          break;
        case QUOTED:
          if (c === quote) {
            out += c;
            endAttr();
            continue;
          }
          break;
        case UNQUOTED:
          if (SPACE.test(c)) endAttr();
          else if (slotted && c === '/' && s[j + 1] === '>') {
            // `r=${r}/>`: the parser would keep the slash in the value; the template means "self-closing".
            endAttr();
            out += ' ';
          } else if (c === '>') {
            endAttr();
            endTag();
          }
          break;
        case COMMENT:
          if (s.startsWith('-->', j)) {
            state = DATA;
            out += '-->';
            j += 2;
            continue;
          }
          break;
        case BOGUS:
          if (c === '>') state = DATA;
          break;
        case RAW:
          // The end tag of the element; the data state reads it.
          if (c === '<' && s[j + 1] === '/' && s.slice(j + 2, j + 2 + tag.length).toLowerCase() === tag) {
            state = DATA;
            j--;
            continue;
          }
      }
      out += c;
    }
    if (i === strings.length - 1) break;
    const token = `$${key}${i}$`;
    if (state === DATA) out += `<!--${token}-->`;
    else if (state === QUOTED || state === UNQUOTED || state === BEFORE_VALUE) {
      if (state === BEFORE_VALUE) state = UNQUOTED;
      out += token;
      slotted = true;
    } else if (state === RAW && RCDATA.test(tag)) out += token;
    else {
      fail(
        state === TAG_NAME
          ? 'a tag name'
          : state === COMMENT || state === BOGUS
            ? 'a comment'
            : state === RAW
              ? `<${tag}>`
              : 'an attribute name',
        out,
      );
    }
  }
  return out;
}

export function compile(strings: readonly string[], namespace?: 'svg' | 'mathml'): Compiled {
  const names: string[] = [];
  // Lowercase letters and digits only: the parser lowercases attribute names.
  const key = `bs${Math.random().toString(36).slice(2, 10)}`;
  // Patterns built from this key alone, never from the template's text.
  const marker = `\\$${key}(\\d+)`;
  const token = new RegExp(`${marker}\\$`);
  const comment = new RegExp(`^${marker}\\$$`);
  const renamed = new RegExp(`^${marker}$`);
  /** `value` split at its slot markers: static text at even indexes, slot numbers at odd ones. */
  const split = (value: string) => value.split(token).map((part, k) => (k & 1 ? +part : part));
  const root = parse(markup(strings, names, key), namespace);
  const content = (root.nodeType === 11 ? root : root.parentNode) as DocumentFragment;
  // Whitespace around the roots is the template's indentation.
  for (const end of ['firstChild', 'lastChild'] as const) {
    let node: ChildNode | null;
    while ((node = content[end]) && node.nodeType === 3 && !(node as Text).data.trim()) node.remove();
  }
  // Applied in this order: node slots, attributes, the `value` of each `<select>` (once its options
  // are there), then `ref` and `use:` (which see the element complete).
  const nodes: Binding[] = [];
  const attributes: Binding[] = [];
  const selects: Binding[] = [];
  const directives: Binding[] = [];
  let found = 0;
  const add = (el: Element, path: number[], name: string, value: string) => {
    const parts = split(value);
    const lower = name.toLowerCase();
    found += parts.length >> 1;
    (lower === 'ref' || lower.startsWith('use:')
      ? directives
      : lower === 'value' && el.localName === 'select'
        ? selects
        : attributes
    ).push([path, name, parts]);
  };
  const walk = (parent: Node, path: number[]) => {
    let k = 0;
    for (let node = parent.firstChild; node; node = node.nextSibling, k++) {
      const at = [...path, k];
      if (node.nodeType === 8) {
        const match = comment.exec((node as Comment).data);
        if (match) {
          (node as Comment).data = '';
          nodes.push([at, null, ['', +match[1]!, '']]);
          found++;
        }
      } else if (node.nodeType === 1) {
        const el = node as Element;
        for (const { name, value } of Array.from(el.attributes)) {
          const match = renamed.exec(name);
          if (match) {
            el.removeAttribute(name);
            add(el, at, names[+match[1]!]!, value);
          }
        }
        const text = el.textContent!;
        if (RCDATA.test(el.localName) && token.test(text)) {
          add(el, at, el.localName === 'title' ? 'prop:textContent' : 'value', text);
          el.textContent = '';
        } else walk(el, at);
      }
    }
  };
  walk(content, []);
  if (found !== strings.length - 1) {
    throw new SyntaxError(
      `@brishstack/js: html: a \${…} is where the HTML parser drops it or reads it as text ` +
        `(inside <xmp>, <iframe>, <noscript>, a nested <template> or a misplaced tag): ${strings.join('\u0024{…}')}`,
    );
  }
  let top: number[] | null = null;
  const first = content.firstChild;
  if (!first || first !== content.lastChild || first.nodeType === 8) {
    top = Array.from(content.childNodes, () => -1);
    for (let k = nodes.length - 1; k >= 0; k--) {
      const [path, , parts] = nodes[k]!;
      if (path.length === 1) {
        top[path[0]!] = parts[1] as number;
        nodes.splice(k, 1);
      }
    }
  }
  return { content, bindings: nodes.concat(attributes, selects, directives), top };
}
