import { z } from 'zod';
import { sanitizeString, safeJsonParse, cleanPrototypes } from '../utils/security';

/**
 * Standard Zod Validation Schemas for REST Tasks & Workspace Engine
 *
 * Replaces repetitive manual array sanitization, clamp checking,
 * and status/priority enum validation with declarative schemas.
 */

/**
 * Accepts native array or stringified JSON array (e.g. '["a", "b"]' or "['a', 'b']"),
 * safely parses JSON strings, neutralizes prototype pollution, and validates elements via itemSchema.
 */
export function coerceJsonOrNativeArray<T extends z.ZodTypeAny = z.ZodTypeAny>(itemSchema?: T) {
  const arraySchema = itemSchema ? z.array(itemSchema) : z.array(z.any());
  return z.preprocess((val) => {
    if (val === undefined || val === null) return val;
    if (Array.isArray(val)) return cleanPrototypes(val);
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed === '') return [];
      let parsed = safeJsonParse(trimmed, null);
      if (parsed === null && trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          parsed = JSON.parse(trimmed.replace(/'/g, '"'));
        } catch {
          parsed = null;
        }
      }
      if (Array.isArray(parsed)) return cleanPrototypes(parsed);
      return val;
    }
    return val;
  }, arraySchema);
}

/**
 * Coerces number or numeric string (e.g. 0, "0", 42, "42"), preserving 0 and rejecting NaN.
 */
export function preserveFalsyNumber() {
  return z.preprocess((val) => {
    if (val === undefined || val === null) return val;
    if (typeof val === 'number') {
      return Number.isNaN(val) ? NaN : val;
    }
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed === '') return NaN;
      const num = Number(trimmed);
      return Number.isNaN(num) ? NaN : num;
    }
    return val;
  }, z.number().refine((n) => !Number.isNaN(n), { message: 'Expected valid number, received NaN' }));
}

/**
 * Coerces boolean or boolean-like values (true/false, "true"/"false", 1/0, "1"/"0"), preserving false.
 */
export function preserveFalsyBoolean() {
  return z.preprocess((val) => {
    if (val === undefined || val === null) return val;
    if (typeof val === 'boolean') return val;
    if (typeof val === 'number') {
      if (val === 1) return true;
      if (val === 0) return false;
      return val;
    }
    if (typeof val === 'string') {
      const lower = val.trim().toLowerCase();
      if (lower === 'true' || lower === '1') return true;
      if (lower === 'false' || lower === '0') return false;
      return val;
    }
    return val;
  }, z.boolean());
}

/**
 * Normalizes snake_case aliases to canonical camelCase keys without dropping existing values.
 */
export function normalizeAliases<T extends Record<string, any>>(
  record: T,
  mapping: Record<string, string>
): Record<string, any> {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return record;
  }
  const result: Record<string, any> = { ...record };
  for (const [alias, canonical] of Object.entries(mapping)) {
    if (result[canonical] === undefined && result[alias] !== undefined) {
      result[canonical] = result[alias];
    }
  }
  return result;
}

export const taskStatusEnum = z.enum(['backlog', 'todo', 'in_progress', 'in_review', 'done'], {
  error: 'Invalid status value',
});

export const taskPriorityEnum = z.enum(['low', 'medium', 'high', 'urgent'], {
  error: 'Invalid priority value',
});

export const reorderTasksSchema = z.preprocess((val: any) => {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    const copy = { ...val };
    if (copy.orderedIds === undefined && copy.ordered_ids !== undefined) {
      copy.orderedIds = copy.ordered_ids;
    }
    return copy;
  }
  return val;
}, z.object({
  orderedIds: z.preprocess((val) => {
    let arr: unknown = val;
    if (typeof arr === 'string') {
      const trimmed = arr.trim();
      if (trimmed.startsWith('[')) {
        try {
          arr = JSON.parse(trimmed);
        } catch {
          if (trimmed.endsWith(']')) {
            try {
              arr = JSON.parse(trimmed.replace(/'/g, '"'));
            } catch {
              arr = [];
            }
          } else {
            arr = [];
          }
        }
      }
    }
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((id): id is string => typeof id === 'string')
      .map((id) => sanitizeString(id.replace(/[^a-zA-Z0-9_\-]/g, ''), 100))
      .filter(Boolean)
      .slice(0, 2000);
  }, z.array(z.string()).min(1, 'orderedIds must be a non-empty array of task ids')),
  ordered_ids: z.any().optional(),
  status: taskStatusEnum.optional(),
})).transform((data) => ({
  orderedIds: data.orderedIds,
  ordered_ids: data.orderedIds,
  status: data.status,
}));

// ============================================================================
// Rocks Schemas
// ============================================================================

export const rockStatusEnum = z.enum(['on_track', 'off_track', 'complete']);
export const rockTypeEnum = z.enum(['company', 'individual']);
export const milestoneStatusEnum = z.enum(['pending', 'completed']);

export const rockMilestoneInputSchema = z.object({
  id: z.string().optional(),
  title: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional().default('New Milestone')),
  status: z.preprocess((val) => (val === 'completed' ? 'completed' : 'pending'), milestoneStatusEnum).default('pending'),
  dueDate: z.string().optional(),
  assigneeName: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  assigneeAvatar: z.string().optional(),
});

export const createRockSchema = z.object({
  teamId: z.string().optional().default('leadership'),
  title: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional().default('New Quarterly Rock')),
  description: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : ''), z.string().optional().default('')),
  type: z.preprocess((val) => (val === 'individual' ? 'individual' : 'company'), rockTypeEnum).default('company'),
  status: z.preprocess((val) => (['on_track', 'off_track', 'complete'].includes(val as string) ? val : 'on_track'), rockStatusEnum).default('on_track'),
  ownerName: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  ownerAvatar: z.string().optional(),
  team: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional().default('Leadership team')),
  teamBadge: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional().default('LT')),
  dueDate: z.string().optional().default('2026-03-31'),
  quarter: z.string().nullable().optional(),
  milestones: z.array(rockMilestoneInputSchema).optional().default([]),
});

export const updateRockSchema = z.object({
  teamId: z.string().optional().default('leadership'),
  title: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  description: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  type: rockTypeEnum.optional(),
  status: rockStatusEnum.optional(),
  ownerName: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  ownerAvatar: z.string().optional(),
  team: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  teamBadge: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  dueDate: z.string().optional(),
  quarter: z.string().nullable().optional(),
  milestones: z.array(z.any()).optional(),
});

export const rockCommentInputSchema = z.object({
  teamId: z.string().optional().default('leadership'),
  text: z.string({
    error: 'Comment text required',
  }).trim().min(1, 'Comment text required'),
  userName: z.string().optional(),
  userAvatar: z.string().optional(),
});
export const createRockCommentSchema = rockCommentInputSchema;

export const dropToIssuesSchema = z.object({
  teamId: z.string().optional().default('leadership'),
  termType: z.preprocess((val) => (val === 'long_term' ? 'long_term' : 'short_term'), z.enum(['long_term', 'short_term'])).default('short_term'),
  title: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  description: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('high'),
});

export const rocksImportSchema = z.object({
  teamId: z.string().optional().default('leadership'),
  rocks: z.array(z.any(), {
    error: 'Invalid rocks import payload. Expected { rocks: [...] }',
  }).min(1, 'Invalid rocks import payload. Expected { rocks: [...] }'),
}, {
  error: 'Invalid rocks import payload. Expected { rocks: [...] }',
});
export const importRocksSchema = rocksImportSchema;


// ============================================================================
// Scorecard Schemas
// ============================================================================

export const measurableTypeEnum = z.enum(['number', 'currency', 'percentage', 'boolean']);
export const measurableOperatorEnum = z.enum(['>=', '<=', '==', 'is']);

export const createScorecardMeasurableSchema = z.object({
  teamId: z.string().optional().default('leadership'),
  title: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val, 120) : val), z.string().optional().default('Untitled Measurable')),
  description: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val, 300) : ''), z.string().optional().default('')),
  type: z.string().optional().default('number'),
  unit: z.string().optional(),
  operator: z.string().optional().default('>='),
  target: z.union([preserveFalsyNumber(), z.string()]).optional().default(100),
  cadence: z.string().optional().default('weekly'),
  team: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional().default('Leadership Team')),
  teamBadge: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional().default('LT')),
  owner: z.object({
    id: z.string().optional(),
    name: z.string().optional(),
    avatar: z.string().optional(),
  }).optional(),
  color: z.string().optional(),
  entries: z.record(z.string(), z.any()).optional().default({}),
});
export const createMeasurableSchema = createScorecardMeasurableSchema;

export const updateScorecardMeasurableSchema = z.object({
  teamId: z.string().optional(),
  title: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val, 120) : val), z.string().optional()),
  description: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val, 300) : val), z.string().optional()),
  type: z.string().optional(),
  unit: z.string().optional(),
  operator: z.string().optional(),
  target: z.union([preserveFalsyNumber(), z.string()]).optional(),
  cadence: z.string().optional(),
  team: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  teamBadge: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  owner: z.object({
    id: z.string().optional(),
    name: z.string().optional(),
    avatar: z.string().optional(),
  }).optional(),
  color: z.string().optional(),
  entries: z.record(z.string(), z.any()).optional(),
  activeInChart: z.boolean().optional(),
});
export const updateMeasurableSchema = updateScorecardMeasurableSchema;

export const scorecardEntrySchema = z.object({
  measurableId: z.string({
    error: 'measurableId and dateKey are required',
  }).min(1, 'measurableId and dateKey are required'),
  dateKey: z.string({
    error: 'measurableId and dateKey are required',
  }).min(1, 'measurableId and dateKey are required'),
  value: z.any().optional(),
});
export const scorecardEntryCellSchema = scorecardEntrySchema;

export const scorecardImportCsvSchema = z.object({
  teamId: z.string().optional().default('leadership'),
  rows: z.array(z.any(), {
    error: 'No rows provided for CSV import',
  }).min(1, 'No rows provided for CSV import'),
}, {
  error: 'No rows provided for CSV import',
});
export const importCsvScorecardSchema = scorecardImportCsvSchema;


// ============================================================================
// Meetings Schemas
// ============================================================================

export const meetingTypeEnum = z.enum([
  'l10',
  'level_10',
  'one_on_one',
  'quarterly_pulsing',
  'standup',
]);

export const createMeetingSchema = z.object({
  title: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional().default('Weekly Level 10 Meeting')),
  teamId: z.string().optional().default('leadership'),
  meetingType: z.preprocess((val) => (typeof val === 'string' ? val : 'l10'), z.string()).optional().default('l10'),
  scheduledAt: z.string().optional().default(() => new Date().toISOString()),
  customSections: z.array(z.object({
    title: z.string(),
    allocatedMinutes: z.number(),
  })).optional(),
  headlines: z.array(z.any()).optional().default([]),
  generalNotes: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : ''), z.string().optional().default('')),
});

export const updateMeetingSchema = z.object({
  title: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  scheduledAt: z.string().optional(),
  generalNotes: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  status: z.enum(['planned', 'in_progress', 'completed']).optional(),
  headlines: z.array(z.any()).optional(),
});

export const meetingActionItemInputSchema = z.object({
  task: z.string({
    error: 'Task title is required',
  }).trim().min(1, 'Task title is required'),
  assigneeName: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  assigneeEmail: z.string().optional(),
  dueDate: z.string().optional(),
});
export const createMeetingActionItemSchema = meetingActionItemInputSchema;

export const meetingRatingInputSchema = z.object({
  score: z.union([z.number(), z.string().transform(Number)]).optional(),
  rating: z.union([z.number(), z.string().transform(Number)]).optional(),
  attendeeName: z.string().optional(),
  userName: z.string().optional(),
  attendeeEmail: z.string().optional(),
  userEmail: z.string().optional(),
  feedback: z.string().optional().default(''),
}).transform((data) => {
  const rawScore = data.score ?? data.rating ?? 8;
  const clampedScore = Math.max(1, Math.min(10, Number(rawScore) || 8));
  return {
    score: clampedScore,
    attendeeName: data.attendeeName || data.userName,
    attendeeEmail: data.attendeeEmail || data.userEmail,
    rawUserName: data.userName,
    feedback: data.feedback ? sanitizeString(data.feedback) : '',
  };
});
export const recordMeetingRatingSchema = meetingRatingInputSchema;

export const meetingIdsIssueItemSchema = z.object({
  id: z.string().optional(),
  text: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : ''), z.string().optional().default('')),
  isSolved: z.boolean().optional().default(false),
  owner: z.preprocess((val) => (typeof val === 'string' ? sanitizeString(val) : val), z.string().optional()),
  createdAt: z.number().optional(),
});

export const meetingIdsIssuesSchema = z.object({
  idsIssues: z.array(meetingIdsIssueItemSchema).optional().default([]),
});
