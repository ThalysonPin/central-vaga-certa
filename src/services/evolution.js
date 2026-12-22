import { getSetting } from "../settings.js";

export class EvolutionError extends Error {
  constructor(message, upstreamStatus) {
    super(message);
    this.upstreamStatus = upstreamStatus;
    this.status = upstreamStatus ? 502 : 400; // nunca repassa 401 da Evolution (derrubaria a sessão do painel)
  }
}

function config() {
  const url = getSetting("evolution_url").replace(/\/+$/, "");
  const apiKey = getSetting("evolution_api_key");
  const instance = getSetting("evolution_instance");
  const version = getSetting("evolution_version") || "v2";
  if (!url || !apiKey || !instance) {
    throw new EvolutionError(
      "Evolution API não configurada. Preencha URL, API Key e instância em Configurações."
    );
  }
  return { url, apiKey, instance: encodeURIComponent(instance), version };
}

async function request(method, path, body) {
  const { url, apiKey } = config();
  let res;
  try {
    res = await fetch(`${url}${path}`, {
      method,
      headers: { "Content-Type": "application/json", apikey: apiKey },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    throw new EvolutionError(`Não foi possível conectar à Evolution API: ${err.message}`);
  }
  const raw = await res.text();
  let data;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = raw;
  }
  if (!res.ok) {
    const detail =
      (data && (data.response?.message || data.message || data.error)) || raw || res.statusText;
    throw new EvolutionError(
      `Evolution API respondeu ${res.status}: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`,
      res.status
    );
  }
  return data;
}

export async function connectionState() {
  const { instance } = config();
  const data = await request("GET", `/instance/connectionState/${instance}`);
  const state = data?.instance?.state || data?.state || "desconhecido";
  return { state, raw: data };
}

/** Dados da instância, com a última desconexão registrada pela Evolution (v2). */
export async function fetchInstance() {
  const { instance } = config();
  const data = await request("GET", `/instance/fetchInstances?instanceName=${instance}`);
  const info = (Array.isArray(data) ? data[0] : data) || {};
  return {
    supported: "disconnectionReasonCode" in info,
    name: info.name || decodeURIComponent(instance),
    state: info.connectionStatus || "desconhecido",
    owner: String(info.ownerJid || "").split("@")[0],
    disconnectedAt: info.disconnectionAt || null,
    reasonCode: Number(info.disconnectionReasonCode) || null,
  };
}

export async function fetchGroups() {
  const { instance } = config();
  const data = await request("GET", `/group/fetchAllGroups/${instance}?getParticipants=false`);
  const list = Array.isArray(data) ? data : data?.groups || [];
  return list
    .filter((g) => g && g.id)
    .map((g) => ({ jid: g.id, name: g.subject || g.id, size: g.size ?? null }));
}

export async function sendText(number, text) {
  const { instance, version } = config();
  const body =
    version === "v1"
      ? { number, options: { delay: 1200, presence: "composing" }, textMessage: { text } }
      : { number, text, delay: 1200 };
  return request("POST", `/message/sendText/${instance}`, body);
}

export async function sendImage(number, base64, caption) {
  const { instance, version } = config();
  const media = { mediatype: "image", mimetype: "image/jpeg", caption, media: base64, fileName: "vaga.jpg" };
  const body =
    version === "v1"
      ? { number, options: { delay: 1200 }, mediaMessage: media }
      : { number, ...media, delay: 1200 };
  return request("POST", `/message/sendMedia/${instance}`, body);
}

export function messageId(result) {
  return result?.key?.id || result?.message?.key?.id || null;
}
