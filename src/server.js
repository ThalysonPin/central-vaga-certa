import fs from "node:fs";
import path from "node:path";
import express from "express";
import cookieParser from "cookie-parser";
import { PORT, PUBLIC_DIR, UPLOAD_DIR, APP_NAME } from "./config.js";
import { db } from "./db.js";
import { requireAuth, cleanupSessions } from "./auth.js";
import { imagePath } from "./services/images.js";
import { startScheduler } from "./scheduler.js";
import authRoutes from "./routes/auth.js";
import jobRoutes from "./routes/jobs.js";
import postRoutes from "./routes/posts.js";
import systemRoutes from "./routes/system.js";
import instagramRoutes from "./routes/instagram.js";
import { startImporter } from "./importer.js";

const app = express();
app.set("trust proxy", true);
app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api", requireAuth, jobRoutes, postRoutes, systemRoutes, instagramRoutes);

app.get("/uploads/:name", requireAuth, (req, res) => {
  const full = imagePath(req.params.name);
  if (!full) return res.status(404).end();
  res.set("Cache-Control", "private, max-age=86400");
  res.sendFile(full);
});

app.use(express.static(PUBLIC_DIR, { index: "index.html" }));
app.get(/^\/(?!api|uploads).*/, (req, res) => res.sendFile(path.join(PUBLIC_DIR, "index.html")));

app.use("/api", (req, res) => res.status(404).json({ error: "Rota não encontrada." }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status === 500 && !err.expose ? `Erro interno: ${err.message}` : err.message });
});

/** Remove imagens enviadas/geradas que nunca foram salvas em uma vaga (mais de 24h). */
function cleanupOrphanImages() {
  const cutoff = Date.now() - 24 * 3600_000;
  const used = new Set([
    ...db.prepare("SELECT image FROM jobs WHERE image IS NOT NULL").all().map((r) => r.image),
    ...db.prepare("SELECT image FROM posts WHERE image IS NOT NULL").all().map((r) => r.image),
  ]);
  for (const name of fs.readdirSync(UPLOAD_DIR)) {
    if (used.has(name)) continue;
    const full = path.join(UPLOAD_DIR, name);
    if (fs.statSync(full).mtimeMs < cutoff) fs.unlinkSync(full);
  }
}

setInterval(() => {
  cleanupSessions();
  cleanupOrphanImages();
}, 3600_000);

app.listen(PORT, () => {
  console.log(`${APP_NAME} rodando em http://localhost:${PORT}`);
  startScheduler();
  startImporter();
});
