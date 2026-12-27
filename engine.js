// The rules of the game. No page code in here, so the rules can be tested alone.
// One turn = six months. Every random number comes from the seed, so the same
// seed and the same choices always give the same game.
const Engine = (() => {
  const HIST = typeof HISTORY !== "undefined" ? HISTORY : require("./history.js");

  const RULES = {
    turns: 76, startAge: 22, win: 1e9, startCash: 10000, goal: 100000, costs: 26000, raise: 0.01,
    recordTurns: 4, recordShare: 0.20, recordGap: 0.10,
    cardLimit: 10000, cardRate: 0.10,
    down: 0.25, buyFee: 0.03, sellFee: 0.06, rushFee: 0.15, upkeep: 0.35, debtToPay: 5,
    shock: 0.03, industry: 0.04, pull: 0.12, newsPower: 0.8, slots: 6, swap: 0.5,
    // the fund
    maxBet: 0.4, maxTotal: 2, borrowExtra: 1.5, shortFee: 1, bigFund: 3e9,
    officeCost: 22000, officeShare: 0.002, tax: 0.35, minFund: 500000,
  };

  // Every career breaks one rule that the others have to follow.
  // pay = every six months after tax. layoff = chance in a bad market (a sixth of that otherwise).
  const JOBS = {
    bank:      { name: "Investment banker", pay: 31500, layoff: 0.20, contacts: 1, cheapLoans: true },
    analyst:   { name: "Fund analyst",      pay: 29500, layoff: 0.12, contacts: 1, desk: true },
    economist: { name: "Fed economist",     pay: 29500, layoff: 0.02, contacts: 1, forecast: true },
    sales:     { name: "Sales rep",         pay: 26000, layoff: 0.03, contacts: 3, bonus: 8000, follows: "market" },
    agent:     { name: "Real estate agent", pay: 25500, layoff: 0,    contacts: 1.5, bonus: 7000, follows: "homes", insider: true },
    owner:     { name: "Shop owner",        pay: 29500, layoff: 0,    contacts: 1, shop: true },
    doctor:    { name: "Doctor",            pay: 27500, layoff: 0,    contacts: 1.5, training: 6, jump: 1.75 },
    teacher:   { name: "Teacher",           pay: 27000, layoff: 0,    contacts: 1, costs: 23500, pension: 0.5 },
  };
  const SHOP = { step: 5000, adds: 600, max: 40000, resale: 0.8, slump: 0.25 };

  // What moves each kind of company besides the overall market. These use what
  // really happened to inflation, interest rates and home prices in that stretch.
  const DRIVERS = {
    none:      { say: "Mostly its own news",                   f: () => 0 },
    oil:       { say: "Rises with inflation",                  f: (n) => 2.5 * (n.inflation - 0.018) },
    gold:      { say: "Rises with inflation, ignores the market", f: (n) => 4 * (n.inflation - 0.018) },
    shoppers:  { say: "Hurt by inflation",                     f: (n) => -1.5 * (n.inflation - 0.018) },
    building:  { say: "Follows home prices",                   f: (n) => 1.2 * ((n.homes[5] + n.homes[6] + n.homes[7]) / 3 - 0.026) },
    lender:    { say: "Likes rising interest rates",           f: (n) => 0.03 * n.rateChange },
    rateHater: { say: "Hurt by rising interest rates",         f: (n) => -0.03 * n.rateChange },
  };

  // beta = how hard it moves when the whole market moves. luck = how wild it is on its own.
  const C = (name, does, ind, driver, beta, luck, growth, price) => ({ name, does, ind, driver, beta, luck, growth, price });
  const COMPANIES = [
    C("Kestrel Chips", "Computer chips", "tech", "rateHater", 1.5, 0.20, 16, 84),
    C("Driftwood Software", "Office software", "tech", "rateHater", 1.3, 0.16, 14, 56),
    C("Pixelmoth Games", "Video games", "media", "none", 1.1, 0.24, 11, 38),
    C("Nightjar Studios", "Movies and shows", "media", "none", 1.0, 0.20, 7, 45),
    C("Gull Harbor Bank", "Regional bank", "money", "lender", 1.1, 0.12, 6, 41),
    C("Twelve Oaks Bank", "Big city bank", "money", "lender", 1.3, 0.14, 7, 72),
    C("Copperline Insurance", "Home and car insurance", "money", "lender", 0.8, 0.10, 6, 90),
    C("Pantry Lane", "Grocery stores", "stores", "none", 0.5, 0.09, 5, 33),
    C("Marigold Discount", "Bargain stores", "stores", "shoppers", 0.7, 0.13, 7, 48),
    C("Northfold Outdoor", "Camping gear", "stores", "shoppers", 1.1, 0.18, 9, 27),
    C("Saltgrass Oil", "Oil wells", "energy", "oil", 0.8, 0.17, 4, 62),
    C("Big Elbow Gas", "Natural gas", "energy", "oil", 0.7, 0.20, 3, 24),
    C("Lantern Ridge Gold", "Gold mines", "gold", "gold", 0.1, 0.18, 3, 19),
    C("Plumbline Homes", "Builds new houses", "building", "building", 1.3, 0.18, 8, 53),
    C("Quarrystone Cement", "Cement and gravel", "building", "building", 1.0, 0.13, 6, 77),
    C("Tri-River Power", "Electric company", "utility", "rateHater", 0.4, 0.07, 4, 36),
    C("Clearbrook Water", "Water company", "utility", "rateHater", 0.4, 0.07, 4, 58),
    C("Juniper Medical", "Hospital equipment", "health", "none", 0.7, 0.12, 9, 95),
    C("Halden Bio", "Tests new drugs", "biotech", "none", 1.0, 0.32, 15, 22),
    C("Skylark Air", "Airline", "travel", "shoppers", 1.4, 0.20, 6, 31),
    C("Blue Anchor Cruises", "Cruise ships", "travel", "shoppers", 1.4, 0.20, 8, 29),
    C("Toastworks Cereal", "Breakfast food", "food", "shoppers", 0.5, 0.09, 4, 64),
    C("Prairie Line Rail", "Freight trains", "industry", "none", 0.9, 0.11, 6, 88),
    C("Bramble Motors", "Electric trucks", "industry", "rateHater", 1.6, 0.30, 18, 17),
  ];

  // effect = how much the news really moves the stock on average. The player never sees it.
  // A third entry means only that industry can get the headline.
  const NEWS = [
    ["The CEO bought $2 million of stock with her own money.", 0.07],
    ["Two directors bought shares after the price fell.", 0.05],
    ["It raised prices and customers kept buying.", 0.06],
    ["Its biggest rival is shutting down.", 0.05],
    ["It is using spare cash to buy back 5% of its shares.", 0.04],
    ["A large customer signed a five-year contract.", 0.05],
    ["It paid off a third of its loans early.", 0.03],
    ["The finance chief quit with no replacement named.", -0.08],
    ["It delayed its earnings report by three weeks.", -0.08],
    ["One customer now makes up half of all sales.", -0.05],
    ["It is selling new shares to pay its bills.", -0.07],
    ["Several executives sold most of their stock.", -0.05],
    ["It borrowed heavily to buy a company in a different business.", -0.05],
    ["It is all over social media and up 30% this month.", -0.05],
    ["Its new product sold out, and it can't make more until next year.", 0.03, "tech"],
    ["Unsold products are piling up in its warehouses.", -0.07, "tech"],
    ["Its last two releases flopped.", -0.05, "media"],
    ["Subscribers are staying longer than they used to.", 0.05, "media"],
    ["More of its borrowers are missing payments.", -0.08, "money"],
    ["Customers moved their savings here from other banks.", 0.05, "money"],
    ["Unsold inventory is growing twice as fast as sales.", -0.07, "stores"],
    ["Stores open more than a year are getting busier.", 0.06, "stores"],
    ["It found more reserves next to a field it already owns.", 0.05, "energy"],
    ["Its best wells are running dry faster than planned.", -0.07, "energy"],
    ["Its cost to dig each ounce fell by a tenth.", 0.05, "gold"],
    ["Buyers are canceling orders.", -0.08, "building"],
    ["It has a year of orders waiting.", 0.05, "building"],
    ["The state approved a price increase.", 0.04, "utility"],
    ["A storm damaged its network, and it isn't fully insured.", -0.05, "utility"],
    ["Hospitals are signing up for its yearly service plan.", 0.05, "health"],
    ["Early test results for its main drug look strong.", 0.09, "biotech"],
    ["It has eight months of cash left.", -0.10, "biotech"],
    ["Its trial signed up patients faster than planned.", 0.02, "biotech"],
    ["Bookings for next season are ahead of last year.", 0.05, "travel"],
    ["Its workers voted to strike.", -0.06, "travel"],
    ["Store brands are taking its shelf space.", -0.05, "food"],
    ["It cut package sizes and nobody seemed to notice.", 0.04, "food"],
    ["It is recalling everything it sold last year.", -0.08, "industry"],
    ["Its factories are running at full speed.", 0.04, "industry"],
  ];

  const SHOCKS = ["admitted its accounts were wrong", "was sued by the government", "lost its main building in a fire", "had a huge data breach"];

  const PLACES = [
    { name: "Duplex", where: "Old factory city",  col: 5, value: 80000,  rent: 0.095 },
    { name: "Condo",  where: "Beach town",        col: 6, value: 120000, rent: 0.082 },
    { name: "House",  where: "Pricey coast city", col: 7, value: 200000, rent: 0.066 },
  ];
  const SHAPE = {
    Solid: { ask: 1.02, repair: 0.06 }, Dated: { ask: 0.96, repair: 0.20 }, Rough: { ask: 0.88, repair: 0.45 },
  };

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

  // ---------- the market: real stretches of history in a new order ----------
  // The next stretch must begin with interest rates close to where the last one
  // ended, so rates never jump from 3% to 14% overnight. Unused stretches go first,
  // and nothing from the last ten years of play can come back.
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
      let choice = open(all).filter((i) => gap(i) <= 1);
      if (!choice.length) choice = open(recent).filter((i) => gap(i) <= 1);
      if (!choice.length) choice = [open(recent).reduce((a, b) => (gap(b) < gap(a) ? b : a))];
      const s = pick(g, choice);
      for (let k = s; k < s + len; k++) order.push(k);
    }
  }
  const period = (g, turn) => {
    const i = g.order[turn], r = HIST[i], next = HIST[i + 1] || r;
    return { year: r[0], market: r[2], inflation: r[3], rate: r[4], rateChange: next[4] - r[4], homes: { 5: r[5], 6: r[6], 7: r[7] } };
  };
  const rateNow = (g) => period(g, Math.min(g.turn, RULES.turns - 1)).rate;
  const mortgageRate = (g) => rateNow(g) + 1.8;
  const borrowRate = (g) => rateNow(g) + (JOBS[g.job].cheapLoans ? 0 : RULES.borrowExtra);
  const savingsRate = (g) => Math.max(0.25, rateNow(g) - 1.5);

  // ---------- companies ----------
  const pe = (c) => c.price / c.earn;
  const fairPe = (c) => clamp(12 + 0.7 * c.growth, 6, 40);

  // The hidden edge: cheap-for-its-growth stocks drift up, expensive ones drift
  // down, news matters, and heavy debt hurts when interest rates are high.
  function edge(g, c) {
    const value = clamp(RULES.pull * Math.log(fairPe(c) / pe(c)), -0.12, 0.12);
    return value + (c.news === null ? 0 : NEWS[c.news][1] * RULES.newsPower) + (c.debt === "High" && rateNow(g) > 7 ? -0.03 : 0);
  }
  // The economist's view of the next six months. Right about three times in four.
  function forecast(g) {
    const next = period(g, g.turn), before = g.turn ? period(g, g.turn - 1).inflation : next.inflation;
    const way = (x, gap) => (x > gap ? "rising" : x < -gap ? "falling" : "steady");
    const say = (truth) => (rand(g) < 0.75 ? truth : pick(g, ["rising", "falling", "steady"].filter((x) => x !== truth)));
    return { rates: say(way(next.rateChange, 0.15)), inflation: say(way(next.inflation - before, 0.003)),
      crash: next.market < -0.05 ? rand(g) < 0.75 : rand(g) < 0.12 };
  }
  function newReports(g) {
    if (JOBS[g.job].forecast) g.forecast = forecast(g);
    for (const c of g.companies) {
      const general = rand(g) < 0.6;   // the rest are headlines only its industry gets
      const fits = NEWS.map((n, i) => i).filter((i) => (general ? !NEWS[i][2] : NEWS[i][2] === c.ind));
      c.news = rand(g) < 0.68 && fits.length ? pick(g, fits) : null;
      if (rand(g) < 0.12) c.debt = pick(g, ["Low", "Medium", "High"]);
      const seen = edge(g, c) + 0.05 * bell(g);       // the analyst's view is useful but not perfect
      c.desk = seen > 0.03 ? "Likes it" : seen < -0.03 ? "Avoid" : "No strong view";
    }
  }
  function addCompany(g, slot) {
    const showing = new Set(g.companies.map((c) => c.name));
    const c = { ...pick(g, COMPANIES.filter((x) => !showing.has(x.name))) };
    c.base = c.growth;
    c.growth = clamp(c.growth + 4 * bell(g), -10, 35);
    c.price *= (0.7 + 0.6 * rand(g));
    c.debt = pick(g, ["Low", "Medium", "High"]);
    c.news = null; c.fresh = g.turn > 0;
    c.earn = c.price / (fairPe(c) * Math.exp(0.35 * bell(g)));
    g.companies[slot] = c;
  }
  // Some stocks you don't hold leave your list, and new ones take their place
  function swapCompanies(g) {
    g.companies.forEach((c) => { c.fresh = false; });
    const free = g.companies.map((c, i) => i).filter((i) => !g.shares[i] && !(g.fund && g.fund.bets[i]));
    for (let n = 0; n < 2 && free.length; n++) {
      const i = free.splice(Math.floor(rand(g) * free.length), 1)[0];
      if (rand(g) < RULES.swap) addCompany(g, i);
    }
  }
  function newListings(g) {
    const spots = [0, 1, 2];
    const insider = JOBS[g.job].insider;   // real estate agents see every listing and skip the buying fee
    if (!insider) spots.splice(Math.floor(rand(g) * 3), 1);
    g.listings = spots.map((i) => {
      const p = PLACES[i], shape = pick(g, Object.keys(SHAPE));
      const value = p.value * g.homeIndex[p.col] * (0.9 + 0.2 * rand(g));
      return { id: ++g.ids, place: i, shape, value, fee: insider ? 0 : RULES.buyFee, ask: value * SHAPE[shape].ask * (0.97 + 0.06 * rand(g)) };
    });
  }

  // ---------- start ----------
  function newGame(seed, job) {
    const g = {
      v: 4, stage: "pay", fund: null, seed, rng: seed | 0, job, turn: 0, ids: 0, cash: RULES.startCash, pay: JOBS[job].pay, costs: JOBS[job].costs || RULES.costs, shop: 0, forecast: null,
      homeIndex: { 5: 1, 6: 1, 7: 1 }, shares: {}, paid: {}, homes: [], listings: [], contacts: 0,
      record: { turns: 0, you: 1, market: 1 }, why: { economy: 0, clues: 0, luck: 0 },
      best: null, worst: null, path: [RULES.startCash], recap: null, over: null,
    };
    shuffleHistory(g, RULES.turns + 1);
    g.companies = [];
    for (let i = 0; i < RULES.slots; i++) addCompany(g, i);
    newReports(g);
    newListings(g);
    startLog(g);
    return g;
  }

  // ---------- money ----------
  const stockValue = (g) => g.companies.reduce((s, c, i) => s + (g.shares[i] || 0) * c.price, 0);
  const homeValue = (g) => g.homes.reduce((s, h) => s + h.value, 0);
  const debt = (g) => g.homes.reduce((s, h) => s + h.loan, 0);
  const netWorth = (g) => g.cash + stockValue(g) + homeValue(g) - debt(g) + (g.fund ? g.fund.mine : 0) + (g.shop || 0) * SHOP.resale;
  const vsMarket = (g) => g.record.you / g.record.market - 1;
  function goals(g) {
    return {
      money: netWorth(g) >= RULES.goal,
      time: g.record.turns >= RULES.recordTurns,
      record: g.record.turns > 0 && vsMarket(g) >= -RULES.recordGap,
    };
  }
  const canOpen = (g) => { const k = goals(g); return !g.over && g.stage === "pay" && k.money && k.time && k.record; };

  // ---------- choices. Each one returns true if it happened ----------
  function buyStock(g, i, dollars) {
    dollars = Math.min(dollars, g.cash);
    if (g.over || g.fund || !(dollars > 0)) return false;
    g.shares[i] = (g.shares[i] || 0) + dollars / g.companies[i].price;
    g.paid = g.paid || {};
    if (g.paid[i] !== undefined || g.shares[i] * g.companies[i].price <= dollars + 0.01) g.paid[i] = (g.paid[i] || 0) + dollars;
    g.cash -= dollars;
    return true;
  }
  function sellStock(g, i, dollars) {
    const have = (g.shares[i] || 0) * g.companies[i].price;
    if (g.over || !(dollars > 0) || !(have > 0)) return false;
    if (dollars >= have - 0.01) { g.cash += have; delete g.shares[i]; if (g.paid) delete g.paid[i]; return true; }
    if (g.paid?.[i] !== undefined) g.paid[i] *= 1 - dollars / have;
    g.shares[i] -= dollars / g.companies[i].price;
    g.cash += dollars;
    return true;
  }
  const homeCost = (l) => l.ask * (RULES.down + (l.fee ?? RULES.buyFee));
  function homeBlock(g, l) {   // why you can't buy it, or null if you can
    if (debt(g) + l.ask * (1 - RULES.down) > Math.max(g.pay, g.fund ? g.fund.lastPay : 0) * 2 * RULES.debtToPay) return "The bank says you owe too much for your income.";
    if (homeCost(l) > g.cash) return "short";
    return null;
  }
  function buyHome(g, id) {
    const l = g.listings.find((x) => x.id === id);
    if (g.over || !l || homeBlock(g, l)) return false;
    g.cash -= homeCost(l);
    g.homes.push({ id: l.id, place: l.place, shape: l.shape, value: l.value, loan: l.ask * (1 - RULES.down), rate: mortgageRate(g),
      rent: l.value * PLACES[l.place].rent / 2, selling: false });
    g.listings = g.listings.filter((x) => x.id !== id);
    return true;
  }
  function listHome(g, id) {   // it sells at the end of the turn, at whatever the price is then
    const h = g.homes.find((x) => x.id === id);
    if (g.over || !h) return false;
    h.selling = !h.selling;
    return true;
  }
  function growShop(g) {   // shop owners only: pay now for a bigger paycheck later
    if (g.over || g.fund || !JOBS[g.job].shop || g.cash < SHOP.step || g.shop >= SHOP.max) return false;
    g.cash -= SHOP.step; g.shop += SHOP.step; g.pay += SHOP.adds;
    return true;
  }
  const homeIncome = (h) => h.rent * (1 - RULES.upkeep) - h.loan * h.rate / 200;

  // ---------- how every stock's return is decided ----------
  // economy = the market times how sensitive the stock is, plus its industry's driver (real history)
  // clues   = the hidden edge from its price, news and debt
  // luck    = an industry surprise, a company surprise, and rare disasters
  function moveStocks(g, now) {
    const surprise = {};
    return g.companies.map((c) => {
      if (!(c.ind in surprise)) surprise[c.ind] = RULES.industry * bell(g);
      const beta = c.beta + (c.debt === "High" ? 0.2 : 0);
      const economy = beta * now.market + DRIVERS[c.driver].f(now), clues = edge(g, c);
      const bad = rand(g) < RULES.shock ? pick(g, SHOCKS) : null;
      const total = clamp(economy + clues + surprise[c.ind] + c.luck * bell(g) - (bad ? 0.45 : 0), -0.85, 1.5);
      c.last = total;
      c.price *= 1 + total;
      c.earn *= Math.exp(c.growth / 200);
      c.growth = clamp(c.growth + 0.25 * (c.base - c.growth) + 4 * bell(g), -12, 40);
      return { name: c.name, total, economy, clues, luck: total - economy - clues, bad };
    });
  }

  // Remember the best and worst call of the game, for the ending
  function remember(g, name, bet, moved, dollars) {
    const call = { name, bet, moved, dollars, year: HIST[g.order[g.turn]][0], fund: !!g.fund };
    if (dollars > 0 && !(g.best && g.best.dollars >= dollars)) g.best = call;
    if (dollars < 0 && !(g.worst && g.worst.dollars <= dollars)) g.worst = call;
  }

  // ---------- your fund ----------
  const FEES = { yearly: [0.01, 0.02, 0.03], profit: [0.10, 0.20, 0.30] };
  const fundSize = (g) => g.fund.outside + g.fund.mine;
  // How much investors hand you on day one. No luck here, so the player can see the tradeoff first.
  function raiseQuote(g, yearly, profit, share) {
    const known = 2e6 * Math.sqrt(g.contacts), record = clamp(1 + 2.5 * vsMarket(g), 0.4, 3);
    const price = { 0.01: 1.35, 0.02: 1, 0.03: 0.7 }[yearly] * { 0.1: 1.2, 0.2: 1, 0.3: 0.75 }[profit];
    return known * record * price * (0.8 + 0.5 * share);
  }
  function openFund(g, yearly = 0.02, profit = 0.2, share = 0.5) {
    if (!canOpen(g)) return false;
    g.companies.forEach((c, i) => sellStock(g, i, 1e15));
    if (g.shop) { g.cash += g.shop * SHOP.resale; g.shop = 0; }
    const outside = raiseQuote(g, yearly, profit, share), mine = Math.max(0, g.cash) * share;
    g.cash -= mine;
    g.stage = "fund"; g.recap = null;
    g.fund = { yearly, profit, outside, mine, first: outside, bets: {}, opened: g.turn, openWorth: netWorth({ ...g, fund: { mine } }),
      nav: 1, high: 1, track: 1, index: 1, history: [], lastPay: 0, fees: 0, investorGain: 0, ownGain: 0, peak: outside };
    if (g.log) g.then = { ...picture(g), homes: g.then.homes, open: { k: "open", yearly, profit, raised: Math.round(outside), mine: Math.round(mine) } };
    return true;
  }
  const bets = (g) => {
    let long = 0, short = 0;
    for (const w of Object.values(g.fund.bets)) w > 0 ? (long += w) : (short -= w);
    return { long, short, total: long + short, borrowed: Math.max(0, long - short - 1) };
  };
  // w = share of the fund in this stock. Above zero you profit if it rises, below zero if it falls.
  function setBet(g, i, w) {
    if (g.over || !g.fund) return false;
    w = Math.round(w * 100) / 100;
    const old = g.fund.bets[i] || 0;
    if (Math.abs(w) > RULES.maxBet + 1e-9 || w === old) return false;
    if (Math.abs(w) > Math.abs(old) && bets(g).total - Math.abs(old) + Math.abs(w) > RULES.maxTotal + 1e-9) return false;
    if (w === 0) delete g.fund.bets[i]; else g.fund.bets[i] = w;
    return true;
  }
  function moveMoney(g, dollars) {   // your own money: + puts it in the fund, - takes it out
    if (g.over || !g.fund) return false;
    dollars = clamp(dollars, -g.fund.mine, Math.max(0, g.cash));
    if (Math.abs(dollars) < 1) return false;
    g.cash -= dollars; g.fund.mine += dollars;
    return true;
  }
  function runFund(g, now, moves, recap, events) {
    const f = g.fund, size = fundSize(g), b = bets(g), out = { size, stocks: [] };
    let economy = 0, clues = 0, luck = 0;
    moves.forEach((m, i) => {
      const w = f.bets[i]; if (!w) return;
      economy += w * m.economy; clues += w * m.clues; luck += w * m.luck;
      out.stocks.push({ name: m.name, bet: w, total: w * m.total, economy: w * m.economy, clues: w * m.clues, luck: w * m.luck, stock: m.total });
      remember(g, m.name, w, m.total, size * w * m.total);
      if (m.bad) events.push(`${m.name} ${m.bad}. Nobody saw it coming.`);
    });
    // Big funds move prices when they trade, so good ideas earn them less
    const tooBig = clues > 0 ? -clues * size / (size + RULES.bigFund) : 0;
    const idle = 1 - b.long + b.short;
    const interest = (idle >= 0 ? idle * savingsRate(g) : idle * borrowRate(g)) / 200 - b.short * RULES.shortFee / 200;
    const gross = Math.max(-1, economy + clues + luck + tooBig + interest);

    // Fees. The profit fee only counts gains above the fund's best level so far.
    const start = f.outside, before = f.nav;
    const yearlyFee = f.yearly / 2;
    let nav = f.nav * (1 + gross) * (1 - yearlyFee);
    const profitFee = Math.max(0, nav - f.high) * f.profit;
    nav -= profitFee;
    f.high = Math.max(f.high, nav); f.nav = Math.max(nav, 0);
    const net = f.nav / before - 1 || 0;
    const feeYear = start * (1 + gross) * yearlyFee, feeProfit = before > 0 ? start * profitFee / before : 0;
    f.track *= 1 + net;
    f.outside = start * (1 + net);
    f.investorGain += start * net;
    const own = f.mine * gross; f.mine += own; f.ownGain += own;
    f.index *= 1 + now.market;
    if (f.nav <= 0) { f.nav = 1; f.high = 1; events.push("Your bets lost everything in the fund."); }

    // Running costs and tax, then the rest is yours
    const office = start > 0 ? RULES.officeCost * g.costs / (JOBS[g.job].costs || RULES.costs) + RULES.officeShare * start : 0;
    const profit = feeYear + feeProfit - office, tax = Math.max(0, profit) * RULES.tax, pay = profit - tax;
    g.cash += pay; f.fees += pay; f.lastPay = Math.max(0, pay);

    // Investors compare you with an index fund over the last year, and losses scare them
    f.history.push([net, now.market]);
    const last = f.history.slice(-2), grow = (k) => last.reduce((x, h) => x * (1 + h[k]), 1);
    const ahead = grow(0) - grow(1);
    let rate = 2 * ahead + 0.4 * Math.min(0, net) + 0.04 * bell(g);
    if (f.nav < 0.75 * f.high && ahead < 0) rate -= 0.15;
    rate = clamp(rate, -0.6, 0.6);
    let flow = f.outside * rate;
    if (ahead > 0.02) flow += f.first * clamp(ahead, 0, 0.3) * (0.5 + g.contacts / 60);
    if (start > 0 && f.outside + flow < RULES.minFund) {
      flow = -f.outside;
      events.push("Your last investors left. You're running only your own money until you build a new record.");
    }
    f.outside += flow;
    f.peak = Math.max(f.peak, f.outside);
    for (const [k, v] of [["economy", economy], ["clues", clues + tooBig], ["luck", luck]]) f[k] = (f[k] || 0) + size * v;
    Object.assign(out, { gross, net, economy, clues, luck, tooBig, interest, feeYear, feeProfit, office, tax, pay, ahead, flow, own });
    recap.fund = out;
  }

  // ---------- history: what you did each turn, and every price along the way ----------
  // g.then is a picture of your holdings when the turn began. Comparing it with now
  // gives your real moves, so buying and undoing leaves nothing behind.
  function picture(g) {
    return { shares: { ...g.shares }, bets: { ...(g.fund ? g.fund.bets : {}) }, homes: g.homes.map((h) => h.id), shop: g.shop || 0, mine: g.fund ? g.fund.mine : 0 };
  }
  function notePrices(g, onlyNew) {   // the 1 marks a stock that just joined, so its line starts fresh
    for (const c of g.companies) if (!onlyNew || c.fresh) (g.prices[c.name] = g.prices[c.name] || []).push(onlyNew ? [g.turn, c.price, 1] : [g.turn, c.price]);
  }
  function startLog(g) {
    g.log = []; g.logFrom = g.turn; g.prices = {}; g.then = picture(g);
    for (const c of g.companies) g.prices[c.name] = [[g.turn, c.price, 1]];
  }
  function actions(g) {
    const was = g.then, out = [];
    if (was.open) out.push(was.open);
    g.companies.forEach((c, i) => {
      if (g.fund) {
        const from = was.bets[i] || 0, to = g.fund.bets[i] || 0;
        if (Math.abs(to - from) > 0.001) out.push({ k: "bet", n: c.name, from, to });
      } else {
        const d = ((g.shares[i] || 0) - (was.shares[i] || 0)) * c.price;
        if (Math.abs(d) >= 1) out.push({ k: d > 0 ? "buy" : "sell", n: c.name, d: Math.round(Math.abs(d)), all: d < 0 && !g.shares[i] });
      }
    });
    for (const h of g.homes) {
      if (!was.homes.includes(h.id)) out.push({ k: "home", n: PLACES[h.place].name, d: Math.round(h.value) });
      if (h.selling) out.push({ k: "sellhome", n: PLACES[h.place].name });
    }
    if ((g.shop || 0) > was.shop) out.push({ k: "shop", d: g.shop - was.shop });
    if (g.fund && Math.abs(g.fund.mine - was.mine) >= 1) out.push({ k: "money", d: Math.round(g.fund.mine - was.mine) });
    return out;
  }

  // ---------- six months go by ----------
  function endTurn(g) {
    if (g.over) return g;
    if (!g.log) startLog(g);
    const did = actions(g);
    const now = period(g, g.turn), job = JOBS[g.job], events = [], before = netWorth(g);
    const recap = { market: now.market, inflation: now.inflation, before, stocks: [], homes: [], events, pay: 0, costs: g.costs };

    // Job. Once you run a fund, your fees are your pay (teachers also keep a pension).
    if (g.fund) recap.pay = g.pay * (job.pension || 0);
    else {
      let pay = g.pay;
      if (job.bonus) {
        const homes = (now.homes[5] + now.homes[6] + now.homes[7]) / 3;
        const good = job.follows === "homes" ? 0.6 + 8 * (homes - 0.026) : 0.5 + 2 * (now.market - 0.05);
        pay += job.bonus * (g.pay / job.pay) * clamp(good + 0.25 * bell(g), 0, 1.4);
      }
      if (job.shop && now.market < -0.05) { pay *= 1 - SHOP.slump; events.push("Customers cut back, and your shop earned a quarter less."); }
      if (rand(g) < (now.market < -0.05 ? job.layoff : job.layoff / 6)) {
        pay *= 0.5;
        events.push("You were laid off and lost three months of pay before finding a new job.");
      }
      recap.pay = pay;
      if (job.training && g.turn + 1 === job.training) { g.pay *= job.jump; events.push(`Your training is over. Your pay jumps to ${money(g.pay)} every six months.`); }
    }
    recap.interest = g.cash >= 0 ? g.cash * savingsRate(g) / 200 : g.cash * RULES.cardRate;
    g.cash += recap.interest + recap.pay - g.costs;
    g.contacts += job.contacts;

    // Stocks
    const inStocks = stockValue(g), worth = g.companies.map((c, i) => (g.shares[i] || 0) * c.price), moves = moveStocks(g, now);
    recap.moves = moves.map((m, i) => ({ name: m.name, total: m.total, value: worth[i], bet: g.fund ? g.fund.bets[i] || 0 : 0 }));
    if (g.fund) runFund(g, now, moves, recap, events);
    else {
      let gain = 0;
      moves.forEach((m, i) => {
        const value = worth[i]; if (!(value > 0)) return;
        if (m.bad) events.push(`${m.name} ${m.bad}. Nobody saw it coming.`);
        recap.stocks.push({ ...m, value });
        remember(g, m.name, 1, m.total, value * m.total);
        gain += value * m.total;
        for (const k of ["economy", "clues", "luck"]) g.why[k] += value * m[k];
      });
      if (inStocks > 0 && inStocks >= RULES.recordShare * before) {   // a token holding doesn't count
        g.record.turns++; g.record.you *= 1 + gain / inStocks; g.record.market *= 1 + now.market;
      }
    }

    // Property
    for (const col of [5, 6, 7]) g.homeIndex[col] *= 1 + now.homes[col];
    for (const h of g.homes) {
      const p = PLACES[h.place], change = now.homes[p.col] + 0.015 * bell(g);
      const income = homeIncome(h);
      let repair = 0;
      if (rand(g) < SHAPE[h.shape].repair) {
        repair = h.value * (0.03 + 0.04 * rand(g));
        events.push(`Your ${p.name.toLowerCase()} needed ${money(repair)} of repairs.`);
        if (h.shape === "Rough" && rand(g) < 0.5) h.shape = "Dated";
      }
      h.value *= 1 + change;
      h.rent *= 1 + now.inflation;
      g.cash += income - repair;
      recap.homes.push({ name: p.name, change, income, repair });
      if (h.selling) {
        const cash = h.value * (1 - (job.insider ? RULES.sellFee / 2 : RULES.sellFee)) - h.loan;
        g.cash += cash; h.gone = true;
        events.push(`Your ${p.name.toLowerCase()} sold for ${money(h.value)}. After the loan and fees, ${cash >= 0 ? "you kept " + money(cash) : "you still owed " + money(-cash)}.`);
      }
    }
    g.homes = g.homes.filter((h) => !h.gone);
    g.costs *= 1 + now.inflation;
    g.pay *= 1 + now.inflation + RULES.raise;

    // Out of cash: stocks first, then your money in the fund, then property in a rush, then the credit card
    if (g.cash < 0 && stockValue(g) > 0) {
      const need = Math.min(-g.cash, stockValue(g)), part = need / stockValue(g);
      g.companies.forEach((c, i) => { if (g.shares[i]) sellStock(g, i, g.shares[i] * c.price * part); });
      events.push(`You ran out of cash and had to sell ${money(need)} of stock.`);
    }
    if (g.cash < 0 && g.fund && g.fund.mine > 0) {
      const need = Math.min(-g.cash, g.fund.mine);
      g.cash += need; g.fund.mine -= need;
      events.push(`You ran out of cash and had to take ${money(need)} of your own money out of the fund.`);
    }
    if (g.cash < -RULES.cardLimit && g.shop) {
      g.cash += g.shop * SHOP.resale; g.shop = 0; g.pay = Math.min(g.pay, job.pay * g.costs / RULES.costs);
      events.push("You ran out of cash and had to sell everything you put into your shop.");
    }
    while (g.cash < -RULES.cardLimit && g.homes.length) {
      const h = g.homes.shift(), cash = h.value * (1 - RULES.rushFee) - h.loan;
      g.cash += cash;
      events.push(`You ran out of cash and had to sell your ${PLACES[h.place].name.toLowerCase()} in a rush.`);
    }
    if (g.cash < 0 && g.cash >= -RULES.cardLimit) events.push(`You owe ${money(-g.cash)} on a credit card at 20% a year.`);

    g.turn++;
    recap.after = netWorth(g);
    g.path.push(recap.after);
    const held = (m) => (g.fund ? m.bet : Math.round(m.value));
    g.log.push({ t: g.turn - 1, did, fund: !!g.fund, market: now.market, d: Math.round(recap.after - before), events: [...events],
      held: recap.moves.filter(held).map((m) => [m.name, held(m), +m.total.toFixed(4)]) });
    notePrices(g);
    g.recap = recap;
    if (g.cash < -RULES.cardLimit) g.over = "broke";
    else if (recap.after >= RULES.win) g.over = "billion";
    else if (g.turn >= RULES.turns) g.over = "retired";
    if (!g.over) { swapCompanies(g); notePrices(g, true); newReports(g); newListings(g); }
    g.then = picture(g);
    return g;
  }

  function retire(g) { if (g.over) return false; g.over = "retired"; return true; }
  const age = (g, turn = g.turn) => RULES.startAge + turn / 2;

  // One finished game, boiled down to what the stats page keeps
  function summary(g) {
    let picks = 0, right = 0;   // a pick is right if it beat the market that turn (or lagged it, when you bet against)
    for (const l of g.log || []) for (const [, amount, moved] of l.held) { picks++; if (amount > 0 ? moved > l.market : moved < l.market) right++; }
    const call = (c) => c && { name: c.name, dollars: Math.round(c.dollars), moved: c.moved, bet: c.bet };
    return { id: g.seed + "-" + g.turn, job: g.job, how: g.over, age: age(g), worth: Math.round(netWorth(g)), opened: g.fund ? age(g, g.fund.opened) : null,
      fund: g.fund ? [+(g.fund.track * 100).toFixed(1), +(g.fund.index * 100).toFixed(1)] : null, picks, right, best: call(g.best), worst: call(g.worst) };
  }

  // Which real years the player lived through, e.g. ["1995 to 1998"]
  function yearsLived(g) {
    const out = [];
    for (let t = 0; t < g.turn; t++) {
      const i = g.order[t], last = out[out.length - 1];
      if (last && i === last[1] + 1) last[1] = i; else out.push([i, i]);
    }
    return out.map(([a, b]) => ({ from: HIST[a][0], to: HIST[b][0],
      market: HIST.slice(a, b + 1).reduce((x, r) => x * (1 + r[2]), 1) - 1 }));
  }
  const money = (x) => (x < 0 ? "\u2212$" : "$") + Math.abs(Math.round(x)).toLocaleString("en-US");

  return { summary, startLog, actions, RULES, JOBS, SHOP, growShop, retire, age, borrowRate, shuffleHistory, COMPANIES, DRIVERS, FEES, fundSize, raiseQuote, bets, setBet, moveMoney, NEWS, PLACES, SHAPE, HIST, newGame, buyStock, sellStock, buyHome, listHome, homeCost, homeBlock, homeIncome,
    endTurn, openFund, canOpen, goals, netWorth, stockValue, homeValue, debt, vsMarket, pe, fairPe, edge, period, rateNow, mortgageRate, savingsRate, yearsLived, money };
})();
if (typeof module !== "undefined") module.exports = Engine;
