import type { DurableObjectNamespace, DurableObjectId, DurableObjectStub, DurableObjectStorage } from '@cloudflare/workers-types';
import { WorkspaceSyncDO } from '../src/do/WorkspaceSyncDO';
import type { Env } from '../src/types';

export class FakeDurableObjectStorage {
  private map: Map<string, any> = new Map();
  private alarmTime: number | null = null;

  async get<T = unknown>(key: any): Promise<any> {
    return this.map.get(key);
  }

  async put<T = unknown>(key: any, value?: any): Promise<void> {
    if (typeof key === 'object' && key !== null) {
      for (const [k, v] of Object.entries(key)) {
        this.map.set(k, v);
      }
    } else {
      this.map.set(key, value);
    }
  }

  async delete(key: any): Promise<any> {
    if (Array.isArray(key)) {
      for (const k of key) this.map.delete(k);
      return key.length;
    }
    return this.map.delete(key);
  }

  async list<T = unknown>(options?: any): Promise<any> {
    const result = new Map<string, any>();
    for (const [k, v] of this.map.entries()) {
      if (!options?.prefix || k.startsWith(options.prefix)) {
        result.set(k, v);
      }
    }
    return result;
  }

  async setAlarm(scheduledTime: number | Date): Promise<void> {
    this.alarmTime = typeof scheduledTime === 'number' ? scheduledTime : scheduledTime.getTime();
  }

  async getAlarm(): Promise<number | null> {
    return this.alarmTime;
  }

  async deleteAlarm(): Promise<void> {
    this.alarmTime = null;
  }
}

export class FakeDurableObjectNamespace {
  private instances: Map<string, WorkspaceSyncDO> = new Map();
  private storages: Map<string, FakeDurableObjectStorage> = new Map();

  constructor(private env: Env) {}

  idFromName(name: string): DurableObjectId {
    return {
      name,
      toString: () => name,
      equals: (other: any) => other?.toString() === name,
    } as any;
  }

  get(id: DurableObjectId): DurableObjectStub {
    const name = id.toString();
    if (!this.instances.has(name)) {
      const storage = new FakeDurableObjectStorage();
      this.storages.set(name, storage);

      const state: any = {
        id,
        storage,
        getWebSockets: () => [],
        acceptWebSocket: () => {},
        waitUntil: () => {},
      };

      const instance = new WorkspaceSyncDO(state, this.env);
      this.instances.set(name, instance);
    }

    const instance = this.instances.get(name)!;

    return {
      fetch: (req: Request) => instance.fetch(req),
    } as any;
  }
}
