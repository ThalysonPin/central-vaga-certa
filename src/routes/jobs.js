import { Router } from "express";
import multer from "multer";
import { db, nowIso } from "../db.js";
import {
  saveImage,
  readImageBase64,
  readImageBuffer,
  imagePath,
  imageSize,
  enhanceBuffer,
  deleteImageIfUnused,
} from "../services/images.js";
import { generatePostText, generateCardContent, generateIllustration, generateTemplateImage, generateOpenRouterImage, generateSvgArt, restoreImage } from "../services/ai.js";
import { resolveTemplate, fillImagePrompt, SIZES, ASPECTS, CANVAS } from "../templates.js";
import { jobHashes, findDuplicate } from "../importer.js";
import { renderCard } from "../services/card.js";
import { getSetting, aiProvider } from "../settings.js";
import { queueAutoPosts } from "../automation.js";
import { attachOffers } from "../offers.js";
import { jobTagFilter, attachTags, tagCounts, setJobTags } from "../tags.js";
import { mascotePayload } from "../mascote.js";
import { can } from "../permissions.js";
import { forgetReview, recordReview } from "../match.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype)),
});

const JOB_LIST_SQL = `
  SELECT j.*, a.name AS created_by_name,
    (SELECT d.title FROM jobs d WHERE d.id = j.duplicate_of) AS duplicate_title,
    (SELECT COUNT(*) FROM posts p WHERE p.job_id = j.id AND p.status IN ('sent','partial')) AS times_sent,
    (SELECT MAX(p.finished_at) FROM posts p WHERE p.job_id = j.id AND p.status IN ('sent','partial')) AS last_sent_at,
    (SELECT MIN(p.scheduled_at) FROM posts p WHERE p.job_id = j.id AND p.status = 'scheduled') AS next_scheduled_at
  FROM jobs j LEFT JOIN admins a ON a.id = j.created_by`;

const KINDS = ["job", "post", "offer"];
const kindOf = (value) => (KINDS.includes(value) ? value : "job");
// Vagas do Mascote têm tela própria: a biblioteca mostra as outras, "origin=mascote" só elas.
const originSql = (origin) => (origin === "mascote" ? "j.source = 'mascote'" : "j.source != 'mascote'");

function jobPayload(body, kind = "job") {
  const title = String(body.title || "").trim();
  const text = String(body.text || "").trim();
  const image = body.image || null;
  const noun = kind === "post" ? "O post" : kind === "offer" ? "A oferta" : "A vaga";
  if (!title) return { error: kind === "job" ? "Informe o título da vaga." : `Informe um título para ${kind === "offer" ? "a oferta" : "o post"}.` };
  if (!text && !image) return { error: `${noun} precisa de um texto ou de uma imagem.` };
  if (image && !imagePath(image)) return { error: "Imagem inválida. Envie novamente." };
  return {
    data: {
      title: title.slice(0, 200),
      company: kind !== "job" ? null : String(body.company || "").trim().slice(0, 200) || null,
      location: kind !== "job" ? null : String(body.location || "").trim().slice(0, 200) || null,
      text,
      image,
    },
  };
}

// --- Uploads de imagem -----------------------------------------------------
router.post("/uploads", upload.single("image"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Envie um arquivo de imagem (JPG, PNG ou WEBP)." });
  try {
    res.json({ image: await saveImage(req.file.buffer) });
  } catch {
    res.status(400).json({ error: "Não foi possível ler esta imagem." });
  }
});

// --- IA --------------------------------------------------------------------
router.post("/ai/text", async (req, res) => {
  const { image, text, instructions } = req.body || {};
  const imageBase64 = image ? readImageBase64(image) : null;
  if (image && !imageBase64) return res.status(400).json({ error: "Imagem não encontrada." });
  const kind = kindOf(req.body?.kind);
  // Achadinhos têm o próprio modelo de texto (Achadinhos → Configuração)
  const template = kind === "offer" ? null : resolveTemplate("text", kind, req.body?.template_id);
  const result = await generatePostText({ imageBase64, text, instructions, kind, adminId: req.admin.id, template });
  res.json({ ...result, template: template ? { id: template.id, name: template.name } : null });
});

router.post("/ai/image", async (req, res) => {
  const { text, instructions } = req.body || {};
  const kind = kindOf(req.body?.kind);
  const brandName = getSetting("brand_name");
  // Modelo de imagem: escolhido no editor ou o marcado como padrão; provider "card"/"openai" usa o gerador embutido
  const template = req.body?.provider ? resolveTemplate("image", kind, req.body?.template_id ?? "system") : resolveTemplate("image", kind, req.body?.template_id);
  if (template) {
    // Com a OpenRouter atendendo a IA, os modelos feitos para a OpenAI usam o gerador de imagem padrão dela
    const engine = template.engine === "openai" && aiProvider() === "openrouter" ? "openrouter" : template.engine || "openai";
    const reference = template.reference_image ? readImageBuffer(template.reference_image) : null;
    const info = { id: template.id, name: template.name, engine };
    if (engine === "svg") {
      // A IA desenha a arte inteira em SVG (sem gerador de imagem externo)
      const [width, height] = CANVAS[template.size] || CANVAS.vertical;
      const art = await generateSvgArt({
        text, instructions, template, kind, width, height, reference,
        brandName, brandColor: getSetting("brand_color"), adminId: req.admin.id,
      });
      return res.json({ image: await saveImage(art.buffer, { quality: 92 }), card: { headline: art.headline }, provider: "template", template: info });
    }
    const keyName = engine === "openrouter" ? "openrouter_api_key" : "openai_api_key";
    if (!getSetting(keyName)) {
      const label = engine === "openrouter" ? "OpenRouter" : "OpenAI";
      return res.status(400).json({ error: `Este modelo usa a ${label}. Configure a chave da ${label} em Configurações.` });
    }
    const card = await generateCardContent({ text, instructions, kind, adminId: req.admin.id });
    const prompt = fillImagePrompt(template, card, brandName);
    const buffer = engine === "openrouter"
      ? await generateOpenRouterImage(prompt, {
          model: template.model,
          aspectRatio: ASPECTS[template.size] || ASPECTS.vertical,
          quality: template.quality,
          reference,
          adminId: req.admin.id,
        })
      : await generateTemplateImage(prompt, {
          size: SIZES[template.size] || SIZES.vertical,
          quality: template.quality,
          reference,
          adminId: req.admin.id,
        });
    return res.json({ image: await saveImage(buffer), card, provider: "template", template: info });
  }
  const provider = req.body?.provider || getSetting("image_provider");
  const card = await generateCardContent({ text, instructions, kind, adminId: req.admin.id });
  const buffer =
    provider === "openai"
      ? await generateIllustration(card, brandName, { adminId: req.admin.id })
      : await renderCard(card, { brandName, brandColor: getSetting("brand_color") });
  res.json({ image: await saveImage(buffer), card, provider });
});

// Melhorar a qualidade de uma imagem existente: "local" (nitidez/ampliação, sem alterar conteúdo)
// ou "ai" (restauração com IA). Gera uma nova imagem; a original continua disponível para desfazer.
router.post("/images/enhance", async (req, res) => {
  const { image, mode = "local" } = req.body || {};
  const buffer = image ? readImageBuffer(image) : null;
  if (!buffer) return res.status(400).json({ error: "Imagem não encontrada." });
  const before = await imageSize(buffer);
  const out = mode === "ai" ? await restoreImage(buffer, { adminId: req.admin.id }) : await enhanceBuffer(buffer);
  const name = await saveImage(out, { quality: 92 });
  const after = await imageSize(readImageBuffer(name));
  res.json({ image: name, mode, before, after });
});

// --- Biblioteca de vagas ---------------------------------------------------
const STATUSES = ["review", "active", "archived"];
const STATUS_LABEL = { review: "Para revisar", active: "Aprovada", archived: "Arquivada" };

const SORTS = {
  updated: "j.updated_at DESC",
  schedule: "next_scheduled_at IS NULL, next_scheduled_at ASC, j.updated_at DESC",
  sent: "last_sent_at IS NULL, last_sent_at DESC, j.updated_at DESC",
  created: "j.created_at DESC",
};

/**
 * Muda o status da vaga. Só vagas aprovadas podem ser enviadas, então tirar uma vaga de
 * "Aprovada" exige cancelar os agendamentos dela (o painel pede confirmação antes).
 * Retorna null em caso de sucesso ou { status, body } com o erro a responder.
 */
function changeStatus(job, status, cancelSchedules, { queue = true } = {}) {
  if (!STATUSES.includes(status)) return { status: 400, body: { error: "Status inválido." } };
  if (status === job.status) return null;
  const scheduled = db
    .prepare("SELECT COUNT(*) AS n FROM posts WHERE job_id = ? AND status = 'scheduled'")
    .get(job.id).n;
  if (status !== "active" && scheduled) {
    if (!cancelSchedules) {
      return {
        status: 409,
        body: {
          error: `Esta vaga tem ${scheduled} publicação(ões) agendada(s). Para mudar para "${STATUS_LABEL[status]}", elas serão canceladas.`,
          needs_confirm: true,
          scheduled,
        },
      };
    }
    db.prepare("UPDATE posts SET status = 'canceled', finished_at = ? WHERE job_id = ? AND status = 'scheduled'").run(
      nowIso(),
      job.id
    );
  }
  db.prepare("UPDATE jobs SET status = ?, updated_at = ? WHERE id = ?").run(status, nowIso(), job.id);
  if (status === "active" && queue) queueAutoPosts(job.id);
  return null;
}

router.get("/jobs/counts", (req, res) => {
  const rows = db
    .prepare(`SELECT status, COUNT(*) AS n FROM jobs j WHERE kind = ? AND ${originSql(req.query.origin)} GROUP BY status`)
    .all(kindOf(req.query.kind));
  const out = { review: 0, active: 0, archived: 0 };
  for (const r of rows) out[r.status] = r.n;
  res.json(out);
});

router.get("/jobs", (req, res) => {
  const status = STATUSES.includes(req.query.status) ? req.query.status : "active";
  const q = String(req.query.q || "").trim();
  const params = [status, kindOf(req.query.kind)];
  let where = `WHERE j.status = ? AND j.kind = ? AND ${originSql(req.query.origin)}`;
  if (q) {
    where += " AND (j.title LIKE ? OR j.company LIKE ? OR j.location LIKE ? OR j.text LIKE ?)";
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  const tag = req.query.tag ? jobTagFilter(String(req.query.tag)) : null;
  if (tag) {
    where += ` AND ${tag.sql}`;
    params.push(...tag.params);
  }
  const order = SORTS[req.query.sort] || SORTS.updated;
  res.json(attachTags(attachOffers(db.prepare(`${JOB_LIST_SQL} ${where} ORDER BY ${order}`).all(...params))));
});

// Quantas vagas de cada tag (da vaga ou do perfil de origem) existem no status atual — para o filtro.
// Aparecem as tags usadas em alguma vaga deste recorte (qualquer status) e, na biblioteca, as dos perfis.
router.get("/jobs/tag-counts", (req, res) => {
  const status = STATUSES.includes(req.query.status) ? req.query.status : "active";
  const kind = kindOf(req.query.kind);
  const origin = originSql(req.query.origin);
  const current = tagCounts(`j.status = ? AND j.kind = ? AND ${origin}`, [status, kind]);
  const anyStatus = new Map(tagCounts(`j.kind = ? AND ${origin}`, [kind]).map((t) => [t.id, t.n]));
  const fromSources = new Set(
    req.query.origin === "mascote" ? [] : db.prepare("SELECT DISTINCT tag_id FROM ig_source_tags").all().map((r) => r.tag_id)
  );
  const tags = current.filter((t) => anyStatus.get(t.id) || fromSources.has(t.id));
  const none = jobTagFilter("none");
  const untagged = db
    .prepare(`SELECT COUNT(*) AS n FROM jobs j WHERE j.status = ? AND j.kind = ? AND ${origin} AND ${none.sql}`)
    .get(status, kind).n;
  res.json({ tags, untagged });
});

router.get("/jobs/:id", (req, res) => {
  const job = db.prepare(`${JOB_LIST_SQL} WHERE j.id = ?`).get(req.params.id);
  if (!job) return res.status(404).json({ error: "Vaga não encontrada." });
  job.posts = db
    .prepare(
      `SELECT p.id, p.status, p.scheduled_at, p.finished_at, p.auto,
         (SELECT COUNT(*) FROM post_targets t WHERE t.post_id = p.id) AS groups
       FROM posts p WHERE p.job_id = ? ORDER BY (p.status = 'scheduled') DESC, p.scheduled_at DESC LIMIT 20`
    )
    .all(job.id);
  if (job.source === "mascote") job.mascote = mascotePayload(job.id);
  res.json(attachTags(attachOffers([job]))[0]);
});

router.post("/jobs", async (req, res) => {
  const kind = kindOf(req.body?.kind);
  const { data, error } = jobPayload(req.body || {}, kind);
  if (error) return res.status(400).json({ error });
  const { buffer, ...hashes } = await jobHashes(data.image, data.text);
  // Duplicatas só fazem sentido entre vagas (posts podem se repetir de propósito).
  const duplicate = kind === "job" ? await findDuplicate({ ...hashes, buffer }) : null;
  // Vaga criada por quem não pode aprovar espera a revisão de outra pessoa
  const status = kind === "job" && !can(req.admin, "publicar") ? "review" : "active";
  const info = db
    .prepare(
      `INSERT INTO jobs (title, company, location, text, image, status, created_by, image_hash, text_hash, kind)
       VALUES (@title, @company, @location, @text, @image, @status, @created_by, @image_hash, @text_hash, @kind)`
    )
    .run({ ...data, ...hashes, status, created_by: req.admin.id, kind });
  if (kind === "job" && req.body?.tags != null) setJobTags(info.lastInsertRowid, req.body.tags);
  const auto = queueAutoPosts(info.lastInsertRowid);
  res.status(201).json({ ...db.prepare("SELECT * FROM jobs WHERE id = ?").get(info.lastInsertRowid), duplicate, auto });
});

router.put("/jobs/:id", async (req, res) => {
  const current = db.prepare("SELECT * FROM jobs WHERE id = ?").get(req.params.id);
  if (!current) return res.status(404).json({ error: "Vaga não encontrada." });
  const { data, error } = jobPayload(req.body || {}, current.kind);
  if (error) return res.status(400).json({ error });
  const hashes =
    current.image === data.image && current.text === data.text
      ? { image_hash: current.image_hash, text_hash: current.text_hash }
      : await jobHashes(data.image, data.text).then(({ buffer, ...h }) => h);
  // No Match, a vaga pode ter sido decidida por outra pessoa enquanto era editada: salvar não a devolve para a revisão
  if (req.body?.via === "match" && db.prepare("SELECT status FROM jobs WHERE id = ?").get(current.id)?.status !== "review") {
    return res.status(409).json({ error: "Outra pessoa já revisou esta vaga.", reviewed: true });
  }
  // "status" muda o status junto com o salvamento; "approve: true" é o atalho de aprovar.
  const wanted = req.body?.approve ? "active" : req.body?.status || current.status;
  const failure = changeStatus(current, wanted, req.body?.cancel_schedules, { queue: false });
  if (failure) return res.status(failure.status).json(failure.body);
  db.prepare(
    `UPDATE jobs SET title=@title, company=@company, location=@location, text=@text, image=@image,
       image_hash=@image_hash, text_hash=@text_hash, updated_at=@now WHERE id=@id`
  ).run({ ...data, ...hashes, now: nowIso(), id: current.id });
  if (current.kind === "job" && req.body?.tags != null) setJobTags(current.id, req.body.tags);
  if (current.image && current.image !== data.image) deleteImageIfUnused(db, current.image);
  // Aprovada agora: entra na fila automática do Instagram já com o conteúdo salvo.
  const auto = wanted === "active" && current.status !== "active" ? queueAutoPosts(current.id) : [];
  res.json({ ...db.prepare("SELECT * FROM jobs WHERE id = ?").get(current.id), auto });
});

router.post("/jobs/:id/approve", (req, res) => {
  const info = db
    .prepare("UPDATE jobs SET status = 'active', updated_at = ? WHERE id = ? AND status = 'review'")
    .run(nowIso(), req.params.id);
  if (!info.changes) return res.status(409).json({ error: "Esta vaga não está aguardando revisão." });
  res.json({ ok: true, auto: queueAutoPosts(Number(req.params.id)) });
});

router.post("/jobs/:id/status", (req, res) => {
  const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(req.params.id);
  if (!job) return res.status(404).json({ error: "Vaga não encontrada." });
  if (req.body?.via === "match" && req.body.status === "archived" && job.status !== "review") {
    return res.status(409).json({ error: "Outra pessoa já revisou esta vaga.", reviewed: true });
  }
  const failure = changeStatus(job, req.body?.status, req.body?.cancel_schedules, { queue: false });
  if (failure) return res.status(failure.status).json(failure.body);
  const auto = req.body.status === "active" && job.status !== "active" ? queueAutoPosts(job.id) : [];
  // Decisões do Match contam para a meta e a sequência; desfazer tira da conta
  if (req.body.via === "match" && req.body.status === "archived") recordReview(job, req.admin.id, "archived");
  if (req.body.status === "review") forgetReview(job.id);
  res.json({ ok: true, status: req.body.status, auto });
});

router.post("/jobs/:id/archive", (req, res) => {
  const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(req.params.id);
  if (!job) return res.status(404).json({ error: "Vaga não encontrada." });
  const failure = changeStatus(job, req.body?.archived === false ? "active" : "archived", req.body?.cancel_schedules);
  if (failure) return res.status(failure.status).json(failure.body);
  res.json({ ok: true });
});

router.delete("/jobs/:id", (req, res) => {
  const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(req.params.id);
  if (!job) return res.status(404).json({ error: "Vaga não encontrada." });
  const pending = db.prepare("SELECT COUNT(*) AS n FROM posts WHERE job_id = ? AND status = 'scheduled'").get(job.id).n;
  if (pending) {
    return res.status(409).json({ error: "Esta vaga tem publicações agendadas. Cancele-as antes de excluir." });
  }
  db.prepare("DELETE FROM jobs WHERE id = ?").run(job.id);
  deleteImageIfUnused(db, job.image);
  res.json({ ok: true });
});

export default router;
