import { randomBytes } from "node:crypto";

import { Router } from "express";
import type { Request, Response, NextFunction } from "express";

import { FieldValue } from "firebase-admin/firestore";

import { adminAuth, firestore } from "../lib/firebaseAdmin.js";
import { requireAuth } from "../middleware/auth.js";
import { findEventById } from "../repositories/eventRepository.js";
import {
  findOrganizationById,
  findOrganizationMember,
} from "../repositories/organizationRepository.js";
import { getEventQuestions, getGroupingCriteria, saveAiExecutionLog } from "../repositories/eventSetupRepository.js";
import { findEventParticipants } from "../repositories/eventParticipantRepository.js";
import { runDemoParticipantAgent } from "../agents/demoParticipantAgent.js";
import { MODEL_NAME } from "../lib/aiClient.js";
import type { DemoSeedResult } from "@mouju/shared";

const router = Router();

// デモ機能の有効化ガード（環境変数）。認証・認可はこの後段で別途行う。
function demoGuard(req: Request, res: Response, next: NextFunction): void {
  if (process.env.ALLOW_DEMO_SEED !== "true") {
    res.status(403).json({ error: "デモモードが無効です" });
    return;
  }
  next();
}

// 指定イベントの既存デモ参加者かどうかを判定する。
function isDemoParticipant(eventId: string, p: { isDemo?: boolean; uid: string }): boolean {
  return p.isDemo === true || p.uid.startsWith(`demo_${eventId}_`);
}

// デモ参加者・回答・分析結果を生成する。
// 実在参加者のデータには一切触れず、デモ参加者（isDemo=true）のみを指定人数へ置き換える。
router.post(
  "/api/demo/seed",
  demoGuard,
  requireAuth,
  async (req, res): Promise<void> => {
    const { uid } = req.user!;
    try {
      // 1. 入力バリデーション
      const body = req.body as { eventId?: unknown; count?: unknown };
      if (typeof body.eventId !== "string" || !body.eventId.trim()) {
        res.status(400).json({ error: "eventIdを指定してください" });
        return;
      }
      const eventId = body.eventId.trim();
      const count = typeof body.count === "number" ? Math.floor(body.count) : NaN;
      if (!Number.isInteger(count) || count < 1 || count > 30) {
        res.status(400).json({ error: "人数は1〜30の範囲で指定してください" });
        return;
      }

      // 2. イベント存在・削除チェック（findEventById は削除済みなら null を返す）
      const event = await findEventById(eventId);
      if (!event) {
        res.status(404).json({ error: "イベントが見つかりませんでした" });
        return;
      }

      // 3. 団体存在・削除チェック（findOrganizationById は削除済みなら null）
      const org = await findOrganizationById(event.organizationId);
      if (!org) {
        res.status(404).json({ error: "団体が見つかりませんでした" });
        return;
      }

      // 4. 担当アドミン判定（owner や通常 admin でも、担当アドミンでなければ不可）
      if (event.assignedAdminUid !== uid) {
        res.status(403).json({ error: "デモデータの生成は担当アドミンのみ可能です" });
        return;
      }
      const member = await findOrganizationMember(event.organizationId, uid);
      if (!member) {
        res.status(403).json({ error: "この団体のメンバーではありません" });
        return;
      }

      // 5. 質問承認チェック（承認済み質問が1件以上必要）
      const questions = await getEventQuestions(eventId);
      const approvedQuestions = questions.filter((q) => q.status === "approved");
      if (approvedQuestions.length === 0) {
        res.status(409).json({
          error: "承認済みの質問がありません。先にAIセットアップを承認してください。",
        });
        return;
      }
      const criteria = await getGroupingCriteria(eventId);
      const approvedCriteria = criteria.filter((c) => c.status === "approved");

      // 6. AI生成（バッチ分割。1人ずつは呼ばない）
      let gen: Awaited<ReturnType<typeof runDemoParticipantAgent>>;
      try {
        gen = await runDemoParticipantAgent({
          eventId,
          count,
          questions: approvedQuestions,
          criteria: approvedCriteria,
          startIndex: 1,
        });
      } catch (aiErr) {
        const errMsg = aiErr instanceof Error ? aiErr.message : "AI生成に失敗しました";
        console.error("DemoParticipantAgent failed:", errMsg);
        try {
          await saveAiExecutionLog({
            organizationId: event.organizationId,
            eventId,
            agentType: "demoParticipant",
            promptVersion: "demo-v1",
            model: MODEL_NAME,
            status: "failed",
            inputSummary: `count=${count}`,
            errorMessage: errMsg,
            createdBy: uid,
          });
        } catch {
          // ログ保存失敗は無視
        }
        res.status(502).json({
          error: "デモデータの生成に失敗しました。しばらく待ってから再試行してください。",
        });
        return;
      }

      // 検証を通過した参加者だけを採用（要求人数の上限で切り詰め）
      const generated = gen.participants.slice(0, count);
      if (generated.length === 0) {
        res.status(502).json({ error: "有効なデモデータを生成できませんでした" });
        return;
      }

      // 7. 既存デモ参加者を取得（実在参加者は除外）
      const allParticipants = await findEventParticipants(eventId);
      const existingDemo = allParticipants.filter((p) => isDemoParticipant(eventId, p));
      const realParticipants = allParticipants.filter((p) => !isDemoParticipant(eventId, p));

      // 8. 新データ構成をメモリ上で確定してから、単一バッチで原子的に書き込む
      const now = FieldValue.serverTimestamp();
      const demoBatchId = `demoBatch-${randomBytes(4).toString("hex")}`;
      const organizationId = event.organizationId;
      const batch = firestore.batch();
      const newUids = new Set<string>();

      generated.forEach((p, i) => {
        const demoIndex = i + 1;
        const seq = String(demoIndex).padStart(3, "0");
        const demoUid = `demo_${eventId}_${seq}`;
        newUids.add(demoUid);
        const memberNumber = `D${seq}`; // 実在参加者の P{NNN} と名前空間を分離（counter不使用）
        const displayName = `デモ参加者${seq}`;
        const email = `demo_${eventId}_${seq}@demo.local`;
        const memberDocId = `${organizationId}_${demoUid}`;
        const participantDocId = `${eventId}_${demoUid}`;

        batch.set(firestore.collection("users").doc(demoUid), {
          uid: demoUid,
          email,
          displayName,
          nickname: p.displayName, // AI生成の名前は補助表示（ニックネーム）として保持
          isDemo: true,
          createdAt: now,
          updatedAt: now,
        });

        batch.set(firestore.collection("organizationMembers").doc(memberDocId), {
          organizationMemberId: memberDocId,
          organizationId,
          uid: demoUid,
          role: "user",
          memberNumber,
          isDemo: true,
          joinedAt: now,
          updatedAt: now,
        });

        batch.set(firestore.collection("eventParticipants").doc(participantDocId), {
          eventParticipantId: participantDocId,
          eventId,
          organizationId,
          uid: demoUid,
          memberNumber,
          status: "answered",
          isDemo: true,
          demoBatchId,
          demoIndex,
          joinedAt: now,
          answeredAt: now,
          updatedAt: now,
        });

        batch.set(firestore.collection("participantAnswers").doc(participantDocId), {
          answerId: participantDocId,
          eventId,
          organizationId,
          uid: demoUid,
          answers: p.answers,
          isDemo: true,
          createdAt: now,
          updatedAt: now,
        });

        const analyzedDoc: Record<string, unknown> = {
          analysisId: participantDocId,
          eventId,
          organizationId,
          uid: demoUid,
          interests: p.analysis.interests,
          talkTopics: p.analysis.talkTopics,
          supportHints: p.analysis.supportHints,
          conversationSeeds: p.analysis.conversationSeeds,
          promptVersion: "demo-v1",
          isDemo: true,
          createdAt: now,
          updatedAt: now,
        };
        // concernSummary は任意。undefined を渡すと Firestore が保存を拒否するため、値がある場合のみ付与。
        if (p.analysis.concernSummary !== undefined) {
          analyzedDoc.concernSummary = p.analysis.concernSummary;
        }
        batch.set(firestore.collection("analyzedAnswers").doc(participantDocId), analyzedDoc);
      });

      // 9. 新セットに含まれない既存デモ参加者（人数を減らした場合の余剰分）を物理削除
      for (const p of existingDemo) {
        if (newUids.has(p.uid)) continue; // 再利用UIDは上の set で上書き済み
        const memberDocId = `${organizationId}_${p.uid}`;
        const participantDocId = `${eventId}_${p.uid}`;
        batch.delete(firestore.collection("users").doc(p.uid));
        batch.delete(firestore.collection("organizationMembers").doc(memberDocId));
        batch.delete(firestore.collection("eventParticipants").doc(participantDocId));
        batch.delete(firestore.collection("participantAnswers").doc(participantDocId));
        batch.delete(firestore.collection("analyzedAnswers").doc(participantDocId));
      }

      // 全書き込み・削除を1バッチで原子的にコミット（最大でも約300件 < 450件）
      await batch.commit();

      // AI実行ログ（成功）
      try {
        await saveAiExecutionLog({
          organizationId,
          eventId,
          agentType: "demoParticipant",
          promptVersion: "demo-v1",
          model: gen.model,
          status: "success",
          inputSummary: `requested=${count} generated=${generated.length} batchCalls=${gen.batchCalls}`,
          createdBy: uid,
        });
      } catch {
        // ログ保存失敗は無視
      }

      const realActiveCount = realParticipants.filter((p) => p.status !== "withdrawn").length;
      const result: DemoSeedResult = {
        demoParticipantCount: generated.length,
        answerCount: generated.length,
        analysisCount: generated.length,
        failCount: count - generated.length,
        realParticipantCount: realActiveCount,
        groupingTargetCount: realActiveCount + generated.length,
      };
      res.json(result);
    } catch (error) {
      console.error("POST /api/demo/seed failed:", error);
      res.status(500).json({ error: "デモデータの生成に失敗しました" });
    }
  },
);

// 指定ユーザーのカスタムトークンを生成
// 注意: 今回のデモ回答生成では使用しない（デモ参加者は Firebase Auth を作らない）。
// 既存機能として温存。ローカル(authorized_user ADC)では署名用SA不在のため失敗する。
router.post("/api/demo/login-as", demoGuard, async (req, res): Promise<void> => {
  try {
    const body = req.body as { uid?: unknown };

    if (typeof body.uid !== "string" || !body.uid.trim()) {
      res.status(400).json({ error: "uidを指定してください" });
      return;
    }

    const customToken = await adminAuth.createCustomToken(body.uid.trim());
    res.json({ customToken });
  } catch (error) {
    console.error("POST /api/demo/login-as failed:", error);
    res.status(500).json({ error: "カスタムトークンの生成に失敗しました" });
  }
});

export { router as demoRouter };
