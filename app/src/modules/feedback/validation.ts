import { z } from 'zod';
import type { OneOnOneNote, PeopleAnalyzerEvaluation } from './types';
import { coerceJsonOrNativeArray } from '../../rest/validation';

/**
 * Standard Zod Validation Schemas for Feedback & EOS People Analyzer Engine
 *
 * Replaces manual property checks with declarative, type-safe validation schemas.
 */

const conversationTypeEnum = z.enum(['one_on_one', 'quarterly_5_5_5', 'herold_coaching']);
const evaluationStateEnum = z.enum(['draft', 'calibrated']);

const evaluationYearSchema = z.preprocess((val) => {
  if (val === undefined || val === null) return 2026;
  if (typeof val === 'number') {
    return Number.isNaN(val) ? NaN : val;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '') return NaN;
    const num = Number(trimmed);
    return Number.isNaN(num) ? NaN : num;
  }
  return NaN;
}, z.number({ error: 'Year must be a valid integer between 1900 and 2100' })
  .int('Year must be an integer')
  .min(1900, 'Year must be between 1900 and 2100')
  .max(2100, 'Year must be between 1900 and 2100')
);

export const createNoteSchema = z.object({
  id: z.string().optional(),
  workspaceId: z.string().optional(),
  workspace_id: z.string().optional(),
  managerId: z.string().optional(),
  manager_id: z.string().optional(),
  manager: z.string().optional(),
  employeeId: z.string().optional(),
  employee_id: z.string().optional(),
  employee: z.string().optional(),
  meetingId: z.string().optional(),
  meeting_id: z.string().optional(),
  meetingDate: z.string().optional(),
  meeting_date: z.string().optional(),
  conversationType: conversationTypeEnum.optional().default('one_on_one'),
  note: z.string().trim().min(1, 'Note content is required'),
  discussionPoints: coerceJsonOrNativeArray(z.string()).optional().default([]),
  actions: coerceJsonOrNativeArray(z.any()).optional().default([]),
  sbiData: z.any().optional(),
  sbi_data: z.any().optional(),
  coachingPrompts: z.any().optional(),
  coaching_prompts: z.any().optional(),
  pulseAlertLinked: z.any().optional(),
  pulse_alert_linked: z.any().optional(),
}).refine(
  (data) => {
    const mgr = data.managerId || data.manager_id || data.manager;
    const emp = data.employeeId || data.employee_id || data.employee;
    return !!(mgr && emp);
  },
  {
    message: 'managerId and employeeId are required',
  }
).transform((data) => ({
  id: data.id,
  workspaceId: data.workspaceId || data.workspace_id || 'ws_main',
  managerId: (data.managerId || data.manager_id || data.manager)!,
  employeeId: (data.employeeId || data.employee_id || data.employee)!,
  meetingId: data.meetingId || data.meeting_id,
  meetingDate: data.meetingDate || data.meeting_date || new Date().toISOString(),
  conversationType: data.conversationType as OneOnOneNote['conversationType'],
  note: data.note,
  discussionPoints: data.discussionPoints,
  actions: data.actions,
  sbiData: data.sbiData ?? data.sbi_data,
  coachingPrompts: data.coachingPrompts ?? data.coaching_prompts,
  pulseAlertLinked: data.pulseAlertLinked ?? data.pulse_alert_linked,
}));

export const createEvaluationSchema = z.preprocess((val: any) => {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    const copy = { ...val };
    if (copy.employeeId === undefined && copy.employee_id !== undefined) {
      copy.employeeId = copy.employee_id;
    }
    return copy;
  }
  return val;
}, z.object({
  id: z.string().optional(),
  workspaceId: z.string().optional(),
  workspace_id: z.string().optional(),
  teamId: z.string().optional(),
  team_id: z.string().optional(),
  employeeId: z.string({ error: 'employeeId is required' }).trim().min(1, 'employeeId is required'),
  employee_id: z.string().optional(),
  evaluatorId: z.string().optional(),
  evaluator_id: z.string().optional(),
  quarter: z.string().optional().default('Q1'),
  year: evaluationYearSchema.optional().default(2026),
  coreValuesEval: coerceJsonOrNativeArray(z.any()).optional(),
  core_values_eval: coerceJsonOrNativeArray(z.any()).optional(),
  rolesGwcEval: coerceJsonOrNativeArray(z.any()).optional(),
  roles_gwc_eval: coerceJsonOrNativeArray(z.any()).optional(),
  rocksEval: coerceJsonOrNativeArray(z.any()).optional(),
  rocks_eval: coerceJsonOrNativeArray(z.any()).optional(),
  overallNotes: z.string().optional(),
  overall_notes: z.string().optional(),
  state: evaluationStateEnum.optional().default('draft'),
})).transform((data) => ({
  id: data.id,
  workspaceId: data.workspaceId || data.workspace_id || 'ws_main',
  teamId: data.teamId || data.team_id || 'leadership',
  employeeId: data.employeeId,
  evaluatorId: data.evaluatorId || data.evaluator_id,
  quarter: data.quarter,
  year: data.year,
  coreValuesEval: data.coreValuesEval || data.core_values_eval || [],
  rolesGwcEval: data.rolesGwcEval || data.roles_gwc_eval || [],
  rocksEval: data.rocksEval || data.rocks_eval || [],
  overallNotes: data.overallNotes ?? data.overall_notes,
  state: data.state as PeopleAnalyzerEvaluation['state'],
}));
