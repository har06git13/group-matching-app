import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import type { User } from "@mouju/shared";
import styles from "./HomePage.module.css";

export default function HomePage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const [meUser, setMeUser] = useState<User | null>(null);
  const [eventId, setEventId] = useState("");
  const [eventIdError, setEventIdError] = useState("");

  useEffect(() => {
    if (authState.status !== "authenticated") return;
    apiClient.getMe().then(setMeUser).catch(() => {});
  }, [authState.status]);

  const handleJoinEvent = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = eventId.trim();
    if (!trimmed) {
      setEventIdError("イベントIDを入力してください");
      return;
    }
    navigate(`/participant/events/${trimmed}/questions`);
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  if (authState.status === "loading") {
    return (
      <div className={styles.loadingPage}>
        <p className={styles.loadingText}>読み込み中...</p>
      </div>
    );
  }

  if (authState.status === "unauthenticated") {
    navigate("/");
    return null;
  }

  const { user } = authState;
  const displayName = meUser?.nickname ?? user.displayName ?? "";

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.logo}>もうじゅうがりAIこうよ</span>
        <div className={styles.headerRight}>
          <span className={styles.userName}>{displayName}</span>
          <button className={styles.logoutButton} onClick={handleLogout}>
            ログアウト
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <section className={styles.joinSection}>
          <div className={styles.card}>
            <h2 className={styles.cardTitle}>イベントに参加する</h2>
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
                  }}
                  placeholder="例: evt-abc123"
                  className={styles.input}
                />
                {eventIdError && (
                  <p className={styles.inputError}>{eventIdError}</p>
                )}
              </div>
              <button type="submit" className={styles.primaryButton}>
                参加する
              </button>
            </form>
          </div>
        </section>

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
