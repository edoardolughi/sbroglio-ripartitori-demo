/*
 * Service worker: tiene sul telefono i file dell'app e le librerie,
 * così l'app si apre e funziona anche in cantina senza rete.
 * Cambiare VERSIONE a ogni pubblicazione, così i telefoni prendono i file nuovi.
 */
const VERSIONE = "ripartitori-demo-14";
const FILE_APP = [
  "./",
  "index.html",
  "stile.css?v=14",
  "app.js?v=14",
  "regole.js?v=14",
  "azienda.js?v=14",
  "lib/zxing-0.20.0.min.js",
  "lib/jspdf-2.5.1.umd.min.js",
  "lib/jszip-3.10.1.min.js",
  "lib/open-sans/open-sans-latin-400-normal.woff2",
  "lib/open-sans/open-sans-latin-600-normal.woff2",
  "lib/open-sans/open-sans-latin-700-normal.woff2",
  "marchio/sear-logo.png",
  "guida/rilevare-un-termosifone.jpg",
  "dati-demo.js?v=14",
  "guida.js?v=14",
  "manifest.webmanifest",
  "icona.svg",
  "icona-180.png",
  "icona-512.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSIONE).then(function (c) { return c.addAll(FILE_APP); }));
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (nomi) {
      return Promise.all(nomi.filter(function (n) { return n !== VERSIONE; }).map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// Prima la rete (così si vedono le modifiche), poi la copia sul telefono se la rete manca.
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  // Video: li lascia al browser. Safari li chiede a pezzi (Range) e non li riproduce se il magazziniere
  // risponde con il file intero: per questo il video della guida su iPhone non partiva.
  if (e.request.headers.has("range") || /\.mp4(\?|$)/.test(e.request.url)) return;
  e.respondWith(
    fetch(e.request).then(function (risposta) {
      if (risposta && (risposta.ok || risposta.type === "opaque")) {
        const copia = risposta.clone();
        caches.open(VERSIONE).then(function (c) { c.put(e.request, copia); });
      }
      return risposta;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true });
    })
  );
});
