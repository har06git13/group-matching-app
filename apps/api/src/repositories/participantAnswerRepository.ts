import { FieldValue } from "firebase-admin/firestore";
import type { Timestamp } from "firebase-admin/firestore";

import { firestore } from "../lib/firebaseAdmin.js";
import type { ParticipantAnswer, AnalyzedAnswer, EventParticipant, EventParticipantStatus } from "@mouju/shared";

type ParticipantAnswerDoc = Omit<ParticipantAnswer, "createdAt" | "updatedAt"> & {
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

type AnalyzedAnswerDoc = Omit<AnalyzedAnswer, "createdAt" | "updatedAt"> & {
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

type EventParticipantDoc = Omit<EventParticipant, "joinedAt" | "answeredAt" | "withdrawnAt" | "updatedAt"> & {
  joinedAt: Timestamp;
  answeredAt?: Timestamp;
  withdrawnAt?: Timestamp;
  updatedAt: Timestamp;
};

function toParticipantAnswer(doc: ParticipantAnswerDoc): ParticipantAnswer {
  return {
    ...doc,
    createdAt: doc.createdAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
  };
}

function toAnalyzedAnswer(doc: AnalyzedAnswerDoc): AnalyzedAnswer {
  return {
    ...doc,
    createdAt: doc.createdAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
  };
}

function answerDocId(eventId: string, uid: string): string {
  return `${eventId}_${uid}`;
}

export async function getParticipantAnswer(
  eventId: string,
  uid: string,
): Promise<ParticipantAnswer | null> {
  const id = answerDocId(eventId, uid);
  const snap = await firestore.collection("participantAnswers").doc(id).get();
  if (!snap.exists) return null;
  return toParticipantAnswer(snap.data() as ParticipantAnswerDoc);
}

export async function saveParticipantAnswer(params: {
  eventId: string;
  organizationId: string;
  uid: string;
  answers: Record<string, string | string[]>;
}): Promise<ParticipantAnswer> {
  const { eventId, organizationId, uid, answers } = params;
  const docId = answerDocId(eventId, uid);
  const ref = firestore.collection("participantAnswers").doc(docId);
  const now = FieldValue.serverTimestamp();

  const snap = await ref.get();
  if (snap.exists) {
    await ref.update({ answers, updatedAt: now });
  } else {
    await ref.set({
      answerId: docId,
      eventId,
      organizationId,
      uid,
      answers,
      createdAt: now,
      updatedAt: now,
    });
  }

  const updated = await ref.get();
  return toParticipantAnswer(updated.data() as ParticipantAnswerDoc);
}

export async function updateParticipantStatusToAnswered(
  eventId: string,
  uid: string,
): Promise<void> {
  const docId = `${eventId}_${uid}`;
  const ref = firestore.collection("eventParticipants").doc(docId);
  const snap = await ref.get();
  if (!snap.exists) return;

  const data = snap.data() as EventParticipantDoc;
  if (data.status === "withdrawn") return;

  await ref.update({
    status: "answered" as EventParticipantStatus,
    answeredAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
}

export async function getAnalyzedAnswer(
  eventId: string,
  uid: string,
): Promise<AnalyzedAnswer | null> {
  const id = answerDocId(eventId, uid);
  const snap = await firestore.collection("analyzedAnswers").doc(id).get();
  if (!snap.exists) return null;
  return toAnalyzedAnswer(snap.data() as AnalyzedAnswerDoc);
}

export async function getAnalyzedAnswersForEvent(
  eventId: string,
): Promise<AnalyzedAnswer[]> {
  const snaps = await firestore
    .collection("analyzedAnswers")
    .where("eventId", "==", eventId)
    .get();
  return snaps.docs.map((d) => toAnalyzedAnswer(d.data() as AnalyzedAnswerDoc));
}

export async function getParticipantAnswersForEvent(
  eventId: string,
): Promise<ParticipantAnswer[]> {
  const snaps = await firestore
    .collection("participantAnswers")
    .where("eventId", "==", eventId)
    .get();
  return snaps.docs.map((d) => toParticipantAnswer(d.data() as ParticipantAnswerDoc));
}

export async function saveAnalyzedAnswer(params: {
  eventId: string;
  organizationId: string;
  uid: string;
  interests: string[];
  talkTopics: string[];
  concernSummary?: string;
  supportHints: string[];
  conversationSeeds: string[];
  promptVersion: string;
}): Promise<AnalyzedAnswer> {
  const docId = answerDocId(params.eventId, params.uid);
  const ref = firestore.collection("analyzedAnswers").doc(docId);
  const now = FieldValue.serverTimestamp();

  const data: Record<string, unknown> = {
    analysisId: docId,
    eventId: params.eventId,
    organizationId: params.organizationId,
    uid: params.uid,
    interests: params.interests,
    talkTopics: params.talkTopics,
    supportHints: params.supportHints,
    conversationSeeds: params.conversationSeeds,
    promptVersion: params.promptVersion,
    updatedAt: now,
  };
  // concernSummary は任意項目。undefined を Firestore に渡すと
  // 「Cannot use "undefined" as a Firestore value」で保存失敗するため、
  // 値がある場合のみキーを付与する。
  if (params.concernSummary !== undefined) {
    data.concernSummary = params.concernSummary;
  }

  const snap = await ref.get();
  if (snap.exists) {
    await ref.update(data);
  } else {
    await ref.set({ ...data, createdAt: now });
  }

  const updated = await ref.get();
  return toAnalyzedAnswer(updated.data() as AnalyzedAnswerDoc);
}
