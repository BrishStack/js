import { type ApplicationRef, Component, signal, type WritableSignal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { makeRows, swapped } from '../../rows.js';

interface Row {
  id: number;
  label: WritableSignal<string>;
}
const make = (count: number): Row[] => makeRows(count).map(({ id, label }) => ({ id, label: signal(label) }));

@Component({
  selector: '#app',
  template: `
    <table>
      <tbody>
        @for (row of rows(); track row.id) {
          <tr [class]="selected() === row.id ? 'chosen' : undefined">
            <td>{{ row.id }}</td>
            <td><button type="button" (click)="selected.set(row.id)">{{ row.label() }}</button></td>
            <td><button type="button" (click)="remove(row.id)">Remove</button></td>
          </tr>
        }
      </tbody>
    </table>
  `,
})
class App {
  readonly rows = signal<Row[]>([]);
  readonly selected = signal(0);
  remove(id: number) {
    this.rows.update((rows) => rows.filter((row) => row.id !== id));
  }
}

const page: ApplicationRef = await bootstrapApplication(App);
const app: App = page.components[0]!.instance;
// Angular collects updates for later: `tick` runs them now.
const now = (work: (at: number) => void) => (at: number) => {
  work(at);
  page.tick();
};
Object.assign(window, {
  app: {
    create: now((count) => app.rows.set(make(count))),
    append: now((count) => app.rows.update((rows) => [...rows, ...make(count)])),
    update: now(() => {
      const rows = app.rows();
      for (let at = 0; at < rows.length; at += 10) rows[at]!.label.update((label) => `${label} !!!`);
    }),
    select: now((at) => app.selected.set(app.rows()[at]!.id)),
    swap: now(() => app.rows.update(swapped)),
    remove: now((at) => app.remove(app.rows()[at]!.id)),
    clear: now(() => app.rows.set([])),
  },
});
