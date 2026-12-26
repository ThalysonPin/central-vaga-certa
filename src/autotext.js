import { db, nowIso } from "./db.js";
import { generatePostText } from "./services/ai.js";
import { readImageBase64 } from "./services/images.js";
import { resolveTemplate } from "./templates.js";

/**
 * Texto automático das vagas do Mascote: cada vaga nova já chega à revisão com o texto escrito pela IA,
 * usando o modelo de descrição padrão (Modelos de IA) ou, sem ele, o prompt padrão do sistema.
 *
 * A geração roda em segundo plano para não segurar a resposta ao n8n. O andamento fica em jobs.ai_text
 * (pending | done | failed), então uma reinicialização do servidor continua de onde parou.
 */
const PARALLEL = 3;
const MAX_TRIES = 4;
const RETRY_SECONDS = 60;

/** Marca a vaga para receber o texto. Só vagas em revisão com o texto original intacto. */
const REWRITABLE = "source = 'mascote' AND status = 'review' AND text = COALESCE(source_caption, '')";

/** Coloca na fila uma vaga (id) ou todas as que ainda estão com o texto original. Retorna quantas entraram. */
export function requestAutoText(jobId = null) {
  const info = db
    .prepare(
      `UPDATE jobs SET ai_text = 'pending', ai_text_error = NULL, ai_text_tries = 0
       WHERE ${REWRITABLE} AND COALESCE(ai_text, '') NOT IN ('pending', 'done')${jobId ? " AND id = ?" : ""}`
    )
    .run(...(jobId ? [jobId] : []));
  if (info.changes) triggerAutoText();
  return info.changes;
}

/** Quantas vagas em revisão estão sem o texto da IA e quantas estão na fila. */
export function autoTextStatus() {
  return db
    .prepare(
      `SELECT COALESCE(SUM(COALESCE(ai_text, '') NOT IN ('pending', 'done')), 0) AS missing,
              COALESCE(SUM(ai_text = 'pending'), 0) AS pending
       FROM jobs WHERE ${REWRITABLE}`
    )
    .get();
}

async function writeText(job) {
  const template = resolveTemplate("text", "job");
  const result = await generatePostText({
    imageBase64: job.image ? readImageBase64(job.image) : null,
    text: job.text,
    template,
  });
  const text = String(result.text || "").trim();
  if (!text) throw new Error("A IA não retornou o texto.");
  // A vaga pode ter sido editada, aprovada ou arquivada enquanto a IA escrevia: nesse caso, não mexe nela.
  const saved = db
    .prepare(
      `UPDATE jobs SET text = ?, company = COALESCE(NULLIF(company, ''), NULLIF(?, '')),
         location = COALESCE(NULLIF(location, ''), NULLIF(?, '')), ai_text = 'done', ai_text_error = NULL, updated_at = ?
       WHERE id = ? AND ${REWRITABLE}`
    )
    .run(text, String(result.company || "").trim(), String(result.location || "").trim(), nowIso(), job.id);
  if (!saved.changes) db.prepare("UPDATE jobs SET ai_text = NULL WHERE id = ? AND ai_text = 'pending'").run(job.id);
}

let running = false;
let again = false;

async function run() {
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    // Vagas editadas ou já revisadas saem da fila sem gastar IA.
    db.prepare(`UPDATE jobs SET ai_text = NULL WHERE ai_text = 'pending' AND NOT (${REWRITABLE})`).run();
    const queue = db.prepare("SELECT * FROM jobs WHERE ai_text = 'pending' ORDER BY id DESC").all();
    let done = 0;
    let stop = false;
    const worker = async () => {
      while (queue.length && !stop) {
        const job = queue.shift();
        if (!db.prepare(`SELECT 1 FROM jobs WHERE id = ? AND ai_text = 'pending' AND ${REWRITABLE}`).get(job.id)) continue;
        try {
          await writeText(job);
          done++;
        } catch (err) {
          // 4xx (sem chave, conteúdo recusado) não melhora tentando de novo; limite de uso e falhas de rede, sim.
          const transient = err.status === 429 || !(err.status >= 400 && err.status < 500);
          const tries = job.ai_text_tries + 1;
          const failed = !transient || tries >= MAX_TRIES;
          db.prepare("UPDATE jobs SET ai_text = ?, ai_text_error = ?, ai_text_tries = ? WHERE id = ? AND ai_text = 'pending'").run(
            failed ? "failed" : "pending",
            String(err.message).slice(0, 300),
            tries,
            job.id
          );
          console.error(`[mascote] texto da vaga #${job.id}: ${err.message}`);
          if (err.status === 429) stop = true; // espera o próximo ciclo
        }
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    if (done) console.log(`[mascote] texto gerado para ${done} vaga(s)`);
  } catch (err) {
    console.error("[mascote]", err);
  } finally {
    running = false;
  }
  if (again) {
    again = false;
    triggerAutoText();
  }
}

export function triggerAutoText() {
  setImmediate(run);
}

export function startAutoText() {
  setInterval(run, RETRY_SECONDS * 1000);
  run();
}
