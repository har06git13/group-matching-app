import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { apiClient } from "../lib/apiClient";
import Header from "../components/Header";
import styles from "./NewEventPage.module.css";

export default function NewEventPage() {
  const navigate = useNavigate();
  const { organizationId } = useParams<{ organizationId: string }>();

  const [title, setTitle] = useState("");
  const [purpose, setPurpose] = useState("");
  const [description, setDescription] = useState("");
  const [targetGroupSize, setTargetGroupSize] = useState(4);
  const [minGroupSize, setMinGroupSize] = useState(3);
  const [maxGroupSize, setMaxGroupSize] = useState(5);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [globalError, setGlobalError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!title.trim()) newErrors.title = "イベント名を入力してください";
    if (title.trim().length > 100) newErrors.title = "イベント名は100文字以内で入力してください";
    if (!purpose.trim()) newErrors.purpose = "イベントの目的を入力してください";
    if (purpose.trim().length > 500) newErrors.purpose = "イベントの目的は500文字以内で入力してください";
    if (targetGroupSize < 2 || targetGroupSize > 20) {
      newErrors.targetGroupSize = "グループ人数は2〜20の範囲で入力してください";
    }
    return newErrors;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setGlobalError("");
    const newErrors = validate();
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;
    if (!organizationId) return;

    setIsSubmitting(true);
    try {
      const event = await apiClient.createEvent(organizationId, {
        title: title.trim(),
        purpose: purpose.trim(),
        description: description.trim() || undefined,
        targetGroupSize,
        minGroupSize,
        maxGroupSize,
      });
      navigate(`/admin/events/${event.eventId}`);
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : "イベントの作成に失敗しました。しばらくしてからお試しください",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!organizationId) return null;

  return (
    <div className={`${styles.page} bg-texture-admin`}>
      <Header homeHref="/admin" onLogout={handleLogout} badge="管理者" />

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
          <span className={styles.breadcrumbCurrent}>イベント作成</span>
        </div>

        <div className={styles.pageHeader}>
          <img
            src="/assets/decorations/deco_flag.png"
            alt=""
            className={styles.pageHeaderDeco}
          />
          <h1 className={styles.pageTitle}>イベントを作成する</h1>
          <p className={styles.pageDescription}>
            イベントIDは自動で発行されます。作成後に参加者へ共有してください。
          </p>
        </div>

        <div className={styles.formCard}>
          {globalError && (
            <p className={styles.globalError}>
              <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorIcon} />
              {globalError}
            </p>
          )}

          <form onSubmit={handleSubmit}>
            <div className={styles.formGroup}>
              <label htmlFor="title" className={styles.label}>
                イベント名<span className={styles.required}>*</span>
              </label>
              <input
                id="title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setErrors((prev) => ({ ...prev, title: "" }));
                }}
                placeholder="例: 2026年度新入生歓迎会"
                className={`${styles.input} ${errors.title ? styles.inputError : ""}`}
              />
              {errors.title && <p className={styles.fieldError}>{errors.title}</p>}
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="purpose" className={styles.label}>
                イベントの目的<span className={styles.required}>*</span>
              </label>
              <textarea
                id="purpose"
                value={purpose}
                onChange={(e) => {
                  setPurpose(e.target.value);
                  setErrors((prev) => ({ ...prev, purpose: "" }));
                }}
                placeholder="例: 初対面の参加者が自然に話せるようなグループ分けをしたい。共通の趣味や興味があるメンバーを近づけつつ、学部や出身地のバランスも考慮してほしい。"
                className={`${styles.textarea} ${errors.purpose ? styles.inputError : ""}`}
              />
              {errors.purpose && <p className={styles.fieldError}>{errors.purpose}</p>}
              <p className={styles.hint}>AIがこの目的を参考に、質問項目やグループ分け基準を提案します</p>
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="description" className={styles.label}>
                補足説明（任意）
              </label>
              <textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="参加者への補足情報や、グループ分けで特に注意してほしいことがあれば記載してください"
                className={styles.textarea}
              />
            </div>

            <div className={styles.divider} />

            <div className={styles.formGroup}>
              <label className={styles.label}>グループ設定</label>
              <div className={styles.groupSizeRow}>
                <span className={styles.groupSizeLabel}>目標人数</span>
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={targetGroupSize}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!isNaN(v)) setTargetGroupSize(v);
                  }}
                  className={styles.groupSizeInput}
                />
                <span className={styles.groupSizeLabel}>人</span>
                <span className={styles.groupSizeLabel}>（最小</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={minGroupSize}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!isNaN(v)) setMinGroupSize(v);
                  }}
                  className={styles.groupSizeInput}
                />
                <span className={styles.groupSizeLabel}>〜最大</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={maxGroupSize}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!isNaN(v)) setMaxGroupSize(v);
                  }}
                  className={styles.groupSizeInput}
                />
                <span className={styles.groupSizeLabel}>人）</span>
              </div>
              {errors.targetGroupSize && (
                <p className={styles.fieldError}>{errors.targetGroupSize}</p>
              )}
            </div>

            <div className={styles.formActions}>
              <Link
                to={`/admin/organizations/${organizationId}`}
                className={styles.cancelButton}
              >
                キャンセル
              </Link>
              <button type="submit" disabled={isSubmitting} className={styles.primaryButton}>
                {isSubmitting ? "作成中..." : "イベントを作成する"}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
