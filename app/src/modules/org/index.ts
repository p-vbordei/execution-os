/**
 * Org-Engine & EOS Accountability Chart Module
 * 
 * Main module entry point exporting:
 * - Domain types & validation logic
 * - Layout calculators (WASM & pure TypeScript fallback)
 * - Standalone SVG exporter
 * - Storage repositories (D1 and in-memory)
 * - Hono REST router (/api/workspaces/:ws/org & /api/org)
 * - Factory function createOrgEngine()
 */

import type { D1Database } from '@cloudflare/workers-types';
import { OrgDbRepo, MemoryOrgRepo, type OrgRepository } from './db/repository';
import { orgRouter } from './routes/org-router';

export * from './types';
export * from './engine/layout-fallback';
export * from './engine/transformer';
export * from './engine/wasm';
export * from './engine/svg-exporter';
export * from './db/repository';
export * from './routes/org-router';

export interface CreateOrgEngineConfig {
  d1Database?: D1Database;
}

export interface OrgEngine {
  repository: OrgRepository;
  router: typeof orgRouter;
}

/**
 * Factory function to instantiate a fully configured OrgEngine
 * for Cloudflare Workers or in-memory testing.
 */
export function createOrgEngine(config: CreateOrgEngineConfig = {}): OrgEngine {
  const repository: OrgRepository = config.d1Database
    ? new OrgDbRepo(config.d1Database)
    : new MemoryOrgRepo();

  return {
    repository,
    router: orgRouter,
  };
}
