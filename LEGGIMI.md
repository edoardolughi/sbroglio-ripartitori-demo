# Sbroglio · app dei ripartitori (demo)

Demo del 26/11/2026 per Ric, Edo e Nick. Dati inventati: nessun dato vero di SEAR o degli inquilini. Niente viene mandato davvero.

## Cosa c'è
- **Tecnico:** cantieri, scheda del cantiere (indirizzo, materiale, giorni, avanzamento), appartamenti con orario, ripartitore con codice a barre letto dalla fotocamera o scritto a mano due volte, foto ridotta, misure e volume, assenti con motivo e posizione, fatto in parte, manleva firmata col dito e PDF.
- **Senza rete:** tutto resta sul telefono; il segnale in alto mostra «da inviare» o «Tutto inviato». Toccandolo si prova il lavoro senza rete. L'invio è simulato.
- **Ufficio:** stati del cantiere, «Segna come controllato», «Manda tutto» con anteprima della mail all'amministratore, PDF delle manleve, file per Wondel e lista per EQUO, appartamenti da recuperare per zona, cartello con gli orari.

## Da sistemare dopo il cantiere con Matilde (27/11)
Campi del termosifone per EQUO, tempo per appartamento, formato del file Wondel, testo vero della manleva, QR sul cartello. Si cambiano in `azienda.js`.

## File
- `azienda.js`: impostazioni dell'azienda (si cambia questo per un'altra azienda)
- `dati-demo.js`: dati finti
- `app.js`: l'app
- `sw.js`: lavoro senza rete. **A ogni pubblicazione** cambiare `VERSIONE` qui e `?v=` in `index.html`.
