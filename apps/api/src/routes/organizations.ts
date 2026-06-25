import { Router } from "express";

import { requireAuth } from "../middleware/auth.js";
import {
  createOrganization,
  findOrganizationsByUid,
} from "../repositories/organizationRepository.js";

const router = Router();

router.post("/api/organizations", requireAuth, async (req, res): Promise<void> => {
  try {
    const { uid } = req.user!;
    const { name } = req.body as { name?: unknown };

    if (typeof name !== "string" || name.trim().length === 0) {
      res.status(400).json({ error: "団体名を入力してください" });
      return;
    }

    if (name.trim().length > 100) {
      res.status(400).json({ error: "団体名は100文字以内で入力してください" });
      return;
    }

    const organization = await createOrganization({ name: name.trim(), ownerUid: uid });
    res.status(201).json(organization);
  } catch (error) {
    console.error("POST /api/organizations failed:", error);
    res.status(500).json({ error: "団体の作成に失敗しました" });
  }
});

router.get("/api/organizations/mine", requireAuth, async (req, res): Promise<void> => {
  try {
    const { uid } = req.user!;
    const organizations = await findOrganizationsByUid(uid);
    res.json(organizations);
  } catch (error) {
    console.error("GET /api/organizations/mine failed:", error);
    res.status(500).json({ error: "団体一覧の取得に失敗しました" });
  }
});

export { router as organizationsRouter };
