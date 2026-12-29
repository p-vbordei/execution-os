import type { D1Database } from '@cloudflare/workers-types';
import { CalendarEngine, type CalendarEngineOptions } from './engine';
import { GoogleCalendarProvider, type GoogleProviderConfig } from './providers/google';
import { MicrosoftGraphProvider, type MicrosoftProviderConfig } from './providers/microsoft';
import { MockCalendarProvider } from './providers/mock';
import { IcalCalendarProvider } from './providers/ical';
import { D1CalendarRepository } from './storage/d1-repository';
import { MemoryCalendarRepository } from './storage/memory-repository';
import { TaskSyncService } from './meetings/task-sync';

export * from './types';
export * from './interfaces';
export * from './crypto/token-crypto';
export * from './providers/google';
export * from './providers/microsoft';
export * from './providers/mock';
export * from './providers/ical';
export * from './availability/slot-calculator';
export * from './meetings/agenda-engine';
export * from './meetings/task-sync';
export * from './storage/d1-repository';
export * from './storage/memory-repository';
export * from './webhooks/handlers';
export * from './engine';
export * from './router/calendar-router';

export interface CreateCalendarEngineConfig {
  d1Database?: D1Database;
  encryptionSecret: string;
  google?: GoogleProviderConfig;
  microsoft?: MicrosoftProviderConfig;
  enableMock?: boolean;
}

/**
 * Factory function to instantiate a fully-configured CalendarEngine
 * for Cloudflare Workers or in-memory testing.
 */
export function createCalendarEngine(config: CreateCalendarEngineConfig): CalendarEngine {
  const repository = config.d1Database
    ? new D1CalendarRepository(config.d1Database, config.encryptionSecret)
    : new MemoryCalendarRepository(config.encryptionSecret);

  const taskSyncService = new TaskSyncService(config.d1Database);

  const providers: CalendarEngineOptions['providers'] = {
    ical: new IcalCalendarProvider(),
  };

  if (config.google) {
    providers.google = new GoogleCalendarProvider(config.google);
  }
  if (config.microsoft) {
    providers.microsoft = new MicrosoftGraphProvider(config.microsoft);
  }
  if (config.enableMock || (!config.google && !config.microsoft)) {
    providers.mock = new MockCalendarProvider();
  }

  return new CalendarEngine({
    repository,
    taskSyncService,
    providers,
  });
}
