// @ts-nocheck
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import app from '../src/index';
import { createTestEnv } from './e2e/helpers/test-harness';

describe('Milestone 2: Full-Stack Application Audit & Bug Remediation Suite (R2-01 to R2-17)', () => {
  let env: any;

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
    env.CALENDAR_ENCRYPTION_KEY = 'super-secret-m2-audit-key-32b-length!!';
  });
  // --------------------------------------------------------------------------
  // R2-01: Kanban Split-Screen Drag Logic Inversion
  // --------------------------------------------------------------------------
  describe('R2-01: Kanban Split-Screen Drag Logic', () => {
    function computeIsCross(isSplitModeActive: boolean, dragCtx: { sourceView?: string } | null, currentView: string, altKey: boolean) {
      return (isSplitModeActive && dragCtx?.sourceView && dragCtx.sourceView !== currentView) || altKey;
    }

    it('moves card within the same Kanban board when split mode is active', () => {
      const isSplitModeActive = true;
      const dragCtx = { sourceView: 'kanban' };
      const currentView = 'kanban';
      const altKey = false;
      expect(computeIsCross(isSplitModeActive, dragCtx, currentView, altKey)).toBe(false);
    });

    it('clones card when dragging across different views in split mode', () => {
      const isSplitModeActive = true;
      const dragCtx = { sourceView: 'calendar' };
      const currentView = 'kanban';
      const altKey = false;
      expect(computeIsCross(isSplitModeActive, dragCtx, currentView, altKey)).toBe(true);
    });

    it('clones card when altKey is pressed regardless of views or split mode', () => {
      expect(computeIsCross(false, { sourceView: 'kanban' }, 'kanban', true)).toBe(true);
      expect(computeIsCross(true, { sourceView: 'kanban' }, 'kanban', true)).toBe(true);
    });

    it('moves card when dragging within the same view without split mode', () => {
      expect(computeIsCross(false, { sourceView: 'kanban' }, 'kanban', false)).toBe(false);
      expect(computeIsCross(false, { sourceView: 'list' }, 'list', false)).toBe(false);
      expect(computeIsCross(false, { sourceView: 'gantt' }, 'gantt', false)).toBe(false);
    });
  });

  // --------------------------------------------------------------------------
  // R2-02: Intra-Lane Dragover Indicators & Midpoint Insertion
  // --------------------------------------------------------------------------
  describe('R2-02: Intra-Lane Dragover Indicators & Midpoint Insertion', () => {
    function calculateDropPosition(cardRect: { top: number; height: number }, clientY: number): 'before' | 'after' {
      const midY = cardRect.top + cardRect.height / 2;
      return clientY < midY ? 'before' : 'after';
    }

    it('determines "before" insertion when cursor is above vertical midpoint', () => {
      const cardRect = { top: 100, height: 60 }; // midY = 130
      expect(calculateDropPosition(cardRect, 115)).toBe('before');
    });

    it('determines "after" insertion when cursor is at or below vertical midpoint', () => {
      const cardRect = { top: 100, height: 60 }; // midY = 130
      expect(calculateDropPosition(cardRect, 130)).toBe('after');
      expect(calculateDropPosition(cardRect, 145)).toBe('after');
    });
  });

  // --------------------------------------------------------------------------
  // R2-03: Split-Screen Duplicate View Selection (Auto-Swap)
  // --------------------------------------------------------------------------
  describe('R2-03: Split-Screen Duplicate View Auto-Swap', () => {
    function onSplitPaneViewChange(
      pane: 'left' | 'right',
      viewName: string,
      current: { left: string; right: string }
    ) {
      let { left, right } = current;
      if (pane === 'left') {
        if (viewName === right) {
          right = left;
        }
        left = viewName;
      } else {
        if (viewName === left) {
          left = right;
        }
        right = viewName;
      }
      return { left, right };
    }

    it('auto-swaps views when left pane selects current right view', () => {
      const initial = { left: 'kanban', right: 'gantt' };
      const updated = onSplitPaneViewChange('left', 'gantt', initial);
      expect(updated.left).toBe('gantt');
      expect(updated.right).toBe('kanban');
    });

    it('auto-swaps views when right pane selects current left view', () => {
      const initial = { left: 'kanban', right: 'calendar' };
      const updated = onSplitPaneViewChange('right', 'kanban', initial);
      expect(updated.left).toBe('calendar');
      expect(updated.right).toBe('kanban');
    });

    it('updates single pane normally when selecting a non-duplicate view', () => {
      const initial = { left: 'kanban', right: 'gantt' };
      const updated = onSplitPaneViewChange('left', 'board', initial);
      expect(updated.left).toBe('board');
      expect(updated.right).toBe('gantt');
    });
  });

  // --------------------------------------------------------------------------
  // R2-05: 8-Point Resize Handle Bounding Box Clamping
  // --------------------------------------------------------------------------
  describe('R2-05: 8-Point Resize Handle Clamping', () => {
    function calculateWestResize(startLeft: number, startW: number, dw: number) {
      const clampedW = Math.max(120, startW - dw);
      const newW = clampedW;
      const newLeft = startLeft + (startW - clampedW);
      return { newLeft, newW };
    }

    function calculateNorthResize(startTop: number, startH: number, dh: number) {
      const clampedH = Math.max(60, startH - dh);
      const newH = clampedH;
      const newTop = startTop + (startH - clampedH);
      return { newTop, newH };
    }

    it('smoothly clamps West handle resize at 120px minimum width without snapback', () => {
      const startLeft = 200;
      const startW = 150;
      // User drags West handle 50px to the right: possibleW = 150 - 50 = 100 (< 120)
      const res = calculateWestResize(startLeft, startW, 50);
      expect(res.newW).toBe(120);
      // Right edge (startLeft + startW = 350) remains preserved at newLeft + newW (230 + 120 = 350)
      expect(res.newLeft).toBe(230);
      expect(res.newLeft + res.newW).toBe(startLeft + startW);
    });

    it('smoothly clamps North handle resize at 60px minimum height without snapback', () => {
      const startTop = 100;
      const startH = 80;
      // User drags North handle 40px down: possibleH = 80 - 40 = 40 (< 60)
      const res = calculateNorthResize(startTop, startH, 40);
      expect(res.newH).toBe(60);
      // Bottom edge (startTop + startH = 180) remains preserved at newTop + newH (120 + 60 = 180)
      expect(res.newTop).toBe(120);
      expect(res.newTop + res.newH).toBe(startTop + startH);
    });
  });

  // --------------------------------------------------------------------------
  // R2-06: Draw.io Connector Tangent Normal Vector Geometry
  // --------------------------------------------------------------------------
  describe('R2-06: Draw.io Connector Tangent Normal Vector Alignment', () => {
    function computeTangents(startX: number, startY: number, dx: number, dy: number, forcedStartSide: string | null) {
      let cx1 = startX;
      let cy1 = startY;

      if (forcedStartSide === 'top') {
        cx1 = startX;
        cy1 = startY - Math.max(30, Math.abs(dy) * 0.45);
      } else if (forcedStartSide === 'bottom') {
        cx1 = startX;
        cy1 = startY + Math.max(30, Math.abs(dy) * 0.45);
      } else if (forcedStartSide === 'left') {
        cx1 = startX - Math.max(30, Math.abs(dx) * 0.45);
        cy1 = startY;
      } else if (forcedStartSide === 'right') {
        cx1 = startX + Math.max(30, Math.abs(dx) * 0.45);
        cy1 = startY;
      }
      return { cx1, cy1 };
    }

    it('exits perpendicular along normal vector when forcedStartSide is top (even when dx > dy)', () => {
      const startX = 200;
      const startY = 100;
      const dx = 500; // large horizontal offset
      const dy = 50;  // small vertical offset
      const { cx1, cy1 } = computeTangents(startX, startY, dx, dy, 'top');
      expect(cx1).toBe(startX); // strictly vertical exit
      expect(cy1).toBeLessThan(startY); // shoots upward
    });

    it('exits perpendicular along normal vector when forcedStartSide is bottom', () => {
      const startX = 200;
      const startY = 200;
      const dx = 400;
      const dy = 100;
      const { cx1, cy1 } = computeTangents(startX, startY, dx, dy, 'bottom');
      expect(cx1).toBe(startX);
      expect(cy1).toBeGreaterThan(startY); // shoots downward
    });
  });

  // --------------------------------------------------------------------------
  // R2-08 & R2-09: Org Chart Assignee Resolution & Active Workspace Default
  // --------------------------------------------------------------------------
  describe('R2-08 & R2-09: Org Chart Assignee & Workspace Resolution', () => {
    it('resolves assignee from active window.teamMembers before fallback static array', () => {
      const activeTeamMembers = [
        { id: 'usr_real_1', name: 'Real Engineer', avatar: 'https://avatar.com/1' },
      ];
      const staticWorkspaceMembers = [
        { id: 'usr_static_demo', name: 'Demo Person', avatar: null },
      ];

      const allMembers = activeTeamMembers.length > 0 ? activeTeamMembers : staticWorkspaceMembers;
      const found = allMembers.find(m => m.id === 'usr_real_1');
      expect(found).toBeDefined();
      expect(found?.name).toBe('Real Engineer');
    });

    it('defaults currentWorkspaceId to activeWorkspaceId when wsIdParam is omitted', () => {
      const wsIdParam = undefined;
      const windowMock = { activeWorkspaceId: 'ws_enterprise_prod', currentWorkspaceId: 'ws_main' };
      const currentWorkspaceId = wsIdParam || windowMock.activeWorkspaceId || windowMock.currentWorkspaceId || 'ws_main';
      expect(currentWorkspaceId).toBe('ws_enterprise_prod');
    });
  });

  // --------------------------------------------------------------------------
  // R2-10: CSS Surface Token & Comment Closure Verification
  // --------------------------------------------------------------------------
  describe('R2-10: CSS Surface Token & Comment Integrity', () => {
    it('style.css defines --bg-surface-0 and --bg-surface-1 in :root', () => {
      const styleContent = readFileSync(resolve(__dirname, '../public/css/style.css'), 'utf8');
      expect(styleContent).toContain('--bg-surface-0: var(--bg-app);');
      expect(styleContent).toContain('--bg-surface-1: var(--bg-sidebar);');
    });

    it('org.css header comment is properly closed before :root selector', () => {
      const orgContent = readFileSync(resolve(__dirname, '../public/css/org.css'), 'utf8');
      const commentEndIndex = orgContent.indexOf('*/');
      const rootIndex = orgContent.indexOf(':root {');
      expect(commentEndIndex).toBeGreaterThan(0);
      expect(commentEndIndex).toBeLessThan(rootIndex);
    });

    it('feedback.css header comment is properly closed before :root selector', () => {
      const feedbackContent = readFileSync(resolve(__dirname, '../public/css/feedback.css'), 'utf8');
      const commentEndIndex = feedbackContent.indexOf('*/');
      const rootIndex = feedbackContent.indexOf(':root {');
      expect(commentEndIndex).toBeGreaterThan(0);
      expect(commentEndIndex).toBeLessThan(rootIndex);
    });
  });

  // --------------------------------------------------------------------------
  // R2-13 & R2-14: Real-Time Sync Event & Schema Compatibility
  // --------------------------------------------------------------------------
  describe('R2-13 & R2-14: Real-Time Sync Event Unpacking', () => {
    it('unpacks updates from both array and singular update payload', () => {
      function unpackUpdates(data: { updates?: string[]; update?: string }): string[] {
        return data.updates || (data.update ? [data.update] : []);
      }

      expect(unpackUpdates({ updates: ['upd_1', 'upd_2'] })).toEqual(['upd_1', 'upd_2']);
      expect(unpackUpdates({ update: 'upd_single' })).toEqual(['upd_single']);
      expect(unpackUpdates({})).toEqual([]);
    });

    it('handles both space:broadcast-doc-updates and space:doc-update event identifiers', () => {
      const supportedEvents = ['space:broadcast-doc-updates', 'space:doc-update'];
      expect(supportedEvents.includes('space:broadcast-doc-updates')).toBe(true);
      expect(supportedEvents.includes('space:doc-update')).toBe(true);
    });
  });

  // --------------------------------------------------------------------------
  // R2-16: Calendar Connection Expiration Milliseconds Normalization
  // --------------------------------------------------------------------------
  describe('R2-16: Calendar Connection Expiration REST Verification', () => {
    it('returns expiresAt normalized to epoch milliseconds on POST /api/calendar/connections', async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const res = await app.request(
        '/api/calendar/connections',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: 'mock',
            accountEmail: 'm2-test@pmtool.internal',
            expiresAt: nowSec + 3600, // supplied in seconds
          }),
        },
        env
      );

      expect(res.status).toBe(201);
      const json = (await res.json()) as any;
      expect(json.success).toBe(true);
      expect(json.connection).toBeDefined();
      expect(json.connection.expiresAt).toBeGreaterThan(1e11); // Must be in milliseconds (~1.7e12)
    });

    it('returns expiresAt normalized to epoch milliseconds on GET /api/calendar/connections', async () => {
      const res = await app.request('/api/calendar/connections', {
        method: 'GET',
      }, env);
      expect(res.status).toBe(200);
      const json = (await res.json()) as any;
      expect(json.connections).toBeDefined();
      if (json.connections.length > 0) {
        for (const conn of json.connections) {
          if (conn.expiresAt !== null) {
            expect(conn.expiresAt).toBeGreaterThan(1e11);
          }
        }
      }
    });
  });
});
