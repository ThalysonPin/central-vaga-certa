import { db, nowIso } from "./db.js";
import { IG_FORMATS } from "./services/igpublish.js";
import { attachTags, parseTagNames, sameTag } from "./tags.js";

/**
 * Automação do Instagram: quando uma vaga fica "Aprovada", entra na fila das contas com a
 * automação ligada, respeitando o intervalo mínimo entre publicações e a janela de horário.
 * Cada conta recebe todas as vagas ou só as que têm uma das tags escolhidas (ex.: a cidade da página).
 */

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseFormats(value) {
  return [...new Set(String(value || "").split(",").map((f) => f.trim()).filter((f) => IG_FORMATS[f]))];
}

export function validTime(value) {
  return TIME.test(String(value || ""));
}

/** Ajusta a data para dentro da janela de horário (horário do servidor). */
export function fitWindow(date, start, end) {
  const d = new Date(date);
  if (!validTime(start) || !validTime(end) || start === end) return d;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const now = d.getHours() * 60 + d.getMinutes();
  const s = sh * 60 + sm;
  const e = eh * 60 + em;
  if (s < e) {
    if (now < s) d.setHours(sh, sm, 0, 0);
    else if (now > e) {
      d.setDate(d.getDate() + 1);
      d.setHours(sh, sm, 0, 0);
    }
  } else if (now > e && now < s) {
    // janela que passa da meia-noite (ex.: 20:00–02:00)
    d.setHours(sh, sm, 0, 0);
  }
  return d;
}

/** Próximo horário livre da conta: depois do último automático + intervalo, dentro da janela. */
export function nextSlot(account) {
  const last = db
    .prepare(
      `SELECT MAX(p.scheduled_at) AS t FROM posts p
       WHERE p.auto = 1 AND p.status IN ('scheduled','sending','sent','partial')
         AND EXISTS (SELECT 1 FROM post_targets t WHERE t.post_id = p.id AND t.ig_account_id = ?)`
    )
    .get(account.id).t;
  const interval = Math.max(5, Number(account.auto_interval_min) || 60) * 60_000;
  const earliest = Date.now() + 2 * 60_000;
  const candidate = last ? Math.max(earliest, Date.parse(last) + interval) : earliest;
  return fitWindow(new Date(candidate), account.auto_start, account.auto_end);
}

/** A conta recebe esta vaga? No modo "tags" basta uma tag em comum; vaga sem tag em comum fica de fora. */
export function accountAccepts(account, tagNames) {
  if (account.auto_scope !== "tags") return true;
  return parseTagNames(account.auto_tags).some((wanted) => tagNames.some((name) => sameTag(wanted, name)));
}

/**
 * Destinos já marcados ao publicar uma vaga. Grupos do WhatsApp vêm desmarcados, a não ser que tenham uma
 * tag da vaga. Contas do Instagram com filtro de tags vêm marcadas nas vagas que combinam. Contas sem filtro de tags só vêm
 * marcadas com a automação ligada (nas outras, a escolha é sempre manual).
 */
export function suggestDestinations(tagNames) {
  const match = (value) => parseTagNames(value).find((wanted) => tagNames.some((name) => sameTag(wanted, name)));
  const groups = db
    .prepare("SELECT * FROM wa_groups WHERE enabled = 1 ORDER BY name COLLATE NOCASE")
    .all()
    .map((g) => {
      const tag = match(g.tags);
      return { jid: g.jid, name: g.name, size: g.size, tags: parseTagNames(g.tags), selected: Boolean(tag), matched: tag || null };
    });
  const accounts = db
    .prepare("SELECT * FROM ig_accounts WHERE enabled = 1 ORDER BY username COLLATE NOCASE")
    .all()
    .map((a) => {
      const byTag = a.auto_scope === "tags";
      const tag = byTag ? match(a.auto_tags) : null;
      return {
        id: a.id,
        username: a.username,
        picture_url: a.picture_url,
        tags: byTag ? parseTagNames(a.auto_tags) : [],
        formats: parseFormats(a.auto_formats),
        auto: Boolean(a.auto_enabled),
        selected: byTag ? Boolean(tag) : Boolean(a.auto_enabled),
        matched: tag || null,
      };
    });
  return { groups, accounts };
}

/** Coloca a vaga na fila automática das contas configuradas. Retorna as publicações criadas. */
export function queueAutoPosts(jobId) {
  const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(jobId);
  if (!job || job.kind !== "job" || job.status !== "active" || !job.image) return [];
  const accounts = db.prepare("SELECT * FROM ig_accounts WHERE enabled = 1 AND auto_enabled = 1").all();
  const tagNames = attachTags([job])[0].tags.map((t) => t.name); // da própria vaga + herdadas do perfil de origem
  const created = [];
  for (const account of accounts) {
    if (!accountAccepts(account, tagNames)) continue;
    const formats = parseFormats(account.auto_formats);
    if (!formats.length) continue;
    const already = db
      .prepare(
        `SELECT 1 FROM posts p JOIN post_targets t ON t.post_id = p.id
         WHERE p.job_id = ? AND p.auto = 1 AND t.ig_account_id = ? AND p.status != 'canceled' LIMIT 1`
      )
      .get(job.id, account.id);
    if (already) continue;
    const when = nextSlot(account).toISOString();
    const id = db.transaction(() => {
      const info = db
        .prepare(
          `INSERT INTO posts (job_id, job_title, text, image, send_image, scheduled_at, kind, auto, created_at)
           VALUES (?, ?, ?, ?, 1, ?, 'job', 1, ?)`
        )
        .run(job.id, job.title, job.text, job.image, when, nowIso());
      const add = db.prepare(
        `INSERT INTO post_targets (post_id, group_jid, group_name, channel, ig_account_id, ig_format)
         VALUES (?, ?, ?, 'instagram', ?, ?)`
      );
      for (const f of formats) add.run(info.lastInsertRowid, `ig:${account.id}:${f}`, `@${account.username} · ${IG_FORMATS[f]}`, account.id, f);
      return info.lastInsertRowid;
    })();
    created.push({ id, account: account.username, scheduled_at: when });
  }
  if (created.length) console.log(`[automação] vaga #${job.id} na fila do Instagram: ${created.map((c) => `@${c.account} ${c.scheduled_at}`).join(", ")}`);
  return created;
}
