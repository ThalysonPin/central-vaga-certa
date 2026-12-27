import { db, nowIso } from "./db.js";
import { readImageBuffer, deleteImageIfUnused } from "./services/images.js";

// Modelos de prompt do administrador.
// - image: prompt para gerar a arte com IA, com campos como {titulo} e {destaques}
//   preenchidos pela IA a partir do texto; pode ter uma arte de referência do estilo.
// - text: orientações de estrutura, tom e formatação para a IA escrever a descrição.

export const TYPES = ["image", "text"];
export const KINDS = ["job", "post"];
export const SIZES = { vertical: "1024x1536", square: "1024x1024", horizontal: "1536x1024" };
export const QUALITIES = ["medium", "high"];
export const ENGINES = ["openai", "openrouter", "svg"];
// Proporção (OpenRouter) e tela de desenho (arte em SVG) de cada formato
export const ASPECTS = { vertical: "2:3", square: "1:1", horizontal: "3:2" };
export const CANVAS = { vertical: [1080, 1620], square: [1080, 1080], horizontal: [1620, 1080] };
// "fornecedor/modelo", com variante opcional (":free") e "~" nos nomes que apontam para a versão mais nova
export const MODEL_ID = /^(?=.{3,100}$)~?[a-z0-9][\w.\-]*\/[\w.\-:]+$/i;
export const IMAGE_FIELDS = ["titulo", "empresa", "local", "salario", "destaques", "chamada", "etiqueta", "marca", "cena"];
const PROMPT_MAX = 4000;

export class TemplateError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}

export function listTemplates(type) {
  const rows = TYPES.includes(type)
    ? db.prepare("SELECT * FROM prompt_templates WHERE type = ? ORDER BY kind, is_default DESC, name COLLATE NOCASE").all(type)
    : db.prepare("SELECT * FROM prompt_templates ORDER BY type, kind, is_default DESC, name COLLATE NOCASE").all();
  return rows;
}

export function getTemplate(id) {
  return db.prepare("SELECT * FROM prompt_templates WHERE id = ?").get(Number(id)) || null;
}

export function defaultTemplate(type, kind) {
  return db.prepare("SELECT * FROM prompt_templates WHERE type = ? AND kind = ? AND is_default = 1").get(type, kind) || null;
}

function validate(body, current = null) {
  const type = current?.type ?? body.type;
  if (!TYPES.includes(type)) throw new TemplateError("Tipo de modelo inválido.");
  const kind = body.kind ?? current?.kind ?? "job";
  if (!KINDS.includes(kind)) throw new TemplateError("Escolha se o modelo é para vagas ou outros posts.");
  const name = String(body.name ?? current?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (!name) throw new TemplateError("Dê um nome ao modelo.");
  const prompt = String(body.prompt ?? current?.prompt ?? "").trim();
  if (prompt.length < 10) throw new TemplateError("Escreva o prompt do modelo (pelo menos 10 caracteres).");
  if (prompt.length > PROMPT_MAX) throw new TemplateError(`O prompt pode ter no máximo ${PROMPT_MAX} caracteres.`);
  const out = { type, kind, name, prompt, size: "vertical", quality: "medium", reference_image: null, engine: "openai", model: null };
  if (type === "image") {
    out.engine = body.engine ?? current?.engine ?? "openai";
    if (!ENGINES.includes(out.engine)) throw new TemplateError("Gerador de imagem inválido.");
    if (out.engine === "openrouter") {
      out.model = String(body.model === undefined ? current?.model ?? "" : body.model ?? "").trim() || null;
      if (out.model && !MODEL_ID.test(out.model)) {
        throw new TemplateError('Modelo da OpenRouter inválido. Use o ID completo, ex.: "google/gemini-2.5-flash-image".');
      }
    }
    out.size = body.size ?? current?.size ?? "vertical";
    if (!SIZES[out.size]) throw new TemplateError("Formato de imagem inválido.");
    out.quality = body.quality ?? current?.quality ?? "medium";
    if (!QUALITIES.includes(out.quality)) throw new TemplateError("Qualidade inválida.");
    out.reference_image = body.reference_image === undefined ? current?.reference_image ?? null : body.reference_image || null;
    if (out.reference_image && !readImageBuffer(out.reference_image)) throw new TemplateError("Imagem de referência não encontrada.");
  }
  return out;
}

export const saveTemplate = db.transaction((body, id = null) => {
  const current = id ? getTemplate(id) : null;
  if (id && !current) throw new TemplateError("Modelo não encontrado.", 404);
  const t = validate(body || {}, current);
  const makeDefault = body?.is_default === undefined ? Boolean(current?.is_default) : Boolean(body.is_default);
  if (makeDefault) {
    db.prepare("UPDATE prompt_templates SET is_default = 0 WHERE type = ? AND kind = ? AND id IS NOT ?").run(t.type, t.kind, id);
  }
  let savedId = id;
  if (current) {
    db.prepare(
      `UPDATE prompt_templates SET kind = @kind, name = @name, prompt = @prompt, size = @size, quality = @quality,
         reference_image = @reference_image, engine = @engine, model = @model, is_default = @is_default, updated_at = @now WHERE id = @id`
    ).run({ ...t, is_default: makeDefault ? 1 : 0, now: nowIso(), id });
    if (current.reference_image && current.reference_image !== t.reference_image) deleteImageIfUnused(db, current.reference_image);
  } else {
    savedId = Number(
      db
        .prepare(
          `INSERT INTO prompt_templates (type, kind, name, prompt, size, quality, reference_image, engine, model, is_default)
           VALUES (@type, @kind, @name, @prompt, @size, @quality, @reference_image, @engine, @model, @is_default)`
        )
        .run({ ...t, is_default: makeDefault ? 1 : 0 }).lastInsertRowid
    );
  }
  return getTemplate(savedId);
});

export function deleteTemplate(id) {
  const current = getTemplate(id);
  if (!current) throw new TemplateError("Modelo não encontrado.", 404);
  db.prepare("DELETE FROM prompt_templates WHERE id = ?").run(current.id);
  if (current.reference_image) deleteImageIfUnused(db, current.reference_image);
}

/**
 * Qual modelo usar numa geração: id explícito, "system" (comportamento padrão do painel)
 * ou nada (usa o modelo marcado como padrão, se houver).
 */
export function resolveTemplate(type, kind, choice) {
  if (choice === "system") return null;
  if (choice !== undefined && choice !== null && choice !== "") {
    const t = getTemplate(choice);
    if (!t || t.type !== type) throw new TemplateError("Modelo não encontrado. Ele pode ter sido excluído.", 404);
    return t;
  }
  return KINDS.includes(kind) ? defaultTemplate(type, kind) : null;
}

/** Monta o prompt final da imagem a partir do modelo e do conteúdo extraído do texto. */
export function fillImagePrompt(template, card, brandName) {
  const values = {
    titulo: card.headline || "",
    cargo: card.headline || "",
    empresa: card.company || "",
    local: card.location || "",
    salario: card.salary || "",
    destaques: (card.highlights || []).filter(Boolean).join(" • "),
    chamada: card.cta || "",
    etiqueta: card.label || "VAGA DE EMPREGO",
    marca: brandName || "",
    cena: card.illustration_prompt || "",
  };
  let used = false;
  let prompt = template.prompt.replace(/\{(\w+)\}/g, (all, key) => {
    const k = key.toLowerCase();
    if (!(k in values)) return all;
    used = true;
    return values[k];
  });
  if (!used) {
    // Modelo só com o estilo: acrescenta o conteúdo para a arte não sair sem as informações.
    const lines = [values.titulo, values.empresa, values.local, values.salario, ...(card.highlights || [])].filter(Boolean);
    prompt += `\n\nTexts to show on the image (Brazilian Portuguese, exactly as written): ${lines.map((l) => `"${l}"`).join(", ")}.` +
      (values.chamada ? ` Call to action: "${values.chamada}".` : "");
  }
  return (
    `${prompt}\n\nWrite every text in Brazilian Portuguese exactly as given, with correct spelling and accents. ` +
    `Do not invent phone numbers, e-mails, links, salaries or logos that were not provided.`
  );
}
