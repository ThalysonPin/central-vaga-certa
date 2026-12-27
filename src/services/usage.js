import { db } from "../db.js";

/**
 * Preços por 1 milhão de tokens (USD), tabela oficial de cada provedor.
 * cacheRead/cacheWrite: leitura e gravação (5 min) do cache de prompt da Anthropic.
 * Atualize aqui se os preços mudarem; os custos antigos ficam gravados com o preço da época.
 */
export const PRICES = {
  anthropic: {
    "claude-fable-5-2": { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
    "claude-mythos-5-2": { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
    "claude-fable-5-1": { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 },
    "claude-mythos-5-1": { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 },
    "claude-fable-5": { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 },
    "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
    "claude-opus-5": { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
    "claude-opus-4-8": { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
    "claude-opus-4-7": { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
    "claude-opus-4-6": { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
    "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
    "claude-sonnet-5": { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },
    "claude-sonnet-4-6": { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
    "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
    "claude-haiku-4-5": { input: 1, output: 5, cacheRead: 0.1, cacheWrite: 1.25 },
  },
  openai: {
    // gpt-image-1: texto de entrada, imagem de entrada e imagem gerada têm preços diferentes
    "gpt-image-1": { input: 5, imageInput: 10, output: 40 },
  },
};

// Estimativa usada só se a OpenAI não informar o uso (custo médio por imagem).
const OPENAI_FALLBACK_USD = { image: 0.063, image_template: 0.063, enhance: 0.25 };

function priceFor(provider, model) {
  const table = PRICES[provider] || {};
  if (table[model]) return table[model];
  // IDs com sufixo (ex.: data) usam o preço do modelo base mais específico
  const key = Object.keys(table)
    .sort((a, b) => b.length - a.length)
    .find((k) => String(model || "").startsWith(k));
  return key ? table[key] : null;
}

function anthropicCost(model, u) {
  const p = priceFor("anthropic", model);
  if (!p) return null;
  return (
    (u.input * p.input + u.output * p.output + u.cacheRead * p.cacheRead + u.cacheWrite * p.cacheWrite) / 1_000_000
  );
}

const insert = db.prepare(
  `INSERT INTO ai_usage (provider, model, operation, input_tokens, output_tokens, cache_read_tokens,
     cache_write_tokens, image_input_tokens, cost_usd, admin_id, outcome)
   VALUES (@provider, @model, @operation, @input, @output, @cacheRead, @cacheWrite, @imageInput, @cost, @adminId, @outcome)`
);

function save(row) {
  try {
    insert.run({ cacheRead: 0, cacheWrite: 0, imageInput: 0, adminId: null, outcome: "ok", ...row });
  } catch (err) {
    // O registro de custos nunca pode impedir a geração de conteúdo.
    console.error("[custos]", err.message);
  }
}

/**
 * Registra o uso de uma resposta da API da Anthropic. Com o fallback do servidor ativo,
 * `usage.iterations` traz cada tentativa (inclusive a do modelo de reserva) com os próprios tokens.
 */
export function recordAnthropicUsage(response, { operation, adminId = null, outcome = "ok" } = {}) {
  const usage = response?.usage;
  if (!usage) return;
  const attempts = Array.isArray(usage.iterations) && usage.iterations.some((i) => i && i.input_tokens != null)
    ? usage.iterations
    : [usage];
  for (const it of attempts) {
    const model = it.model || response.model;
    const u = {
      input: it.input_tokens || 0,
      output: it.output_tokens || 0,
      cacheRead: it.cache_read_input_tokens || 0,
      cacheWrite: it.cache_creation_input_tokens || 0,
    };
    save({ provider: "anthropic", model, operation, ...u, cost: anthropicCost(model, u), adminId, outcome });
  }
}

/** Registra o uso de uma chamada à OpenRouter, de texto ou de imagem (ela informa o custo em USD em usage.cost). */
export function recordOpenRouterUsage(data, { operation, model, adminId = null, outcome = "ok" } = {}) {
  const usage = data?.usage || {};
  const cacheRead = usage.prompt_tokens_details?.cached_tokens || 0;
  const cost = typeof usage.cost === "number" ? usage.cost : null;
  save({ provider: "openrouter", model, operation, input: Math.max(0, (usage.prompt_tokens || 0) - cacheRead), cacheRead, output: usage.completion_tokens || 0, cost, adminId, outcome });
}

/** Registra o uso de uma chamada à API de imagens da OpenAI. */
export function recordOpenAIUsage(data, { operation, model = "gpt-image-1", adminId = null } = {}) {
  const usage = data?.usage;
  const p = priceFor("openai", model);
  if (!usage) {
    save({ provider: "openai", model, operation, input: 0, output: 0, cost: OPENAI_FALLBACK_USD[operation] ?? null, adminId });
    return;
  }
  const imageInput = usage.input_tokens_details?.image_tokens || 0;
  const textInput = usage.input_tokens_details?.text_tokens ?? Math.max(0, (usage.input_tokens || 0) - imageInput);
  const output = usage.output_tokens || 0;
  const cost = p ? (textInput * p.input + imageInput * p.imageInput + output * p.output) / 1_000_000 : null;
  save({ provider: "openai", model, operation, input: textInput, imageInput, output, cost, adminId });
}

export const OPERATION_LABEL = {
  job_text: "Texto de vaga",
  post_text: "Texto de post",
  offer_text: "Texto de achadinho",
  card: "Arte de vaga (conteúdo)",
  card_post: "Arte de post (conteúdo)",
  image: "Ilustração",
  image_template: "Imagem por modelo",
  image_openrouter: "Imagem por modelo",
  image_svg: "Arte em SVG por modelo",
  enhance: "Restauração de imagem",
  test: "Teste da IA",
};
