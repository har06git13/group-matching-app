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
