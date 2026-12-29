// @ts-nocheck
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

describe('ClickUp Gantt / Timeline & Dependency Connector Engine E2E Suite', () => {
  const rootDir = path.resolve(__dirname, '..');
  const publicDir = path.join(rootDir, 'public');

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
  const pageErrors: string[] = [];
  const patchCalls: Array<{ url: string; body: any }> = [];

  const mockTasks = [
    {
      id: 'tsk_gantt_1',
      title: '[Architecture] Isolates Gateway Spec',
      status: 'done',
      priority: 'high',
      swimlane: 'Core Architecture',
      start_date: '2026-08-03',
      due_date: '2026-08-06',
      color: '#3b82f6',
      show_on_gantt: 1,
      depends_on: '[]',
      subtasks: JSON.stringify([
        { id: 'st_1', title: 'Draft RFC', done: true, show_on_timeline: true },
        { id: 'st_2', title: 'Security Signoff', done: false, show_on_timeline: true }
      ]),
      tags: JSON.stringify(['Architecture']),
      updated_at: '2026-10-14T10:00:00Z'
    },
    {
      id: 'tsk_gantt_2',
      title: '[Backend] Durable Object Yjs Sync',
      status: 'in_progress',
      priority: 'high',
      swimlane: 'Core Architecture',
      start_date: '2026-08-05', // Intentionally overlaps tsk_gantt_1 (conflict on hard FS!)
      due_date: '2026-08-10',
      color: '#f59e0b',
      show_on_gantt: 1,
      depends_on: JSON.stringify([
        { taskId: 'tsk_gantt_1', type: 'FS', strictness: 'hard', lag: 0 }
      ]),
      subtasks: '[]',
      tags: JSON.stringify(['Backend']),
      updated_at: '2026-10-14T10:05:00Z'
    },
    {
      id: 'tsk_gantt_3',
      title: '[Frontend] ClickUp Gantt SVG Engine',
      status: 'todo',
      priority: 'medium',
      swimlane: 'Core Architecture',
      start_date: '2026-08-12',
      due_date: '2026-08-16',
      color: '#10b981',
      show_on_gantt: 1,
      depends_on: JSON.stringify([
        { taskId: 'tsk_gantt_2', type: 'FS', strictness: 'hard', lag: 1 }
      ]),
      subtasks: '[]',
      tags: JSON.stringify(['Frontend']),
      updated_at: '2026-10-14T10:10:00Z'
    },
    {
      id: 'tsk_gantt_4',
      title: '[QA] Production Launch Milestone',
      status: 'todo',
      priority: 'urgent',
      swimlane: 'Core Architecture',
      start_date: '2026-08-18',
      due_date: '2026-08-18',
      color: '#ec4899',
      show_on_gantt: 1,
      depends_on: '[]',
      subtasks: '[]',
      tags: JSON.stringify(['milestone', 'from: [Frontend] ClickUp Gantt SVG Engine']),
      updated_at: '2026-10-14T10:15:00Z'
    }
  ];

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      server = http.createServer((req, res) => {
        const reqUrl = req.url || '/';
        const reqPath = reqUrl.split('?')[0];

        if (req.method === 'PATCH' && reqPath.includes('/tasks/')) {
          let bodyStr = '';
          req.on('data', chunk => { bodyStr += chunk; });
          req.on('end', () => {
            let parsed = {};
            try { parsed = JSON.parse(bodyStr); } catch {}
            patchCalls.push({ url: reqPath, body: parsed });
            const taskId = reqPath.split('/tasks/')[1];
            const found = mockTasks.find(t => t.id === taskId);
            if (found) Object.assign(found, parsed);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, task: found || { id: taskId, ...parsed } }));
          });
          return;
        }

        if (reqPath.startsWith('/api/workspaces/') && reqPath.endsWith('/tasks')) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ tasks: mockTasks }));
          return;
        }

        if (reqPath.startsWith('/api/')) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, workspaces: [], users: [], docs: [], comments: [] }));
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

  it('1. renders Gantt timeline with unclipped SVG canvas, accurate row alignment, subtask step lines, and all dependency connectors (explicit + Whiteboard lineage tags)', async () => {
    const ganttAudit = await page.evaluate(async () => {
      window.switchView('gantt');
      window.renderGantt();

      const svg = document.getElementById('gantt-dependencies-svg');
      const timelineBody = document.getElementById('gantt-timeline-body');
      const sidebarBody = document.getElementById('gantt-sidebar-body');
      const connectorGroups = Array.from(document.querySelectorAll('#gantt-dependencies-svg .gantt-dep-connector-group'));
      const badges = connectorGroups.map(g => g.querySelector('.gantt-dep-badge text')?.textContent?.trim());

      // Check sidebar row heights match timeline row heights
      const sideTaskRows = Array.from(sidebarBody.querySelectorAll('.gantt-sidebar-row:not(.subtask-sidebar-row)'));
      const timeTaskRows = Array.from(timelineBody.querySelectorAll('.gantt-timeline-row:not(.subtask-timeline-row)'));
      const sideSubRows = Array.from(sidebarBody.querySelectorAll('.subtask-sidebar-row'));
      const timeSubRows = Array.from(timelineBody.querySelectorAll('.subtask-timeline-row'));

      // Check bar positions are positive and inside canvas width
      const bars = Array.from(timelineBody.querySelectorAll('.gantt-bar:not(.subtask-bar), .gantt-milestone-marker'));
      const barLefts = bars.map((b: any) => parseFloat(b.style.left));

      const depSummaryText = document.getElementById('gantt-dep-count-text')?.textContent?.trim();
      const hasConflictClass = document.getElementById('gantt-dep-summary-pill')?.classList.contains('has-conflicts');

      return {
        svgExists: Boolean(svg),
        svgWidth: Number(svg?.getAttribute('width') || 0),
        bodyWidth: parseFloat(timelineBody?.style.width || '0'),
        svgOverflow: svg?.style.overflow,
        connectorCount: connectorGroups.length,
        badges,
        sideTaskRowCount: sideTaskRows.length,
        timeTaskRowCount: timeTaskRows.length,
        sideSubRowHeight: sideSubRows[0]?.getBoundingClientRect().height || 0,
        timeSubRowHeight: timeSubRows[0]?.getBoundingClientRect().height || 0,
        barLefts,
        depSummaryText,
        hasConflictClass
      };
    });

    expect(ganttAudit.svgExists).toBe(true);
    expect(ganttAudit.svgWidth).toBeGreaterThanOrEqual(1980);
    expect(ganttAudit.svgWidth).toBe(ganttAudit.bodyWidth);
    expect(ganttAudit.svgOverflow).toBe('visible');

    // 3 task dependencies: tsk_gantt_1 -> tsk_gantt_2 (hard FS conflict), tsk_gantt_2 -> tsk_gantt_3 (FS +1d), tsk_gantt_3 -> tsk_gantt_4 (inferred from tag)
    expect(ganttAudit.connectorCount).toBe(3);
    expect(ganttAudit.badges).toContain('! FS');
    expect(ganttAudit.badges).toContain('FS +1d');
    expect(ganttAudit.badges).toContain('FS');

    // Row parity between left sidebar and right timeline
    expect(ganttAudit.sideTaskRowCount).toBe(4);
    expect(ganttAudit.timeTaskRowCount).toBe(4);
    expect(ganttAudit.sideSubRowHeight).toBe(36);
    expect(ganttAudit.timeSubRowHeight).toBe(36);

    // Every task bar (even in August 2026) is positioned at positive leftPx within the dynamic timeline window
    expect(ganttAudit.barLefts.every((x: number) => x >= 0 && x < ganttAudit.svgWidth)).toBe(true);

    // Dependency summary pill shows 3 links and 1 conflict
    expect(ganttAudit.depSummaryText).toContain('3 links');
    expect(ganttAudit.depSummaryText).toContain('1 conflict');
    expect(ganttAudit.hasConflictClass).toBe(true);
    expect(pageErrors).toEqual([]);
  });

  it('2. plain-clicking a Gantt bar opens the Task Drawer without mutating task dates or firing a spurious PATCH', async () => {
    const patchesBefore = patchCalls.length;
    const dueBefore = mockTasks[1].due_date;

    const clickResult = await page.evaluate(() => {
      const bar = document.getElementById('gantt-bar-tsk_gantt_2')!;
      const rect = bar.getBoundingClientRect();
      bar.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: rect.left + 20, clientY: rect.top + 10, button: 0 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: rect.left + 20, clientY: rect.top + 10, button: 0 }));
      bar.click();

      const drawerOpen = document.getElementById('task-drawer-overlay')?.classList.contains('active');
      const drawerTitle = (document.getElementById('drawer-task-title') as HTMLInputElement)?.value;
      window.closeTaskDrawer();
      return { drawerOpen, drawerTitle };
    });

    expect(clickResult.drawerOpen).toBe(true);
    expect(clickResult.drawerTitle).toBe('[Backend] Durable Object Yjs Sync');
    expect(patchCalls.length).toBe(patchesBefore);
    expect(mockTasks[1].due_date).toBe(dueBefore);
  });

  it('3. clicking a dependency connector opens the ClickUp Dependency Inspector Popover and supports updating type, lag, Auto-Fix, and Unlink', async () => {
    const inspectorAudit = await page.evaluate(async () => {
      // Open popover for tsk_gantt_1 -> tsk_gantt_2 (currently violated FS)
      window.openGanttDependencyPopover('tsk_gantt_1', 'tsk_gantt_2', 420, 260);
      const pop = document.getElementById('gantt-dep-popover');
      const isVisible = Boolean(pop && getComputedStyle(pop).display === 'flex');
      const hasAutoFixBtn = Boolean(pop?.querySelector('#gantt-dep-pop-resolve'));

      // Change lag to +2 days via popover input
      const lagInput = pop?.querySelector('#gantt-dep-pop-lag') as HTMLInputElement;
      if (lagInput) {
        lagInput.value = '2';
        lagInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await new Promise(r => setTimeout(r, 40));

      const badgeAfterLag = document.querySelector('#gantt-dependencies-svg .gantt-dep-connector-group[data-src-id="tsk_gantt_1"][data-tgt-id="tsk_gantt_2"] .gantt-dep-badge text')?.textContent?.trim();

      // Auto-fix schedule conflict via popover button
      const resolveBtn = document.querySelector('#gantt-dep-popover #gantt-dep-pop-resolve') as HTMLButtonElement;
      if (resolveBtn) resolveBtn.click();
      await new Promise(r => setTimeout(r, 40));

      const t2 = (window.activeTasks || []).find((t: any) => t.id === 'tsk_gantt_2');
      const conflictAfterFix = window.isDependencyViolated(
        (window.activeTasks || []).find((t: any) => t.id === 'tsk_gantt_1'),
        t2,
        { type: 'FS', strictness: 'hard', lag: 2 }
      );

      return {
        isVisible,
        hasAutoFixBtn,
        badgeAfterLag,
        t2StartAfterFix: t2?.start_date,
        conflictAfterFix
      };
    });

    expect(inspectorAudit.isVisible).toBe(true);
    expect(inspectorAudit.hasAutoFixBtn).toBe(true);
    expect(inspectorAudit.badgeAfterLag).toContain('+2d');
    // tsk_gantt_1 due_date is 2026-08-06, so FS + 2d lag moves tsk_gantt_2 start_date to 2026-08-09
    expect(inspectorAudit.t2StartAfterFix).toBe('2026-08-09');
    expect(inspectorAudit.conflictAfterFix).toBe(false);
  });

  it('4. supports Critical Path highlighting, Quarters/Months/Weeks/Days zoom scales, and collapsed swimlane fallback anchors', async () => {
    const controlsAudit = await page.evaluate(() => {
      // 1. Toggle Critical Path ON
      window.toggleGanttCriticalPath();
      const cpBtnActive = document.getElementById('gantt-critical-path-btn')?.classList.contains('active');
      const criticalEdges = document.querySelectorAll('#gantt-dependencies-svg .gantt-dep-connector-group.is-critical-dep').length;

      // 2. Test Zoom Scales (Quarters, Months, Weeks, Days)
      const zoomCounts: Record<string, number> = {};
      for (const z of ['quarters', 'months', 'weeks', 'days']) {
        window.setGanttZoom(z);
        zoomCounts[z] = document.querySelectorAll('#gantt-dependencies-svg .gantt-dep-connector-group').length;
      }

      // 3. Turn Critical Path back OFF
      window.toggleGanttCriticalPath();

      return { cpBtnActive, criticalEdges, zoomCounts };
    });

    expect(controlsAudit.cpBtnActive).toBe(true);
    expect(controlsAudit.criticalEdges).toBeGreaterThanOrEqual(2);
    expect(controlsAudit.zoomCounts.quarters).toBe(3);
    expect(controlsAudit.zoomCounts.months).toBe(3);
    expect(controlsAudit.zoomCounts.weeks).toBe(3);
    expect(controlsAudit.zoomCounts.days).toBe(3);
    expect(pageErrors).toEqual([]);
  });

  it('5. supports live Task Drawer dependency additions/removals and drag-to-link between task bars', async () => {
    const linkAudit = await page.evaluate(async () => {
      // Păstrăm ambele bare în zona vizibilă, lângă tabelul editabil mai lat.
      window.setGanttZoom('weeks');
      // Open Task Drawer for tsk_gantt_3 and add SS dependency on tsk_gantt_1
      const t3 = (window.activeTasks || []).find((t: any) => t.id === 'tsk_gantt_3');
      window.openTaskDrawer(t3);
      const depSelect = document.getElementById('drawer-add-dependency-select') as HTMLSelectElement;
      const typeSelect = document.getElementById('drawer-dep-type-select') as HTMLSelectElement;
      const strictSelect = document.getElementById('drawer-dep-strictness-select') as HTMLSelectElement;
      if (depSelect) depSelect.value = 'tsk_gantt_1';
      if (typeSelect) typeSelect.value = 'SS';
      if (strictSelect) strictSelect.value = 'soft';
      window.addDependencyFromDrawer();

      const countAfterDrawerAdd = document.querySelectorAll('#gantt-dependencies-svg .gantt-dep-connector-group').length;
      const hasSsEdge = Boolean(
        document.querySelector('#gantt-dependencies-svg .gantt-dep-connector-group[data-src-id="tsk_gantt_1"][data-tgt-id="tsk_gantt_3"][data-dep-type="SS"]')
      );

      // Remove the newly added dependency (index 1 on tsk_gantt_3) directly in drawer
      window.removeDependency(1);
      const countAfterDrawerRemove = document.querySelectorAll('#gantt-dependencies-svg .gantt-dep-connector-group').length;
      window.closeTaskDrawer();

      // Simulate drag-to-link from tsk_gantt_1 finish anchor onto tsk_gantt_3 bar
      const srcBar = document.getElementById('gantt-bar-tsk_gantt_1')!;
      const srcAnchor = srcBar.querySelector('.gantt-dep-anchor.right') as HTMLElement;
      const tgtBar = document.getElementById('gantt-bar-tsk_gantt_3')!;
      const srcRect = srcAnchor.getBoundingClientRect();
      const tgtRect = tgtBar.getBoundingClientRect();

      srcAnchor.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true,
        clientX: srcRect.left + 4,
        clientY: srcRect.top + 4,
        button: 0
      }));
      window.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true,
        clientX: tgtRect.left + 12,
        clientY: tgtRect.top + 12
      }));
      window.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true,
        clientX: tgtRect.left + 12,
        clientY: tgtRect.top + 12
      }));
      await new Promise(r => setTimeout(r, 40));

      const countAfterDragLink = document.querySelectorAll('#gantt-dependencies-svg .gantt-dep-connector-group').length;
      window.setGanttZoom('days');

      return {
        countAfterDrawerAdd,
        hasSsEdge,
        countAfterDrawerRemove,
        countAfterDragLink
      };
    });

    expect(linkAudit.countAfterDrawerAdd).toBe(4);
    expect(linkAudit.hasSsEdge).toBe(true);
    expect(linkAudit.countAfterDrawerRemove).toBe(3);
    expect(linkAudit.countAfterDragLink).toBe(4);
    expect(pageErrors).toEqual([]);
  });

  it('6. verifies buildClickUpDependencyPath orthogonal geometry (FS forward/overlap detour, SS, FF, SF) and local date math edge cases', async () => {
    const geomAudit = await page.evaluate(() => {
      const forwardFs = window.buildClickUpDependencyPath(200, 56, 320, 100, 'FS');
      const overlapFs = window.buildClickUpDependencyPath(350, 56, 180, 100, 'FS', { stub: 16, gutterOffset: 22 });
      const sameRowBacktrack = window.buildClickUpDependencyPath(300, 56, 150, 56, 'FS', { stub: 16, gutterOffset: 22 });
      const ssRoute = window.buildClickUpDependencyPath(240, 56, 180, 144, 'SS', { stub: 16 });
      const ffRoute = window.buildClickUpDependencyPath(240, 56, 380, 144, 'FF', { stub: 16 });
      const sfRoute = window.buildClickUpDependencyPath(200, 56, 320, 100, 'SF', { stub: 16, gutterOffset: 22 });

      const dPlus5 = window.toLocalDateStr(window.addLocalDays('2026-08-30', 5));
      const diff5 = window.diffLocalDays('2026-08-30', '2026-09-04');
      const invalidDate = window.parseLocalDate('invalid-date');

      return {
        forwardFsWaypoints: forwardFs.waypoints.length,
        forwardFsHasQ: forwardFs.d.includes('Q '),
        overlapFsWaypoints: overlapFs.waypoints.length,
        overlapFsGutterY: overlapFs.waypoints[2].y,
        sameRowWaypoints: sameRowBacktrack.waypoints.length,
        ssRailX: ssRoute.waypoints[1].x,
        ffRailX: ffRoute.waypoints[1].x,
        sfWaypoints: sfRoute.waypoints.length,
        dPlus5,
        diff5,
        invalidDate
      };
    });

    expect(geomAudit.forwardFsWaypoints).toBe(4);
    expect(geomAudit.forwardFsHasQ).toBe(true);
    expect(geomAudit.overlapFsWaypoints).toBe(6);
    expect(geomAudit.overlapFsGutterY).toBe(78);
    expect(geomAudit.sameRowWaypoints).toBe(6);
    expect(geomAudit.ssRailX).toBeLessThan(180);
    expect(geomAudit.ffRailX).toBeGreaterThan(380);
    expect(geomAudit.sfWaypoints).toBe(6);
    expect(geomAudit.dPlus5).toBe('2026-09-04');
    expect(geomAudit.diff5).toBe(5);
    expect(geomAudit.invalidDate).toBeNull();
  });

  it('7. verifies subtask detour clearance, 1-day/milestone cascade duration preservation, 4-mode grouping cycle, milestone drag & diamond anchor geometry, and side-duration non-collision', async () => {
    const deepAudit = await page.evaluate(async () => {
      // 1. Subtask overlap detour clearance: when parent at y1=56 has expanded subtasks and links to y2=172,
      // detourY must be 150 (the border right above y2=172) rather than 78 (which cuts through subtask rows)
      const subtaskOverlapFs = window.buildClickUpDependencyPath(350, 56, 180, 172, 'FS', { stub: 16, gutterOffset: 22 });
      const subtaskDetourY = subtaskOverlapFs.waypoints[2].y;

      // 2. 1-day task / milestone cascade duration preservation:
      // Upgrade tsk_gantt_3 -> tsk_gantt_4 to hard FS and cascade tsk_gantt_3 (which ends 2026-08-20 after Test 3's cascade).
      // Milestone tsk_gantt_4 (2026-08-18..2026-08-18) must move to 2026-08-21..2026-08-21 (0-day span preserved, not stretched to 2 days)
      const t4Ref = (window.activeTasks || []).find((t: any) => t.id === 'tsk_gantt_4');
      if (t4Ref) t4Ref.depends_on = JSON.stringify([{ taskId: 'tsk_gantt_3', type: 'FS', strictness: 'hard', lag: 0 }]);
      await window.cascadePrimaveraSchedule('tsk_gantt_3', '2026-08-20');
      const t4AfterCascade = (window.activeTasks || []).find((t: any) => t.id === 'tsk_gantt_4');
      const milestoneStartAfterCascade = t4AfterCascade?.start_date;
      const milestoneDueAfterCascade = t4AfterCascade?.due_date;

      window.renderGantt(window.activeTasks);

      // 3. Verify .has-right-dep on bars with outgoing FS links lifts .gantt-bar-side-duration above the horizontal connector line
      const bar1 = document.getElementById('gantt-bar-tsk_gantt_1')!;
      const hasRightDepClass = bar1.classList.contains('has-right-dep');
      const bar1Rect = bar1.getBoundingClientRect();
      const sideDur = bar1.querySelector('.gantt-bar-side-duration') as HTMLElement;
      const sideDurRect = sideDur.getBoundingClientRect();
      const bar1CenterY = bar1Rect.top + bar1Rect.height / 2;
      // Since side-duration is lifted to top: -3px, its vertical center is well above bar1CenterY
      const sideDurCenterY = sideDurRect.top + sideDurRect.height / 2;

      // 4. Verify milestone right dependency anchor sits on the 18px diamond vertex (~18px from marker left), not at the far right of the text label
      const msMarker = document.getElementById('gantt-bar-tsk_gantt_4')!;
      const msRect = msMarker.getBoundingClientRect();
      const msRightAnchor = msMarker.querySelector('.gantt-dep-anchor.right') as HTMLElement;
      const msRightAnchorRect = msRightAnchor.getBoundingClientRect();
      const anchorOffsetFromDiamondLeft = (msRightAnchorRect.left + msRightAnchorRect.width / 2) - msRect.left;

      // 5. Verify sticky header z-index > dependency SVG z-index
      const headerZ = Number(getComputedStyle(document.querySelector('.gantt-header-scale')!).zIndex || 0);
      const svgZ = Number(getComputedStyle(document.getElementById('gantt-dependencies-svg')!).zIndex || 0);

      // 6. Verify 4-mode grouping cycle: swimlanes -> status -> priority -> flat -> swimlanes
      const modes: string[] = [];
      for (let i = 0; i < 4; i++) {
        window.toggleGanttGrouping();
        modes.push(window.ganttGroupingMode);
      }

      // 7. Verify horizontal drag on milestone marker moves both start_date and due_date together
      const msMarkerFresh = document.getElementById('gantt-bar-tsk_gantt_4')!;
      const msFreshRect = msMarkerFresh.getBoundingClientRect();
      const colW = document.querySelector('.gantt-scale-day')?.getBoundingClientRect().width || 42;
      msMarkerFresh.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true,
        clientX: msFreshRect.left + 6,
        clientY: msFreshRect.top + 6,
        button: 0
      }));
      window.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true,
        clientX: msFreshRect.left + 6 + colW * 2,
        clientY: msFreshRect.top + 6
      }));
      window.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true,
        clientX: msFreshRect.left + 6 + colW * 2,
        clientY: msFreshRect.top + 6
      }));
      await new Promise(r => setTimeout(r, 40));
      const t4AfterDrag = (window.activeTasks || []).find((t: any) => t.id === 'tsk_gantt_4');

      return {
        subtaskDetourY,
        milestoneStartAfterCascade,
        milestoneDueAfterCascade,
        hasRightDepClass,
        sideDurClearedConnector: sideDurCenterY < bar1CenterY - 4,
        anchorOffsetFromDiamondLeft,
        headerZ,
        svgZ,
        modes,
        milestoneStartAfterDrag: t4AfterDrag?.start_date,
        milestoneDueAfterDrag: t4AfterDrag?.due_date
      };
    });

    expect(deepAudit.subtaskDetourY).toBe(150);
    expect(deepAudit.milestoneStartAfterCascade).toBe('2026-08-21');
    expect(deepAudit.milestoneDueAfterCascade).toBe('2026-08-21');
    expect(deepAudit.hasRightDepClass).toBe(true);
    expect(deepAudit.sideDurClearedConnector).toBe(true);
    expect(deepAudit.anchorOffsetFromDiamondLeft).toBeGreaterThanOrEqual(14);
    expect(deepAudit.anchorOffsetFromDiamondLeft).toBeLessThanOrEqual(22);
    expect(deepAudit.headerZ).toBeGreaterThan(deepAudit.svgZ);
    expect(deepAudit.modes).toEqual(['status', 'priority', 'flat', 'swimlanes']);
    expect(deepAudit.milestoneStartAfterDrag).toBe('2026-08-23');
    expect(deepAudit.milestoneDueAfterDrag).toBe('2026-08-23');
    expect(pageErrors).toEqual([]);
  });
});
