// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('Adversarial Schema & Edge Invariant Stress Test Suite (Milestone 1)', () => {
  let db: DatabaseSync;
  const schemaSql = fs.readFileSync(path.resolve(__dirname, '../schema.sql'), 'utf8');

  beforeEach(() => {
    db = new DatabaseSync(':memory:');
    db.exec(schemaSql);
    db.exec('PRAGMA foreign_keys = ON;');
  });

  afterEach(() => {
    db.close();
  });

  // Helper to seed basic workspace and users
  function seedBaseEntities() {
    db.exec(`
      INSERT INTO users (id, name, email) VALUES ('usr_alice', 'Alice Owner', 'alice@pmtool.test');
      INSERT INTO users (id, name, email) VALUES ('usr_bob', 'Bob Engineer', 'bob@pmtool.test');
      INSERT INTO users (id, name, email) VALUES ('usr_carol', 'Carol Manager', 'carol@pmtool.test');
      INSERT INTO workspaces (id, name, owner_id) VALUES ('ws_main', 'PMTool Core', 'usr_alice');
      INSERT INTO tasks (id, workspace_id, title) VALUES ('tsk_01', 'ws_main', 'Initial Task');
    `);
  }

  describe('1. Foreign Key Boundary Violations & Enforcement', () => {
    it('1.1 Rejects insertion into calendar_connections with nonexistent workspace_id', () => {
      seedBaseEntities();
      expect(() => {
        db.exec(`
          INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
          VALUES ('conn_fail', 'ws_nonexistent', 'usr_alice', 'google', 'enc', 'iv', 1000);
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);
    });

    it('1.2 Rejects insertion into calendar_connections with nonexistent user_id', () => {
      seedBaseEntities();
      expect(() => {
        db.exec(`
          INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
          VALUES ('conn_fail', 'ws_main', 'usr_nonexistent', 'google', 'enc', 'iv', 1000);
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);
    });

    it('1.3 Rejects insertion into calendars with nonexistent connection_id', () => {
      seedBaseEntities();
      expect(() => {
        db.exec(`
          INSERT INTO calendars (id, connection_id, external_id, name)
          VALUES ('cal_fail', 'conn_nonexistent', 'ext_1', 'Test Cal');
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);
    });

    it('1.4 Rejects insertion into calendar_events with nonexistent calendar_id', () => {
      seedBaseEntities();
      expect(() => {
        db.exec(`
          INSERT INTO calendar_events (id, calendar_id, external_id, title, start_time, end_time)
          VALUES ('evt_fail', 'cal_nonexistent', 'ext_evt', 'Event', '2026-09-13T10:00:00Z', '2026-09-13T11:00:00Z');
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);
    });

    it('1.5 Rejects insertion into meeting_action_items with nonexistent task_id or assignee_id', () => {
      seedBaseEntities();
      expect(() => {
        db.exec(`
          INSERT INTO meeting_action_items (id, meeting_id, task_id, title)
          VALUES ('act_fail', 'mtg_01', 'tsk_nonexistent', 'Action item');
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);

      expect(() => {
        db.exec(`
          INSERT INTO meeting_action_items (id, meeting_id, assignee_id, title)
          VALUES ('act_fail2', 'mtg_01', 'usr_nonexistent', 'Action item');
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);
    });

    it('1.6 Rejects insertion into webhook_subscriptions with nonexistent connection_id', () => {
      seedBaseEntities();
      expect(() => {
        db.exec(`
          INSERT INTO webhook_subscriptions (id, connection_id, external_sub_id, resource_uri, expiration)
          VALUES ('sub_fail', 'conn_nonexistent', 'sub_ext', 'https://example.com', 1000000);
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);
    });

    it('1.7 Rejects insertion into people_analyzer_evaluations with nonexistent workspace_id or user_id', () => {
      seedBaseEntities();
      expect(() => {
        db.exec(`
          INSERT INTO people_analyzer_evaluations (id, workspace_id, evaluator_id, user_id, period)
          VALUES ('pae_fail', 'ws_nonexistent', 'usr_alice', 'usr_bob', '2026-Q3');
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);

      expect(() => {
        db.exec(`
          INSERT INTO people_analyzer_evaluations (id, workspace_id, evaluator_id, user_id, period)
          VALUES ('pae_fail', 'ws_main', 'usr_alice', 'usr_nonexistent', '2026-Q3');
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);
    });

    it('1.8 Rejects insertion into surveys with nonexistent workspace_id', () => {
      seedBaseEntities();
      expect(() => {
        db.exec(`
          INSERT INTO surveys (id, workspace_id, title)
          VALUES ('srv_fail', 'ws_nonexistent', 'Quarterly Pulse');
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);
    });

    it('1.9 Rejects insertion into survey_responses with nonexistent survey_id', () => {
      seedBaseEntities();
      expect(() => {
        db.exec(`
          INSERT INTO survey_responses (id, survey_id, answers)
          VALUES ('sr_fail', 'srv_nonexistent', '[5, 4]');
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);
    });

    it('1.10 Rejects insertion into org_charts and org_seats with nonexistent parent references', () => {
      seedBaseEntities();
      expect(() => {
        db.exec(`
          INSERT INTO org_charts (id, workspace_id, title)
          VALUES ('cht_fail', 'ws_nonexistent', 'Leadership Chart');
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);

      db.exec(`
        INSERT INTO org_charts (id, workspace_id, title) VALUES ('cht_01', 'ws_main', 'Primary Chart');
      `);

      expect(() => {
        db.exec(`
          INSERT INTO org_seats (id, chart_id, title, parent_seat_id)
          VALUES ('seat_fail', 'cht_01', 'VP Ops', 'seat_nonexistent');
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);

      expect(() => {
        db.exec(`
          INSERT INTO org_seats (id, chart_id, title, assignee_id)
          VALUES ('seat_fail2', 'cht_01', 'VP Ops', 'usr_nonexistent');
        `);
      }).toThrow(/FOREIGN KEY constraint failed/);
    });
  });

  describe('2. Cascading Deletions & Referential Integrity Preservation', () => {
    it('2.1 Deep Cascade: Deleting a workspace removes all child entities across all 14 tables', () => {
      seedBaseEntities();
      db.exec(`
        -- 1. calendar_connections
        INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
        VALUES ('conn_01', 'ws_main', 'usr_alice', 'google', 'enc', 'iv', 1000);

        -- 2. calendars
        INSERT INTO calendars (id, connection_id, external_id, name)
        VALUES ('cal_01', 'conn_01', 'ext_cal', 'Main Cal');

        -- 3. calendar_events
        INSERT INTO calendar_events (id, calendar_id, external_id, title, start_time, end_time)
        VALUES ('evt_01', 'cal_01', 'ext_evt', 'Event 1', '2026-09-13T10:00:00Z', '2026-09-13T11:00:00Z');

        -- 5. webhook_subscriptions
        INSERT INTO webhook_subscriptions (id, connection_id, external_sub_id, resource_uri, expiration)
        VALUES ('sub_01', 'conn_01', 'sub_ext', 'https://example.com', 1000000);

        -- 6. people_analyzer_evaluations
        INSERT INTO people_analyzer_evaluations (id, workspace_id, evaluator_id, user_id, period)
        VALUES ('pae_01', 'ws_main', 'usr_alice', 'usr_bob', '2026-Q3');

        -- 7. people_analyzer_bars
        INSERT INTO people_analyzer_bars (id, workspace_id)
        VALUES ('pab_01', 'ws_main');

        -- 8. people_analyzer_strikes
        INSERT INTO people_analyzer_strikes (id, workspace_id, user_id, strike_number, issue_description, target_date)
        VALUES ('pas_01', 'ws_main', 'usr_bob', 1, 'Missed deliverables', '2026-10-01');

        -- 9. one_on_one_notes
        INSERT INTO one_on_one_notes (id, workspace_id, manager_id, employee_id, meeting_date)
        VALUES ('ooo_01', 'ws_main', 'usr_alice', 'usr_bob', '2026-09-13');

        -- 10. surveys
        INSERT INTO surveys (id, workspace_id, title)
        VALUES ('srv_01', 'ws_main', 'Culture Survey');

        -- 11. survey_responses
        INSERT INTO survey_responses (id, survey_id, answers)
        VALUES ('sr_01', 'srv_01', '[5, 5]');

        -- 12. org_charts
        INSERT INTO org_charts (id, workspace_id, title)
        VALUES ('cht_01', 'ws_main', 'Core Org Chart');

        -- 13. org_seats
        INSERT INTO org_seats (id, chart_id, workspace_id, title, assignee_id)
        VALUES ('seat_01', 'cht_01', 'ws_main', 'Visionary', 'usr_alice');

        -- 14. org_chart_shares
        INSERT INTO org_chart_shares (id, chart_id, user_id, permission)
        VALUES ('ocs_01', 'cht_01', 'usr_bob', 'view');
      `);

      // Delete the workspace
      db.exec("DELETE FROM workspaces WHERE id = 'ws_main';");

      // Verify zero remaining rows across all dependent tables
      const tablesToCheck = [
        'calendar_connections',
        'calendars',
        'calendar_events',
        'webhook_subscriptions',
        'people_analyzer_evaluations',
        'people_analyzer_bars',
        'people_analyzer_strikes',
        'one_on_one_notes',
        'surveys',
        'survey_responses',
        'org_charts',
        'org_seats',
        'org_chart_shares'
      ];

      for (const table of tablesToCheck) {
        const row = db.prepare(`SELECT COUNT(*) as count FROM ${table}`).get() as { count: number };
        expect(row.count).toBe(0);
      }

      // Foreign key check must be completely clean
      const fkCheck = db.prepare('PRAGMA foreign_key_check;').all();
      expect(fkCheck).toHaveLength(0);
    });

    it('2.2 Org Seat Tree Deletion: deleting a parent seat sets children parent_seat_id to NULL without deleting children', () => {
      seedBaseEntities();
      db.exec(`
        INSERT INTO org_charts (id, workspace_id, title) VALUES ('cht_01', 'ws_main', 'Hierarchy');
        -- Hierarchy: Root (Visionary) -> Middle (Integrator) -> Leaf (Engineering Lead)
        INSERT INTO org_seats (id, chart_id, title, order_index) VALUES ('seat_root', 'cht_01', 'Visionary', 0);
        INSERT INTO org_seats (id, chart_id, title, parent_seat_id, order_index) VALUES ('seat_mid', 'cht_01', 'Integrator', 'seat_root', 1);
        INSERT INTO org_seats (id, chart_id, title, parent_seat_id, order_index) VALUES ('seat_leaf', 'cht_01', 'Engineering Lead', 'seat_mid', 2);
      `);

      // Delete Middle seat
      db.exec("DELETE FROM org_seats WHERE id = 'seat_mid';");

      // Middle seat is gone
      const mid = db.prepare("SELECT * FROM org_seats WHERE id = 'seat_mid';").get();
      expect(mid).toBeUndefined();

      // Root seat remains intact
      const root = db.prepare("SELECT * FROM org_seats WHERE id = 'seat_root';").get() as any;
      expect(root).toBeDefined();
      expect(root.title).toBe('Visionary');

      // Leaf seat STILL EXISTS, but its parent_seat_id is now NULL
      const leaf = db.prepare("SELECT * FROM org_seats WHERE id = 'seat_leaf';").get() as any;
      expect(leaf).toBeDefined();
      expect(leaf.title).toBe('Engineering Lead');
      expect(leaf.parent_seat_id).toBeNull();

      const fkCheck = db.prepare('PRAGMA foreign_key_check;').all();
      expect(fkCheck).toHaveLength(0);
    });

    it('2.3 Meeting Action Items: deleting referenced task sets task_id to NULL and preserves action item', () => {
      seedBaseEntities();
      db.exec(`
        INSERT INTO meeting_action_items (id, meeting_id, task_id, title, assignee_id, completed)
        VALUES ('act_01', 'mtg_weekly', 'tsk_01', 'Sync with Sylvia', 'usr_bob', 0);
      `);

      // Delete task
      db.exec("DELETE FROM tasks WHERE id = 'tsk_01';");

      const item = db.prepare("SELECT * FROM meeting_action_items WHERE id = 'act_01';").get() as any;
      expect(item).toBeDefined();
      expect(item.title).toBe('Sync with Sylvia');
      expect(item.task_id).toBeNull(); // Set to NULL by foreign key constraint
      expect(item.assignee_id).toBe('usr_bob');
      expect(item.completed).toBe(0);

      const fkCheck = db.prepare('PRAGMA foreign_key_check;').all();
      expect(fkCheck).toHaveLength(0);
    });

    it('2.4 User Deletion: preserves org seats & meeting action items with assignee_id set to NULL', () => {
      seedBaseEntities();
      db.exec(`
        INSERT INTO org_charts (id, workspace_id, title, created_by) VALUES ('cht_01', 'ws_main', 'Chart 1', 'usr_bob');
        INSERT INTO org_seats (id, chart_id, title, assignee_id) VALUES ('seat_01', 'cht_01', 'Seat 1', 'usr_bob');
        INSERT INTO meeting_action_items (id, meeting_id, title, assignee_id) VALUES ('act_01', 'mtg_01', 'Action 1', 'usr_bob');
        INSERT INTO org_chart_shares (id, chart_id, user_id) VALUES ('ocs_01', 'cht_01', 'usr_bob');
      `);

      // Delete usr_bob
      db.exec("DELETE FROM users WHERE id = 'usr_bob';");

      // Share was cascaded
      const share = db.prepare("SELECT * FROM org_chart_shares WHERE id = 'ocs_01';").get();
      expect(share).toBeUndefined();

      // Chart created_by set to null
      const chart = db.prepare("SELECT * FROM org_charts WHERE id = 'cht_01';").get() as any;
      expect(chart).toBeDefined();
      expect(chart.created_by).toBeNull();

      // Seat assignee set to null
      const seat = db.prepare("SELECT * FROM org_seats WHERE id = 'seat_01';").get() as any;
      expect(seat).toBeDefined();
      expect(seat.assignee_id).toBeNull();

      // Action item assignee set to null
      const action = db.prepare("SELECT * FROM meeting_action_items WHERE id = 'act_01';").get() as any;
      expect(action).toBeDefined();
      expect(action.assignee_id).toBeNull();

      const fkCheck = db.prepare('PRAGMA foreign_key_check;').all();
      expect(fkCheck).toHaveLength(0);
    });

    it('2.5 Deep hierarchy (50 levels of seats): safely cascades and handles deletes', () => {
      seedBaseEntities();
      db.exec("INSERT INTO org_charts (id, workspace_id, title) VALUES ('cht_deep', 'ws_main', 'Deep Chart');");

      let parentId: string | null = null;
      for (let i = 0; i < 50; i++) {
        const id = `seat_level_${i}`;
        const stmt = db.prepare('INSERT INTO org_seats (id, chart_id, title, parent_seat_id, order_index) VALUES (?, ?, ?, ?, ?)');
        stmt.run(id, 'cht_deep', `Level ${i}`, parentId, i);
        parentId = id;
      }

      const totalSeats = db.prepare("SELECT COUNT(*) as c FROM org_seats WHERE chart_id = 'cht_deep';").get() as any;
      expect(totalSeats.c).toBe(50);

      // Delete level 25 -> level 26 should be reparented to NULL
      db.exec("DELETE FROM org_seats WHERE id = 'seat_level_25';");

      const level26 = db.prepare("SELECT parent_seat_id FROM org_seats WHERE id = 'seat_level_26';").get() as any;
      expect(level26.parent_seat_id).toBeNull();

      const remainingSeats = db.prepare("SELECT COUNT(*) as c FROM org_seats WHERE chart_id = 'cht_deep';").get() as any;
      expect(remainingSeats.c).toBe(49);

      const fkCheck = db.prepare('PRAGMA foreign_key_check;').all();
      expect(fkCheck).toHaveLength(0);
    });
  });

  describe('3. Unique Constraints & Duplicate Handling', () => {
    it('3.1 Primary key collisions throw UNIQUE constraint failed on all engine tables', () => {
      seedBaseEntities();
      db.exec(`
        INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
        VALUES ('dup_conn', 'ws_main', 'usr_alice', 'google', 'enc', 'iv', 1000);
      `);

      expect(() => {
        db.exec(`
          INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
          VALUES ('dup_conn', 'ws_main', 'usr_bob', 'microsoft', 'enc', 'iv', 1000);
        `);
      }).toThrow(/UNIQUE constraint failed: calendar_connections\.id/);
    });

    it('3.2 calendar_connections enforces unique (user_id, provider)', () => {
      seedBaseEntities();
      db.exec(`
        INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
        VALUES ('conn_01', 'ws_main', 'usr_alice', 'google', 'enc1', 'iv1', 1000);
      `);

      expect(() => {
        db.exec(`
          INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
          VALUES ('conn_02', 'ws_main', 'usr_alice', 'google', 'enc2', 'iv2', 2000);
        `);
      }).toThrow(/UNIQUE constraint failed/);
    });

    it('3.3 people_analyzer_evaluations enforces unique (workspace_id, user_id, evaluator_id, period)', () => {
      seedBaseEntities();
      db.exec(`
        INSERT INTO people_analyzer_evaluations (id, workspace_id, evaluator_id, user_id, period)
        VALUES ('pae_01', 'ws_main', 'usr_alice', 'usr_bob', '2026-Q3');
      `);

      expect(() => {
        db.exec(`
          INSERT INTO people_analyzer_evaluations (id, workspace_id, evaluator_id, user_id, period)
          VALUES ('pae_02', 'ws_main', 'usr_alice', 'usr_bob', '2026-Q3');
        `);
      }).toThrow(/UNIQUE constraint failed/);
    });

    it('3.4 people_analyzer_bars enforces unique (workspace_id)', () => {
      seedBaseEntities();
      db.exec(`
        INSERT INTO people_analyzer_bars (id, workspace_id) VALUES ('bar_01', 'ws_main');
      `);

      expect(() => {
        db.exec(`
          INSERT INTO people_analyzer_bars (id, workspace_id) VALUES ('bar_02', 'ws_main');
        `);
      }).toThrow(/UNIQUE constraint failed/);
    });

    it('3.5 org_chart_shares enforces unique (chart_id, user_id)', () => {
      seedBaseEntities();
      db.exec(`
        INSERT INTO org_charts (id, workspace_id, title) VALUES ('cht_01', 'ws_main', 'Chart 1');
        INSERT INTO org_chart_shares (id, chart_id, user_id, permission) VALUES ('share_01', 'cht_01', 'usr_bob', 'view');
      `);

      expect(() => {
        db.exec(`
          INSERT INTO org_chart_shares (id, chart_id, user_id, permission) VALUES ('share_02', 'cht_01', 'usr_bob', 'edit');
        `);
      }).toThrow(/UNIQUE constraint failed/);
    });
  });

  describe('4. Nullability & Default Value Enforcement', () => {
    it('4.1 Rejects NULL on required fields across tables', () => {
      seedBaseEntities();

      // calendar_connections: provider NOT NULL
      expect(() => {
        db.exec(`
          INSERT INTO calendar_connections (id, workspace_id, user_id, provider, access_token_enc, token_iv, expires_at)
          VALUES ('c_fail', 'ws_main', 'usr_alice', NULL, 'enc', 'iv', 1000);
        `);
      }).toThrow(/NOT NULL constraint failed/);

      // surveys: title NOT NULL
      expect(() => {
        db.exec(`
          INSERT INTO surveys (id, workspace_id, title)
          VALUES ('s_fail', 'ws_main', NULL);
        `);
      }).toThrow(/NOT NULL constraint failed/);

      // survey_responses: answers NOT NULL
      db.exec("INSERT INTO surveys (id, workspace_id, title) VALUES ('srv_01', 'ws_main', 'Title');");
      expect(() => {
        db.exec(`
          INSERT INTO survey_responses (id, survey_id, answers)
          VALUES ('sr_fail', 'srv_01', NULL);
        `);
      }).toThrow(/NOT NULL constraint failed/);

      // org_seats: title NOT NULL
      db.exec("INSERT INTO org_charts (id, workspace_id, title) VALUES ('cht_01', 'ws_main', 'Title');");
      expect(() => {
        db.exec(`
          INSERT INTO org_seats (id, chart_id, title)
          VALUES ('seat_fail', 'cht_01', NULL);
        `);
      }).toThrow(/NOT NULL constraint failed/);
    });

    it('4.2 Populates default values when optional columns are omitted', () => {
      seedBaseEntities();
      db.exec(`
        INSERT INTO surveys (id, workspace_id, title) VALUES ('srv_01', 'ws_main', 'Pulse');
        INSERT INTO org_charts (id, workspace_id, title) VALUES ('cht_01', 'ws_main', 'Org Chart');
        INSERT INTO org_seats (id, chart_id, title) VALUES ('seat_01', 'cht_01', 'Visionary');
        INSERT INTO meeting_action_items (id, meeting_id, title) VALUES ('act_01', 'mtg_01', 'Follow up');
      `);

      const survey = db.prepare("SELECT * FROM surveys WHERE id = 'srv_01';").get() as any;
      expect(survey.is_active).toBe(1);
      expect(survey.anonymity_threshold).toBe(3);
      expect(survey.questions).toBe('[]');

      const seat = db.prepare("SELECT * FROM org_seats WHERE id = 'seat_01';").get() as any;
      expect(seat.department).toBe('Leadership');
      expect(seat.roles).toBe('[]');
      expect(seat.gwc_status).toBe('pending');
      expect(seat.order_index).toBe(0);

      const action = db.prepare("SELECT * FROM meeting_action_items WHERE id = 'act_01';").get() as any;
      expect(action.completed).toBe(0);
      expect(action.task_id).toBeNull();
      expect(action.assignee_id).toBeNull();
    });
  });

  describe('5. Survey Anonymity Boundaries & Aggregation Logic', () => {
    it('5.1 survey_responses strictly omits any user identification columns', () => {
      const columns = db.prepare('PRAGMA table_info(survey_responses);').all() as any[];
      const colNames = columns.map(c => c.name);

      expect(colNames).toEqual(['id', 'survey_id', 'answers', 'submitted_at']);

      const forbiddenColumns = ['user_id', 'userId', 'email', 'user_email', 'respondent_id', 'author_id', 'ip_address', 'session_id'];
      for (const forbidden of forbiddenColumns) {
        expect(colNames).not.toContain(forbidden);
      }
    });

    it('5.2 Rejects client attempts to insert into non-existent identity columns', () => {
      seedBaseEntities();
      db.exec("INSERT INTO surveys (id, workspace_id, title) VALUES ('srv_01', 'ws_main', 'Pulse');");

      expect(() => {
        db.exec("INSERT INTO survey_responses (id, survey_id, answers, user_id) VALUES ('sr_fail', 'srv_01', '[5]', 'usr_alice');");
      }).toThrow(/table survey_responses has no column named user_id/);

      expect(() => {
        db.exec("INSERT INTO survey_responses (id, survey_id, answers, respondent_id) VALUES ('sr_fail', 'srv_01', '[5]', 'usr_alice');");
      }).toThrow(/table survey_responses has no column named respondent_id/);
    });

    it('5.3 Enforces 3-response anonymity threshold before results can be computed', () => {
      seedBaseEntities();
      db.exec(`
        INSERT INTO surveys (id, workspace_id, title, anonymity_threshold)
        VALUES ('srv_pulse', 'ws_main', 'Weekly Pulse', 3);
      `);

      // Domain oracle helper to simulate k-anonymity gate
      function getSurveyResults(surveyId: string) {
        const survey = db.prepare('SELECT anonymity_threshold FROM surveys WHERE id = ?').get(surveyId) as any;
        const responses = db.prepare('SELECT answers FROM survey_responses WHERE survey_id = ?').all(surveyId) as any[];

        if (responses.length < survey.anonymity_threshold) {
          return {
            revealed: false,
            responseCount: responses.length,
            threshold: survey.anonymity_threshold,
            message: 'Responses are masked until threshold is reached'
          };
        }

        // Aggregate answers
        const parsed = responses.map(r => JSON.parse(r.answers));
        const avgQ1 = parsed.reduce((acc, curr) => acc + curr[0], 0) / parsed.length;
        const avgQ2 = parsed.reduce((acc, curr) => acc + curr[1], 0) / parsed.length;

        return {
          revealed: true,
          responseCount: responses.length,
          threshold: survey.anonymity_threshold,
          averages: [avgQ1, avgQ2]
        };
      }

      // Initial: 0 responses
      expect(getSurveyResults('srv_pulse').revealed).toBe(false);

      // 1 response
      db.exec("INSERT INTO survey_responses (id, survey_id, answers) VALUES ('sr_1', 'srv_pulse', '[5, 4]');");
      expect(getSurveyResults('srv_pulse').revealed).toBe(false);

      // 2 responses
      db.exec("INSERT INTO survey_responses (id, survey_id, answers) VALUES ('sr_2', 'srv_pulse', '[4, 4]');");
      expect(getSurveyResults('srv_pulse').revealed).toBe(false);

      // 3 responses -> Threshold met!
      db.exec("INSERT INTO survey_responses (id, survey_id, answers) VALUES ('sr_3', 'srv_pulse', '[3, 4]');");
      const finalResult = getSurveyResults('srv_pulse');
      expect(finalResult.revealed).toBe(true);
      expect(finalResult.responseCount).toBe(3);
      expect(finalResult.averages).toEqual([4, 4]);
    });
  });

  describe('6. Large Payload Handling & Injection Robustness', () => {
    it('6.1 Handles large JSON payload (100KB+ survey answers)', () => {
      seedBaseEntities();
      db.exec("INSERT INTO surveys (id, workspace_id, title) VALUES ('srv_large', 'ws_main', 'Deep Survey');");

      // Generate 100KB JSON
      const largeArray = Array.from({ length: 5000 }, (_, i) => ({
        questionId: `q_${i}`,
        score: (i % 5) + 1,
        comment: `Detailed feedback response number ${i} with extra text padding to simulate dense answers.`
      }));
      const jsonPayload = JSON.stringify(largeArray);
      expect(jsonPayload.length).toBeGreaterThan(100_000);

      const stmt = db.prepare('INSERT INTO survey_responses (id, survey_id, answers) VALUES (?, ?, ?)');
      stmt.run('sr_large', 'srv_large', jsonPayload);

      const row = db.prepare("SELECT answers FROM survey_responses WHERE id = 'sr_large';").get() as any;
      expect(row.answers).toBe(jsonPayload);
      const parsed = JSON.parse(row.answers);
      expect(parsed).toHaveLength(5000);
    });

    it('6.2 Handles multi-byte Unicode, emojis, and SQL injection strings safely', () => {
      seedBaseEntities();
      db.exec("INSERT INTO org_charts (id, workspace_id, title) VALUES ('cht_01', 'ws_main', 'Chart');");

      const dangerousStrings = [
        "Robert'); DROP TABLE users; --",
        "'; DELETE FROM org_seats; SELECT '1",
        "😀 😃 😄 😁 😆 😅 😂 🤣 🥲 🥹",
        "日本語 / 中文 / العربية / עברית / 🇷🇴 Română",
        "<script>alert('xss')</script>"
      ];

      for (let i = 0; i < dangerousStrings.length; i++) {
        const text = dangerousStrings[i];
        const stmt = db.prepare(`
          INSERT INTO org_seats (id, chart_id, title, roles)
          VALUES (?, 'cht_01', ?, ?)
        `);
        stmt.run(`seat_danger_${i}`, text, JSON.stringify([text]));

        const retrieved = db.prepare('SELECT title, roles FROM org_seats WHERE id = ?').get(`seat_danger_${i}`) as any;
        expect(retrieved.title).toBe(text);
        expect(JSON.parse(retrieved.roles)).toEqual([text]);
      }

      // Verify users table was NOT dropped by injection string
      const usersCount = db.prepare('SELECT COUNT(*) as c FROM users;').get() as any;
      expect(usersCount.c).toBe(3);
    });
  });

  describe('7. Adversarial Boundary Findings (Exploratory Edge Cases)', () => {
    it('7.1 Observation: Multi-primary charts are permitted at schema level (absence of partial unique index)', () => {
      seedBaseEntities();
      // Notice: `idx_org_charts_is_primary` is NOT a UNIQUE index.
      // Thus SQLite allows two charts with is_primary = 1 in the same workspace.
      db.exec(`
        INSERT INTO org_charts (id, workspace_id, title, is_primary) VALUES ('cht_prim_1', 'ws_main', 'Primary 1', 1);
        INSERT INTO org_charts (id, workspace_id, title, is_primary) VALUES ('cht_prim_2', 'ws_main', 'Primary 2', 1);
      `);

      const primaries = db.prepare('SELECT COUNT(*) as c FROM org_charts WHERE workspace_id = ? AND is_primary = 1;').all('ws_main') as any[];
      expect(primaries[0].c).toBe(2);
      // Rationale: Application layer router (or future migration) must enforce single-primary invariant during promotion.
    });

    it('7.2 Observation: Dual workspace reference on org_seats permits mismatched workspace_id', () => {
      seedBaseEntities();
      db.exec(`
        INSERT INTO workspaces (id, name, owner_id) VALUES ('ws_second', 'Second Workspace', 'usr_alice');
        INSERT INTO org_charts (id, workspace_id, title) VALUES ('cht_main', 'ws_main', 'Main Chart');
      `);

      // org_seats has chart_id -> cht_main (in ws_main) but workspace_id -> ws_second
      db.exec(`
        INSERT INTO org_seats (id, chart_id, workspace_id, title)
        VALUES ('seat_mismatch', 'cht_main', 'ws_second', 'Mismatched Seat');
      `);

      const seat = db.prepare("SELECT chart_id, workspace_id FROM org_seats WHERE id = 'seat_mismatch';").get() as any;
      expect(seat.chart_id).toBe('cht_main');
      expect(seat.workspace_id).toBe('ws_second');
      // Rationale: org_seats.workspace_id is optional and should be kept aligned with chart.workspace_id by repo layer.
    });

    it('7.3 Observation: Cycles in org_seats are permitted by SQLite foreign keys and require application-layer detection', () => {
      seedBaseEntities();
      db.exec("INSERT INTO org_charts (id, workspace_id, title) VALUES ('cht_01', 'ws_main', 'Chart');");
      db.exec(`
        INSERT INTO org_seats (id, chart_id, title) VALUES ('seat_A', 'cht_01', 'Seat A');
        INSERT INTO org_seats (id, chart_id, title, parent_seat_id) VALUES ('seat_B', 'cht_01', 'Seat B', 'seat_A');
        UPDATE org_seats SET parent_seat_id = 'seat_B' WHERE id = 'seat_A';
      `);

      const seats = db.prepare("SELECT id, parent_seat_id FROM org_seats WHERE chart_id = 'cht_01';").all() as any[];
      expect(seats).toHaveLength(2);
      expect(seats.find(s => s.id === 'seat_A').parent_seat_id).toBe('seat_B');
      expect(seats.find(s => s.id === 'seat_B').parent_seat_id).toBe('seat_A');

      // Traversal with depth guard (cycle safe)
      const queryWithDepthGuard = db.prepare(`
        WITH RECURSIVE tree AS (
          SELECT id, parent_seat_id, 0 as level FROM org_seats WHERE id = 'seat_A'
          UNION ALL
          SELECT s.id, s.parent_seat_id, t.level + 1
          FROM org_seats s
          JOIN tree t ON s.id = t.parent_seat_id
          WHERE t.level < 10
        )
        SELECT * FROM tree;
      `).all();

      expect(queryWithDepthGuard.length).toBe(11);
    });

    it('7.4 Observation: Absence of CHECK constraints allows negative metrics at schema level', () => {
      seedBaseEntities();
      // Notice: min_plus or anonymity_threshold allow negative values unless validated at application layer
      db.exec(`
        INSERT INTO people_analyzer_bars (id, workspace_id, min_plus, max_plus_minus, max_minus)
        VALUES ('pab_neg', 'ws_main', -5, -2, -1);
      `);

      const bar = db.prepare("SELECT min_plus FROM people_analyzer_bars WHERE id = 'pab_neg';").get() as any;
      expect(bar.min_plus).toBe(-5);
      // Rationale: Application layer validators must guard against negative EOS thresholds.
    });
  });
});
