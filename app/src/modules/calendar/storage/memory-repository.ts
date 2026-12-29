import type { CalendarRepository } from '../interfaces';
import type {
  Calendar,
  CalendarConnection,
  CalendarEvent,
  MeetingActionItem,
  MeetingAgenda,
  ProviderType,
} from '../types';
import { decryptToken, encryptToken } from '../crypto/token-crypto';

export class MemoryCalendarRepository implements CalendarRepository {
  private encryptionSecret: string;
  private connections: Map<string, CalendarConnection> = new Map();
  private calendars: Map<string, Calendar> = new Map();
  private events: Map<string, CalendarEvent> = new Map();
  private agendas: Map<string, MeetingAgenda> = new Map();
  private actionItems: Map<string, MeetingActionItem> = new Map();

  constructor(encryptionSecret = 'pmtool-calendar-default-secret-key-32bytes!') {
    this.encryptionSecret = encryptionSecret;
  }

  async saveConnection(conn: CalendarConnection): Promise<void> {
    const encryptedAccess = await encryptToken(conn.accessToken, this.encryptionSecret);
    const encryptedRefresh = conn.refreshToken
      ? await encryptToken(conn.refreshToken, this.encryptionSecret)
      : undefined;

    this.connections.set(conn.id, {
      ...conn,
      accessToken: encryptedAccess,
      refreshToken: encryptedRefresh,
    });
  }

  async getConnectionById(id: string): Promise<CalendarConnection | null> {
    const raw = this.connections.get(id);
    if (!raw) return null;
    return this.decryptConnection(raw);
  }

  async getConnectionByUserAndProvider(
    userId: string,
    provider: ProviderType
  ): Promise<CalendarConnection | null> {
    for (const conn of this.connections.values()) {
      if (conn.userId === userId && conn.provider === provider) {
        return this.decryptConnection(conn);
      }
    }
    return null;
  }

  async listConnectionsByUser(userId: string): Promise<CalendarConnection[]> {
    const res: CalendarConnection[] = [];
    for (const conn of this.connections.values()) {
      if (conn.userId === userId) {
        res.push(await this.decryptConnection(conn));
      }
    }
    return res;
  }

  async deleteConnection(id: string): Promise<void> {
    this.connections.delete(id);
    const deletedCalendarIds = new Set<string>();
    for (const [calId, cal] of this.calendars.entries()) {
      if (cal.connectionId === id) {
        deletedCalendarIds.add(calId);
        this.calendars.delete(calId);
      }
    }
    for (const [evtId, evt] of this.events.entries()) {
      if (deletedCalendarIds.has(evt.calendarId)) {
        this.events.delete(evtId);
      }
    }
  }

  private async decryptConnection(conn: CalendarConnection): Promise<CalendarConnection> {
    return {
      ...conn,
      accessToken: await decryptToken(conn.accessToken, this.encryptionSecret),
      refreshToken: conn.refreshToken
        ? await decryptToken(conn.refreshToken, this.encryptionSecret)
        : undefined,
    };
  }

  // Calendars
  async saveCalendars(cals: Calendar[]): Promise<void> {
    for (const c of cals) {
      this.calendars.set(c.id, { ...c });
    }
  }

  async listCalendarsByConnection(connectionId: string): Promise<Calendar[]> {
    return Array.from(this.calendars.values()).filter((c) => c.connectionId === connectionId);
  }

  async getCalendarById(id: string): Promise<Calendar | null> {
    return this.calendars.get(id) || null;
  }

  // Events
  async saveEvents(evts: CalendarEvent[]): Promise<void> {
    for (const e of evts) {
      this.events.set(e.id, { ...e });
    }
  }

  async listEventsByCalendar(
    calendarId: string,
    options?: { startTime?: string; endTime?: string }
  ): Promise<CalendarEvent[]> {
    let list = Array.from(this.events.values()).filter((e) => e.calendarId === calendarId);
    if (options?.startTime) {
      const min = new Date(options.startTime).getTime();
      list = list.filter((e) => new Date(e.endTime).getTime() >= min);
    }
    if (options?.endTime) {
      const max = new Date(options.endTime).getTime();
      list = list.filter((e) => new Date(e.startTime).getTime() <= max);
    }
    return list;
  }

  async getEventById(id: string): Promise<CalendarEvent | null> {
    return this.events.get(id) || null;
  }

  async deleteEvent(id: string): Promise<void> {
    this.events.delete(id);
  }

  // Agendas
  async saveAgenda(agenda: MeetingAgenda): Promise<void> {
    this.agendas.set(agenda.id, { ...agenda });
  }

  async getAgendaById(id: string): Promise<MeetingAgenda | null> {
    const ag = this.agendas.get(id);
    if (!ag) return null;
    const items = await this.listActionItemsByAgenda(id);
    return { ...ag, actionItems: items };
  }

  async listAgendasByUser(userId: string, options?: { limit?: number }): Promise<MeetingAgenda[]> {
    const list = Array.from(this.agendas.values())
      .filter((a) => a.userId === userId)
      .sort((a, b) => b.createdAt - a.createdAt);
    return options?.limit ? list.slice(0, options.limit) : list;
  }

  async deleteAgenda(id: string): Promise<void> {
    this.agendas.delete(id);
    for (const [itemId, item] of this.actionItems.entries()) {
      if (item.agendaId === id) {
        this.actionItems.delete(itemId);
      }
    }
  }

  // Action Items
  async saveActionItem(item: MeetingActionItem): Promise<void> {
    this.actionItems.set(item.id, { ...item });
  }

  async listActionItemsByAgenda(agendaId: string): Promise<MeetingActionItem[]> {
    return Array.from(this.actionItems.values()).filter((i) => i.agendaId === agendaId);
  }

  async updateActionItemStatus(id: string, isCompleted: boolean): Promise<void> {
    const item = this.actionItems.get(id);
    if (item) {
      this.actionItems.set(id, { ...item, isCompleted });
    }
  }
}
