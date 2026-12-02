/*
 * Service worker: tiene sul telefono i file dell'app e le librerie,
 * così l'app si apre e funziona anche in cantina senza rete.
 * Cambiare VERSIONE a ogni pubblicazione, così i telefoni prendono i file nuovi.
 */
const VERSIONE = "ripartitori-demo-8";
const FILE_APP = [
  "./",
  "index.html",
  "stile.css?v=8",
  "app.js?v=8",
  "regole.js?v=8",
  "azienda.js?v=8",
  "lib/zxing-0.20.0.min.js",
  "lib/jspdf-2.5.1.umd.min.js",
  "dati-demo.js?v=8",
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
