import type { D1Database } from '@cloudflare/workers-types';
import type { MeetingActionItem } from '../types';

export interface TaskSyncOptions {
  workspaceId?: string;
  meetingTitle?: string;
  userId?: string;
}

export class TaskSyncService {
  private db?: D1Database;

  constructor(db?: D1Database) {
    this.db = db;
  }

  /**
   * Syncs a newly created meeting action item to PMTool workspace tasks table
   * @returns Generated task ID in PMTool (`tsk_mtg_${actionItem.id}`)
   */
  async syncActionItemToTask(
    actionItem: MeetingActionItem,
    workspaceId = 'ws_main',
    options?: TaskSyncOptions
  ): Promise<string> {
    const taskId = actionItem.taskId || `tsk_mtg_${actionItem.id}`;
    if (!this.db) return taskId;

    const taskTitle = `[L10 To-Do] ${actionItem.task}`;
    const assigneeName = actionItem.assigneeName || actionItem.assigneeEmail || 'Unassigned';
    const description = `Action item from meeting "${options?.meetingTitle || 'EOS Meeting'}" assigned to ${assigneeName}`;
    const dueDate = actionItem.dueDate || null;
    const now = new Date().toISOString();

    // 1. Insert or update task in PMTool tasks table
    try {
      await this.db
        .prepare(
          `INSERT INTO tasks (
            id, workspace_id, title, description, status, priority,
            assignee_id, assignee_name, due_date, swimlane, tags, position, created_at
          ) VALUES (?, ?, ?, ?, 'todo', 'medium', ?, ?, ?, 'Level 10 Action Items', ?, 0, ?)
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            description = excluded.description,
            assignee_name = excluded.assignee_name,
            due_date = excluded.due_date`
        )
        .bind(
          taskId,
          workspaceId,
          taskTitle,
          description,
          options?.userId || null,
          assigneeName,
          dueDate,
          JSON.stringify(['to-do', 'l10-meeting', 'action-item']),
          now
        )
        .run();
    } catch {
      // ignore
    }

    // 2. Persist in meeting_action_items relational table
    try {
      await this.db
        .prepare(
          `INSERT INTO meeting_action_items (
            id, meeting_id, task_id, title, due_date, completed, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            task_id = excluded.task_id,
            due_date = excluded.due_date,
            completed = excluded.completed,
            updated_at = excluded.updated_at`
        )
        .bind(
          actionItem.id,
          actionItem.agendaId,
          taskId,
          actionItem.task,
          dueDate,
          actionItem.isCompleted ? 1 : 0
        )
        .run();
    } catch {
      // ignore if schema table not present in fake
    }

    return taskId;
  }

  /**
   * Reverse Task Sync: When a task status changes on the PMTool board (e.g. 'done'),
   * updates the linked action item in `meeting_action_items` and in `workspace_meetings` JSON data.
   */
  async syncTaskStatusToActionItem(taskId: string, status: string): Promise<void> {
    if (!this.db) return;
    const isCompleted = status === 'done' ? 1 : 0;
    const actionId = taskId.startsWith('tsk_mtg_') ? taskId.replace('tsk_mtg_', '') : taskId;

    // 1. Update in meeting_action_items table
    try {
      await this.db
        .prepare(
          `UPDATE meeting_action_items
           SET completed = ?, updated_at = datetime('now')
           WHERE task_id = ? OR id = ?`
        )
        .bind(isCompleted, taskId, actionId)
        .run();
    } catch {
      // ignore
    }

    // 2. If task belongs to an EOS meeting (prefixed with tsk_mtg_), update JSON blob in workspace_meetings
    try {
      const { results } = await this.db
        .prepare('SELECT id, data FROM workspace_meetings WHERE data LIKE ?')
        .bind(`%${actionId}%`)
        .all<any>();

      for (const row of results || []) {
        try {
          const data = JSON.parse(row.data);
          if (Array.isArray(data.actionItems)) {
            let changed = false;
            for (const item of data.actionItems) {
              if (item.id === actionId) {
                item.isCompleted = status === 'done';
                changed = true;
              }
            }
            if (changed) {
              data.updatedAt = Date.now();
              await this.db
                .prepare("UPDATE workspace_meetings SET data = ?, updated_at = datetime('now') WHERE id = ?")
                .bind(JSON.stringify(data), row.id)
                .run();
            }
          }
        } catch {
          // ignore parsing error
        }
      }
    } catch {
      // ignore
    }
  }

  /**
   * Action Item to Task Status Sync: When an action item completion status is toggled in the meeting UI,
   * syncs the status to the corresponding task in `tasks` table and in `meeting_action_items`.
   */
  async updateActionItemStatus(actionItemId: string, isCompleted: boolean): Promise<void> {
    if (!this.db) return;
    const completedInt = isCompleted ? 1 : 0;
    const newStatus = isCompleted ? 'done' : 'todo';
    const taskId = actionItemId.startsWith('tsk_mtg_') ? actionItemId : `tsk_mtg_${actionItemId}`;

    // 1. Update meeting_action_items
    try {
      await this.db
        .prepare(
          `UPDATE meeting_action_items
           SET completed = ?, updated_at = datetime('now')
           WHERE id = ? OR task_id = ?`
        )
        .bind(completedInt, actionItemId, taskId)
        .run();
    } catch {
      // ignore
    }

    // 2. Update tasks table
    try {
      await this.db
        .prepare(
          `UPDATE tasks
           SET status = ?
           WHERE id = ?`
        )
        .bind(newStatus, taskId)
        .run();
    } catch {
      // ignore
    }
  }
}
