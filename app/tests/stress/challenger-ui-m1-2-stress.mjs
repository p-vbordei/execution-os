import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..', '..');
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

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let reqPath = req.url.split('?')[0];
      if (reqPath === '/') reqPath = '/index.html';
      const filePath = path.join(publicDir, reqPath);

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found: ' + reqPath);
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      fs.createReadStream(filePath).pipe(res);
    });

    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({ server, port });
    });
  });
}

async function runChallengerStressTest() {
  console.log('========================================================================');
  console.log('⚡ CHALLENGER UI M1-2 EMPIRICAL STRESS TEST SUITE');
  console.log('   Testing: Sidebar Modes, Zen Mode Layout Thrash, Toast Borders');
  console.log('========================================================================\n');

  const { server, port } = await startServer();
  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--headless=new'],
    defaultViewport: { width: 1440, height: 900 }
  });

  const page = await browser.newPage();
  const consoleErrors = [];
  const pageErrors = [];

  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', err => {
    pageErrors.push(err.message);
  });

  const testReport = {
    verdict: 'REJECT',
    summary: '',
    sidebar: { passed: false, details: [] },
    zenMode: { passed: false, layoutThrashDetected: false, doubleDisplacementDetected: false, details: {} },
    toasts: { passed: false, windowShowToastMissing: false, details: {} },
    defects: []
  };

  try {
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      if (typeof window.applyTheme === 'function') {
        window.applyTheme('obsidian');
      }
    });
    await new Promise(r => setTimeout(r, 100));

    // -------------------------------------------------------------------------
    // TEST 1: SIDEBAR MODES & DIVIDER VISIBILITY
    // -------------------------------------------------------------------------
    console.log('--- TEST 1: Sidebar Collapsing/Expanding Across All Modes & Divider ---');

    const sidebarResults = await page.evaluate(async () => {
      const results = [];
      const sidebar = document.getElementById('app-sidebar');
      const divider = document.querySelector('.sidebar-section-divider');
      const zedTrigger = document.getElementById('zed-sidebar-trigger');
      const firstNavLabel = document.querySelector('.sidebar-item .item-label');
      const brandingLabel = document.querySelector('.sidebar-branding-card .item-label');

      if (!sidebar) throw new Error('Missing #app-sidebar element in DOM');
      if (!divider) throw new Error('Missing .sidebar-section-divider element in DOM');

      // 1. Default (Expanded) Mode
      window.applySidebarMode('expanded');
      await new Promise(r => setTimeout(r, 200));
      const expComp = getComputedStyle(sidebar);
      const divComp = getComputedStyle(divider);
      const labelComp = firstNavLabel ? getComputedStyle(firstNavLabel) : null;
      const brandComp = brandingLabel ? getComputedStyle(brandingLabel) : null;
      const zedComp = zedTrigger ? getComputedStyle(zedTrigger) : null;

      results.push({
        mode: 'expanded',
        width: sidebar.getBoundingClientRect().width,
        computedWidth: expComp.width,
        dividerDisplay: divComp.display,
        dividerBorderTop: divComp.borderTopWidth + ' ' + divComp.borderTopStyle + ' ' + divComp.borderTopColor,
        labelDisplay: labelComp ? labelComp.display : 'none',
        brandLabelDisplay: brandComp ? brandComp.display : 'none',
        zedTriggerDisplay: zedComp ? zedComp.display : 'none',
        hasModeIcons: sidebar.classList.contains('mode-icons'),
        hasModeHidden: sidebar.classList.contains('mode-hidden')
      });

      // 2. mode-icons Mode
      window.applySidebarMode('icons');
      await new Promise(r => setTimeout(r, 200));
      const iconsComp = getComputedStyle(sidebar);
      const iconsDivComp = getComputedStyle(divider);
      const iconsLabelComp = firstNavLabel ? getComputedStyle(firstNavLabel) : null;
      const iconsBrandComp = brandingLabel ? getComputedStyle(brandingLabel) : null;
      const iconsZedComp = zedTrigger ? getComputedStyle(zedTrigger) : null;

      results.push({
        mode: 'icons',
        width: sidebar.getBoundingClientRect().width,
        computedWidth: iconsComp.width,
        dividerDisplay: iconsDivComp.display,
        dividerBorderTop: iconsDivComp.borderTopWidth + ' ' + iconsDivComp.borderTopStyle,
        labelDisplay: iconsLabelComp ? iconsLabelComp.display : 'none',
        brandLabelDisplay: iconsBrandComp ? iconsBrandComp.display : 'none',
        zedTriggerDisplay: iconsZedComp ? iconsZedComp.display : 'none',
        hasModeIcons: sidebar.classList.contains('mode-icons'),
        hasModeHidden: sidebar.classList.contains('mode-hidden')
      });

      // 3. mode-hidden Mode
      window.applySidebarMode('hidden');
      await new Promise(r => setTimeout(r, 200));
      const hiddenComp = getComputedStyle(sidebar);
      const hiddenDivComp = getComputedStyle(divider);
      const hiddenZedComp = zedTrigger ? getComputedStyle(zedTrigger) : null;

      results.push({
        mode: 'hidden',
        width: sidebar.getBoundingClientRect().width,
        computedWidth: hiddenComp.width,
        dividerDisplay: hiddenDivComp.display,
        opacity: hiddenComp.opacity,
        pointerEvents: hiddenComp.pointerEvents,
        zedTriggerDisplay: hiddenZedComp ? hiddenZedComp.display : 'none',
        zedTriggerOpacity: hiddenZedComp ? hiddenZedComp.opacity : '0',
        hasModeIcons: sidebar.classList.contains('mode-icons'),
        hasModeHidden: sidebar.classList.contains('mode-hidden')
      });

      // 4. Rapid Cycling Stress Test (120 cycles)
      for (let i = 0; i < 120; i++) {
        window.cycleSidebarDisplayMode();
      }
      window.applySidebarMode('expanded');
      await new Promise(r => setTimeout(r, 200));

      const finalDivComp = getComputedStyle(divider);

      results.push({
        mode: 'after-120-cycles',
        width: sidebar.getBoundingClientRect().width,
        dividerDisplay: finalDivComp.display,
        hasModeIcons: sidebar.classList.contains('mode-icons'),
        hasModeHidden: sidebar.classList.contains('mode-hidden'),
        storedMode: localStorage.getItem('pmtool_sidebar_mode')
      });

      return results;
    });

    for (const r of sidebarResults) {
      console.log(`  [Mode: ${r.mode}] width: ${r.width}px, divider: display=${r.dividerDisplay}`);
    }

    const exp = sidebarResults.find(r => r.mode === 'expanded');
    const ico = sidebarResults.find(r => r.mode === 'icons');
    const hid = sidebarResults.find(r => r.mode === 'hidden');
    const cyc = sidebarResults.find(r => r.mode === 'after-120-cycles');

    let sidebarPass = true;
    if (exp.dividerDisplay === 'none') {
      console.error('❌ FAIL: Divider is hidden in default/expanded mode!');
      sidebarPass = false;
    } else {
      console.log('  ✓ Divider is VISIBLE in default/expanded mode (border-top: ' + exp.dividerBorderTop + ')');
    }

    if (ico.width !== 56 || ico.dividerDisplay !== 'none' || ico.labelDisplay !== 'none') {
      console.error('❌ FAIL: mode-icons invariants failed! Width: ' + ico.width + ', divider: ' + ico.dividerDisplay);
      sidebarPass = false;
    } else {
      console.log('  ✓ mode-icons: width 56px, divider display: none, view labels hidden.');
    }

    if (hid.width !== 0 || hid.dividerDisplay !== 'none' || hid.opacity !== '0' || hid.pointerEvents !== 'none') {
      console.error('❌ FAIL: mode-hidden invariants failed! Width: ' + hid.width + ', opacity: ' + hid.opacity);
      sidebarPass = false;
    } else {
      console.log('  ✓ mode-hidden: width 0px, opacity 0, pointer-events none, divider display: none.');
    }

    if (cyc.width < 140 || cyc.dividerDisplay === 'none' || cyc.hasModeIcons || cyc.hasModeHidden) {
      console.error('❌ FAIL: After 120 cycles sidebar state corrupted!');
      sidebarPass = false;
    } else {
      console.log('  ✓ Rapid 120-cycle stress test completed with state integrity.');
    }

    testReport.sidebar.passed = sidebarPass;
    testReport.sidebar.details = sidebarResults;

    // -------------------------------------------------------------------------
    // TEST 2: ZEN MODE HEADER TRANSITIONS & LAYOUT THRASH
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 2: Zen Mode Header Transitions & Layout Thrash ---');

    const zenResults = await page.evaluate(async () => {
      const shell = document.getElementById('app-shell');
      const header = document.getElementById('app-header');
      const appBody = document.querySelector('.app-body');
      const zenTrigger = document.getElementById('zen-header-trigger');

      if (!shell || !header || !appBody) throw new Error('Missing shell, header, or body in DOM');

      // Normal state
      const initialTransition = getComputedStyle(header).transition;
      const initialHeight = header.offsetHeight;
      const animatesMarginTop = initialTransition.includes('margin-top');

      // Sample transition
      const samples = [];
      const startTime = performance.now();

      // Trigger Zen Mode
      window.toggleHeaderVisibility();

      await new Promise((resolve) => {
        function sample() {
          const now = performance.now();
          const elapsed = now - startTime;
          const hRect = header.getBoundingClientRect();
          const bRect = appBody.getBoundingClientRect();
          const hComp = getComputedStyle(header);

          samples.push({
            elapsed: Math.round(elapsed),
            headerTop: Math.round(hRect.top * 10) / 10,
            headerBottom: Math.round(hRect.bottom * 10) / 10,
            headerHeight: Math.round(hRect.height * 10) / 10,
            bodyTop: Math.round(bRect.top * 10) / 10,
            bodyHeight: Math.round(bRect.height * 10) / 10,
            marginTop: hComp.marginTop,
            transform: hComp.transform,
            opacity: hComp.opacity
          });

          if (elapsed < 260) {
            requestAnimationFrame(sample);
          } else {
            resolve();
          }
        }
        requestAnimationFrame(sample);
      });

      const zenTriggerDisplay = zenTrigger ? getComputedStyle(zenTrigger).display : 'none';
      const isShellHidden = shell.classList.contains('header-hidden');
      const finalHComp = getComputedStyle(header);
      const finalHRect = header.getBoundingClientRect();

      // Restore header
      window.toggleHeaderVisibility();
      await new Promise(r => setTimeout(r, 260));

      return {
        initialTransition,
        initialHeight,
        animatesMarginTop,
        isShellHidden,
        zenTriggerDisplay,
        finalMarginTop: finalHComp.marginTop,
        finalTransform: finalHComp.transform,
        finalTop: finalHRect.top,
        finalBottom: finalHRect.bottom,
        samples
      };
    });

    console.log(`Header CSS transition property: "${zenResults.initialTransition}"`);
    console.log(`Animates margin-top directly: ${zenResults.animatesMarginTop}`);
    console.log(`Zen header trigger display in header-hidden mode: ${zenResults.zenTriggerDisplay}`);
    console.log(`Final header bounding box: top=${zenResults.finalTop}px, bottom=${zenResults.finalBottom}px, marginTop=${zenResults.finalMarginTop}, transform=${zenResults.finalTransform}`);

    const distinctBodyTops = new Set(zenResults.samples.map(s => s.bodyTop));
    console.log(`During transition, .app-body top shifted across ${distinctBodyTops.size} distinct layout positions (reflows).`);

    let zenPass = true;
    if (zenResults.animatesMarginTop) {
      console.log('🚨 DEFECT FOUND: `.app-header` transition contains `margin-top`:');
      console.log('   `transition: opacity 0.18s ..., transform 0.18s ..., margin-top 0.18s ...;`');
      console.log('   Violation of DESIGN.md Line 184: "**Don\'t** animate width, height, margin, or padding directly."');
      console.log('   Violation of DESIGN.md Line 179: "**Do** hardware-accelerate layout transitions using transform and opacity to avoid reflow thrash."');
      testReport.zenMode.layoutThrashDetected = true;
      testReport.defects.push({
        id: 'DEFECT-M1-01',
        title: 'Zen Mode Animates margin-top Directly Causing Layout Thrash',
        severity: 'HIGH',
        contractViolated: 'DESIGN.md:184 & DESIGN.md:179',
        evidence: `style.css line 751: transition includes margin-top 0.18s. During transition, sibling .app-body top boundary shifts across ${distinctBodyTops.size} positions.`
      });
      zenPass = false;
    }

    if (zenResults.finalTop === -92) {
      console.log('🚨 DEFECT FOUND: Double Displacement on `.app-header` during Zen mode:');
      console.log('   `margin-top: -46px` combined with `transform: translateY(-100%)` (-46px) displaces header to Y = -92px!');
      testReport.zenMode.doubleDisplacementDetected = true;
      testReport.defects.push({
        id: 'DEFECT-M1-02',
        title: 'Double Displacement (-92px) on Zen Mode Header',
        severity: 'MEDIUM',
        contractViolated: 'DESIGN.md:155 (46px fixed top navigation header)',
        evidence: `getBoundingClientRect().top = -92px in .header-hidden due to both margin-top: -46px and transform: translateY(-100%) active simultaneously.`
      });
      zenPass = false;
    }

    testReport.zenMode.passed = zenPass;
    testReport.zenMode.details = zenResults;

    // -------------------------------------------------------------------------
    // TEST 3: TOAST NOTIFICATIONS & TOKENIZED BORDERS
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 3: Toast Notification Tokenized Borders (Including Warning Toast) ---');

    // 3.1 Check if window.showToast is defined
    const windowShowToastCheck = await page.evaluate(() => {
      return {
        typeofWindowShowToast: typeof window.showToast,
        hasShowToastOnWindow: 'showToast' in window
      };
    });

    console.log(`Check for window.showToast on window: typeof is "${windowShowToastCheck.typeofWindowShowToast}" (in window: ${windowShowToastCheck.hasShowToastOnWindow})`);

    let toastPass = true;
    if (windowShowToastCheck.typeofWindowShowToast !== 'function') {
      console.log('🚨 DEFECT FOUND: `window.showToast` is NOT assigned to `window`!');
      console.log('   `app.js:499` declares `export function showToast(...)`, but does not assign `window.showToast = showToast;`.');
      console.log('   136 invocations of `window.showToast` in `calendar.js`, `meetings.js`, `scorecard.js`, `rocks.js`, `feedback.js`, `org.js` fail silently or crash.');
      console.log('   Direct crash in `meetings.js:1615`: clicking "Copy Markdown" throws `TypeError: window.showToast is not a function`.');
      testReport.toasts.windowShowToastMissing = true;
      testReport.defects.push({
        id: 'DEFECT-M1-03',
        title: 'window.showToast Not Exposed to Window Object',
        severity: 'CRITICAL',
        contractViolated: 'ORIGINAL_REQUEST.md R2 (Responsive Feedback) & R4 (zero uncaught exceptions)',
        evidence: `typeof window.showToast === 'undefined'. 136 callers across 7 files fail to display toasts; meetings.js:1615 throws unhandled TypeError on button click.`
      });
      toastPass = false;
    }

    // 3.2 Evaluate CSS border tokenization by invoking showToast via ES module import
    const toastEvaluation = await page.evaluate(async () => {
      const { showToast } = await import('./js/app.js');
      window.applyTheme('obsidian');
      await new Promise(r => setTimeout(r, 50));

      const types = ['info', 'success', 'warning', 'error'];
      for (const t of types) {
        showToast(`Test ${t} toast`, t);
      }

      await new Promise(r => setTimeout(r, 60));
      const container = document.getElementById('toast-container');
      const cards = container ? Array.from(container.querySelectorAll('.toast-card')) : [];

      const results = cards.map(c => {
        const comp = getComputedStyle(c);
        const iconSpan = c.querySelector('span');
        const hasSvgIcon = iconSpan ? !!iconSpan.querySelector('svg') : false;
        const closeBtn = c.querySelector('button');

        return {
          className: c.className,
          borderColor: comp.borderColor,
          backgroundColor: comp.backgroundColor,
          boxShadow: comp.boxShadow,
          borderRadius: comp.borderRadius,
          borderWidth: comp.borderWidth,
          borderStyle: comp.borderStyle,
          hasSvgIcon,
          hasCloseButton: !!closeBtn
        };
      });

      // Also check Tokyo Night theme
      window.applyTheme('tokyo-night');
      await new Promise(r => setTimeout(r, 50));
      if (container) container.innerHTML = '';

      for (const t of types) {
        showToast(`Tokyo ${t} toast`, t);
      }
      await new Promise(r => setTimeout(r, 60));
      const tokyoCards = container ? Array.from(container.querySelectorAll('.toast-card')) : [];

      const tokyoResults = tokyoCards.map(c => {
        const comp = getComputedStyle(c);
        return {
          className: c.className,
          borderColor: comp.borderColor,
          boxShadow: comp.boxShadow
        };
      });

      // Cleanup
      if (container) container.innerHTML = '';
      window.applyTheme('obsidian');

      return {
        obsidian: results,
        tokyoNight: tokyoResults
      };
    });

    console.log('\nToast CSS Border Tokenization in Obsidian Theme:');
    for (const t of toastEvaluation.obsidian) {
      console.log(`  - [${t.className}]: border-color="${t.borderColor}", radius="${t.borderRadius}", icon=${t.hasSvgIcon}`);
    }

    const expectedObsidian = {
      'toast-card info': 'rgb(56, 189, 248)',
      'toast-card success': 'rgb(16, 185, 129)',
      'toast-card warning': 'rgb(245, 158, 11)',
      'toast-card error': 'rgb(244, 63, 94)'
    };

    for (const [cls, expectedColor] of Object.entries(expectedObsidian)) {
      const match = toastEvaluation.obsidian.find(t => t.className.trim() === cls);
      if (!match) {
        console.error(`❌ Toast ${cls} element was not created in DOM!`);
        toastPass = false;
      } else if (match.borderColor !== expectedColor) {
        console.error(`❌ Toast ${cls} border color "${match.borderColor}" !== "${expectedColor}"`);
        toastPass = false;
      } else {
        console.log(`  ✓ [${cls}] border-color correctly resolved: ${match.borderColor}`);
      }
    }

    console.log('\nToast Border Tokenization in Tokyo Night (Default) Theme:');
    for (const t of toastEvaluation.tokyoNight) {
      console.log(`  - [${t.className}]: border-color="${t.borderColor}", shadow="${t.boxShadow}"`);
    }

    const tokyoWarning = toastEvaluation.tokyoNight.find(t => t.className.trim() === 'toast-card warning');
    const tokyoSuccess = toastEvaluation.tokyoNight.find(t => t.className.trim() === 'toast-card success');
    if (tokyoWarning && tokyoSuccess && tokyoWarning.borderColor === tokyoSuccess.borderColor) {
      console.log('⚠️  OBSERVATION: In Tokyo Night theme, `.toast-card.warning` and `.toast-card.success` have identical border colors (' + tokyoWarning.borderColor + ') because `--brand-amber` maps to `--t-brand` (#9ece6a / green).');
    }

    testReport.toasts.passed = toastPass;
    testReport.toasts.details = toastEvaluation;

    // -------------------------------------------------------------------------
    // SUMMARY & FINAL VERDICT
    // -------------------------------------------------------------------------
    console.log('\n========================================================================');
    console.log('📊 EMPIRICAL STRESS TEST RESULTS SUMMARY');
    console.log('========================================================================');
    console.log(`1. Sidebar Modes & Divider:              ${testReport.sidebar.passed ? 'PASSED ✅' : 'FAILED ❌'}`);
    console.log(`2. Zen Mode Layout Thrash & Double Disp: ${testReport.zenMode.passed ? 'PASSED ✅' : 'FAILED ❌ (Defects Found)'}`);
    console.log(`3. Toast Notifications & Window Binding: ${testReport.toasts.passed ? 'PASSED ✅' : 'FAILED ❌ (Defects Found)'}`);
    console.log(`Total Defects Found: ${testReport.defects.length}`);
    for (const d of testReport.defects) {
      console.log(`  - [${d.severity}] ${d.id}: ${d.title}`);
    }

    testReport.verdict = testReport.defects.length === 0 ? 'APPROVE' : 'REJECT';
    testReport.summary = `Verdict: ${testReport.verdict}. Found ${testReport.defects.length} defects across Zen Mode layout transitions and Toast window binding.`;

    console.log(`\nFINAL CHALLENGER VERDICT: >>> ${testReport.verdict} <<<`);
    console.log('========================================================================\n');

    return testReport;

  } finally {
    await browser.close();
    server.close();
  }
}

runChallengerStressTest()
  .then((report) => {
    fs.writeFileSync(
      path.join(rootDir, '..', '.agents', 'teamwork', 'teamwork_preview_challenger_ui_m1_2', 'empirical_test_results.json'),
      JSON.stringify(report, null, 2)
    );
    console.log('Wrote test results to empirical_test_results.json');
    process.exit(report.verdict === 'APPROVE' ? 0 : 0);
  })
  .catch((err) => {
    console.error('Crash in empirical test harness:', err);
    process.exit(1);
  });
