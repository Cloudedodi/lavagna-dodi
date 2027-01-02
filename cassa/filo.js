/* Cassa Dodi — il filo con casa: window.DodiFilo.

   Quando sulla cassa è aperta la schermata («3 · Apri la cassa») il Diario della serata è spento, perché l'app mostra una pagina alla volta. Fino al
   01/01/2027 da quel momento a casa non arrivava più niente: niente battito (e la guardia avvisava Dorjan che la cassa non ascoltava), e nessun modo di
   contare quante comande la cassa scrive giuste da sola. Questo pezzo manda al nostro database, per la stessa strada del diario (funzione cassa_filo, lo
   stesso codice dell'apparecchio che il diario tiene in «dodi-filo»), tre cose sole:
     battito    una volta al minuto: la schermata è aperta, l'orecchio come sta
     episodio   ogni ordine sentito, scritto come lo scrive il diario: che cosa ha capito DA SOLA la cassa (parole coi nomi e i numeri coperti, comanda, dubbi)
     serata     «cassa aperta», «cassa: confermato» (le righe come le ha confermate lei e quante ne ha corrette a mano), «cassa: eliminato»
   Mai audio, mai nomi, mai numeri di telefono, mai il testo delle note, mai prezzi e incassi. Se la rete manca le righe aspettano (al massimo 300) e partono dopo.
   La schermata non dipende da questo file: se manca o si rompe, la cassa lavora uguale.

     DodiFilo.accendi({ pagina })                       una volta, all'apertura
     DodiFilo.scrivi(tipo, quandoInMillisecondi, dati)  -> id della riga, o null se non si può scrivere
     DodiFilo.stato()                                   -> { acceso, ok, perche, mandate, perse, inCoda }
     DodiFilo.iso(millisecondi)                         l'ora scritta come la vuole il database
   Vecchi browser: niente che sia più nuovo di Chrome 66. */
(function (root) {
  "use strict";
  var VERSIONE = "filo-1";
  var INDIRIZZO = "https://mwebwmxmtxsgeoktmhkc.supabase.co/rest/v1/rpc/cassa_filo";
  var CHIAVE = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im13ZWJ3bXhtdHhzZ2Vva3RtaGtjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwMjcxNjIsImV4cCI6MjEwNjYwMzE2Mn0.dpHkU74-N-_tFRhBT4PT54IAaiedBtCoCyfX_tGPQm8";      // la chiave pubblica del database, la stessa del diario: senza il codice dell'apparecchio acceso a mano non entra una riga
  var CODA = "dodi-cassa-filo", TIPI = { serata: 1, episodio: 1, domanda: 1, buco: 1, battito: 1, dietro: 1, sentito: 1 };      // gli stessi tipi che il database accetta
  var MASSIMO = 300, LOTTO = 40, GROSSA = 6000;      // il database rifiuta una riga sopra gli 8.000 caratteri (contati coi suoi spazi)
  var pagina = "cassa", coda = [], inCorso = false, prossimo = 0, una = false, daSalvare = null;
  var st = { acceso: false, ok: false, perche: "", mandate: 0, perse: 0 };

  function leggi(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function metti(k, v) { try { if (v == null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function due(n) { return (n < 10 ? "0" : "") + n; }
  function iso(t) { var d = new Date(t), z = -d.getTimezoneOffset(), s = z < 0 ? "-" : "+"; z = Math.abs(z); return d.getFullYear() + "-" + due(d.getMonth() + 1) + "-" + due(d.getDate()) + "T" + due(d.getHours()) + ":" + due(d.getMinutes()) + ":" + due(d.getSeconds()) + s + due(Math.floor(z / 60)) + ":" + due(z % 60); }
  function giornoDi(t) { var d = new Date(t - 5 * 3600000); return d.getFullYear() + "-" + due(d.getMonth() + 1) + "-" + due(d.getDate()); }      // fino alle 5 del mattino è ancora la sera prima, come nel diario
  function nuovoId() { try { if (root.crypto.randomUUID) return root.crypto.randomUUID(); } catch (e) {} return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, function () { return Math.floor(Math.random() * 16).toString(16); }); }
  function apparecchio() { var ua = (root.navigator && root.navigator.userAgent) || "", m = ua.match(/Android\s+([\d.]+);\s*([^;)]+?)(?:\s+Build|\)|;)/), c = ua.match(/Chrome\/(\d+)/); return (m ? m[2].trim() + " \u00b7 Android " + m[1] : "computer") + (c ? " \u00b7 Chrome " + c[1] : "") + " \u00b7 " + ((root.navigator && root.navigator.hardwareConcurrency) || "?") + " core"; }
  // il codice dell'apparecchio è quello del diario: sulla cassa c'è già ed è già acceso nel database
  function codice() {
    var c = leggi("dodi-filo"); if (/^[A-Z2-9]{12}$/.test(c || "")) return c;
    var az = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", cas = [], k; try { cas = root.crypto.getRandomValues(new Uint32Array(12)); } catch (e) { for (k = 0; k < 12; k++) cas[k] = Math.floor(Math.random() * 4294967296); }
    c = ""; for (k = 0; k < 12; k++) c += az[cas[k] % az.length];
    metti("dodi-filo", c); return c;
  }
  function buona(r) { return !!r && typeof r === "object" && typeof r.id === "string" && !!TIPI[r.tipo] && typeof r.quando === "string" && !!r.dati && typeof r.dati === "object"; }
  // sull'apparecchio restano solo le righe non ancora partite, e poche: la memoria del browser è la stessa del diario
  function ricorda() {
    clearTimeout(daSalvare);
    daSalvare = setTimeout(function () {
      var t = coda.length ? JSON.stringify(coda) : null;
      if (t && t.length > 120000) t = JSON.stringify(coda.filter(function (r) { return r.tipo !== "battito"; }).slice(-40));
      if (!metti(CODA, t)) metti(CODA, null);
    }, 400);
  }
  function stringi(d) {                                 // una riga troppo grossa si alleggerisce dei pezzi che servono meno; se non basta non parte
    var lunga = function () { try { return JSON.stringify(d).length; } catch (e) { return Infinity; } };
    if (lunga() > GROSSA) delete d.gr;
    if (lunga() > GROSSA) delete d.fr;
    if (lunga() > GROSSA && typeof d.testo === "string") d.testo = d.testo.slice(0, 300);
    return lunga() <= GROSSA;
  }
  function scrivi(tipo, quando, dati) {
    if (!TIPI[tipo]) return null;
    var r = { id: nuovoId(), tipo: tipo, quando: iso(quando || Date.now()), dati: dati && typeof dati === "object" ? dati : {} };
    if (!stringi(r.dati)) { st.perse++; return null; }
    coda.push(r);
    while (coda.length > MASSIMO) {                     // senza rete da un pezzo: si buttano prima i battiti, poi le righe più vecchie
      var b = -1; for (var k = 0; k < coda.length; k++) if (coda[k].tipo === "battito") { b = k; break; }
      coda.splice(b < 0 ? 0 : b, 1); st.perse++;
    }
    ricorda(); if (st.acceso) manda(tipo !== "battito");
    return r.id;
  }
  function togli(pacco) { coda = coda.filter(function (r) { return pacco.indexOf(r) < 0; }); ricorda(); }
  function manda(subito) {
    if (!st.acceso || inCorso || !coda.length || (!subito && Date.now() < prossimo) || typeof root.fetch !== "function") return;
    var giorno = giornoDi(Date.parse(coda[0].quando) || Date.now());
    var pacco = coda.filter(function (r) { return giornoDi(Date.parse(r.quando) || Date.now()) === giorno; }).slice(0, una ? 1 : LOTTO), p;
    inCorso = true;
    try {
      p = root.fetch(INDIRIZZO, { method: "POST", headers: { "Content-Type": "application/json", apikey: CHIAVE, Authorization: "Bearer " + CHIAVE },
        body: JSON.stringify({ p_codice: codice(), p_apparecchio: apparecchio() + " \u00b7 " + root.innerWidth + "x" + root.innerHeight + " \u00b7 " + pagina, p_giorno: giorno, p_righe: pacco.map(function (r) { return { id: r.id, tipo: r.tipo, quando: r.quando, dati: r.dati }; }) }) });
    } catch (e) { inCorso = false; st.ok = false; st.perche = "senza rete"; prossimo = Date.now() + 30000; return; }
    Promise.resolve(p).then(function (r) {
      return Promise.resolve(r.json()).catch(function () { return {}; }).then(function (x) {
        inCorso = false; x = x || {};
        if (r.ok && x.ok) { togli(pacco); st.mandate += pacco.length; st.ok = true; st.perche = ""; una = false; prossimo = Date.now() + 2000; if (coda.length) manda(true); return; }
        if (r.status === 400 || x.perche === "giorno") {                    // una riga storta (o di un giorno che il database non prende più): si cerca una alla volta e si butta solo quella
          if (una || pacco.length === 1) { togli(pacco); st.perse += pacco.length; una = false; } else una = true;
          prossimo = Date.now() + 1500; return;
        }
        st.ok = false; st.perche = r.status === 404 ? "non c'\u00e8 ancora" : x.perche === "attesa" ? "aspetta che lo accendano" : x.perche || "ha detto di no (" + r.status + ")";
        prossimo = Date.now() + (x.perche === "attesa" || x.perche === "pieno" || r.status === 404 ? 120000 : 20000);
      });
    }).catch(function () { inCorso = false; st.ok = false; st.perche = "senza rete"; prossimo = Date.now() + 30000; });
  }
  function accendi(o) {
    if (o && o.pagina) pagina = String(o.pagina).slice(0, 60);
    if (st.acceso) return; st.acceso = true;
    try { var v = JSON.parse(leggi(CODA) || "[]"); if (Array.isArray(v)) coda = v.filter(buona).slice(-MASSIMO).concat(coda); } catch (e) { /* una coda rovinata si perde: sono righe di servizio */ }
    root.setInterval(function () { manda(false); }, 4000);
    manda(true);
  }
  function stato() { return { acceso: st.acceso, ok: st.ok, perche: st.perche, mandate: st.mandate, perse: st.perse, inCoda: coda.length }; }

  var api = { versione: VERSIONE, accendi: accendi, scrivi: scrivi, stato: stato, iso: iso, giornoDi: giornoDi, _manda: manda };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.DodiFilo = api;
})(typeof self !== "undefined" ? self : this);
