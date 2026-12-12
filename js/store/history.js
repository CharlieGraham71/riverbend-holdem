import { fmt, pretty } from '../util.js';

const cards = (list) => `[${list.map(pretty).join(' ')}]`;

/**
 * Writes a text record of every hand by listening to game events.
 * `storage` is anything with getItem/setItem (localStorage), or null to keep it in memory.
 */
export class HandHistory {
  constructor(storage = null, key = 'riverbend.history.v1', limit = 60) {
    this.storage = storage;
    this.key = key;
    this.limit = limit;
    this.onChange = () => {};
    this.hands = [];
    try { this.hands = JSON.parse(storage?.getItem(key) || '[]') || []; } catch { this.hands = []; }
  }

  attach(game, heroId) {
    let lines = [];
    let street = '';
    const header = (name, shown) => lines.push(`*** ${name} ***${shown ? ' ' + shown : ''}`);
    game.on('*', (type, e) => {
      switch (type) {
        case 'hand:start':
          lines = [`Hand #${e.handNo} · No-Limit Hold'em (${fmt(game.sb)}/${fmt(game.bb)})`];
          street = 'preflop';
          for (const p of e.players) {
            if (p.inHand) lines.push(`Seat ${p.seat + 1}: ${p.name} (${fmt(p.startStack)})${p.seat === e.button ? ' [button]' : ''}`);
          }
          break;
        case 'blind':
          lines.push(`${e.player.name} posts ${e.kind} ${fmt(e.amount)}`);
          break;
        case 'deal': {
          header('HOLE CARDS');
          const hero = game.players[heroId];
          if (hero.inHand) lines.push(`Dealt to ${hero.name} ${cards(hero.hole)}`);
          break;
        }
        case 'action': {
          const n = e.player.name, tail = e.allIn ? ' and is all-in' : '';
          if (e.type === 'fold') lines.push(`${n} folds`);
          else if (e.type === 'check') lines.push(`${n} checks`);
          else if (e.type === 'call') lines.push(`${n} calls ${fmt(e.amount)}${tail}`);
          else if (e.type === 'bet') lines.push(`${n} bets ${fmt(e.to)}${tail}`);
          else lines.push(`${n} raises to ${fmt(e.to)}${tail}`);
          break;
        }
        case 'street:end':
          if (e.refund) lines.push(`Uncalled bet of ${fmt(e.refund.amount)} returned to ${e.refund.player.name}`);
          break;
        case 'board':
          street = e.street;
          header(e.street.toUpperCase(), cards(e.board));
          break;
        case 'showdown':
          header('SHOWDOWN');
          for (const h of e.hands) lines.push(`${h.player.name} shows ${cards(h.player.hole)} · ${h.hand.name}`);
          break;
        case 'award':
          e.pots.forEach((pot, i) => {
            const label = e.pots.length === 1 ? 'the pot' : i === 0 ? 'the main pot' : `side pot ${i}`;
            for (const w of pot.winners) {
              lines.push(`${w.player.name} wins ${fmt(w.amount)} from ${label}${w.hand ? ` with ${w.hand.name}` : ''}`);
            }
          });
          break;
        case 'hand:end': {
          const hero = game.players[heroId];
          const mine = e.deltas.find((x) => x.player.id === heroId);
          this.hands.unshift({
            handNo: e.handNo, time: Date.now(), lines, board: e.board, lastStreet: street,
            heroCards: mine ? [...hero.hole] : [], heroDelta: mine ? mine.delta : 0,
            pot: e.pots.reduce((t, p) => t + p.amount, 0),
            winners: [...new Set(e.pots.flatMap((p) => p.winners.map((w) => w.player.name)))],
          });
          this.hands.length = Math.min(this.hands.length, this.limit);
          this.save();
          break;
        }
      }
    });
    return this;
  }

  clear() { this.hands = []; this.save(); }

  save() {
    try { this.storage?.setItem(this.key, JSON.stringify(this.hands)); } catch { /* storage full or blocked */ }
    this.onChange();
  }
}
