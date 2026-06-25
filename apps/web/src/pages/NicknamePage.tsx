import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";

import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import type { User } from "@mouju/shared";
import styles from "./NicknamePage.module.css";

export default function NicknamePage() {
  const authState = useAuth();
  const navigate = useNavigate();

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [nickname, setNickname] = useState("");
  const [isFetching, setIsFetching] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    if (authState.status === "unauthenticated") {
      navigate("/");
      return;
    }
    if (authState.status !== "authenticated") return;

    apiClient.getMe()
      .then((user) => {
        setCurrentUser(user);
        setNickname(user.nickname ?? "");
      })
      .catch(() => {
        setErrorMessage("ユーザー情報の取得に失敗しました");
      })
      .finally(() => {
        setIsFetching(false);
      });
  }, [authState.status, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nickname.trim();

    if (!trimmed) {
      setErrorMessage("ニックネームを入力してください");
      return;
    }
    if (trimmed.length > 50) {
      setErrorMessage("ニックネームは50文字以内で入力してください");
      return;
    }

    setIsSaving(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const updated = await apiClient.updateNickname(trimmed);
      setCurrentUser(updated);
      setNickname(updated.nickname ?? trimmed);
      setSuccessMessage("ニックネームを保存しました");
    } catch {
      setErrorMessage("保存に失敗しました。もう一度お試しください。");
    } finally {
      setIsSaving(false);
    }
  };

  if (authState.status === "loading" || isFetching) {
    return (
      <div className={styles.loadingPage}>
        <p className={styles.loadingText}>読み込み中...</p>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link to="/home" className={styles.backLink}>← ホームへ戻る</Link>
      </header>

      <main className={styles.main}>
        <div className={styles.card}>
          <h1 className={styles.title}>ニックネームを設定する</h1>
          <p className={styles.description}>
            グループ内で表示される名前を設定できます。
            本名でなくても大丈夫です。
          </p>

          {currentUser?.nickname && (
            <p className={styles.currentNickname}>
              現在の設定: <strong>{currentUser.nickname}</strong>
            </p>
          )}

          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.inputGroup}>
              <label htmlFor="nickname" className={styles.inputLabel}>
                ニックネーム
              </label>
              <input
                id="nickname"
                type="text"
                value={nickname}
                onChange={(e) => {
                  setNickname(e.target.value);
                  setErrorMessage("");
                  setSuccessMessage("");
                }}
                placeholder="例: たろう"
                maxLength={50}
                className={styles.input}
              />
              <p className={styles.charCount}>{nickname.length} / 50</p>
            </div>

            {errorMessage && (
              <p className={styles.error}>{errorMessage}</p>
            )}
            {successMessage && (
              <p className={styles.success}>{successMessage}</p>
            )}

            <div className={styles.actions}>
              <button
                type="submit"
                disabled={isSaving}
                className={styles.primaryButton}
              >
                {isSaving ? "保存中..." : "保存する"}
              </button>
              <Link to="/home" className={styles.cancelLink}>
                キャンセル
              </Link>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
