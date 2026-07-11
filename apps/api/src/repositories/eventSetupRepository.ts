import { randomBytes } from "node:crypto";

import { FieldValue } from "firebase-admin/firestore";
import type { Timestamp } from "firebase-admin/firestore";

import { firestore } from "../lib/firebaseAdmin.js";
import type { EventQuestion, GroupingCriteria, AiExecutionLog, QuestionType } from "@mouju/shared";

type EventQuestionDoc = Omit<EventQuestion, "createdAt" | "approvedAt"> & {
  createdAt: Timestamp;
  approvedAt?: Timestamp;
};

type GroupingCriteriaDoc = Omit<GroupingCriteria, "createdAt" | "approvedAt"> & {
  createdAt: Timestamp;
  approvedAt?: Timestamp;
};

function toEventQuestion(doc: EventQuestionDoc): EventQuestion {
  return {
    ...doc,
    createdAt: doc.createdAt.toDate().toISOString(),
    approvedAt: doc.approvedAt?.toDate().toISOString(),
  };
}

function toGroupingCriteria(doc: GroupingCriteriaDoc): GroupingCriteria {
  return {
    ...doc,
    createdAt: doc.createdAt.toDate().toISOString(),
    approvedAt: doc.approvedAt?.toDate().toISOString(),
  };
}

function generateId(prefix: string): string {
  return `${prefix}-${randomBytes(4).toString("hex")}`;
}

export async function getEventQuestions(eventId: string): Promise<EventQuestion[]> {
  const snaps = await firestore
    .collection("eventQuestions")
    .where("eventId", "==", eventId)
    .get();
  const questions = snaps.docs.map((d) => toEventQuestion(d.data() as EventQuestionDoc));
  return questions.sort((a, b) => a.order - b.order);
}

export async function getGroupingCriteria(eventId: string): Promise<GroupingCriteria[]> {
  const snaps = await firestore
    .collection("groupingCriteria")
    .where("eventId", "==", eventId)
    .get();
  const criteria = snaps.docs.map((d) => toGroupingCriteria(d.data() as GroupingCriteriaDoc));
  return criteria.sort((a, b) => a.priority - b.priority);
}

export async function replaceEventSetup(
  eventId: string,
  questions: Array<{
    text: string;
    questionType: QuestionType;
    options?: string[];
    required: boolean;
    order: number;
    source: "ai" | "manual";
  }>,
  criteria: Array<{
    label: string;
    description: string;
    priority: number;
    weight: number;
    // この基準に対応する質問の order 群（questionId へ変換して保存する）。省略可。
    relatedQuestionOrders?: number[];
  }>,
): Promise<{ questions: EventQuestion[]; criteria: GroupingCriteria[] }> {
  const deleteBatch = firestore.batch();

  const existingQ = await firestore
    .collection("eventQuestions")
    .where("eventId", "==", eventId)
    .where("status", "==", "draft")
    .get();
  existingQ.docs.forEach((d) => deleteBatch.delete(d.ref));

  const existingC = await firestore
    .collection("groupingCriteria")
    .where("eventId", "==", eventId)
    .where("status", "==", "draft")
    .get();
  existingC.docs.forEach((d) => deleteBatch.delete(d.ref));

  await deleteBatch.commit();

  const saveBatch = firestore.batch();
  const now = FieldValue.serverTimestamp();
  const questionRefs: FirebaseFirestore.DocumentReference[] = [];
  const criteriaRefs: FirebaseFirestore.DocumentReference[] = [];

  // 基準の relatedQuestionOrders を questionId に変換するため、order→questionId を記録する。
  const orderToQuestionId = new Map<number, string>();

  for (const q of questions) {
    const questionId = generateId("q");
    const ref = firestore.collection("eventQuestions").doc(questionId);
    questionRefs.push(ref);
    orderToQuestionId.set(q.order, questionId);
    const doc: Record<string, unknown> = {
      questionId,
      eventId,
      text: q.text,
      questionType: q.questionType,
      required: q.required,
      order: q.order,
      source: q.source,
      status: "draft",
      createdAt: now,
    };
    if (q.options && q.options.length > 0) {
      doc.options = q.options;
    }
    saveBatch.set(ref, doc);
  }

  for (const c of criteria) {
    const criteriaId = generateId("c");
    const ref = firestore.collection("groupingCriteria").doc(criteriaId);
    criteriaRefs.push(ref);
    const doc: Record<string, unknown> = {
      criteriaId,
      eventId,
      label: c.label,
      description: c.description,
      priority: c.priority,
      weight: c.weight,
      status: "draft",
      createdAt: now,
    };
    // 対応する質問の questionId を紐づける（存在する order のみ）。
    const relatedQuestionIds = (c.relatedQuestionOrders ?? [])
      .map((o) => orderToQuestionId.get(o))
      .filter((id): id is string => id !== undefined);
    if (relatedQuestionIds.length > 0) {
      doc.relatedQuestionIds = relatedQuestionIds;
    }
    saveBatch.set(ref, doc);
  }

  await saveBatch.commit();

  const savedQuestions = await Promise.all(questionRefs.map(async (ref) => {
    const snap = await ref.get();
    return toEventQuestion(snap.data() as EventQuestionDoc);
  }));

  const savedCriteria = await Promise.all(criteriaRefs.map(async (ref) => {
    const snap = await ref.get();
    return toGroupingCriteria(snap.data() as GroupingCriteriaDoc);
  }));

  return {
    questions: savedQuestions.sort((a, b) => a.order - b.order),
    criteria: savedCriteria.sort((a, b) => a.priority - b.priority),
  };
}

export async function approveEventSetup(
  eventId: string,
): Promise<{ questions: EventQuestion[]; criteria: GroupingCriteria[] }> {
  const now = FieldValue.serverTimestamp();
  const batch = firestore.batch();

  const questionSnaps = await firestore
    .collection("eventQuestions")
    .where("eventId", "==", eventId)
    .where("status", "==", "draft")
    .get();
  questionSnaps.docs.forEach((d) =>
    batch.update(d.ref, { status: "approved", approvedAt: now }),
  );

  const criteriaSnaps = await firestore
    .collection("groupingCriteria")
    .where("eventId", "==", eventId)
    .where("status", "==", "draft")
    .get();
  criteriaSnaps.docs.forEach((d) =>
    batch.update(d.ref, { status: "approved", approvedAt: now }),
  );

  await batch.commit();

  return {
    questions: await getEventQuestions(eventId),
    criteria: await getGroupingCriteria(eventId),
  };
}

export async function saveAiExecutionLog(
  data: Omit<AiExecutionLog, "aiExecutionLogId" | "createdAt">,
): Promise<void> {
  const aiExecutionLogId = generateId("aelog");
  const ref = firestore.collection("aiExecutionLogs").doc(aiExecutionLogId);
  await ref.set({
    ...data,
    aiExecutionLogId,
    createdAt: FieldValue.serverTimestamp(),
  });
}
