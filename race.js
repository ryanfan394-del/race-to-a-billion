// The race on the front page. Eight computer players, one for each role, play real
// games with the same rules you get. Nothing is scripted, so every race is different.
const Race = (() => {
  const E = typeof Engine !== "undefined" ? Engine : require("./engine.js");
  const wobble = (r, sd) => sd * (r() + r() + r() - 1.5) * 2;
  // A decent player: weighs everything on the page, and misjudges plenty of it
  function score(g, c, r) {
    const s = g.sectors[c.ind], call = g.calls[c.name];
    return 0.045 * (Math.log((8 + 1.2 * Math.max(-2, c.expect)) / E.pe(c)) + E.normal(g, c)) + 0.35 * c.beat + 0.012 * { Buying: 1, Selling: -1, Quiet: 0 }[c.insiders]
      + 0.02 * { Short: 1, Balanced: 0, "Too much coming": -1 }[s.supply] - (E.cover(g, c) < 2.2 ? 0.04 : 0) + (call ? (call.up ? 1 : -1) * (call.right - 0.5) * 0.3 : 0) + trialLean(g, c.name) + wobble(r, 0.07);
  }
  const wants = (g) => ({ bank: "big", doctor: g.fund || E.netWorth(g) > 45000 ? "trials" : "hospital", sales: g.fund ? "raise" : g.turn % 3 ? "meet" : "sell", agent: g.fund ? "scout" : "show", owner: g.econ > 0.2 ? "fair" : "low", teacher: g.turn % 2 ? "classes" : "mentor", economist: g.turn % 2 ? "economy" : "rates" })[g.job];
  const trialLean = (g, n) => { const says = g.study === n ? E.verdict(g) : null, t = says !== null && g.trials.find((x) => x.n === n); return t ? (says ? 1 : -1) * E.TUNE.trial.swing * 0.44 : 0; };
  // What a sensible player does with each job's own feature
  function work(g, r) {
    const spare = () => g.cash - 2 * g.costs, s = g.shop, pull = (x) => g.fund && g.cash < x && g.fund.mine > 3 * x && E.moveMoney(g, g.cash - x);   // take some of your own money out of the fund
    if (g.job === "owner" && s) {
      for (const k of ["goods", "cards", "online"]) if (g.cash > E.upCost(g, k) * 1.5) E.buyUp(g, k);
      while (s.n < E.SHOP.max && g.cash > E.shopCost(g) * 1.6 && (g.turn < 30 || g.fund) && E.openShop(g));
      if (g.fund) { while (spare() > E.cityCost(g) && E.openCity(g)); if (spare() > E.franchiseCost(g)) E.franchise(g); E.setPace(g, s.customers > 1.1 ? "fast" : "steady"); if (E.rateNow(g) < 7 || g.turn > 60) E.listShop(g, 0.3); }
    }
    if (g.job === "analyst" && !g.report) { const best = g.companies.map((c) => [score(g, c, r), c.name]).sort((a, b) => b[0] - a[0])[0]; E.fileReport(g, best[1], true); }
    if (g.job === "bank" && g.deal) E.setDeal(g, g.deal.round >= 3 || (g.deal.round && g.econ < 0) ? "close" : "push");
    if (g.job === "sales") { const l = [...g.leads].sort((a, b) => b.met - a.met || (a.wish === "calm") - (b.wish === "calm") || b.big - a.big)[0]; if (l) E.setLead(g, l.n); }
    if (g.job === "agent") {
      if (g.fund || E.netWorth(g) > 110000) for (let i = 3; i >= 0; i--) { const need = E.siteCost(g, i) * E.TUNE.site.down * 1.3 + 2 * g.costs; if (E.netWorth(g) < E.siteNeeds(g, i)) continue; pull(need); if (g.cash > need) { E.startSite(g, i); break; } }
      // Buy something run-down, fix it, and sell it
      const l = g.listings.filter((x) => x.ask < x.value * 0.93 && x.shape !== "Solid" && E.homeCost(x) + x.value * 0.1 < g.cash * 0.5).sort((a, b) => b.value - a.value)[0]; if (l && g.homes.length < 4 && E.buyHome(g, l.id)) E.fixHome(g, l.id);
      for (const h of g.homes) if (!h.selling && (h.shape === "Solid" || g.cash < g.costs)) E.listHome(g, h.id);
    }
    if (g.job === "teacher") for (const p of [...g.pitches]) { pull(p.ask * 2.2); if ((p.star || r() < 0.6) && g.cash > p.ask * 2) E.backStartup(g, p.id); }
    if (g.job === "doctor" && E.canStudy(g)) E.study(g, [...g.trials].sort((a, b) => Math.abs(a.odds - 0.5) - Math.abs(b.odds - 0.5))[0].n);
  }
  // Spread the fund over the best ideas, bet against the worst ones, and size it all to a level of risk.
  // No bet goes over 15%, because the bank asks for more of your own money after that.
  function build(g, order, vol, longs = 8, shorts = 6) {
    const want = {}; order.slice(0, longs).forEach((n, i) => { want[n] = 1.3 - 0.6 * i / longs; }); order.slice(-shorts).reverse().forEach((n, i) => { want[n] = -0.8 + 0.4 * i / shorts; });
    const k = vol / E.risk(g, want).vol; for (const n in want) E.setWeight(g, n, Math.max(-0.15, Math.min(0.15, want[n] * k)));
  }
  function prep(g, r) {   // everything except the investing
    E.setFocus(g, wants(g)); E.clearAll(g);
    if (E.canOpen(g)) E.openFund(g);
    work(g, r);
    // Dig into the companies you like most already
    g.companies.map((c) => [Math.abs(score(g, c, r)), c.name]).sort((a, b) => b[0] - a[0]).forEach(([, n]) => E.dig(g, n));
  }
  function step(g, r) {
    prep(g, r);
    const list = g.companies.map((c) => [score(g, c, r), c.name]).sort((a, b) => b[0] - a[0]);
    if (!g.fund) { const cash = g.cash; if (cash > 0) list.slice(0, 4).forEach(([, n]) => E.trade(g, n, cash / 4)); }
    else {
      const f = E.forecast(g), bad = f && f.economy.say === "bad", size = E.fundSize(g), level = size > 6e8 ? 3 : size > 1.5e8 ? 2 : size > 4e7 ? 1 : 0;
      build(g, list.map(([, n]) => n), bad ? 0.14 : 0.24);
      for (const k in g.fund.team) while (g.fund.team[k] !== level) E.hire(g, k, Math.sign(level - g.fund.team[k]));
      if (g.cash > 3 * g.costs) E.moveMoney(g, g.cash - 3 * g.costs);
    }
    if (g.job === "economist") for (const x of E.ideas(g)) if (x.sure && x.legs.length && !x.done) E.playIdea(g, x.k);   // only the forecast she studied
    E.endTurn(g);
  }
  function play(seed, job) {
    let x = seed | 0; const r = () => ((x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff), g = E.newGame(seed, job);
    while (!g.over) step(g, r);
    return { job, path: g.path, opened: g.fund ? g.fund.opened : null, won: g.over === "billion" ? g.turn : null };
  }
  return { play, step, prep, score, work, build };
})();
if (typeof module !== "undefined") module.exports = Race;
