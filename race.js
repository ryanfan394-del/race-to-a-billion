// The race on the front page. Eight computer players, one for each role, play real
// games with the same rules you get. Nothing is scripted, so every race is different.
const Race = (() => {
  const E = typeof Engine !== "undefined" ? Engine : require("./engine.js");
  const wobble = (r, sd) => sd * (r() + r() + r() - 1.5) * 2;
  // A decent player: weighs everything on the page, and misjudges plenty of it
  function score(g, c, r) {
    const s = g.sectors[c.ind], call = g.calls[c.name];
    return 0.045 * (Math.log((8 + 1.2 * Math.max(-2, c.expect)) / E.pe(c)) + E.normal(g, c)) + 0.35 * c.beat + 0.012 * { Buying: 1, Selling: -1, Quiet: 0 }[c.insiders]
      + 0.02 * { Short: 1, Balanced: 0, "Too much coming": -1 }[s.supply] - (E.cover(g, c) < 2.2 ? 0.04 : 0) + (call ? (call.up ? 0.05 : -0.05) : 0) + wobble(r, 0.07);
  }
  const wants = (g) => ({ bank: g.fund ? "loans" : "safe", doctor: g.fund ? "trials" : "hospital", sales: g.fund ? "raise" : g.turn % 2 ? "sell" : "meet", agent: g.fund ? "scout" : "show", owner: g.econ > 0.2 ? "fair" : "low", teacher: g.turn % 3 ? "classes" : "mentor", economist: "economy" })[g.job];
  function step(g, r) {
    E.setFocus(g, wants(g)); E.clearAll(g);
    if (E.canOpen(g)) E.openFund(g);
    if (!g.fund && g.shop) while (g.turn < 24 && g.shop.n < 5 && g.cash > E.shopCost(g) * 1.6 && E.openShop(g));
    const list = g.companies.map((c) => [score(g, c, r), c.name]).sort((a, b) => b[0] - a[0]);
    if (!g.fund) { const cash = g.cash; if (cash > 0) list.slice(0, 4).forEach(([, n]) => E.trade(g, n, cash / 4)); }
    else {
      const f = E.forecast(g), m = f && f.economy.say === "bad" ? 0.4 : 1, size = E.fundSize(g), level = size > 6e8 ? 3 : size > 1.5e8 ? 2 : size > 4e7 ? 1 : 0;
      list.slice(0, 4).forEach(([, n]) => E.setWeight(g, n, 0.3 * m)); list.slice(-3).forEach(([, n]) => E.setWeight(g, n, -0.18));
      for (const k in g.fund.team) while (g.fund.team[k] !== level) E.hire(g, k, Math.sign(level - g.fund.team[k]));
      if (g.cash > 3 * g.costs) E.moveMoney(g, g.cash - 3 * g.costs);
    }
    E.endTurn(g);
  }
  function play(seed, job) {
    let x = seed | 0; const r = () => ((x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff), g = E.newGame(seed, job);
    while (!g.over) step(g, r);
    return { job, path: g.path, opened: g.fund ? g.fund.opened : null, won: g.over === "billion" ? g.turn : null };
  }
  return { play, step };
})();
if (typeof module !== "undefined") module.exports = Race;
