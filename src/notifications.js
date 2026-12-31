import { db } from "./db.js";
import { ADMIN_SQL, withAccess } from "./auth.js";
import { can } from "./permissions.js";
import { addDays, metaDay } from "./metrics.js";
import { sendPush } from "./services/webpush.js";

/**
 * Notificações no celular e no computador: vagas novas para o Match e o resumo semanal de seguidores.
 * Só recebe quem ligou o aviso naquele aparelho e continua com acesso à seção.
 */
const CHECK_SECONDS = 20;
// O n8n costuma mandar várias vagas em sequência: espera a chegada acalmar e avisa uma vez só
const QUIET_MS = 60_000;
const MAX_WAIT_MS = 5 * 60_000;
const WEEKLY_HOUR = 8; // segunda-feira, no horário de MS
const WEEKLY_LAST_HOUR = 21;
const TIME_ZONE = "America/Campo_Grande";

const loadState = (key) => JSON.parse(db.prepare("SELECT value FROM monitor_state WHERE key = ?").get(key)?.value || "null");
const saveState = (key, value) =>
  db.prepare("INSERT INTO monitor_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, JSON.stringify(value));

const number = (n) => n.toLocaleString("pt-BR");
const signed = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${number(Math.abs(n))}`;

/** Aparelhos que devem receber um aviso, com a tela que ele abre para cada pessoa. */
function recipients(flag, screens) {
  const user = db.prepare(`${ADMIN_SQL} WHERE a.id = ? AND a.active = 1`);
  return db.prepare(`SELECT * FROM push_subscriptions WHERE ${flag} = 1`).all().flatMap((sub) => {
    const row = user.get(sub.admin_id);
    const access = row && withAccess(row);
    const screen = access && screens.find(([permission]) => can(access, permission));
    return screen ? [{ ...sub, url: `/#/${screen[1]}` }] : [];
  });
}
const sendAll = (subs, message, options) => Promise.all(subs.map(({ url, ...sub }) => sendPush(sub, { ...message, url }, options)));

// ---------------------------------------------------------------- vagas novas
export function matchMessage(jobs, pending) {
  const [first, second] = jobs;
  const place = [first.company, first.location].filter(Boolean).join(" · ");
  const short = (title) => (title.length > 60 ? `${title.slice(0, 57)}…` : title);
  const body = jobs.length === 1
    ? [first.title, place].filter(Boolean).join("\n")
    : `${short(first.title)}${jobs.length === 2 ? " e " : ", "}${short(second.title)}${jobs.length > 2 ? ` e mais ${number(jobs.length - 2)}` : ""}`;
  return {
    title: jobs.length === 1 ? "Vaga nova no Match" : `${number(jobs.length)} vagas novas no Match`,
    body: pending > jobs.length ? `${body}\n${number(pending)} para revisar` : body,
    tag: "match",
    badge: pending,
  };
}

export async function checkNewJobs(now = Date.now()) {
  const state = loadState("push_match");
  if (!state) {
    // Primeira vez: as vagas que já estavam aqui não viram aviso
    saveState("push_match", { lastId: db.prepare("SELECT COALESCE(MAX(id), 0) AS id FROM jobs").get().id });
    return 0;
  }
  const jobs = db.prepare("SELECT id, title, company, location, status, created_at FROM jobs WHERE source = 'mascote' AND id > ? ORDER BY id").all(state.lastId);
  if (!jobs.length) return 0;
  const age = (job) => now - Date.parse(job.created_at);
  if (age(jobs.at(-1)) < QUIET_MS && age(jobs[0]) < MAX_WAIT_MS) return 0;
  saveState("push_match", { lastId: jobs.at(-1).id }); // antes de enviar: se o servidor cair no meio, não repete o aviso
  const waiting = jobs.filter((job) => job.status === "review");
  const subs = waiting.length ? recipients("match_enabled", [["match.usar", "match"], ["mascote.ver", "mascote"]]) : [];
  const pending = db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE source = 'mascote' AND status = 'review'").get().n;
  if (subs.length) await sendAll(subs, matchMessage(waiting, pending), { topic: "match" });
  return subs.length;
}

// ---------------------------------------------------------------- resumo semanal
/** Ganho de seguidores dos últimos 7 dias completos (dias da Meta) por conta, comparado com os 7 anteriores. */
export function weeklySummary(now = Date.now()) {
  const today = metaDay(now);
  const on = db.prepare("SELECT followers FROM ig_metrics WHERE account_id = ? AND day = ? AND followers IS NOT NULL");
  const at = (id, ...ages) => ages.map((n) => on.get(id, addDays(today, -n))?.followers).find((v) => v !== undefined);
  const accounts = db.prepare("SELECT id, username FROM ig_accounts ORDER BY username COLLATE NOCASE").all().map(({ id, username }) => {
    // O número de um dia é o do fim dele: ontem menos o de 8 dias atrás dá a semana inteira
    const followers = at(id, 1, 0);
    const before = at(id, 8, 7);
    const earlier = at(id, 15, 14);
    const known = followers !== undefined && before !== undefined;
    return { username, followers, gain: known ? followers - before : null, previous: known && earlier !== undefined ? before - earlier : null };
  });
  const known = accounts.filter((a) => a.gain !== null).sort((a, b) => b.gain - a.gain);
  const sum = (key) => known.reduce((total, a) => total + a[key], 0);
  return {
    accounts: known,
    missing: accounts.filter((a) => a.gain === null).map((a) => a.username),
    gain: known.length ? sum("gain") : null,
    previous: known.length && known.every((a) => a.previous !== null) ? sum("previous") : null,
  };
}

export function weeklyMessage({ accounts, missing, gain, previous }) {
  const lines = accounts.slice(0, 4).map((a) => `@${a.username}: ${signed(a.gain)} (${number(a.followers)})`);
  if (accounts.length > 4) lines.push(`e mais ${accounts.length - 4} página(s)`);
  if (previous !== null) lines.push(`Semana anterior: ${signed(previous)}`);
  if (missing.length) lines.push(`Sem dados da semana: ${missing.map((name) => `@${name}`).join(", ")}`);
  return {
    title: gain === 0 ? "Seguidores estáveis nesta semana" : `${signed(gain)} ${Math.abs(gain) === 1 ? "seguidor" : "seguidores"} na semana`,
    body: lines.join("\n"),
    tag: "weekly",
  };
}

const clock = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });

export async function checkWeekly(now = Date.now()) {
  const p = Object.fromEntries(clock.formatToParts(now).map((x) => [x.type, x.value]));
  const day = `${p.year}-${p.month}-${p.day}`;
  if (p.weekday !== "Mon" || Number(p.hour) < WEEKLY_HOUR || Number(p.hour) > WEEKLY_LAST_HOUR || loadState("push_weekly")?.day === day) return 0;
  const summary = weeklySummary(now);
  if (summary.gain === null) return 0; // sem números ainda: tenta de novo ao longo da segunda-feira
  saveState("push_weekly", { day });
  const subs = recipients("weekly_enabled", [["painel.ver", "painel"], ["instagram.ver", "instagram"]]);
  if (subs.length) await sendAll(subs, weeklyMessage(summary), { topic: "weekly" });
  return subs.length;
}

export function startNotifications() {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    for (const check of [checkNewJobs, checkWeekly]) await check().catch((err) => console.error("[notificacoes]", err));
    running = false;
  };
  tick();
  setInterval(tick, CHECK_SECONDS * 1000);
}
