import crypto from "node:crypto";
import { db, nowIso } from "./db.js";
import { getSetting, setSetting } from "./settings.js";
import { textHash, findDuplicate } from "./importer.js";
import { saveImage, imageHash, imageSize, enhanceBuffer, readImageBuffer, deleteImageIfUnused } from "./services/images.js";
import { findJobImage, instagramCode, instagramPreview, samePicture } from "./services/pageimage.js";
import { addJobTags, removeUnusedTags } from "./tags.js";
import { requestAutoText } from "./autotext.js";

/**
 * Vagas do Mascote: o workflow "Muse Captador de Vagas" (n8n) encontra vagas em outras fontes
 * (Facebook, sites…) e envia cada uma para cá. Elas entram como "Para revisar", com todos os
 * dados recebidos e uma tag com a cidade da vaga.
 */

const MAX_ITEMS = 100; // por requisição
const clean = (value, max = 500) =>
  String(value ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .trim()
    .slice(0, max);

// ---------------------------------------------------------------- token do webhook
export function mascoteToken() {
  return getSetting("mascote_token") || "";
}

export function newMascoteToken() {
  const token = crypto.randomBytes(24).toString("base64url");
  setSetting("mascote_token", token);
  return token;
}

/** Confere o token enviado pelo n8n (Authorization: Bearer … ou X-Mascote-Token). */
export function checkMascoteToken(req) {
  const expected = mascoteToken();
  if (!expected) return false;
  const auth = String(req.get("authorization") || "");
  const sent = (auth.match(/^Bearer\s+(.+)$/i)?.[1] || req.get("x-mascote-token") || "").trim();
  const a = Buffer.from(sent);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------------------------------------------------------------- leitura do payload
/**
 * Aceita o formato que o n8n tiver em mãos: uma vaga, uma lista de vagas, { vagas: [...] }
 * ou os itens crus do Webhook (com headers/body) — nesse caso usa só o body.
 */
export function extractItems(input) {
  let list = Array.isArray(input) ? input : input && Array.isArray(input.vagas) ? input.vagas : [input];
  list = list.flatMap((item) => {
    if (item && typeof item === "object" && item.body && typeof item.body === "object" && !item.titulo) {
      return Array.isArray(item.body) ? item.body : Array.isArray(item.body.vagas) ? item.body.vagas : [item.body];
    }
    return [item];
  });
  return list.filter((item) => item && typeof item === "object" && !Array.isArray(item)).slice(0, MAX_ITEMS);
}

function isoDate(value) {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

function httpUrl(value) {
  const v = clean(value, 2000);
  return /^https?:\/\/\S+$/i.test(v) ? v : null;
}

/** Normaliza os campos de uma vaga recebida (nomes do Muse, com alguns sinônimos). */
export function normalizeItem(raw) {
  const pick = (...keys) => keys.map((k) => raw[k]).find((v) => v != null && String(v).trim() !== "");
  return {
    tipo: clean(pick("tipo", "type"), 60) || null,
    titulo: clean(pick("titulo", "title", "cargo"), 200),
    empresa: clean(pick("empresa", "company"), 200) || null,
    cidade: clean(pick("cidade", "city", "local", "location"), 120) || null,
    imagem: httpUrl(pick("imagem", "image", "image_url")),
    link_post: httpUrl(pick("link_post", "link", "url", "post_url")),
    descricao: clean(pick("descricao", "description", "texto", "text"), 8000),
    fonte: clean(pick("fonte", "source"), 80) || null,
    origem: clean(pick("origem", "origin"), 300) || null,
    data_publicacao: isoDate(pick("data_publicacao", "published_at", "date")),
  };
}

/** Nome da tag da cidade: "Dourados/MS", "Dourados - MS" e "dourados/ms" viram "Dourados/MS". */
export function cityTagName(cidade) {
  return formatCity(cidade)?.slice(0, 30) || null;
}

/** Cidade padronizada para o campo Local e para a tag. */
export function formatCity(cidade) {
  if (!cidade) return null;
  const m = cidade.match(/^(.+?)\s*(?:[/,–-]\s*|\s+)([A-Za-z]{2})$/);
  const city = (m ? m[1] : cidade).replace(/\s+/g, " ").trim();
  const titled = city
    .toLowerCase()
    .replace(/(^|\s)(\p{L})/gu, (all, sp, ch) => sp + ch.toUpperCase())
    .replace(/\s(D[aeo]s?|E)\s/g, (w) => w.toLowerCase());
  return m ? `${titled}/${m[2].toUpperCase()}` : titled;
}

/** Chave que identifica a vaga: o mesmo post pode trazer mais de uma vaga, então entra o título. */
function itemKey(v) {
  const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  const base = v.link_post ? `${v.link_post}|${norm(v.titulo)}` : `${norm(v.titulo)}|${norm(v.empresa)}|${norm(v.cidade)}|${norm(v.descricao).slice(0, 300)}`;
  return crypto.createHash("sha1").update(base).digest("hex");
}

/** Texto original da vaga: fica até a IA escrever a publicação (autotext.js) e serve para restaurar depois. */
export function composeText(v) {
  const lines = [`*${v.titulo}*`];
  if (v.empresa) lines.push(`🏢 ${v.empresa}`);
  if (v.cidade) lines.push(`📍 ${v.cidade}`);
  if (v.descricao) lines.push("", v.descricao);
  return lines.join("\n").trim();
}

/** Salva a imagem captada; as pequenas são melhoradas, como nas vagas importadas do Instagram. */
async function storeImage(buffer) {
  const { width } = await imageSize(buffer);
  const enhance = getSetting("ig_auto_enhance") === "1" && width > 0 && width < 1000;
  return enhance ? saveImage(await enhanceBuffer(buffer), { quality: 92 }) : saveImage(buffer);
}

/** Busca de novo a imagem original de uma vaga que entrou sem ela. Retorna o nome do arquivo ou null. */
export async function fetchJobImage(job) {
  const buffer = await findJobImage(job.source_image_url, job.source_url);
  return buffer ? storeImage(buffer) : null;
}

const PREVIEW_SIDES = [640, 1280]; // a prévia recortada do Instagram, como veio ou depois da melhoria automática
const REPAIR_PAUSE_MS = 4000; // poucos acessos por minuto ao Instagram

/**
 * Vagas do Instagram que entraram com a prévia recortada (640x640) ganham a arte inteira. Roda ao iniciar
 * o servidor e confere cada vaga uma vez: só troca a imagem se ela ainda for a prévia do post, e nunca uma enviada ou gerada
 * depois. Publicações já agendadas continuam com a imagem com que foram criadas.
 */
export async function repairInstagramImages({ pause = REPAIR_PAUSE_MS } = {}) {
  const jobs = db
    .prepare("SELECT id, image, source_url, source_image_url FROM jobs WHERE source = 'mascote' AND image IS NOT NULL AND image_checked = 0 ORDER BY id DESC")
    .all();
  const done = db.prepare("UPDATE jobs SET image_checked = 1 WHERE id = ?");
  let fixed = 0;
  let failures = 0; // seguidas
  for (const job of jobs) {
    try {
      const link = [job.source_image_url, job.source_url].find((u) => instagramCode(u || ""));
      const stored = link ? readImageBuffer(job.image) : null;
      const size = stored ? await imageSize(stored) : null;
      if (!size || size.width !== size.height || !PREVIEW_SIDES.includes(size.width)) {
        done.run(job.id);
        continue;
      }
      const preview = await instagramPreview(link);
      const cropped = preview && (await samePicture(stored, preview));
      const buffer = cropped ? await findJobImage(link, job.source_url) : null;
      if (!preview || (cropped && !buffer)) {
        // Post apagado ou Instagram fora do alcance: fica para a próxima inicialização do servidor.
        if (++failures >= 5) break;
      } else {
        failures = 0;
        if (buffer) {
          const image = await storeImage(buffer);
          const hash = await imageHash(buffer).catch(() => null);
          // A imagem pode ter sido trocada no editor durante a busca: nesse caso, fica a do administrador.
          const saved = db.prepare("UPDATE jobs SET image = ?, image_hash = ? WHERE id = ? AND image = ?").run(image, hash, job.id, job.image);
          if (saved.changes) fixed++;
          deleteImageIfUnused(db, saved.changes ? job.image : image);
        }
        done.run(job.id);
      }
    } catch (err) {
      done.run(job.id);
      console.warn(`[mascote] imagem da vaga #${job.id}: ${err.message}`);
    }
    await new Promise((r) => setTimeout(r, pause));
  }
  if (fixed) console.log(`[mascote] ${fixed} vaga(s) do Instagram agora com a imagem inteira`);
  return fixed;
}

function record(key, status, { jobId = null, title = null, detail = null, payload }) {
  db.prepare(
    `INSERT OR IGNORE INTO mascote_items (key, job_id, status, title, detail, payload, received_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(key, jobId, status, title, detail, JSON.stringify(payload), nowIso());
}

/** Importa uma vaga. Retorna { status, job_id?, title, detail? }. */
export async function importItem(raw) {
  const v = normalizeItem(raw);
  if (!v.titulo && !v.descricao) return { status: "invalid", detail: "Vaga sem título e sem descrição." };
  if (!v.titulo) v.titulo = v.descricao.split(/[.\n]/)[0].slice(0, 120) || "Vaga";
  const key = itemKey(v);
  const known = db.prepare("SELECT status, job_id FROM mascote_items WHERE key = ?").get(key);
  const already = { status: "already", title: v.titulo, detail: "Esta vaga já foi recebida antes." };
  if (known) return { ...already, job_id: known.job_id };

  const city = formatCity(v.cidade);
  const text = composeText({ ...v, cidade: city });
  const buffer = await findJobImage(v.imagem, v.link_post);
  const hashes = {
    image_hash: buffer ? await imageHash(buffer).catch(() => null) : null,
    text_hash: textHash(v.descricao || text),
  };
  const dup = await findDuplicate({ ...hashes, buffer });
  if (dup?.certain) {
    const detail = `Igual à vaga #${dup.id} (${dup.reason}).`;
    record(key, "duplicate", { jobId: dup.id, title: v.titulo, detail, payload: raw });
    return { status: "duplicate", job_id: dup.id, title: v.titulo, detail };
  }
  const image = buffer ? await storeImage(buffer).catch(() => null) : null;

  const jobId = db.transaction(() => {
    // A busca da imagem demora: o n8n pode ter reenviado a mesma vaga nesse meio-tempo.
    if (db.prepare("SELECT 1 FROM mascote_items WHERE key = ?").get(key)) return null;
    const info = db
      .prepare(
        `INSERT INTO jobs (title, company, location, text, image, status, source, source_url, source_posted_at,
                           source_caption, source_name, source_origin, source_city, source_image_url,
                           image_hash, text_hash, duplicate_of, kind, image_checked)
         VALUES (?, ?, ?, ?, ?, 'review', 'mascote', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'job', 1)`
      )
      .run(
        v.titulo, v.empresa, city, text, image, v.link_post, v.data_publicacao, text,
        v.fonte, v.origem, v.cidade, v.imagem, hashes.image_hash, hashes.text_hash, dup ? dup.id : null
      );
    const id = Number(info.lastInsertRowid);
    const tag = cityTagName(v.cidade);
    if (tag) addJobTags(id, [tag]);
    record(key, "imported", {
      jobId: id,
      title: v.titulo,
      detail: dup ? `Possível duplicata da vaga #${dup.id} (${dup.reason}).` : null,
      payload: raw,
    });
    return id;
  })();
  if (!jobId) return { ...already, job_id: db.prepare("SELECT job_id FROM mascote_items WHERE key = ?").get(key)?.job_id ?? null };
  requestAutoText(jobId);
  return { status: "imported", job_id: jobId, title: v.titulo, image: Boolean(image), ...(dup ? { detail: `Possível duplicata da vaga #${dup.id}.` } : {}) };
}

/** Importa todas as vagas do payload. */
export async function ingest(input) {
  const items = extractItems(input);
  const results = [];
  for (const raw of items) {
    try {
      results.push(await importItem(raw));
    } catch (err) {
      console.error("[mascote]", err);
      results.push({ status: "error", detail: err.message });
    }
  }
  removeUnusedTags();
  const count = (s) => results.filter((r) => r.status === s).length;
  const summary = {
    received: items.length,
    imported: count("imported"),
    duplicates: count("duplicate") + count("already"),
    invalid: count("invalid"),
    errors: count("error"),
    results,
  };
  if (summary.imported) console.log(`[mascote] ${summary.imported} vaga(s) nova(s) para revisão`);
  return summary;
}

/** Últimas vagas recebidas (para a tela de conexão). */
export function recentItems(limit = 15) {
  return db
    .prepare(
      `SELECT m.key, m.job_id, m.status, m.title, m.detail, m.received_at, j.status AS job_status
       FROM mascote_items m LEFT JOIN jobs j ON j.id = m.job_id
       ORDER BY m.received_at DESC LIMIT ?`
    )
    .all(limit);
}

export function mascotePayload(jobId) {
  const row = db.prepare("SELECT payload, received_at FROM mascote_items WHERE job_id = ? AND status = 'imported' ORDER BY received_at DESC LIMIT 1").get(jobId);
  if (!row) return null;
  try {
    return { data: JSON.parse(row.payload), received_at: row.received_at };
  } catch {
    return null;
  }
}
