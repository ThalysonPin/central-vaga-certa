import { Router } from "express";
import { db, nowIso } from "../db.js";
import { imagePath, deleteImageIfUnused } from "../services/images.js";
import { triggerScheduler, finalText } from "../scheduler.js";
import { IG_FORMATS, igCaption } from "../services/igpublish.js";
import { suggestDestinations } from "../automation.js";
import { attachTags, parseTagNames } from "../tags.js";
import { recordReview } from "../match.js";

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
  if (!Array.isArray(jids)) return { groups: [] };
  const stmt = db.prepare("SELECT jid, name FROM wa_groups WHERE jid = ?");
  const groups = [];
  for (const jid of new Set(jids)) {
    const g = stmt.get(jid);
    if (!g) return { error: "Um dos grupos selecionados não existe mais. Sincronize os grupos." };
    groups.push(g);
  }
  return { groups };
}

/** Destinos do Instagram: [{ account_id, format }] com format = feed | story | reel. */
function resolveInstagram(list) {
  if (!Array.isArray(list)) return { ig: [] };
  const stmt = db.prepare("SELECT id, username FROM ig_accounts WHERE id = ?");
  const seen = new Set();
  const ig = [];
  for (const item of list) {
    const format = String(item?.format || "");
    if (!IG_FORMATS[format]) return { error: "Formato do Instagram inválido." };
    const account = stmt.get(String(item?.account_id || ""));
    if (!account) return { error: "Uma das contas do Instagram não está mais conectada. Atualize as contas na tela Instagram." };
    const key = `${account.id}:${format}`;
    if (seen.has(key)) continue;
    seen.add(key);
    ig.push({ ...account, format });
  }
  return { ig };
}

const addTargetStmt = () =>
  db.prepare(
    `INSERT INTO post_targets (post_id, group_jid, group_name, channel, ig_account_id, ig_format)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

function insertTargets(postId, groups, ig) {
  const add = addTargetStmt();
  for (const g of groups) add.run(postId, g.jid, g.name, "whatsapp", null, null);
  for (const a of ig) add.run(postId, `ig:${a.id}:${a.format}`, `@${a.username} · ${IG_FORMATS[a.format]}`, "instagram", a.id, a.format);
}

const cleanCaption = (value) => (value == null ? null : String(value).trim().slice(0, 2200) || null);

router.get("/posts", (req, res) => {
  if (req.query.view === "history") {
    return res.json(
      loadPosts("WHERE p.status NOT IN ('scheduled','sending')", [], "COALESCE(p.finished_at, p.scheduled_at) DESC", 300)
    );
  }
  res.json(loadPosts("WHERE p.status IN ('scheduled','sending')", []));
});

// Destinos da vaga com os que combinam com as tags dela já marcados. "tags" simula tags ainda não salvas.
router.get("/jobs/:id/destinations", (req, res) => {
  const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(req.params.id);
  if (!job) return res.status(404).json({ error: "Vaga não encontrada." });
  const { job_tags, source_tags } = attachTags([job])[0];
  const own = req.query.tags === undefined ? job_tags.map((t) => t.name) : parseTagNames(req.query.tags);
  res.json(suggestDestinations([...own, ...source_tags.map((t) => t.name)]));
});

router.post("/posts/preview", (req, res) => {
  const text = req.body?.text || "";
  const kind = ["offer", "post"].includes(req.body?.kind) ? req.body.kind : "job";
  res.json({ text: finalText(text, kind), ig_caption: igCaption({ text, ig_caption: req.body?.ig_caption, kind }) });
});

router.post("/posts", (req, res) => {
  const body = req.body || {};
  const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(body.job_id);
  if (!job) return res.status(404).json({ error: "Conteúdo não encontrado na biblioteca." });
  // Post pronto da Lomadee: publicar já é a aprovação dele. No Match, "approve" aprova e publica de uma vez;
  // os destinos foram escolhidos ali, então a vaga não entra também na fila automática do Instagram.
  const approving = job.status === "review" && (job.kind === "offer" || body.approve === true);
  // Com mais de uma pessoa no Match, a vaga pode já ter sido decidida: publicar de novo a repetiria nos grupos
  if (body.approve === true && job.status !== "review") return res.status(409).json({ error: "Outra pessoa já revisou esta vaga.", reviewed: true });
  if (job.status === "review" && !approving) {
    return res.status(409).json({ error: "Esta vaga ainda não foi revisada. Aprove-a antes de publicar." });
  }
  if (job.status !== "active" && !approving) {
    return res.status(409).json({
      error:
        job.kind === "post"
          ? "Este post está arquivado. Restaure-o antes de publicar."
          : job.kind === "offer"
            ? "Esta oferta está arquivada. Restaure-a antes de publicar."
            : "Esta vaga está arquivada. Restaure-a antes de publicar.",
    });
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
  const { ig, error: igError } = resolveInstagram(body.instagram);
  if (igError) return res.status(400).json({ error: igError });
  if (!groups.length && !ig.length) return res.status(400).json({ error: "Escolha pelo menos um grupo ou uma conta do Instagram." });
  if (ig.length && !image) return res.status(400).json({ error: "Para publicar no Instagram, o conteúdo precisa ter imagem." });

  const create = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO posts (job_id, job_title, text, image, send_image, scheduled_at, created_by, kind, ig_caption)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(job.id, job.title, text, image, sendImage ? 1 : 0, schedule.iso, req.admin.id, job.kind, cleanCaption(body.ig_caption));
    insertTargets(info.lastInsertRowid, groups, ig);
    if (approving) db.prepare("UPDATE jobs SET status = 'active', updated_at = ? WHERE id = ?").run(nowIso(), job.id);
    if (approving && body.approve === true) recordReview(job, req.admin.id, "published");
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

  const igCaptionValue = body.ig_caption === undefined ? post.ig_caption : cleanCaption(body.ig_caption);
  const update = db.transaction(() => {
    db.prepare(
      "UPDATE posts SET text = ?, image = ?, send_image = ?, scheduled_at = ?, ig_caption = ? WHERE id = ? AND status = 'scheduled'"
    ).run(text, image, sendImage ? 1 : 0, schedule.iso, igCaptionValue, post.id);
    // Cada canal só é substituído quando enviado no corpo da requisição.
    const current = db.prepare("SELECT channel, group_jid, ig_account_id, ig_format FROM post_targets WHERE post_id = ?").all(post.id);
    const groups = body.group_jids || current.filter((t) => t.channel === "whatsapp").map((t) => t.group_jid);
    const ig =
      body.instagram ||
      current.filter((t) => t.channel === "instagram").map((t) => ({ account_id: t.ig_account_id, format: t.ig_format }));
    const resolvedGroups = resolveGroups(groups);
    if (resolvedGroups.error) throw Object.assign(new Error(resolvedGroups.error), { status: 400 });
    const resolvedIg = resolveInstagram(ig);
    if (resolvedIg.error) throw Object.assign(new Error(resolvedIg.error), { status: 400 });
    if (!resolvedGroups.groups.length && !resolvedIg.ig.length) {
      throw Object.assign(new Error("Escolha pelo menos um grupo ou uma conta do Instagram."), { status: 400 });
    }
    if (resolvedIg.ig.length && !image) {
      throw Object.assign(new Error("Para publicar no Instagram, o conteúdo precisa ter imagem."), { status: 400 });
    }
    if (body.group_jids || body.instagram) {
      db.prepare("DELETE FROM post_targets WHERE post_id = ?").run(post.id);
      insertTargets(post.id, resolvedGroups.groups, resolvedIg.ig);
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
    db.prepare(
      "UPDATE post_targets SET status = 'pending', error = NULL, ig_container_id = NULL WHERE post_id = ? AND status = 'failed'"
    ).run(post.id);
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
