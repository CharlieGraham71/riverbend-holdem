import { fmt } from '../util.js';

/** The player's action bar. `ask(view)` resolves with the action they choose. */
export class Controls {
  constructor(root) {
    this.root = root;
    this.fold = root.querySelector('#btnFold');
    this.call = root.querySelector('#btnCall');
    this.raise = root.querySelector('#btnRaise');
    this.range = root.querySelector('#betRange');
    this.amount = root.querySelector('#betAmount');
    this.presets = [...root.querySelectorAll('[data-frac]')];
    this.resolve = null;
    this.view = null;

    this.fold.addEventListener('click', () => this.finish({ type: 'fold' }));
    this.call.addEventListener('click', () => this.finish({ type: this.view.canCheck ? 'check' : 'call' }));
    this.raise.addEventListener('click', () => this.finish({ type: 'raise', to: this.target() }));
    this.range.addEventListener('input', () => this.setTarget(Number(this.range.value)));
    this.amount.addEventListener('change', () => this.setTarget(Number(this.amount.value)));
    for (const b of this.presets) {
      b.addEventListener('click', () => {
        const v = this.view, f = b.dataset.frac;
        if (f === 'max') return this.setTarget(v.maxTo);
        this.setTarget(v.currentBet === 0 ? v.pot * f : v.currentBet + (v.pot + v.toCall) * f);
      });
    }
    document.addEventListener('keydown', (e) => {
      if (!this.resolve || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input[type=number], select')) return;
      const key = e.key.toLowerCase();
      if (key === 'f' && !this.fold.disabled) this.fold.click();
      else if (key === 'c') this.call.click();
      else if (key === 'r' && !this.raise.disabled) this.raise.click();
    });
    this.idle();
  }

  ask(view) {
    return new Promise((resolve) => {
      this.view = view;
      this.resolve = resolve;
      this.root.classList.remove('idle');
      this.fold.disabled = view.canCheck;
      this.call.disabled = false;
      this.call.querySelector('span').textContent = view.canCheck ? 'Check'
        : view.toCall >= view.me.stack ? `Call all-in ${fmt(view.toCall)}` : `Call ${fmt(view.toCall)}`;
      for (const node of [this.raise, this.range, this.amount, ...this.presets]) node.disabled = !view.canRaise;
      if (view.canRaise) {
        this.range.min = this.amount.min = view.minTo;
        this.range.max = this.amount.max = view.maxTo;
        this.range.step = 1;
        this.setTarget(view.minTo);
      } else {
        this.raise.querySelector('span').textContent = 'Raise';
        this.amount.value = '';
      }
    });
  }

  target() { return Number(this.range.value); }

  setTarget(value) {
    const v = this.view;
    if (!v?.canRaise) return;
    let to = Math.round((Number(value) || v.minTo) / 5) * 5;
    to = Math.min(Math.max(to, v.minTo), v.maxTo);
    if (value >= v.maxTo) to = v.maxTo;
    this.range.value = to;
    this.amount.value = to;
    this.range.style.setProperty('--fill', ((to - v.minTo) / Math.max(1, v.maxTo - v.minTo)) * 100 + '%');
    this.raise.querySelector('span').textContent =
      to >= v.maxTo ? `All-in ${fmt(to)}` : v.currentBet === 0 ? `Bet ${fmt(to)}` : `Raise to ${fmt(to)}`;
  }

  finish(action) {
    const resolve = this.resolve;
    if (!resolve) return;
    this.idle();
    resolve(action);
  }

  idle() {
    this.resolve = null;
    this.root.classList.add('idle');
    for (const node of [this.fold, this.call, this.raise, this.range, this.amount, ...this.presets]) node.disabled = true;
  }
}
