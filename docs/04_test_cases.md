# テストケース一覧

## 優先度基準

| Priority | 判断基準 | 実装タイミング |
|----------|----------|----------------|
| **P0** | コアビジネスロジック・認可ミス・データ破損リスクあり | 必ず実装 |
| **P1** | 主要フロー・異常系・主要エッジケース | 実装推奨 |
| **P2** | エッジケース・補完的なバリデーション | 余裕があれば |

## テスト種別

| 種別 | 説明 | ツール候補 |
|------|------|-----------|
| **Unit** | 関数・クラス単体。外部依存をモック | Vitest / Jest |
| **API** | エンドポイントへの実際のHTTPリクエスト（Firestoreエミュレータ使用） | Supertest + Firebase Emulator |
| **Auth** | ロール (owner/admin/user/非メンバー) による認可制御 | Supertest（異なるトークンで実行） |

---

## Phase 1: 認証・共通レイアウト

### Unit テスト

| ID | テスト内容 | 期待結果 | Priority |
|----|-----------|----------|----------|
| U1-01 | Firebase ID Token検証ミドルウェア: 有効なトークン | `req.user` がセットされ `next()` が呼ばれる | **P0** |
| U1-02 | Firebase ID Token検証ミドルウェア: 無効なトークン | 401 Unauthorized を返す | **P0** |
| U1-03 | Firebase ID Token検証ミドルウェア: 期限切れトークン | 401 Unauthorized を返す | **P0** |
| U1-04 | Firebase ID Token検証ミドルウェア: Authorizationヘッダーなし | 401 Unauthorized を返す | **P0** |

### API 統合テスト

| ID | エンドポイント | テスト内容 | 期待結果 | Priority |
|----|--------------|-----------|----------|----------|
| A1-01 | `GET /api/health` | ヘルスチェック | 200 `{ status: "ok" }` | **P0** |
| A1-02 | `GET /api/me` | 認証済みユーザーの情報取得 | 200 + ユーザー情報 | **P0** |
| A1-03 | `GET /api/me` | 未認証でアクセス | 401 | **P0** |
| A1-04 | `PUT /api/me` | nickname を更新 | 200 + 更新後データ | **P1** |
| A1-05 | `PUT /api/me` | 空文字列 nickname で更新 | 400 バリデーションエラー | **P1** |

---

## Phase 2: ユーザー・団体・権限

### Unit テスト

| ID | テスト内容 | 期待結果 | Priority |
|----|-----------|----------|----------|
| U2-01 | 組織作成時、作成者の `role` が `owner` になる | `role === "owner"` | **P0** |
| U2-02 | `memberNumber` が P001, P002, P003 の順で採番される | 連番フォーマット正確 | **P1** |
| U2-03 | `owner` は自分自身のロールを変更できない | エラーまたは操作拒否 | **P1** |
| U2-04 | ロール変更の許容値は `owner` / `admin` / `user` のみ | 不正値で400 | **P1** |

### API 統合テスト

| ID | エンドポイント | テスト内容 | 期待結果 | Priority |
|----|--------------|-----------|----------|----------|
| A2-01 | `POST /api/organizations` | 組織を作成する | 201 + organizationId | **P0** |
| A2-02 | `POST /api/organizations` | 作成者が `owner` で登録される | メンバー一覧に role=owner で存在 | **P0** |
| A2-03 | `GET /api/organizations/mine` | 参加中の組織一覧 | 200 + 配列 | **P1** |
| A2-04 | `GET /api/admin/organizations` | owner/admin の管理可能な組織一覧 | 200 + 対象組織のみ | **P1** |
| A2-05 | `GET /api/admin/organizations/:orgId/members` | メンバー一覧取得 | 200 + メンバー配列 | **P1** |
| A2-06 | `PUT /api/admin/organizations/:orgId/members/:uid/role` | ロール変更 | 200 + 更新後ロール | **P0** |

### 認可テスト

| ID | エンドポイント | 実行ロール | 期待結果 | Priority |
|----|--------------|-----------|----------|----------|
| Z2-01 | `PUT /api/admin/organizations/:orgId` | owner | 200 更新成功 | **P0** |
| Z2-02 | `PUT /api/admin/organizations/:orgId` | admin | 403 Forbidden | **P0** |
| Z2-03 | `PUT /api/admin/organizations/:orgId` | user | 403 Forbidden | **P0** |
| Z2-04 | `PUT /api/admin/organizations/:orgId` | 非メンバー | 403 Forbidden | **P0** |
| Z2-05 | `PUT /api/admin/organizations/:orgId/members/:uid/role` | owner | 200 成功 | **P0** |
| Z2-06 | `PUT /api/admin/organizations/:orgId/members/:uid/role` | admin | 403 Forbidden | **P0** |
| Z2-07 | `PUT /api/admin/organizations/:orgId/members/:uid/role` | user | 403 Forbidden | **P0** |
| Z2-08 | `GET /api/admin/organizations/:orgId/members` | owner | 200 成功 | **P0** |
| Z2-09 | `GET /api/admin/organizations/:orgId/members` | admin | 403 Forbidden | **P0** |

---

## Phase 3: イベント作成・参加

### Unit テスト

| ID | テスト内容 | 期待結果 | Priority |
|----|-----------|----------|----------|
| U3-01 | EventID がサーバーサイドで自動生成される | `eventId` が UUID 形式で存在 | **P1** |
| U3-02 | 再参加時: 過去の回答あり → `status = "answered"` | status が "answered" | **P1** |
| U3-03 | 再参加時: 過去の回答なし → `status = "joined"` | status が "joined" | **P1** |
| U3-04 | 退会済みの参加者は activeでない状態になる | `isActive === false` or withdrawn status | **P0** |

### API 統合テスト

| ID | エンドポイント | テスト内容 | 期待結果 | Priority |
|----|--------------|-----------|----------|----------|
| A3-01 | `POST /api/admin/organizations/:orgId/events` | イベント作成 | 201 + eventId | **P0** |
| A3-02 | `POST /api/events/:eventId/join` | イベントに参加 | 200 + 参加情報 | **P0** |
| A3-03 | `POST /api/events/:eventId/join` | 既に参加中のイベントに再度 join | 400 または 409 | **P1** |
| A3-04 | `POST /api/events/:eventId/withdraw` | 参加取消 | 200 | **P1** |
| A3-05 | `POST /api/events/:eventId/rejoin` | 再参加（回答あり） | 200 + status="answered" | **P1** |
| A3-06 | `POST /api/events/:eventId/rejoin` | 再参加（回答なし） | 200 + status="joined" | **P1** |
| A3-07 | `GET /api/me/events` | 参加中のイベント一覧 | 200 + 配列 | **P1** |
| A3-08 | `GET /api/admin/events/:eventId/participants` | 参加者一覧と回答ステータス | 200 + 参加者配列 | **P1** |

### 認可テスト

| ID | エンドポイント | 実行ロール | 期待結果 | Priority |
|----|--------------|-----------|----------|----------|
| Z3-01 | `POST /api/admin/organizations/:orgId/events` | owner | 201 成功 | **P0** |
| Z3-02 | `POST /api/admin/organizations/:orgId/events` | admin | 201 成功 | **P0** |
| Z3-03 | `POST /api/admin/organizations/:orgId/events` | user | 403 Forbidden | **P0** |
| Z3-04 | `POST /api/admin/organizations/:orgId/events` | 非メンバー | 403 Forbidden | **P0** |
| Z3-05 | `POST /api/admin/events/:eventId/participants/:uid/withdraw` | owner | 200 成功 | **P1** |
| Z3-06 | `POST /api/admin/events/:eventId/participants/:uid/withdraw` | admin | 200 成功 | **P1** |
| Z3-07 | `POST /api/admin/events/:eventId/participants/:uid/withdraw` | user | 403 Forbidden | **P1** |

---

## Phase 4: AI セットアップ

### Unit テスト

| ID | テスト内容 | 期待結果 | Priority |
|----|-----------|----------|----------|
| U4-01 | AI返却JSONのパース: `questions` と `criteria` が揃っている | パース成功 | **P0** |
| U4-02 | AI返却JSONのパース: `questions` が欠けている | バリデーションエラーをスロー | **P0** |
| U4-03 | AI返却JSONのパース: `criteria` が欠けている | バリデーションエラーをスロー | **P0** |
| U4-04 | AI返却JSONのパース: 不正なJSON文字列 | パースエラーを適切にハンドル | **P0** |
| U4-05 | approve 後に `event.status` が `setup_approved` になる | status 遷移が正確 | **P0** |
| U4-06 | `draft` 以外のステータスでは approve できない | エラーを返す | **P1** |

### API 統合テスト

| ID | エンドポイント | テスト内容 | 期待結果 | Priority |
|----|--------------|-----------|----------|----------|
| A4-01 | `POST /api/admin/events/:eventId/ai/setup` | AI質問・基準生成 (AIモック) | 200 + questions/criteria | **P1** |
| A4-02 | `GET /api/admin/events/:eventId/setup` | ドラフトの質問・基準を取得 | 200 + ドラフトデータ | **P1** |
| A4-03 | `PUT /api/admin/events/:eventId/setup` | 質問・基準を編集 | 200 + 更新後データ | **P1** |
| A4-04 | `POST /api/admin/events/:eventId/setup/approve` | 承認 → status=setup_approved | 200 + event.status="setup_approved" | **P0** |
| A4-05 | `POST /api/admin/events/:eventId/setup/approve` | 既にapproved状態で承認 | 400 または 409 | **P1** |

### 認可テスト

| ID | エンドポイント | 実行ロール | 期待結果 | Priority |
|----|--------------|-----------|----------|----------|
| Z4-01 | `POST /api/admin/events/:eventId/ai/setup` | owner | 200 成功 | **P0** |
| Z4-02 | `POST /api/admin/events/:eventId/ai/setup` | assignedAdmin | 200 成功 | **P0** |
| Z4-03 | `POST /api/admin/events/:eventId/ai/setup` | admin (non-assigned) | 403 Forbidden | **P0** |
| Z4-04 | `POST /api/admin/events/:eventId/ai/setup` | user | 403 Forbidden | **P0** |
| Z4-05 | `POST /api/admin/events/:eventId/setup/approve` | owner | 200 成功 | **P0** |
| Z4-06 | `POST /api/admin/events/:eventId/setup/approve` | assignedAdmin | 200 成功 | **P0** |
| Z4-07 | `POST /api/admin/events/:eventId/setup/approve` | admin (non-assigned) | 403 Forbidden | **P0** |

---

## Phase 5: 参加者回答

### Unit テスト

| ID | テスト内容 | 期待結果 | Priority |
|----|-----------|----------|----------|
| U5-01 | 回答保存後に参加者 `status` が `answered` になる | status="answered" | **P0** |
| U5-02 | 回答分析AI が失敗しても回答保存は成功する | 保存成功・AI失敗は無視 | **P0** |
| U5-03 | `collecting_answers` 以外のステータスのイベントに回答できない | 400/403 を返す | **P1** |
| U5-04 | 退会済み参加者は回答を保存できない | 403 を返す | **P0** |

### API 統合テスト

| ID | エンドポイント | テスト内容 | 期待結果 | Priority |
|----|--------------|-----------|----------|----------|
| A5-01 | `GET /api/participant/events/:eventId/questions` | 承認済み質問を取得 | 200 + questions配列 | **P0** |
| A5-02 | `GET /api/participant/events/:eventId/questions` | 未承認（draft状態）の場合 | 404 または空配列 | **P1** |
| A5-03 | `GET /api/participant/events/:eventId/answers/me` | 自分の回答を取得 | 200 + answers | **P1** |
| A5-04 | `GET /api/participant/events/:eventId/answers/me` | 未回答の場合 | 200 + 空データ または 404 | **P1** |
| A5-05 | `PUT /api/participant/events/:eventId/answers/me` | 回答を新規保存 | 200 + status="answered" | **P0** |
| A5-06 | `PUT /api/participant/events/:eventId/answers/me` | 回答を更新 | 200 | **P1** |

### 認可テスト

| ID | エンドポイント | 実行ロール | 期待結果 | Priority |
|----|--------------|-----------|----------|----------|
| Z5-01 | `GET /api/participant/events/:eventId/questions` | アクティブな参加者 | 200 成功 | **P0** |
| Z5-02 | `GET /api/participant/events/:eventId/questions` | 非参加者 | 403 Forbidden | **P0** |
| Z5-03 | `GET /api/participant/events/:eventId/questions` | 退会済み参加者 | 403 Forbidden | **P0** |
| Z5-04 | `PUT /api/participant/events/:eventId/answers/me` | アクティブな参加者 | 200 成功 | **P0** |
| Z5-05 | `PUT /api/participant/events/:eventId/answers/me` | 非参加者 | 403 Forbidden | **P0** |
| Z5-06 | `PUT /api/participant/events/:eventId/answers/me` | 退会済み参加者 | 403 Forbidden | **P0** |
| Z5-07 | `PUT /api/participant/events/:eventId/answers/me` | 未認証 | 401 Unauthorized | **P0** |

---

## Phase 6: 回答分析・グループ生成

### Unit テスト

| ID | テスト内容 | 期待結果 | Priority |
|----|-----------|----------|----------|
| U6-01 | グループ生成AI出力: 全UIDが参加者リストに存在する | バリデーション通過 | **P0** |
| U6-02 | グループ生成AI出力: 重複UIDが含まれる | バリデーションエラー | **P0** |
| U6-03 | グループ生成AI出力: 退会済み参加者のUIDが含まれる | バリデーションエラー | **P0** |
| U6-04 | グループ生成AI出力: 存在しないUIDが含まれる | バリデーションエラー | **P0** |
| U6-05 | `currentGenerationCount` が生成成功時のみインクリメントされる | 成功: count+1, 失敗: count変わらず | **P0** |
| U6-06 | 生成回数が3回を超えた場合はリクエスト拒否 | 400 エラー | **P0** |
| U6-07 | AI失敗時は `currentGenerationCount` をインクリメントしない | count変わらず | **P1** |

### API 統合テスト

| ID | エンドポイント | テスト内容 | 期待結果 | Priority |
|----|--------------|-----------|----------|----------|
| A6-01 | `POST /api/admin/events/:eventId/groups/generate` | グループ生成 (AIモック) | 200 + groupResultId | **P0** |
| A6-02 | `POST /api/admin/events/:eventId/groups/generate` | 3回目の生成 | 200 成功 | **P0** |
| A6-03 | `POST /api/admin/events/:eventId/groups/generate` | 4回目の生成（上限超過） | 400 エラー | **P0** |
| A6-04 | `GET /api/admin/events/:eventId/groups` | グループ候補一覧取得 | 200 + groupResults配列 | **P1** |

### 認可テスト

| ID | エンドポイント | 実行ロール | 期待結果 | Priority |
|----|--------------|-----------|----------|----------|
| Z6-01 | `POST /api/admin/events/:eventId/groups/generate` | owner | 200 成功 | **P0** |
| Z6-02 | `POST /api/admin/events/:eventId/groups/generate` | assignedAdmin | 200 成功 | **P0** |
| Z6-03 | `POST /api/admin/events/:eventId/groups/generate` | admin (non-assigned) | 403 Forbidden | **P0** |
| Z6-04 | `POST /api/admin/events/:eventId/groups/generate` | user | 403 Forbidden | **P0** |
| Z6-05 | `POST /api/admin/events/:eventId/groups/generate` | 非メンバー | 403 Forbidden | **P0** |

---

## Phase 7: 確定・公開・結果表示

### Unit テスト

| ID | テスト内容 | 期待結果 | Priority |
|----|-----------|----------|----------|
| U7-01 | confirm 後に `event.status` が `confirmed` になる | status="confirmed" | **P0** |
| U7-02 | publish 後に `event.status` が `published` になる | status="published" | **P0** |
| U7-03 | unpublish 後に `event.status` が `confirmed` に戻る | status="confirmed" | **P0** |
| U7-04 | `published` 以外のイベントで参加者が結果取得できない | 404 または 403 | **P0** |
| U7-05 | ステータス遷移: `group_generated` → `confirmed` のみ confirm 可能 | 不正遷移でエラー | **P1** |
| U7-06 | ステータス遷移: `confirmed` → `published` のみ publish 可能 | 不正遷移でエラー | **P1** |

### API 統合テスト

| ID | エンドポイント | テスト内容 | 期待結果 | Priority |
|----|--------------|-----------|----------|----------|
| A7-01 | `POST /api/admin/events/:eventId/groups/:groupResultId/confirm` | グループを確定 | 200 + status="confirmed" | **P0** |
| A7-02 | `POST /api/admin/events/:eventId/groups/:groupResultId/publish` | グループを公開 | 200 + status="published" | **P0** |
| A7-03 | `POST /api/admin/events/:eventId/groups/:groupResultId/unpublish` | 公開取消 | 200 + status="confirmed" | **P0** |
| A7-04 | `GET /api/participant/events/:eventId/result` | published 後に結果取得 | 200 + グループ情報 | **P0** |
| A7-05 | `GET /api/participant/events/:eventId/result` | confirmed (未公開) 状態で取得 | 404 または 403 | **P0** |
| A7-06 | `GET /api/participant/events/:eventId/result` | draft 状態で取得 | 404 または 403 | **P0** |

### 認可テスト

| ID | エンドポイント | 実行ロール | 期待結果 | Priority |
|----|--------------|-----------|----------|----------|
| Z7-01 | `POST /api/admin/events/:eventId/groups/:id/confirm` | owner | 200 成功 | **P0** |
| Z7-02 | `POST /api/admin/events/:eventId/groups/:id/confirm` | assignedAdmin | 200 成功 | **P0** |
| Z7-03 | `POST /api/admin/events/:eventId/groups/:id/confirm` | admin (non-assigned) | 403 Forbidden | **P0** |
| Z7-04 | `POST /api/admin/events/:eventId/groups/:id/confirm` | user | 403 Forbidden | **P0** |
| Z7-05 | `POST /api/admin/events/:eventId/groups/:id/publish` | owner | 200 成功 | **P0** |
| Z7-06 | `POST /api/admin/events/:eventId/groups/:id/publish` | assignedAdmin | 200 成功 | **P0** |
| Z7-07 | `POST /api/admin/events/:eventId/groups/:id/publish` | admin (non-assigned) | 403 Forbidden | **P0** |
| Z7-08 | `POST /api/admin/events/:eventId/groups/:id/unpublish` | owner | 200 成功 | **P0** |
| Z7-09 | `POST /api/admin/events/:eventId/groups/:id/unpublish` | assignedAdmin | 200 成功 | **P0** |
| Z7-10 | `POST /api/admin/events/:eventId/groups/:id/unpublish` | user | 403 Forbidden | **P0** |
| Z7-11 | `GET /api/participant/events/:eventId/result` | アクティブな参加者 (published) | 200 成功 | **P0** |
| Z7-12 | `GET /api/participant/events/:eventId/result` | 退会済み参加者 | 403 Forbidden | **P1** |
| Z7-13 | `GET /api/participant/events/:eventId/result` | 非参加者 | 403 Forbidden | **P0** |
| Z7-14 | `GET /api/participant/events/:eventId/result` | 未認証 | 401 Unauthorized | **P0** |

---

## クロスカッティング（横断的）テスト

### 認証ミドルウェア全般

| ID | テスト内容 | 期待結果 | Priority |
|----|-----------|----------|----------|
| Z0-01 | 全 `/api/admin/*` エンドポイント: 未認証でアクセス | 401 Unauthorized | **P0** |
| Z0-02 | 全 `/api/participant/*` エンドポイント: 未認証でアクセス | 401 Unauthorized | **P0** |
| Z0-03 | 他組織のリソースに対してアクセス（越境リクエスト） | 403 Forbidden | **P0** |
| Z0-04 | 他ユーザーのイベント回答を取得・更新 | 403 Forbidden | **P0** |

### イベントステータスガード

| ID | テスト内容 | 期待結果 | Priority |
|----|-----------|----------|----------|
| Z0-05 | `collecting_answers` 状態でないイベントに回答保存 | 400/403 | **P1** |
| Z0-06 | `setup_approved` 前にグループ生成を試みる | 400/403 | **P1** |
| Z0-07 | `group_generated` 前に confirm を試みる | 400/403 | **P1** |

---

## テスト実装の推奨構成

```
apps/api/
├── src/
│   └── ...
└── test/
    ├── unit/                    # Unit テスト (Vitest/Jest)
    │   ├── middleware/
    │   │   └── auth.test.ts     # U1-01〜U1-04
    │   ├── agents/
    │   │   ├── adminSetupAgent.test.ts   # U4-01〜U4-04
    │   │   └── groupingAgent.test.ts     # U6-01〜U6-07
    │   └── repositories/
    │       ├── eventParticipant.test.ts  # U3-02〜U3-04, U5-01
    │       └── groupResult.test.ts       # U7-01〜U7-06
    ├── integration/             # API 統合テスト (Supertest)
    │   ├── auth.test.ts         # A1-*
    │   ├── organizations.test.ts # A2-*
    │   ├── events.test.ts       # A3-*
    │   ├── setup.test.ts        # A4-*
    │   ├── answers.test.ts      # A5-*
    │   ├── groups.test.ts       # A6-*, A7-*
    │   └── results.test.ts      # A7-04〜A7-06
    └── authorization/           # 認可テスト (Supertest)
        ├── organizations.auth.test.ts
        ├── events.auth.test.ts
        ├── setup.auth.test.ts
        ├── groups.auth.test.ts
        └── results.auth.test.ts
```

> **Note:** API・認可テストは Firebase Local Emulator Suite を使用して実際の Firestore に書き込む。AIエージェントが絡むテストは AI コール部分をモックに差し替える。

---

## 優先度別サマリー

| Priority | 件数 | 内訳 |
|----------|------|------|
| **P0** | 73件 | 認可ミス・ステータス遷移・コアAPI・データ整合性 |
| **P1** | 37件 | 異常系・再参加・編集・ガードチェック |
| **P2** | 0件 | (現状なし / 実装が進んだら追加) |
| **合計** | 110件 | |
