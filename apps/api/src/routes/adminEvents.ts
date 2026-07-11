import { Router } from "express";

import { requireAuth } from "../middleware/auth.js";
import {
  createEvent,
  findEventById,
  findEventsByOrganizationId,
  updateEvent,
  updateEventAssignedAdmin,
  softDeleteEventCascade,
} from "../repositories/eventRepository.js";
import {
  findEventParticipants,
  findEventParticipant,
  adminWithdrawParticipant,
} from "../repositories/eventParticipantRepository.js";
import {
  findOrganizationMember,
  findOrganizationMembersWithUsers,
} from "../repositories/organizationRepository.js";
import { findUserById } from "../repositories/userRepository.js";
import { getEventQuestions } from "../repositories/eventSetupRepository.js";
import { getParticipantAnswer } from "../repositories/participantAnswerRepository.js";
import type { AdminAnswerItem, AdminOrphanAnswer, AdminParticipantAnswers } from "@mouju/shared";

const router = Router();

// イベント作成
router.post(
  "/api/admin/organizations/:organizationId/events",
  requireAuth,
  async (req, res): Promise<void> => {
    try {
      const { uid } = req.user!;
      const organizationId = String(req.params.organizationId);

      const member = await findOrganizationMember(organizationId, uid);
      if (!member || (member.role !== "owner" && member.role !== "admin")) {
        res.status(403).json({ error: "イベント作成はオーナーまたはアドミンのみ可能です" });
        return;
      }

      const body = req.body as {
        title?: unknown;
        purpose?: unknown;
        description?: unknown;
        targetGroupSize?: unknown;
        minGroupSize?: unknown;
        maxGroupSize?: unknown;
      };

      if (typeof body.title !== "string" || body.title.trim().length === 0) {
        res.status(400).json({ error: "イベント名を入力してください" });
        return;
      }
      if (body.title.trim().length > 100) {
        res.status(400).json({ error: "イベント名は100文字以内で入力してください" });
        return;
      }
      if (typeof body.purpose !== "string" || body.purpose.trim().length === 0) {
        res.status(400).json({ error: "イベントの目的を入力してください" });
        return;
      }
      if (body.purpose.trim().length > 500) {
        res.status(400).json({ error: "イベントの目的は500文字以内で入力してください" });
        return;
      }

      const targetGroupSize =
        typeof body.targetGroupSize === "number" ? Math.floor(body.targetGroupSize) : 4;
      const minGroupSize =
        typeof body.minGroupSize === "number" ? Math.floor(body.minGroupSize) : 3;
      const maxGroupSize =
        typeof body.maxGroupSize === "number" ? Math.floor(body.maxGroupSize) : 5;

      if (targetGroupSize < 2 || targetGroupSize > 20) {
        res.status(400).json({ error: "グループ人数は2〜20の範囲で入力してください" });
        return;
      }

      const event = await createEvent({
        organizationId,
        title: body.title.trim(),
        purpose: body.purpose.trim(),
        description: typeof body.description === "string" ? body.description.trim() : undefined,
        targetGroupSize,
        minGroupSize,
        maxGroupSize,
        createdBy: uid,
        assignedAdminUid: uid,
      });

      res.status(201).json(event);
    } catch (error) {
      console.error("POST /api/admin/organizations/:organizationId/events failed:", error);
      res.status(500).json({ error: "イベントの作成に失敗しました" });
    }
  },
);

// 団体のイベント一覧取得
router.get(
  "/api/admin/organizations/:organizationId/events",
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

      const events = await findEventsByOrganizationId(organizationId);
      res.json(events);
    } catch (error) {
      console.error("GET /api/admin/organizations/:organizationId/events failed:", error);
      res.status(500).json({ error: "イベント一覧の取得に失敗しました" });
    }
  },
);

// イベント詳細取得
router.get("/api/admin/events/:eventId", requireAuth, async (req, res): Promise<void> => {
  try {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    const event = await findEventById(eventId);
    if (!event) {
      res.status(404).json({ error: "イベントが見つかりませんでした" });
      return;
    }

    const member = await findOrganizationMember(event.organizationId, uid);
    if (!member || (member.role !== "owner" && member.role !== "admin")) {
      res.status(403).json({ error: "このイベントの管理権限がありません" });
      return;
    }

    const assignedAdminUser = event.assignedAdminUid
      ? await findUserById(event.assignedAdminUid)
      : null;
    const assignedAdminName = assignedAdminUser
      ? (assignedAdminUser.nickname ?? assignedAdminUser.displayName)
      : null;

    res.json({ ...event, myRole: member.role, assignedAdminName });
  } catch (error) {
    console.error("GET /api/admin/events/:eventId failed:", error);
    res.status(500).json({ error: "イベント情報の取得に失敗しました" });
  }
});

// イベント情報更新
router.put("/api/admin/events/:eventId", requireAuth, async (req, res): Promise<void> => {
  try {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    const event = await findEventById(eventId);
    if (!event) {
      res.status(404).json({ error: "イベントが見つかりませんでした" });
      return;
    }

    const member = await findOrganizationMember(event.organizationId, uid);
    const isAssignedAdmin = event.assignedAdminUid === uid;

    if (!isAssignedAdmin) {
      res.status(403).json({ error: "イベント情報の更新は担当アドミンのみ可能です" });
      return;
    }

    const body = req.body as {
      title?: unknown;
      purpose?: unknown;
      description?: unknown;
      targetGroupSize?: unknown;
      minGroupSize?: unknown;
      maxGroupSize?: unknown;
    };

    const updateData: Parameters<typeof updateEvent>[1] = {};

    if (body.title !== undefined) {
      if (typeof body.title !== "string" || body.title.trim().length === 0) {
        res.status(400).json({ error: "イベント名を入力してください" });
        return;
      }
      updateData.title = body.title.trim();
    }
    if (body.purpose !== undefined) {
      if (typeof body.purpose !== "string" || body.purpose.trim().length === 0) {
        res.status(400).json({ error: "イベントの目的を入力してください" });
        return;
      }
      updateData.purpose = body.purpose.trim();
    }
    if (body.description !== undefined && typeof body.description === "string") {
      updateData.description = body.description.trim();
    }
    if (body.targetGroupSize !== undefined && typeof body.targetGroupSize === "number") {
      updateData.targetGroupSize = Math.floor(body.targetGroupSize);
    }
    if (body.minGroupSize !== undefined && typeof body.minGroupSize === "number") {
      updateData.minGroupSize = Math.floor(body.minGroupSize);
    }
    if (body.maxGroupSize !== undefined && typeof body.maxGroupSize === "number") {
      updateData.maxGroupSize = Math.floor(body.maxGroupSize);
    }

    const updated = await updateEvent(eventId, updateData);
    res.json(updated);
  } catch (error) {
    console.error("PUT /api/admin/events/:eventId failed:", error);
    res.status(500).json({ error: "イベント情報の更新に失敗しました" });
  }
});

// 担当アドミン引き継ぎ（owner が自分自身の担当を辞める場合のみ）
// 条件: 実行者が owner かつ event.assignedAdminUid === uid、引き継ぎ先は admin のみ
router.put(
  "/api/admin/events/:eventId/assigned-admin",
  requireAuth,
  async (req, res): Promise<void> => {
    try {
      const { uid } = req.user!;
      const eventId = String(req.params.eventId);

      const event = await findEventById(eventId);
      if (!event) {
        res.status(404).json({ error: "イベントが見つかりませんでした" });
        return;
      }

      const member = await findOrganizationMember(event.organizationId, uid);
      if (!member || member.role !== "owner") {
        res.status(403).json({ error: "この操作はオーナーのみ可能です" });
        return;
      }

      // 自分が現在の担当アドミンである場合のみ引き継ぎ可能
      if (event.assignedAdminUid !== uid) {
        res.status(403).json({
          error: "担当アドミンの引き継ぎは、自分自身が担当アドミンのイベントのみ実行できます",
        });
        return;
      }

      const { assignedAdminUid } = req.body as { assignedAdminUid?: unknown };
      if (typeof assignedAdminUid !== "string" || !assignedAdminUid.trim()) {
        res.status(400).json({ error: "引き継ぎ先を指定してください" });
        return;
      }

      if (assignedAdminUid.trim() === uid) {
        res.status(400).json({ error: "自分自身を引き継ぎ先に指定することはできません" });
        return;
      }

      // 引き継ぎ先は admin のみ（owner 不可、user 不可）
      const orgMembers = await findOrganizationMembersWithUsers(event.organizationId);
      const targetMember = orgMembers.find((m) => m.uid === assignedAdminUid.trim());
      if (!targetMember || targetMember.role !== "admin") {
        res.status(400).json({ error: "引き継ぎ先はこの団体のアドミンのみ設定できます" });
        return;
      }

      const updated = await updateEventAssignedAdmin(eventId, assignedAdminUid.trim());
      res.json(updated);
    } catch (error) {
      console.error("PUT /api/admin/events/:eventId/assigned-admin failed:", error);
      res.status(500).json({ error: "担当アドミンの引き継ぎに失敗しました" });
    }
  },
);

// 参加者一覧取得
router.get(
  "/api/admin/events/:eventId/participants",
  requireAuth,
  async (req, res): Promise<void> => {
    try {
      const { uid } = req.user!;
      const eventId = String(req.params.eventId);

      const event = await findEventById(eventId);
      if (!event) {
        res.status(404).json({ error: "イベントが見つかりませんでした" });
        return;
      }

      const member = await findOrganizationMember(event.organizationId, uid);
      if (!member || (member.role !== "owner" && member.role !== "admin")) {
        res.status(403).json({ error: "参加者一覧の閲覧はこの団体のオーナーまたはアドミンのみ可能です" });
        return;
      }

      const participants = await findEventParticipants(eventId);
      res.json(participants);
    } catch (error) {
      console.error("GET /api/admin/events/:eventId/participants failed:", error);
      res.status(500).json({ error: "参加者一覧の取得に失敗しました" });
    }
  },
);

// 参加者ごとの回答詳細取得（質問文と結合。管理画面での確認用）
// 権限は参加者一覧と同じく、この団体の owner または admin のみ。
router.get(
  "/api/admin/events/:eventId/participants/:targetUid/answers",
  requireAuth,
  async (req, res): Promise<void> => {
    try {
      const { uid } = req.user!;
      const eventId = String(req.params.eventId);
      const targetUid = String(req.params.targetUid);

      const event = await findEventById(eventId);
      if (!event) {
        res.status(404).json({ error: "イベントが見つかりませんでした" });
        return;
      }

      const member = await findOrganizationMember(event.organizationId, uid);
      if (!member || (member.role !== "owner" && member.role !== "admin")) {
        res.status(403).json({ error: "参加者の回答閲覧はこの団体のオーナーまたはアドミンのみ可能です" });
        return;
      }

      const participant = await findEventParticipant(eventId, targetUid);
      if (!participant) {
        res.status(404).json({ error: "参加者が見つかりませんでした" });
        return;
      }

      const [questions, answerDoc, user] = await Promise.all([
        getEventQuestions(eventId),
        getParticipantAnswer(eventId, targetUid),
        findUserById(targetUid),
      ]);

      const approved = questions.filter((q) => q.status === "approved");
      const answers = answerDoc?.answers ?? {};
      const matchedKeys = new Set<string>();

      // 承認済み質問と回答を order 昇順で結合。未回答は null。
      const items: AdminAnswerItem[] = approved
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((q) => {
          const raw = answers[q.questionId];
          if (raw !== undefined) matchedKeys.add(q.questionId);
          const answer =
            raw === undefined
              ? null
              : Array.isArray(raw)
                ? raw
                : raw;
          return {
            questionId: q.questionId,
            text: q.text,
            questionType: q.questionType,
            options: q.options,
            required: q.required,
            order: q.order,
            answer: answer as string | string[] | null,
          };
        });

      // 対応する質問が見つからない回答（旧 demo_q1 などの既存データ互換）。
      const orphanAnswers: AdminOrphanAnswer[] = Object.entries(answers)
        .filter(([qid]) => !matchedKeys.has(qid))
        .map(([qid, value]) => ({ questionId: qid, answer: value }));

      const result: AdminParticipantAnswers = {
        uid: targetUid,
        memberNumber: participant.memberNumber,
        displayName: user?.displayName ?? "",
        nickname: user?.nickname,
        status: participant.status,
        items,
        orphanAnswers,
        hasAnswer: answerDoc !== null,
      };
      res.json(result);
    } catch (error) {
      console.error("GET /api/admin/events/:eventId/participants/:targetUid/answers failed:", error);
      res.status(500).json({ error: "参加者の回答の取得に失敗しました" });
    }
  },
);

// 管理者による参加取り消し（Should）
router.post(
  "/api/admin/events/:eventId/participants/:targetUid/withdraw",
  requireAuth,
  async (req, res): Promise<void> => {
    try {
      const { uid } = req.user!;
      const eventId = String(req.params.eventId);
      const targetUid = String(req.params.targetUid);

      const event = await findEventById(eventId);
      if (!event) {
        res.status(404).json({ error: "イベントが見つかりませんでした" });
        return;
      }

      const member = await findOrganizationMember(event.organizationId, uid);
      if (!member || (member.role !== "owner" && member.role !== "admin")) {
        res.status(403).json({ error: "参加取り消しはオーナーまたはアドミンのみ可能です" });
        return;
      }

      const participant = await adminWithdrawParticipant(eventId, targetUid);
      res.json(participant);
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "Participant not found") {
          res.status(404).json({ error: "参加者が見つかりませんでした" });
          return;
        }
        if (error.message === "Already withdrawn") {
          res.status(400).json({ error: "すでに参加取り消し済みです" });
          return;
        }
      }
      console.error(
        "POST /api/admin/events/:eventId/participants/:uid/withdraw failed:",
        error,
      );
      res.status(500).json({ error: "参加取り消しに失敗しました" });
    }
  },
);

// イベント削除（担当アドミンのみ・カスケードソフトデリート）
router.delete("/api/admin/events/:eventId", requireAuth, async (req, res): Promise<void> => {
  try {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    const event = await findEventById(eventId);
    if (!event) {
      res.status(404).json({ error: "イベントが見つかりませんでした" });
      return;
    }

    const isAssignedAdmin = event.assignedAdminUid === uid;
    if (!isAssignedAdmin) {
      res.status(403).json({ error: "イベントの削除は担当アドミンのみ可能です" });
      return;
    }

    await softDeleteEventCascade(eventId, uid);
    res.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/admin/events/:eventId failed:", error);
    res.status(500).json({ error: "イベントの削除に失敗しました" });
  }
});

export { router as adminEventsRouter };
