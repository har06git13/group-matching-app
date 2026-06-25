import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import type { Organization, OrganizationRole } from "@mouju/shared";
import styles from "./OrganizationDetailPage.module.css";

type OrgWithRole = Organization & { myRole: OrganizationRole };

export default function OrganizationDetailPage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const { organizationId } = useParams<{ organizationId: string }>();
  const [org, setOrg] = useState<OrgWithRole | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authState.status !== "authenticated" || !organizationId) return;
    apiClient
      .getAdminOrganization(organizationId)
      .then(setOrg)
      .catch((err) => {
        if (err instanceof Error && err.message.includes("403")) {
          setError("この団体の管理権限がありません");
        } else {
          setError("団体情報の取得に失敗しました");
        }
      })
      .finally(() => setIsLoading(false));
  }, [authState.status, organizationId]);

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

  if (!org) return null;

  const isOwner = org.myRole === "owner";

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
          <span className={styles.breadcrumbCurrent}>{org.name}</span>
        </div>

        <div className={styles.orgHeader}>
          <div>
            <div className={styles.roleBadgeRow}>
              <h1 className={styles.orgName}>{org.name}</h1>
              <span className={`${styles.roleBadge} ${styles[`role_${org.myRole}`]}`}>
                {org.myRole === "owner" ? "オーナー" : "アドミン"}
              </span>
            </div>
            <p className={styles.orgMeta}>
              作成日: {new Date(org.createdAt).toLocaleDateString("ja-JP")}
            </p>
          </div>

          {isOwner && (
            <div className={styles.orgActions}>
              <Link
                to={`/admin/organizations/${org.organizationId}/edit`}
                className={styles.secondaryButton}
              >
                団体情報を編集
              </Link>
              <Link
                to={`/admin/organizations/${org.organizationId}/members`}
                className={styles.secondaryButton}
              >
                メンバー管理
              </Link>
            </div>
          )}
        </div>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>イベント一覧</h2>
          <div className={styles.emptyCard}>
            <p className={styles.emptyText}>まだイベントがありません</p>
            <p className={styles.emptySubText}>
              イベント作成機能は次のフェーズで実装されます
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
