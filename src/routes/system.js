import { Router } from "express";
import { db, nowIso } from "../db.js";
import { hashPassword, verifyPassword } from "../auth.js";
import { validateAdmin } from "./auth.js";
import { SETTINGS, publicSettings, setSetting } from "../settings.js";
import { testOpenRouter } from "../services/ai.js";
import { modelOptions } from "../services/openrouter.js";
import { MODEL_ID } from "../templates.js";
import { connectionState, sendText } from "../services/evolution.js";
import { parseMoney } from "../offers.js";
import { parseKeywords } from "../lomadee.js";
import { parseTagNames } from "../tags.js";
import { syncGroups } from "../groups.js";
import { normalizePhone, sendTestAlert, watchdogStatus } from "../watchdog.js";

const router = Router();

// --- Sessão / perfil -------------------------------------------------------
router.get("/me", (req, res) => res.json(req.admin));

router.put("/me/password", (req, res) => {
  const { current, password } = req.body || {};
  const admin = db.prepare("SELECT * FROM admins WHERE id = ?").get(req.admin.id);
  if (!verifyPassword(String(current || ""), admin.password_hash)) {
    return res.status(400).json({ error: "Senha atual incorreta." });
  }
  if (!password || String(password).length < 8) {
    return res.status(400).json({ error: "A nova senha deve ter pelo menos 8 caracteres." });
  }
  db.prepare("UPDATE admins SET password_hash = ? WHERE id = ?").run(hashPassword(password), admin.id);
  res.json({ ok: true });
});

// --- Administradores -------------------------------------------------------
router.get("/admins", (req, res) => {
  res.json(db.prepare("SELECT id, name, email, created_at FROM admins ORDER BY name").all());
});

router.post("/admins", (req, res) => {
  const error = validateAdmin(req.body || {});
  if (error) return res.status(400).json({ error });
  const { name, email, password } = req.body;
  try {
    db.prepare("INSERT INTO admins (name, email, password_hash) VALUES (?, ?, ?)").run(
      name.trim(),
      email.trim(),
      hashPassword(password)
    );
  } catch (err) {
    if (String(err.message).includes("UNIQUE")) return res.status(409).json({ error: "Já existe um administrador com este e-mail." });
    throw err;
  }
  res.status(201).json({ ok: true });
});

router.delete("/admins/:id", (req, res) => {
  if (Number(req.params.id) === req.admin.id) return res.status(400).json({ error: "Você não pode remover a si mesmo." });
  const info = db.prepare("DELETE FROM admins WHERE id = ?").run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: "Administrador não encontrado." });
  res.json({ ok: true });
});

// --- Configurações ---------------------------------------------------------
router.get("/settings", (req, res) => res.json(publicSettings()));

router.put("/settings", (req, res) => {
  const body = req.body || {};
  for (const [key, def] of Object.entries(SETTINGS)) {
    if (!(key in body)) continue;
    let value = body[key] == null ? "" : String(body[key]).trim();
    if (def.secret && value.includes("••••")) continue; // valor mascarado: não alterado
    if (key === "evolution_url") value = value.replace(/\/+$/, "");
    if (key === "brand_color" && value && !/^#[0-9a-f]{6}$/i.test(value)) {
      return res.status(400).json({ error: "Cor inválida. Use o formato #RRGGBB." });
    }
    if (key === "public_url" && value) {
      value = value.replace(/\/+$/, "");
      if (!/^https?:\/\/[^\s/]+$/i.test(value)) {
        return res.status(400).json({ error: "Endereço público inválido. Use só o domínio, ex.: https://painel.seudominio.com" });
      }
    }
    if (key === "alert_whatsapp") {
      value = normalizePhone(value);
      if (value === null) return res.status(400).json({ error: "Número dos avisos inválido. Use DDD e número, ex.: 67 99999-0000." });
    }
    if (key === "lomadee_max_price" && value) {
      const n = parseMoney(value);
      if (!n) return res.status(400).json({ error: "Preço máximo inválido. Ex.: 500" });
      value = String(n);
    }
    if (key === "ai_provider" && !["openrouter", "direct"].includes(value)) {
      return res.status(400).json({ error: "Escolha de onde vem a IA." });
    }
    if (/^openrouter_\w+_model$/.test(key)) {
      if (!value) value = def.default;
      if (value && !MODEL_ID.test(value)) {
        return res.status(400).json({ error: `Modelo da OpenRouter inválido: "${value.slice(0, 80)}". Use o ID completo, ex.: google/gemini-4-hydrogen` });
      }
    }
    if (key === "lomadee_keywords") value = parseKeywords(value).join(", ");
    if (key === "usd_brl" && value) {
      const n = Number(value.replace(",", "."));
      if (!(n > 0 && n < 100)) return res.status(400).json({ error: "Cotação do dólar inválida." });
      value = String(n);
    }
    if (key === "reel_seconds") {
      const n = Math.round(Number(value));
      if (!(n >= 3 && n <= 60)) return res.status(400).json({ error: "A duração do Reels deve ficar entre 3 e 60 segundos." });
      value = String(n);
    }
    setSetting(key, value);
  }
  res.json(publicSettings());
});

// --- OpenRouter ------------------------------------------------------------
router.get("/ai/models", async (req, res) => res.json(await modelOptions()));

router.post("/ai/test", async (req, res) => res.json(await testOpenRouter({ adminId: req.admin.id })));

// --- Evolution API / grupos ------------------------------------------------
router.get("/evolution/status", async (req, res) => {
  try {
    const { state } = await connectionState();
    res.json({ ok: state === "open", state });
  } catch (err) {
    res.json({ ok: false, state: "erro", error: err.message });
  }
});

// Vigia: avisa por WhatsApp quando o número é desconectado e pareado de novo
router.get("/evolution/watchdog", (req, res) => res.json(watchdogStatus()));

router.post("/evolution/watchdog/test", async (req, res) => {
  await sendTestAlert();
  res.json({ ok: true });
});

router.get("/groups", (req, res) => {
  res.json(db.prepare("SELECT * FROM wa_groups ORDER BY (enabled OR offers_enabled) DESC, name COLLATE NOCASE").all());
});

router.post("/groups/sync", async (req, res) => {
  await syncGroups({ prune: true });
  res.json(db.prepare("SELECT * FROM wa_groups ORDER BY (enabled OR offers_enabled) DESC, name COLLATE NOCASE").all());
});

router.put("/groups/:jid", (req, res) => {
  // enabled = recebe vagas e posts; offers_enabled = recebe achadinhos; tags = quais vagas já vêm marcadas para ele
  const group = db.prepare("SELECT * FROM wa_groups WHERE jid = ?").get(req.params.jid);
  if (!group) return res.status(404).json({ error: "Grupo não encontrado." });
  const flag = (key) => (key in (req.body || {}) ? (req.body[key] ? 1 : 0) : group[key]);
  const tags = "tags" in (req.body || {}) ? parseTagNames(req.body.tags).join(",") : group.tags;
  db.prepare("UPDATE wa_groups SET enabled = ?, offers_enabled = ?, tags = ? WHERE jid = ?").run(flag("enabled"), flag("offers_enabled"), tags, group.jid);
  res.json({ ok: true, tags });
});

router.post("/groups/:jid/test", async (req, res) => {
  const group = db.prepare("SELECT * FROM wa_groups WHERE jid = ?").get(req.params.jid);
  if (!group) return res.status(404).json({ error: "Grupo não encontrado." });
  await sendText(group.jid, "✅ Teste de conexão da *Central Vaga Certa*. Pode ignorar esta mensagem.");
  res.json({ ok: true });
});

// --- Painel ----------------------------------------------------------------
router.get("/dashboard", (req, res) => {
  const one = (sql, ...p) => db.prepare(sql).get(...p).n;
  const since = new Date(Date.now() - 7 * 86400_000).toISOString();
  res.json({
    jobs: one("SELECT COUNT(*) AS n FROM jobs WHERE status = 'active' AND kind = 'job'"),
    posts: one("SELECT COUNT(*) AS n FROM jobs WHERE status = 'active' AND kind = 'post'"),
    review: one("SELECT COUNT(*) AS n FROM jobs WHERE status = 'review' AND kind = 'job' AND source != 'mascote'"),
    mascoteReview: one("SELECT COUNT(*) AS n FROM jobs WHERE status = 'review' AND source = 'mascote'"),
    igAccounts: one("SELECT COUNT(*) AS n FROM ig_accounts WHERE enabled = 1"),
    igSentWeek: one(
      "SELECT COUNT(*) AS n FROM post_targets WHERE channel = 'instagram' AND status = 'sent' AND sent_at >= ?",
      since
    ),
    aiCostMonth: db
      .prepare("SELECT COALESCE(SUM(cost_usd), 0) AS n FROM ai_usage WHERE created_at >= ?")
      .get(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()).n,
    scheduled: one("SELECT COUNT(*) AS n FROM posts WHERE status IN ('scheduled','sending')"),
    sentWeek: one("SELECT COUNT(*) AS n FROM posts WHERE status IN ('sent','partial') AND finished_at >= ?", since),
    failedWeek: one("SELECT COUNT(*) AS n FROM posts WHERE status IN ('failed','partial') AND finished_at >= ?", since),
    groups: one("SELECT COUNT(*) AS n FROM wa_groups WHERE enabled = 1 OR offers_enabled = 1"),
  });
});

export default router;
