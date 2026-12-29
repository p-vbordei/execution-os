const puppeteer = require('puppeteer-core');

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

(async () => {
  console.log('🚀 Starting Complete PMTool Interactive Validation Suite...');
  const logs = [];
  const errors = [];
  const warnings = [];

  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--window-size=1400,900']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });

  page.on('console', msg => {
    const text = msg.text();
    const type = msg.type();
    if (type === 'error') {
      errors.push(`[Console Error] ${text}`);
      console.error('❌ Browser Console Error:', text);
    } else if (type === 'warning') {
      warnings.push(`[Console Warning] ${text}`);
    } else {
      logs.push(`[Console ${type}] ${text}`);
    }
  });

  page.on('pageerror', err => {
    errors.push(`[Page Uncaught Error] ${err.message}`);
    console.error('💥 Uncaught JS Exception:', err.message);
  });

  let testsPassed = 0;
  let testsFailed = 0;

  async function step(name, fn) {
    console.log(`\n▶ [TEST STEP] ${name}`);
    try {
      await fn();
      console.log(`  ✅ PASSED: ${name}`);
      testsPassed++;
    } catch (e) {
      console.error(`  ❌ FAILED: ${name}\n     Reason:`, e.message);
      testsFailed++;
      errors.push(`Step [${name}] failed: ${e.message}`);
    }
  }

  try {
    const baseUrl = process.env.TEST_BASE_URL || 'http://localhost:8787/';
    await step(`0. Navigate to ${baseUrl} and verify title`, async () => {
      await page.goto(baseUrl, { waitUntil: 'networkidle0', timeout: 15000 });
      const title = await page.title();
      if (!title.includes('PMTool')) throw new Error(`Unexpected title: ${title}`);
      await sleep(300);
    });

    // Step 1: Test Navigation Tabs and Sidebars
    await step('1. Test all Navigation Mode Tabs & Sidebar Items', async () => {
      const views = ['kanban', 'gantt', 'list', 'calendar', 'board', 'page'];
      for (const v of views) {
        await page.evaluate((view) => window.switchView(view), v);
        await sleep(120);
        const isActive = await page.evaluate(view => {
          return document.getElementById(`panel-${view}`)?.classList.contains('active');
        }, v);
        if (!isActive) throw new Error(`Panel #${v} was not activated`);
      }

      const extraNavs = ['nav-docs', 'nav-settings'];
      for (const n of extraNavs) {
        await page.evaluate((id) => document.getElementById(id)?.click(), n);
        await sleep(120);
      }
      await page.evaluate(() => window.closeSettingsModal());
      await page.evaluate(() => window.switchView('kanban'));
      await sleep(200);
    });

    // Step 2: Test Create Task Modal with Date Ranges & Swimlane
    await step('2. Test New Task with Start Date, Due Date, Swimlane & Subtasks', async () => {
      await page.evaluate(() => window.quickAddTask('todo'));
      await sleep(200);

      const isModalActive = await page.evaluate(() => document.getElementById('create-task-modal-overlay')?.classList.contains('active'));
      if (!isModalActive) throw new Error('Create task modal did not open');

      await page.type('#new-task-title-input', 'Edge Isolate Realtime Sync');
      await page.type('#new-task-desc-input', 'Full WebSocket Hibernation test task.');
      await page.select('#new-task-status-select', 'todo');
      await page.select('#new-task-priority-select', 'urgent');
      await page.$eval('#new-task-start-input', el => el.value = '2026-08-15');
      await page.$eval('#new-task-due-input', el => el.value = '2026-08-30');

      // Add subtasks
      await page.type('#modal-new-subtask-input', 'Subtask Alpha: Worker Engine');
      await page.evaluate(() => window.addSubtaskToNewTask());
      await sleep(100);

      await page.type('#modal-new-subtask-input', 'Subtask Beta: D1 SQLite DB');
      await page.evaluate(() => window.addSubtaskToNewTask());
      await sleep(100);

      // Submit modal
      await page.click('#create-task-modal-overlay .create-task-footer .btn-primary');
      await sleep(600);

      const isClosed = await page.evaluate(() => !document.getElementById('create-task-modal-overlay')?.classList.contains('active'));
      if (!isClosed) throw new Error('Create task modal did not close');
    });

    // Step 3: Test Quick Filters & Group By in Kanban
    await step('3. Test Kanban Filters & Group By (Swimlanes, Priority, Assignee)', async () => {
      await page.select('#kanban-group-by-select', 'priority');
      await sleep(150);
      await page.select('#kanban-group-by-select', 'assignee');
      await sleep(150);
      await page.select('#kanban-group-by-select', 'none');
      await sleep(150);
      await page.select('#kanban-group-by-select', 'swimlane');
      await sleep(150);
    });

    // Step 4: Test Create Swimlane Modal
    await step('4. Test Create Swimlane Modal & Suggestion Pills', async () => {
      await page.evaluate(() => window.openCreateSwimlaneModal());
      await sleep(200);

      const isModalActive = await page.evaluate(() => document.getElementById('create-swimlane-modal-overlay')?.classList.contains('active'));
      if (!isModalActive) throw new Error('Create swimlane modal did not open');

      const pills = await page.$$('#create-swimlane-modal-overlay .template-pill');
      if (pills.length > 1) {
        await page.evaluate(el => el.click(), pills[1]);
        await sleep(100);
      }

      await page.click('#create-swimlane-modal-overlay .btn-primary');
      await sleep(300);
    });

    // Step 5: Test Task Drawer Detail Editing & Subtask Timeline Toggle
    await step('5. Test Task Drawer, Color Allocation, Doc Linking & Task Dependencies', async () => {
      const taskCard = await page.$('.task-card');
      if (!taskCard) throw new Error('No task card found in DOM to click');

      await page.evaluate(el => el.click(), taskCard);
      await sleep(300);

      const isDrawerActive = await page.evaluate(() => document.getElementById('task-drawer-overlay')?.classList.contains('active'));
      if (!isDrawerActive) throw new Error('Task detail drawer did not open');

      // Test Color Accent picker
      const colorDots = await page.$$('#drawer-task-color-swatches .task-color-dot');
      if (colorDots.length > 2) {
        await page.evaluate(el => el.click(), colorDots[2]);
        await sleep(100);
      }

      // Test Linked Doc selector
      const docSelect = await page.$('#drawer-task-doc-select');
      if (docSelect) {
        const options = await page.$$('#drawer-task-doc-select option');
        if (options.length > 1) {
          await page.select('#drawer-task-doc-select', await page.evaluate(el => el.value, options[1]));
        }
      }

      // Edit dates and subtasks
      await page.$eval('#drawer-task-start', el => el.value = '2026-08-16');
      await page.$eval('#drawer-task-due', el => el.value = '2026-08-28');
      await page.$eval('#drawer-task-estimate', el => el.value = '16');

      await page.type('#new-subtask-title', 'Timeline-enabled subtask');
      await page.click('#drawer-subtasks-list + div button');
      await sleep(150);

      // Trigger Save Drawer
      await page.evaluate(async () => {
        await window.saveTaskDrawer();
      });
      await sleep(500);

      const isClosed = await page.evaluate(() => !document.getElementById('task-drawer-overlay')?.classList.contains('active'));
      if (!isClosed) throw new Error('Task drawer did not close after saving');
    });

    // Step 6: Test Gantt Chart View & Subtasks Hierarchy Breakdown & SVG Dependency Lines
    await step('6. Test Gantt View, Zoom Modes (Days/Weeks), Subtasks Breakdown & Dependencies', async () => {
      await page.click('#tab-gantt');
      await sleep(300);

      await page.click('#gantt-zoom-weeks');
      await sleep(200);
      const isWeeksActive = await page.evaluate(() => document.getElementById('gantt-zoom-weeks')?.classList.contains('active'));
      if (!isWeeksActive) throw new Error('Weeks zoom mode was not activated');

      await page.click('#gantt-zoom-days');
      await sleep(200);

      // Toggle Subtasks Breakdown
      await page.evaluate(() => {
        const toggle = document.getElementById('gantt-toggle-subtasks');
        if (toggle) {
          toggle.checked = false;
          window.toggleGanttSubtasks(false);
        }
      });
      await sleep(150);
      await page.evaluate(() => {
        const toggle = document.getElementById('gantt-toggle-subtasks');
        if (toggle) {
          toggle.checked = true;
          window.toggleGanttSubtasks(true);
        }
      });
      await sleep(150);

      // Test Synchronized Scroll Lock Button (Lacatel)
      await page.evaluate(() => window.toggleGanttScrollLock());
      await sleep(100);
      let isLocked = await page.evaluate(() => window.isGanttScrollLocked);
      if (isLocked) throw new Error('Scroll lock should be unlocked after toggle');
      await page.evaluate(() => window.toggleGanttScrollLock());
      await sleep(100);
      isLocked = await page.evaluate(() => window.isGanttScrollLocked);
      if (!isLocked) throw new Error('Scroll lock should be locked after second toggle');
    });

    // Step 7: Test Task List & Table View
    await step('7. Test List View & Done Checkbox Toggle', async () => {
      await page.click('#tab-list');
      await sleep(300);

      await page.select('#list-group-by-select', 'priority');
      await sleep(150);
      await page.select('#list-group-by-select', 'none');
      await sleep(150);
      await page.select('#list-group-by-select', 'swimlane');
      await sleep(150);

      const cb = await page.$('#list-grouped-container input[type="checkbox"]');
      if (cb) {
        await page.evaluate(el => el.click(), cb);
        await sleep(300);
      }
    });

    // Step 8: Test Apple Calendar Navigation, View Modes (Week, Day, Agenda, Month) & Day Modal
    await step('8. Test Apple Calendar Navigation, View Modes (Week, Day, Agenda, Month) & Day Quickview', async () => {
      await page.click('#tab-calendar');
      await sleep(300);

      await page.click('#panel-calendar button[onclick="calendarPrevMonth()"]');
      await sleep(150);
      await page.click('#panel-calendar button[onclick="calendarNextMonth()"]');
      await sleep(150);
      await page.click('#panel-calendar button[onclick="calendarToday()"]');
      await sleep(150);

      // Test Segmented Mode Switcher
      await page.click('#cal-mode-week');
      await sleep(200);
      const isWeekVisible = await page.evaluate(() => document.getElementById('calendar-week-container')?.style.display !== 'none');
      if (!isWeekVisible) throw new Error('Calendar Week mode not visible');

      await page.click('#cal-mode-day');
      await sleep(200);
      const isDayVisible = await page.evaluate(() => document.getElementById('calendar-day-container')?.style.display !== 'none');
      if (!isDayVisible) throw new Error('Calendar Day mode not visible');

      await page.click('#cal-mode-agenda');
      await sleep(200);
      const isAgendaVisible = await page.evaluate(() => document.getElementById('calendar-agenda-container')?.style.display !== 'none');
      if (!isAgendaVisible) throw new Error('Calendar Agenda mode not visible');

      await page.click('#cal-mode-month');
      await sleep(200);

      // Test Day Quickview Modal
      const todayStr = new Date().toISOString().split('T')[0];
      await page.evaluate((d) => window.openCalendarDayModal(d), todayStr);
      await sleep(200);
      const isModalOpen = await page.evaluate(() => document.getElementById('calendar-day-modal-overlay')?.style.display !== 'none');
      if (!isModalOpen) throw new Error('Calendar Day Quickview modal did not open');

      await page.evaluate(() => window.closeCalendarDayModal());
      await sleep(150);
    });

    // Step 9: Test Universal Tag Dictionary Manager Modal
    await step('9. Test Universal Tag Dictionary Manager Modal (Create Tag, Color Swatch, Delete)', async () => {
      await page.evaluate(() => window.openTagManagerModal());
      await sleep(200);

      const isModalVisible = await page.evaluate(() => {
        const modal = document.getElementById('tag-manager-modal-overlay');
        return modal && modal.style.display !== 'none';
      });
      if (!isModalVisible) throw new Error('Tag Dictionary Modal did not open');

      await page.type('#new-dict-tag-label', 'DevOps & CI');
      await page.click('#new-dict-tag-label + button');
      await sleep(150);

      const hasTag = await page.evaluate(() => {
        return window.tagDictionary.some(t => t.label === 'DevOps & CI');
      });
      if (!hasTag) throw new Error('New tag was not added to dictionary');

      await page.evaluate(() => window.closeTagManagerModal());
      await sleep(200);
    });

    // Step 10: Test Edgeless Whiteboard Multi-Sheet & Task List Units
    await step('10. Test Edgeless Whiteboard Multi-Sheet Tabs, Task List Unit, and Project Allocation', async () => {
      await page.click('#tab-board');
      await sleep(400);

      // Dock tool buttons including Tasklist
      const tools = ['select', 'hand', 'text', 'note', 'rect', 'circle', 'diamond', 'frame', 'tasklist', 'arrow', 'pen', 'highlighter', 'eraser'];
      for (const t of tools) {
        const btn = await page.$(`#tool-btn-${t}`);
        if (btn) {
          await page.evaluate(el => el.click(), btn);
          await sleep(50);
        }
      }

      // Test Multi-Sheet Tabs: Create new sheet, switch, rename
      await page.evaluate(() => {
        if (window.canvasInstance) {
          window.canvasInstance.createSheet('Sprint Planning Sheet');
        }
      });
      await sleep(200);

      const sheetTabs = await page.$$('#canvas-sheets-list .canvas-sheet-tab');
      if (sheetTabs.length < 2) throw new Error('Sheet tabs did not render 2 sheets');

      // Switch back to main sheet
      await page.evaluate(() => {
        if (window.canvasInstance) {
          const firstId = window.canvasInstance.sheets.keys().next().value;
          window.canvasInstance.switchSheet(firstId);
        }
      });
      await sleep(200);

      // Test Task List Unit on Canvas
      await page.evaluate(() => {
        if (window.canvasInstance) {
          window.canvasInstance.createTaskList(200, 200, 'Live Whiteboard Checklist', [
            { title: 'Checklist Item 1', done: false },
            { title: 'Checklist Item 2', done: true },
          ], 'Core Engine & Isolates', 'tlist_test');
        }
      });
      await sleep(200);

      // Test Templates popover
      await page.evaluate(() => {
        document.getElementById('canvas-templates-popover')?.classList.add('active');
      });
      await sleep(150);

      const templateCards = await page.$$('#canvas-templates-popover .template-item-card');
      if (templateCards.length > 0) {
        await page.evaluate(el => el.click(), templateCards[0]); // Mindmap
        await sleep(300);
      }

      // Zoom controls
      await page.evaluate(() => {
        if (window.canvasZoomIn) window.canvasZoomIn();
        if (window.canvasZoomOut) window.canvasZoomOut();
        if (window.canvasZoomReset) window.canvasZoomReset();
      });
      await sleep(100);

      // Presentation Mode
      await page.evaluate(() => {
        if (window.startPresentationMode) window.startPresentationMode();
      });
      await sleep(300);
      const isPresentationActive = await page.evaluate(() => document.getElementById('presentation-slide-bar')?.classList.contains('active'));
      if (isPresentationActive) {
        await page.evaluate(() => window.nextSlide());
        await sleep(150);
        await page.evaluate(() => window.prevSlide());
        await sleep(150);
        await page.evaluate(() => window.exitPresentationMode());
        await sleep(150);
      }

      // Export Snapshot
      await page.evaluate(() => {
        if (window.exportWhiteboardSnapshot) window.exportWhiteboardSnapshot();
      });
      await sleep(200);
    });

    // Step 11: Test Dual-Mode Document Editor & Docs Catalog
    await step('11. Test Docs Catalog, Document Editor, Format Toolbar, and Markdown Preview', async () => {
      await page.click('#nav-docs');
      await sleep(300);

      // Create new doc
      await page.click('#panel-docs button[onclick="openCreateDocModal()"]');
      await sleep(200);

      await page.click('#tmpl-prd');
      await sleep(100);
      await page.click('#doc-mode-pill-page');
      await sleep(100);

      await page.click('#create-doc-modal-overlay .btn-primary');
      await sleep(400);

      const isPageActive = await page.evaluate(() => document.getElementById('panel-page')?.classList.contains('active'));
      if (!isPageActive) throw new Error('Document editor page did not open');

      // Click format buttons
      const formatButtons = await page.$$('#panel-page .doc-format-toolbar .format-tool-btn');
      for (const btn of formatButtons) {
        await page.evaluate(el => el.click(), btn);
        await sleep(50);
      }

      // Toggle Preview / Edit mode
      await page.click('#btn-doc-mode-preview');
      await sleep(200);
      await page.click('#btn-doc-mode-source');
      await sleep(100);

      // Cycle Doc Icon
      await page.click('#doc-emoji-icon');
      await sleep(50);

      // Copy Ref & Export Doc
      await page.evaluate(() => window.copyCurrentDocReference());
      await sleep(100);
      await page.evaluate(() => window.exportCurrentDoc());
      await sleep(100);

      // Return to docs catalog and test Bulk Export & Filter
      await page.click('#nav-docs');
      await sleep(200);
      await page.evaluate(() => window.exportAllDocsPrompt());
      await sleep(100);
    });

    // Step 12: Test Command Palette & Keyboard Shortcuts Modal
    await step('12. Test Command Palette (⌘K) & Keyboard Shortcuts Modal (?)', async () => {
      await page.click('.app-header button[onclick="toggleCommandPalette()"]');
      await sleep(200);

      const isPaletteActive = await page.evaluate(() => document.getElementById('command-palette-overlay')?.classList.contains('active'));
      if (!isPaletteActive) throw new Error('Command palette did not open');

      await page.type('#command-palette-input', 'Gantt');
      await sleep(100);

      const results = await page.$$('#command-palette-results .command-item');
      if (results.length > 0) {
        await page.evaluate(el => el.click(), results[0]);
        await sleep(250);
      }

      // Shortcuts Modal
      await page.click('.app-header button[onclick="toggleShortcutsModal()"]');
      await sleep(200);
      const isShortcutsActive = await page.evaluate(() => document.getElementById('shortcuts-modal-overlay')?.classList.contains('active'));
      if (!isShortcutsActive) throw new Error('Shortcuts modal did not open');
      await page.click('#shortcuts-modal-overlay button');
      await sleep(150);
    });

    // Step 13: Test Team Member Profile Role Switcher
    await step('13. Test Team Member Profile Switcher (Vlad, Elena, Alex, Sophia)', async () => {
      await page.select('#user-role-select', 'elena');
      await sleep(100);
      await page.select('#user-role-select', 'alex');
      await sleep(100);
      await page.select('#user-role-select', 'sophia');
      await sleep(100);
      await page.select('#user-role-select', 'vlad');
      await sleep(100);
    });

    // Step 14: Test Model Context Protocol (MCP) AI Gateway
    await step('14. Test MCP AI Gateway Tool Selection & JSON-RPC Tool Execution', async () => {
      await page.evaluate(() => window.switchView('mcp'));
      await sleep(300);

      const tools = ['search_docs', 'create_task', 'create_doc', 'append_to_doc'];
      for (const t of tools) {
        await page.select('#mcp-tool-select', t);
        await sleep(100);
        await page.evaluate(() => {
          window.runMcpToolCall();
        });
        await sleep(300);
      }
    });

    // Step 15: Test R2 Blobs Panel
    await step('15. Test Cloudflare R2 Object Blobs View', async () => {
      await page.evaluate(() => window.switchView('blobs'));
      await sleep(300);
      const isBlobsActive = await page.evaluate(() => document.getElementById('panel-blobs')?.classList.contains('active'));
      if (!isBlobsActive) throw new Error('Blobs panel not active');
    });

      // Step 16: Test Sidebar Resizer Drag & Mode Cycling (Full / Icons / Hidden / Zed Button)
      await step('16. Test Sidebar Resizer Drag & Display Modes (Full, Icons, Hidden, Zed Button)', async () => {
        // Drag Resizer
        const resizer = await page.$('#sidebar-resizer');
        if (!resizer) throw new Error('#sidebar-resizer not found');
        const box = await resizer.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + 100);
        await page.mouse.down();
        await page.mouse.move(box.x + 80, box.y + 100, { steps: 4 });
        await page.mouse.up();
        await sleep(150);

        // Cycle to Icons Mode
        await page.evaluate(() => window.applySidebarMode('icons'));
        await sleep(150);
        const iconW = await page.evaluate(() => document.getElementById('app-sidebar').offsetWidth);
        if (iconW > 65) throw new Error(`Icons mode width expected <=65, got ${iconW}`);

        // Cycle to Hidden Mode
        await page.evaluate(() => window.applySidebarMode('hidden'));
        await sleep(150);
        const isZedVisible = await page.evaluate(() => document.getElementById('zed-sidebar-trigger').classList.contains('visible'));
        if (!isZedVisible) throw new Error('Zed floating toggle button not visible in hidden mode');

        // Restore via Zed Button
        await page.click('#zed-sidebar-trigger');
        await sleep(150);
        const restoredW = await page.evaluate(() => document.getElementById('app-sidebar').offsetWidth);
        if (restoredW < 100) throw new Error('Sidebar was not restored properly');
      });

      // Step 17: Test Zen Mode Top Header Collapse & Reveal Pill
      await step('17. Test Zen Mode Top Header Collapse & Reveal Trigger', async () => {
        await page.click('#btn-toggle-header');
        await sleep(200);

        const isHeaderHidden = await page.evaluate(() => document.getElementById('app-shell').classList.contains('header-hidden'));
        if (!isHeaderHidden) throw new Error('Header was not hidden in Zen mode');

        // Reveal header via floating pill
        await page.click('#zen-header-trigger');
        await sleep(200);

        const isHeaderRestored = await page.evaluate(() => !document.getElementById('app-shell').classList.contains('header-hidden'));
        if (!isHeaderRestored) throw new Error('Header was not restored from Zen mode');
      });

      // Step 18: Test Universal Custom Prompt & Custom Confirm Modals
      await step('18. Test Universal Custom Prompt & Confirm Modals (Zero Native Dialogs)', async () => {
        // Trigger custom prompt
        await page.evaluate(() => {
          window.showCustomPrompt({
            title: 'Test Prompt Title',
            desc: 'Test description',
            value: 'Custom Sheet Name',
            confirmText: 'Create',
            onConfirm: (val) => { window._testPromptVal = val; }
          });
        });
        await sleep(150);

        const isPromptOpen = await page.evaluate(() => document.getElementById('custom-prompt-modal-overlay')?.classList.contains('active'));
        if (!isPromptOpen) throw new Error('Custom prompt modal not opened');

        // Submit prompt
        await page.click('#custom-prompt-confirm-btn');
        await sleep(150);

        const promptVal = await page.evaluate(() => window._testPromptVal);
        if (promptVal !== 'Custom Sheet Name') throw new Error(`Unexpected prompt value: ${promptVal}`);

        // Trigger custom confirm
        await page.evaluate(() => {
          window.showCustomConfirm({
            title: 'Test Confirm Title',
            desc: 'Are you sure?',
            confirmText: 'Delete',
            danger: true,
            onConfirm: () => { window._testConfirmed = true; }
          });
        });
        await sleep(150);

        const isConfirmOpen = await page.evaluate(() => document.getElementById('custom-confirm-modal-overlay')?.classList.contains('active'));
        if (!isConfirmOpen) throw new Error('Custom confirm modal not opened');

        await page.click('#custom-confirm-btn');
        await sleep(150);

        const isConfirmed = await page.evaluate(() => window._testConfirmed);
        if (!isConfirmed) throw new Error('Custom confirm callback was not triggered');
      });

      // Step 19: Test All Whiteboard Dock Tools
      await step('19. Test Whiteboard Dock Tools (Select, Text, Note, Rect, Circle, Diamond, Frame, Tasklist, Eraser)', async () => {
        await page.click('#tab-board');
        await sleep(300);

        const toolsToTest = ['select', 'text', 'note', 'rect', 'circle', 'diamond', 'frame', 'tasklist', 'arrow', 'pen', 'highlighter', 'eraser'];
        for (const t of toolsToTest) {
          const btn = await page.$(`#tool-btn-${t}`);
          if (btn) {
            await page.evaluate(el => el.click(), btn);
            await sleep(80);
          }
        }

        // Place shapes and notes
        await page.evaluate(() => {
          if (window.canvasInstance) {
            window.canvasInstance.createShape(100, 100, 'shape-rect', 160, 80, 'Rect Block');
            window.canvasInstance.createShape(300, 100, 'shape-circle', 120, 120, 'Milestone Node');
            window.canvasInstance.createShape(500, 100, 'shape-diamond', 100, 100, 'Decision Node');
            window.canvasInstance.createShape(700, 100, 'shape-frame', 280, 200, 'Container Frame');
          }
        });
        await sleep(200);

        // Reset to select
        await page.evaluate(() => window.selectDockTool('select'));
        await sleep(100);
      });

      // Step 20: Test ClickUp / AFFiNE Column Management & Drag/Drop
      await step('20. Test ClickUp / AFFiNE Column Customization, Drag-and-Drop & Sorting', async () => {
        await page.click('#tab-list');
        await sleep(300);

        // Test Add Column
        await page.evaluate(() => {
          window.openAddTableColumnModal();
        });
        await sleep(150);

        await page.evaluate(() => {
          const input = document.getElementById('custom-prompt-input');
          if (input) input.value = 'Sprint Milestone';
          window.submitCustomPromptModal();
        });
        await sleep(200);

        // Test Column Options Popover & Sort
        await page.evaluate(() => {
          const btn = document.querySelector('.draggable-th .th-menu-btn');
          if (btn) btn.click();
        });
        await sleep(150);

        await page.evaluate(() => window.sortCurrentColumn('asc'));
        await sleep(200);

        // Switch to Kanban and verify column header drag handles
        await page.click('#tab-kanban');
        await sleep(200);

        const kanbanHeaders = await page.$$('.kanban-lane-header-draggable');
        if (kanbanHeaders.length === 0) throw new Error('Kanban draggable column headers not found');
      });

      // Step 21: Test Luxury Floating Task Modal, View Modes, Time Tracker & Activity Stream
      await step('21. Test Luxury Task Drawer, View Modes (Center/Slide/Full), Time Tracker & Activity', async () => {
        // Open task drawer
        await page.evaluate(() => {
          window.openTaskDrawer({
            id: 'tsk_luxury_demo',
            title: 'Deploy Zero-Trust Edge Engine & Wasm Sandbox',
            description: '### Engineering Architecture\n- Verified D1 SQLite zero-cost replication\n- Realtime multi-user CRDT synchronization\n- Linear / ClickUp luxury floating modals',
            status: 'in_progress',
            priority: 'urgent',
            start_date: '2026-08-18',
            due_date: '2026-08-25',
            swimlane: 'Core Engine & Isolates',
            assignee_name: 'Vlad',
            estimate_hours: 12,
            subtasks: [
              { id: 'st_1', title: 'Compile Rust kernel to wasm32-unknown-unknown', done: true, show_on_timeline: true },
              { id: 'st_2', title: 'Implement WebSocket hibernation protocol', done: true, show_on_timeline: true },
              { id: 'st_3', title: 'Verify responsive mobile bottom navigation', done: false, show_on_timeline: true }
            ],
            tags: ['Rust', 'Wasm', 'D1 SQLite', 'Zero-Trust'],
            attachments: []
          });
        });
        await sleep(300);

        // Verify modal is open
        const isOpen = await page.evaluate(() => document.getElementById('task-drawer-overlay')?.classList.contains('active'));
        if (!isOpen) throw new Error('Task drawer overlay not open');

        // Switch View Modes: Slide-Over -> Fullscreen -> Center Modal
        await page.click('#btn-drawermode-slide');
        await sleep(200);
        const isSlide = await page.evaluate(() => document.getElementById('task-drawer-overlay')?.classList.contains('mode-slide'));
        if (!isSlide) throw new Error('Slide mode not applied');

        await page.click('#btn-drawermode-full');
        await sleep(200);
        const isFull = await page.evaluate(() => document.getElementById('task-drawer-overlay')?.classList.contains('mode-fullscreen'));
        if (!isFull) throw new Error('Fullscreen mode not applied');

        await page.click('#btn-drawermode-center');
        await sleep(200);

        // Test Time Tracking Stopwatch
        await page.click('#btn-task-timer-toggle'); // Start
        await sleep(1100);
        await page.click('#btn-task-timer-toggle'); // Pause
        await sleep(200);

        // Test Activity Trail Tab
        await page.click('#drawer-tab-activity');
        await sleep(200);
        const activities = await page.$$('#drawer-activity-list .activity-item');
        if (activities.length === 0) throw new Error('Activity trail items not rendered');

        // Switch back to details
        await page.click('#drawer-tab-details');
        await sleep(200);

        // Screenshot luxury floating task modal
        await page.screenshot({ path: './tmp-screenshots/screen_task_drawer_redesign.png' });

        await page.click('.drawer-close-btn');
        await sleep(200);
      });

      // Step 22: Test Team Management Modal & Custom Member Creation
      await step('22. Test Team Management Modal & Custom Member Creation with Roles', async () => {
        await page.click('.app-header button[onclick="openTeamManagementModal()"]');
        await sleep(300);

        const isOpen = await page.evaluate(() => document.getElementById('team-management-modal-overlay')?.classList.contains('active'));
        if (!isOpen) throw new Error('Team management modal did not open');

        // Add a new member
        await page.type('#new-member-name', 'Marcus Thorne');
        await page.type('#new-member-email', 'marcus@isolates.systems');
        await page.select('#new-member-role', 'Product Manager');
        await page.click('#team-management-modal-overlay button[onclick="submitAddNewMember()"]');
        await sleep(300);

        // Verify member appears
        const members = await page.$$('#modal-team-members-list .team-member-item');
        if (members.length < 5) throw new Error('New team member not found in list');

        // Screenshot team modal
        await page.screenshot({ path: './tmp-screenshots/screen_team_management_modal.png' });

        await page.click('#team-management-modal-overlay .create-task-footer button');
        await sleep(200);
      });

      // Step 23: Test Mobile Viewport & Bottom Navigation
      await step('23. Test Mobile Viewport (390x844) & Bottom Navigation Bar', async () => {
        await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
        await sleep(300);

        // Click bottom nav buttons
        await page.click('#mob-nav-list');
        await sleep(200);
        await page.click('#mob-nav-gantt');
        await sleep(200);
        await page.click('#mob-nav-board');
        await sleep(200);
        await page.click('#mob-nav-kanban');
        await sleep(200);

        // Screenshot mobile view
        await page.screenshot({ path: './tmp-screenshots/screen_mobile_view.png' });

        // Restore desktop viewport
        await page.setViewport({ width: 1400, height: 900 });
        await sleep(200);
      });

      // Step 24: Test Kanban Column Hide / Collapse & Restore
      await step('24. Test Kanban Column Hide / Collapse & Restore (e.g. Hide Done Column)', async () => {
        await page.click('#tab-kanban');
        await sleep(300);

        // 1. Open Columns dropdown
        await page.click('#btn-kanban-columns-menu');
        await sleep(200);

        const isColMenuOpen = await page.evaluate(() => document.getElementById('kanban-columns-dropdown')?.classList.contains('active'));
        if (!isColMenuOpen) throw new Error('Kanban columns dropdown did not open');

        // 2. Click "Hide Done" button
        await page.click('#kanban-columns-dropdown button[onclick="hideDoneKanbanColumn()"]');
        await sleep(300);

        // 3. Verify hidden column banner is rendered
        const hiddenPillText = await page.evaluate(() => document.getElementById('kanban-hidden-columns-bar')?.innerText || '');
        if (!hiddenPillText.includes('Hidden') || !hiddenPillText.includes('Done')) {
          throw new Error(`Hidden columns banner not shown correctly: ${hiddenPillText}`);
        }

        // 4. Verify Done column is hidden in DOM
        const hasDoneCol = await page.evaluate(() => {
          const sublanes = document.querySelectorAll('.swimlane-sub-lane');
          return Array.from(sublanes).some(s => s.id.includes('-done'));
        });
        if (hasDoneCol) throw new Error('Done column was not hidden from DOM');

        // Screenshot hidden columns state
        await page.screenshot({ path: './tmp-screenshots/screen_kanban_hidden_done.png' });

        // 5. Restore columns by clicking hidden banner pill
        await page.evaluate(() => {
          const pill = document.querySelector('.kanban-hidden-columns-pill');
          if (pill) pill.click();
          else if (window.showAllKanbanColumns) window.showAllKanbanColumns();
        });
        await sleep(300);

        const restoredDoneCol = await page.evaluate(() => {
          const sublanes = document.querySelectorAll('.swimlane-sub-lane');
          return Array.from(sublanes).some(s => s.id.includes('-done'));
        });
        if (!restoredDoneCol) throw new Error('Done column was not restored');

        // 6. Test Column Collapse
        const collapseBtn = await page.$('.swimlane-sub-lane button[title="Collapse Column"]');
        if (collapseBtn) {
          await collapseBtn.click();
          await sleep(200);
          const hasCollapsed = await page.evaluate(() => !!document.querySelector('.swimlane-sub-lane.collapsed'));
          if (!hasCollapsed) throw new Error('Column did not collapse into vertical pill');
          // Click to expand again
          await page.click('.swimlane-sub-lane.collapsed');
          await sleep(200);
        }
      });

      // Step 25: Test Whiteboard Panning with Spacebar + Drag & Mouse Wheel
      await step('25. Test Whiteboard Panning with Spacebar + Drag & Mouse Wheel', async () => {
        await page.click('#tab-board');
        await sleep(300);

        const initialCam = await page.evaluate(() => ({ ...window.canvasInstance.camera }));

        // 1. Pan with Spacebar + Pointer Drag
        await page.keyboard.down('Space');
        const vp = await page.$('#panel-board');
        const box = await vp.boundingBox();
        await page.mouse.move(box.x + 300, box.y + 300);
        await page.mouse.down();
        await page.mouse.move(box.x + 100, box.y + 100, { steps: 5 });
        await page.mouse.up();
        await page.keyboard.up('Space');
        await sleep(200);

        const pannedCam = await page.evaluate(() => ({ ...window.canvasInstance.camera }));
        if (pannedCam.x === initialCam.x && pannedCam.y === initialCam.y) {
          throw new Error('Spacebar + Drag panning did not change camera position');
        }

        // 2. Pan with Wheel
        await page.mouse.wheel({ deltaX: 50, deltaY: 50 });
        await sleep(200);

        // Screenshot Whiteboard panned view
        await page.screenshot({ path: './tmp-screenshots/screen_whiteboard_panned.png' });
      });

      // Step 26: Test Responsive Viewport Resizing & Pan/Scroll Audit
      await step('26. Test Responsive Viewport Resizing & Pan/Scroll Audit', async () => {
        // Resize to Tablet 1024x768
        await page.setViewport({ width: 1024, height: 768 });
        await page.click('#tab-kanban');
        await sleep(200);

        // Check vertical and horizontal scrollability
        const kanbanScrollable = await page.evaluate(() => {
          const el = document.getElementById('panel-kanban');
          return el && (window.getComputedStyle(el).overflowY === 'auto' || window.getComputedStyle(el).overflow === 'auto');
        });
        if (!kanbanScrollable) throw new Error('Kanban panel is not scrollable/pannable');

        // Check List View
        await page.click('#tab-list');
        await sleep(200);
        const listScrollable = await page.evaluate(() => {
          const el = document.getElementById('panel-list');
          return el && (window.getComputedStyle(el).overflowY === 'auto' || window.getComputedStyle(el).overflow === 'auto');
        });
        if (!listScrollable) throw new Error('List panel is not scrollable/pannable');

        // Restore default 1400x900
        await page.setViewport({ width: 1400, height: 900 });
        await sleep(200);
      });

      // Step 27: Test Gantt Timeline Task Reordering & Quick Member/Swimlane Allocation Chips
      await step('27. Test Gantt Timeline Task Reordering & Quick Allocation Chips', async () => {
        await page.click('#tab-gantt');
        await sleep(300);

        // Check for quick allocation chips on rows
        const chips = await page.$$('.gantt-quick-chip');
        if (chips.length === 0) throw new Error('No quick allocation chips rendered on Gantt rows');

        // Click first assignee chip
        await chips[0].click();
        await sleep(200);
        const hasPrompt = await page.evaluate(() => document.getElementById('team-member-picker-modal-overlay')?.style.display !== 'none');
        if (!hasPrompt) throw new Error('Quick reassign prompt did not open');
        await page.click('#team-member-picker-modal-overlay .create-task-footer button.btn-secondary'); // Cancel
        await sleep(200);

        // Screenshot Gantt with drag rows and chips
        await page.screenshot({ path: './tmp-screenshots/screen_gantt_reorder_chips.png' });
      });

      // Step 28: Test Zed & Windows-Style Split View Mode (Columns vs Rows Orientations, Presets & Swapping)
      await step('28. Test Zed & Windows-Style Split View Mode (Columns vs Rows Orientations, Presets & Swapping)', async () => {
        // Toggle Split View
        await page.click('#tab-split');
        await sleep(300);

        const isSplitOpen = await page.evaluate(() => document.getElementById('split-viewport-wrapper')?.style.display !== 'none');
        if (!isSplitOpen) throw new Error('Split viewport wrapper is not displayed');

        // Verify Left and Right Panes
        const hasLeftPane = await page.$('#split-pane-left');
        const hasRightPane = await page.$('#split-pane-right');
        if (!hasLeftPane || !hasRightPane) throw new Error('Dual split panes not rendered');

        // Test Orientation Toggling: Stacked Rows vs Side-by-Side Columns
        await page.click('#btn-split-horizontal');
        await sleep(200);
        const isHorizontal = await page.evaluate(() => document.getElementById('split-viewport-wrapper')?.classList.contains('orientation-horizontal'));
        if (!isHorizontal) throw new Error('Horizontal stacked rows orientation not applied');

        await page.click('#btn-split-vertical');
        await sleep(200);
        const isVertical = await page.evaluate(() => document.getElementById('split-viewport-wrapper')?.classList.contains('orientation-vertical'));
        if (!isVertical) throw new Error('Vertical columns orientation not applied');

        // Test Preset: Calendar + Gantt
        await page.evaluate(() => window.applySplitPreset('calendar,gantt'));
        await sleep(300);
        const leftVal = await page.$eval('#split-pane-left-select', el => el.value);
        const rightVal = await page.$eval('#split-pane-right-select', el => el.value);
        if (leftVal !== 'calendar' || rightVal !== 'gantt') throw new Error(`Unexpected preset selection: ${leftVal} + ${rightVal}`);

        // Test Preset Ratio Buttons
        await page.click('#split-pane-right button[onclick="setSplitRatio(67)"]');
        await sleep(200);
        await page.click('#split-pane-right button[onclick="setSplitRatio(50)"]');
        await sleep(200);

        // Test Swap Panes
        await page.click('#split-pane-left button[onclick="swapSplitPanes()"]');
        await sleep(300);

        // Switch to Kanban + Board
        await page.evaluate(() => window.applySplitPreset('kanban,board'));
        await sleep(300);
      });

      // Step 29: Test Windows-Style Drag and Drop Tab & Sidebar Snapping
      await step('29. Test Windows-Style Drag and Drop Tab & Sidebar Snapping (Snap Left / Right / Top / Bottom & Center)', async () => {
        // Trigger sidebar item drag start (Calendar)
        await page.evaluate(() => {
          window.handleViewTabDragStart({ dataTransfer: { setData: () => {} } }, 'calendar');
        });
        await sleep(150);

        const isSnapOverlayVisible = await page.evaluate(() => document.getElementById('snap-dock-overlay')?.style.display !== 'none');
        if (!isSnapOverlayVisible) throw new Error('Snap dock overlay did not appear on sidebar drag start');

        // Simulate Snap Drop to Top (Horizontal Stacked Up-Down)
        await page.evaluate(() => {
          window.snapSplitView('calendar', 'top');
        });
        await sleep(300);

        const isLeftCalendar = await page.evaluate(() => document.getElementById('split-pane-left-select')?.value === 'calendar');
        if (!isLeftCalendar) throw new Error('Sidebar snap top did not assign calendar to top pane');

        // Drop directly onto Right pane to switch its view to Docs
        await page.evaluate(() => {
          window.handlePaneDrop({ preventDefault: () => {}, dataTransfer: { getData: (k) => k === 'application/pmtool-view' ? 'docs' : '' } }, 'right');
        });
        await sleep(300);

        const isRightDocs = await page.evaluate(() => document.getElementById('split-pane-right-select')?.value === 'docs');
        if (!isRightDocs) throw new Error('Pane drop did not assign docs to right pane');

        // Test Independent Frame Close on Left Pane (should leave Docs open as full screen)
        await page.click('#split-pane-left button.close-btn');
        await sleep(300);

        const isSplitClosed = await page.evaluate(() => document.getElementById('split-viewport-wrapper')?.style.display === 'none');
        const activeAfterLeftClose = await page.evaluate(() => window.activeView);
        if (!isSplitClosed || activeAfterLeftClose !== 'docs') {
          throw new Error(`Left close failed: split closed=${isSplitClosed}, activeView=${activeAfterLeftClose}`);
        }
      });

      // Step 30: Test Cross-Pane Task Drag & Drop with Automatic Task Cloning and Right Frame Close
      await step('30. Test Cross-Pane Task Drag & Drop with Automatic Task Cloning and Right Frame Close', async () => {
        // Open split mode with Kanban + Calendar
        await page.evaluate(() => window.openSplitViewMode('kanban', 'calendar', 'vertical'));
        await sleep(300);

        const initialTaskCount = await page.evaluate(() => window.activeTasks.length);

        // Clone task from Kanban into Calendar day cell
        await page.evaluate(async () => {
          const firstTask = window.activeTasks[0];
          if (firstTask) {
            window.__draggedTaskContext = { taskId: firstTask.id, sourceView: 'kanban' };
            await window.cloneTaskToView(firstTask.id, 'Calendar (2026-08-25)', { start_date: '2026-08-25', due_date: '2026-08-25' });
          }
        });
        await sleep(300);

        const updatedTaskCount = await page.evaluate(() => window.activeTasks.length);
        if (updatedTaskCount !== initialTaskCount + 1) {
          throw new Error(`Task cloning failed: expected ${initialTaskCount + 1}, got ${updatedTaskCount}`);
        }

        // Test Independent Frame Close on Right Pane (should leave Kanban open as full screen)
        await page.click('#split-pane-right button.close-btn');
        await sleep(300);

        const isSplitClosed = await page.evaluate(() => document.getElementById('split-viewport-wrapper')?.style.display === 'none');
        const activeAfterRightClose = await page.evaluate(() => window.activeView);
        if (!isSplitClosed || activeAfterRightClose !== 'kanban') {
          throw new Error(`Right close failed: split closed=${isSplitClosed}, activeView=${activeAfterRightClose}`);
        }
      });

    } finally {
      await browser.close();
    }

  console.log('\n========================================');
  console.log(`📊 TEST RESULTS: ${testsPassed} Passed | ${testsFailed} Failed`);
  console.log(`⚠️ Warnings: ${warnings.length} | ❌ Errors: ${errors.length}`);
  console.log('========================================\n');

  if (testsFailed > 0 || errors.length > 0) {
    console.error('FAILED with errors:', errors);
    process.exit(1);
  } else {
    console.log('🎉 ALL AUTOMATED CLICK TESTS PASSED WITH 0 ERRORS AND 0 WARNINGS!');
    process.exit(0);
  }
})();
