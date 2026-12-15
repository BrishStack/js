# @brishstack/signals

Fine-grained reactivity: signals, memos, effects and ownership. No dependencies.

```ts
import { signal, effect } from '@brishstack/signals';

const [count, setCount] = signal(0);
effect(() => console.log(count()));
setCount(1);
```

See the [repository README](https://github.com/BrishStack/js#readme).
