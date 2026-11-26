import Database from "better-sqlite3";
import path from "node:path";
import { DATA_DIR } from "./config.js";

export const db = new Database(path.join(DATA_DIR, "central-vaga-certa.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  company TEXT,
  location TEXT,
  text TEXT NOT NULL DEFAULT '',
  image TEXT,
  status TEXT NOT NULL DEFAULT 'active',          -- active | archived
  created_by INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS wa_groups (
  jid TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  size INTEGER,
  enabled INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
  job_title TEXT NOT NULL,
  text TEXT NOT NULL,
  image TEXT,
  send_image INTEGER NOT NULL DEFAULT 1,
  scheduled_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',       -- scheduled | sending | sent | partial | failed | canceled
  created_by INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS post_targets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  group_jid TEXT NOT NULL,
  group_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',         -- pending | sent | failed
  error TEXT,
  message_id TEXT,
  sent_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_posts_status_time ON posts(status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_targets_post ON post_targets(post_id);

-- Perfis do Instagram acompanhados (feed)
CREATE TABLE IF NOT EXISTS ig_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  initial_sync_done INTEGER NOT NULL DEFAULT 0,
  last_sync_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Toda mídia já vista fica registrada: é isso que impede importar a mesma publicação duas vezes,
-- mesmo que a vaga seja excluída depois.
CREATE TABLE IF NOT EXISTS ig_media (
  media_id TEXT PRIMARY KEY,
  source_id INTEGER REFERENCES ig_sources(id) ON DELETE SET NULL,
  username TEXT,
  permalink TEXT,
  posted_at TEXT,
  status TEXT NOT NULL,                           -- imported | skipped_old | duplicate | no_image | error
  job_id INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_ig_media_source ON ig_media(source_id, created_at);
`);

// Migrações de colunas (bancos criados por versões anteriores)
function addColumn(table, column, definition) {
  const exists = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
  if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
addColumn("jobs", "source", "TEXT NOT NULL DEFAULT 'manual'"); // manual | instagram
addColumn("jobs", "source_username", "TEXT");
addColumn("jobs", "source_url", "TEXT");
addColumn("jobs", "source_posted_at", "TEXT");
addColumn("jobs", "source_caption", "TEXT");
addColumn("jobs", "image_hash", "TEXT");
addColumn("jobs", "text_hash", "TEXT");
addColumn("jobs", "duplicate_of", "INTEGER"); // possível duplicata (imagem muito parecida) — decidido na revisão
db.exec("CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status, updated_at)");

export const nowIso = () => new Date().toISOString();
