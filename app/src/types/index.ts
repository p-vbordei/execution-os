import type { DurableObjectNamespace, D1Database, R2Bucket, Fetcher } from '@cloudflare/workers-types';

export interface Env {
  WORKSPACE_SYNC: DurableObjectNamespace;
  DB: D1Database;
  BLOBS: R2Bucket;
  ASSETS?: Fetcher;
  ENVIRONMENT?: string;
  APP_NAME?: string;
  APP_DOMAIN?: string;
  CF_ACCESS_TEAM?: string;
  CF_ACCESS_TEAM_NAME?: string;
  CF_ACCESS_AUD?: string;
  PMTOOL_API_KEY?: string;
  API_KEY?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string | number;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  SMTP_SECURE?: string | boolean;
  SMTP_FROM_NAME?: string;
  SMTP_FROM_ADDR?: string;
  CALENDAR_ENCRYPTION_KEY?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  MICROSOFT_CLIENT_ID?: string;
  MICROSOFT_CLIENT_SECRET?: string;
  MICROSOFT_TENANT_ID?: string;
}

export type UserRole = 'super_admin' | 'admin' | 'member' | 'guest' | 'ai_assistant' | 'ai_agent';
export type WorkspaceRole = 'owner' | 'admin' | 'writer' | 'reader';

export interface UserSession {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  role?: UserRole;
  jobTitle?: string;
  department?: string;
  authProvider?: string;
  isAi?: boolean;
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  avatar_url?: string | null;
  password_hash?: string | null;
  role: UserRole;
  job_title?: string | null;
  department?: string | null;
  status: 'active' | 'invited' | 'suspended';
  last_seen_at?: string | null;
  created_at: string;
  is_ai?: boolean;
}

export interface TaskCommentRecord {
  id: string;
  workspace_id: string;
  task_id: string;
  user_id?: string | null;
  user_name: string;
  user_role?: string | null;
  user_avatar?: string | null;
  is_ai: number;
  comment_type: 'comment' | 'mid_implementation' | 'status_change' | 'subtask_update' | 'blocker';
  stage?: 'planning' | 'implementation' | 'testing' | 'verification' | 'completed' | 'blocked' | null;
  content: string;
  metadata?: string;
  created_at: string;
}

export interface TaskCommentInput {
  workspace_id: string;
  task_id: string;
  user_id?: string;
  user_name: string;
  user_role?: string;
  user_avatar?: string;
  is_ai?: boolean | number;
  comment_type?: 'comment' | 'mid_implementation' | 'status_change' | 'subtask_update' | 'blocker';
  stage?: 'planning' | 'implementation' | 'testing' | 'verification' | 'completed' | 'blocked';
  content: string;
  metadata?: Record<string, any> | string;
}

export interface WorkspaceMemberRecord {
  workspace_id: string;
  user_id: string;
  role: WorkspaceRole;
  created_at: string;
  user?: UserRecord;
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  owner_id: string;
  is_team: number;
  is_public: number;
  created_at: string;
}

export interface DocMetaRecord {
  id: string;
  workspace_id: string;
  title: string;
  mode: 'page' | 'edgeless';
  summary?: string;
  is_public: number;
  created_by?: string;
  updated_by?: string;
  created_at: string;
  updated_at: string;
}

export interface TaskRecord {
  id: string;
  workspace_id: string;
  doc_id?: string;
  title: string;
  description?: string;
  status: 'backlog' | 'todo' | 'in_progress' | 'in_review' | 'done';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assignee_id?: string;
  assignee_name?: string;
  start_date?: string;
  due_date?: string;
  swimlane?: string;
  color?: string;
  color_mode?: 'tint' | 'stripe' | 'solid';
  depends_on?: string;
  tags?: string;
  estimate_hours?: number;
  subtasks?: string;
  attachments?: string;
  show_on_gantt?: number;
  position?: number;
  created_at: string;
}

export interface SubtaskItem {
  id: string;
  title: string;
  done: boolean;
  start_date?: string;
  due_date?: string;
  show_on_timeline?: boolean;
}

export interface BlobMetaRecord {
  workspace_id: string;
  key: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}

export interface SyncMessageEnvelope {
  event: string;
  data: any;
  ackId?: string | number;
}

export interface WorkspaceExportData {
  version: string;
  exported_at: string;
  workspace: WorkspaceRecord;
  tasks: TaskRecord[];
  docs: DocMetaRecord[];
  blobs: BlobMetaRecord[];
}

export interface WorkspaceVisionRecord {
  workspace_id: string;
  team_id: string;
  data: string;
  updated_by?: string | null;
  updated_at: string;
}

export interface WorkspaceVisionHistoryRecord {
  id: string;
  workspace_id: string;
  team_id: string;
  version_name: string;
  data: string;
  user_id?: string | null;
  user_name?: string | null;
  user_avatar?: string | null;
  created_at: string;
}

export interface WorkspaceScorecardRecord {
  workspace_id: string;
  team_id: string;
  data: string;
  updated_by?: string | null;
  updated_at: string;
}

export interface WorkspaceRocksRecord {
  workspace_id: string;
  team_id: string;
  data: string;
  updated_by?: string | null;
  updated_at: string;
}

export interface WorkspaceMeetingRecord {
  id: string;
  workspace_id: string;
  team_id: string;
  title: string;
  meeting_type: 'l10' | 'one_on_one' | 'quarterly_pulsing' | 'standup' | 'custom';
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  scheduled_at?: string | null;
  started_at?: number | null;
  completed_at?: number | null;
  current_section_index: number;
  data: string;
  created_by?: string | null;
  created_at?: string;
  updated_at: string;
}

export interface AgendaSection {
  id: string;
  title: string;
  allocatedMinutes: number;
  orderIndex: number;
  isCompleted: boolean;
  notes?: string;
  startedAt?: number;
  completedAt?: number;
}

export interface MeetingActionItem {
  id: string;
  task: string;
  assigneeName?: string;
  assigneeEmail?: string;
  dueDate?: string;
  isCompleted: boolean;
  createdAt: number;
}

export interface MeetingRating {
  attendeeEmail: string;
  attendeeName?: string;
  score: number; // 1 to 10
  feedback?: string;
}

export interface IDSIssueItem {
  id?: string;
  text: string;
  isSolved: boolean;
  owner?: string;
  createdAt?: number;
}

export interface MeetingAgendaData {
  id: string;
  workspaceId: string;
  teamId: string;
  title: string;
  meetingType: 'l10' | 'one_on_one' | 'quarterly_pulsing' | 'standup' | 'custom';
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  scheduledAt?: string | null;
  startedAt?: number | null;
  completedAt?: number | null;
  currentSectionIndex: number;
  sections: AgendaSection[];
  actionItems: MeetingActionItem[];
  ratings: MeetingRating[];
  averageRating?: number;
  cascadingMessages?: string;
  generalNotes?: string;
  headlines?: Array<{ id: string; type: 'customer' | 'employee'; text: string; source?: string }>;
  idsIssues?: IDSIssueItem[];
  createdAt: number;
  updatedAt: number;
}
