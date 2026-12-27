// Plays thousands of games with different strategies to see if one always wins.
// Run with: node scripts/simulate.js [games]
const E = require("../engine.js"), N = +process.argv[2] || 2000;
// How well each kind of player judges a stock. "sharp" knows what every headline is worth;
// "typical" gets the idea but misjudges by a fair amount.
const news = (c) => (c.news === null ? 0 : E.NEWS[c.news][1] * E.RULES.newsPower);
const value = (c) => E.RULES.pull * Math.log(E.fairPe(c) / E.pe(c));
const noise = (sd) => sd * (Math.random() + Math.random() + Math.random() - 1.5) * 2;
const judge = {
  sharp: (g, c) => value(c) + news(c),
  typical: (g, c) => value(c) + news(c) + noise(0.07),
  desk: (g, c) => ({ "Likes it": 0.06, "No strong view": 0, Avoid: -0.06 })[c.desk] + noise(0.01),
  random: () => noise(0.05),
  backwards: (g, c) => -value(c) - news(c),
};
const rank = (g, how) => g.companies.map((c, i) => [judge[how](g, c), i]).sort((a, b) => b[0] - a[0]);
const q = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN;
const k = (x) => x >= 1e9 ? (x / 1e9).toFixed(1) + "B" : x >= 1e6 ? (x / 1e6).toFixed(1) + "M" : Math.round(x / 1e3) + "k";
const sorted = (a) => a.sort((x, y) => x - y);

// Each career is played by someone who uses its perk
const drive = { oil: ["inflation", 1], gold: ["inflation", 1.5], shoppers: ["inflation", -1], lender: ["rates", 1], rateHater: ["rates", -1] };
function lean(g, c) {   // the economist adjusts for where rates and inflation are heading
  const d = drive[c.driver]; if (!g.forecast || !d) return 0;
  return ({ rising: 0.02, falling: -0.02, steady: 0 })[g.forecast[d[0]]] * d[1] - (g.forecast.crash ? 0.12 * c.beta : 0);
}
const typical = (g) => { const how = E.JOBS[g.job].desk ? "both" : "typical"; return g.companies.map((c, i) => [judge[how](g, c) + lean(g, c), i]).sort((a, b) => b[0] - a[0]); };
judge.both = (g, c) => (judge.typical(g, c) + judge.desk(g, c)) / 2;
function stocks(g, r, n) {
  g.companies.forEach((c, i) => E.sellStock(g, i, 1e12));
  if (g.forecast?.crash && g.record.turns > 4) return;
  const cash = g.cash; if (cash > 0) r.slice(0, n).forEach(([, i]) => E.buyStock(g, i, cash / n));
}
function payTurn(g) {
  if (E.JOBS[g.job].shop && g.turn < 6) while (g.cash > 9000 && E.growShop(g));
  if (E.JOBS[g.job].insider) for (const l of [...g.listings].sort((a, b) => a.ask / a.value - b.ask / b.value)) if (l.shape !== "Rough" && l.ask < l.value * 0.99 && g.homes.length < 2) {
    if (E.homeBlock(g, l) === "short" && g.cash + E.stockValue(g) > E.homeCost(l) * 1.5) g.companies.forEach((_, i) => E.sellStock(g, i, 1e12)); E.buyHome(g, l.id); }
  stocks(g, typical(g), 3);
}
function invest(g, r, longs, each, shorts = 0) {
  Object.keys(g.fund.bets).forEach((i) => E.setBet(g, i, 0));
  if (g.forecast?.crash) { r.slice(-2).forEach(([, i]) => E.setBet(g, i, -0.3)); return; }
  r.slice(0, longs).forEach(([, i]) => E.setBet(g, i, each));
  if (shorts) r.slice(-shorts).forEach(([v, i]) => v < 0 && E.setBet(g, i, -each));
}
const plans = {
  "do nothing, take fees": () => {},
  "random 3": (g) => invest(g, rank(g, "random"), 3, 0.33),
  "typical, 3 stocks": (g) => invest(g, typical(g), 3, 0.33),
  "typical, max borrowing": (g) => invest(g, typical(g), 5, 0.4),
  "typical, 3 for 2 against": (g) => invest(g, typical(g), 3, 0.4, 2),
  "sharp, 3 for 2 against": (g) => invest(g, rank(g, "sharp"), 3, 0.4, 2),
};
function race(jobs, plan) {
  const open = [], win = [], worth = []; let broke = 0, never = 0;
  for (let s = 1; s <= N; s++) {
    const g = E.newGame(s * 7919, jobs[s % jobs.length]);
    while (!g.over && !E.canOpen(g)) { payTurn(g); E.endTurn(g); }
    if (g.over) { g.over === "broke" ? broke++ : never++; continue; }
    open.push(g.turn); E.openFund(g, 0.02, 0.2, 0.5);
    while (!g.over) { plan(g); if (g.cash > 3 * g.costs) E.moveMoney(g, g.cash - 3 * g.costs); E.endTurn(g); if (g.turn === 30) worth.push(E.netWorth(g)); }
    if (g.over === "broke") broke++; if (g.over === "billion") win.push(E.age(g));
  }
  sorted(open); sorted(win); sorted(worth);
  return `${[.1, .5, .9].map((p) => q(open, p)).join("/").padStart(9)}  ${(100 * broke / N).toFixed(0).padStart(4)}%  ${Math.round(100 * win.length / N).toString().padStart(5)}%   ${win.length ? [.1, .5, .9].map((p) => q(win, p)).join(" / ").padEnd(20) : "-".padEnd(20)} ${[.1, .5, .9].map((p) => k(q(worth, p))).join(" / ")}`;
}
const head = "opens   broke  billion  age fast/mid/slow    worth at year 15 low/mid/high";
console.log(`\nCAREERS, typical player, 3 for and 2 against\n${"".padEnd(26)}${head}`);
for (const j of Object.keys(E.JOBS)) console.log(E.JOBS[j].name.padEnd(24), race([j], plans["typical, 3 for 2 against"]));
console.log(`\nSTRATEGIES, all careers\n${"".padEnd(26)}${head}`);
for (const [n, p] of Object.entries(plans)) console.log(n.padEnd(24), race(Object.keys(E.JOBS), p));
