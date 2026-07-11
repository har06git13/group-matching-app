// 参加者などの「名前」と「表示用ID（memberNumberなど）」を画面表示用に整形する共通ヘルパー。
// 表示ルール:
//   - 名前とIDの両方がある: `名前（ID）`
//   - 名前だけ: `名前`
//   - IDだけ: `ID`
//   - どちらも無い: 空文字（呼び出し側でフォールバックを用意する）
// 内部データ（uid / memberNumber など）は変更せず、表示順・書式のみを整える。
export function formatNameWithId(
  name: string | null | undefined,
  id: string | null | undefined,
): string {
  const trimmedName = typeof name === "string" ? name.trim() : "";
  const trimmedId = typeof id === "string" ? id.trim() : "";

  if (trimmedName && trimmedId) return `${trimmedName}（${trimmedId}）`;
  if (trimmedName) return trimmedName;
  if (trimmedId) return trimmedId;
  return "";
}
