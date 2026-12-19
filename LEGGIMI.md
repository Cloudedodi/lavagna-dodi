# Lavagna ordini Dodi

App della lavagna degli ordini di Pizza da Dodi Burger (Cerredolo di Toano).
Questa cartella contiene l'app già costruita, pubblicata con GitHub Pages.
I sorgenti e le prove sono nel progetto "Gestionale Dodi". Non ci sono password qui:
la chiave nel codice è quella pubblica del database, protetto dalle sue regole.

## HACCP Dodi (cartella `haccp/`)
Registro HACCP della pizzeria: temperature, etichette delle preparazioni, pulizie, merci in arrivo, allergeni.
Usa lo stesso database e gli stessi dispositivi di Presenze Dodi (la cassa registra, il telefono del titolare controlla).

## Prova voce Dodi (cartella `voce/`)
Pagine di prova per la cassa nuova (progetto «Cassa Dodi», accanto a DISH). Non usano il database e non mandano niente fuori dall'apparecchio.

- `voce/index.html` — ingresso: in cima il tasto arancione «Vai alla prova comanda»; sotto, il controllo del microfono (si fa una volta per apparecchio): dice se ha il microfono, come sente la voce vicina e il telefono in vivavoce, e quanto è potente.
- `voce/prova/` — prova comanda: l'agente ascolta la telefonata in vivavoce e scrive la comanda (Pizzeria / Cucina, aggiunte con +, tolte con −, ora e nome). Serve per le 10 telefonate finte; alla fine mostra il risultato da fotografare. Sul palmare restano solo i testi delle telefonate di prova (mai l'audio), finché non si preme «Ricomincia da capo».
  - `lingua.js` — tutto e solo quello che l'agente sa: menu, modifiche, modi di dire. **Per insegnargli una cosa nuova si aggiunge una riga qui.** Da questo file nascono le frasi d'esempio che fanno da lingua all'orecchio. Una forma con `~` davanti (`~formaggi`) è uno sbaglio tipico dell'orecchio: il cervello la capisce, ma all'orecchio non viene insegnata. Le frasi nuove si aggiungono in fondo (blocco 6), così quelle di prima non cambiano.
  - `cervello.js` — trasforma le parole sentite in comanda. Sa dividere il mezzo metro in terzi o a metà («un terzo…», «diviso in tre», «tre gusti») e riattaccare una modifica a una voce già detta («la quattro stagioni bianca», anche se l'orecchio perde l'articolo). Compone da solo i tre menù a prezzo fisso (regola di Dorjan del 19/12/2026: burger + fritto va a menù anche se il cliente non lo dice): combo = burger + fritto; completo = + bibita, oppure + birra se al cliente costa meno che tenerla a parte. In Cucina burger e fritto restano righe normali, il menù va fra le righe che non stampano. Che cosa può stare in un menù e i prezzi usati per scegliere stanno in `lingua.js` (`MENU_REGOLE`, presi dal back office DISH il 03/11/2026): se su DISH cambiano menù o prezzi, vanno cambiati lì.
  - `prove/` — prove automatiche: `node voce/prova/prove/cervello.test.js` (frase -> comanda) e `node voce/prova/prove/lingua.test.js` (ogni parola deve essere conosciuta dall'orecchio). Vanno lanciate dopo ogni modifica a lingua o cervello.
  - `campione.wav` — frase di prova con voce finta, usata dalla pagina per misurare la velocità dell'orecchio sull'apparecchio.
- `voce/motore/` — l'orecchio locale: `vosk.js` (vosk-browser 0.0.8, con una piccola modifica segnata in testa al file) e `modello-it-022a.tar.gz` (modello italiano leggero di Vosk, senza la lingua generale). Licenze e provenienza in `LICENZE.txt`. Se il modello cambia, va cambiato anche il nome del file (la pagina tiene in memoria quello vecchio).
- Parametri della pagina di prova, solo per i controlli: `?taglia=1|0` (manda all'orecchio solo la voce / tutto), `?nativo=1` (microfono alla sua frequenza), `?zavorra=N` (finge un apparecchio lento), `?registra=1` (tiene in memoria l'audio dell'ultima telefonata per le prove automatiche), `?finali=1` (rimette il comportamento della versione 2: l'orecchio ricomincia da capo a ogni pausa).
- Dalla versione 3 della prova comanda l'orecchio non ricomincia più da capo a ogni pausa (perdeva la prima parola di ogni pezzo) e nel risultato ogni telefonata dice la velocità vera dell'orecchio in quella telefonata (1 = tempo reale; sopra 1 resta indietro). La riga `CORE` del risultato confronta un piccolo calcolo fatto da solo e fatto tre volte insieme: dice se l'apparecchio reggerebbe più orecchi in parallelo. Quando cambiano `lingua.js` o `cervello.js` va cambiato anche il numero dopo `?v=` nella pagina, se no i palmari tengono per qualche minuto i file vecchi.
