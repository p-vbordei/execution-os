import { Hono } from 'hono';
import type { Env, UserSession } from '../types';
import { DbRepo } from '../db/repo';
import { sanitizeHeaderValue, sanitizeString } from '../utils/security';

export const blobRouter = new Hono<{
  Bindings: Env;
  Variables: { user: UserSession; repo: DbRepo };
}>();

const MAX_BLOB_SIZE_BYTES = 50 * 1024 * 1024; // 50MB max per blob

function isValidBlobKey(key: string): boolean {
  if (!key || typeof key !== 'string') return false;
  if (key.length > 500) return false;
  if (/[\r\n\0\x00-\x1f\x7f]/.test(key)) return false;
  if (
    key.includes('..') ||
    key.includes('%2e%2e') ||
    key.includes('%2E%2E') ||
    key.startsWith('/') ||
    key.startsWith('\\') ||
    key.includes('\\')
  ) {
    return false;
  }
  return true;
}

// GET /api/workspaces/:workspaceId/blobs/:key - Download blob bytes from R2
blobRouter.get('/:workspaceId/blobs/:key', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const key = c.req.param('key');
  const env = c.env;
  const repo = c.get('repo');
  const user = c.get('user');

  if (!isValidBlobKey(key)) {
    return c.text('Invalid blob key parameter', 400);
  }

  if (!env.BLOBS) {
    return c.text('BLOBS storage binding not available', 503);
  }

  // Verify access to workspace
  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.text('Workspace not found or access denied', 404);
  }

  const r2Key = `workspaces/${workspaceId}/blobs/${key}`;
  const object = await env.BLOBS.get(r2Key);

  if (!object) {
    return c.text('Blob not found', 404);
  }

  const headers = new Headers();
  try {
    (object as any).writeHttpMetadata?.(headers);
  } catch (e) {}

  const etag = object.httpEtag || `"${object.size || 0}-${key}"`;
  if (etag) {
    headers.set('etag', etag);
  }
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  headers.set('x-content-type-options', 'nosniff');
  headers.set('x-frame-options', 'DENY');
  headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  headers.set('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");

  // Conditional request ETag validation (HTTP 304 Not Modified)
  const ifNoneMatch = c.req.header('if-none-match');
  if (ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch === '*' || ifNoneMatch === object.httpEtag)) {
    return new Response(null, { status: 304, headers });
  }

  return new Response(object.body as any, {
    headers,
  });
});

// PUT /api/workspaces/:workspaceId/blobs/:key - Upload blob directly to R2
blobRouter.put('/:workspaceId/blobs/:key', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const key = c.req.param('key');
  const env = c.env;
  const repo = c.get('repo');
  const user = c.get('user');

  if (!isValidBlobKey(key)) {
    return c.text('Invalid blob key parameter', 400);
  }

  if (!env.BLOBS) {
    return c.text('BLOBS storage binding not available', 503);
  }

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.text('Workspace not found or access denied', 404);
  }

  const rawCL = c.req.header('content-length');
  if (rawCL !== undefined) {
    const contentLength = Number(rawCL);
    if (!Number.isFinite(contentLength) || contentLength < 0) {
      return c.text('Invalid content-length header', 400);
    }
    if (contentLength > MAX_BLOB_SIZE_BYTES) {
      return c.text('Payload too large (maximum 50MB per blob)', 413);
    }
  }

  const rawMime = c.req.header('content-type') || 'application/octet-stream';
  const mime = sanitizeHeaderValue(rawMime, 100) || 'application/octet-stream';
  const body = await c.req.arrayBuffer();

  if (body.byteLength > MAX_BLOB_SIZE_BYTES) {
    return c.text('Payload too large (maximum 50MB per blob)', 413);
  }

  const r2Key = `workspaces/${workspaceId}/blobs/${key}`;
  await env.BLOBS.put(r2Key, body, {
    httpMetadata: { contentType: mime },
  });

  await repo.saveBlobMeta({
    workspace_id: workspaceId,
    key,
    mime_type: mime,
    size_bytes: body.byteLength,
    created_at: new Date().toISOString(),
  });

  return c.json({ success: true, key, size: body.byteLength });
});

// GET /api/workspaces/:workspaceId/blobs - List all blobs in workspace
blobRouter.get('/:workspaceId/blobs', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const repo = c.get('repo');
  const user = c.get('user');

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or access denied' }, 404);
  }

  const blobs = await repo.listBlobs(workspaceId);
  return c.json({ success: true, blobs });
});

// DELETE /api/workspaces/:workspaceId/blobs/:key - Delete blob from R2 and D1
blobRouter.delete('/:workspaceId/blobs/:key', async (c) => {
  const workspaceId = sanitizeString(c.req.param('workspaceId'), 100);
  const key = c.req.param('key');
  const env = c.env;
  const repo = c.get('repo');
  const user = c.get('user');

  if (!isValidBlobKey(key)) {
    return c.text('Invalid blob key parameter', 400);
  }

  const ws = await repo.getWorkspaceById(workspaceId, user?.id);
  if (!ws) {
    return c.json({ error: 'Workspace not found or access denied' }, 404);
  }

  if (env.BLOBS) {
    try {
      const r2Key = `workspaces/${workspaceId}/blobs/${key}`;
      await env.BLOBS.delete(r2Key);
    } catch (e) {}
  }

  const deleted = await repo.deleteBlobMeta(workspaceId, key);
  return c.json({ success: deleted });
});

