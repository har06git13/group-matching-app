import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";

import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import LoadingPage from "../components/LoadingPage";
import Header from "../components/Header";
import styles from "./ParticipantResultPage.module.css";

type ResultData = {
  group: {
    groupId: string;
    groupName: string;
    members: string[];
    participantSummary: string;
    conversationStarters: string[];
    order: number;
  };
  memberDisplays: Array<{ memberNumber: string; isMe: boolean }>;
  eventTitle: string;
};

export default function ParticipantResultPage() {
  const authState = useAuth();
  const { eventId } = useParams<{ eventId: string }>();

  const [result, setResult] = useState<ResultData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authState.status !== "authenticated" || !eventId) return;

    void (async () => {
      try {
        const data = await apiClient.getParticipantResult(eventId);
        setResult(data);
      } catch (err) {
        if (err instanceof Error && err.message.includes("404")) {
          setError("結果はまだ公開されていません。しばらくお待ちください。");
        } else if (err instanceof Error && err.message.includes("403")) {
          setError("このイベントの参加者ではありません。");
        } else {
          setError("結果の取得に失敗しました。");
        }
      } finally {
        setIsLoading(false);
      }
    })();
  }, [authState.status, eventId]);

  if (authState.status === "loading" || isLoading) {
    return <LoadingPage />;
  }

  if (error) {
    return (
      <div className={`${styles.page} bg-texture-participant`}>
        <Header homeHref="/home" />
        <main className={`${styles.main} fade-in-up`}>
          <div className={styles.notReadyCard}>
            <img
              src="/assets/decorations/deco_paw_print.png"
              alt=""
              className={styles.notReadyIcon}
            />
            <h1 className={styles.notReadyTitle}>結果の準備中です</h1>
            <p className={styles.notReadyDesc}>{error}</p>
            <Link to="/home" className={styles.backLink}>
              ホームに戻る
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (!result) return null;

  return (
    <div className={`${styles.page} bg-texture-participant`}>
      <Header homeHref="/home" />

      <main className={`${styles.main} fade-in-up`}>
        <p className={styles.eventTitle}>{result.eventTitle}</p>

        <div className={styles.heroCard}>
          <img
            src="/assets/characters/character_luluf_connect_happy.png"
            alt="ルルフ"
            className={styles.heroCardCharacter}
          />
          <img src="/assets/icons/icon_team_badge.svg" alt="" className={styles.heroIcon} />
          <p className={styles.heroLabel}>あなたのグループ</p>
          <h1 className={styles.groupName}>{result.group.groupName}</h1>
          <div className={styles.memberBadges}>
            {result.memberDisplays.map((m) => (
              <span
                key={m.memberNumber}
                className={m.isMe ? styles.myMemberBadge : styles.memberBadge}
              >
                {m.memberNumber}
                {m.isMe && " (あなた)"}
              </span>
            ))}
          </div>
        </div>

        {result.group.participantSummary && (
          <div className={styles.summaryCard}>
            <p className={styles.cardLabel}>このグループについて</p>
            <p className={styles.summaryText}>{result.group.participantSummary}</p>
          </div>
        )}

        {result.group.conversationStarters.length > 0 && (
          <div className={styles.startersCard}>
            <p className={styles.cardLabel}>会話のきっかけ</p>
            <ul className={styles.startersList}>
              {result.group.conversationStarters.map((s, i) => (
                <li key={i} className={styles.starterItem}>
                  <img
                    src="/assets/icons/icon_sparkle_message.svg"
                    alt=""
                    className={styles.starterBullet}
                  />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className={styles.footer}>
          <Link to="/home" className={styles.backLink}>
            ホームに戻る
          </Link>
        </div>
      </main>
    </div>
  );
}
