import { randomBytes } from "node:crypto";

import { FieldValue } from "firebase-admin/firestore";
import type { Timestamp } from "firebase-admin/firestore";

import { firestore } from "../lib/firebaseAdmin.js";
import type { Event, EventStatus } from "@mouju/shared";
import { DEFAULT_TARGET_GROUP_SIZE, DEFAULT_MIN_GROUP_SIZE, DEFAULT_MAX_GROUP_SIZE, MAX_GENERATION_COUNT } from "@mouju/shared";

type EventDoc = Omit<Event, "createdAt" | "updatedAt" | "publishedAt" | "deletedAt"> & {
  createdAt: Timestamp;
  updatedAt: Timestamp;
  publishedAt?: Timestamp;
  deletedAt?: Timestamp;
  deletedBy?: string;
};

function toEvent(doc: EventDoc): Event {
  return {
    ...doc,
    createdAt: doc.createdAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
    publishedAt: doc.publishedAt?.toDate().toISOString(),
    deletedAt: doc.deletedAt?.toDate().toISOString(),
  };
}

function generateEventId(): string {
  return `evt-${randomBytes(4).toString("hex")}`;
}

export async function createEvent(params: {
  organizationId: string;
  title: string;
  purpose: string;
  description?: string;
  targetGroupSize?: number;
  minGroupSize?: number;
  maxGroupSize?: number;
  createdBy: string;
  assignedAdminUid: string;
}): Promise<Event> {
  let eventId = generateEventId();
  let ref = firestore.collection("events").doc(eventId);

  // Avoid ID collision (extremely rare but safe)
  let snap = await ref.get();
  while (snap.exists) {
    eventId = generateEventId();
    ref = firestore.collection("events").doc(eventId);
    snap = await ref.get();
  }

  const now = FieldValue.serverTimestamp();
  await ref.set({
    eventId,
    organizationId: params.organizationId,
    title: params.title,
    purpose: params.purpose,
    description: params.description ?? "",
    status: "draft" as EventStatus,
    assignedAdminUid: params.assignedAdminUid,
    createdBy: params.createdBy,
    targetGroupSize: params.targetGroupSize ?? DEFAULT_TARGET_GROUP_SIZE,
    minGroupSize: params.minGroupSize ?? DEFAULT_MIN_GROUP_SIZE,
    maxGroupSize: params.maxGroupSize ?? DEFAULT_MAX_GROUP_SIZE,
    currentGenerationCount: 0,
    maxGenerationCount: MAX_GENERATION_COUNT,
    createdAt: now,
    updatedAt: now,
  });

  const created = await ref.get();
  return toEvent(created.data() as EventDoc);
}

export async function findEventById(eventId: string): Promise<Event | null> {
  const snap = await firestore.collection("events").doc(eventId).get();
  if (!snap.exists) return null;
  const event = toEvent(snap.data() as EventDoc);
  if (event.deletedAt) return null; // 削除済みイベントは存在しないとして扱う
  return event;
}

export async function findEventsByOrganizationId(organizationId: string): Promise<Event[]> {
  const snaps = await firestore
    .collection("events")
    .where("organizationId", "==", organizationId)
    .get();

  const events = snaps.docs
    .map((d) => toEvent(d.data() as EventDoc))
    .filter((e) => !e.deletedAt); // 削除済みイベントを除外
  return events.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function updateEvent(
  eventId: string,
  data: {
    title?: string;
    purpose?: string;
    description?: string;
    targetGroupSize?: number;
    minGroupSize?: number;
    maxGroupSize?: number;
    groupingNeedsRegeneration?: boolean;
  },
): Promise<Event> {
  const ref = firestore.collection("events").doc(eventId);
  // イベント情報の編集は1回の update で原子的に反映する
  // （人数設定と再生成必要フラグを同時に更新して不整合を防ぐ）。
  await ref.update({
    ...data,
    updatedAt: FieldValue.serverTimestamp(),
  });
  const snap = await ref.get();
  return toEvent(snap.data() as EventDoc);
}

// グループ生成/再生成が正常完了した後に、再生成必要フラグを解除する。
export async function clearGroupingNeedsRegeneration(eventId: string): Promise<void> {
  await firestore.collection("events").doc(eventId).update({
    groupingNeedsRegeneration: false,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

export async function updateEventAssignedAdmin(
  eventId: string,
  assignedAdminUid: string,
): Promise<Event> {
  const ref = firestore.collection("events").doc(eventId);
  await ref.update({
    assignedAdminUid,
    updatedAt: FieldValue.serverTimestamp(),
  });
  const snap = await ref.get();
  return toEvent(snap.data() as EventDoc);
}

export async function updateEventStatus(eventId: string, status: EventStatus): Promise<Event> {
  const ref = firestore.collection("events").doc(eventId);
  await ref.update({
    status,
    updatedAt: FieldValue.serverTimestamp(),
  });
  const snap = await ref.get();
  return toEvent(snap.data() as EventDoc);
}

export async function incrementGenerationCount(eventId: string): Promise<Event> {
  const ref = firestore.collection("events").doc(eventId);
  await ref.update({
    currentGenerationCount: FieldValue.increment(1),
    updatedAt: FieldValue.serverTimestamp(),
  });
  const snap = await ref.get();
  return toEvent(snap.data() as EventDoc);
}

export async function findEventsByAssignedAdminUidInOrg(
  organizationId: string,
  uid: string,
): Promise<Event[]> {
  const snaps = await firestore
    .collection("events")
    .where("organizationId", "==", organizationId)
    .where("assignedAdminUid", "==", uid)
    .get();
  return snaps.docs
    .map((d) => toEvent(d.data() as EventDoc))
    .filter((e) => !e.deletedAt); // 削除済みイベントを除外
}

// イベントをソフトデリートする（イベントドキュメントのみ）
export async function softDeleteEvent(eventId: string, uid: string): Promise<void> {
  const now = FieldValue.serverTimestamp();
  await firestore.collection("events").doc(eventId).update({
    deletedAt: now,
    deletedBy: uid,
    updatedAt: now,
  });
}

// イベントをカスケードソフトデリートする（イベント・参加者・サブコレクション）
export async function softDeleteEventCascade(eventId: string, uid: string): Promise<void> {
  const now = FieldValue.serverTimestamp();
  const allRefs: FirebaseFirestore.DocumentReference[] = [];

  // 1. イベントドキュメント
  allRefs.push(firestore.collection("events").doc(eventId));

  // 2. サブコレクション全件
  const [participants, questions, criteria, answers, analyzed, results] = await Promise.all([
    firestore.collection("eventParticipants").where("eventId", "==", eventId).get(),
    firestore.collection("eventQuestions").where("eventId", "==", eventId).get(),
    firestore.collection("groupingCriteria").where("eventId", "==", eventId).get(),
    firestore.collection("participantAnswers").where("eventId", "==", eventId).get(),
    firestore.collection("analyzedAnswers").where("eventId", "==", eventId).get(),
    firestore.collection("groupResults").where("eventId", "==", eventId).get(),
  ]);

  participants.docs.forEach((d) => allRefs.push(d.ref));
  questions.docs.forEach((d) => allRefs.push(d.ref));
  criteria.docs.forEach((d) => allRefs.push(d.ref));
  answers.docs.forEach((d) => allRefs.push(d.ref));
  analyzed.docs.forEach((d) => allRefs.push(d.ref));
  results.docs.forEach((d) => allRefs.push(d.ref));

  // Firestoreの500件制限を考慮して450件ずつバッチ処理
  const CHUNK_SIZE = 450;
  for (let i = 0; i < allRefs.length; i += CHUNK_SIZE) {
    const chunk = allRefs.slice(i, i + CHUNK_SIZE);
    const b = firestore.batch();
    for (const ref of chunk) {
      b.update(ref, { deletedAt: now, deletedBy: uid });
    }
    await b.commit();
  }
}
