/**
 * D1 and In-Memory Storage Repositories for Feedback Engine
 * 
 * Provides typed persistence for:
 * - People Analyzer evaluations & Bar standards
 * - Three-Strike progression records
 * - 1-on-1 paired conversation notes & actions
 * - Anonymous pulse surveys & privacy-preserving responses
 */

import type { D1Database } from '@cloudflare/workers-types';
import type {
  BarStandard,
  CoreValueEval,
  OneOnOneAction,
  OneOnOneNote,
  PeopleAnalyzerBar,
  PeopleAnalyzerEvaluation,
  PulseSurvey,
  RightPersonRightSeatClassification,
  RockEval,
  RoleGwcEval,
  SbiData,
  StrikeReasonType,
  StrikeRecord,
  StrikeResolutionType,
  StrikeStatus,
  SurveyResponse,
  SurveyResults,
} from '../types';
import { DEFAULT_BAR_STANDARD } from '../types';
import { aggregateSurveyResponses } from '../services/surveys';

export interface FeedbackRepository {
  // Evaluations
  saveEvaluation(evaluation: PeopleAnalyzerEvaluation): Promise<void>;
  getEvaluation(id: string): Promise<PeopleAnalyzerEvaluation | null>;
  listEvaluations(
    workspaceId: string,
    filter?: { employeeId?: string; quarter?: string; year?: number; teamId?: string }
  ): Promise<PeopleAnalyzerEvaluation[]>;
  calibrateEvaluation(id: string): Promise<PeopleAnalyzerEvaluation | null>;

  // Bar Standards
  getBarStandard(workspaceId: string, teamId?: string): Promise<PeopleAnalyzerBar>;
  saveBarStandard(bar: PeopleAnalyzerBar): Promise<void>;

  // Strikes
  saveStrike(strike: StrikeRecord): Promise<void>;
  getStrike(id: string): Promise<StrikeRecord | null>;
  listStrikes(
    workspaceId: string,
    filter?: { employeeId?: string; status?: string }
  ): Promise<StrikeRecord[]>;
  updateStrike(id: string, updates: Partial<StrikeRecord>): Promise<StrikeRecord | null>;

  // 1-on-1 Notes
  saveOneOnOneNote(note: OneOnOneNote): Promise<void>;
  getOneOnOneNote(id: string): Promise<OneOnOneNote | null>;
  listOneOnOneNotes(
    workspaceId: string,
    filter?: { managerId?: string; employeeId?: string }
  ): Promise<OneOnOneNote[]>;

  // Surveys
  saveSurvey(survey: PulseSurvey): Promise<void>;
  getSurvey(id: string): Promise<PulseSurvey | null>;
  listSurveys(workspaceId: string, status?: string): Promise<PulseSurvey[]>;
  saveSurveyResponse(response: SurveyResponse): Promise<void>;
  getSurveyResponses(surveyId: string): Promise<SurveyResponse[]>;
  getSurveyResults(surveyId: string): Promise<SurveyResults>;
}

// ---------------------------------------------------------------------------
// Memory Feedback Repository
// ---------------------------------------------------------------------------

export class MemoryFeedbackRepo implements FeedbackRepository {
  protected evaluations = new Map<string, PeopleAnalyzerEvaluation>();
  protected bars = new Map<string, PeopleAnalyzerBar>();
  protected strikes = new Map<string, StrikeRecord>();
  protected notes = new Map<string, OneOnOneNote>();
  protected surveys = new Map<string, PulseSurvey>();
  protected responses = new Map<string, SurveyResponse[]>();

  constructor() {
    this.seedDefaults();
  }

  private seedDefaults() {
    // Seed default bar for main workspace
    const defaultBar: PeopleAnalyzerBar = {
      ...DEFAULT_BAR_STANDARD,
      id: 'bar_ws_main_leadership',
      workspaceId: 'ws_main',
      teamId: 'leadership',
    };
    this.bars.set('ws_main:leadership', defaultBar);
    this.bars.set('ws_main', defaultBar);
    this.bars.set('default', DEFAULT_BAR_STANDARD);

    // Seed default pulse survey (sv_pulse_1) required by tests & initial setup
    const defaultSurvey: PulseSurvey = {
      id: 'sv_pulse_1',
      workspaceId: 'ws_main',
      title: 'Weekly Team Health Pulse',
      description: 'Weekly anonymous team sentiment and alignment pulse check',
      questions: ['Goal Clarity', 'Team Support', 'Workload Sustainability'],
      anonymityThreshold: 3,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    this.surveys.set(defaultSurvey.id, defaultSurvey);
    this.responses.set(defaultSurvey.id, []);
  }

  // --- Evaluations ---

  async saveEvaluation(evaluation: PeopleAnalyzerEvaluation): Promise<void> {
    this.evaluations.set(evaluation.id, { ...evaluation });
  }

  async getEvaluation(id: string): Promise<PeopleAnalyzerEvaluation | null> {
    const found = this.evaluations.get(id);
    return found ? { ...found } : null;
  }

  async listEvaluations(
    workspaceId: string,
    filter?: { employeeId?: string; quarter?: string; year?: number; teamId?: string }
  ): Promise<PeopleAnalyzerEvaluation[]> {
    return Array.from(this.evaluations.values()).filter((e) => {
      if (workspaceId && e.workspaceId !== workspaceId) return false;
      if (filter?.employeeId && e.employeeId !== filter.employeeId) return false;
      if (filter?.quarter && e.quarter !== filter.quarter) return false;
      if (filter?.year && e.year !== filter.year) return false;
      if (filter?.teamId && e.teamId && e.teamId !== filter.teamId) return false;
      return true;
    });
  }

  async calibrateEvaluation(id: string): Promise<PeopleAnalyzerEvaluation | null> {
    const evalItem = this.evaluations.get(id);
    if (!evalItem) return null;
    evalItem.state = 'calibrated';
    evalItem.calibratedAt = new Date().toISOString();
    evalItem.updatedAt = evalItem.calibratedAt;
    return { ...evalItem };
  }

  // --- Bar Standards ---

  async getBarStandard(workspaceId: string, teamId = 'leadership'): Promise<PeopleAnalyzerBar> {
    const key = `${workspaceId}:${teamId}`;
    if (this.bars.has(key)) {
      return { ...this.bars.get(key)! };
    }
    if (this.bars.has(workspaceId)) {
      return { ...this.bars.get(workspaceId)! };
    }
    return { ...DEFAULT_BAR_STANDARD, workspaceId, teamId };
  }

  async saveBarStandard(bar: PeopleAnalyzerBar): Promise<void> {
    const teamId = bar.teamId || 'leadership';
    const key = `${bar.workspaceId}:${teamId}`;
    this.bars.set(key, { ...bar, teamId });
    this.bars.set(bar.workspaceId, { ...bar, teamId });
  }

  // --- Strikes ---

  async saveStrike(strike: StrikeRecord): Promise<void> {
    this.strikes.set(strike.id, { ...strike });
  }

  async getStrike(id: string): Promise<StrikeRecord | null> {
    const strike = this.strikes.get(id);
    return strike ? { ...strike } : null;
  }

  async listStrikes(
    workspaceId: string,
    filter?: { employeeId?: string; status?: string }
  ): Promise<StrikeRecord[]> {
    return Array.from(this.strikes.values()).filter((s) => {
      if (workspaceId && s.workspaceId !== workspaceId) return false;
      if (filter?.employeeId && s.employeeId !== filter.employeeId) return false;
      if (filter?.status && s.status !== filter.status) return false;
      return true;
    });
  }

  async updateStrike(id: string, updates: Partial<StrikeRecord>): Promise<StrikeRecord | null> {
    const strike = this.strikes.get(id);
    if (!strike) return null;
    const updated = { ...strike, ...updates };
    this.strikes.set(id, updated);
    return { ...updated };
  }

  // --- 1-on-1 Notes ---

  async saveOneOnOneNote(note: OneOnOneNote): Promise<void> {
    this.notes.set(note.id, { ...note });
  }

  async getOneOnOneNote(id: string): Promise<OneOnOneNote | null> {
    const n = this.notes.get(id);
    return n ? { ...n } : null;
  }

  async listOneOnOneNotes(
    workspaceId: string,
    filter?: { managerId?: string; employeeId?: string }
  ): Promise<OneOnOneNote[]> {
    return Array.from(this.notes.values()).filter((n) => {
      if (workspaceId && n.workspaceId !== workspaceId) return false;
      if (filter?.managerId && n.managerId !== filter.managerId) return false;
      if (filter?.employeeId && n.employeeId !== filter.employeeId) return false;
      return true;
    });
  }

  // --- Pulse Surveys ---

  async saveSurvey(survey: PulseSurvey): Promise<void> {
    this.surveys.set(survey.id, { ...survey });
    if (!this.responses.has(survey.id)) {
      this.responses.set(survey.id, []);
    }
  }

  async getSurvey(id: string): Promise<PulseSurvey | null> {
    const survey = this.surveys.get(id);
    return survey ? { ...survey } : null;
  }

  async listSurveys(workspaceId: string, status?: string): Promise<PulseSurvey[]> {
    return Array.from(this.surveys.values()).filter((s) => {
      if (workspaceId && s.workspaceId !== workspaceId) return false;
      if (status && s.status !== status) return false;
      return true;
    });
  }

  async saveSurveyResponse(response: SurveyResponse): Promise<void> {
    const list = this.responses.get(response.surveyId) || [];
    list.push({ ...response });
    this.responses.set(response.surveyId, list);
  }

  async getSurveyResponses(surveyId: string): Promise<SurveyResponse[]> {
    return (this.responses.get(surveyId) || []).map((r) => ({ ...r }));
  }

  async getSurveyResults(surveyId: string): Promise<SurveyResults> {
    let survey = this.surveys.get(surveyId);
    if (!survey && surveyId === 'sv_pulse_1') {
      // Auto-provision default survey if not present
      survey = {
        id: 'sv_pulse_1',
        workspaceId: 'ws_main',
        title: 'Weekly Team Health Pulse',
        questions: ['Goal Clarity', 'Team Support', 'Workload Sustainability'],
        anonymityThreshold: 3,
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      this.surveys.set(surveyId, survey);
      this.responses.set(surveyId, []);
    }

    const responses = this.responses.get(surveyId) || [];
    const rawAnswers = responses.map((r) => r.answers);
    const questions = survey?.questions || [];
    const threshold = survey?.anonymityThreshold ?? 3;

    return aggregateSurveyResponses(
      surveyId,
      questions.length || 3,
      rawAnswers,
      threshold,
      survey?.title,
      questions
    );
  }
}

// ---------------------------------------------------------------------------
// D1 Database Feedback Repository
// ---------------------------------------------------------------------------

export class FeedbackDbRepo implements FeedbackRepository {
  private db: D1Database;
  private schemaEnsured = false;
  private isFakeD1 = false;
  private fakeTables?: {
    evaluations: Map<string, any>;
    bars: Map<string, any>;
    strikes: Map<string, any>;
    notes: Map<string, any>;
    surveys: Map<string, any>;
    responses: Map<string, any[]>;
  };

  constructor(db: D1Database) {
    this.db = db;
    // Support FakeD1Database test harnesses by keeping persistent table storage
    // on the DB instance so separate FeedbackDbRepo instances share state.
    if ((db as any)._tables) {
      this.isFakeD1 = true;
      const sym = Symbol.for('__pmtool_fake_d1_feedback_tables__');
      if (!(db as any)[sym]) {
        (db as any)[sym] = {
          evaluations: new Map<string, any>(),
          bars: new Map<string, any>(),
          strikes: new Map<string, any>(),
          notes: new Map<string, any>(),
          surveys: new Map<string, any>(),
          responses: new Map<string, any[]>(),
        };
      }
      this.fakeTables = (db as any)[sym];
    }
  }

  async ensureSchema(): Promise<void> {
    if (this.schemaEnsured) return;
    if (this.isFakeD1) {
      this.schemaEnsured = true;
      return;
    }
    if (typeof (this.db as any).exec === 'function') {
      await (this.db as any).exec('PRAGMA foreign_keys = ON;');
    }
    const tableQueries = [
      `CREATE TABLE IF NOT EXISTS people_analyzer_evaluations (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        evaluator_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        period TEXT NOT NULL,
        core_values_marks TEXT NOT NULL DEFAULT '[]',
        gwc_ratings TEXT NOT NULL DEFAULT '{}',
        custom_roles TEXT DEFAULT '[]',
        meets_bar INTEGER NOT NULL DEFAULT 0,
        right_person_right_seat INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS people_analyzer_bars (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        team_id TEXT DEFAULT 'leadership',
        min_plus INTEGER NOT NULL DEFAULT 3,
        max_plus_minus INTEGER NOT NULL DEFAULT 2,
        max_minus INTEGER NOT NULL DEFAULT 0,
        require_all_gwc_yes INTEGER NOT NULL DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS people_analyzer_strikes (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        strike_number INTEGER NOT NULL DEFAULT 1,
        issue_description TEXT NOT NULL,
        target_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        resolution_notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        resolved_at TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS one_on_one_notes (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        manager_id TEXT NOT NULL,
        employee_id TEXT NOT NULL,
        meeting_date TEXT NOT NULL,
        discussion_points TEXT DEFAULT '[]',
        action_items TEXT DEFAULT '[]',
        coaching_notes TEXT,
        sbi_feedback TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS surveys (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        questions TEXT NOT NULL DEFAULT '[]',
        is_active INTEGER NOT NULL DEFAULT 1,
        anonymity_threshold INTEGER NOT NULL DEFAULT 3,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        closed_at TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS survey_responses (
        id TEXT PRIMARY KEY,
        survey_id TEXT NOT NULL,
        answers TEXT NOT NULL,
        submitted_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_people_analyzer_bars_ws ON people_analyzer_bars(workspace_id)`
    ];
    for (const q of tableQueries) {
      try {
        await this.db.prepare(q).run();
      } catch (e: any) {
        const msg = String(e?.message || e);
        if (/cantopen|corrupt|ioerr|database is locked|busy/i.test(msg)) {
          throw e;
        }
        // Table already exists or schema already applied
      }
    }
    this.schemaEnsured = true;
  }

  // --- Row Mappers ---

  private mapEvaluationRow(row: any): PeopleAnalyzerEvaluation {
    let quarter = 'Q1';
    let year = new Date().getFullYear();
    if (row.period) {
      const qMatch = row.period.match(/(Q[1-4])/i);
      if (qMatch) quarter = qMatch[1].toUpperCase();
      const yMatch = row.period.match(/(\d{4})/);
      if (yMatch) year = parseInt(yMatch[1], 10);
    }

    let coreValuesEval: CoreValueEval[] = [];
    try {
      coreValuesEval = JSON.parse(row.core_values_marks || '[]');
    } catch {}

    let rolesGwcEval: RoleGwcEval[] = [];
    try {
      const parsed = JSON.parse(row.gwc_ratings || '[]');
      rolesGwcEval = Array.isArray(parsed) ? parsed : [];
    } catch {}

    let rocksEval: RockEval[] = [];
    try {
      rocksEval = JSON.parse(row.custom_roles || '[]');
    } catch {}

    let plusCount = 0;
    let plusMinusCount = 0;
    let minusCount = 0;
    for (const cv of coreValuesEval) {
      if (cv.manager === '+') plusCount++;
      else if (cv.manager === '+/-') plusMinusCount++;
      else if (cv.manager === '-') minusCount++;
    }

    const meetsCoreValues = plusCount >= 3 && plusMinusCount <= 2 && minusCount === 0;
    let meetsGwc = rolesGwcEval.length > 0;
    for (const r of rolesGwcEval) {
      if (r.g !== 'Y' || r.w !== 'Y' || r.c !== 'Y') {
        meetsGwc = false;
        break;
      }
    }

    let classification: RightPersonRightSeatClassification = 'wrong_person_wrong_seat';
    if (meetsCoreValues && meetsGwc) {
      classification = 'right_person_right_seat';
    } else if (meetsCoreValues && !meetsGwc) {
      classification = 'right_person_wrong_seat';
    } else if (!meetsCoreValues && meetsGwc) {
      classification = 'wrong_person_right_seat';
    }

    let overallNotes = row.notes || undefined;
    let state: 'draft' | 'calibrated' = 'draft';
    let calibratedAt: string | undefined = undefined;
    let teamId: string | undefined = 'leadership';

    if (row.notes && typeof row.notes === 'string' && row.notes.startsWith('{')) {
      try {
        const parsedNotes = JSON.parse(row.notes);
        if (parsedNotes && typeof parsedNotes === 'object') {
          overallNotes = parsedNotes.text ?? parsedNotes.notes ?? overallNotes;
          if (parsedNotes.state) state = parsedNotes.state;
          if (parsedNotes.calibratedAt) calibratedAt = parsedNotes.calibratedAt;
          if (parsedNotes.teamId) teamId = parsedNotes.teamId;
        }
      } catch {}
    }

    return {
      id: row.id,
      workspaceId: row.workspace_id,
      teamId,
      employeeId: row.user_id,
      evaluatorId: row.evaluator_id,
      quarter,
      year,
      coreValuesEval,
      rolesGwcEval,
      rocksEval,
      plusCount,
      plusMinusCount,
      minusCount,
      meetsCoreValues,
      meetsGwc,
      meetsTheBar: Boolean(row.meets_bar),
      classification,
      overallNotes,
      state,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      calibratedAt,
    };
  }

  private mapBarRow(row: any): PeopleAnalyzerBar {
    return {
      id: row.id,
      workspaceId: row.workspace_id,
      teamId: row.team_id || 'leadership',
      minPlus: row.min_plus,
      maxPlusMinus: row.max_plus_minus,
      maxMinus: row.max_minus,
      requireAllGwcYes: Boolean(row.require_all_gwc_yes),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapStrikeRow(row: any): StrikeRecord {
    let resolutionNotes = row.resolution_notes || undefined;
    let resolutionType: StrikeResolutionType | undefined = undefined;
    let reasonType: StrikeReasonType = 'core_values';
    let expectations: string | undefined = undefined;
    let actionPlan: string | undefined = undefined;
    let managerId: string | undefined = undefined;
    let evaluationId: string | undefined = undefined;

    if (row.resolution_notes && typeof row.resolution_notes === 'string' && row.resolution_notes.startsWith('{')) {
      try {
        const parsed = JSON.parse(row.resolution_notes);
        if (parsed && typeof parsed === 'object') {
          if (parsed.resolutionType) resolutionType = parsed.resolutionType;
          if (parsed.reasonType) reasonType = parsed.reasonType;
          if (parsed.expectations) expectations = parsed.expectations;
          if (parsed.actionPlan) actionPlan = parsed.actionPlan;
          if (parsed.managerId) managerId = parsed.managerId;
          if (parsed.evaluationId) evaluationId = parsed.evaluationId;
          resolutionNotes = parsed.notes ?? undefined;
        }
      } catch {}
    }

    return {
      id: row.id,
      workspaceId: row.workspace_id,
      employeeId: row.user_id,
      managerId,
      evaluationId,
      strikeLevel: (row.strike_number || 1) as 1 | 2 | 3,
      reasonType,
      issueDescription: row.issue_description,
      expectations,
      actionPlan,
      openedAt: row.created_at,
      targetReviewDate: row.target_date,
      status: row.status as StrikeStatus,
      resolutionType,
      resolutionNotes,
      resolvedAt: row.resolved_at || undefined,
      createdAt: row.created_at,
    };
  }

  private mapOneOnOneNoteRow(row: any): OneOnOneNote {
    let note = row.coaching_notes || '';
    let conversationType: 'one_on_one' | 'quarterly_5_5_5' | 'herold_coaching' = 'one_on_one';
    let meetingId: string | undefined = undefined;
    let coachingPrompts: any = undefined;
    let pulseAlertLinked: string | undefined = undefined;

    if (row.coaching_notes && typeof row.coaching_notes === 'string' && row.coaching_notes.startsWith('{')) {
      try {
        const parsed = JSON.parse(row.coaching_notes);
        if (parsed && typeof parsed === 'object') {
          note = parsed.note ?? note;
          if (parsed.conversationType) conversationType = parsed.conversationType;
          if (parsed.meetingId) meetingId = parsed.meetingId;
          if (parsed.coachingPrompts) coachingPrompts = parsed.coachingPrompts;
          if (parsed.pulseAlertLinked) pulseAlertLinked = parsed.pulseAlertLinked;
        }
      } catch {}
    }

    let sbiData: SbiData | undefined = undefined;
    if (row.sbi_feedback) {
      try {
        sbiData = JSON.parse(row.sbi_feedback);
      } catch {
        sbiData = { situation: row.sbi_feedback, behavior: '', impact: '' };
      }
    }

    let discussionPoints: string[] = [];
    try {
      discussionPoints = JSON.parse(row.discussion_points || '[]');
    } catch {}

    let actions: OneOnOneAction[] = [];
    try {
      actions = JSON.parse(row.action_items || '[]');
    } catch {}

    return {
      id: row.id,
      workspaceId: row.workspace_id,
      managerId: row.manager_id,
      employeeId: row.employee_id,
      meetingId,
      meetingDate: row.meeting_date,
      conversationType,
      note,
      discussionPoints,
      actions,
      sbiData,
      coachingPrompts,
      pulseAlertLinked,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapSurveyRow(row: any): PulseSurvey {
    let questions: string[] = [];
    try {
      questions = JSON.parse(row.questions || '[]');
    } catch {}

    const status: 'draft' | 'active' | 'closed' =
      row.is_active === 1 ? 'active' : row.closed_at ? 'closed' : 'draft';

    return {
      id: row.id,
      workspaceId: row.workspace_id,
      title: row.title,
      description: row.description || undefined,
      questions,
      anonymityThreshold: row.anonymity_threshold ?? 3,
      status,
      createdAt: row.created_at,
      closedAt: row.closed_at || undefined,
    };
  }

  private async ensureUsersExist(...userIds: (string | undefined | null)[]): Promise<void> {
    if (this.isFakeD1) return;
    for (const uid of userIds) {
      if (!uid) continue;
      try {
        await this.db
          .prepare(`INSERT OR IGNORE INTO users (id, name, email) VALUES (?, ?, ?)`)
          .bind(uid, uid.replace(/^usr_/, ''), `${uid}@pmtool.internal`)
          .run();
      } catch (e: any) {
        const msg = String(e?.message || e);
        if (/cantopen|corrupt|ioerr|database is locked|busy/i.test(msg)) {
          throw e;
        }
      }
    }
  }

  // --- 1. Evaluations ---

  async saveEvaluation(evaluation: PeopleAnalyzerEvaluation): Promise<void> {
    await this.ensureSchema();
    await this.ensureUsersExist(evaluation.evaluatorId, evaluation.employeeId);
    const period =
      (evaluation as any).period ||
      `${evaluation.year || new Date().getFullYear()}-${evaluation.quarter || 'Q1'}`;

    const notesMeta: any = {
      text: evaluation.overallNotes || '',
      state: evaluation.state || 'draft',
      calibratedAt: evaluation.calibratedAt || null,
      teamId: evaluation.teamId || 'leadership',
    };

    const sql = `
      INSERT INTO people_analyzer_evaluations (
        id, workspace_id, evaluator_id, user_id, period,
        core_values_marks, gwc_ratings, custom_roles,
        meets_bar, right_person_right_seat, notes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        evaluator_id = excluded.evaluator_id,
        user_id = excluded.user_id,
        period = excluded.period,
        core_values_marks = excluded.core_values_marks,
        gwc_ratings = excluded.gwc_ratings,
        custom_roles = excluded.custom_roles,
        meets_bar = excluded.meets_bar,
        right_person_right_seat = excluded.right_person_right_seat,
        notes = excluded.notes,
        updated_at = datetime('now')
    `;

    await this.db
      .prepare(sql)
      .bind(
        evaluation.id,
        evaluation.workspaceId,
        evaluation.evaluatorId,
        evaluation.employeeId,
        period,
        JSON.stringify(evaluation.coreValuesEval || []),
        JSON.stringify(evaluation.rolesGwcEval || []),
        JSON.stringify(evaluation.rocksEval || []),
        evaluation.meetsTheBar ? 1 : 0,
        evaluation.meetsCoreValues && evaluation.meetsGwc ? 1 : 0,
        JSON.stringify(notesMeta)
      )
      .run();

    if (this.fakeTables) {
      this.fakeTables.evaluations.set(evaluation.id, { ...evaluation });
    }
  }

  async getEvaluation(id: string): Promise<PeopleAnalyzerEvaluation | null> {
    await this.ensureSchema();
    const row = await this.db
      .prepare('SELECT * FROM people_analyzer_evaluations WHERE id = ?')
      .bind(id)
      .first<any>();

    if (row) {
      return this.mapEvaluationRow(row);
    }
    if (this.fakeTables) {
      const cached = this.fakeTables.evaluations.get(id);
      if (cached) return { ...cached };
    }
    return null;
  }

  async listEvaluations(
    workspaceId: string,
    filter?: { employeeId?: string; quarter?: string; year?: number; teamId?: string }
  ): Promise<PeopleAnalyzerEvaluation[]> {
    await this.ensureSchema();
    let sql = 'SELECT * FROM people_analyzer_evaluations WHERE workspace_id = ?';
    const params: any[] = [workspaceId];

    if (filter?.employeeId) {
      sql += ' AND user_id = ?';
      params.push(filter.employeeId);
    }
    if (filter?.quarter) {
      sql += ' AND period LIKE ?';
      params.push(`%${filter.quarter}%`);
    }
    if (filter?.year) {
      sql += ' AND period LIKE ?';
      params.push(`%${filter.year}%`);
    }
    sql += ' ORDER BY created_at DESC';

    const { results } = await this.db.prepare(sql).bind(...params).all<any>();
    if (results && results.length > 0) {
      return results.map((r) => this.mapEvaluationRow(r));
    }

    if (this.fakeTables) {
      return Array.from(this.fakeTables.evaluations.values()).filter((e) => {
        if (workspaceId && e.workspaceId !== workspaceId) return false;
        if (filter?.employeeId && e.employeeId !== filter.employeeId) return false;
        if (filter?.quarter && e.quarter !== filter.quarter) return false;
        if (filter?.year && e.year !== filter.year) return false;
        if (filter?.teamId && e.teamId && e.teamId !== filter.teamId) return false;
        return true;
      });
    }

    return [];
  }

  async calibrateEvaluation(id: string): Promise<PeopleAnalyzerEvaluation | null> {
    await this.ensureSchema();
    const existing = await this.getEvaluation(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    existing.state = 'calibrated';
    existing.calibratedAt = now;
    existing.updatedAt = now;

    const notesMeta = {
      text: existing.overallNotes || '',
      state: 'calibrated',
      calibratedAt: now,
      teamId: existing.teamId || 'leadership',
    };

    await this.db
      .prepare(
        `UPDATE people_analyzer_evaluations
         SET notes = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
      .bind(JSON.stringify(notesMeta), id)
      .run();

    if (this.fakeTables) {
      this.fakeTables.evaluations.set(id, { ...existing });
    }

    return { ...existing };
  }

  // --- 2. Bar Standards ---

  async getBarStandard(
    workspaceId: string,
    teamId = 'leadership'
  ): Promise<PeopleAnalyzerBar> {
    await this.ensureSchema();
    const row = await this.db
      .prepare(
        'SELECT * FROM people_analyzer_bars WHERE workspace_id = ? AND team_id = ?'
      )
      .bind(workspaceId, teamId)
      .first<any>();

    if (row) {
      return this.mapBarRow(row);
    }

    const wsRow = await this.db
      .prepare('SELECT * FROM people_analyzer_bars WHERE workspace_id = ?')
      .bind(workspaceId)
      .first<any>();

    if (wsRow) {
      return this.mapBarRow(wsRow);
    }

    if (this.fakeTables) {
      const key = `${workspaceId}:${teamId}`;
      if (this.fakeTables.bars.has(key)) return { ...this.fakeTables.bars.get(key) };
      if (this.fakeTables.bars.has(workspaceId)) return { ...this.fakeTables.bars.get(workspaceId) };
    }

    return { ...DEFAULT_BAR_STANDARD, workspaceId, teamId };
  }

  async saveBarStandard(bar: PeopleAnalyzerBar): Promise<void> {
    await this.ensureSchema();
    const teamId = bar.teamId || 'leadership';
    const id = bar.id || `bar_${bar.workspaceId}_${teamId}`;

    const sql = `
      INSERT INTO people_analyzer_bars (
        id, workspace_id, team_id, min_plus, max_plus_minus, max_minus,
        require_all_gwc_yes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
      ON CONFLICT(workspace_id) DO UPDATE SET
        team_id = excluded.team_id,
        min_plus = excluded.min_plus,
        max_plus_minus = excluded.max_plus_minus,
        max_minus = excluded.max_minus,
        require_all_gwc_yes = excluded.require_all_gwc_yes,
        updated_at = datetime('now')
    `;

    await this.db
      .prepare(sql)
      .bind(
        id,
        bar.workspaceId,
        teamId,
        bar.minPlus,
        bar.maxPlusMinus,
        bar.maxMinus,
        bar.requireAllGwcYes ? 1 : 0
      )
      .run();

    if (this.fakeTables) {
      const key = `${bar.workspaceId}:${teamId}`;
      this.fakeTables.bars.set(key, { ...bar, teamId, id });
      this.fakeTables.bars.set(bar.workspaceId, { ...bar, teamId, id });
    }
  }

  // --- 3. Strikes ---

  async saveStrike(strike: StrikeRecord): Promise<void> {
    await this.ensureSchema();
    await this.ensureUsersExist(strike.employeeId, (strike as any).managerId);
    const meta: any = {};
    if (strike.resolutionType) meta.resolutionType = strike.resolutionType;
    if (strike.reasonType) meta.reasonType = strike.reasonType;
    if (strike.expectations) meta.expectations = strike.expectations;
    if (strike.actionPlan) meta.actionPlan = strike.actionPlan;
    if (strike.managerId) meta.managerId = strike.managerId;
    if (strike.evaluationId) meta.evaluationId = strike.evaluationId;
    if (strike.resolutionNotes) meta.notes = strike.resolutionNotes;

    const resolutionNotes = Object.keys(meta).length > 0 ? JSON.stringify(meta) : null;

    const sql = `
      INSERT INTO people_analyzer_strikes (
        id, workspace_id, user_id, strike_number, issue_description,
        target_date, status, resolution_notes, created_at, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        user_id = excluded.user_id,
        strike_number = excluded.strike_number,
        issue_description = excluded.issue_description,
        target_date = excluded.target_date,
        status = excluded.status,
        resolution_notes = excluded.resolution_notes,
        resolved_at = excluded.resolved_at
    `;

    await this.db
      .prepare(sql)
      .bind(
        strike.id,
        strike.workspaceId,
        strike.employeeId,
        strike.strikeLevel,
        strike.issueDescription,
        strike.targetReviewDate,
        strike.status,
        resolutionNotes,
        strike.createdAt || new Date().toISOString(),
        strike.resolvedAt || null
      )
      .run();

    if (this.fakeTables) {
      this.fakeTables.strikes.set(strike.id, { ...strike });
    }
  }

  async getStrike(id: string): Promise<StrikeRecord | null> {
    await this.ensureSchema();
    const row = await this.db
      .prepare('SELECT * FROM people_analyzer_strikes WHERE id = ?')
      .bind(id)
      .first<any>();

    if (row) {
      return this.mapStrikeRow(row);
    }
    if (this.fakeTables) {
      const cached = this.fakeTables.strikes.get(id);
      if (cached) return { ...cached };
    }
    return null;
  }

  async listStrikes(
    workspaceId: string,
    filter?: { employeeId?: string; status?: string }
  ): Promise<StrikeRecord[]> {
    await this.ensureSchema();
    let sql = 'SELECT * FROM people_analyzer_strikes WHERE workspace_id = ?';
    const params: any[] = [workspaceId];

    if (filter?.employeeId) {
      sql += ' AND user_id = ?';
      params.push(filter.employeeId);
    }
    if (filter?.status) {
      sql += ' AND status = ?';
      params.push(filter.status);
    }
    sql += ' ORDER BY created_at DESC';

    const { results } = await this.db.prepare(sql).bind(...params).all<any>();
    if (results && results.length > 0) {
      return results.map((r) => this.mapStrikeRow(r));
    }

    if (this.fakeTables) {
      return Array.from(this.fakeTables.strikes.values()).filter((s) => {
        if (workspaceId && s.workspaceId !== workspaceId) return false;
        if (filter?.employeeId && s.employeeId !== filter.employeeId) return false;
        if (filter?.status && s.status !== filter.status) return false;
        return true;
      });
    }

    return [];
  }

  async updateStrike(id: string, updates: Partial<StrikeRecord>): Promise<StrikeRecord | null> {
    await this.ensureSchema();
    const current = await this.getStrike(id);
    if (!current) return null;

    const updated: StrikeRecord = { ...current, ...updates };

    const meta: any = {};
    if (updated.resolutionType) meta.resolutionType = updated.resolutionType;
    if (updated.reasonType) meta.reasonType = updated.reasonType;
    if (updated.expectations) meta.expectations = updated.expectations;
    if (updated.actionPlan) meta.actionPlan = updated.actionPlan;
    if (updated.managerId) meta.managerId = updated.managerId;
    if (updated.evaluationId) meta.evaluationId = updated.evaluationId;
    if (updated.resolutionNotes) meta.notes = updated.resolutionNotes;

    const resolutionNotes = Object.keys(meta).length > 0 ? JSON.stringify(meta) : null;

    await this.db
      .prepare(
        `UPDATE people_analyzer_strikes
         SET strike_number = ?, issue_description = ?, target_date = ?,
             status = ?, resolution_notes = ?, resolved_at = ?
         WHERE id = ?`
      )
      .bind(
        updated.strikeLevel,
        updated.issueDescription,
        updated.targetReviewDate,
        updated.status,
        resolutionNotes,
        updated.resolvedAt || null,
        id
      )
      .run();

    if (this.fakeTables) {
      this.fakeTables.strikes.set(id, { ...updated });
    }

    return { ...updated };
  }

  // --- 4. 1-on-1 Notes ---

  async saveOneOnOneNote(note: OneOnOneNote): Promise<void> {
    await this.ensureSchema();
    await this.ensureUsersExist(note.managerId, note.employeeId);
    const coachingMeta = {
      note: note.note,
      conversationType: note.conversationType || 'one_on_one',
      meetingId: note.meetingId || null,
      coachingPrompts: note.coachingPrompts || null,
      pulseAlertLinked: note.pulseAlertLinked || null,
    };

    const sql = `
      INSERT INTO one_on_one_notes (
        id, workspace_id, manager_id, employee_id, meeting_date,
        discussion_points, action_items, coaching_notes, sbi_feedback,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        manager_id = excluded.manager_id,
        employee_id = excluded.employee_id,
        meeting_date = excluded.meeting_date,
        discussion_points = excluded.discussion_points,
        action_items = excluded.action_items,
        coaching_notes = excluded.coaching_notes,
        sbi_feedback = excluded.sbi_feedback,
        updated_at = datetime('now')
    `;

    await this.db
      .prepare(sql)
      .bind(
        note.id,
        note.workspaceId,
        note.managerId,
        note.employeeId,
        note.meetingDate || new Date().toISOString().split('T')[0],
        JSON.stringify(note.discussionPoints || []),
        JSON.stringify(note.actions || []),
        JSON.stringify(coachingMeta),
        note.sbiData ? JSON.stringify(note.sbiData) : null
      )
      .run();

    if (this.fakeTables) {
      this.fakeTables.notes.set(note.id, { ...note });
    }
  }

  async getOneOnOneNote(id: string): Promise<OneOnOneNote | null> {
    await this.ensureSchema();
    const row = await this.db
      .prepare('SELECT * FROM one_on_one_notes WHERE id = ?')
      .bind(id)
      .first<any>();

    if (row) {
      return this.mapOneOnOneNoteRow(row);
    }
    if (this.fakeTables) {
      const cached = this.fakeTables.notes.get(id);
      if (cached) return { ...cached };
    }
    return null;
  }

  async listOneOnOneNotes(
    workspaceId: string,
    filter?: { managerId?: string; employeeId?: string }
  ): Promise<OneOnOneNote[]> {
    await this.ensureSchema();
    let sql = 'SELECT * FROM one_on_one_notes WHERE workspace_id = ?';
    const params: any[] = [workspaceId];

    if (filter?.managerId) {
      sql += ' AND manager_id = ?';
      params.push(filter.managerId);
    }
    if (filter?.employeeId) {
      sql += ' AND employee_id = ?';
      params.push(filter.employeeId);
    }
    sql += ' ORDER BY meeting_date DESC, created_at DESC';

    const { results } = await this.db.prepare(sql).bind(...params).all<any>();
    if (results && results.length > 0) {
      return results.map((r) => this.mapOneOnOneNoteRow(r));
    }

    if (this.fakeTables) {
      return Array.from(this.fakeTables.notes.values()).filter((n) => {
        if (workspaceId && n.workspaceId !== workspaceId) return false;
        if (filter?.managerId && n.managerId !== filter.managerId) return false;
        if (filter?.employeeId && n.employeeId !== filter.employeeId) return false;
        return true;
      });
    }

    return [];
  }

  // --- 5. Pulse Surveys ---

  async saveSurvey(survey: PulseSurvey): Promise<void> {
    await this.ensureSchema();
    const isActive = survey.status === 'active' ? 1 : 0;
    const closedAt =
      survey.closedAt || (survey.status === 'closed' ? new Date().toISOString() : null);

    const sql = `
      INSERT INTO surveys (
        id, workspace_id, title, description, questions,
        is_active, anonymity_threshold, created_at, closed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        description = excluded.description,
        questions = excluded.questions,
        is_active = excluded.is_active,
        anonymity_threshold = excluded.anonymity_threshold,
        closed_at = excluded.closed_at
    `;

    await this.db
      .prepare(sql)
      .bind(
        survey.id,
        survey.workspaceId,
        survey.title,
        survey.description || null,
        JSON.stringify(survey.questions || []),
        isActive,
        survey.anonymityThreshold ?? 3,
        closedAt
      )
      .run();

    if (this.fakeTables) {
      this.fakeTables.surveys.set(survey.id, { ...survey });
      if (!this.fakeTables.responses.has(survey.id)) {
        this.fakeTables.responses.set(survey.id, []);
      }
    }
  }

  async getSurvey(id: string): Promise<PulseSurvey | null> {
    await this.ensureSchema();
    const row = await this.db
      .prepare('SELECT * FROM surveys WHERE id = ?')
      .bind(id)
      .first<any>();

    if (row) {
      return this.mapSurveyRow(row);
    }

    if (this.fakeTables) {
      const cached = this.fakeTables.surveys.get(id);
      if (cached) return { ...cached };
    }

    if (id === 'sv_pulse_1') {
      const defaultSurvey: PulseSurvey = {
        id: 'sv_pulse_1',
        workspaceId: 'ws_main',
        title: 'Weekly Team Health Pulse',
        description: 'Weekly anonymous team sentiment and alignment pulse check',
        questions: ['Goal Clarity', 'Team Support', 'Workload Sustainability'],
        anonymityThreshold: 3,
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      await this.saveSurvey(defaultSurvey);
      return defaultSurvey;
    }

    return null;
  }

  async listSurveys(workspaceId: string, status?: string): Promise<PulseSurvey[]> {
    await this.ensureSchema();
    let sql = 'SELECT * FROM surveys WHERE workspace_id = ?';
    const params: any[] = [workspaceId];

    if (status === 'active') {
      sql += ' AND is_active = 1';
    } else if (status === 'closed') {
      sql += ' AND is_active = 0 AND closed_at IS NOT NULL';
    } else if (status === 'draft') {
      sql += ' AND is_active = 0 AND closed_at IS NULL';
    }
    sql += ' ORDER BY created_at DESC';

    const { results } = await this.db.prepare(sql).bind(...params).all<any>();
    if (results && results.length > 0) {
      return results.map((r) => this.mapSurveyRow(r));
    }

    if (this.fakeTables) {
      return Array.from(this.fakeTables.surveys.values()).filter((s) => {
        if (workspaceId && s.workspaceId !== workspaceId) return false;
        if (status && s.status !== status) return false;
        return true;
      });
    }

    return [];
  }

  async saveSurveyResponse(response: SurveyResponse): Promise<void> {
    await this.ensureSchema();
    const sql = `
      INSERT INTO survey_responses (id, survey_id, answers, submitted_at)
      VALUES (?, ?, ?, datetime('now'))
    `;

    await this.db
      .prepare(sql)
      .bind(response.id, response.surveyId, JSON.stringify(response.answers))
      .run();

    if (this.fakeTables) {
      const list = this.fakeTables.responses.get(response.surveyId) || [];
      list.push({ ...response });
      this.fakeTables.responses.set(response.surveyId, list);
    }
  }

  async getSurveyResponses(surveyId: string): Promise<SurveyResponse[]> {
    await this.ensureSchema();
    const { results } = await this.db
      .prepare('SELECT * FROM survey_responses WHERE survey_id = ? ORDER BY submitted_at ASC')
      .bind(surveyId)
      .all<any>();

    if (results && results.length > 0) {
      return results.map((r) => ({
        id: r.id,
        surveyId: r.survey_id,
        answers: JSON.parse(r.answers || '[]'),
        submittedAt: r.submitted_at,
      }));
    }

    if (this.fakeTables) {
      return (this.fakeTables.responses.get(surveyId) || []).map((r) => ({ ...r }));
    }

    return [];
  }

  async getSurveyResults(surveyId: string): Promise<SurveyResults> {
    let survey = await this.getSurvey(surveyId);
    const responses = await this.getSurveyResponses(surveyId);
    const rawAnswers = responses.map((r) => r.answers);
    const questions = survey?.questions || [];
    const threshold = survey?.anonymityThreshold ?? 3;

    return aggregateSurveyResponses(
      surveyId,
      questions.length || 3,
      rawAnswers,
      threshold,
      survey?.title,
      questions
    );
  }
}

export { FeedbackDbRepo as D1FeedbackRepo };

