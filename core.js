// Money logic only: no screen, no storage. Everything here is covered by test/core.test.js.
const Core = (() => {
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); };
  const daysIn = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  const addMonths = (s, n) => { // keeps the day, clamped to the month's length
    const [y, m, d] = s.split('-').map(Number), t = new Date(y, m - 1 + n, 1), ym = `${t.getFullYear()}-${pad(t.getMonth() + 1)}`;
    return d ? `${ym}-${pad(Math.min(d, daysIn(ym)))}` : ym;
  };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };

  // ---- currency. Amounts are whole minor units (cents); "per" = units of a currency for 1 unit of the main one.
  const dec = c => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: c }).resolvedOptions().maximumFractionDigits; } catch { return 2; } };
  const major = (minor, c) => minor / 10 ** dec(c);
  const minor = (maj, c) => Math.round(maj * 10 ** dec(c));
  function parseAmount(s) { // accepts 1234.56, 1.234,56, 1,234.56, 12,5
    s = String(s ?? '').replace(/[^\d.,\-()]/g, '');
    const neg = /^\(|-/.test(s);
    s = s.replace(/[()\-]/g, '');
    const i = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
    if (i >= 0) {
      const sep = s[i], other = sep === '.' ? ',' : '.', tail = s.length - i - 1;
      const thousands = s.split(sep).length > 2 || (tail === 3 && !s.includes(other) && !/^0?[.,]/.test(s));
      s = thousands ? s.replace(/[.,]/g, '') : s.slice(0, i).replace(/[.,]/g, '') + '.' + s.slice(i + 1);
    }
    const n = parseFloat(s);
    return isNaN(n) ? null : neg ? -n : n;
  }
  const perOf = (c, S) => c === S.main ? 1 : S.rates?.[c] || null;
  const conv = (maj, c, S) => { const p = perOf(c, S); return p ? maj / p : null; };
  function value(t, S) { // a transaction in the main currency, at the rate saved with it
    const m = major(t.amount, t.currency);
    if (t.currency === S.main) return m;
    if (t.fx?.per) return t.fx.to === S.main ? m / t.fx.per : conv(m / t.fx.per, t.fx.to, S) ?? 0;
    return conv(m, t.currency, S) ?? 0;
  }
  function rebase(rates, oldMain, newMain) {
    const all = { ...rates, [oldMain]: 1 }, k = all[newMain], out = {};
    if (!k) return null;
    for (const c in all) if (c !== newMain) out[c] = all[c] / k;
    return out;
  }

  // ---- category suggestions
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const STOP = new Set('the and for with from compra pagamento payment card cartao pix transfer transferencia ltda lda www com pag debito credito purchase'.split(' '));
  const tokens = s => [...new Set(norm(s).split(' ').filter(w => w.length > 2 && !STOP.has(w)))];
  const WORDS = {
    groceries: 'supermarket supermercado mercado grocery groceries lidl aldi continente pingo doce mercadona carrefour auchan tesco rewe edeka spar intermarche minipreco hortifruti assai atacadao padaria bakery butcher talho acougue butchery feira',
    eating: 'restaurant restaurante cafe coffee starbucks mcdonald mcdonalds burger pizza sushi bar ifood glovo deliveroo doordash lunch dinner almoco jantar breakfast brunch lanchonete snack kfc subway',
    transport: 'uber bolt cabify taxi metro train comboio trem bus onibus autocarro fuel gasolina petrol galp repsol shell parking estacionamento toll pedagio portagem ticket viagem posto',
    home: 'rent aluguel renda mortgage ikea furniture condominio leroy merlin electricity electricidade luz water agua edp gas internet vodafone meo nos broadband phone claro vivo tim enel',
    health: 'pharmacy farmacia doctor medico dentist dentista hospital clinic clinica gym ginasio academia drogaria psychologist therapy',
    shopping: 'amazon zara shein clothes roupa shoes sapatos fnac worten decathlon primark mercadolivre shopee magalu hm uniqlo gift presente',
    fun: 'netflix spotify cinema movie disney hbo concert show game steam playstation youtube museum theatre teatro book livro livraria prime',
    travel: 'flight voo hotel airbnb booking tap ryanair easyjet latam azul gol hostel airport aeroporto',
    education: 'course curso school escola university faculdade udemy coursera tuition',
    family: 'mom dad mae pai family familia daycare creche pet vet',
    fees: 'fee tarifa tax imposto iof commission comissao interest juros insurance seguro',
    salary: 'salary salario payroll ordenado wage bonus',
    otherin: 'refund reembolso cashback dividend dividendo freelance'
  };
  const DICT = {}; for (const c in WORDS) for (const w of WORDS[c].split(' ')) DICT[w] = c;
  function suggest(text, txs, cats, kind = 'expense') {
    const ok = new Set(cats.filter(c => c.kind === kind && !c.deleted).map(c => c.id)), toks = tokens(text), full = norm(text);
    if (!toks.length) return [];
    const score = {}, why = {}, seen = {};
    for (const t of txs) {
      if (t.auto || t.deleted || !ok.has(t.catId)) continue; // learn only from choices the person made or confirmed
      if (norm(t.desc) === full) { score[t.catId] = (score[t.catId] || 0) + 5; why[t.catId] = 'history'; }
      for (const w of tokens(t.desc)) if (toks.includes(w)) ((seen[w] ||= {})[t.catId] ||= 0, seen[w][t.catId]++);
    }
    for (const w in seen) {
      const tot = Object.values(seen[w]).reduce((a, b) => a + b, 0);
      for (const c in seen[w]) { score[c] = (score[c] || 0) + 3 * seen[w][c] / tot * Math.min(1, .6 + tot / 5); why[c] = 'history'; }
    }
    for (const w of toks) {
      const c = DICT[w] || (w.endsWith('s') && DICT[w.slice(0, -1)]);
      if (c && ok.has(c)) { score[c] = (score[c] || 0) + 1; why[c] ||= 'word'; }
    }
    return Object.entries(score).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => ({ id, why: why[id] }));
  }

  // ---- totals
  const sum = (txs, S, f) => txs.reduce((a, t) => f(t) ? a + value(t, S) : a, 0);
  const inMonth = (ym, kind, cat) => t => t.date.startsWith(ym) && t.kind === kind && (!cat || cat === '*' || t.catId === cat);
  const spent = (txs, S, ym, cat) => sum(txs, S, inMonth(ym, 'expense', cat));
  const byCat = (txs, S, prefix, kind = 'expense') => {
    const o = {}; for (const t of txs) if (t.kind === kind && t.date.startsWith(prefix)) o[t.catId] = (o[t.catId] || 0) + value(t, S);
    return Object.entries(o).sort((a, b) => b[1] - a[1]);
  };
  const cumulative = (txs, S, ym, upto) => {
    const n = daysIn(ym), d = Array(n).fill(0);
    for (const t of txs) if (t.kind === 'expense' && t.date.startsWith(ym)) d[+t.date.slice(8) - 1] += value(t, S);
    let a = 0; return d.map(x => a += x).slice(0, upto || n);
  };

  // ---- bank accounts. "points" are balances the person confirmed: { date, amount, at, eod }.
  // From each point on, entries move the balance. Entries older than the point are already part of it.
  function accountOf(t, accounts) {
    if (t.accId) return accounts.find(a => a.id === t.accId) || null; // 'none' or a deleted account: no balance moves
    return accounts.find(a => a.currency === t.currency) || accounts[0] || null;
  }
  function amountIn(t, cur, S) { // an entry in the currency of the account that paid it
    const m = major(t.amount, t.currency);
    if (t.currency === cur) return m;
    if (t.fx?.per && t.fx.to === cur) return m / t.fx.per;
    const per = t.accFx?.cur === cur && t.accFx.to === S.main ? t.accFx.per : perOf(cur, S);
    return per ? value(t, S) * per : 0;
  }
  function balances(acc, accounts, txs, transfers, S, until) { // [{ date, bal, moves }] for every day since the first point
    const pts = [...acc.points].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at), first = pts[0]?.date, by = {}, out = [];
    if (!first || first > until) return out;
    const add = (r, amt, transfer) => { if (r.date >= first && r.date <= until) (by[r.date] ||= []).push({ r, amt, transfer }); };
    for (const t of txs) if (t.date >= first && accountOf(t, accounts)?.id === acc.id) add(t, (t.kind === 'income' ? 1 : -1) * amountIn(t, acc.currency, S));
    for (const x of transfers) { if (x.from === acc.id) add(x, -major(x.out, acc.currency), true); if (x.to === acc.id) add(x, major(x.in, acc.currency), true); }
    let bal = 0;
    for (let d = first; d <= until; d = addDays(d, 1)) {
      const p = pts.filter(p => p.date === d).at(-1), all = by[d] || [], moves = !p ? all : p.eod ? [] : all.filter(m => (m.r.createdAt || 0) > p.at);
      if (p) bal = major(p.amount, acc.currency);
      for (const m of moves) bal += m.amt;
      out.push({ date: d, bal, moves, set: !!p });
    }
    return out;
  }
  function totalSeries(accounts, txs, transfers, S, until) { // all accounts together, in the main currency at the current rate
    const m = new Map();
    for (const a of accounts) for (const x of balances(a, accounts, txs, transfers, S, until)) m.set(x.date, (m.get(x.date) || 0) + (conv(x.bal, a.currency, S) ?? 0));
    return [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([date, bal]) => ({ date, bal }));
  }

  // ---- monthly limits
  // A changed limit applies from this month on; earlier months keep the amount they had (l.past, oldest first).
  const limitAt = (l, ym) => ({ ...l, ...(l.past || []).find(p => p.until >= ym) });
  function changeLimit(old, amount, currency, thisMonth) {
    const until = addMonths(thisMonth, -1), past = [...(old?.past || [])];
    if (old && !old.deleted && (old.amount !== amount || old.currency !== currency) && iso(new Date(old.createdAt || 0)).slice(0, 7) < thisMonth && !past.some(p => p.until >= until)) past.push({ until, amount: old.amount, currency: old.currency });
    return { amount, currency, past: old?.deleted ? [] : past };
  }
  function limitStatus(l, txs, S, ym, today) {
    l = limitAt(l, ym);
    const limit = conv(major(l.amount, l.currency), l.currency, S) ?? 0, f = inMonth(ym, 'expense', l.catId);
    const now = spent(txs, S, ym, l.catId), n = daysIn(ym), cur = today.startsWith(ym), day = cur ? +today.slice(8) : n;
    const upto = sum(txs, S, t => f(t) && t.date <= today);
    const fixed = sum(txs, S, t => f(t) && t.date <= today && t.recId), rate = (upto - fixed) / day; // repeating bills are not a daily pace
    const projected = cur ? Math.max(now, fixed + rate * n) : now;
    let hit = null;
    if (cur && day >= 5 && now < limit && projected > limit && rate > 0) hit = Math.min(n, Math.max(day + 1, Math.ceil((limit - fixed) / rate)));
    const pct = limit ? now / limit : 0;
    return { limit, spent: now, left: limit - now, pct, projected, hit, state: now > limit ? 'over' : pct >= .8 || hit ? 'near' : 'ok' };
  }

  // ---- goals: 'pot' (put money aside), 'yearSave' (income minus spending in a year), 'yearCap' (spend at most, in a year)
  function goalStatus(g, contribs, txs, S, today) {
    const target = major(g.amount, g.currency);
    if (g.gtype === 'pot') {
      const done = contribs.filter(c => c.goalId === g.id).reduce((a, c) => a + major(c.amount, g.currency), 0), left = Math.max(0, target - done);
      let months = null;
      if (g.due) { const [y, m] = g.due.split('-').map(Number), [ty, tm] = today.split('-').map(Number); months = Math.max(1, (y - ty) * 12 + m - tm + 1); }
      return { target, done, left, pct: target ? Math.max(0, done / target) : 0, months, perMonth: months ? left / months : null, currency: g.currency, late: !!g.due && g.due < today && left > 0, state: left <= 0 ? 'done' : 'ok' };
    }
    const y = String(g.year), t = conv(target, g.currency, S) ?? 0, out = sum(txs, S, t => t.kind === 'expense' && t.date.startsWith(y) && (g.gtype === 'yearSave' || g.catId === '*' || t.catId === g.catId));
    const done = g.gtype === 'yearCap' ? out : sum(txs, S, t => t.kind === 'income' && t.date.startsWith(y)) - out;
    const ty = today.slice(0, 4), len = (parse(`${+y + 1}-01-01`) - parse(`${y}-01-01`)) / 864e5;
    const elapsed = ty > y ? 1 : ty < y ? 0 : Math.min(1, (Math.round((parse(today) - parse(`${y}-01-01`)) / 864e5) + 1) / len);
    const months = ty > y ? 0 : ty < y ? 12 : 13 - +today.slice(5, 7), left = t - done, expected = t * elapsed;
    const state = g.gtype === 'yearCap' ? (done > t ? 'over' : elapsed === 1 ? 'done' : done > expected * 1.05 ? 'near' : 'ok')
      : done >= t && elapsed > 0 ? 'done' : elapsed === 1 ? 'over' : done < expected * .95 ? 'near' : 'ok';
    return { target: t, done, left, pct: t ? Math.max(0, done / t) : 0, expected, elapsed, months, perMonth: months ? Math.max(0, left) / months : null, currency: S.main, state };
  }

  // ---- repeating entries. The id is fixed per date, so two phones would never create the same bill twice.
  function dueRecurring(rec, today, has) {
    const out = [];
    if (rec.deleted || rec.paused) return out;
    for (let n = 0; n < 2000; n++) {
      const d = rec.freq === 'weekly' ? addDays(rec.anchor, 7 * n) : addMonths(rec.anchor, n * (rec.freq === 'yearly' ? 12 : 1));
      if (d > today) break;
      const id = `${rec.id}:${d}`;
      if (d > (rec.last || '') && !has(id)) out.push({ ...rec.tpl, id, type: 'tx', date: d, recId: rec.id });
    }
    return out;
  }

  // ---- insights: plain facts, most urgent first
  function insights({ txs, cats, limits, goals, contribs, recs }, S, today, money) {
    const ym = today.slice(0, 7), day = +today.slice(8), out = [], name = id => cats.find(c => c.id === id)?.name || 'Other';
    const add = (p, tone, title, text, go, tag) => out.push({ p, tone, title, text, go, tag });
    for (const l of limits) {
      const s = limitStatus(l, txs, S, ym, today), n = l.catId === '*' ? 'Total spending' : name(l.catId);
      if (s.state === 'over') add(100, 'bad', `${n} is over its limit`, `${money(s.spent)} spent of ${money(s.limit)}, ${money(-s.left)} too much.`, 'plan');
      else if (s.hit) add(90, 'warn', `${n} is on pace to pass its limit`, `At this pace you reach ${money(s.limit)} around day ${s.hit}. ${money(s.left)} is left.`, 'plan');
      else if (s.pct >= .8) add(80, 'warn', `${n} is close to its limit`, `${money(s.left)} left of ${money(s.limit)}.`, 'plan');
    }
    // compare with the same days of the last three months, using only months that have data
    const prev = [1, 2, 3].map(i => addMonths(ym, -i)).filter(m => txs.some(t => t.date.startsWith(m)));
    if (prev.length >= 2 && day >= 5) {
      const till = (m, c) => sum(txs, S, t => inMonth(m, 'expense', c)(t) && +t.date.slice(8) <= day), all = till(ym);
      const diffs = cats.filter(c => c.kind === 'expense').map(c => { const a = till(ym, c.id), b = prev.reduce((x, m) => x + till(m, c.id), 0) / prev.length; return { c, a, b, d: a - b }; })
        .filter(x => x.b > 0 && Math.abs(x.d) / x.b >= .2 && Math.abs(x.d) >= Math.max(10, all * .03)).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
      for (const x of diffs.slice(0, 3)) add(x.d > 0 ? 70 : 40, x.d > 0 ? 'warn' : 'good', `${x.c.name} is ${x.d > 0 ? 'up' : 'down'} ${Math.round(Math.abs(x.d) / x.b * 100)}%`, `${money(x.a)} by day ${day}, against a usual ${money(x.b)} (average of the last ${prev.length} months).`, `activity:${x.c.id}@${ym}`);
    }
    for (const g of goals) {
      const s = goalStatus(g, contribs, txs, S, today), cm = v => money(v, s.currency);
      if (s.late) add(75, 'warn', `${g.name} has passed its date`, `${cm(s.left)} still to go.`, 'plan:goals');
      else if (g.gtype === 'pot' && s.state !== 'done' && s.perMonth) add(35, 'info', `${g.name}: ${cm(s.perMonth)} a month gets you there`, `${cm(s.done)} saved, ${cm(s.left)} to go.`, 'plan:goals');
      else if (g.gtype !== 'pot' && String(g.year) === today.slice(0, 4) && (s.state === 'near' || s.state === 'over')) add(72, 'warn', g.gtype === 'yearCap' ? `${g.name} is ahead of plan` : `${g.name} is behind plan`, `${cm(s.done)} so far, against ${cm(s.expected)} expected by today.`, 'plan:goals', 'year');
    }
    const inc = sum(txs, S, inMonth(ym, 'income')), exp = spent(txs, S, ym);
    if (inc > 0) { const r = Math.round((inc - exp) / inc * 100); add(50, r >= 0 ? 'good' : 'bad', r >= 0 ? `You have kept ${r}% of this month's income` : `You have spent more than you earned this month`, `${money(inc)} in, ${money(exp)} out.`, null, 'sum'); }
    // same name, similar price, three months running, and not already set to repeat
    const g = {}; for (const t of txs) if (t.kind === 'expense' && !t.recId && t.date >= addMonths(ym, -3)) (g[norm(t.desc) + '|' + t.currency] ||= []).push(t);
    for (const k in g) {
      const a = g[k], ms = new Set(a.map(t => t.date.slice(0, 7))), lo = Math.min(...a.map(t => t.amount)), hi = Math.max(...a.map(t => t.amount));
      if (k[0] !== '|' && ms.size >= 3 && a.length === ms.size && hi <= lo * 1.1 && !recs.some(r => norm(r.tpl.desc) === norm(a[0].desc))) add(45, 'info', `${a[0].desc} looks like a repeating bill`, `About ${money(major(hi, a[0].currency), a[0].currency)} in ${ms.size} different months. Open one and set it to repeat.`, 'search:' + a[0].desc);
    }
    const big = txs.filter(t => inMonth(ym, 'expense')(t) && !t.recId).sort((a, b) => value(b, S) - value(a, S))[0];
    if (big && value(big, S) > exp * .1) add(30, 'info', `Largest one-off: ${big.desc || name(big.catId)}`, `${money(value(big, S))}, or ${Math.round(value(big, S) / exp * 100)}% of this month's spending.`, 'search:' + big.desc);
    const foreign = sum(txs, S, t => inMonth(ym, 'expense')(t) && t.currency !== S.main);
    if (foreign > 0 && exp) add(20, 'info', `${Math.round(foreign / exp * 100)}% of spending was in other currencies`, `${money(foreign)} at the rates saved with each expense.`);
    return out.sort((a, b) => b.p - a.p);
  }

  // Totals for a month or a year, against the same days of the one before.
  function summary(txs, S, key, today) {
    const yr = key.length === 4, prev = yr ? String(key - 1) : addMonths(key, -1), cur = today.startsWith(key), at = key.length, f = (k, kind) => t => t.kind === kind && t.date.startsWith(k);
    const out = sum(txs, S, f(key, 'expense')), inc = sum(txs, S, f(key, 'income')), before = sum(txs, S, t => f(prev, 'expense')(t) && (!cur || t.date.slice(at) <= today.slice(at)));
    return { out, inc, kept: inc - out, before, prev, cur, diff: out - before };
  }
  // One year in plain words. The current year is compared with the same days of the year before.
  function yearInsights({ txs, cats }, S, year, today, money) {
    const out = [], y = String(year), p = String(year - 1), cur = today.startsWith(y), md = cur ? today.slice(4) : '-12-31', vs = cur ? `by this day in ${p}` : `in ${p}`;
    const add = (tone, title, text, go, tag) => out.push({ tone, title, text, go, tag }), till = (yr, kind, cat) => sum(txs, S, t => t.kind === kind && t.date.startsWith(yr) && t.date <= yr + md && (!cat || t.catId === cat));
    const exp = till(y, 'expense'), inc = till(y, 'income'), before = till(p, 'expense');
    if (before && exp) { const d = Math.round((exp - before) / before * 100); add(d > 5 ? 'warn' : d < -5 ? 'good' : 'info', d ? `Spending is ${d > 0 ? 'up' : 'down'} ${Math.abs(d)}% on ${p}` : `Spending matches ${p}`, `${money(exp)}, against ${money(before)} ${vs}.`, null, 'sum'); }
    if (inc) { const r = Math.round((inc - exp) / inc * 100); add(r >= 0 ? 'good' : 'bad', r >= 0 ? `You kept ${r}% of your income` : 'You spent more than you earned', `${money(inc)} in, ${money(exp)} out.`, null, 'sum'); }
    if (cur && exp) { // a forecast needs some months behind it, and is pointless in the last weeks
      const len = daysIn(y + '-02') + 337, el = (Math.round((parse(today) - parse(y + '-01-01')) / 864e5) + 1) / len;
      if (el >= .15 && el <= .95) add('info', `On pace to spend ${money(exp / el)} in ${y}`, `Based on ${money(exp)} in the first ${Math.round(el * 100)}% of the year.`);
    }
    if (before) for (const x of cats.filter(c => c.kind === 'expense').map(c => ({ c, a: till(y, 'expense', c.id), b: till(p, 'expense', c.id) })).filter(x => x.b && Math.abs(x.a - x.b) >= Math.max(20, exp * .01)).sort((m, n) => Math.abs(n.a - n.b) - Math.abs(m.a - m.b)).slice(0, 3))
      add(x.a > x.b ? 'warn' : 'good', `${x.c.name}: ${money(Math.abs(x.a - x.b))} ${x.a > x.b ? 'more' : 'less'} than ${p}`, `${money(x.a)}, against ${money(x.b)} ${vs}.`, `activity:${x.c.id}@${y}`);
    const ms = Array.from({ length: 12 }, (_, i) => `${y}-${pad(i + 1)}`).map(m => [m, sum(txs, S, t => t.kind === 'expense' && t.date.startsWith(m) && t.date <= today)]).filter(m => m[1]).sort((a, b) => b[1] - a[1]);
    if (ms.length > 2) add('info', `${new Intl.DateTimeFormat('en-GB', { month: 'long' }).format(parse(ms[0][0]))} was the most expensive month`, `${money(ms[0][1])}, against ${money(exp / ms.length)} in an average month.`, `activity:@${ms[0][0]}`);
    return out;
  }

  // ---- bank statements (CSV)
  function parseCSV(text) {
    text = text.replace(/^\ufeff/, '');
    const head = text.split(/\r?\n/).slice(0, 15).join('\n'), sep = [';', '\t', ','].map(s => [s, head.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
  }
  function parseDate(s, order = 'dmy') {
    let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s), y, mo, d;
    if (m) [, y, mo, d] = m; else {
      m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s); if (!m) return null;
      [, d, mo, y] = m; if (order === 'mdy') [d, mo] = [mo, d]; if (y.length === 2) y = '20' + y;
    }
    const r = `${y}-${pad(+mo)}-${pad(+d)}`;
    return +mo >= 1 && +mo <= 12 && +d >= 1 && +d <= daysIn(`${y}-${pad(+mo)}`) ? r : null;
  }
  function guessColumns(rows) {
    const find = (h, re) => h.findIndex(c => re.test(norm(c)));
    let hi = rows.slice(0, 15).findIndex(r => find(r, /\b(date|data|fecha|datum)\b/) >= 0 && r.length > 2); // banks often put lines above the real header
    const h = hi >= 0 ? rows[hi] : [], o = { header: hi, date: find(h, /\b(date|data|fecha|datum)\b/), desc: find(h, /desc|merchant|payee|histor|name|estabelec|detail|title|moviment|lancamento/), amount: find(h, /amount|valor|montante|importancia|value|importe|betrag/), debit: find(h, /debit|saida|paid out/), credit: find(h, /credit|entrada|paid in/) };
    const body = rows.slice(hi + 1, hi + 40), s = body[0] || [];
    if (o.date < 0) o.date = s.findIndex(c => parseDate(c) || parseDate(c, 'mdy'));
    if (o.amount < 0 && o.debit < 0) o.amount = s.findIndex((c, i) => i !== o.date && /^[^a-z]*\d[\d.,]*[^a-z]*$/i.test(c));
    if (o.desc < 0) o.desc = s.findIndex((c, i) => i !== o.date && i !== o.amount && /[a-z]{3}/i.test(c));
    if (o.amount >= 0) o.debit = o.credit = -1;
    o.order = body.some(r => parseDate(r[o.date] || '') === null && parseDate(r[o.date] || '', 'mdy')) ? 'mdy' : 'dmy';
    return o;
  }
  function readStatement(rows, c, flip) {
    let bad = 0; const out = [];
    for (const r of rows.slice(c.header + 1)) {
      const date = parseDate(r[c.date] || '', c.order);
      let a = c.amount >= 0 ? parseAmount(r[c.amount]) : null;
      if (c.amount < 0) { const d = parseAmount(r[c.debit]), k = parseAmount(r[c.credit]); a = d ? -Math.abs(d) : k ? Math.abs(k) : null; }
      if (!date || !a) { bad++; continue; }
      if (flip) a = -a;
      out.push({ date, desc: r[c.desc] || '', amount: Math.abs(a), kind: a < 0 ? 'expense' : 'income' });
    }
    return { items: out, bad };
  }
  // The newest version of each record wins. Used by restore today, and by sync between phones later.
  function merge(local, incoming) {
    const m = new Map(local.map(r => [r.id, r])), changed = [];
    for (const r of incoming) { const l = m.get(r.id); if (!l || (r.updatedAt || 0) > (l.updatedAt || 0)) changed.push(r); }
    return changed;
  }
  return { iso, parse, daysIn, addMonths, addDays, dec, major, minor, parseAmount, perOf, conv, value, rebase, norm, suggest, sum, spent, byCat, cumulative, limitStatus, goalStatus, dueRecurring, insights, yearInsights, summary, accountOf, amountIn, balances, totalSeries, limitAt, changeLimit, parseCSV, parseDate, guessColumns, readStatement, merge };
})();
if (typeof module !== 'undefined') module.exports = Core;
