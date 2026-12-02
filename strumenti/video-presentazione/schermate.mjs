// Fotografa le schermate dell'app per il video di presentazione: motore di Safari, schermo da iPhone
// (390×844 punti, densità 3: 1170×2532 pixel), aspetto SEAR, dati inventati.
// Uso: node strumenti/video-presentazione/schermate.mjs   → strumenti/video-presentazione/schermate/*.png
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
const uscita = path.join(qui, "schermate");
fs.mkdirSync(uscita, { recursive: true });

const tipi = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  const f = path.join(radice, p); if (!f.startsWith(radice) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { "Content-Type": tipi[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const B = "http://127.0.0.1:" + server.address().port + "/";

const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 844 }, deviceScaleFactor: 3,
  permissions: ["geolocation"], geolocation: { latitude: 44.35, longitude: 11.71, accuracy: 12 }, locale: "it-IT" });
await ctx.addInitScript(() => { navigator.canShare = () => true; navigator.share = async () => {}; });
const page = await ctx.newPage();
const pausa = (ms) => page.waitForTimeout(ms);
// Per il video: niente «(inventato)», «(esempio)» e nota della demo (servono solo a chi prova la demo).
const pulisci = () => page.evaluate(() => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) n.nodeValue = n.nodeValue.replace(/ \((inventato|esempio|prova)\)/g, "");
  // le regole ancora da confermare con SEAR servono nella demo, non nel video
  document.querySelectorAll("#montaggio p.sotto").forEach((p) => { if (/da confermare/.test(p.textContent)) p.remove(); });
  const d = document.querySelector(".demo-nota"); if (d) d.style.visibility = "hidden";
  if (document.activeElement) document.activeElement.blur();
});
const riquadri = {};
// Coordinate (in pixel della schermata) dei punti su cui il video zooma.
const segna = async (nome, sel) => {
  const r = await page.evaluate((q) => { const el = document.querySelector(q); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x * 3, y: b.y * 3, w: b.width * 3, h: b.height * 3 }; }, sel);
  riquadri[nome] = r;
};
const foto = async (nome) => { await pulisci(); await pausa(350); await page.screenshot({ path: path.join(uscita, nome + ".png") }); console.log("✓ " + nome); };
const scorriA = async (sel, margine = 110) => { await page.evaluate(([s, m]) => { const el = document.querySelector(s); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - m); }, [sel, margine]); await pausa(150); };

// Una foto finta di termosifone (tubolare con la dima appoggiata), fatta dentro la pagina.
async function fotoTermosifone() {
  return Buffer.from(await page.evaluate(async () => {
    const cv = document.createElement("canvas"); cv.width = 1200; cv.height = 900; const g = cv.getContext("2d");
    const sf = g.createLinearGradient(0, 0, 0, 900); sf.addColorStop(0, "#e9e5dc"); sf.addColorStop(1, "#d6d0c4"); g.fillStyle = sf; g.fillRect(0, 0, 1200, 900);
    g.fillStyle = "#c4bcad"; g.fillRect(0, 770, 1200, 130);
    for (let i = 0; i < 12; i++) { const x = 170 + i * 72; const t = g.createLinearGradient(x, 0, x + 46, 0); t.addColorStop(0, "#ffffff"); t.addColorStop(0.6, "#f1f1ee"); t.addColorStop(1, "#dcdcd6"); g.fillStyle = t; g.fillRect(x, 170, 46, 570); }
    g.fillStyle = "#f6f6f3"; g.fillRect(150, 150, 900, 32); g.fillRect(150, 728, 900, 32);
    g.fillStyle = "#1c1c1c"; g.fillRect(430, 140, 340, 24); g.fillRect(586, 140, 28, 250);
    g.fillStyle = "#ffffff"; g.fillRect(562, 300, 76, 112); g.strokeStyle = "#9a9a9a"; g.lineWidth = 2; g.strokeRect(562, 300, 76, 112);
    g.fillStyle = "#0a428a"; g.fillRect(576, 318, 48, 18);
    return Array.from(new Uint8Array(await (await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.9))).arrayBuffer()));
  }));
}

await page.goto(B);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem("sbroglio-tecnico", "Marco Rinaldi"); localStorage.setItem("sbroglio-tema", "sear"); });
await page.reload(); await pausa(500);
await page.getByRole("button", { name: "Prova con lavori già a metà" }).tap(); await pausa(800);

// 1 · la lista del cantiere
await page.goto(B + "#/cantiere/c1"); await pausa(500); await foto("01-cantiere");
// 2 · conteggio (interno 5, mai aperto)
await page.goto(B + "#/app/c1/a5"); await pausa(400); await page.locator("#contati").fill("4"); await foto("02-conteggio");
await page.getByRole("button", { name: "Inizia il rilievo" }).tap(); await pausa(300);
// 3-5 · un termosifone completo
await page.goto(B + "#/term/c1/a5/nuovo"); await pausa(400);
await page.getByRole("button", { name: "Soggiorno", exact: true }).tap();
await page.locator("#tipo").selectOption("acciaio-tubolare");
await page.locator("#h").fill("680"); await page.locator("#l").fill("552"); await page.locator("#p").fill("95");
await page.locator("#elementi").fill("12"); await page.locator("#passo").fill("46");
await page.locator("#codice").fill("56324150");
const jpg = path.join(uscita, "termosifone.jpg"); fs.writeFileSync(jpg, await fotoTermosifone());
await page.locator("#foto").setInputFiles(jpg); await pausa(700);
await page.evaluate(() => window.scrollTo(0, 0)); await page.evaluate(() => document.activeElement && document.activeElement.blur());
await scorriA("h2", 20); await foto("03-stanza-tipo");
await scorriA("#h", 150); await foto("04-misure-montaggio"); await segna("04-montaggio", "#montaggio");
await scorriA("#codice", 160); await foto("05-matricola-foto"); await segna("05-matricola", ".campo-codice"); await segna("05-foto", "#anteprima");
await page.getByRole("button", { name: "Salva il termosifone" }).tap(); await pausa(500);
await page.evaluate(() => window.scrollTo(0, 0)); await foto("06-lista-termosifoni");
// 7 · firma col dito (interno 4: si chiude e si firma)
await page.goto(B + "#/app/c1/a4"); await pausa(400);
await page.getByRole("button", { name: "Ho finito prima: chiudi l'appartamento" }).tap(); await pausa(300);
await page.locator("#nota-conti").fill("Camera chiusa a chiave"); await page.locator("label.spunta").tap();
await page.getByRole("button", { name: "Fatto: fai firmare la manleva" }).tap(); await pausa(400);
await page.locator("#nome").fill("Giulia Neri"); await page.getByRole("button", { name: "Firma", exact: true }).tap(); await pausa(400);
const b = await page.locator("#tela").boundingBox();
const firma = [[0, 30], [14, 6], [26, 34], [38, 10], [52, 28], [60, 18], [74, 30], [92, 14], [108, 26], [126, 8], [140, 30], [158, 18], [176, 24], [200, 12], [226, 20]];
await page.mouse.move(b.x + 40 + firma[0][0], b.y + 90 + firma[0][1]); await page.mouse.down();
for (const [x, y] of firma) { for (let k = 0; k < 4; k++) await page.mouse.move(b.x + 40 + x, b.y + 90 + y); }
await page.mouse.up(); await foto("07-firma");
await page.getByRole("button", { name: "Annulla" }).tap(); await pausa(300);
// 8 · assente (interno 6)
await page.goto(B + "#/app/c1/a6"); await pausa(400);
await page.getByRole("button", { name: "Non c'è nessuno: assente" }).tap(); await pausa(300); await foto("08-motivo-assente");
await page.getByRole("button", { name: "Non c'era nessuno" }).tap(); await pausa(1500);
await page.evaluate(() => window.scrollTo(0, 0)); await foto("09-assente-verbale");
await page.evaluate(() => { const c = [...document.querySelectorAll(".scheda")].find((x) => /Verbale di passaggio/.test(x.textContent)); if (c) c.id = "scheda-verbale"; });
await segna("09-verbale", "#scheda-verbale");
// 10 · senza rete
await page.goto(B + "#/cantiere/c1"); await pausa(300); await page.locator("#rete").tap(); await pausa(300); await foto("10-senza-rete"); await segna("10-rete", "#rete");
await page.locator("#rete").tap(); await pausa(300);
// 11-12 · ufficio
await page.goto(B + "#/ufficio/c3"); await pausa(500); await foto("11-ufficio"); await segna("11-passi", ".scheda.passi");
await page.getByRole("button", { name: "Segna come controllato" }).tap(); await pausa(300);
await page.goto(B + "#/manda/c3"); await pausa(800); await scorriA(".tabella-scorre", 200); await foto("12-manda-tutto"); await segna("12-tabella", ".tabella-scorre");

fs.writeFileSync(path.join(qui, "riquadri.json"), JSON.stringify(riquadri, null, 1));
await browser.close(); server.close();
