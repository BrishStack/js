// A thousand made-up people, the same every time.
const FIRST = ['Ada', 'Grace', 'Alan', 'Linus', 'Rumi', 'Sofia', 'Kenji', 'Amara', 'Ivan', 'Leila', 'Omar', 'Mei'];
const LAST = ['Hopper', 'Turing', 'Lovelace', 'Rahman', 'Okafor', 'Tanaka', 'Silva', 'Novak', 'Haddad', 'Chen'];
export const DEPARTMENTS = ['Design', 'Engineering', 'Finance', 'Sales', 'Support'];

export interface Person {
  id: number;
  name: string;
  department: string;
  salary: number;
  started: string;
}

export function makePeople(count = 1000): Person[] {
  let seed = 7;
  const next = (n: number) => {
    seed = (seed * 16807) % 2147483647;
    return seed % n;
  };
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `${FIRST[next(FIRST.length)]!} ${LAST[next(LAST.length)]!}`,
    department: DEPARTMENTS[next(DEPARTMENTS.length)]!,
    salary: 30000 + next(90) * 1000,
    started: `20${String(10 + next(16))}-${String(1 + next(12)).padStart(2, '0')}-01`,
  }));
}
