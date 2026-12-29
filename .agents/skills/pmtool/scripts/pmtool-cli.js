#!/usr/bin/env node

/**
 * PMTool Complete Command-Line Interface & AI Agent Power Tool
 * Connects directly to https://execution-os.example.com via REST API & MCP Protocols.
 * Gives AI agents and human developers 100% full parity with the web UI.
 */

const PMTOOL_URL = process.env.PMTOOL_URL || 'https://execution-os.example.com';
const PMTOOL_WORKSPACE_ID = process.env.PMTOOL_WORKSPACE_ID || 'ws_main';
const PMTOOL_USER_EMAIL = process.env.PMTOOL_USER_EMAIL || 'founder@vollko.example';
const PMTOOL_USER_NAME = process.env.PMTOOL_USER_NAME || 'Vlad';

async function apiRequest(path, options = {}) {
  const url = `${PMTOOL_URL}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    'x-user-email': PMTOOL_USER_EMAIL,
    'x-user-name': PMTOOL_USER_NAME,
    ...(options.headers || {})
  };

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
    const err = await res.text().catch(() => '');
    throw new Error(`PMTool Error ${res.status}: ${err}`);
  }
  return res.json();
}

function parseArgs(args) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const val = (i + 1 < args.length && !args[i + 1].startsWith('--')) ? args[++i] : true;
      flags[key] = val;
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const command = rawArgs[0];
  const { positional, flags } = parseArgs(rawArgs.slice(1));
  const wsId = flags.workspace || flags.ws || PMTOOL_WORKSPACE_ID;

  if (!command || command === 'help') {
    console.log(`
🚀 PMTool Full-Spectrum CLI (Connected to ${PMTOOL_URL})

Task Management:
  list                          List tasks (--status, --priority, --swimlane, --assignee, --search, --overdue)
  get <taskId>                  Get full task details (subtasks, comments, dependencies, tags)
  create                        Create a task (--title "...", --priority, --swimlane, --due, --estimate, --desc)
  update <taskId>               Update a task (--title, --status, --priority, --swimlane, --assignee, --due)
  delete <taskId>               Permanently delete a task
  batch <tasks.json>            Batch create multiple tasks from JSON file or string

Checklists & AI Collaboration:
  progress <taskId> "..."       Log mid-implementation AI progress (--stage [planning|implementation|testing|verification|completed|blocked], --blocker "...")
  comment <taskId> "..."        Add progress note / comment to a task
  comments <taskId>             List all comments & mid-implementation updates on a task
  subtask <taskId> add "..."    Add subtask / checklist item
  subtask <taskId> toggle <idx> Toggle subtask check/uncheck
  subtask <taskId> del <idx>    Delete a subtask
  dep <taskId> add <otherId>    Link prerequisite dependency
  dep <taskId> del <otherId>    Remove dependency

Boards & Structure:
  board list                    List active boards/swimlanes and task statistics
  board create "Board Name"     Create a new board / swimlane
  board del "Board Name"        Delete a board and its tasks
  tag list                      List all universal tags
  doc list                      List all documents & whiteboards
  doc create "Title" [--mode]   Create document (page | edgeless)
  doc read <docId>              Read document content

EOS & Performance Engine:
  rocks list                    List quarterly rocks (--quarter, --year, --owner)
  rocks create "Title"          Create a quarterly rock (--quarter, --year, --owner, --desc)
  scorecard list                List weekly scorecard measurables & targets
  scorecard log <measurableId>  Log weekly measurable value (--week, --val)
  meeting list                  List Level 10 meetings (--status)
  meeting create "Title"        Schedule Level 10 meeting (--duration, --type)
  org list                      View EOS accountability chart and seat hierarchy
  people list                   View People Analyzer ratings and GWC alignment
  one-on-one list               List 1-on-1 notes and action items (--with)
  survey list                   List employee pulse surveys and responses
  calendar list                 List scheduled calendar events and availability

Universal MCP Tool Invocation:
  mcp-call <toolName> [jsonArgs]Directly invoke any of the 111 MCP tools!

Team & Workspace:
  team list                     List registered team members and roles
  team add "Name" "Email" [role]Add new team member
  team del <userId>             Remove a team member
  summary                       Get executive workspace metrics & burn-down
  triage "<initiative prompt>"  AI Auto-triage: Decompose idea into boards, tasks, specs
    `);
    process.exit(0);
  }

  try {
    switch (command) {
      case 'list': {
        const data = await apiRequest(`/api/workspaces/${wsId}/tasks`);
        let tasks = data.tasks || [];
        if (flags.status) tasks = tasks.filter(t => t.status.toLowerCase() === flags.status.toLowerCase());
        if (flags.priority) tasks = tasks.filter(t => t.priority.toLowerCase() === flags.priority.toLowerCase());
        if (flags.swimlane) tasks = tasks.filter(t => (t.swimlane || '').toLowerCase().includes(flags.swimlane.toLowerCase()));
        if (flags.assignee) tasks = tasks.filter(t => (t.assignee_name || '').toLowerCase().includes(flags.assignee.toLowerCase()));
        if (flags.search) {
          const q = flags.search.toLowerCase();
          tasks = tasks.filter(t => (t.title || '').toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q));
        }

        console.log(`📋 Found ${tasks.length} task(s) in workspace [${wsId}]:\n`);
        tasks.forEach(t => {
          const statusIcon = t.status === 'done' ? '✅' : t.status === 'in_progress' ? '⚡' : t.status === 'in_review' ? '👀' : '📌';
          const prioBadge = t.priority === 'urgent' ? '🔴 URGENT' : t.priority === 'high' ? '🟠 HIGH' : '🔵 ' + t.priority.toUpperCase();
          console.log(`${statusIcon} [${t.id}] ${t.title}`);
          console.log(`   Status: ${t.status} | Priority: ${prioBadge} | Board: ${t.swimlane || 'General'} | Assignee: ${t.assignee_name || 'None'}`);
          if (t.due_date) console.log(`   Due: ${t.due_date} | Estimate: ${t.estimate_hours || 0}h`);
          console.log('');
        });
        break;
      }

      case 'get': {
        const taskId = positional[0];
        if (!taskId) { console.error('Error: taskId required'); process.exit(1); }
        const data = await apiRequest(`/api/workspaces/${wsId}/tasks`);
        const task = (data.tasks || []).find(t => t.id === taskId);
        if (!task) { console.error(`Task ${taskId} not found`); process.exit(1); }
        console.log(`\n📌 Task Details [${task.id}]:`);
        console.log(`──────────────────────────────────────────`);
        console.log(`Title:       ${task.title}`);
        console.log(`Status:      ${task.status} | Priority: ${task.priority}`);
        console.log(`Board:       ${task.swimlane || 'General'}`);
        console.log(`Assignee:    ${task.assignee_name || 'Unassigned'}`);
        if (task.doc_id) console.log(`Document:    ${task.doc_id}`);
        console.log(`Due Date:    ${task.due_date || 'None'} (Start: ${task.start_date || 'None'})`);
        console.log(`Estimate:    ${task.estimate_hours || 0} hours`);
        console.log(`Description:\n${task.description || '(No description)'}\n`);
        try {
          const subtasks = JSON.parse(task.subtasks || '[]');
          if (subtasks.length > 0) {
            console.log(`Subtasks (${subtasks.filter(s => s.completed).length}/${subtasks.length}):`);
            subtasks.forEach((s, idx) => console.log(`  [${s.completed ? 'x' : ' '}] ${idx}: ${s.title}`));
          }
        } catch(e) {}
        try {
          const commentRes = await apiRequest(`/api/workspaces/${wsId}/tasks/${taskId}/comments`).catch(() => null);
          const comments = commentRes?.comments || [];
          if (comments.length > 0) {
            console.log(`\nActivity & Progress Trail (${comments.length}):`);
            comments.forEach(c => {
              const icon = c.is_ai ? '🤖' : '💬';
              const stageBadge = c.stage ? ` [${c.stage.toUpperCase()}]` : '';
              console.log(`  ${icon} ${c.user_name}${stageBadge} (${c.created_at?.slice(0, 16)}):`);
              console.log(`     ${c.content.replace(/\n/g, '\n     ')}`);
            });
          }
        } catch(e) {}
        console.log(`──────────────────────────────────────────\n`);
        break;
      }

      case 'create': {
        if (!flags.title) { console.error('Error: --title is required'); process.exit(1); }
        const payload = {
          title: flags.title,
          description: flags.description || flags.desc || '',
          status: flags.status || 'todo',
          priority: flags.priority || 'low',
          swimlane: flags.swimlane || flags.board || 'General',
          assignee_name: flags.assignee || PMTOOL_USER_NAME,
          start_date: flags.start || null,
          due_date: flags.due || flags.due_date || null,
          estimate_hours: Number(flags.estimate || flags.estimate_hours) || 0,
          color: flags.color || '#3b82f6',
          tags: JSON.stringify(flags.tags ? flags.tags.split(',') : [])
        };
        if (flags.doc || flags.doc_id) payload.doc_id = flags.doc || flags.doc_id;
        const data = await apiRequest(`/api/workspaces/${wsId}/tasks`, {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        console.log(`✅ Created task "${data.task?.title}" with ID: ${data.task?.id}`);
        break;
      }

      case 'update': {
        const taskId = positional[0];
        if (!taskId) { console.error('Error: taskId required'); process.exit(1); }
        const updates = {};
        if (flags.title) updates.title = flags.title;
        if (flags.status) updates.status = flags.status;
        if (flags.priority) updates.priority = flags.priority;
        if (flags.swimlane) updates.swimlane = flags.swimlane;
        if (flags.assignee) updates.assignee_name = flags.assignee;
        if (flags.due) updates.due_date = flags.due;
        if (flags.estimate) updates.estimate_hours = Number(flags.estimate);
        if (flags.desc) updates.description = flags.desc;
        if (flags.doc || flags.doc_id) updates.doc_id = flags.doc || flags.doc_id;

        const data = await apiRequest(`/api/workspaces/${wsId}/tasks/${taskId}`, {
          method: 'PATCH',
          body: JSON.stringify(updates)
        });
        console.log(`✅ Updated task ${taskId}: Status -> ${data.task?.status}, Priority -> ${data.task?.priority}`);
        break;
      }

      case 'delete': {
        const taskId = positional[0];
        if (!taskId) { console.error('Error: taskId required'); process.exit(1); }
        await apiRequest(`/api/workspaces/${wsId}/tasks/${taskId}`, { method: 'DELETE' });
        console.log(`🗑️ Deleted task ${taskId} from workspace ${wsId}`);
        break;
      }

      case 'subtask': {
        const taskId = positional[0];
        const subAction = positional[1];
        const argVal = positional[2];
        if (!taskId || !subAction) {
          console.error('Usage: pmtool subtask <taskId> [add "Title" | toggle <idx> | del <idx> | list]');
          process.exit(1);
        }

        const data = await apiRequest(`/api/workspaces/${wsId}/tasks`);
        const task = (data.tasks || []).find(t => t.id === taskId);
        if (!task) { console.error(`Task ${taskId} not found`); process.exit(1); }

        let subtasks = [];
        try { subtasks = typeof task.subtasks === 'string' ? JSON.parse(task.subtasks) : (task.subtasks || []); } catch(e) {}

        if (subAction === 'add') {
          subtasks.push({ id: `st_${Date.now()}`, title: argVal || 'New Subtask', done: false, completed: false });
        } else if (subAction === 'toggle') {
          const idx = parseInt(argVal, 10);
          if (subtasks[idx]) {
            const nextVal = !(subtasks[idx].done || subtasks[idx].completed);
            subtasks[idx].done = nextVal;
            subtasks[idx].completed = nextVal;
          }
        } else if (subAction === 'del') {
          const idx = parseInt(argVal, 10);
          if (subtasks[idx]) subtasks.splice(idx, 1);
        } else if (subAction === 'list') {
          console.log(`Subtasks for "${task.title}":\n`, JSON.stringify(subtasks, null, 2));
          process.exit(0);
        }

        await apiRequest(`/api/workspaces/${wsId}/tasks/${taskId}`, {
          method: 'PATCH',
          body: JSON.stringify({ subtasks: JSON.stringify(subtasks) })
        });
        const completedCount = subtasks.filter(s => s.done || s.completed).length;
        console.log(`✅ Subtasks updated for task ${taskId} (${completedCount}/${subtasks.length} done).`);
        break;
      }

      case 'comment': {
        const taskId = positional[0];
        const commentText = positional[1];
        if (!taskId || !commentText) {
          console.error('Usage: pmtool comment <taskId> "Your update note"');
          process.exit(1);
        }

        try {
          await apiRequest(`/api/workspaces/${wsId}/tasks/${taskId}/comments`, {
            method: 'POST',
            body: JSON.stringify({
              content: commentText,
              user_name: PMTOOL_USER_NAME,
              comment_type: 'comment'
            })
          });
          console.log(`✅ Comment logged on task ${taskId}.`);
        } catch (err) {
          const data = await apiRequest(`/api/workspaces/${wsId}/tasks`);
          const task = (data.tasks || []).find(t => t.id === taskId);
          if (!task) { console.error(`Task ${taskId} not found`); process.exit(1); }

          let desc = task.description || '';
          const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
          desc += `\n\n> **💬 [${PMTOOL_USER_NAME} - ${timestamp}]**: ${commentText}`;

          await apiRequest(`/api/workspaces/${wsId}/tasks/${taskId}`, {
            method: 'PATCH',
            body: JSON.stringify({ description: desc })
          });
          console.log(`✅ Comment logged on task "${task.title}".`);
        }
        break;
      }

      case 'progress': {
        const taskId = positional[0];
        const note = positional[1];
        if (!taskId || !note) {
          console.error('Usage: pmtool progress <taskId> "Progress update note" [--stage implementation] [--blocker "reason"]');
          process.exit(1);
        }
        const stage = flags.stage || (flags.blocker ? 'blocked' : 'implementation');
        const commentType = flags.blocker ? 'blocker' : 'mid_implementation';
        let content = note;
        if (flags.blocker) {
          content += `\n\n**Blocker**: ${flags.blocker}`;
        }

        const agentName = process.env.PMTOOL_AGENT_NAME || 'Antigravity AI';
        const agentId = process.env.PMTOOL_AGENT_ID || 'usr_agent_antigravity';
        await apiRequest(`/api/workspaces/${wsId}/tasks/${taskId}/comments`, {
          method: 'POST',
          headers: {
            'x-agent-id': agentId,
            'x-agent-name': agentName
          },
          body: JSON.stringify({
            content,
            stage,
            comment_type: commentType,
            is_ai: true,
            user_name: agentName,
            metadata: flags.blocker ? { blocker: flags.blocker } : undefined
          })
        });
        console.log(`⚡ AI Agent progress logged [${stage}] on task ${taskId}.`);
        break;
      }

      case 'comments': {
        const taskId = positional[0];
        if (!taskId) { console.error('Error: taskId required. Usage: pmtool comments <taskId>'); process.exit(1); }
        const res = await apiRequest(`/api/workspaces/${wsId}/tasks/${taskId}/comments`);
        const comments = res.comments || [];
        console.log(`\n💬 Comments & Mid-Implementation Notes for Task [${taskId}] (${comments.length}):`);
        console.log(`──────────────────────────────────────────`);
        if (comments.length === 0) {
          console.log('  (No comments logged yet)');
        } else {
          comments.forEach(c => {
            const icon = c.is_ai ? '🤖 [AI Agent]' : '👤';
            const stageStr = c.stage ? ` · Stage: [${c.stage}]` : '';
            console.log(`\n${icon} ${c.user_name}${stageStr} · ${c.created_at?.slice(0, 19).replace('T', ' ')}:`);
            console.log(`  ${c.content.replace(/\n/g, '\n  ')}`);
          });
        }
        console.log(`──────────────────────────────────────────\n`);
        break;
      }

      case 'board': {
        const subAction = positional[0];
        const boardName = positional[1];
        if (subAction === 'list') {
          const data = await apiRequest(`/api/workspaces/${wsId}/tasks`);
          const boards = {};
          (data.tasks || []).forEach(t => {
            const sw = t.swimlane || 'General';
            if (!boards[sw]) boards[sw] = { total: 0, completed: 0, in_progress: 0, todo: 0 };
            boards[sw].total++;
            if (t.status === 'done') boards[sw].completed++;
            else if (t.status === 'in_progress') boards[sw].in_progress++;
            else boards[sw].todo++;
          });
          console.log(`\n📋 Active Boards in [${wsId}]:\n`, JSON.stringify(boards, null, 2));
        } else if (subAction === 'create') {
          if (!boardName) { console.error('Error: Board name required'); process.exit(1); }
          await apiRequest(`/api/workspaces/${wsId}/tasks`, {
            method: 'POST',
            body: JSON.stringify({
              title: `Kickoff: ${boardName}`,
              swimlane: boardName,
              status: 'todo',
              priority: 'low'
            })
          });
          console.log(`✅ Created board "${boardName}".`);
        } else if (subAction === 'del') {
          if (!boardName) { console.error('Error: Board name required'); process.exit(1); }
          const data = await apiRequest(`/api/workspaces/${wsId}/tasks`);
          const tasks = (data.tasks || []).filter(t => (t.swimlane || '').toLowerCase() === boardName.toLowerCase());
          for (const t of tasks) {
            try { await apiRequest(`/api/workspaces/${wsId}/tasks/${t.id}`, { method: 'DELETE' }); } catch(e) {}
          }
          console.log(`🗑️ Deleted board "${boardName}" and ${tasks.length} tasks.`);
        }
        break;
      }

      case 'doc': {
        const subAction = positional[0];
        if (subAction === 'list') {
          const data = await apiRequest(`/api/workspaces/${wsId}/docs`);
          console.log(`\n📄 Documents in [${wsId}]:\n`, JSON.stringify(data.docs || [], null, 2));
        } else if (subAction === 'create') {
          const title = positional[1] || flags.title;
          if (!title) { console.error('Error: doc title required'); process.exit(1); }
          const data = await apiRequest(`/api/workspaces/${wsId}/docs`, {
            method: 'POST',
            body: JSON.stringify({
              title,
              mode: flags.mode || 'page',
              summary: flags.summary || ''
            })
          });
          const createdDocId = data.doc?.id;
          const initialContent = flags.content || flags.text;
          if (initialContent && createdDocId) {
            await apiRequest(`/api/workspaces/${wsId}/docs/${createdDocId}/content`, {
              method: 'PUT',
              body: JSON.stringify({ text: initialContent })
            }).catch(() => null);
          }
          console.log(`📄 Created document "${data.doc?.title}" (ID: ${data.doc?.id})`);
        } else if (subAction === 'read') {
          const docId = positional[1];
          try {
            const data = await apiRequest(`/api/workspaces/${wsId}/docs/${docId}`);
            const doc = data.doc;
            if (!doc) { console.error(`Doc ${docId} not found`); process.exit(1); }
            console.log(`\n# ${doc.title} (${doc.mode})\nSummary: ${doc.summary || '(None)'}\n\n${doc.content || '(Empty content)'}\n`);
          } catch (e) {
            const data = await apiRequest(`/api/workspaces/${wsId}/docs`);
            const doc = (data.docs || []).find(d => d.id === docId);
            if (!doc) { console.error(`Doc ${docId} not found`); process.exit(1); }
            console.log(`\n# ${doc.title} (${doc.mode})\n\n${doc.summary || '(Empty content)'}\n`);
          }
        } else if (subAction === 'write' || subAction === 'update') {
          const docId = positional[1];
          const text = positional[2] || flags.content || flags.text;
          if (!docId || !text) { console.error('Usage: pmtool doc write <docId> "Document content text"'); process.exit(1); }
          if (flags.title || flags.summary) {
            await apiRequest(`/api/workspaces/${wsId}/docs/${docId}`, {
              method: 'PATCH',
              body: JSON.stringify({ title: flags.title, summary: flags.summary })
            });
          }
          await apiRequest(`/api/workspaces/${wsId}/docs/${docId}/content`, {
            method: 'PUT',
            body: JSON.stringify({ text })
          });
          console.log(`✅ Document ${docId} content successfully updated.`);
        }
        break;
      }

      case 'clear-tasks':
      case 'reset-tasks': {
        const purgeUsers = flags['purge-users'] !== undefined
          ? Boolean(flags['purge-users'])
          : (flags.all !== undefined ? Boolean(flags.all) : true);
        await apiRequest(`/api/workspaces/${wsId}/clear-all`, {
          method: 'POST',
          body: JSON.stringify({ purge_users: purgeUsers })
        });
        console.log(`⚡ Workspace [${wsId}] tasks cleared for production.`);
        if (purgeUsers) {
          console.log(`👥 Obsolete users purged. Founders (Vlad, Alice) & First-Class AI Agents (Antigravity AI, Hermes AI) active.`);
        } else {
          console.log(`👥 Tasks and comments cleared (users preserved).`);
        }
        break;
      }

      case 'team': {
        const subAction = positional[0];
        if (subAction === 'list') {
          const data = await apiRequest(`/api/users`);
          console.log(`\n👥 Team Directory:\n`, JSON.stringify(data.users || [], null, 2));
        } else if (subAction === 'add') {
          const name = positional[1];
          const email = positional[2];
          const role = positional[3] || 'member';
          if (!name || !email) { console.error('Usage: pmtool team add "Name" "Email" [role]'); process.exit(1); }
          await apiRequest(`/api/users`, {
            method: 'POST',
            body: JSON.stringify({ name, email, role })
          });
          console.log(`✅ Added team member "${name}" (${email}) with role: ${role}`);
        } else if (subAction === 'del') {
          const userId = positional[1];
          if (!userId) { console.error('Error: userId required'); process.exit(1); }
          await apiRequest(`/api/users/${userId}`, { method: 'DELETE' });
          console.log(`🗑️ Removed user ${userId}`);
        }
        break;
      }

      case 'summary': {
        const data = await apiRequest(`/api/workspaces/${wsId}/tasks`);
        const tasks = data.tasks || [];
        const total = tasks.length;
        const done = tasks.filter(t => t.status === 'done').length;
        const inProgress = tasks.filter(t => t.status === 'in_progress').length;
        const todo = tasks.filter(t => t.status === 'todo' || t.status === 'backlog').length;
        const urgent = tasks.filter(t => t.priority === 'urgent' && t.status !== 'done').length;
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        let totalHours = 0;
        tasks.forEach(t => totalHours += Number(t.estimate_hours) || 0);

        console.log(`\n📊 PMTool Workspace Executive Summary [${wsId}]:`);
        console.log(`──────────────────────────────────────────`);
        console.log(`Total Tasks:          ${total}`);
        console.log(`Completed:            ${done} (${pct}%)`);
        console.log(`In Progress:          ${inProgress}`);
        console.log(`To Do / Backlog:      ${todo}`);
        console.log(`Urgent Open:          ${urgent}`);
        console.log(`Total Estimated Time: ${totalHours} hours`);
        console.log(`──────────────────────────────────────────\n`);
        break;
      }

      case 'triage': {
        const prompt = positional.join(' ') || flags.prompt;
        if (!prompt) { console.error('Error: Provide initiative prompt or requirements'); process.exit(1); }
        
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
              priority: cleanTitle.toLowerCase().includes('urgent') || cleanTitle.toLowerCase().includes('critic') ? 'urgent' : 'low',
              assignee_name: PMTOOL_USER_NAME,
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
            assignee_name: PMTOOL_USER_NAME,
            estimate_hours: 4
          });
        }

        await apiRequest(`/api/workspaces/${wsId}/tasks/batch`, {
          method: 'POST',
          body: JSON.stringify({ tasks: createdTasks })
        });

        const docTitle = `Spec: ${createdTasks[0].title.substring(0, 40)}`;
        await apiRequest(`/api/workspaces/${wsId}/docs`, {
          method: 'POST',
          body: JSON.stringify({
            title: docTitle,
            mode: 'page',
            summary: `# ${docTitle}\n\n${prompt}\n\n### Task-uri Generate:\n` + createdTasks.map(t => `- [ ] ${t.title}`).join('\n')
          })
        });

        console.log(`🚀 AI Triaged & Dispatched successfully!`);
        console.log(`- Created ${createdTasks.length} tasks across boards`);
        console.log(`- Generated specification doc: "${docTitle}"`);
        break;
      }

      case 'mcp-call': {
        const toolName = positional[0];
        if (!toolName) { console.error('Error: Provide MCP tool name'); process.exit(1); }
        let toolArgs = {};
        if (positional[1]) {
          try {
            toolArgs = JSON.parse(positional[1]);
          } catch (e) {
            console.error('Error parsing JSON arguments for tool');
            process.exit(1);
          }
        }
        if (!toolArgs.workspaceId && !toolArgs.workspace_id) {
          toolArgs.workspaceId = wsId;
        }
        const res = await apiRequest('/mcp/tools/call', {
          method: 'POST',
          body: JSON.stringify({ name: toolName, arguments: toolArgs })
        });
        console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
        break;
      }

      case 'rocks': {
        const sub = positional[0] || 'list';
        if (sub === 'list') {
          const res = await apiRequest('/mcp/tools/call', {
            method: 'POST',
            body: JSON.stringify({ name: 'list_rocks', arguments: { workspaceId: wsId, quarter: flags.quarter, year: flags.year ? Number(flags.year) : undefined, owner: flags.owner } })
          });
          console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
        } else if (sub === 'create') {
          const title = positional.slice(1).join(' ') || flags.title;
          if (!title) { console.error('Error: Provide rock title'); process.exit(1); }
          const res = await apiRequest('/mcp/tools/call', {
            method: 'POST',
            body: JSON.stringify({ name: 'create_rock', arguments: { workspaceId: wsId, title, owner: flags.owner || PMTOOL_USER_NAME, quarter: flags.quarter, year: flags.year ? Number(flags.year) : undefined, description: flags.desc } })
          });
          console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
        }
        break;
      }

      case 'scorecard': {
        const sub = positional[0] || 'list';
        if (sub === 'list') {
          const res = await apiRequest('/mcp/tools/call', {
            method: 'POST',
            body: JSON.stringify({ name: 'list_scorecard_measurables', arguments: { workspaceId: wsId } })
          });
          console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
        } else if (sub === 'log') {
          const measurableId = positional[1];
          const val = flags.val !== undefined ? Number(flags.val) : Number(positional[2]);
          if (!measurableId || isNaN(val)) { console.error('Error: Provide measurableId and --val'); process.exit(1); }
          const res = await apiRequest('/mcp/tools/call', {
            method: 'POST',
            body: JSON.stringify({ name: 'log_scorecard_value', arguments: { workspaceId: wsId, measurableId, weekStartDate: flags.week, value: val } })
          });
          console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
        }
        break;
      }

      case 'meeting': {
        const sub = positional[0] || 'list';
        if (sub === 'list') {
          const res = await apiRequest('/mcp/tools/call', {
            method: 'POST',
            body: JSON.stringify({ name: 'list_meetings', arguments: { workspaceId: wsId, status: flags.status } })
          });
          console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
        } else if (sub === 'create') {
          const title = positional.slice(1).join(' ') || flags.title || 'Weekly Level 10 Meeting';
          const res = await apiRequest('/mcp/tools/call', {
            method: 'POST',
            body: JSON.stringify({ name: 'create_meeting', arguments: { workspaceId: wsId, title, durationMinutes: flags.duration ? Number(flags.duration) : 90 } })
          });
          console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
        }
        break;
      }

      case 'org': {
        const res = await apiRequest('/mcp/tools/call', {
          method: 'POST',
          body: JSON.stringify({ name: 'get_org_chart', arguments: { workspaceId: wsId } })
        });
        console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
        break;
      }

      case 'people': {
        const res = await apiRequest('/mcp/tools/call', {
          method: 'POST',
          body: JSON.stringify({ name: 'get_people_analyzer', arguments: { workspaceId: wsId } })
        });
        console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
        break;
      }

      case 'one-on-one': {
        const res = await apiRequest('/mcp/tools/call', {
          method: 'POST',
          body: JSON.stringify({ name: 'list_one_on_one_notes', arguments: { workspaceId: wsId, withPerson: flags.with } })
        });
        console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
        break;
      }

      case 'survey': {
        const res = await apiRequest('/mcp/tools/call', {
          method: 'POST',
          body: JSON.stringify({ name: 'list_surveys', arguments: { workspaceId: wsId } })
        });
        console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
        break;
      }

      case 'calendar': {
        const res = await apiRequest('/mcp/tools/call', {
          method: 'POST',
          body: JSON.stringify({ name: 'list_calendar_events', arguments: { workspaceId: wsId } })
        });
        console.log(res.content?.[0]?.text || JSON.stringify(res, null, 2));
        break;
      }

      default:
        console.error(`Unknown command: ${command}. Run "pmtool-cli help" for guidance.`);
        process.exit(1);
    }
  } catch (err) {
    console.error(`❌ PMTool CLI Error: ${err.message}`);
    process.exit(1);
  }
}

main();
