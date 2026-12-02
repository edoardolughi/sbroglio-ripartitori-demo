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

**Per provarla:** dalla home, «Carica cantieri di esempio già avviati» crea un cantiere a metà (fatto, in parte, assente, in corso) e uno chiuso dal tecnico, pronto per l'ufficio. «Ricomincia la demo da capo» cancella tutto. Nell'app vera per SEAR al loro posto ci sarà la guida per i tecnici.

**Senza rete:** stato, foto e PDF restano sul telefono (IndexedDB). Le librerie sono dentro l'app (`lib/`), quindi lettore e PDF funzionano anche al primo avvio in cantina. Il segnale in alto simula il lavoro senza rete.

## Da verificare con SEAR (segnato «DA VERIFICARE» in `azienda.js`)
- Nomi esatti dei 15 tipi UNI 10200 di EQUO (per ora c'è un solo nome copiato da EQUO).
- Montaggio: ¼ dell'altezza **dal bordo alto**? Centro o bordo del ripartitore?
- Codici della colonna «SCHEDA» di EQUO.
- EQUO può **importare** un rilievo da Excel/CSV? (strada sicura invece di scrivere nel file `.se`)
- Testo vero della manleva, tempo per appartamento, QR sul cartello.

## File
- `regole.js`: le regole del rilievo (matricola, misure, montaggio, foglio per EQUO). Funzioni pure, provate dai test.
- `test/regole.test.js`: prove automatiche. **Prima di ogni pubblicazione:** `npm test` (oppure `node --test`): devono passare tutte.
- `azienda.js`: impostazioni dell'azienda (per un'altra azienda si cambia solo questo).
- `dati-demo.js`: dati finti.
- `app.js`: le schermate.
- `lib/`: ZXing 0.20.0 (codici a barre) e jsPDF 2.5.1, copie dei file ufficiali.
- `sw.js`: lavoro senza rete. **A ogni pubblicazione** cambiare `VERSIONE` qui e `?v=` in `index.html`.

## Prossime tappe
2. Prova su un telefono Android vero (lettore, foto, senza rete, Condividi).
3. Dima: misura dalla foto, con la precisione misurata su termosifoni veri.
4. Dentro EQUO: importazione, oppure il PC di SEAR che compila EQUO.
