import { useEffect, useState, useCallback, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import type { User, EventWithMyParticipant } from "@mouju/shared";
import LoadingPage from "../components/LoadingPage";
import Header from "../components/Header";
import headerStyles from "../components/Header.module.css";
import styles from "./HomePage.module.css";

const MY_EVENT_STATUS_LABELS: Record<string, string> = {
  joined: "参加済み",
  answered: "回答済み",
  withdrawn: "取り消し済み",
  grouped: "グループ確定",
};

export default function HomePage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const [meUser, setMeUser] = useState<User | null>(null);
  const [myEvents, setMyEvents] = useState<EventWithMyParticipant[]>([]);
  const [eventId, setEventId] = useState("");
  const [eventIdError, setEventIdError] = useState("");
  const [joinSuccess, setJoinSuccess] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [actioningEventId, setActioningEventId] = useState<string | null>(null);

  const refreshMyEvents = useCallback(() => {
    apiClient.getMyEvents().then(setMyEvents).catch(() => {});
  }, []);

  useEffect(() => {
    if (authState.status !== "authenticated") return;
    apiClient.getMe().then(setMeUser).catch(() => {});
    refreshMyEvents();
  }, [authState.status, refreshMyEvents]);

  const handleJoinEvent = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = eventId.trim();
    if (!trimmed) {
      setEventIdError("イベントIDを入力してください");
      return;
    }

    setIsJoining(true);
    setEventIdError("");
    setJoinSuccess("");
    try {
      await apiClient.joinEvent(trimmed);
      setEventId("");
      setJoinSuccess("イベントに参加しました");
      refreshMyEvents();
    } catch (err) {
      if (err instanceof Error && err.message.includes("404")) {
        setEventIdError("イベントが見つかりませんでした。イベントIDを確認してください");
      } else {
        setEventIdError(
          err instanceof Error ? err.message : "参加に失敗しました。しばらくしてからお試しください",
        );
      }
    } finally {
      setIsJoining(false);
    }
  };

  const handleWithdraw = async (evId: string) => {
    setActioningEventId(evId);
    try {
      await apiClient.withdrawEvent(evId);
      refreshMyEvents();
    } catch (err) {
      console.error("withdraw failed:", err);
    } finally {
      setActioningEventId(null);
    }
  };

  const handleRejoin = async (evId: string) => {
    setActioningEventId(evId);
    try {
      await apiClient.rejoinEvent(evId);
      refreshMyEvents();
    } catch (err) {
      console.error("rejoin failed:", err);
    } finally {
      setActioningEventId(null);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  if (authState.status === "loading") {
    return <LoadingPage />;
  }

  if (authState.status === "unauthenticated") {
    navigate("/");
    return null;
  }

  const { user } = authState;
  const displayName = meUser?.nickname ?? user.displayName ?? "";

  const activeEvents = myEvents.filter((ev) => ev.myStatus !== "withdrawn");
  const withdrawnEvents = myEvents.filter((ev) => ev.myStatus === "withdrawn");

  return (
    <div className={`${styles.page} bg-texture-participant`}>
      <Header
        homeHref="/home"
        onLogout={handleLogout}
        rightSlot={<span className={headerStyles.userName}>{displayName}</span>}
      />

      <main className={`${styles.main} fade-in-up`}>
        <section className={styles.joinSection}>
          <div className={styles.card}>
            <img
              src="/assets/decorations/deco_paperplane.png"
              alt=""
              className={styles.cardDeco}
            />
            <div className={styles.cardTitleRow}>
              <img src="/assets/icons/icon_event_add.svg" alt="" className={styles.cardTitleIcon} />
              <h2 className={styles.cardTitle}>イベントに参加する</h2>
            </div>
            <p className={styles.cardDescription}>
              担当者から受け取ったイベントIDを入力してください。
            </p>
            <form onSubmit={handleJoinEvent} className={styles.joinForm}>
              <div className={styles.inputGroup}>
                <label htmlFor="eventId" className={styles.inputLabel}>
                  イベントID
                </label>
                <input
                  id="eventId"
                  type="text"
                  value={eventId}
                  onChange={(e) => {
                    setEventId(e.target.value);
                    setEventIdError("");
                    setJoinSuccess("");
                  }}
                  placeholder="例: evt-a1b2c3d4"
                  className={styles.input}
                  disabled={isJoining}
                />
                {eventIdError && <p className={styles.inputError}>{eventIdError}</p>}
                {joinSuccess && <p className={styles.joinSuccessText}>{joinSuccess}</p>}
              </div>
              <button type="submit" className={`${styles.primaryButton} hover-lift`} disabled={isJoining}>
                {isJoining ? "参加中..." : "参加する"}
              </button>
            </form>
          </div>
        </section>

        {activeEvents.length > 0 && (
          <section className={styles.myEventsSection}>
            <h2 className={styles.sectionTitle}>参加中のイベント</h2>
            <div className={styles.myEventList}>
              {activeEvents.map((ev) => {
                const canAnswer =
                  ev.myStatus !== "withdrawn" &&
                  ["collecting_answers", "ready_to_generate", "group_generated", "confirmed", "published"].includes(ev.status);
                return (
                  <div key={ev.eventId} className={styles.myEventCard}>
                    <div className={styles.myEventCardMain}>
                      <div className={styles.myEventInfo}>
                        <span className={styles.myEventTitle}>{ev.title}</span>
                        <span
                          className={`${styles.myEventBadge} ${styles[`myStatus_${ev.myStatus}`] ?? ""}`}
                        >
                          {MY_EVENT_STATUS_LABELS[ev.myStatus] ?? ev.myStatus}
                        </span>
                      </div>
                      <button
                        className={styles.withdrawButton}
                        onClick={() => handleWithdraw(ev.eventId)}
                        disabled={actioningEventId === ev.eventId}
                      >
                        {actioningEventId === ev.eventId ? "..." : "参加取り消し"}
                      </button>
                    </div>
                    <p className={styles.myEventId}>{ev.eventId}</p>
                    {canAnswer && (
                      <Link
                        to={`/participant/events/${ev.eventId}/questions`}
                        className={styles.answerButton}
                      >
                        {ev.myStatus === "answered" ? "回答を確認・変更する" : "質問に回答する"}
                      </Link>
                    )}
                    {ev.status === "published" && (
                      <Link
                        to={`/participant/events/${ev.eventId}/result`}
                        className={styles.resultButton}
                      >
                        グループ結果を確認する
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {withdrawnEvents.length > 0 && (
          <section className={styles.myEventsSection}>
            <h2 className={styles.sectionTitle}>取り消し済みのイベント</h2>
            <div className={styles.myEventList}>
              {withdrawnEvents.map((ev) => (
                <div key={ev.eventId} className={`${styles.myEventCard} ${styles.myEventCardWithdrawn}`}>
                  <div className={styles.myEventCardMain}>
                    <div className={styles.myEventInfo}>
                      <span className={styles.myEventTitleMuted}>{ev.title}</span>
                      <span className={`${styles.myEventBadge} ${styles.myStatus_withdrawn}`}>
                        取り消し済み
                      </span>
                    </div>
                    <button
                      className={styles.rejoinButton}
                      onClick={() => handleRejoin(ev.eventId)}
                      disabled={actioningEventId === ev.eventId}
                    >
                      {actioningEventId === ev.eventId ? "..." : "再参加する"}
                    </button>
                  </div>
                  <p className={styles.myEventId}>{ev.eventId}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className={styles.linksSection}>
          <div className={styles.linkCard}>
            <div className={styles.linkCardInner}>
              <div>
                <h3 className={styles.linkTitle}>管理者画面</h3>
                <p className={styles.linkDescription}>
                  イベント管理・グループ生成はこちら
                </p>
              </div>
              <Link to="/admin" className={styles.secondaryButton}>
                管理者画面へ
              </Link>
            </div>
          </div>

          <div className={styles.linkCard}>
            <div className={styles.linkCardInner}>
              <div>
                <h3 className={styles.linkTitle}>団体を登録する</h3>
                <p className={styles.linkDescription}>
                  新しい団体を作成してイベントを管理できます
                </p>
              </div>
              <Link to="/organizations/new" className={styles.secondaryButton}>
                団体を登録する
              </Link>
            </div>
          </div>

          <div className={styles.linkCard}>
            <div className={styles.linkCardInner}>
              <div>
                <h3 className={styles.linkTitle}>ニックネームを設定する</h3>
                <p className={styles.linkDescription}>
                  グループ内で使う名前を設定できます
                </p>
              </div>
              <Link to="/nickname" className={styles.secondaryButton}>
                設定する
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
