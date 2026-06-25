import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithRedirect,
} from "firebase/auth";

import { auth, googleProvider } from "../lib/firebase";
import { apiClient } from "../lib/apiClient";
import styles from "./TopPage.module.css";

export default function TopPage() {
  const navigate = useNavigate();
  const [isProcessing, setIsProcessing] = useState(true);
  const [isLoginLoading, setIsLoginLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    // Googleリダイレクト後の結果を取得する
    getRedirectResult(auth)
      .then(async (result) => {
        if (result?.user) {
          await apiClient.getMe();
          navigate("/home", { replace: true });
          return;
        }

        // リダイレクト結果がない場合、既ログイン状態を確認する
        const unsubscribe = onAuthStateChanged(auth, (user) => {
          if (user) {
            navigate("/home", { replace: true });
          } else {
            setIsProcessing(false);
          }
          unsubscribe();
        });
      })
      .catch((error) => {
        console.error("Auth check failed:", error);
        setErrorMessage("ログインに失敗しました。もう一度お試しください。");
        setIsProcessing(false);
      });
  }, [navigate]);

  const handleLogin = () => {
    setIsLoginLoading(true);
    setErrorMessage("");
    // リダイレクト方式でGoogleログインを開始する（ポップアップ方式はCOOPと干渉するため使わない）
    signInWithRedirect(auth, googleProvider).catch((error) => {
      console.error("Sign in redirect failed:", error);
      setErrorMessage("ログインを開始できませんでした。もう一度お試しください。");
      setIsLoginLoading(false);
    });
  };

  if (isProcessing) {
    return (
      <div className={styles.loadingPage}>
        <p className={styles.loadingText}>読み込み中...</p>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.hero}>
        <div className={styles.heroInner}>
          <h1 className={styles.title}>もうじゅうがりAIこうよ</h1>
          <p className={styles.tagline}>
            AIがグループ分けをやさしく支援します
          </p>
          <p className={styles.description}>
            参加者のみなさんの回答をもとに、AIがグループ案を提案します。
            <br />
            最終的なグループは必ず担当者が確認・承認してから公開されます。
          </p>

          <button
            className={styles.loginButton}
            onClick={handleLogin}
            disabled={isLoginLoading}
          >
            {isLoginLoading ? "Googleへ移動中..." : "Googleでログインする"}
          </button>

          {errorMessage && (
            <p className={styles.error}>{errorMessage}</p>
          )}
        </div>
      </div>

      <div className={styles.features}>
        <div className={styles.featureCard}>
          <div className={styles.featureIcon}>✦</div>
          <h2 className={styles.featureTitle}>AIからの提案</h2>
          <p className={styles.featureText}>
            質問項目とグループ分けの基準をAIが提案します。
            内容は担当者が確認・調整できます。
          </p>
        </div>
        <div className={styles.featureCard}>
          <div className={styles.featureIcon}>✦</div>
          <h2 className={styles.featureTitle}>かんたんに参加</h2>
          <p className={styles.featureText}>
            イベントIDを入力するだけで参加できます。
            スマートフォンから気軽に回答できます。
          </p>
        </div>
        <div className={styles.featureCard}>
          <div className={styles.featureIcon}>✦</div>
          <h2 className={styles.featureTitle}>担当者が最終確認</h2>
          <p className={styles.featureText}>
            グループ案は必ず担当者が確認してから公開されます。
            AIが勝手に決定することはありません。
          </p>
        </div>
      </div>
    </div>
  );
}
