import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import LoadingPage from "../components/LoadingPage";
import Header from "../components/Header";
import styles from "./OrganizationEditPage.module.css";

export default function OrganizationEditPage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const { organizationId } = useParams<{ organizationId: string }>();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    if (authState.status !== "authenticated" || !organizationId) return;
    apiClient
      .getAdminOrganization(organizationId)
      .then((org) => {
        if (org.myRole !== "owner") {
          setFetchError("団体情報の編集はオーナーのみ可能です");
          return;
        }
        setName(org.name);
      })
      .catch(() => setFetchError("団体情報の取得に失敗しました"))
      .finally(() => setIsLoading(false));
  }, [authState.status, organizationId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("団体名を入力してください");
      return;
    }
    if (trimmed.length > 100) {
      setNameError("団体名は100文字以内で入力してください");
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");
    try {
      await apiClient.updateOrganization(organizationId!, trimmed);
      navigate(`/admin/organizations/${organizationId}`);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "団体情報の更新に失敗しました",
      );
    } finally {
      setIsSubmitting(false);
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
          <span className={styles.breadcrumbCurrent}>団体情報を編集</span>
        </div>

        <div className={styles.card}>
          <img
            src="/assets/decorations/deco_clipboead.png"
            alt=""
            className={styles.cardDeco}
          />
          <h1 className={styles.pageTitle}>団体情報を編集する</h1>

          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.inputGroup}>
              <label htmlFor="name" className={styles.inputLabel}>
                団体名 <span className={styles.required}>*</span>
              </label>
              <input
                id="name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameError("");
                }}
                placeholder="例: ○○大学サークル、△△研究室"
                className={styles.input}
                maxLength={100}
              />
              {nameError && <p className={styles.inputError}>{nameError}</p>}
              <p className={styles.inputHint}>{name.length}/100文字</p>
            </div>

            {submitError && (
              <div className={styles.errorAlert}>
                <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorAlertIcon} />
                <p>{submitError}</p>
              </div>
            )}

            <div className={styles.formActions}>
              <Link
                to={`/admin/organizations/${organizationId}`}
                className={styles.cancelButton}
              >
                キャンセル
              </Link>
              <button
                type="submit"
                className={styles.primaryButton}
                disabled={isSubmitting}
              >
                {isSubmitting ? "保存中..." : "変更を保存する"}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
