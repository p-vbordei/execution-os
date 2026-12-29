#!/usr/bin/env node
// BASE_URL=http://localhost:8799 node scripts/refinement-e2e.cjs
const puppeteer = require('puppeteer-core');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8799';
const SHOTS = process.env.SHOT_DIR || path.join(__dirname, '../.wrangler/refinement-shots');
const VIEWS = ['kanban', 'list', 'gantt', 'calendar', 'board', 'topology', 'docs', 'vision', 'scorecard', 'rocks', 'meetings', 'feedback', 'org', 'howto', 'mcp', 'blobs', 'team'];
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let passed = 0;
const failures = [];
async function check(name, run) {
  try { await run(); passed++; console.log('PASS ' + name); }
  catch (error) { failures.push(name + ': ' + error.message); console.error('FAIL ' + name + ': ' + error.message); }
}
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  let token = process.env.PMTOOL_TEST_TOKEN;
  if (process.env.PMTOOL_TEST_SESSION_FILE) token = JSON.parse(fs.readFileSync(process.env.PMTOOL_TEST_SESSION_FILE)).token;
  if (!token) {
    const response = await fetch(BASE + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Interface Test', email: `interface_${Date.now()}@example.com`, password: 'Interface!2026' }) });
    const data = await response.json();
    assert.ok(data.token, 'Use a local server with ALLOW_SIGNUP=true, or supply PMTOOL_TEST_TOKEN.');
    token = data.token;
  }
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.evaluateOnNewDocument(token => { localStorage.setItem('pmtool_session', token); document.cookie = `pmtool_session=${token};path=/`; }, token);
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(BASE, { waitUntil: 'networkidle2' });
    await check('authenticated shell', async () => assert.equal(await page.$eval('#zero-trust-gate-overlay', el => getComputedStyle(el).display), 'none'));
    for (const width of [390, 820, 1440]) {
      await page.setViewport({ width, height: width === 390 ? 844 : 900 });
      for (const view of VIEWS) await check(`${view} at ${width}px`, async () => {
        await page.evaluate(view => window.switchView(view), view);
        await pause(200);
        const result = await page.evaluate(view => {
          const panel = document.getElementById('panel-' + view), rect = panel.getBoundingClientRect(), header = document.querySelector('.app-header');
          return { visible: rect.width > 200 && rect.height > 100, content: panel.innerHTML.length, overflow: document.documentElement.scrollWidth - innerWidth, headerOverflow: header.scrollWidth - header.clientWidth };
        }, view);
        assert.ok(result.visible && result.content > 50, JSON.stringify(result));
        assert.ok(result.overflow <= 1 && result.headerOverflow <= 1, JSON.stringify(result));
        await page.screenshot({ path: path.join(SHOTS, `${width}-${view}.png`) });
      });
    }
    await check('view tabs support arrow, Home and End keys', async () => {
      await page.evaluate(() => window.switchView('docs'));
      assert.equal(await page.$$eval('.header-mode-nav .mode-tab[tabindex="0"]', els => els.length), 1);
      await page.evaluate(() => window.switchView('kanban'));
      await page.focus('#tab-kanban'); await page.keyboard.press('ArrowRight');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'tab-list');
      assert.equal(await page.$eval('#tab-list', el => el.getAttribute('aria-selected')), 'true');
      await page.keyboard.press('Home'); assert.equal(await page.evaluate(() => document.activeElement.id), 'tab-board');
      await page.keyboard.press('End'); assert.equal(await page.evaluate(() => document.activeElement.id), 'tab-howto');
    });
    await check('theme menu supports keyboard selection and Escape', async () => {
      await page.click('#btn-theme-switcher'); await page.keyboard.press('ArrowDown');
      assert.equal(await page.evaluate(() => document.activeElement.classList.contains('theme-menu-item')), true);
      await page.keyboard.press('End'); assert.equal(await page.evaluate(() => document.activeElement.dataset.themeTarget), 'obsidian');
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => window.getCurrentTheme()), 'obsidian');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'btn-theme-switcher');
      await page.click('#btn-theme-switcher');
      await page.focus('#global-task-search');
      await page.keyboard.press('Home');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'global-task-search');
      await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => document.activeElement.id), 'btn-theme-switcher');
    });
    await check('primary buttons follow all seven themes', async () => {
      for (const theme of ['tokyo-night', 'catppuccin', 'nord', 'gruvbox', 'solitude', 'lumon', 'obsidian']) {
        await page.evaluate(theme => window.applyTheme(theme, false), theme);
        for (const [view, selector] of [['org', '.org-btn-primary'], ['meetings', '.btn-meeting-primary'], ['rocks', '.rocks-btn-orange'], ['scorecard', '.btn-scorecard-add']]) {
          await page.evaluate(view => window.switchView(view), view); await pause(200);
          assert.ok(await page.$eval(selector, el => {
            const reference = document.createElement('span'); reference.style.background = 'var(--brand-amber)'; document.body.append(reference);
            const matches = getComputedStyle(el).backgroundColor === getComputedStyle(reference).backgroundColor; reference.remove(); return matches;
          }), `${view}: ${theme}`);
        }
        await page.screenshot({ path: path.join(SHOTS, `theme-${theme}.png`) });
      }
    });
    await page.evaluate(() => window.applyTheme('tokyo-night', false));
    await page.setViewport({ width: 390, height: 844 });
    await check('empty state actions are visible on mobile', async () => {
      for (const view of ['scorecard', 'feedback']) {
        await page.evaluate(view => window.switchView(view), view); await pause(250);
        const rect = await page.$eval(`#panel-${view} .feedback-empty-cta`, el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right }; });
        assert.ok(rect.left >= 0 && rect.right <= 390, `${view}: ${JSON.stringify(rect)}`);
      }
    });
    await check('mobile org chart and zoom controls are visible', async () => {
      await page.evaluate(() => window.switchView('org')); await pause(400);
      const result = await page.evaluate(() => {
        const viewport = document.getElementById('org-viewport').getBoundingClientRect(), nav = document.querySelector('.mobile-bottom-nav').getBoundingClientRect(), fit = document.getElementById('org-zoom-fit').getBoundingClientRect();
        const visibleSeats = [...document.querySelectorAll('.org-seat-card')].filter(el => { const r = el.getBoundingClientRect(); return r.left < viewport.right && r.right > viewport.left && r.top < viewport.bottom && r.bottom > viewport.top; }).length;
        return { visibleSeats, controlsAboveNav: fit.bottom <= nav.top };
      });
      assert.ok(result.visibleSeats > 0 && result.controlsAboveNav, JSON.stringify(result));
    });
    await check('mobile menus stay inside the screen', async () => {
      for (const [trigger, menu] of [['#btn-theme-switcher', '#theme-menu-popover'], ['#header-user-profile-btn', '#user-profile-popover']]) {
        await page.click(trigger);
        const rect = await page.$eval(menu, el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom }; });
        assert.ok(rect.left >= 0 && rect.right <= 390 && rect.bottom <= 844, JSON.stringify(rect)); await page.click(trigger);
      }
    });
    await check('file upload receives keyboard focus', async () => {
      await page.evaluate(() => window.switchView('blobs')); await page.focus('#r2-file-input');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'r2-file-input');
    });
    await check('mobile whiteboard controls leave the canvas visible', async () => {
      await page.evaluate(() => window.switchView('board'));
      const height = await page.$eval('.canvas-zoom-box', el => el.getBoundingClientRect().height);
      assert.ok(height < 64, `Zoom controls cover ${height}px`);
      assert.ok(await page.$$eval('.edgeless-dock-bar .dock-tool-btn', els => els.every(el => el.getBoundingClientRect().width >= 28)), 'Whiteboard tools are too narrow');
    });
    await check('mobile calendar actions fit without horizontal scrolling', async () => {
      await page.evaluate(() => window.switchView('calendar'));
      const outside = await page.$$eval('.cal-toolbar-actions-group button', els => els.filter(el => { const r = el.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).map(el => el.id));
      assert.deepEqual(outside, []);
    });
    for (const [view, open, selector, close] of [
      ['kanban', 'openCreateTaskModal', '#create-task-modal-overlay', 'closeCreateTaskModal'],
      ['docs', 'openCreateDocModal', '#create-doc-modal-overlay', 'closeCreateDocModal'],
      ['scorecard', 'openAddMeasurableModal', '#scorecard-modal-backdrop', ''],
      ['meetings', 'openScheduleMeetingModal', '#schedule-meeting-modal', 'closeScheduleMeetingModal'],
      ['org', 'openAddSeatModal', '#org-drawer-overlay', ''],
      ['feedback', 'openAddMemberModal', '#fb-add-member-modal', '']
    ]) await check(`${view} form fits on mobile and has field labels`, async () => {
      await page.evaluate(view => window.switchView(view), view); await pause(250);
      await page.evaluate(open => window[open](), open); await pause(150);
      try {
        const issues = await page.$eval(selector, dialog => [...dialog.querySelectorAll('input, textarea, select')].filter(el => el.getBoundingClientRect().height > 0).flatMap(el => {
          const rect = el.getBoundingClientRect(), issues = [];
          if (rect.left < 0 || rect.right > innerWidth) issues.push((el.id || el.className) + ' overflows');
          if (!el.labels?.length && !el.getAttribute('aria-label')) issues.push((el.id || el.className) + ' has no label');
          return issues;
        }));
        assert.deepEqual(issues, []);
        await page.screenshot({ path: path.join(SHOTS, `form-${view}.png`) });
      } finally {
        if (close) await page.evaluate(close => window[close](), close);
        else await page.$eval(selector, el => el.remove());
      }
    });
    await check('touch moves the org chart', async () => {
      await page.setViewport({ width: 390, height: 844, hasTouch: true });
      await page.evaluate(() => window.switchView('org')); await pause(400);
      const point = await page.$eval('#org-viewport', el => { const r = el.getBoundingClientRect(); return { x: r.left + 12, y: r.top + 20 }; });
      const before = await page.$eval('#org-container', el => el.style.transform);
      await page.touchscreen.touchStart(point.x, point.y);
      await page.touchscreen.touchMove(point.x + 40, point.y + 30);
      await page.touchscreen.touchEnd();
      assert.notEqual(await page.$eval('#org-container', el => el.style.transform), before);
    });
    await check('reduced motion stops repeated animations', async () => {
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      assert.ok(await page.$eval('.demo-play-pulse-circle', el => parseFloat(getComputedStyle(el).animationDuration) < 0.001));
    });
    await check('sign-in prevents duplicate submissions and recovers from an error', async () => {
      const context = await browser.createBrowserContext();
      try {
        const signin = await context.newPage();
        await signin.setViewport({ width: 390, height: 844 });
        await signin.goto(BASE, { waitUntil: 'networkidle2' });
        let requests = 0;
        await signin.setRequestInterception(true);
        signin.on('request', async request => {
          if (request.url() === BASE + '/api/auth/login') {
            requests++;
            await pause(300);
            await request.respond({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Incorrect email or password.' }) });
          } else await request.continue();
        });
        await signin.type('#gate-login-email', 'interface@example.com');
        await signin.type('#gate-login-password', 'IncorrectPassword');
        await signin.click('#gate-view-login button[type="submit"]');
        assert.equal(await signin.$eval('#gate-view-login button[type="submit"]', el => el.disabled), true);
        await signin.evaluate(() => window.submitGateLogin());
        await signin.waitForFunction(() => !document.querySelector('#gate-view-login button[type="submit"]').disabled);
        assert.equal(requests, 1);
        assert.match(await signin.$eval('#gate-auth-error', el => el.textContent), /Incorrect email or password/);
        await signin.screenshot({ path: path.join(SHOTS, 'sign-in-error.png') });
      } finally { await context.close(); }
    });
    await check('no uncaught browser errors', async () => assert.deepEqual(errors, []));
  } finally { await browser.close(); }
  console.log(`${passed} passed, ${failures.length} failed. Screenshots: ${SHOTS}`);
  if (failures.length) process.exitCode = 1;
})().catch(error => { console.error(error.message); process.exitCode = 1; });
