/**
 * E2E Test Harness & Authoritative Reference Oracle
 * 
 * Provides deterministic test environments, domain oracles, cryptographic helpers,
 * availability calculators, EOS People Analyzer evaluators, and Org layout validators
 * conforming to ORIGINAL_REQUEST.md, PROJECT.md, and Surveyor Reports 1, 2, and 3.
 */

import { FakeD1Database } from '../../../fakes/fake-d1';
import { FakeR2Bucket } from '../../../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../../../fakes/fake-do';
import type { Env } from '../../../src/types';

// =============================================================================
// 1. Environment & Database Factory
// =============================================================================

export interface TestContext {
  env: Env;
  fakeDb: FakeD1Database;
  fakeR2: FakeR2Bucket;
}

export function createTestEnv(): TestContext {
  const fakeDb = new FakeD1Database();
  const fakeR2 = new FakeR2Bucket();
  const env: Env = {
    DB: fakeDb as any,
    BLOBS: fakeR2 as any,
    WORKSPACE_SYNC: null as any,
    ENVIRONMENT: 'test',
    APP_NAME: 'PMTool-E2E',
    ...({
      CALENDAR_ENCRYPTION_KEY: 'test-e2e-super-secret-key-32-bytes-long!',
      GOOGLE_CLIENT_ID: 'mock-google-client-id',
      GOOGLE_CLIENT_SECRET: 'mock-google-client-secret',
      MICROSOFT_CLIENT_ID: 'mock-ms-client-id',
      MICROSOFT_CLIENT_SECRET: 'mock-ms-client-secret',
    } as any),
  };
  env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
  return { env, fakeDb, fakeR2 };
}

/**
 * Checks if a response came from a live mounted JSON API sub-router
 * rather than falling through to the SPA index.html asset handler.
 */
export function isLiveApiRoute(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return res.status !== 404 && ct.includes('application/json');
}

// =============================================================================
// 2. Web Crypto AES-256-GCM Reference Oracle (RFC 5116 / W3C SubtleCrypto)
// =============================================================================

export async function getCryptoKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = enc.encode(secret);
  const hash = await crypto.subtle.digest('SHA-256', keyMaterial);
  return await crypto.subtle.importKey(
    'raw',
    hash,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptToken(plaintext: string, secret: string): Promise<string> {
  if (!plaintext) return '';
  const key = await getCryptoKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);

  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );

  const combined = new Uint8Array(iv.length + ciphertext.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(ciphertext), iv.length);

  let binary = '';
  for (let i = 0; i < combined.byteLength; i++) {
    binary += String.fromCharCode(combined[i]);
  }
  return btoa(binary);
}

export async function decryptToken(encryptedBase64: string, secret: string): Promise<string> {
  if (!encryptedBase64) return '';
  const key = await getCryptoKey(secret);
  const binary = atob(encryptedBase64);
  const combined = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    combined[i] = binary.charCodeAt(i);
  }

  if (combined.length < 13) {
    throw new Error('Invalid encrypted token payload: data too short');
  }

  const iv = combined.slice(0, 12);
  const data = combined.slice(12);

  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    data
  );

  return new TextDecoder().decode(decrypted);
}

export function encodeOAuthState(data: Record<string, unknown>): string {
  const json = JSON.stringify(data);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function decodeOAuthState<T = any>(state: string): T {
  let base64 = state.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const json = new TextDecoder().decode(bytes);
  return JSON.parse(json);
}

// =============================================================================
// 3. Availability & Interval Arithmetic Reference Oracle
// =============================================================================

export interface TimeInterval {
  startMs: number;
  endMs: number;
}

export interface WorkingHoursRule {
  dayOfWeek: number; // 1 = Monday .. 7 = Sunday
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
}

export function mergeIntervals(intervals: TimeInterval[]): TimeInterval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.startMs - b.startMs);
  const merged: TimeInterval[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    const last = merged[merged.length - 1];

    if (current.startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, current.endMs);
    } else {
      merged.push({ ...current });
    }
  }

  return merged;
}

export function subtractIntervals(base: TimeInterval, blockedList: TimeInterval[]): TimeInterval[] {
  let freeList: TimeInterval[] = [base];

  for (const block of blockedList) {
    const nextFree: TimeInterval[] = [];
    for (const f of freeList) {
      if (block.endMs <= f.startMs || block.startMs >= f.endMs) {
        nextFree.push(f);
        continue;
      }
      if (block.startMs > f.startMs) {
        nextFree.push({ startMs: f.startMs, endMs: block.startMs });
      }
      if (block.endMs < f.endMs) {
        nextFree.push({ startMs: block.endMs, endMs: f.endMs });
      }
    }
    freeList = nextFree;
  }

  return freeList;
}

export function generateWorkingWindows(
  startRangeMs: number,
  endRangeMs: number,
  rules: WorkingHoursRule[]
): TimeInterval[] {
  const windows: TimeInterval[] = [];
  const startDate = new Date(startRangeMs);
  const endDate = new Date(endRangeMs);

  const curr = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate()));
  const endLimit = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate(), 23, 59, 59, 999));

  while (curr.getTime() <= endLimit.getTime()) {
    const jsDay = curr.getUTCDay();
    const isoDay = jsDay === 0 ? 7 : jsDay;

    for (const rule of rules) {
      if (rule.dayOfWeek === isoDay) {
        const wStart = Date.UTC(curr.getUTCFullYear(), curr.getUTCMonth(), curr.getUTCDate(), rule.startHour, rule.startMinute, 0);
        const wEnd = Date.UTC(curr.getUTCFullYear(), curr.getUTCMonth(), curr.getUTCDate(), rule.endHour, rule.endMinute, 0);
        const clampedStart = Math.max(wStart, startRangeMs);
        const clampedEnd = Math.min(wEnd, endRangeMs);
        if (clampedStart < clampedEnd) {
          windows.push({ startMs: clampedStart, endMs: clampedEnd });
        }
      }
    }
    curr.setUTCDate(curr.getUTCDate() + 1);
  }

  return windows;
}

export function calculateFreeSlots(
  startRangeMs: number,
  endRangeMs: number,
  workingRules: WorkingHoursRule[],
  busySlots: TimeInterval[],
  slotDurationMinutes: number,
  bufferBeforeMinutes = 0,
  bufferAfterMinutes = 0
): TimeInterval[] {
  const workingWindows = generateWorkingWindows(startRangeMs, endRangeMs, workingRules);
  const expandedBusy: TimeInterval[] = busySlots.map((b) => ({
    startMs: b.startMs - bufferBeforeMinutes * 60 * 1000,
    endMs: b.endMs + bufferAfterMinutes * 60 * 1000,
  }));
  const mergedBusy = mergeIntervals(expandedBusy);

  const rawFreeWindows: TimeInterval[] = [];
  for (const win of workingWindows) {
    const sliced = subtractIntervals(win, mergedBusy);
    rawFreeWindows.push(...sliced);
  }

  const slotDurationMs = slotDurationMinutes * 60 * 1000;
  const discreteSlots: TimeInterval[] = [];

  for (const freeWin of rawFreeWindows) {
    let curr = freeWin.startMs;
    while (curr + slotDurationMs <= freeWin.endMs) {
      discreteSlots.push({ startMs: curr, endMs: curr + slotDurationMs });
      curr += slotDurationMs;
    }
  }

  return discreteSlots;
}

export function intersectAvailabilities(attendeeSlots: TimeInterval[][]): TimeInterval[] {
  if (attendeeSlots.length === 0) return [];
  if (attendeeSlots.length === 1) return attendeeSlots[0];

  let mutual = attendeeSlots[0];
  for (let i = 1; i < attendeeSlots.length; i++) {
    const nextList = attendeeSlots[i];
    const intersected: TimeInterval[] = [];

    for (const a of mutual) {
      for (const b of nextList) {
        const start = Math.max(a.startMs, b.startMs);
        const end = Math.min(a.endMs, b.endMs);
        if (start < end) {
          intersected.push({ startMs: start, endMs: end });
        }
      }
    }
    mutual = mergeIntervals(intersected);
  }

  return mutual;
}

// =============================================================================
// 4. EOS People Analyzer Reference Oracle
// =============================================================================

export type CoreValueMark = '+' | '+/-' | '-';
export type GwcMark = 'Y' | 'N';

export interface CoreValueEval {
  value: string;
  self: CoreValueMark;
  manager: CoreValueMark;
  notes?: string;
}

export interface RoleGwcEval {
  role: string;
  g: GwcMark;
  w: GwcMark;
  c: GwcMark;
  notes?: string;
}

export interface BarStandard {
  minPlus: number;
  maxPlusMinus: number;
  maxMinus: number;
  requireAllGwcYes: boolean;
}

export const DEFAULT_BAR_STANDARD: BarStandard = {
  minPlus: 3,
  maxPlusMinus: 2,
  maxMinus: 0,
  requireAllGwcYes: true,
};

export type EmployeeClassification =
  | 'right_person_right_seat'
  | 'right_person_wrong_seat'
  | 'wrong_person_right_seat'
  | 'wrong_person_wrong_seat';

export interface PeopleAnalyzerResult {
  plusCount: number;
  plusMinusCount: number;
  minusCount: number;
  meetsCoreValues: boolean;
  meetsGwc: boolean;
  meetsTheBar: boolean;
  classification: EmployeeClassification;
}

export function evaluatePeopleAnalyzer(
  coreValues: CoreValueEval[],
  rolesGwc: RoleGwcEval[],
  bar: BarStandard = DEFAULT_BAR_STANDARD
): PeopleAnalyzerResult {
  let plusCount = 0;
  let plusMinusCount = 0;
  let minusCount = 0;

  for (const cv of coreValues) {
    const mark = cv.manager; // Manager evaluation determines official standing
    if (mark === '+') plusCount++;
    else if (mark === '+/-') plusMinusCount++;
    else if (mark === '-') minusCount++;
  }

  const meetsCoreValues =
    plusCount >= bar.minPlus &&
    plusMinusCount <= bar.maxPlusMinus &&
    minusCount <= bar.maxMinus;

  let meetsGwc = true;
  if (rolesGwc.length === 0 && bar.requireAllGwcYes) {
    meetsGwc = false;
  } else {
    for (const r of rolesGwc) {
      if (r.g !== 'Y' || r.w !== 'Y' || r.c !== 'Y') {
        meetsGwc = false;
        break;
      }
    }
  }

  const meetsTheBar = meetsCoreValues && meetsGwc;

  let classification: EmployeeClassification;
  if (meetsCoreValues && meetsGwc) {
    classification = 'right_person_right_seat';
  } else if (meetsCoreValues && !meetsGwc) {
    classification = 'right_person_wrong_seat';
  } else if (!meetsCoreValues && meetsGwc) {
    classification = 'wrong_person_right_seat';
  } else {
    classification = 'wrong_person_wrong_seat';
  }

  return {
    plusCount,
    plusMinusCount,
    minusCount,
    meetsCoreValues,
    meetsGwc,
    meetsTheBar,
    classification,
  };
}

// =============================================================================
// 5. EOS Three-Strike Progression State Machine Oracle
// =============================================================================

export interface StrikeRecord {
  id: string;
  employeeId: string;
  strikeLevel: 1 | 2 | 3;
  reasonType: 'core_values' | 'gwc' | 'both';
  openedAt: string; // ISO string
  targetReviewDate: string; // ISO string (openedAt + 30 days)
  status: 'active' | 'resolved' | 'escalated' | 'transitioned';
  resolutionType?: 'cleared' | 'reassigned' | 'separated';
}

export function createStrike(
  employeeId: string,
  level: 1 | 2 | 3,
  reasonType: 'core_values' | 'gwc' | 'both',
  openedAtDate: Date = new Date()
): StrikeRecord {
  const targetDate = new Date(openedAtDate.getTime() + 30 * 24 * 60 * 60 * 1000);
  return {
    id: `strk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    employeeId,
    strikeLevel: level,
    reasonType,
    openedAt: openedAtDate.toISOString(),
    targetReviewDate: targetDate.toISOString(),
    status: 'active',
  };
}

export function escalateStrike(current: StrikeRecord, escalateDate: Date = new Date()): StrikeRecord {
  if (current.strikeLevel >= 3) {
    throw new Error('Cannot escalate beyond Strike 3. Action must be taken.');
  }
  const nextLevel = (current.strikeLevel + 1) as 2 | 3;
  current.status = 'escalated';
  return createStrike(current.employeeId, nextLevel, current.reasonType, escalateDate);
}

// =============================================================================
// 6. Cameron Herold Linguistic Linter Oracle
// =============================================================================

const ABSOLUTIST_TERMS = [
  'never',
  'always',
  'nobody',
  'nothing',
  'everyone',
  'impossible',
  'niciodată',
  'mereu',
  'nimeni',
  'nimic',
  'toți',
  'totdeauna',
];

export function checkAbsolutistLanguage(text: string): {
  hasAbsolutist: boolean;
  detected: string[];
  warning?: string;
} {
  const lower = text.toLowerCase();
  const detected: string[] = [];

  for (const term of ABSOLUTIST_TERMS) {
    const regex = new RegExp(`\\b${term}\\b`, 'i');
    if (regex.test(lower)) {
      detected.push(term);
    }
  }

  if (detected.length > 0) {
    return {
      hasAbsolutist: true,
      detected,
      warning: `Cameron Herold Coaching Warning: Found absolutist terms (${detected.join(
        ', '
      )}). Consider framing feedback around specific observed situations (SBI) rather than broad generalizations.`,
    };
  }

  return { hasAbsolutist: false, detected };
}

// =============================================================================
// 7. Pulse Survey Anonymity Threshold Oracle
// =============================================================================

export interface SurveyAggregationResult {
  surveyId: string;
  count: number;
  hidden: boolean;
  averages?: number[];
  message?: string;
}

export function aggregateSurveyResponses(
  surveyId: string,
  questionsCount: number,
  responses: number[][],
  anonymityThreshold = 3
): SurveyAggregationResult {
  const count = responses.length;
  if (count < anonymityThreshold) {
    return {
      surveyId,
      count,
      hidden: true,
      message: `Results are veiled until at least ${anonymityThreshold} responses are submitted to protect respondent privacy.`,
    };
  }

  const averages: number[] = [];
  for (let q = 0; q < questionsCount; q++) {
    const sum = responses.reduce((acc, r) => acc + (r[q] || 0), 0);
    averages.push(Math.round((sum / count) * 100) / 100);
  }

  return {
    surveyId,
    count,
    hidden: false,
    averages,
  };
}

// =============================================================================
// 8. Org-Engine Accountability Chart Layout Oracle
// =============================================================================

export interface OrgSeatNode {
  id: string;
  title: string;
  seatType: 'visionary' | 'integrator' | 'functional' | 'departmental';
  department: string;
  assigneeName?: string;
  assigneeAvatar?: string;
  roles: string[];
  parentSeatId?: string;
  children?: OrgSeatNode[];
}

export interface BoundingBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function validateSeatRolesCount(roles: string[]): boolean {
  return roles.length <= 5;
}

export function detectBoundingBoxCollisions(boxes: BoundingBox[]): {
  collisionCount: number;
  collisions: [string, string][];
} {
  const collisions: [string, string][] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const noOverlap =
        a.x + a.width <= b.x ||
        b.x + b.width <= a.x ||
        a.y + a.height <= b.y ||
        b.y + b.height <= a.y;
      if (!noOverlap) {
        collisions.push([a.id, b.id]);
      }
    }
  }
  return { collisionCount: collisions.length, collisions };
}

export function computeHierarchicalLayout(
  root: OrgSeatNode,
  cardWidth = 240,
  cardHeight = 140,
  horizontalSpacing = 40,
  verticalSpacing = 80
): { nodes: BoundingBox[]; totalWidth: number; totalHeight: number } {
  const nodes: BoundingBox[] = [];

  function measureSubtree(node: OrgSeatNode): number {
    if (!node.children || node.children.length === 0) {
      return cardWidth;
    }
    const childrenWidth = node.children.reduce(
      (sum, child) => sum + measureSubtree(child),
      0
    );
    const totalSpacing = (node.children.length - 1) * horizontalSpacing;
    return Math.max(cardWidth, childrenWidth + totalSpacing);
  }

  function layoutNode(node: OrgSeatNode, left: number, y: number): void {
    const subtreeWidth = measureSubtree(node);
    const nodeX = left + (subtreeWidth - cardWidth) / 2;
    nodes.push({
      id: node.id,
      x: Math.round(nodeX),
      y: Math.round(y),
      width: cardWidth,
      height: cardHeight,
    });

    if (node.children && node.children.length > 0) {
      let currentLeft = left;
      for (const child of node.children) {
        const childWidth = measureSubtree(child);
        layoutNode(child, currentLeft, y + cardHeight + verticalSpacing);
        currentLeft += childWidth + horizontalSpacing;
      }
    }
  }

  layoutNode(root, 0, 0);

  let maxX = 0;
  let maxY = 0;
  for (const n of nodes) {
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }

  return { nodes, totalWidth: maxX, totalHeight: maxY };
}
