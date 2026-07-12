// ハッカソン審査用アカウント（メールアドレス・パスワード認証）を作成する1回限りの管理スクリプト。
// 実行方法や手順は docs/review/review-account-setup.md を参照。
//
// 実行例（PowerShell）:
//   $env:REVIEW_ACCOUNT_PASSWORD="審査専用の強いパスワード"
//   npm run create:review-accounts --prefix apps/api
//   Remove-Item Env:REVIEW_ACCOUNT_PASSWORD

import "dotenv/config";

import { adminAuth } from "../src/lib/firebaseAdmin.js";
import { upsertUser } from "../src/repositories/userRepository.js";

type ReviewAccount = {
  email: string;
  displayName: string;
};

// 審査用アカウント。管理者・参加者の固定ロールは付与しない。
// いずれのアカウントもイベント作成・イベント参加の両方を行える一般ユーザーとして作成する。
const REVIEW_ACCOUNTS: ReviewAccount[] = [
  { email: "demo-leo@review.example.com", displayName: "demoレオ隊長" },
  { email: "demo-tiger@review.example.com", displayName: "demoタイガ副隊長" },
  { email: "demo-kuro@review.example.com", displayName: "demoクロ参謀" },
  { email: "demo-lulufu@review.example.com", displayName: "demoルルフ" },
  { email: "demo-kumamaru@review.example.com", displayName: "demoクママル" },
  { email: "demo-wanick@review.example.com", displayName: "demoワニック" },
];

async function main() {
  const password = process.env.REVIEW_ACCOUNT_PASSWORD;
  if (!password || password.length < 6) {
    console.error(
      "REVIEW_ACCOUNT_PASSWORD が未設定、または短すぎます（Firebase Authは6文字以上を要求します）。",
    );
    console.error(
      '例: $env:REVIEW_ACCOUNT_PASSWORD="審査専用の強いパスワード"',
    );
    process.exit(1);
  }

  console.log(`審査用アカウントの作成を開始します（${REVIEW_ACCOUNTS.length}件）。`);

  for (const account of REVIEW_ACCOUNTS) {
    try {
      let uid: string;
      const existing = await adminAuth.getUserByEmail(account.email).catch((error) => {
        if (error?.code === "auth/user-not-found") return null;
        throw error;
      });

      if (existing) {
        uid = existing.uid;
        await adminAuth.updateUser(uid, {
          displayName: account.displayName,
        });
        console.log(`スキップ（既存のためdisplayNameのみ更新）: ${account.email}`);
      } else {
        const created = await adminAuth.createUser({
          email: account.email,
          password,
          displayName: account.displayName,
        });
        uid = created.uid;
        console.log(`作成: ${account.email}`);
      }

      // 一般ユーザー登録処理（/api/me）と同じ必須フィールドでFirestoreユーザードキュメントを作成・更新する。
      // 固定ロールや審査用アカウント専用フィールドは追加しない。
      await upsertUser({
        uid,
        email: account.email,
        displayName: account.displayName,
      });
    } catch (error) {
      console.error(`失敗: ${account.email}`, error instanceof Error ? error.message : error);
    }
  }

  console.log("審査用アカウントの作成処理が完了しました。");
}

main().catch((error) => {
  console.error("スクリプトの実行に失敗しました:", error instanceof Error ? error.message : error);
  process.exit(1);
});
