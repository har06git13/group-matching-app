import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { signOut } from "firebase/auth";

import { auth } from "../lib/firebase";
import { useAuth } from "../hooks/useAuth";
import { apiClient } from "../lib/apiClient";
import type { EventQuestion } from "@mouju/shared";
import LoadingPage from "../components/LoadingPage";
import Header from "../components/Header";
import styles from "./ParticipantQuestionsPage.module.css";

type AnswerMap = Record<string, string | string[]>;

export default function ParticipantQuestionsPage() {
  const authState = useAuth();
  const navigate = useNavigate();
  const { eventId } = useParams<{ eventId: string }>();

  const [questions, setQuestions] = useState<EventQuestion[]>([]);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [isDone, setIsDone] = useState(false);

  useEffect(() => {
    if (authState.status !== "authenticated" || !eventId) return;

    Promise.all([
      apiClient.getParticipantQuestions(eventId),
      apiClient.getMyAnswers(eventId),
    ])
      .then(([qRes, aRes]) => {
        setQuestions(qRes.questions);
        if (aRes.answer) {
          setAnswers(aRes.answer.answers);
          setIsDone(true);
        }
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("403")) {
          setPageError("このイベントに参加していないか、参加を取り消しています");
        } else if (msg.includes("404")) {
          setPageError("イベントまたは質問が見つかりませんでした");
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

  const getAnswer = (questionId: string): string | string[] => {
    return answers[questionId] ?? "";
  };

  const setTextAnswer = (questionId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const setSingleSelectAnswer = (questionId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const toggleMultiSelectAnswer = (questionId: string, option: string) => {
    setAnswers((prev) => {
      const current = prev[questionId];
      const arr: string[] = Array.isArray(current) ? current : [];
      if (arr.includes(option)) {
        return { ...prev, [questionId]: arr.filter((v) => v !== option) };
      }
      return { ...prev, [questionId]: [...arr, option] };
    });
  };

  const isAnswerFilled = (q: EventQuestion): boolean => {
    if (!q.required) return true;
    const ans = answers[q.questionId];
    if (q.questionType === "multiSelect") {
      return Array.isArray(ans) && ans.length > 0;
    }
    return typeof ans === "string" && ans.trim().length > 0;
  };

  const answeredCount = questions.filter((q) => {
    const ans = answers[q.questionId];
    if (q.questionType === "multiSelect") return Array.isArray(ans) && ans.length > 0;
    return typeof ans === "string" && ans.trim().length > 0;
  }).length;

  const allRequiredFilled = questions.filter((q) => q.required).every(isAnswerFilled);

  const handleSubmit = async () => {
    if (!eventId) return;
    setSaveError("");
    setIsSaving(true);
    try {
      await apiClient.saveMyAnswers(eventId, answers);
      setIsDone(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "回答の保存に失敗しました");
    } finally {
      setIsSaving(false);
    }
  };

  const handleReEdit = () => {
    setIsDone(false);
  };

  if (authState.status === "loading" || isLoading) {
    return <LoadingPage />;
  }

  if (pageError) {
    return (
      <div className={`${styles.page} bg-texture-participant`}>
        <Header homeHref="/home" onLogout={handleLogout} />
        <main className={`${styles.main} fade-in-up`}>
          <div className={styles.errorCard}>
            <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorCardDeco} />
            <p className={styles.errorMessage}>{pageError}</p>
            <Link to="/home" className={styles.secondaryButton}>ホームへ戻る</Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className={`${styles.page} bg-texture-participant`}>
      <Header homeHref="/home" onLogout={handleLogout} />

      <main className={`${styles.main} fade-in-up`}>
        {isDone ? (
          <div className={styles.doneCard}>
            <img src="/assets/decorations/deco_flag.png" alt="" className={styles.doneDeco} />
            <h1 className={styles.doneTitle}>回答を送信しました</h1>
            <p className={styles.doneDesc}>
              ご回答ありがとうございます。グループ分けの結果が公開されるまで、しばらくお待ちください。
            </p>
            <div className={styles.doneActions}>
              <button className={styles.secondaryButton} onClick={handleReEdit}>
                回答を変更する
              </button>
              <Link to="/home" className={styles.primaryButton}>
                ホームへ戻る
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className={styles.pageHeader}>
              <img
                src="/assets/decorations/deco_fukidashi.png"
                alt=""
                className={styles.pageHeaderDeco}
              />
              <h1 className={styles.pageTitle}>アンケートにご回答ください</h1>
              <p className={styles.pageDesc}>
                グループ分けのために、いくつかの質問にお答えください。
                ご回答内容はグループ分けの参考のみに使用します。
              </p>
            </div>

            {/* 進捗バー */}
            <div className={styles.progressWrap}>
              <div className={styles.progressInfo}>
                <span className={styles.progressText}>
                  {answeredCount} / {questions.length} 問回答済み
                </span>
              </div>
              <div className={styles.progressBar}>
                <div
                  className={styles.progressFill}
                  style={{ width: questions.length > 0 ? `${(answeredCount / questions.length) * 100}%` : "0%" }}
                />
              </div>
            </div>

            <div className={styles.questionList}>
              {questions.map((q, index) => (
                <div key={q.questionId} className={styles.questionCard}>
                  <div className={styles.questionHeader}>
                    <span className={styles.questionNum}>Q{index + 1}</span>
                    {q.required && <span className={styles.requiredBadge}>必須</span>}
                  </div>
                  <p className={styles.questionText}>{q.text}</p>

                  {q.questionType === "text" && (
                    <input
                      type="text"
                      className={styles.input}
                      value={typeof getAnswer(q.questionId) === "string" ? (getAnswer(q.questionId) as string) : ""}
                      onChange={(e) => setTextAnswer(q.questionId, e.target.value)}
                      placeholder="回答を入力してください"
                      maxLength={200}
                    />
                  )}

                  {q.questionType === "textarea" && (
                    <textarea
                      className={styles.textarea}
                      rows={4}
                      value={typeof getAnswer(q.questionId) === "string" ? (getAnswer(q.questionId) as string) : ""}
                      onChange={(e) => setTextAnswer(q.questionId, e.target.value)}
                      placeholder="回答を入力してください"
                      maxLength={500}
                    />
                  )}

                  {q.questionType === "singleSelect" && q.options && (
                    <div className={styles.optionGroup}>
                      {q.options.map((opt) => (
                        <label key={opt} className={styles.optionLabel}>
                          <input
                            type="radio"
                            name={q.questionId}
                            value={opt}
                            checked={getAnswer(q.questionId) === opt}
                            onChange={() => setSingleSelectAnswer(q.questionId, opt)}
                            className={styles.optionInput}
                          />
                          <span className={styles.optionText}>{opt}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {q.questionType === "multiSelect" && q.options && (
                    <div className={styles.optionGroup}>
                      {q.options.map((opt) => {
                        const currentArr = getAnswer(q.questionId);
                        const checked = Array.isArray(currentArr) && currentArr.includes(opt);
                        return (
                          <label key={opt} className={styles.optionLabel}>
                            <input
                              type="checkbox"
                              value={opt}
                              checked={checked}
                              onChange={() => toggleMultiSelectAnswer(q.questionId, opt)}
                              className={styles.optionInput}
                            />
                            <span className={styles.optionText}>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {saveError && (
              <p className={styles.saveError}>
                <img src="/assets/decorations/deco_caution.png" alt="" className={styles.errorIcon} />
                {saveError}
              </p>
            )}

            <div className={styles.submitWrap}>
              {!allRequiredFilled && (
                <p className={styles.hintText}>必須の質問（「必須」と表示された質問）にすべてお答えください</p>
              )}
              <button
                className={styles.primaryButton}
                onClick={handleSubmit}
                disabled={isSaving || !allRequiredFilled}
              >
                {isSaving ? "送信中..." : "回答を送信する"}
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
