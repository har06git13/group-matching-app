import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import type {
  DemoSeedResult,
  Event,
  OrganizationMemberWithUser,
  OrganizationRole,
} from "@mouju/shared";
import { validateEventDetails } from "@mouju/shared";
import LoadingPage from "../components/LoadingPage";
import Header from "../components/Header";
import styles from "./AdminEventDetailPage.module.css";

type EventWithRole = Event & { myRole: OrganizationRole; assignedAdminName: string | null };

// デモ用参加者・回答・分析結果を生成するパネル（担当アドミン・承認済みイベントのみ表示）。
function DemoSeedPanel({ eventId, onGenerated }: { eventId: string; onGenerated?: () => void }) {
  const [count, setCount] = useState(12);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<DemoSeedResult | null>(null);

  const isCountValid = Number.isInteger(count) && count >= 1 && count <= 30;

  const handleGenerate = async () => {
    if (!isCountValid) return;
    setIsGenerating(true);
    setError("");
    try {
      const res = await apiClient.generateDemoData(eventId, count);
      setResult(res);
      onGenerated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "デモデータの生成に失敗しました");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <section className={styles.demoPanel}>
      <p className={styles.demoPanelBadge}>デモ専用</p>
      <h2 className={styles.demoPanelTitle}>デモ用参加者・回答を生成</h2>
      <p className={styles.demoPanelDesc}>
        承認済みの質問に対する回答と、グループ生成に必要な分析結果を持つデモ参加者を生成します。実際に参加したユーザーと一緒にグループ生成できます。
      </p>
      <div className={styles.demoInputRow}>
        <label className={styles.demoLabel}>
          生成するデモ参加者数
          <input
            type="number"
            min={1}
            max={30}
            value={count}
            onChange={(e) => setCount(Math.floor(Number(e.target.value)))}
            className={styles.demoNumberInput}
            disabled={isGenerating}
          />
        </label>
        <button
          className={styles.demoSeedButton}
          onClick={handleGenerate}
          disabled={isGenerating || !isCountValid}
        >
          {isGenerating ? "デモデータを生成しています…" : "デモデータを生成"}
        </button>
      </div>
      <p className={styles.demoPanelNote}>
        既存のデモ参加者とその回答・分析結果だけを置き換えます。実際に参加したユーザーと回答は変更されません。
      </p>
      {!isCountValid && (
        <p className={styles.demoError}>1〜30人の範囲で指定してください。</p>
      )}
      {isGenerating && (
        <p className={styles.demoProgress}>
          AIが回答と分析結果を生成しています。人数によっては十数秒かかることがあります…
        </p>
      )}
      {error && <p className={styles.demoError}>{error}</p>}
      {result && (
        <div className={styles.demoResult}>
          <p className={styles.demoResultTitle}>生成結果</p>
          <div className={styles.demoResultGrid}>
            <div className={styles.demoResultItem}>
              <span className={styles.demoResultNum}>{result.demoParticipantCount}</span>
              <span className={styles.demoResultLabel}>デモ参加者</span>
            </div>
            <div className={styles.demoResultItem}>
              <span className={styles.demoResultNum}>{result.answerCount}</span>
              <span className={styles.demoResultLabel}>回答生成</span>
            </div>
            <div className={styles.demoResultItem}>
              <span className={styles.demoResultNum}>{result.analysisCount}</span>
              <span className={styles.demoResultLabel}>分析結果生成</span>
            </div>
            <div className={styles.demoResultItem}>
              <span className={styles.demoResultNum}>{result.failCount}</span>
              <span className={styles.demoResultLabel}>失敗</span>
            </div>
            <div className={styles.demoResultItem}>
              <span className={styles.demoResultNum}>{result.realParticipantCount}</span>
              <span className={styles.demoResultLabel}>実在参加者</span>
            </div>
            <div className={styles.demoResultItem}>
              <span className={styles.demoResultNum}>{result.groupingTargetCount}</span>
              <span className={styles.demoResultLabel}>グループ生成対象</span>
            </div>
          </div>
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

// イベント情報（名前・目的・補足説明・グループ設定）を編集するモーダル。担当アドミン専用。
function EventEditModal({
  event,
  onClose,
  onSaved,
}: {
  event: EventWithRole;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(event.title);
  const [purpose, setPurpose] = useState(event.purpose);
  const [description, setDescription] = useState(event.description ?? "");
  const [targetGroupSize, setTargetGroupSize] = useState(String(event.targetGroupSize));
  const [minGroupSize, setMinGroupSize] = useState(String(event.minGroupSize));
  const [maxGroupSize, setMaxGroupSize] = useState(String(event.maxGroupSize));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [globalError, setGlobalError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // 変更があるか（trim後の文字列・数値で比較）。無変更なら保存ボタンを無効化する。
  const hasChanges =
    title.trim() !== event.title ||
    purpose.trim() !== event.purpose ||
    description.trim() !== (event.description ?? "") ||
    Number(targetGroupSize) !== event.targetGroupSize ||
    Number(minGroupSize) !== event.minGroupSize ||
    Number(maxGroupSize) !== event.maxGroupSize;

  const handleSave = async () => {
    const input = { title, purpose, description, targetGroupSize, minGroupSize, maxGroupSize };
    const validation = validateEventDetails(input);
    if (!validation.ok) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});
    if (!hasChanges) {
      onClose();
      return;
    }
    setIsSaving(true);
    setGlobalError("");
    try {
      await apiClient.updateAdminEvent(event.eventId, {
        title: validation.value.title,
        purpose: validation.value.purpose,
        description: validation.value.description, // 空欄は "" で保存
        targetGroupSize: validation.value.targetGroupSize,
        minGroupSize: validation.value.minGroupSize,
        maxGroupSize: validation.value.maxGroupSize,
      });
      onSaved();
    } catch (err) {
      // 失敗時も入力内容は保持したままエラーを表示する
      setGlobalError(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div
        className={`${styles.modalCard} ${styles.editModalCard}`}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className={styles.modalTitle}>イベント情報を編集</h2>

        {globalError && <p className={styles.modalError}>{globalError}</p>}

        <div className={styles.editField}>
          <label htmlFor="edit-title" className={styles.editLabel}>
            イベント名<span className={styles.editRequired}>*</span>
          </label>
          <input
            id="edit-title"
            type="text"
            className={styles.editInput}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setErrors((prev) => ({ ...prev, title: "" }));
            }}
            disabled={isSaving}
          />
          {errors.title && <p className={styles.editFieldError}>{errors.title}</p>}
        </div>

        <div className={styles.editField}>
          <label htmlFor="edit-purpose" className={styles.editLabel}>
            イベントの目的<span className={styles.editRequired}>*</span>
          </label>
          <textarea
            id="edit-purpose"
            className={styles.editTextarea}
            value={purpose}
            onChange={(e) => {
              setPurpose(e.target.value);
              setErrors((prev) => ({ ...prev, purpose: "" }));
            }}
            disabled={isSaving}
          />
          {errors.purpose && <p className={styles.editFieldError}>{errors.purpose}</p>}
        </div>

        <div className={styles.editField}>
          <label htmlFor="edit-description" className={styles.editLabel}>
            補足説明（任意）
          </label>
          <textarea
            id="edit-description"
            className={styles.editTextarea}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={isSaving}
          />
        </div>

        <div className={styles.editField}>
          <span className={styles.editLabel}>グループ設定</span>
          <div className={styles.editSizeRow}>
            <label htmlFor="edit-target" className={styles.editSizeLabel}>
              目標人数
            </label>
            <input
              id="edit-target"
              type="number"
              className={styles.editSizeInput}
              value={targetGroupSize}
              onChange={(e) => {
                setTargetGroupSize(e.target.value);
                setErrors((prev) => ({ ...prev, targetGroupSize: "" }));
              }}
              disabled={isSaving}
            />
            <label htmlFor="edit-min" className={styles.editSizeLabel}>
              人（最小
            </label>
            <input
              id="edit-min"
              type="number"
              className={styles.editSizeInput}
              value={minGroupSize}
              onChange={(e) => {
                setMinGroupSize(e.target.value);
                setErrors((prev) => ({ ...prev, minGroupSize: "" }));
              }}
              disabled={isSaving}
            />
            <label htmlFor="edit-max" className={styles.editSizeLabel}>
              〜最大
            </label>
            <input
              id="edit-max"
              type="number"
              className={styles.editSizeInput}
              value={maxGroupSize}
              onChange={(e) => {
                setMaxGroupSize(e.target.value);
                setErrors((prev) => ({ ...prev, maxGroupSize: "" }));
              }}
              disabled={isSaving}
            />
            <span className={styles.editSizeLabel}>人）</span>
          </div>
          {(errors.targetGroupSize || errors.minGroupSize || errors.maxGroupSize) && (
            <p className={styles.editFieldError}>
              {errors.targetGroupSize || errors.minGroupSize || errors.maxGroupSize}
            </p>
          )}
        </div>

        <div className={styles.modalActions}>
          <button
            className={styles.modalCancelButton}
            onClick={onClose}
            disabled={isSaving}
          >
            キャンセル
          </button>
          <button
            className={styles.editSaveButton}
            onClick={handleSave}
            disabled={isSaving || !hasChanges}
          >
            {isSaving ? "保存中..." : "保存する"}
          </button>
        </div>
      </div>
    </div>
  );
}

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

  // 担当アドミン引き継ぎ（owner が自分の担当を辞める場合のみ）
  const [adminCandidates, setAdminCandidates] = useState<OrganizationMemberWithUser[]>([]);
  const [selectedResignSuccessor, setSelectedResignSuccessor] = useState("");
  const [isResigning, setIsResigning] = useState(false);
  const [resignError, setResignError] = useState("");
  const [resignSuccess, setResignSuccess] = useState("");

  // イベント削除
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // イベント情報編集
  const [showEditModal, setShowEditModal] = useState(false);
  const [editSuccess, setEditSuccess] = useState("");

  const myUid = authState.status === "authenticated" ? authState.user.uid : null;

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

  // イベント情報編集後などにイベントを再取得する（最新値・再生成フラグを反映）
  const reloadEvent = () => {
    if (!eventId) return;
    apiClient
      .getAdminEvent(eventId)
      .then((ev) => setEvent(ev))
      .catch(() => {
        // 再取得失敗は致命的ではないため無視する
      });
  };

  // デモ生成後などに参加者数を再取得する
  const reloadParticipantCount = () => {
    if (!eventId) return;
    apiClient
      .getEventParticipants(eventId)
      .then((participants) => {
        const active = participants.filter((p) => p.status !== "withdrawn");
        setParticipantCount(active.length);
      })
      .catch(() => {
        // 参加者数の再取得失敗は致命的ではないため無視する
      });
  };

  // owner かつ自分が担当アドミンの場合のみ、引き継ぎ候補（admin のみ）を取得
  useEffect(() => {
    if (!event || event.myRole !== "owner" || event.assignedAdminUid !== myUid) return;
    apiClient
      .getOrganizationMembers(event.organizationId)
      .then((members) => setAdminCandidates(members.filter((m) => m.role === "admin")))
      .catch(() => setAdminCandidates([]));
  }, [event?.eventId]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  const handleResign = async () => {
    if (!event || !selectedResignSuccessor) return;
    setIsResigning(true);
    setResignError("");
    setResignSuccess("");
    try {
      await apiClient.resignAssignedAdmin(event.eventId, selectedResignSuccessor);
      const updated = await apiClient.getAdminEvent(event.eventId);
      setEvent(updated);
      setResignSuccess("担当アドミンを引き継ぎました");
      setSelectedResignSuccessor("");
      setAdminCandidates([]);
    } catch (err) {
      setResignError(err instanceof Error ? err.message : "引き継ぎに失敗しました");
    } finally {
      setIsResigning(false);
    }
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

  const handleDeleteEvent = async () => {
    if (!event) return;
    setIsDeleting(true);
    setDeleteError("");
    try {
      await apiClient.deleteEvent(event.eventId);
      navigate(`/admin/organizations/${event.organizationId}`);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "イベントの削除に失敗しました");
      setIsDeleting(false);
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

  if (!event) return null;

  const statusLabel = STATUS_LABELS[event.status] ?? event.status;
  const statusClass = styles[`status_${event.status}`] ?? styles.status_draft;

  const isOwner = event.myRole === "owner";
  const isAssignedAdmin = myUid !== null && event.assignedAdminUid === myUid;
  const canOperate = isAssignedAdmin;

  return (
    <div className={`${styles.page} bg-texture-admin`}>
      <Header homeHref="/home" onLogout={handleLogout} badge="管理者" />

      <main className={`${styles.main} fade-in-up`}>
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
          <img
            src="/assets/decorations/deco_graph.png"
            alt=""
            className={styles.eventHeaderDeco}
          />
          <div>
            <div className={styles.eventTitleRow}>
              <h1 className={styles.eventTitle}>{event.title}</h1>
              <span className={`${styles.statusBadge} ${statusClass}`}>{statusLabel}</span>
            </div>
          </div>
          {/* 編集は担当アドミン本人のみ */}
          {isAssignedAdmin && (
            <button
              className={styles.editEventButton}
              onClick={() => {
                setEditSuccess("");
                setShowEditModal(true);
              }}
            >
              イベント情報を編集
            </button>
          )}
        </div>

        {editSuccess && <p className={styles.editSuccessNote}>{editSuccess}</p>}

        {/* グループ人数設定を変更し、既存グループに未反映の場合の再生成案内（担当アドミンのみ操作導線） */}
        {event.groupingNeedsRegeneration && (
          <div className={styles.regenWarning}>
            <img src="/assets/decorations/deco_caution.png" alt="" className={styles.regenWarningIcon} />
            <div className={styles.regenWarningBody}>
              <p className={styles.regenWarningTitle}>グループの再生成が必要です</p>
              <p className={styles.regenWarningText}>
                グループ設定を変更したため、現在のグループ案・結果には新しい人数設定が反映されていません。新しい設定を反映するには、グループを再生成してください。
              </p>
              {isAssignedAdmin && (
                <Link to={`/admin/events/${event.eventId}/groups`} className={styles.regenWarningLink}>
                  グループ分け画面へ
                </Link>
              )}
            </div>
          </div>
        )}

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

          {/* 補足説明（入力がある場合のみ表示。空欄時は何も表示しない） */}
          {event.description && event.description.trim() && (
            <div className={`${styles.card} ${styles.cardFullWidth}`}>
              <p className={styles.cardTitle}>補足説明</p>
              <p className={styles.purposeText}>{event.description}</p>
            </div>
          )}

          {/* 担当アドミン */}
          <div className={`${styles.card} ${styles.cardFullWidth}`}>
            <p className={styles.cardTitle}>担当アドミン</p>
            {isAssignedAdmin ? (
              <p className={styles.assignedAdminInfo}>あなた（{event.assignedAdminName ?? "担当アドミン"}）がこのイベントの担当アドミンです</p>
            ) : (
              <p className={styles.assignedAdminInfo}>
                {event.assignedAdminName ?? "担当アドミン"}
              </p>
            )}
            <p className={styles.assignedAdminNote}>担当アドミンは通常変更できません</p>
            {!isAssignedAdmin && (
              <p className={styles.viewOnlyNote}>あなたはこのイベントを閲覧できますが、設定やグループ生成などの操作は担当アドミンのみ行えます。</p>
            )}

            {/* owner かつ自分が担当アドミンの場合のみ：引き継ぎUI */}
            {isOwner && isAssignedAdmin && !resignSuccess && (
              <div className={styles.resignSection}>
                <p className={styles.resignTitle}>担当アドミンを引き継ぐ</p>
                {adminCandidates.length === 0 ? (
                  <p className={styles.resignNoCandidate}>
                    引き継ぎ可能なアドミンがいません。先にアドミンを追加してください。
                  </p>
                ) : (
                  <>
                    <div className={styles.resignRow}>
                      <select
                        className={styles.resignSelect}
                        value={selectedResignSuccessor}
                        onChange={(e) => {
                          setSelectedResignSuccessor(e.target.value);
                          setResignError("");
                        }}
                        disabled={isResigning}
                      >
                        <option value="">引き継ぎ先を選択してください</option>
                        {adminCandidates.map((m) => (
                          <option key={m.uid} value={m.uid}>
                            {m.userNickname ?? m.userDisplayName}
                          </option>
                        ))}
                      </select>
                      <button
                        className={styles.resignButton}
                        onClick={handleResign}
                        disabled={isResigning || !selectedResignSuccessor}
                      >
                        {isResigning ? "処理中..." : "引き継ぐ"}
                      </button>
                    </div>
                    {resignError && <p className={styles.resignError}>{resignError}</p>}
                  </>
                )}
              </div>
            )}
            {resignSuccess && <p className={styles.resignSuccessNote}>{resignSuccess}</p>}
          </div>
        </div>

        {/* setup_approved 時：回答募集開始（canOperate のみ） */}
        {event.status === "setup_approved" && canOperate && (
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
              className={`${styles.navCard} hover-lift`}
            >
              <img src="/assets/icons/icon_participant_form.svg" alt="" className={styles.navCardIcon} />
              <span className={styles.navCardTitle}>参加者管理</span>
              <span className={styles.navCardDesc}>参加者一覧・回答状況を確認</span>
            </Link>

            {canOperate ? (
              <Link
                to={`/admin/events/${event.eventId}/setup`}
                className={`${styles.navCard} hover-lift`}
              >
                <img src="/assets/icons/icon_strategy_map.svg" alt="" className={styles.navCardIcon} />
                <span className={styles.navCardTitle}>AIセットアップ</span>
                <span className={styles.navCardDesc}>質問・グループ分け基準をAIが提案</span>
              </Link>
            ) : (
              <div className={styles.navCardDisabled}>
                <span className={styles.navCardDisabledTitle}>AIセットアップ</span>
                <span className={styles.navCardDisabledDesc}>担当アドミンのみ操作できます</span>
              </div>
            )}

            <Link
              to={`/admin/events/${event.eventId}/groups`}
              className={`${styles.navCard} hover-lift`}
            >
              <img src="/assets/icons/icon_group_cards.svg" alt="" className={styles.navCardIcon} />
              <span className={styles.navCardTitle}>グループ生成・管理</span>
              <span className={styles.navCardDesc}>
                {canOperate ? "AIがグループ案を提案・管理" : "グループ案を閲覧できます"}
              </span>
            </Link>
          </div>
        </section>

        {import.meta.env.VITE_ALLOW_DEMO_SEED === "true" &&
          isAssignedAdmin &&
          event.status !== "draft" && (
            <DemoSeedPanel eventId={event.eventId} onGenerated={reloadParticipantCount} />
          )}

        {/* イベント削除（担当アドミンのみ） */}
        {canOperate && (
          <section className={styles.dangerZone}>
            <p className={styles.dangerZoneTitle}>危険な操作</p>
            <p className={styles.dangerZoneDesc}>
              イベントを削除すると、参加者・回答・グループ結果など全データが削除されます。この操作は取り消せません。
            </p>
            <button
              className={styles.dangerButton}
              onClick={() => {
                setShowDeleteModal(true);
                setDeleteError("");
              }}
            >
              このイベントを削除する
            </button>
          </section>
        )}
      </main>

      {/* イベント削除確認モーダル */}
      {showDeleteModal && (
        <div className={styles.modalOverlay} onClick={() => setShowDeleteModal(false)}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <h2 className={styles.modalTitle}>イベントを削除</h2>
            <p className={styles.modalDesc}>
              <strong>{event.title}</strong> を削除します。
              参加者データ・回答・グループ結果など全データが削除されます。
              この操作は取り消せません。
            </p>
            {deleteError && (
              <p className={styles.modalError}>{deleteError}</p>
            )}
            <div className={styles.modalActions}>
              <button
                className={styles.modalCancelButton}
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
              >
                キャンセル
              </button>
              <button
                className={styles.modalConfirmButton}
                onClick={() => void handleDeleteEvent()}
                disabled={isDeleting}
              >
                {isDeleting ? "削除中..." : "削除する"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* イベント情報編集モーダル（担当アドミンのみ） */}
      {showEditModal && isAssignedAdmin && (
        <EventEditModal
          event={event}
          onClose={() => setShowEditModal(false)}
          onSaved={() => {
            setShowEditModal(false);
            setEditSuccess("イベント情報を更新しました");
            reloadEvent();
          }}
        />
      )}
    </div>
  );
}
