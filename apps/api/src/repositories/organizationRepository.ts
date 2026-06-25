import { FieldValue } from "firebase-admin/firestore";
import type { Timestamp } from "firebase-admin/firestore";

import { firestore } from "../lib/firebaseAdmin.js";
import type {
  Organization,
  OrganizationMember,
  OrganizationMemberWithUser,
  OrganizationRole,
} from "@mouju/shared";

type OrganizationDoc = Omit<Organization, "createdAt" | "updatedAt"> & {
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

type OrganizationMemberDoc = Omit<OrganizationMember, "joinedAt" | "updatedAt"> & {
  joinedAt: Timestamp;
  updatedAt: Timestamp;
};

function toOrganization(doc: OrganizationDoc): Organization {
  return {
    ...doc,
    createdAt: doc.createdAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
  };
}

function toOrganizationMember(doc: OrganizationMemberDoc): OrganizationMember {
  return {
    ...doc,
    joinedAt: doc.joinedAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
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

  const orgIds = memberSnaps.docs.map((d) => d.data().organizationId as string);
  const orgRefs = orgIds.map((id) => firestore.collection("organizations").doc(id));
  const orgSnaps = await firestore.getAll(...orgRefs);

  return orgSnaps
    .filter((s) => s.exists)
    .map((s) => toOrganization(s.data() as OrganizationDoc));
}

export async function findAdminOrganizationsByUid(uid: string): Promise<Organization[]> {
  const memberSnaps = await firestore
    .collection("organizationMembers")
    .where("uid", "==", uid)
    .get();

  if (memberSnaps.empty) return [];

  const adminOrgIds = memberSnaps.docs
    .map((d) => d.data() as OrganizationMemberDoc)
    .filter((m) => m.role === "owner" || m.role === "admin")
    .map((m) => m.organizationId);

  if (adminOrgIds.length === 0) return [];

  const orgRefs = adminOrgIds.map((id) => firestore.collection("organizations").doc(id));
  const orgSnaps = await firestore.getAll(...orgRefs);

  return orgSnaps
    .filter((s) => s.exists)
    .map((s) => toOrganization(s.data() as OrganizationDoc));
}

export async function findOrganizationById(organizationId: string): Promise<Organization | null> {
  const snap = await firestore.collection("organizations").doc(organizationId).get();
  if (!snap.exists) return null;
  return toOrganization(snap.data() as OrganizationDoc);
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
  return toOrganizationMember(snap.data() as OrganizationMemberDoc);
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

export async function getNextMemberNumber(organizationId: string): Promise<string> {
  const snaps = await firestore
    .collection("organizationMembers")
    .where("organizationId", "==", organizationId)
    .get();
  const count = snaps.size + 1;
  return `P${String(count).padStart(3, "0")}`;
}
