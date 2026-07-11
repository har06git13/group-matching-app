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
  // この基準の判定に必要な情報を集める、対応する質問の questionId 群。
  // グループ分けは常に質問への回答を情報源とするため、基準と質問を紐づける。
  relatedQuestionIds?: string[];
};

export type ParticipantAnswer = {
  answerId: string;
  eventId: string;
  organizationId: string;
  uid: string;
  answers: Record<string, string | string[]>;
  createdAt: string;
  updatedAt: string;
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

export type AgentType = "adminSetup" | "answerAnalysis" | "grouping" | "conversationSupport";

// 管理画面で参加者の回答を質問文付きで確認するためのレスポンス。
// eventQuestions と participantAnswers を結合し、未回答・孤立回答も区別できる形にする。
export type AdminAnswerItem = {
  questionId: string;
  text: string;
  questionType: QuestionType;
  options?: string[];
  required: boolean;
  order: number;
  // 回答値。未回答の場合は null。
  answer: string | string[] | null;
};

export type AdminOrphanAnswer = {
  // eventQuestions に対応する質問が見つからない回答キー（旧 demo_q1 など）。
  questionId: string;
  answer: string | string[];
};

export type AdminParticipantAnswers = {
  uid: string;
  memberNumber: string;
  displayName: string;
  nickname?: string;
  status: EventParticipantStatus;
  // 承認済み質問と結合した回答（order 昇順）。
  items: AdminAnswerItem[];
  // 対応する質問が見つからない回答（既存データ互換）。
  orphanAnswers: AdminOrphanAnswer[];
  // 回答ドキュメントが存在するか（未回答参加者は false）。
  hasAnswer: boolean;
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
