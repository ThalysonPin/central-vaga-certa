import { db, nowIso } from "./db.js";
import { SCHEDULER_INTERVAL_SECONDS, SEND_DELAY_MS } from "./config.js";
import { getSetting } from "./settings.js";
import { sendImage, sendText, messageId } from "./services/evolution.js";
import { readImageBase64 } from "./services/images.js";

const CAPTION_LIMIT = 1000; // legendas muito longas são cortadas pelo WhatsApp
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let running = false;

export function finalText(text) {
  const footer = getSetting("message_footer");
  const append = getSetting("append_footer") === "1";
  const body = String(text || "").trim();
  if (append && footer && !body.includes(footer.trim())) return `${body}\n\n${footer.trim()}`;
  return body;
}

async function deliver(post, target) {
  const text = finalText(post.text);
  const base64 = post.send_image && post.image ? readImageBase64(post.image) : null;
  if (post.send_image && post.image && !base64) throw new Error("Imagem da publicação não encontrada no servidor.");

  if (base64) {
    if (text.length <= CAPTION_LIMIT) {
      return messageId(await sendImage(target.group_jid, base64, text));
    }
    await sendImage(target.group_jid, base64, "");
    await sleep(1500);
    return messageId(await sendText(target.group_jid, text));
  }
  return messageId(await sendText(target.group_jid, text));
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

/** Envia uma publicação para todos os grupos pendentes. */
export async function processPost(postId) {
  const claimed = db
    .prepare("UPDATE posts SET status = 'sending' WHERE id = ? AND status IN ('scheduled', 'sending')")
    .run(postId);
  if (!claimed.changes) return;

  const post = db.prepare("SELECT * FROM posts WHERE id = ?").get(postId);
  const targets = db
    .prepare("SELECT * FROM post_targets WHERE post_id = ? AND status = 'pending' ORDER BY id")
    .all(postId);

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    try {
      const id = await deliver(post, t);
      db.prepare("UPDATE post_targets SET status='sent', message_id=?, sent_at=?, error=NULL WHERE id=?").run(
        id,
        nowIso(),
        t.id
      );
    } catch (err) {
      console.error(`[envio] post ${postId} → ${t.group_name}: ${err.message}`);
      db.prepare("UPDATE post_targets SET status='failed', error=?, sent_at=? WHERE id=?").run(
        String(err.message).slice(0, 500),
        nowIso(),
        t.id
      );
    }
    if (i < targets.length - 1) await sleep(SEND_DELAY_MS);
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
