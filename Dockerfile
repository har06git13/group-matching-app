# ---- ビルドステージ ----
FROM node:22-alpine AS builder
WORKDIR /app

# Viteビルド時に埋め込まれる Firebase 設定（docker build --build-arg で渡す）
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_STORAGE_BUCKET
ARG VITE_FIREBASE_MESSAGING_SENDER_ID
ARG VITE_FIREBASE_APP_ID
ARG VITE_ALLOW_DEMO_SEED=false

ENV VITE_FIREBASE_API_KEY=$VITE_FIREBASE_API_KEY
ENV VITE_FIREBASE_AUTH_DOMAIN=$VITE_FIREBASE_AUTH_DOMAIN
ENV VITE_FIREBASE_PROJECT_ID=$VITE_FIREBASE_PROJECT_ID
ENV VITE_FIREBASE_STORAGE_BUCKET=$VITE_FIREBASE_STORAGE_BUCKET
ENV VITE_FIREBASE_MESSAGING_SENDER_ID=$VITE_FIREBASE_MESSAGING_SENDER_ID
ENV VITE_FIREBASE_APP_ID=$VITE_FIREBASE_APP_ID
ENV VITE_ALLOW_DEMO_SEED=$VITE_ALLOW_DEMO_SEED

# 依存関係インストール（キャッシュ効率のため package.json 類を先にコピー）
COPY package.json package-lock.json* ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/web/package.json ./apps/web/
COPY apps/api/package.json ./apps/api/

RUN npm ci

# ソースをコピーしてビルド
COPY . .

RUN npm run build --prefix packages/shared && npm run build --prefix apps/web && npm run build --prefix apps/api

# ---- 本番ステージ ----
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

# 本番依存のみインストール（workspace 構成を維持するため全 package.json が必要）
COPY package.json package-lock.json* ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/web/package.json ./apps/web/
COPY apps/api/package.json ./apps/api/

RUN npm ci --omit=dev

# ビルド成果物をコピー
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/web/dist ./apps/web/dist
# @mouju/shared のコンパイル済み JS をコピー（node_modules のシンボリックリンク経由で解決される）
COPY --from=builder /app/packages/shared/src ./packages/shared/src

EXPOSE 8080

CMD ["node", "apps/api/dist/apps/api/src/index.js"]
