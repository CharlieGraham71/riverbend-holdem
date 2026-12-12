// Cards are two-character strings: rank + suit, e.g. "As", "Td", "7h".
export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';

export const rankOf = (card) => RANKS.indexOf(card[0]) + 2; // 2..14
export const suitOf = (card) => card[1];

export function makeDeck() {
  const deck = [];
  for (const s of SUITS) for (const r of RANKS) deck.push(r + s);
  return deck;
}

/** Unbiased integer in [0, n) from the platform's cryptographic generator. */
export function randomInt(n) {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
}

/** Fisher-Yates shuffle, in place. `rnd(n)` must return an integer in [0, n). */
export function shuffle(deck, rnd = randomInt) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
