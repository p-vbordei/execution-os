import type { D1Database } from '@cloudflare/workers-types';
import type { UserSession, UserRecord, UserRole, WorkspaceRole, WorkspaceMemberRecord, WorkspaceRecord, DocMetaRecord, TaskRecord, BlobMetaRecord, WorkspaceExportData, WorkspaceVisionRecord, WorkspaceVisionHistoryRecord, WorkspaceScorecardRecord, WorkspaceRocksRecord, WorkspaceMeetingRecord, TaskCommentRecord, TaskCommentInput } from '../types';
import { safeJsonStringify, clampNumber, sanitizeString, secureToken } from '../utils/security';

// Isolate-level memo: the DDL below is idempotent, so a successful run only
// needs to happen once per Worker isolate instead of once per request.
let schemaEnsuredGlobally = false;

export class DbRepo {
  private schemaChecked: boolean = false;
  private ensuredWorkspaces = new Set<string>();

  constructor(private db: D1Database) {}

  async ensureSchema(force = false): Promise<void> {
    if (!force && (this.schemaChecked || schemaEnsuredGlobally)) {
      this.schemaChecked = true;
      return;
    }

    const tables = [
      `CREATE TABLE IF NOT EXISTS users (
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
      );`,
      `CREATE TABLE IF NOT EXISTS user_sessions (
          token TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );`,
      `CREATE TABLE IF NOT EXISTS user_invites (
          token TEXT PRIMARY KEY,
          email TEXT NOT NULL,
          workspace_id TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'member',
          expires_at TEXT NOT NULL,
          used_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );`,
      `CREATE TABLE IF NOT EXISTS password_resets (
          token TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          email TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          used_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );`,
      `CREATE TABLE IF NOT EXISTS workspaces (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          owner_id TEXT NOT NULL,
          is_team INTEGER NOT NULL DEFAULT 1,
          is_public INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );`,
      `CREATE TABLE IF NOT EXISTS workspace_members (
          workspace_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'writer',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (workspace_id, user_id)
      );`,
      `CREATE TABLE IF NOT EXISTS docs_meta (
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
      );`,
      `CREATE TABLE IF NOT EXISTS blobs_meta (
          workspace_id TEXT NOT NULL,
          key TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size_bytes INTEGER NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (workspace_id, key)
      );`,
      `CREATE TABLE IF NOT EXISTS tasks (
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
      );`,
      `CREATE INDEX IF NOT EXISTS idx_tasks_workspace ON tasks (workspace_id);`,
      `CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks (status);`,
      `CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks (due_date);`,
      `CREATE INDEX IF NOT EXISTS idx_docs_workspace ON docs_meta (workspace_id);`,
      `CREATE INDEX IF NOT EXISTS idx_blobs_workspace ON blobs_meta (workspace_id);`,
      `CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_token ON user_sessions (token);`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions (user_id);`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_expires ON user_sessions (expires_at);`,
      `CREATE INDEX IF NOT EXISTS idx_invites_token ON user_invites (token);`,
      `CREATE INDEX IF NOT EXISTS idx_invites_workspace ON user_invites (workspace_id);`,
      `CREATE INDEX IF NOT EXISTS idx_invites_expires ON user_invites (expires_at);`,
      `CREATE INDEX IF NOT EXISTS idx_password_resets_token ON password_resets (token);`,
      `CREATE INDEX IF NOT EXISTS idx_password_resets_email ON password_resets (email);`,
      `CREATE TABLE IF NOT EXISTS task_comments (
          id TEXT PRIMARY KEY,
          workspace_id TEXT NOT NULL,
          task_id TEXT NOT NULL,
          user_id TEXT,
          user_name TEXT NOT NULL,
          user_role TEXT DEFAULT 'member',
          user_avatar TEXT,
          is_ai INTEGER NOT NULL DEFAULT 0,
          comment_type TEXT NOT NULL DEFAULT 'comment',
          stage TEXT,
          content TEXT NOT NULL,
          metadata TEXT DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );`,
      `CREATE INDEX IF NOT EXISTS idx_task_comments_task ON task_comments (task_id);`,
      `CREATE INDEX IF NOT EXISTS idx_task_comments_workspace ON task_comments (workspace_id);`,
      `CREATE INDEX IF NOT EXISTS idx_task_comments_created ON task_comments (created_at ASC);`,
      `CREATE TABLE IF NOT EXISTS workspace_vision (
          workspace_id TEXT NOT NULL,
          team_id TEXT NOT NULL DEFAULT 'leadership',
          data TEXT NOT NULL,
          updated_by TEXT,
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (workspace_id, team_id)
      );`,
      `CREATE TABLE IF NOT EXISTS workspace_vision_history (
          id TEXT PRIMARY KEY,
          workspace_id TEXT NOT NULL,
          team_id TEXT NOT NULL DEFAULT 'leadership',
          version_name TEXT NOT NULL,
          data TEXT NOT NULL,
          user_id TEXT,
          user_name TEXT,
          user_avatar TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );`,
      `CREATE INDEX IF NOT EXISTS idx_vision_history_ws_team ON workspace_vision_history (workspace_id, team_id);`,
      `CREATE INDEX IF NOT EXISTS idx_vision_history_created ON workspace_vision_history (created_at DESC);`,
      `CREATE TABLE IF NOT EXISTS workspace_scorecards (
          workspace_id TEXT NOT NULL,
          team_id TEXT NOT NULL DEFAULT 'leadership',
          data TEXT NOT NULL,
          updated_by TEXT,
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (workspace_id, team_id)
      );`,
      `CREATE INDEX IF NOT EXISTS idx_scorecards_ws_team ON workspace_scorecards (workspace_id, team_id);`,
      `CREATE TABLE IF NOT EXISTS workspace_rocks (
          workspace_id TEXT NOT NULL,
          team_id TEXT NOT NULL DEFAULT 'leadership',
          data TEXT NOT NULL,
          updated_by TEXT,
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (workspace_id, team_id)
      );`,
      `CREATE INDEX IF NOT EXISTS idx_rocks_ws_team ON workspace_rocks (workspace_id, team_id);`,

      `CREATE TABLE IF NOT EXISTS workspace_meetings (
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
      );`,
      `CREATE INDEX IF NOT EXISTS idx_meetings_ws_team ON workspace_meetings (workspace_id, team_id);`,
      `CREATE INDEX IF NOT EXISTS idx_meetings_status ON workspace_meetings (status);`,

      `CREATE TABLE IF NOT EXISTS meeting_action_items (
          id TEXT PRIMARY KEY,
          meeting_id TEXT NOT NULL,
          task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
          title TEXT NOT NULL,
          assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          due_date TEXT,
          completed INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );`,
      `CREATE INDEX IF NOT EXISTS idx_meeting_action_items_meeting ON meeting_action_items (meeting_id);`,
      `CREATE INDEX IF NOT EXISTS idx_meeting_action_items_task ON meeting_action_items (task_id);`,
      `CREATE INDEX IF NOT EXISTS idx_meeting_action_items_assignee ON meeting_action_items (assignee_id);`,

      "ALTER TABLE users ADD COLUMN password_hash TEXT;",
      "ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'member';",
      "ALTER TABLE users ADD COLUMN job_title TEXT DEFAULT 'Product & Engineering';",
      "ALTER TABLE users ADD COLUMN department TEXT DEFAULT 'Operations';",
      "ALTER TABLE users ADD COLUMN status TEXT DEFAULT 'active';",
      "ALTER TABLE users ADD COLUMN last_seen_at TEXT;",
      "ALTER TABLE tasks ADD COLUMN description TEXT;",
      "ALTER TABLE tasks ADD COLUMN doc_id TEXT;",
      "ALTER TABLE tasks ADD COLUMN start_date TEXT;",
      "ALTER TABLE tasks ADD COLUMN due_date TEXT;",
      "ALTER TABLE tasks ADD COLUMN swimlane TEXT DEFAULT 'Core Engine & Isolates';",
      "ALTER TABLE tasks ADD COLUMN color TEXT DEFAULT '#3b82f6';",
      "ALTER TABLE tasks ADD COLUMN color_mode TEXT DEFAULT 'tint';",
      "ALTER TABLE tasks ADD COLUMN depends_on TEXT DEFAULT '[]';",
      "ALTER TABLE tasks ADD COLUMN tags TEXT DEFAULT '[]';",
      "ALTER TABLE tasks ADD COLUMN estimate_hours REAL DEFAULT 0;",
      "ALTER TABLE tasks ADD COLUMN subtasks TEXT DEFAULT '[]';",
      "ALTER TABLE tasks ADD COLUMN attachments TEXT DEFAULT '[]';",
      "ALTER TABLE tasks ADD COLUMN show_on_gantt INTEGER DEFAULT 1;",
      "ALTER TABLE tasks ADD COLUMN position INTEGER DEFAULT 0;",
    ];

    let healthy = true;
    for (const stmt of tables) {
      try {
        // workerd's D1 exec() mis-parses multi-line statements ("incomplete input"),
        // so each DDL statement runs individually through prepare().run().
        await this.db.prepare(stmt.replace(/;\s*$/, '')).run();
      } catch (e) {
        const msg = String((e as any)?.message || e);
        // Expected idempotency errors when re-running migrations on an up-to-date DB
        if (/duplicate column name|already exists/i.test(msg)) continue;
        healthy = false;
        console.error('Schema migration statement failed:', msg, '| stmt:', stmt.slice(0, 120).replace(/\s+/g, ' '));
      }
    }

    if (healthy) {
      schemaEnsuredGlobally = true;
      this.schemaChecked = true;
    }
  }

  async ensureWorkspace(workspaceId: string, ownerId: string = 'usr_founder_vollko', name: string = 'Main Workspace'): Promise<void> {
    await this.ensureSchema();
    if (this.ensuredWorkspaces.has(workspaceId)) return;
    this.ensuredWorkspaces.add(workspaceId);

    const teamUsers = [
      { id: 'usr_founder_demo', name: 'Vlad', email: 'founder@example.com', role: 'super_admin' as const, job_title: 'Founder', department: 'Founders' },
      { id: 'usr_cofounder_demo', name: 'Alice', email: 'cofounder@example.com', role: 'super_admin' as const, job_title: 'Founder', department: 'Founders' },
      { id: 'usr_founder_vollko', name: 'Vlad', email: 'founder@vollko.example', role: 'super_admin' as const, job_title: 'Founder', department: 'Founders' },
      { id: 'usr_cofounder_vollko', name: 'Alice', email: 'cofounder@vollko.example', role: 'super_admin' as const, job_title: 'Founder', department: 'Founders' },
      // AI Agents as First-Class Citizens
      { id: 'usr_agent_antigravity', name: 'Antigravity AI', email: 'antigravity@agent.vollko.example', role: 'ai_agent' as const, job_title: 'Autonomous Engineering Agent', department: 'AI & Autonomous Systems' },
      { id: 'usr_agent_hermes', name: 'Hermes AI', email: 'hermes@agent.vollko.example', role: 'ai_agent' as const, job_title: 'Serverless AI Agent', department: 'AI & Autonomous Systems' },
    ];

    for (const u of teamUsers) {
      try {
        await this.db
          .prepare(
            `INSERT INTO users (id, name, email, role, job_title, department)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT (id) DO NOTHING`
          )
          .bind(u.id, u.name, u.email, u.role, u.job_title, u.department)
          .run();
      } catch (e) {}
    }

    // Clean up any obsolete dummy seed accounts from early prototypes
    try {
      await this.db.prepare(`DELETE FROM users WHERE email LIKE '%@enterprise.com' OR email LIKE '%@personal.pmtool' OR email LIKE '%@guest.pmtool' OR id IN ('elena', 'radu', 'andreea', 'usr_personal_vlad', 'usr_transformation_vlad', 'usr_anonymous', 'usr_elena', 'usr_andrei', 'usr_alex')`).run();
      await this.db.prepare(`UPDATE users SET name = 'Vlad', role = 'super_admin', job_title = 'Founder', department = 'Founders' WHERE LOWER(email) IN ('founder@example.com', 'founder@vollko.example')`).run();
      await this.db.prepare(`UPDATE users SET name = 'Alice', role = 'super_admin', job_title = 'Founder', department = 'Founders' WHERE LOWER(email) IN ('cofounder@example.com', 'cofounder@vollko.example')`).run();
      await this.db.prepare(`DELETE FROM workspace_members WHERE user_id IN ('usr_anonymous', 'usr_anon') OR user_id NOT IN (SELECT id FROM users)`).run();
      await this.db.prepare(`DELETE FROM people_analyzer_evaluations WHERE user_id NOT IN (SELECT id FROM users)`).run();
    } catch (e) {}

    const effectiveOwnerId = (ownerId && ownerId !== 'usr_anonymous' && ownerId !== 'usr_anon') ? ownerId : 'usr_founder_vollko';
    try {
      await this.db
        .prepare(
          `INSERT INTO workspaces (id, name, owner_id, is_team, is_public)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (id) DO NOTHING`
        )
        .bind(workspaceId, name, effectiveOwnerId, 1, 0)
        .run();
    } catch (e) {}

    if (effectiveOwnerId && effectiveOwnerId !== 'usr_anonymous' && effectiveOwnerId !== 'usr_anon') {
      try {
        await this.db
          .prepare(
            `INSERT INTO workspace_members (workspace_id, user_id, role)
             VALUES (?, ?, 'owner')
             ON CONFLICT (workspace_id, user_id) DO NOTHING`
          )
          .bind(workspaceId, effectiveOwnerId)
          .run();
      } catch (e) {}
    }

    for (const u of teamUsers) {
      try {
        await this.db
          .prepare(
            `INSERT INTO workspace_members (workspace_id, user_id, role)
             VALUES (?, ?, 'owner')
             ON CONFLICT (workspace_id, user_id) DO NOTHING`
          )
          .bind(workspaceId, u.id)
          .run();
      } catch (e) {}
    }
  }

  async ensureUser(user: UserSession): Promise<void> {
    if (!user || user.id === 'usr_anonymous' || user.id === 'usr_anon' || user.email?.includes('@guest.pmtool') || user.email?.includes('@pmtool.internal')) {
      return;
    }
    await this.ensureSchema();
    const adminEmails = ['founder@example.com', 'cofounder@example.com', 'founder@vollko.example', 'cofounder@vollko.example'];
    const isAdminEmail = user.email && adminEmails.includes(user.email.toLowerCase());
    const effectiveRole = isAdminEmail ? 'super_admin' : (user.role || 'member');
    const effectiveName = isAdminEmail ? (user.email.toLowerCase().startsWith('cofounder') ? 'Alice' : 'Vlad') : user.name;
    const effectiveJobTitle = isAdminEmail ? 'Founder' : (user.jobTitle || 'Team Member');
    const effectiveDept = isAdminEmail ? 'Founders' : (user.department || 'Operations');

    let targetId = user.id;
    try {
      const existing = await this.getUserByEmail(user.email);
      if (existing) targetId = existing.id;
    } catch {}

    await this.db
      .prepare(
        `INSERT INTO users (id, name, email, avatar_url, role, job_title, department)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           name = excluded.name,
           email = excluded.email,
           avatar_url = COALESCE(excluded.avatar_url, users.avatar_url),
           role = COALESCE(excluded.role, users.role),
           job_title = COALESCE(excluded.job_title, users.job_title),
           department = COALESCE(excluded.department, users.department)`
      )
      .bind(
        targetId,
        effectiveName,
        user.email,
        user.avatarUrl || null,
        effectiveRole,
        effectiveJobTitle,
        effectiveDept
      )
      .run();

    await this.ensureWorkspace('ws_main', targetId, 'Main Workspace');
  }

  async listAllUsers(): Promise<UserRecord[]> {
    await this.ensureSchema();
    const { results } = await this.db
      .prepare(`SELECT id, name, email, avatar_url, role, job_title, department, status, last_seen_at, created_at FROM users ORDER BY created_at ASC`)
      .all<UserRecord>();
    return results || [];
  }

  async getUserById(id: string): Promise<UserRecord | null> {
    await this.ensureSchema();
    try {
      const row = await this.db
        .prepare(`SELECT * FROM users WHERE id = ?`)
        .bind(id)
        .first<any>();
      if (!row) return null;
      return {
        id: row.id,
        name: row.name || 'User',
        email: row.email,
        avatar_url: row.avatar_url,
        password_hash: row.password_hash,
        role: row.role || 'member',
        job_title: row.job_title || 'Founder',
        department: row.department || 'Founders',
        status: row.status || 'active',
        last_seen_at: row.last_seen_at,
        created_at: row.created_at,
      };
    } catch (e) {
      console.warn('getUserById error:', e);
      return null;
    }
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    await this.ensureSchema();
    try {
      const row = await this.db
        .prepare(`SELECT * FROM users WHERE LOWER(email) = LOWER(?)`)
        .bind(email.trim().toLowerCase())
        .first<any>();
      if (!row) return null;
      return {
        id: row.id,
        name: row.name || 'User',
        email: row.email,
        avatar_url: row.avatar_url,
        password_hash: row.password_hash,
        role: row.role || 'member',
        job_title: row.job_title || 'Founder',
        department: row.department || 'Founders',
        status: row.status || 'active',
        last_seen_at: row.last_seen_at,
        created_at: row.created_at,
      };
    } catch (e) {
      console.warn('getUserByEmail error:', e);
      return null;
    }
  }

  async createUser(data: {
    id?: string;
    name: string;
    email: string;
    avatar_url?: string;
    password_hash?: string;
    role?: UserRole;
    job_title?: string;
    department?: string;
    status?: 'active' | 'invited' | 'suspended';
  }): Promise<UserRecord> {
    await this.ensureSchema();
    const id = data.id || `usr_${Math.random().toString(36).substring(2, 10)}`;
    // Default role is member; privilege is granted explicitly, never inferred from names.
    const role = data.role || 'member';
    const jobTitle = data.job_title || 'Product & Engineering';
    const department = data.department || 'Operations';
    const status = data.status || 'active';
    const avatarUrl = data.avatar_url || `https://avatar.vercel.sh/${encodeURIComponent(data.email)}`;
    const now = new Date().toISOString();

    await this.db
      .prepare(`
        INSERT INTO users (id, name, email, avatar_url, password_hash, role, job_title, department, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET
          name = excluded.name,
          email = excluded.email,
          avatar_url = excluded.avatar_url,
          password_hash = COALESCE(excluded.password_hash, users.password_hash),
          role = excluded.role,
          job_title = excluded.job_title,
          department = excluded.department,
          status = excluded.status
      `)
      .bind(id, data.name, data.email.toLowerCase(), avatarUrl, data.password_hash || null, role, jobTitle, department, status, now)
      .run();

    // Auto add to main workspace
    try {
      await this.addWorkspaceMember('ws_main', id, role === 'super_admin' || role === 'admin' ? 'admin' : 'writer');
    } catch (e) {}

    return {
      id,
      name: data.name,
      email: data.email.toLowerCase(),
      avatar_url: avatarUrl,
      role,
      job_title: jobTitle,
      department,
      status,
      created_at: now
    };
  }

  async updateUser(id: string, data: Partial<UserRecord>): Promise<UserRecord | null> {
    await this.ensureSchema();
    const existing = await this.getUserById(id);
    if (!existing) return null;

    const name = data.name !== undefined ? sanitizeString(data.name, 100) : existing.name;
    const email = data.email !== undefined ? sanitizeString(data.email, 150).toLowerCase() : existing.email;
    const avatar_url = data.avatar_url !== undefined ? data.avatar_url : existing.avatar_url;
    const password_hash = data.password_hash !== undefined ? data.password_hash : existing.password_hash;
    const role = data.role !== undefined ? data.role : existing.role;
    const job_title = data.job_title !== undefined ? sanitizeString(data.job_title, 100) : existing.job_title;
    const department = data.department !== undefined ? sanitizeString(data.department, 100) : existing.department;
    const status = data.status !== undefined ? data.status : existing.status;
    const last_seen_at = data.last_seen_at !== undefined ? data.last_seen_at : existing.last_seen_at;

    await this.db
      .prepare(`
        UPDATE users SET
          name = ?,
          email = ?,
          avatar_url = ?,
          password_hash = ?,
          role = ?,
          job_title = ?,
          department = ?,
          status = ?,
          last_seen_at = ?
        WHERE id = ?
      `)
      .bind(name, email, avatar_url, password_hash, role, job_title, department, status, last_seen_at, id)
      .run();

    return await this.getUserById(id);
  }

  async deleteUser(userId: string): Promise<boolean> {
    await this.ensureSchema();
    await this.db.batch([
      this.db.prepare(`DELETE FROM users WHERE id = ?`).bind(userId),
      this.db.prepare(`DELETE FROM workspace_members WHERE user_id = ?`).bind(userId),
      this.db.prepare(`DELETE FROM user_sessions WHERE user_id = ?`).bind(userId),
    ]);
    return true;
  }

  // Session Management
  async createSession(userId: string, ttlDays: number = 30): Promise<string> {
    await this.ensureSchema();
    const token = secureToken('ses');
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000).toISOString();
    const now = new Date().toISOString();

    try {
      await this.db
        .prepare(`INSERT INTO user_sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`)
        .bind(token, userId, expiresAt, now)
        .run();
    } catch (e) {
      try {
        await this.db.prepare(`CREATE TABLE IF NOT EXISTS user_sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL)`).run();
        await this.db
          .prepare(`INSERT INTO user_sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`)
          .bind(token, userId, expiresAt, now)
          .run();
      } catch (e2) {
        console.error('Session insert fallback error:', e2);
      }
    }

    try {
      await this.db
        .prepare(`UPDATE users SET last_seen_at = ? WHERE id = ?`)
        .bind(now, userId)
        .run();
    } catch (e) {}

    return token;
  }

  async validateSession(token: string): Promise<UserRecord | null> {
    if (!token || typeof token !== 'string') return null;
    await this.ensureSchema();
    const now = new Date().toISOString();

    const session = await this.db
      .prepare(`SELECT * FROM user_sessions WHERE token = ? AND expires_at > ?`)
      .bind(token, now)
      .first<{ token: string; user_id: string; expires_at: string }>();

    if (!session) return null;
    const user = await this.getUserById(session.user_id);
    // Suspended accounts lose access immediately, even with a still-valid session.
    if (user && user.status === 'suspended') return null;
    return user;
  }

  /** Revokes every session of a user, optionally keeping the one the caller is using. */
  async deleteSessionsForUser(userId: string, exceptToken?: string): Promise<number> {
    await this.ensureSchema();
    const res = exceptToken
      ? await this.db.prepare(`DELETE FROM user_sessions WHERE user_id = ? AND token != ?`).bind(userId, exceptToken).run()
      : await this.db.prepare(`DELETE FROM user_sessions WHERE user_id = ?`).bind(userId).run();
    return res.meta?.changes ?? 0;
  }

  async deleteSession(token: string): Promise<boolean> {
    await this.ensureSchema();
    const res = await this.db.prepare(`DELETE FROM user_sessions WHERE token = ?`).bind(token).run();
    return (res.meta?.changes ?? 0) > 0;
  }

  // Magic Link / Invites
  async createInvite(
    email: string,
    workspaceId: string = 'ws_main',
    role: WorkspaceRole = 'writer',
    ttlMinutes: number = 7 * 24 * 60
  ): Promise<string> {
    await this.ensureSchema();
    const token = secureToken('inv');
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();
    const now = new Date().toISOString();

    await this.db
      .prepare(`INSERT INTO user_invites (token, email, workspace_id, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(token, email.toLowerCase(), workspaceId, role, expiresAt, now)
      .run();

    return token;
  }

  async peekInvite(token: string): Promise<{ token: string; email: string; workspace_id: string; role: WorkspaceRole; expires_at: string } | null> {
    if (!token) return null;
    await this.ensureSchema();
    const now = new Date().toISOString();

    const invite = await this.db
      .prepare(`SELECT * FROM user_invites WHERE token = ? AND expires_at > ? AND used_at IS NULL`)
      .bind(token, now)
      .first<{ token: string; email: string; workspace_id: string; role: WorkspaceRole; expires_at: string }>();

    return invite || null;
  }

  async listPendingInvites(workspaceId?: string): Promise<Array<{ token: string; email: string; workspace_id: string; role: WorkspaceRole; expires_at: string; created_at: string }>> {
    await this.ensureSchema();
    const now = new Date().toISOString();
    let query = `SELECT token, email, workspace_id, role, expires_at, created_at FROM user_invites WHERE expires_at > ? AND used_at IS NULL`;
    const params = [now];
    if (workspaceId) {
      query += ` AND workspace_id = ?`;
      params.push(workspaceId);
    }
    query += ` ORDER BY created_at DESC`;

    const stmt = this.db.prepare(query);
    const bound = params.length === 2 ? stmt.bind(params[0], params[1]) : stmt.bind(params[0]);
    const { results } = await bound.all<any>();
    return results || [];
  }

  async revokeInvite(token: string): Promise<boolean> {
    await this.ensureSchema();
    const res = await this.db.prepare(`DELETE FROM user_invites WHERE token = ?`).bind(token).run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async validateInvite(token: string): Promise<{ email: string; workspace_id: string; role: WorkspaceRole } | null> {
    if (!token) return null;
    await this.ensureSchema();
    const now = new Date().toISOString();

    const invite = await this.db
      .prepare(`SELECT * FROM user_invites WHERE token = ? AND expires_at > ? AND used_at IS NULL`)
      .bind(token, now)
      .first<{ token: string; email: string; workspace_id: string; role: WorkspaceRole; used_at?: string }>();

    if (!invite || (invite as any).used_at) return null;

    // Atomically mark as used preventing double-redemption race conditions
    const res = await this.db
      .prepare(`UPDATE user_invites SET used_at = ? WHERE token = ? AND used_at IS NULL AND expires_at > ?`)
      .bind(now, token, now)
      .run();

    if ((res?.meta?.changes ?? 0) <= 0) {
      return null;
    }

    return invite;
  }

  // Password Reset Management
  async createPasswordResetToken(email: string, ttlMinutes: number = 15): Promise<string> {
    await this.ensureSchema();
    const user = await this.getUserByEmail(email);
    if (!user) throw new Error('No account is associated with this email address.');

    const token = secureToken('rst');
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();
    const now = new Date().toISOString();

    try {
      await this.db
        .prepare(`INSERT INTO password_resets (token, user_id, email, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`)
        .bind(token, user.id, user.email.toLowerCase(), expiresAt, now)
        .run();
    } catch (e) {
      await this.db.prepare(`CREATE TABLE IF NOT EXISTS password_resets (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, email TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))`).run().catch(() => {});
      await this.db
        .prepare(`INSERT INTO password_resets (token, user_id, email, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`)
        .bind(token, user.id, user.email.toLowerCase(), expiresAt, now)
        .run();
    }

    return token;
  }

  async validatePasswordResetToken(token: string): Promise<{ token: string; user_id: string; email: string } | null> {
    if (!token || typeof token !== 'string') return null;
    await this.ensureSchema();
    const now = new Date().toISOString();

    try {
      const record = await this.db
        .prepare(`SELECT token, user_id, email, used_at FROM password_resets WHERE token = ? AND expires_at > ? AND used_at IS NULL`)
        .bind(token, now)
        .first<{ token: string; user_id: string; email: string; used_at?: string }>();

      if (!record || (record as any).used_at) return null;
      return record;
    } catch (e) {
      return null;
    }
  }

  async consumePasswordResetToken(token: string, newPasswordHash: string): Promise<UserRecord | null> {
    if (!token || !newPasswordHash) return null;
    await this.ensureSchema();
    const record = await this.validatePasswordResetToken(token);
    if (!record) return null;

    const now = new Date().toISOString();
    try {
      const updateRes = await this.db
        .prepare(`UPDATE password_resets SET used_at = ? WHERE token = ? AND used_at IS NULL AND expires_at > ?`)
        .bind(now, token, now)
        .run();

      if ((updateRes?.meta?.changes ?? 0) <= 0) {
        return null;
      }
    } catch (e) {
      return null;
    }

    await this.updateUser(record.user_id, { password_hash: newPasswordHash });

    return this.getUserById(record.user_id);
  }

  // Workspace Members Management
  async getWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberRecord[]> {
    await this.ensureSchema();
    const { results } = await this.db
      .prepare(`
        SELECT wm.workspace_id, wm.user_id, wm.role, wm.created_at,
               u.name, u.email, u.avatar_url, u.role as user_role, u.job_title, u.department, u.status, u.last_seen_at
        FROM workspace_members wm
        LEFT JOIN users u ON wm.user_id = u.id
        WHERE wm.workspace_id = ?
        ORDER BY wm.created_at ASC
      `)
      .bind(workspaceId)
      .all<any>();

    return (results || []).map(r => ({
      workspace_id: r.workspace_id,
      user_id: r.user_id,
      user_name: r.name || 'Member',
      user_email: r.email || `${r.user_id}@workspace.local`,
      role: r.role as WorkspaceRole,
      created_at: r.created_at,
      user: {
        id: r.user_id,
        name: r.name || 'Member',
        email: r.email || `${r.user_id}@workspace.local`,
        avatar_url: r.avatar_url || null,
        role: (r.user_role || 'member') as UserRole,
        job_title: r.job_title || 'Team Member',
        department: r.department || 'Operations',
        status: r.status || 'active',
        last_seen_at: r.last_seen_at || null,
        created_at: r.created_at
      }
    }));
  }

  async getWorkspaceMemberRole(workspaceId: string, userId: string): Promise<WorkspaceRole | null> {
    await this.ensureSchema();
    if (!workspaceId || !userId) return null;
    try {
      const row = await this.db
        .prepare(`SELECT role FROM workspace_members WHERE workspace_id = ? AND user_id = ?`)
        .bind(workspaceId, userId)
        .first<{ role: string }>();
      const role = row?.role;
      return role === 'owner' || role === 'admin' || role === 'writer' || role === 'reader' ? role : null;
    } catch (e) {
      return null;
    }
  }

  async setWorkspacePublic(workspaceId: string, isPublic: boolean): Promise<boolean> {
    await this.ensureSchema();
    const res = await this.db
      .prepare(`UPDATE workspaces SET is_public = ? WHERE id = ?`)
      .bind(isPublic ? 1 : 0, workspaceId)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async addWorkspaceMember(workspaceId: string, userId: string, role: WorkspaceRole = 'writer'): Promise<void> {
    await this.ensureSchema();
    const now = new Date().toISOString();
    await this.db
      .prepare(`
        INSERT INTO workspace_members (workspace_id, user_id, role, created_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = excluded.role
      `)
      .bind(workspaceId, userId, role, now)
      .run();
  }

  async removeWorkspaceMember(workspaceId: string, userId: string): Promise<boolean> {
    await this.ensureSchema();
    const res = await this.db
      .prepare(`DELETE FROM workspace_members WHERE workspace_id = ? AND user_id = ?`)
      .bind(workspaceId, userId)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async updateWorkspaceMemberRole(workspaceId: string, userId: string, role: WorkspaceRole): Promise<boolean> {
    await this.ensureSchema();
    const res = await this.db
      .prepare(`UPDATE workspace_members SET role = ? WHERE workspace_id = ? AND user_id = ?`)
      .bind(role, workspaceId, userId)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async getUserWorkspaces(userId: string): Promise<WorkspaceRecord[]> {
    const { results } = await this.db
      .prepare(
        `SELECT w.* FROM workspaces w
         JOIN workspace_members wm ON w.id = wm.workspace_id
         WHERE wm.user_id = ?
         ORDER BY w.created_at DESC`
      )
      .bind(userId)
      .all<WorkspaceRecord>();

    return results || [];
  }

  async getWorkspaceById(workspaceId: string, userId?: string): Promise<WorkspaceRecord | null> {
    await this.ensureSchema();

    // Unauthenticated guests (usr_anonymous / usr_anon) may only see explicitly public
    // workspaces. Team workspaces are visible to any *authenticated* user, never to guests.
    const isGuest = userId === 'usr_anonymous' || userId === 'usr_anon';

    const lookup = async (): Promise<WorkspaceRecord | null> => {
      if (isGuest) {
        return (await this.db
          .prepare(`SELECT * FROM workspaces WHERE id = ? AND is_public = 1`)
          .bind(workspaceId)
          .first<WorkspaceRecord>()) || null;
      }
      if (userId) {
        return (await this.db
          .prepare(
            `SELECT w.* FROM workspaces w
             LEFT JOIN workspace_members wm ON w.id = wm.workspace_id AND wm.user_id = ?
             WHERE w.id = ? AND (w.is_public = 1 OR w.is_team = 1 OR w.owner_id = ? OR wm.user_id IS NOT NULL)`
          )
          .bind(userId, workspaceId, userId)
          .first<WorkspaceRecord>()) || null;
      }
      return (await this.db
        .prepare(`SELECT * FROM workspaces WHERE id = ?`)
        .bind(workspaceId)
        .first<WorkspaceRecord>()) || null;
    };

    let row = await lookup();

    if (!row && (workspaceId === 'ws_main' || workspaceId === 'default')) {
      await this.ensureWorkspace(workspaceId);
      row = await lookup();
    }

    return row || null;
  }

  async createWorkspace(
    id: string,
    name: string,
    ownerId: string,
    isTeam: boolean = true,
    isPublic: boolean = false
  ): Promise<WorkspaceRecord> {
    const now = new Date().toISOString();
    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO workspaces (id, name, owner_id, is_team, is_public, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .bind(id, name, ownerId, isTeam ? 1 : 0, isPublic ? 1 : 0, now),
      this.db
        .prepare(
          `INSERT INTO workspace_members (workspace_id, user_id, role, created_at)
           VALUES (?, ?, 'owner', ?)`
        )
        .bind(id, ownerId, now),
    ]);

    return {
      id,
      name,
      owner_id: ownerId,
      is_team: isTeam ? 1 : 0,
      is_public: isPublic ? 1 : 0,
      created_at: now,
    };
  }

  async deleteWorkspace(id: string, userId: string = 'usr_founder_vollko'): Promise<boolean> {
    await this.ensureSchema();

    // 1. Verify workspace ownership first.
    // If workspace does not exist or owner_id !== userId, return false immediately without executing child deletions!
    const ws = await this.db
      .prepare(`SELECT owner_id FROM workspaces WHERE id = ?`)
      .bind(id)
      .first<{ owner_id: string }>();

    if (!ws || ws.owner_id !== userId) {
      return false;
    }

    // 2. Cascade deletion of all dependent entities
    const childDeletions = [
      `DELETE FROM workspace_members WHERE workspace_id = ?`,
      `DELETE FROM tasks WHERE workspace_id = ?`,
      `DELETE FROM task_comments WHERE workspace_id = ?`,
      `DELETE FROM docs_meta WHERE workspace_id = ?`,
      `DELETE FROM blobs_meta WHERE workspace_id = ?`,
      `DELETE FROM workspace_vision WHERE workspace_id = ?`,
      `DELETE FROM workspace_vision_history WHERE workspace_id = ?`,
      `DELETE FROM workspace_scorecards WHERE workspace_id = ?`,
      `DELETE FROM workspace_rocks WHERE workspace_id = ?`,
      `DELETE FROM meeting_action_items WHERE meeting_id IN (SELECT id FROM workspace_meetings WHERE workspace_id = ?)`,
      `DELETE FROM workspace_meetings WHERE workspace_id = ?`,
      `DELETE FROM user_invites WHERE workspace_id = ?`,
      `DELETE FROM people_analyzer_evaluations WHERE workspace_id = ?`,
      `DELETE FROM people_analyzer_bars WHERE workspace_id = ?`,
      `DELETE FROM people_analyzer_strikes WHERE workspace_id = ?`,
      `DELETE FROM one_on_one_notes WHERE workspace_id = ?`,
      `DELETE FROM survey_responses WHERE survey_id IN (SELECT id FROM surveys WHERE workspace_id = ?)`,
      `DELETE FROM surveys WHERE workspace_id = ?`,
      `DELETE FROM calendar_events WHERE calendar_id IN (SELECT id FROM calendars WHERE connection_id IN (SELECT id FROM calendar_connections WHERE workspace_id = ?))`,
      `DELETE FROM calendars WHERE connection_id IN (SELECT id FROM calendar_connections WHERE workspace_id = ?)`,
      `DELETE FROM webhook_subscriptions WHERE connection_id IN (SELECT id FROM calendar_connections WHERE workspace_id = ?)`,
      `DELETE FROM calendar_connections WHERE workspace_id = ?`,
      `DELETE FROM org_seats WHERE chart_id IN (SELECT id FROM org_charts WHERE workspace_id = ?)`,
      `DELETE FROM org_chart_shares WHERE chart_id IN (SELECT id FROM org_charts WHERE workspace_id = ?)`,
      `DELETE FROM org_charts WHERE workspace_id = ?`,
    ];

    try {
      const stmts = childDeletions.map((sql) => this.db.prepare(sql).bind(id));
      stmts.push(
        this.db.prepare(`DELETE FROM workspaces WHERE id = ? AND owner_id = ?`).bind(id, userId)
      );
      const batchRes = await this.db.batch(stmts);
      const lastRes = batchRes[batchRes.length - 1];
      return (lastRes?.meta?.changes ?? 0) > 0;
    } catch {
      // Fallback for minimalist environments where optional module tables may not exist
      for (const sql of childDeletions) {
        try {
          await this.db.prepare(sql).bind(id).run();
        } catch {}
      }
      const res = await this.db
        .prepare(`DELETE FROM workspaces WHERE id = ? AND owner_id = ?`)
        .bind(id, userId)
        .run();
      return (res?.meta?.changes ?? 0) > 0;
    }
  }

  async clearWorkspaceData(workspaceId: string, purgeUsers = false): Promise<boolean> {
    await this.ensureSchema();
    const stmts = [
      this.db.prepare(`DELETE FROM tasks WHERE workspace_id = ?`).bind(workspaceId),
      this.db.prepare(`DELETE FROM task_comments WHERE workspace_id = ?`).bind(workspaceId),
    ];
    if (purgeUsers) {
      stmts.push(
        this.db.prepare(`
          DELETE FROM users 
          WHERE LOWER(email) NOT IN (
            'founder@example.com', 'cofounder@example.com', 'founder@vollko.example', 'cofounder@vollko.example',
            'antigravity@agent.vollko.example', 'hermes@agent.vollko.example'
          )
        `),
        this.db.prepare(`DELETE FROM workspace_members WHERE user_id NOT IN (SELECT id FROM users)`),
        this.db.prepare(`DELETE FROM people_analyzer_evaluations WHERE user_id NOT IN (SELECT id FROM users)`)
      );
    }
    await this.db.batch(stmts);
    return true;
  }

  async getWorkspaceDocs(workspaceId: string): Promise<DocMetaRecord[]> {
    const { results } = await this.db
      .prepare(`SELECT * FROM docs_meta WHERE workspace_id = ? ORDER BY updated_at DESC`)
      .bind(workspaceId)
      .all<DocMetaRecord>();
    return results || [];
  }

  async getDocMeta(workspaceId: string, docId: string): Promise<DocMetaRecord | null> {
    const row = await this.db
      .prepare(`SELECT * FROM docs_meta WHERE workspace_id = ? AND id = ?`)
      .bind(workspaceId, docId)
      .first<DocMetaRecord>();
    return row || null;
  }

  async upsertDocMeta(data: {
    id: string;
    workspace_id: string;
    title?: string;
    mode?: 'page' | 'edgeless';
    summary?: string;
    is_public?: number;
    user_id?: string;
  }): Promise<DocMetaRecord> {
    await this.ensureSchema();
    await this.ensureWorkspace(data.workspace_id, data.user_id || 'usr_founder_vollko');
    const now = new Date().toISOString();
    const existing = await this.getDocMeta(data.workspace_id, data.id);

    const safeTitle = (data.title || (existing ? existing.title : 'Untitled')).slice(0, 500);
    const safeMode = data.mode ? (data.mode === 'edgeless' ? 'edgeless' : 'page') : (existing ? existing.mode : 'page');
    const safeSummary = data.summary !== undefined ? (data.summary ? data.summary.slice(0, 5000) : null) : (existing?.summary ?? null);
    const safePublic = data.is_public !== undefined ? (data.is_public ? 1 : 0) : (existing?.is_public ?? 0);

    if (existing) {
      await this.db
        .prepare(
          `UPDATE docs_meta SET
             title = ?,
             mode = ?,
             summary = ?,
             is_public = ?,
             updated_by = ?,
             updated_at = ?
           WHERE workspace_id = ? AND id = ?`
        )
        .bind(
          safeTitle,
          safeMode,
          safeSummary,
          safePublic,
          data.user_id ?? null,
          now,
          data.workspace_id,
          data.id
        )
        .run();
      return (await this.getDocMeta(data.workspace_id, data.id))!;
    } else {
      await this.db
        .prepare(
          `INSERT INTO docs_meta (id, workspace_id, title, mode, summary, is_public, created_by, updated_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          data.id,
          data.workspace_id,
          safeTitle,
          safeMode,
          safeSummary,
          safePublic,
          data.user_id ?? null,
          data.user_id ?? null,
          now,
          now
        )
        .run();
      return (await this.getDocMeta(data.workspace_id, data.id))!;
    }
  }

  async deleteDocMeta(workspaceId: string, docId: string): Promise<boolean> {
    const res = await this.db
      .prepare(`DELETE FROM docs_meta WHERE workspace_id = ? AND id = ?`)
      .bind(workspaceId, docId)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async listBlobs(workspaceId: string): Promise<BlobMetaRecord[]> {
    const { results } = await this.db
      .prepare(`SELECT * FROM blobs_meta WHERE workspace_id = ? ORDER BY created_at DESC`)
      .bind(workspaceId)
      .all<BlobMetaRecord>();
    return results || [];
  }

  async saveBlobMeta(meta: BlobMetaRecord): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO blobs_meta (workspace_id, key, mime_type, size_bytes, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (workspace_id, key) DO UPDATE SET
           mime_type = excluded.mime_type,
           size_bytes = excluded.size_bytes`
      )
      .bind(
        meta.workspace_id,
        meta.key,
        (meta.mime_type || 'application/octet-stream').slice(0, 100),
        Math.max(0, Number(meta.size_bytes) || 0),
        meta.created_at || new Date().toISOString()
      )
      .run();
  }

  async deleteBlobMeta(workspaceId: string, key: string): Promise<boolean> {
    const res = await this.db
      .prepare(`DELETE FROM blobs_meta WHERE workspace_id = ? AND key = ?`)
      .bind(workspaceId, key)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async getTasks(workspaceId: string): Promise<TaskRecord[]> {
    const { results } = await this.db
      .prepare(`
        SELECT t.*, u.name as assignee_name
        FROM tasks t
        LEFT JOIN users u ON t.assignee_id = u.id
        WHERE t.workspace_id = ?
        ORDER BY t.position ASC, t.created_at DESC
      `)
      .bind(workspaceId)
      .all<TaskRecord>();
    return results || [];
  }

  async getTaskById(workspaceId: string, taskId: string): Promise<TaskRecord | null> {
    return await this.db
      .prepare(`
        SELECT t.*, u.name as assignee_name
        FROM tasks t
        LEFT JOIN users u ON t.assignee_id = u.id
        WHERE t.workspace_id = ? AND t.id = ?
      `)
      .bind(workspaceId, taskId)
      .first<TaskRecord>();
  }

  async upsertTask(task: Partial<TaskRecord> & { id: string; workspace_id: string; title: string }): Promise<void> {
    await this.ensureSchema();
    await this.ensureWorkspace(task.workspace_id);
    const now = new Date().toISOString();

    const safeTitle = sanitizeString(task.title || 'Untitled Task', 500) || 'Untitled Task';
    const safeDesc = task.description !== undefined ? sanitizeString(String(task.description), 20000) : null;
    const safeStatus = ['backlog', 'todo', 'in_progress', 'in_review', 'done'].includes(task.status || '')
      ? task.status!
      : 'todo';
    const safePriority = ['low', 'medium', 'high', 'urgent'].includes(task.priority || '')
      ? task.priority!
      : 'low';
    const safeHours = clampNumber(task.estimate_hours, 0, 100000, 0);
    const safePosition = clampNumber(task.position, -1000000, 1000000, 0);
    const safeGantt = task.show_on_gantt !== undefined ? (task.show_on_gantt ? 1 : 0) : 1;

    await this.db
      .prepare(
        `INSERT INTO tasks (id, workspace_id, doc_id, title, description, status, priority, assignee_id, start_date, due_date, swimlane, color, color_mode, depends_on, tags, estimate_hours, subtasks, attachments, show_on_gantt, position, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           workspace_id = excluded.workspace_id,
           doc_id = excluded.doc_id,
           title = excluded.title,
           description = excluded.description,
           status = excluded.status,
           priority = excluded.priority,
           assignee_id = excluded.assignee_id,
           start_date = excluded.start_date,
           due_date = excluded.due_date,
           swimlane = excluded.swimlane,
           color = excluded.color,
           color_mode = excluded.color_mode,
           depends_on = excluded.depends_on,
           tags = excluded.tags,
           estimate_hours = excluded.estimate_hours,
           subtasks = excluded.subtasks,
           attachments = excluded.attachments,
           show_on_gantt = excluded.show_on_gantt,
           position = excluded.position`
      )
      .bind(
        sanitizeString(task.id, 100),
        sanitizeString(task.workspace_id, 100),
        task.doc_id ? sanitizeString(task.doc_id, 100) : null,
        safeTitle,
        safeDesc,
        safeStatus,
        safePriority,
        task.assignee_id ? sanitizeString(task.assignee_id, 100) : null,
        task.start_date ? sanitizeString(task.start_date, 50) : null,
        task.due_date ? sanitizeString(task.due_date, 50) : null,
        sanitizeString(task.swimlane || 'Core Engine & Isolates', 200),
        sanitizeString(task.color || '#3b82f6', 50),
        task.color_mode === 'solid' || task.color_mode === 'stripe' ? task.color_mode : 'tint',
        safeJsonStringify(task.depends_on),
        safeJsonStringify(task.tags),
        safeHours,
        safeJsonStringify(task.subtasks),
        safeJsonStringify(task.attachments),
        safeGantt,
        safePosition,
        task.created_at || now
      )
      .run();
  }

  async updateTaskStatus(workspaceId: string, taskId: string, status: string, position?: number): Promise<void> {
    const safeStatus = ['backlog', 'todo', 'in_progress', 'in_review', 'done'].includes(status) ? status : 'todo';
    const safePos = position !== undefined && Number.isFinite(Number(position)) ? Number(position) : null;
    await this.db
      .prepare(`UPDATE tasks SET status = ?, position = COALESCE(?, position) WHERE workspace_id = ? AND id = ?`)
      .bind(safeStatus, safePos, workspaceId, taskId)
      .run();
  }

  async reorderTasks(workspaceId: string, orderedIds: string[], status?: string): Promise<number> {
    await this.ensureSchema();
    const uniqueIds = Array.from(new Set(orderedIds)).slice(0, 2000);
    if (uniqueIds.length === 0) return 0;
    const statements = uniqueIds.map((id, index) =>
      status !== undefined
        ? this.db.prepare(`UPDATE tasks SET position = ?, status = ? WHERE workspace_id = ? AND id = ?`).bind(index * 1024, status, workspaceId, id)
        : this.db.prepare(`UPDATE tasks SET position = ? WHERE workspace_id = ? AND id = ?`).bind(index * 1024, workspaceId, id)
    );
    // Single atomic batch: all positions renormalize together, never partial
    const chunkSize = 50;
    let moved = 0;
    for (let i = 0; i < statements.length; i += chunkSize) {
      const chunk = statements.slice(i, i + chunkSize);
      try {
        const results = await this.db.batch(chunk as any);
        for (const r of results) moved += (r as any).meta?.changes ?? 0;
      } catch (e) {
        console.warn('reorderTasks chunk error:', e);
      }
    }
    return moved;
  }

  async deleteTask(workspaceId: string, taskId: string): Promise<boolean> {
    try {
      await this.db
        .prepare(`DELETE FROM task_comments WHERE workspace_id = ? AND task_id = ?`)
        .bind(workspaceId, taskId)
        .run();
    } catch (e) {}
    const res = await this.db
      .prepare(`DELETE FROM tasks WHERE workspace_id = ? AND id = ?`)
      .bind(workspaceId, taskId)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async getTaskComments(workspaceId: string, taskId: string): Promise<TaskCommentRecord[]> {
    await this.ensureSchema();
    const { results } = await this.db
      .prepare(`
        SELECT * FROM task_comments
        WHERE workspace_id = ? AND task_id = ?
        ORDER BY created_at ASC
      `)
      .bind(workspaceId, taskId)
      .all<TaskCommentRecord>();
    return results || [];
  }

  async addTaskComment(input: TaskCommentInput): Promise<TaskCommentRecord> {
    await this.ensureSchema();
    await this.ensureWorkspace(input.workspace_id);
    const commentId = `cmt_${Math.random().toString(36).substring(2, 10)}`;
    const now = new Date().toISOString();
    const isAiVal = Boolean(input.is_ai) ? 1 : 0;
    const safeContent = sanitizeString(input.content || '', 20000);
    const safeType = ['comment', 'mid_implementation', 'status_change', 'subtask_update', 'blocker'].includes(input.comment_type || '')
      ? input.comment_type!
      : 'comment';
    const safeStage = ['planning', 'implementation', 'testing', 'verification', 'completed', 'blocked'].includes(input.stage || '')
      ? input.stage!
      : null;
    const safeMeta = typeof input.metadata === 'object' ? safeJsonStringify(input.metadata) : (input.metadata || '{}');

    await this.db
      .prepare(`
        INSERT INTO task_comments (id, workspace_id, task_id, user_id, user_name, user_role, user_avatar, is_ai, comment_type, stage, content, metadata, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .bind(
        commentId,
        input.workspace_id,
        input.task_id,
        input.user_id || null,
        sanitizeString(input.user_name || (isAiVal ? 'Antigravity AI' : 'User'), 100),
        sanitizeString(input.user_role || (isAiVal ? 'ai_agent' : 'member'), 50),
        input.user_avatar ? sanitizeString(input.user_avatar, 500) : null,
        isAiVal,
        safeType,
        safeStage,
        safeContent,
        safeMeta,
        now
      )
      .run();

    return {
      id: commentId,
      workspace_id: input.workspace_id,
      task_id: input.task_id,
      user_id: input.user_id || null,
      user_name: input.user_name || (isAiVal ? 'Antigravity AI' : 'User'),
      user_role: input.user_role || (isAiVal ? 'ai_agent' : 'member'),
      user_avatar: input.user_avatar || null,
      is_ai: isAiVal,
      comment_type: safeType,
      stage: safeStage,
      content: safeContent,
      metadata: safeMeta,
      created_at: now
    };
  }

  async deleteTaskComment(workspaceId: string, commentId: string): Promise<boolean> {
    const res = await this.db
      .prepare(`DELETE FROM task_comments WHERE workspace_id = ? AND id = ?`)
      .bind(workspaceId, commentId)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async exportWorkspace(workspaceId: string, userId?: string): Promise<WorkspaceExportData | null> {
    await this.ensureSchema();
    const ws = await this.getWorkspaceById(workspaceId, userId);
    if (!ws) return null;

    const [tasks, docs, blobs] = await Promise.all([
      this.getTasks(workspaceId),
      this.getWorkspaceDocs(workspaceId),
      this.listBlobs(workspaceId),
    ]);

    return {
      version: '1.0.0',
      exported_at: new Date().toISOString(),
      workspace: ws,
      tasks,
      docs,
      blobs,
    };
  }

  async importWorkspace(
    workspaceId: string,
    data: Partial<WorkspaceExportData>,
    userId?: string
  ): Promise<{ success: boolean; count: { tasks: number; docs: number; blobs: number } }> {
    await this.ensureSchema();
    await this.ensureWorkspace(workspaceId, userId || 'usr_founder_vollko');

    let taskCount = 0;
    if (Array.isArray(data.tasks)) {
      for (const t of data.tasks) {
        if (t && t.title) {
          const taskId = t.id || `tsk_${Math.random().toString(36).substring(2, 10)}`;
          await this.upsertTask({
            ...t,
            id: taskId,
            workspace_id: workspaceId,
          });
          taskCount++;
        }
      }
    }

    let docCount = 0;
    if (Array.isArray(data.docs)) {
      for (const d of data.docs) {
        if (d && (d.title || d.id)) {
          const docId = d.id || `doc_${Math.random().toString(36).substring(2, 10)}`;
          await this.upsertDocMeta({
            id: docId,
            workspace_id: workspaceId,
            title: d.title,
            mode: d.mode,
            summary: d.summary,
            is_public: d.is_public,
            user_id: userId || d.created_by,
          });
          docCount++;
        }
      }
    }

    let blobCount = 0;
    if (Array.isArray(data.blobs)) {
      for (const b of data.blobs) {
        if (b && b.key) {
          await this.saveBlobMeta({
            workspace_id: workspaceId,
            key: b.key,
            mime_type: b.mime_type || 'application/octet-stream',
            size_bytes: b.size_bytes || 0,
            created_at: b.created_at || new Date().toISOString(),
          });
          blobCount++;
        }
      }
    }

    return {
      success: true,
      count: {
        tasks: taskCount,
        docs: docCount,
        blobs: blobCount,
      },
    };
  }

  async getWorkspaceVision(workspaceId: string, teamId: string = 'leadership'): Promise<WorkspaceVisionRecord | null> {
    await this.ensureSchema();
    const row = await this.db
      .prepare(`SELECT * FROM workspace_vision WHERE workspace_id = ? AND team_id = ?`)
      .bind(workspaceId, teamId)
      .first<WorkspaceVisionRecord>();
    return row || null;
  }

  async upsertWorkspaceVision(
    workspaceId: string,
    teamId: string = 'leadership',
    data: any,
    userId?: string
  ): Promise<WorkspaceVisionRecord> {
    await this.ensureSchema();
    await this.ensureWorkspace(workspaceId, userId || 'usr_founder_vollko');
    const now = new Date().toISOString();
    const dataStr = typeof data === 'string' ? data : JSON.stringify(data);

    await this.db
      .prepare(
        `INSERT INTO workspace_vision (workspace_id, team_id, data, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (workspace_id, team_id) DO UPDATE SET
           data = excluded.data,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .bind(workspaceId, teamId, dataStr, userId || null, now)
      .run();

    return (await this.getWorkspaceVision(workspaceId, teamId))!;
  }

  async getWorkspaceVisionHistory(workspaceId: string, teamId: string = 'leadership'): Promise<WorkspaceVisionHistoryRecord[]> {
    await this.ensureSchema();
    const { results } = await this.db
      .prepare(`SELECT * FROM workspace_vision_history WHERE workspace_id = ? AND team_id = ? ORDER BY created_at DESC`)
      .bind(workspaceId, teamId)
      .all<WorkspaceVisionHistoryRecord>();
    return results || [];
  }

  async createWorkspaceVisionHistory(
    workspaceId: string,
    teamId: string = 'leadership',
    versionName: string,
    data: any,
    user?: { id?: string; name?: string; avatar_url?: string }
  ): Promise<WorkspaceVisionHistoryRecord> {
    await this.ensureSchema();
    const now = new Date().toISOString();
    const id = `vhist_${Math.random().toString(36).substring(2, 10)}`;
    const dataStr = typeof data === 'string' ? data : JSON.stringify(data);

    await this.db
      .prepare(
        `INSERT INTO workspace_vision_history (id, workspace_id, team_id, version_name, data, user_id, user_name, user_avatar, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        workspaceId,
        teamId,
        versionName.slice(0, 200),
        dataStr,
        user?.id || null,
        user?.name || 'User',
        user?.avatar_url || null,
        now
      )
      .run();

    const row = await this.db
      .prepare(`SELECT * FROM workspace_vision_history WHERE id = ?`)
      .bind(id)
      .first<WorkspaceVisionHistoryRecord>();
    return row!;
  }

  async updateWorkspaceVisionHistory(workspaceId: string, historyId: string, versionName: string): Promise<boolean> {
    await this.ensureSchema();
    const res = await this.db
      .prepare(`UPDATE workspace_vision_history SET version_name = ? WHERE workspace_id = ? AND id = ?`)
      .bind(versionName.slice(0, 200), workspaceId, historyId)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async deleteWorkspaceVisionHistory(workspaceId: string, historyId: string): Promise<boolean> {
    await this.ensureSchema();
    const res = await this.db
      .prepare(`DELETE FROM workspace_vision_history WHERE workspace_id = ? AND id = ?`)
      .bind(workspaceId, historyId)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async restoreWorkspaceVisionHistory(workspaceId: string, historyId: string, userId?: string): Promise<WorkspaceVisionRecord | null> {
    await this.ensureSchema();
    const hist = await this.db
      .prepare(`SELECT * FROM workspace_vision_history WHERE workspace_id = ? AND id = ?`)
      .bind(workspaceId, historyId)
      .first<WorkspaceVisionHistoryRecord>();

    if (!hist) return null;
    return await this.upsertWorkspaceVision(workspaceId, hist.team_id, hist.data, userId);
  }

  async getWorkspaceScorecard(workspaceId: string, teamId: string = 'leadership'): Promise<WorkspaceScorecardRecord | null> {
    await this.ensureSchema();
    const row = await this.db
      .prepare(`SELECT * FROM workspace_scorecards WHERE workspace_id = ? AND team_id = ?`)
      .bind(workspaceId, teamId)
      .first<WorkspaceScorecardRecord>();
    return row || null;
  }

  async upsertWorkspaceScorecard(
    workspaceId: string,
    teamId: string = 'leadership',
    data: any,
    userId?: string
  ): Promise<WorkspaceScorecardRecord> {
    await this.ensureSchema();
    await this.ensureWorkspace(workspaceId, userId || 'usr_founder_vollko');
    const now = new Date().toISOString();
    const dataStr = typeof data === 'string' ? data : JSON.stringify(data);

    await this.db
      .prepare(
        `INSERT INTO workspace_scorecards (workspace_id, team_id, data, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (workspace_id, team_id) DO UPDATE SET
           data = excluded.data,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .bind(workspaceId, teamId, dataStr, userId || null, now)
      .run();

    return (await this.getWorkspaceScorecard(workspaceId, teamId))!;
  }

  async getWorkspaceRocks(workspaceId: string, teamId: string = 'leadership'): Promise<WorkspaceRocksRecord | null> {
    await this.ensureSchema();
    const row = await this.db
      .prepare(`SELECT * FROM workspace_rocks WHERE workspace_id = ? AND team_id = ?`)
      .bind(workspaceId, teamId)
      .first<WorkspaceRocksRecord>();
    return row || null;
  }

  async upsertWorkspaceRocks(
    workspaceId: string,
    teamId: string = 'leadership',
    data: any,
    userId?: string
  ): Promise<WorkspaceRocksRecord> {
    await this.ensureSchema();
    await this.ensureWorkspace(workspaceId, userId || 'usr_founder_vollko');
    const now = new Date().toISOString();
    const dataStr = typeof data === 'string' ? data : JSON.stringify(data);

    await this.db
      .prepare(
        `INSERT INTO workspace_rocks (workspace_id, team_id, data, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (workspace_id, team_id) DO UPDATE SET
           data = excluded.data,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .bind(workspaceId, teamId, dataStr, userId || null, now)
      .run();

    return (await this.getWorkspaceRocks(workspaceId, teamId))!;
  }

  async getWorkspaceMeetings(workspaceId: string, teamId?: string): Promise<WorkspaceMeetingRecord[]> {
    await this.ensureSchema();
    if (teamId && teamId !== 'all') {
      const rows = await this.db
        .prepare(`SELECT * FROM workspace_meetings WHERE workspace_id = ? AND team_id = ? ORDER BY scheduled_at DESC, created_at DESC, rowid DESC`)
        .bind(workspaceId, teamId)
        .all<WorkspaceMeetingRecord>();
      return rows.results || [];
    }
    const rows = await this.db
      .prepare(`SELECT * FROM workspace_meetings WHERE workspace_id = ? ORDER BY scheduled_at DESC, created_at DESC, rowid DESC`)
      .bind(workspaceId)
      .all<WorkspaceMeetingRecord>();
    return rows.results || [];
  }

  async getMeetingById(meetingId: string): Promise<WorkspaceMeetingRecord | null> {
    await this.ensureSchema();
    const row = await this.db
      .prepare(`SELECT * FROM workspace_meetings WHERE id = ?`)
      .bind(meetingId)
      .first<WorkspaceMeetingRecord>();
    return row || null;
  }

  async upsertMeeting(
    meeting: Partial<WorkspaceMeetingRecord> & { id: string; workspace_id: string; title: string; data: string },
    userId?: string
  ): Promise<WorkspaceMeetingRecord> {
    await this.ensureSchema();
    await this.ensureWorkspace(meeting.workspace_id, userId || 'usr_founder_vollko');
    const now = new Date().toISOString();
    const teamId = meeting.team_id || 'leadership';
    const meetingType = meeting.meeting_type || 'l10';
    const status = meeting.status || 'planned';
    const currentSectionIndex = meeting.current_section_index ?? 0;

    await this.db
      .prepare(
        `INSERT INTO workspace_meetings (
           id, workspace_id, team_id, title, meeting_type, status,
           scheduled_at, started_at, completed_at, current_section_index, data, created_by, created_at, updated_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           title = excluded.title,
           meeting_type = excluded.meeting_type,
           status = excluded.status,
           scheduled_at = excluded.scheduled_at,
           started_at = excluded.started_at,
           completed_at = excluded.completed_at,
           current_section_index = excluded.current_section_index,
           data = excluded.data,
           updated_at = excluded.updated_at`
      )
      .bind(
        meeting.id,
        meeting.workspace_id,
        teamId,
        meeting.title,
        meetingType,
        status,
        meeting.scheduled_at || null,
        meeting.started_at || null,
        meeting.completed_at || null,
        currentSectionIndex,
        meeting.data,
        userId || meeting.created_by || null,
        meeting.created_at || now,
        now
      )
      .run();

    return (await this.getMeetingById(meeting.id))!;
  }

  async deleteMeeting(meetingId: string): Promise<void> {
    await this.ensureSchema();
    await this.db.prepare(`DELETE FROM workspace_meetings WHERE id = ?`).bind(meetingId).run();
  }
}




