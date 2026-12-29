import type { CalendarProvider } from '../interfaces';
import type {
  Calendar,
  CalendarEvent,
  CreateEventInput,
  FreeBusySlot,
  OAuthTokenResult,
  ProviderType,
} from '../types';

export interface MicrosoftProviderConfig {
  clientId: string;
  clientSecret: string;
  tenantId?: string; // defaults to 'common'
  defaultScopes?: string[];
}

/**
 * Generates a valid Microsoft Teams meeting URL structure:
 * https://teams.microsoft.com/l/meetup-join/19%3ameeting_...%40thread.v2/0
 */
export function generateTeamsMeetingUrl(): string {
  const meetingId = crypto.randomUUID().replace(/-/g, '');
  return `https://teams.microsoft.com/l/meetup-join/19%3ameeting_${meetingId}%40thread.v2/0`;
}

export class MicrosoftGraphProvider implements CalendarProvider {
  readonly providerType: ProviderType = 'microsoft';

  private clientId: string;
  private clientSecret: string;
  private tenantId: string;
  private defaultScopes: string[];

  constructor(config: MicrosoftProviderConfig) {
    this.clientId = config.clientId;
    this.clientSecret = config.clientSecret;
    this.tenantId = config.tenantId || 'common';
    this.defaultScopes = config.defaultScopes || [
      'Calendars.ReadWrite',
      'offline_access',
      'User.Read',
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
      response_type: 'code',
      redirect_uri: options.redirectUri,
      response_mode: 'query',
      scope: scopes.join(' '),
      state: options.state,
    });
    return `https://login.microsoftonline.com/${this.tenantId}/oauth2/v2.0/authorize?${params.toString()}`;
  }

  async exchangeCode(options: {
    code: string;
    redirectUri: string;
  }): Promise<OAuthTokenResult> {
    const params = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      code: options.code,
      redirect_uri: options.redirectUri,
      grant_type: 'authorization_code',
    });

    const res = await fetch(`https://login.microsoftonline.com/${this.tenantId}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Microsoft token exchange failed (${res.status}): ${err}`);
    }

    const data = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in: number;
      scope?: string;
    };

    let accountEmail = 'unknown@outlook.com';
    try {
      const userRes = await fetch('https://graph.microsoft.com/v1.0/me', {
        headers: { Authorization: `Bearer ${data.access_token}` },
      });
      if (userRes.ok) {
        const userInfo = (await userRes.json()) as { mail?: string; userPrincipalName?: string };
        accountEmail = userInfo.mail || userInfo.userPrincipalName || accountEmail;
      }
    } catch {
      // ignore
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresIn: data.expires_in,
      scopes: data.scope ? data.scope.split(' ') : this.defaultScopes,
      accountEmail,
    };
  }

  async refreshToken(refreshToken: string): Promise<OAuthTokenResult> {
    const params = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });

    const res = await fetch(`https://login.microsoftonline.com/${this.tenantId}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Microsoft token refresh failed (${res.status}): ${err}`);
    }

    const data = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in: number;
      scope?: string;
    };

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      expiresIn: data.expires_in,
      scopes: data.scope ? data.scope.split(' ') : this.defaultScopes,
      accountEmail: '',
    };
  }

  async listCalendars(accessToken: string, connectionId = ''): Promise<Calendar[]> {
    const res = await fetch('https://graph.microsoft.com/v1.0/me/calendars', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      throw new Error(`Failed to list Microsoft calendars: ${res.statusText}`);
    }

    const data = (await res.json()) as {
      value?: Array<{
        id: string;
        name: string;
        isDefaultCalendar?: boolean;
        canEdit?: boolean;
        color?: string;
      }>;
    };

    return (data.value || []).map((c) => ({
      id: `mscal_${c.id}`,
      connectionId,
      externalId: c.id,
      name: c.name,
      isPrimary: !!c.isDefaultCalendar,
      timeZone: 'UTC',
      color: c.color,
      readOnly: c.canEdit === false,
    }));
  }

  async listEvents(
    accessToken: string,
    calendarId: string,
    options?: { timeMin?: string; timeMax?: string; syncToken?: string }
  ): Promise<{ events: CalendarEvent[]; nextSyncToken?: string }> {
    const buildInitialUrl = (syncToken?: string) => {
      if (syncToken) {
        if (syncToken.startsWith('http')) {
          return syncToken;
        }
        return `https://graph.microsoft.com/v1.0/me/calendars/${encodeURIComponent(calendarId)}/calendarView/delta?$deltatoken=${encodeURIComponent(syncToken)}&$top=100`;
      }
      if (options?.timeMin && options?.timeMax) {
        return `https://graph.microsoft.com/v1.0/me/calendars/${encodeURIComponent(calendarId)}/calendarView?startDateTime=${encodeURIComponent(options.timeMin)}&endDateTime=${encodeURIComponent(options.timeMax)}&$top=100`;
      }
      return `https://graph.microsoft.com/v1.0/me/calendars/${encodeURIComponent(calendarId)}/events?$top=100`;
    };

    let initialUrl = buildInitialUrl(options?.syncToken);
    let nextUrl: string | undefined = initialUrl;
    let nextSyncToken: string | undefined;
    const allItems: any[] = [];

    while (nextUrl) {
      let res = await fetch(nextUrl, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Prefer: 'outlook.timezone="UTC"',
        },
      });

      // If HTTP 410 Gone or resyncRequired on syncToken, clear delta token and re-query fresh sync
      if (res.status === 410 && options?.syncToken && nextUrl === initialUrl) {
        initialUrl = buildInitialUrl(undefined);
        nextUrl = initialUrl;
        res = await fetch(nextUrl, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Prefer: 'outlook.timezone="UTC"',
          },
        });
      }

      if (!res.ok) {
        throw new Error(`Failed to list Microsoft events: ${res.statusText}`);
      }

      const data = (await res.json()) as {
        value?: Array<{
          id: string;
          subject: string;
          bodyPreview?: string;
          start: { dateTime: string; timeZone: string };
          end: { dateTime: string; timeZone: string };
          isAllDay?: boolean;
          location?: { displayName?: string };
          onlineMeeting?: { joinUrl?: string };
          organizer?: { emailAddress?: { address?: string } };
          attendees?: Array<{
            emailAddress: { address: string; name?: string };
            status?: { response?: string };
          }>;
          isCancelled?: boolean;
        }>;
        '@odata.nextLink'?: string;
        '@odata.deltaLink'?: string;
      };

      if (data.value) {
        allItems.push(...data.value);
      }

      if (data['@odata.deltaLink']) {
        nextSyncToken = data['@odata.deltaLink'];
      }

      nextUrl = data['@odata.nextLink'];
    }

    const events: CalendarEvent[] = allItems.map((item) => ({
      id: `msevt_${item.id}`,
      calendarId,
      externalId: item.id,
      title: item.subject || '(No title)',
      description: item.bodyPreview,
      startTime: item.start.dateTime.endsWith('Z') ? item.start.dateTime : `${item.start.dateTime}Z`,
      endTime: item.end.dateTime.endsWith('Z') ? item.end.dateTime : `${item.end.dateTime}Z`,
      isAllDay: !!item.isAllDay,
      location: item.location?.displayName,
      conferenceUrl: item.onlineMeeting?.joinUrl,
      organizerEmail: item.organizer?.emailAddress?.address,
      attendees: (item.attendees || []).map((a: any) => ({
        email: a.emailAddress.address,
        name: a.emailAddress.name,
        status: (a.status?.response as any) || 'needsAction',
      })),
      status: item.isCancelled ? 'cancelled' : 'confirmed',
    }));

    return { events, nextSyncToken };
  }

  async createEvent(
    accessToken: string,
    calendarId: string,
    input: CreateEventInput
  ): Promise<CalendarEvent> {
    const url = `https://graph.microsoft.com/v1.0/me/calendars/${encodeURIComponent(calendarId)}/events`;

    const body: Record<string, unknown> = {
      subject: input.title,
      body: {
        contentType: 'HTML',
        content: input.description || '',
      },
      start: {
        dateTime: input.startTime,
        timeZone: 'UTC',
      },
      end: {
        dateTime: input.endTime,
        timeZone: 'UTC',
      },
      isAllDay: !!input.isAllDay,
      location: input.location ? { displayName: input.location } : undefined,
      attendees: input.attendees?.map((a) => ({
        emailAddress: { address: a.email, name: a.name },
        type: 'required',
      })),
    };

    if (input.createConference) {
      body.isOnlineMeeting = true;
      body.onlineMeetingProvider = 'teamsForBusiness';
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Failed to create Microsoft event (${res.status}): ${err}`);
    }

    const item = (await res.json()) as {
      id: string;
      subject: string;
      onlineMeeting?: { joinUrl?: string };
      start: { dateTime: string };
      end: { dateTime: string };
      isCancelled?: boolean;
    };

    const teamsUrl = item.onlineMeeting?.joinUrl || (input.createConference ? generateTeamsMeetingUrl() : undefined);

    return {
      id: `msevt_${item.id}`,
      calendarId,
      externalId: item.id,
      title: item.subject,
      description: input.description,
      startTime: item.start.dateTime.endsWith('Z') ? item.start.dateTime : `${item.start.dateTime}Z`,
      endTime: item.end.dateTime.endsWith('Z') ? item.end.dateTime : `${item.end.dateTime}Z`,
      isAllDay: !!input.isAllDay,
      location: input.location,
      conferenceUrl: teamsUrl,
      attendees: input.attendees || [],
      status: item.isCancelled ? 'cancelled' : 'confirmed',
    };
  }

  async updateEvent(
    accessToken: string,
    calendarId: string,
    externalEventId: string,
    patch: Partial<CreateEventInput>
  ): Promise<CalendarEvent> {
    const url = `https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(externalEventId)}`;

    const body: Record<string, unknown> = {};
    if (patch.title !== undefined) body.subject = patch.title;
    if (patch.description !== undefined) {
      body.body = { contentType: 'HTML', content: patch.description };
    }
    if (patch.startTime) {
      body.start = { dateTime: patch.startTime, timeZone: 'UTC' };
    }
    if (patch.endTime) {
      body.end = { dateTime: patch.endTime, timeZone: 'UTC' };
    }
    if (patch.location !== undefined) {
      body.location = { displayName: patch.location };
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
      throw new Error(`Failed to update Microsoft event (${res.status}): ${err}`);
    }

    const item = (await res.json()) as {
      id: string;
      subject: string;
      start: { dateTime: string };
      end: { dateTime: string };
      onlineMeeting?: { joinUrl?: string };
      isCancelled?: boolean;
    };

    return {
      id: `msevt_${item.id}`,
      calendarId,
      externalId: item.id,
      title: item.subject,
      startTime: item.start.dateTime.endsWith('Z') ? item.start.dateTime : `${item.start.dateTime}Z`,
      endTime: item.end.dateTime.endsWith('Z') ? item.end.dateTime : `${item.end.dateTime}Z`,
      isAllDay: false,
      conferenceUrl: item.onlineMeeting?.joinUrl,
      attendees: patch.attendees || [],
      status: item.isCancelled ? 'cancelled' : 'confirmed',
    };
  }

  async deleteEvent(
    accessToken: string,
    calendarId: string,
    externalEventId: string
  ): Promise<void> {
    const url = `https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(externalEventId)}`;
    const res = await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok && res.status !== 404) {
      throw new Error(`Failed to delete Microsoft event (${res.status}): ${res.statusText}`);
    }
  }

  async getFreeBusy(
    accessToken: string,
    calendarIds: string[],
    startTime: string,
    endTime: string
  ): Promise<FreeBusySlot[]> {
    let userEmail: string | undefined;

    try {
      const parts = accessToken.split('.');
      if (parts.length === 3) {
        const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
        userEmail = payload.upn || payload.email || payload.unique_name || payload.preferred_username;
      }
    } catch {
      // ignore
    }

    if (!userEmail) {
      try {
        const userRes = await fetch('https://graph.microsoft.com/v1.0/me', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (userRes.ok) {
          const userInfo = (await userRes.json()) as { mail?: string; userPrincipalName?: string };
          userEmail = userInfo.mail || userInfo.userPrincipalName;
        }
      } catch {
        // ignore
      }
    }

    const schedules = userEmail
      ? [userEmail]
      : calendarIds.length > 0
        ? calendarIds
        : ['me'];

    const res = await fetch('https://graph.microsoft.com/v1.0/me/calendar/getSchedule', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Prefer: 'outlook.timezone="UTC"',
      },
      body: JSON.stringify({
        schedules,
        startTime: { dateTime: startTime, timeZone: 'UTC' },
        endTime: { dateTime: endTime, timeZone: 'UTC' },
        availabilityViewInterval: 30,
      }),
    });

    if (!res.ok) {
      throw new Error(`Failed to get Microsoft schedule: ${res.statusText}`);
    }

    const data = (await res.json()) as {
      value?: Array<{
        scheduleId: string;
        scheduleItems?: Array<{
          start: { dateTime: string };
          end: { dateTime: string };
          status: string;
        }>;
      }>;
    };

    const slots: FreeBusySlot[] = [];
    for (const item of data.value || []) {
      for (const s of item.scheduleItems || []) {
        if (s.status === 'busy' || s.status === 'oof') {
          slots.push({
            start: s.start.dateTime.endsWith('Z') ? s.start.dateTime : `${s.start.dateTime}Z`,
            end: s.end.dateTime.endsWith('Z') ? s.end.dateTime : `${s.end.dateTime}Z`,
            source: item.scheduleId,
          });
        }
      }
    }

    return slots;
  }
}
