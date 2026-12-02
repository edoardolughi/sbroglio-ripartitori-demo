/*
 * Impostazioni dell'azienda che usa l'app.
 * Il prodotto è Sbroglio: per darlo a un'altra azienda si cambia solo questo file.
 * «DA VERIFICARE» = dato non ancora confermato da SEAR. Fonti: schede di Ric e Dada del 27/11/2026 (Drive SEAR › 02 Incontri).
 */
window.AZIENDA = {
  nome: "SEAR Servizi Tecnici",
  sigla: "SEAR",
  telefonoInquilini: "0542 670588",

  // Aspetto per questa azienda (Edo, 02/12/2026): logo e blu presi dal sito di SEAR (sear-sas.it),
  // carattere Open Sans come il loro sito. Nella demo si può tornare all'aspetto Sbroglio dalla home.
  tema: {
    nome: "sear",
    logo: "marchio/sear-logo.png",
    logoAlt: "SEAR · Sostenibile Ecologico Ambiente Risparmio",
    logoProporzione: 491 / 229
  },   // numero per gli inquilini, sul cartello (dato da Edo il 02/12/2026)

  // «Assente»: il tecnico non riesce a entrare in casa. Tutto l'appartamento va recuperato.
  motiviAssenza: [
    "Non c'era nessuno",
    "Rifiuta l'intervento",
    "Casa in ristrutturazione",
    "Altro"
  ],

  // «Fatto in parte»: il tecnico è entrato, ma uno o più termosifoni restano da fare.
  motiviInParte: [
    "Stanza chiusa a chiave",
    "Termosifone non raggiungibile (mobile, nicchia, copritermosifone)",
    "L'inquilino non vuole in una stanza",
    "Manca il materiale",
    "Termosifone o valvola da sistemare prima",
    "Altro"
  ],

  // Stanze più frequenti nel condominio vero di prova (127 termosifoni), in ordine di frequenza.
  locali: ["Bagno", "Cucina", "Camera matrimoniale", "Soggiorno", "Cameretta", "Ingresso", "Corridoio", "Studio"],

  // Tipi di termosifone. EQUO usa la tabella UNI 10200:2018 con 15 tipi, oppure il suo archivio di 23.594 modelli.
  // DA VERIFICARE con Matilde: i nomi esatti dei 15 tipi come li scrive EQUO. Qui ci sono le famiglie
  // citate nella scheda di Dada e i tipi trovati nel condominio di prova; l'unico nome copiato da EQUO è il primo.
  tipiTermosifone: [
    { id: "ghisa-grandi", etichetta: "Ghisa, Colonne grandi, sezione > 30 x 30 mm, mozzo 60 (5)" },
    { id: "ghisa-piccole", etichetta: "Ghisa, colonne piccole" },
    { id: "ghisa-acciaio", etichetta: "Ghisa-acciaio" },
    { id: "piastra-ghisa", etichetta: "Piastra di ghisa" },
    { id: "alluminio-molto", etichetta: "Alluminio molto alettato" },
    { id: "alluminio-medio", etichetta: "Alluminio mediamente alettato" },
    { id: "alluminio-poco", etichetta: "Alluminio poco alettato" },
    { id: "acciaio-tubolare", etichetta: "Acciaio tubolare" },
    { id: "acciaio-piastra", etichetta: "Acciaio a piastra" },
    { id: "acciaio-alettato", etichetta: "Acciaio con alettatura" },
    { id: "scaldasalviette", etichetta: "Scaldasalviette" },
    { id: "termoconvettore", etichetta: "Termoconvettore" },
    { id: "tubi-nudi", etichetta: "Tubi nudi" },
    { id: "catalogo", etichetta: "Modello preciso (marca, serie, modello)" }
  ],

  // Misure fuori da questi limiti danno un avviso (mai un blocco). Nel condominio di prova:
  // altezza 392–2002 mm, larghezza fino a 955 mm, profondità fino a 189 mm.
  limiti: {
    h: { min: 300, max: 2100 },
    l: { min: 150, max: 2500 },
    p: { min: 20, max: 250 }
  },

  // Montaggio: EQUO scrive «25% H», cioè un quarto dell'altezza (verificato su 127 termosifoni su 127).
  // DA VERIFICARE con Matilde: si misura dal bordo alto? è il centro del ripartitore o il suo bordo?
  montaggio: { frazioneAltezza: 0.25, da: "dal bordo alto" },

  // Nella demo si vedono le regole ancora da confermare con SEAR; nella versione per i tecnici: false.
  mostraDaVerificare: true,

  // Dima a T (prototipo di Ric): sullo stelo i numeri sono l'altezza del termosifone in cm.
  dima: { min: 30, max: 120 },

  // Ripartitori Perry. Con sonda: termosifoni in nicchia o sotto un mobile, termoconvettori.
  modelliRipartitore: { normale: "GIUSTO-100N2", conSonda: "GIUSTO-100N2E" },

  // La foto del termosifone è la prova del rilievo e servirà alla misura con la dima.
  fotoObbligatoria: true,

  // Tempo previsto per appartamento, per gli orari sul cartello. DA VERIFICARE.
  minutiPerAppartamento: 30,
  inizioGiornata: "08:30",

  // Testo provvisorio: modello generico da far verificare a chi segue la privacy di SEAR.
  manleva: [
    "L'inquilino dichiara che il tecnico ha eseguito nell'appartamento l'installazione dei ripartitori sui termosifoni indicati sopra.",
    "L'inquilino dichiara di aver verificato lo stato dei locali e dei termosifoni a fine intervento e di non aver riscontrato danni, salvo quanto scritto nelle note.",
    "L'inquilino acconsente alla foto dei soli termosifoni su cui si è lavorato, usata per documentare l'intervento. Non vengono fotografate persone, documenti o altri ambienti.",
    "TESTO PROVVISORIO DELLA DEMO: da sostituire con il testo verificato da SEAR."
  ]
};
