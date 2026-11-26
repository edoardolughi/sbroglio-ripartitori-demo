/*
 * Impostazioni dell'azienda che usa l'app.
 * Il prodotto è Sbroglio: per darlo a un'altra azienda si cambia solo questo file.
 * I campi segnati «DA VERIFICARE» dipendono dalle risposte di SEAR (cantiere con Matilde, 27/11/2026).
 */
window.AZIENDA = {
  nome: "SEAR Servizi Tecnici",
  sigla: "SEAR",
  telefonoInquilini: "numero di SEAR (da inserire)",

  // Motivi di assenza proposti al tecnico.
  motiviAssenza: [
    "Non c'era nessuno",
    "Stanza chiusa",
    "In ristrutturazione",
    "Rifiuta l'intervento",
    "Altro"
  ],

  // Dati del termosifone chiesti per ogni ripartitore.
  // DA VERIFICARE con Matilde: EQUO vuole queste tre misure, o tipo e numero di elementi?
  campiTermosifone: [
    { id: "altezza", etichetta: "Altezza", unita: "cm" },
    { id: "larghezza", etichetta: "Larghezza", unita: "cm" },
    { id: "profondita", etichetta: "Profondità", unita: "cm" }
  ],
  calcolaVolume: true,

  // Tempo previsto per appartamento, per gli orari sul cartello. DA VERIFICARE (cantiere del 27/11).
  minutiPerAppartamento: 30,
  inizioGiornata: "08:30",

  // Testo provvisorio: modello generico da far verificare a chi segue la privacy di SEAR.
  manleva: [
    "L'inquilino dichiara che il tecnico ha eseguito nell'appartamento l'installazione o la sostituzione dei ripartitori indicati sopra.",
    "L'inquilino dichiara di aver verificato lo stato dei locali e dei termosifoni a fine intervento e di non aver riscontrato danni, salvo quanto scritto nelle note.",
    "L'inquilino acconsente alla foto dei soli termosifoni su cui si è lavorato, usata per documentare l'intervento. Non vengono fotografate persone, documenti o altri ambienti.",
    "TESTO PROVVISORIO DELLA DEMO: da sostituire con il testo verificato da SEAR."
  ]
};
