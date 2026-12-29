/**
 * Core Types for the Calendar Integration Engine
 * Pure Edge-native TypeScript domain models
 */

export type ProviderType = 'google' | 'microsoft' | 'caldav' | 'mock' | 'ical';

export interface CalendarConnection {
  id: string;
  userId: string;
  provider: ProviderType;
  accountEmail: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // Unix timestamp in seconds
  scopes: string[];
  metadata?: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
}

export interface OAuthTokenResult {
  accessToken: string;
  refreshToken?: string;
  expiresIn: number; // in seconds
  scopes: string[];
  accountEmail: string;
  metadata?: Record<string, unknown>;
}

export interface Calendar {
  id: string;
  connectionId: string;
  externalId: string;
  name: string;
  isPrimary: boolean;
  timeZone: string;
  color?: string;
  readOnly: boolean;
}

export interface Attendee {
  email: string;
  name?: string;
  status?: 'accepted' | 'declined' | 'needsAction' | 'tentative';
  role?: 'required' | 'optional' | 'organizer';
}

export interface CalendarEvent {
  id: string;
  calendarId: string;
  externalId: string;
  title: string;
  description?: string;
  startTime: string; // ISO 8601 UTC
  endTime: string;   // ISO 8601 UTC
  isAllDay: boolean;
  location?: string;
  conferenceUrl?: string; // Google Meet, Teams, Zoom URL
  organizerEmail?: string;
  attendees?: Attendee[];
  rrule?: string;
  status: 'confirmed' | 'cancelled' | 'tentative';
}

export interface CreateEventInput {
  calendarId: string;
  title: string;
  description?: string;
  startTime: string; // ISO 8601 UTC
  endTime: string;   // ISO 8601 UTC
  isAllDay?: boolean;
  location?: string;
  attendees?: Attendee[];
  createConference?: boolean; // If true, auto-generates Google Meet / Teams link
  rrule?: string;
}

export interface FreeBusySlot {
  start: string; // ISO 8601 UTC
  end: string;   // ISO 8601 UTC
  source?: string;
}

export interface WorkingHoursRule {
  /** 1 = Monday .. 7 = Sunday (ISO weekday) */
  dayOfWeek: number;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
}

export interface TimeSlot {
  start: string; // ISO 8601 UTC
  end: string;   // ISO 8601 UTC
}

export interface TimeInterval {
  startMs: number;
  endMs: number;
}

export interface AvailabilityQuery {
  startRange: string; // ISO 8601 UTC
  endRange: string;   // ISO 8601 UTC
  slotDurationMinutes: number;
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  workingHours?: WorkingHoursRule[];
  busySlots?: FreeBusySlot[];
}

// -----------------------------------------------------------------------------
// EOS / Success.co Meeting Agenda Types
// -----------------------------------------------------------------------------

export type MeetingType =
  | 'l10'
  | 'one_on_one'
  | 'quarterly_pulsing'
  | 'focus_day'
  | 'standup'
  | 'custom';

export interface AgendaSection {
  id: string;
  title: string;
  allocatedMinutes: number;
  orderIndex: number;
  isCompleted: boolean;
  notes?: string;
  startedAt?: number;
  completedAt?: number;
}

export interface MeetingActionItem {
  id: string;
  agendaId: string;
  taskId?: string; // Reference to PMTool workspace task
  task: string;
  assigneeEmail?: string;
  assigneeName?: string;
  dueDate?: string; // ISO date string
  isCompleted: boolean;
  createdAt: number;
}

export interface MeetingRating {
  attendeeEmail: string;
  attendeeName?: string;
  score: number; // 1 to 10
  feedback?: string;
}

export interface MeetingAgenda {
  id: string;
  userId: string;
  eventId?: string;
  title: string;
  meetingType: MeetingType;
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  currentSectionIndex: number;
  sections: AgendaSection[];
  actionItems: MeetingActionItem[];
  ratings: MeetingRating[];
  generalNotes?: string;
  startedAt?: number;
  completedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface MeetingSummary {
  agendaId: string;
  title: string;
  meetingType: MeetingType;
  durationMinutes: number;
  averageRating?: number;
  markdownContent: string;
  htmlContent: string;
  actionItems: MeetingActionItem[];
  attendees: Attendee[];
}
