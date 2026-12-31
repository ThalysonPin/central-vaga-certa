import crypto from "node:crypto";
import { db } from "../db.js";
import { getSetting } from "../settings.js";

/**
 * Envio de notificações pelo padrão Web Push, o mesmo no iPhone (site na Tela de Início), no Android e no computador.
 * O conteúdo vai criptografado para o aparelho (RFC 8291): a Apple e o Google só transportam.
 */
const b64 = (buffer) => Buffer.from(buffer).toString("base64url");
const unb64 = (text) => Buffer.from(String(text || ""), "base64url");
const hmac = (key, data) => crypto.createHmac("sha256", key).update(data).digest();

// O endereço de envio vem do navegador: só aceita os serviços de push conhecidos, para o servidor não virar ponte
const PUSH_HOSTS = ["push.apple.com", "fcm.googleapis.com", "push.services.mozilla.com", "notify.windows.com"];

export function validSubscription(sub) {
  try {
    const url = new URL(sub.endpoint);
    const known = PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
    if (url.protocol !== "https:" || url.port || url.username || !known || sub.endpoint.length > 1000) return false;
    const key = unb64(sub.keys.p256dh);
    if (key.length !== 65 || key[0] !== 4 || unb64(sub.keys.auth).length !== 16) return false;
    crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: b64(key.subarray(1, 33)), y: b64(key.subarray(33)) }, format: "jwk" });
    return true;
  } catch {
    return false;
  }
}

/** Chaves que identificam este sistema nos serviços de push. Trocá-las invalidaria os aparelhos já inscritos. */
let vapid;
function vapidKeys() {
  if (vapid) return vapid;
  const row = db.prepare("SELECT value FROM monitor_state WHERE key = 'push_vapid'").get();
  let jwk = row ? JSON.parse(row.value) : null;
  if (!jwk) {
    jwk = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ format: "jwk" });
    db.prepare("INSERT INTO monitor_state (key, value) VALUES ('push_vapid', ?)").run(JSON.stringify(jwk));
  }
  vapid = {
    publicKey: b64(Buffer.concat([Buffer.from([4]), unb64(jwk.x), unb64(jwk.y)])),
    privateKey: crypto.createPrivateKey({ key: jwk, format: "jwk" }),
  };
  return vapid;
}
export const pushPublicKey = () => vapidKeys().publicKey;

// A Apple pede para não gerar uma assinatura nova a cada envio; ela vale por até 24 horas
const TOKEN_HOURS = 12;
const tokens = new Map();
function authorization(endpoint) {
  const { publicKey, privateKey } = vapidKeys();
  const aud = new URL(endpoint).origin;
  const cached = tokens.get(aud);
  if (cached && cached.until > Date.now()) return cached.value;
  const site = getSetting("public_url");
  const claims = {
    aud,
    exp: Math.floor(Date.now() / 1000) + TOKEN_HOURS * 3600,
    sub: /^https:\/\//.test(site) ? site : "https://localhost", // contato exigido pelo padrão: o endereço do próprio sistema
  };
  const data = [{ typ: "JWT", alg: "ES256" }, claims].map((part) => b64(JSON.stringify(part))).join(".");
  const signature = crypto.sign("sha256", Buffer.from(data), { key: privateKey, dsaEncoding: "ieee-p1363" });
  const value = `vapid t=${data}.${b64(signature)}, k=${publicKey}`;
  tokens.set(aud, { value, until: Date.now() + (TOKEN_HOURS / 2) * 3600_000 });
  return value;
}

/** Criptografa para o aparelho (aes128gcm). salt e privateKey só são passados no teste com o exemplo da RFC. */
export function encryptPayload(text, { p256dh, auth }, { salt = crypto.randomBytes(16), privateKey } = {}) {
  const ecdh = crypto.createECDH("prime256v1");
  if (privateKey) ecdh.setPrivateKey(privateKey);
  else ecdh.generateKeys();
  const mine = ecdh.getPublicKey();
  const theirs = unb64(p256dh);
  const one = Buffer.from([1]);
  const ikm = hmac(hmac(unb64(auth), ecdh.computeSecret(theirs)), Buffer.concat([Buffer.from("WebPush: info\0"), theirs, mine, one]));
  const prk = hmac(salt, ikm);
  const key = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), one])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), one])).subarray(0, 12);
  const cipher = crypto.createCipheriv("aes-128-gcm", key, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096);
  return Buffer.concat([salt, recordSize, Buffer.from([mine.length]), mine, body]);
}

const RETRY_MS = [5_000, 30_000];

/** Envia para um aparelho (linha de push_subscriptions). Retorna true se o serviço de push aceitou. */
export async function sendPush(sub, message, { topic, ttl = 24 * 3600, retries = RETRY_MS } = {}) {
  for (let attempt = 0; ; attempt++) {
    let error;
    try {
      const res = await fetch(sub.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Encoding": "aes128gcm",
          TTL: String(ttl),
          Urgency: "high",
          ...(topic ? { Topic: topic } : {}), // o aviso novo substitui o que ainda não foi entregue
          Authorization: authorization(sub.endpoint),
        },
        body: encryptPayload(JSON.stringify(message), sub),
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      });
      const detail = (await res.text().catch(() => "")).slice(0, 200);
      if (res.ok) {
        if (sub.last_error) db.prepare("UPDATE push_subscriptions SET last_error = NULL WHERE id = ?").run(sub.id);
        return true;
      }
      // Aparelho que desligou as notificações, apagou o site ou se inscreveu com outra chave
      if (res.status === 404 || res.status === 410 || /VapidPkHashMismatch/.test(detail)) {
        db.prepare("DELETE FROM push_subscriptions WHERE id = ?").run(sub.id);
        return false;
      }
      error = `O serviço de push respondeu ${res.status}${detail ? `: ${detail}` : ""}`;
      if (res.status < 500 && res.status !== 429) attempt = retries.length; // repetir daria o mesmo erro
    } catch (err) {
      error = `Sem resposta do serviço de push: ${err.cause?.message || err.message}`;
    }
    if (attempt >= retries.length) {
      db.prepare("UPDATE push_subscriptions SET last_error = ? WHERE id = ?").run(error, sub.id);
      console.warn(`[push] aparelho #${sub.id}: ${error}`);
      return false;
    }
    await new Promise((done) => setTimeout(done, retries[attempt]));
  }
}
