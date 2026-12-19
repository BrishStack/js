import { render } from '@brishstack/web';
import { Editor } from './components/editor.js';
import { Sidebar } from './components/sidebar.js';

function App() {
  return (
    <div class="notes-shell">
      <Sidebar />
      <Editor />
    </div>
  );
}

/** Render the app into `root`. Returns a function that removes it. */
export function mount(root: Element) {
  return render(() => <App />, root);
}
