// Everything you see. The rules are in engine.js.
{
const E = Engine, $ = E.money, app = document.getElementById("app"), nav = document.querySelector(".site nav"), KEY = "race-to-a-billion", STATS = KEY + "-stats", SEEN = KEY + "-seen", ROLE = Object.keys(ROLES);
let g = null, slide = null, undo = [], asking = false, fees = null, tab = "invest", side = null, looking = null, turnPicked = null, role = "owner", rolling = null, lastSide = null;
// side = what the panel shows: null for the last six months, or "co:name", "ind:key", "eco", "rev". looking = the history page.
const still = () => matchMedia("(prefers-reduced-motion:reduce)").matches, narrow = () => innerWidth <= 1080;
const store = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const games = () => load(STATS) || [];

// ---------- words and numbers ----------
const minus = "\u2212";
const pct = (x, d = 0) => { const n = Math.abs(x * 100).toFixed(d); return (+n === 0 ? "" : x > 0 ? "+" : minus) + n + "%"; };
const plain = (x, d = 0) => (x < 0 && +(x * 100).toFixed(d) !== 0 ? minus : "") + Math.abs(x * 100).toFixed(d) + "%";
const tone = (x) => (x > 0.0005 ? "up" : x < -0.0005 ? "down" : "");
const col = (x, d) => `<span class="num ${tone(x)}">${pct(x, d)}</span>`;
const short = (x) => { const a = Math.abs(x), s = x < 0 ? minus + "$" : "$"; return a >= 999.5e9 ? s + (a / 1e12).toFixed(2) + " trillion" : a >= 999.5e6 ? s + (a / 1e9).toFixed(2) + " billion" : a >= 1e6 ? s + (a / 1e6).toFixed(1) + " million" : $(x); };
const tiny = (x) => { const a = Math.abs(x), s = x < 0 ? minus + "$" : "$"; return a >= 999.5e9 ? s + (a / 1e12).toFixed(2) + "T" : a >= 999.5e6 ? s + (a / 1e9).toFixed(2) + "B" : a >= 1e6 ? s + (a / 1e6).toFixed(1) + "M" : a >= 1e4 ? s + Math.round(a / 1e3) + "k" : $(x); };
const plus = (x, f = short) => (x >= 0 ? "+" : "") + f(x);
const ageText = (t) => `${Math.floor(E.age(g, t))}${t % 2 ? " and a half" : ""}`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const ind = (k) => E.INDUSTRIES[k];

const lower = (s) => (/^Fed /.test(s) ? s : s.replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())), aRole = (k) => `${/^[AEIOU]/.test(E.JOBS[k].name) ? "an" : "a"} ${lower(E.JOBS[k].name)}`;

// ---------- logo: a one and nine zeros ----------
const logo = () => `<svg viewBox="0 0 44 30" aria-hidden="true"><path d="M1 8.2 8.4 2h4v26H6.6V9L1 13.2z" fill="#fff"/>${[...ROLE.map((k) => ROLES[k].bright), "#fff"].map((c, i) => `<circle cx="${20.5 + (i % 3) * 9.6}" cy="${5.6 + Math.floor(i / 3) * 9.4}" r="3.7" fill="${c}"/>`).join("")}</svg>`;

// ---------- drawings ----------
// The rules only decide where a price is every six months. Between those points the charts show a path:
// the market and interest rates use the real months, and each stock adds its own wobble on top of the market's.
const dice = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
function wander(key, n, size) {   // n steps that start and end at zero
  const r = dice(key), w = [0]; for (let i = 1; i <= n; i++) w.push(w[i - 1] + (r() + r() + r() - 1.5) * 2); const end = w[n]; return w.map((v, i) => (v - end * i / n) * size / Math.sqrt(n));
}
const month = (t, kind) => MONTHS[E.period(g, t).i][kind], between = (list, f) => { const k = f * 6, a = Math.floor(k), at = (i) => (i <= 0 || i >= 6 ? 0 : list[i - 1]); return at(a) + (at(a + 1) - at(a)) * (k - a); };
// v = one value every six months, from = the turn of the first one. shape(t, f) = how far off the straight line to be, f of the way through turn t
function weave(v, from, steps, shape, logs = true) {
  const out = [];
  for (let i = 0; i < v.length - 1; i++) { const L = logs && v[i] > 0 && v[i + 1] > 0, a = L ? Math.log(v[i]) : v[i], b = L ? Math.log(v[i + 1]) : v[i + 1], off = shape(from + i, steps); for (let k = 0; k < steps; k++) { const y = a + (b - a) * k / steps + off[k] * (L || !logs ? 1 : Math.abs(v[i]) + Math.abs(b - a)); out.push([i + k / steps, L ? Math.exp(y) : y]); } }
  out.push([v.length - 1, v[v.length - 1]]); return out;
}
const stepsFor = (n, W) => [24, 12, 6, 3].find((k) => n * k <= W * 1.1) || 2;
const marketShape = (t, n) => Array.from({ length: n + 1 }, (_, k) => between(month(t, 0), k / n) / 1000);
function wealthPath(path, W) {   // your wealth rides the market as much as you were in it
  return weave(path, 0, Math.min(12, stepsFor(path.length, W)), (t, n) => { const l = g?.log?.[t], sum = l ? l.held.reduce((a, h) => a + Math.abs(h[1]), 0) : 0, net = l ? l.held.reduce((a, h) => a + h[1], 0) : 0, k = l?.fund ? 1 : 1 / Math.max(1, path[t]), m = marketShape(t, n), w = wander("me" + g?.seed + t, n, 0.003 + 0.06 * Math.min(1.2, sum * k)); return m.map((x, i) => x * Math.max(-0.5, Math.min(1, net * k)) * 0.8 + w[i]); });
}
const pathText = (P, x, y) => P.map(([i, v]) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
function drawWealth(el, path, { dark = true, mark = null, axis = false } = {}) {
  const W = el.clientWidth, H = el.clientHeight; if (!W) return;
  const ink = dark ? "#fff" : "var(--ink)", line = dark ? "var(--bright)" : "var(--accent)", ground = dark ? "var(--deep)" : "#fff", P = wealthPath(path, W), top = Math.max(...P.map((p) => p[1])), log = top > 4e5, L = (v) => (log ? Math.log10(Math.max(v, 5e3)) : v), left = axis ? 54 : 0, right = 10, under = axis ? 28 : 4;
  const goal = log ? [1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12].find((k) => k > top) || 1e12 : E.RULES.goal, over = top > goal, hi = log ? Math.max(L(goal), L(top)) + 0.02 : (axis ? top : Math.max(goal, top)) * 1.02, lo = log ? Math.min(4, L(Math.max(5e3, Math.min(...path)))) : Math.min(0, ...P.map((p) => p[1]));
  const n = Math.max(path.length - 1, axis ? 8 : 10), x = (i) => left + i / n * (W - left - right), y = (v) => H - under - (L(v) - lo) / (hi - lo) * (H - under - 24), name = (v) => (v >= 1e12 ? `$${v / 1e12}T` : v >= 1e9 ? `$${v / 1e9}B` : v >= 1e6 ? `$${v / 1e6}M` : v ? `$${v / 1e3}k` : "$0");
  const gap = [5e3, 1e4, 2e4, 5e4, 1e5].find((k) => top / k <= 4.5) || 1e5, lines = axis ? (log ? [1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12].filter((v) => v <= Math.max(goal, top)) : Array.from({ length: Math.floor(top / gap) + 1 }, (_, i) => i * gap)) : over ? [] : [goal], pts = pathText(P, x, y), lx = x(path.length - 1), ly = y(path[path.length - 1]);
  el.setAttribute("viewBox", `0 0 ${W} ${H}`);
  // The goal's name sits at the left, where the line always starts low
  el.innerHTML = `<defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${line}" stop-opacity=".3"/><stop offset="1" stop-color="${line}" stop-opacity="0"/></linearGradient></defs>`
    + lines.map((v) => `<line x1="${left}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="${ink}" stroke-opacity="${dark ? 0.24 : 0.1}" ${axis ? "" : 'stroke-dasharray="2 5"'}/><text x="${axis ? left - 8 : 0}" y="${axis ? y(v) + 4 : y(v) - 8}" text-anchor="${axis ? "end" : "start"}" fill="${ink}" fill-opacity="${dark ? 0.82 : 0.68}" font-size="13">${axis || log ? name(v) : "$100k opens your fund"}</text>`).join("")
    + `<polygon points="${left},${H - under} ${pts} ${lx},${H - under}" fill="url(#fade)"/><polyline points="${pts}" fill="none" stroke="${line}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`
    + (mark === null ? `<circle cx="${lx}" cy="${ly}" r="5" fill="${line}" stroke="${ground}" stroke-width="2"/>` : "")
    + (axis ? Array.from({ length: Math.floor(n / 2) + 1 }, (_, i) => i * 2).filter((i) => i % (2 * Math.ceil(n / 2 / Math.max(2, W / 110))) === 0 && x(i) < W - 12).map((i) => `<text x="${x(i)}" y="${H - 7}" text-anchor="${i ? "middle" : "start"}" fill="${ink}" fill-opacity=".68" font-size="13">${i ? "" : "Age "}${22 + i / 2}</text>`).join("") : "")
    + (mark !== null ? `<line x1="${x(mark)}" x2="${x(mark)}" y1="14" y2="${H - 28}" stroke="${ink}" stroke-opacity=".4"/><circle cx="${x(mark)}" cy="${y(path[Math.min(mark, path.length - 1)])}" r="6" fill="${line}" stroke="${ground}" stroke-width="2"/>` : "");
  el.at = (px) => Math.max(0, Math.min(path.length - 1, Math.round((px - left) / (W - left - right) * n)));
}
// A price, with a dot wherever you bought or sold. The scale has its own strip on the right, so nothing sits on the line.
function drawPrice(el, name) {
  const c = E.byName(g, name), wide = E.isWide(name), V = wide ? (name === E.INDEX ? g.index : g.bonds) : c?.prices;
  if (!V || V.length < 2) { el.style.height = "30px"; el.innerHTML = `<text x="0" y="18" font-size="14" fill="var(--soft)">It just joined the market, so there's no history yet.</text>`; return; }
  const W = el.clientWidth, H = el.clientHeight, from = wide ? -E.RULES.warmup : c.since, steps = stepsFor(V.length, W), P = weave(V, from, name === E.INDEX ? 6 : Math.min(24, steps), name === E.INDEX ? marketShape : name === E.BONDS ? (t, n) => Array.from({ length: n + 1 }, (_, k) => -0.065 * between(month(t, 1), k / n) / 100) : (t, n) => { const m = marketShape(t, n), w = wander(name + g.seed + t, n, c.luck * 1.15); return m.map((x, i) => x * Math.min(1.5, c.beta) + w[i]); });
  const all = P.map((p) => p[1]), lo = Math.min(...all), hi = Math.max(...all), R = 46, base = H - 24, x = (i) => i / (V.length - 1) * (W - R - 6) + 2, y = (v) => base - 6 - (v - lo) / (hi - lo || 1) * (base - 18), i0 = -from, fmt = (v) => "$" + (v >= 10 ? Math.round(v) : v.toFixed(1)), pts = pathText(P, x, y), up = V[V.length - 1] >= V[Math.max(0, V.length - 2)], color = up ? "var(--up)" : "var(--down)";
  let s = `<defs><linearGradient id="pf" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".16"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>` + [hi, (hi + lo) / 2, lo].map((v) => `<line x1="0" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--ink)" stroke-opacity=".08"/><text x="${W}" y="${y(v) + 4}" text-anchor="end" font-size="13" fill="var(--soft)">${fmt(v)}</text>`).join("");
  s += `<polygon points="${x(0)},${base} ${pts} ${x(V.length - 1)},${base}" fill="url(#pf)"/><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/>`;
  const startAge = i0 > 0 && i0 < V.length - 1 && x(i0) < W - R - 70; if (startAge) s += `<line x1="${x(i0)}" x2="${x(i0)}" y1="10" y2="${base}" stroke="var(--ink)" stroke-opacity=".25" stroke-dasharray="2 4"/><text x="${Math.max(24, x(i0))}" y="${H - 5}" text-anchor="middle" font-size="13" fill="var(--soft)">Age 22</text>`;
  s += `<text x="${W - R}" y="${H - 5}" text-anchor="end" font-size="13" fill="var(--soft)">Now</text>`;
  for (const [t, did] of [...g.log.map((l) => [l.t, l.did]), [g.turn, E.actions(g)]]) for (const a of did) { if (a.n !== name || !["buy", "sell", "bet"].includes(a.k)) continue; const i = t - from; if (i < 0 || i >= V.length) continue; const more = a.k === "buy" || a.to > a.from; s += `<circle cx="${x(i)}" cy="${y(V[i])}" r="4" fill="${more ? "var(--accent)" : "#fff"}" stroke="${more ? "#fff" : "var(--accent)"}" stroke-width="1.8"/>`; }
  el.setAttribute("viewBox", `0 0 ${W} ${H}`); el.innerHTML = s;
}
// A line against a normal level. P = [position, value] pairs. The level's name sits in its own strip on the right.
function drawLine(el, P, base, text = "") {
  const W = el.clientWidth, H = el.clientHeight, R = text ? 58 : 6, vals = P.map((p) => p[1]), all = base === null ? vals : [...vals, base], lo = Math.min(...all), hi = Math.max(...all), n = P[P.length - 1][0] || 1, x = (i) => 2 + i / n * (W - R - 4), y = (a) => H - 6 - (a - lo) / (hi - lo || 1) * (H - 14), pts = pathText(P, x, y), b = base === null ? H : y(base), last = P[P.length - 1];
  el.setAttribute("viewBox", `0 0 ${W} ${H}`);
  el.innerHTML = `<polygon points="${x(0)},${b} ${pts} ${x(n)},${b}" fill="var(--accent)" fill-opacity=".12"/>${base === null ? "" : `<line x1="0" x2="${W - R}" y1="${b}" y2="${b}" stroke="var(--ink)" stroke-opacity=".35" stroke-dasharray="2 4"/><text x="${W}" y="${b + 4}" text-anchor="end" font-size="13" fill="var(--soft)">${text}</text>`}<polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/><circle cx="${x(last[0])}" cy="${y(last[1])}" r="4" fill="var(--accent)"/>`;
}
function drawBars(el, v) {   // one bar every six months, up or down from zero
  const W = el.clientWidth, H = el.clientHeight, lo = Math.min(0, ...v), hi = Math.max(0, ...v), y = (a) => H - 2 - (a - lo) / (hi - lo || 1) * (H - 4), w = W / v.length;
  el.setAttribute("viewBox", `0 0 ${W} ${H}`); el.innerHTML = v.map((a, i) => `<rect x="${i * w + 1.5}" y="${Math.min(y(a), y(0))}" width="${w - 3}" height="${Math.max(2, Math.abs(y(a) - y(0)))}" rx="2" fill="var(--accent)" fill-opacity="${i === v.length - 1 ? 1 : 0.34}"/>`).join("");
}
// Industry profits, by quarter, with the bumps a real industry has
const cyclePath = (k, n) => { const all = g.sectors[k].past, v = all.slice(-n), from = all.length - v.length, amp = ind(k).cycles.reduce((a, c) => a + c[1], 0), r = v.map((a, i) => (i === v.length - 1 ? a : a * Math.exp((dice(k + g.seed + (from + i))() - 0.5) * amp * 0.5))); return weave(r, from, 4, (t, s) => wander(k + g.seed + "q" + t, s, 0.02 + amp * 0.13)); };

// ---------- front page: a live race between the eight roles, played by the real game ----------
let racing = 0;
function home() {
  const on = g && !g.over;
  app.innerHTML = `<div class="hero stage"><div><h1>Race to a billion</h1><p>You're 22 with $10,000 and a job. Read the market, open your own hedge fund, and get to $1 billion before you turn ${E.age(g || {}, E.RULES.turns)}.</p><button class="btn white big" data-act="${on ? "game" : "roles"}">${on ? "Keep playing" : "Start here"}</button></div>
  <div class="race"><div class="head"><b class="clock">Age 22</b><span>First to $1 billion</span></div><div class="lanes" role="group" aria-label="The race between the eight roles. Pick one to start.">${ROLE.map((k) => `<button class="lane" data-role="${k}" style="--c:${ROLES[k].bright}"><span>${E.JOBS[k].name}<b class="amt">$10,000</b></span><div class="bar"><i></i></div></button>`).join("")}</div></div></div>`;
  const me = ++racing, lanes = [...app.querySelectorAll(".lane")], clock = app.querySelector(".clock"), TURN = 210; let from, runs, order = "", lead = null;
  const at = (v) => 0.03 + 0.97 * Math.max(0, Math.min(1, (Math.log10(Math.max(v, 1e4)) - 4) / 5));
  const fresh = () => { const seed = Math.floor(Math.random() * 2 ** 30); runs = ROLE.map((k, i) => Race.play(seed + i * 7919, k)); lanes.forEach((l) => l.classList.remove("won")); from = performance.now(); };
  const show = (t) => {
    const i = Math.floor(t), f = t - i, now = runs.map((r, k) => {
      const last = r.path.length - 1, a = r.path[Math.min(i, last)], b = r.path[Math.min(i + 1, last)], v = a + (b - a) * f, L = lanes[k], won = r.won !== null && i >= r.won, text = v < 0 && i >= last ? "Broke" : won ? "" : tiny(v), amt = L.querySelector(".amt");
      L.querySelector("i").style.transform = `translateX(${((at(a) + (at(b) - at(a)) * f - 1) * 100).toFixed(2)}%)`; if (amt.textContent !== text) amt.textContent = text; if (won) L.classList.add("won"); return won ? 1e12 - r.won : v; });
    const rank = now.map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]).map((r) => r[1]), key = rank.join();
    if (f < 0.15 && key !== order) { order = key; rank.forEach((k, p) => { lanes[k].style.transform = `translateY(${p * 100}%)`; }); }
    if (f < 0.15 && i > 3 && rank[0] !== lead) { lead = rank[0]; paint(ROLE[lead]); }
    const first = runs[rank[0]], c = `Age ${Math.min(E.age({}, E.RULES.turns), 22 + Math.floor(i / 2))}${first.won !== null && i >= first.won ? `. ${E.JOBS[first.job].name} wins at ${Math.floor(22 + first.won / 2)}` : ""}`; if (clock.textContent !== c) clock.textContent = c;
  };
  setTimeout(() => {
    if (me !== racing) return; fresh(); show(0);
    if (still()) return show(E.RULES.turns);
    const tick = (now) => { if (me !== racing || !clock.isConnected) return; const t = Math.max(0, (now - from) / TURN), end = Math.max(...runs.map((r) => r.path.length - 1)); show(Math.min(t, end)); if (t > end + 24) { fresh(); order = ""; } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }, 60);
}
function roles() {
  const J = E.JOBS[role], R = ROLES[role];
  app.innerHTML = `<div class="pick stage"><div class="who" aria-live="polite"><h1>${J.name}</h1><p class="line">${R.line}</p><div class="go"><button class="btn white big" data-act="start">Start as ${aRole(role)}</button><button class="btn clear big skip" data-act="skip">Start at the fund</button><p>${$(J.pay)} every six months. Living costs ${$(J.costs || E.RULES.costs)}.<br>${J.layoff ? `${Math.round(J.layoff * 100)}% chance of a layoff in a crash.` : "You can't be laid off."}<br>Or skip to age ${E.RULES.startAge + E.RULES.skip.turns / 2} with ${$(E.RULES.skip.money)} and open your fund now.</p></div>
  <ul class="brief3"><li><b>You do</b>${R.short[0]}</li><li><b>You get</b>${R.short[1]}</li><li><b>The catch</b>${R.short[2]}</li></ul>
  <details class="dark" id="about"><summary>More about this role</summary><dl><div><dt>Your job</dt><dd>${R.now}</dd></div><div><dt>How it helps you invest</dt><dd>${R.edge}</dd></div><div><dt>Once you run a fund</dt><dd>${R.later}</dd></div><div><dt>The catch</dt><dd>${R.catch}</dd></div></dl></details></div>
  <div class="roles" role="group" aria-label="Roles">${ROLE.map((k) => `<button class="rolebtn" data-role="${k}" aria-current="${k === role}" style="--c:${ROLES[k].bright};--k:${ROLES[k].accent}"><i></i><span><b>${E.JOBS[k].name}</b><small>${ROLES[k].line}</small></span></button>`).join("")}</div></div>`;
}
// ---------- the game: what stands out about a company ----------
// Everything on the detail page, boiled down to the few things worth knowing. The strongest one shows on the row.
function standouts(c) {
  const norm = E.normal(g, c), pct1 = Math.abs((Math.exp(norm) - 1) * 100).toFixed(0), pe = E.pe(c), value = Math.log((8 + 1.2 * Math.max(-2, c.expect)) / pe) + norm, cov = E.cover(g, c), out = [], add = (s, short, why) => out.push({ s, short, why });
  const call = g.calls[c.name]; if (call) add(9, call.up ? "Should beat the market" : "Should lag the market", `${call.deep ? "You dug into this one, so it's" : `${call.who === "you" ? "Your own view" : "Your research"} says so. It's`} right about ${Math.round(call.right * 10)} times in 10.`), out[0].tone = call.up ? "up" : "down";
  if (E.rumors(g)?.includes(c.name)) add(10, "May be bought soon", "You heard a rumor. About half of them come true, and the price usually jumps a quarter or more.");
  if (cov < 2.2) add(4 - cov, cov < 1.3 ? "May not pay its lenders" : "Deep in debt", `Its profits cover its interest ${cov.toFixed(1)} times. In a bad stretch, it could go bankrupt.`);
  if (norm > 0.22) add(norm * 2.6, "Profits near a peak", `They're ${pct1}% above a normal year. Good times don't last, so its P/E looks lower than it should.`);
  if (norm < -0.18) add(-norm * 2.6, "Profits near a low", `They're ${pct1}% below a normal year. Bad times don't last, so its P/E looks higher than it should.`);
  if (Math.abs(value) > 0.22) add(Math.abs(value) * 1.7, value > 0 ? "Looks cheap" : "Looks expensive", `Its P/E is ${pe.toFixed(0)}, and people expect ${c.expect > 0 ? `profits to grow ${c.expect}%` : c.expect < 0 ? `profits to shrink ${-c.expect}%` : "no growth"}.`);
  if (c.insiders !== "Quiet") add(0.95, `Executives are ${c.insiders.toLowerCase()}`, c.insiders === "Buying" ? "The people who run it are putting in their own money. That's right more often than not." : "The people who run it are cashing out. Sometimes they just need the money.");
  if (!c.fresh && Math.abs(c.beat) > 0.02) add(Math.abs(c.beat) * 26, c.beat > 0 ? "Just beat forecasts" : "Just missed forecasts", `It earned ${Math.abs(c.beat * 100).toFixed(1)}% ${c.beat > 0 ? "more" : "less"} than people expected. That often happens twice in a row.`);
  if (c.crowd > 0.6) add(c.crowd * 1.15, "Everyone loves it", "Loved stocks fall hard when something goes wrong.");
  if (c.crowd < -0.6) add(-c.crowd * 1.15, "Everyone avoids it", "It can jump on small good news, because nobody expects any.");
  if (c.expect >= 17) add(0.8, "Growing fast", `People expect ${c.expect}% growth in the next year, so it has a lot to live up to.`);
  if (c.expect < 0) add(0.8, "Shrinking", `People expect its profits to fall ${-c.expect}% in the next year.`);
  return out.sort((a, b) => b.s - a.s);
}
const past = (n, f) => { const k = Math.min(n, g.turn + E.RULES.warmup); return Array.from({ length: k }, (_, i) => f(E.period(g, g.turn - k + i))); }; const year = (p) => (1 + p.inflation) ** 2 - 1, PHASE = { shrinking: "Shrinking", recovering: "Recovering", growing: "Growing", slowing: "Slowing" };
function economy() {
  const a = E.period(g, g.turn - 1), b = E.period(g, g.turn - 2), rate = E.rateNow(g), way = (x, y, gap) => (x > y + gap ? "rising" : x < y - gap ? "falling" : "steady");
  return { a, b, rate, phase: PHASE[E.PHASES[a.phase]], rates: way(rate, a.rate, 0.15), inf: way(year(a), year(b), 0.004) };
}
const ECO = { Shrinking: "shrinking", Recovering: "recovering", Growing: "growing", Slowing: "slowing down" };
const ecoLine = () => `<button class="eco" data-side="eco">The economy is ${ECO[economy().phase]}<span aria-hidden="true">\u203a</span></button>`;

// ---------- the game: one control for every position ----------
const holdings = () => (g.fund ? Object.entries(g.fund.bets) : Object.entries(g.hold)).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
const amount = (n, w = E.weight(g, n)) => (g.fund ? (Math.abs(w) < 0.005 ? "No bet" : `${Math.round(Math.abs(w) * 100)}% ${w > 0 ? "for" : "against"}`) : w * E.investable(g) < 1 ? "$0" : `${tiny(w * E.investable(g))} <em>${Math.round(w * 100)}%</em>`);
const fill = (w, max) => { const t = g.fund ? 50 + w / max * 50 : Math.min(100, w * 100); return g.fund ? `--a:${Math.min(50, t)}%;--b:${Math.max(50, t)}%;--t:${t}%` : `--a:0%;--b:${t}%;--t:${t}%`; };
const PRE = (n) => (g.fund ? (E.isWide(n) ? [-1, -0.5, 0, 0.5, 1] : [-0.4, -0.2, 0, 0.2, 0.4]) : [0, 0.1, 0.25, 0.5, 0.75, 1]), preName = (w) => (g.fund ? (w === 0 ? "None" : `${Math.round(Math.abs(w) * 100)}%`) : w === 0 ? "None" : w === 1 ? "All cash" : w * 100 + "%");
function control(n) {   // minus, a bar that shows what you have, plus. The set amounts go under it
  const w = E.weight(g, n), max = g.fund ? E.limit(n) : 1, top = g.fund ? E.most(g, n, 1) : 1, low = g.fund ? E.most(g, n, -1) : 0, more = g.fund ? w < 0 || top > w + 0.004 : g.cash >= 1, less = g.fund ? w > 0 || low > -w + 0.004 : (g.hold[n] || 0) > 0;
  const step = (by, on, label, sign) => `<button data-step="${by}" data-n="${n}" ${on ? "" : "disabled"} aria-label="${label} ${n}">${sign}</button>`;
  const set = PRE(n).map((x) => { const v = x, on = x === 1 ? g.cash < 1 && w > 0.5 : Math.abs(w - v) < 0.006, no = g.fund ? (v > Math.max(w, 0) + 0.006 ? top < v - 0.006 : v < Math.min(w, 0) - 0.006 && low < -v - 0.006) : v > w + 0.006 && g.cash < 1, side = g.fund && x ? (x < 0 ? "vs" : "for") : "", look = side || (x ? "" : "zero"); return `<button class="${look}" data-set="${v}" data-n="${n}" aria-pressed="${on}" ${side ? `aria-label="${preName(x, n)} ${x < 0 ? "against" : "for"} ${n}"` : ""} ${no ? `disabled${g.fund ? ' title="The bank won\'t lend you that much"' : ""}` : ""}>${g.fund && x ? (x < 0 ? minus : "+") : ""}${preName(x, n)}</button>`; }).join("");
  return `<div class="ctl">${step(-0.05, less, g.fund ? "Bet less on, or against," : "Sell some", minus)}<div class="pill ${Math.abs(w) < 0.004 ? "none" : w < 0 ? "vs" : ""} ${slide?.n === n ? "drag" : ""}" data-pill="${n}" role="slider" tabindex="0" aria-label="How much in ${n}" aria-valuemin="${g.fund ? -max * 100 : 0}" aria-valuemax="${max * 100}" aria-valuenow="${Math.round(w * 100)}" style="${fill(slide?.n === n ? slide.at : w, max)}"><span>${amount(n)}</span></div>${step(0.05, more, g.fund ? "Bet more on" : "Buy some", "+")}</div><div class="pre" role="group" aria-label="Set ${n}">${set}</div>`;
}
// A row says what it is, how it did, and how much you have. Everything else is one tap away.
const cell = (n, mv, does, tone2 = "") => `<div class="co ${side === "co:" + n ? "sel" : ""}" data-key="${n}"><div class="hd"><button class="nm" data-side="co:${n}" aria-expanded="${side === "co:" + n}">${n}</button><span class="mv">${mv}</span></div><span class="clue ${tone2}">${does}</span>${control(n)}</div>`;
function coCell(c) { const s = standouts(c)[0], say = s && s.s >= 9 ? s : null; return cell(c.name, c.last === undefined || c.fresh ? '<span class="soft">New</span>' : col(c.last), `<span class="nw">P/E ${E.pe(c).toFixed(0)},</span> <span class="nw">revenue ${pct(E.salesGrowth(g, c) / 100)}</span>${say ? `<b class="${say.tone || ""}">${g.calls[c.name]?.deep ? `Checked, ${say.tone === "up" ? "should beat" : "should lag"}` : say.short.replace(" the market", " market")}</b>` : ""}`); }
function indCell(k) { const s = g.sectors[k], n = g.fund ? g.companies.filter((c) => c.ind === k).reduce((x, c) => x + E.weight(g, c.name), 0) : 0; return `<div class="co indc" data-key="about-${k}"><p>${cycleLine(k)}.</p><p class="soft">${feels(k)}</p>${Math.abs(n) > 0.004 ? `<p><b>Your fund has ${Math.round(Math.abs(n) * 100)}% ${n > 0 ? "for" : "against"} it</b></p>` : ""}</div>`; }
const pair = (cells) => `<div class="pair">${cells.map(([n, html], i) => html + (side === "co:" + n ? company(n, i % 2 === 1) : "")).join("")}</div>`;
const are = (d) => (/s$/.test(d) ? "are" : "is"), supply = { Short: "few", "Too much coming": "too many", Balanced: "some" };
const cycleLine = (k) => { const s = g.sectors[k], I = ind(k); return `${cap(I.demand)} ${are(I.demand)} ${s.demand.toLowerCase()}, with ${supply[s.supply]} ${I.supply}`; };

// ---------- the game: invest tab ----------
const WHAT = {   // what each choice does, in one breath. What it pays is worked out separately.
  fair: () => "Your customers stay.", low: () => "Customers come and stay, so you earn more later.", high: () => "More money now, but customers leave.",
  safe: () => "A small bonus, almost guaranteed.", big: () => "The fee grows every round, but the deal can fall apart.", listen: () => "No bonus, but you hear which companies may get bought.",
  loans: () => "Borrowing costs your fund less.", economy: () => "Know if the market is headed up or down, 9 times in 10.", rates: () => "Know where interest rates are headed, 9 times in 10.", inflation: () => "Know where inflation is headed, 9 times in 10.",
  sell: () => "Commission on top of your pay.", meet: () => "Less pay now, but a bigger fund later.", raise: () => "About 5% more money comes into your fund.", calm: () => "Half as many investors leave after a bad stretch.",
  show: () => "Commission on top of your pay.", scout: () => "Buildings cost you 7% less.", rent: () => "12% more rent, and fewer repairs.",
  hospital: () => "Just your pay.", extra: () => "The most pay.", trials: () => "Less pay, but you get picks on biotech and health, and read one trial early.", clinic: () => "Some steady pay.",
  classes: () => "A bit more pay.", mentor: () => `Every 4 students become a free researcher later. You have ${g.students}.` };
const nice = (x) => $(Math.round(x / 500) * 500);
function pays(f) {   // about what a choice would pay this turn
  const up = g.costs / (E.JOBS[g.job].costs || E.RULES.costs), p = g.pay;
  if (g.job === "owner") { const p = g.shop ? E.shopPay({ ...g, focus: f }) : 0; return p > 1e6 ? `About ${short(p)}` : p ? `About ${nice(p)}` : ""; }
  if (f === "big") return g.deal ? `Fee is ${short(E.dealFee(g))} now` : "";
  if (g.fund) return f === "clinic" ? `About ${nice(p * E.JOBS.doctor.parttime)}` : f === "trials" ? "No pay" : "";
  return `About ${nice(({ safe: p + 4500 * up, sell: p + 5500 * up, meet: p - 1500 * up, show: p + 5000 * up, extra: p * 1.25, trials: p * 0.9, classes: p + 2800 * up })[f] || p)}`;
}
const SHORT = { fair: "Charge normal prices", low: "Charge less", high: "Charge more", safe: "Do small deals", big: "Work on a huge deal", listen: "Hunt for rumors", loans: "Get cheaper loans", economy: "Study the economy", rates: "Study interest rates", inflation: "Study inflation", sell: "Close deals", meet: "Meet clients", raise: "Find investors", calm: "Calm investors", show: "Show homes", scout: "Hunt for bargains", rent: "Look after tenants", hospital: "Work normal hours", extra: "Take extra shifts", trials: "Read drug trials", clinic: "See patients", classes: "Teach extra classes", mentor: "Mentor students" };
const co = (n) => `<button class="link" data-side="co:${n}">${n}</button>`;
function known() {   // the one line your role tells you this turn
  const f = E.forecast(g), r = E.rumors(g);
  if (f) return `<b>Your forecast:</b> ${{ bad: "a bad stretch for the market", good: "a good stretch for the market", normal: "a normal stretch for the market" }[f.economy.say]}. Rates will ${f.rates.say}, and inflation will ${f.inflation.say}.`;
  if (r?.length) return `<b>Rumor:</b> ${r.map(co).join(" and ")} may be bought soon.`;
  if (g.job === "doctor" && !g.fund && g.turn < E.JOBS.doctor.training) return `You're in training for ${E.JOBS.doctor.training - g.turn} more ${E.JOBS.doctor.training - g.turn === 1 ? "turn" : "turns"}. Then your pay jumps 75%.`;
  return "";
}
function shortcuts() {
  const own = holdings().length, it = (act, t, on = true) => (on ? `<button data-act="${act}">${t}</button>` : "");
  return `<div class="short"><button class="btn" data-act="menu" aria-expanded="${menu}" aria-label="Shortcuts"><span class="w">Shortcuts</span><span class="d" aria-hidden="true">\u2022\u2022\u2022</span></button>${menu ? `<div class="menu">${it("market", g.fund ? "Bet on the whole market" : "Put it all in the whole market")}${it("even", "Make them equal", own > 1)}${it("clear", g.fund ? "Clear all bets" : "Sell everything", own > 0)}</div>` : ""}</div>`;
}
function todo() {
  const list = E.choices(g), up = g.companies.filter((c) => g.calls[c.name]?.up), spare = !g.fund && !g.auto && holdings().length && g.cash > Math.max(200, E.investable(g) * 0.01), info = known(), rows = [], add = (t, sub, b) => rows.push(`<li><div><b>${t}</b><span>${sub}</span></div>${b}</li>`);
  if (list.length) { const p = pays(g.focus); add(`${g.fund ? "You" : "Your job"}: ${lower(SHORT[g.focus])}`, p || WHAT[g.focus](), `<button class="btn" data-tab="work">Change</button>`); }
  if (info) rows.push(`<li><div><span class="ink">${info}</span></div></li>`);
  const auto = `<button class="btn switch" role="switch" data-act="auto" aria-checked="${!!g.auto}"><i aria-hidden="true"></i>Auto-follow</button>`;
  const tip = jobTip(), left = E.digsLeft(g); if (tip) add(...tip);
  if (up.length) add(g.auto ? `Following ${up.length} ${up.length === 1 ? "pick" : "picks"} for you` : `${up.length} ${up.length === 1 ? "pick" : "picks"} this turn`, up.map((c, i) => `<span class="nw">${co(c.name)}${i < up.length - 1 ? "," : ""}</span>`).join(" "), g.auto ? auto : `<div class="btns"><button class="btn main" data-act="calls">Follow the picks</button>${auto}</div>`);
  else if (g.auto) add("No picks this turn", E.coverage(g) || Object.keys(g.calls).length ? "Your research likes nothing right now" : "Hire a researcher to get picks", auto);
  if (left > 0) rows.push(`<li><div><b>Dig into ${left} ${left === 1 ? "company" : "companies"}</b><span>Open a stock and press Dig deeper. Those picks are right more often.</span></div></li>`);
  if (spare) add(`${short(g.cash)} to invest`, "Split it across what you own", `<button class="btn" data-act="cash">Invest it</button>`);
  return rows.length ? `<ul class="todo">${rows.join("")}</ul>` : "";
}
function invest() {
  const last = E.period(g, g.turn - 1);
  return `${todo()}
  <div class="grp"><span>Safer choices</span>${pair([[E.INDEX, cell(E.INDEX, col(last.market), "Every company at once")], [E.BONDS, cell(E.BONDS, col(E.bondReturn(last)), `Pays ${E.rateNow(g).toFixed(1)}% a year`)]])}</div>
  ${Object.keys(g.sectors).map((k) => `<div class="grp"><button data-side="ind:${k}" aria-expanded="${side === "ind:" + k}">${ind(k).name}<span aria-hidden="true">\u203a</span></button>${side === "ind:" + k ? industry(k) : ""}${pair(g.companies.filter((c) => c.ind === k).map((c) => [c.name, coCell(c)]).concat([["", indCell(k)]]))}</div>`).join("")}`;
}

// ---------- the game: property tab ----------
const cond = { Solid: "Rarely needs repairs", Dated: "Needs some repairs", Rough: "Needs a lot of repairs" }, RENT = { low: "Low rent keeps it full.", fair: "Sits empty about 1 time in 11.", high: "Sits empty about 1 time in 3." };
function forSale(l) {
  const p = E.PLACES[l.place], block = E.homeBlock(g, l), cost = E.homeCost(l), inc = l.value * p.rent / 2 * (1 - E.RULES.upkeep) - l.ask * (1 - E.downPay(l)) * E.mortgageRate(g) / 200, gap = Math.round((l.ask / l.value - 1) * 100);
  return `<div class="tile" data-key="s${l.id}"><div class="r"><h3>${p.name}</h3><b>${tiny(l.ask)}</b></div><p>${p.where}. ${cond[l.shape]}. ${gap ? `Priced ${Math.abs(gap)}% ${gap < 0 ? "below" : "above"} its value.` : "Priced fairly."}</p><p>Earns <b class="${tone(inc)}">${plus(inc, tiny)}</b> every six months.</p>${block && block !== "short" ? `<p class="down">${block}</p>` : ""}<div class="btns"><button class="btn main" data-home="${l.id}" ${block ? "disabled" : ""}>${block === "short" ? "Needs" : "Buy with"} ${tiny(cost)} cash</button></div></div>`;
}
function owned(h) {
  const p = E.PLACES[h.place], inc = E.homeIncome(h, g.job === "agent" && g.focus === "rent" ? 1.12 : 1), lv = h.level || "fair", out = E.cashOut(g, h), b = [];
  if (h.shape !== "Solid") b.push(`<button class="btn" data-do="fixHome" data-id="${h.id}" ${g.cash < E.fixCost(h) ? "disabled" : ""}>Fix it up, ${tiny(E.fixCost(h))}</button>`);
  if (!h.selling && out >= h.value * 0.04) b.push(`<button class="btn" data-do="borrow" data-id="${h.id}">Borrow ${tiny(out)} on it</button>`);
  if (E.canCut(g, h)) b.push(`<button class="btn" data-do="cutRate" data-id="${h.id}" ${g.cash < E.cutCost(h) ? "disabled" : ""}>Cut loan rate to ${E.mortgageRate(g).toFixed(1)}%, ${tiny(E.cutCost(h))}</button>`);
  b.push(`<button class="btn" data-do="listHome" data-id="${h.id}" aria-pressed="${h.selling}">${h.selling ? "Selling. Keep it instead" : "Sell"}</button>`);
  return `<div class="tile on" data-key="h${h.id}"><div class="r"><h3>${p.name}</h3><b>${tiny(h.value)}</b></div><p>${tiny(h.value - h.loan)} is yours. ${cond[h.shape]}.</p><p>Earns <b class="${tone(inc)}">${plus(inc, tiny)}</b> every six months.</p><div class="seg" role="group" aria-label="Rent">${Object.entries(E.RENTS).map(([k, x]) => `<button data-rent="${k}" data-id="${h.id}" aria-pressed="${lv === k}">${x.name} rent</button>`).join("")}</div><p>${RENT[lv]}</p><div class="btns">${b.join("")}</div></div>`;
}
function property() {
  const inc = g.homes.reduce((a, h) => a + E.homeIncome(h, g.job === "agent" && g.focus === "rent" ? 1.12 : 1), 0), part = Math.max(0, inc / g.costs), next = E.PLACES.find((p) => p.big && E.netWorth(g) < p.needs), eq = E.homeValue(g) - E.debt(g);
  return `<div class="free"><div class="r"><h2>${part >= 1 ? "Your rent covers your whole life" : g.homes.length ? `Your rent covers ${Math.round(part * 100)}% of your living costs` : "Make rent cover your living costs"}</h2>${g.homes.length ? `<span>${short(eq)} is yours</span>` : ""}</div><div class="meter"><i style="width:${Math.min(100, part * 100)}%"></i></div><p class="soft">Rent keeps coming when stocks crash, and you can borrow against a building to invest more.${next ? ` ${next.name}s open up at ${short(next.needs)}.` : ""}</p></div>
  ${g.homes.length ? `<div class="tiles">${g.homes.map(owned).join("")}</div>` : ""}<h2 class="sale">For sale</h2><div class="tiles">${g.listings.map(forSale).join("")}</div>${sites()}`;
}

// ---------- the game: job or firm tab ----------
// One button for anything your job can do. args go straight to the rule with that name.
const jb = (label, fn, args = [], off = false, main = false) => `<button class="btn ${main ? "main" : ""}" data-job="${fn}" data-args='${JSON.stringify(args).replace(/'/g, "&#39;")}' ${off ? "disabled" : ""}>${label}</button>`;
const tile = (h, body, btns = "", right = "", on = false) => `<div class="tile ${on ? "on" : ""}" data-key="${h}"><div class="r"><h3>${h}</h3>${right ? `<b>${right}</b>` : ""}</div>${body}${btns ? `<div class="btns">${btns}</div>` : ""}</div>`;
const pays2 = (label, cost, fn, args = []) => (g.fund && g.cash < cost && g.fund.mine >= cost - g.cash ? `<button class="btn" data-move="${-Math.ceil(cost - g.cash + 1)}">Take ${short(cost - g.cash)} out of your fund first</button>` : jb(`${g.cash < cost ? "Needs" : label} ${short(cost)}`, fn, args, g.cash < cost, true));
const three = (label, fn, key, now, opts) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, n]) => `<button data-job="${fn}" data-args='${JSON.stringify(key === null ? [v] : [key, v])}' aria-pressed="${now === v}">${n}</button>`).join("")}</div>`;
const FEATURE = {
  owner: () => {
    const s = g.shop; if (!s) return ""; const P = E.shopParts(g), S = E.SHOP, own = E.shopOwn(g), left = Object.keys(S.ups).filter((k) => !(s.ups || []).includes(k)), t = [], stage = s.listed ? 3 : s.stores !== undefined ? 2 : s.cities ? 1 : 0, cities = s.cities || 0;
    t.push(tile("Your profit every six months", `<p><b class="big1 ${tone(E.shopPay(g))}">${short(E.shopPay(g))}</b></p><p>${[`${s.n} ${s.n === 1 ? "shop" : "shops"} ${short(P.shops)}`, cities ? `${cities} more ${cities === 1 ? "city" : "cities"} ${short(P.cities)}` : "", s.stores !== undefined ? `${s.stores} franchises ${short(P.fees)}` : ""].filter(Boolean).join(", ")}.${own < 1 ? ` You own ${Math.round(own * 100)}%.` : ""} Customers are at ${Math.round(s.customers * 100)}% of normal.</p>`, "", "", true));
    if (s.n < S.max) t.push(tile("Open another shop", `<p>A manager runs it, and it adds about ${$(S.each * S.fade ** (s.n - 1) * g.costs / E.RULES.costs * s.customers)} every six months.</p>`, pays2("Open for", E.shopCost(g), "openShop")));
    if (left.length) { const k = left[0], u = S.ups[k]; t.push(tile(u.name, `<p>${u.does}${left.length > 1 ? ` Next after this: ${lower(S.ups[left[1]].name)}.` : ""}</p>`, pays2("Buy for", E.upCost(g, k), "buyUp", [k]))); }
    if (!E.canCity(g)) t.push(tile("Open in other cities", `<p>You need ${S.city.needs} shops first. You have ${s.n}.</p>`));
    else if (cities < S.city.max) t.push(tile("Open in a new city", `<p>A group of shops with its own manager. It adds about ${short(E.cityEach(g) * g.costs / E.RULES.costs * s.customers)} every six months.</p>`, pays2("Open for", E.cityCost(g), "openCity")));
    if (E.canCity(g) && s.stores === undefined) t.push(E.canFranchise(g) ? tile("Sell franchises", "<p>Other people open stores with your name and pay you a fee for each one. They grow by themselves.</p>", pays2("Start for", E.franchiseCost(g), "franchise")) : tile("Sell franchises", `<p>You need ${S.franchise.needs} other cities first. You have ${cities}.</p>`));
    if (s.stores !== undefined && s.stores < S.franchise.max) t.push(tile("How fast to grow", `<p>${s.pace === "fast" ? "New stores open quickly, but the quality slips and customers leave." : "New stores open slowly, and customers stay happy."}</p>${three("How fast to grow", "setPace", null, s.pace, [["steady", "Steady"], ["fast", "Fast"]])}`, "", `${s.stores} stores`));
    if (s.stores !== undefined && !s.listed) t.push(E.canList(g) ? tile("Go public", `<p>Sell part of the business on the stock market and keep running it. Today the market would value all of it at ${short(E.shopPrice(g, true))}. Low interest rates make it worth more.</p>`, jb("Sell 20%", "listShop", [0.2], false, true) + jb("Sell 40%", "listShop", [0.4])) : tile("Go public", `<p>You need ${short(S.list.needs * g.costs / E.RULES.costs)} of profit every six months. You make ${short(E.shopProfit(g, 0.25))}.</p>`));
    if (s.listed) t.push(tile("Your public company", `<p>You own ${Math.round(own * 100)}%, worth ${short(E.shopWorth(g))}. The price moves with your profits and with interest rates.</p>`, own >= 0.15 ? jb(`Sell 10% for ${short(E.shopPrice(g) * 0.098)}`, "sellShare") : "", short(E.shopPrice(g))));
    else if (g.fund) t.push(tile("Sell the business", `<p>Someone would pay you ${short(E.shopWorth(g))} for all of it today.</p>`, jb("Sell it all", "sellShops")));
    return `<h2>Your business</h2><ol class="steps">${["Shops", "Other cities", "Franchises", "Public company"].map((n, i) => `<li ${i === stage ? 'aria-current="step"' : i < stage ? 'class="did"' : ""}>${n}</li>`).join("")}</ol><div class="tiles">${t.join("")}</div>`;
  },
  doctor: () => {
    if (g.focus !== "trials") return E.choices(g).length ? `<h2>Drug trials</h2><p class="lead2">Choose Read drug trials to look at one before its results come out.</p>` : "";
    const T = g.trials || [], says = E.verdict(g), sw = 2 * E.TUNE.trial.swing;
    return `<h2>Drug trials due in the next six months</h2><p class="lead2">${T.length ? `You can read one of them early. You're right about ${Math.round(E.TUNE.trial.right * 10)} times in 10.` : "None are due this time."}</p><div class="tiles">${T.map((t) => { const mine = g.study === t.n; return tile(t.n, `<p>Testing ${t.drug}. It works about ${Math.round(t.odds * 100)}% of the time.</p><p>The stock moves about <b class="up">+${Math.round(sw * (1 - t.odds) * 100)}%</b> if it works and <b class="down">${minus}${Math.round(sw * t.odds * 100)}%</b> if it fails.</p>${mine ? `<p><b class="${says ? "up" : "down"}">${says ? "The data looks good" : "The data looks bad"}</b></p>` : ""}`, (mine ? "" : jb("Read this one", "study", [t.n], !!g.study, true)) + `<button class="btn" data-side="co:${t.n}">See the stock</button>`, "", mine); }).join("")}</div>`;
  },
  analyst: () => {
    const r = g.report, rep = g.rep || 0, T = E.TUNE.report;
    return `<h2>Your reports</h2><p class="lead2">Put your name on one stock for a year. ${g.fund ? "If you're right, new investors come to you." : "If you're right, you get a bonus and people remember you when you open your fund."} If you're wrong, your reputation drops.</p><div class="tiles">${tile("Your reputation", `<p>${rep > 0 ? `People trust you. Investors bring about ${rep * 8}% more money.` : rep < 0 ? `People doubt you. Investors bring about ${-rep * 8}% less money.` : "Nobody knows you yet."}</p>`, "", rep > 0 ? `+${rep}` : rep < 0 ? minus + -rep : "0", rep > 0)}
    ${r ? tile(`${r.n} will ${r.up ? "beat" : "lag"} the market`, `<p>So far it's <b class="${tone((r.ahead - 1) * (r.up ? 1 : -1))}">${Math.abs((r.ahead - 1) * 100).toFixed(0)}% ${r.ahead >= 1 ? "ahead of" : "behind"} the market</b>. Settled in ${r.left * 6} months.</p>`, `<button class="btn" data-side="co:${r.n}">See the stock</button>`, "", true) : tile("Publish a report", `<p>Pick a stock, then say if it will beat the market or lag it over the next year.</p><label class="sr" for="rep">Stock</label><select id="rep">${g.companies.map((c) => `<option ${c.name === repOn ? "selected" : ""}>${c.name}</option>`).join("")}</select>`, `<button class="btn main" data-act="repup">It will beat the market</button><button class="btn" data-act="repdown">It will lag</button>`)}</div>`;
  },
  bank: () => {
    const d = g.deal; if (!d) return ""; if (g.focus !== "big") return `<h2>A huge deal is waiting</h2><p class="lead2">${d.n}. Choose Work on a huge deal to take it on.${d.round ? " If you don't keep working on yours, another bank takes it." : ""}</p>`;
    const fee = E.dealFee(g), lives = E.dealLives(g);
    return `<h2>Your deal</h2><p class="lead2">${d.n}.</p><div class="tiles">${tile(`Round ${d.round + 1} of ${E.TUNE.deal.rounds}`, `<p>Pushing for more makes the fee ${E.TUNE.deal.grow} times bigger, but the deal falls apart about ${Math.round((1 - lives) * 10)} times in 10. Closing is safer. Deals fail more often in a bad economy.</p>${d.round + 1 < E.TUNE.deal.rounds ? three("What to do", "setDeal", null, d.plan, [["push", `Push for ${short(fee * E.TUNE.deal.grow)}`], ["close", `Close for ${short(fee)}`]]) : "<p><b>This is the last round. The deal closes this turn, or it doesn't.</b></p>"}`, "", short(fee), true)}</div>`;
  },
  economist: () => {
    const I = E.ideas(g), list = (keys) => keys.map((k) => lower(ind(k).name)).join(" and "), btn = (keys) => keys.map((k) => lower(ind(k).name)).join(", "), jump = E.slowdown(g), J = E.TUNE.jump, tens = (x) => Math.round(x * 10);
    const talk = (x) => {   // what you expect, why it matters, and what to press
      const up = x.inds.up || [], down = x.inds.down || [];
      if (x.k === "rates") return x.say === "fall" ? ["Interest rates will fall", "New bonds will pay less, so the ones you already own are worth more.", "Buy bonds"]
        : x.say === "rise" ? ["Interest rates will rise", `Bonds lose value when rates rise.${up.length ? ` ${cap(list(up))} can charge more for money, so they gain.` : g.fund ? "" : " Stay out of bonds this time."}`, g.fund ? `Bet against bonds${up.length ? `, buy ${btn(up)}` : ""}` : `Buy ${btn(up)}`] : ["Interest rates will hold steady", "There's nothing to trade here this time."];
      if (x.k === "inflation") { const t = `Inflation will ${x.say}`; return !x.high ? [t, "It'll be close to normal, so there's nothing to trade."] : !up.length && !down.length ? [t, "None of this game's companies depend on it right now."] : x.high > 0 ? [t, `It'll ${x.say === "rise" ? "be" : "still be"} high, which lifts what ${list(up)} companies sell.`, `Buy ${btn(up)}`] : [t, `It'll ${x.say === "fall" ? "be" : "still be"} low, and ${list(down)} companies lag when prices aren't rising.${g.fund ? "" : " Stay out of them this time."}`, `Bet against ${btn(down)}`]; }
      return x.say === "bad" ? ["A bad stretch is coming", "Most stocks fall together, and bonds usually hold up better.", g.fund ? "Bet against the market" : "Move into bonds"] : x.say === "good" ? ["A good stretch is coming", "Most stocks rise together, so own all of them.", "Buy the whole market"] : ["A normal stretch is coming", "There's nothing to trade here this time."];
    };
    const warn = jump ? tile(jump.near ? "Watch for a slowdown" : "A slowdown may come later", `<p>Rates jumped ${jump.by.toFixed(1)} points ${jump.ago === 1 ? "in the last six months" : `when you were ${ageText(jump.turn)}`.replace(/when you were (1\d|2[01])\b.*/, "before you started")}. Loans cost more, so people and companies spend less, but it takes about two years to show.</p><p>${jump.near ? `That's about now. A recession comes in the next year about ${tens(J.odds)} times in 10, against ${tens(J.usual)} normally. Bonds, food and utilities hold up best.` : `That would be around age ${Math.floor(E.age(g, jump.turn + 4))}.`}</p>`, "", "", jump.near) : "";
    return `<h2>Trade your forecast</h2><p class="lead2">Each forecast points to something you can buy${g.fund ? " or bet against" : ""}. One press makes the trade, and you can change it under Invest.</p><div class="tiles">${I.map((x) => { const [h, why, press] = talk(x), can = x.legs.length && press; return tile(h, `<p>${why}</p><p class="soft">${x.sure ? "You studied this, so you're right about 9 times in 10." : "A rough guess. You're right about 6 times in 10."}</p>`, can ? jb(x.done ? "Take it off" : press, "playIdea", [x.k], false, !x.done && x.sure) : "", can ? `${Math.round((g.fund ? E.TUNE.plays[x.k] : E.TUNE.plays.job) * 100)}%` : "", x.done); }).join("")}${warn}</div>`;
  },
  sales: () => {
    const on = g.focus === (g.fund ? "raise" : "meet"), L = g.leads || [], C = g.clients || [];
    return `<h2>${g.fund ? "People who could join your fund" : "People you're getting to know"}</h2><p class="lead2">${on ? `Meet someone ${E.TUNE.client.meets} times and they ${g.fund ? "put money in your fund" : "promise you money for the day you open your fund"}.` : `Choose ${SHORT[g.fund ? "raise" : "meet"]} to spend your time on them.`} Each one has a rule. Break it and they leave.</p><div class="tiles">${L.map((l) => tile(l.n, `<p>${E.WISHES[l.wish]}.</p><p>Met ${l.met} of ${E.TUNE.client.meets} times.</p>${on && g.lead === l.n ? "<p><b class=\"up\">You're meeting them next</b></p>" : ""}`, on && g.lead !== l.n ? jb("Meet them next", "setLead", [l.n]) : "", short(E.leadSize(g, l)), g.lead === l.n && on)).join("")}</div>${C.length ? `<h2>${g.fund ? "Your clients" : "Promised to you"}</h2><ul class="own1">${C.map((c) => `<li><b>${c.n}</b><span>${E.WISHES[c.wish]}</span><b>${short(c.size)}</b></li>`).join("")}</ul>` : ""}`;
  },
  teacher: () => {
    const P = g.pitches || [], M = g.startups || [];
    return `<h2>Your old students</h2><p class="lead2">${g.students ? `You've mentored ${g.students}. ` : "Mentor students and some will start companies. "}Most startups fail. A few pay back many times over, so back several small ones.</p><div class="tiles">${P.map((p) => tile(p.n, `<p>Starting ${p.idea}.${p.star ? " <b class=\"up\">One of the best students you ever had.</b>" : ""}</p>`, pays2("Put in", p.ask, "backStartup", [p.id]), "", p.star)).join("") || tile("Nobody is asking right now", "<p>The more students you mentor, the more often one comes to you.</p>")}</div>${M.length ? `<h2>Companies you backed</h2><ul class="own1">${M.map((s) => `<li><b>${s.n}</b><span>${cap(s.idea)}, ${s.age < 2 ? "just started" : `${(s.age / 2).toFixed(s.age % 2 ? 1 : 0)} years in`}</span><b>${short(s.paid)}</b></li>`).join("")}</ul>` : ""}`;
  },
};
let repOn = null;   // the stock picked for the next report
const feature = () => { const f = FEATURE[g.job], h = f ? f() : ""; return h ? `<div class="feat">${h}</div>` : ""; };
function sites() {   // real estate agents can put up their own buildings
  if (g.job !== "agent") return ""; const S = g.sites || [], T = E.TUNE.site, full = S.length >= T.most, w = E.netWorth(g), list = E.SITES.map((s, i) => [s, i]), open = list.filter(([, i]) => w >= E.siteNeeds(g, i)).slice(-2), next = list.find(([, i]) => w < E.siteNeeds(g, i));
  return `<h2 class="sale">Build your own</h2><p class="lead2">Put down ${T.down * 100}% and the bank lends the rest. It takes ${T.turns * 6} months, and it's usually worth about ${Math.round((T.gain - 1) * 100)}% more than it cost. It can run over budget, and home prices can fall while you build.</p><div class="tiles">${S.map((s) => tile(E.SITES[s.i].name, `<p>Ready in ${s.left * 6} months. Should be worth ${short(s.value)}.</p><div class="meter"><i style="width:${(T.turns - s.left) / T.turns * 100}%"></i></div>`, "", short(s.cost), true)).join("")}${full ? "" : open.map(([s, i]) => tile(s.name, `<p>Costs ${short(E.siteCost(g, i))} to build.</p>`, pays2("Put down", E.siteCost(g, i) * T.down, "startSite", [i]))).join("")}${!full && next ? tile(next[0].name, `<p>Opens up when you're worth ${short(E.siteNeeds(g, next[1]))}.</p>`) : ""}</div>`;
}
// The one thing your job is waiting on, shown on the main page
function jobTip() {
  const go = (t, sub, label = "Look", tab = "work") => [t, sub, `<button class="btn" data-tab="${tab}">${label}</button>`], s = g.shop;
  if (g.job === "doctor" && E.canStudy(g)) return go("Read a drug trial", `${g.trials.length} ${g.trials.length === 1 ? "is" : "are"} due in the next six months`, "Choose");
  if (g.job === "analyst" && !g.report) return go("Publish a report", "Put your name on one stock for a year", "Choose");
  if (g.job === "bank" && g.focus === "big" && g.deal) return go(`Your deal is worth ${short(E.dealFee(g))}`, g.deal.plan === "push" ? "You're pushing for more" : "You're closing it now", "Change");
  if (g.job === "economist" && !(g.plays || []).length && E.ideas(g).some((x) => x.legs.length)) return go("Trade your forecast", E.slowdown(g)?.near ? "And watch for a slowdown after the jump in rates" : "See what it should lift and hurt");
  if (g.job === "sales" && g.lead && g.focus === (g.fund ? "raise" : "meet")) return go(`Meeting ${g.lead}`, "They could bring money to your fund", "Change");
  if (g.job === "teacher" && g.pitches?.length) return go(g.pitches.length > 1 ? "Two old students need money" : `${g.pitches[0].n} needs money`, `For ${g.pitches[0].idea}${g.pitches.length > 1 ? `, and ${g.pitches[1].idea}` : ""}`);
  if (g.job === "owner" && s) { const c = [[E.canList(g), "You can take your business public"], [E.canFranchise(g) && s.stores === undefined && g.cash >= E.franchiseCost(g), "You can start selling franchises"], [E.canCity(g) && (s.cities || 0) < E.SHOP.city.max && g.cash >= E.cityCost(g), "You can open in a new city"], [s.n < E.SHOP.max && g.cash >= E.shopCost(g), "You can open another shop"]].find((x) => x[0]); if (c) return go(c[1], "Grow the business"); }
  if (g.job === "agent" && (g.sites || []).length < E.TUNE.site.most && E.SITES.some((_, i) => E.netWorth(g) >= E.siteNeeds(g, i) && g.cash >= E.siteCost(g, i) * E.TUNE.site.down)) return go("You can put up a building", "Build it, then rent it out or sell it", "Look", "property");
  return null;
}
function work() {
  const J = E.JOBS[g.job], list = E.choices(g), k = E.coverage(g), f = g.fund, c = Math.max(0, g.cash), out = [];
  if (list.length) out.push(`<h2>Pick one for the next six months</h2><p class="lead2">You keep doing it until you change it.</p><div class="pickone" role="radiogroup" aria-label="What to do for the next six months">${list.map(([x]) => { const on = g.focus === x, p = pays(x); return `<button role="radio" data-focus="${x}" aria-checked="${on}"><i aria-hidden="true"></i><span><b>${SHORT[x]}</b>${p ? `<strong>${p}</strong>` : ""}<small>${WHAT[x]()}</small></span><em>${on ? "Doing this" : "Pick this"}</em></button>`; }).join("")}</div>`);
  if (g.job === "teacher" && f) out.push(`<p class="lead2">Your pension pays ${$(f.outside > 0 ? g.pay * J.pension : g.pay)} every six months.${g.students >= 4 ? ` Your old students cover ${Math.min(3, Math.floor(g.students / 4))} of your research industries for free.` : ""}</p>`);
  out.push(feature());
  if (k) out.push(`<h2>Pick ${k} ${k === 1 ? "industry" : "industries"} to research</h2><p class="lead2">You find out which of their stocks should beat the market. Picking another swaps out your oldest one. ${g.callLog[1] ? `Right ${g.callLog[0]} of ${g.callLog[1]} times so far.` : ""}</p><div class="chips" style="margin-bottom:30px">${Object.keys(g.sectors).map((s) => `<button data-cover="${s}" aria-pressed="${g.covered.includes(s)}">${ind(s).name}</button>`).join("")}</div>`);
  if (f) out.push(`<h2>Your team</h2><p class="lead2">Fees pay for them. Your fund paid you ${short(f.lastPay)} last time, after ${short(E.payroll(g))} for staff.</p><div class="tiles">${Object.entries(E.TEAM).map(([t, T]) => { const n = f.team[t], next = n < 3 ? E.teamCost(g, t, n + 1) - E.teamCost(g, t, n) : 0; return `<div class="tile ${n ? "on" : ""}"><div class="r"><h3>${T.name}</h3><span class="mini"><button data-hire="${t}" data-by="-1" ${n ? "" : "disabled"} aria-label="Let one go: ${T.name}">${minus}</button><b>${n}</b><button data-hire="${t}" data-by="1" ${n < 3 ? "" : "disabled"} aria-label="Hire one: ${T.name}">+</button></span></div><p>${T.does}${next ? ` The next one costs ${short(next)} every six months.` : ""}</p></div>`; }).join("")}</div>
  <h2>Your own money</h2><p class="lead2">Living costs are ${$(g.costs)} every six months. Your own money in the fund pays no fees.</p><div class="tiles"><div class="tile"><p>In cash</p><div class="r"><b class="${g.cash < g.costs ? "down" : ""}" style="font-size:24px">${short(g.cash)}</b></div><div class="btns"><button class="btn main" data-move="${c - Math.min(c, 3 * g.costs)}" ${c - 3 * g.costs < 1 ? "disabled" : ""}>Put spare cash in the fund</button></div></div><div class="tile"><p>In the fund</p><div class="r"><b style="font-size:24px">${short(f.mine)}</b></div><div class="btns"><button class="btn" data-move="${-f.mine / 2}" ${f.mine < 2 ? "disabled" : ""}>Take out half</button></div></div></div>`);
  else out.push(`<p class="lead2">Living costs are ${$(g.costs)} every six months.${list.length ? "" : ` Your pay is ${$(g.pay)}.`}</p>`);
  out.push(`<div class="btns" style="margin-top:36px">${asking ? `<button class="btn main" data-act="${asking}">${asking === "retire" ? "Yes, retire now" : "Yes, end this game"}</button><button class="btn" data-act="keep">Keep playing</button>` : `<button class="btn" data-act="askretire">Retire now</button><button class="btn" data-act="ask">Start over</button>`}</div>`);
  return out.join("");
}

// ---------- the game: side panel ----------
const barLine = (name, v, max, label, note = "") => `<li><span>${name}</span><span class="b"><i class="${v >= 0 ? "p" : "m"}" style="width:${Math.min(50, Math.abs(v) / max * 50).toFixed(1)}%"></i></span><span class="v ${tone(v)}">${label}</span>${note ? `<small>${note}</small>` : ""}</li>`;
const events = (r) => (r.events.length ? `<ul class="events">${r.events.map((e) => `<li>${e}</li>`).join("")}</ul>` : "");
const madeOf = (r) => { const f = r.fund, made = (m) => (f ? m.bet * m.total : m.value * m.total), list = r.moves.filter((m) => (f ? m.bet : m.value > 0)).sort((a, b) => made(b) - made(a)); return { f, made, list, say: (m) => (f ? pct(made(m), 1) : plus(made(m), tiny)) }; };
function goalsBox() {   // the money bar, plus only what's still missing
  const k = E.goals(g), r = g.record, v = E.vsMarket(g), w = E.netWorth(g); if (g.fund || E.canOpen(g)) return "";
  const miss = !k.time ? `Also needed: ${4 - Math.min(r.turns, 4)} more ${4 - r.turns === 1 ? "turn" : "turns"} with a fifth of your money in stocks.` : !k.record ? `Your stocks are ${Math.abs(v * 100).toFixed(0)}% behind the market. Get within 10%.` : "";
  return `<div class="sec goal"><div class="r"><h3>To open your own fund</h3><span>${tiny(w)} of $100k</span></div><div class="meter"><i style="width:${Math.max(0, Math.min(100, w / 1e3))}%"></i></div>${miss ? `<p class="soft">${miss}</p>` : ""}</div>`;
}
function review() {
  const r = g.recap;
  if (!r) return g.fund ? `<h2 class="t">Your fund is open</h2><p style="margin-top:8px">Press + to bet a stock will rise, or ${minus} to bet it will fall. Investors pay for alpha, which is what you make beyond what the market gave you. Borrowing more doesn't add any.</p>`
    : `<h2 class="t">Your first six months</h2><ol class="how1"><li>Tap a company to see how it's doing.</li><li>Pick an amount, then drag the bar to adjust it.</li><li>Press Next six months.</li></ol>${goalsBox()}`;
  const d = r.after - r.before, { f, made, list, say } = madeOf(r), max = Math.max(...list.map((m) => Math.abs(made(m))), 1e-9), rest = r.moves.filter((m) => !list.includes(m) && !E.isWide(m.name)).sort((a, b) => b.total - a.total), line = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
  const risky = f && !narrow() ? `<div class="cut"></div>${riskBox()}<div class="cut"></div><h3>What moved your fund</h3>` : "";
  return `<h2 class="t">Last six months<br><span class="${tone(d)}">${plus(d)}</span></h2><p class="soft" style="margin-top:6px">${f ? `Your fund ${pct(f.net, 1)}, market ${pct(r.market, 1)}` : `The market moved ${pct(r.market)}`}</p>${events(r)}${risky}
  ${list.length ? `<ul class="bars" style="margin-top:8px">${list.map((m) => barLine(co(m.name), made(m), max, say(m))).join("")}</ul>` : ""}${goalsBox()}
  <details id="more" ${more ? "open" : ""} style="margin-top:14px"><summary>More</summary><table class="data">${f ? `${line("Investors " + (f.flow < 0 ? "took out" : "added"), short(Math.abs(f.flow)))}${line("Fees", short(f.feeYear + f.feeProfit))}${line("Staff and office", short(-f.office))}${line("Tax", short(-f.tax))}${line("<b>You kept</b>", `<b>${short(f.pay + r.pay)}</b>`)}${line("From the economy", col(f.economy, 1))}${line("From your stock picking", col(f.picks, 1))}${line("From luck", col(f.luck, 1))}${f.called ? line("The margin call", col(f.lost, 1)) : ""}` : `${line("Pay", $(r.pay))}${line("Living costs", minus + $(r.costs))}`}${r.homes.length ? line("Rent after costs", plus(r.homes.reduce((a, h) => a + h.income - h.repair, 0), $)) : ""}</table><h3 style="margin:18px 0 4px">What you passed on</h3><ul class="bars">${rest.map((m) => barLine(co(m.name), m.total, Math.max(...rest.map((x) => Math.abs(x.total))), pct(m.total))).join("")}</ul></details>`;
}
const feels = (k) => mover(k).split(". Good and bad")[0].replace("This industry", "It") + ".";
// ---------- the game: risk ----------
// Everything here changes as you move your bets, before you press Next six months.
const dec = (x) => (x < -0.004 ? minus : "") + Math.abs(x).toFixed(2);
const TIES = { market: ["The market", "the market falls", "the market rises"], rates: ["Interest rates", "interest rates rise", "interest rates fall"], inflation: ["Inflation", "inflation rises", "inflation falls"], homes: ["Home prices", "home prices fall", "home prices rise"], own: ["News about one company", "", ""] };
const tie = (p) => (p.ind ? ind(p.k).name : TIES[p.k][0]), half = (h) => (h === 1 ? "first" : "second");
function hurts(p) { if (p.ind) return p.x > 0 ? "its profits fall" : "its profits rise"; const bad = p.k === "market" || p.k === "homes" ? p.x > 0 : p.x < 0; return TIES[p.k][bad ? 1 : 2]; }
const SWING = E.HIST.map((h) => h[2]), marketVol = (() => { const m = SWING.reduce((a, b) => a + b, 0) / SWING.length; return Math.sqrt(2 * SWING.reduce((a, b) => a + (b - m) ** 2, 0) / (SWING.length - 1)); })();
function scenes(r, L) {   // what real half-years would do to what you hold now
  const row = (name, move) => ({ name, move, call: !!L && L.fall !== null && move <= L.fall }), w = E.worstCase(r), out = [row("The 2008 crash", E.stress(r, E.halfYear(2008, 2))), row("Early 2022, rates jump", E.stress(r, E.halfYear(2022, 1)))];
  if (!(w.year === 2008 && w.half === 2) && !(w.year === 2022 && w.half === 1)) out.push(row(`Your worst since 1975 (${half(w.half)} half of ${w.year})`, w.move));
  if (r.big) out.push(row(`${r.big.n} ${r.big.w > 0 ? "drops" : "jumps"} 35%`, -0.35 * Math.abs(r.big.w))); return out;
}
function riskBox() {
  const r = E.risk(g), f = g.fund, L = f && E.lender(f.bets); if (!r.total) return f ? `<h2 class="t">Your risk</h2><p style="margin-top:8px">You have no bets, so there's nothing at risk. Place some and watch this change.</p>` : "";
  const row = (x) => `<tr><td>${x.name}${x.call ? '<br><span class="down">Margin call</span>' : ""}</td><td>${col(x.move)}</td></tr>`, table = `<table class="data">${scenes(r, L).map(row).join("")}</table>`;
  const vol = fact("Volatility", plain(r.vol), `Market is ${plain(marketVol)}`), mkt = fact("Market exposure", plain(r.market), `If it falls 10%, you ${r.market >= 0 ? "lose" : "make"} ${Math.abs(r.market * 10).toFixed(1)}%`);
  if (!f) return `<h2 class="t">Your risk</h2><div class="facts">${vol}${mkt}</div><h3 class="h">If it happened again</h3>${table}`;
  const q = E.record(f), known = q.n >= 4, most = Math.max(...r.parts.map((p) => p.share)), src = r.parts.filter((p) => p.share > 0.03).sort((a, b) => b.share - a.share).slice(0, 4), need = Math.round(L.need * 100), s = r.shared;
  return `<h2 class="t">Your risk</h2><div class="facts">${vol}${mkt}${fact("Sharpe ratio", known ? dec(q.sharpe) : "Too early", known ? `Market is ${dec(q.market)}` : "Needs two years")}${fact("Alpha, a year", known ? `<span class="${tone(q.alpha)}">${pct(q.alpha, 1)}</span>` : "Too early", "What investors pay for")}</div>
  <h3 class="h">Where it comes from</h3><ul class="share">${src.map((p) => `<li><span>${tie(p)}</span><span class="b"><i style="width:${(p.share / most * 100).toFixed(0)}%"></i></span><b>${plain(p.share)}</b></li>`).join("")}</ul>${s ? `<p class="soft">Biggest shared bet: ${lower(tie(s))}. Many of your positions lose together if ${hurts(s)}.</p>` : ""}
  <h3 class="h">If it happened again</h3>${table}
  <h3 class="h">The bank</h3>${L.borrows ? `<div class="meter"><i class="${need > 75 ? "hot" : ""}" style="width:${Math.min(100, need)}%"></i></div><p class="soft">It holds $${need} of every $100 in your fund because you borrow or bet against stocks. If you fall ${Math.round(-L.fall * 100)}% in one turn, it sells half of everything.</p>` : `<p class="soft">${f.shut ? `Nobody will lend to you for ${f.shut} more ${f.shut === 1 ? "turn" : "turns"}.` : "You aren't borrowing, so you can't get a margin call."}</p>`}
  ${q.fall > 0.005 && f.outside > 0 ? `<p class="soft"><b class="${q.fall > 0.2 ? "down" : ""}">You're ${plain(q.fall)} below your best day.</b> Investors leave faster past 20%, and close the fund at 50%.</p>` : ""}`;
}
function riskLine() { const r = E.risk(g); return r.total ? `<button class="brief" data-side="risk"><span>Your risk</span><b>${plain(r.vol)} volatility</b><span aria-hidden="true">\u203a</span></button>` : ""; }
const LAYERS = { market: ["The market", "Everything moved, and this one moves more or less than most."], industry: ["Its industry", "Its cycle, plus interest rates, inflation and home prices."], profits: ["Profits against forecasts", "It earned more or less than people expected."], price: ["Cheap or expensive", "Cheap stocks tend to drift up, and expensive ones down."], mood: ["Mood", "Winners keep going for a while, and loved stocks fall hard."], luck: ["Luck", "Things nobody could have known."] };
function mover(k) {
  const I = ind(k), out = [];
  if (I.economy > 0.15) out.push("does best when the economy is growing"); else if (I.economy < 0) out.push("holds up well in recessions");
  if (I.rates > 0.01) out.push("likes rising interest rates"); else if (I.rates < -0.015) out.push("gets hurt when interest rates rise");
  if (I.inflation > 1) out.push("gains when inflation is high"); else if (I.inflation < -0.7) out.push("gets hurt by inflation");
  if (I.homes > 1) out.push("follows home prices");
  return `This industry ${out.length ? out.join(", ").replace(/, ([^,]*)$/, " and $1") : "mostly moves on its own news"}. Good and bad times come around about every ${Math.round(I.cycles[0][0] / 2)} years${I.cycles.length > 1 ? `, on top of a slow swing that takes about ${Math.round(I.cycles[1][0] / 2)}` : ""}.`;
}
const phead = () => `<div class="phead"><button data-act="close">${narrow() ? "Close" : "Back"}</button></div>`;
// Stocks and industries open in place, right under where you tapped. The basics come first, then the chart and news, then every number.
const inList = (s) => /^(co|ind):/.test(s || "");
const fact = (a, b, note = "") => `<div><small>${a}</small><b>${b}</b>${note ? `<small>${note}</small>` : ""}</div>`;
const sign = (t) => (WORLD.GOOD.some((x) => x[0] === t) ? ["up", "Good sign"] : WORLD.BAD.some((x) => x[0] === t) ? ["down", "Bad sign"] : null);
const unfold = (key, body, right = false) => `<section class="unfold ${right ? "right" : ""}" data-key="open-${key}" aria-label="${key} details"><button class="x" data-act="close" aria-label="Close ${key}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg></button>${body}</section>`;
function company(n, right) {
  const c = E.byName(g, n), paid = !g.fund && g.hold[n] >= 1 ? g.paid[n] : 0, gain = paid ? g.hold[n] - paid : 0, mine = paid >= 1 ? `<p class="soft">You're <b class="${tone(gain / paid)}">${gain >= 0 ? "up" : "down"} ${tiny(Math.abs(gain))} (${pct(gain / paid)})</b> since you bought.</p>` : "";
  const chart = (head) => `<div>${head}<svg class="chart" id="price" role="img" aria-label="Price of ${n} over time"></svg>${mine}</div>`;
  if (E.isWide(n)) return unfold(n, `<div class="halves">${chart(`<h3>${n === E.INDEX ? "Every company at once" : `Pays ${E.rateNow(g).toFixed(1)}% a year`}</h3>`)}<div><p>${n === E.INDEX ? "There are no clues to read, because this is what every stock is measured against." + (g.fund ? " Betting against it protects your fund if you expect a bad stretch." : "") : "You lend to the government and earn interest. If rates fall, your bonds are worth more. If they rise, they're worth less."}</p></div></div>`, right);
  const norm = E.normal(g, c), pe = E.pe(c), cov = E.cover(g, c), r = !c.fresh && g.recap?.moves.find((m) => m.name === n), s = standouts(c).slice(0, 3), max = r && Math.max(...Object.values(r.parts).map(Math.abs), 0.02), sg = c.news && sign(c.news), sales = E.salesGrowth(g, c);
  return unfold(n, `<p class="does">${c.does}</p><div class="facts basics">${fact("P/E", pe.toFixed(0), `${(pe * Math.exp(norm)).toFixed(0)} in a normal year`)}${fact("Revenue growth", pct(sales / 100), "Last year")}${fact("Profit growth", pct(c.expect / 100), "Expected next year")}${fact("Last profits", c.fresh ? "None yet" : Math.abs(c.beat) < 0.006 ? "As expected" : `<span class="${tone(c.beat)}">${c.beat > 0 ? "Beat" : "Missed"} by ${Math.abs(c.beat * 100).toFixed(1)}%</span>`, "Against forecasts")}</div>
  <div class="halves">${chart(`<div class="price"><b>$${c.price.toFixed(2)}</b>${c.last === undefined || c.fresh ? "" : `<span>${col(c.last)} in six months</span>`}</div>`)}
  <div><ul class="sum3">${c.news ? `<li>${sg ? `<b class="${sg[0]}">${sg[1]}</b>` : "<b>News</b>"}${c.news}</li>` : ""}${s.map((x) => `<li><b class="${x.tone || ""}">${x.short}</b>${x.why}</li>`).join("") || (c.news ? "" : "<li>Nothing stands out right now.</li>")}</ul>${g.calls[n] && !g.calls[n].deep ? `<div class="btns">${jb(E.digsLeft(g) ? `Dig deeper, ${E.digsLeft(g)} left` : "No digging left this turn", "dig", [n], !E.digsLeft(g))}</div>` : ""}</div></div>
  <details id="deep" ${deep ? "open" : ""}><summary>All the numbers</summary><div class="facts three">${fact("Profits now", Math.abs(norm) < 0.03 ? "Normal" : `${Math.abs((Math.exp(norm) - 1) * 100).toFixed(0)}% ${norm >= 0 ? "above" : "below"} normal`)}${fact("Keeps from $100 of sales", "$" + c.margin, c.margin > 18 ? "Hard to compete with" : c.margin < 9 ? "Easy to copy" : "")}${fact("Profits cover interest", cov >= 50 ? "Almost no debt" : cov.toFixed(1) + " times", cov < 2.2 ? "That's risky" : "")}</div>
  <div class="halves"><div><h3>${ind(c.ind).name} profits</h3><svg id="cycle" class="chart" style="height:110px" role="img" aria-label="Industry profits over time"></svg><p class="soft">${cycleLine(c.ind)}. ${mover(c.ind)}</p></div>
  ${r ? `<div><h3>Why it moved ${pct(r.total)} last time</h3><ul class="bars">${Object.keys(LAYERS).map((k) => barLine(LAYERS[k][0], r.parts[k], max, pct(r.parts[k], 1), LAYERS[k][1])).join("")}</ul></div>` : ""}</div></details>`, right);
}
const industry = (k) => unfold(ind(k).name, `<div class="halves"><div><h3>Profits over time</h3><svg id="cycle" class="chart" role="img" aria-label="Industry profits over time"></svg></div><div><p>${cycleLine(k)}.</p><p class="soft" style="margin-top:8px">${mover(k)} ${{ Short: "Few new ones means prices can rise, which is good for profits.", "Too much coming": "Too many new ones usually means profits are about to fall.", Balanced: "" }[g.sectors[k].supply]}</p><ul class="sum3" style="margin-top:12px">${g.companies.filter((c) => c.ind === k).map((c) => `<li><b>${co(c.name)}</b>${c.does}. ${standouts(c).map((x) => x.short).slice(0, 3).join(". ") || "Nothing stands out"}.</li>`).join("")}</ul></div></div>`);
function ecoPanel() {
  const e = economy(), box = (id, n, v, note) => `<div class="sec"><div class="price" style="margin:0;justify-content:space-between"><h3>${n}</h3><b style="font-size:18px">${v}</b></div><svg class="chart" id="${id}" style="height:62px;margin:0 0 4px" role="img" aria-label="${n} over time"></svg><p class="soft" style="font-size:14px">${note}</p></div>`;
  return `${phead()}<h2 class="t">The economy is ${{ Shrinking: "shrinking", Recovering: "recovering", Growing: "growing", Slowing: "slowing down" }[e.phase]}</h2><p style="margin-top:8px">${{ Shrinking: "Banks, travel, cars and industry are hit hardest. Food, utilities and health care hold up. Recoveries usually start with a jump.", Recovering: "This is often the best stretch for stocks that fell hardest.", Growing: "Most companies are doing well. Watch for industries where too much is being built.", Slowing: "Profits are still good, but recessions often follow. Safer companies and bonds do better." }[e.phase]}</p>
  ${box("e1", "Stock market", pct(e.a.market), "In the last six months")}${box("e2", "Interest rates", e.rate.toFixed(1) + "%", "This is what the government pays to borrow for 10 years. Traders set it, not the Fed. When it rises, bonds, utilities and software fall and banks gain. The economy slows about two years later.")}${box("e3", "Inflation", plain(year(e.a), 1), "High inflation helps oil, mining and farming. It hurts stores, travel and fashion.")}${box("e4", "Home prices", pct(e.a.home, 1), "Home builders and property follow these.")}`;
}
function drawSide() {
  const q = (id) => document.getElementById(id), p = q("price"), c = q("cycle"), k = side?.startsWith("ind:") ? side.slice(4) : side?.startsWith("co:") ? E.byName(g, side.slice(3))?.ind : null;
  if (p) drawPrice(p, side.slice(3)); if (c && k) c.clientWidth && drawLine(c, cyclePath(k, 40), 100, "Normal");
  if (q("e1")) { const n = Math.min(24, g.index.length), t0 = g.turn - n + 1, m = Math.min(24, g.turn + E.RULES.warmup + 1), rates = Array.from({ length: m }, (_, i) => E.period(g, g.turn - m + 1 + i).rate); drawLine(q("e1"), weave(g.index.slice(-n), t0, 6, marketShape), null); drawLine(q("e2"), weave(rates, g.turn - m + 1, 6, (t, k) => Array.from({ length: k + 1 }, (_, i) => between(month(t, 1), i / k) / 100), false), null); drawBars(q("e3"), past(16, year)); drawBars(q("e4"), past(16, (x) => x.home)); }
}
const sideHtml = () => (side === "eco" ? ecoPanel() : side === "rev" ? phead() + review() : side === "risk" ? phead() + riskBox() : (g.fund && !g.recap && !narrow() ? `${riskBox()}<div class="cut"></div>` : "") + review() + (!g.fund && !narrow() && E.stockValue(g) > 0 ? `<div class="cut"></div>${riskBox()}` : ""));
function brief() {   // small screens: one line that opens the full story
  const r = g.recap, d = r ? r.after - r.before : 0;
  return `<button class="brief" data-side="rev"><span>${r ? "Last six months" : g.fund ? "Your fund is open" : "How to start"}</span>${r ? `<b class="${tone(d)}">${plus(d)}</b>` : ""}<span aria-hidden="true">\u203a</span></button>${r ? events(r).replace('"events"', '"events short1"') : ""}`;
}

// ---------- the game: put together ----------
const zeros = (w) => { if (w < 1000) return ""; const full = Math.max(0, Math.log10(Math.max(1, w))), next = 10 ** Math.min(9, Math.floor(full) + 1); return `<div class="zeros" role="img" aria-label="${Math.floor(full)} of 9 zeros">${Array.from({ length: 9 }, (_, i) => `<i style="--f:${Math.max(0, Math.min(1, full - i)) * 100}%"></i>`).join("")}<span>${w >= 1e9 ? "All nine zeros" : `${Math.floor(full)} of 9 zeros. Next is ${next >= 1e9 ? "$1B" : next >= 1e6 ? "$" + next / 1e6 + "M" : "$" + next / 1e3 + "k"}`}</span></div>`; };
function play() {
  const w = E.netWorth(g), b = g.fund && E.bets(g), P = (x) => Math.round(x * 100) + "%", t = (k, n) => `<button class="tab" role="tab" data-tab="${k}" aria-selected="${tab === k}">${n}</button>`, onSmall = side && !inList(side) && narrow(), doing = E.choices(g).length ? SHORT[g.focus] : "", dock = `<div class="dock play"><span class="tot"><small>${g.fund ? "Fund" : "Cash"}</small><b class="${!g.fund && g.cash < 0 ? "down" : ""}">${tiny(g.fund ? E.fundSize(g) : g.cash)}</b></span><button class="btn undo" data-act="undo" ${undo.length ? "" : "disabled"}>Undo</button><button class="btn main" data-act="next"><span>Next six months${doing ? `<small>${doing}</small>` : ""}</span></button></div>`;
  return `<div class="stage"><div class="top"><div><div class="age">Age ${ageText(g.turn)}, ${g.fund ? "running your own fund" : lower(E.JOBS[g.job].name)}</div>${g.fund ? `<div class="two"><div><h1 class="worth">${short(w)}</h1><small>is yours</small></div><div><b class="worth fundv">${short(E.fundSize(g))}</b><small>in your fund</small></div></div>` : `<h1 class="worth">${short(w)}</h1>`}${ecoLine()}</div><svg id="wealth" role="img" aria-label="Your wealth over time, now ${short(w)}"></svg></div></div>
  <div class="sheet"><div class="desk"><div class="main1">${brief()}${narrow() ? riskLine() : ""}${E.canOpen(g) ? `<div class="ready"><h2>You can open your own fund</h2><button class="btn white" data-act="setup">Open your fund</button></div>` : ""}
  <div class="tabs" role="tablist">${t("invest", "Invest")}${t("property", "Property")}${t("work", g.fund ? "Your firm" : "Your job")}${tab === "invest" ? `${g.fund ? `<span class="sum"><b>${P(b.long)}</b> for, <b>${P(b.short)}</b> against</span>` : ""}${shortcuts()}` : ""}</div>
  <div class="tabbody" data-key="${tab}">${tab === "invest" ? invest() : tab === "property" ? property() : work()}</div></div><aside class="panel ${onSmall ? "open" : ""}" aria-label="Details">${narrow() ? "" : dock}<div class="in" data-key="${inList(side) ? null : side}">${sideHtml()}</div></aside></div></div>${onSmall ? `<button class="scrim" data-act="close" aria-label="Close" tabindex="-1"></button>` : ""}
  ${narrow() ? dock : ""}`;
}
function charts() {
  const el = document.getElementById("wealth"); if (el && g) drawWealth(el, g.path); if (g) drawSide();
  const h = document.getElementById("hist"); if (h) { drawWealth(h, g.path, { dark: false, mark: turnPicked, axis: true }); h.onpointerdown = h.onpointermove = (e) => { const t = h.at(e.clientX - h.getBoundingClientRect().left); if (t !== turnPicked) { turnPicked = t; historyTurn(); charts(); } }; }
}
function countUp(from, to) {
  const el = app.querySelector(".worth"); if (!el || still()) return; const start = performance.now(), me = rolling = {};
  const tick = (now) => { if (rolling !== me || !el.isConnected) return; const t = Math.min(1, (now - start) / 700), e = 1 - (1 - t) ** 3; el.textContent = short(from + (to - from) * e); if (t < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
function setup() {
  const p = fees, out = E.raiseQuote(g, p.yearly, p.profit, p.share), own = Math.max(0, g.cash + E.stockValue(g)), P = (v) => Math.round(v * 100) + "%", pick = (key, vals) => `<div class="seg">${vals.map((v) => `<button data-fee="${key}" data-v="${v}" aria-pressed="${p[key] === v}">${P(v)}</button>`).join("")}</div>`;
  app.innerHTML = `<div class="setup stage"><div class="l"><h1>Set up your fund</h1><p style="margin-top:20px">Investors would hand you</p><div class="worth">${short(out)}</div><p>Your record, the people you know and your fees decide this. ${g.job === "owner" ? "A manager takes over your shops, and you keep the profits." : "You quit your job today."} The stocks you own are sold, and you start the fund with a clean slate.</p></div>
  <div class="r"><fieldset><legend>Yearly fee</legend><p class="soft">You get this even in bad years, about ${short(out * p.yearly)} to start. Higher fees raise less.</p>${pick("yearly", E.FEES.yearly)}</fieldset><fieldset><legend>Share of profits</legend><p class="soft">You earn this only when the fund reaches a new high.</p>${pick("profit", E.FEES.profit)}</fieldset><fieldset><legend>Your own money in the fund</legend><p class="soft">More raises more. You'd keep ${$(own * (1 - p.share))}, and living costs are ${$(g.costs)} every six months.</p>${pick("share", [0.25, 0.5, 0.75])}</fieldset><p class="soft" style="margin-bottom:14px">You can't change your fees later.</p><div class="btns"><button class="btn main big" data-act="open">Open the fund</button><button class="btn big" data-act="notyet">Not yet</button></div></div></div>`;
}
function end() {
  const w = E.netWorth(g), f = g.fund, how = g.over, y = f || g.why, best = fastest(), won = how === "billion", at = `age ${ageText(g.turn)}`;
  const on = g.wonAt && !won, wonAge = g.wonAt && ageText(g.wonAt), more = won && g.turn < E.RULES.turns;   // on = played past the win
  const text = on ? `You made your billion at age ${wonAge}, then kept going until age ${ageText(g.turn)}. The most you ever had was ${short(Math.max(...g.path))}.` : won ? `You got there at ${at}${best === E.age(g) ? ", your fastest yet" : `. Your fastest is age ${best}`}.` : how === "broke" ? `It ended at ${at}, when your debts got bigger than everything you could sell.` : `You stopped at ${at}, ${(w / 1e7).toFixed(w < 1e8 ? 1 : 0)}% of the way there.`;
  const call = (c, good) => (c ? `<section><h2>${good ? "Best call" : "Worst call"}: ${c.name}</h2><p>It ${c.moved > 0 ? "rose" : "fell"} ${Math.abs(c.moved * 100).toFixed(0)}%, and you ${c.fund ? `bet ${Math.round(Math.abs(c.bet) * 100)}% of the fund ${c.bet > 0 ? "on" : "against"} it` : "owned it"}. That ${good ? "made" : "cost"} ${f && c.fund ? "the fund" : "you"} <b class="${tone(c.dollars)}">${short(Math.abs(c.dollars))}</b>.</p></section>` : ""), parts = [["The economy", y.economy || 0], ["Your stock picking", y.picks || 0], ["Luck", y.luck || 0]], max = Math.max(...parts.map((p) => Math.abs(p[1])), 1);
  app.innerHTML = `<div class="end stage"><h1>${won ? "You made a billion" : on ? (how === "broke" ? "You lost it all" : "You retired a billionaire") : how === "broke" ? "You went broke" : f ? "You retired short of a billion" : "You retired without a fund"}</h1><div class="worth">${short(w)}</div>${zeros(w)}<p>${text} ${f ? `$100 with you became ${$(f.track * 100)}. In the whole market it would have become ${$(f.index * 100)}.` : ""}</p><div class="btns">${more ? `<button class="btn white big" data-act="onward">Keep going</button>` : ""}<button class="btn ${more ? "clear" : "white"} big" data-act="restart">Play again</button><button class="btn clear big" data-act="history">See every move</button></div><svg id="wealth" role="img" aria-label="Your wealth over the game"></svg></div>
  <div class="sheet"><div class="cols" style="margin:0">${call(g.best, true)}${call(g.worst, false)}<section><h2>What moved ${f ? "your fund" : "your stocks"}</h2><ul class="bars">${parts.map(([n, v]) => barLine(n, v, max, plus(v, tiny))).join("")}</ul></section><section><h2>The real years you played</h2><table class="data">${E.yearsLived(g).map((l) => `<tr><td>${l.from === l.to ? l.from : `${l.from} to ${l.to}`}</td><td>${col(l.market)}</td></tr>`).join("")}</table></section></div></div>`;
  charts();
}

// ---------- history ----------
const share = (w) => (Math.abs(w) < 0.001 ? "no bet" : `${Math.round(Math.abs(w) * 100)}% ${w > 0 ? "for" : "against"}`);
const say = (a) => ({ note: () => a.n, buy: () => `Bought ${$(a.d)} of <b>${a.n}</b>`, sell: () => `Sold ${a.all ? "all of" : $(a.d) + " of"} <b>${a.n}</b>${a.all ? ` for ${$(a.d)}` : ""}`, bet: () => `<b>${a.n}</b>: from ${share(a.from)} to ${share(a.to)}`, fix: () => `Fixed up your ${a.n.toLowerCase()} for ${$(a.d)}`, borrow: () => `Borrowed ${$(a.d)} against your ${a.n.toLowerCase()}`, rate: () => `Got a lower rate on your ${a.n.toLowerCase()}`, home: () => `Bought a ${a.n.toLowerCase()} worth ${$(a.d)}`, sellhome: () => `Put your ${a.n.toLowerCase()} up for sale`,
  shop: () => (a.d > 0 ? `Opened ${a.d === 1 ? "a shop" : a.d + " shops"}` : "Sold your shops"), money: () => (a.d > 0 ? `Moved ${short(a.d)} of your cash into the fund` : `Took ${short(-a.d)} of your own money out of the fund`), team: () => `${a.d > 0 ? "Hired" : "Let go"} ${Math.abs(a.d)} in ${E.TEAM[a.n].name.toLowerCase()}`, focus: () => `Changed what you do: ${lower(a.n || "")}`,
  open: () => `<b>Opened your fund</b> at ${Math.round(a.yearly * 100)}% a year and ${Math.round(a.profit * 100)}% of profits, with ${short(a.raised)} from investors` })[a.k]();
const turnsPlayed = () => (g.over ? g.log : [...g.log, { t: g.turn, did: E.actions(g), now: true, fund: !!g.fund, held: [], events: [] }]);
function historyScreen() {
  const all = turnsPlayed().filter((l) => l.did.length);
  app.innerHTML = `<div class="head1 stage"><h1>Every move you've made</h1></div><div class="sheet"><div class="hist"><div><svg class="chart" id="hist" role="img" aria-label="Your wealth over time. Click to pick a turn."></svg><div class="moves">${[...all].reverse().map((l) => `<button class="move" data-turn="${l.t}"><b>Age ${ageText(l.t)}</b><span>${say(l.did[0])}${l.did.length > 1 ? ` <span class="soft">and ${l.did.length - 1} more</span>` : ""}</span>${l.now ? "<span>Now</span>" : `<span class="${tone(l.d)}">${plus(l.d, tiny)}</span>`}</button>`).join("") || `<p class="soft">Nothing yet. Your moves will show up here.</p>`}</div></div><div id="turn"></div></div></div>${backDock()}`;
  historyTurn(); charts();
}
function historyTurn() {
  const t = turnPicked, l = turnsPlayed().find((x) => x.t === t), a = g.path[t], b = g.path[t + 1];
  document.getElementById("turn").innerHTML = `<div class="when"><button data-turn="${t - 1}" ${t <= 0 ? "disabled" : ""} aria-label="Earlier">\u2039</button><h2>Age ${ageText(t)}</h2><button data-turn="${t + 1}" ${t >= g.path.length - 1 ? "disabled" : ""} aria-label="Later">\u203a</button></div><p style="margin:10px 0">${b === undefined ? `You had <b>${short(a)}</b>.` : `You went from <b>${short(a)}</b> to <b>${short(b)}</b>. The market moved ${col(l.market)}, and the economy was ${E.PHASES[l.phase]}.`}</p>
  ${l?.did.length ? `<ul class="did">${l.did.map((x) => `<li>${say(x)}</li>`).join("")}</ul>` : `<p class="soft">You changed nothing.</p>`}${l ? events(l) : ""}${l?.held.length ? `<table class="data" style="margin-top:12px"><tr><th>What you held</th><th>${l.fund ? "Bet" : "Amount"}</th><th>Moved</th></tr>${l.held.map(([n, v, m]) => `<tr><td>${n}</td><td>${l.fund ? share(v) : tiny(v)}</td><td>${col(m)}</td></tr>`).join("")}</table>` : ""}`;
  for (const m of document.querySelectorAll(".move")) m.setAttribute("aria-current", +m.dataset.turn === t);
}

// ---------- how it works, stats ----------
// Six pictures, one for each thing that moves a stock. Every label sits in clear space.
function pictures() {
  const A = "var(--accent)", U = "var(--up)", D = "var(--down)", K = "var(--ink)", S = "var(--soft)", dash = 'stroke-dasharray="3 5"';
  const text = (x, y, t, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 14}" font-weight="${o.bold ? 600 : 450}" fill="${o.fill || S}" text-anchor="${o.at || "start"}">${t}</text>`, path = (P, c, w = 2.4) => `<polyline points="${P.map((p) => p.map((v) => v.toFixed(1)).join()).join(" ")}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`, dot = (x, y, c) => `<circle cx="${x}" cy="${y}" r="6" fill="${c}" stroke="#fff" stroke-width="2.5"/>`;
  // The market: four real stretches in order, then the same four shuffled
  const COL = [ROLES.bank.accent, ROLES.sales.accent, ROLES.analyst.accent, ROLES.economist.accent], real = [1996, 2000, 2007, 2019].map((yr) => { const at = E.HIST.findIndex((h) => h[0] === yr), P = [0]; let v = 0; for (let i = at; i < at + 4; i++) { const b = Math.log(1 + E.HIST[i][2]); for (let m = 1; m <= 6; m++) P.push(v + b * m / 6 + (m < 6 ? MONTHS[i][0][m - 1] / 1000 : 0)); v += b; } return { yr, P }; });
  const lo = Math.min(...real.flatMap((r) => r.P)), hi = Math.max(...real.flatMap((r) => r.P)), strip = (order, top) => order.map((k, n) => { const x0 = n * 80 + 3, r = real[k]; return `<rect x="${x0}" y="${top}" width="74" height="62" rx="10" fill="${COL[k]}" fill-opacity=".09"/>${path(r.P.map((v, i) => [x0 + 7 + i / 24 * 60, top + 41 - (v - lo) / (hi - lo) * 33]), COL[k], 2.2)}${text(x0 + 37, top + 57, r.yr, { at: "middle", fill: COL[k], bold: true, size: 13.5 })}`; }).join("");
  // Its industry: 40 years of profits above and below normal
  const cycle = (name, years, top, start) => { const n = 120, z = wander("how" + name, n, 7), P = z.map((d, i) => [92 + i / n * 226, top + 24 - 17 * Math.sin(start + i / n * 40 / years * 2 * Math.PI) - d]), id = "h" + name.replace(/\W/g, ""), area = `${P.map((p) => p.map((v) => v.toFixed(1)).join()).join(" ")} 318,${top + 24} 92,${top + 24}`; return `<clipPath id="${id}"><rect x="90" y="${top - 6}" width="230" height="30"/></clipPath><clipPath id="${id}d"><rect x="90" y="${top + 24}" width="230" height="32"/></clipPath><polygon points="${area}" fill="${U}" fill-opacity=".85" clip-path="url(#${id})"/><polygon points="${area}" fill="${D}" fill-opacity=".85" clip-path="url(#${id}d)"/><line x1="92" x2="318" y1="${top + 24}" y2="${top + 24}" stroke="${K}" stroke-opacity=".35"/>${text(0, top + 22, name, { bold: true, fill: K })}${text(0, top + 39, `${years} years`, { size: 13.5 })}`; };
  // Forecasts: the same profit, against two different hopes
  const hope = (x, y, hoped, up) => `<rect x="${x}" y="74" width="58" height="88" rx="10" fill="${up ? U : D}"/>${text(x + 29, 123, "$5", { at: "middle", fill: "#fff", bold: true, size: 18 })}<line x1="${x - 12}" x2="${x + 70}" y1="${y}" y2="${y}" stroke="${K}" stroke-width="2.5" stroke-linecap="round" ${dash}/>${text(x + 29, Math.min(y, 74) - 12, `Hoped for $${hoped}`, { at: "middle", fill: K, size: 13.5 })}${text(x + 29, 184, up ? "Stock jumps" : "Stock falls", { at: "middle", bold: true, fill: up ? U : D })}`;
  // Cheap or expensive: a homebuilder's profits, with the P/E at the top and the bottom
  const pz = wander("how price", 90, 8), wave = (i) => 97 - 40 * Math.sin(i / 90 * 2 * Math.PI * 1.02 - 0.1), PR = pz.map((d, i) => [6 + i / 90 * 308, wave(i) + d]);
  // Mood: up on love, down on one piece of bad news
  const mz = wander("how mood", 100, 15), M = mz.map((d, i) => { const x = i / 100; return [6 + x * 308, (x < 0.66 ? 158 - 104 * (x / 0.66) ** 1.7 : 54 + 84 * (1 - Math.exp(-(x - 0.66) * 15))) + d * (x > 0.6 && x < 0.72 ? 0.3 : 1)]; }), peak = M[66];
  // Luck: how far luck alone moves one stock, and ten together (measured from the game)
  const range = (y, half, name) => `${text(160, y - 12, name, { at: "middle", bold: true, fill: K })}<rect x="${160 - half * 7.2}" y="${y}" width="${half * 14.4}" height="26" rx="13" fill="${A}" fill-opacity=".22"/><rect x="${160 - half * 7.2}" y="${y}" width="${half * 14.4}" height="26" rx="13" fill="none" stroke="${A}" stroke-width="2"/>${text(160 - half * 7.2 - 8, y + 18, `${minus}${half}%`, { at: "end", bold: true, fill: D })}${text(160 + half * 7.2 + 8, y + 18, `+${half}%`, { bold: true, fill: U })}`;
  return { market: text(3, 14, "Real history", { bold: true, fill: K }) + strip([0, 1, 2, 3], 22) + text(3, 110, "Your game", { bold: true, fill: K }) + strip([2, 0, 3, 1], 118),
    industry: cycle("Chips", 4, 8, 0.2) + cycle("Building", 18, 68, 0.4) + cycle("Mining", 42, 128, 3.6),
    profits: text(0, 14, "Two companies both earn $5 a share", { bold: true, fill: K }) + hope(52, 98, 4, true) + hope(206, 56, 6, false),
    price: `<line x1="6" x2="314" y1="97" y2="97" stroke="${K}" stroke-opacity=".3" ${dash}/>${path(PR, K)}${text(6, 122, "A homebuilder's profits", { size: 13.5 })}${dot(...PR[24], U)}${text(PR[24][0], 24, "P/E 8. Looks cheap.", { at: "middle", bold: true, fill: K })}${text(PR[24][0], 42, "A bust comes next.", { at: "middle", fill: D, bold: true })}${dot(...PR[68], D)}${text(PR[68][0] - 8, 164, "P/E 30. Looks expensive.", { at: "middle", bold: true, fill: K })}${text(PR[68][0] - 8, 182, "A boom comes next.", { at: "middle", fill: U, bold: true })}`,
    mood: `${path(M.slice(0, 67), U)}${path(M.slice(66), D)}${dot(...peak, K)}${text(peak[0], 26, "Everyone loves it", { at: "middle", bold: true, fill: K })}${text(20, 86, "Winners keep", { bold: true, fill: U })}${text(20, 104, "winning", { bold: true, fill: U })}${text(314, 176, "One bad headline", { at: "end", bold: true, fill: D })}`,
    luck: range(44, 14, "1 stock") + range(122, 5, "10 stocks") + text(160, 184, "What luck alone usually does in six months", { at: "middle", size: 13.5 }) };
}
function how() {
  const art = pictures(), card = (k, name, line, alt) => `<li><svg viewBox="0 0 320 190" role="img" aria-label="${alt}">${art[k]}</svg><h2>${name}</h2><p>${line}</p></li>`;
  app.innerHTML = `<div class="head1 stage"><h1>How it works</h1><p>Every turn is six months. Get paid, invest, open a fund at $100,000, and reach $1 billion before you turn ${E.age({}, E.RULES.turns)}. Your score is your age when you get there, and you can keep going after that.</p></div>
  <div class="sheet"><h2 style="font-size:26px;letter-spacing:-.035em">Six things move every stock</h2>
  <ul class="layers">${card("market", "The market", "Real US market history from 1975 to 2026, shuffled. It feels real, but you can't look up what's next.", "Four stretches of real history, then the same four in a new order")}
  ${card("industry", "Its industry", "Every industry booms and busts at its own speed. When too much gets built, the boom usually ends.", "40 years of booms and busts for chips, building and mining")}
  ${card("profits", "Profits against forecasts", "Good profits aren't enough if people hoped for more. News and insiders hint at what's coming.", "The same $5 profit makes one stock jump and another fall")}
  ${card("price", "Cheap or expensive", "A low P/E can mean profits are about to drop. Check the P/E on a normal year's profits.", "A homebuilder looks cheap at its peak and expensive at its low")}
  ${card("mood", "Mood", "Winners often keep going for a while. Once everyone loves a stock, bad news hits it much harder.", "A stock climbs, everyone loves it, then one bad headline drops it")}
  ${card("luck", "Luck", "It's the biggest part of any one stock's move. Own several, so one surprise can't sink you.", "Luck moves one stock up to 14 percent either way, and ten stocks about 5 percent")}</ul>
  <div class="cols"><section><h2>Buying and selling</h2><p>Pick an amount under any company, like 25% or all your cash. Drag the bar to change it, or press + and ${minus}. There are no fees, and you can undo anything until you press Next six months.</p><p>Picks are right about 6 times in 10. Dig deeper into 3 companies a turn to get closer to 7. Follow the picks puts part of your money in each pick and the rest in the whole market.</p></section>
  <section><h2>Running your fund</h2><p>Bet for a stock if you think it will rise, or against it if you think it will fall. You can put up to 40% on one stock and 200% in total. Anything past 100% is borrowed.</p><p>Investors pay for alpha: what you make beyond what your market exposure would have made by itself. Big positions also cost more to trade than small ones, so ten good ideas beat one.</p></section>
  <section><h2>Risk and margin calls</h2><p>The bank wants you to own 40% of any position up to 15% of the fund, half of one up to 25%, and three quarters of anything bigger. Bets for and against offset each other, so a hedged fund needs less.</p><p>If you fall too far along the way, the bank sells half of everything at the bottom. If you drop 50% from your best day, investors close your fund, and it's three years before anyone backs you again.</p></section>
  <section><h2>Property</h2><p>You put some money down and borrow the rest. Set the rent, fix places up, and borrow against them to invest more. Bigger buildings open up as you get richer.</p></section>
  <section><h2>Going broke</h2><p>If you run out of cash, your stocks are sold first, then your shops and property. You lose if you still owe more than $15,000 on your credit card. If your last investors leave, you go back to your old job and keep going.</p></section>
  <section class="full"><h2>What's real</h2><p>The market, interest rates, inflation, home prices and recessions are real. The ${Object.values(E.COMPANIES).flat().length} companies are made up, and their growth, debt and quality change every game.</p><p>Stock history: Robert Shiller. Home prices: FHFA. Recession dates: NBER. This is a game, not investment advice. It saves in this browser.</p></section></div></div>${backDock()}`;
}
const backDock = () => `<div class="dock"><button class="btn main" data-act="${looking && page() === "play" ? "back" : g ? "game" : "roles"}">${!g ? "Pick your role" : g.over ? "Back to your results" : "Back to the game"}</button></div>`;
const HOW = { billion: "Made a billion", broke: "Went broke", retired: "Retired" };
const fastest = () => { const w = games().filter((x) => x.how === "billion").map((x) => x.age); return w.length ? Math.min(...w) : null; };
function stats() {
  const all = games(), n = all.length, wins = all.filter((x) => x.how === "billion"), funds = all.filter((x) => x.fund), top = (l, f) => l.reduce((a, b) => (a && f(a) >= f(b) ? a : b), null), picks = all.reduce((a, x) => a + x.picks, 0), right = all.reduce((a, x) => a + x.right, 0), P = (a, b) => (b ? Math.round(a / b * 100) + "%" : "None yet"), tile = (t, v, s = "") => `<div><small>${t}</small><b>${v}</b><small>${s}</small></div>`;
  const jobs = ROLE.map((k) => [k, all.filter((x) => x.job === k)]).filter(([, l]) => l.length).sort((a, b) => b[1].length - a[1].length), rich = top(all, (x) => x.worth);
  app.innerHTML = `<div class="head1 stage"><h1>Your stats</h1><p>${n ? `${n} finished ${n === 1 ? "game" : "games"}, saved in this browser on this device.` : "Finish a game and your stats will show up here."}</p></div><div class="sheet">${n ? `<div class="nums">${tile("Billions made", wins.length, `${P(wins.length, n)} of games`)}${tile("Fastest billion", wins.length ? "Age " + fastest() : "None yet")}${tile("Most money", tiny(rich.worth), E.JOBS[rich.job].name)}${tile("Picks that beat the market", P(right, picks), picks ? `${right} of ${picks}` : "")}${tile("Funds that beat the market", P(funds.filter((x) => x.fund[0] >= x.fund[1]).length, funds.length))}${tile("Went broke", all.filter((x) => x.how === "broke").length)}</div>
  <div class="cols"><section><h2>By role</h2><table class="data"><tr><th>Role</th><th>Games</th><th>Billions</th><th>Most money</th></tr>${jobs.map(([k, l]) => `<tr><td>${E.JOBS[k].name}</td><td>${l.length}</td><td>${l.filter((x) => x.how === "billion").length}</td><td>${tiny(top(l, (x) => x.worth).worth)}</td></tr>`).join("")}</table></section><section><h2>Past games</h2><table class="data"><tr><th>Game</th><th>Ended</th><th>Money</th></tr>${[...all].reverse().slice(0, 30).map((x) => `<tr><td><b>${HOW[x.how]}</b><br><span class="soft">${E.JOBS[x.job].name}${x.date ? `, ${new Date(x.date).toLocaleDateString()}` : ""}</span></td><td>Age ${x.age}</td><td>${tiny(x.worth)}</td></tr>`).join("")}</table></section></div>` : `<p class="soft">Nothing here yet.</p>`}</div>${backDock()}`;
}
function record() { if (!g?.over) return; const all = games(), one = E.summary(g); const i = all.findIndex((x) => x.id === one.id); if (i < 0) all.push({ ...one, date: Date.now() }); else if (all[i].worth !== one.worth) all[i] = { ...one, date: all[i].date }; else return; store(STATS, all.slice(-300)); }
// The last few hundred companies you met, so a new game brings new ones
const meet = () => { if (!g || g.over) return; const now = g.companies.map((c) => c.name), old = load(SEEN) || []; if (now.some((n) => !old.includes(n))) store(SEEN, [...old.filter((n) => !now.includes(n)), ...now].slice(-380)); };

// ---------- moving around ----------
const page = () => { const at = { "#play": "play", "#stats": "stats", "#how-to-play": "how" }[location.hash] || "home"; return at === "home" && window.PORTAL ? (g ? "play" : "roles") : at === "play" && !g ? "roles" : at; };
function paint(k) { const R = ROLES[k], s = document.body.style; for (const v of ["deep", "mid", "accent", "bright"]) s.setProperty("--" + v, R[v]); document.querySelector("meta[name=theme-color]").content = R.deep; }
// Changes only the parts of the page that are different, so buying never makes the screen flash
function patch(old, now) {
  if (old.nodeType !== now.nodeType || old.nodeName !== now.nodeName || (old.dataset?.key || "") !== (now.dataset?.key || "")) return old.replaceWith(now);
  if (old.nodeType === 3) { if (old.data !== now.data) old.data = now.data; return; }
  for (const a of [...old.attributes]) if (!now.hasAttribute(a.name) && !(old.nodeName === "svg" && /viewBox|style/.test(a.name))) old.removeAttribute(a.name);
  for (const a of now.attributes) if (old.getAttribute(a.name) !== a.value) old.setAttribute(a.name, a.value);
  if (old.nodeName === "INPUT") old.value = now.getAttribute("value");
  if (old.nodeName === "svg") return;   // the charts draw themselves
  const A = [...old.childNodes], B = [...now.childNodes], keyed = new Map(A.filter((n) => n.dataset?.key).map((n) => [n.dataset.key, n]));
  B.forEach((b, i) => { const same = b.dataset?.key && keyed.get(b.dataset.key), a = same || old.childNodes[i]; if (same && old.childNodes[i] !== same) old.insertBefore(same, old.childNodes[i] || null); a ? patch(a, b) : old.append(b); });
  while (old.childNodes.length > B.length) old.lastChild.remove();
}
function playNow() {
  const html = play(), root = app.firstElementChild; if (!root?.classList.contains("game")) { app.innerHTML = `<div class="game">${html}</div>`; return charts(); }
  const now = document.createElement("div"); now.className = "game"; now.innerHTML = html; patch(root, now); charts();
}
function draw() {
  store(KEY, g); record(); meet(); racing++;
  const at = page(), box = app.querySelector(".panel>.in"), keep = box && lastSide === at + side ? box.scrollTop : 0, a = (h, t) => `<a href="#${h}" ${location.hash === "#" + h ? 'aria-current="page"' : ""}>${t}</a>`;
  paint(at === "roles" ? role : g ? g.job : role);
  nav.innerHTML = (at === "play" && g && !fees ? `<button data-act="history" ${looking ? 'aria-current="page"' : ""}>History</button>` : "") + a("how-to-play", "How it works") + a("stats", "Stats");
  at === "stats" ? stats() : at === "how" ? how() : at === "home" ? home() : at === "roles" ? roles() : looking ? historyScreen() : g.over ? end() : fees ? setup() : playNow();
  const p = app.querySelector(".panel>.in"); if (p) p.scrollTop = keep; lastSide = at + side;
  document.documentElement.style.overflow = app.querySelector(".panel.open") ? "hidden" : "";
}
let menu = false, more = false, deep = false;   // more, deep = folds you opened
let spot = 0;   // where you were in the game before opening another page
const same = (el) => { const d = el.dataset; return Object.keys(d).length ? el.tagName.toLowerCase() + Object.entries(d).map(([k, v]) => `[data-${k}=${JSON.stringify(v)}]`).join("") : null; };
function redraw() { const el = document.activeElement, box = el?.closest?.(".panel") ? ".panel " : "", s = el && app.contains(el) && same(el), y = scrollY, chips = app.querySelector(".roles")?.scrollLeft; draw(); scrollTo(0, y); if (chips) app.querySelector(".roles").scrollLeft = chips; if (s) app.querySelector(box + s)?.focus({ preventScroll: true }); }
function act(fn, name) { const before = JSON.stringify(g), done = fn(); if (done) undo.push(before); redraw(); if (done && name) react(name); }
// Digging and reading a trial tell you something you can't unlearn, so undo keeps them
function jobDo(fn, args) {
  if (fn !== "dig" && fn !== "study") return act(() => E[fn](g, ...args));
  if (E[fn](g, ...args)) undo = undo.map((t) => { const h = JSON.parse(t); h.digs = g.digs; h.study = g.study; E.research(h); return JSON.stringify(h); }); redraw();
}
// The buy reaction: the bar gives one soft pulse
function react(n) { if (still()) return; for (const p of app.querySelectorAll(`[data-pill="${CSS.escape(n)}"]`)) { p.getAnimations().forEach((a) => a.id === "buy" && a.cancel()); p.animate([{ boxShadow: "0 0 0 0 color-mix(in srgb,var(--accent) 45%,transparent)" }, { boxShadow: "0 0 0 7px color-mix(in srgb,var(--accent) 0%,transparent)" }], { duration: 420, easing: "ease-out", id: "buy" }); } }
function go(hash) { location.hash === "#" + hash ? landed() : (location.hash = hash); }
function clean() { undo = []; side = looking = fees = null; menu = false; asking = false; spot = 0; tab = "invest"; }
function begin(k) { g = E.newGame(Math.floor(Math.random() * 2 ** 31), k, load(SEEN) || []); clean(); store(KEY, g); go("play"); }
function fresh() { if (g) role = g.job; g = null; clean(); store(KEY, null); go("play"); }
function landed() { draw(); scrollTo(0, page() === "play" ? spot : 0); }
function look(s) {
  const key = inList(s) ? s : side, spotOf = () => inList(key) && app.querySelector(`.grp [data-side="${CSS.escape(key)}"]`)?.getBoundingClientRect().top, was = spotOf();
  side = s; if (inList(s)) { tab = "invest"; } redraw();
  if (inList(key)) {   // keep what you tapped where it is, then make room for what opened under it
    const now = spotOf(); if (typeof was === "number" && typeof now === "number") scrollBy(0, now - was);
    const box = s && app.querySelector(".unfold")?.getBoundingClientRect(), top = spotOf(), low = innerHeight - (narrow() ? 96 : 16), by = box ? (top < 0 ? top - 16 : Math.min(box.bottom - low, top - 16)) : 0;
    if (box && (by > 0 || top < 0)) scrollBy({ top: by, behavior: still() ? "auto" : "smooth" }); return;
  }
  const p = app.querySelector(".panel>.in"); if (p) p.scrollTop = 0; if (narrow()) app.querySelector(".phead button")?.focus({ preventScroll: true }); }

const pickMenu = (fn) => { menu = false; act(fn); };
const ACT = {
  roles: fresh, restart: fresh, start: () => begin(role), skip: () => { begin(role); E.skipAhead(g); clean(); ACT.setup(); }, game: () => go("play"), stats: () => go("stats"),
  next: () => { const was = E.netWorth(g); E.endTurn(g); undo = []; asking = false; side = null; menu = false; draw(); scrollTo({ top: 0, behavior: "auto" }); if (!g.over) countUp(was, E.netWorth(g)); },
  onward: () => { E.keepGoing(g); clean(); draw(); scrollTo(0, 0); },
  undo: () => { g = JSON.parse(undo.pop()); redraw(); }, close: () => look(null),
  cash: () => act(() => E.investCash(g)), menu: () => { menu = !menu; redraw(); }, calls: () => act(() => E.followCalls(g)), auto: () => act(() => E.setAuto(g, !g.auto)), even: () => pickMenu(() => E.evenOut(g)), clear: () => pickMenu(() => E.clearAll(g)), market: () => pickMenu(() => { E.clearAll(g); return E.setWeight(g, E.INDEX, 1); }), repup: () => act(() => E.fileReport(g, document.getElementById("rep").value, true)), repdown: () => act(() => E.fileReport(g, document.getElementById("rep").value, false)),
  setup: () => { fees = { yearly: 0.02, profit: 0.2, share: 0.5 }; draw(); scrollTo(0, 0); }, notyet: () => { fees = null; draw(); scrollTo(0, 0); }, open: () => { E.openFund(g, fees.yearly, fees.profit, fees.share); clean(); draw(); scrollTo(0, 0); },
  history: () => { if (looking) return; spot = scrollY; looking = true; turnPicked = g.over ? g.path.length - 1 : g.turn; draw(); scrollTo(0, 0); }, back: () => { looking = null; draw(); scrollTo(0, spot); },
  ask: () => { asking = "restart"; redraw(); }, askretire: () => { asking = "retire"; redraw(); }, keep: () => { asking = false; redraw(); }, retire: () => { E.retire(g); clean(); draw(); scrollTo(0, 0); },
};
// Drag the bar to set an amount. The bar follows your finger exactly, and the amount moves in steps of 1%.
app.addEventListener("pointerdown", (e) => {
  const el = e.target.closest("[data-pill]"); if (!el || e.button || slide || !g || g.over) return;
  const n = el.dataset.pill, max = g.fund ? E.limit(n) : 1, min = g.fund ? -max : 0, w0 = E.weight(g, n), before = JSON.stringify(g), wide = el.getBoundingClientRect(), touch = e.pointerType !== "mouse", x0 = e.clientX;
  const top = g.fund ? Math.max(w0, E.most(g, n, 1)) : Math.min(1, w0 + Math.max(0, g.cash) / Math.max(1, E.investable(g))), low = g.fund ? Math.min(w0, -E.most(g, n, -1)) : 0;
  let from = null, next = 0, now = w0, last = x0;
  const show = () => {   // once a frame
    next = 0; let at = touch ? w0 + (last - from) / wide.width * (max - min) : min + (last - wide.left) / wide.width * (max - min);
    at = Math.max(low, Math.min(top, at)); if (min < 0 && Math.abs(at) < 0.015 * max / 0.4) at = 0; slide.at = at;
    const w = Math.round(at * 100) / 100;
    if (w !== now) { if (!g.fund) g = JSON.parse(before); E.setWeight(g, n, w); now = w; redraw(); }
    for (const p of app.querySelectorAll(`[data-pill="${CSS.escape(n)}"]`)) { p.classList.add("drag"); p.style.cssText = fill(at, max); }
  };
  const begin = () => { from = last; slide = { n, at: w0 }; try { el.setPointerCapture(e.pointerId); } catch {} };
  const move = (ev) => { if (ev.pointerId !== e.pointerId) return; last = ev.clientX; if (!slide) { if (Math.abs(last - x0) < 5) return; begin(); } if (!next) next = requestAnimationFrame(show); };
  const stop = (ev) => { if (ev.pointerId !== e.pointerId) return; removeEventListener("pointermove", move); removeEventListener("pointerup", stop); removeEventListener("pointercancel", stop); if (!slide) return; if (next) { cancelAnimationFrame(next); show(); } slide = null; if (JSON.stringify(g) !== before) undo.push(before); redraw(); };
  addEventListener("pointermove", move); addEventListener("pointerup", stop); addEventListener("pointercancel", stop);
  if (!touch) { begin(); next = requestAnimationFrame(show); }   // a finger might be scrolling, so wait until it moves sideways
});
app.addEventListener("keydown", (e) => { const n = e.target.dataset?.pill, by = { ArrowRight: 0.01, ArrowUp: 0.01, ArrowLeft: -0.01, ArrowDown: -0.01, PageUp: 0.1, PageDown: -0.1 }[e.key]; if (!n || !by) return; e.preventDefault(); act(() => E.setWeight(g, n, E.weight(g, n) + by)); });
let held = null, holdDone = false;   // press and hold + or - to keep going
const stepOnce = (n, by) => { const w = E.weight(g, n); return E.setWeight(g, n, Math.round((w + by) * 20) / 20) || E.setWeight(g, n, w + by); };
document.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (menu && !e.target.closest(".short")) { menu = false; if (!b) return redraw(); } if (!b || b.disabled) return; const d = b.dataset;
  if (d.role) { role = d.role; page() === "roles" ? (redraw(), innerWidth <= 700 || scrollTo(0, 0)) : g && !g.over ? go("play") : go("play"); }
  else if (d.side) look(side === d.side && (inList(d.side) ? !!b.closest(".co,.grp") && !b.closest(".unfold") : !narrow()) ? null : d.side);
  else if (d.tab) { tab = d.tab; asking = menu = false; redraw(); }
  else if (d.step) { if (holdDone) { holdDone = false; return; } act(() => stepOnce(d.n, +d.step), d.n); }
  else if (d.set !== undefined) act(() => E.setWeight(g, d.n, +d.set), d.n);
  else if (d.job) jobDo(d.job, JSON.parse(d.args));
  else if (d.rent) act(() => E.setRent(g, +d.id, d.rent)); else if (d.do) act(() => E[d.do](g, +d.id));
  else if (d.focus) act(() => E.setFocus(g, d.focus)); else if (d.cover) act(() => E.setCover(g, d.cover)); else if (d.hire) act(() => E.hire(g, d.hire, +d.by));
  else if (d.home) act(() => E.buyHome(g, +d.home)); else if (d.move) act(() => E.moveMoney(g, +d.move));
  else if (d.fee) { fees[d.fee] = +d.v; redraw(); }
  else if (d.turn) { turnPicked = +d.turn; historyTurn(); charts(); if (b.classList.contains("move") && narrow()) document.getElementById("turn").scrollIntoView({ block: "center" }); }
  else ACT[d.act]?.();
});
app.addEventListener("pointerdown", (e) => {
  const b = e.target.closest("[data-step]"); if (!b || b.disabled) return; holdDone = false;
  const { n, step } = b.dataset, inPanel = !!b.closest(".panel"), before = JSON.stringify(g); let went = false;
  held = setTimeout(function more() { if (!stepOnce(n, +step)) return stop(); if (!went) undo.push(before); went = holdDone = true; redraw(); react(n); held = setTimeout(more, 130); }, 420);
  const stop = () => { clearTimeout(held); if (went) setTimeout(() => { holdDone = false; }, 60); removeEventListener("pointerup", stop); removeEventListener("pointercancel", stop); }; addEventListener("pointerup", stop); addEventListener("pointercancel", stop);
});
app.addEventListener("contextmenu", (e) => { if (e.target.closest("[data-step]")) e.preventDefault(); });
app.addEventListener("change", (e) => { const r = e.target; if (r.id === "rep") repOn = r.value; });
app.addEventListener("toggle", (e) => { if (e.target.id === "more") more = e.target.open; if (e.target.id === "deep") { deep = e.target.open; if (deep) drawSide(); } }, true);
addEventListener("keydown", (e) => { if (page() !== "play" || !g || !side || looking) return; if (e.key === "Escape") { const was = side; ACT.close(); if (inList(was)) app.querySelector(`.grp [data-side="${CSS.escape(was)}"]`)?.focus({ preventScroll: true }); } });
let wasNarrow = narrow(); addEventListener("resize", () => { if (page() === "play" && wasNarrow !== narrow()) redraw(); else { charts();} wasNarrow = narrow(); });
document.addEventListener("click", (e) => { const a = e.target.closest('a[href^="#"]'); if (!a) return; if (page() === "play" && !looking) spot = scrollY; looking = null; if (a.hash === location.hash || (a.getAttribute("href") === "#" && !location.hash)) { e.preventDefault(); landed(); } });
addEventListener("hashchange", landed);
function boot(data) { document.querySelector(".home").innerHTML = logo() + "<span>Race to a billion</span>"; g = data?.g ?? load(KEY); if (![5, 6].includes(g?.v)) g = null; if (g) { g.avoid = g.avoid || []; if (!g.over) E.shuffleHistory(g, E.RULES.turns + E.RULES.warmup + 1); tab = data?.tab || "invest"; } draw(); }
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ g, tab })); hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
