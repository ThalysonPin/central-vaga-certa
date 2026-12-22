import { Router } from "express";
import { db } from "../db.js";
import { imagePath } from "../services/images.js";
import { shopeeConfigured, searchOffers, getProduct, parseProductUrl, SORTS } from "../services/shopee.js";
import { lomadeeConfigured, listChannels } from "../services/lomadee.js";
import { generateReadyPosts, readyCount, refillStatus } from "../lomadee.js";
import {
  createOffer,
  refreshOffer,
  updateOfferData,
  getOffer,
  applyTemplate,
  offerTemplate,
  offerImage,
  parseMoney,
} from "../offers.js";

const router = Router();

/** Marca os produtos que já estão na biblioteca de ofertas. */
function markExisting(items) {
  const stmt = db.prepare(
    `SELECT o.job_id, j.status FROM offers o JOIN jobs j ON j.id = o.job_id
     WHERE o.platform = 'shopee' AND o.item_id = ? ORDER BY (j.status = 'active') DESC, o.job_id DESC LIMIT 1`
  );
  return items.map((it) => {
    const row = stmt.get(it.item_id);
    return { ...it, job_id: row?.job_id || null, job_status: row?.status || null };
  });
}

router.get("/offers/status", (req, res) => {
  const one = (sql) => db.prepare(sql).get().n;
  res.json({
    shopee: shopeeConfigured(),
    lomadee: lomadeeConfigured(),
    ready: readyCount(),
    refill: refillStatus(),
    groups: one("SELECT COUNT(*) AS n FROM wa_groups WHERE offers_enabled = 1"),
    active: one("SELECT COUNT(*) AS n FROM jobs WHERE kind = 'offer' AND status = 'active'"),
  });
});

router.get("/shopee/search", async (req, res) => {
  const keyword = String(req.query.keyword || "").trim().slice(0, 100);
  const sort = SORTS[req.query.sort] ? req.query.sort : "relevance";
  const page = Math.max(1, Number(req.query.page) || 1);
  const result = await searchOffers({ keyword, sort, page, limit: 20 });
  res.json({ ...result, items: markExisting(result.items), page });
});

router.post("/shopee/lookup", async (req, res) => {
  const { itemId, shopId } = await parseProductUrl(req.body?.url);
  const product = await getProduct({ itemId, shopId });
  res.json(markExisting([product])[0]);
});

/** Canais da conta na Lomadee (também serve para testar a chave). */
router.get("/lomadee/channels", async (req, res) => {
  res.json(await listChannels());
});

/** Busca produtos na Lomadee e cria os posts prontos: { keywords, brand?, min_discount?, max_price?, count? }. */
router.post("/lomadee/generate", async (req, res) => {
  const body = req.body || {};
  const count = Math.min(12, Math.max(1, Math.round(Number(body.count)) || 6));
  const minDiscount = Math.min(90, Math.max(0, Number(body.min_discount) || 0));
  res.json(
    await generateReadyPosts({
      keywords: body.keywords,
      brand: String(body.brand || "").slice(0, 80),
      minDiscount,
      maxPrice: parseMoney(body.max_price) || null,
      count,
      adminId: req.admin.id,
    })
  );
});

/**
 * Cria uma oferta na biblioteca.
 * Shopee: { item_id, shop_id, image_mode } — os dados são buscados de novo na API.
 * Manual: { manual: true, product_name, price, original_price, affiliate_url, product_url?, image, image_mode }.
 */
router.post("/offers", async (req, res) => {
  const body = req.body || {};
  const imageMode = body.image_mode === "card" ? "card" : "photo";
  let offer;
  let image = null;
  if (body.manual) {
    const name = String(body.product_name || "").trim();
    const link = String(body.affiliate_url || "").trim();
    if (!name) return res.status(400).json({ error: "Informe o nome do produto." });
    if (!/^https?:\/\/\S+$/i.test(link)) return res.status(400).json({ error: "Cole o link de afiliado (começa com https://)." });
    if (!body.image || !imagePath(body.image)) return res.status(400).json({ error: "Envie a foto do produto." });
    const price = parseMoney(body.price);
    const original = parseMoney(body.original_price);
    if (price == null) return res.status(400).json({ error: "Informe o preço (ex.: 49,90)." });
    offer = {
      platform: "manual",
      product_name: name.slice(0, 300),
      price,
      original_price: original && original > price ? original : null,
      discount_rate: original && original > price ? Math.round((1 - price / original) * 100) : null,
      affiliate_url: link,
      product_url: /^https?:\/\/\S+$/i.test(String(body.product_url || "")) ? String(body.product_url).trim() : null,
    };
    image = body.image;
  } else {
    if (!/^\d+$/.test(String(body.item_id || ""))) return res.status(400).json({ error: "Produto inválido." });
    offer = await getProduct({ itemId: body.item_id, shopId: body.shop_id });
  }
  const id = await createOffer(offer, { imageMode, image, adminId: req.admin.id });
  res.status(201).json({ id });
});

router.get("/offers/:id", (req, res) => {
  const offer = getOffer(req.params.id);
  if (!offer) return res.status(404).json({ error: "Oferta não encontrada." });
  res.json(offer);
});

router.put("/offers/:id", (req, res) => {
  res.json(updateOfferData(Number(req.params.id), req.body || {}));
});

router.post("/offers/:id/refresh", async (req, res) => {
  res.json(await refreshOffer(Number(req.params.id)));
});

/** Texto da oferta montado pelo modelo atual (não salva: o editor decide). */
router.post("/offers/:id/text", (req, res) => {
  const offer = getOffer(req.params.id);
  if (!offer) return res.status(404).json({ error: "Oferta não encontrada." });
  res.json({ text: applyTemplate(offerTemplate(offer), offer) });
});

/** Nova imagem da oferta: foto do produto ou arte com o preço (não salva: o editor decide). */
router.post("/offers/:id/image", async (req, res) => {
  const offer = getOffer(req.params.id);
  if (!offer) return res.status(404).json({ error: "Oferta não encontrada." });
  const mode = req.body?.mode === "card" ? "card" : "photo";
  if (!offer.image_url && !offer.photo) return res.status(400).json({ error: "Esta oferta não tem foto do produto." });
  // Foto de oferta manual: devolve a própria foto enviada (sem copiar o arquivo).
  if (mode === "photo" && offer.photo && !offer.image_url) return res.json({ image: offer.photo });
  res.json({ image: await offerImage(offer, mode) });
});

/** Pré-visualização do modelo de texto na tela de configuração. */
router.post("/offers/template-preview", (req, res) => {
  const lomadee = req.body?.platform === "lomadee";
  const sample = {
    platform: lomadee ? "lomadee" : "shopee",
    product_name: "Fone de Ouvido Bluetooth sem Fio com Case Carregador e Microfone",
    price: 49.9,
    original_price: 89.9,
    discount_rate: 44,
    rating: 4.8,
    sales: 12450,
    shop_name: "Loja Exemplo Oficial",
    affiliate_url: lomadee ? "https://lmdee.link/exemplo" : "https://s.shopee.com.br/exemplo",
    description: "Som limpo e bateria para o dia todo. O case carrega os fones em qualquer lugar.",
  };
  res.json({ text: applyTemplate(String(req.body?.template ?? offerTemplate(sample)), sample) });
});

export default router;
