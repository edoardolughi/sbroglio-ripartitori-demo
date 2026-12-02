/*
 * Dati finti per la demo. Indirizzi, amministratori e interni sono inventati.
 * Nessun dato vero di SEAR o degli inquilini.
 */
window.datiDemo = function () {
  // Cognomi inventati, come quelli che EQUO usa per chiamare l'unità immobiliare.
  const cognomi = ["Rossi", "Bianchi", "Verdi", "Neri", "Galli", "Conti", "Marini", "Greco", "Fabbri", "Ricci", "Moretti", "Costa"];
  function interni(scale, piani, perPiano) {
    const lista = [];
    let n = 1;
    scale.forEach(function (scala) {
      for (let p = 0; p < piani; p++) {
        for (let k = 0; k < perPiano; k++) {
          lista.push({
            id: "a" + n,
            scala: scala,
            piano: p,
            interno: String(n),
            nomeUnita: cognomi[(n - 1) % cognomi.length] + " (inventato)",
            stato: "da fare",          // da fare · fatto · assente · in parte
            motivo: "",
            contati: null,          // termosifoni contati dal tecnico all'ingresso
            termosifoni: [],
            chiestoInquilino: false, // «altri termosifoni in bagni, corridoio, cantina, soffitta?»
            notaConti: "",           // perché i conti non tornano, se non tornano
            manleva: null,
            mailInquilino: "",
            note: "",
            completatoIl: null,
            daInviare: false,
            orario: ""
          });
          n++;
        }
      }
    });
    return lista;
  }

  return {
    versione: 2,
    cantieri: [
      {
        id: "c1",
        nome: "Condominio Le Querce",
        indirizzo: "Via dei Tigli 12, Faenza",
        zona: "Faenza centro",
        amministratore: "Studio Rossi Amministrazioni (inventato)",
        mailAmministratore: "amministratore@esempio.it",
        richiedente: "Amministratore",
        tipo: "condominio intero",
        date: ["2026-11-27", "2026-11-30"],
        materiale: "Ripartitori radio: circa 60 · valvole termostatiche: da verificare sul posto · kit di fissaggio",
        lavoro: "Installazione dei ripartitori su tutti i termosifoni degli appartamenti",
        stato: "confermato",
        appartamenti: interni(["A", "B"], 3, 2)
      },
      {
        id: "c2",
        nome: "Residenza Il Mulino",
        indirizzo: "Via del Mulino 4, Forlì",
        zona: "Forlì",
        amministratore: "Amministrazioni Bianchi (inventato)",
        mailAmministratore: "condomini@esempio.it",
        richiedente: "Terzo responsabile",
        tipo: "condominio intero",
        date: ["2026-12-03"],
        materiale: "Ripartitori radio: circa 25",
        lavoro: "Sostituzione dei ripartitori vecchi",
        stato: "confermato",
        appartamenti: interni(["Unica"], 4, 2)
      }
    ],
    coda: [],
    simulaSenzaRete: false
  };
};

/*
 * Cantieri di esempio già avviati, per vedere l'app «a metà lavoro» senza rilevare tutto a mano.
 * Tutto inventato. Le matricole sono finte ma con la cifra di controllo giusta (EAN-8).
 */
window.datiEsempio = function (dati) {
  let seme = 4630000;
  function matricola() {
    const sette = String(seme++).padStart(7, "0");
    let somma = 0;
    for (let i = 0; i < 7; i++) somma += (+sette[i]) * (i % 2 === 0 ? 3 : 1);
    return sette + ((10 - somma % 10) % 10);
  }
  // Termosifoni tipici (misure prese dagli intervalli del condominio vero di prova).
  const modelli = {
    tubolare: { tipo: "acciaio-tubolare", h: "680", l: "552", p: "95", elementi: "12", passo: "46" },
    ghisa: { tipo: "ghisa-grandi", h: "880", l: "240", p: "140", elementi: "", passo: "" },
    salviette: { tipo: "scaldasalviette", h: "1200", l: "500", p: "40", elementi: "", passo: "" },
    piastra: { tipo: "acciaio-piastra", h: "600", l: "800", p: "100", elementi: "", passo: "" }
  };
  let n = 0;
  function termo(locale, quale, extra) {
    n++;
    return Object.assign({ id: "es" + n, locale: locale, marca: "", serie: "", modello: "", conSonda: false,
      matricola: matricola(), letturaMatricola: "letta", fotoId: "", mini: "", note: "", rilevatoIl: "esempio" }, modelli[quale], extra || {});
  }
  const oggi = new Date().toISOString().slice(0, 10);
  // Inizio e fine inventati: 22-34 minuti ad appartamento, per vedere il tempo medio in ufficio.
  let ora = Date.now() - 6 * 3600000;
  function tempi(minuti) { const t = { iniziatoIl: ora, finitoIl: ora + minuti * 60000 }; ora += (minuti + 5) * 60000; return t; }
  function firmata(a, nome) { a.manleva = { nome: nome + " (inventato)", quando: "esempio", firma: null, pdfId: null }; a.mailInquilino = "inquilino@esempio.it"; }

  // Cantiere 1: a metà lavoro.
  const c1 = dati.cantieri[0];
  c1.stato = "in corso";
  const [a1, a2, a3, a4] = c1.appartamenti;
  Object.assign(a1, tempi(31), { contati: 4, chiestoInquilino: true, stato: "fatto", completatoIl: oggi,
    termosifoni: [termo("Cucina", "tubolare"), termo("Soggiorno", "ghisa"), termo("Bagno", "salviette"), termo("Camera matrimoniale", "tubolare")] });
  firmata(a1, "Anna Rossi");
  Object.assign(a2, tempi(22), { contati: 3, chiestoInquilino: true, stato: "in parte", completatoIl: oggi, motivo: "Stanza chiusa a chiave: camera dei ragazzi",
    notaConti: "Camera chiusa a chiave, si torna al recupero", termosifoni: [termo("Cucina", "piastra"), termo("Bagno", "salviette", { letturaMatricola: "a mano" })] });
  firmata(a2, "Luca Bianchi");
  Object.assign(a3, { stato: "assente", completatoIl: oggi, motivo: "Non c'era nessuno", assenza: { quando: "esempio", posizione: null } });
  Object.assign(a4, { contati: 4, termosifoni: [termo("Ingresso", "ghisa"), termo("Cucina", "tubolare", { conSonda: true, note: "Termosifone in nicchia" })] });

  // Cantiere 3: chiuso dal tecnico, pronto per «Segna come controllato» e «Manda tutto».
  const c3 = JSON.parse(JSON.stringify(dati.cantieri[1]));
  Object.assign(c3, { id: "c3", nome: "Condominio Il Gelso (esempio)", indirizzo: "Via dei Gelsi 8, Imola", zona: "Imola",
    date: [oggi], stato: "chiuso dal tecnico", materiale: "Ripartitori radio: 14" });
  c3.appartamenti = c3.appartamenti.slice(0, 4);
  c3.appartamenti.forEach(function (a, i) {
    a.id = "g" + (i + 1);
    if (i === 3) { Object.assign(a, { stato: "assente", completatoIl: oggi, motivo: "Rifiuta l'intervento", assenza: { quando: "esempio", posizione: null } }); return; }
    Object.assign(a, tempi([27, 34, 25][i]), { contati: 4, chiestoInquilino: true, stato: "fatto", completatoIl: oggi,
      termosifoni: [termo("Cucina", "tubolare"), termo("Soggiorno", "tubolare"), termo("Bagno", "salviette"), termo("Camera matrimoniale", "piastra")] });
    firmata(a, ["Paola Neri", "Giorgio Galli", "Sara Conti"][i]);
  });
  dati.cantieri.push(c3);
  return dati;
};
