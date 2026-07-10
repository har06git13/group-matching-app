import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import type { Event, EventQuestion, GroupingCriteria, OrganizationRole, QuestionType } from "@mouju/shared";
import LoadingPage from "../components/LoadingPage";
import Header from "../components/Header";
import styles from "./AdminEventSetupPage.module.css";

type EventWithRole = Event & { myRole: OrganizationRole };

type Step = "input" | "proposal" | "edit" | "done";

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  text: "短文入力",
  textarea: "長文入力",
  singleSelect: "単一選択",
  multiSelect: "複数選択",
};

export default function AdminEventSetupPage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const { eventId } = useParams<{ eventId: string }>();

  const [event, setEvent] = useState<EventWithRole | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  // 入力フォームの状態
  const [participants, setParticipants] = useState("");
  const [avoidances, setAvoidances] = useState("");
  const [priorities, setPriorities] = useState("");
  const [freeText, setFreeText] = useState("");

  // AI提案・編集の状態
  const [step, setStep] = useState<Step>("input");
  const [questions, setQuestions] = useState<EventQuestion[]>([]);
  const [criteria, setCriteria] = useState<GroupingCriteria[]>([]);
  const [notes, setNotes] = useState<string[]>([]);

  const [isRunningAi, setIsRunningAi] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [isStartingCollect, setIsStartingCollect] = useState(false);
  const [collectError, setCollectError] = useState("");

  useEffect(() => {
    if (authState.status !== "authenticated" || !eventId) return;

    Promise.all([
      apiClient.getAdminEvent(eventId),
      apiClient.getEventSetup(eventId),
    ])
      .then(([ev, setup]) => {
        setEvent(ev);
        if (setup.questions.length > 0 || setup.criteria.length > 0) {
          setQuestions(setup.questions);
          setCriteria(setup.criteria);
          // すでに承認済みの場合はdoneへ
          const allApproved =
            setup.questions.every((q) => q.status === "approved") &&
            setup.criteria.every((c) => c.status === "approved");
          setStep(allApproved ? "done" : "proposal");
        }
      })
      .catch((err) => {
        if (err instanceof Error && err.message.includes("403")) {
          setPageError("AIセットアップの操作はオーナーまたは担当アドミンのみ可能です");
        } else if (err instanceof Error && err.message.includes("404")) {
          setPageError("イベントが見つかりませんでした");
        } else {
          setPageError("情報の取得に失敗しました");
        }
      })
      .finally(() => setIsLoading(false));
  }, [authState.status, eventId]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/");
  };

  const handleRunAi = async () => {
    if (!eventId) return;
    setActionError("");
    setIsRunningAi(true);
    try {
      const result = await apiClient.runAiSetup(eventId, {
        participants,
        avoidances,
        priorities,
        freeText: freeText || undefined,
      });
      setQuestions(result.questions);
      setCriteria(result.criteria);
      setNotes(result.notes);
      setStep("proposal");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "AIの提案生成に失敗しました");
    } finally {
      setIsRunningAi(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!eventId) return;
    setActionError("");
    setIsSaving(true);
    try {
      const result = await apiClient.updateEventSetup(eventId, {
        questions: questions.map((q) => ({
          text: q.text,
          questionType: q.questionType,
          options: q.options,
          required: q.required,
          order: q.order,
        })),
        criteria: criteria.map((c) => ({
          label: c.label,
          description: c.description,
          priority: c.priority,
          weight: c.weight,
        })),
      });
      setQuestions(result.questions);
      setCriteria(result.criteria);
      setStep("proposal");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setIsSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!eventId) return;
    setActionError("");
    setIsApproving(true);
    try {
      const result = await apiClient.approveEventSetup(eventId);
      setQuestions(result.questions);
      setCriteria(result.criteria);
      setStep("done");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "承認に失敗しました");
    } finally {
      setIsApproving(false);
    }
  };

  const handleCollectAnswers = async () => {
    if (!eventId) return;
    setCollectError("");
    setIsStartingCollect(true);
    try {
      await apiClient.collectAnswers(eventId);
      navigate(`/admin/events/${eventId}`);
    } catch (err) {
      setCollectError(err instanceof Error ? err.message : "回答募集の開始に失敗しました");
    } finally {
      setIsStartingCollect(false);
    }
  };

  const updateQuestion = (index: number, field: keyof EventQuestion, value: unknown) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, [field]: value } : q)),
    );
  };

  const updateCriteria = (index: number, field: keyof GroupingCriteria, value: unknown) => {
    setCriteria((prev) =>
      prev.map((c, i) => (i === index ? { ...c, [field]: value } : c)),
    );
  };

  if (authState.status === "loading" || isLoading) {
    return <LoadingPage />;
  }

  if (pageError) {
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
            <p className={styles.errorMessage}>{pageError}</p>
            <Link to={`/admin/events/${eventId}`} className={styles.secondaryButton}>
              イベント詳細へ戻る
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (!event) return null;

  return (
    <div className={`${styles.page} bg-texture-admin`}>
      <Header homeHref="/home" onLogout={handleLogout} badge="管理者" />

      <main className={`${styles.main} fade-in-up`}>
        <div className={styles.breadcrumb}>
          <Link to="/admin" className={styles.breadcrumbLink}>管理者トップ</Link>
          <span className={styles.breadcrumbSep}>/</span>
          <Link to={`/admin/events/${eventId}`} className={styles.breadcrumbLink}>{event.title}</Link>
          <span className={styles.breadcrumbSep}>/</span>
          <span className={styles.breadcrumbCurrent}>AIセットアップ</span>
        </div>

        <div className={styles.pageHeader}>
          <img
            src="/assets/characters/character_leo_guide.png"
            alt="レオ隊長"
            className={styles.pageHeaderCharacter}
          />
          <span className={styles.pageKicker}>
            <img src="/assets/icons/icon_strategy_map.svg" alt="" className={styles.kickerIcon} />
            作戦会議
          </span>
          <h1 className={styles.pageTitle}>AIセットアップ</h1>
          <p className={styles.pageDesc}>
            イベントの目的や参加者層をもとに、AIが質問項目とグループ分け基準を提案します。
            内容をご確認・編集のうえ、承認してください。
          </p>
        </div>

        {/* ステップインジケーター */}
        <div className={styles.stepBar}>
          <div className={`${styles.stepItem} ${step === "input" ? styles.stepActive : styles.stepDone}`}>
            <span className={styles.stepNum}>1</span>
            <span className={styles.stepLabel}>情報入力</span>
          </div>
          <div className={styles.stepLine} />
          <div className={`${styles.stepItem} ${step === "proposal" || step === "edit" ? styles.stepActive : (step === "done" ? styles.stepDone : "")}`}>
            <span className={styles.stepNum}>2</span>
            <span className={styles.stepLabel}>AI提案の確認・編集</span>
          </div>
          <div className={styles.stepLine} />
          <div className={`${styles.stepItem} ${step === "done" ? styles.stepActive : ""}`}>
            <span className={styles.stepNum}>3</span>
            <span className={styles.stepLabel}>承認完了</span>
          </div>
        </div>

        {/* Step 1: 情報入力 */}
        {step === "input" && (
          <div className={styles.card}>
            <div className={styles.cardHeaderRow}>
              <div>
                <h2 className={styles.cardTitle}>イベント情報の入力</h2>
                <p className={styles.cardDesc}>
                  AIへの入力情報です。詳しく書くほど、より適切な提案が得られます。
                </p>
              </div>
              <img src="/assets/decorations/deco_compass.png" alt="" className={styles.cardDeco} />
            </div>

            <div className={styles.infoBox}>
              <p className={styles.infoLabel}>イベント名</p>
              <p className={styles.infoValue}>{event.title}</p>
              <p className={styles.infoLabel}>イベントの目的</p>
              <p className={styles.infoValue}>{event.purpose}</p>
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label} htmlFor="participants">
                参加者層 <span className={styles.required}>必須</span>
              </label>
              <p className={styles.hint}>例：大学1年生、初対面同士、20〜25人を想定</p>
              <textarea
                id="participants"
                className={styles.textarea}
                rows={3}
                value={participants}
                onChange={(e) => setParticipants(e.target.value)}
                placeholder="参加者の特徴や背景を入力してください"
                maxLength={300}
              />
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label} htmlFor="avoidances">
                避けたい状態 <span className={styles.required}>必須</span>
              </label>
              <p className={styles.hint}>例：同じ出身地の人が固まる、一部の人が孤立する</p>
              <textarea
                id="avoidances"
                className={styles.textarea}
                rows={3}
                value={avoidances}
                onChange={(e) => setAvoidances(e.target.value)}
                placeholder="グループ分けで避けたい状況を入力してください"
                maxLength={300}
              />
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label} htmlFor="priorities">
                重視したいこと <span className={styles.required}>必須</span>
              </label>
              <p className={styles.hint}>例：趣味が合う人同士、会話が弾みやすい組み合わせ</p>
              <textarea
                id="priorities"
                className={styles.textarea}
                rows={3}
                value={priorities}
                onChange={(e) => setPriorities(e.target.value)}
                placeholder="グループ分けで重視したいことを入力してください"
                maxLength={300}
              />
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label} htmlFor="freeText">
                その他のご要望（任意）
              </label>
              <textarea
                id="freeText"
                className={styles.textarea}
                rows={2}
                value={freeText}
                onChange={(e) => setFreeText(e.target.value)}
                placeholder="その他、AIへの追加情報があれば入力してください"
                maxLength={300}
              />
            </div>

            <div className={styles.formActions}>
              <button
                className={`${styles.primaryButton} hover-lift`}
                onClick={handleRunAi}
                disabled={
                  isRunningAi ||
                  !participants.trim() ||
                  !avoidances.trim() ||
                  !priorities.trim()
                }
              >
                {isRunningAi ? "AIが考え中です..." : "AIに質問・基準を提案してもらう"}
              </button>
              {isRunningAi && (
                <p className={styles.aiWaitNote}>
                  <img
                    src="/assets/icons/icon_paw_loading.svg"
                    alt=""
                    className={`${styles.waitIcon} ${styles.spinIcon}`}
                  />
                  AIが分析しています。30秒〜1分程度かかる場合があります。しばらくお待ちください。
                </p>
              )}
              {actionError && (
                <>
                  <p className={styles.actionError}>
                    <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorIcon} />
                    {actionError}
                  </p>
                  <p className={styles.retryHint}>もう一度「AIに提案してもらう」を押してお試しください。</p>
                </>
              )}
            </div>
          </div>
        )}

        {/* Step 2: AI提案の確認 */}
        {step === "proposal" && (
          <>
            <div className={styles.proposalIntro}>
              <img
                src="/assets/characters/character_kuro_proposal.png"
                alt="クロ参謀"
                className={styles.proposalIntroDeco}
              />
              <div>
                <h2 className={styles.proposalIntroTitle}>AIからの作戦案</h2>
                <p className={styles.proposalIntroDesc}>
                  回答内容をもとに、AIがグループ分けの観点を整理しました。公開前に内容をご確認ください。
                </p>
              </div>
            </div>

            {notes.length > 0 && (
              <div className={styles.notesCard}>
                <p className={styles.notesTitle}>
                  <img src="/assets/icons/icon_sparkle_message.svg" alt="" className={styles.notesIcon} />
                  AIからのアドバイス
                </p>
                <ul className={styles.notesList}>
                  {notes.map((note, i) => (
                    <li key={i} className={styles.notesItem}>{note}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className={styles.card}>
              <div className={styles.cardHeader}>
                <img src="/assets/icons/icon_ai_bot.svg" alt="" className={styles.cardHeaderIcon} />
                <h2 className={styles.cardTitle}>質問項目の提案</h2>
                <span className={styles.badge}>{questions.length}件</span>
              </div>
              <p className={styles.cardDesc}>
                AIが提案した質問項目です。内容をご確認ください。
              </p>
              <div className={styles.questionList}>
                {questions.map((q, i) => (
                  <div key={q.questionId} className={styles.questionItem}>
                    <div className={styles.questionMeta}>
                      <span className={styles.questionOrder}>Q{i + 1}</span>
                      <span className={styles.questionTypeBadge}>{QUESTION_TYPE_LABELS[q.questionType]}</span>
                      {q.required && <span className={styles.requiredBadge}>必須</span>}
                    </div>
                    <p className={styles.questionText}>{q.text}</p>
                    {q.options && q.options.length > 0 && (
                      <div className={styles.optionsList}>
                        {q.options.map((opt, j) => (
                          <span key={j} className={styles.optionTag}>{opt}</span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.card}>
              <div className={styles.cardHeader}>
                <img src="/assets/icons/icon_balance.svg" alt="" className={styles.cardHeaderIcon} />
                <h2 className={styles.cardTitle}>グループ分け基準の提案</h2>
                <span className={styles.badge}>{criteria.length}件</span>
              </div>
              <p className={styles.cardDesc}>
                AIが提案したグループ分け基準です。内容をご確認ください。
              </p>
              <div className={styles.criteriaList}>
                {criteria.map((c, i) => (
                  <div key={c.criteriaId} className={styles.criteriaItem}>
                    <div className={styles.criteriaHeader}>
                      <span className={styles.criteriaOrder}>優先度 {i + 1}</span>
                      <span className={styles.criteriaLabel}>{c.label}</span>
                      <span className={styles.criteriaWeight}>重み {c.weight.toFixed(1)}</span>
                    </div>
                    <p className={styles.criteriaDesc}>{c.description}</p>
                  </div>
                ))}
              </div>
            </div>

            {actionError && (
              <p className={styles.actionError}>
                <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorIcon} />
                {actionError}
              </p>
            )}

            <div className={styles.proposalActions}>
              <button className={styles.secondaryButton} onClick={() => setStep("input")}>
                情報を再入力する
              </button>
              <button className={styles.secondaryButton} onClick={() => setStep("edit")}>
                内容を編集する
              </button>
              <button
                className={`${styles.primaryButton} hover-lift`}
                onClick={handleApprove}
                disabled={isApproving}
              >
                {isApproving ? "承認処理中..." : "この内容で承認する"}
              </button>
            </div>
          </>
        )}

        {/* Step 2b: 編集モード */}
        {step === "edit" && (
          <div className={styles.card}>
            <h2 className={styles.cardTitle}>質問・基準の編集</h2>
            <p className={styles.cardDesc}>
              内容を自由に編集できます。編集後、「保存して確認へ戻る」を押してください。
            </p>

            <section className={styles.editSection}>
              <h3 className={styles.editSectionTitle}>質問項目</h3>
              {questions.map((q, i) => (
                <div key={i} className={styles.editItem}>
                  <div className={styles.editItemHeader}>
                    <span className={styles.editItemNum}>Q{i + 1}</span>
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.label}>質問文</label>
                    <textarea
                      className={styles.textarea}
                      rows={2}
                      value={q.text}
                      onChange={(e) => updateQuestion(i, "text", e.target.value)}
                      maxLength={300}
                    />
                  </div>

                  <div className={styles.editRow}>
                    <div className={styles.formGroup}>
                      <label className={styles.label}>回答形式</label>
                      <select
                        className={styles.select}
                        value={q.questionType}
                        onChange={(e) => updateQuestion(i, "questionType", e.target.value)}
                      >
                        <option value="text">短文入力</option>
                        <option value="textarea">長文入力</option>
                        <option value="singleSelect">単一選択</option>
                        <option value="multiSelect">複数選択</option>
                      </select>
                    </div>

                    <div className={styles.formGroup}>
                      <label className={styles.label}>必須</label>
                      <label className={styles.checkboxLabel}>
                        <input
                          type="checkbox"
                          checked={q.required}
                          onChange={(e) => updateQuestion(i, "required", e.target.checked)}
                        />
                        必須にする
                      </label>
                    </div>
                  </div>

                  {(q.questionType === "singleSelect" || q.questionType === "multiSelect") && (
                    <div className={styles.formGroup}>
                      <label className={styles.label}>選択肢（1行1項目）</label>
                      <textarea
                        className={styles.textarea}
                        rows={3}
                        value={(q.options ?? []).join("\n")}
                        onChange={(e) =>
                          updateQuestion(
                            i,
                            "options",
                            e.target.value.split("\n").filter((s) => s.trim()),
                          )
                        }
                        placeholder="選択肢を1行ずつ入力"
                      />
                    </div>
                  )}
                </div>
              ))}
            </section>

            <section className={styles.editSection}>
              <h3 className={styles.editSectionTitle}>グループ分け基準</h3>
              {criteria.map((c, i) => (
                <div key={i} className={styles.editItem}>
                  <div className={styles.editItemHeader}>
                    <span className={styles.editItemNum}>基準 {i + 1}</span>
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.label}>基準名</label>
                    <input
                      type="text"
                      className={styles.input}
                      value={c.label}
                      onChange={(e) => updateCriteria(i, "label", e.target.value)}
                      maxLength={100}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.label}>説明</label>
                    <textarea
                      className={styles.textarea}
                      rows={2}
                      value={c.description}
                      onChange={(e) => updateCriteria(i, "description", e.target.value)}
                      maxLength={500}
                    />
                  </div>

                  <div className={styles.editRow}>
                    <div className={styles.formGroup}>
                      <label className={styles.label}>優先度</label>
                      <input
                        type="number"
                        className={styles.input}
                        min={1}
                        max={10}
                        value={c.priority}
                        onChange={(e) => updateCriteria(i, "priority", Number(e.target.value))}
                      />
                    </div>
                    <div className={styles.formGroup}>
                      <label className={styles.label}>重み（0.1〜1.0）</label>
                      <input
                        type="number"
                        className={styles.input}
                        min={0.1}
                        max={1.0}
                        step={0.1}
                        value={c.weight}
                        onChange={(e) => updateCriteria(i, "weight", Number(e.target.value))}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </section>

            {actionError && (
              <p className={styles.actionError}>
                <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorIcon} />
                {actionError}
              </p>
            )}

            <div className={styles.proposalActions}>
              <button className={styles.secondaryButton} onClick={() => setStep("proposal")}>
                キャンセル
              </button>
              <button
                className={`${styles.primaryButton} hover-lift`}
                onClick={handleSaveEdit}
                disabled={isSaving}
              >
                {isSaving ? "保存中..." : "保存して確認へ戻る"}
              </button>
            </div>
          </div>
        )}

        {/* Step 3: 承認完了 */}
        {step === "done" && (
          <div className={styles.doneCard}>
            <img src="/assets/decorations/deco_flag.png" alt="" className={styles.doneDeco} />
            <h2 className={styles.doneTitle}>承認が完了しました</h2>
            <p className={styles.doneDesc}>
              質問項目とグループ分け基準が承認されました。
              次のステップで回答募集を開始してください。
            </p>

            <div className={styles.doneSummary}>
              <div className={styles.doneSummaryItem}>
                <span className={styles.doneSummaryNum}>{questions.length}</span>
                <span className={styles.doneSummaryLabel}>質問項目</span>
              </div>
              <div className={styles.doneSummaryItem}>
                <span className={styles.doneSummaryNum}>{criteria.length}</span>
                <span className={styles.doneSummaryLabel}>グループ分け基準</span>
              </div>
            </div>

            {collectError && <p className={styles.actionError}>{collectError}</p>}

            <div className={styles.doneActions}>
              <button
                className={`${styles.primaryButton} hover-lift`}
                onClick={handleCollectAnswers}
                disabled={isStartingCollect}
              >
                {isStartingCollect ? "処理中..." : "回答募集を開始する"}
              </button>
              <Link to={`/admin/events/${eventId}`} className={styles.secondaryButton}>
                イベント詳細へ戻る
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
