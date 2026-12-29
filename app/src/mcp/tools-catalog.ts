/**
 * PMTool Complete Model Context Protocol (MCP) Tool Catalog
 * Compliant with MCP 2024-11-05 Specification.
 * Provides 100% full-spectrum read & write coverage across all 14 application modules:
 * 1. Tasks & Kanban
 * 2. Comments & AI Collaboration
 * 3. Boards & Swimlanes
 * 4. Docs & Edgeless Whiteboard
 * 5. EOS Accountability Chart / Org Engine
 * 6. EOS Rocks
 * 7. Scorecards & KPI Metrics
 * 8. Level 10 Meetings & Agendas
 * 9. People Analyzer
 * 10. 1-on-1 Notes
 * 11. Surveys & Feedback
 * 12. Calendar & Events
 * 13. Tag Topology
 * 14. Workspaces & Team Members
 * 15. AI Project Architect
 */

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, any>;
    required?: string[];
  };
}

export const ALL_MCP_TOOLS: McpToolDefinition[] = [
  // ===========================================================================
  // 1. TASKS & KANBAN
  // ===========================================================================
  {
    name: 'list_tasks',
    description: 'List and filter tasks from PMTool by status, priority, swimlane, assignee, tag, search query, or overdue state.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Target workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Target workspace ID alias' },
        status: { type: 'string', enum: ['all', 'backlog', 'todo', 'in_progress', 'in_review', 'done'], description: 'Filter by task status' },
        priority: { type: 'string', enum: ['all', 'low', 'medium', 'high', 'urgent'], description: 'Filter by task priority' },
        swimlane: { type: 'string', description: 'Filter by board / swimlane title' },
        assignee: { type: 'string', description: 'Filter by assignee name or ID' },
        assignee_name: { type: 'string', description: 'Filter by assignee name' },
        tag: { type: 'string', description: 'Filter by tag label' },
        search: { type: 'string', description: 'Keyword search in title and description' },
        overdue_only: { type: 'boolean', description: 'Filter strictly overdue tasks' },
      },
    },
  },
  {
    name: 'get_task',
    description: 'Get full details of a specific task including subtasks, dependencies, comments, tags, and attachments.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Target task ID (e.g. tsk_123)' },
        task_id: { type: 'string', description: 'Target task ID alias' },
        workspaceId: { type: 'string', description: 'Target workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Target workspace ID alias' },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'create_task',
    description: 'Create a new project task with rich metadata (priority, swimlane, estimate, due/start date, color, tags, subtasks).',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Target workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Target workspace ID alias' },
        title: { type: 'string', description: 'Task title (required)' },
        description: { type: 'string', description: 'Detailed markdown notes or task instructions' },
        docId: { type: 'string', description: 'Associated documentation ID' },
        doc_id: { type: 'string', description: 'Associated documentation ID alias' },
        status: { type: 'string', enum: ['backlog', 'todo', 'in_progress', 'in_review', 'done'], default: 'todo' },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'], default: 'low' },
        swimlane: { type: 'string', description: 'Board / Swimlane name', default: 'Core Engine & Isolates' },
        assignee: { type: 'string', description: 'Assignee name or user ID' },
        assignee_name: { type: 'string', description: 'Assignee name alias' },
        start_date: { type: 'string', description: 'Start date (YYYY-MM-DD)' },
        due_date: { type: 'string', description: 'Due date (YYYY-MM-DD)' },
        estimate_hours: { type: 'number', description: 'Estimated effort in hours' },
        color: { type: 'string', description: 'Hex color for card (e.g. #3b82f6)' },
        color_mode: { type: 'string', enum: ['tint', 'solid', 'stripe'], default: 'tint' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Array of tag labels' },
        subtasks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              completed: { type: 'boolean' },
            },
          },
          description: 'Checklist / subtasks',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_task',
    description: 'Update any attribute of an existing task (status, priority, title, description, doc_id, swimlane, assignee, dates, estimate, color, tags).',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Task ID to update' },
        task_id: { type: 'string', description: 'Task ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        title: { type: 'string' },
        description: { type: 'string' },
        docId: { type: 'string' },
        doc_id: { type: 'string' },
        status: { type: 'string', enum: ['backlog', 'todo', 'in_progress', 'in_review', 'done'] },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
        swimlane: { type: 'string' },
        assignee: { type: 'string' },
        assignee_name: { type: 'string' },
        start_date: { type: 'string' },
        due_date: { type: 'string' },
        estimate_hours: { type: 'number' },
        color: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'delete_task',
    description: 'Permanently delete a task from PMTool.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Task ID to delete' },
        task_id: { type: 'string', description: 'Task ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'batch_create_tasks',
    description: 'Create multiple tasks in a structured milestone breakdown or sprint plan.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Target workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Target workspace ID alias' },
        tasks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              description: { type: 'string' },
              doc_id: { type: 'string' },
              docId: { type: 'string' },
              status: { type: 'string' },
              priority: { type: 'string' },
              assignee: { type: 'string' },
              assignee_name: { type: 'string' },
              swimlane: { type: 'string' },
              tags: { type: 'array', items: { type: 'string' } },
              due_date: { type: 'string' },
              estimate_hours: { type: 'number' },
            },
            required: ['title'],
          },
          description: 'Array of task specifications',
        },
      },
      required: ['tasks'],
    },
  },
  {
    name: 'bulk_update_tasks',
    description: 'Update multiple tasks simultaneously (e.g. mark batch completed, move to new swimlane, reassign).',
    inputSchema: {
      type: 'object',
      properties: {
        task_ids: { type: 'array', items: { type: 'string' }, description: 'Array of task IDs to update' },
        taskIds: { type: 'array', items: { type: 'string' }, description: 'Array of task IDs alias' },
        workspaceId: { type: 'string', description: 'Target workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Target workspace ID alias' },
        status: { type: 'string', enum: ['backlog', 'todo', 'in_progress', 'in_review', 'done'] },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
        swimlane: { type: 'string' },
        assignee: { type: 'string' },
        assignee_name: { type: 'string' },
      },
      required: ['task_ids'],
    },
  },
  {
    name: 'reorder_tasks',
    description: 'Reorder task display sequence on Kanban board columns or lists.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Target workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Target workspace ID alias' },
        ordered_ids: { type: 'array', items: { type: 'string' }, description: 'Ordered list of task IDs' },
        orderedIds: { type: 'array', items: { type: 'string' }, description: 'Ordered list of task IDs alias' },
        status: { type: 'string', description: 'Optional column status filter' },
      },
      required: ['ordered_ids'],
    },
  },
  {
    name: 'manage_subtasks',
    description: 'Add, toggle check/uncheck, list, or remove subtasks / checklist items within a task.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Target task ID' },
        task_id: { type: 'string', description: 'Target task ID alias' },
        action: { type: 'string', enum: ['add', 'toggle', 'remove', 'list'], description: 'Checklist action' },
        subtask_title: { type: 'string', description: 'Title of new subtask (for add)' },
        subtask_index: { type: 'number', description: '0-based index of subtask (for toggle/remove)' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['taskId', 'action'],
    },
  },
  {
    name: 'manage_dependencies',
    description: 'Link or unlink task dependencies (prerequisites / blockers) for Gantt chart critical path visualization.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Dependent task ID' },
        task_id: { type: 'string', description: 'Dependent task ID alias' },
        action: { type: 'string', enum: ['add', 'remove', 'list'], description: 'Dependency action' },
        depends_on_task_id: { type: 'string', description: 'ID of prerequisite/blocker task' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['taskId', 'action'],
    },
  },
  {
    name: 'query_tasks_by_tag',
    description: 'Query tasks filtered by universal tag or root project.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Target workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Target workspace ID alias' },
        tag: { type: 'string', description: 'Tag label to search' },
      },
      required: ['tag'],
    },
  },

  // ===========================================================================
  // 2. COMMENTS & AI COLLABORATION
  // ===========================================================================
  {
    name: 'add_task_comment',
    description: 'Post a comment, technical note, or collaborative update on a task.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Target task ID' },
        task_id: { type: 'string', description: 'Target task ID alias' },
        comment: { type: 'string', description: 'Comment or note markdown text' },
        note: { type: 'string', description: 'Comment text alias' },
        stage: { type: 'string', enum: ['planning', 'implementation', 'testing', 'verification', 'completed', 'blocked'] },
        author: { type: 'string', description: 'Author name (optional)' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['taskId', 'comment'],
    },
  },
  {
    name: 'list_task_comments',
    description: 'List all comments, mid-implementation updates, and agent activity history on a task.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Target task ID' },
        task_id: { type: 'string', description: 'Target task ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'get_task_comments',
    description: 'List all comments, mid-implementation updates, and agent activity history on a task (alias for list_task_comments).',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Target task ID' },
        task_id: { type: 'string', description: 'Target task ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'log_agent_progress',
    description: 'Log mid-implementation progress, stage transitions, or blockers as a first-class AI agent on a task.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Target task ID' },
        task_id: { type: 'string', description: 'Target task ID alias' },
        stage: { type: 'string', enum: ['planning', 'implementation', 'testing', 'verification', 'completed', 'blocked'], description: 'Current progress stage' },
        note: { type: 'string', description: 'Technical notes or progress report' },
        blockers: { type: 'string', description: 'Details of any blockers encountered' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['taskId', 'note'],
    },
  },

  // ===========================================================================
  // 3. BOARDS & SWIMLANES
  // ===========================================================================
  {
    name: 'list_boards',
    description: 'List all active boards / swimlanes in the workspace with task counts, completion rates, and status breakdowns.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
    },
  },
  {
    name: 'create_board',
    description: 'Create a new board / swimlane initiative (e.g. "Core Engine & Isolates", "Security & Compliance").',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Board / Swimlane name (required)' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        initial_tasks: { type: 'array', items: { type: 'string' }, description: 'Optional initial task titles' },
      },
      required: ['name'],
    },
  },
  {
    name: 'update_board',
    description: 'Rename an existing board / swimlane across all its associated tasks.',
    inputSchema: {
      type: 'object',
      properties: {
        old_name: { type: 'string', description: 'Current board / swimlane name' },
        new_name: { type: 'string', description: 'New board / swimlane name' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['old_name', 'new_name'],
    },
  },
  {
    name: 'rename_board',
    description: 'Rename an existing board / swimlane across all its associated tasks (alias for update_board).',
    inputSchema: {
      type: 'object',
      properties: {
        old_name: { type: 'string', description: 'Current board / swimlane name' },
        oldName: { type: 'string', description: 'Current board / swimlane name alias' },
        new_name: { type: 'string', description: 'New board / swimlane name' },
        newName: { type: 'string', description: 'New board / swimlane name alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['old_name', 'new_name'],
    },
  },
  {
    name: 'delete_board',
    description: 'Delete a board / swimlane and either clean up its tasks or move them to General.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Board / Swimlane name to delete' },
        delete_tasks: { type: 'boolean', description: 'If true, deletes associated tasks; if false, moves them to General (default: false)' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['name'],
    },
  },

  // ===========================================================================
  // 4. DOCS & EDGELESS WHITEBOARD
  // ===========================================================================
  {
    name: 'list_docs',
    description: 'List all documents, specifications, and edgeless whiteboard canvasses in the workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
    },
  },
  {
    name: 'read_doc',
    description: 'Read document metadata and full markdown / canvas text content.',
    inputSchema: {
      type: 'object',
      properties: {
        docId: { type: 'string', description: 'Document ID' },
        doc_id: { type: 'string', description: 'Document ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['docId'],
    },
  },
  {
    name: 'get_doc',
    description: 'Get document metadata and full markdown / canvas text content (alias for read_doc).',
    inputSchema: {
      type: 'object',
      properties: {
        docId: { type: 'string', description: 'Document ID' },
        doc_id: { type: 'string', description: 'Document ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['docId'],
    },
  },
  {
    name: 'search_docs',
    description: 'Search documents and whiteboard pages in a workspace by keyword.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search term or keyword' },
        workspaceId: { type: 'string', description: 'Target workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Target workspace ID alias' },
      },
      required: ['query'],
    },
  },
  {
    name: 'create_doc',
    description: 'Create a new document, specification page, or edgeless whiteboard canvas in PMTool.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Document title' },
        mode: { type: 'string', enum: ['page', 'edgeless'], default: 'page', description: 'Doc mode: page or edgeless canvas' },
        summary: { type: 'string', description: 'Executive summary or initial notes' },
        content: { type: 'string', description: 'Initial markdown or canvas text content' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_doc',
    description: 'Update document metadata (title, summary, mode) or replace full document content.',
    inputSchema: {
      type: 'object',
      properties: {
        docId: { type: 'string', description: 'Document ID to update' },
        doc_id: { type: 'string', description: 'Document ID alias' },
        title: { type: 'string' },
        mode: { type: 'string', enum: ['page', 'edgeless'] },
        summary: { type: 'string' },
        content: { type: 'string', description: 'Full text content to set' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['docId'],
    },
  },
  {
    name: 'append_to_doc',
    description: 'Append text, notes, or section specifications to a document or whiteboard.',
    inputSchema: {
      type: 'object',
      properties: {
        docId: { type: 'string', description: 'Document ID' },
        doc_id: { type: 'string', description: 'Document ID alias' },
        text: { type: 'string', description: 'Text content to append' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['docId', 'text'],
    },
  },
  {
    name: 'append_doc_text',
    description: 'Append text, notes, or section specifications to a document or whiteboard (alias for append_to_doc).',
    inputSchema: {
      type: 'object',
      properties: {
        docId: { type: 'string', description: 'Document ID' },
        doc_id: { type: 'string', description: 'Document ID alias' },
        text: { type: 'string', description: 'Text content to append' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['docId', 'text'],
    },
  },
  {
    name: 'delete_doc',
    description: 'Permanently delete a document from the workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        docId: { type: 'string', description: 'Document ID to delete' },
        doc_id: { type: 'string', description: 'Document ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['docId'],
    },
  },

  // ===========================================================================
  // 5. EOS ACCOUNTABILITY CHART / ORG ENGINE
  // ===========================================================================
  {
    name: 'list_org_charts',
    description: 'List all EOS accountability charts (primary, drafts, departmental) in the workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
    },
  },
  {
    name: 'get_org_chart',
    description: 'Get full accountability chart with complete seat tree, roles, assignments, and GWC status.',
    inputSchema: {
      type: 'object',
      properties: {
        chartId: { type: 'string', description: 'Chart ID (or "primary" for default primary chart)' },
        chart_id: { type: 'string', description: 'Chart ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
    },
  },
  {
    name: 'create_org_chart',
    description: 'Create a new EOS accountability chart (title, description, chart_type).',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Chart title (required)' },
        description: { type: 'string', description: 'Optional description' },
        chart_type: { type: 'string', enum: ['primary', 'draft', 'department'], default: 'draft' },
        chartType: { type: 'string', enum: ['primary', 'draft', 'department'] },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_org_chart',
    description: 'Update accountability chart metadata (title, description, chart_type).',
    inputSchema: {
      type: 'object',
      properties: {
        chartId: { type: 'string', description: 'Chart ID to update' },
        chart_id: { type: 'string', description: 'Chart ID alias' },
        title: { type: 'string' },
        description: { type: 'string' },
        chart_type: { type: 'string', enum: ['primary', 'draft', 'department'] },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['chartId'],
    },
  },
  {
    name: 'delete_org_chart',
    description: 'Delete an accountability chart.',
    inputSchema: {
      type: 'object',
      properties: {
        chartId: { type: 'string', description: 'Chart ID to delete' },
        chart_id: { type: 'string', description: 'Chart ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['chartId'],
    },
  },
  {
    name: 'publish_org_chart',
    description: 'Promote a draft accountability chart to be the primary organization chart.',
    inputSchema: {
      type: 'object',
      properties: {
        chartId: { type: 'string', description: 'Chart ID to publish' },
        chart_id: { type: 'string', description: 'Chart ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['chartId'],
    },
  },
  {
    name: 'duplicate_org_chart',
    description: 'Duplicate an accountability chart for what-if scenario planning or departmental breakdown.',
    inputSchema: {
      type: 'object',
      properties: {
        chartId: { type: 'string', description: 'Source Chart ID' },
        chart_id: { type: 'string', description: 'Source Chart ID alias' },
        title: { type: 'string', description: 'Title for duplicate chart' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['chartId', 'title'],
    },
  },
  {
    name: 'list_org_seats',
    description: 'List all seats in an accountability chart with roles, assignees, and hierarchy.',
    inputSchema: {
      type: 'object',
      properties: {
        chartId: { type: 'string', description: 'Target Chart ID (or "primary")' },
        chart_id: { type: 'string', description: 'Target Chart ID alias' },
        department: { type: 'string', description: 'Filter by department' },
        assignee_id: { type: 'string', description: 'Filter by assignee ID' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
    },
  },
  {
    name: 'create_org_seat',
    description: 'Create a seat in an EOS accountability chart with up to 5 core roles, department, and parent seat.',
    inputSchema: {
      type: 'object',
      properties: {
        chartId: { type: 'string', description: 'Target Chart ID (or "primary")' },
        chart_id: { type: 'string', description: 'Target Chart ID alias' },
        title: { type: 'string', description: 'Seat / Role title (required)' },
        department: { type: 'string', description: 'Department name', default: 'Leadership' },
        assignee_id: { type: 'string', description: 'User ID of assigned team member' },
        assigneeId: { type: 'string', description: 'User ID alias' },
        parent_seat_id: { type: 'string', description: 'ID of parent supervisory seat' },
        parentSeatId: { type: 'string', description: 'ID of parent seat alias' },
        roles: { type: 'array', items: { type: 'string' }, description: 'Up to 5 core responsibilities/roles' },
        order_index: { type: 'number', description: 'Display order index' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_org_seat',
    description: 'Update seat title, department, assignee, parent seat, roles, or GWC evaluation status.',
    inputSchema: {
      type: 'object',
      properties: {
        chartId: { type: 'string', description: 'Chart ID (or "primary")' },
        chart_id: { type: 'string', description: 'Chart ID alias' },
        seatId: { type: 'string', description: 'Seat ID to update' },
        seat_id: { type: 'string', description: 'Seat ID alias' },
        title: { type: 'string' },
        department: { type: 'string' },
        assignee_id: { type: 'string' },
        assigneeId: { type: 'string' },
        parent_seat_id: { type: 'string' },
        parentSeatId: { type: 'string' },
        roles: { type: 'array', items: { type: 'string' }, description: 'Up to 5 core responsibilities' },
        gwc_status: { type: 'string', enum: ['meets_bar', 'below_bar', 'pending'] },
        gwcStatus: { type: 'string', enum: ['meets_bar', 'below_bar', 'pending'] },
        order_index: { type: 'number' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['seatId'],
    },
  },
  {
    name: 'delete_org_seat',
    description: 'Remove a seat from an accountability chart.',
    inputSchema: {
      type: 'object',
      properties: {
        chartId: { type: 'string', description: 'Chart ID (or "primary")' },
        chart_id: { type: 'string', description: 'Chart ID alias' },
        seatId: { type: 'string', description: 'Seat ID to delete' },
        seat_id: { type: 'string', description: 'Seat ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['seatId'],
    },
  },

  // ===========================================================================
  // 6. EOS ROCKS
  // ===========================================================================
  {
    name: 'get_rocks',
    description: 'Get quarterly EOS Rocks for the workspace and team, including milestone progress and tracking status.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        teamId: { type: 'string', description: 'Team identifier (leadership, engineering, sales, marketing, operations, finance)', default: 'leadership' },
        team_id: { type: 'string', description: 'Team identifier alias' },
        quarter: { type: 'string', description: 'Quarter filter (e.g. Q1 2026)' },
        status: { type: 'string', enum: ['all', 'on_track', 'off_track', 'complete'] },
      },
    },
  },
  {
    name: 'list_rocks',
    description: 'List quarterly EOS Rocks as an array for the workspace and team (alias for get_rocks).',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        teamId: { type: 'string', description: 'Team identifier (leadership, engineering, sales, marketing, operations, finance)', default: 'leadership' },
        team_id: { type: 'string', description: 'Team identifier alias' },
        quarter: { type: 'string', description: 'Quarter filter (e.g. Q1 2026)' },
        year: { type: 'number', description: 'Year filter (e.g. 2026)' },
        owner: { type: 'string', description: 'Owner filter' },
        status: { type: 'string', enum: ['all', 'on_track', 'off_track', 'complete'] },
      },
    },
  },
  {
    name: 'create_rock',
    description: 'Create a quarterly 90-day priority (EOS Rock) with milestones and owner.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        title: { type: 'string', description: 'Rock title (required)' },
        description: { type: 'string', description: 'Description or SMART criteria' },
        type: { type: 'string', enum: ['company', 'individual'], default: 'company' },
        ownerName: { type: 'string', description: 'Rock owner name (e.g. Vlad)' },
        owner_name: { type: 'string', description: 'Rock owner name alias' },
        dueDate: { type: 'string', description: 'Due date (YYYY-MM-DD)' },
        due_date: { type: 'string', description: 'Due date alias' },
        quarter: { type: 'string', description: 'Target quarter (default: Q1 2026)' },
        milestones: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              status: { type: 'string', enum: ['pending', 'completed'] },
              dueDate: { type: 'string' },
            },
            required: ['title'],
          },
          description: 'Initial milestones',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_rock',
    description: 'Update rock status (on_track, off_track, complete), title, description, owner, or due date.',
    inputSchema: {
      type: 'object',
      properties: {
        rockId: { type: 'string', description: 'Target Rock ID' },
        rock_id: { type: 'string', description: 'Target Rock ID alias' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        title: { type: 'string' },
        description: { type: 'string' },
        status: { type: 'string', enum: ['on_track', 'off_track', 'complete'] },
        ownerName: { type: 'string' },
        owner_name: { type: 'string' },
        dueDate: { type: 'string' },
        due_date: { type: 'string' },
      },
      required: ['rockId'],
    },
  },
  {
    name: 'delete_rock',
    description: 'Permanently delete an EOS Rock.',
    inputSchema: {
      type: 'object',
      properties: {
        rockId: { type: 'string', description: 'Rock ID to delete' },
        rock_id: { type: 'string', description: 'Rock ID alias' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['rockId'],
    },
  },
  {
    name: 'manage_rock_milestones',
    description: 'Add, toggle check/uncheck, or remove a milestone from an EOS Rock.',
    inputSchema: {
      type: 'object',
      properties: {
        rockId: { type: 'string', description: 'Target Rock ID' },
        rock_id: { type: 'string', description: 'Target Rock ID alias' },
        action: { type: 'string', enum: ['add', 'toggle', 'remove', 'list'], description: 'Milestone action' },
        title: { type: 'string', description: 'Milestone title (for add)' },
        milestoneId: { type: 'string', description: 'Milestone ID (for toggle/remove)' },
        milestone_id: { type: 'string', description: 'Milestone ID alias' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['rockId', 'action'],
    },
  },
  {
    name: 'add_rock_comment',
    description: 'Post a progress update or comment on an EOS Rock.',
    inputSchema: {
      type: 'object',
      properties: {
        rockId: { type: 'string', description: 'Target Rock ID' },
        rock_id: { type: 'string', description: 'Target Rock ID alias' },
        comment: { type: 'string', description: 'Comment text or markdown update' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['rockId', 'comment'],
    },
  },
  {
    name: 'convert_rock_to_task',
    description: 'Convert an EOS Rock into a formal PMTool project task on the Kanban board.',
    inputSchema: {
      type: 'object',
      properties: {
        rockId: { type: 'string', description: 'Target Rock ID' },
        rock_id: { type: 'string', description: 'Target Rock ID alias' },
        swimlane: { type: 'string', description: 'Board/Swimlane to place task into (default: EOS Rocks)' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['rockId'],
    },
  },
  {
    name: 'drop_rock_to_issues',
    description: 'Drop an off-track EOS Rock into the Level 10 Meeting Issues / IDS queue.',
    inputSchema: {
      type: 'object',
      properties: {
        rockId: { type: 'string', description: 'Target Rock ID' },
        rock_id: { type: 'string', description: 'Target Rock ID alias' },
        reason: { type: 'string', description: 'Reason for dropping to issues' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['rockId'],
    },
  },

  // ===========================================================================
  // 7. SCORECARDS & KPI METRICS
  // ===========================================================================
  {
    name: 'get_scorecard',
    description: 'Get weekly KPI scorecard measurables, targets, status indicators, and historical entries.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        teamId: { type: 'string', description: 'Team identifier (leadership, engineering, sales, marketing, operations, finance)', default: 'leadership' },
        team_id: { type: 'string', description: 'Team identifier alias' },
      },
    },
  },
  {
    name: 'list_scorecard_measurables',
    description: 'List weekly KPI scorecard measurables and targets as an array for the team (alias for get_scorecard).',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        teamId: { type: 'string', description: 'Team identifier (default: leadership)' },
        team_id: { type: 'string', description: 'Team identifier alias' },
      },
    },
  },
  {
    name: 'create_scorecard_measurable',
    description: 'Create a new measurable / KPI metric on the team scorecard (alias for create_measurable).',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        title: { type: 'string', description: 'Metric title (e.g. "Weekly Active Users", "Gross Margin %")' },
        owner: { type: 'string', description: 'Metric owner name' },
        ownerName: { type: 'string', description: 'Metric owner name' },
        owner_name: { type: 'string', description: 'Metric owner name alias' },
        target: { type: 'number', description: 'Target threshold value' },
        operator: { type: 'string', enum: ['>=', '<=', '==', 'between'], default: '>=' },
        comparison: { type: 'string', description: 'Comparison alias (lte, gte, etc.)' },
        cadence: { type: 'string', enum: ['weekly', 'monthly', 'quarterly'], default: 'weekly' },
        unit: { type: 'string', description: 'Unit symbol ($, %, count, ms)' },
        color: { type: 'string', description: 'Hex color for chart line' },
      },
      required: ['title'],
    },
  },
  {
    name: 'create_measurable',
    description: 'Add a new measurable / KPI metric to the team scorecard.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        title: { type: 'string', description: 'Metric title (e.g. "Weekly Active Users", "Gross Margin %")' },
        ownerName: { type: 'string', description: 'Metric owner name (e.g. Vlad)' },
        owner_name: { type: 'string', description: 'Metric owner name alias' },
        target: { type: 'number', description: 'Target threshold value' },
        operator: { type: 'string', enum: ['>=', '<=', '==', 'between'], default: '>=' },
        cadence: { type: 'string', enum: ['weekly', 'monthly', 'quarterly'], default: 'weekly' },
        unit: { type: 'string', description: 'Unit symbol ($, %, count, ms)' },
        color: { type: 'string', description: 'Hex color for chart line' },
      },
      required: ['title', 'target'],
    },
  },
  {
    name: 'update_measurable',
    description: 'Update measurable definition, target value, operator, owner, or unit.',
    inputSchema: {
      type: 'object',
      properties: {
        measurableId: { type: 'string', description: 'Target Measurable ID' },
        measurable_id: { type: 'string', description: 'Target Measurable ID alias' },
        title: { type: 'string' },
        target: { type: 'number' },
        operator: { type: 'string', enum: ['>=', '<=', '==', 'between'] },
        ownerName: { type: 'string' },
        owner_name: { type: 'string' },
        unit: { type: 'string' },
        cadence: { type: 'string' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['measurableId'],
    },
  },
  {
    name: 'delete_measurable',
    description: 'Remove a measurable from the team scorecard.',
    inputSchema: {
      type: 'object',
      properties: {
        measurableId: { type: 'string', description: 'Measurable ID to remove' },
        measurable_id: { type: 'string', description: 'Measurable ID alias' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['measurableId'],
    },
  },
  {
    name: 'record_scorecard_entry',
    description: 'Record or update actual numerical value for a scorecard measurable for a specific week.',
    inputSchema: {
      type: 'object',
      properties: {
        measurableId: { type: 'string', description: 'Target Measurable ID' },
        measurable_id: { type: 'string', description: 'Target Measurable ID alias' },
        weekKey: { type: 'string', description: 'Week key (e.g. w_13) or ISO date (YYYY-MM-DD)' },
        week_key: { type: 'string', description: 'Week key alias' },
        value: { type: 'number', description: 'Actual recorded numerical value' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['measurableId', 'value'],
    },
  },
  {
    name: 'log_scorecard_value',
    description: 'Log a weekly numeric value for a scorecard measurable (alias for record_scorecard_entry).',
    inputSchema: {
      type: 'object',
      properties: {
        measurableId: { type: 'string', description: 'Target measurable ID' },
        measurable_id: { type: 'string', description: 'Target measurable ID alias' },
        value: { type: 'number', description: 'Numeric value to record' },
        weekStartDate: { type: 'string', description: 'Week start date (YYYY-MM-DD)' },
        week_start_date: { type: 'string', description: 'Week start date alias' },
        week: { type: 'string', description: 'Week start date alias' },
        weekKey: { type: 'string', description: 'Week key alias' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['measurableId', 'value'],
    },
  },

  // ===========================================================================
  // 8. LEVEL 10 MEETINGS & AGENDAS
  // ===========================================================================
  {
    name: 'list_meetings',
    description: 'List Level 10 and team agenda meetings (status: planned, in_progress, completed).',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        teamId: { type: 'string', description: 'Team identifier (default: leadership)' },
        team_id: { type: 'string', description: 'Team identifier alias' },
        status: { type: 'string', enum: ['all', 'planned', 'in_progress', 'completed'] },
      },
    },
  },
  {
    name: 'get_meeting',
    description: 'Get full details of a Level 10 meeting including timed agenda sections, issues/IDS, action items, and ratings.',
    inputSchema: {
      type: 'object',
      properties: {
        meetingId: { type: 'string', description: 'Target Meeting ID' },
        meeting_id: { type: 'string', description: 'Target Meeting ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['meetingId'],
    },
  },
  {
    name: 'create_meeting',
    description: 'Create a new Level 10 or team meeting with predefined EOS agenda sections.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Meeting title (required)' },
        meeting_type: { type: 'string', enum: ['l10', 'one_on_one', 'quarterly_pulsing', 'standup'], default: 'l10' },
        meetingType: { type: 'string', enum: ['l10', 'one_on_one', 'quarterly_pulsing', 'standup'] },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        team_id: { type: 'string', description: 'Team ID alias' },
        scheduled_at: { type: 'string', description: 'Scheduled date and time (ISO string or YYYY-MM-DD HH:mm)' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_meeting',
    description: 'Update meeting title, status, or scheduled time.',
    inputSchema: {
      type: 'object',
      properties: {
        meetingId: { type: 'string', description: 'Meeting ID to update' },
        meeting_id: { type: 'string', description: 'Meeting ID alias' },
        title: { type: 'string' },
        status: { type: 'string', enum: ['planned', 'in_progress', 'completed'] },
        scheduled_at: { type: 'string' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['meetingId'],
    },
  },
  {
    name: 'start_meeting',
    description: 'Start a planned meeting, recording start timestamp and putting agenda into in_progress state.',
    inputSchema: {
      type: 'object',
      properties: {
        meetingId: { type: 'string', description: 'Meeting ID to start' },
        meeting_id: { type: 'string', description: 'Meeting ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['meetingId'],
    },
  },
  {
    name: 'advance_meeting_section',
    description: 'Advance meeting to the next agenda section (Good News -> Scorecard -> Rocks -> Headlines -> To-Do -> IDS -> Conclude).',
    inputSchema: {
      type: 'object',
      properties: {
        meetingId: { type: 'string', description: 'Meeting ID' },
        meeting_id: { type: 'string', description: 'Meeting ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['meetingId'],
    },
  },
  {
    name: 'update_meeting_section',
    description: 'Update items or issues for a specific agenda section of a Level 10 meeting.',
    inputSchema: {
      type: 'object',
      properties: {
        meetingId: { type: 'string', description: 'Meeting ID' },
        meeting_id: { type: 'string', description: 'Meeting ID alias' },
        sectionId: { type: 'string', description: 'Section identifier (e.g. ids, scorecard, rocks)' },
        section_id: { type: 'string', description: 'Section identifier alias' },
        items: { type: 'array', description: 'Items or issues to add to the section' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['meetingId', 'sectionId'],
    },
  },
  {
    name: 'create_meeting_action_item',
    description: 'Create an action item / to-do from a meeting and optionally synchronize it directly to a PMTool task.',
    inputSchema: {
      type: 'object',
      properties: {
        meetingId: { type: 'string', description: 'Meeting ID' },
        meeting_id: { type: 'string', description: 'Meeting ID alias' },
        title: { type: 'string', description: 'Action item title (required)' },
        assignee_id: { type: 'string', description: 'Assignee user ID' },
        due_date: { type: 'string', description: 'Due date (YYYY-MM-DD)' },
        sync_to_tasks: { type: 'boolean', description: 'Whether to create a real task on the board (default: true)' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['meetingId', 'title'],
    },
  },
  {
    name: 'update_meeting_action_item',
    description: 'Update completion status or details of a meeting action item.',
    inputSchema: {
      type: 'object',
      properties: {
        meetingId: { type: 'string', description: 'Meeting ID' },
        meeting_id: { type: 'string', description: 'Meeting ID alias' },
        actionId: { type: 'string', description: 'Action item ID' },
        action_id: { type: 'string', description: 'Action item ID alias' },
        completed: { type: 'boolean', description: 'Completion status' },
        title: { type: 'string' },
        due_date: { type: 'string' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['meetingId', 'actionId'],
    },
  },
  {
    name: 'rate_meeting',
    description: 'Submit an EOS meeting rating (1-10) and feedback during the Conclude section.',
    inputSchema: {
      type: 'object',
      properties: {
        meetingId: { type: 'string', description: 'Meeting ID' },
        meeting_id: { type: 'string', description: 'Meeting ID alias' },
        rating: { type: 'number', description: 'Rating from 1 to 10 (required)' },
        feedback: { type: 'string', description: 'Optional feedback notes' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['meetingId', 'rating'],
    },
  },
  {
    name: 'complete_meeting',
    description: 'Conclude and complete an in-progress meeting, archiving completion timestamp and computing average rating.',
    inputSchema: {
      type: 'object',
      properties: {
        meetingId: { type: 'string', description: 'Meeting ID to complete' },
        meeting_id: { type: 'string', description: 'Meeting ID alias' },
        rating: { type: 'number', description: 'Optional concluding rating' },
        feedback: { type: 'string', description: 'Optional concluding feedback' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['meetingId'],
    },
  },
  {
    name: 'conclude_meeting',
    description: 'Conclude and finalize a Level 10 meeting, recording attendee ratings and concluding notes (alias for complete_meeting).',
    inputSchema: {
      type: 'object',
      properties: {
        meetingId: { type: 'string', description: 'Meeting ID to complete' },
        meeting_id: { type: 'string', description: 'Meeting ID alias' },
        rating: { type: 'number', description: 'Final meeting rating from 1 to 10' },
        feedback: { type: 'string', description: 'Meeting conclusion feedback' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['meetingId'],
    },
  },
  {
    name: 'delete_meeting',
    description: 'Delete a meeting record from the workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        meetingId: { type: 'string', description: 'Meeting ID to delete' },
        meeting_id: { type: 'string', description: 'Meeting ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['meetingId'],
    },
  },

  // ===========================================================================
  // 9. PEOPLE ANALYZER
  // ===========================================================================
  {
    name: 'get_people_analyzer_matrix',
    description: 'Get EOS People Analyzer evaluation matrix, Core Values marks, GWC ratings, and Bar compliance for team members.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        period: { type: 'string', description: 'Evaluation period filter (e.g. Q1 2026)' },
        teamId: { type: 'string', description: 'Team identifier (default: leadership)' },
      },
    },
  },
  {
    name: 'get_people_analyzer',
    description: 'Get EOS People Analyzer evaluation matrix, Bar standard, and employee ratings (alias for get_people_analyzer_matrix).',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        period: { type: 'string', description: 'Evaluation period filter (e.g. Q1 2026)' },
        teamId: { type: 'string', description: 'Team identifier (default: leadership)' },
      },
    },
  },
  {
    name: 'get_people_analyzer_bar',
    description: 'Get current Bar standard thresholds (min +, max +/-, max -, require all GWC yes).',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
      },
    },
  },
  {
    name: 'update_people_analyzer_bar',
    description: 'Update the Bar standard thresholds for the team.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        teamId: { type: 'string', description: 'Team ID (default: leadership)' },
        min_plus: { type: 'number', description: 'Minimum "+" marks required (default: 3)' },
        minPlus: { type: 'number' },
        max_plus_minus: { type: 'number', description: 'Maximum "+/-" marks allowed (default: 2)' },
        maxPlusMinus: { type: 'number' },
        max_minus: { type: 'number', description: 'Maximum "-" marks allowed (default: 0)' },
        maxMinus: { type: 'number' },
        require_all_gwc_yes: { type: 'boolean', description: 'Require all GWC evaluations to be YES (default: true)' },
        requireAllGwcYes: { type: 'boolean' },
      },
    },
  },
  {
    name: 'record_people_evaluation',
    description: 'Record or update a People Analyzer evaluation for a team member (Core Values marks + GWC ratings).',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        userId: { type: 'string', description: 'User ID of evaluated team member (required)' },
        user_id: { type: 'string', description: 'User ID alias' },
        period: { type: 'string', description: 'Evaluation period (e.g. Q1 2026)', default: 'Q1 2026' },
        core_values_marks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              value: { type: 'string' },
              self: { type: 'string', enum: ['+', '+/-', '-'] },
              manager: { type: 'string', enum: ['+', '+/-', '-'] },
              notes: { type: 'string' },
            },
            required: ['value', 'manager'],
          },
          description: 'Core Values marks array',
        },
        gwc_ratings: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              role: { type: 'string' },
              g: { type: 'string', enum: ['Y', 'N'] },
              w: { type: 'string', enum: ['Y', 'N'] },
              c: { type: 'string', enum: ['Y', 'N'] },
              notes: { type: 'string' },
            },
            required: ['role', 'g', 'w', 'c'],
          },
          description: 'Gets it, Wants it, Capacity to do it ratings',
        },
        notes: { type: 'string', description: 'Overall qualitative evaluation notes' },
      },
      required: ['userId'],
    },
  },
  {
    name: 'record_people_analyzer_rating',
    description: 'Record Core Values marks and GWC ratings for a team member in People Analyzer (alias for record_people_evaluation).',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        userId: { type: 'string', description: 'User ID of evaluated team member' },
        user_id: { type: 'string', description: 'User ID alias' },
        personName: { type: 'string', description: 'Person name alias' },
        person_name: { type: 'string', description: 'Person name alias' },
        period: { type: 'string', description: 'Evaluation period (default: Q1 2026)' },
        valuesRatings: { type: 'object', description: 'Key-value map of core values to ratings (+, +/-, -)' },
        core_values_marks: { type: 'array', description: 'Core Values marks array' },
        getsIt: { type: 'boolean', description: 'Gets it (G) rating' },
        wantsIt: { type: 'boolean', description: 'Wants it (W) rating' },
        capacity: { type: 'boolean', description: 'Capacity to do it (C) rating' },
        gwc_ratings: { type: 'array', description: 'Detailed GWC ratings array' },
        notes: { type: 'string', description: 'Evaluation notes' },
      },
    },
  },
  {
    name: 'list_people_strikes',
    description: 'List Three-Strike Progression records in the workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        userId: { type: 'string', description: 'Filter by employee user ID' },
        user_id: { type: 'string', description: 'User ID alias' },
        status: { type: 'string', enum: ['all', 'active', 'resolved', 'escalated'] },
      },
    },
  },
  {
    name: 'create_people_strike',
    description: 'Issue a formal Strike record (Strike 1, 2, or 3) with expectations and review date.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        userId: { type: 'string', description: 'Employee user ID (required)' },
        user_id: { type: 'string', description: 'Employee user ID alias' },
        strike_number: { type: 'number', enum: [1, 2, 3], default: 1 },
        strikeLevel: { type: 'number', enum: [1, 2, 3] },
        issue_description: { type: 'string', description: 'Specific issue description (required)' },
        expectations: { type: 'string', description: 'Clear behavioral or performance expectations' },
        target_date: { type: 'string', description: 'Review target date (YYYY-MM-DD)' },
        reason_type: { type: 'string', enum: ['core_values', 'gwc', 'both'], default: 'core_values' },
      },
      required: ['userId', 'issue_description'],
    },
  },
  {
    name: 'update_people_strike',
    description: 'Update a strike record (mark resolved, escalated, or add resolution notes).',
    inputSchema: {
      type: 'object',
      properties: {
        strikeId: { type: 'string', description: 'Strike ID to update' },
        strike_id: { type: 'string', description: 'Strike ID alias' },
        status: { type: 'string', enum: ['active', 'resolved', 'escalated'] },
        resolution_notes: { type: 'string', description: 'Notes on resolution or outcome' },
        resolution_type: { type: 'string', enum: ['cleared', 'reassigned', 'separated'] },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['strikeId'],
    },
  },

  // ===========================================================================
  // 10. 1-ON-1 NOTES
  // ===========================================================================
  {
    name: 'list_one_on_ones',
    description: 'List 1-on-1 and quarterly conversation notes for manager/employee pairs.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        manager_id: { type: 'string', description: 'Filter by manager user ID' },
        employee_id: { type: 'string', description: 'Filter by employee user ID' },
      },
    },
  },
  {
    name: 'list_one_on_one_notes',
    description: 'List 1-on-1 and quarterly conversation notes for manager/employee pairs (alias for list_one_on_ones).',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        manager_id: { type: 'string', description: 'Filter by manager user ID' },
        employee_id: { type: 'string', description: 'Filter by employee user ID' },
        withPerson: { type: 'string', description: 'Filter by employee / person name' },
      },
    },
  },
  {
    name: 'create_one_on_one_note',
    description: 'Record a structured 1-on-1 meeting note with discussion points, action items, and SBI feedback.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        employee_id: { type: 'string', description: 'Employee user ID (required)' },
        employeeId: { type: 'string', description: 'Employee user ID alias' },
        manager_id: { type: 'string', description: 'Manager user ID' },
        managerId: { type: 'string', description: 'Manager user ID alias' },
        meeting_date: { type: 'string', description: 'Meeting date (YYYY-MM-DD)' },
        note: { type: 'string', description: 'Main summary note (required)' },
        discussion_points: { type: 'array', items: { type: 'string' }, description: 'Key talking points' },
        action_items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              text: { type: 'string' },
              dueDate: { type: 'string' },
              syncToTasks: { type: 'boolean' },
            },
            required: ['text'],
          },
          description: 'Follow-up action items',
        },
        sbi_feedback: {
          type: 'object',
          properties: {
            situation: { type: 'string' },
            behavior: { type: 'string' },
            impact: { type: 'string' },
          },
          description: 'Situation-Behavior-Impact coaching model data',
        },
      },
      required: ['employee_id', 'note'],
    },
  },
  {
    name: 'sync_one_on_one_actions',
    description: 'Synchronize action items from a 1-on-1 conversation note directly into PMTool tasks.',
    inputSchema: {
      type: 'object',
      properties: {
        noteId: { type: 'string', description: '1-on-1 Note ID' },
        note_id: { type: 'string', description: '1-on-1 Note ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['noteId'],
    },
  },

  // ===========================================================================
  // 11. SURVEYS & FEEDBACK
  // ===========================================================================
  {
    name: 'list_surveys',
    description: 'List employee pulse surveys in the workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        status: { type: 'string', enum: ['all', 'draft', 'active', 'closed'] },
      },
    },
  },
  {
    name: 'get_survey',
    description: 'Get details and questions for a specific pulse survey.',
    inputSchema: {
      type: 'object',
      properties: {
        surveyId: { type: 'string', description: 'Target Survey ID' },
        survey_id: { type: 'string', description: 'Target Survey ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['surveyId'],
    },
  },
  {
    name: 'create_survey',
    description: 'Create a new employee pulse survey with rating questions and anonymity threshold.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Survey title (required)' },
        description: { type: 'string', description: 'Survey description or instructions' },
        questions: { type: 'array', items: { type: 'string' }, description: 'Array of survey questions (rated 1-5)' },
        anonymity_threshold: { type: 'number', description: 'Minimum responses required before results are unlocked (default: 3)' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['title', 'questions'],
    },
  },
  {
    name: 'submit_survey_response',
    description: 'Submit an anonymous response to a pulse survey. Strictly enforces zero user_id tracking.',
    inputSchema: {
      type: 'object',
      properties: {
        surveyId: { type: 'string', description: 'Target Survey ID' },
        survey_id: { type: 'string', description: 'Target Survey ID alias' },
        answers: { type: 'array', items: { type: 'number' }, description: 'Array of numerical ratings (1-5) matching question count' },
      },
      required: ['surveyId', 'answers'],
    },
  },
  {
    name: 'get_survey_results',
    description: 'Get aggregated results and averages for a pulse survey. Protected by anonymity threshold.',
    inputSchema: {
      type: 'object',
      properties: {
        surveyId: { type: 'string', description: 'Target Survey ID' },
        survey_id: { type: 'string', description: 'Target Survey ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['surveyId'],
    },
  },
  {
    name: 'close_survey',
    description: 'Close an active survey to stop accepting new submissions.',
    inputSchema: {
      type: 'object',
      properties: {
        surveyId: { type: 'string', description: 'Target Survey ID' },
        survey_id: { type: 'string', description: 'Target Survey ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['surveyId'],
    },
  },

  // ===========================================================================
  // 12. CALENDAR & EVENTS
  // ===========================================================================
  {
    name: 'list_calendar_connections',
    description: 'List linked calendar connections (Google, Microsoft, CalDAV) for the active user.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
    },
  },
  {
    name: 'list_calendars',
    description: 'List calendars available under a specific calendar connection.',
    inputSchema: {
      type: 'object',
      properties: {
        connectionId: { type: 'string', description: 'Connection ID' },
        connection_id: { type: 'string', description: 'Connection ID alias' },
      },
      required: ['connectionId'],
    },
  },
  {
    name: 'list_calendar_events',
    description: 'List scheduled calendar events within a time window.',
    inputSchema: {
      type: 'object',
      properties: {
        calendarId: { type: 'string', description: 'Calendar ID' },
        calendar_id: { type: 'string', description: 'Calendar ID alias' },
        start_time: { type: 'string', description: 'Start time ISO string (e.g. 2026-01-01T00:00:00Z)' },
        end_time: { type: 'string', description: 'End time ISO string (e.g. 2026-01-31T23:59:59Z)' },
      },
    },
  },
  {
    name: 'create_calendar_event',
    description: 'Create a new calendar event with meeting link, attendees, and schedule.',
    inputSchema: {
      type: 'object',
      properties: {
        calendarId: { type: 'string', description: 'Calendar ID (default: primary calendar)' },
        calendar_id: { type: 'string', description: 'Calendar ID alias' },
        title: { type: 'string', description: 'Event title (required)' },
        description: { type: 'string', description: 'Event description / notes' },
        start_time: { type: 'string', description: 'Start time ISO 8601 UTC (required)' },
        end_time: { type: 'string', description: 'End time ISO 8601 UTC (required)' },
        is_all_day: { type: 'boolean', default: false },
        location: { type: 'string', description: 'Location or room' },
        meeting_url: { type: 'string', description: 'Meeting link (Google Meet, Teams, Zoom)' },
        attendees: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              email: { type: 'string' },
              name: { type: 'string' },
            },
            required: ['email'],
          },
        },
      },
      required: ['title', 'start_time', 'end_time'],
    },
  },
  {
    name: 'update_calendar_event',
    description: 'Update title, description, start/end time, or meeting link of an existing calendar event.',
    inputSchema: {
      type: 'object',
      properties: {
        eventId: { type: 'string', description: 'Event ID to update' },
        event_id: { type: 'string', description: 'Event ID alias' },
        calendarId: { type: 'string', description: 'Calendar ID' },
        calendar_id: { type: 'string', description: 'Calendar ID alias' },
        title: { type: 'string' },
        description: { type: 'string' },
        start_time: { type: 'string' },
        end_time: { type: 'string' },
        location: { type: 'string' },
        meeting_url: { type: 'string' },
      },
      required: ['eventId'],
    },
  },
  {
    name: 'delete_calendar_event',
    description: 'Delete an event from the calendar.',
    inputSchema: {
      type: 'object',
      properties: {
        eventId: { type: 'string', description: 'Event ID to delete' },
        event_id: { type: 'string', description: 'Event ID alias' },
        calendarId: { type: 'string', description: 'Calendar ID' },
        calendar_id: { type: 'string', description: 'Calendar ID alias' },
      },
      required: ['eventId'],
    },
  },
  {
    name: 'check_availability',
    description: 'Check team availability or find mutual free meeting slots across team calendars.',
    inputSchema: {
      type: 'object',
      properties: {
        user_ids: { type: 'array', items: { type: 'string' }, description: 'Array of user IDs to check' },
        start_time: { type: 'string', description: 'Window start time ISO 8601' },
        end_time: { type: 'string', description: 'Window end time ISO 8601' },
        duration_minutes: { type: 'number', default: 30 },
      },
      required: ['start_time', 'end_time'],
    },
  },

  // ===========================================================================
  // 13. UNIVERSAL TAG DICTIONARY & TAXONOMIES
  // ===========================================================================
  {
    name: 'list_tags',
    description: 'List all universal tags and taxonomies used across tasks and projects.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
    },
  },
  {
    name: 'create_or_update_tag',
    description: 'Create or update a tag in the universal dictionary with category, color, and role lead.',
    inputSchema: {
      type: 'object',
      properties: {
        label: { type: 'string', description: 'Tag label (required)' },
        color: { type: 'string', description: 'Hex color (e.g. #f59e0b)' },
        category: { type: 'string', description: 'Category (initiative, change, ai, governance, client)' },
        lead_role: { type: 'string', description: 'Lead role title' },
        lead_user: { type: 'string', description: 'Lead user name' },
        description: { type: 'string', description: 'Tag description' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['label'],
    },
  },
  {
    name: 'create_tag',
    description: 'Create or update a tag in the universal dictionary with category, color, and role lead (alias for create_or_update_tag).',
    inputSchema: {
      type: 'object',
      properties: {
        label: { type: 'string', description: 'Tag label (required)' },
        color: { type: 'string', description: 'Hex color (e.g. #f59e0b)' },
        category: { type: 'string', description: 'Category (initiative, change, ai, governance, client)' },
        lead_role: { type: 'string', description: 'Lead role title' },
        lead_user: { type: 'string', description: 'Lead user name' },
        description: { type: 'string', description: 'Tag description' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['label'],
    },
  },
  {
    name: 'delete_tag',
    description: 'Remove a tag from the dictionary and unassign it from all tasks in the workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        label: { type: 'string', description: 'Tag label to delete' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['label'],
    },
  },

  // ===========================================================================
  // 14. WORKSPACE & TEAM MANAGEMENT
  // ===========================================================================
  {
    name: 'list_workspaces',
    description: 'List all workspaces accessible to the user.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'create_workspace',
    description: 'Create a new team or personal workspace in PMTool.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Workspace name (required)' },
        is_team: { type: 'boolean', default: true },
        is_public: { type: 'boolean', default: false },
      },
      required: ['name'],
    },
  },
  {
    name: 'get_workspace_summary',
    description: 'Synthesize executive summary, milestone completion rates, workload distribution, and overdue alerts.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
    },
  },
  {
    name: 'summarize_workspace',
    description: 'Synthesize executive summary and stats for a workspace (alias for get_workspace_summary).',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
    },
  },
  {
    name: 'export_workspace',
    description: 'Export all workspace data (tasks, docs, scorecards, rocks, meetings) to JSON backup format.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
    },
  },
  {
    name: 'import_workspace',
    description: 'Import workspace data from JSON backup format.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
        data: { type: 'object', description: 'Exported JSON workspace data' },
      },
      required: ['data'],
    },
  },
  {
    name: 'list_team_members',
    description: 'List all registered team members, roles, and status in the workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
    },
  },
  {
    name: 'add_team_member',
    description: 'Add or invite a new team member with specific role (super_admin, member, ai_agent, ai_assistant, guest).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Full name (required)' },
        email: { type: 'string', description: 'Email address (required)' },
        role: { type: 'string', enum: ['super_admin', 'member', 'ai_agent', 'ai_assistant', 'guest'], default: 'member' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['name', 'email'],
    },
  },
  {
    name: 'update_team_member',
    description: 'Update a team member role or profile information.',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string', description: 'User ID to update' },
        user_id: { type: 'string', description: 'User ID alias' },
        role: { type: 'string', enum: ['super_admin', 'member', 'ai_agent', 'ai_assistant', 'guest'] },
        name: { type: 'string' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['userId'],
    },
  },
  {
    name: 'delete_team_member',
    description: 'Remove a team member from the workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string', description: 'User ID to remove' },
        user_id: { type: 'string', description: 'User ID alias' },
        workspaceId: { type: 'string', description: 'Workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Workspace ID alias' },
      },
      required: ['userId'],
    },
  },

  // ===========================================================================
  // 15. AI PROJECT ARCHITECT
  // ===========================================================================
  {
    name: 'ai_triage_and_dispatch',
    description: 'AI Project Architect: Analyzes an unstructured prompt or initiative, auto-creates necessary boards, decomposes it into structured tasks with estimates, dependencies, and tags, and creates an architecture spec document.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'The initiative, project brief, or requirements description (required)' },
        default_assignee: { type: 'string', description: 'Default team member name (e.g. Vlad)' },
        workspaceId: { type: 'string', description: 'Target workspace ID (default: ws_main)' },
        workspace_id: { type: 'string', description: 'Target workspace ID alias' },
      },
      required: ['prompt'],
    },
  },
];
