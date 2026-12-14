const KEY = 'todos';

const isTodo = (todo) => typeof todo?.id === 'number' && typeof todo.text === 'string';

/** What was saved, or an empty list: saved data may be damaged or from an older version. */
export function loadTodos(storage) {
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) && saved.every(isTodo) ? saved : [];
  } catch {
    return [];
  }
}

/** Save the list. `stringify` reads every property, so an effect calling this runs on any change. */
export function saveTodos(storage, todos) {
  storage.setItem(KEY, JSON.stringify(todos));
}
