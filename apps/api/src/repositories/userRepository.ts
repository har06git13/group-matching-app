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
      displayName: params.displayName,
      ...(params.photoURL ? { photoURL: params.photoURL } : {}),
      createdAt: now,
      updatedAt: now,
    };
    await ref.set(data);
  } else {
    await ref.update({
      email: params.email,
      displayName: params.displayName,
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
