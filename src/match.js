import { db, nowIso } from "./db.js";

/**
 * Progresso de cada pessoa no Match. Cada vaga decidida vale um, publicada ou arquivada: valer mais por publicar
 * empurraria a pessoa a aprovar vaga ruim.
 */
export const LEVELS = [
  { name: "Aprendiz", at: 0 },
  { name: "Auxiliar", at: 25 },
  { name: "Assistente", at: 75 },
  { name: "Analista", at: 200 },
  { name: "Especialista", at: 500 },
  { name: "Gerente", at: 1000 },
  { name: "Lenda das vagas", at: 2500 },
];
const DAY_MS = 86400_000;
const HISTORY_DAYS = 400;

const save = db.prepare(
  `INSERT INTO match_reviews (job_id, admin_id, action, created_at) VALUES (?, ?, ?, ?)
   ON CONFLICT(job_id) DO UPDATE SET admin_id = excluded.admin_id, action = excluded.action, created_at = excluded.created_at`
);
export function recordReview(job, adminId, action) {
  if (job.source === "mascote" && job.status === "review") save.run(job.id, adminId, action, nowIso());
}
export const forgetReview = (jobId) => db.prepare("DELETE FROM match_reviews WHERE job_id = ?").run(jobId);

/** Data (AAAA-MM-DD) no fuso de quem está usando; fuso inválido cai no do servidor. */
function dayFormatter(timeZone) {
  const options = { year: "numeric", month: "2-digit", day: "2-digit" };
  let format;
  try {
    format = new Intl.DateTimeFormat("en-CA", { ...options, timeZone });
  } catch {
    format = new Intl.DateTimeFormat("en-CA", options);
  }
  return (ms) => format.format(ms);
}
const previousDay = (day) => new Date(Date.parse(`${day}T12:00:00Z`) - DAY_MS).toISOString().slice(0, 10);

export function matchStats(adminId, timeZone, now = Date.now()) {
  const dayOf = dayFormatter(timeZone);
  const today = dayOf(now);
  const since = new Date(now - HISTORY_DAYS * DAY_MS).toISOString();
  const perDay = new Map();
  for (const r of db.prepare("SELECT created_at FROM match_reviews WHERE admin_id = ? AND created_at >= ?").all(adminId, since)) {
    const day = dayOf(Date.parse(r.created_at));
    perDay.set(day, (perDay.get(day) || 0) + 1);
  }

  // Dias seguidos revisando. Hoje ainda não quebra a sequência, e um dia em que não chegou vaga também não.
  let streak = perDay.has(today) ? 1 : 0;
  if (perDay.size) {
    const first = [...perDay.keys()].sort()[0];
    const arrivals = new Set(
      db.prepare("SELECT received_at FROM mascote_items WHERE status = 'imported' AND received_at >= ?").all(since).map((r) => dayOf(Date.parse(r.received_at)))
    );
    for (let day = previousDay(today); day >= first; day = previousDay(day)) {
      if (perDay.has(day)) streak++;
      else if (arrivals.has(day)) break;
    }
  }

  const week = [];
  for (let i = 0, day = today; i < 7; i++, day = previousDay(day)) week.unshift({ day, n: perDay.get(day) || 0 });
  return {
    today: perDay.get(today) || 0,
    goal: db.prepare("SELECT match_goal FROM admins WHERE id = ?").get(adminId).match_goal,
    streak,
    best: Math.max(0, ...[...perDay].filter(([day]) => day !== today).map(([, n]) => n)), // recorde antes de hoje
    total: db.prepare("SELECT COUNT(*) AS n FROM match_reviews WHERE admin_id = ?").get(adminId).n,
    week,
    levels: LEVELS,
  };
}
