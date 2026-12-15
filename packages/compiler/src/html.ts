// The static part of a JSX tree: what goes into a template, and the check that the browser's HTML
// parser will build the tree the compiler expects (it walks to nodes by position).
import { parseFragment } from 'parse5';

export type TemplateNode =
  | { kind: 'element'; tag: string; attributes: [name: string, value: string][]; children: TemplateNode[] }
  | { kind: 'text'; value: string }
  | { kind: 'marker' };

const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
// Elements that exist only in SVG (or MathML): a template rooted at one is parsed in that namespace.
const SVG =
  /^(animate|animateMotion|animateTransform|circle|clipPath|defs|desc|ellipse|fe[A-Z]\w*|filter|foreignObject|g|image|line|linearGradient|marker|mask|metadata|mpath|path|pattern|polygon|polyline|radialGradient|rect|set|stop|switch|symbol|text|textPath|tspan|use|view)$/;
const MATHML =
  /^(mspace|annotation|annotation-xml|mprescripts|maction|mi|mn|mo|ms|mtext|mrow|mfrac|msqrt|mroot|mstyle|merror|mpadded|mphantom|menclose|msub|msup|msubsup|munder|mover|munderover|mmultiscripts|mtable|mtr|mtd|semantics)$/;

export const namespaceOf = (tag: string): 'svg' | 'mathml' | undefined =>
  SVG.test(tag) ? 'svg' : MATHML.test(tag) ? 'mathml' : undefined;

const text = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('\r', '&#13;');
const attribute = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('\r', '&#13;');

export function serialize(node: TemplateNode): string {
  if (node.kind === 'text') return text(node.value);
  if (node.kind === 'marker') return '<!>';
  const attributes = node.attributes.map(([name, value]) =>
    value === '' ? ` ${name}` : ` ${name}="${attribute(value)}"`,
  );
  let open = `<${node.tag}${attributes.join('')}>`;
  if (VOID.test(node.tag)) return open;
  // Nothing is an entity in the text of these: it is written as it is.
  if (/^(script|style)$/.test(node.tag)) {
    return `${open}${node.children.map((child) => (child.kind === 'text' ? child.value : serialize(child))).join('')}</${node.tag}>`;
  }
  // The parser drops a newline right after these tags: give it one to drop.
  const [first] = node.children;
  if (/^(pre|textarea|listing)$/.test(node.tag) && first?.kind === 'text' && first.value.startsWith('\n')) open += '\n';
  return `${open}${node.children.map(serialize).join('')}</${node.tag}>`;
}

interface Parsed {
  nodeName: string;
  value?: string;
  childNodes?: Parsed[];
  content?: { childNodes: Parsed[] };
}

function matches(expected: TemplateNode[], actual: Parsed[]): boolean {
  if (expected.length !== actual.length) return false;
  return expected.every((node, i) => {
    const found = actual[i]!;
    if (node.kind === 'marker') return found.nodeName === '#comment';
    if (node.kind === 'text') return found.nodeName === '#text' && found.value === node.value;
    if (found.nodeName.toLowerCase() !== node.tag.toLowerCase()) return false;
    return matches(node.children, (found.content ?? found).childNodes ?? []);
  });
}

/** Whether parsing `serialize(root)` gives `root` back. */
export function parsesAsWritten(root: TemplateNode, namespace: 'svg' | 'mathml' | undefined): boolean {
  const wrapper = namespace === 'svg' ? 'svg' : namespace === 'mathml' ? 'math' : '';
  const markup = serialize(root);
  const parsed = parseFragment(wrapper ? `<${wrapper}>${markup}</${wrapper}>` : markup) as unknown as Parsed;
  const nodes = wrapper ? (parsed.childNodes?.[0]?.childNodes ?? []) : (parsed.childNodes ?? []);
  return matches([root], nodes);
}
