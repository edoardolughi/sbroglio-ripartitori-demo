/*
 * Guida per i tecnici, dentro l'app: sempre consultabile, anche senza rete.
 * Testi brevi, un passo per riga, nelle parole del cantiere. Ogni sezione può avere un video (cartella guida/).
 * Si cambia qui, senza toccare app.js.
 */
window.GUIDA = [
  {
    titolo: "Prima di partire",
    passi: [
      "Apri l'app dall'icona sulla schermata Home (la prima volta: in Chrome, menu ⋮ → «Aggiungi a schermata Home»).",
      "Scrivi il tuo nome: va su manleve e verbali. Si chiede una volta sola.",
      "Ricevi il cantiere: l'ufficio ti manda un file (.zip) su WhatsApp o per mail. Tocca «Ricevi un cantiere o un rilievo» e sceglilo.",
      "Controlla di avere ripartitori, dima, metro e telefono carico."
    ]
  },
  {
    titolo: "Arrivato al condominio",
    passi: [
      "Apri il cantiere e tocca «Inizia il cantiere».",
      "«Portami lì» apre Google Maps sull'indirizzo.",
      "Gli appartamenti sono divisi per scala, con l'orario scritto sul cartello in bacheca."
    ]
  },
  {
    titolo: "In ogni appartamento",
    video: { file: "guida/rilevare-un-termosifone.mp4", titolo: "Rilevare un termosifone (45 secondi)" },
    passi: [
      "Prima di toccare qualcosa, conta i termosifoni: anche bagni, corridoio, cantina e soffitta. Scrivi il numero e tocca «Inizia il rilievo».",
      "Un termosifone alla volta, nell'ordine dei sei passi: stanza, tipo, misure, montaggio, matricola, foto.",
      "Le misure sono in millimetri: 68 cm si scrive 680. Se scrivi in centimetri, l'app te lo dice.",
      "Montaggio: l'app ti dice a quanti millimetri dal bordo alto e quale numero cercare sulla dima.",
      "Matricola: tocca «Leggi» e tieni il telefono di fronte al codice a barre, a una spanna. Se è buio, accendi la torcia. Se non legge, scrivi le 8 cifre: se l'app la segna in rosso, ricontrolla.",
      "Foto: tutto il termosifone, di fronte, con la dima appoggiata. Niente persone, documenti o altre stanze.",
      "Termosifone in nicchia, sotto un mobile o termoconvettore: spunta «ripartitore con sonda».",
      "Se il condominio arriva da EQUO, i termosifoni sono già scritti: aprili uno per uno, controlla e salva."
    ]
  },
  {
    titolo: "Fine appartamento",
    passi: [
      "I conti devono tornare: contati = rilevati. Se non tornano (stanza chiusa, termosifone tolto) scrivi perché.",
      "Chiedi all'inquilino se ci sono altri termosifoni, poi spunta la casella.",
      "«Fatto: fai firmare la manleva»: nome di chi firma, mail se vuole il PDF, firma col dito.",
      "«Fatto in parte»: sei entrato ma qualcosa resta da fare (stanza chiusa a chiave, mobile, materiale). Scegli il motivo: l'appartamento va nei recuperi.",
      "«Assente»: non riesci a entrare. Scegli il motivo: l'app salva ora e posizione e prepara da sola il verbale di passaggio."
    ]
  },
  {
    titolo: "Fine giornata",
    passi: [
      "Nella scheda del cantiere tocca «Prepara la copia», poi «Manda la copia» e mandala all'ufficio.",
      "Finché non c'è il collegamento al server, i dati esistono solo sul tuo telefono: la copia è la tua assicurazione.",
      "Appartamento che non c'è nell'elenco? «+ Appartamento non in elenco», con scala, piano e interno."
    ]
  },
  {
    titolo: "Fine cantiere",
    passi: [
      "«Chiudi il cantiere» si sblocca quando ogni appartamento ha un esito (fatto, in parte o assente).",
      "Manda l'ultima copia all'ufficio: da lì partono foglio per EQUO, mail all'amministratore, manleve e verbali."
    ]
  },
  {
    titolo: "Se qualcosa non va",
    passi: [
      "La fotocamera non si apre: impostazioni del telefono → app Chrome (o l'app) → Autorizzazioni → Fotocamera → Consenti.",
      "Niente rete: si lavora lo stesso, tutto resta sul telefono. Il segnale in alto dice cosa è ancora da inviare.",
      "Hai sbagliato un termosifone: aprilo, correggi, salva. Prima della firma si può cambiare tutto.",
      "Hai contato male: «Ho contato male: cambia il numero»."
    ]
  }
];
