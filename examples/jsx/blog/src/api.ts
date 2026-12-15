export interface Post {
  id: number;
  title: string;
  body: string;
}

/** The posts, as a database would hold them. Only the server reads this module's list directly. */
const posts: Post[] = [
  { id: 1, title: 'Rendered on the server', body: 'This page arrived as HTML: it shows before any script runs.' },
  { id: 2, title: 'Taken over in the browser', body: 'hydrate kept these elements and added the listeners.' },
  { id: 3, title: 'Fetched once', body: 'The posts came with the page, so the browser did not ask for them again.' },
];

/** Every post: from the list on the server, from the server's API in the browser. */
export async function loadPosts(): Promise<Post[]> {
  if (import.meta.env.SSR) return posts;
  const response = await fetch('/api/posts');
  if (!response.ok) throw new Error(`The posts did not load (${response.status})`);
  return response.json();
}
