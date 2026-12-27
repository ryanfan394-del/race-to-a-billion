// Finds a good-looking winning game for the front page, played with the real rules.
// Run with: node scripts/sample_game.js
const E = require("../engine.js");
const judge = (c) => E.RULES.pull * Math.log(E.fairPe(c) / E.pe(c)) + (c.news === null ? 0 : E.NEWS[c.news][1] * E.RULES.newsPower);
let best = null;
for (let s = 1; s <= 600; s++) {
  const g = E.newGame(s * 31, "analyst");
  while (!g.over) {
    const r = g.companies.map((c, i) => [judge(c), i]).sort((a, b) => b[0] - a[0]);
    if (!g.fund) {
      if (E.canOpen(g)) { E.openFund(g); continue; }
      g.companies.forEach((c, i) => E.sellStock(g, i, 1e12)); const cash = g.cash; r.slice(0, 2).forEach(([, i]) => E.buyStock(g, i, cash / 2));
    } else {
      Object.keys(g.fund.bets).forEach((i) => E.setBet(g, i, 0));
      r.slice(0, 3).forEach(([, i]) => E.setBet(g, i, 0.33)); if (g.cash > 3 * g.costs) E.moveMoney(g, g.cash - 3 * g.costs);
    }
    E.endTurn(g);
  }
  if (g.over !== "billion") continue;
  let peak = 0, drop = 0; for (const v of g.path) { peak = Math.max(peak, v); drop = Math.max(drop, 1 - v / peak); }
  const fit = -Math.abs(E.age(g) - 48) - Math.abs(drop - 0.45) * 20;   // a normal length, with one scary fall
  if (!best || fit > best.fit) best = { fit, seed: s * 31, age: E.age(g), drop, opened: g.fund.opened, path: g.path.map((v) => +v.toPrecision(3)) };
}
console.log(JSON.stringify(best));
