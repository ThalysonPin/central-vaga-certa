import { db, nowIso } from "./db.js";
import { getSetting } from "./settings.js";
import { createOffer, estimate } from "./offers.js";
import { deleteImageIfUnused } from "./services/images.js";
import { lomadeeConfigured, searchProducts, getBrand, findBrands, lomadeeLink, checkStorePage, LomadeeError } from "./services/lomadee.js";

/**
 * Posts prontos da Lomadee: produtos com foto, descrição, preço e link de afiliado já montados,
 * esperando só a publicação. Ficam na biblioteca como ofertas com status "review" e viram
 * ofertas ativas quando são publicados. Toda manhã a fila é reposta.
 */
const MAX_KEYWORDS = 8;
const MAX_PAGES = 9; // a Lomadee aceita 10 buscas de produtos por minuto
const MAX_CHECKS = 150; // páginas de loja conferidas por rodada
const CHECK_BATCH = 6; // conferidas ao mesmo tempo
const CHECK_BUDGET_MS = 50_000; // depois disso, entrega o que já achou
const MAX_BRAND_MISSES = 12; // loja com tantos produtos fora do ar ou sem desconto: pula na rodada
const MAX_PER_BRAND = 3; // variedade: poucas ofertas da mesma loja por rodada
const MAX_FAILURES = 8;
const SEEN_DAYS = 30;
const STALE_DAYS = 3; // depois disso o preço pode ter mudado: o post não usado sai da fila
const REFILL_HOUR = 7; // horário do servidor
const CHECK_MS = 5 * 60_000;
const RETRY_MS = 60 * 60_000;

export const parseKeywords = (value) =>
  [...new Set(String(value || "").split(/[,\n;]/).map((k) => k.replace(/\s+/g, " ").trim().slice(0, 60)).filter(Boolean))].slice(0, MAX_KEYWORDS);

const clamp = (value, min, max, fallback) => {
  const n = Math.round(Number(value));
  return value !== "" && value != null && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Mesmo produto em cor, tamanho ou loja diferente: compara o começo do nome, sem acentos nem símbolos. */
const nameKeyFull = (name) =>
  String(name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const nameKey = (name) => nameKeyFull(name).replace(/ (3[3-9]|4[0-8])$/, "").split(" ").slice(0, 6).join(" "); // sem o tamanho do calçado

/** O nome precisa ter as palavras do tema: a busca da Lomadee também olha a descrição e traz itens sem relação. */
const matchesTheme = (name, theme) => {
  const words = (s) => ` ${nameKeyFull(s)} `;
  return nameKeyFull(theme).split(" ").every((w) => words(name).includes(` ${w.replace(/s$/, "")}`));
};

const wantsBooks = (theme) => /\b(livros?|hqs?|mangas?|gibis?|romances?|biblias?|literatura)\b/.test(nameKeyFull(theme));

const isSeen = db.prepare("SELECT 1 FROM lomadee_seen WHERE item_id = ? OR name_key = ?");
const markSeen = db.prepare(
  "INSERT INTO lomadee_seen (item_id, name_key, seen_at) VALUES (?, ?, ?) ON CONFLICT(item_id) DO UPDATE SET seen_at = excluded.seen_at"
);
const inLibrary = db.prepare("SELECT 1 FROM offers WHERE platform = 'lomadee' AND item_id = ?");

export const readyCount = () => db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE kind = 'offer' AND status = 'review'").get().n;

let running = false;

/**
 * Busca produtos pelos temas (alternando entre eles) e cria os posts prontos.
 * Retorna { created, note }: note explica quando saiu menos do que o pedido.
 */
export async function generateReadyPosts({ keywords, brand = "", minDiscount = 0, maxPrice = null, count = 6, adminId = null } = {}) {
  const themes = parseKeywords(keywords);
  if (!themes.length) throw new LomadeeError("Informe pelo menos um tema (ex.: air fryer, fone bluetooth).", 400);
  if (running) throw new LomadeeError("Já estou buscando posts. Aguarde terminar.", 409);
  running = true;
  const created = [];
  const blocked = new Set();
  let failures = 0;
  let lastError = null;
  try {
    let organizationIds = [];
    if (brand.trim()) {
      organizationIds = (await findBrands(brand.trim())).map((b) => b.id);
      if (!organizationIds.length) throw new LomadeeError(`Não encontrei a loja "${brand.trim()}" na Lomadee.`, 404);
    }
    db.prepare("DELETE FROM lomadee_seen WHERE seen_at < ?").run(new Date(Date.now() - SEEN_DAYS * 86400_000).toISOString());

    const queues = themes.map((theme) => ({ theme, page: 0, items: [], good: [], done: false }));
    const perBrand = new Map();
    let pages = 0;
    let checked = 0;
    const deadline = Date.now() + CHECK_BUDGET_MS;
    const misses = new Map(); // loja → produtos seguidos que não serviram
    const spare = []; // produtos bons, mas sem descrição

    const fits = (p) => (p.discount_rate || 0) >= minDiscount && !(maxPrice && p.price > maxPrice);

    const usable = (p) =>
      !blocked.has(p.shop_id) &&
      (organizationIds.length > 0 || (perBrand.get(p.shop_id) || 0) < MAX_PER_BRAND) &&
      !isSeen.get(p.item_id, nameKey(p.product_name)) &&
      !inLibrary.get(p.item_id);

    /** Separa os próximos candidatos do tema: um de cada produto, variando as lojas. */
    const takeBatch = (queue) => {
      const batch = [];
      const names = new Set(queue.good.map((p) => nameKey(p.product_name)));
      const shops = new Map();
      const later = [];
      while (queue.items.length && batch.length < CHECK_BATCH && checked + batch.length < MAX_CHECKS) {
        const p = queue.items.shift();
        if (!p.available || !p.image_url || !p.product_url || !p.product_name) continue;
        if (!matchesTheme(p.product_name, queue.theme) || !usable(p)) continue;
        if (p.is_book && !wantsBooks(queue.theme)) continue; // "tênis" também acha livros sobre tênis
        if (!organizationIds.length && (misses.get(p.shop_id) || 0) >= MAX_BRAND_MISSES) continue;
        if (names.has(nameKey(p.product_name))) continue;
        if (!organizationIds.length && (shops.get(p.shop_id) || 0) >= 2) {
          later.push(p);
          continue;
        }
        names.add(nameKey(p.product_name));
        shops.set(p.shop_id, (shops.get(p.shop_id) || 0) + 1);
        batch.push(p);
      }
      queue.items = [...later, ...queue.items];
      return batch;
    };

    /**
     * Próximo produto aproveitável do tema, buscando mais uma página quando a atual acaba.
     * O desconto só é avaliado com o preço da página da loja: o da API costuma vir sem ele.
     */
    const next = async (queue) => {
      for (;;) {
        while (queue.good.length) {
          const p = queue.good.shift();
          if (usable(p)) return p;
        }
        if (checked >= MAX_CHECKS || Date.now() > deadline) return null;
        const batch = takeBatch(queue);
        if (batch.length) {
          checked += batch.length;
          for (const [i, live] of (await Promise.all(batch.map(checkStorePage))).entries()) {
            const shop = batch[i].shop_id;
            if (!live || !fits(live)) {
              misses.set(shop, (misses.get(shop) || 0) + 1);
              continue;
            }
            misses.set(shop, 0);
            // Quem traz descrição vai na frente; o resto só é usado se faltar produto.
            (live.description ? queue.good : spare).push(live);
          }
          continue;
        }
        if (queue.done || pages >= MAX_PAGES) return null;
        pages++;
        const result = await searchProducts({ search: queue.theme, organizationIds, maxPrice, page: ++queue.page });
        queue.items = result.items;
        queue.done = !result.hasNextPage;
      }
    };

    /** Cria o post; falhas de um produto (link não liberado, foto fora do ar) não param a rodada. */
    const add = async (product) => {
      try {
        created.push(await createReady(product, adminId));
        perBrand.set(product.shop_id, (perBrand.get(product.shop_id) || 0) + 1);
      } catch (err) {
        if (["rate_limit", "unauthorized", "forbidden"].includes(err.code)) throw err;
        if (err.code === "channel_blocked") blocked.add(product.shop_id);
        else failures++;
        lastError = err;
        console.warn(`[lomadee] ${product.product_name.slice(0, 60)}: ${err.message}`);
      }
    };

    let open = queues;
    while (created.length < count && open.length && failures < MAX_FAILURES) {
      for (const queue of [...open]) {
        if (created.length >= count || failures >= MAX_FAILURES) break;
        const product = await next(queue);
        if (product) await add(product);
        else open = open.filter((q) => q !== queue);
      }
    }
    for (const product of spare) {
      if (created.length >= count || failures >= MAX_FAILURES) break;
      if (usable(product)) await add(product);
    }
  } catch (err) {
    if (!created.length) throw err;
    lastError = err; // o que já foi criado continua valendo
  } finally {
    running = false;
  }
  let note = "";
  if (created.length < count) {
    note = lastError?.code === "rate_limit" ? lastError.message
      : blocked.size ? await blockedNote(blocked)
      : lastError ? lastError.message
      : "Não há mais produtos novos com estes filtros. Tente outros temas ou um desconto menor.";
    if (!created.length && lastError && !blocked.size) throw lastError;
  }
  return { created, note };
}

async function blockedNote(shops) {
  const names = (await Promise.all([...shops].slice(0, 5).map((id) => getBrand(id).catch(() => null)))).map((b) => b?.name).filter(Boolean);
  const which = names.length ? ` (${names.join(", ")}${shops.size > names.length ? "…" : ""})` : "";
  return `${shops.size} loja(s) ainda não liberaram o seu canal na Lomadee e foram puladas${which}.`;
}

async function createReady(product, adminId) {
  const affiliate_url = await lomadeeLink(product.shop_id, product.product_url, "cvc");
  const brand = await getBrand(product.shop_id).catch((err) => {
    if (err.code === "rate_limit") throw err;
    return null; // sem os dados da loja o post sai mesmo assim, só sem loja e comissão
  });
  const offer = {
    ...product,
    affiliate_url,
    shop_name: brand?.name || null,
    commission_rate: brand?.commission_rate ?? null,
    commission: estimate(product.price, brand?.commission_rate),
  };
  const id = await createOffer(offer, { imageMode: getSetting("offer_image") === "card" ? "card" : "photo", adminId, status: "review" });
  markSeen.run(product.item_id, nameKey(product.product_name), nowIso());
  return Number(id);
}

export const readyOptions = () => ({
  keywords: getSetting("lomadee_keywords"),
  minDiscount: clamp(getSetting("lomadee_min_discount"), 0, 90, 0),
  maxPrice: Number(getSetting("lomadee_max_price")) || null,
  count: clamp(getSetting("lomadee_ready_count"), 1, 12, 6),
});

// ------------------------------------------------------------------ reposição diária
const STATE_KEY = "lomadee_refill";
const loadState = () => JSON.parse(db.prepare("SELECT value FROM monitor_state WHERE key = ?").get(STATE_KEY)?.value || "{}");
const saveState = (state) =>
  db.prepare("INSERT INTO monitor_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(STATE_KEY, JSON.stringify(state));

export const refillStatus = () => loadState();

/** Tira da fila os posts prontos antigos que ninguém editou (o preço já pode ser outro). */
export function removeStale(now = Date.now()) {
  const old = db
    .prepare("SELECT id, image FROM jobs WHERE kind = 'offer' AND status = 'review' AND source = 'lomadee' AND created_at < ? AND updated_at = created_at")
    .all(new Date(now - STALE_DAYS * 86400_000).toISOString());
  for (const job of old) {
    db.prepare("DELETE FROM jobs WHERE id = ?").run(job.id);
    deleteImageIfUnused(db, job.image);
  }
  return old.length;
}

export async function refill(now = new Date()) {
  if (!lomadeeConfigured() || getSetting("lomadee_auto") !== "1" || now.getHours() < REFILL_HOUR) return null;
  const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  const state = loadState();
  if (state.day === today || (state.error && now.getTime() - Date.parse(state.at) < RETRY_MS)) return null;
  removeStale(now.getTime());
  const options = readyOptions();
  const missing = options.count - readyCount();
  try {
    const result = missing > 0 ? await generateReadyPosts({ ...options, count: missing }) : { created: [], note: "" };
    saveState({ day: today, at: now.toISOString(), created: result.created.length, note: result.note });
    if (result.created.length) console.log(`[lomadee] ${result.created.length} post(s) pronto(s) criado(s)`);
    return result;
  } catch (err) {
    if (err.status === 409) return null; // alguém está gerando pelo painel agora
    saveState({ day: null, at: now.toISOString(), error: err.message });
    console.warn(`[lomadee] reposição: ${err.message}`);
    return null;
  }
}

export function startReadyPosts() {
  const tick = () => refill().catch((err) => console.error("[lomadee]", err));
  setInterval(tick, CHECK_MS);
  setTimeout(tick, 15_000);
}
