import "dotenv/config";

import express from "express";

import { requireAuth } from "./middleware/auth.js";

const app = express();
const port = Number(process.env.PORT ?? 8080);

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    message: "Express API is running",
  });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({
    uid: req.user?.uid,
    email: req.user?.email ?? null,
    name: req.user?.name ?? null,
    picture: req.user?.picture ?? null,
  });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`API server: http://localhost:${port}`);
});
