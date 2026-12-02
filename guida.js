/*
 * Guida per i tecnici, dentro l'app: sempre consultabile, anche senza rete (il video no).
 * Regola: ogni passo dice DOVE toccare e COSA è scritto sul tasto, tra «», esattamente come nell'app.
 * Si cambia qui, senza toccare app.js. Se cambia un tasto nell'app, va cambiato anche qui.
 */
window.GUIDA = [
  {
    titolo: "Prima di partire",
    passi: [
      "Apri l'app dall'icona sulla schermata Home. La prima volta: in Chrome, menu ⋮ in alto a destra → «Aggiungi a schermata Home».",
      "Tocca «Sono il tecnico». La prima volta l'app chiede «Come ti chiami?»: scrivi nome e cognome e tocca «Avanti».",
      "Il telefono te l'ha passato un collega? In cima a «I tuoi cantieri» c'è scritto il suo nome: tocca «Non sei… ? Scrivi il tuo nome» e scrivi il tuo.",
      "Ricevere il cantiere: l'ufficio ti manda un file .zip su WhatsApp. Salvalo sul telefono (su iPhone: tieni premuto il file → «Salva su File»). Poi nell'app, in fondo a «I tuoi cantieri», tocca «Ricevi un cantiere o un rilievo» → «Scegli la copia» → scegli il file.",
      "Porta ripartitori, dima, metro e telefono carico."
    ]
  },
  {
    titolo: "Arrivato al condominio",
    passi: [
      "Tocca il cantiere, poi «Inizia il cantiere» (il tasto pieno).",
      "Per la strada: «Dettagli del lavoro e strada» → «Portami lì» apre Google Maps.",
      "Gli appartamenti sono divisi per scala. Quello da fare dopo ha la scritta «prossimo»."
    ]
  },
  {
    titolo: "In ogni appartamento",
    video: { file: "guida/rilevare-un-termosifone.mp4", copertina: "guida/rilevare-un-termosifone.jpg", titolo: "Rilevare un termosifone (43 secondi, senza audio)" },
    passi: [
      "Tocca l'interno. Prima di tutto conta i termosifoni della casa, anche bagni, corridoio, cantina e soffitta. Metti il numero con − e + e tocca «Inizia il rilievo».",
      "Tocca «+ Rileva il termosifone 1» e fai i sei passi in ordine: stanza, tipo, misure, montaggio, matricola, foto. Poi tocca «Salva il termosifone».",
      "Misure in millimetri: 68 cm si scrive 680. Se scrivi in centimetri, l'app te lo dice.",
      "Montaggio: l'app ti dà due numeri. «Sulla dima» è il numero da cercare sulla dima; «Dal bordo alto» sono i millimetri dal bordo alto del termosifone.",
      "Matricola: tocca «Leggi» e tieni il telefono di fronte al codice a barre, a una spanna. Se è buio, «Accendi la torcia». Se non legge, tocca «Scrivo a mano» e scrivi le 8 cifre stampate sotto il codice. Verde = giusta; rosso = ricontrolla.",
      "Foto: tocca «Fai la foto». Tutto il termosifone, di fronte, con la dima appoggiata. Niente persone, documenti o altre stanze.",
      "Termosifone in nicchia, sotto un mobile o termoconvettore: spunta la casella «ripartitore con sonda».",
      "Salvato un termosifone, il conto in alto sale («1 di 4», «2 di 4»…) e il tasto diventa «+ Rileva il termosifone 2».",
      "Se il cantiere arriva da EQUO, i termosifoni sono già scritti con la scritta «Da EQUO: da controllare»: aprili uno per uno, controlla e tocca «Salva il termosifone»."
    ]
  },
  {
    titolo: "Fine appartamento",
    passi: [
      "Quando hai rilevato tutti i termosifoni contati, sotto compare «Fine appartamento». Se ti sei fermato prima, tocca «Ho finito prima: chiudi l'appartamento».",
      "I conti non tornano (es. 3 di 4)? Scrivi il perché nella riga «Perché i conti non tornano?».",
      "Chiedi all'inquilino se ci sono altri termosifoni, poi spunta la casella «Ho chiesto all'inquilino».",
      "Tutto fatto: «Fatto: fai firmare la manleva» → scrivi nome e mail di chi firma → «Firma» → l'inquilino firma col dito → «Conferma la firma».",
      "Sei entrato ma qualcosa resta da fare (stanza chiusa a chiave, mobile davanti, manca il materiale): «Fatto in parte» → tocca il motivo → poi la firma come sopra.",
      "Non riesci a entrare: «Assente» → tocca il motivo. Fatto: l'appartamento diventa «assente» in rosso e l'app prepara da sola il verbale di passaggio con ora e posizione.",
      "L'inquilino arriva dopo che l'hai segnato assente: apri l'interno e tocca «L'inquilino è arrivato: riapri»."
    ]
  },
  {
    titolo: "Fine giornata",
    passi: [
      "Apri il cantiere. In basso, nella parte «Rilievo», tocca «Prepara la copia», aspetta qualche secondo, poi «Manda la copia» e mandala all'ufficio su WhatsApp.",
      "Fallo tutte le sere: finché non c'è il collegamento al server, i dati esistono solo sul tuo telefono.",
      "Un appartamento che non c'è nell'elenco: nella scheda del cantiere tocca «+ Appartamento non in elenco», scrivi scala, piano e interno e tocca «Aggiungi e apri»."
    ]
  },
  {
    titolo: "Fine cantiere",
    passi: [
      "«Chiudi il cantiere» si sblocca quando ogni appartamento ha un esito: fatto, in parte o assente.",
      "Prima di chiudere, manda l'ultima copia all'ufficio (vedi «Fine giornata»)."
    ]
  },
  {
    titolo: "Se qualcosa non va",
    passi: [
      "Hai contato male i termosifoni: nella scheda dell'appartamento, accanto al conto (es. «2 di 4»), tocca «Cambia» e rimetti il numero giusto con − e +.",
      "Hai sbagliato un termosifone: toccalo nell'elenco, correggi e tocca «Salva il termosifone». Per toglierlo: «Togli questo termosifone», poi toccalo una seconda volta per confermare.",
      "Dopo la firma un appartamento non si cambia più: se serve, scrivilo nelle «Note» e avvisa l'ufficio.",
      "La fotocamera non si apre: impostazioni del telefono → app (o Chrome) → Autorizzazioni → Fotocamera → «Consenti». Intanto scrivi la matricola a mano.",
      "Niente rete: si lavora lo stesso. Il tondino in alto a destra dice quante cose sono «da inviare».",
      "Hai il telefono di un collega: in «I tuoi cantieri» tocca «Non sei… ? Scrivi il tuo nome»."
    ]
  }
];
