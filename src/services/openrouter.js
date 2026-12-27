/**
 * Cliente da OpenRouter: textos (com leitura de imagens) e geração de imagens com uma chave só.
 * Cada modelo aceita parâmetros diferentes; a lista pública de modelos diz quais, e só eles são enviados.
 */
const API = (process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/$/, "");

export class OpenRouterError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

/** Mensagem e status para o painel. 4xx (menos 429) não melhora tentando de novo; os outros, sim. */
function toError(code, error, model) {
  const message = error?.message || "erro desconhecido";
  const meta = error?.metadata || {};
  if (code === 401) return new OpenRouterError("Chave da OpenRouter inválida. Verifique em Configurações.", 400);
  if (code === 402) return new OpenRouterError("Sem créditos na OpenRouter. Adicione créditos na sua conta da OpenRouter.", 400);
  if (code === 403 && (meta.reasons || meta.flagged_input)) {
    return new OpenRouterError("A IA não pôde processar este conteúdo. Tente editar o texto ou a imagem.", 422);
  }
  if (code === 403) return new OpenRouterError(`A OpenRouter bloqueou o pedido (limite ou permissão da chave): ${message}`, 400);
  if (code === 429) return new OpenRouterError("Limite de uso da IA atingido. Tente novamente em instantes.", 429);
  if (code === 400 || code === 404) return new OpenRouterError(`A OpenRouter recusou o pedido${model ? ` (${model})` : ""}: ${message}`, 400);
  return new OpenRouterError(`A OpenRouter respondeu ${code}: ${message}`, 502);
}

async function request(path, { apiKey = null, body = null, timeout = 60_000, model = null } = {}) {
  let res;
  let data;
  try {
    res = await fetch(`${API}${path}`, {
      method: body ? "POST" : "GET",
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
    });
    data = await res.json();
  } catch (err) {
    if (err?.name === "TimeoutError") throw new OpenRouterError("A IA demorou demais para responder. Tente de novo.");
    if (!res) throw new OpenRouterError("Não foi possível conectar à OpenRouter. Tente de novo em instantes.");
    if (res.ok) throw new OpenRouterError("A resposta da OpenRouter veio incompleta. Tente de novo.");
  }
  if (!res.ok) throw toError(res.status, data?.error || { message: res.statusText }, model);
  // Falhas durante a geração podem vir com HTTP 200 e o erro no corpo.
  if (data?.error) throw toError(Number(data.error.code) || 502, data.error, model);
  return data;
}

// ---------------------------------------------------------------- lista de modelos
const LIST_TTL_MS = 6 * 3600_000;
const RETRY_MS = 5 * 60_000;
let cache = { at: 0, text: new Map(), image: new Map() };
let loading = null;

const perMillion = (value) => (Number(value) >= 0 && value != null ? Number((Number(value) * 1e6).toFixed(4)) : null);

async function loadModels() {
  const [all, images] = await Promise.all([request("/models", { timeout: 20_000 }), request("/images/models", { timeout: 20_000 })]);
  const info = new Map(all.data.map((m) => [m.id, m]));
  const base = (m) => ({
    id: m.id,
    name: m.name || m.id,
    input: perMillion(info.get(m.id)?.pricing?.prompt),
    output: perMillion(info.get(m.id)?.pricing?.completion),
    expires: info.get(m.id)?.expiration_date || null,
  });
  const text = all.data
    .filter((m) => m.architecture?.output_modalities?.includes("text"))
    .map((m) => ({
      ...base(m),
      vision: Boolean(m.architecture.input_modalities?.includes("image")),
      params: m.supported_parameters || [],
      efforts: m.reasoning?.supported_efforts || null,
      maxOutput: m.top_provider?.max_completion_tokens || null,
    }));
  const image = images.data.map((m) => ({
    ...base(m),
    vision: Boolean(m.architecture?.input_modalities?.includes("image")),
    fromText: Boolean(m.architecture?.input_modalities?.includes("text")),
    params: m.supported_parameters || {},
  }));
  cache = { at: Date.now(), text: new Map(text.map((m) => [m.id, m])), image: new Map(image.map((m) => [m.id, m])) };
}

/** Modelos disponíveis (públicos, sem chave), guardados por algumas horas. Fora do ar, fica a última lista. */
async function models() {
  if (Date.now() - cache.at > LIST_TTL_MS) {
    loading ||= loadModels()
      .catch((err) => {
        console.warn(`[openrouter] lista de modelos: ${err.message}`);
        cache.at = Date.now() - LIST_TTL_MS + RETRY_MS;
      })
      .finally(() => (loading = null));
    await loading;
  }
  return cache;
}

/** Dados do modelo ("modelo:nitro" usa os do modelo base) ou null se a lista não o tiver. */
async function modelInfo(type, id) {
  const list = (await models())[type];
  return list.get(id) || list.get(String(id).replace(/:[\w-]+$/, "")) || null;
}

/** Listas para a tela: modelos de texto que leem imagem e devolvem JSON, e geradores de imagem. */
export async function modelOptions() {
  const { text, image } = await models();
  const pick = ({ id, name, input, output, expires, vision }) => ({ id, name, input, output, expires, vision });
  const byName = (a, b) => a.name.localeCompare(b.name);
  return {
    text: [...text.values()]
      .filter((m) => m.vision && m.params.includes("structured_outputs") && m.input !== null && !m.id.endsWith(":batch"))
      .map(pick)
      .sort(byName),
    image: [...image.values()].filter((m) => m.fromText && m.params.aspect_ratio).map(pick).sort(byName),
  };
}

// ---------------------------------------------------------------- textos
/** Lê o JSON da resposta, mesmo com cercas de código ou frases em volta. */
export function parseJson(text) {
  const raw = String(text || "");
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end < start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
}

/** Confere os campos obrigatórios e acerta os tipos: nem todo modelo segue o formato à risca. */
export function fitSchema(data, schema) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const out = {};
  for (const [key, def] of Object.entries(schema.properties)) {
    if (!(key in data)) return null;
    const value = data[key];
    if (def.type === "array") out[key] = (Array.isArray(value) ? value : value ? [value] : []).map((v) => String(v ?? "").trim());
    else out[key] = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  }
  return out;
}

/**
 * Pede ao modelo uma resposta no formato do schema. content: [{ text } | { image: base64 JPEG }].
 * Devolve { data, response, outcome }; data é null quando a resposta foi recusada, cortada ou inválida.
 */
export async function chatJson({ apiKey, model, system, content, schema, effort = "low", maxTokens = 16000 }) {
  const info = await modelInfo("text", model);
  const has = (param) => !info || info.params.includes(param);
  if (info && !info.vision && content.some((c) => c.image)) {
    throw new OpenRouterError(`O modelo ${model} não lê imagens. Escolha outro modelo de texto em Configurações.`, 400);
  }
  const body = {
    model,
    messages: [
      { role: "system", content: system },
      {
        role: "user",
        content: content.map((c) =>
          c.image ? { type: "image_url", image_url: { url: `data:image/jpeg;base64,${c.image}` } } : { type: "text", text: c.text }
        ),
      },
    ],
    // Só provedores que aceitam tudo o que foi pedido (senão o formato JSON pode ser ignorado)
    provider: { require_parameters: true },
  };
  const limit = info?.maxOutput ? Math.min(maxTokens, info.maxOutput) : maxTokens;
  if (has("max_tokens")) body.max_tokens = limit;
  else if (has("max_completion_tokens")) body.max_completion_tokens = limit;
  if (info?.params.includes("reasoning") && (!info.efforts || info.efforts.includes(effort))) body.reasoning = { effort };
  if (has("structured_outputs")) {
    body.response_format = { type: "json_schema", json_schema: { name: "resposta", strict: true, schema } };
  } else {
    body.messages[0].content += `\n\nResponda SOMENTE com um objeto JSON válido, sem texto em volta, seguindo este JSON Schema:\n${JSON.stringify(schema)}`;
  }

  const response = await request("/chat/completions", { apiKey, body, model, timeout: 280_000 });
  const choice = response.choices?.[0];
  if (choice?.error) throw toError(Number(choice.error.code) || 502, choice.error, model);
  const refused = choice?.finish_reason === "content_filter" || Boolean(choice?.message?.refusal);
  const outcome = refused ? "refusal" : choice?.finish_reason === "length" ? "truncated" : "ok";
  const data = outcome === "ok" ? fitSchema(parseJson(choice?.message?.content), schema) : null;
  return { data, response, outcome };
}

// ---------------------------------------------------------------- imagens
const ratio = (value) => {
  const [w, h] = String(value).split(":").map(Number);
  return w > 0 && h > 0 ? w / h : null;
};

const COMMON_RATIOS = ["1:1", "4:3", "3:4", "3:2", "2:3", "16:9", "9:16"];

/** A proporção aceita pelo modelo mais parecida com a pedida ("2:3" ou as medidas da imagem, "1080:1350"). */
export function closestRatio(wanted, accepted = COMMON_RATIOS) {
  if (accepted.includes(wanted)) return wanted;
  const target = Math.log(ratio(wanted));
  const options = accepted.filter(ratio);
  if (!options.length) return null;
  return options.reduce((best, v) => (Math.abs(Math.log(ratio(v)) - target) < Math.abs(Math.log(ratio(best)) - target) ? v : best));
}

/** Gera uma imagem. reference: Buffer JPEG usado como referência. Devolve { buffer, response }. */
export async function createImage({ apiKey, model, prompt, aspectRatio = "2:3", quality = null, reference = null }) {
  const info = await modelInfo("image", model);
  if (info && reference && !info.vision) {
    throw new OpenRouterError(`O modelo ${model} não aceita imagem de referência. Escolha outro modelo de imagem.`, 400);
  }
  const body = { model, prompt, n: 1 };
  const aspect = info && !info.params.aspect_ratio ? null : closestRatio(aspectRatio, info?.params.aspect_ratio.values);
  if (aspect) body.aspect_ratio = aspect;
  if (quality && info?.params.quality?.values?.includes(quality)) body.quality = quality;
  if (reference) body.input_references = [{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${reference.toString("base64")}` } }];

  const response = await request("/images", { apiKey, body, model, timeout: 240_000 });
  const item = response.data?.[0];
  if (item?.b64_json) return { buffer: Buffer.from(item.b64_json, "base64"), response };
  if (item?.url) {
    const img = await fetch(item.url, { signal: AbortSignal.timeout(60_000) }).catch(() => null);
    if (img?.ok) return { buffer: Buffer.from(await img.arrayBuffer()), response };
  }
  return { buffer: null, response };
}

/** Confere a chave sem gastar créditos. limitRemaining: null = chave sem limite próprio. */
export async function checkKey(apiKey) {
  const { data } = await request("/key", { apiKey, timeout: 20_000 });
  return { limitRemaining: data?.limit_remaining ?? null, usage: data?.usage ?? null };
}
