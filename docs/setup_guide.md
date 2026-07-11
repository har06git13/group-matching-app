# もうじゅうがりAIこうよ setup_guide.md

最終更新: 2026年6月26日

## 1. このファイルの目的

このファイルは、「もうじゅうがりAIこうよ」を実装・起動・デプロイするために、人間側で必要な操作をまとめる手順書である。

Claude Codeだけでは完了できない以下の作業を扱う。

- ローカル環境準備
- Firebaseプロジェクト作成
- Firebase Auth設定
- Firestore設定
- Firebase Admin SDK設定
- Vertex AI / Gemini設定（ADC認証）
- Secret Manager設定
- Cloud Runデプロイ
- `.env` 作成

APIキーや秘密情報は、チャットやGitHubに貼らないこと。

---

## 2. 全体の流れ

```txt
1. ローカル環境を準備する
2. Firebaseプロジェクトを作る
3. Firebase AuthでGoogleログインを有効化する
4. Firestoreを有効化する
5. Firebase Web App設定を取得する
6. Firebase Admin SDK用の設定を準備する
7. Google CloudでGemini Enterprise Agent Platformを有効化する
8. gcloud auth application-default login でADC認証を設定する
9. ローカル用 .env を作る
9. ローカルで起動確認する
10. Google CloudでCloud Run関連APIを有効化する
11. Secret ManagerにAPIキーを登録する
12. Cloud Runへデプロイする
```

---

## 3. ローカル環境準備

### 3.1 必要なもの

- Node.js
- npm
- Git
- Googleアカウント
- Firebase / Google Cloudを操作できる権限
- GitHub CLI（Issueコメント投稿まで行う場合）

### 3.2 確認コマンド

PowerShellで以下を実行する。

```powershell
node -v
npm -v
git --version
gh --version
```

`gh` はGitHub Issueへのコメント投稿をCLIから行う場合に使う。  
未導入でも、Issueコメント本文をコピペする運用なら必須ではない。

### 3.3 依存関係インストール

```powershell
npm install
```

### 3.4 ローカル起動

実装後、以下のようなコマンドで起動する想定。

```powershell
npm run dev
```

実際のコマンドは、Claude Codeが作成する `package.json` に合わせる。

---

## 4. Firebaseプロジェクト作成

### 4.1 目的

Firebase AuthとFirestoreを使うために、Firebaseプロジェクトを作成する。

### 4.2 手順

1. Firebase Consoleを開く。
2. 「プロジェクトを追加」を選択する。
3. プロジェクト名を入力する。
4. Google AnalyticsはMVPでは必須ではないため、不要なら無効でよい。
5. プロジェクトを作成する。

### 4.3 完了後に確認すること

- Firebaseプロジェクトが作成されている。
- プロジェクトIDを確認できる。

---

## 5. Firebase Auth設定

### 5.1 目的

Googleログインを有効化する。

### 5.2 手順

1. Firebase Consoleで対象プロジェクトを開く。
2. 左メニューから「Authentication」を開く。
3. 「始める」を押す。
4. 「Sign-in method」を開く。
5. Googleを選択する。
6. Googleログインを有効にする。
7. サポートメールを選択する。
8. 保存する。

### 5.3 完了後に確認すること

- Googleログインが有効になっている。
- ローカル開発URLが必要な場合、承認済みドメインに `localhost` が含まれている。

---

## 6. Firestore設定

### 6.1 目的

団体、イベント、参加者回答、グループ結果などを保存するFirestoreを有効化する。

### 6.2 手順

1. Firebase Consoleで対象プロジェクトを開く。
2. 左メニューから「Firestore Database」を開く。
3. 「データベースの作成」を押す。
4. MVPではまずテストモードで開始してもよい。
5. リージョンを選択する。
6. 作成する。

### 6.3 注意

MVP初期はAPI側で認可を行うため、Firestoreへの直接アクセスはできるだけ避ける。

本番提出前には、Firestoreルールを見直す。

---

## 7. Firebase Web App設定

### 7.1 目的

React側からFirebase Authを使うために、Web App設定値を取得する。

### 7.2 手順

1. Firebase Consoleでプロジェクト設定を開く。
2. 「マイアプリ」からWebアプリを追加する。
3. アプリ名を入力する。
4. Firebase Hostingは今回は必須ではない。
5. 表示されたFirebase設定値を確認する。

### 7.3 `.env` に設定する値

`.env.example` に合わせて、以下のような値をローカルの `.env` に入れる。

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

### 7.4 注意

Firebase Web App設定値は、Firebase Authの初期化に使う値であり、Gemini APIキーとは扱いが違う。

ただし、`.env` はGitに含めない。

---

## 8. Firebase Admin SDK設定

### 8.1 目的

Express API側でFirebase IDトークンを検証する。

### 8.2 ローカル開発での方法

以下のどちらかを使う。

#### 方法A: Application Default Credentialsを使う

Google Cloud CLIを使える場合はこちらが扱いやすい。

```powershell
gcloud auth application-default login
```

#### 方法B: サービスアカウントキーを使う

1. Google Cloud ConsoleでIAMと管理を開く。
2. サービスアカウントを作成する。
3. Firebase Admin SDKに必要な権限を付ける。
4. JSONキーを作成する。
5. JSONキーはGit管理しない場所に保存する。
6. `.env` にパスを設定する。

例：

```env
GOOGLE_APPLICATION_CREDENTIALS=C:\path\to\service-account.json
```

### 8.3 注意

- サービスアカウントキーJSONをGitに含めない。
- チャットに貼らない。
- `.gitignore` に含める。

---

## 9. Vertex AI / Gemini設定（ADC認証）

### 9.1 目的

AIによる質問生成、回答分析、グループ生成を行うために、Vertex AI / Gemini Enterprise Agent Platformを使用できる状態にする。

Google Cloudプロジェクトに紐づく認証を使用するため、**Gemini APIキーは不要**。

### 9.2 Google CloudでGemini Enterprise Agent Platformを有効化する

> **注意**: Google Cloud ConsoleではVertex AI APIが「Gemini Enterprise Agent Platform」という名称で表示されるようになった。検索する際は `Gemini Enterprise Agent Platform` または `aiplatform` で検索する。

1. Google Cloud Consoleを開く。
2. 対象プロジェクト（`group-matching-app-6f7b8`）を選択する。
3. 「APIとサービス」→「APIを有効にする」を開く。
4. `Gemini Enterprise Agent Platform` を検索して有効化する（見つからない場合は `aiplatform` で検索する）。

### 9.3 ローカル開発：ADC認証を設定する

ローカル開発では、`gcloud` CLIでADC（Application Default Credentials）を設定する。

```powershell
gcloud auth application-default login
```

ブラウザでGoogleアカウントの認証が求められる。対象プロジェクトにアクセス権限があるアカウントでログインする。

設定後、Express APIはADCを自動的に使用してVertex AIを呼び出す。APIキーの手動設定は不要。

### 9.4 ローカル用 `.env` に設定する値

```env
GOOGLE_CLOUD_PROJECT=group-matching-app-6f7b8
GOOGLE_CLOUD_LOCATION=asia-northeast1
```

`GEMINI_API_KEY` は不要。`.env` に含めない。

### 9.5 Cloud Run本番：サービスアカウント権限設定

Cloud Runのサービスアカウントに `roles/aiplatform.user` を付与する。

```powershell
gcloud projects add-iam-policy-binding group-matching-app-6f7b8 `
  --member="serviceAccount:<CLOUD_RUN_SA>@group-matching-app-6f7b8.iam.gserviceaccount.com" `
  --role="roles/aiplatform.user"
```

Cloud Run上では、サービスアカウントの権限で自動的にVertex AIへ認証される。

### 9.6 注意

- Gemini APIキーをコードや `.env` に書かない。
- フロントエンドからVertex AI / Gemini APIを直接呼ばない。
- Express API側からのみ呼ぶ。

---

## 10. `.env` 作成

### 10.1 目的

ローカル開発で必要な設定値を読み込む。

### 10.2 手順

`.env.example` をコピーして `.env` を作成する。

```powershell
Copy-Item .env.example .env
```

`.env` に必要な値を入力する。

例：

```env
NODE_ENV=development
PORT=8080

VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=

FIREBASE_PROJECT_ID=
GOOGLE_APPLICATION_CREDENTIALS=

GOOGLE_CLOUD_PROJECT=group-matching-app-6f7b8
GOOGLE_CLOUD_LOCATION=asia-northeast1
```

`GEMINI_API_KEY` は不要。Vertex AI / ADC認証を使用するため設定しない。

### 10.3 注意

`.env` はGit管理しない。

`.env.example` にはキー名だけを書き、実際の値は入れない。

---

## 11. Secret Manager設定

### 11.1 Secret Managerとは

Secret Managerは、外部APIキーなどの秘密情報をGoogle Cloud上で安全に保存するためのサービスである。

Vertex AI / Gemini呼び出しはADC/サービスアカウントで認証するため、**GeminiのAPIキーをSecret Managerに登録する必要はない**。

将来、外部APIキー（SMS送信サービスなど）が必要になった場合にSecret Managerを使用する。

### 11.2 手順（外部APIキーが必要になった場合）

1. Google Cloud Consoleで対象プロジェクトを開く。
2. Secret Manager APIを有効化する。
3. Secret Managerを開く。
4. 「シークレットを作成」を押す。
5. 名前と値を入力して作成する。

### 11.3 Cloud Runから読めるようにする

Cloud Runのサービスアカウントに読み取り権限を付ける。

```txt
roles/secretmanager.secretAccessor
```

### 11.4 注意

- Secretの値をチャットやGitHubに貼らない。
- Secret名は共有してよいが、Secret値は共有しない。

---

## 12. Cloud Runデプロイ

### 12.1 Cloud Runとは

Cloud Runは、Dockerコンテナ化したWebアプリやAPIをGoogle Cloud上で動かすサービスである。

今回の構成では、Cloud RunがReactとExpressを自動で見分けるわけではない。

プロジェクト側で以下を行う。

1. Reactをビルドして静的ファイルにする。
2. Express APIをビルドする。
3. Expressが `/api/*` をAPIとして処理する。
4. ExpressがReactのビルド済みファイルを配信する。
5. `/api/*` 以外はReact Router用に `index.html` を返す。

### 12.2 必要なAPI

Google Cloud Consoleで以下を有効化する。

- Cloud Run API
- Artifact Registry API
- Cloud Build API
- **Gemini Enterprise Agent Platform**（旧 Vertex AI API、`aiplatform.googleapis.com`）
- Secret Manager API（外部APIキーが必要な場合のみ）
- Firestore API

### 12.3 デプロイの大まかな流れ

Viteのビルドは `docker build` 時に行われる。Firebase設定値はバンドルに埋め込まれるため、`--build-arg` で渡す。

```powershell
# ローカルでビルド確認
npm run build

# Dockerイメージをビルド（VITE_* を --build-arg で渡す）
docker build -t moju-ai . `
  --build-arg VITE_FIREBASE_API_KEY=<値> `
  --build-arg VITE_FIREBASE_AUTH_DOMAIN=<値> `
  --build-arg VITE_FIREBASE_PROJECT_ID=<値> `
  --build-arg VITE_FIREBASE_STORAGE_BUCKET=<値> `
  --build-arg VITE_FIREBASE_MESSAGING_SENDER_ID=<値> `
  --build-arg VITE_FIREBASE_APP_ID=<値>
```

`gcloud run deploy --source .` を使う場合：

```powershell
gcloud run deploy moju-ai `
  --source . `
  --region asia-northeast1 `
  --allow-unauthenticated `
  --build-env-vars "VITE_FIREBASE_API_KEY=<値>,VITE_FIREBASE_AUTH_DOMAIN=<値>,VITE_FIREBASE_PROJECT_ID=<値>,VITE_FIREBASE_STORAGE_BUCKET=<値>,VITE_FIREBASE_MESSAGING_SENDER_ID=<値>,VITE_FIREBASE_APP_ID=<値>"
```

### 12.4 環境変数・Secret設定

**ビルド時変数**（`--build-arg` で渡す、ランタイムには不要）：

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

**ランタイム変数**（Cloud Run サービスの「変数とシークレット」に設定）：

```env
NODE_ENV=production
GOOGLE_CLOUD_PROJECT=
GOOGLE_CLOUD_LOCATION=asia-northeast1
```

Vertex AI呼び出しはサービスアカウントのADCで自動認証されるため、APIキーの設定は不要。

Cloud RunのサービスアカウントにVertex AIの利用権限が付いていれば動作する（セクション9.5参照）。

### 12.5 デプロイ後の確認

- Cloud Run URLを開く。
- トップページが表示される。
- `/api/health` が返る。
- Googleログインできる。
- Firestoreへ保存できる。
- Gemini Enterprise Agent Platform経由でGemini呼び出しができる。

---

## 13. GitHub CLI設定

### 13.1 目的

Claude Codeが、明示許可を得た場合に既存Issueへ作業記録コメントを投稿できるようにする。

### 13.2 ログイン確認

```powershell
gh auth status
```

ログインしていない場合：

```powershell
gh auth login
```

### 13.3 既存Issueの確認

```powershell
gh issue list
```

### 13.4 既存Issueへのコメント投稿

Claude Codeがコメント本文を `tmp/issue-comment.md` などに作成した場合、以下で投稿できる。

```powershell
gh issue comment 12 --body-file .\tmp\issue-comment.md
```

投稿は、ユーザーがIssue番号またはIssue URLを指定し、明示的に許可した場合のみ行う。

---

## 14. よくある詰まりポイント

### 14.1 Googleログイン後に戻ってこない

確認すること：

- Firebase AuthでGoogleログインが有効か。
- 承認済みドメインに開発URLが含まれているか。
- Firebase Web App設定値が `.env` に入っているか。
- `VITE_` prefixが付いているか。

### 14.2 APIで401になる

確認すること：

- React側でFirebase IDトークンを送っているか。
- `Authorization: Bearer <token>` の形式になっているか。
- Express側のFirebase Admin SDK初期化が成功しているか。
- `FIREBASE_PROJECT_ID` が正しいか。

### 14.3 Firestoreに保存できない

確認すること：

- Firestoreが有効化されているか。
- サービスアカウントに権限があるか。
- コレクション名が設計書と一致しているか。
- Firestoreルールで拒否されていないか。

### 14.4 Vertex AI / Gemini呼び出しが失敗する

確認すること：

- ローカル：`gcloud auth application-default login` を実行済みか。
- ローカル：`GOOGLE_CLOUD_PROJECT` が `.env` に設定されているか。
- Google CloudでGemini Enterprise Agent Platform（旧 Vertex AI API）が有効化されているか。
- Cloud Run本番：サービスアカウントに `roles/aiplatform.user` が付いているか。
- `GOOGLE_CLOUD_LOCATION` が正しいリージョンになっているか（例: `asia-northeast1`）。
- AI出力がJSON形式になっているか。

### 14.5 Cloud RunでReact RouterのURL直アクセスが404になる

確認すること：

- Expressが `/api/*` 以外で `index.html` を返しているか。
- Reactのビルド成果物パスが正しいか。
- 静的ファイル配信設定が正しいか。

---

## 15. Claude Codeに人間側操作を依頼されたときの返答メモ

Claude Codeから「この設定をしてください」と言われた場合、以下の形式で情報を返す。

```txt
完了した操作:
- Firebase AuthでGoogleログインを有効化した
- Firestoreを作成した
- Gemini Enterprise Agent Platform（旧 Vertex AI API）を有効化した
- gcloud auth application-default login を実行した

共有できる情報:
- Firebase projectId: xxxxx
- Cloud Run region: asia-northeast1
- Google Cloud projectId: xxxxx

共有しない情報:
- サービスアカウントキーJSONの中身
- Secret ManagerのSecret値
```

---

## 16. Gitに入れてはいけないもの

以下は絶対にGit管理しない。

```txt
.env
*.local
service-account.json
firebase-adminsdk*.json
秘密鍵ファイル
APIキーを含むメモ
```

`.gitignore` に含める。

---

## 17. 最低限のセットアップ完了条件

ローカル：

- [ ] `npm install` が成功する。
- [ ] `.env` が作成されている。
- [ ] Googleログインできる。
- [ ] APIでIDトークン検証できる。
- [ ] Firestoreへ保存できる。
- [ ] `gcloud auth application-default login` 済みでVertex AI経由のGemini呼び出しができる。

本番：

- [ ] Cloud Run URLでトップページが表示される。
- [ ] `/api/health` が返る。
- [ ] Googleログインできる。
- [ ] Firestoreへ保存できる。
- [ ] サービスアカウント権限でVertex AI / Gemini呼び出しができる。
