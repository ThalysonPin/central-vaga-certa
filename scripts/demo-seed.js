// Popula um banco NOVO com dados fictícios para demonstração e capturas de tela.
// Uso: DATA_DIR=./demo-data node scripts/demo-seed.js && DATA_DIR=./demo-data npm start
// Login da demo: demo@centraltedsp.local / demo12345

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { DATA_DIR } from "../src/config.js";
import { db } from "../src/db.js";
import { hashPassword } from "../src/auth.js";
import { renderCard, renderOfferCard } from "../src/services/card.js";
import { applyTemplate, shortTitle } from "../src/offers.js";
import { saveImage, imageHash } from "../src/services/images.js";
import { setSetting } from "../src/settings.js";

if (db.prepare("SELECT COUNT(*) AS n FROM admins").get().n > 0) {
  console.error(`O banco em ${DATA_DIR} já tem dados. Use um DATA_DIR vazio para a demonstração.`);
  process.exit(1);
}

const now = Date.now();
const iso = (hours) => new Date(now + hours * 3600_000).toISOString();

const addUser = db
  .prepare("INSERT INTO admins (name, email, password_hash, role_id) VALUES (?, ?, ?, (SELECT id FROM roles WHERE name = ?))");
const adminId = addUser.run("Admin Demo", "demo@centraltedsp.local", hashPassword("demo12345"), "Administrador").lastInsertRowid;
const admin2Id = addUser.run("Equipe de Conteúdo", "conteudo@centraltedsp.local", hashPassword("demo12345"), "Editor").lastInsertRowid;
addUser.run("Revisora Demo", "match@centraltedsp.local", hashPassword("demo12345"), "Revisor do Match");

setSetting("evolution_url", process.env.DEMO_EVOLUTION_URL || "http://localhost:8099");
setSetting("evolution_api_key", "demo-key");
setSetting("evolution_instance", "central-vaga-certa");
setSetting("usd_brl", "5.40");
setSetting("message_footer", "📄 Currículo não passa nos filtros? Adapte o seu para a vaga em minutos 👉 vagacerta.tedsptech.com");

const groups = [
  ["120363000000000101@g.us", "Vagas Centro • Oficial", 1024, 1],
  ["120363000000000102@g.us", "Empregos Região Sul", 876, 1],
  ["120363000000000103@g.us", "Vagas Indústria & Logística", 642, 1],
  ["120363000000000104@g.us", "Primeiro Emprego", 455, 1],
  ["120363000000000105@g.us", "Grupo interno da equipe", 8, 0],
  ["120363000000000106@g.us", "Achadinhos & Promoções", 1310, 0, 1],
  ["120363000000000107@g.us", "Ofertas do Dia • Sul", 538, 0, 1],
];
const addGroup = db.prepare("INSERT INTO wa_groups (jid, name, size, enabled, offers_enabled) VALUES (?, ?, ?, ?, ?)");
for (const g of groups) addGroup.run(g[0], g[1], g[2], g[3], g[4] ?? 0);
db.prepare("UPDATE wa_groups SET offers_enabled = 1 WHERE jid = ?").run("120363000000000102@g.us");

async function art(card, color, { lowQuality = false } = {}) {
  let buf = await renderCard(card, { brandColor: color });
  if (lowQuality) buf = await sharp(buf).resize(640).jpeg({ quality: 45 }).toBuffer();
  const name = await saveImage(buf);
  return { name, hash: await imageHash(buf) };
}

const insertJob = db.prepare(`
  INSERT INTO jobs (title, company, location, text, image, status, created_by, created_at, updated_at,
                    source, source_username, source_url, source_posted_at, source_caption, image_hash, duplicate_of)
  VALUES (@title, @company, @location, @text, @image, @status, @created_by, @created_at, @updated_at,
          @source, @source_username, @source_url, @source_posted_at, @source_caption, @image_hash, @duplicate_of)`);

async function job(j) {
  const img = j.card ? await art(j.card, j.color || "#1f4fd8", j) : { name: null, hash: null };
  return insertJob.run({
    title: j.title,
    company: j.company ?? null,
    location: j.location ?? null,
    text: j.text,
    image: img.name,
    status: j.status ?? "active",
    created_by: adminId,
    created_at: iso(j.createdH ?? -48),
    updated_at: iso(j.updatedH ?? -24),
    source: j.source ?? "manual",
    source_username: j.source_username ?? null,
    source_url: j.source_url ?? null,
    source_posted_at: j.source_posted_at ?? null,
    source_caption: j.source_caption ?? null,
    image_hash: img.hash,
    duplicate_of: null,
  }).lastInsertRowid;
}

const text = (cargo, linhas) => `💼 *VAGA: ${cargo}*\n\n${linhas.join("\n")}\n\n📩 *Como se candidatar:*\nEnvie o currículo para rh@empresa-exemplo.com.br`;

const ids = {};
ids.aux = await job({
  title: "Auxiliar Administrativo", company: "Grupo Horizonte", location: "Centro",
  text: text("Auxiliar Administrativo", ["🏢 *Empresa:* Grupo Horizonte", "📍 *Local:* Centro", "💰 *Salário:* R$ 2.100,00", "🕒 *Jornada:* Seg. a sex., 8h às 17h", "", "📋 *Requisitos:*", "• Ensino médio completo", "• Pacote Office"]),
  card: { headline: "Auxiliar Administrativo", company: "Grupo Horizonte", location: "Centro", salary: "R$ 2.100,00", highlights: ["Ensino médio completo", "Vale-transporte e refeição", "Seg. a sex., 8h às 17h"], cta: "Envie seu currículo!" },
  updatedH: -2,
});
ids.op = await job({
  title: "Operador de Empilhadeira", company: "LogMax Distribuição", location: "Distrito Industrial",
  text: text("Operador de Empilhadeira", ["🏢 *Empresa:* LogMax Distribuição", "📍 *Local:* Distrito Industrial", "🕒 *Jornada:* Escala 6x1", "", "📋 *Requisitos:*", "• Curso NR-11 válido", "• 6 meses de experiência"]),
  card: { headline: "Operador de Empilhadeira", company: "LogMax Distribuição", location: "Distrito Industrial", salary: "", highlights: ["Curso NR-11 válido", "Escala 6x1", "Plano de saúde"], cta: "Candidate-se já!" },
  updatedH: -5,
});
ids.rec = await job({
  title: "Recepcionista", company: "Clínica Bem Viver", location: "Jardim América",
  text: text("Recepcionista", ["🏢 *Empresa:* Clínica Bem Viver", "📍 *Local:* Jardim América", "🕒 *Jornada:* Seg. a sáb.", "", "📋 *Requisitos:*", "• Experiência com atendimento"]),
  card: { headline: "Recepcionista", company: "Clínica Bem Viver", location: "Jardim América", salary: "R$ 1.900,00", highlights: ["Experiência com atendimento", "Seg. a sáb."], cta: "Mande seu currículo!" },
  updatedH: -20,
});
ids.dev = await job({
  title: "Desenvolvedor(a) Front-end Júnior", company: "Nuvem Tech", location: "Remoto",
  text: text("Desenvolvedor(a) Front-end Júnior", ["🏢 *Empresa:* Nuvem Tech", "📍 *Local:* Remoto", "", "📋 *Requisitos:*", "• HTML, CSS e JavaScript", "• Git"]),
  card: { headline: "Dev Front-end Júnior", company: "Nuvem Tech", location: "Remoto", salary: "", highlights: ["HTML, CSS e JavaScript", "100% remoto", "Auxílio home office"], cta: "Candidate-se já!" },
  updatedH: -30,
});
ids.vend = await job({
  title: "Vendedor(a) Interno", company: "Casa & Conforto", location: "Shopping Central",
  text: text("Vendedor(a) Interno", ["🏢 *Empresa:* Casa & Conforto", "📍 *Local:* Shopping Central", "💰 Fixo + comissão", "", "📋 *Requisitos:*", "• Experiência com vendas"]),
  card: { headline: "Vendedor(a) Interno", company: "Casa & Conforto", location: "Shopping Central", salary: "Fixo + comissão", highlights: ["Experiência com vendas", "Escala 5x2"], cta: "Envie seu currículo!" },
  updatedH: -50,
});
ids.mot = await job({
  title: "Motorista Categoria D", company: "TransRápido", location: "Região Sul",
  text: text("Motorista Categoria D", ["🏢 *Empresa:* TransRápido", "📍 *Local:* Região Sul", "", "📋 *Requisitos:*", "• CNH D com EAR"]),
  card: { headline: "Motorista Categoria D", company: "TransRápido", location: "Região Sul", salary: "", highlights: ["CNH D com EAR", "Viagens regionais"], cta: "Candidate-se já!" },
  status: "archived", updatedH: -120,
});

// Vagas importadas do Instagram (perfis fictícios), aguardando revisão
ids.ig1 = await job({
  title: "Auxiliar de Produção", status: "review", source: "instagram", source_username: "vagas_exemplo",
  source_url: "https://www.instagram.com/p/EXEMPLO1/", source_posted_at: iso(-1),
  text: "🏭 Auxiliar de Produção\nTurno noturno, VT + VR\nCurrículos no direct #vagas #emprego",
  source_caption: "🏭 Auxiliar de Produção\nTurno noturno, VT + VR\nCurrículos no direct #vagas #emprego",
  card: { headline: "Auxiliar de Produção", company: "Indústria Exemplo", location: "Distrito Industrial", salary: "", highlights: ["Turno noturno", "VT + VR"], cta: "Chame no direct!" },
  color: "#b91c1c", lowQuality: true, createdH: -1, updatedH: -1,
});
ids.ig2 = await job({
  title: "Repositor de Mercadorias", status: "review", source: "instagram", source_username: "empregos_centro",
  source_url: "https://www.instagram.com/p/EXEMPLO2/", source_posted_at: iso(-3),
  text: "VAGA: Repositor de Mercadorias\nSupermercado no centro contrata. Sem experiência!",
  source_caption: "VAGA: Repositor de Mercadorias\nSupermercado no centro contrata. Sem experiência!",
  card: { headline: "Repositor de Mercadorias", company: "Supermercado Exemplo", location: "Centro", salary: "", highlights: ["Sem experiência", "Escala 6x1"], cta: "Venha trabalhar conosco!" },
  color: "#15803d", createdH: -3, updatedH: -3,
});
ids.ig3 = await job({
  title: "Auxiliar de Produção (repost)", status: "review", source: "instagram", source_username: "empregos_centro",
  source_url: "https://www.instagram.com/p/EXEMPLO3/", source_posted_at: iso(-0.5),
  text: "Repost: auxiliar de produção, chama no direct", source_caption: "Repost: auxiliar de produção, chama no direct",
  card: { headline: "Auxiliar de Produção", company: "Indústria Exemplo", location: "Distrito Industrial", salary: "", highlights: ["Turno noturno", "VT + VR"], cta: "Chame no direct!" },
  color: "#b91c1c", createdH: -0.5, updatedH: -0.5,
});
db.prepare("UPDATE jobs SET duplicate_of = ? WHERE id = ?").run(ids.ig1, ids.ig3);

// Perfis acompanhados e atividade da importação
const src1 = db.prepare("INSERT INTO ig_sources (username, name, initial_sync_done, last_sync_at) VALUES (?, ?, 1, ?)").run("vagas_exemplo", "Vagas Exemplo", iso(-0.2)).lastInsertRowid;
const src2 = db.prepare("INSERT INTO ig_sources (username, name, initial_sync_done, last_sync_at) VALUES (?, ?, 1, ?)").run("empregos_centro", "Empregos Centro", iso(-0.2)).lastInsertRowid;
const src3 = db.prepare("INSERT INTO ig_sources (username, name, initial_sync_done, last_sync_at) VALUES (?, ?, 1, ?)").run("vagas_regiao_sul", "Vagas Região Sul", iso(-0.2)).lastInsertRowid;
// Tags fictícias para agrupar os perfis (filtro da biblioteca)
const tagId = (name) => db.prepare("INSERT INTO tags (name) VALUES (?)").run(name).lastInsertRowid;
const tagCentro = tagId("Centro");
const tagSul = tagId("Região Sul");
const addTag = db.prepare("INSERT INTO ig_source_tags (source_id, tag_id) VALUES (?, ?)");
addTag.run(src1, tagCentro);
addTag.run(src2, tagCentro);
addTag.run(src3, tagSul);
const media = db.prepare("INSERT INTO ig_media (media_id, source_id, username, permalink, posted_at, status, job_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
media.run("demo1", src1, "vagas_exemplo", "https://www.instagram.com/p/EXEMPLO1/", iso(-1), "imported", ids.ig1, null, iso(-0.9));
media.run("demo2", src2, "empregos_centro", "https://www.instagram.com/p/EXEMPLO2/", iso(-3), "imported", ids.ig2, null, iso(-2.9));
media.run("demo3", src2, "empregos_centro", "https://www.instagram.com/p/EXEMPLO3/", iso(-0.5), "imported", ids.ig3, `Possível duplicata da vaga #${ids.ig1} (imagem muito parecida).`, iso(-0.4));
media.run("demo4", src2, "empregos_centro", "https://www.instagram.com/p/EXEMPLO4/", iso(-0.4), "duplicate", ids.ig2, `Igual à vaga #${ids.ig2} (mesma legenda).`, iso(-0.3));

// Agendamentos e histórico
const addPost = db.prepare(`INSERT INTO posts (job_id, job_title, text, image, send_image, scheduled_at, status, created_by, created_at, finished_at)
  VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`);
const addTarget = db.prepare("INSERT INTO post_targets (post_id, group_jid, group_name, status, error, sent_at) VALUES (?, ?, ?, ?, ?, ?)");
function post(jobId, scheduledH, status, targets) {
  const j = db.prepare("SELECT * FROM jobs WHERE id = ?").get(jobId);
  const finished = ["scheduled", "sending"].includes(status) ? null : iso(scheduledH + 0.05);
  const id = addPost.run(jobId, j.title, j.text, j.image, iso(scheduledH), status, adminId, iso(scheduledH - 4), finished).lastInsertRowid;
  for (const [gi, tStatus, err] of targets) addTarget.run(id, groups[gi][0], groups[gi][1], tStatus, err || null, finished);
}
post(ids.aux, 3, "scheduled", [[0, "pending"], [1, "pending"], [3, "pending"]]);
post(ids.op, 26, "scheduled", [[2, "pending"]]);
post(ids.dev, 50, "scheduled", [[0, "pending"], [3, "pending"]]);
post(ids.rec, -6, "sent", [[0, "sent"], [1, "sent"]]);
post(ids.vend, -28, "partial", [[0, "sent"], [2, "failed", "Evolution API respondeu 400: grupo não encontrado"]]);
post(ids.aux, -52, "sent", [[0, "sent"], [1, "sent"], [2, "sent"], [3, "sent"]]);

// Outros posts (avisos e dicas que não são vagas)
async function postJob(j) {
  const id = await job({ ...j, company: null, location: null });
  db.prepare("UPDATE jobs SET kind = 'post' WHERE id = ?").run(id);
  return id;
}
ids.dica = await postJob({
  title: "Dica: currículo de uma página",
  text: "📝 *Dica de currículo*\n\nRecrutadores levam poucos segundos para ler um currículo. Deixe tudo em *uma página*:\n\n✅ Objetivo claro no topo\n✅ Experiências com resultados\n✅ Telefone e e-mail atualizados",
  card: { label: "DICA", headline: "Currículo de uma página", company: "3 ajustes rápidos", highlights: ["Objetivo claro no topo", "Experiências com resultados", "Contato atualizado"], cta: "Salve este post!" },
  updatedH: -4,
});
ids.feirao = await postJob({
  title: "Feirão de empregos no sábado",
  text: "📢 *Feirão de empregos neste sábado!*\n\n📍 Praça Central, das 9h às 16h\n🗂️ Leve currículo impresso e documento com foto\n\nMais de 300 vagas em comércio, indústria e serviços.",
  card: { label: "AVISO", headline: "Feirão de empregos", company: "Sábado, das 9h às 16h", highlights: ["Praça Central", "Mais de 300 vagas", "Leve currículo impresso"], cta: "Compartilhe com quem precisa!" },
  updatedH: -26,
});

// Contas do Instagram para publicar (fictícias) e publicações com WhatsApp + Instagram
const igAccount = db.prepare(`INSERT INTO ig_accounts (id, username, name, page_name, enabled, auto_enabled, auto_formats, auto_interval_min, auto_start, auto_end)
  VALUES (?, ?, ?, ?, 1, ?, ?, ?, '08:00', '21:00')`);
igAccount.run("17841400000000901", "vagas_demo", "Vagas Demo", "Vagas Demo", 1, "story,reel", 60);
igAccount.run("17841400000000902", "vagas_demo_sul", "Vagas Demo Sul", "Vagas Demo Sul", 0, "story", 120);
const IG = { feed: "Feed", story: "Story", reel: "Reels" };
const addMixedPost = db.prepare(`INSERT INTO posts (job_id, job_title, kind, text, image, send_image, scheduled_at, status, auto, created_by, created_at, finished_at)
  VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`);
const addIgTarget = db.prepare(`INSERT INTO post_targets (post_id, channel, group_jid, group_name, ig_account_id, ig_format, status, error, message_id, permalink, sent_at)
  VALUES (?, 'instagram', ?, ?, '17841400000000901', ?, ?, ?, ?, ?, ?)`);
let permalinkSeq = 0;
function mixedPost(jobId, scheduledH, status, { auto = false, wa = [], ig = [] }) {
  const j = db.prepare("SELECT * FROM jobs WHERE id = ?").get(jobId);
  const finished = ["scheduled", "sending"].includes(status) ? null : iso(scheduledH + 0.05);
  const id = addMixedPost.run(jobId, j.title, j.kind, j.text, j.image, iso(scheduledH), status, auto ? 1 : 0, auto ? null : adminId, iso(scheduledH - 4), finished).lastInsertRowid;
  for (const [gi, tStatus, err] of wa) addTarget.run(id, groups[gi][0], groups[gi][1], tStatus, err || null, finished);
  for (const [format, tStatus] of ig) {
    const sent = tStatus === "sent";
    permalinkSeq += 1;
    addIgTarget.run(id, `ig:17841400000000901:${format}`, `@vagas_demo · ${IG[format]}`, format, tStatus, null,
      sent ? `1790000000000${permalinkSeq}` : null, sent ? `https://www.instagram.com/p/DEMO${permalinkSeq}/` : null, sent ? finished : null);
  }
}
mixedPost(ids.aux, 1.5, "scheduled", { auto: true, ig: [["story", "pending"], ["reel", "pending"]] });
mixedPost(ids.op, 2.5, "scheduled", { auto: true, ig: [["story", "pending"], ["reel", "pending"]] });
mixedPost(ids.feirao, 20, "scheduled", { wa: [[0, "pending"], [1, "pending"], [2, "pending"], [3, "pending"]], ig: [["feed", "pending"], ["story", "pending"]] });
mixedPost(ids.dica, -4, "sent", { wa: [[0, "sent"], [1, "sent"]], ig: [["feed", "sent"], ["story", "sent"]] });
mixedPost(ids.rec, -8, "sent", { auto: true, ig: [["story", "sent"], ["reel", "sent"]] });

// Uso de IA dos últimos 21 dias (tokens e custo estimado, preços do claude-opus-5-5 e gpt-image-1)
const addUsage = db.prepare(`INSERT INTO ai_usage (created_at, provider, model, operation, input_tokens, output_tokens, image_input_tokens, cost_usd, admin_id)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
let seed = 42;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// Achadinhos (ofertas fictícias com fotos desenhadas em SVG)
setSetting("shopee_app_id", "100200300");
setSetting("shopee_secret", "demo-secret-0000");
setSetting("offer_brand_name", "Achadinhos da Central");
const PRODUCTS = {
  fone: `<rect width="800" height="800" fill="#eef2ff"/><path d="M220 470v-90a180 180 0 0 1 360 0v90" fill="none" stroke="#1e293b" stroke-width="42" stroke-linecap="round"/><rect x="170" y="430" width="120" height="190" rx="50" fill="#334155"/><rect x="510" y="430" width="120" height="190" rx="50" fill="#334155"/><rect x="200" y="460" width="60" height="130" rx="30" fill="#64748b"/><rect x="540" y="460" width="60" height="130" rx="30" fill="#64748b"/>`,
  garrafa: `<rect width="800" height="800" fill="#ecfeff"/><rect x="330" y="120" width="140" height="70" rx="18" fill="#0f172a"/><rect x="290" y="180" width="220" height="500" rx="70" fill="#0d9488"/><rect x="290" y="300" width="220" height="40" fill="#0f766e"/><rect x="330" y="360" width="26" height="250" rx="13" fill="#ffffff" opacity=".35"/>`,
  airfryer: `<rect width="800" height="800" fill="#fff7ed"/><rect x="200" y="170" width="400" height="470" rx="90" fill="#1f2937"/><rect x="250" y="380" width="300" height="210" rx="40" fill="#111827"/><rect x="300" y="420" width="200" height="90" rx="20" fill="#f59e0b" opacity=".85"/><circle cx="400" cy="270" r="45" fill="#374151"/><circle cx="400" cy="270" r="18" fill="#9ca3af"/><rect x="360" y="560" width="80" height="18" rx="9" fill="#374151"/>`,
  potes: `<rect width="800" height="800" fill="#f0fdf4"/><g><rect x="120" y="330" width="170" height="260" rx="26" fill="#dbeafe" stroke="#93c5fd" stroke-width="8"/><rect x="110" y="290" width="190" height="56" rx="14" fill="#a16207"/></g><g><rect x="315" y="250" width="170" height="340" rx="26" fill="#dbeafe" stroke="#93c5fd" stroke-width="8"/><rect x="305" y="210" width="190" height="56" rx="14" fill="#a16207"/></g><g><rect x="510" y="380" width="170" height="210" rx="26" fill="#dbeafe" stroke="#93c5fd" stroke-width="8"/><rect x="500" y="340" width="190" height="56" rx="14" fill="#a16207"/></g><rect x="90" y="590" width="620" height="24" rx="12" fill="#d1d5db"/>`,
  relogio: `<rect width="800" height="800" fill="#fdf2f8"/><rect x="330" y="110" width="140" height="580" rx="50" fill="#be185d"/><rect x="250" y="230" width="300" height="340" rx="80" fill="#111827"/><rect x="280" y="262" width="240" height="276" rx="58" fill="#1e3a8a"/><text x="400" y="420" font-family="Arial" font-size="72" font-weight="700" fill="#fff" text-anchor="middle">10:09</text><rect x="552" y="350" width="18" height="70" rx="9" fill="#6b7280"/>`,
};
const productPhoto = (key) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800">${PRODUCTS[key]}</svg>`)).jpeg({ quality: 90 }).toBuffer();
const addOffer = db.prepare(`INSERT INTO offers (job_id, platform, item_id, shop_id, product_name, shop_name, price, original_price, discount_rate,
  commission_rate, commission, sales, rating, product_url, affiliate_url, period_end, checked_at, created_at)
  VALUES (@job_id, 'shopee', @item_id, @shop_id, @product_name, @shop_name, @price, @original_price, @discount_rate,
  @commission_rate, @commission, @sales, @rating, @product_url, @affiliate_url, @period_end, @checked_at, @created_at)`);
const template = "🔥 *{titulo}*\n\n💰 *R$ {preco}*\n🏷️ {desconto}% OFF\n⭐ Nota {avaliacao} · {vendidos} vendidos\n\n🛒 Compre aqui: {link}";
async function offer(o, n) {
  const photo = await productPhoto(o.photo);
  const data = {
    item_id: String(23000000000 + n), shop_id: String(400000 + n), product_name: o.name, shop_name: o.shop, price: o.price,
    original_price: o.discount ? Math.round((o.price / (1 - o.discount / 100)) * 100) / 100 : null, discount_rate: o.discount || null,
    commission_rate: o.rate, commission: Math.round(o.price * o.rate * 100) / 100, sales: o.sales, rating: o.rating,
    product_url: `https://shopee.com.br/product/${400000 + n}/${23000000000 + n}`, affiliate_url: `https://s.shopee.com.br/demo${n}`,
  };
  const image = await saveImage(o.card ? await renderOfferCard(photo, data, { brandName: "Achadinhos da Central", label: "ACHADINHO" }) : photo);
  const id = insertJob.run({
    title: shortTitle(o.name, 46), company: null, location: null, text: applyTemplate(template, data), image,
    status: o.status || "active", created_by: adminId, created_at: iso(o.updatedH - 2), updated_at: iso(o.updatedH),
    source: "shopee", source_username: null, source_url: data.product_url, source_posted_at: null, source_caption: null,
    image_hash: null, duplicate_of: null,
  }).lastInsertRowid;
  db.prepare("UPDATE jobs SET kind = 'offer' WHERE id = ?").run(id);
  addOffer.run({ ...data, job_id: id, period_end: iso(24 * 20), checked_at: iso(o.updatedH), created_at: iso(o.updatedH - 2) });
  return id;
}
ids.fone = await offer({ photo: "fone", name: "Fone de Ouvido Bluetooth sem Fio com Cancelamento de Ruído e Case Carregador", shop: "Loja Som Total", price: 89.9, discount: 40, rate: 0.08, sales: 12450, rating: 4.8, card: true, updatedH: -1 }, 1);
ids.airfryer = await offer({ photo: "airfryer", name: "Fritadeira Elétrica Air Fryer 4L Antiaderente com Timer", shop: "Casa & Cozinha Oficial", price: 279.9, discount: 22, rate: 0.06, sales: 3810, rating: 4.9, updatedH: -3 }, 2);
ids.garrafa = await offer({ photo: "garrafa", name: "Garrafa Térmica Inox 1L Mantém Gelado 24h", shop: "Aventura Outdoor", price: 49.9, discount: 0, rate: 0.1, sales: 8920, rating: 4.7, updatedH: -6 }, 3);
ids.potes = await offer({ photo: "potes", name: "Kit 3 Potes Herméticos de Vidro com Tampa de Bambu", shop: "Organiza Já", price: 64.9, discount: 35, rate: 0.12, sales: 15200, rating: 4.8, card: true, updatedH: -20 }, 4);
ids.relogio = await offer({ photo: "relogio", name: "Smartwatch Esportivo com Monitor Cardíaco e Notificações", shop: "Tech Fit Store", price: 119.9, discount: 52, rate: 0.07, sales: 6400, rating: 4.6, updatedH: -30 }, 5);
const offerTargets = [[5, "sent"], [6, "sent"], [1, "sent"]];
post(ids.potes, -18, "sent", offerTargets);
post(ids.fone, 3, "scheduled", [[5, "pending"], [6, "pending"]]);
db.prepare("UPDATE posts SET kind = 'offer' WHERE job_id IN (?, ?)").run(ids.potes, ids.fone);

for (let d = 20; d >= 0; d--) {
  const plan = [["job_text", 3 + Math.floor(rnd() * 6)], ["card", Math.floor(rnd() * 4)], ["post_text", rnd() < 0.35 ? 1 : 0], ["card_post", rnd() < 0.25 ? 1 : 0], ["enhance", rnd() < 0.15 ? 1 : 0], ["offer_text", rnd() < 0.4 ? 1 : 0]];
  for (const [op, n] of plan) {
    for (let i = 0; i < n; i++) {
      const at = new Date(now - d * 86400_000 - rnd() * 10 * 3600_000).toISOString();
      const who = rnd() < 0.7 ? adminId : admin2Id;
      if (op === "enhance") {
        addUsage.run(at, "openai", "gpt-image-1", op, 70, 6240, 1100, (70 * 5 + 1100 * 10 + 6240 * 40) / 1e6, null);
      } else {
        const input = Math.round(op === "job_text" ? 1400 + rnd() * 1000 : 800 + rnd() * 400);
        const output = Math.round(260 + rnd() * 320);
        addUsage.run(at, "anthropic", "claude-opus-5-5", op, input, output, 0, (input * 4 + output * 20) / 1e6, who);
      }
    }
  }
}

// Match: vagas do Mascote para revisar e o progresso dos últimos dias
const addCityTag = db.prepare("INSERT INTO tags (name) VALUES (?) ON CONFLICT DO NOTHING");
for (const [i, [title, company, location, salary, color]] of [
  ["Auxiliar de Cozinha", "Restaurante Sabor da Praça", "Centro", "R$ 1.850,00", "#0f766e"],
  ["Atendente de Farmácia", "Farmácia Exemplo", "Jardim América", "", "#1d4ed8"],
  ["Estoquista", "Mercado Bom Preço", "Região Sul", "R$ 1.980,00", "#9a3412"],
  ["Técnico(a) de Enfermagem", "Clínica Bem Viver", "Centro", "R$ 2.900,00", "#7c3aed"],
  ["Motorista Entregador", "LogMax Distribuição", "Distrito Industrial", "", "#b91c1c"],
  ["Caixa de Loja", "Casa & Conforto", "Shopping Central", "R$ 1.900,00", "#334155"],
].entries()) {
  const id = await job({
    title, company, location, status: "review", source: "mascote", createdH: -6 + i, updatedH: -6 + i,
    text: text(title, [`🏢 *Empresa:* ${company}`, `📍 *Local:* ${location}`, ...(salary ? [`💰 *Salário:* ${salary}`] : []), "", "📋 *Requisitos:*", "• Ensino médio completo", "• Disponibilidade de horário"]),
    card: { headline: title, company, location, salary, highlights: ["Ensino médio completo", "Vale-transporte"], cta: "Envie seu currículo!" }, color,
  });
  addCityTag.run(location);
  db.prepare("INSERT INTO job_tags (job_id, tag_id) SELECT ?, id FROM tags WHERE name = ?").run(id, location);
  db.prepare("INSERT INTO mascote_items (key, job_id, status, title, payload, received_at) VALUES (?, ?, 'imported', ?, '{}', ?)").run(`demo-${id}`, id, title, iso(-6 + i));
}
const addReview = db.prepare("INSERT INTO match_reviews (job_id, admin_id, action, created_at) VALUES (?, ?, ?, ?)");
for (const [day, n] of [8, 12, 6, 14, 9, 11].entries()) {
  for (let i = 0; i < n; i++) addReview.run(1_000_000 + day * 100 + i, adminId, i % 3 ? "published" : "archived", iso(-24 * (6 - day)));
}

console.log(`Demo pronta em ${path.resolve(DATA_DIR)}`);
console.log("Login: demo@centraltedsp.local / demo12345 (os outros usuários da demo têm a mesma senha)");
fs.writeFileSync(path.join(DATA_DIR, "DEMO.txt"), "Banco de demonstração com dados fictícios.\n");
