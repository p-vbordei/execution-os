import type {
  AvailabilityQuery,
  FreeBusySlot,
  TimeInterval,
  TimeSlot,
  WorkingHoursRule,
} from '../types';

interface InternalInterval {
  startMs: number;
  endMs: number;
}

export function mergeIntervals(intervals: InternalInterval[]): InternalInterval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.startMs - b.startMs);
  const merged: InternalInterval[] = [sorted[0]];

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

export function subtractIntervals(base: InternalInterval, blockedList: InternalInterval[]): InternalInterval[] {
  let freeList: InternalInterval[] = [base];

  for (const block of blockedList) {
    const nextFree: InternalInterval[] = [];
    for (const f of freeList) {
      // No overlap
      if (block.endMs <= f.startMs || block.startMs >= f.endMs) {
        nextFree.push(f);
        continue;
      }

      // Left remaining piece
      if (block.startMs > f.startMs) {
        nextFree.push({ startMs: f.startMs, endMs: block.startMs });
      }

      // Right remaining piece
      if (block.endMs < f.endMs) {
        nextFree.push({ startMs: block.endMs, endMs: f.endMs });
      }
    }
    freeList = nextFree;
  }

  return freeList;
}

/**
 * Generates working windows in milliseconds for the given date range and working hours config
 */
export function generateWorkingWindows(
  startRangeMs: number,
  endRangeMs: number,
  rules: WorkingHoursRule[]
): InternalInterval[] {
  const windows: InternalInterval[] = [];
  const startDate = new Date(startRangeMs);
  const endDate = new Date(endRangeMs);

  const curr = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate()));
  const endLimit = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate(), 23, 59, 59, 999));

  while (curr.getTime() <= endLimit.getTime()) {
    const jsDay = curr.getUTCDay();
    const isoDay = jsDay === 0 ? 7 : jsDay; // 1 = Monday .. 7 = Sunday

    for (const rule of rules) {
      if (rule.dayOfWeek === isoDay) {
        const wStart = Date.UTC(
          curr.getUTCFullYear(),
          curr.getUTCMonth(),
          curr.getUTCDate(),
          rule.startHour,
          rule.startMinute,
          0
        );
        const wEnd = Date.UTC(
          curr.getUTCFullYear(),
          curr.getUTCMonth(),
          curr.getUTCDate(),
          rule.endHour,
          rule.endMinute,
          0
        );

        const clampedStart = Math.max(wStart, startRangeMs);
        const clampedEnd = Math.min(wEnd, endRangeMs);

        if (clampedStart < clampedEnd) {
          windows.push({ startMs: clampedStart, endMs: clampedEnd });
        }
      }
    }

    curr.setUTCDate(curr.getUTCDate() + 1);
  }

  return mergeIntervals(windows);
}

/**
 * Overloaded calculateFreeSlots supporting both query object and numeric arguments
 */
export function calculateFreeSlots(query: AvailabilityQuery): TimeSlot[];
export function calculateFreeSlots(
  startMs: number,
  endMs: number,
  workingRules: WorkingHoursRule[],
  busySlots: Array<{ startMs: number; endMs: number } | FreeBusySlot>,
  slotDurationMinutes: number,
  bufferBeforeMinutes?: number,
  bufferAfterMinutes?: number
): TimeInterval[];
export function calculateFreeSlots(
  arg1: AvailabilityQuery | number,
  arg2?: number,
  arg3?: WorkingHoursRule[],
  arg4?: Array<{ startMs: number; endMs: number } | FreeBusySlot>,
  arg5?: number,
  arg6?: number,
  arg7?: number
): any {
  if (typeof arg1 === 'number') {
    // Numeric interval mode
    const startRangeMs = arg1;
    const endRangeMs = arg2!;
    const rules = arg3 || [];
    const busySlots = arg4 || [];
    const slotDurationMinutes = arg5 ?? 30;
    const bufferBeforeMs = (arg6 || 0) * 60 * 1000;
    const bufferAfterMs = (arg7 || 0) * 60 * 1000;

    if (startRangeMs >= endRangeMs || slotDurationMinutes <= 0 || rules.length === 0) {
      return [];
    }

    const blocked: InternalInterval[] = busySlots.map((b: any) => {
      const bStart = typeof b.startMs === 'number' ? b.startMs : new Date(b.start).getTime();
      const bEnd = typeof b.endMs === 'number' ? b.endMs : new Date(b.end).getTime();
      return {
        startMs: bStart - bufferBeforeMs,
        endMs: bEnd + bufferAfterMs,
      };
    });

    const mergedBlocked = mergeIntervals(blocked);
    const workingWindows = generateWorkingWindows(startRangeMs, endRangeMs, rules);

    const available: InternalInterval[] = [];
    for (const w of workingWindows) {
      const free = subtractIntervals(w, mergedBlocked);
      available.push(...free);
    }

    const slotDurationMs = slotDurationMinutes * 60 * 1000;
    const slots: TimeInterval[] = [];

    for (const interval of available) {
      let curr = interval.startMs;
      while (curr + slotDurationMs <= interval.endMs) {
        slots.push({
          startMs: curr,
          endMs: curr + slotDurationMs,
        });
        curr += slotDurationMs;
      }
    }

    return slots;
  }

  // Object query mode
  const query = arg1 as AvailabilityQuery;
  const startRangeMs = new Date(query.startRange).getTime();
  const endRangeMs = new Date(query.endRange).getTime();

  if (startRangeMs >= endRangeMs || query.slotDurationMinutes <= 0) {
    return [];
  }

  const bufferBeforeMs = (query.bufferBeforeMinutes || 0) * 60 * 1000;
  const bufferAfterMs = (query.bufferAfterMinutes || 0) * 60 * 1000;

  const blockedIntervals: InternalInterval[] = (query.busySlots || []).map((b) => ({
    startMs: new Date(b.start).getTime() - bufferBeforeMs,
    endMs: new Date(b.end).getTime() + bufferAfterMs,
  }));

  const mergedBlocked = mergeIntervals(blockedIntervals);

  const workingWindows = query.workingHours && query.workingHours.length > 0
    ? generateWorkingWindows(startRangeMs, endRangeMs, query.workingHours)
    : [{ startMs: startRangeMs, endMs: endRangeMs }];

  const availableIntervals: InternalInterval[] = [];
  for (const window of workingWindows) {
    const free = subtractIntervals(window, mergedBlocked);
    availableIntervals.push(...free);
  }

  const slotDurationMs = query.slotDurationMinutes * 60 * 1000;
  const slots: TimeSlot[] = [];

  for (const interval of availableIntervals) {
    let curr = interval.startMs;
    while (curr + slotDurationMs <= interval.endMs) {
      const slotEnd = curr + slotDurationMs;
      slots.push({
        start: new Date(curr).toISOString(),
        end: new Date(slotEnd).toISOString(),
      });
      curr = slotEnd;
    }
  }

  return slots;
}

/**
 * Finds mutual free slots where ALL participants have overlapping availability.
 * Supports both TimeSlot[] and TimeInterval[] (startMs/endMs).
 */
export function intersectAvailabilities(attendeeSlots: any[][]): any[] {
  if (attendeeSlots.length === 0) return [];
  if (attendeeSlots.length === 1) return [...attendeeSlots[0]];

  // Check if intervals have startMs or ISO start
  const firstSlot = attendeeSlots[0][0];
  const isMsInterval = firstSlot && typeof firstSlot.startMs === 'number';

  if (isMsInterval) {
    // Intersection of continuous / discrete intervals
    let common: TimeInterval[] = [...attendeeSlots[0]];

    for (let i = 1; i < attendeeSlots.length; i++) {
      const nextAttendee = attendeeSlots[i];
      const newCommon: TimeInterval[] = [];

      for (const c of common) {
        for (const a of nextAttendee) {
          const overlapStart = Math.max(c.startMs, a.startMs);
          const overlapEnd = Math.min(c.endMs, a.endMs);
          if (overlapStart < overlapEnd) {
            newCommon.push({ startMs: overlapStart, endMs: overlapEnd });
          }
        }
      }

      common = mergeIntervals(newCommon);
      if (common.length === 0) break;
    }

    return common;
  }

  // ISO string TimeSlot matching
  let common = [...attendeeSlots[0]];

  for (let i = 1; i < attendeeSlots.length; i++) {
    const currentAttendee = attendeeSlots[i];
    common = common.filter((slot) =>
      currentAttendee.some((c) => c.start === slot.start && c.end === slot.end)
    );
    if (common.length === 0) break;
  }

  return common;
}
