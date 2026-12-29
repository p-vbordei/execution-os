// @ts-nocheck
import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('Milestone 1 UI Challenger Stress Test Suite (Challenger M1-2)', () => {
  const rootDir = path.resolve(__dirname, '..');
  const styleCssPath = path.join(rootDir, 'public', 'css', 'style.css');
  const appJsPath = path.join(rootDir, 'public', 'js', 'app.js');
  const designMdPath = path.resolve(rootDir, '..', 'DESIGN.md');
  const meetingsJsPath = path.join(rootDir, 'public', 'js', 'meetings.js');

  const styleCss = fs.readFileSync(styleCssPath, 'utf8');
  const appJs = fs.readFileSync(appJsPath, 'utf8');
  const designMd = fs.readFileSync(designMdPath, 'utf8');
  const meetingsJs = fs.readFileSync(meetingsJsPath, 'utf8');

  // ===========================================================================
  // CATEGORY 1: SIDEBAR MODES & DIVIDER VISIBILITY
  // ===========================================================================
  describe('Category 1: Sidebar Modes & Divider Visibility', () => {
    it('1.1 style.css correctly hides .sidebar-section-divider in mode-icons and mode-hidden', () => {
      // Must target .app-sidebar.mode-icons and .app-sidebar.mode-hidden
      const dividerRuleRegex = /\.app-sidebar\.mode-icons\s+\.sidebar-section-divider[\s\S]*?display:\s*none/m;
      expect(styleCss).toMatch(dividerRuleRegex);

      const hiddenDividerRuleRegex = /\.app-sidebar\.mode-hidden\s+\.sidebar-section-divider[\s\S]*?display:\s*none/m;
      expect(styleCss).toMatch(hiddenDividerRuleRegex);
    });

    it('1.2 Default/expanded mode displays .sidebar-section-divider with border-top', () => {
      const baseDividerRegex = /\.sidebar-section-divider\s*\{[\s\S]*?border-top:\s*1px\s+solid\s+var\(--border-subtle\)/m;
      expect(styleCss).toMatch(baseDividerRegex);
    });

    it('1.3 app.js toggles mode-icons and mode-hidden classes on #app-sidebar', () => {
      expect(appJs).toContain("sidebar.classList.remove('mode-icons', 'mode-hidden')");
      expect(appJs).toContain("sidebar.classList.add('mode-icons')");
      expect(appJs).toContain("sidebar.classList.add('mode-hidden')");
    });
  });

  // ===========================================================================
  // CATEGORY 2: ZEN MODE HEADER TRANSITIONS & LAYOUT THRASH CONTRACTS
  // ===========================================================================
  describe('Category 2: Zen Mode Header Transitions & Layout Thrash', () => {
    it('2.1 Audits DESIGN.md prohibition on animating margin directly', () => {
      expect(designMd).toContain("**Don't** animate `width`, `height`, `margin`, or `padding` directly");
      expect(designMd).toContain("**Do** hardware-accelerate layout transitions using `transform` and `opacity` to avoid reflow thrash");
    });

    it('2.2 Audits .app-header transition property for margin-top animation (DEFECT-M1-01 Resolved)', () => {
      // Extract .app-header rule block
      const appHeaderMatch = styleCss.match(/\.app-header\s*\{([\s\S]*?)\}/m);
      expect(appHeaderMatch).toBeTruthy();
      const appHeaderBlock = appHeaderMatch[1];

      // Regression prevention: margin-top MUST NOT be animated in transition shorthand
      const hasMarginTopInTransition = /transition:[^;]*margin-top/m.test(appHeaderBlock);
      expect(hasMarginTopInTransition).toBe(false);

      // Assert hardware-accelerated opacity and transform transitions are present
      expect(appHeaderBlock).toMatch(/transition:\s*opacity\s+0\.18s[^;]*,\s*transform\s+0\.18s/);
    });

    it('2.3 Audits .app-shell.header-hidden for double displacement (DEFECT-M1-02 Resolved)', () => {
      const hiddenHeaderMatch = styleCss.match(/\.app-shell\.header-hidden\s+\.app-header\s*\{([\s\S]*?)\}/m);
      expect(hiddenHeaderMatch).toBeTruthy();
      const block = hiddenHeaderMatch[1];

      const hasTransform = /transform:\s*translateY\(-100%\)/.test(block);
      const hasNegativeMargin = /margin-top:\s*-46px/.test(block);

      // Hardware-accelerated transform is retained
      expect(hasTransform).toBe(true);
      // Double displacement prevented: negative margin is removed
      expect(hasNegativeMargin).toBe(false);
    });
  });

  // ===========================================================================
  // CATEGORY 3: TOAST NOTIFICATIONS & WINDOW BINDING CONTRACTS
  // ===========================================================================
  describe('Category 3: Toast Notification Tokenized Borders & Window Binding', () => {
    it('3.1 style.css defines tokenized borders for all toast types', () => {
      expect(styleCss).toMatch(/\.toast-card\.success\s*\{[\s\S]*?border-color:\s*var\(--accent-green/);
      expect(styleCss).toMatch(/\.toast-card\.info\s*\{[\s\S]*?border-color:\s*var\(--accent-blue/);
      expect(styleCss).toMatch(/\.toast-card\.warning\s*\{[\s\S]*?border-color:\s*var\(--brand-amber\)/);
      expect(styleCss).toMatch(/\.toast-card\.error\s*\{[\s\S]*?border-color:\s*var\(--accent-clay/);
    });

    it('3.2 Audits app.js for window.showToast assignment (DEFECT-M1-03 Resolved)', () => {
      // app.js defines export function showToast
      expect(appJs).toContain('export function showToast(');

      // Verify window.showToast = showToast is assigned for global callers
      const hasWindowAssignment = /window\.showToast\s*=\s*showToast/.test(appJs);
      expect(hasWindowAssignment).toBe(true);
    });

    it('3.3 Audits caller files expecting window.showToast', () => {
      // Check meetings.js:1615 unguarded call to window.showToast
      expect(meetingsJs).toContain("window.showToast('Markdown copied to clipboard!','success');");

      // Count total window.showToast references across public/js
      const jsDir = path.join(rootDir, 'public', 'js');
      const files = fs.readdirSync(jsDir).filter(f => f.endsWith('.js'));
      let totalCalls = 0;
      for (const file of files) {
        const content = fs.readFileSync(path.join(jsDir, file), 'utf8');
        const matches = content.match(/window\.showToast/g);
        if (matches) totalCalls += matches.length;
      }

      expect(totalCalls).toBeGreaterThanOrEqual(50);
    });

    it('3.4 Audits showToast for lazy container creation and danger-to-error type mapping', () => {
      // Verifies lazy #toast-container creation if container is missing
      expect(appJs).toContain("document.getElementById('toast-container')");
      expect(appJs).toMatch(/container\s*=\s*document\.createElement\('div'\)/);
      expect(appJs).toContain("container.id = 'toast-container'");

      // Verifies 'danger' type is mapped to 'error'
      expect(appJs).toMatch(/type\s*===\s*'danger'\s*\?\s*'error'/);
    });
  });
});
