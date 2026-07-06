import { randomBytes } from "node:crypto";

import { FieldValue } from "firebase-admin/firestore";
import type { Timestamp } from "firebase-admin/firestore";

import { firestore } from "../lib/firebaseAdmin.js";
import type { Event, EventStatus } from "@mouju/shared";
import { DEFAULT_TARGET_GROUP_SIZE, DEFAULT_MIN_GROUP_SIZE, DEFAULT_MAX_GROUP_SIZE, MAX_GENERATION_COUNT } from "@mouju/shared";

type EventDoc = Omit<Event, "createdAt" | "updatedAt" | "publishedAt"> & {
  createdAt: Timestamp;
  updatedAt: Timestamp;
  publishedAt?: Timestamp;
};

function toEvent(doc: EventDoc): Event {
  return {
    ...doc,
    createdAt: doc.createdAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
    publishedAt: doc.publishedAt?.toDate().toISOString(),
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
  return toEvent(snap.data() as EventDoc);
}

export async function findEventsByOrganizationId(organizationId: string): Promise<Event[]> {
  const snaps = await firestore
    .collection("events")
    .where("organizationId", "==", organizationId)
    .get();

  const events = snaps.docs.map((d) => toEvent(d.data() as EventDoc));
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
  },
): Promise<Event> {
  const ref = firestore.collection("events").doc(eventId);
  await ref.update({
    ...data,
    updatedAt: FieldValue.serverTimestamp(),
  });
  const snap = await ref.get();
  return toEvent(snap.data() as EventDoc);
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
  return snaps.docs.map((d) => toEvent(d.data() as EventDoc));
}
