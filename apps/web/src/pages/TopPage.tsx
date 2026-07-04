import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router";
import { signInWithPopup } from "firebase/auth";

import { auth, googleProvider } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import LoadingPage from "../components/LoadingPage";
import styles from "./TopPage.module.css";

const APP_VERSION = "1.0.0";

export default function TopPage() {
  const navigate = useNavigate();
  const authState = useAuth();
  const [isLoginLoading, setIsLoginLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // すでにログイン済みなら /home へ
  useEffect(() => {
    if (authState.status === "authenticated") {
      navigate("/home", { replace: true });
    }
  }, [authState.status, navigate]);

  const handleLogin = async () => {
    setIsLoginLoading(true);
    setErrorMessage("");
    try {
      await signInWithPopup(auth, googleProvider);
      navigate("/home", { replace: true });
    } catch (error) {
      console.error("Google login failed:", error);
      setErrorMessage("ログインに失敗しました。もう一度お試しください。");
    } finally {
      setIsLoginLoading(false);
    }
  };

  if (authState.status === "loading") {
    return <LoadingPage />;
  }

  if (authState.status === "authenticated") {
    return null;
  }

  return (
    <div className={styles.page}>
      <div className={styles.infoBar}>
        <div className={styles.infoBarInner}>
          <Link to="/about" className={styles.infoBarLink}>このシステムについて</Link>
          <span className={styles.infoBarSep}>|</span>
          <Link to="/howto" className={styles.infoBarLink}>使い方</Link>
        </div>
      </div>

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
            {isLoginLoading ? "ログイン中..." : "Googleでログインする"}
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

      <footer className={styles.footer}>
        <div className={styles.footerLinks}>
          <Link to="/terms" className={styles.footerLink}>利用規約</Link>
          <span className={styles.footerSep}>|</span>
          <Link to="/privacy" className={styles.footerLink}>プライバシーポリシー</Link>
        </div>
        <p className={styles.footerMeta}>
          © もうじゅうがりAIこうよ &nbsp;·&nbsp; v{APP_VERSION}
        </p>
      </footer>
    </div>
  );
}
