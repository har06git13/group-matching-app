# もうじゅうがりAIこうよ 実装計画書

最終更新: 2026年6月26日

## 1. ドキュメント概要

### 1.1 目的

本ドキュメントは、「もうじゅうがりAIこうよ」のMVPを実装するための実装計画書である。

要件定義書・詳細設計書で定義した内容を、Claude CodeなどのAI開発支援ツールが順番に実装しやすいように、Phase単位の作業計画へ分解する。

本ドキュメントでは、以下を明確にする。

- 実装する順番
- 各Phaseで作る画面
- 各Phaseで作るAPI
- 各Phaseで扱うFirestoreデータ
- 完了条件
- 人間側で必要な操作
- MVPでやること / やらないこと

---

## 2. 参照ドキュメント

実装時は以下を参照する。

```txt
AGENTS.md
docs/01_requirements.md
docs/02_detail_design.md
docs/03_implementation_plan.md
docs/DESIGN.md
docs/setup_guide.md
```

別途データ構造専用ファイルは参照しない。  
Firestore構造やAPI設計は `docs/02_detail_design.md` を正とする。

---

## 3. 実装方針

### 3.1 MVPで最優先する価値

MVPでは、以下の一連の導線が動くことを最優先する。

```txt
Googleログイン
↓
団体登録
↓
アドミン権限付与
↓
イベント作成
↓
AIによる質問・基準提案
↓
管理者による承認
↓
参加者がイベントIDで参加
↓
参加者が質問回答
↓
AIによる回答分析
↓
AIによるグループ生成
↓
管理者が確定・公開
↓
参加者が結果確認
```

### 3.2 実装の進め方

- Phase順に実装する。
- 各Phaseごとに、最低限の動作確認を行う。
- 先に見た目を作り込みすぎず、まずデータが保存・取得できる状態を作る。
- AI処理は最初から完璧を目指さず、JSON出力とバリデーションを優先する。
- デモに不要な将来拡張は後回しにする。
- UIは `docs/DESIGN.md` の方針に沿う。

### 3.3 完了条件の扱い

各Phaseの「完了条件」は、Claude Codeが実装後にテスト・動作確認するときの確認項目として扱う。

完了条件には、以下を含める。

- 実装した機能が仕様どおり動くこと
- 必要なデータがFirestoreに保存・取得できること
- APIが想定どおり返ること
- 画面導線が壊れていないこと
- 型チェック・lint・buildなど、実行可能な確認コマンドが通ること

Firebase / Google Cloud / Secret Manager / Cloud Run など、人間側の設定が未完了で確認できない項目は、未確認理由と人間側に必要な操作を作業完了報告に明記する。

### 3.4 実装時に迷った場合の優先順位

```txt
1. docs/01_requirements.md
2. docs/02_detail_design.md
3. docs/03_implementation_plan.md
4. AGENTS.md
5. docs/DESIGN.md
6. docs/setup_guide.md
```

ただし、UI文言・見た目に関しては `docs/DESIGN.md` を優先する。  
Git運用・作業報告・Issueコメント運用に関しては `AGENTS.md` を優先する。

---

## 4. 実装Phase一覧

| Phase | 内容 | 目的 |
| --- | --- | --- |
| Phase 0 | プロジェクト初期構築 | React + Express + TypeScriptの土台を作る |
| Phase 1 | 認証・共通レイアウト | Googleログインと共通画面を作る |
| Phase 2 | ユーザー・団体・権限 | 団体登録、owner/admin/user管理を作る |
| Phase 3 | イベント作成・参加 | イベントID発行、参加導線を作る |
| Phase 4 | AIセットアップ | 質問項目・基準のAI提案と承認を作る |
| Phase 5 | 参加者回答 | 参加者が質問へ回答できるようにする |
| Phase 6 | 回答分析・グループ生成 | AI分析とグループ案生成を作る |
| Phase 7 | 確定・公開・結果表示 | 管理者公開、公開取り消し、参加者結果確認を作る |
| Phase 8 | デモ調整・エラー処理 | デモに耐える品質へ整える |
| Phase 9 | Cloud Runデプロイ | Google Cloud上で動かす |

---

## 5. Phase 0: プロジェクト初期構築

### 5.1 目的

React + Express + TypeScript のモノレポ構成を作り、ローカルで起動できる状態にする。

### 5.2 作るもの

```txt
project-root/
├ AGENTS.md
├ README.md
├ package.json
├ tsconfig.json
├ Dockerfile
├ .env.example
├ .gitignore
├ docs/
├ apps/
│  ├ web/
│  └ api/
└ packages/
   └ shared/
```

主要設定：

- npm workspaceまたは類似構成
- TypeScript設定
- Vite設定
- Express起動設定
- ESLint / Prettierは余裕があれば導入
- `.env.example`
- `.gitignore`

### 5.3 人間側で必要な操作

- Node.jsをインストールする。
- npm installを実行する。
- ローカル起動確認を行う。

詳細は `docs/setup_guide.md` を参照する。

### 5.4 完了条件

- [ ] `npm install` が成功する。
- [ ] `npm run dev` でweb/apiを起動できる。
- [ ] Reactのトップページが表示される。
- [ ] ExpressのヘルスチェックAPIが返る。
- [ ] TypeScriptの型チェックが通る。

---

## 6. Phase 1: 認証・共通レイアウト

### 6.1 目的

Firebase AuthのGoogleログインを実装し、ログイン前後の基本画面を作る。

### 6.2 作る画面

| パス | 画面 | 内容 |
| --- | --- | --- |
| `/` | トップページ | サービス説明、Googleログインボタン |
| `/home` | ログイン後ホーム | イベントID入力、管理者画面導線、団体登録導線 |
| `/nickname` | ニックネーム設定 | アカウント共通ニックネーム設定 |

### 6.3 作るAPI

| Method | Path | 内容 |
| --- | --- | --- |
| GET | `/api/health` | ヘルスチェック |
| GET | `/api/me` | ログインユーザー情報取得 |
| PUT | `/api/me` | ニックネーム更新 |

### 6.4 Firestore

| コレクション | 内容 |
| --- | --- |
| `users` | Firebase Auth UIDに紐づくユーザー情報 |

### 6.5 人間側で必要な操作

- Firebaseプロジェクトを作成する。
- Firebase AuthでGoogleログインを有効化する。
- Firebase Web Appの設定値を取得し、`.env` に設定する。

詳細は `docs/setup_guide.md` を参照する。

### 6.6 完了条件

- [ ] Googleログインできる。
- [ ] ログイン後 `/home` に遷移する。
- [ ] API呼び出し時にFirebase IDトークンが送信される。
- [ ] Express側でFirebase IDトークンを検証できる。
- [ ] `users/{uid}` が作成・更新される。
- [ ] ニックネームを保存できる。

---

## 7. Phase 2: ユーザー・団体・権限

### 7.1 目的

団体登録、団体メンバー管理、owner/admin/userのロール管理を実装する。

### 7.2 作る画面

| パス | 画面 | 内容 |
| --- | --- | --- |
| `/organizations/new` | 団体登録 | 団体作成、作成者をownerにする |
| `/admin` | 管理者トップ | 管理可能団体一覧 |
| `/admin/organizations/:organizationId` | 団体詳細 | 団体情報、イベント一覧 |
| `/admin/organizations/:organizationId/edit` | 団体情報編集 | ownerのみ |
| `/admin/organizations/:organizationId/members` | メンバー・権限管理 | ownerのみ |

### 7.3 作るAPI

| Method | Path | 内容 |
| --- | --- | --- |
| POST | `/api/organizations` | 団体作成 |
| GET | `/api/organizations/mine` | 自分が所属する団体一覧 |
| GET | `/api/admin/organizations` | 管理可能団体一覧 |
| GET | `/api/admin/organizations/:organizationId` | 団体詳細取得 |
| PUT | `/api/admin/organizations/:organizationId` | 団体情報更新 |
| GET | `/api/admin/organizations/:organizationId/members` | メンバー一覧取得 |
| PUT | `/api/admin/organizations/:organizationId/members/:uid/role` | ロール変更 |

### 7.4 Firestore

| コレクション | 内容 |
| --- | --- |
| `organizations` | 団体情報 |
| `organizationMembers` | 団体とユーザー、ロール、団体内表示番号の紐づけ |

### 7.5 重要ルール

- 団体登録はログイン済みユーザーなら誰でもできる。
- 団体作成者は自動的に `owner` になる。
- 団体ロールは `owner / admin / user` の3種類のみ。
- `headAdmin` や `headAdminUid` は使用しない。
- 団体情報編集とロール変更は `owner` のみ。

### 7.6 完了条件

- [ ] ログイン済みユーザーが団体登録できる。
- [ ] 団体作成者が `owner` として `organizationMembers` に保存される。
- [ ] ownerが団体情報を編集できる。
- [ ] ownerがメンバーのroleを変更できる。
- [ ] admin/userは団体情報編集・ロール変更ができない。
- [ ] owner/adminのみ管理者画面に入れる。

---

## 8. Phase 3: イベント作成・参加

### 8.1 目的

アドミン以上がイベントを作成し、参加者がイベントIDを入力して参加できる導線を作る。

### 8.2 作る画面

| パス | 画面 | 内容 |
| --- | --- | --- |
| `/admin/organizations/:organizationId/events/new` | イベント作成 | イベント情報入力、イベントID自動生成 |
| `/admin/events/:eventId` | イベント詳細 | イベント状態、イベントIDコピー、操作導線 |
| `/home` | ログイン後ホーム | イベントID入力から参加 |

### 8.3 作るAPI

| Method | Path | 内容 |
| --- | --- | --- |
| POST | `/api/admin/organizations/:organizationId/events` | イベント作成 |
| GET | `/api/admin/events/:eventId` | イベント詳細取得 |
| PUT | `/api/admin/events/:eventId` | イベント情報更新 |
| PUT | `/api/admin/events/:eventId/assigned-admin` | 担当アドミン変更 |
| GET | `/api/admin/events/:eventId/participants` | 参加者一覧・回答状況取得 |
| POST | `/api/admin/events/:eventId/participants/:uid/withdraw` | 管理者による参加取り消し（Should） |
| POST | `/api/events/:eventId/join` | イベント参加 |
| POST | `/api/events/:eventId/withdraw` | 参加取り消し |
| POST | `/api/events/:eventId/rejoin` | 再参加 |
| GET | `/api/me/events` | 自分の参加イベント一覧 |

### 8.4 Firestore

| コレクション | 内容 |
| --- | --- |
| `events` | イベント情報 |
| `eventParticipants` | イベント参加情報 |
| `organizationMembers` | 団体初参加時のmemberNumber付与 |
| `participantAnswers` | 回答状況表示に必要な場合のみ参照 |

### 8.5 重要ルール

- eventIdはサーバー側で自動生成する。
- イベント作成者を `assignedAdminUid` に設定する。
- `assignedAdminUid` はイベント担当者であり、団体ロールではない。
- 団体初参加のユーザーには `memberNumber` を自動付与する。
- 参加取り消し時も回答は削除しない。
- `withdrawn` はグループ生成対象から除外する。
- 参加取り消しと再参加はMustとして実装する。
- 管理者による参加取り消しはShould扱いで、MVP必須ではない。
- 参加者一覧・回答状況表示は管理者画面の基本機能として実装する。

### 8.6 完了条件

- [ ] owner/adminがイベント作成できる。
- [ ] イベントIDが自動生成される。
- [ ] 作成者が `assignedAdminUid` になる。
- [ ] ログイン済みユーザーがイベントIDで参加できる。
- [ ] 団体初参加時に `organizationMembers` が作成される。
- [ ] イベント参加情報が `eventParticipants` に保存される。
- [ ] 参加取り消し・再参加ができる。
- [ ] 管理者がイベント参加者一覧と回答状況を確認できる。

---

## 9. Phase 4: AIセットアップ

### 9.1 目的

管理者の入力をもとに、AIが参加者への質問項目とグループ分け基準を提案し、担当アドミンまたはオーナーが編集・承認できるようにする。

### 9.2 作る画面

| パス | 画面 | 内容 |
| --- | --- | --- |
| `/admin/events/:eventId/setup` | AIセットアップ | 管理者入力、AI提案、編集、承認 |

### 9.3 作るAPI

| Method | Path | 内容 |
| --- | --- | --- |
| POST | `/api/admin/events/:eventId/ai/setup` | AIによる質問・基準提案 |
| GET | `/api/admin/events/:eventId/setup` | 質問・基準案取得 |
| PUT | `/api/admin/events/:eventId/setup` | 質問・基準案編集 |
| POST | `/api/admin/events/:eventId/setup/approve` | 質問・基準承認 |

### 9.4 Firestore

| コレクション | 内容 |
| --- | --- |
| `eventQuestions` | 質問項目 |
| `groupingCriteria` | グループ分け基準 |
| `aiExecutionLogs` | AI実行ログ |

### 9.5 人間側で必要な操作

- Google CloudプロジェクトでGemini Enterprise Agent Platform（旧 Vertex AI API）を有効化する。
- ローカル開発では `gcloud auth application-default login` を実行しADC認証を設定する。
- `.env` に `GOOGLE_CLOUD_PROJECT`（プロジェクトID）と `GOOGLE_CLOUD_LOCATION`（例: `asia-northeast1`）を設定する。
- Gemini APIキーは不要。

### 9.6 完了条件

- [ ] assignedAdminのみAIセットアップを実行できる（owner であっても担当でなければ不可）。
- [ ] AIがJSON形式で質問項目・基準を返す。
- [ ] API側でJSONパース・バリデーションできる。
- [ ] 提案結果がFirestoreに保存される。
- [ ] 管理者が質問項目・基準を編集できる。
- [ ] 管理者が承認できる。
- [ ] 承認後、イベント状態が `setup_approved` または `collecting_answers` に進む。

---

## 10. Phase 5: 参加者回答

### 10.1 目的

参加者が承認済み質問へ回答できるようにする。

### 10.2 作る画面

| パス | 画面 | 内容 |
| --- | --- | --- |
| `/participant/events/:eventId/questions` | 質問回答 | 質問一覧、回答フォーム、送信 |

### 10.3 作るAPI

| Method | Path | 内容 |
| --- | --- | --- |
| GET | `/api/participant/events/:eventId/questions` | 質問取得 |
| GET | `/api/participant/events/:eventId/answers/me` | 自分の回答取得 |
| PUT | `/api/participant/events/:eventId/answers/me` | 回答保存・更新 |

### 10.4 Firestore

| コレクション | 内容 |
| --- | --- |
| `eventQuestions` | 承認済み質問 |
| `participantAnswers` | 回答 |
| `eventParticipants` | 回答状態 |
| `analyzedAnswers` | AI分析結果 |

### 10.5 重要ルール

- 参加者向け画面はスマホメインで作る。
- 質問文、選択肢、次へ進むボタンを優先表示する。
- 回答保存後、可能であればAI分析を実行する。
- AI分析が失敗しても回答保存自体は失敗扱いにしない。
- 回答編集はShould扱いで、MVP必須ではない。ただし実装する場合は同じ保存APIで更新できるようにする。

### 10.6 完了条件

- [ ] 参加者が質問を確認できる。
- [ ] 参加者が回答を保存できる。
- [ ] 回答後、`eventParticipants.status` が `answered` になる。
- [ ] 回答が `participantAnswers` に保存される。
- [ ] 回答保存後、AI分析を実行できる。
- [ ] AI分析結果を `analyzedAnswers` に保存できる。

---

## 11. Phase 6: 回答分析・グループ生成

### 11.1 目的

参加者回答のAI分析結果と承認済み基準をもとに、AIがグループ案を生成できるようにする。

### 11.2 作る画面

| パス | 画面 | 内容 |
| --- | --- | --- |
| `/admin/events/:eventId/groups` | グループ案管理 | 生成、再生成、グループ案確認 |

### 11.3 作るAPI

| Method | Path | 内容 |
| --- | --- | --- |
| POST | `/api/admin/events/:eventId/groups/generate` | グループ案生成 |
| GET | `/api/admin/events/:eventId/groups` | グループ案一覧取得 |

### 11.4 Firestore

| コレクション | 内容 |
| --- | --- |
| `eventParticipants` | 生成対象参加者 |
| `participantAnswers` | 参加者回答 |
| `analyzedAnswers` | AI分析結果 |
| `groupingCriteria` | 承認済み基準 |
| `groupResults` | グループ生成結果 |
| `aiExecutionLogs` | AI実行ログ |

### 11.5 重要ルール

- `withdrawn` の参加者を除外する。
- 未分析回答がある場合は、グループ生成前に分析する。
- 参加者の重複・未割当を検証する。
- 存在しないUIDが含まれていないか検証する。
- `currentGenerationCount` は生成成功時のみ加算する。
- 最大3回まで生成できる。
- 公開後は再生成できない。

### 11.6 完了条件

- [ ] assignedAdminのみグループ生成できる（owner であっても担当でなければ不可）。
- [ ] withdrawn参加者が除外される。
- [ ] 未分析回答があれば生成前に分析される。
- [ ] AIがJSON形式でグループ案を返す。
- [ ] グループ案のバリデーションが実行される。
- [ ] `groupResults` に保存される。
- [ ] `currentGenerationCount` が正しく増える。
- [ ] 4回目以降の生成がブロックされる。

---

## 12. Phase 7: 確定・公開・結果表示

### 12.1 目的

管理者がグループ案を確定・公開し、参加者が公開済み結果を確認できるようにする。

### 12.2 作る画面

| パス | 画面 | 内容 |
| --- | --- | --- |
| `/admin/events/:eventId/groups` | グループ結果管理 | 確定、公開、公開取り消し |
| `/participant/events/:eventId/result` | 参加者結果 | 自分のグループ、共通点、会話スターター |

### 12.3 作るAPI

| Method | Path | 内容 |
| --- | --- | --- |
| POST | `/api/admin/events/:eventId/groups/:groupResultId/confirm` | グループ案確定 |
| POST | `/api/admin/events/:eventId/groups/:groupResultId/publish` | グループ公開 |
| POST | `/api/admin/events/:eventId/groups/:groupResultId/unpublish` | 公開取り消し |
| GET | `/api/participant/events/:eventId/result` | 参加者向け結果取得 |

### 12.4 Firestore

| コレクション | 内容 |
| --- | --- |
| `groupResults` | 確定・公開状態 |
| `events` | イベント状態 |

### 12.5 重要ルール

- 確定・公開はAIではなく管理者が行う。
- 参加者向けには管理者向け注意点を出さない。
- 参加者向けには前向きな共通点・会話スターターを表示する。
- 公開取り消しはMustとして実装する。
- 公開取り消し後はイベント状態を `confirmed` に戻し、参加者画面では結果を非表示にする。

### 12.6 完了条件

- [ ] assignedAdminのみグループ案を確定できる（owner であっても担当でなければ不可）。
- [ ] assignedAdminのみグループ結果を公開できる（owner であっても担当でなければ不可）。
- [ ] 公開後、イベント状態が `published` になる。
- [ ] 参加者が自分のグループ結果を確認できる。
- [ ] 参加者向け画面に管理者向け注意点が表示されない。
- [ ] 公開取り消しができる。
- [ ] 公開取り消し後、イベント状態が `confirmed` に戻る。
- [ ] 公開取り消し後、参加者画面で結果が非表示になる。

---

## 13. Phase 8: デモ調整・エラー処理

### 13.1 目的

デモで一連の流れが自然に見えるように、UI調整、エラーハンドリング、空状態表示を整える。

### 13.2 作るもの

- ローディング表示
- 空状態表示
- エラー表示
- 権限エラー表示
- AI失敗時の再試行導線
- 画面文言調整
- レスポンシブ調整
- デモ用サンプルデータ作成スクリプト（余裕があれば）

### 13.3 完了条件

- [ ] 主要導線で迷う画面がない。
- [ ] エラー時にユーザーを責めない文言が表示される。
- [ ] 参加者向け画面がスマホで見やすい。
- [ ] 管理者向け画面がPCとスマホで使える。
- [ ] `docs/DESIGN.md` の配色・余白・文言トーンが反映されている。
- [ ] デモシナリオを一通り実行できる。

---

## 14. Phase 9: Cloud Runデプロイ

### 14.1 目的

Cloud Run上でReact + Expressの1コンテナ構成を動かす。

### 14.2 人間側で必要な操作

- Google Cloudプロジェクト確認
- Cloud Run API有効化
- Artifact Registry API有効化
- Cloud Build API有効化
- **Gemini Enterprise Agent Platform有効化**（旧 Vertex AI API）
- **Cloud RunのサービスアカウントにVertex AI利用権限を付与する（`roles/aiplatform.user`）**
- Secret Manager API有効化（外部APIキーが必要な場合のみ）
- Firebase Authの承認済みドメイン設定

詳細は `docs/setup_guide.md` を参照する。

### 14.3 完了条件

- [ ] `npm run build` が成功する。
- [ ] Dockerイメージをビルドできる。
- [ ] Cloud Runへデプロイできる。
- [ ] Cloud Run URLでトップページが表示される。
- [ ] `/api/health` が返る。
- [ ] Googleログインできる。
- [ ] Firestoreへ保存できる。
- [ ] Gemini Enterprise Agent Platform経由でGeminiを呼べる。
- [ ] サービスアカウントの権限でAI処理が動く。

---

## 15. MVP優先順位

### 15.1 Must

- Googleログイン
- ユーザー情報保存
- 団体登録
- owner/admin/userロール管理
- イベント作成
- eventId自動生成
- イベント参加
- 参加取り消し
- 再参加
- AIセットアップ
- 質問・基準承認
- 参加者回答
- 回答AI分析
- グループ生成
- グループ確定
- グループ公開
- 公開取り消し
- 参加者向け結果表示
- Cloud Runデプロイ

### 15.2 Should

- 回答編集
- 管理者による参加取り消し
- グループ案の手動微調整
- デモ用サンプルデータ投入
- AI失敗時の再試行UI
- 管理者画面の表フィルタ

### 15.3 Could

- QRコード参加
- 招待リンク
- 受付期間設定
- 複数オーナー
- オーナー譲渡
- より高度な分析レポート

### 15.4 やらない

- メールアドレス・パスワードログイン
- 参加者IDログイン
- 多要素認証
- ADK / Agent Runtime / MCP の本格導入
- 課金
- 複数プロバイダ認証

---

## 16. デモ確認シナリオ

1. Googleログインする。
2. ニックネームを設定する。
3. 団体を登録する。
4. 団体作成者がownerになる。
5. ownerが別ユーザーをadminにする。
6. owner/adminがイベントを作成する。
7. eventIdが自動生成される。
8. 管理者がAIセットアップを実行する。
9. AI提案された質問・基準を確認・承認する。
10. 参加者がeventIdで参加する。
11. 参加者が質問に回答する。
12. AIが回答を分析する。
13. 管理者がグループ案を生成する。
14. 管理者がグループ案を確定する。
15. 管理者が結果を公開する。
16. 参加者が結果を確認する。
17. 管理者が公開取り消しする。
18. 参加者画面で結果が非表示になる。
