import { makeDeck, shuffle } from './deck.js';
import { evaluate } from './evaluator.js';

/**
 * Split the money committed in a hand into a main pot and side pots.
 * `players` need { total, folded }. Returns [{ amount, eligible: [player] }].
 */
export function buildPots(players) {
  const live = players.filter((p) => !p.folded);
  const levels = [...new Set(live.map((p) => p.total))].sort((a, b) => a - b);
  const pots = [];
  let prev = 0;
  for (const level of levels) {
    const amount = players.reduce((s, p) => s + Math.max(0, Math.min(p.total, level) - prev), 0);
    if (amount > 0) pots.push({ amount, eligible: live.filter((p) => p.total >= level) });
    prev = level;
  }
  const extra = players.reduce((s, p) => s + Math.max(0, p.total - prev), 0);
  if (extra && pots.length) pots[pots.length - 1].amount += extra;
  return pots;
}

/**
 * No-Limit Texas Hold'em rules engine. It has no knowledge of the screen:
 * it announces what happens through events and asks `decide` for each action.
 *
 * Events (listeners are awaited in order, so a listener can hold the game
 * while an animation plays): hand:start, blind, deal, turn, action,
 * street:end, board, reveal, showdown, award, hand:end.
 */
export class Game {
  constructor({ players, smallBlind = 10, bigBlind = 20, rnd } = {}) {
    this.players = players.map((p, i) => ({
      id: i, seat: i, name: p.name, isHuman: !!p.isHuman, style: p.style || {}, stack: p.stack,
      hole: [], folded: true, inHand: false, allIn: false, bet: 0, total: 0, acted: false, canRaise: true, startStack: p.stack,
    }));
    this.sb = smallBlind;
    this.bb = bigBlind;
    this.rnd = rnd;
    this.button = -1;
    this.handNo = 0;
    this.board = [];
    this.street = 'idle';
    this.currentBet = 0;
    this.minRaise = bigBlind;
    this.listeners = new Map();
    /** Replace with: async (player, view) => ({ type: 'fold'|'check'|'call'|'raise', to }) */
    this.decide = async () => ({ type: 'fold' });
  }

  on(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
    return this;
  }

  async emit(type, data = {}) {
    for (const fn of this.listeners.get(type) || []) await fn(data);
    for (const fn of this.listeners.get('*') || []) await fn(type, data);
  }

  live() { return this.players.filter((p) => p.inHand && !p.folded); }
  potTotal() { return this.players.reduce((s, p) => s + p.total, 0); }

  nextSeat(from, pred) {
    const n = this.players.length;
    for (let i = 1; i <= n; i++) {
      const p = this.players[(from + i + n) % n];
      if (pred(p)) return p.seat;
    }
    return -1;
  }

  put(p, amount) {
    const paid = Math.min(amount, p.stack);
    p.stack -= paid; p.bet += paid; p.total += paid;
    if (p.stack === 0) p.allIn = true;
    return paid;
  }

  legal(p) {
    const owed = Math.max(this.currentBet - p.bet, 0);
    const maxTo = p.bet + p.stack;
    const responders = this.live().filter((o) => o !== p && !o.allIn);
    return {
      toCall: Math.min(owed, p.stack),
      canCheck: owed === 0,
      canRaise: p.canRaise && responders.length > 0 && maxTo > this.currentBet,
      minTo: Math.min(this.currentBet + this.minRaise, maxTo),
      maxTo,
    };
  }

  view(p, legal) {
    return {
      ...legal, me: p, hole: p.hole, board: [...this.board], street: this.street,
      pot: this.potTotal(), currentBet: this.currentBet, bb: this.bb,
      players: this.players, opponents: this.live().length - 1,
    };
  }

  sanitize(legal, a) {
    let type = a?.type;
    if (type === 'bet') type = 'raise';
    if (type === 'raise' && !legal.canRaise) type = 'call';
    if (type === 'raise') {
      const to = Math.round(Number(a.to));
      return { type, to: Math.min(Math.max(Number.isFinite(to) ? to : legal.minTo, legal.minTo), legal.maxTo) };
    }
    if (type === 'call') return legal.canCheck ? { type: 'check' } : { type: 'call' };
    if (type === 'check' && legal.canCheck) return { type: 'check' };
    return legal.canCheck ? { type: 'check' } : { type: 'fold' };
  }

  async act(p, a) {
    let type = a.type, amount = 0;
    if (type === 'fold') {
      p.folded = true;
    } else if (type === 'call') {
      amount = this.put(p, this.currentBet - p.bet);
    } else if (type === 'raise') {
      if (this.currentBet === 0) type = 'bet';
      const size = a.to - this.currentBet;
      amount = this.put(p, a.to - p.bet);
      if (size >= this.minRaise) {
        // A full raise reopens the betting; a short all-in does not.
        this.minRaise = size;
        for (const o of this.players) if (o !== p) o.canRaise = true;
      }
      this.currentBet = a.to;
    }
    p.acted = true;
    p.canRaise = false;
    await this.emit('action', { player: p, type, amount, to: p.bet, allIn: p.allIn, street: this.street });
  }

  async bettingRound(startSeat) {
    const P = this.players, n = P.length;
    for (const p of P) { p.acted = false; p.canRaise = true; }
    let seat = startSeat;
    while (this.live().length > 1) {
      let next = null;
      for (let i = 0; i < n && !next; i++) {
        const p = P[(seat + i) % n];
        if (p.inHand && !p.folded && !p.allIn && (!p.acted || p.bet < this.currentBet)) next = p;
      }
      if (!next) break;
      const able = this.live().filter((p) => !p.allIn);
      if (able.length === 1 && next.bet >= this.currentBet) break; // nobody left to bet against
      const legal = this.legal(next);
      await this.emit('turn', { player: next, legal });
      const action = this.sanitize(legal, await this.decide(next, this.view(next, legal)));
      await this.act(next, action);
      seat = (next.seat + 1) % n;
    }
    await this.endStreet();
  }

  async endStreet() {
    const inHand = this.players.filter((p) => p.inHand).sort((a, b) => b.bet - a.bet);
    let refund = null;
    if (inHand.length > 1 && inHand[0].bet > inHand[1].bet) {
      // Return the part of a bet nobody could call.
      const top = inHand[0], amount = top.bet - inHand[1].bet;
      top.bet -= amount; top.total -= amount; top.stack += amount; top.allIn = false;
      refund = { player: top, amount };
    }
    for (const p of this.players) p.bet = 0;
    this.currentBet = 0;
    this.minRaise = this.bb;
    await this.emit('street:end', { refund, pot: this.potTotal() });
  }

  /** Play one complete hand. Returns the hand summary, or null if fewer than two players have chips. */
  async playHand() {
    const P = this.players;
    if (P.filter((p) => p.stack > 0).length < 2) return null;
    this.handNo++;
    for (const p of P) {
      Object.assign(p, {
        hole: [], inHand: p.stack > 0, folded: p.stack <= 0, allIn: false,
        bet: 0, total: 0, acted: false, canRaise: true, startStack: p.stack,
      });
    }
    const inHand = (p) => p.inHand;
    const count = P.filter(inHand).length;
    this.board = [];
    this.deck = shuffle(makeDeck(), this.rnd);
    this.button = this.nextSeat(this.button, inHand);
    const sbSeat = count === 2 ? this.button : this.nextSeat(this.button, inHand);
    const bbSeat = this.nextSeat(sbSeat, inHand);
    this.street = 'preflop';
    this.currentBet = 0;
    this.minRaise = this.bb;
    let revealed = false;

    await this.emit('hand:start', { handNo: this.handNo, button: this.button, sbSeat, bbSeat, players: P });
    for (const [seat, size, kind] of [[sbSeat, this.sb, 'small blind'], [bbSeat, this.bb, 'big blind']]) {
      const amount = this.put(P[seat], size);
      await this.emit('blind', { player: P[seat], amount, kind });
    }
    this.currentBet = this.bb;

    const order = [];
    for (let s = this.button, i = 0; i < count; i++) { s = this.nextSeat(s, inHand); order.push(P[s]); }
    for (let round = 0; round < 2; round++) for (const p of order) p.hole.push(this.deck.pop());
    await this.emit('deal', { order });

    await this.bettingRound(this.nextSeat(bbSeat, inHand));

    for (const [street, n] of [['flop', 3], ['turn', 1], ['river', 1]]) {
      if (this.live().length < 2) break;
      const able = this.live().filter((p) => !p.allIn).length;
      if (able < 2 && !revealed) {
        revealed = true;
        await this.emit('reveal', { players: this.live() });
      }
      this.street = street;
      this.deck.pop(); // burn card
      const cards = [];
      for (let i = 0; i < n; i++) cards.push(this.deck.pop());
      this.board.push(...cards);
      await this.emit('board', { street, cards, board: [...this.board] });
      if (able >= 2) await this.bettingRound(this.nextSeat(this.button, (p) => p.inHand && !p.folded && !p.allIn));
    }

    const live = this.live();
    const uncontested = live.length === 1;
    let pots;
    if (uncontested) {
      const amount = this.potTotal();
      pots = [{ amount, eligible: live, winners: [{ player: live[0], amount, hand: null }] }];
    } else {
      const hands = new Map(live.map((p) => [p, evaluate([...p.hole, ...this.board])]));
      await this.emit('showdown', { hands: live.map((p) => ({ player: p, hand: hands.get(p) })) });
      const n = P.length;
      const fromButton = (p) => (p.seat - this.button - 1 + n) % n;
      pots = buildPots(P.filter(inHand));
      for (const pot of pots) {
        const best = Math.max(...pot.eligible.map((p) => hands.get(p).score));
        const winners = pot.eligible.filter((p) => hands.get(p).score === best).sort((a, b) => fromButton(a) - fromButton(b));
        const share = Math.floor(pot.amount / winners.length);
        let odd = pot.amount - share * winners.length; // odd chips go to the first seats left of the button
        pot.winners = winners.map((p) => ({ player: p, amount: share + (odd-- > 0 ? 1 : 0), hand: hands.get(p) }));
      }
    }
    for (const pot of pots) for (const w of pot.winners) w.player.stack += w.amount;
    for (const p of P) p.total = 0;
    await this.emit('award', { pots, uncontested });

    this.street = 'idle';
    const summary = {
      handNo: this.handNo, board: [...this.board], pots, uncontested,
      deltas: P.filter(inHand).map((p) => ({ player: p, delta: p.stack - p.startStack })),
    };
    await this.emit('hand:end', summary);
    return summary;
  }
}
