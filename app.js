{
const $ = s => document.querySelector(s), PREVIEW = document.documentElement.hasAttribute('data-preview');
const h = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const today = () => Core.iso(new Date()), thisMonth = () => today().slice(0, 7);
const CURRENCIES = 'EUR BRL USD GBP CHF CAD AUD JPY SEK NOK DKK PLN CZK HUF RON TRY MXN INR CNY KRW ZAR NZD SGD HKD THB IDR ILS MYR PHP ISK'.split(' ');
const CATS = [['groceries', 'Groceries', '🛒', '#00b894'], ['eating', 'Eating out', '🍽️', '#f47230'], ['home', 'Home and bills', '🏠', '#257de0'], ['transport', 'Transport', '🚌', '#f2a600'], ['health', 'Health', '💊', '#ec4647'], ['shopping', 'Shopping', '🛍️', '#ee7fac'], ['fun', 'Fun and subscriptions', '🎬', '#6a4ce2'], ['travel', 'Travel', '✈️', '#338ced'], ['education', 'Education', '📚', '#008a17'], ['family', 'Family and pets', '🧡', '#e76624'], ['fees', 'Fees and insurance', '🧾', '#77848a'], ['other', 'Other', '📦', '#77848a'], ['salary', 'Salary', '💼', '#008a17', 1], ['otherin', 'Other income', '➕', '#00b894', 1]];
const COLORS = ['#00b894', '#f47230', '#257de0', '#f2a600', '#ec4647', '#ee7fac', '#6a4ce2', '#008a17', '#77848a'];
const ICON = { home: 'M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-7H9v7H4a1 1 0 01-1-1z', list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01', plan: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01', chart: 'M4 20V11M10 20V4M16 20v-7M22 20H2', plus: 'M12 5v14M5 12h14', gear: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 9.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM8 19.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z', x: 'M6 6l12 12M18 6L6 18', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', bad: 'M12 3L2 20h20zM12 10v4M12 17h.01', warn: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v6M12 16.5h.01', good: 'M12 21a9 9 0 100-18 9 9 0 000 18zM8 12.5l3 3 5-6', info: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9V15h7v-1.1A6 6 0 0012 3z' };
const ic = (n, s = 24) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
const ui = { tab: 'home', month: thisMonth(), plan: 'limits', q: '', kind: '', cat: '', cur: '', shown: 100, per: '', bal: '30', range: today().slice(0, 4), icat: '*', imonth: thisMonth() };
let last = today();

// ---------- data shortcuts
const S = () => Store.get('settings');
const setS = o => Store.put({ ...S(), ...o });
const txs = () => Store.list('tx'), cats = () => Store.list('cat').sort((a, b) => a.order - b.order);
const cat = id => Store.get(id) || { id: 'other', name: 'Other', icon: '📦', color: '#77848a' };
const fmt = (v, c = S().main, o = {}) => new Intl.NumberFormat('en-IE', { style: 'currency', currency: c, ...o }).format(Math.abs(v) < .005 ? 0 : v);
const fmt0 = (v, c) => fmt(v, c, { maximumFractionDigits: 0, minimumFractionDigits: 0 });
const minorFmt = (a, c) => fmt(Core.major(a, c), c);
const plain = (a, c) => a == null ? '' : String(Core.major(a, c));
const day = (d, o = { weekday: 'short', day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat('en-GB', d.slice(0, 4) !== today().slice(0, 4) ? { ...o, year: 'numeric' } : o).format(Core.parse(d));
const mon = (m, o = { month: 'long', year: 'numeric' }) => new Intl.DateTimeFormat('en-GB', o).format(Core.parse(m));
const tags = s => (s || '').match(/#[\p{L}\p{N}_-]+/gu) || [];
const badge = c => `<span class="cat" style="--c:${h(c.color)}">${h(c.icon)}</span>`;
const seg = (act, opts, cur, label) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div>`;
const opts = (list, cur) => list.map(([v, t]) => `<option value="${h(v)}"${String(v) === String(cur) ? ' selected' : ''}>${h(t)}</option>`).join('');
const catOpts = (kind, cur, all) => opts([...(all ? [['*', all]] : []), ...cats().filter(c => !kind || c.kind === kind).map(c => [c.id, `${c.icon} ${c.name}`])], cur);

// ---------- exchange rates (European Central Bank data through frankfurter.dev; only currency codes are sent)
async function fetchRates(date, base, list) {
  if (PREVIEW || !list.length) return null;
  try {
    const r = await fetch(`https://api.frankfurter.dev/v1/${date}?base=${base}&symbols=${list}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null; const j = await r.json(); return j.rates && Object.keys(j.rates).length ? j.rates : null;
  } catch { return null; }
}
async function refreshRates(force) {
  const s = S(), list = s.currencies.filter(c => c !== s.main);
  if (!force && s.rateDay === today() && list.every(c => s.rates[c])) return true;
  const r = await fetchRates('latest', s.main, list), now = S();
  if (!r || now.main !== s.main) return false;
  setS({ rates: { ...now.rates, ...r }, rateDay: today() }); render(); return true;
}
// Past expenses first get the current rate, then the real rate of their day once the phone is online.
let fixing = false;
async function fixPastRates() {
  if (fixing || PREVIEW) return; fixing = true;
  const main = S().main, days = new Map();
  txs().filter(t => t.fx?.est && t.fx.to === main).forEach(t => days.set(t.date, [...(days.get(t.date) || []), t]));
  for (const [d, l] of [...days].slice(0, 60)) {
    const r = await fetchRates(d >= today() ? 'latest' : d, main, [...new Set(l.map(t => t.currency))]); if (!r) break;
    if (S().main !== main) break;
    Store.putMany(l.map(t => Store.get(t.id)).filter(t => t && !t.deleted && t.fx?.est && t.date === d && r[t.currency]).map(t => ({ ...t, fx: { to: main, per: r[t.currency] } })));
  }
  fixing = false; if (days.size) render();
}
const fxFor = (c, date) => { const s = S(); return c === s.main || !s.rates[c] ? null : { to: s.main, per: s.rates[c], ...(date === today() && s.rateDay === date ? {} : { est: true }) }; };
function runRecurring() {
  const out = Store.list('rec').flatMap(r => { const due = Core.dueRecurring(r, today(), Store.has); if (due.length) Store.put({ ...r, last: due.at(-1).date }); return due; });
  if (out.length) Store.putMany(out.map(t => withAcc({ ...t, fx: fxFor(t.currency, t.date) })));
}

// ---------- charts
const width = () => Math.min(innerWidth, 620) - 40;
const nice = v => { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find(k => k * p >= v) * p; };
const short = v => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
const accounts = () => Store.list('account').sort((a, b) => a.createdAt - b.createdAt), moves = () => Store.list('transfer');
const days = (a, until = today()) => Core.balances(a, accounts(), txs(), moves(), S(), until), balNow = a => days(a).at(-1)?.bal ?? 0;
const accFor = c => (accounts().find(a => a.currency === c) || accounts()[0])?.id;
const accFx = (id, c) => { const a = Store.get(id), s = S(); return a?.type === 'account' && a.currency !== c && a.currency !== s.main && s.rates[a.currency] ? { cur: a.currency, to: s.main, per: s.rates[a.currency] } : null; };
const withAcc = (t, id = t.accId || accFor(t.currency)) => id ? { ...t, accId: id, accFx: accFx(id, t.currency) } : t;
const accOpts = (cur, none) => opts([...accounts().map(a => [a.id, `${a.name} (${a.currency})`]), ...(none ? [['none', none]] : [])], cur);
function balanceChart(d, cur) { // one line, day by day
  const W = width(), L = 58, B = 128, v = d.map(x => x.bal), lo0 = Math.min(...v), hi0 = Math.max(...v), step = nice(Math.max(hi0 - lo0, Math.abs(hi0) * .02, 2) / 2), lo = Math.floor(lo0 / step) * step, n = Math.max(1, Math.ceil((hi0 - lo) / step - 1e-9)), hi = lo + n * step;
  const X = i => L + 6 + (d.length > 1 ? i * (W - L - 14) / (d.length - 1) : 0), Y = x => B - (x - lo) / (hi - lo) * 112, bw = (W - L) / d.length, dl = x => day(x, { day: 'numeric', month: 'short' });
  return `<svg width="${W}" height="156" viewBox="0 0 ${W} 156" role="img" aria-label="Balance from ${fmt(v[0], cur)} on ${dl(d[0].date)} to ${fmt(v.at(-1), cur)} on ${dl(d.at(-1).date)}">${Array.from({ length: n + 1 }, (_, i) => lo + i * step).map(t => `<path d="M${L} ${Y(t)}H${W}" stroke="var(--line)"/><text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end">${Math.abs(hi) >= 1e5 ? short(t) : new Intl.NumberFormat('en', { maximumFractionDigits: 0 }).format(t)}</text>`).join('')}<path d="${v.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x).toFixed(1)}`).join('')}" fill="none" stroke="var(--brand)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(v.length - 1)}" cy="${Y(v.at(-1))}" r="5" fill="var(--brand)" stroke="var(--bg)" stroke-width="2"/><text x="${L}" y="150">${dl(d[0].date)}</text><text x="${W}" y="150" text-anchor="end">${dl(d.at(-1).date)}</text>${d.map((x, i) => `<rect x="${X(i) - bw / 2}" y="0" width="${bw}" height="136" fill="transparent" data-tip="${h(`${day(x.date)}\n${fmt(x.bal, cur)}`)}"/>`).join('')}</svg>`;
}
const RANGES = [['30', '30 days'], ['90', '3 months'], ['365', '1 year']];
function balanceBlock(ym) {
  const A = accounts(), s = S();
  if (!A.length) return ym === thisMonth() ? `<section class="block"><h2>Bank balance</h2>${sayCard({ tone: 'info', title: 'Add your current balance', text: 'Then watch it move with every entry, in each currency.', go: 'account' })}</section>` : '';
  const cur = ym === thisMonth(), end = cur ? today() : `${ym}-${Core.daysIn(ym)}`, all = Core.totalSeries(A, txs(), moves(), s, end); if (!all.length) return '';
  const d = all.slice(-ui.bal), was = all.findLast(x => x.date < ym + '-01'), diff = was && all.at(-1).bal - was.bal, mixed = A.some(a => a.currency !== s.main);
  return `<section class="block"><div class="row between"><h2>Bank balance</h2>${A.length > 1 ? '<button class="link" data-act="transfer">Move money</button>' : ''}</div><div class="num total" id="total">${fmt(all.at(-1).bal)}</div><p class="soft">${cur ? '' : `On ${day(end, { day: 'numeric', month: 'long' })}. `}${was ? `${fmt(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than at the start of ${mon(ym, { month: 'long' })}` : `Counting since ${day(all[0].date, { day: 'numeric', month: 'long' })}`}${mixed && A.length > 1 ? `, all in ${s.main} at the current rate` : ''}</p>
    ${d.length > 1 ? `<div class="flip">${seg('bal', RANGES, ui.bal, 'Period')}</div>${balanceChart(d, s.main)}` : '<p class="soft" style="margin-top:8px">Your line starts today and grows day by day.</p>'}
    ${A.map(a => { const b = days(a, end).at(-1); return `<button class="item" data-act="account" data-v="${h(a.id)}"><span class="cat" style="--c:#257de0">🏦</span><span class="grow"><b>${h(a.name)}</b><small>${a.currency}</small></span><span class="amt num"><b${b?.bal < 0 ? ' style="color:var(--badink)"' : ''}>${b ? fmt(b.bal, a.currency) : '–'}</b>${b && a.currency !== s.main ? `<small>${fmt(Core.conv(b.bal, a.currency, s) ?? 0)}</small>` : ''}</span></button>`; }).join('')}<button class="link" data-act="account">Add an account</button></section>`;
}
function monthChart(ym) { // six months side by side; tap one to open it
  const T = txs(), s = S(), now = thisMonth(), end = ym > Core.addMonths(now, -6) ? now : Core.addMonths(ym, 2), W = width(), bw = W / 6;
  const d = Array.from({ length: 6 }, (_, i) => { const k = Core.addMonths(end, i - 5); return { k, v: Core.spent(T, s, k) }; }), max = Math.max(1, ...d.map(x => x.v));
  return `<svg width="${W}" height="172" viewBox="0 0 ${W} 172" role="group" aria-label="Spending in six months"><path d="M0 136H${W}" stroke="#ffffff40"/>${d.map((x, i) => {
    const on = x.k === ym, hh = x.v / max * 106, r = Math.min(6, hh), X = i * bw + bw / 2 - 17, st = on ? ' style="fill:#fff;font-weight:700"' : '', yr = x.k.endsWith('-01') || !i;
    return `${hh > .5 ? `<path d="M${X} 136v${-(hh - r)}q0 ${-r} ${r} ${-r}h${34 - 2 * r}q${r} 0 ${r} ${r}v${hh - r}z" fill="${on ? '#f47230' : '#5f8f8a'}"/>` : ''}<text x="${X + 17}" y="${128 - hh}" text-anchor="middle"${st}>${x.v ? short(x.v) : ''}</text><text x="${X + 17}" y="153" text-anchor="middle"${st}>${mon(x.k, { month: 'short' })}</text>${yr ? `<text x="${X + 17}" y="169" text-anchor="middle">${x.k.slice(0, 4)}</text>` : ''}<rect x="${i * bw}" width="${bw}" height="172" fill="transparent" data-act="openMonth" data-v="${x.k}" tabindex="0" role="button" aria-label="${mon(x.k)}, ${fmt(x.v)}"/>`;
  }).join('')}</svg>`;
}
function lineChart(ym) {
  const T = txs(), s = S(), W = width(), L = 38, n = Core.daysIn(ym), now = ym === thisMonth() ? +today().slice(8) : n;
  const a = Core.cumulative(T, s, ym, now), b = Core.cumulative(T, s, Core.addMonths(ym, -1)), max = nice(Math.max(1, ...a, ...b));
  const X = i => L + 4 + i * (W - L - 12) / (n - 1), Y = v => 136 - v / max * 122, path = d => d.slice(0, n).map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const hits = Array.from({ length: n }, (_, i) => `<rect x="${X(i) - W / n / 2}" y="0" width="${W / n}" height="142" fill="transparent" data-tip="${h(`Day ${i + 1}${i < a.length ? `\n${mon(ym, { month: 'long' })} ${fmt(a[i])}` : ''}${i < b.length ? `\nMonth before ${fmt(b[i])}` : ''}`)}"/>`).join('');
  return `<svg width="${W}" height="172" viewBox="0 0 ${W} 172" role="img" aria-label="Spending added up day by day, ${fmt(a.at(-1) || 0)} in ${mon(ym)}">${[0, .5, 1].map(f => `<path d="M${L} ${Y(max * f)}H${W}" stroke="#ffffff2e"/><text x="${L - 6}" y="${Y(max * f) + 4}" text-anchor="end">${short(max * f)}</text>`).join('')}<path d="${path(b)}" fill="none" stroke="#8fb3ae" stroke-width="2" stroke-linejoin="round"/><path d="${path(a)}" fill="none" stroke="#f47230" stroke-width="3" stroke-linejoin="round"/><circle cx="${X(a.length - 1)}" cy="${Y(a.at(-1))}" r="5" fill="#f47230" stroke="#0f3d3e" stroke-width="2"/><text x="${X(0)}" y="158">Day 1</text><text x="${X(14)}" y="158" text-anchor="middle">15</text><text x="${W}" y="158" text-anchor="end">${n}</text>${hits}</svg>`;
}
function bars(data, o) { // data: [{k,label,v:[..],tip}], one or two series
  const W = width() - 32, H = 200, max = nice(Math.max(1, ...data.flatMap(d => d.v))), L = 42, bw = (W - L) / data.length, k = data[0].v.length, w = Math.min(24, (bw - 4 - 2 * (k - 1)) / k), base = 170, Y = v => v / max * 152, every = Math.ceil(data.length / Math.floor((W - L) / 34));
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="${h(o.label)}">${[0, .5, 1].map(f => `<path d="M${L} ${base - f * 152}H${W}" stroke="var(--line)"/><text x="${L - 6}" y="${base - f * 152 + 4}" text-anchor="end">${short(max * f)}</text>`).join('')}${data.map((d, i) => {
    const x = L + i * bw + (bw - k * w - 2 * (k - 1)) / 2;
    return d.v.map((v, j) => { const hh = Y(Math.max(0, v)), r = Math.min(4, hh, w / 2), xx = x + j * (w + 2); return hh > .3 ? `<path d="M${xx} ${base}v${-(hh - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${hh - r}z" fill="${o.colors[j]}" opacity="${o.sel && o.sel !== d.k ? .45 : 1}"/>` : ''; }).join('') +
      ((data.length - 1 - i) % every ? '' : `<text x="${L + i * bw + bw / 2}" y="190" text-anchor="middle"${o.sel === d.k ? ' style="font-weight:700;fill:var(--ink)"' : ''}>${h(d.label)}</text>`) +
      `<rect x="${L + i * bw}" y="0" width="${bw}" height="${H}" fill="transparent" data-tip="${h(d.tip)}"${o.act ? ` data-act="${o.act}" data-v="${d.k}" tabindex="0" role="button" aria-label="${h(d.tip)}"` : ''}/>`;
  }).join('')}</svg>`;
}

// ---------- screens
const txRow = t => {
  const c = cat(t.catId), s = S(), sg = t.kind === 'income' ? '+' : '';
  return `<button class="item" data-act="edit" data-v="${h(t.id)}">${badge(c)}<span class="grow"><b>${h(t.desc || c.name)}</b><small>${t.auto ? '<span class="badge">Check category</span> ' : ''}${h(c.name)}${t.recId ? ', repeats' : ''}${t.note ? ' · ' + h(t.note) : ''}</small></span><span class="amt num ${sg && 'plus'}"><b>${sg}${minorFmt(t.amount, t.currency)}</b>${t.currency !== s.main ? `<small>${fmt(Core.value(t, s))}</small>` : ''}</span></button>`;
};
const sayCard = i => `<${i.go ? 'button' : 'div'} class="card say t-${i.tone}" ${i.go ? `data-act="go" data-v="${h(i.go)}"` : ''}>${ic(i.tone)}<span class="grow"><h3>${h(i.title)}</h3><p>${h(i.text)}</p></span></${i.go ? 'button' : 'div'}>`;
const limits = () => Store.list('limit').sort((a, b) => (b.catId === '*') - (a.catId === '*'));
const allInsights = () => [...accounts().map(a => [a, balNow(a)]).filter(x => x[1] < 0 && x[0].points.at(-1).amount >= 0).map(([a, b]) => ({ tone: 'bad', title: `${a.name} is below zero`, text: `${fmt(b, a.currency)} according to your entries.`, go: 'acc:' + a.id })), ...Core.insights({ txs: txs(), cats: cats(), limits: limits(), goals: Store.list('goal'), contribs: Store.list('contrib'), recs: Store.list('rec') }, S(), today(), fmt)];
function limitCard(l, ym) {
  const s = Core.limitStatus(l, txs(), S(), ym, today()), c = l.catId === '*' ? { name: 'All spending', icon: '💶', color: '#0c6b66' } : cat(l.catId);
  return `<button class="bar ${s.state}" data-act="limit" data-v="${h(l.id)}">${badge(c)}<span><b>${h(c.name)}</b><span class="meter" style="display:block"><i style="width:${Math.min(100, s.pct * 100)}%"></i></span><small>${s.state === 'over' ? `<span style="color:var(--badink)">Over by ${fmt(-s.left)}</span>` : `${fmt(s.left)} left${s.hit ? `, may run out around day ${s.hit}` : ''}`}</small></span><span class="num" style="text-align:right"><b>${fmt0(s.spent)}</b><small style="display:block">of ${fmt0(s.limit)}</small></span></button>`;
}
const monthNav = extra => `<div class="row between"><button class="icon" data-act="month" data-v="-1" aria-label="Month before">${ic('left')}</button><button class="month" data-act="pick" data-v="month">${mon(ui.month)} <span aria-hidden="true">▾</span></button><button class="icon" data-act="month" data-v="1" aria-label="Next month"${ui.month >= thisMonth() ? ' disabled' : ''}>${ic('right')}</button>${extra || ''}</div>${ui.month < thisMonth() ? `<button class="link now" data-act="openMonth" data-v="${thisMonth()}">Back to ${mon(thisMonth())}</button>` : ''}`;
const SCREENS = {
  home() {
    const m = ui.month, T = txs(), s = S(), cur = m === thisMonth(), spent = Core.spent(T, s, m), inc = Core.sum(T, s, t => t.kind === 'income' && t.date.startsWith(m));
    const pm = Core.addMonths(m, -1), d = cur ? +today().slice(8) : 31, before = Core.sum(T, s, t => t.kind === 'expense' && t.date.startsWith(pm) && +t.date.slice(8) <= d), diff = spent - before;
    const recent = T.filter(t => t.date.startsWith(m)).sort(newest).slice(0, 5), top = cur ? allInsights().slice(0, 2) : [], lim = limits().map(l => [l, l.catId === '*' ? Infinity : Core.limitStatus(l, T, s, m, today()).pct]).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const missing = s.currencies.filter(c => c !== s.main && !s.rates[c]), count = T.filter(t => t.auto).length, stale = !PREVIEW && T.length >= 20 && Date.now() - (s.backupAt || 0) > 30 * 864e5;
    return `<div class="hero">${monthNav(`<button class="icon" data-act="settings" aria-label="Settings">${ic('gear')}</button>`)}
      <small>Spent ${cur ? 'so far' : 'in total'}</small><div class="big" id="spent">${fmt(spent)}</div>
      <p class="soft">${before ? `${fmt(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${cur ? 'by this day last month' : 'the month before'}` : 'Your first expenses will draw a line here'}</p><div class="flip">${seg('chart', [['months', 'By month'], ['days', 'Day by day']], s.chart || 'months', 'Chart')}</div>${s.chart === 'days' ? `${lineChart(m)}<div class="key soft"><span><i style="background:#f47230"></i>${mon(m, { month: 'long' })}</span><span><i style="background:#8fb3ae"></i>${mon(pm, { month: 'long' })}</span></div>` : monthChart(m)}
      <div class="pair"><div><small>Income</small><b class="num">${fmt(inc)}</b></div><div><small>${inc - spent >= 0 ? 'Kept' : 'Overspent'}</small><b class="num">${fmt(Math.abs(inc - spent))}</b></div></div></div>
      ${missing.length ? `<div class="pad">${sayCard({ tone: 'warn', title: `Set a rate for ${missing.join(', ')}`, text: 'The current rate could not be downloaded. Type it in, or try again online.', go: 'rates' })}</div>` : ''}
      ${count ? `<div class="pad">${sayCard({ tone: 'info', title: `${count} imported ${count > 1 ? 'entries need' : 'entry needs'} a quick check`, text: 'Confirm the suggested categories so MonetMore learns your habits.', go: 'check' })}</div>` : ''}
      ${stale ? `<div class="pad">${sayCard({ tone: 'info', title: 'Time for a backup', text: 'Your data is only on this phone. Save a copy to Files or iCloud.', go: 'backup' })}</div>` : ''}
      ${balanceBlock(m)}
      ${top.length ? `<section class="block"><h2>Worth knowing</h2>${top.map(sayCard).join('')}</section>` : ''}
      ${lim.length ? `<section class="block"><div class="row between"><h2>Limits</h2><button class="link" data-act="go" data-v="limits">See all</button></div>${lim.map(([l]) => limitCard(l, m)).join('')}</section>` : ''}
      <section class="block"><div class="row between"><h2>Latest entries</h2>${recent.length ? '<button class="link" data-act="go" data-v="activity:@${m}">See all</button>' : ''}</div>${recent.map(txRow).join('') || `<div class="empty"><h2>Nothing here yet</h2><p>Tap the orange button to add your first expense.</p></div>`}</section>`;
  },
  activity() {
    return `<header class="top art bridge"><h1>Activity</h1></header><div class="pad"><input id="q" type="search" placeholder="Search names, notes, #tags" aria-label="Search" value="${h(ui.q)}" autocomplete="off">
      <div class="chips" style="margin-top:8px">${[['', 'All'], ['expense', 'Expenses'], ['income', 'Income'], ['auto', 'To check']].map(([v, t]) => `<button class="chip" data-act="fkind" data-v="${v}" aria-pressed="${ui.kind === v}">${t}</button>`).join('')}</div>
      <button class="chip per" data-act="pick" data-v="per" aria-pressed="${!!ui.per}">${ui.per ? (ui.per.length === 4 ? ui.per : mon(ui.per)) : 'All time'} <span aria-hidden="true">▾</span></button><div class="two" style="margin-top:8px"><select id="fcat" aria-label="Category"><option value="">All categories</option>${catOpts('', ui.cat)}</select><select id="fcur" aria-label="Currency"><option value="">All currencies</option>${opts(S().currencies.map(c => [c, c]), ui.cur)}</select></div></div><div id="list" class="pad">${activityList()}</div>`;
  },
  plan() {
    const m = ui.month, cur = m === thisMonth();
    let body;
    if (ui.plan === 'limits') body = `<div style="margin-top:10px">${monthNav()}</div><p class="soft" style="text-align:center;margin-bottom:6px">${cur ? (n => n ? `${n} day${n > 1 ? 's' : ''} left` : 'Last day')(Core.daysIn(m) - +today().slice(8)) : 'How that month ended'}</p>${limits().map(l => limitCard(l, m)).join('') || `<div class="empty"><h2>No limits yet</h2><p>Choose the most you want to spend each month, in total or by category.</p></div>`}<button class="btn" data-act="limit">Add a monthly limit</button>`;
    else {
      const G = Store.list('goal'), years = [...new Set(G.filter(g => g.year).map(g => g.year))].sort((a, b) => a - b), ty = +today().slice(0, 4);
      body = [...years.filter(y => y >= ty), ...years.filter(y => y < ty).reverse()].map(y => `<section style="padding-top:22px"><h2>Goals for ${y}</h2>${G.filter(g => g.year === y).map(goalCard).join('')}</section>`).join('') +
        (G.some(g => g.gtype === 'pot') ? `<section style="padding-top:22px"><h2>Saving up for</h2>${G.filter(g => g.gtype === 'pot').map(goalCard).join('')}</section>` : '') +
        (G.length ? '' : `<div class="empty"><h2>What are you aiming for?</h2><p>Set a goal for the whole year, or save up for one thing.</p></div>`) + `<button class="btn" data-act="goal">Add a goal</button>`;
    }
    return `<header class="top art haystacks"><h1>Plan</h1></header><div class="pad">${seg('plan', [['limits', 'Monthly limits'], ['goals', 'Goals']], ui.plan, 'Plan')}${body}</div>`;
  },
  insights() {
    const T = txs(), s = S(), ty = +today().slice(0, 4), first = +T.reduce((a, t) => t.date < a ? t.date : a, today()).slice(0, 4), years = Array.from({ length: ty - first + 1 }, (_, i) => String(ty - i));
    if (!T.length) return `<header class="top art sunrise"><h1>Insights</h1></header><div class="empty"><h2>Your story starts with one entry</h2><p>Add a few expenses and this page fills with trends and tips.</p></div>`;
    if (ui.range.length === 4 && !years.includes(ui.range)) ui.range = '12';
    const all = ui.range === 'all', one = ui.range.length === 4, keys = all ? [...years].reverse().slice(-10) : one ? Array.from({ length: 12 }, (_, i) => `${ui.range}-${String(i + 1).padStart(2, '0')}`) : Array.from({ length: 12 }, (_, i) => Core.addMonths(thisMonth(), i - 11));
    if (!keys.includes(ui.imonth) && !(one && ui.imonth === ui.range)) ui.imonth = one && ui.range !== String(ty) ? ui.range : one ? thisMonth() : keys.at(-1);
    const sel = ui.imonth, full = k => k.length === 4 ? k : mon(k), lab = k => all ? k : mon(k, { month: 'short' }), total = (k, kind, c) => Core.sum(T, s, t => t.kind === kind && t.date.startsWith(k) && (!c || c === '*' || t.catId === c));
    const ev = keys.map(k => { const v = total(k, 'expense', ui.icat); return { k, label: lab(k), v: [v], tip: `${full(k)}\n${fmt(v)}` }; }), io = keys.map(k => { const a = total(k, 'income'), b = total(k, 'expense'); return { k, label: lab(k), v: [a, b], tip: `${full(k)}\nIncome ${fmt(a)}\nSpent ${fmt(b)}` }; });
    const br = Core.byCat(T, s, sel), tot = br.reduce((a, x) => a + x[1], 0), done = ev.filter(d => d.k < (all ? String(ty) : thisMonth()) && d.v[0] > 0), avg = done.length ? done.reduce((a, d) => a + d.v[0], 0) / done.length : 0;
    const cur = ui.range === String(ty), words = l => l.slice(0, 3).map(sayCard).join('') + (l.length > 3 ? `<details><summary>${l.length - 3} more</summary>${l.slice(3).map(sayCard).join('')}</details>` : '');
    const card = k => { const x = Core.summary(T, s, k, today()), pv = full(x.prev).replace(` ${ty}`, ''); return `<div class="card sum"><h2>${full(k)}${x.cur ? ' so far' : ''}</h2><div class="num big">${fmt(x.out)}</div><p class="soft">${x.before ? `${fmt(Math.abs(x.diff))} ${x.diff > 0 ? 'more' : 'less'} (${Math.round(Math.abs(x.diff) / x.before * 100)}%) than ${x.cur ? 'by this day in ' : 'in '}${pv}` : x.out ? 'Spent' : 'Nothing spent yet'}</p><div class="pair"><div><small>Income</small><b class="num">${fmt(x.inc)}</b></div><div><small>${x.kept < 0 ? 'Overspent' : `Kept${x.inc ? ` (${Math.round(x.kept / x.inc * 100)}%)` : ''}`}</small><b class="num">${fmt(Math.abs(x.kept))}</b></div></div></div>`; };
    const all0 = cur ? allInsights().filter(i => i.tag !== 'sum') : [], yearSay = one ? [...all0.filter(i => i.tag === 'year'), ...Core.yearInsights({ txs: T, cats: cats() }, s, +ui.range, today(), fmt).filter(i => i.tag !== 'sum')] : [], monthSay = all0.filter(i => i.tag !== 'year');
    const quiet = t => `<p class="soft" style="padding-top:12px">${t}</p>`, story = !one ? '' : (cur ? `<div class="pad">${card(thisMonth())}${words(monthSay) || quiet('Nothing stands out this month yet.')}</div>` : '') + `<div class="pad" style="margin-top:${cur ? 28 : 0}px">${card(ui.range)}${words(yearSay) || quiet(cur ? `${ty} is still young. Pick an earlier year above to look back.` : 'Nothing stands out in this year.')}</div>`;
    const m0 = sel.length === 7 ? sel : cur ? thisMonth() : '';
    return `<header class="top art sunrise"><h1>Insights</h1></header><div class="pad"><div class="chips" role="group" aria-label="Period">${[...years.map(y => [y, y]), ['12', 'Last 12 months'], ...(years.length > 1 ? [['all', 'All years']] : [])].map(([v, t]) => `<button class="chip" data-act="range" data-v="${v}" aria-pressed="${ui.range === v}">${t}</button>`).join('')}</div></div>${story}<div class="pad"${one ? ' style="margin-top:28px"' : ''}>
      <div class="card"><label for="icat" style="margin-top:0">Spending over time</label><select id="icat">${catOpts('expense', ui.icat, 'All spending')}</select><p style="margin:12px 0 8px"><b class="num" style="font-size:22px">${fmt(total(sel, 'expense', ui.icat))}</b> <small>in ${full(sel)}${avg ? `, usual ${all ? 'year' : 'month'} ${fmt0(avg)}` : ''}</small></p>${bars(ev, { colors: ['var(--out)'], sel: one && sel === ui.range ? '' : sel, act: 'imonth', label: 'Spending over time' })}
      <details><summary>Show as table</summary><table><tr><th>Period</th><th>Income</th><th>Spent</th></tr>${io.map(d => `<tr><td>${full(d.k)}</td><td>${fmt(d.v[0])}</td><td>${fmt(d.v[1])}</td></tr>`).join('')}</table></details></div></div>
      <section class="block"><h2>Where it went in ${full(sel)}</h2>${one && m0 ? `<div style="margin:12px 0 6px">${seg('imonth', [[m0, mon(m0, { month: 'long' })], [ui.range, `All of ${ui.range}`]], sel, 'Period')}</div>` : ''}${br.map(([id, v]) => `<button class="bar" style="--m:var(--out)" data-act="go" data-v="activity:${h(id)}@${sel}">${badge(cat(id))}<span><b>${h(cat(id).name)}</b><span class="meter" style="display:block"><i style="width:${v / br[0][1] * 100}%"></i></span></span><span class="num" style="text-align:right"><b>${fmt(v)}</b><small style="display:block">${Math.round(v / tot * 100)}%</small></span></button>`).join('') || '<p class="soft" style="padding:12px 0">No spending in this period.</p>'}</section>
      <div class="pad" style="margin-top:20px"><div class="card"><h2>Income and spending</h2><div class="key soft" style="margin:8px 0"><span><i style="background:var(--in)"></i>Income</span><span><i style="background:var(--out)"></i>Spent</span></div>${bars(io, { colors: ['var(--in)', 'var(--out)'], label: 'Income and spending' })}</div></div>`;
  }
};
const newest = (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt;
function activityList() {
  const q = ui.q.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), s = S();
  const l = txs().filter(t => t.date.startsWith(ui.per) && (!ui.kind || (ui.kind === 'auto' ? t.auto : t.kind === ui.kind)) && (!ui.cat || t.catId === ui.cat) && (!ui.cur || t.currency === ui.cur) &&
    (!q || `${t.desc} ${t.note} ${cat(t.catId).name} ${Core.major(t.amount, t.currency)}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q))).sort(newest);
  if (!l.length) return `<div class="empty"><h2>No entries found</h2><p>${txs().length ? 'Try another word or filter.' : 'Tap the orange button to add one.'}</p></div>`;
  const out = Core.sum(l, s, t => t.kind === 'expense'), inc = Core.sum(l, s, t => t.kind === 'income'); let d = '', html = `<p class="soft" style="padding-top:12px">${l.length} ${l.length > 1 ? 'entries' : 'entry'}, ${fmt(out)} spent${inc ? `, ${fmt(inc)} received` : ''}</p>`;
  for (const t of l.slice(0, ui.shown)) { if (t.date !== d) { if (d) html += '</div>'; d = t.date; html += `<h3 style="padding:18px 0 2px">${d === today() ? 'Today' : d === Core.addDays(today(), -1) ? 'Yesterday' : day(d)}</h3><div>`; } html += txRow(t); }
  return html + '</div>' + (l.length > ui.shown ? '<button class="btn alt" data-act="more">Show more</button>' : '');
}
function goalCard(g) {
  const s = Core.goalStatus(g, Store.list('contrib'), txs(), S(), today()), m = v => fmt0(v, s.currency), cap = g.gtype === 'yearCap', future = g.year > +today().slice(0, 4);
  const text = s.state === 'over' ? (cap ? `Over by ${m(-s.left)}` : `Ended ${m(s.left)} short`) : s.state === 'done' ? (cap ? 'Stayed within the goal' : 'Reached. Well done!') : cap ? `${m(s.left)} left, about ${m(s.perMonth)} a month${s.state === 'near' ? '. Spending is ahead of plan' : ''}` : g.gtype === 'pot' ? (s.late ? `Date passed, ${m(s.left)} to go` : s.perMonth ? `${m(s.perMonth)} a month until ${day(g.due, { day: 'numeric', month: 'short', year: 'numeric' })}` : `${m(s.left)} to go`) : `${future ? 'Keep' : 'To go: keep'} ${m(s.perMonth)} a month${s.state === 'near' && !future ? '. A little behind plan' : ''}`;
  return `<button class="card ${s.state === 'near' ? 'near' : s.state === 'over' ? 'over' : ''}" data-act="${g.gtype === 'pot' ? 'pot' : 'goal'}" data-v="${h(g.id)}"><span class="row between"><h3>${h(g.name)}</h3><b class="num">${Math.round(s.pct * 100)}%</b></span><span class="meter" style="display:block"><i style="width:${Math.min(100, s.pct * 100)}%"></i>${s.elapsed > 0 && s.elapsed < 1 ? `<u style="left:${s.elapsed * 100}%" title="Today"></u>` : ''}</span><span class="row between"><small>${text}</small></span><small class="num">${m(s.done)} of ${m(s.target)}</small></button>`;
}
function render() {
  if (!S()?.ready) return;
  const y = scrollY, f = document.activeElement?.id;
  $('#view').innerHTML = (PREVIEW ? '<p class="note">Preview with made-up data. Changes reset when you reload.</p>' : '') + SCREENS[ui.tab]();
  $('#tabs').innerHTML = [['home', 'Home', 'home'], ['activity', 'Activity', 'list'], 0, ['plan', 'Plan', 'plan'], ['insights', 'Insights', 'chart']].map(t => t ? `<button data-act="tab" data-v="${t[0]}"${ui.tab === t[0] ? ' aria-current="page"' : ''}>${ic(t[2])}${t[1]}</button>` : `<button class="add" data-act="add" aria-label="Add an entry">${ic('plus', 30)}</button>`).join('');
  scrollTo(0, y); if (f && $('#sheet').hidden) document.getElementById(f)?.focus({ preventScroll: true });
}
function pickSheet(mode, year) {
  const cur = mode === 'per' ? ui.per : ui.month, T = txs(), now = thisMonth(), ty = +now.slice(0, 4), first = Math.min(ty, +(T.reduce((a, t) => t.date < a ? t.date : a, today())).slice(0, 4), +(cur || now).slice(0, 4)); year = +(year || (cur || now).slice(0, 4));
  openSheet('Choose a month', `<div class="row"><button class="icon" data-act="pickYear" data-v="${year - 1}" aria-label="Year before">${ic('left')}</button><select id="pick-y" aria-label="Year" style="font-weight:700">${opts(Array.from({ length: Math.max(ty - Math.min(first, year) + 1, 1) }, (_, i) => [ty - i, ty - i]), year)}</select><button class="icon" data-act="pickYear" data-v="${year + 1}" aria-label="Next year"${year >= ty ? ' disabled' : ''}>${ic('right')}</button></div>
    <div class="months">${Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`).map(k => { const v = Core.spent(T, S(), k); return `<button data-act="picked" data-v="${k}" aria-pressed="${k === cur}"${k > now ? ' disabled' : ''}><b>${mon(k, { month: 'short' })}</b><small class="num">${v ? fmt(v, S().main, { notation: 'compact', maximumFractionDigits: 1, minimumFractionDigits: 0 }) : '–'}</small></button>`; }).join('')}</div>
    ${mode === 'per' ? `<button class="btn alt" data-act="picked" data-v="${year}">All of ${year}</button><button class="btn alt" data-act="picked" data-v="">All time</button>` : `<button class="btn alt" data-act="picked" data-v="${now}">Go to ${mon(now)}</button>`}`, { mode });
}
const goTab = t => { ui.tab = t; render(); scrollTo(0, 0); };

// ---------- sheets and messages
let F = null, back = null; // F = the open form's state
function openSheet(title, body, form) {
  F = form || {}; if ($('#sheet').hidden) back = document.activeElement;
  const e = $('#sheet'); e.innerHTML = `<header><h2 id="sheet-title">${h(title)}</h2>${F.locked ? '' : `<button class="icon" data-act="close" aria-label="Close">${ic('x')}</button>`}</header>${body}`;
  e.hidden = $('#shade').hidden = false; e.scrollTop = 0; document.body.classList.add('locked'); e.focus({ preventScroll: true });
}
function closeSheet() { $('#sheet').hidden = $('#shade').hidden = true; $('#sheet').innerHTML = ''; F = null; document.body.classList.remove('locked'); render(); if (back?.isConnected) back.focus({ preventScroll: true }); }
let tt; function toast(msg, undo) {
  const e = $('#toast'); e.innerHTML = `<span>${h(msg)}</span>${undo ? '<button data-act="undo">Undo</button>' : ''}`; e.hidden = false; toast.undo = undo;
  clearTimeout(tt); tt = setTimeout(() => e.hidden = true, undo ? 7000 : 3500);
}
const fail = m => { $('#err').textContent = m; $('#err').scrollIntoView({ block: 'nearest' }); };
const val = id => $('#' + id)?.value.trim() ?? '';
const money = (id, c) => { const n = Core.parseAmount(val(id)); return n > 0 ? Core.minor(n, c) : null; };
const curOpts = c => opts([...new Set([...S().currencies, c].filter(Boolean))].map(x => [x, x]), c);
const ERR = '<p class="err" id="err" role="alert"></p>';

function entrySheet(t) {
  const isNew = !t, s = S(); t ||= { kind: 'expense', currency: s.lastCur && s.currencies.includes(s.lastCur) ? s.lastCur : s.main, desc: '', note: '' };
  const r = t.recId && Store.get(t.recId);
  openSheet(isNew ? 'New entry' : 'Edit entry', `${seg('ekind', [['expense', 'Expense'], ['income', 'Income']], t.kind, 'Type')}
    <div class="money"><input id="e-amt" inputmode="decimal" placeholder="0.00" aria-label="Amount" autocomplete="off" value="${plain(t.amount, t.currency)}"><select id="e-cur" aria-label="Currency">${curOpts(t.currency)}</select></div><div id="e-fx"></div>
    <label for="e-desc">What was it?</label><input id="e-desc" value="${h(t.desc)}" placeholder="Shop, person or thing" autocomplete="off" list="e-names"><datalist id="e-names">${[...new Set(txs().sort(newest).map(x => x.desc).filter(Boolean))].slice(0, 60).map(d => `<option value="${h(d)}">`).join('')}</datalist>
    <div class="lab" id="e-hint">Category</div><div class="wrap" id="e-cats"></div>
    <label for="e-note">Notes</label><textarea id="e-note" placeholder="Any detail. Use #tags to group, like #lisbon">${h(t.note)}</textarea>
    <div class="two"><div><label for="e-date">Date</label><input id="e-date" type="date" value="${t.date || today()}"></div><div><label for="e-rep">Repeats</label><select id="e-rep">${opts([['', 'Never'], ['weekly', 'Every week'], ['monthly', 'Every month'], ['yearly', 'Every year']], r && !r.deleted && !r.paused ? r.freq : '')}</select></div></div>${accounts().length ? `<label for="e-acc" id="e-acc-l">${t.kind === 'income' ? 'Received in' : 'Paid from'}</label><select id="e-acc">${accOpts(t.accId ? (Store.get(t.accId)?.deleted ? 'none' : t.accId) : isNew ? accFor(t.currency) : Core.accountOf(t, accounts())?.id, 'Cash or other, no balance change')}</select>` : ''}
    ${ERR}<button class="btn" data-act="saveEntry">Save</button>${isNew ? '' : '<button class="btn del" data-act="delEntry">Delete entry</button>'}`, { t, kind: t.kind, catId: t.catId, picked: !isNew && !t.auto, isNew, opened: today() });
  drawCats(); drawFx(); if (isNew) $('#e-amt').focus();
}
function drawCats() {
  const list = cats().filter(c => c.kind === F.kind), sg = Core.suggest(val('e-desc'), txs().filter(t => t.id !== F.t.id), cats(), F.kind);
  if (!F.picked && (F.isNew || sg.length)) F.catId = sg[0]?.id;
  const use = {}; if (!sg.length) txs().slice(-300).forEach(t => use[t.catId] = (use[t.catId] || 0) + 1);
  const rank = c => { const i = sg.findIndex(x => x.id === c.id); return i < 0 ? 99 : i; };
  $('#e-hint').textContent = sg.length && !F.picked ? `Suggested: ${cat(sg[0].id).name}${sg[0].why === 'history' ? ', from your past entries' : ''}` : 'Category';
  $('#e-cats').innerHTML = [...list].sort((a, b) => rank(a) - rank(b) || (use[b.id] || 0) - (use[a.id] || 0) || a.order - b.order).map(c => `<button type="button" class="chip" data-act="ecat" data-v="${h(c.id)}" aria-pressed="${c.id === F.catId}">${h(c.icon)} ${h(c.name)}</button>`).join('');
}
function drawFx() {
  const c = val('e-cur'), s = S(), e = $('#e-fx'); if (c === s.main) return e.innerHTML = '';
  const own = F.t.fx && F.t.fx.to === s.main && F.t.currency === c && F.t.fx.per, per = own || s.rates[c];
  e.innerHTML = `<div class="row"><label for="e-per" style="margin:0;flex:none">1 ${s.main} =</label><input id="e-per" inputmode="decimal" value="${per ? +per.toFixed(4) : ''}" style="width:120px"><span class="soft">${c}</span><span class="grow num" id="e-conv" style="text-align:right"></span></div>`; F.per0 = val('e-per'); F.perRaw = per; showConv();
}
function showConv() { const a = Core.parseAmount(val('e-amt')), p = rateIn('e-per'); if ($('#e-conv')) $('#e-conv').textContent = a && p ? '≈ ' + fmt(a / p) : ''; }
const rateIn = id => { const n = parseFloat(val(id).replace(',', '.')); return n > 0 ? n : null; }; // a rate never has thousands separators
function saveEntry() {
  const c = val('e-cur'), amount = money('e-amt', c), s = S(), typed = val('e-date'), date = F.isNew && typed === F.opened ? today() : typed;
  if (!amount) return fail('Type an amount first.'); if (!F.catId) return fail('Pick a category.'); if (!date) return fail('Pick a date.');
  let fx = null;
  if (c !== s.main) {
    const p = rateIn('e-per'); if (!p) return fail(`Type how many ${c} make 1 ${s.main}.`);
    const same = F.t.currency === c && F.t.date === date;
    fx = val('e-per') !== F.per0 ? { to: s.main, per: p } : same && F.t.fx?.to === s.main ? F.t.fx : fxFor(c, date) || { to: s.main, per: p };
    if (!s.rates[c]) setS({ rates: { ...s.rates, [c]: p } });
  }
  const freq = val('e-rep'), base = { kind: F.kind, currency: c, amount, catId: F.catId, desc: val('e-desc'), note: val('e-note'), ...($('#e-acc') ? { accId: val('e-acc'), accFx: F.t.accId === val('e-acc') && F.t.currency === c && F.t.date === date ? F.t.accFx || null : accFx(val('e-acc'), c) } : {}) }, id = F.t.id || Store.newId();
  let rec = F.t.recId && Store.get(F.t.recId), recId = F.t.recId;
  if (rec && !rec.deleted) {
    if (!freq) { Store.remove(rec.id); recId = null; }
    else if (freq !== rec.freq) Store.put({ ...rec, freq, anchor: date, last: rec.last > date ? rec.last : date, tpl: base, paused: false });
    else Store.put({ ...rec, tpl: base, paused: false });
  } else if (freq) recId = Store.put({ type: 'rec', freq, anchor: date, last: date, tpl: base }).id;
  const { auto, ...old } = F.t; Store.put({ ...old, ...base, id, type: 'tx', date, fx, recId: recId || null });
  if (s.lastCur !== c) setS({ lastCur: c });
  runRecurring(); const l = F.kind === 'expense' && date.startsWith(thisMonth()) && limits().find(l => l.catId === base.catId), st = l && Core.limitStatus(l, txs(), S(), thisMonth(), today());
  closeSheet(); toast(st?.state === 'over' ? `Saved. ${cat(base.catId).name} is ${fmt(-st.left)} over its limit` : st ? `Saved. ${fmt(st.left)} left for ${cat(base.catId).name}` : Store.get(base.accId)?.type === 'account' ? `Saved. ${Store.get(base.accId).name}: ${fmt(balNow(Store.get(base.accId)), Store.get(base.accId).currency)}` : 'Saved'); if (fx?.est) fixPastRates();
}
function limitSheet(id) {
  const l = Store.get(id) || { catId: '*', currency: S().main }, usual = c => { const m = [1, 2, 3].map(i => Core.spent(txs(), S(), Core.addMonths(thisMonth(), -i), c)).filter(Boolean); return m.length ? m.reduce((a, b) => a + b) / m.length : 0; };
  openSheet(id ? 'Edit limit' : 'New monthly limit', `<label for="l-cat">For</label><select id="l-cat"${id ? ' disabled' : ''}>${catOpts('expense', l.catId, 'All spending')}</select><div class="money"><input id="l-amt" inputmode="decimal" placeholder="0.00" aria-label="Amount per month" value="${plain(l.amount, l.currency)}"><select id="l-cur" aria-label="Currency">${curOpts(l.currency)}</select></div><p class="soft" id="l-usual"></p>${ERR}<button class="btn" data-act="saveLimit">Save limit</button>${id ? '<button class="btn del" data-act="delRec">Remove limit</button>' : ''}`,
    { id, usual() { const u = usual(val('l-cat')); $('#l-usual').textContent = u ? `You usually spend about ${fmt(u)} a month here.` : ''; } }); F.usual();
}
function goalSheet(id) {
  const y = +today().slice(0, 4), g = Store.get(id) || { gtype: 'yearSave', year: today().slice(5, 7) >= '11' ? y + 1 : y, currency: S().main, catId: '*' }; 
  openSheet(id ? 'Edit goal' : 'New goal', `<label for="g-type">Kind of goal</label><select id="g-type"${id ? ' disabled' : ''}>${opts([['yearSave', 'Save an amount in a year'], ['yearCap', 'Spend at most, in a year'], ['pot', 'Save up for one thing']], g.gtype)}</select><p class="soft" id="g-help" style="margin-top:8px"></p>
    <label for="g-name">Name</label><input id="g-name" value="${h(g.name)}" autocomplete="off"><div class="money"><input id="g-amt" inputmode="decimal" placeholder="0.00" aria-label="Target amount" value="${plain(g.amount, g.currency)}"><select id="g-cur" aria-label="Currency"${id && g.gtype === 'pot' ? ' disabled' : ''}>${curOpts(g.currency)}</select></div>
    <div id="g-y"><label for="g-year">Year</label><select id="g-year">${opts([...new Set([g.year, y, y + 1, y + 2, y + 3, y + 4].filter(Boolean))].sort().map(v => [v, v]), g.year || y)}</select></div><div id="g-c"><label for="g-cat">Category</label><select id="g-cat">${catOpts('expense', g.catId || '*', 'All spending')}</select></div><div id="g-d"><label for="g-due">Target date (optional)</label><input id="g-due" type="date" value="${h(g.due)}"></div>
    ${ERR}<button class="btn" data-act="saveGoal">Save goal</button>${id && g.year ? `<button class="btn alt" data-act="nextGoal">Set the same goal for ${g.year + 1}</button>` : ''}${id ? '<button class="btn del" data-act="delRec">Delete goal</button>' : ''}`, { id, kind() { const t = val('g-type'); $('#g-y').hidden = t === 'pot'; $('#g-c').hidden = t !== 'yearCap'; $('#g-d').hidden = t !== 'pot'; $('#g-help').textContent = { yearSave: 'Measured for you: all income minus all spending in that year.', yearCap: 'Measured for you from your expenses, in one category or all of them.', pot: 'You record each amount you put aside.' }[t]; $('#g-name').placeholder = { yearSave: 'Savings', yearCap: 'Travel budget', pot: 'New bike' }[t]; } }); F.kind();
}
function saveGoal() {
  const type = val('g-type'), currency = val('g-cur'), amount = money('g-amt', currency); if (!amount) return fail('Type a target amount.');
  const old = Store.get(F.id) || {}, year = type === 'pot' ? null : +val('g-year'), catId = type === 'yearCap' ? val('g-cat') : null;
  Store.put({ ...old, type: 'goal', gtype: type, name: val('g-name') || (type === 'pot' ? 'Savings' : type === 'yearSave' ? `Save in ${year}` : `${catId === '*' ? 'Spending' : cat(catId).name} in ${year}`), amount, currency, year, catId, due: type === 'pot' ? val('g-due') || null : null }); closeSheet(); toast('Goal saved');
}
function potSheet(id) {
  const g = Store.get(id), s = Core.goalStatus(g, Store.list('contrib'), txs(), S(), today()), l = Store.list('contrib').filter(c => c.goalId === id).sort(newest);
  openSheet(g.name, `<p class="num" style="font-size:22px"><b>${fmt(s.done, g.currency)}</b> <small>of ${fmt(s.target, g.currency)}</small></p><div class="meter"><i style="width:${Math.min(100, s.pct * 100)}%"></i></div>${s.perMonth ? `<p class="soft">${fmt(s.perMonth, g.currency)} a month until ${day(g.due, { day: 'numeric', month: 'long', year: 'numeric' })}</p>` : ''}
    <label for="p-amt">Amount in ${g.currency}</label><input id="p-amt" inputmode="decimal" placeholder="0.00"><label for="p-note">Note (optional)</label><input id="p-note" autocomplete="off">${ERR}<div class="two"><button class="btn" data-act="potAdd" data-v="1">Put aside</button><button class="btn alt" style="margin-top:20px" data-act="potAdd" data-v="-1">Take out</button></div>
    ${l.map(c => `<div class="item"><span class="grow"><b>${day(c.date)}</b><small>${h(c.note)}</small></span><b class="num">${minorFmt(c.amount, g.currency)}</b><button class="icon" data-act="potDel" data-v="${h(c.id)}" aria-label="Remove">${ic('x', 18)}</button></div>`).join('')}<button class="btn alt" data-act="goalEdit" data-v="${h(id)}">Edit goal</button>`, { id });
}


function accountSheet(id) { // details of one account, or the form for a new one
  if (!id) return accountForm();
  const a = Store.get(id), D = days(a), d = D.slice(-ui.bal), list = D.filter(x => x.moves.length || x.set).slice(-40).reverse(), name = x => h(Store.get(x)?.name || 'Account');
  openSheet(a.name, `<div class="num total">${fmt(D.at(-1)?.bal ?? 0, a.currency)}</div>${a.currency !== S().main ? `<p class="soft">${fmt(Core.conv(D.at(-1)?.bal ?? 0, a.currency, S()) ?? 0)} at the current rate</p>` : ''}${d.length > 1 ? `<div class="flip">${seg('balSheet', RANGES, ui.bal, 'Period')}</div>${balanceChart(d, a.currency)}` : ''}
    <div class="two"><button class="btn alt" data-act="balSet" data-v="${h(id)}">Correct balance</button><button class="btn alt" data-act="transfer" data-v="${h(id)}"${accounts().length < 2 ? ' disabled style="opacity:.5"' : ''}>Move money</button></div>
    ${list.map(x => `<div class="row between" style="margin-top:22px"><h3>${x.date === today() ? 'Today' : day(x.date)}</h3><b class="num">${fmt(x.bal, a.currency)}</b></div>${x.set ? '<p class="soft" style="font-size:14px">You set the balance on this day</p>' : ''}${[...x.moves].reverse().map(m => `<${m.transfer ? 'div' : 'button'} class="item" ${m.transfer ? '' : `data-act="edit" data-v="${h(m.r.id)}"`}><span class="grow"><b>${m.transfer ? (m.amt < 0 ? `To ${name(m.r.to)}` : `From ${name(m.r.from)}`) : h(m.r.desc || cat(m.r.catId).name)}</b><small>${m.transfer ? h(m.r.note || 'Transfer') : `${h(cat(m.r.catId).name)}${m.r.currency !== a.currency ? `, ${minorFmt(m.r.amount, m.r.currency)}` : ''}`}</small></span><b class="num ${m.amt > 0 ? 'plus' : ''}">${m.amt > 0 ? '+' : ''}${fmt(m.amt, a.currency)}</b>${m.transfer ? `<button class="icon" data-act="moveDel" data-v="${h(m.r.id)}" data-w="${h(id)}" aria-label="Delete transfer">${ic('x', 18)}</button>` : ''}</${m.transfer ? 'div' : 'button'}>`).join('')}`).join('')}
    <label for="a-name">Account name</label><input id="a-name" value="${h(a.name)}" data-acc="${h(id)}" autocomplete="off"><button class="btn del" data-act="accDel" data-v="${h(id)}">Delete account</button>`, { acc: id });
}
const owe = '<select id="a-sign" aria-label="Sign">' + opts([['1', 'I have this'], ['-1', 'I owe this']], '1') + '</select>';
function accountForm(id) { // no id: new account; with id: confirm today's real balance
  const a = Store.get(id), A = accounts(), c = a?.currency || S().currencies.find(x => !A.some(y => y.currency === x)) || S().main;
  openSheet(a ? 'Correct balance' : 'Add your balance', `<p class="soft">${a ? `The app says ${fmt(balNow(a), a.currency)}. Type what your bank shows, and the app continues from there.` : 'Open your bank app and copy the balance. From then on, each entry moves it.'}</p>${a ? '' : `<label for="a-new">Account name</label><input id="a-new" placeholder="${h(c)} account" autocomplete="off">`}
    <div class="money"><input id="a-amt" inputmode="decimal" placeholder="0.00" aria-label="Balance" autocomplete="off"><select id="a-cur" aria-label="Currency"${a ? ' disabled' : ''}>${curOpts(c)}</select></div><div class="two"><div><label for="a-sign">It means</label>${owe}</div><div><label for="a-date">Balance on</label><input id="a-date" type="date" value="${today()}" max="${today()}"></div></div>
    <p class="soft" style="font-size:14px;margin-top:10px">Entries you already added up to now are treated as part of this balance. For an earlier date, use the balance at the end of that day.</p>${ERR}<button class="btn" data-act="saveAcc">Save balance</button>`, { id }); $('#a-amt').focus();
}
function transferSheet(from) {
  const A = accounts(); if (A.length < 2) return; const f = A.find(a => a.id === from) || A[0], to = A.find(a => a.id !== f.id);
  openSheet('Move money', `<p class="soft">Between your own accounts. It is not counted as spending or income.</p><label for="t-from">From</label><select id="t-from">${accOpts(f.id)}</select><label for="t-out" id="t-outl"></label><input id="t-out" inputmode="decimal" placeholder="0.00"><label for="t-to">To</label><select id="t-to">${accOpts(to.id)}</select><div id="t-inbox"><label for="t-in" id="t-inl"></label><input id="t-in" inputmode="decimal" placeholder="0.00"></div>
    <div class="two"><div><label for="t-date">Date</label><input id="t-date" type="date" value="${today()}"></div><div><label for="t-note">Note (optional)</label><input id="t-note" autocomplete="off"></div></div>${ERR}<button class="btn" data-act="saveMove">Move</button>`, {}); transferAuto(true);
}
function transferAuto(reset) { // fills the arriving amount from the current rate until it is typed by hand
  const a = Store.get(val('t-from')), b = Store.get(val('t-to')), same = a.currency === b.currency, n = Core.parseAmount(val('t-out')); if (reset) F.inTyped = false;
  $('#t-outl').textContent = `Amount leaving, in ${a.currency}`; $('#t-inl').textContent = `Amount arriving, in ${b.currency}`; $('#t-inbox').hidden = same;
  if (!F.inTyped) { const m = n && Core.conv(n, a.currency, S()), p = Core.perOf(b.currency, S()); $('#t-in').value = m && p ? (m * p).toFixed(Core.dec(b.currency)) : ''; }
}
function settingsSheet() {
  const s = S(), R = Store.list('rec');
  openSheet('Settings', `<h3 style="margin-top:8px">Currencies</h3><label for="s-main">Main currency, used for totals</label><select id="s-main">${opts(s.currencies.map(c => [c, c]), s.main)}</select>
    ${s.currencies.filter(c => c !== s.main).map(c => `<div class="row" style="margin-top:10px"><label for="r-${c}" style="margin:0;flex:none">1 ${s.main} =</label><input id="r-${c}" data-rate="${c}" inputmode="decimal" value="${s.rates[c] ? +s.rates[c].toFixed(4) : ''}"><span>${c}</span><button class="icon" data-act="curDel" data-v="${c}" aria-label="Remove ${c}">${ic('x', 18)}</button></div>`).join('')}
    <p class="soft" style="margin-top:8px;font-size:14px">${s.rateDay ? `Downloaded ${day(s.rateDay)}.` : PREVIEW ? 'Example rate.' : 'Not downloaded yet.'} Each expense keeps the rate it was saved with.</p><div class="two"><select id="s-add" aria-label="Add a currency"><option value="">Add currency</option>${CURRENCIES.filter(c => !s.currencies.includes(c)).map(c => `<option>${c}</option>`).join('')}</select><button class="btn alt" style="margin:0" data-act="rates">Update rates</button></div>
    <h3 style="margin-top:28px">Categories</h3>${cats().map(c => `<button class="item" data-act="cat" data-v="${h(c.id)}">${badge(c)}<span class="grow"><b>${h(c.name)}</b><small>${c.kind === 'income' ? 'Income' : 'Expense'}</small></span>${ic('right', 18)}</button>`).join('')}<button class="btn alt" data-act="cat">Add a category</button>
    <h3 style="margin-top:28px">Repeating entries</h3>${R.map(r => `<div class="item">${badge(cat(r.tpl.catId))}<span class="grow"><b>${h(r.tpl.desc || cat(r.tpl.catId).name)}</b><small>${minorFmt(r.tpl.amount, r.tpl.currency)}, ${{ weekly: 'every week', monthly: 'every month', yearly: 'every year' }[r.freq]}</small></span><button class="link" data-act="recStop" data-v="${h(r.id)}">Stop</button></div>`).join('') || '<p class="soft">None yet. Choose "Repeats" when you add an entry.</p>'}
    <h3 style="margin-top:28px">Your data</h3><p class="soft">${PREVIEW ? 'In the installed app, everything stays on your phone.' : `Everything is stored on this phone only. ${s.backupAt ? `Last backup ${day(Core.iso(new Date(s.backupAt)))}.` : 'No backup yet.'}`}</p>
    <label class="btn alt" style="display:grid;place-items:center;font-size:17px;color:var(--ink)">Import a bank statement (CSV)<input id="f-csv" type="file" accept=".csv,text/csv,text/plain" style="position:absolute;opacity:0;width:1px;height:1px;min-height:0;padding:0"></label>
    ${PREVIEW ? '<p class="soft" style="margin-top:12px">Backup, restore and spreadsheet export work in the installed app.</p>' : `<button class="btn" style="margin-top:10px" data-act="backup">Save a backup</button><button class="btn alt" data-act="csvOut">Export to spreadsheet</button><label class="btn alt" style="display:grid;place-items:center;font-size:17px;color:var(--ink)">Restore a backup<input id="f-json" type="file" accept=".json,application/json" style="position:absolute;opacity:0;width:1px;height:1px;min-height:0;padding:0"></label><button class="btn del" data-act="wipe">Delete all data</button>`}`);
}
function catSheet(id) {
  const c = Store.get(id) || { icon: '⭐', color: COLORS[0], kind: 'expense' };
  openSheet(id ? 'Edit category' : 'New category', `<div class="two" style="grid-template-columns:90px 1fr"><div><label for="c-icon">Emoji</label><input id="c-icon" value="${h(c.icon)}" maxlength="8" style="text-align:center;font-size:22px"></div><div><label for="c-name">Name</label><input id="c-name" value="${h(c.name)}" autocomplete="off"></div></div><label for="c-kind">Used for</label><select id="c-kind"${id ? ' disabled' : ''}>${opts([['expense', 'Expenses'], ['income', 'Income']], c.kind)}</select><div class="lab">Color</div><div class="wrap">${COLORS.map((x, i) => `<button class="icon" data-act="color" data-v="${x}" aria-label="Color ${i + 1}" aria-pressed="${x === c.color}" style="background:${x};box-shadow:${x === c.color ? '0 0 0 3px var(--bg),0 0 0 6px var(--ink)' : 'none'}"></button>`).join('')}</div>${ERR}<button class="btn" data-act="saveCat">Save category</button>${id && !['other', 'otherin'].includes(id) ? '<button class="btn del" data-act="delCat">Delete category</button><p class="soft" style="font-size:14px;text-align:center">Its entries move to “Other”.</p>' : ''}`, { id, color: c.color });
}

// ---------- bank import
function importSheet() {
  const { rows, c } = F.imp, n = Math.max(...rows.slice(0, 40).map(r => r.length)), H = rows[c.header] || [], cols = Array.from({ length: n }, (_, i) => [i, H[i] || `Column ${i + 1}`]), pick = (k, t, none) => `<div><label for="i-${k}">${t}</label><select id="i-${k}" data-col="${k}">${opts([...(none ? [[-1, 'None']] : []), ...cols], c[k])}</select></div>`;
  const imp = F.imp; imp.cur ||= S().main; const r = Core.readStatement(rows, c, imp.flip); imp.items = r.items;
  openSheet('Import statement', `<div class="two">${pick('date', 'Date')}${pick('desc', 'Description')}${pick('amount', 'Amount', 1)}<div><label for="i-cur">Currency</label><select id="i-cur">${curOpts(imp.cur)}</select></div>${c.amount < 0 ? pick('debit', 'Money out', 1) + pick('credit', 'Money in', 1) : ''}<div><label for="i-order">Date style</label><select id="i-order">${opts([['dmy', 'Day first'], ['mdy', 'Month first']], c.order)}</select></div><div><label for="i-flip">Expenses are</label><select id="i-flip">${opts([['', 'Negative numbers'], ['1', 'Positive numbers']], imp.flip ? '1' : '')}</select></div></div>
    <h3 style="margin-top:22px">${r.items.length} entries found${r.bad ? `, ${r.bad} lines skipped` : ''}</h3>${r.items.slice(0, 4).map(t => `<div class="item"><span class="grow"><b>${h(t.desc)}</b><small>${day(t.date)}</small></span><b class="num ${t.kind === 'income' ? 'plus' : ''}">${t.kind === 'income' ? '+' : ''}${fmt(t.amount, imp.cur)}</b></div>`).join('')}${accounts().length ? `<label for="i-acc">Account</label><select id="i-acc">${accOpts(imp.acc || accFor(imp.cur), 'No balance change')}</select><p class="soft" style="font-size:14px;margin-top:8px">Entries from before the day you set the balance don't change it, because they are already part of it.</p>` : ''}${ERR}<button class="btn" data-act="doImport"${r.items.length ? '' : ' disabled'}>Import</button>`, { imp });
}
function doImport() {
  const { items, cur } = F.imp, T = txs(), C = cats(), key = t => [t.date, t.amount, t.currency, t.kind, Core.norm(t.desc)].join('|'), seen = {}; T.forEach(t => seen[key(t)] = (seen[key(t)] || 0) + 1);
  if (cur !== S().main && !S().rates[cur]) return fail(`Set a rate for ${cur} in Settings first.`);
  const out = [], acc = val('i-acc'); let dup = 0;
  for (const i of items) {
    const t = { type: 'tx', kind: i.kind, date: i.date, desc: i.desc, note: '', currency: cur, amount: Core.minor(i.amount, cur) }, k = key(t);
    if (seen[k]) { seen[k]--; dup++; continue; } // counted, so two equal coffees on one day both import
    out.push({ ...(acc ? withAcc(t, acc) : t), catId: Core.suggest(t.desc, T, C, t.kind)[0]?.id || (t.kind === 'income' ? 'otherin' : 'other'), auto: true, fx: fxFor(cur, t.date) });
  }
  Store.putMany(out); Object.assign(ui, { kind: 'auto', q: '', cat: '', cur: '', per: '', tab: 'activity' }); closeSheet(); toast(`${out.length} imported${dup ? `, ${dup} already there` : ''}`, out.length ? () => out2remove(out) : null); fixPastRates();
}
const out2remove = l => { const k = new Set(l.map(t => [t.date, t.amount, t.desc].join('|'))); txs().filter(t => t.auto && k.has([t.date, t.amount, t.desc].join('|'))).forEach(t => Store.remove(t.id)); };

async function saveFile(name, text, type) { // iPhone: the share sheet, with "Save to Files"
  const f = new File([text], name, { type });
  try { if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return true; } } catch (e) { if (e.name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); return true;
}
const csvCell = v => { v = String(v ?? ''); if (/^[=+@\-\t]/.test(v) && isNaN(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };

// ---------- actions
const ACT = {
  tab: v => goTab(v), add: () => entrySheet(), close: closeSheet, settings: settingsSheet, edit: v => entrySheet(Store.get(v)),
  month: v => { const m = Core.addMonths(ui.month, +v); if (m <= thisMonth()) { ui.month = m; render(); } },
  plan: v => { ui.plan = v; render(); }, range: v => { const x = $('.chips')?.scrollLeft; ui.range = v; render(); const c = $('.chips'); if (c) c.scrollLeft = x; }, chart: v => { setS({ chart: v }); render(); }, openMonth: v => { if (v <= thisMonth()) { ui.month = v; render(); } },
  pick: v => pickSheet(v), pickYear: v => pickSheet(F.mode, v), picked: v => { if (F.mode === 'per') { ui.per = v; ui.shown = 100; } else ui.month = v; closeSheet(); }, imonth: v => { ui.imonth = v; render(); }, fkind: v => { ui.kind = v; ui.shown = 100; render(); },
  more: () => { ui.shown += 200; $('#list').innerHTML = activityList(); },
  go(v) {
    if (v === 'rates') return settingsSheet(); if (v === 'account') return accountForm(); if (v === 'backup') return ACT.backup(); if (v.startsWith('acc:')) return accountSheet(v.slice(4)); if (v === 'plan:goals') { ui.plan = 'goals'; return goTab('plan'); } if (v === 'plan' || v === 'limits') { ui.plan = 'limits'; if (v === 'plan') ui.month = thisMonth(); return goTab('plan'); }
    const [a, ...b] = v.split(':'), [x, per = ''] = a === 'search' ? [b.join(':')] : b.join(':').split('@'); Object.assign(ui, { q: a === 'search' ? x : '', kind: v === 'check' ? 'auto' : '', cat: a === 'activity' ? x || '' : '', cur: '', per, shown: 100 }); goTab('activity');
  },
  ekind: v => { F.kind = v; if ($('#e-acc-l')) $('#e-acc-l').textContent = v === 'income' ? 'Received in' : 'Paid from'; F.picked = false; F.catId = null; document.querySelectorAll('[data-act=ekind]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); drawCats(); },
  ecat: v => { F.catId = v; F.picked = true; document.querySelectorAll('[data-act=ecat]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); },
  saveEntry, delEntry: () => { const t = F.t; Store.remove(t.id); closeSheet(); toast('Entry deleted', () => Store.put({ ...t, deleted: false })); },
  limit: limitSheet, saveLimit() { const c = val('l-cur'), amount = money('l-amt', c), k = val('l-cat'); if (!amount) return fail('Type an amount first.'); const old = Store.get('limit:' + k); Store.put({ ...(old?.deleted ? {} : old), id: 'limit:' + k, type: 'limit', catId: k, deleted: false, ...Core.changeLimit(old, amount, c, thisMonth()) }); closeSheet(); toast('Limit saved'); },
  goal: goalSheet, goalEdit: goalSheet, saveGoal, pot: potSheet,
  nextGoal() { const { id, createdAt, updatedAt, ...g } = Store.get(F.id), y = g.year + 1; Store.put({ ...g, year: y, name: g.name.replace(String(g.year), String(y)) }); closeSheet(); toast(`Goal added for ${y}`); },
  delRec: () => { const r = Store.get(F.id); Store.remove(r.id); closeSheet(); toast('Removed', () => Store.put({ ...r, deleted: false })); },
  potAdd(v) { const g = Store.get(F.id), a = money('p-amt', g.currency); if (!a) return fail('Type an amount first.'); Store.put({ type: 'contrib', goalId: g.id, amount: a * v, date: today(), note: val('p-note') }); potSheet(g.id); toast(v > 0 ? 'Put aside' : 'Taken out'); },
  potDel(v) { const c = Store.get(v), id = F.id; Store.remove(v); potSheet(id); toast('Removed', () => { Store.put({ ...c, deleted: false }); if (F?.id === id) potSheet(id); }); },
  cat: catSheet, color: (v) => { F.color = v; document.querySelectorAll('[data-act=color]').forEach(b => { const on = b.dataset.v === v; b.setAttribute('aria-pressed', on); b.style.boxShadow = on ? '0 0 0 3px var(--bg),0 0 0 6px var(--ink)' : 'none'; }); },
  saveCat() { const name = val('c-name'); if (!name) return fail('Give it a name.'); const o = Store.get(F.id) || { order: Date.now() }; Store.put({ ...o, type: 'cat', name, icon: val('c-icon') || '⭐', color: F.color, kind: val('c-kind') }); settingsSheet(); render(); },
  delCat() {
    const c = Store.get(F.id), to = c.kind === 'income' ? 'otherin' : 'other', had = txs().filter(t => t.catId === c.id), rs = Store.list('rec').filter(r => r.tpl.catId === c.id), l = Store.get('limit:' + c.id), gs = Store.list('goal').filter(g => g.catId === c.id);
    Store.putMany([...had.map(t => ({ ...t, catId: to })), ...rs.map(r => ({ ...r, tpl: { ...r.tpl, catId: to } })), { ...c, deleted: true }, ...(l ? [{ ...l, deleted: true }] : []), ...gs.map(g => ({ ...g, deleted: true }))]);
    closeSheet(); toast('Category deleted', () => Store.putMany([...had, ...rs, c, ...(l ? [l] : []), ...gs]));
  },
  curDel(v) { if (txs().some(t => t.currency === v) || Store.list('limit').concat(Store.list('goal'), accounts()).some(x => x.currency === v) || Store.list('rec').some(r => r.tpl.currency === v)) return toast(`${v} is used in your entries or plans`); const s = S(); setS({ currencies: s.currencies.filter(c => c !== v) }); settingsSheet(); },
  recStop(v) { const r = Store.get(v); Store.remove(v); settingsSheet(); toast('Will not repeat again', () => { Store.put({ ...r, deleted: false }); if (F) settingsSheet(); }); },
  async rates() { toast('Checking rates'); const ok = await refreshRates(true); if (F && $('#s-main')) settingsSheet(); toast(ok ? 'Rates updated' : PREVIEW ? 'Live rates work in the installed app' : 'Could not download rates. You can type them in.'); },
  async backup() { const data = JSON.stringify({ app: 'monetmore', version: 1, savedAt: new Date().toISOString(), records: Store.all() }); if (await saveFile(`monetmore-backup-${today()}.json`, data, 'application/json')) { setS({ backupAt: Date.now() }); toast('Backup ready'); render(); } },
  csvOut() { const s = S(); saveFile(`monetmore-${today()}.csv`, '\ufeff' + [['Date', 'Type', 'Description', 'Category', 'Amount', 'Currency', `Value in ${s.main}`, 'Account', 'Notes', 'Tags'], ...txs().sort(newest).map(t => [t.date, t.kind, t.desc, cat(t.catId).name, Core.major(t.amount, t.currency), t.currency, Core.value(t, s).toFixed(Core.dec(s.main)), Core.accountOf(t, accounts())?.name || '', t.note, tags(t.note).join(' ')])].map(r => r.map(csvCell).join(',')).join('\n'), 'text/csv'); },
  wipe() { openSheet('Delete all data?', '<p>This removes every entry, limit and goal from this phone. Only a backup can bring them back.</p><button class="btn" data-act="backup">Save a backup first</button><button class="btn del" data-act="wipeYes">Delete everything</button>'); },
  async wipeYes() { await Store.wipe(); location.reload(); },
  account: accountSheet, balSet: accountForm, transfer: transferSheet, bal: v => { ui.bal = v; render(); }, balSheet: v => { ui.bal = v; accountSheet(F.acc); },
  saveAcc() {
    const a = Store.get(F.id), c = val('a-cur'), n = Core.parseAmount(val('a-amt')), date = val('a-date'); if (n == null) return fail('Type the balance first.'); if (!date || date > today()) return fail('Pick today or an earlier day.');
    if (c !== S().main && !S().rates[c]) return fail(`Set a rate for ${c} in Settings first.`);
    const p = { date, amount: Core.minor(n * val('a-sign'), c), at: Date.now(), eod: date < today() };
    Store.put(a ? { ...a, points: [...a.points.filter(x => x.date !== date), p] } : { type: 'account', name: val('a-new') || `${c} account`, currency: c, points: [p] }); closeSheet(); toast('Balance saved');
  },
  saveMove() {
    const from = Store.get(val('t-from')), to = Store.get(val('t-to')), out = money('t-out', from.currency), inn = from.currency === to.currency ? out : money('t-in', to.currency), date = val('t-date');
    if (from.id === to.id) return fail('Pick two different accounts.'); if (!out || !inn) return fail('Type both amounts.'); if (!date) return fail('Pick a date.');
    Store.put({ type: 'transfer', from: from.id, to: to.id, out, in: inn, date, note: val('t-note') }); closeSheet(); toast('Money moved');
  },
  moveDel(v) { const m = Store.get(v), id = F.acc; Store.remove(v); accountSheet(id); toast('Transfer deleted', () => { Store.put({ ...m, deleted: false }); if (F?.acc === id) accountSheet(id); }); },
  accDel(v) { const a = Store.get(v); Store.remove(v); closeSheet(); toast('Account deleted. Its entries are kept', () => Store.put({ ...a, deleted: false })); },
  doImport, undo: () => { toast.undo?.(); $('#toast').hidden = true; render(); },
  async start() {
    const main = val('w-main'), second = val('w-second'); setS({ main, currencies: [...new Set([main, second].filter(Boolean))], rates: {}, ready: true }); F = null; closeSheet(); if (!await refreshRates(true) && second && second !== main) toast('Offline: type the rate in Settings');
  }
};
document.addEventListener('click', e => { if (e.target.id === 'shade' && !F?.locked) return closeSheet(); const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act](b.dataset.v); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && F && !F.locked) closeSheet(); if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('rect[data-act]')) { e.preventDefault(); ACT[e.target.dataset.act](e.target.dataset.v); }
  if (e.key === 'Tab' && F) { const f = [...$('#sheet').querySelectorAll('button,input,select,textarea,summary')].filter(x => !x.disabled && x.offsetParent), a = document.activeElement; if (e.shiftKey ? a === f[0] || a === $('#sheet') : a === f.at(-1)) { e.preventDefault(); (e.shiftKey ? f.at(-1) : f[0]).focus(); } } });
document.addEventListener('input', e => { const i = e.target.id; if (i === 'q') { ui.q = e.target.value; ui.shown = 100; $('#list').innerHTML = activityList(); } if (i === 'e-desc') drawCats(); if (i === 'e-amt' || i === 'e-per') showConv(); if (i === 't-out') transferAuto(); if (i === 't-in') F.inTyped = true; });
document.addEventListener('change', async e => {
  const t = e.target, v = t.value;
  if (t.id === 'fcat' || t.id === 'fcur') { ui[t.id.slice(1)] = v; $('#list').innerHTML = activityList(); }
  else if (t.id === 'pick-y') pickSheet(F.mode, v); else if (t.id === 'icat') { ui.icat = v; render(); } else if (t.id === 'e-cur') { drawFx(); if ($('#e-acc') && !F.accPicked && F.isNew) $('#e-acc').value = accFor(v); } else if (t.id === 'e-acc') F.accPicked = true;
  else if (t.id === 't-from' || t.id === 't-to') transferAuto(true); else if (t.id === 'i-acc') F.imp.acc = v; else if (t.id === 'l-cat') F.usual(); else if (t.id === 'g-type') F.kind();
  else if (t.id === 's-add' && v) { setS({ currencies: [...S().currencies, v] }); settingsSheet(); await refreshRates(true); if (F && $('#s-main')) settingsSheet(); }
  else if (t.id === 's-main') { const s = S(), r = Core.rebase(s.rates, s.main, v); if (!r) { t.value = s.main; return toast(`Set a rate for ${v} first`); } setS({ main: v, rates: r }); settingsSheet(); render(); refreshRates(true); }
  else if (t.dataset.acc) { if (v.trim()) { Store.put({ ...Store.get(t.dataset.acc), name: v.trim() }); $('#sheet-title').textContent = v.trim(); render(); } }
  else if (t.dataset.rate) { const n = rateIn(t.id); if (n) { setS({ rates: { ...S().rates, [t.dataset.rate]: n } }); render(); toast('Rate saved'); } }
  else if (t.dataset.col) { F.imp.c[t.dataset.col] = +v; importSheet(); } else if (t.id === 'i-cur') { F.imp.cur = v; F.imp.acc = ''; importSheet(); } else if (t.id === 'i-order') { F.imp.c.order = v; importSheet(); } else if (t.id === 'i-flip') { F.imp.flip = !!v; importSheet(); }
  else if (t.id === 'f-csv' && t.files[0]) {
    const buf = await t.files[0].arrayBuffer(); let x; try { x = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { x = new TextDecoder('windows-1252').decode(buf); }
    const rows = Core.parseCSV(x); if (rows.length < 2) return toast('That file has no rows MonetMore can read'); F = { imp: { rows, c: Core.guessColumns(rows) } }; importSheet();
  } else if (t.id === 'f-json' && t.files[0]) {
    try { const j = JSON.parse(await t.files[0].text()); if (j.app !== 'monetmore' || !Array.isArray(j.records)) throw 0; const ch = Core.merge(Store.all(), j.records.filter(r => r && r.id && r.type)); await Store.putRaw(ch); closeSheet(); toast(ch.length ? `Backup restored, ${ch.length} records updated` : 'Everything in that backup is already here'); }
    catch { toast('That is not a MonetMore backup'); }
  }
});
const tip = $('#tip'), showTip = e => { const r = e.target.closest?.('[data-tip]'); if (!r) return tip.hidden = true; tip.textContent = r.dataset.tip; tip.hidden = false; tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, e.clientX - tip.offsetWidth / 2)) + 'px'; tip.style.top = Math.max(8, e.clientY - tip.offsetHeight - 22) + 'px'; };
document.addEventListener('pointermove', showTip); document.addEventListener('pointerdown', showTip); addEventListener('scroll', () => tip.hidden = true, { passive: true });
let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; render(); } });
function wake() { if (document.hidden || !S()?.ready) return; if (last !== today()) { if (ui.month === last.slice(0, 7)) ui.month = thisMonth(); if (ui.imonth === last.slice(0, 7)) ui.imonth = thisMonth(); if (ui.range === last.slice(0, 4)) ui.range = today().slice(0, 4); last = today(); runRecurring(); if (!F) render(); } refreshRates().then(fixPastRates); }
document.addEventListener('visibilitychange', wake); addEventListener('online', wake);
Store.onerror = () => toast('Could not save. Your phone may be out of space.');

// ---------- start
function sample() {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, out = [], T = today(), fx = { to: 'EUR', per: 6.2 };
  const add = (date, catId, desc, eur, o = {}) => { if (!o.recId) eur *= 1 - (+T.slice(0, 4) - +date.slice(0, 4)) * .07; if (date <= T) out.push({ type: 'tx', kind: 'expense', date, catId, desc, note: '', currency: 'EUR', amount: Math.round(eur * 100), ...o, ...(o.currency ? { fx } : {}) }); }, R = { currency: 'BRL' };
  const recs = [['home', 'Rent', 890, 1], ['fees', 'Health insurance', 46, 6]].map(([catId, desc, e, d]) => ({ id: 'rec-' + desc, type: 'rec', freq: 'monthly', anchor: `${Core.addMonths(T.slice(0, 7), -35)}-0${d}`, last: T, tpl: { kind: 'expense', catId, desc, note: '', currency: 'EUR', amount: e * 100 } }));
  for (let i = 35; i >= 0; i--) {
    const m = Core.addMonths(T.slice(0, 7), -i), busy = [1, .8, 1.25, .9, 1.1, .75, 1.35][i % 7], d = n => `${m}-${String(Math.min(n, Core.daysIn(m))).padStart(2, '0')}`;
    recs.forEach(r => add(d(+r.anchor.slice(8)), r.tpl.catId, r.tpl.desc, r.tpl.amount / 100, { recId: r.id }));
    add(d(1), 'salary', 'Salary', 2650, { kind: 'income' }); if (i % 3 === 1) add(d(12), 'otherin', 'Freelance project', 2480, { kind: 'income', ...R });
    add(d(4), 'fun', 'Netflix', 13.99); add(d(8), 'home', 'Electricity', 48 + rnd() * 25); add(d(10), 'transport', 'Metro pass', 40); add(d(15), 'family', 'Gift for mom', 180 + rnd() * 220, { ...R, note: 'Pix #family' });
    for (let k = 0; k < 6; k++) add(d(2 + k * 5), 'groceries', ['Lidl', 'Continente', 'Pingo Doce'][k % 3], (28 + rnd() * 34) * busy);
    for (let k = 0; k < 5 + (i ? 0 : 2); k++) add(d(3 + k * 4), 'eating', ['Café Central', 'Sushi with friends', 'Pizza night'][k % 3], (9 + rnd() * 28) * busy);
    add(d(13), 'transport', 'Uber', 8 + rnd() * 9); add(d(18), 'health', 'Pharmacy', 7 + rnd() * 20); if (i % 2) add(d(21), 'shopping', 'Zara', (40 + rnd() * 90) * busy); if (i % 12 === 5) add(d(9), 'travel', 'TAP flight', 640, { note: 'Lisbon to São Paulo #brazil' }); if (i % 12 === 5) add(d(17), 'travel', 'Hotel Ipanema', 1450, { ...R, note: '3 nights #brazil' });
  }
  const A = (id, name, currency, amount) => ({ id, type: 'account', name, currency, createdAt: currency === 'EUR' ? 1 : 2, points: [{ date: Core.addDays(T, -400), amount, at: 0, eod: true }] });
  Store.putMany([A('acc-eur', 'Everyday account', 'EUR', 240000), A('acc-brl', 'Brazil account', 'BRL', 310000), ...[250, 130, 20].map(n => ({ type: 'transfer', from: 'acc-eur', to: 'acc-brl', out: 25000, in: 155000, date: Core.addDays(T, -n), note: 'Sent to Brazil' }))]);
  const y = +T.slice(0, 4), l = (c, a) => ({ id: 'limit:' + c, type: 'limit', catId: c, amount: a * 100, currency: 'EUR' });
  Store.putMany([...out, ...recs, l('*', 1700), l('groceries', 280), l('eating', 140), l('transport', 80), { type: 'goal', gtype: 'yearSave', name: `Save in ${y}`, amount: 1500000, currency: 'EUR', year: y }, { type: 'goal', gtype: 'yearCap', name: 'Travel budget', catId: 'travel', amount: 120000, currency: 'EUR', year: y }, { type: 'goal', gtype: 'yearSave', name: `Save in ${y + 1}`, amount: 1800000, currency: 'EUR', year: y + 1 }, { id: 'pot', type: 'goal', gtype: 'pot', name: 'Trip to Bahia', amount: 900000, currency: 'BRL', due: `${y + 1}-07-01` }, ...[200000, 85000].map((a, i) => ({ type: 'contrib', goalId: 'pot', amount: a, date: Core.addMonths(T, -i - 1), note: '' }))]);
}
(async () => {
  let ok = true; try { await Store.init(PREVIEW); } catch { ok = false; await Store.init(true); }
  if (!Store.has('settings')) Store.putMany([{ id: 'settings', type: 'settings', main: 'EUR', currencies: ['EUR', 'BRL'], rates: PREVIEW ? { BRL: 6.2 } : {}, ready: PREVIEW }, ...CATS.map(([id, name, icon, color, inc], order) => ({ id, type: 'cat', name, icon, color, kind: inc ? 'income' : 'expense', order }))]);
  if (PREVIEW) sample();
  if (!S().ready) openSheet('Welcome to MonetMore', `<div class="art lilies band" aria-hidden="true"></div><p class="soft">Your entries stay on this phone. Choose your currencies to begin.</p><label for="w-main">Main currency, used for totals</label><select id="w-main">${opts(CURRENCIES.map(c => [c, c]), 'EUR')}</select><label for="w-second">Second currency (add more later)</label><select id="w-second"><option value="">None</option>${opts(CURRENCIES.map(c => [c, c]), 'BRL')}</select><button class="btn" data-act="start">Start</button>`, { locked: true });
  else { runRecurring(); render(); refreshRates().then(fixPastRates); }
  if (!ok) toast('This browser is blocking storage, so nothing will be saved');
  if (!PREVIEW && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
}
