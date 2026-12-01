// Brain viewer preview: screenshots of the real page with synthetic data. Not a test.
//
//   node tests/brain-preview.mjs [--url https://staldexgames.pages.dev] [--out <dir>] [--wide] [--finance [--finance-data <publish.json>]]
//
// Without --url it serves `site/` from this checkout on 127.0.0.1, so a change can be seen
// before it merges. With --url it opens the deployed site instead, to confirm a deploy is
// live. --wide uses a desktop window instead of a phone. Either way the Worker API
// (/api/brain/*) is answered here with made-up data, so no Brain content, token or
// sign-in is involved. Needs Playwright with Chromium.
import { createServer } from 'node:http';
import { allocate } from '../worker-brain/src/finance.js';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const SITE = fileURLToPath(new URL('../site/', import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const OUT = opt('--out') || 'brain-preview';

// ---- synthetic Brain -------------------------------------------------------------

const entry = (ref, extra = {}) => ({
  ref, title: `Synthetic task ${ref}`, source: 'item', home: 'project:alpha', lens: 'work', context: 'computer',
  area: null, hot: [], section: 'next', blocked_by: [], claude: null, no_owner: false, priority: null,
  due: 'unknown', review: 'unknown', owner: 'leon', state: 'open', kind: 'action', minutes: null, ai: null,
  next: `Next step for ${ref}.`, ...extra,
});
const slot = (extra = {}) => ({
  focal: null, hot: [], hot_total: 0, claude: [], claude_total: 0,
  quiet: { needs_review_date: [], no_owner: [], unconfirmed: [], close_proposed: [] },
  contexts: { emails: { count: 1, hot: true }, calls: { count: 0, hot: false }, computer: { count: 2, hot: false },
    errands: { count: 0, hot: false }, agendas: { count: 0, hot: false }, waiting: { count: 0, hot: false },
    claude: { count: 0, hot: false } },
  areas: {}, ...extra,
});
const VIEW = {
  schema: 'brain-command-centre/1', date: new Date().toISOString().slice(0, 10),
  work_hours: { work_days: [0, 1, 2, 3, 4], work_start: '08:00', work_end: '17:00' },
  entries: [
    entry('WORK-SYS-60101.01', { section: 'hot', hot: ['due tomorrow'], context: 'emails', area: '1', minutes: '60', due: '2026-01-02', priority: 'P1' }),
    entry('WORK-COMP-60101.02', { area: '2' }),
    entry('PROJ-TT-60101.03', { source: 'card', home: 'project:alpha', lens: 'ventures', section: 'hot', hot: ['blocks PROJ-TT-60101.04'] }),
    entry('PA-ADMIN-60101.05', { lens: 'personal', context: 'errands' }),
    entry('DEV-60101.06', { source: 'card', home: 'project:beta', lens: 'brain', section: 'hot', hot: ['flagged hot'] }),
    entry('D-1', { home: 'project:beta', lens: 'brain', kind: 'decision' }),
    entry('P-WORK-COMP-60101.07', { area: '2', flags: ['unconfirmed'], title: 'A new item the brief found' }),
    entry('WORK-LEAD-60101.08', { area: '1', kind: 'decision', title: 'Pick which of two clashing meetings moves', due: '2026-01-03' }),
    entry('WORK-LEAD-60101.09', { area: '1', kind: 'decision', title: 'Which venue for the planning day', flags: ['close-proposed'], evidence: 'Leon chose the cafe in his reply of 2 Jan.' }),
    entry('WORK-SYS-60101.10', { area: '1', section: 'hot', hot: ['due today'], title: 'Chase the signed variation', flags: ['close-proposed'], evidence: 'Reply sent 1 Jan 16:02.' }),
    entry('WORK-SYS-60101.11', { area: '1', title: 'Draft the board paper', ai: 'prepare', claude: 'back', prepared: '2026-01-02, draft in projects/alpha/QUEUE.md' }),
    entry('WORK-SYS-60101.12', { area: '1', title: 'Prepare the insurance declaration', ai: 'prepare', claude: 'back', prepared: '2026-01-02, session https://claude.ai/code/session_01SYNTHETIC, run-up projects/alpha/prepared/WORK-SYS-60101.12.md' }),
  ],
  lenses: {
    work: slot({ focal: { ref: 'WORK-SYS-60101.01', reason: 'chosen by the morning brief' }, hot: ['WORK-SYS-60101.10'], hot_total: 2, claude: ['WORK-SYS-60101.12', 'WORK-SYS-60101.11'], claude_total: 2,
      areas: { 1: { name: 'Systems', hours: 16, count: 1, hot: true }, 2: { name: 'Compliance', hours: 8, count: 1, hot: false } } }),
    ventures: slot({ focal: { ref: 'PROJ-TT-60101.03', reason: 'hottest by rule' }, hot_total: 1 }),
    personal: slot(),
    brain: slot({ focal: { ref: 'DEV-60101.06', reason: 'hottest by rule' }, hot_total: 1 }),
    all: slot({ focal: { ref: 'WORK-SYS-60101.01', reason: 'chosen by the morning brief' },
      hot: ['PROJ-TT-60101.03', 'DEV-60101.06'], hot_total: 3 }),
  },
  allocation: { areas: { 1: { name: 'Systems', hours: 16 }, 2: { name: 'Compliance', hours: 8 } }, float: 6, total: 40 },
  inbox: [
    { kind: 'line', raw: 'A raw idea typed on the phone', details: {}, family: 'PROJ-TT', text: 'A raw idea typed on the phone', home: 'project:alpha', date: new Date().toISOString().slice(0, 10), path: 'projects/alpha/QUEUE.md', ref: null, lens: 'ventures' },
    { kind: 'line', raw: 'An old idea from January', details: {}, family: 'DEV', text: 'An old idea from January', home: 'project:beta', date: '2026-01-03', path: 'projects/beta/QUEUE.md', ref: null, lens: 'brain' },
    { kind: 'line', raw: 'Book the crane inspection `categorised: 2026-01-02` `family: WORK-COMP` `priority: P1`', details: { categorised: '2026-01-02', family: 'WORK-COMP', priority: 'P1' }, family: 'WORK-COMP', text: 'Book the crane inspection', home: 'project:alpha', date: '2026-01-02', path: 'projects/alpha/QUEUE.md', ref: null, lens: 'work' },
    { kind: 'unconfirmed', text: 'A new item the brief found', home: 'project:alpha', date: '2026-01-02', path: 'register/open-items.md', ref: 'P-WORK-COMP-60101.07', lens: 'work' },
    { kind: 'close', text: 'An item the debrief thinks is done', home: 'project:alpha', date: '2026-01-01', path: 'register/open-items.md', ref: 'WORK-SYS-60101.01', lens: 'work' },
    { kind: 'close', text: 'Chase the signed variation', home: 'project:alpha', date: '2026-01-01', path: 'register/open-items.md', ref: 'WORK-SYS-60101.10', lens: 'work' },
    { kind: 'close', text: 'Which venue for the planning day', home: 'project:alpha', date: '2026-01-01', path: 'register/open-items.md', ref: 'WORK-LEAD-60101.09', lens: 'work' },
  ],
  someday: [
    { text: 'Learn the ukulele', raw: 'Learn the ukulele `someday: 2026-01-01`', date: '2026-01-01', family: 'PA-HOME', home: 'project:alpha', path: 'projects/alpha/QUEUE.md', lens: 'personal' },
    { text: 'Rebrand the tender templates', raw: 'Rebrand the tender templates `someday: 2026-01-02`', date: '2026-01-02', family: 'WORK-PIPE', home: 'project:alpha', path: 'projects/alpha/QUEUE.md', lens: 'work' },
  ],
  gaps: ['Synthetic preview data.'],
};
const filler = (n) => Array.from({ length: n }, (_, i) => `Filler paragraph ${i + 1} so the jump has somewhere to scroll.`).join('\n\n');
const item = (id, title, home) => `### ${title}\n\`id: ${id}\` \`home: ${home}\` \`kind: action\` \`state: open\` \`owner: leon\` \`due: unknown\` \`review: unknown\`\n\nSource: synthetic\nNext: Next step for ${id}.\n`;
const card = (id, title) => `### ${title}\n\n\`id: ${id}\` \`priority: P2\` \`effort: S\` \`risk: low\` \`burnable: no\` \`blocked-by: none\`\n\nOutcome: Synthetic outcome.\n`;
const FILES = {
  'INDEX.md': '# Portfolio\n\n| Project | Status |\n|---|---|\n| alpha | active |\n| beta | active |\n',
  'views/command-centre.json': JSON.stringify(VIEW),
  'register/open-items.md': `# Open items\n\n${filler(20)}\n\n${['WORK-SYS-60101.01', 'WORK-COMP-60101.02', 'PA-ADMIN-60101.05']
    .map((id) => `${item(id, `Synthetic task ${id}`, 'project:alpha')}\n${filler(6)}`).join('\n')}\n${filler(2)}\n\n` +
    item('P-WORK-COMP-60101.07', 'A new item the brief found', 'project:alpha').replace('`review: unknown`', '`review: unknown` `unconfirmed: 2026-01-02`'),
  'register/decisions.md': `# Decisions\n\n${filler(10)}\n\n${item('D-1', 'Synthetic decision D-1', 'project:beta').replace('kind: action', 'kind: decision')}`,
  'projects/alpha/QUEUE.md': `---\nproject: alpha\ntype: queue\nupdated: 2026-01-01\n---\n\n# alpha — queue\n\n${filler(12)}\n\n${card('PROJ-TT-60101.03', 'Synthetic task PROJ-TT-60101.03')}\n## Inbox\n\n- A raw idea\n`,
  'projects/alpha/prepared/WORK-SYS-60101.12.md': `---\ntype: document\nlifecycle: open\ndate: 2026-01-02\n---\n\n# Run-up: Prepare the insurance declaration\n\nSynthetic run-up.\n`,
  'projects/beta/QUEUE.md': `---\nproject: beta\ntype: queue\nupdated: 2026-01-01\n---\n\n# beta — queue\n\n${filler(12)}\n\n${card('DEV-60101.06', 'Synthetic task DEV-60101.06')}\n## Inbox\n`,
};
const sha = (path) => Buffer.from(path).toString('hex').slice(0, 40).padEnd(40, '0');
const TREE = {
  repo: 'synthetic/brain', ref: 'main', truncated: false, viewer: null,
  commit: { sha: 'f'.repeat(40), date: new Date().toISOString(), message: 'synthetic' },
  files: Object.entries(FILES).map(([path, text]) => ({ path, sha: sha(path), size: text.length })),
};

const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const yesterday = new Date(Date.now() + 8 * 3600e3 - 86400e3).toISOString().slice(0, 10);
const TIME = [
  // Left in Today yesterday: it sits at the top of Next this morning (Brain D-121 B).
  { date: yesterday, kind: 'today', start: '08:00', end: '', minutes: 0, ref: 'WORK-LEAD-60101.09', area: '', lens: 'work', note: '1' },
  { date: today, kind: 'tracked', start: '08:30', end: '10:00', minutes: 90, ref: 'WORK-SYS-60101.01', area: '1', lens: 'work', note: 'Synthetic' },
  { date: today, kind: 'entered', start: '', end: '', minutes: 120, ref: '', area: 'vol', lens: 'work', note: 'entered on the viewer' },
  { date: today, kind: 'tracked', start: '19:00', end: '20:00', minutes: 60, ref: 'DEV-60101.06', area: '', lens: 'brain', note: 'Synthetic' },
];
const writes = [];

// The Finance tab's figures (Brain DEV-61115.01): made up, seeded so every run draws alike.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const FIN_CATS = [['Food and groceries', 1800, 22], ['Utilities', 450, 4], ['Phone and internet', 265, 3], ['Transport', 200, 6],
  ['Insurance', 330, 2], ['Health and fitness', 160, 3], ['Kids', 200, 4], ['Clothing', 400, 3], ['Eating out', 600, 10], ['Travel and fun', 1200, 3]];
const FIN_TXN = [];
const finMonths = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
for (const m of finMonths) {
  const lastDay = m === '2026-11' ? 14 : 28;
  const add = (group, category, amount, extra = {}) => FIN_TXN.push({ id: `S${String(FIN_TXN.length + 1).padStart(4, '0')}`, date: `${m}-${String(1 + Math.floor(rnd() * lastDay)).padStart(2, '0')}`, month: m,
    account: extra.account || (rnd() > 0.5 ? 'Bank everyday ••0001' : 'Card ••0002'), owner: 'Synthetic', description: extra.description || `${category.toUpperCase()} SHOP ${Math.floor(rnd() * 900 + 100)}`,
    amount: Math.round(amount * 100) / 100, balance: null, category, group, note: extra.note || '' });
  for (const [cat, budget, n] of FIN_CATS) {
    const k = m === '2026-11' ? Math.ceil(n / 2) : n;
    for (let i = 0; i < k; i++) add('Living', cat, -(budget / n) * (0.6 + rnd() * (cat === 'Clothing' ? 1.4 : 0.8)));
  }
  add('Money in', 'Wages', 9000, { account: 'Bank everyday ••0001', description: 'SALARY SYNTHETIC CO' });
  add('Money in', 'Rebates', 300, { account: 'Bank everyday ••0001', description: 'HEALTH REBATE' });
  add('Housing', 'Home loan', -4200, { account: 'Bank everyday ••0001', description: 'LOAN REPAYMENT' });
  if (rnd() > 0.4) add('Housing', 'Repairs', -800 * rnd() - 200, { description: 'HANDYMAN SERVICES' });
  add('Own accounts', 'Card repayment', -2500, { account: 'Bank everyday ••0001', description: 'CARD PAYMENT' });
  add('To sort', 'To sort', -150 * rnd() - 20, { note: 'Unknown payee' });
  // Spent for a business and owed back (Brain DEV-61121.01).
  add('Business', 'Acme expenses to forward', -180 * rnd() - 40, { description: 'OFFICE SUPPLIES' });
  if (rnd() > 0.5) add('Business', 'Beta expenses to forward', -90 * rnd() - 30, { description: 'TRADEMARK FEE' });
  add('Business', 'Business - personal', -45, { description: 'CLOUD HOSTING' });
}
// --finance-data <file>: draw a local publish document instead (a close's figures, kept
// outside every repository; the screenshots then hold real figures and stay local too).
const FINANCE_REAL = opt('--finance-data') ? JSON.parse(await readFile(opt('--finance-data'), 'utf8')) : null;
const FINANCE = {
  schema: 'brain-finance/1', published: new Date().toISOString(), viewer: null,
  transactions: { rows: FIN_TXN, meta: [{ label: 'Input', value: 'Synthetic statements' }, { label: 'categorise.py', value: '# synthetic\nRULES = []', type: 'code', lang: 'python' }] },
  budget: { rows: FIN_CATS.map(([category, monthly_budget]) => ({ category, monthly_budget, basis: 'synthetic' })), meta: [{ label: 'Source', value: 'Synthetic budget' }] },
  accounts: { rows: [
    { account: 'Bank everyday ••0001', owner: 'Synthetic', type: 'Transaction', status: 'Loaded', loaded_to: '2026-11-14', latest_balance: 12000, offset: 'No', note: 'Synthetic' },
    { account: 'Card ••0002', owner: 'Synthetic', type: 'Card', status: 'Loaded', loaded_to: '2026-11-14', latest_balance: -1800, offset: 'No', note: '' },
    { account: 'Savings ••0003', owner: 'Synthetic', type: 'Savings', status: 'Not loaded', loaded_to: '', latest_balance: null, offset: 'No', note: 'Statement to come' },
  ], meta: [] },
  categories: { rows: [
    ['IN-1', 'Wages', 'Money in'], ['IN-2', 'Rebates', 'Money in'], ['MTG-1', 'Home loan', 'Housing'], ['H-1', 'Repairs', 'Housing'],
    ...FIN_CATS.map(([category], i) => [i < 7 ? `BIL-${i + 1}` : `ENT-${i - 6}`, category, 'Living']),
    ['BUS-1', 'Acme expenses to forward', 'Business'], ['BUS-2', 'Beta expenses to forward', 'Business'], ['BUS-3', 'Business - personal', 'Business'],
    ['T-1', 'Card repayment', 'Own accounts'], ['XXX-1', 'To sort', 'To sort'],
  ].map(([code, category, group]) => ({ code, category, group })), groups: [
    { code: 'IN', name: 'Money in' }, { code: 'MTG', name: 'Mortgage' }, { code: 'H', name: 'House' }, { code: 'BIL', name: 'Bills' },
    { code: 'ENT', name: 'Entertainment' }, { code: 'BUS', name: 'Business' }, { code: 'T', name: 'Between own accounts' }, { code: 'XXX', name: 'To sort' },
  ], meta: [] },
  rulings: { schema: 'brain-finance-rulings/1', items: {} },
  // The Dashboard's assumptions (Brain DEV-61201.01, D-166 A), made up.
  scenarios: { schema: 'brain-finance-scenarios/1', income: ['Wages', 'Rebates'], loans: [{ loan: 'Home ••0009' }], eating_out: ['Eating out'],
    rental: { name: 'Synthetic St', rent_week: 550, letting_fee_pct: 9, holding: [{ label: 'Rates and water', monthly: 220 }, { label: 'Landlord insurance', monthly: 90 }] },
    assets: [{ label: 'Synthetic home', kind: 'property', property: 'Synthetic St', value: 950000, as_at: '2026-10-01' }],
    owed: [{ label: 'Rebates to repay', category: 'Rebates', opening: 0 }],
    meta: [{ label: 'Rent', value: 'Synthetic appraisal' }] },
  loans: { rows: [{ loan: 'Home ••0009', property: 'Synthetic St', status: 'Open', balance: 640000, as_at: '2026-11-14', rate: 6.1, repayment_now: 4200, repayment_from_15_dec: 4300, last_interest: 3250, note: 'Synthetic' }], meta: [] },
};

function answer(url, method = 'GET', body = null) {
  const u = new URL(url);
  if (method === 'POST') {
    writes.push([u.pathname, body]);
    // The daily log keeps a focal row, so a reload reads the pick back (Brain D-113 A).
    if (u.pathname === '/api/brain/focal') {
      const b = JSON.parse(body || '{}');
      TIME.push({ date: today, kind: 'focal', start: '12:00', end: '', minutes: 0, ref: b.ref || '', area: '', lens: b.lens || '', note: '' });
    }
    if (u.pathname === '/api/brain/place') {
      const b = JSON.parse(body || '{}');
      const hhmm = `12:${String(writes.length % 60).padStart(2, '0')}`;
      for (const it of b.items || []) TIME.push({ date: today, kind: it.kind || b.kind, start: hhmm, end: '', minutes: 0, ref: it.ref, area: '', lens: b.lens || '', note: String(it.note) });
    }
    if (u.pathname === '/api/brain/finance/allocate') {
      const doc = FINANCE_REAL || FINANCE;
      doc.rulings = allocate(doc, doc.rulings, JSON.parse(body || '{}'), { email: 'preview@example.com' });
      return { rulings: doc.rulings };
    }
    // Hand to Claude also starts the item's session (Brain D-132 C).
    if (u.pathname === '/api/brain/hand') return { path: 'synthetic', sha: 'x', commit: null, session: 'https://claude.ai/code/session_01PREVIEW', fire: 'started' };
    return { path: 'synthetic', sha: 'x', commit: null };
  }
  if (u.pathname === '/api/brain/finance') return FINANCE_REAL || FINANCE;
  if (u.pathname === '/api/brain/time') return { from: u.searchParams.get('from'), to: today, rows: TIME };
  if (u.pathname === '/api/brain/tree') return TREE;
  const path = u.searchParams.get('path');
  return path in FILES ? { path, sha: sha(path), text: FILES[path] } : null;
}

// ---- local static server ---------------------------------------------------------

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
function serveSite() {
  const server = createServer(async (req, res) => {
    let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
    if (path.startsWith('..')) { res.writeHead(403).end(); return; }
    if (!extname(path)) path = join(path, 'index.html');
    try {
      const body = await readFile(join(SITE, path));
      res.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

// ---- screenshots -------------------------------------------------------------------

const server = opt('--url') ? null : await serveSite();
const base = (opt('--url') || `http://127.0.0.1:${server.address().port}`).replace(/\/$/, '');
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const wide = args.includes('--wide');
const page = await browser.newPage(wide ? { viewport: { width: 1400, height: 900 } } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
// Fake timers, so the clock's first minute (Brain D-114 A) can be skipped rather than waited.
await page.clock.install({ time: Date.now() });
const problems = [];
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
await page.route('**/api/brain/**', (route) => {
  const req = route.request();
  const body = answer(req.url(), req.method(), req.postData());
  return route.fulfill({ status: body ? 200 : 404, contentType: 'application/json', body: JSON.stringify(body || { error: 'not found' }) });
});

const shots = [];
async function shot(name) {
  const file = join(OUT, `${String(shots.length + 1).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file });
  shots.push(file);
}
const settle = () => page.waitForTimeout(400);
// One chip names the lens and opens the chooser (Brain DEV-61026.34).
async function pickLens(lens) {
  if (!(await page.locator(`[data-cc-lens="${lens}"]`).count())) await page.locator('[data-cc-lens-open]').click();
  await page.locator(`[data-cc-lens="${lens}"]`).click();
  await settle();
}


// ---- the Finance tab (Brain DEV-61115.01) --------------------------------------------------
async function financeShots() {
  await page.goto(`${base}/brain/finance/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#tiles', { timeout: 10_000 }).catch(() => problems.push('the Finance tab never rendered'));
  // The Dashboard opens first (Brain DEV-61201.01, D-165 A).
  await settle(); await shot('finance-dashboard');
  for (const id of ['waterfall', 'wealth', 'pressure', 'net']) {
    if (!(await page.locator(`#${id}`).count())) problems.push(`the Dashboard has no #${id}`);
  }
  if (await page.locator('#transactions').count()) problems.push('the Dashboard carries the transactions table');
  if ((await page.locator('#waterfall .wf-row').count()) < 4) problems.push('the waterfall has too few steps');
  const landed = async () => (await page.locator('#waterfall .wf-row.total .wf-v').textContent()).trim();
  // A close without scenario assumptions has no rental switch, and says so (a real close
  // drawn with --finance-data may not carry them yet).
  const rental = (await page.locator('[data-set="r:rent"]').count()) > 0;
  if (!rental && !FINANCE_REAL) problems.push('the synthetic close has no rental switch');
  if (!rental && !(await page.locator('#waterfall .gap').count())) problems.push('no rental switch, and no note saying why');
  if (rental) {
    const leased = await landed();
    await page.locator('[data-set="r:rent"]').click(); await settle();
    if ((await landed()) === leased) problems.push('the rental switch did not move the month');
    await page.locator('#waterfall').scrollIntoViewIfNeeded(); await shot('finance-waterfall-rent');
  }
  await page.locator('[data-set="s:budget"]').click(); await settle();
  if (!/s=budget/.test(await page.evaluate(() => location.hash))) problems.push('the spending switch is not in the hash');
  await page.locator('#waterfall').scrollIntoViewIfNeeded(); await shot('finance-waterfall-budget');
  if (rental) await page.locator('[data-set="r:leased"]').click();
  await page.locator('[data-set="s:actual"]').click(); await settle();
  await page.locator('#pressure').scrollIntoViewIfNeeded(); await shot('finance-pressure');
  await page.locator('[data-set="b:3m"]').click(); await settle();
  if (await page.locator('[data-loose]').count()) {
    await page.locator('[data-loose]').click(); await settle();
    if (!(await page.locator('#pressure tr.sub-row').count())) problems.push('the no-budget row did not open');
  }
  await page.locator('#pressure').scrollIntoViewIfNeeded(); await shot('finance-pressure-3m');
  await page.locator('#net').scrollIntoViewIfNeeded(); await shot('finance-net');
  // Float and net wealth (Brain DEV-61201.02): the tiles open their make-up.
  if ((await page.locator('#tiles .fin-tile').count()) !== 6) problems.push('the Dashboard does not have six tiles');
  await page.locator('#wealth').scrollIntoViewIfNeeded(); await shot('finance-wealth');
  // A pressure line opens its transactions on Detail.
  await page.locator('#pressure tr[data-line]').first().click(); await settle();
  const hash = await page.evaluate(() => location.hash);
  if (!/v=detail/.test(hash) || !/c=/.test(hash)) problems.push('a pressure line did not open its transactions on Detail');
  await shot('finance-line-detail');
  await page.goto(`${base}/brain/finance/#v=detail`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#budget', { timeout: 10_000 }).catch(() => problems.push('the Detail screen never rendered'));
  await settle(); await shot('finance-top');
  for (const id of ['budget', 'by-month', 'by-category', 'loans', 'review', 'transactions', 'statements']) {
    if (!(await page.locator(`#${id}`).count())) problems.push(`Finance has no #${id}`);
  }
  if ((await page.locator('#budget tbody tr').count()) < 2) problems.push('Finance budget table is empty');
  await page.locator('#budget').scrollIntoViewIfNeeded(); await shot('finance-budget');
  await page.locator('#by-month').scrollIntoViewIfNeeded(); await shot('finance-charts');
  // Business (Brain DEV-61121.01): what each business owes back, outside living costs.
  if (!(await page.locator('#business tbody tr[data-category]').count())) problems.push('Finance has no Business rows');
  else {
    await page.locator('#business').scrollIntoViewIfNeeded(); await shot('finance-business');
    if (await page.locator('#budget tr[data-category*="to forward"]').count()) problems.push('a Business category is in the budget');
  }
  await page.locator('#budget tr[data-category]').first().click(); await settle();
  if (!/c=/.test(await page.evaluate(() => location.hash))) problems.push('tapping a budget row did not filter by category');
  await shot('finance-category');
  await page.selectOption('#f-month', 'all'); await settle();
  if ((await page.locator('#fin-title').textContent()) !== 'Year to date') problems.push('All months did not show the year to date');
  await page.evaluate(() => window.scrollTo(0, 0)); await shot('finance-year');
  await page.locator('#statements').scrollIntoViewIfNeeded(); await shot('finance-statements');
  // Allocate a to-sort row by typing its code (Brain D-152 A, D-155).
  await page.selectOption('#f-month', '2026-11'); await settle();
  await page.locator('#review tr[data-txn]').first().click(); await settle();
  if (!(await page.locator('.sheet').count())) problems.push('tapping a to-sort row opened no allocation sheet');
  else {
    await shot('finance-sheet');
    await page.locator('#sheet-q').fill('BIL-1'); await settle();
    await page.locator('#sheet-note').fill('Groceries at the market');
    await shot('finance-sheet-picked');
    await page.locator('[data-sheet="save"]').click(); await settle();
    if (!writes.some(([path, body]) => path === '/api/brain/finance/allocate' && /"category":"Food and groceries"/.test(body))) problems.push('Allocate wrote nothing');
    if (await page.locator('.sheet').count()) problems.push('the sheet stayed open after saving');
    if (!(await page.locator('#transactions .ruled, #review .ruled').count()) && !(await page.locator('.ruled').count())) problems.push('the allocated row shows no mark');
    await page.locator('#codes').scrollIntoViewIfNeeded(); await shot('finance-codes');
  }
}
if (args.includes('--finance')) {
  await financeShots();
  await browser.close();
  server?.close();
  console.log(shots.map((s) => `  ${s}`).join('\n'));
  console.log(problems.length ? `Problems:\n${problems.map((p) => `  - ${p}`).join('\n')}` : 'No problems found.');
  process.exit(problems.length ? 1 : 0);
}

const response = await page.goto(`${base}/brain/#focus`, { waitUntil: 'networkidle' });
console.log(`Opened ${base}/brain/ (${response?.status()}), app ${await page.evaluate(() =>
  document.querySelector('script[type=module]')?.getAttribute('src') || 'no module script')}`);
await page.waitForSelector('.cc', { timeout: 10_000 }).catch(() => problems.push('the command centre home never rendered'));
if (!(await page.locator('.cc-lens-chip').count())) problems.push('no lens chip');
await page.locator('[data-cc-lens-open]').click(); await settle(); await shot('lens-chooser');
if (!(await page.locator('.cc-chooser [data-cc-lens="work"]').count())) problems.push('the lens chip opened no chooser');
for (const lens of ['work', 'brain', 'all']) { await pickLens(lens); await shot(`focus-${lens}`); }
// Search from every tab (Brain DEV-61103.05): `/` opens it, results follow the typing, a hit opens its card.
if (!(await page.locator('#search-btn[href="#search"]').count())) problems.push('no Search in the top bar');
if (await page.locator('.cc-head .cc-tabs').count()) problems.push('the tabs are still inside the head row');
await page.keyboard.press('/'); await settle();
if (!(await page.locator('#cc-q').count())) problems.push('`/` did not open the search');
else {
  if (!(await page.evaluate(() => document.activeElement?.id === 'cc-q'))) problems.push('the search box did not take focus');
  await page.locator('#cc-q').fill('signed variation'); await settle();
  if (!(await page.locator('#cc-search-results a[data-cc-ref="WORK-SYS-60101.10"]').count())) problems.push('search did not find the card by its title');
  await shot('search');
  await page.locator('#cc-q').fill('crane'); await settle();
  if (!(await page.locator('#cc-search-results a[data-cc-line^="Book the crane inspection"]').count())) problems.push('search did not find a categorised line');
  await page.locator('#cc-q').fill('pa-admin-60101.05'); await settle();
  if (!(await page.locator('#cc-search-results a[data-cc-ref="PA-ADMIN-60101.05"]').count())) problems.push('search did not find an item in another lens by id');
  await page.locator('#cc-search-results a[data-cc-ref="PA-ADMIN-60101.05"]').click(); await settle();
  if (!(await page.locator('.tk-wrap:not([hidden]) #tk-title', { hasText: 'PA-ADMIN-60101.05' }).count())) problems.push('a search hit did not open its card');
  await shot('search-hit-card');
  await page.locator('[data-tk="hide"].tk-x').click(); await settle();
  await page.locator('#cc-q').fill('no such thing anywhere'); await settle();
  if (!(await page.locator('#cc-search-results .cc-empty', { hasText: 'Nothing open matches' }).count())) problems.push('an empty search does not say so');
}
// The Capture button is on every screen (Brain DEV-61105.01): the Allocation tab, then a file.
await page.goto(`${base}/brain/#allocation`); await settle();
if (!(await page.locator('.cc-fab:visible').count())) problems.push('no Capture button on the Allocation tab');
await page.goto(`${base}/brain/#/projects/alpha/QUEUE.md`); await settle();
if (!(await page.locator('.cc-fab:visible').count())) problems.push('no Capture button on a file');
await page.goto(`${base}/brain/#focus`); await settle(); await pickLens('all');
await page.locator('.cc-fab').click(); await settle();
if (!(await page.locator('.tk-wrap:not([hidden]) [data-tk-form="capture"]').count())) problems.push('Capture opened no card');
else {
  if (!(await page.evaluate(() => document.activeElement?.id === 'tk-cap-text'))) problems.push('the capture box did not take focus');
  await page.locator('#tk-cap-text').fill('Captured from the button');
  await shot('capture');
  await page.locator('[data-tk-form="capture"] button[type="submit"]').click(); await settle();
  if (!writes.some(([path, body]) => path === '/api/brain/inbox' && /"text":"Captured from the button"/.test(body))) problems.push('Capture wrote no inbox line');
  if (!(await page.locator('.tk-wrap:not([hidden]) [data-wk="someday"]').count())) problems.push('a captured line opened no walk');
  await page.locator('[data-wk="someday"]').click(); await settle();
}
// Each item once, with its flag (Brain D-115 A): the hot close-proposed item is not repeated
// in the inbox panel, its row says "close proposed", and the Inbox count means captures.
await pickLens('work');
if ((await page.locator('a[data-cc-ref="WORK-SYS-60101.10"], a.cc-in[href*="WORK-SYS-60101.10"]').count()) !== 1) problems.push('a hot flagged item shows more than once on Focus');
if (!(await page.locator('a[data-cc-ref="WORK-SYS-60101.10"] .cc-chip.flag').count())) problems.push('the hot row carries no flag chip');
if (await page.locator('.cc-inbox').count()) problems.push('Focus still carries the Inbox panel (Brain D-120 A)');
if (!(await page.locator('.cc-today-list').count())) problems.push('Focus has no Next actions · Today list');
if (await page.locator('text=Also hot').count()) problems.push('Focus still shows Also hot');
// Next actions (Brain D-120 A, D-123 A): All, Today, Next, Floating and Next week; moves are rows on the log,
// made from the card a tap opens (DEV-61105.04); a categorised line keeps its moves on the row.
async function moveVia(ref, act) {
  await page.locator(`a.cc-row[data-cc-ref="${ref}"], a.cc-focal[data-cc-ref="${ref}"]`).first().click(); await settle();
  const btn = page.locator(`.tk-wrap:not([hidden]) [data-cc-place="${act}"][data-ref="${ref}"]`);
  if (!(await btn.count())) {
    problems.push(`the card for ${ref} offers no ${act}`);
    await page.locator('.tk-wrap:not([hidden]) [data-tk="hide"].tk-x').click().catch(() => {}); await settle();
    return false;
  }
  await btn.click(); await settle();
  await page.locator('.tk-wrap:not([hidden]) [data-tk="hide"].tk-x').click().catch(() => {}); await settle();
  return true;
}
await page.goto(`${base}/brain/#next`); await settle();
if (!(await page.locator('.cc-subs [data-cc-sub="next"][aria-pressed="true"]').count())) problems.push('Next actions did not open on Next while Today is empty (DEV-61105.04)');
await page.locator('[data-cc-sub="all"]').click(); await settle();
await shot('next-all');
if (!(await page.locator('[data-cc-list="next"][data-cc-drag="WORK-LEAD-60101.09"]').count())) problems.push('yesterday\'s Today item is not at the top of Next');
if (!(await page.locator('a[data-cc-line^="Book the crane inspection"]').count())) problems.push('a categorised Inbox line is not in Floating');
if (await page.locator('[data-cc-list="week"] [data-cc-place]:not([data-ref^="L-"])').count()) problems.push('Floating rows still carry move buttons');
await page.locator('[data-cc-sub="week"]').click(); await settle(); await shot('next-week-list');
const places = () => writes.filter(([path]) => path === '/api/brain/place');
if (await moveVia('WORK-COMP-60101.02', 'today')) {
  if (places().length !== 1) problems.push('→ Today wrote no placement');
  await moveVia('WORK-LEAD-60101.08', 'today');
  await page.locator('[data-cc-sub="today"]').click(); await settle();
  if ((await page.locator('[data-cc-drag]').count()) !== 2) problems.push('Today does not list the two placed items');
  await moveVia('WORK-LEAD-60101.08', 'one');
  const firstDrag = await page.locator('[data-cc-drag]').first().getAttribute('data-cc-drag');
  if (firstDrag !== 'WORK-LEAD-60101.08') problems.push('↑ One thing did not reorder Today');
  await shot('next-today');
  await moveVia('WORK-COMP-60101.02', 'next-week');
  await page.locator('[data-cc-sub="later"]').click(); await settle();
  if (!(await page.locator('[data-cc-list="later"][data-cc-drag="WORK-COMP-60101.02"]').count())) problems.push('→ Next week did not land the item in Next week');
  await moveVia('WORK-COMP-60101.02', 'keep');
  await shot('next-next-week');
  await moveVia('WORK-COMP-60101.02', 'week');
  if (await page.locator('[data-cc-list="later"][data-cc-drag="WORK-COMP-60101.02"]').count()) problems.push('Promote did not move the item back to Floating');
  if (places().length < 5) problems.push(`expected a placement write per move, got ${places().length}`);
  await page.goto(`${base}/brain/#focus`); await settle(); await pickLens('work');
  if (!(await page.locator('a.cc-focal[data-cc-ref="WORK-LEAD-60101.08"]').count())) problems.push('Today\'s first item did not take the focal slot');
  if (!(await page.locator('a.cc-focal', { hasText: 'first up today' }).count())) problems.push('the focal slot does not say first up today');
  await shot('focus-first-up-today');
  // Promote from Next actions · Today into the top 3 (Brain D-120 A) from the card, and a categorised line into Today from its row.
  if (await page.locator('.cc-today-list a[data-cc-ref="WORK-SYS-60101.10"]').count()) {
    await moveVia('WORK-SYS-60101.10', 'top');
    if (!(await page.locator('[data-cc-slot="top"] [data-cc-drag="WORK-SYS-60101.10"]').count())) problems.push('↑ Top 3 did not move the item into the top 3');
  } else problems.push('the hot item is not in Next actions · Today');
  if (await page.locator('.cc-today-list [data-cc-place]:not([data-ref^="L-"])').count()) problems.push('Focus rows still carry move buttons');
  await page.goto(`${base}/brain/#next`); await settle(); await page.locator('[data-cc-sub="all"]').click(); await settle();
  const line = page.locator('[data-cc-list="week"] [data-cc-place="today"][data-ref^="L-"]');
  if (await line.count()) { await line.first().click(); await settle(); } else problems.push('a categorised line offers no → Today');
  await page.goto(`${base}/brain/#focus`); await settle(); await pickLens('work');
  if (!(await page.locator('[data-cc-slot="top"] a[data-cc-line^="Book the crane inspection"], .cc-today-list a[data-cc-line^="Book the crane inspection"]').count())) problems.push('the line placed in Today is not on Focus');
  await shot('focus-top3');
  // Back out of Today so the rest of the run sees the brief's pick.
  await page.goto(`${base}/brain/#next`); await settle(); await page.locator('[data-cc-sub="today"]').click(); await settle();
  for (let n = 0; n < 6 && (await page.locator('[data-cc-list="today"]').count()); n += 1) {
    const ref = await page.locator('[data-cc-list="today"]').first().getAttribute('data-cc-drag');
    if (ref.startsWith('L-')) { await page.locator(`[data-cc-list="today"] [data-cc-place="week"][data-ref="${ref}"]`).click(); await settle(); } else await moveVia(ref, 'week');
  }
} else problems.push('Floating offers no → Today on a work item');
// Confirm all and Close all on Focus (DEV-61105.04), and the share route opens the capture card prefilled.
await page.goto(`${base}/brain/#focus`); await settle(); await pickLens('work');
if (!(await page.locator('.cc-quiet .cc-batch[data-cc-batch="close-proposed"]').count())) problems.push('Focus offers no Close all');
await page.goto(`${base}/brain/#capture?text=Shared%20from%20another%20app`); await settle();
if ((await page.locator('.tk-wrap:not([hidden]) #tk-cap-text').inputValue().catch(() => '')) !== 'Shared from another app') problems.push('#capture?text= did not open the capture card prefilled');
if (location => true) await page.locator('.tk-wrap:not([hidden]) [data-tk="hide"].tk-x').click().catch(() => {}); await settle();
await page.goto(`${base}/brain/#priority`); await settle();
if (!(await page.locator('.cc-tabs a[href="#next"][aria-current="page"]').count())) problems.push('#priority no longer lands on Next actions');
// Someday by family (Brain DEV-61026.35): its own entry, family pages, and a way back to the Inbox.
if (!(await page.locator('a.cc-someday[href="#someday"]').count())) problems.push('no Someday entry');
await page.goto(`${base}/brain/#someday`); await settle(); await pickLens('all'); await shot('someday');
if (!(await page.locator('.cc-gh a[href="#family/WORK-PIPE"]').count())) problems.push('Someday is not grouped by family');
await page.locator('.cc-gh a[href="#family/WORK-PIPE"]').click(); await settle(); await shot('family-page');
if (!(await page.locator('text=Family').count()) || !(await page.locator('[data-cc-promote]').count())) problems.push('the family page did not open from Someday');
await page.goto(`${base}/brain/#someday`); await settle();
await page.locator('[data-cc-promote][data-cc-line="Learn the ukulele `someday: 2026-01-01`"]').click(); await settle();
if (!writes.some(([path]) => path === '/api/brain/promote')) problems.push('Promote to Inbox wrote nothing');
if (await page.locator('[data-cc-promote][data-cc-line="Learn the ukulele `someday: 2026-01-01`"]').count()) problems.push('a promoted line stayed in Someday');
await page.goto(`${base}/brain/#inbox`); await settle();
if (!(await page.locator('a[data-cc-line="Learn the ukulele"]').count())) problems.push('a promoted line did not reach the Inbox');
// The Inbox tab (Brain DEV-61026.33): add box first, lines to clarify, then what the routines found.
await page.goto(`${base}/brain/#inbox`); await settle(); await shot('inbox');
if (!(await page.locator('.cc-inbox').count())) problems.push('the Inbox tab is empty');
// A raw line a week old offers Someday and Trash on its row (DEV-61105.04); Trash asks first.
const stale = page.locator('[data-cc-line-act="trash-ask"][data-cc-line="An old idea from January"]');
if (await stale.count()) {
  await stale.click(); await settle();
  if (writes.some(([path, body]) => path === '/api/brain/trash' && /An old idea/.test(body))) problems.push('Trash on a stale row wrote before Yes');
  await page.locator('[data-cc-line-act="trash"][data-cc-line="An old idea from January"]').click(); await settle();
  if (!writes.some(([path, body]) => path === '/api/brain/trash' && /An old idea/.test(body))) problems.push('Yes, trash it wrote nothing');
  if (await page.locator('a[data-cc-line="An old idea from January"]').count()) problems.push('a trashed stale line stayed on the Inbox tab');
} else problems.push('a stale Inbox line offers no Trash on its row');
if (!(await page.locator('.cc-inbox-add').count())) problems.push('the Inbox tab has no add box');
if (await page.locator('.cc-tabs a[href="#clarify"]').count()) problems.push('the Clarify tab is still there');
await page.goto(`${base}/brain/#clarify`); await settle();
if (!(await page.locator('.cc-tabs a[href="#inbox"][aria-current="page"]').count())) problems.push('#clarify no longer lands on the Inbox tab');
// A raw line walks the GTD questions: actionable, the next action, two minutes, delegate, details.
await pickLens('all');
const line = page.locator('a[data-cc-line]').first();
if (!(await line.count())) problems.push('no raw line to clarify on the Inbox tab');
else {
  await line.click(); await settle();
  if (!(await page.locator('[data-wk="yes"]').count())) problems.push('an inbox line did not open the question walk');
  await shot('walk-actionable');
  await page.locator('[data-wk="yes"]').click(); await settle();
  // Step 1 offers the line as the action (Brain D-126 A); "It's several" asks for the outcome.
  if (!(await page.locator('#wk-next').inputValue())) problems.push('step 1 does not offer the line as the next action');
  await shot('walk-action-offered');
  await page.locator('[data-wk-form="action"] button[value="several"]').click(); await settle();
  if (!(await page.locator('#wk-outcome').count())) problems.push('"It\'s several" did not ask for the outcome');
  await page.locator('[data-wk-form="action"] button[value="action"]').click(); await settle();
  if (!(await page.locator('[data-wk="two-no"]').count())) problems.push('"It\'s one action" did not move on');
  await page.locator('[data-wk="back"]').click(); await settle();
  await page.locator('#wk-next').fill('The report');
  await page.locator('[data-wk-form="action"] button.primary').click(); await settle();
  if (!(await page.locator('.tk .write-msg.bad').count())) problems.push('an action without a verb was not flagged');
  await page.locator('#wk-next').fill('Write it up');
  await shot('walk-action');
  await page.locator('[data-wk-form="action"] button.primary').click(); await settle();
  if (!(await page.locator('[data-wk="two-no"]').count())) problems.push('the walk did not reach the two-minute question');
  await page.locator('[data-wk="two-no"]').click(); await settle();
  await page.locator('[data-wk="deleg-person"]').click(); await settle();
  await page.locator('#wk-owner').fill('sam');
  await page.locator('#wk-follow').fill('2030-02-01');
  await shot('walk-delegate');
  await page.locator('[data-wk-form="person"] button[type="submit"]').click(); await settle();
  if (!(await page.locator('[data-wk-form="details"]').count())) problems.push('the walk did not reach priority, estimate and date');
  await page.locator('#wk-minutes').selectOption('60');
  // What each priority means (D-125 A); the mode, pre-set to the guess (D-127 A).
  if (!(await page.locator('#wk-priority option', { hasText: 'Urgent, today' }).count())) problems.push('priorities do not say what they mean');
  await page.locator('#wk-via').selectOption('email');
  await shot('walk-details');
  await page.locator('[data-wk-form="details"] button[type="submit"]').click(); await settle();
  const saved = writes.find(([path]) => path === '/api/brain/categorise');
  if (!saved) problems.push('saving the walk wrote nothing');
  else if (!/"owner":"sam"/.test(saved[1]) || !/"next":"Write it up"/.test(saved[1]) || !/"via":"email"/.test(saved[1])) problems.push(`the walk saved the wrong details: ${saved[1]}`);
}
// Adding a line opens the walk at once (Brain D-110 A folded in); Someday parks it.
await page.goto(`${base}/brain/#focus`); await settle();
await pickLens('all');
const addBox = page.locator('.cc-inbox-add input[name="text"]');
if (await addBox.count()) {
  await addBox.fill('Synthetic capture from the phone');
  await page.locator('.cc-inbox-add button[type="submit"]').click(); await settle();
  if (!(await page.locator('.tk-wrap:not([hidden]) [data-wk="someday"]').count())) problems.push('adding to the inbox opened no walk');
  if (!(await page.locator('a[data-cc-line="Synthetic capture from the phone"]').count())) problems.push('the added line is not on the home');
  await shot('inbox-added');
  await page.locator('[data-wk="someday"]').click(); await settle();
  if (!writes.some(([path]) => path === '/api/brain/someday')) problems.push('Someday wrote nothing');
  if (await page.locator('a[data-cc-line="Synthetic capture from the phone"]').count()) problems.push('a Someday line stayed on the home');
  // Under two minutes: the countdown, then the time recorded and the line handled.
  await addBox.fill('Ring the plumber back');
  await page.locator('.cc-inbox-add button[type="submit"]').click(); await settle();
  await page.locator('[data-wk="yes"]').click(); await settle();
  await page.locator('#wk-next').fill('Ring the plumber back');
  await page.locator('[data-wk-form="action"] button.primary').click(); await settle();
  await page.locator('[data-wk="two-yes"]').click(); await settle();
  if (!(await page.locator('[data-wk-count]').count())) problems.push('the two-minute clock did not start');
  await shot('walk-two-minutes');
  await page.locator('[data-wk-form="done"] button[type="submit"]').click(); await settle();
  if (!writes.some(([path]) => path === '/api/brain/hours') || !writes.some(([path]) => path === '/api/brain/handled')) problems.push('finishing in two minutes did not record the time and handle the line');
  if (!(await page.locator('.tk-reward').count())) problems.push('finishing in two minutes showed no reward');
  await shot('inbox-handled');
  await page.locator('.tk button[data-tk="hide"]').first().click(); await settle();
}
// A register decision closes with Leon's outcome (Brain D-111 A).
await page.goto(`${base}/brain/#next`); await settle(); await page.locator('[data-cc-sub="week"]').click(); await settle();
const choice = page.locator('a[data-cc-ref="WORK-LEAD-60101.08"]');
if (await choice.count()) {
  await choice.click(); await settle();
  await page.locator('[data-tk="done-ask"]').click(); await settle();
  await page.locator('[data-tk-form="decide"] textarea').fill('Moved the second meeting to Friday.');
  await shot('decide');
  await page.locator('[data-tk-form="decide"] button[type="submit"]').click();
  await page.waitForTimeout(1000);
  if (!writes.some(([path]) => path === '/api/brain/decide')) problems.push('Decided wrote nothing');
  if (!(await page.locator('.tk-reward').count())) problems.push('deciding showed no reward');
  await page.locator('.tk button[data-tk="hide"]').first().click(); await settle();
} else problems.push('the register decision is not on Priority');
// A close-proposed decision: the proposed close first, Decided as the alternative (Brain D-117 B).
// It was left in Today yesterday, so it sits in Next; All shows every list.
await page.goto(`${base}/brain/#next`); await settle(); await page.locator('[data-cc-sub="all"]').click(); await settle();
await pickLens('work');
const venue = page.locator('a[data-cc-ref="WORK-LEAD-60101.09"]');
if (await venue.count()) {
  await venue.click(); await settle();
  const order = await page.evaluate(() => { const h = document.querySelector('.tk').innerHTML; return [h.indexOf('confirm-close'), h.indexOf('done-ask')]; });
  if (!(order[0] > -1 && order[0] < order[1])) problems.push('the decision does not put the proposed close first');
  if (!(await page.locator('.tk-proposed q').count())) problems.push('the proposed close hides the routine’s evidence');
  await shot('decision-close-proposed');
  await page.locator('[data-tk="hide"].tk-x').click(); await settle();
} else problems.push('the close-proposed decision is not on Priority');
// What Leon just did survives a reload until Brain renders a new view (Brain DEV-61030.12).
await page.goto(`${base}/brain/#focus`); await settle();
if (await page.locator('a[data-cc-line="Synthetic capture from the phone"]').count()) problems.push('a handled line came back before the reload');
await page.reload({ waitUntil: 'networkidle' }); await settle();
await pickLens('work');
if (!(await page.locator('.cc').count())) problems.push('the home did not render after a reload');
if (await page.locator('a[data-cc-line="Synthetic capture from the phone"]').count()) problems.push('a handled line came back after a reload');
// Reject asks first, from the task card and on the register; nothing is written until Yes.
const rejects = () => writes.filter(([path]) => path === '/api/brain/reject').length;
await page.goto(`${base}/brain/#next`); await settle(); await pickLens('work');
await page.locator('[data-cc-sub="week"]').click(); await settle(); // a lens change re-applies the opening rule (DEV-61105.04)
const fresh = page.locator('a[data-cc-ref="P-WORK-COMP-60101.07"]');
if (await fresh.count()) {
  await fresh.click(); await settle();
  await page.locator('[data-tk="reject-ask"]').click(); await settle();
  if (!(await page.locator('.tk-panel [data-tk="reject"]').count())) problems.push('Reject on the task card did not ask first');
  if (rejects()) problems.push('Reject on the task card wrote before Yes');
  await shot('task-reject');
  await page.locator('.tk-panel [data-tk="cancel"]').click(); await settle();
  if (rejects()) problems.push('Cancel on the task card still rejected');
  await page.locator('[data-tk="hide"].tk-x').click(); await settle();
} else problems.push('no Priority row for the unconfirmed item');
await page.goto(`${base}/brain/#/register/open-items.md`);
await page.waitForSelector('.card-act[data-flag="unconfirmed"]', { timeout: 10_000 }).catch(() => problems.push('the register shows no Confirm and Reject'));
await page.locator('.card-act[data-flag="unconfirmed"] [data-act="reject-ask"]').click(); await settle();
if (rejects()) problems.push('Reject on the register wrote before Yes');
await page.locator('.card-act[data-flag="unconfirmed"]').scrollIntoViewIfNeeded(); await shot('register-reject');
await page.locator('.card-act[data-flag="unconfirmed"] [data-act="reject"]').click(); await settle();
if (rejects() !== 1) problems.push('Yes on the register did not reject');

await page.goto(`${base}/brain/#allocation`); await settle(); await page.waitForTimeout(600); await shot('allocation');
if (!(await page.locator('.cc-meter').count())) problems.push('the Allocation tab shows no actuals');
await page.goto(`${base}/brain/#inbox`); await settle();
await pickLens('all');
if (!(await page.locator('.cc-inbox .cc-row').count())) problems.push('no inbox rows on the Inbox tab');
await page.goto(`${base}/brain/#focus`); await settle();
await pickLens('work');
const focal = page.locator('a.cc-focal');
if (await focal.count()) {
  await focal.click(); await settle();
  if (await page.locator('.tk-wrap:not([hidden]) [data-tk="start"]').count()) await shot('task-card');
  else problems.push('tapping the focal item did not open its card, clock not started');
  // The mode on the card (Brain D-127 A): changing it writes `via:`.
  if (await page.locator('[data-tk-mode]').count()) {
    await page.locator('[data-tk-mode]').selectOption('call'); await settle();
    if (!writes.some(([path, body]) => path === '/api/brain/via' && /"via":"call"/.test(body))) problems.push('changing the mode on a card wrote nothing');
  } else problems.push('the task card shows no mode');
  // A clock stopped inside its first minute writes nothing (Brain D-114 A).
  const clocks = () => writes.filter(([path]) => path === '/api/brain/clock').length;
  await page.locator('[data-tk="start"]').click(); await settle();
  if (!(await page.locator('.tk-wrap:not([hidden]) .tk-time').count())) problems.push('Start did not start the clock');
  await page.locator('[data-tk="stop"]').click(); await settle();
  if (clocks()) problems.push('a clock stopped under a minute still wrote a row');
  if (!(await page.locator('.tk-wrap:not([hidden]) .write-msg', { hasText: 'Under a minute' }).count())) problems.push('an under-a-minute stop did not say nothing was recorded');
  await shot('task-under-a-minute');
  await page.locator('[data-tk="start"]').click(); await settle();
  await page.clock.fastForward(61_000); await settle();
  if (clocks() !== 1) problems.push('the start row was not written once the first minute passed');
  await shot('task-clock');
  // The one thing can be set from the card (Brain D-113 A): Also hot's item takes the slot.
  await page.locator('[data-tk="hide"].tk-x').click(); await settle();
  const alsoHot = page.locator('a.cc-row[data-cc-ref="WORK-SYS-60101.10"]');
  if (await alsoHot.count()) {
    await alsoHot.click(); await settle();
    if (!(await page.locator('[data-tk="focal-set"]').count())) problems.push('the task card offers no Make this the one thing');
    await page.locator('[data-tk="focal-set"]').click(); await settle();
    if (!writes.some(([path]) => path === '/api/brain/focal')) problems.push('Make this the one thing wrote no focal row');
    if (!(await page.locator('[data-tk="focal-clear"]').count())) problems.push('the new pick offers no way back to the brief’s pick');
    await shot('task-one-thing');
    await page.locator('[data-tk="hide"].tk-x').click(); await settle();
    if (!(await page.locator('a.cc-focal[data-cc-ref="WORK-SYS-60101.10"]').count())) problems.push('the pick did not take the focal slot');
    if (!(await page.locator('a.cc-focal', { hasText: 'your pick for today' }).count())) problems.push('the focal slot does not say it is Leon’s pick');
    await shot('focus-one-thing');
  } else problems.push('no Also hot row to make the one thing');
  await page.locator('[data-cb="open"]').click(); await settle();
  await page.locator('[data-tk="progress-ask"]').click(); await settle(); await shot('task-progress');
  await page.locator('[data-tk="cancel"]').click();
  // Hand to Claude (Brain D-119 A): one write; the lane shows it ready at once.
  await page.locator('[data-tk="hide"].tk-x').click(); await settle();
  await page.locator('a.cc-row[data-cc-ref="WORK-COMP-60101.02"]').first().click().catch(() => {}); await settle();
  if (!(await page.locator('.tk-wrap:not([hidden]) [data-tk="hand"]').count())) {
    await page.goto(`${base}/brain/#next`); await settle(); await page.locator('[data-cc-sub="week"]').click(); await settle();
    await page.locator('a.cc-row[data-cc-ref="WORK-COMP-60101.02"]').first().click(); await settle();
  }
  if (!(await page.locator('.tk-wrap:not([hidden]) [data-tk="hand"]').count())) problems.push('the task card offers no Hand to Claude');
  else {
    await page.locator('[data-tk="hand"]').click(); await settle();
    if (!writes.some(([path]) => path === '/api/brain/hand')) problems.push('Hand to Claude wrote nothing');
    // The card closes and a pop-up offers the new session (Brain D-132 C).
    if (!(await page.locator('.toast a[href="https://claude.ai/code/session_01PREVIEW"]', { hasText: 'Open' }).count())) problems.push('no pop-up with the new session after Hand to Claude');
    if (await page.locator('.tk-wrap:not([hidden])').count()) problems.push('the card stays open after Hand to Claude');
    await shot('task-handed');
    await page.goto(`${base}/brain/#focus`); await settle(); await pickLens('work');
    if (!(await page.locator('a.cc-row[data-cc-ref="WORK-COMP-60101.02"] .cc-chip.clock').count())) problems.push('the Claude lane does not show the handed item as ready');
    if (!(await page.locator('a.cc-row[data-cc-ref="WORK-SYS-60101.11"] .cc-chip.ok', { hasText: 'back for review' }).count())) problems.push('the lane does not show back for review');
    await page.locator('a.cc-row[data-cc-ref="WORK-SYS-60101.11"]').click(); await settle();
    if (!(await page.locator('.tk-prepared a[href="#/projects/alpha/QUEUE.md"]').count())) problems.push('the Prepared pointer does not open from the card');
    await shot('task-back-for-review');
    await page.locator('[data-tk="hide"].tk-x').click(); await settle();
    // A hand-over with its own session (Brain D-132 C): the card opens the session and the note.
    if (!(await page.locator('a.cc-row[data-cc-ref="WORK-SYS-60101.12"] .cc-chip', { hasText: 'Claude session waiting' }).count())) problems.push('the lane does not show a hand-over session as waiting');
    await page.locator('a.cc-row[data-cc-ref="WORK-SYS-60101.12"]').click(); await settle();
    if (!(await page.locator('.tk-handover a[href="https://claude.ai/code/session_01SYNTHETIC"]', { hasText: 'Open Claude session' }).count())) problems.push('the card does not open the hand-over session');
    if (!(await page.locator('.tk-handover a[href="#/projects/alpha/prepared/WORK-SYS-60101.12.md"]').count())) problems.push('the card does not open the run-up');
    await shot('task-handover-session');
    await page.locator('[data-tk="hide"].tk-x').click(); await settle();
  }
  // The interruption (Brain DEV-61030.15): Switch remembers the clock's item; done offers the way back.
  await page.locator('[data-cb="open"]').click(); await settle();
  await page.locator('[data-tk="hide"].tk-x').click(); await settle();
  await page.goto(`${base}/brain/#next`); await settle(); await pickLens('all'); await page.locator('[data-cc-sub="week"]').click(); await settle();
  await page.locator('a.cc-row[data-cc-ref="PROJ-TT-60101.03"]').click(); await settle();
  if (!(await page.locator('.tk-wrap:not([hidden]) [data-tk="switch"]').count())) problems.push('no Switch on a card while another clock runs');
  else {
    await page.locator('[data-tk="switch"]').click(); await settle();
    await page.locator('[data-tk="done-ask"]').click(); await settle();
    await page.locator('.tk-panel [data-tk="done"]').click(); await page.waitForTimeout(1000);
    // The way back is one button: Back to, or Next when the interrupted item is also next up.
    const wayBack = page.locator('.tk-reward [data-tk="back-to"][data-ref="WORK-SYS-60101.01"], .tk-reward [data-tk="next"][data-ref="WORK-SYS-60101.01"]');
    if (!(await wayBack.count())) problems.push('the reward after an interruption offers no way back');
    await shot('reward-back-to');
    const clocksBefore = writes.filter(([path]) => path === '/api/brain/clock').length;
    await wayBack.first().click(); await settle();
    if (!(await page.locator('.tk-wrap:not([hidden]) .tk-time').count())) problems.push('Back to did not start the clock');
    await page.clock.fastForward(61_000); await settle();
    if (writes.filter(([path]) => path === '/api/brain/clock').length <= clocksBefore) problems.push('Back to wrote no clock start');
    await page.locator('[data-tk="hide"].tk-x').click(); await settle();
  }
  await page.goto(`${base}/brain/#focus`); await settle(); await pickLens('work');
  await page.locator('[data-cb="open"]').click(); await settle();
  // Categorise from the task's card, then Back returns to the card rather than closing it.
  if (await page.locator('[data-tk="categorise"]').count()) {
    await page.locator('[data-tk="categorise"]').click(); await settle(); await shot('categorise-from-task');
    await page.locator('[data-tk="back"].tk-back').click(); await settle();
    if (!(await page.locator('.tk-wrap:not([hidden]) [data-tk="start"], .tk-wrap:not([hidden]) .tk-time').count())) problems.push('Back from Categorise did not return to the task card');
  }
  await page.locator('[data-tk="hide"].tk-x').click(); await settle();
  if (await page.locator('.clock-bar:not([hidden])').count()) await shot('clock-bar');
  else problems.push('closing the card did not leave the clock bar');
  await page.locator('[data-cb="open"]').click(); await settle();
  await page.locator('[data-tk="file"]').click(); await page.waitForSelector('.doc h3', { timeout: 10_000 }).catch(() => {}); await settle();
  const target = await page.evaluate(() => document.querySelector('.doc h3.target')?.textContent || null);
  if (!target) problems.push('Open in file did not land on the item');
  await shot('open-in-file');
  await page.locator('[data-cb="open"]').click(); await settle();
  await page.locator('[data-tk="done-ask"]').click(); await settle();
  await page.locator('#tk-text').fill('Sent it.');
  await page.locator('[data-tk-form="close"] button[type="submit"]').click();
  await page.waitForSelector('.tk-reward', { timeout: 10_000 }).catch(() => problems.push('closing a task showed no reward'));
  await page.waitForTimeout(1000); await shot('reward');
  if (await page.locator('.clock-bar:not([hidden])').count()) problems.push('finishing the task left its clock running');
  if (!writes.some(([path]) => path === '/api/brain/clock') || !writes.some(([path]) => path === '/api/brain/close')) problems.push('expected clock and close writes');
  await page.locator('.tk button[data-tk="hide"]').first().click(); await settle();
}
// Allocation: an area with no rows reads "not recorded", never 0 (Brain D-114 A).
await page.goto(`${base}/brain/#allocation`); await settle(); await page.waitForTimeout(600);
if (!(await page.locator('.cc-lane', { hasText: 'not recorded' }).count())) problems.push('an area with no rows does not read not recorded');
if (await page.locator('.cc-lane', { hasText: /\b0 min of/ }).count()) problems.push('Allocation shows a false zero');
// The pick made above is read back from the daily log after a reload (Brain D-113 A).
await page.goto(`${base}/brain/#focus`); await page.reload({ waitUntil: 'networkidle' }); await settle(); await page.waitForTimeout(600);
await pickLens('work');
if (!(await page.locator('a.cc-focal[data-cc-ref="WORK-SYS-60101.10"]').count())) problems.push('the pick did not survive a reload');
// What the routines found is settled from the row (Brain D-112 A): Reject asks first, Confirm is
// one tap and the row leaves the group; Close all is one commit.
await page.goto(`${base}/brain/#inbox`); await settle();
await pickLens('work');
const freshRow = page.locator('.cc-acts[data-cc-acts="P-WORK-COMP-60101.07"]');
if (await freshRow.count()) {
  if (!(await page.locator('.cc-batch[data-cc-batch="close-proposed"]').count())) problems.push('no Close all button for the proposed closes');
  await freshRow.locator('[data-cc-act="reject-ask"]').click(); await settle();
  if (!(await page.locator('.cc-acts[data-cc-acts="P-WORK-COMP-60101.07"] [data-cc-act="reject"]').count())) problems.push('Reject on the row did not ask first');
  await shot('inbox-row-reject');
  await page.locator('.cc-acts[data-cc-acts="P-WORK-COMP-60101.07"] [data-cc-act="cancel"]').click(); await settle();
  const confirms = () => writes.filter(([path]) => path === '/api/brain/confirm').length;
  const before = confirms();
  await page.locator('.cc-acts[data-cc-acts="P-WORK-COMP-60101.07"] [data-cc-act="confirm"]').click(); await settle();
  if (confirms() !== before + 1) problems.push('Confirm on the row did not write');
  if (await page.locator('.cc-acts[data-cc-acts="P-WORK-COMP-60101.07"]').count()) problems.push('a confirmed row stayed in the group');
  await page.locator('.cc-batch[data-cc-batch="close-proposed"]').click(); await settle();
  if (!writes.some(([path]) => path === '/api/brain/confirm-all')) problems.push('Close all wrote nothing');
  if (await page.locator('.cc-acts[data-cc-acts="WORK-LEAD-60101.09"]').count()) problems.push('Close all left a closed row behind');
  await shot('inbox-after-close-all');
} else problems.push('the new item has no row acts on the Inbox tab');

// On an item with Claude, another mode asks first (Brain D-128 A).
await page.goto(`${base}/brain/#next`); await settle(); await pickLens('work'); await page.locator('[data-cc-sub="all"]').click(); await settle();
const laneItem = page.locator('a[data-cc-ref="WORK-SYS-60101.11"]').first();
if (await laneItem.count()) {
  await laneItem.click(); await settle();
  await page.locator('[data-tk-mode]').selectOption('call'); await settle();
  if (!(await page.locator('[data-tk="via-unhand"]').count())) problems.push('another mode on a Claude item did not ask to take it back');
  await shot('task-mode-ask');
  await page.locator('[data-tk="via-unhand"]').click(); await settle();
  if (!writes.some(([path, body]) => path === '/api/brain/via' && /"unhand":true/.test(body))) problems.push('taking it back from Claude wrote no unhand');
  await page.locator('.tk button[data-tk="hide"]').first().click().catch(() => {}); await settle();
} else problems.push('no Claude item to try the mode ask on');
// The Finance tab is in the tab row and opens its own page.
await page.goto(`${base}/brain/#focus`); await settle();
if (!(await page.locator('.cc-tabs a[href="/brain/finance/"]').count())) problems.push('no Finance tab in the tab row');
await financeShots();
await browser.close();
server?.close();
console.log(shots.map((s) => `  ${s}`).join('\n'));
console.log(problems.length ? `Problems:\n${problems.map((p) => `  - ${p}`).join('\n')}` : 'No problems found.');
process.exitCode = problems.length ? 1 : 0;
