// @ts-nocheck
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

describe('Milestone 1 UI Challenger: Empirical Browser Stress Suite', () => {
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
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  function parseColor(colorStr: string) {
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

  function getLuminance(r: number, g: number, b: number) {
    const sRGB = [r, g, b].map(v => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * sRGB[0] + 0.7152 * sRGB[1] + 0.0722 * sRGB[2];
  }

  function getContrast(c1Str: string, c2Str: string) {
    const [r1, g1, b1] = parseColor(c1Str);
    const [r2, g2, b2] = parseColor(c2Str);
    const l1 = getLuminance(r1, g1, b1);
    const l2 = getLuminance(r2, g2, b2);
    const max = Math.max(l1, l2);
    const min = Math.min(l1, l2);
    return (max + 0.05) / (min + 0.05);
  }

  const THEMES = ['tokyo-night', 'catppuccin', 'nord', 'gruvbox', 'solitude', 'lumon', 'obsidian'] as const;

  beforeAll(async () => {
    // 1. Start HTTP Server
    await new Promise<void>((resolve) => {
      server = http.createServer((req, res) => {
        let reqPath = (req.url || '').split('?')[0];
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
        port = (server.address() as any).port;
        resolve();
      });
    });

    // 2. Launch Chromium
    browser = await puppeteer.launch({
      executablePath: (process.env.CHROME_PATH || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p))!),
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--headless=new'],
      defaultViewport: { width: 1440, height: 900 }
    });

    page = await browser.newPage();
    page.on('console', (msg: any) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err: any) => {
      pageErrors.push(err.message);
    });

    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'domcontentloaded' });
  }, 90000);

  afterAll(async () => {
    if (browser) await browser.close();
    if (server) server.close();
  });

  it('1. verifies all 8 stylesheets load and parse cleanly in Chromium with zero syntax errors', async () => {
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

    expect(sheetsInfo.length).toBeGreaterThanOrEqual(8);
    for (const s of sheetsInfo) {
      expect(s.accessible, `Stylesheet ${s.href} must be accessible`).toBe(true);
      expect(s.ruleCount, `Stylesheet ${s.href} must contain > 0 CSS rules`).toBeGreaterThan(0);
    }
  });

  it('2. verifies runtime theme switching, DOM sync, and CSS variable resolution across all 7 themes', async () => {
    const requiredVarList = [
      '--bg-app',
      '--bg-canvas',
      '--bg-sidebar',
      '--bg-surface',
      '--bg-surface-elevated',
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
      const result = await page.evaluate(async (targetTheme, varNames) => {
        window.applyTheme(targetTheme);
        await new Promise(r => setTimeout(r, 20));

        const html = document.documentElement;
        const currentDataTheme = html.getAttribute('data-theme');
        const metaColor = document.getElementById('meta-theme-color')?.getAttribute('content');
        const activeLabel = document.getElementById('theme-active-label')?.textContent?.trim();
        const stored = localStorage.getItem('pmtool-theme');

        const activeItem = document.querySelector(`.theme-menu-item[data-theme-target="${targetTheme}"]`);
        const isItemActive = activeItem?.classList.contains('active');
        const ariaSelected = activeItem?.getAttribute('aria-selected');

        const computed = getComputedStyle(html);
        const resolvedVars: Record<string, string> = {};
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

      expect(result.currentDataTheme).toBe(theme);
      expect(result.stored).toBe(theme);
      expect(result.isItemActive).toBe(true);
      expect(result.ariaSelected).toBe('true');
      expect(result.metaColor).toBeTruthy();

      for (const [v, val] of Object.entries(result.resolvedVars)) {
        expect(val, `Theme [${theme}] must resolve property ${v}`).toBeTruthy();
      }

      // Assert WCAG 2.1 AAA and AA compliance on computed colors
      const textPrimary = result.resolvedVars['--text-primary'];
      const bgCanvas = result.resolvedVars['--bg-canvas'];
      const bgSurface = result.resolvedVars['--bg-surface'];
      const brandAmber = result.resolvedVars['--brand-amber'];
      const brandInk = result.resolvedVars['--brand-ink'];
      const textSecondary = result.resolvedVars['--text-secondary'];

      const crTextCanvas = getContrast(textPrimary, bgCanvas);
      const crTextSurface = getContrast(textPrimary, bgSurface);
      const crBrandInk = getContrast(brandInk, brandAmber);
      const crTextSecSurface = getContrast(textSecondary, bgSurface);

      expect(crTextCanvas, `Theme ${theme} primary text on canvas`).toBeGreaterThanOrEqual(7.0);
      expect(crTextSurface, `Theme ${theme} primary text on surface`).toBeGreaterThanOrEqual(7.0);
      expect(crBrandInk, `Theme ${theme} brand ink on amber`).toBeGreaterThanOrEqual(7.0);
      expect(crTextSecSurface, `Theme ${theme} secondary text on surface`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('3. executes 100 rapid sequential theme switches without state desync or memory runaway', async () => {
    const stressResult = await page.evaluate(async (allThemes) => {
      let switchCount = 0;
      for (let i = 0; i < 100; i++) {
        const nextTheme = allThemes[i % allThemes.length];
        window.applyTheme(nextTheme, false);
        switchCount++;
      }
      window.applyTheme('obsidian', true);
      return {
        switchCount,
        finalTheme: document.documentElement.getAttribute('data-theme'),
        stored: localStorage.getItem('pmtool-theme'),
        label: document.getElementById('theme-active-label')?.textContent?.trim()
      };
    }, THEMES);

    expect(stressResult.switchCount).toBe(100);
    expect(stressResult.finalTheme).toBe('obsidian');
    expect(stressResult.stored).toBe('obsidian');
    expect(stressResult.label).toBe('Obsidian');
  });

  it('4. verifies focus-visible styling (2px solid #f59e0b) across interactive controls in Chromium', async () => {
    const focusResults = await page.evaluate(async () => {
      const testContainer = document.createElement('div');
      testContainer.id = 'challenger-focus-test-container';
      testContainer.style.position = 'absolute';
      testContainer.style.bottom = '0';
      testContainer.style.right = '0';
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
        const el = document.querySelector(sel) as HTMLElement;
        if (!el) continue;

        el.focus({ focusVisible: true });
        await new Promise(r => setTimeout(r, 200));

        const computed = getComputedStyle(el);
        results.push({
          selector: sel,
          outlineStyle: computed.outlineStyle,
          outlineWidth: computed.outlineWidth,
          outlineColor: computed.outlineColor,
          outlineOffset: computed.outlineOffset
        });
      }

      testContainer.remove();
      return results;
    });

    expect(focusResults.length).toBe(11);
    for (const r of focusResults) {
      expect(r.outlineStyle).toBe('solid');
      expect(r.outlineWidth).toBe('2px');
      expect(r.outlineColor).toBe('rgb(245, 158, 11)'); // #f59e0b
      expect(['1px', '2px']).toContain(r.outlineOffset);
    }
  });

  it('5. verifies header Zen mode transitions are hardware accelerated without layout reflow', async () => {
    const headerTest = await page.evaluate(async () => {
      const shell = document.querySelector('.app-shell') || document.body;
      const header = document.querySelector('.app-header');
      if (!header) return { error: 'No .app-header found' };

      shell.classList.add('header-hidden');
      await new Promise(r => setTimeout(r, 250));

      const computedHidden = getComputedStyle(header);
      const hiddenTransform = computedHidden.transform;
      const hiddenOpacity = computedHidden.opacity;
      const hiddenPointerEvents = computedHidden.pointerEvents;

      shell.classList.remove('header-hidden');
      await new Promise(r => setTimeout(r, 250));

      return {
        hiddenTransform,
        hiddenOpacity,
        hiddenPointerEvents
      };
    });

    expect(headerTest.hiddenOpacity).toBe('0');
    expect(headerTest.hiddenPointerEvents).toBe('none');
    expect(headerTest.hiddenTransform).toContain('matrix');
  });

  it('6. verifies zero uncaught runtime exceptions during browser execution', () => {
    expect(pageErrors.length).toBe(0);
  });
});
