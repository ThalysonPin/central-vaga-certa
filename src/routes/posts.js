import { Router } from "express";
import { db, nowIso } from "../db.js";
import { imagePath, deleteImageIfUnused } from "../services/images.js";
import { triggerScheduler, finalText } from "../scheduler.js";

const router = Router();

function loadPosts(where, params, order = "p.scheduled_at ASC", limit = 200) {
  const posts = db
    .prepare(
      `SELECT p.*, a.name AS created_by_name FROM posts p
       LEFT JOIN admins a ON a.id = p.created_by
       ${where} ORDER BY ${order} LIMIT ${limit}`
    )
    .all(...params);
  const targets = db.prepare("SELECT * FROM post_targets WHERE post_id = ? ORDER BY id");
  for (const p of posts) p.targets = targets.all(p.id);
  return posts;
}

function parseSchedule(value) {
  if (!value) return { iso: nowIso(), now: true };
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return { error: "Data de agendamento inválida." };
  if (d.getTime() < Date.now() - 60_000) return { error: "A data de agendamento já passou." };
  return { iso: d.toISOString(), now: d.getTime() <= Date.now() };
}

function resolveGroups(jids) {
  if (!Array.isArray(jids) || !jids.length) return { error: "Selecione pelo menos um grupo." };
  const stmt = db.prepare("SELECT jid, name FROM wa_groups WHERE jid = ?");
  const groups = [];
  for (const jid of new Set(jids)) {
    const g = stmt.get(jid);
    if (!g) return { error: "Um dos grupos selecionados não existe mais. Sincronize os grupos." };
    groups.push(g);
  }
  return { groups };
}

router.get("/posts", (req, res) => {
  if (req.query.view === "history") {
    return res.json(
      loadPosts("WHERE p.status NOT IN ('scheduled','sending')", [], "COALESCE(p.finished_at, p.scheduled_at) DESC", 300)
    );
  }
  res.json(loadPosts("WHERE p.status IN ('scheduled','sending')", []));
});

router.post("/posts/preview", (req, res) => {
  res.json({ text: finalText(req.body?.text || "") });
});

router.post("/posts", (req, res) => {
  const body = req.body || {};
  const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(body.job_id);
  if (!job) return res.status(404).json({ error: "Vaga não encontrada." });
  if (job.status === "review") {
    return res.status(409).json({ error: "Esta vaga ainda não foi revisada. Aprove-a antes de publicar." });
  }
  if (job.status !== "active") {
    return res.status(409).json({ error: "Esta vaga está arquivada. Restaure-a antes de publicar." });
  }

  const text = String(body.text ?? job.text ?? "").trim();
  const image = body.image === undefined ? job.image : body.image || null;
  const sendImage = body.send_image !== false && Boolean(image);
  if (!text && !sendImage) return res.status(400).json({ error: "A publicação precisa de texto ou imagem." });
  if (image && !imagePath(image)) return res.status(400).json({ error: "Imagem inválida." });

  const schedule = parseSchedule(body.scheduled_at);
  if (schedule.error) return res.status(400).json({ error: schedule.error });
  const { groups, error } = resolveGroups(body.group_jids);
  if (error) return res.status(400).json({ error });

  const create = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO posts (job_id, job_title, text, image, send_image, scheduled_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(job.id, job.title, text, image, sendImage ? 1 : 0, schedule.iso, req.admin.id);
    const addTarget = db.prepare("INSERT INTO post_targets (post_id, group_jid, group_name) VALUES (?, ?, ?)");
    for (const g of groups) addTarget.run(info.lastInsertRowid, g.jid, g.name);
    if (body.save_text_to_job && text !== job.text) {
      db.prepare("UPDATE jobs SET text = ?, updated_at = ? WHERE id = ?").run(text, nowIso(), job.id);
    }
    return info.lastInsertRowid;
  });
  const id = create();
  if (schedule.now) triggerScheduler();
  res.status(201).json(loadPosts("WHERE p.id = ?", [id])[0]);
});

router.put("/posts/:id", (req, res) => {
  const post = db.prepare("SELECT * FROM posts WHERE id = ?").get(req.params.id);
  if (!post) return res.status(404).json({ error: "Publicação não encontrada." });
  if (post.status !== "scheduled") return res.status(409).json({ error: "Só é possível editar publicações agendadas." });

  const body = req.body || {};
  const text = String(body.text ?? post.text).trim();
  const image = body.image === undefined ? post.image : body.image || null;
  const sendImage = (body.send_image ?? Boolean(post.send_image)) !== false && Boolean(image);
  if (!text && !sendImage) return res.status(400).json({ error: "A publicação precisa de texto ou imagem." });
  if (image && !imagePath(image)) return res.status(400).json({ error: "Imagem inválida." });
  const schedule = parseSchedule(body.scheduled_at ?? post.scheduled_at);
  if (schedule.error) return res.status(400).json({ error: schedule.error });

  const update = db.transaction(() => {
    db.prepare("UPDATE posts SET text = ?, image = ?, send_image = ?, scheduled_at = ? WHERE id = ? AND status = 'scheduled'").run(
      text,
      image,
      sendImage ? 1 : 0,
      schedule.iso,
      post.id
    );
    if (body.group_jids) {
      const { groups, error } = resolveGroups(body.group_jids);
      if (error) throw Object.assign(new Error(error), { status: 400 });
      db.prepare("DELETE FROM post_targets WHERE post_id = ?").run(post.id);
      const addTarget = db.prepare("INSERT INTO post_targets (post_id, group_jid, group_name) VALUES (?, ?, ?)");
      for (const g of groups) addTarget.run(post.id, g.jid, g.name);
    }
  });
  update();
  if (post.image !== image) deleteImageIfUnused(db, post.image);
  if (schedule.now) triggerScheduler();
  res.json(loadPosts("WHERE p.id = ?", [post.id])[0]);
});

router.post("/posts/:id/send-now", (req, res) => {
  const info = db
    .prepare("UPDATE posts SET scheduled_at = ? WHERE id = ? AND status = 'scheduled'")
    .run(nowIso(), req.params.id);
  if (!info.changes) return res.status(409).json({ error: "Esta publicação não está mais agendada." });
  triggerScheduler();
  res.json({ ok: true });
});

router.post("/posts/:id/cancel", (req, res) => {
  const info = db
    .prepare("UPDATE posts SET status = 'canceled', finished_at = ? WHERE id = ? AND status = 'scheduled'")
    .run(nowIso(), req.params.id);
  if (!info.changes) return res.status(409).json({ error: "Esta publicação não pode mais ser cancelada." });
  res.json({ ok: true });
});

router.post("/posts/:id/retry", (req, res) => {
  const post = db.prepare("SELECT * FROM posts WHERE id = ?").get(req.params.id);
  if (!post) return res.status(404).json({ error: "Publicação não encontrada." });
  if (!["failed", "partial"].includes(post.status)) {
    return res.status(409).json({ error: "Só é possível reenviar publicações com falha." });
  }
  db.transaction(() => {
    db.prepare("UPDATE post_targets SET status = 'pending', error = NULL WHERE post_id = ? AND status = 'failed'").run(post.id);
    db.prepare("UPDATE posts SET status = 'scheduled', scheduled_at = ?, finished_at = NULL WHERE id = ?").run(nowIso(), post.id);
  })();
  triggerScheduler();
  res.json({ ok: true });
});

router.delete("/posts/:id", (req, res) => {
  const post = db.prepare("SELECT * FROM posts WHERE id = ?").get(req.params.id);
  if (!post) return res.status(404).json({ error: "Publicação não encontrada." });
  if (["scheduled", "sending"].includes(post.status)) {
    return res.status(409).json({ error: "Cancele a publicação antes de removê-la do histórico." });
  }
  db.prepare("DELETE FROM posts WHERE id = ?").run(post.id);
  deleteImageIfUnused(db, post.image);
  res.json({ ok: true });
});

export default router;
