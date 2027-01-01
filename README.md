# Race to a billion

**Play it:** https://ryanfan394-del.github.io/race-to-a-billion/

A turn-based investing game. Pick one of eight roles, invest your pay, open your own hedge fund, and race to $1 billion before age 70. Your score is the age you get there.

## What moves a stock

Each move is the sum of six layers (see `decide` in `engine.js`). The game shows them for every company under "All the numbers".

- **The market:** the real market return for that half-year, times how sensitive the stock is
- **Its industry:** where the industry is in its own cycle, plus interest rates, inflation and home prices
- **Profits against forecasts:** driven by a hidden "pulse" that news, insiders and the last report hint at
- **Cheap or expensive:** measured on a normal year's profits, so companies at a peak aren't really cheap
- **Mood:** recent winners keep going for a while, and loved stocks fall hard
- **Luck:** the biggest part for one stock over six months

Real history is cut into stretches and put in a new order each game. A recession leads to a recovery, and interest rates don't jump between stretches.

## Files

- `index.html`, `style.css`, `app.js`: what you see and tap
- `engine.js`: the rules, with no page code
- `companies.js`: 525 made-up companies in 21 industries, and the headlines
- `roles.js`: the words and colors for each role
- `race.js`: the computer players in the front page race
- `history.js`, `months.js`: real market history, made by the scripts in `scripts/`
- `tests/engine.test.js`: checks the rules. Run `node --test`
- `scripts/simulate.js`: plays many games to check balance. Run `node scripts/simulate.js 200`
- `scripts/balance.js`: how often each role wins by copying picks or by thinking. Run `node scripts/balance.js 150`
- `font.woff2`: Mona Sans, under the open license in `font-license.txt`

To play it on your computer, open `index.html`. Games and stats save in the browser, on one device.

Data: stock returns, inflation and interest rates from Robert Shiller (via github.com/datasets/s-and-p-500).
Home prices from the FHFA House Price Index (via github.com/datasets/house-prices-us). Recession dates from the NBER.
Shiller's site doesn't state a licence, so check the terms before using the stock data for anything commercial.
Between two half-years, charts of the market and interest rates use the real months. Charts of made-up companies fill in a made-up path.
