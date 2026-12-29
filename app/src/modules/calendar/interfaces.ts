import type {
  Calendar,
  CalendarConnection,
  CalendarEvent,
  CreateEventInput,
  FreeBusySlot,
  MeetingActionItem,
  MeetingAgenda,
  OAuthTokenResult,
  ProviderType,
} from './types';

export interface CalendarProvider {
  readonly providerType: ProviderType;

  getAuthUrl(options: {
    state: string;
    redirectUri: string;
    scopes?: string[];
  }): Promise<string>;

  exchangeCode(options: {
    code: string;
    redirectUri: string;
  }): Promise<OAuthTokenResult>;

  refreshToken(refreshToken: string): Promise<OAuthTokenResult>;

  listCalendars(accessToken: string, connectionId?: string): Promise<Calendar[]>;

  listEvents(
    accessToken: string,
    calendarId: string,
    options?: { timeMin?: string; timeMax?: string; syncToken?: string }
  ): Promise<{ events: CalendarEvent[]; nextSyncToken?: string }>;

  createEvent(
    accessToken: string,
    calendarId: string,
    input: CreateEventInput
  ): Promise<CalendarEvent>;

  updateEvent(
    accessToken: string,
    calendarId: string,
    externalEventId: string,
    patch: Partial<CreateEventInput>
  ): Promise<CalendarEvent>;

  deleteEvent(
    accessToken: string,
    calendarId: string,
    externalEventId: string
  ): Promise<void>;

  getFreeBusy(
    accessToken: string,
    calendarIds: string[],
    startTime: string,
    endTime: string
  ): Promise<FreeBusySlot[]>;
}

export interface CalendarRepository {
  // Connections
  saveConnection(connection: CalendarConnection): Promise<void>;
  getConnectionById(id: string): Promise<CalendarConnection | null>;
  getConnectionByUserAndProvider(userId: string, provider: ProviderType): Promise<CalendarConnection | null>;
  listConnectionsByUser(userId: string): Promise<CalendarConnection[]>;
  deleteConnection(id: string): Promise<void>;

  // Calendars
  saveCalendars(calendars: Calendar[]): Promise<void>;
  listCalendarsByConnection(connectionId: string): Promise<Calendar[]>;
  getCalendarById(id: string): Promise<Calendar | null>;

  // Events
  saveEvents(events: CalendarEvent[]): Promise<void>;
  listEventsByCalendar(
    calendarId: string,
    options?: { startTime?: string; endTime?: string }
  ): Promise<CalendarEvent[]>;
  getEventById(id: string): Promise<CalendarEvent | null>;
  deleteEvent(id: string): Promise<void>;

  // Meeting Agendas
  saveAgenda(agenda: MeetingAgenda): Promise<void>;
  getAgendaById(id: string): Promise<MeetingAgenda | null>;
  listAgendasByUser(userId: string, options?: { limit?: number }): Promise<MeetingAgenda[]>;
  deleteAgenda(id: string): Promise<void>;

  // Action Items
  saveActionItem(item: MeetingActionItem): Promise<void>;
  listActionItemsByAgenda(agendaId: string): Promise<MeetingActionItem[]>;
  updateActionItemStatus(id: string, isCompleted: boolean): Promise<void>;
}
