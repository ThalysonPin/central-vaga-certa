import fs from "node:fs";
import path from "node:path";
import express from "express";
import cookieParser from "cookie-parser";
import { PORT, PUBLIC_DIR, UPLOAD_DIR, APP_NAME } from "./config.js";
import { getSetting, setSetting, SETTINGS } from "./settings.js";
import { db } from "./db.js";
import { requireAuth, cleanupSessions } from "./auth.js";
import { authorize } from "./access.js";
import { imagePath } from "./services/images.js";
import { startScheduler } from "./scheduler.js";
import authRoutes from "./routes/auth.js";
import jobRoutes from "./routes/jobs.js";
import postRoutes from "./routes/posts.js";
import systemRoutes from "./routes/system.js";
import instagramRoutes from "./routes/instagram.js";
import costRoutes from "./routes/costs.js";
import offerRoutes from "./routes/offers.js";
import templateRoutes from "./routes/templates.js";
import userRoutes from "./routes/users.js";
import pushRoutes from "./routes/push.js";
import matchRoutes from "./routes/match.js";
import mascoteRoutes, { inbound as mascoteInbound } from "./routes/mascote.js";
import { startImporter } from "./importer.js";
import { startWatchdog } from "./watchdog.js";
import { startReadyPosts } from "./lomadee.js";
import { startAutoText } from "./autotext.js";
import { startGroupSync } from "./groups.js";
import { startMetrics } from "./metrics.js";
import { startNotifications } from "./notifications.js";
import { repairInstagramImages } from "./mascote.js";
import { mediaPath, cleanupMedia } from "./services/igpublish.js";

const app = express();
app.set("trust proxy", true);
app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

// Respostas da API nunca vão para o cache do navegador (dados da sessão e do painel)
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
// O endereço público é descoberto no primeiro acesso ao painel por um domínio de verdade
// (a Meta precisa dele para baixar as mídias do Instagram). Pode ser alterado na tela Instagram.
function rememberPublicUrl(req, res, next) {
  const host = req.get("host") || "";
  if (!getSetting("public_url") && !process.env[SETTINGS.public_url.env] && req.protocol === "https" && !/^(localhost|127\.|\[::1\])/.test(host)) {
    setSetting("public_url", `https://${host}`);
  }
  next();
}

// Entrada das vagas captadas pelo n8n (sem login; protegida pelo token do Mascote)
app.use("/api", mascoteInbound);
app.use("/api", requireAuth, authorize, rememberPublicUrl, jobRoutes, postRoutes, systemRoutes, userRoutes, instagramRoutes, costRoutes, offerRoutes, templateRoutes, mascoteRoutes, matchRoutes, pushRoutes);

// Mídias preparadas para o Instagram: públicas (a Meta não faz login), com nomes aleatórios
// impossíveis de adivinhar e apagadas depois de 3 dias.
app.get("/ig-media/:name", (req, res) => {
  const full = mediaPath(req.params.name);
  if (!full) return res.status(404).end();
  res.set("Cache-Control", "public, max-age=3600");
  res.sendFile(full);
});

app.get("/uploads/:name", requireAuth, (req, res) => {
  const full = imagePath(req.params.name);
  if (!full) return res.status(404).end();
  res.set("Cache-Control", "private, max-age=86400");
  res.sendFile(full);
});

app.use(express.static(PUBLIC_DIR, { index: "index.html" }));
app.get(/^\/(?!api|uploads|ig-media).*/, (req, res) => res.sendFile(path.join(PUBLIC_DIR, "index.html")));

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
    ...db.prepare("SELECT photo FROM offers WHERE photo IS NOT NULL").all().map((r) => r.photo),
    ...db.prepare("SELECT reference_image FROM prompt_templates WHERE reference_image IS NOT NULL").all().map((r) => r.reference_image),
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
  cleanupMedia();
}, 3600_000);

app.listen(PORT, () => {
  console.log(`${APP_NAME} rodando em http://localhost:${PORT}`);
  startScheduler();
  startImporter();
  startWatchdog();
  startReadyPosts();
  startAutoText();
  startGroupSync();
  startMetrics();
  startNotifications();
  setTimeout(() => repairInstagramImages().catch((err) => console.error("[mascote]", err)), 60_000);
});
