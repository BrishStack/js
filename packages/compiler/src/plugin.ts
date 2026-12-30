// The Babel plugin: every JSX expression becomes calls to the helpers of `@brishstack/web`.
import type { NodePath, PluginObj, PluginPass, types as Types } from '@babel/core';
import { namespaceOf, parsesAsWritten, serialize, type TemplateNode } from './html.js';

export interface PluginOptions {
  /** The module the helpers are imported from (default `@brishstack/web`, or `@brishstack/web/server`). */
  moduleName?: string;
  /** `dom` (default) builds elements in the browser; `server` writes them as HTML strings. */
  generate?: 'dom' | 'server';
}

// The events `html` and `addEventListener` delegate: keep in step with `@brishstack/web`.
const DELEGATED =
  /^(beforeinput|click|contextmenu|dblclick|focusin|focusout|input|keydown|keyup|mouse(down|move|out|over|up)|pointer(down|move|out|over|up)|touch(end|move|start))$/;
// Properties that are always written from code, never as markup in the template.
const PROPERTY = /^(innerHTML|textContent|innerText|classList|muted)$/;
// Elements with no end tag, and elements whose text is not escaped.
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
const RAW_TEXT = /^(style|script)$/;
const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text: string, quoted = false) => text.replace(quoted ? /[&<>"]/g : /[&<>]/g, (c) => ENTITIES[c]!);

type Element = Types.JSXElement;
type Fragment = Types.JSXFragment;
type Expression = Types.Expression;
type Statement = Types.Statement;

export default function brishstackJsx(babel: { types: typeof Types }): PluginObj<PluginPass> {
  const t = babel.types;

  interface File {
    /** Compiling for the server: elements become HTML strings. */
    server: boolean;
    helper(name: string): Types.Identifier;
    template(markup: string, namespace: 'svg' | 'mathml' | undefined, importNode: boolean): Types.Identifier;
    delegate(event: string): void;
    program: NodePath<Types.Program>;
    finish(): void;
  }

  function createFile(program: NodePath<Types.Program>, moduleName: string, server: boolean): File {
    const helpers = new Map<string, Types.Identifier>();
    const templates = new Map<string, Types.Identifier>();
    const declarations: Statement[] = [];
    const events = new Set<string>();
    const file: File = {
      server,
      program,
      helper(name) {
        let id = helpers.get(name);
        if (!id) helpers.set(name, (id = program.scope.generateUidIdentifier(`$${name}`)));
        return t.cloneNode(id);
      },
      template(markup, namespace, importNode) {
        const key = `${namespace ?? ''}|${importNode}|${markup}`;
        let id = templates.get(key);
        if (!id) {
          templates.set(key, (id = program.scope.generateUidIdentifier('tmpl$')));
          const args: Expression[] = [t.stringLiteral(markup)];
          if (namespace || importNode) args.push(namespace ? t.stringLiteral(namespace) : t.identifier('undefined'));
          if (importNode) args.push(t.booleanLiteral(true));
          const call = t.addComment(t.callExpression(file.helper('template'), args), 'leading', '#__PURE__');
          declarations.push(t.variableDeclaration('const', [t.variableDeclarator(id, call)]));
        }
        return t.cloneNode(id);
      },
      delegate(event) {
        events.add(event);
      },
      finish() {
        if (events.size > 0) {
          const names = t.arrayExpression([...events].map((event) => t.stringLiteral(event)));
          declarations.push(t.expressionStatement(t.callExpression(file.helper('delegateEvents'), [names])));
        }
        if (helpers.size === 0) return;
        const specifiers = [...helpers].map(([name, id]) => t.importSpecifier(t.cloneNode(id), t.identifier(name)));
        // After the imports at the top: code further down, before a late import, may use a template.
        const body = program.get('body');
        const first = body.findIndex((statement) => !statement.isImportDeclaration());
        const last = body[(first === -1 ? body.length : first) - 1];
        const added = [t.importDeclaration(specifiers, t.stringLiteral(moduleName)), ...declarations];
        if (last) last.insertAfter(added);
        else program.unshiftContainer('body', added);
      },
    };
    return file;
  }

  // ---- Reading JSX -----------------------------------------------------------------------------

  function tagName(name: Element['openingElement']['name']): string {
    if (t.isJSXIdentifier(name)) return name.name;
    if (t.isJSXNamespacedName(name)) return `${name.namespace.name}:${name.name.name}`;
    return `${tagName(name.object)}.${name.property.name}`;
  }

  const isComponent = (element: Element) => {
    const { name } = element.openingElement;
    return t.isJSXMemberExpression(name) || (t.isJSXIdentifier(name) && !/^[a-z]/.test(name.name));
  };

  function callee(name: Types.JSXIdentifier | Types.JSXMemberExpression): Expression {
    if (t.isJSXIdentifier(name)) return name.name === 'this' ? t.thisExpression() : t.identifier(name.name);
    return t.memberExpression(callee(name.object), t.identifier(name.property.name));
  }

  type Child = string | Expression | Element | Fragment;

  /** Children as React and every JSX tool read them: text trimmed by line, empty containers gone. */
  function childrenOf(path: NodePath, element: Element | Fragment): Child[] {
    for (const child of element.children) {
      if (t.isJSXSpreadChild(child)) throw path.buildCodeFrameError('Spread children ({...x}) are not supported');
    }
    return t.react.buildChildren(element).map((child) => {
      if (t.isStringLiteral(child)) return child.value;
      return child as Expression | Element | Fragment;
    });
  }

  /** The value of a child or attribute that never changes and needs no code. */
  function literal(node: unknown): string | undefined {
    if (typeof node === 'string') return node;
    const value = node as Expression;
    if (t.isStringLiteral(value)) return value.value;
    if (t.isNumericLiteral(value)) return String(value.value);
    if (t.isTemplateLiteral(value) && value.expressions.length === 0) return value.quasis[0]!.value.cooked ?? undefined;
    return undefined;
  }

  const isNothing = (node: unknown) =>
    t.isNullLiteral(node as Expression) ||
    t.isBooleanLiteral(node as Expression) ||
    (t.isIdentifier(node as Expression) && (node as Types.Identifier).name === 'undefined');

  /** True if a node, outside nested functions and elements, satisfies `test`. */
  function has(node: Types.Node, test: (node: Types.Node) => boolean): boolean {
    if (test(node)) return true;
    if (t.isFunction(node) || t.isClass(node) || t.isJSXElement(node) || t.isJSXFragment(node)) return false;
    for (const key of t.VISITOR_KEYS[node.type] ?? []) {
      const child = (node as unknown as Record<string, unknown>)[key];
      for (const each of Array.isArray(child) ? child : [child]) {
        if (each && has(each as Types.Node, test)) return true;
      }
    }
    return false;
  }

  /** `look.title` after `import * as look`: a name of a module, which cannot react. */
  const fixed = new WeakSet<Types.Node>();
  function findFixed(program: NodePath<Types.Program>): void {
    for (const { path, referencePaths } of Object.values(program.scope.bindings)) {
      if (!path.isImportNamespaceSpecifier()) continue;
      for (const { key, parent } of referencePaths) if (key === 'object') fixed.add(parent);
    }
  }

  /** Whether the value can change: it calls something or reads a property, which may be a getter. */
  const isLive = (node: Expression) =>
    !has(node, (each) => t.isAwaitExpression(each) || t.isYieldExpression(each)) &&
    has(
      node,
      (each) =>
        t.isCallExpression(each) ||
        t.isOptionalCallExpression(each) ||
        (t.isMemberExpression(each) && !fixed.has(each)) ||
        t.isOptionalMemberExpression(each) ||
        t.isTaggedTemplateExpression(each),
    );

  const holdsJsx = (node: Types.Node): boolean =>
    t.isJSXElement(node) ||
    t.isJSXFragment(node) ||
    (!t.isFunction(node) &&
      (t.VISITOR_KEYS[node.type] ?? []).some((key) => {
        const child = (node as unknown as Record<string, unknown>)[key];
        return (Array.isArray(child) ? child : [child]).some((each) => each && holdsJsx(each as Types.Node));
      }));

  const arrow = (body: Expression | Types.BlockStatement, params: Types.Identifier[] = []) =>
    t.arrowFunctionExpression(params, body);
  const call = (fn: Expression, ...args: Expression[]) => t.callExpression(fn, args);
  const declare = (id: Types.Identifier, value: Expression, kind: 'const' | 'let' = 'const') =>
    t.variableDeclaration(kind, [t.variableDeclarator(id, value)]);
  const run = (statement: Expression) => t.expressionStatement(statement);

  /** The condition of `a() && <X />` or `a() ? <X /> : y`, when it can change. */
  function branchTest(value: Expression): Expression | undefined {
    let test: Expression | undefined;
    if (t.isLogicalExpression(value) && value.operator === '&&' && holdsJsx(value.right))
      test = value.left as Expression;
    if (t.isConditionalExpression(value) && (holdsJsx(value.consequent) || holdsJsx(value.alternate)))
      test = value.test;
    return test && isLive(test) ? test : undefined;
  }

  /** A live child as something `insert` keeps up to date. */
  function accessor(file: File, path: NodePath, value: Expression): Expression {
    // `{count()}`: `count` is already the accessor.
    if (t.isCallExpression(value) && value.arguments.length === 0 && t.isIdentifier(value.callee)) return value.callee;
    const memos: Statement[] = [];
    const memoised = (read: Expression): Expression => {
      const id = path.scope.generateUidIdentifier('c$');
      memos.push(declare(id, call(file.helper('memo'), arrow(read))));
      return call(t.cloneNode(id));
    };
    const truth = (read: Expression) => t.unaryExpression('!', t.unaryExpression('!', read));
    // `ready() && <List/>` and ternaries, however deeply nested: a branch is rebuilt only when its
    // condition flips. A memo is computed when first read, so an inner condition waits for its branch.
    const branches = (node: Expression): Expression => {
      if (t.isLogicalExpression(node) && node.operator === '&&' && holdsJsx(node.right)) {
        const left = node.left as Expression;
        const right = branches(node.right);
        if (!isLive(left)) return t.logicalExpression('&&', left, right);
        // Read through one memo, so a falsy condition is not evaluated again for its value.
        const held = memoised(left);
        return t.conditionalExpression(memoised(truth(held)), right, t.cloneNode(held));
      }
      if (t.isConditionalExpression(node) && (holdsJsx(node.consequent) || holdsJsx(node.alternate))) {
        const test = isLive(node.test) ? memoised(truth(node.test)) : node.test;
        return t.conditionalExpression(test, branches(node.consequent), branches(node.alternate));
      }
      return node;
    };
    const body = branches(value);
    if (memos.length === 0) return arrow(body);
    return call(arrow(t.blockStatement([...memos, t.returnStatement(arrow(body))])));
  }

  /** `read`, subscribing nothing: setting an element up must not make the branch around it run again. */
  const untracked = (file: File, read: Expression) => call(file.helper('untrack'), arrow(read));

  /** A child that is not part of a template, as a value `insert`, a fragment or a component takes. */
  function childValue(file: File, path: NodePath, child: Child): Expression {
    if (typeof child === 'string') return t.stringLiteral(child);
    if (t.isJSXElement(child) || t.isJSXFragment(child)) return child;
    return isLive(child) ? accessor(file, path, child) : child;
  }

  function compileFragment(file: File, path: NodePath<Fragment>): Expression {
    const items = childrenOf(path, path.node).map((child) => childValue(file, path, child));
    return items.length === 1 ? items[0]! : t.arrayExpression(items);
  }

  function compileElement(file: File, path: NodePath<Element>): Expression {
    if (isComponent(path.node)) return compileComponent(file, path);
    return file.server ? compileServer(file, path) : compileNative(file, path);
  }

  interface Attribute {
    name: string;
    /** Undefined for a bare attribute such as `disabled`. */
    value: Expression | undefined;
  }

  /** Attributes in order; a spread is an entry of its own. */
  function attributesOf(path: NodePath<Element>): (Attribute | { spread: Expression })[] {
    return path.node.openingElement.attributes.map((attribute) => {
      if (t.isJSXSpreadAttribute(attribute)) return { spread: attribute.argument };
      const name = t.isJSXNamespacedName(attribute.name)
        ? `${attribute.name.namespace.name}:${attribute.name.name.name}`
        : attribute.name.name;
      let value = attribute.value as Expression | Types.JSXExpressionContainer | null | undefined;
      // A quoted string may span lines; one in braces is a JavaScript string, kept as written.
      if (value && t.isStringLiteral(value)) value = t.stringLiteral(value.value.replace(/\n\s+/g, ' '));
      if (value && t.isJSXExpressionContainer(value)) {
        if (t.isJSXEmptyExpression(value.expression)) throw path.buildCodeFrameError(`${name}={} has no value`);
        value = value.expression;
      }
      return { name, value: (value ?? undefined) as Expression | undefined };
    });
  }

  /**
   * `ref={x}`: a function is called with the element, an object with `current` gets it there, and a
   * variable or property is assigned it. Which of these `x` is, is told when the code runs.
   */
  function assignRef(file: File, path: NodePath, target: Expression, element: Expression): Expression {
    while (t.isTSNonNullExpression(target) || t.isTSAsExpression(target)) target = target.expression;
    // `ref={get().el}`: `get()` is called once, however often the target is used below.
    if (t.isMemberExpression(target) && !t.isIdentifier(target.object) && !t.isThisExpression(target.object)) {
      const object = path.scope.generateUidIdentifier('o$');
      const member = t.memberExpression(t.cloneNode(object), target.property, target.computed);
      return call(arrow(assignTo(file, path, member, element), [object]), untracked(file, target.object as Expression));
    }
    if (t.isFunction(target) || t.isIdentifier(target)) return assignTo(file, path, target, element);
    return untracked(file, assignTo(file, path, target, element));
  }

  function assignTo(file: File, path: NodePath, target: Expression, element: Expression): Expression {
    while (t.isTSNonNullExpression(target) || t.isTSAsExpression(target)) target = target.expression;
    const use = (fn: Expression) => call(file.helper('use'), fn, t.cloneNode(element));
    if (t.isFunction(target)) return use(target);
    const isFunction = (value: Expression) =>
      t.binaryExpression('===', t.unaryExpression('typeof', value), t.stringLiteral('function'));
    const setCurrent = (value: Expression) =>
      t.assignmentExpression('=', t.memberExpression(value, t.identifier('current')), t.cloneNode(element));
    const binding = t.isIdentifier(target) ? path.scope.getBinding(target.name) : undefined;
    if (t.isMemberExpression(target) || binding?.kind === 'let' || binding?.kind === 'var') {
      const to = () => t.cloneNode(target) as Types.Identifier;
      const holds = t.logicalExpression(
        '&&',
        t.logicalExpression(
          '&&',
          to(),
          t.binaryExpression('===', t.unaryExpression('typeof', to()), t.stringLiteral('object')),
        ),
        // A ref object, empty or not; an element the variable already holds is replaced.
        t.unaryExpression('!', t.binaryExpression('in', t.stringLiteral('nodeType'), to())),
      );
      return t.conditionalExpression(
        isFunction(to()),
        use(to()),
        t.conditionalExpression(holds, setCurrent(to()), t.assignmentExpression('=', to(), t.cloneNode(element))),
      );
    }
    // Read once: it may be a call that makes the ref.
    const held = path.scope.generateUidIdentifier('r$');
    const body = t.conditionalExpression(
      isFunction(t.cloneNode(held)),
      use(t.cloneNode(held)),
      t.logicalExpression('&&', t.cloneNode(held), setCurrent(t.cloneNode(held))),
    );
    return call(arrow(body, [held]), target);
  }

  // ---- Components ------------------------------------------------------------------------------

  function compileComponent(file: File, path: NodePath<Element>): Expression {
    const objects: Expression[] = [];
    let properties: (Types.ObjectProperty | Types.ObjectMethod)[] = [];
    const flush = () => {
      if (properties.length > 0) objects.push(t.objectExpression(properties));
      properties = [];
    };
    const key = (name: string) => (t.isValidIdentifier(name, false) ? t.identifier(name) : t.stringLiteral(name));
    const getter = (name: string, value: Expression) =>
      t.objectMethod('get', key(name), [], t.blockStatement([t.returnStatement(value)]));
    const add = (name: string, value: Expression, lazy = isLive(value) || holdsJsx(value)) => {
      properties.push(lazy && !t.isFunction(value) ? getter(name, value) : t.objectProperty(key(name), value));
    };

    for (const attribute of attributesOf(path)) {
      if ('spread' in attribute) {
        flush();
        objects.push(attribute.spread);
      } else if (attribute.name === 'ref' && attribute.value) {
        const element = path.scope.generateUidIdentifier('el$');
        properties.push(
          t.objectProperty(key('ref'), arrow(assignRef(file, path, attribute.value, element), [element])),
        );
      } else if (attribute.name === 'fallback' && attribute.value && branchTest(attribute.value)) {
        add('fallback', accessor(file, path, attribute.value), true);
      } else add(attribute.name, attribute.value ?? t.booleanLiteral(true));
    }

    const children = childrenOf(path, path.node);
    if (children.length === 1) {
      const [child] = children as [Child];
      if (typeof child === 'string') add('children', t.stringLiteral(child), false);
      // Given as it is, the whole expression would be read, and its branch rebuilt, at every change.
      else if (
        !t.isJSXElement(child as Expression) &&
        !t.isJSXFragment(child as Expression) &&
        branchTest(child as Expression)
      ) {
        add('children', accessor(file, path, child as Expression), true);
      } else add('children', child as Expression);
    } else if (children.length > 1) {
      const items = children.map((child) => childValue(file, path, child));
      properties.push(getter('children', t.arrayExpression(items)));
    }
    flush();

    const { name } = path.node.openingElement;
    const component = callee(name as Types.JSXIdentifier | Types.JSXMemberExpression);
    let props: Expression = objects[0] ?? t.objectExpression([]);
    // A spread alone is passed through `mergeProps` too, so the component never gets the caller's object.
    if (objects.length > 1 || (objects.length === 1 && !t.isObjectExpression(props))) {
      props = call(file.helper('mergeProps'), ...objects);
      props = untracked(file, props);
    }
    return call(file.helper('createComponent'), component, props);
  }

  // ---- Native elements -------------------------------------------------------------------------

  interface Position {
    parent: Position | null;
    index: number;
    id?: Types.Identifier;
  }

  function compileNative(file: File, path: NodePath<Element>): Expression {
    const refs: Statement[] = [];
    let importNode = false;
    const rootId = path.scope.generateUidIdentifier('el$');
    const root: Position = { parent: null, index: 0, id: rootId };

    /** The variable holding the node at `position`, declared on first use. */
    const ref = (position: Position): Types.Identifier => {
      if (!position.id) {
        let node: Expression = t.memberExpression(ref(position.parent!), t.identifier('firstChild'));
        for (let i = 0; i < position.index; i++) node = t.memberExpression(node, t.identifier('nextSibling'));
        position.id = path.scope.generateUidIdentifier('el$');
        refs.push(declare(position.id, node));
      }
      return t.cloneNode(position.id);
    };

    // The statements that set an element up, in the order of the markup.
    const visit = (
      elementPath: NodePath<Element>,
      element: Element,
      position: Position,
    ): { node: TemplateNode; ops: Statement[] } => {
      const tag = tagName(element.openingElement.name);
      const node: TemplateNode = { kind: 'element', tag, attributes: [], children: [] };
      const custom = tag.includes('-') && !/^(annotation-xml|color-profile|font-face.*|missing-glyph)$/.test(tag);
      if (custom) importNode = true;
      const attributes =
        element === path.node
          ? attributesOf(path)
          : attributesOf({
              node: element,
              buildCodeFrameError: elementPath.buildCodeFrameError.bind(elementPath),
            } as unknown as NodePath<Element>);
      const spreads = attributes.some((attribute) => 'spread' in attribute);
      const own: Statement[] = [];

      if (spreads) {
        const svg = namespaceOf(tag) === 'svg' || tag === 'svg';
        const skipChildren = childrenOf(path, element).length > 0;
        own.push(run(spreadElement(file, path, attributes, ref(position), svg, skipChildren)));
      }
      for (const attribute of attributes) {
        if ('spread' in attribute) continue;
        const { name } = attribute;
        if (name === 'is') importNode = true;
        if (name === 'children' && !spreads) continue;
        // In a spread element the props object holds everything but what `spread` cannot do.
        if (spreads && !/^use:|^(prop:)?(innerHTML|outerHTML|srcdoc)$/.test(name)) continue;
        compileAttribute(file, path, node, tag, custom, attribute, () => ref(position), own);
      }

      let children = childrenOf(path, element);
      // `children={…}` on an element without any of its own.
      const given = attributes.find((each) => !('spread' in each) && each.name === 'children') as Attribute | undefined;
      if (!spreads && children.length === 0 && given?.value) children = [given.value];
      // These hold text only, where a marker would be text too: mixed content is inserted as one list.
      const mixed =
        /^(textarea|title|style|script)$/.test(tag) &&
        children.length > 1 &&
        children.some((child) => literal(child) === undefined);
      if (mixed) children = [t.arrayExpression(children.map((child) => childValue(file, path, child)))];
      const onlyChild = children.length === 1;
      const childOps: Statement[] = [];
      let text = '';
      const flushText = () => {
        if (text !== '') node.children.push({ kind: 'text', value: text });
        text = '';
      };
      for (const child of children) {
        const value = typeof child === 'string' ? child : literal(child);
        if (value !== undefined) text += value;
        else if (isNothing(child as Expression)) continue;
        else if (t.isJSXElement(child as Expression) && !isComponent(child as Element)) {
          flushText();
          const at: Position = { parent: position, index: node.children.length };
          const nested = visit(elementPath, child as Element, at);
          node.children.push(nested.node);
          childOps.push(...nested.ops);
        } else {
          flushText();
          const inserted = mixed ? (child as Expression) : childValue(file, path, child);
          if (onlyChild) childOps.push(run(call(file.helper('insert'), ref(position), inserted)));
          else {
            const marker: Position = { parent: position, index: node.children.length };
            node.children.push({ kind: 'marker' });
            childOps.push(run(call(file.helper('insert'), ref(position), inserted, ref(marker))));
          }
        }
      }
      flushText();
      // A `<select value>` needs its options before the value is set.
      return { node, ops: tag === 'select' ? [...childOps, ...own] : [...own, ...childOps] };
    };

    const { node: tree, ops } = visit(path, path.node, root);
    const tag = tagName(path.node.openingElement.name);
    const namespace = namespaceOf(tag);
    if (!parsesAsWritten(tree, namespace)) {
      throw path.buildCodeFrameError(
        `The HTML parser would rearrange this markup, so it cannot be a template: ${serialize(tree)}\nPut table rows in <tbody>, and do not nest block elements in <p> or <a> in <a>.`,
      );
    }
    const template = file.template(serialize(tree), namespace, importNode);
    if (ops.length === 0) return call(template);
    const statements = [declare(rootId, call(template)), ...refs, ...ops, t.returnStatement(t.cloneNode(rootId))];
    return call(arrow(t.blockStatement(statements)));
  }

  // ---- Native elements, for the server ---------------------------------------------------------

  /**
   * An element as HTML: the markup the compiler can see is written here, as strings, and what is
   * known only when the code runs is a hole for `ssr`. Nothing that needs a DOM is kept: listeners,
   * refs and directives are left out.
   *
   * For hydration, the HTML is the browser's template with its holes filled in: the root carries a
   * key (`ssr` writes it between the first two strings), a hole the browser inserts before a marker
   * starts with `<!--[-->` and ends with that marker, and an element the browser fills in by itself
   * is `data-ht`. Each hole is computed where it stands (`slot`), as the browser's `insert` computes
   * it: what it reads is read inside the boundaries around it.
   */
  function compileServer(file: File, path: NodePath<Element>): Expression {
    const strings: string[] = [''];
    const holes: Expression[] = [];
    const write = (text: string) => {
      strings[strings.length - 1] += text;
    };
    const hole = (value: Expression) => {
      holes.push(value);
      strings.push('');
    };
    const live = (value: Expression) => (isLive(value) ? arrow(value) : value);
    const helper = (name: string, ...args: Expression[]) => call(file.helper(name), ...args);
    const LEFT_OUT = /^(on|ref$|use:|prop:)/;
    // What the browser inserts: not text, nothing, or an element of the same template.
    const inserted = (child: Child) =>
      literal(child) === undefined &&
      !isNothing(child as Expression) &&
      !(t.isJSXElement(child as Expression) && !isComponent(child as Element));

    const visit = (element: Element, errors: NodePath, root: boolean) => {
      const tag = tagName(element.openingElement.name);
      const attributes = attributesOf({
        node: element,
        buildCodeFrameError: errors.buildCodeFrameError.bind(errors),
      } as unknown as NodePath<Element>);
      let children: Child[] = childrenOf(path, element);
      const given = attributes.find((each) => !('spread' in each) && each.name === 'children') as Attribute | undefined;
      const empty = VOID.test(tag);
      write(`<${tag}`);
      if (root) strings.push('');

      let inner: Expression | undefined;
      if (attributes.some((attribute) => 'spread' in attribute)) {
        const objects: Expression[] = [];
        let properties: (Types.ObjectProperty | Types.ObjectMethod)[] = [];
        const flush = () => {
          if (properties.length > 0) objects.push(t.objectExpression(properties));
          properties = [];
        };
        for (const attribute of attributes) {
          if ('spread' in attribute) {
            flush();
            objects.push(attribute.spread);
            continue;
          }
          if (LEFT_OUT.test(attribute.name)) continue;
          const value = attribute.value ?? t.booleanLiteral(true);
          const key = t.isValidIdentifier(attribute.name, false)
            ? t.identifier(attribute.name)
            : t.stringLiteral(attribute.name);
          properties.push(
            isLive(value)
              ? t.objectMethod('get', key, [], t.blockStatement([t.returnStatement(value)]))
              : t.objectProperty(key, value),
          );
        }
        flush();
        const merged = objects.length === 1 ? objects[0]! : untracked(file, helper('mergeProps', ...objects));
        // Without children of its own, the props' children are written, as the browser inserts them.
        const own = children.length > 0 || empty;
        hole(helper('ssrSpread', merged, t.booleanLiteral(own)));
        if (!own) {
          write(`</${tag}>`);
          return;
        }
      } else {
        for (const attribute of attributes as Attribute[]) {
          const { value } = attribute;
          // What sets an element's content is written as its content, as a property or not.
          const content =
            /^prop:(innerHTML|textContent|innerText)$/.test(attribute.name) ||
            (attribute.name === 'prop:value' && tag === 'textarea');
          const name = content ? attribute.name.slice(5) : attribute.name;
          if (LEFT_OUT.test(name) || name === 'children') continue;
          if (name === 'innerHTML') {
            if (value) inner = helper('ssrRaw', live(value));
            continue;
          }
          if (/^(textContent|innerText)$/.test(name) || (name === 'value' && tag === 'textarea')) {
            if (value) inner = helper('slot', live(value));
            continue;
          }
          // A select shows its value by the option that is selected, which is not known here.
          if (name === 'value' && tag === 'select') continue;
          const fixed = value === undefined ? '' : literal(value);
          if (value !== undefined && isNothing(value) && !t.isBooleanLiteral(value, { value: true })) continue;
          if (fixed !== undefined && name !== 'style' && name !== 'classList') {
            const written = name === 'className' ? 'class' : name.startsWith('attr:') ? name.slice(5) : name;
            const bare = value === undefined || t.isBooleanLiteral(value, { value: true });
            write(bare ? ` ${written}` : ` ${written}="${escapeHtml(fixed, true)}"`);
          } else hole(helper('ssrAttribute', t.stringLiteral(name), live(value ?? t.booleanLiteral(true))));
        }
        if (children.length === 0 && given?.value) children = [given.value];
      }
      if (empty) {
        write('>');
        return;
      }
      // The browser inserts these without a marker: a text element's content as one value, or an
      // element's only child. Hydration empties the element first.
      const raw = /^(textarea|title|style|script)$/.test(tag);
      const alone =
        inner !== undefined || (raw ? children.some(inserted) : children.length === 1 && inserted(children[0]!));
      write(alone ? ' data-ht>' : '>');
      if (inner) hole(inner);
      for (const child of inner ? [] : children) {
        const text = typeof child === 'string' ? child : literal(child);
        if (text !== undefined) write(RAW_TEXT.test(tag) ? text : escapeHtml(text));
        else if (!inserted(child)) {
          if (!isNothing(child as Expression)) visit(child as Element, errors, false);
        } else {
          const value = childValue(file, path, child);
          if (!alone) write('<!--[-->');
          hole(helper(RAW_TEXT.test(tag) ? 'ssrRawText' : 'slot', value));
          if (!alone) write('<!---->');
        }
      }
      write(`</${tag}>`);
    };
    visit(path.node, path, true);
    return call(helper('ssr', t.arrayExpression(strings.map((each) => t.stringLiteral(each)))), ...holes);
  }

  function spreadElement(
    file: File,
    path: NodePath,
    attributes: (Attribute | { spread: Expression })[],
    element: Expression,
    svg: boolean,
    skipChildren: boolean,
  ): Expression {
    const objects: Expression[] = [];
    let properties: (Types.ObjectProperty | Types.ObjectMethod)[] = [];
    const flush = () => {
      if (properties.length > 0) objects.push(t.objectExpression(properties));
      properties = [];
    };
    for (const attribute of attributes) {
      if ('spread' in attribute) {
        flush();
        objects.push(attribute.spread);
        continue;
      }
      const { name } = attribute;
      if (/^use:|^(prop:)?(innerHTML|outerHTML|srcdoc)$/.test(name)) continue;
      const value = attribute.value ?? t.booleanLiteral(true);
      const key = t.isValidIdentifier(name, false) ? t.identifier(name) : t.stringLiteral(name);
      if (name === 'ref') {
        const target = path.scope.generateUidIdentifier('el$');
        properties.push(t.objectProperty(key, arrow(assignRef(file, path, value, target), [target])));
      } else if (isLive(value) && !name.startsWith('on')) {
        properties.push(t.objectMethod('get', key, [], t.blockStatement([t.returnStatement(value)])));
      } else properties.push(t.objectProperty(key, value));
    }
    flush();
    const merged = objects.length === 1 ? objects[0]! : call(file.helper('mergeProps'), ...objects);
    const props = isLive(merged) ? untracked(file, merged) : merged;
    // Children written in the markup are inserted by the code around it, and win over a spread's.
    const options = t.objectExpression([
      t.objectProperty(t.identifier('svg'), t.booleanLiteral(svg)),
      t.objectProperty(t.identifier('skipChildren'), t.booleanLiteral(skipChildren)),
    ]);
    return call(file.helper('spread'), element, props, options);
  }

  function compileAttribute(
    file: File,
    path: NodePath,
    node: TemplateNode & { kind: 'element' },
    tag: string,
    custom: boolean,
    { name, value }: Attribute,
    element: () => Types.Identifier,
    ops: Statement[],
  ): void {
    if (name === 'ref') {
      if (value) ops.push(run(assignRef(file, path, value, element())));
      return;
    }
    if (name.startsWith('use:')) {
      const directive = t.identifier(name.slice(4));
      ops.push(run(call(file.helper('use'), directive, element(), arrow(value ?? t.booleanLiteral(true)))));
      return;
    }
    if (name.startsWith('on')) {
      if (!value || t.isStringLiteral(value)) {
        throw path.buildCodeFrameError(`${name} needs a function: a string handler is never compiled`);
      }
      const exact = name[2] === ':';
      const event = exact ? name.slice(3) : name.slice(2).toLowerCase();
      const delegated = !exact && DELEGATED.test(event);
      if (delegated) file.delegate(event);
      const args: Expression[] = [element(), t.stringLiteral(event), isLive(value) ? untracked(file, value) : value];
      if (delegated) args.push(t.booleanLiteral(true));
      ops.push(run(call(file.helper('addEventListener'), ...args)));
      return;
    }

    const own = name.includes(':') && !name.startsWith('xlink:') && !name.startsWith('xml:');
    // A select or textarea takes its value from a property; so does anything set from code.
    const property = name === 'value' && /^(select|textarea)$/.test(tag);
    const fixed = value === undefined ? '' : literal(value);
    if (
      value !== undefined &&
      isNothing(value) &&
      !own &&
      name !== 'classList' &&
      !t.isBooleanLiteral(value, { value: true })
    )
      return;
    if (!own && !property && !custom && !PROPERTY.test(name)) {
      const constant = value && t.isBooleanLiteral(value, { value: true }) ? '' : fixed;
      if (constant !== undefined) {
        node.attributes.push([name === 'className' ? 'class' : name, constant]);
        return;
      }
    }

    const expression = value ?? t.booleanLiteral(true);
    const live = isLive(expression);
    const copies = name === 'style' || name === 'classList';
    const write = (next: Expression, previous: Expression): Expression => {
      const target = element();
      const string = (text: string) => t.stringLiteral(text);
      let written: Expression;
      if (name === 'class' || name === 'className') written = call(file.helper('className'), target, next);
      else if (name === 'style' || name === 'classList') written = call(file.helper(name), target, next, previous);
      else if (name.startsWith('prop:')) written = call(file.helper('setProp'), target, string(name.slice(5)), next);
      else if (/^(innerHTML|textContent|innerText)$/.test(name))
        written = call(file.helper('setProp'), target, string(name), next);
      else
        written = call(
          file.helper('setAttribute'),
          target,
          string(name.startsWith('attr:') ? name.slice(5) : name),
          next,
        );
      // Writing to a custom element runs its code: what that reads must not subscribe the effect.
      return custom && live ? call(file.helper('untrack'), arrow(written)) : written;
    };
    // A store object changed in place is read here, key by key, and compares as new.
    const copied = (source: Expression): Expression => {
      const held = path.scope.generateUidIdentifier('o$');
      const isObject = t.logicalExpression(
        '&&',
        t.cloneNode(held),
        t.binaryExpression('===', t.unaryExpression('typeof', t.cloneNode(held)), t.stringLiteral('object')),
      );
      const body = t.conditionalExpression(
        isObject,
        t.objectExpression([t.spreadElement(t.cloneNode(held))]),
        t.cloneNode(held),
      );
      return call(arrow(body, [held]), source);
    };

    if (!live) {
      ops.push(run(write(expression, t.identifier('undefined'))));
      return;
    }
    const next = path.scope.generateUidIdentifier('v$');
    const previous = path.scope.generateUidIdentifier('p$');
    // Declared outside the effect, so the writers can compare with what they wrote last.
    ops.push(t.variableDeclaration('let', [t.variableDeclarator(previous)]));
    const update = [
      run(write(t.cloneNode(next), t.cloneNode(previous))),
      run(t.assignmentExpression('=', t.cloneNode(previous), t.cloneNode(next))),
    ];
    const body: Statement[] = [declare(next, copies ? copied(expression) : expression)];
    if (copies) body.push(...update);
    else
      body.push(
        t.ifStatement(t.binaryExpression('!==', t.cloneNode(next), t.cloneNode(previous)), t.blockStatement(update)),
      );
    element();
    ops.push(run(call(file.helper('renderEffect'), arrow(t.blockStatement(body)))));
  }

  const plugin: PluginObj<PluginPass> = {
    name: 'brishstack-jsx',
    visitor: {
      Program: {
        // All at once and first, so later plugins (type stripping) see the references made here.
        enter(program, state) {
          const { moduleName, generate } = state.opts as PluginOptions;
          const server = generate === 'server';
          const file = createFile(
            program,
            moduleName ?? (server ? '@brishstack/web/server' : '@brishstack/web'),
            server,
          );
          // JSX becomes functions and getters, where neither can appear.
          const refuse = (path: NodePath) => {
            const around = path.findParent((p) => p.isFunction() || p.isJSXElement() || p.isJSXFragment());
            if (around && !around.isFunction()) {
              throw path.buildCodeFrameError('`await` and `yield` inside JSX are not supported: use them before it');
            }
          };
          findFixed(program);
          program.traverse({ AwaitExpression: refuse, YieldExpression: refuse });
          program.traverse({
            JSXElement(path) {
              path.replaceWith(compileElement(file, path));
            },
            JSXFragment(path) {
              path.replaceWith(compileFragment(file, path));
            },
          });
          file.finish();
          program.scope.crawl();
        },
      },
    },
  };
  return plugin;
}
