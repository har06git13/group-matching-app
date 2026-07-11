import { FieldValue } from "firebase-admin/firestore";
import type { Timestamp } from "firebase-admin/firestore";

import { firestore } from "../lib/firebaseAdmin.js";
import type {
  EventParticipant,
  EventParticipantStatus,
  EventParticipantWithUser,
  EventWithMyParticipant,
  Event,
} from "@mouju/shared";

type EventParticipantDoc = Omit<EventParticipant, "joinedAt" | "answeredAt" | "withdrawnAt" | "updatedAt"> & {
  joinedAt: Timestamp;
  answeredAt?: Timestamp;
  withdrawnAt?: Timestamp;
  updatedAt: Timestamp;
};

type EventDoc = Omit<Event, "createdAt" | "updatedAt" | "publishedAt"> & {
  createdAt: Timestamp;
  updatedAt: Timestamp;
  publishedAt?: Timestamp;
};

function toEventParticipant(doc: EventParticipantDoc): EventParticipant {
  return {
    ...doc,
    joinedAt: doc.joinedAt.toDate().toISOString(),
    answeredAt: doc.answeredAt?.toDate().toISOString(),
    withdrawnAt: doc.withdrawnAt?.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
  };
}

function toEvent(doc: EventDoc): Event {
  return {
    ...doc,
    createdAt: doc.createdAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
    publishedAt: doc.publishedAt?.toDate().toISOString(),
  };
}

function participantDocId(eventId: string, uid: string): string {
  return `${eventId}_${uid}`;
}

export async function findEventParticipant(
  eventId: string,
  uid: string,
): Promise<EventParticipant | null> {
  const id = participantDocId(eventId, uid);
  const snap = await firestore.collection("eventParticipants").doc(id).get();
  if (!snap.exists) return null;
  return toEventParticipant(snap.data() as EventParticipantDoc);
}

export async function findEventParticipants(eventId: string): Promise<EventParticipantWithUser[]> {
  const snaps = await firestore
    .collection("eventParticipants")
    .where("eventId", "==", eventId)
    .get();

  if (snaps.empty) return [];

  const participants = snaps.docs
    .map((d) => toEventParticipant(d.data() as EventParticipantDoc))
    .sort((a, b) => a.memberNumber.localeCompare(b.memberNumber));

  const userRefs = participants.map((p) => firestore.collection("users").doc(p.uid));
  const userSnaps = await firestore.getAll(...userRefs);

  const userMap = new Map<
    string,
    { displayName: string; email: string; nickname?: string; photoURL?: string }
  >();
  userSnaps.forEach((snap) => {
    if (snap.exists) {
      const data = snap.data()!;
      userMap.set(snap.id, {
        displayName: (data.displayName as string) ?? "",
        email: (data.email as string) ?? "",
        nickname: data.nickname as string | undefined,
        photoURL: data.photoURL as string | undefined,
      });
    }
  });

  return participants.map((p) => {
    const user = userMap.get(p.uid);
    return {
      ...p,
      userDisplayName: user?.displayName ?? "",
      userEmail: user?.email ?? "",
      userNickname: user?.nickname,
      userPhotoURL: user?.photoURL,
    };
  });
}

export async function joinEvent(params: {
  eventId: string;
  organizationId: string;
  uid: string;
}): Promise<EventParticipant> {
  const { eventId, organizationId, uid } = params;
  const docId = participantDocId(eventId, uid);
  const participantRef = firestore.collection("eventParticipants").doc(docId);
  const memberDocId = `${organizationId}_${uid}`;
  const memberRef = firestore.collection("organizationMembers").doc(memberDocId);
  // organizationCounters/{organizationId} でメンバー番号をアトミックに管理
  const counterRef = firestore.collection("organizationCounters").doc(organizationId);
  const now = FieldValue.serverTimestamp();

  let resultStatus: "created" | "alreadyJoined" | "withdrawn" = "created" as "created" | "alreadyJoined" | "withdrawn";

  await firestore.runTransaction(async (t) => {
    // トランザクション内では先に全 read を完了させる
    const [participantSnap, memberSnap, counterSnap] = await Promise.all([
      t.get(participantRef),
      t.get(memberRef),
      t.get(counterRef),
    ]);

    if (participantSnap.exists) {
      const existing = participantSnap.data() as EventParticipantDoc;
      resultStatus = existing.status === "withdrawn" ? "withdrawn" : "alreadyJoined";
      return;
    }

    // memberNumber をアトミックに採番
    let memberNumber: string;
    if (!memberSnap.exists) {
      const currentCount = counterSnap.exists
        ? (counterSnap.data()!.memberCount as number)
        : 0;
      const newCount = currentCount + 1;
      memberNumber = `P${String(newCount).padStart(3, "0")}`;
      t.set(counterRef, { memberCount: newCount }, { merge: true });
      t.set(memberRef, {
        organizationMemberId: memberDocId,
        organizationId,
        uid,
        role: "user",
        memberNumber,
        joinedAt: now,
        updatedAt: now,
      });
    } else {
      memberNumber = memberSnap.data()!.memberNumber as string;
    }

    t.set(participantRef, {
      eventParticipantId: docId,
      eventId,
      organizationId,
      uid,
      memberNumber,
      status: "joined" as EventParticipantStatus,
      joinedAt: now,
      updatedAt: now,
    });
  });

  if (resultStatus === "alreadyJoined") throw new Error("Already joined");
  if (resultStatus === "withdrawn") return rejoinEvent(eventId, uid);

  const snap = await participantRef.get();
  return toEventParticipant(snap.data() as EventParticipantDoc);
}

export async function withdrawParticipant(
  eventId: string,
  uid: string,
): Promise<EventParticipant> {
  const docId = participantDocId(eventId, uid);
  const ref = firestore.collection("eventParticipants").doc(docId);

  const snap = await ref.get();
  if (!snap.exists) throw new Error("Participant not found");

  const data = snap.data() as EventParticipantDoc;
  if (data.status === "withdrawn") throw new Error("Already withdrawn");

  await ref.update({
    status: "withdrawn" as EventParticipantStatus,
    withdrawnAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  const updated = await ref.get();
  return toEventParticipant(updated.data() as EventParticipantDoc);
}

export async function rejoinEvent(eventId: string, uid: string): Promise<EventParticipant> {
  const docId = participantDocId(eventId, uid);
  const ref = firestore.collection("eventParticipants").doc(docId);

  const snap = await ref.get();
  if (!snap.exists) throw new Error("Participant record not found");

  const data = snap.data() as EventParticipantDoc;
  if (data.status !== "withdrawn") throw new Error("Not withdrawn");

  // If user had answered before, restore to 'answered', otherwise 'joined'
  const hasAnswer = !!data.answeredAt;
  const newStatus: EventParticipantStatus = hasAnswer ? "answered" : "joined";

  await ref.update({
    status: newStatus,
    updatedAt: FieldValue.serverTimestamp(),
  });

  const updated = await ref.get();
  return toEventParticipant(updated.data() as EventParticipantDoc);
}

export async function adminWithdrawParticipant(
  eventId: string,
  uid: string,
): Promise<EventParticipant> {
  return withdrawParticipant(eventId, uid);
}

export async function findMyEvents(uid: string): Promise<EventWithMyParticipant[]> {
  const participantSnaps = await firestore
    .collection("eventParticipants")
    .where("uid", "==", uid)
    .get();

  if (participantSnaps.empty) return [];

  const participants = participantSnaps.docs.map((d) =>
    toEventParticipant(d.data() as EventParticipantDoc),
  );

  const eventIds = [...new Set(participants.map((p) => p.eventId))];
  const eventRefs = eventIds.map((id) => firestore.collection("events").doc(id));
  const eventSnaps = await firestore.getAll(...eventRefs);

  const eventMap = new Map<string, Event>();
  eventSnaps.forEach((snap) => {
    if (snap.exists) {
      const data = snap.data()!;
      // 削除済みイベントを除外（deletedAt フィールドが存在する場合はスキップ）
      if (!data.deletedAt) {
        eventMap.set(snap.id, toEvent(data as EventDoc));
      }
    }
  });

  const result: EventWithMyParticipant[] = [];
  for (const p of participants) {
    const event = eventMap.get(p.eventId);
    if (event) {
      result.push({ ...event, myStatus: p.status });
    }
  }

  result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return result;
}
