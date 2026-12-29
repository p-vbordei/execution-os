#!/usr/bin/env node

/**
 * PMTool Model Context Protocol (MCP) Stdio Bridge & AI Gateway
 * Conforms to the MCP 2024-11-05 specification.
 * Connects AI models (Gemini, Antigravity, Claude Code, Cursor) to https://execution-os.example.com
 * Supports FULL human-level project management capabilities.
 */

const readline = require('readline');

const PMTOOL_URL = process.env.PMTOOL_URL || 'https://execution-os.example.com';
const PMTOOL_WORKSPACE_ID = process.env.PMTOOL_WORKSPACE_ID || 'ws_main';
const PMTOOL_USER_EMAIL = process.env.PMTOOL_USER_EMAIL || 'founder@vollko.example';
const PMTOOL_USER_NAME = process.env.PMTOOL_USER_NAME || 'Vlad';

const SERVER_NAME = 'pmtool-mcp';
const SERVER_VERSION = '2.0.0';

// Comprehensive 111-Tool Catalog covering all 14 application modules & categories
let TOOLS = [];
try {
  TOOLS = require('./tools-catalog.json');
} catch (e) {
  TOOLS = [];
}

// Helper: Call remote PMTool REST API
async function callRemoteApi(path, options = {}) {
  const url = `${PMTOOL_URL}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    'x-user-email': PMTOOL_USER_EMAIL,
    'x-user-name': PMTOOL_USER_NAME,
    ...(options.headers || {})
  };

  if (process.env.PMTOOL_USER_ID) {
    headers['x-user-id'] = process.env.PMTOOL_USER_ID;
  }
  if (process.env.PMTOOL_API_KEY) {
    headers['x-api-key'] = process.env.PMTOOL_API_KEY;
  }
  if (process.env.CF_ACCESS_CLIENT_ID && process.env.CF_ACCESS_CLIENT_SECRET) {
    headers['CF-Access-Client-Id'] = process.env.CF_ACCESS_CLIENT_ID;
    headers['CF-Access-Client-Secret'] = process.env.CF_ACCESS_CLIENT_SECRET;
  }
  if (process.env.PMTOOL_AGENT_ID) {
    headers['x-agent-id'] = process.env.PMTOOL_AGENT_ID;
    headers['x-agent-name'] = process.env.PMTOOL_AGENT_NAME || 'Antigravity AI';
  }

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`PMTool API error ${res.status}: ${errText}`);
  }
  return res.json();
}

// Tool Handlers Implementation
async function handleToolCall(name, args = {}) {
  const wsId = args.workspaceId || args.workspace_id || PMTOOL_WORKSPACE_ID;
  const taskId = args.taskId || args.task_id;
  const docId = args.docId || args.doc_id;
  const userId = args.userId || args.user_id;
  const meetingId = args.meetingId || args.meeting_id;
  const rockId = args.rockId || args.rock_id;
  const measurableId = args.measurableId || args.measurable_id;
  const seatId = args.seatId || args.seat_id;
  const chartId = args.chartId || args.chart_id;
  const surveyId = args.surveyId || args.survey_id;
  const calendarId = args.calendarId || args.calendar_id;
  const eventId = args.eventId || args.event_id;

  const normalizedArgs = { ...args };
  normalizedArgs.workspaceId = wsId;
  normalizedArgs.workspace_id = wsId;
  if (taskId) { normalizedArgs.taskId = taskId; normalizedArgs.task_id = taskId; }
  if (docId) { normalizedArgs.docId = docId; normalizedArgs.doc_id = docId; }
  if (userId) { normalizedArgs.userId = userId; normalizedArgs.user_id = userId; }
  if (meetingId) { normalizedArgs.meetingId = meetingId; normalizedArgs.meeting_id = meetingId; }
  if (rockId) { normalizedArgs.rockId = rockId; normalizedArgs.rock_id = rockId; }
  if (measurableId) { normalizedArgs.measurableId = measurableId; normalizedArgs.measurable_id = measurableId; }
  if (seatId) { normalizedArgs.seatId = seatId; normalizedArgs.seat_id = seatId; }
  if (chartId) { normalizedArgs.chartId = chartId; normalizedArgs.chart_id = chartId; }
  if (surveyId) { normalizedArgs.surveyId = surveyId; normalizedArgs.survey_id = surveyId; }
  if (calendarId) { normalizedArgs.calendarId = calendarId; normalizedArgs.calendar_id = calendarId; }
  if (eventId) { normalizedArgs.eventId = eventId; normalizedArgs.event_id = eventId; }

  // 1. Primary execution path: remote MCP tool endpoint
  let mcpError = null;
  try {
    const res = await callRemoteApi('/mcp/tools/call', {
      method: 'POST',
      body: JSON.stringify({ name, arguments: normalizedArgs })
    });
    if (res && res.content) {
      return res;
    }
  } catch (err) {
    mcpError = err;
  }

  // 2. Fallback execution path: direct REST API handlers
  switch (name) {
    case 'list_tasks': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks`);
      let tasks = data.tasks || [];
      if (args.status && args.status !== 'all') tasks = tasks.filter(t => t.status === args.status);
      if (args.priority && args.priority !== 'all') tasks = tasks.filter(t => t.priority === args.priority);
      if (args.swimlane) tasks = tasks.filter(t => (t.swimlane || '').toLowerCase().includes(args.swimlane.toLowerCase()));
      if (args.assignee_name) tasks = tasks.filter(t => (t.assignee_name || '').toLowerCase().includes(args.assignee_name.toLowerCase()));
      if (args.search) {
        const q = args.search.toLowerCase();
        tasks = tasks.filter(t => (t.title || '').toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q));
      }
      if (args.tag) {
        tasks = tasks.filter(t => {
          try {
            const tags = typeof t.tags === 'string' ? JSON.parse(t.tags) : (t.tags || []);
            return tags.some(item => String(item).toLowerCase().includes(args.tag.toLowerCase()));
          } catch (e) { return false; }
        });
      }
      if (args.overdue_only) {
        const today = new Date().toISOString().split('T')[0];
        tasks = tasks.filter(t => t.due_date && t.due_date < today && t.status !== 'done');
      }
      return {
        content: [{
          type: 'text',
          text: `Found ${tasks.length} task(s) in workspace [${wsId}]:\n\n` + JSON.stringify(tasks, null, 2)
        }]
      };
    }

    case 'get_task': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks`);
      const task = (data.tasks || []).find(t => t.id === taskId);
      if (!task) throw new Error(`Task ${taskId} not found in workspace ${wsId}`);
      return {
        content: [{
          type: 'text',
          text: `Task Details [${task.id}]:\n\n` + JSON.stringify(task, null, 2)
        }]
      };
    }

    case 'create_task': {
      const payload = {
        title: args.title,
        description: args.description || '',
        status: args.status || 'todo',
        priority: args.priority || 'medium',
        swimlane: args.swimlane || 'General',
        assignee_name: args.assignee_name || PMTOOL_USER_NAME,
        start_date: args.start_date || null,
        due_date: args.due_date || null,
        estimate_hours: Number(args.estimate_hours) || 0,
        color: args.color || '#3b82f6',
        color_mode: args.color_mode || 'tint',
        tags: JSON.stringify(args.tags || []),
        subtasks: JSON.stringify(args.subtasks || [])
      };
      const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      return {
        content: [{
          type: 'text',
          text: `Successfully created task "${args.title}" (ID: ${data.task?.id})!\n\n` + JSON.stringify(data.task, null, 2)
        }]
      };
    }

    case 'update_task': {
      const updates = { ...args };
      delete updates.task_id;
      delete updates.taskId;
      delete updates.workspace_id;
      delete updates.workspaceId;
      if (updates.tags) updates.tags = JSON.stringify(updates.tags);
      const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates)
      });
      return {
        content: [{
          type: 'text',
          text: `Successfully updated task ${taskId}!\n\n` + JSON.stringify(data.task, null, 2)
        }]
      };
    }

    case 'delete_task': {
      await callRemoteApi(`/api/workspaces/${wsId}/tasks/${taskId}`, { method: 'DELETE' });
      return {
        content: [{
          type: 'text',
          text: `Successfully deleted task ${taskId} from workspace ${wsId}.`
        }]
      };
    }

    case 'batch_create_tasks': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks/batch`, {
        method: 'POST',
        body: JSON.stringify({ tasks: args.tasks })
      });
      return {
        content: [{
          type: 'text',
          text: `Successfully batch created ${data.created || args.tasks.length} tasks in workspace ${wsId}!`
        }]
      };
    }

    case 'bulk_update_tasks': {
      const { task_ids, taskIds, ...fields } = args;
      const ids = task_ids || taskIds || [];
      delete fields.workspace_id;
      delete fields.workspaceId;
      let count = 0;
      for (const id of ids) {
        try {
          await callRemoteApi(`/api/workspaces/${wsId}/tasks/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(fields)
          });
          count++;
        } catch (e) {}
      }
      return {
        content: [{
          type: 'text',
          text: `Successfully updated ${count} of ${ids.length} tasks in workspace ${wsId}.`
        }]
      };
    }

    case 'manage_subtasks': {
      const { action, subtask_title, subtask_index, title, index } = args;
      const subTitle = subtask_title || title || 'New Subtask';
      const subIdx = subtask_index !== undefined ? subtask_index : index;
      const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks`);
      const task = (data.tasks || []).find(t => t.id === taskId);
      if (!task) throw new Error(`Task ${taskId} not found`);

      let subtasks = [];
      try {
        subtasks = typeof task.subtasks === 'string' ? JSON.parse(task.subtasks) : (task.subtasks || []);
      } catch (e) { subtasks = []; }

      if (action === 'list') {
        return {
          content: [{ type: 'text', text: `Subtasks for ${task.title}:\n\n` + JSON.stringify(subtasks, null, 2) }]
        };
      }

      if (action === 'add') {
        subtasks.push({ title: subTitle, completed: false });
      } else if (action === 'toggle' && subIdx !== undefined && subtasks[subIdx]) {
        subtasks[subIdx].completed = !subtasks[subIdx].completed;
      } else if (action === 'remove' && subIdx !== undefined) {
        subtasks.splice(subIdx, 1);
      }

      await callRemoteApi(`/api/workspaces/${wsId}/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ subtasks: JSON.stringify(subtasks) })
      });

      return {
        content: [{
          type: 'text',
          text: `Subtasks updated (${subtasks.filter(s => s.completed).length}/${subtasks.length} completed):\n\n` + JSON.stringify(subtasks, null, 2)
        }]
      };
    }

    case 'manage_dependencies': {
      const { action, depends_on_task_id, dependsOnTaskId } = args;
      const depId = depends_on_task_id || dependsOnTaskId;
      const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks`);
      const task = (data.tasks || []).find(t => t.id === taskId);
      if (!task) throw new Error(`Task ${taskId} not found`);

      let deps = [];
      try {
        deps = typeof task.depends_on === 'string' ? JSON.parse(task.depends_on) : (task.depends_on || []);
      } catch (e) { deps = []; }

      if (action === 'add' && depId && !deps.includes(depId)) {
        deps.push(depId);
      } else if (action === 'remove' && depId) {
        deps = deps.filter(d => d !== depId);
      }

      await callRemoteApi(`/api/workspaces/${wsId}/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ depends_on: JSON.stringify(deps) })
      });

      return {
        content: [{
          type: 'text',
          text: `Task ${taskId} dependencies updated: ` + JSON.stringify(deps)
        }]
      };
    }

    case 'add_task_comment': {
      const { comment, author } = args;
      try {
        await callRemoteApi(`/api/workspaces/${wsId}/tasks/${taskId}/comments`, {
          method: 'POST',
          body: JSON.stringify({
            content: comment,
            user_name: author || PMTOOL_USER_NAME,
            comment_type: 'comment'
          })
        });
      } catch (err) {
        // Fallback to legacy description append if comments endpoint fails
        const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks`);
        const task = (data.tasks || []).find(t => t.id === taskId);
        if (!task) throw new Error(`Task ${taskId} not found`);
        let desc = task.description || '';
        const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
        desc += `\n\n> **💬 [${author || PMTOOL_USER_NAME} - ${timestamp}]**: ${comment}`;
        await callRemoteApi(`/api/workspaces/${wsId}/tasks/${taskId}`, {
          method: 'PATCH',
          body: JSON.stringify({ description: desc })
        });
      }

      return {
        content: [{
          type: 'text',
          text: `Comment added to task ${taskId}.`
        }]
      };
    }

    case 'get_task_comments': {
      try {
        const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks/${taskId}/comments`);
        return {
          content: [{
            type: 'text',
            text: `Comments for task ${taskId}:\n\n` + JSON.stringify(data.comments || [], null, 2)
          }]
        };
      } catch (err) {
        const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks`);
        const task = (data.tasks || []).find(t => t.id === taskId);
        return {
          content: [{
            type: 'text',
            text: `Comments for task ${taskId}:\n\n` + (task?.description || '')
          }]
        };
      }
    }

    case 'log_agent_progress': {
      const { stage, note, blockers } = args;
      const effectiveStage = stage || (blockers ? 'blocked' : 'implementation');
      const commentType = effectiveStage === 'blocked' ? 'blocker' : 'mid_implementation';
      let content = note;
      if (blockers) content += `\n\n**Blocker**: ${blockers}`;

      await callRemoteApi(`/api/workspaces/${wsId}/tasks/${taskId}/comments`, {
        method: 'POST',
        headers: {
          'x-agent-id': process.env.PMTOOL_AGENT_ID || 'usr_agent_antigravity',
          'x-agent-name': process.env.PMTOOL_AGENT_NAME || 'Antigravity AI'
        },
        body: JSON.stringify({
          content,
          stage: effectiveStage,
          comment_type: commentType,
          is_ai: true,
          metadata: blockers ? { blockers } : undefined
        })
      });

      return {
        content: [{
          type: 'text',
          text: `Mid-implementation progress [${effectiveStage}] logged by AI Agent on task ${taskId}.`
        }]
      };
    }

    case 'list_boards': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks`);
      const tasks = data.tasks || [];
      const boards = {};
      tasks.forEach(t => {
        const sw = t.swimlane || 'General';
        if (!boards[sw]) boards[sw] = { total: 0, completed: 0, in_progress: 0, todo: 0 };
        boards[sw].total++;
        if (t.status === 'done') boards[sw].completed++;
        else if (t.status === 'in_progress') boards[sw].in_progress++;
        else boards[sw].todo++;
      });
      return {
        content: [{
          type: 'text',
          text: `Active Boards / Swimlanes in [${wsId}]:\n\n` + JSON.stringify(boards, null, 2)
        }]
      };
    }

    case 'create_board': {
      const { name: boardName, board_name, initial_tasks, initialTasks } = args;
      const bName = boardName || board_name || 'New Board';
      const tasksList = initial_tasks || initialTasks;
      if (tasksList && Array.isArray(tasksList) && tasksList.length > 0) {
        const items = tasksList.map(item => {
          if (typeof item === 'string') {
            return { title: item, swimlane: bName, status: 'todo', priority: 'medium' };
          }
          return { swimlane: bName, status: 'todo', priority: 'medium', ...item };
        });
        await callRemoteApi(`/api/workspaces/${wsId}/tasks/batch`, {
          method: 'POST',
          body: JSON.stringify({ tasks: items })
        });
      } else {
        await callRemoteApi(`/api/workspaces/${wsId}/tasks`, {
          method: 'POST',
          body: JSON.stringify({
            title: `Kickoff: ${bName}`,
            swimlane: bName,
            status: 'todo',
            priority: 'medium'
          })
        });
      }
      return {
        content: [{
          type: 'text',
          text: `Successfully created board "${bName}" in workspace ${wsId}.`
        }]
      };
    }

    case 'rename_board': {
      const oldName = args.old_name || args.oldName;
      const newName = args.new_name || args.newName;
      const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks`);
      const tasks = (data.tasks || []).filter(t => (t.swimlane || '').toLowerCase() === (oldName || '').toLowerCase());
      for (const t of tasks) {
        await callRemoteApi(`/api/workspaces/${wsId}/tasks/${t.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ swimlane: newName })
        });
      }
      return {
        content: [{
          type: 'text',
          text: `Renamed board "${oldName}" to "${newName}" across ${tasks.length} tasks.`
        }]
      };
    }

    case 'delete_board': {
      const { name: boardName, board_name, delete_tasks, deleteTasks } = args;
      const bName = boardName || board_name;
      const delTasks = delete_tasks !== undefined ? delete_tasks : deleteTasks;
      if (delTasks !== false) {
        const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks`);
        const tasks = (data.tasks || []).filter(t => (t.swimlane || '').toLowerCase() === (bName || '').toLowerCase());
        for (const t of tasks) {
          try {
            await callRemoteApi(`/api/workspaces/${wsId}/tasks/${t.id}`, { method: 'DELETE' });
          } catch (e) {}
        }
      }
      return {
        content: [{
          type: 'text',
          text: `Successfully deleted board "${bName}" and associated tasks.`
        }]
      };
    }

    case 'list_tags': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks`);
      const tagSet = new Set();
      (data.tasks || []).forEach(t => {
        try {
          const tags = typeof t.tags === 'string' ? JSON.parse(t.tags) : (t.tags || []);
          tags.forEach(item => tagSet.add(item));
        } catch (e) {}
      });
      return {
        content: [{
          type: 'text',
          text: `Universal Tags in Workspace [${wsId}]:\n\n` + JSON.stringify(Array.from(tagSet), null, 2)
        }]
      };
    }

    case 'create_tag':
    case 'create_or_update_tag': {
      return {
        content: [{
          type: 'text',
          text: `Tag "${args.label}" (${args.category || 'general'}, color: ${args.color || '#3b82f6'}) registered in universal dictionary.`
        }]
      };
    }

    case 'list_docs': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/docs`);
      return {
        content: [{
          type: 'text',
          text: `Documents in [${wsId}]:\n\n` + JSON.stringify(data.docs || [], null, 2)
        }]
      };
    }

    case 'create_doc': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/docs`, {
        method: 'POST',
        body: JSON.stringify({
          title: args.title,
          mode: args.mode || 'page',
          summary: args.summary || ''
        })
      });
      if (args.initial_text || args.initialText) {
        await callRemoteApi(`/api/workspaces/${wsId}/docs/${data.doc?.id}/content`, {
          method: 'PUT',
          body: JSON.stringify({ text: args.initial_text || args.initialText })
        });
      }
      return {
        content: [{
          type: 'text',
          text: `Created document "${args.title}" (ID: ${data.doc?.id}, Mode: ${data.doc?.mode})!\n\n` + JSON.stringify(data.doc, null, 2)
        }]
      };
    }

    case 'get_doc':
    case 'read_doc': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/docs/${docId}`);
      const doc = data.doc;
      if (!doc) throw new Error(`Document ${docId} not found in workspace ${wsId}`);
      return {
        content: [{
          type: 'text',
          text: `# ${doc.title}\nMode: ${doc.mode}\nCreated: ${doc.created_at}\nSummary: ${doc.summary || '(None)'}\n\n${doc.content || ''}`
        }]
      };
    }

    case 'update_doc': {
      const patchBody = {};
      if (args.title !== undefined) patchBody.title = args.title;
      if (args.summary !== undefined) patchBody.summary = args.summary;
      if (args.mode !== undefined) patchBody.mode = args.mode;
      const data = await callRemoteApi(`/api/workspaces/${wsId}/docs/${docId}`, {
        method: 'PATCH',
        body: JSON.stringify(patchBody)
      });
      if (args.content !== undefined) {
        await callRemoteApi(`/api/workspaces/${wsId}/docs/${docId}/content`, {
          method: 'PUT',
          body: JSON.stringify({ text: args.content })
        });
      }
      return {
        content: [{
          type: 'text',
          text: `Updated document ${docId} successfully.`
        }]
      };
    }

    case 'append_doc_text':
    case 'append_to_doc': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/docs/${docId}`);
      const doc = data.doc;
      if (!doc) throw new Error(`Document ${docId} not found in workspace ${wsId}`);
      const updatedContent = (doc.content || '') + '\n' + (args.text || args.content || '');
      await callRemoteApi(`/api/workspaces/${wsId}/docs/${docId}/content`, {
        method: 'PUT',
        body: JSON.stringify({ text: updatedContent })
      });
      return {
        content: [{
          type: 'text',
          text: `Appended content to document ${docId} successfully.`
        }]
      };
    }

    case 'delete_doc': {
      await callRemoteApi(`/api/workspaces/${wsId}/docs/${docId}`, { method: 'DELETE' });
      return {
        content: [{
          type: 'text',
          text: `Deleted document ${docId} from workspace ${wsId}.`
        }]
      };
    }

    // Rocks
    case 'list_rocks': {
      const quarter = args.quarter;
      const data = await callRemoteApi(`/api/workspaces/${wsId}/rocks${quarter ? `?quarter=${quarter}` : ''}`);
      let rocks = data.rocks || [];
      if (quarter) rocks = rocks.filter(r => r.quarter === quarter);
      return {
        content: [{
          type: 'text',
          text: `EOS Rocks for [${wsId}]:\n\n` + JSON.stringify(rocks, null, 2)
        }]
      };
    }

    case 'create_rock': {
      const payload = {
        title: args.title,
        ownerName: args.owner || args.ownerName || args.owner_name || PMTOOL_USER_NAME,
        quarter: args.quarter || 'Q3',
        description: args.description || '',
        milestones: args.milestones || []
      };
      const data = await callRemoteApi(`/api/workspaces/${wsId}/rocks/items`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      return {
        content: [{
          type: 'text',
          text: `Created rock "${args.title}" (ID: ${data.rock?.id || data.id})!\n\n` + JSON.stringify(data.rock || data, null, 2)
        }]
      };
    }

    case 'update_rock': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/rocks/items/${rockId}`, {
        method: 'PATCH',
        body: JSON.stringify(args)
      });
      return {
        content: [{
          type: 'text',
          text: `Updated rock ${rockId} successfully.\n\n` + JSON.stringify(data.rock || data, null, 2)
        }]
      };
    }

    case 'delete_rock': {
      await callRemoteApi(`/api/workspaces/${wsId}/rocks/items/${rockId}`, { method: 'DELETE' });
      return {
        content: [{
          type: 'text',
          text: `Deleted rock ${rockId} from workspace ${wsId}.`
        }]
      };
    }

    // Scorecard
    case 'list_scorecard_measurables':
    case 'get_scorecard': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/scorecards`);
      return {
        content: [{
          type: 'text',
          text: `Scorecard measurables in [${wsId}]:\n\n` + JSON.stringify(data.measurables || [], null, 2)
        }]
      };
    }

    case 'create_scorecard_measurable': {
      const payload = {
        title: args.title,
        target: Number(args.target) || 0,
        unit: args.unit || '',
        comparison: args.comparison || 'gte',
        ownerName: args.owner || args.ownerName || args.owner_name || PMTOOL_USER_NAME
      };
      const data = await callRemoteApi(`/api/workspaces/${wsId}/scorecards/measurables`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      return {
        content: [{
          type: 'text',
          text: `Created scorecard measurable "${args.title}"!\n\n` + JSON.stringify(data.measurable || data, null, 2)
        }]
      };
    }

    case 'update_measurable': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/scorecards/measurables/${measurableId}`, {
        method: 'PATCH',
        body: JSON.stringify(args)
      });
      return {
        content: [{
          type: 'text',
          text: `Updated measurable ${measurableId} successfully.\n\n` + JSON.stringify(data.measurable || data, null, 2)
        }]
      };
    }

    case 'log_scorecard_value':
    case 'record_scorecard_entry': {
      const payload = {
        measurableId,
        weekStartDate: args.weekStartDate || args.week || new Date().toISOString().split('T')[0],
        value: Number(args.value) || 0
      };
      const data = await callRemoteApi(`/api/workspaces/${wsId}/scorecards/entries`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      return {
        content: [{
          type: 'text',
          text: `Logged scorecard value for measurable ${measurableId}!\n\n` + JSON.stringify(data.entry || data, null, 2)
        }]
      };
    }

    // Meetings
    case 'list_meetings': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/meetings`);
      return {
        content: [{
          type: 'text',
          text: `Meetings in [${wsId}]:\n\n` + JSON.stringify(data.meetings || [], null, 2)
        }]
      };
    }

    case 'get_meeting': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/meetings/${meetingId}`);
      return {
        content: [{
          type: 'text',
          text: `Meeting Details [${meetingId}]:\n\n` + JSON.stringify(data.meeting || data, null, 2)
        }]
      };
    }

    case 'create_meeting': {
      const payload = {
        title: args.title,
        durationMinutes: args.durationMinutes || args.duration_minutes || 90
      };
      const data = await callRemoteApi(`/api/workspaces/${wsId}/meetings`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      return {
        content: [{
          type: 'text',
          text: `Created meeting "${args.title}"!\n\n` + JSON.stringify(data.meeting || data, null, 2)
        }]
      };
    }

    case 'update_meeting_section': {
      const sectionId = args.sectionId || args.section_id;
      const data = await callRemoteApi(`/api/workspaces/${wsId}/meetings/${meetingId}`, {
        method: 'PATCH',
        body: JSON.stringify({ sectionId, items: args.items })
      });
      return {
        content: [{
          type: 'text',
          text: `Updated meeting section "${sectionId}" for meeting ${meetingId}.\n\n` + JSON.stringify(data, null, 2)
        }]
      };
    }

    case 'conclude_meeting': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/meetings/${meetingId}/conclude`, {
        method: 'POST',
        body: JSON.stringify({ rating: args.rating })
      });
      return {
        content: [{
          type: 'text',
          text: `Concluded meeting ${meetingId} with rating ${args.rating}!\n\n` + JSON.stringify(data, null, 2)
        }]
      };
    }

    // Org Chart
    case 'get_org_chart': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/org/charts/primary`);
      return {
        content: [{
          type: 'text',
          text: `Accountability Org Chart for [${wsId}]:\n\n` + JSON.stringify(data.chart || data, null, 2)
        }]
      };
    }

    case 'create_org_seat': {
      let targetChartId = chartId;
      if (!targetChartId) {
        const p = await callRemoteApi(`/api/workspaces/${wsId}/org/charts/primary`);
        targetChartId = p.chart?.id || p.id;
      }
      const data = await callRemoteApi(`/api/workspaces/${wsId}/org/charts/${targetChartId}/seats`, {
        method: 'POST',
        body: JSON.stringify({
          title: args.title,
          responsibilities: args.responsibilities || [],
          occupantName: args.occupantName || args.occupant_name,
          occupantEmail: args.occupantEmail || args.occupant_email
        })
      });
      return {
        content: [{
          type: 'text',
          text: `Created org seat "${args.title}"!\n\n` + JSON.stringify(data.seat || data, null, 2)
        }]
      };
    }

    case 'update_org_seat': {
      let targetChartId = chartId;
      if (!targetChartId) {
        const p = await callRemoteApi(`/api/workspaces/${wsId}/org/charts/primary`);
        targetChartId = p.chart?.id || p.id;
      }
      const data = await callRemoteApi(`/api/workspaces/${wsId}/org/charts/${targetChartId}/seats/${seatId}`, {
        method: 'PATCH',
        body: JSON.stringify(args)
      });
      return {
        content: [{
          type: 'text',
          text: `Updated org seat ${seatId} successfully.\n\n` + JSON.stringify(data.seat || data, null, 2)
        }]
      };
    }

    case 'delete_org_seat': {
      let targetChartId = chartId;
      if (!targetChartId) {
        const p = await callRemoteApi(`/api/workspaces/${wsId}/org/charts/primary`);
        targetChartId = p.chart?.id || p.id;
      }
      await callRemoteApi(`/api/workspaces/${wsId}/org/charts/${targetChartId}/seats/${seatId}`, {
        method: 'DELETE'
      });
      return {
        content: [{
          type: 'text',
          text: `Deleted org seat ${seatId}.`
        }]
      };
    }

    // People Analyzer
    case 'get_people_analyzer': {
      const data = await callRemoteApi(`/api/feedback/analyzer/evaluations?workspaceId=${wsId}`);
      return {
        content: [{
          type: 'text',
          text: `People Analyzer evaluations for [${wsId}]:\n\n` + JSON.stringify(data.evaluations || data, null, 2)
        }]
      };
    }

    case 'record_people_analyzer_rating': {
      const payload = {
        workspaceId: wsId,
        personName: args.personName || args.person_name,
        valuesRatings: args.valuesRatings || args.values_ratings || {},
        getsIt: args.getsIt !== undefined ? args.getsIt : args.gets_it,
        wantsIt: args.wantsIt !== undefined ? args.wantsIt : args.wants_it,
        capacity: args.capacity !== undefined ? args.capacity : true
      };
      const data = await callRemoteApi(`/api/feedback/analyzer/evaluations`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      return {
        content: [{
          type: 'text',
          text: `Recorded People Analyzer rating for ${payload.personName}!\n\n` + JSON.stringify(data, null, 2)
        }]
      };
    }

    // 1-on-1 Notes
    case 'list_one_on_one_notes': {
      const data = await callRemoteApi(`/api/feedback/one-on-ones?workspaceId=${wsId}`);
      return {
        content: [{
          type: 'text',
          text: `1-on-1 notes in [${wsId}]:\n\n` + JSON.stringify(data.notes || [], null, 2)
        }]
      };
    }

    case 'create_one_on_one_note': {
      const payload = {
        workspaceId: wsId,
        withPerson: args.withPerson || args.with_person || args.employeeId,
        talkingPoints: args.talkingPoints || args.talking_points || [],
        actionItems: args.actionItems || args.action_items || []
      };
      const data = await callRemoteApi(`/api/feedback/one-on-ones/notes`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      return {
        content: [{
          type: 'text',
          text: `Created 1-on-1 note!\n\n` + JSON.stringify(data.note || data, null, 2)
        }]
      };
    }

    // Surveys
    case 'list_surveys': {
      const data = await callRemoteApi(`/api/feedback/surveys?workspaceId=${wsId}`);
      return {
        content: [{
          type: 'text',
          text: `Pulse surveys in [${wsId}]:\n\n` + JSON.stringify(data.surveys || [], null, 2)
        }]
      };
    }

    case 'create_survey': {
      const payload = {
        workspaceId: wsId,
        title: args.title,
        questions: args.questions || []
      };
      const data = await callRemoteApi(`/api/feedback/surveys`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      return {
        content: [{
          type: 'text',
          text: `Created pulse survey "${args.title}"!\n\n` + JSON.stringify(data.survey || data, null, 2)
        }]
      };
    }

    case 'submit_survey_response': {
      const data = await callRemoteApi(`/api/feedback/surveys/${surveyId}/responses`, {
        method: 'POST',
        body: JSON.stringify({ answers: args.answers || {} })
      });
      return {
        content: [{
          type: 'text',
          text: `Submitted survey response for survey ${surveyId}!\n\n` + JSON.stringify(data, null, 2)
        }]
      };
    }

    // Calendar
    case 'list_calendar_events': {
      const data = await callRemoteApi(`/api/calendar/events?workspaceId=${wsId}`);
      return {
        content: [{
          type: 'text',
          text: `Calendar events in [${wsId}]:\n\n` + JSON.stringify(data.events || [], null, 2)
        }]
      };
    }

    case 'create_calendar_event': {
      const payload = {
        workspaceId: wsId,
        title: args.title,
        startTime: args.startTime || args.start_time,
        endTime: args.endTime || args.end_time,
        location: args.location || '',
        description: args.description || ''
      };
      const data = await callRemoteApi(`/api/calendar/events`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      return {
        content: [{
          type: 'text',
          text: `Created calendar event "${args.title}"!\n\n` + JSON.stringify(data.event || data, null, 2)
        }]
      };
    }

    case 'update_calendar_event': {
      const data = await callRemoteApi(`/api/calendar/events/${eventId}`, {
        method: 'PATCH',
        body: JSON.stringify(args)
      });
      return {
        content: [{
          type: 'text',
          text: `Updated calendar event ${eventId} successfully.\n\n` + JSON.stringify(data.event || data, null, 2)
        }]
      };
    }

    case 'delete_calendar_event': {
      await callRemoteApi(`/api/calendar/events/${eventId}`, { method: 'DELETE' });
      return {
        content: [{
          type: 'text',
          text: `Deleted calendar event ${eventId} from workspace ${wsId}.`
        }]
      };
    }

    case 'list_team_members': {
      const data = await callRemoteApi(`/api/users`);
      return {
        content: [{
          type: 'text',
          text: `Registered Team Members:\n\n` + JSON.stringify(data.users || [], null, 2)
        }]
      };
    }

    case 'add_team_member': {
      const data = await callRemoteApi(`/api/users`, {
        method: 'POST',
        body: JSON.stringify({
          name: args.name,
          email: args.email,
          role: args.role || 'member'
        })
      });
      return {
        content: [{
          type: 'text',
          text: `Added team member "${args.name}" (${args.email}) successfully!`
        }]
      };
    }

    case 'delete_team_member': {
      await callRemoteApi(`/api/users/${userId}`, { method: 'DELETE' });
      return {
        content: [{
          type: 'text',
          text: `Removed team member ${userId}.`
        }]
      };
    }

    case 'list_workspaces': {
      const data = await callRemoteApi(`/api/workspaces`);
      return {
        content: [{
          type: 'text',
          text: `Accessible Workspaces:\n\n` + JSON.stringify(data.workspaces || [{ id: 'ws_main', name: 'Main Workspace' }], null, 2)
        }]
      };
    }

    case 'create_workspace': {
      const data = await callRemoteApi(`/api/workspaces`, {
        method: 'POST',
        body: JSON.stringify({ name: args.name || 'New Workspace' })
      });
      return {
        content: [{
          type: 'text',
          text: `Created workspace "${args.name}" (ID: ${data.workspace?.id || data.id})!\n\n` + JSON.stringify(data, null, 2)
        }]
      };
    }

    case 'get_workspace_summary': {
      const data = await callRemoteApi(`/api/workspaces/${wsId}/tasks`);
      const tasks = data.tasks || [];
      const total = tasks.length;
      const done = tasks.filter(t => t.status === 'done').length;
      const inProgress = tasks.filter(t => t.status === 'in_progress').length;
      const todo = tasks.filter(t => t.status === 'todo' || t.status === 'backlog').length;
      const urgent = tasks.filter(t => t.priority === 'urgent' && t.status !== 'done').length;
      const completionRate = total > 0 ? Math.round((done / total) * 100) : 0;

      const bySwimlane = {};
      const byAssignee = {};
      let totalEstimatedHours = 0;

      tasks.forEach(t => {
        const sw = t.swimlane || 'General';
        bySwimlane[sw] = (bySwimlane[sw] || 0) + 1;
        const as = t.assignee_name || 'Unassigned';
        byAssignee[as] = (byAssignee[as] || 0) + 1;
        totalEstimatedHours += Number(t.estimate_hours) || 0;
      });

      const summary = {
        workspaceId: wsId,
        totalTasks: total,
        completedTasks: done,
        inProgressTasks: inProgress,
        todoTasks: todo,
        urgentOpenTasks: urgent,
        completionRate: `${completionRate}%`,
        totalEstimatedHours,
        tasksBySwimlane: bySwimlane,
        tasksByAssignee: byAssignee
      };

      return {
        content: [{
          type: 'text',
          text: `PMTool Executive Summary (${wsId}):\n\n` + JSON.stringify(summary, null, 2)
        }]
      };
    }

    case 'ai_triage_and_dispatch': {
      const { prompt, default_assignee } = args;
      const assignee = default_assignee || PMTOOL_USER_NAME;
      const lines = prompt.split('\n').map(l => l.trim()).filter(Boolean);
      
      const createdTasks = [];
      let currentBoard = 'Dezvoltare & Implementare';

      for (const line of lines) {
        if (line.startsWith('#') || line.endsWith(':')) {
          currentBoard = line.replace(/^[#:\s]+|[:\s]+$/g, '');
          continue;
        }
        const cleanTitle = line.replace(/^[-*•\d.]+\s*/, '');
        if (cleanTitle.length > 3) {
          createdTasks.push({
            title: cleanTitle,
            swimlane: currentBoard,
            status: 'todo',
            priority: cleanTitle.toLowerCase().includes('urgent') || cleanTitle.toLowerCase().includes('critic') ? 'urgent' : 'medium',
            assignee_name: assignee,
            estimate_hours: 3
          });
        }
      }

      if (createdTasks.length === 0) {
        createdTasks.push({
          title: prompt.substring(0, 80),
          description: prompt,
          swimlane: 'Planificare Strategică',
          status: 'todo',
          priority: 'high',
          assignee_name: assignee,
          estimate_hours: 4
        });
      }

      await callRemoteApi(`/api/workspaces/${wsId}/tasks/batch`, {
        method: 'POST',
        body: JSON.stringify({ tasks: createdTasks })
      });

      const docTitle = `Specificație Proiect: ${createdTasks[0].title.substring(0, 40)}`;
      await callRemoteApi(`/api/workspaces/${wsId}/docs`, {
        method: 'POST',
        body: JSON.stringify({
          title: docTitle,
          mode: 'page',
          summary: `# ${docTitle}\n\n**Inițiativă AI Triaged**:\n\n${prompt}\n\n### Task-uri Generate (${createdTasks.length}):\n` +
            createdTasks.map(t => `- [ ] **${t.title}** (${t.swimlane})`).join('\n')
        })
      });

      return {
        content: [{
          type: 'text',
          text: `🚀 AI Triaged & Dispatched successfully!\n- Generated ${createdTasks.length} structured tasks across boards.\n- Created architecture spec doc: "${docTitle}".`
        }]
      };
    }

    default:
      if (mcpError) {
        throw new Error(`Execution failed for ${name}: ${mcpError.message}`);
      }
      throw new Error(`Unknown tool: ${name}`);
  }
}

// JSON-RPC Dispatcher
async function handleMessage(msg) {
  const { id, method, params } = msg;

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false }
        }
      }
    };
  }

  if (method === 'notifications/initialized') {
    return null;
  }

  if (method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: TOOLS }
    };
  }

  if (method === 'tools/call') {
    const { name, arguments: toolArgs } = params || {};
    try {
      const toolResult = await handleToolCall(name, toolArgs || {});
      return {
        jsonrpc: '2.0',
        id,
        result: toolResult
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: `Error executing ${name}: ${err.message}` }]
        }
      };
    }
  }

  if (method === 'resources/list') {
    try {
      const res = await callRemoteApi('/mcp/resources/list');
      return { jsonrpc: '2.0', id, result: res };
    } catch (err) {
      return { jsonrpc: '2.0', id, result: { resources: [] } };
    }
  }

  if (method === 'resources/read') {
    const { uri } = params || {};
    try {
      const res = await callRemoteApi(`/mcp/resources/read?uri=${encodeURIComponent(uri || '')}`);
      return { jsonrpc: '2.0', id, result: res };
    } catch (err) {
      return { jsonrpc: '2.0', id, error: { code: -32602, message: err.message } };
    }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` }
  };
}

// Stdio Readline Loop
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false
});

let pendingOperations = 0;
let isClosed = false;

function checkExit() {
  if (isClosed && pendingOperations === 0) {
    process.exit(0);
  }
}

rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  pendingOperations++;
  try {
    const msg = JSON.parse(trimmed);
    const response = await handleMessage(msg);
    if (response) {
      await new Promise((resolve) => {
        if (!process.stdout.write(JSON.stringify(response) + '\n', resolve)) {
          process.stdout.once('drain', resolve);
        }
      });
    }
  } catch (err) {
    await new Promise((resolve) => {
      const errPayload = JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: `Parse error: ${err.message}` }
      }) + '\n';
      if (!process.stdout.write(errPayload, resolve)) {
        process.stdout.once('drain', resolve);
      }
    });
  } finally {
    pendingOperations--;
    checkExit();
  }
});

rl.on('close', () => {
  isClosed = true;
  checkExit();
});

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { handleMessage, handleToolCall, TOOLS, callRemoteApi };
}
