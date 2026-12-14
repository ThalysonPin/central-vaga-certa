import crypto from "node:crypto";
import { getSetting } from "../settings.js";

/**
 * Cliente da Shopee Affiliate Open API (GraphQL) do Brasil.
 * Credenciais: App ID e Senha gerados em affiliate.shopee.com.br → Open API (precisa de aprovação da Shopee).
 * Assinatura: SHA256(AppId + Timestamp + corpo JSON + Senha), em hexadecimal; o timestamp é em segundos.
 */
const API_URL = process.env.SHOPEE_API_URL || "https://open-api.affiliate.shopee.com.br/graphql";
const TIMEOUT_MS = 20_000;

export class ShopeeError extends Error {
  constructor(message, status = 502, code = null) {
    super(message);
    this.status = status;
    this.expose = true;
    this.code = code;
  }
}

// Códigos de erro documentados pela Shopee, traduzidos para mensagens que ajudam a resolver.
const ERRORS = {
  10010: "A Shopee não entendeu a consulta (erro de formato).",
  10020: "A Shopee recusou a autenticação. Confira o App ID e a Senha da API de afiliados.",
  10030: "Limite de consultas da Shopee atingido. Aguarde alguns minutos e tente de novo.",
  10031: "Sua conta de afiliado não tem acesso a esta consulta da API.",
  10032: "ID de afiliado inválido na Shopee.",
  10033: "Conta de afiliado congelada na Shopee.",
  10034: "Conta de afiliado bloqueada na Shopee.",
  10035: "Sua conta ainda não tem acesso à Open API. Solicite em affiliate.shopee.com.br → Open API.",
};

export function shopeeConfigured() {
  return Boolean(getSetting("shopee_app_id") && getSetting("shopee_secret"));
}

async function request(query) {
  const appId = String(getSetting("shopee_app_id") || "").trim();
  const secret = String(getSetting("shopee_secret") || "").trim();
  if (!appId || !secret) {
    throw new ShopeeError("Configure o App ID e a Senha da API de afiliados da Shopee em Achadinhos → Configuração.", 400);
  }
  // O corpo assinado precisa ser exatamente o mesmo enviado.
  const payload = JSON.stringify({ query });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto.createHash("sha256").update(`${appId}${timestamp}${payload}${secret}`).digest("hex");
  let res;
  try {
    res = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`,
      },
      body: payload,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new ShopeeError(err.name === "TimeoutError" ? "A Shopee demorou para responder. Tente de novo." : `Não foi possível falar com a Shopee: ${err.message}`);
  }
  const body = await res.json().catch(() => null);
  const error = body?.errors?.[0];
  if (error) {
    const code = Number(error.extensions?.code) || null;
    const message = ERRORS[code] || `Erro da Shopee: ${error.extensions?.message || error.message || "desconhecido"}`;
    throw new ShopeeError(message, code === 10030 ? 429 : 502, code);
  }
  if (!res.ok || !body?.data) throw new ShopeeError(`A Shopee respondeu com erro (HTTP ${res.status}).`);
  return body.data;
}

const gqlString = (value) => JSON.stringify(String(value ?? ""));

const OFFER_FIELDS = `itemId productName shopId shopName shopType priceMin priceMax priceDiscountRate
  commissionRate commission sales ratingStar imageUrl productLink offerLink periodStartTime periodEndTime`;

// Ordenações do productOfferV2
export const SORTS = {
  relevance: 1, // relevância
  sales: 2, // mais vendidos
  price_desc: 3,
  price_asc: 4,
  commission: 5, // maior comissão
};

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Normaliza um produto da Shopee para o formato usado no painel. */
export function normalizeOffer(node) {
  const price = num(node.priceMin) ?? num(node.price);
  const discount = Math.max(0, Math.round(num(node.priceDiscountRate) || 0));
  return {
    platform: "shopee",
    item_id: String(node.itemId),
    shop_id: String(node.shopId),
    product_name: String(node.productName || "").trim(),
    shop_name: node.shopName || null,
    price,
    price_max: num(node.priceMax),
    // A Shopee informa só o % de desconto: o preço "de" é estimado a partir dele.
    original_price: price && discount > 0 && discount < 100 ? Math.round((price / (1 - discount / 100)) * 100) / 100 : null,
    discount_rate: discount || null,
    commission_rate: num(node.commissionRate),
    commission: num(node.commission),
    sales: num(node.sales),
    rating: num(node.ratingStar),
    image_url: node.imageUrl || null,
    product_url: node.productLink || null,
    affiliate_url: node.offerLink || null,
    period_end: node.periodEndTime ? new Date(Number(node.periodEndTime) * 1000).toISOString() : null,
  };
}

export async function searchOffers({ keyword = "", sort = "relevance", page = 1, limit = 20 } = {}) {
  const args = [
    keyword ? `keyword: ${gqlString(keyword)}` : null,
    `sortType: ${SORTS[sort] || 1}`,
    `page: ${Math.max(1, Math.floor(page))}`,
    `limit: ${Math.min(50, Math.max(1, Math.floor(limit)))}`,
  ].filter(Boolean);
  const data = await request(`{ productOfferV2(${args.join(", ")}) { nodes { ${OFFER_FIELDS} } pageInfo { page limit hasNextPage } } }`);
  const result = data.productOfferV2 || {};
  return { items: (result.nodes || []).map(normalizeOffer), hasNextPage: Boolean(result.pageInfo?.hasNextPage) };
}

export async function getProduct({ itemId, shopId }) {
  const args = [`itemId: ${Number(itemId)}`, shopId ? `shopId: ${Number(shopId)}` : null, "limit: 1"].filter(Boolean);
  const data = await request(`{ productOfferV2(${args.join(", ")}) { nodes { ${OFFER_FIELDS} } } }`);
  const node = data.productOfferV2?.nodes?.[0];
  if (!node) throw new ShopeeError("Produto não encontrado no programa de afiliados da Shopee (pode estar sem comissão ou indisponível).", 404);
  return normalizeOffer(node);
}

/** Sub IDs: até 5, só letras e números (aparecem nos relatórios da Shopee para saber de onde veio a venda). */
export function cleanSubIds(list) {
  return list
    .map((s) => String(s || "").normalize("NFD").replace(/[^A-Za-z0-9]/g, "").slice(0, 40))
    .filter(Boolean)
    .slice(0, 5);
}

export async function shortLink(originUrl, subIds = []) {
  const ids = cleanSubIds(subIds);
  const data = await request(
    `mutation { generateShortLink(input: { originUrl: ${gqlString(originUrl)}, subIds: ${JSON.stringify(ids)} }) { shortLink } }`
  );
  const link = data.generateShortLink?.shortLink;
  if (!link) throw new ShopeeError("A Shopee não devolveu o link de afiliado.");
  return link;
}

// ------------------------------------------------------------------ links de produto
const SHOPEE_HOSTS = /(^|\.)(shopee\.com\.br|shope\.ee|shp\.ee)$/i;

/** Extrai shopId e itemId de um link de produto da Shopee (segue links curtos). */
export async function parseProductUrl(input) {
  let url;
  try {
    url = new URL(String(input || "").trim());
  } catch {
    throw new ShopeeError("Cole um link de produto da Shopee (ex.: https://shopee.com.br/...).", 400);
  }
  for (let hop = 0; hop < 5; hop++) {
    if (!/^https?:$/.test(url.protocol) || !SHOPEE_HOSTS.test(url.hostname)) {
      throw new ShopeeError("O link precisa ser da Shopee Brasil (shopee.com.br ou s.shopee.com.br).", 400);
    }
    const ids = idsFromUrl(url);
    if (ids) return { ...ids, url: `https://shopee.com.br/product/${ids.shopId}/${ids.itemId}` };
    // Link curto (s.shopee.com.br/xxxx): segue o redirecionamento sem baixar a página.
    let res;
    try {
      res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000), headers: { "User-Agent": "Mozilla/5.0" } });
    } catch {
      break;
    }
    const next = res.headers.get("location");
    if (!next) break;
    url = new URL(next, url);
  }
  throw new ShopeeError("Não encontrei o produto neste link. Abra o produto no app ou site da Shopee e copie o link dele.", 400);
}

function idsFromUrl(url) {
  const path = decodeURIComponent(url.pathname);
  let m = /-i\.(\d+)\.(\d+)/.exec(path) || /\/product\/(\d+)\/(\d+)/.exec(path);
  if (m) return { shopId: m[1], itemId: m[2] };
  // Alguns links de compartilhamento trazem os IDs na query string
  const shop = url.searchParams.get("shopid") || url.searchParams.get("shop_id");
  const item = url.searchParams.get("itemid") || url.searchParams.get("item_id");
  if (shop && item && /^\d+$/.test(shop) && /^\d+$/.test(item)) return { shopId: shop, itemId: item };
  m = /^\/(?:[^/]+\/)?(\d{5,})\/(\d{5,})\/?$/.exec(path); // shopee.com.br/loja/123/456
  return m ? { shopId: m[1], itemId: m[2] } : null;
}

/** Baixa a foto do produto (só do CDN da Shopee). */
export async function downloadProductImage(imageUrl) {
  let url;
  try {
    url = new URL(imageUrl);
  } catch {
    throw new ShopeeError("Imagem do produto inválida.", 400);
  }
  if (url.protocol !== "https:" || !/(^|\.)(susercontent\.com|shopee\.com\.br|shopeemobile\.com)$/i.test(url.hostname)) {
    // SHOPEE_API_URL só é definido em testes com uma API simulada, que serve as fotos localmente.
    if (!process.env.SHOPEE_API_URL) throw new ShopeeError("A imagem precisa vir da Shopee.", 400);
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!res?.ok) throw new ShopeeError("Não foi possível baixar a foto do produto.");
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > 15 * 1024 * 1024) throw new ShopeeError("A foto do produto é grande demais.");
  return buffer;
}
