import Anthropic from "@anthropic-ai/sdk";
import { CLAUDE_MODEL } from "../config.js";
import { getSetting } from "../settings.js";
import { recordAnthropicUsage, recordOpenAIUsage } from "./usage.js";

export class AIError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

function client() {
  const apiKey = getSetting("anthropic_api_key");
  // Sem chave no painel/ambiente, o SDK tenta as credenciais padrão (ANTHROPIC_API_KEY, perfil `ant`).
  return apiKey ? new Anthropic({ apiKey }) : new Anthropic();
}

const POST_SYSTEM = `Você é o redator da "Central Vaga Certa", um grupo de WhatsApp que divulga vagas de emprego no Brasil.
Sua tarefa é transformar as informações de uma vaga (imagem e/ou texto) em uma publicação clara, atraente e fácil de ler no WhatsApp.

Regras obrigatórias:
- Escreva em português do Brasil.
- Use SOMENTE informações presentes no material recebido. Nunca invente salário, benefícios, requisitos, endereço, contato ou empresa.
- Se uma informação não existir, simplesmente omita a seção correspondente.
- Copie contatos (e-mail, telefone, link, código da vaga) exatamente como aparecem.
- Use a formatação do WhatsApp: *negrito* com um asterisco de cada lado, _itálico_ com sublinhado. Não use Markdown (#, **, listas com "-").
- Use emojis com moderação, um por linha de título de seção.
- Tamanho ideal: até 900 caracteres. Seja direto.

Modelo sugerido (adapte e omita o que não existir):
💼 *VAGA: <CARGO>*

🏢 *Empresa:* <empresa>
📍 *Local:* <cidade/bairro/remoto>
💰 *Salário:* <valor>
🕒 *Jornada:* <horário/escala>

📋 *Requisitos:*
• <item>

🎁 *Benefícios:*
• <item>

📩 *Como se candidatar:*
<instruções e contato>`;

const POST_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Nome do cargo, curto (ex.: Auxiliar Administrativo)" },
    company: { type: "string", description: "Nome da empresa, ou string vazia se não informado" },
    location: { type: "string", description: "Cidade/UF ou 'Remoto', ou string vazia se não informado" },
    text: { type: "string", description: "Publicação completa formatada para WhatsApp" },
  },
  required: ["title", "company", "location", "text"],
  additionalProperties: false,
};

const GENERIC_SYSTEM = `Você é o redator da "Central Vaga Certa", um grupo de WhatsApp que divulga vagas de emprego no Brasil.
Agora você vai escrever um post que NÃO é uma vaga: avisos para os membros, dicas de carreira e currículo,
divulgação de cursos, eventos, parceiros ou do próprio grupo/site.

Regras obrigatórias:
- Escreva em português do Brasil, com tom próximo e positivo.
- Use as informações do material recebido (imagem, texto e instruções). Não invente datas, preços, links ou contatos.
- Copie links, telefones e e-mails exatamente como aparecem.
- Use a formatação do WhatsApp: *negrito* com um asterisco de cada lado, _itálico_ com sublinhado. Não use Markdown (#, **, listas com "-").
- Comece com uma linha de título curta em *negrito* com um emoji. Emojis com moderação.
- Tamanho ideal: até 700 caracteres. Termine com uma chamada para ação quando fizer sentido.`;

const OFFER_SYSTEM = `Você é o redator de grupos de WhatsApp de achadinhos e promoções no Brasil.
Escreva a divulgação de UM produto com link de afiliado, a partir dos dados recebidos.

Regras obrigatórias:
- Português do Brasil, tom animado e direto, sem exageros nem promessas que os dados não sustentam.
- Use SOMENTE os dados recebidos. Nunca invente preço, desconto, frete grátis, cupom, prazo ou estoque.
- Copie o preço e o link EXATAMENTE como recebidos. O link precisa aparecer uma única vez, sozinho na linha.
- Formatação do WhatsApp: *negrito* com um asterisco de cada lado, _itálico_ com sublinhado. Sem Markdown (#, **, listas com "-").
- Comece com uma linha curta em *negrito* com um emoji, destacando o produto ou a oferta.
- Até 500 caracteres. Termine com o link de compra.`;

const GENERIC_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Título interno curto do post (ex.: Dica de currículo)" },
    text: { type: "string", description: "Post completo formatado para WhatsApp" },
  },
  required: ["title", "text"],
  additionalProperties: false,
};

const CARD_SYSTEM = `Você cria o conteúdo de uma arte de divulgação de vaga de emprego para a "Central Vaga Certa".
A arte é um card vertical com pouco texto. Extraia do material SOMENTE informações presentes, sem inventar nada.
- headline: nome do cargo, no máximo 40 caracteres.
- company: empresa (ou vazio se não informado).
- location: cidade/UF ou "Remoto" (ou vazio).
- salary: salário/faixa se informado (ou vazio).
- highlights: de 2 a 4 destaques curtos (máx. 38 caracteres cada) — requisitos, benefícios, jornada, modalidade.
- cta: chamada curta para ação, máx. 40 caracteres (ex.: "Envie seu currículo!").
- illustration_prompt: descrição em inglês de uma ilustração/cena profissional relacionada à área da vaga, sem texto escrito (usada apenas por geradores de imagem).`;

const CARD_POST_SYSTEM = `Você cria o conteúdo de uma arte de divulgação para a "Central Vaga Certa" (grupo de vagas de emprego).
Esta arte NÃO é uma vaga: é um aviso, dica, divulgação de curso/evento/parceiro ou do próprio grupo.
A arte é um card vertical com pouco texto. Use SOMENTE informações presentes no material, sem inventar nada.
- label: etiqueta curta em maiúsculas, máx. 18 caracteres (ex.: "AVISO", "DICA DE CARREIRA", "NOVIDADE", "CURSO GRÁTIS").
- headline: título principal, no máximo 40 caracteres.
- subtitle: complemento curto (máx. 40 caracteres) ou vazio.
- highlights: de 0 a 4 destaques curtos (máx. 38 caracteres cada).
- cta: chamada curta para ação, máx. 40 caracteres.
- illustration_prompt: descrição em inglês de uma ilustração relacionada ao tema, sem texto escrito.`;

const CARD_POST_SCHEMA = {
  type: "object",
  properties: {
    label: { type: "string" },
    headline: { type: "string" },
    subtitle: { type: "string" },
    highlights: { type: "array", items: { type: "string" } },
    cta: { type: "string" },
    illustration_prompt: { type: "string" },
  },
  required: ["label", "headline", "subtitle", "highlights", "cta", "illustration_prompt"],
  additionalProperties: false,
};

const CARD_SCHEMA = {
  type: "object",
  properties: {
    headline: { type: "string" },
    company: { type: "string" },
    location: { type: "string" },
    salary: { type: "string" },
    highlights: { type: "array", items: { type: "string" } },
    cta: { type: "string" },
    illustration_prompt: { type: "string" },
  },
  required: ["headline", "company", "location", "salary", "highlights", "cta", "illustration_prompt"],
  additionalProperties: false,
};

function userContent({ imageBase64, text, instructions, kind = "job" }) {
  const what = kind === "post" ? "do post" : kind === "offer" ? "da oferta" : "da vaga";
  const content = [];
  if (imageBase64) {
    content.push({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: imageBase64 },
    });
  }
  let prompt = "";
  if (text && text.trim()) prompt += `Texto/informações ${what}:\n"""\n${text.trim()}\n"""\n\n`;
  if (imageBase64) prompt += `A imagem acima é a divulgação original ${what}. Leia todas as informações dela.\n\n`;
  if (instructions && instructions.trim()) prompt += `Instruções adicionais do administrador: ${instructions.trim()}\n\n`;
  prompt += "Responda no formato JSON solicitado.";
  content.push({ type: "text", text: prompt });
  return content;
}

async function structuredCall(system, schema, input, meta) {
  let response;
  try {
    response = await client().beta.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      system,
      messages: [{ role: "user", content: userContent(input) }],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      throw new AIError("Chave da Anthropic inválida. Verifique em Configurações.", 400);
    }
    if (err instanceof Anthropic.RateLimitError) {
      throw new AIError("Limite de uso da IA atingido. Tente novamente em instantes.", 429);
    }
    if (err instanceof Anthropic.BadRequestError) {
      throw new AIError(`A IA recusou a requisição: ${err.message}`, 400);
    }
    if (err instanceof Anthropic.APIError) {
      throw new AIError(`Erro na IA (${err.status ?? "rede"}): ${err.message}`);
    }
    if (err?.message?.includes("API key") || err?.message?.includes("authentication")) {
      throw new AIError("Configure a chave da Anthropic (Claude) em Configurações para usar a IA.", 400);
    }
    throw err;
  }

  const outcome = response.stop_reason === "refusal" ? "refusal" : response.stop_reason === "max_tokens" ? "truncated" : "ok";
  recordAnthropicUsage(response, { ...meta, outcome });

  if (response.stop_reason === "refusal") {
    throw new AIError("A IA não pôde processar este conteúdo. Tente editar o texto ou a imagem.", 422);
  }
  if (response.stop_reason === "max_tokens") {
    throw new AIError("A resposta da IA ficou incompleta. Tente novamente.");
  }
  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock) throw new AIError("A IA não retornou conteúdo.");
  try {
    return JSON.parse(textBlock.text);
  } catch {
    throw new AIError("Não foi possível interpretar a resposta da IA.");
  }
}

/**
 * Gera (ou reescreve) o texto da publicação a partir da imagem e/ou texto.
 * kind "job" = vaga de emprego; "post" = aviso, dica ou divulgação (aceita só as instruções).
 */
export async function generatePostText({ imageBase64, text, instructions, kind = "job", adminId = null }) {
  const hasText = Boolean(text && text.trim());
  if (kind === "offer") {
    if (!hasText) throw new AIError("A oferta precisa ter o texto com os dados do produto e o link.", 400);
    const data = await structuredCall(OFFER_SYSTEM, GENERIC_SCHEMA, { text, instructions, kind }, { operation: "offer_text", adminId });
    // Garantia: o link de afiliado nunca pode sumir nem mudar na reescrita.
    let out = String(data.text || "").trim();
    const links = (value) => new Set(String(value).match(/https?:\/\/[^\s*_~)]+/g) || []);
    const kept = links(out);
    for (const link of links(text)) {
      if (!kept.has(link)) out = `${out}\n\n🛒 ${link}`;
    }
    return { text: out, company: "", location: "" };
  }
  if (kind === "post") {
    if (!imageBase64 && !hasText && !(instructions && instructions.trim())) {
      throw new AIError("Envie uma imagem, escreva um texto ou descreva o post nas instruções.", 400);
    }
    const data = await structuredCall(GENERIC_SYSTEM, GENERIC_SCHEMA, { imageBase64, text, instructions, kind }, { operation: "post_text", adminId });
    return { ...data, company: "", location: "" };
  }
  if (!imageBase64 && !hasText) {
    throw new AIError("Envie uma imagem ou um texto da vaga para a IA trabalhar.", 400);
  }
  return structuredCall(POST_SYSTEM, POST_SCHEMA, { imageBase64, text, instructions, kind }, { operation: "job_text", adminId });
}

/** Extrai o conteúdo resumido para montar a arte da vaga (ou do post). */
export async function generateCardContent({ text, instructions, kind = "job", adminId = null }) {
  if (!(text && text.trim())) throw new AIError("Escreva o texto antes de gerar a imagem.", 400);
  if (kind === "post") {
    const data = await structuredCall(CARD_POST_SYSTEM, CARD_POST_SCHEMA, { text, instructions, kind }, { operation: "card_post", adminId });
    return {
      label: data.label,
      headline: data.headline,
      company: data.subtitle,
      location: "",
      salary: "",
      highlights: (data.highlights || []).filter(Boolean).slice(0, 4),
      cta: data.cta,
      illustration_prompt: data.illustration_prompt,
    };
  }
  const data = await structuredCall(CARD_SYSTEM, CARD_SCHEMA, { text, instructions, kind }, { operation: "card", adminId });
  data.highlights = (data.highlights || []).filter(Boolean).slice(0, 4);
  return data;
}

/** Gera uma ilustração com a API de imagens da OpenAI (opcional). Retorna Buffer PNG. */
export async function generateOpenAIImage(card, brandName, { adminId = null } = {}) {
  const apiKey = getSetting("openai_api_key");
  if (!apiKey) throw new AIError("Configure a chave da OpenAI em Configurações para usar este gerador.", 400);

  const lines = [card.headline, card.company, card.location, card.salary, ...card.highlights]
    .filter(Boolean)
    .map((l) => `"${l}"`)
    .join(", ");
  const label = card.label || "VAGA DE EMPREGO";
  const kindText = card.label ? "announcement poster" : "job-vacancy announcement poster";
  const prompt = `Vertical ${kindText} for a Brazilian WhatsApp group called "${brandName}". ` +
    `Modern, clean, professional flat design, high contrast, large readable typography in Brazilian Portuguese. ` +
    `Top label "${label}". Main title: "${card.headline}". Also show exactly these texts: ${lines}. ` +
    `Call to action at the bottom: "${card.cta}". Background scene: ${card.illustration_prompt}. ` +
    `Do not add any other text, phone numbers, emails or logos.`;

  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: "gpt-image-1", prompt, size: "1024x1536", quality: "medium", n: 1 }),
    signal: AbortSignal.timeout(180_000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new AIError(`OpenAI respondeu ${res.status}: ${data?.error?.message || res.statusText}`, res.status === 401 ? 400 : 502);
  }
  recordOpenAIUsage(data, { operation: "image", adminId });
  const b64 = data?.data?.[0]?.b64_json;
  if (!b64) throw new AIError("A OpenAI não retornou imagem.");
  return Buffer.from(b64, "base64");
}

/**
 * Melhora a qualidade de uma imagem com a OpenAI (edição com alta fidelidade).
 * Pode alterar pequenos detalhes: o administrador deve conferir o texto antes de publicar.
 */
export async function enhanceOpenAIImage(buffer, { adminId = null } = {}) {
  const apiKey = getSetting("openai_api_key");
  if (!apiKey) throw new AIError("Configure a chave da OpenAI em Configurações para usar este recurso.", 400);

  const form = new FormData();
  form.append("model", "gpt-image-1");
  form.append("image", new Blob([buffer], { type: "image/jpeg" }), "vaga.jpg");
  form.append(
    "prompt",
    "Restore and upscale this job vacancy announcement image. Remove blur, noise and JPEG compression artifacts " +
      "and make all text crisp and sharp. Keep EXACTLY the same layout, colors, logos and every word, number, " +
      "phone, e-mail and link unchanged. Do not add, remove or translate any text."
  );
  form.append("input_fidelity", "high");
  form.append("quality", "high");
  form.append("size", "auto");

  const res = await fetch("https://api.openai.com/v1/images/edits", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(240_000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new AIError(`OpenAI respondeu ${res.status}: ${data?.error?.message || res.statusText}`, res.status === 401 ? 400 : 502);
  }
  recordOpenAIUsage(data, { operation: "enhance", adminId });
  const b64 = data?.data?.[0]?.b64_json;
  if (!b64) throw new AIError("A OpenAI não retornou imagem.");
  return Buffer.from(b64, "base64");
}
