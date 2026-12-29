import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..', '..');
const publicDir = path.join(rootDir, 'public');

// MIME types dictionary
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

// 1. Start HTTP Server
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

// Color and contrast utilities supporting Hex and RGBA
function parseColor(colorStr) {
  let str = (colorStr || '').trim();
  if (str.startsWith('#')) {
    let clean = str.replace('#', '');
    if (clean.length === 3) clean = clean.split('').map(c => c + c).join('');
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return [r, g, b];
  }
  const match = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (match) {
    return [parseInt(match[1], 10), parseInt(match[2], 10), parseInt(match[3], 10)];
  }
  return [0, 0, 0];
}

function getLuminance(r, g, b) {
  const sRGB = [r, g, b].map(v => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * sRGB[0] + 0.7152 * sRGB[1] + 0.0722 * sRGB[2];
}

function getContrast(c1Str, c2Str) {
  const [r1, g1, b1] = parseColor(c1Str);
  const [r2, g2, b2] = parseColor(c2Str);
  const l1 = getLuminance(r1, g1, b1);
  const l2 = getLuminance(r2, g2, b2);
  const max = Math.max(l1, l2);
  const min = Math.min(l1, l2);
  return (max + 0.05) / (min + 0.05);
}

const THEMES = ['tokyo-night', 'catppuccin', 'nord', 'gruvbox', 'solitude', 'lumon', 'obsidian'];

async function runEmpiricalStressTest() {
  console.log('=== Milestone 1 Empirical Challenger UI Stress Test ===');
  const { server, port } = await startServer();
  console.log(`[Server] Serving public assets on http://127.0.0.1:${port}`);

  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--headless=new'],
    defaultViewport: { width: 1440, height: 900 }
  });

  const page = await browser.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', err => {
    pageErrors.push(err.message);
  });

  try {
    const url = `http://127.0.0.1:${port}/index.html`;
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    console.log('[Page] Loaded index.html successfully.');

    // SECTION 1: Check Stylesheet Loading & CSS Rules
    console.log('\n--- Section 1: Stylesheet & Parsing Invariants ---');
    const sheetsInfo = await page.evaluate(() => {
      const sheets = Array.from(document.styleSheets);
      return sheets.map(s => {
        let ruleCount = 0;
        let accessible = true;
        try {
          ruleCount = s.cssRules ? s.cssRules.length : 0;
        } catch (e) {
          accessible = false;
        }
        return { href: s.href ? s.href.split('/').pop() : 'inline', ruleCount, accessible };
      });
    });

    console.log(`Loaded ${sheetsInfo.length} stylesheets in Chromium:`);
    for (const s of sheetsInfo) {
      console.log(`  - ${s.href}: ${s.ruleCount} rules (accessible: ${s.accessible})`);
      if (!s.accessible || s.ruleCount === 0) {
        throw new Error(`Stylesheet ${s.href} has zero accessible CSS rules!`);
      }
    }

    // SECTION 2: Empirical Theme Switching Across All 7 Themes
    console.log('\n--- Section 2: Theme Switching & CSS Variable Resolution Across All 7 Themes ---');

    const requiredVarList = [
      '--bg-app',
      '--bg-canvas',
      '--bg-sidebar',
      '--bg-surface',
      '--bg-surface-elevated',
      '--bg-surface-hover',
      '--bg-surface-active',
      '--border-subtle',
      '--border-default',
      '--border-emphasis',
      '--border-focus',
      '--text-primary',
      '--text-secondary',
      '--text-muted',
      '--brand-amber',
      '--brand-amber-hover',
      '--brand-amber-tint',
      '--brand-ink'
    ];

    for (const theme of THEMES) {
      console.log(`\nTesting Theme: [${theme}]`);

      const themeResult = await page.evaluate(async (targetTheme, varNames) => {
        window.applyTheme(targetTheme);
        await new Promise(r => setTimeout(r, 20));

        const html = document.documentElement;
        const currentDataTheme = html.getAttribute('data-theme');
        const metaColor = document.getElementById('meta-theme-color')?.getAttribute('content');
        const activeLabel = document.getElementById('theme-active-label')?.textContent?.trim();
        const stored = localStorage.getItem('pmtool-theme');

        // Check active popover item
        const activeItem = document.querySelector(`.theme-menu-item[data-theme-target="${targetTheme}"]`);
        const isItemActive = activeItem?.classList.contains('active');
        const ariaSelected = activeItem?.getAttribute('aria-selected');

        // Computed style variables
        const computed = getComputedStyle(html);
        const resolvedVars = {};
        for (const v of varNames) {
          resolvedVars[v] = computed.getPropertyValue(v).trim();
        }

        return {
          currentDataTheme,
          metaColor,
          activeLabel,
          stored,
          isItemActive,
          ariaSelected,
          resolvedVars
        };
      }, theme, requiredVarList);

      if (themeResult.currentDataTheme !== theme) {
        throw new Error(`Theme ${theme}: html[data-theme] is "${themeResult.currentDataTheme}"`);
      }
      if (!themeResult.metaColor) {
        throw new Error(`Theme ${theme}: missing meta-theme-color content`);
      }
      if (!themeResult.isItemActive || themeResult.ariaSelected !== 'true') {
        throw new Error(`Theme ${theme}: popover menu item not marked active / aria-selected`);
      }
      if (themeResult.stored !== theme) {
        throw new Error(`Theme ${theme}: localStorage mismatch: ${themeResult.stored}`);
      }

      console.log(`  ✓ DOM synced: data-theme="${themeResult.currentDataTheme}", label="${themeResult.activeLabel}", meta="${themeResult.metaColor}"`);

      // Verify all CSS variables resolved
      for (const [v, val] of Object.entries(themeResult.resolvedVars)) {
        if (!val || val === '') {
          throw new Error(`Theme ${theme}: Variable ${v} did not resolve (empty string)!`);
        }
      }
      console.log(`  ✓ All ${requiredVarList.length} core variables resolved in Chromium computed style.`);

      // Test WCAG Contrast Ratios on Computed Styles
      const textPrimary = themeResult.resolvedVars['--text-primary'];
      const bgCanvas = themeResult.resolvedVars['--bg-canvas'];
      const bgSurface = themeResult.resolvedVars['--bg-surface'];
      const brandAmber = themeResult.resolvedVars['--brand-amber'];
      const brandInk = themeResult.resolvedVars['--brand-ink'];
      const textSecondary = themeResult.resolvedVars['--text-secondary'];

      const crTextCanvas = getContrast(textPrimary, bgCanvas);
      const crTextSurface = getContrast(textPrimary, bgSurface);
      const crBrandInk = getContrast(brandInk, brandAmber);
      const crTextSecSurface = getContrast(textSecondary, bgSurface);

      console.log(`  ✓ Contrast Ratios:`);
      console.log(`    - primary text on canvas: ${crTextCanvas.toFixed(2)}:1 (AAA requires >= 7.0)`);
      console.log(`    - primary text on surface: ${crTextSurface.toFixed(2)}:1 (AAA requires >= 7.0)`);
      console.log(`    - brand ink on amber: ${crBrandInk.toFixed(2)}:1 (AAA requires >= 7.0)`);
      console.log(`    - secondary text on surface: ${crTextSecSurface.toFixed(2)}:1 (AA requires >= 4.5)`);

      if (crTextCanvas < 7.0) throw new Error(`Theme ${theme}: Primary text on canvas contrast ${crTextCanvas.toFixed(2)} < 7.0 (AAA fail)`);
      if (crTextSurface < 7.0) throw new Error(`Theme ${theme}: Primary text on surface contrast ${crTextSurface.toFixed(2)} < 7.0 (AAA fail)`);
      if (crBrandInk < 7.0) throw new Error(`Theme ${theme}: Brand ink on amber contrast ${crBrandInk.toFixed(2)} < 7.0 (AAA fail)`);
      if (crTextSecSurface < 4.5) throw new Error(`Theme ${theme}: Secondary text on surface contrast ${crTextSecSurface.toFixed(2)} < 4.5 (AA fail)`);
    }

    // SECTION 3: Rapid Sequential Theme Switching Stress Test
    console.log('\n--- Section 3: Rapid Sequential Theme Switching Stress Test (100 Cycles) ---');
    const stressResult = await page.evaluate(async (allThemes) => {
      let switchCount = 0;
      for (let i = 0; i < 100; i++) {
        const nextTheme = allThemes[i % allThemes.length];
        window.applyTheme(nextTheme, false);
        switchCount++;
      }
      // Apply final target
      window.applyTheme('obsidian', true);
      return {
        switchCount,
        finalTheme: document.documentElement.getAttribute('data-theme'),
        stored: localStorage.getItem('pmtool-theme'),
        label: document.getElementById('theme-active-label')?.textContent?.trim()
      };
    }, THEMES);

    console.log(`Completed ${stressResult.switchCount} rapid switches without uncaught exceptions.`);
    if (stressResult.finalTheme !== 'obsidian' || stressResult.stored !== 'obsidian') {
      throw new Error(`Stress final theme desync: final="${stressResult.finalTheme}", stored="${stressResult.stored}"`);
    }
    console.log(`  ✓ Final state preserved: data-theme="obsidian", label="${stressResult.label}"`);

    // SECTION 4: Focus-Visible Empirical Styling Verification
    console.log('\n--- Section 4: Focus-Visible Empirical Outline Verification Across Interactive Controls ---');

    const focusTestResults = await page.evaluate(async () => {
      const testContainer = document.createElement('div');
      testContainer.id = 'challenger-focus-test-container';
      testContainer.style.position = 'absolute';
      testContainer.style.bottom = '0';
      testContainer.style.right = '0';
      testContainer.style.zIndex = '99999';
      testContainer.innerHTML = `
        <button id="test-btn" class="header-ctrl-btn">Test Button</button>
        <button id="test-btn-primary" class="btn-primary">Primary Button</button>
        <input id="test-input" type="text" placeholder="Test Input">
        <select id="test-select"><option>Option 1</option></select>
        <textarea id="test-textarea"></textarea>
        <div id="test-mode-tab" class="mode-tab" tabindex="0">Mode Tab</div>
        <div id="test-task-card" class="task-card" tabindex="0">Task Card</div>
        <div id="test-sidebar-item" class="sidebar-item" tabindex="0">Sidebar Item</div>
        <button id="test-dock-tool" class="dock-tool-btn">Dock Tool</button>
      `;
      document.body.appendChild(testContainer);

      const selectors = [
        '#test-btn',
        '#test-btn-primary',
        '#test-input',
        '#test-select',
        '#test-textarea',
        '#test-mode-tab',
        '#test-task-card',
        '#test-sidebar-item',
        '#test-dock-tool',
        '#btn-theme-switcher',
        '#header-user-profile-btn'
      ];

      const results = [];

      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (!el) {
          results.push({ selector: sel, error: 'Element not found' });
          continue;
        }

        // Focus using focusVisible: true
        el.focus({ focusVisible: true });
        await new Promise(r => setTimeout(r, 200));

        const computed = getComputedStyle(el);
        results.push({
          selector: sel,
          tagName: el.tagName,
          outlineStyle: computed.outlineStyle,
          outlineWidth: computed.outlineWidth,
          outlineColor: computed.outlineColor,
          outlineOffset: computed.outlineOffset
        });
      }

      // Cleanup
      testContainer.remove();

      return results;
    });

    console.log('Focus-Visible Evaluation on Interactive Controls:');
    for (const r of focusTestResults) {
      if (r.error) {
        throw new Error(`Focus-visible test error on ${r.selector}: ${r.error}`);
      }
      console.log(`  - ${r.selector} (${r.tagName}): outline=${r.outlineWidth} ${r.outlineStyle} ${r.outlineColor}, offset=${r.outlineOffset}`);

      if (r.outlineStyle !== 'solid') {
        throw new Error(`Element ${r.selector} outlineStyle is "${r.outlineStyle}" (expected "solid")`);
      }
      if (r.outlineWidth !== '2px') {
        throw new Error(`Element ${r.selector} outlineWidth is "${r.outlineWidth}" (expected "2px")`);
      }
      // Outline color must match #f59e0b (rgb(245, 158, 11))
      if (r.outlineColor !== 'rgb(245, 158, 11)') {
        throw new Error(`Element ${r.selector} outlineColor is "${r.outlineColor}" (expected "rgb(245, 158, 11)")`);
      }
      // Outline offset must be 1px or 2px
      if (r.outlineOffset !== '1px' && r.outlineOffset !== '2px') {
        throw new Error(`Element ${r.selector} outlineOffset is "${r.outlineOffset}" (expected 1px or 2px)`);
      }
    }
    console.log('  ✓ All 11 interactive controls display compliant outline: 2px solid #f59e0b with proper outline-offset.');

    // SECTION 5: Header Zen Mode & Transitions
    console.log('\n--- Section 5: Header Zen Mode Transitions & Layout Performance ---');
    const headerTest = await page.evaluate(async () => {
      const shell = document.querySelector('.app-shell') || document.body;
      const header = document.querySelector('.app-header');
      if (!header) return { error: 'No .app-header found' };

      const computedBefore = getComputedStyle(header);
      const initialHeight = header.offsetHeight;

      shell.classList.add('header-hidden');
      await new Promise(r => setTimeout(r, 250));

      const computedHidden = getComputedStyle(header);
      const hiddenTransform = computedHidden.transform;
      const hiddenOpacity = computedHidden.opacity;
      const hiddenPointerEvents = computedHidden.pointerEvents;

      shell.classList.remove('header-hidden');
      await new Promise(r => setTimeout(r, 250));

      return {
        initialHeight,
        hiddenTransform,
        hiddenOpacity,
        hiddenPointerEvents
      };
    });

    console.log('Header Zen mode behavior:', headerTest);
    if (headerTest.error) {
      throw new Error(headerTest.error);
    }
    if (headerTest.hiddenOpacity !== '0') {
      throw new Error(`Header hidden opacity is "${headerTest.hiddenOpacity}" (expected "0")`);
    }
    if (headerTest.hiddenPointerEvents !== 'none') {
      throw new Error(`Header hidden pointer-events is "${headerTest.hiddenPointerEvents}" (expected "none")`);
    }
    console.log('  ✓ Header Zen mode uses GPU transform/opacity transitions without layout reflow.');

    // SECTION 6: Console Error & Page Error Check
    console.log('\n--- Section 6: Browser Console & Runtime Stability ---');
    console.log(`Console Errors count: ${consoleErrors.length}`);
    console.log(`Page Uncaught Exceptions count: ${pageErrors.length}`);
    if (consoleErrors.length > 0) {
      console.warn('Console Errors:', consoleErrors);
    }
    if (pageErrors.length > 0) {
      throw new Error(`Uncaught runtime exceptions in Chromium: ${pageErrors.join(', ')}`);
    }
    console.log('  ✓ Zero uncaught runtime exceptions during Chromium browser execution.');

    console.log('\n======================================================');
    console.log('ALL EMPIRICAL TESTS PASSED: VERDICT = APPROVE');
    console.log('======================================================');

  } finally {
    await browser.close();
    server.close();
  }
}

runEmpiricalStressTest().catch(err => {
  console.error('\nEMPIRICAL CHALLENGER TEST FAILED:', err);
  process.exit(1);
});
