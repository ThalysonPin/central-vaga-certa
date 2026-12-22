import { getSetting } from "../settings.js";
import { downloadPublicImage, loadPublicPage } from "./pageimage.js";

/**
 * Cliente da API de afiliados da Lomadee (docs.lomadee.com.br).
 * A chave é criada no painel da Lomadee, em Credenciais de API, com os escopos
 * products:read, brands:read, channels:read e shortener:write.
 * Limites: 60 consultas por minuto no geral e 10 por minuto na busca de produtos.
 */
const API_URL = (process.env.LOMADEE_API_URL || "https://api.lomadee.com.br").replace(/\/+$/, "");
const TIMEOUT_MS = 30_000;
const BRAND_CACHE_MS = 6 * 3600_000;

export class LomadeeError extends Error {
  constructor(message, status = 502, code = null) {
    super(message);
    this.status = status;
    this.expose = true;
    this.code = code;
  }
}

export const lomadeeConfigured = () => Boolean(getSetting("lomadee_api_key"));

async function request(path, { query = {}, body = null } = {}) {
  const key = String(getSetting("lomadee_api_key") || "").trim();
  if (!key) throw new LomadeeError("Configure a chave da API da Lomadee em Achadinhos → Configuração.", 400, "not_configured");
  const url = new URL(API_URL + path);
  for (const [k, v] of Object.entries(query)) if (v != null && v !== "") url.searchParams.set(k, v);
  let res;
  try {
    res = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: { "x-api-key": key, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new LomadeeError(err.name === "TimeoutError" ? "A Lomadee demorou para responder. Tente de novo." : `Não foi possível falar com a Lomadee: ${err.message}`);
  }
  const data = await res.json().catch(() => null);
  if (res.ok && data) return data;
  // 401/403 da Lomadee não podem virar 401 aqui: o painel entenderia como sessão expirada.
  if (res.status === 401) throw new LomadeeError("A Lomadee recusou a chave da API. Confira se ela foi copiada inteira e se não venceu.", 502, "unauthorized");
  if (res.status === 403) {
    throw new LomadeeError("A chave da Lomadee não tem permissão para isto. Crie a chave com acesso a produtos, marcas, canais e encurtador (leitura e criação).", 502, "forbidden");
  }
  if (res.status === 429) throw new LomadeeError("Limite de consultas da Lomadee atingido. Aguarde um minuto e tente de novo.", 429, "rate_limit");
  const detail = Array.isArray(data?.message) ? data.message.join("; ") : data?.message;
  throw new LomadeeError(`A Lomadee respondeu com erro${detail ? `: ${detail}` : ""} (HTTP ${res.status}).`, 502, data?.code || res.status);
}

// ------------------------------------------------------------------ produtos
const ENTITIES = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", bull: "•", deg: "°", reg: "®", trade: "™", ordm: "º", ordf: "ª", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
const ACCENTS = { acute: "\u0301", grave: "\u0300", circ: "\u0302", tilde: "\u0303", uml: "\u0308", cedil: "\u0327" };
export const decodeEntities = (s) =>
  String(s ?? "").replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
    if (hex || dec) {
      const code = hex ? parseInt(hex, 16) : Number(dec);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    }
    if (ENTITIES[name.toLowerCase()]) return ENTITIES[name.toLowerCase()];
    const accent = /^([a-z])(acute|grave|circ|tilde|uml|cedil)$/i.exec(name); // &ccedil; &atilde;…
    return accent ? (accent[1] + ACCENTS[accent[2].toLowerCase()]).normalize("NFC") : all;
  });

/** Frase toda em maiúsculas vira frase normal. */
const calmCaps = (s) => (/[a-zà-ÿ]/.test(s) || s.length < 30 ? s : s.charAt(0) + s.slice(1).toLowerCase());

const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
// Preço, frete, cupom e prazo mudam e não vêm da oferta: não entram na descrição do post.
const VOLATILE = /R\$|\d\s*%|\ufffd|\b(frete|cupom|descontos?|promo[cç](?:[aã]o|[oõ]es)|ofertas?|parcel\w*|pix|juros|envio|entregamos|retire|estoque|clique|garantia estendida|confira|aproveite|compre|veja mais)\b|https?:|www\.|@/i;

/**
 * Descrição curta a partir do HTML da loja: as primeiras frases completas que falam do produto,
 * sem títulos soltos, preços ou links. Devolve "" quando não há nada aproveitável.
 */
export function shortDescription(html, name = "", max = 220) {
  const blocks = decodeEntities(
    decodeEntities(html)
      .replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>|<\/?(p|div|li|ul|ol|h\d|tr|td|table|section)\b[^>]*>/gi, "\n")
      .replace(/<[^>]*>/g, " ")
  )
    .replace(/[*_~`]/g, "")
    .split(/\n+/)
    .map((b) => b.replace(/\s+/g, " ").replace(/\s+([,.;:!?)])/g, "$1").trim().replace(/^[-–•·▪●✓✔]+\s*/, "").replace(/^(descri[cç][aã]o( do produto)?|sobre o produto)\s*[:\-–]?\s*/i, ""));
  let out = "";
  for (const block of blocks) {
    for (const raw of block.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý0-9"“])/)) {
      const s = calmCaps(raw.trim());
      if (s.length < 30 || VOLATILE.test(s) || plain(s) === plain(name)) continue;
      if (!/[.!?…]$/.test(s) && s.split(" ").length < 8) continue; // título ou item de ficha técnica
      if (!out && s.length > max) {
        const cut = s.slice(0, max);
        return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,;:\-–(]+$/, "")}…`;
      }
      if (out && out.length + s.length + 1 > max) return out;
      out = out ? `${out} ${s}` : s;
      if (!/[.!?…]$/.test(out)) out += ".";
      if (out.length >= max * 0.6) return out;
    }
  }
  return out;
}

const money = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
};
const MAX_DISCOUNT = 85; // acima disso o "preço de" da loja não é confiável
function withDiscount(price, list) {
  const rate = price && list > price ? Math.round((1 - price / list) * 100) : 0;
  return rate > 0 && rate <= MAX_DISCOUNT ? { original_price: list, discount_rate: rate } : { original_price: null, discount_rate: null };
}
const https = (u) => (/^https?:\/\/\S+$/i.test(String(u || "")) ? String(u).replace(/^http:/i, "https:") : null);

/** Normaliza um produto da Lomadee para o formato das ofertas do painel. A documentação fala em centavos, mas a API responde em reais. */
// Livros têm ISBN no código de barras (978/979).
const isBook = (node) =>
  [...(node.metadata || []).filter((m) => m.key === "ean").map((m) => m.value), ...(node.options || []).map((o) => o.ean)].some((ean) => /^97[89]\d{10}$/.test(String(ean ?? "")));

export function normalizeProduct(node) {
  // Entre as variações disponíveis (cor, tamanho, vendedor), vale a de menor preço.
  const best = (node.options || [])
    .filter((o) => o.available !== false)
    .flatMap((o) => (o.pricing || []).map((p) => ({ option: o, price: money(p.price), list: money(p.listPrice) })))
    .filter((p) => p.price)
    .sort((a, b) => a.price - b.price)[0];
  const price = best?.price ?? null;
  const name = decodeEntities(node.name).replace(/\s+/g, " ").trim();
  return {
    platform: "lomadee",
    item_id: String(node.id),
    shop_id: String(node.organizationId),
    product_name: name,
    description: shortDescription(node.description, name) || null,
    price,
    ...withDiscount(price, best?.list),
    image_url: https(best?.option.images?.[0]?.url) || https(node.images?.[0]?.url),
    product_url: https(node.url),
    is_book: isBook(node),
    available: node.available !== false && Boolean(price),
  };
}

export async function searchProducts({ search = "", organizationIds = [], maxPrice = null, page = 1, limit = 100 } = {}) {
  const data = await request("/affiliate/products", {
    query: {
      search,
      page,
      limit,
      isAvailable: true,
      organizationIds: organizationIds.join(","),
      price: maxPrice ? `1:${Math.round(maxPrice * 100)}` : null,
    },
  });
  const list = Array.isArray(data.data) ? data.data : [];
  return { items: list.map(normalizeProduct), hasNextPage: list.length >= limit };
}

/** A API não consulta um produto pelo ID: busca pelo nome, na mesma loja, e confere o ID. */
export async function getLomadeeProduct({ itemId, shopId, name }) {
  const { items } = await searchProducts({ search: name, organizationIds: [shopId], limit: 50 });
  const listed = items.find((p) => p.item_id === String(itemId));
  const found = listed?.available ? await checkStorePage(listed) : null;
  if (!found) throw new LomadeeError("Não encontrei este produto disponível na Lomadee. Confira na loja antes de publicar.", 404);
  return found;
}

// ------------------------------------------------------------------ página da loja
/** Dados do produto que a própria página publica (JSON-LD schema.org): preço, estoque e descrição. */
export function storePageData(html) {
  let product = null;
  const visit = (node, depth = 0) => {
    if (product || !node || typeof node !== "object" || depth > 6) return;
    if (Array.isArray(node)) return node.forEach((n) => visit(n, depth + 1));
    const types = [].concat(node["@type"] || []);
    if (types.includes("Product") || types.includes("ProductGroup")) {
      product = node;
      return;
    }
    for (const key of ["@graph", "mainEntity", "mainEntityOfPage"]) visit(node[key], depth + 1);
  };
  for (const [, json] of String(html).matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      visit(JSON.parse(json.replace(/[\u0000-\u001f]+/g, " ")));
    } catch {
      /* JSON-LD inválido: ignorado */
    }
  }
  const offers = [];
  const collect = (o) => {
    for (const offer of [].concat(o || [])) {
      if (!offer || typeof offer !== "object") continue;
      if (offer.offers && !offer.lowPrice) collect(offer.offers);
      else offers.push({ price: money(offer.lowPrice ?? offer.price ?? offer.priceSpecification?.price), out: /OutOfStock|SoldOut|Discontinued/i.test(String(offer.availability || "")) });
    }
  };
  collect(product?.offers);
  if (!offers.length) for (const variant of [].concat(product?.hasVariant || [])) collect(variant?.offers);
  const inStock = offers.filter((o) => !o.out && o.price);
  const meta = [...String(html).matchAll(/<meta\b[^>]*>/gi)]
    .map(([tag]) => (/(?:name|property)\s*=\s*["'](?:og:)?description["']/i.test(tag) ? /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag) : null))
    .find(Boolean);
  return {
    price: inStock.length ? Math.min(...inStock.map((o) => o.price)) : null,
    soldOut: offers.length > 0 && offers.every((o) => o.out),
    descriptions: [typeof product?.description === "string" ? product.description : "", meta?.[1] ?? meta?.[2] ?? ""].filter(Boolean),
  };
}

/**
 * Confere o produto na página da loja, que é o que a pessoa vai ver ao clicar: o preço de lá vale
 * mais que o da API (às vezes desatualizado). Devolve null se a página não existe mais ou se o
 * produto esgotou. Se a loja não responder a este tipo de acesso, ficam os dados da API.
 */
export async function checkStorePage(product) {
  if (process.env.LOMADEE_API_URL && !process.env.LOMADEE_CHECK_PAGES) return product; // testes com a API simulada
  const page = await loadPublicPage(product.product_url);
  if (!page) return product;
  const { pathname } = new URL(page.url);
  if (page.status === 404 || page.status === 410 || (page.status === 200 && pathname === "/")) return null;
  if (!page.html) return product;
  const data = storePageData(page.html);
  if (data.soldOut) return null;
  const price = data.price ?? product.price;
  const description = product.description || data.descriptions.map((d) => shortDescription(d, product.product_name)).find(Boolean) || null;
  return { ...product, price, ...withDiscount(price, product.original_price || product.price), description };
}

// ------------------------------------------------------------------ lojas e canais
const brandCache = new Map();

const normalizeBrand = (b) => ({
  id: String(b.id),
  name: String(b.name || "").trim() || null,
  commission_rate: Number(b.commission?.value) > 0 ? Number(b.commission.value) / 100 : null,
});

export async function getBrand(id) {
  const hit = brandCache.get(id);
  if (hit && hit.until > Date.now()) return hit.brand;
  const data = await request(`/affiliate/brands/${encodeURIComponent(id)}`);
  const brand = normalizeBrand(data.data || data);
  brandCache.set(id, { brand, until: Date.now() + BRAND_CACHE_MS });
  return brand;
}

export async function findBrands(name) {
  const data = await request("/affiliate/brands", { query: { search: name, limit: 20 } });
  return (data.data || []).map(normalizeBrand);
}

export async function listChannels() {
  const data = await request("/affiliate/channels");
  return (data.data || []).map((c) => ({ id: String(c.id), name: String(c.name || "Canal"), active: c.active !== false }));
}

// ------------------------------------------------------------------ link de afiliado
/** Identificador do clique (mdasc): volta nos pedidos da Lomadee e mostra de onde veio a venda. */
export const cleanSubId = (parts) =>
  parts.map((s) => String(s || "").normalize("NFD").replace(/[^A-Za-z0-9]/g, "")).filter(Boolean).join("-").slice(0, 80);

/**
 * Link curto de afiliado para a página do produto. A Lomadee devolve um por canal: usa o canal
 * escolhido na configuração ou o primeiro liberado pela loja.
 */
export async function lomadeeLink(organizationId, url, subId = "") {
  const list = await request("/affiliate/shortener/url", {
    body: { organizationId, type: "Custom", url, ...(subId ? { mdasc: subId } : {}) },
  });
  const channels = Array.isArray(list) ? list : list.data || [];
  const wanted = getSetting("lomadee_channel_id");
  const channel = wanted ? channels.find((c) => c.id === wanted) : channels.find((c) => c.shortUrls?.length);
  const link = https(channel?.shortUrls?.[0]);
  if (!link) throw new LomadeeError("A loja não liberou o link para o seu canal na Lomadee.", 409, "channel_blocked");
  return link;
}

/** Foto do produto, vinda do site da loja (nunca de endereços internos do servidor). */
export async function downloadLomadeeImage(imageUrl) {
  const buffer = process.env.LOMADEE_API_URL // só em testes, com a API simulada servindo as fotos localmente
    ? await fetch(imageUrl.replace(/^https:\/\/(127\.0\.0\.1|localhost)/, "http://$1")).then(async (r) => (r.ok ? Buffer.from(await r.arrayBuffer()) : null), () => null)
    : await downloadPublicImage(imageUrl);
  if (!buffer) throw new LomadeeError("Não foi possível baixar a foto do produto.");
  return buffer;
}
