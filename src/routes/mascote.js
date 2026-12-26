import { Router } from "express";
import { db } from "../db.js";
import { getSetting, SETTINGS } from "../settings.js";
import { autoTextStatus, requestAutoText } from "../autotext.js";
import { checkMascoteToken, fetchJobImage, ingest, mascoteToken, newMascoteToken, recentItems } from "../mascote.js";

// Entrada pública: o n8n entrega aqui as vagas captadas (protegida pelo token do Mascote).
export const inbound = Router();

inbound.post("/inbound/mascote", async (req, res) => {
  if (!mascoteToken()) {
    return res.status(503).json({ error: "Gere o token do Mascote no painel (Vagas do Mascote → Conexão com o n8n)." });
  }
  if (!checkMascoteToken(req)) return res.status(401).json({ error: "Token inválido." });
  const summary = await ingest(req.body);
  if (!summary.received) return res.status(400).json({ error: "Nenhuma vaga no corpo da requisição.", ...summary });
  res.json(summary);
});

// Rotas do painel (com login)
const router = Router();

function webhookUrl(req) {
  const base = getSetting("public_url") || `${req.protocol}://${req.get("host")}`;
  return `${base.replace(/\/+$/, "")}/api/inbound/mascote`;
}

router.get("/mascote/info", (req, res) => {
  const fromEnv = Boolean(process.env[SETTINGS.mascote_token.env]);
  const totals = db
    .prepare("SELECT status, COUNT(*) AS n FROM mascote_items GROUP BY status")
    .all()
    .reduce((acc, r) => ({ ...acc, [r.status]: r.n }), {});
  const last = db.prepare("SELECT MAX(received_at) AS t FROM mascote_items").get().t;
  res.json({
    webhook_url: webhookUrl(req),
    token_set: Boolean(mascoteToken()),
    token_from_env: fromEnv,
    last_received_at: last,
    totals,
    recent: recentItems(),
  });
});

// Mostra o token só quando o administrador pede (para colar na credencial do n8n).
router.get("/mascote/token", (req, res) => {
  const token = mascoteToken();
  if (!token) return res.status(404).json({ error: "Nenhum token gerado ainda." });
  res.json({ token });
});

router.post("/mascote/token", (req, res) => {
  if (process.env[SETTINGS.mascote_token.env]) {
    return res.status(409).json({ error: "O token está definido na variável MASCOTE_TOKEN do servidor. Troque por lá." });
  }
  res.json({ token: newMascoteToken() });
});

// Vagas em revisão que ainda estão com o texto original (chegaram antes do texto automático ou a IA falhou)
router.get("/mascote/texts", (req, res) => res.json(autoTextStatus()));

router.post("/mascote/texts", (req, res) => {
  const queued = requestAutoText(req.body?.job_id ? Number(req.body.job_id) : null);
  res.json({ queued, ...autoTextStatus() });
});

// Tenta de novo baixar a imagem original (o editor mostra e o administrador salva).
router.post("/mascote/jobs/:id/image", async (req, res) => {
  const job = db.prepare("SELECT * FROM jobs WHERE id = ? AND source = 'mascote'").get(req.params.id);
  if (!job) return res.status(404).json({ error: "Vaga não encontrada." });
  if (!job.source_image_url) return res.status(400).json({ error: "Esta vaga chegou sem link de imagem." });
  const image = await fetchJobImage(job);
  if (!image) {
    return res.status(422).json({ error: "A imagem não está aberta ao público (comum em grupos do Facebook). Abra em Ver imagem, salve e envie aqui." });
  }
  res.json({ image });
});

export default router;
