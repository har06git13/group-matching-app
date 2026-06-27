import { Router } from "express";

import { requireAuth } from "../middleware/auth.js";
import { findEventById } from "../repositories/eventRepository.js";
import { findEventParticipant, findEventParticipants } from "../repositories/eventParticipantRepository.js";
import { getEventQuestions, saveAiExecutionLog } from "../repositories/eventSetupRepository.js";
import {
  getParticipantAnswer,
  saveParticipantAnswer,
  updateParticipantStatusToAnswered,
  saveAnalyzedAnswer,
} from "../repositories/participantAnswerRepository.js";
import { getPublishedGroupResult } from "../repositories/groupResultRepository.js";
import { runAnswerAnalysisAgent } from "../agents/answerAnalysisAgent.js";
import { MODEL_NAME } from "../lib/aiClient.js";

const router = Router();

async function checkParticipantAccess(
  eventId: string,
  uid: string,
): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  organizationId?: string;
}> {
  const event = await findEventById(eventId);
  if (!event) return { ok: false, status: 404, error: "イベントが見つかりませんでした" };

  const participant = await findEventParticipant(eventId, uid);
  if (!participant) return { ok: false, status: 403, error: "このイベントに参加していません" };
  if (participant.status === "withdrawn") return { ok: false, status: 403, error: "参加を取り消しています。再参加してから回答してください" };

  return { ok: true, status: 200, organizationId: event.organizationId };
}

// 承認済み質問取得
router.get(
  "/api/participant/events/:eventId/questions",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    try {
      const access = await checkParticipantAccess(eventId, uid);
      if (!access.ok) {
        res.status(access.status).json({ error: access.error });
        return;
      }

      const questions = await getEventQuestions(eventId);
      const approved = questions.filter((q) => q.status === "approved");

      if (approved.length === 0) {
        res.status(404).json({ error: "承認済みの質問がまだありません" });
        return;
      }

      res.json({ questions: approved });
    } catch (error) {
      console.error("GET /api/participant/events/:eventId/questions failed:", error);
      res.status(500).json({ error: "質問の取得に失敗しました" });
    }
  },
);

// 自分の回答取得
router.get(
  "/api/participant/events/:eventId/answers/me",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    try {
      const access = await checkParticipantAccess(eventId, uid);
      if (!access.ok) {
        res.status(access.status).json({ error: access.error });
        return;
      }

      const answer = await getParticipantAnswer(eventId, uid);
      res.json({ answer: answer ?? null });
    } catch (error) {
      console.error("GET /api/participant/events/:eventId/answers/me failed:", error);
      res.status(500).json({ error: "回答の取得に失敗しました" });
    }
  },
);

// 回答保存・更新
router.put(
  "/api/participant/events/:eventId/answers/me",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    try {
      const event = await findEventById(eventId);
      if (!event) {
        res.status(404).json({ error: "イベントが見つかりませんでした" });
        return;
      }
      if (event.status !== "collecting_answers") {
        res.status(400).json({ error: "現在、回答を受け付けていません" });
        return;
      }

      const access = await checkParticipantAccess(eventId, uid);
      if (!access.ok) {
        res.status(access.status).json({ error: access.error });
        return;
      }

      const body = req.body as { answers?: unknown };
      if (!body.answers || typeof body.answers !== "object" || Array.isArray(body.answers)) {
        res.status(400).json({ error: "回答データが不正です" });
        return;
      }

      const rawAnswers = body.answers as Record<string, unknown>;
      const answers: Record<string, string | string[]> = {};
      for (const [key, value] of Object.entries(rawAnswers)) {
        if (typeof value === "string") {
          answers[key] = value;
        } else if (Array.isArray(value) && value.every((v) => typeof v === "string")) {
          answers[key] = value as string[];
        }
      }

      const saved = await saveParticipantAnswer({
        eventId,
        organizationId: access.organizationId!,
        uid,
        answers,
      });

      await updateParticipantStatusToAnswered(eventId, uid);

      // AI分析: 失敗しても回答保存は成功扱い
      const questions = await getEventQuestions(eventId);
      const approvedQuestions = questions.filter((q) => q.status === "approved");

      try {
        const { output, model, promptVersion } = await runAnswerAnalysisAgent({
          eventId,
          uid,
          questions: approvedQuestions,
          answers,
        });

        await saveAnalyzedAnswer({
          eventId,
          organizationId: access.organizationId!,
          uid,
          ...output,
          promptVersion,
        });

        await saveAiExecutionLog({
          organizationId: access.organizationId!,
          eventId,
          agentType: "answerAnalysis",
          promptVersion,
          model,
          status: "success",
          inputSummary: `uid=${uid.slice(0, 8)}... questions=${approvedQuestions.length}`,
          createdBy: uid,
        });
      } catch (aiErr) {
        const errMsg = aiErr instanceof Error ? aiErr.message : "AI分析に失敗しました";
        console.error("AnswerAnalysisAgent failed:", errMsg, aiErr);
        try {
          await saveAiExecutionLog({
            organizationId: access.organizationId!,
            eventId,
            agentType: "answerAnalysis",
            promptVersion: "v1",
            model: MODEL_NAME,
            status: "failed",
            inputSummary: `uid=${uid.slice(0, 8)}... questions=${approvedQuestions.length}`,
            errorMessage: errMsg,
            createdBy: uid,
          });
        } catch (logErr) {
          console.error("saveAiExecutionLog failed:", logErr);
        }
      }

      res.json({ answer: saved });
    } catch (error) {
      console.error("PUT /api/participant/events/:eventId/answers/me failed:", error);
      res.status(500).json({ error: "回答の保存に失敗しました" });
    }
  },
);

// 参加者向け結果取得
router.get(
  "/api/participant/events/:eventId/result",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    try {
      const event = await findEventById(eventId);
      if (!event) {
        res.status(404).json({ error: "イベントが見つかりませんでした" });
        return;
      }

      const participant = await findEventParticipant(eventId, uid);
      if (!participant) {
        res.status(403).json({ error: "このイベントに参加していません" });
        return;
      }
      if (participant.status === "withdrawn") {
        res.status(403).json({ error: "参加を取り消しています" });
        return;
      }

      if (event.status !== "published") {
        res.status(404).json({ error: "結果はまだ公開されていません" });
        return;
      }

      const groupResult = await getPublishedGroupResult(eventId);
      if (!groupResult) {
        res.status(404).json({ error: "公開されたグループ結果が見つかりませんでした" });
        return;
      }

      // 自分が属するグループを検索
      const myGroup = groupResult.groups.find((g) => g.members.includes(uid));
      if (!myGroup) {
        res.status(404).json({ error: "グループに割り当てられていません" });
        return;
      }

      // 管理者向け情報（adminReason, adminNotes）を除いて参加者向けデータを返す
      const { adminReason: _adminReason, adminNotes: _adminNotes, ...safeGroup } = myGroup;

      // グループメンバーの表示情報を取得（memberNumberのみ公開）
      const allParticipants = await findEventParticipants(eventId);
      const memberDisplays = myGroup.members.map((memberUid) => {
        const memberParticipant = allParticipants.find((p) => p.uid === memberUid);
        return {
          memberNumber: memberParticipant?.memberNumber ?? "???",
          isMe: memberUid === uid,
        };
      });

      res.json({
        group: safeGroup,
        memberDisplays,
        eventTitle: event.title,
      });
    } catch (error) {
      console.error("GET /api/participant/events/:eventId/result failed:", error);
      res.status(500).json({ error: "結果の取得に失敗しました" });
    }
  },
);

export { router as participantAnswersRouter };
