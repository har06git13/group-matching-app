import { Router } from "express";

import { requireAuth } from "../middleware/auth.js";
import {
  findUserById,
  upsertUser,
  updateNickname,
} from "../repositories/userRepository.js";

const router = Router();

router.get("/api/me", requireAuth, async (req, res): Promise<void> => {
  try {
    const { uid, email, name, picture } = req.user!;

    const user = await upsertUser({
      uid,
      email: email ?? "",
      displayName: name ?? "",
      photoURL: picture,
    });

    res.json(user);
  } catch (error) {
    console.error("GET /api/me failed:", error);
    res.status(500).json({ error: "ユーザー情報の取得に失敗しました" });
  }
});

router.put("/api/me", requireAuth, async (req, res): Promise<void> => {
  try {
    const { uid } = req.user!;
    const { nickname } = req.body as { nickname?: unknown };

    if (typeof nickname !== "string" || nickname.trim().length === 0) {
      res.status(400).json({ error: "nicknameは1文字以上の文字列で指定してください" });
      return;
    }

    if (nickname.trim().length > 50) {
      res.status(400).json({ error: "nicknameは50文字以内で入力してください" });
      return;
    }

    const user = await updateNickname(uid, nickname.trim());
    res.json(user);
  } catch (error) {
    if (error instanceof Error && error.message === "User not found") {
      res.status(404).json({ error: "ユーザーが見つかりませんでした" });
      return;
    }
    console.error("PUT /api/me failed:", error);
    res.status(500).json({ error: "ニックネームの更新に失敗しました" });
  }
});

export { router as meRouter };
