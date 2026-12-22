import { db, nowIso } from "./db.js";
import { getSetting } from "./settings.js";
import { shopeeConfigured, shortLink, getProduct, downloadProductImage, ShopeeError } from "./services/shopee.js";
import { lomadeeConfigured, lomadeeLink, getLomadeeProduct, downloadLomadeeImage, cleanSubId } from "./services/lomadee.js";
import { saveImage, readImageBuffer } from "./services/images.js";
import { renderOfferCard } from "./services/card.js";

const money = (v) =>
  v == null || v === "" ? "" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function compactCount(n) {
  n = Number(n) || 0;
  if (n >= 10_000) return `${Math.floor(n / 1000).toLocaleString("pt-BR")} mil`;
  if (n >= 1000) return `${(Math.floor(n / 100) / 10).toLocaleString("pt-BR")} mil`;
  return String(n);
}

/** Nomes de produto da Shopee costumam ser longos: corta numa palavra inteira. */
export function shortTitle(name, max = 80) {
  const s = String(name || "").replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  let out = cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6)).replace(/[\s,;:\-–|/]+$/, "");
  // Não termina em palavra de ligação ("Fone com…", "Kit de…")
  for (let i = 0; i < 3; i++) out = out.replace(/\s+(com|de|da|do|das|dos|e|para|pra|sem|em|na|no|a|o|ou|até)$/i, "");
  return `${out}…`;
}

export const TEMPLATE_KEYS = ["titulo", "preco", "preco_original", "desconto", "link", "loja", "avaliacao", "vendidos", "descricao"];

export function offerValues(offer) {
  return {
    titulo: shortTitle(offer.product_name, 90),
    preco: money(offer.price),
    preco_original: offer.original_price && offer.price && offer.original_price > offer.price ? money(offer.original_price) : "",
    desconto: offer.discount_rate ? String(offer.discount_rate) : "",
    link: offer.affiliate_url || "",
    loja: offer.shop_name || "",
    avaliacao: offer.rating ? Number(offer.rating).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "",
    vendidos: offer.sales ? compactCount(offer.sales) : "",
    descricao: offer.description || "",
  };
}

/**
 * Monta o texto da oferta a partir do modelo. Linhas com um campo vazio (ex.: sem desconto)
 * somem inteiras, para não sobrar "🏷️ % OFF". O link entra no fim se o modelo não tiver {link}.
 */
export function applyTemplate(template, offer) {
  const values = offerValues(offer);
  const out = [];
  for (const line of String(template || "").split("\n")) {
    let empty = false;
    const rendered = line.replace(/\{(\w+)\}/g, (match, key) => {
      if (!(key in values)) return match;
      if (!values[key]) empty = true;
      return values[key];
    });
    if (!empty) out.push(rendered);
  }
  let text = out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (values.link && !text.includes(values.link)) text = `${text}\n\n🛒 ${values.link}`.trim();
  return text;
}

/** Modelo do texto: o da Lomadee tem descrição; as outras ofertas usam o modelo geral. */
export const offerTemplate = (offer) => getSetting(offer?.platform === "lomadee" ? "lomadee_template" : "offer_template") || "";

/** Rodapé dos achadinhos (no lugar do rodapé dos grupos de vagas). */
export function offerFooter() {
  return getSetting("offer_append_footer") === "1" ? String(getSetting("offer_footer") || "").trim() : "";
}

// ------------------------------------------------------------------ imagem
export async function offerImage(offer, mode, { photo = null } = {}) {
  const buffer =
    photo ||
    (offer.photo ? readImageBuffer(offer.photo) : null) ||
    (offer.image_url ? await (offer.platform === "lomadee" ? downloadLomadeeImage : downloadProductImage)(offer.image_url) : null);
  if (!buffer) throw new ShopeeError("Esta oferta não tem foto do produto. Envie uma imagem.", 400);
  if (mode !== "card") return saveImage(buffer);
  const png = await renderOfferCard(buffer, offer, {
    brandName: getSetting("offer_brand_name") || getSetting("brand_name"),
    brandColor: getSetting("brand_color"),
  });
  return saveImage(png, { quality: 92 });
}

// ------------------------------------------------------------------ criação
const OFFER_COLUMNS = [
  "platform", "item_id", "shop_id", "product_name", "shop_name", "price", "price_max", "original_price",
  "discount_rate", "commission_rate", "commission", "sales", "rating", "image_url", "product_url", "affiliate_url", "period_end", "photo", "description",
];

/** Link de afiliado da Shopee com o sub ID fixo do painel (o que fica no texto da biblioteca). */
async function baseAffiliateLink(offer) {
  if (offer.platform === "shopee" && offer.product_url && shopeeConfigured()) {
    try {
      return await shortLink(offer.product_url, [getSetting("shopee_sub_id")]);
    } catch (err) {
      if (!offer.affiliate_url) throw err;
    }
  }
  return offer.affiliate_url;
}

export async function createOffer(offer, { imageMode = "photo", image = null, adminId = null, status = "active" } = {}) {
  offer = { ...offer };
  offer.affiliate_url = await baseAffiliateLink(offer);
  if (!offer.affiliate_url) throw new ShopeeError("Informe o link de afiliado da oferta.", 400);
  if (image) offer.photo = image; // oferta manual: a foto enviada é a base da arte
  const saved = image && imageMode !== "card" ? image : await offerImage(offer, imageMode);
  const text = applyTemplate(offerTemplate(offer), offer);
  const fromApi = ["shopee", "lomadee"].includes(offer.platform);
  const create = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO jobs (title, text, image, created_by, kind, source, source_url, status)
         VALUES (?, ?, ?, ?, 'offer', ?, ?, ?)`
      )
      .run(shortTitle(offer.product_name, 120), text, saved, adminId, fromApi ? offer.platform : "manual", offer.product_url || null, status);
    const row = { job_id: info.lastInsertRowid, checked_at: fromApi ? nowIso() : null };
    for (const c of OFFER_COLUMNS) row[c] = offer[c] ?? null;
    const cols = Object.keys(row);
    db.prepare(`INSERT INTO offers (${cols.join(", ")}) VALUES (${cols.map((c) => `@${c}`).join(", ")})`).run(row);
    return info.lastInsertRowid;
  });
  return create();
}

export const getOffer = (jobId) => db.prepare("SELECT * FROM offers WHERE job_id = ?").get(jobId);

/** Busca de novo preço, desconto e comissão na Shopee ou na Lomadee. */
export async function refreshOffer(jobId) {
  const current = getOffer(jobId);
  if (!current) throw new ShopeeError("Oferta não encontrada.", 404);
  if (!["shopee", "lomadee"].includes(current.platform) || !current.item_id) {
    throw new ShopeeError("Esta oferta foi cadastrada manualmente: edite os dados dela no editor.", 400);
  }
  const fresh = current.platform === "lomadee"
    ? await freshLomadee(current)
    : await getProduct({ itemId: current.item_id, shopId: current.shop_id });
  const fields = ["product_name", "shop_name", "price", "price_max", "original_price", "discount_rate", "commission_rate", "commission", "sales", "rating", "image_url", "period_end"];
  const row = { job_id: jobId, checked_at: nowIso() };
  for (const f of fields) row[f] = fresh[f] ?? null;
  db.prepare(`UPDATE offers SET ${[...fields, "checked_at"].map((f) => `${f} = @${f}`).join(", ")} WHERE job_id = @job_id`).run(row);
  const updated = getOffer(jobId);
  return {
    offer: updated,
    priceChanged: current.price !== updated.price,
    before: { price: current.price, discount_rate: current.discount_rate },
  };
}

/** Na Lomadee só mudam preço, desconto e foto: nome, loja e comissão continuam os da oferta. */
async function freshLomadee(current) {
  const p = await getLomadeeProduct({ itemId: current.item_id, shopId: current.shop_id, name: current.product_name });
  return { ...current, ...p, product_name: current.product_name, commission: estimate(p.price, current.commission_rate) };
}

/** Comissão estimada por venda, em R$. */
export const estimate = (price, rate) => (price && rate ? Math.round(price * rate * 100) / 100 : null);

/** Atualiza os dados de uma oferta pelo editor (ofertas manuais ou ajuste do link). */
export function updateOfferData(jobId, body) {
  const current = getOffer(jobId);
  if (!current) throw new ShopeeError("Oferta não encontrada.", 404);
  const price = parseMoney(body.price ?? current.price);
  const original = parseMoney(body.original_price ?? current.original_price);
  const link = String(body.affiliate_url ?? current.affiliate_url).trim();
  if (!/^https?:\/\/\S+$/i.test(link)) throw new ShopeeError("Link de afiliado inválido.", 400);
  const name = String(body.product_name ?? current.product_name).trim();
  if (!name) throw new ShopeeError("Informe o nome do produto.", 400);
  const discount = price && original && original > price ? Math.round((1 - price / original) * 100) : null;
  db.prepare(
    "UPDATE offers SET product_name = ?, price = ?, original_price = ?, discount_rate = ?, affiliate_url = ? WHERE job_id = ?"
  ).run(name.slice(0, 300), price, original, discount, link, jobId);
  return getOffer(jobId);
}

export function parseMoney(value) {
  if (value == null || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
  let s = String(value).replace(/[R$\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", "."); // 1.299,90
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

/** Inclui os dados da oferta nas vagas/posts listados (só as de kind = offer). */
export function attachOffers(jobs) {
  const stmt = db.prepare("SELECT * FROM offers WHERE job_id = ?");
  for (const j of jobs) if (j.kind === "offer") j.offer = stmt.get(j.id) || null;
  return jobs;
}

// ------------------------------------------------------------------ envio
const slug = (s) => String(s || "").normalize("NFD").replace(/[^A-Za-z0-9]/g, "").slice(0, 30);

const LINK_MAKERS = {
  shopee: {
    enabled: () => getSetting("shopee_track_groups") === "1" && shopeeConfigured(),
    create: (offer, ids) => shortLink(offer.product_url, [getSetting("shopee_sub_id"), ...ids]),
  },
  lomadee: {
    enabled: () => getSetting("lomadee_track_groups") === "1" && lomadeeConfigured(),
    create: (offer, ids) => lomadeeLink(offer.shop_id, offer.product_url, cleanSubId(["cvc", ...ids])),
  },
};

/**
 * Troca o link de afiliado do texto por um link com sub IDs do destino (sub_id do painel, canal,
 * nome do grupo e número da oferta). Assim o relatório da Shopee ou da Lomadee mostra qual grupo gerou cada venda.
 * Se a loja falhar, o texto segue com o link original: o envio nunca para por causa disso.
 */
export async function trackedText(post, target, text) {
  if (post.kind !== "offer" || !post.job_id) return text;
  const offer = getOffer(post.job_id);
  const makeLink = LINK_MAKERS[offer?.platform];
  if (!makeLink?.enabled() || !offer.product_url || !offer.affiliate_url || !text.includes(offer.affiliate_url)) return text;
  const key = target.channel === "instagram" ? `ig:${target.ig_account_id}` : target.group_jid;
  let link = db.prepare("SELECT short_link FROM offer_links WHERE job_id = ? AND target = ?").get(post.job_id, key)?.short_link;
  if (!link) {
    try {
      link = await makeLink.create(offer, [target.channel === "instagram" ? "ig" : "wa", slug(target.group_name), `o${post.job_id}`]);
      db.prepare("INSERT OR REPLACE INTO offer_links (job_id, target, short_link) VALUES (?, ?, ?)").run(post.job_id, key, link);
    } catch (err) {
      console.warn(`[achadinhos] link por grupo indisponível (${err.message}); usando o link padrão.`);
      return text;
    }
  }
  return text.split(offer.affiliate_url).join(link);
}
