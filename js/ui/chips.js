import { el, fmt } from '../util.js';

const DENOMINATIONS = [
  [5000, '#c2571a'], [1000, '#d9a521'], [500, '#6a3fa0'], [100, '#26272b'],
  [25, '#1f8a4c'], [5, '#c62f2f'], [1, '#dfe3ea'],
];
const MAX_COLUMNS = 4, MAX_HEIGHT = 6;

/** Chips for an amount: one column per denomination, largest first. */
export function chipStack(amount) {
  const stack = el('div', 'chips');
  let left = Math.max(0, Math.round(amount));
  for (const [value, colour] of DENOMINATIONS) {
    const n = Math.floor(left / value);
    if (!n) continue;
    left -= n * value;
    if (stack.children.length >= MAX_COLUMNS) continue;
    const column = el('div', 'chip-col');
    for (let i = 0; i < Math.min(n, MAX_HEIGHT); i++) {
      const chip = el('i', 'chip');
      chip.style.setProperty('--c', colour);
      column.append(chip);
    }
    stack.append(column);
  }
  return stack;
}

/** Chips with the amount written beside them. */
export function chipPile(amount, label = fmt(amount)) {
  const pile = el('div', 'pile');
  pile.append(chipStack(amount), el('span', 'amt', label));
  return pile;
}
