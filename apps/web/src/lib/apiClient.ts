import { auth } from "./firebase";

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

  updateMemberRole: (
    organizationId: string,
    targetUid: string,
    role: import("@mouju/shared").OrganizationRole,
  ) =>
    request<import("@mouju/shared").OrganizationMember>(
      `/api/admin/organizations/${organizationId}/members/${targetUid}/role`,
      {
        method: "PUT",
        body: JSON.stringify({ role }),
      },
    ),
};
