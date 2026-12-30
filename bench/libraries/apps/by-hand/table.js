// No library: what the browser itself needs. Nobody writes a whole app like this, so it is the floor and not a rival.
import { makeRows } from '../rows.js';

document.getElementById('app').innerHTML = '<table><tbody></tbody></table>';
const body = document.querySelector('tbody');
const pattern = document.createElement('template');
pattern.innerHTML =
  '<tr><td> </td><td><button type="button"> </button></td><td><button type="button">Remove</button></td></tr>';

let chosen;
const choose = (tr) => {
  chosen?.removeAttribute('class');
  chosen = tr;
  tr.className = 'chosen';
};
const add = (count) => {
  const all = document.createDocumentFragment();
  for (const { id, label } of makeRows(count)) {
    const tr = pattern.content.firstChild.cloneNode(true);
    tr.firstChild.firstChild.data = id;
    tr.childNodes[1].firstChild.firstChild.data = label;
    all.append(tr);
  }
  body.append(all);
};
body.onclick = ({ target }) => {
  const cell = target.closest('td');
  if (target.localName !== 'button') return;
  if (cell.nextSibling) choose(cell.parentNode);
  else cell.parentNode.remove();
};

window.app = {
  create: (count) => {
    body.textContent = '';
    add(count);
  },
  append: add,
  update: () => {
    for (let at = 0; at < body.children.length; at += 10)
      body.children[at].childNodes[1].firstChild.firstChild.data += ' !!!';
  },
  select: (at) => choose(body.children[at]),
  swap: () => {
    const { children } = body;
    const one = children[1];
    const other = children[children.length - 2];
    const after = other.nextSibling;
    body.insertBefore(other, one);
    body.insertBefore(one, after);
  },
  remove: (at) => body.children[at].remove(),
  clear: () => {
    body.textContent = '';
  },
};
