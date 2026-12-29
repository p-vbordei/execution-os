/**
 * Domain Types for Feedback, Performance & EOS People Analyzer Engine
 * 
 * Complies with Cloudflare Edge Invariants, 100% TypeScript type safety,
 * and high modularity specifications.
 */

export type CoreValuesMark = '+' | '+/-' | '-';
export type CoreValueMark = CoreValuesMark; // Alias for test compatibility

export type GwcRating = 'Y' | 'N';
export type GwcMark = GwcRating; // Alias for test compatibility

export type RightPersonRightSeatClassification =
  | 'right_person_right_seat'
  | 'right_person_wrong_seat'
  | 'wrong_person_right_seat'
  | 'wrong_person_wrong_seat';

export type EmployeeClassification = RightPersonRightSeatClassification;

export interface CoreValueEval {
  value: string;
  self: CoreValuesMark;
  manager: CoreValuesMark;
  notes?: string;
}

export interface RoleGwcEval {
  role: string;
  g: GwcRating;
  w: GwcRating;
  c: GwcRating;
  notes?: string;
}

export interface RockEval {
  rockId?: string;
  title: string;
  status: 'on_track' | 'off_track' | 'done';
  progress?: number;
}

export interface PeopleAnalyzerBar {
  id?: string;
  workspaceId: string;
  teamId?: string;
  minPlus: number;
  maxPlusMinus: number;
  maxMinus: number;
  requireAllGwcYes: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type BarStandard = PeopleAnalyzerBar;

export const DEFAULT_BAR_STANDARD: PeopleAnalyzerBar = {
  workspaceId: 'default',
  teamId: 'leadership',
  minPlus: 3,
  maxPlusMinus: 2,
  maxMinus: 0,
  requireAllGwcYes: true,
};

export interface PeopleAnalyzerResult {
  plusCount: number;
  plusMinusCount: number;
  minusCount: number;
  meetsCoreValues: boolean;
  meetsGwc: boolean;
  meetsTheBar: boolean;
  classification: RightPersonRightSeatClassification;
}

export interface PeopleAnalyzerEvaluation {
  id: string;
  workspaceId: string;
  teamId?: string;
  employeeId: string;
  evaluatorId: string;
  quarter: string;
  year: number;
  coreValuesEval: CoreValueEval[];
  rolesGwcEval: RoleGwcEval[];
  rocksEval?: RockEval[];
  plusCount: number;
  plusMinusCount: number;
  minusCount: number;
  meetsCoreValues: boolean;
  meetsGwc: boolean;
  meetsTheBar: boolean;
  classification: RightPersonRightSeatClassification;
  overallNotes?: string;
  state: 'draft' | 'calibrated';
  createdAt?: string;
  updatedAt?: string;
  calibratedAt?: string;
}

export type StrikeStatus = 'active' | 'resolved' | 'escalated' | 'transitioned';
export type StrikeResolutionType = 'cleared' | 'reassigned' | 'separated';
export type StrikeReasonType = 'core_values' | 'gwc' | 'both';

export interface StrikeRecord {
  id: string;
  workspaceId: string;
  employeeId: string;
  managerId?: string;
  evaluationId?: string;
  strikeLevel: 1 | 2 | 3;
  reasonType: StrikeReasonType;
  issueDescription: string;
  expectations?: string;
  actionPlan?: string;
  openedAt: string; // ISO string
  targetReviewDate: string; // ISO string (openedAt + 30 days)
  status: StrikeStatus;
  resolutionType?: StrikeResolutionType;
  resolutionNotes?: string;
  resolvedAt?: string;
  createdAt?: string;
}

export interface OneOnOneAction {
  id?: string;
  text: string;
  assigneeId?: string;
  dueDate?: string;
  completed?: boolean;
  taskId?: string;
  syncToTasks?: boolean;
}

export interface SbiData {
  situation: string;
  behavior: string;
  impact: string;
  feedbackType?: string;
}

export interface OneOnOneNote {
  id: string;
  workspaceId: string;
  managerId: string;
  employeeId: string;
  meetingId?: string;
  meetingDate?: string;
  conversationType?: 'one_on_one' | 'quarterly_5_5_5' | 'herold_coaching';
  note: string;
  discussionPoints?: string[];
  actions?: OneOnOneAction[];
  sbiData?: SbiData;
  coachingPrompts?: {
    thinkingProcess?: string;
    supportNeeds?: string;
    [key: string]: any;
  };
  pulseAlertLinked?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PulseSurvey {
  id: string;
  workspaceId: string;
  title: string;
  description?: string;
  questions: string[];
  anonymityThreshold: number;
  status: 'draft' | 'active' | 'closed';
  createdBy?: string;
  createdAt?: string;
  closedAt?: string;
}

export interface SurveyResponse {
  id: string;
  surveyId: string;
  answers: number[]; // strictly numeric ratings 1-5, ZERO user ID recorded
  submittedAt: string;
}

export interface SurveyResults {
  surveyId: string;
  title?: string;
  count: number;
  hidden: boolean;
  threshold?: number;
  averages?: number[];
  questions?: string[];
  message?: string;
}

export interface LinguisticLintResult {
  hasAbsolutist: boolean;
  detected: string[];
  warning?: string;
  suggestion?: string;
}
