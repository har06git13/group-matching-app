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
} from "../repositories/organizationRepository.js";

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

      const { role } = req.body as { role?: unknown };
      if (typeof role !== "string" || !VALID_ROLES.includes(role as OrganizationRole)) {
        res.status(400).json({ error: "roleはowner / admin / user のいずれかを指定してください" });
        return;
      }

      if (role === "owner") {
        res.status(400).json({ error: "ownerへのロール変更はできません" });
        return;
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

export { router as adminOrganizationsRouter };
