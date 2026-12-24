import { For, signal } from '@brishstack/js';
import { resource, Suspense } from '@brishstack/js/async';
import { loadPosts, type Post } from './api.js';

function Article(props: { post: Post }) {
  const [likes, setLikes] = signal(0);
  return (
    <article>
      <h2>{props.post.title}</h2>
      <p>{props.post.body}</p>
      <button type="button" onClick={() => setLikes(likes() + 1)}>
        Like ({likes()})
      </button>
    </article>
  );
}

export function App() {
  // `key` sends the posts with the page: the browser starts from them instead of fetching.
  const [posts] = resource(loadPosts, { key: 'posts' });
  const [query, setQuery] = signal('');
  const shown = () => (posts() ?? []).filter((post) => post.title.toLowerCase().includes(query().toLowerCase()));
  return (
    <>
      <h1>Blog</h1>
      <input
        type="search"
        placeholder="Search titles"
        aria-label="Search titles"
        // After Back a browser would fill in the last search, which the list knows nothing of.
        autocomplete="off"
        onInput={(e) => setQuery(e.currentTarget.value)}
      />
      <Suspense fallback={<p class="muted">Loading posts…</p>}>
        <For each={shown()} fallback={<p class="muted">No post matches.</p>}>
          {(post) => <Article post={post} />}
        </For>
      </Suspense>
    </>
  );
}
