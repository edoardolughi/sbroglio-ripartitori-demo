// Collaudo di tutta l'app nel motore di Safari (WebKit), alla misura di un iPhone, come la usa un tecnico.
// Si lancia con: npm run collaudo   (serve Playwright: npm install, poi PLAYWRIGHT_BROWSERS_PATH=0 npx playwright install webkit)
// Ogni passo tocca i tasti veri (niente scorciatoie nel codice dell'app). Se un passo fallisce, salva una
// schermata in test-risultati/ e il collaudo si ferma con l'errore.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || "0";
const require = createRequire(import.meta.url);
const { webkit, devices } = require("playwright");
const R = require("../regole.js");

const radice = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const uscite = path.join(radice, "test-risultati");
fs.mkdirSync(uscite, { recursive: true });

// ── piccolo server per i file dell'app
const tipi = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".mp4": "video/mp4" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(radice, p);
  if (!f.startsWith(radice) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  const tipo = tipi[path.extname(f)] || "application/octet-stream", peso = fs.statSync(f).size;
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
  if (range) { // i video si chiedono a pezzi, come fa GitHub Pages
    const da = range[1] ? +range[1] : 0, a = range[2] ? +range[2] : peso - 1;
    res.writeHead(206, { "Content-Type": tipo, "Content-Range": "bytes " + da + "-" + a + "/" + peso, "Accept-Ranges": "bytes", "Content-Length": a - da + 1 });
    fs.createReadStream(f, { start: da, end: a }).pipe(res); return;
  }
  res.writeHead(200, { "Content-Type": tipo, "Accept-Ranges": "bytes", "Content-Length": peso });
  fs.createReadStream(f).pipe(res);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
// Con COLLAUDO_URL si collauda la versione pubblicata (es. GitHub Pages) invece della copia sul Mac.
const BASE = process.env.COLLAUDO_URL || ("http://127.0.0.1:" + server.address().port + "/");

const browser = await webkit.launch();
const context = await browser.newContext({ ...devices["iPhone 13"], acceptDownloads: true,
  permissions: ["geolocation"], geolocation: { latitude: 44.35, longitude: 11.71, accuracy: 15 }, locale: "it-IT" });
// Il menu Condividi del telefono: il collaudo lo intercetta e tiene i file che l'app gli passa.
await context.addInitScript(() => {
  window.__condivisi = [];
  navigator.canShare = () => true;
  navigator.share = async (d) => { window.__condivisi.push(...((d && d.files) || [])); };
});
const page = await context.newPage();
const errori = [];
page.on("pageerror", (e) => errori.push("errore nella pagina: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/404|camera|getUserMedia|NotAllowed|NotFound|Permission|Button failed to load/i.test(m.text())) errori.push("console: " + m.text()); });

let n = 0, passati = 0;
async function passo(nome, fn) {
  n++;
  try {
    await fn();
    if (errori.length) throw new Error(errori.splice(0).join(" | "));
    passati++;
    console.log("✓ " + n + ". " + nome);
  } catch (e) {
    const foto = path.join(uscite, "errore-" + n + ".png");
    await page.screenshot({ path: foto }).catch(() => {});
    console.log("✗ " + n + ". " + nome + "\n   " + String(e.message || e).split("\n")[0] + "\n   schermata: " + foto);
    await browser.close(); server.close(); process.exit(1);
  }
}
const vedi = async (testo, cosa = "testo") => { await page.getByText(testo, { exact: false }).first().waitFor({ state: "visible", timeout: 4000 }).catch(() => { throw new Error("non vedo il " + cosa + " «" + testo + "»"); }); };
const tocca = async (testo) => { const t = page.getByRole("button", { name: testo }).or(page.getByRole("link", { name: testo })).first(); await t.scrollIntoViewIfNeeded(); await t.tap(); };
// Il file passato al menu Condividi (come su iPhone e Android), salvato in test-risultati/.
const scaricato = async (azione) => {
  const prima = await page.evaluate(() => window.__condivisi.length);
  await azione();
  await page.waitForFunction((n) => window.__condivisi.length > n, prima, { timeout: 8000 }).catch(() => { throw new Error("nessun file passato al menu Condividi"); });
  const { nome, b64 } = await page.evaluate(async () => {
    const f = window.__condivisi[window.__condivisi.length - 1];
    const buf = new Uint8Array(await f.arrayBuffer()); let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return { nome: f.name, b64: btoa(s) };
  });
  const f = path.join(uscite, nome); fs.writeFileSync(f, Buffer.from(b64, "base64")); return f;
};
const conFileDa = async (selettoreTasto, file) => { const [fc] = await Promise.all([page.waitForEvent("filechooser", { timeout: 4000 }), page.locator(selettoreTasto).tap()]); await fc.setFiles(file); };
function fotoFinta() { // un piccolo JPEG valido
  return Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=", "base64");
}
const fotoPath = path.join(uscite, "termosifone.jpg"); fs.writeFileSync(fotoPath, fotoFinta());

// ─────────────────────────────── IL PERCORSO ───────────────────────────────
await passo("la home si apre senza errori", async () => {
  await page.goto(BASE);
  await vedi("App dei ripartitori");
  await page.evaluate(async () => { localStorage.clear(); await new Promise((ok) => { const q = indexedDB.deleteDatabase("sbroglio-ripartitori"); q.onsuccess = q.onerror = q.onblocked = ok; }); });
  await page.reload(); await vedi("Sono il tecnico");
});

await passo("aspetto SEAR di base, e si passa a Sbroglio e ritorno", async () => {
  if (await page.locator("html").getAttribute("data-tema") !== "sear") throw new Error("il tema di base non è SEAR");
  await page.getByRole("button", { name: "Sbroglio", exact: true }).tap();
  if (await page.locator("html").getAttribute("data-tema") !== "sbroglio") throw new Error("non passa a Sbroglio");
  await page.getByRole("button", { name: "SEAR", exact: true }).tap();
  if (await page.locator("html").getAttribute("data-tema") !== "sear") throw new Error("non torna a SEAR");
});

await passo("la prima volta il tecnico scrive il suo nome", async () => {
  await tocca("Sono il tecnico"); await vedi("Come ti chiami?");
  await page.locator("#nome-tecnico").fill("Mario Tecnico"); await tocca("Avanti");
  await vedi("I tuoi cantieri"); await vedi("Mario Tecnico");
});

await passo("«Non sei tu?»: il collega cambia il nome", async () => {
  await tocca("Non sei Mario? Scrivi il tuo nome"); await vedi("Come ti chiami?");
  await page.locator("#nome-tecnico").fill("Luca Collega"); await tocca("Avanti");
  await vedi("Luca Collega");
});

await passo("cantiere: «Inizia il cantiere» e strada su Google Maps", async () => {
  await page.getByText("Condominio Le Querce").first().tap();
  await tocca("Inizia il cantiere");
  await tocca("Dettagli del lavoro e strada");
  await page.waitForFunction(() => document.getElementById("apri-dettagli").getAttribute("aria-expanded") === "true", null, { timeout: 3000 })
    .catch(() => { throw new Error("la tendina «Dettagli del lavoro e strada» non si apre"); });
  const href = await page.locator("#corpo-dettagli a", { hasText: "Portami lì" }).getAttribute("href", { timeout: 3000 });
  if (!href.startsWith("https://www.google.com/maps/")) throw new Error("Portami lì non apre Google Maps: " + href);
});

await passo("appartamento: conteggio dei termosifoni con − e +", async () => {
  await page.getByRole("link", { name: /Int\. 1\b/ }).first().tap();
  await vedi("Quanti termosifoni ci sono in casa?");
  await page.locator("#contati").fill("2"); await tocca("Uno in più"); await tocca("Uno in meno");
  if (await page.locator("#contati").inputValue() !== "2") throw new Error("il contatore non torna a 2");
  await tocca("Inizia il rilievo"); await vedi("0 di 2");
});

async function rilevaTermosifone(stanza, h, matricola) {
  await page.getByRole("link", { name: /Rileva/ }).first().tap();
  await page.getByRole("button", { name: stanza, exact: true }).tap();
  await page.locator("#tipo").selectOption("acciaio-tubolare");
  await page.locator("#h").fill(h); await page.locator("#l").fill("552"); await page.locator("#p").fill("95");
  await page.locator("#codice").fill(matricola);
  await conFileDa('label[for="foto"]', fotoPath);
  await page.locator("#anteprima").waitFor({ state: "visible" });
  await tocca("Salva il termosifone");
}

await passo("termosifone: misure in cm segnalate, niente montaggio sbagliato", async () => {
  await page.getByRole("link", { name: /Rileva il termosifone 1/ }).tap();
  await page.locator("#h").fill("36");
  await vedi("sembra in centimetri");
  if (await page.getByText("9 mm").count()) throw new Error("mostra ancora 9 mm");
  await page.locator("#h").fill("880"); await vedi("Sulla dima"); await vedi("220");
  await page.goBack();
});

await passo("termosifone: salvataggio bloccato se manca la foto, poi salvato con la foto (tasto «Fai la foto»)", async () => {
  await page.getByRole("link", { name: /Rileva il termosifone 1/ }).tap();
  await page.getByRole("button", { name: "Cucina", exact: true }).tap();
  await page.locator("#tipo").selectOption("acciaio-tubolare");
  await page.locator("#h").fill("680"); await page.locator("#l").fill("552"); await page.locator("#p").fill("95");
  await page.locator("#codice").fill("56324151"); await vedi("Numero sbagliato");
  await page.locator("#codice").fill("56324150"); await vedi("Giusta: 56324150");
  await tocca("Salva il termosifone"); await vedi("Manca la foto");
  await conFileDa('label[for="foto"]', fotoPath);
  await tocca("Salva il termosifone"); await vedi("1 di 2"); await vedi("Rileva il termosifone 2");
});

await passo("matricola doppia bloccata", async () => {
  await page.getByRole("link", { name: /Rileva il termosifone 2/ }).tap();
  await page.getByRole("button", { name: "Bagno", exact: true }).tap();
  await page.locator("#tipo").selectOption("scaldasalviette");
  await page.locator("#h").fill("1200"); await page.locator("#l").fill("500"); await page.locator("#p").fill("40");
  await page.locator("#codice").fill("56324150");
  await conFileDa('label[for="foto"]', fotoPath);
  await tocca("Salva il termosifone"); await vedi("è già nell'interno");
  await page.locator("#codice").fill("12345670");
  await tocca("Salva il termosifone"); await vedi("2 di 2");
});

await passo("lettore del codice: senza fotocamera dice cosa fare, «Scrivo a mano» chiude", async () => {
  await page.getByRole("link", { name: /Cucina/ }).first().tap();
  await tocca("Leggi");
  await vedi("Inquadra il codice");
  await tocca("Scrivo a mano");
  if (await page.locator("#foglio").isVisible()) throw new Error("il lettore non si chiude");
  await page.goBack();
});

await passo("fine appartamento: casella dell'inquilino, firma col dito, PDF della manleva apribile", async () => {
  await vedi("Fine appartamento");
  await tocca("Fatto: fai firmare la manleva"); await vedi("Prima chiedi all'inquilino");
  await page.locator("label.spunta").tap();
  await tocca("Fatto: fai firmare la manleva"); await vedi("Manleva");
  await vedi("Tecnico: Luca Collega");
  await page.locator("#nome").fill("Anna Inquilina"); await page.locator("#mail").fill("anna@esempio.it");
  await tocca("Firma");
  const b = await page.locator("#tela").boundingBox();
  await page.mouse.move(b.x + 20, b.y + 40); await page.mouse.down();
  for (let i = 0; i < 25; i++) await page.mouse.move(b.x + 20 + i * 9, b.y + 40 + (i % 5) * 7);
  await page.mouse.up();
  await tocca("Conferma la firma");
  await vedi("Le Querce");
  await page.getByRole("link", { name: /Int\. 1\b/ }).first().tap();
  await vedi("Firmata da Anna Inquilina");
  await page.waitForFunction(() => (document.getElementById("manleva-apri") || {}).href?.startsWith("blob:"), null, { timeout: 5000 });
  if (await page.locator("#manleva-condividi").isDisabled()) throw new Error("«Condividi o stampa» spento");
  const nomeManleva = await page.locator("#manleva-apri").getAttribute("download");
  if (nomeManleva !== "SEAR - Manleva - Condominio Le Querce - Int. 1.pdf") throw new Error("nome del PDF della manleva: " + nomeManleva);
  await page.goBack();
});

await passo("ASSENTE dal conteggio: un tocco sul motivo e l'appartamento è assente, con verbale", async () => {
  await page.getByRole("link", { name: /Int\. 2\b/ }).first().tap();
  await tocca("Non c'è nessuno: assente");
  await vedi("Perché è assente?");
  await page.getByRole("button", { name: "Non c'era nessuno" }).tap();
  await vedi("Passati il");
  await page.waitForFunction(() => (document.getElementById("verbale-apri") || {}).href?.startsWith("blob:"), null, { timeout: 6000 });
  await vedi("Posizione del telefono salvata");
  await page.goBack(); await vedi("assente");
});

await passo("ASSENTE dalla fine appartamento, con motivo «Altro» scritto a mano", async () => {
  await page.getByRole("link", { name: /Int\. 3\b/ }).first().tap();
  await page.locator("#contati").fill("1"); await tocca("Inizia il rilievo");
  await tocca("Ho finito prima: chiudi l'appartamento");
  await tocca("Assente"); await vedi("Perché è assente?");
  await page.getByRole("button", { name: "Altro", exact: true }).tap();
  await page.locator("#motivo-altro").fill("Cane in casa");
  await tocca("Conferma"); await vedi("Passati il");
  await tocca("L'inquilino è arrivato: riapri"); await vedi("Rileva il termosifone 1");
  await page.goBack();
});

await passo("FATTO IN PARTE: motivo, firma, stato «in parte»", async () => {
  await page.getByRole("link", { name: /Int\. 4\b/ }).first().tap();
  await page.locator("#contati").fill("2"); await tocca("Inizia il rilievo");
  await rilevaTermosifone("Soggiorno", "600", "96385074");
  await tocca("Ho finito prima: chiudi l'appartamento");
  await page.locator("#nota-conti").fill("Camera chiusa a chiave");
  await page.locator("label.spunta").tap();
  await tocca("Fatto in parte"); await vedi("Cosa resta da fare?");
  await page.getByRole("button", { name: "Stanza chiusa a chiave" }).tap();
  await vedi("Manleva");
  await page.locator("#nome").fill("Paolo Inquilino"); await tocca("Firma");
  const b = await page.locator("#tela").boundingBox();
  await page.mouse.move(b.x + 20, b.y + 40); await page.mouse.down();
  for (let i = 0; i < 25; i++) await page.mouse.move(b.x + 20 + i * 9, b.y + 30 + (i % 4) * 8);
  await page.mouse.up(); await tocca("Conferma la firma");
  await vedi("in parte");
});

await passo("«Cambia» il conteggio", async () => {
  await page.getByRole("link", { name: /Int\. 5\b/ }).first().tap();
  await page.locator("#contati").fill("3"); await tocca("Inizia il rilievo"); await vedi("0 di 3");
  await tocca("Cambia"); await page.locator("#contati").fill("1"); await tocca("Inizia il rilievo"); await vedi("0 di 1");
  await page.goBack();
});

await passo("appartamento non in elenco", async () => {
  await tocca("+ Appartamento non in elenco");
  await page.locator("#na-piano").fill("3"); await page.locator("#na-int").fill("99"); await tocca("Aggiungi e apri");
  await vedi("Interno 99"); await page.goBack();
});

let copia;
await passo("COPIA DI SICUREZZA: «Prepara la copia» e «Manda la copia» danno il file .zip", async () => {
  await tocca("Prepara la copia"); await vedi("Pronta:");
  copia = await scaricato(() => tocca("Manda la copia"));
  if (!copia.endsWith(".zip") || fs.statSync(copia).size < 1000) throw new Error("copia vuota");
  if (!path.basename(copia).startsWith("SEAR - Copia cantiere - Condominio Le Querce")) throw new Error("nome della copia: " + path.basename(copia));
});

await passo("foglio per EQUO e rilievo completo si scaricano", async () => {
  const xml = fs.readFileSync(await scaricato(() => tocca("Foglio per EQUO")), "utf8");
  if (!xml.includes("RIPARTITORE") || !xml.includes("56324150")) throw new Error("foglio EQUO senza dati");
  const json = JSON.parse(fs.readFileSync(await scaricato(() => tocca("Tutto il rilievo")), "utf8"));
  if (!json.cantiere || !json.cantiere.appartamenti.length) throw new Error("rilievo vuoto");
});

await passo("RICEVI: «Scegli la copia» apre la scelta del file e unisce la copia", async () => {
  await page.goto(BASE + "#/importa");
  await vedi("Ricevi un cantiere o un rilievo");
  await conFileDa('label[for="file-copia"]', copia);
  await vedi("Copia unita"); await vedi("Uguali");
});

await passo("NUOVO CANTIERE generato (ufficio)", async () => {
  await page.goto(BASE + "#/ufficio"); await tocca("+ Nuovo cantiere");
  await tocca("Crea il cantiere"); await vedi("Manca il nome");
  await page.locator("#nc-nome").fill("Condominio Collaudo"); await page.locator("#nc-indirizzo").fill("Via Prova 1, Imola");
  await page.locator("#nc-d1").fill("2026-12-15");
  await page.locator("#nc-scale").fill("A, B"); await page.locator("#nc-a").fill("2");
  await vedi("12 appartamenti");
  await tocca("Crea il cantiere"); await vedi("Condominio Collaudo");
});

await passo("NUOVO CANTIERE incollato da Excel", async () => {
  await page.goto(BASE + "#/nuovo");
  await page.getByRole("button", { name: "Incolla da Excel" }).tap();
  await page.locator("#nc-incolla").fill("A\t0\t1\tRossi\nA\t1\t2\tBianchi");
  await vedi("2 appartamenti");
  await page.locator("#nc-nome").fill("Condominio Incollato"); await page.locator("#nc-indirizzo").fill("Via Excel 2");
  await page.locator("#nc-d1").fill("2026-12-16");
  await tocca("Crea il cantiere"); await vedi("Condominio Incollato");
});

await passo("NUOVO CANTIERE da EQUO: «Scegli il file di EQUO» apre la scelta del file", async () => {
  const az = { tipiTermosifone: [{ id: "acciaio-tubolare", etichetta: "Acciaio tubolare" }], montaggio: { frazioneAltezza: 0.25 }, modelliRipartitore: { normale: "GIUSTO-100N2", conSonda: "GIUSTO-100N2E" } };
  const xml = R.xmlEquo({ nome: "Condominio da EQUO", appartamenti: [{ scala: "A", piano: 1, interno: "3", nomeUnita: "Verdi", termosifoni: [
    { locale: "Cucina", tipo: "acciaio-tubolare", h: 680, l: 552, p: 95, elementi: 12, matricola: "55983679" }] }] }, az);
  const f = path.join(uscite, "da-equo.xml"); fs.writeFileSync(f, xml);
  await page.goto(BASE + "#/nuovo");
  await page.getByRole("button", { name: "Già in EQUO" }).tap();
  await conFileDa('label[for="nc-file"]', f);
  await vedi("1 appartamento e 1 termosifone da EQUO");
  await page.locator("#nc-indirizzo").fill("Via Equo 3"); await page.locator("#nc-d1").fill("2026-12-17");
  await tocca("Crea il cantiere"); await vedi("Condominio da EQUO");
});

await passo("UFFICIO: scheda dell'appartamento in sola lettura, controllato, Manda tutto, Excel, cartello in PDF", async () => {
  await page.goto(BASE + "#/");
  await tocca("Prova con lavori già a metà");
  await vedi("I tuoi cantieri"); await page.waitForTimeout(300);  // aspetta che i dati di esempio siano caricati (il Gelso è chiuso: si vede solo in ufficio)
  await page.goto(BASE + "#/ufficio"); await page.getByText("Condominio Il Gelso").first().tap();
  await vedi("Passo 4 di 7");
  await page.getByRole("link", { name: /Int\. 1\b/ }).first().tap(); await vedi("solo lettura");
  if (await page.locator("main input, main textarea, main select").count()) throw new Error("la vista dell'ufficio ha campi modificabili");
  await page.goBack();
  await tocca("Segna come controllato"); await tocca("Manda tutto");
  await vedi("Foglio per EQUO"); await vedi("Mail all'amministratore");
  const amm = fs.readFileSync(await scaricato(() => tocca("Excel per l'amministratore")), "utf8");
  if (!amm.includes("Riepilogo")) throw new Error("Excel amministratore vuoto");
  await tocca("Conferma: manda tutto"); await vedi("Passo 6 di 7");
  await tocca("Cartello per il condominio"); await vedi("0542 670588");
  const fileCartello = await scaricato(() => tocca("PDF del cartello da stampare"));
  if (path.basename(fileCartello) !== "SEAR - Cartello orari - Condominio Il Gelso (esempio).pdf") throw new Error("nome del cartello: " + path.basename(fileCartello));
  const pdf = fs.readFileSync(fileCartello);
  if (pdf.subarray(0, 4).toString() !== "%PDF") throw new Error("il cartello non è un PDF");
});

await passo("DA RECUPERARE: assenti e in parte divisi per zona", async () => {
  await page.goto(BASE + "#/recuperi"); await vedi("Divisi per zona"); await vedi("Faenza centro");
});

await passo("GUIDA: sezioni, tasto «Cambia» spiegato, video con copertina", async () => {
  await page.goto(BASE + "#/guida"); await vedi("Guida per i tecnici"); await vedi("tocca «Cambia»"); await vedi("Serve la rete per visualizzarlo");
  const v = page.locator(".video-guida video");
  await v.waitFor({ state: "visible" });
  const poster = await v.getAttribute("poster");
  if (!poster || !fs.existsSync(path.join(radice, poster))) throw new Error("copertina del video mancante");
  const durata = await v.evaluate((el) => new Promise((ok) => { el.preload = "metadata"; el.onloadedmetadata = () => ok(el.duration); el.onerror = () => ok(-1); el.load(); setTimeout(() => ok(-2), 6000); }));
  if (!(durata > 30)) throw new Error("il video non si carica (durata " + durata + ")");
});

await passo("SENZA RETE: il segnale passa a «Senza rete» e torna", async () => {
  await page.goto(BASE + "#/"); await page.locator("#rete").tap(); await vedi("Senza rete (prova)");
  await page.locator("#rete").tap(); await page.waitForFunction(() => !/Senza rete/.test(document.getElementById("rete").textContent));
});

console.log("\nCollaudo superato: " + passati + " passi su " + n + " (WebKit, " + devices["iPhone 13"].viewport.width + "×" + devices["iPhone 13"].viewport.height + ").");
await browser.close(); server.close();
