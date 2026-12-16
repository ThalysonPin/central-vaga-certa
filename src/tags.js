import { db } from "./db.js";

// Tags dos perfis acompanhados. Os nomes são livres (ex.: "CG", "Campo Grande", "Indústria"),
// sem diferença entre maiúsculas e minúsculas.
export const TAG_MAX = 30;

export function cleanTagName(value) {
  return String(value ?? "")
    .replace(/[\u0000-\u001f]/g, "")
    .replace(/^#+/, "")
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
         (SELECT COUNT(*) FROM ig_source_tags st WHERE st.tag_id = t.id) AS sources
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

/** Tags que não estão em nenhum perfil somem da lista (e do filtro da biblioteca). */
export function removeUnusedTags() {
  db.prepare("DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM ig_source_tags)").run();
}

/** Condição SQL para filtrar vagas (alias j) pela tag do perfil de origem. */
export function jobTagFilter(tag) {
  if (tag === "none") {
    return {
      sql: `NOT EXISTS (SELECT 1 FROM ig_sources s JOIN ig_source_tags st ON st.source_id = s.id
              WHERE s.username = j.source_username COLLATE NOCASE)`,
      params: [],
    };
  }
  const id = Number(tag);
  if (!Number.isInteger(id) || id <= 0) return null;
  return {
    sql: `EXISTS (SELECT 1 FROM ig_sources s JOIN ig_source_tags st ON st.source_id = s.id
            WHERE s.username = j.source_username COLLATE NOCASE AND st.tag_id = ?)`,
    params: [id],
  };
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
