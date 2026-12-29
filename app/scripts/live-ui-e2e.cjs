#!/usr/bin/env node
/**
 * Live UI smoke suite (headless Chrome). Logs in through the real auth API,
 * walks every top-level view, and asserts: panel renders, no uncaught JS
 * errors, no failing same-origin requests, and HTML in task titles is escaped.
 *
 *   BASE_URL=http://localhost:8799 node scripts/live-ui-e2e.cjs
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE_URL || 'http://localhost:8799';
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOTS = process.env.SHOT_DIR || path.join(__dirname, '..', '.wrangler', 'ui-shots');
fs.mkdirSync(SHOTS, { recursive: true });

const VIEWS = ['kanban', 'list', 'gantt', 'calendar', 'board', 'topology', 'docs', 'vision', 'scorecard', 'rocks', 'meetings', 'feedback', 'org', 'howto', 'mcp', 'blobs', 'team'];

let passed = 0;
let failed = 0;
const failures = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(method, p, body, token) {
  const res = await fetch(BASE + p, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const t = await res.text();
  let j; try { j = JSON.parse(t); } catch {}
  return { status: res.status, json: j, text: t };
}

async function step(name, fn) {
  try { await fn(); passed++; console.log(`  ✅ ${name}`); }
  catch (e) { failed++; failures.push(`${name}: ${e.message}`); console.log(`  ❌ ${name}\n       ${e.message}`); }
}

(async () => {
  const stamp = Date.now().toString(36);
  const email = `ui_${stamp}@example.com`;
  const password = 'Str0ng!Passw0rd#1';

  // The first-ever registered users may need to be admin to see everything; use the dev admin via header-free API login of a fresh user
  const reg = await api('POST', '/api/auth/register', { name: 'UI Tester', email, password });
  if (![200, 201].includes(reg.status)) throw new Error('register failed: ' + reg.text);
  const login = await api('POST', '/api/auth/login', { email, password });
  const token = login.json && (login.json.token || login.json.sessionToken);
  if (!token) throw new Error('login returned no token: ' + login.text.slice(0, 200));

  const wsList = await api('GET', '/api/workspaces', undefined, token);
  const wsId = (wsList.json.workspaces[0] || {}).id || 'ws_main';
  console.log(`Logged in as ${email}; workspace ${wsId}`);

  const XSS_TITLE = `<img src=x onerror="window.__xss=1"> xss-${stamp}`;
  const created = await api('POST', `/api/workspaces/${wsId}/tasks`, { title: XSS_TITLE, description: '<script>window.__xss=2</script>', status: 'todo' }, token);
  const xssTaskId = created.json && created.json.task && created.json.task.id;

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900'],
    defaultViewport: { width: 1440, height: 900 },
  });
  const page = await browser.newPage();

  const pageErrors = [];
  const consoleErrors = [];
  const badRequests = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('response', (r) => {
    const u = r.url();
    if (u.startsWith(BASE) && r.status() >= 400 && !u.includes('/api/auth/me')) badRequests.push(`${r.status()} ${u.replace(BASE, '')}`);
  });
  page.on('dialog', (d) => d.dismiss().catch(() => {}));

  await page.evaluateOnNewDocument((t) => {
    localStorage.setItem('pmtool_session', t);
    document.cookie = `pmtool_session=${t}; path=/; max-age=3600; SameSite=Lax`;
    localStorage.setItem('pmtool_sidebar_mode', 'expanded');
  }, token);

  console.log('\n[Load]');
  await step('app shell loads and authenticates', async () => {
    await page.goto(BASE + '/', { waitUntil: 'networkidle2', timeout: 30000 });
    await sleep(1500);
    const title = await page.title();
    if (!/VOLLKO Execution OS/i.test(title)) throw new Error('unexpected title: ' + title);
    const gate = await page.evaluate(() => {
      const g = document.getElementById('zero-trust-gate-overlay');
      return g ? getComputedStyle(g).display : 'none';
    });
    if (gate !== 'none') throw new Error('auth gate still visible: ' + gate);
    await page.screenshot({ path: path.join(SHOTS, '00-shell.png') });
  });
  await step('window.switchView is defined', async () => {
    const ok = await page.evaluate(() => typeof window.switchView === 'function');
    if (!ok) throw new Error('switchView missing');
  });

  console.log('\n[Views]');
  for (const v of VIEWS) {
    await step(`view "${v}" renders`, async () => {
      const before = pageErrors.length;
      await page.evaluate((view) => window.switchView(view), v);
      await sleep(900);
      const info = await page.evaluate((view) => {
        const el = document.getElementById(`panel-${view}`);
        if (!el) return { exists: false };
        const r = el.getBoundingClientRect();
        return { exists: true, display: getComputedStyle(el).display, w: r.width, h: r.height, text: el.innerText.length, html: el.innerHTML.length };
      }, v);
      await page.screenshot({ path: path.join(SHOTS, `view-${v}.png`) });
      if (!info.exists) throw new Error('panel element missing');
      if (info.display === 'none') throw new Error('panel hidden');
      if (info.w < 200 || info.h < 100) throw new Error(`panel collapsed ${info.w}x${info.h}`);
      if (info.html < 50) throw new Error('panel empty');
      if (pageErrors.length > before) throw new Error('uncaught JS error: ' + pageErrors.slice(before).join(' | '));
    });
  }

  console.log('\n[Security: output escaping]');
  await step('HTML in task title/description does not execute in any task view', async () => {
    for (const v of ['kanban', 'list', 'gantt', 'calendar']) {
      await page.evaluate((view) => window.switchView(view), v);
      await sleep(900);
    }
    if (xssTaskId) {
      await page.evaluate(() => window.switchView('kanban'));
      await sleep(900);
      const card = await page.$(`.task-card[data-task-id="${xssTaskId}"]`);
      if (!card) throw new Error('XSS probe task card not rendered on the board');
      await card.click();
      await sleep(800);
      const drawerOpen = await page.evaluate(() => document.getElementById('task-drawer-overlay')?.classList.contains('open') || getComputedStyle(document.getElementById('task-drawer-overlay')).display !== 'none');
      if (!drawerOpen) throw new Error('task drawer did not open after clicking the card');
      await page.screenshot({ path: path.join(SHOTS, 'task-drawer.png') });
      await page.evaluate(() => window.closeTaskDrawer && window.closeTaskDrawer());
      await sleep(300);
    }
    const xss = await page.evaluate(() => window.__xss);
    if (xss) throw new Error('XSS executed, window.__xss=' + xss);
    const rawImg = await page.evaluate(() => !!document.querySelector('img[src="x"]'));
    if (rawImg) throw new Error('unescaped <img src=x> injected into DOM');
  });

  console.log('\n[Navigation & shortcuts]');
  await step('sidebar nav buttons switch panels', async () => {
    for (const v of ['kanban', 'list', 'rocks', 'meetings', 'org']) {
      const clicked = await page.evaluate((view) => { const b = document.getElementById(`nav-${view}`); if (!b) return false; b.click(); return true; }, v);
      if (!clicked) throw new Error(`nav-${v} missing`);
      await sleep(500);
      const active = await page.evaluate((view) => document.getElementById(`panel-${view}`)?.classList.contains('active'), v);
      if (!active) throw new Error(`panel-${v} not active after click`);
    }
  });
  await step('command palette opens via toggleCommandPalette()', async () => {
    const ok = await page.evaluate(() => typeof window.toggleCommandPalette === 'function');
    if (!ok) throw new Error('toggleCommandPalette not exposed');
    await page.evaluate(() => window.toggleCommandPalette());
    await sleep(400);
    await page.evaluate(() => window.toggleCommandPalette());
  });

  console.log('\n[Mobile]');
  await step('mobile viewport renders without horizontal overflow', async () => {
    await page.setViewport({ width: 390, height: 844, isMobile: true });
    await page.evaluate(() => window.switchView('kanban'));
    await sleep(800);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.screenshot({ path: path.join(SHOTS, 'mobile-kanban.png') });
    if (overflow > 4) throw new Error(`horizontal overflow ${overflow}px`);
    await page.setViewport({ width: 1440, height: 900 });
  });

  console.log('\n[Aggregate runtime health]');
  await step('no uncaught JS errors during the whole session', async () => {
    if (pageErrors.length) throw new Error(pageErrors.slice(0, 5).join(' | '));
  });
  await step('no failing same-origin requests (excluding /api/auth/me)', async () => {
    const uniq = [...new Set(badRequests)];
    if (uniq.length) throw new Error(uniq.slice(0, 10).join(', '));
  });
  await step('no console errors', async () => {
    const uniq = [...new Set(consoleErrors)];
    if (uniq.length) throw new Error(uniq.slice(0, 6).join(' | '));
  });

  if (xssTaskId) await api('DELETE', `/api/workspaces/${wsId}/tasks/${xssTaskId}`, undefined, token);
  await browser.close();

  console.log(`\n==== ${passed} passed, ${failed} failed ====  (screenshots: ${SHOTS})`);
  if (failed) { console.log('\nFailures:\n - ' + failures.join('\n - ')); process.exit(1); }
})().catch((e) => { console.error('FATAL', e); process.exit(2); });
