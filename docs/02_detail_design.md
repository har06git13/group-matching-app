# もうじゅうがりAIこうよ 詳細設計書

最終更新: 2026年7月6日

## 1. ドキュメント概要

### 1.1 目的

本ドキュメントは、「もうじゅうがりAIこうよ」のMVPを実装するための詳細設計書である。

要件定義書で整理したサービス目的・MVP範囲・安全性方針を、Claude CodeなどのAI開発支援ツールが実装に落とし込める粒度まで具体化する。

本ドキュメント内に、実装に必要な技術選定・画面構成・データ構造・API設計・AI処理設計を含める。

別途データ構造専用ファイルは用意しない。  
Claude Codeは、本ドキュメントの「Firestore設計」を正として扱う。

---

## 2. 設計方針

### 2.1 MVPの最優先方針

MVPでは、以下を最優先する。

- Googleログインからグループ公開までの一連の流れが動くこと
- 管理者側と参加者側の価値がデモで伝わること
- AIが「質問項目」「グループ分け基準」「回答分析」「グループ案」「会話スターター」を生成できること
- AIの出力を管理者が確認・承認してから参加者に公開すること
- 個人情報・不安情報・センシティブ情報を慎重に扱うこと
- Cloud Run / Firebase / Firestore / Gemini API を使ったGoogle Cloud構成にすること

### 2.2 MVPで仮決めする事項

| 項目 | MVPでの仮決め |
| --- | --- |
| グループ人数 | イベント作成時に `targetGroupSize` を入力する。初期値は4人。 |
| グループ人数の許容幅 | `minGroupSize = 3`、`maxGroupSize = 5` を基本とする。 |
| 質問タイプ | `text` / `textarea` / `singleSelect` / `multiSelect` を扱う。 |
| 回答分析タイミング | 参加者が回答を保存したタイミングでAI分析する。未分析回答がある場合はグループ生成前にまとめて分析する。 |
| グループ結果保存形式 | Firestoreでは `groupResults` にグループ配列を埋め込む。MVPでは別コレクションの `groups` / `groupMembers` は作らない。 |
| 団体切り替え | MVPでは専用UIは作らない。管理者トップで管理可能団体を一覧表示する。 |
| 手動調整 | MVPでは必須にしない。未実装でも主要デモは成立する。 |
| 公開取り消し | `published` を解除して `confirmed` に戻す。参加者画面では結果非表示に戻す。 |
| 再生成回数 | AIグループ生成が成功した回数を `currentGenerationCount` に加算し、最大3回までとする。 |
| 担当アドミン変更 | 原則変更しない。イベント作成者を担当アドミンとして自動設定する。管理者画面での手動変更UIは提供しない（表示のみ）。例外1：owner が自分の担当を辞める場合のみ admin に引き継ぎ可。例外2：アドミン降格時に担当イベントがある場合、引き継ぎ先を選択してバッチ更新する。owner であっても担当アドミンでないイベントの進行操作は不可。 |

---

### 2.3 グループ分けの情報源と質問方針

グループ分けに使う参加者の属性・嗜好・特徴は、**すべて対象イベントの質問への回答（`participantAnswers`）から取得する**。

- `users` や `organizationMembers` の属性、Googleアカウント由来の情報、メールアドレスからの推測を、グループ分け条件の情報源として使わない。ユーザーデータは `uid` / `displayName` / `nickname` / `memberNumber` など識別・表示用途にのみ使う。
- 性別・出身地・年齢・趣味などグループ分けに必要な情報は、イベントの質問として参加者に尋ね、その回答を使う。
- **`groupingCriteria` を生成する際は、その判定に必要な情報を集める質問も同時に生成する**。基準と質問の対応は `groupingCriteria.relatedQuestionIds`（対応する `eventQuestions.questionId` 群）で保持する。
- 質問生成では自由記述（`text` / `textarea`）を優先する。全体の半数以上を自由記述にし、`textarea` を最低1件含める。性別の均等化や時間帯など、有限カテゴリで均等化する項目のみ選択式を使う。生成結果が方針を満たさない場合は上限付きで再生成し、なお満たさなければ `text` を1件 `textarea` に昇格して最低条件を保証する。
- グループ生成AIには、**質問文付きの生回答**と、そこから生成した `analyzedAnswers`（補助情報）の両方を渡す。最終的な根拠は質問への回答とする。
- 回答がない場合、ユーザープロフィールから補完しない。未回答はその条件について「判定不能」として扱う（必須質問の未回答は既存仕様どおり `answered` にしない）。
- 管理者（対象団体の owner または admin）は、管理画面で各参加者の回答を質問文付きで確認できる。一般参加者は他者の回答を閲覧できない。回答閲覧権限はAPI側でも検証する。

---

### 2.4 イベント情報の編集（作成後）

イベント作成後、**担当アドミン（`assignedAdminUid` 本人）だけ**が、一部のイベント情報を編集できる。

- **編集可能な項目**: イベント名（`title`）／イベントの目的（`purpose`）／補足説明（`description`、任意）／グループ目標人数（`targetGroupSize`）／許容範囲（`minGroupSize`〜`maxGroupSize`）。
- **編集不可**: `eventId` / `organizationId` / `createdBy` / `assignedAdminUid` / `status` / `createdAt` / 公開状態 / 参加者・質問・基準・回答・分析結果・デモ参加者・グループ案/確定/公開結果 など、その他すべてのシステム項目。担当アドミンの変更・引き継ぎは既存の専用フロー（[6.3](#63-担当アドミン)）のみ。
- **権限**: owner でも通常 admin でも、担当アドミンでなければ編集不可。API（`PUT /api/admin/events/:eventId`）でも Firebase 認証・イベント/団体の削除状態・`assignedAdminUid === uid` を検証する。更新は許可fieldのみを明示的に取り出して保存する（リクエストボディをそのまま保存しない）。
- **バリデーション**: 作成時と編集時で同一（`@mouju/shared` の `validateEventDetails` を共有）。名前は必須・100文字以内、目的は必須・500文字以内、補足説明は任意（空欄可・空欄は空文字で保存）、グループ人数は整数で、目標は2〜20、最小≤目標≤最大、最小≤最大。
- **編集の副作用なし**: イベント名・目的・補足説明・人数設定を変更しても、既存の質問・承認済み質問・グループ分け基準・参加者・回答・`analyzedAnswers`・デモ参加者・グループ案/確定/公開結果を自動で再生成・変更・削除しない。目的を質問や基準へ反映したい場合は、担当アドミンが既存のAIセットアップ再生成を明示的に実行する。
- **変更後の人数設定は次回のグループ生成/再生成から使用される**（グループ生成処理は `events` の最新 `targetGroupSize`/`minGroupSize`/`maxGroupSize` を参照）。

**グループ再生成の案内**:

- 既存グループ（案/確定/公開のいずれか）がある状態で**グループ人数設定が数値として変更された**場合のみ、`events.groupingNeedsRegeneration` を `true` にする（名前・目的・補足説明のみの変更や、同じ人数値での保存では変更しない）。
- このフラグが `true` の間、担当アドミンがグループ分けを行う画面（イベント詳細・グループ分け画面）に「現在のグループには新しい人数設定が反映されていない。反映するには再生成が必要」という**警告（エラーではない）**を表示する。ページ再読み込み後も表示が残る（フラグは Firestore に永続化）。
- 新しい設定でグループ生成/再生成が**正常完了した後にのみ** `false` に戻す。AI生成やFirestore保存に失敗した場合は `true` のまま残る。
- 既存グループは自動削除・自動変更・自動再生成しない。確定済み・公開済みイベントは既存仕様どおり再生成前に公開取り消し等が必要（[7.8/8.7 グループAPI](#87-グループapi) の制約に従う）。
- 古いイベントで `groupingNeedsRegeneration` が未設定の場合は `false` 相当として扱う。

---

## 3. システム構成

### 3.1 採用技術

| 区分 | 技術 | 用途 |
| --- | --- | --- |
| フロントエンド | React | 画面実装 |
| フロントエンド | TypeScript | 型安全な実装 |
| フロントエンド | Vite | 開発環境・ビルド |
| フロントエンド | React Router | 画面遷移 |
| バックエンド | Node.js | API実行環境 |
| バックエンド | Express | REST API |
| バックエンド | TypeScript | 型安全な実装 |
| 認証 | Firebase Auth | Googleログイン |
| 認証 | Firebase Admin SDK | API側IDトークン検証 |
| DB | Firestore | アプリデータ保存 |
| AI | Vertex AI (Gemini Enterprise Agent Platform) | AI生成処理 |
| 実行環境 | Cloud Run | React + Expressの1コンテナ実行 |
| 機密情報 | Secret Manager | 外部APIキー等の管理（Gemini呼び出し自体はADC/サービスアカウントを使用） |
| ログ | Cloud Logging | 技術ログ・エラー確認 |
| コンテナ | Dockerfile | Cloud Runデプロイ |
| イメージ管理 | Artifact Registry | Dockerイメージ管理 |
| CI/CD | Cloud Build | 余裕があれば導入 |

UIライブラリは必須ではない。Chakra UIを使ってもよいが、使わなくてもよい。  
UIの見た目・余白・配色・文言トーンは `docs/DESIGN.md` を正とする。

### 3.2 全体アーキテクチャ

```mermaid
flowchart TD
    U[ユーザー]
    U --> FE[React / Vite]
    FE -->|Authorization: Bearer Firebase ID Token| API[Express API]
    API --> AUTH[Firebase Admin SDK]
    AUTH --> FBAuth[Firebase Auth]
    API --> FS[Firestore]
    API --> AIC[aiClient層]
    AIC --> GEMINI[Vertex AI / Gemini Enterprise Agent Platform]
    API --> SM[Secret Manager]
    API --> LOG[Cloud Logging]
    FE --> CR[Cloud Run]
    API --> CR
```

### 3.3 Gemini呼び出し方針

Gemini呼び出しは、Vertex AI / Gemini Enterprise Agent Platform を経由する。

AI StudioのGemini APIキーを直接呼ぶ方式は使用しない。

ハッカソン要件でGoogle Cloud AI技術の利用が必須のため、Google Cloudプロジェクトに紐づくVertex AI経由とする。

**認証方式：**

| 環境 | 認証 |
| --- | --- |
| ローカル開発 | `gcloud auth application-default login` によるADC（Application Default Credentials） |
| Cloud Run本番 | Cloud Runのサービスアカウントに `roles/aiplatform.user` を付与して自動認証 |

**aiClient層：**

Gemini呼び出しは `aiClient` 層に分離する。各Agentは `aiClient` を通じてGeminiを呼ぶ。

フロントエンドからAI APIを直接呼ばない。Gemini呼び出しは必ずExpress API側から行う。

参加者1人ごと・フォーム入力ごとのAI呼び出しは禁止する。イベント情報・参加者回答はまとめて1回のリクエストで処理する。

**Secret Managerの役割：**

Vertex AI呼び出し自体はADC/サービスアカウントで認証するため、GeminiのAPIキーをSecret Managerに保存する必要はない。

Secret Managerは今後追加される外部APIキーなど、コードに直接書けない秘密情報の管理に使用する。

### 3.4 Cloud Run構成

MVPでは、React画面とExpress APIを1つのCloud Runサービスで動かす。

```txt
Cloud Run Service
└ app container
   ├ dist/client        # Reactのビルド成果物
   ├ dist/server        # Express APIのビルド成果物
   ├ /api/*             # Express API
   └ /*                 # React Router用にindex.htmlを返す
```

Cloud Runは、プロジェクトをアップロードしたら勝手にReactとExpressを見分けてくれるサービスではない。

今回のMVPでは、以下のようにする。

1. Reactをビルドして静的ファイルにする。
2. Express APIをビルドする。
3. Expressが `/api/*` をAPIとして処理する。
4. ExpressがReactのビルド済みファイルを静的配信する。
5. `/api/*` 以外のURLはReact Router用に `index.html` を返す。

---

## 4. 推奨ディレクトリ構成

```txt
project-root/
├ README.md
├ AGENTS.md
├ package.json
├ tsconfig.json
├ Dockerfile
├ .env.example
├ .gitignore
│
├ docs/
│  ├ 01_requirements.md
│  ├ 02_detail_design.md
│  ├ 03_implementation_plan.md
│  ├ DESIGN.md
│  └ setup_guide.md
│
├ apps/
│  ├ web/
│  │  ├ index.html
│  │  ├ vite.config.ts
│  │  └ src/
│  │     ├ main.tsx
│  │     ├ App.tsx
│  │     ├ routes/
│  │     ├ pages/
│  │     ├ components/
│  │     ├ hooks/
│  │     ├ lib/
│  │     └ types/
│  │
│  └ api/
│     └ src/
│        ├ server.ts
│        ├ app.ts
│        ├ config/
│        ├ middleware/
│        ├ routes/
│        ├ services/
│        ├ agents/
│        ├ repositories/
│        ├ validators/
│        └ types/
│
└ packages/
   └ shared/
      └ src/
         ├ types.ts
         └ constants.ts
```

---

## 5. 画面設計

### 5.1 共通画面

| パス | 画面 | 対象 | 内容 |
| --- | --- | --- | --- |
| `/` | トップページ | 未ログイン/全ユーザー | サービス説明、Googleログイン |
| `/home` | ログイン後ホーム | ログイン済み | イベントID入力、参加中イベント一覧、管理者導線、団体登録導線 |
| `/nickname` | ニックネーム設定 | ログイン済み | アカウント共通ニックネーム設定 |
| `/organizations/new` | 団体登録 | ログイン済み | 団体作成、作成者をownerにする |

### 5.2 管理者画面

| パス | 画面 | 権限 | 内容 |
| --- | --- | --- | --- |
| `/admin` | 管理者トップ | owner/admin | 管理可能団体一覧 |
| `/admin/organizations/:organizationId` | 団体詳細 | owner/admin | 団体情報、イベント一覧 |
| `/admin/organizations/:organizationId/edit` | 団体情報編集 | owner | 団体名などを編集 |
| `/admin/organizations/:organizationId/members` | メンバー・権限管理 | owner | メンバー一覧、role変更 |
| `/admin/organizations/:organizationId/events/new` | イベント作成 | owner/admin | イベント情報入力、eventId自動生成 |
| `/admin/events/:eventId` | イベント詳細 | owner/admin | 状態、イベントID、操作導線 |
| `/admin/events/:eventId/setup` | AIセットアップ | owner/assignedAdmin | 管理者入力、AI提案、質問・基準承認 |
| `/admin/events/:eventId/participants` | 参加者管理 | owner/admin | 参加者一覧、回答状況 |
| `/admin/events/:eventId/groups` | グループ結果管理 | owner/assignedAdmin | グループ案、確定、公開、公開取り消し |

### 5.3 参加者画面

| パス | 画面 | 対象 | 内容 |
| --- | --- | --- | --- |
| `/participant/events/:eventId/questions` | 質問回答 | 対象イベント参加者 | 質問表示、回答保存 |
| `/participant/events/:eventId/result` | 結果表示 | 対象イベント参加者 | 公開済みグループ結果、会話スターター |

---

## 6. 認証・認可設計

### 6.1 認証

ReactからExpress APIを呼ぶときは、Firebase AuthのIDトークンを送る。

```txt
Authorization: Bearer <Firebase ID Token>
```

Express API側ではFirebase Admin SDKを使ってIDトークンを検証し、`uid` を取得する。

### 6.2 団体ロール

```ts
type OrganizationRole = 'owner' | 'admin' | 'user';
```

団体ロールは `OrganizationMember.role` で管理する。

### 6.3 担当アドミン

担当アドミンは `Event.assignedAdminUid` で管理する。  
団体ロールではない。

`assignedAdminUid` に設定できるのは、対象団体の `owner` または `admin` のみ。

担当アドミンの決定と変更：

- イベント作成者が自動的に担当アドミンとして設定される。
- 担当アドミンは原則変更しない。通常時に任意で変更できるUIは提供しない。

**例外1：owner が自分自身の担当を辞める場合**

- API: `PUT /api/admin/events/:eventId/assigned-admin`
- 条件: 実行者が owner かつ `event.assignedAdminUid === uid`
- 引き継ぎ先: 同団体の `admin` ロールのみ（owner・user は不可）
- UI: イベント詳細画面の担当アドミンカードに表示（owner かつ自分が担当の場合のみ）
- admin がいない場合は実行不可

**例外2：admin を user に降格する際の引き継ぎ**

- オーナーがアドミンを `user` に降格する際、担当イベントが存在する場合は後継者（`successorUid`）の指定が必須となる。後継者は同団体の `owner` または `admin` から選択する。
- 引き継ぎは Firestore `WriteBatch` を用いて、担当イベントの `assignedAdminUid` 更新とメンバーのロール変更を原子的に実行する。
- 担当イベントがない場合は、後継者指定なしで即時降格できる。

**owner と assignedAdmin の役割分離：**

- `owner` は団体全体の管理者であり、団体情報・メンバー管理・イベント作成・各種閲覧を担う。
- `assignedAdmin` はイベントごとの進行担当者であり、AIセットアップ・グループ生成・確定・公開を主導する。
- `owner` であっても、そのイベントの `assignedAdminUid` が自分でない場合、イベント進行操作は行えない。

非担当者（owner / admin を含む）の制限（`canOperate = isAssignedAdmin`）：

- 担当アドミンではないメンバーは、以下の操作を行えない：イベント情報更新・AIセットアップ・回答募集開始・グループ生成・確定・公開・公開取り消し。
- フロントエンドでは操作ボタンを非表示または無効化し、「閲覧専用」であることを明示する。
- バックエンドでも `requireAssigned = true` のチェックにより 403 を返す。

owner が引き続きできる操作（担当アドミンでなくても）：

- 団体情報編集・Admin追加・ロール変更・メンバー一覧閲覧
- イベント作成
- イベント詳細閲覧・参加者一覧閲覧・回答状況確認・グループ結果閲覧
- 担当アドミン引き継ぎの例外操作（自分が担当の場合のみ）

**将来的に担当アドミンを削除する場合も、Admin降格時と同じく、owner が引き継ぎ先を選び、対象イベントを一括引き継ぎしてから削除する仕様とする。**

### 6.4 認可ルール

| 操作 | 必要な権限 |
| --- | --- |
| 団体登録 | ログイン済みユーザー |
| 団体情報編集 | owner |
| ロール変更 | owner |
| イベント作成 | owner/admin |
| イベント詳細閲覧 | owner/admin |
| 参加者一覧閲覧 | owner/admin |
| グループ閲覧 | owner/admin（閲覧専用） |
| イベント情報更新 | assignedAdmin のみ |
| AIセットアップ | assignedAdmin のみ |
| 質問・基準承認 | assignedAdmin のみ |
| グループ生成 | assignedAdmin のみ |
| グループ確定 | assignedAdmin のみ |
| グループ公開 | assignedAdmin のみ |
| 公開取り消し | assignedAdmin のみ |
| 回答募集開始 | assignedAdmin のみ |
| アドミン降格（担当イベントなし） | owner |
| アドミン降格（担当イベントあり） | owner（successorUid 必須） |
| owner が自分の担当アドミンを辞める | owner かつ assignedAdminUid === 自分（引き継ぎ先は admin のみ） |
| 担当アドミン削除（将来対応） | owner（引き継ぎ先選択必須・バッチ一括更新） |
| イベント参加 | ログイン済みユーザー |
| 参加取り消し | 対象イベント参加者 |
| 再参加 | 対象イベントに参加履歴があるユーザー |
| 質問回答 | 対象イベント参加者 |
| 参加者向け結果確認 | 対象イベント参加者、かつ結果公開済み |

---

## 7. Firestore設計

### 7.1 コレクション一覧

| コレクション | 主な用途 |
| --- | --- |
| `users` | Firebase Auth UIDに紐づくユーザー情報 |
| `organizations` | 団体情報 |
| `organizationMembers` | 団体とユーザー、ロール、団体内表示番号の紐づけ |
| `events` | イベント情報とイベント状態 |
| `eventParticipants` | どのユーザーがどのイベントに参加しているか |
| `eventQuestions` | AIが提案し、管理者が承認した質問項目 |
| `groupingCriteria` | AIが提案し、管理者が承認したグループ分け基準 |
| `participantAnswers` | 参加者の回答 |
| `analyzedAnswers` | AIが要約・構造化した参加者回答 |
| `groupResults` | グループ生成結果 |
| `aiExecutionLogs` | AI処理の実行ログ |

### 7.2 users

ドキュメントID：`uid`

```ts
type User = {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  nickname?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};
```

### 7.3 organizations

ドキュメントID：`organizationId`

```ts
type Organization = {
  organizationId: string;
  name: string;
  ownerUid: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};
```

### 7.4 organizationMembers

ドキュメントID：`${organizationId}_${uid}`

```ts
type OrganizationMember = {
  organizationMemberId: string;
  organizationId: string;
  uid: string;
  role: 'owner' | 'admin' | 'user';
  memberNumber: string;
  joinedAt: Timestamp;
  updatedAt: Timestamp;
};
```

`memberNumber` は団体内で一意な表示用番号とする。

例：`P001`, `P002`

### 7.5 events

ドキュメントID：`eventId`

```ts
type Event = {
  eventId: string;
  organizationId: string;
  title: string;
  purpose: string;
  description?: string;
  status:
    | 'draft'
    | 'setup_approved'
    | 'collecting_answers'
    | 'ready_to_generate'
    | 'group_generated'
    | 'confirmed'
    | 'published';
  assignedAdminUid: string;
  createdBy: string;
  targetGroupSize: number;
  minGroupSize: number;
  maxGroupSize: number;
  currentGenerationCount: number;
  maxGenerationCount: number;
  groupingNeedsRegeneration?: boolean; // 既存グループがある状態で人数設定を変更するとtrue。生成/再生成の正常完了でfalse。未設定はfalse相当（[2.4](#24-イベント情報の編集作成後)）
  createdAt: Timestamp;
  updatedAt: Timestamp;
  publishedAt?: Timestamp;
};
```

### 7.6 eventParticipants

ドキュメントID：`${eventId}_${uid}`

```ts
type EventParticipant = {
  eventParticipantId: string;
  eventId: string;
  organizationId: string;
  uid: string;
  memberNumber: string;
  status: 'joined' | 'answered' | 'withdrawn' | 'grouped';
  joinedAt: Timestamp;
  answeredAt?: Timestamp;
  withdrawnAt?: Timestamp;
  updatedAt: Timestamp;
};
```

### 7.7 eventQuestions

ドキュメントID：`questionId`

```ts
type EventQuestion = {
  questionId: string;
  eventId: string;
  text: string;
  questionType: 'text' | 'textarea' | 'singleSelect' | 'multiSelect';
  options?: string[];
  required: boolean;
  order: number;
  source: 'ai' | 'manual';
  status: 'draft' | 'approved';
  createdAt: Timestamp;
  approvedAt?: Timestamp;
};
```

### 7.8 groupingCriteria

ドキュメントID：`criteriaId`

```ts
type GroupingCriteria = {
  criteriaId: string;
  eventId: string;
  label: string;
  description: string;
  priority: number;
  weight: number;
  status: 'draft' | 'approved';
  createdAt: Timestamp;
  approvedAt?: Timestamp;
  relatedQuestionIds?: string[]; // この基準の判定に必要な情報を集める、対応する eventQuestions.questionId 群
};
```

`relatedQuestionIds` により、各グループ分け基準と、その判定に必要な質問を紐づける。グループ生成AIには、基準ごとに対応する質問文を併記して渡す（[2.3](#23-グループ分けの情報源と質問方針) 参照）。

### 7.9 participantAnswers

ドキュメントID：`${eventId}_${uid}`

```ts
type ParticipantAnswer = {
  answerId: string;
  eventId: string;
  organizationId: string;
  uid: string;
  answers: Record<string, string | string[]>;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};
```

### 7.10 analyzedAnswers

ドキュメントID：`${eventId}_${uid}`

```ts
type AnalyzedAnswer = {
  analysisId: string;
  eventId: string;
  organizationId: string;
  uid: string;
  interests: string[];
  talkTopics: string[];
  concernSummary?: string;
  supportHints: string[];
  conversationSeeds: string[];
  promptVersion: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};
```

### 7.11 groupResults

ドキュメントID：`groupResultId`

```ts
type GroupResult = {
  groupResultId: string;
  eventId: string;
  organizationId: string;
  generationNo: number;
  status: 'draft' | 'confirmed' | 'published' | 'discarded';
  criteriaSnapshot: GroupingCriteria[];
  groups: GeneratedGroup[];
  overallComment: string;
  warnings: string[];
  createdBy: string;
  createdAt: Timestamp;
  confirmedAt?: Timestamp;
  publishedAt?: Timestamp;
};

type GeneratedGroup = {
  groupId: string;
  groupName: string;
  members: string[];
  adminReason: string;
  participantSummary: string;
  conversationStarters: string[];
  adminNotes: string[];
  order: number;
};
```

MVPでは、`groups` と `groupMembers` の別コレクションは作らず、`groupResults.groups` に埋め込む。

### 7.12 aiExecutionLogs

ドキュメントID：`aiExecutionLogId`

```ts
type AiExecutionLog = {
  aiExecutionLogId: string;
  organizationId: string;
  eventId: string;
  agentType: 'adminSetup' | 'answerAnalysis' | 'grouping' | 'conversationSupport';
  promptVersion: string;
  model: string;
  status: 'success' | 'failed';
  inputSummary: string;
  outputRef?: string;
  errorMessage?: string;
  createdBy: string;
  createdAt: Timestamp;
};
```

Cloud Loggingには個人情報や自由記述を出さず、Firestore上のログにも必要以上の生データを保存しない。

---

## 8. API設計

### 8.1 共通ルール

- 認証必須APIでは `Authorization: Bearer <Firebase ID Token>` を必須とする。
- 管理者向けAPIは `/api/admin/...` にまとめる。
- 参加者向けAPIは `/api/participant/...` にまとめる。
- イベント参加など共通導線は `/api/events/...` に置く。
- APIレスポンスはJSONに統一する。
- エラーは共通形式で返す。

### 8.2 共通API

| Method | Path | 内容 |
| --- | --- | --- |
| GET | `/api/health` | ヘルスチェック |
| GET | `/api/me` | ログインユーザー情報取得 |
| PUT | `/api/me` | ニックネーム更新 |

### 8.3 団体API

| Method | Path | 権限 | 内容 |
| --- | --- | --- | --- |
| POST | `/api/organizations` | login | 団体作成 |
| GET | `/api/organizations/mine` | login | 自分が所属する団体一覧 |
| GET | `/api/admin/organizations` | owner/admin | 管理可能団体一覧 |
| GET | `/api/admin/organizations/:organizationId` | owner/admin | 団体詳細取得 |
| PUT | `/api/admin/organizations/:organizationId` | owner | 団体情報更新 |
| GET | `/api/admin/organizations/:organizationId/members` | owner | メンバー一覧取得 |
| PUT | `/api/admin/organizations/:organizationId/members/:uid/role` | owner | ロール変更 |

### 8.4 管理者向けイベントAPI

| Method | Path | 権限 | 内容 |
| --- | --- | --- | --- |
| POST | `/api/admin/organizations/:organizationId/events` | owner/admin | イベント作成 |
| GET | `/api/admin/events/:eventId` | owner/admin | イベント詳細取得 |
| PUT | `/api/admin/events/:eventId` | assignedAdmin | イベント情報更新（編集可能なのは名前・目的・補足説明・グループ設定のみ。担当アドミン本人限定。詳細は [2.4](#24-イベント情報の編集作成後)） |
| PUT | `/api/admin/organizations/:organizationId/members/:uid/role` | owner | ロール変更（admin→user 降格時に担当イベントがあれば successorUid 必須、409 REQUIRES_SUCCESSOR を返す） |
| GET | `/api/admin/events/:eventId/participants` | owner/admin | 参加者一覧・回答状況取得 |
| GET | `/api/admin/events/:eventId/participants/:targetUid/answers` | owner/admin | 参加者ごとの回答詳細取得（`eventQuestions` と結合し質問文付きで返す。未回答・対応質問なしを区別） |
| POST | `/api/admin/events/:eventId/participants/:uid/withdraw` | owner/admin | 管理者による参加取り消し（Should） |

### 8.5 AIセットアップAPI

| Method | Path | 権限 | 内容 |
| --- | --- | --- | --- |
| POST | `/api/admin/events/:eventId/ai/setup` | owner/assignedAdmin | AI質問・基準提案 |
| GET | `/api/admin/events/:eventId/setup` | owner/assignedAdmin | 質問・基準案取得 |
| PUT | `/api/admin/events/:eventId/setup` | owner/assignedAdmin | 質問・基準案編集 |
| POST | `/api/admin/events/:eventId/setup/approve` | owner/assignedAdmin | 質問・基準承認 |

### 8.6 参加者API

| Method | Path | 権限 | 内容 |
| --- | --- | --- | --- |
| POST | `/api/events/:eventId/join` | login | イベント参加 |
| POST | `/api/events/:eventId/withdraw` | participant | 参加取り消し |
| POST | `/api/events/:eventId/rejoin` | participant/history | 再参加 |
| GET | `/api/me/events` | login | 自分の参加イベント一覧 |
| GET | `/api/participant/events/:eventId/questions` | participant | 質問取得 |
| GET | `/api/participant/events/:eventId/answers/me` | participant | 自分の回答取得 |
| PUT | `/api/participant/events/:eventId/answers/me` | participant | 回答保存・更新 |
| GET | `/api/participant/events/:eventId/result` | participant + published | 参加者向け結果取得 |

### 8.7 グループAPI

| Method | Path | 権限 | 内容 |
| --- | --- | --- | --- |
| POST | `/api/admin/events/:eventId/groups/generate` | owner/assignedAdmin | グループ案生成 |
| GET | `/api/admin/events/:eventId/groups` | owner/admin | グループ案一覧取得 |
| POST | `/api/admin/events/:eventId/groups/:groupResultId/confirm` | owner/assignedAdmin | グループ案確定 |
| POST | `/api/admin/events/:eventId/groups/:groupResultId/publish` | owner/assignedAdmin | グループ公開 |
| POST | `/api/admin/events/:eventId/groups/:groupResultId/unpublish` | owner/assignedAdmin | 公開取り消し |

---

## 9. AIエージェント設計

### 9.0 aiClient層

すべてのAgentは、Gemini呼び出しを直接行わず、`aiClient` 層を通じて呼び出す。

`aiClient` 層の役割：

- Vertex AI / Gemini Enterprise Agent Platform への接続を一元管理する
- ローカル開発時はADC（`gcloud auth application-default login`）で認証する
- Cloud Run本番ではサービスアカウントによる自動認証を使用する
- モデル名・プロジェクトID・ロケーションの設定を一元管理する

`aiClient` は `apps/api/src/lib/aiClient.ts` に配置する。

**バッチ処理原則：**

- イベント情報・参加者回答はまとめて1回のリクエストで処理する
- 参加者1人ごと・フォーム入力ごとのAI呼び出しは禁止する

### 9.1 AdminSetupAgent

入力：

- eventId
- organizationId
- イベント目的
- 参加者層
- 避けたい状態
- 重視したいこと
- 自由入力

出力：

```ts
type AdminSetupOutput = {
  questions: EventQuestion[];
  criteria: GroupingCriteria[]; // 各基準は relatedQuestionOrders で対応質問を指定（保存時に relatedQuestionIds へ変換）
  notes: string[];
};
```

質問生成方針（[2.3](#23-グループ分けの情報源と質問方針) 参照）：

- 自由記述（`text` / `textarea`）を優先し、全体の半数以上を自由記述にする。`textarea` を最低1件含める。
- 各グループ分け基準に対応する質問を必ず生成し、基準に `relatedQuestionOrders`（対応質問の order）を持たせる。保存時に `relatedQuestionIds` へ変換する。
- 生成後に自由記述比率・`textarea` 有無を検証し、満たさなければ上限付き（最大2回）で再生成。なお満たさなければ `text` を1件 `textarea` に昇格して最低条件を保証する。

### 9.2 AnswerAnalysisAgent

入力：

- eventId
- uid
- 承認済み質問
- 参加者回答

出力：

```ts
type AnswerAnalysisOutput = {
  interests: string[];
  talkTopics: string[];
  concernSummary?: string;
  supportHints: string[];
  conversationSeeds: string[];
};
```

### 9.3 GroupingAgent

入力：

- eventId
- 承認済み基準（各基準の対応質問 `relatedQuestionIds` を含む）
- 承認済み質問（質問文・タイプ・選択肢）
- 参加者一覧
- 参加者ごとの生回答（`participantAnswers`。質問文と結合して渡す。グループ分けの主たる情報源）
- 分析済み回答（`analyzedAnswers`。補助情報）
- targetGroupSize / minGroupSize / maxGroupSize

グループ分けの根拠は質問への回答とする。`users` / `organizationMembers` の属性は使わない。未回答は判定不能として扱い、プロフィールから補完しない（[2.3](#23-グループ分けの情報源と質問方針) 参照）。

出力：

```ts
type GroupingOutput = {
  groups: GeneratedGroup[];
  overallComment: string;
  warnings: string[];
};
```

### 9.4 ConversationSupportAgent

入力：

- groupResultId
- group情報
- 参加者向けに表示可能な情報

出力：

```ts
type ConversationSupportOutput = {
  participantSummary: string;
  conversationStarters: string[];
  selfIntroductionHints: string[];
};
```

### 9.5 AI出力検証

AI出力に対して、最低限以下を検証する。

- JSONとしてパースできるか
- 必須項目が存在するか
- 存在しないUIDが含まれていないか
- withdrawn の参加者が含まれていないか
- 同じ参加者が複数グループに入っていないか
- 未割り当て参加者がいないか
- グループ人数が許容範囲内か
- 参加者向け文面に管理者向け注意点が混ざっていないか
- センシティブ情報を直接表示していないか

---

## 10. 状態遷移

### 10.1 Event.status

```txt
draft
  ↓
setup_approved
  ↓
collecting_answers
  ↓
ready_to_generate
  ↓
group_generated
  ↓
confirmed
  ↓
published
```

公開取り消し：

```txt
published → confirmed
```

### 10.2 EventParticipant.status

```txt
joined → answered → grouped
joined → withdrawn
answered → withdrawn
withdrawn → joined / answered
```

再参加時：

- 過去回答がある場合：`withdrawn` → `answered`
- 過去回答がない場合：`withdrawn` → `joined`

### 10.3 GroupResult.status

```txt
draft → confirmed → published
```

再生成で使わなくなった案：

```txt
draft → discarded
```

公開取り消し：

```txt
published → confirmed
```

---

## 11. ログ・セキュリティ

### 11.1 Cloud Loggingに出すもの

- API名
- ステータス
- エラー種別
- 処理時間
- eventId
- organizationId
- agentType

### 11.2 Cloud Loggingに出さないもの

- 参加者の自由記述
- メールアドレス
- AIプロンプト全文
- AI出力全文
- センシティブ情報の可能性がある内容

### 11.3 認証・APIキー管理

- Gemini呼び出しはVertex AI経由で行う。APIキーは使用しない
- ローカル開発は `gcloud auth application-default login` でADC認証を使用する
- Cloud Run本番はサービスアカウントに `roles/aiplatform.user` を付与して自動認証する
- `.env` とサービスアカウントキーファイルはGit管理しない
- Gemini呼び出しはフロントエンドから直接行わない。必ずExpress API経由とする
- その他の外部APIキーが必要な場合はSecret Managerで管理する
