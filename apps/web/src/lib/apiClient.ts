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
};
