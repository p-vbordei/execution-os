/**
 * Hono REST API Sub-Router for Feedback & EOS People Analyzer Engine
 * 
 * Mounted at /api/feedback.
 * Enforces Cloudflare Edge Invariants, zero-Docker isolation, and mathematical anonymity.
 */

import { Hono } from 'hono';
import type { Env, UserSession } from '../../../types';
import type { DbRepo } from '../../../db/repo';
import type {
  OneOnOneNote,
  PeopleAnalyzerBar,
  PeopleAnalyzerEvaluation,
  PulseSurvey,
  StrikeRecord,
} from '../types';
import { DEFAULT_BAR_STANDARD } from '../types';
import { FeedbackDbRepo, MemoryFeedbackRepo, type FeedbackRepository } from '../db/repository';
import { evaluatePeopleAnalyzer } from '../services/people-analyzer';
import { createStrike, escalateStrike } from '../services/strikes';
import { checkAbsolutistLanguage } from '../services/linguistic-linter';
import { validateSurveyAnswers } from '../services/surveys';
import { CONVERSATION_TEMPLATES, ConversationService } from '../services/conversations';
import { getOrgRepository } from '../../org/routes/org-router';
import { createNoteSchema, createEvaluationSchema } from '../validation';

export function getFeedbackRepository(c: any): FeedbackRepository {
  const contextRepo = c.get?.('feedbackRepo');
  if (contextRepo) return contextRepo;

  const env = c.env as Env;
  if (env?.DB) {
    const repo = new FeedbackDbRepo(env.DB);
    c.set?.('feedbackRepo', repo);
    return repo;
  }
  return new MemoryFeedbackRepo();
}

export const feedbackRouter = new Hono<{
  Bindings: Env;
  Variables: {
    user?: UserSession;
    repo?: DbRepo;
  };
}>();

// Helper to resolve user ID safely
function getUserId(c: any): string {
  const user = c.get('user') as UserSession | undefined;
  return (
    user?.id ||
    c.req.header('x-user-id') ||
    c.req.query('userId') ||
    'usr_founder_vollko'
  );
}

// ---------------------------------------------------------------------------
// 1. Health & Manifest Diagnostics
// ---------------------------------------------------------------------------

feedbackRouter.get('/health', (c) => {
  return c.json({
    status: 'ok',
    engine: 'feedback',
    version: '2.0.0',
    runtime: 'cloudflare-workers',
    methodologies: [
      'EOS-People-Analyzer',
      'GWC-Binary-Assessment',
      'Three-Strike-Progression',
      'CCL-SBI',
      'Herold-Coaching',
      'Peakon-k-Anonymity',
    ],
  });
});

feedbackRouter.get('/manifest', (c) => {
  return c.json({
    name: 'feedback',
    version: '2.0.0',
    title: 'Feedback, Performance & EOS People Analyzer Engine',
    description:
      'Gino Wickman Traction People Analyzer, binary GWC, three-strike progression, paired 1-on-1s, and anonymous pulse surveys with k-anonymity gate.',
    routes: [
      '/health',
      '/manifest',
      '/analyzer/matrix',
      '/analyzer/evaluations',
      '/analyzer/evaluations/:id/calibrate',
      '/analyzer/bar',
      '/strikes',
      '/strikes/:id',
      '/one-on-ones',
      '/one-on-ones/notes',
      '/one-on-ones/templates',
      '/one-on-ones/actions/sync-tasks',
      '/surveys',
      '/surveys/:id/responses',
      '/surveys/:id/results',
      '/surveys/:id/export.csv',
      '/export.csv',
      '/roles-for-user/:userId',
    ],
  });
});

// ---------------------------------------------------------------------------
// Org-Engine Seat Roles Feed for People Analyzer
// ---------------------------------------------------------------------------
const handleGetRolesForUser = async (c: any) => {
  const userId = c.req.param('userId') || c.req.query('userId') || getUserId(c);
  const workspaceId = c.req.query('workspaceId') || c.req.query('workspace_id') || 'ws_main';

  let roles: string[] = [];

  // 1. Direct D1 / SQLite query for assigned seat roles in primary/active chart
  if (c.env?.DB) {
    try {
      const row = (await c.env.DB.prepare(
        `SELECT s.roles FROM org_seats s
         LEFT JOIN org_charts c ON s.chart_id = c.id
         WHERE s.assignee_id = ?
         ORDER BY COALESCE(c.is_primary, 0) DESC, s.created_at DESC
         LIMIT 1`
      )
        .bind(userId)
        .first()) as { roles?: string | string[] } | null;

      if (row && row.roles) {
        if (Array.isArray(row.roles)) {
          roles = row.roles;
        } else if (typeof row.roles === 'string') {
          try {
            const parsed = JSON.parse(row.roles);
            if (Array.isArray(parsed)) roles = parsed;
          } catch {
            roles = [];
          }
        }
      }
    } catch {
      // Table may not exist or schema differs; fall through
    }
  }

  // 2. Org repository fallback (supports in-memory / FakeD1 environments)
  if (roles.length === 0) {
    try {
      const orgRepo = getOrgRepository(c);
      // Query primary chart first
      const primary = await orgRepo.getPrimaryChart(workspaceId);
      const primarySeat = primary?.seats?.find(
        (s: any) => s.assigneeId === userId || s.assignee_id === userId
      );
      if (primarySeat && Array.isArray(primarySeat.roles) && primarySeat.roles.length > 0) {
        roles = primarySeat.roles;
      } else {
        // Search across other charts if not in primary
        const charts = await orgRepo.getCharts(workspaceId);
        for (const ch of charts) {
          if (ch.id === primary?.chart?.id) continue;
          const chartData = await orgRepo.getChart(ch.id);
          const s = chartData?.seats?.find(
            (st: any) => st.assigneeId === userId || st.assignee_id === userId
          );
          if (s && Array.isArray(s.roles) && s.roles.length > 0) {
            roles = s.roles;
            break;
          }
        }
      }
    } catch {
      // ignore
    }
  }

  // Enforce EOS standard: maximum 5 roles per seat
  const sanitizedRoles = roles
    .filter((r: any): r is string => typeof r === 'string' && r.trim().length > 0)
    .slice(0, 5);

  return c.json({ roles: sanitizedRoles }, 200);
};

feedbackRouter.get('/roles-for-user/:userId', handleGetRolesForUser);
feedbackRouter.get('/roles-for-user', handleGetRolesForUser);

// ---------------------------------------------------------------------------
// 2. EOS People Analyzer Evaluations & Matrix
// ---------------------------------------------------------------------------

// Matrix & list evaluations
const handleListEvaluations = async (c: any) => {
  const repo = getFeedbackRepository(c);
  const workspaceId = c.req.query('workspaceId') || 'ws_main';
  const quarter = c.req.query('quarter');
  const yearStr = c.req.query('year');
  const teamId = c.req.query('teamId');

  const evaluations = await repo.listEvaluations(workspaceId, {
    quarter: quarter || undefined,
    year: yearStr ? parseInt(yearStr, 10) : undefined,
    teamId: teamId || undefined,
  });

  return c.json({ evaluations });
};

feedbackRouter.get('/analyzer/matrix', handleListEvaluations);
feedbackRouter.get('/matrix', handleListEvaluations);
feedbackRouter.get('/evaluations', handleListEvaluations);
feedbackRouter.get('/analyzer/evaluations', handleListEvaluations);

// Employee evaluations history
feedbackRouter.get('/analyzer/evaluations/:employeeId', async (c) => {
  const repo = getFeedbackRepository(c);
  const workspaceId = c.req.query('workspaceId') || 'ws_main';
  const employeeId = c.req.param('employeeId');

  const evaluations = await repo.listEvaluations(workspaceId, { employeeId });
  return c.json({ evaluations });
});

// Create or update evaluation
const handleCreateEvaluation = async (c: any) => {
  const repo = getFeedbackRepository(c);
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON payload' }, 400);
  }

  const effectiveBody = {
    ...rawBody,
    employeeId: rawBody?.employeeId || rawBody?.employee_id || rawBody?.userId,
    evaluatorId: rawBody?.evaluatorId || rawBody?.evaluator_id || getUserId(c),
  };

  const parsed = createEvaluationSchema.safeParse(effectiveBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }

  const data = parsed.data;

  // Fetch Bar standard for computation
  const barStandard = await repo.getBarStandard(data.workspaceId, data.teamId);

  // Compute People Analyzer standings
  const computed = evaluatePeopleAnalyzer(data.coreValuesEval, data.rolesGwcEval, barStandard);

  const id = data.id || `eval_${data.workspaceId}_${data.employeeId}_${data.quarter}_${data.year}`;
  const evaluation: PeopleAnalyzerEvaluation = {
    id,
    workspaceId: data.workspaceId,
    teamId: data.teamId,
    employeeId: data.employeeId,
    evaluatorId: data.evaluatorId || getUserId(c),
    quarter: data.quarter,
    year: data.year,
    coreValuesEval: data.coreValuesEval,
    rolesGwcEval: data.rolesGwcEval,
    rocksEval: data.rocksEval,
    plusCount: computed.plusCount,
    plusMinusCount: computed.plusMinusCount,
    minusCount: computed.minusCount,
    meetsCoreValues: computed.meetsCoreValues,
    meetsGwc: computed.meetsGwc,
    meetsTheBar: computed.meetsTheBar,
    classification: computed.classification,
    overallNotes: data.overallNotes,
    state: data.state,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await repo.saveEvaluation(evaluation);

  return c.json(
    {
      ...evaluation,
      success: true,
      data: evaluation,
      evaluation,
    },
    201
  );
};

feedbackRouter.post('/analyzer/evaluations', handleCreateEvaluation);
feedbackRouter.post('/evaluations', handleCreateEvaluation);

// Calibrate evaluation
const handleCalibrateEvaluation = async (c: any) => {
  const repo = getFeedbackRepository(c);
  const id = c.req.param('id');
  const calibrated = await repo.calibrateEvaluation(id);

  if (!calibrated) {
    return c.json({ error: 'Evaluation not found' }, 404);
  }

  return c.json({ success: true, evaluation: calibrated });
};

feedbackRouter.post('/analyzer/evaluations/:id/calibrate', handleCalibrateEvaluation);
feedbackRouter.post('/evaluations/:id/calibrate', handleCalibrateEvaluation);

// ---------------------------------------------------------------------------
// 3. Bar Standards Configuration
// ---------------------------------------------------------------------------

const handleGetBar = async (c: any) => {
  const repo = getFeedbackRepository(c);
  const workspaceId = c.req.query('workspaceId') || 'ws_main';
  const teamId = c.req.query('teamId') || 'leadership';

  const bar = await repo.getBarStandard(workspaceId, teamId);
  return c.json({
    ...bar,
    minPlus: bar.minPlus,
    maxPlusMinus: bar.maxPlusMinus,
    maxMinus: bar.maxMinus,
    requireAllGwcYes: bar.requireAllGwcYes,
  });
};

feedbackRouter.get('/analyzer/bar', handleGetBar);
feedbackRouter.get('/bars', handleGetBar);
feedbackRouter.get('/bar', handleGetBar);

const handleUpdateBar = async (c: any) => {
  const repo = getFeedbackRepository(c);
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const workspaceId = body.workspaceId || 'ws_main';
  const teamId = body.teamId || 'leadership';
  const minPlus = typeof body.minPlus === 'number' ? body.minPlus : 3;
  const maxPlusMinus = typeof body.maxPlusMinus === 'number' ? body.maxPlusMinus : 2;
  const maxMinus = typeof body.maxMinus === 'number' ? body.maxMinus : 0;
  const requireAllGwcYes = body.requireAllGwcYes !== undefined ? Boolean(body.requireAllGwcYes) : true;

  if (minPlus < 0 || maxPlusMinus < 0 || maxMinus < 0) {
    return c.json({ error: 'Threshold values must be non-negative' }, 400);
  }

  const bar: PeopleAnalyzerBar = {
    id: `bar_${workspaceId}_${teamId}`,
    workspaceId,
    teamId,
    minPlus,
    maxPlusMinus,
    maxMinus,
    requireAllGwcYes,
    updatedAt: new Date().toISOString(),
  };

  await repo.saveBarStandard(bar);
  return c.json({ success: true, bar });
};

feedbackRouter.put('/analyzer/bar', handleUpdateBar);
feedbackRouter.put('/bars', handleUpdateBar);
feedbackRouter.put('/bar', handleUpdateBar);

// ---------------------------------------------------------------------------
// 4. Three-Strike Progression Tracker
// ---------------------------------------------------------------------------

feedbackRouter.get('/strikes', async (c) => {
  const repo = getFeedbackRepository(c);
  const workspaceId = c.req.query('workspaceId') || 'ws_main';
  const employeeId = c.req.query('employeeId');
  const status = c.req.query('status');

  const strikes = await repo.listStrikes(workspaceId, {
    employeeId: employeeId || undefined,
    status: status || undefined,
  });

  return c.json({ strikes });
});

feedbackRouter.post('/strikes', async (c) => {
  const repo = getFeedbackRepository(c);
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON payload' }, 400);
  }

  const workspaceId = body.workspaceId || 'ws_main';
  const employeeId = body.employeeId || body.userId;
  const reasonType = body.reasonType || 'core_values';
  const issueDescription = body.issueDescription;

  if (!employeeId || !issueDescription) {
    return c.json({ error: 'employeeId and issueDescription are required' }, 400);
  }

  const rawStrikeLevel = body.strikeLevel !== undefined ? body.strikeLevel : body.strikeNumber;
  if (rawStrikeLevel !== undefined) {
    if (typeof rawStrikeLevel !== 'number' || Number.isNaN(rawStrikeLevel) || rawStrikeLevel < 1 || rawStrikeLevel > 3) {
      return c.json({ error: 'strikeLevel must be 1, 2, or 3' }, 400);
    }
  }
  const strikeLevel = (rawStrikeLevel ?? 1) as 1 | 2 | 3;

  const strike = createStrike(employeeId, strikeLevel, reasonType, new Date(), {
    workspaceId,
    managerId: body.managerId || getUserId(c),
    evaluationId: body.evaluationId,
    issueDescription,
    expectations: body.expectations,
    actionPlan: body.actionPlan,
  });

  await repo.saveStrike(strike);
  return c.json({ ...strike, success: true, strike }, 201);
});

feedbackRouter.patch('/strikes/:id', async (c) => {
  const repo = getFeedbackRepository(c);
  const id = c.req.param('id');
  let body: any = {};
  try {
    body = await c.req.json();
  } catch {}

  const updates: Partial<StrikeRecord> = {};
  if (typeof body.issueDescription === 'string') updates.issueDescription = body.issueDescription;
  if (typeof body.expectations === 'string') updates.expectations = body.expectations;
  if (typeof body.actionPlan === 'string') updates.actionPlan = body.actionPlan;
  if (typeof body.status === 'string') updates.status = body.status;
  if (typeof body.resolutionType === 'string') updates.resolutionType = body.resolutionType;
  if (typeof body.resolutionNotes === 'string') updates.resolutionNotes = body.resolutionNotes;
  if (body.targetReviewDate || body.targetDate) updates.targetReviewDate = body.targetReviewDate || body.targetDate;

  const updated = await repo.updateStrike(id, updates);
  if (!updated) {
    return c.json({ error: 'Strike not found' }, 404);
  }

  return c.json({ success: true, strike: updated });
});

feedbackRouter.patch('/strikes/:id/status', async (c) => {
  const repo = getFeedbackRepository(c);
  const id = c.req.param('id');
  let body: any = {};
  try {
    body = await c.req.json();
  } catch {}

  const updated = await repo.updateStrike(id, {
    status: body.status,
    resolutionType: body.resolutionType,
    resolutionNotes: body.resolutionNotes,
    resolvedAt: body.status === 'resolved' || body.status === 'transitioned' ? new Date().toISOString() : undefined,
  });

  if (!updated) {
    return c.json({ error: 'Strike not found' }, 404);
  }

  return c.json({ success: true, strike: updated });
});

feedbackRouter.post('/strikes/:id/escalate', async (c) => {
  const repo = getFeedbackRepository(c);
  const id = c.req.param('id');
  const current = await repo.getStrike(id);
  if (!current) {
    return c.json({ error: 'Strike not found' }, 404);
  }

  if (current.status !== 'active') {
    return c.json({ error: `Cannot escalate strike with status '${current.status}'. Only active strikes can be escalated.` }, 400);
  }

  try {
    const nextStrike = escalateStrike(current);
    await repo.saveStrike(current); // marked as escalated
    await repo.saveStrike(nextStrike); // active next strike
    return c.json({ success: true, strike: nextStrike }, 201);
  } catch (err: any) {
    return c.json({ error: err.message }, 400);
  }
});

// ---------------------------------------------------------------------------
// 5. 1-on-1 & Paired Conversations
// ---------------------------------------------------------------------------

feedbackRouter.get('/one-on-ones', async (c) => {
  const repo = getFeedbackRepository(c);
  const workspaceId = c.req.query('workspaceId') || 'ws_main';
  const managerId = c.req.query('managerId') || c.req.query('manager');
  const employeeId = c.req.query('employeeId') || c.req.query('employee');

  const notes = await repo.listOneOnOneNotes(workspaceId, {
    managerId: managerId || undefined,
    employeeId: employeeId || undefined,
  });

  return c.json({ notes });
});

const handleCreateNote = async (c: any) => {
  const repo = getFeedbackRepository(c);
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON payload' }, 400);
  }

  const effectiveBody = {
    ...rawBody,
    managerId: rawBody?.managerId || rawBody?.manager_id || rawBody?.manager || getUserId(c),
  };

  const parsed = createNoteSchema.safeParse(effectiveBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }

  const data = parsed.data;
  const conversationService = new ConversationService(c.env?.DB);
  const lintResult = conversationService.lintNoteContent(data.note, data.sbiData);

  const noteId = data.id || `oo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const oneOnOneNote: OneOnOneNote = {
    ...data,
    id: noteId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await repo.saveOneOnOneNote(oneOnOneNote);

  return c.json(
    {
      id: noteId,
      note: oneOnOneNote,
      lintWarning: lintResult.hasAbsolutist ? lintResult : undefined,
      lint_warning: lintResult.hasAbsolutist ? lintResult : undefined,
    },
    201
  );
};

feedbackRouter.post('/one-on-ones/notes', handleCreateNote);
feedbackRouter.post('/one-on-ones', handleCreateNote);

feedbackRouter.get('/one-on-ones/templates', (c) => {
  return c.json({
    sbi: CONVERSATION_TEMPLATES.sbi,
    coachingPrompts: CONVERSATION_TEMPLATES.coachingPrompts,
  });
});

feedbackRouter.post('/one-on-ones/actions/sync-tasks', async (c) => {
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON payload' }, 400);
  }

  const workspaceId = body.workspaceId || 'ws_main';
  const actionText = body.actionText || body.title || body.text;
  if (!actionText) {
    return c.json({ error: 'actionText is required' }, 400);
  }

  const conversationService = new ConversationService(c.env?.DB);
  const pmRepo = c.get('repo');
  const result = await conversationService.syncActionToTask(
    workspaceId,
    {
      text: actionText,
      assigneeId: body.assigneeId,
      dueDate: body.dueDate,
    },
    pmRepo
  );

  return c.json({ success: true, taskId: result.taskId, title: result.title }, 201);
});

// ---------------------------------------------------------------------------
// 6. Pulse Surveys & Anonymous Responses
// ---------------------------------------------------------------------------

feedbackRouter.get('/surveys', async (c) => {
  const repo = getFeedbackRepository(c);
  const workspaceId = c.req.query('workspaceId') || 'ws_main';
  const status = c.req.query('status');

  const surveys = await repo.listSurveys(workspaceId, status || undefined);
  return c.json({ surveys });
});

feedbackRouter.post('/surveys', async (c) => {
  const repo = getFeedbackRepository(c);
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const title = body.title?.trim();
  const questions = body.questions;

  if (!title || !Array.isArray(questions) || questions.length === 0) {
    return c.json({ error: 'Title and at least one question are required' }, 400);
  }

  const surveyId = body.id || `sv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const survey: PulseSurvey = {
    id: surveyId,
    workspaceId: body.workspaceId || 'ws_main',
    title,
    description: body.description,
    questions: questions.map((q: any) => String(q).trim()),
    anonymityThreshold:
      typeof body.anonymityThreshold === 'number'
        ? body.anonymityThreshold
        : typeof body.anonymity_threshold === 'number'
          ? body.anonymity_threshold
          : 3,
    status: body.status || 'active',
    createdBy: getUserId(c),
    createdAt: new Date().toISOString(),
  };

  await repo.saveSurvey(survey);
  return c.json({ ...survey, id: survey.id, survey }, 201);
});

feedbackRouter.get('/surveys/:id', async (c) => {
  const repo = getFeedbackRepository(c);
  const surveyId = c.req.param('id');
  const survey = await repo.getSurvey(surveyId);

  if (!survey) {
    return c.json({ error: 'Survey not found' }, 404);
  }

  return c.json({ survey });
});

// Submit anonymous response: STRICT NO USER ID INVARIANT
feedbackRouter.post('/surveys/:id/responses', async (c) => {
  const repo = getFeedbackRepository(c);
  const surveyId = c.req.param('id');
  let body: any;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON payload' }, 400);
  }

  const survey = await repo.getSurvey(surveyId);
  if (!survey) {
    return c.json({ error: 'Survey not found' }, 404);
  }

  const answers = body.answers;
  if (!Array.isArray(answers) || answers.length === 0) {
    return c.json({ error: 'Answers must be a non-empty array of numeric ratings.' }, 400);
  }

  if (answers.length !== survey.questions.length) {
    return c.json({
      error: `Expected exactly ${survey.questions.length} answers, received ${answers.length}.`,
    }, 400);
  }

  const validation = validateSurveyAnswers(answers, survey.questions.length);
  if (!validation.valid) {
    return c.json({ error: validation.error }, 400);
  }

  const responseId = `resp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await repo.saveSurveyResponse({
    id: responseId,
    surveyId,
    answers,
    submittedAt: new Date().toISOString(),
  });

  return c.json({ received: true, success: true }, 201);
});

// Results with k-anonymity gate
feedbackRouter.get('/surveys/:id/results', async (c) => {
  const repo = getFeedbackRepository(c);
  const surveyId = c.req.param('id');
  const results = await repo.getSurveyResults(surveyId);
  return c.json(results);
});

// CSV Export for survey
feedbackRouter.get('/surveys/:id/export.csv', async (c) => {
  const repo = getFeedbackRepository(c);
  const surveyId = c.req.param('id');
  const survey = await repo.getSurvey(surveyId);
  if (!survey) {
    return c.json({ error: 'Survey not found' }, 404);
  }

  const responses = await repo.getSurveyResponses(surveyId);
  const lines: string[] = [];
  lines.push(`"Survey: ${survey.title.replace(/"/g, '""')}"`);
  lines.push(`"Total Responses: ${responses.length}"`);
  lines.push('');

  lines.push('Question Index,Question Text,Average Rating (1-5)');
  if (responses.length >= survey.anonymityThreshold) {
    const raw = responses.map((r) => r.answers);
    survey.questions.forEach((q, idx) => {
      const sum = raw.reduce((acc, curr) => acc + (curr[idx] || 0), 0);
      const avg = Math.round((sum / responses.length) * 100) / 100;
      lines.push(`${idx + 1},"${q.replace(/"/g, '""')}",${avg}`);
    });
  } else {
    survey.questions.forEach((q, idx) => {
      lines.push(`${idx + 1},"${q.replace(/"/g, '""')}",Veiled (< ${survey.anonymityThreshold} responses)`);
    });
  }

  const csv = '\uFEFF' + lines.join('\r\n') + '\r\n';
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="survey_${surveyId}.csv"`,
      'Cache-Control': 'no-cache, must-revalidate',
    },
  });
});

// Master CSV Export
feedbackRouter.get('/export.csv', async (c) => {
  const repo = getFeedbackRepository(c);
  const workspaceId = c.req.query('workspaceId') || 'ws_main';

  const [evaluations, strikes, notes, surveys] = await Promise.all([
    repo.listEvaluations(workspaceId),
    repo.listStrikes(workspaceId),
    repo.listOneOnOneNotes(workspaceId),
    repo.listSurveys(workspaceId),
  ]);

  const headers = ['Record Type', 'ID', 'Entity / Subject', 'Status / Standing', 'Created At'];
  const lines = [headers.join(',')];

  function escapeCsv(val: unknown) {
    return `"${String(val ?? '').replace(/"/g, '""')}"`;
  }

  for (const e of evaluations) {
    lines.push([escapeCsv('Evaluation'), escapeCsv(e.id), escapeCsv(e.employeeId), escapeCsv(e.classification), escapeCsv(e.createdAt)].join(','));
  }
  for (const s of strikes) {
    lines.push([escapeCsv('Strike'), escapeCsv(s.id), escapeCsv(s.employeeId), escapeCsv(`Strike ${s.strikeLevel} (${s.status})`), escapeCsv(s.createdAt)].join(','));
  }
  for (const n of notes) {
    lines.push([escapeCsv('1-on-1 Note'), escapeCsv(n.id), escapeCsv(`${n.managerId} -> ${n.employeeId}`), escapeCsv(n.conversationType), escapeCsv(n.createdAt)].join(','));
  }
  for (const sv of surveys) {
    lines.push([escapeCsv('Pulse Survey'), escapeCsv(sv.id), escapeCsv(sv.title), escapeCsv(sv.status), escapeCsv(sv.createdAt)].join(','));
  }

  const csv = '\uFEFF' + lines.join('\r\n') + '\r\n';
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="feedback_export.csv"',
      'Cache-Control': 'no-cache, must-revalidate',
    },
  });
});
