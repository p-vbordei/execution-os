import type {
  AgendaSection,
  Attendee,
  MeetingActionItem,
  MeetingAgenda,
  MeetingRating,
  MeetingSummary,
  MeetingType,
} from '../types';

export function escapeHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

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

export const STANDUP_SECTIONS: Omit<AgendaSection, 'id' | 'isCompleted'>[] = [
  { title: "Yesterday's Achievements", allocatedMinutes: 5, orderIndex: 0 },
  { title: "Today's Priorities", allocatedMinutes: 5, orderIndex: 1 },
  { title: 'Blockers & Impediments', allocatedMinutes: 5, orderIndex: 2 },
];

export const QUARTERLY_PULSING_SECTIONS: Omit<AgendaSection, 'id' | 'isCompleted'>[] = [
  { title: 'Good News & Review Prior Quarter', allocatedMinutes: 60, orderIndex: 0 },
  { title: 'V/TO Review & Alignment', allocatedMinutes: 60, orderIndex: 1 },
  { title: 'Establish Next Quarter Rocks', allocatedMinutes: 120, orderIndex: 2 },
  { title: 'Issue Solving (IDS)', allocatedMinutes: 140, orderIndex: 3 },
  { title: 'Next Steps, Cascading Messages & Rating', allocatedMinutes: 30, orderIndex: 4 },
];

export class AgendaEngine {
  /**
   * Initializes a structured MeetingAgenda with default pre-set templates or custom sections
   */
  static createAgenda(params: {
    userId: string;
    title: string;
    meetingType: MeetingType;
    eventId?: string;
    customSections?: Array<{ title: string; allocatedMinutes: number }>;
  }): MeetingAgenda {
    const id = `agenda_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    let baseSections: Omit<AgendaSection, 'id' | 'isCompleted'>[] = [];

    switch (params.meetingType) {
      case 'l10':
        baseSections = EOS_L10_SECTIONS;
        break;
      case 'one_on_one':
        baseSections = ONE_ON_ONE_SECTIONS;
        break;
      case 'standup':
        baseSections = STANDUP_SECTIONS;
        break;
      case 'quarterly_pulsing':
        baseSections = QUARTERLY_PULSING_SECTIONS;
        break;
      default:
        if (params.customSections && params.customSections.length > 0) {
          baseSections = params.customSections.map((s, idx) => ({
            title: s.title,
            allocatedMinutes: s.allocatedMinutes,
            orderIndex: idx,
          }));
        } else {
          baseSections = EOS_L10_SECTIONS;
        }
    }

    const sections: AgendaSection[] = baseSections.map((s, idx) => ({
      id: `sec_${idx}_${Math.random().toString(36).substring(2, 6)}`,
      title: s.title,
      allocatedMinutes: s.allocatedMinutes,
      orderIndex: s.orderIndex,
      isCompleted: false,
    }));

    const now = Date.now();
    return {
      id,
      userId: params.userId,
      eventId: params.eventId,
      title: params.title,
      meetingType: params.meetingType,
      status: 'planned',
      currentSectionIndex: 0,
      sections,
      actionItems: [],
      ratings: [],
      createdAt: now,
      updatedAt: now,
    };
  }

  /**
   * Starts a meeting agenda, recording start timestamp
   */
  static startMeeting(agenda: MeetingAgenda): MeetingAgenda {
    const now = Date.now();
    const sections = [...agenda.sections];
    if (sections.length > 0) {
      sections[0] = { ...sections[0], startedAt: now };
    }
    return {
      ...agenda,
      status: 'in_progress',
      startedAt: now,
      currentSectionIndex: 0,
      sections,
      updatedAt: now,
    };
  }

  /**
   * Advances the meeting to the next agenda section
   */
  static advanceSection(agenda: MeetingAgenda, notesForCurrentSection?: string): MeetingAgenda {
    const now = Date.now();
    const currIdx = agenda.currentSectionIndex;
    const sections = [...agenda.sections];

    if (currIdx < sections.length) {
      sections[currIdx] = {
        ...sections[currIdx],
        isCompleted: true,
        completedAt: now,
        notes: notesForCurrentSection ?? sections[currIdx].notes,
      };
    }

    const nextIdx = currIdx + 1;
    let nextStatus = agenda.status;
    let completedAt = agenda.completedAt;

    if (nextIdx < sections.length) {
      sections[nextIdx] = {
        ...sections[nextIdx],
        startedAt: now,
      };
    } else {
      nextStatus = 'completed';
      completedAt = now;
    }

    return {
      ...agenda,
      status: nextStatus,
      currentSectionIndex: Math.min(nextIdx, sections.length - 1),
      sections,
      completedAt,
      updatedAt: now,
    };
  }

  /**
   * Adds an action item (To-Do) to the agenda
   */
  static addActionItem(
    agenda: MeetingAgenda,
    item: { task: string; assigneeEmail?: string; assigneeName?: string; dueDate?: string }
  ): { updatedAgenda: MeetingAgenda; actionItem: MeetingActionItem } {
    const actionItem: MeetingActionItem = {
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      agendaId: agenda.id,
      task: item.task,
      assigneeEmail: item.assigneeEmail,
      assigneeName: item.assigneeName,
      dueDate: item.dueDate,
      isCompleted: false,
      createdAt: Date.now(),
    };

    const updatedAgenda: MeetingAgenda = {
      ...agenda,
      actionItems: [...agenda.actionItems, actionItem],
      updatedAt: Date.now(),
    };

    return { updatedAgenda, actionItem };
  }

  /**
   * Records a rating (1-10) from an attendee
   */
  static recordRating(
    agenda: MeetingAgenda,
    rating: { attendeeEmail: string; attendeeName?: string; score: number; feedback?: string }
  ): MeetingAgenda {
    const clampedScore = Math.max(1, Math.min(10, rating.score));
    const filtered = agenda.ratings.filter((r) => r.attendeeEmail !== rating.attendeeEmail);
    filtered.push({
      attendeeEmail: rating.attendeeEmail,
      attendeeName: rating.attendeeName,
      score: clampedScore,
      feedback: rating.feedback,
    });

    return {
      ...agenda,
      ratings: filtered,
      updatedAt: Date.now(),
    };
  }

  /**
   * Completes the meeting agenda
   */
  static completeMeeting(agenda: MeetingAgenda): MeetingAgenda {
    const now = Date.now();
    const sections = agenda.sections.map((s) => ({
      ...s,
      isCompleted: true,
      completedAt: s.completedAt || now,
    }));

    return {
      ...agenda,
      status: 'completed',
      completedAt: now,
      sections,
      updatedAt: now,
    };
  }

  /**
   * Generates a comprehensive summary with Markdown and responsive HTML email recap
   */
  static generateSummary(
    agenda: MeetingAgenda,
    attendees: Attendee[] = []
  ): MeetingSummary {
    const started = agenda.startedAt || agenda.createdAt;
    const ended = agenda.completedAt || Date.now();
    const durationMinutes = Math.max(1, Math.round((ended - started) / 60000));

    const totalRatings = agenda.ratings.reduce((acc, r) => acc + r.score, 0);
    const avgRating =
      agenda.ratings.length > 0 ? Number((totalRatings / agenda.ratings.length).toFixed(1)) : undefined;

    // Build Markdown
    let md = `# Meeting Summary: ${agenda.title}\n\n`;
    md += `- **Type**: ${agenda.meetingType.toUpperCase()}\n`;
    md += `- **Duration**: ${durationMinutes} minutes\n`;
    if (avgRating !== undefined) {
      md += `- **Average Rating**: ${avgRating} / 10\n`;
    }
    md += `\n## Agenda Sections Covered\n`;
    for (const sec of agenda.sections) {
      md += `### ${sec.orderIndex + 1}. ${sec.title} (${sec.allocatedMinutes} min)\n`;
      if (sec.notes) {
        md += `${sec.notes}\n\n`;
      } else {
        md += `_Completed_\n\n`;
      }
    }

    if (agenda.actionItems.length > 0) {
      md += `## Action Items (To-Dos)\n`;
      for (const item of agenda.actionItems) {
        const who = item.assigneeName || item.assigneeEmail || 'Unassigned';
        const due = item.dueDate ? ` (Due: ${item.dueDate})` : '';
        const check = item.isCompleted ? '[x]' : '[ ]';
        md += `- ${check} **${item.task}** — _${who}_${due}\n`;
      }
      md += `\n`;
    }

    if (agenda.generalNotes) {
      md += `## Additional Notes\n${agenda.generalNotes}\n\n`;
    }

    // Build responsive HTML Email with sanitized inputs
    const ratingBadge = avgRating
      ? `<span style="background-color: #10B981; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold;">${avgRating} / 10</span>`
      : 'N/A';

    const actionItemRows =
      agenda.actionItems.length > 0
        ? agenda.actionItems
            .map(
              (i) => `<tr>
              <td style="padding: 10px; border-bottom: 1px solid #E5E7EB;"><strong>${escapeHtml(i.task)}</strong></td>
              <td style="padding: 10px; border-bottom: 1px solid #E5E7EB; color: #4B5563;">${escapeHtml(i.assigneeName || i.assigneeEmail || 'Unassigned')}</td>
              <td style="padding: 10px; border-bottom: 1px solid #E5E7EB; color: #4B5563;">${escapeHtml(i.dueDate || '-')}</td>
              <td style="padding: 10px; border-bottom: 1px solid #E5E7EB; color: #4B5563;">${i.isCompleted ? 'Done' : 'To-Do'}</td>
            </tr>`
            )
            .join('')
        : '<tr><td colspan="4" style="padding: 12px; text-align: center; color: #9CA3AF;">No action items created</td></tr>';

    const sectionCards = agenda.sections
      .map(
        (s) => `<div style="margin-bottom: 12px; padding: 12px; border-left: 4px solid #f59e0b; background: #15181b; border-radius: 0 4px 4px 0; color: #f3f4f6;">
        <div style="font-weight: 600; color: #f59e0b;">${s.orderIndex + 1}. ${escapeHtml(s.title)} <span style="font-size: 12px; color: #9ca3af; font-weight: normal;">(${s.allocatedMinutes}m)</span></div>
        ${s.notes ? `<div style="margin-top: 6px; font-size: 14px; color: #d1d5db;">${escapeHtml(s.notes)}</div>` : ''}
      </div>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(agenda.title)} Recap</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #08090a; margin: 0; padding: 24px; color: #f3f4f6;">
  <div style="max-width: 600px; margin: 0 auto; background: #101214; border: 1px solid #27272a; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.5);">
    <div style="background: linear-gradient(135deg, #15181b 0%, #1f2429 100%); padding: 24px; border-bottom: 2px solid #f59e0b;">
      <h1 style="margin: 0 0 8px 0; font-size: 22px; color: #f59e0b;">${escapeHtml(agenda.title)}</h1>
      <p style="margin: 0; opacity: 0.9; font-size: 14px; color: #9ca3af;">EOS Meeting Summary & Action Items</p>
    </div>
    <div style="padding: 24px;">
      <div style="display: flex; justify-content: space-between; margin-bottom: 20px; font-size: 14px; color: #9ca3af;">
        <div><strong>Type:</strong> ${escapeHtml(agenda.meetingType.toUpperCase())}</div>
        <div><strong>Duration:</strong> ${durationMinutes} min</div>
        <div><strong>Rating:</strong> ${ratingBadge}</div>
      </div>

      <h2 style="font-size: 16px; color: #f59e0b; border-bottom: 1px solid #27272a; padding-bottom: 6px; margin-top: 20px;">Meeting Flow</h2>
      ${sectionCards}

      <h2 style="font-size: 16px; color: #f59e0b; border-bottom: 1px solid #27272a; padding-bottom: 6px; margin-top: 24px;">Action Items (To-Dos)</h2>
      <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-top: 8px;">
        <thead>
          <tr style="background: #15181b; text-align: left;">
            <th style="padding: 10px; border-bottom: 1px solid #27272a; color: #f59e0b;">Task</th>
            <th style="padding: 10px; border-bottom: 1px solid #27272a; color: #f59e0b;">Assignee</th>
            <th style="padding: 10px; border-bottom: 1px solid #27272a; color: #f59e0b;">Due</th>
            <th style="padding: 10px; border-bottom: 1px solid #27272a; color: #f59e0b;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${actionItemRows}
        </tbody>
      </table>

      ${
        agenda.generalNotes
          ? `<h2 style="font-size: 16px; color: #f59e0b; border-bottom: 1px solid #27272a; padding-bottom: 6px; margin-top: 24px;">General Notes</h2>
             <p style="font-size: 14px; color: #d1d5db; white-space: pre-wrap;">${escapeHtml(agenda.generalNotes)}</p>`
          : ''
      }
    </div>
    <div style="background: #15181b; padding: 16px; text-align: center; font-size: 12px; color: #6b7280; border-top: 1px solid #27272a;">
      Sent automatically by PMTool Calendar Integration Engine
    </div>
  </div>
</body>
</html>`;

    return {
      agendaId: agenda.id,
      title: agenda.title,
      meetingType: agenda.meetingType,
      durationMinutes,
      averageRating: avgRating,
      markdownContent: md,
      htmlContent: html,
      actionItems: agenda.actionItems,
      attendees,
    };
  }
}
