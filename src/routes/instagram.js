import { Router } from "express";
import { db } from "../db.js";
import { getSetting } from "../settings.js";
import { detectBusinessAccounts, fetchProfileMedia } from "../services/instagram.js";
import { syncAll, syncSource, importerStatus } from "../importer.js";
import { syncAccounts, listAccounts, publishingQuota, publicBaseUrl, previewMedia } from "../services/igpublish.js";
import { parseFormats, validTime, nextSlot } from "../automation.js";
import { metricsReport } from "../metrics.js";
import { listTags, parseTagNames, tagsBySource, setSourceTags, bulkSourceTags, removeUnusedTags } from "../tags.js";

const router = Router();
const USERNAME = /^[A-Za-z0-9._]{1,30}$/;

function listSources() {
  const tags = tagsBySource();
  return db
    .prepare(
      `SELECT s.*,
         (SELECT COUNT(*) FROM ig_media m WHERE m.source_id = s.id AND m.status = 'imported') AS imported,
         (SELECT COUNT(*) FROM ig_media m WHERE m.source_id = s.id AND m.status = 'duplicate') AS duplicates
       FROM ig_sources s ORDER BY s.username COLLATE NOCASE`
    )
    .all()
    .map((s) => ({ ...s, tags: tags[s.id] || [] }));
}

router.get("/instagram", (req, res) => {
  res.json({
    configured: Boolean(getSetting("meta_access_token") && getSetting("ig_business_id")),
    hasToken: Boolean(getSetting("meta_access_token")),
    status: importerStatus(),
    sources: listSources(),
    tags: listTags(),
    publicUrl: publicBaseUrl(),
    accounts: listAccounts(),
  });
});

// --- Publicação: contas conectadas ---------------------------------------------
router.get("/instagram/accounts", (req, res) => res.json(listAccounts()));

router.post("/instagram/accounts/sync", async (req, res) => {
  res.json(await syncAccounts());
});

router.put("/instagram/accounts/:id", (req, res) => {
  const account = db.prepare("SELECT * FROM ig_accounts WHERE id = ?").get(req.params.id);
  if (!account) return res.status(404).json({ error: "Conta não encontrada." });
  const b = req.body || {};
  const next = { ...account };
  if ("enabled" in b) next.enabled = b.enabled ? 1 : 0;
  if ("auto_enabled" in b) next.auto_enabled = b.auto_enabled ? 1 : 0;
  if ("auto_formats" in b) {
    const formats = parseFormats(Array.isArray(b.auto_formats) ? b.auto_formats.join(",") : b.auto_formats);
    if (!formats.length) return res.status(400).json({ error: "Escolha pelo menos um formato (feed, story ou reels)." });
    next.auto_formats = formats.join(",");
  }
  if ("auto_interval_min" in b) {
    const n = Math.round(Number(b.auto_interval_min));
    if (!(n >= 5 && n <= 1440)) return res.status(400).json({ error: "O intervalo deve ficar entre 5 minutos e 24 horas." });
    next.auto_interval_min = n;
  }
  for (const key of ["auto_start", "auto_end"]) {
    if (key in b) {
      if (!validTime(b[key])) return res.status(400).json({ error: "Horário inválido. Use HH:MM." });
      next[key] = b[key];
    }
  }
  if ("auto_scope" in b) {
    if (!["all", "tags"].includes(b.auto_scope)) return res.status(400).json({ error: "Escolha todas as vagas ou só as vagas com tags." });
    next.auto_scope = b.auto_scope;
  }
  if ("auto_tags" in b) next.auto_tags = parseTagNames(String(b.auto_tags ?? "")).join(",");
  if (next.auto_scope === "tags" && !next.auto_tags) {
    return res.status(400).json({ error: "Escolha ao menos uma tag, ou marque todas as vagas aprovadas." });
  }
  if (next.auto_enabled && !next.enabled) next.enabled = 1; // automação liga a conta para publicação
  db.prepare(
    `UPDATE ig_accounts SET enabled = @enabled, auto_enabled = @auto_enabled, auto_formats = @auto_formats,
       auto_interval_min = @auto_interval_min, auto_start = @auto_start, auto_end = @auto_end,
       auto_scope = @auto_scope, auto_tags = @auto_tags WHERE id = @id`
  ).run(next);
  const saved = db.prepare("SELECT * FROM ig_accounts WHERE id = ?").get(account.id);
  res.json({ ...saved, next_slot: saved.auto_enabled ? nextSlot(saved).toISOString() : null });
});

router.get("/instagram/accounts/:id/quota", async (req, res) => {
  const account = db.prepare("SELECT id FROM ig_accounts WHERE id = ?").get(req.params.id);
  if (!account) return res.status(404).json({ error: "Conta não encontrada." });
  res.json(await publishingQuota(account.id));
});

// Evolução das contas (Painel)
router.get("/instagram/metrics", (req, res) => {
  const days = Number(req.query.days);
  res.json(metricsReport([7, 30, 90].includes(days) ? days : 30));
});

// Gera a mídia de um formato para conferir antes de publicar (story/reels são montados a partir da imagem).
router.post("/instagram/preview-media", async (req, res) => {
  const { image, format } = req.body || {};
  if (!["feed", "story", "reel"].includes(format)) return res.status(400).json({ error: "Formato inválido." });
  if (!image) return res.status(400).json({ error: "Este conteúdo não tem imagem." });
  const media = await previewMedia(image, format);
  res.json({ url: `/ig-media/${media.name}`, video: media.video });
});

// Confere se o endereço público responde (é por ele que a Meta baixa as mídias).
router.post("/instagram/public-url/test", async (req, res) => {
  const base = publicBaseUrl();
  if (!base) return res.status(400).json({ error: "Informe o endereço público do sistema." });
  if (!/^https:\/\//i.test(base)) {
    return res.json({ ok: false, error: "O endereço precisa começar com https:// para a Meta aceitar as mídias." });
  }
  try {
    const r = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(15_000) });
    const data = await r.json().catch(() => null);
    res.json(r.ok && data?.ok ? { ok: true } : { ok: false, error: `O endereço respondeu ${r.status}.` });
  } catch (err) {
    res.json({ ok: false, error: `Não foi possível acessar ${base}: ${err.message}` });
  }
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
  if (req.body?.tags) setSourceTags(Number(info.lastInsertRowid), req.body.tags);
  res.status(201).json(db.prepare("SELECT * FROM ig_sources WHERE id = ?").get(info.lastInsertRowid));
});

router.put("/instagram/sources/:id", (req, res) => {
  const info = db.prepare("UPDATE ig_sources SET enabled = ? WHERE id = ?").run(req.body?.enabled ? 1 : 0, req.params.id);
  if (!info.changes) return res.status(404).json({ error: "Perfil não encontrado." });
  res.json({ ok: true });
});

// --- Tags dos perfis -------------------------------------------------------------
router.get("/tags", (req, res) => res.json(listTags()));

// Substitui as tags de um perfil
router.put("/instagram/sources/:id/tags", (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare("SELECT 1 FROM ig_sources WHERE id = ?").get(id)) return res.status(404).json({ error: "Perfil não encontrado." });
  setSourceTags(id, req.body?.tags ?? []);
  res.json({ tags: tagsBySource()[id] || [], all: listTags() });
});

// Adiciona/remove tags de vários perfis de uma vez
router.post("/instagram/sources/tags", (req, res) => {
  const ids = [...new Set((Array.isArray(req.body?.source_ids) ? req.body.source_ids : []).map(Number))].filter(
    (id) => Number.isInteger(id) && id > 0
  );
  if (!ids.length) return res.status(400).json({ error: "Selecione ao menos um perfil." });
  const add = req.body?.add ?? [];
  const remove = req.body?.remove ?? [];
  if (!String(add).trim() && !String(remove).trim()) return res.status(400).json({ error: "Informe a tag." });
  const found = db.prepare(`SELECT COUNT(*) AS n FROM ig_sources WHERE id IN (${ids.map(() => "?").join(",")})`).get(...ids).n;
  if (found !== ids.length) return res.status(404).json({ error: "Algum perfil selecionado não existe mais." });
  bulkSourceTags(ids, add, remove);
  res.json({ ok: true, updated: ids.length, tags: listTags() });
});

router.delete("/instagram/sources/:id", (req, res) => {
  // As mídias já vistas continuam registradas: se o perfil voltar, nada é importado em dobro.
  const info = db.prepare("DELETE FROM ig_sources WHERE id = ?").run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: "Perfil não encontrado." });
  removeUnusedTags();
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
