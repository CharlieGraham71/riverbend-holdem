const EMPTY = () => ({
  hands: 0, won: 0, vpip: 0, pfr: 0, sawFlop: 0, showdowns: 0, showdownsWon: 0,
  actions: { fold: 0, check: 0, call: 0, bet: 0, raise: 0 },
  net: 0, biggestPot: 0, bestHand: null, bankroll: [0],
});

/**
 * Tracks one player's statistics across hands by listening to game events.
 * `storage` is anything with getItem/setItem (localStorage), or null to keep it in memory.
 */
export class StatsTracker {
  constructor(storage = null, key = 'riverbend.stats.v1') {
    this.storage = storage;
    this.key = key;
    this.onChange = () => {};
    this.data = EMPTY();
    try {
      const saved = JSON.parse(storage?.getItem(key) || 'null');
      if (saved) this.data = { ...EMPTY(), ...saved, actions: { ...EMPTY().actions, ...saved.actions } };
    } catch { /* corrupt or unavailable storage: start fresh */ }
  }

  attach(game, heroId) {
    const d = () => this.data;
    let hand = {};
    game.on('hand:start', () => { hand = { vpip: false, pfr: false, sawFlop: false, showdown: false }; });
    game.on('action', ({ player, type, street }) => {
      if (player.id !== heroId) return;
      d().actions[type] = (d().actions[type] || 0) + 1;
      if (street === 'preflop' && type !== 'fold' && type !== 'check') hand.vpip = true;
      if (street === 'preflop' && type === 'raise') hand.pfr = true;
    });
    game.on('board', ({ street }) => {
      const hero = game.players[heroId];
      if (street === 'flop' && hero.inHand && !hero.folded) hand.sawFlop = true;
    });
    game.on('showdown', ({ hands }) => {
      const mine = hands.find((h) => h.player.id === heroId);
      if (!mine) return;
      hand.showdown = true;
      if (!d().bestHand || mine.hand.score > d().bestHand.score) d().bestHand = { score: mine.hand.score, name: mine.hand.name };
    });
    game.on('hand:end', ({ pots, deltas }) => {
      const mine = deltas.find((x) => x.player.id === heroId);
      if (!mine) return;
      const s = d();
      const winnings = pots.flatMap((p) => p.winners).filter((w) => w.player.id === heroId).reduce((t, w) => t + w.amount, 0);
      s.hands++;
      if (hand.vpip) s.vpip++;
      if (hand.pfr) s.pfr++;
      if (hand.sawFlop) s.sawFlop++;
      if (hand.showdown) s.showdowns++;
      if (winnings > 0) {
        s.won++;
        if (hand.showdown) s.showdownsWon++;
        s.biggestPot = Math.max(s.biggestPot, winnings);
      }
      s.net += mine.delta;
      s.bankroll.push(s.net);
      if (s.bankroll.length > 300) s.bankroll.shift();
      this.save();
    });
    return this;
  }

  /** Figures ready for display. Percentages are 0-100, or null when there is nothing to divide by. */
  summary() {
    const s = this.data;
    const pct = (a, b) => (b ? (100 * a) / b : null);
    const a = s.actions;
    return {
      hands: s.hands, net: s.net, biggestPot: s.biggestPot, bestHand: s.bestHand?.name || null, bankroll: s.bankroll,
      winRate: pct(s.won, s.hands), vpip: pct(s.vpip, s.hands), pfr: pct(s.pfr, s.hands),
      sawFlop: pct(s.sawFlop, s.hands), wtsd: pct(s.showdowns, s.sawFlop), wsd: pct(s.showdownsWon, s.showdowns),
      aggression: a.call ? (a.bet + a.raise) / a.call : null,
    };
  }

  reset() { this.data = EMPTY(); this.save(); }

  save() {
    try { this.storage?.setItem(this.key, JSON.stringify(this.data)); } catch { /* storage full or blocked */ }
    this.onChange();
  }
}
