/*
 * Sbroglio · app dei ripartitori (demo del 26/11/2026, rilievo dei termosifoni dal 02/12/2026).
 * Tutto resta sul telefono (IndexedDB). L'invio è simulato: nessun dato esce dal telefono.
 * Schermate: tecnico (cantieri, conteggio, rilievo dei termosifoni, matricole, firma) e ufficio (foglio per EQUO, Manda tutto, recuperi, cartello).
 * Le regole (matricola, misure, montaggio, foglio per EQUO) stanno in regole.js e si provano con «node --test».
 */
(function () {
  "use strict";

  const A = window.AZIENDA;
  const Regole = window.Regole;          // regole del rilievo, provate con «node --test»
  const matricolaValida = Regole.matricolaValida;
  const vista = document.getElementById("vista");
  const foglio = document.getElementById("foglio");
  const tastoRete = document.getElementById("rete");
  document.getElementById("azienda").textContent = "per " + A.nome;

  // ───────── aspetto: quello dell'azienda (logo e colori) o quello di Sbroglio ─────────
  const MARCHIO_SBROGLIO = document.querySelector(".marchio").innerHTML;
  let logoPdf = null; // logo dell'azienda come immagine per i PDF
  function temaScelto() {
    let t = "";
    try { t = localStorage.getItem("sbroglio-tema") || ""; } catch (e) {}
    return t || (A.tema && A.tema.nome) || "sbroglio";
  }
  function applicaTema(nome) {
    const aziendale = A.tema && nome === A.tema.nome;
    document.documentElement.dataset.tema = aziendale ? A.tema.nome : "sbroglio";
    document.querySelector(".marchio").innerHTML = aziendale
      ? '<img src="' + A.tema.logo + '" alt="' + esc(A.tema.logoAlt || A.nome) + '">'
      : MARCHIO_SBROGLIO;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", aziendale ? "#ffffff" : "#f2f0ea");
  }
  applicaTema(temaScelto());
  if (A.tema && A.tema.logo) {
    fetch(A.tema.logo).then(function (r) { return r.blob(); }).then(function (b) {
      const fr = new FileReader();
      fr.onload = function () { logoPdf = fr.result; };
      fr.readAsDataURL(b);
    }).catch(function () {});
  }
  // Logo dell'azienda in alto a destra nei PDF (manleva, verbale, cartello), se l'aspetto è quello dell'azienda.
  function logoNelPdf(doc) {
    if (!logoPdf || !A.tema || temaScelto() !== A.tema.nome) return;
    const larg = 38, alt = larg / (A.tema.logoProporzione || 2);
    try { doc.addImage(logoPdf, "PNG", 190 - larg, 10, larg, alt); } catch (e) {}
  }

  let S = null; // stato dell'app

  // ───────── salvataggio sul telefono ─────────
  let dbPromessa = null;
  function db() {
    if (!dbPromessa) {
      dbPromessa = new Promise(function (ok, ko) {
        // Versione 2: oltre allo stato c'è l'archivio «file» per foto e PDF, salvati come file veri
        // e non come testo dentro lo stato (con 100 termosifoni lo stato resta leggero).
        const r = indexedDB.open("sbroglio-ripartitori", 2);
        r.onupgradeneeded = function () {
          const d = r.result;
          if (!d.objectStoreNames.contains("kv")) d.createObjectStore("kv");
          if (!d.objectStoreNames.contains("file")) d.createObjectStore("file");
        };
        r.onsuccess = function () { ok(r.result); };
        r.onerror = function () { ko(r.error); };
      });
    }
    return dbPromessa;
  }
  async function leggiStato() {
    try {
      const d = await db();
      return await new Promise(function (ok) {
        const q = d.transaction("kv").objectStore("kv").get("stato");
        q.onsuccess = function () { ok(q.result || null); };
        q.onerror = function () { ok(null); };
      });
    } catch (e) { return null; }
  }
  async function salva() {
    try {
      const d = await db();
      await new Promise(function (ok) {
        const tx = d.transaction("kv", "readwrite");
        tx.objectStore("kv").put(S, "stato");
        tx.oncomplete = ok; tx.onerror = ok;
      });
    } catch (e) { /* senza IndexedDB la demo resta in memoria */ }
    aggiornaRete();
  }

  // Foto e PDF. Se IndexedDB manca (navigazione privata), restano in memoria finché la pagina è aperta.
  const fileInMemoria = new Map();
  function archivio(modo, azione) {
    return db().then(function (d) {
      return new Promise(function (ok) {
        const tx = d.transaction("file", modo);
        const q = azione(tx.objectStore("file"));
        tx.oncomplete = function () { ok(q && q.result !== undefined ? q.result : null); };
        tx.onerror = function () { ok(null); };
      });
    });
  }
  function salvaFile(id, blob) {
    fileInMemoria.set(id, blob);
    return archivio("readwrite", function (st) { return st.put(blob, id); }).catch(function () {});
  }
  function leggiFile(id) {
    if (!id) return Promise.resolve(null);
    return archivio("readonly", function (st) { return st.get(id); })
      .then(function (b) { return b || fileInMemoria.get(id) || null; })
      .catch(function () { return fileInMemoria.get(id) || null; });
  }
  function togliFile(id) {
    if (!id) return Promise.resolve();
    fileInMemoria.delete(id);
    return archivio("readwrite", function (st) { return st.delete(id); }).catch(function () {});
  }
  function svuotaFile() {
    fileInMemoria.clear();
    return archivio("readwrite", function (st) { return st.clear(); }).catch(function () {});
  }

  // ───────── icone ─────────
  const FRECCIA = '<svg class="freccia" viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CODICE_A_BARRE = '<svg class="icona" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 4v12M5 4v12M7 4v12M10 4v12M13 4v12M15 4v12M18 4v12" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>';
  function plurale(n, uno, tanti) { return n + " " + (n === 1 ? uno : tanti); }

  // ───────── chi usa il telefono ─────────
  function nomeTecnico() { try { return localStorage.getItem("sbroglio-tecnico") || ""; } catch (e) { return ""; } }
  function salvaNomeTecnico(n) { try { localStorage.setItem("sbroglio-tecnico", n); } catch (e) {} }

  // ───────── aiuti ─────────
  function esc(t) {
    return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function cantiere(id) { return S.cantieri.find(function (c) { return c.id === id; }); }
  function appartamento(c, id) { return c.appartamenti.find(function (a) { return a.id === id; }); }
  function oggi() { return new Date().toISOString().slice(0, 10); }
  function dataBreve(iso) { const p = iso.split("-"); return p[2] + "/" + p[1]; }
  function adesso() { return new Date().toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" }); }
  function nomePiano(p) { return p === 0 ? "piano terra" : "piano " + p; }
  function etichettaApp(a) { return "Interno " + a.interno + " · Scala " + a.scala + ", " + nomePiano(a.piano); }
  function classeStato(s) { return { "fatto": "fatto", "assente": "assente", "in parte": "in-parte", "da fare": "da-fare" }[s] || ""; }
  function misureMm(t) {
    return [t.h, t.l, t.p].map(function (v) { return Regole.numero(v) || "?"; }).join(" × ") + " mm";
  }
  function contaStati(c) {
    const n = { "da fare": 0, "fatto": 0, "assente": 0, "in parte": 0, ripartitori: 0 };
    // Un ripartitore per termosifone: i ripartitori sono i termosifoni rilevati.
    c.appartamenti.forEach(function (a) { n[a.stato]++; n.ripartitori += (a.termosifoni || []).length; });
    return n;
  }
  function vai(h) { location.hash = h; }

  // Orario per ogni interno: in ordine di scala, piano e interno, giorno per giorno.
  function assegnaOrari(c) {
    const ordinati = c.appartamenti.slice().sort(function (x, y) {
      return x.scala.localeCompare(y.scala) || x.piano - y.piano || (+x.interno) - (+y.interno);
    });
    const [h0, m0] = A.inizioGiornata.split(":").map(Number);
    const fine = 17 * 60;
    let giorno = 0, minuti = h0 * 60 + m0;
    ordinati.forEach(function (a) {
      if (minuti + A.minutiPerAppartamento > fine && giorno < c.date.length - 1) { giorno++; minuti = h0 * 60 + m0; }
      const hh = Math.floor(minuti / 60), mm = String(minuti % 60).padStart(2, "0");
      a.orario = dataBreve(c.date[giorno]) + " ore " + hh + ":" + mm;
      minuti += A.minutiPerAppartamento;
    });
  }

  // ───────── rete e coda di invio (simulata) ─────────
  function online() { return navigator.onLine && !S.simulaSenzaRete; }
  function daInviare() {
    let n = 0;
    S.cantieri.forEach(function (c) { c.appartamenti.forEach(function (a) { if (a.daInviare) n++; }); });
    return n;
  }
  // Ogni modifica a un appartamento: da inviare, con l'ora (serve a unire le copie di più telefoni).
  function segnaDaInviare(a) { a.daInviare = true; a.aggiornatoIl = Date.now(); }
  function aggiornaRete() {
    if (!S) return;
    const n = daInviare();
    tastoRete.className = "rete";
    if (!online()) {
      tastoRete.classList.add("offline");
      tastoRete.textContent = (S.simulaSenzaRete ? "Senza rete (prova)" : "Senza rete") + (n ? " · " + n + " da inviare" : "");
    } else if (n) {
      tastoRete.classList.add("attesa");
      tastoRete.textContent = "Invio… " + n + " da inviare";
    } else {
      tastoRete.classList.add("ok");
      tastoRete.textContent = "Tutto inviato";
    }
  }
  let invioInCorso = false;
  setInterval(function () {
    if (!S || invioInCorso || !online() || !daInviare()) return;
    invioInCorso = true;
    setTimeout(function () {
      // Simula l'invio di un appartamento alla volta.
      outer: for (const c of S.cantieri) {
        for (const a of c.appartamenti) { if (a.daInviare) { a.daInviare = false; break outer; } }
      }
      invioInCorso = false;
      salva();
      aggiornaInviiInPagina();
    }, 500);
  }, 800);
  // Dopo un invio non si ridisegna la pagina (un tocco o un riquadro aperto andrebbero persi):
  // si tolgono solo le scritte «da inviare» e si sblocca «Chiudi il cantiere» se è il caso.
  function aggiornaInviiInPagina() {
    const m = /^#\/cantiere\/([^/]+)/.exec(location.hash);
    const c = m && cantiere(m[1]);
    if (!c) return;
    c.appartamenti.forEach(function (a) {
      if (a.daInviare) return;
      const el = vista.querySelector('[data-inviare="' + a.id + '"]');
      if (el) el.remove();
    });
    const resto = c.appartamenti.filter(function (a) { return a.daInviare; }).length;
    const av = document.getElementById("avviso-invio");
    if (av && !resto) av.remove();
    const ch = document.getElementById("chiudi");
    if (ch && !resto && !contaStati(c)["da fare"]) ch.disabled = false;
  }
  window.addEventListener("online", aggiornaRete);
  window.addEventListener("offline", aggiornaRete);
  tastoRete.addEventListener("click", function () {
    S.simulaSenzaRete = !S.simulaSenzaRete;
    salva();
    disegna();
  });

  // ───────── foto: ridotta prima di salvarla ─────────
  function riduciFoto(file) {
    return new Promise(function (ok, ko) {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = function () {
        function tela(max) {
          const k = Math.min(1, max / Math.max(img.width, img.height));
          const cv = document.createElement("canvas");
          cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
          cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
          return cv;
        }
        // 1600 px sul lato lungo: abbastanza dettaglio per misurare con la dima, circa 250 KB.
        const grande = tela(1600), mini = tela(160).toDataURL("image/jpeg", 0.6);
        URL.revokeObjectURL(url);
        grande.toBlob(function (b) { if (b) ok({ blob: b, mini: mini }); else ko(new Error("foto non leggibile")); }, "image/jpeg", 0.75);
      };
      img.onerror = function () { URL.revokeObjectURL(url); ko(new Error("foto non leggibile")); };
      img.src = url;
    });
  }

  // ───────── esportazione: foglio per EQUO e rilievo completo ─────────
  function fileEquo(c) {
    return new File([Regole.xmlEquo(c, A)], Regole.nomeDocumento(A.sigla, "Ripartitori per EQUO", c.nome) + ".xml", { type: "text/xml" });
  }
  function fileRilievo(c) {
    const copia = JSON.parse(JSON.stringify(c));
    copia.appartamenti.forEach(function (a) {
      (a.termosifoni || []).forEach(function (t) { delete t.mini; });
      if (a.manleva) delete a.manleva.firma;
    });
    const dati = { app: "Sbroglio · ripartitori (demo)", azienda: A.nome, esportatoIl: new Date().toISOString(), cantiere: copia };
    return new File([JSON.stringify(dati, null, 2)], Regole.nomeDocumento(A.sigla, "Rilievo", c.nome) + ".json", { type: "application/json" });
  }
  // Sul telefono si apre il menu «Condividi» (mail, WhatsApp, Drive); dove non c'è, il file si scarica.
  async function condividiOScarica(file, esito) {
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: file.name });
        esito("Inviato dal menu Condividi: " + file.name);
        return;
      }
    } catch (e) {
      if (e && e.name === "AbortError") { esito("Invio annullato."); return; }
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url; link.download = file.name;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    esito("Scaricato: " + file.name);
  }
  // Tutti i file (foto, manleve, verbali) di un cantiere.
  function fileDelCantiere(c) {
    const f = [];
    c.appartamenti.forEach(function (a) {
      (a.termosifoni || []).forEach(function (t) { if (t.fotoId) f.push({ id: t.fotoId, cartella: "foto", est: ".jpg" }); });
      if (a.manleva && a.manleva.pdfId) f.push({ id: a.manleva.pdfId, cartella: "manleve", est: ".pdf" });
      if (a.assenza && a.assenza.verbaleId) f.push({ id: a.assenza.verbaleId, cartella: "verbali", est: ".pdf" });
    });
    return f;
  }
  // Copia completa del cantiere in un .zip: rilievo, foto, PDF, foglio per EQUO, Excel per l'amministratore.
  // Serve a tre cose: non perdere niente se il telefono si rompe; passare il cantiere dall'ufficio ai tecnici;
  // riportare in ufficio il lavoro di ogni tecnico (che lo importa e lo unisce).
  async function creaZip(c) {
    const zip = new window.JSZip();
    zip.file("rilievo.json", JSON.stringify({ app: "sbroglio-ripartitori", versione: 2, azienda: A.nome, tecnico: nomeTecnico(),
      esportatoIl: new Date().toISOString(), cantiere: c }, null, 2));
    zip.file("ripartitori-per-EQUO.xml", Regole.xmlEquo(c, A));
    zip.file("riepilogo-per-amministratore.xml", Regole.xmlAmministratore(c, A));
    zip.file("LEGGIMI.txt", "Copia del cantiere «" + c.nome + "» fatta con Sbroglio il " + adesso() + (nomeTecnico() ? " da " + nomeTecnico() : "") + ".\n" +
      "rilievo.json = tutti i dati (si importa nell'app con «Ricevi un cantiere o un rilievo»).\n" +
      "foto/, manleve/, verbali/ = i file. I due .xml si aprono con Excel.\n");
    let mancanti = 0;
    for (const f of fileDelCantiere(c)) {
      const blob = await leggiFile(f.id);
      if (blob) zip.file(f.cartella + "/" + f.id + f.est, blob); else mancanti++;
    }
    const blob = await zip.generateAsync({ type: "blob", compression: "STORE" });
    return { file: new File([blob], Regole.nomeDocumento(A.sigla, "Copia cantiere", c.nome, oggi()) + ".zip", { type: "application/zip" }), mancanti: mancanti };
  }
  // Due tocchi: «Prepara» crea lo zip (ci vuole qualche secondo), «Manda» lo condivide. Il telefono
  // apre il menu Condividi solo se il tocco è appena avvenuto, per questo non si fa tutto in un tocco.
  function sezioneCopia(prefisso) {
    return '<div class="scheda"><p><strong>Copia di sicurezza</strong></p>' +
      '<p class="sotto">Un file con tutto il cantiere: dati, foto, manleve e verbali. Mandalo all\'ufficio (WhatsApp, mail, Drive) a fine giornata: finché non c\'è il collegamento al server, i dati esistono solo su questo telefono.</p>' +
      '<button class="tasto" type="button" id="' + prefisso + '-prepara">Prepara la copia</button>' +
      '<button class="tasto primario" type="button" id="' + prefisso + '-manda" hidden>Manda la copia</button>' +
      '<p class="sotto" id="' + prefisso + '-esito" aria-live="polite"></p></div>';
  }
  function collegaCopia(prefisso, c) {
    const prep = document.getElementById(prefisso + "-prepara"), manda = document.getElementById(prefisso + "-manda"), esito = document.getElementById(prefisso + "-esito");
    if (!prep) return;
    prep.onclick = async function () {
      prep.disabled = true; esito.textContent = "Preparo la copia…";
      try {
        const r = await creaZip(c);
        const mb = (r.file.size / 1048576).toFixed(1);
        esito.textContent = "Pronta: " + r.file.name + " (" + mb + " MB)" + (r.mancanti ? " · " + r.mancanti + " file non trovati" : "") +
          (r.file.size > 20 * 1048576 ? ". Pesa più di 20 MB: per mail può essere troppo grande, meglio WhatsApp o Drive." : ".");
        prep.hidden = true; manda.hidden = false;
        manda.onclick = function () { condividiOScarica(r.file, function (t) { esito.textContent = t; }); };
      } catch (e) { esito.textContent = "Copia non riuscita: " + (e && e.message ? e.message : e); prep.disabled = false; }
    };
  }

  // Ricevi un cantiere (dall'ufficio) o un rilievo (da un tecnico): si importa la copia .zip e si unisce.
  function importa() {
    return {
      html:
        '<a class="indietro" href="javascript:history.back()">' + FRECCIA + 'Indietro</a><h1>Ricevi un cantiere o un rilievo</h1>' +
        '<p class="sotto">Scegli la copia (.zip) arrivata per WhatsApp, mail o Drive. Se il cantiere è già su questo telefono, l\'app unisce appartamento per appartamento: vince la versione modificata per ultima. Niente viene cancellato.</p>' +
        '<label class="tasto primario" for="file-copia">Scegli la copia</label>' +
        '<input id="file-copia" class="file-invisibile" type="file" accept=".zip,application/zip,.json,application/json">' +
        '<div id="esito-importa" aria-live="polite"></div>',
      dopo: function () {
        document.getElementById("file-copia").onchange = async function () {
          const f = this.files && this.files[0];
          const out = document.getElementById("esito-importa");
          if (!f) return;
          out.innerHTML = '<p class="sotto">Leggo la copia…</p>';
          try {
            let dati, zip = null;
            if (/\.json$/i.test(f.name)) dati = JSON.parse(await f.text());
            else { zip = await window.JSZip.loadAsync(f); dati = JSON.parse(await zip.file("rilievo.json").async("string")); }
            if (!dati || !dati.cantiere || !Array.isArray(dati.cantiere.appartamenti)) throw new Error("non è una copia di un cantiere Sbroglio");
            const qui = cantiere(dati.cantiere.id);
            const u = Regole.unisciCantiere(qui, dati.cantiere);
            let copiati = 0;
            if (zip) {
              for (const id of u.resoconto.file) {
                const voce = zip.file(new RegExp("^(foto|manleve|verbali)/" + id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\.(jpg|pdf)$"))[0];
                if (voce) { await salvaFile(id, await voce.async("blob")); copiati++; }
              }
            }
            if (qui) S.cantieri[S.cantieri.indexOf(qui)] = u.cantiere; else S.cantieri.push(u.cantiere);
            await salva();
            const r = u.resoconto;
            const elenco = function (t, x) { return x.length ? '<li>' + t + ': ' + x.length + ' (int. ' + x.map(esc).join(", ") + ')</li>' : ""; };
            out.innerHTML = '<div class="scheda"><p class="esito-codice ok">' + (u.cantiereNuovo ? "Cantiere nuovo su questo telefono" : "Copia unita") + ': ' + esc(u.cantiere.nome) + '</p>' +
              '<ul class="resoconto">' + elenco("Appartamenti nuovi", r.nuovi) + elenco("Aggiornati con la copia arrivata", r.aggiornati) +
              elenco("Uguali", r.uguali) + elenco("Tenuti quelli di questo telefono, più recenti", r.piuVecchi) + '</ul>' +
              '<p class="sotto">' + copiati + ' file copiati (foto, manleve, verbali)' + (dati.tecnico ? ' · copia di ' + esc(dati.tecnico) : '') + '.</p>' +
              '<a class="tasto" href="#/ufficio/' + u.cantiere.id + '">Apri in ufficio</a><a class="tasto" href="#/cantiere/' + u.cantiere.id + '">Apri come tecnico</a></div>';
          } catch (e) {
            out.innerHTML = '<p class="errore">Copia non letta: ' + esc(e && e.message ? e.message : e) + '.</p>';
          }
        };
      }
    };
  }

  function sezioneEsporta(c) {
    const n = Regole.righeEquo(c, A).length;
    return '<div class="scheda">' +
      '<p><strong>' + n + (n === 1 ? ' termosifone' : ' termosifoni') + '</strong> nel foglio per EQUO, con le stesse 17 colonne che escono da EQUO.</p>' +
      '<p class="sotto">La potenza resta vuota: la calcola EQUO. Le foto restano sul telefono e arriveranno con il collegamento al PC di ' + esc(A.sigla) + '.</p>' +
      '<div class="tasti-due"><button class="tasto" id="esporta-equo" type="button"' + (n ? "" : " disabled") + '>Foglio per EQUO</button>' +
      '<button class="tasto" id="esporta-json" type="button">Tutto il rilievo</button></div>' +
      '<p class="sotto" id="esito-esporta" aria-live="polite"></p></div>';
  }
  function collegaEsporta(c) {
    const esito = function (t) { const el = document.getElementById("esito-esporta"); if (el) el.textContent = t; };
    const e1 = document.getElementById("esporta-equo"), e2 = document.getElementById("esporta-json");
    if (e1) e1.onclick = function () { condividiOScarica(fileEquo(c), esito); };
    if (e2) e2.onclick = function () { condividiOScarica(fileRilievo(c), esito); };
  }

  // ───────── lettore del codice a barre ─────────
  function apriLettore(quandoLetto) {
    foglio.hidden = false;
    if (!window.ZXing) {
      foglio.innerHTML =
        '<h1>Lettore non disponibile</h1>' +
        '<p class="sotto">La libreria del lettore non è stata caricata (serve la rete la prima volta). Scrivi le 8 cifre a mano.</p>' +
        '<button class="tasto primario" id="chiudi-lettore">Scrivo a mano</button>';
      document.getElementById("chiudi-lettore").onclick = chiudiFoglio;
      return;
    }
    foglio.innerHTML =
      '<h1>Inquadra il codice</h1>' +
      '<p class="consiglio">Tieni il telefono <strong>di fronte</strong> al codice, non di sbieco, a una spanna di distanza.</p>' +
      '<div class="mirino"><video id="video" playsinline muted autoplay></video><div class="riquadro" aria-hidden="true"></div>' +
      '<p class="letto-grande" id="letto-grande" hidden></p></div>' +
      '<p class="errore" id="errore-lettore" hidden></p>' +
      '<div class="tasti-due"><button class="tasto" id="torcia" type="button" hidden>Accendi la torcia</button>' +
      '<button class="tasto" id="chiudi-lettore" type="button">Scrivo a mano</button></div>';
    // Impostazioni normali di ZXing (provate dal vivo da Dada il 27/11): limitare i formati
    // con le regole della libreria a volte blocca la lettura. Gli altri codici si scartano dopo.
    const lettore = new ZXing.BrowserMultiFormatReader(undefined, 250);
    let chiuso = false, ultimo = "", torciaAccesa = false;
    function chiudi() { if (chiuso) return; chiuso = true; try { lettore.reset(); } catch (e) {} chiudiFoglio(); }
    document.getElementById("chiudi-lettore").onclick = chiudi;
    lettore.decodeFromConstraints(
      { video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } } },
      document.getElementById("video"),
      function (risultato) {
        if (!risultato || chiuso) return;
        const testo = risultato.getText();
        if (risultato.getBarcodeFormat() !== ZXing.BarcodeFormat.EAN_8 || !matricolaValida(testo)) return;
        // Si accetta solo se lo stesso numero esce due volte di fila: niente letture a metà.
        if (testo !== ultimo) { ultimo = testo; return; }
        chiuso = true;
        try { lettore.reset(); } catch (e) {}
        if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
        const g = document.getElementById("letto-grande");
        g.hidden = false; g.textContent = testo;
        setTimeout(function () { chiudiFoglio(); quandoLetto(testo); }, 700);
      }
    ).then(function () {
      // Torcia: c'è su Android (Chrome), su iPhone di solito no. Il tasto compare solo se il telefono la offre.
      const v = document.getElementById("video");
      const traccia = v && v.srcObject && v.srcObject.getVideoTracks()[0];
      const cap = traccia && traccia.getCapabilities ? traccia.getCapabilities() : {};
      if (!cap.torch) return;
      const t = document.getElementById("torcia");
      t.hidden = false;
      t.onclick = function () {
        torciaAccesa = !torciaAccesa;
        traccia.applyConstraints({ advanced: [{ torch: torciaAccesa }] }).catch(function () {});
        t.textContent = torciaAccesa ? "Spegni la torcia" : "Accendi la torcia";
      };
    }).catch(function (e) {
      const el = document.getElementById("errore-lettore");
      if (el) { el.hidden = false; el.textContent = "La fotocamera non si apre (" + (e && e.name ? e.name : "errore") + "). Controlla il permesso della fotocamera, oppure scrivi a mano."; }
    });
  }
  function chiudiFoglio() { foglio.hidden = true; foglio.innerHTML = ""; foglio.classList.remove("chiaro"); }

  // ───────── firma col dito ─────────
  function apriFirma(titolo, quandoFirmato) {
    foglio.hidden = false;
    foglio.innerHTML =
      '<h1>' + esc(titolo) + '</h1>' +
      '<p class="sotto">Firma con il dito nello spazio chiaro.</p>' +
      '<canvas class="firma" id="tela"></canvas>' +
      '<div class="tasti-due" style="margin-top:12px">' +
      '<button class="tasto" id="cancella">Cancella</button>' +
      '<button class="tasto primario" id="conferma" disabled>Conferma la firma</button></div>' +
      '<button class="tasto leggero" id="annulla">Annulla</button>';
    const tela = document.getElementById("tela");
    const dpr = window.devicePixelRatio || 1;
    const r = tela.getBoundingClientRect();
    tela.width = r.width * dpr; tela.height = r.height * dpr;
    const ctx = tela.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#111";
    let disegno = false, tratti = 0;
    function punto(e) { const b = tela.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }
    tela.addEventListener("pointerdown", function (e) { disegno = true; tela.setPointerCapture(e.pointerId); const p = punto(e); ctx.beginPath(); ctx.moveTo(p[0], p[1]); });
    tela.addEventListener("pointermove", function (e) { if (!disegno) return; const p = punto(e); ctx.lineTo(p[0], p[1]); ctx.stroke(); tratti++; if (tratti > 8) document.getElementById("conferma").disabled = false; });
    tela.addEventListener("pointerup", function () { disegno = false; });
    document.getElementById("cancella").onclick = function () { ctx.clearRect(0, 0, tela.width, tela.height); tratti = 0; document.getElementById("conferma").disabled = true; };
    document.getElementById("annulla").onclick = chiudiFoglio;
    document.getElementById("conferma").onclick = function () {
      // Firma ridotta e su fondo bianco: pesa pochi KB invece di qualche MB.
      const piccola = document.createElement("canvas");
      piccola.width = 600; piccola.height = Math.round(600 * tela.height / tela.width);
      const pc = piccola.getContext("2d");
      pc.fillStyle = "#fff"; pc.fillRect(0, 0, piccola.width, piccola.height);
      pc.drawImage(tela, 0, 0, piccola.width, piccola.height);
      const img = piccola.toDataURL("image/jpeg", 0.8);
      chiudiFoglio();
      quandoFirmato(img);
    };
  }

  // ───────── PDF della manleva ─────────
  function creaPdfManleva(c, a) {
    if (!window.jspdf) return null;
    const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
    let y = 20;
    doc.setFont("helvetica", "bold"); doc.setFontSize(16);
    doc.setProperties({ title: Regole.nomeDocumento(A.sigla, "Manleva", c.nome), author: A.nome, creator: "Sbroglio" });
    logoNelPdf(doc);
    doc.text("Dichiarazione di fine intervento", 20, y); y += 8;
    doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    doc.text(A.nome + " · documento generato con Sbroglio (demo)", 20, y); y += 10;
    doc.setFontSize(11);
    [
      "Condominio: " + c.nome + ", " + c.indirizzo,
      "Appartamento: " + etichettaApp(a),
      "Data e ora: " + a.manleva.quando,
      "Firmato da: " + a.manleva.nome,
      "Tecnico: " + (a.tecnico || nomeTecnico() || "—")
    ].forEach(function (t) { doc.text(t, 20, y); y += 6; });
    y += 4;
    doc.setFont("helvetica", "bold"); doc.text("Termosifoni e ripartitori", 20, y); y += 6;
    doc.setFont("helvetica", "normal");
    (a.termosifoni || []).forEach(function (t) {
      if (y > 270) { doc.addPage(); y = 20; }
      doc.text("· " + (t.locale || "stanza ?") + " — matricola " + t.matricola + " — " + misureMm(t), 22, y); y += 6;
    });
    if (a.stato === "in parte") { y += 2; doc.text("Intervento fatto in parte: " + (a.motivo || ""), 20, y); y += 6; }
    y += 4;
    A.manleva.forEach(function (par) {
      const righe = doc.splitTextToSize(par, 170);
      doc.text(righe, 20, y); y += righe.length * 5.5 + 3;
    });
    if (a.note) { const righe = doc.splitTextToSize("Note: " + a.note, 170); doc.text(righe, 20, y); y += righe.length * 5.5 + 3; }
    y += 4;
    if (y > 230) { doc.addPage(); y = 20; }
    doc.text("Firma dell'inquilino", 20, y); y += 3;
    const prop = doc.getImageProperties(a.manleva.firma);
    const larg = 70, alt = Math.min(50, larg * prop.height / prop.width);
    doc.addImage(a.manleva.firma, "JPEG", 20, y, alt * prop.width / prop.height, alt);
    if (y > 240) { doc.addPage(); y = 20; }
    return doc.output("blob");
  }
  // File salvati (PDF, foto): su iPhone un file si apre solo se il link è già pronto quando si tocca
  // (niente attese dopo il tocco). Per questo il file si prepara appena si apre la schermata e il tasto
  // «Apri» è un link vero; «Condividi o stampa» apre il menu del telefono (anteprima, Salva su File, Stampa).
  function tastiFile(prefisso, cosa) {
    return '<div class="tasti-due"><a class="tasto" id="' + prefisso + '-apri" aria-disabled="true">Scarica ' + cosa + '</a>' +
      '<button class="tasto" type="button" id="' + prefisso + '-condividi" disabled>Condividi o stampa</button></div>' +
      '<p class="sotto" id="' + prefisso + '-esito" aria-live="polite"></p>';
  }
  function collegaTastiFile(prefisso, fileId, nomeFile) {
    const apri = document.getElementById(prefisso + "-apri"), cond = document.getElementById(prefisso + "-condividi");
    if (!apri || !fileId) return;
    leggiFile(fileId).then(function (blob) {
      if (!blob) { apri.textContent = "File non trovato"; return; }
      apri.href = URL.createObjectURL(blob); apri.target = "_blank"; apri.rel = "noopener";
      apri.download = nomeFile;   // senza, il telefono lo chiama «unknown.pdf»
      apri.removeAttribute("aria-disabled");
      const file = new File([blob], nomeFile, { type: blob.type || "application/pdf" });
      cond.disabled = false;
      cond.onclick = function () {
        condividiOScarica(file, function (t) { const e = document.getElementById(prefisso + "-esito"); if (e) e.textContent = t; });
      };
    });
  }
  // Righe che aprono un file (foto o PDF): il link si prepara subito, come sopra.
  function preparaLinkFile(selettore, attributo) {
    Array.prototype.forEach.call(document.querySelectorAll(selettore), function (el) {
      const id = el.getAttribute(attributo);
      if (!id) return;
      leggiFile(id).then(function (blob) {
        if (!blob) return;
        el.href = URL.createObjectURL(blob); el.target = "_blank"; el.rel = "noopener";
        if (el.getAttribute("data-nome")) el.download = el.getAttribute("data-nome");
      });
    });
  }
  // Nomi dei PDF da mandare: «SEAR - Manleva - Condominio Le Querce - Int. 1.pdf» (non «unknown.pdf»).
  function nomePdf(c, a, cosa) { return Regole.nomeDocumento(A.sigla, cosa, c.nome, "Int. " + a.interno) + ".pdf"; }


  // ═════════ SCHERMATE ═════════

  function home() {
    return {
      html:
        '<h1>App dei ripartitori</h1>' +
        '<p class="sotto per-azienda">per ' + esc(A.nome) + '</p>' +
        '<p class="sotto">Chi sei?</p>' +
        '<a class="scheda" href="#/tecnico"><strong>Sono il tecnico</strong><p class="sotto">Cantieri, conteggio dei termosifoni, rilievo e matricole, firma della manleva.</p></a>' +
        '<a class="scheda" href="#/ufficio"><strong>Sono in ufficio</strong><p class="sotto">Controllo dei cantieri, foglio per EQUO, «Manda tutto», appartamenti da recuperare, cartello.</p></a>' +
        '<a class="tasto leggero" href="#/guida">Guida per i tecnici</a>' +
        '<h2>Demo</h2>' +
        '<p class="sotto">Tocca il segnale in alto a destra per provare il lavoro senza rete.</p>' +
        (A.tema ? '<p class="sotto">Aspetto dell\'app:</p><div class="chips"><button type="button" class="chip' + (temaScelto() === A.tema.nome ? " scelto" : "") + '" data-scegli-tema="' + esc(A.tema.nome) + '">' + esc(A.sigla) + '</button>' +
          '<button type="button" class="chip' + (temaScelto() !== A.tema.nome ? " scelto" : "") + '" data-scegli-tema="sbroglio">Sbroglio</button></div>' : '') +
        '<button class="tasto" id="esempio">Prova con lavori già a metà</button>' +
        '<p class="sotto">Riempie la demo con dati inventati, come se il tecnico avesse già lavorato: un appartamento finito, uno fatto in parte, un assente, uno a metà, più un cantiere chiuso da controllare in ufficio. Cancella le tue prove.</p>' +
        '<button class="tasto leggero" id="ricomincia">Ricomincia la demo da capo</button>',
      dopo: function () {
        // Attenzione: «data-tema» ce l'ha anche la pagina (<html>); i tasti hanno un segno tutto loro,
        // altrimenti ogni tocco in qualunque punto ridisegnava la pagina (errore del 02/12, trovato dal collaudo).
        Array.prototype.forEach.call(vista.querySelectorAll("button[data-scegli-tema]"), function (b) {
          b.onclick = function () {
            try { localStorage.setItem("sbroglio-tema", b.getAttribute("data-scegli-tema")); } catch (e) {}
            applicaTema(b.getAttribute("data-scegli-tema")); disegna();
          };
        });
        document.getElementById("esempio").onclick = async function () {
          S = window.datiDemo(); window.datiEsempio(S); S.cantieri.forEach(assegnaOrari);
          await svuotaFile(); await salva(); vai("#/tecnico");
        };
        document.getElementById("ricomincia").onclick = function () {
          this.textContent = "Tocca ancora per cancellare tutto quello che hai provato";
          this.onclick = async function () { S = window.datiDemo(); S.cantieri.forEach(assegnaOrari); await svuotaFile(); await salva(); disegna(); };
        };
      }
    };
  }

  function tecnico() {
    // Prima volta su questo telefono: come si chiama il tecnico (finisce in manleve, verbali e rilievo).
    if (!nomeTecnico() || location.hash === "#/tecnico/nome") {
      return {
        html: '<a class="indietro" href="#/">' + FRECCIA + 'Inizio</a><h1>Come ti chiami?</h1>' +
          '<p class="sotto">Il tuo nome va su manleve, verbali e rilievi fatti da questo telefono. Se il telefono passa a un collega, lui scrive il suo da «Non sei tu?».</p>' +
          '<label for="nome-tecnico">Nome e cognome</label><input id="nome-tecnico" autocomplete="name" value="' + esc(nomeTecnico()) + '">' +
          '<button class="tasto primario" id="salva-nome">Avanti</button>',
        dopo: function () {
          const campo = document.getElementById("nome-tecnico");
          campo.focus();
          document.getElementById("salva-nome").onclick = function () {
            const n = campo.value.trim();
            if (!n) { campo.focus(); return; }
            salvaNomeTecnico(n);
            location.hash === "#/tecnico" ? disegna() : vai("#/tecnico");
          };
        }
      };
    }
    const attivi = S.cantieri.filter(function (c) { return ["confermato", "in corso"].indexOf(c.stato) >= 0; });
    return {
      html:
        '<a class="indietro" href="#/">' + FRECCIA + 'Inizio</a><h1>I tuoi cantieri</h1>' +
        '<p class="chi-sei">Sei <strong>' + esc(nomeTecnico()) + '</strong></p>' +
        '<a class="tasto-testo" href="#/tecnico/nome">Non sei ' + esc(nomeTecnico().split(" ")[0]) + '? Scrivi il tuo nome</a>' +
        (attivi.length ? attivi.map(function (c) {
          const n = contaStati(c), tot = c.appartamenti.length, fatti = tot - n["da fare"];
          return '<a class="scheda" href="#/cantiere/' + c.id + '">' +
            '<div class="riga"><strong>' + esc(c.nome) + '</strong><span class="stato ' + (c.stato === "in corso" ? "attivo" : "") + '">' + esc(c.stato) + '</span></div>' +
            '<p class="sotto">' + esc(c.indirizzo) + ' · ' + c.date.map(dataBreve).join(", ") + '</p>' +
            '<div class="barra-avanzamento"><span style="width:' + Math.round(fatti / tot * 100) + '%"></span></div>' +
            '<p class="sotto">' + fatti + ' di ' + tot + ' appartamenti · ' + n.ripartitori + ' ripartitori</p></a>';
        }).join("") : '<p class="sotto">Nessun cantiere aperto.</p>') +
        '<a class="tasto leggero" href="#/importa">Ricevi un cantiere o un rilievo</a>' +
        '<a class="tasto leggero" href="#/guida">Guida per i tecnici</a>'
    };
  }

  function schedaCantiere(cid) {
    const c = cantiere(cid);
    if (!c) return nonTrovato();
    const n = contaStati(c), tot = c.appartamenti.length, fatti = tot - n["da fare"];
    const perGiorno = {};
    c.appartamenti.forEach(function (a) { if (a.completatoIl) perGiorno[a.completatoIl] = (perGiorno[a.completatoIl] || 0) + 1; });
    const scale = {};
    c.appartamenti.forEach(function (a) { (scale[a.scala] = scale[a.scala] || []).push(a); });
    // Google Maps: i tecnici usano Android. Il link universale apre l'app Maps (va anche su iPhone).
    const mappe = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(c.indirizzo);
    const nInvio = c.appartamenti.filter(function (a) { return a.daInviare; }).length;

    const dettagli = '<dl class="dati">' +
      '<dt>Lavoro</dt><dd>' + esc(c.lavoro) + '</dd>' +
      '<dt>Materiale</dt><dd>' + esc(c.materiale) + '</dd>' +
      '<dt>Giorni</dt><dd>' + c.date.map(dataBreve).join(", ") + '</dd>' +
      '<dt>Stato</dt><dd>' + esc(c.stato) + '</dd></dl>' +
      '<a class="tasto" href="' + mappe + '" target="_blank" rel="noopener">Portami lì</a>';
    let html =
      '<a class="indietro" href="#/tecnico">' + FRECCIA + 'Cantieri</a>' +
      '<h1>' + esc(c.nome) + '</h1>' +
      '<p class="sotto">' + esc(c.indirizzo) + '</p>' +
      // Prima di arrivare servono lavoro, materiale e strada; in cantiere serve la lista: i dettagli si chiudono.
      (c.stato === "confermato" ? '<div class="scheda">' + dettagli + '</div>'
        : '<div class="scheda dettagli"><button type="button" class="apri-dettagli" id="apri-dettagli" aria-expanded="false" aria-controls="corpo-dettagli">Dettagli del lavoro e strada</button>' +
          '<div id="corpo-dettagli" hidden>' + dettagli + '</div></div>');

    if (c.stato === "confermato") {
      html += '<button class="tasto primario" id="apri">Inizia il cantiere</button>';
    }
    const giorni = Object.keys(perGiorno).sort();
    html +=
      '<p class="avanzamento"><strong>' + fatti + ' di ' + tot + '</strong> appartamenti</p>' +
      '<div class="barra-avanzamento"><span style="width:' + Math.round(fatti / tot * 100) + '%"></span></div>' +
      '<p>' + plurale(n.fatto, "fatto", "fatti") + ' · ' + (n.assente + n["in parte"]) + ' da recuperare</p>' +
      '<p class="sotto">' + plurale(n.ripartitori, "termosifone rilevato", "termosifoni rilevati") +
      (giorni.length ? ' · ' + giorni.map(function (g) { return (g === oggi() ? "oggi " : dataBreve(g) + ": ") + plurale(perGiorno[g], "appartamento", "appartamenti"); }).join(" · ") : "") + '</p>';

    // Il primo «da fare» della lista è il prossimo: segno arancio, così il tecnico non deve cercare.
    const prossimo = c.stato === "in corso" ? Object.keys(scale).sort().reduce(function (t, k) { return t.concat(scale[k]); }, []).find(function (a) { return a.stato === "da fare"; }) : null;
    Object.keys(scale).sort().forEach(function (s) {
      html += '<h2>Scala ' + esc(s) + '</h2><ul class="lista">' +
        scale[s].map(function (a) {
          const eProssimo = prossimo && prossimo.id === a.id;
          return '<li' + (eProssimo ? ' class="prossimo"' : '') + '><a href="#/app/' + c.id + '/' + a.id + '">' +
            '<span class="grande">Int. ' + esc(a.interno) + '</span>' +
            '<span class="orario">' + esc(nomePiano(a.piano)) + '<br>' + esc(a.orario) + (a.daInviare ? '<br><span class="da-inviare" data-inviare="' + a.id + '">da inviare</span>' : '') + '</span>' +
            (eProssimo ? '<span class="stato prossimo">prossimo</span>' : '<span class="stato ' + classeStato(a.stato) + '">' + esc(a.stato) + '</span>') + '</a></li>';
        }).join("") + '</ul>';
    });

    if (c.stato === "in corso") {
      html += '<button class="tasto leggero" id="agg-app" type="button">+ Appartamento non in elenco</button>' +
        '<div class="scheda" id="pannello-app" hidden><div class="tre-campi">' +
        '<div><label for="na-scala">Scala</label><input id="na-scala" value="' + esc(Object.keys(scale).sort()[0] || "") + '"></div>' +
        '<div><label for="na-piano">Piano</label><input id="na-piano" inputmode="numeric" placeholder="0 = terra"></div>' +
        '<div><label for="na-int">Interno</label><input id="na-int"></div></div>' +
        '<p class="errore" id="na-errore" hidden></p><button class="tasto primario" id="na-ok" type="button">Aggiungi e apri</button></div>';
    }
    if (c.stato !== "confermato") html += '<h2>Rilievo</h2>' + sezioneEsporta(c) + sezioneCopia("copia");

    if (c.stato === "in corso") {
      html += '<h2>Fine cantiere</h2>';
      if (nInvio) html += '<p class="avviso" id="avviso-invio">' + nInvio + ' appartamenti ancora da inviare. Il cantiere si chiude quando vedi «Tutto inviato».</p>';
      if (n["da fare"]) html += '<p class="sotto">' + n["da fare"] + ' appartamenti ancora da fare: segnali come assenti o finiscili prima di chiudere.</p>';
      html += '<button class="tasto primario" id="chiudi" ' + (nInvio || n["da fare"] ? "disabled" : "") + '>Chiudi il cantiere</button>';
    }
    return {
      html: html,
      dopo: function () {
        const ap = document.getElementById("apri");
        if (ap) ap.onclick = function () { c.stato = "in corso"; salva(); disegna(); };
        const ch = document.getElementById("chiudi");
        if (ch) ch.onclick = function () { c.stato = "chiuso dal tecnico"; salva(); vai("#/tecnico"); };
        collegaEsporta(c);
        collegaCopia("copia", c);
        // Tendina fatta con un tasto: quella standard (details) su Safari non risponde bene ai tocchi.
        const ad = document.getElementById("apri-dettagli");
        if (ad) ad.onclick = function () {
          const aperta = ad.getAttribute("aria-expanded") === "true";
          ad.setAttribute("aria-expanded", String(!aperta));
          document.getElementById("corpo-dettagli").hidden = aperta;
        };
        const ag = document.getElementById("agg-app");
        if (ag) ag.onclick = function () { document.getElementById("pannello-app").hidden = false; ag.hidden = true; document.getElementById("na-int").focus(); };
        const ok = document.getElementById("na-ok");
        if (ok) ok.onclick = function () {
          const scala = document.getElementById("na-scala").value.trim() || "Unica";
          const piano = Regole.numero(document.getElementById("na-piano").value);
          const interno = document.getElementById("na-int").value.trim();
          const err = document.getElementById("na-errore");
          if (piano === null || !interno) { err.hidden = false; err.textContent = "Scrivi piano e interno."; return; }
          if (c.appartamenti.some(function (x) { return x.scala === scala && String(x.interno) === interno; })) { err.hidden = false; err.textContent = "L'interno " + interno + " della scala " + scala + " c'è già."; return; }
          const a = nuovoAppartamento(c.id + "-x" + Date.now(), { scala: scala, piano: piano, interno: interno });
          a.orario = "aggiunto in cantiere";
          c.appartamenti.push(a);
          segnaDaInviare(a); salva();
          vai("#/app/" + c.id + "/" + a.id);
        };
      }
    };
  }

  function schedaAppartamento(cid, aid) {
    const c = cantiere(cid), a = c && appartamento(c, aid);
    if (!a) return nonTrovato();
    a.termosifoni = a.termosifoni || [];
    const chiuso = !!a.manleva || a.stato === "assente";
    const conti = Regole.contiAppartamento(a);
    let html =
      '<a class="indietro" href="#/cantiere/' + c.id + '">' + FRECCIA + '' + esc(c.nome) + '</a>' +
      '<h1>' + esc("Interno " + a.interno) + '</h1>' +
      '<p class="sotto">Scala ' + esc(a.scala) + ', ' + esc(nomePiano(a.piano)) + ' · ' + esc(a.orario) + (a.nomeUnita ? ' · ' + esc(a.nomeUnita) : '') + '</p>' +
      '<p><span class="stato ' + classeStato(a.stato) + '">' + esc(a.stato) + '</span>' + (a.motivo ? ' <span class="sotto">' + esc(a.motivo) + '</span>' : "") + '</p>';

    if (c.stato === "confermato") {
      html += '<p class="avviso">Il cantiere non è ancora iniziato.</p><a class="tasto primario" href="#/cantiere/' + c.id + '">Vai al cantiere</a>';
      return { html: html };
    }

    // 1 · Conteggio all'ingresso: prima di toccare un termosifone, quanti sono?
    if (!chiuso && conti.contati === null) {
      html +=
        '<div class="scheda passo"><h2 class="in-scheda">Prima di iniziare</h2>' +
        '<label for="contati">Quanti termosifoni ci sono in casa?</label>' +
        '<p class="sotto">Fai un giro veloce: conta anche bagni, corridoio, cantina e soffitta.</p>' +
        '<div class="contatore"><button class="tasto" type="button" id="meno" aria-label="Uno in meno">−</button>' +
        '<input id="contati" type="number" inputmode="numeric" min="0" max="40" value="' + (a.termosifoni.length || 4) + '">' +
        '<button class="tasto" type="button" id="piu" aria-label="Uno in più">+</button></div>' +
        '<button class="tasto primario" id="conta">Inizia il rilievo</button></div>' +
        '<button class="tasto leggero" id="assente">Non c\'è nessuno: assente</button>' +
        '<div id="pannello-motivo"></div>';
      return {
        html: html,
        dopo: function () {
          const campo = document.getElementById("contati");
          document.getElementById("meno").onclick = function () { campo.value = Math.max(0, (+campo.value || 0) - 1); };
          document.getElementById("piu").onclick = function () { campo.value = Math.min(40, (+campo.value || 0) + 1); };
          document.getElementById("conta").onclick = function () {
            const n = Regole.numero(campo.value);
            if (n === null) { campo.focus(); return; }
            a.contati = n; a.iniziatoIl = a.iniziatoIl || Date.now(); a.tecnico = nomeTecnico();
            segnaDaInviare(a); salva(); disegna();
          };
          document.getElementById("assente").onclick = function () { chiediMotivo(a, "assente", function () { segnaAssente(c, a); }); };
        }
      };
    }

    // 2 · Termosifoni rilevati, uno alla volta
    html += '<div class="testa-conto"><h2>Termosifoni</h2>' +
      (conti.contati !== null ? '<p class="conto"><strong>' + conti.rilevati + ' di ' + conti.contati + '</strong>' +
        (!chiuso ? ' <button class="tasto-testo" id="riconta" type="button">Cambia</button>' : '') + '</p>' : '') + '</div>';
    if (conti.contati) html += '<div class="barra-avanzamento"><span style="width:' + Math.min(100, Math.round(conti.rilevati / conti.contati * 100)) + '%"></span></div>';
    if (a.termosifoni.length) {
      html += '<ul class="lista">' + a.termosifoni.map(function (t, i) {
        return '<li><a href="#/term/' + c.id + '/' + a.id + '/' + t.id + '">' +
          (t.mini ? '<img class="miniatura" src="' + t.mini + '" alt="">' : '<span class="miniatura vuota">' + (i + 1) + '</span>') +
          '<span class="orario"><strong class="chiaro">' + esc(t.locale || "Stanza ?") + '</strong><br>' +
          esc(misureMm(t)) + ' · ' + esc(t.matricola) + (t.letturaMatricola === "a mano" ? ' (a mano)' : '') +
          (t.daEquo && !t.controllato ? '<br><span class="avviso">Da EQUO: da controllare</span>' : '') + '</span></a></li>';
      }).join("") + '</ul>';
    } else if (!chiuso) {
      html += '<p class="sotto">Nessun termosifone ancora. Si fa uno alla volta: misura, monta, leggi il codice, foto.</p>';
    }
    // Finché mancano termosifoni la fine resta nascosta: un solo tasto pieno, «rileva».
    const aLavoro = !chiuso && a.stato === "da fare" && conti.mancano > 0 && !a.finitoPrima;
    if (aLavoro) {
      html += '<a class="tasto primario" href="#/term/' + c.id + '/' + a.id + '/nuovo">+ Rileva il termosifone ' + (a.termosifoni.length + 1) + '</a>' +
        '<button class="tasto-testo" id="finito-prima" type="button">Ho finito prima: chiudi l\'appartamento</button>';
    } else if (!chiuso) {
      html += '<a class="tasto-testo" href="#/term/' + c.id + '/' + a.id + '/nuovo">+ Rileva un altro termosifone</a>';
    }

    // 3 · Fine appartamento: i conti devono tornare, oppure si scrive perché
    if (a.manleva) {
      html += '<h2>Manleva</h2><div class="scheda"><p>Firmata da <strong>' + esc(a.manleva.nome) + '</strong> il ' + esc(a.manleva.quando) + '.</p>' +
        '<p class="sotto">' + (a.mailInquilino ? 'A fine cantiere l\'ufficio lo manda a ' + esc(a.mailInquilino) + ' con «Manda tutto».' : 'Nessuna mail: l\'ufficio lo stampa.') + '</p>' +
        (a.manleva.pdfId ? tastiFile("manleva", "il PDF") : "") + '</div>';
    } else if (a.stato === "assente") {
      html += '<h2>Assente</h2><div class="scheda"><p>Passati il ' + esc(a.assenza ? a.assenza.quando : "") + '.</p>' +
        '<p class="sotto">' + (a.assenza && a.assenza.posizione ? 'Posizione del telefono salvata (± ' + (a.assenza.posizione.precisione || "?") + ' m).' : 'Posizione non salvata (permesso negato o niente segnale).') + '</p>' +
        (a.assenza && a.assenza.verbaleId ? '<p><strong>Verbale di passaggio</strong> pronto: va all\'amministratore con «Manda tutto».</p>' + tastiFile("verbale", "il verbale") : "") + '</div>' +
        '<button class="tasto" id="riapri">L\'inquilino è arrivato: riapri</button>';
    } else if (!aLavoro) {
      html += '<div class="fine"><h2>Fine appartamento</h2>';
      if (conti.tornano) html += '<p class="esito-codice ok">I conti tornano: ' + conti.contati + ' contati, ' + conti.rilevati + ' rilevati.</p>';
      else {
        html += '<p class="avviso">Contati ' + conti.contati + ', rilevati ' + conti.rilevati + '. Se è giusto così, scrivi perché.</p>' +
          '<label for="nota-conti">Perché i conti non tornano?</label>' +
          '<input id="nota-conti" value="' + esc(a.notaConti) + '" placeholder="Es. camera chiusa a chiave, termosifone tolto">';
      }
      html += '<label class="spunta"><input type="checkbox" id="chiesto"' + (a.chiestoInquilino ? " checked" : "") + '>' +
        '<span>Ho chiesto all\'inquilino: altri termosifoni in bagni, corridoio, cantina o soffitta?</span></label>' +
        '<p class="errore" id="errore-fine" hidden></p>' +
        '<button class="tasto primario" id="firma" ' + (a.termosifoni.length ? "" : "disabled") + '>Fatto: fai firmare la manleva</button>' +
        '<button class="tasto" id="in-parte" ' + (a.termosifoni.length ? "" : "disabled") + '>Fatto in parte</button>' +
        '<button class="tasto-testo" id="assente" type="button">Assente</button></div>';
    }
    html += '<label for="note">Note</label><textarea id="note" placeholder="Es. valvola da cambiare in cucina">' + esc(a.note) + '</textarea>';
    html += '<div id="pannello-motivo"></div>';

    return {
      html: html,
      dopo: function () {
        const $ = function (id) { return document.getElementById(id); };
        $("note").onchange = function () { a.note = this.value; segnaDaInviare(a); salva(); };
        if ($("riconta")) $("riconta").onclick = function () { a.contati = null; a.finitoPrima = false; salva(); disegna(); };
        if ($("finito-prima")) $("finito-prima").onclick = function () { a.finitoPrima = true; salva(); disegna(); $("errore-fine") && $("errore-fine").scrollIntoView({ block: "center" }); };
        if (a.manleva) collegaTastiFile("manleva", a.manleva.pdfId, nomePdf(c, a, "Manleva"));
        if (a.assenza) collegaTastiFile("verbale", a.assenza.verbaleId, nomePdf(c, a, "Verbale di passaggio"));
        if ($("nota-conti")) $("nota-conti").onchange = function () { a.notaConti = this.value.trim(); salva(); };
        if ($("chiesto")) $("chiesto").onchange = function () { a.chiestoInquilino = this.checked; salva(); };
        function controllaFine() {
          const err = $("errore-fine");
          const daControllare = a.termosifoni.filter(function (t) { return t.daEquo && !t.controllato; }).length;
          if (daControllare) { err.hidden = false; err.textContent = daControllare + (daControllare === 1 ? " termosifone preso da EQUO è" : " termosifoni presi da EQUO sono") + " ancora da controllare: aprili e salvali."; return false; }
          if ($("nota-conti")) a.notaConti = $("nota-conti").value.trim();
          if (!Regole.contiAppartamento(a).tornano && !a.notaConti) { err.hidden = false; err.textContent = "I conti non tornano: scrivi perché, poi si firma."; $("nota-conti").focus(); return false; }
          if (!a.chiestoInquilino) { err.hidden = false; err.textContent = "Prima chiedi all'inquilino se ci sono altri termosifoni, poi spunta la casella."; return false; }
          return true;
        }
        if ($("firma")) $("firma").onclick = function () {
          if (!controllaFine()) return;
          a.statoPrevisto = "fatto"; a.motivo = ""; salva(); vai("#/firma/" + c.id + "/" + a.id);
        };
        if ($("in-parte")) $("in-parte").onclick = function () {
          if (!controllaFine()) return;
          chiediMotivo(a, "in parte", function () { a.statoPrevisto = "in parte"; salva(); vai("#/firma/" + c.id + "/" + a.id); });
        };
        if ($("assente")) $("assente").onclick = function () { chiediMotivo(a, "assente", function () { segnaAssente(c, a); }); };
        if ($("riapri")) $("riapri").onclick = function () {
          if (a.assenza && a.assenza.verbaleId) togliFile(a.assenza.verbaleId);
          a.stato = "da fare"; a.motivo = ""; a.assenza = null; a.finitoPrima = false; a.finitoIl = null; segnaDaInviare(a); salva(); disegna();
        };
      }
    };
  }

  function chiediMotivo(a, tipo, poi) {
    const motivi = tipo === "assente" ? A.motiviAssenza : A.motiviInParte;
    foglio.hidden = false;
    foglio.classList.add("chiaro");
    foglio.innerHTML =
      '<h1>' + (tipo === "assente" ? "Perché è assente?" : "Cosa resta da fare?") + '</h1>' +
      '<p class="sotto">Interno ' + esc(a.interno) + ' · tocca il motivo.</p>' +
      '<div class="motivi">' + motivi.map(function (m, i) {
        return '<button type="button" class="tasto" data-motivo="' + i + '">' + esc(m) + '</button>';
      }).join("") + '</div>' +
      '<div id="riga-altro" hidden><label for="motivo-altro">Scrivi il motivo</label>' +
      '<input id="motivo-altro" placeholder="Es. camera da letto chiusa a chiave">' +
      '<button type="button" class="tasto primario" id="motivo-ok">Conferma</button></div>' +
      '<button type="button" class="tasto-testo" id="motivo-annulla">Annulla</button>';
    function conferma(testo) {
      a.motivo = testo;
      chiudiFoglio();
      poi();
    }
    Array.prototype.forEach.call(foglio.querySelectorAll("[data-motivo]"), function (b) {
      b.onclick = function () {
        const m = motivi[+b.getAttribute("data-motivo")];
        if (/^altro$/i.test(m)) { document.getElementById("riga-altro").hidden = false; document.getElementById("motivo-altro").focus(); return; }
        conferma(m);
      };
    });
    document.getElementById("motivo-ok").onclick = function () {
      const t = document.getElementById("motivo-altro").value.trim();
      if (!t) { document.getElementById("motivo-altro").focus(); return; }
      conferma("Altro: " + t);
    };
    document.getElementById("motivo-annulla").onclick = chiudiFoglio;
  }


  function segnaAssente(c, a) {
    a.stato = "assente";
    a.completatoIl = oggi();
    a.assenza = { quando: adesso(), posizione: null, verbaleId: null };
    a.finitoIl = Date.now(); a.tecnico = a.tecnico || nomeTecnico();
    segnaDaInviare(a);
    salvaVerbale(c, a).then(disegna);
    // Posizione del telefono come prova contro «non siete venuti». Se il permesso manca, si va avanti senza.
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(function (p) {
        if (!a.assenza) return;
        a.assenza.posizione = { lat: +p.coords.latitude.toFixed(5), lon: +p.coords.longitude.toFixed(5), precisione: Math.round(p.coords.accuracy) };
        salvaVerbale(c, a).then(disegna);
      }, function () {}, { timeout: 8000, enableHighAccuracy: true });
    }
  }

  // Verbale di passaggio: una pagina PDF con data, ora, motivo e posizione. Si rifà quando arriva la posizione.
  async function salvaVerbale(c, a) {
    const pdf = creaPdfVerbale(c, a);
    if (pdf) {
      const vecchio = a.assenza.verbaleId;
      a.assenza.verbaleId = "verbale-" + a.id + "-" + Date.now();
      await salvaFile(a.assenza.verbaleId, pdf);
      if (vecchio) togliFile(vecchio);
    }
    await salva();
  }
  function creaPdfVerbale(c, a) {
    if (!window.jspdf) return null;
    const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
    let y = 22;
    doc.setFont("helvetica", "bold"); doc.setFontSize(16);
    doc.setProperties({ title: Regole.nomeDocumento(A.sigla, "Verbale di passaggio", c.nome), author: A.nome, creator: "Sbroglio" });
    logoNelPdf(doc);
    doc.text("Verbale di passaggio", 20, y); y += 7;
    doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    doc.text(A.nome + " · documento generato con Sbroglio (demo)", 20, y); y += 12;
    doc.setFontSize(11);
    const pos = a.assenza.posizione;
    [
      ["Condominio", c.nome + ", " + c.indirizzo],
      ["Appartamento", etichettaApp(a) + (a.nomeUnita ? " · " + a.nomeUnita : "")],
      ["Lavoro previsto", c.lavoro],
      ["Data e ora del passaggio", a.assenza.quando],
      ["Esito", "Intervento non eseguito: " + (a.motivo || "assente")],
      ["Posizione del telefono", pos ? pos.lat + ", " + pos.lon + " (precisione ± " + (pos.precisione || "?") + " m)" : "non disponibile (permesso negato o niente segnale)"],
      ["Tecnico", a.tecnico || nomeTecnico() || "—"]
    ].forEach(function (r) {
      doc.setFont("helvetica", "bold"); doc.text(r[0], 20, y);
      doc.setFont("helvetica", "normal");
      const righe = doc.splitTextToSize(r[1], 115);
      doc.text(righe, 75, y); y += righe.length * 5.5 + 3;
    });
    if (pos) { doc.setTextColor(40, 80, 200); doc.text("Vedi sulla mappa", 75, y); doc.link(75, y - 4, 40, 6, { url: "https://www.google.com/maps/search/?api=1&query=" + pos.lat + "," + pos.lon }); doc.setTextColor(0, 0, 0); y += 9; }
    if (a.note) { const righe = doc.splitTextToSize("Note del tecnico: " + a.note, 170); doc.text(righe, 20, y); y += righe.length * 5.5 + 4; }
    y += 6;
    doc.setFontSize(9); doc.setTextColor(90, 90, 90);
    doc.text(doc.splitTextToSize("Data, ora e posizione sono registrate dal telefono del tecnico nel momento in cui segna l'assenza. " +
      "L'appartamento è nell'elenco dei recuperi: per fissare un nuovo appuntamento chiamare " + A.telefonoInquilini + ".", 170), 20, y);
    return doc.output("blob");
  }

  function schedaTermosifone(cid, aid, tid) {
    const c = cantiere(cid), a = c && appartamento(c, aid);
    if (!a) return nonTrovato();
    a.termosifoni = a.termosifoni || [];
    const nuovo = tid === "nuovo";
    const t = nuovo
      ? { id: "t" + Date.now(), locale: "", tipo: "", marca: "", serie: "", modello: "", h: "", l: "", p: "", elementi: "", passo: "", conSonda: false, matricola: "", letturaMatricola: "", fotoId: "", mini: "", note: "" }
      : a.termosifoni.find(function (x) { return x.id === tid; });
    if (!t) return nonTrovato();
    const b = JSON.parse(JSON.stringify(t));   // bozza: si tocca l'originale solo al salvataggio
    const bloccato = !!a.manleva;
    const posto = nuovo ? a.termosifoni.length + 1 : a.termosifoni.indexOf(t) + 1;
    const v = function (x) { return esc(x == null ? "" : x); };
    const altraStanza = !!b.locale && A.locali.indexOf(b.locale) < 0;

    const html =
      '<a class="indietro" href="#/app/' + c.id + '/' + a.id + '">' + FRECCIA + 'Interno ' + esc(a.interno) + '</a>' +
      '<h1>' + (nuovo ? "Termosifone " + posto : esc(t.locale || "Termosifone " + posto)) + '</h1>' +
      '<p class="sotto">Uno alla volta: misura, monta, leggi il codice, foto.</p>' +
      (bloccato ? '<p class="avviso">Manleva già firmata: si può solo guardare.</p>' : "") +
      '<fieldset class="modulo"' + (bloccato ? " disabled" : "") + '>' +

      '<h2>1 · Stanza</h2>' +
      '<div class="chips griglia">' + A.locali.map(function (l) {
        return '<button type="button" class="chip' + (b.locale === l ? " scelto" : "") + '" data-locale="' + esc(l) + '">' + esc(l) + '</button>';
      }).join("") + '<button type="button" class="chip' + (altraStanza ? " scelto" : "") + '" id="altra-stanza">Altro…</button></div>' +
      '<div id="riga-locale"' + (altraStanza ? "" : " hidden") + '><label for="locale">Quale stanza?</label><input id="locale" value="' + v(b.locale) + '" placeholder="Es. Lavanderia"></div>' +

      '<h2>2 · Tipo</h2>' +
      '<label for="tipo" class="nascosta">Tipo di termosifone</label><select id="tipo"><option value="">Scegli il tipo…</option>' +
      (b.tipo === "equo" ? '<option value="equo" selected>Come in EQUO: ' + esc(b.descrizioneEquo) + '</option>' : "") +
      A.tipiTermosifone.map(function (x) { return '<option value="' + esc(x.id) + '"' + (b.tipo === x.id ? " selected" : "") + '>' + esc(x.etichetta) + '</option>'; }).join("") +
      '</select>' +
      (b.daEquo ? '<p class="sotto">Dati presi da EQUO' + (b.matricolaEquo ? ' (matricola ' + esc(b.matricolaEquo) + ')' : '') + ': controllali sul posto. Se sostituisci il ripartitore, leggi la matricola nuova.</p>' : "") +
      '<div id="catalogo" class="tre-campi"' + (b.tipo === "catalogo" ? "" : " hidden") + '>' +
      '<div><label for="marca">Marca</label><input id="marca" value="' + v(b.marca) + '"></div>' +
      '<div><label for="serie">Serie</label><input id="serie" value="' + v(b.serie) + '"></div>' +
      '<div><label for="modello">Modello</label><input id="modello" value="' + v(b.modello) + '"></div></div>' +

      '<h2>3 · Misure in millimetri</h2>' +
      '<div class="tre-campi">' +
      '<div><label for="h">Altezza</label><input id="h" inputmode="numeric" value="' + v(b.h) + '" placeholder="es. 680"></div>' +
      '<div><label for="l">Larghezza</label><input id="l" inputmode="numeric" value="' + v(b.l) + '" placeholder="es. 552"></div>' +
      '<div><label for="p">Profondità</label><input id="p" inputmode="numeric" value="' + v(b.p) + '" placeholder="es. 95"></div></div>' +
      '<div class="due-campi">' +
      '<div><label for="elementi">Elementi (se ci sono)</label><input id="elementi" inputmode="numeric" value="' + v(b.elementi) + '"></div>' +
      '<div><label for="passo">Passo tra le canne</label><input id="passo" inputmode="numeric" value="' + v(b.passo) + '" placeholder="mm"></div></div>' +
      '<p class="sotto" id="stima-l" hidden></p>' +
      '<div class="avviso" id="avvisi-misure" hidden></div>' +

      '<h2>4 · Montaggio</h2>' +
      '<div class="scheda montaggio" id="montaggio"><p class="sotto">Scrivi l\'altezza: qui compare dove montare il ripartitore.</p></div>' +
      '<label class="spunta"><input type="checkbox" id="con-sonda"' + (b.conSonda ? " checked" : "") + '>' +
      '<span>In nicchia, sotto un mobile o termoconvettore: ripartitore con sonda (' + esc(A.modelliRipartitore.conSonda) + ')</span></label>' +

      '<h2>5 · Matricola</h2>' +
      '<div class="campo-codice"><label for="codice" class="nascosta">Matricola del ripartitore</label>' +
      '<input id="codice" inputmode="numeric" maxlength="8" autocomplete="off" value="' + v(b.matricola) + '" placeholder="8 cifre">' +
      '<button class="tasto" id="leggi" type="button">' + CODICE_A_BARRE + 'Leggi</button></div>' +
      '<p class="esito-codice" id="letto" aria-live="polite"></p>' +

      '<h2>6 · Foto</h2>' +
      '<label class="tasto" for="foto">' + (b.fotoId ? "Rifai la foto" : "Fai la foto") + '</label>' +
      '<input id="foto" class="file-invisibile" type="file" accept="image/*" capture="environment">' +
      '<img class="foto-anteprima" id="anteprima" ' + (b.mini ? 'src="' + b.mini + '"' : "hidden") + ' alt="Foto del termosifone">' +
      '<p class="sotto">Tutto il termosifone, di fronte, con la dima appoggiata se ce l\'hai. Niente persone, documenti o altre stanze.</p>' +

      '<label for="note-t">Note</label><input id="note-t" value="' + v(b.note) + '" placeholder="Facoltative">' +
      '</fieldset>' +
      '<div class="errore" id="errore" hidden></div>' +
      (bloccato ? "" : '<button class="tasto primario" id="salva">Salva il termosifone</button>' +
        (nuovo ? "" : '<button class="tasto leggero" id="elimina">Togli questo termosifone</button>'));

    return {
      html: html,
      dopo: function () {
        const $ = function (id) { return document.getElementById(id); };
        let fotoNuova = null, confermaMisure = false;

        // Foto già salvata: si mostra quella grande, non la miniatura.
        if (b.fotoId) leggiFile(b.fotoId).then(function (blob) { if (blob && $("anteprima")) $("anteprima").src = URL.createObjectURL(blob); });

        function scegliChip(el) { Array.prototype.forEach.call(document.querySelectorAll(".chips.griglia .chip"), function (x) { x.classList.toggle("scelto", x === el); }); }
        Array.prototype.forEach.call(document.querySelectorAll("[data-locale]"), function (el) {
          el.onclick = function () { $("locale").value = el.getAttribute("data-locale"); $("riga-locale").hidden = true; scegliChip(el); };
        });
        $("altra-stanza").onclick = function () {
          scegliChip(this); $("riga-locale").hidden = false;
          if (A.locali.indexOf($("locale").value) >= 0) $("locale").value = "";
          $("locale").focus();
        };
        $("tipo").onchange = function () { $("catalogo").hidden = this.value !== "catalogo"; };

        function aggiornaMisure() {
          confermaMisure = false;
          if ($("salva")) $("salva").textContent = "Salva il termosifone";
          const h = $("h").value, el = $("elementi").value, passo = $("passo").value;
          // Montaggio: un quarto dell'altezza, e il numero da cercare sulla dima.
          const m = Regole.montaggio(h, A);
          $("montaggio").innerHTML = m.stato === "ok"
            ? '<div class="numeri-montaggio">' +
                '<div><span class="etichetta">Sulla dima</span><strong>' + (m.dima || "—") + '</strong></div>' +
                '<div><span class="etichetta">' + esc(A.montaggio.da.charAt(0).toUpperCase() + A.montaggio.da.slice(1)) + '</span><strong>' + m.mm + ' <small>mm</small></strong></div></div>' +
              (m.dima ? '' : '<p class="avviso">Fuori dai numeri della dima (' + A.dima.min + '–' + A.dima.max + '): misura col metro.</p>') +
              '<p>Un quarto dell\'altezza, al centro tra due canne.</p>' +
              (A.mostraDaVerificare ? '<p class="sotto">❓ Regola da confermare con ' + esc(A.sigla) + ': misura dal bordo alto, al centro del ripartitore.</p>' : '')
            : m.stato === "cm"
              ? '<p class="avviso">L\'altezza sembra in centimetri: scrivila in millimetri (es. 36 cm = 360) e qui compare il punto di montaggio.</p>'
              : '<p class="sotto">Scrivi l\'altezza: qui compare dove montare il ripartitore.</p>';
          // Larghezza dei tubolari: passo × elementi, da controllare col metro.
          const stima = Regole.larghezzaDaPasso(passo, el);
          const s = $("stima-l");
          if (stima && String(stima) !== $("l").value.trim()) {
            s.hidden = false;
            s.innerHTML = 'Passo × elementi = <strong>' + stima + ' mm</strong>. <button type="button" class="link" id="usa-stima">Usa come larghezza</button> (poi controlla col metro)';
            $("usa-stima").onclick = function () { $("l").value = stima; aggiornaMisure(); };
          } else s.hidden = true;
          const avvisi = Regole.avvisiMisure({ h: h, l: $("l").value, p: $("p").value }, A.limiti);
          $("avvisi-misure").hidden = !avvisi.length;
          $("avvisi-misure").innerHTML = avvisi.map(function (x) { return "<p>" + esc(x) + "</p>"; }).join("");
        }
        ["h", "l", "p", "elementi", "passo"].forEach(function (id) {
          $(id).oninput = function () { this.value = this.value.replace(/[^\d.,]/g, ""); aggiornaMisure(); };
        });
        aggiornaMisure();

        function esitoCodice(val, letto) {
          const el = $("letto");
          el.className = "esito-codice";
          if (!val) { el.textContent = ""; return; }
          if (val.length < 8) { el.textContent = (8 - val.length) + (val.length === 7 ? " cifra" : " cifre") + " ancora"; return; }
          if (matricolaValida(val)) { el.classList.add("ok"); el.textContent = (letto ? "Letta: " : "Giusta: ") + val; }
          else { el.classList.add("no"); el.textContent = "Numero sbagliato: ricontrolla le 8 cifre"; }
        }
        esitoCodice(b.matricola, b.letturaMatricola === "letta");
        $("codice").oninput = function () {
          this.value = this.value.replace(/\D/g, "").slice(0, 8);
          b.letturaMatricola = "a mano"; esitoCodice(this.value, false); $("errore").hidden = true;
        };
        $("leggi").onclick = function () {
          apriLettore(function (testo) { $("codice").value = testo; b.letturaMatricola = "letta"; esitoCodice(testo, true); });
        };

        $("foto").onchange = async function () {
          const file = this.files && this.files[0];
          if (!file) return;
          try {
            fotoNuova = await riduciFoto(file);
            $("anteprima").src = URL.createObjectURL(fotoNuova.blob); $("anteprima").hidden = false;
          } catch (e) { mostraErrore(["La foto non si legge, riprova."]); }
        };

        function mostraErrore(righe) {
          const el = $("errore");
          el.hidden = false;
          el.innerHTML = righe.map(function (x) { return "<p>" + esc(x) + "</p>"; }).join("");
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }

        const bs = $("salva");
        if (bs) bs.onclick = async function () {
          ["locale", "tipo", "marca", "serie", "modello", "h", "l", "p", "elementi", "passo"].forEach(function (id) { b[id] = $(id).value.trim(); });
          b.note = $("note-t").value.trim();
          b.matricola = $("codice").value.trim();
          b.conSonda = $("con-sonda").checked;
          if (!b.letturaMatricola) b.letturaMatricola = "a mano";

          const prova = Object.assign({}, b, { fotoId: b.fotoId || (fotoNuova ? "nuova" : "") });
          const manca = Regole.mancanti(prova, A);
          if (manca.length) return mostraErrore(["Manca " + manca.join(", ") + "."]);
          let doppio = null;
          c.appartamenti.forEach(function (x) {
            (x.termosifoni || []).forEach(function (y) { if (y.matricola === b.matricola && y.id !== b.id) doppio = x; });
          });
          if (doppio) return mostraErrore(["La matricola " + b.matricola + " è già nell'interno " + doppio.interno + ". Ricontrolla il ripartitore."]);
          const avvisi = Regole.avvisiMisure(b, A.limiti);
          if (avvisi.length && !confermaMisure) {
            confermaMisure = true;
            bs.textContent = "Le misure sono giuste: salva";
            return mostraErrore(avvisi.concat(["Se le misure sono giuste, tocca di nuovo il tasto."]));
          }

          bs.disabled = true;
          if (fotoNuova) {
            const idFoto = "foto-" + b.id + "-" + Date.now();
            await salvaFile(idFoto, fotoNuova.blob);
            if (b.fotoId) togliFile(b.fotoId);
            b.fotoId = idFoto; b.mini = fotoNuova.mini;
          }
          b.rilevatoIl = adesso(); b.tecnico = nomeTecnico();
          if (b.daEquo) b.controllato = true;
          if (nuovo) a.termosifoni.push(b);
          else a.termosifoni[a.termosifoni.indexOf(t)] = b;
          segnaDaInviare(a);
          await salva();
          vai("#/app/" + c.id + "/" + a.id);
        };

        const el = $("elimina");
        if (el) el.onclick = function () {
          this.textContent = "Tocca ancora per togliere il termosifone";
          this.onclick = async function () {
            a.termosifoni.splice(a.termosifoni.indexOf(t), 1);
            togliFile(t.fotoId);
            segnaDaInviare(a);
            await salva();
            vai("#/app/" + c.id + "/" + a.id);
          };
        };
      }
    };
  }

  function schedaFirma(cid, aid) {
    const c = cantiere(cid), a = c && appartamento(c, aid);
    if (!a) return nonTrovato();
    const html =
      '<a class="indietro" href="#/app/' + c.id + '/' + a.id + '">' + FRECCIA + 'Interno ' + esc(a.interno) + '</a>' +
      '<h1>Manleva</h1>' +
      '<p class="sotto">' + esc(c.nome) + ' · ' + esc(etichettaApp(a)) + '</p>' +
      '<div class="scheda"><p><strong>' + a.termosifoni.length + (a.termosifoni.length === 1 ? ' termosifone' : ' termosifoni') + ' con ripartitore</strong></p>' +
      a.termosifoni.map(function (t) { return '<p class="sotto">' + esc(t.locale || "Stanza ?") + ' · ' + esc(t.matricola) + '</p>'; }).join("") +
      (a.notaConti ? '<p class="avviso">Conti: ' + esc(a.notaConti) + '</p>' : "") +
      (a.statoPrevisto === "in parte" ? '<p class="avviso">Fatto in parte: ' + esc(a.motivo) + '</p>' : "") + '</div>' +
      A.manleva.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join("") +
      '<p class="sotto">Tecnico: <strong>' + esc(nomeTecnico() || "—") + '</strong> · <a class="link-piano" href="#/tecnico/nome">non sei tu?</a></p>' +
      '<label for="nome">Nome e cognome di chi firma</label><input id="nome" autocomplete="off">' +
      '<label for="mail">Mail per ricevere il PDF</label><input id="mail" type="email" inputmode="email" autocomplete="off" value="' + esc(a.mailInquilino) + '" placeholder="nome@esempio.it">' +
      '<p class="errore" id="errore" hidden></p>' +
      '<button class="tasto primario" id="vai-firma">Firma</button>';
    return {
      html: html,
      dopo: function () {
        document.getElementById("vai-firma").onclick = function () {
          const nome = document.getElementById("nome").value.trim();
          const mail = document.getElementById("mail").value.trim();
          const err = document.getElementById("errore");
          if (!nome) { err.hidden = false; err.textContent = "Scrivi il nome di chi firma."; return; }
          if (mail && !/^\S+@\S+\.\S+$/.test(mail)) { err.hidden = false; err.textContent = "La mail non sembra giusta."; return; }
          apriFirma("Firma di " + nome, async function (img) {
            a.mailInquilino = mail;
            a.stato = a.statoPrevisto || "fatto";
            a.completatoIl = oggi();
            a.manleva = { nome: nome, quando: adesso(), firma: img, pdfId: null };
            a.finitoIl = Date.now();
            const pdf = creaPdfManleva(c, a);
            if (pdf) { a.manleva.pdfId = "pdf-" + a.id + "-" + Date.now(); await salvaFile(a.manleva.pdfId, pdf); }
            segnaDaInviare(a);
            await salva();
            vai("#/cantiere/" + c.id);
          });
        };
      }
    };
  }

  // ───────── ufficio ─────────
  function ufficio() {
    const recuperi = S.cantieri.reduce(function (t, c) { return t + c.appartamenti.filter(function (a) { return a.stato === "assente" || a.stato === "in parte"; }).length; }, 0);
    return {
      html:
        '<a class="indietro" href="#/">' + FRECCIA + 'Inizio</a><h1>Ufficio</h1>' +
        '<a class="scheda" href="#/recuperi"><div class="riga"><strong>Da recuperare</strong><span class="stato ' + (recuperi ? "assente" : "") + '">' + recuperi + '</span></div><p class="sotto">Appartamenti assenti o fatti in parte, per zona.</p></a>' +
        '<a class="tasto primario" href="#/nuovo">+ Nuovo cantiere</a>' +
        '<a class="tasto" href="#/importa">Importa la copia di un tecnico</a>' +
        '<h2>Cantieri</h2>' +
        S.cantieri.map(function (c) {
          const n = contaStati(c);
          return '<a class="scheda" href="#/ufficio/' + c.id + '"><div class="riga"><strong>' + esc(c.nome) + '</strong><span class="stato ' + (c.stato === "chiuso dal tecnico" ? "attivo" : "") + '">' + esc(c.stato) + '</span></div>' +
            '<p class="sotto">' + esc(c.indirizzo) + ' · ' + n.ripartitori + ' ripartitori · ' + n.fatto + ' fatti su ' + c.appartamenti.length + '</p></a>';
        }).join("")
    };
  }

  function ufficioCantiere(cid) {
    const c = cantiere(cid);
    if (!c) return nonTrovato();
    const n = contaStati(c);
    const passi = ["richiesto", "confermato", "in corso", "chiuso dal tecnico", "controllato", "mandato", "in Wondel"];
    const tm = Regole.tempoMedio(c);
    let html =
      '<a class="indietro" href="#/ufficio">' + FRECCIA + 'Ufficio</a><h1>' + esc(c.nome) + '</h1>' +
      '<p class="sotto">' + esc(c.indirizzo) + ' · ' + esc(c.amministratore) + '</p>' +
      '<div class="scheda passi"><p class="passo-ora">Passo ' + (passi.indexOf(c.stato) + 1) + ' di ' + passi.length + ' · ' + esc(c.stato.charAt(0).toUpperCase() + c.stato.slice(1)) + '</p>' +
      '<div class="segmenti">' + passi.map(function (p, i) { const k = passi.indexOf(c.stato); return '<span class="' + (i < k ? "fatto" : i === k ? "ora" : "") + '"></span>'; }).join("") + '</div>' +
      (passi.indexOf(c.stato) < passi.length - 1 ? '<p class="sotto">Poi: ' + esc(passi[passi.indexOf(c.stato) + 1]) + '</p>' : '') + '</div>' +
      '<div class="scheda"><div class="quattro">' +
      [["fatto", n.fatto, "fatti"], ["in-parte", n["in parte"], "in parte"], ["assente", n.assente, "assenti"], ["da-fare", n["da fare"], "da fare"]].map(function (x) {
        return '<div class="conteggio"><span class="stato ' + x[0] + ' solo-icona" aria-hidden="true"></span><strong>' + x[1] + '</strong> ' + x[2] + '</div>';
      }).join("") + '</div>' +
      '<p class="riga-sopra"><strong>' + plurale(n.ripartitori, "ripartitore", "ripartitori") + '</strong> installati</p>' +
      '<p class="sotto">Tempo per appartamento: ' + (tm.media === null ? "ancora da misurare (serve almeno un appartamento finito con inizio e fine registrati)" : "<strong>" + tm.media + " min</strong> in media, su " + plurale(tm.n, "appartamento", "appartamenti")) + '. Il cartello ne usa ' + A.minutiPerAppartamento + '.</p></div>';
    if (c.stato === "chiuso dal tecnico") html += '<p>Controlla foto e dati, poi segna il cantiere come controllato.</p><button class="tasto primario" id="controllato">Segna come controllato</button>';
    if (c.stato === "controllato") html += '<a class="tasto primario" href="#/manda/' + c.id + '">Manda tutto</a>';
    if (c.stato === "mandato") html += '<p class="sotto">Mandato. Ora importa il file in Wondel.</p><a class="tasto" href="#/manda/' + c.id + '">Rivedi file e mail</a><button class="tasto primario" id="wondel">Segna come importato in Wondel</button>';
    if (["confermato", "in corso"].indexOf(c.stato) >= 0) html += '<p class="sotto">Il tecnico sta lavorando. «Manda tutto» si sblocca quando chiude il cantiere.</p>';
    html += '<a class="tasto leggero" href="#/cartello/' + c.id + '">Cartello per il condominio</a>';
    html += '<h2>Ai tecnici</h2><p class="sotto">Per dare il cantiere ai tecnici: prepara la copia e mandala a ognuno. Loro la aprono con «Ricevi un cantiere o un rilievo»; a fine giornata ti rimandano la loro copia e tu la importi.</p>' + sezioneCopia("copia-uff");
    html += '<h2>Appartamenti</h2><ul class="lista">' + c.appartamenti.map(function (a) {
      return '<li><a href="#/uff-app/' + c.id + '/' + a.id + '"><span class="grande">Int. ' + esc(a.interno) + '</span><span class="orario">Scala ' + esc(a.scala) + ' · ' + (a.termosifoni || []).length + ' termosifoni</span><span class="stato ' + classeStato(a.stato) + '">' + esc(a.stato) + '</span></a></li>';
    }).join("") + '</ul>';
    return {
      html: html,
      dopo: function () {
        collegaCopia("copia-uff", c);
        const k = document.getElementById("controllato");
        if (k) k.onclick = function () { c.stato = "controllato"; salva(); disegna(); };
        const w = document.getElementById("wondel");
        if (w) w.onclick = function () { c.stato = "in Wondel"; salva(); disegna(); };
      }
    };
  }

  // L'ufficio guarda l'appartamento senza poterlo cambiare: chi rileva è il tecnico.
  function ufficioAppartamento(cid, aid) {
    const c = cantiere(cid), a = c && appartamento(c, aid);
    if (!a) return nonTrovato();
    const conti = Regole.contiAppartamento(a);
    const t = a.termosifoni || [];
    let html =
      '<a class="indietro" href="#/ufficio/' + c.id + '">' + FRECCIA + '' + esc(c.nome) + '</a>' +
      '<h1>Interno ' + esc(a.interno) + '</h1>' +
      '<p class="sotto">Scala ' + esc(a.scala) + ', ' + esc(nomePiano(a.piano)) + (a.nomeUnita ? ' · ' + esc(a.nomeUnita) : '') + '</p>' +
      '<p><span class="stato ' + classeStato(a.stato) + '">' + esc(a.stato) + '</span>' + (a.motivo ? ' <span class="sotto">' + esc(a.motivo) + '</span>' : "") + '</p>' +
      '<p class="sotto">Vista dell\'ufficio: solo lettura. Il rilievo lo fa il tecnico dal suo telefono.</p>' +
      '<div class="scheda"><dl class="dati">' +
      '<dt>Contati</dt><dd>' + (conti.contati === null ? "—" : conti.contati) + '</dd>' +
      '<dt>Rilevati</dt><dd>' + conti.rilevati + (conti.contati !== null ? (conti.tornano ? " · i conti tornano" : " · i conti non tornano") : "") + '</dd>' +
      (a.notaConti ? '<dt>Perché</dt><dd>' + esc(a.notaConti) + '</dd>' : "") +
      '<dt>Chiesto all\'inquilino</dt><dd>' + (a.chiestoInquilino ? "sì" : "no") + '</dd>' +
      (a.completatoIl ? '<dt>Chiuso il</dt><dd>' + esc(dataBreve(a.completatoIl)) + '</dd>' : "") +
      (Regole.durataMinuti(a) !== null ? '<dt>Tempo</dt><dd>' + Regole.durataMinuti(a) + ' min</dd>' : "") +
      (a.tecnico ? '<dt>Tecnico</dt><dd>' + esc(a.tecnico) + '</dd>' : "") +
      '</dl></div>';
    if (t.length) {
      html += '<h2>Termosifoni (' + t.length + ')</h2><ul class="lista">' + t.map(function (x, i) {
        return '<li><a class="riga-foto" data-foto="' + esc(x.fotoId || "") + '" data-nome="' + esc(Regole.nomeDocumento(A.sigla, "Foto", c.nome, "Int. " + a.interno, x.locale) + ".jpg") + '">' +
          (x.mini ? '<img class="miniatura" src="' + x.mini + '" alt="Foto">' : '<span class="miniatura vuota">' + (i + 1) + '</span>') +
          '<span class="orario"><strong class="chiaro">' + esc(x.locale) + '</strong> · ' + esc(Regole.descrizione(x, A.tipiTermosifone)) + '<br>' +
          esc(misureMm(x)) + ' · ' + esc(x.matricola) + (x.letturaMatricola === "a mano" ? " (a mano)" : "") + (x.conSonda ? " · con sonda" : "") +
          (x.note ? '<br>' + esc(x.note) : "") + '</span></a></li>';
      }).join("") + '</ul>';
    }
    if (a.assenza) {
      html += '<h2>Assenza</h2><div class="scheda"><p>Segnata il ' + esc(a.assenza.quando) + '.</p>' +
        (a.assenza.posizione ? '<a class="tasto" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + a.assenza.posizione.lat + ',' + a.assenza.posizione.lon + '">Dov\'era il telefono del tecnico (± ' + (a.assenza.posizione.precisione || "?") + ' m)</a>' : '<p class="sotto">Posizione non salvata.</p>') +
        (a.assenza.verbaleId ? tastiFile("verbale", "il verbale") : "") +
        '</div>';
    }
    if (a.manleva) {
      html += '<h2>Manleva</h2><div class="scheda"><p>Firmata da <strong>' + esc(a.manleva.nome) + '</strong> il ' + esc(a.manleva.quando) + '.</p>' +
        '<p class="sotto">Mail: ' + esc(a.mailInquilino || "nessuna, da stampare") + '</p>' +
        (a.manleva.pdfId ? tastiFile("manleva", "il PDF") : "") + '</div>';
    }
    if (a.note) html += '<h2>Note del tecnico</h2><p>' + esc(a.note) + '</p>';
    return {
      html: html,
      dopo: function () {
        preparaLinkFile("[data-foto]", "data-foto");
        if (a.manleva) collegaTastiFile("manleva", a.manleva.pdfId, nomePdf(c, a, "Manleva"));
        if (a.assenza) collegaTastiFile("verbale", a.assenza.verbaleId, nomePdf(c, a, "Verbale di passaggio"));
      }
    };
  }

  function mailAmministratore(c) {
    const n = contaStati(c);
    const righe = c.appartamenti.map(function (a) {
      return '<tr><td style="padding:6px;border-bottom:1px solid #ddd">Scala ' + esc(a.scala) + ', int. ' + esc(a.interno) + '</td>' +
        '<td style="padding:6px;border-bottom:1px solid #ddd">' + esc(a.stato) + (a.motivo ? " (" + esc(a.motivo) + ")" : "") +
        (a.stato === "assente" && a.assenza ? "<br><small>passati il " + esc(a.assenza.quando) + ", verbale allegato</small>" : "") + '</td>' +
        '<td style="padding:6px;border-bottom:1px solid #ddd;text-align:right">' + (a.termosifoni || []).length + '</td></tr>';
    }).join("");
    return '<div style="font-family:Helvetica,Arial,sans-serif;color:#111;padding:16px;max-width:600px">' +
      '<p style="color:#666;font-size:13px">Da: ' + esc(A.nome) + ' · A: ' + esc(c.mailAmministratore) + '</p>' +
      '<h2 style="margin:8px 0">Intervento concluso: ' + esc(c.nome) + '</h2>' +
      '<p>Gentile amministratore, le mandiamo il riepilogo dell\'intervento in ' + esc(c.indirizzo) + ' (' + c.date.map(dataBreve).join(", ") + ').</p>' +
      '<p><strong>' + n.ripartitori + (n.ripartitori === 1 ? ' ripartitore' : ' ripartitori') + '</strong> installati in <strong>' + (n.fatto + n["in parte"]) + ((n.fatto + n["in parte"]) === 1 ? ' appartamento' : ' appartamenti') + '</strong> su ' + c.appartamenti.length + '. ' +
      (n.assente + n["in parte"] ? (n.assente + n["in parte"]) + ' appartamenti sono da recuperare: le scriveremo le nuove date.' : 'Nessun appartamento da recuperare.') + '</p>' +
      '<table style="width:100%;border-collapse:collapse;font-size:14px"><tr><th style="text-align:left;padding:6px">Appartamento</th><th style="text-align:left;padding:6px">Esito</th><th style="text-align:right;padding:6px">Ripartitori</th></tr>' + righe + '</table>' +
      '<p style="margin-top:16px">In allegato l\'Excel con l\'esito e i ripartitori di ogni appartamento' + (c.appartamenti.some(function (a) { return a.stato === "assente"; }) ? ' e i verbali di passaggio degli assenti' : '') + '. Ogni inquilino ha ricevuto la propria dichiarazione firmata.</p>' +
      '<p>Cordiali saluti,<br>' + esc(A.nome) + '</p></div>';
  }

  function manda(cid) {
    const c = cantiere(cid);
    if (!c) return nonTrovato();
    const firmati = c.appartamenti.filter(function (a) { return a.manleva; });
    const assenti = c.appartamenti.filter(function (a) { return a.stato === "assente" && a.assenza; });
    const righe = Regole.righeEquo(c, A);
    const tabella = righe.length
      ? '<div class="tabella-scorre"><table class="foglio-equo"><tr>' + Regole.INTESTAZIONE_EQUO.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join("") + '</tr>' +
        righe.map(function (r) { return '<tr>' + r.map(function (x) { return '<td>' + esc(x) + '</td>'; }).join("") + '</tr>'; }).join("") + '</table></div>'
      : '<p class="sotto">Ancora nessun termosifone rilevato.</p>';
    const html =
      '<a class="indietro" href="#/ufficio/' + c.id + '">' + FRECCIA + '' + esc(c.nome) + '</a><h1>Manda tutto</h1>' +
      '<p class="sotto">Ecco cosa parte. Nella demo non parte niente da solo: mail e invii sono un\'anteprima, i file si scaricano o si condividono a mano.</p>' +
      '<h2>1 · Foglio per EQUO</h2>' +
      '<p class="sotto">Stesse 17 colonne dell\'esportazione di EQUO, un termosifone per riga. È quello che oggi si scrive a mano in EQUO.</p>' +
      tabella + sezioneEsporta(c) +
      '<h2>Excel per l\'amministratore</h2>' +
      '<p class="sotto">Una riga per appartamento: esito e quanti ripartitori sono stati installati («al signor Rossi ne avete montati tre»). Va in allegato alla mail.</p>' +
      '<button class="tasto" type="button" id="excel-amm">Excel per l\'amministratore</button><p class="sotto" id="esito-excel" aria-live="polite"></p>' +
      '<h2>2 · Mail all\'amministratore</h2><iframe class="anteprima-mail" id="mail-amm" title="Anteprima della mail all\'amministratore"></iframe>' +
      '<h2>3 · Manleve agli inquilini (' + firmati.length + ')</h2>' +
      (firmati.length ? '<ul class="lista">' + firmati.map(function (a) {
        return '<li><a data-pdf="' + esc(a.manleva.pdfId || "") + '" data-nome="' + esc(nomePdf(c, a, "Manleva")) + '"><span class="grande">Int. ' + esc(a.interno) + '</span><span class="orario">' + esc(a.manleva.nome) + '<br>' + esc(a.mailInquilino || "nessuna mail: da stampare") + '</span><span class="stato">' + (a.manleva.pdfId ? "PDF" : "senza PDF") + '</span></a></li>';
      }).join("") + '</ul>' : '<p class="sotto">Nessuna manleva firmata.</p>') +
      '<h2>4 · Verbali di passaggio degli assenti (' + assenti.length + ')</h2>' +
      (assenti.length ? '<ul class="lista">' + assenti.map(function (a) {
        return '<li><a data-pdf="' + esc(a.assenza.verbaleId || "") + '" data-nome="' + esc(nomePdf(c, a, "Verbale di passaggio")) + '"><span class="grande">Int. ' + esc(a.interno) + '</span><span class="orario">' + esc(a.motivo) + '<br>passati il ' + esc(a.assenza.quando) + '</span><span class="stato">' + (a.assenza.verbaleId ? "PDF" : "senza PDF") + '</span></a></li>';
      }).join("") + '</ul>' : '<p class="sotto">Nessun assente.</p>') +
      (c.stato === "controllato" ? '<button class="tasto primario" id="conferma-invio">Conferma: manda tutto</button>' : "");
    return {
      html: html,
      dopo: function () {
        document.getElementById("mail-amm").srcdoc = mailAmministratore(c);
        document.getElementById("excel-amm").onclick = function () {
          condividiOScarica(new File([Regole.xmlAmministratore(c, A)], Regole.nomeDocumento(A.sigla, "Riepilogo per l'amministratore", c.nome) + ".xml", { type: "text/xml" }),
            function (t) { document.getElementById("esito-excel").textContent = t; });
        };
        collegaEsporta(c);
        preparaLinkFile("[data-pdf]", "data-pdf");
        const k = document.getElementById("conferma-invio");
        if (k) k.onclick = function () { c.stato = "mandato"; salva(); vai("#/ufficio/" + c.id); };
      }
    };
  }

  function recuperi() {
    const zone = {};
    S.cantieri.forEach(function (c) {
      c.appartamenti.forEach(function (a) {
        if (a.stato === "assente" || a.stato === "in parte") (zone[c.zona] = zone[c.zona] || []).push({ c: c, a: a });
      });
    });
    const nomi = Object.keys(zone).sort();
    return {
      html:
        '<a class="indietro" href="#/ufficio">' + FRECCIA + 'Ufficio</a><h1>Da recuperare</h1>' +
        '<p class="sotto">Divisi per zona, così si fissa un giorno di recupero per zona.</p>' +
        (nomi.length ? nomi.map(function (z) {
          return '<h2>' + esc(z) + ' (' + zone[z].length + ')</h2><ul class="lista">' + zone[z].map(function (x) {
            return '<li><a href="#/uff-app/' + x.c.id + '/' + x.a.id + '"><span class="grande">Int. ' + esc(x.a.interno) + '</span><span class="orario">' + esc(x.c.nome) + ' · scala ' + esc(x.a.scala) + '<br>' + esc(x.a.motivo) + '</span><span class="stato ' + classeStato(x.a.stato) + '">' + esc(x.a.stato) + '</span></a></li>';
          }).join("") + '</ul>';
        }).join("") : '<p class="sotto">Nessun appartamento da recuperare.</p>')
    };
  }

  function cartello(cid) {
    const c = cantiere(cid);
    if (!c) return nonTrovato();
    const ordinati = c.appartamenti.slice().sort(function (x, y) { return x.scala.localeCompare(y.scala) || x.piano - y.piano || (+x.interno) - (+y.interno); });
    return {
      html:
        '<a class="indietro" href="#/ufficio/' + c.id + '">' + FRECCIA + '' + esc(c.nome) + '</a><h1>Cartello</h1>' +
        '<p class="sotto">Da stampare e appendere in condominio. Solo numeri di interno, mai i nomi. Il QR per cambiare orario arriva nella prossima versione.</p>' +
        '<button class="tasto primario" id="pdf-cartello" type="button">PDF del cartello da stampare</button>' +
        '<p class="sotto" id="esito-cartello" aria-live="polite">Sul telefono si apre il menu Condividi: da lì Stampa, Salva su File o invio per mail. Sul computer si scarica.</p>' +
        '<div class="cartello"><h1>Intervento sui termosifoni</h1>' +
        '<p><strong>' + esc(c.nome) + '</strong>, ' + esc(c.indirizzo) + '</p>' +
        '<p>' + esc(A.nome) + ' passerà negli appartamenti per ' + esc(c.lavoro.toLowerCase()) + '. Ecco l\'orario previsto per ogni interno.</p>' +
        '<table><tr><th>Interno</th><th>Scala</th><th>Orario</th></tr>' + ordinati.map(function (a) {
          return '<tr><td>' + esc(a.interno) + '</td><td>' + esc(a.scala) + '</td><td>' + esc(a.orario) + '</td></tr>';
        }).join("") + '</table>' +
        '<p><strong>L\'orario non va bene o volete spostare l\'intervento?</strong> Chiamate ' + esc(A.telefonoInquilini) + '.</p></div>',
      dopo: function () {
        document.getElementById("pdf-cartello").onclick = function () {
          const pdf = creaPdfCartello(c, ordinati);
          if (!pdf) return;
          condividiOScarica(new File([pdf], Regole.nomeDocumento(A.sigla, "Cartello orari", c.nome) + ".pdf", { type: "application/pdf" }),
            function (t) { document.getElementById("esito-cartello").textContent = t; });
        };
      }
    };
  }

  // Cartello A4: titolo grande, chi e quando, tabella degli orari (va a capo pagina da sola), numero da chiamare.
  function creaPdfCartello(c, ordinati) {
    if (!window.jspdf) return null;
    const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
    let y = 26;
    doc.setFont("helvetica", "bold"); doc.setFontSize(24);
    doc.setProperties({ title: Regole.nomeDocumento(A.sigla, "Cartello orari", c.nome), author: A.nome, creator: "Sbroglio" });
    logoNelPdf(doc);
    doc.text("Intervento sui termosifoni", 20, y); y += 11;
    doc.setFontSize(13); doc.text(c.nome + ", " + c.indirizzo, 20, y); y += 9;
    doc.setFont("helvetica", "normal"); doc.setFontSize(12);
    const intro = doc.splitTextToSize(A.nome + " passerà negli appartamenti per " + c.lavoro.toLowerCase() + ". Ecco l'orario previsto per ogni interno.", 170);
    doc.text(intro, 20, y); y += intro.length * 6 + 6;
    function testa() {
      doc.setFont("helvetica", "bold"); doc.setFontSize(12);
      doc.text("Interno", 20, y); doc.text("Scala", 60, y); doc.text("Giorno e ora", 100, y);
      y += 2; doc.line(20, y, 190, y); y += 6;
      doc.setFont("helvetica", "normal");
    }
    testa();
    ordinati.forEach(function (a) {
      if (y > 262) { doc.addPage(); y = 24; testa(); }
      doc.text(String(a.interno), 20, y); doc.text(String(a.scala), 60, y); doc.text(String(a.orario), 100, y);
      y += 7;
    });
    y = Math.max(y + 8, 250);
    if (y > 270) { doc.addPage(); y = 30; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(14);
    doc.text(doc.splitTextToSize("L'orario non va bene o volete spostare l'intervento? Chiamate " + A.telefonoInquilini + ".", 170), 20, y);
    return doc.output("blob");
  }

  // Un appartamento nuovo, con tutti i campi che usa l'app.
  function nuovoAppartamento(id, d) {
    return {
      id: id, scala: d.scala || "Unica", piano: d.piano || 0, interno: String(d.interno), nomeUnita: d.nomeUnita || "",
      stato: "da fare", motivo: "", contati: null, termosifoni: d.termosifoni || [], chiestoInquilino: false, notaConti: "",
      manleva: null, mailInquilino: "", note: "", completatoIl: null, daInviare: false, orario: ""
    };
  }

  // L'ufficio crea un cantiere in tre modi: elenco generato, elenco incollato da Excel, oppure il foglio di EQUO
  // se il condominio è già in EQUO (sostituzioni e revamping: appartamenti, termosifoni e matricole già pronti).
  function nuovoCantiere() {
    const zone = Array.from(new Set(S.cantieri.map(function (c) { return c.zona; }).filter(Boolean)));
    const html =
      '<a class="indietro" href="#/ufficio">' + FRECCIA + 'Ufficio</a><h1>Nuovo cantiere</h1>' +
      '<label for="nc-nome">Nome del condominio</label><input id="nc-nome" placeholder="Es. Condominio Le Rose">' +
      '<label for="nc-indirizzo">Indirizzo</label><input id="nc-indirizzo" placeholder="Via, numero, città">' +
      '<div class="due-campi"><div><label for="nc-zona">Zona</label><input id="nc-zona" list="nc-zone" placeholder="Es. Imola">' +
      '<datalist id="nc-zone">' + zone.map(function (z) { return '<option>' + esc(z) + '</option>'; }).join("") + '</datalist></div>' +
      '<div><label for="nc-lavoro">Lavoro</label><select id="nc-lavoro">' +
      '<option>Installazione dei ripartitori su tutti i termosifoni</option><option>Sostituzione dei ripartitori (revamping)</option><option>Verifica dei ripartitori</option></select></div></div>' +
      '<div class="due-campi"><div><label for="nc-amm">Amministratore</label><input id="nc-amm"></div>' +
      '<div><label for="nc-mail">Mail dell\'amministratore</label><input id="nc-mail" type="email" inputmode="email"></div></div>' +
      '<label>Giorni del cantiere</label><div class="tre-campi"><input id="nc-d1" type="date" aria-label="Primo giorno"><input id="nc-d2" type="date" aria-label="Secondo giorno"><input id="nc-d3" type="date" aria-label="Terzo giorno"></div>' +
      '<h2>Appartamenti</h2>' +
      '<div class="chips"><button type="button" class="chip scelto" data-modo="genera">Genera l\'elenco</button>' +
      '<button type="button" class="chip" data-modo="incolla">Incolla da Excel</button>' +
      '<button type="button" class="chip" data-modo="equo">Già in EQUO</button></div>' +
      '<div id="modo-genera"><div class="due-campi"><div><label for="nc-scale">Scale</label><input id="nc-scale" value="A" placeholder="Es. A, B"></div>' +
      '<div><label for="nc-perpiano">Interni per piano</label><input id="nc-perpiano" inputmode="numeric" value="2"></div></div>' +
      '<div class="due-campi"><div><label for="nc-da">Dal piano</label><input id="nc-da" inputmode="numeric" value="0"></div>' +
      '<div><label for="nc-a">Al piano</label><input id="nc-a" inputmode="numeric" value="3"></div></div>' +
      '<p class="sotto">Piano terra = 0. Gli interni si numerano di seguito; quelli in più o in meno il tecnico li aggiunge in cantiere.</p></div>' +
      '<div id="modo-incolla" hidden><label for="nc-incolla">Una riga per appartamento: scala, piano, interno, nome (facoltativo)</label>' +
      '<textarea id="nc-incolla" placeholder="A\t0\t1\tRossi\nA\t0\t2\tBianchi"></textarea>' +
      '<p class="sotto">Copia le colonne dall\'Excel dell\'amministratore e incollale qui. Va bene anche separato da ; o da virgole.</p></div>' +
      '<div id="modo-equo" hidden><p class="sotto">In EQUO apri il condominio, esporta la tabella dei ripartitori e scegli qui il file (.xml). Appartamenti, termosifoni, misure e matricole arrivano già pronti: il tecnico li controlla invece di riscriverli.</p>' +
      '<label class="tasto" for="nc-file">Scegli il file di EQUO</label><input id="nc-file" class="file-invisibile" type="file" accept=".xml,.xls,text/xml,application/xml,application/vnd.ms-excel"></div>' +
      '<p class="esito-codice" id="nc-anteprima" aria-live="polite"></p>' +
      '<div class="errore" id="errore" hidden></div>' +
      '<button class="tasto primario" id="nc-crea">Crea il cantiere</button>';
    return {
      html: html,
      dopo: function () {
        const $ = function (id) { return document.getElementById(id); };
        let modo = "genera", daEquo = null;
        function elenco() {
          if (modo === "genera") return Regole.generaInterni($("nc-scale").value.split(/[,;]/), $("nc-da").value, $("nc-a").value, $("nc-perpiano").value);
          if (modo === "incolla") return Regole.leggiElencoIncollato($("nc-incolla").value).elenco;
          return daEquo ? daEquo.appartamenti : [];
        }
        function anteprima() {
          const e = elenco(), el = $("nc-anteprima");
          el.className = "esito-codice" + (e.length ? " ok" : "");
          const nApp = function (n) { return n + (n === 1 ? " appartamento" : " appartamenti"); };
          if (modo === "equo" && daEquo) el.textContent = nApp(e.length) + " e " + daEquo.termosifoni + (daEquo.termosifoni === 1 ? " termosifone" : " termosifoni") + " da EQUO";
          else if (modo === "incolla") {
            const r = Regole.leggiElencoIncollato($("nc-incolla").value);
            el.textContent = r.elenco.length ? nApp(r.elenco.length) + (r.scartate.length ? " · righe saltate: " + r.scartate.join(", ") : "") : "";
          } else el.textContent = e.length ? nApp(e.length) : "";
        }
        Array.prototype.forEach.call(document.querySelectorAll("[data-modo]"), function (b) {
          b.onclick = function () {
            modo = b.getAttribute("data-modo");
            Array.prototype.forEach.call(document.querySelectorAll("[data-modo]"), function (x) { x.classList.toggle("scelto", x === b); });
            ["genera", "incolla", "equo"].forEach(function (m) { $("modo-" + m).hidden = m !== modo; });
            anteprima();
          };
        });
        ["nc-scale", "nc-da", "nc-a", "nc-perpiano", "nc-incolla"].forEach(function (id) { $(id).oninput = anteprima; });
        $("nc-file").onchange = async function () {
          const f = this.files && this.files[0];
          if (!f) return;
          try {
            daEquo = Regole.leggiFoglioEquo(await f.text(), A.tipiTermosifone);
            if (!$("nc-nome").value.trim()) $("nc-nome").value = daEquo.nome;
            $("errore").hidden = true;
          } catch (e) { daEquo = null; $("errore").hidden = false; $("errore").textContent = e.message; }
          anteprima();
        };
        anteprima();
        $("nc-crea").onclick = function () {
          const nome = $("nc-nome").value.trim(), indirizzo = $("nc-indirizzo").value.trim();
          const date = ["nc-d1", "nc-d2", "nc-d3"].map(function (id) { return $(id).value; }).filter(Boolean).sort();
          const e = elenco();
          const manca = [];
          if (!nome) manca.push("il nome");
          if (!indirizzo) manca.push("l'indirizzo");
          if (!date.length) manca.push("almeno un giorno");
          if (!e.length) manca.push("gli appartamenti");
          if (manca.length) { $("errore").hidden = false; $("errore").textContent = "Manca " + manca.join(", ") + "."; return; }
          const id = "c" + Date.now();
          const appartamenti = e.map(function (d, i) {
            const termo = (d.termosifoni || []).map(function (t) { return Object.assign({}, t, { id: id + "-" + t.id }); });
            return nuovoAppartamento(id + "-a" + (i + 1), Object.assign({}, d, { termosifoni: termo }));
          });
          const nTermo = appartamenti.reduce(function (t, a) { return t + a.termosifoni.length; }, 0);
          const c = {
            id: id, nome: nome, indirizzo: indirizzo, zona: $("nc-zona").value.trim() || "Senza zona",
            amministratore: $("nc-amm").value.trim(), mailAmministratore: $("nc-mail").value.trim(),
            richiedente: "", tipo: "condominio intero", date: date, lavoro: $("nc-lavoro").value,
            materiale: nTermo ? "Ripartitori: " + nTermo + " (da EQUO)" : "Ripartitori: circa " + (appartamenti.length * 7) + " (stima di 7 per appartamento)",
            stato: "confermato", origine: modo, appartamenti: appartamenti
          };
          assegnaOrari(c);
          S.cantieri.push(c);
          salva();
          vai("#/ufficio/" + c.id);
        };
      }
    };
  }

  // Guida per i tecnici (testi in guida.js). Il video si mostra solo se il file c'è.
  function guida() {
    const G = window.GUIDA || [];
    return {
      html:
        '<a class="indietro" href="javascript:history.back()">' + FRECCIA + 'Indietro</a><h1>Guida per i tecnici</h1>' +
        '<p class="sotto">Tutto quello che serve in cantiere, passo per passo. Si legge anche senza rete.</p>' +
        '<nav class="indice">' + G.map(function (g, i) { return '<a href="#/guida" data-va="g' + i + '">' + esc(g.titolo) + '</a>'; }).join("") + '</nav>' +
        G.map(function (g, i) {
          return '<section class="guida" id="g' + i + '"><h2>' + (i + 1) + ' · ' + esc(g.titolo) + '</h2>' +
            (g.video ? '<figure class="video-guida"><video controls playsinline preload="none" poster="' + esc(g.video.copertina || "") + '" src="' + esc(g.video.file) + '"></video>' +
              '<figcaption class="sotto">' + esc(g.video.titolo) + '. Serve la rete per visualizzarlo.</figcaption></figure>' : '') +
            '<ol>' + g.passi.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join("") + '</ol></section>';
        }).join(""),
      dopo: function () {
        Array.prototype.forEach.call(document.querySelectorAll("[data-va]"), function (a) {
          a.onclick = function (e) { e.preventDefault(); document.getElementById(a.getAttribute("data-va")).scrollIntoView({ behavior: "smooth" }); };
        });

      }
    };
  }

  function nonTrovato() { return { html: '<h1>Pagina non trovata</h1><a class="tasto" href="#/">Torna all\'inizio</a>' }; }

  // ───────── smistamento delle schermate ─────────
  function disegna() {
    if (!S) return;
    const p = location.hash.replace(/^#\/?/, "").split("/");
    let v;
    switch (p[0]) {
      case "": v = home(); break;
      case "tecnico": v = tecnico(); break;
      case "cantiere": v = schedaCantiere(p[1]); break;
      case "app": v = schedaAppartamento(p[1], p[2]); break;
      case "uff-app": v = ufficioAppartamento(p[1], p[2]); break;
      case "nuovo": v = nuovoCantiere(); break;
      case "importa": v = importa(); break;
      case "guida": v = guida(); break;
      case "term": v = schedaTermosifone(p[1], p[2], p[3]); break;
      case "firma": v = schedaFirma(p[1], p[2]); break;
      case "ufficio": v = p[1] ? ufficioCantiere(p[1]) : ufficio(); break;
      case "manda": v = manda(p[1]); break;
      case "recuperi": v = recuperi(); break;
      case "cartello": v = cartello(p[1]); break;
      default: v = nonTrovato();
    }
    vista.innerHTML = v.html;
    if (v.dopo) v.dopo();
    aggiornaRete();
  }
  let ultimaPagina = "";
  window.addEventListener("hashchange", function () {
    chiudiFoglio();
    disegna();
    if (location.hash !== ultimaPagina) { window.scrollTo(0, 0); ultimaPagina = location.hash; }
  });

  // ───────── avvio ─────────
  (async function avvio() {
    S = await leggiStato();
    // Versione 2 dei dati (rilievo dei termosifoni): i dati delle prove vecchie si ricominciano da capo.
    if (!S || S.versione !== 2) {
      S = window.datiDemo();
      S.cantieri.forEach(assegnaOrari);
      await salva();
    }
    ultimaPagina = location.hash;
    disegna();
    // Chiede al telefono di non cancellare da solo dati e foto quando la memoria scarseggia
    // (Android lo concede alle app installate; se dice no, si va avanti uguale).
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    }
  })();
})();
