import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import { formatNameWithId } from "../lib/display";
import type { GroupResult, Event, OrganizationRole } from "@mouju/shared";
import LoadingPage from "../components/LoadingPage";
import Header from "../components/Header";
import styles from "./AdminEventGroupsPage.module.css";

type MemberInfo = { memberNumber: string; name: string };

// グループメンバーのUIDを、全グループで統一された決定的な順序に並べる。
// 優先順位: 1. memberNumber → 2. 名前 → 3. uid。
// participantMap に情報が無いメンバー（退会・欠損など）は末尾へ回す。
// グループの所属自体は変更せず、表示順のみを安定させる。
function sortMemberUids(uids: string[], map: Map<string, MemberInfo>): string[] {
  return [...uids].sort((a, b) => {
    const ia = map.get(a);
    const ib = map.get(b);
    if (ia && ib) {
      const byNumber = ia.memberNumber.localeCompare(ib.memberNumber, "ja");
      if (byNumber !== 0) return byNumber;
      const byName = ia.name.localeCompare(ib.name, "ja");
      if (byName !== 0) return byName;
      return a.localeCompare(b);
    }
    if (ia && !ib) return -1;
    if (!ia && ib) return 1;
    return a.localeCompare(b);
  });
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

const GROUP_RESULT_STATUS_LABELS: Record<string, string> = {
  draft: "案（未確定）",
  confirmed: "確定済み",
  published: "公開中",
  discarded: "破棄済み",
};

export default function AdminEventGroupsPage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const { eventId } = useParams<{ eventId: string }>();

  const [event, setEvent] = useState<(Event & { myRole: OrganizationRole }) | null>(null);
  const myUid = authState.status === "authenticated" ? authState.user.uid : null;
  const [groupResults, setGroupResults] = useState<GroupResult[]>([]);
  const [participantMap, setParticipantMap] = useState<Map<string, { memberNumber: string; name: string }>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isActioning, setIsActioning] = useState(false);
  const [error, setError] = useState("");
  const [generateError, setGenerateError] = useState("");
  const [generateSuccess, setGenerateSuccess] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  const fetchData = async () => {
    if (!eventId) return;
    try {
      const [{ groupResults: results, event: ev }, parts] = await Promise.all([
        apiClient.getAdminGroups(eventId),
        apiClient.getEventParticipants(eventId),
      ]);
      setGroupResults(results);
      setEvent(ev);
      setParticipantMap(
        new Map(
          parts.map((p) => [
            p.uid,
            { memberNumber: p.memberNumber, name: p.userNickname ?? p.userDisplayName },
          ]),
        ),
      );
    } catch (err) {
      if (err instanceof Error && err.message.includes("403")) {
        setError("このイベントの管理権限がありません");
      } else if (err instanceof Error && err.message.includes("404")) {
        setError("イベントが見つかりませんでした");
      } else {
        setError("データの取得に失敗しました");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (authState.status !== "authenticated" || !eventId) return;
    void fetchData();
  }, [authState.status, eventId]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  const handleConfirm = async (groupResultId: string) => {
    if (!eventId || !event) return;
    setIsActioning(true);
    setActionError("");
    setActionSuccess("");
    try {
      await apiClient.confirmGroup(eventId, groupResultId);
      setActionSuccess("グループ案を確定しました");
      const { groupResults: results, event: ev } = await apiClient.getAdminGroups(eventId);
      setGroupResults(results);
      setEvent(ev);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "確定に失敗しました");
    } finally {
      setIsActioning(false);
    }
  };

  const handlePublish = async (groupResultId: string) => {
    if (!eventId || !event) return;
    setIsActioning(true);
    setActionError("");
    setActionSuccess("");
    try {
      await apiClient.publishGroup(eventId, groupResultId);
      setActionSuccess("グループ結果を公開しました");
      const { groupResults: results, event: ev } = await apiClient.getAdminGroups(eventId);
      setGroupResults(results);
      setEvent(ev);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "公開に失敗しました");
    } finally {
      setIsActioning(false);
    }
  };

  const handleUnpublish = async (groupResultId: string) => {
    if (!eventId || !event) return;
    setIsActioning(true);
    setActionError("");
    setActionSuccess("");
    try {
      await apiClient.unpublishGroup(eventId, groupResultId);
      setActionSuccess("公開を取り消しました");
      const { groupResults: results, event: ev } = await apiClient.getAdminGroups(eventId);
      setGroupResults(results);
      setEvent(ev);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "公開取り消しに失敗しました");
    } finally {
      setIsActioning(false);
    }
  };

  const handleGenerate = async () => {
    if (!eventId || !event) return;
    setIsGenerating(true);
    setGenerateError("");
    setGenerateSuccess("");

    try {
      const { groupResult } = await apiClient.generateGroups(eventId);
      setGenerateSuccess(`グループ案を生成しました（第${groupResult.generationNo}案）`);
      // データ再取得
      const { groupResults: results, event: ev } = await apiClient.getAdminGroups(eventId);
      setGroupResults(results);
      setEvent(ev);
    } catch (err) {
      setGenerateError(
        err instanceof Error ? err.message : "グループ生成に失敗しました。しばらく待ってから再試行してください。",
      );
    } finally {
      setIsGenerating(false);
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
            <img
              src="/assets/characters/character_kumamaru_warning.png"
              alt="クママル"
              className={styles.errorCardDeco}
            />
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
  const remainingGenerations = event.maxGenerationCount - event.currentGenerationCount;
  const canGenerate = event.status !== "published" && remainingGenerations > 0;

  const isAssignedAdmin = myUid !== null && event.assignedAdminUid === myUid;
  const canOperate = isAssignedAdmin;

  const draftResults = groupResults.filter((r) => r.status === "draft");
  const latestDraft = draftResults.length > 0 ? draftResults[draftResults.length - 1] : null;
  const confirmedResult = groupResults.find((r) => r.status === "confirmed");
  const publishedResult = groupResults.find((r) => r.status === "published");
  const pastResults = groupResults.filter((r) => r.status !== "draft" && r.status !== "confirmed" && r.status !== "published");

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
          <Link to={`/admin/events/${event.eventId}`} className={styles.breadcrumbLink}>
            {event.title}
          </Link>
          <span className={styles.breadcrumbSep}>/</span>
          <span className={styles.breadcrumbCurrent}>グループ生成</span>
        </div>

        <div className={styles.pageHeader}>
          <div>
            <h1 className={styles.pageTitle}>グループ案管理</h1>
            <p className={styles.pageSubtitle}>{event.title}</p>
          </div>
          <div className={styles.pageHeaderRight}>
            {!canOperate && (
              <span className={styles.viewOnlyBadge}>閲覧専用</span>
            )}
            <span className={styles.statusBadge}>{statusLabel}</span>
          </div>
        </div>

        {/* グループ人数設定の変更が既存グループに未反映の場合の再生成案内 */}
        {event.groupingNeedsRegeneration && (
          <div className={styles.regenNotice}>
            <img src="/assets/decorations/deco_caution.png" alt="" className={styles.regenNoticeIcon} />
            <div>
              <p className={styles.regenNoticeTitle}>グループの再生成が必要です</p>
              <p className={styles.regenNoticeText}>
                グループ設定を変更したため、現在のグループ案・結果には新しい人数設定が反映されていません。新しい設定を反映するには、以下からグループを再生成してください。
              </p>
            </div>
          </div>
        )}

        {/* 生成アクション */}
        <div className={styles.generateSection}>
          <div className={styles.generateInfo}>
            <img src="/assets/decorations/deco_board.png" alt="" className={styles.generateDeco} />
            <div>
              <p className={styles.generateLabel}>グループ生成回数</p>
              <p className={styles.generateCount}>
                {event.currentGenerationCount} / {event.maxGenerationCount}
              </p>
              {remainingGenerations > 0 && (
                <p className={styles.generateRemaining}>あと{remainingGenerations}回生成できます</p>
              )}
              {remainingGenerations === 0 && (
                <p className={styles.generateLimitReached}>生成回数の上限に達しました</p>
              )}
              {event.status === "published" && (
                <p className={styles.generateDisabledNote}>
                  公開中は再生成できません。公開取り消し後に行ってください。
                </p>
              )}
            </div>
          </div>

          {canOperate ? (
            <button
              className={`${styles.generateButton} hover-lift`}
              onClick={handleGenerate}
              disabled={!canGenerate || isGenerating}
            >
              {isGenerating ? "生成中..." : latestDraft ? "グループ案を再生成する" : "グループ案を生成する"}
            </button>
          ) : (
            <p className={styles.viewOnlyNote}>グループ生成は担当アドミンのみ操作できます</p>
          )}

          {isGenerating && (
            <div className={styles.waitRow}>
              <img
                src="/assets/characters/character_taiga_loading.png"
                alt="タイガ副隊長"
                className={styles.waitCharacter}
              />
              <p className={styles.aiWaitNote}>
                <img
                  src="/assets/icons/icon_paw_loading.svg"
                  alt=""
                  className={`${styles.waitIcon} ${styles.spinIcon}`}
                />
                もうじゅうたちが作戦案を考え中です…AIがグループを考えています。30秒〜1分程度かかる場合があります。しばらくお待ちください。
              </p>
            </div>
          )}
          {generateError && (
            <>
              <p className={styles.generateError}>
                <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorIcon} />
                {generateError}
              </p>
              <p className={styles.retryHint}>上のボタンから再度お試しください。</p>
            </>
          )}
          {generateSuccess && <p className={styles.generateSuccess}>{generateSuccess}</p>}

          <p className={styles.generateNote}>
            AIが参加者の回答を分析し、グループ分け基準をもとにグループ案を提案します。
            未分析の回答がある場合は、生成前に自動で分析します。
          </p>
        </div>

        {/* 最新のグループ案 */}
        {latestDraft && (
          <section className={styles.section}>
            <div className={styles.resultIntro}>
              <img
                src="/assets/characters/character_group_result.png"
                alt="レオ隊長、タイガ副隊長、ルルフ"
                className={styles.resultIntroDeco}
              />
              <div>
                <p className={styles.resultIntroKicker}>グループ案ができました</p>
                <p className={styles.resultIntroDesc}>
                  参加者の回答をもとに、話しやすさを意識したチーム編成案を作成しました。
                </p>
              </div>
            </div>

            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                最新のグループ案（第{latestDraft.generationNo}案）
              </h2>
              <span className={styles.draftBadge}>
                {GROUP_RESULT_STATUS_LABELS[latestDraft.status]}
              </span>
            </div>

            {latestDraft.overallComment && (
              <div className={styles.commentCard}>
                <p className={styles.commentLabel}>AIからのコメント</p>
                <p className={styles.commentText}>{latestDraft.overallComment}</p>
              </div>
            )}

            {latestDraft.warnings.length > 0 && (
              <div className={styles.warningsCard}>
                <p className={styles.warningsLabel}>注意事項</p>
                <ul className={styles.warningsList}>
                  {latestDraft.warnings.map((w, i) => (
                    <li key={i} className={styles.warningItem}>
                      {w}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className={styles.groupsGrid}>
              {latestDraft.groups.map((group) => (
                <div key={group.groupId} className={styles.groupCard}>
                  <div className={styles.groupCardHeader}>
                    <div className={styles.groupNameRow}>
                      <img src="/assets/icons/icon_team_badge.svg" alt="" className={styles.groupNameIcon} />
                      <h3 className={styles.groupName}>{group.groupName}</h3>
                    </div>
                    <span className={styles.groupMemberCount}>{group.members.length}人</span>
                  </div>

                  <div className={styles.groupSection}>
                    <p className={styles.groupSectionLabel}>メンバー（{group.members.length}人）</p>
                    <div className={styles.memberList}>
                      {sortMemberUids(group.members, participantMap).map((uid) => {
                        const info = participantMap.get(uid);
                        return (
                          <span key={uid} className={styles.memberTag}>
                            {info ? formatNameWithId(info.name, info.memberNumber) : uid.slice(0, 8) + "…"}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {group.participantSummary && (
                    <div className={styles.groupSection}>
                      <p className={styles.groupSectionLabel}>参加者向け紹介</p>
                      <p className={styles.groupSectionText}>{group.participantSummary}</p>
                    </div>
                  )}

                  {group.conversationStarters.length > 0 && (
                    <div className={styles.groupSection}>
                      <p className={styles.groupSectionLabel}>
                        <img src="/assets/icons/icon_sparkle_message.svg" alt="" className={styles.sectionLabelIcon} />
                        会話のきっかけ
                      </p>
                      <ul className={styles.startersList}>
                        {group.conversationStarters.map((s, i) => (
                          <li key={i} className={styles.starterItem}>
                            {s}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {group.adminReason && (
                    <div className={styles.groupSection}>
                      <p className={styles.groupSectionLabel}>管理者向け：構成理由</p>
                      <p className={styles.groupAdminNote}>{group.adminReason}</p>
                    </div>
                  )}

                  {group.adminNotes.length > 0 && (
                    <div className={styles.groupSection}>
                      <p className={styles.groupSectionLabel}>管理者向け：注意点</p>
                      <ul className={styles.adminNotesList}>
                        {group.adminNotes.map((n, i) => (
                          <li key={i} className={styles.adminNoteItem}>
                            {n}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className={styles.actionArea}>
              {actionError && (
                <p className={styles.actionError}>
                  <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorIcon} />
                  {actionError}
                </p>
              )}
              {actionSuccess && <p className={styles.actionSuccess}>{actionSuccess}</p>}
              {canOperate ? (
                <>
                  <div className={styles.actionButtons}>
                    <button
                      className={`${styles.confirmButton} hover-lift`}
                      onClick={() => handleConfirm(latestDraft.groupResultId)}
                      disabled={isActioning}
                    >
                      {isActioning ? "処理中..." : "このグループ案を確定する"}
                    </button>
                  </div>
                  <p className={styles.actionNote}>
                    確定後に公開ボタンが表示されます。公開すると参加者が結果を確認できます。
                  </p>
                </>
              ) : (
                <p className={styles.viewOnlyNote}>確定・公開は担当アドミンのみ操作できます</p>
              )}
            </div>
          </section>
        )}

        {/* 確定済みグループ案（公開前） */}
        {confirmedResult && (
          <section className={styles.section}>
            <div className={styles.resultIntro}>
              <img
                src="/assets/characters/character_wanick_confirm.png"
                alt="ワニック"
                className={styles.resultIntroDeco}
              />
              <div>
                <p className={styles.resultIntroKicker}>公開前の最終確認</p>
                <p className={styles.resultIntroDesc}>
                  内容をご確認のうえ、問題なければ参加者へ公開してください。
                </p>
              </div>
            </div>

            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                確定済みのグループ案（第{confirmedResult.generationNo}案）
              </h2>
              <span className={styles.confirmedBadge}>
                {GROUP_RESULT_STATUS_LABELS[confirmedResult.status]}
              </span>
            </div>

            {confirmedResult.overallComment && (
              <div className={styles.commentCard}>
                <p className={styles.commentLabel}>AIからのコメント</p>
                <p className={styles.commentText}>{confirmedResult.overallComment}</p>
              </div>
            )}

            <div className={styles.groupsGrid}>
              {confirmedResult.groups.map((group) => (
                <div key={group.groupId} className={styles.groupCard}>
                  <div className={styles.groupCardHeader}>
                    <div className={styles.groupNameRow}>
                      <img src="/assets/icons/icon_team_badge.svg" alt="" className={styles.groupNameIcon} />
                      <h3 className={styles.groupName}>{group.groupName}</h3>
                    </div>
                    <span className={styles.groupMemberCount}>{group.members.length}人</span>
                  </div>
                  {group.participantSummary && (
                    <div className={styles.groupSection}>
                      <p className={styles.groupSectionLabel}>参加者向け紹介</p>
                      <p className={styles.groupSectionText}>{group.participantSummary}</p>
                    </div>
                  )}
                  {group.conversationStarters.length > 0 && (
                    <div className={styles.groupSection}>
                      <p className={styles.groupSectionLabel}>
                        <img src="/assets/icons/icon_sparkle_message.svg" alt="" className={styles.sectionLabelIcon} />
                        会話のきっかけ
                      </p>
                      <ul className={styles.startersList}>
                        {group.conversationStarters.map((s, i) => (
                          <li key={i} className={styles.starterItem}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className={styles.actionArea}>
              {actionError && (
                <p className={styles.actionError}>
                  <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorIcon} />
                  {actionError}
                </p>
              )}
              {actionSuccess && <p className={styles.actionSuccess}>{actionSuccess}</p>}
              {canOperate ? (
                <>
                  <div className={styles.actionButtons}>
                    <button
                      className={`${styles.publishButton} hover-lift`}
                      onClick={() => handlePublish(confirmedResult.groupResultId)}
                      disabled={isActioning}
                    >
                      <img src="/assets/decorations/deco_megaphone.png" alt="" className={styles.publishButtonIcon} />
                      {isActioning ? "処理中..." : "参加者に結果を公開する"}
                    </button>
                  </div>
                  <p className={styles.actionNote}>
                    公開すると参加者が自分のグループと会話のきっかけを確認できます。公開後も取り消しができます。
                  </p>
                </>
              ) : (
                <p className={styles.viewOnlyNote}>公開は担当アドミンのみ操作できます</p>
              )}
            </div>
          </section>
        )}

        {/* 公開中グループ案 */}
        {publishedResult && (
          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                公開中のグループ結果（第{publishedResult.generationNo}案）
              </h2>
              <span className={styles.publishedBadge}>
                {GROUP_RESULT_STATUS_LABELS[publishedResult.status]}
              </span>
            </div>

            {publishedResult.overallComment && (
              <div className={styles.commentCard}>
                <p className={styles.commentLabel}>AIからのコメント</p>
                <p className={styles.commentText}>{publishedResult.overallComment}</p>
              </div>
            )}

            <div className={styles.groupsGrid}>
              {publishedResult.groups.map((group) => (
                <div key={group.groupId} className={styles.groupCard}>
                  <div className={styles.groupCardHeader}>
                    <div className={styles.groupNameRow}>
                      <img src="/assets/icons/icon_team_badge.svg" alt="" className={styles.groupNameIcon} />
                      <h3 className={styles.groupName}>{group.groupName}</h3>
                    </div>
                    <span className={styles.groupMemberCount}>{group.members.length}人</span>
                  </div>
                  {group.participantSummary && (
                    <div className={styles.groupSection}>
                      <p className={styles.groupSectionLabel}>参加者向け紹介</p>
                      <p className={styles.groupSectionText}>{group.participantSummary}</p>
                    </div>
                  )}
                  {group.conversationStarters.length > 0 && (
                    <div className={styles.groupSection}>
                      <p className={styles.groupSectionLabel}>
                        <img src="/assets/icons/icon_sparkle_message.svg" alt="" className={styles.sectionLabelIcon} />
                        会話のきっかけ
                      </p>
                      <ul className={styles.startersList}>
                        {group.conversationStarters.map((s, i) => (
                          <li key={i} className={styles.starterItem}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className={styles.actionArea}>
              {actionError && (
                <p className={styles.actionError}>
                  <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorIcon} />
                  {actionError}
                </p>
              )}
              {actionSuccess && <p className={styles.actionSuccess}>{actionSuccess}</p>}
              {canOperate ? (
                <>
                  <div className={styles.actionButtons}>
                    <button
                      className={styles.unpublishButton}
                      onClick={() => handleUnpublish(publishedResult.groupResultId)}
                      disabled={isActioning}
                    >
                      {isActioning ? "処理中..." : "公開を取り消す"}
                    </button>
                  </div>
                  <p className={styles.actionNote}>
                    公開を取り消すと参加者画面で結果が非表示になります。再生成して別の案を公開することもできます。
                  </p>
                </>
              ) : (
                <p className={styles.viewOnlyNote}>公開取り消しは担当アドミンのみ操作できます</p>
              )}
            </div>
          </section>
        )}

        {groupResults.length === 0 && (
          <div className={styles.emptyState}>
            <img
              src="/assets/characters/character_kumamaru_empty_error.png"
              alt="クママル"
              className={styles.emptyStateDeco}
            />
            <p className={styles.emptyTitle}>まだグループ案がありません</p>
            <p className={styles.emptyDesc}>
              上の「グループ案を生成する」ボタンから、AIとの作戦会議を始めましょう。
            </p>
          </div>
        )}

        {/* 破棄済み案の履歴 */}
        {pastResults.filter((r) => r.status === "discarded").length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>過去のグループ案（破棄済み）</h2>
            {pastResults
              .filter((r) => r.status === "discarded")
              .map((result) => (
                <div key={result.groupResultId} className={styles.pastResultCard}>
                  <div className={styles.pastResultHeader}>
                    <span className={styles.pastResultTitle}>
                      第{result.generationNo}案
                    </span>
                    <span
                      className={
                        result.status === "published"
                          ? styles.publishedBadge
                          : styles.confirmedBadge
                      }
                    >
                      {GROUP_RESULT_STATUS_LABELS[result.status]}
                    </span>
                    <span className={styles.pastResultDate}>
                      {new Date(result.createdAt).toLocaleDateString("ja-JP")}
                    </span>
                  </div>
                  <p className={styles.pastResultComment}>{result.overallComment}</p>
                  <p className={styles.pastResultGroupCount}>
                    {result.groups.length}グループ /{" "}
                    {result.groups.reduce((sum, g) => sum + g.members.length, 0)}人
                  </p>
                </div>
              ))}
          </section>
        )}
      </main>
    </div>
  );
}
