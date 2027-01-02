// Does skill win, or does borrowing?  node scripts/skill.js [games per job] [only]
// Every player opens a fund as soon as they can and does the same job the same way, so only the investing differs.
// Put BARE=1 in front to skip the job features.
const E = require("../engine.js"), R = require("../race.js"), N = +process.argv[2] || 60, only = process.argv[3];
for (const kv of (process.env.T || "").split(",").filter(Boolean)) { const [k, v] = kv.split("="), p = k.split("."); let o = p[0] === "R" ? (p.shift(), E.RULES) : p[0] === "S" ? (p.shift(), E.SHOP) : E.TUNE; while (p.length > 1) o = o[p.shift()]; o[p[0]] = +v; }
const dice = (s) => { let x = s | 0; return () => ((x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff); };
const team = (g) => { const size = E.fundSize(g), lv = size > 6e8 ? 3 : size > 1.5e8 ? 2 : size > 4e7 ? 1 : 0; for (const k in g.fund.team) { while (g.fund.team[k] < lv) if (!E.hire(g, k, 1)) break; while (g.fund.team[k] > lv) if (!E.hire(g, k, -1)) break; } if (g.cash > 3 * g.costs) E.moveMoney(g, g.cash - 3 * g.costs); };
const turn = (f) => (g, r) => { if (!process.env.BARE) R.prep(g, r); if (E.canOpen(g)) E.openFund(g); if (g.fund) team(g); E.clearAll(g); f(g, r); E.endTurn(g); };
const put = (g, names, w) => { if (g.fund) names.forEach((n) => E.setWeight(g, n, w)); else { const c = g.cash; names.slice(0, 5).forEach((n) => E.trade(g, n, c / Math.min(5, names.length))); } };
const random = (g, r) => g.companies.map((c) => [r(), c.name]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const best = (g, r) => g.companies.map((c) => [R.score(g, c, r), c.name]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
const hedge = (order, vol, l = 8, s = 6) => (g, r) => { const o = order(g, r); g.fund ? R.build(g, o, vol, l, s) : put(g, o.slice(0, 4), 0.25); };
const PLAYERS = {
  "Index fund only": turn((g) => E.setWeight(g, E.INDEX, 1)),
  "Random, 4 stocks, no borrowing": turn((g, r) => put(g, random(g, r).slice(0, 4), 0.25)),
  "Random, 5 big bets, max borrowing": turn((g, r) => put(g, random(g, r).slice(0, 5), 0.4)),
  "Random, 13 stocks, max borrowing": turn((g, r) => put(g, random(g, r).slice(0, 13), 0.15)),
  "Random, hedged": turn(hedge(random, 0.24)),
  "Analysis, 4 stocks, no borrowing": turn((g, r) => put(g, best(g, r).slice(0, 4), 0.25)),
  "Analysis, 10 stocks, no borrowing": turn((g, r) => put(g, best(g, r).slice(0, 10), 0.1)),
  "Analysis, 5 big bets, max borrowing": turn((g, r) => put(g, best(g, r).slice(0, 5), 0.4)),
  "Analysis, hedged, low risk (12%)": turn(hedge(best, 0.12)),
  "Analysis, hedged, medium risk (20%)": turn(hedge(best, 0.20)),
};
const mid = (a) => (a.length ? a.sort((x, y) => x - y)[a.length >> 1] : 0), P = (x) => `${Math.round(100 * x)}%`.padStart(4);
for (const [name, f] of Object.entries(PLAYERS)) {
  if (only && !name.includes(only)) continue; let win = 0, broke = 0, n = 0, closed = 0, calls = 0; const fall = [], ages = [], top = [], sh = [];
  for (const job of Object.keys(E.JOBS)) for (let s = 1; s <= N; s++) {
    const r = dice(s * 77 + 3), g = E.newGame(s * 7919 + 13, job); while (!g.over) f(g, r); n++;
    if (g.over === "billion") { win++; ages.push(E.age(g)); } if (g.over === "broke") broke++; if (g.fund) { fall.push(g.fund.worstFall || 0); closed += g.fund.closed ? 1 : 0; calls += g.fund.calls ? 1 : 0; top.push(g.fund.peak); }
  }
  console.log(name.padEnd(37), "wins", P(win / n), "| typical worst fall", P(mid(fall)), "| fund closed", P(closed / n), "| margin call", P(calls / n), "| broke", P(broke / n), "| win age", mid(ages) || "-", "| peak fund", "$" + Math.round(mid(top) / 1e6) + "M");
}
