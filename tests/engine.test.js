import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../js/engine/evaluator.js';
import { Game, buildPots } from '../js/engine/game.js';
import { botDecide, estimateEquity } from '../js/ai/bot.js';
import { StatsTracker } from '../js/store/stats.js';
import { HandHistory } from '../js/store/history.js';

const h = (s) => s.split(' ');

test('hand categories rank in the right order', () => {
  const ladder = [
    'Ah Kd 9c 7s 4h 3d 2c',  // high card
    'Ah Ad 9c 7s 4h 3d 2c',  // pair
    'Ah Ad 9c 9s 4h 3d 2c',  // two pair
    'Ah Ad Ac 7s 4h 3d 2c',  // trips
    'Ah Kd Qc Js Th 3d 2c',  // straight
    'Ah Kh 9h 7h 4h 3d 2c',  // flush
    'Ah Ad Ac 7s 7h 3d 2c',  // full house
    'Ah Ad Ac As 7h 3d 2c',  // quads
    '9h 8h 7h 6h 5h Ad Ac',  // straight flush
  ].map((s) => evaluate(h(s)));
  ladder.forEach((hand, i) => assert.equal(hand.cat, i));
  for (let i = 1; i < ladder.length; i++) assert.ok(ladder[i].score > ladder[i - 1].score);
});

test('edge cases: wheel, kickers, ties, best five from seven', () => {
  const wheel = evaluate(h('Ah 2d 3c 4s 5h Kd Kc'));
  assert.equal(wheel.name, 'Straight, Five high');
  assert.ok(evaluate(h('2h 3d 4c 5s 6h Kd Kc')).score > wheel.score);
  assert.ok(evaluate(h('Ah Ad Kc 7s 4h 3d 2c')).score > evaluate(h('As Ac Qc 7d 4s 3h 2d')).score);
  assert.equal(evaluate(h('Ah Kd Qc Js Th 3d 2c')).score, evaluate(h('As Kc Qd Jh Tc 4d 4c')).score);
  assert.equal(evaluate(h('Ah Kh Qh Jh Th 3d 2c')).name, 'Royal Flush');
  assert.equal(evaluate(h('Kh Kd Kc 7s 7h 7d 2c')).name, 'Full House, Kings full of Sevens');
  assert.equal(evaluate(h('Kh Kd Qc Qs 7h 7d Ac')).name, 'Two Pair, Kings and Queens');
  assert.equal(evaluate(h('Kh Kd Qc Qs 7h 7d Ac')).cards.length, 5);
});

test('side pots are split by how much each player could cover', () => {
  const a = { name: 'a', total: 100, folded: false };
  const b = { name: 'b', total: 300, folded: false };
  const c = { name: 'c', total: 300, folded: false };
  const d = { name: 'd', total: 40, folded: true };
  const pots = buildPots([a, b, c, d]);
  assert.deepEqual(pots.map((p) => p.amount), [340, 400]);
  assert.deepEqual(pots.map((p) => p.eligible.map((x) => x.name)), [['a', 'b', 'c'], ['b', 'c']]);
});

test('equity estimates are sensible', () => {
  assert.ok(estimateEquity(h('As Ah'), [], 1, 600) > 0.78);
  assert.ok(estimateEquity(h('7c 2d'), [], 1, 600) < 0.42);
});

function table(n = 6, stack = 2000) {
  return new Game({ players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, stack })) });
}

test('chips are conserved over hundreds of hands of random play', async () => {
  const game = table();
  const total = 6 * 2000;
  game.decide = async (p, v) => {
    const r = Math.random();
    if (v.canRaise && r < 0.3) return { type: 'raise', to: v.minTo + Math.floor(Math.random() * (v.maxTo - v.minTo + 1)) };
    if (r < 0.75) return { type: 'call' };
    return { type: 'fold' };
  };
  game.on('action', ({ player }) => assert.ok(player.stack >= 0));
  for (let i = 0; i < 400; i++) {
    for (const p of game.players) if (p.stack === 0) p.stack = 2000; // rebuy
    const before = game.players.reduce((s, p) => s + p.stack, 0);
    const result = await game.playHand();
    assert.ok(result);
    assert.equal(game.players.reduce((s, p) => s + p.stack, 0), before);
    assert.equal(result.deltas.reduce((s, x) => s + x.delta, 0), 0);
    assert.ok(before >= total);
  }
});

test('bots play complete hands, and stats and history record them', async () => {
  const game = table(6);
  game.decide = async (p, v) => botDecide(v, p.style);
  const stats = new StatsTracker().attach(game, 0);
  const history = new HandHistory().attach(game, 0);
  for (let i = 0; i < 60; i++) {
    for (const p of game.players) if (p.stack === 0) p.stack = 2000;
    await game.playHand();
  }
  const s = stats.summary();
  assert.equal(s.hands, 60);
  assert.equal(s.bankroll.length, 61);
  assert.ok(s.vpip >= 0 && s.vpip <= 100);
  assert.equal(history.hands.length, 60);
  assert.match(history.hands[0].lines[0], /^Hand #60/);
  assert.ok(history.hands.every((x) => x.lines.some((l) => / wins /.test(l))));
});

test('heads-up: the button posts the small blind and acts first before the flop', async () => {
  const game = table(2);
  const seen = [];
  game.on('blind', (e) => seen.push([e.kind, e.player.seat]));
  let first = null;
  game.decide = async (p) => { first ??= p.seat; return { type: 'fold' }; };
  await game.playHand();
  assert.deepEqual(seen, [['small blind', game.button], ['big blind', 1 - game.button]]);
  assert.equal(first, game.button);
});
