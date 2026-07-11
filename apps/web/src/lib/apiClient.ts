import { auth } from "./firebase";

export class RequiresSuccessorError extends Error {
  assignedEventCount: number;
  constructor(message: string, assignedEventCount: number) {
    super(message);
    this.name = "RequiresSuccessorError";
    this.assignedEventCount = assignedEventCount;
  }
}

async function getIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error("ログインが必要です");
  return user.getIdToken();
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = await getIdToken();
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

export const apiClient = {
  getMe: () => request<import("@mouju/shared").User>("/api/me"),

  updateNickname: (nickname: string) =>
    request<import("@mouju/shared").User>("/api/me", {
      method: "PUT",
      body: JSON.stringify({ nickname }),
    }),

  createOrganization: (name: string) =>
    request<import("@mouju/shared").Organization>("/api/organizations", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),

  getMyOrganizations: () =>
    request<import("@mouju/shared").Organization[]>("/api/organizations/mine"),

  getAdminOrganizations: () =>
    request<import("@mouju/shared").Organization[]>("/api/admin/organizations"),

  getAdminOrganization: (organizationId: string) =>
    request<import("@mouju/shared").Organization & { myRole: import("@mouju/shared").OrganizationRole }>(
      `/api/admin/organizations/${organizationId}`,
    ),

  updateOrganization: (organizationId: string, name: string) =>
    request<import("@mouju/shared").Organization>(
      `/api/admin/organizations/${organizationId}`,
      {
        method: "PUT",
        body: JSON.stringify({ name }),
      },
    ),

  getOrganizationMembers: (organizationId: string) =>
    request<import("@mouju/shared").OrganizationMemberWithUser[]>(
      `/api/admin/organizations/${organizationId}/members`,
    ),

  updateMemberRole: async (
    organizationId: string,
    targetUid: string,
    role: import("@mouju/shared").OrganizationRole,
    successorUid?: string,
  ): Promise<import("@mouju/shared").OrganizationMember> => {
    const token = await getIdToken();
    const res = await fetch(
      `/api/admin/organizations/${organizationId}/members/${targetUid}/role`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(successorUid ? { role, successorUid } : { role }),
      },
    );
    const body = await res.json().catch(() => ({})) as { error?: string; code?: string; assignedEventCount?: number };
    if (!res.ok) {
      if (res.status === 409 && body.code === "REQUIRES_SUCCESSOR") {
        throw new RequiresSuccessorError(body.error ?? "引き継ぎ先が必要です", body.assignedEventCount ?? 0);
      }
      throw new Error(body.error ?? `HTTP ${res.status}`);
    }
    return body as import("@mouju/shared").OrganizationMember;
  },

  addOrganizationAdmin: (organizationId: string, email: string) =>
    request<{ outcome: "added" | "upgraded" | "already_admin" | "already_owner"; member: import("@mouju/shared").OrganizationMember }>(
      `/api/admin/organizations/${organizationId}/admins`,
      {
        method: "POST",
        body: JSON.stringify({ email }),
      },
    ),

  deleteOrganization: (organizationId: string) =>
    request<{ success: boolean }>(`/api/admin/organizations/${organizationId}`, {
      method: "DELETE",
    }),

  deleteMember: async (
    organizationId: string,
    targetUid: string,
    successorUid?: string,
  ): Promise<{ success: boolean }> => {
    const token = await getIdToken();
    const res = await fetch(
      `/api/admin/organizations/${organizationId}/members/${targetUid}`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: successorUid ? JSON.stringify({ successorUid }) : undefined,
      },
    );
    const body = await res.json().catch(() => ({})) as {
      error?: string;
      code?: string;
      assignedEventCount?: number;
      success?: boolean;
    };
    if (!res.ok) {
      if (res.status === 409 && body.code === "REQUIRES_SUCCESSOR") {
        throw new RequiresSuccessorError(body.error ?? "引き継ぎ先が必要です", body.assignedEventCount ?? 0);
      }
      throw new Error(body.error ?? `HTTP ${res.status}`);
    }
    return { success: body.success ?? true };
  },

  deleteEvent: (eventId: string) =>
    request<{ success: boolean }>(`/api/admin/events/${eventId}`, {
      method: "DELETE",
    }),

  // Events
  createEvent: (
    organizationId: string,
    data: {
      title: string;
      purpose: string;
      description?: string;
      targetGroupSize?: number;
      minGroupSize?: number;
      maxGroupSize?: number;
    },
  ) =>
    request<import("@mouju/shared").Event>(
      `/api/admin/organizations/${organizationId}/events`,
      {
        method: "POST",
        body: JSON.stringify(data),
      },
    ),

  getAdminOrgEvents: (organizationId: string) =>
    request<import("@mouju/shared").Event[]>(
      `/api/admin/organizations/${organizationId}/events`,
    ),

  getAdminEvent: (eventId: string) =>
    request<import("@mouju/shared").Event & { myRole: import("@mouju/shared").OrganizationRole; assignedAdminName: string | null }>(
      `/api/admin/events/${eventId}`,
    ),

  resignAssignedAdmin: (eventId: string, successorAdminUid: string) =>
    request<import("@mouju/shared").Event>(
      `/api/admin/events/${eventId}/assigned-admin`,
      { method: "PUT", body: JSON.stringify({ assignedAdminUid: successorAdminUid }) },
    ),

  updateAdminEvent: (
    eventId: string,
    data: {
      title?: string;
      purpose?: string;
      description?: string;
      targetGroupSize?: number;
      minGroupSize?: number;
      maxGroupSize?: number;
    },
  ) =>
    request<import("@mouju/shared").Event>(`/api/admin/events/${eventId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  getEventParticipants: (eventId: string) =>
    request<import("@mouju/shared").EventParticipantWithUser[]>(
      `/api/admin/events/${eventId}/participants`,
    ),

  // 参加者ごとの回答詳細（質問文結合済み）を取得する。管理者のみ。
  getParticipantAnswers: (eventId: string, targetUid: string) =>
    request<import("@mouju/shared").AdminParticipantAnswers>(
      `/api/admin/events/${eventId}/participants/${targetUid}/answers`,
    ),

  joinEvent: (eventId: string) =>
    request<import("@mouju/shared").EventParticipant>(`/api/events/${eventId}/join`, {
      method: "POST",
    }),

  withdrawEvent: (eventId: string) =>
    request<import("@mouju/shared").EventParticipant>(`/api/events/${eventId}/withdraw`, {
      method: "POST",
    }),

  rejoinEvent: (eventId: string) =>
    request<import("@mouju/shared").EventParticipant>(`/api/events/${eventId}/rejoin`, {
      method: "POST",
    }),

  getMyEvents: () =>
    request<import("@mouju/shared").EventWithMyParticipant[]>("/api/me/events"),

  // AI Setup
  runAiSetup: (
    eventId: string,
    data: { participants: string; avoidances: string; priorities: string; freeText?: string },
  ) =>
    request<{
      questions: import("@mouju/shared").EventQuestion[];
      criteria: import("@mouju/shared").GroupingCriteria[];
      notes: string[];
    }>(`/api/admin/events/${eventId}/ai/setup`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getEventSetup: (eventId: string) =>
    request<{
      questions: import("@mouju/shared").EventQuestion[];
      criteria: import("@mouju/shared").GroupingCriteria[];
    }>(`/api/admin/events/${eventId}/setup`),

  updateEventSetup: (
    eventId: string,
    data: {
      questions: Array<{
        text: string;
        questionType: import("@mouju/shared").QuestionType;
        options?: string[];
        required: boolean;
        order: number;
      }>;
      criteria: Array<{
        label: string;
        description: string;
        priority: number;
        weight: number;
      }>;
    },
  ) =>
    request<{
      questions: import("@mouju/shared").EventQuestion[];
      criteria: import("@mouju/shared").GroupingCriteria[];
    }>(`/api/admin/events/${eventId}/setup`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  approveEventSetup: (eventId: string) =>
    request<{
      questions: import("@mouju/shared").EventQuestion[];
      criteria: import("@mouju/shared").GroupingCriteria[];
      eventStatus: string;
    }>(`/api/admin/events/${eventId}/setup/approve`, { method: "POST" }),

  collectAnswers: (eventId: string) =>
    request<{ eventStatus: string }>(`/api/admin/events/${eventId}/collect-answers`, {
      method: "POST",
    }),

  // Participant answers
  getParticipantQuestions: (eventId: string) =>
    request<{
      questions: import("@mouju/shared").EventQuestion[];
    }>(`/api/participant/events/${eventId}/questions`),

  getMyAnswers: (eventId: string) =>
    request<{
      answer: import("@mouju/shared").ParticipantAnswer | null;
    }>(`/api/participant/events/${eventId}/answers/me`),

  saveMyAnswers: (eventId: string, answers: Record<string, string | string[]>) =>
    request<{
      answer: import("@mouju/shared").ParticipantAnswer;
    }>(`/api/participant/events/${eventId}/answers/me`, {
      method: "PUT",
      body: JSON.stringify({ answers }),
    }),

  // Groups
  generateGroups: (eventId: string) =>
    request<{
      groupResult: import("@mouju/shared").GroupResult;
    }>(`/api/admin/events/${eventId}/groups/generate`, { method: "POST" }),

  getAdminGroups: (eventId: string) =>
    request<{
      groupResults: import("@mouju/shared").GroupResult[];
      event: import("@mouju/shared").Event & { myRole: import("@mouju/shared").OrganizationRole };
    }>(`/api/admin/events/${eventId}/groups`),

  confirmGroup: (eventId: string, groupResultId: string) =>
    request<{
      groupResult: import("@mouju/shared").GroupResult;
    }>(`/api/admin/events/${eventId}/groups/${groupResultId}/confirm`, { method: "POST" }),

  publishGroup: (eventId: string, groupResultId: string) =>
    request<{
      groupResult: import("@mouju/shared").GroupResult;
    }>(`/api/admin/events/${eventId}/groups/${groupResultId}/publish`, { method: "POST" }),

  unpublishGroup: (eventId: string, groupResultId: string) =>
    request<{
      groupResult: import("@mouju/shared").GroupResult;
    }>(`/api/admin/events/${eventId}/groups/${groupResultId}/unpublish`, { method: "POST" }),

  getParticipantResult: (eventId: string) =>
    request<{
      group: Omit<import("@mouju/shared").GeneratedGroup, "adminReason" | "adminNotes">;
      memberDisplays: Array<{ memberNumber: string; isMe: boolean }>;
      eventTitle: string;
    }>(`/api/participant/events/${eventId}/result`),

  // Demo（デモ用参加者・回答生成）。Firebase IDトークンを付けて送る。
  generateDemoData: (eventId: string, count: number) =>
    request<import("@mouju/shared").DemoSeedResult>("/api/demo/seed", {
      method: "POST",
      body: JSON.stringify({ eventId, count }),
    }),
};
