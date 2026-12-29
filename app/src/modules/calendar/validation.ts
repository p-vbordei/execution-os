import { z } from 'zod';

/**
 * Declarative Zod Validation Schemas for Cloudflare Calendar Module
 */

export const createCalendarEventSchema = z.object({
  title: z.string({
    error: 'title, startTime, and endTime are required',
  }).min(1, 'title, startTime, and endTime are required'),
  startTime: z.string({
    error: 'title, startTime, and endTime are required',
  }).min(1, 'title, startTime, and endTime are required'),
  endTime: z.string({
    error: 'title, startTime, and endTime are required',
  }).min(1, 'title, startTime, and endTime are required'),
  calendarId: z.string({
    error: 'calendarId is required',
  }).min(1, 'calendarId is required'),
  description: z.string().optional(),
  location: z.string().optional(),
  attendees: z.array(z.any()).optional(),
  createConference: z.boolean().optional(),
}).superRefine((data, ctx) => {
  const startMs = Date.parse(data.startTime);
  const endMs = Date.parse(data.endTime);
  if (isNaN(startMs) || isNaN(endMs)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'startTime and endTime must be valid ISO 8601 date strings',
    });
  }
});

export const updateCalendarEventSchema = z.object({
  title: z.string().optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  calendarId: z.string().optional(),
  description: z.string().optional(),
  location: z.string().optional(),
  attendees: z.array(z.any()).optional(),
  createConference: z.boolean().optional(),
}).superRefine((data, ctx) => {
  if (data.startTime !== undefined) {
    const startMs = Date.parse(data.startTime);
    if (isNaN(startMs)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'startTime must be a valid ISO 8601 date string',
      });
    }
  }
  if (data.endTime !== undefined) {
    const endMs = Date.parse(data.endTime);
    if (isNaN(endMs)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'endTime must be a valid ISO 8601 date string',
      });
    }
  }
});

export const importIcsSchema = z.object({
  calendarId: z.string({
    error: 'calendarId and icsContent are required',
  }).min(1, 'calendarId and icsContent are required'),
  icsContent: z.string({
    error: 'calendarId and icsContent are required',
  }).min(1, 'calendarId and icsContent are required'),
});
export const importCalendarIcsSchema = importIcsSchema;

export const createCalendarConnectionSchema = z.object({
  provider: z.enum(['google', 'microsoft', 'apple', 'mock', 'ical']).optional().default('mock'),
  email: z.string().optional(),
  accountEmail: z.string().optional(),
  id: z.string().optional(),
  accessToken: z.string().optional(),
  refreshToken: z.string().optional(),
  expiresAt: z.union([z.number(), z.string().transform(Number)]).optional(),
  scopes: z.array(z.string()).optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const createCalendarActionItemSchema = z.object({
  task: z.string().optional(),
  title: z.string().optional(),
  assigneeEmail: z.string().optional(),
  assigneeName: z.string().optional(),
  dueDate: z.string().optional(),
}).refine((data) => {
  const t = (data.task || data.title || '').trim();
  return t.length > 0;
}, {
  message: 'Action item task title cannot be empty',
}).transform((data) => ({
  task: (data.task || data.title || '').trim(),
  assigneeEmail: data.assigneeEmail,
  assigneeName: data.assigneeName,
  dueDate: data.dueDate,
}));

export const patchCalendarActionItemSchema = z.object({
  isCompleted: z.boolean().optional(),
  completed: z.boolean().optional(),
}).transform((data) => {
  const isCompleted = data.isCompleted !== undefined ? data.isCompleted : (data.completed !== undefined ? data.completed : undefined);
  return { isCompleted };
});

export const calendarActionItemSchema = z.object({
  task: z.string().optional(),
  title: z.string().optional(),
  assigneeEmail: z.string().optional(),
  assigneeName: z.string().optional(),
  dueDate: z.string().optional(),
  isCompleted: z.boolean().optional(),
  completed: z.boolean().optional(),
});

export const availabilityQuerySchema = z.object({
  calendarIds: z.array(z.string()).optional(),
  startRange: z.string({
    error: 'startRange is required',
  }).min(1, 'startRange is required'),
  endRange: z.string({
    error: 'endRange is required',
  }).min(1, 'endRange is required'),
  slotDurationMinutes: z.number().optional(),
  workingHours: z.object({
    start: z.string(),
    end: z.string(),
  }).optional(),
  timeZone: z.string().optional(),
}).superRefine((data, ctx) => {
  const startMs = Date.parse(data.startRange);
  const endMs = Date.parse(data.endRange);
  if (isNaN(startMs) || isNaN(endMs)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'startRange and endRange must be valid ISO 8601 date strings',
    });
  }
});

export const createMeetingAgendaSchema = z.object({
  title: z.string({ error: 'title is required' }).min(1, 'title is required'),
  meetingType: z.enum(['l10', 'level_10', 'one_on_one', 'standup', 'quarterly_pulsing'] as const, {
    error: 'meetingType is required',
  }),
  eventId: z.string().optional(),
  customSections: z.array(z.object({
    title: z.string(),
    allocatedMinutes: z.number(),
  })).optional(),
});

export const meetingRatingSchema = z.object({
  attendeeEmail: z.string({ error: 'attendeeEmail is required' }).min(1, 'attendeeEmail is required'),
  attendeeName: z.string().optional(),
  score: z.number({ error: 'score is required' }),
  feedback: z.string().optional(),
});
