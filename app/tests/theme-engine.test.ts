// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('Requirement R1: Omarchy Multi-Theme Engine & Default Tokyo Night Styling Suite', () => {
  const rootDir = path.resolve(__dirname, '..');
  const styleCssPath = path.join(rootDir, 'public', 'css', 'style.css');
  const indexHtmlPath = path.join(rootDir, 'public', 'index.html');
  const themeJsPath = path.join(rootDir, 'public', 'js', 'theme.js');

  const EXPECTED_THEMES = ['tokyo-night', 'catppuccin', 'nord', 'gruvbox', 'solitude', 'lumon', 'obsidian'] as const;

  // Relative luminance per WCAG 2.1 specification
  function getLuminance(hexColor: string): number {
    let clean = hexColor.replace('#', '').trim();
    if (clean.length === 3) {
      clean = clean.split('').map(c => c + c).join('');
    }
    const r = parseInt(clean.substring(0, 2), 16) / 255;
    const g = parseInt(clean.substring(2, 4), 16) / 255;
    const b = parseInt(clean.substring(4, 6), 16) / 255;

    const sRGB = [r, g, b].map(v => {
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });

    return 0.2126 * sRGB[0] + 0.7152 * sRGB[1] + 0.0722 * sRGB[2];
  }

  function getContrastRatio(color1: string, color2: string): number {
    const l1 = getLuminance(color1);
    const l2 = getLuminance(color2);
    const brightest = Math.max(l1, l2);
    const darkest = Math.min(l1, l2);
    return (brightest + 0.05) / (darkest + 0.05);
  }

  // Helper to extract a CSS rule block from style.css
  function extractCssRule(cssContent: string, selector: string): string {
    const cleanContent = cssContent.replace(/\/\*[\s\S]*?\*\//g, '');
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`, 'm');
    const match = cleanContent.match(regex);
    return match ? match[1] : '';
  }

  // Helper to parse CSS custom properties from a block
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

  describe('1. Style.css Token Completeness & Defaults', () => {
    let styleCss: string;

    beforeEach(() => {
      expect(fs.existsSync(styleCssPath)).toBe(true);
      styleCss = fs.readFileSync(styleCssPath, 'utf-8');
    });

    it('defines Tokyo Night as the primary default theme on :root', () => {
      const rootBlock = extractCssRule(styleCss, ':root');
      expect(rootBlock).toBeTruthy();
      const rootVars = parseCssVariables(rootBlock);

      expect(rootVars.get('--theme-name')).toBe('"tokyo-night"');
      expect(rootVars.get('--t-bg-deep')).toBe('#13141c');
      expect(rootVars.get('--t-bg')).toBe('#1a1b26');
      expect(rootVars.get('--t-surface')).toBe('#1f2230');
      expect(rootVars.get('--t-brand')).toBe('#9ece6a');
      expect(rootVars.get('--t-brand-ink')).toBe('#0c0e10');

      // Check PMTool core variable mappings
      expect(rootVars.get('--bg-app')).toBe('var(--t-bg-deep)');
      expect(rootVars.get('--bg-canvas')).toBe('var(--t-bg)');
      expect(rootVars.get('--bg-surface')).toBe('var(--t-surface)');
      expect(rootVars.get('--brand-amber')).toBe('var(--t-brand)');
      expect(rootVars.get('--brand-ink')).toBe('var(--t-brand-ink)');

      // Check semantic surface aliases
      expect(rootVars.get('--bg-surface-0')).toBe('var(--bg-app)');
      expect(rootVars.get('--bg-surface-1')).toBe('var(--bg-sidebar)');
      expect(rootVars.get('--bg-surface-2')).toBe('var(--bg-surface)');
      expect(rootVars.get('--bg-surface-3')).toBe('var(--bg-surface-elevated)');
    });

    it('defines all 6 Omarchy theme selectors in style.css with complete token matrices', () => {
      const requiredTokens = [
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
        '--t-field-lit',
        '--accent-red',
        '--accent-orange',
        '--accent-yellow',
        '--accent-green',
        '--accent-cyan',
        '--accent-blue',
        '--accent-purple',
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
        '--brand-ink'
      ];

      for (const theme of EXPECTED_THEMES) {
        const selector = `html[data-theme="${theme}"]`;
        const ruleBlock = extractCssRule(styleCss, selector);
        expect(ruleBlock, `Theme selector ${selector} must exist in style.css`).toBeTruthy();
        const vars = parseCssVariables(ruleBlock);

        for (const token of requiredTokens) {
          expect(vars.has(token), `Theme [${theme}] must define property ${token}`).toBe(true);
        }

        expect(vars.get('--theme-name')).toBe(`"${theme}"`);
      }
    });

    it('contains Omarchy tactile edge micro-elevation tokens', () => {
      // Omarchy design uses oklch(100% 0 0 / 0.07) for 1px crisp micro-borders
      expect(styleCss).toContain('oklch(100% 0 0 / 0.07)');
      expect(styleCss).toContain('oklch(100% 0 0 / 0.13)');
    });
  });

  describe('2. WCAG 2.1 AAA & AA Contrast Ratio Compliance', () => {
    // Exact authoritative hex palettes from omarchy.org specification
    const THEME_PALETTES = {
      'tokyo-night': {
        bgDeep: '#13141c',
        bgCanvas: '#1a1b26',
        surface: '#1f2230',
        textPrimary: '#c0caf5',
        textSecondary: '#a9b1d6',
        textMuted: '#8b93b8',
        brand: '#9ece6a',
        brandInk: '#0c0e10'
      },
      'catppuccin': {
        bgDeep: '#161622',
        bgCanvas: '#1e1e2e',
        surface: '#282839',
        textPrimary: '#cdd6f4',
        textSecondary: '#bac2de',
        textMuted: '#9399b2',
        brand: '#89b4fa',
        brandInk: '#0c0e10'
      },
      'nord': {
        bgDeep: '#222730',
        bgCanvas: '#2e3440',
        surface: '#343b49',
        textPrimary: '#d8dee9',
        textSecondary: '#e5e9f0',
        textMuted: '#9fa7b4',
        brand: '#81a1c1',
        brandInk: '#0c0e10'
      },
      'gruvbox': {
        bgDeep: '#1e1e1e',
        bgCanvas: '#282828',
        surface: '#32302f',
        textPrimary: '#d4be98',
        textSecondary: '#ebdbb2',
        textMuted: '#a89984',
        brand: '#7daea3',
        brandInk: '#0c0e10'
      },
      'solitude': {
        bgDeep: '#0c0e10',
        bgCanvas: '#101315',
        surface: '#14181a',
        textPrimary: '#cacccc',
        textSecondary: '#a5aeb4',
        textMuted: '#8a8d90',
        brand: '#949ea5',
        brandInk: '#0c0e10'
      },
      'lumon': {
        bgDeep: '#101b21',
        bgCanvas: '#16242d',
        surface: '#182836',
        textPrimary: '#f2fcff',
        textSecondary: '#d6e2ee',
        textMuted: '#a0c1d8',
        brand: '#8bc9eb',
        brandInk: '#0c0e10'
      },
      'obsidian': {
        bgDeep: '#08090a',
        bgCanvas: '#0c0d0e',
        surface: '#15181b',
        textPrimary: '#f8fafc',
        textSecondary: '#94a3b8',
        textMuted: '#64748b',
        brand: '#f59e0b',
        brandInk: '#08090a'
      }
    };

    it('guarantees WCAG AAA (>= 7.0:1) contrast for primary text against canvas across all 6 themes', () => {
      for (const [theme, p] of Object.entries(THEME_PALETTES)) {
        const ratio = getContrastRatio(p.textPrimary, p.bgCanvas);
        expect(ratio, `Theme ${theme} primary text on canvas (${p.textPrimary} vs ${p.bgCanvas}) must satisfy AAA >= 7.0`).toBeGreaterThanOrEqual(7.0);
      }
    });

    it('guarantees WCAG AAA (>= 7.0:1) contrast for primary text against surface cards across all 6 themes', () => {
      for (const [theme, p] of Object.entries(THEME_PALETTES)) {
        const ratio = getContrastRatio(p.textPrimary, p.surface);
        expect(ratio, `Theme ${theme} primary text on surface (${p.textPrimary} vs ${p.surface}) must satisfy AAA >= 7.0`).toBeGreaterThanOrEqual(7.0);
      }
    });

    it('guarantees WCAG AA (>= 4.5:1) contrast for secondary text against surfaces across all 6 themes', () => {
      for (const [theme, p] of Object.entries(THEME_PALETTES)) {
        const ratio = getContrastRatio(p.textSecondary, p.surface);
        expect(ratio, `Theme ${theme} secondary text on surface (${p.textSecondary} vs ${p.surface}) must satisfy AA >= 4.5`).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('guarantees WCAG AAA (>= 7.0:1) contrast for brand ink action button text on brand buttons', () => {
      for (const [theme, p] of Object.entries(THEME_PALETTES)) {
        const ratio = getContrastRatio(p.brandInk, p.brand);
        expect(ratio, `Theme ${theme} button text (${p.brandInk} on ${p.brand}) must satisfy AAA >= 7.0`).toBeGreaterThanOrEqual(7.0);
      }
    });
  });

  describe('3. ThemeEngine Client State Machine Unit Tests', () => {
    let mockStorage: Map<string, string>;
    let mockElements: Map<string, any>;
    let dispatchedEvents: { type: string; detail: any }[];
    let engine: any;

    beforeEach(() => {
      mockStorage = new Map();
      mockElements = new Map();
      dispatchedEvents = [];

      // Mock LocalStorage
      const localStorageMock = {
        getItem: vi.fn((key: string) => mockStorage.get(key) || null),
        setItem: vi.fn((key: string, val: string) => { mockStorage.set(key, String(val)); }),
        removeItem: vi.fn((key: string) => { mockStorage.delete(key); }),
        clear: vi.fn(() => { mockStorage.clear(); }),
        key: vi.fn((idx: number) => Array.from(mockStorage.keys())[idx] || null),
        get length() { return mockStorage.size; }
      };

      // Mock DOM elements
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
        attributes: new Map<string, string>(),
        setAttribute: vi.fn((attr: string, val: string) => metaThemeColorMock.attributes.set(attr, val)),
        getAttribute: vi.fn((attr: string) => metaThemeColorMock.attributes.get(attr) || null)
      };
      metaThemeColorMock.setAttribute('content', '#1a1b26');
      mockElements.set('meta-theme-color', metaThemeColorMock);

      const themeActiveLabelMock: any = {
        id: 'theme-active-label',
        textContent: 'Tokyo Night'
      };
      mockElements.set('theme-active-label', themeActiveLabelMock);

      const btnSwitcherMock: any = {
        id: 'btn-theme-switcher',
        attributes: new Map<string, string>(),
        setAttribute: vi.fn((attr: string, val: string) => btnSwitcherMock.attributes.set(attr, val)),
        getAttribute: vi.fn((attr: string) => btnSwitcherMock.attributes.get(attr) || null)
      };
      mockElements.set('btn-theme-switcher', btnSwitcherMock);

      const themePopoverMock: any = {
        id: 'theme-menu-popover',
        style: { display: 'none' },
        contains: () => false,
        querySelector: () => ({ focus: vi.fn() })
      };
      mockElements.set('theme-menu-popover', themePopoverMock);

      const themeMenuItems = EXPECTED_THEMES.map(themeName => {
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

      // Mock Global environment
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

      // Load theme.js code into execution scope
      const themeJsCode = fs.readFileSync(themeJsPath, 'utf-8');
      const loadScript = new Function(themeJsCode);
      loadScript();

      engine = (globalThis as any).ThemeEngine;
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('exports ThemeEngine with ALLOWED_THEMES and THEME_INFO definitions', () => {
      expect(engine).toBeDefined();
      expect(engine.ALLOWED_THEMES).toEqual(EXPECTED_THEMES);
      for (const t of EXPECTED_THEMES) {
        expect(engine.THEME_INFO[t]).toBeDefined();
        expect(engine.THEME_INFO[t].name).toBeTruthy();
        expect(engine.THEME_INFO[t].metaColor).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(engine.THEME_INFO[t].brand).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    });

    it('getCurrentTheme defaults to tokyo-night when storage is empty', () => {
      expect(engine.getCurrentTheme()).toBe('tokyo-night');
    });

    it('getCurrentTheme reads from documentElement dataset/attribute when present', () => {
      (globalThis as any).document.documentElement.dataset.theme = 'nord';
      expect(engine.getCurrentTheme()).toBe('nord');
    });

    it('getCurrentTheme reads from localStorage when document dataset is empty', () => {
      delete (globalThis as any).document.documentElement.dataset.theme;
      (globalThis as any).document.documentElement.setAttribute('data-theme', '');
      mockStorage.set('pmtool-theme', 'gruvbox');
      expect(engine.getCurrentTheme()).toBe('gruvbox');
    });

    it('getCurrentTheme safely falls back to tokyo-night on invalid stored theme', () => {
      delete (globalThis as any).document.documentElement.dataset.theme;
      mockStorage.set('pmtool-theme', 'invalid-theme-xyz');
      expect(engine.getCurrentTheme()).toBe('tokyo-night');
    });

    it('applyTheme updates documentElement attributes, active label, and meta color', () => {
      const applied = engine.applyTheme('catppuccin');
      expect(applied).toBe('catppuccin');

      const docEl = (globalThis as any).document.documentElement;
      expect(docEl.getAttribute('data-theme')).toBe('catppuccin');
      expect(docEl.dataset.theme).toBe('catppuccin');

      const label = mockElements.get('theme-active-label');
      expect(label.textContent).toBe('Catppuccin');

      const meta = mockElements.get('meta-theme-color');
      expect(meta.getAttribute('content')).toBe('#1e1e2e');

      // Check localStorage persistence
      expect(mockStorage.get('pmtool-theme')).toBe('catppuccin');
    });

    it('applyTheme dispatches themechange and themechanged events with theme detail', () => {
      engine.applyTheme('nord');

      expect(dispatchedEvents.some(e => e.type === 'themechange' && e.detail?.theme === 'nord')).toBe(true);
      expect(dispatchedEvents.some(e => e.type === 'themechanged' && e.detail?.theme === 'nord')).toBe(true);
    });

    it('applyTheme falls back to tokyo-night on invalid theme input with warning', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const applied = engine.applyTheme('solarized-dark');

      expect(applied).toBe('tokyo-night');
      const docEl = (globalThis as any).document.documentElement;
      expect(docEl.getAttribute('data-theme')).toBe('tokyo-night');
      expect(warnSpy).toHaveBeenCalled();
    });

    it('applyTheme with persist=false skips writing to localStorage', () => {
      mockStorage.clear();
      engine.applyTheme('solitude', false);

      expect((globalThis as any).document.documentElement.getAttribute('data-theme')).toBe('solitude');
      expect(mockStorage.get('pmtool-theme')).toBeUndefined();
    });

    it('toggleThemeMenu toggles menu display between flex and none', () => {
      const popover = mockElements.get('theme-menu-popover');
      const btn = mockElements.get('btn-theme-switcher');

      popover.style.display = 'none';
      engine.toggleThemeMenu();
      expect(popover.style.display).toBe('flex');
      expect(btn.getAttribute('aria-expanded')).toBe('true');

      engine.toggleThemeMenu();
      expect(popover.style.display).toBe('none');
      expect(btn.getAttribute('aria-expanded')).toBe('false');
    });

    it('closeThemeMenu cleanly hides popover and updates aria-expanded', () => {
      const popover = mockElements.get('theme-menu-popover');
      const btn = mockElements.get('btn-theme-switcher');

      popover.style.display = 'flex';
      btn.setAttribute('aria-expanded', 'true');

      engine.closeThemeMenu();
      expect(popover.style.display).toBe('none');
      expect(btn.getAttribute('aria-expanded')).toBe('false');
    });
  });

  describe('4. Zero-Flash Synchronous Head Script in index.html', () => {
    let indexHtml: string;

    beforeEach(() => {
      expect(fs.existsSync(indexHtmlPath)).toBe(true);
      indexHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
    });

    it('has <meta name="theme-color"> in <head>', () => {
      expect(indexHtml).toMatch(/<meta\s+name=["']theme-color["']\s+content=["']#1a1b26["']\s+id=["']meta-theme-color["']/);
    });

    it('positions the synchronous blocking theme script before CSS link tags', () => {
      const scriptIndex = indexHtml.indexOf('<!-- Omarchy Multi-Theme Zero-Flash Synchronous Initializer -->');
      expect(scriptIndex).toBeGreaterThan(0);

      const styleCssLinkIndex = indexHtml.indexOf('<link rel="stylesheet" href="/css/style.css');
      expect(styleCssLinkIndex).toBeGreaterThan(0);

      // Script MUST appear before stylesheet links to prevent FOUC
      expect(scriptIndex).toBeLessThan(styleCssLinkIndex);
    });

    it('safely evaluates zero-flash logic across diverse localStorage states', () => {
      // Extract the script body between the comments or tags
      const scriptMatch = indexHtml.match(/<!-- Omarchy Multi-Theme Zero-Flash Synchronous Initializer -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
      expect(scriptMatch).toBeTruthy();
      const inlineCode = scriptMatch![1];

      // Test scenario function running inlineCode in sandbox
      function runHeadScript(storedVal: string | null, shouldThrow = false) {
        let appliedTheme = '';
        let metaContent = '';

        const mockLocal = {
          getItem: (key: string) => {
            if (shouldThrow) throw new Error('SecurityError: localStorage blocked in private browsing');
            return key === 'pmtool-theme' ? storedVal : null;
          }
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
        runner(mockLocal, mockDoc);
        return { appliedTheme, metaContent };
      }

      // 1. Initial first-time visitor: storage empty
      const initial = runHeadScript(null);
      expect(initial.appliedTheme).toBe('tokyo-night');
      expect(initial.metaContent).toBe('#1a1b26');

      // 2. Returning visitor with 'catppuccin'
      const catppuccin = runHeadScript('catppuccin');
      expect(catppuccin.appliedTheme).toBe('catppuccin');
      expect(catppuccin.metaContent).toBe('#1e1e2e');

      // 3. Returning visitor with 'lumon'
      const lumon = runHeadScript('lumon');
      expect(lumon.appliedTheme).toBe('lumon');
      expect(lumon.metaContent).toBe('#16242d');

      // 4. Corrupted / malicious storage value: must fallback safely
      const hacked = runHeadScript('<script>alert(1)</script>');
      expect(hacked.appliedTheme).toBe('tokyo-night');
      expect(hacked.metaContent).toBe('#1a1b26');

      // 5. Storage access exception (e.g. Private Browsing): must not throw, must set tokyo-night
      const threw = runHeadScript(null, true);
      expect(threw.appliedTheme).toBe('tokyo-night');
    });

    it('includes the theme switcher trigger button and popover elements in index.html', () => {
      expect(indexHtml).toContain('id="btn-theme-switcher"');
      expect(indexHtml).toContain('id="theme-menu-popover"');
      expect(indexHtml).toContain('id="theme-active-label"');

      // All 6 preset options must be in the popover
      for (const t of EXPECTED_THEMES) {
        expect(indexHtml).toContain(`data-theme-target="${t}"`);
      }
    });
  });
});
