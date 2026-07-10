import { Link } from "react-router";
import Header from "../components/Header";
import styles from "./StaticPage.module.css";

export default function TermsPage() {
  return (
    <div className={`${styles.page} bg-texture-public`}>
      <Header homeHref="/" />
      <div className={`${styles.inner} fade-in-up`}>
        <h1 className={styles.title}>利用規約</h1>

        <section className={styles.section}>
          <p className={styles.lead}>
            「もうじゅうがりAIこうよ」（以下「本サービス」）をご利用いただく前に、以下の利用規約をお読みください。
            本サービスをご利用いただいた時点で、本規約に同意いただいたものとみなします。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>第1条（目的）</h2>
          <p className={styles.text}>
            本サービスは、イベント参加者のグループ分けをAIが支援することを目的としています。
            最終的なグループ分けの決定は、必ず担当者（管理者）が確認・承認した上で行われます。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>第2条（利用条件）</h2>
          <p className={styles.text}>
            本サービスはGoogleアカウントでのログインを必要とします。
            利用者はGoogleの利用規約にも従っていただく必要があります。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>第3条（禁止事項）</h2>
          <p className={styles.text}>以下の行為を禁止します。</p>
          <ul className={styles.list}>
            <li>本サービスの運営を妨害する行為</li>
            <li>他の利用者に不利益を与える行為</li>
            <li>虚偽の情報を入力する行為</li>
            <li>その他、法令または公序良俗に反する行為</li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>第4条（免責事項）</h2>
          <p className={styles.text}>
            本サービスが提供するAIによるグループ提案は補助的なものであり、
            提案内容の正確性・適切性を保証するものではありません。
            本サービスの利用によって生じた損害について、運営者は責任を負いかねます。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>第5条（規約の変更）</h2>
          <p className={styles.text}>
            本規約は予告なく変更する場合があります。変更後の規約は本ページに掲載した時点で効力を生じます。
          </p>
        </section>

        <div className={styles.backLink}>
          <Link to="/" className={styles.link}>← トップページへ戻る</Link>
        </div>
      </div>
    </div>
  );
}
