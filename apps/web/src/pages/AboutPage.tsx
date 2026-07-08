import { Link } from "react-router";
import Header from "../components/Header";
import styles from "./StaticPage.module.css";

export default function AboutPage() {
  return (
    <div className={`${styles.page} bg-texture-public`}>
      <Header homeHref="/" />
      <div className={`${styles.inner} fade-in-up`}>
        <h1 className={styles.title}>このシステムについて</h1>

        <section className={styles.section}>
          <p className={styles.lead}>
            「もうじゅうがりAIこうよ」は、20人以上の初対面に近い集団のグループ分けを、
            AIがやさしく支援するWebアプリです。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>サービスの目的</h2>
          <p className={styles.text}>
            イベントや研修などでのグループ分けは、担当者にとって手間のかかる作業です。
            本サービスでは、管理者の「なんとなく良い感じに分けたい」という曖昧な意図を、
            AIが質問項目とグループ分け基準に変換し、参加者の回答をもとにグループ案を提案します。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>AIの役割と人間の判断</h2>
          <p className={styles.text}>
            本サービスのAIは「提案」を行う補助ツールです。
            グループ案の最終確認・承認・公開は、必ず担当者（管理者）が行います。
            AIが勝手に決定することはありません。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>モチーフ</h2>
          <p className={styles.text}>
            サービス名は、参加者が言葉や条件をきっかけに集まるアイスブレイク遊び
            「猛獣狩りへ行こうよ」にちなんでいます。
            その体験をAIで拡張し、場の目的に合わせた出会い方をデザインすることを目指しています。
          </p>
        </section>

        <div className={styles.backLink}>
          <Link to="/" className={styles.link}>← トップページへ戻る</Link>
        </div>
      </div>
    </div>
  );
}
