import { Router } from "express";

import { requireAuth } from "../middleware/auth.js";
import { findEventById, updateEventStatus } from "../repositories/eventRepository.js";
import { findOrganizationMember } from "../repositories/organizationRepository.js";
import {
  getEventQuestions,
  getGroupingCriteria,
  replaceEventSetup,
  approveEventSetup,
  saveAiExecutionLog,
} from "../repositories/eventSetupRepository.js";
import { runAdminSetupAgent } from "../agents/adminSetupAgent.js";
import { MODEL_NAME } from "../lib/aiClient.js";
import type { QuestionType } from "@mouju/shared";
import { QUESTION_TYPES } from "@mouju/shared";

const router = Router();

async function checkSetupPermission(
  eventId: string,
  uid: string,
): Promise<{ allowed: boolean; errorMessage?: string; event?: Awaited<ReturnType<typeof findEventById>> }> {
  const event = await findEventById(eventId);
  if (!event) {
    return { allowed: false, errorMessage: "イベントが見つかりませんでした" };
  }

  const member = await findOrganizationMember(event.organizationId, uid);
  const isOwner = member?.role === "owner";
  const isAssignedAdmin = event.assignedAdminUid === uid;

  if (!isOwner && !isAssignedAdmin) {
    return {
      allowed: false,
      errorMessage: "AIセットアップの操作はオーナーまたは担当アドミンのみ可能です",
    };
  }

  return { allowed: true, event };
}

// AIによる質問・基準提案
router.post(
  "/api/admin/events/:eventId/ai/setup",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    try {
      const { allowed, errorMessage, event } = await checkSetupPermission(eventId, uid);
      if (!allowed || !event) {
        res.status(allowed ? 404 : 403).json({ error: errorMessage });
        return;
      }

      const body = req.body as {
        participants?: unknown;
        avoidances?: unknown;
        priorities?: unknown;
        freeText?: unknown;
      };

      if (typeof body.participants !== "string" || body.participants.trim().length === 0) {
        res.status(400).json({ error: "参加者層を入力してください" });
        return;
      }
      if (typeof body.avoidances !== "string" || body.avoidances.trim().length === 0) {
        res.status(400).json({ error: "避けたい状態を入力してください" });
        return;
      }
      if (typeof body.priorities !== "string" || body.priorities.trim().length === 0) {
        res.status(400).json({ error: "重視したいことを入力してください" });
        return;
      }

      let agentResult: Awaited<ReturnType<typeof runAdminSetupAgent>>;
      let agentError: string | undefined;

      try {
        agentResult = await runAdminSetupAgent({
          eventId,
          organizationId: event.organizationId,
          eventTitle: event.title,
          eventPurpose: event.purpose,
          participants: body.participants.trim(),
          avoidances: body.avoidances.trim(),
          priorities: body.priorities.trim(),
          freeText: typeof body.freeText === "string" ? body.freeText.trim() : undefined,
        });
      } catch (err) {
        agentError = err instanceof Error ? err.message : "AI処理に失敗しました";
        console.error("AdminSetupAgent failed:", agentError, err);
        try {
          await saveAiExecutionLog({
            organizationId: event.organizationId,
            eventId,
            agentType: "adminSetup",
            promptVersion: "v1",
            model: MODEL_NAME,
            status: "failed",
            inputSummary: `participants=${body.participants.trim().slice(0, 50)}`,
            errorMessage: agentError,
            createdBy: uid,
          });
        } catch (logErr) {
          console.error("saveAiExecutionLog failed:", logErr);
        }
        res.status(502).json({
          error: "AIからの提案の生成に失敗しました。しばらく待ってから再試行してください。",
          ...(process.env.NODE_ENV !== "production" && { _debug: agentError }),
        });
        return;
      }

      const { output, model, promptVersion } = agentResult;

      const saved = await replaceEventSetup(
        eventId,
        output.questions.map((q) => ({ ...q, source: "ai" as const })),
        output.criteria,
      );

      await saveAiExecutionLog({
        organizationId: event.organizationId,
        eventId,
        agentType: "adminSetup",
        promptVersion,
        model,
        status: "success",
        inputSummary: `participants=${body.participants.trim().slice(0, 50)}`,
        createdBy: uid,
      });

      res.json({
        questions: saved.questions,
        criteria: saved.criteria,
        notes: output.notes,
      });
    } catch (error) {
      console.error("POST /api/admin/events/:eventId/ai/setup failed:", error);
      res.status(500).json({ error: "AIセットアップに失敗しました" });
    }
  },
);

// 質問・基準案取得
router.get(
  "/api/admin/events/:eventId/setup",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    try {
      const { allowed, errorMessage } = await checkSetupPermission(eventId, uid);
      if (!allowed) {
        const event = await findEventById(eventId);
        res.status(event ? 403 : 404).json({ error: errorMessage });
        return;
      }

      const [questions, criteria] = await Promise.all([
        getEventQuestions(eventId),
        getGroupingCriteria(eventId),
      ]);

      res.json({ questions, criteria });
    } catch (error) {
      console.error("GET /api/admin/events/:eventId/setup failed:", error);
      res.status(500).json({ error: "セットアップ情報の取得に失敗しました" });
    }
  },
);

// 質問・基準案編集（ドラフトを差し替え）
router.put(
  "/api/admin/events/:eventId/setup",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    try {
      const { allowed, errorMessage } = await checkSetupPermission(eventId, uid);
      if (!allowed) {
        const event = await findEventById(eventId);
        res.status(event ? 403 : 404).json({ error: errorMessage });
        return;
      }

      const body = req.body as { questions?: unknown; criteria?: unknown };

      if (!Array.isArray(body.questions) || !Array.isArray(body.criteria)) {
        res.status(400).json({ error: "questionsとcriteriaを含めてください" });
        return;
      }

      type RawQ = { text?: unknown; questionType?: unknown; options?: unknown; required?: unknown; order?: unknown };
      type RawC = { label?: unknown; description?: unknown; priority?: unknown; weight?: unknown };

      const questions: Parameters<typeof replaceEventSetup>[1] = [];
      for (const [i, q] of (body.questions as RawQ[]).entries()) {
        if (typeof q.text !== "string" || q.text.trim().length === 0) {
          res.status(400).json({ error: `質問${i + 1}の質問文が入力されていません` });
          return;
        }
        if (!QUESTION_TYPES.includes(q.questionType as QuestionType)) {
          res.status(400).json({ error: `質問${i + 1}のquestionTypeが無効です` });
          return;
        }
        questions.push({
          text: String(q.text).trim(),
          questionType: q.questionType as QuestionType,
          options: Array.isArray(q.options)
            ? (q.options as unknown[]).filter((o): o is string => typeof o === "string")
            : undefined,
          required: q.required !== false,
          order: typeof q.order === "number" ? q.order : i + 1,
          source: "manual",
        });
      }

      const criteria: Parameters<typeof replaceEventSetup>[2] = [];
      for (const [i, c] of (body.criteria as RawC[]).entries()) {
        if (typeof c.label !== "string" || c.label.trim().length === 0) {
          res.status(400).json({ error: `基準${i + 1}のラベルが入力されていません` });
          return;
        }
        if (typeof c.description !== "string" || c.description.trim().length === 0) {
          res.status(400).json({ error: `基準${i + 1}の説明が入力されていません` });
          return;
        }
        criteria.push({
          label: String(c.label).trim(),
          description: String(c.description).trim(),
          priority: typeof c.priority === "number" ? c.priority : i + 1,
          weight: typeof c.weight === "number" ? Math.min(1.0, Math.max(0.1, c.weight)) : 1.0,
        });
      }

      const saved = await replaceEventSetup(eventId, questions, criteria);
      res.json(saved);
    } catch (error) {
      console.error("PUT /api/admin/events/:eventId/setup failed:", error);
      res.status(500).json({ error: "セットアップ情報の更新に失敗しました" });
    }
  },
);

// 質問・基準承認
router.post(
  "/api/admin/events/:eventId/setup/approve",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    try {
      const { allowed, errorMessage, event } = await checkSetupPermission(eventId, uid);
      if (!allowed || !event) {
        res.status(event ? 403 : 404).json({ error: errorMessage });
        return;
      }

      if (event.status !== "draft") {
        res.status(409).json({ error: "このイベントはすでに承認済みです" });
        return;
      }

      const [questions] = await Promise.all([getEventQuestions(eventId)]);
      const draftQuestions = questions.filter((q) => q.status === "draft");
      const criteria = await getGroupingCriteria(eventId);
      const draftCriteria = criteria.filter((c) => c.status === "draft");

      if (draftQuestions.length === 0 && questions.length === 0) {
        res.status(400).json({ error: "承認する質問項目がありません。まずAIセットアップを実行してください。" });
        return;
      }
      if (draftCriteria.length === 0 && criteria.length === 0) {
        res.status(400).json({ error: "承認するグループ分け基準がありません。まずAIセットアップを実行してください。" });
        return;
      }

      const approved = await approveEventSetup(eventId);
      await updateEventStatus(eventId, "setup_approved");

      res.json({
        questions: approved.questions,
        criteria: approved.criteria,
        eventStatus: "setup_approved",
      });
    } catch (error) {
      console.error("POST /api/admin/events/:eventId/setup/approve failed:", error);
      res.status(500).json({ error: "承認処理に失敗しました" });
    }
  },
);

// 回答募集開始（setup_approved → collecting_answers）
router.post(
  "/api/admin/events/:eventId/collect-answers",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    try {
      const { allowed, errorMessage, event } = await checkSetupPermission(eventId, uid);
      if (!allowed || !event) {
        res.status(event ? 403 : 404).json({ error: errorMessage });
        return;
      }

      if (event.status !== "setup_approved") {
        res.status(400).json({ error: "回答募集開始はセットアップ承認済みのイベントのみ実行できます" });
        return;
      }

      await updateEventStatus(eventId, "collecting_answers");

      res.json({ eventStatus: "collecting_answers" });
    } catch (error) {
      console.error("POST /api/admin/events/:eventId/collect-answers failed:", error);
      res.status(500).json({ error: "回答募集開始処理に失敗しました" });
    }
  },
);

export { router as adminSetupRouter };
