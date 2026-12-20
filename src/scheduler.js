import { db, nowIso } from "./db.js";
import { SCHEDULER_INTERVAL_SECONDS, SEND_DELAY_MS } from "./config.js";
import { getSetting } from "./settings.js";
import { sendImage, sendText, messageId } from "./services/evolution.js";
import { readImageBase64 } from "./services/images.js";
import { publishToInstagram, RetryLater } from "./services/igpublish.js";
import { offerFooter, trackedText } from "./offers.js";

const CAPTION_LIMIT = 1000; // legendas muito longas são cortadas pelo WhatsApp
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let running = false;

/**
 * Texto final do WhatsApp: vagas levam o rodapé das configurações, achadinhos o aviso de afiliado
 * e outros posts vão sem rodapé.
 */
export function finalText(text, kind = "job") {
  const footer =
    kind === "offer" ? offerFooter()
    : kind === "job" && getSetting("append_footer") === "1" ? String(getSetting("message_footer") || "").trim()
    : "";
  const body = String(text || "").trim();
  if (footer && !body.includes(footer)) return body ? `${body}\n\n${footer}` : footer;
  return body;
}

async function deliver(post, target, cache) {
  if (target.channel === "instagram") return publishToInstagram(post, target, cache);
  const text = await trackedText(post, target, finalText(post.text, post.kind));
  const base64 = post.send_image && post.image ? readImageBase64(post.image) : null;
  if (post.send_image && post.image && !base64) throw new Error("Imagem da publicação não encontrada no servidor.");

  if (base64) {
    if (text.length <= CAPTION_LIMIT) {
      return { id: messageId(await sendImage(target.group_jid, base64, text)) };
    }
    await sendImage(target.group_jid, base64, "");
    await sleep(1500);
    return { id: messageId(await sendText(target.group_jid, text)) };
  }
  return { id: messageId(await sendText(target.group_jid, text)) };
}

function refreshPostStatus(postId) {
  const counts = db
    .prepare(
      `SELECT SUM(status='pending') AS pending, SUM(status='sent') AS sent, SUM(status='failed') AS failed
       FROM post_targets WHERE post_id = ?`
    )
    .get(postId);
  if (counts.pending > 0) return;
  const status = counts.failed === 0 ? "sent" : counts.sent === 0 ? "failed" : "partial";
  db.prepare("UPDATE posts SET status = ?, finished_at = ? WHERE id = ?").run(status, nowIso(), postId);
}

/** Envia uma publicação para todos os destinos pendentes (grupos do WhatsApp e contas do Instagram). */
export async function processPost(postId) {
  const claimed = db
    .prepare("UPDATE posts SET status = 'sending' WHERE id = ? AND status IN ('scheduled', 'sending')")
    .run(postId);
  if (!claimed.changes) return;

  const post = db.prepare("SELECT * FROM posts WHERE id = ?").get(postId);
  if (post.auto && post.job_id) {
    // Publicação automática: usa o conteúdo atual da vaga (pode ter sido editada depois de entrar na fila).
    const job = db.prepare("SELECT text, image FROM jobs WHERE id = ?").get(post.job_id);
    if (job) Object.assign(post, { text: job.text, image: job.image || post.image });
  }
  const targets = db
    .prepare("SELECT * FROM post_targets WHERE post_id = ? AND status = 'pending' ORDER BY id")
    .all(postId);

  const cache = new Map(); // mídias do Instagram geradas uma vez por publicação
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    try {
      const { id, permalink = null } = await deliver(post, t, cache);
      db.prepare("UPDATE post_targets SET status='sent', message_id=?, permalink=?, sent_at=?, error=NULL WHERE id=?").run(
        id,
        permalink,
        nowIso(),
        t.id
      );
    } catch (err) {
      if (err instanceof RetryLater) {
        // continua pendente; o próximo ciclo do agendador verifica de novo
        db.prepare("UPDATE post_targets SET error=? WHERE id=?").run(err.message, t.id);
        continue;
      }
      console.error(`[envio] post ${postId} → ${t.group_name}: ${err.message}`);
      db.prepare("UPDATE post_targets SET status='failed', error=?, sent_at=? WHERE id=?").run(
        String(err.message).slice(0, 500),
        nowIso(),
        t.id
      );
    }
    if (i < targets.length - 1 && t.channel !== "instagram") await sleep(SEND_DELAY_MS);
  }
  refreshPostStatus(postId);
}

async function tick() {
  if (running) return;
  running = true;
  try {
    const due = db
      .prepare(
        "SELECT id FROM posts WHERE status IN ('scheduled','sending') AND scheduled_at <= ? ORDER BY scheduled_at LIMIT 20"
      )
      .all(nowIso());
    for (const { id } of due) await processPost(id);
  } catch (err) {
    console.error("[agendador]", err);
  } finally {
    running = false;
  }
}

/** Dispara uma verificação imediata (usado ao "publicar agora"). */
export function triggerScheduler() {
  setImmediate(tick);
}

export function startScheduler() {
  // Publicações interrompidas no meio (ex.: reinício do servidor) continuam de onde pararam:
  // apenas os grupos ainda pendentes são enviados.
  setInterval(tick, SCHEDULER_INTERVAL_SECONDS * 1000);
  tick();
  console.log(`[agendador] ativo — verificando a cada ${SCHEDULER_INTERVAL_SECONDS}s`);
}
