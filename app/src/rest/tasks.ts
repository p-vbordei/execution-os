import { Hono } from 'hono';
import type { Env, UserSession, TaskRecord } from '../types';
import { DbRepo } from '../db/repo';
import { sanitizeString, sanitizeHeaderValue, clampNumber, safeJsonStringify } from '../utils/security';
import { reorderTasksSchema } from './validation';

export const taskRouter = new Hono<{
  Bindings: Env;
  Variables: {
    user: UserSession;
    repo: DbRepo;
  };
}>();

// List all tasks in a workspace
taskRouter.get('/:workspaceId/tasks', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const tasks = await repo.getTasks(workspaceId);
  return c.json({ success: true, tasks });
});

// Default task dates helper: Always next day relative to creation date
function getDefaultTaskDatesBackend() {
  const tomorrowDate = new Date(Date.now() + 86400000);
  const tomorrowMonth = String(tomorrowDate.getUTCMonth() + 1).padStart(2, '0');
  const tomorrowDay = String(tomorrowDate.getUTCDate()).padStart(2, '0');
  const defaultTomorrowStr = `${tomorrowDate.getUTCFullYear()}-${tomorrowMonth}-${tomorrowDay}`;
  return { defaultTomorrowStr };
}

// Create or update a task
taskRouter.post('/:workspaceId/tasks', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};

  const rawTitle = typeof safeBody.title === 'string' ? safeBody.title.trim() : '';
  const title = sanitizeString(rawTitle, 500) || 'Untitled Task';

  const rawStatus = safeBody.status;
  const status = ['backlog', 'todo', 'in_progress', 'in_review', 'done'].includes(rawStatus)
    ? rawStatus
    : 'todo';

  const rawPriority = safeBody.priority;
  const priority = ['low', 'medium', 'high', 'urgent'].includes(rawPriority)
    ? rawPriority
    : 'low';

  const estimateHours = clampNumber(safeBody.estimate_hours, 0, 100000, 0);
  const position = clampNumber(safeBody.position, -1000000, 1000000, 0);

  const rawClientId = safeBody.id && typeof safeBody.id === 'string'
    ? sanitizeString(safeBody.id.replace(/[^a-zA-Z0-9_\-]/g, ''), 100)
    : '';
  if (rawClientId) {
    const duplicate = await repo.getTaskById(workspaceId, rawClientId);
    if (duplicate) {
      return c.json({ error: 'Task with this id already exists. Use PATCH to update it.', existingId: rawClientId }, 409);
    }
  }
  const taskId = rawClientId || `tsk_${Math.random().toString(36).substring(2, 10)}`;

  // Resolve assignee against the real user directory: explicit id wins, then
  // directory lookup by name, then the current user. Never invent ids from names.
  let resolvedAssigneeId: string | undefined;
  let resolvedAssigneeName: string | undefined;
  const explicitlyUnassigned = safeBody.assignee_name === null || safeBody.assignee_id === null;
  if (explicitlyUnassigned) {
    resolvedAssigneeId = undefined;
    resolvedAssigneeName = undefined;
  } else if (typeof safeBody.assignee_id === 'string' && safeBody.assignee_id) {
    resolvedAssigneeId = sanitizeString(safeBody.assignee_id, 100);
    resolvedAssigneeName = typeof safeBody.assignee_name === 'string'
      ? sanitizeString(safeBody.assignee_name, 100)
      : undefined;
    if (resolvedAssigneeName === undefined) {
      try {
        const dirUser = await repo.getUserById(resolvedAssigneeId);
        resolvedAssigneeName = dirUser?.name;
      } catch {}
    }
  } else if (typeof safeBody.assignee_name === 'string' && safeBody.assignee_name.trim()) {
    resolvedAssigneeName = sanitizeString(safeBody.assignee_name, 100);
    try {
      const dirUsers = await repo.listAllUsers();
      const match = dirUsers.find(u => u.name.toLowerCase() === resolvedAssigneeName!.toLowerCase());
      resolvedAssigneeId = match?.id;
    } catch {}
  }
  if (resolvedAssigneeId === undefined && !explicitlyUnassigned) {
    resolvedAssigneeId = user?.id !== 'usr_anonymous' ? user?.id : undefined;
    if (resolvedAssigneeName === undefined && resolvedAssigneeId !== undefined) {
      resolvedAssigneeName = user?.name;
    }
  }

  // Next-day 1-day duration defaults relative to creation date
  const { defaultTomorrowStr } = getDefaultTaskDatesBackend();

  const startDate = typeof safeBody.start_date === 'string'
    ? sanitizeString(safeBody.start_date, 50)
    : defaultTomorrowStr;
  const dueDate = typeof safeBody.due_date === 'string'
    ? sanitizeString(safeBody.due_date, 50)
    : (typeof safeBody.start_date === 'string' ? startDate : defaultTomorrowStr);

  const task: TaskRecord = {
    id: taskId,
    workspace_id: workspaceId,
    doc_id: typeof safeBody.doc_id === 'string'
      ? sanitizeString(safeBody.doc_id, 100)
      : (typeof safeBody.docId === 'string' ? sanitizeString(safeBody.docId, 100) : undefined),
    title,
    description: typeof safeBody.description === 'string' ? sanitizeString(safeBody.description, 20000) : '',
    status,
    priority,
    assignee_id: resolvedAssigneeId,
    assignee_name: resolvedAssigneeName,
    start_date: startDate,
    due_date: dueDate,
    swimlane: typeof safeBody.swimlane === 'string' ? sanitizeString(safeBody.swimlane, 200) : 'Core Engine & Isolates',
    color: typeof safeBody.color === 'string' ? sanitizeString(safeBody.color, 50) : '#3b82f6',
    color_mode: safeBody.color_mode === 'solid' || safeBody.color_mode === 'stripe' ? safeBody.color_mode : 'tint',
    depends_on: safeJsonStringify(safeBody.depends_on),
    tags: safeJsonStringify(safeBody.tags),
    estimate_hours: estimateHours,
    subtasks: safeJsonStringify(safeBody.subtasks),
    attachments: safeJsonStringify(safeBody.attachments),
    show_on_gantt: safeBody.show_on_gantt !== undefined ? (safeBody.show_on_gantt ? 1 : 0) : 1,
    position,
    created_at: typeof safeBody.created_at === 'string' ? sanitizeString(safeBody.created_at, 50) : new Date().toISOString(),
  };

  await repo.upsertTask(task);
  return c.json({ success: true, task });
});

// Update task status / position / fields
taskRouter.patch('/:workspaceId/tasks/:taskId', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const taskId = sanitizeString(c.req.param('taskId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};

  let existing = await repo.getTaskById(workspaceId, taskId);
  if (!existing && taskId.startsWith('tsk_rock_')) {
    const rockId = taskId.replace('tsk_rock_', '');
    let rock: any = null;
    try {
      const currentRecord = await repo.getWorkspaceRocks(workspaceId, 'leadership');
      if (currentRecord) {
        const rocksData = JSON.parse(currentRecord.data);
        rock = rocksData.rocks?.find((r: any) => r.id === rockId);
      }
    } catch {}

    existing = {
      id: taskId,
      workspace_id: workspaceId,
      title: rock?.title || 'Rock Task',
      description: rock?.description || '',
      status: 'in_progress',
      priority: 'medium',
      assignee_id: user?.id || 'usr_founder_vollko',
      assignee_name: rock?.ownerName || 'Vlad',
      due_date: rock?.dueDate || '2026-03-31',
      swimlane: 'Quarterly Rocks',
      tags: JSON.stringify(['Rock', 'eos-rock', rock?.quarter || 'Q1 2026']),
      subtasks: '[]',
      position: 0,
      created_at: new Date().toISOString()
    };
  }

  if (!existing) {
    return c.json({ error: 'Task not found' }, 404);
  }

  let resolvedAssigneeId = existing.assignee_id;
  let resolvedAssigneeName = existing.assignee_name;

  if (safeBody.assignee_id === null || safeBody.assignee_name === null) {
    resolvedAssigneeId = undefined;
    resolvedAssigneeName = undefined;
  } else if (safeBody.assignee_id !== undefined && safeBody.assignee_id) {
    resolvedAssigneeId = sanitizeString(String(safeBody.assignee_id), 100);
    if (safeBody.assignee_name !== undefined) {
      resolvedAssigneeName = safeBody.assignee_name ? sanitizeString(String(safeBody.assignee_name), 100) : undefined;
    } else {
      try {
        const dirUser = await repo.getUserById(resolvedAssigneeId);
        if (dirUser) resolvedAssigneeName = dirUser.name;
      } catch {}
    }
  } else if (safeBody.assignee_name !== undefined && safeBody.assignee_name) {
    resolvedAssigneeName = sanitizeString(String(safeBody.assignee_name), 100);
    try {
      const dirUsers = await repo.listAllUsers();
      const match = dirUsers.find(u => u.name.toLowerCase() === resolvedAssigneeName!.toLowerCase());
      if (match) resolvedAssigneeId = match.id;
      else if (user?.id && user.id !== 'usr_anonymous') resolvedAssigneeId = user.id;
    } catch {
      if (user?.id && user.id !== 'usr_anonymous') resolvedAssigneeId = user.id;
    }
  }

  const updated: TaskRecord = {
    ...existing,
    doc_id: (safeBody.doc_id !== undefined || safeBody.docId !== undefined)
      ? ((safeBody.doc_id || safeBody.docId) ? sanitizeString(String(safeBody.doc_id || safeBody.docId), 100) : undefined)
      : existing.doc_id,
    title: safeBody.title !== undefined ? sanitizeString(String(safeBody.title).trim(), 500) || 'Untitled Task' : existing.title,
    description: safeBody.description !== undefined ? sanitizeString(String(safeBody.description), 20000) : existing.description,
    status: safeBody.status !== undefined && ['backlog', 'todo', 'in_progress', 'in_review', 'done'].includes(safeBody.status)
      ? safeBody.status
      : existing.status,
    priority: safeBody.priority !== undefined && ['low', 'medium', 'high', 'urgent'].includes(safeBody.priority)
      ? safeBody.priority
      : existing.priority,
    assignee_id: resolvedAssigneeId,
    assignee_name: resolvedAssigneeName,
    start_date: safeBody.start_date !== undefined ? (safeBody.start_date ? sanitizeString(String(safeBody.start_date), 50) : undefined) : existing.start_date,
    due_date: safeBody.due_date !== undefined ? (safeBody.due_date ? sanitizeString(String(safeBody.due_date), 50) : undefined) : existing.due_date,
    swimlane: safeBody.swimlane !== undefined ? sanitizeString(String(safeBody.swimlane), 200) : (existing.swimlane || 'Core Engine & Isolates'),
    color: safeBody.color !== undefined ? sanitizeString(String(safeBody.color), 50) : (existing.color || '#3b82f6'),
    color_mode: safeBody.color_mode === 'solid' || safeBody.color_mode === 'stripe' ? safeBody.color_mode : (existing.color_mode || 'tint'),
    depends_on: safeBody.depends_on !== undefined ? safeJsonStringify(safeBody.depends_on) : existing.depends_on,
    tags: safeBody.tags !== undefined ? safeJsonStringify(safeBody.tags) : existing.tags,
    estimate_hours: safeBody.estimate_hours !== undefined
      ? clampNumber(safeBody.estimate_hours, 0, 100000, existing.estimate_hours || 0)
      : existing.estimate_hours,
    subtasks: safeBody.subtasks !== undefined ? safeJsonStringify(safeBody.subtasks) : existing.subtasks,
    attachments: safeBody.attachments !== undefined ? safeJsonStringify(safeBody.attachments) : existing.attachments,
    show_on_gantt: safeBody.show_on_gantt !== undefined ? (safeBody.show_on_gantt ? 1 : 0) : existing.show_on_gantt,
    position: safeBody.position !== undefined
      ? clampNumber(safeBody.position, -1000000, 1000000, existing.position || 0)
      : existing.position,
  };

  await repo.upsertTask(updated);

  // Reverse task synchronization hook: update meeting_action_items and meeting data
  if (safeBody.status !== undefined) {
    const isCompleted = updated.status === 'done' ? 1 : 0;
    const actionId = taskId.startsWith('tsk_mtg_') ? taskId.replace('tsk_mtg_', '') : taskId;

    if (c.env.DB) {
      try {
        await c.env.DB.prepare(
          "UPDATE meeting_action_items SET completed = ?, updated_at = datetime('now') WHERE task_id = ? OR id = ?"
        ).bind(isCompleted, taskId, actionId).run();
      } catch {
        // non-fatal
      }

      try {
        const { results } = await c.env.DB.prepare(
          'SELECT id, data FROM workspace_meetings WHERE data LIKE ?'
        ).bind(`%${actionId}%`).all<any>();

        for (const row of results || []) {
          try {
            const data = JSON.parse(row.data);
            if (Array.isArray(data.actionItems)) {
              let changed = false;
              for (const item of data.actionItems) {
                if (item.id === actionId) {
                  item.isCompleted = updated.status === 'done';
                  changed = true;
                }
              }
              if (changed) {
                data.updatedAt = Date.now();
                await c.env.DB.prepare(
                  "UPDATE workspace_meetings SET data = ?, updated_at = datetime('now') WHERE id = ?"
                ).bind(JSON.stringify(data), row.id).run();
              }
            }
          } catch {
            // ignore
          }
        }
      } catch {
        // non-fatal
      }
    }
  }

  // Reverse task synchronization hook: update workspace_rocks if this is a rock task
  if (taskId.startsWith('tsk_rock_')) {
    const rockId = taskId.replace('tsk_rock_', '');
    try {
      const teamId = 'leadership';
      const currentRecord = await repo.getWorkspaceRocks(workspaceId, teamId);
      if (currentRecord) {
        const rocksData = JSON.parse(currentRecord.data);
        const r = rocksData.rocks?.find((item: any) => item.id === rockId);
        if (r) {
          if (safeBody.title !== undefined) r.title = updated.title.replace(/^\[Rock\]\s*/, '');
          if (safeBody.description !== undefined) r.description = updated.description;
          if (safeBody.assignee_name !== undefined) r.ownerName = updated.assignee_name;
          if (safeBody.due_date !== undefined) r.dueDate = updated.due_date;
          if (safeBody.status !== undefined) {
            r.status = updated.status === 'done' ? 'complete' : (updated.status === 'todo' ? 'off_track' : 'on_track');
          }
          if (safeBody.subtasks !== undefined) {
            try {
              const parsedSt = typeof safeBody.subtasks === 'string' ? JSON.parse(safeBody.subtasks) : safeBody.subtasks;
              if (Array.isArray(parsedSt)) {
                r.milestones = parsedSt.map((st: any) => ({
                  id: st.id || `ms_${Date.now()}`,
                  title: st.title,
                  status: st.done ? 'completed' : 'pending',
                  dueDate: st.due_date || r.dueDate
                }));
              }
            } catch {}
          }
          await repo.upsertWorkspaceRocks(workspaceId, teamId, JSON.stringify(rocksData));
        }
      }
    } catch (syncErr) {
      console.warn('Failed to sync rock from task patch:', syncErr);
    }
  }

  return c.json({ success: true, task: updated });
});

// Delete task
taskRouter.delete('/:workspaceId/tasks/:taskId', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const taskId = sanitizeString(c.req.param('taskId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  let deleted = await repo.deleteTask(workspaceId, taskId);

  // If this is a rock task, also delete from workspace_rocks
  if (taskId.startsWith('tsk_rock_')) {
    const rockId = taskId.replace('tsk_rock_', '');
    try {
      const teamId = 'leadership';
      const currentRecord = await repo.getWorkspaceRocks(workspaceId, teamId);
      if (currentRecord) {
        const rocksData = JSON.parse(currentRecord.data);
        const originalLen = rocksData.rocks.length;
        rocksData.rocks = rocksData.rocks.filter((r: any) => r.id !== rockId);
        if (rocksData.rocks.length !== originalLen) {
          await repo.upsertWorkspaceRocks(workspaceId, teamId, JSON.stringify(rocksData));
          deleted = true;
        }
      }
    } catch (err) {
      console.warn('Failed to delete rock record:', err);
    }
  }

  if (!deleted) {
    return c.json({ error: 'Task not found' }, 404);
  }
  return c.json({ success: true });
});

// Get a single task by ID (with comments)
taskRouter.get('/:workspaceId/tasks/:taskId', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const taskId = sanitizeString(c.req.param('taskId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const task = await repo.getTaskById(workspaceId, taskId);
  if (!task) {
    return c.json({ error: 'Task not found' }, 404);
  }

  const comments = await repo.getTaskComments(workspaceId, taskId);
  return c.json({ success: true, task: { ...task, comments } });
});

// Get comments / mid-implementation activity trail for a task
taskRouter.get('/:workspaceId/tasks/:taskId/comments', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const taskId = sanitizeString(c.req.param('taskId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const task = await repo.getTaskById(workspaceId, taskId);
  if (!task) {
    return c.json({ error: 'Task not found' }, 404);
  }

  const comments = await repo.getTaskComments(workspaceId, taskId);
  return c.json({ success: true, comments });
});

// Post a comment or mid-implementation progress update on a task
taskRouter.post('/:workspaceId/tasks/:taskId/comments', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const taskId = sanitizeString(c.req.param('taskId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const task = await repo.getTaskById(workspaceId, taskId);
  if (!task) {
    return c.json({ error: 'Task not found' }, 404);
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};
  const rawContent = safeBody.content || safeBody.comment || safeBody.note || '';
  const content = sanitizeString(String(rawContent), 20000);
  if (!content) {
    return c.json({ error: 'Comment content is required' }, 400);
  }

  // Detect whether author is an AI agent
  const isAiAgent = Boolean(
    user?.role === 'ai_agent' ||
    user?.role === 'ai_assistant' ||
    user?.isAi ||
    safeBody.is_ai === true ||
    safeBody.is_ai === 1 ||
    (user?.id && (user.id.startsWith('agent_') || user.id.includes('agent')))
  );

  const rawCommentType = safeBody.comment_type || (safeBody.blocker ? 'blocker' : (safeBody.stage ? 'mid_implementation' : 'comment'));
  const commentType = ['comment', 'mid_implementation', 'status_change', 'subtask_update', 'blocker'].includes(rawCommentType)
    ? rawCommentType
    : (safeBody.blocker ? 'blocker' : (safeBody.stage ? 'mid_implementation' : 'comment'));

  const rawStage = safeBody.stage || (commentType === 'blocker' || safeBody.blocker ? 'blocked' : undefined);
  const stage = ['planning', 'implementation', 'testing', 'verification', 'completed', 'blocked'].includes(rawStage)
    ? rawStage
    : (commentType === 'blocker' ? 'blocked' : undefined);

  const authorName = sanitizeString(safeBody.user_name || safeBody.author || user?.name || (isAiAgent ? 'Antigravity AI' : 'User'), 100);
  const authorRole = sanitizeString(safeBody.user_role || user?.role || (isAiAgent ? 'ai_agent' : 'member'), 50);

  const comment = await repo.addTaskComment({
    workspace_id: workspaceId,
    task_id: taskId,
    user_id: user?.id !== 'usr_anonymous' ? user?.id : (safeBody.user_id || undefined),
    user_name: authorName,
    user_role: authorRole,
    user_avatar: user?.avatarUrl || safeBody.user_avatar,
    is_ai: isAiAgent,
    comment_type: commentType,
    stage: stage,
    content,
    metadata: safeBody.metadata
  });

  return c.json({ success: true, comment });
});

// Delete a task comment
taskRouter.delete('/:workspaceId/tasks/:taskId/comments/:commentId', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const taskId = sanitizeString(c.req.param('taskId'), 100);
  const commentId = sanitizeString(c.req.param('commentId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const deleted = await repo.deleteTaskComment(workspaceId, commentId);
  if (!deleted) {
    return c.json({ error: 'Comment not found' }, 404);
  }

  return c.json({ success: true });
});

// Bulk/Batch create or update tasks (bounded to max 500 items per call)
taskRouter.post('/:workspaceId/tasks/batch', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};
  const tasksInput: any[] = Array.isArray(safeBody.tasks) ? safeBody.tasks : [];
  if (tasksInput.length > 500) {
    return c.json({ error: 'Batch limit exceeded (maximum 500 tasks per batch)' }, 400);
  }

  const processedTasks: TaskRecord[] = [];
  const errors: Array<{ index: number; id?: string; error: string }> = [];
  const seenBatchIds = new Set<string>();
  const { defaultTomorrowStr } = getDefaultTaskDatesBackend();

  for (let index = 0; index < tasksInput.length; index++) {
    const item = tasksInput[index];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push({ index, error: 'Item must be a task object' });
      continue;
    }

    const rawTitle = typeof item.title === 'string' ? item.title.trim() : '';
    const title = sanitizeString(rawTitle, 500) || 'Untitled Task';

    const status = ['backlog', 'todo', 'in_progress', 'in_review', 'done'].includes(item.status)
      ? item.status
      : 'todo';

    const priority = ['low', 'medium', 'high', 'urgent'].includes(item.priority)
      ? item.priority
      : 'low';

    const rawItemId = item.id && typeof item.id === 'string'
      ? sanitizeString(item.id.replace(/[^a-zA-Z0-9_\-]/g, ''), 100)
      : '';
    const taskId = rawItemId || `tsk_${Math.random().toString(36).substring(2, 10)}`;

    if (seenBatchIds.has(taskId)) {
      errors.push({ index, id: taskId, error: 'Duplicate id within this batch' });
      continue;
    }
    seenBatchIds.add(taskId);

    if (rawItemId) {
      const duplicate = await repo.getTaskById(workspaceId, rawItemId);
      if (duplicate) {
        errors.push({ index, id: rawItemId, error: 'Task with this id already exists. Use PATCH to update it.' });
        continue;
      }
    }

    const defaultBatchStartDate = typeof item.start_date === 'string' ? sanitizeString(item.start_date, 50) : defaultTomorrowStr;
    const defaultBatchDueDate = typeof item.due_date === 'string' ? sanitizeString(item.due_date, 50) : (typeof item.start_date === 'string' ? defaultBatchStartDate : defaultTomorrowStr);
    const batchEstimateHours = clampNumber(item.estimate_hours, 0, 100000, 0);

    const task: TaskRecord = {
      id: taskId,
      workspace_id: workspaceId,
      doc_id: typeof item.doc_id === 'string' ? sanitizeString(item.doc_id, 100) : undefined,
      title,
      description: typeof item.description === 'string' ? sanitizeString(item.description, 20000) : '',
      status,
      priority,
      assignee_id: typeof item.assignee_id === 'string' ? sanitizeString(item.assignee_id, 100) : user?.id,
      assignee_name: typeof item.assignee_name === 'string' ? sanitizeString(item.assignee_name, 100) : user?.name,
      start_date: defaultBatchStartDate,
      due_date: defaultBatchDueDate,
      swimlane: typeof item.swimlane === 'string' ? sanitizeString(item.swimlane, 200) : 'ERP Rollout & Digitalization',
      color: typeof item.color === 'string' ? sanitizeString(item.color, 50) : '#3b82f6',
      color_mode: item.color_mode === 'solid' || item.color_mode === 'stripe' ? item.color_mode : 'tint',
      depends_on: safeJsonStringify(item.depends_on),
      tags: safeJsonStringify(item.tags),
      estimate_hours: batchEstimateHours,
      subtasks: safeJsonStringify(item.subtasks),
      attachments: safeJsonStringify(item.attachments),
      show_on_gantt: item.show_on_gantt !== undefined ? (item.show_on_gantt ? 1 : 0) : 1,
      position: clampNumber(item.position, -1000000, 1000000, 0),
      created_at: typeof item.created_at === 'string' ? sanitizeString(item.created_at, 50) : new Date().toISOString(),
    };
    await repo.upsertTask(task);
    processedTasks.push(task);
  }

  return c.json({ success: errors.length === 0, count: processedTasks.length, tasks: processedTasks, errors });
});

// Dedicated transactional reorder endpoint for drag-and-drop.
// Body: { orderedIds: string[] } and optional { status?: string } applied to a moved task.
// Positions are renormalized (index * 1024) in a single batch so lanes never keep duplicates.
taskRouter.post('/:workspaceId/tasks/reorder', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};
  const parsed = reorderTasksSchema.safeParse(safeBody);
  if (!parsed.success) {
    const isOrderedIdsErr = parsed.error.issues.some((i) => i.path.includes('orderedIds'));
    return c.json({
      error: isOrderedIdsErr
        ? 'orderedIds must be a non-empty array of task ids'
        : 'Invalid status value'
    }, 400);
  }

  const { orderedIds, status } = parsed.data;
  const moved = await repo.reorderTasks(workspaceId, orderedIds, status);
  return c.json({ success: true, count: moved });
});

// Workspace Summary & Executive Stats
taskRouter.get('/:workspaceId/summary', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  if (!user?.id) {
    return c.json({ error: 'Authentication required' }, 401);
  }
  const ws = await repo.getWorkspaceById(workspaceId, user.id);
  if (!ws) return c.json({ error: 'Workspace not found or unauthorized' }, 404);

  const tasks = await repo.getTasks(workspaceId);
  const total = tasks.length;
  const done = tasks.filter(t => t.status === 'done').length;
  const inProgress = tasks.filter(t => t.status === 'in_progress').length;
  const inReview = tasks.filter(t => t.status === 'in_review').length;
  const todo = tasks.filter(t => t.status === 'todo' || t.status === 'backlog').length;
  const urgent = tasks.filter(t => t.priority === 'urgent').length;
  const high = tasks.filter(t => t.priority === 'high').length;
  const totalHours = tasks.reduce((sum, t) => sum + (clampNumber(t.estimate_hours, 0, 100000, 0)), 0);

  return c.json({
    success: true,
    summary: {
      workspaceId,
      workspaceName: ws.name,
      totalTasks: total,
      completedTasks: done,
      inProgressTasks: inProgress,
      inReviewTasks: inReview,
      todoTasks: todo,
      urgentTasks: urgent,
      highPriorityTasks: high,
      totalEstimatedHours: totalHours,
      completionRate: total > 0 ? Math.round((done / total) * 100) : 0,
    }
  });
});

// Workspace Analytics & Workload Distribution
taskRouter.get('/:workspaceId/analytics', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  if (!user?.id) {
    return c.json({ error: 'Authentication required' }, 401);
  }
  const ws = await repo.getWorkspaceById(workspaceId, user.id);
  if (!ws) return c.json({ error: 'Workspace not found or unauthorized' }, 404);

  const tasks = await repo.getTasks(workspaceId);
  const byAssignee: Record<string, { total: number; done: number; in_progress: number; urgent: number }> = Object.create(null);
  const bySwimlane: Record<string, number> = Object.create(null);

  for (const t of tasks) {
    const rawName = t.assignee_name || 'Unassigned';
    const name = sanitizeString(rawName, 100) || 'Unassigned';
    if (!byAssignee[name]) {
      byAssignee[name] = { total: 0, done: 0, in_progress: 0, urgent: 0 };
    }
    byAssignee[name].total++;
    if (t.status === 'done') byAssignee[name].done++;
    if (t.status === 'in_progress') byAssignee[name].in_progress++;
    if (t.priority === 'urgent') byAssignee[name].urgent++;

    const rawLane = t.swimlane || 'General';
    const lane = sanitizeString(rawLane, 200) || 'General';
    bySwimlane[lane] = (bySwimlane[lane] || 0) + 1;
  }

  return c.json({
    success: true,
    analytics: {
      workspaceId,
      workloadByAssignee: { ...byAssignee },
      tasksBySwimlane: { ...bySwimlane },
      activeSprintTasks: tasks.filter(t => t.status !== 'done').length,
    }
  });
});

// List docs
taskRouter.get('/:workspaceId/docs', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const docs = await repo.getWorkspaceDocs(workspaceId);
  return c.json({ success: true, docs });
});

// Create/Update doc
taskRouter.post('/:workspaceId/docs', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};

  const docId = safeBody.id && typeof safeBody.id === 'string'
    ? sanitizeString(safeBody.id.replace(/[^a-zA-Z0-9_\-]/g, ''), 100) || `doc_${Math.random().toString(36).substring(2, 10)}`
    : `doc_${Math.random().toString(36).substring(2, 10)}`;

  const doc = await repo.upsertDocMeta({
    id: docId,
    workspace_id: workspaceId,
    title: typeof safeBody.title === 'string' ? sanitizeString(safeBody.title, 500) : 'Untitled Document',
    mode: safeBody.mode === 'edgeless' ? 'edgeless' : 'page',
    summary: typeof safeBody.summary === 'string' ? sanitizeString(safeBody.summary, 5000) : '',
    is_public: safeBody.is_public !== undefined ? (safeBody.is_public ? 1 : 0) : 0,
    user_id: user.id,
  });

  return c.json({ success: true, doc });
});

// Get single doc metadata & content
taskRouter.get('/:workspaceId/docs/:docId', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const docId = sanitizeString(c.req.param('docId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');
  const env = c.env;

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const doc = await repo.getDocMeta(workspaceId, docId);
  if (!doc) {
    return c.json({ error: 'Document not found' }, 404);
  }

  let content = '';
  if (env.WORKSPACE_SYNC) {
    try {
      const doId = env.WORKSPACE_SYNC.idFromName(workspaceId);
      const stub = env.WORKSPACE_SYNC.get(doId);
      const res = await (stub as any).fetch(new Request(`http://internal/doc-content?docId=${encodeURIComponent(docId)}`));
      if (res.ok) {
        const body: any = await res.json();
        content = body.text || '';
      }
    } catch (e) {}
  }

  return c.json({ success: true, doc: { ...doc, content } });
});

// Replace doc content (autosave target; content lives in the DO Yjs room)
taskRouter.put('/:workspaceId/docs/:docId/content', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const docId = sanitizeString(c.req.param('docId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');
  const env = c.env;

  if (!user?.id || user.id === 'usr_anonymous') {
    return c.json({ error: 'Authentication required' }, 401);
  }
  const ws = await repo.getWorkspaceById(workspaceId, user.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }
  const meta = await repo.getDocMeta(workspaceId, docId);
  if (!meta) {
    return c.json({ error: 'Document not found' }, 404);
  }

  let text = '';
  const contentType = c.req.header('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      const body = await c.req.json();
      text = typeof body?.text === 'string' ? body.text.slice(0, 500000) : (typeof body?.content === 'string' ? body.content.slice(0, 500000) : '');
    } catch {
      return c.json({ error: 'Invalid JSON request body' }, 400);
    }
  } else {
    try {
      const rawText = await c.req.text();
      text = typeof rawText === 'string' ? rawText.slice(0, 500000) : '';
    } catch {
      text = '';
    }
  }
  if (!env.WORKSPACE_SYNC) {
    return c.json({ error: 'Realtime sync unavailable' }, 503);
  }
  try {
    const doId = (env.WORKSPACE_SYNC as any).idFromName(workspaceId);
    const stub = (env.WORKSPACE_SYNC as any).get(doId);
    const res = await (stub as any).fetch(new Request('http://internal/set-doc-content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ docId, text }),
    }));
    if (!res.ok) {
      return c.json({ error: 'Content store rejected the update' }, 502);
    }
    return c.json({ success: true, docId });
  } catch (e) {
    return c.json({ error: 'Content store unreachable' }, 503);
  }
});

// Update doc metadata
taskRouter.patch('/:workspaceId/docs/:docId', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const docId = sanitizeString(c.req.param('docId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const existing = await repo.getDocMeta(workspaceId, docId);
  if (!existing) {
    return c.json({ error: 'Document not found' }, 404);
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};
  const updated = await repo.upsertDocMeta({
    id: docId,
    workspace_id: workspaceId,
    title: typeof safeBody.title === 'string' ? sanitizeString(safeBody.title, 500) : existing.title,
    mode: safeBody.mode === 'edgeless' || safeBody.mode === 'page' ? safeBody.mode : existing.mode,
    summary: typeof safeBody.summary === 'string' ? sanitizeString(safeBody.summary, 5000) : existing.summary,
    is_public: safeBody.is_public !== undefined ? (safeBody.is_public ? 1 : 0) : existing.is_public,
    user_id: user?.id,
  });

  return c.json({ success: true, doc: updated });
});

// Delete doc
taskRouter.delete('/:workspaceId/docs/:docId', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const docId = sanitizeString(c.req.param('docId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const deleted = await repo.deleteDocMeta(workspaceId, docId);
  return c.json({ success: deleted });
});

// Clear all tasks and comments from workspace (Super Admin only, moving from dev to production)
taskRouter.post('/:workspaceId/clear-all', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  if (!user || user.role !== 'super_admin') {
    return c.json({ error: 'Unauthorized: only super_admin can clear workspace data' }, 403);
  }

  const ws = await repo.getWorkspaceById(workspaceId, user.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  let body: any = {};
  try {
    body = await c.req.json();
  } catch {}
  const safeBody = (body && typeof body === 'object' && !Array.isArray(body)) ? body : {};
  const purgeUsers = safeBody.purge_users !== undefined ? Boolean(safeBody.purge_users) : false;

  await repo.clearWorkspaceData(workspaceId, purgeUsers);
  return c.json({
    success: true,
    message: purgeUsers
      ? 'All tasks, activity comments, and non-founder users cleared for production cutover.'
      : 'All tasks and activity comments in workspace successfully cleared for production.',
    workspaceId,
    purgedUsers: purgeUsers
  });
});

// Seed Enterprise Implementation Tasks
taskRouter.post('/:workspaceId/seed-enterprise', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const enterpriseTasks: TaskRecord[] = [
    {
      id: 'tsk_erp_mapping',
      workspace_id: workspaceId,
      doc_id: undefined,
      title: 'Map and standardize procurement flows & invoice approvals',
      description: 'Complete documentation of the invoice approval flow across Finance, Procurement and Management. Integration of SOP procedures and value thresholds.',
      status: 'in_progress',
      priority: 'high',
      assignee_id: 'usr_founder_vollko',
      assignee_name: 'Vlad',
      start_date: '2026-08-16',
      due_date: '2026-08-25',
      swimlane: '🏢 ERP Rollout & Digitalization',
      color: '#38bdf8',
      color_mode: 'tint',
      depends_on: JSON.stringify([{ taskId: 'tsk_gdpr_audit', type: 'SS', strictness: 'hard', lag: 2 }]),
      tags: JSON.stringify(['ERP Rollout', 'Automated Workflows']),
      estimate_hours: 24,
      subtasks: JSON.stringify([
        { id: 'st_1', title: 'Define approval matrix by value thresholds', done: true, show_on_timeline: true },
        { id: 'st_2', title: 'Configure digital forms and automated notifications', done: false, show_on_timeline: true },
        { id: 'st_3', title: 'Generate SOP compliance audit', done: false, show_on_timeline: true }
      ]),
      attachments: '[]',
      show_on_gantt: 1,
      position: 0,
      created_at: new Date('2026-08-16T09:00:00Z').toISOString()
    },
    {
      id: 'tsk_change_workshop',
      workspace_id: workspaceId,
      doc_id: undefined,
      title: 'Training workshops for Sales and HR departments',
      description: 'Hands-on sessions with team managers to adopt the new digital tools. Create quick guides in Document Mode and collect feedback.',
      status: 'todo',
      priority: 'urgent',
      assignee_id: 'usr_cofounder_vollko',
      assignee_name: 'Alice',
      start_date: '2026-08-20',
      due_date: '2026-08-28',
      swimlane: '👥 Change Management & Training',
      color: '#ec4899',
      color_mode: 'tint',
      depends_on: JSON.stringify([{ taskId: 'tsk_erp_mapping', type: 'FS', strictness: 'hard', lag: 0 }]),
      tags: JSON.stringify(['Team Training', 'Change Mgmt']),
      estimate_hours: 16,
      subtasks: JSON.stringify([
        { id: 'st_4', title: 'Build a visual guide in Document Mode', done: true, show_on_timeline: true },
        { id: 'st_5', title: 'Live Q&A session with pilot departments', done: false, show_on_timeline: true },
        { id: 'st_6', title: 'Feedback form and adoption rate assessment', done: false, show_on_timeline: true }
      ]),
      attachments: '[]',
      show_on_gantt: 1,
      position: 1,
      created_at: new Date('2026-08-17T10:00:00Z').toISOString()
    },
    {
      id: 'tsk_ai_synthesis',
      workspace_id: workspaceId,
      doc_id: undefined,
      title: 'Automated executive synthesis for the Board',
      description: 'Configure weekly KPI aggregation, highlight blockers and automatically send the report to Founders.',
      status: 'in_review',
      priority: 'medium',
      assignee_id: 'usr_founder_vollko',
      assignee_name: 'Vlad',
      start_date: '2026-08-17',
      due_date: '2026-08-23',
      swimlane: '🤖 AI Agents Implementation',
      color: '#eab308',
      color_mode: 'tint',
      depends_on: JSON.stringify([{ taskId: 'tsk_gdpr_audit', type: 'FS', strictness: 'soft', lag: 0 }]),
      tags: JSON.stringify(['Synthesis & KPI', 'Automated Workflows']),
      estimate_hours: 8,
      subtasks: JSON.stringify([
        { id: 'st_7', title: 'Automatically extract current week KPIs', done: true, show_on_timeline: true },
        { id: 'st_8', title: 'Validate strategic decisions', done: true, show_on_timeline: true },
        { id: 'st_9', title: 'Send synthesis to Stakeholders', done: false, show_on_timeline: true }
      ]),
      attachments: '[]',
      show_on_gantt: 1,
      position: 2,
      created_at: new Date('2026-08-17T14:00:00Z').toISOString()
    },
    {
      id: 'tsk_client_onboarding',
      workspace_id: workspaceId,
      doc_id: undefined,
      title: 'Self-service portal onboarding pilot for Tier 1 clients',
      description: 'Launch the dedicated portal for the first 3 corporate clients. Track response times and establish operational SLAs.',
      status: 'in_progress',
      priority: 'high',
      assignee_id: 'usr_cofounder_vollko',
      assignee_name: 'Alice',
      start_date: '2026-08-18',
      due_date: '2026-08-30',
      swimlane: '🚀 Client Onboarding',
      color: '#10b981',
      color_mode: 'tint',
      depends_on: JSON.stringify([{ taskId: 'tsk_gdpr_audit', type: 'FS', strictness: 'hard', lag: 0 }]),
      tags: JSON.stringify(['Client Onboarding', 'SLA']),
      estimate_hours: 32,
      subtasks: JSON.stringify([
        { id: 'st_10', title: 'Configure pilot accounts for the first 3 clients', done: true, show_on_timeline: true },
        { id: 'st_11', title: 'Monitor ticket response times', done: false, show_on_timeline: true },
        { id: 'st_12', title: 'Adjust procedure based on pilot feedback', done: false, show_on_timeline: true }
      ]),
      attachments: '[]',
      show_on_gantt: 1,
      position: 3,
      created_at: new Date('2026-08-18T08:30:00Z').toISOString()
    },
    {
      id: 'tsk_gdpr_audit',
      workspace_id: workspaceId,
      doc_id: undefined,
      title: 'GDPR risk assessment and data compliance on new flows',
      description: 'Complete audit of data flows between external forms and the internal database.',
      status: 'done',
      priority: 'urgent',
      assignee_id: 'usr_founder_vollko',
      assignee_name: 'Vlad',
      start_date: '2026-08-12',
      due_date: '2026-08-18',
      swimlane: '📋 Governance & SOP Compliance',
      color: '#a855f7',
      color_mode: 'tint',
      depends_on: '[]',
      tags: JSON.stringify(['SOP & GDPR Audit', 'Governance']),
      estimate_hours: 20,
      subtasks: JSON.stringify([
        { id: 'st_13', title: 'Audit confidential data access by role', done: true, show_on_timeline: true },
        { id: 'st_14', title: 'Sign data processing agreements with partners', done: true, show_on_timeline: true },
        { id: 'st_15', title: 'Validated final compliance report', done: true, show_on_timeline: true }
      ]),
      attachments: '[]',
      show_on_gantt: 1,
      position: 4,
      created_at: new Date('2026-08-12T11:00:00Z').toISOString()
    },
    {
      id: 'tsk_kpi_dashboard',
      workspace_id: workspaceId,
      doc_id: undefined,
      title: 'ROI and adoption monitoring dashboard per department',
      description: 'Track implementation speed and time saved through the new standardized procedures.',
      status: 'todo',
      priority: 'medium',
      assignee_id: 'usr_cofounder_vollko',
      assignee_name: 'Alice',
      start_date: '2026-08-22',
      due_date: '2026-09-05',
      swimlane: '🤖 AI Agents Implementation',
      color: '#06b6d4',
      color_mode: 'tint',
      depends_on: JSON.stringify([
        { taskId: 'tsk_ai_synthesis', type: 'FS', strictness: 'hard', lag: 0 },
        { taskId: 'tsk_change_workshop', type: 'SS', strictness: 'soft', lag: 2 }
      ]),
      tags: JSON.stringify(['Synthesis & KPI', 'ERP Rollout']),
      estimate_hours: 18,
      subtasks: JSON.stringify([
        { id: 'st_16', title: 'Connect form indicators and resolution times', done: false, show_on_timeline: true },
        { id: 'st_17', title: 'Generare grafic comparativ Before/After transformare', done: false, show_on_timeline: true }
      ]),
      attachments: '[]',
      show_on_gantt: 1,
      position: 5,
      created_at: new Date('2026-08-19T08:00:00Z').toISOString()
    }
  ];

  for (const t of enterpriseTasks) {
    await repo.upsertTask(t);
  }

  const tasks = await repo.getTasks(workspaceId);
  return c.json({ success: true, count: enterpriseTasks.length, tasks });
});

// GET /api/workspaces/:workspaceId/export - Export full JSON snapshot of workspace data
taskRouter.get('/:workspaceId/export', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const exportData = await repo.exportWorkspace(workspaceId, user?.id);
  if (!exportData) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  const safeFilename = sanitizeHeaderValue(`pmtool_export_${workspaceId.replace(/[^a-zA-Z0-9_\-]/g, '')}_${new Date().toISOString().split('T')[0]}.json`, 150);
  c.header('Content-Disposition', `attachment; filename="${safeFilename}"`);
  return c.json(exportData);
});

// POST /api/workspaces/:workspaceId/import - Import and restore workspace data snapshot
taskRouter.post('/:workspaceId/import', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or unauthorized' }, 404);
  }

  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const result = await repo.importWorkspace(workspaceId, body, user?.id);
  return c.json(result);
});


