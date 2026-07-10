import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import type { Organization, OrganizationRole, Event } from "@mouju/shared";
import LoadingPage from "../components/LoadingPage";
import Header from "../components/Header";
import styles from "./OrganizationDetailPage.module.css";

type OrgWithRole = Organization & { myRole: OrganizationRole };

const EVENT_STATUS_LABELS: Record<string, string> = {
  draft: "準備中",
  setup_approved: "設定承認済み",
  collecting_answers: "回答受付中",
  ready_to_generate: "グループ生成可能",
  group_generated: "グループ案あり",
  confirmed: "確定済み",
  published: "公開中",
};

export default function OrganizationDetailPage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const { organizationId } = useParams<{ organizationId: string }>();
  const [org, setOrg] = useState<OrgWithRole | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authState.status !== "authenticated" || !organizationId) return;
    Promise.all([
      apiClient.getAdminOrganization(organizationId),
      apiClient.getAdminOrgEvents(organizationId),
    ])
      .then(([orgData, eventsData]) => {
        setOrg(orgData);
        setEvents(eventsData);
      })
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

  if (!org) return null;

  const isOwner = org.myRole === "owner";

  return (
    <div className={`${styles.page} bg-texture-admin`}>
      <Header homeHref="/home" onLogout={handleLogout} badge="管理者" />

      <main className={`${styles.main} fade-in-up`}>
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
              <img src="/assets/decorations/deco_3cs.png" alt="" className={styles.orgNameDeco} />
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
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>イベント一覧</h2>
            <Link
              to={`/admin/organizations/${org.organizationId}/events/new`}
              className={styles.createButton}
            >
              + イベントを作成
            </Link>
          </div>

          {events.length === 0 ? (
            <div className={styles.emptyCard}>
              <img src="/assets/decorations/deco_flag.png" alt="" className={styles.emptyCardDeco} />
              <p className={styles.emptyText}>まだイベントがありません</p>
              <p className={styles.emptySubText}>
                「イベントを作成」からはじめましょう
              </p>
            </div>
          ) : (
            <div className={styles.eventList}>
              {events.map((ev) => (
                <Link
                  key={ev.eventId}
                  to={`/admin/events/${ev.eventId}`}
                  className={`${styles.eventCard} hover-lift`}
                >
                  <div className={styles.eventCardMain}>
                    <span className={styles.eventTitle}>{ev.title}</span>
                    <span
                      className={`${styles.eventStatusBadge} ${styles[`evStatus_${ev.status}`] ?? ""}`}
                    >
                      {EVENT_STATUS_LABELS[ev.status] ?? ev.status}
                    </span>
                  </div>
                  <p className={styles.eventMeta}>
                    作成日: {new Date(ev.createdAt).toLocaleDateString("ja-JP")}
                    　　ID: {ev.eventId}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
