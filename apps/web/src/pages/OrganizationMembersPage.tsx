import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import type { OrganizationMemberWithUser, OrganizationRole } from "@mouju/shared";
import styles from "./OrganizationMembersPage.module.css";

const ROLE_LABELS: Record<OrganizationRole, string> = {
  owner: "オーナー",
  admin: "アドミン",
  user: "ユーザー",
};

export default function OrganizationMembersPage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const { organizationId } = useParams<{ organizationId: string }>();
  const [members, setMembers] = useState<OrganizationMemberWithUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState("");

  const myUid = authState.status === "authenticated" ? authState.user.uid : null;

  useEffect(() => {
    if (authState.status !== "authenticated" || !organizationId) return;
    apiClient
      .getOrganizationMembers(organizationId)
      .then(setMembers)
      .catch(() => setFetchError("メンバー一覧の取得に失敗しました"))
      .finally(() => setIsLoading(false));
  }, [authState.status, organizationId]);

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
      setUpdateError(
        error instanceof Error ? error.message : "ロールの変更に失敗しました",
      );
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  if (authState.status === "loading" || isLoading) {
    return (
      <div className={styles.loadingPage}>
        <p className={styles.loadingText}>読み込み中...</p>
      </div>
    );
  }

  if (fetchError) {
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
            to={`/admin/organizations/${organizationId}`}
            className={styles.breadcrumbLink}
          >
            団体詳細
          </Link>
          <span className={styles.breadcrumbSep}>/</span>
          <span className={styles.breadcrumbCurrent}>メンバー管理</span>
        </div>

        <div className={styles.pageHeader}>
          <h1 className={styles.pageTitle}>メンバー管理</h1>
          <p className={styles.pageDescription}>
            メンバーのロールを変更できます。オーナーのロールは変更できません。
          </p>
        </div>

        {updateError && (
          <div className={styles.errorAlert}>
            <p>{updateError}</p>
          </div>
        )}

        <div className={styles.memberList}>
          {members.map((member) => {
            const isMe = member.uid === myUid;
            const isOwner = member.role === "owner";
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
                  {isOwner ? (
                    <span className={`${styles.roleBadge} ${styles.role_owner}`}>
                      {ROLE_LABELS.owner}
                    </span>
                  ) : (
                    <select
                      className={styles.roleSelect}
                      value={member.role}
                      disabled={updatingUid === member.uid}
                      onChange={(e) =>
                        handleRoleChange(member.uid, e.target.value as OrganizationRole)
                      }
                    >
                      <option value="admin">{ROLE_LABELS.admin}</option>
                      <option value="user">{ROLE_LABELS.user}</option>
                    </select>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {members.length === 0 && (
          <div className={styles.emptyCard}>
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
    </div>
  );
}
