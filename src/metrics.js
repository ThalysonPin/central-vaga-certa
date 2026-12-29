import { db, nowIso } from "./db.js";
import { getSetting } from "./settings.js";
import { graph } from "./services/instagram.js";

/**
 * Evolução das contas do Instagram conectadas.
 *
 * A Meta guarda as métricas por até 90 dias, então cada dia é copiado para o banco: o histórico já começa preenchido
 * e continua crescendo. Uma chamada busca um dia de uma conta. As que faltam são feitas aos poucos, dos dias mais
 * recentes para os mais antigos, para não gastar o limite de chamadas que a publicação e a importação também usam.
 */
const TICK_MINUTES = 30;
const CALLS_PER_TICK = 30;
const HISTORY_DAYS = 88;
const HOUR = 3600_000;
const SETTLE_MS = 48 * HOUR; // os números de um dia podem mudar por até 48 horas
const REFRESH_MS = 6 * HOUR;
const MIN_FOLLOWERS = 100; // abaixo disso a Meta não informa o histórico de seguidores

// Os dias da Meta viram à meia-noite do horário do Pacífico
const pacific = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
});
function pacificParts(ms) {
  const p = Object.fromEntries(pacific.formatToParts(ms).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
export const metaDay = (ms = Date.now()) => pacificParts(ms).day;
export const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 24 * HOUR).toISOString().slice(0, 10);

/** Início do dia da Meta, em milissegundos (UTC-7 no horário de verão, UTC-8 no resto do ano). */
export function dayStart(day) {
  for (const offset of [7, 8]) {
    const ms = Date.parse(`${day}T00:00:00Z`) + offset * HOUR;
    const p = pacificParts(ms);
    if (p.day === day && p.hour === 0) return ms;
  }
  throw new Error(`Dia inválido: ${day}`);
}

const saveDay = db.prepare(
  `INSERT INTO ig_metrics (account_id, day, followers, reach, views, interactions, fetched_at)
   VALUES (@account, @day, @followers, @reach, @views, @interactions, @now)
   ON CONFLICT(account_id, day) DO UPDATE SET
     followers = COALESCE(excluded.followers, followers), reach = COALESCE(excluded.reach, reach),
     views = COALESCE(excluded.views, views), interactions = COALESCE(excluded.interactions, interactions),
     fetched_at = excluded.fetched_at`
);
const saveFollowers = db.prepare(
  `INSERT INTO ig_metrics (account_id, day, followers) VALUES (?, ?, ?)
   ON CONFLICT(account_id, day) DO UPDATE SET followers = excluded.followers`
);
const saveState = db.prepare(
  `INSERT INTO ig_metrics_state (account_id, followers, checked_at, error) VALUES (@account, @followers, @now, @error)
   ON CONFLICT(account_id) DO UPDATE SET followers = COALESCE(excluded.followers, followers), checked_at = excluded.checked_at, error = excluded.error`
);

async function fetchDay(accountId, day, withFollowers) {
  const metrics = ["reach", "views", "total_interactions", ...(withFollowers ? ["active_follower_count"] : [])];
  const data = await graph(`${accountId}/insights`, {
    metric: metrics.join(","),
    period: "day",
    metric_type: "total_value",
    since: String(dayStart(day) / 1000),
    until: String(dayStart(addDays(day, 1)) / 1000 - 1),
  });
  // Sem dados, a Meta omite a métrica ou o valor em vez de responder 0
  const value = (name) => {
    const v = (data?.data || []).find((m) => m.name === name)?.total_value?.value;
    return Number.isFinite(v) ? v : null;
  };
  return { followers: value("active_follower_count"), reach: value("reach"), views: value("views"), interactions: value("total_interactions") };
}

/** Dias que ainda faltam buscar, ou que foram buscados antes de os números assentarem. */
function pendingDays(accountId, now) {
  const today = metaDay(now);
  const fetched = new Map(
    db.prepare("SELECT day, fetched_at FROM ig_metrics WHERE account_id = ? AND fetched_at IS NOT NULL").all(accountId)
      .map((r) => [r.day, Date.parse(r.fetched_at)])
  );
  const days = [];
  for (let i = 1; i <= HISTORY_DAYS; i++) {
    const day = addDays(today, -i);
    const at = fetched.get(day);
    const settled = at >= dayStart(addDays(day, 1)) + SETTLE_MS;
    if (at === undefined || (!settled && now - at > REFRESH_MS)) days.push(day);
  }
  return days;
}

let running = false;
export async function collectMetrics({ now = Date.now(), maxCalls = CALLS_PER_TICK } = {}) {
  if (running || !getSetting("meta_access_token")) return;
  running = true;
  try {
    const accounts = db.prepare("SELECT id, username FROM ig_accounts ORDER BY id").all();
    const work = [];
    for (const account of accounts) {
      const state = { account: account.id, followers: null, error: null, now: nowIso() };
      try {
        const profile = await graph(account.id, { fields: "followers_count" });
        if (Number.isFinite(profile?.followers_count)) {
          state.followers = profile.followers_count;
          saveFollowers.run(account.id, metaDay(now), state.followers);
        }
        work.push({ ...account, state, days: pendingDays(account.id, now), withFollowers: state.followers >= MIN_FOLLOWERS });
      } catch (err) {
        state.error = err.message;
        if (stopsAll(err)) return saveState.run(state);
      }
      saveState.run(state);
    }

    // Um dia de cada conta por vez: todas avançam juntas, do mais recente para o mais antigo
    let calls = 0;
    for (let i = 0; calls < maxCalls && work.some((w) => i < w.days.length); i++) {
      for (const w of work) {
        if (calls >= maxCalls || i >= w.days.length) continue;
        const day = w.days[i];
        try {
          calls++;
          let values;
          try {
            values = await fetchDay(w.id, day, w.withFollowers);
          } catch (err) {
            // Conta ou versão da API sem o histórico de seguidores: segue com as outras métricas
            if (!w.withFollowers || err.code !== 100) throw err;
            w.withFollowers = false;
            calls++;
            values = await fetchDay(w.id, day, false);
          }
          saveDay.run({ account: w.id, day, ...values, now: nowIso() });
        } catch (err) {
          saveState.run({ ...w.state, error: err.message });
          if (stopsAll(err)) return;
          w.days = []; // as outras contas continuam
        }
      }
    }
  } finally {
    running = false;
  }
}

/** Token inválido ou limite de chamadas: insistir nas outras contas daria o mesmo erro. */
const stopsAll = (err) => [190, 4, 17, 32, 613].includes(err.code);

/** Métricas por dia das contas conectadas. Vem com o dobro do período, para comparar com o anterior. */
export function metricsReport(days, now = Date.now()) {
  const today = metaDay(now);
  const from = addDays(today, -(days * 2));
  const accounts = db
    .prepare(
      `SELECT a.id, a.username, a.name, s.followers, s.checked_at, s.error,
         (SELECT COUNT(*) FROM ig_metrics m WHERE m.account_id = a.id AND m.fetched_at IS NOT NULL AND m.day >= ?) AS fetched
       FROM ig_accounts a LEFT JOIN ig_metrics_state s ON s.account_id = a.id ORDER BY a.id`
    )
    .all(addDays(today, -HISTORY_DAYS));
  const rows = db.prepare("SELECT account_id, day, followers, reach, views, interactions FROM ig_metrics WHERE day >= ? ORDER BY day").all(from);
  return {
    configured: Boolean(getSetting("meta_access_token")),
    today,
    days,
    accounts: accounts.map(({ fetched, ...a }) => ({
      ...a,
      progress: Math.min(1, fetched / HISTORY_DAYS),
      rows: rows.filter((r) => r.account_id === a.id).map(({ account_id, ...r }) => r),
    })),
  };
}

export function startMetrics() {
  const tick = () => collectMetrics().catch((err) => console.warn(`[metricas] ${err.message}`));
  setTimeout(tick, 45_000);
  setInterval(tick, TICK_MINUTES * 60_000);
}
