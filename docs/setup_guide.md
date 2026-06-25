# もうじゅうがりAIこうよ setup_guide.md

最終更新: 2026年6月23日

## 1. このファイルの目的

このファイルは、「もうじゅうがりAIこうよ」を実装・起動・デプロイするために、人間側で必要な操作をまとめる手順書である。

Claude Codeだけでは完了できない以下の作業を扱う。

- ローカル環境準備
- Firebaseプロジェクト作成
- Firebase Auth設定
- Firestore設定
- Firebase Admin SDK設定
- Gemini APIキー取得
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
7. Gemini APIキーを取得する
8. ローカル用 .env を作る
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

## 9. Gemini APIキー取得

### 9.1 目的

AIによる質問生成、回答分析、グループ生成を行うためにGemini APIキーを取得する。

### 9.2 手順

1. Google AI StudioまたはGoogle CloudのGemini API設定画面を開く。
2. APIキーを作成する。
3. ローカル開発用に `.env` へ設定する。

```env
GEMINI_API_KEY=
GEMINI_MODEL=
```

`GEMINI_MODEL` は、実装時点で利用可能な軽量モデルを選ぶ。  
モデル名は実装時点の公式情報に合わせて変更してよい。

### 9.3 注意

- Gemini APIキーをGitに含めない。
- フロントエンドに露出させない。
- React側から直接Gemini APIを呼ばない。
- Express API側から呼ぶ。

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

GEMINI_API_KEY=
GEMINI_MODEL=
```

### 10.3 注意

`.env` はGit管理しない。

`.env.example` にはキー名だけを書き、実際の値は入れない。

---

## 11. Secret Manager設定

### 11.1 Secret Managerとは

Secret Managerは、Gemini APIキーなどの秘密情報をGoogle Cloud上で安全に保存するためのサービスである。

今回の用途は主に以下。

- Gemini APIキーをコードに直書きしない。
- `.env` を本番環境へ直接置かない。
- Cloud Runが実行時に安全にAPIキーを読めるようにする。

### 11.2 手順

1. Google Cloud Consoleで対象プロジェクトを開く。
2. Secret Manager APIを有効化する。
3. Secret Managerを開く。
4. 「シークレットを作成」を押す。
5. 名前を入力する。

例：

```txt
gemini-api-key
```

6. シークレット値にGemini APIキーを入力する。
7. 作成する。

### 11.3 Cloud Runから読めるようにする

Cloud Runのサービスアカウントに、該当Secretを読む権限を付ける。

必要な権限例：

```txt
Secret Manager Secret Accessor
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
- Secret Manager API
- Firestore API

### 12.3 デプロイの大まかな流れ

実際のコマンドは実装後のDockerfileとpackage.jsonに合わせる。

```powershell
npm run build
docker build -t moju-ai .
```

Google Cloud CLIを使う場合のイメージ：

```powershell
gcloud run deploy moju-ai `
  --source . `
  --region asia-northeast1 `
  --allow-unauthenticated
```

### 12.4 環境変数・Secret設定

Cloud Runに以下を設定する。

```env
NODE_ENV=production
FIREBASE_PROJECT_ID=
GEMINI_MODEL=
```

Gemini APIキーはSecret Managerから参照する。

設定方法は、Cloud Runの画面からSecretを環境変数としてマウントするか、実装側でSecret Manager APIから読み込む。

MVPでは、Cloud Runの環境変数にSecretを紐づける方法が分かりやすい。

### 12.5 デプロイ後の確認

- Cloud Run URLを開く。
- トップページが表示される。
- `/api/health` が返る。
- Googleログインできる。
- Firestoreへ保存できる。
- Gemini API呼び出しができる。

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

### 14.4 Gemini APIが失敗する

確認すること：

- `GEMINI_API_KEY` が設定されているか。
- Secret Managerの値がCloud Runから読めるか。
- Gemini APIが有効化されているか。
- モデル名が利用可能か。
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
- Gemini APIキーを.envに設定した

共有できる情報:
- Firebase projectId: xxxxx
- Cloud Run region: asia-northeast1

共有しない情報:
- Gemini APIキー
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
- [ ] Gemini APIを呼べる。

本番：

- [ ] Cloud Run URLでトップページが表示される。
- [ ] `/api/health` が返る。
- [ ] Googleログインできる。
- [ ] Firestoreへ保存できる。
- [ ] Secret Manager経由でGemini APIキーを読める。
- [ ] Gemini APIを呼べる。
