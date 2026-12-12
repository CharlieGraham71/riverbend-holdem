import { el } from '../util.js';

// Card faces are drawn as SVG on a 250 x 350 grid. Suit shapes and the back
// pattern are defined once in index.html (<symbol id="suit-s"> and friends).
const L = 82, C = 125, R = 168;
const PIPS = {
  2: [[C, 80], [C, 270]],
  3: [[C, 80], [C, 175], [C, 270]],
  4: [[L, 80], [R, 80], [L, 270], [R, 270]],
  5: [[L, 80], [R, 80], [C, 175], [L, 270], [R, 270]],
  6: [[L, 80], [R, 80], [L, 175], [R, 175], [L, 270], [R, 270]],
  7: [[L, 80], [R, 80], [C, 127], [L, 175], [R, 175], [L, 270], [R, 270]],
  8: [[L, 80], [R, 80], [C, 127], [L, 175], [R, 175], [C, 223], [L, 270], [R, 270]],
  9: [[L, 80], [R, 80], [L, 143], [R, 143], [C, 175], [L, 207], [R, 207], [L, 270], [R, 270]],
  T: [[L, 80], [R, 80], [C, 111], [L, 143], [R, 143], [L, 207], [R, 207], [C, 239], [L, 270], [R, 270]],
};
const CROWN = {
  K: '<path d="M97 98 93 64 110 80 125 56 140 80 157 64 153 98Z"/><circle cx="93" cy="62" r="5"/><circle cx="125" cy="54" r="5"/><circle cx="157" cy="62" r="5"/>',
  Q: '<path d="M99 98 Q92 74 104 70 Q112 84 125 62 Q138 84 146 70 Q158 74 151 98Z"/><circle cx="125" cy="58" r="6"/>',
  J: '<path d="M98 98 Q100 66 150 70 L154 98Z"/><path d="M150 70 Q170 50 176 74 Q164 66 152 78Z"/>',
};

const suit = (s, cx, cy, size, flip) =>
  `<use href="#suit-${s}" x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}"${flip ? ` transform="rotate(180 ${cx} ${cy})"` : ''}/>`;

function centre(rank, s) {
  if (PIPS[rank]) return PIPS[rank].map(([x, y]) => suit(s, x, y, 46, y > 175)).join('');
  if (rank === 'A') return suit(s, C, 175, 120);
  const half = `<g class="court-crown">${CROWN[rank]}</g>
    <text x="125" y="166" class="court-letter" text-anchor="middle">${rank}</text>${suit(s, 167, 146, 28)}`;
  return `<rect x="62" y="40" width="126" height="270" rx="10" class="court-frame"/>
    <path d="M62 175H188" class="court-line"/>${half}<g transform="rotate(180 125 175)">${half}</g>`;
}

function frontSVG(code) {
  const rank = code[0], s = code[1], label = rank === 'T' ? '10' : rank;
  const corner = `<text x="33" y="58" class="idx${rank === 'T' ? ' idx-ten' : ''}" text-anchor="middle">${label}</text>${suit(s, 33, 88, 38)}`;
  return `<svg viewBox="0 0 250 350" class="card-svg suit-${s}" aria-label="${label} of ${s}">
    <rect x="1.5" y="1.5" width="247" height="347" rx="18" fill="url(#cardPaper)" stroke="#b5b2a8" stroke-width="3"/>
    ${corner}<g transform="rotate(180 125 175)">${corner}</g>${centre(rank, s)}</svg>`;
}

const BACK = `<svg viewBox="0 0 250 350" class="card-svg">
  <rect x="1.5" y="1.5" width="247" height="347" rx="18" fill="#f6f3ea" stroke="#b5b2a8" stroke-width="3"/>
  <rect x="14" y="14" width="222" height="322" rx="10" fill="url(#backPattern)" stroke="#0e2a52" stroke-width="3"/>
  <rect x="80" y="130" width="90" height="90" rx="45" fill="#0e2a52" stroke="#d9b65a" stroke-width="4"/>
  <path d="M125 148 147 175 125 202 103 175Z" fill="#d9b65a"/></svg>`;

/** A card element. Pass no code for an unknown card; it then shows its back. */
export function cardEl(code, { faceDown = false } = {}) {
  const card = el('div', 'card' + (faceDown || !code ? ' face-down' : ''));
  card.innerHTML = `<div class="card-inner"><div class="face front">${code ? frontSVG(code) : ''}</div><div class="face back">${BACK}</div></div>`;
  if (code) card.dataset.card = code;
  return card;
}

/** Give a card its identity and turn it face up. */
export function showCard(card, code) {
  if (card.dataset.card !== code) {
    card.dataset.card = code;
    card.querySelector('.front').innerHTML = frontSVG(code);
  }
  card.classList.remove('face-down');
}
