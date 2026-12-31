import { db } from "./db.js";
import { can } from "./permissions.js";

/**
 * Quem pode chamar cada rota da API. Rota sem regra aqui só abre para o Administrador,
 * então esquecer uma regra nunca libera acesso a mais.
 */

const findJob = (id) => db.prepare("SELECT id, kind, source, status FROM jobs WHERE id = ?").get(id);

/** Seção dona do conteúdo. */
const areaOf = (kind, isMascote) => (kind === "post" ? "posts" : kind === "offer" ? "achadinhos" : isMascote ? "mascote" : "vagas");
const jobArea = (job) => areaOf(job.kind, job.source === "mascote");
const queryArea = (req) => areaOf(req.query.kind, req.query.origin === "mascote");

// O Match trabalha nas vagas do Mascote: quem o usa vê e edita essas vagas, mesmo sem a lista delas
const sees = (admin, area) => can(admin, `${area}.ver`) || (area === "mascote" && can(admin, "match.usar"));
const edits = (admin, area) => can(admin, `${area}.editar`) || (area === "mascote" && can(admin, "match.usar"));
const editsAny = (admin) => can(admin, "vagas.editar", "mascote.editar", "posts.editar", "achadinhos.editar", "match.usar");

/** Vaga aprovada pode entrar sozinha na fila do Instagram: aprovar é publicar. */
const approves = (job, status) => job.kind === "job" && status === "active" && job.status !== "active";

const any = () => true;
const need = (...keys) => (req) => can(req.admin, ...keys);
const all = (...checks) => (req, params) => checks.every((check) => (typeof check === "string" ? can(req.admin, check) : check(req, params)));
const adminOnly = (req) => req.admin.isAdmin;
/** Regra sobre a vaga da rota. Se ela não existe, segue para a rota responder 404. */
const onJob = (check) => (req, params) => {
  const job = findJob(params.id);
  return !job || check(req, job);
};

const RULES = [
  // Conta da própria pessoa
  ["GET", "/me", any],
  ["PUT", "/me/password", any],
  ["GET", "/push", any],
  ["POST", "/push/subscriptions", any],
  ["PUT", "/push/subscriptions", any],
  ["DELETE", "/push/subscriptions", any],
  ["POST", "/push/test", any],

  // Usuários e cargos
  ["GET", "/admins", adminOnly],
  ["POST", "/admins", adminOnly],
  ["PUT", "/admins/:id", adminOnly],
  ["DELETE", "/admins/:id", adminOnly],
  ["GET", "/roles", adminOnly],
  ["POST", "/roles", adminOnly],
  ["PUT", "/roles/:id", adminOnly],
  ["DELETE", "/roles/:id", adminOnly],

  // Biblioteca, Mascote, posts e achadinhos (a seção depende do conteúdo)
  ["GET", "/jobs", (req) => sees(req.admin, queryArea(req))],
  ["GET", "/jobs/counts", (req) => sees(req.admin, queryArea(req))],
  ["GET", "/jobs/tag-counts", (req) => sees(req.admin, queryArea(req))],
  ["GET", "/jobs/:id", onJob((req, job) => sees(req.admin, jobArea(job)))],
  ["GET", "/jobs/:id/destinations", all("publicar", onJob((req, job) => sees(req.admin, jobArea(job))))],
  ["POST", "/jobs", (req) => edits(req.admin, areaOf(req.body?.kind, false))],
  ["PUT", "/jobs/:id", onJob((req, job) => edits(req.admin, jobArea(job)) && (!approves(job, req.body?.approve ? "active" : req.body?.status) || can(req.admin, "publicar")))],
  ["POST", "/jobs/:id/approve", all("publicar", onJob((req, job) => edits(req.admin, jobArea(job))))],
  ["POST", "/jobs/:id/status", onJob((req, job) => edits(req.admin, jobArea(job)) && (!approves(job, req.body?.status) || can(req.admin, "publicar")))],
  ["POST", "/jobs/:id/archive", onJob((req, job) => edits(req.admin, jobArea(job)) && (!approves(job, req.body?.archived === false ? "active" : "archived") || can(req.admin, "publicar")))],
  // Post pronto em espera: descartar faz parte de editar os achadinhos
  ["DELETE", "/jobs/:id", onJob((req, job) => edits(req.admin, jobArea(job)) && (can(req.admin, "excluir") || (job.kind === "offer" && job.status === "review")))],
  ["POST", "/uploads", (req) => editsAny(req.admin) || can(req.admin, "modelos.editar")],
  ["POST", "/ai/text", all("ia", (req) => editsAny(req.admin))],
  ["POST", "/ai/image", all("ia", (req) => editsAny(req.admin))],
  ["POST", "/images/enhance", (req) => editsAny(req.admin) && (req.body?.mode !== "ai" || can(req.admin, "ia"))],
  ["GET", "/tags", any],

  ["GET", "/mascote/texts", (req) => sees(req.admin, "mascote")],
  ["POST", "/mascote/texts", all("ia", (req) => edits(req.admin, "mascote"))],
  ["POST", "/mascote/jobs/:id/image", (req) => edits(req.admin, "mascote")],
  ["GET", "/mascote/info", need("configuracoes.editar")],
  ["GET", "/mascote/token", need("configuracoes.editar")],
  ["POST", "/mascote/token", need("configuracoes.editar")],
  ["GET", "/match/stats", need("match.usar")],
  ["PUT", "/match/goal", need("match.usar")],

  ["GET", "/offers/status", need("achadinhos.ver")],
  ["GET", "/offers/:id", need("achadinhos.ver")],
  ["POST", "/offers", need("achadinhos.editar")],
  ["PUT", "/offers/:id", need("achadinhos.editar")],
  ["POST", "/offers/:id/refresh", need("achadinhos.editar")],
  ["POST", "/offers/:id/text", need("achadinhos.editar")],
  ["POST", "/offers/:id/image", need("achadinhos.editar")],
  ["POST", "/offers/template-preview", need("configuracoes.editar")],
  ["GET", "/shopee/search", need("achadinhos.editar")],
  ["POST", "/shopee/lookup", need("achadinhos.editar")],
  ["GET", "/lomadee/channels", need("configuracoes.editar")],
  ["POST", "/lomadee/generate", need("achadinhos.editar")],

  ["GET", "/templates", (req) => editsAny(req.admin) || can(req.admin, "modelos.ver")],
  ["GET", "/templates/:id", need("modelos.ver")],
  ["POST", "/templates", need("modelos.editar")],
  ["PUT", "/templates/:id", need("modelos.editar")],
  ["DELETE", "/templates/:id", all("modelos.editar", "excluir")],

  // Publicações
  ["GET", "/posts", need("envios.ver")],
  ["POST", "/posts/preview", need("publicar")],
  ["POST", "/posts", (req) => {
    const job = findJob(req.body?.job_id);
    if (!can(req.admin, "publicar")) return false;
    return !job || (sees(req.admin, jobArea(job)) && (!req.body.save_text_to_job || edits(req.admin, jobArea(job))));
  }],
  ["PUT", "/posts/:id", all("envios.editar", "publicar")],
  ["POST", "/posts/:id/send-now", all("envios.editar", "publicar")],
  ["POST", "/posts/:id/retry", all("envios.editar", "publicar")],
  ["POST", "/posts/:id/cancel", need("envios.editar")],
  ["DELETE", "/posts/:id", all("envios.editar", "excluir")],

  // Canais
  ["GET", "/groups", need("grupos.ver", "publicar")],
  ["POST", "/groups/sync", need("grupos.editar")],
  ["PUT", "/groups/:jid", need("grupos.editar")],
  ["POST", "/groups/:jid/test", all("grupos.editar", "publicar")],
  ["GET", "/evolution/status", any],
  ["GET", "/evolution/watchdog", need("configuracoes.editar")],
  ["POST", "/evolution/watchdog/test", need("configuracoes.editar")],
  ["GET", "/instagram", need("instagram.ver")],
  ["GET", "/instagram/accounts", need("instagram.ver", "publicar")],
  ["GET", "/instagram/accounts/:id/quota", need("instagram.ver")],
  ["GET", "/instagram/activity", need("instagram.ver")],
  ["GET", "/instagram/metrics", need("painel.ver", "instagram.ver")],
  ["POST", "/instagram/preview-media", need("publicar", "instagram.ver")],
  ["POST", "/instagram/accounts/sync", need("instagram.editar")],
  // Ligar a automação faz a conta publicar sozinha
  ["PUT", "/instagram/accounts/:id", (req) => can(req.admin, "instagram.editar") && (!req.body?.auto_enabled || can(req.admin, "publicar"))],
  ["POST", "/instagram/sources", need("instagram.editar")],
  ["PUT", "/instagram/sources/:id", need("instagram.editar")],
  ["PUT", "/instagram/sources/:id/tags", need("instagram.editar")],
  ["POST", "/instagram/sources/tags", need("instagram.editar")],
  ["DELETE", "/instagram/sources/:id", all("instagram.editar", "excluir")],
  ["POST", "/instagram/sources/:id/sync", need("instagram.editar")],
  ["POST", "/instagram/sync", need("instagram.editar")],
  ["POST", "/instagram/detect", need("configuracoes.editar")],
  ["POST", "/instagram/public-url/test", need("configuracoes.editar")],

  // Sistema
  ["GET", "/dashboard", need("painel.ver")],
  ["GET", "/costs", need("custos.ver")],
  ["GET", "/settings", any], // os valores de conexão saem vazios para quem não pode alterá-los
  ["PUT", "/settings", need("configuracoes.editar")],
  ["GET", "/ai/models", need("modelos.ver", "configuracoes.editar")],
  ["POST", "/ai/test", need("configuracoes.editar")],
].map(([method, path, check]) => {
  const keys = [];
  const pattern = path.replace(/:(\w+)/g, (all, key) => {
    keys.push(key);
    return "([^/]+)";
  });
  return { method, path, check, keys, regex: new RegExp(`^${pattern}/?$`) };
});

export function findRule(method, path) {
  const verb = method === "HEAD" ? "GET" : method;
  for (const rule of RULES) {
    if (rule.method !== verb) continue;
    const m = rule.regex.exec(path);
    if (!m) continue;
    try {
      return { ...rule, params: Object.fromEntries(rule.keys.map((key, i) => [key, decodeURIComponent(m[i + 1])])) };
    } catch {
      return null; // endereço malformado
    }
  }
  return null;
}

export function authorize(req, res, next) {
  if (req.admin.isAdmin) return next();
  const rule = findRule(req.method, req.path);
  if (rule && rule.check(req, rule.params)) return next();
  res.status(403).json({ error: "Seu acesso não permite esta ação. Peça a um administrador.", forbidden: true });
}
