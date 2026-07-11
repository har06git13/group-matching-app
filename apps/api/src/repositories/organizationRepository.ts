import { FieldValue } from "firebase-admin/firestore";
import type { Timestamp, WriteBatch } from "firebase-admin/firestore";

import { firestore } from "../lib/firebaseAdmin.js";
import type {
  Organization,
  OrganizationMember,
  OrganizationMemberWithUser,
  OrganizationRole,
} from "@mouju/shared";

type OrganizationDoc = Omit<Organization, "createdAt" | "updatedAt" | "deletedAt"> & {
  createdAt: Timestamp;
  updatedAt: Timestamp;
  deletedAt?: Timestamp;
  deletedBy?: string;
};

type OrganizationMemberDoc = Omit<OrganizationMember, "joinedAt" | "updatedAt" | "deletedAt"> & {
  joinedAt: Timestamp;
  updatedAt: Timestamp;
  deletedAt?: Timestamp;
  deletedBy?: string;
};

function toOrganization(doc: OrganizationDoc): Organization {
  return {
    ...doc,
    createdAt: doc.createdAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
    deletedAt: doc.deletedAt?.toDate().toISOString(),
  };
}

function toOrganizationMember(doc: OrganizationMemberDoc): OrganizationMember {
  return {
    ...doc,
    joinedAt: doc.joinedAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
    deletedAt: doc.deletedAt?.toDate().toISOString(),
  };
}

export async function createOrganization(params: {
  name: string;
  ownerUid: string;
}): Promise<Organization> {
  const orgRef = firestore.collection("organizations").doc();
  const organizationId = orgRef.id;
  const memberId = `${organizationId}_${params.ownerUid}`;
  const memberRef = firestore.collection("organizationMembers").doc(memberId);
  const counterRef = firestore.collection("organizationCounters").doc(organizationId);

  const now = FieldValue.serverTimestamp();

  await firestore.runTransaction(async (t) => {
    t.set(orgRef, {
      organizationId,
      name: params.name,
      ownerUid: params.ownerUid,
      createdAt: now,
      updatedAt: now,
    });
    t.set(memberRef, {
      organizationMemberId: memberId,
      organizationId,
      uid: params.ownerUid,
      role: "owner",
      memberNumber: "P001",
      joinedAt: now,
      updatedAt: now,
    });
    // カウンターをオーナー分(1)で初期化し、以降の joinEvent と整合させる
    t.set(counterRef, { memberCount: 1 });
  });

  const snap = await orgRef.get();
  return toOrganization(snap.data() as OrganizationDoc);
}

export async function findOrganizationsByUid(uid: string): Promise<Organization[]> {
  const memberSnaps = await firestore
    .collection("organizationMembers")
    .where("uid", "==", uid)
    .get();

  if (memberSnaps.empty) return [];

  // 削除済みメンバーを除外
  const orgIds = memberSnaps.docs
    .map((d) => d.data() as OrganizationMemberDoc)
    .filter((m) => !m.deletedAt)
    .map((m) => m.organizationId);

  if (orgIds.length === 0) return [];

  const orgRefs = orgIds.map((id) => firestore.collection("organizations").doc(id));
  const orgSnaps = await firestore.getAll(...orgRefs);

  return orgSnaps
    .filter((s) => s.exists)
    .map((s) => toOrganization(s.data() as OrganizationDoc))
    .filter((org) => !org.deletedAt); // 削除済み団体を除外
}

export async function findAdminOrganizationsByUid(uid: string): Promise<Organization[]> {
  const memberSnaps = await firestore
    .collection("organizationMembers")
    .where("uid", "==", uid)
    .get();

  if (memberSnaps.empty) return [];

  // 削除済みメンバーを除外
  const adminOrgIds = memberSnaps.docs
    .map((d) => d.data() as OrganizationMemberDoc)
    .filter((m) => !m.deletedAt && (m.role === "owner" || m.role === "admin"))
    .map((m) => m.organizationId);

  if (adminOrgIds.length === 0) return [];

  const orgRefs = adminOrgIds.map((id) => firestore.collection("organizations").doc(id));
  const orgSnaps = await firestore.getAll(...orgRefs);

  return orgSnaps
    .filter((s) => s.exists)
    .map((s) => toOrganization(s.data() as OrganizationDoc))
    .filter((org) => !org.deletedAt); // 削除済み団体を除外
}

export async function findOrganizationById(organizationId: string): Promise<Organization | null> {
  const snap = await firestore.collection("organizations").doc(organizationId).get();
  if (!snap.exists) return null;
  const org = toOrganization(snap.data() as OrganizationDoc);
  if (org.deletedAt) return null; // 削除済み団体は存在しないとして扱う
  return org;
}

export async function updateOrganization(
  organizationId: string,
  data: { name: string },
): Promise<Organization> {
  const ref = firestore.collection("organizations").doc(organizationId);
  await ref.update({
    name: data.name,
    updatedAt: FieldValue.serverTimestamp(),
  });
  const snap = await ref.get();
  return toOrganization(snap.data() as OrganizationDoc);
}

export async function findOrganizationMember(
  organizationId: string,
  uid: string,
): Promise<OrganizationMember | null> {
  const id = `${organizationId}_${uid}`;
  const snap = await firestore.collection("organizationMembers").doc(id).get();
  if (!snap.exists) return null;
  const member = toOrganizationMember(snap.data() as OrganizationMemberDoc);
  if (member.deletedAt) return null; // 削除済みメンバーは存在しないとして扱う
  return member;
}

export async function findOrganizationMembersWithUsers(
  organizationId: string,
): Promise<OrganizationMemberWithUser[]> {
  const memberSnaps = await firestore
    .collection("organizationMembers")
    .where("organizationId", "==", organizationId)
    .get();

  if (memberSnaps.empty) return [];

  const members = memberSnaps.docs
    .map((d) => toOrganizationMember(d.data() as OrganizationMemberDoc))
    .filter((m) => !m.deletedAt) // 削除済みメンバーを除外
    .sort((a, b) => a.memberNumber.localeCompare(b.memberNumber));

  const userRefs = members.map((m) => firestore.collection("users").doc(m.uid));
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

  return members.map((m) => {
    const user = userMap.get(m.uid);
    return {
      ...m,
      userDisplayName: user?.displayName ?? "",
      userEmail: user?.email ?? "",
      userNickname: user?.nickname,
      userPhotoURL: user?.photoURL,
    };
  });
}

export async function updateMemberRole(
  organizationId: string,
  uid: string,
  role: OrganizationRole,
): Promise<OrganizationMember> {
  const id = `${organizationId}_${uid}`;
  const ref = firestore.collection("organizationMembers").doc(id);

  const snap = await ref.get();
  if (!snap.exists) throw new Error("Member not found");

  const current = snap.data() as OrganizationMemberDoc;
  if (current.role === "owner") throw new Error("Cannot change owner's role");

  await ref.update({
    role,
    updatedAt: FieldValue.serverTimestamp(),
  });

  const updated = await ref.get();
  return toOrganizationMember(updated.data() as OrganizationMemberDoc);
}

// 担当イベントを successorUid に一括引き継ぎし、その後対象メンバーを user に降格する。
// Firestore batch で events の assignedAdminUid 更新 + member role 更新を一括コミット。
export async function transferAssignedEventsAndDowngrade(
  organizationId: string,
  targetUid: string,
  successorUid: string,
  assignedEventIds: string[],
): Promise<OrganizationMember> {
  const now = FieldValue.serverTimestamp();
  const batch: WriteBatch = firestore.batch();

  for (const eventId of assignedEventIds) {
    const eventRef = firestore.collection("events").doc(eventId);
    batch.update(eventRef, { assignedAdminUid: successorUid, updatedAt: now });
  }

  const memberId = `${organizationId}_${targetUid}`;
  const memberRef = firestore.collection("organizationMembers").doc(memberId);
  batch.update(memberRef, { role: "user", updatedAt: now });

  await batch.commit();

  const snap = await memberRef.get();
  if (!snap.exists) throw new Error("Member not found after transfer");
  return toOrganizationMember(snap.data() as OrganizationMemberDoc);
}

// ── ソフトデリート関連 ────────────────────────────────────────

// ドキュメントリストを450件ずつバッチでソフトデリートするユーティリティ
async function batchSoftDelete(
  refs: FirebaseFirestore.DocumentReference[],
  deletedBy: string,
  now: FirebaseFirestore.FieldValue,
): Promise<void> {
  const CHUNK_SIZE = 450;
  for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
    const chunk = refs.slice(i, i + CHUNK_SIZE);
    const b = firestore.batch();
    for (const ref of chunk) {
      b.update(ref, { deletedAt: now, deletedBy });
    }
    await b.commit();
  }
}

// 団体をソフトデリートする（団体ドキュメントのみ）
export async function softDeleteOrganization(organizationId: string, uid: string): Promise<void> {
  const now = FieldValue.serverTimestamp();
  await firestore.collection("organizations").doc(organizationId).update({
    deletedAt: now,
    deletedBy: uid,
    updatedAt: now,
  });
}

// 団体をカスケードソフトデリートする（団体・メンバー・イベント・サブコレクション）
export async function softDeleteOrganizationCascade(
  organizationId: string,
  uid: string,
): Promise<void> {
  const now = FieldValue.serverTimestamp();
  const allRefs: FirebaseFirestore.DocumentReference[] = [];

  // 1. 団体ドキュメント
  allRefs.push(firestore.collection("organizations").doc(organizationId));

  // 2. 全メンバー
  const memberSnaps = await firestore
    .collection("organizationMembers")
    .where("organizationId", "==", organizationId)
    .get();
  memberSnaps.docs.forEach((d) => allRefs.push(d.ref));

  // 3. 全イベント
  const eventSnaps = await firestore
    .collection("events")
    .where("organizationId", "==", organizationId)
    .get();
  eventSnaps.docs.forEach((d) => allRefs.push(d.ref));

  // 4. 各イベントのサブコレクション
  const eventIds = eventSnaps.docs.map((d) => d.id);
  for (const eventId of eventIds) {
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
  }

  await batchSoftDelete(allRefs, uid, now);
}

// メンバーをソフトデリートし、当該団体でのアクティブな参加をwithdrawする
export async function softDeleteMemberCascade(
  organizationId: string,
  targetUid: string,
  deletedBy: string,
): Promise<void> {
  const now = FieldValue.serverTimestamp();

  // メンバードキュメントをソフトデリート
  const memberId = `${organizationId}_${targetUid}`;
  await firestore.collection("organizationMembers").doc(memberId).update({
    deletedAt: now,
    deletedBy,
    updatedAt: now,
  });

  // 当該団体のイベントへのアクティブ参加をwithdraw
  const participantSnaps = await firestore
    .collection("eventParticipants")
    .where("organizationId", "==", organizationId)
    .where("uid", "==", targetUid)
    .get();

  const activeParticipants = participantSnaps.docs.filter(
    (d) => (d.data() as { status: string }).status !== "withdrawn",
  );

  if (activeParticipants.length > 0) {
    const CHUNK_SIZE = 450;
    for (let i = 0; i < activeParticipants.length; i += CHUNK_SIZE) {
      const chunk = activeParticipants.slice(i, i + CHUNK_SIZE);
      const b = firestore.batch();
      for (const d of chunk) {
        b.update(d.ref, {
          status: "withdrawn",
          withdrawnAt: now,
          updatedAt: now,
        });
      }
      await b.commit();
    }
  }
}

// 担当イベントを引き継いでからメンバーをソフトデリートする
export async function transferAssignedEventsAndDeleteMember(
  organizationId: string,
  targetUid: string,
  successorUid: string,
  assignedEventIds: string[],
  deletedBy: string,
): Promise<void> {
  const now = FieldValue.serverTimestamp();
  const b: WriteBatch = firestore.batch();

  for (const eventId of assignedEventIds) {
    const eventRef = firestore.collection("events").doc(eventId);
    b.update(eventRef, { assignedAdminUid: successorUid, updatedAt: now });
  }

  await b.commit();

  await softDeleteMemberCascade(organizationId, targetUid, deletedBy);
}

export type AddAdminResult =
  | { outcome: "added"; member: OrganizationMember }
  | { outcome: "upgraded"; member: OrganizationMember }
  | { outcome: "already_admin"; member: OrganizationMember }
  | { outcome: "already_owner"; member: OrganizationMember };

export async function addOrganizationAdmin(
  organizationId: string,
  targetUid: string,
): Promise<AddAdminResult> {
  const id = `${organizationId}_${targetUid}`;
  const ref = firestore.collection("organizationMembers").doc(id);
  const counterRef = firestore.collection("organizationCounters").doc(organizationId);
  const now = FieldValue.serverTimestamp();

  const snap = await ref.get();

  if (snap.exists) {
    const current = snap.data() as OrganizationMemberDoc;

    if (current.role === "owner") {
      return { outcome: "already_owner", member: toOrganizationMember(current) };
    }
    if (current.role === "admin") {
      return { outcome: "already_admin", member: toOrganizationMember(current) };
    }

    // role === "user" → "admin" に昇格
    await ref.update({ role: "admin", updatedAt: now });
    const updated = await ref.get();
    return { outcome: "upgraded", member: toOrganizationMember(updated.data() as OrganizationMemberDoc) };
  }

  // 未登録 → memberNumber をアトミック採番して新規作成
  let memberNumber = "P001";
  await firestore.runTransaction(async (t) => {
    const counterSnap = await t.get(counterRef);
    const currentCount = counterSnap.exists ? (counterSnap.data()!.memberCount as number) : 0;
    const newCount = currentCount + 1;
    memberNumber = `P${String(newCount).padStart(3, "0")}`;
    t.set(counterRef, { memberCount: newCount }, { merge: true });
    t.set(ref, {
      organizationMemberId: id,
      organizationId,
      uid: targetUid,
      role: "admin",
      memberNumber,
      joinedAt: now,
      updatedAt: now,
    });
  });

  const created = await ref.get();
  return { outcome: "added", member: toOrganizationMember(created.data() as OrganizationMemberDoc) };
}

