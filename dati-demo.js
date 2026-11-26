/*
 * Dati finti per la demo. Indirizzi, amministratori e interni sono inventati.
 * Nessun dato vero di SEAR o degli inquilini.
 */
window.datiDemo = function () {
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
            stato: "da fare",          // da fare · fatto · assente · in parte
            motivo: "",
            ripartitori: [],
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
    versione: 1,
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
