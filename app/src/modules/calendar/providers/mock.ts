import type { CalendarProvider } from '../interfaces';
import type {
  Calendar,
  CalendarEvent,
  CreateEventInput,
  FreeBusySlot,
  OAuthTokenResult,
  ProviderType,
} from '../types';

export class MockCalendarProvider implements CalendarProvider {
  readonly providerType: ProviderType = 'mock';

  private calendars: Map<string, Calendar[]> = new Map();
  private events: Map<string, CalendarEvent[]> = new Map();

  constructor() {
    // Seed with a default mock primary calendar
    const defaultCal: Calendar = {
      id: 'mock-primary-cal',
      connectionId: 'conn_mock_1',
      externalId: 'mock-primary@pmtool.internal',
      name: 'Work Calendar (Mock)',
      isPrimary: true,
      timeZone: 'UTC',
      color: '#f59e0b',
      readOnly: false,
    };
    this.calendars.set('conn_mock_1', [defaultCal]);
    this.calendars.set('mock-conn-1', [defaultCal]);
    this.events.set('mock-primary-cal', []);
  }

  async getAuthUrl(options: { state: string; redirectUri: string }): Promise<string> {
    const url = new URL(options.redirectUri);
    url.searchParams.set('code', 'mock_auth_code_xyz123');
    url.searchParams.set('state', options.state);
    return url.toString();
  }

  async exchangeCode(options: { code: string; redirectUri: string }): Promise<OAuthTokenResult> {
    return {
      accessToken: `mock_access_token_${Date.now()}`,
      refreshToken: `mock_refresh_token_${Date.now()}`,
      expiresIn: 3600,
      scopes: ['https://www.googleapis.com/auth/calendar', 'Calendars.ReadWrite'],
      accountEmail: 'mock.user@pmtool.internal',
      metadata: { mockUser: true, provider: 'mock' },
    };
  }

  async refreshToken(refreshToken: string): Promise<OAuthTokenResult> {
    return {
      accessToken: `mock_refreshed_token_${Date.now()}`,
      refreshToken,
      expiresIn: 3600,
      scopes: ['https://www.googleapis.com/auth/calendar', 'Calendars.ReadWrite'],
      accountEmail: 'mock.user@pmtool.internal',
    };
  }

  async listCalendars(accessToken: string, connectionId = 'conn_mock_1'): Promise<Calendar[]> {
    const existing = this.calendars.get(connectionId);
    if (existing && existing.length > 0) return existing;

    const defaultList: Calendar[] = [
      {
        id: `cal_${connectionId}_primary`,
        connectionId,
        externalId: 'mock.user@pmtool.internal',
        name: 'Primary Calendar',
        isPrimary: true,
        timeZone: 'UTC',
        color: '#f59e0b',
        readOnly: false,
      },
    ];
    this.calendars.set(connectionId, defaultList);
    return defaultList;
  }

  async listEvents(
    accessToken: string,
    calendarId: string,
    options?: { timeMin?: string; timeMax?: string; syncToken?: string }
  ): Promise<{ events: CalendarEvent[]; nextSyncToken?: string }> {
    let list = this.events.get(calendarId) || [];

    if (options?.timeMin) {
      const min = new Date(options.timeMin).getTime();
      list = list.filter((e) => new Date(e.endTime).getTime() >= min);
    }
    if (options?.timeMax) {
      const max = new Date(options.timeMax).getTime();
      list = list.filter((e) => new Date(e.startTime).getTime() <= max);
    }

    return {
      events: [...list],
      nextSyncToken: `mock_sync_${Date.now()}`,
    };
  }

  async createEvent(
    accessToken: string,
    calendarId: string,
    input: CreateEventInput
  ): Promise<CalendarEvent> {
    const id = `mock_evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const event: CalendarEvent = {
      id,
      calendarId,
      externalId: `ext_${id}`,
      title: input.title,
      description: input.description,
      startTime: input.startTime,
      endTime: input.endTime,
      isAllDay: !!input.isAllDay,
      location: input.location,
      conferenceUrl: input.createConference ? `https://meet.google.com/mock-${id}` : undefined,
      attendees: input.attendees || [],
      rrule: input.rrule,
      status: 'confirmed',
    };

    const current = this.events.get(calendarId) || [];
    current.push(event);
    this.events.set(calendarId, current);

    return event;
  }

  async updateEvent(
    accessToken: string,
    calendarId: string,
    externalEventId: string,
    patch: Partial<CreateEventInput>
  ): Promise<CalendarEvent> {
    const list = this.events.get(calendarId) || [];
    const index = list.findIndex((e) => e.externalId === externalEventId || e.id === externalEventId);
    if (index === -1) {
      throw new Error(`Event ${externalEventId} not found in calendar ${calendarId}`);
    }

    const existing = list[index];
    const updated: CalendarEvent = {
      ...existing,
      title: patch.title ?? existing.title,
      description: patch.description ?? existing.description,
      startTime: patch.startTime ?? existing.startTime,
      endTime: patch.endTime ?? existing.endTime,
      location: patch.location ?? existing.location,
      attendees: patch.attendees ?? existing.attendees,
      rrule: patch.rrule ?? existing.rrule,
    };

    list[index] = updated;
    this.events.set(calendarId, list);
    return updated;
  }

  async deleteEvent(
    accessToken: string,
    calendarId: string,
    externalEventId: string
  ): Promise<void> {
    const list = this.events.get(calendarId) || [];
    const filtered = list.filter((e) => e.externalId !== externalEventId && e.id !== externalEventId);
    this.events.set(calendarId, filtered);
  }

  async getFreeBusy(
    accessToken: string,
    calendarIds: string[],
    startTime: string,
    endTime: string
  ): Promise<FreeBusySlot[]> {
    const startMs = new Date(startTime).getTime();
    const endMs = new Date(endTime).getTime();
    const busySlots: FreeBusySlot[] = [];

    for (const calId of calendarIds) {
      const list = this.events.get(calId) || [];
      for (const ev of list) {
        const evStart = new Date(ev.startTime).getTime();
        const evEnd = new Date(ev.endTime).getTime();
        if (evEnd > startMs && evStart < endMs && ev.status !== 'cancelled') {
          busySlots.push({
            start: ev.startTime,
            end: ev.endTime,
            source: calId,
          });
        }
      }
    }

    return busySlots;
  }
}
