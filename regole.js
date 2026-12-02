/*
 * Regole del rilievo: funzioni pure, senza schermate né memoria del telefono.
 * Stanno in un file a parte per due motivi: le usa l'app e le provano i test automatici
 * (`node --test`), così ogni regola ha una prova che gira da sola a ogni modifica.
 *
 * Fonti delle regole (Drive SEAR › 02 Incontri, 27/11/2026):
 * - matricola EAN-8 con cifra di controllo: «Codice a barre del ripartitore - prove» (127/127 matricole vere);
 * - 17 colonne del foglio «Ripartitori»: esportazione di prova di EQUO («CIAO», 27/11);
 * - montaggio a ¼ dell'altezza (colonna «25% H»): «Foto del termosifone e dima 3D» (127/127);
 * - numeri sulla dima = altezza in cm, da 30 a 120: stessa scheda.
 */
(function (radice, crea) {
  if (typeof module === "object" && module.exports) module.exports = crea();
  else radice.Regole = crea();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ───────── matricola del ripartitore ─────────
  // EAN-8: 8 cifre, l'ultima è di controllo (pesi 3-1-3-1-3-1-3 sulle prime 7).
  function matricolaValida(t) {
    if (!/^\d{8}$/.test(String(t))) return false;
    let somma = 0;
    for (let i = 0; i < 7; i++) somma += (+t[i]) * (i % 2 === 0 ? 3 : 1);
    return (10 - somma % 10) % 10 === +t[7];
  }

  // ───────── numeri scritti dal tecnico ─────────
  // Accetta «880», «88,5», « 880 »; restituisce un numero o null.
  function numero(v) {
    if (v === null || v === undefined) return null;
    const s = String(v).trim().replace(",", ".");
    if (s === "" || !/^\d+(\.\d+)?$/.test(s)) return null;
    return +s;
  }

  // ───────── posizione di montaggio ─────────
  // EQUO scrive «25% H (mm)»: un quarto dell'altezza, arrotondato al millimetro.
  // ❓ Da confermare con Matilde: si misura dal bordo alto? è il centro o il bordo del ripartitore?
  function quartoAltezza(hMm, frazione) {
    const h = numero(hMm);
    if (!h || h <= 0) return null;
    return Math.round(h * (frazione || 0.25));
  }

  // Sulla dima a T i numeri sono già l'altezza del termosifone in cm (scala 1:4), da 30 a 120.
  // Fuori da quei numeri la dima non serve: si misura col metro.
  function numeroDima(hMm, dima) {
    const h = numero(hMm);
    if (!h || !dima) return null;
    const cm = Math.round(h / 10);
    return cm >= dima.min && cm <= dima.max ? cm : null;
  }

  // Cosa mostrare nel riquadro del montaggio. Con un'altezza in centimetri (es. 36 invece di 360)
  // non si mostra nessuna posizione: sarebbe sbagliata (9 mm invece di 90).
  function montaggio(hMm, azienda) {
    const h = numero(hMm);
    if (!h || h <= 0) return { stato: "vuoto" };
    if (h < 150) return { stato: "cm" };
    return {
      stato: "ok",
      mm: quartoAltezza(h, azienda.montaggio.frazioneAltezza),
      dima: numeroDima(h, azienda.dima)
    };
  }

  // Larghezza dei tubolari: passo tra le canne × numero di elementi. È una stima da controllare col metro.
  function larghezzaDaPasso(passoMm, elementi) {
    const p = numero(passoMm), n = numero(elementi);
    if (!p || !n) return null;
    return Math.round(p * n);
  }

  // ───────── controlli delle misure ─────────
  // Restituisce gli avvisi (mai blocchi): il tecnico può confermare che la misura è giusta.
  function avvisiMisure(t, limiti) {
    const avvisi = [];
    const nomi = { h: "L'altezza", l: "La larghezza", p: "La profondità" };
    ["h", "l", "p"].forEach(function (k) {
      const v = numero(t[k]);
      const lim = limiti[k];
      if (v === null || v <= 0) return;
      // Errore tipico: centimetri scritti al posto dei millimetri (68 invece di 680).
      if ((k === "h" && v < 150) || (k === "l" && v < 100)) {
        avvisi.push(nomi[k] + " di " + v + " sembra in centimetri: le misure vanno in millimetri (es. 68 cm = 680).");
        return;
      }
      if (v < lim.min || v > lim.max) avvisi.push(nomi[k] + " di " + v + " mm è fuori dal solito (" + lim.min + "–" + lim.max + " mm).");
    });
    return avvisi;
  }

  // Cosa manca per salvare un termosifone. Vuoto = si può salvare.
  function mancanti(t, campi) {
    const m = [];
    if (!String(t.locale || "").trim()) m.push("la stanza");
    if (!t.tipo) m.push("il tipo di termosifone");
    if (t.tipo === "catalogo" && !String(t.marca || "").trim() && !String(t.modello || "").trim()) m.push("marca o modello");
    if (!(numero(t.h) > 0)) m.push("l'altezza");
    if (!(numero(t.l) > 0)) m.push("la larghezza");
    if (!(numero(t.p) > 0)) m.push("la profondità");
    if (!t.matricola) m.push("la matricola");
    else if (!matricolaValida(t.matricola)) m.push("una matricola giusta (8 cifre, l'ultima di controllo)");
    if (campi && campi.fotoObbligatoria && !t.fotoId) m.push("la foto");
    return m;
  }

  // ───────── conti dell'appartamento ─────────
  // All'ingresso il tecnico conta i termosifoni; alla fine i conti devono tornare, o serve una nota.
  function contiAppartamento(a) {
    const rilevati = (a.termosifoni || []).length;
    const contati = a.contati === null || a.contati === undefined ? null : +a.contati;
    return {
      contati: contati,
      rilevati: rilevati,
      tornano: contati !== null && contati === rilevati,
      mancano: contati !== null ? Math.max(0, contati - rilevati) : null
    };
  }

  // ───────── foglio per EQUO ─────────
  const INTESTAZIONE_EQUO = ["SCALA", "PIANO", "INT", "UNITA' IMMOBILIARE", "LOCALE", "ID", "DESCRIZIONE",
    "H(mm)", "L (mm)", "P (mm)", "EL", "POTENZA Δt60 (W)", "RIPARTITORE", "25% H (mm)", "SCHEDA", "TIPO", "NOTE"];

  function descrizione(t, tipi) {
    if (t.tipo === "equo") return String(t.descrizioneEquo || "");
    if (t.tipo === "catalogo") return [t.marca, t.serie, t.modello].map(function (x) { return String(x || "").trim(); }).filter(Boolean).join(" ");
    const tipo = (tipi || []).find(function (x) { return x.id === t.tipo; });
    return tipo ? tipo.etichetta : String(t.tipo || "");
  }

  // Una riga per termosifone, nello stesso ordine e con le stesse colonne dell'esportazione di EQUO.
  // La potenza resta vuota: la calcola EQUO (è il suo calcolo certificato). Anche «SCHEDA» resta vuota (❓ codici di EQUO).
  function righeEquo(c, azienda) {
    const righe = [];
    let id = 0;
    const ordinati = c.appartamenti.slice().sort(function (x, y) {
      return String(x.scala).localeCompare(String(y.scala)) || x.piano - y.piano || (+x.interno) - (+y.interno);
    });
    ordinati.forEach(function (a) {
      (a.termosifoni || []).forEach(function (t) {
        id++;
        const note = [t.note, t.letturaMatricola === "a mano" ? "matricola scritta a mano" : "",
          t.matricolaEquo && t.matricolaEquo !== t.matricola ? "sostituisce " + t.matricolaEquo : ""].filter(Boolean).join(" · ");
        righe.push([
          a.scala, a.piano, String(a.interno), a.nomeUnita || ("Interno " + a.interno), String(t.locale || "").toUpperCase(), id,
          descrizione(t, azienda.tipiTermosifone),
          numero(t.h), numero(t.l), numero(t.p), numero(t.elementi) || 0, "",
          t.matricola, quartoAltezza(t.h, azienda.montaggio.frazioneAltezza), "",
          t.conSonda ? azienda.modelliRipartitore.conSonda : azienda.modelliRipartitore.normale,
          note
        ]);
      });
    });
    return righe;
  }

  function totaliEquo(righe, azienda) {
    const normale = azienda.modelliRipartitore.normale, sonda = azienda.modelliRipartitore.conSonda;
    return [
      ["Totale " + normale, righe.filter(function (r) { return r[15] === normale; }).length],
      ["Totale " + sonda, righe.filter(function (r) { return r[15] === sonda; }).length],
      ["Totale corpi scaldanti", righe.length]
    ];
  }

  function escXml(t) {
    return String(t == null ? "" : t).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[ch];
    });
  }

  // File «Foglio di calcolo XML 2003»: lo stesso formato che esce da EQUO, si apre con Excel.
  function xmlEquo(c, azienda) {
    const righe = righeEquo(c, azienda);
    function cella(v) {
      if (v === null || v === undefined || v === "") return "<s:Cell/>";
      const tipo = typeof v === "number" ? "Number" : "String";
      return '<s:Cell><s:Data s:Type="' + tipo + '">' + escXml(v) + "</s:Data></s:Cell>";
    }
    function riga(celle) { return "<s:Row>" + celle.map(cella).join("") + "</s:Row>"; }
    const vuote = new Array(14).fill("");
    const corpo = [
      riga([c.nome]),
      riga(["RIPARTITORI"]),
      riga(INTESTAZIONE_EQUO)
    ].concat(righe.map(riga)).concat(totaliEquo(righe, azienda).map(function (t) { return riga(vuote.concat([t[0], String(t[1]), ""])); }));
    return "\ufeff<?xml version='1.0'?>\n<?mso-application progid='Excel.Sheet'?>\n" +
      '<s:Workbook xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:s="urn:schemas-microsoft-com:office:spreadsheet">\n' +
      '<s:Worksheet s:Name="Ripartitori"><s:Table>\n' + corpo.join("\n") + "\n</s:Table></s:Worksheet>\n</s:Workbook>\n";
  }

  // ───────── nuovo cantiere ─────────
  // Elenco degli interni generato: scale × piani × interni per piano, numerati di seguito (1, 2, 3…).
  function generaInterni(scale, pianoDa, pianoA, perPiano) {
    const elenco = [];
    let n = 1;
    const da = Math.round(numero(pianoDa) || 0), a = Math.round(numero(pianoA) || 0), k = Math.round(numero(perPiano) || 0);
    (scale || []).map(function (x) { return String(x).trim(); }).filter(Boolean).forEach(function (scala) {
      for (let p = da; p <= a; p++) for (let i = 0; i < k; i++) elenco.push({ scala: scala, piano: p, interno: String(n++), nomeUnita: "" });
    });
    return elenco;
  }

  // Elenco incollato da Excel: una riga per appartamento, «scala; piano; interno; nome» (tab, ; o , come separatore).
  // Le righe di intestazione o vuote si saltano; il nome è facoltativo.
  function leggiElencoIncollato(testo) {
    const elenco = [], scartate = [];
    String(testo || "").split(/\r?\n/).forEach(function (riga, i) {
      if (!riga.trim()) return;
      const c = riga.split(/\t|;|,/).map(function (x) { return x.trim(); });
      const piano = /^(pt|t|terra|piano terra)$/i.test(c[1] || "") ? 0 : numero(c[1]);
      if (c.length < 3 || piano === null || !c[2]) { scartate.push(i + 1); return; }
      elenco.push({ scala: c[0] || "Unica", piano: piano, interno: c[2], nomeUnita: c[3] || "" });
    });
    return { elenco: elenco, scartate: scartate };
  }

  function testoXml(t) {
    return String(t).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(+n); }).replace(/&amp;/g, "&");
  }

  // Legge il foglio «Ripartitori» che esporta EQUO (XML 2003, quello che si apre con Excel).
  // Cerca le colonne per nome, non per posizione; rispetta le celle saltate (attributo Index).
  function leggiFoglioEquo(xml, tipi) {
    const righe = [];
    const reRiga = /<(?:\w+:)?Row\b[^>]*>([\s\S]*?)<\/(?:\w+:)?Row>/g;
    const reCella = /<(?:\w+:)?Cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?Cell>)/g;
    let r;
    while ((r = reRiga.exec(xml))) {
      const valori = [];
      let col = 0, m;
      reCella.lastIndex = 0;
      while ((m = reCella.exec(r[1]))) {
        const idx = /Index="(\d+)"/.exec(m[1]);
        col = idx ? +idx[1] - 1 : col;
        const dato = m[2] ? /<(?:\w+:)?Data\b[^>]*>([\s\S]*?)<\/(?:\w+:)?Data>/.exec(m[2]) : null;
        valori[col] = dato ? testoXml(dato[1]).trim() : "";
        col++;
      }
      righe.push(valori);
    }
    const iTesta = righe.findIndex(function (v) { return v.indexOf("RIPARTITORE") >= 0 && v.indexOf("LOCALE") >= 0; });
    if (iTesta < 0) throw new Error("Non è il foglio «Ripartitori» di EQUO: mancano le colonne LOCALE e RIPARTITORE.");
    const testa = righe[iTesta];
    const nome = (righe[0] && righe[0][0]) || "Condominio da EQUO";
    const col = function (nomeColonna) { return testa.findIndex(function (h) { return String(h || "").replace(/\s+/g, "").toUpperCase() === nomeColonna.replace(/\s+/g, "").toUpperCase(); }); };
    const C = { scala: col("SCALA"), piano: col("PIANO"), int: col("INT"), unita: col("UNITA' IMMOBILIARE"), locale: col("LOCALE"), desc: col("DESCRIZIONE"),
      h: col("H(mm)"), l: col("L (mm)"), p: col("P (mm)"), el: col("EL"), rip: col("RIPARTITORE"), tipo: col("TIPO"), note: col("NOTE") };
    const appartamenti = new Map();
    let termosifoni = 0;
    righe.slice(iTesta + 1).forEach(function (v) {
      const g = function (k) { return C[k] >= 0 && v[C[k]] !== undefined ? v[C[k]] : ""; };
      if (!g("int") && !g("locale")) return; // righe dei totali
      const chiave = [g("scala"), g("piano"), g("int")].join("|");
      if (!appartamenti.has(chiave)) appartamenti.set(chiave, { scala: g("scala") || "Unica", piano: numero(g("piano")) || 0, interno: g("int"), nomeUnita: g("unita"), termosifoni: [] });
      const desc = g("desc");
      const tipo = (tipi || []).find(function (x) { return x.etichetta.toLowerCase() === desc.toLowerCase(); });
      const app = appartamenti.get(chiave);
      termosifoni++;
      app.termosifoni.push({
        id: "e" + termosifoni,
        locale: g("locale").charAt(0) + g("locale").slice(1).toLowerCase(),
        tipo: tipo ? tipo.id : "equo", descrizioneEquo: desc,
        marca: "", serie: "", modello: "",
        h: g("h"), l: g("l"), p: g("p"), elementi: numero(g("el")) ? g("el") : "", passo: "",
        conSonda: /N2E$/i.test(g("tipo")),
        matricola: g("rip"), matricolaEquo: g("rip"), letturaMatricola: "da EQUO",
        daEquo: true, controllato: false,
        fotoId: "", mini: "", note: g("note")
      });
    });
    return { nome: nome, appartamenti: Array.from(appartamenti.values()), termosifoni: termosifoni };
  }

  // ───────── più telefoni sullo stesso cantiere ─────────
  // Ordine degli stati: quando si uniscono due copie del cantiere vince lo stato più avanti.
  const PASSI = ["richiesto", "confermato", "in corso", "chiuso dal tecnico", "controllato", "mandato", "in Wondel"];

  // Unisce la copia arrivata (da un altro telefono) con quella di questo telefono, appartamento per appartamento:
  // vince la versione modificata più di recente (campo aggiornatoIl, messo a ogni modifica).
  // Restituisce il cantiere unito, il resoconto e i file (foto, PDF) da copiare dalla copia arrivata.
  function unisciCantiere(locale, arrivato) {
    const r = { nuovi: [], aggiornati: [], uguali: [], piuVecchi: [], file: [] };
    function fileDi(a) {
      const f = [];
      (a.termosifoni || []).forEach(function (t) { if (t.fotoId) f.push(t.fotoId); });
      if (a.manleva && a.manleva.pdfId) f.push(a.manleva.pdfId);
      if (a.assenza && a.assenza.verbaleId) f.push(a.assenza.verbaleId);
      return f;
    }
    if (!locale) {
      const copia = JSON.parse(JSON.stringify(arrivato));
      copia.appartamenti.forEach(function (a) { r.nuovi.push(a.interno); r.file = r.file.concat(fileDi(a)); });
      return { cantiere: copia, resoconto: r, cantiereNuovo: true };
    }
    const unito = JSON.parse(JSON.stringify(locale));
    arrivato.appartamenti.forEach(function (a) {
      const i = unito.appartamenti.findIndex(function (x) { return x.id === a.id; });
      if (i < 0) { unito.appartamenti.push(JSON.parse(JSON.stringify(a))); r.nuovi.push(a.interno); r.file = r.file.concat(fileDi(a)); return; }
      const qui = unito.appartamenti[i].aggiornatoIl || 0, la = a.aggiornatoIl || 0;
      if (la > qui) { unito.appartamenti[i] = JSON.parse(JSON.stringify(a)); r.aggiornati.push(a.interno); r.file = r.file.concat(fileDi(a)); }
      else if (la === qui) r.uguali.push(a.interno);
      else r.piuVecchi.push(a.interno);
    });
    if (PASSI.indexOf(arrivato.stato) > PASSI.indexOf(unito.stato)) unito.stato = arrivato.stato;
    return { cantiere: unito, resoconto: r, cantiereNuovo: false };
  }

  // ───────── tempi veri ─────────
  // Dall'inizio del rilievo (conteggio) alla fine (firma, in parte o assente), in minuti.
  function durataMinuti(a) {
    if (a.iniziatoIl == null || a.finitoIl == null || a.finitoIl < a.iniziatoIl) return null;
    return Math.round((a.finitoIl - a.iniziatoIl) / 60000);
  }
  // Media sugli appartamenti finiti con un rilievo (gli assenti senza rilievo non contano).
  function tempoMedio(c) {
    const d = c.appartamenti.filter(function (a) { return a.stato !== "assente"; }).map(durataMinuti).filter(function (x) { return x !== null; });
    if (!d.length) return { media: null, n: 0 };
    return { media: Math.round(d.reduce(function (t, x) { return t + x; }, 0) / d.length), n: d.length };
  }

  // ───────── Excel per l'amministratore ─────────
  // «Al signor Rossi ne avete montati tot»: una riga per appartamento (richiesta del 19/11).
  const INTESTAZIONE_AMMINISTRATORE = ["SCALA", "PIANO", "INTERNO", "UNITA' IMMOBILIARE", "ESITO", "RIPARTITORI INSTALLATI", "MOTIVO / NOTE", "DATA"];
  function righeAmministratore(c) {
    return c.appartamenti.slice().sort(function (x, y) {
      return String(x.scala).localeCompare(String(y.scala)) || x.piano - y.piano || (+x.interno) - (+y.interno);
    }).map(function (a) {
      const passaggio = a.stato === "assente" && a.assenza ? "passati il " + a.assenza.quando : "";
      return [a.scala, a.piano, String(a.interno), a.nomeUnita || ("Interno " + a.interno), a.stato,
        (a.termosifoni || []).length, [a.motivo, a.notaConti, passaggio].filter(Boolean).join(" · "), a.completatoIl || ""];
    });
  }
  // Foglio XML 2003 generico (si apre con Excel), stesso formato del foglio per EQUO.
  function xmlFoglio(nomeFoglio, titoli, intestazione, righe) {
    function cella(v) {
      if (v === null || v === undefined || v === "") return "<s:Cell/>";
      return '<s:Cell><s:Data s:Type="' + (typeof v === "number" ? "Number" : "String") + '">' + escXml(v) + "</s:Data></s:Cell>";
    }
    function riga(celle) { return "<s:Row>" + celle.map(cella).join("") + "</s:Row>"; }
    const corpo = titoli.map(function (t) { return riga([t]); }).concat([riga(intestazione)]).concat(righe.map(riga));
    return "﻿<?xml version='1.0'?>\n<?mso-application progid='Excel.Sheet'?>\n" +
      '<s:Workbook xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:s="urn:schemas-microsoft-com:office:spreadsheet">\n' +
      '<s:Worksheet s:Name="' + escXml(nomeFoglio) + '"><s:Table>\n' + corpo.join("\n") + "\n</s:Table></s:Worksheet>\n</s:Workbook>\n";
  }
  function xmlAmministratore(c, azienda) {
    const righe = righeAmministratore(c);
    const tot = righe.reduce(function (t, r) { return t + r[5]; }, 0);
    return xmlFoglio("Riepilogo", [c.nome + " · " + c.indirizzo, "Riepilogo per l'amministratore · " + azienda.nome],
      INTESTAZIONE_AMMINISTRATORE, righe.concat([["", "", "", "", "Totale", tot, "", ""]]));
  }

  // Nome di documento da mandare: leggibile e con l'azienda davanti, es.
  // «SEAR - Verbale di passaggio - Condominio Le Querce - Int. 6». Toglie solo i caratteri vietati nei nomi di file.
  function nomeDocumento() {
    return Array.prototype.slice.call(arguments).map(function (x) {
      return String(x == null ? "" : x).replace(/[\/\\:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
    }).filter(Boolean).join(" - ") || "Documento";
  }

  // Nome di file pulito: «Condominio Le Querce» → «condominio-le-querce».
  function nomeFile(t) {
    return String(t || "rilievo").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "rilievo";
  }

  return {
    matricolaValida: matricolaValida,
    numero: numero,
    quartoAltezza: quartoAltezza,
    numeroDima: numeroDima,
    montaggio: montaggio,
    larghezzaDaPasso: larghezzaDaPasso,
    avvisiMisure: avvisiMisure,
    mancanti: mancanti,
    contiAppartamento: contiAppartamento,
    INTESTAZIONE_EQUO: INTESTAZIONE_EQUO,
    descrizione: descrizione,
    righeEquo: righeEquo,
    totaliEquo: totaliEquo,
    xmlEquo: xmlEquo,
    nomeFile: nomeFile,
    nomeDocumento: nomeDocumento,
    generaInterni: generaInterni,
    leggiElencoIncollato: leggiElencoIncollato,
    leggiFoglioEquo: leggiFoglioEquo,
    unisciCantiere: unisciCantiere,
    durataMinuti: durataMinuti,
    tempoMedio: tempoMedio,
    INTESTAZIONE_AMMINISTRATORE: INTESTAZIONE_AMMINISTRATORE,
    righeAmministratore: righeAmministratore,
    xmlFoglio: xmlFoglio,
    xmlAmministratore: xmlAmministratore
  };
});
