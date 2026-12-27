# Race to a billion

**Play it:** https://ryanfan394-del.github.io/race-to-a-billion/

A turn-based investing game. Go from your first paycheck to opening your own hedge fund, then race to $1 billion before age 60. Your score is the age you get there. Pick from eight careers, each with its own rule (see `JOBS` in `engine.js`).

## History

Each turn, `actions` in `engine.js` compares your holdings with a picture taken when the turn began, so the log keeps your real moves and ignores anything you undid. The History button charts your wealth or any stock with those moves marked.

## Saving

The game in progress, your fastest billion and the stats from every finished game are kept in the browser's localStorage, so they stay on one device. `summary` in `engine.js` boils each finished game down for the stats page.

## How a stock's return is decided

return = economy + clues + luck (see `moveStocks` in `engine.js`)

- Economy: the real market return for that stretch x the stock's beta, plus its industry's driver (inflation, interest rates or home prices)
- Clues: cheap or expensive for its growth, plus the hidden value of its news, minus a penalty for high debt when rates are high
- Luck: random, with a different size for each company, plus a 3% chance of a disaster

## Files

- `index.html`: what you see and tap
- `engine.js`: the rules of the game, with no page code
- `font.woff2`: Mona Sans, under the open license in `font-license.txt`
- `scripts/sample_game.js`: plays the winning game shown on the front page
- `history.js`: real six-month market history the game shuffles
- `tests/engine.test.js`: checks the rules. Run `node --test`
- `scripts/simulate.js`: plays thousands of games to check balance. Run `node scripts/simulate.js 1000`
- `scripts/build_history.py`: makes `history.js` from the raw data

To play it on your computer, open `index.html`.

Data: stock returns, inflation and interest rates from Robert Shiller (via github.com/datasets/s-and-p-500).
Home prices from the FHFA House Price Index (via github.com/datasets/house-prices-us).
Shiller's site doesn't state a licence, so check the terms before using the stock data for anything commercial.
