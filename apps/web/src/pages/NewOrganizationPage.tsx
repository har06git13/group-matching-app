import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import LoadingPage from "../components/LoadingPage";
import Header from "../components/Header";
import styles from "./NewOrganizationPage.module.css";

export default function NewOrganizationPage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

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
      const org = await apiClient.createOrganization(trimmed);
      navigate(`/admin/organizations/${org.organizationId}`);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "団体の登録に失敗しました",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  if (authState.status === "loading") {
    return <LoadingPage />;
  }

  return (
    <div className={`${styles.page} bg-texture-admin`}>
      <Header homeHref="/home" onLogout={handleLogout} badge="管理者" />

      <main className={`${styles.main} fade-in-up`}>
        <div className={styles.breadcrumb}>
          <Link to="/home" className={styles.breadcrumbLink}>
            ホーム
          </Link>
          <span className={styles.breadcrumbSep}>/</span>
          <span className={styles.breadcrumbCurrent}>団体を登録する</span>
        </div>

        <div className={styles.card}>
          <img
            src="/assets/decorations/deco_map_pin.png"
            alt=""
            className={styles.cardDeco}
          />
          <h1 className={styles.pageTitle}>団体を登録する</h1>
          <p className={styles.pageDescription}>
            団体を登録すると、イベントの作成・管理ができるようになります。
            登録後、あなたはこの団体のオーナーになります。
          </p>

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
              <Link to="/home" className={styles.cancelButton}>
                キャンセル
              </Link>
              <button
                type="submit"
                className={styles.primaryButton}
                disabled={isSubmitting}
              >
                {isSubmitting ? "登録中..." : "団体を登録する"}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
