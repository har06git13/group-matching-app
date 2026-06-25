import { Router } from "express";

import { requireAuth } from "../middleware/auth.js";
import { findEventById } from "../repositories/eventRepository.js";
import {
  joinEvent,
  withdrawParticipant,
  rejoinEvent,
  findEventParticipant,
  findMyEvents,
} from "../repositories/eventParticipantRepository.js";

const router = Router();

// イベント参加
router.post("/api/events/:eventId/join", requireAuth, async (req, res): Promise<void> => {
  try {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    const event = await findEventById(eventId);
    if (!event) {
      res.status(404).json({ error: "イベントが見つかりませんでした。イベントIDを確認してください" });
      return;
    }

    const participant = await joinEvent({
      eventId,
      organizationId: event.organizationId,
      uid,
    });

    res.status(201).json(participant);
  } catch (error) {
    if (error instanceof Error && error.message === "Already joined") {
      // Return existing participant info
      const eventId = String(req.params.eventId);
      const existing = await findEventParticipant(eventId, req.user!.uid);
      res.json(existing);
      return;
    }
    console.error("POST /api/events/:eventId/join failed:", error);
    res.status(500).json({ error: "イベントへの参加に失敗しました" });
  }
});

// 参加取り消し
router.post("/api/events/:eventId/withdraw", requireAuth, async (req, res): Promise<void> => {
  try {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    const event = await findEventById(eventId);
    if (!event) {
      res.status(404).json({ error: "イベントが見つかりませんでした" });
      return;
    }

    const participant = await withdrawParticipant(eventId, uid);
    res.json(participant);
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "Participant not found") {
        res.status(404).json({ error: "参加情報が見つかりませんでした" });
        return;
      }
      if (error.message === "Already withdrawn") {
        res.status(400).json({ error: "すでに参加を取り消し済みです" });
        return;
      }
    }
    console.error("POST /api/events/:eventId/withdraw failed:", error);
    res.status(500).json({ error: "参加取り消しに失敗しました" });
  }
});

// 再参加
router.post("/api/events/:eventId/rejoin", requireAuth, async (req, res): Promise<void> => {
  try {
    const { uid } = req.user!;
    const eventId = String(req.params.eventId);

    const event = await findEventById(eventId);
    if (!event) {
      res.status(404).json({ error: "イベントが見つかりませんでした" });
      return;
    }

    const participant = await rejoinEvent(eventId, uid);
    res.json(participant);
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "Participant record not found") {
        res.status(404).json({ error: "参加履歴が見つかりませんでした" });
        return;
      }
      if (error.message === "Not withdrawn") {
        res.status(400).json({ error: "参加を取り消していないため、再参加できません" });
        return;
      }
    }
    console.error("POST /api/events/:eventId/rejoin failed:", error);
    res.status(500).json({ error: "再参加に失敗しました" });
  }
});

// 自分の参加イベント一覧
router.get("/api/me/events", requireAuth, async (req, res): Promise<void> => {
  try {
    const { uid } = req.user!;
    const events = await findMyEvents(uid);
    res.json(events);
  } catch (error) {
    console.error("GET /api/me/events failed:", error);
    res.status(500).json({ error: "参加イベント一覧の取得に失敗しました" });
  }
});

export { router as eventsRouter };
