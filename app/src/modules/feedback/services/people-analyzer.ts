/**
 * EOS People Analyzer Pure Domain Service
 * 
 * Implements Gino Wickman's Traction People Analyzer methodology:
 * - Cultural axis: Core Values marks (+, +/-, -) with manager supremacy
 * - Operational axis: Binary GWC (Gets it, Wants it, Capacity to do it - strictly Y/N)
 * - The Bar threshold logic with configurable standards
 * - 4-Quadrant Right Person / Right Seat classification
 */

import {
  DEFAULT_BAR_STANDARD,
  type BarStandard,
  type CoreValueEval,
  type PeopleAnalyzerResult,
  type RightPersonRightSeatClassification,
  type RoleGwcEval,
} from '../types';

export function evaluatePeopleAnalyzer(
  coreValues: CoreValueEval[],
  rolesGwc: RoleGwcEval[],
  bar: BarStandard = DEFAULT_BAR_STANDARD
): PeopleAnalyzerResult {
  let plusCount = 0;
  let plusMinusCount = 0;
  let minusCount = 0;

  // Manager evaluation determines official standing
  for (const cv of coreValues) {
    const mark = cv.manager;
    if (mark === '+') plusCount++;
    else if (mark === '+/-') plusMinusCount++;
    else if (mark === '-') minusCount++;
  }

  const meetsCoreValues =
    plusCount >= bar.minPlus &&
    plusMinusCount <= bar.maxPlusMinus &&
    minusCount <= bar.maxMinus;

  let meetsGwc = true;
  if (rolesGwc.length === 0) {
    meetsGwc = !bar.requireAllGwcYes;
  } else {
    for (const r of rolesGwc) {
      if (r.g !== 'Y' || r.w !== 'Y' || r.c !== 'Y') {
        meetsGwc = false;
        break;
      }
    }
  }

  const meetsTheBar = bar.requireAllGwcYes
    ? meetsCoreValues && meetsGwc
    : meetsCoreValues;

  let classification: RightPersonRightSeatClassification;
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

/**
 * Calculates percentage alignment between self-evaluations and manager-evaluations.
 */
export function calculateCoreValuesAlignment(coreValues: CoreValueEval[]): number {
  if (!coreValues || coreValues.length === 0) return 100;
  const matches = coreValues.filter((c) => c.self === c.manager).length;
  return Math.round((matches / coreValues.length) * 100);
}
