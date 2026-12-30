const t = require('node:test'), a = require('node:assert/strict'), C = require('../core.js');
const S = { main: 'EUR', rates: { BRL: 6 } }, cats = [{ id: 'groceries', kind: 'expense', name: 'Groceries' }, { id: 'transport', kind: 'expense', name: 'Transport' }, { id: 'fun', kind: 'expense', name: 'Fun' }];
const x = (date, amount, catId = 'groceries', o = {}) => ({ id: date + amount + catId + Math.random(), type: 'tx', kind: 'expense', date, amount, currency: 'EUR', catId, desc: '', ...o });
t('amount formats', () => { for (const [s, n] of [['12.5', 12.5], ['12,50', 12.5], ['1.234,56', 1234.56], ['1,234.56', 1234.56], ['1.234', 1234], ['1.234.567', 1234567], ['-R$ 1.234,56', -1234.56], ['(5.00)', -5], ['0.125', .125], ['abc', null]]) a.equal(C.parseAmount(s), n, s); });
t('currency uses the rate saved with the expense', () => {
  a.equal(C.value(x('2026-01-01', 6000, 'fun', { currency: 'BRL' }), S), 10);
  a.equal(C.value(x('2026-01-01', 6000, 'fun', { currency: 'BRL', fx: { to: 'EUR', per: 5 } }), S), 12);
  const r = C.rebase({ BRL: 6, USD: 1.2 }, 'EUR', 'BRL'); a.ok(Math.abs(r.EUR - 1 / 6) < 1e-9 && Math.abs(r.USD - .2) < 1e-9);
  a.ok(Math.abs(C.value(x('2026-01-01', 1000), { main: 'BRL', rates: r }) - 60) < 1e-9);
  a.ok(Math.abs(C.value(x('2026-01-01', 6000, 'fun', { currency: 'USD', fx: { to: 'EUR', per: 1.2 } }), { main: 'BRL', rates: r }) - 300) < 1e-9);
});
t('months clamp', () => { a.equal(C.addMonths('2026-01-31', 1), '2026-02-28'); a.equal(C.addMonths('2026-12', 1), '2027-01'); a.equal(C.addMonths('2026-03-31', -1), '2026-02-28'); });
t('suggestions: words, then history wins, unconfirmed ignored', () => {
  a.equal(C.suggest('Uber to airport', [], cats)[0].id, 'transport');
  a.equal(C.suggest('Uber', [x('2026-01-01', 1, 'fun', { desc: 'Uber' })], cats)[0].id, 'fun');
  a.equal(C.suggest('Uber', [x('2026-01-01', 1, 'fun', { desc: 'Uber', auto: true })], cats)[0].id, 'transport');
  a.deepEqual(C.suggest('zzz', [], cats), []);
});
t('limits', () => {
  const l = { catId: 'groceries', amount: 30000, currency: 'EUR' };
  let s = C.limitStatus(l, [x('2026-06-02', 10000), x('2026-06-10', 5000)], S, '2026-06', '2026-06-10'); a.equal(s.projected, 450); a.equal(s.hit, 20); a.equal(s.state, 'near');
  s = C.limitStatus(l, [x('2026-06-01', 20000, 'groceries', { recId: 'r' })], S, '2026-06', '2026-06-10'); a.equal(s.hit, null); a.equal(s.projected, 200);
  a.equal(C.limitStatus(l, [x('2026-06-01', 30001)], S, '2026-06', '2026-06-10').state, 'over');
});
t('goals per year and pots', () => {
  const inc = x('2026-02-01', 500000, 'salary', { kind: 'income' }), txs = [inc, x('2026-03-01', 200000), x('2025-03-01', 999999)];
  let g = C.goalStatus({ gtype: 'yearSave', year: 2026, amount: 600000, currency: 'EUR' }, [], txs, S, '2026-07-02'); a.equal(g.done, 3000); a.equal(g.months, 6); a.equal(g.perMonth, 500);
  g = C.goalStatus({ gtype: 'yearCap', year: 2026, catId: '*', amount: 150000, currency: 'EUR' }, [], txs, S, '2026-07-02'); a.equal(g.state, 'over');
  g = C.goalStatus({ gtype: 'yearSave', year: 2027, amount: 600000, currency: 'EUR' }, [], txs, S, '2026-12-30'); a.equal(g.done, 0); a.equal(g.perMonth, 500); a.equal(g.state, 'ok');
  g = C.goalStatus({ id: 'g', gtype: 'pot', amount: 120000, currency: 'BRL', due: '2026-12-31' }, [{ goalId: 'g', amount: 20000 }], [], S, '2026-08-10'); a.equal(g.months, 5); a.equal(g.perMonth, 200);
});
t('repeating bills', () => {
  const r = { id: 'r', freq: 'monthly', anchor: '2026-01-31', last: '2026-01-31', tpl: { desc: 'Rent' } };
  a.deepEqual(C.dueRecurring(r, '2026-04-30', () => false).map(t => t.date), ['2026-02-28', '2026-03-31', '2026-04-30']);
  a.equal(C.dueRecurring(r, '2026-04-30', id => id === 'r:2026-03-31').length, 2);
});
t('bank CSV: Portuguese layout with lines above the header', () => {
  const rows = C.parseCSV('Conta;123\n\nData;Descrição;Débito;Crédito\n13/05/2026;"Pingo ""Doce""";1.012,50;\n14/05/2026;Salário;;2.000,00\nTotal;;;\n'), c = C.guessColumns(rows), r = C.readStatement(rows, c);
  a.deepEqual(r.items, [{ date: '2026-05-13', desc: 'Pingo "Doce"', amount: 1012.5, kind: 'expense' }, { date: '2026-05-14', desc: 'Salário', amount: 2000, kind: 'income' }]); a.equal(r.bad, 1);
});
t('bank CSV: Nubank style and US dates', () => {
  let rows = C.parseCSV('Data,Valor,Identificador,Descrição\n01/12/2026,-45.90,abc,Uber\n'); a.deepEqual(C.readStatement(rows, C.guessColumns(rows)).items[0], { date: '2026-12-01', desc: 'Uber', amount: 45.9, kind: 'expense' });
  rows = C.parseCSV('Date,Description,Amount\n05/13/2026,Shop,-3.00\n'); a.equal(C.readStatement(rows, C.guessColumns(rows)).items[0].date, '2026-05-13');
  a.equal(C.parseDate('31/02/2026'), null);
});
t('merge keeps the newest', () => a.deepEqual(C.merge([{ id: 1, updatedAt: 5 }, { id: 2, updatedAt: 5 }], [{ id: 1, updatedAt: 9 }, { id: 2, updatedAt: 1 }, { id: 3 }]).map(r => r.id), [1, 3]));
t('insights', () => {
  const txs = []; for (const m of ['2026-03', '2026-04', '2026-05']) txs.push(x(m + '-03', 5000), x(m + '-05', 999, 'fun', { desc: 'Netflix' }));
  txs.push(x('2026-06-03', 10000));
  const r = C.insights({ txs, cats, limits: [], goals: [], contribs: [], recs: [] }, S, '2026-06-10', v => v.toFixed(2)).map(i => i.title);
  a.ok(r.includes('Groceries is up 100%')); a.ok(r.includes('Netflix looks like a repeating bill'));
});
t('changed limits leave earlier months alone', () => {
  const old = { catId: 'groceries', amount: 10000, currency: 'EUR', createdAt: +new Date(2026, 1, 5) }; let l = { ...old, ...C.changeLimit(old, 20000, 'EUR', '2026-06') };
  a.equal(C.limitAt(l, '2026-05').amount, 10000); a.equal(C.limitAt(l, '2026-06').amount, 20000);
  l = { ...l, ...C.changeLimit(l, 30000, 'EUR', '2026-06') }; a.equal(l.past.length, 1); l = { ...l, ...C.changeLimit(l, 40000, 'EUR', '2026-08') };
  a.deepEqual(['2026-05', '2026-07', '2026-08'].map(m => C.limitAt(l, m).amount), [10000, 30000, 40000]);
});
t('year in words compares the same days', () => {
  const r = C.yearInsights({ txs: [x('2025-02-01', 10000), x('2025-11-01', 90000), x('2026-02-01', 15000)], cats }, S, 2026, '2026-06-10', v => v.toFixed(2)); a.equal(r[0].title, 'Spending is up 50% on 2025');
});
t('summary compares the same days', () => {
  const txs = [x('2026-05-02', 10000), x('2026-05-28', 90000), x('2026-06-02', 15000), x('2025-01-01', 5000), x('2025-12-01', 5000), x('2026-06-01', 40000, 'salary', { kind: 'income' })];
  let r = C.summary(txs, S, '2026-06', '2026-06-10'); a.deepEqual([r.out, r.before, r.diff, r.kept], [150, 100, 50, 250]);
  r = C.summary(txs, S, '2026', '2026-06-10'); a.deepEqual([r.out, r.before], [1150, 50]); r = C.summary(txs, S, '2025', '2026-06-10'); a.deepEqual([r.out, r.before, r.cur], [100, 0, false]);
});
t('balances: points, entries, currencies and transfers', () => {
  const e = { id: 'e', currency: 'EUR', points: [{ date: '2026-06-10', amount: 100000, at: 100, eod: false }] }, b = { id: 'b', currency: 'BRL', points: [{ date: '2026-06-09', amount: 60000, at: 100, eod: true }] }, A = [e, b];
  const txs = [x('2026-06-01', 5000, 'fun', { createdAt: 999 }), x('2026-06-10', 1000, 'fun', { createdAt: 50 }), x('2026-06-10', 2000, 'fun', { createdAt: 200 }), x('2026-06-11', 6000, 'fun', { currency: 'BRL' }), x('2026-06-11', 6000, 'fun', { currency: 'BRL', accId: 'e', fx: { to: 'EUR', per: 5 } }),
    x('2026-06-12', 10000, 'salary', { kind: 'income' }), x('2026-06-12', 700, 'fun', { accId: 'none' }), x('2026-06-12', 700, 'fun', { accId: 'gone' }), x('2026-06-20', 9999)], tr = [{ from: 'e', to: 'b', out: 10000, in: 60000, date: '2026-06-12' }];
  const r = C.balances(e, A, txs, tr, S, '2026-06-13'); a.deepEqual(r.map(d => d.bal), [980, 968, 968, 968]); a.equal(r[2].moves.length, 2);
  a.deepEqual(C.balances(b, A, txs, tr, S, '2026-06-13').map(d => d.bal), [600, 600, 540, 1140, 1140]);
  a.deepEqual(C.totalSeries(A, txs, tr, S, '2026-06-12').map(d => d.bal), [100, 1080, 1058, 1158]);
  const fixed = { ...e, points: [...e.points, { date: '2026-06-12', amount: 90000, at: 1, eod: true }] }; a.deepEqual(C.balances(fixed, A, txs, tr, S, '2026-06-13').map(d => d.bal), [980, 968, 900, 900]);
  a.deepEqual(C.balances(e, A, txs, tr, S, '2026-06-01'), []);
});
