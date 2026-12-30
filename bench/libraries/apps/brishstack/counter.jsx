import { signal } from '@brishstack/js';
import { render } from '@brishstack/web';

function App() {
  const [count, setCount] = signal(0);
  return (
    <button type="button" onClick={() => setCount(count() + 1)}>
      Clicked {count()} times
    </button>
  );
}

render(() => <App />, document.getElementById('app'));
