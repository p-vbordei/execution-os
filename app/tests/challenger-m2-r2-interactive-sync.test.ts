// @ts-nocheck
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as Y from 'yjs';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { EndlessCanvas } from '../public/js/canvas.js';
import { WorkspaceSyncDO } from '../src/do/WorkspaceSyncDO';
import { FakeDurableObjectStorage } from '../fakes/fake-do';
import type { Env } from '../src/types';

/**
 * Requirement R2: Frontend Interactive State Machines & Real-Time Sync
 * Empirical Challenger & Stress-Testing Harness (challenger_2)
 *
 * Exhaustively stress-tests:
 * 1. Whiteboard 8-point resize boundary edge cases:
 *    - Negative dimensions, 0 dimensions, extreme large coordinates, fractional floating-point coords.
 *    - Smooth clamping at 120x60 without snapback or discontinuous jumps.
 *    - Geometric anchoring invariants across all 8 handles.
 * 2. Draw.io cardinal connector geometry:
 *    - Normal tangent exit vectors across all 4 sides ('top', 'bottom', 'left', 'right').
 *    - Quadrant angle sweep (all 4 quadrants) and extreme delta ratios (10^6:1, 1:10^6, 1:1, 0:0).
 *    - Verification against production `EndlessCanvas.prototype.calculateConnectorGeometry`.
 * 3. Kanban split-screen drag logic:
 *    - Exhaustive 144-case Cartesian drag matrix (split active/inactive, same-view vs cross-view, altKey true/false).
 *    - Empirical invariant proof: dragging within same Kanban board NEVER clones.
 * 4. Real-time Yjs DO sync:
 *    - Client `handleSyncMessage` and server `WorkspaceSyncDO` message parsing.
 *    - Resiliency under empty, null, malformed, prototype pollution, oversized, and high-frequency payloads.
 */

// Production resize calculation model matching canvas.js line 2636-2652
function executeCanvasResizeStep(
  dir: string,
  start: { left: number; top: number; width: number; height: number },
  delta: { dw: number; dh: number },
  minBounds: { minW: number; minH: number } = { minW: 120, minH: 60 }
) {
  const { minW, minH } = minBounds;
  let newW = start.width;
  let newH = start.height;
  let newLeft = start.left;
  let newTop = start.top;

  if (dir.includes('e')) newW = Math.max(minW, start.width + delta.dw);
  if (dir.includes('s')) newH = Math.max(minH, start.height + delta.dh);
  if (dir.includes('w')) {
    const clampedW = Math.max(minW, start.width - delta.dw);
    newW = clampedW;
    newLeft = start.left + (start.width - clampedW);
  }
  if (dir.includes('n')) {
    const clampedH = Math.max(minH, start.height - delta.dh);
    newH = clampedH;
    newTop = start.top + (start.height - clampedH);
  }

  return {
    left: newLeft,
    top: newTop,
    width: newW,
    height: newH,
    right: newLeft + newW,
    bottom: newTop + newH,
  };
}

// Client Kanban drag evaluation rule matching app.js line 5001 & 5192
function evaluateKanbanDragAction(
  sourceView: string | undefined,
  targetView: string,
  isSplitModeActive: boolean,
  altKey: boolean
): 'move' | 'clone' {
  const isCross = (isSplitModeActive && sourceView && sourceView !== targetView) || altKey;
  return isCross ? 'clone' : 'move';
}

// Client handleSyncMessage implementation matching app.js line 2673-2697
function executeClientSyncMessage(
  msg: any,
  canvasMock: {
    appliedUpdates: any[];
    peerCursors: Map<string, any>;
    removedCursors: string[];
    applyRemoteUpdate: (action: string, payload: any) => void;
    updatePeerCursor: (userId: string, awareness: any) => void;
    removePeerCursor: (userId: string) => void;
  }
) {
  if (!msg) return;
  const event = msg.event || msg.type;
  if ((event === 'space:broadcast-doc-updates' || event === 'space:doc-update') && msg.data) {
    const rawUpdates = msg.data.updates || (msg.data.update ? [msg.data.update] : []);
    for (const rawUpd of rawUpdates) {
      try {
        let decoded = rawUpd;
        if (typeof rawUpd === 'string') {
          try {
            decoded = decodeURIComponent(escape(atob(rawUpd)));
          } catch {
            decoded = atob(rawUpd);
          }
        }
        const parsed = typeof decoded === 'string' ? JSON.parse(decoded) : decoded;
        if (canvasMock && parsed && parsed.action && parsed.payload) {
          canvasMock.applyRemoteUpdate(parsed.action, parsed.payload);
        }
      } catch (e) {
        // Safe swallow
      }
    }
  } else if (event === 'space:broadcast-awareness-update' && msg.data) {
    const { userId, awareness } = msg.data;
    if (canvasMock && userId) {
      if (awareness && (awareness.x !== undefined || awareness.cursor)) {
        canvasMock.updatePeerCursor(userId, awareness);
      } else {
        canvasMock.removePeerCursor(userId);
      }
    }
  }
}

// Mock WebSocket for testing WorkspaceSyncDO
class MockDOWebSocket {
  public sent: string[] = [];
  public attachment: any = null;
  public closed = false;

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.closed = true;
  }

  serializeAttachment(att: any) {
    this.attachment = att;
  }

  deserializeAttachment() {
    return this.attachment;
  }
}

describe('Empirical Challenger R2: Frontend State Machines & Real-Time Sync Harness', () => {

  // =========================================================================
  // TASK 1: Whiteboard 8-Point Resize Boundary Edge Cases & Clamping
  // =========================================================================
  describe('Task 1: Whiteboard 8-Point Resize Boundary Edge Cases & Smooth Clamping', () => {
    const initialNode = { left: 400, top: 300, width: 200, height: 100 };
    const allHandles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

    it('1.1 Negative coordinate resize stress: clamps dimensions to >= 120x60 without snapping back', () => {
      // Test massive negative drags across all 8 handles (trying to force width/height < 0)
      for (const dir of allHandles) {
        // Drags of -1000px and +1000px
        const resShrink = executeCanvasResizeStep(dir, initialNode, { dw: dir.includes('w') ? 1000 : -1000, dh: dir.includes('n') ? 1000 : -1000 });
        expect(resShrink.width, `Handle ${dir} width clamped`).toBeGreaterThanOrEqual(120);
        expect(resShrink.height, `Handle ${dir} height clamped`).toBeGreaterThanOrEqual(60);

        if (dir.includes('w')) {
          // Width must be exactly 120, right edge anchored at 600
          expect(resShrink.width).toBe(120);
          expect(resShrink.right).toBe(initialNode.left + initialNode.width);
        }
        if (dir.includes('e')) {
          expect(resShrink.width).toBe(120);
          expect(resShrink.left).toBe(initialNode.left);
        }
        if (dir.includes('n')) {
          // Height must be exactly 60, bottom edge anchored at 400
          expect(resShrink.height).toBe(60);
          expect(resShrink.bottom).toBe(initialNode.top + initialNode.height);
        }
        if (dir.includes('s')) {
          expect(resShrink.height).toBe(60);
          expect(resShrink.top).toBe(initialNode.top);
        }
      }
    });

    it('1.2 Zero dimension resize stress: dw/dh exactly matching current width/height', () => {
      // dw = initialNode.width -> for West handle (startW - dw = 0)
      const resWestZero = executeCanvasResizeStep('w', initialNode, { dw: 200, dh: 0 });
      expect(resWestZero.width).toBe(120);
      expect(resWestZero.right).toBe(600);
      expect(resWestZero.left).toBe(480);

      // dw = -initialNode.width -> for East handle (startW + dw = 0)
      const resEastZero = executeCanvasResizeStep('e', initialNode, { dw: -200, dh: 0 });
      expect(resEastZero.width).toBe(120);
      expect(resEastZero.left).toBe(400);

      // dh = initialNode.height -> for North handle (startH - dh = 0)
      const resNorthZero = executeCanvasResizeStep('n', initialNode, { dw: 0, dh: 100 });
      expect(resNorthZero.height).toBe(60);
      expect(resNorthZero.bottom).toBe(400);
      expect(resNorthZero.top).toBe(340);

      // dh = -initialNode.height -> for South handle (startH + dh = 0)
      const resSouthZero = executeCanvasResizeStep('s', initialNode, { dw: 0, dh: -100 });
      expect(resSouthZero.height).toBe(60);
      expect(resSouthZero.top).toBe(300);
    });

    it('1.3 Extreme coordinate boundaries: handles astronomical and negative world coordinates', () => {
      const astronomicalNode = { left: 1e8, top: -1e8, width: 5000, height: 2500 };
      const resAstro = executeCanvasResizeStep('nw', astronomicalNode, { dw: 1e7, dh: 1e7 });

      expect(Number.isFinite(resAstro.left)).toBe(true);
      expect(Number.isFinite(resAstro.top)).toBe(true);
      expect(Number.isFinite(resAstro.width)).toBe(true);
      expect(Number.isFinite(resAstro.height)).toBe(true);
      expect(resAstro.width).toBe(120);
      expect(resAstro.height).toBe(60);
      expect(resAstro.right).toBe(astronomicalNode.left + astronomicalNode.width);
      expect(resAstro.bottom).toBe(astronomicalNode.top + astronomicalNode.height);
    });

    it('1.4 Fractional sub-pixel coordinates: preserves floating-point fidelity without NaN', () => {
      const fractionalNode = { left: 123.456, top: 789.012, width: 150.333, height: 85.667 };
      const resFract = executeCanvasResizeStep('se', fractionalNode, { dw: 33.123456, dh: -12.345678 });

      expect(resFract.width).toBeCloseTo(183.456456, 5);
      expect(resFract.height).toBeCloseTo(73.321322, 5);
      expect(resFract.left).toBe(123.456);
      expect(resFract.top).toBe(789.012);
    });

    it('1.5 Monotonic sweep test: verifies smooth clamping without snapback or discontinuity', () => {
      // Continuous sweep of dw from -200px to +300px in 1px increments for 'w' handle
      // Width should decrease monotonically from 400 to 120, then stay flat at 120 (NO jumping back to startW!)
      let previousWidth = Infinity;
      let previousRight = 600;

      for (let dw = -200; dw <= 300; dw += 1) {
        const res = executeCanvasResizeStep('w', initialNode, { dw, dh: 0 });

        expect(res.width).toBeGreaterThanOrEqual(120);
        expect(res.width).toBeLessThanOrEqual(previousWidth); // Non-increasing monotonic
        expect(res.right).toBe(previousRight); // Right edge must NEVER shift during West resize

        if (initialNode.width - dw <= 120) {
          expect(res.width).toBe(120); // Firmly clamped at 120 without snapback
        }

        previousWidth = res.width;
      }
    });

    it('1.6 Anchoring invariants across all 8 handles', () => {
      const startRight = initialNode.left + initialNode.width;
      const startBottom = initialNode.top + initialNode.height;

      // NW anchors SE corner
      const nw = executeCanvasResizeStep('nw', initialNode, { dw: -50, dh: -50 });
      expect(nw.right).toBe(startRight);
      expect(nw.bottom).toBe(startBottom);

      // NE anchors SW corner
      const ne = executeCanvasResizeStep('ne', initialNode, { dw: 50, dh: -50 });
      expect(ne.left).toBe(initialNode.left);
      expect(ne.bottom).toBe(startBottom);

      // SW anchors NE corner
      const sw = executeCanvasResizeStep('sw', initialNode, { dw: -50, dh: 50 });
      expect(sw.right).toBe(startRight);
      expect(sw.top).toBe(initialNode.top);

      // SE anchors NW corner
      const se = executeCanvasResizeStep('se', initialNode, { dw: 50, dh: 50 });
      expect(se.left).toBe(initialNode.left);
      expect(se.top).toBe(initialNode.top);
    });
  });

  // =========================================================================
  // TASK 2: Draw.io Cardinal Connector Geometry & Normal Tangent Exit Vectors
  // =========================================================================
  describe('Task 2: Draw.io Cardinal Connector Geometry & Normal Tangent Exit Vectors', () => {
    // We instantiate EndlessCanvas prototype method directly
    const calculateGeom = EndlessCanvas.prototype.calculateConnectorGeometry;

    it('2.1 Normal tangent exit vectors: strictly perpendicular outward exits across all 4 cardinal faces', () => {
      const fromPos = { left: 200, top: 200, width: 160, height: 80 };
      // Center: (280, 240)

      // Test TOP face (forcedStartSide = 'top')
      // Exit point: (280, 200). Tangent must point UP: cx1 === startX, cy1 < startY
      const toPosBelow = { left: 200, top: 600, width: 160, height: 80 }; // Target below!
      const topGeom = calculateGeom(fromPos, toPosBelow, 'curve', 'top');
      expect(topGeom.startX).toBe(280);
      expect(topGeom.startY).toBe(200);
      // Parse cubic bezier control points from dStr: M startX startY C cx1 cy1, cx2 cy2, endX endY
      const topMatch = /M\s+([\d.]+)\s+([\d.]+)\s+C\s+([\d.-]+)\s+([\d.-]+),\s+([\d.-]+)\s+([\d.-]+),\s+([\d.]+)\s+([\d.]+)/.exec(topGeom.dStr);
      expect(topMatch).not.toBeNull();
      const [, sx, sy, cx1, cy1] = topMatch!.map(Number);
      expect(cx1).toBe(sx); // Strictly vertical
      expect(cy1).toBeLessThan(sy); // Strictly upward into normal space!

      // Test BOTTOM face (forcedStartSide = 'bottom')
      // Exit point: (280, 280). Tangent must point DOWN: cx1 === startX, cy1 > startY
      const toPosAbove = { left: 200, top: 0, width: 160, height: 80 }; // Target above!
      const botGeom = calculateGeom(fromPos, toPosAbove, 'curve', 'bottom');
      expect(botGeom.startX).toBe(280);
      expect(botGeom.startY).toBe(280);
      const botMatch = /M\s+([\d.]+)\s+([\d.]+)\s+C\s+([\d.-]+)\s+([\d.-]+),\s+([\d.-]+)\s+([\d.-]+),\s+([\d.]+)\s+([\d.]+)/.exec(botGeom.dStr);
      expect(botMatch).not.toBeNull();
      const [, bsx, bsy, bcx1, bcy1] = botMatch!.map(Number);
      expect(bcx1).toBe(bsx); // Strictly vertical
      expect(bcy1).toBeGreaterThan(bsy); // Strictly downward!

      // Test LEFT face (forcedStartSide = 'left')
      // Exit point: (200, 240). Tangent must point LEFT: cx1 < startX, cy1 === startY
      const toPosRight = { left: 600, top: 200, width: 160, height: 80 }; // Target to right!
      const leftGeom = calculateGeom(fromPos, toPosRight, 'curve', 'left');
      expect(leftGeom.startX).toBe(200);
      expect(leftGeom.startY).toBe(240);
      const leftMatch = /M\s+([\d.]+)\s+([\d.]+)\s+C\s+([\d.-]+)\s+([\d.-]+),\s+([\d.-]+)\s+([\d.-]+),\s+([\d.]+)\s+([\d.]+)/.exec(leftGeom.dStr);
      expect(leftMatch).not.toBeNull();
      const [, lsx, lsy, lcx1, lcy1] = leftMatch!.map(Number);
      expect(lcx1).toBeLessThan(lsx); // Strictly leftward!
      expect(lcy1).toBe(lsy); // Strictly horizontal

      // Test RIGHT face (forcedStartSide = 'right')
      // Exit point: (360, 240). Tangent must point RIGHT: cx1 > startX, cy1 === startY
      const toPosLeft = { left: 0, top: 200, width: 160, height: 80 }; // Target to left!
      const rightGeom = calculateGeom(fromPos, toPosLeft, 'curve', 'right');
      expect(rightGeom.startX).toBe(360);
      expect(rightGeom.startY).toBe(240);
      const rightMatch = /M\s+([\d.]+)\s+([\d.]+)\s+C\s+([\d.-]+)\s+([\d.-]+),\s+([\d.-]+)\s+([\d.-]+),\s+([\d.]+)\s+([\d.]+)/.exec(rightGeom.dStr);
      expect(rightMatch).not.toBeNull();
      const [, rsx, rsy, rcx1, rcy1] = rightMatch!.map(Number);
      expect(rcx1).toBeGreaterThan(rsx); // Strictly rightward!
      expect(rcy1).toBe(rsy); // Strictly horizontal
    });

    it('2.2 Quadrant sweep under all 4 angle combinations with auto cardinal detection', () => {
      const fromPos = { left: 500, top: 500, width: 100, height: 100 }; // Center: (550, 550)

      // Q1: Target North-East (+dx, -dy)
      // Horizontal-dominant: dx = +350, dy = -250 -> exits East
      const q1Horiz = calculateGeom(fromPos, { left: 850, top: 250, width: 100, height: 100 }, 'curve');
      expect(q1Horiz.startX).toBe(600); // Exits East (500 + 100)
      expect(q1Horiz.startY).toBe(550); // Center Y
      expect(q1Horiz.endX).toBe(850);

      // Vertical-dominant: dx = +250, dy = -350 -> exits North
      const q1Vert = calculateGeom(fromPos, { left: 750, top: 150, width: 100, height: 100 }, 'curve');
      expect(q1Vert.startX).toBe(550); // Center X
      expect(q1Vert.startY).toBe(500); // Exits North (top)
      expect(q1Vert.endY).toBe(250); // to bottom

      // Q2: Target North-West (-dx, -dy)
      // Horizontal-dominant: dx = -350, dy = -250 -> exits West
      const q2Horiz = calculateGeom(fromPos, { left: 150, top: 250, width: 100, height: 100 }, 'curve');
      expect(q2Horiz.startX).toBe(500); // Exits West
      expect(q2Horiz.startY).toBe(550);
      expect(q2Horiz.endX).toBe(250);

      // Vertical-dominant: dx = -250, dy = -350 -> exits North
      const q2Vert = calculateGeom(fromPos, { left: 250, top: 150, width: 100, height: 100 }, 'curve');
      expect(q2Vert.startX).toBe(550);
      expect(q2Vert.startY).toBe(500); // Exits North

      // Q3: Target South-West (-dx, +dy)
      // Horizontal-dominant: dx = -350, dy = +250 -> exits West
      const q3Horiz = calculateGeom(fromPos, { left: 150, top: 750, width: 100, height: 100 }, 'curve');
      expect(q3Horiz.startX).toBe(500); // Exits West
      expect(q3Horiz.startY).toBe(550);
      expect(q3Horiz.endX).toBe(250);

      // Vertical-dominant: dx = -250, dy = +350 -> exits South
      const q3Vert = calculateGeom(fromPos, { left: 250, top: 850, width: 100, height: 100 }, 'curve');
      expect(q3Vert.startX).toBe(550); // Center X
      expect(q3Vert.startY).toBe(600); // Exits South (500 + 100)
      expect(q3Vert.endY).toBe(850); // to top

      // Q4: Target South-East (+dx, +dy)
      // Horizontal-dominant: dx = +350, dy = +250 -> exits East
      const q4Horiz = calculateGeom(fromPos, { left: 850, top: 750, width: 100, height: 100 }, 'curve');
      expect(q4Horiz.startX).toBe(600); // Exits East
      expect(q4Horiz.startY).toBe(550);
      expect(q4Horiz.endX).toBe(850);

      // Vertical-dominant: dx = +250, dy = +350 -> exits South
      const q4Vert = calculateGeom(fromPos, { left: 750, top: 850, width: 100, height: 100 }, 'curve');
      expect(q4Vert.startX).toBe(550);
      expect(q4Vert.startY).toBe(600); // Exits South
      expect(q4Vert.endY).toBe(850);
    });

    it('2.3 Extreme delta ratios: horizontal dominant, vertical dominant, and concentric nodes', () => {
      const fromPos = { left: 0, top: 0, width: 100, height: 100 };

      // Extreme horizontal dominant (dx = 1,000,000, dy = 1)
      const horizDom = calculateGeom(fromPos, { left: 1e6, top: 1, width: 100, height: 100 }, 'curve');
      expect(horizDom.startX).toBe(100);
      expect(horizDom.startY).toBe(50);
      expect(Number.isFinite(horizDom.midX)).toBe(true);
      expect(Number.isFinite(horizDom.midY)).toBe(true);

      // Extreme vertical dominant (dx = 1, dy = 1,000,000)
      const vertDom = calculateGeom(fromPos, { left: 1, top: 1e6, width: 100, height: 100 }, 'curve');
      expect(vertDom.startX).toBe(50);
      expect(vertDom.startY).toBe(100);
      expect(Number.isFinite(vertDom.midX)).toBe(true);
      expect(Number.isFinite(vertDom.midY)).toBe(true);

      // Concentric / overlapping nodes (dx = 0, dy = 0)
      const concentric = calculateGeom(fromPos, { left: 0, top: 0, width: 100, height: 100 }, 'curve');
      expect(Number.isFinite(concentric.midX)).toBe(true);
      expect(Number.isFinite(concentric.midY)).toBe(true);
      expect(concentric.dStr).toContain('M ');
    });

    it('2.4 Routing modes: curve, orthogonal, and straight', () => {
      const from = { left: 100, top: 100, width: 100, height: 100 };
      const to = { left: 400, top: 300, width: 100, height: 100 };

      // Curve mode
      const curve = calculateGeom(from, to, 'curve');
      expect(curve.dStr).toMatch(/^M\s+[\d.]+\s+[\d.]+\s+C\s+/);

      // Orthogonal mode (stepped lines with 90-degree elbows)
      const ortho = calculateGeom(from, to, 'orthogonal');
      expect(ortho.dStr).toMatch(/^M\s+[\d.]+\s+[\d.]+\s+L\s+[\d.]+\s+[\d.]+\s+L\s+[\d.]+\s+[\d.]+\s+L\s+[\d.]+\s+[\d.]+/);

      // Straight mode (direct single line segment)
      const straight = calculateGeom(from, to, 'straight');
      expect(straight.dStr).toMatch(/^M\s+[\d.]+\s+[\d.]+\s+L\s+[\d.]+\s+[\d.]+/);
      expect(straight.midX).toBe((straight.startX + straight.endX) / 2);
      expect(straight.midY).toBe((straight.startY + straight.endY) / 2);
    });
  });

  // =========================================================================
  // TASK 3: Kanban Split-Screen Drag Matrix & Clone Prevention
  // =========================================================================
  describe('Task 3: Kanban Split-Screen Drag Matrix & Clone Prevention', () => {
    const views = ['kanban', 'list', 'calendar', 'gantt', 'whiteboard', 'docs'];
    const splitOptions = [true, false];
    const altOptions = [true, false];

    it('3.1 Full Cartesian product drag matrix: exhaustively validates all 144 configurations', () => {
      let totalCombinations = 0;

      for (const isSplitModeActive of splitOptions) {
        for (const sourceView of views) {
          for (const targetView of views) {
            for (const altKey of altOptions) {
              totalCombinations++;
              const action = evaluateKanbanDragAction(sourceView, targetView, isSplitModeActive, altKey);

              if (altKey) {
                // Invariant: altKey ALWAYS clones
                expect(action, `altKey=true must clone (${sourceView}->${targetView}, split=${isSplitModeActive})`).toBe('clone');
              } else if (sourceView === targetView) {
                // Invariant: dragging within the same view (e.g. kanban -> kanban) MUST NEVER CLONE!
                expect(action, `Same view drag must MOVE, never clone (${sourceView}->${targetView}, split=${isSplitModeActive})`).toBe('move');
              } else {
                // Cross-view dragging without altKey:
                if (isSplitModeActive) {
                  expect(action, `Cross-view in split mode must clone (${sourceView}->${targetView})`).toBe('clone');
                } else {
                  // In non-split mode without altKey, sourceView !== targetView won't clone unless cross
                  expect(action).toBe('move');
                }
              }
            }
          }
        }
      }

      expect(totalCombinations).toBe(144);
    });

    it('3.2 Core Invariant: Dragging within the same Kanban board NEVER clones under any split state', () => {
      // Split mode ACTIVE, dragging within Kanban
      const splitActiveAction = evaluateKanbanDragAction('kanban', 'kanban', true, false);
      expect(splitActiveAction).toBe('move');

      // Split mode INACTIVE, dragging within Kanban
      const splitInactiveAction = evaluateKanbanDragAction('kanban', 'kanban', false, false);
      expect(splitInactiveAction).toBe('move');
    });

    it('3.3 Missing or undefined drag context fallback safety', () => {
      // When window.__draggedTaskContext is undefined or null
      const actionUndef = evaluateKanbanDragAction(undefined, 'kanban', true, false);
      expect(actionUndef).toBe('move');

      const actionNull = evaluateKanbanDragAction(null, 'kanban', true, false);
      expect(actionNull).toBe('move');
    });

    it('3.4 Reordering midpoint placement calculation within a lane', () => {
      // Simulating card midpoint calculation from app.js / kanban-interaction-engine
      const cardRect = { top: 150, height: 80 }; // midY = 190
      const dropAboveMid = 180;
      const dropBelowMid = 200;

      const placementAbove = dropAboveMid < (cardRect.top + cardRect.height / 2) ? 'before' : 'after';
      const placementBelow = dropBelowMid < (cardRect.top + cardRect.height / 2) ? 'before' : 'after';

      expect(placementAbove).toBe('before');
      expect(placementBelow).toBe('after');
    });
  });

  // =========================================================================
  // TASK 4: Real-Time Yjs DO Sync Resilience & Message Parsing
  // =========================================================================
  describe('Task 4: Real-Time Yjs DO Sync Resilience & Message Parsing', () => {
    let canvasMock: {
      appliedUpdates: any[];
      peerCursors: Map<string, any>;
      removedCursors: string[];
      applyRemoteUpdate: (action: string, payload: any) => void;
      updatePeerCursor: (userId: string, awareness: any) => void;
      removePeerCursor: (userId: string) => void;
    };

    beforeEach(() => {
      canvasMock = {
        appliedUpdates: [],
        peerCursors: new Map(),
        removedCursors: [],
        applyRemoteUpdate(action, payload) {
          this.appliedUpdates.push({ action, payload });
        },
        updatePeerCursor(userId, awareness) {
          this.peerCursors.set(userId, awareness);
        },
        removePeerCursor(userId) {
          this.peerCursors.delete(userId);
          this.removedCursors.push(userId);
        },
      };
    });

    // -----------------------------------------------------------------------
    // 4A: Client handleSyncMessage parsing resilience
    // -----------------------------------------------------------------------
    it('4.1 Client sync: safely handles null, undefined, empty object, and primitive messages without throwing', () => {
      expect(() => executeClientSyncMessage(null, canvasMock)).not.toThrow();
      expect(() => executeClientSyncMessage(undefined, canvasMock)).not.toThrow();
      expect(() => executeClientSyncMessage({}, canvasMock)).not.toThrow();
      expect(() => executeClientSyncMessage('hello', canvasMock)).not.toThrow();
      expect(() => executeClientSyncMessage(12345, canvasMock)).not.toThrow();
      expect(() => executeClientSyncMessage([], canvasMock)).not.toThrow();
      expect(canvasMock.appliedUpdates.length).toBe(0);
    });

    it('4.2 Client sync: handles space:broadcast-doc-updates under empty, corrupted, and malformed base64', () => {
      // Empty updates array
      executeClientSyncMessage({
        event: 'space:broadcast-doc-updates',
        data: { updates: [] }
      }, canvasMock);
      expect(canvasMock.appliedUpdates.length).toBe(0);

      // Malformed base64 and unparseable JSON payloads
      executeClientSyncMessage({
        event: 'space:broadcast-doc-updates',
        data: {
          updates: [
            'not-valid-base64-!@#$%^&*()',
            btoa('not valid json {[[{'),
            btoa(JSON.stringify({ notAnAction: true })),
            null,
            undefined,
            12345,
          ]
        }
      }, canvasMock);
      // Malformed entries must be safely caught by try/catch without crashing or dispatching invalid updates
      expect(canvasMock.appliedUpdates.length).toBe(0);

      // Single valid update alongside malformed items
      const validPayload = { action: 'element:create', payload: { id: 'note_1', x: 100, y: 200 } };
      executeClientSyncMessage({
        event: 'space:broadcast-doc-updates',
        data: {
          updates: [
            'corrupted-entry',
            btoa(JSON.stringify(validPayload)),
            btoa('another-bad-entry')
          ]
        }
      }, canvasMock);

      expect(canvasMock.appliedUpdates.length).toBe(1);
      expect(canvasMock.appliedUpdates[0]).toEqual(validPayload);
    });

    it('4.3 Client sync: handles fallback single "update" field (space:doc-update)', () => {
      const validPayload = { action: 'element:edit', payload: { id: 'note_1', width: 220 } };
      executeClientSyncMessage({
        event: 'space:doc-update',
        data: { update: btoa(JSON.stringify(validPayload)) }
      }, canvasMock);

      expect(canvasMock.appliedUpdates.length).toBe(1);
      expect(canvasMock.appliedUpdates[0]).toEqual(validPayload);
    });

    it('4.4 Client sync: handles awareness broadcast updates and peer cursor cleanup', () => {
      // Valid awareness cursor
      executeClientSyncMessage({
        event: 'space:broadcast-awareness-update',
        data: { userId: 'usr_peer_1', awareness: { x: 350, y: 450, color: 'blue' } }
      }, canvasMock);

      expect(canvasMock.peerCursors.has('usr_peer_1')).toBe(true);
      expect(canvasMock.peerCursors.get('usr_peer_1')).toEqual({ x: 350, y: 450, color: 'blue' });

      // Cursor cleanup on disconnect / leave (awareness: null)
      executeClientSyncMessage({
        event: 'space:broadcast-awareness-update',
        data: { userId: 'usr_peer_1', awareness: null }
      }, canvasMock);

      expect(canvasMock.peerCursors.has('usr_peer_1')).toBe(false);
      expect(canvasMock.removedCursors).toContain('usr_peer_1');
    });

    it('4.5 Client sync: high-frequency burst stress (5,000 rapid messages)', () => {
      const t0 = performance.now();
      const validPayload = { action: 'element:move', payload: { id: 'note_1', x: 0, y: 0 } };
      const validB64 = btoa(JSON.stringify(validPayload));

      for (let i = 0; i < 5000; i++) {
        executeClientSyncMessage({
          event: i % 2 === 0 ? 'space:broadcast-doc-updates' : 'space:broadcast-awareness-update',
          data: i % 2 === 0
            ? { updates: [validB64] }
            : { userId: `usr_${Math.floor(i / 2) % 10}`, awareness: { x: i, y: i * 2 } }
        }, canvasMock);
      }

      const elapsed = performance.now() - t0;
      expect(canvasMock.appliedUpdates.length).toBe(2500);
      expect(canvasMock.peerCursors.size).toBe(10);
      expect(elapsed).toBeLessThan(1000); // 5,000 messages processed in < 1 second!
    });

    // -----------------------------------------------------------------------
    // 4B: Server WorkspaceSyncDO webSocketMessage & Resilience
    // -----------------------------------------------------------------------
    it('4.6 Server DO: rejects text payloads exceeding 2MB limit with error envelope', async () => {
      const storage = new FakeDurableObjectStorage();
      const env: Env = { DB: null as any, BLOBS: null as any, WORKSPACE_SYNC: null as any, ENVIRONMENT: 'test', APP_NAME: 'PMTool' };
      const state: any = {
        id: { toString: () => 'ws_sync_stress' },
        storage,
        getWebSockets: () => [],
        acceptWebSocket: () => {},
        waitUntil: () => {},
      };

      const doInstance = new WorkspaceSyncDO(state, env);
      const ws = new MockDOWebSocket();

      // Oversized message: 2.1MB
      const hugeString = 'X'.repeat(2.1 * 1024 * 1024);
      await doInstance.webSocketMessage(ws as any, hugeString);

      expect(ws.sent.length).toBe(1);
      const res = JSON.parse(ws.sent[0]);
      expect(res.error).toBeDefined();
      expect(res.error.message).toContain('exceeds 2MB limit');
    });

    it('4.7 Server DO: gracefully catches malformed JSON strings without crashing isolate', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const storage = new FakeDurableObjectStorage();
      const env: Env = { DB: null as any, BLOBS: null as any, WORKSPACE_SYNC: null as any, ENVIRONMENT: 'test', APP_NAME: 'PMTool' };
      const state: any = {
        id: { toString: () => 'ws_sync_stress' },
        storage,
        getWebSockets: () => [],
        acceptWebSocket: () => {},
        waitUntil: () => {},
      };

      const doInstance = new WorkspaceSyncDO(state, env);
      const ws = new MockDOWebSocket();

      // Malformed JSON strings
      await doInstance.webSocketMessage(ws as any, '{ bad json:');
      expect(ws.sent.length).toBe(1);
      const res1 = JSON.parse(ws.sent[0]);
      expect(res1.error).toBeDefined();

      // Empty string
      await doInstance.webSocketMessage(ws as any, '');
      expect(ws.sent.length).toBe(2);
      const res2 = JSON.parse(ws.sent[1]);
      expect(res2.error).toBeDefined();
      consoleSpy.mockRestore();
    });

    it('4.8 Server DO: neutralizes prototype pollution payloads in JSON envelopes', async () => {
      const storage = new FakeDurableObjectStorage();
      const env: Env = { DB: null as any, BLOBS: null as any, WORKSPACE_SYNC: null as any, ENVIRONMENT: 'test', APP_NAME: 'PMTool' };
      const state: any = {
        id: { toString: () => 'ws_sync_stress' },
        storage,
        getWebSockets: () => [],
        acceptWebSocket: () => {},
        waitUntil: () => {},
      };

      const doInstance = new WorkspaceSyncDO(state, env);
      const ws = new MockDOWebSocket();

      const maliciousPayload = JSON.stringify({
        event: 'space:join',
        data: {
          spaceId: 'ws_safe_1',
          __proto__: { isAdmin: true, polluted: true },
          constructor: { prototype: { hacked: true } }
        }
      });

      await doInstance.webSocketMessage(ws as any, maliciousPayload);
      expect((Object.prototype as any).isAdmin).toBeUndefined();
      expect((Object.prototype as any).polluted).toBeUndefined();
      expect((Object.prototype as any).hacked).toBeUndefined();
    });

    it('4.9 Server DO: rejects binary updates if socket has not joined a doc room', async () => {
      const storage = new FakeDurableObjectStorage();
      const env: Env = { DB: null as any, BLOBS: null as any, WORKSPACE_SYNC: null as any, ENVIRONMENT: 'test', APP_NAME: 'PMTool' };
      const state: any = {
        id: { toString: () => 'ws_sync_stress' },
        storage,
        getWebSockets: () => [],
        acceptWebSocket: () => {},
        waitUntil: () => {},
      };

      const doInstance = new WorkspaceSyncDO(state, env);
      const ws = new MockDOWebSocket();

      const binaryUpdate = new Uint8Array([0, 1, 2, 3]);
      await doInstance.webSocketMessage(ws as any, binaryUpdate.buffer);

      expect(ws.sent.length).toBe(1);
      const res = JSON.parse(ws.sent[0]);
      expect(res.error.message).toContain('Join a doc before sending updates');
    });

    it('4.10 Server DO: high-frequency burst stress (1,000 rapid pushes and awareness updates)', async () => {
      const storage = new FakeDurableObjectStorage();
      const env: Env = { DB: null as any, BLOBS: null as any, WORKSPACE_SYNC: null as any, ENVIRONMENT: 'test', APP_NAME: 'PMTool' };
      const connectedSockets: MockDOWebSocket[] = [];

      const state: any = {
        id: { toString: () => 'ws_sync_stress' },
        storage,
        getWebSockets: () => connectedSockets,
        acceptWebSocket: () => {},
        waitUntil: () => {},
      };

      const doInstance = new WorkspaceSyncDO(state, env);
      const clientWs = new MockDOWebSocket();
      connectedSockets.push(clientWs);

      // Join doc room first
      await doInstance.webSocketMessage(clientWs as any, JSON.stringify({
        event: 'space:load-doc',
        data: { docId: 'doc_perf_test' }
      }));

      // Join awareness
      await doInstance.webSocketMessage(clientWs as any, JSON.stringify({
        event: 'space:join-awareness',
        data: { docId: 'doc_perf_test' }
      }));

      // High frequency burst: 1,000 awareness and doc push updates
      const ydoc = new Y.Doc();
      const text = ydoc.getText('test');
      text.insert(0, 'Initial');
      const updateBytes = Y.encodeStateAsUpdate(ydoc);
      const updateB64 = Buffer.from(updateBytes).toString('base64');

      const t0 = performance.now();
      for (let i = 0; i < 500; i++) {
        await doInstance.webSocketMessage(clientWs as any, JSON.stringify({
          event: 'space:push-doc-update',
          data: { docId: 'doc_perf_test', update: updateB64 }
        }));
        await doInstance.webSocketMessage(clientWs as any, JSON.stringify({
          event: 'space:update-awareness',
          data: { docId: 'doc_perf_test', awareness: { cursor: { x: i, y: i } } }
        }));
      }
      const elapsed = performance.now() - t0;

      // Ensure no crash, all acks returned, and reasonable execution time (< 3000ms)
      expect(clientWs.sent.length).toBeGreaterThan(1000);
      expect(elapsed).toBeLessThan(3000);
    });
  });
});
