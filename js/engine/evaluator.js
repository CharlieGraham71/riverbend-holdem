import { rankOf, suitOf } from './deck.js';

// Hand categories, weakest to strongest.
export const HIGH = 0, PAIR = 1, TWO_PAIR = 2, TRIPS = 3, STRAIGHT = 4,
  FLUSH = 5, FULL_HOUSE = 6, QUADS = 7, STRAIGHT_FLUSH = 8;

const ONE = [, , 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'];
const MANY = [, , 'Twos', 'Threes', 'Fours', 'Fives', 'Sixes', 'Sevens', 'Eights', 'Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces'];
const BASE = 15;

function describe(cat, t) {
  switch (cat) {
    case STRAIGHT_FLUSH: return t[0] === 14 ? 'Royal Flush' : `Straight Flush, ${ONE[t[0]]} high`;
    case QUADS: return `Four of a Kind, ${MANY[t[0]]}`;
    case FULL_HOUSE: return `Full House, ${MANY[t[0]]} full of ${MANY[t[1]]}`;
    case FLUSH: return `Flush, ${ONE[t[0]]} high`;
    case STRAIGHT: return `Straight, ${ONE[t[0]]} high`;
    case TRIPS: return `Three of a Kind, ${MANY[t[0]]}`;
    case TWO_PAIR: return `Two Pair, ${MANY[t[0]]} and ${MANY[t[1]]}`;
    case PAIR: return `Pair of ${MANY[t[0]]}`;
    default: return `${ONE[t[0]]} high`;
  }
}

function findStraight(cards) {
  const byRank = new Map();
  for (const c of cards) if (!byRank.has(rankOf(c))) byRank.set(rankOf(c), c);
  if (byRank.has(14)) byRank.set(1, byRank.get(14)); // ace plays low
  for (let high = 14; high >= 5; high--) {
    const run = [];
    for (let r = high; r > high - 5 && byRank.has(r); r--) run.push(byRank.get(r));
    if (run.length === 5) return [high, run];
  }
  return null;
}

/**
 * Best five-card hand from 5 to 7 cards.
 * Returns { cat, score, tiebreak, cards, name }; a higher score wins, equal scores tie.
 */
export function evaluate(cards) {
  const byRank = Array.from({ length: 15 }, () => []);
  const bySuit = { s: [], h: [], d: [], c: [] };
  for (const c of cards) { byRank[rankOf(c)].push(c); bySuit[suitOf(c)].push(c); }
  const desc = (a, b) => rankOf(b) - rankOf(a);
  const sorted = [...cards].sort(desc);
  const ranksWith = (n) => { const out = []; for (let r = 14; r >= 2; r--) if (byRank[r].length >= n) out.push(r); return out; };
  const kickers = (exclude, n) => sorted.filter((c) => !exclude.includes(rankOf(c))).slice(0, n);
  const make = (cat, tiebreak, best) => ({
    cat, tiebreak, cards: best,
    score: tiebreak.reduce((s, v) => s * BASE + v, cat) * BASE ** (5 - tiebreak.length),
    get name() { return describe(cat, tiebreak); },
  });

  const flush = Object.values(bySuit).find((a) => a.length >= 5)?.sort(desc);
  if (flush) {
    const sf = findStraight(flush);
    if (sf) return make(STRAIGHT_FLUSH, [sf[0]], sf[1]);
  }
  const quads = ranksWith(4);
  if (quads.length) {
    const k = kickers([quads[0]], 1);
    return make(QUADS, [quads[0], ...k.map(rankOf)], [...byRank[quads[0]], ...k]);
  }
  const trips = ranksWith(3);
  const pairs = ranksWith(2);
  if (trips.length) {
    const p = pairs.find((r) => r !== trips[0]);
    if (p) return make(FULL_HOUSE, [trips[0], p], [...byRank[trips[0]].slice(0, 3), ...byRank[p].slice(0, 2)]);
  }
  if (flush) { const b = flush.slice(0, 5); return make(FLUSH, b.map(rankOf), b); }
  const st = findStraight(sorted);
  if (st) return make(STRAIGHT, [st[0]], st[1]);
  if (trips.length) {
    const k = kickers([trips[0]], 2);
    return make(TRIPS, [trips[0], ...k.map(rankOf)], [...byRank[trips[0]], ...k]);
  }
  if (pairs.length >= 2) {
    const [a, b] = pairs;
    const k = kickers([a, b], 1);
    return make(TWO_PAIR, [a, b, ...k.map(rankOf)], [...byRank[a], ...byRank[b], ...k]);
  }
  if (pairs.length) {
    const k = kickers([pairs[0]], 3);
    return make(PAIR, [pairs[0], ...k.map(rankOf)], [...byRank[pairs[0]], ...k]);
  }
  const b = sorted.slice(0, 5);
  return make(HIGH, b.map(rankOf), b);
}

/** Plain-English name for two hole cards, e.g. "Pocket Aces" or "Ace-King suited". */
export function describeHole(hole) {
  const [a, b] = [...hole].sort((x, y) => rankOf(y) - rankOf(x));
  if (rankOf(a) === rankOf(b)) return `Pocket ${MANY[rankOf(a)]}`;
  return `${ONE[rankOf(a)]}-${ONE[rankOf(b)]} ${suitOf(a) === suitOf(b) ? 'suited' : 'offsuit'}`;
}
