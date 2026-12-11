import { getSetting } from "../settings.js";

// Permite apontar para um servidor de testes; em produção é sempre a Graph API da Meta.
const GRAPH_URL = (process.env.INSTAGRAM_GRAPH_URL || "https://graph.facebook.com").replace(/\/+$/, "");

export class InstagramError extends Error {
  constructor(message, { code, status = 502 } = {}) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const MEDIA_FIELDS =
  "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp," +
  "children{id,media_type,media_url,thumbnail_url}";

function credentials() {
  const token = getSetting("meta_access_token");
  const igId = getSetting("ig_business_id");
  if (!token) throw new InstagramError("Configure o token de acesso da Meta na tela Instagram.", { status: 400 });
  return { token, igId, version: getSetting("graph_version") || "v27.0" };
}

/**
 * Chamada à Graph API. `publish: true` troca as mensagens de erro de permissão para o contexto
 * de publicação (que exige instagram_content_publish).
 */
export async function graph(path, params = {}, { method = "GET", publish = false } = {}) {
  const { token, version } = credentials();
  const url = new URL(`${GRAPH_URL}/${version}/${path}`);
  const all = { ...params, access_token: token };
  const init = { method, signal: AbortSignal.timeout(60_000) };
  if (method === "GET") {
    for (const [k, v] of Object.entries(all)) url.searchParams.set(k, v);
  } else {
    init.body = new URLSearchParams(all);
  }
  let res;
  try {
    res = await fetch(url, init);
  } catch (err) {
    throw new InstagramError(`Não foi possível conectar à Graph API: ${err.message}`);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data?.error) {
    const e = data?.error || {};
    let message = e.error_user_msg || e.message || `Graph API respondeu ${res.status}`;
    if (e.code === 190) message = "Token da Meta inválido ou expirado. Gere um novo token na tela Instagram.";
    else if (publish && (e.code === 10 || e.code === 200)) {
      message =
        "O token não tem permissão para publicar (erro #" + e.code + "). Gere um novo token incluindo " +
        "instagram_content_publish (além de instagram_basic, pages_show_list, pages_read_engagement e business_management).";
    } else if (publish && e.code === 9 && e.error_subcode === 2207042) {
      message = "Limite de publicações da Meta atingido para esta conta (máx. 100 por 24 horas).";
    } else if (publish && (e.error_subcode === 2207052 || /download|fetch|uri/i.test(e.error_user_msg || e.message || ""))) {
      message =
        "A Meta não conseguiu baixar a mídia. Confira se o \"Endereço público do sistema\" (tela Instagram) abre de fora " +
        `com https. Detalhe: ${e.error_user_msg || e.message || "sem detalhes"}`;
    } else if (e.code === 10 || e.code === 200) {
      message =
        "O token não tem todas as permissões necessárias (erro #" + e.code + "). Gere um novo token com instagram_basic, " +
        "instagram_manage_insights, pages_show_list, pages_read_engagement e business_management " +
        "(e ads_read se a Página estiver em um portfólio empresarial).";
    }
    else if (e.code === 4 || e.code === 17 || e.code === 32 || e.code === 613) {
      message = publish
        ? "Limite de chamadas da Meta atingido. Tente de novo em alguns minutos."
        : "Limite de chamadas da Meta atingido. A próxima sincronização tenta de novo.";
    } else if (!publish && (e.code === 110 || /business_discovery|username/i.test(e.message || ""))) {
      message = `Perfil não encontrado ou não é conta Comercial/Criador (${e.message || "sem detalhes"}).`;
    }
    throw new InstagramError(message, { code: e.code, status: 502 });
  }
  return data;
}

/** Lista as contas do Instagram (Comercial/Criador) ligadas às Páginas do token. */
export async function detectBusinessAccounts() {
  const data = await graph("me/accounts", {
    fields: "name,instagram_business_account{id,username,name,profile_picture_url}",
    limit: "100",
  });
  return (data?.data || [])
    .filter((p) => p.instagram_business_account)
    .map((p) => ({
      id: p.instagram_business_account.id,
      username: p.instagram_business_account.username,
      name: p.instagram_business_account.name || p.name,
      picture: p.instagram_business_account.profile_picture_url || null,
      page: p.name,
    }));
}

/** Busca as publicações recentes do feed de outro perfil Comercial/Criador. */
export async function fetchProfileMedia(username, limit = 25) {
  const { igId } = credentials();
  if (!igId) throw new InstagramError("Informe o ID da sua conta comercial do Instagram na tela Instagram.", { status: 400 });
  const clean = String(username).replace(/^@/, "").trim();
  const data = await graph(igId, {
    fields: `business_discovery.username(${clean}){username,name,media.limit(${limit}){${MEDIA_FIELDS}}}`,
  });
  const bd = data?.business_discovery;
  if (!bd) throw new InstagramError(`Perfil @${clean} não retornou dados.`);
  return { username: bd.username || clean, name: bd.name || null, media: bd.media?.data || [] };
}

/** Escolhe a melhor imagem de uma publicação (foto, capa do vídeo ou primeira foto do carrossel). */
export function pickImageUrl(media) {
  if (media.media_type === "IMAGE" && media.media_url) return media.media_url;
  if (media.media_type === "VIDEO") return media.thumbnail_url || null;
  if (media.media_type === "CAROUSEL_ALBUM") {
    const children = media.children?.data || [];
    const firstImage = children.find((c) => c.media_type === "IMAGE" && c.media_url);
    if (firstImage) return firstImage.media_url;
    const firstVideo = children.find((c) => c.thumbnail_url);
    if (firstVideo) return firstVideo.thumbnail_url;
    return media.media_url || null;
  }
  return media.media_url || media.thumbnail_url || null;
}

export async function downloadImage(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new InstagramError(`Falha ao baixar a imagem (${res.status}).`);
  const type = res.headers.get("content-type") || "";
  if (type && !type.startsWith("image/")) throw new InstagramError(`Conteúdo baixado não é imagem (${type}).`);
  return Buffer.from(await res.arrayBuffer());
}

/** Gera um título curto a partir da legenda (o administrador pode ajustar na revisão). */
export function titleFromCaption(caption, username) {
  const text = String(caption || "");
  const explicit = /\b(?:vaga|cargo|fun[cç][aã]o|oportunidade)\s*(?:de|para)?\s*[:\-–—]\s*([^\n]{3,80})/i.exec(text);
  // Primeira frase de cada linha (corta em "!", "?", "." ou "|")
  const candidates = [explicit?.[1], ...text.split("\n").map((l) => l.split(/[!?|]|\.\s/)[0])];
  for (const raw of candidates) {
    if (!raw) continue;
    const line = raw
      .replace(/[#@][\p{L}\p{N}_.]+/gu, "")
      .replace(/[*_~]/g, "")
      .replace(/[^\p{L}\p{N}\s\-–/&().,+]/gu, "")
      .replace(/\s+/g, " ")
      .trim();
    if (line.replace(/[^\p{L}]/gu, "").length >= 4) {
      return line.length > 80 ? `${line.slice(0, 77).replace(/\s+\S*$/, "")}…` : line;
    }
  }
  return `Vaga publicada por @${username}`;
}

/** Normaliza a legenda para detectar o mesmo texto repostado. */
export function normalizeCaption(caption) {
  return String(caption || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[#@][\w.]+/g, "")
    .replace(/[^a-z0-9]/g, "");
}
