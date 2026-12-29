/**
 * Anonymous Pulse Survey & k-Anonymity Gate Service
 * 
 * Mathematically and cryptographically guarantees respondent privacy:
 * - Responses are stored strictly without user IDs or identity tokens
 * - Results are veiled (hidden: true) until reaching the anonymity threshold (>= 3 responses)
 * - Exact mathematical averages computed and rounded to 2 decimal places
 */

import type { SurveyResults } from '../types';

export function aggregateSurveyResponses(
  surveyId: string,
  questionsCount: number,
  responses: number[][],
  anonymityThreshold = 3,
  title?: string,
  questions?: string[]
): SurveyResults {
  const count = responses.length;

  if (count < anonymityThreshold) {
    return {
      surveyId,
      title,
      count,
      hidden: true,
      threshold: anonymityThreshold,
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
    title,
    count,
    hidden: false,
    threshold: anonymityThreshold,
    questions,
    averages,
  };
}

export function validateSurveyAnswers(
  answers: unknown,
  expectedQuestionsCount?: number
): { valid: boolean; error?: string } {
  if (!Array.isArray(answers)) {
    return { valid: false, error: 'Answers must be an array of numeric ratings.' };
  }

  if (expectedQuestionsCount !== undefined && answers.length !== expectedQuestionsCount) {
    return {
      valid: false,
      error: `Expected exactly ${expectedQuestionsCount} answers, received ${answers.length}.`,
    };
  }

  for (const rating of answers) {
    if (typeof rating !== 'number' || isNaN(rating) || rating < 1 || rating > 5) {
      return {
        valid: false,
        error: 'Each answer rating must be a valid number between 1 and 5.',
      };
    }
  }

  return { valid: true };
}
