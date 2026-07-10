import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import type { Organization } from "@mouju/shared";
import LoadingPage from "../components/LoadingPage";
import Header from "../components/Header";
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
      .then((orgs) => {
        setOrganizations(orgs);
      })
      .catch(() => setError("団体一覧の取得に失敗しました"))
      .finally(() => setIsLoading(false));
  }, [authState.status]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  if (authState.status === "loading" || isLoading) {
    return <LoadingPage />;
  }

  return (
    <div className={`${styles.page} bg-texture-admin`}>
      <Header homeHref="/home" onLogout={handleLogout} badge="管理者" />

      <main className={`${styles.main} fade-in-up`}>
        <div className={styles.pageHeader}>
          <div>
            <div className={styles.pageTitleRow}>
              <img src="/assets/icons/icon_dashboard.svg" alt="" className={styles.pageTitleIcon} />
              <h1 className={styles.pageTitle}>管理者画面</h1>
              <img src="/assets/decorations/deco_graph.png" alt="" className={styles.pageTitleDeco} />
            </div>
            <p className={styles.pageDescription}>管理している団体の一覧です</p>
          </div>
          <Link to="/organizations/new" className={styles.primaryButton}>
            団体を登録する
          </Link>
        </div>

        {error && (
          <div className={styles.errorAlert}>
            <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorAlertIcon} />
            <p>{error}</p>
          </div>
        )}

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
      </main>
    </div>
  );
}
