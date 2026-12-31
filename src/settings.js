import { db } from "./db.js";

/**
 * Configurações editáveis pelo painel. Variáveis de ambiente, quando definidas,
 * têm prioridade e não podem ser alteradas pela interface.
 */
export const SETTINGS = {
  evolution_url: { env: "EVOLUTION_API_URL", secret: false, default: "" },
  evolution_api_key: { env: "EVOLUTION_API_KEY", secret: true, default: "" },
  evolution_instance: { env: "EVOLUTION_INSTANCE", secret: false, default: "" },
  evolution_version: { env: "EVOLUTION_API_VERSION", secret: false, default: "v2" },
  alert_whatsapp: { env: "ALERT_WHATSAPP", secret: false, default: "" }, // recebe o aviso quando o número é pareado de novo
  // Quem atende a IA: openrouter (textos e imagens com uma chave só) | direct (Anthropic e OpenAI, cada uma com a sua)
  ai_provider: { env: "AI_PROVIDER", secret: false, default: "openrouter" },
  anthropic_api_key: { env: "ANTHROPIC_API_KEY", secret: true, default: "" },
  openai_api_key: { env: "OPENAI_API_KEY", secret: true, default: "" },
  openrouter_api_key: { env: "OPENROUTER_API_KEY", secret: true, default: "" },
  openrouter_text_model: { env: "OPENROUTER_TEXT_MODEL", secret: false, default: "google/gemini-4-hydrogen" }, // textos e leitura de imagens
  openrouter_svg_model: { env: null, secret: false, default: "" }, // arte em SVG (vazio = o mesmo dos textos)
  openrouter_image_model: { env: null, secret: false, default: "google/gemini-2.5-flash-image" },
  image_provider: { env: "IMAGE_PROVIDER", secret: false, default: "card" }, // card | openai (ilustração com IA, em qualquer provedor)
  brand_name: { env: null, secret: false, default: "Central TEDSP" },
  brand_color: { env: null, secret: false, default: "#1f4fd8" },
  message_footer: {
    env: null,
    secret: false,
    default: "📢 *Central TEDSP* — compartilhe com quem está procurando emprego!",
  },
  append_footer: { env: null, secret: false, default: "1" },
  // Importação do feed do Instagram (Business Discovery da Graph API)
  meta_access_token: { env: "META_ACCESS_TOKEN", secret: true, default: "" },
  ig_business_id: { env: "IG_BUSINESS_ID", secret: false, default: "" },
  graph_version: { env: "GRAPH_API_VERSION", secret: false, default: "v27.0" },
  ig_poll_minutes: { env: null, secret: false, default: "15" },
  ig_initial_days: { env: null, secret: false, default: "3" },
  ig_auto_enhance: { env: null, secret: false, default: "1" },
  // Publicação no Instagram
  public_url: { env: "PUBLIC_URL", secret: false, default: "" }, // endereço público (a Meta baixa as mídias daqui)
  ig_footer: {
    env: null,
    secret: false,
    default: "📲 Novas vagas todos os dias: siga o perfil e ative as notificações!\n\n#vagas #emprego #vagasdeemprego #oportunidade",
  },
  ig_append_footer: { env: null, secret: false, default: "1" },
  reel_seconds: { env: null, secret: false, default: "8" },
  // Achadinhos (afiliados)
  shopee_app_id: { env: "SHOPEE_APP_ID", secret: false, default: "" },
  shopee_secret: { env: "SHOPEE_SECRET", secret: true, default: "" },
  shopee_sub_id: { env: null, secret: false, default: "centralvc" }, // sub ID fixo, aparece nos relatórios da Shopee
  shopee_track_groups: { env: null, secret: false, default: "1" }, // link com sub ID diferente por grupo
  offer_template: {
    env: null,
    secret: false,
    default: "🔥 *{titulo}*\n\n💰 *R$ {preco}*\n🏷️ {desconto}% OFF\n⭐ Nota {avaliacao} · {vendidos} vendidos\n\n🛒 Compre aqui: {link}",
  },
  // Lomadee: posts prontos (Achadinhos → Posts prontos)
  lomadee_api_key: { env: "LOMADEE_API_KEY", secret: true, default: "" },
  lomadee_channel_id: { env: null, secret: false, default: "" }, // vazio = primeiro canal liberado pela loja
  lomadee_track_groups: { env: null, secret: false, default: "1" }, // link com identificador diferente por grupo
  lomadee_keywords: { env: null, secret: false, default: "air fryer, fone bluetooth, smartwatch, panela, perfume, tênis" },
  lomadee_min_discount: { env: null, secret: false, default: "10" },
  lomadee_max_price: { env: null, secret: false, default: "" },
  lomadee_auto: { env: null, secret: false, default: "1" }, // repõe os posts prontos toda manhã
  lomadee_ready_count: { env: null, secret: false, default: "6" },
  lomadee_template: {
    env: null,
    secret: false,
    default: "🔥 *{titulo}*\n\n{descricao}\n\n💰 *R$ {preco}* à vista\n🏷️ {desconto}% OFF (antes R$ {preco_original})\n🏬 {loja}\n\n🛒 Compre aqui: {link}",
  },
  offer_footer: {
    env: null,
    secret: false,
    default: "_Link de afiliado: posso ganhar uma comissão, sem custo extra para você. Preço e estoque podem mudar a qualquer momento._",
  },
  offer_append_footer: { env: null, secret: false, default: "1" },
  offer_image: { env: null, secret: false, default: "photo" }, // photo (foto do produto) | card (arte com preço)
  offer_brand_name: { env: null, secret: false, default: "" }, // nome na arte das ofertas (vazio = nome da marca)
  // Vagas do Mascote: token que o n8n envia ao entregar as vagas captadas
  mascote_token: { env: "MASCOTE_TOKEN", secret: true, default: "" },
  // Custos
  usd_brl: { env: null, secret: false, default: "" }, // cotação para mostrar os custos em reais
};

const getStmt = db.prepare("SELECT value FROM settings WHERE key = ?");

// Troca de branding: a cor padrão antiga (verde) vira o novo azul; cores personalizadas são mantidas.
db.prepare("UPDATE settings SET value = '#1f4fd8' WHERE key = 'brand_color' AND lower(value) = '#0f766e'").run();
// Troca de nome do sistema: atualiza, uma vez só, o nome e os rodapés que já estavam salvos no painel.
db.transaction(() => {
  if (!db.prepare("INSERT OR IGNORE INTO monitor_state (key, value) VALUES ('renamed_tedsp', '1')").run().changes) return;
  db.prepare(
    `UPDATE settings SET value = replace(value, 'Central Vaga Certa', 'Central TEDSP')
     WHERE key IN ('brand_name', 'offer_brand_name', 'message_footer', 'ig_footer', 'offer_footer')`
  ).run();
})();
const setStmt = db.prepare(
  "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
);

export function getSetting(key) {
  const def = SETTINGS[key];
  if (!def) throw new Error(`Configuração desconhecida: ${key}`);
  if (def.env && process.env[def.env]) return process.env[def.env];
  const row = getStmt.get(key);
  return row && row.value !== null ? row.value : def.default;
}

/**
 * Provedor em uso. Com a OpenRouter escolhida mas ainda sem chave, uma instalação que já tem a chave da
 * Anthropic continua nela até a chave da OpenRouter ser salva, para a IA não parar.
 */
export function aiProvider() {
  if (getSetting("ai_provider") === "direct") return "direct";
  return !getSetting("openrouter_api_key") && getSetting("anthropic_api_key") ? "direct" : "openrouter";
}

export function setSetting(key, value) {
  if (!SETTINGS[key]) throw new Error(`Configuração desconhecida: ${key}`);
  setStmt.run(key, value ?? "");
}

function mask(value) {
  if (!value) return "";
  if (value.length <= 8) return "••••";
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

// O que as telas usam para montar textos e prévias. O resto (conexões, contas, telefone) é só de quem configura.
const SHARED_SETTINGS = new Set([
  "ai_provider", "image_provider", "brand_name", "brand_color", "message_footer", "append_footer", "ig_footer", "ig_append_footer",
  "reel_seconds", "offer_footer", "offer_append_footer", "offer_image", "offer_brand_name", "shopee_track_groups",
  "lomadee_track_groups", "lomadee_keywords", "lomadee_min_discount", "lomadee_max_price", "lomadee_auto", "usd_brl",
]);

/** Visão segura das configurações para o painel (segredos mascarados). full: false esconde os dados de conexão. */
export function publicSettings({ full = true } = {}) {
  const out = {};
  for (const [key, def] of Object.entries(SETTINGS)) {
    const value = getSetting(key);
    const fromEnv = Boolean(def.env && process.env[def.env]);
    out[key] = {
      value: !full && !SHARED_SETTINGS.has(key) ? "" : def.secret ? mask(value) : value,
      isSet: Boolean(value),
      secret: def.secret,
      fromEnv,
    };
  }
  out.ai_provider.effective = aiProvider();
  return out;
}
