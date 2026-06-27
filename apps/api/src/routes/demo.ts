import { Router } from "express";
import type { Request, Response, NextFunction } from "express";

import { FieldValue } from "firebase-admin/firestore";

import { adminAuth, firestore } from "../lib/firebaseAdmin.js";

const router = Router();

const DUMMY_INTERESTS = [
  ["テクノロジー", "プログラミング", "読書"],
  ["音楽", "スポーツ", "料理"],
  ["旅行", "アート", "映画"],
  ["ゲーム", "アニメ", "写真"],
  ["デザイン", "カフェ巡り", "散歩"],
];

const DUMMY_TALK_TOPICS = [
  ["最近のトレンド技術", "好きな本の紹介", "作業効率化のコツ"],
  ["好きなアーティスト", "運動習慣について", "おすすめレシピ"],
  ["行きたい旅行先", "好きな作家や作品", "映画の感想"],
  ["おすすめゲーム", "好きなアニメ作品", "写真撮影のコツ"],
  ["デザインの参考事例", "おすすめカフェ", "近所の散歩コース"],
];

const DUMMY_CONVERSATION_SEEDS = [
  [
    "最近気になっているテクノロジーはありますか？",
    "最後に読んだ本を教えてください",
    "仕事や学習でよく使うツールは何ですか？",
  ],
  [
    "最近ハマっている音楽のジャンルはありますか？",
    "運動はどのくらいの頻度でしていますか？",
    "得意料理を教えてください",
  ],
  [
    "今まで行った中で一番印象に残った場所はどこですか？",
    "好きな映画のジャンルは何ですか？",
    "最近見て面白かった作品はありますか？",
  ],
  [
    "最近プレイしているゲームはありますか？",
    "好きなアニメの話を聞かせてください",
    "写真を撮るとき何を意識していますか？",
  ],
  [
    "デザインで参考にしているものはありますか？",
    "おすすめのカフェはありますか？",
    "散歩中にどんなことを考えますか？",
  ],
];

function demoGuard(req: Request, res: Response, next: NextFunction): void {
  if (process.env.ALLOW_DEMO_SEED !== "true") {
    res.status(403).json({ error: "デモモードが無効です" });
    return;
  }
  next();
}

// デモ用参加者データを一括生成
router.post("/api/demo/seed", demoGuard, async (req, res): Promise<void> => {
  try {
    const body = req.body as { eventId?: unknown; count?: unknown };

    if (typeof body.eventId !== "string" || !body.eventId.trim()) {
      res.status(400).json({ error: "eventIdを指定してください" });
      return;
    }
    const eventId = body.eventId.trim();
    const seedCount = typeof body.count === "number" ? Math.floor(body.count) : 3;

    if (seedCount < 1 || seedCount > 20) {
      res.status(400).json({ error: "人数は1〜20の範囲で指定してください" });
      return;
    }

    const eventSnap = await firestore.collection("events").doc(eventId).get();
    if (!eventSnap.exists) {
      res.status(404).json({ error: "イベントが見つかりませんでした" });
      return;
    }
    const eventData = eventSnap.data() as { organizationId: string };
    const organizationId = eventData.organizationId;

    // memberNumber採番用スロットをトランザクションで確保
    const counterRef = firestore.collection("organizationCounters").doc(organizationId);
    let startCount = 0;
    await firestore.runTransaction(async (t) => {
      const counterSnap = await t.get(counterRef);
      startCount = counterSnap.exists ? (counterSnap.data()!.memberCount as number) : 0;
      t.set(counterRef, { memberCount: startCount + seedCount }, { merge: true });
    });

    const createdUsers: Array<{ uid: string; email: string; nickname: string }> = [];
    const now = FieldValue.serverTimestamp();

    for (let i = 0; i < seedCount; i++) {
      const index = startCount + i + 1;
      const email = `demo-user-${index}@demo.local`;
      const nickname = `デモ参加者${index}`;

      // Firebase Authユーザーを取得または作成
      let uid: string;
      try {
        const existing = await adminAuth.getUserByEmail(email);
        uid = existing.uid;
      } catch {
        const created = await adminAuth.createUser({
          email,
          password: "demo-password-123",
          displayName: nickname,
          emailVerified: true,
        });
        uid = created.uid;
      }

      const memberNumber = `P${String(index).padStart(3, "0")}`;
      const memberDocId = `${organizationId}_${uid}`;
      const participantDocId = `${eventId}_${uid}`;
      const interestSet = DUMMY_INTERESTS[i % DUMMY_INTERESTS.length]!;
      const talkTopicSet = DUMMY_TALK_TOPICS[i % DUMMY_TALK_TOPICS.length]!;
      const conversationSeedSet = DUMMY_CONVERSATION_SEEDS[i % DUMMY_CONVERSATION_SEEDS.length]!;

      const batch = firestore.batch();

      batch.set(
        firestore.collection("users").doc(uid),
        { uid, email, displayName: nickname, nickname, createdAt: now, updatedAt: now },
        { merge: true },
      );

      batch.set(
        firestore.collection("organizationMembers").doc(memberDocId),
        {
          organizationMemberId: memberDocId,
          organizationId,
          uid,
          role: "user",
          memberNumber,
          joinedAt: now,
          updatedAt: now,
        },
        { merge: true },
      );

      batch.set(firestore.collection("eventParticipants").doc(participantDocId), {
        eventParticipantId: participantDocId,
        eventId,
        organizationId,
        uid,
        memberNumber,
        status: "answered",
        joinedAt: now,
        answeredAt: now,
        updatedAt: now,
      });

      batch.set(firestore.collection("participantAnswers").doc(participantDocId), {
        answerId: participantDocId,
        eventId,
        organizationId,
        uid,
        answers: {
          demo_q1: `${nickname}です。${interestSet.join("、")}が好きです。`,
          demo_q2: "グループ活動がとても楽しみです。よろしくお願いします。",
          demo_q3: "新しい人と話すのが好きで、積極的に関わっていきたいと思っています。",
        },
        createdAt: now,
        updatedAt: now,
      });

      batch.set(firestore.collection("analyzedAnswers").doc(participantDocId), {
        analysisId: participantDocId,
        eventId,
        organizationId,
        uid,
        interests: interestSet,
        talkTopics: talkTopicSet,
        concernSummary: "特に懸念事項なし。積極的な参加姿勢が期待できる。",
        supportHints: [
          `${interestSet[0]}を話題の入り口にすると会話が広がりやすい`,
          "意欲的な姿勢があるためグループをまとめる役割にも向いている",
        ],
        conversationSeeds: conversationSeedSet,
        promptVersion: "demo-v1",
        createdAt: now,
        updatedAt: now,
      });

      await batch.commit();

      createdUsers.push({ uid, email, nickname });
    }

    res.json(createdUsers);
  } catch (error) {
    console.error("POST /api/demo/seed failed:", error);
    res.status(500).json({ error: "デモデータの生成に失敗しました" });
  }
});

// 指定ユーザーのカスタムトークンを生成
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
