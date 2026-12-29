import type { CalendarProvider } from '../interfaces';
import type {
  Calendar,
  CalendarEvent,
  CreateEventInput,
  FreeBusySlot,
  OAuthTokenResult,
  ProviderType,
} from '../types';

/**
 * Escapes special characters for RFC 5545 iCalendar text fields
 */
export function escapeIcsText(s: string): string {
  if (!s) return '';
  return s
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r/g, '')
    .replace(/\n/g, '\\n');
}

/**
 * Unescapes RFC 5545 iCalendar special characters
 */
export function unescapeIcsText(s: string): string {
  if (!s) return '';
  let out = '';
  let i = 0;
  while (i < s.length) {
    if (s[i] === '\\' && i + 1 < s.length) {
      const next = s[i + 1];
      if (next === 'n' || next === 'N') {
        out += '\n';
        i += 2;
      } else if (next === '\\') {
        out += '\\';
        i += 2;
      } else if (next === ';') {
        out += ';';
        i += 2;
      } else if (next === ',') {
        out += ',';
        i += 2;
      } else {
        out += next;
        i += 2;
      }
    } else {
      out += s[i];
      i++;
    }
  }
  return out;
}

/**
 * Formats a date into RFC 5545 UTC datetime (YYYYMMDDTHHMMSSZ) or Date-only (VALUE=DATE:YYYYMMDD)
 */
export function formatIcsDate(isoString: string, isAllDay = false): { line: string; value: string } {
  const d = new Date(isoString);
  if (isNaN(d.getTime())) {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const val = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
    return { line: `:${val}`, value: val };
  }

  const pad = (n: number) => String(n).padStart(2, '0');
  const year = d.getUTCFullYear();
  const month = pad(d.getUTCMonth() + 1);
  const day = pad(d.getUTCDate());

  if (isAllDay) {
    const dateVal = `${year}${month}${day}`;
    return { line: `;VALUE=DATE:${dateVal}`, value: dateVal };
  }

  const hour = pad(d.getUTCHours());
  const min = pad(d.getUTCMinutes());
  const sec = pad(d.getUTCSeconds());
  const dateTimeVal = `${year}${month}${day}T${hour}${min}${sec}Z`;
  return { line: `:${dateTimeVal}`, value: dateTimeVal };
}

/**
 * Folds a single content line according to RFC 5545 section 3.1 (<= 75 octets)
 */
export function foldIcsLine(line: string, maxLen = 75): string {
  if (line.length <= maxLen) return line;
  const chunks: string[] = [];
  chunks.push(line.substring(0, maxLen));
  let remaining = line.substring(maxLen);
  while (remaining.length > 0) {
    const take = maxLen - 1;
    chunks.push(' ' + remaining.substring(0, take));
    remaining = remaining.substring(take);
  }
  return chunks.join('\r\n');
}

/**
 * Parses an RFC 5545 date/time string into ISO 8601 UTC string
 */
export function parseIcsDate(rawVal: string): { iso: string; isAllDay: boolean } {
  let val = rawVal.trim();
  let isAllDay = false;

  // Strip ;TZID=... parameter if present
  if (/^;TZID=[^:]*:/i.test(val)) {
    val = val.replace(/^;TZID=[^:]*:/i, ':');
  }

  if (val.startsWith(';VALUE=DATE:')) {
    isAllDay = true;
    val = val.replace(';VALUE=DATE:', '');
  } else if (val.startsWith(':')) {
    val = val.substring(1);
  }

  // Check date-only YYYYMMDD
  if (/^\d{8}$/.test(val)) {
    isAllDay = true;
    const y = val.substring(0, 4);
    const m = val.substring(4, 6);
    const d = val.substring(6, 8);
    return { iso: `${y}-${m}-${d}T00:00:00.000Z`, isAllDay: true };
  }

  // Check YYYYMMDDTHHMMSSZ or YYYYMMDDTHHMMSS
  const match = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?/);
  if (match) {
    const [, y, m, d, hh, mm, ss] = match;
    return { iso: `${y}-${m}-${d}T${hh}:${mm}:${ss}.000Z`, isAllDay };
  }

  // Fallback to standard ISO parser
  const parsed = new Date(val);
  if (!isNaN(parsed.getTime())) {
    return { iso: parsed.toISOString(), isAllDay };
  }

  return { iso: new Date().toISOString(), isAllDay };
}

/**
 * Generates an RFC 5545 .ics single event VEVENT string
 */
export function generateIcs(event: CalendarEvent): string {
  const now = new Date().toISOString();
  const dtStamp = formatIcsDate(now, false).value;
  const dtStart = formatIcsDate(event.startTime, event.isAllDay);
  const dtEnd = formatIcsDate(event.endTime, event.isAllDay);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PMTool//Calendar Engine 2.0//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${event.id || event.externalId || crypto.randomUUID()}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART${dtStart.line}`,
    `DTEND${dtEnd.line}`,
    `SUMMARY:${escapeIcsText(event.title || 'Untitled Event')}`,
  ];

  if (event.description) {
    lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  }
  if (event.location) {
    lines.push(`LOCATION:${escapeIcsText(event.location)}`);
  }
  if (event.conferenceUrl) {
    lines.push(`X-CONFERENCE-URL:${event.conferenceUrl}`);
  }
  if (event.organizerEmail) {
    lines.push(`ORGANIZER:mailto:${event.organizerEmail}`);
  }
  if (event.rrule) {
    lines.push(`RRULE:${event.rrule}`);
  }
  if (event.status) {
    lines.push(`STATUS:${event.status.toUpperCase()}`);
  }

  if (event.attendees && event.attendees.length > 0) {
    for (const att of event.attendees) {
      if (!att.email) continue;
      const cn = att.name ? `;CN=${escapeIcsText(att.name)}` : '';
      const role = att.role === 'optional' ? ';ROLE=OPT-PARTICIPANT' : ';ROLE=REQ-PARTICIPANT';
      const partstat = att.status ? `;PARTSTAT=${att.status.toUpperCase()}` : '';
      lines.push(`ATTENDEE${cn}${role}${partstat}:mailto:${att.email}`);
    }
  }

  lines.push('END:VEVENT');
  lines.push('END:VCALENDAR');

  return lines.map((l) => foldIcsLine(l)).join('\r\n');
}

/**
 * Generates an RFC 5545 .ics calendar feed for multiple events
 */
export function generateCalendarIcs(calendarName: string, events: CalendarEvent[]): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PMTool//Calendar Engine 2.0//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    'X-WR-TIMEZONE:UTC',
  ];

  const now = new Date().toISOString();
  const dtStamp = formatIcsDate(now, false).value;

  for (const event of events) {
    const dtStart = formatIcsDate(event.startTime, event.isAllDay);
    const dtEnd = formatIcsDate(event.endTime, event.isAllDay);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${event.id || event.externalId || crypto.randomUUID()}`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART${dtStart.line}`);
    lines.push(`DTEND${dtEnd.line}`);
    lines.push(`SUMMARY:${escapeIcsText(event.title || 'Untitled Event')}`);

    if (event.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
    }
    if (event.location) {
      lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    }
    if (event.conferenceUrl) {
      lines.push(`X-CONFERENCE-URL:${event.conferenceUrl}`);
    }
    if (event.organizerEmail) {
      lines.push(`ORGANIZER:mailto:${event.organizerEmail}`);
    }
    if (event.rrule) {
      lines.push(`RRULE:${event.rrule}`);
    }
    if (event.status) {
      lines.push(`STATUS:${event.status.toUpperCase()}`);
    }

    if (event.attendees && event.attendees.length > 0) {
      for (const att of event.attendees) {
        if (!att.email) continue;
        const cn = att.name ? `;CN=${escapeIcsText(att.name)}` : '';
        lines.push(`ATTENDEE${cn}:mailto:${att.email}`);
      }
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.map((l) => foldIcsLine(l)).join('\r\n');
}

/**
 * Splits a parameter string by delimiter (default ';') while preserving delimiters within double quotes.
 */
export function splitQuoteSafe(str: string, delimiter = ';'): string[] {
  const parts: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (char === '"') {
      inQuotes = !inQuotes;
      current += char;
    } else if (char === delimiter && !inQuotes) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts;
}

function findUnquotedColon(str: string): number {
  let inQuotes = false;
  for (let i = 0; i < str.length; i++) {
    if (str[i] === '"') {
      inQuotes = !inQuotes;
    } else if (str[i] === ':' && !inQuotes) {
      return i;
    }
  }
  return -1;
}

function addDurationToIso(startIso: string, durationStr: string): string {
  const startMs = new Date(startIso).getTime();
  if (isNaN(startMs)) return startIso;

  const regex = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i;
  const m = durationStr.match(regex);
  if (!m) {
    return new Date(startMs + 3600000).toISOString();
  }

  const sign = m[1] === '-' ? -1 : 1;
  const weeks = parseInt(m[2] || '0', 10);
  const days = parseInt(m[3] || '0', 10);
  const hours = parseInt(m[4] || '0', 10);
  const mins = parseInt(m[5] || '0', 10);
  const secs = parseInt(m[6] || '0', 10);

  const durationMs = sign * (
    weeks * 7 * 86400000 +
    days * 86400000 +
    hours * 3600000 +
    mins * 60000 +
    secs * 1000
  );

  return new Date(startMs + durationMs).toISOString();
}

/**
 * Parses RFC 5545 iCalendar string into CalendarEvent objects
 */
export function parseIcs(icsContent: string, calendarId = 'ical_imported'): CalendarEvent[] {
  // Unfold lines: RFC 5545 allows line continuations starting with a space or tab
  const unfolded = icsContent.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const rawLines = unfolded.split(/\r\n|\r|\n/);

  const events: CalendarEvent[] = [];
  let inVEvent = false;
  let current: Partial<CalendarEvent> & { duration?: string } = {};
  let currentAttendees: any[] = [];

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line === 'BEGIN:VEVENT') {
      inVEvent = true;
      current = {
        id: `ical_${crypto.randomUUID()}`,
        calendarId,
        status: 'confirmed',
        attendees: [],
      };
      currentAttendees = [];
      continue;
    }

    if (line === 'END:VEVENT') {
      if (inVEvent && current.startTime) {
        if (!current.endTime) {
          if (current.duration) {
            current.endTime = addDurationToIso(current.startTime, current.duration);
          } else if (current.isAllDay) {
            current.endTime = new Date(new Date(current.startTime).getTime() + 86400000).toISOString();
          } else {
            current.endTime = new Date(new Date(current.startTime).getTime() + 3600000).toISOString();
          }
        }
        events.push({
          id: current.id || `ical_${crypto.randomUUID()}`,
          calendarId,
          externalId: current.externalId || current.id || crypto.randomUUID(),
          title: current.title || 'Untitled Event',
          description: current.description,
          startTime: current.startTime,
          endTime: current.endTime,
          isAllDay: !!current.isAllDay,
          location: current.location,
          conferenceUrl: current.conferenceUrl,
          organizerEmail: current.organizerEmail,
          attendees: currentAttendees,
          rrule: current.rrule,
          status: current.status || 'confirmed',
        });
      }
      inVEvent = false;
      continue;
    }

    if (!inVEvent) continue;

    const colonIdx = findUnquotedColon(line);
    if (colonIdx === -1) continue;

    const keyPart = line.substring(0, colonIdx);
    const value = line.substring(colonIdx + 1);
    const [key, ...params] = splitQuoteSafe(keyPart, ';');

    switch (key.toUpperCase()) {
      case 'UID':
        current.externalId = value;
        break;
      case 'SUMMARY':
        current.title = unescapeIcsText(value);
        break;
      case 'DESCRIPTION':
        current.description = unescapeIcsText(value);
        break;
      case 'LOCATION':
        current.location = unescapeIcsText(value);
        break;
      case 'DURATION':
        current.duration = value;
        break;
      case 'DTSTART': {
        const rawDate = line.substring(7).replace(/^;TZID=[^:]*:/i, ':');
        const parsed = parseIcsDate(rawDate);
        current.startTime = parsed.iso;
        if (parsed.isAllDay) current.isAllDay = true;
        break;
      }
      case 'DTEND': {
        const rawDate = line.substring(5).replace(/^;TZID=[^:]*:/i, ':');
        const parsed = parseIcsDate(rawDate);
        current.endTime = parsed.iso;
        break;
      }
      case 'X-CONFERENCE-URL':
        current.conferenceUrl = value;
        break;
      case 'ORGANIZER':
        current.organizerEmail = value.replace(/^mailto:/i, '');
        break;
      case 'RRULE':
        current.rrule = value;
        break;
      case 'STATUS': {
        const s = value.toLowerCase();
        if (s.includes('cancel')) current.status = 'cancelled';
        else if (s.includes('tentat')) current.status = 'tentative';
        else current.status = 'confirmed';
        break;
      }
      case 'ATTENDEE': {
        const email = value.replace(/^mailto:/i, '');
        let name: string | undefined;
        for (const p of params) {
          if (p.toUpperCase().startsWith('CN=')) {
            name = unescapeIcsText(p.substring(3).replace(/^"|"$/g, ''));
          }
        }
        currentAttendees.push({ email, name });
        break;
      }
    }
  }

  return events;
}

export class IcalCalendarProvider implements CalendarProvider {
  readonly providerType: ProviderType = 'ical';
  private events: Map<string, CalendarEvent[]> = new Map();

  async getAuthUrl(options: { state: string; redirectUri: string }): Promise<string> {
    const url = new URL(options.redirectUri);
    url.searchParams.set('format', 'ics');
    url.searchParams.set('state', options.state);
    return url.toString();
  }

  async exchangeCode(options: { code: string; redirectUri: string }): Promise<OAuthTokenResult> {
    return {
      accessToken: `ical_feed_token_${Date.now()}`,
      expiresIn: 31536000, // 1 year
      scopes: ['read_ics'],
      accountEmail: 'ical.subscription@pmtool.internal',
    };
  }

  async refreshToken(refreshToken: string): Promise<OAuthTokenResult> {
    return {
      accessToken: `ical_feed_token_${Date.now()}`,
      expiresIn: 31536000,
      scopes: ['read_ics'],
      accountEmail: 'ical.subscription@pmtool.internal',
    };
  }

  async listCalendars(accessToken: string, connectionId = 'conn_ical'): Promise<Calendar[]> {
    return [
      {
        id: `cal_${connectionId}`,
        connectionId,
        externalId: 'ical_feed@pmtool.internal',
        name: 'iCal Subscription Calendar',
        isPrimary: true,
        timeZone: 'UTC',
        readOnly: false,
      },
    ];
  }

  async listEvents(
    accessToken: string,
    calendarId: string,
    options?: { timeMin?: string; timeMax?: string }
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
    return { events: list };
  }

  async createEvent(
    accessToken: string,
    calendarId: string,
    input: CreateEventInput
  ): Promise<CalendarEvent> {
    const id = `ical_evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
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
      conferenceUrl: input.createConference ? `https://meet.pmtool.internal/${id}` : undefined,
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
    const idx = list.findIndex((e) => e.externalId === externalEventId || e.id === externalEventId);
    if (idx === -1) throw new Error(`Event ${externalEventId} not found`);

    const updated = { ...list[idx], ...patch } as CalendarEvent;
    list[idx] = updated;
    this.events.set(calendarId, list);
    return updated;
  }

  async deleteEvent(
    accessToken: string,
    calendarId: string,
    externalEventId: string
  ): Promise<void> {
    const list = this.events.get(calendarId) || [];
    this.events.set(calendarId, list.filter((e) => e.externalId !== externalEventId && e.id !== externalEventId));
  }

  async getFreeBusy(
    accessToken: string,
    calendarIds: string[],
    startTime: string,
    endTime: string
  ): Promise<FreeBusySlot[]> {
    const startMs = new Date(startTime).getTime();
    const endMs = new Date(endTime).getTime();
    const busy: FreeBusySlot[] = [];

    for (const calId of calendarIds) {
      const list = this.events.get(calId) || [];
      for (const ev of list) {
        const evStart = new Date(ev.startTime).getTime();
        const evEnd = new Date(ev.endTime).getTime();
        if (evEnd > startMs && evStart < endMs && ev.status !== 'cancelled') {
          busy.push({ start: ev.startTime, end: ev.endTime, source: calId });
        }
      }
    }
    return busy;
  }

  exportIcs(calendarName: string, events: CalendarEvent[]): string {
    return generateCalendarIcs(calendarName, events);
  }

  importIcs(icsContent: string, calendarId: string): CalendarEvent[] {
    const parsed = parseIcs(icsContent, calendarId);
    const current = this.events.get(calendarId) || [];
    this.events.set(calendarId, [...current, ...parsed]);
    return parsed;
  }
}
