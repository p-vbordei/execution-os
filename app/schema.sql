-- PMTool Cloudflare D1 Production Schema
-- Executes against D1 SQLite database

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    avatar_url TEXT,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'member',
    job_title TEXT DEFAULT 'Product & Engineering',
    department TEXT DEFAULT 'Operations',
    status TEXT DEFAULT 'active',
    last_seen_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_invites (
    token TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member',
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_resets (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email TEXT,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    owner_id TEXT NOT NULL,
    is_team INTEGER NOT NULL DEFAULT 1,
    is_public INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS workspace_members (
    workspace_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'writer',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (workspace_id, user_id)
);

CREATE TABLE IF NOT EXISTS docs_meta (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT 'Untitled',
    mode TEXT NOT NULL DEFAULT 'page',
    summary TEXT,
    is_public INTEGER NOT NULL DEFAULT 0,
    created_by TEXT,
    updated_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS blobs_meta (
    workspace_id TEXT NOT NULL,
    key TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (workspace_id, key)
);

CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    doc_id TEXT,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'todo',
    priority TEXT NOT NULL DEFAULT 'low',
    assignee_id TEXT,
    assignee_name TEXT,
    start_date TEXT,
    due_date TEXT,
    swimlane TEXT DEFAULT 'Core Engine & Isolates',
    color TEXT DEFAULT '#3b82f6',
    color_mode TEXT DEFAULT 'tint',
    depends_on TEXT DEFAULT '[]',
    tags TEXT DEFAULT '[]',
    estimate_hours REAL DEFAULT 0,
    subtasks TEXT DEFAULT '[]',
    attachments TEXT DEFAULT '[]',
    show_on_gantt INTEGER DEFAULT 1,
    position INTEGER DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes for ultra-fast query execution on Cloudflare Edge
CREATE INDEX IF NOT EXISTS idx_tasks_workspace ON tasks (workspace_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks (status);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks (due_date);
CREATE INDEX IF NOT EXISTS idx_docs_workspace ON docs_meta (workspace_id);
CREATE INDEX IF NOT EXISTS idx_blobs_workspace ON blobs_meta (workspace_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON user_sessions (expires_at);
CREATE INDEX IF NOT EXISTS idx_invites_workspace ON user_invites (workspace_id);
CREATE INDEX IF NOT EXISTS idx_invites_expires ON user_invites (expires_at);
CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets (user_id);
CREATE INDEX IF NOT EXISTS idx_password_resets_expires ON password_resets (expires_at);

-- Task Comments & Mid-Implementation Notes (First-class AI agent & human collaboration trail)
CREATE TABLE IF NOT EXISTS task_comments (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    user_name TEXT NOT NULL,
    user_role TEXT DEFAULT 'member',
    user_avatar TEXT,
    is_ai INTEGER NOT NULL DEFAULT 0,
    comment_type TEXT NOT NULL DEFAULT 'comment',
    stage TEXT,
    content TEXT NOT NULL,
    metadata TEXT DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_task_comments_task ON task_comments (task_id);
CREATE INDEX IF NOT EXISTS idx_task_comments_workspace ON task_comments (workspace_id);
CREATE INDEX IF NOT EXISTS idx_task_comments_created ON task_comments (created_at ASC);

CREATE TABLE IF NOT EXISTS workspace_vision (
    workspace_id TEXT NOT NULL,
    team_id TEXT NOT NULL DEFAULT 'leadership',
    data TEXT NOT NULL,
    updated_by TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (workspace_id, team_id)
);

CREATE TABLE IF NOT EXISTS workspace_vision_history (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    team_id TEXT NOT NULL DEFAULT 'leadership',
    version_name TEXT NOT NULL,
    data TEXT NOT NULL,
    user_id TEXT,
    user_name TEXT,
    user_avatar TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_vision_history_ws_team ON workspace_vision_history (workspace_id, team_id);
CREATE INDEX IF NOT EXISTS idx_vision_history_created ON workspace_vision_history (created_at DESC);

CREATE TABLE IF NOT EXISTS workspace_scorecards (
    workspace_id TEXT NOT NULL,
    team_id TEXT NOT NULL DEFAULT 'leadership',
    data TEXT NOT NULL,
    updated_by TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (workspace_id, team_id)
);

CREATE INDEX IF NOT EXISTS idx_scorecards_ws_team ON workspace_scorecards (workspace_id, team_id);

CREATE TABLE IF NOT EXISTS workspace_rocks (
    workspace_id TEXT NOT NULL,
    team_id TEXT NOT NULL DEFAULT 'leadership',
    data TEXT NOT NULL,
    updated_by TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (workspace_id, team_id)
);

CREATE INDEX IF NOT EXISTS idx_rocks_ws_team ON workspace_rocks (workspace_id, team_id);

CREATE TABLE IF NOT EXISTS workspace_meetings (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    team_id TEXT NOT NULL DEFAULT 'leadership',
    title TEXT NOT NULL,
    meeting_type TEXT NOT NULL DEFAULT 'l10',
    status TEXT NOT NULL DEFAULT 'planned',
    scheduled_at TEXT,
    started_at INTEGER,
    completed_at INTEGER,
    current_section_index INTEGER NOT NULL DEFAULT 0,
    data TEXT NOT NULL,
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_meetings_ws_team ON workspace_meetings (workspace_id, team_id);
CREATE INDEX IF NOT EXISTS idx_meetings_status ON workspace_meetings (status);

-- =============================================================================
-- ENGINE 1: CALENDAR & MEETING SYNCHRONIZATION ENGINE
-- =============================================================================

-- 1. Calendar Connections (OAuth credentials with AES-256-GCM encrypted tokens)
CREATE TABLE IF NOT EXISTS calendar_connections (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    account_email TEXT,
    access_token_enc TEXT NOT NULL,
    refresh_token_enc TEXT,
    token_iv TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    scopes TEXT DEFAULT '[]',
    metadata TEXT DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_calendar_connections_workspace ON calendar_connections (workspace_id);
CREATE INDEX IF NOT EXISTS idx_calendar_connections_user ON calendar_connections (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_calendar_connections_user_provider ON calendar_connections (user_id, provider);

-- 2. Calendars
CREATE TABLE IF NOT EXISTS calendars (
    id TEXT PRIMARY KEY,
    connection_id TEXT NOT NULL REFERENCES calendar_connections(id) ON DELETE CASCADE,
    external_id TEXT NOT NULL,
    name TEXT NOT NULL,
    is_primary INTEGER NOT NULL DEFAULT 0,
    sync_token TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_calendars_connection ON calendars (connection_id);
CREATE INDEX IF NOT EXISTS idx_calendars_external ON calendars (external_id);

-- 3. Cached Calendar Events
CREATE TABLE IF NOT EXISTS calendar_events (
    id TEXT PRIMARY KEY,
    calendar_id TEXT NOT NULL REFERENCES calendars(id) ON DELETE CASCADE,
    external_id TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    is_all_day INTEGER NOT NULL DEFAULT 0,
    recurrence_rule TEXT,
    meeting_url TEXT,
    meeting_provider TEXT,
    etag TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_calendar ON calendar_events (calendar_id);
CREATE INDEX IF NOT EXISTS idx_calendar_events_start_end ON calendar_events (calendar_id, start_time, end_time);

-- 4. Meeting Action Items (Relational linking between meetings and PMTool tasks)
CREATE TABLE IF NOT EXISTS meeting_action_items (
    id TEXT PRIMARY KEY,
    meeting_id TEXT NOT NULL,
    task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    due_date TEXT,
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_meeting_action_items_meeting ON meeting_action_items (meeting_id);
CREATE INDEX IF NOT EXISTS idx_meeting_action_items_task ON meeting_action_items (task_id);
CREATE INDEX IF NOT EXISTS idx_meeting_action_items_assignee ON meeting_action_items (assignee_id);

-- 5. Webhook Subscriptions (Push notifications from calendar providers)
CREATE TABLE IF NOT EXISTS webhook_subscriptions (
    id TEXT PRIMARY KEY,
    connection_id TEXT NOT NULL REFERENCES calendar_connections(id) ON DELETE CASCADE,
    external_sub_id TEXT NOT NULL,
    resource_uri TEXT NOT NULL,
    expiration INTEGER NOT NULL,
    client_state TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_webhook_subs_connection ON webhook_subscriptions (connection_id);
CREATE INDEX IF NOT EXISTS idx_webhook_subs_external ON webhook_subscriptions (external_sub_id);


-- =============================================================================
-- ENGINE 2: FEEDBACK, PERFORMANCE & EOS PEOPLE ANALYZER ENGINE
-- =============================================================================

-- 6. People Analyzer Evaluations (Core Values marks + GWC ratings)
CREATE TABLE IF NOT EXISTS people_analyzer_evaluations (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    evaluator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    period TEXT NOT NULL,
    core_values_marks TEXT NOT NULL DEFAULT '[]',
    gwc_ratings TEXT NOT NULL DEFAULT '{}',
    custom_roles TEXT DEFAULT '[]',
    meets_bar INTEGER NOT NULL DEFAULT 0,
    right_person_right_seat INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_pa_eval_workspace ON people_analyzer_evaluations (workspace_id);
CREATE INDEX IF NOT EXISTS idx_pa_eval_user ON people_analyzer_evaluations (user_id);
CREATE INDEX IF NOT EXISTS idx_pa_eval_period ON people_analyzer_evaluations (workspace_id, period);
CREATE UNIQUE INDEX IF NOT EXISTS idx_pa_eval_unique_period ON people_analyzer_evaluations (workspace_id, user_id, evaluator_id, period);

-- 7. Configurable Bar Standards (The Bar threshold logic)
CREATE TABLE IF NOT EXISTS people_analyzer_bars (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    team_id TEXT DEFAULT 'leadership',
    min_plus INTEGER NOT NULL DEFAULT 3,
    max_plus_minus INTEGER NOT NULL DEFAULT 2,
    max_minus INTEGER NOT NULL DEFAULT 0,
    require_all_gwc_yes INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_pa_bars_workspace ON people_analyzer_bars (workspace_id);

-- 8. People Analyzer Three-Strike Progression
CREATE TABLE IF NOT EXISTS people_analyzer_strikes (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    strike_number INTEGER NOT NULL DEFAULT 1,
    issue_description TEXT NOT NULL,
    target_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    resolution_notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    resolved_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_pa_strikes_user ON people_analyzer_strikes (workspace_id, user_id);
CREATE INDEX IF NOT EXISTS idx_pa_strikes_status ON people_analyzer_strikes (status);

-- 9. 1-on-1 & Quarterly Conversation Notes (SBI & Herold coaching)
CREATE TABLE IF NOT EXISTS one_on_one_notes (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    manager_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    employee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    meeting_date TEXT NOT NULL,
    discussion_points TEXT DEFAULT '[]',
    action_items TEXT DEFAULT '[]',
    coaching_notes TEXT,
    sbi_feedback TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_one_on_one_pair ON one_on_one_notes (workspace_id, manager_id, employee_id);
CREATE INDEX IF NOT EXISTS idx_one_on_one_employee ON one_on_one_notes (workspace_id, employee_id);
CREATE INDEX IF NOT EXISTS idx_one_on_one_date ON one_on_one_notes (meeting_date);

-- 10. Pulse Surveys
CREATE TABLE IF NOT EXISTS surveys (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    questions TEXT NOT NULL DEFAULT '[]',
    is_active INTEGER NOT NULL DEFAULT 1,
    anonymity_threshold INTEGER NOT NULL DEFAULT 3,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    closed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_surveys_workspace ON surveys (workspace_id);
CREATE INDEX IF NOT EXISTS idx_surveys_active ON surveys (workspace_id, is_active);

-- 11. Anonymous Survey Responses (Strict Invariant: NO user_id column)
CREATE TABLE IF NOT EXISTS survey_responses (
    id TEXT PRIMARY KEY,
    survey_id TEXT NOT NULL REFERENCES surveys(id) ON DELETE CASCADE,
    answers TEXT NOT NULL,
    submitted_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_survey_responses_survey ON survey_responses (survey_id);


-- =============================================================================
-- ENGINE 3: ORG-ENGINE & EOS ACCOUNTABILITY CHART
-- =============================================================================

-- 12. Accountability Charts (Primary vs. Drafts/Departmental)
CREATE TABLE IF NOT EXISTS org_charts (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    chart_type TEXT NOT NULL DEFAULT 'primary',
    is_primary INTEGER NOT NULL DEFAULT 0,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_org_charts_workspace ON org_charts (workspace_id);
CREATE INDEX IF NOT EXISTS idx_org_charts_is_primary ON org_charts (workspace_id, is_primary);

-- 13. Accountability Chart Seats (Roles, GWC link, and Hierarchy)
CREATE TABLE IF NOT EXISTS org_seats (
    id TEXT PRIMARY KEY,
    chart_id TEXT NOT NULL REFERENCES org_charts(id) ON DELETE CASCADE,
    workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    department TEXT NOT NULL DEFAULT 'Leadership',
    assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    parent_seat_id TEXT REFERENCES org_seats(id) ON DELETE SET NULL,
    roles TEXT NOT NULL DEFAULT '[]',
    gwc_status TEXT DEFAULT 'pending',
    order_index INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_org_seats_chart ON org_seats (chart_id);
CREATE INDEX IF NOT EXISTS idx_org_seats_parent ON org_seats (parent_seat_id);
CREATE INDEX IF NOT EXISTS idx_org_seats_assignee ON org_seats (assignee_id);

-- 14. Multi-Chart Sharing & Permissions
CREATE TABLE IF NOT EXISTS org_chart_shares (
    id TEXT PRIMARY KEY,
    chart_id TEXT NOT NULL REFERENCES org_charts(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    permission TEXT NOT NULL DEFAULT 'view',
    shared_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(chart_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_org_chart_shares_chart ON org_chart_shares (chart_id);
CREATE INDEX IF NOT EXISTS idx_org_chart_shares_user ON org_chart_shares (user_id);

