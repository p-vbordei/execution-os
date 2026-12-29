/**
 * Pure TypeScript Fallback Layout Engine
 * 
 * Provides deterministic 0-collision hierarchical tree positioning
 * and orthogonal polyline connectors in < 3ms for Cloudflare Workers isolates
 * and browser environments when WASM is not present.
 */

import type {
  BoundingBox,
  ConnectorLine,
  ConnectorPoint,
  LayoutResult,
  OrgSeat,
  OrgSeatNode,
} from '../types';
import { inferSeatType } from '../types';

export interface LayoutOptions {
  cardWidth?: number;
  cardHeight?: number;
  horizontalSpacing?: number;
  verticalSpacing?: number;
}

/**
 * Builds a hierarchical tree (or forest of trees) from a flat array of OrgSeats.
 */
export function buildTreeFromSeats(seats: OrgSeat[]): OrgSeatNode[] {
  const nodeMap = new Map<string, OrgSeatNode>();
  const rootNodes: OrgSeatNode[] = [];

  // 1. Create nodes
  for (const s of seats) {
    let roles: string[] = [];
    if (Array.isArray(s.roles)) {
      roles = s.roles;
    } else if (typeof s.roles === 'string') {
      try {
        roles = JSON.parse(s.roles);
      } catch {
        roles = [];
      }
    }

    const node: OrgSeatNode = {
      id: s.id,
      title: s.title,
      seatType: s.seatType || s.seat_type || inferSeatType(s),
      department: s.department || 'Leadership',
      assigneeId: s.assigneeId || s.assignee_id || undefined,
      assigneeName: s.assigneeName || s.assignee_name || undefined,
      assigneeAvatar: s.assigneeAvatar || s.assignee_avatar || undefined,
      roles,
      parentSeatId: s.parentSeatId || s.parent_seat_id || undefined,
      gwcStatus: s.gwcStatus || s.gwc_status || 'pending',
      isVacant: s.isVacant ?? s.is_vacant ?? (!s.assignee_id && !s.assigneeId),
      orderIndex: s.orderIndex ?? s.order_index ?? 0,
      children: [],
    };
    nodeMap.set(s.id, node);
  }

  // 2. Link parent-child
  for (const s of seats) {
    const node = nodeMap.get(s.id)!;
    const parentId = s.parentSeatId || s.parent_seat_id;
    if (parentId && nodeMap.has(parentId) && parentId !== s.id) {
      const parentNode = nodeMap.get(parentId)!;
      parentNode.children = parentNode.children || [];
      parentNode.children.push(node);
    } else {
      rootNodes.push(node);
    }
  }

  // Sort children by orderIndex
  const sortChildren = (node: OrgSeatNode) => {
    if (node.children && node.children.length > 0) {
      node.children.sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
      node.children.forEach(sortChildren);
    }
  };
  rootNodes.sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
  rootNodes.forEach(sortChildren);

  return rootNodes;
}

/**
 * Computes 0-collision hierarchical layout coordinates and orthogonal connector lines.
 */
export function computeHierarchicalLayout(
  rootInput: OrgSeatNode | OrgSeatNode[],
  cardWidth = 260,
  cardHeight = 320,
  horizontalSpacing = 60,
  verticalSpacing = 100
): LayoutResult {
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const roots = Array.isArray(rootInput) ? rootInput : [rootInput];
  const nodes: BoundingBox[] = [];
  const connectors: ConnectorLine[] = [];

  // Helper to measure minimum bounding width of a node's entire subtree
  function measureSubtree(node: OrgSeatNode): number {
    if (!node.children || node.children.length === 0) {
      return cardWidth;
    }
    const childrenWidth = node.children.reduce(
      (sum, child) => sum + measureSubtree(child),
      0
    );
    const totalSpacing = (node.children.length - 1) * horizontalSpacing;
    return Math.max(cardWidth, childrenWidth + totalSpacing);
  }

  // Helper to layout a subtree starting at (left, y)
  function layoutNode(node: OrgSeatNode, left: number, y: number, parentBox?: BoundingBox): void {
    const subtreeWidth = measureSubtree(node);
    const nodeX = left + (subtreeWidth - cardWidth) / 2;
    const currentBox: BoundingBox = {
      id: node.id,
      x: Math.round(nodeX),
      y: Math.round(y),
      width: cardWidth,
      height: cardHeight,
    };
    nodes.push(currentBox);

    // If there is a parent, calculate orthogonal polyline connector
    if (parentBox) {
      const fromX = Math.round(parentBox.x + parentBox.width / 2);
      const fromY = Math.round(parentBox.y + parentBox.height);
      const toX = Math.round(currentBox.x + currentBox.width / 2);
      const toY = Math.round(currentBox.y);
      const midY = Math.round(fromY + (toY - fromY) / 2);

      const points: ConnectorPoint[] = [
        { x: fromX, y: fromY },
        { x: fromX, y: midY },
        { x: toX, y: midY },
        { x: toX, y: toY },
      ];

      connectors.push({
        fromId: parentBox.id,
        toId: currentBox.id,
        points,
      });
    }

    if (node.children && node.children.length > 0) {
      let currentLeft = left;
      for (const child of node.children) {
        const childWidth = measureSubtree(child);
        layoutNode(child, currentLeft, y + cardHeight + verticalSpacing, currentBox);
        currentLeft += childWidth + horizontalSpacing;
      }
    }
  }

  let currentRootLeft = 0;
  for (const root of roots) {
    const rootWidth = measureSubtree(root);
    layoutNode(root, currentRootLeft, 0);
    currentRootLeft += rootWidth + horizontalSpacing;
  }

  let maxX = 0;
  let maxY = 0;
  for (const n of nodes) {
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }

  const endTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    nodes,
    connectors,
    totalWidth: Math.max(maxX, cardWidth),
    totalHeight: Math.max(maxY, cardHeight),
    engineUsed: 'typescript-fallback',
    executionTimeMs: Math.round((endTime - startTime) * 100) / 100,
  };
}

/**
 * Computes layout directly from a flat list of seats
 */
export function computeLayoutFromSeats(
  seats: OrgSeat[],
  options: LayoutOptions = {}
): LayoutResult {
  const cardWidth = options.cardWidth ?? 260;
  const cardHeight = options.cardHeight ?? 320;
  const horizontalSpacing = options.horizontalSpacing ?? 60;
  const verticalSpacing = options.verticalSpacing ?? 100;

  if (!seats || seats.length === 0) {
    return {
      nodes: [],
      connectors: [],
      totalWidth: 0,
      totalHeight: 0,
      engineUsed: 'typescript-fallback',
      executionTimeMs: 0,
    };
  }

  const tree = buildTreeFromSeats(seats);
  return computeHierarchicalLayout(
    tree,
    cardWidth,
    cardHeight,
    horizontalSpacing,
    verticalSpacing
  );
}
