// Finance tab (Brain DEV-61115.01, D-147 A): the Finance Desk drawn from the figures a
// monthly close publishes to a private Cloudflare store. This file is code only; every
// figure arrives from /api/brain/finance behind Cloudflare Access.
//
// The calculations are exported and free of the DOM so the tests can run them on
// synthetic data (tests/brain-finance.test.mjs). No imports.

// ---- calculations ----------------------------------------------------------------------

const DAY = 86400000;
const r2 = (v) => Math.round(v * 100) / 100 + 0; // + 0 turns −0 into 0
const sum = (rows, f) => rows.reduce((s, r) => s + (+f(r) || 0), 0);
const toDate = (s) => new Date(`${s}T00:00:00Z`);
const iso = (d) => d.toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / DAY) + 1;
export const daysInMonth = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();

// Groups that are spending of one kind or another. Moves between own accounts, money in and
// loan proceeds are not money out. Business spending (Brain DEV-61121.01) is owed back by a
// business, so it has a section of its own and stays out of the household's money out.
export const HOUSING = ['Housing', 'Property deals'];
export const BUSINESS = 'Business';
const NOT_OUT = ['Own accounts', 'Money in', 'Loan proceeds', BUSINESS];

export function monthsOf(txn) {
  return Array.from(new Set(txn.map((r) => r.month))).sort();
}

export function inView(r, p, skip = {}) {
  return (!p.month || r.month === p.month)
    && (!p.account || r.account === p.account)
    && (skip.group || !p.group || r.group === p.group)
    && (skip.category || !p.category || r.category === p.category);
}

// The dates shown, how many months that is, and how far through it the statements reach.
// For one month, `share` is the part of the month the statements cover (the pace line);
// for the whole year to date it is 1.
export function period(txn, p) {
  if (!txn.length) return null;
  const first = txn.reduce((m, r) => (r.date < m ? r.date : m), txn[0].date);
  const last = txn.reduce((m, r) => (r.date > m ? r.date : m), txn[0].date);
  let from = first, to = last, months, share = 1;
  if (p.month) {
    const start = `${p.month}-01`;
    const end = `${p.month}-${String(daysInMonth(p.month)).padStart(2, '0')}`;
    from = start;
    to = end > last ? last : end;
    const dim = daysInMonth(p.month);
    const covered = to < start ? 0 : daysBetween(start, to);
    months = 1;
    share = Math.min(1, covered / dim);
  } else {
    months = r2(daysBetween(from, to) / 30.4375);
  }
  return { from, to, days: Math.max(0, daysBetween(from, to)), months, share, complete: share >= 1 };
}

export function totals(txn, p) {
  const rows = txn.filter((r) => inView(r, p, { group: true, category: true }));
  const of = (gs) => sum(rows.filter((r) => gs.includes(r.group)), (r) => r.amount);
  const toSort = rows.filter((r) => r.group === 'To sort');
  return {
    money_in: r2(of(['Money in'])),
    living: r2(-of(['Living'])),
    housing: r2(-of(HOUSING)),
    to_sort: r2(-of(['To sort'])),
    to_sort_rows: toSort.length,
    flagged_rows: rows.filter((r) => r.note && r.group !== 'To sort').length,
  };
}

// Status follows the Finance Desk sheet's rule: over budget, or more than 10 points ahead
// of the share of the period gone.
export function status(budget, actual, share) {
  if (!actual) return '';
  if (!budget) return 'no budget';
  if (actual > budget) return 'over';
  if (actual / budget > share + 0.1) return 'ahead of pace';
  return 'ok';
}

export function budgetRows(txn, budget, p, per) {
  const months = per ? per.months : 1;
  const share = per ? per.share : 1;
  const rows = txn.filter((r) => r.group === 'Living' && inView(r, p, { group: true, category: true }));
  const spent = new Map();
  for (const r of rows) spent.set(r.category, (spent.get(r.category) || 0) - (+r.amount || 0));
  const cats = budget.map((b) => b.category);
  for (const c of spent.keys()) if (!cats.includes(c)) cats.push(c);
  const out = cats.map((c) => {
    const b = budget.find((x) => x.category === c);
    const monthly = b ? +b.monthly_budget || 0 : 0;
    const bud = r2(monthly * months);
    const actual = r2(spent.get(c) || 0);
    return { category: c, monthly_budget: monthly, budget: bud, actual, left: r2(bud - actual), used: bud ? actual / bud : null, status: status(bud, actual, share) };
  }).filter((r) => r.budget || r.actual).sort((a, b) => b.actual - a.actual);
  const tb = r2(sum(out, (r) => r.budget)), ta = r2(sum(out, (r) => r.actual));
  // Spending on lines with no budget still counts in the total, so the total can read over
  // when every budgeted line is fine; the page says how much that is.
  const loose = out.filter((r) => !r.budget && r.actual > 0);
  const total = { category: 'Living total', monthly_budget: r2(sum(out, (r) => r.monthly_budget)), budget: tb, actual: ta, left: r2(tb - ta), used: tb ? ta / tb : null, status: status(tb, ta, share), total: true,
    unbudgeted: r2(sum(loose, (r) => r.actual)), unbudgeted_rows: loose.length };
  return { rows: out, total, share };
}

export function monthly(txn, p) {
  const rows = txn.filter((r) => !p.account || r.account === p.account);
  return monthsOf(txn).map((m) => {
    const rs = rows.filter((r) => r.month === m);
    const of = (gs) => sum(rs.filter((r) => gs.includes(r.group)), (r) => r.amount);
    return { month: m, money_in: r2(of(['Money in'])), living: r2(-of(['Living'])), housing: r2(-of(HOUSING)), to_sort: r2(-of(['To sort'])) };
  });
}

export function byCategory(txn, p) {
  const rows = txn.filter((r) => inView(r, p, { group: true, category: true })
    && (p.group ? r.group === p.group : !NOT_OUT.includes(r.group)));
  const groups = new Map();
  for (const r of rows) {
    const g = groups.get(r.category) || { category: r.category, group: r.group, money_out: 0, transactions: 0 };
    g.money_out -= +r.amount || 0;
    g.transactions += 1;
    groups.set(r.category, g);
  }
  return Array.from(groups.values()).map((g) => ({ ...g, money_out: r2(g.money_out) }))
    .filter((g) => g.money_out > 0).sort((a, b) => b.money_out - a.money_out);
}

// What each business owes back for the period: one row per Business category (each listed
// category shows even with nothing in it, so every business is in view), money out, money
// back and the net. A category is "to forward" when its name says so; Business - personal
// is shown but is not owed by anyone.
export const forwards = (category) => /to forward/i.test(String(category || ''));
export function businessRows(txn, p, reg = []) {
  const rows = txn.filter((r) => r.group === BUSINESS && inView(r, p, { group: true, category: true }));
  const by = new Map();
  const add = (category, code) => { if (!by.has(category)) by.set(category, { category, code: code || '', out: 0, back: 0, transactions: 0 }); return by.get(category); };
  for (const c of reg) if (c.group === BUSINESS) add(c.category, c.code);
  for (const r of rows) {
    const g = add(r.category);
    const v = +r.amount || 0;
    if (v < 0) g.out -= v; else g.back += v;
    g.transactions += 1;
  }
  const out = Array.from(by.values()).map((g) => ({ ...g, out: r2(g.out), back: r2(g.back), owed: r2(g.out - g.back), forward: forwards(g.category) }))
    .sort((a, b) => (b.forward - a.forward) || String(a.code || 'ZZZ').localeCompare(String(b.code || 'ZZZ'), 'en', { numeric: true }) || a.category.localeCompare(b.category));
  const fw = out.filter((r) => r.forward), own = out.filter((r) => !r.forward);
  return { rows: out, to_forward: r2(sum(fw, (r) => r.owed)), personal: r2(sum(own, (r) => r.owed)), transactions: rows.length };
}

// Cash in everyday and bills accounts that offset no loan, and what it would save a year
// in an offset at the rate of the first open loan (the Finance Desk's "Loans and cash").
export function cashOffset(accounts, loans) {
  const cash = sum(accounts.filter((a) => a.type === 'Transaction' && a.offset === 'No' && +a.latest_balance > 0), (a) => a.latest_balance);
  const open = loans.filter((l) => l.status === 'Open');
  const loan = open[0] || loans[0] || null;
  const rate = loan ? +loan.rate || 0 : 0;
  return { cash: r2(cash), rate, loan: loan ? loan.loan : '', interest_a_year: r2((cash * rate) / 100) };
}

// ---- the Dashboard (Brain DEV-61201.01, D-165 A, D-166 A) --------------------------------
//
// The Dashboard reads the same published close as the Detail screen. Its scenarios work from
// the close's figures plus an optional `scenarios` part the close publishes beside them
// (income lines counted, loan repayments, the rental's rent, letting fee and holding costs);
// without that part the page still draws, from the figures alone, and says what is missing.

// Moves that are not the household's own money in or out.
const NOT_NET = ['Own accounts', 'Loan proceeds', BUSINESS];
const avg = (v, n) => (n ? v / n : 0);

// Months the statements cover from the first to the last day.
export function completeMonths(txn) {
  return monthsOf(txn).filter((m) => period(txn, { month: m }).complete);
}

// The months an average is taken over: the last three complete months, or as many as there are.
// With no complete month yet, the latest month stands in.
export function averageMonths(txn, n = 3) {
  const done = completeMonths(txn);
  if (done.length) return done.slice(-n);
  const all = monthsOf(txn);
  return all.length ? all.slice(-1) : [];
}

// Money in less money out for each month, as the statements show it.
export function netByMonth(txn) {
  return monthsOf(txn).map((m) => {
    const rows = txn.filter((r) => r.month === m && !NOT_NET.includes(r.group));
    const money_in = r2(sum(rows.filter((r) => r.group === 'Money in'), (r) => r.amount));
    const net = r2(sum(rows, (r) => r.amount));
    return { month: m, money_in, money_out: r2(money_in - net), net, complete: period(txn, { month: m }).complete };
  });
}

// Spending per Living category over some months, as a monthly figure.
function livingAverage(txn, months) {
  const set = new Set(months);
  const by = new Map();
  for (const r of txn) {
    if (r.group !== 'Living' || !set.has(r.month)) continue;
    by.set(r.category, (by.get(r.category) || 0) - (+r.amount || 0));
  }
  const out = new Map();
  for (const [c, v] of by) out.set(c, r2(avg(v, months.length)));
  return out;
}

// Budget pressure: the set budget against actual for each living line, for the month, the
// 3-month average or the year to date, sorted by dollars over. The lines with no budget are
// one row (`loose`), placed by its own dollars over, with its lines inside it.
export const PRESSURE = [['month', 'Month'], ['3m', '3-month average'], ['ytd', 'Year to date']];
export function pressure(txn, budget, basis, month) {
  let actual = new Map(), months = 1, share = 1, scope = [];
  if (basis === '3m') {
    scope = averageMonths(txn);
    actual = livingAverage(txn, scope);
  } else {
    const p = basis === 'ytd' ? {} : { month };
    const per = period(txn, p);
    if (per) { months = per.months; share = per.share; }
    scope = basis === 'ytd' ? monthsOf(txn) : [month];
    for (const r of txn) {
      if (r.group !== 'Living' || !inView(r, p, { group: true, category: true })) continue;
      actual.set(r.category, (actual.get(r.category) || 0) - (+r.amount || 0));
    }
  }
  const bud = new Map(budget.map((b) => [b.category, +b.monthly_budget || 0]));
  const cats = new Set([...budget.map((b) => b.category), ...actual.keys()]);
  const set = [], loose = [];
  for (const c of cats) {
    const b = r2((bud.get(c) || 0) * months);
    const a = r2(actual.get(c) || 0);
    if (!b && !a) continue;
    const row = { category: c, budget: b, actual: a, over: r2(a - b), used: b ? a / b : null, status: status(b, a, share) };
    (b ? set : loose).push(row);
  }
  const rows = set.slice();
  if (loose.some((r) => r.actual)) {
    loose.sort((a, b) => b.actual - a.actual);
    const a = r2(sum(loose, (r) => r.actual));
    rows.push({ category: 'No budget line', loose: loose, budget: 0, actual: a, over: a, used: null, status: a > 0 ? 'no budget' : '' });
  }
  rows.sort((a, b) => b.over - a.over || b.actual - a.actual);
  const over = rows.filter((r) => r.over > 0);
  return {
    basis, months: scope, share, rows,
    over: r2(sum(over, (r) => r.over)), over_lines: over.reduce((n, r) => n + (r.loose ? r.loose.filter((x) => x.actual > 0).length : 1), 0),
    budget: r2(sum(set, (r) => r.budget)), actual: r2(sum(rows, (r) => r.actual)),
  };
}

// The scenario assumptions, read defensively: a malformed part is treated as absent and the
// page says so, rather than drawing from half of it.
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export function scenarioOf(doc) {
  const s = doc && doc.scenarios;
  if (!s || typeof s !== 'object') return { ok: false, missing: true };
  const listOf = (v) => (Array.isArray(v) ? v : null);
  const income = listOf(s.income);
  const loans = listOf(s.loans);
  const r = s.rental && typeof s.rental === 'object' ? s.rental : null;
  const rental = r && num(r.rent_week) != null && num(r.rent_week) > 0 ? {
    name: String(r.name || 'The rental'),
    rent_week: num(r.rent_week),
    letting_fee_pct: Math.min(100, Math.max(0, num(r.letting_fee_pct) || 0)),
    holding: (listOf(r.holding) || []).filter((h) => h && num(h.monthly) != null).map((h) => ({ label: String(h.label || 'Holding costs'), monthly: num(h.monthly) })),
  } : null;
  return {
    ok: true,
    income: income ? income.map((x) => (typeof x === 'string' ? { category: x } : { category: String(x && x.category), monthly: num(x && x.monthly) })).filter((x) => x.category && x.category !== 'undefined') : null,
    loans: loans ? loans.filter((x) => x && x.loan).map((x) => ({ loan: String(x.loan), monthly: num(x.monthly) })) : null,
    eating_out: Array.isArray(s.eating_out) ? s.eating_out.map(String) : null,
    rental,
    assets: (listOf(s.assets) || []).filter((a) => a && num(a.value) != null).map((a) => ({ label: String(a.label || 'Asset'), value: num(a.value), as_at: String(a.as_at || ''), kind: String(a.kind || 'other'), property: a.property ? String(a.property) : '' })),
    owed: (listOf(s.owed) || []).filter((o) => o && o.category).map((o) => ({ label: String(o.label || o.category), category: String(o.category), opening: num(o.opening) })),
    meta: Array.isArray(s.meta) ? s.meta : [],
  };
}

export const SPENDING = [['budget', 'Strict budget'], ['eat', 'Budget + eating out'], ['actual', 'Actual, 3-month avg']];
export const RENTAL = [['leased', 'Leased'], ['empty', 'Empty'], ['rent', 'We pay rent']];
const EATING = /eat(ing)? out|restaurant|take ?away|dining/i;
const isOpen = (l) => /^open/i.test(String(l.status || ''));
export const WEEKS_A_MONTH = 52 / 12;

// One month on the assumptions: money in, then housing (loan repayments, the rental's holding
// costs and its rent), then each living line, to what is left over. Living lines follow the
// spending switch; the rental follows the rental switch.
export function waterfall(doc, { spend = 'actual', rental = 'leased' } = {}) {
  const txn = doc.transactions.rows;
  const sc = scenarioOf(doc);
  const months = averageMonths(txn);
  const set = new Set(months);
  const steps = [];
  // Money in: the income lines the assumptions count (each its own figure, or the average),
  // else every Money in line at its average.
  const inAvg = new Map();
  for (const r of txn) if (r.group === 'Money in' && set.has(r.month)) inAvg.set(r.category, (inAvg.get(r.category) || 0) + (+r.amount || 0));
  const income = (sc.ok && sc.income ? sc.income : Array.from(inAvg.keys()).map((category) => ({ category })))
    .map((x) => ({ label: x.category, amount: r2(x.monthly != null ? x.monthly : avg(inAvg.get(x.category) || 0, months.length)), fixed: x.monthly != null }))
    .filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount);
  const money_in = r2(sum(income, (x) => x.amount));
  steps.push({ kind: 'in', label: 'Money in', amount: money_in, parts: income });
  // Housing: the loans' repayments, then the rental.
  const loans = doc.loans.rows;
  const counted = sc.ok && sc.loans
    ? sc.loans.map((x) => { const l = loans.find((y) => y.loan === x.loan) || {}; return { label: x.loan, amount: r2(x.monthly != null ? x.monthly : +l.repayment_now || 0), property: l.property || '' }; })
    : loans.filter(isOpen).map((l) => ({ label: l.loan, amount: r2(+l.repayment_now || 0), property: l.property || '' }));
  for (const l of counted.filter((x) => x.amount > 0)) steps.push({ kind: 'housing', label: `${l.label} repayment`, amount: -l.amount });
  const rent = sc.ok && sc.rental ? sc.rental : null;
  if (rent) {
    const holding = r2(sum(rent.holding, (h) => h.monthly));
    if (holding) steps.push({ kind: 'housing', label: `${rent.name} holding costs`, amount: -holding, parts: rent.holding.map((h) => ({ label: h.label, amount: h.monthly })) });
    const monthRent = rent.rent_week * WEEKS_A_MONTH;
    if (rental === 'leased') steps.push({ kind: 'rent', label: `${rent.name} rent less ${rent.letting_fee_pct}% fees`, amount: r2(monthRent * (1 - rent.letting_fee_pct / 100)) });
    if (rental === 'rent') steps.push({ kind: 'housing', label: 'Rent we pay elsewhere', amount: -r2(monthRent) });
  }
  // Living: by the spending switch.
  const actual = livingAverage(txn, months);
  const eating = sc.ok && sc.eating_out ? new Set(sc.eating_out) : new Set(Array.from(new Set([...actual.keys(), ...doc.budget.rows.map((b) => b.category)])).filter((c) => EATING.test(c)));
  const lines = new Map();
  if (spend === 'actual') for (const [c, v] of actual) lines.set(c, v);
  else {
    for (const b of doc.budget.rows) if (+b.monthly_budget > 0) lines.set(b.category, +b.monthly_budget);
    if (spend === 'eat') for (const c of eating) lines.set(c, Math.max(lines.get(c) || 0, actual.get(c) || 0));
  }
  const living = Array.from(lines, ([category, v]) => ({ kind: 'living', label: category, category, amount: -r2(v), eating: eating.has(category) }))
    .filter((x) => x.amount < 0).sort((a, b) => a.amount - b.amount);
  steps.push(...living);
  const total = r2(sum(steps, (x) => x.amount));
  return {
    steps, left: total, money_in, months, spend, rental: rent ? rental : null, rentalName: rent ? rent.name : null,
    housing: r2(-sum(steps.filter((x) => x.kind === 'housing' || x.kind === 'rent'), (x) => x.amount)),
    living: r2(-sum(living, (x) => x.amount)),
    eating: Array.from(eating), assumed: sc.ok, scenario: sc,
  };
}

// Cash on hand less what the cards owe, and how long it lasts two ways: at the shortfall of
// the month the Dashboard's switches show (none when that month lands ahead), and with no
// money coming in at all (loan repayments, holding costs and living at the actual 3-month
// average).
const CASH = ['Transaction', 'Offset', 'Savings'];
export function runway(doc, month = null) {
  const acc = doc.accounts.rows;
  const known = acc.filter((a) => a.latest_balance != null && a.latest_balance !== '');
  const cash = r2(sum(known.filter((a) => CASH.includes(a.type) && +a.latest_balance > 0), (a) => a.latest_balance));
  const cards = r2(-sum(known.filter((a) => +a.latest_balance < 0), (a) => a.latest_balance));
  const w = waterfall(doc, { spend: 'actual', rental: 'empty' });
  const out = r2(w.housing + w.living);
  const net = r2(cash - cards);
  const left = month ? month.left : null;
  return { cash, cards, net, out, months: out > 0 ? Math.max(0, net) / out : null, left,
    shortfall: left != null && left < 0 ? Math.max(0, net) / -left : null, unknown: acc.length - known.length };
}

// Account balances the close can see: cash in everyday, bills, offset and savings accounts,
// what the cards owe, and how many balances it cannot see.
export function balances(doc) {
  const acc = doc.accounts.rows;
  const known = acc.filter((a) => a.latest_balance != null && a.latest_balance !== '');
  return {
    cash: r2(sum(known.filter((a) => CASH.includes(a.type) && +a.latest_balance > 0), (a) => a.latest_balance)),
    cards: r2(-sum(known.filter((a) => +a.latest_balance < 0), (a) => a.latest_balance)),
    unknown: acc.filter((a) => !(a.latest_balance != null && a.latest_balance !== '')).map((a) => a.account),
  };
}

// The loans a month's repayments count: the assumptions' list, else the open loans.
function countedLoans(doc, sc) {
  const loans = doc.loans.rows;
  return (sc.ok && sc.loans
    ? sc.loans.map((x) => { const l = loans.find((y) => y.loan === x.loan) || {}; return { label: x.loan, amount: r2(x.monthly != null ? x.monthly : +l.repayment_now || 0) }; })
    : loans.filter(isOpen).map((l) => ({ label: l.loan, amount: r2(+l.repayment_now || 0) }))).filter((x) => x.amount > 0);
}

// The float (Brain D-169 A): free cash. Cash less what the cards owe, plus Business spending
// still to be paid back, less the coming month's fixed commitments (loan repayments and the
// rental's holding costs).
export function floatOf(doc) {
  const sc = scenarioOf(doc);
  const b = balances(doc);
  const business = Math.max(0, businessRows(doc.transactions.rows, {}, registry(doc)).to_forward);
  const commitments = [...countedLoans(doc, sc).map((l) => ({ label: `${l.label} repayment`, amount: l.amount })),
    ...(sc.ok && sc.rental ? sc.rental.holding.map((h) => ({ label: `${sc.rental.name}: ${h.label}`, amount: h.monthly })) : [])];
  const committed = r2(sum(commitments, (c) => c.amount));
  return { cash: b.cash, cards: b.cards, business: r2(business), commitments, committed, free: r2(b.cash - b.cards + business - committed), unknown: b.unknown };
}

// Net wealth (Brain D-170 A, D-171 A): what the close can see plus the assets the assumptions
// value, less the loans, the cards and anything owed back such as the director loans. Every
// property a loan names with no value, and every balance the close cannot see, is a gap; with
// a property gap the total is not shown, since the loan would count and the house would not.
export function wealthOf(doc) {
  const sc = scenarioOf(doc);
  const b = balances(doc);
  const txn = doc.transactions.rows;
  const assets = [{ label: 'Cash in accounts', value: b.cash, as_at: '', kind: 'cash' }, ...(sc.ok ? sc.assets : [])];
  const loans = doc.loans.rows.filter((l) => isOpen(l) && +l.balance > 0);
  const firstMonth = monthsOf(txn)[0] || '';
  const owed = (sc.ok ? sc.owed : []).map((o) => {
    const drawn = r2(sum(txn.filter((r) => r.category === o.category && r.group === 'Money in'), (r) => r.amount));
    return { label: o.label, amount: r2((o.opening || 0) + drawn), drawn, opening: o.opening, since: o.opening == null ? firstMonth : '' };
  });
  const debts = [...loans.map((l) => ({ label: l.loan, amount: r2(+l.balance), property: l.property || '' })),
    ...(b.cards ? [{ label: 'Cards', amount: b.cards }] : []), ...owed.map((o) => ({ label: o.label, amount: o.amount, since: o.since }))];
  const valued = new Set(assets.filter((a) => a.kind === 'property').flatMap((a) => [a.property, a.label]).filter(Boolean));
  const unvalued = Array.from(new Set(loans.map((l) => l.property).filter((pr) => pr && !valued.has(pr))));
  const total = r2(sum(assets, (a) => a.value) - sum(debts, (d) => d.amount));
  return { assets, debts, unvalued, unknown: b.unknown, owedSince: owed.filter((o) => o.since).map((o) => o.label),
    assets_total: r2(sum(assets, (a) => a.value)), debts_total: r2(sum(debts, (d) => d.amount)), net: unvalued.length ? null : total, known: total };
}

// ---- category codes and allocations (Brain D-152 A, D-155) ------------------------------
//
// Every category carries a code such as FOO-1: a group of up to three letters, a dash, and
// the category's rank inside the group. The groups and their order are published with the
// figures (`categories.groups`, Brain D-155); without them, codes are made up from the
// figures' own groups so the page still works.

export const DEFAULT_GROUPS = [
  { code: 'IN', name: 'Money in' }, { code: 'H', name: 'Houses' }, { code: 'L', name: 'Living' },
  { code: 'BUS', name: 'Business' }, { code: 'T', name: 'Between own accounts' }, { code: 'XXX', name: 'To sort' },
];
const FALLBACK = { 'Money in': 'IN', Housing: 'H', 'Property deals': 'H', Living: 'L', Business: 'BUS', 'Own accounts': 'T', 'Loan proceeds': 'T', 'To sort': 'XXX' };
export const tierOf = (code) => String(code || '').split('-')[0];
const codeNum = (code) => +(String(code || '').split('-')[1]) || 0;

export function groupsOf(doc) {
  const g = doc.categories && Array.isArray(doc.categories.groups) ? doc.categories.groups.filter((x) => x && x.code) : [];
  return g.length ? g : DEFAULT_GROUPS;
}

export function sorter(groups) {
  const rank = (code) => {
    const i = groups.findIndex((g) => g.code === tierOf(code));
    return i < 0 ? groups.length : i;
  };
  return (a, b) => rank(a.code) - rank(b.code) || codeNum(a.code) - codeNum(b.code) || String(a.category).localeCompare(String(b.category));
}

export function registry(doc) {
  const published = doc.categories && Array.isArray(doc.categories.rows) ? doc.categories.rows.filter((r) => r && r.category) : [];
  const out = published.map((r) => ({ code: String(r.code || ''), category: r.category, group: r.group, tier: r.tier || '' }));
  const known = new Set(out.map((r) => r.category));
  // Anything the figures use that the list does not name gets a made-up code at the end of its tier.
  const extra = new Map();
  for (const r of [...doc.transactions.rows, ...doc.budget.rows.map((b) => ({ category: b.category, group: 'Living' }))]) {
    if (!known.has(r.category) && !extra.has(r.category)) extra.set(r.category, r.group || 'To sort');
  }
  for (const [category, group] of extra) {
    const tier = FALLBACK[group] || 'XXX';
    const used = out.filter((r) => tierOf(r.code) === tier).map((r) => codeNum(r.code));
    out.push({ code: `${tier}-${(used.length ? Math.max(...used) : 0) + 1}`, category, group, tier: '' });
  }
  return out.sort(sorter(groupsOf(doc)));
}

const sameFp = (r, fp) => Boolean(fp) && r.date === fp.date && r.amount === fp.amount && r.description === fp.description && r.account === fp.account;

// The figures with the tab's allocations laid over them; a ruling whose transaction no longer
// matches (a re-close) is left out rather than moving another row. The group comes from the
// category list as it stands when it names the category, so an allocation made before a
// category moved group (Business, Brain DEV-61121.01) lands in the group it has now.
export function applyRulings(rows, rulings, groupOf = null) {
  const items = rulings && rulings.items ? rulings.items : {};
  return rows.map((r) => {
    const k = items[r.id];
    if (!k || !sameFp(r, k.fp)) return r;
    const group = (groupOf && groupOf.get(k.category)) || k.group;
    return { ...r, category: k.category, group, ruled: { by: k.by, at: k.at, note: k.note, like: k.like, from: k.from } };
  });
}

export function viewOf(doc) {
  const listed = doc.categories && Array.isArray(doc.categories.rows) ? doc.categories.rows.filter((r) => r && r.category && r.group) : [];
  const groupOf = new Map(listed.map((r) => [r.category, r.group]));
  return { ...doc, transactions: { ...doc.transactions, rows: applyRulings(doc.transactions.rows, doc.rulings, groupOf) } };
}

function ordered(b, codes, groups) {
  const by = sorter(groups);
  const rank = (c) => ({ code: codes.get(c) || 'ZZZ-0', category: c });
  return { ...b, rows: b.rows.slice().sort((x, y) => by(rank(x.category), rank(y.category))) };
}

// Everything the page draws, for one set of filters.
export function model(doc, p) {
  const txn = doc.transactions.rows;
  const reg = registry(doc);
  const codes = new Map(reg.map((r) => [r.category, r.code]));
  const per = period(txn, p);
  return {
    params: p,
    months: monthsOf(txn),
    accounts: Array.from(new Set(txn.map((r) => r.account))).sort(),
    period: per,
    totals: totals(txn, p),
    budget: ordered(budgetRows(txn, doc.budget.rows, p, per), codes, groupsOf(doc)),
    monthly: monthly(txn, p),
    byCategory: byCategory(txn, p),
    business: businessRows(txn, p, reg),
    cash: cashOffset(doc.accounts.rows, doc.loans.rows),
    registry: reg,
    waiting: waiting(txn),
    groups: groupsOf(doc),
    codes,
  };
}

// Filters live in the hash, so a link or a reload keeps them: #m=2026-11&a=…&g=…&c=…
// The screen (v=detail; the Dashboard by default) and the Dashboard's switches (b budget
// basis, s spending, r rental) live there too.
const pick = (v, list, dflt) => (list.some(([k]) => k === v) ? v : dflt);
export function readParams(hash, months) {
  const q = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  const p = { month: q.get('m'), account: q.get('a') || null, group: q.get('g') || null, category: q.get('c') || null,
    view: q.get('v') === 'detail' ? 'detail' : 'dashboard',
    basis: pick(q.get('b'), PRESSURE, 'month'), spend: pick(q.get('s'), SPENDING, 'actual'), rental: pick(q.get('r'), RENTAL, 'leased') };
  if (p.month === 'all') p.month = null;
  else if (!p.month || !months.includes(p.month)) p.month = months[months.length - 1] || null;
  return p;
}

export function writeParams(p) {
  const q = new URLSearchParams();
  if (p.view === 'detail') q.set('v', 'detail');
  q.set('m', p.month || 'all');
  if (p.account) q.set('a', p.account);
  if (p.group) q.set('g', p.group);
  if (p.category) q.set('c', p.category);
  if (p.basis && p.basis !== 'month') q.set('b', p.basis);
  if (p.spend && p.spend !== 'actual') q.set('s', p.spend);
  if (p.rental && p.rental !== 'leased') q.set('r', p.rental);
  return `#${q.toString()}`;
}

// ---- formatting --------------------------------------------------------------------------

const AUD0 = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', maximumFractionDigits: 0 });
const AUD2 = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (v) => (v < 0 ? '−' : '') + AUD0.format(Math.abs(v || 0));
export const money2 = (v) => (v < 0 ? '−' : '') + AUD2.format(Math.abs(v || 0));
export const signed = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + AUD2.format(Math.abs(v || 0));
const compact = (v) => {
  const a = Math.abs(v);
  const s = a >= 1e6 ? `${r2(a / 1e6)}M` : a >= 1e3 ? `${Math.round(a / 1e3)}k` : `${Math.round(a)}`;
  return `${v < 0 ? '−' : ''}$${s}`;
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (m) => `${MONTHS[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
const monthShort = (m) => MONTHS[+m.slice(5, 7) - 1].slice(0, 3);
export const dayLabel = (s) => (s ? `${+s.slice(8, 10)} ${MONTHS[+s.slice(5, 7) - 1].slice(0, 3)} ${s.slice(0, 4)}` : '');
const pct = (v) => (v == null ? '' : `${Math.round(v * 100)}%`);
const shortAcct = (a) => String(a || '').replace(/^CBA /, '').replace(/ Qantas Ultimate/, '');

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const STATUS_CLASS = { over: 'over', 'ahead of pace': 'ahead', ok: 'ok', 'no budget': 'none' };
const CHIP_TEXT = { 'ahead of pace': 'ahead', 'no budget': 'no line' };
const chip = (s) => (s ? `<span class="chip ${STATUS_CLASS[s] || 'none'}" title="${esc(s)}">${esc(CHIP_TEXT[s] || s)}</span>` : '');
const codeTag = (code) => (code ? `<span class="code">${esc(code)}</span>` : '');
const catCell = (codes, category) => `<span class="cn">${codeTag(codes.get(category))}<span>${esc(category)}</span></span>`;
const SERIES = [
  { key: 'money_in', name: 'Money in', color: '#12a37f' },
  { key: 'living', name: 'Living costs', color: '#4f46e5' },
  { key: 'housing', name: 'Houses', color: '#8b5cf6' },
  { key: 'to_sort', name: 'To sort', color: '#f5a524' },
];
const GROUP_COLOR = { Living: '#4f46e5', Housing: '#8b5cf6', 'Property deals': '#8b5cf6', 'To sort': '#f5a524', 'Money in': '#12a37f', 'Own accounts': '#9aa0b4', Business: '#0e7490' };
const GROUPS = [['', 'All'], ['Living', 'Living'], ['Housing', 'Housing'], ['Money in', 'Money in'], ['To sort', 'To sort'], ['Business', 'Business'], ['Own accounts', 'Between own accounts']];

// ---- rendering (pure: model in, HTML out) ------------------------------------------------

// The screen switch, in the hero of both screens (Brain D-165 A).
function topHtml(p, doc) {
  const tab = (v, label) => `<button type="button" data-view="${v}" aria-pressed="${p.view === v}">${label}</button>`;
  return `<div class="fin-top"><span class="fin-brand"><i aria-hidden="true"></i>Finance</span>
    <div class="fin-views" role="group" aria-label="Screen">${tab('dashboard', 'Dashboard')}${tab('detail', 'Detail')}</div>
    ${doc.brain === false ? '<span></span>' : '<a href="../#focus">Brain ↗</a>'}</div>`;
}

const opt = (v, label, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(label)}</option>`;
const switchHtml = (key, list, on, label) => `<div class="fin-seg" role="group" aria-label="${esc(label)}">${list.map(([v, text]) => `<button type="button" data-set="${key}:${v}" aria-pressed="${on === v}">${esc(text)}</button>`).join('')}</div>`;
const monthsLabel = (ms) => (!ms.length ? '' : ms.length === 1 ? monthName(ms[0]) : `${monthShort(ms[0])} to ${monthShort(ms[ms.length - 1])} ${ms[ms.length - 1].slice(0, 4)}`);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// ---- the Dashboard screen ---------------------------------------------------------------

export function dashboardModel(doc, p) {
  const txn = doc.transactions.rows;
  const months = monthsOf(txn);
  const month = p.month || months[months.length - 1] || null;
  const reg = registry(doc);
  const out = {
    params: p, months, month,
    period: month ? period(txn, { month }) : null,
    codes: new Map(reg.map((r) => [r.category, r.code])),
    pressure: pressure(txn, doc.budget.rows, p.basis, month),
    net: netByMonth(txn),
    waiting: waiting(txn),
    last: txn.reduce((d, r) => (r.date > d ? r.date : d), ''),
  };
  const w = waterfall(doc, { spend: p.spend, rental: p.rental });
  return { ...out, waterfall: w, runway: runway(doc, w), float: floatOf(doc), wealth: wealthOf(doc) };
}

function dashHeroHtml(d, doc) {
  const p = d.params, w = d.waterfall, rw = d.runway, pr = d.pressure, wt = d.waiting, fl = d.float, nw = d.wealth;
  const sortN = wt.to_sort + wt.flagged;
  const basis = (PRESSURE.find(([k]) => k === p.basis) || [])[1] || '';
  const spend = (SPENDING.find(([k]) => k === w.spend) || [])[1] || '';
  const rental = w.rental ? `${w.rentalName} ${(RENTAL.find(([k]) => k === w.rental) || [])[1].toLowerCase()}` : '';
  const mo = (n) => (n >= 120 ? 'years' : `${n < 10 ? (Math.floor(n * 10) / 10).toFixed(1) : Math.floor(n)} months`);
  const lasts = [rw.shortfall != null ? `lasts ${mo(rw.shortfall)} at this month's shortfall` : rw.left != null ? `grows ${money(rw.left)} a month` : '',
    rw.months != null ? `${mo(rw.months)} with no money in` : ''].filter(Boolean).join(' · ');
  return `<header class="fin-hero"><div class="fin-wrap">${topHtml(p, doc)}
    <h1 id="fin-title">${esc(d.month ? monthName(d.month) : 'No months yet')}</h1>
    <p class="fin-sub">Statements to ${esc(dayLabel(d.last))}${doc.published ? ` · close of ${esc(dayLabel(String(doc.published).slice(0, 10)))}` : ''}</p>
    <div class="fin-filters"><select id="f-month" aria-label="Month">${d.months.slice().reverse().map((x) => opt(x, monthName(x), d.month === x)).join('')}</select></div>
    <section class="fin-tiles six" id="tiles" aria-label="At a glance">
      <button type="button" class="fin-tile t2${w.left < 0 ? ' neg' : ''}" data-jump="waterfall"><div class="l">A month lands at</div><div class="v">${esc(w.left < 0 ? money(w.left) : `+${money(w.left)}`)}</div><div class="s">${esc(spend)}${rental ? ` · ${esc(rental)}` : ''}</div></button>
      <button type="button" class="fin-tile t1" data-detail="statements"><div class="l">Cash, less cards</div><div class="v">${money(rw.net)}</div><div class="s">${esc(lasts)}${rw.unknown ? ` · ${plural(rw.unknown, 'balance', 'balances')} unknown` : ''}</div></button>
      <button type="button" class="fin-tile t5${fl.free < 0 ? ' neg' : ''}" data-jump="wealth"><div class="l">Float</div><div class="v">${money(fl.free)}</div><div class="s">free after next month's commitments ›</div></button>
      <button type="button" class="fin-tile t6" data-jump="wealth"><div class="l">Net wealth</div><div class="v">${nw.net == null ? '—' : money(nw.net)}</div><div class="s">${nw.unvalued.length ? `needs a value for ${esc(nw.unvalued.join(' and '))}` : nw.unknown.length || nw.owedSince.length ? 'of what the close can see ›' : 'assets less what is owed ›'}</div></button>
      <button type="button" class="fin-tile t4${pr.over > 0 ? '' : ' zero'}" data-jump="pressure"><div class="l">Over budget</div><div class="v">${money(pr.over)}</div><div class="s">${plural(pr.over_lines, 'line', 'lines')} · ${esc(p.basis === 'month' ? 'this month' : basis.toLowerCase())}</div></button>
      <button type="button" class="fin-tile t3${sortN ? '' : ' zero'}" data-detail="review"><div class="l">To sort</div><div class="v">${sortN}</div><div class="s">${wt.to_sort} to sort, ${wt.flagged} flagged ›</div></button>
    </section>
  </div></header>`;
}

function pressureHtml(d, open) {
  const pr = d.pressure, p = d.params;
  const max = Math.max(1, ...pr.rows.map((r) => Math.max(r.actual, r.budget)));
  const bar = (r) => {
    const cls = r.over > 0 ? 'over' : r.status === 'ahead of pace' ? 'ahead' : '';
    const tick = r.budget ? `<b style="left:${Math.min(100, (r.budget / max) * 100)}%"></b>` : '';
    return `<div class="pace"><i class="${cls}" style="width:${Math.min(100, (r.actual / max) * 100)}%"></i>${tick}</div>`;
  };
  const overCell = (r) => `<td class="n${r.over > 0 ? ' neg-over' : ' under'}">${r.over > 0 ? '+' : r.over < 0 ? '−' : ''}${money(Math.abs(r.over)).replace('−', '')}</td>`;
  const line = (r, sub = false) => `<tr class="pick${sub ? ' sub-row' : ''}" data-line="${esc(r.category)}" tabindex="0">
    <td>${catCell(d.codes, r.category)}</td><td class="n">${r.budget ? money(r.budget) : '—'}</td><td class="n">${money(r.actual)}</td>${overCell(r)}<td class="hide-sm">${bar(r)}</td></tr>`;
  const loose = (r) => `<tr class="pick loose" data-loose="1" tabindex="0" aria-expanded="${open}">
    <td><span class="cn"><span class="code">${open ? '▾' : '▸'}</span><span>No budget line <span class="m">(${plural(r.loose.length, 'line', 'lines')})</span></span></span></td><td class="n">—</td><td class="n">${money(r.actual)}</td>${overCell(r)}<td class="hide-sm">${bar(r)}</td></tr>
    ${open ? r.loose.map((x) => line(x, true)).join('') : ''}`;
  const scope = p.basis === '3m' ? `a month, averaged over ${monthsLabel(pr.months)}` : p.basis === 'ytd' ? `the year to date (${monthsLabel(pr.months)})` : `${monthName(d.month)}${d.period && !d.period.complete ? `, statements to ${dayLabel(d.period.to)}` : ''}`;
  return `<section class="fin-card" id="pressure"><div class="fin-head"><h2>Budget pressure</h2>${switchHtml('b', PRESSURE, p.basis, 'Budget basis')}</div>
    <p class="hint">Set budget against actual for each living line, ${esc(scope)}, most over first. The tick is the budget. Tap a line for its transactions.</p>
    ${pr.rows.length ? `<div class="fin-tw"><table><thead><tr><th>Line</th><th class="n">Budget</th><th class="n">Actual</th><th class="n">Over</th><th class="hide-sm">Against budget</th></tr></thead>
    <tbody>${pr.rows.map((r) => (r.loose ? loose(r) : line(r))).join('')}
    <tr class="total"><td>Living</td><td class="n">${money(pr.budget)}</td><td class="n">${money(pr.actual)}</td><td class="n">${pr.actual - pr.budget > 0 ? '+' : '−'}${money(Math.abs(pr.actual - pr.budget)).replace('−', '')}</td><td class="hide-sm"></td></tr></tbody></table></div>` : '<p class="fin-empty">No living spending yet.</p>'}
    ${p.basis === 'month' && d.period && !d.period.complete ? `<p class="fin-note">The month is not over: a line under budget today can still go over. The 3-month average reads steadier.</p>` : ''}</section>`;
}

export const WATERFALL_LINES = 8;
function waterfallHtml(d, small) {
  const w = d.waterfall, p = d.params;
  // The living lines past the first few fold into one step, which opens on a tap.
  const living = w.steps.filter((s) => s.kind === 'living');
  const head = w.steps.filter((s) => s.kind !== 'living');
  const shown = living.length > WATERFALL_LINES + 1 && !small ? living.slice(0, WATERFALL_LINES) : living;
  const rest = living.slice(shown.length);
  const steps = [...head, ...shown, ...(rest.length ? [{ kind: 'living', label: `${rest.length} smaller lines`, amount: r2(sum(rest, (s) => s.amount)), more: true }] : [])];
  let run = 0;
  const pts = [0];
  for (const s of steps) { run = r2(run + s.amount); pts.push(run); }
  const hi = Math.max(...pts, 1), lo = Math.min(...pts, 0);
  const x = (v) => ((v - lo) / (hi - lo || 1)) * 100;
  run = 0;
  const rows = steps.map((s) => {
    const a = run; run = r2(run + s.amount);
    const l = Math.min(x(a), x(run)), wd = Math.max(0.6, Math.abs(x(run) - x(a)));
    const tap = s.category ? ` data-line="${esc(s.category)}" tabindex="0"` : s.more ? ' data-small="1" tabindex="0"' : '';
    const title = s.parts ? ` title="${esc(s.parts.map((q) => `${q.label}: ${money(q.amount)}`).join('\n'))}"` : '';
    return `<div class="wf-row ${s.kind}${tap ? ' pick' : ''}"${tap}${title}><span class="wf-l">${s.category ? catCell(d.codes, s.label) : esc(s.label)}${s.eating && w.spend === 'eat' ? ' <span class="chip none">actual</span>' : ''}${s.parts && s.kind === 'in' ? `<span class="sub">${esc(s.parts.map((q) => q.label).join(', '))}</span>` : ''}</span>
      <span class="wf-t"><i style="left:${l}%;width:${wd}%"></i></span><span class="wf-v">${s.amount > 0 ? '+' : '−'}${money(Math.abs(s.amount)).replace('−', '')}</span></div>`;
  }).join('');
  const left = `<div class="wf-row total${w.left < 0 ? ' neg' : ''}"><span class="wf-l">Left over</span><span class="wf-t"><i style="left:${Math.min(x(0), x(w.left))}%;width:${Math.max(0.6, Math.abs(x(w.left) - x(0)))}%"></i></span><span class="wf-v">${w.left < 0 ? '−' : '+'}${money(Math.abs(w.left)).replace('−', '')}</span></div>`;
  const sc = w.scenario;
  const basisNote = w.spend === 'actual' ? `living lines at their average over ${monthsLabel(w.months)}`
    : w.spend === 'eat' ? `living lines at their set budget, $0 where there is none, with ${w.eating.length ? esc(w.eating.join(', ')) : 'eating out'} kept at the ${monthsLabel(w.months)} average`
      : 'living lines at their set budget, $0 where there is none';
  const gap = !sc.ok
    ? `<p class="fin-note gap">No scenario assumptions in this close, so there is no rental switch and every Money in line counts as income. The next close can add them to the Finance store: the income lines counted, the loan repayments, and the rental's rent, letting fee and holding costs.</p>`
    : !sc.rental ? '<p class="fin-note gap">The assumptions name no rental, so there is no rental switch.</p>' : '';
  const meta = sc.ok && sc.meta.length ? `<dl class="wf-meta">${sc.meta.map((m) => `<dt>${esc(m.label)}</dt><dd>${esc(m.value)}</dd>`).join('')}</dl>` : '';
  return `<section class="fin-card" id="waterfall"><h2>A month, step by step</h2>
    <p class="hint">Money in, then housing, then each living line, to what is left over. Tap a living line for its transactions.</p>
    <div class="fin-switches">${switchHtml('s', SPENDING, w.spend, 'Spending')}${w.rental ? switchHtml('r', RENTAL, w.rental, w.rentalName) : ''}</div>
    ${w.rental ? `<p class="fin-cap">${esc(w.rentalName)}: ${esc(w.rental === 'leased' ? 'leased at the assumed rent, less the letting fee' : w.rental === 'empty' ? 'empty, holding costs paid' : 'empty, and we pay the same rent to live elsewhere')}</p>` : ''}
    <div class="wf" role="table" aria-label="The month as a waterfall">${rows}${left}</div>
    <p class="hint wf-foot">Income ${sc.ok && sc.income ? 'from the lines the assumptions count' : 'from every Money in line'}, each at its ${monthsLabel(w.months)} average unless the assumptions fix it; loan repayments from the loans table${sc.ok && sc.loans ? ' as the assumptions list them' : ' (open loans)'}; ${basisNote}. One-off house costs (repairs, furniture, buying and selling), Business and moves between own accounts are left out.</p>
    ${gap}${meta}</section>`;
}

function netChart(d, width) {
  const rows = d.net;
  if (!rows.length) return '<p class="fin-empty">No months yet.</p>';
  const W = Math.max(300, width), H = 210, mt = 18, mb = 38, ml = 44, mr = 4;
  const vals = rows.map((r) => r.net);
  const k = (v) => { const a = Math.abs(v); return `${v < 0 ? '−' : ''}$${a >= 1e4 ? `${Math.round(a / 1e3)}k` : a >= 1e3 ? `${(a / 1e3).toFixed(1)}k` : Math.round(a)}`; };
  const step = niceStep((Math.max(1, ...vals) - Math.min(0, ...vals)) / 4);
  const top = Math.ceil(Math.max(1, ...vals) / step) * step, bot = Math.floor(Math.min(0, ...vals) / step) * step;
  const y = (v) => mt + ((top - v) / (top - bot || 1)) * (H - mt - mb);
  const band = (W - ml - mr) / rows.length, bw = Math.min(56, band * 0.62);
  let svg = '';
  for (let v = bot; v <= top + 1e-9; v += step) svg += `<line class="grid${v === 0 ? ' zero' : ''}" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/><text x="${ml - 6}" y="${y(v)}" dy="0.32em" text-anchor="end">${compact(v)}</text>`;
  rows.forEach((r, i) => {
    const cx = ml + i * band + band / 2;
    const on = r.month === d.month;
    svg += `<g class="${r.net < 0 ? 'neg' : 'pos'}${r.complete ? '' : ' part'}${on ? ' on' : ''}"><rect x="${cx - bw / 2}" width="${bw}" y="${Math.min(y(r.net), y(0))}" height="${Math.max(1, Math.abs(y(0) - y(r.net)))}" rx="4"/>`
      + `<text class="val" x="${cx}" y="${r.net < 0 ? y(r.net) + 13 : y(r.net) - 5}" text-anchor="middle">${k(r.net)}</text></g>`
      + `<text x="${cx}" y="${H - 6}" text-anchor="middle"${on ? ' class="on"' : ''}>${monthShort(r.month)}${r.complete ? '' : '*'}</text>`
      + `<rect class="hit" data-net="${esc(r.month)}" x="${ml + i * band}" y="${mt}" width="${band}" height="${H - mt - mb}"/>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Money in less money out for each month">${svg}</svg>`;
}

function netHtml(d, width) {
  const part = d.net.find((r) => !r.complete);
  return `<section class="fin-card" id="net"><h2>Net per month</h2>
    <p class="hint">Money in less money out on the statements loaded, without Business or moves between own accounts. A loan repayment taken inside a loan account is not on a statement; the month above counts it.${part ? ` * ${esc(monthName(part.month))} so far.` : ''} Tap a month to choose it.</p>
    <div class="fin-chart" id="chart-net">${netChart(d, width)}</div></section>`;
}

function wealthHtml(d) {
  const fl = d.float, nw = d.wealth;
  const row = (label, v, cls = '', sub = '') => `<tr class="${cls}"><td>${esc(label)}${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</td><td class="n">${v}</td></tr>`;
  const plus = (v) => `+${money(v)}`, minus = (v) => `−${money(v)}`;
  const floatRows = [row('Cash in accounts', money(fl.cash)), ...(fl.cards ? [row('Owed on cards', minus(fl.cards))] : []),
    ...(fl.business ? [row('Business spending to be paid back', plus(fl.business))] : []),
    ...fl.commitments.map((c) => row(c.label, minus(c.amount), '', 'next month')), row('Float', money(fl.free), 'total')].join('');
  const wealthRows = [...nw.assets.map((a) => row(a.label, money(a.value), '', a.as_at ? `as at ${dayLabel(a.as_at)}` : a.kind === 'cash' ? 'last statement balances' : '')),
    ...nw.unvalued.map((pr) => row(pr, 'no value', 'gap', 'a loan names it; the close has no value for it')),
    ...nw.debts.map((x) => row(x.label, minus(x.amount), '', x.since ? `drawn since ${monthName(x.since)}; earlier drawings are not in the close` : x.property ? `loan on ${x.property}` : '')),
    row(nw.net == null ? 'Net of what is valued' : 'Net wealth', nw.net == null ? `<span class="m">${money(nw.known)}</span>` : money(nw.net), 'total')].join('');
  const gaps = [...(nw.unvalued.length ? [`No value for ${nw.unvalued.join(' or ')}: until one is in the Finance store's assumptions, the loans count and the houses do not, so the tile shows no total.`] : []),
    ...(nw.unknown.length ? [`${plural(nw.unknown.length, 'account has', 'accounts have')} no balance in the close (${nw.unknown.join(', ')}).`] : []),
    'Super, shares and anything else count only once the assumptions give them a figure and a date.'];
  return `<section class="fin-card" id="wealth"><h2>Float and net wealth</h2>
    <p class="hint">The float is cash that is free: in the accounts, less what the cards owe, plus Business spending still to be paid back, less next month's fixed commitments. Net wealth is what you own less what you owe.</p>
    <div class="fin-grid2"><div><h3 class="fin-h3">Float</h3><div class="fin-tw"><table><tbody>${floatRows}</tbody></table></div></div>
    <div><h3 class="fin-h3">Net wealth</h3><div class="fin-tw"><table><tbody>${wealthRows}</tbody></table></div></div></div>
    ${gaps.map((g) => `<p class="fin-note gap">${esc(g)}</p>`).join('')}</section>`;
}

export function dashboardHtml(doc, d, { width = 360, openLoose = false, small = false } = {}) {
  return dashHeroHtml(d, doc) + `<main class="fin-wrap fin-main">${waterfallHtml(d, small)}${wealthHtml(d)}${pressureHtml(d, openLoose)}${netHtml(d, width)}
    <p class="fin-foot">Private: served from a Cloudflare store behind Access${doc.viewer ? ` · signed in as ${esc(doc.viewer)}` : ''}. <button type="button" class="fin-link" data-view="detail">Detail: tables, transactions and the sweep ›</button></p></main>`;
}

// ---- the Detail screen ------------------------------------------------------------------

function heroHtml(m, doc) {
  const p = m.params, per = m.period, b = m.budget, t = b.total;
  const title = p.month ? monthName(p.month) : 'Year to date';
  const sub = per ? `${dayLabel(per.from)} to ${dayLabel(per.to)}${p.month && !per.complete ? ` · day ${per.days} of ${daysInMonth(p.month)}, statements to ${dayLabel(per.to)}` : ''}` : '';
  const count = (s) => b.rows.filter((r) => r.status === s).length;
  const ahead = count('ahead of pace'), over = count('over');
  const usedW = t.used == null ? 0 : Math.min(100, t.used * 100);
  const daysLeft = p.month && per && !per.complete ? daysInMonth(p.month) - per.days : 0;
  return `<header class="fin-hero"><div class="fin-wrap">
    ${topHtml(p, doc)}
    <h1 id="fin-title">${esc(title)}</h1>
    <p class="fin-sub">${esc(sub)}</p>
    <div class="fin-filters" id="filters">
      <select id="f-month" aria-label="Month">${opt('all', 'All months (year to date)', !p.month)}${m.months.slice().reverse().map((x) => opt(x, monthName(x), p.month === x)).join('')}</select>
      <select id="f-account" aria-label="Account">${opt('', 'All accounts', !p.account)}${m.accounts.map((a) => opt(a, a, p.account === a)).join('')}</select>
    </div>
    <div class="fin-chips" role="group" aria-label="Group">${GROUPS.map(([g, label]) => `<button type="button" class="fin-chip" data-group="${esc(g)}" aria-pressed="${(p.group || '') === g}">${esc(label)}</button>`).join('')}${p.category ? `<button type="button" class="fin-chip clear" data-clear-category="1">${esc(p.category)} ✕</button>` : ''}</div>
    <section class="fin-tiles" id="tiles" aria-label="The month at a glance">
      <div class="fin-tile t1"><div class="l">Living spend</div><div class="v">${money(t.actual)}</div><div class="s">of ${money(t.budget)} · ${pct(t.used)} used</div><div class="bar"><i class="${t.actual > t.budget ? 'over' : ''}" style="width:${usedW}%"></i></div></div>
      <div class="fin-tile t2"><div class="l">${t.left < 0 ? 'Over budget by' : 'Budget left'}</div><div class="v">${money(Math.abs(t.left))}</div><div class="s">${t.left < 0 && daysLeft ? `with ${daysLeft} day${daysLeft === 1 ? '' : 's'} to go` : daysLeft ? `for ${daysLeft} day${daysLeft === 1 ? '' : 's'}` : p.month ? 'month closed' : 'for the period'}</div></div>
      <div class="fin-tile t3${ahead ? '' : ' zero'}"><div class="l">Ahead of pace</div><div class="v">${ahead}</div><div class="s">categor${ahead === 1 ? 'y' : 'ies'}</div></div>
      <div class="fin-tile t4${over ? '' : ' zero'}"><div class="l">Over budget</div><div class="v">${over}</div><div class="s">categor${over === 1 ? 'y' : 'ies'}</div></div>
    </section>
  </div></header>`;
}

function stripHtml(m) {
  const t = m.totals, c = m.cash, w = m.waiting;
  const more = m.params.month && w.to_sort > t.to_sort_rows ? ` · ${w.to_sort} in all months` : '';
  return `<section class="fin-strip" id="totals" aria-label="Totals">
    <div class="fin-mini"><div class="l">Money in</div><div class="v">${money(t.money_in)}</div><div class="s">Loans, wages, packaging, rebates</div></div>
    <div class="fin-mini"><div class="l">Houses</div><div class="v">${money(t.housing)}</div><div class="s">Loans, repairs, buy and sell costs</div></div>
    <button type="button" class="fin-mini jump" data-jump="review"><div class="l">To sort ›</div><div class="v">${money(t.to_sort)}</div><div class="s">${t.to_sort_rows} transaction${t.to_sort_rows === 1 ? ' needs' : 's need'} a ruling${more}</div></button>
    <div class="fin-mini"><div class="l">Cash outside an offset</div><div class="v">${money(c.cash)}</div><div class="s">≈ ${money(c.interest_a_year)} a year in interest</div></div>
  </section>`;
}

function budgetHtml(m) {
  const { rows, total, share } = m.budget, p = m.params;
  const max = Math.max(1, ...rows.map((r) => Math.max(r.actual, r.budget)));
  const pace = (r, scale) => {
    const w = Math.min(100, (r.actual / scale) * 100);
    const cls = r.status === 'over' ? 'over' : r.status === 'ahead of pace' ? 'ahead' : '';
    const tick = r.budget ? `<b style="left:${Math.min(100, ((r.budget * share) / scale) * 100)}%"></b>` : '';
    return `<div class="pace"><i class="${cls}" style="width:${w}%"></i>${tick}</div>`;
  };
  const row = (r) => `<tr class="${r.total ? 'total' : `pick${p.category === r.category ? ' on' : ''}`}"${r.total ? '' : ` data-category="${esc(r.category)}" tabindex="0"`}>
    <td>${r.total ? esc(r.category) : catCell(m.codes, r.category)}</td><td class="n">${r.budget ? money(r.budget) : '—'}</td><td class="n">${money(r.actual)}</td>
    <td class="n hide-sm${r.left < 0 ? ' neg-over' : ''}">${money(r.left)}</td><td class="n hide-sm">${pct(r.used)}</td>
    <td>${chip(r.status)}</td><td class="hide-sm">${pace(r, r.total ? Math.max(1, r.budget, r.actual) : max)}</td></tr>`;
  const scope = p.month ? 'the month' : `${m.period ? m.period.months : ''} months`;
  return `<section class="fin-card" id="budget"><h2>Budget against actual</h2>
    <p class="hint">Living costs for ${esc(scope)} by category in order of importance (essentials first), against the budget. "Ahead" means more than 10 points ahead of the share of the month gone; the tick on each bar is where spending would sit on pace. Tap a row for its transactions.</p>
    <div class="fin-tw"><table><thead><tr><th>Category</th><th class="n">Budget</th><th class="n">Actual</th><th class="n hide-sm">Left</th><th class="n hide-sm">Used</th><th>Status</th><th class="hide-sm">Pace</th></tr></thead>
    <tbody>${rows.map(row).join('')}${row(total)}</tbody></table></div>
    ${total.unbudgeted > 0 && total.budget ? `<p class="fin-note"><b>${money(total.unbudgeted)}</b> of this is in ${total.unbudgeted_rows} categor${total.unbudgeted_rows === 1 ? 'y' : 'ies'} with no budget line. The lines that have a budget stand at <b>${money(total.actual - total.unbudgeted)}</b> of ${money(total.budget)}.</p>` : ''}</section>`;
}

function businessHtml(m) {
  const b = m.business, p = m.params;
  if (!b.rows.length) return '';
  const scope = p.month ? monthName(p.month) : 'the year to date';
  const row = (r) => `<tr class="pick${r.forward ? '' : ' aside'}${p.category === r.category ? ' on' : ''}" data-category="${esc(r.category)}" tabindex="0">
    <td>${catCell(m.codes, r.category)}${r.forward ? '' : '<div class="sub">Not to forward</div>'}</td><td class="n hide-sm">${money2(r.out)}</td><td class="n hide-sm">${r.back ? money2(r.back) : '—'}</td>
    <td class="n">${money2(r.owed)}</td><td class="n hide-sm">${r.transactions}</td></tr>`;
  const fw = b.rows.filter((r) => r.forward), own = b.rows.filter((r) => !r.forward);
  const total = `<tr class="total"><td>To forward</td><td class="n hide-sm">${money2(sum(fw, (r) => r.out))}</td><td class="n hide-sm">${money2(sum(fw, (r) => r.back))}</td><td class="n">${money2(b.to_forward)}</td><td class="n hide-sm">${sum(fw, (r) => r.transactions)}</td></tr>`;
  return `<section class="fin-card" id="business"><h2>Business <span class="chip none">${money(b.to_forward)} to forward</span></h2>
    <p class="hint">Spent for a business and owed back, for ${esc(scope)}. Kept out of living costs, the budget and between-account moves. Tap a row for its transactions.</p>
    <div class="fin-tw"><table><thead><tr><th>Category</th><th class="n hide-sm">Out</th><th class="n hide-sm">Back</th><th class="n">Owed</th><th class="n hide-sm">Rows</th></tr></thead>
    <tbody>${fw.map(row).join('')}${fw.length ? total : ''}${own.map(row).join('')}</tbody></table></div></section>`;
}

function monthlyChart(m, width) {
  const rows = m.monthly;
  if (!rows.length) return '<p class="fin-empty">No months yet.</p>';
  const W = Math.max(300, width), H = 240, mt = 10, mb = 24, ml = 44, mr = 4;
  const max = Math.max(1, ...rows.flatMap((r) => SERIES.map((s) => r[s.key])));
  const min = Math.min(0, ...rows.flatMap((r) => SERIES.map((s) => r[s.key])));
  const step = niceStep((max - min) / 4);
  const top = Math.ceil(max / step) * step, bot = Math.floor(min / step) * step;
  const y = (v) => mt + ((top - v) / (top - bot || 1)) * (H - mt - mb);
  const band = (W - ml - mr) / rows.length, inner = band * 0.78, bw = inner / SERIES.length;
  let svg = '';
  for (let v = bot; v <= top + 1e-9; v += step) svg += `<line class="grid" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/><text x="${ml - 6}" y="${y(v)}" dy="0.32em" text-anchor="end">${compact(v)}</text>`;
  rows.forEach((r, i) => {
    const x0 = ml + i * band + (band - inner) / 2;
    const dim = m.params.month && m.params.month !== r.month ? ' opacity=".35"' : '';
    svg += `<g${dim}>`;
    SERIES.forEach((s, j) => {
      const v = r[s.key];
      svg += `<rect x="${x0 + j * bw + 1}" width="${Math.max(1, bw - 2)}" y="${Math.min(y(v), y(0))}" height="${Math.abs(y(0) - y(v))}" rx="3" fill="${s.color}"/>`;
    });
    svg += `</g><text x="${ml + i * band + band / 2}" y="${H - 6}" text-anchor="middle">${monthShort(r.month)}</text>`;
    svg += `<rect class="hit" data-month="${esc(r.month)}" x="${ml + i * band}" y="${mt}" width="${band}" height="${H - mt - mb}"/>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Money in, living costs, house costs and amounts to sort for each month">${svg}</svg>`;
}

function niceStep(raw) {
  if (!(raw > 0)) return 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const f = raw / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
}

function categoryChart(m, width) {
  const rows = m.byCategory;
  if (!rows.length) return '<p class="fin-empty">No money out for these filters.</p>';
  const W = Math.max(300, width), bh = 20, gap = 7, mr = 70;
  const lab = (r) => `${m.codes.get(r.category) || ''} ${r.category}`.trim();
  const longest = Math.max(...rows.map((r) => lab(r).length));
  const ml = Math.min(W * 0.45, longest * 6.6 + 14);
  const H = rows.length * (bh + gap);
  const max = Math.max(1, ...rows.map((r) => r.money_out));
  const x = (v) => (v / max) * (W - ml - mr);
  const p = m.params;
  const room = Math.max(8, Math.floor((ml - 12) / 6.6));
  const clip = (s) => (s.length > room ? `${s.slice(0, room - 1)}…` : s);
  let svg = '';
  rows.forEach((r, i) => {
    const yy = i * (bh + gap);
    const dim = p.category && p.category !== r.category ? ' opacity=".35"' : '';
    svg += `<g${dim}><text class="lab" x="${ml - 8}" y="${yy + bh / 2}" dy="0.35em" text-anchor="end">${esc(clip(lab(r)))}</text>`
      + `<rect x="${ml}" y="${yy}" width="${Math.max(2, x(r.money_out))}" height="${bh}" rx="4" fill="${GROUP_COLOR[r.group] || '#4f46e5'}"/>`
      + `<text class="val" x="${ml + x(r.money_out) + 6}" y="${yy + bh / 2}" dy="0.35em">${money(r.money_out)}</text></g>`
      + `<rect class="hit" data-cat="${i}" x="0" y="${yy - gap / 2}" width="${W}" height="${bh + gap}"/>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Money out by category for the period shown">${svg}</svg>`;
}

function loansHtml(m, doc) {
  const c = m.cash;
  const rows = doc.loans.rows.map((r) => `<tr><td>${esc(r.loan)}<div class="sub show-sm">${esc(r.status)}</div></td><td class="m hide-sm">${esc(r.status)}</td><td class="n">${money2(+r.balance)}</td><td class="n">${(+r.rate).toFixed(2)}%</td>
    <td class="n">${+r.repayment_now ? money(+r.repayment_now) : ''}</td><td class="n hide-sm">${+r.repayment_from_15_dec ? money(+r.repayment_from_15_dec) : ''}</td><td class="n hide-sm">${money2(+r.last_interest)}</td><td class="m hide-sm">${esc(r.note)}</td></tr>`).join('');
  return `<section class="fin-card" id="loans"><h2>Loans and cash</h2><p class="hint">Balances as at each loan's last statement.</p>
    <div class="fin-callout"><b>${money(c.cash)}</b> sits in accounts that offset no loan. At the ${esc(c.loan)} rate of <b>${c.rate.toFixed(2)}%</b>, that much in a linked offset would save about <b>${money(c.interest_a_year)}</b> a year.</div>
    <div class="fin-tw"><table><thead><tr><th>Loan</th><th class="hide-sm">Status</th><th class="n">Balance</th><th class="n">Rate</th><th class="n">Repayment</th><th class="n hide-sm">From 15 Dec</th><th class="n hide-sm">Last interest</th><th class="hide-sm">Note</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

const newest = (a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : a.id > b.id ? -1 : 1);
function txnRow(r, cols, codes) {
  const ruled = r.ruled ? ` <span class="ruled" title="Allocated on the tab${r.ruled.by ? ` by ${esc(r.ruled.by)}` : ''}">✎</span>` : '';
  // On the phone the category and the reason sit under the description, so the amount always shows.
  const why = cols.includes('note') && r.note ? `<div class="sub show-sm">${esc(r.note)}</div>` : '';
  return `<tr class="pick" data-txn="${esc(r.id)}" tabindex="0">${cols.map((c) => {
    if (c === 'description') return `<td>${esc(r.description)}<div class="sub show-sm">${catCell(codes, r.category)}${ruled}</div>${why}</td>`;
    if (c === 'category') return `<td class="hide-sm">${catCell(codes, r.category)}${ruled}</td>`;
    if (c === 'date') return `<td class="d">${esc(dayLabel(r.date).slice(0, -5))}</td>`;
    if (c === 'account') return `<td class="m hide-sm">${esc(shortAcct(r.account))}</td>`;
    if (c === 'amount') return `<td class="n${r.amount > 0 ? ' pos' : ''}">${esc(signed(r.amount))}</td>`;
    if (c === 'note' || c === 'group') return `<td class="m hide-sm">${esc(r[c] || '')}</td>`;
    return `<td>${esc(r[c])}</td>`;
  }).join('')}</tr>`;
}

export const TXN_PAGE = 150;
// What still needs someone: to-sort rows first, then rows a rule flagged with a note. A row
// allocated or kept on the tab since the close has been dealt with and leaves the list.
const needsRuling = (r) => r.group === 'To sort';
export function reviewRows(txn, p) {
  return txn.filter((r) => inView(r, p, { group: true }) && !r.ruled && (needsRuling(r) || r.note))
    .sort((a, b) => needsRuling(b) - needsRuling(a) || newest(a, b));
}
export function settledRows(txn, p) {
  return txn.filter((r) => inView(r, p, { group: true }) && r.ruled);
}
// Across every month and account: what the sweep still has to do.
export function waiting(txn) {
  const rows = txn.filter((r) => !r.ruled);
  return { to_sort: rows.filter(needsRuling).length, flagged: rows.filter((r) => !needsRuling(r) && r.note).length };
}
export function txnRows(txn, p, q = '') {
  const needle = q.trim().toLowerCase();
  return txn.filter((r) => inView(r, p) && (!needle || `${r.description} ${r.category} ${r.account} ${r.amount} ${r.note || ''}`.toLowerCase().includes(needle))).sort(newest);
}

function reviewHtml(doc, p, codes) {
  const txn = doc.transactions.rows;
  const rows = reviewRows(txn, p);
  const sort = rows.filter(needsRuling).length, done = settledRows(txn, p).length, w = waiting(txn);
  const elsewhere = p.month && w.to_sort + w.flagged > rows.length
    ? ` <button type="button" class="fin-link" data-all-months="1">Show all months (${w.to_sort} to sort, ${w.flagged} flagged)</button>` : '';
  return `<section class="fin-card" id="review"><h2>To sort and flagged <span class="chip warn">${sort} to sort</span> <span class="chip none">${rows.length - sort} flagged</span></h2>
    <p class="hint">To sort needs a category. Flagged rows have one but carry a question: allocate them, or keep them as they are. Either way the row leaves this list${done ? `; <b>${done}</b> settled since the last close` : ''}.${elsewhere}</p>
    ${rows.length ? `<div class="fin-tw tall"><table><thead><tr><th>Date</th><th class="hide-sm">Account</th><th>Description</th><th class="hide-sm">Category</th><th class="n">Amount</th><th class="hide-sm">Why it's here</th></tr></thead>
    <tbody>${rows.map((r) => txnRow(r, ['date', 'account', 'description', 'category', 'amount', 'note'], codes)).join('')}</tbody></table></div>` : '<p class="fin-empty">Nothing to sort here.</p>'}</section>`;
}

function txnHtml(doc, p, q, all, codes) {
  const rows = txnRows(doc.transactions.rows, p, q);
  const shown = all ? rows : rows.slice(0, TXN_PAGE);
  return `<div class="fin-tw tall"><table><thead><tr><th>Date</th><th class="hide-sm">Account</th><th>Description</th><th class="hide-sm">Category</th><th class="hide-sm">Group</th><th class="n">Amount</th></tr></thead>
    <tbody>${shown.map((r) => txnRow(r, ['date', 'account', 'description', 'category', 'group', 'amount'], codes)).join('') || '<tr><td colspan="6" class="m">No transactions for these filters.</td></tr>'}</tbody></table></div>
    ${rows.length > shown.length ? `<button type="button" class="fin-more" id="txn-all">Show all ${rows.length}</button>` : ''}`;
}

function statementsHtml(doc) {
  const rows = doc.accounts.rows.map((r) => {
    const cls = r.status === 'Loaded' ? 'ok' : r.status === 'No activity' ? 'none' : 'ahead';
    return `<tr><td>${esc(r.account)}</td><td class="m hide-sm">${esc(r.owner)}</td><td><span class="chip ${cls}">${esc(r.status)}</span></td><td class="d hide-sm">${esc(dayLabel(r.loaded_to))}</td>
      <td class="n">${r.latest_balance == null ? '' : money2(+r.latest_balance)}</td><td class="m hide-sm">${esc(r.offset)}</td><td class="m hide-sm">${esc(r.note)}</td></tr>`;
  }).join('');
  return `<section class="fin-card" id="statements"><h2>Statements loaded</h2><p class="hint">What the tab can see, each account's last balance, and what is still to come.</p>
    <div class="fin-tw"><table><thead><tr><th>Account</th><th class="hide-sm">Owner</th><th>Status</th><th class="hide-sm">Loaded to</th><th class="n">Last balance</th><th class="hide-sm">Offset</th><th class="hide-sm">Note</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

function codesHtml(m) {
  const tiers = m.groups.map((g) => {
    const rows = m.registry.filter((r) => tierOf(r.code) === g.code);
    if (!rows.length) return '';
    return `<div class="tier"><h3><span class="code">${esc(g.code)}</span>${esc(g.name)}</h3><ul>${rows.map((r) => `<li>${codeTag(r.code)}${esc(r.category)}</li>`).join('')}</ul></div>`;
  }).join('');
  return `<section class="fin-card" id="codes"><details><summary>Category codes (${m.registry.length})</summary><p class="hint">Each code is its group, a dash, and its place in the group. Type a code or a group (FOO, ENT-2) to allocate a transaction quickly.</p><div class="tiers">${tiers}</div></details></section>`;
}

function sourcesHtml(doc) {
  const parts = [['transactions', 'Transactions'], ['budget', 'Budget'], ['accounts', 'Statements'], ['loans', 'Loans']];
  let html = '';
  for (const [k, label] of parts) {
    const meta = Array.isArray(doc[k].meta) ? doc[k].meta : [];
    const plain = meta.filter((x) => x.type !== 'code');
    const code = meta.filter((x) => x.type === 'code');
    html += `<h3 class="hint" style="margin:12px 0 4px;font-weight:700;color:var(--ink)">${label} · ${doc[k].rows.length} rows</h3>`;
    if (plain.length) html += `<dl>${plain.map((x) => `<dt>${esc(x.label)}</dt><dd>${esc(x.value)}</dd>`).join('')}</dl>`;
    html += code.map((x) => `<details><summary>${esc(x.label)}</summary><pre>${esc(x.value)}</pre></details>`).join('');
  }
  const n = doc.rulings && doc.rulings.items ? Object.keys(doc.rulings.items).length : 0;
  if (n) html = `<p class="hint"><b>${n} allocation${n === 1 ? '' : 's'}</b> made on the tab since this close; the next close turns them into categorising rules.</p>` + html;
  const when = doc.published ? new Date(doc.published) : null;
  return `<section class="fin-card" id="sources"><h2>Sources</h2><p class="hint">Published ${when && !isNaN(when) ? esc(when.toLocaleString('en-AU', { timeZone: 'Australia/Perth', dateStyle: 'medium', timeStyle: 'short' })) : esc(doc.published)} (Perth) by the monthly close. Transfers and card repayments between your own accounts are left out of the totals so nothing counts twice.</p>${html}</section>`;
}

function navHtml(m) {
  const w = m.waiting, n = w.to_sort + w.flagged;
  const links = [['budget', 'Budget'], ['review', `To sort${n ? ` <b>${n}</b>` : ''}`], ...(m.business.rows.length ? [['business', 'Business']] : []), ['transactions', 'Transactions'], ['by-month', 'Charts'], ['loans', 'Loans'], ['statements', 'Statements']];
  return `<nav class="fin-nav" aria-label="Sections"><div class="fin-wrap">${links.map(([id, label]) => `<button type="button" data-jump="${id}">${label}</button>`).join('')}</div></nav>`;
}

export function pageHtml(doc, m, { width = 360, q = '', all = false, openLoose = false, small = false } = {}) {
  if (m.params.view === 'dashboard') return dashboardHtml(doc, dashboardModel(doc, m.params), { width, openLoose, small });
  return heroHtml(m, doc) + navHtml(m) + `<main class="fin-wrap fin-main">${stripHtml(m)}${budgetHtml(m)}
    ${reviewHtml(doc, m.params, m.codes)}${businessHtml(m)}
    <section class="fin-card" id="transactions"><h2>Transactions</h2><p class="hint">Every row for the filters above, newest first. Tap one to allocate it.</p>
      <input type="search" class="fin-search" id="txn-q" placeholder="Search description, category, note or amount" value="${esc(q)}" autocomplete="off">
      <div id="txn-body">${txnHtml(doc, m.params, q, all, m.codes)}</div></section>
    <div class="fin-grid2">
      <section class="fin-card" id="by-month"><h2>Money in and out by month</h2><p class="hint">Tap a month to show it.</p>
        <div class="fin-legend" aria-hidden="true">${SERIES.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('')}</div>
        <div class="fin-chart" id="chart-month">${monthlyChart(m, width)}</div></section>
      <section class="fin-card" id="by-category"><h2>Where the money went</h2><p class="hint">Money out by category, between-account moves left out. Tap a bar to filter the transactions.</p>
        <div class="fin-chart" id="chart-cat">${categoryChart(m, width)}</div></section>
    </div>
    ${loansHtml(m, doc)}${statementsHtml(doc)}${codesHtml(m)}${sourcesHtml(doc)}
    <p class="fin-foot">Private: served from a Cloudflare store behind Access${doc.viewer ? ` · signed in as ${esc(doc.viewer)}` : ''}.</p></main>`;
}

// The allocation sheet: the transaction, a search that takes a code or a name, the categories
// by tier, a note, and whether the next close should treat its look-alikes the same way.
export function pickOptions(reg, q) {
  const needle = String(q || '').trim().toLowerCase().replace(/\s+/g, '');
  if (!needle) return reg;
  const code = (r) => r.code.toLowerCase();
  const exact = reg.filter((r) => code(r) === needle);
  if (exact.length) return exact;
  // A group code shows that group (T, not XXX); "ent-" or "ent2" the codes it starts.
  const group = reg.filter((r) => tierOf(code(r)) === needle);
  if (group.length) return group;
  const dashed = needle.replace(/^([a-z]{1,3})(\d)/, '$1-$2');
  const prefix = reg.filter((r) => code(r).startsWith(dashed));
  if (prefix.length && /^[a-z]{1,3}(-\d*)?$/.test(dashed)) return prefix;
  return reg.filter((r) => code(r).startsWith(needle) || r.category.toLowerCase().includes(String(q).trim().toLowerCase()));
}

export function sheetHtml(row, reg, codes, { q = '', pick = null, note = '', like = false, busy = false, error = '', groups = DEFAULT_GROUPS, left = 0 } = {}) {
  const opts = pickOptions(reg, q);
  const chosen = pick || row.category;
  // A flagged row that is already in the right category can be kept: that settles the flag.
  const keep = chosen === row.category && Boolean(row.note) && row.group !== 'To sort' && !row.ruled;
  const known = new Set(groups.map((g) => g.code));
  const all = [...groups, ...Array.from(new Set(opts.map((r) => tierOf(r.code)).filter((c) => !known.has(c)))).map((c) => ({ code: c, name: c }))];
  const list = all.map(({ code: gc, name }) => {
    const rows = opts.filter((r) => tierOf(r.code) === gc);
    if (!rows.length) return '';
    return `<h4>${esc(name)}</h4>${rows.map((r) => `<button type="button" class="opt${r.category === chosen ? ' on' : ''}${r.category === row.category ? ' now' : ''}" data-pick="${esc(r.category)}">${codeTag(r.code)}<span class="name">${esc(r.category)}</span>${r.category === row.category ? '<em>now</em>' : ''}</button>`).join('')}`;
  }).join('') || '<p class="fin-empty">No category matches. Try a code such as FOO-1, a group such as ENT, or part of a name.</p>';
  const ruled = row.ruled ? `<p class="hint">Allocated on the tab${row.ruled.by ? ` by ${esc(row.ruled.by)}` : ''}${row.ruled.from ? `, was ${esc(row.ruled.from.category)}` : ''}.</p>` : '';
  return `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
    <div class="sheet-head"><div><p class="hint" style="margin:0">${esc(dayLabel(row.date))} · ${esc(shortAcct(row.account))}</p>
      <h2 id="sheet-title">${esc(row.description)}</h2><p class="sheet-amt${row.amount > 0 ? ' pos' : ''}">${esc(signed(row.amount))}</p>
      <p class="hint" style="margin:0">Now: ${catCell(codes, row.category)}${left ? ` · ${left} more to settle after this` : ''}</p>${row.note ? `<p class="sheet-why">${esc(row.note)}</p>` : ''}${ruled}</div>
      <button type="button" class="sheet-x" data-sheet="close" aria-label="Close">✕</button></div>
    <input type="search" class="fin-search" id="sheet-q" placeholder="Code, group or name, e.g. FOO-1, ENT or groceries" value="${esc(q)}" autocomplete="off" enterkeyhint="done">
    <div class="sheet-list" id="sheet-list">${list}</div>
    <label class="sheet-note">Note (optional)<input type="text" id="sheet-note" maxlength="200" value="${esc(note)}" placeholder="Why, or who it was for"></label>
    <label class="sheet-like"><input type="checkbox" id="sheet-like"${like ? ' checked' : ''}> Treat other “${esc(row.description)}” transactions the same way from the next close</label>
    ${error ? `<p class="sheet-err" role="alert">${esc(error)}</p>` : ''}
    <div class="sheet-acts">${row.ruled ? `<button type="button" class="fin-more ghost" data-sheet="undo"${busy ? ' disabled' : ''}>Undo allocation</button>` : ''}
      <button type="button" class="fin-save" data-sheet="save"${busy || (chosen === row.category && !keep) ? ' disabled' : ''}>${busy ? 'Saving…' : `${keep ? 'Keep in' : 'Allocate to'} ${esc(codes.get(chosen) || '')} ${esc(chosen)}`}</button></div>
  </div>`;
}

// ---- the page ----------------------------------------------------------------------------

const ERRORS = {
  401: 'Signed out. Reload the page to sign in again.',
  404: 'Nothing published yet. The first monthly close puts the figures here.',
  503: 'Finance is not set up yet: the store is not bound to the Worker.',
};

async function start(root) {
  let doc;
  try {
    const res = await fetch('/api/brain/finance', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(ERRORS[res.status] || (body && body.error) || `HTTP ${res.status}`);
    doc = body;
  } catch (err) {
    root.innerHTML = `<header class="fin-hero"><div class="fin-wrap"><div class="fin-top"><span class="fin-brand"><i aria-hidden="true"></i>Finance</span><a href="../#focus">Brain ↗</a></div><div class="fin-err">${esc(err.message)}</div></div></header>`;
    return;
  }
  const months = monthsOf(doc.transactions.rows);
  let q = '', all = false, last = null, cur = viewOf(doc), jumpTo = null, shownView = null, openLoose = false, small = false;
  const draw = () => {
    const p = readParams(location.hash, months);
    cur = viewOf(doc);
    const width = Math.min(root.clientWidth || 360, 1180) < 900 ? Math.max(300, (root.clientWidth || 360) - 56) : 520;
    // A new screen opens at its top; a redraw of the same screen keeps its place.
    const scrollY = shownView === p.view ? window.scrollY : 0;
    if (p.view === 'detail') {
      const m = model(cur, p);
      root.innerHTML = pageHtml(cur, m, { width, q, all });
      last = m;
      wireDetail(m);
    } else {
      const d = dashboardModel(cur, p);
      root.innerHTML = dashboardHtml(cur, d, { width: Math.min(Math.max(300, (root.clientWidth || 360) - 56), 1100), openLoose, small });
      last = d;
      wireDashboard(d);
    }
    wireCommon(p);
    shownView = p.view;
    window.scrollTo(0, scrollY);
    // A jump asked for before the redraw (a budget row, "Show all months") lands after it.
    if (jumpTo) { const el = document.getElementById(jumpTo); jumpTo = null; if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  };
  const go = (patch) => {
    const p = { ...readParams(location.hash, months), ...patch };
    all = false;
    const next = writeParams(p);
    if (next === location.hash) draw(); else location.hash = next;
  };
  const tip = (host, ev, lines) => {
    let t = host.querySelector('.fin-tip');
    if (!t) { t = document.createElement('div'); t.className = 'fin-tip'; host.appendChild(t); }
    t.replaceChildren(...lines.map((ln, i) => { const el = document.createElement(i ? 'span' : 'b'); el.textContent = ln; if (i) { const d = document.createElement('div'); d.appendChild(el); return d; } return el; }));
    const box = host.getBoundingClientRect();
    t.style.left = `${Math.max(0, Math.min(box.width - t.offsetWidth, ev.clientX - box.left + 12))}px`;
    t.style.top = `${Math.max(0, ev.clientY - box.top - t.offsetHeight - 10)}px`;
  };
  const SETS = { b: 'basis', s: 'spend', r: 'rental' };
  function wireCommon(p) {
    root.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => { if (b.dataset.view !== p.view) go({ view: b.dataset.view, category: null, group: null }); }; });
    root.querySelectorAll('[data-jump]').forEach((b) => { b.onclick = () => document.getElementById(b.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  }
  function wireDashboard(d) {
    const p = d.params;
    root.querySelector('#f-month').onchange = (e) => go({ month: e.target.value });
    root.querySelectorAll('[data-set]').forEach((b) => {
      b.onclick = () => { const [k, v] = b.dataset.set.split(':'); go({ [SETS[k]]: v }); };
    });
    // A line taps through to its transactions on Detail: the month for the month's pressure,
    // every month for an average or the year to date.
    root.querySelectorAll('[data-line]').forEach((el) => {
      el.onclick = () => {
        const inMonth = Boolean(el.closest('#pressure')) && p.basis === 'month';
        jumpTo = 'transactions';
        go({ view: 'detail', category: el.dataset.line, group: null, account: null, month: inMonth ? d.month : 'all' });
      };
    });
    root.querySelectorAll('[data-loose]').forEach((el) => { el.onclick = () => { openLoose = !openLoose; draw(); }; });
    root.querySelectorAll('[data-small]').forEach((el) => { el.onclick = () => { small = !small; draw(); }; });
    root.querySelectorAll('[data-detail]').forEach((b) => {
      b.onclick = () => { jumpTo = b.dataset.detail; go({ view: 'detail', category: null, group: null, account: null, month: b.dataset.detail === 'review' ? 'all' : d.month }); };
    });
    const cn = root.querySelector('#chart-net');
    cn.querySelectorAll('[data-net]').forEach((r) => {
      const row = d.net.find((x) => x.month === r.dataset.net);
      r.addEventListener('pointermove', (ev) => tip(cn, ev, [`${monthName(row.month)}${row.complete ? '' : ' so far'}`, `Money in: ${money(row.money_in)}`, `Money out: ${money(row.money_out)}`, `Net: ${money(row.net)}`]));
      r.addEventListener('pointerleave', () => cn.querySelector('.fin-tip')?.remove());
      r.addEventListener('click', () => go({ month: row.month }));
    });
  }
  function wireDetail(m) {
    const p = m.params;
    root.querySelector('#f-month').onchange = (e) => go({ month: e.target.value === 'all' ? 'all' : e.target.value, category: null });
    root.querySelector('#f-account').onchange = (e) => go({ account: e.target.value || null });
    root.querySelectorAll('[data-group]').forEach((b) => { b.onclick = () => go({ group: b.dataset.group || null, category: null }); });
    root.querySelectorAll('[data-clear-category]').forEach((b) => { b.onclick = () => go({ category: null }); });
    root.querySelectorAll('[data-all-months]').forEach((b) => { b.onclick = () => { jumpTo = 'review'; go({ month: 'all', category: null }); }; });
    root.querySelectorAll('tr[data-category]').forEach((tr) => {
      tr.onclick = () => { jumpTo = 'transactions'; go({ category: p.category === tr.dataset.category ? null : tr.dataset.category, group: null }); };
    });
    const cm = root.querySelector('#chart-month');
    cm.querySelectorAll('[data-month]').forEach((r) => {
      const row = m.monthly.find((x) => x.month === r.dataset.month);
      r.addEventListener('pointermove', (ev) => tip(cm, ev, [monthName(row.month), ...SERIES.map((s) => `${s.name}: ${money(row[s.key])}`)]));
      r.addEventListener('pointerleave', () => cm.querySelector('.fin-tip')?.remove());
      r.addEventListener('click', () => go({ month: p.month === row.month ? 'all' : row.month, category: null }));
    });
    const cc = root.querySelector('#chart-cat');
    cc.querySelectorAll('[data-cat]').forEach((r) => {
      const row = m.byCategory[+r.dataset.cat];
      r.addEventListener('pointermove', (ev) => tip(cc, ev, [row.category, `${money2(row.money_out)} out`, `${row.transactions} transaction${row.transactions === 1 ? '' : 's'}`, row.group]));
      r.addEventListener('pointerleave', () => cc.querySelector('.fin-tip')?.remove());
      r.addEventListener('click', () => { jumpTo = 'transactions'; go({ category: p.category === row.category ? null : row.category }); });
    });
    const qEl = root.querySelector('#txn-q');
    const body = root.querySelector('#txn-body');
    const redrawTxn = () => {
      body.innerHTML = txnHtml(cur, last.params, q, all, last.codes);
      const more = body.querySelector('#txn-all');
      if (more) more.onclick = () => { all = true; redrawTxn(); };
    };
    qEl.oninput = () => { q = qEl.value; redrawTxn(); };
    redrawTxn();
  }
  // Tapping any transaction row opens the allocation sheet (Brain D-152 A).
  // From the To sort list the sheet works as a sweep: saving one opens the next.
  root.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-txn]');
    if (tr && !e.target.closest('a')) openSheet(tr.dataset.txn, Boolean(tr.closest('#review')));
  });
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const tr = e.target.closest && e.target.closest('tr[data-txn], tr[data-category], [data-line], [data-loose], [data-small]');
    if (tr && e.target === tr) { e.preventDefault(); tr.click(); }
  });
  let sheet = null;
  const sweepIds = () => reviewRows(cur.transactions.rows, readParams(location.hash, months)).map((r) => r.id);
  function openSheet(id, sweep = false) {
    const row = cur.transactions.rows.find((r) => r.id === id);
    if (!row) return;
    const queue = sweep ? sweepIds() : [];
    sheet = { row, sweep, queue, left: sweep ? Math.max(0, queue.length - 1) : 0, q: '', pick: null, note: row.ruled ? row.ruled.note || '' : '', like: row.ruled ? Boolean(row.ruled.like) : false, busy: false, error: '' };
    const host = document.createElement('div');
    host.className = 'sheet-wrap';
    host.id = 'sheet-wrap';
    document.body.appendChild(host);
    document.body.classList.add('sheet-open');
    renderSheet();
    // On a phone the keyboard would cover the list, so only the desk starts in the search box.
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) host.querySelector('#sheet-q')?.focus({ preventScroll: true });
  }
  function closeSheet() {
    document.getElementById('sheet-wrap')?.remove();
    document.body.classList.remove('sheet-open');
    sheet = null;
  }
  function renderSheet(keepList = false) {
    const host = document.getElementById('sheet-wrap');
    if (!host || !sheet) return;
    const reg = registry(cur);
    const codes = new Map(reg.map((r) => [r.category, r.code]));
    const scroll = host.querySelector('#sheet-list')?.scrollTop || 0;
    const focusQ = document.activeElement && document.activeElement.id === 'sheet-q';
    host.innerHTML = sheetHtml(sheet.row, reg, codes, { ...sheet, groups: groupsOf(cur) });
    if (keepList) host.querySelector('#sheet-list').scrollTop = scroll;
    const qEl = host.querySelector('#sheet-q');
    if (focusQ) { qEl.focus(); qEl.setSelectionRange(qEl.value.length, qEl.value.length); }
    qEl.oninput = () => {
      sheet.q = qEl.value;
      const only = pickOptions(reg, sheet.q);
      if (only.length === 1) sheet.pick = only[0].category;
      renderSheet();
    };
    qEl.onkeydown = (ev) => { if (ev.key === 'Enter') { const only = pickOptions(reg, sheet.q); if (only.length) { sheet.pick = only[0].category; renderSheet(); } } };
    host.querySelector('#sheet-note').oninput = (ev) => { sheet.note = ev.target.value; };
    host.querySelector('#sheet-like').onchange = (ev) => { sheet.like = ev.target.checked; };
    host.onclick = (ev) => {
      if (ev.target === host) return closeSheet();
      const b = ev.target.closest('[data-pick], [data-sheet]');
      if (!b) return;
      if (b.dataset.pick) { sheet.pick = b.dataset.pick; sheet.error = ''; return renderSheet(true); }
      if (b.dataset.sheet === 'close') return closeSheet();
      if (b.dataset.sheet === 'save') return save(false);
      if (b.dataset.sheet === 'undo') return save(true);
    };
  }
  async function save(clear) {
    const r = sheet.row;
    sheet.busy = true; sheet.error = ''; renderSheet(true);
    try {
      const base = doc.transactions.rows.find((x) => x.id === r.id);
      const res = await fetch('/api/brain/finance/allocate', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Brain-Write': '1', Accept: 'application/json' },
        body: JSON.stringify({ id: r.id, fp: { date: base.date, amount: base.amount, description: base.description, account: base.account },
          ...(clear ? { clear: true } : { category: sheet.pick || r.category, note: sheet.note, like: sheet.like }) }),
      });
      const out = await res.json().catch(() => null);
      if (!res.ok) throw new Error(res.status === 401 ? 'Signed out. Reload the page to sign in again.' : (out && out.error) || `HTTP ${res.status}`);
      doc.rulings = out.rulings;
      const { sweep, queue } = sheet;
      closeSheet();
      draw();
      if (sweep && !clear) {
        // The next row of the list as it stood, if it still needs settling.
        const still = new Set(sweepIds());
        const at = queue.indexOf(r.id);
        const next = queue.slice(at + 1).concat(queue.slice(0, Math.max(0, at))).find((id) => still.has(id));
        if (next) openSheet(next, true);
      }
    } catch (err) {
      if (!sheet) return;
      sheet.busy = false; sheet.error = `Not saved: ${err.message}`; renderSheet(true);
    }
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet) closeSheet(); });
  window.addEventListener('hashchange', draw);
  let rw = root.clientWidth;
  window.addEventListener('resize', () => { if (Math.abs(root.clientWidth - rw) > 40) { rw = root.clientWidth; draw(); } });
  draw();
}

if (typeof document !== 'undefined') {
  const root = document.getElementById('fin');
  if (root) start(root);
}
