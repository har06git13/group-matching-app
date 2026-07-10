import { Link } from "react-router";
import Header from "../components/Header";
import styles from "./StaticPage.module.css";

export default function GenerativeAiPolicyPage() {
  return (
    <div className={`${styles.page} bg-texture-public`}>
      <Header homeHref="/" />
      <div className={`${styles.inner} fade-in-up`}>
        <h1 className={styles.title}>生成AIの利用について</h1>

        <section className={styles.section}>
          <p className={styles.lead}>
            「もうじゅうがりAIこうよ」（以下「本サービス」といいます）は、生成AIを活用して開発され、
            サービス内の一部機能にも生成AIを利用しています。
            本ページでは、本サービスの開発における生成AIの活用内容と、サービス内で生成AIを安全に利用するための方針について説明します。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>1. 本サービスの開発における生成AIの利用</h2>
          <p className={styles.text}>本サービスの開発では、以下の用途で生成AIを活用しています。</p>
          <p className={styles.text}><strong>ChatGPT</strong></p>
          <ul className={styles.list}>
            <li>キャラクターやイラスト素材の作成</li>
            <li>文章の構成、ライティングおよび校正</li>
            <li>UI・デザイン案の検討</li>
            <li>アイデア整理および仕様検討の補助</li>
          </ul>
          <p className={styles.text}><strong>Claude Code</strong></p>
          <ul className={styles.list}>
            <li>プログラムコードの作成および修正</li>
            <li>UIの実装支援</li>
            <li>コードの整理および不具合修正</li>
            <li>技術資料や実装方針の作成支援</li>
          </ul>
          <p className={styles.text}>
            生成AIが出力した内容は、そのまま使用するのではなく、開発者が内容を確認し、必要に応じて修正・調整しています。
            サービスの仕様、デザイン、実装方針および最終的な公開判断は、開発チームが行っています。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>2. サービス内における生成AIの利用</h2>
          <p className={styles.text}>
            本サービスでは、イベントの目的や参加者の回答をもとに、グループ分けを支援するために生成AIを利用しています。
            主に、以下の処理に生成AIを利用します。
          </p>
          <ul className={styles.list}>
            <li>管理者が入力したイベント情報の整理</li>
            <li>参加者の回答内容の分析</li>
            <li>イベントの目的に合わせたグループ分け案の作成</li>
            <li>グループ分けの理由や意図の整理</li>
            <li>グループ内での会話を支援する話題やヒントの作成</li>
          </ul>
          <p className={styles.text}>
            生成AIが作成したグループ分け案は、参加者へ自動的に公開されるものではありません。
            管理者が内容を確認し、必要に応じて修正したうえで公開します。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>3. 生成AIによる提案の位置付け</h2>
          <p className={styles.text}>
            本サービスの生成AIは、人を評価したり、唯一の正解となるグループを決定したりするものではありません。
            イベントの目的に合ったグループ分けを、管理者と一緒に考えるための補助ツールです。
            生成AIの出力には、次のような問題が含まれる可能性があります。
          </p>
          <ul className={styles.list}>
            <li>入力内容を誤って解釈する</li>
            <li>事実と異なる内容を生成する</li>
            <li>不自然または不適切な表現を生成する</li>
            <li>一部の回答を過度に重視する</li>
            <li>参加者の希望や状況を十分に反映できない</li>
            <li>偏りのあるグループ分けを提案する</li>
          </ul>
          <p className={styles.text}>
            管理者は、生成AIの提案をそのまま正しいものとして扱わず、参加者の状況やイベントの目的を踏まえて確認してください。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>4. 人の評価や格付けには使用しません</h2>
          <p className={styles.text}>
            本サービスは、参加者の性格、能力、人間性、社会的価値などを評価・判定することを目的としていません。
            参加者の回答から、以下のような判断を行うものではありません。
          </p>
          <ul className={styles.list}>
            <li>性格や人間性の断定</li>
            <li>コミュニケーション能力の格付け</li>
            <li>能力や適性の順位付け</li>
            <li>参加者同士の相性の断定</li>
            <li>優れている人、劣っている人という分類</li>
            <li>問題のある人物かどうかの判定</li>
          </ul>
          <p className={styles.text}>
            生成AIによる分析やグループ分けの結果だけを理由として、特定の参加者を排除したり、不利益な扱いをしたりしないでください。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>5. 入力を避けてほしい情報</h2>
          <p className={styles.text}>
            本サービスを利用する際は、グループ分けに必要のない個人情報や、取り扱いに注意が必要な情報を入力しないでください。
            特に、以下の情報は入力しないでください。
          </p>
          <ul className={styles.list}>
            <li>本名、住所、電話番号、メールアドレス</li>
            <li>パスワードや認証情報</li>
            <li>クレジットカード番号や口座情報</li>
            <li>病歴、障害、健康状態に関する詳細な情報</li>
            <li>人種、民族、宗教、思想、政治的意見</li>
            <li>性生活や性的指向に関する情報</li>
            <li>犯罪歴や法的トラブルに関する情報</li>
            <li>第三者の個人情報や秘密情報</li>
            <li>所属先などから公開を禁止されている情報</li>
            <li>誹謗中傷、差別的表現、嫌がらせにあたる内容</li>
          </ul>
          <p className={styles.text}>
            本サービスでは、参加者名としてニックネームを利用することを推奨しています。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>6. 禁止する利用方法</h2>
          <p className={styles.text}>本サービスを、以下の目的で利用することを禁止します。</p>
          <ul className={styles.list}>
            <li>差別、排除、いじめまたは嫌がらせを目的としたグループ分け</li>
            <li>特定の参加者を孤立させることを目的とした利用</li>
            <li>参加者を監視または統制することを目的とした利用</li>
            <li>本人の同意なく、個人情報やセンシティブな情報を分析すること</li>
            <li>採用、解雇、昇進、人事評価などの雇用上の重要な判断</li>
            <li>入学、成績、進級などの教育上の重要な判断</li>
            <li>医療、法律、金融その他の専門的な判断</li>
            <li>生成AIの出力のみを根拠として、参加者に不利益を与えること</li>
            <li>法令または公序良俗に反する利用</li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>7. 公平性への配慮</h2>
          <p className={styles.text}>
            生成AIの提案には、入力内容や生成AIの特性に由来する偏りが含まれる可能性があります。
            管理者は、グループ分けを公開する前に、少なくとも以下の点を確認してください。
          </p>
          <ul className={styles.list}>
            <li>特定の参加者が一人だけ孤立していないか</li>
            <li>一部の参加者だけが繰り返し負担の大きい役割になっていないか</li>
            <li>特定の属性や回答を理由として排除されていないか</li>
            <li>参加者の希望や配慮事項が適切に反映されているか</li>
            <li>イベントの目的に合った構成になっているか</li>
            <li>参加者に説明できないような不自然な分類になっていないか</li>
          </ul>
          <p className={styles.text}>
            必要に応じて、管理者自身の判断でグループを修正してください。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>8. 生成AIが作成した内容の取り扱い</h2>
          <p className={styles.text}>
            本サービス上で生成AIが作成したグループ分け案、説明文および会話のヒントは、参考情報として提供されます。
            生成された内容の正確性、完全性、公平性または特定の目的への適合性を保証するものではありません。
            生成AIの出力を利用する際の最終的な判断および責任は、イベントの管理者にあります。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>9. データの取り扱い</h2>
          <p className={styles.text}>
            本サービスでは、入力されたイベント情報や参加者の回答を、グループ分け案などを生成するために利用します。
            取得する情報、利用目的、保存方法および削除などの詳細については、
            別途定める<Link to="/privacy" className={styles.link}>プライバシーポリシー</Link>をご確認ください。
            生成AIの処理に必要な範囲で、外部の生成AIサービスへ入力情報が送信される場合があります。
            機密情報や、外部サービスへの送信が適切でない情報は入力しないでください。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>10. 問題が発生した場合</h2>
          <p className={styles.text}>
            生成AIが不適切な内容や、意図しないグループ分けを提案した場合、管理者は内容を修正または再生成できます。
            グループ分けの公開前には、必ず内容を確認してください。
            公開後に問題が判明した場合は、公開の取り消しやグループ分けの見直しなど、参加者への影響を抑えるための対応を行ってください。
            本サービスの生成AI機能に関する問題を発見した場合は、お問い合わせ窓口までご連絡ください。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>11. 本方針の変更</h2>
          <p className={styles.text}>
            本サービスの機能変更、生成AIに関する技術や社会状況の変化、法令やガイドラインの改定などに応じて、本方針を変更する場合があります。
            重要な変更を行う場合は、本サービス上で分かりやすい方法によりお知らせします。
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.heading}>12. お問い合わせ</h2>
          <p className={styles.text}>
            本方針または本サービスにおける生成AIの利用についてのお問い合わせは、本サービスのお問い合わせ窓口よりご連絡ください。
            <br />
            運営・開発：ミリしら人
            <br />
            mail｜hriochanz.3150@gmail.com
          </p>
        </section>

        <div className={styles.backLink}>
          <Link to="/" className={styles.link}>← トップページへ戻る</Link>
        </div>
      </div>
    </div>
  );
}
