// Service worker: deixa a plataforma instalável e recebe as notificações push.
const VERSAO = "hf-v2";
const ARQUIVOS = [
  "./", "index.html", "css/estilo.css", "manifest.webmanifest",
  "js/app.js", "js/api.js", "js/config.js", "js/demo.js", "js/ui.js", "js/grafico.js", "js/aluno.js", "js/professora.js", "js/notificacoes.js",
  "img/foguete.svg", "img/icone-192.png", "img/badge-96.png", "img/professora.jpg", "img/professora-rosto.jpg",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))));
  self.clients.claim();
});

// Sempre tenta a versão mais nova; sem internet, usa a cópia salva.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      const copia = r.clone();
      caches.open(VERSAO).then((c) => c.put(e.request, copia)).catch(() => {});
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch { d = { titulo: "Tutoria de Redação", corpo: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.titulo || "Tutoria de Redação", {
    body: d.corpo || "",
    icon: "img/icone-192.png",
    badge: "img/badge-96.png",
    tag: d.id ? "n" + d.id : undefined,
    data: { link: d.link || "#/" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const destino = new URL("./" + (e.notification.data?.link || "#/"), self.registration.scope).href;
  e.waitUntil((async () => {
    const janelas = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const j of janelas) {
      if (j.url.startsWith(self.registration.scope)) { await j.focus(); j.navigate(destino).catch(() => j.postMessage({ abrir: e.notification.data?.link })); return; }
    }
    await clients.openWindow(destino);
  })());
});
