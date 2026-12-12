import { Game } from './engine/game.js';
import { botDecide } from './ai/bot.js';
import { StatsTracker } from './store/stats.js';
import { HandHistory } from './store/history.js';
import { TableView } from './ui/table.js';
import { Controls } from './ui/controls.js';
import { SidePanel } from './ui/panel.js';
import { fmt, sleep } from './util.js';

const CONFIG = {
  smallBlind: 10,
  bigBlind: 20,
  buyIn: 2000,
  bots: [
    { name: 'Maya', style: { aggression: 0.75, looseness: 0.6, bluff: 0.12 } },
    { name: 'Viktor', style: { aggression: 0.7, looseness: 0.25, bluff: 0.05 } },
    { name: 'Jun', style: { aggression: 0.35, looseness: 0.7, bluff: 0.04 } },
    { name: 'Priya', style: { aggression: 0.55, looseness: 0.45, bluff: 0.09 } },
    { name: 'Tomás', style: { aggression: 0.9, looseness: 0.5, bluff: 0.16 } },
  ],
};

let storage = null;
try { storage = window.localStorage; storage.getItem('x'); } catch { storage = null; }

const settings = { speed: 1, fourColour: false };
try { Object.assign(settings, JSON.parse(storage?.getItem('riverbend.settings') || '{}')); } catch { /* keep defaults */ }
const saveSettings = () => { try { storage?.setItem('riverbend.settings', JSON.stringify(settings)); } catch { /* ignore */ } };

const $ = (id) => document.getElementById(id);
const speedSelect = $('speed'), fourColour = $('fourColour'), overlay = $('overlay');
speedSelect.value = String(settings.speed);
fourColour.checked = settings.fourColour;
document.body.classList.toggle('four-colour', settings.fourColour);
speedSelect.addEventListener('change', () => { settings.speed = Number(speedSelect.value); saveSettings(); });
fourColour.addEventListener('change', () => {
  settings.fourColour = fourColour.checked;
  document.body.classList.toggle('four-colour', settings.fourColour);
  saveSettings();
});
$('panelToggle').addEventListener('click', () => document.body.classList.toggle('panel-open'));
$('blinds').textContent = `No-Limit Hold'em · ${fmt(CONFIG.smallBlind)}/${fmt(CONFIG.bigBlind)} · play money`;

const game = new Game({
  smallBlind: CONFIG.smallBlind,
  bigBlind: CONFIG.bigBlind,
  players: [{ name: 'You', isHuman: true, stack: CONFIG.buyIn }, ...CONFIG.bots.map((b) => ({ ...b, stack: CONFIG.buyIn }))],
});
const stats = new StatsTracker(storage).attach(game, 0);
const history = new HandHistory(storage).attach(game, 0);
game.handNo = history.hands[0]?.handNo || 0; // carry on numbering from the last saved hand
const table = new TableView($('table'), game, settings);
const controls = new Controls($('controls'));
new SidePanel($('side'), stats, history);

game.decide = async (player, view) => {
  if (player.isHuman) return controls.ask(view);
  await sleep((500 + Math.random() * 900) / settings.speed);
  return botDecide(view, player.style);
};

function prompt(title, text, button) {
  overlay.querySelector('h2').textContent = title;
  overlay.querySelector('p').textContent = text;
  const b = overlay.querySelector('button');
  b.textContent = button;
  overlay.hidden = false;
  b.focus();
  return new Promise((resolve) => b.addEventListener('click', () => { overlay.hidden = true; resolve(); }, { once: true }));
}

async function run() {
  await prompt("Riverbend Hold'em", `Six-handed No-Limit Texas Hold'em against five computer opponents. You start with ${fmt(CONFIG.buyIn)} in play chips.`, 'Deal me in');
  for (;;) {
    const hero = game.players[0];
    if (hero.stack === 0) {
      await prompt('Out of chips', `You lost your stack. Take another ${fmt(CONFIG.buyIn)} in play chips and sit back down?`, 'Rebuy');
      hero.stack = CONFIG.buyIn;
    }
    const rebuys = game.players.filter((p) => !p.isHuman && p.stack === 0);
    for (const p of rebuys) p.stack = CONFIG.buyIn;
    table.sync();
    if (rebuys.length) {
      table.say(`${rebuys.map((p) => p.name).join(' and ')} ${rebuys.length > 1 ? 'rebuy' : 'rebuys'} for ${fmt(CONFIG.buyIn)}`);
      await sleep(1400 / settings.speed);
    }
    await game.playHand();
    await sleep(900 / settings.speed);
  }
}

run().catch((err) => {
  console.error(err);
  table.say('Something went wrong. Reload the page to continue.');
});
