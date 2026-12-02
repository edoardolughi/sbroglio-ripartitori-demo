// «Registra» l'app mentre la si usa, per il video di lancio: per ogni scena una sequenza di fotogrammi
// (motore di Safari, schermo iPhone 390×844 a densità 2 = 780×1688), con la durata di ogni fotogramma
// e i punti toccati (per il cerchio del tocco). Uscita: sequenze/<scena>/NNN.png + info.json.
// Uso: node strumenti/video-presentazione/registra.mjs (prima una volta schermate.mjs, che crea la foto di prova schermate/termosifone.jpg)
// Poi: swift monta-lancio.swift copione-lancio.json uscita.mp4 musica.mp3
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || "0";
const qui = path.dirname(fileURLToPath(import.meta.url));
const radice = path.resolve(qui, "../..");
const require = createRequire(import.meta.url);
const { webkit, devices } = require("playwright");
const DPR = 2;
const base = path.join(qui, "sequenze");
fs.rmSync(base, { recursive: true, force: true }); fs.mkdirSync(base, { recursive: true });

const tipi = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  const f = path.join(radice, p); if (!f.startsWith(radice) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { "Content-Type": tipi[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const B = "http://127.0.0.1:" + server.address().port + "/";
const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 844 }, deviceScaleFactor: DPR,
  permissions: ["geolocation"], geolocation: { latitude: 44.35, longitude: 11.71, accuracy: 12 }, locale: "it-IT" });
await ctx.addInitScript(() => { navigator.canShare = () => true; navigator.share = async () => {}; });
const page = await ctx.newPage();
const pausa = (ms) => page.waitForTimeout(ms);

// per il video: niente scritte della demo, niente cursore lampeggiante nei campi
const pulisci = () => page.evaluate(() => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) n.nodeValue = n.nodeValue.replace(/ \((inventato|esempio|prova)\)/g, "");
  document.querySelectorAll("#montaggio p.sotto").forEach((p) => { if (/da confermare/.test(p.textContent)) p.remove(); });
  document.querySelectorAll("p.sotto").forEach((p) => { p.innerHTML = p.innerHTML.replace(/ Nella demo non parte niente da solo:[^.]*\./, ""); });
  const d = document.querySelector(".demo-nota"); if (d) d.style.visibility = "hidden";
  if (!document.getElementById("__senzacursore")) { const s = document.createElement("style"); s.id = "__senzacursore"; s.textContent = "*{caret-color:transparent!important} input:focus,select:focus,textarea:focus{outline:none!important} ::selection{background:transparent!important} input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none!important;display:none!important} .barra{background:#fff!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}"; document.head.appendChild(s); }
});

let seq = null;
function inizia(nome) { seq = { nome, dir: path.join(base, nome), frames: [], tocchi: [], t: 0, zoom: null, scorri: null, percorso: null }; fs.mkdirSync(seq.dir); }
async function foto(durata, { pieno = false } = {}) {
  await pulisci();
  const file = String(seq.frames.length).padStart(3, "0") + ".png";
  await page.screenshot({ path: path.join(seq.dir, file), fullPage: pieno });
  seq.frames.push({ file, durata }); seq.t += durata;
}
async function centro(loc) { const b = await loc.boundingBox(); return { x: (b.x + b.width / 2) * DPR, y: (b.y + b.height / 2) * DPR }; }
// tocco: il cerchio compare un attimo prima del cambio di schermata
async function tocca(loc, durataDopo) {
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  const c = await centro(loc);
  seq.tocchi.push({ t: Math.max(0, seq.t - 0.18), x: c.x, y: c.y });
  await loc.tap(); await pausa(250);
  await foto(durataDopo);
}
async function scrive(loc, testo, passo = 0.075) {
  const c = await centro(loc); seq.tocchi.push({ t: Math.max(0, seq.t - 0.15), x: c.x, y: c.y });
  await loc.focus();
  for (const ch of testo) { await page.keyboard.type(ch); await foto(passo); }
}
async function segnaZoom(sel) {
  seq.zoom = await page.evaluate(([q, d]) => { const el = document.querySelector(q); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x * d, y: b.y * d, w: b.width * d, h: b.height * d }; }, [sel, DPR]);
}
async function chiudi() { fs.writeFileSync(path.join(seq.dir, "info.json"), JSON.stringify({ frames: seq.frames, tocchi: seq.tocchi, zoom: seq.zoom, scorri: seq.scorri, percorso: seq.percorso, testata: await page.evaluate((d) => document.querySelector(".barra").getBoundingClientRect().height * d, DPR), densita: DPR }, null, 1)); console.log("✓ " + seq.nome + " · " + seq.frames.length + " fotogrammi · " + seq.t.toFixed(2) + " s · " + seq.tocchi.length + " tocchi"); }
const scorriA = async (sel, margine) => { await page.evaluate(([s, m]) => { const el = document.querySelector(s); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - m); }, [sel, margine]); await pausa(150); };

// ── dati di partenza
await page.goto(B);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem("sbroglio-tecnico", "Marco Rinaldi"); localStorage.setItem("sbroglio-tema", "sear"); });
await page.reload(); await pausa(500);
await page.getByRole("button", { name: "Prova con lavori già a metà" }).tap(); await pausa(900);

// 1 · cantiere: una pagina lunga che il video fa scorrere
inizia("cantiere"); await page.goto(B + "#/cantiere/c1"); await pausa(500); await foto(1, { pieno: true });
seq.scorri = await page.evaluate((d) => { const h = [...document.querySelectorAll("h2,h3,.titoletto,p")].find((x) => /^\s*Scala A\s*$/i.test(x.textContent)); const y = h ? h.getBoundingClientRect().top + scrollY : 600; return Math.max(0, (y - 160) * d); }, DPR); await chiudi();

// 2 · conta: 2 → 3 → 4 con il «+», poi «Inizia il rilievo»
inizia("conta"); await page.goto(B + "#/app/c1/a5"); await pausa(400);
await page.locator("#contati").fill("2"); await page.evaluate(() => document.activeElement.blur()); await foto(0.45); await segnaZoom("#contati");
await tocca(page.getByRole("button", { name: "Uno in più" }), 0.4);
await tocca(page.getByRole("button", { name: "Uno in più" }), 0.45);
await tocca(page.getByRole("button", { name: "Inizia il rilievo" }), 0.9); await chiudi();

// 3 · misura: le cifre si scrivono, compare il punto di montaggio
inizia("misura"); await page.goto(B + "#/term/c1/a5/nuovo"); await pausa(400);
await page.getByRole("button", { name: "Soggiorno", exact: true }).tap(); await page.locator("#tipo").selectOption("acciaio-tubolare");
await scorriA("#h", 150); await foto(0.3);
await scrive(page.locator("#h"), "680"); await foto(0.2);
await scrive(page.locator("#l"), "552"); await scrive(page.locator("#p"), "95");
await page.evaluate(() => document.activeElement.blur()); await foto(0.8); await segnaZoom("#montaggio"); await chiudi();

// 4 · leggi: la matricola si scrive e diventa verde
inizia("leggi"); await scorriA("#codice", 170); await foto(0.25);
await scrive(page.locator("#codice"), "56324150", 0.07);
await page.evaluate(() => document.activeElement.blur()); await foto(0.9); await segnaZoom(".campo-codice"); await chiudi();

// 5 · fotografa: «Fai la foto» e compare il termosifone con la dima
inizia("fotografa"); await scorriA('label[for="foto"]', 260); await foto(0.5);
const jpg = path.join(qui, "schermate", "termosifone.jpg");
{ const c = await centro(page.locator('label[for="foto"]')); seq.tocchi.push({ t: seq.t - 0.18, x: c.x, y: c.y }); }
await page.locator("#foto").setInputFiles(jpg); await pausa(800); await foto(1.2); await segnaZoom("#anteprima"); await chiudi();

// 6 · firma: la firma si traccia col dito
await page.getByRole("button", { name: "Salva il termosifone" }).tap(); await pausa(400);
await page.goto(B + "#/app/c1/a4"); await pausa(400);
await page.getByRole("button", { name: "Ho finito prima: chiudi l'appartamento" }).tap(); await pausa(300);
await page.locator("#nota-conti").fill("Camera chiusa a chiave"); await page.locator("label.spunta").tap();
await page.getByRole("button", { name: "Fatto: fai firmare la manleva" }).tap(); await pausa(400);
await page.locator("#nome").fill("Giulia Neri"); await page.getByRole("button", { name: "Firma", exact: true }).tap(); await pausa(400);
inizia("firma"); await foto(0.3);
const b = await page.locator("#tela").boundingBox();
const punti = [];
for (let i = 0; i <= 60; i++) { const u = i / 60; punti.push([40 + u * 250, 95 + Math.sin(u * 13) * 22 * (1 - u * 0.4) + Math.sin(u * 31) * 6]); }
await page.mouse.move(b.x + punti[0][0], b.y + punti[0][1]); await page.mouse.down();
seq.tocchi.push({ t: seq.t - 0.1, x: (b.x + punti[0][0]) * DPR, y: (b.y + punti[0][1]) * DPR, trascina: true });
const t0 = seq.t; // il fotogramma che parte a t0 mostra l'inchiostro fino al punto 4: il dito è lì in quel momento
seq.percorso = [{ t: t0 - 0.06, x: (b.x + punti[0][0]) * DPR, y: (b.y + punti[0][1]) * DPR }];
for (let i = 1; i < punti.length; i++) { await page.mouse.move(b.x + punti[i][0], b.y + punti[i][1]); seq.percorso.push({ t: t0 + (i - 4) * 0.015, x: (b.x + punti[i][0]) * DPR, y: (b.y + punti[i][1]) * DPR }); if (i % 4 === 0) await foto(0.06); }
await page.mouse.up(); await foto(0.7); await chiudi();
await page.getByRole("button", { name: "Annulla" }).tap(); await pausa(300);

// 7 · assente: un tocco sul motivo, l'appartamento diventa rosso
inizia("assente"); await page.goto(B + "#/app/c1/a6"); await pausa(400); await foto(0.35);
await tocca(page.getByRole("button", { name: "Non c'è nessuno: assente" }), 0.55);
seq.tocchi.push({ t: seq.t - 0.18, ...(await centro(page.getByRole("button", { name: "Non c'era nessuno" }))) });
await page.getByRole("button", { name: "Non c'era nessuno" }).tap(); await pausa(1500);
await page.evaluate(() => window.scrollTo(0, 0)); await foto(1.0);
await page.evaluate(() => { const c = [...document.querySelectorAll(".scheda")].find((x) => /Verbale di passaggio/.test(x.textContent)); if (c) c.id = "scheda-verbale"; });
await segnaZoom("#scheda-verbale"); await chiudi();

// 8 · senza rete
inizia("rete"); await page.goto(B + "#/cantiere/c1"); await pausa(400); await foto(0.45);
await tocca(page.locator("#rete"), 1.0); await segnaZoom("#rete"); await chiudi();
await page.locator("#rete").tap(); await pausa(300);

// 9 · ufficio: «Segna come controllato» e il passo avanza
inizia("ufficio"); await page.goto(B + "#/ufficio/c3"); await pausa(500); await foto(0.5);
await tocca(page.getByRole("button", { name: "Segna come controllato" }), 1.0); await segnaZoom(".scheda.passi"); await chiudi();

// 10 · EQUO: la pagina di «Manda tutto», lunga, da far scorrere
inizia("equo"); await page.goto(B + "#/manda/c3"); await pausa(800); await foto(1, { pieno: true });
seq.scorri = await page.evaluate((d) => { const h = [...document.querySelectorAll("h2")].find((x) => /Foglio per EQUO/.test(x.textContent)); return Math.max(0, (h.getBoundingClientRect().top + scrollY - 90) * d); }, DPR); await chiudi();

await browser.close(); server.close();
