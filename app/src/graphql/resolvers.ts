import type { DbRepo } from '../db/repo';
import type { UserSession, Env } from '../types';

import { cleanPrototypes, sanitizeString } from '../utils/security';

export interface GraphQLContext {
  user: UserSession;
  repo: DbRepo;
  env: Env;
}

type WorkspaceRole = 'owner' | 'admin' | 'writer' | 'reader';

/** Returns true when the user may see the workspace (public, or any membership). */
async function hasWorkspaceAccess(ctx: GraphQLContext, workspaceId: string): Promise<boolean> {
  if (!workspaceId) return false;
  const userId = ctx.user?.id;
  if (!userId || userId === 'usr_anon' || userId === 'usr_anonymous') {
    const w = await ctx.repo.getWorkspaceById(workspaceId);
    return Boolean(w?.is_public);
  }
  const w = await ctx.repo.getWorkspaceById(workspaceId, userId);
  return Boolean(w);
}

/** Returns true when the user may mutate docs/blobs (owner, admin or writer). */
async function hasWriteAccess(ctx: GraphQLContext, workspaceId: string): Promise<boolean> {
  if (!workspaceId) return false;
  const userId = ctx.user?.id;
  if (!userId || userId === 'usr_anon' || userId === 'usr_anonymous') return false;
  const role: WorkspaceRole | null = await ctx.repo.getWorkspaceMemberRole(workspaceId, userId);
  return role === 'owner' || role === 'admin' || role === 'writer';
}

export const resolvers = {
  Query: {
    getCurrentUser: async (_: any, __: any, ctx: GraphQLContext) => {
      const user = ctx.user || { id: 'usr_anon', name: 'Anonymous', email: 'anon@pmtool', avatarUrl: '' };
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
        createdAt: new Date().toISOString(),
      };
    },

    serverConfig: async () => {
      return {
        version: '0.1.0-isolates',
        type: 'selfhosted',
        features: [],
        initialized: true,
      };
    },

    getWorkspaces: async (_: any, __: any, ctx: GraphQLContext) => {
      const userId = ctx.user?.id || 'usr_anon';
      const list = await ctx.repo.getUserWorkspaces(userId);
      return list.map(w => ({
        id: w.id,
        initialized: true,
        team: Boolean(w.is_team),
        public: Boolean(w.is_public),
        owner: {
          id: userId,
          name: ctx.user?.name || 'User',
          email: ctx.user?.email || '',
          createdAt: w.created_at,
        },
        createdAt: w.created_at,
      }));
    },

    getWorkspace: async (_: any, args: { id: string }, ctx: GraphQLContext) => {
      const id = args?.id ? sanitizeString(args.id, 100) : '';
      if (!id) return null;
      const userId = ctx.user?.id || 'usr_anon';
      const w = await ctx.repo.getWorkspaceById(id, userId);
      if (!w) return null;
      return {
        id: w.id,
        initialized: true,
        team: Boolean(w.is_team),
        public: Boolean(w.is_public),
        owner: {
          id: userId,
          name: ctx.user?.name || 'User',
          email: ctx.user?.email || '',
          createdAt: w.created_at,
        },
        createdAt: w.created_at,
      };
    },

    getWorkspacePageById: async (_: any, args: { workspaceId: string; pageId: string }, ctx: GraphQLContext) => {
      const workspaceId = args?.workspaceId ? sanitizeString(args.workspaceId, 100) : '';
      const pageId = args?.pageId ? sanitizeString(args.pageId, 100) : '';
      if (!(await hasWorkspaceAccess(ctx, workspaceId))) return null;
      const doc = await ctx.repo.getDocMeta(workspaceId, pageId);
      if (!doc) {
        return {
          id: pageId || 'doc_untitled',
          title: 'Untitled',
          mode: 'page',
          public: false,
          summary: '',
          defaultRole: 'writer',
        };
      }
      return {
        id: doc.id,
        title: doc.title,
        mode: doc.mode,
        public: Boolean(doc.is_public),
        summary: doc.summary || '',
        defaultRole: 'writer',
      };
    },

    getWorkspacePageMetaById: async (_: any, args: { id: string; pageId: string }, ctx: GraphQLContext) => {
      const workspaceId = args?.id ? sanitizeString(args.id, 100) : '';
      const pageId = args?.pageId ? sanitizeString(args.pageId, 100) : '';
      if (!(await hasWorkspaceAccess(ctx, workspaceId))) return null;
      const doc = await ctx.repo.getDocMeta(workspaceId, pageId);
      const now = new Date().toISOString();
      const fallbackId = ctx.user?.id || 'usr_anon';
      const fallbackName = ctx.user?.name || 'User';
      const fallbackEmail = ctx.user?.email || '';
      const createdById = doc?.created_by || fallbackId;
      const updatedById = doc?.updated_by || fallbackId;
      const [createdByUser, updatedByUser] = await Promise.all([
        ctx.repo.getUserById(createdById).catch(() => null),
        updatedById === createdById ? null : ctx.repo.getUserById(updatedById).catch(() => null),
      ]);
      return {
        createdAt: doc?.created_at || now,
        updatedAt: doc?.updated_at || now,
        createdBy: {
          id: createdById,
          name: createdByUser?.name || fallbackName,
          email: createdByUser?.email || fallbackEmail,
          createdAt: doc?.created_at || now,
        },
        updatedBy: {
          id: updatedById,
          name: (updatedByUser || createdByUser)?.name || fallbackName,
          email: (updatedByUser || createdByUser)?.email || fallbackEmail,
          createdAt: doc?.updated_at || now,
        },
      };
    },

    getDocSummary: async (_: any, args: { workspaceId: string; docId: string }, ctx: GraphQLContext) => {
      const workspaceId = args?.workspaceId ? sanitizeString(args.workspaceId, 100) : '';
      const docId = args?.docId ? sanitizeString(args.docId, 100) : '';
      if (!workspaceId || !docId) return '';
      if (!(await hasWorkspaceAccess(ctx, workspaceId))) return '';
      const doc = await ctx.repo.getDocMeta(workspaceId, docId);
      return doc?.summary || '';
    },

    listHistory: async () => {
      return [];
    },

    getDocRolePermissions: async (_: any, args: { workspaceId?: string }, ctx: GraphQLContext) => {
      const workspaceId = args?.workspaceId ? sanitizeString(args.workspaceId, 100) : '';
      const userId = ctx.user?.id;
      if (!workspaceId || !userId || userId === 'usr_anon' || userId === 'usr_anonymous') return 'reader';
      const role: WorkspaceRole | null = await ctx.repo.getWorkspaceMemberRole(workspaceId, userId);
      if (!role) return 'reader';
      return role === 'reader' ? 'reader' : 'writer';
    },

    getWorkspacePublicById: async (_: any, args: { id: string }, ctx: GraphQLContext) => {
      const id = args?.id ? sanitizeString(args.id, 100) : '';
      if (!id) return false;
      const w = await ctx.repo.getWorkspaceById(id);
      return Boolean(w?.is_public);
    },

    getWorkspacePublicPages: async (_: any, args: { id: string }, ctx: GraphQLContext) => {
      const id = args?.id ? sanitizeString(args.id, 100) : '';
      if (!id) return [];
      if (!(await hasWorkspaceAccess(ctx, id))) return [];
      const docs = await ctx.repo.getWorkspaceDocs(id);
      return docs.filter(d => Boolean(d.is_public)).map(d => ({
        id: d.id,
        title: d.title,
        mode: d.mode,
        public: true,
        summary: d.summary || '',
        defaultRole: 'reader',
      }));
    },

    listBlobs: async (_: any, args: { workspaceId: string }, ctx: GraphQLContext) => {
      const workspaceId = args?.workspaceId ? sanitizeString(args.workspaceId, 100) : '';
      if (!workspaceId) return [];
      if (!(await hasWorkspaceAccess(ctx, workspaceId))) return [];
      const blobs = await ctx.repo.listBlobs(workspaceId);
      return blobs.map(b => ({
        key: b.key,
        size: b.size_bytes,
        mime: b.mime_type,
        createdAt: b.created_at,
      }));
    },

    workspaceBlobQuota: async () => {
      // 10 GB quota per workspace
      return 10 * 1024 * 1024 * 1024;
    },
  },

  Mutation: {
    createWorkspace: async (_: any, __: any, ctx: GraphQLContext) => {
      const id = `ws_${Math.random().toString(36).substring(2, 10)}`;
      const userId = ctx.user?.id || 'usr_anon';
      const w = await ctx.repo.createWorkspace(id, 'My Workspace', userId, true, false);
      return {
        id: w.id,
        initialized: true,
        team: true,
        public: false,
        owner: {
          id: userId,
          name: ctx.user?.name || 'User',
          email: ctx.user?.email || '',
          createdAt: w.created_at,
        },
        createdAt: w.created_at,
      };
    },

    deleteWorkspace: async (_: any, args: { id: string }, ctx: GraphQLContext) => {
      const id = args?.id ? sanitizeString(args.id, 100) : '';
      if (!id) return false;
      const userId = ctx.user?.id || 'usr_anon';
      return await ctx.repo.deleteWorkspace(id, userId);
    },

    publishPage: async (_: any, args: { workspaceId: string; pageId: string; public: boolean }, ctx: GraphQLContext) => {
      const workspaceId = args?.workspaceId ? sanitizeString(args.workspaceId, 100) : '';
      const pageId = args?.pageId ? sanitizeString(args.pageId, 100) : '';
      if (!workspaceId || !pageId) {
        throw new Error('Missing workspaceId or pageId');
      }
      if (!(await hasWriteAccess(ctx, workspaceId))) {
        throw new Error('Unauthorized: writer role required to publish pages');
      }
      const userId = ctx.user?.id || 'usr_anon';
      const updated = await ctx.repo.upsertDocMeta({
        id: pageId,
        workspace_id: workspaceId,
        is_public: args.public ? 1 : 0,
        user_id: userId,
      });
      return {
        id: updated.id,
        title: updated.title,
        mode: updated.mode,
        public: Boolean(updated.is_public),
        summary: updated.summary || '',
        defaultRole: args.public ? 'reader' : 'writer',
      };
    },

    setWorkspacePublicById: async (_: any, args: { id: string; public: boolean }, ctx: GraphQLContext) => {
      const id = args?.id ? sanitizeString(args.id, 100) : '';
      if (!id) return false;
      const userId = ctx.user?.id;
      if (!userId || userId === 'usr_anon' || userId === 'usr_anonymous') return false;
      const role: WorkspaceRole | null = await ctx.repo.getWorkspaceMemberRole(id, userId);
      if (role !== 'owner') return false;
      return await ctx.repo.setWorkspacePublic(id, Boolean(args.public));
    },

    recoverDoc: async () => {
      return true;
    },

    createBlobUpload: async (_: any, args: { workspaceId: string; key: string; size: number; mime: string }) => {
      return {
        method: 'GRAPHQL',
        alreadyUploaded: false,
        uploadUrl: null,
        uploadId: null,
        partSize: null,
      };
    },

    setBlob: async (_: any, args: { workspaceId: string; key: string; mime: string; blob?: any }, ctx: GraphQLContext) => {
      const workspaceId = args?.workspaceId ? sanitizeString(args.workspaceId, 100) : '';
      const key = args?.key ? sanitizeString(args.key, 500) : '';
      if (!workspaceId || !key) throw new Error('Missing workspaceId or key');
      if (!(await hasWriteAccess(ctx, workspaceId))) throw new Error('Unauthorized: writer role required');
      await ctx.repo.saveBlobMeta({
        workspace_id: workspaceId,
        key: key,
        mime_type: sanitizeString(args.mime || 'application/octet-stream', 100),
        size_bytes: 1024,
        created_at: new Date().toISOString(),
      });
      return true;
    },

    deleteBlob: async (_: any, args: { workspaceId: string; key: string }, ctx: GraphQLContext) => {
      const workspaceId = args?.workspaceId ? sanitizeString(args.workspaceId, 100) : '';
      const key = args?.key ? sanitizeString(args.key, 500) : '';
      if (!workspaceId || !key) return false;
      if (!(await hasWriteAccess(ctx, workspaceId))) return false;
      const r2Key = `workspaces/${workspaceId}/blobs/${key}`;
      if (ctx.env.BLOBS) {
        try {
          await ctx.env.BLOBS.delete(r2Key);
        } catch (e) {}
      }
      return await ctx.repo.deleteBlobMeta(workspaceId, key);
    },

    releaseDeletedBlobs: async () => {
      return true;
    },
  },
};

/**
 * Lightweight, zero-overhead GraphQL query router that executes operations without
 * heavy runtime AST compilers — optimized specifically for V8 Isolates performance!
 */
export async function handleGraphQLRequest(
  body: { query?: string; operationName?: string; variables?: any },
  ctx: GraphQLContext
): Promise<any> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { data: {}, errors: [{ message: 'Invalid JSON request body' }] };
  }

  const { query, operationName, variables = {} } = body;

  if (!query || typeof query !== 'string' || query.length > 65536) {
    return { data: {}, errors: [{ message: 'GraphQL query must be a string under 64KB' }] };
  }

  const safeVariables = (variables && typeof variables === 'object' && !Array.isArray(variables))
    ? cleanPrototypes(variables)
    : {};

  const res: { data?: any; errors?: any[] } = { data: {} };

  try {
    if (query.includes('getCurrentUser')) {
      res.data.getCurrentUser = await resolvers.Query.getCurrentUser(null, safeVariables, ctx);
    }
    if (query.includes('serverConfig')) {
      res.data.serverConfig = await resolvers.Query.serverConfig();
    }
    if (query.includes('getWorkspaces')) {
      res.data.getWorkspaces = await resolvers.Query.getWorkspaces(null, safeVariables, ctx);
    }
    if (query.includes('getWorkspace(') || query.includes('getWorkspace (')) {
      const match = query.match(/getWorkspace\s*\(\s*id\s*:\s*"([^"]+)"/);
      const args = match ? { id: match[1], ...safeVariables } : safeVariables;
      res.data.getWorkspace = await resolvers.Query.getWorkspace(null, args, ctx);
    }
    if (query.includes('getWorkspacePageById')) {
      const wsMatch = query.match(/workspaceId\s*:\s*"([^"]+)"/);
      const pageMatch = query.match(/pageId\s*:\s*"([^"]+)"/);
      const args = {
        workspaceId: wsMatch ? wsMatch[1] : safeVariables?.workspaceId,
        pageId: pageMatch ? pageMatch[1] : safeVariables?.pageId,
        ...safeVariables,
      };
      res.data.getWorkspacePageById = await resolvers.Query.getWorkspacePageById(null, args, ctx);
    }
    if (query.includes('getWorkspacePageMetaById')) {
      const idMatch = query.match(/id\s*:\s*"([^"]+)"/);
      const pageMatch = query.match(/pageId\s*:\s*"([^"]+)"/);
      const args = {
        id: idMatch ? idMatch[1] : safeVariables?.id,
        pageId: pageMatch ? pageMatch[1] : safeVariables?.pageId,
        ...safeVariables,
      };
      res.data.getWorkspacePageMetaById = await resolvers.Query.getWorkspacePageMetaById(null, args, ctx);
    }
    if (query.includes('listBlobs')) {
      const wsMatch = query.match(/workspaceId\s*:\s*"([^"]+)"/);
      const args = { workspaceId: wsMatch ? wsMatch[1] : safeVariables?.workspaceId, ...safeVariables };
      res.data.listBlobs = await resolvers.Query.listBlobs(null, args, ctx);
    }
    if (query.includes('workspaceBlobQuota')) {
      res.data.workspaceBlobQuota = await resolvers.Query.workspaceBlobQuota();
    }
    if (query.includes('createWorkspace')) {
      res.data.createWorkspace = await resolvers.Mutation.createWorkspace(null, safeVariables, ctx);
    }
    if (query.includes('deleteWorkspace')) {
      const idMatch = query.match(/id\s*:\s*"([^"]+)"/);
      const args = { id: idMatch ? idMatch[1] : safeVariables?.id, ...safeVariables };
      res.data.deleteWorkspace = await resolvers.Mutation.deleteWorkspace(null, args, ctx);
    }
    if (query.includes('publishPage')) {
      const wsMatch = query.match(/workspaceId\s*:\s*"([^"]+)"/);
      const pageMatch = query.match(/pageId\s*:\s*"([^"]+)"/);
      const pubMatch = query.match(/public\s*:\s*(true|false)/);
      const args = {
        workspaceId: wsMatch ? wsMatch[1] : safeVariables?.workspaceId,
        pageId: pageMatch ? pageMatch[1] : safeVariables?.pageId,
        public: pubMatch ? pubMatch[1] === 'true' : Boolean(safeVariables?.public),
        ...safeVariables,
      };
      res.data.publishPage = await resolvers.Mutation.publishPage(null, args, ctx);
    }
    if (query.includes('createBlobUpload')) {
      res.data.createBlobUpload = await resolvers.Mutation.createBlobUpload(null, safeVariables);
    }
    if (query.includes('setBlob')) {
      res.data.setBlob = await resolvers.Mutation.setBlob(null, safeVariables, ctx);
    }
    if (query.includes('deleteBlob')) {
      const wsMatch = query.match(/workspaceId\s*:\s*"([^"]+)"/);
      const keyMatch = query.match(/key\s*:\s*"([^"]+)"/);
      const args = {
        workspaceId: wsMatch ? wsMatch[1] : safeVariables?.workspaceId,
        key: keyMatch ? keyMatch[1] : safeVariables?.key,
        ...safeVariables,
      };
      res.data.deleteBlob = await resolvers.Mutation.deleteBlob(null, args, ctx);
    }

    // Default fallback if no specific root fields matched
    if (Object.keys(res.data).length === 0) {
      if (query.includes('currentUser')) {
        res.data.currentUser = await resolvers.Query.getCurrentUser(null, safeVariables, ctx);
      }
    }

    return res;
  } catch (err: any) {
    return {
      data: res.data,
      errors: [{ message: err?.message || 'Internal GraphQL error' }],
    };
  }
}

