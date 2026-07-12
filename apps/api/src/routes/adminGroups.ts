import { Router } from "express";

import { requireAuth } from "../middleware/auth.js";
import type { OrganizationRole } from "@mouju/shared";
import { findEventById, updateEventStatus, incrementGenerationCount, clearGroupingNeedsRegeneration } from "../repositories/eventRepository.js";
import { findOrganizationMember } from "../repositories/organizationRepository.js";
import { findEventParticipants } from "../repositories/eventParticipantRepository.js";
import { getEventQuestions, getGroupingCriteria, saveAiExecutionLog } from "../repositories/eventSetupRepository.js";
import {
  getParticipantAnswersForEvent,
  getAnalyzedAnswersForEvent,
  saveAnalyzedAnswer,
} from "../repositories/participantAnswerRepository.js";
import {
  saveGroupResult,
  getGroupResults,
  getGroupResultById,
  discardDraftGroupResults,
  getNextGenerationNo,
  confirmGroupResult,
  publishGroupResult,
  unpublishGroupResult,
} from "../repositories/groupResultRepository.js";
import { runGroupingAgent } from "../agents/groupingAgent.js";
import { runAnswerAnalysisAgent } from "../agents/answerAnalysisAgent.js";
import { MODEL_NAME } from "../lib/aiClient.js";

const router = Router();

async function checkGroupPermission(
  eventId: string,
  uid: string,
  requireAssigned = true,
): Promise<{
  allowed: boolean;
  errorMessage?: string;
  event?: Awaited<ReturnType<typeof findEventById>>;
  myRole?: OrganizationRole;
}> {
  const event = await findEventById(eventId);
  if (!event) return { allowed: false, errorMessage: "イベントが見つかりませんでした" };

  const member = await findOrganizationMember(event.organizationId, uid);
  const isOwner = member?.role === "owner";
  const isAdmin = member?.role === "admin";
  const isAssignedAdmin = event.assignedAdminUid === uid;

  if (requireAssigned) {
    if (!isAssignedAdmin) {
      return {
        allowed: false,
        errorMessage: "この操作は担当アドミンのみ可能です",
      };
    }
  } else {
    if (!isOwner && !isAdmin && !isAssignedAdmin) {
      return {
        allowed: false,
        errorMessage: "このイベントの管理権限がありません",
      };
    }
  }

  return { allowed: true, event, myRole: member?.role };
}

// グループ案生成
router.post(
  "/api/admin/events/:eventId/groups/generate",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    try {
      const { allowed, errorMessage, event } = await checkGroupPermission(eventId, uid, true);
      if (!allowed || !event) {
        res.status(event === undefined ? 404 : 403).json({ error: errorMessage });
        return;
      }

      const allowedStatuses = ["setup_approved", "collecting_answers", "ready_to_generate", "group_generated", "confirmed"];
      if (!allowedStatuses.includes(event.status)) {
        if (event.status === "published") {
          res.status(400).json({ error: "公開中のイベントは再生成できません。公開取り消し後に行ってください。" });
        } else {
          res.status(400).json({ error: "グループ生成はセットアップ承認後にのみ実行できます" });
        }
        return;
      }

      if (event.currentGenerationCount >= event.maxGenerationCount) {
        res.status(400).json({
          error: `グループ生成は最大${event.maxGenerationCount}回までです。これ以上生成できません。`,
        });
        return;
      }

      // アクティブな参加者取得
      const allParticipants = await findEventParticipants(eventId);
      const activeParticipants = allParticipants.filter((p) => p.status !== "withdrawn");

      if (activeParticipants.length === 0) {
        res.status(400).json({ error: "グループ生成対象の参加者がいません" });
        return;
      }

      // 未分析回答がある参加者を分析
      const [existingAnswers, existingAnalyzed, approvedQuestions] = await Promise.all([
        getParticipantAnswersForEvent(eventId),
        getAnalyzedAnswersForEvent(eventId),
        getEventQuestions(eventId),
      ]);

      const approvedQs = approvedQuestions.filter((q) => q.status === "approved");
      const analyzedUids = new Set(existingAnalyzed.map((a) => a.uid));
      const answeredParticipants = activeParticipants.filter((p) => p.status === "answered" || p.status === "grouped");

      for (const participant of answeredParticipants) {
        if (analyzedUids.has(participant.uid)) continue;

        const answer = existingAnswers.find((a) => a.uid === participant.uid);
        if (!answer) continue;

        try {
          const { output, model, promptVersion } = await runAnswerAnalysisAgent({
            eventId,
            uid: participant.uid,
            questions: approvedQs,
            answers: answer.answers,
          });

          await saveAnalyzedAnswer({
            eventId,
            organizationId: event.organizationId,
            uid: participant.uid,
            ...output,
            promptVersion,
          });

          await saveAiExecutionLog({
            organizationId: event.organizationId,
            eventId,
            agentType: "answerAnalysis",
            promptVersion,
            model,
            status: "success",
            inputSummary: `uid=${participant.uid.slice(0, 8)}... (pre-generate)`,
            createdBy: uid,
          });

          analyzedUids.add(participant.uid);
        } catch (analysisErr) {
          const errMsg = analysisErr instanceof Error ? analysisErr.message : "AI分析に失敗しました";
          console.error(`Pre-generate analysis failed for uid=${participant.uid.slice(0, 8)}:`, errMsg);
          try {
            await saveAiExecutionLog({
              organizationId: event.organizationId,
              eventId,
              agentType: "answerAnalysis",
              promptVersion: "v1",
              model: MODEL_NAME,
              status: "failed",
              inputSummary: `uid=${participant.uid.slice(0, 8)}... (pre-generate)`,
              errorMessage: errMsg,
              createdBy: uid,
            });
          } catch {
            // ログ保存失敗は無視
          }
        }
      }

      // 最新の分析結果を取得
      const latestAnalyzed = await getAnalyzedAnswersForEvent(eventId);
      const analyzedMap = new Map(latestAnalyzed.map((a) => [a.uid, a]));

      // 承認済み基準取得
      const allCriteria = await getGroupingCriteria(eventId);
      const approvedCriteria = allCriteria.filter((c) => c.status === "approved");

      if (approvedCriteria.length === 0) {
        res.status(400).json({ error: "承認済みのグループ分け基準がありません" });
        return;
      }

      // GroupingAgent実行
      const groupingParticipants = activeParticipants.map((p) => ({
        uid: p.uid,
        memberNumber: p.memberNumber,
      }));

      const analyzedAnswersRecord = Object.fromEntries(
        [...analyzedMap.entries()].filter(([uid]) => analyzedMap.has(uid)),
      );

      // 生回答（uid -> {questionId: 回答}）を構築。グループ分けの主たる情報源。
      const rawAnswersRecord: Record<string, Record<string, string | string[]>> = {};
      for (const a of existingAnswers) {
        rawAnswersRecord[a.uid] = a.answers;
      }

      let agentResult: Awaited<ReturnType<typeof runGroupingAgent>>;
      try {
        agentResult = await runGroupingAgent({
          eventId,
          organizationId: event.organizationId,
          criteria: approvedCriteria,
          questions: approvedQs,
          participants: groupingParticipants,
          rawAnswers: rawAnswersRecord,
          analyzedAnswers: analyzedAnswersRecord,
          targetGroupSize: event.targetGroupSize,
          minGroupSize: event.minGroupSize,
          maxGroupSize: event.maxGroupSize,
        });
      } catch (agentErr) {
        const errMsg = agentErr instanceof Error ? agentErr.message : "AI処理に失敗しました";
        console.error("GroupingAgent failed:", errMsg, agentErr);
        try {
          await saveAiExecutionLog({
            organizationId: event.organizationId,
            eventId,
            agentType: "grouping",
            promptVersion: "v1",
            model: MODEL_NAME,
            status: "failed",
            inputSummary: `participants=${activeParticipants.length}`,
            errorMessage: errMsg,
            createdBy: uid,
          });
        } catch {
          // ログ保存失敗は無視
        }
        res.status(502).json({
          error: "グループ案の生成に失敗しました。しばらく待ってから再試行してください。",
          ...(process.env.NODE_ENV !== "production" && { _debug: errMsg }),
        });
        return;
      }

      const { output, model, promptVersion } = agentResult;

      // 既存ドラフトを破棄して新しい結果を保存
      const generationNo = await getNextGenerationNo(eventId);
      await discardDraftGroupResults(eventId);

      const groupResult = await saveGroupResult({
        eventId,
        organizationId: event.organizationId,
        generationNo,
        criteriaSnapshot: approvedCriteria,
        groups: output.groups,
        overallComment: output.overallComment,
        warnings: output.warnings,
        createdBy: uid,
      });

      // 生成回数加算・イベントステータス更新
      await incrementGenerationCount(eventId);
      await updateEventStatus(eventId, "group_generated");
      // グループ保存が正常完了した後にのみ、再生成必要フラグを解除する
      // （AI生成やFirestore保存が失敗した場合はここに到達しないため true のまま残る）。
      await clearGroupingNeedsRegeneration(eventId);

      await saveAiExecutionLog({
        organizationId: event.organizationId,
        eventId,
        agentType: "grouping",
        promptVersion,
        model,
        status: "success",
        inputSummary: `participants=${activeParticipants.length} groups=${output.groups.length}`,
        outputRef: groupResult.groupResultId,
        createdBy: uid,
      });

      res.json({ groupResult });
    } catch (error) {
      console.error("POST /api/admin/events/:eventId/groups/generate failed:", error);
      res.status(500).json({ error: "グループ生成に失敗しました" });
    }
  },
);

// グループ案一覧取得
router.get(
  "/api/admin/events/:eventId/groups",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    try {
      const { allowed, errorMessage, event, myRole } = await checkGroupPermission(eventId, uid, false);
      if (!allowed || !event) {
        res.status(event === undefined ? 404 : 403).json({ error: errorMessage });
        return;
      }

      const groupResults = await getGroupResults(eventId);
      res.json({ groupResults, event: { ...event, myRole } });
    } catch (error) {
      console.error("GET /api/admin/events/:eventId/groups failed:", error);
      res.status(500).json({ error: "グループ案の取得に失敗しました" });
    }
  },
);

// グループ案確定
router.post(
  "/api/admin/events/:eventId/groups/:groupResultId/confirm",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);
    const groupResultId = String(req.params.groupResultId);

    try {
      const { allowed, errorMessage, event } = await checkGroupPermission(eventId, uid, true);
      if (!allowed || !event) {
        res.status(event === undefined ? 404 : 403).json({ error: errorMessage });
        return;
      }

      const groupResult = await getGroupResultById(groupResultId);
      if (!groupResult) {
        res.status(404).json({ error: "グループ案が見つかりませんでした" });
        return;
      }
      if (groupResult.eventId !== eventId) {
        res.status(400).json({ error: "グループ案がこのイベントに属していません" });
        return;
      }
      if (groupResult.status !== "draft") {
        res.status(400).json({ error: "確定できるのは「案（未確定）」状態のグループ案のみです" });
        return;
      }

      const confirmed = await confirmGroupResult(groupResultId);
      await updateEventStatus(eventId, "confirmed");

      res.json({ groupResult: confirmed });
    } catch (error) {
      console.error("POST /api/admin/events/:eventId/groups/:groupResultId/confirm failed:", error);
      res.status(500).json({ error: "グループ案の確定に失敗しました" });
    }
  },
);

// グループ公開
router.post(
  "/api/admin/events/:eventId/groups/:groupResultId/publish",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);
    const groupResultId = String(req.params.groupResultId);

    try {
      const { allowed, errorMessage, event } = await checkGroupPermission(eventId, uid, true);
      if (!allowed || !event) {
        res.status(event === undefined ? 404 : 403).json({ error: errorMessage });
        return;
      }

      const groupResult = await getGroupResultById(groupResultId);
      if (!groupResult) {
        res.status(404).json({ error: "グループ案が見つかりませんでした" });
        return;
      }
      if (groupResult.eventId !== eventId) {
        res.status(400).json({ error: "グループ案がこのイベントに属していません" });
        return;
      }
      if (groupResult.status !== "confirmed") {
        res.status(400).json({ error: "公開できるのは「確定済み」状態のグループ案のみです" });
        return;
      }

      const published = await publishGroupResult(groupResultId);
      await updateEventStatus(eventId, "published");

      res.json({ groupResult: published });
    } catch (error) {
      console.error("POST /api/admin/events/:eventId/groups/:groupResultId/publish failed:", error);
      res.status(500).json({ error: "グループ結果の公開に失敗しました" });
    }
  },
);

// 公開取り消し
router.post(
  "/api/admin/events/:eventId/groups/:groupResultId/unpublish",
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);
    const groupResultId = String(req.params.groupResultId);

    try {
      const { allowed, errorMessage, event } = await checkGroupPermission(eventId, uid, true);
      if (!allowed || !event) {
        res.status(event === undefined ? 404 : 403).json({ error: errorMessage });
        return;
      }

      const groupResult = await getGroupResultById(groupResultId);
      if (!groupResult) {
        res.status(404).json({ error: "グループ案が見つかりませんでした" });
        return;
      }
      if (groupResult.eventId !== eventId) {
        res.status(400).json({ error: "グループ案がこのイベントに属していません" });
        return;
      }
      if (groupResult.status !== "published") {
        res.status(400).json({ error: "公開取り消しできるのは「公開中」状態のグループ案のみです" });
        return;
      }

      const unpublished = await unpublishGroupResult(groupResultId);
      await updateEventStatus(eventId, "confirmed");

      res.json({ groupResult: unpublished });
    } catch (error) {
      console.error("POST /api/admin/events/:eventId/groups/:groupResultId/unpublish failed:", error);
      res.status(500).json({ error: "公開取り消しに失敗しました" });
    }
  },
);

export { router as adminGroupsRouter };
