import Anthropic from "@anthropic-ai/sdk";
import { CLAUDE_MODEL } from "../config.js";
import { getSetting, aiProvider } from "../settings.js";
import { recordAnthropicUsage, recordOpenAIUsage, recordOpenRouterUsage } from "./usage.js";
import { chatJson, createImage, checkKey } from "./openrouter.js";
import sharp from "sharp";

export class AIError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

// OPENAI_BASE_URL permite apontar para um proxy compatível (ou um simulador nos testes).
const OPENAI_API = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");

/** A chave da OpenRouter, ou um erro claro se faltar. */
function openRouterKey() {
  const apiKey = getSetting("openrouter_api_key");
  if (!apiKey) throw new AIError("Configure a chave da OpenRouter em Configurações para usar a IA.", 400);
  return apiKey;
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
    content.push({ image: imageBase64 });
  }
  let prompt = "";
  if (text && text.trim()) prompt += `Texto/informações ${what}:\n"""\n${text.trim()}\n"""\n\n`;
  if (imageBase64) prompt += `A imagem acima é a divulgação original ${what}. Leia todas as informações dela.\n\n`;
  if (instructions && instructions.trim()) prompt += `Instruções adicionais do administrador: ${instructions.trim()}\n\n`;
  prompt += "Responda no formato JSON solicitado.";
  content.push({ text: prompt });
  return content;
}

/** Resposta em JSON do provedor escolhido em Configurações. content: [{ text } | { image: base64 }]. */
async function structuredCall(system, schema, input, meta, { content = null, effort = "low", maxTokens = 16000, model = null } = {}) {
  const parts = content || userContent(input);
  if (aiProvider() === "openrouter") {
    return openRouterCall(system, schema, parts, meta, { effort, maxTokens, model: model || getSetting("openrouter_text_model") });
  }
  return anthropicCall(system, schema, parts, meta, { effort, maxTokens });
}

const REFUSED = "A IA não pôde processar este conteúdo. Tente editar o texto ou a imagem.";
const TRUNCATED = "A resposta da IA ficou incompleta. Tente novamente.";

async function openRouterCall(system, schema, content, meta, { effort, maxTokens, model }) {
  const { data, response, outcome } = await chatJson({ apiKey: openRouterKey(), model, system, content, schema, effort, maxTokens });
  recordOpenRouterUsage(response, { ...meta, model: response.model || model, outcome });
  if (outcome === "refusal") throw new AIError(REFUSED, 422);
  if (outcome === "truncated") throw new AIError(TRUNCATED);
  if (!data) throw new AIError(`O modelo ${model} não respondeu no formato pedido. Tente de novo ou escolha outro em Configurações.`);
  return data;
}

async function anthropicCall(system, schema, content, meta, { effort, maxTokens }) {
  let response;
  try {
    const request = {
      model: CLAUDE_MODEL,
      max_tokens: maxTokens,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort, format: { type: "json_schema", schema } },
      system,
      messages: [
        {
          role: "user",
          content: content.map((c) =>
            c.image ? { type: "image", source: { type: "base64", media_type: "image/jpeg", data: c.image } } : { type: "text", text: c.text }
          ),
        },
      ],
    };
    // Respostas longas (ex.: o SVG da arte) vão por streaming para não estourar o tempo limite da requisição
    response = maxTokens > 16000
      ? await client().beta.messages.stream(request).finalMessage()
      : await client().beta.messages.create(request);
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
    throw new AIError(REFUSED, 422);
  }
  if (response.stop_reason === "max_tokens") {
    throw new AIError(TRUNCATED);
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
/** Acrescenta ao prompt de sistema as orientações de um modelo de descrição salvo pelo administrador. */
function withTemplate(system, template) {
  if (!template?.prompt) return system;
  return (
    `${system}\n\nMODELO DE DESCRIÇÃO DEFINIDO PELO ADMINISTRADOR — siga a estrutura, o tom, os emojis e a formatação abaixo. ` +
    `As regras acima continuam valendo: use somente informações presentes no material, sem inventar dados; ` +
    `se o modelo pedir algo que não foi informado, omita essa parte.\n"""\n${template.prompt}\n"""`
  );
}

function withText(data) {
  if (!String(data.text || "").trim()) throw new AIError("A IA não retornou o texto. Tente novamente.");
  return data;
}

export async function generatePostText({ imageBase64, text, instructions, kind = "job", adminId = null, template = null }) {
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
    const data = await structuredCall(withTemplate(GENERIC_SYSTEM, template), GENERIC_SCHEMA, { imageBase64, text, instructions, kind }, { operation: "post_text", adminId });
    return { ...withText(data), company: "", location: "" };
  }
  if (!imageBase64 && !hasText) {
    throw new AIError("Envie uma imagem ou um texto da vaga para a IA trabalhar.", 400);
  }
  return withText(await structuredCall(withTemplate(POST_SYSTEM, template), POST_SCHEMA, { imageBase64, text, instructions, kind }, { operation: "job_text", adminId }));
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

/** Gera uma ilustração da vaga ou do post, na OpenRouter ou na OpenAI. Retorna Buffer da imagem. */
export async function generateIllustration(card, brandName, { adminId = null } = {}) {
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

  if (aiProvider() === "openrouter") return generateOpenRouterImage(prompt, { quality: "medium", operation: "image", adminId });
  const apiKey = getSetting("openai_api_key");
  if (!apiKey) throw new AIError("Configure a chave da OpenAI em Configurações para usar este gerador.", 400);
  const res = await fetch(`${OPENAI_API}/images/generations`, {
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
 * Gera a arte seguindo um modelo de imagem salvo. Com arte de referência, usa a edição de imagens
 * (a IA segue o estilo da referência); sem ela, gera do zero. Retorna Buffer PNG.
 */
export async function generateTemplateImage(prompt, { size = "1024x1536", quality = "medium", reference = null, adminId = null } = {}) {
  const apiKey = getSetting("openai_api_key");
  if (!apiKey) throw new AIError("Os modelos de imagem usam a OpenAI. Configure a chave da OpenAI em Configurações.", 400);
  let res;
  if (reference) {
    const form = new FormData();
    form.append("model", "gpt-image-1");
    form.append("image", new Blob([reference], { type: "image/jpeg" }), "referencia.jpg");
    form.append(
      "prompt",
      `${REFERENCE_NOTE}\n\n${prompt}`
    );
    form.append("size", size);
    form.append("quality", quality);
    form.append("input_fidelity", "high");
    res = await fetch(`${OPENAI_API}/images/edits`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(240_000),
    });
  } else {
    res = await fetch(`${OPENAI_API}/images/generations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: "gpt-image-1", prompt, size, quality, n: 1 }),
      signal: AbortSignal.timeout(240_000),
    });
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new AIError(`OpenAI respondeu ${res.status}: ${data?.error?.message || res.statusText}`, res.status === 401 ? 400 : 502);
  }
  recordOpenAIUsage(data, { operation: "image_template", adminId });
  const b64 = data?.data?.[0]?.b64_json;
  if (!b64) throw new AIError("A OpenAI não retornou imagem.");
  return Buffer.from(b64, "base64");
}

/** Texto padrão que acompanha a arte de referência: seguir o estilo, nunca copiar os textos dela. */
const REFERENCE_NOTE =
  "Use the attached image only as the visual style reference (layout, colors, typography, decorative elements). " +
  "Replace all of its texts with the new content below and do not copy any of its original words, numbers, phones or logos.";

/**
 * Gera uma imagem na OpenRouter. Sem model, usa o das Configurações. Com arte de referência, a IA segue
 * o estilo dela (ou o que referenceNote pedir). Retorna Buffer da imagem.
 */
export async function generateOpenRouterImage(
  prompt,
  { model = null, aspectRatio = "2:3", quality = "medium", reference = null, referenceNote = REFERENCE_NOTE, operation = "image_openrouter", adminId = null } = {}
) {
  const apiKey = openRouterKey();
  const chosen = model || getSetting("openrouter_image_model");
  const fullPrompt = reference && referenceNote ? `${referenceNote}\n\n${prompt}` : prompt;
  const { buffer, response } = await createImage({ apiKey, model: chosen, prompt: fullPrompt, aspectRatio, quality, reference });
  recordOpenRouterUsage(response, { operation, model: chosen, adminId });
  if (!buffer) throw new AIError(`O modelo ${chosen} não retornou imagem. Tente de novo ou escolha outro.`);
  return buffer;
}

/** Testa a chave e o modelo de texto da OpenRouter com um pedido mínimo (custa uma fração de centavo). */
export async function testOpenRouter({ adminId = null } = {}) {
  const key = await checkKey(openRouterKey());
  const model = getSetting("openrouter_text_model");
  const schema = { type: "object", properties: { resposta: { type: "string" } }, required: ["resposta"], additionalProperties: false };
  await openRouterCall("Você testa uma conexão.", schema, [{ text: 'Responda com "ok" no campo resposta.' }], { operation: "test", adminId }, { effort: "low", maxTokens: 2000, model });
  return { model, limitRemaining: key.limitRemaining };
}

const SVG_SYSTEM = `Você é um designer gráfico que cria artes de divulgação em SVG para grupos de WhatsApp e Instagram no Brasil.
Você recebe o material de uma publicação e o MODELO do administrador (estilo e layout desejados) e devolve a arte completa em SVG.

Regras do conteúdo:
- Use SOMENTE informações presentes no material. Não invente salário, benefícios, telefones, e-mails, links ou nomes.
- Pouco texto e bem grande: título forte, 2 a 5 informações curtas e uma chamada para ação. Corte o que não couber.
- Português do Brasil correto, com acentos.

Regras técnicas do SVG (o servidor renderiza com librsvg; siga à risca):
- Um único elemento <svg> com xmlns="http://www.w3.org/2000/svg", os atributos width e height informados e viewBox="0 0 LARGURA ALTURA".
- Permitido: rect, circle, ellipse, line, polyline, polygon, path, g, text, tspan, linearGradient, radialGradient, defs, clipPath, mask, pattern, filter simples (feGaussianBlur, feDropShadow, feOffset).
- PROIBIDO: <image>, <foreignObject>, <script>, <style> com @import, fontes externas e qualquer href para URL externa.
- Fonte: font-family="Inter, 'DejaVu Sans', 'Liberation Sans', Arial, sans-serif". Use font-weight 400, 700 ou 800.
- O SVG não quebra linha sozinho: quebre o texto em várias linhas com <tspan x="..." dy="..."> ou vários <text>.
  Calcule a largura: cada caractere ocupa cerca de 0,58 × font-size (0,62 em negrito). Nenhum texto pode passar das margens (mínimo 64 px de cada lado) nem ficar sobreposto.
- Escape &, < e > no texto (&amp; &lt; &gt;).
- Ícones simples (check, pin de localização, maleta, relógio, cifrão) desenhados com path/circle são bem-vindos. Ilustrações com formas geométricas são permitidas; não tente desenhar fotos.
- Se houver uma arte de referência, imite o estilo dela (paleta, composição, tipografia, elementos decorativos), mas nunca copie os textos, números ou logos dela.

Devolva também headline: o título principal da arte (cargo ou assunto), no máximo 60 caracteres.`;

const SVG_SCHEMA = {
  type: "object",
  properties: { headline: { type: "string" }, svg: { type: "string" } },
  required: ["headline", "svg"],
  additionalProperties: false,
};

/** Remove do SVG tudo o que pode buscar conteúdo externo ou executar código. */
export function sanitizeSvg(svg) {
  let out = String(svg || "").trim().replace(/^```(?:svg|xml)?\s*/i, "").replace(/```$/, "").trim();
  const start = out.search(/<svg[\s>]/i);
  const end = out.toLowerCase().lastIndexOf("</svg>");
  if (start < 0 || end < 0) throw new AIError("A IA não devolveu um SVG válido. Tente gerar de novo.");
  out = out.slice(start, end + 6);
  out = out
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<image\b[^>]*\/>/gi, "")
    .replace(/<image\b[\s\S]*?<\/image>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, "")
    .replace(/@import[^;]*;?/gi, "")
    .replace(/url\(\s*['"]?(?!#)[^)]*\)/gi, "none")
    .replace(/\s(?:xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, "");
  return out;
}

/**
 * Arte desenhada pela IA em SVG seguindo um modelo de imagem, renderizada no servidor.
 * Os textos saem exatamente como escritos (sem erros de letra dos geradores de imagem).
 */
export async function generateSvgArt({ text, instructions, template, brandName, brandColor, kind = "job", width, height, reference = null, adminId = null }) {
  if (!(text && text.trim())) throw new AIError("Escreva o texto antes de gerar a imagem.", 400);
  const what = kind === "post" ? "do post" : "da vaga";
  const content = [];
  if (reference) {
    content.push({ image: reference.toString("base64") });
    content.push({ text: "A imagem acima é a ARTE DE REFERÊNCIA do estilo (não é o conteúdo da publicação)." });
  }
  let prompt = `Material ${what}:\n"""\n${text.trim()}\n"""\n\n`;
  prompt += `MODELO DO ADMINISTRADOR (estilo e layout):\n"""\n${template.prompt}\n"""\n\n`;
  prompt += `Tamanho da arte: width="${width}" height="${height}" (viewBox="0 0 ${width} ${height}").\n`;
  prompt += `Marca: "${brandName || ""}". Cor principal da marca: ${brandColor || "#1f4fd8"} (use se o modelo não definir outras cores).\n`;
  if (instructions && instructions.trim()) prompt += `Instruções adicionais do administrador: ${instructions.trim()}\n`;
  prompt += "\nOs campos entre chaves no modelo (ex.: {titulo}, {destaques}) indicam onde vai cada informação do material. Responda no formato JSON solicitado.";
  content.push({ text: prompt });

  const data = await structuredCall(SVG_SYSTEM, SVG_SCHEMA, null, { operation: "image_svg", adminId }, {
    content, effort: "medium", maxTokens: 32000, model: getSetting("openrouter_svg_model") || null,
  });
  const svg = sanitizeSvg(data.svg);
  try {
    const buffer = await sharp(Buffer.from(svg), { density: 72 })
      .resize(width, height, { fit: "contain", background: "#ffffff" })
      .flatten({ background: "#ffffff" })
      .png()
      .toBuffer();
    return { buffer, headline: data.headline || "" };
  } catch {
    throw new AIError("A arte gerada veio com um erro de desenho. Tente gerar de novo.", 502);
  }
}

const RESTORE_PROMPT =
  "Restore and upscale this job vacancy announcement image. Remove blur, noise and JPEG compression artifacts " +
  "and make all text crisp and sharp. Keep EXACTLY the same layout, colors, logos and every word, number, " +
  "phone, e-mail and link unchanged. Do not add, remove or translate any text.";

/**
 * Melhora a qualidade de uma imagem com IA (edição com alta fidelidade), na OpenRouter ou na OpenAI.
 * Pode alterar pequenos detalhes: o administrador deve conferir o texto antes de publicar.
 */
export async function restoreImage(buffer, { adminId = null } = {}) {
  if (aiProvider() === "openrouter") {
    const { width, height } = await sharp(buffer).metadata();
    return generateOpenRouterImage(RESTORE_PROMPT, {
      aspectRatio: `${width}:${height}`, quality: "high", reference: buffer, referenceNote: null, operation: "enhance", adminId,
    });
  }
  const apiKey = getSetting("openai_api_key");
  if (!apiKey) throw new AIError("Configure a chave da OpenAI em Configurações para usar este recurso.", 400);

  const form = new FormData();
  form.append("model", "gpt-image-1");
  form.append("image", new Blob([buffer], { type: "image/jpeg" }), "vaga.jpg");
  form.append("prompt", RESTORE_PROMPT);
  form.append("input_fidelity", "high");
  form.append("quality", "high");
  form.append("size", "auto");

  const res = await fetch(`${OPENAI_API}/images/edits`, {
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
