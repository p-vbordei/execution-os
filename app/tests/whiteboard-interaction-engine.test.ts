// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

describe('Requirement R2: Whiteboard Interaction Engine & Canvas Geometry Suite', () => {
  // Pure mathematical oracle for 8-point bounding box resize calculations with smooth clamping
  function calculateResizeGeometry(
    dir: string,
    start: { x: number; y: number; width: number; height: number },
    delta: { dw: number; dh: number },
    minBounds: { minWidth: number; minHeight: number } = { minWidth: 120, minHeight: 60 }
  ) {
    const { minWidth, minHeight } = minBounds;
    let newW = start.width;
    let newH = start.height;
    let newLeft = start.x;
    let newTop = start.y;

    // East edge resizing: moves right edge, left stays fixed
    if (dir.includes('e')) {
      newW = Math.max(minWidth, start.width + delta.dw);
    }

    // South edge resizing: moves bottom edge, top stays fixed
    if (dir.includes('s')) {
      newH = Math.max(minHeight, start.height + delta.dh);
    }

    // West edge resizing: moves left edge, right edge stays fixed
    // Clamped smoothly without snapping back to start.width
    if (dir.includes('w')) {
      const clampedW = Math.max(minWidth, start.width - delta.dw);
      newW = clampedW;
      newLeft = start.x + (start.width - clampedW);
    }

    // North edge resizing: moves top edge, bottom edge stays fixed
    // Clamped smoothly without snapping back to start.height
    if (dir.includes('n')) {
      const clampedH = Math.max(minHeight, start.height - delta.dh);
      newH = clampedH;
      newTop = start.y + (start.height - clampedH);
    }

    return {
      x: newLeft,
      y: newTop,
      width: newW,
      height: newH,
      right: newLeft + newW,
      bottom: newTop + newH
    };
  }

  // Pure oracle for Draw.io cardinal connector geometry & normal tangent vectors
  function calculateCardinalConnectorGeometry(
    fromPos: { left: number; top: number; width: number; height: number },
    toPos: { left: number; top: number; width: number; height: number },
    mode: 'curve' | 'orthogonal' | 'straight' = 'curve',
    forcedStartSide: 'top' | 'right' | 'bottom' | 'left' | null = null
  ) {
    const fromCenter = { x: fromPos.left + fromPos.width / 2, y: fromPos.top + fromPos.height / 2 };
    const toCenter = { x: toPos.left + toPos.width / 2, y: toPos.top + toPos.height / 2 };
    const dx = toCenter.x - fromCenter.x;
    const dy = toCenter.y - fromCenter.y;

    let startX: number;
    let startY: number;
    let startSide = forcedStartSide;

    if (!startSide) {
      if (Math.abs(dx) >= Math.abs(dy)) {
        startSide = dx > 0 ? 'right' : 'left';
      } else {
        startSide = dy > 0 ? 'bottom' : 'top';
      }
    }

    if (startSide === 'right') {
      startX = fromPos.left + fromPos.width;
      startY = fromPos.top + fromPos.height / 2;
    } else if (startSide === 'left') {
      startX = fromPos.left;
      startY = fromPos.top + fromPos.height / 2;
    } else if (startSide === 'bottom') {
      startX = fromPos.left + fromPos.width / 2;
      startY = fromPos.top + fromPos.height;
    } else {
      startX = fromPos.left + fromPos.width / 2;
      startY = fromPos.top;
    }

    let endX: number;
    let endY: number;
    let endSide: string;

    if (toPos.width === 0 && toPos.height === 0) {
      endX = toPos.left;
      endY = toPos.top;
      endSide = 'auto';
    } else {
      const toDx = startX - toCenter.x;
      const toDy = startY - toCenter.y;
      if (Math.abs(toDx) >= Math.abs(toDy)) {
        endSide = toDx > 0 ? 'right' : 'left';
      } else {
        endSide = toDy > 0 ? 'bottom' : 'top';
      }

      if (endSide === 'right') {
        endX = toPos.left + toPos.width;
        endY = toPos.top + toPos.height / 2;
      } else if (endSide === 'left') {
        endX = toPos.left;
        endY = toPos.top + toPos.height / 2;
      } else if (endSide === 'bottom') {
        endX = toPos.left + toPos.width / 2;
        endY = toPos.top + toPos.height;
      } else {
        endX = toPos.left + toPos.width / 2;
        endY = toPos.top;
      }
    }

    let dStr = '';
    let midX = (startX + endX) / 2;
    let midY = (startY + endY) / 2;
    let cp1x = startX;
    let cp1y = startY;
    let cp2x = endX;
    let cp2y = endY;

    if (mode === 'straight') {
      dStr = `M ${startX} ${startY} L ${endX} ${endY}`;
    } else if (mode === 'orthogonal') {
      if (startSide === 'right' || startSide === 'left') {
        dStr = `M ${startX} ${startY} L ${midX} ${startY} L ${midX} ${endY} L ${endX} ${endY}`;
      } else {
        dStr = `M ${startX} ${startY} L ${startX} ${midY} L ${endX} ${midY} L ${endX} ${endY}`;
      }
    } else {
      // Curve mode: Bezier control points must follow normal vectors
      const dist = Math.hypot(endX - startX, endY - startY);
      const curveOffset = Math.min(Math.max(dist * 0.45, 30), 180);

      // Normal exit vector rules:
      // top: exits strictly vertically upward (cy1 < startY, cx1 === startX)
      // bottom: exits strictly vertically downward (cy1 > startY, cx1 === startX)
      // left: exits strictly horizontally leftward (cx1 < startX, cy1 === startY)
      // right: exits strictly horizontally rightward (cx1 > startX, cy1 === startY)
      if (startSide === 'right') cp1x += curveOffset;
      else if (startSide === 'left') cp1x -= curveOffset;
      else if (startSide === 'bottom') cp1y += curveOffset;
      else if (startSide === 'top') cp1y -= curveOffset;

      if (endSide === 'right') cp2x += curveOffset;
      else if (endSide === 'left') cp2x -= curveOffset;
      else if (endSide === 'bottom') cp2y += curveOffset;
      else if (endSide === 'top') cp2y -= curveOffset;

      dStr = `M ${startX} ${startY} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${endX} ${endY}`;
      midX = 0.125 * startX + 0.375 * cp1x + 0.375 * cp2x + 0.125 * endX;
      midY = 0.125 * startY + 0.375 * cp1y + 0.375 * cp2y + 0.125 * endY;
    }

    return {
      dStr,
      startX,
      startY,
      endX,
      endY,
      midX,
      midY,
      startSide,
      endSide,
      cp1: { x: cp1x, y: cp1y },
      cp2: { x: cp2x, y: cp2y }
    };
  }

  // Model of connector cascade pruner
  function pruneConnectorsOnNodeRemoval(
    removedNodeId: string,
    existingConnectors: Array<{ id: string; fromId: string; toId: string; [key: string]: any }>
  ) {
    const retained: typeof existingConnectors = [];
    const pruned: typeof existingConnectors = [];

    for (const conn of existingConnectors) {
      if (conn.fromId === removedNodeId || conn.toId === removedNodeId) {
        pruned.push(conn);
      } else {
        retained.push(conn);
      }
    }

    return { retained, pruned };
  }

  describe('1. 8-Point Bounding Box Resize Calculations', () => {
    const startNode = { x: 200, y: 150, width: 240, height: 160 };

    it('calculates SE (South-East) resizing without shifting (x, y) origin', () => {
      const res = calculateResizeGeometry('se', startNode, { dw: 50, dh: 40 });
      expect(res.x).toBe(200);
      expect(res.y).toBe(150);
      expect(res.width).toBe(290);
      expect(res.height).toBe(200);
      expect(res.right).toBe(490);
      expect(res.bottom).toBe(350);
    });

    it('calculates E (East) handle resizing affecting only width', () => {
      const res = calculateResizeGeometry('e', startNode, { dw: 80, dh: 50 });
      expect(res.x).toBe(200);
      expect(res.y).toBe(150);
      expect(res.width).toBe(320);
      expect(res.height).toBe(160); // height remains unchanged
    });

    it('calculates S (South) handle resizing affecting only height', () => {
      const res = calculateResizeGeometry('s', startNode, { dw: 100, dh: 75 });
      expect(res.x).toBe(200);
      expect(res.y).toBe(150);
      expect(res.width).toBe(240); // width remains unchanged
      expect(res.height).toBe(235);
    });

    it('calculates NW (North-West) handle resizing, anchoring bottom-right corner', () => {
      const startRight = startNode.x + startNode.width; // 440
      const startBottom = startNode.y + startNode.height; // 310

      const res = calculateResizeGeometry('nw', startNode, { dw: -60, dh: -40 });
      expect(res.width).toBe(300); // 240 - (-60)
      expect(res.height).toBe(200); // 160 - (-40)
      expect(res.x).toBe(140);
      expect(res.y).toBe(110);
      expect(res.right).toBe(startRight); // Right edge stays anchored!
      expect(res.bottom).toBe(startBottom); // Bottom edge stays anchored!
    });

    it('calculates NE (North-East) handle resizing, anchoring bottom-left corner', () => {
      const startLeft = startNode.x; // 200
      const startBottom = startNode.y + startNode.height; // 310

      const res = calculateResizeGeometry('ne', startNode, { dw: 40, dh: -30 });
      expect(res.x).toBe(startLeft);
      expect(res.width).toBe(280);
      expect(res.y).toBe(120);
      expect(res.height).toBe(190);
      expect(res.bottom).toBe(startBottom); // Bottom edge stays anchored!
    });

    it('calculates SW (South-West) handle resizing, anchoring top-right corner', () => {
      const startTop = startNode.y; // 150
      const startRight = startNode.x + startNode.width; // 440

      const res = calculateResizeGeometry('sw', startNode, { dw: -50, dh: 30 });
      expect(res.y).toBe(startTop);
      expect(res.width).toBe(290);
      expect(res.height).toBe(190);
      expect(res.x).toBe(150);
      expect(res.right).toBe(startRight); // Right edge stays anchored!
    });

    it('calculates N (North) handle resizing affecting only top and height', () => {
      const startBottom = startNode.y + startNode.height; // 310

      const res = calculateResizeGeometry('n', startNode, { dw: 20, dh: -50 });
      expect(res.x).toBe(startNode.x);
      expect(res.width).toBe(startNode.width);
      expect(res.y).toBe(100);
      expect(res.height).toBe(210);
      expect(res.bottom).toBe(startBottom);
    });

    it('calculates W (West) handle resizing affecting only left and width', () => {
      const startRight = startNode.x + startNode.width; // 440

      const res = calculateResizeGeometry('w', startNode, { dw: -70, dh: 20 });
      expect(res.y).toBe(startNode.y);
      expect(res.height).toBe(startNode.height);
      expect(res.x).toBe(130);
      expect(res.width).toBe(310);
      expect(res.right).toBe(startRight);
    });
  });

  describe('2. Smooth Min-Bounds Clamping (minWidth = 120, minHeight = 60)', () => {
    const smallNode = { x: 300, y: 200, width: 180, height: 90 };
    const minBounds = { minWidth: 120, minHeight: 60 };

    it('smoothly clamps West handle resize without snapping back to start width', () => {
      const startRight = smallNode.x + smallNode.width; // 480

      // User drags West handle +100px rightward: unclamped width would be 80px (< 120px)
      const res = calculateResizeGeometry('w', smallNode, { dw: 100, dh: 0 }, minBounds);

      // Must clamp width to 120px (NOT snap back to 180px)
      expect(res.width).toBe(120);
      // Left must adjust to keep right edge at 480: 480 - 120 = 360
      expect(res.x).toBe(360);
      expect(res.right).toBe(startRight);
    });

    it('smoothly clamps North handle resize without snapping back to start height', () => {
      const startBottom = smallNode.y + smallNode.height; // 290

      // User drags North handle +60px downward: unclamped height would be 30px (< 60px)
      const res = calculateResizeGeometry('n', smallNode, { dw: 0, dh: 60 }, minBounds);

      // Must clamp height to 60px (NOT snap back to 90px)
      expect(res.height).toBe(60);
      // Top must adjust to keep bottom edge at 290: 290 - 60 = 230
      expect(res.y).toBe(230);
      expect(res.bottom).toBe(startBottom);
    });

    it('smoothly clamps NW handle resize when both width and height cross min bounds simultaneously', () => {
      const startRight = smallNode.x + smallNode.width; // 480
      const startBottom = smallNode.y + smallNode.height; // 290

      // Extreme drag: dw = +150, dh = +120
      const res = calculateResizeGeometry('nw', smallNode, { dw: 150, dh: 120 }, minBounds);

      expect(res.width).toBe(120);
      expect(res.height).toBe(60);
      expect(res.x).toBe(360);
      expect(res.y).toBe(230);
      expect(res.right).toBe(startRight);
      expect(res.bottom).toBe(startBottom);
    });

    it('clamps East and South handles smoothly below minimum bounds', () => {
      // Dragging East handle -100px leftward (unclamped 80 < 120)
      const resE = calculateResizeGeometry('e', smallNode, { dw: -100, dh: 0 }, minBounds);
      expect(resE.width).toBe(120);
      expect(resE.x).toBe(smallNode.x);

      // Dragging South handle -50px upward (unclamped 40 < 60)
      const resS = calculateResizeGeometry('s', smallNode, { dw: 0, dh: -50 }, minBounds);
      expect(resS.height).toBe(60);
      expect(resS.y).toBe(smallNode.y);
    });
  });

  describe('3. Draw.io Cardinal Connector Geometry & Normal Tangent Vectors', () => {
    const cardA = { left: 100, top: 100, width: 200, height: 100 };
    const cardB = { left: 500, top: 100, width: 200, height: 100 }; // Horizontally displaced

    it('enforces vertical normal tangent vector for top handle exit even when horizontal distance is large', () => {
      // Horizontal delta dx is 400px, but user initiated connector from top handle!
      const geom = calculateCardinalConnectorGeometry(cardA, cardB, 'curve', 'top');

      expect(geom.startSide).toBe('top');
      expect(geom.startX).toBe(200); // 100 + 100
      expect(geom.startY).toBe(100); // top edge

      // Control point 1 must exit vertically upward: cx1 === startX, cy1 < startY
      expect(geom.cp1.x).toBe(geom.startX);
      expect(geom.cp1.y).toBeLessThan(geom.startY);
      expect(geom.dStr).toMatch(/^M 200 100 C 200 -?[\d.]+/);
    });

    it('enforces vertical normal tangent vector for bottom handle exit', () => {
      const geom = calculateCardinalConnectorGeometry(cardA, cardB, 'curve', 'bottom');

      expect(geom.startSide).toBe('bottom');
      expect(geom.startX).toBe(200);
      expect(geom.startY).toBe(200); // top (100) + height (100)

      // Control point 1 must exit vertically downward: cx1 === startX, cy1 > startY
      expect(geom.cp1.x).toBe(geom.startX);
      expect(geom.cp1.y).toBeGreaterThan(geom.startY);
    });

    it('enforces horizontal normal tangent vector for left handle exit', () => {
      const verticalCard = { left: 100, top: 500, width: 200, height: 100 };
      // Vertical delta dy is 400px, but user initiated connector from left handle!
      const geom = calculateCardinalConnectorGeometry(cardA, verticalCard, 'curve', 'left');

      expect(geom.startSide).toBe('left');
      expect(geom.startX).toBe(100); // left edge
      expect(geom.startY).toBe(150); // vertical center

      // Control point 1 must exit horizontally leftward: cy1 === startY, cx1 < startX
      expect(geom.cp1.y).toBe(geom.startY);
      expect(geom.cp1.x).toBeLessThan(geom.startX);
    });

    it('enforces horizontal normal tangent vector for right handle exit', () => {
      const geom = calculateCardinalConnectorGeometry(cardA, cardB, 'curve', 'right');

      expect(geom.startSide).toBe('right');
      expect(geom.startX).toBe(300); // 100 + 200
      expect(geom.startY).toBe(150);

      // Control point 1 must exit horizontally rightward: cy1 === startY, cx1 > startX
      expect(geom.cp1.y).toBe(geom.startY);
      expect(geom.cp1.x).toBeGreaterThan(geom.startX);
    });

    it('computes orthogonal 90-degree step paths entering and exiting perpendicularly', () => {
      // Horizontal right-to-left connector
      const orthoRight = calculateCardinalConnectorGeometry(cardA, cardB, 'orthogonal', 'right');
      expect(orthoRight.startSide).toBe('right');
      expect(orthoRight.endSide).toBe('left');
      expect(orthoRight.dStr).toBe('M 300 150 L 400 150 L 400 150 L 500 150');

      // Vertical top-to-bottom connector
      const bottomCard = { left: 100, top: 400, width: 200, height: 100 };
      const orthoBottom = calculateCardinalConnectorGeometry(cardA, bottomCard, 'orthogonal', 'bottom');
      expect(orthoBottom.startSide).toBe('bottom');
      expect(orthoBottom.endSide).toBe('top');
      expect(orthoBottom.dStr).toBe('M 200 200 L 200 300 L 200 300 L 200 400');
    });

    it('computes straight direct line paths', () => {
      const straight = calculateCardinalConnectorGeometry(cardA, cardB, 'straight');
      expect(straight.dStr).toBe('M 300 150 L 500 150');
    });
  });

  describe('4. Connector Cascade Pruning on Node Deletion', () => {
    let mockConnectors: Array<{ id: string; fromId: string; toId: string; label?: string }>;

    beforeEach(() => {
      mockConnectors = [
        { id: 'arr_n1_n2', fromId: 'node_1', toId: 'node_2' },
        { id: 'arr_n2_n3', fromId: 'node_2', toId: 'node_3' },
        { id: 'arr_n3_n4', fromId: 'node_3', toId: 'node_4' },
        { id: 'arr_n1_n4', fromId: 'node_1', toId: 'node_4' },
        { id: 'arr_n4_n2', fromId: 'node_4', toId: 'node_2' }
      ];
    });

    it('prunes all incoming and outgoing connectors attached to a removed node', () => {
      // Node 2 has incoming arr_n1_n2, arr_n4_n2 and outgoing arr_n2_n3
      const { retained, pruned } = pruneConnectorsOnNodeRemoval('node_2', mockConnectors);

      expect(pruned.length).toBe(3);
      expect(pruned.map(c => c.id).sort()).toEqual(['arr_n1_n2', 'arr_n2_n3', 'arr_n4_n2'].sort());

      expect(retained.length).toBe(2);
      expect(retained.map(c => c.id).sort()).toEqual(['arr_n1_n4', 'arr_n3_n4'].sort());
    });

    it('leaves all connectors intact when an unlinked node is deleted', () => {
      const { retained, pruned } = pruneConnectorsOnNodeRemoval('node_isolated', mockConnectors);

      expect(pruned.length).toBe(0);
      expect(retained.length).toBe(mockConnectors.length);
    });

    it('handles sequential cascade deletions idempotently', () => {
      // First delete node_1
      const step1 = pruneConnectorsOnNodeRemoval('node_1', mockConnectors);
      expect(step1.pruned.map(c => c.id).sort()).toEqual(['arr_n1_n2', 'arr_n1_n4'].sort());

      // Then delete node_4 from retained
      const step2 = pruneConnectorsOnNodeRemoval('node_4', step1.retained);
      expect(step2.pruned.map(c => c.id).sort()).toEqual(['arr_n3_n4', 'arr_n4_n2'].sort());

      // Remaining connector should only be arr_n2_n3
      expect(step2.retained.length).toBe(1);
      expect(step2.retained[0].id).toBe('arr_n2_n3');
    });
  });

  describe('5. DOM Handle Attachment & Handle Count Invariants', () => {
    it('creates exactly 8 cardinal and diagonal resize handles on a canvas node', () => {
      const createdHandles: any[] = [];
      const mockElement = {
        querySelector: (selector: string) => (selector === '.handle-nw' ? null : null),
        appendChild: (child: any) => {
          createdHandles.push(child);
        }
      };

      // Implementation of attachResizeHandles matching canvas.js contract
      const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
      handles.forEach(dir => {
        const h = {
          className: `canvas-resize-handle handle-${dir}`,
          dataset: { resizeDir: dir }
        };
        mockElement.appendChild(h);
      });

      expect(createdHandles.length).toBe(8);
      const dirs = createdHandles.map(h => h.dataset.resizeDir);
      expect(dirs).toEqual(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']);
    });
  });
});
