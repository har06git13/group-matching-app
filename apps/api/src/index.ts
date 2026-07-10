import "dotenv/config";

import path from "node:path";
import { fileURLToPath } from "node:url";

import express from "express";

import { meRouter } from "./routes/me.js";
import { organizationsRouter } from "./routes/organizations.js";
import { adminOrganizationsRouter } from "./routes/adminOrganizations.js";
import { adminEventsRouter } from "./routes/adminEvents.js";
import { eventsRouter } from "./routes/events.js";
import { adminSetupRouter } from "./routes/adminSetup.js";
import { participantAnswersRouter } from "./routes/participantAnswers.js";
import { adminGroupsRouter } from "./routes/adminGroups.js";
import { demoRouter } from "./routes/demo.js";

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

app.use(meRouter);
app.use(organizationsRouter);
app.use(adminOrganizationsRouter);
app.use(adminEventsRouter);
app.use(adminSetupRouter);
app.use(eventsRouter);
app.use(participantAnswersRouter);
app.use(adminGroupsRouter);
app.use(demoRouter);

// React静的ファイル配信（本番環境）
// コンパイル後のパス: {project_root}/apps/api/dist/apps/api/src/index.js
// __dirname から6階層上がるとプロジェクトルート
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "../../../../../../");
const clientDistPath = path.join(projectRoot, "apps/web/dist");

if (process.env.NODE_ENV === "production") {
  app.use(express.static(clientDistPath));

  app.get("/{*splat}", (_req, res) => {
    res.sendFile(path.join(clientDistPath, "index.html"));
  });
}

app.listen(port, "0.0.0.0", () => {
  console.log(`API server: http://localhost:${port}`);
});
