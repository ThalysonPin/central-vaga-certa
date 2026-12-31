import { Router } from "express";
import { db } from "../db.js";
import { can } from "../permissions.js";
import { pushPublicKey, sendPush, validSubscription } from "../services/webpush.js";
import { weeklyMessage, weeklySummary } from "../notifications.js";

// Notificações: cada pessoa cuida só dos próprios aparelhos.
const router = Router();
const MAX_DEVICES = 10;

const mine = (req) => db.prepare("SELECT * FROM push_subscriptions WHERE admin_id = ? AND endpoint = ?").get(req.admin.id, String(req.body?.endpoint || ""));
const view = (s) => ({ id: s.id, endpoint: s.endpoint, device: s.device, match_enabled: Boolean(s.match_enabled), weekly_enabled: Boolean(s.weekly_enabled), last_error: s.last_error, created_at: s.created_at });
const devices = (adminId) => db.prepare("SELECT * FROM push_subscriptions WHERE admin_id = ? ORDER BY created_at DESC, id DESC").all(adminId);

router.get("/push", (req, res) => res.json({ publicKey: pushPublicKey(), devices: devices(req.admin.id).map(view) }));

/** Inscreve o aparelho. Se ele era de outra pessoa que usou este navegador, passa a ser de quem entrou. */
router.post("/push/subscriptions", (req, res) => {
  const body = req.body || {};
  // Ao abrir o sistema, o aparelho só confirma a inscrição: se ela foi removida daqui, não volta sozinha
  if (body.sync && !db.prepare("SELECT 1 FROM push_subscriptions WHERE endpoint = ?").get(String(body.endpoint || ""))) {
    return res.status(404).json({ error: "Aparelho não inscrito." });
  }
  if (!validSubscription(body)) return res.status(400).json({ error: "Este navegador não informou um endereço de notificação válido." });
  db.prepare(
    `INSERT INTO push_subscriptions (admin_id, endpoint, p256dh, auth, device) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET admin_id = excluded.admin_id, p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device`
  ).run(req.admin.id, body.endpoint, body.keys.p256dh, body.keys.auth, String(body.device || "").slice(0, 60));
  for (const old of devices(req.admin.id).slice(MAX_DEVICES)) db.prepare("DELETE FROM push_subscriptions WHERE id = ?").run(old.id);
  res.status(201).json(view(mine(req)));
});

router.put("/push/subscriptions", (req, res) => {
  const sub = mine(req);
  if (!sub) return res.status(404).json({ error: "Ative as notificações neste aparelho primeiro." });
  const flag = (key) => (key in req.body ? (req.body[key] ? 1 : 0) : sub[key]);
  db.prepare("UPDATE push_subscriptions SET match_enabled = ?, weekly_enabled = ? WHERE id = ?").run(flag("match_enabled"), flag("weekly_enabled"), sub.id);
  res.json(view(mine(req)));
});

router.delete("/push/subscriptions", (req, res) => {
  const { id, endpoint } = req.body || {};
  db.prepare("DELETE FROM push_subscriptions WHERE admin_id = ? AND (id = ? OR endpoint = ?)").run(req.admin.id, Number(id) || 0, String(endpoint || ""));
  res.json({ ok: true });
});

/** Envia na hora um aviso para este aparelho: de teste ou o resumo semanal com os números de agora. */
router.post("/push/test", async (req, res) => {
  const sub = mine(req);
  if (!sub) return res.status(404).json({ error: "Ative as notificações neste aparelho primeiro." });
  let message = { title: "Notificações ativadas", body: "É assim que os avisos da Central TEDSP vão aparecer.", tag: "test", url: "/#/conta" };
  if (req.body.type === "weekly") {
    if (!can(req.admin, "painel.ver", "instagram.ver")) return res.status(403).json({ error: "Seu acesso não inclui os números do Instagram." });
    const summary = weeklySummary();
    if (summary.gain === null) return res.status(409).json({ error: "Ainda não há uma semana de dados de seguidores. O Painel mostra quanto do histórico já chegou." });
    message = { ...weeklyMessage(summary), url: can(req.admin, "painel.ver") ? "/#/painel" : "/#/instagram" };
  }
  if (await sendPush(sub, message, { ttl: 600, retries: [] })) return res.json({ ok: true });
  const after = mine(req);
  res.status(502).json({ error: after ? `O aviso não foi aceito. ${after.last_error}` : "Este aparelho não aceita mais avisos. Ative as notificações de novo." });
});

export default router;
