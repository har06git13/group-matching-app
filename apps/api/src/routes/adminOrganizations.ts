import { Router } from "express";

import type { OrganizationRole } from "@mouju/shared";
import { requireAuth } from "../middleware/auth.js";
import {
  findAdminOrganizationsByUid,
  findOrganizationById,
  findOrganizationMember,
  findOrganizationMembersWithUsers,
  updateMemberRole,
  updateOrganization,
  addOrganizationAdmin,
  transferAssignedEventsAndDowngrade,
  softDeleteOrganizationCascade,
  softDeleteMemberCascade,
  transferAssignedEventsAndDeleteMember,
} from "../repositories/organizationRepository.js";
import { findEventsByAssignedAdminUidInOrg } from "../repositories/eventRepository.js";
import { findUserByEmail } from "../repositories/userRepository.js";

const VALID_ROLES: OrganizationRole[] = ["owner", "admin", "user"];

const router = Router();

router.get("/api/admin/organizations", requireAuth, async (req, res): Promise<void> => {
  try {
    const { uid } = req.user!;
    const organizations = await findAdminOrganizationsByUid(uid);
    res.json(organizations);
  } catch (error) {
    console.error("GET /api/admin/organizations failed:", error);
    res.status(500).json({ error: "団体一覧の取得に失敗しました" });
  }
});

router.get(
  "/api/admin/organizations/:organizationId",
  requireAuth,
  async (req, res): Promise<void> => {
    try {
      const { uid } = req.user!;
      const organizationId = String(req.params.organizationId);

      const member = await findOrganizationMember(organizationId, uid);
      if (!member || (member.role !== "owner" && member.role !== "admin")) {
        res.status(403).json({ error: "この団体の管理権限がありません" });
        return;
      }

      const organization = await findOrganizationById(organizationId);
      if (!organization) {
        res.status(404).json({ error: "団体が見つかりませんでした" });
        return;
      }

      res.json({ ...organization, myRole: member.role });
    } catch (error) {
      console.error("GET /api/admin/organizations/:organizationId failed:", error);
      res.status(500).json({ error: "団体情報の取得に失敗しました" });
    }
  },
);

router.put(
  "/api/admin/organizations/:organizationId",
  requireAuth,
  async (req, res): Promise<void> => {
    try {
      const { uid } = req.user!;
      const organizationId = String(req.params.organizationId);

      const member = await findOrganizationMember(organizationId, uid);
      if (!member || member.role !== "owner") {
        res.status(403).json({ error: "団体情報の編集はオーナーのみ可能です" });
        return;
      }

      const { name } = req.body as { name?: unknown };
      if (typeof name !== "string" || name.trim().length === 0) {
        res.status(400).json({ error: "団体名を入力してください" });
        return;
      }
      if (name.trim().length > 100) {
        res.status(400).json({ error: "団体名は100文字以内で入力してください" });
        return;
      }

      const organization = await updateOrganization(organizationId, { name: name.trim() });
      res.json(organization);
    } catch (error) {
      console.error("PUT /api/admin/organizations/:organizationId failed:", error);
      res.status(500).json({ error: "団体情報の更新に失敗しました" });
    }
  },
);

router.get(
  "/api/admin/organizations/:organizationId/members",
  requireAuth,
  async (req, res): Promise<void> => {
    try {
      const { uid } = req.user!;
      const organizationId = String(req.params.organizationId);

      const member = await findOrganizationMember(organizationId, uid);
      if (!member || member.role !== "owner") {
        res.status(403).json({ error: "メンバー一覧の閲覧はオーナーのみ可能です" });
        return;
      }

      const members = await findOrganizationMembersWithUsers(organizationId);
      res.json(members);
    } catch (error) {
      console.error("GET /api/admin/organizations/:organizationId/members failed:", error);
      res.status(500).json({ error: "メンバー一覧の取得に失敗しました" });
    }
  },
);

router.put(
  "/api/admin/organizations/:organizationId/members/:targetUid/role",
  requireAuth,
  async (req, res): Promise<void> => {
    try {
      const { uid } = req.user!;
      const organizationId = String(req.params.organizationId);
      const targetUid = String(req.params.targetUid);

      const callerMember = await findOrganizationMember(organizationId, uid);
      if (!callerMember || callerMember.role !== "owner") {
        res.status(403).json({ error: "ロール変更はオーナーのみ可能です" });
        return;
      }

      if (targetUid === uid) {
        res.status(400).json({ error: "自分自身のロールは変更できません" });
        return;
      }

      const body = req.body as { role?: unknown; successorUid?: unknown };
      const { role } = body;

      if (typeof role !== "string" || !VALID_ROLES.includes(role as OrganizationRole)) {
        res.status(400).json({ error: "roleはowner / admin / user のいずれかを指定してください" });
        return;
      }

      if (role === "owner") {
        res.status(400).json({ error: "ownerへのロール変更はできません" });
        return;
      }

      // admin → user への降格: 担当イベントがある場合は引き継ぎ先が必要
      const currentMember = await findOrganizationMember(organizationId, targetUid);
      if (!currentMember) {
        res.status(404).json({ error: "メンバーが見つかりませんでした" });
        return;
      }

      if (currentMember.role === "admin" && role === "user") {
        const assignedEvents = await findEventsByAssignedAdminUidInOrg(organizationId, targetUid);

        if (assignedEvents.length > 0) {
          const { successorUid } = body;
          if (typeof successorUid !== "string" || !successorUid.trim()) {
            res.status(409).json({
              error: `このアドミンは${assignedEvents.length}件のイベントを担当しています。引き継ぎ先を選択してください。`,
              code: "REQUIRES_SUCCESSOR",
              assignedEventCount: assignedEvents.length,
            });
            return;
          }

          const successor = await findOrganizationMember(organizationId, successorUid.trim());
          if (!successor || (successor.role !== "owner" && successor.role !== "admin")) {
            res.status(400).json({ error: "引き継ぎ先はこの団体のオーナーまたはアドミンのみ設定できます" });
            return;
          }
          if (successorUid.trim() === targetUid) {
            res.status(400).json({ error: "引き継ぎ先に降格対象本人は選べません" });
            return;
          }

          const updatedMember = await transferAssignedEventsAndDowngrade(
            organizationId,
            targetUid,
            successorUid.trim(),
            assignedEvents.map((e) => e.eventId),
          );
          res.json(updatedMember);
          return;
        }
      }

      const updatedMember = await updateMemberRole(organizationId, targetUid, role as OrganizationRole);
      res.json(updatedMember);
    } catch (error) {
      if (error instanceof Error && error.message === "Member not found") {
        res.status(404).json({ error: "メンバーが見つかりませんでした" });
        return;
      }
      console.error(
        "PUT /api/admin/organizations/:organizationId/members/:uid/role failed:",
        error,
      );
      res.status(500).json({ error: "ロールの変更に失敗しました" });
    }
  },
);

// Admin 直接追加（owner のみ・イベント参加不要）
router.post(
  "/api/admin/organizations/:organizationId/admins",
  requireAuth,
  async (req, res): Promise<void> => {
    try {
      const { uid } = req.user!;
      const organizationId = String(req.params.organizationId);

      const callerMember = await findOrganizationMember(organizationId, uid);
      if (!callerMember || callerMember.role !== "owner") {
        res.status(403).json({ error: "アドミンの追加はオーナーのみ可能です" });
        return;
      }

      const { email } = req.body as { email?: unknown };
      if (typeof email !== "string" || email.trim().length === 0) {
        res.status(400).json({ error: "メールアドレスを入力してください" });
        return;
      }

      const targetUser = await findUserByEmail(email.trim().toLowerCase());
      if (!targetUser) {
        res.status(404).json({ error: "指定されたメールアドレスのユーザーが見つかりませんでした。対象者が一度ログインしていることを確認してください" });
        return;
      }

      if (targetUser.uid === uid) {
        res.status(400).json({ error: "自分自身をアドミンとして追加することはできません" });
        return;
      }

      const result = await addOrganizationAdmin(organizationId, targetUser.uid);

      const statusCode = result.outcome === "added" || result.outcome === "upgraded" ? 200 : 200;
      res.status(statusCode).json({
        outcome: result.outcome,
        member: result.member,
      });
    } catch (error) {
      console.error("POST /api/admin/organizations/:organizationId/admins failed:", error);
      res.status(500).json({ error: "アドミンの追加に失敗しました" });
    }
  },
);

// 団体削除（オーナーのみ・カスケードソフトデリート）
router.delete(
  "/api/admin/organizations/:organizationId",
  requireAuth,
  async (req, res): Promise<void> => {
    try {
      const { uid } = req.user!;
      const organizationId = String(req.params.organizationId);

      const member = await findOrganizationMember(organizationId, uid);
      if (!member || member.role !== "owner") {
        res.status(403).json({ error: "団体の削除はオーナーのみ可能です" });
        return;
      }

      await softDeleteOrganizationCascade(organizationId, uid);
      res.json({ success: true });
    } catch (error) {
      console.error("DELETE /api/admin/organizations/:organizationId failed:", error);
      res.status(500).json({ error: "団体の削除に失敗しました" });
    }
  },
);

// メンバー削除（オーナーのみ）
router.delete(
  "/api/admin/organizations/:organizationId/members/:targetUid",
  requireAuth,
  async (req, res): Promise<void> => {
    try {
      const { uid } = req.user!;
      const organizationId = String(req.params.organizationId);
      const targetUid = String(req.params.targetUid);

      const callerMember = await findOrganizationMember(organizationId, uid);
      if (!callerMember || callerMember.role !== "owner") {
        res.status(403).json({ error: "メンバーの削除はオーナーのみ可能です" });
        return;
      }

      if (targetUid === uid) {
        res.status(400).json({ error: "自分自身は削除できません" });
        return;
      }

      const targetMember = await findOrganizationMember(organizationId, targetUid);
      if (!targetMember) {
        res.status(404).json({ error: "メンバーが見つかりませんでした" });
        return;
      }

      if (targetMember.role === "owner") {
        res.status(400).json({ error: "オーナーは削除できません" });
        return;
      }

      // アドミンの場合、担当イベントがあれば引き継ぎ先が必要
      if (targetMember.role === "admin") {
        const assignedEvents = await findEventsByAssignedAdminUidInOrg(organizationId, targetUid);

        if (assignedEvents.length > 0) {
          const body = req.body as { successorUid?: unknown };
          const { successorUid } = body;
          if (typeof successorUid !== "string" || !successorUid.trim()) {
            res.status(409).json({
              error: `このアドミンは${assignedEvents.length}件のイベントを担当しています。引き継ぎ先を選択してください。`,
              code: "REQUIRES_SUCCESSOR",
              assignedEventCount: assignedEvents.length,
            });
            return;
          }

          const successor = await findOrganizationMember(organizationId, successorUid.trim());
          if (!successor || (successor.role !== "owner" && successor.role !== "admin")) {
            res.status(400).json({ error: "引き継ぎ先はこの団体のオーナーまたはアドミンのみ設定できます" });
            return;
          }
          if (successorUid.trim() === targetUid) {
            res.status(400).json({ error: "引き継ぎ先に削除対象本人は選べません" });
            return;
          }

          await transferAssignedEventsAndDeleteMember(
            organizationId,
            targetUid,
            successorUid.trim(),
            assignedEvents.map((e) => e.eventId),
            uid,
          );
          res.json({ success: true });
          return;
        }
      }

      await softDeleteMemberCascade(organizationId, targetUid, uid);
      res.json({ success: true });
    } catch (error) {
      console.error(
        "DELETE /api/admin/organizations/:organizationId/members/:uid failed:",
        error,
      );
      res.status(500).json({ error: "メンバーの削除に失敗しました" });
    }
  },
);

export { router as adminOrganizationsRouter };
