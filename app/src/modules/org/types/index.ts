/**
 * Domain types & interfaces for Org-Engine & EOS Accountability Chart
 * 
 * Strict alignment with D1 schema.sql:
 * - org_charts
 * - org_seats
 * - org_chart_shares
 */

export type ChartType = 'primary' | 'draft' | 'department';
export type SeatType = 'visionary' | 'integrator' | 'functional' | 'departmental';
export type GwcStatus = 'meets_bar' | 'below_bar' | 'pending';
export type SharePermission = 'view' | 'edit' | 'admin';

export interface OrgChart {
  id: string;
  workspace_id: string;
  workspaceId?: string;
  title: string;
  name?: string;
  description?: string | null;
  chart_type: ChartType;
  chartType?: ChartType;
  is_primary: number; // 0 or 1 in SQLite
  isPrimary?: number;
  created_by?: string | null;
  createdBy?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface OrgSeat {
  id: string;
  chart_id: string;
  chartId?: string;
  workspace_id?: string | null;
  workspaceId?: string | null;
  title: string;
  department: string;
  seatType?: SeatType;
  seat_type?: SeatType;
  assignee_id?: string | null;
  assigneeId?: string | null;
  assigneeName?: string | null;
  assignee_name?: string | null;
  assigneeAvatar?: string | null;
  assignee_avatar?: string | null;
  parent_seat_id?: string | null;
  parentSeatId?: string | null;
  roles: string[]; // up to 5 roles
  gwc_status: GwcStatus;
  gwcStatus?: GwcStatus;
  order_index: number;
  orderIndex?: number;
  is_vacant?: boolean;
  isVacant?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface OrgChartShare {
  id: string;
  chart_id: string;
  user_id: string;
  permission: SharePermission;
  shared_at?: string;
}

export interface OrgSeatNode {
  id: string;
  title: string;
  seatType: SeatType;
  department: string;
  assigneeId?: string;
  assigneeName?: string;
  assigneeAvatar?: string;
  roles: string[];
  parentSeatId?: string;
  gwcStatus?: GwcStatus;
  isVacant?: boolean;
  orderIndex?: number;
  children?: OrgSeatNode[];
}

export interface BoundingBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ConnectorPoint {
  x: number;
  y: number;
}

export interface ConnectorLine {
  fromId: string;
  toId: string;
  points: ConnectorPoint[];
}

export interface LayoutResult {
  nodes: BoundingBox[];
  connectors: ConnectorLine[];
  totalWidth: number;
  totalHeight: number;
  engineUsed?: 'wasm' | 'typescript-fallback';
  executionTimeMs?: number;
}

/**
 * Validates that an accountability seat has strictly up to 5 roles.
 * Core EOS Traction invariant.
 */
export function validateSeatRolesCount(roles: unknown): boolean {
  let parsed = roles;
  if (typeof roles === 'string') {
    try {
      parsed = JSON.parse(roles);
    } catch {
      return false;
    }
  }
  if (!Array.isArray(parsed)) return false;
  return parsed.length <= 5;
}

/**
 * Infers seat type based on title or hierarchy position
 */
export function inferSeatType(seat: {
  title?: string;
  parent_seat_id?: string | null;
  parentSeatId?: string | null;
  seat_type?: string;
  seatType?: string;
}): SeatType {
  if (seat.seatType) return seat.seatType as SeatType;
  if (seat.seat_type) return seat.seat_type as SeatType;
  const title = (seat.title || '').toLowerCase();
  const parentId = seat.parent_seat_id ?? seat.parentSeatId;

  if (title.includes('visionary') || !parentId) return 'visionary';
  if (title.includes('integrator') || title.includes('coo')) return 'integrator';
  if (
    title.includes('head of') ||
    title.includes('vp') ||
    title.includes('director') ||
    ['sales & marketing', 'operations', 'finance & admin', 'client delivery'].includes(
      (seat as any).department?.toLowerCase()
    )
  ) {
    return 'functional';
  }
  return 'departmental';
}

/**
 * Detects if setting proposedParentId for proposedSeatId would create a cycle.
 */
export function detectSeatCycle(
  existingSeats: Array<{ id: string; parent_seat_id?: string | null; parentSeatId?: string | null }>,
  proposedSeatId: string,
  proposedParentId: string | null | undefined
): boolean {
  if (!proposedParentId) return false;
  if (proposedSeatId === proposedParentId) return true;

  const parentMap = new Map<string, string>();
  for (const s of existingSeats) {
    const p = s.parent_seat_id ?? s.parentSeatId;
    if (p) parentMap.set(s.id, p);
  }
  parentMap.set(proposedSeatId, proposedParentId);

  const visited = new Set<string>();
  let current: string | undefined = proposedSeatId;

  while (current) {
    if (visited.has(current)) return true;
    visited.add(current);
    current = parentMap.get(current);
  }

  return false;
}
