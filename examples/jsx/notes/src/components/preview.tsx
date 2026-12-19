import { For, Match, Switch } from '@brishstack/js';

type InlineToken = { kind: 'text' | 'code' | 'bold'; value: string };

function tokenizeInline(line: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let last = 0;
  for (const match of line.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > last) tokens.push({ kind: 'text', value: line.slice(last, start) });
    const raw = match[0];
    if (raw.startsWith('`')) tokens.push({ kind: 'code', value: raw.slice(1, -1) });
    else tokens.push({ kind: 'bold', value: raw.slice(2, -2) });
    last = start + raw.length;
  }
  if (last < line.length) tokens.push({ kind: 'text', value: line.slice(last) });
  return tokens;
}

function InlineText(props: { text: string }) {
  return (
    <For each={tokenizeInline(props.text)}>
      {(token) => (
        <Switch fallback={token.value}>
          <Match when={token.kind === 'code'}>
            <code>{token.value}</code>
          </Match>
          <Match when={token.kind === 'bold'}>
            <strong>{token.value}</strong>
          </Match>
        </Switch>
      )}
    </For>
  );
}

type Block =
  | { kind: 'h2' | 'h3' | 'quote' | 'p'; text: string }
  | { kind: 'ul'; items: string[] };

function parseBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  let listItems: string[] = [];
  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ kind: 'ul', items: listItems });
      listItems = [];
    }
  };
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      flushList();
      continue;
    }
    if (line.startsWith('- ')) {
      listItems.push(line.slice(2));
      continue;
    }
    flushList();
    if (line.startsWith('### ')) blocks.push({ kind: 'h3', text: line.slice(4) });
    else if (line.startsWith('## ')) blocks.push({ kind: 'h2', text: line.slice(3) });
    else if (line.startsWith('> ')) blocks.push({ kind: 'quote', text: line.slice(2) });
    else blocks.push({ kind: 'p', text: line });
  }
  flushList();
  return blocks;
}

/** Safe markdown preview rendered strictly as DOM nodes — never `innerHTML`. */
export function Preview(props: { body: string }) {
  return (
    <article class="preview" data-test="preview">
      <For each={parseBlocks(props.body)}>
        {(block) => (
          <Switch>
            <Match when={block.kind === 'h2'}>
              <h2>
                <InlineText text={block.kind === 'h2' ? block.text : ''} />
              </h2>
            </Match>
            <Match when={block.kind === 'h3'}>
              <h3>
                <InlineText text={block.kind === 'h3' ? block.text : ''} />
              </h3>
            </Match>
            <Match when={block.kind === 'quote'}>
              <blockquote>
                <InlineText text={block.kind === 'quote' ? block.text : ''} />
              </blockquote>
            </Match>
            <Match when={block.kind === 'ul'}>
              <ul>
                <For each={block.kind === 'ul' ? block.items : []}>
                  {(item) => (
                    <li>
                      <InlineText text={item} />
                    </li>
                  )}
                </For>
              </ul>
            </Match>
            <Match when={block.kind === 'p'}>
              <p>
                <InlineText text={block.kind === 'p' ? block.text : ''} />
              </p>
            </Match>
          </Switch>
        )}
      </For>
    </article>
  );
}
