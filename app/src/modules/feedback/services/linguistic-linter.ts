/**
 * Cameron Herold Linguistic Linter Service
 * 
 * Flags absolutist, non-violent communication violations in English and Romanian:
 * e.g. "never", "always", "nobody", "nothing", "niciodată", "mereu", "nimeni", "nimic".
 * Encourages factual Situation-Behavior-Impact (SBI) framing over broad generalizations.
 */

import type { LinguisticLintResult } from '../types';

export const ABSOLUTIST_TERMS = [
  'never',
  'always',
  'nobody',
  'nothing',
  'everyone',
  'impossible',
  'niciodată',
  'niciodata',
  'mereu',
  'nimeni',
  'nimic',
  'toți',
  'toti',
  'toate',
  'totdeauna',
  'întotdeauna',
  'intotdeauna',
  'deloc',
];

export function checkAbsolutistLanguage(text: string): LinguisticLintResult {
  if (!text || typeof text !== 'string') {
    return { hasAbsolutist: false, detected: [] };
  }

  const detected: string[] = [];
  const lower = text.toLowerCase();

  for (const term of ABSOLUTIST_TERMS) {
    // Unicode-aware word boundary pattern
    const pattern = new RegExp(`(?:^|[^\\p{L}\\p{N}_])(${term})(?=[^\\p{L}\\p{N}_]|$)`, 'ui');
    if (pattern.test(lower)) {
      // Normalize term display
      const normalized = term === 'niciodata' ? 'niciodată' : (term === 'intotdeauna' ? 'întotdeauna' : (term === 'toti' ? 'toți' : term));
      if (!detected.includes(normalized)) {
        detected.push(normalized);
      }
    }
  }

  if (detected.length > 0) {
    return {
      hasAbsolutist: true,
      detected,
      warning: `Cameron Herold Coaching Warning: Found absolutist terms (${detected.join(
        ', '
      )}). Consider framing feedback around specific observed situations (SBI) rather than broad generalizations.`,
      suggestion: 'Cameron Herold methodology recommends replacing absolute generalizations with observable facts, measurable metrics, and specific situational context.',
    };
  }

  return { hasAbsolutist: false, detected: [] };
}
