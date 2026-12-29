// PMTool Interactive Browser E2E Suite (puppeteer-core + local Chrome)
// Targets the current UI: zero-trust gate, header tabs, sidebar EOS views,
// task modal, drawer, filters, gantt, list, calendar, whiteboard, docs,
// command palette, shortcuts, sign-out. Strict: any browser console error fails the suite.
const puppeteer = require('puppeteer-core');

const BASE = process.env.BASE || 'http://localhost:8787';
const RUN = Date.now().toString(36);
const EMAIL = `browser_e2e_${RUN}@test.pmtool`;
const PASSWORD = 'BrowserE2E!123';

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

(async () => {
  console.log('Starting PMTool interactive browser suite against', BASE);

  // ---- API setup: fresh user ----
  const regRes = await fetch(`${BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Browser E2E', email: EMAIL, password: PASSWORD, job_title: 'QA', department: 'Testing' }),
  });
  const regData = await regRes.json().catch(() => ({}));
  if (!regData?.token) {
    console.error('SETUP FAILED: could not register test user', regRes.status, JSON.stringify(regData).slice(0, 200));
    process.exit(1);
  }
  const TOKEN = regData.token;

  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--window-size=1400,900']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  page.setDefaultTimeout(10000);

  const consoleErrors = [];
  const pageErrors = [];
  const badResponses = [];
  page.on('response', r => { if (r.status() >= 400) badResponses.push({ url: r.url(), status: r.status() }); });
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('requestfailed', r => {
    if (!r.url().includes('favicon') && !r.url().includes('avatar.vercel.sh')) {
      consoleErrors.push(`[requestfailed] ${r.url()} :: ${r.failure()?.errorText}`);
    }
  });

  let passed = 0, failed = 0;
  const stepFailures = [];
  async function step(name, fn) {
    process.stdout.write(`\n> ${name}\n`);
    try {
      await fn();
      console.log(`  PASSED`);
      passed++;
    } catch (e) {
      console.error(`  FAILED: ${e.message}`);
      failed++;
      stepFailures.push(`${name}: ${e.message}`);
    }
  }
  function assert(cond, msg) { if (!cond) throw new Error(msg); }

  const isVisible = (sel) => page.$eval(sel, el => {
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
  }).catch(() => false);

  const panelActive = (id) => page.$eval(`#${id}`, el => el.classList.contains('active')).catch(() => false);

  const waitPanel = async (id, timeout = 8000) => {
    await page.waitForFunction(
      (pid) => document.getElementById(pid)?.classList.contains('active'),
      { timeout }, id
    );
  };

  const blurActive = () => page.evaluate(() => document.activeElement?.blur?.());

  let createdTaskId = null;
  const taskTitle = `Browser E2E Task ${RUN}`;

  // ---- 1. Zero-trust gate ----
  await step('1. Zero-trust gate blocks the app and accepts valid credentials', async () => {
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle0', timeout: 20000 });
    await sleep(1200);
    assert(await isVisible('#zero-trust-gate-overlay'), 'gate overlay should be visible when signed out');

    const intercepted = await page.evaluate(() => {
      const el = document.getElementById('tab-kanban');
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return top ? (top.id || top.className) : null;
    });
    assert(String(intercepted).includes('zero-trust-gate-overlay'), `gate must intercept clicks, top element was: ${intercepted}`);

    // wrong password shows inline error
    await page.type('#gate-login-email', EMAIL);
    await page.type('#gate-login-password', 'wrong-password');
    await page.click('#gate-view-login button[type="submit"]');
    await page.waitForFunction(() => {
      const e = document.getElementById('gate-auth-error');
      return e && getComputedStyle(e).display !== 'none';
    }, { timeout: 8000 });

    // correct password signs in and lifts the gate
    await page.$eval('#gate-login-password', el => { el.value = ''; });
    await page.type('#gate-login-password', PASSWORD);
    await page.click('#gate-view-login button[type="submit"]');
    await page.waitForFunction(() => {
      const g = document.getElementById('zero-trust-gate-overlay');
      return g && getComputedStyle(g).display === 'none';
    }, { timeout: 10000 });
    const name = await page.$eval('#header-user-name', el => el.innerText.trim());
    assert(name && name !== 'Sign In', `header should show user name, got: ${name}`);
    await sleep(1200); // let workspaces/tasks load
  });

  // ---- 2. Header view tabs ----
  await step('2. Header tabs switch all main views', async () => {
    const tabs = [
      ['tab-gantt', 'panel-gantt'],
      ['tab-list', 'panel-list'],
      ['tab-calendar', 'panel-calendar'],
      ['tab-board', 'panel-board'],
      ['tab-page', 'panel-page'],
      ['tab-topology', 'panel-topology'],
      ['tab-kanban', 'panel-kanban'],
    ];
    for (const [tab, panel] of tabs) {
      await page.click(`#${tab}`);
      await waitPanel(panel);
      const display = await page.$eval(`#${panel}`, el => getComputedStyle(el).display);
      assert(display !== 'none', `${panel} should be displayed after clicking ${tab}`);
      await sleep(150);
    }
  });

  // ---- 3. Sidebar EOS + docs navigation ----
  await step('3. Sidebar navigates Vision, Scorecard, Rocks, Meetings, Docs', async () => {
    await page.evaluate(() => window.applySidebarMode('expanded'));
    await sleep(400);
    const navs = [
      ['nav-vision', 'panel-vision'],
      ['nav-scorecard', 'panel-scorecard'],
      ['nav-rocks', 'panel-rocks'],
      ['nav-meetings', 'panel-meetings'],
      ['nav-docs', 'panel-docs'],
      ['nav-kanban', 'panel-kanban'],
    ];
    for (const [nav, panel] of navs) {
      await page.click(`#${nav}`);
      await waitPanel(panel);
      const len = await page.$eval(`#${panel}`, el => (el.innerText || '').trim().length);
      assert(len > 0, `${panel} should render content`);
      await sleep(250);
    }
  });

  // ---- 4. Create task through the UI ----
  await step('4. New Task button opens modal and creates a task card', async () => {
    await page.click('#top-new-task-btn');
    await page.waitForFunction(() => {
      const m = document.getElementById('create-task-modal-overlay');
      return m && getComputedStyle(m).display !== 'none';
    }, { timeout: 6000 });
    await page.type('#new-task-title-input', taskTitle);
    await page.click('#create-task-modal-overlay .create-task-footer .btn-primary');
    await page.waitForFunction((title) => {
      return Array.from(document.querySelectorAll('.task-card-title')).some(el => el.textContent.includes(title));
    }, { timeout: 10000 }, taskTitle);
    createdTaskId = await page.evaluate((title) => {
      const el = Array.from(document.querySelectorAll('.task-card-title')).find(e => e.textContent.includes(title));
      return el ? el.id.replace('task-title-', '') : null;
    }, taskTitle);
    assert(createdTaskId, 'created task id should be discoverable from the card');
  });

  // ---- 5. Task detail drawer ----
  await step('5. Clicking the task card opens the detail drawer, Escape closes it', async () => {
    const handle = await page.evaluateHandle((title) => {
      const el = Array.from(document.querySelectorAll('.task-card-title')).find(e => e.textContent.includes(title));
      return el ? el.closest('.task-card') : null;
    }, taskTitle);
    const card = handle.asElement();
    assert(card, 'task card element should exist');
    await card.click();
    await page.waitForFunction(() => {
      const d = document.getElementById('task-drawer-overlay');
      if (!d) return false;
      const cs = getComputedStyle(d);
      return (cs.display !== 'none' && cs.visibility !== 'hidden') || d.classList.contains('active') || d.classList.contains('open');
    }, { timeout: 6000 });
    const drawerTitle = await page.$eval('#drawer-task-title', el => el.value).catch(() => '');
    const drawerText = await page.$eval('#task-drawer-card', el => el.innerText).catch(() => '');
    assert(drawerTitle.includes(taskTitle) || drawerText.includes(taskTitle), `drawer should show the task title, got: ${drawerTitle}`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => {
      const d = document.getElementById('task-drawer-overlay');
      if (!d) return true;
      const cs = getComputedStyle(d);
      return cs.display === 'none' || cs.visibility === 'hidden';
    }, { timeout: 6000 });
  });

  // ---- 6. Group filter popover + priority filter ----
  await step('6. Filter popover opens and priority filter applies', async () => {
    await sleep(600); // let kanban settle after drawer close re-render
    const popoverOpen = () => page.evaluate(() => {
      const p = document.getElementById('group-filter-popover');
      return p && getComputedStyle(p).display !== 'none';
    });
    await page.click('#btn-group-filter-toggle');
    await sleep(500);
    if (!(await popoverOpen())) {
      // header may have been mid-re-render on the first attempt
      await page.click('#btn-group-filter-toggle');
      await page.waitForFunction(() => {
        const p = document.getElementById('group-filter-popover');
        return p && getComputedStyle(p).display !== 'none';
      }, { timeout: 6000 });
    }
    await page.click('#group-filter-popover .filter-pill-btn[data-priority="urgent"]');
    await sleep(400);
    const active = await page.$eval('#group-filter-popover .filter-pill-btn[data-priority="urgent"]', el => el.classList.contains('active'));
    assert(active, 'urgent pill should become active');
    await page.click('#group-filter-popover .filter-pill-btn[data-priority="all"]');
    await sleep(400);
    await page.keyboard.press('Escape');
    await sleep(300);
  });

  // ---- 7. Gantt view controls ----
  await step('7. Gantt zoom controls and timeline rendering', async () => {
    await page.click('#tab-gantt');
    await waitPanel('panel-gantt');
    await sleep(600);
    for (const z of ['#gantt-zoom-weeks', '#gantt-zoom-months', '#gantt-zoom-days']) {
      await page.click(z);
      await sleep(350);
    }
    const rows = await page.$eval('#gantt-timeline-body', el => el.childElementCount);
    assert(rows > 0, `gantt timeline should render rows, got ${rows}`);
  });

  // ---- 8. List view ----
  await step('8. List view renders task rows', async () => {
    await page.click('#tab-list');
    await waitPanel('panel-list');
    await sleep(600);
    const ok = await page.evaluate(() => {
      const tbody = document.getElementById('task-table-body');
      const grouped = document.getElementById('list-grouped-container');
      return (tbody && tbody.childElementCount > 0) || (grouped && grouped.innerText.trim().length > 0);
    });
    assert(ok, 'list view should render task rows');
  });

  // ---- 9. Calendar view ----
  await step('9. Calendar grid, month navigation and mode switch', async () => {
    await page.click('#tab-calendar');
    await waitPanel('panel-calendar');
    await sleep(600);
    const cells = await page.$eval('#calendar-days-grid', el => el.childElementCount).catch(() => 0);
    assert(cells > 0, `calendar month grid should render cells, got ${cells}`);
    const before = await page.$eval('#calendar-current-month', el => el.innerText.trim());
    await page.click('.cal-nav-btn'); // prev
    await sleep(400);
    const afterPrev = await page.$eval('#calendar-current-month', el => el.innerText.trim());
    assert(afterPrev !== before, `prev month should change title (${before} -> ${afterPrev})`);
    await page.click('.cal-today-btn');
    await sleep(400);
    const afterToday = await page.$eval('#calendar-current-month', el => el.innerText.trim());
    assert(afterToday === before, `today should restore title (${afterToday} != ${before})`);
    await page.click('#cal-mode-week');
    await sleep(400);
    assert(await isVisible('#calendar-week-container'), 'week container should be visible in week mode');
    await page.click('#cal-mode-month');
    await sleep(400);
  });

  // ---- 10. Whiteboard ----
  await step('10. Whiteboard canvas mounts and dock tools activate', async () => {
    await page.click('#tab-board');
    await waitPanel('panel-board');
    await sleep(600);
    const hasSurface = await page.evaluate(() => Boolean(
      document.querySelector('#canvas-svg-layer') ||
      document.querySelector('#panel-board canvas') ||
      document.querySelector('#canvas-world')
    ));
    assert(hasSurface, 'whiteboard should mount its SVG/canvas drawing surface');
    for (const tool of ['#tool-btn-rect', '#tool-btn-note', '#tool-btn-pen', '#tool-btn-arrow', '#tool-btn-eraser']) {
      await page.click(tool);
      await sleep(200);
      let active = await page.$eval(tool, el => el.classList.contains('active')).catch(() => false);
      if (!active) {
        // one retry: a transient floating element (action toolbar/toast) may have eaten the first click
        await sleep(400);
        await page.click(tool).catch(() => {});
        await sleep(250);
        active = await page.$eval(tool, el => el.classList.contains('active')).catch(() => false);
      }
      if (!active) {
        const diag = await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          if (!el) return 'element missing';
          const r = el.getBoundingClientRect();
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          const desc = (n) => n ? (n.id ? '#' + n.id : (typeof n.className === 'string' ? '.' + n.className.split(' ')[0] : n.tagName)) : 'null';
          const chain = [];
          let cur = top;
          while (cur && chain.length < 5) { chain.push(desc(cur)); cur = cur.parentElement; }
          return `rect=${JSON.stringify({ x: Math.round(r.x), y: Math.round(r.y) })} chain=${chain.join(' < ')} html=${(top?.outerHTML || '').slice(0, 140)}`;
        }, tool);
        assert(active, `${tool} should become active after click (${diag})`);
      }
    }
    await page.click('#tool-btn-select');
    await sleep(120);
  });

  // ---- 11. Document editor ----
  await step('11. Doc editor accepts input and toggles preview/source', async () => {
    await page.click('#tab-page');
    await waitPanel('panel-page');
    await sleep(400);
    await page.click('#doc-editor-title');
    await page.$eval('#doc-editor-title', el => { el.value = ''; });
    await page.type('#doc-editor-title', `E2E Doc ${RUN}`);
    await page.click('#doc-editor-textarea');
    await page.type('#doc-editor-textarea', '# E2E Heading\nSome **markdown** body text.');
    await sleep(300);
    await page.click('#btn-doc-mode-preview');
    await sleep(500);
    const previewVisible = await page.evaluate(() => {
      const p = document.getElementById('doc-preview-area');
      return p && getComputedStyle(p).display !== 'none' && p.innerText.trim().length > 0;
    });
    assert(previewVisible, 'preview area should render markdown');
    await page.click('#btn-doc-mode-source');
    await sleep(300);
  });

  // ---- 12. Command palette ----
  await step('12. Command palette opens with Cmd/Ctrl+K, searches and executes actions', async () => {
    await page.click('#tab-kanban');
    await waitPanel('panel-kanban');
    await blurActive();
    await page.keyboard.down('Meta'); await page.keyboard.press('KeyK'); await page.keyboard.up('Meta');
    await sleep(400);
    let open = await page.$eval('#command-palette-overlay', el => el.classList.contains('active')).catch(() => false);
    if (!open) {
      await page.keyboard.down('Control'); await page.keyboard.press('KeyK'); await page.keyboard.up('Control');
      await sleep(400);
      open = await page.$eval('#command-palette-overlay', el => el.classList.contains('active')).catch(() => false);
    }
    assert(open, 'command palette should open with Cmd/Ctrl+K');
    await page.type('#command-palette-input', 'ai gateway');
    await sleep(400);
    const results = await page.$eval('#command-palette-results', el => el.childElementCount);
    assert(results > 0, `palette should list matching commands, got ${results}`);
    await page.keyboard.press('Enter');
    await waitPanel('panel-mcp', 6000);
    await sleep(300);
    await page.keyboard.press('Escape');
    await sleep(200);
  });

  // ---- 13. Shortcuts modal ----
  await step('13. "?" opens the keyboard shortcuts modal, Escape closes it', async () => {
    await blurActive();
    await page.keyboard.press('?');
    await page.waitForFunction(() => document.getElementById('shortcuts-modal-overlay')?.classList.contains('active'), { timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('shortcuts-modal-overlay')?.classList.contains('active'), { timeout: 5000 });
  });

  // ---- 14. Single-key view shortcuts ----
  await step('14. Single-key shortcuts switch views (g l m d b v s r w u k e)', async () => {
    const seq = [
      ['g', 'panel-gantt'], ['l', 'panel-list'], ['m', 'panel-calendar'], ['d', 'panel-page'],
      ['b', 'panel-kanban'], ['v', 'panel-vision'], ['s', 'panel-scorecard'], ['r', 'panel-rocks'],
      ['w', 'panel-meetings'], ['u', 'panel-team'], ['k', 'panel-docs'], ['e', 'panel-board'],
    ];
    for (const [key, panel] of seq) {
      await blurActive();
      await page.keyboard.press(key === '?' ? '?' : key);
      await waitPanel(panel, 5000);
      await sleep(120);
    }
    // leave board view (single-key shortcuts disabled while in board)
    await page.evaluate(() => window.switchView('kanban'));
    await waitPanel('panel-kanban');
  });

  // ---- 15. Topology view ----
  await step('15. Tag topology view renders', async () => {
    await page.click('#tab-topology');
    await waitPanel('panel-topology');
    await sleep(500);
    const len = await page.$eval('#panel-topology', el => (el.innerText || '').trim().length);
    assert(len > 0, 'topology panel should render content');
  });

  // ---- 16. Sign out ----
  await step('16. Sign out from the user dropdown re-arms the zero-trust gate', async () => {
    await page.click('#header-user-profile-btn');
    await page.waitForFunction(() => {
      const p = document.getElementById('user-profile-popover');
      return p && getComputedStyle(p).display !== 'none';
    }, { timeout: 5000 });
    const [navPromise] = [page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 15000 }).catch(() => null)];
    await page.click('#user-profile-popover .col-action-btn.danger');
    await navPromise;
    await sleep(1200);
    assert(await isVisible('#zero-trust-gate-overlay'), 'gate overlay should be visible again after sign out');
  });

  // ---- cleanup ----
  if (createdTaskId) {
    await fetch(`${BASE}/api/workspaces/ws_main/tasks/${createdTaskId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${TOKEN}` },
    }).catch(() => {});
  }
  await fetch(`${BASE}/api/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` } }).catch(() => {});

  // ---- summary ----
  // The suite deliberately submits a wrong password at the gate (step 1); the browser
  // always logs that expected 401 as a console error, so allowlist exactly those.
  const expected401 = badResponses.filter(r => r.url.includes('/api/auth/login') && r.status === 401).length;
  const unexpectedBadResponses = badResponses.filter(r => !(r.url.includes('/api/auth/login') && r.status === 401));
  let ignored401 = 0;
  const realConsoleErrors = consoleErrors.filter(text => {
    if (/Failed to load resource.*401/.test(text) && ignored401 < expected401) {
      ignored401++;
      return false;
    }
    return true;
  });

  console.log('\n========================================');
  console.log(`BROWSER SUITE: ${passed} passed, ${failed} failed`);
  console.log(`Console errors: ${realConsoleErrors.length} (plus ${ignored401} expected 401 from wrong-password test), Page errors: ${pageErrors.length}`);
  if (stepFailures.length) {
    console.log('\nStep failures:');
    stepFailures.forEach(f => console.log(' - ' + f));
  }
  if (unexpectedBadResponses.length) {
    console.log('\nUnexpected HTTP >= 400 responses:');
    unexpectedBadResponses.slice(0, 20).forEach(r => console.log(` - ${r.status} ${r.url}`));
  }
  if (realConsoleErrors.length) {
    console.log('\nBrowser console errors:');
    realConsoleErrors.slice(0, 20).forEach(e => console.log(' - ' + e.slice(0, 300)));
  }
  if (pageErrors.length) {
    console.log('\nUncaught page errors:');
    pageErrors.slice(0, 20).forEach(e => console.log(' - ' + e.slice(0, 300)));
  }
  console.log('========================================');

  await browser.close();
  const ok = failed === 0 && realConsoleErrors.length === 0 && pageErrors.length === 0 && unexpectedBadResponses.length === 0;
  process.exit(ok ? 0 : 1);
})().catch(async (e) => {
  console.error('SUITE CRASH:', e);
  process.exit(1);
});
