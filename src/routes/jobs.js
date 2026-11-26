import { Router } from "express";
import multer from "multer";
import { db, nowIso } from "../db.js";
import { saveImage, readImageBase64, imagePath, deleteImageIfUnused } from "../services/images.js";
import { generatePostText, generateCardContent, generateOpenAIImage } from "../services/ai.js";
import { renderCard } from "../services/card.js";
import { getSetting } from "../settings.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype)),
});

const JOB_LIST_SQL = `
  SELECT j.*, a.name AS created_by_name,
    (SELECT COUNT(*) FROM posts p WHERE p.job_id = j.id AND p.status IN ('sent','partial')) AS times_sent,
    (SELECT MAX(p.finished_at) FROM posts p WHERE p.job_id = j.id AND p.status IN ('sent','partial')) AS last_sent_at,
    (SELECT MIN(p.scheduled_at) FROM posts p WHERE p.job_id = j.id AND p.status = 'scheduled') AS next_scheduled_at
  FROM jobs j LEFT JOIN admins a ON a.id = j.created_by`;

function jobPayload(body) {
  const title = String(body.title || "").trim();
  const text = String(body.text || "").trim();
  const image = body.image || null;
  if (!title) return { error: "Informe o título da vaga." };
  if (!text && !image) return { error: "A vaga precisa de um texto ou de uma imagem." };
  if (image && !imagePath(image)) return { error: "Imagem inválida. Envie novamente." };
  return {
    data: {
      title: title.slice(0, 200),
      company: String(body.company || "").trim().slice(0, 200) || null,
      location: String(body.location || "").trim().slice(0, 200) || null,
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
  res.json(await generatePostText({ imageBase64, text, instructions }));
});

router.post("/ai/image", async (req, res) => {
  const { text, instructions } = req.body || {};
  const provider = req.body?.provider || getSetting("image_provider");
  const brandName = getSetting("brand_name");
  const card = await generateCardContent({ text, instructions });
  const buffer =
    provider === "openai"
      ? await generateOpenAIImage(card, brandName)
      : await renderCard(card, { brandName, brandColor: getSetting("brand_color") });
  res.json({ image: await saveImage(buffer), card, provider });
});

// --- Biblioteca de vagas ---------------------------------------------------
router.get("/jobs", (req, res) => {
  const status = req.query.status === "archived" ? "archived" : "active";
  const q = String(req.query.q || "").trim();
  const params = [status];
  let where = "WHERE j.status = ?";
  if (q) {
    where += " AND (j.title LIKE ? OR j.company LIKE ? OR j.location LIKE ? OR j.text LIKE ?)";
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  res.json(db.prepare(`${JOB_LIST_SQL} ${where} ORDER BY j.updated_at DESC`).all(...params));
});

router.get("/jobs/:id", (req, res) => {
  const job = db.prepare(`${JOB_LIST_SQL} WHERE j.id = ?`).get(req.params.id);
  if (!job) return res.status(404).json({ error: "Vaga não encontrada." });
  job.posts = db
    .prepare("SELECT id, status, scheduled_at, finished_at FROM posts WHERE job_id = ? ORDER BY scheduled_at DESC LIMIT 20")
    .all(job.id);
  res.json(job);
});

router.post("/jobs", (req, res) => {
  const { data, error } = jobPayload(req.body || {});
  if (error) return res.status(400).json({ error });
  const info = db
    .prepare(
      "INSERT INTO jobs (title, company, location, text, image, created_by) VALUES (@title, @company, @location, @text, @image, @created_by)"
    )
    .run({ ...data, created_by: req.admin.id });
  res.status(201).json(db.prepare("SELECT * FROM jobs WHERE id = ?").get(info.lastInsertRowid));
});

router.put("/jobs/:id", (req, res) => {
  const current = db.prepare("SELECT * FROM jobs WHERE id = ?").get(req.params.id);
  if (!current) return res.status(404).json({ error: "Vaga não encontrada." });
  const { data, error } = jobPayload(req.body || {});
  if (error) return res.status(400).json({ error });
  db.prepare(
    "UPDATE jobs SET title=@title, company=@company, location=@location, text=@text, image=@image, updated_at=@now WHERE id=@id"
  ).run({ ...data, now: nowIso(), id: current.id });
  if (current.image && current.image !== data.image) deleteImageIfUnused(db, current.image);
  res.json(db.prepare("SELECT * FROM jobs WHERE id = ?").get(current.id));
});

router.post("/jobs/:id/archive", (req, res) => {
  const archived = req.body?.archived !== false;
  const info = db
    .prepare("UPDATE jobs SET status = ?, updated_at = ? WHERE id = ?")
    .run(archived ? "archived" : "active", nowIso(), req.params.id);
  if (!info.changes) return res.status(404).json({ error: "Vaga não encontrada." });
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
