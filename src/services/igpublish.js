import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import sharp from "sharp";
import ffmpegStatic from "ffmpeg-static";
import { MEDIA_DIR } from "../config.js";
import { db, nowIso } from "../db.js";
import { getSetting } from "../settings.js";
import { graph, detectBusinessAccounts, InstagramError } from "./instagram.js";
import { readImageBuffer } from "./images.js";

export const IG_FORMATS = { feed: "Feed", story: "Story", reel: "Reels" };
const MEDIA_NAME = /^[a-f0-9]{32}\.(jpg|mp4)$/;
const CAPTION_MAX = 2200;
const FFMPEG = process.env.FFMPEG_PATH || ffmpegStatic || "ffmpeg";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A mídia ainda está sendo processada pelo Instagram: o agendador tenta de novo no próximo ciclo. */
export class RetryLater extends Error {}

// ------------------------------------------------------------------ endereço público e arquivos

export function publicBaseUrl() {
  return String(getSetting("public_url") || "").trim().replace(/\/+$/, "");
}

export function mediaPath(name) {
  if (!name || !MEDIA_NAME.test(name)) return null;
  const full = path.join(MEDIA_DIR, name);
  return fs.existsSync(full) ? full : null;
}

function mediaUrl(name) {
  const base = publicBaseUrl();
  if (!base) {
    throw new InstagramError(
      'Configure o "Endereço público do sistema" na tela Instagram: a Meta baixa as imagens e vídeos por ele.',
      { status: 400 }
    );
  }
  return `${base}/ig-media/${name}`;
}

function newMediaName(ext) {
  return `${crypto.randomBytes(16).toString("hex")}.${ext}`;
}

/** Apaga as mídias preparadas com mais de 3 dias (a Meta baixa no momento da publicação). */
export function cleanupMedia() {
  const cutoff = Date.now() - 3 * 86400_000;
  for (const name of fs.readdirSync(MEDIA_DIR)) {
    const full = path.join(MEDIA_DIR, name);
    try {
      if (fs.statSync(full).mtimeMs < cutoff) fs.unlinkSync(full);
    } catch {
      /* ignorado */
    }
  }
}

// ------------------------------------------------------------------ preparo das mídias

/** Coloca a imagem inteira sobre um fundo desfocado dela mesma (sem cortar nada da arte). */
async function onBlurredCanvas(base, W, H) {
  const bg = await sharp(base).resize(W, H, { fit: "cover" }).blur(45).modulate({ brightness: 0.55 }).toBuffer();
  const fg = await sharp(base).resize(W, H, { fit: "inside" }).toBuffer();
  return sharp(bg).composite([{ input: fg, gravity: "center" }]).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}

/** Feed: JPEG com proporção aceita pelo Instagram (entre 4:5 e 1,91:1). */
async function feedImage(base) {
  const { width, height } = await sharp(base).metadata();
  const ratio = width / height;
  if (ratio < 0.8) return onBlurredCanvas(base, 1080, 1350);
  if (ratio > 1.91) return onBlurredCanvas(base, 1080, 566);
  return sharp(base).resize({ width: 1080, withoutEnlargement: false }).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}

/** Story e Reels: tela cheia vertical 1080x1920. */
function verticalImage(base) {
  return onBlurredCanvas(base, 1080, 1920);
}

function runFfmpeg(args, timeoutMs = 180_000) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, args, { stdio: ["ignore", "ignore", "pipe"] });
    let log = "";
    const timer = setTimeout(() => p.kill("SIGKILL"), timeoutMs);
    p.stderr.on("data", (d) => (log = (log + d).slice(-3000)));
    p.on("error", (err) => {
      clearTimeout(timer);
      reject(new Error(`Não foi possível executar o ffmpeg (necessário para Reels): ${err.message}`));
    });
    p.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`Falha ao gerar o vídeo do Reels: ${log.trim().split("\n").pop() || `código ${code}`}`));
    });
  });
}

/** Reels a partir da imagem: vídeo vertical com zoom suave e trilha silenciosa (MP4 H.264/AAC). */
async function reelVideo(base) {
  const seconds = Math.min(60, Math.max(3, Number(getSetting("reel_seconds")) || 8));
  const frames = seconds * 30;
  const still = path.join(MEDIA_DIR, newMediaName("jpg"));
  const out = newMediaName("mp4");
  fs.writeFileSync(still, await verticalImage(base));
  try {
    await runFfmpeg([
      "-y", "-loglevel", "error",
      "-loop", "1", "-framerate", "30", "-i", still,
      "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
      "-filter_complex",
      `[0:v]scale=2160:3840,zoompan=z='min(1+${(0.08 / frames).toFixed(6)}*on,1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps=30,format=yuv420p[v]`,
      "-map", "[v]", "-map", "1:a",
      "-t", String(seconds),
      "-c:v", "libx264", "-preset", "veryfast", "-profile:v", "high", "-crf", "21", "-g", "60",
      "-c:a", "aac", "-b:a", "128k",
      "-shortest", "-movflags", "+faststart",
      path.join(MEDIA_DIR, out),
    ]);
  } finally {
    fs.rmSync(still, { force: true });
  }
  return out;
}

/**
 * Prepara (uma vez por publicação) a mídia de cada formato. `cache` é compartilhado entre os
 * destinos da mesma publicação, para não gerar o mesmo vídeo para cada conta.
 */
async function prepareMedia(post, format, cache) {
  const key = `${post.id}:${format}`;
  if (cache.has(key)) return cache.get(key);
  const task = (async () => {
    const source = post.image ? readImageBuffer(post.image) : null;
    if (!source) throw new InstagramError("O Instagram exige uma imagem: esta publicação não tem imagem.", { status: 400 });
    const base = await sharp(source).rotate().flatten({ background: "#ffffff" }).jpeg({ quality: 95 }).toBuffer();
    if (format === "reel") return { name: await reelVideo(base), video: true };
    const buffer = format === "story" ? await verticalImage(base) : await feedImage(base);
    const name = newMediaName("jpg");
    fs.writeFileSync(path.join(MEDIA_DIR, name), buffer);
    return { name, video: false };
  })();
  cache.set(key, task);
  task.catch(() => cache.delete(key));
  return task;
}

/** Gera as mídias de uma imagem da biblioteca para pré-visualizar no painel. */
export async function previewMedia(image, format) {
  const fake = { id: `preview-${image}`, image };
  return prepareMedia(fake, format, new Map());
}

// ------------------------------------------------------------------ legenda

/** Remove a formatação do WhatsApp (*negrito*, _itálico_, ~riscado~), que o Instagram não entende. */
export function waToPlain(text) {
  const end = "(?=[\\s).,!?:;]|$)";
  return String(text || "")
    .replace(/```([\s\S]+?)```/g, "$1")
    .replace(new RegExp(`(^|[\\s(])\\*(?!\\s)([^*\\n]+?)\\*${end}`, "gm"), "$1$2")
    .replace(new RegExp(`(^|[\\s(])_(?!\\s)([^_\\n]+?)_${end}`, "gm"), "$1$2")
    .replace(new RegExp(`(^|[\\s(])~(?!\\s)([^~\\n]+?)~${end}`, "gm"), "$1$2");
}

/** Legenda final do Instagram: legenda própria (ou o texto sem formatação) + rodapé do Instagram. */
export function igCaption(post) {
  const own = post.ig_caption != null && String(post.ig_caption).trim() !== "";
  let body = (own ? String(post.ig_caption) : waToPlain(post.text)).trim();
  // Vagas levam o rodapé do Instagram, achadinhos o aviso de afiliado e outros posts vão sem rodapé
  const kind = post.kind || "job";
  const footer = kind === "offer"
    ? (getSetting("offer_append_footer") === "1" ? waToPlain(String(getSetting("offer_footer") || "")).trim() : "")
    : kind === "job" && getSetting("ig_append_footer") === "1" ? String(getSetting("ig_footer") || "").trim() : "";
  if (footer && !body.includes(footer)) {
    body = body ? `${body}\n\n${footer}` : footer;
  }
  if (body.length > CAPTION_MAX) body = `${body.slice(0, CAPTION_MAX - 1).trimEnd()}…`;
  return body;
}

// ------------------------------------------------------------------ contas

/** Atualiza a lista de contas do Instagram ligadas ao token (mantém as preferências de cada uma). */
export async function syncAccounts() {
  const found = await detectBusinessAccounts();
  const upsert = db.prepare(
    `INSERT INTO ig_accounts (id, username, name, page_name, picture_url, updated_at)
     VALUES (@id, @username, @name, @page, @picture, @now)
     ON CONFLICT(id) DO UPDATE SET username = excluded.username, name = excluded.name,
       page_name = excluded.page_name, picture_url = excluded.picture_url, updated_at = excluded.updated_at`
  );
  db.transaction(() => {
    for (const a of found) upsert.run({ ...a, now: nowIso() });
    const ids = new Set(found.map((a) => a.id));
    for (const row of db.prepare("SELECT id FROM ig_accounts").all()) {
      if (!ids.has(row.id)) db.prepare("DELETE FROM ig_accounts WHERE id = ?").run(row.id);
    }
  })();
  return listAccounts();
}

export function listAccounts() {
  return db.prepare("SELECT * FROM ig_accounts ORDER BY enabled DESC, username COLLATE NOCASE").all();
}

/** Uso do limite de publicações da Meta (100 por conta a cada 24 horas). */
export async function publishingQuota(accountId) {
  const data = await graph(`${accountId}/content_publishing_limit`, { fields: "quota_usage,config" }, { publish: true });
  const row = data?.data?.[0] || {};
  return { used: row.quota_usage ?? null, total: row.config?.quota_total ?? 100 };
}

// ------------------------------------------------------------------ publicação

/**
 * Publica uma publicação em um destino do Instagram. O contêiner criado na Meta fica salvo no destino,
 * então um reinício do servidor (ou um vídeo ainda em processamento) continua de onde parou.
 */
export async function publishToInstagram(post, target, cache) {
  const account = db.prepare("SELECT * FROM ig_accounts WHERE id = ?").get(target.ig_account_id);
  if (!account) throw new Error("Esta conta do Instagram não está mais conectada ao token da Meta.");
  const format = target.ig_format;
  const setContainer = (id) =>
    db.prepare("UPDATE post_targets SET ig_container_id = ?, ig_container_at = ? WHERE id = ?").run(id, id ? nowIso() : null, target.id);

  let container = target.ig_container_id;
  // Contêineres expiram em 24h na Meta: depois disso, cria outro.
  if (container && target.ig_container_at && Date.now() - Date.parse(target.ig_container_at) > 20 * 3600_000) container = null;

  if (!container) {
    const media = await prepareMedia(post, format, cache);
    const url = mediaUrl(media.name);
    const params =
      format === "story"
        ? { media_type: "STORIES", image_url: url }
        : format === "reel"
        ? { media_type: "REELS", video_url: url, caption: igCaption(post), share_to_feed: "true" }
        : { image_url: url, caption: igCaption(post) };
    const created = await graph(`${account.id}/media`, params, { method: "POST", publish: true });
    if (!created?.id) throw new Error("A Meta não retornou o contêiner da mídia.");
    container = created.id;
    setContainer(container);
  }

  // Imagens ficam prontas em segundos; vídeos podem levar alguns minutos.
  const startedAt = Date.parse(db.prepare("SELECT ig_container_at FROM post_targets WHERE id = ?").get(target.id)?.ig_container_at || nowIso());
  const deadline = Date.now() + (format === "reel" ? 90_000 : 45_000);
  for (;;) {
    const st = await graph(container, { fields: "status_code,status" }, { publish: true });
    if (st.status_code === "PUBLISHED") return { id: container, permalink: null };
    if (st.status_code === "FINISHED") break;
    if (st.status_code === "ERROR" || st.status_code === "EXPIRED") {
      setContainer(null);
      throw new Error(`O Instagram recusou a mídia (${st.status || st.status_code}).`);
    }
    if (Date.now() > deadline) {
      if (Date.now() - startedAt > 30 * 60_000) {
        setContainer(null);
        throw new Error("O Instagram demorou mais de 30 minutos para processar a mídia. Tente reenviar.");
      }
      throw new RetryLater("Processando a mídia no Instagram…");
    }
    await sleep(3000);
  }

  const published = await graph(`${account.id}/media_publish`, { creation_id: container }, { method: "POST", publish: true });
  let permalink = null;
  try {
    permalink = (await graph(published.id, { fields: "permalink" }, { publish: true }))?.permalink || null;
  } catch {
    /* o link é só um atalho no histórico */
  }
  return { id: published.id, permalink };
}
