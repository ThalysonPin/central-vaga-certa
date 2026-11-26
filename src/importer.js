import crypto from "node:crypto";
import { db, nowIso } from "./db.js";
import { getSetting } from "./settings.js";
import {
  fetchProfileMedia,
  pickImageUrl,
  downloadImage,
  titleFromCaption,
  normalizeCaption,
} from "./services/instagram.js";
import {
  saveImage,
  imageSize,
  enhanceBuffer,
  imageHash,
  hashDistance,
  pixelDifference,
  readImageBuffer,
} from "./services/images.js";

// Imagens parecidas só geram um AVISO na revisão (nunca descarte automático): páginas de vagas
// costumam usar o mesmo modelo visual, e uma vaga diferente pode ter hash muito próximo.
const SIMILAR_DISTANCE = 40; // de 256 bits (triagem rápida)
const SIMILAR_PIXELS = 15; // diferença média de pixels para confirmar (0–255)
const DUPLICATE_WINDOW_DAYS = 60;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let running = false;
let lastRun = 0;

export function textHash(text) {
  const norm = normalizeCaption(text);
  return norm.length >= 40 ? crypto.createHash("sha1").update(norm).digest("hex") : null;
}

/** Calcula os hashes usados na detecção de duplicatas de uma vaga. */
export async function jobHashes(image, text) {
  let image_hash = null;
  const buf = image ? readImageBuffer(image) : null;
  if (buf) image_hash = await imageHash(buf).catch(() => null);
  return { image_hash, text_hash: textHash(text), buffer: buf };
}

/**
 * Procura uma vaga recente igual. Legenda idêntica = duplicata certa;
 * imagem muito parecida = possível duplicata (fica para o administrador decidir).
 */
export async function findDuplicate({ image_hash, text_hash, buffer }, excludeId = null) {
  const since = new Date(Date.now() - DUPLICATE_WINDOW_DAYS * 86400_000).toISOString();
  if (text_hash) {
    const row = db
      .prepare("SELECT id, title FROM jobs WHERE text_hash = ? AND created_at >= ? AND id IS NOT ? LIMIT 1")
      .get(text_hash, since, excludeId);
    if (row) return { ...row, reason: "mesma legenda", certain: true };
  }
  if (image_hash) {
    const rows = db
      .prepare("SELECT id, title, image_hash FROM jobs WHERE image_hash IS NOT NULL AND created_at >= ? AND id IS NOT ?")
      .all(since, excludeId);
    const candidates = rows
      .map((r) => ({ ...r, d: hashDistance(r.image_hash, image_hash) }))
      .filter((r) => r.d <= SIMILAR_DISTANCE)
      .sort((a, b) => a.d - b.d)
      .slice(0, 5);
    for (const c of candidates) {
      const other = c.d === 0 || !buffer ? null : readImageBuffer(db.prepare("SELECT image FROM jobs WHERE id = ?").get(c.id)?.image);
      const diff = other ? await pixelDifference(buffer, other) : 0;
      if (diff <= SIMILAR_PIXELS) return { id: c.id, title: c.title, reason: "imagem muito parecida", certain: false };
    }
  }
  return null;
}

function recordMedia(source, m, status, { jobId = null, detail = null } = {}) {
  db.prepare(
    `INSERT OR IGNORE INTO ig_media (media_id, source_id, username, permalink, posted_at, status, job_id, detail)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(m.id, source.id, source.username, m.permalink || null, m.timestamp || null, status, jobId, detail);
}

async function importMedia(source, m) {
  const caption = String(m.caption || "").trim();
  const url = pickImageUrl(m);
  let buffer = null;
  if (url) buffer = await downloadImage(url);
  if (!buffer && !caption) {
    recordMedia(source, m, "no_image", { detail: "Publicação sem imagem disponível e sem legenda." });
    return "skipped";
  }

  const hashes = {
    image_hash: buffer ? await imageHash(buffer) : null,
    text_hash: textHash(caption),
  };
  const dup = await findDuplicate({ ...hashes, buffer });
  if (dup?.certain) {
    recordMedia(source, m, "duplicate", { jobId: dup.id, detail: `Igual à vaga #${dup.id} (${dup.reason}).` });
    return "duplicate";
  }

  let image = null;
  if (buffer) {
    const { width } = await imageSize(buffer);
    const enhance = getSetting("ig_auto_enhance") === "1" && width > 0 && width < 1000;
    image = enhance ? await saveImage(await enhanceBuffer(buffer), { quality: 92 }) : await saveImage(buffer);
  }

  const info = db
    .prepare(
      `INSERT INTO jobs (title, text, image, status, source, source_username, source_url, source_posted_at,
                         source_caption, image_hash, text_hash, duplicate_of)
       VALUES (?, ?, ?, 'review', 'instagram', ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      titleFromCaption(caption, source.username).slice(0, 200),
      caption,
      image,
      source.username,
      m.permalink || null,
      m.timestamp ? new Date(m.timestamp).toISOString() : null,
      caption,
      hashes.image_hash,
      hashes.text_hash,
      dup ? dup.id : null
    );
  recordMedia(source, m, "imported", {
    jobId: info.lastInsertRowid,
    detail: dup ? `Possível duplicata da vaga #${dup.id} (${dup.reason}).` : null,
  });
  return "imported";
}

/** Sincroniza um perfil: importa para a biblioteca as publicações novas do feed. */
export async function syncSource(sourceId) {
  const source = db.prepare("SELECT * FROM ig_sources WHERE id = ?").get(sourceId);
  if (!source) throw Object.assign(new Error("Perfil não encontrado."), { status: 404 });
  const result = { imported: 0, duplicate: 0, skipped: 0, errors: 0 };
  const errors = [];
  try {
    const profile = await fetchProfileMedia(source.username);
    const cutoff = source.initial_sync_done
      ? 0
      : Date.now() - Math.max(0, Number(getSetting("ig_initial_days")) || 0) * 86400_000;
    const seen = db.prepare("SELECT 1 FROM ig_media WHERE media_id = ?");
    const fresh = profile.media
      .filter((m) => m.id && !seen.get(m.id))
      .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    for (const m of fresh) {
      if (cutoff && m.timestamp && new Date(m.timestamp).getTime() < cutoff) {
        recordMedia(source, m, "skipped_old", { detail: "Anterior ao período da primeira importação." });
        result.skipped++;
        continue;
      }
      try {
        result[await importMedia(source, m)]++;
      } catch (err) {
        // Não registra a mídia: na próxima sincronização ela é tentada de novo.
        result.errors++;
        errors.push(err.message);
        console.error(`[instagram] @${source.username} ${m.id}: ${err.message}`);
      }
    }
    db.prepare(
      "UPDATE ig_sources SET name = COALESCE(?, name), last_sync_at = ?, last_error = ?, initial_sync_done = 1 WHERE id = ?"
    ).run(profile.name, nowIso(), errors.length ? `${errors.length} item(ns) com erro: ${errors[0]}` : null, source.id);
  } catch (err) {
    db.prepare("UPDATE ig_sources SET last_sync_at = ?, last_error = ? WHERE id = ?").run(nowIso(), err.message, source.id);
    throw err;
  }
  return result;
}

/** Sincroniza todos os perfis ativos (um de cada vez, para respeitar o limite da Meta). */
export async function syncAll({ force = false } = {}) {
  if (running) return { running: true };
  running = true;
  lastRun = Date.now();
  const totals = { imported: 0, duplicate: 0, skipped: 0, errors: 0, failedSources: 0 };
  try {
    const sources = db.prepare("SELECT id, username FROM ig_sources WHERE enabled = 1 ORDER BY id").all();
    for (const s of sources) {
      try {
        const r = await syncSource(s.id);
        for (const k of Object.keys(r)) totals[k] += r[k];
      } catch (err) {
        totals.failedSources++;
        console.error(`[instagram] @${s.username}: ${err.message}`);
        if (!force && err.code === 190) break; // token inválido: não adianta tentar os outros
      }
      await sleep(1000);
    }
  } finally {
    running = false;
  }
  if (totals.imported) console.log(`[instagram] ${totals.imported} vaga(s) nova(s) importada(s) para revisão`);
  return totals;
}

export function importerStatus() {
  const minutes = Math.max(5, Number(getSetting("ig_poll_minutes")) || 15);
  return { running, lastRun: lastRun ? new Date(lastRun).toISOString() : null, intervalMinutes: minutes };
}

export function startImporter() {
  // Verifica a cada minuto se já passou o intervalo configurado (mudanças valem sem reiniciar).
  setInterval(() => {
    const { intervalMinutes } = importerStatus();
    const ready = getSetting("meta_access_token") && getSetting("ig_business_id");
    if (ready && !running && Date.now() - lastRun >= intervalMinutes * 60_000) {
      syncAll().catch((err) => console.error("[instagram]", err));
    }
  }, 60_000);
  console.log("[instagram] importador ativo");
}
