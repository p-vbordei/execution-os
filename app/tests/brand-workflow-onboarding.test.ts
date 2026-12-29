// @ts-nocheck
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

describe('Vollko Brand Identity, 4-Stage Workflow Architecture, Onboarding & View Performance Suite', () => {
  const rootDir = path.resolve(__dirname, '..');
  const publicDir = path.join(rootDir, 'public');
  const indexHtml = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  const styleCss = fs.readFileSync(path.join(publicDir, 'css', 'style.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(publicDir, 'js', 'app.js'), 'utf8');
  const rootProductMd = fs.readFileSync(path.resolve(rootDir, '..', 'PRODUCT.md'), 'utf8');
  const appProductMd = fs.readFileSync(path.join(rootDir, 'PRODUCT.md'), 'utf8');

  const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2'
  };

  let server: http.Server;
  let port: number;
  let browser: any;
  let page: any;
  let tasksFetchCount = 0;
  const pageErrors: string[] = [];

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      server = http.createServer((req, res) => {
        const reqUrl = req.url || '/';
        const reqPath = reqUrl.split('?')[0];

        if (reqPath.startsWith('/api/workspaces/') && reqPath.endsWith('/tasks')) {
          tasksFetchCount++;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              tasks: [
                {
                  id: 'tsk_test_1',
                  title: '[Architecture] Spatial Canvas Sync',
                  status: 'in_progress',
                  priority: 'low',
                  swimlane: 'Core Architecture',
                  updated_at: '2026-10-13T20:00:00Z'
                },
                {
                  id: 'tsk_test_2',
                  title: '[Frontend] Onboarding Workflow Bar',
                  status: 'todo',
                  priority: 'low',
                  swimlane: 'Frontend UI',
                  updated_at: '2026-10-13T20:05:00Z'
                }
              ]
            })
          );
          return;
        }

        if (reqPath.startsWith('/api/')) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, workspaces: [], users: [], docs: [] }));
          return;
        }

        const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
        const filePath = path.join(publicDir, cleanPath);

        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found: ' + cleanPath);
          return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': contentType });
        fs.createReadStream(filePath).pipe(res);
      });

      server.listen(0, '127.0.0.1', () => {
        port = (server.address() as any).port;
        resolve();
      });
    });

    browser = await puppeteer.launch({
      executablePath: (process.env.CHROME_PATH || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p))!),
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--headless=new'],
      defaultViewport: { width: 1440, height: 900 }
    });

    page = await browser.newPage();
    page.on('pageerror', (err: any) => pageErrors.push(err.message));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle0' });
  }, 60000);

  afterAll(async () => {
    if (browser) await browser.close();
    if (server) server.close();
  });

  it('1. establishes clear Vollko brand identity and purpose in header and product specifications', async () => {
    expect(rootProductMd).toContain('VOLLKO Execution OS');
    expect(rootProductMd).toContain('Ideate → Plan → Execute → Align');
    expect(appProductMd).toContain('VOLLKO Execution OS');

    const brandState = await page.evaluate(() => {
      const lockup = document.getElementById('header-brand-identity');
      const wordmark = lockup?.querySelector('.brand-wordmark')?.textContent?.trim();
      const purposePill = lockup?.querySelector('.brand-purpose-pill')?.textContent?.trim();
      const tourBtn = document.getElementById('btn-demo-tour-launch');
      const tourComp = tourBtn ? getComputedStyle(tourBtn) : null;
      return {
        exists: Boolean(lockup),
        wordmark,
        purposePill,
        tourVisible: tourComp ? tourComp.display !== 'none' : false
      };
    });

    expect(brandState.exists).toBe(true);
    expect(brandState.wordmark).toBe('VOLLKO');
    expect(brandState.purposePill).toBe('Execution OS');
    expect(brandState.tourVisible).toBe(true);
  });

  it('2. orders top mode tabs and sidebar navigation into the logical 3-stage execution flow', async () => {
    const navOrder = await page.evaluate(() => {
      const topTabs = Array.from(document.querySelectorAll('.header-mode-nav .mode-tab')).map(el => ({
        id: el.id,
        label: el.querySelector('.mode-tab-label')?.textContent?.trim() || ''
      }));
      const dividers = document.querySelectorAll('.header-mode-nav .mode-nav-divider').length;
      const sidebarPhases = Array.from(document.querySelectorAll('#main-sidebar-nav .sidebar-phase-label')).map(el =>
        el.textContent?.replace(/\s+/g, ' ').trim()
      );
      const sidebarItems = Array.from(document.querySelectorAll('#main-sidebar-nav .sidebar-item')).map(el => el.id);
      const sidebar = document.getElementById('app-sidebar');
      const isExpandedByDefault =
        Boolean(sidebar) && !sidebar.classList.contains('mode-hidden') && !sidebar.classList.contains('mode-icons');

      return { topTabs, dividers, sidebarPhases, sidebarItems, isExpandedByDefault };
    });

    expect(navOrder.topTabs.map(t => t.id)).toEqual([
      'tab-board',
      'tab-page',
      'tab-gantt',
      'tab-kanban',
      'tab-list',
      'tab-calendar',
      'tab-topology',
      'tab-org',
      'tab-feedback',
      'tab-split',
      'tab-howto'
    ]);
    expect(navOrder.dividers).toBe(2);
    expect(navOrder.topTabs.slice(0, 6).every(t => t.label.length > 0)).toBe(true);

    expect(navOrder.sidebarPhases).toEqual([
      '01 Ideate & Plan',
      '02 Execute & Ship',
      '03 EOS & Governance'
    ]);
    expect(navOrder.sidebarItems.slice(0, 7)).toEqual([
      'nav-board',
      'nav-docs',
      'nav-gantt',
      'nav-kanban',
      'nav-list',
      'nav-calendar',
      'nav-topology'
    ]);
    expect(navOrder.isExpandedByDefault).toBe(true);
  });

  it('3. verifies interactive 4-stage onboarding bar stage synchronization, dismissal, and brand re-opening', async () => {
    const onboardingResult = await page.evaluate(() => {
      const bar = document.getElementById('onboarding-workflow-bar');
      if (!bar) return { missing: true };

      const getActiveStageId = () => bar.querySelector('.onboarding-step-card.active-stage')?.id || null;

      // Default view is kanban -> stage 3 (execute)
      const initialStage = getActiveStageId();

      // Switch to board -> stage 1 (ideate)
      window.switchView('board');
      const boardStage = getActiveStageId();
      const boardTabAria = document.getElementById('tab-board')?.getAttribute('aria-selected');

      // Switch to gantt -> stage 2 (plan)
      window.switchView('gantt');
      const ganttStage = getActiveStageId();

      // Switch to vision -> stage 4 (align)
      window.switchView('vision');
      const visionStage = getActiveStageId();

      // Edge case: switch to utility view ('howto') -> no stage active, no error
      window.switchView('howto');
      const howtoStage = getActiveStageId();

      // Restore kanban
      window.switchView('kanban');
      const restoredStage = getActiveStageId();

      // Dismiss onboarding bar
      window.dismissOnboardingBar();
      const dismissedClass = bar.classList.contains('is-dismissed');
      const dismissedDisplay = getComputedStyle(bar).display;
      const storedDismissed = localStorage.getItem('pmtool_onboarding_dismissed_v1');

      // Reopen via brand identity lockup toggle
      window.toggleOnboardingBar();
      const reopenedClass = !bar.classList.contains('is-dismissed');
      const storedReopened = localStorage.getItem('pmtool_onboarding_dismissed_v1');

      return {
        initialStage,
        boardStage,
        boardTabAria,
        ganttStage,
        visionStage,
        howtoStage,
        restoredStage,
        dismissedClass,
        dismissedDisplay,
        storedDismissed,
        reopenedClass,
        storedReopened
      };
    });

    expect(onboardingResult.initialStage).toBe('onboard-step-execute');
    expect(onboardingResult.boardStage).toBe('onboard-step-ideate');
    expect(onboardingResult.boardTabAria).toBe('true');
    expect(onboardingResult.ganttStage).toBe('onboard-step-plan');
    expect(onboardingResult.visionStage).toBe('onboard-step-align');
    expect(onboardingResult.howtoStage).toBeNull();
    expect(onboardingResult.restoredStage).toBe('onboard-step-execute');
    expect(onboardingResult.dismissedClass).toBe(true);
    expect(onboardingResult.dismissedDisplay).toBe('none');
    expect(onboardingResult.storedDismissed).toBe('true');
    expect(onboardingResult.reopenedClass).toBe(true);
    expect(onboardingResult.storedReopened).toBe('false');
  });

  it('4. declutters redundant top-bar controls while syncing Group, Sort, and Filter inside unified popover', async () => {
    const clutterAndPopover = await page.evaluate(() => {
      const legacyGroupBtn = document.getElementById('btn-header-group-toggle')?.parentElement;
      const legacySortBtn = document.getElementById('btn-header-sort-toggle')?.parentElement;
      const legacyVideoBtn = document.getElementById('btn-video-guides-toggle');

      const groupWrapperDisplay = legacyGroupBtn ? getComputedStyle(legacyGroupBtn).display : 'block';
      const sortWrapperDisplay = legacySortBtn ? getComputedStyle(legacySortBtn).display : 'block';
      const videoBtnDisplay = legacyVideoBtn ? getComputedStyle(legacyVideoBtn).display : 'block';

      // Open unified Group, Sort & Filter popover
      window.toggleGroupFilterPopover();
      const popover = document.getElementById('group-filter-popover');
      const popoverOpen = popover ? getComputedStyle(popover).display === 'block' : false;

      // Test sort selection & sort direction sync inside popover
      window.setGlobalSort('priority');
      const popSortVal = (document.getElementById('popover-sort-by-select') as HTMLSelectElement)?.value;
      window.toggleGlobalSortDirection();
      const popSortDir = document.getElementById('popover-sort-dir-indicator')?.textContent?.trim();

      window.closeGroupFilterPopover();

      return {
        groupWrapperDisplay,
        sortWrapperDisplay,
        videoBtnDisplay,
        popoverOpen,
        popSortVal,
        popSortDir
      };
    });

    expect(clutterAndPopover.groupWrapperDisplay).toBe('none');
    expect(clutterAndPopover.sortWrapperDisplay).toBe('none');
    expect(clutterAndPopover.videoBtnDisplay).toBe('none');
    expect(clutterAndPopover.popoverOpen).toBe(true);
    expect(clutterAndPopover.popSortVal).toBe('priority');
    expect(clutterAndPopover.popSortDir).toBe('▼');
  });

  it('5. eliminates redundant network fetches during rapid view switching and deduplicates concurrent loadTasks calls', async () => {
    const fetchCountBefore = tasksFetchCount;

    const perfMetrics = await page.evaluate(async () => {
      const t0 = performance.now();
      const sequence = ['kanban', 'gantt', 'list', 'calendar', 'kanban', 'gantt', 'list'];
      for (const v of sequence) {
        window.switchView(v);
      }
      const elapsedMs = performance.now() - t0;
      return {
        elapsedMs,
        switchCount: sequence.length,
        avgMsPerSwitch: elapsedMs / sequence.length
      };
    });

    const fetchCountAfterSwitches = tasksFetchCount;
    // Zero extra network roundtrips should occur during rapid view switching when tasks are already fresh
    expect(fetchCountAfterSwitches).toBe(fetchCountBefore);
    expect(perfMetrics.avgMsPerSwitch).toBeLessThan(25);

    // Explicit force reload via reloadTasksFromServer should perform exactly 1 fetch
    await page.evaluate(async () => {
      await window.reloadTasksFromServer();
    });
    expect(tasksFetchCount).toBe(fetchCountBefore + 1);
    expect(pageErrors).toEqual([]);
  });

  it('6. filters, sorts, and drops views in Split View without ReferenceError or trapped panels while keeping onboarding bar visible', async () => {
    const splitTest = await page.evaluate(() => {
      window.openSplitViewMode('kanban', 'gantt');
      const isSplitFlag = window.isSplitModeActive;
      const splitAria = document.getElementById('tab-split')?.getAttribute('aria-selected');
      const viewportHasSplitClass = document
        .getElementById('main-viewport-container')
        ?.classList.contains('split-mode-active');

      // Filtering and sorting while Split View is open previously threw ReferenceError: splitSecondaryView is not defined
      window.filterByPriority('low');
      window.setGlobalSort('title');
      window.resetAllFilters();
      const dotHiddenAfterReset =
        getComputedStyle(document.getElementById('group-filter-active-dot')!).display === 'none';

      // Verify onboarding bar sits above split-viewport-wrapper and is not covered by it
      const barRect = document.getElementById('onboarding-workflow-bar')!.getBoundingClientRect();
      const splitRect = document.getElementById('split-viewport-wrapper')!.getBoundingClientRect();
      const onboardingAboveSplit = barRect.height > 0 && splitRect.top >= barRect.bottom - 1;

      // Drop 'howto' and 'org' into split panes, then close Split View and verify panels return to #main-viewport-container
      window.__draggedViewTab = 'howto';
      window.handlePaneDrop({ preventDefault() {}, dataTransfer: { getData: () => 'howto' } }, 'left');
      window.__draggedViewTab = 'org';
      window.handlePaneDrop({ preventDefault() {}, dataTransfer: { getData: () => 'org' } }, 'right');
      const leftAfterDrop = (document.getElementById('split-pane-left-select') as HTMLSelectElement)?.value;
      const rightAfterDrop = (document.getElementById('split-pane-right-select') as HTMLSelectElement)?.value;

      window.closeSplitViewMode();
      window.switchView('howto');
      const howtoPanel = document.getElementById('panel-howto')!;
      const howtoParentId = howtoPanel.parentElement?.id;
      const howtoVisible = getComputedStyle(howtoPanel).display !== 'none' && howtoPanel.getBoundingClientRect().height > 0;
      window.switchView('kanban');

      return {
        isSplitFlag,
        splitAria,
        viewportHasSplitClass,
        dotHiddenAfterReset,
        onboardingAboveSplit,
        leftAfterDrop,
        rightAfterDrop,
        howtoParentId,
        howtoVisible
      };
    });

    expect(splitTest.isSplitFlag).toBe(true);
    expect(splitTest.splitAria).toBe('true');
    expect(splitTest.viewportHasSplitClass).toBe(true);
    expect(splitTest.dotHiddenAfterReset).toBe(true);
    expect(splitTest.onboardingAboveSplit).toBe(true);
    expect(splitTest.leftAfterDrop).toBe('howto');
    expect(splitTest.rightAfterDrop).toBe('org');
    expect(splitTest.howtoParentId).toBe('main-viewport-container');
    expect(splitTest.howtoVisible).toBe(true);
    expect(pageErrors).toEqual([]);
  });

  it('7. preserves sidebar phase labels above their phase items after sidebar drag-and-drop and reload', async () => {
    const dndResult = await page.evaluate(() => {
      localStorage.removeItem('pmtool_nav_order_v2');
      const navBoard = document.getElementById('nav-board')!;
      navBoard.dispatchEvent(new Event('dragstart', { bubbles: true }));
      navBoard.dispatchEvent(new Event('dragend', { bubbles: true }));
      const savedOnCancelDrag = localStorage.getItem('pmtool_nav_order_v2');

      // Now simulate saved custom order and re-run initSidebarDragAndDrop
      localStorage.setItem(
        'pmtool_nav_order_v2',
        JSON.stringify([
          'nav-docs',
          'nav-board',
          'nav-gantt',
          'nav-list',
          'nav-kanban',
          'nav-calendar',
          'nav-topology',
          'nav-vision',
          'nav-rocks',
          'nav-scorecard',
          'nav-meetings',
          'nav-org',
          'nav-feedback',
          'nav-howto'
        ])
      );
      window.initSidebarDragAndDrop();

      const children = Array.from(document.getElementById('main-sidebar-nav')!.children).map(el =>
        el.classList.contains('sidebar-phase-label')
          ? `PHASE:${el.getAttribute('data-sidebar-phase')}`
          : el.id
      );

      // Reset default order
      localStorage.removeItem('pmtool_nav_order_v2');
      return { savedOnCancelDrag, children };
    });

    expect(dndResult.savedOnCancelDrag).toBeNull();
    expect(dndResult.children[0]).toBe('PHASE:ideate');
    expect(dndResult.children[1]).toBe('nav-docs');
    expect(dndResult.children.indexOf('PHASE:execute')).toBeGreaterThan(dndResult.children.indexOf('nav-gantt'));
    expect(dndResult.children[dndResult.children.indexOf('PHASE:execute') + 1]).toBe('nav-list');
    expect(dndResult.children.indexOf('PHASE:align')).toBeGreaterThan(dndResult.children.indexOf('nav-topology'));
    expect(dndResult.children[dndResult.children.indexOf('PHASE:align') + 1]).toBe('nav-vision');
  });

  it('8. maintains compact onboarding bar height on mobile viewports and proper ARIA semantics', async () => {
    await page.setViewport({ width: 375, height: 667 });
    const mobileAudit = await page.evaluate(() => {
      const bar = document.getElementById('onboarding-workflow-bar')!;
      const barHeight = bar.getBoundingClientRect().height;
      const stepRoles = Array.from(bar.querySelectorAll('.onboarding-step-card')).map(el => el.getAttribute('role'));
      const activeStepAriaCurrent = bar.querySelector('.onboarding-step-card.active-stage')?.getAttribute('aria-current');
      const mobileNavIds = Array.from(document.querySelectorAll('#mobile-bottom-nav .mobile-nav-btn')).map(el => el.id);
      return { barHeight, stepRoles, activeStepAriaCurrent, mobileNavIds };
    });
    await page.setViewport({ width: 1440, height: 900 });

    expect(mobileAudit.barHeight).toBeGreaterThan(30);
    expect(mobileAudit.barHeight).toBeLessThan(130);
    expect(mobileAudit.stepRoles.every(r => r === null)).toBe(true);
    expect(mobileAudit.activeStepAriaCurrent).toBe('step');
    expect(mobileAudit.mobileNavIds.slice(0, 6)).toEqual([
      'mob-nav-board',
      'mob-nav-docs',
      'mob-nav-gantt',
      'mob-nav-kanban',
      'mob-nav-list',
      'mob-nav-topology'
    ]);
  });
});
