import { Fragment, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import type {
  AdminAnswerItem,
  AdminParticipantAnswers,
  Event,
  EventParticipantWithUser,
} from "@mouju/shared";
import LoadingPage from "../components/LoadingPage";
import Header from "../components/Header";
import styles from "./AdminEventParticipantsPage.module.css";

const PARTICIPANT_STATUS_LABELS: Record<string, string> = {
  joined: "参加済み",
  answered: "回答済み",
  withdrawn: "取り消し",
  grouped: "グループ確定",
};

const QUESTION_TYPE_LABELS: Record<string, string> = {
  text: "自由記述",
  textarea: "自由記述",
  singleSelect: "単一選択",
  multiSelect: "複数選択",
};

// 回答値を表示用文字列に整形する。未回答は null。
function renderAnswerValue(item: AdminAnswerItem): string | null {
  if (item.answer === null) return null;
  if (Array.isArray(item.answer)) {
    const joined = item.answer.filter((v) => v.trim().length > 0).join("、");
    return joined.length > 0 ? joined : null;
  }
  const trimmed = item.answer.trim();
  return trimmed.length > 0 ? trimmed : null;
}

// 展開された参加者の回答詳細（質問文付き）
function ParticipantAnswersDetail({
  data,
  isLoading,
  error,
}: {
  data: AdminParticipantAnswers | null;
  isLoading: boolean;
  error: string;
}) {
  if (isLoading) {
    return <p className={styles.answerLoading}>回答を読み込んでいます…</p>;
  }
  if (error) {
    return <p className={styles.answerError}>{error}</p>;
  }
  if (!data) return null;

  if (!data.hasAnswer) {
    return <p className={styles.answerEmpty}>この参加者はまだ回答していません。</p>;
  }

  return (
    <div className={styles.answerDetail}>
      {data.items.map((item, i) => {
        const value = renderAnswerValue(item);
        return (
          <div key={item.questionId} className={styles.answerItem}>
            <p className={styles.answerQuestion}>
              <span className={styles.answerQuestionNo}>質問{i + 1}</span>
              <span className={styles.answerQuestionType}>
                {QUESTION_TYPE_LABELS[item.questionType] ?? "回答"}
              </span>
              {item.text}
            </p>
            {value === null ? (
              <p className={styles.answerUnanswered}>未回答</p>
            ) : (
              <p className={styles.answerText}>{value}</p>
            )}
          </div>
        );
      })}

      {data.orphanAnswers.length > 0 && (
        <div className={styles.orphanSection}>
          <p className={styles.orphanTitle}>対応する質問が見つからない回答</p>
          {data.orphanAnswers.map((o) => {
            const value = Array.isArray(o.answer) ? o.answer.join("、") : o.answer;
            return (
              <div key={o.questionId} className={styles.answerItem}>
                <p className={styles.orphanKey}>{o.questionId}</p>
                <p className={styles.answerText}>{value}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminEventParticipantsPage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const { eventId } = useParams<{ eventId: string }>();

  const [event, setEvent] = useState<Event | null>(null);
  const [participants, setParticipants] = useState<EventParticipantWithUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  // 回答詳細の展開状態とキャッシュ
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [answersCache, setAnswersCache] = useState<Record<string, AdminParticipantAnswers>>({});
  const [answerLoadingUid, setAnswerLoadingUid] = useState<string | null>(null);
  const [answerError, setAnswerError] = useState("");

  useEffect(() => {
    if (authState.status !== "authenticated" || !eventId) return;

    Promise.all([
      apiClient.getAdminEvent(eventId),
      apiClient.getEventParticipants(eventId),
    ])
      .then(([ev, parts]) => {
        setEvent(ev);
        setParticipants(parts);
      })
      .catch((err) => {
        if (err instanceof Error && err.message.includes("403")) {
          setError("このイベントの管理権限がありません");
        } else {
          setError("参加者情報の取得に失敗しました");
        }
      })
      .finally(() => setIsLoading(false));
  }, [authState.status, eventId]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  const handleToggleAnswers = async (targetUid: string) => {
    setAnswerError("");
    // すでに開いている行をクリックしたら閉じる
    if (expandedUid === targetUid) {
      setExpandedUid(null);
      return;
    }
    setExpandedUid(targetUid);
    // キャッシュ済みなら再取得しない
    if (answersCache[targetUid] || !eventId) return;

    setAnswerLoadingUid(targetUid);
    try {
      const data = await apiClient.getParticipantAnswers(eventId, targetUid);
      setAnswersCache((prev) => ({ ...prev, [targetUid]: data }));
    } catch (err) {
      setAnswerError(err instanceof Error ? err.message : "回答の取得に失敗しました");
    } finally {
      setAnswerLoadingUid(null);
    }
  };

  if (authState.status === "loading" || isLoading) {
    return <LoadingPage />;
  }

  if (error) {
    return (
      <div className={`${styles.page} bg-texture-admin`}>
        <Header homeHref="/admin" onLogout={handleLogout} badge="管理者" />
        <main className={`${styles.main} fade-in-up`}>
          <div className={styles.errorCard}>
            <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorCardDeco} />
            <p className={styles.errorMessage}>{error}</p>
            <Link to="/admin" className={styles.secondaryButton}>
              管理者トップへ戻る
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const active = participants.filter((p) => p.status !== "withdrawn");
  const answered = participants.filter((p) => p.status === "answered");
  const withdrawn = participants.filter((p) => p.status === "withdrawn");
  const realActive = active.filter((p) => p.isDemo !== true);
  const demoActive = active.filter((p) => p.isDemo === true);

  return (
    <div className={`${styles.page} bg-texture-admin`}>
      <Header homeHref="/home" onLogout={handleLogout} badge="管理者" />

      <main className={`${styles.main} fade-in-up`}>
        <div className={styles.breadcrumb}>
          <Link to="/admin" className={styles.breadcrumbLink}>
            管理者トップ
          </Link>
          <span className={styles.breadcrumbSep}>/</span>
          {event && (
            <>
              <Link
                to={`/admin/organizations/${event.organizationId}`}
                className={styles.breadcrumbLink}
              >
                団体詳細
              </Link>
              <span className={styles.breadcrumbSep}>/</span>
              <Link to={`/admin/events/${eventId}`} className={styles.breadcrumbLink}>
                {event.title}
              </Link>
              <span className={styles.breadcrumbSep}>/</span>
            </>
          )}
          <span className={styles.breadcrumbCurrent}>参加者管理</span>
        </div>

        <div className={styles.pageHeader}>
          <h1 className={styles.pageTitle}>参加者管理</h1>
        </div>

        <div className={styles.summaryRow}>
          <div className={styles.summaryItem}>
            <p className={styles.summaryNumber}>{active.length}</p>
            <p className={styles.summaryLabel}>参加中</p>
          </div>
          <div className={styles.summaryItem}>
            <p className={styles.summaryNumber}>{realActive.length}</p>
            <p className={styles.summaryLabel}>実在参加者</p>
          </div>
          <div className={styles.summaryItem}>
            <p className={styles.summaryNumber}>{demoActive.length}</p>
            <p className={styles.summaryLabel}>デモ参加者</p>
          </div>
          <div className={styles.summaryItem}>
            <p className={styles.summaryNumber}>{answered.length}</p>
            <p className={styles.summaryLabel}>回答済み</p>
          </div>
          <div className={styles.summaryItem}>
            <p className={styles.summaryNumber}>{withdrawn.length}</p>
            <p className={styles.summaryLabel}>取り消し</p>
          </div>
        </div>

        {participants.length === 0 ? (
          <div className={styles.emptyCard}>
            <img src="/assets/decorations/deco_2men.png" alt="" className={styles.emptyCardDeco} />
            <p className={styles.emptyText}>まだ参加メンバーがいません</p>
            <p className={styles.emptySubText}>
              参加者を招待して、探検メンバーを集めましょう。
            </p>
          </div>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>番号</th>
                  <th>名前</th>
                  <th>ニックネーム</th>
                  <th>ステータス</th>
                  <th>参加日時</th>
                  <th>回答</th>
                </tr>
              </thead>
              <tbody>
                {participants.map((p) => {
                  const isExpanded = expandedUid === p.uid;
                  return (
                    <Fragment key={p.eventParticipantId}>
                      <tr>
                        <td>
                          <span className={styles.memberNumber}>{p.memberNumber}</span>
                        </td>
                        <td>
                          {p.userDisplayName}
                          {p.isDemo && (
                            <span
                              style={{
                                marginLeft: "6px",
                                fontSize: "11px",
                                fontWeight: 700,
                                color: "#9A6B2E",
                                background: "#F4E2C8",
                                borderRadius: "999px",
                                padding: "1px 8px",
                              }}
                            >
                              デモ
                            </span>
                          )}
                        </td>
                        <td>{p.userNickname ?? "—"}</td>
                        <td>
                          <span
                            className={`${styles.statusBadge} ${styles[`status_${p.status}`] ?? ""}`}
                          >
                            {PARTICIPANT_STATUS_LABELS[p.status] ?? p.status}
                          </span>
                        </td>
                        <td>
                          {new Date(p.joinedAt).toLocaleDateString("ja-JP", {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td>
                          <button
                            className={styles.answerToggleButton}
                            onClick={() => handleToggleAnswers(p.uid)}
                            aria-expanded={isExpanded}
                          >
                            {isExpanded ? "閉じる" : "回答を確認"}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className={styles.detailRow}>
                          <td colSpan={6}>
                            <ParticipantAnswersDetail
                              data={answersCache[p.uid] ?? null}
                              isLoading={answerLoadingUid === p.uid}
                              error={answerLoadingUid === p.uid ? "" : answerError}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
