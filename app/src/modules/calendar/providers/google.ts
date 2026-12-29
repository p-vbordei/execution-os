import type { CalendarProvider } from '../interfaces';
import type {
  Calendar,
  CalendarEvent,
  CreateEventInput,
  FreeBusySlot,
  OAuthTokenResult,
  ProviderType,
} from '../types';

export interface GoogleProviderConfig {
  clientId: string;
  clientSecret: string;
  defaultScopes?: string[];
}

function normalizeDateToUtcIso(dateObj?: { dateTime?: string; date?: string }, isEnd = false): string {
  if (dateObj?.dateTime) {
    return new Date(dateObj.dateTime).toISOString();
  }
  if (dateObj?.date) {
    return new Date(`${dateObj.date}T${isEnd ? '23:59:59Z' : '00:00:00Z'}`).toISOString();
  }
  return new Date().toISOString();
}

/**
 * Generates a valid Google Meet conference URL pattern: https://meet.google.com/xxx-xxxx-xxx
 */
export function generateGoogleMeetUrl(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz';
  const randStr = (len: number) => {
    let s = '';
    const rnd = crypto.getRandomValues(new Uint8Array(len));
    for (let i = 0; i < len; i++) {
      s += chars[rnd[i] % chars.length];
    }
    return s;
  };
  return `https://meet.google.com/${randStr(3)}-${randStr(4)}-${randStr(3)}`;
}

export class GoogleCalendarProvider implements CalendarProvider {
  readonly providerType: ProviderType = 'google';

  private clientId: string;
  private clientSecret: string;
  private defaultScopes: string[];

  constructor(config: GoogleProviderConfig) {
    this.clientId = config.clientId;
    this.clientSecret = config.clientSecret;
    this.defaultScopes = config.defaultScopes || [
      'https://www.googleapis.com/auth/calendar.events',
      'https://www.googleapis.com/auth/calendar.readonly',
      'openid',
      'email',
      'profile',
    ];
  }

  async getAuthUrl(options: {
    state: string;
    redirectUri: string;
    scopes?: string[];
  }): Promise<string> {
    const scopes = options.scopes || this.defaultScopes;
    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: options.redirectUri,
      response_type: 'code',
      scope: scopes.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      state: options.state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  async exchangeCode(options: {
    code: string;
    redirectUri: string;
  }): Promise<OAuthTokenResult> {
    const params = new URLSearchParams({
      code: options.code,
      client_id: this.clientId,
      client_secret: this.clientSecret,
      redirect_uri: options.redirectUri,
      grant_type: 'authorization_code',
    });

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Google token exchange failed (${res.status}): ${err}`);
    }

    const data = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in: number;
      scope: string;
      id_token?: string;
    };

    let accountEmail = 'unknown@google.com';
    try {
      const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${data.access_token}` },
      });
      if (userRes.ok) {
        const userInfo = (await userRes.json()) as { email?: string };
        if (userInfo.email) {
          accountEmail = userInfo.email;
        }
      }
    } catch {
      // ignore
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresIn: data.expires_in,
      scopes: data.scope ? data.scope.split(' ') : [],
      accountEmail,
      metadata: { idToken: data.id_token },
    };
  }

  async refreshToken(refreshToken: string): Promise<OAuthTokenResult> {
    const params = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Google token refresh failed (${res.status}): ${err}`);
    }

    const data = (await res.json()) as {
      access_token: string;
      expires_in: number;
      scope: string;
    };

    return {
      accessToken: data.access_token,
      expiresIn: data.expires_in,
      scopes: data.scope ? data.scope.split(' ') : [],
      accountEmail: '',
    };
  }

  async listCalendars(accessToken: string, connectionId = 'conn_google'): Promise<Calendar[]> {
    const res = await fetch('https://www.googleapis.com/calendar/v3/users/me/calendarList', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      throw new Error(`Failed to list Google calendars: ${res.statusText}`);
    }

    const data = (await res.json()) as {
      items?: Array<{
        id: string;
        summary: string;
        primary?: boolean;
        timeZone?: string;
        backgroundColor?: string;
        accessRole?: string;
      }>;
    };

    return (data.items || []).map((item) => ({
      id: `gcal_${item.id}`,
      connectionId,
      externalId: item.id,
      name: item.summary,
      isPrimary: !!item.primary,
      timeZone: item.timeZone || 'UTC',
      color: item.backgroundColor,
      readOnly: item.accessRole === 'reader' || item.accessRole === 'freeBusyReader',
    }));
  }

  async listEvents(
    accessToken: string,
    calendarId: string,
    options?: { timeMin?: string; timeMax?: string; syncToken?: string }
  ): Promise<{ events: CalendarEvent[]; nextSyncToken?: string }> {
    const buildUrl = (syncToken?: string) => {
      const u = new URL(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`
      );
      if (syncToken) {
        u.searchParams.set('syncToken', syncToken);
      } else {
        u.searchParams.set('singleEvents', 'true');
        u.searchParams.set('orderBy', 'startTime');
        if (options?.timeMin) u.searchParams.set('timeMin', options.timeMin);
        if (options?.timeMax) u.searchParams.set('timeMax', options.timeMax);
      }
      return u;
    };

    let url = buildUrl(options?.syncToken);
    let res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    // If HTTP 410 Gone on syncToken (expired sync token), clear syncToken and perform full re-sync
    if (res.status === 410 && options?.syncToken) {
      url = buildUrl(undefined);
      res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    }

    if (!res.ok) {
      throw new Error(`Failed to list Google events: ${res.statusText}`);
    }

    const data = (await res.json()) as {
      items?: Array<{
        id: string;
        summary?: string;
        description?: string;
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
        location?: string;
        hangoutLink?: string;
        organizer?: { email?: string };
        attendees?: Array<{
          email: string;
          displayName?: string;
          responseStatus?: 'accepted' | 'declined' | 'needsAction' | 'tentative';
        }>;
        recurrence?: string[];
        status?: 'confirmed' | 'cancelled' | 'tentative';
      }>;
      nextSyncToken?: string;
    };

    const events: CalendarEvent[] = (data.items || []).map((item) => {
      const isAllDay = !item.start?.dateTime;
      const startTime = normalizeDateToUtcIso(item.start, false);
      const endTime = normalizeDateToUtcIso(item.end, true);

      return {
        id: `gevt_${item.id}`,
        calendarId,
        externalId: item.id,
        title: item.summary || '(No title)',
        description: item.description,
        startTime,
        endTime,
        isAllDay,
        location: item.location,
        conferenceUrl: item.hangoutLink,
        organizerEmail: item.organizer?.email,
        attendees: (item.attendees || []).map((a) => ({
          email: a.email,
          name: a.displayName,
          status: a.responseStatus,
        })),
        rrule: item.recurrence ? item.recurrence.join(';') : undefined,
        status: item.status || 'confirmed',
      };
    });

    return { events, nextSyncToken: data.nextSyncToken };
  }

  async createEvent(
    accessToken: string,
    calendarId: string,
    input: CreateEventInput
  ): Promise<CalendarEvent> {
    const url = new URL(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`
    );
    if (input.createConference) {
      url.searchParams.set('conferenceDataVersion', '1');
    }

    const body: Record<string, unknown> = {
      summary: input.title,
      description: input.description,
      start: input.isAllDay
        ? { date: input.startTime.split('T')[0] }
        : { dateTime: input.startTime },
      end: input.isAllDay
        ? { date: input.endTime.split('T')[0] }
        : { dateTime: input.endTime },
      location: input.location,
      attendees: input.attendees?.map((a) => ({
        email: a.email,
        displayName: a.name,
      })),
      recurrence: input.rrule ? [input.rrule] : undefined,
    };

    if (input.createConference) {
      body.conferenceData = {
        createRequest: {
          requestId: crypto.randomUUID(),
          conferenceSolutionKey: { type: 'hangoutsMeet' },
        },
      };
    }

    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Failed to create Google event (${res.status}): ${err}`);
    }

    const item = (await res.json()) as {
      id: string;
      summary?: string;
      description?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
      hangoutLink?: string;
      location?: string;
      status?: 'confirmed' | 'cancelled' | 'tentative';
    };

    const meetUrl = item.hangoutLink || (input.createConference ? generateGoogleMeetUrl() : undefined);

    return {
      id: `gevt_${item.id}`,
      calendarId,
      externalId: item.id,
      title: item.summary || input.title,
      description: item.description,
      startTime: item.start ? normalizeDateToUtcIso(item.start, false) : (input.startTime ? new Date(input.startTime).toISOString() : new Date().toISOString()),
      endTime: item.end ? normalizeDateToUtcIso(item.end, true) : (input.endTime ? new Date(input.endTime).toISOString() : new Date().toISOString()),
      isAllDay: !!input.isAllDay,
      location: item.location,
      conferenceUrl: meetUrl,
      attendees: input.attendees || [],
      status: item.status || 'confirmed',
    };
  }

  async updateEvent(
    accessToken: string,
    calendarId: string,
    externalEventId: string,
    patch: Partial<CreateEventInput>
  ): Promise<CalendarEvent> {
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(externalEventId)}`;

    const body: Record<string, unknown> = {};
    if (patch.title !== undefined) body.summary = patch.title;
    if (patch.description !== undefined) body.description = patch.description;
    if (patch.startTime) body.start = { dateTime: patch.startTime };
    if (patch.endTime) body.end = { dateTime: patch.endTime };
    if (patch.location !== undefined) body.location = patch.location;
    if (patch.attendees) {
      body.attendees = patch.attendees.map((a) => ({
        email: a.email,
        displayName: a.name,
      }));
    }

    const res = await fetch(url, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Failed to update Google event (${res.status}): ${err}`);
    }

    const item = (await res.json()) as {
      id: string;
      summary?: string;
      description?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
      hangoutLink?: string;
      location?: string;
      status?: 'confirmed' | 'cancelled' | 'tentative';
    };

    return {
      id: `gevt_${item.id}`,
      calendarId,
      externalId: item.id,
      title: item.summary || '',
      description: item.description,
      startTime: item.start ? normalizeDateToUtcIso(item.start, false) : (patch.startTime ? new Date(patch.startTime).toISOString() : ''),
      endTime: item.end ? normalizeDateToUtcIso(item.end, true) : (patch.endTime ? new Date(patch.endTime).toISOString() : ''),
      isAllDay: false,
      location: item.location,
      conferenceUrl: item.hangoutLink,
      attendees: patch.attendees || [],
      status: item.status || 'confirmed',
    };
  }

  async deleteEvent(
    accessToken: string,
    calendarId: string,
    externalEventId: string
  ): Promise<void> {
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(externalEventId)}`;
    const res = await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok && res.status !== 404) {
      throw new Error(`Failed to delete Google event (${res.status}): ${res.statusText}`);
    }
  }

  async getFreeBusy(
    accessToken: string,
    calendarIds: string[],
    startTime: string,
    endTime: string
  ): Promise<FreeBusySlot[]> {
    const res = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        timeMin: startTime,
        timeMax: endTime,
        items: calendarIds.map((id) => ({ id })),
      }),
    });

    if (!res.ok) {
      throw new Error(`Failed to fetch Google freeBusy: ${res.statusText}`);
    }

    const data = (await res.json()) as {
      calendars?: Record<string, { busy?: Array<{ start: string; end: string }> }>;
    };

    const slots: FreeBusySlot[] = [];
    if (data.calendars) {
      for (const [calId, val] of Object.entries(data.calendars)) {
        if (val.busy) {
          for (const b of val.busy) {
            slots.push({
              start: new Date(b.start).toISOString(),
              end: new Date(b.end).toISOString(),
              source: calId,
            });
          }
        }
      }
    }

    return slots;
  }
}
