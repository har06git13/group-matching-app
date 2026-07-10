import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router";
import { signInWithRedirect, getRedirectResult } from "firebase/auth";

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

  // リダイレクト後のエラー処理（成功時は onAuthStateChanged が検知して /home へ）
  useEffect(() => {
    getRedirectResult(auth).catch((error) => {
      console.error("Google login failed:", error);
      setErrorMessage("ログインに失敗しました。もう一度お試しください。");
    });
  }, []);

  // すでにログイン済みなら /home へ
  useEffect(() => {
    if (authState.status === "authenticated") {
      navigate("/home", { replace: true });
    }
  }, [authState.status, navigate]);

  const handleLogin = () => {
    setIsLoginLoading(true);
    setErrorMessage("");
    signInWithRedirect(auth, googleProvider).catch((error) => {
      console.error("Google login failed:", error);
      setErrorMessage("ログインに失敗しました。もう一度お試しください。");
      setIsLoginLoading(false);
    });
  };

  if (authState.status === "loading") {
    return <LoadingPage />;
  }

  if (authState.status === "authenticated") {
    return null;
  }

  return (
    <div className={`${styles.page} bg-texture-public`}>
      <div className={styles.hero}>
        <img
          src="/assets/decorations/deco_paw_print.png"
          alt=""
          className={styles.decoPawTrail}
        />
        <div className={styles.heroInner}>
          <h1 className={styles.srOnly}>もうじゅうがりAIこうよ</h1>
          <img
            src="/assets/visuals/servicelogo-all.png"
            alt="もうじゅうがりAIこうよ"
            className={styles.heroLogo}
          />
          <p className={styles.tagline}>
            初対面のグループ分けを、AIと作戦会議。
          </p>
          <p className={styles.subTagline}>
            もうじゅうたちと、ちょうどいいチームを編成しよう。
          </p>
          <p className={styles.description}>
            参加者のみなさんの回答をもとに、AIがグループ案を提案します。
            <br />
            最終的なグループは必ず担当者が確認・承認してから公開されます。
          </p>

          <div className={styles.infoBar}>
            <Link to="/about" className={`${styles.infoBarCard} hover-lift`}>
              <img
                src="/assets/icons/icon_info.svg"
                alt=""
                className={styles.infoBarIcon}
              />
              <span className={styles.infoBarCardText}>このサービスについて</span>
              <img
                src="/assets/icons/icon_chevron.svg"
                alt=""
                className={styles.infoBarChevron}
              />
            </Link>
            <Link to="/howto" className={`${styles.infoBarCard} hover-lift`}>
              <img
                src="/assets/icons/icon_map.svg"
                alt=""
                className={styles.infoBarIcon}
              />
              <span className={styles.infoBarCardText}>使い方</span>
              <img
                src="/assets/icons/icon_chevron.svg"
                alt=""
                className={styles.infoBarChevron}
              />
            </Link>
          </div>

          <button
            className={`${styles.loginButton} hover-lift`}
            onClick={handleLogin}
            disabled={isLoginLoading}
          >
            {isLoginLoading ? "ログイン中..." : "Googleでログインする"}
          </button>

          {errorMessage && <p className={styles.error}>{errorMessage}</p>}
        </div>
      </div>

      <div className={styles.worldBand}>
        <img
          src="/assets/characters/all_character.png"
          alt="もうじゅうたちのAI探検隊"
          className={styles.worldBandImage}
        />
        <p className={styles.worldBandText}>
          猛獣たちのAI探検隊が、あなたのイベント運営をサポートします。
        </p>
      </div>

      <div className={styles.features}>
        <div className={styles.featureCard}>
          <img
            src="/assets/icons/icon_ai_bot.svg"
            alt=""
            className={styles.featureIcon}
          />
          <h2 className={styles.featureTitle}>AIからの提案</h2>
          <p className={styles.featureText}>
            質問項目とグループ分けの基準をAIが提案します。
            内容は担当者が確認・調整できます。
          </p>
        </div>
        <div className={styles.featureCard}>
          <img
            src="/assets/icons/icon_participant_form.svg"
            alt=""
            className={styles.featureIcon}
          />
          <h2 className={styles.featureTitle}>かんたんに参加</h2>
          <p className={styles.featureText}>
            イベントIDを入力するだけで参加できます。
            スマートフォンから気軽に回答できます。
          </p>
        </div>
        <div className={styles.featureCard}>
          <img
            src="/assets/icons/icon_checklist.svg"
            alt=""
            className={styles.featureIcon}
          />
          <h2 className={styles.featureTitle}>担当者が最終確認</h2>
          <p className={styles.featureText}>
            グループ案は必ず担当者が確認してから公開されます。
            AIが勝手に決定することはありません。
          </p>
        </div>
      </div>

      <footer className={styles.footer}>
        <div className={styles.footerLinks}>
          <Link to="/terms" className={styles.footerLink}>
            利用規約
          </Link>
          <span className={styles.footerSep}>|</span>
          <Link to="/privacy" className={styles.footerLink}>
            プライバシーポリシー
          </Link>
          <span className={styles.footerSep}>|</span>
          <Link to="/generative-ai-policy" className={styles.footerLink}>
            生成AIの利用について
          </Link>
        </div>
        <p className={styles.footerMeta}>
          © もうじゅうがりAIこうよ &nbsp;·&nbsp; v{APP_VERSION}
        </p>
      </footer>
    </div>
  );
}
