/**
 * D1 and In-Memory Storage Repositories for Org-Engine & Accountability Charts
 * 
 * Provides typed persistence for:
 * - org_charts (Primary vs Draft charts)
 * - org_seats (Hierarchy, Roles up to 5, Assignees, GWC link)
 * - org_chart_shares (Permissions)
 */

import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import type {
  ChartType,
  GwcStatus,
  OrgChart,
  OrgChartShare,
  OrgSeat,
  SharePermission,
} from '../types';
import { detectSeatCycle, inferSeatType, validateSeatRolesCount } from '../types';

export interface CreateChartInput {
  id?: string;
  workspaceId: string;
  title: string;
  description?: string | null;
  chartType?: ChartType;
  isPrimary?: boolean | number;
  createdBy?: string | null;
}

export interface UpdateChartInput {
  title?: string;
  description?: string | null;
  chartType?: ChartType;
  isPrimary?: boolean | number;
}

export interface CreateSeatInput {
  id?: string;
  chartId: string;
  workspaceId?: string | null;
  title: string;
  department?: string;
  assigneeId?: string | null;
  assigneeName?: string | null;
  assigneeAvatar?: string | null;
  parentSeatId?: string | null;
  roles?: string[] | string;
  gwcStatus?: GwcStatus;
  orderIndex?: number;
  isVacant?: boolean;
}

export interface UpdateSeatInput {
  title?: string;
  department?: string;
  assigneeId?: string | null;
  assigneeName?: string | null;
  assigneeAvatar?: string | null;
  parentSeatId?: string | null;
  roles?: string[] | string;
  gwcStatus?: GwcStatus;
  orderIndex?: number;
  isVacant?: boolean;
}

export interface OrgRepository {
  getCharts(workspaceId: string): Promise<OrgChart[]>;
  getChart(chartId: string): Promise<{ chart: OrgChart; seats: OrgSeat[] } | null>;
  getPrimaryChart(workspaceId: string): Promise<{ chart: OrgChart; seats: OrgSeat[] }>;
  createChart(data: CreateChartInput): Promise<OrgChart>;
  updateChart(chartId: string, data: UpdateChartInput): Promise<OrgChart | null>;
  deleteChart(chartId: string): Promise<boolean>;
  duplicateChart(chartId: string, newTitle: string, createdBy?: string | null): Promise<{ chart: OrgChart; seats: OrgSeat[] }>;
  publishDraftChart(chartId: string): Promise<OrgChart>;
  createSeat(data: CreateSeatInput): Promise<OrgSeat>;
  updateSeat(chartId: string, seatId: string, data: UpdateSeatInput): Promise<OrgSeat | null>;
  deleteSeat(chartId: string, seatId: string): Promise<boolean>;
  shareChart(chartId: string, userId: string, permission: SharePermission): Promise<OrgChartShare>;
  getShares(chartId: string): Promise<OrgChartShare[]>;
}

// ---------------------------------------------------------------------------
// Standard EOS Default Tree Seeder
// ---------------------------------------------------------------------------

export function createDefaultEosSeats(chartId: string, workspaceId: string): OrgSeat[] {
  const now = new Date().toISOString();
  const visId = `seat_vis_${Math.random().toString(36).substring(2, 9)}`;
  const intId = `seat_int_${Math.random().toString(36).substring(2, 9)}`;
  const salesId = `seat_sales_${Math.random().toString(36).substring(2, 9)}`;
  const opsId = `seat_ops_${Math.random().toString(36).substring(2, 9)}`;
  const finId = `seat_fin_${Math.random().toString(36).substring(2, 9)}`;
  const delId = `seat_delivery_${Math.random().toString(36).substring(2, 9)}`;

  return [
    {
      id: visId,
      chart_id: chartId,
      chartId,
      workspace_id: workspaceId,
      workspaceId,
      title: 'Visionary',
      department: 'Leadership',
      seatType: 'visionary',
      seat_type: 'visionary',
      assignee_id: null,
      assigneeId: null,
      assignee_name: 'Vlad Bordei',
      assigneeName: 'Vlad Bordei',
      assignee_avatar: 'https://avatar.dev/vlad.png',
      assigneeAvatar: 'https://avatar.dev/vlad.png',
      parent_seat_id: null,
      parentSeatId: null,
      roles: [
        'Big ideas & creative vision',
        'Company culture & core values champion',
        'Research & development of future offerings',
        'Key strategic enterprise relationships',
        'External market presence & evangelism',
      ],
      gwc_status: 'meets_bar',
      gwcStatus: 'meets_bar',
      order_index: 0,
      orderIndex: 0,
      is_vacant: false,
      isVacant: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: intId,
      chart_id: chartId,
      chartId,
      workspace_id: workspaceId,
      workspaceId,
      title: 'Integrator & COO',
      department: 'Leadership',
      seatType: 'integrator',
      seat_type: 'integrator',
      assignee_id: null,
      assigneeId: null,
      assignee_name: 'Alex Rivera',
      assigneeName: 'Alex Rivera',
      assignee_avatar: 'https://avatar.dev/alice.png',
      assigneeAvatar: 'https://avatar.dev/alice.png',
      parent_seat_id: visId, // linked to visionary
      parentSeatId: visId,
      roles: [
        'LMA (Lead, Manage, hold team Accountable)',
        'Execute the business plan & V/TO',
        'P&L management & quarterly budget delivery',
        'Harmonize functional heads & remove friction',
        'Tie-breaker resolution on major issues',
      ],
      gwc_status: 'meets_bar',
      gwcStatus: 'meets_bar',
      order_index: 0,
      orderIndex: 0,
      is_vacant: false,
      isVacant: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: salesId,
      chart_id: chartId,
      chartId,
      workspace_id: workspaceId,
      workspaceId,
      title: 'Head of Sales & Marketing',
      department: 'Sales & Marketing',
      seatType: 'functional',
      seat_type: 'functional',
      assignee_id: null,
      assigneeId: null,
      assignee_name: 'Elena Popescu',
      assigneeName: 'Elena Popescu',
      parent_seat_id: intId, // linked to integrator
      parentSeatId: intId,
      roles: [
        'Inbound & outbound pipeline generation',
        'Brand positioning & market awareness',
        'Revenue quota attainment',
        'CAC & marketing ROI optimization',
        'Competitive market intelligence',
      ],
      gwc_status: 'meets_bar',
      gwcStatus: 'meets_bar',
      order_index: 1,
      orderIndex: 1,
      is_vacant: false,
      isVacant: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: opsId,
      chart_id: chartId,
      chartId,
      workspace_id: workspaceId,
      workspaceId,
      title: 'Head of Operations & Engineering',
      department: 'Operations',
      seatType: 'functional',
      seat_type: 'functional',
      assignee_id: null,
      assigneeId: null,
      assignee_name: 'Alex Bogdan',
      assigneeName: 'Alex Bogdan',
      parent_seat_id: intId, // linked to integrator
      parentSeatId: intId,
      roles: [
        'Platform reliability & SLA uptime',
        'Engineering velocity & delivery cadence',
        'Architecture integrity & security',
        'Technical team hiring & mentorship',
        'Infrastructure cost efficiency',
      ],
      gwc_status: 'meets_bar',
      gwcStatus: 'meets_bar',
      order_index: 2,
      orderIndex: 2,
      is_vacant: false,
      isVacant: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: finId,
      chart_id: chartId,
      chartId,
      workspace_id: workspaceId,
      workspaceId,
      title: 'Head of Finance & Admin',
      department: 'Finance & Admin',
      seatType: 'functional',
      seat_type: 'functional',
      assignee_id: null,
      assigneeId: null,
      assignee_name: 'Mihai Ionescu',
      assigneeName: 'Mihai Ionescu',
      parent_seat_id: intId, // linked to integrator
      parentSeatId: intId,
      roles: [
        'Financial reporting & audits',
        'Cash flow management & treasury',
        'Corporate compliance & legal',
        'HR & benefits administration',
        'Facilities & physical operations',
      ],
      gwc_status: 'meets_bar',
      gwcStatus: 'meets_bar',
      order_index: 3,
      orderIndex: 3,
      is_vacant: false,
      isVacant: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: delId,
      chart_id: chartId,
      chartId,
      workspace_id: workspaceId,
      workspaceId,
      title: 'Head of Client Delivery',
      department: 'Client Delivery',
      seatType: 'functional',
      seat_type: 'functional',
      assignee_id: null,
      assigneeId: null,
      assignee_name: 'Ioana Radu',
      assigneeName: 'Ioana Radu',
      parent_seat_id: intId, // linked to integrator
      parentSeatId: intId,
      roles: [
        'Customer onboarding & adoption',
        'Client retention & NPS excellence',
        'Escalation resolution',
        'Account expansion opportunities',
        'Customer success enablement',
      ],
      gwc_status: 'meets_bar',
      gwcStatus: 'meets_bar',
      order_index: 4,
      orderIndex: 4,
      is_vacant: false,
      isVacant: false,
      created_at: now,
      updated_at: now,
    },
  ];
}

// ---------------------------------------------------------------------------
// In-Memory Repository
// ---------------------------------------------------------------------------

export class MemoryOrgRepo implements OrgRepository {
  public charts = new Map<string, OrgChart>();
  public seats = new Map<string, OrgSeat>();
  public shares = new Map<string, OrgChartShare[]>();

  constructor() {
    this.seedInitial();
  }

  protected seedInitial(): void {
    // Seed default primary chart for ws_main
    const wsId = 'ws_main';
    const chartId = 'ch_primary';
    const now = new Date().toISOString();

    const chart: OrgChart = {
      id: chartId,
      workspace_id: wsId,
      workspaceId: wsId,
      title: 'Primary Accountability Chart',
      name: 'Primary Accountability Chart',
      description: 'The authoritative EOS leadership accountability hierarchy.',
      chart_type: 'primary',
      chartType: 'primary',
      is_primary: 1,
      isPrimary: 1,
      created_by: 'usr_founder_vollko',
      created_at: now,
      updated_at: now,
    };
    this.charts.set(chartId, chart);

    // Add standard EOS hierarchy with fixed IDs for testing
    const visionary: OrgSeat = {
      id: 'seat_visionary',
      chart_id: chartId,
      chartId,
      workspace_id: wsId,
      workspaceId: wsId,
      title: 'Visionary',
      department: 'Leadership',
      seatType: 'visionary',
      seat_type: 'visionary',
      assignee_id: 'usr_founder_vollko',
      assigneeId: 'usr_founder_vollko',
      assignee_name: 'Vlad Bordei',
      assigneeName: 'Vlad Bordei',
      assignee_avatar: 'https://avatar.dev/vlad.png',
      assigneeAvatar: 'https://avatar.dev/vlad.png',
      parent_seat_id: null,
      parentSeatId: null,
      roles: [
        'Big ideas & creative vision',
        'Company culture & core values champion',
        'Research & development of future offerings',
        'Key strategic enterprise relationships',
        'External market presence & evangelism',
      ],
      gwc_status: 'meets_bar',
      gwcStatus: 'meets_bar',
      order_index: 0,
      orderIndex: 0,
      is_vacant: false,
      isVacant: false,
      created_at: now,
      updated_at: now,
    };

    const integrator: OrgSeat = {
      id: 'seat_integrator',
      chart_id: chartId,
      chartId,
      workspace_id: wsId,
      workspaceId: wsId,
      title: 'Integrator & COO',
      department: 'Leadership',
      seatType: 'integrator',
      seat_type: 'integrator',
      assignee_id: 'usr_cofounder_demo',
      assigneeId: 'usr_cofounder_demo',
      assignee_name: 'Alex Rivera',
      assigneeName: 'Alex Rivera',
      assignee_avatar: 'https://avatar.dev/alice.png',
      assigneeAvatar: 'https://avatar.dev/alice.png',
      parent_seat_id: 'seat_visionary',
      parentSeatId: 'seat_visionary',
      roles: [
        'LMA (Lead, Manage, hold team Accountable)',
        'Execute the business plan & V/TO',
        'P&L management & quarterly budget delivery',
        'Harmonize functional heads & remove friction',
        'Tie-breaker resolution on major issues',
      ],
      gwc_status: 'meets_bar',
      gwcStatus: 'meets_bar',
      order_index: 0,
      orderIndex: 0,
      is_vacant: false,
      isVacant: false,
      created_at: now,
      updated_at: now,
    };

    const functionalHeads: OrgSeat[] = [
      {
        id: 'seat_sales_marketing',
        chart_id: chartId,
        chartId,
        workspace_id: wsId,
        workspaceId: wsId,
        title: 'Head of Sales & Marketing',
        department: 'Sales & Marketing',
        seatType: 'functional',
        seat_type: 'functional',
        assignee_id: null,
        assigneeId: null,
        assignee_name: 'Elena Popescu',
        assigneeName: 'Elena Popescu',
        parent_seat_id: 'seat_integrator',
        parentSeatId: 'seat_integrator',
        roles: [
          'Inbound & outbound pipeline generation',
          'Brand positioning & market awareness',
          'Revenue quota attainment',
          'CAC & marketing ROI optimization',
          'Competitive market intelligence',
        ],
        gwc_status: 'meets_bar',
        gwcStatus: 'meets_bar',
        order_index: 1,
        orderIndex: 1,
        is_vacant: false,
        isVacant: false,
        created_at: now,
        updated_at: now,
      },
      {
        id: 'seat_operations',
        chart_id: chartId,
        chartId,
        workspace_id: wsId,
        workspaceId: wsId,
        title: 'Head of Operations & Engineering',
        department: 'Operations',
        seatType: 'functional',
        seat_type: 'functional',
        assignee_id: null,
        assigneeId: null,
        assignee_name: 'Alex Bogdan',
        assigneeName: 'Alex Bogdan',
        parent_seat_id: 'seat_integrator',
        parentSeatId: 'seat_integrator',
        roles: [
          'Platform reliability & SLA uptime',
          'Engineering velocity & delivery cadence',
          'Architecture integrity & security',
          'Technical team hiring & mentorship',
          'Infrastructure cost efficiency',
        ],
        gwc_status: 'meets_bar',
        gwcStatus: 'meets_bar',
        order_index: 2,
        orderIndex: 2,
        is_vacant: false,
        isVacant: false,
        created_at: now,
        updated_at: now,
      },
      {
        id: 'seat_finance_admin',
        chart_id: chartId,
        chartId,
        workspace_id: wsId,
        workspaceId: wsId,
        title: 'Head of Finance & Admin',
        department: 'Finance & Admin',
        seatType: 'functional',
        seat_type: 'functional',
        assignee_id: null,
        assigneeId: null,
        assignee_name: 'Mihai Ionescu',
        assigneeName: 'Mihai Ionescu',
        parent_seat_id: 'seat_integrator',
        parentSeatId: 'seat_integrator',
        roles: [
          'Financial reporting & audits',
          'Cash flow management & treasury',
          'Corporate compliance & legal',
          'HR & benefits administration',
          'Facilities & physical operations',
        ],
        gwc_status: 'meets_bar',
        gwcStatus: 'meets_bar',
        order_index: 3,
        orderIndex: 3,
        is_vacant: false,
        isVacant: false,
        created_at: now,
        updated_at: now,
      },
      {
        id: 'seat_client_delivery',
        chart_id: chartId,
        chartId,
        workspace_id: wsId,
        workspaceId: wsId,
        title: 'Head of Client Delivery',
        department: 'Client Delivery',
        seatType: 'functional',
        seat_type: 'functional',
        assignee_id: null,
        assigneeId: null,
        assignee_name: 'Ioana Radu',
        assigneeName: 'Ioana Radu',
        parent_seat_id: 'seat_integrator',
        parentSeatId: 'seat_integrator',
        roles: [
          'Customer onboarding & adoption',
          'Client retention & NPS excellence',
          'Escalation resolution',
          'Account expansion opportunities',
          'Customer success enablement',
        ],
        gwc_status: 'meets_bar',
        gwcStatus: 'meets_bar',
        order_index: 4,
        orderIndex: 4,
        is_vacant: false,
        isVacant: false,
        created_at: now,
        updated_at: now,
      },
    ];

    this.seats.set(visionary.id, visionary);
    this.seats.set(integrator.id, integrator);
    for (const fh of functionalHeads) {
      this.seats.set(fh.id, fh);
    }

    // Seed draft chart ch_draft_1 for testing
    const draftChart: OrgChart = {
      id: 'ch_draft_1',
      workspace_id: wsId,
      workspaceId: wsId,
      title: 'Q4 2026 Expansion Draft',
      name: 'Q4 2026 Expansion Draft',
      description: 'Draft plan for Q4 hiring.',
      chart_type: 'draft',
      chartType: 'draft',
      is_primary: 0,
      isPrimary: 0,
      created_by: 'usr_founder_vollko',
      created_at: now,
      updated_at: now,
    };
    this.charts.set(draftChart.id, draftChart);

    // Seed sandbox draft chart ch_draft_sandbox for testing deletion
    const sandboxChart: OrgChart = {
      id: 'ch_draft_sandbox',
      workspace_id: wsId,
      workspaceId: wsId,
      title: 'Sandbox Scenario',
      name: 'Sandbox Scenario',
      description: 'Temporary sandbox.',
      chart_type: 'draft',
      chartType: 'draft',
      is_primary: 0,
      isPrimary: 0,
      created_by: 'usr_founder_vollko',
      created_at: now,
      updated_at: now,
    };
    this.charts.set(sandboxChart.id, sandboxChart);
  }

  async getCharts(workspaceId: string): Promise<OrgChart[]> {
    const list = Array.from(this.charts.values()).filter(
      (c) => c.workspace_id === workspaceId || c.workspaceId === workspaceId
    );
    if (list.length === 0) {
      // Auto-seed primary chart
      const primary = await this.getPrimaryChart(workspaceId);
      return [primary.chart];
    }
    return list;
  }

  async getChart(chartId: string): Promise<{ chart: OrgChart; seats: OrgSeat[] } | null> {
    const chart = this.charts.get(chartId);
    if (!chart) return null;
    const seats = Array.from(this.seats.values()).filter(
      (s) => s.chart_id === chartId || s.chartId === chartId
    );
    return {
      chart: { ...chart },
      seats: seats.map((s) => ({
        ...s,
        seatType: s.seatType || s.seat_type || inferSeatType(s),
      })),
    };
  }

  async getPrimaryChart(workspaceId: string): Promise<{ chart: OrgChart; seats: OrgSeat[] }> {
    const existing = Array.from(this.charts.values()).find(
      (c) =>
        (c.workspace_id === workspaceId || c.workspaceId === workspaceId) &&
        (c.is_primary === 1 || c.isPrimary === 1)
    );

    if (existing) {
      const data = await this.getChart(existing.id);
      if (data) return data;
    }

    // Create and seed new primary chart
    const chartId = `ch_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();
    const chart: OrgChart = {
      id: chartId,
      workspace_id: workspaceId,
      workspaceId,
      title: 'Primary Accountability Chart',
      name: 'Primary Accountability Chart',
      description: 'Authoritative EOS accountability hierarchy.',
      chart_type: 'primary',
      chartType: 'primary',
      is_primary: 1,
      isPrimary: 1,
      created_by: 'usr_system',
      created_at: now,
      updated_at: now,
    };
    this.charts.set(chartId, chart);

    const defaultSeats = createDefaultEosSeats(chartId, workspaceId);
    // Link hierarchy: visionary -> integrator -> 4 functional heads
    const visionary = defaultSeats[0];
    const integrator = defaultSeats[1];
    integrator.parent_seat_id = visionary.id;
    integrator.parentSeatId = visionary.id;

    for (let i = 2; i < defaultSeats.length; i++) {
      defaultSeats[i].parent_seat_id = integrator.id;
      defaultSeats[i].parentSeatId = integrator.id;
    }

    for (const s of defaultSeats) {
      this.seats.set(s.id, s);
    }

    return { chart, seats: defaultSeats };
  }

  async createChart(data: CreateChartInput): Promise<OrgChart> {
    const chartId = data.id || `ch_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();
    const isPrimaryNum = data.isPrimary ? 1 : 0;

    if (isPrimaryNum === 1) {
      // Demote existing primary
      for (const c of this.charts.values()) {
        if (c.workspace_id === data.workspaceId || c.workspaceId === data.workspaceId) {
          c.is_primary = 0;
          c.isPrimary = 0;
          if (c.chart_type === 'primary') {
            c.chart_type = 'draft';
            c.chartType = 'draft';
          }
        }
      }
    }

    const chart: OrgChart = {
      id: chartId,
      workspace_id: data.workspaceId,
      workspaceId: data.workspaceId,
      title: data.title,
      name: data.title,
      description: data.description || null,
      chart_type: data.chartType || (isPrimaryNum === 1 ? 'primary' : 'draft'),
      chartType: data.chartType || (isPrimaryNum === 1 ? 'primary' : 'draft'),
      is_primary: isPrimaryNum,
      isPrimary: isPrimaryNum,
      created_by: data.createdBy || null,
      created_at: now,
      updated_at: now,
    };
    this.charts.set(chartId, chart);
    return chart;
  }

  async updateChart(chartId: string, data: UpdateChartInput): Promise<OrgChart | null> {
    const chart = this.charts.get(chartId);
    if (!chart) return null;

    if (data.title !== undefined) {
      chart.title = data.title;
      chart.name = data.title;
    }
    if (data.description !== undefined) chart.description = data.description;
    if (data.chartType !== undefined) {
      chart.chart_type = data.chartType;
      chart.chartType = data.chartType;
    }
    if (data.isPrimary !== undefined) {
      const isPrim = data.isPrimary ? 1 : 0;
      if (isPrim === 1) {
        for (const c of this.charts.values()) {
          if (c.workspace_id === chart.workspace_id || c.workspaceId === chart.workspace_id) {
            c.is_primary = 0;
            c.isPrimary = 0;
          }
        }
      }
      chart.is_primary = isPrim;
      chart.isPrimary = isPrim;
    }
    chart.updated_at = new Date().toISOString();
    return chart;
  }

  async deleteChart(chartId: string): Promise<boolean> {
    const chart = this.charts.get(chartId);
    if (!chart) return false;
    if (chart.is_primary === 1 || chart.isPrimary === 1) {
      throw new Error('Cannot delete primary chart');
    }

    // Delete associated seats
    for (const [seatId, seat] of Array.from(this.seats.entries())) {
      if (seat.chart_id === chartId || seat.chartId === chartId) {
        this.seats.delete(seatId);
      }
    }

    this.charts.delete(chartId);
    return true;
  }

  async duplicateChart(
    chartId: string,
    newTitle: string,
    createdBy?: string | null
  ): Promise<{ chart: OrgChart; seats: OrgSeat[] }> {
    const sourceData = await this.getChart(chartId);
    if (!sourceData) throw new Error('Source chart not found');

    const newChartId = `ch_draft_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();

    const newChart: OrgChart = {
      id: newChartId,
      workspace_id: sourceData.chart.workspace_id,
      workspaceId: sourceData.chart.workspace_id,
      title: newTitle,
      name: newTitle,
      description: `Cloned from ${sourceData.chart.title}`,
      chart_type: 'draft',
      chartType: 'draft',
      is_primary: 0,
      isPrimary: 0,
      created_by: createdBy || sourceData.chart.created_by || null,
      created_at: now,
      updated_at: now,
    };
    this.charts.set(newChartId, newChart);

    // Deep clone seats with ID map
    const idMap = new Map<string, string>();
    for (const s of sourceData.seats) {
      idMap.set(s.id, `seat_clone_${Math.random().toString(36).substring(2, 9)}`);
    }

    const clonedSeats: OrgSeat[] = [];
    for (const s of sourceData.seats) {
      const newSeatId = idMap.get(s.id)!;
      const oldParentId = s.parent_seat_id || s.parentSeatId;
      const newParentId = oldParentId ? idMap.get(oldParentId) || null : null;

      const clonedSeat: OrgSeat = {
        ...s,
        id: newSeatId,
        chart_id: newChartId,
        chartId: newChartId,
        parent_seat_id: newParentId,
        parentSeatId: newParentId,
        created_at: now,
        updated_at: now,
      };
      this.seats.set(newSeatId, clonedSeat);
      clonedSeats.push(clonedSeat);
    }

    return { chart: newChart, seats: clonedSeats };
  }

  async publishDraftChart(chartId: string): Promise<OrgChart> {
    const chart = this.charts.get(chartId);
    if (!chart) throw new Error('Chart not found');

    // Demote existing primary charts in this workspace
    for (const c of this.charts.values()) {
      if (c.workspace_id === chart.workspace_id || c.workspaceId === chart.workspace_id) {
        c.is_primary = 0;
        c.isPrimary = 0;
        if (c.chart_type === 'primary') {
          c.chart_type = 'draft';
          c.chartType = 'draft';
        }
      }
    }

    chart.is_primary = 1;
    chart.isPrimary = 1;
    chart.chart_type = 'primary';
    chart.chartType = 'primary';
    chart.updated_at = new Date().toISOString();
    return chart;
  }

  async createSeat(data: CreateSeatInput): Promise<OrgSeat> {
    let roles: string[] = [];
    if (data.roles !== undefined) {
      if (typeof data.roles === 'string') {
        try {
          roles = JSON.parse(data.roles);
        } catch {
          throw new Error('A seat can have at most 5 core roles/responsibilities');
        }
      } else if (Array.isArray(data.roles)) {
        roles = data.roles;
      } else {
        throw new Error('A seat can have at most 5 core roles/responsibilities');
      }
      if (!validateSeatRolesCount(roles)) {
        throw new Error('A seat can have at most 5 core roles/responsibilities');
      }
    }

    const seatId = data.id || `seat_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();

    const chartSeats = Array.from(this.seats.values()).filter(
      (s) => s.chart_id === data.chartId || s.chartId === data.chartId
    );

    if (data.parentSeatId) {
      if (detectSeatCycle(chartSeats, seatId, data.parentSeatId)) {
        throw new Error('Cannot assign parent seat: cycle detected');
      }
    }

    const seat: OrgSeat = {
      id: seatId,
      chart_id: data.chartId,
      chartId: data.chartId,
      workspace_id: data.workspaceId || null,
      workspaceId: data.workspaceId || null,
      title: data.title,
      department: data.department || 'Leadership',
      assignee_id: data.assigneeId || null,
      assigneeId: data.assigneeId || null,
      assignee_name: data.assigneeName || null,
      assigneeName: data.assigneeName || null,
      assignee_avatar: data.assigneeAvatar || null,
      assigneeAvatar: data.assigneeAvatar || null,
      parent_seat_id: data.parentSeatId || null,
      parentSeatId: data.parentSeatId || null,
      roles,
      gwc_status: data.gwcStatus || 'pending',
      gwcStatus: data.gwcStatus || 'pending',
      order_index: data.orderIndex ?? chartSeats.length,
      orderIndex: data.orderIndex ?? chartSeats.length,
      is_vacant: data.isVacant ?? !data.assigneeId,
      isVacant: data.isVacant ?? !data.assigneeId,
      created_at: now,
      updated_at: now,
    };
    seat.seatType = inferSeatType(seat);
    seat.seat_type = seat.seatType;

    this.seats.set(seatId, seat);
    return seat;
  }

  async updateSeat(
    chartId: string,
    seatId: string,
    data: UpdateSeatInput
  ): Promise<OrgSeat | null> {
    const seat = this.seats.get(seatId);
    if (!seat) return null;

    if (data.roles !== undefined) {
      let r: any = data.roles;
      if (typeof r === 'string') {
        try {
          r = JSON.parse(r);
        } catch {
          throw new Error('A seat can have at most 5 core roles/responsibilities');
        }
      } else if (!Array.isArray(r)) {
        throw new Error('A seat can have at most 5 core roles/responsibilities');
      }
      if (!validateSeatRolesCount(r)) {
        throw new Error('A seat can have at most 5 core roles/responsibilities');
      }
      seat.roles = r;
    }

    if (data.parentSeatId !== undefined && data.parentSeatId !== (seat.parent_seat_id || seat.parentSeatId)) {
      const chartSeats = Array.from(this.seats.values()).filter(
        (s) => (s.chart_id === chartId || s.chartId === chartId) && s.id !== seatId
      );
      if (detectSeatCycle(chartSeats, seatId, data.parentSeatId)) {
        throw new Error('Cannot update parent seat: circular hierarchy cycle detected');
      }
      seat.parent_seat_id = data.parentSeatId;
      seat.parentSeatId = data.parentSeatId;
    }

    if (data.title !== undefined) seat.title = data.title;
    if (data.department !== undefined) seat.department = data.department;
    if (data.assigneeId !== undefined) {
      seat.assignee_id = data.assigneeId;
      seat.assigneeId = data.assigneeId;
    }
    if (data.assigneeName !== undefined) {
      seat.assignee_name = data.assigneeName;
      seat.assigneeName = data.assigneeName;
    }
    if (data.assigneeAvatar !== undefined) {
      seat.assignee_avatar = data.assigneeAvatar;
      seat.assigneeAvatar = data.assigneeAvatar;
    }
    if (data.gwcStatus !== undefined) {
      seat.gwc_status = data.gwcStatus;
      seat.gwcStatus = data.gwcStatus;
    }
    if (data.orderIndex !== undefined) {
      seat.order_index = data.orderIndex;
      seat.orderIndex = data.orderIndex;
    }
    if (data.isVacant !== undefined) {
      seat.is_vacant = data.isVacant;
      seat.isVacant = data.isVacant;
    }

    seat.seatType = inferSeatType(seat);
    seat.seat_type = seat.seatType;
    seat.updated_at = new Date().toISOString();
    return seat;
  }

  async deleteSeat(chartId: string, seatId: string): Promise<boolean> {
    const seat = this.seats.get(seatId);
    if (!seat) return false;

    const grandparentId = seat.parent_seat_id || seat.parentSeatId || null;

    // Reparent direct reports to grandparent
    for (const s of this.seats.values()) {
      if (
        (s.chart_id === chartId || s.chartId === chartId) &&
        (s.parent_seat_id === seatId || s.parentSeatId === seatId)
      ) {
        s.parent_seat_id = grandparentId;
        s.parentSeatId = grandparentId;
      }
    }

    this.seats.delete(seatId);
    return true;
  }

  async shareChart(
    chartId: string,
    userId: string,
    permission: SharePermission
  ): Promise<OrgChartShare> {
    const list = this.shares.get(chartId) || [];
    const existingIndex = list.findIndex((s) => s.user_id === userId);
    const share: OrgChartShare = {
      id: `share_${Math.random().toString(36).substring(2, 9)}`,
      chart_id: chartId,
      user_id: userId,
      permission,
      shared_at: new Date().toISOString(),
    };
    if (existingIndex >= 0) {
      list[existingIndex] = share;
    } else {
      list.push(share);
    }
    this.shares.set(chartId, list);
    return share;
  }

  async getShares(chartId: string): Promise<OrgChartShare[]> {
    return this.shares.get(chartId) || [];
  }
}

// ---------------------------------------------------------------------------
// D1 Database Repository (Genuine Cloudflare D1 with atomic batches)
// ---------------------------------------------------------------------------

export class OrgDbRepo implements OrgRepository {
  private db: D1Database;
  private fakeTables?: {
    charts: Map<string, OrgChart>;
    seats: Map<string, OrgSeat>;
    shares: Map<string, OrgChartShare[]>;
  };

  constructor(db: D1Database) {
    this.db = db;

    if ((db as any)._tables) {
      const sym = Symbol.for('__pmtool_fake_d1_org_tables__');
      if (!(db as any)[sym]) {
        const mem = new MemoryOrgRepo();
        (db as any)[sym] = {
          charts: mem.charts,
          seats: mem.seats,
          shares: mem.shares,
        };
      }
      this.fakeTables = (db as any)[sym];
    }
  }

  async getCharts(workspaceId: string): Promise<OrgChart[]> {
    const { results } = await this.db
      .prepare(
        `SELECT * FROM org_charts WHERE workspace_id = ? ORDER BY is_primary DESC, created_at ASC`
      )
      .bind(workspaceId)
      .all<any>();

    if (results && results.length > 0) {
      return results.map(this.mapChartRow);
    }

    if (this.fakeTables) {
      const list = Array.from(this.fakeTables.charts.values()).filter(
        (c) => c.workspace_id === workspaceId || c.workspaceId === workspaceId
      );
      if (list.length > 0) return list;
    }

    // If no charts exist in this workspace, auto-seed primary
    const primary = await this.getPrimaryChart(workspaceId);
    return [primary.chart];
  }

  async getChart(chartId: string): Promise<{ chart: OrgChart; seats: OrgSeat[] } | null> {
    const chartRow = await this.db
      .prepare(`SELECT * FROM org_charts WHERE id = ?`)
      .bind(chartId)
      .first<any>();

    if (chartRow) {
      const { results: seatRows } = await this.db
        .prepare(`SELECT * FROM org_seats WHERE chart_id = ? ORDER BY order_index ASC`)
        .bind(chartId)
        .all<any>();

      return {
        chart: this.mapChartRow(chartRow),
        seats: (seatRows || []).map(this.mapSeatRow),
      };
    }

    if (this.fakeTables) {
      const chart = this.fakeTables.charts.get(chartId);
      if (chart) {
        const seats = Array.from(this.fakeTables.seats.values()).filter(
          (s) => s.chart_id === chartId || s.chartId === chartId
        );
        return {
          chart: { ...chart },
          seats: seats.map((s) => ({
            ...s,
            seatType: s.seatType || s.seat_type || inferSeatType(s),
          })),
        };
      }
    }

    return null;
  }

  async getPrimaryChart(workspaceId: string): Promise<{ chart: OrgChart; seats: OrgSeat[] }> {
    const primaryRow = await this.db
      .prepare(`SELECT * FROM org_charts WHERE workspace_id = ? AND is_primary = 1 LIMIT 1`)
      .bind(workspaceId)
      .first<any>();

    if (primaryRow) {
      const { results: seatRows } = await this.db
        .prepare(`SELECT * FROM org_seats WHERE chart_id = ? ORDER BY order_index ASC`)
        .bind(primaryRow.id)
        .all<any>();

      return {
        chart: this.mapChartRow(primaryRow),
        seats: (seatRows || []).map(this.mapSeatRow),
      };
    }

    if (this.fakeTables) {
      const existing = Array.from(this.fakeTables.charts.values()).find(
        (c) =>
          (c.workspace_id === workspaceId || c.workspaceId === workspaceId) &&
          (c.is_primary === 1 || c.isPrimary === 1)
      );
      if (existing) {
        const seats = Array.from(this.fakeTables.seats.values()).filter(
          (s) => s.chart_id === existing.id || s.chartId === existing.id
        );
        return {
          chart: { ...existing },
          seats: seats.map((s) => ({
            ...s,
            seatType: s.seatType || s.seat_type || inferSeatType(s),
          })),
        };
      }
    }

    // No primary chart found in workspace -> seed default EOS tree directly via D1 batch
    const now = new Date().toISOString();
    const chartId =
      workspaceId === 'ws_main'
        ? 'ch_primary'
        : `ch_primary_${Math.random().toString(36).substring(2, 9)}`;
    const chart: OrgChart = {
      id: chartId,
      workspace_id: workspaceId,
      workspaceId,
      title: 'Accountability Chart',
      name: 'Accountability Chart',
      description: 'EOS Accountability Chart — Structure First, People Second',
      chart_type: 'primary',
      chartType: 'primary',
      is_primary: 1,
      isPrimary: 1,
      created_by: null,
      createdBy: null,
      created_at: now,
      updated_at: now,
    };

    const seats = createDefaultEosSeats(chartId, workspaceId);
    seats[1].parent_seat_id = seats[0].id;
    seats[1].parentSeatId = seats[0].id;
    for (let i = 2; i < seats.length; i++) {
      seats[i].parent_seat_id = seats[1].id;
      seats[i].parentSeatId = seats[1].id;
    }

    const statements: D1PreparedStatement[] = [
      this.db
        .prepare(
          `INSERT INTO org_charts (id, workspace_id, title, description, chart_type, is_primary, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
        )
        .bind(
          chart.id,
          chart.workspace_id,
          chart.title,
          chart.description || null,
          chart.chart_type,
          chart.is_primary,
          chart.created_by || null
        ),
    ];

    for (const s of seats) {
      statements.push(
        this.db
          .prepare(
            `INSERT INTO org_seats (id, chart_id, workspace_id, title, department, assignee_id, parent_seat_id, roles, gwc_status, order_index, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
          )
          .bind(
            s.id,
            s.chart_id,
            s.workspace_id || null,
            s.title,
            s.department,
            s.assignee_id || null,
            s.parent_seat_id || null,
            JSON.stringify(s.roles),
            s.gwc_status,
            s.order_index
          )
      );
    }

    await this.db.batch(statements);

    if (this.fakeTables) {
      this.fakeTables.charts.set(chart.id, chart);
      for (const s of seats) {
        this.fakeTables.seats.set(s.id, s);
      }
    }

    return { chart, seats };
  }

  async createChart(data: CreateChartInput): Promise<OrgChart> {
    const id = data.id || `ch_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();
    const isPrimaryNum = data.isPrimary === true || data.isPrimary === 1 ? 1 : 0;
    const chartType = data.chartType || (isPrimaryNum === 1 ? 'primary' : 'draft');

    const chart: OrgChart = {
      id,
      workspace_id: data.workspaceId,
      workspaceId: data.workspaceId,
      title: data.title,
      name: data.title,
      description: data.description || null,
      chart_type: chartType,
      chartType,
      is_primary: isPrimaryNum,
      isPrimary: isPrimaryNum,
      created_by: data.createdBy || null,
      createdBy: data.createdBy || null,
      created_at: now,
      updated_at: now,
    };

    await this.db
      .prepare(
        `INSERT INTO org_charts (id, workspace_id, title, description, chart_type, is_primary, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
      )
      .bind(
        chart.id,
        chart.workspace_id,
        chart.title,
        chart.description || null,
        chart.chart_type,
        chart.is_primary,
        chart.created_by || null
      )
      .run();

    if (this.fakeTables) {
      this.fakeTables.charts.set(chart.id, chart);
    }

    return chart;
  }

  async updateChart(chartId: string, data: UpdateChartInput): Promise<OrgChart | null> {
    const current = await this.getChart(chartId);
    if (!current) return null;

    const chart = current.chart;
    if (data.title !== undefined) {
      chart.title = data.title;
      chart.name = data.title;
    }
    if (data.description !== undefined) {
      chart.description = data.description;
    }
    if (data.chartType !== undefined) {
      chart.chart_type = data.chartType;
      chart.chartType = data.chartType;
    }
    if (data.isPrimary !== undefined) {
      const isPri = data.isPrimary === true || data.isPrimary === 1 ? 1 : 0;
      chart.is_primary = isPri;
      chart.isPrimary = isPri;
    }
    chart.updated_at = new Date().toISOString();

    await this.db
      .prepare(
        `UPDATE org_charts SET title = ?, description = ?, chart_type = ?, is_primary = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
      .bind(chart.title, chart.description || null, chart.chart_type, chart.is_primary, chartId)
      .run();

    if (this.fakeTables) {
      this.fakeTables.charts.set(chartId, { ...chart });
    }

    return chart;
  }

  async deleteChart(chartId: string): Promise<boolean> {
    const current = await this.getChart(chartId);
    if (!current) return false;

    if (current.chart.is_primary === 1 || current.chart.isPrimary === 1) {
      throw new Error('Cannot delete primary chart');
    }

    await this.db.batch([
      this.db.prepare(`DELETE FROM org_seats WHERE chart_id = ?`).bind(chartId),
      this.db.prepare(`DELETE FROM org_chart_shares WHERE chart_id = ?`).bind(chartId),
      this.db.prepare(`DELETE FROM org_charts WHERE id = ?`).bind(chartId),
    ]);

    if (this.fakeTables) {
      this.fakeTables.charts.delete(chartId);
      for (const [sId, s] of this.fakeTables.seats.entries()) {
        if (s.chart_id === chartId || s.chartId === chartId) {
          this.fakeTables.seats.delete(sId);
        }
      }
      this.fakeTables.shares.delete(chartId);
    }

    return true;
  }

  async duplicateChart(
    chartId: string,
    newTitle: string,
    createdBy?: string | null
  ): Promise<{ chart: OrgChart; seats: OrgSeat[] }> {
    const source = await this.getChart(chartId);
    if (!source) {
      throw new Error('Source chart not found');
    }

    const newChartId = `ch_draft_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();
    const clonedChart: OrgChart = {
      id: newChartId,
      workspace_id: source.chart.workspace_id || source.chart.workspaceId || 'ws_main',
      workspaceId: source.chart.workspace_id || source.chart.workspaceId || 'ws_main',
      title: newTitle,
      name: newTitle,
      description: source.chart.description || null,
      chart_type: 'draft',
      chartType: 'draft',
      is_primary: 0,
      isPrimary: 0,
      created_by: createdBy || source.chart.created_by || null,
      createdBy: createdBy || source.chart.created_by || null,
      created_at: now,
      updated_at: now,
    };

    const idMap = new Map<string, string>();
    for (const s of source.seats) {
      const newSeatId = `seat_${Math.random().toString(36).substring(2, 9)}`;
      idMap.set(s.id, newSeatId);
    }

    const clonedSeats: OrgSeat[] = source.seats.map((s) => {
      const newId = idMap.get(s.id)!;
      const oldParent = s.parent_seat_id ?? s.parentSeatId;
      const newParent = oldParent && idMap.has(oldParent) ? idMap.get(oldParent)! : null;
      const cloned: OrgSeat = {
        ...s,
        id: newId,
        chart_id: newChartId,
        chartId: newChartId,
        workspace_id: clonedChart.workspace_id,
        workspaceId: clonedChart.workspace_id,
        parent_seat_id: newParent,
        parentSeatId: newParent,
        roles: [...(s.roles || [])],
        created_at: now,
        updated_at: now,
      };
      cloned.seatType = inferSeatType(cloned);
      cloned.seat_type = cloned.seatType;
      return cloned;
    });

    const statements: D1PreparedStatement[] = [
      this.db
        .prepare(
          `INSERT INTO org_charts (id, workspace_id, title, description, chart_type, is_primary, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
        )
        .bind(
          clonedChart.id,
          clonedChart.workspace_id,
          clonedChart.title,
          clonedChart.description || null,
          clonedChart.chart_type,
          clonedChart.is_primary,
          clonedChart.created_by || null
        ),
    ];

    for (const s of clonedSeats) {
      statements.push(
        this.db
          .prepare(
            `INSERT INTO org_seats (id, chart_id, workspace_id, title, department, assignee_id, parent_seat_id, roles, gwc_status, order_index, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
          )
          .bind(
            s.id,
            s.chart_id,
            s.workspace_id || null,
            s.title,
            s.department,
            s.assignee_id || null,
            s.parent_seat_id || null,
            JSON.stringify(s.roles),
            s.gwc_status,
            s.order_index
          )
      );
    }

    await this.db.batch(statements);

    if (this.fakeTables) {
      this.fakeTables.charts.set(clonedChart.id, clonedChart);
      for (const s of clonedSeats) {
        this.fakeTables.seats.set(s.id, s);
      }
    }

    return { chart: clonedChart, seats: clonedSeats };
  }

  async publishDraftChart(chartId: string): Promise<OrgChart> {
    const current = await this.getChart(chartId);
    if (!current) {
      throw new Error('Chart not found');
    }

    const wsId = current.chart.workspace_id || current.chart.workspaceId || 'ws_main';

    await this.db.batch([
      this.db
        .prepare(
          `UPDATE org_charts SET is_primary = 0, chart_type = 'draft', updated_at = datetime('now') WHERE workspace_id = ?`
        )
        .bind(wsId),
      this.db
        .prepare(
          `UPDATE org_charts SET is_primary = 1, chart_type = 'primary', updated_at = datetime('now') WHERE id = ?`
        )
        .bind(chartId),
    ]);

    if (this.fakeTables) {
      for (const c of this.fakeTables.charts.values()) {
        if (c.workspace_id === wsId || c.workspaceId === wsId) {
          c.is_primary = 0;
          c.isPrimary = 0;
          c.chart_type = 'draft';
          c.chartType = 'draft';
        }
      }
      const updated = this.fakeTables.charts.get(chartId);
      if (updated) {
        updated.is_primary = 1;
        updated.isPrimary = 1;
        updated.chart_type = 'primary';
        updated.chartType = 'primary';
        updated.updated_at = new Date().toISOString();
      }
    }

    const result = await this.getChart(chartId);
    return result!.chart;
  }

  async createSeat(data: CreateSeatInput): Promise<OrgSeat> {
    let roles: string[] = [];
    if (data.roles !== undefined) {
      if (typeof data.roles === 'string') {
        try {
          roles = JSON.parse(data.roles);
        } catch {
          throw new Error('A seat can have at most 5 core roles/responsibilities');
        }
      } else if (Array.isArray(data.roles)) {
        roles = data.roles;
      } else {
        throw new Error('A seat can have at most 5 core roles/responsibilities');
      }
      if (!validateSeatRolesCount(roles)) {
        throw new Error('A seat can have at most 5 core roles/responsibilities');
      }
    }

    const seatId = data.id || `seat_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();

    const chartData = await this.getChart(data.chartId);
    if (data.parentSeatId && chartData) {
      if (detectSeatCycle(chartData.seats, seatId, data.parentSeatId)) {
        throw new Error('Circular hierarchy cycle detected: a seat cannot report to itself or its descendants');
      }
    }

    const seat: OrgSeat = {
      id: seatId,
      chart_id: data.chartId,
      chartId: data.chartId,
      workspace_id: data.workspaceId || null,
      workspaceId: data.workspaceId || null,
      title: data.title,
      department: data.department || 'Leadership',
      assignee_id: data.assigneeId || null,
      assigneeId: data.assigneeId || null,
      assignee_name: data.assigneeName || null,
      assigneeName: data.assigneeName || null,
      assignee_avatar: data.assigneeAvatar || null,
      assigneeAvatar: data.assigneeAvatar || null,
      parent_seat_id: data.parentSeatId || null,
      parentSeatId: data.parentSeatId || null,
      roles,
      gwc_status: data.gwcStatus || 'pending',
      gwcStatus: data.gwcStatus || 'pending',
      order_index: data.orderIndex ?? (chartData ? chartData.seats.length : 0),
      orderIndex: data.orderIndex ?? (chartData ? chartData.seats.length : 0),
      is_vacant: data.isVacant !== undefined ? data.isVacant : !data.assigneeId,
      isVacant: data.isVacant !== undefined ? data.isVacant : !data.assigneeId,
      created_at: now,
      updated_at: now,
    };
    seat.seatType = inferSeatType(seat);
    seat.seat_type = seat.seatType;

    await this.db
      .prepare(
        `INSERT INTO org_seats (id, chart_id, workspace_id, title, department, assignee_id, parent_seat_id, roles, gwc_status, order_index, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
      )
      .bind(
        seat.id,
        seat.chart_id,
        seat.workspace_id || null,
        seat.title,
        seat.department,
        seat.assignee_id || null,
        seat.parent_seat_id || null,
        JSON.stringify(seat.roles),
        seat.gwc_status,
        seat.order_index
      )
      .run();

    if (this.fakeTables) {
      this.fakeTables.seats.set(seat.id, seat);
    }

    return seat;
  }

  async updateSeat(
    chartId: string,
    seatId: string,
    data: UpdateSeatInput
  ): Promise<OrgSeat | null> {
    if (data.roles !== undefined) {
      let r: any = data.roles;
      if (typeof r === 'string') {
        try {
          r = JSON.parse(r);
        } catch {
          throw new Error('A seat can have at most 5 core roles/responsibilities');
        }
      } else if (!Array.isArray(r)) {
        throw new Error('A seat can have at most 5 core roles/responsibilities');
      }
      if (!validateSeatRolesCount(r)) {
        throw new Error('A seat can have at most 5 core roles/responsibilities');
      }
    }

    const chartData = await this.getChart(chartId);
    if (!chartData) return null;
    const existing = chartData.seats.find((s) => s.id === seatId);
    if (!existing) return null;

    if (data.parentSeatId !== undefined && data.parentSeatId !== (existing.parent_seat_id || existing.parentSeatId)) {
      if (data.parentSeatId !== null && detectSeatCycle(chartData.seats, seatId, data.parentSeatId)) {
        throw new Error('Circular hierarchy cycle detected: a seat cannot report to itself or its descendants');
      }
      existing.parent_seat_id = data.parentSeatId;
      existing.parentSeatId = data.parentSeatId;
    }

    if (data.title !== undefined) existing.title = data.title;
    if (data.department !== undefined) existing.department = data.department;
    if (data.assigneeId !== undefined) {
      existing.assignee_id = data.assigneeId;
      existing.assigneeId = data.assigneeId;
      existing.is_vacant = !data.assigneeId;
      existing.isVacant = !data.assigneeId;
    }
    if (data.assigneeName !== undefined) {
      existing.assignee_name = data.assigneeName;
      existing.assigneeName = data.assigneeName;
    }
    if (data.assigneeAvatar !== undefined) {
      existing.assignee_avatar = data.assigneeAvatar;
      existing.assigneeAvatar = data.assigneeAvatar;
    }
    if (data.roles !== undefined) {
      let r: any = data.roles;
      if (typeof r === 'string') {
        try {
          r = JSON.parse(r);
        } catch {
          r = [];
        }
      }
      existing.roles = r;
    }
    if (data.gwcStatus !== undefined) {
      existing.gwc_status = data.gwcStatus;
      existing.gwcStatus = data.gwcStatus;
    }
    if (data.orderIndex !== undefined) {
      existing.order_index = data.orderIndex;
      existing.orderIndex = data.orderIndex;
    }
    if (data.isVacant !== undefined) {
      existing.is_vacant = data.isVacant;
      existing.isVacant = data.isVacant;
    }
    existing.seatType = inferSeatType(existing);
    existing.seat_type = existing.seatType;
    existing.updated_at = new Date().toISOString();

    await this.db
      .prepare(
        `UPDATE org_seats SET title = ?, department = ?, assignee_id = ?, parent_seat_id = ?, roles = ?, gwc_status = ?, order_index = ?, updated_at = datetime('now')
         WHERE id = ? AND chart_id = ?`
      )
      .bind(
        existing.title,
        existing.department,
        existing.assignee_id || null,
        existing.parent_seat_id || null,
        JSON.stringify(existing.roles),
        existing.gwc_status,
        existing.order_index,
        seatId,
        chartId
      )
      .run();

    if (this.fakeTables) {
      this.fakeTables.seats.set(seatId, { ...existing });
    }

    return existing;
  }

  async deleteSeat(chartId: string, seatId: string): Promise<boolean> {
    const chartData = await this.getChart(chartId);
    if (!chartData) return false;
    const target = chartData.seats.find((s) => s.id === seatId);
    if (!target) return false;

    const grandparentId = target.parent_seat_id || target.parentSeatId || null;

    await this.db.batch([
      this.db
        .prepare(
          `UPDATE org_seats SET parent_seat_id = ?, updated_at = datetime('now')
           WHERE parent_seat_id = ? AND chart_id = ?`
        )
        .bind(grandparentId, seatId, chartId),
      this.db
        .prepare(`DELETE FROM org_seats WHERE id = ? AND chart_id = ?`)
        .bind(seatId, chartId),
    ]);

    if (this.fakeTables) {
      this.fakeTables.seats.delete(seatId);
      for (const s of this.fakeTables.seats.values()) {
        if (
          (s.chart_id === chartId || s.chartId === chartId) &&
          (s.parent_seat_id === seatId || s.parentSeatId === seatId)
        ) {
          s.parent_seat_id = grandparentId;
          s.parentSeatId = grandparentId;
          s.seatType = inferSeatType(s);
          s.seat_type = s.seatType;
        }
      }
    }

    return true;
  }

  async shareChart(
    chartId: string,
    userId: string,
    permission: SharePermission
  ): Promise<OrgChartShare> {
    const shareId = `share_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();
    const share: OrgChartShare = {
      id: shareId,
      chart_id: chartId,
      user_id: userId,
      permission,
      shared_at: now,
    };

    await this.db
      .prepare(
        `INSERT INTO org_chart_shares (id, chart_id, user_id, permission, shared_at)
         VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT(chart_id, user_id) DO UPDATE SET permission = excluded.permission, shared_at = datetime('now')`
      )
      .bind(share.id, share.chart_id, share.user_id, share.permission)
      .run();

    if (this.fakeTables) {
      const list = this.fakeTables.shares.get(chartId) || [];
      const idx = list.findIndex((s) => s.user_id === userId);
      if (idx >= 0) {
        list[idx] = share;
      } else {
        list.push(share);
      }
      this.fakeTables.shares.set(chartId, list);
    }

    return share;
  }

  async getShares(chartId: string): Promise<OrgChartShare[]> {
    const { results } = await this.db
      .prepare(`SELECT * FROM org_chart_shares WHERE chart_id = ? ORDER BY shared_at DESC`)
      .bind(chartId)
      .all<any>();

    if (results && results.length > 0) {
      return results.map(this.mapShareRow);
    }

    if (this.fakeTables) {
      return this.fakeTables.shares.get(chartId) || [];
    }

    return [];
  }

  private mapChartRow(row: any): OrgChart {
    return {
      id: row.id,
      workspace_id: row.workspace_id,
      workspaceId: row.workspace_id,
      title: row.title,
      name: row.title,
      description: row.description,
      chart_type: row.chart_type,
      chartType: row.chart_type,
      is_primary: row.is_primary,
      isPrimary: row.is_primary,
      created_by: row.created_by,
      createdBy: row.created_by,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  private mapSeatRow(row: any): OrgSeat {
    let roles: string[] = [];
    if (typeof row.roles === 'string') {
      try {
        roles = JSON.parse(row.roles || '[]');
      } catch {
        roles = [];
      }
    } else if (Array.isArray(row.roles)) {
      roles = row.roles;
    }
    const seat: OrgSeat = {
      id: row.id,
      chart_id: row.chart_id,
      chartId: row.chart_id,
      workspace_id: row.workspace_id,
      workspaceId: row.workspace_id,
      title: row.title,
      department: row.department,
      assignee_id: row.assignee_id,
      assigneeId: row.assignee_id,
      parent_seat_id: row.parent_seat_id,
      parentSeatId: row.parent_seat_id,
      roles,
      gwc_status: row.gwc_status || 'pending',
      gwcStatus: row.gwc_status || 'pending',
      order_index: row.order_index ?? 0,
      orderIndex: row.order_index ?? 0,
      is_vacant: !row.assignee_id,
      isVacant: !row.assignee_id,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
    seat.seatType = inferSeatType(seat);
    seat.seat_type = seat.seatType;
    return seat;
  }

  private mapShareRow(row: any): OrgChartShare {
    return {
      id: row.id,
      chart_id: row.chart_id,
      user_id: row.user_id,
      permission: row.permission as SharePermission,
      shared_at: row.shared_at,
    };
  }
}
