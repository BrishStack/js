import { ssr } from '../ssr.js';
import { trustedHTML } from './trusted.js';

/**
 * Returns a function that clones the parsed `html` on each call. The markup is parsed once, on
 * the first call (never at import time, so modules holding templates load without a DOM).
 * One root element is returned as itself; several roots come back as a fragment.
 * `namespace` parses the markup as SVG or MathML children, for templates whose root is not
 * `<svg>` or `<math>` itself. With `importNode`, clones are made in this document, so that custom
 * elements are upgraded before properties are set on them.
 *
 * `html` is parsed as markup: pass only literal or compiler-written text, never data.
 */
export function template(html: string, namespace?: 'svg' | 'mathml', importNode?: boolean): () => Node {
  let node: Node | undefined;
  return () => {
    node ??= parse(html, namespace);
    return ssr.claim?.(node) ?? (importNode ? document.importNode(node, true) : node.cloneNode(true));
  };
}

/** Parse `html` once (as SVG or MathML children with `namespace`): one root as itself, else the fragment. */
export function parse(html: string, namespace: 'svg' | 'mathml' | undefined): Node {
  const t = document.createElement('template');
  const wrapper = namespace === 'svg' ? 'svg' : namespace === 'mathml' ? 'math' : '';
  t.innerHTML = trustedHTML(wrapper ? `<${wrapper}>${html}</${wrapper}>` : html);
  const content = t.content;
  if (wrapper) {
    // Lift the namespaced children out of their wrapper element.
    const outer = content.firstChild!;
    while (outer.firstChild) content.insertBefore(outer.firstChild, outer);
    outer.remove();
  }
  return content.childNodes.length === 1 ? content.firstChild! : content;
}
