import Database from "better-sqlite3";
import path from "node:path";
import { DATA_DIR } from "./config.js";
import { STARTER_ROLES } from "./permissions.js";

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

CREATE TABLE IF NOT EXISTS monitor_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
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
  return !exists;
}
addColumn("jobs", "source", "TEXT NOT NULL DEFAULT 'manual'"); // manual | instagram
addColumn("jobs", "source_username", "TEXT");
addColumn("jobs", "source_url", "TEXT");
addColumn("jobs", "source_posted_at", "TEXT");
addColumn("jobs", "source_caption", "TEXT");
addColumn("jobs", "image_hash", "TEXT");
addColumn("jobs", "text_hash", "TEXT");
addColumn("jobs", "duplicate_of", "INTEGER"); // possível duplicata (imagem muito parecida) — decidido na revisão
addColumn("jobs", "kind", "TEXT NOT NULL DEFAULT 'job'"); // job (vaga) | post (aviso, dica, divulgação…) | offer (achadinho)
db.exec("CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status, updated_at)");

// Publicações: tipo do conteúdo, legenda própria do Instagram e marca de automação
addColumn("posts", "kind", "TEXT NOT NULL DEFAULT 'job'");
addColumn("posts", "ig_caption", "TEXT");
addColumn("posts", "auto", "INTEGER NOT NULL DEFAULT 0");

// Destinos: além dos grupos do WhatsApp, contas do Instagram (feed, story ou reels)
addColumn("post_targets", "channel", "TEXT NOT NULL DEFAULT 'whatsapp'"); // whatsapp | instagram
addColumn("post_targets", "ig_account_id", "TEXT");
addColumn("post_targets", "ig_format", "TEXT"); // feed | story | reel
addColumn("post_targets", "ig_container_id", "TEXT");
addColumn("post_targets", "ig_container_at", "TEXT");
addColumn("post_targets", "permalink", "TEXT");

db.exec(`
-- Contas do Instagram ligadas ao token da Meta, usadas para PUBLICAR (feed, stories e reels)
CREATE TABLE IF NOT EXISTS ig_accounts (
  id TEXT PRIMARY KEY,                            -- ID da conta profissional do Instagram
  username TEXT NOT NULL,
  name TEXT,
  page_name TEXT,
  picture_url TEXT,
  enabled INTEGER NOT NULL DEFAULT 0,             -- disponível no diálogo de publicação
  auto_enabled INTEGER NOT NULL DEFAULT 0,        -- publica sozinho as vagas aprovadas
  auto_formats TEXT NOT NULL DEFAULT 'story',     -- lista separada por vírgula: feed,story,reel
  auto_interval_min INTEGER NOT NULL DEFAULT 60,  -- intervalo mínimo entre publicações automáticas
  auto_start TEXT NOT NULL DEFAULT '08:00',       -- janela do dia para publicar
  auto_end TEXT NOT NULL DEFAULT '21:00',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Uso das APIs de IA (tokens e custo estimado de cada chamada)
CREATE TABLE IF NOT EXISTS ai_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  provider TEXT NOT NULL,                         -- anthropic | openai | openrouter
  model TEXT NOT NULL,
  operation TEXT NOT NULL,                        -- job_text | post_text | card | card_post | image | enhance
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens INTEGER NOT NULL DEFAULT 0,
  cache_write_tokens INTEGER NOT NULL DEFAULT 0,
  image_input_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL,                                  -- NULL quando o preço do modelo é desconhecido
  admin_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  outcome TEXT NOT NULL DEFAULT 'ok'              -- ok | refusal | truncated
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_time ON ai_usage(created_at);
`);

// Quais vagas a automação publica em cada conta: todas ou só as que têm uma das tags escolhidas.
// As tags ficam por nome (separadas por vírgula): se a tag sumir da biblioteca, o filtro continua valendo.
addColumn("ig_accounts", "auto_scope", "TEXT NOT NULL DEFAULT 'all'"); // all | tags
addColumn("ig_accounts", "auto_tags", "TEXT NOT NULL DEFAULT ''");

// Achadinhos (afiliados): dados do produto de cada oferta da biblioteca (jobs.kind = 'offer')
db.exec(`
CREATE TABLE IF NOT EXISTS offers (
  job_id INTEGER PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
  platform TEXT NOT NULL DEFAULT 'shopee',        -- shopee | lomadee | manual
  item_id TEXT,
  shop_id TEXT,
  product_name TEXT NOT NULL,
  shop_name TEXT,
  price REAL,
  price_max REAL,
  original_price REAL,
  discount_rate INTEGER,
  commission_rate REAL,                           -- fração (0.08 = 8%)
  commission REAL,                                -- comissão estimada por venda, em R$
  sales INTEGER,
  rating REAL,
  image_url TEXT,
  product_url TEXT,                               -- link original do produto
  affiliate_url TEXT NOT NULL,                    -- link de afiliado usado no texto
  period_end TEXT,                                -- fim da campanha de comissão
  checked_at TEXT,                                -- última atualização dos dados pela API
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_offers_item ON offers(platform, item_id);

-- Links de afiliado por destino (sub IDs diferentes para saber qual grupo vendeu)
CREATE TABLE IF NOT EXISTS offer_links (
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  target TEXT NOT NULL,
  short_link TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (job_id, target)
);
`);
// Grupos: além de vagas/posts (enabled), podem receber achadinhos
addColumn("wa_groups", "offers_enabled", "INTEGER NOT NULL DEFAULT 0");
// Tags do grupo (nomes separados por vírgula): ele já vem marcado nas vagas com uma delas. Vazio = sempre desmarcado.
addColumn("wa_groups", "tags", "TEXT NOT NULL DEFAULT ''");
addColumn("offers", "photo", "TEXT"); // foto enviada nas ofertas manuais (base para a arte com preço)
addColumn("offers", "description", "TEXT"); // descrição curta do produto (Lomadee)
// Produtos da Lomadee que já viraram post pronto: não são sugeridos de novo por um tempo, mesmo se descartados
db.exec(`
CREATE TABLE IF NOT EXISTS lomadee_seen (
  item_id TEXT PRIMARY KEY,
  name_key TEXT NOT NULL,
  seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
`);

// Tags dos perfis do Instagram (ex.: cidade ou região). As vagas importadas herdam as tags do
// perfil de origem, então marcar um perfil depois também organiza as vagas que já vieram dele.
db.exec(`
CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS ig_source_tags (
  source_id INTEGER NOT NULL REFERENCES ig_sources(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (source_id, tag_id)
);
CREATE INDEX IF NOT EXISTS idx_ig_source_tags_tag ON ig_source_tags(tag_id);
CREATE INDEX IF NOT EXISTS idx_jobs_source_username ON jobs(source_username COLLATE NOCASE);
`);

// Modelos de prompt salvos pelo administrador: estilo das imagens geradas e das descrições.
db.exec(`
CREATE TABLE IF NOT EXISTS prompt_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,                     -- image | text
  kind TEXT NOT NULL DEFAULT 'job',       -- job (vagas) | post (outros posts)
  name TEXT NOT NULL,
  prompt TEXT NOT NULL,
  size TEXT NOT NULL DEFAULT 'vertical',  -- imagens: vertical | square | horizontal
  quality TEXT NOT NULL DEFAULT 'medium', -- imagens: medium | high
  reference_image TEXT,                   -- imagens: arte de referência do estilo (opcional)
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_prompt_templates_type ON prompt_templates(type, kind);
`);
// Gerador de cada modelo de imagem: openai (gpt-image-1) | openrouter (modelo escolhido) | svg (arte desenhada pela IA de texto)
addColumn("prompt_templates", "engine", "TEXT NOT NULL DEFAULT 'openai'");
addColumn("prompt_templates", "model", "TEXT"); // modelo da OpenRouter (vazio = o padrão das Configurações)

// Vagas do Mascote: captadas fora do Instagram (Facebook, sites…) pelo workflow do n8n.
// Ficam em jobs (source = 'mascote') para usar a mesma revisão, edição e publicação da biblioteca.
addColumn("jobs", "source_name", "TEXT"); // fonte (ex.: Facebook)
addColumn("jobs", "source_origin", "TEXT"); // origem descrita pelo captador (ex.: perfil ou grupo)
addColumn("jobs", "source_city", "TEXT"); // cidade informada na captação
addColumn("jobs", "source_image_url", "TEXT"); // link da imagem original
addColumn("jobs", "image_checked", "INTEGER NOT NULL DEFAULT 0"); // 1 = não é (mais) a prévia recortada do Instagram
// Texto escrito pela IA assim que a vaga chega: pending (na fila) | done | failed; vazio = não se aplica
addColumn("jobs", "ai_text", "TEXT");
addColumn("jobs", "ai_text_error", "TEXT");
addColumn("jobs", "ai_text_tries", "INTEGER NOT NULL DEFAULT 0");
db.exec(`
-- Cada vaga recebida fica registrada com o payload completo: impede importar a mesma vaga duas vezes,
-- mesmo que ela seja excluída depois.
CREATE TABLE IF NOT EXISTS mascote_items (
  key TEXT PRIMARY KEY,
  job_id INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
  status TEXT NOT NULL,                           -- imported | duplicate
  title TEXT,
  detail TEXT,
  payload TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_mascote_items_time ON mascote_items(received_at);
CREATE INDEX IF NOT EXISTS idx_mascote_items_job ON mascote_items(job_id);

-- Tags da própria vaga (ex.: cidade da vaga captada). Somam-se às tags herdadas do perfil do Instagram.
CREATE TABLE IF NOT EXISTS job_tags (
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (job_id, tag_id)
);
CREATE INDEX IF NOT EXISTS idx_job_tags_tag ON job_tags(tag_id);
CREATE INDEX IF NOT EXISTS idx_jobs_source ON jobs(source, status);

-- Evolução das contas do Instagram: uma linha por conta e dia (dia da Meta, no horário do Pacífico).
-- Sem chave estrangeira: se a conta sair e voltar a ser conectada, o histórico continua.
CREATE TABLE IF NOT EXISTS ig_metrics (
  account_id TEXT NOT NULL,
  day TEXT NOT NULL,                              -- AAAA-MM-DD
  followers INTEGER,                              -- total de seguidores no dia
  reach INTEGER,
  views INTEGER,
  interactions INTEGER,
  fetched_at TEXT,                                -- quando as métricas do dia foram buscadas
  PRIMARY KEY (account_id, day)
);
CREATE TABLE IF NOT EXISTS ig_metrics_state (
  account_id TEXT PRIMARY KEY,
  followers INTEGER,
  checked_at TEXT,
  error TEXT
);
`);

// Cargos: o que cada pessoa pode ver e fazer (as permissões estão em permissions.js). O cargo de sistema tem acesso total.
db.exec(`
CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  permissions TEXT NOT NULL DEFAULT '[]',         -- lista JSON
  system INTEGER NOT NULL DEFAULT 0,              -- 1 = Administrador: acesso total, não pode ser alterado nem excluído
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
`);
if (!db.prepare("SELECT 1 FROM roles WHERE system = 1").get()) {
  const add = db.prepare("INSERT INTO roles (name, description, permissions, system) VALUES (?, ?, ?, ?)");
  db.transaction(() => {
    add.run("Administrador", "Acesso total, incluindo usuários, cargos e chaves.", "[]", 1);
    for (const r of STARTER_ROLES) add.run(r.name, r.description, JSON.stringify(r.permissions), 0);
  })();
}
// Quem já tinha acesso antes dos cargos era administrador. Só vale na criação da coluna: depois disso,
// um usuário sem cargo fica sem acesso em vez de virar administrador.
if (addColumn("admins", "role_id", "INTEGER REFERENCES roles(id)")) {
  db.prepare("UPDATE admins SET role_id = (SELECT id FROM roles WHERE system = 1)").run();
}
addColumn("admins", "permissions", "TEXT"); // acesso próprio do usuário (lista JSON); vazio = o do cargo
addColumn("admins", "active", "INTEGER NOT NULL DEFAULT 1");
addColumn("admins", "match_goal", "INTEGER NOT NULL DEFAULT 10"); // meta diária no Match

db.exec(`
-- Aparelhos que recebem notificações (Web Push)
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  device TEXT NOT NULL DEFAULT '',
  match_enabled INTEGER NOT NULL DEFAULT 1,       -- vagas novas do Mascote para o Match
  weekly_enabled INTEGER NOT NULL DEFAULT 1,      -- resumo semanal de seguidores
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Revisões feitas no Match: uma por vaga. Alimentam a meta do dia, a sequência e o nível de cada pessoa.
CREATE TABLE IF NOT EXISTS match_reviews (
  job_id INTEGER PRIMARY KEY,                     -- sem chave estrangeira: excluir a vaga não apaga a contagem
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  action TEXT NOT NULL,                           -- published | archived
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_match_reviews_admin ON match_reviews(admin_id, created_at);
`);

export const nowIso = () => new Date().toISOString();
