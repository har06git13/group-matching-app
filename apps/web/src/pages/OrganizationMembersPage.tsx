import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient, RequiresSuccessorError } from "../lib/apiClient";
import type { OrganizationMemberWithUser, OrganizationRole } from "@mouju/shared";
import LoadingPage from "../components/LoadingPage";
import Header from "../components/Header";
import styles from "./OrganizationMembersPage.module.css";

const ROLE_LABELS: Record<OrganizationRole, string> = {
  owner: "オーナー",
  admin: "アドミン",
  user: "ユーザー",
};

const ADD_ADMIN_OUTCOME_MESSAGES: Record<string, string> = {
  added: "アドミンとして追加しました",
  upgraded: "ユーザーをアドミンに昇格しました",
  already_admin: "すでにアドミンとして登録されています",
  already_owner: "オーナーはすでにアドミン権限を持っています",
};

type DowngradeModal = { targetUid: string; displayName: string; assignedEventCount: number };
type DeleteMemberModal = { targetUid: string; displayName: string; assignedEventCount?: number };

export default function OrganizationMembersPage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const { organizationId } = useParams<{ organizationId: string }>();
  const [members, setMembers] = useState<OrganizationMemberWithUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState("");

  // アドミン追加フォーム
  const [addAdminEmail, setAddAdminEmail] = useState("");
  const [isAddingAdmin, setIsAddingAdmin] = useState(false);
  const [addAdminError, setAddAdminError] = useState("");
  const [addAdminSuccess, setAddAdminSuccess] = useState("");

  // 降格確認モーダル
  const [downgradeModal, setDowngradeModal] = useState<DowngradeModal | null>(null);
  const [downgradeSuccessorUid, setDowngradeSuccessorUid] = useState("");
  const [downgradeLoading, setDowngradeLoading] = useState(false);
  const [downgradeError, setDowngradeError] = useState("");

  // メンバー削除モーダル
  const [deleteModal, setDeleteModal] = useState<DeleteMemberModal | null>(null);
  const [deleteSuccessorUid, setDeleteSuccessorUid] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const myUid = authState.status === "authenticated" ? authState.user.uid : null;

  const refreshMembers = () => {
    if (!organizationId) return;
    apiClient
      .getOrganizationMembers(organizationId)
      .then(setMembers)
      .catch(() => setFetchError("メンバー一覧の取得に失敗しました"));
  };

  useEffect(() => {
    if (authState.status !== "authenticated" || !organizationId) return;
    apiClient
      .getOrganizationMembers(organizationId)
      .then(setMembers)
      .catch(() => setFetchError("メンバー一覧の取得に失敗しました"))
      .finally(() => setIsLoading(false));
  }, [authState.status, organizationId]);

  const isOwner = members.some((m) => m.uid === myUid && m.role === "owner");

  const handleRoleChange = async (targetUid: string, newRole: OrganizationRole) => {
    if (!organizationId) return;
    setUpdatingUid(targetUid);
    setUpdateError("");
    try {
      const updated = await apiClient.updateMemberRole(organizationId, targetUid, newRole);
      setMembers((prev) =>
        prev.map((m) =>
          m.uid === targetUid ? { ...m, role: updated.role } : m,
        ),
      );
    } catch (error) {
      if (error instanceof RequiresSuccessorError) {
        const targetMember = members.find((m) => m.uid === targetUid);
        const displayName = targetMember
          ? (targetMember.userNickname ?? targetMember.userDisplayName)
          : targetUid;
        setDowngradeModal({ targetUid, displayName, assignedEventCount: error.assignedEventCount });
        setDowngradeSuccessorUid("");
        setDowngradeError("");
      } else {
        setUpdateError(error instanceof Error ? error.message : "ロールの変更に失敗しました");
      }
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleDowngradeConfirm = async () => {
    if (!organizationId || !downgradeModal) return;
    setDowngradeLoading(true);
    setDowngradeError("");
    try {
      const updated = await apiClient.updateMemberRole(
        organizationId,
        downgradeModal.targetUid,
        "user",
        downgradeSuccessorUid || undefined,
      );
      setMembers((prev) =>
        prev.map((m) => m.uid === downgradeModal.targetUid ? { ...m, role: updated.role } : m),
      );
      setDowngradeModal(null);
    } catch (error) {
      setDowngradeError(error instanceof Error ? error.message : "ロールの変更に失敗しました");
    } finally {
      setDowngradeLoading(false);
    }
  };

  const handleAddAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!organizationId) return;
    const trimmedEmail = addAdminEmail.trim();
    if (!trimmedEmail) {
      setAddAdminError("メールアドレスを入力してください");
      return;
    }

    setIsAddingAdmin(true);
    setAddAdminError("");
    setAddAdminSuccess("");

    try {
      const result = await apiClient.addOrganizationAdmin(organizationId, trimmedEmail);
      setAddAdminSuccess(ADD_ADMIN_OUTCOME_MESSAGES[result.outcome] ?? "処理が完了しました");
      setAddAdminEmail("");
      refreshMembers();
    } catch (error) {
      setAddAdminError(
        error instanceof Error ? error.message : "アドミンの追加に失敗しました",
      );
    } finally {
      setIsAddingAdmin(false);
    }
  };

  const handleDeleteMemberClick = async (targetUid: string) => {
    if (!organizationId) return;
    const targetMember = members.find((m) => m.uid === targetUid);
    if (!targetMember) return;
    const displayName = targetMember.userNickname ?? targetMember.userDisplayName;

    // アドミンの場合、担当イベント数を事前確認するためにサーバー側に任せる
    setDeleteModal({ targetUid, displayName });
    setDeleteSuccessorUid("");
    setDeleteError("");
  };

  const handleDeleteMemberConfirm = async () => {
    if (!organizationId || !deleteModal) return;
    setDeleteLoading(true);
    setDeleteError("");
    try {
      await apiClient.deleteMember(
        organizationId,
        deleteModal.targetUid,
        deleteSuccessorUid || undefined,
      );
      setMembers((prev) => prev.filter((m) => m.uid !== deleteModal.targetUid));
      setDeleteModal(null);
    } catch (error) {
      if (error instanceof RequiresSuccessorError) {
        setDeleteModal((prev) =>
          prev ? { ...prev, assignedEventCount: error.assignedEventCount } : prev,
        );
        setDeleteError(error.message);
      } else {
        setDeleteError(error instanceof Error ? error.message : "メンバーの削除に失敗しました");
      }
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  if (authState.status === "loading" || isLoading) {
    return <LoadingPage />;
  }

  if (fetchError) {
    return (
      <div className={`${styles.page} bg-texture-admin`}>
        <Header homeHref="/admin" onLogout={handleLogout} badge="管理者" />
        <main className={`${styles.main} fade-in-up`}>
          <div className={styles.errorCard}>
            <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorCardDeco} />
            <p className={styles.errorMessage}>{fetchError}</p>
            <Link
              to={`/admin/organizations/${organizationId}`}
              className={styles.secondaryButton}
            >
              団体詳細へ戻る
            </Link>
          </div>
        </main>
      </div>
    );
  }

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
            to={`/admin/organizations/${organizationId}`}
            className={styles.breadcrumbLink}
          >
            団体詳細
          </Link>
          <span className={styles.breadcrumbSep}>/</span>
          <span className={styles.breadcrumbCurrent}>メンバー管理</span>
        </div>

        <div className={styles.pageHeader}>
          <img
            src="/assets/decorations/deco_2men.png"
            alt=""
            className={styles.pageHeaderDeco}
          />
          <h1 className={styles.pageTitle}>メンバー管理</h1>
          <p className={styles.pageDescription}>
            メンバーのロールを変更できます。オーナーのロールは変更できません。
          </p>
        </div>

        {/* アドミン追加フォーム（owner のみ表示） */}
        {isOwner && (
          <div className={styles.addAdminCard}>
            <h2 className={styles.addAdminTitle}>アドミンを追加する</h2>
            <p className={styles.addAdminDescription}>
              追加したいユーザーのメールアドレスを入力してください。
              対象者が一度ログインしていることが必要です。
              アドミンはイベント参加なしで管理者画面を利用できます。
            </p>
            <form onSubmit={handleAddAdmin} className={styles.addAdminForm}>
              <div className={styles.addAdminInputGroup}>
                <input
                  type="email"
                  value={addAdminEmail}
                  onChange={(e) => {
                    setAddAdminEmail(e.target.value);
                    setAddAdminError("");
                    setAddAdminSuccess("");
                  }}
                  placeholder="例: example@gmail.com"
                  className={styles.addAdminInput}
                  disabled={isAddingAdmin}
                />
                <button
                  type="submit"
                  className={styles.addAdminButton}
                  disabled={isAddingAdmin}
                >
                  {isAddingAdmin ? "追加中..." : "アドミンに追加"}
                </button>
              </div>
              {addAdminError && (
                <p className={styles.addAdminError}>{addAdminError}</p>
              )}
              {addAdminSuccess && (
                <p className={styles.addAdminSuccess}>{addAdminSuccess}</p>
              )}
            </form>
          </div>
        )}

        {updateError && (
          <div className={styles.errorAlert}>
            <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorAlertIcon} />
            <p>{updateError}</p>
          </div>
        )}

        <div className={styles.memberList}>
          {members.map((member) => {
            const isMe = member.uid === myUid;
            const isMemberOwner = member.role === "owner";
            const displayName = member.userNickname ?? member.userDisplayName;

            return (
              <div key={member.uid} className={styles.memberCard}>
                <div className={styles.memberInfo}>
                  <div className={styles.memberNameRow}>
                    <span className={styles.memberNumber}>{member.memberNumber}</span>
                    <span className={styles.memberName}>{displayName}</span>
                    {isMe && <span className={styles.meBadge}>自分</span>}
                  </div>
                  <span className={styles.memberEmail}>{member.userEmail}</span>
                </div>

                <div className={styles.memberRole}>
                  {isMemberOwner ? (
                    <span className={`${styles.roleBadge} ${styles.role_owner}`}>
                      {ROLE_LABELS.owner}
                    </span>
                  ) : (
                    <div className={styles.memberActions}>
                      <select
                        className={styles.roleSelect}
                        value={member.role}
                        disabled={updatingUid === member.uid}
                        onChange={(e) => void handleRoleChange(member.uid, e.target.value as OrganizationRole)}
                      >
                        <option value="admin">{ROLE_LABELS.admin}</option>
                        <option value="user">{ROLE_LABELS.user}</option>
                      </select>
                      {isOwner && !isMe && (
                        <button
                          className={styles.deleteMemberButton}
                          onClick={() => void handleDeleteMemberClick(member.uid)}
                          disabled={updatingUid === member.uid}
                          title="メンバーを削除"
                        >
                          削除
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {members.length === 0 && (
          <div className={styles.emptyCard}>
            <img src="/assets/decorations/deco_2men.png" alt="" className={styles.emptyCardDeco} />
            <p className={styles.emptyText}>メンバーがいません</p>
          </div>
        )}

        <div className={styles.backLink}>
          <Link
            to={`/admin/organizations/${organizationId}`}
            className={styles.secondaryButton}
          >
            団体詳細へ戻る
          </Link>
        </div>
      </main>

      {/* メンバー削除確認モーダル */}
      {deleteModal && (
        <div className={styles.modalOverlay} onClick={() => setDeleteModal(null)}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <h2 className={styles.modalTitle}>メンバーを削除</h2>
            <p className={styles.modalDesc}>
              <strong>{deleteModal.displayName}</strong> をこの団体から削除します。
              この操作は取り消せません。
            </p>

            {deleteModal.assignedEventCount !== undefined && deleteModal.assignedEventCount > 0 && (
              <div className={styles.successorField}>
                <p className={styles.modalDesc}>
                  このメンバーは {deleteModal.assignedEventCount} 件のイベントを担当しています。
                  削除前に引き継ぎ先を選択してください。
                </p>
                <label className={styles.successorLabel} htmlFor="delete-successor-select">
                  引き継ぎ先（必須）
                </label>
                <select
                  id="delete-successor-select"
                  className={styles.successorSelect}
                  value={deleteSuccessorUid}
                  onChange={(e) => setDeleteSuccessorUid(e.target.value)}
                  disabled={deleteLoading}
                >
                  <option value="">選択してください</option>
                  {members
                    .filter((m) => m.uid !== deleteModal.targetUid && (m.role === "admin" || m.role === "owner"))
                    .map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {m.userNickname ?? m.userDisplayName}（{ROLE_LABELS[m.role]}）
                      </option>
                    ))}
                </select>
              </div>
            )}

            {deleteError && (
              <p className={styles.downgradeError}>{deleteError}</p>
            )}

            <div className={styles.modalActions}>
              <button
                className={styles.modalCancelButton}
                onClick={() => setDeleteModal(null)}
                disabled={deleteLoading}
              >
                キャンセル
              </button>
              <button
                className={styles.modalConfirmButton}
                onClick={() => void handleDeleteMemberConfirm()}
                disabled={
                  deleteLoading ||
                  (deleteModal.assignedEventCount !== undefined &&
                    deleteModal.assignedEventCount > 0 &&
                    !deleteSuccessorUid)
                }
              >
                {deleteLoading ? "削除中..." : "削除する"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 降格確認モーダル */}
      {downgradeModal && (
        <div className={styles.modalOverlay} onClick={() => setDowngradeModal(null)}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <h2 className={styles.modalTitle}>アドミンをユーザーに降格</h2>
            <p className={styles.modalDesc}>
              <strong>{downgradeModal.displayName}</strong> は{downgradeModal.assignedEventCount}件のイベントを担当しています。
              担当イベントを引き継ぐメンバーを選択してください。
            </p>

            <div className={styles.successorField}>
              <label className={styles.successorLabel} htmlFor="successor-select">
                引き継ぎ先（必須）
              </label>
              <select
                id="successor-select"
                className={styles.successorSelect}
                value={downgradeSuccessorUid}
                onChange={(e) => setDowngradeSuccessorUid(e.target.value)}
                disabled={downgradeLoading}
              >
                <option value="">選択してください</option>
                {members
                  .filter((m) => m.uid !== downgradeModal.targetUid && (m.role === "admin" || m.role === "owner"))
                  .map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.userNickname ?? m.userDisplayName}（{ROLE_LABELS[m.role]}）
                    </option>
                  ))}
              </select>
            </div>

            {downgradeError && (
              <p className={styles.downgradeError}>{downgradeError}</p>
            )}

            <div className={styles.modalActions}>
              <button
                className={styles.modalCancelButton}
                onClick={() => setDowngradeModal(null)}
                disabled={downgradeLoading}
              >
                キャンセル
              </button>
              <button
                className={styles.modalConfirmButton}
                onClick={() => void handleDowngradeConfirm()}
                disabled={downgradeLoading || !downgradeSuccessorUid}
              >
                {downgradeLoading ? "処理中..." : "降格する"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
