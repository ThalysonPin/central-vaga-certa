// Só cuida das notificações. Não guarda páginas nem dados: o sistema sempre abre a versão publicada.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const openWindows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch {
    /* sem conteúdo legível: mostra o aviso genérico abaixo */
  }
  // Todo aviso recebido precisa aparecer na tela, ou o iPhone cancela a permissão
  const work = [
    self.registration.showNotification(data.title || "Central TEDSP", {
      body: data.body || "Há novidades na Central.",
      tag: data.tag || "aviso",
      renotify: true,
      lang: "pt-BR",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      data: { url: data.url || "/" },
    }),
    openWindows().then((list) => list.forEach((client) => client.postMessage({ type: "push", tag: data.tag }))),
  ];
  if (Number.isInteger(data.badge) && self.navigator.setAppBadge) work.push(self.navigator.setAppBadge(data.badge).catch(() => {}));
  event.waitUntil(Promise.all(work));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin);
  event.waitUntil(
    openWindows().then(async ([client]) => {
      if (!client) return self.clients.openWindow(url.href);
      await client.focus().catch(() => {});
      client.postMessage({ type: "open", hash: url.hash });
    })
  );
});
