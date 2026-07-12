import type { Timestamp } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";

import { firestore } from "../lib/firebaseAdmin.js";
import type { User } from "@mouju/shared";

type UserDoc = Omit<User, "createdAt" | "updatedAt"> & {
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

function toUser(doc: UserDoc): User {
  return {
    ...doc,
    createdAt: doc.createdAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
  };
}

// Googleログインは常にdisplayNameを持つが、メールアドレス・パスワードログインなど
// IDトークンにname claimが含まれないケースのための安全なフォールバック。
// 優先順位: Firebase AuthのdisplayName → メールのローカル部 → デフォルト値
function resolveDisplayName(displayName: string, email: string): string {
  const trimmed = displayName.trim();
  if (trimmed) return trimmed;

  const localPart = email.split("@")[0]?.trim();
  if (localPart) return localPart;

  return "ユーザー";
}

export async function findUserById(uid: string): Promise<User | null> {
  const snap = await firestore.collection("users").doc(uid).get();
  if (!snap.exists) return null;
  return toUser(snap.data() as UserDoc);
}

export async function upsertUser(params: {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}): Promise<User> {
  const ref = firestore.collection("users").doc(params.uid);
  const snap = await ref.get();

  if (!snap.exists) {
    const now = FieldValue.serverTimestamp();
    const data = {
      uid: params.uid,
      email: params.email,
      displayName: resolveDisplayName(params.displayName, params.email),
      ...(params.photoURL ? { photoURL: params.photoURL } : {}),
      createdAt: now,
      updatedAt: now,
    };
    await ref.set(data);
  } else {
    // IDトークンにdisplayNameが含まれない場合（メールアドレス・パスワードログイン等）は、
    // Firestoreに既存の表示名を上書きしない。
    const existing = snap.data() as UserDoc;
    const trimmed = params.displayName.trim();
    await ref.update({
      email: params.email,
      displayName: trimmed ? trimmed : resolveDisplayName(existing.displayName, params.email),
      ...(params.photoURL ? { photoURL: params.photoURL } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  const updated = await ref.get();
  return toUser(updated.data() as UserDoc);
}

export async function findUserByEmail(email: string): Promise<User | null> {
  const snaps = await firestore
    .collection("users")
    .where("email", "==", email)
    .limit(1)
    .get();
  if (snaps.empty || !snaps.docs[0]) return null;
  return toUser(snaps.docs[0].data() as UserDoc);
}

export async function updateNickname(uid: string, nickname: string): Promise<User> {
  const ref = firestore.collection("users").doc(uid);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new Error("User not found");
  }

  await ref.update({
    nickname,
    updatedAt: FieldValue.serverTimestamp(),
  });

  const updated = await ref.get();
  return toUser(updated.data() as UserDoc);
}
