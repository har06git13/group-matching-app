import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { signOut, signInWithCustomToken } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import type { Event, OrganizationRole } from "@mouju/shared";
import LoadingPage from "../components/LoadingPage";
import styles from "./AdminEventDetailPage.module.css";

type EventWithRole = Event & { myRole: OrganizationRole };

type DemoUser = { uid: string; email: string; nickname: string };

function DemoSeedPanel({ eventId }: { eventId: string }) {
  const navigate = useNavigate();
  const [count, setCount] = useState(3);
  const [isSeeding, setIsSeeding] = useState(false);
  const [seedError, setSeedError] = useState("");
  const [seededUsers, setSeededUsers] = useState<DemoUser[]>([]);
  const [loginLoadingUid, setLoginLoadingUid] = useState<string | null>(null);

  const handleSeed = async () => {
    setIsSeeding(true);
    setSeedError("");
    try {
      const res = await fetch("/api/demo/seed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, count }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
      }
      setSeededUsers(body as DemoUser[]);
    } catch (err) {
      setSeedError(err instanceof Error ? err.message : "エラーが発生しました");
    } finally {
      setIsSeeding(false);
    }
  };

  const handleLoginAs = async (uid: string) => {
    setLoginLoadingUid(uid);
    setSeedError("");
    try {
      const res = await fetch("/api/demo/login-as", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
      }
      const { customToken } = body as { customToken: string };
      await signInWithCustomToken(auth, customToken);
      navigate("/home");
    } catch (err) {
      setSeedError(err instanceof Error ? err.message : "ログインに失敗しました");
    } finally {
      setLoginLoadingUid(null);
    }
  };

  return (
    <section className={styles.demoPanel}>
      <p className={styles.demoPanelBadge}>デモ専用</p>
      <h2 className={styles.demoPanelTitle}>デモ用参加者を追加</h2>
      <p className={styles.demoPanelDesc}>
        ダミー参加者データを生成し、そのユーザーとしてログインできます。
      </p>
      <div className={styles.demoInputRow}>
        <label className={styles.demoLabel}>
          人数
          <input
            type="number"
            min={1}
            max={20}
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value))))}
            className={styles.demoNumberInput}
          />
        </label>
        <button
          className={styles.demoSeedButton}
          onClick={handleSeed}
          disabled={isSeeding}
        >
          {isSeeding ? "生成中..." : "シード実行"}
        </button>
      </div>
      {seedError && <p className={styles.demoError}>{seedError}</p>}
      {seededUsers.length > 0 && (
        <div className={styles.demoUserList}>
          <p className={styles.demoUserListTitle}>生成されたユーザー</p>
          {seededUsers.map((user) => (
            <div key={user.uid} className={styles.demoUserRow}>
              <span className={styles.demoUserEmail}>{user.email}</span>
              <button
                className={styles.demoLoginButton}
                onClick={() => handleLoginAs(user.uid)}
                disabled={loginLoadingUid !== null}
              >
                {loginLoadingUid === user.uid ? "処理中..." : "このユーザーでログイン"}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const STATUS_LABELS: Record<string, string> = {
  draft: "準備中",
  setup_approved: "設定承認済み",
  collecting_answers: "回答受付中",
  ready_to_generate: "グループ生成可能",
  group_generated: "グループ案あり",
  confirmed: "確定済み",
  published: "公開中",
};

export default function AdminEventDetailPage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const { eventId } = useParams<{ eventId: string }>();

  const [event, setEvent] = useState<EventWithRole | null>(null);
  const [participantCount, setParticipantCount] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [isStartingCollect, setIsStartingCollect] = useState(false);
  const [collectError, setCollectError] = useState("");

  useEffect(() => {
    if (authState.status !== "authenticated" || !eventId) return;

    Promise.all([
      apiClient.getAdminEvent(eventId),
      apiClient.getEventParticipants(eventId),
    ])
      .then(([ev, participants]) => {
        setEvent(ev);
        const active = participants.filter((p) => p.status !== "withdrawn");
        setParticipantCount(active.length);
      })
      .catch((err) => {
        if (err instanceof Error && err.message.includes("403")) {
          setError("このイベントの管理権限がありません");
        } else if (err instanceof Error && err.message.includes("404")) {
          setError("イベントが見つかりませんでした");
        } else {
          setError("イベント情報の取得に失敗しました");
        }
      })
      .finally(() => setIsLoading(false));
  }, [authState.status, eventId]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  const handleCopyEventId = async () => {
    if (!event) return;
    try {
      await navigator.clipboard.writeText(event.eventId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for environments without clipboard API
    }
  };

  const handleCollectAnswers = async () => {
    if (!event) return;
    setCollectError("");
    setIsStartingCollect(true);
    try {
      await apiClient.collectAnswers(event.eventId);
      const updated = await apiClient.getAdminEvent(event.eventId);
      setEvent(updated);
    } catch (err) {
      setCollectError(err instanceof Error ? err.message : "回答募集の開始に失敗しました");
    } finally {
      setIsStartingCollect(false);
    }
  };

  if (authState.status === "loading" || isLoading) {
    return <LoadingPage />;
  }

  if (error) {
    return (
      <div className={styles.page}>
        <header className={styles.header}>
          <Link to="/admin" className={styles.logo}>
            もうじゅうがりAIこうよ
          </Link>
          <button className={styles.logoutButton} onClick={handleLogout}>
            ログアウト
          </button>
        </header>
        <main className={styles.main}>
          <div className={styles.errorCard}>
            <p className={styles.errorMessage}>{error}</p>
            <Link to="/admin" className={styles.secondaryButton}>
              管理者トップへ戻る
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (!event) return null;

  const statusLabel = STATUS_LABELS[event.status] ?? event.status;
  const statusClass = styles[`status_${event.status}`] ?? styles.status_draft;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link to="/home" className={styles.logo}>
          もうじゅうがりAIこうよ
        </Link>
        <button className={styles.logoutButton} onClick={handleLogout}>
          ログアウト
        </button>
      </header>

      <main className={styles.main}>
        <div className={styles.breadcrumb}>
          <Link to="/admin" className={styles.breadcrumbLink}>
            管理者トップ
          </Link>
          <span className={styles.breadcrumbSep}>/</span>
          <Link
            to={`/admin/organizations/${event.organizationId}`}
            className={styles.breadcrumbLink}
          >
            団体詳細
          </Link>
          <span className={styles.breadcrumbSep}>/</span>
          <span className={styles.breadcrumbCurrent}>{event.title}</span>
        </div>

        <div className={styles.eventHeader}>
          <div>
            <div className={styles.eventTitleRow}>
              <h1 className={styles.eventTitle}>{event.title}</h1>
              <span className={`${styles.statusBadge} ${statusClass}`}>{statusLabel}</span>
            </div>
          </div>
        </div>

        <div className={styles.grid}>
          {/* イベントID */}
          <div className={`${styles.card} ${styles.cardFullWidth}`}>
            <p className={styles.cardTitle}>イベントID（参加者へ共有）</p>
            <div className={styles.eventIdRow}>
              <span className={styles.eventIdCode}>{event.eventId}</span>
              <button className={styles.copyButton} onClick={handleCopyEventId}>
                コピー
              </button>
            </div>
            {copied && <p className={styles.copySuccess}>コピーしました</p>}
          </div>

          {/* 参加者数 */}
          <div className={styles.card}>
            <p className={styles.cardTitle}>参加者数</p>
            <p className={styles.statNumber}>{participantCount ?? "—"}</p>
            <p className={styles.statLabel}>人が参加中</p>
          </div>

          {/* イベント情報 */}
          <div className={styles.card}>
            <p className={styles.cardTitle}>イベント情報</p>
            <div className={styles.infoRow}>
              <span className={styles.infoLabel}>グループ目標人数</span>
              <span className={styles.infoValue}>{event.targetGroupSize}人</span>
            </div>
            <div className={styles.infoRow}>
              <span className={styles.infoLabel}>許容範囲</span>
              <span className={styles.infoValue}>
                {event.minGroupSize}〜{event.maxGroupSize}人
              </span>
            </div>
            <div className={styles.infoRow}>
              <span className={styles.infoLabel}>作成日</span>
              <span className={styles.infoValue}>
                {new Date(event.createdAt).toLocaleDateString("ja-JP")}
              </span>
            </div>
          </div>

          {/* 目的 */}
          <div className={`${styles.card} ${styles.cardFullWidth}`}>
            <p className={styles.cardTitle}>イベントの目的</p>
            <p className={styles.purposeText}>{event.purpose}</p>
          </div>
        </div>

        {/* setup_approved 時：回答募集開始 */}
        {event.status === "setup_approved" && (
          <section className={styles.navSection}>
            <p className={styles.navSectionTitle}>次のステップ</p>
            <p style={{ fontSize: "14px", color: "#64748B", margin: "0 0 12px" }}>
              セットアップが承認されました。準備ができたら回答募集を開始してください。
            </p>
            {collectError && (
              <p style={{ color: "#EF4444", fontSize: "14px", marginBottom: "8px" }}>
                {collectError}
              </p>
            )}
            <button
              onClick={handleCollectAnswers}
              disabled={isStartingCollect}
              style={{
                padding: "10px 24px",
                background: isStartingCollect ? "#94A3B8" : "#5961D8",
                color: "#fff",
                border: "none",
                borderRadius: "8px",
                fontSize: "14px",
                fontWeight: 600,
                cursor: isStartingCollect ? "not-allowed" : "pointer",
              }}
            >
              {isStartingCollect ? "処理中..." : "回答募集を開始する"}
            </button>
          </section>
        )}

        {/* 操作ナビ */}
        <section className={styles.navSection}>
          <p className={styles.navSectionTitle}>操作</p>
          <div className={styles.navGrid}>
            <Link
              to={`/admin/events/${event.eventId}/participants`}
              className={styles.navCard}
            >
              <span className={styles.navCardTitle}>参加者管理</span>
              <span className={styles.navCardDesc}>参加者一覧・回答状況を確認</span>
            </Link>

            <Link
              to={`/admin/events/${event.eventId}/setup`}
              className={styles.navCard}
            >
              <span className={styles.navCardTitle}>AIセットアップ</span>
              <span className={styles.navCardDesc}>質問・グループ分け基準をAIが提案</span>
            </Link>

            <Link
              to={`/admin/events/${event.eventId}/groups`}
              className={styles.navCard}
            >
              <span className={styles.navCardTitle}>グループ生成</span>
              <span className={styles.navCardDesc}>AIがグループ案を提案・管理</span>
            </Link>
          </div>
        </section>

        {import.meta.env.VITE_ALLOW_DEMO_SEED === "true" && (
          <DemoSeedPanel eventId={event.eventId} />
        )}
      </main>
    </div>
  );
}
