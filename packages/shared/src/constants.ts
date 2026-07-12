export const ORGANIZATION_ROLES = ["owner", "admin", "user"] as const;

export const EVENT_STATUSES = [
  "draft",
  "setup_approved",
  "collecting_answers",
  "ready_to_generate",
  "group_generated",
  "confirmed",
  "published",
] as const;

export const EVENT_PARTICIPANT_STATUSES = [
  "joined",
  "answered",
  "withdrawn",
  "grouped",
] as const;

export const QUESTION_TYPES = [
  "text",
  "textarea",
  "singleSelect",
  "multiSelect",
] as const;

export const MAX_GENERATION_COUNT = 3;
export const DEFAULT_TARGET_GROUP_SIZE = 4;
export const DEFAULT_MIN_GROUP_SIZE = 3;
export const DEFAULT_MAX_GROUP_SIZE = 5;

// イベント情報の入力制限（作成・編集で共通）
export const EVENT_TITLE_MAX_LENGTH = 100;
export const EVENT_PURPOSE_MAX_LENGTH = 500;
// グループ目標人数の許容範囲
export const TARGET_GROUP_SIZE_MIN = 2;
export const TARGET_GROUP_SIZE_MAX = 20;
// 許容最小・最大人数の絶対範囲
export const GROUP_SIZE_MIN = 1;
export const GROUP_SIZE_MAX = 20;
