import { makeDeck } from '../engine/deck.js';
import { evaluate } from '../engine/evaluator.js';

/** Chance of winning (ties count as a share) against `nOpp` random hands, by simulation. */
export function estimateEquity(hole, board, nOpp, iterations = 250) {
  const known = new Set([...hole, ...board]);
  const deck = makeDeck().filter((c) => !known.has(c));
  const need = 5 - board.length;
  const draw = need + 2 * nOpp;
  let wins = 0;
  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < draw; i++) {
      const j = i + Math.floor(Math.random() * (deck.length - i));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const full = board.concat(deck.slice(0, need));
    const mine = evaluate(hole.concat(full)).score;
    let ties = 0, lost = false;
    for (let o = 0; o < nOpp && !lost; o++) {
      const theirs = evaluate([deck[need + 2 * o], deck[need + 2 * o + 1], ...full]).score;
      if (theirs > mine) lost = true;
      else if (theirs === mine) ties++;
    }
    if (!lost) wins += 1 / (ties + 1);
  }
  return wins / iterations;
}

/**
 * Choose an action from a game view.
 * style: { aggression, looseness, bluff }, each between 0 and 1.
 */
export function botDecide(view, style = {}) {
  const { aggression = 0.5, looseness = 0.5, bluff = 0.08 } = style;
  const { me, pot, toCall, canRaise, minTo, maxTo, currentBet, bb, street } = view;
  const preflop = street === 'preflop';
  const rand = Math.random;

  // Before the flop, measure against the players who have shown interest, not the whole table.
  const interested = view.players.filter((p) => p !== me && p.inHand && !p.folded && p.bet > bb).length;
  const nOpp = Math.max(1, Math.min(preflop ? interested : view.opponents, 3));
  const equity = estimateEquity(view.hole, view.board, nOpp);
  const fair = 1 / (nOpp + 1);
  const valueAt = fair + (1 - fair) * 0.25 - looseness * 0.08;
  const strongAt = fair + (1 - fair) * 0.5;

  const sized = (to) => {
    let t = Math.round(to / 5) * 5;
    t = Math.min(Math.max(t, minTo), maxTo);
    if (t > maxTo * 0.7) t = maxTo; // close to all-in anyway
    return { type: 'raise', to: t };
  };
  const raise = () => {
    if (preflop) {
      const limpers = view.players.filter((p) => p !== me && p.inHand && !p.folded && p.bet === bb).length;
      return sized(currentBet <= bb ? bb * (2.5 + Math.max(0, limpers - 1)) : currentBet * 3);
    }
    if (currentBet === 0) return sized(pot * (0.45 + rand() * 0.4));
    return sized(currentBet + (pot + toCall) * (0.6 + rand() * 0.3));
  };

  if (toCall === 0) {
    if (!canRaise) return { type: 'check' };
    if (equity > strongAt && rand() < 0.85) return raise();
    if (equity > valueAt && rand() < 0.35 + aggression * 0.5) return raise();
    if (!preflop && rand() < bluff) return raise();
    return { type: 'check' };
  }

  const potOdds = toCall / (pot + toCall);
  const pressure = toCall / (toCall + me.stack); // share of the remaining stack at risk
  const need = potOdds + 0.04 + pressure * 0.22 - looseness * 0.05 + (preflop ? 0.12 : 0);
  if (canRaise) {
    if (equity > strongAt && rand() < 0.5 + aggression * 0.4) return raise();
    if (equity > valueAt + 0.06 && pressure < 0.4 && rand() < aggression * (preflop ? 0.8 : 0.35)) return raise();
  }
  if (equity >= need) return { type: 'call' };
  if (canRaise && pressure < 0.15 && rand() < bluff * 0.5) return raise();
  return { type: 'fold' };
}
