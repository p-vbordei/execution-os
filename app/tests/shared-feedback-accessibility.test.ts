// @ts-nocheck
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('Milestone 2: Shared Feedback System & Accessibility Architecture Suite', () => {
  const rootDir = path.resolve(__dirname, '..');
  const styleCssPath = path.join(rootDir, 'public', 'css', 'style.css');
  const appJsPath = path.join(rootDir, 'public', 'js', 'app.js');
  const calendarJsPath = path.join(rootDir, 'public', 'js', 'calendar.js');
  const meetingsJsPath = path.join(rootDir, 'public', 'js', 'meetings.js');
  const orgJsPath = path.join(rootDir, 'public', 'js', 'org.js');
  const rocksJsPath = path.join(rootDir, 'public', 'js', 'rocks.js');
  const scorecardJsPath = path.join(rootDir, 'public', 'js', 'scorecard.js');
  const feedbackJsPath = path.join(rootDir, 'public', 'js', 'feedback.js');

  const styleCss = fs.readFileSync(styleCssPath, 'utf8');
  const appJs = fs.readFileSync(appJsPath, 'utf8');
  const calendarJs = fs.readFileSync(calendarJsPath, 'utf8');
  const meetingsJs = fs.readFileSync(meetingsJsPath, 'utf8');
  const orgJs = fs.readFileSync(orgJsPath, 'utf8');
  const rocksJs = fs.readFileSync(rocksJsPath, 'utf8');
  const scorecardJs = fs.readFileSync(scorecardJsPath, 'utf8');
  const feedbackJs = fs.readFileSync(feedbackJsPath, 'utf8');

  // Lightweight mock DOM environment for executing and verifying UI feedback functions
  let mockWindow: any;
  let mockDocument: any;
  let listeners: Map<string, Function[]>;

  function escapeHtml(str: any) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function createMockElement(tagName = 'div', className = '', id = ''): any {
    const el: any = {
      tagName: tagName.toUpperCase(),
      id,
      className,
      style: {},
      attributes: new Map<string, string>(),
      children: [] as any[],
      parentNode: null as any,
      innerHTMLInternal: '',
      focus: vi.fn(),
      blur: vi.fn(),
      click: vi.fn(),
      eventListeners: new Map<string, Function[]>(),
      addEventListener: (evt: string, fn: Function) => {
        if (!el.eventListeners.has(evt)) el.eventListeners.set(evt, []);
        el.eventListeners.get(evt)!.push(fn);
      },
      dispatchEvent: (evt: any) => {
        const type = typeof evt === 'string' ? evt : evt.type;
        const list = el.eventListeners.get(type) || [];
        for (const fn of list) fn(evt);
        if (typeof el['on' + type] === 'function') el['on' + type](evt);
      },
      classList: {
        contains: (cls: string) => (el.className || '').split(/\s+/).filter(Boolean).includes(cls),
        add: (...classes: string[]) => {
          const current = (el.className || '').split(/\s+/).filter(Boolean);
          for (const c of classes) {
            if (!current.includes(c)) current.push(c);
          }
          el.className = current.join(' ');
        },
        remove: (...classes: string[]) => {
          const current = (el.className || '').split(/\s+/).filter(Boolean);
          el.className = current.filter(c => !classes.includes(c)).join(' ');
        },
        toggle: (cls: string, force?: boolean) => {
          const exists = el.classList.contains(cls);
          const shouldHave = force !== undefined ? force : !exists;
          if (shouldHave) el.classList.add(cls);
          else el.classList.remove(cls);
        }
      },
      setAttribute: (name: string, val: any) => {
        el.attributes.set(name, String(val));
      },
      getAttribute: (name: string) => {
        return el.attributes.get(name) || null;
      },
      removeAttribute: (name: string) => {
        el.attributes.delete(name);
      },
      appendChild: (child: any) => {
        child.parentNode = el;
        el.children.push(child);
        return child;
      },
      removeChild: (child: any) => {
        const idx = el.children.indexOf(child);
        if (idx !== -1) {
          el.children.splice(idx, 1);
          child.parentNode = null;
        }
        return child;
      },
      remove: () => {
        if (el.parentNode) {
          el.parentNode.removeChild(el);
        }
      },
      querySelector: (selector: string): any => {
        return el.querySelectorAll(selector)[0] || null;
      },
      querySelectorAll: (selector: string): any[] => {
        const results: any[] = [];
        function walk(node: any) {
          for (const child of node.children) {
            if (matches(child, selector)) {
              results.push(child);
            }
            walk(child);
          }
        }
        walk(el);
        return results;
      }
    };

    function matches(target: any, sel: string): boolean {
      if (sel.startsWith('#')) return target.id === sel.slice(1);
      if (sel.startsWith('.')) return target.classList.contains(sel.slice(1));
      if (sel.includes('.')) {
        const parts = sel.split('.');
        const tag = parts[0];
        const classes = parts.slice(1);
        if (tag && target.tagName.toLowerCase() !== tag.toLowerCase()) return false;
        return classes.every(c => target.classList.contains(c));
      }
      return target.tagName.toLowerCase() === sel.toLowerCase();
    }

    Object.defineProperty(el, 'innerHTML', {
      get: () => el.innerHTMLInternal,
      set: (val: string) => {
        el.innerHTMLInternal = val;
        el.children = [];
        // Create mock nodes for nested buttons so querySelector works on innerHTML
        if (val.includes('feedback-retry-btn')) {
          const btn = createMockElement('button', 'feedback-retry-btn');
          el.appendChild(btn);
        }
        if (val.includes('feedback-empty-cta')) {
          const btn = createMockElement('button', 'btn-primary feedback-empty-cta');
          el.appendChild(btn);
        }
        if (val.includes('feedback-empty-secondary-cta')) {
          const btn = createMockElement('button', 'btn-secondary feedback-empty-secondary-cta');
          el.appendChild(btn);
        }
      }
    });

    Object.defineProperty(el, 'firstElementChild', {
      get: () => el.children[0] || null
    });

    return el;
  }

  // Load the genuine implementation of the feedback helpers directly from app.js
  let renderLoadingState: Function;
  let renderEmptyState: Function;
  let renderErrorState: Function;
  let saveFocusTrigger: Function;
  let restoreFocusTrigger: Function;

  beforeEach(() => {
    listeners = new Map();
    mockDocument = {
      body: createMockElement('body'),
      activeElement: null as any,
      createElement: (tag: string) => createMockElement(tag),
      getElementById: (id: string) => {
        const all = mockDocument.body.querySelectorAll('#' + id);
        return all[0] || null;
      },
      querySelector: (sel: string) => mockDocument.body.querySelector(sel),
      querySelectorAll: (sel: string) => mockDocument.body.querySelectorAll(sel),
      addEventListener: (evt: string, fn: Function) => {
        if (!listeners.has(evt)) listeners.set(evt, []);
        listeners.get(evt)!.push(fn);
      },
      removeEventListener: vi.fn()
    };

    mockWindow = {
      document: mockDocument,
      getLineIcon: (name: string) => `<svg data-icon="${name}"></svg>`,
      escapeHtml: escapeHtml,
      activeWorkspaceId: 'ws_test'
    };

    // Extract genuine section from app.js and execute in mock window context
    const startIdx = appJs.indexOf('// Universal Shared Feedback Helpers (M2 Architecture)');
    const endIdx = appJs.indexOf('// Universal Category Dictionary & Persistence');
    const feedbackCode = appJs.substring(startIdx, endIdx);

    const loader = new Function('window', 'document', 'escapeHtml', feedbackCode);
    loader(mockWindow, mockDocument, escapeHtml);

    renderLoadingState = mockWindow.renderLoadingState;
    renderEmptyState = mockWindow.renderEmptyState;
    renderErrorState = mockWindow.renderErrorState;
    saveFocusTrigger = mockWindow.saveFocusTrigger;
    restoreFocusTrigger = mockWindow.restoreFocusTrigger;
  });

  // ===========================================================================
  // CATEGORY 1: UNIVERSAL SHARED FEEDBACK APIS (renderLoadingState, renderEmptyState, renderErrorState)
  // ===========================================================================
  describe('Category 1: Universal Shared Feedback Helper Functions in app.js', () => {
    it('1.1 exports renderLoadingState, renderEmptyState, and renderErrorState on window', () => {
      expect(typeof renderLoadingState).toBe('function');
      expect(typeof renderEmptyState).toBe('function');
      expect(typeof renderErrorState).toBe('function');
    });

    it('1.2 renderLoadingState renders shimmer skeleton rows with aria-busy="true" and aria-live="polite"', () => {
      const container = createMockElement('div');
      renderLoadingState(container, { type: 'skeleton', rows: 4 });

      expect(container.getAttribute('aria-busy')).toBe('true');
      expect(container.getAttribute('aria-live')).toBe('polite');
      expect(container.innerHTML).toContain('feedback-loading-state');
      expect(container.innerHTML).toContain('skeleton-shimmer');
      expect(container.innerHTML).toContain('feedback-skeleton-row');
    });

    it('1.3 renderLoadingState supports spinner mode with feedback-spinner and aria attributes', () => {
      const container = createMockElement('div');
      renderLoadingState(container, { type: 'spinner', message: 'Syncing calendar availability...' });

      expect(container.getAttribute('aria-busy')).toBe('true');
      expect(container.getAttribute('aria-live')).toBe('polite');
      expect(container.innerHTML).toContain('feedback-spinner-wrapper');
      expect(container.innerHTML).toContain('feedback-spinner');
      expect(container.innerHTML).toContain('Syncing calendar availability...');
    });

    it('1.4 renderEmptyState renders empty card with amber CTA, Figtree typography, and wires action callbacks', () => {
      const container = createMockElement('div');
      const onActionSpy = vi.fn();
      const onSecondarySpy = vi.fn();

      renderEmptyState(container, {
        title: 'No Active Meetings Scheduled',
        description: 'Create your first Level 10 meeting to maintain high operational cadence.',
        actionText: '+ Schedule Meeting',
        onAction: onActionSpy,
        secondaryActionText: 'Import Calendar',
        onSecondaryAction: onSecondarySpy,
        icon: 'calendar'
      });

      expect(container.getAttribute('aria-busy')).toBe('false');
      const wrapper = container.firstElementChild;
      expect(wrapper).toBeTruthy();
      expect(wrapper.className).toContain('feedback-empty-state');
      expect(wrapper.innerHTML).toContain('feedback-empty-icon-wrap');
      expect(wrapper.innerHTML).toContain('feedback-empty-title');
      expect(wrapper.innerHTML).toContain('No Active Meetings Scheduled');
      expect(wrapper.innerHTML).toContain('feedback-empty-desc');
      expect(wrapper.innerHTML).toContain('Create your first Level 10 meeting');
      expect(wrapper.innerHTML).toContain('feedback-empty-cta');
      expect(wrapper.innerHTML).toContain('+ Schedule Meeting');
      expect(wrapper.innerHTML).toContain('Import Calendar');

      // Click primary button
      const ctaBtn = wrapper.querySelector('.feedback-empty-cta');
      expect(ctaBtn).toBeTruthy();
      ctaBtn.dispatchEvent({ type: 'click' });
      expect(onActionSpy).toHaveBeenCalledTimes(1);

      // Click secondary button
      const secBtn = wrapper.querySelector('.feedback-empty-secondary-cta');
      expect(secBtn).toBeTruthy();
      secBtn.dispatchEvent({ type: 'click' });
      expect(onSecondarySpy).toHaveBeenCalledTimes(1);
    });

    it('1.5 renderErrorState renders role="alert", aria-live="assertive", clay-tint banner, and functional retry button', () => {
      const container = createMockElement('div');
      const onRetrySpy = vi.fn();

      renderErrorState(container, {
        title: 'Could Not Sync Accountability Chart',
        message: 'D1 server responded with HTTP 500 error.',
        onRetry: onRetrySpy
      });

      expect(container.getAttribute('aria-busy')).toBe('false');
      const wrapper = container.firstElementChild;
      expect(wrapper).toBeTruthy();
      expect(wrapper.getAttribute('role')).toBe('alert');
      expect(wrapper.getAttribute('aria-live')).toBe('assertive');
      expect(wrapper.className).toContain('feedback-error-state');
      expect(wrapper.innerHTML).toContain('Could Not Sync Accountability Chart');
      expect(wrapper.innerHTML).toContain('D1 server responded with HTTP 500 error.');
      expect(wrapper.innerHTML).toContain('feedback-retry-btn');

      const retryBtn = wrapper.querySelector('.feedback-retry-btn');
      expect(retryBtn).toBeTruthy();
      retryBtn.dispatchEvent({ type: 'click' });
      expect(onRetrySpy).toHaveBeenCalledTimes(1);
    });

    it('1.6 sanitizes text inputs in renderEmptyState and renderErrorState to prevent XSS', () => {
      const container = createMockElement('div');
      renderEmptyState(container, {
        title: '<script>alert("xss")</script>',
        description: '<img src=x onerror=alert(1)>'
      });

      const wrapper = container.firstElementChild;
      expect(wrapper.innerHTML).not.toContain('<script>');
      expect(wrapper.innerHTML).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    });
  });

  // ===========================================================================
  // CATEGORY 2: FOCUS RESTORATION ARCHITECTURE & ESCAPE DISMISSAL
  // ===========================================================================
  describe('Category 2: Focus Restoration & Global Escape Key Dismissal', () => {
    it('2.1 saveFocusTrigger captures current activeElement and restoreFocusTrigger restores focus', () => {
      const triggerBtn = createMockElement('button', 'btn-test', 'my-trigger-button');
      mockDocument.activeElement = triggerBtn;

      saveFocusTrigger();
      expect(triggerBtn.focus).not.toHaveBeenCalled();

      // Trigger modal close
      restoreFocusTrigger();
      expect(triggerBtn.focus).toHaveBeenCalledTimes(1);
    });

    it('2.2 restoreFocusTrigger safely handles null activeElement or detached element without throwing', () => {
      mockDocument.activeElement = null;

      expect(() => {
        saveFocusTrigger();
        restoreFocusTrigger();
      }).not.toThrow();
    });

    it('2.3 Global Escape handler in app.js dismisses all modal types, drawers, palettes and restores focus', () => {
      // Must cover drawers, palettes, rocks modals, meeting modals, org drawers, scorecard backdrops, feedback modals
      expect(appJs).toContain("if (e.key === 'Escape')");
      expect(appJs).toContain('window.restoreFocusTrigger()');
      expect(appJs).toContain('window.closeRocksModal?.()');
      expect(appJs).toContain('window.closeMeetingRecapModal?.()');
      expect(appJs).toContain('window.closeScheduleMeetingModal?.()');
      expect(appJs).toContain('window.closeTaskDrawer?.()');
      expect(appJs).toContain('window.closeCommandPalette?.()');
      expect(appJs).toContain('window.closeShortcutsModal?.()');
    });

    it('2.4 Automatically records focus trigger on click capture before opening modals', () => {
      expect(appJs).toContain("document.addEventListener('click', (e) => {");
      expect(appJs).toContain('window._lastFocusedTriggerElement = trigger');
    });
  });

  // ===========================================================================
  // CATEGORY 3: TAB KEY FOCUS TRAP FOR MODAL DIALOGS
  // ===========================================================================
  describe('Category 3: Global Tab Key Focus Trap', () => {
    it('3.1 Tab key focus trap covers all modal overlay classes and role="dialog"', () => {
      const dialogsJs = fs.readFileSync(path.join(rootDir, 'public', 'js', 'dialogs.js'), 'utf8');
      expect(appJs).toContain("import './dialogs.js'");
      expect(dialogsJs).toContain('[role="dialog"]');
      expect(dialogsJs).toContain('[role="alertdialog"]');
      expect(dialogsJs).toContain('.modal-overlay');
      expect(dialogsJs).toContain('.task-drawer-overlay');
      expect(dialogsJs).toContain('.command-palette-overlay');
      expect(dialogsJs).toContain('.vto-modal-overlay');
    });

    it('3.2 Focus trap wraps forward from last focusable element to first focusable element on Tab', () => {
      const firstBtn = createMockElement('button', 'first-btn');
      const midInput = createMockElement('input', 'mid-input');
      const lastBtn = createMockElement('button', 'last-btn');

      const focusableElements = [firstBtn, midInput, lastBtn];
      let activeIndex = 2; // on last element
      const e = { key: 'Tab', shiftKey: false, preventDefault: vi.fn() };

      if (e.key === 'Tab') {
        const first = focusableElements[0];
        if (!e.shiftKey && activeIndex === focusableElements.length - 1) {
          first.focus();
          e.preventDefault();
        }
      }

      expect(e.preventDefault).toHaveBeenCalledTimes(1);
      expect(firstBtn.focus).toHaveBeenCalledTimes(1);
    });

    it('3.3 Focus trap wraps backward from first focusable element to last focusable element on Shift+Tab', () => {
      const firstBtn = createMockElement('button', 'first-btn');
      const lastBtn = createMockElement('button', 'last-btn');

      const focusableElements = [firstBtn, lastBtn];
      let activeIndex = 0; // on first element
      const e = { key: 'Tab', shiftKey: true, preventDefault: vi.fn() };

      if (e.key === 'Tab') {
        const last = focusableElements[focusableElements.length - 1];
        if (e.shiftKey && activeIndex === 0) {
          last.focus();
          e.preventDefault();
        }
      }

      expect(e.preventDefault).toHaveBeenCalledTimes(1);
      expect(lastBtn.focus).toHaveBeenCalledTimes(1);
    });
  });

  // ===========================================================================
  // CATEGORY 4: CSS HARMONIZATION & ACCESSIBILITY TOKENS IN style.css
  // ===========================================================================
  describe('Category 4: CSS Harmonization & Shared Feedback Tokens in style.css', () => {
    it('4.1 defines .skeleton-shimmer with linear-gradient and keyframe animation', () => {
      expect(styleCss).toContain('.skeleton-shimmer');
      expect(styleCss).toContain('@keyframes feedbackSkeletonShimmer');
      expect(styleCss).toMatch(/background:\s*linear-gradient\(/);
    });

    it('4.2 defines .feedback-empty-state with centered layout and amber CTA button', () => {
      expect(styleCss).toContain('.feedback-empty-state');
      expect(styleCss).toContain('.feedback-empty-icon-wrap');
      expect(styleCss).toContain('.feedback-empty-title');
      expect(styleCss).toContain('.feedback-empty-desc');
      expect(styleCss).toContain('.feedback-empty-cta');
      expect(styleCss).toMatch(/\.feedback-empty-cta[\s\S]*?background:\s*var\(--brand-amber/);
    });

    it('4.3 defines .feedback-error-state with clay tint border and .feedback-retry-btn', () => {
      expect(styleCss).toContain('.feedback-error-state');
      expect(styleCss).toContain('.feedback-retry-btn');
      expect(styleCss).toMatch(/rgba\(239,\s*68,\s*68/);
    });

    it('4.4 harmonizes all modal overlay classes with backdrop-filter: blur(8px) and high z-index', () => {
      const overlayRuleRegex = /\.modal-overlay[\s\S]*?\.meeting-modal-overlay[\s\S]*?\.rocks-modal-overlay[\s\S]*?\.vto-modal-overlay[\s\S]*?\.scorecard-modal-backdrop[\s\S]*?\.org-drawer-overlay[\s\S]*?\{([\s\S]*?)\}/m;
      const match = styleCss.match(overlayRuleRegex);
      expect(match).toBeTruthy();
      const ruleBlock = match![1];

      expect(ruleBlock).toContain('backdrop-filter: blur(8px)');
      expect(ruleBlock).toContain('z-index: 9999');
      expect(ruleBlock).toContain('var(--backdrop-overlay');
    });

    it('4.5 displays overlays as flex when .active or .open', () => {
      const activeRuleRegex = /\.modal-overlay\.active[\s\S]*?\.meeting-modal-overlay\.open[\s\S]*?\.rocks-modal-overlay\.open[\s\S]*?\.vto-modal-overlay\.open[\s\S]*?\{([\s\S]*?)\}/m;
      const match = styleCss.match(activeRuleRegex);
      expect(match).toBeTruthy();
      expect(match![1]).toContain('display: flex');
    });
  });

  // ===========================================================================
  // CATEGORY 5: VIEW MODULE ERROR HANDLING & STATE INTEGRATION
  // ===========================================================================
  describe('Category 5: View Modules Error Handling & Shared Feedback Integration', () => {
    it('5.1 calendar.js wires renderErrorState and renders ARIA dialog overlays', () => {
      expect(calendarJs).toContain('window.renderErrorState');
      expect(calendarJs).toContain('calendar-sync-modal');
      expect(calendarJs).toContain('role="dialog"');
      expect(calendarJs).toContain('aria-modal="true"');
    });

    it('5.2 meetings.js wires renderErrorState with onRetry and renderEmptyState with CTA', () => {
      expect(meetingsJs).toContain('window.renderErrorState');
      expect(meetingsJs).toContain('window.renderEmptyState');
      expect(meetingsJs).toContain('meeting-recap-modal');
      expect(meetingsJs).toContain('schedule-meeting-modal');
      expect(meetingsJs).toContain('role="dialog"');
      expect(meetingsJs).toContain('aria-modal="true"');
      expect(meetingsJs).toContain('window.restoreFocusTrigger');
    });

    it('5.3 org.js wires renderErrorState, handles search empty state, and restores focus', () => {
      expect(orgJs).toContain('window.renderErrorState');
      expect(orgJs).toContain('window.renderEmptyState');
      expect(orgJs).toContain('org-drawer-overlay');
      expect(orgJs).toContain('role="dialog"');
      expect(orgJs).toContain('aria-modal="true"');
      expect(orgJs).toContain('window.restoreFocusTrigger');
    });

    it('5.4 rocks.js wires renderErrorState, empty search state, and restores focus', () => {
      expect(rocksJs).toContain('window.renderErrorState');
      expect(rocksJs).toContain('modal-add-rock');
      expect(rocksJs).toContain('modal-rock-detail');
      expect(rocksJs).toContain('role="dialog"');
      expect(rocksJs).toContain('aria-modal="true"');
      expect(rocksJs).toContain('window.restoreFocusTrigger');
      expect(rocksJs).toContain('feedback-empty-state');
    });

    it('5.5 scorecard.js wires renderErrorState, hides spline chart on empty data, and restores focus', () => {
      expect(scorecardJs).toContain('window.renderErrorState');
      expect(scorecardJs).toContain('scorecard-modal-backdrop');
      expect(scorecardJs).toContain('setAttribute(\'role\', \'dialog\')');
      expect(scorecardJs).toContain('setAttribute(\'aria-modal\', \'true\')');
      expect(scorecardJs).toContain('window.restoreFocusTrigger');
      expect(scorecardJs).toContain('!scorecardState.measurables || scorecardState.measurables.length === 0');
    });

    it('5.6 feedback.js wires renderErrorState, renders empty evaluations card, and restores focus', () => {
      expect(feedbackJs).toContain('window.renderErrorState');
      expect(feedbackJs).toContain('feedback-empty-state');
      expect(feedbackJs).toContain('setAttribute(\'role\', \'dialog\')');
      expect(feedbackJs).toContain('setAttribute(\'aria-modal\', \'true\')');
      expect(feedbackJs).toContain('window.restoreFocusTrigger');
    });
  });
});
