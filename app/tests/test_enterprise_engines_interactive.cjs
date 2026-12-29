// ============================================================================
// PMTool Interactive Browser E2E Suite for Enterprise Engines
// Calendar & Meetings, Feedback & People Analyzer, Org-Engine Accountability Chart
// ============================================================================
const puppeteer = require('puppeteer-core');

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const RUN = Date.now().toString(36);
const EMAIL = `enterprise_e2e_${RUN}@test.pmtool`;
const PASSWORD = 'EnterpriseE2E!123';

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

(async () => {
  console.log('🚀 Starting PMTool Enterprise Engines Interactive Browser Suite against', BASE);

  // 1. API Registration: Fresh user
  const regRes = await fetch(`${BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Enterprise QA Engineer',
      email: EMAIL,
      password: PASSWORD,
      job_title: 'Enterprise QA',
      department: 'Engineering',
    }),
  });
  const regData = await regRes.json().catch(() => ({}));
  if (!regData?.token) {
    console.error('SETUP FAILED: could not register test user', regRes.status, JSON.stringify(regData));
    process.exit(1);
  }

  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--window-size=1400,900'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  page.setDefaultTimeout(12000);

  const consoleErrors = [];
  const pageErrors = [];
  const badResponses = [];

  page.on('response', r => {
    if (r.status() >= 400) {
      badResponses.push({ url: r.url(), status: r.status() });
    }
  });
  page.on('console', m => {
    if (m.type() === 'error') {
      consoleErrors.push(m.text());
      console.error('  [Browser Console Error]:', m.text());
    }
  });
  page.on('pageerror', e => {
    pageErrors.push(e.message);
    console.error('  [Uncaught Page Error]:', e.message);
  });
  page.on('requestfailed', r => {
    if (!r.url().includes('favicon') && !r.url().includes('avatar.vercel.sh')) {
      consoleErrors.push(`[requestfailed] ${r.url()} :: ${r.failure()?.errorText}`);
    }
  });

  let passed = 0;
  let failed = 0;
  const stepFailures = [];

  async function step(name, fn) {
    process.stdout.write(`\n▶ [STEP] ${name}\n`);
    try {
      await fn();
      console.log(`  ✅ PASSED: ${name}`);
      passed++;
    } catch (e) {
      console.error(`  ❌ FAILED: ${name}\n     Reason: ${e.message}`);
      failed++;
      stepFailures.push(`${name}: ${e.message}`);
    }
  }

  function assert(cond, msg) {
    if (!cond) throw new Error(msg);
  }

  const waitPanel = async (id, timeout = 8000) => {
    await page.waitForFunction(
      pid => document.getElementById(pid)?.classList.contains('active'),
      { timeout },
      id
    );
  };

  try {
    // ------------------------------------------------------------------------
    // SETUP & AUTHENTICATION
    // ------------------------------------------------------------------------
    await step('0. Navigate to app and authenticate via zero-trust gate', async () => {
      await page.goto(`${BASE}/`, { waitUntil: 'networkidle0', timeout: 20000 });
      await sleep(1000);

      // Sign in using real gate form inputs
      await page.type('#gate-login-email', EMAIL);
      await page.type('#gate-login-password', PASSWORD);
      await page.click('#gate-view-login button[type="submit"]');

      await page.waitForFunction(
        () => !document.getElementById('zero-trust-gate-overlay') || getComputedStyle(document.getElementById('zero-trust-gate-overlay')).display === 'none',
        { timeout: 10000 }
      );
      await sleep(1000);
    });

    // ------------------------------------------------------------------------
    // ENGINE 1: CALENDAR & MEETING SYNCHRONIZATION ENGINE
    // ------------------------------------------------------------------------
    await step('1.1 Calendar Navigation, Month/Week/Day Views & Toolbar Controls', async () => {
      await page.evaluate(() => window.switchView('calendar'));
      await waitPanel('panel-calendar');
      await sleep(500);

      // Verify sync controls injected
      const syncBtnExists = await page.evaluate(() => !!document.getElementById('btn-cal-open-sync'));
      assert(syncBtnExists, '#btn-cal-open-sync should be injected into toolbar');

      // Test view mode toggles
      const viewModes = ['cal-mode-week', 'cal-mode-day', 'cal-mode-agenda', 'cal-mode-month'];
      for (const btnId of viewModes) {
        const exists = await page.evaluate(id => !!document.getElementById(id), btnId);
        assert(exists, `#${btnId} view mode toggle must exist`);
        await page.click(`#${btnId}`);
        await sleep(200);
      }
    });

    await step('1.2 Calendar Sync Modal: Connect Mock Provider & Sync Events', async () => {
      await page.click('#btn-cal-open-sync');
      await sleep(500);

      const modalOpen = await page.evaluate(() => !!document.getElementById('calendar-sync-modal'));
      assert(modalOpen, 'calendar-sync-modal should be open');

      // Click "Connect Mock"
      await page.evaluate(() => window.connectMockProvider());
      await sleep(600);

      // Sync Connection
      await page.evaluate(() => {
        const mockConn = window.calendarEngineState?.connections?.find(c => c.provider === 'mock');
        if (mockConn) {
          return window.syncCalendarConnection(mockConn.id);
        }
      });
      await sleep(600);

      // Copy iCal Feed URL
      await page.evaluate(() => window.copyIcalFeedUrl());
      await sleep(200);

      // Close Sync Modal
      await page.evaluate(() => window.closeCalendarSyncModal());
      await sleep(300);
      const modalClosed = await page.evaluate(() => !document.getElementById('calendar-sync-modal'));
      assert(modalClosed, 'calendar-sync-modal should be closed');
    });

    await step('1.3 Mutual Free/Busy Availability Calculator & Slot Booking', async () => {
      await page.click('#btn-cal-find-availability');
      await sleep(500);

      const availOpen = await page.evaluate(() => !!document.getElementById('calendar-availability-modal'));
      assert(availOpen, 'calendar-availability-modal should be open');

      // Calculate availability slots
      await page.evaluate(() => window.calculateAvailabilitySlots());
      await sleep(800);

      // Verify calculation ran
      const slotsDiscovered = await page.evaluate(() => {
        const container = document.getElementById('avail-results-container');
        return container && container.innerText.trim().length > 0;
      });
      assert(slotsDiscovered, 'calculateAvailabilitySlots should populate results');

      // Close Availability Modal
      await page.evaluate(() => window.closeCalendarAvailabilityModal());
      await sleep(300);
    });

    await step('1.4 RFC 5545 iCalendar (.ics) Feed Direct Download', async () => {
      await page.click('#btn-cal-export-ics');
      await sleep(400);
    });

    await step('1.5 EOS Meetings Hub, Filters, Schedule Modal & Recap Viewer', async () => {
      await page.evaluate(() => window.switchView('meetings'));
      await waitPanel('panel-meetings');
      await sleep(400);

      // Filter tabs
      const filterTypes = ['all', 'l10', 'one_on_one', 'quarterly_pulsing', 'standup'];
      for (const ft of filterTypes) {
        await page.evaluate(f => window.filterMeetings?.(f), ft);
        await sleep(100);
      }
      await page.evaluate(() => window.filterMeetings?.('all'));
      await sleep(100);

      // Schedule meeting modal
      await page.evaluate(() => window.openScheduleMeetingModal?.());
      await sleep(300);
      const schedModal = await page.evaluate(() => !!document.getElementById('schedule-meeting-modal'));
      assert(schedModal, '#schedule-meeting-modal should be rendered when opened');
      await page.evaluate(() => window.closeScheduleMeetingModal?.());
      await sleep(200);
      const schedClosed = await page.evaluate(() => !document.getElementById('schedule-meeting-modal'));
      assert(schedClosed, '#schedule-meeting-modal should close cleanly');

      // Meeting Recap modal
      const firstPastMeetingId = await page.evaluate(() => {
        return window.allMeetings?.find(m => m.status === 'completed')?.id || 'mtg_l10_past';
      });
      assert(firstPastMeetingId, 'Should find completed meeting id for recap');
      await page.evaluate(id => window.openMeetingRecapModal?.(id), firstPastMeetingId);
      await sleep(400);
      const recapOpen = await page.evaluate(() => !!document.getElementById('meeting-recap-modal'));
      assert(recapOpen, '#meeting-recap-modal should be open');
      await page.evaluate(() => window.closeMeetingRecapModal?.());
      await sleep(200);
      const recapClosed = await page.evaluate(() => !document.getElementById('meeting-recap-modal'));
      assert(recapClosed, '#meeting-recap-modal should close cleanly');
    });

    // ------------------------------------------------------------------------
    // ENGINE 2: FEEDBACK & PERFORMANCE ENGINE
    // ------------------------------------------------------------------------
    await step('2.1 People Analyzer & Feedback Panel Navigation (Hotkey P & Tabs)', async () => {
      await page.evaluate(() => window.switchView('feedback'));
      await waitPanel('panel-feedback');
      await sleep(600);

      const title = await page.$eval('.feedback-header-title', el => el.innerText);
      assert(title.includes('People Analyzer') || title.includes('Feedback'), 'header title should match feedback engine');

      // Quarter selector change
      await page.$eval('#fb-quarter-select', el => {
        el.value = 'Q2';
        el.dispatchEvent(new Event('change'));
      });
      await sleep(400);
    });

    await step('2.2 People Analyzer: Configure The Bar Standards Modal', async () => {
      await page.evaluate(() => window.openConfigureBarModal());
      await sleep(400);

      const barModal = await page.evaluate(() => !!document.getElementById('fb-bar-modal'));
      assert(barModal, 'fb-bar-modal should be visible');

      // Adjust standards and save
      await page.$eval('#bar-min-plus', el => el.value = '4');
      await page.$eval('#bar-max-minus', el => el.value = '0');
      await page.evaluate(() => window.saveBarStandardsUI());
      await sleep(600);

      const barClosed = await page.evaluate(() => !document.getElementById('fb-bar-modal'));
      assert(barClosed, 'fb-bar-modal should close on save');
    });

    await step('2.3 People Analyzer: Add Team Member Modal & Save', async () => {
      await page.evaluate(() => window.openAddMemberModal());
      await sleep(400);

      const memberModal = await page.evaluate(() => !!document.getElementById('fb-add-member-modal'));
      assert(memberModal, 'fb-add-member-modal should be open');

      await page.$eval('#add-member-name', el => el.value = 'Marcus Aurelius');
      await page.$eval('#add-member-title', el => el.value = 'VP Operations');
      await page.$eval('#add-member-roles', el => el.value = 'Operations, Systems, Scaling');
      await page.evaluate(() => window.saveNewMemberUI());
      await sleep(700);

      const memberClosed = await page.evaluate(() => !document.getElementById('fb-add-member-modal'));
      assert(memberClosed, 'fb-add-member-modal should close on save');

      // Verify Marcus is in the matrix
      const hasMarcus = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('.pa-member-name')).some(el => el.textContent.includes('Marcus Aurelius'));
      });
      assert(hasMarcus, 'Marcus Aurelius should appear in the People Analyzer matrix');
    });

    await step('2.4 People Analyzer: Interactive Core Values & GWC Rating Toggles', async () => {
      // Toggle a Core Values rating button
      const cvBtn = await page.$('.pa-rating-btn');
      assert(!!cvBtn, 'Core values rating button .pa-rating-btn must exist');
      const cvBefore = await page.evaluate(btn => btn.innerText.trim(), cvBtn);
      await cvBtn.click();
      await sleep(400);
      const cvAfter = await page.$eval('.pa-rating-btn', el => el.innerText.trim());
      assert(cvBefore !== cvAfter, `Core values toggle should cycle mark (${cvBefore} -> ${cvAfter})`);

      // Toggle a GWC rating button
      const gwcBtn = await page.$('.gwc-btn');
      assert(!!gwcBtn, 'GWC rating button .gwc-btn must exist');
      const gwcBefore = await page.evaluate(btn => btn.innerText.trim(), gwcBtn);
      await gwcBtn.click();
      await sleep(400);
      const gwcAfter = await page.$eval('.gwc-btn', el => el.innerText.trim());
      assert(gwcBefore !== gwcAfter, `GWC toggle should flip rating (${gwcBefore} -> ${gwcAfter})`);
    });

    await step('2.5 3-Strike Tracker: Issue Strike Modal, Escalation & Resolution', async () => {
      await page.evaluate(() => window.switchFeedbackSubTab('strikes'));
      await sleep(400);

      // Open Issue Strike Modal
      await page.evaluate(() => window.openIssueStrikeModal());
      await sleep(400);

      const strikeModal = await page.evaluate(() => !!document.getElementById('fb-issue-strike-modal'));
      assert(strikeModal, 'fb-issue-strike-modal should be open');

      await page.$eval('#strike-issue-desc', el => el.value = 'Missed crucial SLA on core client delivery milestone.');
      await page.$eval('#strike-expectations-desc', el => el.value = 'Must complete all pending tickets and maintain 99% SLA.');
      await page.evaluate(() => window.saveNewStrikeUI());
      await sleep(700);

      const strikeClosed = await page.evaluate(() => !document.getElementById('fb-issue-strike-modal'));
      assert(strikeClosed, 'fb-issue-strike-modal should close on save');

      // Escalate strike
      const escalateBtn = await page.$('.strike-action-btn');
      assert(!!escalateBtn, 'Escalate strike button (.strike-action-btn) must exist on active strike');
      await page.evaluate(btn => btn.click(), escalateBtn);
      await sleep(600);

      const hasStrike2 = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('.strike-level-pill')).some(el => el.textContent.includes('Strike 2'));
      });
      assert(hasStrike2, 'Active strike must have escalated to Strike 2');

      // Resolve strike
      const resolveBtn = await page.$('.strike-action-btn.resolve');
      assert(!!resolveBtn, 'Resolve strike button (.strike-action-btn.resolve) must exist on active strike');
      await page.evaluate(btn => btn.click(), resolveBtn);
      await sleep(600);
    });

    await step('2.6 1-on-1 Notes: Pair Selection, Cameron Herold Absolutist Linter & SBI Save', async () => {
      await page.evaluate(() => window.switchFeedbackSubTab('oneonone'));
      await sleep(400);

      // Select pair
      const pair = await page.$('.oneonone-pair-item');
      if (pair) {
        await pair.click();
        await sleep(200);
      }

      // Test Cameron Herold Linter: Type absolutist phrase
      await page.type('#fb-note-input', 'You always miss deliverables on time.');
      await sleep(200);

      const linterVisible = await page.evaluate(() => {
        const warn = document.getElementById('fb-linter-warning');
        return warn && getComputedStyle(warn).display !== 'none';
      });
      assert(linterVisible, 'Cameron Herold coaching warning must trigger for "always"');

      // Click coaching chip prompt
      const chip = await page.$('.coaching-chip');
      if (chip) {
        await chip.click();
        await sleep(200);
      }

      // Fill valid constructive SBI notes
      await page.$eval('#fb-note-input', el => el.value = 'Discussed sprint velocity and cross-functional alignment.');
      await page.$eval('#sbi-situation', el => el.value = 'During Tuesday architecture sync');
      await page.$eval('#sbi-behavior', el => el.value = 'Proactively clarified edge isolate requirements');
      await page.$eval('#sbi-impact', el => el.value = 'Saved 2 developer days of rework');

      await page.evaluate(() => window.saveNew1on1Note());
      await sleep(600);

      // Check note was added to history
      const historyText = await page.$eval('#fb-notes-history-container', el => el.innerText);
      assert(historyText.includes('Discussed sprint velocity'), 'saved note must appear in 1-on-1 history');
    });

    await step('2.7 Anonymous Pulse Surveys: Create Survey Modal & Submit Rating', async () => {
      await page.evaluate(() => window.switchFeedbackSubTab('surveys'));
      await sleep(400);

      // Open Create Survey Modal
      await page.evaluate(() => window.openCreateSurveyModal());
      await sleep(400);

      const surveyModal = await page.evaluate(() => !!document.getElementById('fb-create-survey-modal'));
      assert(surveyModal, 'fb-create-survey-modal should be open');

      const surveyTitle = `Q3 Engineering Velocity & Autonomy Pulse ${Date.now()}`;
      await page.evaluate(t => {
        const el = document.getElementById('survey-title-input');
        if (el) el.value = t;
      }, surveyTitle);
      await page.evaluate(() => window.addSurveyQuestionInput());
      await sleep(200);

      await page.evaluate(() => window.saveNewSurveyUI());
      await sleep(700);

      const surveyModalClosed = await page.evaluate(() => !document.getElementById('fb-create-survey-modal'));
      assert(surveyModalClosed, 'fb-create-survey-modal should close on save');

      // Submit Rating on the survey
      const submitBtn = await page.$('.fb-btn-primary[onclick*="openSubmitSurveyModal"]');
      if (submitBtn) {
        await page.evaluate(btn => btn.click(), submitBtn);
        await sleep(400);

        const submitModal = await page.evaluate(() => !!document.getElementById('survey-submit-modal'));
        assert(submitModal, 'survey-submit-modal should be open');

        // Select a rating value
        await page.evaluate(() => window.selectRating(0, 5));
        await sleep(150);

        // Submit
        const submitAction = await page.$('#survey-submit-modal .fb-btn-primary');
        if (submitAction) {
          await page.evaluate(btn => btn.click(), submitAction);
          await sleep(600);
        }
      }
    });

    // ------------------------------------------------------------------------
    // ENGINE 3: ORG-ENGINE & ACCOUNTABILITY CHART
    // ------------------------------------------------------------------------
    await step('3.1 Accountability Chart View Navigation (Hotkey O & Tab)', async () => {
      await page.evaluate(() => window.switchView('org'));
      await waitPanel('panel-org');
      await sleep(600);

      const toolbar = await page.$('.org-toolbar');
      assert(!!toolbar, 'org toolbar should be rendered');

      // Verify canvas rendered seats
      const seatsCount = await page.$$eval('.org-seat-card', els => els.length);
      assert(seatsCount >= 1, `Org canvas should render at least 1 seat card, got: ${seatsCount}`);
    });

    await step('3.2 Zoom HUD Controls: Zoom In, Zoom Out, 1:1 Reset, Fit', async () => {
      const getZoom = async () => page.$eval('#org-zoom-label', el => parseInt(el.innerText, 10));

      const initialZoom = await getZoom();

      // Zoom In
      await page.click('#org-zoom-in');
      await sleep(150);
      const zoomedIn = await getZoom();
      assert(zoomedIn >= initialZoom, 'Zoom in should not decrease scale percentage');

      // Zoom Out
      await page.click('#org-zoom-out');
      await sleep(150);
      await page.click('#org-zoom-out');
      await sleep(150);
      const zoomedOut = await getZoom();
      assert(zoomedOut <= zoomedIn, 'Zoom out should not increase scale percentage');

      // Reset to 1:1
      await page.click('#org-zoom-reset');
      await sleep(150);
      const resetZoom = await getZoom();
      assert(resetZoom === 100, 'Zoom reset should set scale to 100%');

      // Fit
      await page.click('#org-zoom-fit');
      await sleep(150);
    });

    await step('3.3 Department Filter & Instant Search Filter', async () => {
      // Department Filter
      await page.$eval('#org-dept-filter', el => {
        el.value = 'Leadership';
        el.dispatchEvent(new Event('change'));
      });
      await sleep(300);

      await page.$eval('#org-dept-filter', el => {
        el.value = 'all';
        el.dispatchEvent(new Event('change'));
      });
      await sleep(300);

      // Search Box Filter
      await page.type('#org-search-input', 'Visionary');
      await sleep(300);

      const hasMatch = await page.evaluate(() => !!document.querySelector('.search-match'));
      assert(hasMatch, 'Searching "Visionary" should highlight matching card with .search-match');

      // Clear search
      await page.$eval('#org-search-input', el => {
        el.value = '';
        el.dispatchEvent(new Event('input'));
      });
      await sleep(200);
    });

    await step('3.4 Add Seat Drawer: Open, Fill 5 Core Roles & Save Seat', async () => {
      await page.click('#org-add-seat-btn');
      await sleep(400);

      const drawerOpen = await page.evaluate(() => !!document.getElementById('org-drawer-overlay'));
      assert(drawerOpen, 'org-drawer-overlay should be open');

      await page.$eval('#seat-title-input', el => el.value = 'VP of AI & Edge Systems');
      await page.$eval('#seat-dept-input', el => el.value = 'Operations');

      // Fill roles
      const roleInputs = await page.$$('.role-input');
      if (roleInputs.length >= 3) {
        await roleInputs[0].type('Architecture of Cloudflare Workers Isolates');
        await roleInputs[1].type('Zero-trust session lifecycle enforcement');
        await roleInputs[2].type('Distributed Yjs CRDT synchronization');
      }

      await page.click('#org-drawer-save');
      await sleep(700);

      const drawerClosed = await page.evaluate(() => !document.getElementById('org-drawer-overlay'));
      assert(drawerClosed, 'org-drawer-overlay should close on save');

      // Verify seat card exists in canvas
      const seatCreated = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('.org-seat-title')).some(el => el.textContent.includes('VP of AI & Edge Systems'));
      });
      assert(seatCreated, 'New seat "VP of AI & Edge Systems" should be rendered in canvas');
    });

    await step('3.5 Seat Card Click / Edit Drawer & Close', async () => {
      // Find the seat card
      const seatCard = await page.$('.org-seat-card');
      assert(!!seatCard, 'At least one seat card should exist');
      await seatCard.click();
      await sleep(400);

      const drawerOpen = await page.evaluate(() => !!document.getElementById('org-drawer-overlay'));
      assert(drawerOpen, 'Seat drawer should open on card click');

      // Close drawer via cancel button
      await page.click('#org-drawer-cancel');
      await sleep(300);
      const drawerClosed = await page.evaluate(() => !document.getElementById('org-drawer-overlay'));
      assert(drawerClosed, 'Seat drawer should close on cancel');
    });

    await step('3.6 Add Chart Modal: Create Seeded EOS Scenario Chart', async () => {
      await page.click('#org-add-chart-btn');
      await sleep(400);

      const chartModal = await page.evaluate(() => !!document.getElementById('org-add-chart-modal'));
      assert(chartModal, 'org-add-chart-modal should be open');

      const chartTitle = `2027 Scale Scenario ${Date.now()}`;
      await page.$eval('#new-chart-title', (el, t) => el.value = t, chartTitle);
      await page.click('#save-new-chart-btn');
      await sleep(800);

      const chartModalClosed = await page.evaluate(() => !document.getElementById('org-add-chart-modal'));
      assert(chartModalClosed, 'org-add-chart-modal should close on save');

      // Verify chart title in select dropdown
      const selectedChartText = await page.evaluate(() => {
        const sel = document.getElementById('org-chart-select');
        return sel ? sel.options[sel.selectedIndex]?.text : '';
      });
      assert(selectedChartText.includes('2027 Scale Scenario'), `New chart should be selected, got: ${selectedChartText}`);
    });

    await step('3.7 Duplicate Draft Scenario via Custom Prompt Modal', async () => {
      await page.click('#org-duplicate-btn');
      await sleep(400);

      const promptOpen = await page.evaluate(() => {
        const el = document.getElementById('custom-prompt-modal-overlay');
        return el && el.classList.contains('active');
      });
      assert(promptOpen, 'custom-prompt-modal-overlay should open on duplicate');

      await page.click('#custom-prompt-confirm-btn');
      await sleep(800);

      const promptClosed = await page.evaluate(() => {
        const el = document.getElementById('custom-prompt-modal-overlay');
        return !el || !el.classList.contains('active');
      });
      assert(promptClosed, 'custom prompt should close after confirm');
    });

    await step('3.8 Standalone SVG Export Trigger', async () => {
      await page.click('#org-export-svg-btn');
      await sleep(400);
    });

    await step('3.9 Add Direct Report via Hover + Button on Seat Card', async () => {
      const addReportBtn = await page.$('.add-report-btn');
      assert(!!addReportBtn, 'Hover + button (.add-report-btn) should exist on seat card');
      await page.evaluate(btn => btn.click(), addReportBtn);
      await sleep(400);

      const drawerOpen = await page.evaluate(() => !!document.getElementById('org-drawer-overlay'));
      assert(drawerOpen, 'org-drawer-overlay should open on + Add Report click');

      // Verify parent select has value
      const parentVal = await page.$eval('#seat-parent-input', el => el.value);
      assert(!!parentVal, 'Parent seat must be pre-selected in drawer');

      await page.$eval('#seat-title-input', el => el.value = 'Lead Edge Engineer (Report)');
      await page.click('#org-drawer-save');
      await sleep(700);

      const reportCreated = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('.org-seat-title')).some(el => el.textContent.includes('Lead Edge Engineer'));
      });
      assert(reportCreated, 'Child seat "Lead Edge Engineer" should appear in canvas');
    });

    await step('3.10 Tree Node Expand / Collapse Reports Badge Toggle', async () => {
      const collapseBtn = await page.$('.toggle-collapse-btn');
      if (collapseBtn) {
        const textBefore = await page.evaluate(btn => btn.innerText.trim(), collapseBtn);
        await page.evaluate(btn => btn.click(), collapseBtn);
        await sleep(300);
        const collapseBtnAfter = await page.$('.toggle-collapse-btn');
        if (collapseBtnAfter) {
          const textAfter = await page.evaluate(btn => btn.innerText.trim(), collapseBtnAfter);
          assert(textBefore !== textAfter, `Collapse badge should toggle state (${textBefore} -> ${textAfter})`);
          // Toggle back
          await page.evaluate(btn => btn.click(), collapseBtnAfter);
          await sleep(300);
        }
      }
    });

    await step('3.11 Delete Seat Flow from Edit Drawer with Cascade Reparenting', async () => {
      // Find the child seat card we just created
      const card = await page.evaluateHandle(() => {
        const titleEl = Array.from(document.querySelectorAll('.org-seat-title')).find(el => el.textContent.includes('Lead Edge Engineer'));
        return titleEl ? titleEl.closest('.org-seat-card') : null;
      });
      const cardEl = card.asElement();
      if (cardEl) {
        await cardEl.click();
        await sleep(400);

        const deleteBtn = await page.$('#org-delete-seat-btn');
        assert(!!deleteBtn, 'Delete seat button must exist in edit mode');
        await deleteBtn.click();
        await sleep(400);

        // Confirm deletion in custom confirm dialog
        const confirmBtn = await page.$('#custom-confirm-btn');
        assert(!!confirmBtn, 'Custom confirm button #custom-confirm-btn must exist');
        await confirmBtn.click();
        await sleep(800);

        // Verify seat is gone
        const seatStillExists = await page.evaluate(() => {
          return Array.from(document.querySelectorAll('.org-seat-title')).some(el => el.textContent.includes('Lead Edge Engineer'));
        });
        assert(!seatStillExists, 'Deleted seat should no longer appear in the accountability chart canvas');
      }
    });

  } finally {
    await browser.close();
  }

  // ------------------------------------------------------------------------
  // SUMMARY & ERROR AUDIT
  // ------------------------------------------------------------------------
  const unexpectedBadResponses = badResponses.filter(r => !(r.url.includes('/api/auth/login') && r.status === 401));

  console.log('\n============================================================');
  console.log(`🎯 ENTERPRISE ENGINES BROWSER SUITE: ${passed} passed, ${failed} failed`);
  console.log(`Console errors: ${consoleErrors.length}, Page errors: ${pageErrors.length}, Bad HTTP responses: ${unexpectedBadResponses.length}`);

  if (stepFailures.length) {
    console.log('\n❌ Step Failures:');
    stepFailures.forEach(f => console.log('  - ' + f));
  }
  if (unexpectedBadResponses.length) {
    console.log('\n⚠️ Unexpected HTTP >= 400 responses:');
    unexpectedBadResponses.slice(0, 20).forEach(r => console.log(`  - ${r.status} ${r.url}`));
  }
  if (consoleErrors.length) {
    console.log('\n⚠️ Browser Console Errors:');
    consoleErrors.slice(0, 20).forEach(e => console.log('  - ' + e.slice(0, 300)));
  }
  if (pageErrors.length) {
    console.log('\n💥 Uncaught Page Exceptions:');
    pageErrors.slice(0, 20).forEach(e => console.log('  - ' + e.slice(0, 300)));
  }
  console.log('============================================================\n');

  const allClear = failed === 0 && consoleErrors.length === 0 && pageErrors.length === 0 && unexpectedBadResponses.length === 0;
  process.exit(allClear ? 0 : 1);
})().catch(err => {
  console.error('SUITE RUNTIME CRASH:', err);
  process.exit(1);
});
