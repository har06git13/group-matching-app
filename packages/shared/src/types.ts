// ─── ロール ───────────────────────────────────────────────
export type OrganizationRole = "owner" | "admin" | "user";

// ─── Firestore ドキュメント型 ─────────────────────────────
// createdAt / updatedAt / その他日時フィールドは ISO 8601 文字列で扱う。
// firebase-admin の Timestamp は apps/api 側だけで扱い、shared には持ち込まない。

export type User = {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  nickname?: string;
  createdAt: string;
  updatedAt: string;
  // デモ用に自動生成されたユーザーは true。実在ユーザーには付与しない。
  isDemo?: boolean;
};

export type Organization = {
  organizationId: string;
  name: string;
  ownerUid: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  deletedBy?: string;
};

export type OrganizationMember = {
  organizationMemberId: string;
  organizationId: string;
  uid: string;
  role: OrganizationRole;
  memberNumber: string;
  joinedAt: string;
  updatedAt: string;
  deletedAt?: string;
  deletedBy?: string;
  // デモ用に自動生成されたメンバーは true。実在メンバーには付与しない。
  isDemo?: boolean;
};

export type OrganizationMemberWithUser = OrganizationMember & {
  userDisplayName: string;
  userEmail: string;
  userNickname?: string;
  userPhotoURL?: string;
};

export type EventParticipantWithUser = EventParticipant & {
  userDisplayName: string;
  userEmail: string;
  userNickname?: string;
  userPhotoURL?: string;
};

export type EventWithMyParticipant = Event & {
  myStatus: EventParticipantStatus;
};

export type EventStatus =
  | "draft"
  | "setup_approved"
  | "collecting_answers"
  | "ready_to_generate"
  | "group_generated"
  | "confirmed"
  | "published";

export type Event = {
  eventId: string;
  organizationId: string;
  title: string;
  purpose: string;
  description?: string;
  status: EventStatus;
  assignedAdminUid: string;
  createdBy: string;
  targetGroupSize: number;
  minGroupSize: number;
  maxGroupSize: number;
  currentGenerationCount: number;
  maxGenerationCount: number;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  deletedAt?: string;
  deletedBy?: string;
};

export type EventParticipantStatus = "joined" | "answered" | "withdrawn" | "grouped";

export type EventParticipant = {
  eventParticipantId: string;
  eventId: string;
  organizationId: string;
  uid: string;
  memberNumber: string;
  status: EventParticipantStatus;
  joinedAt: string;
  answeredAt?: string;
  withdrawnAt?: string;
  updatedAt: string;
  // デモ用に自動生成された参加者は true。実在参加者には付与しない。
  isDemo?: boolean;
  // 同一バッチで生成されたデモ参加者を識別するためのID。
  demoBatchId?: string;
  // デモ参加者の連番（1始まり）。
  demoIndex?: number;
};

export type QuestionType = "text" | "textarea" | "singleSelect" | "multiSelect";

export type EventQuestion = {
  questionId: string;
  eventId: string;
  text: string;
  questionType: QuestionType;
  options?: string[];
  required: boolean;
  order: number;
  source: "ai" | "manual";
  status: "draft" | "approved";
  createdAt: string;
  approvedAt?: string;
};

export type GroupingCriteria = {
  criteriaId: string;
  eventId: string;
  label: string;
  description: string;
  priority: number;
  weight: number;
  status: "draft" | "approved";
  createdAt: string;
  approvedAt?: string;
};

export type ParticipantAnswer = {
  answerId: string;
  eventId: string;
  organizationId: string;
  uid: string;
  answers: Record<string, string | string[]>;
  createdAt: string;
  updatedAt: string;
  // デモ用に自動生成された回答は true。実在参加者の回答には付与しない。
  isDemo?: boolean;
};

export type AnalyzedAnswer = {
  analysisId: string;
  eventId: string;
  organizationId: string;
  uid: string;
  interests: string[];
  talkTopics: string[];
  concernSummary?: string;
  supportHints: string[];
  conversationSeeds: string[];
  promptVersion: string;
  createdAt: string;
  updatedAt: string;
  // デモ用に自動生成された分析結果は true。実在参加者の分析には付与しない。
  isDemo?: boolean;
};

export type GeneratedGroup = {
  groupId: string;
  groupName: string;
  members: string[];
  adminReason: string;
  participantSummary: string;
  conversationStarters: string[];
  adminNotes: string[];
  order: number;
};

export type GroupResultStatus = "draft" | "confirmed" | "published" | "discarded";

export type GroupResult = {
  groupResultId: string;
  eventId: string;
  organizationId: string;
  generationNo: number;
  status: GroupResultStatus;
  criteriaSnapshot: GroupingCriteria[];
  groups: GeneratedGroup[];
  overallComment: string;
  warnings: string[];
  createdBy: string;
  createdAt: string;
  confirmedAt?: string;
  publishedAt?: string;
};

export type AgentType =
  | "adminSetup"
  | "answerAnalysis"
  | "grouping"
  | "conversationSupport"
  | "demoParticipant";

// デモ参加者・回答生成APIのレスポンス
export type DemoSeedResult = {
  // 今回保存できたデモ参加者数
  demoParticipantCount: number;
  // 生成した回答（participantAnswers）数
  answerCount: number;
  // 生成した分析結果（analyzedAnswers）数
  analysisCount: number;
  // 生成に失敗した人数（要求人数 - 保存人数）
  failCount: number;
  // 実在（非デモ・非取り消し）参加者数
  realParticipantCount: number;
  // グループ生成対象となる合計人数（実在 + デモ）
  groupingTargetCount: number;
};

export type AiExecutionLog = {
  aiExecutionLogId: string;
  organizationId: string;
  eventId: string;
  agentType: AgentType;
  promptVersion: string;
  model: string;
  status: "success" | "failed";
  inputSummary: string;
  outputRef?: string;
  errorMessage?: string;
  createdBy: string;
  createdAt: string;
};
