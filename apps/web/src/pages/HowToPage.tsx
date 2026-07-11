import { Link } from "react-router";
import Header from "../components/Header";
import styles from "./StaticPage.module.css";

export default function HowToPage() {
  return (
    <div className={`${styles.page} bg-texture-public`}>
      <Header homeHref="/" />
      <div className={`${styles.inner} fade-in-up`}>
        <h1 className={styles.title}>使い方</h1>

        <section className={styles.section}>
          <p className={styles.lead}>
            「もうじゅうがりAIこうよ」には「参加者」と「管理者」の2つの使い方があります。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>参加者の方へ</h2>
          <ol className={styles.list}>
            <li>Googleアカウントでログインします。</li>
            <li>担当者から共有されたイベントIDを入力します。</li>
            <li>画面の案内に沿って質問に回答します。</li>
            <li>グループ分け結果が公開されたら、担当者または画面で確認できます。</li>
          </ol>
          <p className={styles.text}>
            回答はあとから変更できます。グループ発表までは何度でも修正可能です。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>管理者（担当者）の方へ</h2>
          <ol className={styles.list}>
            <li>Googleアカウントでログインし、団体を登録します。</li>
            <li>イベントを作成し、参加者にイベントIDを共有します。</li>
            <li>AIによる質問項目・グループ分け基準の提案を確認・調整します。</li>
            <li>参加者の回答が集まったら、AIによるグループ案を確認します。</li>
            <li>内容を確認・承認し、参加者へ結果を公開します。</li>
          </ol>
          <p className={styles.text}>
            グループ案の確定・公開は必ず管理者が行います。AIは提案のみを行います。
          </p>
        </section>

        <div className={styles.backLink}>
          <Link to="/" className={styles.link}>← トップページへ戻る</Link>
        </div>
      </div>
    </div>
  );
}
