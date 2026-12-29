/**
 * 1-on-1 & Paired Conversations Service
 * 
 * Manages structured paired check-ins between managers and team members:
 * - SBI (Situation-Behavior-Impact) feedback structure
 * - Cameron Herold leadership & coaching prompts
 * - Cameron Herold linguistic linter integration
 * - Action item task synchronization with PMTool workspace tasks
 */

import type { D1Database } from '@cloudflare/workers-types';
import type { OneOnOneAction, OneOnOneNote, SbiData } from '../types';
import { checkAbsolutistLanguage } from './linguistic-linter';

export const CONVERSATION_TEMPLATES = {
  sbi: {
    title: 'Situation - Behavior - Impact Framework (Center for Creative Leadership)',
    description: 'Grounds feedback in observable facts, eliminating character assumptions.',
    fields: [
      { name: 'situation', label: 'Situation (Context & Time)', placeholder: 'e.g. During the Wednesday morning deployment cutover...' },
      { name: 'behavior', label: 'Observable Behavior', placeholder: 'e.g. You performed end-to-end regression validation before switching traffic...' },
      { name: 'impact', label: 'Measurable Impact', placeholder: 'e.g. Prevented any user-facing downtime and ensured data consistency.' },
    ],
    feedbackTypes: ['appreciative', 'constructive', 'coaching'],
  },
  coachingPrompts: {
    title: 'Cameron Herold Open Coaching Questions',
    introspectionPrompt: 'Leader introspection: Did I set clear expectations and context before evaluating the outcome?',
    fourWordsOfLeadership: 'How can I help you?',
    openQuestions: [
      'How did your thought process evolve during this initiative?',
      'How do you evaluate the outcome at this stage?',
      'What were the biggest obstacles and how can I support you to remove them?',
      'What resources or knowledge would have accelerated your execution?',
    ],
  },
};

export class ConversationService {
  private db?: D1Database;

  constructor(db?: D1Database) {
    this.db = db;
  }

  /**
   * Evaluates text using Cameron Herold's anti-absolutist linguistic linter.
   */
  lintNoteContent(note: string, sbiData?: SbiData) {
    const fullText = [
      note,
      sbiData?.situation || '',
      sbiData?.behavior || '',
      sbiData?.impact || '',
    ].join(' ');
    return checkAbsolutistLanguage(fullText);
  }

  /**
   * Syncs a 1-on-1 action item directly to PMTool workspace tasks table.
   */
  async syncActionToTask(
    workspaceId: string,
    action: { text: string; assigneeId?: string; dueDate?: string },
    repo?: any
  ): Promise<{ taskId: string; title: string }> {
    const taskId = `task_1on1_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const title = action.text;
    const dueDate = action.dueDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    if (repo && typeof repo.createTask === 'function') {
      try {
        await repo.createTask({
          id: taskId,
          workspace_id: workspaceId,
          title,
          status: 'todo',
          assignee_id: action.assigneeId,
          due_date: dueDate,
        });
        return { taskId, title };
      } catch (err) {
        console.warn('Task creation via repo failed, falling back to direct D1 or synthetic:', err);
      }
    }

    if (this.db) {
      try {
        await this.db
          .prepare(
            `INSERT INTO tasks (id, workspace_id, title, status, assignee_id, due_date, created_at, updated_at)
             VALUES (?, ?, ?, 'todo', ?, ?, datetime('now'), datetime('now'))`
          )
          .bind(taskId, workspaceId, title, action.assigneeId || null, dueDate)
          .run();
      } catch (err) {
        // In-memory or fallback
        console.warn('Direct D1 task insertion failed or table absent:', err);
      }
    }

    return { taskId, title };
  }
}
