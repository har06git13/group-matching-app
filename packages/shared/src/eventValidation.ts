// イベント情報（名前・目的・補足説明・グループ設定）の入力検証を、
// 作成時と編集時、フロントとバックエンドで共通に行うためのヘルパー。
import {
  EVENT_TITLE_MAX_LENGTH,
  EVENT_PURPOSE_MAX_LENGTH,
  TARGET_GROUP_SIZE_MIN,
  TARGET_GROUP_SIZE_MAX,
  GROUP_SIZE_MIN,
  GROUP_SIZE_MAX,
} from "./constants.js";

export type EventDetailsInput = {
  title?: unknown;
  purpose?: unknown;
  description?: unknown;
  targetGroupSize?: unknown;
  minGroupSize?: unknown;
  maxGroupSize?: unknown;
};

export type EventDetailsNormalized = {
  title: string;
  purpose: string;
  // 空欄の場合は空文字（undefined/null は使わない）
  description: string;
  targetGroupSize: number;
  minGroupSize: number;
  maxGroupSize: number;
};

export type EventDetailsValidation =
  | { ok: true; value: EventDetailsNormalized }
  | { ok: false; errors: Record<string, string>; firstError: string };

function isIntNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && Number.isInteger(v);
}

// number も、number 化できる文字列（フォーム由来）も受け付ける。
function toInt(v: unknown): number | null {
  if (isIntNumber(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n) && Number.isInteger(n)) return n;
  }
  return null;
}

// イベント情報の全項目を検証・正規化する。
// title / purpose は必須、description は任意（空欄可）。グループ人数は整数かつ範囲・大小関係を満たすこと。
export function validateEventDetails(input: EventDetailsInput): EventDetailsValidation {
  const errors: Record<string, string> = {};

  // イベント名（必須・trim・文字数）
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) {
    errors.title = "イベント名を入力してください";
  } else if (title.length > EVENT_TITLE_MAX_LENGTH) {
    errors.title = `イベント名は${EVENT_TITLE_MAX_LENGTH}文字以内で入力してください`;
  }

  // イベントの目的（必須・trim・文字数）
  const purpose = typeof input.purpose === "string" ? input.purpose.trim() : "";
  if (!purpose) {
    errors.purpose = "イベントの目的を入力してください";
  } else if (purpose.length > EVENT_PURPOSE_MAX_LENGTH) {
    errors.purpose = `イベントの目的は${EVENT_PURPOSE_MAX_LENGTH}文字以内で入力してください`;
  }

  // 補足説明（任意・trim・空欄は空文字）
  const description =
    typeof input.description === "string" ? input.description.trim() : "";

  // グループ人数（整数・範囲・大小関係）
  const targetGroupSize = toInt(input.targetGroupSize);
  const minGroupSize = toInt(input.minGroupSize);
  const maxGroupSize = toInt(input.maxGroupSize);

  if (targetGroupSize === null) {
    errors.targetGroupSize = "グループ目標人数は整数で入力してください";
  } else if (targetGroupSize < TARGET_GROUP_SIZE_MIN || targetGroupSize > TARGET_GROUP_SIZE_MAX) {
    errors.targetGroupSize = `グループ目標人数は${TARGET_GROUP_SIZE_MIN}〜${TARGET_GROUP_SIZE_MAX}の範囲で入力してください`;
  }
  if (minGroupSize === null) {
    errors.minGroupSize = "最小人数は整数で入力してください";
  } else if (minGroupSize < GROUP_SIZE_MIN || minGroupSize > GROUP_SIZE_MAX) {
    errors.minGroupSize = `最小人数は${GROUP_SIZE_MIN}〜${GROUP_SIZE_MAX}の範囲で入力してください`;
  }
  if (maxGroupSize === null) {
    errors.maxGroupSize = "最大人数は整数で入力してください";
  } else if (maxGroupSize < GROUP_SIZE_MIN || maxGroupSize > GROUP_SIZE_MAX) {
    errors.maxGroupSize = `最大人数は${GROUP_SIZE_MIN}〜${GROUP_SIZE_MAX}の範囲で入力してください`;
  }

  // 大小関係（最小 ≤ 目標 ≤ 最大、最小 ≤ 最大）
  if (minGroupSize !== null && maxGroupSize !== null && minGroupSize > maxGroupSize) {
    errors.minGroupSize = "最小人数は最大人数以下にしてください";
  }
  if (
    targetGroupSize !== null &&
    minGroupSize !== null &&
    maxGroupSize !== null &&
    minGroupSize <= maxGroupSize &&
    (targetGroupSize < minGroupSize || targetGroupSize > maxGroupSize)
  ) {
    errors.targetGroupSize = "グループ目標人数は許容範囲（最小〜最大）内にしてください";
  }

  const firstError = Object.values(errors)[0];
  if (firstError) {
    return { ok: false, errors, firstError };
  }

  return {
    ok: true,
    value: {
      title,
      purpose,
      description,
      targetGroupSize: targetGroupSize as number,
      minGroupSize: minGroupSize as number,
      maxGroupSize: maxGroupSize as number,
    },
  };
}

// 2つのグループ人数設定が数値として等しいかを判定する（再生成要否の判定に使用）。
export function isSameGroupSizing(
  a: { targetGroupSize: number; minGroupSize: number; maxGroupSize: number },
  b: { targetGroupSize: number; minGroupSize: number; maxGroupSize: number },
): boolean {
  return (
    a.targetGroupSize === b.targetGroupSize &&
    a.minGroupSize === b.minGroupSize &&
    a.maxGroupSize === b.maxGroupSize
  );
}
