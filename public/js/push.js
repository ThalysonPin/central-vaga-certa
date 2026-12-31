/** Notificações neste aparelho: permissão do navegador e inscrição no serviço de push. */
// O iPad se apresenta como Mac, mas com tela de toque
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1 && !/Android/.test(navigator.userAgent));
export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export const deviceName = () => {
  const ua = navigator.userAgent;
  if (ios) return /iPhone/.test(ua) ? "iPhone" : "iPad";
  if (/Android/.test(ua)) return "Android";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Navegador";
  return `${browser} no ${/Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "computador"}`;
};

// getRegistration, e não ready: ready nunca responde quando não há service worker
const subscription = async () => (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) || null;

/**
 * install: iPhone fora da Tela de Início · old: iPhone sem suporte · unsupported · denied: bloqueado no aparelho ·
 * off: pode ativar · on: ativo.
 */
export async function pushState() {
  if (!supported()) return { status: ios ? (isStandalone() ? "old" : "install") : "unsupported" };
  if (ios && !isStandalone()) return { status: "install" };
  if (Notification.permission === "denied") return { status: "denied" };
  const sub = Notification.permission === "granted" ? await subscription() : null;
  return sub ? { status: "on", endpoint: sub.endpoint } : { status: "off", asked: Notification.permission === "granted" };
}

const bytes = (base64url) => Uint8Array.from(atob(base64url.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const sameKey = (sub, key) => {
  const current = sub.options?.applicationServerKey;
  return !current || String(new Uint8Array(current)) === String(bytes(key));
};

/** Precisa ser chamado direto do toque no botão: o iPhone recusa o pedido de permissão fora dele. */
export async function enablePush(api) {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("As notificações não foram permitidas neste aparelho.");
  await navigator.serviceWorker.register("/sw.js");
  const [registration, { publicKey }] = await Promise.all([navigator.serviceWorker.ready, api("/push")]);
  let sub = await registration.pushManager.getSubscription();
  if (sub && !sameKey(sub, publicKey)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ||= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
  return api("/push/subscriptions", { method: "POST", body: { ...sub.toJSON(), device: deviceName() } });
}

export async function disablePush(api) {
  const sub = supported() ? await subscription() : null;
  if (!sub) return;
  // A inscrição do navegador sai mesmo se o servidor não responder: sem ela, nenhum aviso chega
  await Promise.allSettled([api("/push/subscriptions", { method: "DELETE", body: { endpoint: sub.endpoint } }), sub.unsubscribe()]);
}

/** Ao abrir o sistema: confirma a inscrição para quem entrou e desfaz a que foi removida por outro aparelho. */
export async function syncPush(api) {
  const sub = supported() && Notification.permission === "granted" ? await subscription() : null;
  if (!sub) return;
  navigator.serviceWorker.register("/sw.js").catch(() => {}); // busca a versão nova do service worker, se houver
  try {
    await api("/push/subscriptions", { method: "POST", body: { ...sub.toJSON(), device: deviceName(), sync: true } });
  } catch (err) {
    if (err.status === 404) await sub.unsubscribe();
  }
}
