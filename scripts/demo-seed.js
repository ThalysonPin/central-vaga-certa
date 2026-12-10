// Popula um banco NOVO com dados fictícios para demonstração e capturas de tela.
// Uso: DATA_DIR=./demo-data node scripts/demo-seed.js && DATA_DIR=./demo-data npm start
// Login da demo: demo@centralvagacerta.local / demo12345

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { DATA_DIR } from "../src/config.js";
import { db } from "../src/db.js";
import { hashPassword } from "../src/auth.js";
import { renderCard } from "../src/services/card.js";
import { saveImage, imageHash } from "../src/services/images.js";
import { setSetting } from "../src/settings.js";

if (db.prepare("SELECT COUNT(*) AS n FROM admins").get().n > 0) {
  console.error(`O banco em ${DATA_DIR} já tem dados. Use um DATA_DIR vazio para a demonstração.`);
  process.exit(1);
}

const now = Date.now();
const iso = (hours) => new Date(now + hours * 3600_000).toISOString();

const adminId = db
  .prepare("INSERT INTO admins (name, email, password_hash) VALUES (?, ?, ?)")
  .run("Admin Demo", "demo@centralvagacerta.local", hashPassword("demo12345")).lastInsertRowid;
db.prepare("INSERT INTO admins (name, email, password_hash) VALUES (?, ?, ?)").run(
  "Equipe de Conteúdo",
  "conteudo@centralvagacerta.local",
  hashPassword("demo12345")
);

setSetting("evolution_url", process.env.DEMO_EVOLUTION_URL || "http://localhost:8099");
setSetting("evolution_api_key", "demo-key");
setSetting("evolution_instance", "central-vaga-certa");
setSetting("message_footer", "📄 Currículo não passa nos filtros? Adapte o seu para a vaga em minutos 👉 vagacerta.tedsptech.com");

const groups = [
  ["120363000000000101@g.us", "Vagas Centro • Oficial", 1024, 1],
  ["120363000000000102@g.us", "Empregos Região Sul", 876, 1],
  ["120363000000000103@g.us", "Vagas Indústria & Logística", 642, 1],
  ["120363000000000104@g.us", "Primeiro Emprego", 455, 1],
  ["120363000000000105@g.us", "Grupo interno da equipe", 8, 0],
];
const addGroup = db.prepare("INSERT INTO wa_groups (jid, name, size, enabled) VALUES (?, ?, ?, ?)");
for (const g of groups) addGroup.run(...g);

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

console.log(`Demo pronta em ${path.resolve(DATA_DIR)}`);
console.log("Login: demo@centralvagacerta.local / demo12345");
fs.writeFileSync(path.join(DATA_DIR, "DEMO.txt"), "Banco de demonstração com dados fictícios.\n");
