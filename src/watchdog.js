import { db, nowIso } from "./db.js";
import { getSetting } from "./settings.js";
import { fetchInstance, sendText } from "./services/evolution.js";

/**
 * Vigia do WhatsApp.
 *
 * Quando o número é desconectado (401) e pareado de novo, a Evolution pode manter as sessões de criptografia
 * da identidade antiga. Os envios seguintes saem como "enviados", mas os membros do grupo veem
 * "Aguardando mensagem". Aqui detectamos o novo pareamento e avisamos um número no WhatsApp.
 *
 * O aviso sai pelo mesmo número vigiado: só dá para enviar depois que ele volta a conectar. Como o primeiro
 * aviso pode sofrer do mesmo defeito, um segundo é enviado em seguida (a sessão costuma ser refeita no meio).
 */
const CHECK_SECONDS = 30;
const SECOND_ALERT_SECONDS = 60;
const MAX_ATTEMPTS = 5; // evita repetir avisos se a Evolution enviar, mas responder com erro
const LOGGED_OUT = 401;

const getStmt = db.prepare("SELECT value FROM monitor_state WHERE key = 'whatsapp'");
const setStmt = db.prepare(
  "INSERT INTO monitor_state (key, value) VALUES ('whatsapp', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
);
const load = () => JSON.parse(getStmt.get()?.value || "{}");
const save = (state) => setStmt.run(JSON.stringify(state));

/** Número brasileiro ou internacional só com dígitos; "" se vazio, null se inválido. */
export function normalizePhone(value) {
  const digits = String(value || "").replace(/\D/g, "").replace(/^0+/, "");
  if (!digits) return "";
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits.length >= 12 && digits.length <= 15 ? digits : null;
}

/** Mesmo número, ignorando o nono dígito (o WhatsApp guarda contas antigas sem ele). */
function samePhone(a, b) {
  const key = (n) => n.slice(0, 4) + n.slice(-8);
  return Boolean(a && b) && key(a) === key(b);
}

function alertText(instance, second) {
  const when = new Date(instance.disconnectedAt).toLocaleString("pt-BR", {
    timeZone: "America/Campo_Grande",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  return [
    `⚠️ *${getSetting("brand_name")}*${second ? " (2º aviso)" : ""}`,
    `O WhatsApp "${instance.name}" foi desconectado em ${when} (horário de MS) e conectado de novo.`,
    'As próximas publicações podem aparecer como "Aguardando mensagem" para os membros do grupo.',
    "Evite publicar até limpar as chaves antigas na Evolution.",
  ].join("\n\n");
}

export async function checkWhatsapp(now = Date.now()) {
  const state = load();
  const number = normalizePhone(getSetting("alert_whatsapp"));
  if (!number || !getSetting("evolution_url") || !getSetting("evolution_api_key") || !getSetting("evolution_instance")) {
    if (Object.keys(state).length) save({}); // desligado: ao ligar de novo, começa do estado atual
    return;
  }
  try {
    const instance = await fetchInstance();
    if (!instance.supported) throw new Error("Esta versão da Evolution API não informa as desconexões.");
    const open = instance.state === "open";
    const logout = instance.reasonCode === LOGGED_OUT ? instance.disconnectedAt : null;
    Object.assign(state, {
      instance: instance.name,
      state: instance.state,
      checkedAt: nowIso(),
      error: null,
      sameNumber: samePhone(instance.owner, number),
    });

    // Primeira verificação: uma desconexão antiga, já reconectada, não gera aviso.
    if (state.handled === undefined) state.handled = open ? logout : null;

    if (logout && logout !== state.handled) {
      if (state.pending !== logout) Object.assign(state, { pending: logout, attempts: 0 });
      if (open && state.attempts >= MAX_ATTEMPTS) {
        Object.assign(state, { handled: logout, pending: null });
        throw new Error("O número foi pareado de novo, mas não consegui enviar o aviso.");
      }
      if (open) {
        state.attempts++;
        if (state.firstFor !== logout) {
          await sendText(number, alertText(instance, false));
          Object.assign(state, { firstFor: logout, firstAt: now, alertedAt: nowIso(), attempts: 0 });
          console.log("[vigia] WhatsApp pareado de novo: aviso enviado");
        } else if (now - state.firstAt >= SECOND_ALERT_SECONDS * 1000) {
          await sendText(number, alertText(instance, true));
          Object.assign(state, { handled: logout, pending: null });
        } else {
          state.attempts--; // só esperando a hora do segundo aviso
        }
      }
    }
  } catch (err) {
    if (state.error !== err.message) console.error(`[vigia] ${err.message}`);
    Object.assign(state, { checkedAt: nowIso(), error: err.message });
  }
  save(state);
}

/** Situação do vigia para a tela de Configurações. */
export function watchdogStatus() {
  const { state, checkedAt, error, sameNumber, pending, alertedAt } = load();
  return { active: Boolean(normalizePhone(getSetting("alert_whatsapp"))), state, checkedAt, error, sameNumber, pending, alertedAt };
}

export async function sendTestAlert() {
  const number = normalizePhone(getSetting("alert_whatsapp"));
  if (!number) throw Object.assign(new Error("Preencha e salve o número que recebe os avisos."), { status: 400 });
  await sendText(number, `✅ *${getSetting("brand_name")}*: teste dos avisos do WhatsApp. Se o número for pareado de novo, o aviso chega aqui.`);
}

let running = false;
async function tick() {
  if (running) return;
  running = true;
  try {
    await checkWhatsapp();
  } catch (err) {
    console.error("[vigia]", err);
  } finally {
    running = false;
  }
}

export function startWatchdog() {
  setInterval(tick, CHECK_SECONDS * 1000);
  tick();
}
