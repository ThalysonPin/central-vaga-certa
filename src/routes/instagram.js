import { Router } from "express";
import { db } from "../db.js";
import { getSetting } from "../settings.js";
import { detectBusinessAccounts, fetchProfileMedia } from "../services/instagram.js";
import { syncAll, syncSource, importerStatus } from "../importer.js";

const router = Router();
const USERNAME = /^[A-Za-z0-9._]{1,30}$/;

function listSources() {
  return db
    .prepare(
      `SELECT s.*,
         (SELECT COUNT(*) FROM ig_media m WHERE m.source_id = s.id AND m.status = 'imported') AS imported,
         (SELECT COUNT(*) FROM ig_media m WHERE m.source_id = s.id AND m.status = 'duplicate') AS duplicates
       FROM ig_sources s ORDER BY s.username COLLATE NOCASE`
    )
    .all();
}

router.get("/instagram", (req, res) => {
  res.json({
    configured: Boolean(getSetting("meta_access_token") && getSetting("ig_business_id")),
    status: importerStatus(),
    sources: listSources(),
  });
});

router.get("/instagram/activity", (req, res) => {
  res.json(
    db
      .prepare(
        `SELECT m.*, j.title AS job_title, j.status AS job_status FROM ig_media m
         LEFT JOIN jobs j ON j.id = m.job_id
         WHERE m.status != 'skipped_old' ORDER BY m.created_at DESC LIMIT 40`
      )
      .all()
  );
});

router.post("/instagram/detect", async (req, res) => {
  res.json(await detectBusinessAccounts());
});

router.post("/instagram/sources", async (req, res) => {
  const username = String(req.body?.username || "")
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .replace(/\/.*$/, "");
  if (!USERNAME.test(username)) return res.status(400).json({ error: "Informe um @ válido do Instagram." });
  if (db.prepare("SELECT 1 FROM ig_sources WHERE username = ?").get(username)) {
    return res.status(409).json({ error: `@${username} já está cadastrado.` });
  }
  // Se a integração já está configurada, valida o perfil antes de salvar.
  let name = null;
  if (getSetting("meta_access_token") && getSetting("ig_business_id")) {
    const profile = await fetchProfileMedia(username, 1);
    name = profile.name;
  }
  const info = db.prepare("INSERT INTO ig_sources (username, name) VALUES (?, ?)").run(username, name);
  res.status(201).json(db.prepare("SELECT * FROM ig_sources WHERE id = ?").get(info.lastInsertRowid));
});

router.put("/instagram/sources/:id", (req, res) => {
  const info = db.prepare("UPDATE ig_sources SET enabled = ? WHERE id = ?").run(req.body?.enabled ? 1 : 0, req.params.id);
  if (!info.changes) return res.status(404).json({ error: "Perfil não encontrado." });
  res.json({ ok: true });
});

router.delete("/instagram/sources/:id", (req, res) => {
  // As mídias já vistas continuam registradas: se o perfil voltar, nada é importado em dobro.
  const info = db.prepare("DELETE FROM ig_sources WHERE id = ?").run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: "Perfil não encontrado." });
  res.json({ ok: true });
});

router.post("/instagram/sources/:id/sync", async (req, res) => {
  res.json(await syncSource(Number(req.params.id)));
});

router.post("/instagram/sync", async (req, res) => {
  const result = await syncAll({ force: true });
  if (result.running) return res.status(409).json({ error: "Uma sincronização já está em andamento." });
  res.json(result);
});

export default router;
