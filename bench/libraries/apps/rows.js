// The words of the rows, the same for every app: a seeded choice, so that all get the same table.
const LOOKS = ['pretty', 'large', 'big', 'small', 'tall', 'short', 'long', 'plain', 'quaint', 'clean', 'elegant'];
const COLOURS = ['red', 'yellow', 'blue', 'green', 'pink', 'brown', 'purple', 'white', 'black', 'orange'];
const THINGS = ['table', 'chair', 'house', 'desk', 'car', 'pony', 'cookie', 'sandwich', 'burger', 'pizza', 'mouse'];

let seed = 1;
let id = 1;
const one = (list) => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return list[seed % list.length];
};

/** `count` new rows: `{ id, label }`. */
export const makeRows = (count) =>
  Array.from({ length: count }, () => ({ id: id++, label: `${one(LOOKS)} ${one(COLOURS)} ${one(THINGS)}` }));

/** A copy with the second row and the second to last in each other's place. */
export function swapped(rows) {
  const copy = rows.slice();
  const last = copy.length - 2;
  [copy[1], copy[last]] = [copy[last], copy[1]];
  return copy;
}
