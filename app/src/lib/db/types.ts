export interface ActivityGroup {
  id: string;
  name: string;
  color: string | null;
  order_index: number | null;
  /** When the group was archived; null when it is not. Set on archive, cleared on restore. */
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}

export interface Activity {
  id: string;
  group_id: string;
  name: string | null; // null = group-default (timing the group without a specific activity)
  routine: string | null;
  completion_target: number | null;
  /**
   * When the activity was archived; null when it is not. Hides it from For Today
   * from the next day on until it is restored.
   */
  archived_at: string | null;
  /** False for check-only activities: no timer, no sessions. */
  tracks_time: boolean;
  /** The user's pin, overriding AI ordering. The control arrives in B2. */
  is_pinned: boolean;
  order_index: number | null;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}

export interface DailyEntry {
  id: string;
  date: string; // YYYY-MM-DD
  task_counts: Record<string, number> | null;
  paused_task_ids: string[] | null;
  is_break_day: boolean | null;
  /** Notes on derived untimed completions, keyed by activity id. Not a period row. */
  completion_notes: Record<string, string> | null;
  /** Completion instants for derived untimed completions, keyed by activity id. */
  completion_times: Record<string, string> | null;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}

export interface ActivityPeriod {
  id: string;
  activity_id: string;
  start_time: string; // ISO string
  end_time: string | null; // ISO string
  /** Optional caption on the session. Empty notes are stored as null. */
  note: string | null;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}

export interface LocationData {
  displayName: string; // human-readable, used for display
  city: string | null;
  state: string | null;
  country: string | null;
  countryCode: string | null;
  lat: number | null;
  lon: number | null;
}

export interface JournalLocationRoute {
  locations: LocationData[];
}

export interface JournalEntry {
  id: string;
  entry_date: string; // YYYY-MM-DD
  title: string | null;
  text_content: string | null;
  day_emoji: string | null;
  is_bookmarked: boolean | null;
  video_path: string | null;
  video_thumbnail: string | null;
  photo_paths: string[] | null;
  /** Distinct places visited that day (unordered set; array order is display-only). */
  location: JournalLocationRoute | null;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}

/**
 * The values an old journal day had before a confirmed edit replaced them.
 * Append-only: never updated or deleted, union by id. Keyed to the entry by
 * date because the journal has one row per user per date.
 */
export interface JournalEntryRevision {
  id: string;
  entry_date: string; // YYYY-MM-DD
  title: string | null;
  day_emoji: string | null;
  text_content: string | null;
  photo_paths: string[] | null;
  video_path: string | null;
  video_thumbnail: string | null;
  /** When the previous values were replaced. */
  created_at: string;
  updated_at: string;
  synced_at: string | null;
}

/** A recalled experience, intentionally independent from the daily journal. */
export interface Memory {
  id: string;
  text_content: string | null;
  photo_paths: string[] | null;
  /** The owner's wording for when this happened, e.g. "when I was six" or "around COVID". */
  time_label: string | null;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}

/** Which of the five traits, as a number from 0 to 100. */
export type PersonalityScores = Record<
  | "openness"
  | "conscientiousness"
  | "extraversion"
  | "agreeableness"
  | "neuroticism",
  number
>;

/**
 * One sitting of the Big Five self-test. It exists from the first answer, so
 * `completed_at` and `scores` are null until all fifty are answered. A retake
 * is a new row; the earlier sitting is kept.
 */
export interface PersonalitySitting {
  id: string;
  started_at: string;
  completed_at: string | null;
  /** Answers by stable item id, each 1 (very inaccurate) to 5 (very accurate). */
  answers: Record<string, number>;
  scores: PersonalityScores | null;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}

/**
 * What the user's own model read from their recent journal days. Holds scores,
 * a short note per trait and quotes that were checked against the days sent,
 * never a second copy of the journal.
 */
export interface JournalReading {
  id: string;
  scores: PersonalityScores;
  notes: Partial<Record<keyof PersonalityScores, string>>;
  quotes: Partial<Record<keyof PersonalityScores, string[]>>;
  /** First and last written day that was read, YYYY-MM-DD. */
  span_start: string;
  span_end: string;
  days_read: number;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}

/**
 * One answer to the daily question. The id is derived from the account and the
 * day, so there is one row per day and two devices that answer the same day
 * meet as a reviewable conflict instead of becoming two answers.
 */
export interface QuestionAnswer {
  id: string;
  /** A bundled question id, such as "o1". */
  question_id: string;
  choice_id: string;
  /** Private note about the choice. Never leaves the account. */
  why: string | null;
  /** The local calendar day the question was asked, YYYY-MM-DD. */
  answered_on: string;
  /** Whether this answer is counted in the anonymous results. */
  in_crowd: boolean;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}

export interface OneTimeTask {
  id: string;
  date: string | null; // YYYY-MM-DD, completion date when done
  title: string;
  is_completed: boolean | null;
  order_index: number | null;
  is_pinned: boolean | null;
  due_date: string | null; // YYYY-MM-DD, when memo is due
  is_archived: boolean | null;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}

export interface RecurringMemo {
  id: string;
  title: string;
  routine: string;
  is_pinned: boolean | null;
  is_enabled: boolean | null;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}

/** Append-only status change for an activity (archived / deleted). `completed` is legacy. */
export type ActivityStatusType = "archived" | "deleted" | "completed";

export interface ActivityStatusEvent {
  id: string;
  entity_id: string;
  status_type: ActivityStatusType;
  /** true = enters status; false = leaves it (e.g. uncompleted). */
  next_value: boolean;
  /** When this status begins applying (local calendar semantics via startOfDay rules). */
  effective_at: string;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}

/** Append-only status change for a group (archived / deleted). */
export type GroupStatusType = "archived" | "deleted";

export interface GroupStatusEvent {
  id: string;
  entity_id: string;
  status_type: GroupStatusType;
  next_value: boolean;
  effective_at: string;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}

/** Application log entry for errors and important events. */
export interface AppLog {
  id: string;
  level: "error" | "success" | "info" | "warning";
  context: string;
  message: string;
  created_at: string;
}

export type SyncPendingStatus = "pending" | "acked" | "discarded" | "failed";
export interface SyncPendingOperation {
  id: string; // row id
  operation_id: string; // globally unique idempotency key
  account_id: string | null;
  device_id: string;
  entity_type: string;
  entity_id: string | null;
  operation_type: string;
  payload: unknown;
  base_revision: string | null;
  status: SyncPendingStatus;
  last_error: string | null;
  /**
   * Server rejections for this op. Optional because rows written before this
   * field existed have no value; treat missing as 0.
   *
   * A rejection used to requeue forever, retrying a deterministically-invalid op
   * on every sync tick. Past the retry ceiling the op stays `failed` and is
   * surfaced as a sync issue instead of spinning silently.
   */
  attempt_count?: number;
  /** Retry budget was restored once after the journal reading limit fix. */
  journal_reading_limit_retry?: boolean;
  created_at: string;
  updated_at: string;
  acked_at: string | null;
}

export type SyncIssueKind = "conflict" | "pending" | "error" | "info";
export type SyncIssueStatus = "open" | "resolved" | "deferred";
export interface SyncIssue {
  id: string;
  kind: SyncIssueKind;
  status: SyncIssueStatus;
  account_id: string | null;
  title: string;
  detail: string | null;
  entity_type: string | null;
  entity_id: string | null;
  operation_id: string | null;
  payload: unknown;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

export interface SyncDeviceRecord {
  id: string; // device_id
  account_id: string | null;
  label: string | null;
  last_seen_at: string;
  created_at: string;
  retired_at: string | null;
}

/** Individual garden goals and account-scoped focus/welcome records.
 * Keeping each item independent avoids overwriting unrelated goals on another device. */
export interface GoalRecord {
  id: string;
  kind: "goal" | "focus" | "welcome";
  period: string;
  name: string | null;
  details: string | null;
  plant: string | null;
  parent_ids: string[] | null;
  legacy_parent_id: string | null;
  legacy_activity_id: string | null;
  done: boolean;
  completed_on: string | null;
  focus_id: string | null;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  deleted_at: string | null;
}
