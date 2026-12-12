import { cardEl, showCard } from './cards.js';
import { chipPile, chipStack } from './chips.js';
import { evaluate, describeHole } from '../engine/evaluator.js';
import { el, escapeHtml, fmt, sleep } from '../util.js';

// Seat positions as percentages of the table box, clockwise from the bottom centre.
const SPOTS = [[50, 89], [12.5, 68], [19, 17], [50, 9], [81, 17], [87.5, 68]];
const LAYOUT = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 5], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
const CENTRE = [50, 47];
const toward = (from, t) => [from[0] + (CENTRE[0] - from[0]) * t, from[1] + (CENTRE[1] - from[1]) * t];
const place = (node, [x, y]) => { node.style.left = x + '%'; node.style.top = y + '%'; };
const middle = (r) => [r.left + r.width / 2, r.top + r.height / 2];

/** Draws the table and animates what the game engine announces. */
export class TableView {
  constructor(root, game, settings) {
    this.root = root;
    this.game = game;
    this.settings = settings;
    this.board = root.querySelector('#board');
    this.pot = root.querySelector('#pot');
    this.potChips = root.querySelector('#potChips');
    this.deck = root.querySelector('#deck');
    this.banner = root.querySelector('#banner');
    this.hint = document.querySelector('#handHint');
    this.handLabel = document.querySelector('#handNo');
    this.hero = game.players.find((p) => p.isHuman);
    const spots = LAYOUT[game.players.length].map((i) => SPOTS[i]);
    this.seats = game.players.map((p, i) => this.buildSeat(p, spots[i], i));
    this.dealer = el('div', 'dealer-btn', 'D');
    this.dealer.hidden = true;
    root.append(this.dealer);

    game.on('hand:start', (e) => this.onHandStart(e))
      .on('blind', (e) => this.onBlind(e))
      .on('deal', (e) => this.onDeal(e))
      .on('turn', (e) => this.onTurn(e))
      .on('action', (e) => this.onAction(e))
      .on('street:end', (e) => this.onStreetEnd(e))
      .on('board', (e) => this.onBoard(e))
      .on('reveal', (e) => this.reveal(e.players))
      .on('showdown', (e) => this.onShowdown(e))
      .on('award', (e) => this.onAward(e));
    this.sync();
  }

  ms(n) { return n / this.settings.speed; }
  wait(n) { return sleep(this.ms(n)); }

  buildSeat(player, spot, index) {
    const root = el('div', 'seat' + (player.isHuman ? ' hero' : ''));
    const hue = (index * 67 + 205) % 360;
    root.innerHTML = `<div class="hole"></div>
      <div class="plate">
        <div class="avatar" style="--hue:${hue}">${escapeHtml(player.name[0])}</div>
        <div class="who"><div class="name">${escapeHtml(player.name)}</div><div class="stack"></div></div>
        <div class="timer"><i></i></div>
      </div>
      <div class="badge" hidden></div>`;
    place(root, spot);
    const bet = el('div', 'betspot');
    place(bet, toward(spot, Math.abs(spot[0] - 50) < 10 ? 0.42 : 0.36));
    this.root.append(root, bet);
    return {
      player, spot, root, bet,
      hole: root.querySelector('.hole'), plate: root.querySelector('.plate'),
      stack: root.querySelector('.stack'), badge: root.querySelector('.badge'), timer: root.querySelector('.timer i'),
    };
  }

  // ---- drawing helpers -------------------------------------------------

  anim(node, frames, ms, fill = 'backwards') {
    const a = node.animate(frames, { duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)', fill });
    return Promise.race([a.finished.catch(() => {}), sleep(ms + 100)]);
  }

  /** Slide a node into its place from the centre of `fromNode`. */
  flyFrom(node, fromNode, ms, extra = '') {
    const [fx, fy] = middle(fromNode.getBoundingClientRect());
    const [tx, ty] = middle(node.getBoundingClientRect());
    return this.anim(node, [
      { transform: `translate(${fx - tx}px, ${fy - ty}px) ${extra}`, opacity: 0.4 },
      { transform: 'translate(0, 0)', opacity: 1 },
    ], this.ms(ms));
  }

  /** Slide a node away to the centre of `toNode`. */
  flyTo(node, toNode, ms) {
    const [fx, fy] = middle(node.getBoundingClientRect());
    const [tx, ty] = middle(toNode.getBoundingClientRect());
    return this.anim(node, [
      { transform: 'translate(0, 0)', opacity: 1 },
      { transform: `translate(${tx - fx}px, ${ty - fy}px) scale(.8)`, opacity: 0.3 },
    ], this.ms(ms), 'both');
  }

  badge(seat, text, kind = '') {
    seat.badge.hidden = !text;
    seat.badge.textContent = text;
    seat.badge.className = 'badge ' + kind;
  }

  sync() {
    for (const s of this.seats) {
      const p = s.player;
      s.stack.textContent = p.stack > 0 ? fmt(p.stack) : p.allIn && p.inHand ? 'All-in' : '0';
    }
    const total = this.game.potTotal();
    this.root.querySelector('#potTotal').textContent = total > 0 ? `Pot ${fmt(total)}` : '';
  }

  setPot(amount) { this.potChips.replaceChildren(...(amount > 0 ? [chipStack(amount)] : [])); }

  drawBet(seat, animate) {
    seat.bet.replaceChildren();
    if (seat.player.bet <= 0) return;
    const pile = chipPile(seat.player.bet);
    seat.bet.append(pile);
    if (animate) this.flyFrom(pile, seat.plate, 260);
  }

  updateHint() {
    const p = this.hero;
    let text = '—';
    if (p?.inHand && p.hole.length === 2) {
      text = this.game.board.length >= 3 ? evaluate([...p.hole, ...this.game.board]).name : describeHole(p.hole);
      if (p.folded) text += ' (folded)';
    }
    this.hint.textContent = text;
  }

  say(text) {
    this.banner.textContent = text;
    this.banner.classList.toggle('show', !!text);
  }

  // ---- game events -----------------------------------------------------

  onHandStart({ handNo, button }) {
    this.root.classList.remove('showdown');
    this.board.replaceChildren();
    this.setPot(0);
    this.say('');
    for (const s of this.seats) {
      s.hole.replaceChildren();
      s.bet.replaceChildren();
      s.root.className = 'seat' + (s.player.isHuman ? ' hero' : '') + (s.player.inHand ? '' : ' out');
      this.badge(s, '');
    }
    const spot = toward(this.seats[button].spot, 0.2);
    const side = Math.abs(spot[0] - 50) < 10 ? -9.5 : spot[0] < 50 ? 5 : -5;
    place(this.dealer, [spot[0] + side, spot[1] + (spot[1] > 50 ? -3 : 5)]);
    this.dealer.hidden = false;
    this.handLabel.textContent = `Hand #${handNo}`;
    this.sync();
    this.updateHint();
  }

  onBlind({ player }) {
    this.drawBet(this.seats[player.seat], true);
    this.sync();
    return this.wait(180);
  }

  async onDeal({ order }) {
    for (let round = 0; round < 2; round++) {
      for (const p of order) {
        const card = cardEl(null);
        this.seats[p.seat].hole.append(card);
        this.flyFrom(card, this.deck, 300, 'rotate(160deg) scale(.7)');
        await this.wait(95);
      }
    }
    await this.wait(300);
    if (this.hero?.inHand) {
      const mine = this.seats[this.hero.seat].hole.children;
      this.hero.hole.forEach((code, i) => showCard(mine[i], code));
    }
    this.updateHint();
    await this.wait(350);
  }

  onTurn({ player }) {
    for (const s of this.seats) s.root.classList.toggle('acting', s.player === player);
    const seat = this.seats[player.seat];
    seat.timer.getAnimations().forEach((a) => a.cancel());
    seat.timer.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: player.isHuman ? 30000 : this.ms(1600), fill: 'forwards' });
  }

  async onAction({ player, type, amount, to, allIn }) {
    const seat = this.seats[player.seat];
    seat.root.classList.remove('acting');
    const text = allIn ? `All-in ${fmt(to)}`
      : { fold: 'Fold', check: 'Check', call: `Call ${fmt(amount)}`, bet: `Bet ${fmt(to)}`, raise: `Raise to ${fmt(to)}` }[type];
    this.badge(seat, text, allIn ? 'allin' : type);
    if (type === 'fold') {
      seat.root.classList.add('folded');
      if (!player.isHuman) {
        const cards = [...seat.hole.children];
        Promise.all(cards.map((c) => this.flyTo(c, this.deck, 320))).then(() => cards.forEach((c) => c.remove()));
      }
      this.updateHint();
    } else if (amount > 0) {
      this.drawBet(seat, true);
    }
    this.sync();
    await this.wait(420);
  }

  async onStreetEnd({ refund }) {
    for (const s of this.seats) s.root.classList.remove('acting');
    if (refund) this.drawBet(this.seats[refund.player.seat], false);
    const piles = this.seats.map((s) => s.bet.firstElementChild).filter(Boolean);
    if (piles.length) {
      await this.wait(250);
      await Promise.all(piles.map((p) => this.flyTo(p, this.pot, 380)));
      for (const s of this.seats) s.bet.replaceChildren();
    }
    this.setPot(this.game.potTotal());
    for (const s of this.seats) if (!s.player.folded && !s.player.allIn) this.badge(s, '');
    this.sync();
    await this.wait(150);
  }

  async onBoard({ cards }) {
    const nodes = cards.map((code) => cardEl(code, { faceDown: true }));
    for (const node of nodes) {
      this.board.append(node);
      this.flyFrom(node, this.deck, 320, 'scale(.7)');
      await this.wait(130);
    }
    await this.wait(260);
    for (const node of nodes) { node.classList.remove('face-down'); await this.wait(140); }
    this.updateHint();
    await this.wait(650);
  }

  async reveal(players) {
    for (const p of players) {
      const seat = this.seats[p.seat];
      seat.root.classList.add('revealed');
      p.hole.forEach((code, i) => seat.hole.children[i] && showCard(seat.hole.children[i], code));
    }
    await this.wait(800);
  }

  async onShowdown({ hands }) {
    await this.reveal(hands.map((h) => h.player));
    for (const h of hands) this.badge(this.seats[h.player.seat], h.hand.name, 'hand');
    await this.wait(700);
  }

  async onAward({ pots, uncontested }) {
    let remaining = pots.reduce((t, p) => t + p.amount, 0);
    this.root.querySelector('#potTotal').textContent = '';
    for (const [i, pot] of pots.entries()) {
      const names = pot.winners.map((w) => w.player.name);
      const label = pots.length === 1 ? '' : i === 0 ? ' (main pot)' : ` (side pot ${i})`;
      const verb = names.length > 1 ? 'split' : names[0] === 'You' ? 'win' : 'wins';
      const hand = pot.winners[0].hand;
      this.say(`${names.join(' and ')} ${verb} ${fmt(pot.amount)}${hand ? ` with ${hand.name}` : ''}${label}`);

      this.root.querySelectorAll('.card.hl').forEach((c) => c.classList.remove('hl'));
      this.root.classList.toggle('showdown', !uncontested);
      for (const s of this.seats) s.root.classList.remove('winner');
      const flights = [];
      for (const w of pot.winners) {
        const seat = this.seats[w.player.seat];
        seat.root.classList.add('winner');
        if (w.hand) {
          for (const c of [...this.board.children, ...seat.hole.children]) {
            if (w.hand.cards.includes(c.dataset.card)) c.classList.add('hl');
          }
        }
        const pile = chipPile(w.amount);
        pile.classList.add('floating');
        this.pot.append(pile);
        flights.push(this.flyTo(pile, seat.plate, 600).then(() => pile.remove()));
      }
      remaining -= pot.amount;
      this.setPot(remaining);
      await Promise.all(flights);
      this.sync();
      await this.wait(uncontested ? 1100 : 2300);
    }
  }
}
