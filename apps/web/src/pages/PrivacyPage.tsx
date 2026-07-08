import { Link } from "react-router";
import Header from "../components/Header";
import styles from "./StaticPage.module.css";

export default function PrivacyPage() {
  return (
    <div className={`${styles.page} bg-texture-public`}>
      <Header homeHref="/" />
      <div className={`${styles.inner} fade-in-up`}>
        <h1 className={styles.title}>プライバシーポリシー</h1>

        <section className={styles.section}>
          <p className={styles.lead}>
            「もうじゅうがりAIこうよ」（以下「本サービス」）は、利用者のプライバシーを尊重し、
            個人情報の取り扱いについて以下の通り定めます。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>収集する情報</h2>
          <p className={styles.text}>本サービスは以下の情報を収集します。</p>
          <ul className={styles.list}>
            <li>Googleアカウントより取得するメールアドレスおよびプロフィール情報</li>
            <li>イベント回答時に入力いただく回答内容</li>
            <li>ニックネームなど、利用者が任意で入力した情報</li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>情報の利用目的</h2>
          <p className={styles.text}>収集した情報は以下の目的のみに使用します。</p>
          <ul className={styles.list}>
            <li>イベントへの参加管理</li>
            <li>AIによるグループ分け提案の生成</li>
            <li>管理者によるイベント運営のサポート</li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>情報の第三者提供</h2>
          <p className={styles.text}>
            本サービスは、法令に基づく場合を除き、利用者の個人情報を第三者に提供しません。
            ただし、AI処理（Gemini API）に回答内容を送信する場合があります。
            センシティブな個人情報は質問項目として収集しません。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>情報の管理</h2>
          <p className={styles.text}>
            収集した情報はGoogle Cloud（Firestore）上で管理します。
            不正アクセスの防止に努めますが、完全な安全性を保証するものではありません。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>お問い合わせ</h2>
          <p className={styles.text}>
            プライバシーに関するお問い合わせは、イベント担当者または運営者までご連絡ください。
          </p>
        </section>

        <div className={styles.backLink}>
          <Link to="/" className={styles.link}>← トップページへ戻る</Link>
        </div>
      </div>
    </div>
  );
}
