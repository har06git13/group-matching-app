import { randomBytes } from "node:crypto";

import { FieldValue } from "firebase-admin/firestore";
import type { Timestamp } from "firebase-admin/firestore";

import { firestore } from "../lib/firebaseAdmin.js";
import type { GroupResult, GroupResultStatus, GroupingCriteria, GeneratedGroup } from "@mouju/shared";

type GroupResultDoc = Omit<GroupResult, "createdAt" | "confirmedAt" | "publishedAt"> & {
  createdAt: Timestamp;
  confirmedAt?: Timestamp;
  publishedAt?: Timestamp;
};

function toGroupResult(doc: GroupResultDoc): GroupResult {
  return {
    ...doc,
    createdAt: doc.createdAt.toDate().toISOString(),
    confirmedAt: doc.confirmedAt?.toDate().toISOString(),
    publishedAt: doc.publishedAt?.toDate().toISOString(),
  };
}

function generateGroupResultId(): string {
  return `gr-${randomBytes(4).toString("hex")}`;
}

export async function getGroupResults(eventId: string): Promise<GroupResult[]> {
  const snaps = await firestore
    .collection("groupResults")
    .where("eventId", "==", eventId)
    .get();

  const results = snaps.docs.map((d) => toGroupResult(d.data() as GroupResultDoc));
  return results.sort((a, b) => a.generationNo - b.generationNo);
}

export async function getGroupResultById(groupResultId: string): Promise<GroupResult | null> {
  const snap = await firestore.collection("groupResults").doc(groupResultId).get();
  if (!snap.exists) return null;
  return toGroupResult(snap.data() as GroupResultDoc);
}

export async function saveGroupResult(params: {
  eventId: string;
  organizationId: string;
  generationNo: number;
  criteriaSnapshot: GroupingCriteria[];
  groups: GeneratedGroup[];
  overallComment: string;
  warnings: string[];
  createdBy: string;
}): Promise<GroupResult> {
  const groupResultId = generateGroupResultId();
  const ref = firestore.collection("groupResults").doc(groupResultId);
  const now = FieldValue.serverTimestamp();

  await ref.set({
    groupResultId,
    eventId: params.eventId,
    organizationId: params.organizationId,
    generationNo: params.generationNo,
    status: "draft" as GroupResultStatus,
    criteriaSnapshot: params.criteriaSnapshot,
    groups: params.groups,
    overallComment: params.overallComment,
    warnings: params.warnings,
    createdBy: params.createdBy,
    createdAt: now,
  });

  const snap = await ref.get();
  return toGroupResult(snap.data() as GroupResultDoc);
}

export async function discardDraftGroupResults(eventId: string): Promise<void> {
  const snaps = await firestore
    .collection("groupResults")
    .where("eventId", "==", eventId)
    .where("status", "==", "draft")
    .get();

  if (snaps.empty) return;

  const batch = firestore.batch();
  snaps.docs.forEach((d) => batch.update(d.ref, { status: "discarded" as GroupResultStatus }));
  await batch.commit();
}

export async function getNextGenerationNo(eventId: string): Promise<number> {
  const results = await getGroupResults(eventId);
  if (results.length === 0) return 1;
  return Math.max(...results.map((r) => r.generationNo)) + 1;
}

export async function confirmGroupResult(groupResultId: string): Promise<GroupResult> {
  const ref = firestore.collection("groupResults").doc(groupResultId);
  await ref.update({
    status: "confirmed" as GroupResultStatus,
    confirmedAt: FieldValue.serverTimestamp(),
  });
  const snap = await ref.get();
  return toGroupResult(snap.data() as GroupResultDoc);
}

export async function publishGroupResult(groupResultId: string): Promise<GroupResult> {
  const ref = firestore.collection("groupResults").doc(groupResultId);
  await ref.update({
    status: "published" as GroupResultStatus,
    publishedAt: FieldValue.serverTimestamp(),
  });
  const snap = await ref.get();
  return toGroupResult(snap.data() as GroupResultDoc);
}

export async function unpublishGroupResult(groupResultId: string): Promise<GroupResult> {
  const ref = firestore.collection("groupResults").doc(groupResultId);
  await ref.update({
    status: "confirmed" as GroupResultStatus,
    publishedAt: FieldValue.delete(),
  });
  const snap = await ref.get();
  return toGroupResult(snap.data() as GroupResultDoc);
}

export async function getPublishedGroupResult(eventId: string): Promise<GroupResult | null> {
  const snaps = await firestore
    .collection("groupResults")
    .where("eventId", "==", eventId)
    .where("status", "==", "published")
    .get();
  if (snaps.empty || !snaps.docs[0]) return null;
  return toGroupResult(snaps.docs[0].data() as GroupResultDoc);
}
