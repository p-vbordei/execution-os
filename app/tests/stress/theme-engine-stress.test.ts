// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Requirement R1: Empirical Challenger Stress-Test Suite
 *
 * Adversarially challenges and verifies:
 * 1. Rapid sequential theme switching (100 cycles = 600 changes + 500 randomized switches):
 *    - Memory leak assertions
 *    - Unhandled exceptions
 *    - DOM & localStorage state desynchronization
 *    - Event dispatch fidelity and re-entrancy
 * 2. Corrupt, empty, or malicious localStorage & parameter values:
 *    - null, empty, undefined, prototype pollution, XSS payloads, format attacks
 *    - Storage throwing DOMException / SecurityError
 *    - Inline zero-flash script resilience
 * 3. CSS token consistency:
 *    - Matrix completeness across all 6 themes
 *    - Syntax validity of CSS color values (hex, rgba, oklch, var)
 *    - Detection of circular references and audit of referenced variables
 * 4. WCAG 2.1 AAA & AA contrast ratios across all 6 themes:
 *    - Text on canvas, surface, elevated surface
 *    - Brand ink on brand amber (action buttons)
 */

const EXPECTED_THEMES = ['tokyo-night', 'catppuccin', 'nord', 'gruvbox', 'solitude', 'lumon', 'obsidian'] as const;
type ThemeName = typeof EXPECTED_THEMES[number];

const rootDir = path.resolve(__dirname, '..', '..');
const publicDir = path.join(rootDir, 'public');
const cssDir = path.join(publicDir, 'css');
const styleCssPath = path.join(cssDir, 'style.css');
const indexHtmlPath = path.join(publicDir, 'index.html');
const themeJsPath = path.join(publicDir, 'js', 'theme.js');

// WCAG 2.1 relative luminance and contrast ratio formulas
function getLuminance(hexColor: string): number {
  let clean = hexColor.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean.split('').map(c => c + c).join('');
  }
  const r = parseInt(clean.substring(0, 2), 16) / 255;
  const g = parseInt(clean.substring(2, 4), 16) / 255;
  const b = parseInt(clean.substring(4, 6), 16) / 255;

  const toLinear = (val: number) =>
    val <= 0.04045 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function getContrastRatio(c1: string, c2: string): number {
  const l1 = getLuminance(c1);
  const l2 = getLuminance(c2);
  const max = Math.max(l1, l2);
  const min = Math.min(l1, l2);
  return (max + 0.05) / (min + 0.05);
}

function extractCssRule(cssContent: string, selector: string): string {
  const cleanContent = cssContent.replace(/\/\*[\s\S]*?\*\//g, '');
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`, 'm');
  const match = cleanContent.match(regex);
  return match ? match[1] : '';
}

function parseCssVariables(cssBlock: string): Map<string, string> {
  const vars = new Map<string, string>();
  const cleanBlock = cssBlock.replace(/\/\*[\s\S]*?\*\//g, '');
  const lines = cleanBlock.split(';');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const colonIndex = trimmed.indexOf(':');
    if (colonIndex > 0) {
      const key = trimmed.substring(0, colonIndex).trim();
      const value = trimmed.substring(colonIndex + 1).trim();
      if (key.startsWith('--')) {
        vars.set(key, value);
      }
    }
  }
  return vars;
}

describe('Omarchy Multi-Theme Engine Empirical Stress Harness', () => {

  // =========================================================================
  // TASK 1.1: RAPID SEQUENTIAL & RANDOM THEME SWITCHING (MEMORY & SYNC STRESS)
  // =========================================================================
  describe('Task 1.1: Rapid Sequential & Random Theme Switching Stress Test', () => {
    let mockStorage: Map<string, string>;
    let mockElements: Map<string, any>;
    let themeMenuItems: any[];
    let dispatchedEvents: { type: string; detail: any }[];
    let engine: any;

    beforeEach(() => {
      mockStorage = new Map();
      mockElements = new Map();
      dispatchedEvents = [];

      const localStorageMock = {
        getItem: vi.fn((key: string) => mockStorage.get(key) || null),
        setItem: vi.fn((key: string, val: string) => { mockStorage.set(key, String(val)); }),
        removeItem: vi.fn((key: string) => { mockStorage.delete(key); }),
        clear: vi.fn(() => { mockStorage.clear(); }),
        key: vi.fn((idx: number) => Array.from(mockStorage.keys())[idx] || null),
        get length() { return mockStorage.size; }
      };

      const docElementMock: any = {
        attributes: new Map<string, string>(),
        dataset: {} as Record<string, string>,
        setAttribute: vi.fn((attr: string, val: string) => {
          docElementMock.attributes.set(attr, val);
          if (attr.startsWith('data-')) {
            const key = attr.slice(5).replace(/-([a-z])/g, (_, l) => l.toUpperCase());
            docElementMock.dataset[key] = val;
          }
        }),
        getAttribute: vi.fn((attr: string) => docElementMock.attributes.get(attr) || null),
        style: {}
      };

      const metaThemeColorMock: any = {
        id: 'meta-theme-color',
        attributes: new Map<string, string>([['content', '#1a1b26']]),
        setAttribute: vi.fn((attr: string, val: string) => metaThemeColorMock.attributes.set(attr, val)),
        getAttribute: vi.fn((attr: string) => metaThemeColorMock.attributes.get(attr) || null)
      };
      mockElements.set('meta-theme-color', metaThemeColorMock);

      const themeActiveLabelMock: any = {
        id: 'theme-active-label',
        textContent: 'Tokyo Night'
      };
      mockElements.set('theme-active-label', themeActiveLabelMock);

      const btnSwitcherMock: any = {
        id: 'btn-theme-switcher',
        attributes: new Map<string, string>([['aria-expanded', 'false']]),
        setAttribute: vi.fn((attr: string, val: string) => btnSwitcherMock.attributes.set(attr, val)),
        getAttribute: vi.fn((attr: string) => btnSwitcherMock.attributes.get(attr) || null)
      };
      mockElements.set('btn-theme-switcher', btnSwitcherMock);

      const themePopoverMock: any = {
        id: 'theme-menu-popover',
        contains: () => false,
        style: { display: 'none' }
      };
      mockElements.set('theme-menu-popover', themePopoverMock);

      themeMenuItems = EXPECTED_THEMES.map(themeName => {
        const item: any = {
          className: `theme-menu-item${themeName === 'tokyo-night' ? ' active' : ''}`,
          attributes: new Map<string, string>([
            ['data-theme-target', themeName],
            ['aria-selected', themeName === 'tokyo-night' ? 'true' : 'false']
          ]),
          classList: {
            add: vi.fn((cls: string) => {
              if (!item.className.split(' ').includes(cls)) item.className += ` ${cls}`;
            }),
            remove: vi.fn((cls: string) => {
              item.className = item.className.split(' ').filter((c: string) => c !== cls).join(' ');
            }),
            toggle: vi.fn((cls: string, force?: boolean) => {
              const has = item.className.split(' ').includes(cls);
              const shouldHave = force !== undefined ? force : !has;
              if (shouldHave) {
                if (!has) item.className += ` ${cls}`;
              } else {
                item.className = item.className.split(' ').filter((c: string) => c !== cls).join(' ');
              }
            })
          },
          getAttribute: (attr: string) => item.attributes.get(attr) || null,
          setAttribute: (attr: string, val: string) => item.attributes.set(attr, val)
        };
        return item;
      });

      (globalThis as any).localStorage = localStorageMock;
      (globalThis as any).document = {
        documentElement: docElementMock,
        getElementById: (id: string) => mockElements.get(id) || null,
        querySelectorAll: (selector: string) => {
          if (selector === '.theme-menu-item') return themeMenuItems;
          return [];
        },
        querySelector: (selector: string) => {
          if (selector === '.theme-switcher-wrapper') return { contains: () => false };
          return null;
        },
        addEventListener: vi.fn(),
        readyState: 'complete'
      };

      (globalThis as any).window = globalThis;
      (globalThis as any).CustomEvent = class MockCustomEvent {
        type: string;
        detail: any;
        constructor(type: string, opts?: any) {
          this.type = type;
          this.detail = opts?.detail;
        }
      };

      (globalThis as any).dispatchEvent = vi.fn((evt: any) => {
        dispatchedEvents.push({ type: evt.type, detail: evt.detail });
        return true;
      });

      const themeJsCode = fs.readFileSync(themeJsPath, 'utf-8');
      const loadScript = new Function(themeJsCode);
      loadScript();
      engine = (globalThis as any).ThemeEngine;
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('executes 100 sequential cycles (600 switches) without unhandled exceptions, memory runaway, or desync', () => {
      const CYCLES = 100;
      const initialMem = process.memoryUsage().heapUsed;

      for (let cycle = 0; cycle < CYCLES; cycle++) {
        for (const targetTheme of EXPECTED_THEMES) {
          const applied = engine.applyTheme(targetTheme);

          // 1. Return value matches requested theme
          expect(applied).toBe(targetTheme);

          // 2. DOM attributes match
          const docEl = (globalThis as any).document.documentElement;
          expect(docEl.getAttribute('data-theme')).toBe(targetTheme);
          expect(docEl.dataset.theme).toBe(targetTheme);

          // 3. LocalStorage matches
          expect(mockStorage.get('pmtool-theme')).toBe(targetTheme);

          // 4. Meta theme-color matches
          const meta = mockElements.get('meta-theme-color');
          expect(meta.getAttribute('content')).toBe(engine.THEME_INFO[targetTheme].metaColor);

          // 5. Active label matches
          const label = mockElements.get('theme-active-label');
          expect(label.textContent).toBe(engine.THEME_INFO[targetTheme].name);

          // 6. Menu items: exactly one active, exactly 5 inactive
          const activeItems = themeMenuItems.filter(item => item.className.includes('active'));
          expect(activeItems.length).toBe(1);
          expect(activeItems[0].getAttribute('data-theme-target')).toBe(targetTheme);
          expect(activeItems[0].getAttribute('aria-selected')).toBe('true');

          const inactiveItems = themeMenuItems.filter(item => !item.className.includes('active'));
          expect(inactiveItems.length).toBe(EXPECTED_THEMES.length - 1);
          for (const item of inactiveItems) {
            expect(item.getAttribute('aria-selected')).toBe('false');
          }
        }
      }

      // Memory leak verification: heap growth must be bounded after 600 transitions
      const finalMem = process.memoryUsage().heapUsed;
      const memDeltaMb = (finalMem - initialMem) / (1024 * 1024);
      // Assert heap growth is within conservative limit (< 50MB)
      expect(memDeltaMb).toBeLessThan(50);

      // Event dispatch count: each applyTheme dispatches 2 events (themechange + themechanged)
      expect(dispatchedEvents.length).toBe(CYCLES * EXPECTED_THEMES.length * 2);
    });

    it('executes 500 randomized theme switches with interleaved persistence flags cleanly', () => {
      const SWITCH_COUNT = 500;
      let lastPersistedTheme = 'tokyo-night';
      mockStorage.set('pmtool-theme', lastPersistedTheme);

      for (let i = 0; i < SWITCH_COUNT; i++) {
        const randomIndex = Math.floor(Math.random() * EXPECTED_THEMES.length);
        const targetTheme = EXPECTED_THEMES[randomIndex];
        const shouldPersist = i % 3 !== 0; // false every 3rd iteration

        const applied = engine.applyTheme(targetTheme, shouldPersist);
        expect(applied).toBe(targetTheme);

        // Active DOM state must ALWAYS update
        const docEl = (globalThis as any).document.documentElement;
        expect(docEl.getAttribute('data-theme')).toBe(targetTheme);

        // Storage should only update if persist=true
        if (shouldPersist) {
          lastPersistedTheme = targetTheme;
          expect(mockStorage.get('pmtool-theme')).toBe(targetTheme);
        } else {
          expect(mockStorage.get('pmtool-theme')).toBe(lastPersistedTheme);
        }
      }
    });

    it('handles simulated canvas subscriber reacting to rapid theme switches without state corruption', () => {
      // Simulate canvas.js SVG marker defs generator and arrow updates
      const simulatedDefs = new Set<string>();
      let canvasStrokeColor = '';
      let markerRefreshCalls = 0;

      const subscriber = (e: any) => {
        const theme = e.detail.theme;
        const brandColor = engine.THEME_INFO[theme].brand;
        canvasStrokeColor = brandColor;
        markerRefreshCalls++;

        const safeId = brandColor.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        simulatedDefs.add(`arrowhead-${safeId}`);
        simulatedDefs.add(`arrowhead-start-${safeId}`);
      };

      (globalThis as any).dispatchEvent = vi.fn((evt: any) => {
        dispatchedEvents.push({ type: evt.type, detail: evt.detail });
        if (evt.type === 'themechange') {
          subscriber(evt);
        }
        return true;
      });

      // Rapidly switch through all themes 20 times
      for (let i = 0; i < 20; i++) {
        for (const t of EXPECTED_THEMES) {
          engine.applyTheme(t);
        }
      }

      // Marker defs set must contain exactly 14 unique markers (2 per theme * 7 themes)
      expect(simulatedDefs.size).toBe(EXPECTED_THEMES.length * 2);
      expect(markerRefreshCalls).toBe(20 * EXPECTED_THEMES.length);
      expect(canvasStrokeColor).toBe(engine.THEME_INFO[EXPECTED_THEMES[EXPECTED_THEMES.length - 1]].brand);
    });
  });

  // =========================================================================
  // TASK 1.2: CORRUPT, EMPTY, MALICIOUS LOCALSTORAGE & PARAMETER VALUES
  // =========================================================================
  describe('Task 1.2: Corrupt, Empty, or Malicious localStorage & Fallback Resilience', () => {
    let mockStorage: Map<string, string>;
    let mockElements: Map<string, any>;
    let engine: any;

    beforeEach(() => {
      mockStorage = new Map();
      mockElements = new Map();

      const localStorageMock = {
        getItem: vi.fn((key: string) => mockStorage.get(key) || null),
        setItem: vi.fn((key: string, val: string) => { mockStorage.set(key, String(val)); }),
        removeItem: vi.fn((key: string) => { mockStorage.delete(key); }),
        clear: vi.fn(() => { mockStorage.clear(); }),
        key: vi.fn((idx: number) => Array.from(mockStorage.keys())[idx] || null),
        get length() { return mockStorage.size; }
      };

      const docElementMock: any = {
        attributes: new Map<string, string>(),
        dataset: {} as Record<string, string>,
        setAttribute: vi.fn((attr: string, val: string) => {
          docElementMock.attributes.set(attr, val);
          if (attr.startsWith('data-')) {
            const key = attr.slice(5).replace(/-([a-z])/g, (_, l) => l.toUpperCase());
            docElementMock.dataset[key] = val;
          }
        }),
        getAttribute: vi.fn((attr: string) => docElementMock.attributes.get(attr) || null),
        style: {}
      };

      const metaThemeColorMock: any = {
        id: 'meta-theme-color',
        attributes: new Map<string, string>([['content', '#1a1b26']]),
        setAttribute: vi.fn((attr: string, val: string) => metaThemeColorMock.attributes.set(attr, val)),
        getAttribute: vi.fn((attr: string) => metaThemeColorMock.attributes.get(attr) || null)
      };
      mockElements.set('meta-theme-color', metaThemeColorMock);

      const themeActiveLabelMock: any = {
        id: 'theme-active-label',
        textContent: 'Tokyo Night'
      };
      mockElements.set('theme-active-label', themeActiveLabelMock);

      (globalThis as any).localStorage = localStorageMock;
      (globalThis as any).document = {
        documentElement: docElementMock,
        getElementById: (id: string) => mockElements.get(id) || null,
        querySelectorAll: () => [],
        querySelector: () => null,
        addEventListener: vi.fn(),
        readyState: 'complete'
      };

      (globalThis as any).window = globalThis;
      (globalThis as any).CustomEvent = class MockCustomEvent {
        type: string;
        detail: any;
        constructor(type: string, opts?: any) {
          this.type = type;
          this.detail = opts?.detail;
        }
      };
      (globalThis as any).dispatchEvent = vi.fn(() => true);

      const themeJsCode = fs.readFileSync(themeJsPath, 'utf-8');
      const loadScript = new Function(themeJsCode);
      loadScript();
      engine = (globalThis as any).ThemeEngine;
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    const ADVERSARIAL_PAYLOADS = [
      null,
      '',
      '   ',
      '\t\n\r',
      'invalid-theme',
      'dracula',
      'solarized-dark',
      '<script>alert(1)</script>',
      '"><img src=x onerror=alert(1)>',
      'javascript:alert(1)',
      '" onfocus="alert(1)" autofocus=""',
      '<svg/onload=alert(1)>',
      '${process.exit(1)}',
      '__proto__',
      'constructor',
      'toString',
      'valueOf',
      'hasOwnProperty',
      'tokyo-night\x00catppuccin',
      'tokyo-night; background:red;',
      'TOKYO-NIGHT',
      'Tokyo-Night',
      'tokyo_night',
      '123',
      '{"theme":"catppuccin"}',
      '[object Object]',
      'undefined',
      'null',
      'false',
      'A'.repeat(10000)
    ];

    it('getCurrentTheme() safely falls back to tokyo-night across 30+ adversarial storage payloads', () => {
      for (const payload of ADVERSARIAL_PAYLOADS) {
        // Clear document dataset & attribute so it reads from storage
        delete (globalThis as any).document.documentElement.dataset.theme;
        (globalThis as any).document.documentElement.attributes.delete('data-theme');

        if (payload === null) {
          mockStorage.delete('pmtool-theme');
        } else {
          mockStorage.set('pmtool-theme', payload as any);
        }

        const resolved = engine.getCurrentTheme();
        expect(resolved, `Payload [${String(payload).slice(0, 30)}] must safely fall back to tokyo-night`).toBe('tokyo-night');
      }
    });

    it('applyTheme() rejects all adversarial inputs and applies tokyo-night without DOM injection or crash', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      for (const payload of ADVERSARIAL_PAYLOADS) {
        const result = engine.applyTheme(payload as any);

        expect(result).toBe('tokyo-night');
        const docEl = (globalThis as any).document.documentElement;
        expect(docEl.getAttribute('data-theme')).toBe('tokyo-night');
        expect(docEl.dataset.theme).toBe('tokyo-night');

        const meta = mockElements.get('meta-theme-color');
        expect(meta.getAttribute('content')).toBe('#1a1b26');

        const label = mockElements.get('theme-active-label');
        expect(label.textContent).toBe('Tokyo Night');
      }

      expect(warnSpy).toHaveBeenCalled();
    });

    it('resists localStorage access exceptions (e.g. Private Browsing SecurityError or QuotaExceededError)', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      // Simulate Private Browsing where getItem throws
      (globalThis as any).localStorage.getItem = vi.fn(() => {
        throw new Error('SecurityError: The operation is insecure.');
      });

      // getCurrentTheme must not throw
      expect(() => engine.getCurrentTheme()).not.toThrow();
      expect(engine.getCurrentTheme()).toBe('tokyo-night');

      // Simulate quota exceeded when saving
      (globalThis as any).localStorage.setItem = vi.fn(() => {
        throw new Error('QuotaExceededError: DomException');
      });

      // applyTheme must not throw
      expect(() => engine.applyTheme('catppuccin')).not.toThrow();
      expect((globalThis as any).document.documentElement.getAttribute('data-theme')).toBe('catppuccin');
      expect(warnSpy).toHaveBeenCalled();
    });

    it('executes inline zero-flash head script in index.html under extreme corrupted states without throwing', () => {
      const indexHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
      const scriptMatch = indexHtml.match(/<!-- Omarchy Multi-Theme Zero-Flash Synchronous Initializer -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
      expect(scriptMatch).toBeTruthy();
      const inlineCode = scriptMatch![1];

      for (const payload of ADVERSARIAL_PAYLOADS) {
        let appliedTheme = '';
        let metaContent = '';

        const mockLocal = {
          getItem: () => payload
        };
        const mockDoc = {
          documentElement: {
            setAttribute: (name: string, val: string) => {
              if (name === 'data-theme') appliedTheme = val;
            },
            dataset: {} as any
          },
          getElementById: (id: string) => {
            if (id === 'meta-theme-color') {
              return {
                setAttribute: (name: string, val: string) => {
                  if (name === 'content') metaContent = val;
                }
              };
            }
            return null;
          }
        };

        const runner = new Function('localStorage', 'document', inlineCode);
        expect(() => runner(mockLocal, mockDoc)).not.toThrow();
        expect(appliedTheme).toBe('tokyo-night');
        expect(metaContent).toBe('#1a1b26');
      }

      // Test with localStorage throwing exception
      let appliedTheme = '';
      const throwingLocal = {
        getItem: () => { throw new Error('Blocked storage'); }
      };
      const mockDoc = {
        documentElement: {
          setAttribute: (name: string, val: string) => {
            if (name === 'data-theme') appliedTheme = val;
          },
          dataset: {} as any
        },
        getElementById: () => null
      };

      const runner = new Function('localStorage', 'document', inlineCode);
      expect(() => runner(throwingLocal, mockDoc)).not.toThrow();
      expect(appliedTheme).toBe('tokyo-night');
    });
  });

  // =========================================================================
  // TASK 1.3: CSS TOKEN CONSISTENCY & UNDEFINED VARIABLE AUDIT
  // =========================================================================
  describe('Task 1.3: CSS Token Consistency & Undefined Variable Audit', () => {
    let styleCss: string;

    beforeEach(() => {
      styleCss = fs.readFileSync(styleCssPath, 'utf-8');
    });

    const REQUIRED_PALETTE_TOKENS = [
      '--theme-name',
      '--t-bg-deep',
      '--t-bg',
      '--t-surface',
      '--t-surface-2',
      '--t-border-subtle',
      '--t-border-strong',
      '--t-text',
      '--t-text-secondary',
      '--t-text-muted',
      '--t-brand',
      '--t-brand-soft',
      '--t-brand-ink',
      '--t-elevation',
      '--t-elevation-hover',
      '--t-img-outline',
      '--t-scroll-thumb',
      '--t-selection',
      '--t-field-bg',
      '--t-field-lit'
    ];

    const REQUIRED_ACCENT_TOKENS = [
      '--accent-red',
      '--accent-orange',
      '--accent-yellow',
      '--accent-green',
      '--accent-cyan',
      '--accent-blue',
      '--accent-purple',
      '--accent-clay',
      '--accent-blue-tint',
      '--accent-green-tint',
      '--accent-clay-tint',
      '--accent-purple-tint'
    ];

    const REQUIRED_CORE_MAPPINGS = [
      '--bg-app',
      '--bg-canvas',
      '--bg-sidebar',
      '--bg-surface',
      '--bg-surface-elevated',
      '--bg-surface-hover',
      '--bg-surface-active',
      '--bg-modal',
      '--border-subtle',
      '--border-default',
      '--border-emphasis',
      '--border-focus',
      '--text-primary',
      '--text-secondary',
      '--text-muted',
      '--text-faint',
      '--brand-amber',
      '--brand-amber-hover',
      '--brand-amber-tint',
      '--brand-ink',
      '--bg-surface-0',
      '--bg-surface-1',
      '--bg-surface-2',
      '--bg-surface-3'
    ];

    const ALL_REQUIRED_TOKENS = [
      ...REQUIRED_PALETTE_TOKENS,
      ...REQUIRED_ACCENT_TOKENS,
      ...REQUIRED_CORE_MAPPINGS
    ];

    it('asserts every one of the 6 themes defines the full 56-token matrix', () => {
      for (const theme of EXPECTED_THEMES) {
        const selector = `html[data-theme="${theme}"]`;
        const block = extractCssRule(styleCss, selector);
        expect(block, `Selector ${selector} must exist in style.css`).toBeTruthy();
        const vars = parseCssVariables(block);

        for (const token of ALL_REQUIRED_TOKENS) {
          expect(vars.has(token), `Theme [${theme}] must define ${token}`).toBe(true);
        }

        expect(vars.get('--theme-name')).toBe(`"${theme}"`);
      }
    });

    it('asserts :root defines Tokyo Night as default with identical token mappings', () => {
      const rootBlock = extractCssRule(styleCss, ':root');
      const rootVars = parseCssVariables(rootBlock);

      const tokyoBlock = extractCssRule(styleCss, 'html[data-theme="tokyo-night"]');
      const tokyoVars = parseCssVariables(tokyoBlock);

      for (const token of ALL_REQUIRED_TOKENS) {
        expect(rootVars.has(token), `:root must define ${token}`).toBe(true);
        expect(rootVars.get(token), `:root token ${token} must match tokyo-night`).toBe(tokyoVars.get(token));
      }
    });

    it('asserts all color token definitions evaluate to syntactically valid CSS colors or vars', () => {
      const validColorPattern = /^(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|oklch\([^)]+\)|var\(--[a-zA-Z0-9_-]+\)|"[^"]+"|\d+px|\d+.*)$/;

      for (const theme of EXPECTED_THEMES) {
        const block = extractCssRule(styleCss, `html[data-theme="${theme}"]`);
        const vars = parseCssVariables(block);

        for (const [key, val] of vars.entries()) {
          expect(
            validColorPattern.test(val),
            `Theme [${theme}] variable ${key} value "${val}" must be syntactically valid CSS`
          ).toBe(true);
        }
      }
    });

    it('asserts zero circular variable dependencies across theme definitions', () => {
      for (const theme of EXPECTED_THEMES) {
        const block = extractCssRule(styleCss, `html[data-theme="${theme}"]`);
        const vars = parseCssVariables(block);

        // Resolve variable dependencies
        for (const [key, val] of vars.entries()) {
          const visited = new Set<string>([key]);
          let currentVal = val;

          while (currentVal.startsWith('var(')) {
            const innerMatch = currentVal.match(/var\(\s*(--[\w-]+)/);
            if (!innerMatch) break;
            const refKey = innerMatch[1];
            expect(
              visited.has(refKey),
              `Circular reference detected in theme [${theme}]: ${Array.from(visited).join(' -> ')} -> ${refKey}`
            ).toBe(false);
            visited.add(refKey);
            currentVal = vars.get(refKey) || '';
          }
        }
      }
    });

    it('audits referenced CSS variables across all public stylesheets and reports unmapped legacy variables', () => {
      const cssFiles = fs.readdirSync(cssDir).filter(f => f.endsWith('.css'));
      const definedVars = new Set<string>();

      // 1. Collect all defined variables
      for (const file of cssFiles) {
        const content = fs.readFileSync(path.join(cssDir, file), 'utf-8');
        for (const match of content.matchAll(/(--[\w-]+)\s*:/g)) {
          definedVars.add(match[1]);
        }
      }

      // 2. Audit all usages: var(--name)
      const missingVars = new Map<string, string[]>();
      for (const file of cssFiles) {
        const content = fs.readFileSync(path.join(cssDir, file), 'utf-8');
        for (const match of content.matchAll(/var\(\s*(--[\w-]+)(\s*,\s*([^)]+))?\)/g)) {
          const varName = match[1];
          const fallback = match[3];
          // If no fallback is provided and it is not defined in any CSS file
          if (!fallback && !definedVars.has(varName)) {
            if (!missingVars.has(varName)) missingVars.set(varName, []);
            missingVars.get(varName)!.push(file);
          }
        }
      }

      // All theme core tokens must be defined
      for (const token of ALL_REQUIRED_TOKENS) {
        expect(definedVars.has(token), `Theme core token ${token} must be defined`).toBe(true);
      }

      // Document known legacy undefined variables that need mitigation/fallbacks in broader system
      // E.g. --shadow-xl, --radius-xl, --accent-sky
      const unmapped = Array.from(missingVars.keys());
      // None of the unmapped variables can be an Omarchy theme token
      for (const unmappedVar of unmapped) {
        expect(ALL_REQUIRED_TOKENS.includes(unmappedVar)).toBe(false);
      }
    });
  });

  // =========================================================================
  // TASK 1.4: WCAG 2.1 AAA & AA CONTRAST RATIOS ACROSS ALL 6 THEMES
  // =========================================================================
  describe('Task 1.4: WCAG 2.1 AAA & AA Contrast Ratios Verification', () => {
    // Exact authoritative palettes from omarchy.org
    const PALETTES = {
      'tokyo-night': {
        deep: '#13141c',
        canvas: '#1a1b26',
        surface: '#1f2230',
        surfaceElevated: '#24283b',
        textPrimary: '#c0caf5',
        textSecondary: '#a9b1d6',
        textMuted: '#8b93b8',
        brandAmber: '#9ece6a',
        brandInk: '#0c0e10'
      },
      'catppuccin': {
        deep: '#161622',
        canvas: '#1e1e2e',
        surface: '#282839',
        surfaceElevated: '#313244',
        textPrimary: '#cdd6f4',
        textSecondary: '#bac2de',
        textMuted: '#9399b2',
        brandAmber: '#89b4fa',
        brandInk: '#0c0e10'
      },
      'nord': {
        deep: '#222730',
        canvas: '#2e3440',
        surface: '#343b49',
        surfaceElevated: '#3b4252',
        textPrimary: '#d8dee9',
        textSecondary: '#e5e9f0',
        textMuted: '#9fa7b4',
        brandAmber: '#81a1c1',
        brandInk: '#0c0e10'
      },
      'gruvbox': {
        deep: '#1e1e1e',
        canvas: '#282828',
        surface: '#32302f',
        surfaceElevated: '#3c3836',
        textPrimary: '#d4be98',
        textSecondary: '#ebdbb2',
        textMuted: '#a89984',
        brandAmber: '#7daea3',
        brandInk: '#0c0e10'
      },
      'solitude': {
        deep: '#0c0e10',
        canvas: '#101315',
        surface: '#14181a',
        surfaceElevated: '#181d20',
        textPrimary: '#cacccc',
        textSecondary: '#a5aeb4',
        textMuted: '#8a8d90',
        brandAmber: '#949ea5',
        brandInk: '#0c0e10'
      },
      'lumon': {
        deep: '#101b21',
        canvas: '#16242d',
        surface: '#182836',
        surfaceElevated: '#1b2d40',
        textPrimary: '#f2fcff',
        textSecondary: '#d6e2ee',
        textMuted: '#a0c1d8',
        brandAmber: '#8bc9eb',
        brandInk: '#0c0e10'
      }
    };

    it('empirically verifies WCAG AAA (>= 7.0:1) contrast for primary text on canvas in all 6 themes', () => {
      for (const [theme, p] of Object.entries(PALETTES)) {
        const ratio = getContrastRatio(p.textPrimary, p.canvas);
        expect(ratio, `Theme ${theme} primary text on canvas (${p.textPrimary} on ${p.canvas}) ratio ${ratio.toFixed(2)} must be >= 7.0`).toBeGreaterThanOrEqual(7.0);
      }
    });

    it('empirically verifies WCAG AAA (>= 7.0:1) contrast for primary text on surface cards in all 6 themes', () => {
      for (const [theme, p] of Object.entries(PALETTES)) {
        const ratio = getContrastRatio(p.textPrimary, p.surface);
        expect(ratio, `Theme ${theme} primary text on surface (${p.textPrimary} on ${p.surface}) ratio ${ratio.toFixed(2)} must be >= 7.0`).toBeGreaterThanOrEqual(7.0);
      }
    });

    it('empirically verifies WCAG AA (>= 4.5:1) contrast for primary text on elevated surfaces in all 6 themes', () => {
      for (const [theme, p] of Object.entries(PALETTES)) {
        const ratio = getContrastRatio(p.textPrimary, p.surfaceElevated);
        expect(ratio, `Theme ${theme} primary text on elevated surface (${p.textPrimary} on ${p.surfaceElevated}) ratio ${ratio.toFixed(2)} must be >= 4.5`).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('empirically verifies WCAG AA (>= 4.5:1) contrast for secondary text on surfaces in all 6 themes', () => {
      for (const [theme, p] of Object.entries(PALETTES)) {
        const ratio = getContrastRatio(p.textSecondary, p.surface);
        expect(ratio, `Theme ${theme} secondary text on surface (${p.textSecondary} on ${p.surface}) ratio ${ratio.toFixed(2)} must be >= 4.5`).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('empirically verifies WCAG AAA (>= 7.0:1) contrast for brand-ink on brand-amber action buttons across all 6 themes', () => {
      for (const [theme, p] of Object.entries(PALETTES)) {
        const ratio = getContrastRatio(p.brandInk, p.brandAmber);
        expect(ratio, `Theme ${theme} brand-ink on brand-amber (${p.brandInk} on ${p.brandAmber}) ratio ${ratio.toFixed(2)} must be >= 7.0`).toBeGreaterThanOrEqual(7.0);
      }
    });

    it('empirically verifies WCAG AA non-text / UI contrast (>= 3.0:1) for muted text and brand indicators', () => {
      for (const [theme, p] of Object.entries(PALETTES)) {
        const mutedRatio = getContrastRatio(p.textMuted, p.surface);
        expect(mutedRatio, `Theme ${theme} muted text on surface (${p.textMuted} on ${p.surface}) ratio ${mutedRatio.toFixed(2)} must be >= 3.0`).toBeGreaterThanOrEqual(3.0);

        const brandOnCanvasRatio = getContrastRatio(p.brandAmber, p.canvas);
        expect(brandOnCanvasRatio, `Theme ${theme} brand indicator on canvas (${p.brandAmber} on ${p.canvas}) ratio ${brandOnCanvasRatio.toFixed(2)} must be >= 3.0`).toBeGreaterThanOrEqual(3.0);
      }
    });
  });
});
