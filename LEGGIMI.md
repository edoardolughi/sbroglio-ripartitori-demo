# Sbroglio · app dei ripartitori (demo)

Demo per Ric, Edo e Nick. Dati inventati: nessun dato vero di SEAR o degli inquilini. Niente viene mandato davvero.
Pensata per i telefoni **Android** dei tecnici SEAR (funziona anche su iPhone). Si installa dal browser come app (PWA).

## Tappa 1 · rilievo dei termosifoni (02/12/2026)
L'app raccoglie quello che oggi la Pina scrive a mano in EQUO, nello stesso formato.

**Tecnico, per ogni appartamento:**
1. **Conteggio all'ingresso:** quanti termosifoni ci sono in casa (bagni, corridoio, cantina, soffitta compresi).
2. **Un termosifone alla volta:** stanza (tasti), tipo, misure in **millimetri** (H, L, P), elementi e passo (stima della larghezza), **punto di montaggio** a ¼ dell'altezza con il numero da cercare sulla dima a T, ripartitore con sonda sì/no, **matricola** (codice a barre EAN-8 o 8 cifre a mano, con cifra di controllo e controllo dei doppioni), **foto** obbligatoria, note.
3. **Fine appartamento:** i conti devono tornare (contati = rilevati) o serve una nota; domanda all'inquilino sugli altri termosifoni; manleva firmata col dito e PDF.

**Uscite:**
- **Foglio per EQUO** (`…-ripartitori-per-EQUO.xml`): stesse 17 colonne dell'esportazione di EQUO, si apre con Excel. Potenza e scheda di montaggio restano vuote: le calcola EQUO.
- **Tutto il rilievo** (`…-rilievo.json`): il cantiere completo, per il PC di SEAR.
- Sul telefono si aprono con il menu Condividi (mail, WhatsApp, Drive); dove non c'è, si scaricano.

**Ufficio:** stati del cantiere, scheda dell'appartamento in sola lettura (conti, termosifoni con foto, assenza con posizione, manleva), «Manda tutto» con anteprima del foglio EQUO, mail all'amministratore e PDF delle manleve, appartamenti da recuperare per zona, cartello con gli orari da stampare o salvare in PDF.

**Nuovo cantiere (ufficio):** tre strade per l'elenco degli appartamenti: generato (scale × piani × interni per piano), incollato dall'Excel dell'amministratore, oppure il **foglio «Ripartitori» esportato da EQUO** (.xml) se il condominio è già in EQUO: appartamenti, termosifoni, misure e matricole arrivano pronti e il tecnico li controlla. In cantiere il tecnico può aggiungere un appartamento non in elenco.

**Assenti:** verbale di passaggio in PDF (data, ora, motivo, posizione del telefono con la precisione), nella cartella per l'amministratore; l'ora del passaggio è anche nella mail.

**File su iPhone:** PDF e foto si aprono con link già pronti e con «Condividi o stampa» (menu del telefono: anteprima, Salva su File, Stampa). Il cartello è un PDF, perché la stampa del browser non funziona nelle app installate su iPhone.

**Più tecnici e copie di sicurezza:** «Prepara la copia» crea un .zip con tutto il cantiere (dati, foto, manleve, verbali, foglio EQUO, Excel). L'ufficio la manda ai tecnici per dare il cantiere; i tecnici la rimandano a fine giornata; «Ricevi un cantiere o un rilievo» la importa e unisce appartamento per appartamento (vince la modifica più recente). Funziona senza server.

**Altro:** nome del tecnico sul telefono (va su manleva, verbale, rilievo); tempi veri per appartamento e tempo medio in ufficio; Excel di riepilogo per l'amministratore; **guida per i tecnici** con un video pilota (`guida/`, rifatto con `strumenti/video-guida.swift` e la scaletta in `strumenti/video-guida/`).

**Aspetto (Bagnolino, 02/12/2026):** tema chiaro (al sole il nero fa da specchio), un solo tasto pieno per schermata, tasti per i guanti (64/56/48 px), stati con icona + parola + colore. Lettore e firma restano scuri.

**Aspetto dell'azienda (02/12/2026):** di base l'app ha logo e blu di SEAR (dal loro sito, sear-sas.it) e il carattere Open Sans; il logo va anche su cartello, manleva e verbale. Dalla home si torna all'aspetto Sbroglio. Per un'altra azienda si cambia `tema` in `azienda.js` e il file in `marchio/`.

**Per provarla:** dalla home, «Prova con lavori già a metà» crea un cantiere a metà (fatto, in parte, assente, in corso) e uno chiuso dal tecnico, pronto per l'ufficio. «Ricomincia la demo da capo» cancella tutto. Nell'app vera per SEAR al loro posto ci sarà la guida per i tecnici.

**Senza rete:** stato, foto e PDF restano sul telefono (IndexedDB). Le librerie sono dentro l'app (`lib/`), quindi lettore e PDF funzionano anche al primo avvio in cantina. Il segnale in alto simula il lavoro senza rete.

## ⚠ Cosa la demo NON fa ancora (da dire sempre a chi la prova)
| Cosa | Oggi | Cosa serve |
|---|---|---|
| Invio dei dati | **Simulato**: tutto resta sul telefono, il segnale «Tutto inviato» è finto | Server che riceve il rilievo (tappa 4: piattaforma di Ric o PC di SEAR) |
| Tecnico e ufficio | Stanno **sullo stesso telefono**: l'ufficio non vede gli aggiornamenti del tecnico | Lo stesso server |
| Foto, manleve, verbali | Esistono **solo su quel telefono**: se si cancellano i dati del browser o si disinstalla l'app, si perdono | Invio automatico al server |
| Accessi | Nessun nome utente: non si sa quale tecnico ha fatto cosa | Accessi personali (tecnico, ufficio) |
| Mail | «Manda tutto» è un'anteprima, non parte niente | Invio dal server, con un umano che conferma |
| EQUO | Il foglio esce nel formato di EQUO, ma **non entra in EQUO da solo** | Risposta di Matilde: EQUO importa da Excel? |
| Wondel | Non collegato (solo lo stato «in Wondel») | Video di Matilde sul giro di Wondel |
| Testi | Manleva **provvisoria**, tipi di termosifone in parte provvisori | Testo verificato da SEAR; nomi dei 15 tipi da EQUO |
| Telefoni | Provata su iPhone e nel browser del Mac, **mai su Android**; con i guanti mai provata | Prova su un Android vero, con i guanti di SEAR |
| Più telefoni | Si passano le copie a mano (.zip); se due tecnici toccano lo stesso appartamento vince l'ultima modifica, senza avviso di conflitto | Server con sincronizzazione |
| Video della guida | Si vede solo con la rete (pesa 5,7 MB, non è salvato sul telefono) | Decidere se salvarlo per l'uso senza rete |
| Logo di SEAR | Preso dal sito sear-sas.it (agenzia di rappresentanza); ❓ è lo stesso di SEAR Servizi Tecnici? Il deposito è pubblico: il logo si vede | Conferma e ok di SEAR, logo vettoriale |
| Privacy | Dati inventati; nessuna informativa | Titolare e responsabile del trattamento, informativa, accettazione nella manleva |

## Da verificare con SEAR (segnato «DA VERIFICARE» in `azienda.js`)
- Nomi esatti dei 15 tipi UNI 10200 di EQUO (per ora c'è un solo nome copiato da EQUO).
- Montaggio: ¼ dell'altezza **dal bordo alto**? Centro o bordo del ripartitore?
- Codici della colonna «SCHEDA» di EQUO.
- EQUO può **importare** un rilievo da Excel/CSV? (strada sicura invece di scrivere nel file `.se`)
- Testo vero della manleva, tempo per appartamento, QR sul cartello.

## File
- `regole.js`: le regole del rilievo (matricola, misure, montaggio, foglio per EQUO). Funzioni pure, provate dai test.
- `test/regole.test.js`: prove automatiche delle regole (`npm test`).
- `test/collaudo.mjs`: **collaudo di tutta l'app nel motore di Safari (WebKit) alla misura di un iPhone**, 26 passi che toccano i tasti veri come un tecnico (`npm run collaudo`). La prima volta: `npm install` e `PLAYWRIGHT_BROWSERS_PATH=0 npx playwright install webkit` (se l'installazione si blocca nello scompattare, si scompatta a mano lo zip scaricato in `node_modules/playwright-core/.local-browsers/webkit-<numero>/`). **Prima di ogni pubblicazione devono passare `npm test` e `npm run collaudo`.** Se un passo fallisce, la schermata è in `test-risultati/`.
- `azienda.js`: impostazioni dell'azienda (per un'altra azienda si cambia solo questo).
- `dati-demo.js`: dati finti.
- `app.js`: le schermate.
- `lib/`: ZXing 0.20.0 (codici a barre), jsPDF 2.5.1 (PDF), JSZip 3.10.1 (copie .zip), copie dei file ufficiali. Versioni controllate da Gulliver (`_SISTEMA/librerie-progetti.md` di Sugobot).
- `guida.js`: testi della guida per i tecnici; `guida/`: video.
- `sw.js`: lavoro senza rete. **A ogni pubblicazione** cambiare `VERSIONE` qui e `?v=` in `index.html`.

## Prossime tappe
2. Prova su un telefono Android vero (lettore, foto, senza rete, Condividi).
3. Dima: misura dalla foto, con la precisione misurata su termosifoni veri.
4. Dentro EQUO: importazione, oppure il PC di SEAR che compila EQUO.
