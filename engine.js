// The rules of the game. No page code in here, so the rules can be tested alone.
// One turn = six months. Every random number comes from the seed, so the same
// seed and the same choices always give the same game.
const Engine = (() => {
  const node = typeof require !== "undefined" && typeof window === "undefined";
  const HIST = node ? require("./history.js") : HISTORY;
  const W = node ? require("./companies.js") : WORLD;
  const { INDUSTRIES, COMPANIES } = W;

  const RULES = {
    turns: 96, startAge: 22, each: 3, skip: { turns: 10, money: 150000 }, win: 1e9, startCash: 10000, goal: 100000, costs: 26000, raise: 0.01, warmup: 16, industries: 8,
    recordTurns: 4, recordShare: 0.20, recordGap: 0.10,
    cardLimit: 15000, cardRate: 0.10,
    down: 0.25, buyFee: 0.03, sellFee: 0.06, rushFee: 0.15, upkeep: 0.35, debtToPay: 5,
    // the fund
    maxBet: 0.4, maxWide: 1, maxTotal: 2, borrowExtra: 1.5, shortFee: 1, bigBet: 2e7,
    officeCost: 15000, officeShare: 0.002, tax: 0.35, minFund: 1200000,
    // how much each layer of a stock's return matters
    cycle: 0.23, surprise: 0.026, value: 0.03, trend: 0.05, crowd: 0.045, shock: 0.012, deals: 0.010,
  };
  // The numbers behind the picks and each job's own feature
  const TUNE = {
    pick: 0.6, deep: 0.66, digs: 3, slot: 0.4,   // how often picks are right, how many you can dig into, and the most the button puts in one
    trial: { right: 0.68, swing: 0.15, chance: 0.6 },
    report: { turns: 2, bonus: 5000, flow: 0.03, contacts: 2 },
    deal: { start: 5000, grow: 2.1, rounds: 5, live: 0.8, liveBad: 0.5, fund: 0.005 },
    plays: { rates: 0.5, inflation: 0.6, economy: 0.1, job: 0.4 },   // how much of the fund (or, before it, of your money) each of the economist's trades uses
    jump: { size: 0.5, from: 3, to: 4, odds: 0.28, usual: 0.18 },   // after rates jump this many points, a recession in the next year is likelier this many turns later
    client: { meets: 2, size: 5e5, fund: 0.015, dinner: 0.02 },
    site: { down: 0.3, gain: 1.3, turns: 3, over: 0.18, most: 2 },
    startup: { share: 0.02, least: 4000 },
    // What the bank that lends to your fund wants you to own yourself, as a share of each position. Bigger positions need more.
    lender: { steps: [[0.15, 0.4], [0.25, 0.5], [1, 0.75]], index: 0.4, bonds: 0.1, hedge: 0.25, most: 0.95, cost: 0.02, sells: 0.5 },
    // What investors look at: return for the risk you took against the market's, over the last five years, and how far you've fallen
    trust: { turns: 10, settle: 4, flow: 0.3, leave: 0.1, first: 0.5, loss: 0.2, falls: [[0.3, 0.2], [0.2, 0.07]], called: 0.1, close: 0.5, away: 6, back: 0.4 },
  };
  const INDEX = "Whole market", BONDS = "Government bonds";   // two things you can always own
  const isWide = (n) => n === INDEX || n === BONDS;

  // ---------- roles ----------
  // pay = every six months after tax. layoff = chance in a bad market (a sixth of that otherwise).
  // Each role has a choice to make every six months. "pay" choices are for the job years,
  // "fund" choices are what that background still does for you once you run a fund.
  const JOBS = {
    owner: { name: "Shop owner", pay: 29000, layoff: 0, contacts: 0.7, focus: {
      pay: [["fair", "Charge normal prices"], ["low", "Charge less to win customers"], ["high", "Charge more while you can"]],
      fund: [["fair", "Charge normal prices"], ["low", "Charge less to win customers"], ["high", "Charge more while you can"]] } },
    analyst: { name: "Fund analyst", pay: 29500, layoff: 0.12, contacts: 1, covers: { pay: 1, fund: 2 }, pick: 0.6, focus: { pay: [], fund: [] } },
    bank: { name: "Investment banker", pay: 31500, layoff: 0.20, contacts: 4, focus: {
      pay: [["safe", "Work on small, safe deals"], ["big", "Work on one huge deal"], ["listen", "Find out who's for sale"]],
      fund: [["loans", "Get your fund cheaper loans"], ["big", "Work on one huge deal"], ["listen", "Find out who's for sale"]] } },
    economist: { name: "Fed economist", pay: 29500, layoff: 0.02, contacts: 1.5, focus: {
      pay: [["economy", "Study the economy"], ["rates", "Study interest rates"], ["inflation", "Study inflation"]],
      fund: [["economy", "Study the economy"], ["rates", "Study interest rates"], ["inflation", "Study inflation"]] } },
    sales: { name: "Sales rep", pay: 26000, layoff: 0.03, contacts: 1, focus: {
      pay: [["sell", "Close deals for commission"], ["meet", "Get to know wealthy clients"]],
      fund: [["raise", "Take new investors to dinner"], ["calm", "Call your worried investors"]] } },
    agent: { name: "Real estate agent", pay: 26000, layoff: 0, contacts: 1.5, insider: true, focus: {
      pay: [["show", "Show homes for commission"], ["scout", "Scout for bargains"]],
      fund: [["scout", "Scout for bargains"], ["rent", "Look after your tenants"]] } },
    doctor: { name: "Doctor", pay: 27500, layoff: 0, contacts: 1.5, training: 6, jump: 1.75, parttime: 0.35, focus: {
      pay: [["hospital", "Work normal hours"], ["extra", "Take extra shifts"], ["trials", "Read drug trial results"]],
      fund: [["clinic", "See patients one day a week"], ["trials", "Read drug trial results"]] } },
    teacher: { name: "Teacher", pay: 27500, layoff: 0, contacts: 1.5, costs: 23500, pension: 0.6, focus: {
      pay: [["classes", "Teach extra classes"], ["mentor", "Mentor your best students"]], fund: [] } },
  };
  // Industries where a role can see customers up close
  const SEES = { owner: ["stores", "food", "travel", "fashion"], doctor: ["biotech", "health"], agent: ["building"] };
  const SHOP = { open: 40000, max: 8, first: 29000, each: 6200, fade: 0.93, manager: 9000, worth: 4,
    ups: { goods: { name: "Better products", cost: 36000, does: "Every shop earns 15% more." }, cards: { name: "Loyalty cards", cost: 30000, does: "You win a few customers every six months." }, online: { name: "Online orders", cost: 60000, does: "Sales rise 8%, and recessions hurt half as much." } },
    city: { needs: 4, cost: 350000, each: 34000, fade: 0.95, max: 12, worth: 6 },
    franchise: { needs: 3, cost: 600000, pays: 6000, max: 150, worth: 8 },
    list: { needs: 1e6, worth: 11, fee: 0.07 } };
  const TEAM = {
    research: { name: "Researchers", costs: [60000, 240000, 900000], does: "Each one covers an industry and tells you which stocks should beat the market. They're right about 6 times in 10, and more often when you dig deeper." },
    traders: { name: "Traders", costs: [80000, 300000, 1200000], does: "Big funds move prices against themselves when they trade. Each trader cuts that cost." },
    relations: { name: "Investor relations", costs: [50000, 200000, 800000], does: "Fewer investors leave after a bad stretch, and more join after a good one." },
  };

  const PLACES = [
    { name: "Duplex", where: "Old factory city",  col: 5, value: 80000,  rent: 0.095 },
    { name: "Condo",  where: "Beach town",        col: 6, value: 120000, rent: 0.082 },
    { name: "House",  where: "Pricey coast city", col: 7, value: 200000, rent: 0.066 },
    // Bigger buildings open up as you get richer. The bank cares about their rent, not your paycheck.
    { name: "Apartment building", where: "Growing suburb", big: true, value: 1.1e6, rent: 0.088, needs: 200000 },
    { name: "Shopping center", where: "Highway town", big: true, value: 7e6, rent: 0.09, needs: 1.5e6 },
    { name: "Office tower", where: "Downtown", big: true, value: 45e6, rent: 0.092, needs: 1e7 },
  ];
  // What you charge. empty = the chance it sits empty for half of the six months
  const RENTS = { low: { name: "Low", rent: 0.93, empty: 0.02 }, fair: { name: "Fair", rent: 1, empty: 0.09 }, high: { name: "High", rent: 1.14, empty: 0.30 } };
  const SHAPE = { Solid: { ask: 1.02, repair: 0.06 }, Dated: { ask: 0.96, repair: 0.20 }, Rough: { ask: 0.88, repair: 0.45 } };

  // ---------- random numbers ----------
  function rand(g) {
    g.rng = (g.rng + 0x6d2b79f5) | 0;
    let t = Math.imul(g.rng ^ (g.rng >>> 15), 1 | g.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const bell = (g) => Math.sqrt(-2 * Math.log(1 - rand(g))) * Math.cos(2 * Math.PI * rand(g));
  const pick = (g, list) => list[Math.floor(rand(g) * list.length)];
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const r4 = (x) => Math.round(x * 1e4) / 1e4;

  // ---------- the economy: real stretches of history in a new order ----------
  // US recessions, by half-year, from the official dates
  const SHRINK = new Set(["1975.1", "1980.1", "1981.2", "1982.1", "1982.2", "1990.2", "1991.1", "2001.1", "2001.2", "2008.1", "2008.2", "2009.1", "2020.1"]);
  const shrinks = (i) => !!HIST[i] && SHRINK.has(HIST[i][0] + "." + HIST[i][1]);
  const PHASES = ["shrinking", "recovering", "growing", "slowing"];
  const phaseOf = HIST.map((_, i) => shrinks(i) ? 0 : shrinks(i - 1) || shrinks(i - 2) || shrinks(i - 3) ? 1 : shrinks(i + 1) || shrinks(i + 2) ? 3 : 2);
  const LEVEL = [-1, 0.05, 0.35, 0.3];   // how good each phase is for profits
  // The next stretch has to fit: rates start close to where the last one ended, and a
  // recession leads to a recovery, not to a boom. Nothing from the last ten years comes back.
  function shuffleHistory(g, turns) {
    const order = g.order || (g.order = []);
    while (order.length < turns) {
      const len = 4 + Math.floor(rand(g) * 4), all = new Set(order), recent = new Set(order.slice(-20)), last = order[order.length - 1];
      const open = (taken) => {
        const out = [];
        for (let i = 0; i + len <= HIST.length; i++) {
          let free = i !== last + 1;
          for (let k = i; k < i + len; k++) if (taken.has(k)) free = false;
          if (free) out.push(i);
        }
        return out;
      };
      const gap = (i) => (last === undefined ? 0 : Math.abs(HIST[i][4] - HIST[last][4]));
      const fits = (i) => last === undefined || [[0, 1], [1, 2], [2, 3], [3, 0]][phaseOf[last]].includes(phaseOf[i]);
      const fresh = open(all), any = open(recent);
      const choice = [fresh.filter((i) => gap(i) <= 1 && fits(i)), any.filter((i) => gap(i) <= 1 && fits(i)), any.filter((i) => gap(i) <= 1),
        [any.reduce((a, b) => (gap(b) < gap(a) ? b : a))]].find((x) => x.length);
      const s = pick(g, choice);
      for (let k = s; k < s + len; k++) order.push(k);
    }
  }
  // t can be negative: those are the years before the game, which the charts show
  function period(g, t) {
    const i = g.order[t + RULES.warmup], r = HIST[i], next = HIST[i + 1] || r;
    return { i, year: r[0], market: r[2], inflation: r[3], rate: r[4], rateChange: next[4] - r[4], homes: { 5: r[5], 6: r[6], 7: r[7] }, home: (r[5] + r[6] + r[7]) / 3, phase: phaseOf[i] };
  }
  const bondReturn = (p) => p.rate / 200 - 0.065 * p.rateChange;   // interest, and prices fall when rates rise
  const rateNow = (g) => period(g, Math.min(g.turn, RULES.turns - 1)).rate;
  const mortgageRate = (g) => rateNow(g) + 1.8;
  const borrowRate = (g) => rateNow(g) + (g.job === "bank" && g.focus === "loans" ? -1 : g.job === "bank" ? 0.5 : RULES.borrowExtra);
  const savingsRate = (g) => Math.max(0.25, rateNow(g) - 1.5);

  // ---------- companies ----------
  // What you can see: price, profit, growth, margin, debt, the last report, insiders, the headline, the price chart.
  // What you can't: moat (how hard it is to copy), pulse (is business better or worse than people think), crowd (how loved it is).
  const cycleOf = (s) => s.turns.reduce((x, a, k) => x + INDUSTRIES[s.key].cycles[k][1] * Math.sin(a), 0);
  const levelOf = (s, econ) => cycleOf(s) + INDUSTRIES[s.key].economy * econ;   // industry profits against normal, in logs
  const normal = (g, c) => c.lever * levelOf(g.sectors[c.ind], g.econ);         // the same for one company
  const pe = (c) => c.price / c.earn;
  const longRun = (c) => 3 + 5 * c.moat + 0.35 * c.growth;                      // growth it can keep up for years
  const rateLift = (rate) => clamp(1.25 - 0.045 * rate, 0.6, 1.2);
  const fairPe = (g, c) => (7 + 1.35 * longRun(c)) * rateLift(rateNow(g));       // what it would be worth on a normal year's profits
  const interestLoad = (g, c) => c.debt * (rateNow(g) + 2) / 100;               // share of profits that goes to lenders
  // Sales over the last year: the company's own growth plus inflation, a little uneven. The same answer every time you look.
  const salesGrowth = (g, c) => { let h = g.turn + 7; for (const x of c.name) h = (Math.imul(h, 31) + x.charCodeAt(0)) | 0; return Math.round(c.growth * 0.9 + ((1 + period(g, g.turn - 1).inflation) ** 2 - 1) * 60 + ((h >>> 0) % 1000 / 1000 - 0.5) * 3); };
  const cover = (g, c) => (interestLoad(g, c) > 0.02 ? Math.exp(normal(g, c)) / interestLoad(g, c) : 50);
  function makeCompany(g, ind, taken) {
    const I = INDUSTRIES[ind], free = COMPANIES[ind].filter(([n]) => !taken.has(n)), unseen = free.filter(([n]) => !g.avoid.includes(n)), [name, does] = pick(g, unseen.length ? unseen : free);
    const c = { name, does, ind, moat: clamp(0.5 + 0.28 * bell(g), 0.05, 0.98), growth: clamp(I.growth + 4 * bell(g), -4, 30), beta: Math.max(0.2, I.beta * (0.85 + 0.3 * rand(g))),
      luck: I.luck * (0.7 + 0.25 * rand(g)), lever: 0.7 + 0.7 * rand(g), debt: Math.max(0, (ind === "power" || ind === "travel" || ind === "building" ? 3.6 : 2.2) + 2.2 * bell(g)),
      pulse: bell(g), crowd: 0.5 * bell(g), beat: 0, price: 15 + 70 * rand(g), prices: [], moves: [] };
    c.earn = c.price / (fairPe(g, c) * Math.exp(0.3 * bell(g))) * Math.exp(normal(g, c));
    return c;
  }
  const byName = (g, n) => g.companies.find((c) => c.name === n);
  const yearMove = (c) => c.moves.slice(-2).reduce((x, m) => x * (1 + m[0]) / (1 + m[1]), 1) - 1;   // against the market

  // ---------- how every stock's return is decided ----------
  // The next six months are worked out at the start of the turn, from the world as it is.
  // That lets clues, research and forecasts point at something real. Nothing you do changes it.
  //   market   = the real market that half-year, times how sensitive the stock is
  //   industry = where the industry is in its own cycle, plus rates, inflation and home prices
  //   profits  = did it earn more or less than people expected
  //   price    = cheap stocks drift up and expensive ones drift down, measured on a normal year's profits
  //   mood     = recent winners keep going for a while, and loved stocks fall hard
  //   luck     = everything nobody could know
  function decide(g, t) {
    const now = period(g, t), econ0 = g.econ, econ1 = 0.4 * econ0 + 0.6 * LEVEL[now.phase], sectors = {}, D = { t, econ: econ1, sectors, stocks: {} };
    for (const [key, s] of Object.entries(g.sectors)) {
      const I = INDUSTRIES[key], turns = s.turns.map((a, k) => a + 2 * Math.PI / I.cycles[k][0] * clamp(1 + 0.35 * bell(g), 0.2, 1.9)), next = { key, turns };
      const change = levelOf(next, econ1) - levelOf(s, econ0), shift = cycleOf(next) - cycleOf(s);
      sectors[key] = { turns, change, move: RULES.cycle * (shift + 0.5 * (change - shift)) + I.rates * now.rateChange + I.inflation * (now.inflation - 0.017) + I.homes * (now.home - 0.024), shock: 0.03 * bell(g) };
    }
    const beta = g.companies.reduce((x, c) => x + c.beta, 0) / g.companies.length;
    const rows = g.companies.map((c) => {
      const S = sectors[c.ind], tight = cover(g, c), noise = bell(g);
      const surprise = RULES.surprise * (c.pulse + 0.9 * noise), hurt = surprise < 0 && c.crowd > 0.5 ? 1.7 : 1;
      const gap = Math.log(fairPe(g, c) / pe(c)) + normal(g, c);
      const trend = clamp(yearMove(c), -0.5, 0.5);
      return { c, S, surprise, industry: S.move, profits: surprise * hurt, price: clamp(RULES.value * gap, -0.035, 0.035), mood: RULES.trend * trend - RULES.crowd * c.crowd * Math.abs(c.crowd),
        strain: tight < 2.2 ? -0.025 : 0, luck: S.shock + c.luck * bell(g), roll: rand(g), deal: rand(g), extra: rand(g), tight };
    });
    // The index is the market, so everything except luck is measured against the average stock
    for (const k of ["industry", "profits", "price", "mood"]) { const avg = rows.reduce((x, r) => x + r[k], 0) / rows.length; for (const r of rows) r[k] -= avg; }
    for (const r of rows) {
      const { c } = r; let event = null, luck = r.luck;
      const market = (c.beta / beta) * (1 + (c.debt > 4 ? 0.15 : 0)) * now.market;
      if (r.tight < 1.9 && r.roll < (r.tight < 1.2 ? 0.25 : 0.08)) { event = "bust"; luck = -0.9 - market - r.industry; }
      else if (r.roll > 1 - RULES.shock) { event = W.SHOCKS[Math.floor(r.extra * W.SHOCKS.length)]; luck -= 0.35; }
      else if (r.deal < RULES.deals * (c.moat > 0.5 ? 1.5 : 0.6) * (r.price > 0 ? 1.4 : 0.7)) { event = "bought"; luck = 0.24 + 0.16 * r.extra; }
      const trial = t === g.turn && !event && (g.trials || []).find((x) => x.n === c.name);
      if (trial) luck += 2 * TUNE.trial.swing * (trial.pass ? 1 - trial.odds : -trial.odds);   // the less likely it was, the bigger the jump
      const parts = { market, industry: r.industry, profits: r.profits + r.strain, price: r.price, mood: r.mood, luck };
      let total = Object.values(parts).reduce((a, b) => a + b, 0);
      const real = clamp(total, -0.95, 1.8); parts.luck += real - total; total = real;
      D.stocks[c.name] = { total, parts, event, surprise: r.surprise };
    }
    return D;
  }
  // Six months pass for the companies themselves
  function live(g, D) {
    const now = period(g, D.t), left = [];
    for (const c of g.companies) {
      const d = D.stocks[c.name], S = D.sectors[c.ind];
      const gap = Math.log(fairPe(g, c) / pe(c)) + normal(g, c);
      c.price *= 1 + d.total;
      c.earn *= Math.exp(-0.09 * gap);   // the market is often right: many cheap companies are cheap because profits are about to sag
      c.earn *= Math.exp(c.growth / 200 + 0.012 + c.lever * S.change + d.surprise + now.inflation * 0.3);
      c.beat = d.surprise; c.last = d.total; c.why = d.parts;
      c.growth = clamp(c.growth + 0.10 * (longRun(c) * 0.9 - c.growth) + 22 * d.surprise + 0.9 * bell(g), -12, 40);
      c.pulse = clamp(0.62 * c.pulse + 0.78 * bell(g), -2.4, 2.4);
      c.crowd = clamp(0.75 * c.crowd + 1.3 * (d.total - now.market) + 0.18 * bell(g), -1.2, 1.2);
      c.moat = clamp(c.moat + 0.03 * bell(g), 0.03, 0.98);
      c.debt = clamp(c.debt * Math.exp(-0.02 - 0.6 * d.surprise) + 0.25 * bell(g), 0, 12);
      c.prices.push(r4(c.price)); c.moves.push([r4(d.total), r4(now.market)]); if (c.moves.length > 4) c.moves.shift();
      if (d.event === "bust" || d.event === "bought") left.push(c);
    }
    for (const [key, s] of Object.entries(g.sectors)) { s.turns = D.sectors[key].turns; }
    g.econ = D.econ;
    for (const s of Object.values(g.sectors)) s.past.push(Math.round(Math.exp(levelOf(s, g.econ)) * 100));
    g.index.push(r4(g.index[g.index.length - 1] * (1 + now.market)));
    g.bonds.push(r4(g.bonds[g.bonds.length - 1] * (1 + bondReturn(now))));
    // Profits across the whole market catch up with prices over time, so P/Es stay believable
    const drift = g.companies.reduce((x, c) => x + Math.log(pe(c) / fairPe(g, c)) + normal(g, c), 0) / g.companies.length;
    for (const c of g.companies) c.earn *= Math.exp(0.25 * drift);
    return left;
  }
  function replace(g, gone) {   // a new company joins the market in the same industry
    for (const c of gone) {
      const taken = new Set(g.companies.map((x) => x.name)), i = g.companies.indexOf(c), fresh = makeCompany(g, c.ind, taken);
      fresh.fresh = true; fresh.prices = [r4(fresh.price)]; fresh.since = g.turn;
      g.companies[i] = fresh; if (g.gone) g.gone[c.name] = { prices: c.prices, since: c.since };
    }
  }

  // ---------- clues ----------
  // Headlines and insiders follow the company's real pulse, but they're wrong some of the time
  function newClues(g) {
    for (const c of g.companies) {
      const truth = c.pulse > 0 ? 1 : -1, strong = Math.abs(c.pulse);
      const from = (list) => { const own = list.filter((n) => n[1] === c.ind), any = list.filter((n) => !n[1]); return pick(g, own.length && rand(g) < 0.55 ? own : any)[0]; };
      const x = rand(g);
      if (Math.abs(c.crowd) > 0.7 && x < 0.35) c.news = pick(g, c.crowd > 0 ? W.HYPE : W.HATED);
      else if (x < 0.35 + 0.3 * Math.min(strong, 1.5)) c.news = from((rand(g) < 0.82 ? truth : -truth) > 0 ? W.GOOD : W.BAD);
      else c.news = rand(g) < 0.4 ? pick(g, W.QUIET) : null;
      const act = rand(g) < 0.22 + 0.2 * strong ? (rand(g) < 0.78 ? truth : -truth) : 0;
      c.insiders = act > 0 ? "Buying" : act < 0 ? "Selling" : "Quiet";
      c.expect = Math.round(c.growth + 5 * Math.max(0, c.crowd) - 3 * Math.max(0, -c.crowd) + 1.5 * bell(g));   // loved companies get rosy forecasts
      c.margin = Math.round(clamp(4 + 20 * c.moat + 3 * normal(g, c) + 1.5 * bell(g), 1, 38));
    }
    // What people in the industry say about new supply. Too much of it is how good times end.
    for (const s of Object.values(g.sectors)) {
      const I = INDUSTRIES[s.key], rising = s.turns.reduce((x, a, k) => x + I.cycles[k][1] / I.cycles[k][0] * Math.cos(a), 0) / I.cycles.reduce((x, c) => x + c[1] / c[0], 0) + 0.3 * bell(g);
      const lvl = levelOf(s, g.econ), size = I.cycles.reduce((x, c) => x + c[1], 0) * 0.5 + 0.03;
      s.demand = lvl > size * 0.6 ? "Strong" : lvl < -size * 0.6 ? "Weak" : "Normal";
      s.supply = rising > 0.35 ? "Short" : rising < -0.35 ? "Too much coming" : "Balanced";
    }
    newOffers(g);
    const D = g.next = decide(g, g.turn);
    const beats = (c) => D.stocks[c.name].total > period(g, g.turn).market;
    const call = (c, p) => (rand(g) < p) === beats(c) ? 1 : -1;
    g.calls = {};
    for (const c of g.companies) { const luck = rand(g); c.dice = r4(luck); }
    research(g);
    // The economist's forecast, the banker's rumors
    g.forecast = null;
    if (g.job === "economist") {
      const now = period(g, g.turn), before = period(g, g.turn - 1), way = (x, gap) => (x > gap ? "rise" : x < -gap ? "fall" : "hold steady");
      const roll = { rates: rand(g), inflation: rand(g), economy: rand(g) }, other = rand(g);
      const say = (key, truth, all) => { const wrong = all.filter((x) => x !== truth); return { sure: roll[key] < 0.92, rough: roll[key] < 0.62, truth, wrong: wrong[Math.floor(other * wrong.length)] }; };
      g.forecast = { rates: say("rates", way(now.rateChange, 0.15), ["rise", "fall", "hold steady"]), inflation: say("inflation", way(now.inflation - before.inflation, 0.003), ["rise", "fall", "hold steady"]),
        economy: say("economy", now.market < -0.05 ? "bad" : now.market > 0.12 ? "good" : "normal", ["bad", "good", "normal"]) };
    }
    g.rumors = null;
    if (g.job === "bank") {
      const real = g.companies.filter((c) => D.stocks[c.name].event === "bought").map((c) => c.name), fake = pick(g, g.companies.filter((c) => !real.includes(c.name))).name;
      g.rumors = [...(rand(g) < 0.85 ? real : []), ...(rand(g) < 0.18 ? [fake] : [])];
    }
  }
  // Who tells you which stocks should beat the market. Works out the same answer however often it runs.
  const seat = (g) => (g.stage === "fund" ? "fund" : "pay");
  const coverage = (g) => (JOBS[g.job].covers ? JOBS[g.job].covers[seat(g)] : 0) + (g.fund ? g.fund.team.research : 0) + (g.fund && g.students ? Math.min(3, Math.floor(g.students / 4)) : 0);
  function research(g) {
    const D = g.next, market = period(g, g.turn).market;
    g.calls = {};
    // An ordinary pick is right a bit more than half the time. Digging into a company is a fresh, better look.
    const add = (c, right, who) => { const deep = (g.digs || []).includes(c.name), p = deep ? TUNE.deep : right, roll = deep ? (c.dice * 7919.631 + 0.377) % 1 : c.dice; g.calls[c.name] = { up: (roll < p) === (D.stocks[c.name].total > market), who, right: p, deep }; };
    const see = SEES[g.job] || [], able = g.job === "owner" || g.job === "agent" || (g.job === "doctor" && g.focus === "trials" && g.turn >= JOBS.doctor.training);
    if (able) for (const c of g.companies) if (see.includes(c.ind)) add(c, TUNE.pick, "you");
    g.covered = (g.covered || []).filter((k) => g.sectors[k]).slice(0, coverage(g));
    for (const k of Object.keys(g.sectors)) if (g.covered.length < coverage(g) && !g.covered.includes(k) && !(able && see.includes(k))) g.covered.push(k);
    const right = JOBS[g.job].pick || TUNE.pick;
    for (const c of g.companies) if (g.covered.includes(c.ind) && !(g.calls[c.name]?.right >= right)) add(c, right, "team");
  }
  const digsLeft = (g) => (Object.keys(g.calls).length ? TUNE.digs - (g.digs || []).length : 0);
  function dig(g, n) { if (g.over || !g.calls[n] || g.calls[n].deep || digsLeft(g) < 1) return false; g.digs = [...(g.digs || []), n]; research(g); return true; }
  const forecast = (g) => {   // what the economist would say, given what she chose to study
    if (!g.forecast) return null;
    const out = {}; for (const k of ["economy", "rates", "inflation"]) { const f = g.forecast[k]; out[k] = { say: (g.focus === k ? f.sure : f.rough) ? f.truth : f.wrong, sure: g.focus === k }; }
    return out;
  };
  const rumors = (g) => (g.job === "bank" && g.focus === "listen" ? g.rumors : null);

  // ---------- roles: choices ----------
  const choices = (g) => (g.job === "doctor" && g.turn < JOBS.doctor.training && !g.fund ? [] : JOBS[g.job].focus[seat(g)]);
  function setFocus(g, f) {
    if (g.over || f === g.focus || !choices(g).some(([k]) => k === f)) return false;
    g.focus = f; research(g); if (g.job === "agent") newListings(g, true); return true;
  }
  function setCover(g, key) {   // swap which industry your research covers. The oldest pick drops out.
    if (g.over || !coverage(g) || !g.sectors[key] || g.covered.includes(key)) return false;
    g.covered = [...g.covered, key].slice(-coverage(g)); research(g); return true;
  }
  // The shop. Customers come and go with your prices and with the economy.
  const shopEach = (g) => Array.from({ length: g.shop.n }, (_, i) => (i ? SHOP.each * SHOP.fade ** (i - 1) : SHOP.first)).reduce((a, b) => a + b, 0);
  const has = (g, k) => (g.shop.ups || []).includes(k), today = (g) => g.costs / RULES.costs;   // today = a starting dollar in today's money
  const cityEach = (g, i = g.shop.cities || 0) => SHOP.city.each * SHOP.city.fade ** i;
  function shopParts(g, econ = g.econ) {   // what your own shops, your other cities and your franchises each bring in
    const s = g.shop, m = { fair: 1, low: 0.82, high: 1.2 }[g.focus] || 1, crowd = clamp(1 + (has(g, "online") ? 0.12 : 0.24) * (econ - 0.25), 0.7, 1.1), k = s.customers * crowd * today(g), lift = (has(g, "goods") ? 1.15 : 1) * (has(g, "online") ? 1.08 : 1);
    const cities = Array.from({ length: s.cities || 0 }, (_, i) => cityEach(g, i)).reduce((a, b) => a + b, 0);
    return { shops: shopEach(g) * m * lift * k - (g.fund && g.fund.outside > 0 ? SHOP.manager * today(g) : 0), cities: cities * m * lift * k, fees: (s.stores || 0) * SHOP.franchise.pays * k * Math.sqrt(m) };
  }
  function shopProfit(g, econ = g.econ) { if (!g.shop) return 0; const p = shopParts(g, econ); return p.shops + p.cities + p.fees; }
  const shopOwn = (g) => (g.shop ? g.shop.own ?? 1 : 0), shopPay = (g, econ) => shopProfit(g, econ) * shopOwn(g);
  const shopCost = (g) => SHOP.open * today(g), upCost = (g, k) => SHOP.ups[k].cost * today(g) * (1 + 0.35 * (g.shop.n - 1)), cityCost = (g) => SHOP.city.cost * today(g), franchiseCost = (g) => SHOP.franchise.cost * today(g);
  // What the whole business would sell for. On the stock market people pay more for it, and most of all when interest rates are low.
  function shopPrice(g, listed = g.shop.listed) {
    const p = shopParts(g, 0.25), own = p.shops - SHOP.first * 0.65 * g.shop.customers * today(g);
    return Math.max(0, listed ? SHOP.list.worth * rateLift(rateNow(g)) * (own + p.cities + p.fees) : SHOP.worth * own + SHOP.city.worth * p.cities + SHOP.franchise.worth * p.fees);
  }
  const shopWorth = (g) => (g.shop ? shopPrice(g) * shopOwn(g) : 0);
  const shopSpent = (g) => ((g.shop.n - 1) * shopCost(g) + (g.shop.ups || []).reduce((x, k) => x + upCost(g, k), 0) + (g.shop.cities || 0) * cityCost(g)) * 0.7;
  const note = (g, text) => { (g.homeLog = g.homeLog || []).push({ k: "note", n: text }); return true; };
  function buyUp(g, k) { if (g.over || !g.shop || !SHOP.ups[k] || has(g, k) || g.cash < upCost(g, k)) return false; g.cash -= upCost(g, k); g.shop.ups = [...(g.shop.ups || []), k]; return note(g, `Your shops got ${SHOP.ups[k].name.toLowerCase()}`); }
  const canCity = (g) => !!g.shop && g.shop.n >= SHOP.city.needs, canFranchise = (g) => !!g.shop && (g.shop.cities || 0) >= SHOP.franchise.needs, canList = (g) => !!g.shop && g.shop.stores !== undefined && !g.shop.listed && shopProfit(g, 0.25) >= SHOP.list.needs * today(g);
  function openCity(g) { if (g.over || !canCity(g) || (g.shop.cities || 0) >= SHOP.city.max || g.cash < cityCost(g)) return false; g.cash -= cityCost(g); g.shop.cities = (g.shop.cities || 0) + 1; return note(g, "Opened shops in a new city"); }
  function franchise(g) { if (g.over || !canFranchise(g) || g.shop.stores !== undefined || g.cash < franchiseCost(g)) return false; g.cash -= franchiseCost(g); g.shop.stores = 5; g.shop.pace = "steady"; return note(g, "Started selling franchises"); }
  function setPace(g, p) { if (g.over || !g.shop || g.shop.stores === undefined || !["steady", "fast"].includes(p) || g.shop.pace === p) return false; g.shop.pace = p; return true; }
  function listShop(g, share) {   // sell part of the business on the stock market, and keep running it
    if (g.over || !canList(g) || !(share > 0 && share <= 0.5)) return false;
    const got = shopPrice(g, true) * share * (1 - SHOP.list.fee); g.shop.listed = g.turn + 1; g.shop.own = 1 - share; g.cash += got; return note(g, `Took your business public and sold ${Math.round(share * 100)}% of it for ${money(got)}`);
  }
  function sellShare(g) { if (g.over || !g.shop?.listed || shopOwn(g) < 0.15) return false; const got = shopPrice(g) * 0.1 * 0.98; g.shop.own = r4(shopOwn(g) - 0.1); g.cash += got; return note(g, `Sold another 10% of your business for ${money(got)}`); }
  function openShop(g) {
    if (g.over || !g.shop || g.shop.n >= SHOP.max || g.cash < shopCost(g)) return false;
    g.cash -= shopCost(g); g.shop.n++; return true;
  }
  function sellShops(g) {   // only once you run a fund, because until then it's your job
    if (g.over || !g.shop || !g.fund) return false;
    g.cash += shopWorth(g); g.shop = null; return true;
  }
  const myHome = (g, id) => (g.over ? null : g.homes.find((x) => x.id === id)), homeDid = (g, k, h, d) => { (g.homeLog = g.homeLog || []).push({ k, n: PLACES[h.place].name, d: Math.round(d) }); return true; };
  const fixCost = (h) => h.value * (h.shape === "Rough" ? 0.10 : 0.05);
  function fixHome(g, id) {   // agents know good builders, so for them repairs add much more than they cost
    const h = myHome(g, id); if (!h || h.shape === "Solid" || g.cash < fixCost(h)) return false;
    const rough = h.shape === "Rough", pro = g.job === "agent", cost = fixCost(h);
    g.cash -= cost; h.value *= rough ? (pro ? 1.17 : 1.11) : (pro ? 1.08 : 1.055); h.rent *= rough ? 1.12 : 1.05; h.shape = "Solid"; return homeDid(g, "fix", h, cost);
  }
  function setRent(g, id, level) { const h = myHome(g, id); if (!h || !RENTS[level] || (h.level || "fair") === level) return false; h.level = level; return true; }
  // Borrow against what you own. You get cash today, and the whole loan moves to today's rate.
  const share = (h) => (PLACES[h.place].big ? 0.65 : 0.75), REFI = 0.02;
  function cashOut(g, h) { const loan = h.value * share(h), room = PLACES[h.place].big ? Infinity : debtRoom(g) + h.loan; return Math.min(loan, room) * (1 - REFI) - h.loan; }
  function borrow(g, id) { const h = myHome(g, id), cash = h ? cashOut(g, h) : 0; if (!h || h.selling || cash < h.value * 0.04) return false; h.loan = (h.loan + cash) / (1 - REFI); h.rate = mortgageRate(g); g.cash += cash; return homeDid(g, "borrow", h, cash); }
  const cutCost = (h) => h.loan * REFI, canCut = (g, h) => h.loan > 0 && h.rate - mortgageRate(g) > 0.6;
  function cutRate(g, id) { const h = myHome(g, id); if (!h || !canCut(g, h) || g.cash < cutCost(h)) return false; g.cash -= cutCost(h); h.rate = mortgageRate(g); return homeDid(g, "rate", h, 0); }
  const teamCost = (g, key, level) => TEAM[key].costs.slice(0, level).reduce((a, b) => a + b, 0) * g.costs / g.fund.openCosts;
  const payroll = (g) => Object.keys(TEAM).reduce((x, k) => x + teamCost(g, k, g.fund.team[k]), 0);
  function hire(g, key, by) {
    const n = g.fund ? g.fund.team[key] + by : -1;
    if (g.over || n < 0 || n > 3) return false;
    g.fund.team[key] = n; research(g); return true;
  }

  // ---------- each job's own feature ----------
  const DRUGS = ["a heart drug", "a cancer drug", "a diabetes drug", "an asthma drug", "a migraine drug", "a sleep drug", "an arthritis drug", "a vaccine", "a skin drug", "an allergy drug"];
  const DEALS = ["Two trucking companies want to merge", "A family is selling its candy business", "An airline wants to buy a smaller one", "A grocery chain is up for sale", "A phone company wants to split in two", "Two hospitals want to combine", "A toy maker is looking for a buyer", "A bus company wants to buy its rival"];
  const PEOPLE = ["Maria Lopes", "Dev Anand", "Grace Obi", "Walter Finch", "Hana Sato", "Luis Ortega", "Priya Nair", "Tom Becker", "Amara Cole", "Eli Stone", "Rosa Klein", "Omar Haddad", "June Park", "Victor Lind", "Nadia Petrov", "Sam Whitlock"];
  const WISHES = { calm: "Never lose more than 8% in six months", beat: "Stay ahead of the market over a year", kind: "Keep bets against stocks under 30%" };
  const IDEAS = ["an app that finds lost pets", "better school lunches", "cheap hearing aids", "a robot that sorts trash", "homework help by text", "bikes for hilly towns", "a farm on a rooftop", "batteries for old houses", "a game about chemistry", "shoes that grow with kids", "repair kits for laptops", "a faster way to test water"];
  const SITES = [{ place: 2, name: "A row of houses", cost: 260000, needs: 90000 }, { place: 3, name: "An apartment building", cost: 1.3e6, needs: 500000 }, { place: 4, name: "A shopping center", cost: 8e6, needs: 3.5e6 }, { place: 5, name: "An office tower", cost: 5e7, needs: 2.2e7 }];
  // What turns up at the start of each turn. Only your own job's things use up random numbers.
  function newOffers(g) {
    if (g.job === "doctor") {
      g.study = null; g.trials = g.turn < JOBS.doctor.training - 1 ? [] : g.companies.filter((c) => ["biotech", "health"].includes(c.ind)).filter(() => rand(g) < TUNE.trial.chance)
        .map((c) => { const odds = [0.35, 0.5, 0.65][Math.floor(rand(g) * 3)]; return { n: c.name, drug: pick(g, DRUGS), odds, pass: rand(g) < odds, dice: r4(rand(g)) }; });
    }
    if (g.job === "bank" && !g.deal) g.deal = { n: pick(g, DEALS), round: 0, plan: "push" };
    if (g.job === "economist") { g.plays = []; delete g.macro; }
    if (g.job === "sales") {
      g.leads = g.leads || []; const known = new Set([...g.leads, ...(g.clients || [])].map((c) => c.n));
      while (g.leads.length < 3) { const n = pick(g, PEOPLE.filter((x) => !known.has(x))); if (!n) break; known.add(n); g.leads.push({ n, wish: pick(g, Object.keys(WISHES)), big: r4(0.6 + 0.9 * rand(g)), met: 0 }); }
      if (!g.leads.some((l) => l.n === g.lead)) g.lead = g.leads[0]?.n;
    }
    if (g.job === "teacher") {
      g.pitches = []; const odds = Math.min(0.75, 0.13 * g.students);
      for (let i = 0; i < 2; i++) if (rand(g) < odds) g.pitches.push({ id: g.turn * 2 + i, n: pick(g, PEOPLE.filter((x) => ![...(g.startups || []), ...g.pitches].some((y) => y.n === x)).concat(PEOPLE[0]).slice(0, 15)), idea: pick(g, IDEAS), star: rand(g) < 0.35, ask: Math.round(Math.max(TUNE.startup.least * today(g), TUNE.startup.share * netWorth(g)) / 100) * 100 });
    }
  }
  // Doctor: read one trial before the results are out
  const canStudy = (g) => g.job === "doctor" && g.focus === "trials" && !g.study && (g.trials || []).length > 0;
  function study(g, n) { if (g.over || !canStudy(g) || !g.trials.some((t) => t.n === n)) return false; g.study = n; return true; }
  function verdict(g) { const t = g.job === "doctor" && g.focus === "trials" && g.study && g.trials.find((x) => x.n === g.study); return t ? (t.dice < TUNE.trial.right) === t.pass : null; }
  // Analyst: put your name on one stock for a year
  function fileReport(g, n, up) { if (g.over || g.job !== "analyst" || g.report || !byName(g, n)) return false; g.report = { n, up: !!up, left: TUNE.report.turns, ahead: 1 }; return note(g, `Published a report: ${n} will ${up ? "beat" : "lag"} the market`); }
  function settleReport(g, D, now, left, events, inflate) {
    const r = g.report; if (!r) return; const d = D.stocks[r.n]; r.ahead *= (1 + (d ? d.total : 0)) / (1 + now.market); r.left--;
    if (r.left > 0 && !left.some((c) => c.name === r.n)) return;
    const right = r.ahead > 1 === r.up; g.rep = clamp((g.rep || 0) + (right ? 1 : -1), -3, 8); g.report = null;
    if (right) { g.contacts += TUNE.report.contacts; if (g.fund && g.fund.outside > 0) { const more = g.fund.outside * TUNE.report.flow; g.fund.outside += more; events.push(`Your report on ${r.n} was right. New investors added ${money(more)}.`); } else { g.cash += TUNE.report.bonus * inflate; events.push(`Your report on ${r.n} was right. You got a ${money(TUNE.report.bonus * inflate)} bonus, and people know your name.`); } }
    else events.push(`Your report on ${r.n} was wrong, and your reputation took a hit.`);
  }
  // Banker: each round the fee grows, but the deal can fall apart
  const dealFee = (g) => (g.deal ? (TUNE.deal.start * g.costs / RULES.costs + (g.fund ? TUNE.deal.fund * g.fund.outside : 0)) * TUNE.deal.grow ** g.deal.round : 0);
  const dealLives = (g, econ = g.econ) => clamp(TUNE.deal.live + 0.2 * (econ - 0.2), TUNE.deal.liveBad, 0.88);
  function setDeal(g, plan) { if (g.over || !g.deal || g.focus !== "big" || g.deal.plan === plan || !["push", "close"].includes(plan)) return false; g.deal.plan = plan; return true; }
  // Economist: each forecast points at something you can really buy, or bet against once you have a fund.
  // up and down are what it should lift and hurt. none = why there's nothing to do.
  function ideas(g) {
    const f = g.job === "economist" && forecast(g); if (!f) return [];
    const feels = (key, dir, least) => Object.keys(g.sectors).filter((k) => INDUSTRIES[k][key] * dir >= least).sort((a, b) => (INDUSTRIES[b][key] - INDUSTRIES[a][key]) * dir).slice(0, 2), names = (keys) => g.companies.filter((c) => keys.includes(c.ind)).map((c) => c.name);
    const make = (k, up, down, inds = {}) => { const legs = [...up.map((n) => [n, 1]), ...(g.fund ? down.map((n) => [n, -1]) : [])]; return { k, say: f[k].say, sure: f[k].sure, up, down, inds, legs: legs.slice(0, 8), done: (g.plays || []).includes(k) }; };
    const r = f.rates.say, lift = r === "rise" ? feels("rates", 1, 0.015) : [], out = [];
    out.push(r === "fall" ? make("rates", [BONDS], []) : r === "rise" ? make("rates", names(lift), [BONDS], { up: lift }) : make("rates", [], []));
    // Oil, mining and farming follow how high inflation is, so the forecast is added to where it stands now
    const next = period(g, g.turn - 1).inflation + ({ rise: 0.012, fall: -0.012 }[f.inflation.say] || 0), high = next > 0.022 ? 1 : next < 0.016 ? -1 : 0, hard = high ? feels("inflation", 1, 2) : [];
    out.push({ ...make("inflation", high > 0 ? names(hard) : high < 0 && g.fund && hard.length ? [INDEX] : [], high < 0 ? names(hard) : [], high > 0 ? { up: hard } : { down: hard }), high });
    const e = f.economy.say; out.push(make("economy", e === "good" ? [INDEX] : e === "bad" && !g.fund ? [BONDS] : [], e === "bad" ? [INDEX] : []));
    return out;
  }
  function place(g, x) {
    const own = mine(g), names = x.legs.map(([n]) => n), total = g.fund ? TUNE.plays[x.k] : TUNE.plays.job, ups = x.legs.filter((l) => l[1] > 0).length, sides = (ups ? 1 : 0) + (ups < names.length ? 1 : 0), want = Object.fromEntries(x.legs.map(([n, side]) => [n, side * Math.min(limit(n), Math.max(0.01, Math.floor(100 * total / sides / (side > 0 ? ups : names.length - ups)) / 100))])), takes = Object.values(want).reduce((t, w) => t + Math.abs(w), 0);   // the same amount on each side
    // Make room by trimming everything else evenly
    const rest = own.filter((n) => !names.includes(n)), used = rest.reduce((t, n) => t + Math.abs(weight(g, n)), 0), room = (g.fund ? maxTotal(g) : 1) - takes, k = used > room ? room / used : 1;
    let any = false; if (k < 1) for (const n of rest) any = setWeight(g, n, g.fund ? Math.trunc(weight(g, n) * k * 100) / 100 : weight(g, n) * k) || any;
    for (const n of names) any = setWeight(g, n, want[n]) || any; return any;
  }
  function playIdea(g, k) {   // press again to take it off
    const x = ideas(g).find((i) => i.k === k); if (g.over || !x || !x.legs.length) return false;
    if (x.done) { g.plays = g.plays.filter((y) => y !== k); for (const [n] of x.legs) setWeight(g, n, 0); return true; }
    place(g, x); g.plays = [...(g.plays || []), k]; return true;
  }
  function tellIdeas(g, D, now, events) {   // was the forecast right, and what did the trade do
    if (g.job !== "economist" || !(g.plays || []).length || !g.forecast) return;
    const moved = (n) => (n === INDEX ? now.market : n === BONDS ? bondReturn(now) : D.stocks[n] ? D.stocks[n].total : 0), pc = (x) => `${x < 0 ? "fell" : "rose"} ${Math.abs(x * 100).toFixed(0)}%`;
    for (const x of ideas(g)) if (x.done && x.legs.length) {
      const t = g.forecast[x.k].truth, what = x.k === "economy" ? { bad: "It was a bad stretch", good: "It was a good stretch", normal: "It was a normal stretch" }[t] : `${x.k === "rates" ? "Interest rates" : "Inflation"} ${{ rise: "rose", fall: "fell", "hold steady": "held steady" }[t]}`, lead = x.k === "rates" && x.legs.some(([n]) => n === BONDS) ? BONDS : (x.legs.find(([n]) => x.k !== "inflation" || !isWide(n)) || x.legs[0])[0];
      events.push(`${what}, ${t === x.say ? "as you said" : "not what you said"}. ${isWide(lead) ? (lead === INDEX ? "The market" : "Bonds") : lead} ${pc(moved(lead))}.`);
    }
  }
  // A big jump in rates slows the economy, but not until about two years later
  function slowdown(g) {
    const J = TUNE.jump; let best = null;
    for (let t = 1; t <= J.to; t++) { const by = period(g, g.turn - t).rateChange; if (by >= J.size && (!best || (t >= J.from && best.ago < J.from))) best = { ago: t, by, near: t >= J.from, turn: g.turn - t }; }
    return best;
  }
  // Sales rep: people with money, and one thing each of them won't put up with
  function setLead(g, n) { if (g.over || g.job !== "sales" || g.lead === n || !(g.leads || []).some((l) => l.n === n)) return false; g.lead = n; return true; }
  const leadSize = (g, l) => l.big * (TUNE.client.size * today(g) + (g.fund ? TUNE.client.fund * g.fund.outside : 0));
  function clientWishes(g, net, b, events) {   // how much money walks out because you broke a promise
    let gone = 0; const last = g.fund.history.slice(-2), grow = (k) => last.reduce((x, h) => x * (1 + h[k]), 1);
    g.clients = (g.clients || []).filter((c) => {
      c.size *= 1 + net; c.held = (c.held || 0) + 1;
      const broke = { calm: net < -0.08, beat: c.held >= 2 && grow(0) < grow(1), kind: b.short > 0.3 }[c.wish]; if (!broke) return true;
      gone += c.size; events.push(`${c.n} took out ${money(c.size)}. You broke the one rule: ${WISHES[c.wish].toLowerCase()}.`); return false;
    });
    return gone;
  }
  // Agent: put up your own buildings
  const siteCost = (g, i) => SITES[i].cost * (SITES[i].place > 2 ? g.bigIndex || 1 : g.homeIndex[7]), siteNeeds = (g, i) => SITES[i].needs * today(g);
  function startSite(g, i) {
    if (g.over || g.job !== "agent" || !SITES[i] || (g.sites || []).length >= TUNE.site.most || g.homes.length + (g.sites || []).length >= 12 || netWorth(g) < siteNeeds(g, i)) return false;
    const cost = siteCost(g, i), put = cost * TUNE.site.down; if (g.cash < put) return false;
    g.cash -= put; g.sites = [...(g.sites || []), { id: g.turn * 10 + 7 + i, i, put, cost, value: cost * TUNE.site.gain, left: TUNE.site.turns }]; return note(g, `Started building ${SITES[i].name.toLowerCase()}`);
  }
  function buildTurn(g, now, events) {
    for (const s of g.sites || []) {
      const S = SITES[s.i]; s.left--; s.value *= 1 + (PLACES[S.place].big ? 0.75 * now.home - 0.012 * now.rateChange : now.homes[7]);
      if (rand(g) < TUNE.site.over) { const more = s.cost * 0.06; g.cash -= more; s.put += more; events.push(`Building ${S.name.toLowerCase()} ran over budget, and you paid ${money(more)} more.`); }
      if (s.left < 1) { g.homes.push({ id: s.id, place: S.place, shape: "Solid", value: s.value, loan: s.cost * (1 - TUNE.site.down) * 1.05, rate: mortgageRate(g), rent: s.value * PLACES[S.place].rent / 2, selling: false }); events.push(`You finished ${S.name.toLowerCase()}. It's worth ${money(s.value)}, and it's yours to rent out or sell.`); }
    }
    g.sites = (g.sites || []).filter((s) => s.left > 0);
  }
  // Teacher: back the companies your old students start. Most fail, and a few pay for all the rest.
  function backStartup(g, id) { const p = (g.pitches || []).find((x) => x.id === id); if (g.over || !p || g.cash < p.ask) return false; g.cash -= p.ask; g.pitches = g.pitches.filter((x) => x !== p); g.startups = [...(g.startups || []), { n: p.n, idea: p.idea, star: p.star, paid: p.ask, age: 0 }]; return note(g, `Backed ${p.n}, who is starting ${p.idea}`); }
  // What your job does in six months, on top of pay. Returns extra pay.
  function jobTurn(g, now, D, events, focus, inflate) {
    let extra = 0;
    if (g.deal) {
      const d = g.deal, fee = dealFee(g), first = d.n.toLowerCase();
      if (focus !== "big") { if (d.round > 0) { events.push("You stopped working on your deal, so another bank took it."); g.deal = null; } }
      else if (rand(g) > dealLives(g, D.econ) + (d.plan === "close" ? 0.12 : 0)) { events.push(`Your deal fell apart after ${d.round + 1} ${d.round ? "rounds" : "round"}, so there was no fee.`); g.deal = null; }
      else if (d.plan === "close" || d.round + 1 >= TUNE.deal.rounds) { extra += fee; events.push(`Your deal closed, and your fee was ${money(fee)}.`); g.deal = null; }
      else { d.round++; events.push(`Your deal is still alive. The fee is now ${money(dealFee(g))}.`); }
    }
    if (g.job === "sales" && focus === (g.fund ? "raise" : "meet")) {
      const l = (g.leads || []).find((x) => x.n === g.lead);
      if (l && ++l.met >= TUNE.client.meets) { const size = leadSize(g, l); g.leads = g.leads.filter((x) => x !== l); g.clients = [...(g.clients || []), { n: l.n, wish: l.wish, size, held: 0 }]; if (g.fund) { g.fund.outside += size; events.push(`${l.n} put ${money(size)} into your fund.`); } else events.push(`${l.n} promised ${money(size)} for the day you open your fund.`); }
    }
    for (const s of g.startups || []) {
      s.age++; if (s.age < 4) continue; const x = rand(g), lift = s.star ? 1.7 : 1;   // it takes at least two years to know
      if (x < 0.22 / lift) { s.done = true; events.push(`${s.n}'s company failed. You lost ${money(s.paid)}.`); }
      else if (x > 1 - 0.13 * lift) { const y = rand(g), m = y > 0.93 ? 25 : y > 0.6 ? 6 : 2.5; s.done = true; g.cash += s.paid * m; events.push(`${s.n}'s company was sold. Your ${money(s.paid)} turned into ${money(s.paid * m)}.`); }
    }
    g.startups = (g.startups || []).filter((s) => !s.done);
    for (const t of g.trials || []) if (D.stocks[t.n]) events.push(`${t.n}'s trial of ${t.drug} ${t.pass ? "worked" : "failed"}. The stock moved ${D.stocks[t.n].total >= 0 ? "+" : "\u2212"}${Math.abs(D.stocks[t.n].total * 100).toFixed(0)}%.`);
    return extra;
  }

  // ---------- property ----------
  function newListings(g, again) {
    if (again) g.rng = g.listRng; else g.listRng = g.rng;
    const spots = [0, 1, 2], insider = JOBS[g.job].insider, cut = insider && g.focus === "scout" ? 0.93 : 1;
    if (!insider) spots.splice(Math.floor(rand(g) * 3), 1);
    g.listings = spots.map((i) => {
      const p = PLACES[i], shape = pick(g, Object.keys(SHAPE)), value = p.value * g.homeIndex[p.col] * (0.9 + 0.2 * rand(g));
      return { id: g.turn * 10 + i + 1, place: i, shape, value, fee: insider ? 0 : RULES.buyFee, ask: value * SHAPE[shape].ask * (0.97 + 0.06 * rand(g)) * cut };
    });
    const roll = [rand(g), rand(g), rand(g), rand(g)], bigs = PLACES.map((p, i) => i).filter((i) => PLACES[i].big && netWorth(g) >= PLACES[i].needs);
    if (bigs.length) {   // one bigger building at a time, usually the biggest you can get
      const i = roll[0] < 0.7 ? bigs[bigs.length - 1] : bigs[Math.floor(roll[1] * bigs.length)], shape = Object.keys(SHAPE)[Math.floor(roll[2] * 3)], value = PLACES[i].value * (g.bigIndex || 1) * (0.85 + 0.3 * roll[3]);
      g.listings.push({ id: g.turn * 10 + i + 1, place: i, shape, value, fee: insider ? 0 : RULES.buyFee, ask: value * SHAPE[shape].ask * (0.97 + 0.06 * rand(g)) * cut });
    }
  }

  // ---------- start ----------
  function newGame(seed, job, avoid = []) {   // avoid = companies from your last games
    const g = {
      v: 6, stage: "pay", fund: null, seed, rng: seed | 0, job, turn: -RULES.warmup, cash: RULES.startCash, pay: JOBS[job].pay, costs: JOBS[job].costs || RULES.costs,
      focus: (JOBS[job].focus.pay[0] || [null])[0], shop: job === "owner" ? { n: 1, customers: 1 } : null, students: 0, covered: [], calls: {}, callLog: [0, 0],
      homeIndex: { 5: 1, 6: 1, 7: 1 }, hold: {}, paid: {}, homes: [], listings: [], contacts: 0,
      record: { turns: 0, last: [] }, why: { economy: 0, picks: 0, luck: 0 },
      best: null, worst: null, path: [RULES.startCash], recap: null, over: null, econ: 0.2, sectors: {}, companies: [], avoid, index: [100], bonds: [100], gone: {},
    };
    for (let k = 0; k < 40; k++) { g.order = []; shuffleHistory(g, RULES.turns + RULES.warmup + 1); if ([0, 1, 2].every((t) => period(g, t).phase !== 0)) break; }   // nobody starts out in a recession
    // Eight industries, always with one steady, one fast-growing and one that follows raw materials
    const keys = Object.keys(INDUSTRIES), must = { owner: ["stores"], doctor: ["biotech"], agent: ["building"] }[job] || [], chosen = new Set(must);
    for (const list of [["food", "power", "health", "telecom"], ["chips", "software", "biotech", "aerospace"], ["energy", "mining", "farming"], ["banks", "insurers", "building"]]) if (!list.some((k) => chosen.has(k))) chosen.add(pick(g, list));
    while (chosen.size < RULES.industries) chosen.add(pick(g, keys));
    for (const key of keys.filter((k) => chosen.has(k))) g.sectors[key] = { key, turns: INDUSTRIES[key].cycles.map(() => rand(g) * 2 * Math.PI), past: [] };
    for (const key of Object.keys(g.sectors)) for (let i = 0; i < RULES.each; i++) { const c = makeCompany(g, key, new Set(g.companies.map((x) => x.name))); c.since = -RULES.warmup; c.prices = [r4(c.price)]; g.companies.push(c); }
    for (; g.turn < 0; g.turn++) { const left = live(g, decide(g, g.turn)); g.turn++; replace(g, left); g.turn--; }
    for (const c of g.companies) c.fresh = false;
    g.gone = {};
    newListings(g); newClues(g); startLog(g);
    return g;
  }

  // Skip the job years: five of them go by in an index fund, and you end up with enough to open a fund
  function skipAhead(g) {
    if (g.turn || g.fund) return false; const K = RULES.skip;
    for (let i = 0; i < K.turns; i++) { g.cash = K.money; const two = { teacher: "mentor", sales: "meet" }[g.job]; if (two && i % 3) setFocus(g, two); else if (two) setFocus(g, JOBS[g.job].focus.pay[0][0]); endTurn(g); }
    g.cash = K.money; g.homes = []; g.hold = {}; g.paid = {}; g.why = { economy: 0, picks: 0, luck: 0 }; g.best = g.worst = null; g.record = { turns: RULES.recordTurns, last: [[0, 0]] }; g.skipped = true; g.recap = null;
    g.path = g.path.map((_, i) => Math.round(RULES.startCash * (netWorth(g) / RULES.startCash) ** (i / K.turns))); startLog(g); return true;
  }

  // ---------- money ----------
  const stockValue = (g) => Object.values(g.hold).reduce((a, b) => a + b, 0);
  const homeValue = (g) => g.homes.reduce((s, h) => s + h.value, 0);
  const debt = (g) => g.homes.reduce((s, h) => s + h.loan, 0);
  const sum = (list, k) => (list || []).reduce((x, y) => x + y[k], 0);
  const netWorth = (g) => g.cash + stockValue(g) + homeValue(g) - debt(g) + (g.fund ? g.fund.mine : 0) + (g.shop ? (g.fund || g.shop.stores !== undefined ? Math.max(shopWorth(g), g.shop.listed ? 0 : shopSpent(g)) : shopSpent(g)) : 0) + sum(g.startups, "paid") + sum(g.sites, "put");
  // Your record is the last three years, so one bad stretch doesn't follow you forever
  const vsMarket = (g) => g.record.last.reduce((x, [you, market]) => x * (1 + you) / (1 + market), 1) - 1;
  const goals = (g) => ({ money: netWorth(g) >= RULES.goal, time: g.record.turns >= RULES.recordTurns, record: g.record.turns > 0 && vsMarket(g) >= -RULES.recordGap });
  const canOpen = (g) => { const k = goals(g); return !g.over && g.stage === "pay" && k.money && k.time && k.record; };

  // ---------- your positions. Each one returns true if something changed ----------
  const investable = (g) => Math.max(0, g.cash) + stockValue(g);
  const weight = (g, n) => (g.fund ? g.fund.bets[n] || 0 : investable(g) > 0 ? (g.hold[n] || 0) / investable(g) : 0);
  function trade(g, n, dollars) {   // + buys, - sells
    if (g.over || g.fund) return false;
    const have = g.hold[n] || 0;
    if (dollars > 0) {
      dollars = Math.min(dollars, g.cash); if (!(dollars > 0.5)) return false;
      g.hold[n] = have + dollars; g.paid[n] = (g.paid[n] || 0) + dollars; g.cash -= dollars; return true;
    }
    dollars = Math.min(-dollars, have); if (!(dollars > 0)) return false;
    if (dollars > have - 1) { dollars = have; delete g.hold[n]; delete g.paid[n]; } else { g.paid[n] *= 1 - dollars / have; g.hold[n] = have - dollars; }
    g.cash += dollars; return true;
  }
  const limit = (n) => (isWide(n) ? RULES.maxWide : RULES.maxBet);
  const maxTotal = (g) => (g.fund.shut ? 1 : RULES.maxTotal);   // after a fund closes, nobody lends to you for a while
  // The most you can have in one position on one side (1 = for, -1 = against), given everything else you hold
  function most(g, n, side) {
    const old = g.fund.bets[n] || 0, room = maxTotal(g) - (bets(g).total - Math.abs(old)); let w = Math.max(0, Math.min(limit(n), Math.floor(room * 100 + 1e-6) / 100));
    const rest = { ...g.fund.bets }; delete rest[n];
    while (w > 0) { const L = lender(rest, n, side * w); if (!L.borrows || L.need <= TUNE.lender.most + 1e-9) break; w = Math.round(w * 100 - 1) / 100; }
    return w;
  }
  // One control for everything: make this position w of your money (or of the fund)
  function setWeight(g, n, w) {
    if (g.over) return false;
    w = Math.round(w * 100) / 100;
    if (!g.fund) return trade(g, n, clamp(w, 0, 1) * investable(g) - (g.hold[n] || 0));
    const old = g.fund.bets[n] || 0;
    if (w && !(Math.sign(w) === Math.sign(old) && Math.abs(w) < Math.abs(old))) w = Math.sign(w) * Math.min(Math.abs(w), most(g, n, Math.sign(w)));   // making a bet smaller is always fine
    if (w === old) return false;
    if (w === 0) delete g.fund.bets[n]; else g.fund.bets[n] = w;
    return true;
  }
  const mine = (g) => Object.keys(g.fund ? g.fund.bets : g.hold);
  function clearAll(g) { let any = false; for (const n of mine(g)) any = setWeight(g, n, 0) || any; return any; }
  function evenOut(g) {   // same amount in everything you own
    const list = mine(g); if (g.over || !list.length) return false;
    if (!g.fund) { const each = stockValue(g) / list.length; let any = false; for (const n of list) if (g.hold[n] > each) any = trade(g, n, each - g.hold[n]) || any; for (const n of list) if ((g.hold[n] || 0) < each) any = trade(g, n, each - (g.hold[n] || 0)) || any; return any; }
    const b = bets(g), each = Math.min(RULES.maxBet, Math.floor(b.total / list.length * 100) / 100); let any = false;
    const was = { ...g.fund.bets }; for (const n of list) setWeight(g, n, 0); for (const n of list) { setWeight(g, n, Math.sign(was[n]) * each); any = any || g.fund.bets[n] !== was[n]; } return any;
  }
  function investCash(g) {   // put spare cash into what you already own, in the same mix
    const total = stockValue(g), cash = g.cash; if (g.over || g.fund || !(total > 0) || cash < 1) return false;
    const share = Object.entries(g.hold).map(([n, v]) => [n, v / total]); for (const [n, s] of share) trade(g, n, cash * s); return true;
  }
  function followCalls(g) {   // some of your money in each stock your research likes, and the rest in the whole market
    const up = g.companies.filter((c) => g.calls[c.name]?.up).map((c) => c.name);
    if (g.over || !Object.keys(g.calls).length) return false;
    clearAll(g);
    const each = Math.min(TUNE.slot, Math.floor(100 / Math.max(1, up.length)) / 100), rest = Math.max(0, 1 - each * up.length);
    if (!g.fund) { const cash = g.cash; for (const n of up) trade(g, n, cash * each); if (rest > 0.02) trade(g, INDEX, g.cash); return true; }
    for (const n of up) setWeight(g, n, each); if (rest > 0.02) setWeight(g, INDEX, rest);
    for (const x of ideas(g)) if (x.done && x.legs.length) place(g, x); return true;   // the economist's trades stay on
  }

  // Auto-follow does it for you as each turn begins. With no picks, new cash goes into what you already own.
  function autoFollow(g) { return followCalls(g) || (!g.fund && investCash(g)); }
  function setAuto(g, on) { if (g.over || !!g.auto === on) return false; g.auto = on; if (on) autoFollow(g); return true; }

  const downPay = (l) => 1 - share(l), homeCost = (l) => l.ask * (downPay(l) + (l.fee ?? RULES.buyFee));
  const debtRoom = (g) => Math.max(g.pay, g.fund ? g.fund.lastPay : 0) * 2 * RULES.debtToPay - g.homes.reduce((s, h) => s + (PLACES[h.place].big ? 0 : h.loan), 0);
  function homeBlock(g, l) {
    if (g.homes.length >= 12) return "Twelve properties is as many as you can look after.";
    if (!PLACES[l.place].big && l.ask * (1 - downPay(l)) > debtRoom(g)) return "The bank says you owe too much for your income.";
    return homeCost(l) > g.cash ? "short" : null;
  }
  function buyHome(g, id) {
    const l = g.listings.find((x) => x.id === id);
    if (g.over || !l || homeBlock(g, l)) return false;
    g.cash -= homeCost(l);
    g.homes.push({ id: l.id, place: l.place, shape: l.shape, value: l.value, loan: l.ask * (1 - downPay(l)), rate: mortgageRate(g), rent: l.value * PLACES[l.place].rent / 2, selling: false });
    g.listings = g.listings.filter((x) => x.id !== id);
    return true;
  }
  function listHome(g, id) { const h = g.homes.find((x) => x.id === id); if (g.over || !h) return false; h.selling = !h.selling; return true; }
  const homeIncome = (h, extra = 1) => h.rent * RENTS[h.level || "fair"].rent * extra * (1 - RULES.upkeep) - h.loan * h.rate / 200;

  function remember(g, name, bet, moved, dollars) {
    const call = { name, bet, moved, dollars, year: period(g, g.turn).year, fund: !!g.fund };
    if (dollars > 0 && !(g.best && g.best.dollars >= dollars)) g.best = call;
    if (dollars < 0 && !(g.worst && g.worst.dollars <= dollars)) g.worst = call;
  }

  // ---------- your fund ----------
  function crowding(g) {   // the share of your edge that gets lost because your positions are so big
    const room = RULES.bigBet * (1 + g.fund.team.traders), size = fundSize(g); let lost = 0, all = 0;
    for (const n in g.fund.bets) if (!isWide(n)) { const w = Math.abs(g.fund.bets[n]), x = w * size; lost += w * x / (x + room); all += w; } return all ? lost / all : 0;
  }
  const FEES = { yearly: [0.01, 0.02, 0.03], profit: [0.10, 0.20, 0.30] };
  const fundSize = (g) => g.fund.outside + g.fund.mine;
  function raiseQuote(g, yearly, profit, share) {
    const known = 2e6 * Math.sqrt(g.contacts + g.students), record = clamp(1 + 2.5 * vsMarket(g), 0.4, 3);
    const price = { 0.01: 1.35, 0.02: 1, 0.03: 0.7 }[yearly] * { 0.1: 1.2, 0.2: 1, 0.3: 0.75 }[profit];
    return known * record * price * (0.8 + 0.5 * share) * (1 + 0.08 * (g.rep || 0)) + sum(g.clients, "size");
  }
  function openFund(g, yearly = 0.02, profit = 0.2, share = 0.5) {
    if (!canOpen(g)) return false;
    for (const n of Object.keys(g.hold)) trade(g, n, -1e15);
    const outside = raiseQuote(g, yearly, profit, share), own = Math.max(0, g.cash) * share;
    g.cash -= own; g.stage = "fund"; g.recap = null;
    g.fund = { yearly, profit, outside, mine: own, first: outside, bets: {}, opened: g.turn, openCosts: g.costs, team: { research: 0, traders: 0, relations: 0 },
      nav: 1, high: 1, track: 1, index: 1, history: [], lastPay: 0, fees: 0, investorGain: 0, ownGain: 0, peak: outside };
    g.fund.openWorth = netWorth(g);
    const list = choices(g); if (list.length && !list.some(([k]) => k === g.focus)) g.focus = list[0][0];
    research(g);
    g.then = { ...picture(g), homes: g.then.homes, shops: g.then.shops, open: { k: "open", yearly, profit, raised: Math.round(outside), mine: Math.round(own) } };
    return true;
  }
  const bets = (g) => {
    let long = 0, short = 0;
    for (const w of Object.values(g.fund.bets)) w > 0 ? (long += w) : (short -= w);
    return { long, short, total: long + short, borrowed: Math.max(0, long - short - 1) };
  };
  function moveMoney(g, dollars) {
    if (g.over || !g.fund) return false;
    dollars = clamp(dollars, -g.fund.mine, Math.max(0, g.cash));
    if (Math.abs(dollars) < 1) return false;
    g.cash -= dollars; g.fund.mine += dollars;
    return true;
  }
  // ---------- risk ----------
  // The bank needs you to own part of every position. Longs and shorts offset each other, so a hedged fund needs less.
  const needs = (n, w) => w * (n === INDEX ? TUNE.lender.index : n === BONDS ? TUNE.lender.bonds : TUNE.lender.steps.find(([top]) => w <= top + 1e-9)[1]);
  function lender(b, n = null, w = 0) {   // need = the share of the fund the bank holds on to. fall = the loss that sets off a margin call
    let long = 0, short = 0, A = 0, B = 0; const add = (k, x) => { if (x > 0) { long += x; A += needs(k, x); } else if (x < 0) { short -= x; B += needs(k, -x); } };
    for (const k in b) add(k, b[k]); if (n) add(n, w);
    const total = long + short, borrows = total > 1.001 || short > 0.001, need = Math.max(A, B) + TUNE.lender.hedge * Math.min(A, B), tilt = total ? (long - short) / total ** 2 : 0;
    return { borrows, need: borrows ? need : 0, total, fall: borrows && need > 0 ? Math.max(-1, (need - 1) / (1 - need * tilt)) : null };
  }
  // What can hit many positions at once: the market, interest rates, inflation and home prices, and how they have moved together since 1975
  const FACTORS = ["market", "rates", "inflation", "homes"];
  const SHOCKED = HIST.map((r, i) => [r[2], (HIST[i + 1] || r)[4] - r[4], r[3] - 0.017, (r[5] + r[6] + r[7]) / 3 - 0.024]);
  const TOGETHER = (() => { const n = SHOCKED.length, avg = FACTORS.map((_, k) => SHOCKED.reduce((x, r) => x + r[k], 0) / n); return FACTORS.map((_, a) => FACTORS.map((_, b) => SHOCKED.reduce((x, r) => x + (r[a] - avg[a]) * (r[b] - avg[b]), 0) / (n - 1))); })();
  // How far an industry's own cycle usually moves its stocks in six months
  const ownCycle = (k) => Math.hypot(RULES.cycle * Math.hypot(...INDUSTRIES[k].cycles.map(([len, swing]) => swing * Math.SQRT2 * Math.sin(Math.PI / len))), 0.03);
  function reads(g) {   // what each thing you can hold is tied to
    const all = g.companies, avg = (f) => all.reduce((x, c) => x + f(c), 0) / all.length, beta = avg((c) => c.beta), mid = { rates: avg((c) => INDUSTRIES[c.ind].rates), inflation: avg((c) => INDUSTRIES[c.ind].inflation), homes: avg((c) => INDUSTRIES[c.ind].homes) };
    const out = { [INDEX]: { f: [1, 0, 0, 0], own: 0 }, [BONDS]: { f: [0, -0.065, 0, 0], own: 0 } };
    for (const c of all) {
      const I = INDUSTRIES[c.ind], tight = cover(g, c), trial = (g.trials || []).find((t) => t.n === c.name), bust = tight < 1.9 ? (tight < 1.2 ? 0.25 : 0.08) : 0;
      out[c.name] = { ind: c.ind, f: [(c.beta / beta) * (c.debt > 4 ? 1.15 : 1), I.rates - mid.rates, I.inflation - mid.inflation, I.homes - mid.homes],
        own: Math.sqrt(c.luck ** 2 + 0.06 ** 2 + bust * 0.8 + (trial ? 4 * TUNE.trial.swing ** 2 * trial.odds * (1 - trial.odds) : 0)) };
    }
    return out;
  }
  function risk(g, b = g.fund ? g.fund.bets : Object.fromEntries(Object.keys(g.hold).map((n) => [n, weight(g, n)]))) {
    const R = reads(g), f = [0, 0, 0, 0], inds = {}; let own = 0, total = 0, square = 0, big = null;
    for (const n in b) { const w = b[n], x = R[n]; if (!x || !w) continue; x.f.forEach((v, k) => { f[k] += w * v; }); if (x.ind) inds[x.ind] = (inds[x.ind] || 0) + w; own += (w * x.own) ** 2; total += Math.abs(w); square += w * w; if (!isWide(n) && (!big || Math.abs(w) > Math.abs(big.w))) big = { n, w }; }
    const parts = FACTORS.map((k, a) => ({ k, x: f[a], v: f[a] * TOGETHER[a].reduce((t, c, j) => t + c * f[j], 0) }));
    for (const k in inds) parts.push({ k, ind: true, x: inds[k], v: (inds[k] * ownCycle(k)) ** 2 });
    parts.push({ k: "own", v: own }); const v = Math.max(0, parts.reduce((t, p) => t + p.v, 0));
    for (const p of parts) p.share = v > 0 ? p.v / v : 0;
    const shared = parts.filter((p) => p.k !== "own" && p.k !== "market").sort((a, c) => c.v - a.v)[0];
    return { half: Math.sqrt(v), vol: Math.sqrt(2 * v), market: f[0], f, parts, shared: shared && shared.share > 0.02 ? shared : null, big, total, bets: square ? total * total / square : 0 };
  }
  // What one real half-year since 1975 would do to what you hold now. Only things that hit everyone: no company news.
  const stress = (r, i) => r.f.reduce((t, x, k) => t + x * SHOCKED[i][k], 0);
  const halfYear = (year, half) => HIST.findIndex((h) => h[0] === year && h[1] === half);
  function worstCase(r) { let at = 0; for (let i = 1; i < HIST.length; i++) if (stress(r, i) < stress(r, at)) at = i; return { i: at, year: HIST[at][0], half: HIST[at][1], move: stress(r, at) }; }
  // Sharpe ratio: what you made above cash, divided by how much it jumped around. Both are for a year.
  const ratio = (list, pad = 0) => { const n = list.length; if (n < 2) return 0; const avg = list.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt((list.reduce((a, b) => a + (b - avg) ** 2, 0) + pad * 0.08 ** 2) / (n - 1 + pad)); return sd > 0 ? Math.SQRT2 * avg / sd : 0; };
  function record(f, turns = TUNE.trust.turns) {
    const h = f.history.slice(-turns), n = h.length, mean = (g) => h.reduce((x, r) => x + g(r), 0) / Math.max(1, n), over = h.map((r) => r[0] - (r[2] || 0)), market = h.map((r) => r[1] - (r[2] || 0)), beta = mean((r) => r[3] ?? 1);
    // Alpha: what's left after taking away what your market exposure would have made on its own. Borrowing more doesn't add any.
    const alpha = over.map((x, i) => x - beta * market[i]);
    return { n, sharpe: ratio(over), market: ratio(market), beta, alpha: 2 * alpha.reduce((a, b) => a + b, 0) / Math.max(1, n), edge: ratio(alpha, 2) * n / (n + TUNE.trust.settle), fall: 1 - f.nav / f.high, worst: f.worstFall || 0 };
  }
  const KINDS = { economy: ["market", "industry"], picks: ["profits", "price", "mood"], luck: ["luck"] };
  const kind = (parts, k) => KINDS[k].reduce((x, p) => x + parts[p], 0);
  function runFund(g, now, moves, recap, events) {
    const f = g.fund, size = fundSize(g), b = bets(g), out = { size }, by = { economy: 0, picks: 0, luck: 0 };
    let gain = 0;
    for (const m of moves) {
      const w = f.bets[m.name]; if (!w) continue;
      gain += w * m.total; for (const k in by) by[k] += w * kind(m.parts, k);
      remember(g, m.name, w, m.total, size * w * m.total);
    }
    // Big positions move prices when they trade, so good ideas earn less. Ten small positions are easier to trade than one huge one.
    const tooBig = by.picks > 0 ? -by.picks * crowding(g) : 0;
    const idle = 1 - b.long + b.short;
    const interest = (idle >= 0 ? idle * savingsRate(g) : idle * borrowRate(g)) / 200 - b.short * RULES.shortFee / 200;
    const free = Math.max(-1, gain + tooBig + interest);
    // How low the fund got along the way. If it fell far enough, the bank sold half of everything at the bottom.
    const K = risk(g), half = K.half, L = lender(f.bets), low = (free - Math.sqrt(free * free - 2 * half * half * Math.log(1 - rand(g)))) / 2;
    const called = L.fall !== null && low <= L.fall, gross = called ? Math.max(-1, L.fall - TUNE.lender.cost * L.total + (free - L.fall) * (1 - TUNE.lender.sells)) : free;
    if (called) {
      for (const n of Object.keys(f.bets)) { const w = Math.trunc(f.bets[n] * (1 - TUNE.lender.sells) * 100) / 100; if (w) f.bets[n] = w; else delete f.bets[n]; }
      f.calls = (f.calls || 0) + 1; events.push(`Margin call. Your fund was down ${Math.round(-L.fall * 100)}%, so the bank sold half of everything you held.`);
    }

    // Fees. The profit fee only counts gains above the fund's best level so far.
    const start = f.outside, before = f.nav, yearlyFee = f.yearly / 2;
    let nav = f.nav * (1 + gross) * (1 - yearlyFee);
    const profitFee = Math.max(0, nav - f.high) * f.profit;
    nav -= profitFee; f.high = Math.max(f.high, nav); f.nav = Math.max(nav, 0);
    const net = f.nav / before - 1 || 0, feeYear = start * (1 + gross) * yearlyFee, feeProfit = before > 0 ? start * profitFee / before : 0;
    f.track *= 1 + net; f.outside = start * (1 + net); f.investorGain += start * net;
    const own = f.mine * gross; f.mine += own; f.ownGain += own;
    f.index *= 1 + now.market;
    if (f.nav <= 0) { f.nav = 1; f.high = 1; events.push("Your bets lost everything in the fund."); }

    // Running costs and tax, then the rest is yours
    const team = payroll(g), office = (start > 0 ? RULES.officeCost * g.costs / f.openCosts + RULES.officeShare * start : 0) + team;
    const profit = feeYear + feeProfit - office, tax = Math.max(0, profit) * RULES.tax, pay = profit - tax;
    g.cash += pay; f.fees += pay; f.lastPay = Math.max(0, pay);

    // Investors pay for alpha, and big falls scare them
    const T = TUNE.trust, sales = g.job === "sales", grow = (k) => f.history.slice(-2).reduce((x, h) => x * (1 + h[k]), 1);
    f.history.push([net, now.market, savingsRate(g) / 200, r4(K.market)]); f.worstFall = Math.max(f.worstFall || 0, 1 - f.nav / f.high);
    const ahead = grow(0) - grow(1), rec = record(f), fell = T.falls.find(([x]) => rec.fall > x);
    let rate = 0.008 * (g.rep || 0) + (rec.edge > 0 ? T.flow : T.leave) * clamp(rec.edge, -1, 1.5) + T.loss * Math.min(0, net) + 0.03 * bell(g) + (sales && g.focus === "raise" ? TUNE.client.dinner : 0) - (called ? T.called : 0) - (fell ? fell[1] : 0);
    rate *= rate < 0 ? (1 - 0.18 * f.team.relations) * (sales && g.focus === "calm" ? 0.5 : 1) : 1 + 0.12 * f.team.relations;
    rate = clamp(rate, -0.6, 0.5);
    let flow = f.outside * rate;
    if (start > 0 && rec.edge > 0.05) flow += f.first * T.first * clamp(rec.edge, 0, 1) * (0.5 + g.contacts / 60);
    const closed = start > 0 && rec.fall >= T.close;
    if (closed || (start > 0 && f.outside + flow < RULES.minFund)) {
      flow = -f.outside; g.clients = []; f.shut = T.away; f.closed = (f.closed || 0) + 1;
      events.push(closed ? "Your fund lost half its value from its best day, so investors closed it. Nobody will lend to you or invest with you for three years." : "Your last investors left, so your fund closed. You took your old job back, and you still run your own money. It'll be three years before anyone invests with you again.");
      const k = bets(g).total; if (k > 1) for (const n of Object.keys(f.bets)) f.bets[n] = Math.trunc(f.bets[n] / k * 100) / 100;
    } else if (f.shut && --f.shut < 1) {   // a second chance, with less money and a clean record
      f.shut = 0; f.nav = 1; f.high = 1; f.history = []; flow = T.back * raiseQuote(g, f.yearly, f.profit, 0.5);
      events.push(`People are ready to give you another chance. Investors put ${money(flow)} into your fund.`);
    }
    const wish = clientWishes(g, net, b, events); flow = Math.max(-f.outside, flow - wish);
    f.outside += flow; f.peak = Math.max(f.peak, f.outside);
    by.picks += tooBig; for (const k in by) f[k] = (f[k] || 0) + size * by[k];
    recap.fund = Object.assign(out, by, { gross, net, called, lost: gross - free, low, edge: rec.edge, closed, tooBig, interest, feeYear, feeProfit, office, team, tax, pay, ahead, flow, own });
  }

  // ---------- history: what you did each turn ----------
  // g.then is a picture of your holdings when the turn began. Comparing it with now
  // gives your real moves, so buying and undoing leaves nothing behind.
  const picture = (g) => ({ hold: { ...g.hold }, bets: { ...(g.fund ? g.fund.bets : {}) }, homes: g.homes.map((h) => h.id), shops: g.shop ? g.shop.n : 0, mine: g.fund ? g.fund.mine : 0, team: { ...(g.fund ? g.fund.team : {}) }, focus: g.focus });
  function startLog(g) { g.log = []; g.then = picture(g); }
  function actions(g) {
    const was = g.then, out = [];
    if (was.open) out.push(was.open);
    if (g.fund) for (const n of new Set([...Object.keys(was.bets), ...Object.keys(g.fund.bets)])) { const from = was.bets[n] || 0, to = g.fund.bets[n] || 0; if (Math.abs(to - from) > 0.001) out.push({ k: "bet", n, from, to }); }
    else for (const n of new Set([...Object.keys(was.hold), ...Object.keys(g.hold)])) { const d = (g.hold[n] || 0) - (was.hold[n] || 0); if (Math.abs(d) >= 1) out.push({ k: d > 0 ? "buy" : "sell", n, d: Math.round(Math.abs(d)), all: d < 0 && !g.hold[n] }); }
    for (const h of g.homes) { if (!was.homes.includes(h.id)) out.push({ k: "home", n: PLACES[h.place].name, d: Math.round(h.value) }); if (h.selling) out.push({ k: "sellhome", n: PLACES[h.place].name }); }
    out.push(...(g.homeLog || []));
    if ((g.shop ? g.shop.n : 0) !== was.shops) out.push({ k: "shop", d: (g.shop ? g.shop.n : 0) - was.shops });
    if (g.fund && !was.open) { if (Math.abs(g.fund.mine - was.mine) >= 1) out.push({ k: "money", d: Math.round(g.fund.mine - was.mine) }); }
    if (g.fund) for (const k in TEAM) { const d = g.fund.team[k] - (was.team[k] || 0); if (d) out.push({ k: "team", n: k, d }); }
    if (g.focus !== was.focus && !was.open) out.push({ k: "focus", n: (choices(g).find(([k]) => k === g.focus) || [])[1] });
    return out;
  }

  // ---------- six months go by ----------
  function endTurn(g) {
    if (g.over) return g;
    const did = actions(g), D = g.next, now = period(g, g.turn), job = JOBS[g.job], events = [], before = netWorth(g), inflate = g.costs / (job.costs || RULES.costs);
    const recap = { market: now.market, inflation: now.inflation, phase: now.phase, before, homes: [], events, pay: 0, costs: g.costs, fund: null };
    tellIdeas(g, D, now, events);
    const bad = now.market < -0.05, good = clamp(0.5 + 2.5 * (now.market - 0.05), 0, 1.3), focus = g.focus;

    // ---- your job ----
    let pay = g.pay;
    if (g.shop) {
      const s = g.shop, drift = ({ fair: 0, low: 0.05, high: -0.06 }[focus] || 0) + (has(g, "cards") ? 0.012 : 0) - (s.pace === "fast" ? 0.03 : 0);
      pay = shopPay(g, D.econ) * (1 + 0.05 * bell(g));
      if (s.stores !== undefined) { const more = Math.round(Math.max(s.pace === "fast" ? 9 : 5, s.stores * (s.pace === "fast" ? 0.2 : 0.11)) * s.customers ** 1.5 * (D.econ < 0 ? 0.4 : 1)); s.stores = Math.min(SHOP.franchise.max, s.stores + more); recap.stores = more; }
      g.shop.customers = clamp(g.shop.customers * (1 + drift + 0.02 * bell(g)), 0.4, 2);
      if (D.econ < -0.3) events.push(`Customers are cutting back, so your ${g.shop.n > 1 ? "shops" : "shop"} earned less.`);
    } else if (g.job === "owner") pay = 0;
    else if (g.fund) {
      pay = g.pay * (job.pension || (g.job === "doctor" ? (focus === "clinic" ? job.parttime : 0) : 0));
      if (g.fund.outside <= 0) pay = Math.max(pay, g.pay);   // with no investors left, you take your old job back
    } else {
      if (g.job === "bank") {
        if (focus === "safe") pay += (bad ? 1500 : 5000) * inflate;
      }
      if (g.job === "sales") { if (focus === "sell") pay += 9000 * inflate * clamp(good + 0.25 * bell(g), 0, 1.4); else { pay -= 1500 * inflate; g.contacts += 3; } }
      if (g.job === "agent" && focus === "show") pay += 8000 * inflate * clamp(0.6 + 8 * (now.home - 0.024) + 0.25 * bell(g), 0, 1.4);
      if (g.job === "doctor" && g.turn >= job.training) pay *= focus === "extra" ? 1.25 : focus === "trials" ? 0.9 : 1;
      if (g.job === "teacher") { if (focus === "classes") pay += 2800 * inflate; else g.students++; }
      const chance = bad ? job.layoff : job.layoff / 6, roll = rand(g);
      if (g.turn >= 2 && roll < chance) { pay *= 0.5; events.push("You were laid off and lost three months of pay before finding a new job."); }
    }
    pay += jobTurn(g, now, D, events, focus, inflate);
    recap.pay = pay;
    if (job.training && g.turn + 1 === job.training) { g.pay *= job.jump; events.push(`Your training is over. Your pay jumps to ${money(g.pay)} every six months, and you can now choose how to spend your time.`); }
    recap.interest = g.cash >= 0 ? g.cash * savingsRate(g) / 200 : g.cash * RULES.cardRate;
    g.cash += recap.interest + recap.pay - g.costs;
    g.contacts += job.contacts;

    // ---- stocks ----
    const wide = [[INDEX, now.market], [BONDS, bondReturn(now)]].map(([name, total]) => ({ name, total, parts: { market: total, industry: 0, profits: 0, price: 0, mood: 0, luck: 0 }, event: null }));
    const moves = [...g.companies.map((c) => ({ name: c.name, ind: c.ind, ...D.stocks[c.name] })), ...wide], inStocks = stockValue(g) - (g.hold[BONDS] || 0);
    for (const m of moves) {
      m.value = g.hold[m.name] || 0; m.bet = g.fund ? g.fund.bets[m.name] || 0 : 0;
      const own = m.value > 0 || m.bet, call = g.calls[m.name];
      if (call) { g.callLog[1]++; if (call.up === m.total > now.market) g.callLog[0]++; m.call = call.up; }
      if (m.event === "bought") events.push(`${m.name} was bought by a bigger company at ${Math.abs(Math.round(m.total * 100))}% ${m.total >= 0 ? "more" : "less"} than its old price.`);
      else if (m.event === "bust") events.push(`${m.name} couldn't pay its lenders and went bankrupt.`);
      else if (m.event && own) events.push(`${m.name} ${m.event}. Nobody saw it coming.`);
    }
    if (g.fund) runFund(g, now, moves, recap, events);
    else {
      let gain = 0;
      for (const m of moves) {
        if (!(m.value > 0)) continue;
        remember(g, m.name, 1, m.total, m.value * m.total); g.hold[m.name] = m.value * (1 + m.total);
        if (m.name !== BONDS) gain += m.value * m.total;
        for (const k in g.why) g.why[k] += m.value * kind(m.parts, k);
      }
      if (inStocks > 0 && inStocks >= RULES.recordShare * before) { g.record.turns++; g.record.last = [...g.record.last, [r4(gain / inStocks), now.market]].slice(-6); }
    }
    const econWas = g.econ, left = live(g, D);
    settleReport(g, D, now, left, events, inflate);
    for (const c of left) {   // bought or bankrupt: whatever it's worth comes back as cash
      if (g.hold[c.name] !== undefined) { g.cash += g.hold[c.name]; delete g.hold[c.name]; delete g.paid[c.name]; }
      if (g.fund) delete g.fund.bets[c.name];
    }

    buildTurn(g, now, events);
    // ---- property ----
    const rentUp = g.job === "agent" && focus === "rent" ? 1.12 : 1;
    for (const col of [5, 6, 7]) g.homeIndex[col] *= 1 + now.homes[col];
    // Bigger buildings follow home prices less, and the economy and interest rates more
    const bigMove = 0.75 * now.home - 0.012 * now.rateChange + 0.05 * (D.econ - econWas); g.bigIndex = (g.bigIndex || 1) * (1 + bigMove);
    for (const h of g.homes) {
      const p = PLACES[h.place], change = p.big ? bigMove + 0.025 * bell(g) : now.homes[p.col] + 0.015 * bell(g), empty = rand(g) < RENTS[h.level || "fair"].empty * (rentUp > 1 ? 0.5 : 1) * (p.big && now.phase === 0 ? 2 : 1);
      const full = homeIncome(h, rentUp), income = empty ? full - h.rent * RENTS[h.level || "fair"].rent * rentUp * (1 - RULES.upkeep) / 2 : full;
      if (empty) events.push(`Your ${p.name.toLowerCase()} sat empty for three months.`);
      let repair = 0;
      if (rand(g) < SHAPE[h.shape].repair * (rentUp > 1 ? 0.5 : 1)) { repair = h.value * (0.03 + 0.04 * rand(g)); events.push(`Your ${p.name.toLowerCase()} needed ${money(repair)} of repairs.`); if (h.shape === "Rough" && rand(g) < 0.5) h.shape = "Dated"; }
      h.value *= 1 + change; h.rent *= 1 + now.inflation; g.cash += income - repair;
      recap.homes.push({ name: p.name, change, income, repair });
      if (h.selling) {
        const cash = h.value * (1 - (job.insider ? RULES.sellFee / 2 : RULES.sellFee)) - h.loan; g.cash += cash; h.gone = true;
        events.push(`Your ${p.name.toLowerCase()} sold for ${money(h.value)}. After the loan and fees, ${cash >= 0 ? "you kept " + money(cash) : "you still owed " + money(-cash)}.`);
      }
    }
    g.homes = g.homes.filter((h) => !h.gone);
    g.costs *= 1 + now.inflation; g.pay *= 1 + now.inflation + RULES.raise;

    // ---- out of cash: stocks first, then your money in the fund, then shops, then property in a rush, then the credit card ----
    if (g.cash < 0 && stockValue(g) > 0) {
      const need = Math.min(-g.cash, stockValue(g)), part = need / stockValue(g);
      for (const n of Object.keys(g.hold)) trade(g, n, -g.hold[n] * part);
      events.push(`You ran out of cash and had to sell ${money(need)} of what you owned.`);
    }
    if (g.cash < 0 && g.fund && g.fund.mine > 0) { const need = Math.min(-g.cash, g.fund.mine); g.cash += need; g.fund.mine -= need; events.push(`You ran out of cash and had to take ${money(need)} of your own money out of the fund.`); }
    if (g.cash < -RULES.cardLimit && g.shop && (g.shop.n > 1 || g.shop.cities)) { g.cash += Math.max(shopSpent(g), g.shop.stores !== undefined ? shopWorth(g) : 0); g.shop = { n: 1, customers: g.shop.customers }; events.push("You ran out of cash and had to close every shop but the first."); }
    while (g.cash < -RULES.cardLimit && g.homes.length) { const h = g.homes.shift(); g.cash += h.value * (1 - RULES.rushFee) - h.loan; events.push(`You ran out of cash and had to sell your ${PLACES[h.place].name.toLowerCase()} in a rush.`); }
    if (g.cash < 0 && g.cash >= -RULES.cardLimit) events.push(`You owe ${money(-g.cash)} on a credit card at 20% a year.`);

    g.turn++;
    recap.after = netWorth(g);
    recap.moves = moves.map((m) => ({ name: m.name, total: r4(m.total), parts: Object.fromEntries(Object.entries(m.parts).map(([k, v]) => [k, r4(v)])), value: Math.round(m.value), bet: m.bet, call: m.call }));
    g.path.push(Math.round(recap.after));
    g.log.push({ t: g.turn - 1, did, fund: !!g.fund, market: now.market, phase: now.phase, d: Math.round(recap.after - before), events: [...events],
      held: recap.moves.filter((m) => (g.fund ? m.bet : m.value)).map((m) => [m.name, g.fund ? m.bet : m.value, m.total]) });
    g.recap = recap;
    if (g.cash < -RULES.cardLimit) g.over = "broke";
    else if (recap.after >= RULES.win && !g.wonAt) { g.over = "billion"; g.wonAt = g.turn; }
    else if (g.turn >= RULES.turns) g.over = "retired";
    if (!g.over) nextTurn(g, left);
    g.then = picture(g); g.homeLog = [];
    if (g.auto && !g.over) autoFollow(g);
    return g;
  }
  const nextTurn = (g, left) => { g.digs = []; for (const c of g.companies) c.fresh = false; replace(g, left); newListings(g); newClues(g); };
  // You won, and you want to see how far it goes. The win stays in your stats whatever happens next.
  function keepGoing(g) {
    if (g.over !== "billion" || g.turn >= RULES.turns) return false;
    g.over = null; g.wonAt = g.wonAt || g.turn;
    nextTurn(g, g.companies.filter((c) => ["bust", "bought"].includes(g.next.stocks[c.name]?.event)));
    g.then = picture(g); if (g.auto) autoFollow(g); return true;
  }

  function retire(g) { if (g.over) return false; g.over = "retired"; return true; }
  const age = (g, turn = g.turn) => RULES.startAge + turn / 2;

  function summary(g) {
    let picks = 0, right = 0;   // a pick is right if it beat the market that turn (or lagged it, when you bet against)
    for (const l of g.log || []) for (const [n, amount, moved] of l.held) { if (isWide(n)) continue; picks++; if (amount > 0 ? moved > l.market : moved < l.market) right++; }
    const call = (c) => c && { name: c.name, dollars: Math.round(c.dollars), moved: c.moved, bet: c.bet };
    const at = g.wonAt || g.turn;   // one entry a game, even if you played on after winning
    return { id: g.seed + "-" + at, job: g.job, how: g.wonAt ? "billion" : g.over, age: age(g, at), worth: Math.round(g.wonAt ? Math.max(...g.path) : netWorth(g)), opened: g.fund ? age(g, g.fund.opened) : null,
      fund: g.fund ? [+(g.fund.track * 100).toFixed(1), +(g.fund.index * 100).toFixed(1)] : null, picks, right, best: call(g.best), worst: call(g.worst) };
  }
  function yearsLived(g) {
    const out = [];
    for (let t = 0; t < g.turn; t++) { const i = g.order[t + RULES.warmup], last = out[out.length - 1]; if (last && i === last[1] + 1) last[1] = i; else out.push([i, i]); }
    return out.map(([a, b]) => ({ from: HIST[a][0], to: HIST[b][0], market: HIST.slice(a, b + 1).reduce((x, r) => x * (1 + r[2]), 1) - 1 }));
  }
  const money = (x) => (x < 0 ? "\u2212$" : "$") + Math.abs(Math.round(x)).toLocaleString("en-US");

  return { RULES, JOBS, SEES, SHOP, TEAM, PLACES, SHAPE, FEES, INDUSTRIES, COMPANIES, PHASES, INDEX, BONDS, HIST, newGame, skipAhead, endTurn, keepGoing, openFund, canOpen, retire,
    choices, setFocus, setCover, coverage, forecast, rumors, shopProfit, shopCost, shopWorth, openShop, sellShops, fixHome, fixCost, RENTS, setRent, borrow, cashOut, cutRate, cutCost, canCut, downPay, hire, payroll, teamCost,
    TUNE, research, dig, digsLeft, shopParts, shopOwn, shopPay, shopPrice, upCost, cityCost, cityEach, franchiseCost, buyUp, canCity, openCity, canFranchise, franchise, setPace, canList, listShop, sellShare,
    study, verdict, canStudy, fileReport, setDeal, dealFee, dealLives, ideas, playIdea, slowdown, setLead, WISHES, leadSize, SITES, siteCost, siteNeeds, startSite, backStartup,
    risk, lender, most, crowding, stress, halfYear, worstCase, record, maxTotal, reads,
    trade, setWeight, weight, clearAll, evenOut, investCash, followCalls, setAuto, investable, limit, isWide, bets, fundSize, raiseQuote, moveMoney,
    buyHome, listHome, homeCost, homeBlock, homeIncome, goals, netWorth, stockValue, homeValue, debt, vsMarket, pe, fairPe, normal, cover, salesGrowth, levelOf, longRun, byName, period, phaseOf, bondReturn,
    rateNow, mortgageRate, borrowRate, savingsRate, shuffleHistory, summary, actions, yearsLived, age, money };
})();
if (typeof module !== "undefined") module.exports = Engine;
