/**
 * EOS Three-Strike Progression State Machine
 * 
 * Manages formal progressive discipline and coaching intervals:
 * - Strike 1: Expectations & 30-day coaching window
 * - Strike 2: Formal escalation & final 30-day warning
 * - Strike 3: Reassignment or transition
 */

import type { StrikeReasonType, StrikeRecord, StrikeResolutionType } from '../types';

export function createStrike(
  employeeId: string,
  level: 1 | 2 | 3,
  reasonType: StrikeReasonType,
  openedAtDate: Date = new Date(),
  options?: Partial<StrikeRecord>
): StrikeRecord {
  const targetDate = new Date(openedAtDate.getTime() + 30 * 24 * 60 * 60 * 1000);
  return {
    id: options?.id || `strk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    workspaceId: options?.workspaceId || 'ws_main',
    employeeId,
    managerId: options?.managerId,
    evaluationId: options?.evaluationId,
    strikeLevel: level,
    reasonType,
    issueDescription: options?.issueDescription || 'Performance or cultural alignment below The Bar',
    expectations: options?.expectations,
    actionPlan: options?.actionPlan,
    openedAt: openedAtDate.toISOString(),
    targetReviewDate: targetDate.toISOString(),
    status: 'active',
    createdAt: openedAtDate.toISOString(),
  };
}

export function escalateStrike(current: StrikeRecord, escalateDate: Date = new Date()): StrikeRecord {
  if (current.status !== 'active') {
    throw new Error(`Cannot escalate strike with status '${current.status}'. Only active strikes can be escalated.`);
  }

  if (current.strikeLevel >= 3) {
    throw new Error('Cannot escalate beyond Strike 3. Action must be taken.');
  }

  current.status = 'escalated';
  const nextLevel = (current.strikeLevel + 1) as 2 | 3;

  return createStrike(current.employeeId, nextLevel, current.reasonType, escalateDate, {
    workspaceId: current.workspaceId,
    managerId: current.managerId,
    evaluationId: current.evaluationId,
    issueDescription: current.issueDescription,
    expectations: current.expectations,
    actionPlan: current.actionPlan,
  });
}

export function resolveStrike(
  current: StrikeRecord,
  resolutionType: StrikeResolutionType = 'cleared',
  notes?: string
): StrikeRecord {
  current.status = resolutionType === 'reassigned' || resolutionType === 'separated'
    ? 'transitioned'
    : 'resolved';
  current.resolutionType = resolutionType;
  current.resolutionNotes = notes;
  current.resolvedAt = new Date().toISOString();
  return current;
}
