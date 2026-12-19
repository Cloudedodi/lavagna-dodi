# Lavagna ordini Dodi

App della lavagna degli ordini di Pizza da Dodi Burger (Cerredolo di Toano).
Questa cartella contiene l'app già costruita, pubblicata con GitHub Pages.
I sorgenti e le prove sono nel progetto "Gestionale Dodi". Non ci sono password qui:
la chiave nel codice è quella pubblica del database, protetto dalle sue regole.

## HACCP Dodi (cartella `haccp/`)
Registro HACCP della pizzeria: temperature, etichette delle preparazioni, pulizie, merci in arrivo, allergeni.
Usa lo stesso database e gli stessi dispositivi di Presenze Dodi (la cassa registra, il telefono del titolare controlla).

## Prova voce Dodi (cartella `voce/`)
Pagina di controllo per la cassa nuova (progetto «Cassa Dodi», accanto a DISH): dice se il tablet ha il microfono, come sente la voce vicina e il telefono in vivavoce, e se può far girare un motore di ascolto locale.
Non usa il database, non registra e non manda niente fuori dal tablet.
