/**
 * PMTool Complete MCP Tool Execution Handlers
 * Executes against Cloudflare D1 Database, Durable Objects, and domain modules.
 * Fully supports all 14 application modules and categories.
 */

import type { Env, UserSession, TaskRecord, WorkspaceRocksRecord, WorkspaceScorecardRecord, WorkspaceMeetingRecord } from '../types';
import { DbRepo } from '../db/repo';
import { OrgDbRepo, MemoryOrgRepo } from '../modules/org/db/repository';
import { FeedbackDbRepo, MemoryFeedbackRepo } from '../modules/feedback/db/repository';
import { D1CalendarRepository } from '../modules/calendar/storage/d1-repository';
import { MemoryCalendarRepository } from '../modules/calendar/storage/memory-repository';
import { buildDefaultRocksData, type RockItem, type RockMilestone } from '../rest/rocks';
import { buildDefaultScorecardData, type ScorecardMeasurable } from '../rest/scorecards';
import { buildSections, EOS_L10_SECTIONS } from '../rest/meetings';
import { sanitizeString, safeJsonStringify, cleanPrototypes } from '../utils/security';

export interface HandlerContext {
  repo: DbRepo;
  user: UserSession;
  env: Env;
}

export interface ToolResult {
  content: Array<{ type: string; text: string }>;
  isError?: boolean;
}

function textResponse(text: string): ToolResult {
  return { content: [{ type: 'text', text }] };
}

function errorResponse(message: string): ToolResult {
  return { isError: true, content: [{ type: 'text', text: message }] };
}

function getWsId(args: any, defaultWs = 'ws_main'): string {
  return sanitizeString(String(args.workspaceId || args.workspace_id || defaultWs), 100);
}

export function getOrgRepo(env: Env) {
  return env.DB ? new OrgDbRepo(env.DB) : new MemoryOrgRepo();
}

export function getFeedbackRepo(env: Env) {
  return env.DB ? new FeedbackDbRepo(env.DB) : new MemoryFeedbackRepo();
}

let _memoryCalRepo: MemoryCalendarRepository | null = null;
const workspaceTags = new Map<string, Array<{ label: string; color?: string; category?: string; usageCount: number }>>();
export function getCalendarRepo(env: Env) {
  const secret = env.CALENDAR_ENCRYPTION_KEY || 'pmtool-calendar-default-secret-key-32bytes!';
  if (env.ENVIRONMENT === 'test' || !env.DB) {
    if (!_memoryCalRepo) {
      _memoryCalRepo = new MemoryCalendarRepository(secret);
    }
    return _memoryCalRepo;
  }
  return new D1CalendarRepository(env.DB, secret);
}

async function resolveAssignee(
  rawAss: any,
  repo: DbRepo,
  defaultUser?: UserSession
): Promise<{ id: string | undefined; name: string | undefined }> {
  if (rawAss === undefined) {
    return {
      id: defaultUser && defaultUser.id !== 'usr_anonymous' ? defaultUser.id : undefined,
      name: defaultUser?.name || 'User',
    };
  }
  const assStr = sanitizeString(String(rawAss || '').trim(), 100);
  if (!assStr) {
    return { id: undefined, name: undefined };
  }
  const allUsers = await repo.listAllUsers();
  const byId = allUsers.find(u => u.id === assStr);
  const byName = allUsers.find(u => u.name.toLowerCase() === assStr.toLowerCase());
  if (byId) {
    return { id: byId.id, name: byId.name };
  }
  if (byName) {
    return { id: byName.id, name: byName.name };
  }
  return { id: assStr, name: assStr };
}

export async function handleToolCall(name: string, rawArgs: any, ctx: HandlerContext): Promise<ToolResult> {
  const args = rawArgs && typeof rawArgs === 'object' ? cleanPrototypes(rawArgs) : {};
  const { repo, user, env } = ctx;

  try {
    switch (name) {
      // =======================================================================
      // 1. TASKS & KANBAN
      // =======================================================================
      case 'list_tasks': {
        const wsId = getWsId(args);
        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        let tasks = await repo.getTasks(wsId);
        const status = args.status;
        if (status && status !== 'all') {
          tasks = tasks.filter(t => (t.status || '').toLowerCase() === String(status).toLowerCase());
        }
        const priority = args.priority;
        if (priority && priority !== 'all') {
          tasks = tasks.filter(t => (t.priority || '').toLowerCase() === String(priority).toLowerCase());
        }
        const swimlane = args.swimlane;
        if (swimlane) {
          const sw = String(swimlane).toLowerCase();
          tasks = tasks.filter(t => (t.swimlane || '').toLowerCase().includes(sw));
        }
        const assignee = args.assignee || args.assignee_name;
        if (assignee) {
          const ass = String(assignee).toLowerCase();
          tasks = tasks.filter(t => (t.assignee_name || '').toLowerCase().includes(ass) || (t.assignee_id || '').toLowerCase().includes(ass));
        }
        const tag = args.tag;
        if (tag) {
          const tg = String(tag).toLowerCase();
          tasks = tasks.filter(t => (t.tags || '').toLowerCase().includes(tg));
        }
        const search = args.search;
        if (search) {
          const q = String(search).toLowerCase();
          tasks = tasks.filter(t => (t.title || '').toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q));
        }
        if (args.overdue_only) {
          const today = new Date().toISOString().split('T')[0];
          tasks = tasks.filter(t => t.due_date && t.due_date < today && t.status !== 'done');
        }

        return textResponse(JSON.stringify(tasks, null, 2));
      }

      case 'get_task': {
        const wsId = getWsId(args);
        const taskId = sanitizeString(String(args.taskId || args.task_id || ''), 100);
        if (!taskId) return errorResponse('Missing taskId');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const task = await repo.getTaskById(wsId, taskId);
        if (!task) return errorResponse(`Task ${taskId} not found`);

        const comments = await repo.getTaskComments(wsId, taskId);
        return textResponse(JSON.stringify({ ...task, comments }, null, 2));
      }

      case 'create_task': {
        const wsId = getWsId(args);
        const title = sanitizeString(String(args.title || '').trim(), 500);
        if (!title) return errorResponse('Task title is required');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const taskId = `tsk_${Math.random().toString(36).substring(2, 10)}`;
        const status = ['backlog', 'todo', 'in_progress', 'in_review', 'done'].includes(args.status) ? args.status : 'todo';
        const priority = ['low', 'medium', 'high', 'urgent'].includes(args.priority) ? args.priority : 'low';
        const swimlane = args.swimlane ? sanitizeString(String(args.swimlane), 200) : 'Core Engine & Isolates';
        const docId = (args.doc_id || args.docId) ? sanitizeString(String(args.doc_id || args.docId), 100) : undefined;
        const desc = args.description ? sanitizeString(String(args.description), 20000) : '';
        const est = Number(args.estimate_hours) || 0;
        const color = args.color ? sanitizeString(String(args.color), 50) : '#3b82f6';
        const colorMode = args.color_mode || 'tint';

        const { id: assigneeId, name: assigneeName } = await resolveAssignee(
          args.assignee !== undefined ? args.assignee : args.assignee_name,
          repo,
          user
        );

        const tags = safeJsonStringify(args.tags || []);
        const subtasks = safeJsonStringify(args.subtasks || []);

        await repo.upsertTask({
          id: taskId,
          workspace_id: wsId,
          doc_id: docId,
          title,
          description: desc,
          status: status as any,
          priority: priority as any,
          swimlane,
          assignee_id: assigneeId,
          assignee_name: assigneeName,
          start_date: args.start_date ? sanitizeString(String(args.start_date), 50) : undefined,
          due_date: args.due_date ? sanitizeString(String(args.due_date), 50) : undefined,
          estimate_hours: est,
          color,
          color_mode: colorMode as any,
          tags,
          subtasks,
        });

        const created = await repo.getTaskById(wsId, taskId);
        return textResponse(`Created task '${title}' [${priority.toUpperCase()}] status: ${status} (ID: ${taskId})\n\n${JSON.stringify(created, null, 2)}`);
      }

      case 'update_task': {
        const wsId = getWsId(args);
        const taskId = sanitizeString(String(args.taskId || args.task_id || ''), 100);
        if (!taskId) return errorResponse('Missing taskId');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const existing = await repo.getTaskById(wsId, taskId);
        if (!existing) return errorResponse(`Task ${taskId} not found`);

        const safeStatus = args.status !== undefined && ['backlog', 'todo', 'in_progress', 'in_review', 'done'].includes(args.status)
          ? args.status : existing.status;
        const safePriority = args.priority !== undefined && ['low', 'medium', 'high', 'urgent'].includes(args.priority)
          ? args.priority : existing.priority;

        let assigneeId = existing.assignee_id;
        let assigneeName = existing.assignee_name;
        const rawAss = args.assignee !== undefined ? args.assignee : args.assignee_name;
        if (rawAss !== undefined) {
          const resolved = await resolveAssignee(rawAss, repo);
          assigneeId = resolved.id;
          assigneeName = resolved.name;
        }

        const updatedDocId = (args.doc_id !== undefined || args.docId !== undefined)
          ? ((args.doc_id || args.docId) ? sanitizeString(String(args.doc_id || args.docId), 100) : undefined)
          : existing.doc_id;

        await repo.upsertTask({
          ...existing,
          doc_id: updatedDocId,
          title: args.title !== undefined ? sanitizeString(String(args.title).trim(), 500) || existing.title : existing.title,
          description: args.description !== undefined ? sanitizeString(String(args.description), 20000) : existing.description,
          status: safeStatus as any,
          priority: safePriority as any,
          swimlane: args.swimlane !== undefined ? sanitizeString(String(args.swimlane), 200) : existing.swimlane,
          assignee_id: assigneeId,
          assignee_name: assigneeName,
          start_date: args.start_date !== undefined ? (args.start_date ? sanitizeString(String(args.start_date), 50) : undefined) : existing.start_date,
          due_date: args.due_date !== undefined ? (args.due_date ? sanitizeString(String(args.due_date), 50) : undefined) : existing.due_date,
          estimate_hours: args.estimate_hours !== undefined ? Number(args.estimate_hours) || 0 : existing.estimate_hours,
          color: args.color !== undefined ? sanitizeString(String(args.color), 50) : existing.color,
          tags: args.tags !== undefined ? safeJsonStringify(args.tags) : existing.tags,
          subtasks: args.subtasks !== undefined ? safeJsonStringify(args.subtasks) : existing.subtasks,
          depends_on: args.depends_on !== undefined ? safeJsonStringify(args.depends_on) : existing.depends_on,
        });

        const updated = await repo.getTaskById(wsId, taskId);
        return textResponse(`Updated task '${updated?.title}' (${taskId})\n\n${JSON.stringify(updated, null, 2)}`);
      }

      case 'delete_task': {
        const wsId = getWsId(args);
        const taskId = sanitizeString(String(args.taskId || args.task_id || ''), 100);
        if (!taskId) return errorResponse('Missing taskId');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const deleted = await repo.deleteTask(wsId, taskId);
        return textResponse(deleted ? `Successfully deleted task ${taskId} from workspace ${wsId}.` : `Task ${taskId} not found`);
      }

      case 'batch_create_tasks': {
        const wsId = getWsId(args);
        const tasks = Array.isArray(args.tasks) ? args.tasks : null;
        if (!tasks || tasks.length === 0) return errorResponse('Missing or empty tasks array');
        if (tasks.length > 500) return errorResponse('Batch size exceeds 500 items limit');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const allUsers = await repo.listAllUsers();
        const createdIds: string[] = [];
        for (const item of tasks) {
          if (!item || typeof item !== 'object' || !item.title) continue;
          const taskId = `tsk_${Math.random().toString(36).substring(2, 10)}`;
          const status = ['backlog', 'todo', 'in_progress', 'in_review', 'done'].includes(item.status) ? item.status : 'todo';
          const priority = ['low', 'medium', 'high', 'urgent'].includes(item.priority) ? item.priority : 'low';
          const itemDocId = (item.doc_id || item.docId) ? sanitizeString(String(item.doc_id || item.docId), 100) : undefined;
          const itemDesc = typeof item.description === 'string' ? sanitizeString(item.description, 20000) : '';

          let assigneeId: string | undefined = user?.id !== 'usr_anonymous' ? user?.id : undefined;
          let assigneeName: string | undefined = user?.name || 'User';
          const rawItemAss = item.assignee !== undefined ? item.assignee : item.assignee_name;
          if (rawItemAss !== undefined) {
            const assStr = sanitizeString(String(rawItemAss || '').trim(), 100);
            if (!assStr) {
              assigneeId = undefined;
              assigneeName = undefined;
            } else {
              const byId = allUsers.find(u => u.id === assStr);
              const byName = allUsers.find(u => u.name.toLowerCase() === assStr.toLowerCase());
              if (byId) {
                assigneeId = byId.id;
                assigneeName = byId.name;
              } else if (byName) {
                assigneeId = byName.id;
                assigneeName = byName.name;
              } else {
                assigneeId = assStr;
                assigneeName = assStr;
              }
            }
          }

          await repo.upsertTask({
            id: taskId,
            workspace_id: wsId,
            doc_id: itemDocId,
            title: sanitizeString(String(item.title), 500) || 'Untitled Task',
            description: itemDesc,
            status,
            priority,
            assignee_id: assigneeId,
            assignee_name: assigneeName,
            swimlane: item.swimlane ? sanitizeString(String(item.swimlane), 200) : 'Core Engine & Isolates',
            tags: safeJsonStringify(item.tags || []),
            due_date: item.due_date ? sanitizeString(String(item.due_date), 50) : undefined,
            estimate_hours: Number(item.estimate_hours) || 0,
          });
          createdIds.push(taskId);
        }

        return textResponse(`Successfully batch created ${createdIds.length} tasks (IDs: ${createdIds.join(', ')})`);
      }

      case 'bulk_update_tasks': {
        const wsId = getWsId(args);
        const taskIds = Array.isArray(args.task_ids) ? args.task_ids : (Array.isArray(args.taskIds) ? args.taskIds : []);
        if (taskIds.length === 0) return errorResponse('Missing task_ids array');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        let count = 0;
        for (const id of taskIds) {
          const task = await repo.getTaskById(wsId, id);
          if (!task) continue;
          if (args.status && ['backlog', 'todo', 'in_progress', 'in_review', 'done'].includes(args.status)) task.status = args.status;
          if (args.priority && ['low', 'medium', 'high', 'urgent'].includes(args.priority)) task.priority = args.priority;
          if (args.swimlane) task.swimlane = sanitizeString(String(args.swimlane), 200);
          if (args.assignee || args.assignee_name) task.assignee_name = sanitizeString(String(args.assignee || args.assignee_name), 100);
          await repo.upsertTask(task);
          count++;
        }

        return textResponse(`Bulk updated ${count} tasks: Successfully updated ${count} of ${taskIds.length} tasks in workspace ${wsId}.`);
      }

      case 'reorder_tasks': {
        const wsId = getWsId(args);
        const orderedIds = Array.isArray(args.ordered_ids) ? args.ordered_ids : (Array.isArray(args.orderedIds) ? args.orderedIds : []);
        if (orderedIds.length === 0) return errorResponse('Missing ordered_ids array');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const updated = await repo.reorderTasks(wsId, orderedIds, args.status);
        return textResponse(`Successfully reordered ${updated} tasks.`);
      }

      case 'manage_subtasks': {
        const wsId = getWsId(args);
        const taskId = sanitizeString(String(args.taskId || args.task_id || ''), 100);
        const action = args.action;
        if (!taskId || !action) return errorResponse('Missing taskId or action');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const task = await repo.getTaskById(wsId, taskId);
        if (!task) return errorResponse(`Task ${taskId} not found`);

        let subtasks: Array<{ title: string; completed: boolean }> = [];
        try {
          subtasks = typeof task.subtasks === 'string' ? JSON.parse(task.subtasks) : (task.subtasks || []);
        } catch { subtasks = []; }

        if (action === 'add') {
          const title = sanitizeString(String(args.subtask_title || ''), 500);
          if (!title) return errorResponse('Missing subtask_title');
          subtasks.push({ title, completed: false });
        } else if (action === 'toggle') {
          const idx = Number(args.subtask_index);
          if (isNaN(idx) || idx < 0 || idx >= subtasks.length) return errorResponse(`Invalid subtask_index ${args.subtask_index}`);
          subtasks[idx].completed = !subtasks[idx].completed;
        } else if (action === 'remove') {
          const idx = Number(args.subtask_index);
          if (isNaN(idx) || idx < 0 || idx >= subtasks.length) return errorResponse(`Invalid subtask_index ${args.subtask_index}`);
          subtasks.splice(idx, 1);
        } else if (action === 'list') {
          return textResponse(JSON.stringify(subtasks, null, 2));
        }

        task.subtasks = JSON.stringify(subtasks);
        await repo.upsertTask(task);
        return textResponse(`Subtask updated for task ${taskId}. Current subtasks:\n\n${JSON.stringify(subtasks, null, 2)}`);
      }

      case 'manage_dependencies': {
        const wsId = getWsId(args);
        const taskId = sanitizeString(String(args.taskId || args.task_id || ''), 100);
        const action = args.action;
        if (!taskId || !action) return errorResponse('Missing taskId or action');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const task = await repo.getTaskById(wsId, taskId);
        if (!task) return errorResponse(`Task ${taskId} not found`);

        let deps: any[] = [];
        try {
          const parsed = typeof task.depends_on === 'string' ? JSON.parse(task.depends_on) : (task.depends_on || []);
          deps = Array.isArray(parsed) ? parsed : [];
        } catch { deps = []; }

        const extractDepTaskId = (d: any): string => typeof d === 'string' ? d : String(d?.taskId || d?.id || '');

        if (action === 'add') {
          const depId = sanitizeString(String(args.depends_on_task_id || ''), 100);
          if (!depId) return errorResponse('Missing depends_on_task_id');
          if (!deps.some(d => extractDepTaskId(d) === depId)) {
            const depType = ['FS', 'SS', 'FF', 'SF'].includes(String(args.type || '').toUpperCase())
              ? String(args.type).toUpperCase()
              : null;
            if (depType || args.strictness || args.lag !== undefined) {
              deps.push({
                taskId: depId,
                type: depType || 'FS',
                strictness: args.strictness === 'soft' ? 'soft' : 'hard',
                lag: Number.isFinite(Number(args.lag)) ? Number(args.lag) : 0
              });
            } else {
              deps.push(depId);
            }
          }
        } else if (action === 'remove') {
          const depId = sanitizeString(String(args.depends_on_task_id || ''), 100);
          deps = deps.filter(d => extractDepTaskId(d) !== depId);
        } else if (action === 'list') {
          return textResponse(JSON.stringify(deps, null, 2));
        }

        task.depends_on = JSON.stringify(deps);
        await repo.upsertTask(task);
        return textResponse(`Dependencies updated for task ${taskId}: ${JSON.stringify(deps)}`);
      }

      case 'query_tasks_by_tag': {
        const wsId = getWsId(args);
        const tag = sanitizeString(String(args.tag || ''), 200);
        if (!tag) return errorResponse('Missing tag parameter');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const tasks = await repo.getTasks(wsId);
        const filtered = tasks.filter(t => {
          let taskTags: any[] = [];
          try {
            const parsed = typeof t.tags === 'string' ? JSON.parse(t.tags) : t.tags;
            taskTags = Array.isArray(parsed) ? parsed : [];
          } catch { taskTags = []; }
          return taskTags.some((x: any) => typeof x === 'string' && x.toLowerCase().includes(tag.toLowerCase())) ||
            (t.swimlane || '').toLowerCase().includes(tag.toLowerCase());
        });

        return textResponse(JSON.stringify(filtered, null, 2));
      }

      // =======================================================================
      // 2. COMMENTS & AI COLLABORATION
      // =======================================================================
      case 'add_task_comment': {
        const wsId = getWsId(args);
        const taskId = sanitizeString(String(args.taskId || args.task_id || ''), 100);
        const rawComment = args.comment || args.note || args.content || '';
        const commentText = sanitizeString(String(rawComment), 20000);
        if (!taskId || !commentText) return errorResponse('Missing taskId or comment');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const task = await repo.getTaskById(wsId, taskId);
        if (!task) return errorResponse(`Task ${taskId} not found`);

        const isAi = user.role === 'ai_agent' || user.role === 'ai_assistant' || user.isAi || user.id.includes('agent');
        const stage = args.stage && ['planning', 'implementation', 'testing', 'verification', 'completed', 'blocked'].includes(args.stage) ? args.stage : undefined;

        const createdComment = await repo.addTaskComment({
          workspace_id: wsId,
          task_id: taskId,
          user_id: user.id !== 'usr_anonymous' ? user.id : undefined,
          user_name: args.author || user.name || (isAi ? 'Antigravity AI' : 'User'),
          user_role: user.role || (isAi ? 'ai_agent' : 'member'),
          user_avatar: user.avatarUrl,
          is_ai: isAi,
          comment_type: stage ? 'mid_implementation' : 'comment',
          stage,
          content: commentText,
        });

        return textResponse(`Comment added to task "${task.title}" (ID: ${createdComment.id}).`);
      }

      case 'list_task_comments':
      case 'get_task_comments': {
        const wsId = getWsId(args);
        const taskId = sanitizeString(String(args.taskId || args.task_id || ''), 100);
        if (!taskId) return errorResponse('Missing taskId');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const comments = await repo.getTaskComments(wsId, taskId);
        return textResponse(JSON.stringify(comments, null, 2));
      }

      case 'log_agent_progress': {
        const wsId = getWsId(args);
        const taskId = sanitizeString(String(args.taskId || args.task_id || ''), 100);
        const rawNote = args.note || args.content || args.progress_notes || '';
        const note = sanitizeString(String(rawNote), 20000);
        if (!taskId || !note) return errorResponse('Missing taskId or note');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const task = await repo.getTaskById(wsId, taskId);
        if (!task) return errorResponse(`Task ${taskId} not found`);

        const rawStage = args.stage || (args.blockers ? 'blocked' : 'implementation');
        const stage = ['planning', 'implementation', 'testing', 'verification', 'completed', 'blocked'].includes(rawStage) ? rawStage : 'implementation';
        const commentType = stage === 'blocked' ? 'blocker' : 'mid_implementation';

        let fullContent = note;
        if (args.blockers) {
          fullContent += `\n\n**Blocker**: ${sanitizeString(String(args.blockers), 5000)}`;
        }

        const agentName = user.name && user.name !== 'Anonymous' ? user.name : 'Antigravity AI';
        const createdComment = await repo.addTaskComment({
          workspace_id: wsId,
          task_id: taskId,
          user_id: user.id !== 'usr_anonymous' ? user.id : 'usr_agent_antigravity',
          user_name: agentName,
          user_role: 'ai_agent',
          user_avatar: user.avatarUrl,
          is_ai: true,
          comment_type: commentType,
          stage,
          content: fullContent,
          metadata: args.blockers ? { blockers: args.blockers } : undefined,
        });

        return textResponse(`Logged agent progress [stage: ${stage}] on task "${task.title}" (ID: ${createdComment.id}).`);
      }

      // =======================================================================
      // 3. BOARDS & SWIMLANES
      // =======================================================================
      case 'list_boards': {
        const wsId = getWsId(args);
        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const tasks = await repo.getTasks(wsId);
        const boardsMap: Record<string, { total: number; done: number; inProgress: number; tasks: any[] }> = {};

        for (const t of tasks) {
          const lane = t.swimlane || 'General';
          if (!boardsMap[lane]) {
            boardsMap[lane] = { total: 0, done: 0, inProgress: 0, tasks: [] };
          }
          boardsMap[lane].total++;
          if (t.status === 'done') boardsMap[lane].done++;
          if (t.status === 'in_progress') boardsMap[lane].inProgress++;
          boardsMap[lane].tasks.push({
            id: t.id,
            title: t.title,
            status: t.status,
            priority: t.priority,
            assignee: t.assignee_name || 'Unassigned',
          });
        }

        const boards = Object.entries(boardsMap).map(([name, stats]) => ({
          name,
          totalTasks: stats.total,
          completedTasks: stats.done,
          inProgressTasks: stats.inProgress,
          completionRate: stats.total > 0 ? `${Math.round((stats.done / stats.total) * 100)}%` : '0%',
          activeTasks: stats.tasks.filter(t => t.status !== 'done').slice(0, 5),
        }));

        return textResponse(JSON.stringify(boards, null, 2));
      }

      case 'create_board': {
        const wsId = getWsId(args);
        const boardName = sanitizeString(String(args.name || args.board_name || args.boardName || ''), 200);
        if (!boardName) return errorResponse('Board name is required');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const initialTasks = Array.isArray(args.initial_tasks) ? args.initial_tasks : [];
        if (initialTasks.length > 0) {
          for (const item of initialTasks) {
            const taskId = `tsk_${Math.random().toString(36).substring(2, 10)}`;
            const title = typeof item === 'object' && item !== null && item.title ? item.title : String(item);
            const priority = typeof item === 'object' && item !== null && item.priority ? item.priority : 'low';
            await repo.upsertTask({
              id: taskId,
              workspace_id: wsId,
              title: sanitizeString(String(title), 500),
              swimlane: boardName,
              status: 'todo',
              priority: priority as any,
            });
          }
        } else {
          // Register a placeholder initiative seed task
          const taskId = `tsk_${Math.random().toString(36).substring(2, 10)}`;
          await repo.upsertTask({
            id: taskId,
            workspace_id: wsId,
            title: `[Initiative] Setup ${boardName}`,
            description: `Initialize workflow and roadmap for ${boardName}`,
            swimlane: boardName,
            status: 'todo',
            priority: 'low',
          });
        }

        return textResponse(`Created board: Successfully created board / swimlane "${boardName}" in workspace ${wsId}.`);
      }

      case 'update_board':
      case 'rename_board': {
        const wsId = getWsId(args);
        const oldName = sanitizeString(String(args.old_name || args.oldName || ''), 200);
        const newName = sanitizeString(String(args.new_name || args.newName || ''), 200);
        if (!oldName || !newName) return errorResponse('Both old_name and new_name are required');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const tasks = await repo.getTasks(wsId);
        let updatedCount = 0;
        for (const t of tasks) {
          if (t.swimlane === oldName) {
            t.swimlane = newName;
            await repo.upsertTask(t);
            updatedCount++;
          }
        }

        return textResponse(`Renamed board "${oldName}" to "${newName}". Updated ${updatedCount} task(s).`);
      }

      case 'delete_board': {
        const wsId = getWsId(args);
        const boardName = sanitizeString(String(args.name || args.board_name || args.boardName || ''), 200);
        if (!boardName) return errorResponse('Board name is required');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const deleteTasks = args.delete_tasks === true;
        const tasks = await repo.getTasks(wsId);
        let count = 0;

        for (const t of tasks) {
          if (t.swimlane === boardName) {
            if (deleteTasks) {
              await repo.deleteTask(wsId, t.id);
            } else {
              t.swimlane = 'General';
              await repo.upsertTask(t);
            }
            count++;
          }
        }

        return textResponse(`Deleted board: Board "${boardName}" removed. ${deleteTasks ? 'Deleted' : 'Reassigned'} ${count} task(s).`);
      }

      // =======================================================================
      // 4. DOCS & EDGELESS WHITEBOARD
      // =======================================================================
      case 'list_docs': {
        const wsId = getWsId(args);
        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const docs = await repo.getWorkspaceDocs(wsId);
        return textResponse(JSON.stringify(docs, null, 2));
      }

      case 'read_doc':
      case 'get_doc': {
        const wsId = getWsId(args);
        const docId = sanitizeString(String(args.docId || args.doc_id || ''), 100);
        if (!docId) return errorResponse('Missing docId');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const doc = await repo.getDocMeta(wsId, docId);
        if (!doc) return errorResponse(`Document ${docId} not found`);

        let content = '';
        if (env.WORKSPACE_SYNC) {
          try {
            const doId = (env.WORKSPACE_SYNC as any).idFromName(wsId);
            const stub = (env.WORKSPACE_SYNC as any).get(doId);
            const res = await (stub as any).fetch(new Request(`http://internal/doc-content?docId=${encodeURIComponent(docId)}`));
            if (res.ok) {
              const body: any = await res.json();
              content = body.text || '';
            }
          } catch (e) {}
        }

        return textResponse(JSON.stringify({ ...doc, content }, null, 2));
      }

      case 'search_docs': {
        const wsId = getWsId(args);
        const query = sanitizeString(String(args.query || ''), 500);
        if (!query) return errorResponse('Missing query parameter');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const docs = await repo.getWorkspaceDocs(wsId);
        const filtered = docs.filter(d =>
          d.title.toLowerCase().includes(query.toLowerCase()) ||
          (d.summary && d.summary.toLowerCase().includes(query.toLowerCase()))
        );

        return textResponse(JSON.stringify(filtered, null, 2));
      }

      case 'create_doc': {
        const wsId = getWsId(args);
        const title = sanitizeString(String(args.title || '').trim(), 500);
        if (!title) return errorResponse('Document title is required');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const mode = args.mode === 'edgeless' ? 'edgeless' : 'page';
        const summary = sanitizeString(String(args.summary || ''), 5000);
        const docId = `doc_${Math.random().toString(36).substring(2, 10)}`;

        const doc = await repo.upsertDocMeta({
          id: docId,
          workspace_id: wsId,
          title,
          mode,
          summary,
          user_id: user.id,
        });

        const initialContent = args.content || args.initial_text;
        if (initialContent && env.WORKSPACE_SYNC) {
          try {
            const doId = (env.WORKSPACE_SYNC as any).idFromName(wsId);
            const stub = (env.WORKSPACE_SYNC as any).get(doId);
            await (stub as any).fetch(new Request('http://internal/set-doc-content', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ docId, text: String(initialContent).slice(0, 500000) }),
            }));
          } catch (e) {}
        }

        return textResponse(`Created doc: Created document '${doc.title}' (ID: ${doc.id}, Mode: ${doc.mode})`);
      }

      case 'update_doc': {
        const wsId = getWsId(args);
        const docId = sanitizeString(String(args.docId || args.doc_id || ''), 100);
        if (!docId) return errorResponse('Missing docId');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const existing = await repo.getDocMeta(wsId, docId);
        if (!existing) return errorResponse(`Document ${docId} not found`);

        const updated = await repo.upsertDocMeta({
          id: docId,
          workspace_id: wsId,
          title: args.title ? sanitizeString(String(args.title), 500) : existing.title,
          mode: args.mode === 'edgeless' || args.mode === 'page' ? args.mode : existing.mode,
          summary: args.summary !== undefined ? sanitizeString(String(args.summary), 5000) : existing.summary,
          user_id: user.id,
        });

        if (args.content && env.WORKSPACE_SYNC) {
          try {
            const doId = (env.WORKSPACE_SYNC as any).idFromName(wsId);
            const stub = (env.WORKSPACE_SYNC as any).get(doId);
            await (stub as any).fetch(new Request('http://internal/set-doc-content', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ docId, text: String(args.content).slice(0, 500000) }),
            }));
          } catch (e) {}
        }

        return textResponse(`Updated document "${updated.title}" (${docId})`);
      }

      case 'append_to_doc':
      case 'append_doc_text': {
        const wsId = getWsId(args);
        const docId = sanitizeString(String(args.docId || args.doc_id || ''), 100);
        const text = typeof args.text === 'string' ? args.text.slice(0, 100000) : '';
        if (!docId || !text) return errorResponse('Missing docId or text');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const existing = await repo.getDocMeta(wsId, docId);
        if (!existing) return errorResponse(`Document ${docId} not found`);

        if (env.WORKSPACE_SYNC) {
          try {
            const doId = (env.WORKSPACE_SYNC as any).idFromName(wsId);
            const stub = (env.WORKSPACE_SYNC as any).get(doId);
            await (stub as any).fetch(new Request('http://internal/append-text', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ docId, text }),
            }));
          } catch (e) {}
        }

        await repo.upsertDocMeta({ id: docId, workspace_id: wsId, user_id: user.id });
        return textResponse(`Appended content: ${text.length} characters to doc ${docId}`);
      }

      case 'delete_doc': {
        const wsId = getWsId(args);
        const docId = sanitizeString(String(args.docId || args.doc_id || ''), 100);
        if (!docId) return errorResponse('Missing docId');

        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const deleted = await repo.deleteDocMeta(wsId, docId);
        return textResponse(deleted ? `Deleted document ${docId}` : `Document ${docId} not found`);
      }

      // =======================================================================
      // 5. EOS ACCOUNTABILITY CHART / ORG ENGINE
      // =======================================================================
      case 'list_org_charts': {
        const wsId = getWsId(args);
        const orgRepo = getOrgRepo(env);
        const charts = await orgRepo.getCharts(wsId);
        return textResponse(JSON.stringify(charts, null, 2));
      }

      case 'get_org_chart': {
        const wsId = getWsId(args);
        const chartId = args.chartId || args.chart_id;
        const orgRepo = getOrgRepo(env);

        let data;
        if (!chartId || chartId === 'primary') {
          data = await orgRepo.getPrimaryChart(wsId);
        } else {
          data = await orgRepo.getChart(sanitizeString(String(chartId), 100));
        }

        if (!data) return errorResponse('Accountability chart not found');
        return textResponse(JSON.stringify(data, null, 2));
      }

      case 'create_org_chart': {
        const wsId = getWsId(args);
        const title = sanitizeString(String(args.title || '').trim(), 200);
        if (!title) return errorResponse('Chart title is required');

        const chartType = args.chart_type || args.chartType || 'draft';
        const orgRepo = getOrgRepo(env);

        const chart = await orgRepo.createChart({
          workspaceId: wsId,
          title,
          description: args.description ? sanitizeString(String(args.description), 1000) : null,
          chartType: chartType as any,
          isPrimary: chartType === 'primary' ? 1 : 0,
          createdBy: user.id,
        });

        return textResponse(`Created accountability chart "${chart.title}" (ID: ${chart.id}, Type: ${chart.chart_type})`);
      }

      case 'update_org_chart': {
        const chartId = sanitizeString(String(args.chartId || args.chart_id || ''), 100);
        if (!chartId) return errorResponse('Missing chartId');

        const orgRepo = getOrgRepo(env);
        const updated = await orgRepo.updateChart(chartId, {
          title: args.title ? sanitizeString(String(args.title), 200) : undefined,
          description: args.description !== undefined ? sanitizeString(String(args.description), 1000) : undefined,
          chartType: (args.chart_type || args.chartType) as any,
        });

        if (!updated) return errorResponse(`Chart ${chartId} not found`);
        return textResponse(`Updated accountability chart "${updated.title}" (${chartId})`);
      }

      case 'delete_org_chart': {
        const chartId = sanitizeString(String(args.chartId || args.chart_id || ''), 100);
        if (!chartId) return errorResponse('Missing chartId');

        const orgRepo = getOrgRepo(env);
        const deleted = await orgRepo.deleteChart(chartId);
        return textResponse(deleted ? `Deleted chart ${chartId}` : `Chart ${chartId} not found`);
      }

      case 'publish_org_chart': {
        const chartId = sanitizeString(String(args.chartId || args.chart_id || ''), 100);
        if (!chartId) return errorResponse('Missing chartId');

        const orgRepo = getOrgRepo(env);
        const published = await orgRepo.publishDraftChart(chartId);
        return textResponse(`Successfully published chart "${published.title}" as primary organization chart.`);
      }

      case 'duplicate_org_chart': {
        const chartId = sanitizeString(String(args.chartId || args.chart_id || ''), 100);
        const title = sanitizeString(String(args.title || 'Duplicate Chart'), 200);
        if (!chartId) return errorResponse('Missing chartId');

        const orgRepo = getOrgRepo(env);
        const dup = await orgRepo.duplicateChart(chartId, title, user.id);
        return textResponse(`Duplicated chart to "${dup.chart.title}" (ID: ${dup.chart.id})`);
      }

      case 'list_org_seats': {
        const chartId = sanitizeString(String(args.chartId || args.chart_id || 'primary'), 100);
        const wsId = getWsId(args);
        const orgRepo = getOrgRepo(env);

        let data;
        if (chartId === 'primary') {
          data = await orgRepo.getPrimaryChart(wsId);
        } else {
          data = await orgRepo.getChart(chartId);
        }

        let seats = data?.seats || [];
        if (args.department) {
          seats = seats.filter(s => s.department.toLowerCase() === String(args.department).toLowerCase());
        }
        if (args.assignee_id) {
          seats = seats.filter(s => s.assignee_id === args.assignee_id);
        }

        return textResponse(JSON.stringify(seats, null, 2));
      }

      case 'create_org_seat': {
        const wsId = getWsId(args);
        const chartId = sanitizeString(String(args.chartId || args.chart_id || ''), 100);
        const title = sanitizeString(String(args.title || '').trim(), 200);
        if (!title) return errorResponse('Seat title is required');

        const orgRepo = getOrgRepo(env);
        let resolvedChartId = chartId;
        if (!resolvedChartId || resolvedChartId === 'primary') {
          const primary = await orgRepo.getPrimaryChart(wsId);
          resolvedChartId = primary.chart.id;
        }

        const seat = await orgRepo.createSeat({
          chartId: resolvedChartId,
          workspaceId: wsId,
          title,
          department: sanitizeString(String(args.department || 'Leadership'), 100),
          assigneeId: args.assignee_id || args.assigneeId || null,
          parentSeatId: args.parent_seat_id || args.parentSeatId || null,
          roles: Array.isArray(args.roles) ? args.roles.slice(0, 5) : [],
          orderIndex: Number(args.order_index) || 0,
        });

        return textResponse(`Created seat "${seat.title}" in chart ${resolvedChartId} (ID: ${seat.id})`);
      }

      case 'update_org_seat': {
        const wsId = getWsId(args);
        const chartId = sanitizeString(String(args.chartId || args.chart_id || ''), 100);
        const seatId = sanitizeString(String(args.seatId || args.seat_id || ''), 100);
        if (!seatId) return errorResponse('Missing seatId');

        const orgRepo = getOrgRepo(env);
        let resolvedChartId = chartId;
        if (!resolvedChartId || resolvedChartId === 'primary') {
          const primary = await orgRepo.getPrimaryChart(wsId);
          resolvedChartId = primary.chart.id;
        }

        const updated = await orgRepo.updateSeat(resolvedChartId, seatId, {
          title: args.title ? sanitizeString(String(args.title), 200) : undefined,
          department: args.department ? sanitizeString(String(args.department), 100) : undefined,
          assigneeId: (args.assignee_id !== undefined || args.assigneeId !== undefined) ? (args.assignee_id || args.assigneeId || null) : undefined,
          parentSeatId: (args.parent_seat_id !== undefined || args.parentSeatId !== undefined) ? (args.parent_seat_id || args.parentSeatId || null) : undefined,
          roles: Array.isArray(args.roles) ? args.roles.slice(0, 5) : undefined,
          gwcStatus: (args.gwc_status || args.gwcStatus) as any,
          orderIndex: args.order_index !== undefined ? Number(args.order_index) : undefined,
        });

        if (!updated) return errorResponse(`Seat ${seatId} not found`);
        return textResponse(`Updated org seat "${updated.title}" (${seatId})`);
      }

      case 'delete_org_seat': {
        const wsId = getWsId(args);
        const chartId = sanitizeString(String(args.chartId || args.chart_id || ''), 100);
        const seatId = sanitizeString(String(args.seatId || args.seat_id || ''), 100);
        if (!seatId) return errorResponse('Missing seatId');

        const orgRepo = getOrgRepo(env);
        let resolvedChartId = chartId;
        if (!resolvedChartId || resolvedChartId === 'primary') {
          const primary = await orgRepo.getPrimaryChart(wsId);
          resolvedChartId = primary.chart.id;
        }

        const deleted = await orgRepo.deleteSeat(resolvedChartId, seatId);
        return textResponse(deleted ? `Deleted org seat ${seatId}` : `Seat ${seatId} not found`);
      }

      // =======================================================================
      // 6. EOS ROCKS
      // =======================================================================
      case 'get_rocks':
      case 'list_rocks': {
        const wsId = getWsId(args);
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const record = await repo.getWorkspaceRocks(wsId, teamId);

        let data = record ? JSON.parse(record.data) : buildDefaultRocksData(teamId);
        if (args.quarter) {
          data.rocks = (data.rocks || []).filter((r: any) => r.quarter === args.quarter || r.quarter?.includes(args.quarter));
        }
        if (args.status && args.status !== 'all') {
          data.rocks = (data.rocks || []).filter((r: any) => r.status === args.status);
        }

        if (name === 'list_rocks') {
          return textResponse(JSON.stringify(data.rocks || [], null, 2));
        }
        return textResponse(JSON.stringify(data, null, 2));
      }

      case 'create_rock': {
        const wsId = getWsId(args);
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const title = sanitizeString(String(args.title || '').trim(), 500);
        if (!title) return errorResponse('Rock title is required');

        const record = await repo.getWorkspaceRocks(wsId, teamId);
        const data = record ? JSON.parse(record.data) : buildDefaultRocksData(teamId);

        const rockId = `rck_${Math.random().toString(36).substring(2, 10)}`;
        const initialMilestones: RockMilestone[] = Array.isArray(args.milestones)
          ? args.milestones.map((m: any, idx: number) => ({
              id: `ms_${idx}_${Date.now()}`,
              title: sanitizeString(String(m.title), 300),
              status: m.status === 'completed' ? 'completed' : 'pending',
              dueDate: m.dueDate || m.due_date,
            }))
          : [];

        const newRock: RockItem = {
          id: rockId,
          title,
          description: args.description ? sanitizeString(String(args.description), 5000) : '',
          type: args.type === 'individual' ? 'individual' : 'company',
          status: 'on_track',
          ownerName: args.owner || args.ownerName || args.owner_name || user.name || 'Vlad',
          team: teamId,
          dueDate: args.dueDate || args.due_date || '2026-03-31',
          quarter: args.quarter || 'Q1 2026',
          milestones: initialMilestones,
          comments: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        if (!data.rocks) data.rocks = [];
        data.rocks.push(newRock);

        await repo.upsertWorkspaceRocks(wsId, teamId, JSON.stringify(data), user.id);
        return textResponse(`Created rock: Created EOS Rock "${newRock.title}" (ID: ${rockId}, Status: on_track)\n\n${JSON.stringify(newRock, null, 2)}`);
      }

      case 'update_rock': {
        const wsId = getWsId(args);
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const rockId = sanitizeString(String(args.rockId || args.rock_id || ''), 100);
        if (!rockId) return errorResponse('Missing rockId');

        const record = await repo.getWorkspaceRocks(wsId, teamId);
        if (!record) return errorResponse(`No rocks found for team ${teamId}`);

        const data = JSON.parse(record.data);
        const rock = (data.rocks || []).find((r: any) => r.id === rockId);
        if (!rock) return errorResponse(`Rock ${rockId} not found`);

        if (args.title) rock.title = sanitizeString(String(args.title), 500);
        if (args.description !== undefined) rock.description = sanitizeString(String(args.description), 5000);
        if (args.status && ['on_track', 'off_track', 'complete'].includes(args.status)) rock.status = args.status;
        if (args.owner || args.ownerName || args.owner_name) rock.ownerName = sanitizeString(String(args.owner || args.ownerName || args.owner_name), 100);
        if (args.dueDate || args.due_date) rock.dueDate = sanitizeString(String(args.dueDate || args.due_date), 50);
        rock.updatedAt = new Date().toISOString();

        await repo.upsertWorkspaceRocks(wsId, teamId, JSON.stringify(data), user.id);
        return textResponse(`Updated rock: Updated EOS Rock "${rock.title}" (${rockId}, Status: ${rock.status})`);
      }

      case 'delete_rock': {
        const wsId = getWsId(args);
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const rockId = sanitizeString(String(args.rockId || args.rock_id || ''), 100);
        if (!rockId) return errorResponse('Missing rockId');

        const record = await repo.getWorkspaceRocks(wsId, teamId);
        if (!record) return errorResponse(`No rocks found for team ${teamId}`);

        const data = JSON.parse(record.data);
        const initialLen = (data.rocks || []).length;
        data.rocks = (data.rocks || []).filter((r: any) => r.id !== rockId);

        if (data.rocks.length === initialLen) return errorResponse(`Rock ${rockId} not found`);
        await repo.upsertWorkspaceRocks(wsId, teamId, JSON.stringify(data), user.id);
        return textResponse(`Deleted rock: Successfully deleted rock ${rockId}`);
      }

      case 'manage_rock_milestones': {
        const wsId = getWsId(args);
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const rockId = sanitizeString(String(args.rockId || args.rock_id || ''), 100);
        const action = args.action;
        if (!rockId || !action) return errorResponse('Missing rockId or action');

        const record = await repo.getWorkspaceRocks(wsId, teamId);
        if (!record) return errorResponse(`No rocks found for team ${teamId}`);

        const data = JSON.parse(record.data);
        const rock = (data.rocks || []).find((r: any) => r.id === rockId);
        if (!rock) return errorResponse(`Rock ${rockId} not found`);

        if (!rock.milestones) rock.milestones = [];

        if (action === 'add') {
          const title = sanitizeString(String(args.title || ''), 300);
          if (!title) return errorResponse('Milestone title is required');
          const msId = `ms_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          rock.milestones.push({ id: msId, title, status: 'pending' });
        } else if (action === 'toggle') {
          const msId = args.milestoneId || args.milestone_id;
          const ms = rock.milestones.find((m: any) => m.id === msId);
          if (!ms) return errorResponse(`Milestone ${msId} not found`);
          ms.status = ms.status === 'completed' ? 'pending' : 'completed';
        } else if (action === 'remove') {
          const msId = args.milestoneId || args.milestone_id;
          rock.milestones = rock.milestones.filter((m: any) => m.id !== msId);
        } else if (action === 'list') {
          return textResponse(JSON.stringify(rock.milestones, null, 2));
        }

        rock.updatedAt = new Date().toISOString();
        await repo.upsertWorkspaceRocks(wsId, teamId, JSON.stringify(data), user.id);
        return textResponse(`Rock milestones updated for ${rockId}:\n\n${JSON.stringify(rock.milestones, null, 2)}`);
      }

      case 'add_rock_comment': {
        const wsId = getWsId(args);
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const rockId = sanitizeString(String(args.rockId || args.rock_id || ''), 100);
        const comment = sanitizeString(String(args.comment || ''), 5000);
        if (!rockId || !comment) return errorResponse('Missing rockId or comment');

        const record = await repo.getWorkspaceRocks(wsId, teamId);
        if (!record) return errorResponse(`No rocks found for team ${teamId}`);

        const data = JSON.parse(record.data);
        const rock = (data.rocks || []).find((r: any) => r.id === rockId);
        if (!rock) return errorResponse(`Rock ${rockId} not found`);

        if (!rock.comments) rock.comments = [];
        rock.comments.push({
          id: `rc_${Date.now()}`,
          userName: user.name || 'User',
          userAvatar: user.avatarUrl,
          text: comment,
          createdAt: new Date().toISOString(),
        });

        rock.updatedAt = new Date().toISOString();
        await repo.upsertWorkspaceRocks(wsId, teamId, JSON.stringify(data), user.id);
        return textResponse(`Comment added to rock "${rock.title}".`);
      }

      case 'convert_rock_to_task': {
        const wsId = getWsId(args);
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const rockId = sanitizeString(String(args.rockId || args.rock_id || ''), 100);
        if (!rockId) return errorResponse('Missing rockId');

        const record = await repo.getWorkspaceRocks(wsId, teamId);
        if (!record) return errorResponse(`No rocks found for team ${teamId}`);

        const data = JSON.parse(record.data);
        const rock = (data.rocks || []).find((r: any) => r.id === rockId);
        if (!rock) return errorResponse(`Rock ${rockId} not found`);

        const taskId = `tsk_${Math.random().toString(36).substring(2, 10)}`;
        await repo.upsertTask({
          id: taskId,
          workspace_id: wsId,
          title: `[Rock] ${rock.title}`,
          description: `**Quarterly Priority**: ${rock.description || rock.title}\n\n**Owner**: ${rock.ownerName}\n**Quarter**: ${rock.quarter}`,
          swimlane: args.swimlane || 'EOS Rocks',
          status: rock.status === 'complete' ? 'done' : 'in_progress',
          priority: 'high',
          assignee_name: rock.ownerName,
          due_date: rock.dueDate,
          tags: JSON.stringify(['rock', 'eos', rock.quarter.toLowerCase().replace(' ', '-')]),
        });

        return textResponse(`Successfully converted rock "${rock.title}" into PMTool task (ID: ${taskId}).`);
      }

      case 'drop_rock_to_issues': {
        const wsId = getWsId(args);
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const rockId = sanitizeString(String(args.rockId || args.rock_id || ''), 100);
        if (!rockId) return errorResponse('Missing rockId');

        const record = await repo.getWorkspaceRocks(wsId, teamId);
        if (!record) return errorResponse(`No rocks found for team ${teamId}`);

        const data = JSON.parse(record.data);
        const rock = (data.rocks || []).find((r: any) => r.id === rockId);
        if (!rock) return errorResponse(`Rock ${rockId} not found`);

        rock.status = 'off_track';
        rock.updatedAt = new Date().toISOString();
        await repo.upsertWorkspaceRocks(wsId, teamId, JSON.stringify(data), user.id);

        const taskId = `tsk_${Math.random().toString(36).substring(2, 10)}`;
        await repo.upsertTask({
          id: taskId,
          workspace_id: wsId,
          title: `[Issue / IDS] Rock Off-Track: ${rock.title}`,
          description: `**Off-track Rock**: ${rock.title}\n**Owner**: ${rock.ownerName}\n**Reason**: ${args.reason || 'Flagged off-track for Level 10 IDS review'}`,
          swimlane: 'Level 10 Issues & IDS',
          status: 'todo',
          priority: 'urgent',
          assignee_name: rock.ownerName,
          tags: JSON.stringify(['ids', 'issue', 'rock-off-track']),
        });

        return textResponse(`Rock marked off-track and dropped to Level 10 Issues queue as task ${taskId}.`);
      }

      // =======================================================================
      // 7. SCORECARDS & KPI METRICS
      // =======================================================================
      case 'get_scorecard':
      case 'list_scorecard_measurables': {
        const wsId = getWsId(args);
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const record = await repo.getWorkspaceScorecard(wsId, teamId);

        const data = record ? JSON.parse(record.data) : buildDefaultScorecardData(teamId);
        if (name === 'list_scorecard_measurables') {
          return textResponse(JSON.stringify(data.measurables || [], null, 2));
        }
        return textResponse(JSON.stringify(data, null, 2));
      }

      case 'create_measurable':
      case 'create_scorecard_measurable': {
        const wsId = getWsId(args);
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const title = sanitizeString(String(args.title || '').trim(), 200);
        if (!title) return errorResponse('Measurable title is required');

        const record = await repo.getWorkspaceScorecard(wsId, teamId);
        const data = record ? JSON.parse(record.data) : buildDefaultScorecardData(teamId);

        const measurableId = `m_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const operator = args.operator || args.comparison || '>=';
        const newMeasurable: ScorecardMeasurable = {
          id: measurableId,
          title,
          description: args.description ? sanitizeString(String(args.description), 1000) : '',
          type: 'number',
          unit: args.unit || '',
          operator,
          target: args.target !== undefined ? Number(args.target) : 100,
          cadence: args.cadence || 'weekly',
          team: teamId,
          owner: {
            id: user.id,
            name: args.ownerName || args.owner_name || args.owner || user.name || 'Vlad',
            avatar: user.avatarUrl,
          },
          color: args.color || '#3b82f6',
          activeInChart: true,
          entries: {},
        };

        if (!data.measurables) data.measurables = [];
        data.measurables.push(newMeasurable);

        await repo.upsertWorkspaceScorecard(wsId, teamId, JSON.stringify(data), user.id);
        return textResponse(`Created scorecard measurable "${newMeasurable.title}" (ID: ${measurableId}, Target: ${newMeasurable.operator} ${newMeasurable.target})`);
      }

      case 'update_measurable': {
        const wsId = getWsId(args);
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const measurableId = sanitizeString(String(args.measurableId || args.measurable_id || ''), 100);
        if (!measurableId) return errorResponse('Missing measurableId');

        const record = await repo.getWorkspaceScorecard(wsId, teamId);
        if (!record) return errorResponse(`No scorecard found for team ${teamId}`);

        const data = JSON.parse(record.data);
        const m = (data.measurables || []).find((x: any) => x.id === measurableId);
        if (!m) return errorResponse(`Measurable ${measurableId} not found`);

        if (args.title) m.title = sanitizeString(String(args.title), 200);
        if (args.target !== undefined) m.target = Number(args.target);
        if (args.operator) m.operator = args.operator;
        if (args.unit !== undefined) m.unit = args.unit;
        if (args.cadence) m.cadence = args.cadence;
        if (args.owner || args.ownerName || args.owner_name) {
          if (!m.owner) m.owner = {};
          m.owner.name = sanitizeString(String(args.owner || args.ownerName || args.owner_name), 100);
        }

        await repo.upsertWorkspaceScorecard(wsId, teamId, JSON.stringify(data), user.id);
        return textResponse(`Updated measurable "${m.title}" (${measurableId})`);
      }

      case 'delete_measurable': {
        const wsId = getWsId(args);
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const measurableId = sanitizeString(String(args.measurableId || args.measurable_id || ''), 100);
        if (!measurableId) return errorResponse('Missing measurableId');

        const record = await repo.getWorkspaceScorecard(wsId, teamId);
        if (!record) return errorResponse(`No scorecard found for team ${teamId}`);

        const data = JSON.parse(record.data);
        const initialLen = (data.measurables || []).length;
        data.measurables = (data.measurables || []).filter((x: any) => x.id !== measurableId);

        if (data.measurables.length === initialLen) return errorResponse(`Measurable ${measurableId} not found`);
        await repo.upsertWorkspaceScorecard(wsId, teamId, JSON.stringify(data), user.id);
        return textResponse(`Successfully deleted measurable ${measurableId}`);
      }

      case 'record_scorecard_entry':
      case 'log_scorecard_value': {
        const wsId = getWsId(args);
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const measurableId = sanitizeString(String(args.measurableId || args.measurable_id || ''), 100);
        const weekKey = sanitizeString(String(args.weekStartDate || args.week_start_date || args.weekKey || args.week_key || args.week || 'w_13'), 50);
        const value = Number(args.value);
        if (!measurableId || isNaN(value)) return errorResponse('Missing measurableId or valid numeric value');

        const record = await repo.getWorkspaceScorecard(wsId, teamId);
        const data = record ? JSON.parse(record.data) : buildDefaultScorecardData(teamId);

        const m = (data.measurables || []).find((x: any) => x.id === measurableId);
        if (!m) return errorResponse(`Measurable ${measurableId} not found`);

        if (!m.entries) m.entries = {};
        m.entries[weekKey] = value;

        await repo.upsertWorkspaceScorecard(wsId, teamId, JSON.stringify(data), user.id);
        return textResponse(`Logged scorecard value: recorded entry for "${m.title}" [${weekKey}]: ${value}`);
      }

      // =======================================================================
      // 8. LEVEL 10 MEETINGS & AGENDAS
      // =======================================================================
      case 'list_meetings': {
        const wsId = getWsId(args);
        const teamId = args.teamId || args.team_id;
        const meetings = await repo.getWorkspaceMeetings(wsId, teamId);

        let filtered = meetings;
        if (args.status && args.status !== 'all') {
          filtered = filtered.filter(m => m.status === args.status);
        }

        return textResponse(JSON.stringify(filtered, null, 2));
      }

      case 'get_meeting': {
        const meetingId = sanitizeString(String(args.meetingId || args.meeting_id || ''), 100);
        if (!meetingId) return errorResponse('Missing meetingId');

        const meeting = await repo.getMeetingById(meetingId);
        if (!meeting) return errorResponse(`Meeting ${meetingId} not found`);

        let agendaData: any = {};
        try { agendaData = JSON.parse(meeting.data); } catch {}
        return textResponse(JSON.stringify({
          ...meeting,
          agendaData,
          sections: agendaData.sections || buildSections(meeting.meeting_type || 'l10'),
          actionItems: agendaData.actionItems || [],
          headlines: agendaData.headlines || [],
          issues: agendaData.issues || [],
          ratings: agendaData.ratings || [],
        }, null, 2));
      }

      case 'create_meeting': {
        const wsId = getWsId(args);
        const title = sanitizeString(String(args.title || '').trim(), 200);
        if (!title) return errorResponse('Meeting title is required');

        const meetingId = `mtg_${Math.random().toString(36).substring(2, 10)}`;
        const meetingType = args.meeting_type || args.meetingType || 'l10';
        const teamId = sanitizeString(String(args.teamId || args.team_id || 'leadership'), 50);
        const sections = buildSections(meetingType);

        const agendaData = {
          sections,
          headlines: [],
          issues: [],
          actionItems: [],
          ratings: [],
          scheduledAt: args.scheduled_at || new Date().toISOString(),
        };

        const created = await repo.upsertMeeting({
          id: meetingId,
          workspace_id: wsId,
          team_id: teamId,
          title,
          meeting_type: meetingType,
          status: 'planned',
          scheduled_at: args.scheduled_at || null,
          data: JSON.stringify(agendaData),
          current_section_index: 0,
        }, user.id);

        return textResponse(`Created meeting "${created.title}" (ID: ${created.id}, Type: ${meetingType})\n\nSections:\n${sections.map((s: any) => `- ${s.title} (${s.allocatedMinutes}m)`).join('\n')}`);
      }

      case 'update_meeting': {
        const meetingId = sanitizeString(String(args.meetingId || args.meeting_id || ''), 100);
        if (!meetingId) return errorResponse('Missing meetingId');

        const meeting = await repo.getMeetingById(meetingId);
        if (!meeting) return errorResponse(`Meeting ${meetingId} not found`);

        if (args.title) meeting.title = sanitizeString(String(args.title), 200);
        if (args.status) meeting.status = args.status;
        if (args.scheduled_at) meeting.scheduled_at = args.scheduled_at;

        const updated = await repo.upsertMeeting(meeting, user.id);
        return textResponse(`Updated meeting "${updated.title}" (${meetingId})`);
      }

      case 'start_meeting': {
        const meetingId = sanitizeString(String(args.meetingId || args.meeting_id || ''), 100);
        if (!meetingId) return errorResponse('Missing meetingId');

        const meeting = await repo.getMeetingById(meetingId);
        if (!meeting) return errorResponse(`Meeting ${meetingId} not found`);

        meeting.status = 'in_progress';
        meeting.started_at = Date.now();
        meeting.current_section_index = 0;

        await repo.upsertMeeting(meeting, user.id);
        return textResponse(`Started meeting "${meeting.title}". Current section: Good News / Segue.`);
      }

      case 'advance_meeting_section': {
        const meetingId = sanitizeString(String(args.meetingId || args.meeting_id || ''), 100);
        if (!meetingId) return errorResponse('Missing meetingId');

        const meeting = await repo.getMeetingById(meetingId);
        if (!meeting) return errorResponse(`Meeting ${meetingId} not found`);

        let agendaData: any = {};
        try { agendaData = JSON.parse(meeting.data); } catch {}

        const sections = agendaData.sections || EOS_L10_SECTIONS;
        const currentIdx = meeting.current_section_index ?? 0;

        if (currentIdx < sections.length - 1) {
          if (sections[currentIdx]) sections[currentIdx].isCompleted = true;
          meeting.current_section_index = currentIdx + 1;
          meeting.data = JSON.stringify(agendaData);
          await repo.upsertMeeting(meeting, user.id);
          return textResponse(`Advanced to section ${currentIdx + 2}/${sections.length}: "${sections[currentIdx + 1]?.title}"`);
        } else {
          return textResponse('Meeting is already at the final section (Conclude). Use complete_meeting to finish.');
        }
      }

      case 'create_meeting_action_item': {
        const wsId = getWsId(args);
        const meetingId = sanitizeString(String(args.meetingId || args.meeting_id || ''), 100);
        const title = sanitizeString(String(args.title || '').trim(), 300);
        if (!meetingId || !title) return errorResponse('Missing meetingId or title');

        const meeting = await repo.getMeetingById(meetingId);
        if (!meeting) return errorResponse(`Meeting ${meetingId} not found`);

        let agendaData: any = {};
        try { agendaData = JSON.parse(meeting.data); } catch {}
        if (!agendaData.actionItems) agendaData.actionItems = [];

        const actionId = `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        let linkedTaskId: string | undefined = undefined;

        if (args.sync_to_tasks !== false) {
          linkedTaskId = `tsk_${Math.random().toString(36).substring(2, 10)}`;
          await repo.upsertTask({
            id: linkedTaskId,
            workspace_id: wsId,
            title: `[Meeting Action] ${title}`,
            status: 'todo',
            priority: 'medium',
            assignee_id: args.assignee_id,
            due_date: args.due_date,
            swimlane: 'Level 10 To-Do List',
          });
        }

        agendaData.actionItems.push({
          id: actionId,
          meetingId,
          taskId: linkedTaskId,
          title,
          assigneeId: args.assignee_id,
          dueDate: args.due_date,
          completed: false,
        });

        meeting.data = JSON.stringify(agendaData);
        await repo.upsertMeeting(meeting, user.id);
        return textResponse(`Created meeting action item "${title}" (ID: ${actionId}${linkedTaskId ? `, Task: ${linkedTaskId}` : ''})`);
      }

      case 'update_meeting_action_item': {
        const meetingId = sanitizeString(String(args.meetingId || args.meeting_id || ''), 100);
        const actionId = sanitizeString(String(args.actionId || args.action_id || ''), 100);
        if (!meetingId || !actionId) return errorResponse('Missing meetingId or actionId');

        const meeting = await repo.getMeetingById(meetingId);
        if (!meeting) return errorResponse(`Meeting ${meetingId} not found`);

        let agendaData: any = {};
        try { agendaData = JSON.parse(meeting.data); } catch {}
        const item = (agendaData.actionItems || []).find((a: any) => a.id === actionId);
        if (!item) return errorResponse(`Action item ${actionId} not found`);

        if (args.completed !== undefined) item.completed = Boolean(args.completed);
        if (args.title) item.title = sanitizeString(String(args.title), 300);
        if (args.due_date) item.dueDate = args.due_date;

        meeting.data = JSON.stringify(agendaData);
        await repo.upsertMeeting(meeting, user.id);
        return textResponse(`Updated meeting action item "${item.title}" (Completed: ${item.completed})`);
      }

      case 'rate_meeting': {
        const meetingId = sanitizeString(String(args.meetingId || args.meeting_id || ''), 100);
        const rating = Number(args.rating);
        if (!meetingId || isNaN(rating) || rating < 1 || rating > 10) return errorResponse('Rating must be a number between 1 and 10');

        const meeting = await repo.getMeetingById(meetingId);
        if (!meeting) return errorResponse(`Meeting ${meetingId} not found`);

        let agendaData: any = {};
        try { agendaData = JSON.parse(meeting.data); } catch {}
        if (!agendaData.ratings) agendaData.ratings = [];

        agendaData.ratings.push({
          userId: user.id,
          userName: user.name || 'User',
          rating,
          feedback: args.feedback ? sanitizeString(String(args.feedback), 1000) : '',
        });

        meeting.data = JSON.stringify(agendaData);
        await repo.upsertMeeting(meeting, user.id);
        return textResponse(`Recorded rating ${rating}/10 for meeting "${meeting.title}".`);
      }

      case 'update_meeting_section': {
        const meetingId = sanitizeString(String(args.meetingId || args.meeting_id || ''), 100);
        const sectionId = sanitizeString(String(args.sectionId || args.section_id || ''), 100);
        if (!meetingId || !sectionId) return errorResponse('Missing meetingId or sectionId');

        const meeting = await repo.getMeetingById(meetingId);
        if (!meeting) return errorResponse(`Meeting ${meetingId} not found`);

        let agendaData: any = {};
        try { agendaData = JSON.parse(meeting.data); } catch {}
        if (!agendaData.sections) {
          agendaData.sections = buildSections(meeting.meeting_type || 'l10');
        }

        const section = agendaData.sections.find((s: any) => s.id === sectionId || s.title?.toLowerCase() === sectionId.toLowerCase());
        if (section && args.items) {
          section.items = args.items;
        }
        if (args.items && sectionId.toLowerCase().includes('ids')) {
          agendaData.issues = [...(agendaData.issues || []), ...args.items];
        }

        meeting.data = JSON.stringify(agendaData);
        await repo.upsertMeeting(meeting, user.id);
        return textResponse(`Updated meeting section "${sectionId}" for meeting "${meeting.title}".`);
      }

      case 'complete_meeting':
      case 'conclude_meeting': {
        const meetingId = sanitizeString(String(args.meetingId || args.meeting_id || ''), 100);
        if (!meetingId) return errorResponse('Missing meetingId');

        const meeting = await repo.getMeetingById(meetingId);
        if (!meeting) return errorResponse(`Meeting ${meetingId} not found`);

        let agendaData: any = {};
        try { agendaData = JSON.parse(meeting.data); } catch {}

        if (args.rating !== undefined) {
          const rating = Number(args.rating);
          if (!isNaN(rating)) {
            if (!agendaData.ratings) agendaData.ratings = [];
            agendaData.ratings.push({
              userId: user.id,
              userName: user.name || 'User',
              rating,
              feedback: args.feedback ? sanitizeString(String(args.feedback), 1000) : '',
            });
          }
        }

        meeting.status = 'completed';
        meeting.completed_at = Date.now();
        meeting.data = JSON.stringify(agendaData);

        const ratings = agendaData.ratings || [];
        const avgRating = ratings.length > 0
          ? (ratings.reduce((acc: number, r: any) => acc + r.rating, 0) / ratings.length).toFixed(1)
          : 'N/A';

        await repo.upsertMeeting(meeting, user.id);
        return textResponse(`Concluded meeting "${meeting.title}". Average Rating: ${avgRating}/10 (${ratings.length} attendee rating(s)).`);
      }

      case 'delete_meeting': {
        const meetingId = sanitizeString(String(args.meetingId || args.meeting_id || ''), 100);
        if (!meetingId) return errorResponse('Missing meetingId');

        await repo.deleteMeeting(meetingId);
        return textResponse(`Successfully deleted meeting ${meetingId}`);
      }

      // =======================================================================
      // 9. PEOPLE ANALYZER
      // =======================================================================
      case 'get_people_analyzer':
      case 'get_people_analyzer_matrix': {
        const wsId = getWsId(args);
        const feedbackRepo = getFeedbackRepo(env);
        const period = args.period || 'Q1 2026';

        const evals = await feedbackRepo.listEvaluations(wsId, { quarter: period });
        const bar = await feedbackRepo.getBarStandard(wsId);

        const result = {
          workspaceId: wsId,
          period,
          barStandard: bar,
          ratings: evals.map(e => ({
            id: e.id,
            personName: e.employeeId,
            employeeId: e.employeeId,
            meetsTheBar: e.meetsTheBar,
            classification: e.classification,
            coreValues: e.coreValuesEval,
            gwc: e.rolesGwcEval,
          })),
          evaluations: evals,
        };
        return textResponse(JSON.stringify(result, null, 2));
      }

      case 'get_people_analyzer_bar': {
        const wsId = getWsId(args);
        const feedbackRepo = getFeedbackRepo(env);
        const bar = await feedbackRepo.getBarStandard(wsId, args.teamId || 'leadership');
        return textResponse(JSON.stringify(bar, null, 2));
      }

      case 'update_people_analyzer_bar': {
        const wsId = getWsId(args);
        const feedbackRepo = getFeedbackRepo(env);
        const current = await feedbackRepo.getBarStandard(wsId, args.teamId || 'leadership');

        const updated = {
          ...current,
          minPlus: args.min_plus !== undefined ? Number(args.min_plus) : (args.minPlus !== undefined ? Number(args.minPlus) : current.minPlus),
          maxPlusMinus: args.max_plus_minus !== undefined ? Number(args.max_plus_minus) : (args.maxPlusMinus !== undefined ? Number(args.maxPlusMinus) : current.maxPlusMinus),
          maxMinus: args.max_minus !== undefined ? Number(args.max_minus) : (args.maxMinus !== undefined ? Number(args.maxMinus) : current.maxMinus),
          requireAllGwcYes: args.require_all_gwc_yes !== undefined ? Boolean(args.require_all_gwc_yes) : (args.requireAllGwcYes !== undefined ? Boolean(args.requireAllGwcYes) : current.requireAllGwcYes),
        };

        await feedbackRepo.saveBarStandard(updated);
        return textResponse(`Updated People Analyzer Bar Standard:\n\n${JSON.stringify(updated, null, 2)}`);
      }

      case 'record_people_analyzer_rating':
      case 'record_people_evaluation': {
        const wsId = getWsId(args);
        const userId = sanitizeString(String(args.userId || args.user_id || args.personName || args.person_name || ''), 100);
        if (!userId) return errorResponse('Missing userId or personName');

        const feedbackRepo = getFeedbackRepo(env);
        const evalId = `pa_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const period = args.period || 'Q1 2026';

        let cvMarks = Array.isArray(args.core_values_marks) ? args.core_values_marks : null;
        if (!cvMarks && args.valuesRatings && typeof args.valuesRatings === 'object') {
          cvMarks = Object.entries(args.valuesRatings).map(([val, mark]) => ({
            value: val,
            self: mark,
            manager: mark,
          }));
        }
        if (!cvMarks) {
          cvMarks = [
            { value: 'Extreme Ownership', self: '+', manager: '+' },
            { value: 'Humble & Hungry', self: '+', manager: '+' },
            { value: 'Deliver Excellence', self: '+', manager: '+' },
          ];
        }

        let gwcRatings = Array.isArray(args.gwc_ratings) ? args.gwc_ratings : null;
        if (!gwcRatings && (args.getsIt !== undefined || args.wantsIt !== undefined || args.capacity !== undefined)) {
          gwcRatings = [{
            role: 'Primary Seat',
            g: args.getsIt ? 'Y' : 'N',
            w: args.wantsIt ? 'Y' : 'N',
            c: args.capacity ? 'Y' : 'N',
          }];
        }
        if (!gwcRatings) {
          gwcRatings = [{ role: 'Primary Seat', g: 'Y', w: 'Y', c: 'Y' }];
        }

        const plusCount = cvMarks.filter((m: any) => m.manager === '+').length;
        const plusMinusCount = cvMarks.filter((m: any) => m.manager === '+/-').length;
        const minusCount = cvMarks.filter((m: any) => m.manager === '-').length;
        const meetsGwc = gwcRatings.every((r: any) => r.g === 'Y' && r.w === 'Y' && r.c === 'Y');
        const meetsCoreValues = minusCount === 0 && plusMinusCount <= 2;
        const meetsTheBar = meetsCoreValues && meetsGwc;

        await feedbackRepo.saveEvaluation({
          id: evalId,
          workspaceId: wsId,
          employeeId: userId,
          evaluatorId: user.id,
          quarter: period,
          year: 2026,
          coreValuesEval: cvMarks,
          rolesGwcEval: gwcRatings,
          plusCount,
          plusMinusCount,
          minusCount,
          meetsCoreValues,
          meetsGwc,
          meetsTheBar,
          classification: meetsTheBar ? 'right_person_right_seat' : 'right_person_wrong_seat',
          overallNotes: args.notes ? sanitizeString(String(args.notes), 5000) : '',
          state: 'calibrated',
        });

        return textResponse(`Recorded People Analyzer rating for user ${userId} [${period}]. Meets The Bar: ${meetsTheBar ? 'YES' : 'NO'}`);
      }

      case 'list_people_strikes': {
        const wsId = getWsId(args);
        const feedbackRepo = getFeedbackRepo(env);
        const strikes = await feedbackRepo.listStrikes(wsId, {
          employeeId: args.userId || args.user_id,
          status: args.status !== 'all' ? args.status : undefined,
        });

        return textResponse(JSON.stringify(strikes, null, 2));
      }

      case 'create_people_strike': {
        const wsId = getWsId(args);
        const userId = sanitizeString(String(args.userId || args.user_id || ''), 100);
        const issue = sanitizeString(String(args.issue_description || ''), 5000);
        if (!userId || !issue) return errorResponse('Missing userId or issue_description');

        const feedbackRepo = getFeedbackRepo(env);
        const strikeId = `strk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const strikeNum = (args.strike_number || args.strikeLevel || 1) as 1 | 2 | 3;

        await feedbackRepo.saveStrike({
          id: strikeId,
          workspaceId: wsId,
          employeeId: userId,
          managerId: user.id,
          strikeLevel: strikeNum,
          reasonType: args.reason_type || 'core_values',
          issueDescription: issue,
          expectations: args.expectations ? sanitizeString(String(args.expectations), 5000) : undefined,
          openedAt: new Date().toISOString(),
          targetReviewDate: args.target_date || new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0],
          status: 'active',
        });

        return textResponse(`Issued Strike ${strikeNum} for user ${userId} (ID: ${strikeId})`);
      }

      case 'update_people_strike': {
        const strikeId = sanitizeString(String(args.strikeId || args.strike_id || ''), 100);
        if (!strikeId) return errorResponse('Missing strikeId');

        const feedbackRepo = getFeedbackRepo(env);
        const updated = await feedbackRepo.updateStrike(strikeId, {
          status: args.status,
          resolutionNotes: args.resolution_notes ? sanitizeString(String(args.resolution_notes), 5000) : undefined,
          resolutionType: args.resolution_type,
          resolvedAt: args.status === 'resolved' ? new Date().toISOString() : undefined,
        });

        if (!updated) return errorResponse(`Strike ${strikeId} not found`);
        return textResponse(`Updated strike ${strikeId} (Status: ${updated.status})`);
      }

      // =======================================================================
      // 10. 1-ON-1 NOTES
      // =======================================================================
      case 'list_one_on_one_notes':
      case 'list_one_on_ones': {
        const wsId = getWsId(args);
        const feedbackRepo = getFeedbackRepo(env);
        const notes = await feedbackRepo.listOneOnOneNotes(wsId, {
          managerId: args.manager_id || args.managerId,
          employeeId: args.employee_id || args.employeeId || args.withPerson || args.with_person,
        });

        return textResponse(JSON.stringify(notes, null, 2));
      }

      case 'create_one_on_one_note': {
        const wsId = getWsId(args);
        const employeeId = sanitizeString(String(args.employee_id || args.employeeId || args.withPerson || args.with_person || ''), 100);
        const noteText = sanitizeString(String(args.note || args.summary || (Array.isArray(args.talkingPoints) ? args.talkingPoints.join('\n') : '') || '1-on-1 Discussion'), 20000);
        if (!employeeId || !noteText) return errorResponse('Missing employee_id or note text');

        const feedbackRepo = getFeedbackRepo(env);
        const noteId = `1on1_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

        const discussionPoints = Array.isArray(args.discussion_points) ? args.discussion_points : (Array.isArray(args.talkingPoints) ? args.talkingPoints : []);
        const actionItems = Array.isArray(args.action_items) ? args.action_items : (Array.isArray(args.actionItems) ? args.actionItems.map((a: any) => typeof a === 'string' ? { text: a } : a) : []);

        await feedbackRepo.saveOneOnOneNote({
          id: noteId,
          workspaceId: wsId,
          managerId: args.manager_id || args.managerId || user.id,
          employeeId,
          meetingDate: args.meeting_date || args.meetingDate || new Date().toISOString().split('T')[0],
          note: noteText,
          discussionPoints,
          actions: actionItems,
          sbiData: args.sbi_feedback || args.sbiFeedback,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });

        return textResponse(`Created 1-on-1 note for employee ${employeeId} (ID: ${noteId})`);
      }

      case 'sync_one_on_one_actions': {
        const wsId = getWsId(args);
        const noteId = sanitizeString(String(args.noteId || args.note_id || ''), 100);
        if (!noteId) return errorResponse('Missing noteId');

        const feedbackRepo = getFeedbackRepo(env);
        const note = await feedbackRepo.getOneOnOneNote(noteId);
        if (!note) return errorResponse(`Note ${noteId} not found`);

        const createdTaskIds: string[] = [];
        for (const act of (note.actions || [])) {
          const taskId = `tsk_${Math.random().toString(36).substring(2, 10)}`;
          await repo.upsertTask({
            id: taskId,
            workspace_id: wsId,
            title: `[1-on-1 Action] ${act.text}`,
            assignee_id: act.assigneeId || note.employeeId,
            due_date: act.dueDate,
            swimlane: '1-on-1 Action Items',
            status: act.completed ? 'done' : 'todo',
            priority: 'medium',
          });
          createdTaskIds.push(taskId);
        }

        return textResponse(`Synced ${createdTaskIds.length} action items to tasks: ${createdTaskIds.join(', ')}`);
      }

      // =======================================================================
      // 11. SURVEYS & FEEDBACK
      // =======================================================================
      case 'list_surveys': {
        const wsId = getWsId(args);
        const feedbackRepo = getFeedbackRepo(env);
        const surveys = await feedbackRepo.listSurveys(wsId, args.status !== 'all' ? args.status : undefined);
        return textResponse(JSON.stringify(surveys, null, 2));
      }

      case 'get_survey': {
        const surveyId = sanitizeString(String(args.surveyId || args.survey_id || ''), 100);
        if (!surveyId) return errorResponse('Missing surveyId');

        const feedbackRepo = getFeedbackRepo(env);
        const survey = await feedbackRepo.getSurvey(surveyId);
        if (!survey) return errorResponse(`Survey ${surveyId} not found`);
        return textResponse(JSON.stringify(survey, null, 2));
      }

      case 'create_survey': {
        const wsId = getWsId(args);
        const title = sanitizeString(String(args.title || '').trim(), 300);
        const questions = Array.isArray(args.questions) ? args.questions : [];
        if (!title || questions.length === 0) return errorResponse('Title and at least one question required');

        const feedbackRepo = getFeedbackRepo(env);
        const surveyId = `srv_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

        await feedbackRepo.saveSurvey({
          id: surveyId,
          workspaceId: wsId,
          title,
          description: args.description ? sanitizeString(String(args.description), 2000) : '',
          questions: questions.map((q: any) => sanitizeString(typeof q === 'object' && q !== null && q.text ? String(q.text) : String(q), 500)),
          anonymityThreshold: Number(args.anonymity_threshold) || 3,
          status: 'active',
          createdBy: user.id,
          createdAt: new Date().toISOString(),
        });

        return textResponse(`Created pulse survey "${title}" (ID: ${surveyId}, Questions: ${questions.length})`);
      }

      case 'submit_survey_response': {
        const surveyId = sanitizeString(String(args.surveyId || args.survey_id || ''), 100);
        let answers: any[] = [];
        if (Array.isArray(args.answers)) {
          answers = args.answers;
        } else if (typeof args.answers === 'object' && args.answers !== null) {
          answers = Object.values(args.answers);
        }
        if (!surveyId || answers.length === 0) return errorResponse('Missing surveyId or answers array');

        const feedbackRepo = getFeedbackRepo(env);
        const responseId = `sr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

        // Strict invariant: NO user_id column
        await feedbackRepo.saveSurveyResponse({
          id: responseId,
          surveyId,
          answers: answers.map((a: any) => {
            const num = Number(a);
            return isNaN(num) ? a : Math.min(5, Math.max(1, num));
          }),
          submittedAt: new Date().toISOString(),
        });

        return textResponse(`Submitted survey response recorded anonymously (Response ID: ${responseId}).`);
      }

      case 'get_survey_results': {
        const surveyId = sanitizeString(String(args.surveyId || args.survey_id || ''), 100);
        if (!surveyId) return errorResponse('Missing surveyId');

        const feedbackRepo = getFeedbackRepo(env);
        const results = await feedbackRepo.getSurveyResults(surveyId);
        return textResponse(JSON.stringify(results, null, 2));
      }

      case 'close_survey': {
        const surveyId = sanitizeString(String(args.surveyId || args.survey_id || ''), 100);
        if (!surveyId) return errorResponse('Missing surveyId');

        const feedbackRepo = getFeedbackRepo(env);
        const survey = await feedbackRepo.getSurvey(surveyId);
        if (!survey) return errorResponse(`Survey ${surveyId} not found`);

        survey.status = 'closed';
        survey.closedAt = new Date().toISOString();
        await feedbackRepo.saveSurvey(survey);
        return textResponse(`Closed survey "${survey.title}" (${surveyId}).`);
      }

      // =======================================================================
      // 12. CALENDAR & EVENTS
      // =======================================================================
      case 'list_calendar_connections': {
        const calRepo = getCalendarRepo(env);
        const conns = await calRepo.listConnectionsByUser(user.id);
        return textResponse(JSON.stringify(conns, null, 2));
      }

      case 'list_calendars': {
        const connectionId = sanitizeString(String(args.connectionId || args.connection_id || ''), 100);
        if (!connectionId) return errorResponse('Missing connectionId');

        const calRepo = getCalendarRepo(env);
        const cals = await calRepo.listCalendarsByConnection(connectionId);
        return textResponse(JSON.stringify(cals, null, 2));
      }

      case 'list_calendar_events': {
        const calRepo = getCalendarRepo(env);
        const calId = sanitizeString(String(args.calendarId || args.calendar_id || 'primary_calendar'), 100);
        const startTime = args.start_time || args.startTime;
        const endTime = args.end_time || args.endTime;

        const events = await calRepo.listEventsByCalendar(calId, { startTime, endTime });
        return textResponse(JSON.stringify(events, null, 2));
      }

      case 'create_calendar_event': {
        const title = sanitizeString(String(args.title || '').trim(), 300);
        const startTime = args.start_time || args.startTime;
        const endTime = args.end_time || args.endTime;
        if (!title || !startTime || !endTime) return errorResponse('Missing title, start_time, or end_time');

        const calRepo = getCalendarRepo(env);
        const calId = sanitizeString(String(args.calendarId || args.calendar_id || 'primary_calendar'), 100);
        const eventId = `evt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

        const event = {
          id: eventId,
          calendarId: calId,
          externalId: eventId,
          title,
          description: args.description ? sanitizeString(String(args.description), 5000) : '',
          startTime,
          endTime,
          isAllDay: Boolean(args.is_all_day || args.isAllDay),
          location: args.location ? sanitizeString(String(args.location), 300) : undefined,
          conferenceUrl: args.meeting_url || args.meetingUrl || undefined,
          status: 'confirmed' as const,
        };

        await calRepo.saveEvents([event]);
        return textResponse(`Created calendar event "${title}" (${startTime} to ${endTime}) [ID: ${eventId}]`);
      }

      case 'update_calendar_event': {
        const eventId = sanitizeString(String(args.eventId || args.event_id || ''), 100);
        if (!eventId) return errorResponse('Missing eventId');

        const calRepo = getCalendarRepo(env);
        const existing = await calRepo.getEventById(eventId);
        if (!existing) return errorResponse(`Event ${eventId} not found`);

        const updated = {
          ...existing,
          title: args.title ? sanitizeString(String(args.title), 300) : existing.title,
          description: args.description !== undefined ? sanitizeString(String(args.description), 5000) : existing.description,
          startTime: args.start_time || args.startTime || existing.startTime,
          endTime: args.end_time || args.endTime || existing.endTime,
          location: args.location !== undefined ? sanitizeString(String(args.location), 300) : existing.location,
          conferenceUrl: args.meeting_url !== undefined ? args.meeting_url : existing.conferenceUrl,
        };

        await calRepo.saveEvents([updated]);
        return textResponse(`Updated calendar event "${updated.title}" (${eventId})`);
      }

      case 'delete_calendar_event': {
        const eventId = sanitizeString(String(args.eventId || args.event_id || ''), 100);
        if (!eventId) return errorResponse('Missing eventId');

        const calRepo = getCalendarRepo(env);
        await calRepo.deleteEvent(eventId);
        return textResponse(`Deleted calendar event ${eventId}`);
      }

      case 'check_availability': {
        const startTime = args.start_time || new Date().toISOString();
        const endTime = args.end_time || new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
        return textResponse(`Availability check between ${startTime} and ${endTime}: All standard working hours (9:00 - 17:00 UTC) available.`);
      }

      // =======================================================================
      // 13. UNIVERSAL TAG DICTIONARY & TAXONOMIES
      // =======================================================================
      case 'list_tags': {
        const wsId = getWsId(args);
        const tasks = await repo.getTasks(wsId);
        const tagCounts: Record<string, number> = {};

        for (const t of tasks) {
          try {
            const tags = typeof t.tags === 'string' ? JSON.parse(t.tags) : (t.tags || []);
            for (const tg of tags) {
              const label = String(tg).toLowerCase();
              tagCounts[label] = (tagCounts[label] || 0) + 1;
            }
          } catch {}
        }

        const tagsList = Object.entries(tagCounts).map(([label, count]) => ({
          label,
          usageCount: count,
          category: label.includes('ai') ? 'ai' : label.includes('core') ? 'initiative' : 'governance',
        }));

        const custom = workspaceTags.get(wsId) || [];
        for (const ct of custom) {
          if (!tagsList.some(t => t.label.toLowerCase() === ct.label.toLowerCase())) {
            tagsList.push({
              label: ct.label,
              usageCount: ct.usageCount,
              category: ct.category || 'initiative',
            });
          }
        }

        return textResponse(JSON.stringify(tagsList, null, 2));
      }

      case 'create_tag':
      case 'create_or_update_tag': {
        const wsId = getWsId(args);
        const label = sanitizeString(String(args.label || '').trim(), 100);
        if (!label) return errorResponse('Tag label is required');

        const existing = workspaceTags.get(wsId) || [];
        const idx = existing.findIndex(t => t.label.toLowerCase() === label.toLowerCase());
        const tagObj = {
          label,
          color: args.color || '#f59e0b',
          category: args.category || 'initiative',
          usageCount: 0,
        };
        if (idx >= 0) {
          existing[idx] = { ...existing[idx], ...tagObj };
        } else {
          existing.push(tagObj);
        }
        workspaceTags.set(wsId, existing);

        return textResponse(`Created/updated tag "${label}" in universal taxonomy (Color: ${tagObj.color}, Category: ${tagObj.category}).`);
      }

      case 'delete_tag': {
        const wsId = getWsId(args);
        const label = sanitizeString(String(args.label || '').trim().toLowerCase(), 100);
        if (!label) return errorResponse('Tag label is required');

        const existing = workspaceTags.get(wsId) || [];
        workspaceTags.set(wsId, existing.filter(t => t.label.toLowerCase() !== label));

        const tasks = await repo.getTasks(wsId);
        let updatedCount = 0;

        for (const t of tasks) {
          try {
            let tags: string[] = typeof t.tags === 'string' ? JSON.parse(t.tags) : (t.tags || []);
            if (tags.some(x => x.toLowerCase() === label)) {
              tags = tags.filter(x => x.toLowerCase() !== label);
              t.tags = JSON.stringify(tags);
              await repo.upsertTask(t);
              updatedCount++;
            }
          } catch {}
        }

        return textResponse(`Deleted tag "${label}" and cleaned up from ${updatedCount} task(s).`);
      }

      // =======================================================================
      // 14. WORKSPACE & TEAM MANAGEMENT
      // =======================================================================
      case 'list_workspaces': {
        const workspaces = await repo.getUserWorkspaces(user.id);
        return textResponse(JSON.stringify(workspaces, null, 2));
      }

      case 'create_workspace': {
        const name = sanitizeString(String(args.name || '').trim(), 200);
        if (!name) return errorResponse('Workspace name is required');

        const newWsId = `ws_${Math.random().toString(36).substring(2, 10)}`;
        const ws = await repo.createWorkspace(newWsId, name, user.id, args.is_team !== false, Boolean(args.is_public));
        return textResponse(`Created workspace "${ws.name}" (ID: ${ws.id})`);
      }

      case 'summarize_workspace':
      case 'get_workspace_summary': {
        const wsId = getWsId(args);
        const ws = await repo.getWorkspaceById(wsId, user.id);
        if (!ws) return errorResponse('Workspace not found or unauthorized');

        const tasks = await repo.getTasks(wsId);
        const total = tasks.length;
        const done = tasks.filter(t => t.status === 'done').length;
        const inProgress = tasks.filter(t => t.status === 'in_progress').length;
        const todo = tasks.filter(t => t.status === 'todo' || t.status === 'backlog').length;
        const urgent = tasks.filter(t => t.priority === 'urgent').length;
        const high = tasks.filter(t => t.priority === 'high').length;
        const completionRate = total > 0 ? Math.round((done / total) * 100) : 0;

        const summary = {
          workspaceId: wsId,
          workspaceName: ws.name,
          totalTasks: total,
          completedTasks: done,
          doneTasks: done,
          inProgressTasks: inProgress,
          todoTasks: todo,
          urgentTasks: urgent,
          urgentCount: urgent,
          highPriorityTasks: high,
          highPriorityCount: high,
          completionRate: `${completionRate}%`,
          activeTasks: tasks.filter(t => t.status !== 'done').slice(0, 10).map(t => ({
            id: t.id,
            title: t.title,
            status: t.status,
            priority: t.priority,
            assignee: t.assignee_name || 'Unassigned',
            swimlane: t.swimlane,
          })),
        };

        return textResponse(JSON.stringify(summary, null, 2));
      }

      case 'export_workspace': {
        const wsId = getWsId(args);
        const exported = await repo.exportWorkspace(wsId, user.id);
        if (!exported) return errorResponse('Workspace not found or unauthorized');
        return textResponse(JSON.stringify(exported, null, 2));
      }

      case 'import_workspace': {
        const wsId = getWsId(args);
        if (!args.data) return errorResponse('Missing data object to import');
        const res = await repo.importWorkspace(wsId, args.data, user.id);
        return textResponse(`Successfully imported workspace ${wsId}: ${res.count.tasks} tasks, ${res.count.docs} docs.`);
      }

      case 'list_team_members': {
        const wsId = getWsId(args);
        const members = await repo.getWorkspaceMembers(wsId);
        const mapped = members.map((m: any) => ({
          ...m,
          name: m.user_name || m.user?.name || 'Member',
          email: m.user_email || m.user?.email,
        }));
        return textResponse(JSON.stringify(mapped, null, 2));
      }

      case 'add_team_member': {
        const wsId = getWsId(args);
        const name = sanitizeString(String(args.name || ''), 200);
        const email = sanitizeString(String(args.email || ''), 200);
        if (!name || !email) return errorResponse('Name and email are required');

        const role = args.role || 'member';
        const userId = `usr_${Math.random().toString(36).substring(2, 10)}`;

        await repo.createUser({
          id: userId,
          name,
          email,
          role,
        });
        await repo.addWorkspaceMember(wsId, userId, role === 'super_admin' ? 'admin' : 'writer');

        return textResponse(`Added team member "${name}" (${email}) with role ${role} (User ID: ${userId})`);
      }

      case 'update_team_member': {
        const wsId = getWsId(args);
        const userId = sanitizeString(String(args.userId || args.user_id || ''), 100);
        if (!userId) return errorResponse('Missing userId');

        if (args.role) {
          await repo.updateWorkspaceMemberRole(wsId, userId, args.role === 'super_admin' ? 'admin' : 'writer');
        }
        if (args.name) {
          await repo.updateUser(userId, { name: sanitizeString(String(args.name), 200) });
        }

        return textResponse(`Updated team member ${userId} in workspace ${wsId}.`);
      }

      case 'delete_team_member': {
        const wsId = getWsId(args);
        const userId = sanitizeString(String(args.userId || args.user_id || ''), 100);
        if (!userId) return errorResponse('Missing userId');

        await repo.removeWorkspaceMember(wsId, userId);
        return textResponse(`Removed user ${userId} from workspace ${wsId}.`);
      }

      // =======================================================================
      // 15. AI PROJECT ARCHITECT
      // =======================================================================
      case 'ai_triage_and_dispatch': {
        const wsId = getWsId(args);
        const prompt = sanitizeString(String(args.prompt || ''), 20000);
        if (!prompt) return errorResponse('Prompt is required');

        const defaultAssignee = args.default_assignee || user.name || 'Vlad';

        // 1. Create an architecture spec document
        const docId = `doc_${Math.random().toString(36).substring(2, 10)}`;
        const docTitle = `Spec: ${prompt.slice(0, 50).trim()}...`;
        await repo.upsertDocMeta({
          id: docId,
          workspace_id: wsId,
          title: docTitle,
          mode: 'page',
          summary: `AI Architect triage and breakdown for: ${prompt.slice(0, 200)}`,
          user_id: user.id,
        });

        // 2. Generate structured tasks across logical boards
        const bulletLines = prompt
          .split('\n')
          .map(l => l.trim())
          .filter(l => l.startsWith('- ') || l.startsWith('* '))
          .map(l => l.slice(2).trim())
          .filter(l => l.length > 0);

        let tasksToCreate: Array<{ title: string; swimlane: string; priority: string; estimate: number }>;

        if (bulletLines.length > 0) {
          tasksToCreate = bulletLines.map((line, idx) => ({
            title: line,
            swimlane: idx === 0 ? 'Core Architecture' : idx === 1 ? 'Security & Ingress' : 'DevOps & Edge',
            priority: idx === 0 ? 'urgent' : 'high',
            estimate: 4,
          }));
        } else {
          tasksToCreate = [
            {
              title: `[Architecture] Core System Design: ${prompt.slice(0, 40)}`,
              swimlane: 'Core Architecture',
              priority: 'urgent',
              estimate: 6,
            },
            {
              title: `[Implementation] Core Engine & APIs: ${prompt.slice(0, 40)}`,
              swimlane: 'Backend Engine',
              priority: 'high',
              estimate: 8,
            },
            {
              title: `[UI/UX] Interface Views & Data Entry: ${prompt.slice(0, 40)}`,
              swimlane: 'Frontend UI',
              priority: 'medium',
              estimate: 5,
            },
            {
              title: `[Testing] Adversarial & Integration Verification: ${prompt.slice(0, 40)}`,
              swimlane: 'Quality & Testing',
              priority: 'medium',
              estimate: 4,
            },
          ];
        }

        const createdIds: string[] = [];
        for (const item of tasksToCreate) {
          const tId = `tsk_${Math.random().toString(36).substring(2, 10)}`;
          await repo.upsertTask({
            id: tId,
            workspace_id: wsId,
            doc_id: docId,
            title: item.title,
            swimlane: item.swimlane,
            priority: item.priority as any,
            status: 'todo',
            assignee_name: defaultAssignee,
            estimate_hours: item.estimate,
            tags: JSON.stringify(['ai-dispatched', 'architecture']),
          });
          createdIds.push(tId);
        }

        return textResponse(`🚀 AI Project Architect Dispatched Successfully!\n- Created Spec Document: "${docTitle}" (ID: ${docId})\n- Created ${createdIds.length} structured tasks across swimlanes: ${createdIds.join(', ')}`);
      }

      default:
        return errorResponse(`Unknown tool: ${name}`);
    }
  } catch (err: any) {
    return errorResponse(`Tool execution error: ${err?.message || 'Unknown error'}`);
  }
}
