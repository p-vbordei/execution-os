import type { R2Bucket, R2Object, R2ObjectBody } from '@cloudflare/workers-types';

export class FakeR2Bucket implements Partial<R2Bucket> {
  private store: Map<string, { body: Uint8Array; metadata: Record<string, any> }> = new Map();

  async get(key: string): Promise<R2ObjectBody | null> {
    const item = this.store.get(key);
    if (!item) return null;

    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(item.body);
        controller.close();
      },
    });

    return {
      key,
      size: item.body.byteLength,
      httpEtag: `"etag-${key}"`,
      body: stream,
      arrayBuffer: async () => item.body.buffer,
      text: async () => new TextDecoder().decode(item.body),
      json: async () => JSON.parse(new TextDecoder().decode(item.body)),
      writeHttpMetadata: (headers: Headers) => {
        if (item.metadata?.httpMetadata?.contentType) {
          headers.set('content-type', item.metadata.httpMetadata.contentType);
        }
      },
    } as any;
  }

  async put(key: string, value: any, options?: any): Promise<R2Object> {
    let bytes: Uint8Array;
    if (typeof value === 'string') {
      bytes = new TextEncoder().encode(value);
    } else if (value instanceof ArrayBuffer) {
      bytes = new Uint8Array(value);
    } else if (value && value.buffer instanceof ArrayBuffer) {
      bytes = new Uint8Array(value.buffer);
    } else {
      bytes = new Uint8Array();
    }

    this.store.set(key, { body: bytes, metadata: options || {} });

    return {
      key,
      size: bytes.byteLength,
      httpEtag: `"etag-${key}"`,
    } as any;
  }

  async delete(keys: string | string[]): Promise<void> {
    const arr = Array.isArray(keys) ? keys : [keys];
    for (const k of arr) {
      this.store.delete(k);
    }
  }
}
