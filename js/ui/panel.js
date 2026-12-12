import { escapeHtml, fmt, pretty, signed } from '../util.js';

const mini = (card) => `<span class="mini ${'hd'.includes(card[1]) ? 'red' : ''}">${pretty(card)}</span>`;
const pct = (v) => (v == null ? '—' : v.toFixed(0) + '%');

function sparkline(values) {
  if (values.length < 2) return '<p class="empty">Play a few hands to see your results over time.</p>';
  const w = 280, h = 80, pad = 6;
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const x = (i) => pad + (i / (values.length - 1)) * (w - 2 * pad);
  const y = (v) => h - pad - ((v - lo) / span) * (h - 2 * pad);
  const points = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const last = values[values.length - 1];
  return `<svg viewBox="0 0 ${w} ${h}" class="spark ${last >= 0 ? 'up' : 'down'}" role="img" aria-label="Net chips over time">
    <line x1="${pad}" x2="${w - pad}" y1="${y(0)}" y2="${y(0)}" class="zero"/>
    <polyline points="${points}"/><circle cx="${x(values.length - 1)}" cy="${y(last)}" r="3.5"/></svg>`;
}

/** The side panel: hand history and statistics tabs. */
export class SidePanel {
  constructor(root, stats, history) {
    this.root = root;
    this.stats = stats;
    this.history = history;
    this.historyBox = root.querySelector('#historyList');
    this.statsBox = root.querySelector('#statsBox');
    for (const tab of root.querySelectorAll('[data-tab]')) {
      tab.addEventListener('click', () => {
        root.querySelectorAll('[data-tab]').forEach((t) => t.classList.toggle('on', t === tab));
        root.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== tab.dataset.tab; });
      });
    }
    root.querySelector('#resetStats').addEventListener('click', () => {
      if (confirm('Clear your statistics and hand history? This cannot be undone.')) { stats.reset(); history.clear(); }
    });
    stats.onChange = () => this.drawStats();
    history.onChange = () => this.drawHistory();
    this.drawStats();
    this.drawHistory();
  }

  drawStats() {
    const s = this.stats.summary();
    const tiles = [
      ['Hands played', fmt(s.hands)],
      ['Net chips', signed(s.net), s.net > 0 ? 'pos' : s.net < 0 ? 'neg' : ''],
      ['Hands won', pct(s.winRate)],
      ['VPIP', pct(s.vpip), '', 'How often you put chips in voluntarily before the flop'],
      ['Pre-flop raise', pct(s.pfr), '', 'How often you raise before the flop'],
      ['Aggression', s.aggression == null ? '—' : s.aggression.toFixed(1), '', 'Bets and raises divided by calls'],
      ['Saw flop', pct(s.sawFlop)],
      ['Went to showdown', pct(s.wtsd), '', 'Of the flops you saw'],
      ['Won at showdown', pct(s.wsd)],
      ['Biggest pot won', fmt(s.biggestPot)],
    ];
    this.statsBox.innerHTML = `<div class="chart">${sparkline(s.bankroll)}</div>
      <div class="tiles">${tiles.map(([k, v, cls = '', tip = '']) =>
        `<div class="tile" title="${escapeHtml(tip)}"><span>${k}</span><strong class="${cls}">${v}</strong></div>`).join('')}</div>
      <div class="tile wide"><span>Best hand shown</span><strong>${escapeHtml(s.bestHand || '—')}</strong></div>`;
  }

  drawHistory() {
    const hands = this.history.hands;
    if (!hands.length) { this.historyBox.innerHTML = '<p class="empty">Finished hands appear here.</p>'; return; }
    this.historyBox.innerHTML = hands.map((h) => `<details class="hh">
      <summary><span class="hh-no">#${h.handNo}</span>
        <span class="hh-cards">${h.heroCards.map(mini).join('') || '<span class="mini">sat out</span>'}</span>
        <span class="hh-win">${escapeHtml(h.winners.join(', '))} · ${fmt(h.pot)}</span>
        <span class="hh-res ${h.heroDelta > 0 ? 'pos' : h.heroDelta < 0 ? 'neg' : ''}">${signed(h.heroDelta)}</span></summary>
      <pre>${escapeHtml(h.lines.join('\n'))}</pre></details>`).join('');
  }
}
