/*
 * Sbroglio · app dei ripartitori (demo del 26/11/2026).
 * Tutto resta sul telefono (IndexedDB). L'invio è simulato: nessun dato esce dal telefono.
 * Schermate: tecnico (cantieri, appartamenti, ripartitori, firma) e ufficio (controllo, Manda tutto, recuperi, cartello).
 */
(function () {
  "use strict";

  const A = window.AZIENDA;
  const vista = document.getElementById("vista");
  const foglio = document.getElementById("foglio");
  const tastoRete = document.getElementById("rete");
  document.getElementById("azienda").textContent = "per " + A.nome;

  let S = null; // stato dell'app

  // ───────── salvataggio sul telefono ─────────
  let dbPromessa = null;
  function db() {
    if (!dbPromessa) {
      dbPromessa = new Promise(function (ok, ko) {
        const r = indexedDB.open("sbroglio-ripartitori", 1);
        r.onupgradeneeded = function () { r.result.createObjectStore("kv"); };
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
  function classeStato(s) { return { "fatto": "fatto", "assente": "assente", "in parte": "in-parte" }[s] || ""; }
  function volume(r) {
    if (!A.calcolaVolume) return null;
    const m = r.misure || {};
    const v = (+m.altezza || 0) * (+m.larghezza || 0) * (+m.profondita || 0) / 1000;
    return v > 0 ? Math.round(v * 10) / 10 : null;
  }
  function misureTesto(r) {
    const m = r.misure || {};
    const parti = A.campiTermosifone.map(function (f) { return m[f.id] ? m[f.id] : "?"; });
    return parti.join(" × ") + " cm";
  }
  function contaStati(c) {
    const n = { "da fare": 0, "fatto": 0, "assente": 0, "in parte": 0, ripartitori: 0 };
    c.appartamenti.forEach(function (a) { n[a.stato]++; n.ripartitori += a.ripartitori.length; });
    return n;
  }
  function vai(h) { location.hash = h; }
  // Matricola Perry: EAN-8, 8 cifre, l'ultima è di controllo (pesi 3-1-3-1-3-1-3).
  function matricolaValida(t) {
    if (!/^\d{8}$/.test(t)) return false;
    let somma = 0;
    for (let i = 0; i < 7; i++) somma += (+t[i]) * (i % 2 === 0 ? 3 : 1);
    return (10 - somma % 10) % 10 === +t[7];
  }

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
  function segnaDaInviare(a) { a.daInviare = true; }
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
      if (/^#\/cantiere\//.test(location.hash)) disegna();
    }, 500);
  }, 800);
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
        const max = 1280;
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement("canvas");
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        ok(cv.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = function () { URL.revokeObjectURL(url); ko(new Error("foto non leggibile")); };
      img.src = url;
    });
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
  function chiudiFoglio() { foglio.hidden = true; foglio.innerHTML = ""; }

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
    doc.text("Dichiarazione di fine intervento", 20, y); y += 8;
    doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    doc.text(A.nome + " · documento generato con Sbroglio (demo)", 20, y); y += 10;
    doc.setFontSize(11);
    [
      "Condominio: " + c.nome + ", " + c.indirizzo,
      "Appartamento: " + etichettaApp(a),
      "Data e ora: " + a.manleva.quando,
      "Firmato da: " + a.manleva.nome
    ].forEach(function (t) { doc.text(t, 20, y); y += 6; });
    y += 4;
    doc.setFont("helvetica", "bold"); doc.text("Ripartitori", 20, y); y += 6;
    doc.setFont("helvetica", "normal");
    a.ripartitori.forEach(function (r) {
      const v = volume(r);
      doc.text("· " + (r.stanza || "stanza ?") + " — codice " + r.codice + " — " + misureTesto(r) + (v ? " (" + v + " dm³)" : ""), 22, y); y += 6;
    });
    if (a.stato === "in parte") { y += 2; doc.text("Intervento fatto in parte: " + (a.motivo || ""), 20, y); y += 6; }
    y += 4;
    A.manleva.forEach(function (par) {
      const righe = doc.splitTextToSize(par, 170);
      doc.text(righe, 20, y); y += righe.length * 5.5 + 3;
    });
    if (a.note) { const righe = doc.splitTextToSize("Note: " + a.note, 170); doc.text(righe, 20, y); y += righe.length * 5.5 + 3; }
    y += 4;
    doc.text("Firma dell'inquilino", 20, y); y += 3;
    const prop = doc.getImageProperties(a.manleva.firma);
    const larg = 70, alt = Math.min(50, larg * prop.height / prop.width);
    doc.addImage(a.manleva.firma, "JPEG", 20, y, alt * prop.width / prop.height, alt);
    return doc.output("datauristring");
  }
  function apriPdf(datauri) {
    const parti = datauri.split(",");
    const bin = atob(parti[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([arr], { type: "application/pdf" }));
    window.open(url, "_blank");
  }

  // ═════════ SCHERMATE ═════════

  function home() {
    return {
      html:
        '<h1>App dei ripartitori</h1>' +
        '<p class="sotto">Chi sei?</p>' +
        '<a class="scheda" href="#/tecnico"><strong>Sono il tecnico</strong><p class="sotto">Cantieri di oggi, appartamenti, ripartitori, firma della manleva.</p></a>' +
        '<a class="scheda" href="#/ufficio"><strong>Sono in ufficio</strong><p class="sotto">Controllo dei cantieri, «Manda tutto», appartamenti da recuperare, cartello per il condominio.</p></a>' +
        '<h2>Demo</h2>' +
        '<p class="sotto">Tocca il segnale in alto a destra per provare il lavoro senza rete.</p>' +
        '<button class="tasto leggero" id="ricomincia">Ricomincia la demo da capo</button>',
      dopo: function () {
        document.getElementById("ricomincia").onclick = function () {
          this.textContent = "Tocca ancora per cancellare tutto quello che hai provato";
          this.onclick = async function () { S = window.datiDemo(); S.cantieri.forEach(assegnaOrari); await salva(); disegna(); };
        };
      }
    };
  }

  function tecnico() {
    const attivi = S.cantieri.filter(function (c) { return ["confermato", "in corso"].indexOf(c.stato) >= 0; });
    return {
      html:
        '<a class="indietro" href="#/">‹ Inizio</a><h1>I tuoi cantieri</h1>' +
        (attivi.length ? attivi.map(function (c) {
          const n = contaStati(c), tot = c.appartamenti.length, fatti = tot - n["da fare"];
          return '<a class="scheda" href="#/cantiere/' + c.id + '">' +
            '<div class="riga"><strong>' + esc(c.nome) + '</strong><span class="stato ' + (c.stato === "in corso" ? "attivo" : "") + '">' + esc(c.stato) + '</span></div>' +
            '<p class="sotto">' + esc(c.indirizzo) + ' · ' + c.date.map(dataBreve).join(", ") + '</p>' +
            '<div class="barra-avanzamento"><span style="width:' + Math.round(fatti / tot * 100) + '%"></span></div>' +
            '<p class="sotto">' + fatti + ' di ' + tot + ' appartamenti · ' + n.ripartitori + ' ripartitori</p></a>';
        }).join("") : '<p class="sotto">Nessun cantiere aperto.</p>')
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
    const mappe = "https://maps.apple.com/?q=" + encodeURIComponent(c.indirizzo);
    const nInvio = c.appartamenti.filter(function (a) { return a.daInviare; }).length;

    let html =
      '<a class="indietro" href="#/tecnico">‹ Cantieri</a>' +
      '<h1>' + esc(c.nome) + '</h1>' +
      '<p class="sotto">' + esc(c.indirizzo) + '</p>' +
      '<div class="scheda"><dl class="dati">' +
      '<dt>Lavoro</dt><dd>' + esc(c.lavoro) + '</dd>' +
      '<dt>Materiale</dt><dd>' + esc(c.materiale) + '</dd>' +
      '<dt>Giorni</dt><dd>' + c.date.map(dataBreve).join(", ") + '</dd>' +
      '<dt>Stato</dt><dd>' + esc(c.stato) + '</dd></dl>' +
      '<a class="tasto" href="' + mappe + '" target="_blank" rel="noopener">Portami lì</a></div>';

    if (c.stato === "confermato") {
      html += '<button class="tasto primario" id="apri">Inizia il cantiere</button>';
    }
    html +=
      '<div class="barra-avanzamento"><span style="width:' + Math.round(fatti / tot * 100) + '%"></span></div>' +
      '<p class="sotto">' + fatti + ' di ' + tot + ' appartamenti · ' + n.fatto + ' fatti · ' + (n.assente + n["in parte"]) + ' da recuperare · ' + n.ripartitori + ' ripartitori</p>' +
      (Object.keys(perGiorno).length ? '<p class="sotto">' + Object.keys(perGiorno).sort().map(function (g) { return dataBreve(g) + ": " + perGiorno[g] + " appartamenti"; }).join(" · ") + '</p>' : "");

    Object.keys(scale).sort().forEach(function (s) {
      html += '<h2>Scala ' + esc(s) + '</h2><ul class="lista">' +
        scale[s].map(function (a) {
          return '<li><a href="#/app/' + c.id + '/' + a.id + '">' +
            '<span class="grande">Int. ' + esc(a.interno) + '</span>' +
            '<span class="orario">' + esc(nomePiano(a.piano)) + '<br>' + esc(a.orario) + '</span>' +
            '<span class="stato ' + classeStato(a.stato) + '">' + esc(a.stato) + (a.daInviare ? " ↑" : "") + '</span></a></li>';
        }).join("") + '</ul>';
    });

    if (c.stato === "in corso") {
      html += '<h2>Fine cantiere</h2>';
      if (nInvio) html += '<p class="avviso">' + nInvio + ' appartamenti ancora da inviare. Il cantiere si chiude quando vedi «Tutto inviato».</p>';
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
      }
    };
  }

  function schedaAppartamento(cid, aid) {
    const c = cantiere(cid), a = c && appartamento(c, aid);
    if (!a) return nonTrovato();
    const chiuso = !!a.manleva || a.stato === "assente";
    let html =
      '<a class="indietro" href="#/cantiere/' + c.id + '">‹ ' + esc(c.nome) + '</a>' +
      '<h1>' + esc("Interno " + a.interno) + '</h1>' +
      '<p class="sotto">Scala ' + esc(a.scala) + ', ' + esc(nomePiano(a.piano)) + ' · ' + esc(a.orario) + '</p>' +
      '<p><span class="stato ' + classeStato(a.stato) + '">' + esc(a.stato) + '</span>' + (a.motivo ? ' <span class="sotto">' + esc(a.motivo) + '</span>' : "") + '</p>';

    if (c.stato === "confermato") {
      html += '<p class="avviso">Il cantiere non è ancora iniziato.</p><a class="tasto primario" href="#/cantiere/' + c.id + '">Vai al cantiere</a>';
      return { html: html };
    }

    html += '<h2>Ripartitori (' + a.ripartitori.length + ')</h2>';
    if (a.ripartitori.length) {
      html += '<ul class="lista">' + a.ripartitori.map(function (r) {
        const v = volume(r);
        return '<li><a href="#/rip/' + c.id + '/' + a.id + '/' + r.id + '">' +
          (r.foto ? '<img class="miniatura" src="' + r.foto + '" alt="">' : "") +
          '<span class="orario"><strong style="color:var(--grafite)">' + esc(r.stanza || "Stanza ?") + '</strong><br>' + esc(r.codice) + ' · ' + esc(misureTesto(r)) + (v ? " · " + v + " dm³" : "") + '</span></a></li>';
      }).join("") + '</ul>';
    } else {
      html += '<p class="sotto">Nessun ripartitore ancora. Aggiungine uno per ogni termosifone.</p>';
    }
    if (!chiuso) html += '<a class="tasto" href="#/rip/' + c.id + '/' + a.id + '/nuovo">+ Aggiungi ripartitore</a>';

    if (a.manleva) {
      html += '<h2>Manleva</h2><div class="scheda"><p>Firmata da <strong>' + esc(a.manleva.nome) + '</strong> il ' + esc(a.manleva.quando) + '.</p>' +
        '<p class="sotto">Il PDF partirà a ' + esc(a.mailInquilino || "—") + ' con «Manda tutto».</p>' +
        (a.manleva.pdf ? '<button class="tasto" id="vedi-pdf">Vedi il PDF</button>' : "") + '</div>';
    } else if (a.stato !== "assente") {
      html += '<h2>Fine appartamento</h2>' +
        '<button class="tasto primario" id="firma" ' + (a.ripartitori.length ? "" : "disabled") + '>Fatto: fai firmare la manleva</button>' +
        '<div class="tasti-due"><button class="tasto" id="assente">Assente</button><button class="tasto" id="in-parte" ' + (a.ripartitori.length ? "" : "disabled") + '>Fatto in parte</button></div>';
    } else {
      html += '<h2>Assente</h2><div class="scheda"><p>Segnato il ' + esc(a.assenza ? a.assenza.quando : "") + (a.assenza && a.assenza.posizione ? ", posizione salvata" : "") + '.</p></div>' +
        '<button class="tasto" id="riapri">L\'inquilino è arrivato: riapri</button>';
    }
    html += '<label for="note">Note</label><textarea id="note" placeholder="Es. valvola da cambiare in cucina">' + esc(a.note) + '</textarea>';
    html += '<div id="pannello-motivo"></div>';

    return {
      html: html,
      dopo: function () {
        const note = document.getElementById("note");
        note.onchange = function () { a.note = note.value; segnaDaInviare(a); salva(); };
        const vp = document.getElementById("vedi-pdf");
        if (vp) vp.onclick = function () { apriPdf(a.manleva.pdf); };
        const f = document.getElementById("firma");
        if (f) f.onclick = function () { a.statoPrevisto = "fatto"; a.motivo = ""; vai("#/firma/" + c.id + "/" + a.id); };
        const ip = document.getElementById("in-parte");
        if (ip) ip.onclick = function () { chiediMotivo(a, "in parte", function () { a.statoPrevisto = "in parte"; vai("#/firma/" + c.id + "/" + a.id); }); };
        const as = document.getElementById("assente");
        if (as) as.onclick = function () { chiediMotivo(a, "assente", function () { segnaAssente(c, a); }); };
        const ri = document.getElementById("riapri");
        if (ri) ri.onclick = function () { a.stato = "da fare"; a.motivo = ""; a.assenza = null; segnaDaInviare(a); salva(); disegna(); };
      }
    };
  }

  function chiediMotivo(a, tipo, poi) {
    const box = document.getElementById("pannello-motivo");
    box.innerHTML =
      '<div class="scheda"><label for="motivo">' + (tipo === "assente" ? "Perché è assente?" : "Cosa manca?") + '</label>' +
      '<select id="motivo">' + A.motiviAssenza.map(function (m) { return '<option>' + esc(m) + '</option>'; }).join("") + '</select>' +
      '<input id="motivo-altro" placeholder="Scrivi qui se serve (es. camera da letto chiusa)" style="margin-top:8px">' +
      '<button class="tasto primario" id="motivo-ok">Conferma</button></div>';
    box.scrollIntoView({ behavior: "smooth" });
    document.getElementById("motivo-ok").onclick = function () {
      const altro = document.getElementById("motivo-altro").value.trim();
      a.motivo = document.getElementById("motivo").value + (altro ? ": " + altro : "");
      poi();
    };
  }

  function segnaAssente(c, a) {
    a.stato = "assente";
    a.completatoIl = oggi();
    a.assenza = { quando: adesso(), posizione: null };
    segnaDaInviare(a);
    salva(); disegna();
    // Posizione del telefono come prova contro «non siete venuti». Se il permesso manca, si va avanti senza.
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(function (p) {
        a.assenza.posizione = { lat: +p.coords.latitude.toFixed(5), lon: +p.coords.longitude.toFixed(5) };
        salva(); disegna();
      }, function () {}, { timeout: 8000 });
    }
  }

  function schedaRipartitore(cid, aid, rid) {
    const c = cantiere(cid), a = c && appartamento(c, aid);
    if (!a) return nonTrovato();
    const nuovo = rid === "nuovo";
    const r = nuovo ? { id: "r" + Date.now(), stanza: "", codice: "", aMano: false, foto: "", misure: {}, note: "" }
      : a.ripartitori.find(function (x) { return x.id === rid; });
    if (!r) return nonTrovato();
    const bozza = JSON.parse(JSON.stringify(r));
    const bloccato = !!a.manleva;

    const html =
      '<a class="indietro" href="#/app/' + c.id + '/' + a.id + '">‹ Interno ' + esc(a.interno) + '</a>' +
      '<h1>' + (nuovo ? "Nuovo ripartitore" : esc(r.stanza || "Ripartitore")) + '</h1>' +
      (bloccato ? '<p class="avviso">Manleva già firmata: si può solo guardare.</p>' : "") +
      '<label for="stanza">Stanza</label>' +
      '<input id="stanza" list="stanze" value="' + esc(bozza.stanza) + '" placeholder="Es. Cucina">' +
      '<datalist id="stanze"><option>Cucina</option><option>Soggiorno</option><option>Camera</option><option>Camera 2</option><option>Bagno</option><option>Corridoio</option><option>Studio</option></datalist>' +
      '<label for="codice">Matricola del ripartitore</label>' +
      '<div class="campo-codice"><input id="codice" inputmode="numeric" maxlength="8" autocomplete="off" value="' + esc(bozza.codice) + '" placeholder="8 cifre">' +
      '<button class="tasto primario" id="leggi" type="button">Leggi</button></div>' +
      '<p class="esito-codice" id="letto" aria-live="polite"></p>' +
      '<label>Foto del termosifone</label>' +
      '<label class="tasto" for="foto" style="color:var(--grafite);margin:0">' + (bozza.foto ? "Rifai la foto" : "Fai la foto") + '</label>' +
      '<input id="foto" type="file" accept="image/*" capture="environment" hidden>' +
      '<img class="foto-anteprima" id="anteprima" ' + (bozza.foto ? 'src="' + bozza.foto + '"' : "hidden") + ' alt="Foto del termosifone">' +
      '<p class="sotto">Solo il termosifone: niente persone, documenti o stanze. Se puoi, metti il metro accanto.</p>' +
      '<label>Misure del termosifone</label><div class="misure">' +
      A.campiTermosifone.map(function (f) {
        return '<div><label for="m-' + f.id + '">' + esc(f.etichetta) + ' (' + f.unita + ')</label><input id="m-' + f.id + '" inputmode="decimal" value="' + esc(bozza.misure[f.id] || "") + '"></div>';
      }).join("") + '</div>' +
      '<p class="sotto" id="volume"></p>' +
      '<label for="note-r">Note</label><input id="note-r" value="' + esc(bozza.note) + '" placeholder="Facoltative">' +
      '<p class="errore" id="errore" hidden></p>' +
      (bloccato ? "" : '<button class="tasto primario" id="salva">Salva ripartitore</button>' +
        (nuovo ? "" : '<button class="tasto leggero" id="elimina">Togli questo ripartitore</button>'));

    return {
      html: html,
      dopo: function () {
        const $ = function (id) { return document.getElementById(id); };
        function mostraVolume() {
          A.campiTermosifone.forEach(function (f) { bozza.misure[f.id] = $("m-" + f.id).value.replace(",", "."); });
          const v = volume(bozza);
          $("volume").textContent = v ? "Volume: " + v + " dm³ (litri)" : "";
        }
        mostraVolume();
        A.campiTermosifone.forEach(function (f) { $("m-" + f.id).oninput = mostraVolume; });
        function esitoCodice(t, letto) {
          const el = $("letto");
          el.className = "esito-codice";
          if (!t) { el.textContent = ""; return; }
          if (t.length < 8) { el.textContent = (8 - t.length) + (t.length === 7 ? " cifra" : " cifre") + " ancora"; return; }
          if (matricolaValida(t)) { el.classList.add("ok"); el.textContent = (letto ? "Letta: " : "Giusta: ") + t; }
          else { el.classList.add("no"); el.textContent = "Numero sbagliato: ricontrolla le 8 cifre"; }
        }
        esitoCodice(bozza.codice, !bozza.aMano);
        $("codice").oninput = function () {
          this.value = this.value.replace(/\D/g, "").slice(0, 8);
          bozza.aMano = true; esitoCodice(this.value, false); $("errore").hidden = true;
        };
        $("leggi").onclick = function () {
          apriLettore(function (testo) {
            $("codice").value = testo; bozza.aMano = false;
            esitoCodice(testo, true);
          });
        };
        $("foto").onchange = async function () {
          const file = this.files && this.files[0];
          if (!file) return;
          try {
            bozza.foto = await riduciFoto(file);
            $("anteprima").src = bozza.foto; $("anteprima").hidden = false;
          } catch (e) { mostraErrore("La foto non si legge, riprova."); }
        };
        function mostraErrore(t) { $("errore").hidden = false; $("errore").textContent = t; $("errore").scrollIntoView({ behavior: "smooth", block: "center" }); }
        const s = $("salva");
        if (s) s.onclick = function () {
          bozza.stanza = $("stanza").value.trim();
          bozza.codice = $("codice").value.trim();
          bozza.note = $("note-r").value.trim();
          mostraVolume();
          if (!bozza.codice) return mostraErrore("Manca la matricola del ripartitore.");
          if (!matricolaValida(bozza.codice)) return mostraErrore("La matricola non torna: sono 8 cifre e l'ultima fa da controllo. Ricontrolla il numero sotto il codice a barre.");
          let doppio = null;
          c.appartamenti.forEach(function (x) { x.ripartitori.forEach(function (y) { if (y.codice === bozza.codice && y.id !== bozza.id) doppio = x; }); });
          if (doppio) return mostraErrore("Questo codice è già nell'interno " + doppio.interno + ". Ricontrolla il ripartitore.");
          if (!bozza.foto) return mostraErrore("Manca la foto del termosifone.");
          const mancanti = A.campiTermosifone.filter(function (f) { return !(+bozza.misure[f.id] > 0); });
          if (mancanti.length) return mostraErrore("Mancano le misure: " + mancanti.map(function (f) { return f.etichetta.toLowerCase(); }).join(", ") + ".");
          if (nuovo) a.ripartitori.push(bozza);
          else a.ripartitori[a.ripartitori.indexOf(r)] = bozza;
          segnaDaInviare(a);
          salva();
          vai("#/app/" + c.id + "/" + a.id);
        };
        const el = $("elimina");
        if (el) el.onclick = function () {
          this.textContent = "Tocca ancora per togliere il ripartitore";
          this.onclick = function () { a.ripartitori.splice(a.ripartitori.indexOf(r), 1); segnaDaInviare(a); salva(); vai("#/app/" + c.id + "/" + a.id); };
        };
      }
    };
  }

  function schedaFirma(cid, aid) {
    const c = cantiere(cid), a = c && appartamento(c, aid);
    if (!a) return nonTrovato();
    const html =
      '<a class="indietro" href="#/app/' + c.id + '/' + a.id + '">‹ Interno ' + esc(a.interno) + '</a>' +
      '<h1>Manleva</h1>' +
      '<p class="sotto">' + esc(c.nome) + ' · ' + esc(etichettaApp(a)) + '</p>' +
      '<div class="scheda"><p><strong>' + a.ripartitori.length + ' ripartitori</strong></p>' +
      a.ripartitori.map(function (r) { return '<p class="sotto">' + esc(r.stanza || "Stanza ?") + ' · ' + esc(r.codice) + '</p>'; }).join("") +
      (a.statoPrevisto === "in parte" ? '<p class="avviso">Fatto in parte: ' + esc(a.motivo) + '</p>' : "") + '</div>' +
      A.manleva.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join("") +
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
          apriFirma("Firma di " + nome, function (img) {
            a.mailInquilino = mail;
            a.stato = a.statoPrevisto || "fatto";
            a.completatoIl = oggi();
            a.manleva = { nome: nome, quando: adesso(), firma: img, pdf: null };
            a.manleva.pdf = creaPdfManleva(c, a);
            segnaDaInviare(a);
            salva();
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
        '<a class="indietro" href="#/">‹ Inizio</a><h1>Ufficio</h1>' +
        '<a class="scheda" href="#/recuperi"><div class="riga"><strong>Da recuperare</strong><span class="stato ' + (recuperi ? "assente" : "") + '">' + recuperi + '</span></div><p class="sotto">Appartamenti assenti o fatti in parte, per zona.</p></a>' +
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
    let html =
      '<a class="indietro" href="#/ufficio">‹ Ufficio</a><h1>' + esc(c.nome) + '</h1>' +
      '<p class="sotto">' + esc(c.indirizzo) + ' · ' + esc(c.amministratore) + '</p>' +
      '<div class="scheda"><p class="sotto">' + passi.map(function (p) { return p === c.stato ? '<strong style="color:var(--accento)">' + esc(p) + '</strong>' : esc(p); }).join(" → ") + '</p></div>' +
      '<div class="scheda"><dl class="dati"><dt>Fatti</dt><dd>' + n.fatto + '</dd><dt>In parte</dt><dd>' + n["in parte"] + '</dd><dt>Assenti</dt><dd>' + n.assente + '</dd><dt>Da fare</dt><dd>' + n["da fare"] + '</dd><dt>Ripartitori</dt><dd>' + n.ripartitori + '</dd></dl></div>';
    if (c.stato === "chiuso dal tecnico") html += '<p>Controlla foto e dati, poi segna il cantiere come controllato.</p><button class="tasto primario" id="controllato">Segna come controllato</button>';
    if (c.stato === "controllato") html += '<a class="tasto primario" href="#/manda/' + c.id + '">Manda tutto</a>';
    if (c.stato === "mandato") html += '<p class="sotto">Mandato. Ora importa il file in Wondel.</p><a class="tasto" href="#/manda/' + c.id + '">Rivedi file e mail</a><button class="tasto primario" id="wondel">Segna come importato in Wondel</button>';
    if (["confermato", "in corso"].indexOf(c.stato) >= 0) html += '<p class="sotto">Il tecnico sta lavorando. «Manda tutto» si sblocca quando chiude il cantiere.</p>';
    html += '<a class="tasto leggero" href="#/cartello/' + c.id + '">Cartello per il condominio</a>';
    html += '<h2>Appartamenti</h2><ul class="lista">' + c.appartamenti.map(function (a) {
      return '<li><a href="#/app/' + c.id + '/' + a.id + '"><span class="grande">Int. ' + esc(a.interno) + '</span><span class="orario">Scala ' + esc(a.scala) + ' · ' + a.ripartitori.length + ' ripartitori</span><span class="stato ' + classeStato(a.stato) + '">' + esc(a.stato) + '</span></a></li>';
    }).join("") + '</ul>';
    return {
      html: html,
      dopo: function () {
        const k = document.getElementById("controllato");
        if (k) k.onclick = function () { c.stato = "controllato"; salva(); disegna(); };
        const w = document.getElementById("wondel");
        if (w) w.onclick = function () { c.stato = "in Wondel"; salva(); disegna(); };
      }
    };
  }

  function mailAmministratore(c) {
    const n = contaStati(c);
    const righe = c.appartamenti.map(function (a) {
      return '<tr><td style="padding:6px;border-bottom:1px solid #ddd">Scala ' + esc(a.scala) + ', int. ' + esc(a.interno) + '</td>' +
        '<td style="padding:6px;border-bottom:1px solid #ddd">' + esc(a.stato) + (a.motivo ? " (" + esc(a.motivo) + ")" : "") + '</td>' +
        '<td style="padding:6px;border-bottom:1px solid #ddd;text-align:right">' + a.ripartitori.length + '</td></tr>';
    }).join("");
    return '<div style="font-family:Helvetica,Arial,sans-serif;color:#111;padding:16px;max-width:600px">' +
      '<p style="color:#666;font-size:13px">Da: ' + esc(A.nome) + ' · A: ' + esc(c.mailAmministratore) + '</p>' +
      '<h2 style="margin:8px 0">Intervento concluso: ' + esc(c.nome) + '</h2>' +
      '<p>Gentile amministratore, le mandiamo il riepilogo dell\'intervento in ' + esc(c.indirizzo) + ' (' + c.date.map(dataBreve).join(", ") + ').</p>' +
      '<p><strong>' + n.ripartitori + ' ripartitori</strong> installati in <strong>' + (n.fatto + n["in parte"]) + ' appartamenti</strong> su ' + c.appartamenti.length + '. ' +
      (n.assente + n["in parte"] ? (n.assente + n["in parte"]) + ' appartamenti sono da recuperare: le scriveremo le nuove date.' : 'Nessun appartamento da recuperare.') + '</p>' +
      '<table style="width:100%;border-collapse:collapse;font-size:14px"><tr><th style="text-align:left;padding:6px">Appartamento</th><th style="text-align:left;padding:6px">Esito</th><th style="text-align:right;padding:6px">Ripartitori</th></tr>' + righe + '</table>' +
      '<p style="margin-top:16px">Ogni inquilino ha ricevuto la propria dichiarazione firmata.</p>' +
      '<p>Cordiali saluti,<br>' + esc(A.nome) + '</p></div>';
  }

  function fileWondel(c) {
    const righe = ["cantiere;indirizzo;scala;interno;stanza;codice_ripartitore;altezza_cm;larghezza_cm;profondita_cm;volume_dm3;data"];
    c.appartamenti.forEach(function (a) {
      a.ripartitori.forEach(function (r) {
        const m = r.misure || {};
        righe.push([c.nome, c.indirizzo, a.scala, a.interno, r.stanza, r.codice, m.altezza || "", m.larghezza || "", m.profondita || "", volume(r) || "", a.completatoIl || ""].join(";"));
      });
    });
    return righe.join("\n");
  }

  function listaEquo(c) {
    const out = [];
    c.appartamenti.forEach(function (a) {
      if (!a.ripartitori.length) return;
      out.push("Scala " + a.scala + " · Interno " + a.interno);
      a.ripartitori.forEach(function (r) { out.push("   " + (r.stanza || "?") + ": " + r.codice + "   (" + misureTesto(r) + ")"); });
    });
    return out.join("\n") || "(nessun ripartitore)";
  }

  function manda(cid) {
    const c = cantiere(cid);
    if (!c) return nonTrovato();
    const firmati = c.appartamenti.filter(function (a) { return a.manleva; });
    const html =
      '<a class="indietro" href="#/ufficio/' + c.id + '">‹ ' + esc(c.nome) + '</a><h1>Manda tutto</h1>' +
      '<p class="sotto">Ecco cosa parte. Nella demo non parte niente: è solo l\'anteprima.</p>' +
      '<h2>1 · Mail all\'amministratore</h2><iframe class="anteprima-mail" id="mail-amm" title="Anteprima della mail all\'amministratore"></iframe>' +
      '<h2>2 · Manleve agli inquilini (' + firmati.length + ')</h2>' +
      (firmati.length ? '<ul class="lista">' + firmati.map(function (a) {
        return '<li><a href="#" data-pdf="' + a.id + '"><span class="grande">Int. ' + esc(a.interno) + '</span><span class="orario">' + esc(a.manleva.nome) + '<br>' + esc(a.mailInquilino || "nessuna mail: da stampare") + '</span><span class="stato">PDF</span></a></li>';
      }).join("") + '</ul>' : '<p class="sotto">Nessuna manleva firmata.</p>') +
      '<h2>3 · File per Wondel</h2><p class="sotto">Formato provvisorio: da verificare con Modi Nuovi.</p><pre class="file">' + esc(fileWondel(c)) + '</pre>' +
      '<h2>4 · Lista per EQUO</h2><p class="sotto">Nell\'ordine degli appartamenti, per scrivere più in fretta in EQUO.</p><pre class="file">' + esc(listaEquo(c)) + '</pre>' +
      (c.stato === "controllato" ? '<button class="tasto primario" id="conferma-invio">Conferma: manda tutto</button>' : "");
    return {
      html: html,
      dopo: function () {
        document.getElementById("mail-amm").srcdoc = mailAmministratore(c);
        Array.prototype.forEach.call(document.querySelectorAll("[data-pdf]"), function (el) {
          el.onclick = function (e) { e.preventDefault(); const a = appartamento(c, el.getAttribute("data-pdf")); if (a.manleva.pdf) apriPdf(a.manleva.pdf); };
        });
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
        '<a class="indietro" href="#/ufficio">‹ Ufficio</a><h1>Da recuperare</h1>' +
        '<p class="sotto">Divisi per zona, così si fissa un giorno di recupero per zona.</p>' +
        (nomi.length ? nomi.map(function (z) {
          return '<h2>' + esc(z) + ' (' + zone[z].length + ')</h2><ul class="lista">' + zone[z].map(function (x) {
            return '<li><a href="#/app/' + x.c.id + '/' + x.a.id + '"><span class="grande">Int. ' + esc(x.a.interno) + '</span><span class="orario">' + esc(x.c.nome) + ' · scala ' + esc(x.a.scala) + '<br>' + esc(x.a.motivo) + '</span><span class="stato ' + classeStato(x.a.stato) + '">' + esc(x.a.stato) + '</span></a></li>';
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
        '<a class="indietro" href="#/ufficio/' + c.id + '">‹ ' + esc(c.nome) + '</a><h1>Cartello</h1>' +
        '<p class="sotto">Da stampare e appendere in condominio. Solo numeri di interno, mai i nomi. Il QR per cambiare orario arriva nella prossima versione.</p>' +
        '<div class="cartello"><h1>Intervento sui termosifoni</h1>' +
        '<p><strong>' + esc(c.nome) + '</strong>, ' + esc(c.indirizzo) + '</p>' +
        '<p>' + esc(A.nome) + ' passerà negli appartamenti per ' + esc(c.lavoro.toLowerCase()) + '. Ecco l\'orario previsto per ogni interno.</p>' +
        '<table><tr><th>Interno</th><th>Scala</th><th>Orario</th></tr>' + ordinati.map(function (a) {
          return '<tr><td>' + esc(a.interno) + '</td><td>' + esc(a.scala) + '</td><td>' + esc(a.orario) + '</td></tr>';
        }).join("") + '</table>' +
        '<p><strong>L\'orario non va bene?</strong> Chiamate ' + esc(A.telefonoInquilini) + '.</p></div>'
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
      case "rip": v = schedaRipartitore(p[1], p[2], p[3]); break;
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
    if (!S || S.versione !== 1) {
      S = window.datiDemo();
      S.cantieri.forEach(assegnaOrari);
      await salva();
    }
    ultimaPagina = location.hash;
    disegna();
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    }
  })();
})();
