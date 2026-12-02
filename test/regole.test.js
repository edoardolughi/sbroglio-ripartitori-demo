// Prove automatiche delle regole del rilievo. Si lanciano con: node --test
// Dati inventati, tranne le matricole di prova citate nelle schede di Ric (nessun dato personale).
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../regole.js");

// Stessa forma di azienda.js, ridotta a quello che serve alle regole.
const AZIENDA = {
  tipiTermosifone: [
    { id: "ghisa-grandi", etichetta: "Ghisa, colonne grandi" },
    { id: "acciaio-tubolare", etichetta: "Acciaio tubolare" }
  ],
  montaggio: { frazioneAltezza: 0.25 },
  modelliRipartitore: { normale: "GIUSTO-100N2", conSonda: "GIUSTO-100N2E" },
  limiti: { h: { min: 300, max: 2100 }, l: { min: 150, max: 2500 }, p: { min: 20, max: 250 } }
};

test("matricola: EAN-8 con cifra di controllo", () => {
  assert.equal(R.matricolaValida("56324150"), true);   // ripartitore di prova di Ric
  assert.equal(R.matricolaValida("56324151"), false);  // ultima cifra sbagliata
  assert.equal(R.matricolaValida("05140497"), true);   // la lettura sbagliata del lettore Apple passa il controllo:
  // per questo serve anche il confronto con l'elenco del condominio (tappa successiva)
  assert.equal(R.matricolaValida("5632415"), false);   // 7 cifre
  assert.equal(R.matricolaValida("563241500"), false); // 9 cifre
  assert.equal(R.matricolaValida("5632a150"), false);
  assert.equal(R.matricolaValida(""), false);
});

test("numeri scritti dal tecnico", () => {
  assert.equal(R.numero("880"), 880);
  assert.equal(R.numero(" 88,5 "), 88.5);
  assert.equal(R.numero(""), null);
  assert.equal(R.numero("8 80"), null);
  assert.equal(R.numero("-5"), null);
  assert.equal(R.numero(undefined), null);
});

test("montaggio a un quarto dell'altezza, come la colonna 25% H di EQUO", () => {
  assert.equal(R.quartoAltezza(880), 220);  // riga dell'esportazione di prova di EQUO
  assert.equal(R.quartoAltezza("675"), 169); // 168,75 arrotondato
  assert.equal(R.quartoAltezza(""), null);
});

test("numero da cercare sulla dima (altezza in cm, da 30 a 120)", () => {
  const dima = { min: 30, max: 120 };
  assert.equal(R.numeroDima(680, dima), 68);
  assert.equal(R.numeroDima(675, dima), 68);
  assert.equal(R.numeroDima(300, dima), 30);
  assert.equal(R.numeroDima(1200, dima), 120);
  assert.equal(R.numeroDima(2000, dima), null); // scaldasalviette: fuori scala
  assert.equal(R.numeroDima(250, dima), null);
});

test("riquadro del montaggio: niente posizione se l'altezza è in centimetri", () => {
  const az = Object.assign({ dima: { min: 30, max: 120 } }, AZIENDA);
  assert.deepEqual(R.montaggio("", az), { stato: "vuoto" });
  assert.deepEqual(R.montaggio("36", az), { stato: "cm" });   // il caso dello screenshot di Edo: 9 mm
  assert.deepEqual(R.montaggio("880", az), { stato: "ok", mm: 220, dima: 88 });
  assert.deepEqual(R.montaggio("2000", az), { stato: "ok", mm: 500, dima: null });
});

test("larghezza dei tubolari: passo × elementi", () => {
  assert.equal(R.larghezzaDaPasso(46, 12), 552);
  assert.equal(R.larghezzaDaPasso("45", "10"), 450);
  assert.equal(R.larghezzaDaPasso("", 10), null);
});

test("avvisi sulle misure: fuori dal solito e centimetri al posto dei millimetri", () => {
  assert.deepEqual(R.avvisiMisure({ h: 680, l: 552, p: 95 }, AZIENDA.limiti), []);
  const cm = R.avvisiMisure({ h: 68, l: 55, p: 95 }, AZIENDA.limiti);
  assert.deepEqual(cm, [
    "L'altezza di 68 sembra in centimetri: le misure vanno in millimetri (es. 68 cm = 680).",
    "La larghezza di 55 sembra in centimetri: le misure vanno in millimetri (es. 68 cm = 680)."
  ]); // un solo avviso per misura, non anche «fuori dal solito»
  assert.deepEqual(R.avvisiMisure({ h: 2500, l: 500, p: 9 }, AZIENDA.limiti), [
    "L'altezza di 2500 mm è fuori dal solito (300–2100 mm).",
    "La profondità di 9 mm è fuori dal solito (20–250 mm)."
  ]);
});

test("cosa manca per salvare un termosifone", () => {
  const completo = { locale: "Cucina", tipo: "acciaio-tubolare", h: 680, l: 552, p: 95, matricola: "56324150", fotoId: "f1" };
  assert.deepEqual(R.mancanti(completo, { fotoObbligatoria: true }), []);
  assert.deepEqual(R.mancanti(Object.assign({}, completo, { fotoId: "" }), { fotoObbligatoria: true }), ["la foto"]);
  assert.deepEqual(R.mancanti(Object.assign({}, completo, { matricola: "56324151" }), {}), ["una matricola giusta (8 cifre, l'ultima di controllo)"]);
  assert.deepEqual(R.mancanti({ tipo: "catalogo" }, {}).slice(0, 3), ["la stanza", "marca o modello", "l'altezza"]);
});

test("conti dell'appartamento: contati all'ingresso contro rilevati", () => {
  assert.deepEqual(R.contiAppartamento({ contati: null, termosifoni: [] }), { contati: null, rilevati: 0, tornano: false, mancano: null });
  assert.equal(R.contiAppartamento({ contati: 3, termosifoni: [{}, {}, {}] }).tornano, true);
  assert.equal(R.contiAppartamento({ contati: 4, termosifoni: [{}, {}] }).mancano, 2);
});

function cantiereProva() {
  const t = (locale, h, mat, extra) => Object.assign({ locale, tipo: "acciaio-tubolare", h, l: 552, p: 95, elementi: 12, matricola: mat, letturaMatricola: "letta", note: "" }, extra || {});
  return {
    nome: "Condominio di prova",
    appartamenti: [
      { scala: "B", piano: 0, interno: "3", nomeUnita: "Verdi (inventato)", termosifoni: [t("Bagno", 1200, "56324150", { conSonda: true })] },
      { scala: "A", piano: 1, interno: "2", nomeUnita: "", termosifoni: [t("Cucina", 880, "12345670", { tipo: "ghisa-grandi", elementi: "", letturaMatricola: "a mano" }), t("Sala", 680, "96385074", { tipo: "catalogo", marca: "Irsap", serie: "Tesi", modello: "3/685" })] },
      { scala: "A", piano: 0, interno: "1", termosifoni: [] }
    ]
  };
}

test("righe per EQUO: ordine, colonne e valori", () => {
  assert.equal(R.INTESTAZIONE_EQUO.length, 17);
  const righe = R.righeEquo(cantiereProva(), AZIENDA);
  assert.equal(righe.length, 3);
  righe.forEach((r) => assert.equal(r.length, 17));
  // Ordine: scala A prima della B, poi piano, poi interno
  assert.deepEqual(righe.map((r) => r[0] + r[2]), ["A2", "A2", "B3"]);
  const [cucina, sala, bagno] = righe;
  assert.equal(cucina[3], "Interno 2");         // senza nome dell'unità
  assert.equal(cucina[4], "CUCINA");            // locale in maiuscolo come in EQUO
  assert.equal(cucina[5], 1);                   // ID progressivo
  assert.equal(cucina[6], "Ghisa, colonne grandi");
  assert.equal(cucina[10], 0);                  // elementi vuoti → 0, come EQUO
  assert.equal(cucina[11], "");                 // potenza: la calcola EQUO
  assert.equal(cucina[13], 220);                // 25% H
  assert.equal(cucina[16], "matricola scritta a mano");
  assert.equal(sala[6], "Irsap Tesi 3/685");
  assert.equal(bagno[3], "Verdi (inventato)");
  assert.equal(bagno[15], "GIUSTO-100N2E");     // con sonda
  assert.deepEqual(R.totaliEquo(righe, AZIENDA), [["Totale GIUSTO-100N2", 2], ["Totale GIUSTO-100N2E", 1], ["Totale corpi scaldanti", 3]]);
});

test("file XML per EQUO: stesso schema dell'esportazione vera, testo protetto", () => {
  const c = cantiereProva();
  c.nome = "Condominio <Le Querce> & C.";
  const xml = R.xmlEquo(c, AZIENDA);
  assert.ok(xml.startsWith("﻿<?xml version='1.0'?>"));
  assert.ok(xml.includes("<?mso-application progid='Excel.Sheet'?>"));
  assert.ok(xml.includes('<s:Worksheet s:Name="Ripartitori">'));
  assert.ok(xml.includes("Condominio &lt;Le Querce&gt; &amp; C."));
  assert.ok(!xml.includes("<Le Querce>"));
  assert.ok(xml.includes('<s:Data s:Type="String">RIPARTITORE</s:Data>'));
  assert.ok(xml.includes('<s:Data s:Type="Number">220</s:Data>'));
  assert.ok(xml.includes('<s:Data s:Type="String">Totale corpi scaldanti</s:Data><s:Data') === false); // ogni dato nella sua cella
  assert.equal((xml.match(/<s:Row>/g) || []).length, 3 + 3 + 3); // titolo, «RIPARTITORI», intestazione + 3 righe + 3 totali
});

test("il file XML per EQUO è XML valido (si apre senza errori)", () => {
  const xml = R.xmlEquo(cantiereProva(), AZIENDA);
  const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), cp = require("node:child_process");
  const f = path.join(os.tmpdir(), "prova-equo-" + process.pid + ".xml");
  fs.writeFileSync(f, xml);
  // xmllint c'è su macOS: se il file non è XML valido esce con errore e il test fallisce.
  cp.execFileSync("xmllint", ["--noout", f]);
  fs.unlinkSync(f);
});

test("nome dei file", () => {
  assert.equal(R.nomeFile("Condominio Le Querce"), "condominio-le-querce");
  assert.equal(R.nomeFile("Via Città, 12"), "via-citta-12");
  assert.equal(R.nomeFile(""), "rilievo");
});

test("dati di esempio: matricole valide e senza doppioni, tipi esistenti, conti coerenti", () => {
  global.window = {};
  require("../dati-demo.js");
  const d = window.datiEsempio(window.datiDemo());
  const tutti = [];
  d.cantieri.forEach((c) => c.appartamenti.forEach((a) => (a.termosifoni || []).forEach((t) => tutti.push(t))));
  assert.ok(tutti.length >= 10);
  assert.ok(tutti.every((t) => R.matricolaValida(t.matricola)));
  assert.equal(new Set(tutti.map((t) => t.matricola)).size, tutti.length);
  const [a1, a2] = d.cantieri[0].appartamenti;
  assert.equal(R.contiAppartamento(a1).tornano, true);
  assert.equal(R.contiAppartamento(a2).mancano, 1);
  assert.equal(d.cantieri[2].stato, "chiuso dal tecnico");
  delete global.window;
});

test("nuovo cantiere: elenco degli interni generato", () => {
  const e = R.generaInterni(["A", " B ", ""], 0, 2, 2);
  assert.equal(e.length, 12);                       // 2 scale × 3 piani × 2
  assert.deepEqual(e[0], { scala: "A", piano: 0, interno: "1", nomeUnita: "" });
  assert.deepEqual(e[11], { scala: "B", piano: 2, interno: "12", nomeUnita: "" });
  assert.deepEqual(R.generaInterni([], 0, 3, 2), []);
});

test("nuovo cantiere: elenco incollato da Excel", () => {
  const r = R.leggiElencoIncollato("Scala\tPiano\tInterno\tNome\nA\t0\t1\tRossi\nA;PT;2\nB, 1, 3, Verdi\n\nrotta");
  assert.deepEqual(r.elenco, [
    { scala: "A", piano: 0, interno: "1", nomeUnita: "Rossi" },
    { scala: "A", piano: 0, interno: "2", nomeUnita: "" },
    { scala: "B", piano: 1, interno: "3", nomeUnita: "Verdi" }
  ]);
  assert.deepEqual(r.scartate, [1, 6]);              // intestazione e riga rotta
});

test("da EQUO: il foglio che esce dall'app si rilegge uguale", () => {
  const c = cantiereProva();
  const letto = R.leggiFoglioEquo(R.xmlEquo(c, AZIENDA), AZIENDA.tipiTermosifone);
  assert.equal(letto.nome, "Condominio di prova");
  assert.equal(letto.termosifoni, 3);
  assert.equal(letto.appartamenti.length, 2);        // l'interno senza termosifoni non è nel foglio
  const cucina = letto.appartamenti[0].termosifoni[0];
  assert.equal(cucina.locale, "Cucina");
  assert.equal(cucina.tipo, "ghisa-grandi");
  assert.equal(cucina.h, "880");
  assert.equal(cucina.matricola, "12345670");
  assert.equal(cucina.daEquo, true);
  assert.equal(letto.appartamenti[1].termosifoni[0].conSonda, true);
  const sala = letto.appartamenti[0].termosifoni[1];
  assert.equal(sala.tipo, "equo");                   // descrizione non in elenco: si tiene quella di EQUO
  assert.equal(R.descrizione(sala, AZIENDA.tipiTermosifone), "Irsap Tesi 3/685");
});

test("da EQUO: celle saltate (Index), prefisso ss: e totali in fondo", () => {
  const xml = '<ss:Workbook><ss:Worksheet ss:Name="Ripartitori"><ss:Table>' +
    '<ss:Row><ss:Cell><ss:Data ss:Type="String">PROVA &amp; C.</ss:Data></ss:Cell></ss:Row>' +
    '<ss:Row><ss:Cell><ss:Data ss:Type="String">RIPARTITORI</ss:Data></ss:Cell></ss:Row>' +
    '<ss:Row>' + R.INTESTAZIONE_EQUO.map((h) => '<ss:Cell><ss:Data ss:Type="String">' + h.replace("'", "&apos;") + '</ss:Data></ss:Cell>').join("") + '</ss:Row>' +
    '<ss:Row><ss:Cell><ss:Data ss:Type="String">A</ss:Data></ss:Cell><ss:Cell><ss:Data ss:Type="Number">1</ss:Data></ss:Cell>' +
    '<ss:Cell><ss:Data ss:Type="String">2</ss:Data></ss:Cell><ss:Cell><ss:Data ss:Type="String">INVENTATO</ss:Data></ss:Cell>' +
    '<ss:Cell ss:Index="5"><ss:Data ss:Type="String">INGRESSO</ss:Data></ss:Cell><ss:Cell><ss:Data ss:Type="Number">1</ss:Data></ss:Cell>' +
    '<ss:Cell><ss:Data ss:Type="String">Tipo strano</ss:Data></ss:Cell><ss:Cell><ss:Data ss:Type="Number">600</ss:Data></ss:Cell>' +
    '<ss:Cell ss:Index="13"><ss:Data ss:Type="String">56324150</ss:Data></ss:Cell><ss:Cell ss:Index="16"><ss:Data ss:Type="String">GIUSTO-100N2E</ss:Data></ss:Cell></ss:Row>' +
    '<ss:Row><ss:Cell ss:Index="15"><ss:Data ss:Type="String">Totale corpi scaldanti</ss:Data></ss:Cell><ss:Cell><ss:Data ss:Type="String">1</ss:Data></ss:Cell></ss:Row>' +
    '</ss:Table></ss:Worksheet></ss:Workbook>';
  const letto = R.leggiFoglioEquo(xml, AZIENDA.tipiTermosifone);
  assert.equal(letto.nome, "PROVA & C.");
  assert.equal(letto.termosifoni, 1);
  const t = letto.appartamenti[0].termosifoni[0];
  assert.deepEqual([t.locale, t.h, t.matricola, t.conSonda, t.tipo], ["Ingresso", "600", "56324150", true, "equo"]);
  assert.throws(() => R.leggiFoglioEquo("<Workbook></Workbook>", []), /Non è il foglio/);
});

function cantiereUnione() {
  const app = (id, interno, agg, extra) => Object.assign({ id, scala: "A", piano: 0, interno, stato: "da fare", termosifoni: [], aggiornatoIl: agg }, extra || {});
  return {
    id: "c9", nome: "Unione", stato: "in corso",
    appartamenti: [app("a1", "1", 100), app("a2", "2", 100), app("a3", "3", 300)]
  };
}

test("più telefoni: si uniscono le copie, vince l'appartamento modificato per ultimo", () => {
  const qui = cantiereUnione();
  const la = cantiereUnione();
  la.stato = "chiuso dal tecnico";
  la.appartamenti[0] = Object.assign({}, la.appartamenti[0], { stato: "fatto", aggiornatoIl: 200,
    termosifoni: [{ id: "t1", fotoId: "foto-1" }], manleva: { pdfId: "pdf-1" } });   // più recente: vince
  la.appartamenti[2] = Object.assign({}, la.appartamenti[2], { stato: "assente", aggiornatoIl: 250 }); // più vecchio di 300: resta qui
  la.appartamenti.push({ id: "x1", scala: "A", piano: 1, interno: "9", stato: "da fare", termosifoni: [], aggiornatoIl: 210,
    assenza: { verbaleId: "verbale-x1" } }); // aggiunto in cantiere dall'altro telefono
  const u = R.unisciCantiere(qui, la);
  assert.equal(u.cantiere.appartamenti.length, 4);
  assert.equal(u.cantiere.appartamenti[0].stato, "fatto");
  assert.equal(u.cantiere.appartamenti[2].stato, "da fare");
  assert.equal(u.cantiere.stato, "chiuso dal tecnico");          // vince lo stato più avanti
  assert.deepEqual(u.resoconto.aggiornati, ["1"]);
  assert.deepEqual(u.resoconto.uguali, ["2"]);
  assert.deepEqual(u.resoconto.piuVecchi, ["3"]);
  assert.deepEqual(u.resoconto.nuovi, ["9"]);
  assert.deepEqual(u.resoconto.file.sort(), ["foto-1", "pdf-1", "verbale-x1"]);
  assert.equal(qui.appartamenti[0].stato, "da fare");             // la copia di questo telefono non viene toccata
  const nuovo = R.unisciCantiere(null, la);                         // cantiere che qui non c'era
  assert.equal(nuovo.cantiereNuovo, true);
  assert.equal(nuovo.resoconto.nuovi.length, 4);
});

test("tempi veri: durata per appartamento e media", () => {
  assert.equal(R.durataMinuti({ iniziatoIl: 0, finitoIl: 25 * 60000 }), 25);
  assert.equal(R.durataMinuti({ iniziatoIl: 0 }), null);
  assert.equal(R.durataMinuti({ iniziatoIl: 10, finitoIl: 5 }), null);
  const c = { appartamenti: [{ iniziatoIl: 0, finitoIl: 20 * 60000 }, { iniziatoIl: 0, finitoIl: 31 * 60000 }, { stato: "assente" },
    { stato: "assente", iniziatoIl: 0, finitoIl: 60000 }] }; // assente dopo il conteggio: non conta
  assert.deepEqual(R.tempoMedio(c), { media: 26, n: 2 });
  assert.deepEqual(R.tempoMedio({ appartamenti: [] }), { media: null, n: 0 });
});

test("Excel per l'amministratore: una riga per appartamento, totale e XML valido", () => {
  const c = { nome: "Condominio X", indirizzo: "Via Y 1", appartamenti: [
    { scala: "B", piano: 0, interno: "3", stato: "assente", motivo: "Non c'era nessuno", assenza: { quando: "02/12/26, 10:57" }, termosifoni: [] },
    { scala: "A", piano: 1, interno: "2", nomeUnita: "Rossi", stato: "fatto", termosifoni: [{}, {}, {}], completatoIl: "2026-12-02" }
  ] };
  const r = R.righeAmministratore(c);
  assert.deepEqual(r[0], ["A", 1, "2", "Rossi", "fatto", 3, "", "2026-12-02"]);
  assert.equal(r[1][6], "Non c'era nessuno · passati il 02/12/26, 10:57");
  const xml = R.xmlAmministratore(c, { nome: "SEAR" });
  assert.ok(xml.includes('<s:Worksheet s:Name="Riepilogo">'));
  assert.ok(xml.includes('<s:Data s:Type="String">Totale</s:Data></s:Cell><s:Cell><s:Data s:Type="Number">3</s:Data>'));
  const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), cp = require("node:child_process");
  const f = path.join(os.tmpdir(), "prova-amm-" + process.pid + ".xml");
  fs.writeFileSync(f, xml); cp.execFileSync("xmllint", ["--noout", f]); fs.unlinkSync(f);
});

test("nomi dei documenti da mandare: azienda davanti, leggibili, senza caratteri vietati", () => {
  assert.equal(R.nomeDocumento("SEAR", "Verbale di passaggio", "Condominio Le Querce", "Int. 6"), "SEAR - Verbale di passaggio - Condominio Le Querce - Int. 6");
  assert.equal(R.nomeDocumento("SEAR", "Manleva", "Via Roma 3/A: scala B", ""), "SEAR - Manleva - Via Roma 3 A scala B");
  assert.equal(R.nomeDocumento(), "Documento");
});
