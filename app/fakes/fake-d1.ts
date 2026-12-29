import type { D1Database, D1PreparedStatement, D1Response, D1Result, D1ExecResult } from '@cloudflare/workers-types';

export class FakeD1Database implements Partial<D1Database> {
  private users: Map<string, any> = new Map();
  private userSessions: Map<string, any> = new Map();
  private userInvites: Map<string, any> = new Map();
  private passwordResets: Map<string, any> = new Map();
  private workspaces: Map<string, any> = new Map();
  private workspaceMembers: Map<string, any> = new Map();
  private docsMeta: Map<string, any> = new Map();
  private blobsMeta: Map<string, any> = new Map();
  private tasks: Map<string, any> = new Map();
  private taskComments: Map<string, any> = new Map();
  private workspaceVision: Map<string, any> = new Map();
  private workspaceVisionHistory: Map<string, any> = new Map();
  private workspaceScorecards: Map<string, any> = new Map();
  private workspaceRocks: Map<string, any> = new Map();
  private workspaceMeetings: Map<string, any> = new Map();


  constructor() {
    const defaultAdmins = [
      { id: 'usr_founder_demo', name: 'Vlad', email: 'founder@example.com', role: 'super_admin', job_title: 'Founder', department: 'Founders' },
      { id: 'usr_cofounder_demo', name: 'Alice', email: 'cofounder@example.com', role: 'super_admin', job_title: 'Founder', department: 'Founders' },
      { id: 'usr_founder_vollko', name: 'Vlad', email: 'founder@vollko.example', role: 'super_admin', job_title: 'Founder', department: 'Founders' },
      { id: 'usr_cofounder_vollko', name: 'Alice', email: 'cofounder@vollko.example', role: 'super_admin', job_title: 'Founder', department: 'Founders' },
      { id: 'usr_agent_antigravity', name: 'Antigravity AI', email: 'antigravity@agent.vollko.example', role: 'ai_agent', job_title: 'Autonomous Engineering Agent', department: 'AI & Autonomous Systems' },
      { id: 'usr_agent_hermes', name: 'Hermes AI', email: 'hermes@agent.vollko.example', role: 'ai_agent', job_title: 'Serverless AI Agent', department: 'AI & Autonomous Systems' },
    ];
    for (const admin of defaultAdmins) {
      this.users.set(admin.id, admin);
      this.workspaceMembers.set(`ws_main:${admin.id}`, { workspace_id: 'ws_main', user_id: admin.id, role: 'owner' });
      this.workspaceMembers.set(`default:${admin.id}`, { workspace_id: 'default', user_id: admin.id, role: 'owner' });
    }
    this.workspaces.set('ws_main', {
      id: 'ws_main',
      name: 'Main Workspace',
      owner_id: 'usr_founder_vollko',
      is_team: 1,
      is_public: 0,
      created_at: new Date().toISOString(),
    });
    this.workspaces.set('default', {
      id: 'default',
      name: 'Engineering & Architecture',
      owner_id: 'usr_founder_vollko',
      is_team: 1,
      is_public: 0,
      created_at: new Date().toISOString(),
    });
  }

  prepare(query: string): D1PreparedStatement {
    return new FakeD1PreparedStatement(query, this) as any;
  }

  async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
    const responses: D1Result<T>[] = [];
    for (const stmt of statements) {
      const res = await (stmt as any).run();
      responses.push(res);
    }
    return responses;
  }

  async exec(query: string): Promise<D1ExecResult> {
    return { count: 0, duration: 0 };
  }

  // Internal storage helpers
  _tables = {
    users: this.users,
    userSessions: this.userSessions,
    userInvites: this.userInvites,
    passwordResets: this.passwordResets,
    workspaces: this.workspaces,
    workspaceMembers: this.workspaceMembers,
    docsMeta: this.docsMeta,
    blobsMeta: this.blobsMeta,
    tasks: this.tasks,
    taskComments: this.taskComments,
    workspaceVision: this.workspaceVision,
    workspaceVisionHistory: this.workspaceVisionHistory,
    workspaceScorecards: this.workspaceScorecards,
    workspaceRocks: this.workspaceRocks,
    workspaceMeetings: this.workspaceMeetings,
  };

}

export class FakeD1PreparedStatement implements Partial<D1PreparedStatement> {
  private boundArgs: any[] = [];

  constructor(private sql: string, private db: FakeD1Database) {}

  bind(...values: any[]): D1PreparedStatement {
    this.boundArgs = values;
    return this as any;
  }

  async first<T = unknown>(colName?: string): Promise<T | null> {
    const allRes = await this.all<T>();
    if (allRes.results && allRes.results.length > 0) {
      return allRes.results[0];
    }
    return null;
  }

  async all<T = unknown>(): Promise<D1Result<T>> {
    const sql = this.sql.trim().toLowerCase();

    // 1. SELECT users by email or id
    if (sql.includes('from users')) {
      if (sql.includes('where email = ?') || sql.includes('where lower(email) = lower(?)') || sql.includes('lower(email)')) {
        const email = String(this.boundArgs[0] || '').toLowerCase();
        const user = Array.from(this.db._tables.users.values()).find(u => String(u.email || '').toLowerCase() === email);
        return { results: user ? [user as T] : [], success: true, meta: { changes: 0 } as any };
      }
      if (sql.includes('where id = ?')) {
        const id = this.boundArgs[0];
        const user = this.db._tables.users.get(id);
        return { results: user ? [user as T] : [], success: true, meta: { changes: 0 } as any };
      }
      // List all users
      const allUsers = Array.from(this.db._tables.users.values());
      return { results: allUsers as T[], success: true, meta: { changes: 0 } as any };
    }

    // 2. SELECT user_sessions
    if (sql.includes('from user_sessions')) {
      if (sql.includes('where token = ?')) {
        const token = this.boundArgs[0];
        const session = this.db._tables.userSessions.get(token);
        return { results: session ? [session as T] : [], success: true, meta: { changes: 0 } as any };
      }
      return { results: Array.from(this.db._tables.userSessions.values()) as T[], success: true, meta: { changes: 0 } as any };
    }

    // 3. SELECT user_invites
    if (sql.includes('from user_invites')) {
      if (sql.includes('where token = ?')) {
        const token = this.boundArgs[0];
        const invite = this.db._tables.userInvites.get(token);
        return { results: invite ? [invite as T] : [], success: true, meta: { changes: 0 } as any };
      }
      return { results: Array.from(this.db._tables.userInvites.values()) as T[], success: true, meta: { changes: 0 } as any };
    }

    // 3.5 SELECT password_resets
    if (sql.includes('from password_resets')) {
      if (sql.includes('where token = ?')) {
        const token = this.boundArgs[0];
        const record = this.db._tables.passwordResets.get(token);
        return { results: record ? [record as T] : [], success: true, meta: { changes: 0 } as any };
      }
      return { results: Array.from(this.db._tables.passwordResets.values()) as T[], success: true, meta: { changes: 0 } as any };
    }

    // 4. SELECT workspace_members with join
    if (sql.includes('from workspace_members')) {
      const wsId = this.boundArgs[0];
      const members = Array.from(this.db._tables.workspaceMembers.values())
        .filter(m => !wsId || m.workspace_id === wsId)
        .map(m => {
          const u = this.db._tables.users.get(m.user_id) || {};
          return {
            ...m,
            name: u.name || m.user_id,
            user_name: u.name || m.user_id,
            email: u.email || `${m.user_id}@pmtool.internal`,
            user_email: u.email || `${m.user_id}@pmtool.internal`,
            avatar_url: u.avatar_url,
            user_role: u.role || 'member',
            job_title: u.job_title,
            department: u.department
          };
        });
      return { results: members as T[], success: true, meta: { changes: 0 } as any };
    }

    // 5. SELECT single workspace by ID
    if (sql.includes('where w.id = ?') || (sql.includes('where id = ?') && sql.includes('workspaces'))) {
      const id = this.boundArgs.find(arg => typeof arg === 'string' && this.db._tables.workspaces.has(arg))
        || (this.boundArgs.length > 1 ? this.boundArgs[1] : this.boundArgs[0]);
      const ws = id ? this.db._tables.workspaces.get(id) : null;
      if (!ws) return { results: [], success: true, meta: { changes: 0 } as any };
      // Faithful access predicate for the membership-join variant:
      // (is_public OR is_team OR owner OR member). Binds: [userId, workspaceId, userId].
      if (sql.includes('workspace_members')) {
        const userId = this.boundArgs[0];
        const isMember = Array.from(this.db._tables.workspaceMembers.values())
          .some(m => m.workspace_id === ws.id && m.user_id === userId);
        const visible = ws.is_public === 1 || ws.is_team === 1 || ws.owner_id === userId || isMember;
        if (!visible) return { results: [], success: true, meta: { changes: 0 } as any };
      } else if (sql.includes('is_public = 1') && ws.is_public !== 1) {
        // Guest lookup: `WHERE id = ? AND is_public = 1`
        return { results: [], success: true, meta: { changes: 0 } as any };
      }
      return { results: [ws as T], success: true, meta: { changes: 0 } as any };
    }

    // 5b. SELECT single member role
    if (sql.includes('select role from workspace_members')) {
      const [workspace_id, user_id] = this.boundArgs;
      const member = this.db._tables.workspaceMembers.get(`${workspace_id}:${user_id}`);
      return { results: member ? [{ role: member.role } as T] : [], success: true, meta: { changes: 0 } as any };
    }

    // 6. SELECT workspaces for user
    if (sql.includes('select w.* from workspaces') || sql.includes('from workspaces')) {
      const userId = this.boundArgs[0];
      const wsList = Array.from(this.db._tables.workspaces.values());
      const filtered = wsList.filter(w => {
        const key = `${w.id}:${userId}`;
        return this.db._tables.workspaceMembers.has(key) || w.owner_id === userId || w.is_public === 1;
      });
      return { results: filtered as T[], success: true, meta: { changes: 0 } as any };
    }

    // 7. SELECT docs_meta
    if (sql.includes('from docs_meta')) {
      const wsId = this.boundArgs[0];
      const docId = this.boundArgs[1];
      let docs = Array.from(this.db._tables.docsMeta.values());
      if (wsId) docs = docs.filter(d => d.workspace_id === wsId);
      if (docId) docs = docs.filter(d => d.id === docId);
      return { results: docs as T[], success: true, meta: { changes: 0 } as any };
    }

    // 8. SELECT blobs_meta
    if (sql.includes('from blobs_meta')) {
      const wsId = this.boundArgs[0];
      let blobs = Array.from(this.db._tables.blobsMeta.values());
      if (wsId) blobs = blobs.filter(b => b.workspace_id === wsId);
      return { results: blobs as T[], success: true, meta: { changes: 0 } as any };
    }

    // 9. SELECT tasks
    if (sql.includes('from tasks')) {
      const wsId = this.boundArgs[0];
      const taskId = this.boundArgs[1];
      let tasks = Array.from(this.db._tables.tasks.values());
      if (wsId) tasks = tasks.filter(t => t.workspace_id === wsId);
      if (taskId) tasks = tasks.filter(t => t.id === taskId);

      // Join user name as assignee_name
      tasks = tasks.map(t => {
        let name = 'Unassigned';
        if (t.assignee_id) {
          const u = this.db._tables.users.get(t.assignee_id);
          if (u) {
            name = u.name;
          } else {
            name = t.assignee_id.replace(/^usr_/, '').split('_').map((p: string) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
          }
        }
        return {
          ...t,
          assignee_name: name,
        };
      });

      // Sort by position ASC
      if (sql.includes('position asc') || sql.includes('t.position asc')) {
        tasks.sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0));
      }

      return { results: tasks as T[], success: true, meta: { changes: 0 } as any };
    }

    // 9.5 SELECT task_comments
    if (sql.includes('from task_comments')) {
      let comments = Array.from(this.db._tables.taskComments.values());
      if (sql.includes('workspace_id = ?') && sql.includes('task_id = ?')) {
        const wsId = this.boundArgs[0];
        const tskId = this.boundArgs[1];
        comments = comments.filter(c => c.workspace_id === wsId && c.task_id === tskId);
      } else if (sql.includes('task_id = ?')) {
        const tskId = this.boundArgs[0];
        comments = comments.filter(c => c.task_id === tskId);
      } else if (sql.includes('workspace_id = ?')) {
        const wsId = this.boundArgs[0];
        comments = comments.filter(c => c.workspace_id === wsId);
      }
      comments.sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
      return { results: comments as T[], success: true, meta: { changes: 0 } as any };
    }

    // 10. SELECT workspace_vision
    if (sql.includes('from workspace_vision') && !sql.includes('workspace_vision_history')) {
      const [wsId, teamId] = this.boundArgs;
      const key = `${wsId}:${teamId || 'leadership'}`;
      const item = this.db._tables.workspaceVision.get(key);
      return { results: item ? [item as T] : [], success: true, meta: { changes: 0 } as any };
    }

    // 11. SELECT workspace_vision_history
    if (sql.includes('from workspace_vision_history')) {
      if (sql.includes('where id = ?') || sql.includes('where workspace_id = ? and id = ?')) {
        const id = this.boundArgs.length === 2 ? this.boundArgs[1] : this.boundArgs[0];
        const item = this.db._tables.workspaceVisionHistory.get(id);
        return { results: item ? [item as T] : [], success: true, meta: { changes: 0 } as any };
      }
      const [wsId, teamId] = this.boundArgs;
      let items = Array.from(this.db._tables.workspaceVisionHistory.values());
      if (wsId) items = items.filter(h => h.workspace_id === wsId);
      if (teamId) items = items.filter(h => h.team_id === teamId);
      items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      return { results: items as T[], success: true, meta: { changes: 0 } as any };
    }

    // 12. SELECT workspace_scorecards
    if (sql.includes('from workspace_scorecards')) {
      const [wsId, teamId] = this.boundArgs;
      const key = `${wsId}:${teamId || 'leadership'}`;
      const item = this.db._tables.workspaceScorecards.get(key);
      return { results: item ? [item as T] : [], success: true, meta: { changes: 0 } as any };
    }

    // 13. SELECT workspace_rocks
    if (sql.includes('from workspace_rocks')) {
      const [wsId, teamId] = this.boundArgs;
      const key = `${wsId}:${teamId || 'leadership'}`;
      const item = this.db._tables.workspaceRocks.get(key);
      return { results: item ? [item as T] : [], success: true, meta: { changes: 0 } as any };
    }

    // 14. SELECT workspace_meetings
    if (sql.includes('from workspace_meetings')) {
      if (sql.includes('where id = ?')) {
        const id = this.boundArgs[0];
        const item = this.db._tables.workspaceMeetings.get(id);
        return { results: item ? [item as T] : [], success: true, meta: { changes: 0 } as any };
      }
      const [wsId, teamId] = this.boundArgs;
      const allMeetings = Array.from(this.db._tables.workspaceMeetings.values())
        .filter((m: any) => (!wsId || m.workspace_id === wsId) && (!teamId || m.team_id === teamId));
      return { results: allMeetings as T[], success: true, meta: { changes: 0 } as any };
    }

    return { results: [], success: true, meta: { changes: 0 } as any };

  }

  async raw(options?: any): Promise<any> {
    const res = await this.all();
    return res.results;
  }

  async run<T = unknown>(): Promise<D1Result<T>> {
    const sql = this.sql.trim().toLowerCase();

    // INSERT INTO users
    if (sql.includes('insert into users')) {
      const id = this.boundArgs[0];
      if (sql.includes('do nothing') && this.db._tables.users.has(id)) {
        return { results: [], success: true, meta: { changes: 0 } as any };
      }
      let name, email, avatar_url, password_hash, role, job_title, department, status, created_at;
      if (this.boundArgs.length >= 10) {
        [, name, email, avatar_url, password_hash, role, job_title, department, status, created_at] = this.boundArgs;
      } else if (this.boundArgs.length === 7) {
        [, name, email, avatar_url, role, job_title, department] = this.boundArgs;
      } else if (this.boundArgs.length === 6) {
        [, name, email, role, job_title, department] = this.boundArgs;
      } else {
        [, name, email, avatar_url] = this.boundArgs;
      }
      const existing = this.db._tables.users.get(id);
      this.db._tables.users.set(id, {
        id,
        name: name !== undefined ? name : (existing?.name || 'User'),
        email: email !== undefined ? email : (existing?.email || ''),
        avatar_url: avatar_url !== undefined ? avatar_url : (existing?.avatar_url || null),
        password_hash: password_hash !== undefined ? password_hash : (existing?.password_hash || null),
        role: role !== undefined ? role : (existing?.role || 'member'),
        job_title: job_title !== undefined ? job_title : (existing?.job_title || null),
        department: department !== undefined ? department : (existing?.department || null),
        status: status !== undefined ? status : (existing?.status || 'active'),
        created_at: created_at || existing?.created_at || new Date().toISOString(),
      });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    // UPDATE users
    if (sql.includes('update users set')) {
      const id = this.boundArgs[this.boundArgs.length - 1];
      const existing = this.db._tables.users.get(id);
      if (existing) {
        if (this.boundArgs.length >= 9) {
          const [name, email, avatar_url, password_hash, role, job_title, department, status, last_seen_at] = this.boundArgs;
          this.db._tables.users.set(id, {
            ...existing,
            name: name !== null && name !== undefined ? name : existing.name,
            email: email !== null && email !== undefined ? email : existing.email,
            avatar_url: avatar_url !== null && avatar_url !== undefined ? avatar_url : existing.avatar_url,
            password_hash: password_hash !== null && password_hash !== undefined ? password_hash : existing.password_hash,
            role: role !== null && role !== undefined ? role : existing.role,
            job_title: job_title !== null && job_title !== undefined ? job_title : existing.job_title,
            department: department !== null && department !== undefined ? department : existing.department,
            status: status !== null && status !== undefined ? status : existing.status,
            last_seen_at: last_seen_at !== null && last_seen_at !== undefined ? last_seen_at : existing.last_seen_at,
          });
        }
        return { results: [], success: true, meta: { changes: 1 } as any };
      }
      return { results: [], success: true, meta: { changes: 0 } as any };
    }

    // DELETE FROM users
    if (sql.includes('delete from users')) {
      if (sql.includes('not in') && sql.includes('email')) {
        const allowedEmails = new Set([
          'founder@example.com', 'cofounder@example.com', 'founder@vollko.example', 'cofounder@vollko.example',
          'antigravity@agent.vollko.example', 'hermes@agent.vollko.example'
        ]);
        let count = 0;
        for (const [id, u] of Array.from(this.db._tables.users.entries())) {
          if (!allowedEmails.has(String(u.email || '').toLowerCase())) {
            this.db._tables.users.delete(id);
            count++;
          }
        }
        return { results: [], success: true, meta: { changes: count } as any };
      }
      if (sql.includes('like') || sql.includes('where id in')) {
        const obsoleteIds = new Set(['elena', 'radu', 'andreea', 'usr_personal_vlad', 'usr_transformation_vlad', 'usr_anonymous', 'usr_elena', 'usr_andrei', 'usr_alex']);
        let count = 0;
        for (const [id, u] of Array.from(this.db._tables.users.entries())) {
          const em = String(u.email || '').toLowerCase();
          if (em.includes('@enterprise.com') || em.includes('@personal.pmtool') || em.includes('@guest.pmtool') || em.includes('@pmtool.internal') || obsoleteIds.has(id)) {
            this.db._tables.users.delete(id);
            count++;
          }
        }
        return { results: [], success: true, meta: { changes: count } as any };
      }
      const [id] = this.boundArgs;
      const count = this.db._tables.users.delete(id) ? 1 : 0;
      return { results: [], success: true, meta: { changes: count } as any };
    }

    // INSERT INTO user_sessions
    if (sql.includes('insert into user_sessions')) {
      const [token, user_id, expires_at, created_at] = this.boundArgs;
      this.db._tables.userSessions.set(token, { token, user_id, expires_at, created_at });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    // DELETE FROM user_sessions
    if (sql.includes('delete from user_sessions')) {
      if (sql.includes('where token = ?')) {
        const [token] = this.boundArgs;
        const count = this.db._tables.userSessions.delete(token) ? 1 : 0;
        return { results: [], success: true, meta: { changes: count } as any };
      }
      if (sql.includes('where user_id = ?')) {
        const [user_id, exceptToken] = this.boundArgs;
        let count = 0;
        for (const [k, v] of this.db._tables.userSessions.entries()) {
          if (v.user_id === user_id && (!sql.includes('token != ?') || v.token !== exceptToken)) {
            this.db._tables.userSessions.delete(k);
            count++;
          }
        }
        return { results: [], success: true, meta: { changes: count } as any };
      }
    }

    // INSERT INTO user_invites
    if (sql.includes('insert into user_invites')) {
      const [token, email, workspace_id, role, expires_at, created_at] = this.boundArgs;
      this.db._tables.userInvites.set(token, { token, email, workspace_id, role, expires_at, created_at, used_at: null });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    // UPDATE user_invites
    if (sql.includes('update user_invites set used_at')) {
      const [used_at, token] = this.boundArgs;
      const invite = this.db._tables.userInvites.get(token);
      if (invite) {
        invite.used_at = used_at;
        return { results: [], success: true, meta: { changes: 1 } as any };
      }
      return { results: [], success: true, meta: { changes: 0 } as any };
    }

    // INSERT INTO password_resets
    if (sql.includes('insert into password_resets')) {
      const [token, user_id, email, expires_at, created_at] = this.boundArgs;
      this.db._tables.passwordResets.set(token, { token, user_id, email, expires_at, created_at, used_at: null });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    // UPDATE password_resets
    if (sql.includes('update password_resets')) {
      const [used_at, token] = this.boundArgs;
      const record = this.db._tables.passwordResets.get(token);
      if (record) {
        record.used_at = used_at;
        return { results: [], success: true, meta: { changes: 1 } as any };
      }
      return { results: [], success: true, meta: { changes: 0 } as any };
    }

    // DELETE FROM user_invites
    if (sql.includes('delete from user_invites')) {
      const [token] = this.boundArgs;
      const count = this.db._tables.userInvites.delete(token) ? 1 : 0;
      return { results: [], success: true, meta: { changes: count } as any };
    }

    // INSERT workspaces
    if (sql.includes('insert into workspaces')) {
      const id = this.boundArgs[0];
      if (sql.includes('do nothing') && this.db._tables.workspaces.has(id)) {
        return { results: [], success: true, meta: { changes: 0 } as any };
      }
      const name = this.boundArgs[1] || 'Workspace';
      const owner_id = this.boundArgs[2] || 'usr_founder_vollko';
      const is_team = this.boundArgs[3] !== undefined ? this.boundArgs[3] : 1;
      const is_public = this.boundArgs[4] !== undefined ? this.boundArgs[4] : 0;
      const created_at = this.boundArgs[5] || new Date().toISOString();
      this.db._tables.workspaces.set(id, { id, name, owner_id, is_team, is_public, created_at });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    // INSERT workspace_members
    if (sql.includes('insert into workspace_members')) {
      const [workspace_id, user_id, role, created_at] = this.boundArgs;
      const key = `${workspace_id}:${user_id}`;
      if (sql.includes('do nothing') && this.db._tables.workspaceMembers.has(key)) {
        return { results: [], success: true, meta: { changes: 0 } as any };
      }
      this.db._tables.workspaceMembers.set(key, { workspace_id, user_id, role, created_at });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    // DELETE workspace_members
    if (sql.includes('delete from workspace_members')) {
      const [workspace_id, user_id] = this.boundArgs;
      let count = 0;
      if (user_id) {
        const key = `${workspace_id}:${user_id}`;
        if (this.db._tables.workspaceMembers.delete(key)) count++;
      } else {
        for (const [k, v] of this.db._tables.workspaceMembers.entries()) {
          if (v.workspace_id === workspace_id || k.startsWith(`${workspace_id}:`)) {
            this.db._tables.workspaceMembers.delete(k);
            count++;
          }
        }
      }
      return { results: [], success: true, meta: { changes: count } as any };
    }

    // DELETE workspaces
    if (sql.includes('delete from workspaces')) {
      const [id] = this.boundArgs;
      const existed = this.db._tables.workspaces.has(id);
      this.db._tables.workspaces.delete(id);
      return { results: [], success: true, meta: { changes: existed ? 1 : 0 } as any };
    }

    // INSERT / UPDATE docs_meta
    if (sql.includes('insert into docs_meta')) {
      const [id, workspace_id, title, mode, summary, is_public, created_by, updated_by, created_at, updated_at] = this.boundArgs;
      this.db._tables.docsMeta.set(`${workspace_id}:${id}`, {
        id, workspace_id, title, mode, summary, is_public, created_by, updated_by, created_at, updated_at
      });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    if (sql.includes('delete from docs_meta')) {
      if (this.boundArgs.length >= 2) {
        const [workspace_id, id] = this.boundArgs;
        const key = `${workspace_id}:${id}`;
        const existed = this.db._tables.docsMeta.has(key);
        this.db._tables.docsMeta.delete(key);
        return { results: [], success: true, meta: { changes: existed ? 1 : 0 } as any };
      } else {
        const [workspace_id] = this.boundArgs;
        let count = 0;
        for (const [k, v] of this.db._tables.docsMeta.entries()) {
          if (v.workspace_id === workspace_id) {
            this.db._tables.docsMeta.delete(k);
            count++;
          }
        }
        return { results: [], success: true, meta: { changes: count } as any };
      }
    }

    if (sql.includes('update docs_meta')) {
      const [title, mode, summary, is_public, updated_by, updated_at, workspace_id, id] = this.boundArgs;
      const key = `${workspace_id}:${id}`;
      const existing = this.db._tables.docsMeta.get(key) || { id, workspace_id };
      this.db._tables.docsMeta.set(key, {
        ...existing,
        title: title !== undefined ? title : existing.title,
        mode: mode !== undefined ? mode : existing.mode,
        summary: summary !== undefined ? summary : existing.summary,
        is_public: is_public !== undefined ? is_public : existing.is_public,
        updated_by,
        updated_at
      });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    // INSERT / UPDATE blobs_meta
    if (sql.includes('insert into blobs_meta')) {
      const [workspace_id, key, mime_type, size_bytes, created_at] = this.boundArgs;
      this.db._tables.blobsMeta.set(`${workspace_id}:${key}`, {
        workspace_id, key, mime_type, size_bytes, created_at
      });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    if (sql.includes('delete from blobs_meta')) {
      if (this.boundArgs.length >= 2) {
        const [workspace_id, key] = this.boundArgs;
        const mapKey = `${workspace_id}:${key}`;
        const existed = this.db._tables.blobsMeta.has(mapKey);
        this.db._tables.blobsMeta.delete(mapKey);
        return { results: [], success: true, meta: { changes: existed ? 1 : 0 } as any };
      } else {
        const [workspace_id] = this.boundArgs;
        let count = 0;
        for (const [k, v] of this.db._tables.blobsMeta.entries()) {
          if (v.workspace_id === workspace_id) {
            this.db._tables.blobsMeta.delete(k);
            count++;
          }
        }
        return { results: [], success: true, meta: { changes: count } as any };
      }
    }

    // INSERT / UPDATE tasks
    if (sql.includes('insert into tasks')) {
      const [
        id, workspace_id, doc_id, title, description, status, priority, assignee_id,
        start_date, due_date, swimlane, color, color_mode, depends_on, tags,
        estimate_hours, subtasks, attachments, show_on_gantt, position, created_at
      ] = this.boundArgs;
      const existing = this.db._tables.tasks.get(id);
      if (existing && sql.includes('on conflict (id) do update set')) {
        const setClause = sql.split('on conflict (id) do update set')[1];
        const next = { ...existing };
        if (setClause.includes('workspace_id = excluded.workspace_id')) next.workspace_id = workspace_id;
        if (setClause.includes('doc_id = excluded.doc_id')) next.doc_id = doc_id;
        if (setClause.includes('title = excluded.title')) next.title = title;
        if (setClause.includes('description = excluded.description')) next.description = description;
        if (setClause.includes('status = excluded.status')) next.status = status;
        if (setClause.includes('priority = excluded.priority')) next.priority = priority;
        if (setClause.includes('assignee_id = excluded.assignee_id')) next.assignee_id = assignee_id;
        if (setClause.includes('start_date = excluded.start_date')) next.start_date = start_date;
        if (setClause.includes('due_date = excluded.due_date')) next.due_date = due_date;
        if (setClause.includes('swimlane = excluded.swimlane')) next.swimlane = swimlane;
        if (setClause.includes('color = excluded.color')) next.color = color;
        if (setClause.includes('color_mode = excluded.color_mode')) next.color_mode = color_mode;
        if (setClause.includes('depends_on = excluded.depends_on')) next.depends_on = depends_on;
        if (setClause.includes('tags = excluded.tags')) next.tags = tags;
        if (setClause.includes('estimate_hours = excluded.estimate_hours')) next.estimate_hours = estimate_hours;
        if (setClause.includes('subtasks = excluded.subtasks')) next.subtasks = subtasks;
        if (setClause.includes('attachments = excluded.attachments')) next.attachments = attachments;
        if (setClause.includes('show_on_gantt = excluded.show_on_gantt')) next.show_on_gantt = show_on_gantt;
        if (setClause.includes('position = excluded.position')) next.position = position;
        this.db._tables.tasks.set(id, next);
      } else {
        this.db._tables.tasks.set(id, {
          id, workspace_id, doc_id, title, description, status, priority, assignee_id,
          start_date, due_date, swimlane, color, color_mode, depends_on, tags,
          estimate_hours, subtasks, attachments, show_on_gantt, position, created_at
        });
      }
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    if (sql.includes('update tasks set')) {
      // Generic column-order aware UPDATE: maps binds onto the SET columns in order,
      // scoping the write to the matching workspace + id like real SQLite.
      const setClause = sql.split('update tasks set')[1].split('where')[0];
      const cols = setClause.split(',').map(s => s.split('=')[0].trim()).filter(Boolean);
      const setValues = this.boundArgs.slice(0, cols.length);
      const [workspace_id, id] = this.boundArgs.slice(cols.length);
      const existing = this.db._tables.tasks.get(id);
      if (existing && (!workspace_id || existing.workspace_id === workspace_id)) {
        const next = { ...existing };
        cols.forEach((col, i) => {
          const v = setValues[i];
          if (v !== null && v !== undefined) (next as any)[col] = v;
        });
        this.db._tables.tasks.set(id, next);
        return { results: [], success: true, meta: { changes: 1 } as any };
      }
      return { results: [], success: true, meta: { changes: 0 } as any };
    }

    if (sql.includes('delete from tasks')) {
      if (this.boundArgs.length >= 2) {
        const [workspace_id, id] = this.boundArgs;
        const existed = this.db._tables.tasks.has(id);
        this.db._tables.tasks.delete(id);
        return { results: [], success: true, meta: { changes: existed ? 1 : 0 } as any };
      } else {
        const [workspace_id] = this.boundArgs;
        let count = 0;
        for (const [id, t] of this.db._tables.tasks.entries()) {
          if (t.workspace_id === workspace_id) {
            this.db._tables.tasks.delete(id);
            count++;
          }
        }
        return { results: [], success: true, meta: { changes: count } as any };
      }
    }

    // INSERT / DELETE task_comments
    if (sql.includes('insert into task_comments')) {
      const [
        id, workspace_id, task_id, user_id, user_name, user_role, user_avatar,
        is_ai, comment_type, stage, content, metadata, created_at
      ] = this.boundArgs;
      this.db._tables.taskComments.set(id, {
        id, workspace_id, task_id, user_id, user_name, user_role, user_avatar,
        is_ai, comment_type, stage, content, metadata, created_at
      });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    if (sql.includes('delete from task_comments')) {
      if (sql.includes('workspace_id = ? and id = ?')) {
        const [wsId, id] = this.boundArgs;
        const existed = this.db._tables.taskComments.has(id);
        this.db._tables.taskComments.delete(id);
        return { results: [], success: true, meta: { changes: existed ? 1 : 0 } as any };
      }
      if (sql.includes('workspace_id = ? and task_id = ?')) {
        const [wsId, taskId] = this.boundArgs;
        let count = 0;
        for (const [id, c] of this.db._tables.taskComments.entries()) {
          if (c.workspace_id === wsId && c.task_id === taskId) {
            this.db._tables.taskComments.delete(id);
            count++;
          }
        }
        return { results: [], success: true, meta: { changes: count } as any };
      }
      if (sql.includes('workspace_id = ?')) {
        const [wsId] = this.boundArgs;
        let count = 0;
        for (const [id, c] of this.db._tables.taskComments.entries()) {
          if (c.workspace_id === wsId) {
            this.db._tables.taskComments.delete(id);
            count++;
          }
        }
        return { results: [], success: true, meta: { changes: count } as any };
      }
    }

    if (sql.includes('into workspace_vision') && !sql.includes('workspace_vision_history')) {
      const [wsId, teamId, data, updatedBy, updatedAt] = this.boundArgs;
      const key = `${wsId}:${teamId}`;
      this.db._tables.workspaceVision.set(key, {
        workspace_id: wsId,
        team_id: teamId,
        data,
        updated_by: updatedBy,
        updated_at: updatedAt
      });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    if (sql.includes('into workspace_vision_history')) {
      const [id, wsId, teamId, versionName, data, userId, userName, userAvatar, createdAt] = this.boundArgs;
      this.db._tables.workspaceVisionHistory.set(id, {
        id,
        workspace_id: wsId,
        team_id: teamId,
        version_name: versionName,
        data,
        user_id: userId,
        user_name: userName,
        user_avatar: userAvatar,
        created_at: createdAt
      });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    if (sql.includes('update workspace_vision_history set version_name = ?')) {
      const [versionName, wsId, historyId] = this.boundArgs;
      const item = this.db._tables.workspaceVisionHistory.get(historyId);
      if (item) {
        item.version_name = versionName;
        return { results: [], success: true, meta: { changes: 1 } as any };
      }
      return { results: [], success: true, meta: { changes: 0 } as any };
    }

    if (sql.includes('delete from workspace_vision_history')) {
      const [wsId, historyId] = this.boundArgs;
      const had = this.db._tables.workspaceVisionHistory.delete(historyId);
      return { results: [], success: true, meta: { changes: had ? 1 : 0 } as any };
    }

    if (sql.includes('into workspace_scorecards')) {
      const [wsId, teamId, data, updatedBy, updatedAt] = this.boundArgs;
      const key = `${wsId}:${teamId}`;
      this.db._tables.workspaceScorecards.set(key, {
        workspace_id: wsId,
        team_id: teamId,
        data,
        updated_by: updatedBy,
        updated_at: updatedAt
      });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    if (sql.includes('into workspace_rocks')) {
      const [wsId, teamId, data, updatedBy, updatedAt] = this.boundArgs;
      const key = `${wsId}:${teamId}`;
      this.db._tables.workspaceRocks.set(key, {
        workspace_id: wsId,
        team_id: teamId,
        data,
        updated_by: updatedBy,
        updated_at: updatedAt
      });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    if (sql.includes('into workspace_meetings')) {
      let id: any, wsId: any, teamId: any, title: any, meetingType: any, status: any;
      let scheduledAt: any, startedAt: any, completedAt: any, currentSectionIndex: any, data: any, createdBy: any, createdAt: any, updatedAt: any;

      if (this.boundArgs.length >= 14) {
        [id, wsId, teamId, title, meetingType, status, scheduledAt, startedAt, completedAt, currentSectionIndex, data, createdBy, createdAt, updatedAt] = this.boundArgs;
      } else {
        [id, wsId, teamId, title, meetingType, status, scheduledAt, startedAt, completedAt, currentSectionIndex, data, createdBy, updatedAt] = this.boundArgs;
        createdAt = updatedAt;
      }

      this.db._tables.workspaceMeetings.set(id, {
        id,
        workspace_id: wsId,
        team_id: teamId,
        title,
        meeting_type: meetingType,
        status,
        scheduled_at: scheduledAt,
        started_at: startedAt,
        completed_at: completedAt,
        current_section_index: currentSectionIndex,
        data,
        created_by: createdBy,
        created_at: createdAt,
        updated_at: updatedAt
      });
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    if (sql.includes('delete from workspace_meetings')) {
      const id = this.boundArgs[0];
      this.db._tables.workspaceMeetings.delete(id);
      return { results: [], success: true, meta: { changes: 1 } as any };
    }

    return { results: [], success: true, meta: { changes: 0 } as any };

  }
}
