# Riverbend Hold'em

A play-money No-Limit Texas Hold'em table that runs in any modern browser. You sit at a six-handed table against five computer opponents with different playing styles.

There is no build step, no server-side code, no account and no dependencies. Nothing leaves your device: statistics and hand history are saved in your browser's local storage.

**Play it now:** <https://charliegraham71.github.io/riverbend-holdem/>

**Play money only.** This is a game for fun and practice. It has no real-money features.

## Features

- Full No-Limit Hold'em rules: blinds, minimum raises, all-ins, side pots, split pots, uncalled bets returned
- Card faces and backs drawn as vector artwork, with an optional four-colour deck
- Animated dealing, card flips, chips sliding to the pot and to the winner
- Chip stacks built from real denominations
- Hand history in a readable text format, one entry per hand
- Statistics: hands won, VPIP, pre-flop raise, aggression, showdown figures, biggest pot, and a chart of your results
- Keyboard shortcuts: `F` fold, `C` check or call, `R` bet or raise
- Three game speeds, and a layout that adapts to phones and tablets

## Run it on your own device

The game uses JavaScript modules, which browsers only load over HTTP, so open it through a small local web server rather than by double-clicking `index.html`.

```bash
git clone https://github.com/CharlieGraham71/riverbend-holdem.git
cd riverbend-holdem
python3 -m http.server 8080
```

Then open <http://localhost:8080>.

Any static web server works (`npx serve`, nginx, GitHub Pages and so on).

## Tests

The rules engine, hand evaluator, computer players, statistics and hand history run without a browser. With Node.js 20 or newer:

```bash
npm test
```

## How the code is organised

```
index.html            page structure and shared SVG artwork
css/styles.css        all styling
js/main.js            wires the modules together and runs the game loop
js/engine/deck.js     cards and shuffling
js/engine/evaluator.js  best five-card hand from seven cards
js/engine/game.js     the rules: betting rounds, pots, showdown
js/ai/bot.js          computer opponents (simulated equity plus a playing style)
js/store/stats.js     statistics tracking
js/store/history.js   hand history
js/ui/table.js        table, seats and animation
js/ui/cards.js        card artwork
js/ui/chips.js        chip stacks
js/ui/controls.js     the action bar
js/ui/panel.js        history and statistics panel
tests/                engine tests
```

The engine knows nothing about the screen. It announces events (`deal`, `action`, `board`, `showdown`, `award` and others) and asks a single `decide(player, view)` function for each action. The table view, statistics and hand history are separate listeners on those events, so any of them can be replaced or removed without touching the rules.

To change the blinds, starting stack or opponents, edit `CONFIG` at the top of `js/main.js`.

## Licence

MIT. See [LICENSE](LICENSE).
