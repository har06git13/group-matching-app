import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
    },
    headers: {
      // same-origin-allow-popups を設定することで、Firebase Auth のポップアップ通信を許可する
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    },
  },
});
