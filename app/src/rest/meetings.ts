import { Hono } from 'hono';
import type { Env, UserSession, WorkspaceMeetingRecord, MeetingAgendaData, AgendaSection, MeetingActionItem, MeetingRating } from '../types';
import { DbRepo } from '../db/repo';
import { sanitizeString } from '../utils/security';
import { TaskSyncService } from '../modules/calendar/meetings/task-sync';
import {
  createMeetingSchema,
  updateMeetingSchema,
  meetingActionItemInputSchema,
  meetingRatingInputSchema,
  meetingIdsIssuesSchema,
} from './validation';

export const meetingsRouter = new Hono<{
  Bindings: Env;
  Variables: {
    user: UserSession;
    repo: DbRepo;
  };
}>();

export const EOS_L10_SECTIONS: Omit<AgendaSection, 'id' | 'isCompleted'>[] = [
  { title: 'Good News / Segue', allocatedMinutes: 5, orderIndex: 0 },
  { title: 'Scorecard Review', allocatedMinutes: 5, orderIndex: 1 },
  { title: 'Rock Review', allocatedMinutes: 5, orderIndex: 2 },
  { title: 'Customer & Team Headlines', allocatedMinutes: 5, orderIndex: 3 },
  { title: 'To-Do List Review', allocatedMinutes: 5, orderIndex: 4 },
  { title: 'IDS (Identify, Discuss, Solve)', allocatedMinutes: 60, orderIndex: 5 },
  { title: 'Conclude (Recap To-Dos & Rate 1-10)', allocatedMinutes: 5, orderIndex: 6 },
];

export const ONE_ON_ONE_SECTIONS: Omit<AgendaSection, 'id' | 'isCompleted'>[] = [
  { title: 'Personal Check-in & Wellbeing', allocatedMinutes: 10, orderIndex: 0 },
  { title: 'Direct Report Priorities & Blockers', allocatedMinutes: 20, orderIndex: 1 },
  { title: 'Manager Feedback & Alignment', allocatedMinutes: 15, orderIndex: 2 },
  { title: 'Action Items & Next Commitments', allocatedMinutes: 5, orderIndex: 3 },
];

export const QUARTERLY_PULSING_SECTIONS: Omit<AgendaSection, 'id' | 'isCompleted'>[] = [
  { title: 'Previous Quarter Review & Wins', allocatedMinutes: 60, orderIndex: 0 },
  { title: 'V/TO & Vision Alignment Check', allocatedMinutes: 120, orderIndex: 1 },
  { title: 'Establish Next Quarter Rocks', allocatedMinutes: 120, orderIndex: 2 },
  { title: 'Key Issues & Long-Term IDS', allocatedMinutes: 180, orderIndex: 3 },
  { title: 'Next Steps & Rollout Plan', allocatedMinutes: 30, orderIndex: 4 },
];

export const STANDUP_SECTIONS: Omit<AgendaSection, 'id' | 'isCompleted'>[] = [
  { title: "Yesterday's Achievements", allocatedMinutes: 5, orderIndex: 0 },
  { title: "Today's Priorities", allocatedMinutes: 5, orderIndex: 1 },
  { title: 'Blockers & Impediments', allocatedMinutes: 5, orderIndex: 2 },
];

export function buildSections(meetingType: string, customSections?: Array<{ title: string; allocatedMinutes: number }>): AgendaSection[] {
  let template: Omit<AgendaSection, 'id' | 'isCompleted'>[] = EOS_L10_SECTIONS;
  if (meetingType === 'one_on_one') template = ONE_ON_ONE_SECTIONS;
  else if (meetingType === 'quarterly_pulsing') template = QUARTERLY_PULSING_SECTIONS;
  else if (meetingType === 'standup') template = STANDUP_SECTIONS;
  else if (customSections && customSections.length > 0) {
    template = customSections.map((s, idx) => ({
      title: s.title,
      allocatedMinutes: s.allocatedMinutes,
      orderIndex: idx,
    }));
  }

  return template.map((s, idx) => ({
    id: `sec_${idx}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    title: s.title,
    allocatedMinutes: s.allocatedMinutes,
    orderIndex: s.orderIndex,
    isCompleted: false,
  }));
}

export function buildDefaultMeetings(workspaceId: string, teamId: string = 'leadership'): MeetingAgendaData[] {
  const now = Date.now();
  // Next Tuesday at 09:00 AM
  const nextTuesday = new Date();
  nextTuesday.setDate(nextTuesday.getDate() + ((2 + 7 - nextTuesday.getDay()) % 7 || 7));
  nextTuesday.setHours(9, 0, 0, 0);

  const prevTuesday = new Date(nextTuesday);
  prevTuesday.setDate(prevTuesday.getDate() - 7);

  return [
    {
      id: `mtg_l10_upcoming_${workspaceId}_${teamId}`,
      workspaceId,
      teamId,
      title: 'Weekly Leadership Level 10 Meeting',
      meetingType: 'l10',
      status: 'planned',
      scheduledAt: nextTuesday.toISOString(),
      currentSectionIndex: 0,
      sections: buildSections('l10'),
      actionItems: [
        {
          id: 'act_seed_1',
          task: 'Review updated enterprise sales decks with Sylvia',
          assigneeName: 'Vlad',
          assigneeEmail: 'founder@vollko.example',
          dueDate: '2026-03-18',
          isCompleted: false,
          createdAt: now - 86400000,
        },
        {
          id: 'act_seed_2',
          task: 'Conduct CRM adoption retrospective across client teams',
          assigneeName: 'Amanda WeaverY',
          assigneeEmail: 'amanda@vollko.example',
          dueDate: '2026-03-20',
          isCompleted: false,
          createdAt: now - 86400000,
        },
      ],
      ratings: [],
      headlines: [
        {
          id: 'hd_1',
          type: 'customer',
          text: 'Enterprise client renewal signed for 3-year contract with zero churn',
          source: 'Customer Success',
        },
        {
          id: 'hd_2',
          type: 'employee',
          text: 'Chris onboarded 2 strategic backend engineers ahead of schedule',
          source: 'People Team',
        },
      ],
      generalNotes: 'Weekly Meeting Pulse: Reviewing Q1 measurables, milestone health on Rocks, and IDS on top 3 blockers.',
      idsIssues: [
        { id: 'ids_seed_1', text: 'Enterprise API rate limits spiking during EU peak hours', isSolved: false },
        { id: 'ids_seed_2', text: 'Customer onboarding conversion dropped 4% this sprint', isSolved: false },
      ],
      createdAt: now - 86400000,
      updatedAt: now - 86400000,
    },
    {
      id: `mtg_l10_past_${workspaceId}_${teamId}`,
      workspaceId,
      teamId,
      title: 'Weekly Leadership Level 10 Meeting (Prior Week)',
      meetingType: 'l10',
      status: 'completed',
      scheduledAt: prevTuesday.toISOString(),
      startedAt: prevTuesday.getTime(),
      completedAt: prevTuesday.getTime() + 90 * 60 * 1000,
      currentSectionIndex: 6,
      sections: buildSections('l10').map((s) => ({ ...s, isCompleted: true })),
      actionItems: [
        {
          id: 'act_past_1',
          task: 'Audit cloud infrastructure costs for Q1 rightsizing',
          assigneeName: 'Sophie Gibson',
          assigneeEmail: 'sophie@vollko.example',
          dueDate: '2026-03-10',
          isCompleted: true,
          createdAt: prevTuesday.getTime(),
        },
        {
          id: 'act_past_2',
          task: 'Schedule Brand Strategy service pilot launch',
          assigneeName: 'Sylvia Thompson',
          assigneeEmail: 'sylvia@vollko.example',
          dueDate: '2026-03-12',
          isCompleted: true,
          createdAt: prevTuesday.getTime(),
        },
      ],
      ratings: [
        { attendeeEmail: 'founder@vollko.example', attendeeName: 'Vlad', score: 9, feedback: 'Great focus on solving the real root cause in IDS.' },
        { attendeeEmail: 'amanda@vollko.example', attendeeName: 'Amanda WeaverY', score: 10, feedback: 'Finished exactly on time at 90m.' },
        { attendeeEmail: 'sophie@vollko.example', attendeeName: 'Sophie Gibson', score: 9, feedback: 'Very actionable solutions for our cost targets.' },
      ],
      headlines: [
        { id: 'hd_past_1', type: 'customer', text: 'New enterprise beta pilot launched successfully', source: 'Product' },
      ],
      generalNotes: 'All 7 agenda sections executed smoothly. Average rating 9.3/10.',
      createdAt: prevTuesday.getTime(),
      updatedAt: prevTuesday.getTime() + 90 * 60 * 1000,
    },
    {
      id: `mtg_qp_upcoming_${workspaceId}_${teamId}`,
      workspaceId,
      teamId,
      title: 'Q2 Strategic Alignment & Rock Setting Session',
      meetingType: 'quarterly_pulsing',
      status: 'planned',
      scheduledAt: new Date(nextTuesday.getTime() + 14 * 86400000).toISOString(),
      currentSectionIndex: 0,
      sections: buildSections('quarterly_pulsing'),
      actionItems: [
        {
          id: 'act_qp_1',
          task: 'Synthesize customer satisfaction survey and market insights',
          assigneeName: 'Vlad',
          assigneeEmail: 'founder@vollko.example',
          dueDate: '2026-04-01',
          isCompleted: false,
          createdAt: now - 86400000,
        },
      ],
      ratings: [],
      headlines: [],
      generalNotes: 'Full-Day EOS Quarterly Pulsing: Review Q1 execution metrics, evaluate V/TO alignment, formulate Q2 Rocks, and deep-dive top organizational issues.',
      createdAt: now - 86400000,
      updatedAt: now - 86400000,
    },
    {
      id: 'mtg_qp_past',
      workspaceId,
      teamId,
      title: 'Q1 Strategic Pulsing & Executive Reset',
      meetingType: 'quarterly_pulsing',
      status: 'completed',
      scheduledAt: new Date(prevTuesday.getTime() - 80 * 86400000).toISOString(),
      startedAt: prevTuesday.getTime() - 80 * 86400000,
      completedAt: prevTuesday.getTime() - 80 * 86400000 + 480 * 60 * 1000,
      currentSectionIndex: 4,
      sections: buildSections('quarterly_pulsing').map((s) => ({ ...s, isCompleted: true })),
      actionItems: [
        {
          id: 'act_qp_past_1',
          task: 'Publish updated 1-year goals to company handbook',
          assigneeName: 'Sophie Gibson',
          assigneeEmail: 'sophie@vollko.example',
          dueDate: '2026-01-15',
          isCompleted: true,
          createdAt: prevTuesday.getTime() - 80 * 86400000,
        },
      ],
      ratings: [
        { attendeeEmail: 'founder@vollko.example', attendeeName: 'Vlad', score: 10, feedback: 'Unanimous alignment on core focus and Q1 revenue rocks.' },
        { attendeeEmail: 'sophie@vollko.example', attendeeName: 'Sophie Gibson', score: 9, feedback: 'High energy session and clear ownership.' },
      ],
      headlines: [],
      generalNotes: 'Full day session completed. Refreshed 3-Year Picture and set 5 company rocks.',
      createdAt: prevTuesday.getTime() - 80 * 86400000,
      updatedAt: prevTuesday.getTime() - 80 * 86400000 + 480 * 60 * 1000,
    },
    {
      id: 'mtg_1on1_upcoming',
      workspaceId,
      teamId,
      title: 'Product & Engineering Leadership 1-on-1 (Vlad & Sophie)',
      meetingType: 'one_on_one',
      status: 'planned',
      scheduledAt: new Date(nextTuesday.getTime() + 2 * 86400000).toISOString(),
      currentSectionIndex: 0,
      sections: buildSections('one_on_one'),
      actionItems: [
        {
          id: 'act_1on1_1',
          task: 'Review cloud database auto-scaling runbook',
          assigneeName: 'Sophie Gibson',
          assigneeEmail: 'sophie@vollko.example',
          dueDate: '2026-03-25',
          isCompleted: false,
          createdAt: now,
        },
      ],
      ratings: [],
      headlines: [],
      generalNotes: 'Bi-weekly 45-minute sync: Wellbeing check-in, priority milestones, two-way feedback, and mutual commitments.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mtg_1on1_past',
      workspaceId,
      teamId,
      title: 'Product & Engineering Leadership 1-on-1 (Prior Session)',
      meetingType: 'one_on_one',
      status: 'completed',
      scheduledAt: new Date(prevTuesday.getTime() + 2 * 86400000).toISOString(),
      startedAt: prevTuesday.getTime() + 2 * 86400000,
      completedAt: prevTuesday.getTime() + 2 * 86400000 + 45 * 60 * 1000,
      currentSectionIndex: 3,
      sections: buildSections('one_on_one').map((s) => ({ ...s, isCompleted: true })),
      actionItems: [
        {
          id: 'act_1on1_p1',
          task: 'Streamline PR review SLAs for backend core module',
          assigneeName: 'Sophie Gibson',
          assigneeEmail: 'sophie@vollko.example',
          dueDate: '2026-03-05',
          isCompleted: true,
          createdAt: prevTuesday.getTime(),
        },
      ],
      ratings: [
        { attendeeEmail: 'sophie@vollko.example', attendeeName: 'Sophie Gibson', score: 10, feedback: 'Great clarity on engineering sprint focus.' },
      ],
      headlines: [],
      generalNotes: 'Completed 45m check-in. Addressed review turnaround times.',
      createdAt: prevTuesday.getTime(),
      updatedAt: prevTuesday.getTime() + 45 * 60 * 1000,
    },
    {
      id: 'mtg_standup_upcoming',
      workspaceId,
      teamId,
      title: 'Daily Engineering & Product Standup',
      meetingType: 'standup',
      status: 'planned',
      scheduledAt: new Date(now + 86400000).toISOString(),
      currentSectionIndex: 0,
      sections: buildSections('standup'),
      actionItems: [],
      ratings: [],
      headlines: [],
      generalNotes: '15-minute daily high-velocity sync: Yesterday achievements, today commitments, and instant blocker elevation.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mtg_standup_past',
      workspaceId,
      teamId,
      title: 'Daily Engineering & Product Standup (Yesterday)',
      meetingType: 'standup',
      status: 'completed',
      scheduledAt: new Date(now - 86400000).toISOString(),
      startedAt: now - 86400000,
      completedAt: now - 86400000 + 15 * 60 * 1000,
      currentSectionIndex: 2,
      sections: buildSections('standup').map((s) => ({ ...s, isCompleted: true })),
      actionItems: [],
      ratings: [
        { attendeeEmail: 'founder@vollko.example', attendeeName: 'Vlad', score: 10, feedback: 'Quick and efficient 12m standup.' },
      ],
      headlines: [],
      generalNotes: 'All blockers resolved in real time.',
      createdAt: now - 86400000,
      updatedAt: now - 86400000 + 15 * 60 * 1000,
    },
  ];
}

// 1. GET /:workspaceId/meetings - List meetings for workspace & team
meetingsRouter.get('/:workspaceId/meetings', async (c) => {
  const repo = c.get('repo');
  const workspaceId = c.req.param('workspaceId');
  const teamId = c.req.query('teamId');

  let records = await repo.getWorkspaceMeetings(workspaceId, teamId);

  // Only seed default demo meetings if explicitly requested via ?seed=true or in test environment
  if (records.length === 0 && (c.env.ENVIRONMENT === 'test' || c.req.query('seed') === 'true')) {
    const defaults = buildDefaultMeetings(workspaceId, teamId || 'leadership');
    for (const d of defaults) {
      await repo.upsertMeeting({
        id: d.id,
        workspace_id: workspaceId,
        team_id: d.teamId,
        title: d.title,
        meeting_type: d.meetingType,
        status: d.status,
        scheduled_at: d.scheduledAt,
        started_at: d.startedAt,
        completed_at: d.completedAt,
        current_section_index: d.currentSectionIndex,
        data: JSON.stringify(d),
      });
    }
    records = await repo.getWorkspaceMeetings(workspaceId, teamId);
  }

  const meetings: MeetingAgendaData[] = records.map((r) => {
    try {
      return JSON.parse(r.data);
    } catch {
      return {
        id: r.id,
        workspaceId: r.workspace_id,
        teamId: r.team_id,
        title: r.title,
        meetingType: r.meeting_type as any,
        status: r.status as any,
        scheduledAt: r.scheduled_at,
        startedAt: r.started_at,
        completedAt: r.completed_at,
        currentSectionIndex: r.current_section_index,
        sections: [],
        actionItems: [],
        ratings: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    }
  });

  return c.json({ success: true, data: meetings });
});

// 2. POST /:workspaceId/meetings - Create meeting
meetingsRouter.post('/:workspaceId/meetings', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const workspaceId = c.req.param('workspaceId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = createMeetingSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;

  const title = body.title;
  const teamId = body.teamId;
  const meetingType = body.meetingType;
  const scheduledAt = body.scheduledAt;
  const id = `mtg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const sections = buildSections(meetingType, body.customSections);
  const now = Date.now();

  const agendaData: MeetingAgendaData = {
    id,
    workspaceId,
    teamId,
    title,
    meetingType: meetingType as any,
    status: 'planned',
    scheduledAt,
    currentSectionIndex: 0,
    sections,
    actionItems: [],
    ratings: [],
    headlines: body.headlines || [],
    generalNotes: body.generalNotes || '',
    createdAt: now,
    updatedAt: now,
  };

  const record = await repo.upsertMeeting(
    {
      id,
      workspace_id: workspaceId,
      team_id: teamId,
      title,
      meeting_type: meetingType as any,
      status: 'planned',
      scheduled_at: scheduledAt,
      current_section_index: 0,
      data: JSON.stringify(agendaData),
    },
    user?.id
  );

  return c.json({ success: true, data: agendaData, record });
});

// 3. GET /:workspaceId/meetings/:meetingId - Get single meeting
meetingsRouter.get('/:workspaceId/meetings/:meetingId', async (c) => {
  const repo = c.get('repo');
  const meetingId = c.req.param('meetingId');

  const record = await repo.getMeetingById(meetingId);
  if (!record) return c.json({ error: 'Meeting not found' }, 404);

  try {
    const data: MeetingAgendaData = JSON.parse(record.data);
    return c.json({ success: true, data });
  } catch {
    return c.json({ error: 'Corrupt meeting data' }, 500);
  }
});

// 4. PATCH /:workspaceId/meetings/:meetingId - Update meeting details
meetingsRouter.patch('/:workspaceId/meetings/:meetingId', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const meetingId = c.req.param('meetingId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const record = await repo.getMeetingById(meetingId);
  if (!record) return c.json({ error: 'Meeting not found' }, 404);

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = updateMeetingSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;

  let data: MeetingAgendaData = JSON.parse(record.data);
  if (body.title !== undefined) data.title = body.title;
  if (body.scheduledAt !== undefined) data.scheduledAt = body.scheduledAt;
  if (body.generalNotes !== undefined) data.generalNotes = body.generalNotes;
  if (body.status !== undefined) data.status = body.status;
  if (body.headlines !== undefined) data.headlines = body.headlines;

  data.updatedAt = Date.now();

  await repo.upsertMeeting(
    {
      id: meetingId,
      workspace_id: record.workspace_id,
      team_id: record.team_id,
      title: data.title,
      meeting_type: data.meetingType,
      status: data.status,
      scheduled_at: data.scheduledAt,
      started_at: data.startedAt,
      completed_at: data.completedAt,
      current_section_index: data.currentSectionIndex,
      data: JSON.stringify(data),
    },
    user?.id
  );

  return c.json({ success: true, data });
});

// 5. POST /:workspaceId/meetings/:meetingId/start - Start meeting timer & set in_progress
meetingsRouter.post('/:workspaceId/meetings/:meetingId/start', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const meetingId = c.req.param('meetingId');

  const record = await repo.getMeetingById(meetingId);
  if (!record) return c.json({ error: 'Meeting not found' }, 404);

  let data: MeetingAgendaData = JSON.parse(record.data);
  const now = Date.now();

  data.status = 'in_progress';
  data.startedAt = now;
  data.currentSectionIndex = 0;
  if (data.sections.length > 0) {
    data.sections[0].startedAt = now;
  }
  data.updatedAt = now;

  await repo.upsertMeeting(
    {
      id: meetingId,
      workspace_id: record.workspace_id,
      team_id: record.team_id,
      title: data.title,
      meeting_type: data.meetingType,
      status: 'in_progress',
      started_at: now,
      current_section_index: 0,
      data: JSON.stringify(data),
    },
    user?.id
  );

  return c.json({ success: true, message: 'Meeting started', data });
});

// 6. POST /:workspaceId/meetings/:meetingId/advance-section - Advance section
meetingsRouter.post('/:workspaceId/meetings/:meetingId/advance-section', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const meetingId = c.req.param('meetingId');
  const body = await c.req.json().catch(() => ({}));

  const record = await repo.getMeetingById(meetingId);
  if (!record) return c.json({ error: 'Meeting not found' }, 404);

  let data: MeetingAgendaData = JSON.parse(record.data);
  const now = Date.now();
  const currIdx = data.currentSectionIndex;

  if (currIdx < data.sections.length) {
    data.sections[currIdx].isCompleted = true;
    data.sections[currIdx].completedAt = now;
    if (body.notes !== undefined) {
      data.sections[currIdx].notes = sanitizeString(body.notes);
    }
  }

  const nextIdx = currIdx + 1;
  if (nextIdx < data.sections.length) {
    data.currentSectionIndex = nextIdx;
    data.sections[nextIdx].startedAt = now;
  } else {
    data.status = 'completed';
    data.completedAt = now;
  }

  data.updatedAt = now;

  await repo.upsertMeeting(
    {
      id: meetingId,
      workspace_id: record.workspace_id,
      team_id: record.team_id,
      title: data.title,
      meeting_type: data.meetingType,
      status: data.status,
      started_at: data.startedAt,
      completed_at: data.completedAt,
      current_section_index: data.currentSectionIndex,
      data: JSON.stringify(data),
    },
    user?.id
  );

  return c.json({ success: true, data });
});

// 7. POST /:workspaceId/meetings/:meetingId/action-items - Create action item & sync to PMTool Task
meetingsRouter.post('/:workspaceId/meetings/:meetingId/action-items', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const workspaceId = c.req.param('workspaceId');
  const meetingId = c.req.param('meetingId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = meetingActionItemInputSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;

  const record = await repo.getMeetingById(meetingId);
  if (!record) return c.json({ error: 'Meeting not found' }, 404);

  const taskTitle = sanitizeString(body.task || '');
  if (!taskTitle) return c.json({ error: 'Task title is required' }, 400);

  const assigneeName = sanitizeString(body.assigneeName || user?.name || 'Vlad');
  const assigneeEmail = body.assigneeEmail || user?.email || 'founder@vollko.example';
  const dueDate = body.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const now = Date.now();

  const actionItem: MeetingActionItem = {
    id: `act_${now}_${Math.random().toString(36).substring(2, 6)}`,
    task: taskTitle,
    assigneeName,
    assigneeEmail,
    dueDate,
    isCompleted: false,
    createdAt: now,
  };

  let data: MeetingAgendaData = JSON.parse(record.data);
  data.actionItems = data.actionItems || [];
  data.actionItems.push(actionItem);
  data.updatedAt = now;

  await repo.upsertMeeting(
    {
      id: meetingId,
      workspace_id: record.workspace_id,
      team_id: record.team_id,
      title: data.title,
      meeting_type: data.meetingType,
      status: data.status,
      current_section_index: data.currentSectionIndex,
      data: JSON.stringify(data),
    },
    user?.id
  );

  // Sync to PMTool Task table
  const taskId = `tsk_mtg_${actionItem.id}`;
  try {
    await repo.upsertTask({
      id: taskId,
      workspace_id: workspaceId,
      title: `[L10 To-Do] ${taskTitle}`,
      description: `Action item from meeting "${data.title}" assigned to ${assigneeName}`,
      status: 'todo',
      priority: 'medium',
      assignee_id: user?.id || 'usr_founder_vollko',
      assignee_name: assigneeName,
      due_date: dueDate,
      swimlane: 'Level 10 Action Items',
      tags: JSON.stringify(['to-do', 'l10-meeting', 'action-item']),
      position: 0,
    } as any);
  } catch (e) {}

  return c.json({ success: true, data: actionItem, actionItems: data.actionItems, taskId });
});

// 8. PATCH /:workspaceId/meetings/:meetingId/action-items/:actionId - Toggle or edit action item
meetingsRouter.patch('/:workspaceId/meetings/:meetingId/action-items/:actionId', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const meetingId = c.req.param('meetingId');
  const actionId = c.req.param('actionId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }
  const body = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};

  const record = await repo.getMeetingById(meetingId);
  if (!record) return c.json({ error: 'Meeting not found' }, 404);

  let data: MeetingAgendaData = JSON.parse(record.data);
  const item = data.actionItems?.find((a) => a.id === actionId);
  if (!item) return c.json({ error: 'Action item not found' }, 404);

  if (body.isCompleted !== undefined) {
    item.isCompleted = !!body.isCompleted;
    const newStatus = item.isCompleted ? 'done' : 'todo';
    const targetTaskId = (item as any).taskId || `tsk_mtg_${actionId}`;

    // 1. TaskSyncService synchronization
    if (c.env?.DB) {
      try {
        const taskSync = new TaskSyncService(c.env.DB);
        await taskSync.updateActionItemStatus(actionId, item.isCompleted);
      } catch (e) {}
    }

    // 2. Sync to PMTool tasks table via repo (both upsertTask and updateTaskStatus for universal compatibility)
    try {
      const existingTask = await repo.getTaskById(record.workspace_id, targetTaskId);
      if (existingTask) {
        await repo.upsertTask({ ...existingTask, status: newStatus });
      } else {
        await repo.updateTaskStatus(record.workspace_id, targetTaskId, newStatus);
      }
    } catch (e) {}

    // 3. Ensure meeting_action_items relational table matches
    if (c.env?.DB) {
      try {
        await c.env.DB.prepare(
          "UPDATE meeting_action_items SET completed = ?, updated_at = datetime('now') WHERE task_id = ? OR id = ?"
        )
          .bind(item.isCompleted ? 1 : 0, targetTaskId, actionId)
          .run();
      } catch (e) {}
    }
  }
  if (body.task) item.task = sanitizeString(body.task);
  if (body.assigneeName) item.assigneeName = sanitizeString(body.assigneeName);
  if (body.dueDate) item.dueDate = body.dueDate;

  data.updatedAt = Date.now();

  await repo.upsertMeeting(
    {
      id: meetingId,
      workspace_id: record.workspace_id,
      team_id: record.team_id,
      title: data.title,
      meeting_type: data.meetingType,
      status: data.status,
      current_section_index: data.currentSectionIndex,
      data: JSON.stringify(data),
    },
    user?.id
  );

  return c.json({ success: true, data: item });
});

// 9. POST /:workspaceId/meetings/:meetingId/ratings - Record attendee rating (1-10)
meetingsRouter.post('/:workspaceId/meetings/:meetingId/ratings', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const meetingId = c.req.param('meetingId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = meetingRatingInputSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;

  const record = await repo.getMeetingById(meetingId);
  if (!record) return c.json({ error: 'Meeting not found' }, 404);

  const score = body.score;
  const attendeeName = sanitizeString(body.attendeeName || user?.name || 'Vlad');
  const attendeeEmail = body.attendeeEmail || (body.rawUserName ? `${body.rawUserName.toLowerCase()}@vollko.example` : undefined) || user?.email || 'founder@vollko.example';
  const feedback = sanitizeString(body.feedback || '');

  let data: MeetingAgendaData = JSON.parse(record.data);
  data.ratings = data.ratings || [];

  const existingIdx = data.ratings.findIndex((r) => r.attendeeEmail === attendeeEmail);
  const ratingEntry: MeetingRating = { attendeeEmail, attendeeName, score, feedback };

  if (existingIdx >= 0) {
    data.ratings[existingIdx] = ratingEntry;
  } else {
    data.ratings.push(ratingEntry);
  }

  const avg = Number((data.ratings.reduce((acc, r) => acc + r.score, 0) / data.ratings.length).toFixed(1));
  data.averageRating = avg;
  data.updatedAt = Date.now();

  await repo.upsertMeeting(
    {
      id: meetingId,
      workspace_id: record.workspace_id,
      team_id: record.team_id,
      title: data.title,
      meeting_type: data.meetingType,
      status: data.status,
      current_section_index: data.currentSectionIndex,
      data: JSON.stringify(data),
    },
    user?.id
  );

  return c.json({ success: true, data: { ...ratingEntry, rating: score, averageRating: avg }, averageRating: avg });
});

// 9.5 PUT /:workspaceId/meetings/:meetingId/ids-issues - Real-time sync of IDS issues
meetingsRouter.put('/:workspaceId/meetings/:meetingId/ids-issues', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const meetingId = c.req.param('meetingId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = meetingIdsIssuesSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;

  const record = await repo.getMeetingById(meetingId);
  if (!record) return c.json({ error: 'Meeting not found' }, 404);

  let data: MeetingAgendaData = JSON.parse(record.data);
  if (Array.isArray(body.idsIssues)) {
    data.idsIssues = body.idsIssues.map((item: any) => ({
      id: item.id || `ids_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      text: sanitizeString(item.text || ''),
      isSolved: Boolean(item.isSolved),
      owner: item.owner ? sanitizeString(item.owner) : undefined,
      createdAt: item.createdAt || Date.now(),
    }));
  }
  data.updatedAt = Date.now();

  await repo.upsertMeeting(
    {
      id: meetingId,
      workspace_id: record.workspace_id,
      team_id: record.team_id,
      title: data.title,
      meeting_type: data.meetingType,
      status: data.status,
      current_section_index: data.currentSectionIndex,
      data: JSON.stringify(data),
    },
    user?.id
  );

  return c.json({ success: true, idsIssues: data.idsIssues });
});

// 10. POST /:workspaceId/meetings/:meetingId/conclude - Conclude meeting
meetingsRouter.post('/:workspaceId/meetings/:meetingId/conclude', async (c) => {
  const repo = c.get('repo');
  const user = c.get('user');
  const meetingId = c.req.param('meetingId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    rawBody = {};
  }
  const body = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};

  const record = await repo.getMeetingById(meetingId);
  if (!record) return c.json({ error: 'Meeting not found' }, 404);

  let data: MeetingAgendaData = JSON.parse(record.data);
  const now = Date.now();

  data.status = 'completed';
  data.completedAt = now;
  if (body.cascadingMessages) data.cascadingMessages = sanitizeString(body.cascadingMessages);
  if (body.notes) data.generalNotes = sanitizeString(body.notes);
  if (Array.isArray(body.idsIssues)) {
    data.idsIssues = body.idsIssues.map((item: any) => ({
      id: item.id || `ids_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      text: sanitizeString(item.text || ''),
      isSolved: Boolean(item.isSolved),
      owner: item.owner ? sanitizeString(item.owner) : undefined,
      createdAt: item.createdAt || Date.now(),
    }));
  }
  data.sections = data.sections.map((s) => ({ ...s, isCompleted: true, completedAt: s.completedAt || now }));
  data.updatedAt = now;

  await repo.upsertMeeting(
    {
      id: meetingId,
      workspace_id: record.workspace_id,
      team_id: record.team_id,
      title: data.title,
      meeting_type: data.meetingType,
      status: 'completed',
      completed_at: now,
      current_section_index: data.sections.length - 1,
      data: JSON.stringify(data),
    },
    user?.id
  );

  return c.json({ success: true, message: 'Meeting concluded', data });
});

// 11. GET /:workspaceId/meetings/:meetingId/recap - Generate recap (Markdown & HTML)
meetingsRouter.get('/:workspaceId/meetings/:meetingId/recap', async (c) => {
  const repo = c.get('repo');
  const meetingId = c.req.param('meetingId');

  const record = await repo.getMeetingById(meetingId);
  if (!record) return c.json({ error: 'Meeting not found' }, 404);

  const agenda: MeetingAgendaData = JSON.parse(record.data);
  const started = agenda.startedAt || agenda.createdAt;
  const ended = agenda.completedAt || Date.now();
  const durationMinutes = Math.max(1, Math.round((ended - started) / 60000));

  const totalRatings = (agenda.ratings || []).reduce((acc, r) => acc + r.score, 0);
  const avgRating =
    agenda.ratings && agenda.ratings.length > 0
      ? Number((totalRatings / agenda.ratings.length).toFixed(1))
      : undefined;

  // Markdown recap
  let md = `# Meeting Recap: ${agenda.title}\n\n`;
  md += `- **Cadence / Type**: ${agenda.meetingType.toUpperCase()}\n`;
  md += `- **Date**: ${new Date(started).toLocaleDateString()} ${new Date(started).toLocaleTimeString()}\n`;
  md += `- **Duration**: ${durationMinutes} minutes\n`;
  if (avgRating !== undefined) {
    md += `- **Average Rating**: ${avgRating} / 10\n`;
  }
  md += `\n## Agenda Sections Covered\n`;
  for (const s of agenda.sections) {
    md += `### ${s.orderIndex + 1}. ${s.title} (${s.allocatedMinutes} min)\n`;
    if (s.notes) md += `${s.notes}\n\n`;
    else md += `_Completed_\n\n`;
  }

  if (agenda.actionItems && agenda.actionItems.length > 0) {
    md += `## Action Items (To-Dos)\n`;
    for (const item of agenda.actionItems) {
      const who = item.assigneeName || item.assigneeEmail || 'Unassigned';
      const due = item.dueDate ? ` (Due: ${item.dueDate})` : '';
      const check = item.isCompleted ? '[x]' : '[ ]';
      md += `- ${check} **${item.task}** — _${who}_${due}\n`;
    }
    md += `\n`;
  }

  if (agenda.idsIssues && agenda.idsIssues.length > 0) {
    md += `## Issues Solved & Discussed (IDS)\n`;
    for (const issue of agenda.idsIssues) {
      const check = issue.isSolved ? '[x]' : '[ ]';
      md += `- ${check} **${issue.text}**${issue.isSolved ? ' (Solved)' : ' (Open)'}\n`;
    }
    md += `\n`;
  }

  if (agenda.ratings && agenda.ratings.length > 0) {
    md += `## Attendee Ratings\n`;
    for (const r of agenda.ratings) {
      const fb = r.feedback ? ` - "${r.feedback}"` : '';
      md += `- **${r.attendeeName || r.attendeeEmail}**: ${r.score}/10${fb}\n`;
    }
  }

  // HTML Email recap
  const actionRows = (agenda.actionItems || []).map((i) => `
    <tr>
      <td style="padding:10px 12px; border-bottom:1px solid rgba(255,255,255,0.06); color:#f8fafc; font-weight:500;">${i.task}</td>
      <td style="padding:10px 12px; border-bottom:1px solid rgba(255,255,255,0.06); color:#94a3b8;">${i.assigneeName || 'Unassigned'}</td>
      <td style="padding:10px 12px; border-bottom:1px solid rgba(255,255,255,0.06); color:#cbd5e1;">${i.dueDate || '—'}</td>
    </tr>
  `).join('');

  const idsRows = (agenda.idsIssues || []).map((iss) => `
    <tr>
      <td style="padding:8px 12px; border-bottom:1px solid rgba(255,255,255,0.06); color:${iss.isSolved ? '#10b981' : '#f59e0b'}; font-weight:600;">${iss.isSolved ? '✓ Solved' : '○ Open'}</td>
      <td style="padding:8px 12px; border-bottom:1px solid rgba(255,255,255,0.06); color:#cbd5e1;">${iss.text}</td>
    </tr>
  `).join('');

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background:#08090a; color:#e2e8f0; padding:24px; border-radius:8px; border:1px solid #282e35;">
      <h2 style="color:#ffffff; margin:0 0 8px;">Meeting Recap: ${agenda.title}</h2>
      <div style="color:#94a3b8; font-size:13px; margin-bottom:16px;">
        Duration: <strong>${durationMinutes} mins</strong> | Average Rating: <strong style="color:#10b981;">${avgRating ? avgRating + '/10' : 'N/A'}</strong>
      </div>
      <h3 style="color:#f1f5f9; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:6px; margin-top:20px;">Action Items (To-Dos)</h3>
      <table style="width:100%; border-collapse:collapse; font-size:13px; text-align:left;">
        <thead>
          <tr style="color:#64748b; font-size:11px; text-transform:uppercase;">
            <th style="padding:6px 12px;">Task</th>
            <th style="padding:6px 12px;">Owner</th>
            <th style="padding:6px 12px;">Due Date</th>
          </tr>
        </thead>
        <tbody>
          ${actionRows || '<tr><td colspan="3" style="padding:12px; color:#64748b;">No action items created</td></tr>'}
        </tbody>
      </table>
      ${idsRows ? `
      <h3 style="color:#f1f5f9; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:6px; margin-top:20px;">Issues (IDS)</h3>
      <table style="width:100%; border-collapse:collapse; font-size:13px; text-align:left;">
        <thead>
          <tr style="color:#64748b; font-size:11px; text-transform:uppercase;">
            <th style="padding:6px 12px; width:90px;">Status</th>
            <th style="padding:6px 12px;">Issue</th>
          </tr>
        </thead>
        <tbody>
          ${idsRows}
        </tbody>
      </table>
      ` : ''}
    </div>
  `;

  return c.json({
    success: true,
    data: {
      meetingId,
      title: agenda.title,
      durationMinutes,
      averageRating: avgRating,
      markdown: md,
      html,
      actionItems: agenda.actionItems,
      ratings: agenda.ratings,
    },
  });
});

// 12. GET /:workspaceId/meetings/:meetingId/ics - Download RFC 5545 iCalendar file
meetingsRouter.get('/:workspaceId/meetings/:meetingId/ics', async (c) => {
  const repo = c.get('repo');
  const meetingId = c.req.param('meetingId');

  const record = await repo.getMeetingById(meetingId);
  if (!record) return c.text('Meeting not found', 404);

  const agenda: MeetingAgendaData = JSON.parse(record.data);
  const start = agenda.scheduledAt ? new Date(agenda.scheduledAt) : new Date();
  const end = new Date(start.getTime() + 90 * 60 * 1000);

  function formatICSDate(d: Date): string {
    return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PMTool//Level 10 Meeting Engine//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${agenda.id}@execution-os.example.com`,
    `DTSTAMP:${formatICSDate(new Date())}`,
    `DTSTART:${formatICSDate(start)}`,
    `DTEND:${formatICSDate(end)}`,
    'RRULE:FREQ=WEEKLY;BYDAY=TU',
    `SUMMARY:${agenda.title}`,
    `DESCRIPTION:${(agenda.generalNotes || 'EOS Level 10 Leadership Meeting: Segue, Scorecard, Rocks, Headlines, To-Dos, IDS (60m), Conclude.').replace(/\n/g, '\\n')}`,
    'LOCATION:Company Conference Room / Google Meet',
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  return new Response(icsContent, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${agenda.id}.ics"`,
    },
  });
});

// 13. DELETE /:workspaceId/meetings/:meetingId - Delete meeting
meetingsRouter.delete('/:workspaceId/meetings/:meetingId', async (c) => {
  const repo = c.get('repo');
  const meetingId = c.req.param('meetingId');

  await repo.deleteMeeting(meetingId);
  return c.json({ success: true, message: 'Meeting deleted' });
});
