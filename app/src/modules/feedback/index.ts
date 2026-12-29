/**
 * Feedback, Performance & EOS People Analyzer Module
 * 
 * Main entry point exporting:
 * - Domain types & interfaces
 * - Pure calculation services (People Analyzer, Strikes, Linter, Surveys, Conversations)
 * - Storage repositories (D1 and in-memory)
 * - Hono REST router (/api/feedback)
 * - Module factory createFeedbackEngine()
 */

import type { D1Database } from '@cloudflare/workers-types';
import { FeedbackDbRepo, MemoryFeedbackRepo, type FeedbackRepository } from './db/repository';
import { feedbackRouter } from './router/feedback-router';
import { ConversationService } from './services/conversations';

export * from './types';
export * from './services/people-analyzer';
export * from './services/strikes';
export * from './services/linguistic-linter';
export * from './services/surveys';
export * from './services/conversations';
export * from './db/repository';
export * from './router/feedback-router';

export interface CreateFeedbackEngineConfig {
  d1Database?: D1Database;
}

export interface FeedbackEngine {
  repository: FeedbackRepository;
  conversationService: ConversationService;
  router: typeof feedbackRouter;
}

/**
 * Factory function to instantiate a fully configured FeedbackEngine
 * for Cloudflare Workers or in-memory testing.
 */
export function createFeedbackEngine(config: CreateFeedbackEngineConfig = {}): FeedbackEngine {
  const repository: FeedbackRepository = config.d1Database
    ? new FeedbackDbRepo(config.d1Database)
    : new MemoryFeedbackRepo();

  const conversationService = new ConversationService(config.d1Database);

  return {
    repository,
    conversationService,
    router: feedbackRouter,
  };
}
