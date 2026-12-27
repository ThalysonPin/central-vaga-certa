import { Router } from "express";
import { db } from "../db.js";
import { getSetting, aiProvider } from "../settings.js";
import { CLAUDE_MODEL } from "../config.js";
import { PRICES, OPERATION_LABEL } from "../services/usage.js";

const router = Router();

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}
function startOfMonth() {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}
const daysAgo = (n) => new Date(Date.now() - n * 86400_000).toISOString();

const sumSince = db.prepare(
  "SELECT COUNT(*) AS calls, COALESCE(SUM(cost_usd), 0) AS cost FROM ai_usage WHERE created_at >= ?"
);

/** Resumo de custos de IA: totais, gasto por dia, por operação, por modelo e chamadas recentes. */
router.get("/costs", (req, res) => {
  const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  const since = daysAgo(days);

  const daily = db
    .prepare(
      `SELECT date(created_at, 'localtime') AS day, COUNT(*) AS calls, COALESCE(SUM(cost_usd), 0) AS cost
       FROM ai_usage WHERE created_at >= ? GROUP BY day ORDER BY day`
    )
    .all(since);
  // Preenche os dias sem uso para o gráfico ficar contínuo
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const series = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    series.push(byDay.get(key) || { day: key, calls: 0, cost: 0 });
  }

  const group = (column) =>
    db
      .prepare(
        `SELECT ${column} AS key, COUNT(*) AS calls,
           SUM(input_tokens) AS input_tokens, SUM(output_tokens) AS output_tokens,
           SUM(cache_read_tokens) AS cache_read_tokens, SUM(image_input_tokens) AS image_input_tokens,
           COALESCE(SUM(cost_usd), 0) AS cost, SUM(cost_usd IS NULL) AS unpriced
         FROM ai_usage WHERE created_at >= ? GROUP BY ${column} ORDER BY cost DESC`
      )
      .all(since);

  const byOperation = group("operation").map((r) => ({ ...r, label: OPERATION_LABEL[r.key] || r.key }));
  const byModel = group("provider || ':' || model").map((r) => {
    const [provider, model] = r.key.split(/:(.*)/s);
    return { ...r, provider, model };
  });
  const byAdmin = db
    .prepare(
      `SELECT COALESCE(a.name, 'Automático/removido') AS name, COUNT(*) AS calls, COALESCE(SUM(u.cost_usd), 0) AS cost
       FROM ai_usage u LEFT JOIN admins a ON a.id = u.admin_id
       WHERE u.created_at >= ? GROUP BY u.admin_id ORDER BY cost DESC`
    )
    .all(since);
  const recent = db
    .prepare(
      `SELECT u.*, a.name AS admin_name FROM ai_usage u LEFT JOIN admins a ON a.id = u.admin_id
       ORDER BY u.id DESC LIMIT 40`
    )
    .all()
    .map((r) => ({ ...r, label: OPERATION_LABEL[r.operation] || r.operation }));

  const periodTotal = sumSince.get(since);
  const rate = Number(String(getSetting("usd_brl") || "").replace(",", ".")) || null;

  const week = sumSince.get(daysAgo(7));
  res.json({
    days,
    rate,
    totals: {
      today: sumSince.get(startOfToday()),
      week,
      month: sumSince.get(startOfMonth()),
      period: periodTotal,
      all: db.prepare("SELECT COUNT(*) AS calls, COALESCE(SUM(cost_usd), 0) AS cost FROM ai_usage").get(),
    },
    // Ritmo atual: média diária dos últimos 7 dias projetada para 30 dias
    projection30: (week.cost / 7) * 30,
    averagePerCall: periodTotal.calls ? periodTotal.cost / periodTotal.calls : 0,
    series,
    byOperation,
    byModel,
    byAdmin,
    recent,
    // Tabela usada na estimativa das chamadas diretas; na OpenRouter o custo vem pronto em cada resposta
    prices: aiProvider() === "openrouter" ? null : {
      anthropic: PRICES.anthropic[CLAUDE_MODEL] ? { model: CLAUDE_MODEL, ...PRICES.anthropic[CLAUDE_MODEL] } : null,
      openai: { model: "gpt-image-1", ...PRICES.openai["gpt-image-1"] },
    },
  });
});

export default router;
