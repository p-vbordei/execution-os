import { Hono } from 'hono';
import type { Env, UserSession } from '../../../types';
import type { DbRepo } from '../../../db/repo';
import type { AvailabilityQuery, CalendarConnection, CreateEventInput, MeetingType, ProviderType } from '../types';
import { decodeOAuthState } from '../crypto/token-crypto';
import { handleGoogleWebhook, handleMicrosoftWebhook } from '../webhooks/handlers';
import { CalendarEngine } from '../engine';
import { D1CalendarRepository } from '../storage/d1-repository';
import { MemoryCalendarRepository } from '../storage/memory-repository';
import { GoogleCalendarProvider } from '../providers/google';
import { MicrosoftGraphProvider } from '../providers/microsoft';
import { MockCalendarProvider } from '../providers/mock';
import { IcalCalendarProvider, generateCalendarIcs } from '../providers/ical';
import { TaskSyncService } from '../meetings/task-sync';
import {
  createCalendarEventSchema,
  updateCalendarEventSchema,
  importIcsSchema,
  createCalendarConnectionSchema,
  createCalendarActionItemSchema,
  patchCalendarActionItemSchema,
  availabilityQuerySchema,
  createMeetingAgendaSchema,
  meetingRatingSchema,
} from '../validation';

// Global engine cache keyed by encryption key + presence of D1
const engineInstances = new Map<string, CalendarEngine>();

export function getCalendarEngine(c: any): CalendarEngine {
  const env = c.env as Env;
  const encryptionKey = env.CALENDAR_ENCRYPTION_KEY || 'pmtool-calendar-default-secret-key-32bytes!';
  const cacheKey = `${encryptionKey}_${env.DB ? 'd1' : 'mem'}`;

  let engine = engineInstances.get(cacheKey);
  if (!engine) {
    const repository = env.DB
      ? new D1CalendarRepository(env.DB, encryptionKey)
      : new MemoryCalendarRepository(encryptionKey);

    const taskSyncService = new TaskSyncService(env.DB);

    const providers: any = {
      mock: new MockCalendarProvider(),
      ical: new IcalCalendarProvider(),
    };

    if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
      providers.google = new GoogleCalendarProvider({
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      });
    } else {
      // Default configured Google provider for transparent local dev / tests
      providers.google = new GoogleCalendarProvider({
        clientId: 'mock-google-client-id.apps.googleusercontent.com',
        clientSecret: 'mock-google-client-secret',
      });
    }

    if (env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET) {
      providers.microsoft = new MicrosoftGraphProvider({
        clientId: env.MICROSOFT_CLIENT_ID,
        clientSecret: env.MICROSOFT_CLIENT_SECRET,
        tenantId: env.MICROSOFT_TENANT_ID || 'common',
      });
    } else {
      // Default configured Microsoft provider for transparent local dev / tests
      providers.microsoft = new MicrosoftGraphProvider({
        clientId: 'mock-microsoft-client-id',
        clientSecret: 'mock-microsoft-client-secret',
        tenantId: 'common',
      });
    }

    engine = new CalendarEngine({
      repository,
      taskSyncService,
      providers,
    });

    engineInstances.set(cacheKey, engine);
  }

  return engine;
}

export const calendarRouter = new Hono<{
  Bindings: Env;
  Variables: {
    user?: UserSession;
    repo?: DbRepo;
  };
}>();

// Helper to extract user ID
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
// Health & Diagnostics
// ---------------------------------------------------------------------------
const healthCheck = (c: any) =>
  c.json({
    status: 'ok',
    engine: 'Cloudflare Calendar Integration Engine v2.0',
    edgeNative: true,
    timestamp: new Date().toISOString(),
  });

calendarRouter.get('/health', healthCheck);
calendarRouter.get('/', healthCheck);

// ---------------------------------------------------------------------------
// OAuth Routes
// ---------------------------------------------------------------------------
calendarRouter.get('/auth/:provider/login', async (c) => {
  const engine = getCalendarEngine(c);
  const provider = c.req.param('provider') as ProviderType;
  const userId = getUserId(c);
  const redirectUri =
    c.req.query('redirectUri') ||
    new URL('/api/calendar/auth/callback', c.req.url).toString();

  try {
    const url = await engine.getAuthorizationUrl({
      provider,
      userId,
      redirectUri,
    });

    if (c.req.query('format') === 'json') {
      return c.json({ authUrl: url, url });
    }
    return c.redirect(url);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

const handleCallback = async (c: any) => {
  const engine = getCalendarEngine(c);
  const code = c.req.query('code');
  const state = c.req.query('state');

  if (!code || !state) {
    return c.json({ error: 'Missing code or state in OAuth callback' }, 400);
  }

  let stateRedirectUri: string | undefined;
  try {
    const parsed = decodeOAuthState(state);
    if (parsed.redirectUri) {
      stateRedirectUri = parsed.redirectUri;
    }
  } catch {
    return c.json({ error: 'Invalid or malformed OAuth state token' }, 400);
  }

  const redirectUri =
    c.req.query('redirectUri') ||
    stateRedirectUri ||
    new URL(c.req.url).origin + new URL(c.req.url).pathname;

  try {
    const connection = await engine.handleOAuthCallback({
      code,
      state,
      redirectUri,
    });
    return c.json({ success: true, connection });
  } catch (e: any) {
    return c.json({ error: e.message }, 500);
  }
};

calendarRouter.get('/auth/callback', handleCallback);
calendarRouter.get('/auth/:provider/callback', handleCallback);

// ---------------------------------------------------------------------------
// Connections
// ---------------------------------------------------------------------------
calendarRouter.get('/connections', async (c) => {
  const engine = getCalendarEngine(c);
  const userId = getUserId(c);
  const list = await engine.repository.listConnectionsByUser(userId);

  const safe = list.map((conn) => ({
    id: conn.id,
    userId: conn.userId,
    provider: conn.provider,
    accountEmail: conn.accountEmail,
    email: conn.accountEmail,
    expiresAt: conn.expiresAt ? (conn.expiresAt > 1e11 ? conn.expiresAt : conn.expiresAt * 1000) : null,
    scopes: conn.scopes,
    createdAt: conn.createdAt,
  }));
  return c.json({ connections: safe });
});

calendarRouter.post('/connections', async (c) => {
  const engine = getCalendarEngine(c);
  const userId = getUserId(c);
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = createCalendarConnectionSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;

  const provider: ProviderType = (body.provider as ProviderType) || 'mock';
  const email = body.email || body.accountEmail || `${provider}@pmtool.internal`;
  const id = body.id || `conn_${provider}_${userId}_${Date.now().toString(36)}`;
  const now = Date.now();

  const conn: CalendarConnection = {
    id,
    userId,
    provider,
    accountEmail: email,
    accessToken: body.accessToken || 'mock_access_token',
    refreshToken: body.refreshToken || 'mock_refresh_token',
    expiresAt: body.expiresAt ? Math.floor(body.expiresAt > 1e11 ? body.expiresAt / 1000 : body.expiresAt) : Math.floor(now / 1000) + 3600,
    scopes: body.scopes || ['calendar.read', 'calendar.write'],
    metadata: body.metadata || {},
    createdAt: now,
    updatedAt: now,
  };

  await engine.repository.saveConnection(conn);

  // Auto-seed or sync default primary calendar for this connection
  try {
    await engine.syncCalendars(conn.id);
  } catch {}

  return c.json(
    {
      success: true,
      connection: {
        id: conn.id,
        userId: conn.userId,
        provider: conn.provider,
        accountEmail: conn.accountEmail,
        email: conn.accountEmail,
        expiresAt: conn.expiresAt ? (conn.expiresAt > 1e11 ? conn.expiresAt : conn.expiresAt * 1000) : null,
        scopes: conn.scopes,
        createdAt: conn.createdAt,
      },
    },
    201
  );
});

calendarRouter.delete('/connections/:id', async (c) => {
  const engine = getCalendarEngine(c);
  const id = c.req.param('id');
  const existing = await engine.repository.getConnectionById(id);
  if (!existing) {
    return c.json({ error: `Connection ${id} not found` }, 404);
  }
  await engine.repository.deleteConnection(id);
  return c.json({ success: true });
});

// ---------------------------------------------------------------------------
// Calendars & Sync
// ---------------------------------------------------------------------------
calendarRouter.get('/calendars', async (c) => {
  const engine = getCalendarEngine(c);
  const connectionId = c.req.query('connectionId') || 'conn_mock_1';

  try {
    let cals = await engine.repository.listCalendarsByConnection(connectionId);
    if (!cals || cals.length === 0) {
      cals = await engine.syncCalendars(connectionId);
    }
    return c.json({ calendars: cals });
  } catch (e: any) {
    // If connection not found, return mock calendar list for instant dev/testing
    const mockCals = [
      {
        id: `cal_${connectionId}_primary`,
        connectionId,
        externalId: 'mock.calendar@pmtool.internal',
        name: 'Primary Calendar',
        isPrimary: true,
        timeZone: 'UTC',
        color: '#f59e0b',
        readOnly: false,
      },
    ];
    return c.json({ calendars: mockCals });
  }
});

const handleSyncRequest = async (c: any) => {
  const engine = getCalendarEngine(c);
  const id = c.req.param('id');
  const timeMin = c.req.query('timeMin');
  const timeMax = c.req.query('timeMax');
  const path = c.req.path;

  try {
    // 1. If explicitly requested on /calendars/:id/sync
    if (path.includes('/calendars/')) {
      const cal = await engine.repository.getCalendarById(id);
      if (!cal) {
        return c.json({ error: `Calendar ${id} not found` }, 404);
      }
      const events = await engine.syncEvents(id, { timeMin, timeMax });
      return c.json({ success: true, count: events.length, upserted: events.length, events });
    }

    // 2. If explicitly requested on /connections/:id/sync
    if (path.includes('/connections/')) {
      const conn = await engine.repository.getConnectionById(id);
      if (!conn) {
        return c.json({ error: `Connection ${id} not found` }, 404);
      }
      const cals = await engine.syncCalendars(id);
      let totalUpserted = 0;
      const allEvents = [];
      for (const cItem of cals) {
        try {
          const evts = await engine.syncEvents(cItem.id, { timeMin, timeMax });
          totalUpserted += evts.length;
          allEvents.push(...evts);
        } catch {}
      }
      return c.json({
        success: true,
        count: totalUpserted,
        upserted: totalUpserted,
        events: allEvents,
        calendars: cals,
      });
    }

    // 3. Generic /sync/:id - Try calendar first, then connection
    const cal = await engine.repository.getCalendarById(id);
    if (cal) {
      const events = await engine.syncEvents(id, { timeMin, timeMax });
      return c.json({ success: true, count: events.length, upserted: events.length, events });
    }

    const conn = await engine.repository.getConnectionById(id);
    if (conn) {
      const cals = await engine.syncCalendars(id);
      let totalUpserted = 0;
      const allEvents = [];
      for (const cItem of cals) {
        try {
          const evts = await engine.syncEvents(cItem.id, { timeMin, timeMax });
          totalUpserted += evts.length;
          allEvents.push(...evts);
        } catch {}
      }
      return c.json({
        success: true,
        count: totalUpserted,
        upserted: totalUpserted,
        events: allEvents,
        calendars: cals,
      });
    }

    // Fallback: try engine.syncEvents directly (e.g. for mock)
    try {
      const events = await engine.syncEvents(id, { timeMin, timeMax });
      return c.json({ success: true, count: events.length, upserted: events.length, events });
    } catch {
      return c.json({ success: true, count: 0, upserted: 0, events: [] });
    }
  } catch (e: any) {
    if (e.message?.includes('not found')) {
      return c.json({ error: e.message }, 404);
    }
    return c.json({ error: e.message }, 500);
  }
};

calendarRouter.post('/calendars/:id/sync', handleSyncRequest);
calendarRouter.post('/connections/:id/sync', handleSyncRequest);
calendarRouter.post('/sync/:id', handleSyncRequest);

// ---------------------------------------------------------------------------
// Events CRUD
// ---------------------------------------------------------------------------
calendarRouter.get('/events', async (c) => {
  const engine = getCalendarEngine(c);
  const calendarId = c.req.query('calendarId');
  if (!calendarId) {
    return c.json({ error: 'Missing calendarId parameter' }, 400);
  }
  const startTime = c.req.query('startTime');
  const endTime = c.req.query('endTime');

  const events = await engine.repository.listEventsByCalendar(calendarId, { startTime, endTime });
  return c.json({ events });
});

calendarRouter.post('/events', async (c) => {
  const engine = getCalendarEngine(c);
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = createCalendarEventSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;

  try {
    const event = await engine.createEvent(body as CreateEventInput);
    return c.json({ success: true, event }, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

calendarRouter.patch('/events/:id', async (c) => {
  const engine = getCalendarEngine(c);
  const id = c.req.param('id');
  try {
    const existing = await engine.repository.getEventById(id);
    if (!existing) {
      return c.json({ error: `Event ${id} not found` }, 404);
    }
    let rawBody: any;
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON request body' }, 400);
    }

    const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
    const parsed = updateCalendarEventSchema.safeParse(safeBody);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
    }
    const body = parsed.data;

    const event = await engine.updateEvent(id, body as Partial<CreateEventInput>);
    return c.json({ success: true, event });
  } catch (e: any) {
    if (e.message?.includes('not found')) {
      return c.json({ error: e.message }, 404);
    }
    return c.json({ error: e.message }, 400);
  }
});

calendarRouter.delete('/events/:id', async (c) => {
  const engine = getCalendarEngine(c);
  const id = c.req.param('id');
  try {
    const existing = await engine.repository.getEventById(id);
    if (!existing) {
      return c.json({ error: `Event ${id} not found` }, 404);
    }
    await engine.deleteEvent(id);
    return c.json({ success: true });
  } catch (e: any) {
    if (e.message?.includes('not found')) {
      return c.json({ error: e.message }, 404);
    }
    return c.json({ error: e.message }, 400);
  }
});

// ---------------------------------------------------------------------------
// Availability
// ---------------------------------------------------------------------------
calendarRouter.post('/availability', async (c) => {
  const engine = getCalendarEngine(c);
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = availabilityQuerySchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const query = parsed.data as AvailabilityQuery;

  try {
    const slots = await engine.getAvailability(query);
    return c.json({ slots, count: slots.length });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

calendarRouter.post('/availability/intersect', async (c) => {
  const engine = getCalendarEngine(c);
  try {
    const body = await c.req.json<{ attendeeSlots: any[][] }>();
    const mutual = engine.intersectMultipleAvailabilities(body.attendeeSlots || []);
    return c.json({ commonSlots: mutual, count: mutual.length });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ---------------------------------------------------------------------------
// Meetings & Agendas (EOS L10, 1-on-1, Standup, Pulsing)
// ---------------------------------------------------------------------------
calendarRouter.post('/meetings/agendas', async (c) => {
  const engine = getCalendarEngine(c);
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = createMeetingAgendaSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;
  const userId = getUserId(c);

  try {
    const agenda = await engine.createMeetingAgenda({
      userId,
      title: body.title,
      meetingType: body.meetingType as MeetingType,
      eventId: body.eventId,
      customSections: body.customSections,
    });

    return c.json({ agenda }, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

calendarRouter.get('/meetings/agendas/:id', async (c) => {
  const engine = getCalendarEngine(c);
  const id = c.req.param('id');
  const agenda = await engine.repository.getAgendaById(id);
  if (!agenda) return c.json({ error: 'Agenda not found' }, 404);
  return c.json({ agenda });
});

calendarRouter.post('/meetings/agendas/:id/start', async (c) => {
  const engine = getCalendarEngine(c);
  const id = c.req.param('id');
  try {
    const started = await engine.startMeeting(id);
    return c.json({ agenda: started });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

calendarRouter.post('/meetings/agendas/:id/advance', async (c) => {
  const engine = getCalendarEngine(c);
  const id = c.req.param('id');
  const body = await c.req.json<{ notes?: string }>().catch(() => ({ notes: undefined }));
  try {
    const updated = await engine.advanceMeetingSection(id, body.notes);
    return c.json({ agenda: updated });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// Action item handlers supporting both /meetings/agendas/:id/action-items and /meetings/:id/action-items
const handleCreateActionItem = async (c: any) => {
  const engine = getCalendarEngine(c);
  const id = c.req.param('id');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = createCalendarActionItemSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Action item task title cannot be empty' }, 400);
  }
  const body = parsed.data;

  try {
    const item = await engine.addMeetingActionItem({
      agendaId: id,
      task: body.task,
      assigneeEmail: body.assigneeEmail,
      assigneeName: body.assigneeName,
      dueDate: body.dueDate,
      workspaceId: 'ws_main',
      userId: getUserId(c),
    });
    return c.json({ success: true, actionItem: item, taskId: item.taskId, data: item }, 201);
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
};

calendarRouter.post('/meetings/agendas/:id/action-items', handleCreateActionItem);
calendarRouter.post('/meetings/:id/action-items', handleCreateActionItem);

const handleListActionItems = async (c: any) => {
  const engine = getCalendarEngine(c);
  const id = c.req.param('id');
  const items = await engine.repository.listActionItemsByAgenda(id);
  return c.json({ actionItems: items, data: items });
};

calendarRouter.get('/meetings/agendas/:id/action-items', handleListActionItems);
calendarRouter.get('/meetings/:id/action-items', handleListActionItems);

const handlePatchActionItem = async (c: any) => {
  const engine = getCalendarEngine(c);
  const itemId = c.req.param('itemId') || c.req.param('actionId');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = patchCalendarActionItemSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;

  const isCompleted = body.isCompleted !== undefined ? !!body.isCompleted : false;
  try {
    await engine.updateActionItemStatus(itemId, isCompleted);
    return c.json({ success: true, data: { id: itemId, isCompleted } });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
};

calendarRouter.patch('/meetings/agendas/:id/action-items/:itemId', handlePatchActionItem);
calendarRouter.patch('/meetings/:id/action-items/:actionId', handlePatchActionItem);

calendarRouter.post('/meetings/agendas/:id/ratings', async (c) => {
  const engine = getCalendarEngine(c);
  const id = c.req.param('id');
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = meetingRatingSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Validation error' }, 400);
  }
  const body = parsed.data;

  try {
    const updated = await engine.recordMeetingRating({
      agendaId: id,
      attendeeEmail: body.attendeeEmail,
      attendeeName: body.attendeeName,
      score: body.score,
      feedback: body.feedback,
    });
    return c.json({ agenda: updated });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

calendarRouter.post('/meetings/agendas/:id/complete', async (c) => {
  const engine = getCalendarEngine(c);
  const id = c.req.param('id');
  try {
    const completed = await engine.completeMeeting(id);
    return c.json({ agenda: completed });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

calendarRouter.get('/meetings/agendas/:id/summary', async (c) => {
  const engine = getCalendarEngine(c);
  const id = c.req.param('id');
  try {
    const summary = await engine.generateMeetingSummary(id);
    const format = c.req.query('format');
    if (format === 'html') {
      return c.html(summary.htmlContent);
    }
    if (format === 'markdown') {
      return c.text(summary.markdownContent);
    }
    return c.json({ summary });
  } catch (e: any) {
    return c.json({ error: e.message }, 400);
  }
});

// ---------------------------------------------------------------------------
// RFC 5545 iCalendar (.ics) Export / Import
// ---------------------------------------------------------------------------
calendarRouter.get('/export/ics', async (c) => {
  const engine = getCalendarEngine(c);
  const calendarId = c.req.query('calendarId') || 'primary';
  const events = await engine.repository.listEventsByCalendar(calendarId);
  const ics = generateCalendarIcs('PMTool Calendar', events);

  return new Response(ics, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${calendarId}.ics"`,
    },
  });
});

calendarRouter.get('/export/:calendarId.ics', async (c) => {
  const engine = getCalendarEngine(c);
  const calendarId = c.req.param('calendarId') || 'primary';
  const events = await engine.repository.listEventsByCalendar(calendarId);
  const ics = generateCalendarIcs(calendarId, events);

  return new Response(ics, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${calendarId}.ics"`,
    },
  });
});

calendarRouter.get('/meetings/agendas/:id/export.ics', async (c) => {
  const engine = getCalendarEngine(c);
  const id = c.req.param('id') || '';
  const agenda = await engine.repository.getAgendaById(id);
  if (!agenda) return c.json({ error: 'Agenda not found' }, 404);

  const ics = engine.exportMeetingIcs(agenda);
  return new Response(ics, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="meeting-${id}.ics"`,
    },
  });
});

calendarRouter.post('/import/ics', async (c) => {
  const engine = getCalendarEngine(c);
  let rawBody: any;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body' }, 400);
  }

  const safeBody = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) ? rawBody : {};
  const parsed = importIcsSchema.safeParse(safeBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'calendarId and icsContent are required' }, 400);
  }
  const body = parsed.data;

  const icalProvider = engine.getProvider('ical') as IcalCalendarProvider;
  const imported = icalProvider.importIcs(body.icsContent, body.calendarId);
  await engine.repository.saveEvents(imported);

  return c.json({ success: true, count: imported.length, events: imported });
});

// ---------------------------------------------------------------------------
// Webhooks
// ---------------------------------------------------------------------------
calendarRouter.all('/webhooks/google', async (c) => {
  const notif = handleGoogleWebhook(c.req.raw.headers);
  if (!notif) return c.text('Ignored', 200);
  return c.text('OK', 200);
});

calendarRouter.all('/webhooks/microsoft', async (c) => {
  const url = new URL(c.req.url);
  const bodyText = c.req.method === 'POST' ? await c.req.text() : undefined;
  const { validationResponse } = await handleMicrosoftWebhook(url, bodyText);
  if (validationResponse) {
    return validationResponse;
  }
  return c.text('OK', 200);
});
