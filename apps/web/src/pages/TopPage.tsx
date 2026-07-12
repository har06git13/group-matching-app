import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, Link } from "react-router";
import { signInWithPopup, signInWithEmailAndPassword, type AuthError } from "firebase/auth";

import { auth, googleProvider } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import LoadingPage from "../components/LoadingPage";
import styles from "./TopPage.module.css";

const APP_VERSION = "1.0.0";

// 審査用（メールアドレス・パスワード）ログインのエラーメッセージ。
// セキュリティ上、アカウントの存在有無が分かる表示は避け、多くのケースで共通メッセージにまとめる。
function getReviewLoginErrorMessage(error: unknown): string {
  const code = (error as AuthError)?.code;
  switch (code) {
    case "auth/invalid-email":
      return "メールアドレスの形式を確認してください。";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "メールアドレスまたはパスワードを確認してください。";
    case "auth/too-many-requests":
      return "試行回数が多すぎます。しばらくしてからもう一度お試しください。";
    case "auth/network-request-failed":
      return "ネットワークエラーが発生しました。通信環境を確認してください。";
    default:
      return "ログインに失敗しました。もう一度お試しください。";
  }
}

export default function TopPage() {
  const navigate = useNavigate();
  const authState = useAuth();
  const [isLoginLoading, setIsLoginLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [isReviewLoginOpen, setIsReviewLoginOpen] = useState(false);
  const [reviewEmail, setReviewEmail] = useState("");
  const [reviewPassword, setReviewPassword] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [isReviewLoginLoading, setIsReviewLoginLoading] = useState(false);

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

  const closeReviewLogin = () => {
    setIsReviewLoginOpen(false);
    setReviewEmail("");
    setReviewPassword("");
    setReviewError("");
  };

  const handleReviewLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (isReviewLoginLoading) return;

    const trimmedEmail = reviewEmail.trim();
    if (!trimmedEmail || !reviewPassword) {
      setReviewError("メールアドレスとパスワードを入力してください。");
      return;
    }

    setIsReviewLoginLoading(true);
    setReviewError("");
    try {
      await signInWithEmailAndPassword(auth, trimmedEmail, reviewPassword);
      navigate("/home", { replace: true });
    } catch (error) {
      console.error("Review account login failed:", error);
      setReviewError(getReviewLoginErrorMessage(error));
    } finally {
      setIsReviewLoginLoading(false);
    }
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

          {!isReviewLoginOpen ? (
            <button
              type="button"
              className={styles.reviewLoginToggle}
              onClick={() => setIsReviewLoginOpen(true)}
            >
              審査用アカウントでログイン
            </button>
          ) : (
            <form onSubmit={handleReviewLogin} className={styles.reviewLoginForm}>
              <p className={styles.reviewLoginHint}>
                運営事務局から案内された審査用アカウントをご入力ください。
              </p>
              <div className={styles.reviewLoginField}>
                <label htmlFor="review-email" className={styles.reviewLoginLabel}>
                  メールアドレス
                </label>
                <input
                  id="review-email"
                  type="email"
                  className={styles.reviewLoginInput}
                  value={reviewEmail}
                  onChange={(e) => {
                    setReviewEmail(e.target.value);
                    setReviewError("");
                  }}
                  autoComplete="off"
                  disabled={isReviewLoginLoading}
                />
              </div>
              <div className={styles.reviewLoginField}>
                <label htmlFor="review-password" className={styles.reviewLoginLabel}>
                  パスワード
                </label>
                <input
                  id="review-password"
                  type="password"
                  className={styles.reviewLoginInput}
                  value={reviewPassword}
                  onChange={(e) => {
                    setReviewPassword(e.target.value);
                    setReviewError("");
                  }}
                  autoComplete="off"
                  disabled={isReviewLoginLoading}
                />
              </div>

              {reviewError && <p className={styles.reviewLoginError}>{reviewError}</p>}

              <div className={styles.reviewLoginActions}>
                <button
                  type="submit"
                  className={styles.reviewLoginSubmit}
                  disabled={isReviewLoginLoading}
                >
                  {isReviewLoginLoading ? "ログイン中..." : "ログイン"}
                </button>
                <button
                  type="button"
                  className={styles.reviewLoginCancel}
                  onClick={closeReviewLogin}
                  disabled={isReviewLoginLoading}
                >
                  閉じる
                </button>
              </div>
            </form>
          )}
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
