import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import type { Organization } from "@mouju/shared";
import styles from "./AdminTopPage.module.css";

export default function AdminTopPage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authState.status !== "authenticated") return;
    apiClient
      .getAdminOrganizations()
      .then(setOrganizations)
      .catch(() => setError("団体一覧の取得に失敗しました"))
      .finally(() => setIsLoading(false));
  }, [authState.status]);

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

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link to="/home" className={styles.logo}>
          もうじゅうがりAIこうよ
        </Link>
        <div className={styles.headerRight}>
          <button className={styles.logoutButton} onClick={handleLogout}>
            ログアウト
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.pageHeader}>
          <div>
            <h1 className={styles.pageTitle}>管理者画面</h1>
            <p className={styles.pageDescription}>管理している団体の一覧です</p>
          </div>
          <Link to="/organizations/new" className={styles.primaryButton}>
            団体を登録する
          </Link>
        </div>

        {error && (
          <div className={styles.errorAlert}>
            <p>{error}</p>
          </div>
        )}

        {!error && organizations.length === 0 && (
          <div className={styles.emptyCard}>
            <p className={styles.emptyTitle}>まだ管理している団体がありません</p>
            <p className={styles.emptyDescription}>
              団体を登録すると、イベントの作成・管理ができるようになります。
            </p>
            <Link to="/organizations/new" className={styles.primaryButton}>
              団体を登録する
            </Link>
          </div>
        )}

        {organizations.length > 0 && (
          <div className={styles.orgList}>
            {organizations.map((org) => (
              <div key={org.organizationId} className={styles.orgCard}>
                <div className={styles.orgCardInner}>
                  <div>
                    <h2 className={styles.orgName}>{org.name}</h2>
                    <p className={styles.orgMeta}>
                      作成日: {new Date(org.createdAt).toLocaleDateString("ja-JP")}
                    </p>
                  </div>
                  <Link
                    to={`/admin/organizations/${org.organizationId}`}
                    className={styles.secondaryButton}
                  >
                    詳細を見る
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
