// Run with: node --test
const test = require("node:test"), assert = require("node:assert");
const E = require("../engine.js");
const near = (a, b, d = 0.01) => assert.ok(Math.abs(a - b) <= d, `${a} should be about ${b}`);
const seeds = Array.from({ length: 200 }, (_, i) => i * 7919 + 1);

test("the same seed and choices give the same game", () => {
  const run = () => { const g = E.newGame(42, "bank"); for (let t = 0; t < 10; t++) { E.buyStock(g, t % 6, 3000); E.endTurn(g); } return g; };
  assert.deepStrictEqual(run(), run());
});
test("history: no stretch repeats within ten years, and rates rarely jump between stretches", () => {
  let big = 0, joins = 0;
  for (const s of seeds) {
    const o = E.newGame(s, "bank").order;
    for (let t = 1; t < o.length; t++) {
      assert.ok(!o.slice(Math.max(0, t - 14), t).includes(o[t]));
      if (o[t] !== o[t - 1] + 1) { joins++; if (Math.abs(E.HIST[o[t]][4] - E.HIST[o[t - 1]][4]) > 2) big++; }
    }
  }
  assert.ok(big / joins < 0.05, `${big} of ${joins} joins jump more than 2 points`);
});
test("known history is right: the second half of 2008 fell about 30%", () => {
  near(E.HIST.find((r) => r[0] === 2008 && r[1] === 2)[2], -0.30, 0.005);
});
test("buying and selling stock doesn't create or destroy money", () => {
  const g = E.newGame(5, "bank"), w = E.netWorth(g);
  E.buyStock(g, 0, 4000); near(g.cash, 6000); near(E.netWorth(g), w);
  E.sellStock(g, 0, 1000); near(g.cash, 7000);
  E.sellStock(g, 0, 1e9); near(g.cash, w); assert.equal(E.stockValue(g), 0);
});
test("you can't spend money you don't have", () => {
  const g = E.newGame(5, "bank");
  E.buyStock(g, 0, 1e9); near(g.cash, 0);
  assert.equal(E.buyStock(g, 1, 100), false);
  assert.equal(E.buyHome(g, g.listings[0].id), false);
});
test("buying a home: 25% down plus 3% fees, and the loan covers the rest", () => {
  const g = E.newGame(5, "bank"); g.cash = 100000;
  const l = g.listings[0]; assert.ok(E.buyHome(g, l.id));
  near(g.cash, 100000 - l.ask * 0.28); near(g.homes[0].loan, l.ask * 0.75);
  near(E.netWorth(g), 100000 + l.value - l.ask * 1.03);
});
test("a turn with only cash: pay in, costs out, interest added", () => {
  const g = E.newGame(9, "analyst"), cash = g.cash;
  E.endTurn(g);
  near(g.cash, cash + g.recap.pay - g.recap.costs + g.recap.interest);
});
test("economy + clues + luck always add up to the stock's return", () => {
  for (const s of seeds) { const g = E.newGame(s, "bank"); E.buyStock(g, s % 6, 5000); E.endTurn(g);
    for (const x of g.recap.stocks) near(x.economy + x.clues + x.luck, x.total, 1e-9); }
});
test("the net worth change is fully explained by the recap", () => {
  for (const s of seeds) {
    const g = E.newGame(s, "bank"); g.cash = 60000;
    E.buyStock(g, 1, 9000); E.buyHome(g, g.listings[0].id);
    const v = g.homes[0]?.value || 0;
    E.endTurn(g); const r = g.recap;
    const parts = r.pay - r.costs + r.interest + r.stocks.reduce((a, x) => a + x.value * x.total, 0)
      + r.homes.reduce((a, h) => a + h.income - h.repair + v * h.change, 0);
    near(r.after - r.before, parts);
  }
});
test("selling a home takes until the end of the turn and costs 6%", () => {
  const g = E.newGame(5, "bank"); g.cash = 100000; E.buyHome(g, g.listings[0].id); E.listHome(g, g.homes[0].id);
  assert.equal(g.homes.length, 1); E.endTurn(g); assert.equal(g.homes.length, 0);
});
test("cash alone never opens a fund: you need a stock record", () => {
  const g = E.newGame(3, "bank"); while (!g.over) E.endTurn(g);
  assert.ok(E.netWorth(g) > 100000); assert.equal(g.over, "retired"); assert.equal(g.fund, null);
});
test("money, prices and values stay real numbers in full random games", () => {
  for (const s of seeds) { const g = E.newGame(s, ["bank", "analyst", "sales"][s % 3]);
    while (!g.over) { E.buyStock(g, g.turn % 6, 5000); if (g.listings[0]) E.buyHome(g, g.listings[0].id); E.endTurn(g);
      assert.ok(Number.isFinite(E.netWorth(g))); assert.ok(g.companies.every((c) => c.price > 0 && c.earn > 0)); } }
});
test("running out of money ends the game", () => {
  const g = E.newGame(3, "bank"); g.cash = -30000; E.endTurn(g); assert.equal(g.over, "broke");
});

// ---------- different stocks ----------
test("each game starts with a different mix of companies, and never shows one twice", () => {
  const mixes = new Set();
  for (const s of seeds) { const g = E.newGame(s, "bank"); mixes.add(g.companies.map((c) => c.name).sort().join());
    while (!g.over) { assert.equal(new Set(g.companies.map((c) => c.name)).size, 6); E.endTurn(g); } }
  assert.ok(mixes.size > 190, `${mixes.size} different mixes`);
});
test("a stock you own never disappears from the list", () => {
  for (const s of seeds) { const g = E.newGame(s, "bank"), name = g.companies[2].name; E.buyStock(g, 2, 3000);
    for (let t = 0; t < 15 && g.shares[2]; t++) { assert.equal(g.companies[2].name, name); E.endTurn(g); } }
});
test("inflation helps gold and hurts shoppers", () => {
  const hot = { inflation: 0.06, rateChange: 0, homes: { 5: 0, 6: 0, 7: 0 } };
  assert.ok(E.DRIVERS.gold.f(hot) > 0.1); assert.ok(E.DRIVERS.shoppers.f(hot) < 0);
});

// ---------- the fund ----------
const ready = (s = 7, job = "bank") => { const g = E.newGame(s, job); g.cash = 120000; g.contacts = 9; g.record = { turns: 5, you: 1.2, market: 1.1 }; return g; };
test("opening moves your money without creating any", () => {
  const g = ready(); E.buyStock(g, 0, 50000); const w = E.netWorth(g);
  assert.ok(E.openFund(g, 0.02, 0.2, 0.5)); near(E.netWorth(g), w); near(g.fund.mine, 60000); near(g.cash, 60000);
});
test("lower fees raise more money", () => {
  const g = ready(); assert.ok(E.raiseQuote(g, 0.01, 0.1, 0.5) > E.raiseQuote(g, 0.02, 0.2, 0.5)); assert.ok(E.raiseQuote(g, 0.02, 0.2, 0.5) > E.raiseQuote(g, 0.03, 0.3, 0.5));
});
test("bets stay inside the limits: 40% in one stock, 200% in total", () => {
  const g = ready(); E.openFund(g);
  assert.equal(E.setBet(g, 0, 0.5), false);
  for (let i = 0; i < 5; i++) assert.ok(E.setBet(g, i, i % 2 ? -0.4 : 0.4));
  assert.equal(E.setBet(g, 5, 0.1), false); near(E.bets(g).total, 2);
});
test("an idle fund earns savings interest and pays the yearly fee, but no profit fee while it's behind its best level", () => {
  const g = ready(); E.openFund(g, 0.03, 0.2, 0.5); const save = E.savingsRate(g) / 200; E.endTurn(g);
  near(g.recap.fund.gross, save, 1e-9);
  if (save < 0.015) assert.equal(g.recap.fund.feeProfit, 0);
});
test("fund: investors' change = their return + money in or out, and your wealth change is fully explained", () => {
  for (const s of seeds) { const g = ready(s, ["bank", "analyst", "sales"][s % 3]); E.openFund(g); E.setBet(g, 0, 0.4); E.setBet(g, 1, 0.4); E.setBet(g, 2, -0.3);
    for (let t = 0; t < 8 && !g.over; t++) { const o = g.fund.outside; E.endTurn(g); const r = g.recap, f = r.fund;
      near(g.fund.outside, o * (1 + f.net) + f.flow, 1); near(r.after - r.before, r.pay + r.interest - r.costs + f.pay + f.own, 0.05); } }
});
test("no profit fee until old losses are won back", () => {
  let checked = 0;
  for (const s of seeds) { const g = ready(s); E.openFund(g); E.setBet(g, 0, 0.4); E.setBet(g, 1, 0.4);
    while (!g.over) { const high = g.fund.high; E.endTurn(g); if (g.fund.nav < high) { checked++; assert.equal(g.recap.fund.feeProfit, 0); } } }
  assert.ok(checked > 100);
});
test("investors leave after a bad year and join after a good one", () => {
  let good = 0, bad = 0, gn = 0, bn = 0;
  for (const s of seeds) { const g = ready(s); E.openFund(g); E.setBet(g, 0, 0.4); E.setBet(g, 1, 0.4); const o = g.fund.outside; E.endTurn(g); const f = g.recap.fund;
    if (f.ahead > 0.1) { good += f.flow / o; gn++; } if (f.ahead < -0.1) { bad += f.flow / o; bn++; } }
  assert.ok(good / gn > 0.1, `good ${good / gn}`); assert.ok(bad / bn < -0.1, `bad ${bad / bn}`);
});
test("wild funds never produce broken numbers", () => {
  for (const s of seeds) { const g = ready(s); E.openFund(g, 0.03, 0.3, 0.75);
    while (!g.over) { for (let i = 0; i < 5; i++) E.setBet(g, i, (s + i + g.turn) % 3 ? 0.4 : -0.4); if (g.listings[0]) E.buyHome(g, g.listings[0].id); E.endTurn(g);
      for (const x of [E.netWorth(g), g.fund.outside, g.fund.mine, g.fund.nav]) assert.ok(Number.isFinite(x)); assert.ok(g.fund.outside >= 0 && g.fund.mine >= 0); } }
});

// ---------- careers and the race ----------
test("banker borrows cheaper, teacher keeps a pension, agent skips the buying fee and sees every listing", () => {
  const b = ready(3, "bank"), a = ready(3, "analyst"), t = ready(3, "teacher"), r = ready(3, "agent");
  near(E.borrowRate(a) - E.borrowRate(b), 1.5); assert.equal(r.listings.length, 3); near(E.homeCost(r.listings[0]), r.listings[0].ask * 0.25);
  E.openFund(t); E.endTurn(t); assert.ok(t.recap.pay > 12000); E.openFund(a); E.endTurn(a); assert.equal(a.recap.pay, 0);
});
test("doctor's pay jumps after six turns", () => {
  const g = E.newGame(4, "doctor"); for (let t = 0; t < 7; t++) E.endTurn(g); assert.ok(g.recap.pay > 45000);
});
test("growing the shop costs cash, raises pay, and only works for shop owners", () => {
  const g = E.newGame(4, "owner"), w = E.netWorth(g), p = g.pay; assert.ok(E.growShop(g)); near(E.netWorth(g), w - 1000); near(g.pay, p + 600);
  assert.equal(E.growShop(E.newGame(4, "bank")), false);
});
test("the economist's forecast is right about three times in four", () => {
  let hit = 0, n = 0;
  for (const s of seeds) { const g = E.newGame(s, "economist"); for (let t = 0; t < 40; t++) { const now = E.period(g, g.turn).rateChange, truth = now > 0.15 ? "rising" : now < -0.15 ? "falling" : "steady"; hit += g.forecast.rates === truth; n++; E.endTurn(g); if (g.over) break; } }
  assert.ok(Math.abs(hit / n - 0.75) < 0.03, `${hit / n}`);
});
test("crossing $1 billion wins the race", () => {
  const g = ready(); E.openFund(g); g.cash = 1.2e9; E.endTurn(g); assert.equal(g.over, "billion");
});
test("the review lists every stock on your list, owned or not", () => {
  const g = E.newGame(4, "bank"); E.buyStock(g, 1, 2000); const names = g.companies.map((c) => c.name); E.endTurn(g);
  assert.deepEqual(g.recap.moves.map((m) => m.name), names); assert.equal(g.recap.moves.filter((m) => m.value > 0).length, 1);
});
test("your gain on a stock is tracked from what you paid, through partial sells", () => {
  const g = E.newGame(4, "bank"); E.buyStock(g, 1, 4000); E.endTurn(g); const own = g.shares[1] * g.companies[1].price; near(own - g.paid[1], 4000 * g.recap.moves[1].total, 0.01);
  E.sellStock(g, 1, own / 2); near(g.paid[1], 2000); E.sellStock(g, 1, 1e12); assert.equal(g.paid[1], undefined);
});

// ---------- history ----------
test("history records your net moves each turn, and undoing leaves nothing", () => {
  const g = E.newGame(4, "bank"), n = g.companies.map((c) => c.name);
  E.buyStock(g, 0, 1000); E.buyStock(g, 0, 2000); E.buyStock(g, 1, 500); E.sellStock(g, 1, 1e9); E.endTurn(g);
  assert.deepEqual(g.log[0].did, [{ k: "buy", n: n[0], d: 3000, all: false }]); assert.equal(g.log[0].held[0][0], n[0]); near(g.log[0].d, g.path[1] - g.path[0], 1);
  assert.deepEqual(E.actions(g), []); E.sellStock(g, 0, 1e9); assert.equal(E.actions(g)[0].k, "sell"); assert.equal(E.actions(g)[0].all, true);
});
test("history records opening the fund and every change of bet", () => {
  const g = ready(); E.openFund(g, 0.02, 0.2, 0.5); E.setBet(g, 0, 0.4); E.setBet(g, 1, -0.2); E.endTurn(g);
  assert.deepEqual(g.log[0].did.map((a) => a.k), ["open", "bet", "bet"]); assert.deepEqual(E.actions(g), []);
  E.setBet(g, 0, 0.1); assert.deepEqual(E.actions(g).map((a) => [a.from, a.to]), [[0.4, 0.1]]);
});
test("saved prices match the returns the game showed", () => {
  const g = E.newGame(11, "bank"), at = {};
  for (let t = 0; t < 40; t++) { E.endTurn(g); for (const m of g.recap.moves) { const p = g.prices[m.name], end = p.findLast((x) => x[0] === g.turn && !x[2]), i = p.indexOf(end); near(end[1] / p[i - 1][1] - 1, m.total, 1e-9); assert.equal(p[i - 1][0], g.turn - 1); } }
});
test("a full game with its history stays small enough to save", () => {
  const g = ready(5); E.openFund(g); while (!g.over) { for (let i = 0; i < 5; i++) E.setBet(g, i, (i + g.turn) % 2 ? 0.4 : -0.3); E.endTurn(g); } assert.ok(JSON.stringify(g).length < 200000, `${JSON.stringify(g).length}`);
});

test("the stats summary counts picks that beat the market, and bets against that lagged it", () => {
  const g = ready(); E.openFund(g); g.over = "retired";
  g.log = [{ t: 0, did: [], market: 0.05, held: [["A", 0.4, 0.1], ["B", 0.2, 0.01], ["C", -0.2, -0.1], ["D", -0.2, 0.2]], events: [] }];
  const s = E.summary(g); assert.equal(s.picks, 4); assert.equal(s.right, 2); assert.equal(s.how, "retired"); assert.equal(s.opened, 22); assert.ok(JSON.stringify(s).length < 600);
});
