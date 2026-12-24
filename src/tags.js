import { db } from "./db.js";

// Tags dos perfis acompanhados. Os nomes são livres (ex.: "CG", "Campo Grande", "Indústria"),
// sem diferença entre maiúsculas e minúsculas.
export const TAG_MAX = 30;

export function cleanTagName(value) {
  return String(value ?? "")
    .replace(/[\u0000-\u001f]/g, "")
    .replace(/^[\s#]+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, TAG_MAX);
}

/** Aceita lista ou texto separado por vírgula; remove vazios e repetidos. */
export function parseTagNames(value) {
  const list = Array.isArray(value) ? value : String(value ?? "").split(",");
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const name = cleanTagName(item);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
  }
  return out.slice(0, 20);
}

/** Devolve o id da tag, criando-a se ainda não existir. */
export function ensureTag(name) {
  const clean = cleanTagName(name);
  if (!clean) return null;
  const found = db.prepare("SELECT id FROM tags WHERE name = ?").get(clean);
  if (found) return found.id;
  return Number(db.prepare("INSERT INTO tags (name) VALUES (?)").run(clean).lastInsertRowid);
}

export function listTags() {
  return db
    .prepare(
      `SELECT t.id, t.name,
         (SELECT COUNT(*) FROM ig_source_tags st WHERE st.tag_id = t.id) AS sources,
         (SELECT COUNT(*) FROM job_tags jt WHERE jt.tag_id = t.id) AS jobs
       FROM tags t ORDER BY t.name COLLATE NOCASE`
    )
    .all();
}

/** Tags por perfil: { sourceId: [{id, name}] } */
export function tagsBySource() {
  const map = {};
  const rows = db
    .prepare(
      `SELECT st.source_id, t.id, t.name FROM ig_source_tags st JOIN tags t ON t.id = st.tag_id
       ORDER BY t.name COLLATE NOCASE`
    )
    .all();
  for (const r of rows) (map[r.source_id] ||= []).push({ id: r.id, name: r.name });
  return map;
}

/** Substitui as tags de um perfil. */
export const setSourceTags = db.transaction((sourceId, names) => {
  db.prepare("DELETE FROM ig_source_tags WHERE source_id = ?").run(sourceId);
  const add = db.prepare("INSERT OR IGNORE INTO ig_source_tags (source_id, tag_id) VALUES (?, ?)");
  for (const name of parseTagNames(names)) add.run(sourceId, ensureTag(name));
  removeUnusedTags();
});

/** Adiciona e/ou remove tags de vários perfis de uma vez. */
export const bulkSourceTags = db.transaction((sourceIds, addNames, removeNames) => {
  const add = db.prepare("INSERT OR IGNORE INTO ig_source_tags (source_id, tag_id) VALUES (?, ?)");
  const del = db.prepare("DELETE FROM ig_source_tags WHERE source_id = ? AND tag_id = (SELECT id FROM tags WHERE name = ?)");
  const addIds = parseTagNames(addNames).map(ensureTag);
  const removeList = parseTagNames(removeNames);
  for (const sourceId of sourceIds) {
    for (const tagId of addIds) add.run(sourceId, tagId);
    for (const name of removeList) del.run(sourceId, name);
  }
  removeUnusedTags();
});

/** Tags que não estão em nenhum perfil nem em nenhuma vaga somem da lista (e do filtro da biblioteca). */
export function removeUnusedTags() {
  db.prepare(
    "DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM ig_source_tags) AND id NOT IN (SELECT tag_id FROM job_tags)"
  ).run();
}

/** Substitui as tags próprias de uma vaga (as herdadas do perfil do Instagram não mudam). */
export const setJobTags = db.transaction((jobId, names) => {
  db.prepare("DELETE FROM job_tags WHERE job_id = ?").run(jobId);
  addJobTags(jobId, names);
  removeUnusedTags();
});

/** Acrescenta tags a uma vaga, sem tirar as que ela já tem. */
export function addJobTags(jobId, names) {
  const add = db.prepare("INSERT OR IGNORE INTO job_tags (job_id, tag_id) VALUES (?, ?)");
  for (const name of parseTagNames(names)) add.run(jobId, ensureTag(name));
}

// Uma vaga "tem" a tag quando ela foi posta na própria vaga ou no perfil do Instagram de origem.
const JOB_HAS_TAG = `(EXISTS (SELECT 1 FROM job_tags jt WHERE jt.job_id = j.id AND jt.tag_id = ?)
  OR EXISTS (SELECT 1 FROM ig_sources s JOIN ig_source_tags st ON st.source_id = s.id
             WHERE s.username = j.source_username COLLATE NOCASE AND st.tag_id = ?))`;
const JOB_HAS_ANY_TAG = `(EXISTS (SELECT 1 FROM job_tags jt WHERE jt.job_id = j.id)
  OR EXISTS (SELECT 1 FROM ig_sources s JOIN ig_source_tags st ON st.source_id = s.id
             WHERE s.username = j.source_username COLLATE NOCASE))`;

/** Condição SQL para filtrar vagas (alias j) pela tag da vaga ou do perfil de origem. */
export function jobTagFilter(tag) {
  if (tag === "none") return { sql: `NOT ${JOB_HAS_ANY_TAG}`, params: [] };
  const id = Number(tag);
  if (!Number.isInteger(id) || id <= 0) return null;
  return { sql: JOB_HAS_TAG, params: [id, id] };
}

/** Quantas vagas de cada tag existem no recorte (where usa o alias j e só parâmetros posicionais). */
export function tagCounts(where, params) {
  return db
    .prepare(
      `SELECT t.id, t.name,
         (SELECT COUNT(*) FROM jobs j WHERE ${where} AND ${JOB_HAS_TAG.replaceAll("?", "t.id")}) AS n
       FROM tags t ORDER BY t.name COLLATE NOCASE`
    )
    .all(...params);
}

/** Acrescenta source_tags às vagas importadas do Instagram. */
export function attachSourceTags(jobs) {
  const usernames = [...new Set(jobs.map((j) => j.source_username).filter(Boolean).map((u) => u.toLowerCase()))];
  if (!usernames.length) {
    for (const j of jobs) j.source_tags = [];
    return jobs;
  }
  const rows = db
    .prepare(
      `SELECT lower(s.username) AS username, t.id, t.name FROM ig_sources s
       JOIN ig_source_tags st ON st.source_id = s.id JOIN tags t ON t.id = st.tag_id
       WHERE lower(s.username) IN (${usernames.map(() => "?").join(",")})
       ORDER BY t.name COLLATE NOCASE`
    )
    .all(...usernames);
  const map = {};
  for (const r of rows) (map[r.username] ||= []).push({ id: r.id, name: r.name });
  for (const j of jobs) j.source_tags = (j.source_username && map[j.source_username.toLowerCase()]) || [];
  return jobs;
}

/**
 * Acrescenta às vagas: source_tags (herdadas do perfil), job_tags (da própria vaga) e
 * tags (as duas juntas, sem repetir) — usada para mostrar os chips nos cards.
 */
export function attachTags(jobs) {
  attachSourceTags(jobs);
  const ids = jobs.map((j) => j.id).filter(Boolean);
  const map = {};
  if (ids.length) {
    const rows = db
      .prepare(
        `SELECT jt.job_id, t.id, t.name FROM job_tags jt JOIN tags t ON t.id = jt.tag_id
         WHERE jt.job_id IN (${ids.map(() => "?").join(",")}) ORDER BY t.name COLLATE NOCASE`
      )
      .all(...ids);
    for (const r of rows) (map[r.job_id] ||= []).push({ id: r.id, name: r.name });
  }
  for (const j of jobs) {
    j.job_tags = map[j.id] || [];
    const seen = new Set();
    j.tags = [...j.job_tags, ...j.source_tags].filter((t) => !seen.has(t.id) && seen.add(t.id));
  }
  return jobs;
}

const UFS = "ac|al|ap|am|ba|ce|df|es|go|ma|mt|ms|mg|pa|pb|pr|pe|pi|rj|rn|rs|ro|rr|sc|sp|se|to";
const WITH_UF = new RegExp(`^(.+?)(?:\\s*[/,(–-]\\s*|\\s+)(${UFS})\\)?$`);

/** "Ponta Porã/MS" e "ponta pora - ms" → { base: "ponta pora", uf: "ms" }; sem a sigla, uf é null. */
function tagKey(name) {
  const plain = cleanTagName(name).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const m = plain.match(WITH_UF);
  return m ? { base: m[1], uf: m[2] } : { base: plain, uf: null };
}

/** Compara tags sem diferenciar acentos, maiúsculas nem a sigla do estado (a não ser que os estados sejam diferentes). */
export function sameTag(a, b) {
  const x = tagKey(a);
  const y = tagKey(b);
  return Boolean(x.base) && x.base === y.base && (!x.uf || !y.uf || x.uf === y.uf);
}
