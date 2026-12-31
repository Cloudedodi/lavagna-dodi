/* Cassa Dodi — lo scontrino sulla Epson fiscale (FP-81 II RT): window.DodiScontrino.
   Prepara la richiesta partendo da un ordine, la manda UNA volta sola e legge la risposta. Non sa niente di Android né di rete:
   chi lo usa (ponte.js) gli passa il «trasporto», una funzione che porta un testo alla stampante e torna con la risposta.

   LA REGOLA CHE REGGE TUTTO: per un ordine esce al massimo uno scontrino.
   1. Prima di mandare si fotografa la stampante: che numero avrà il prossimo documento, quante chiusure ha fatto, quanto ha incassato oggi.
   2. Si scrive nella memoria del browser «sto mandando», poi si manda, una volta.
   3. Se la risposta non arriva NON si rimanda: si rifà la fotografia. Numero uguale (due volte di fila) = non è uscito. Numero più uno e incasso
      salito proprio di quell'importo = è uscito. Qualsiasi altra cosa = «incerto», e decide una persona guardando la carta.
   Le tre domande sono i comandi 1-070 e 2-050 del «Communication Protocol» Epson 7.00: leggono e basta.

   QUI NON SI DECIDE IL FISCO. Reparti, IVA e bibite sono in IMPOSTAZIONI e aspettano il commercialista (punti in dev/stampanti.txt).
   Finché IMPOSTAZIONI.confermato non è vero, sulla stampante vera non parte nessuno scontrino. */
(function (root) {
  "use strict";
  var VERSIONE = "scontrino-1";

  var IMPOSTAZIONI = {
    confermato: false,                       // diventa vero solo dopo il sì del commercialista e di Dorjan
    operatore: 1,
    repartiIva: { "10": 1, "22": 2 },        // aliquota -> numero del reparto programmato sulla Epson: DA LEGGERE SULLA STAMPANTE
    bevandeAsporto: "10",                    // DA CHIEDERE: per le bibite portate via di regola è 22
    contanti: { tipo: "0", indice: "0", nome: "CONTANTI" },
    carta: { tipo: "2", indice: "1", nome: "PAGAMENTO ELETTRONICO" },
    numeroOrdine: true                       // in fondo allo scontrino «Ordine 37»: serve a riconoscerlo quando c'è un dubbio
  };
  // quanto si aspetta, in millisecondi
  var ATTESE = { domanda: 8000, scontrino: 25000, verifiche: [1500, 3000, 4000, 6000, 8000], occupata: [1500, 1500, 2000, 2500] };

  // ---------- parole e numeri ----------
  // La Epson converte da sola solo alcune lettere accentate (guida, capitolo 8). Le altre si scrivono con l'apostrofo.
  var ACCENTI_OK = "ÄäàâÇçÉèéêëìïîÖòôöÜùüûÿ£°€", APOSTROFO = { "À": "A'", "È": "E'", "Ì": "I'", "Í": "I'", "Ò": "O'", "Ó": "O'", "Ù": "U'", "Ú": "U'", "\u2019": "'", "\u2018": "'", "\u2212": "-", "\u2013": "-" };
  function descrizione(t, max) {
    var s = String(t || ""), out = "";
    if (s.normalize) s = s.normalize("NFC");
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if ((c >= " " && c <= "~") || ACCENTI_OK.indexOf(c) >= 0) out += c;
      else if (APOSTROFO[c]) out += APOSTROFO[c];
      else { var b = c.normalize ? c.normalize("NFD").charAt(0) : ""; if (b >= "A" && b <= "z") out += b; }
    }
    return out.replace(/ +/g, " ").trim().slice(0, max || 38);
  }
  function xml(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;"); }
  function cent(n) { return Math.round(Number(n) * 100); }
  function euro(c) { return Math.floor(c / 100) + "." + ("0" + (c % 100)).slice(-2); }
  function due(n) { return (n < 10 ? "0" : "") + n; }
  function unisci(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b || {}) o[k] = b[k]; return o; }

  // ---------- dall'ordine alla richiesta ----------
  function aliquota(riga, modo, imp) { return riga.cat === "bevanda" && modo !== "sala" ? String(imp.bevandeAsporto) : "10"; }

  // Le righe dello scontrino, in centesimi. «prezzo» può essere di un pezzo o di tutta la riga: decide il totale dell'ordine, e se non torna ci si ferma.
  function righe(ordine, impostazioni) {
    var imp = unisci(IMPOSTAZIONI, impostazioni), voci = (ordine.righe || []).filter(function (r) { return r.qta > 0; });
    if (!voci.length) return { errore: "L'ordine è vuoto." };
    var senza = voci.filter(function (r) { return r.prezzo === null || r.prezzo === undefined || r.prezzo === "" || !(Number(r.prezzo) >= 0); });
    if (senza.length) return { errore: "Manca il prezzo di " + senza[0].n + "." };
    if (voci.some(function (r) { return r.qta !== Math.floor(r.qta) || r.qta > 999; })) return { errore: "C'è una quantità strana." };
    var totale = cent(ordine.totale);
    if (!(totale > 0)) return { errore: "Il totale è zero." };
    var perPezzo = 0, perRiga = 0;
    voci.forEach(function (r) { perPezzo += r.qta * cent(r.prezzo); perRiga += cent(r.prezzo); });
    if (perPezzo !== totale && perRiga !== totale) return { errore: "Il totale non torna: le righe fanno " + euro(perPezzo).replace(".", ",") + ", l'ordine dice " + euro(totale).replace(".", ",") + "." };
    var aPezzo = perPezzo === totale;
    return {
      totale: totale,
      righe: voci.filter(function (r) { return cent(r.prezzo) > 0; }).map(function (r) {
        var iva = aliquota(r, ordine.modo, imp);
        return { descrizione: descrizione((aPezzo || r.qta === 1 ? "" : r.qta + " ") + r.n), qta: aPezzo ? r.qta : 1, prezzo: cent(r.prezzo), iva: iva, reparto: imp.repartiIva[iva] };
      })
    };
  }

  function richiesta(ordine, opz) {
    opz = opz || {};
    var imp = unisci(IMPOSTAZIONI, opz.impostazioni), r = righe(ordine, imp);
    if (r.errore) return { errore: r.errore };
    var pag = opz.tipo === "contanti" ? imp.contanti : opz.tipo === "carta" ? imp.carta : null;
    if (!pag) return { errore: "Contanti o carta?" };
    if (r.righe.some(function (x) { return !(x.reparto >= 1 && x.reparto <= 99); })) return { errore: "Manca il reparto IVA sulla Epson." };
    var op = " operator=\"" + imp.operatore + "\"", t = ["<printerFiscalReceipt>", "<beginFiscalReceipt" + op + " />"];
    r.righe.forEach(function (x) {
      t.push("<printRecItem" + op + " description=\"" + xml(x.descrizione) + "\" quantity=\"" + x.qta + "\" unitPrice=\"" + euro(x.prezzo) + "\" department=\"" + x.reparto + "\" justification=\"1\" />");
    });
    t.push("<printRecTotal" + op + " description=\"" + xml(pag.nome) + "\" payment=\"" + euro(r.totale) + "\" paymentType=\"" + pag.tipo + "\" index=\"" + pag.indice + "\" justification=\"1\" />");
    if (imp.numeroOrdine && ordine.numero) t.push("<printRecMessage" + op + " messageType=\"3\" index=\"1\" font=\"1\" message=\"Ordine " + xml(ordine.numero) + "\" />");
    t.push("<endFiscalReceipt" + op + " />", "</printerFiscalReceipt>");
    return { xml: t.join("\n"), totale: r.totale, righe: r.righe };
  }

  function busta(corpo) {
    return "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\">\n<s:Body>\n" + corpo + "\n</s:Body>\n</s:Envelope>";
  }

  // ---------- la risposta ----------
  // null = risposta a metà o che non si capisce: vale come nessuna risposta
  function leggi(testo) {
    var t = String(testo || ""), m = /<response\b([^>]*?)(\/?)>/.exec(t);
    if (!m || (!m[2] && t.indexOf("</response>") < 0)) return null;
    function att(n) { var x = new RegExp(n + "\\s*=\\s*\"([^\"]*)\"").exec(m[1]); return x ? x[1] : ""; }
    var info = {}, r = /<([A-Za-z][A-Za-z0-9]*)>([^<]*)<\/\1>/g, x;
    while ((x = r.exec(t))) info[x[1]] = x[2].trim();
    return { ok: /^(true|1)$/.test(att("success")), codice: att("code"), stato: att("status"), info: info };
  }
  function comando(c, dati) { return "<printerCommand>\n<directIO command=\"" + c + "\" data=\"" + dati + "\" />\n</printerCommand>"; }

  // Le cinque cifre di stato della Epson: carta, giornale, cassetto, documento, modo
  function leggiCifre(s) {
    s = String(s || "");
    if (!/^[0-9A-B]{5}$/.test(s)) return null;
    var carta = { "0": "", "2": "carta quasi finita", "3": "carta finita o coperchio aperto", "4": "memoria di un'altra stampante" }[s.charAt(0)];
    var giornale = { "0": "", "1": "giornale elettronico quasi pieno", "2": "giornale elettronico da formattare", "3": "giornale elettronico vecchio", "4": "giornale elettronico di un'altra stampante", "5": "giornale elettronico pieno", "6": "giornale elettronico assente" }[s.charAt(1)];
    var doc = { "0": "scontrino aperto", "1": "", "2": "documento gestionale aperto", "3": "pagamento in corso", "4": "errore sull'ultimo documento", "5": "scontrino in negativo", "6": "errore sul documento gestionale", "7": "aspetta la chiusura dello scontrino", "8": "fattura aperta" }[s.charAt(3)];
    var modo = { "0": "", "1": "stato X", "2": "stato Z", "3": "stato SET" }[s.charAt(4)];
    var ferma = s.charAt(0) === "3" || s.charAt(0) === "4" || "2345".indexOf(s.charAt(1)) >= 0 || s.charAt(1) === "6" || s.charAt(4) !== "0";
    return { cifre: s, carta: carta === undefined ? "risposta strana" : carta, giornale: giornale === undefined ? "risposta strana" : giornale, documento: doc === undefined ? "risposta strana" : doc, modo: modo === undefined ? "risposta strana" : modo,
      aperto: s.charAt(3) !== "1", ferma: ferma, perche: s.charAt(0) === "3" ? "carta finita o coperchio aperto" : giornale || carta || modo || "" };
  }

  // ---------- la fotografia della stampante ----------
  function domanda(trasporto, corpo, attesa) {
    return trasporto(busta(corpo), attesa).then(function (r) {
      var x = leggi(r && r.testo);
      if (!x) throw new Error("risposta che non si capisce");
      return x;
    });
  }
  function fotografia(trasporto, attesa) {
    var f = {};
    return domanda(trasporto, comando("1070", "01"), attesa).then(function (x) {
      f.cifre = leggiCifre(x.info.printerStatus);
      var m = /^\d{2}(\d{4})([01])$/.exec(x.info.responseData || "");
      if (!x.ok || !m) { f.muta = true; throw new Error(f.cifre && f.cifre.perche ? f.cifre.perche : "numero del documento non letto"); }
      f.prossimo = +m[1]; f.aperto = m[2] === "0";
      return domanda(trasporto, comando("2050", "2700"), attesa);
    }).then(function (x) {
      var m = /^27\d\d[+-]\d{9}[+-](\d{9})$/.exec(x.info.responseData || "");
      if (!x.ok || !m) throw new Error("numero di chiusura non letto");
      f.chiusure = +m[1];
      return domanda(trasporto, comando("2050", "2800"), attesa);
    }).then(function (x) {
      var m = /^28\d\d[+-]\d{9}([+-])(\d{9})$/.exec(x.info.responseData || "");
      if (!x.ok || !m) throw new Error("incasso del giorno non letto");
      f.incasso = (m[1] === "-" ? -1 : 1) * +m[2];
      return f;
    }).catch(function (e) { e.foto = f; throw e; });
  }

  function aspetta(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }

  // È uscito o no? -> "uscito" | "non uscito" | "incerto"
  function verifica(v, trasporto, att) {
    var i = 0, uguali = 0, ultimo = "la stampante non risponde";
    function giro() {
      if (i >= att.verifiche.length) return Promise.resolve({ stato: "incerto", perche: ultimo });
      return aspetta(att.verifiche[i++]).then(function () { return fotografia(trasporto, att.domanda); }).then(function (f) {
        if (f.chiusure !== v.prima.chiusure) return { stato: "incerto", perche: "nel frattempo è stata fatta una chiusura" };
        if (f.aperto) { uguali = 0; ultimo = "sulla stampante c'è uno scontrino ancora aperto"; return giro(); }
        if (f.prossimo === v.prima.prossimo) { uguali++; ultimo = "la stampante non è sicura"; return uguali >= 2 ? { stato: "non uscito" } : giro(); }
        if (f.prossimo === v.prima.prossimo + 1 && f.incasso === v.prima.incasso + v.importo) return { stato: "uscito" };
        return { stato: "incerto", perche: "nel frattempo ha stampato un altro programma" };
      }, function () { uguali = 0; ultimo = "la stampante non risponde"; return giro(); });
    }
    return giro();
  }

  // ---------- la memoria: un ordine già mandato non si rimanda, neanche dopo aver ricaricato la pagina ----------
  function memoria(chiave) {
    var qui = {};
    function tutto() { try { var t = root.localStorage && root.localStorage.getItem(chiave); return t ? JSON.parse(t) : qui; } catch (e) { return qui; } }
    function salva(o) {
      qui = o;
      var vecchi = Object.keys(o).filter(function (k) { return o[k].fatto; }).sort(function (a, b) { return o[a].quando - o[b].quando; });
      while (vecchi.length > 400) delete o[vecchi.shift()];                  // quelli in dubbio non si buttano mai
      try { if (root.localStorage) root.localStorage.setItem(chiave, JSON.stringify(o)); } catch (e) { /* memoria piena o spenta: vale quella della pagina */ }
    }
    return {
      leggi: function (id) { return tutto()[id] || null; },
      scrivi: function (id, v) { var o = tutto(); o[id] = v; salva(o); },
      togli: function (id) { var o = tutto(); delete o[id]; salva(o); }
    };
  }
  var MEMORIA = memoria("dodi-scontrini");

  // ---------- emettere ----------
  function no(errore) { return { ok: false, incerto: false, numero: null, chiusura: null, data: "", ora: "", importo: null, errore: errore }; }
  function forse(errore) { var e = no(errore); e.incerto = true; return e; }
  function esito(numero, chiusura, data, ora, centesimi, ricostruito) {
    var e = { ok: true, incerto: false, numero: numero, chiusura: chiusura, data: data, ora: ora, importo: centesimi / 100, errore: "" };
    if (ricostruito) e.ricostruito = true;      // la stampante non ha risposto, ma i suoi numeri dicono che è uscito
    return e;
  }
  function daRisposta(info) {
    var d = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(info.fiscalReceiptDate || ""), n = parseInt(info.fiscalReceiptNumber, 10), z = parseInt(info.zRepNumber, 10);
    return { numero: n, chiusura: isNaN(z) ? null : z, data: d ? d[3] + "-" + due(+d[2]) + "-" + due(+d[1]) : "", ora: info.fiscalReceiptTime || "", centesimi: cent(String(info.fiscalReceiptAmount || "").replace(",", ".")) };
  }
  var GUARDA = " Guarda la carta: se lo scontrino c'è, è fatto.";

  var coda = Promise.resolve(), inCorso = {};
  function emetti(ordine, opz) {
    opz = opz || {};
    if (ordine.scontrino && ordine.scontrino.ok) return Promise.resolve(ordine.scontrino);
    if (inCorso[ordine.id]) return inCorso[ordine.id];                     // secondo tocco: è lo stesso scontrino
    var p = coda.then(function () { return uno(ordine, opz); }).catch(function (e) { return forse("Qualcosa è andato storto (" + (e && e.message) + ")." + GUARDA); });
    coda = p;                                                               // uno alla volta: la fotografia vale solo così
    inCorso[ordine.id] = p;
    p.then(function () { delete inCorso[ordine.id]; });
    return p;
  }

  function uno(ordine, opz) {
    var mem = opz.memoria || MEMORIA, att = unisci(ATTESE, opz.attese), t = opz.trasporto, id = ordine.id;
    var v = mem.leggi(id);
    if (v && v.fatto) return Promise.resolve(v.fatto);
    if (v && v.prima) return verifica(v, t, att).then(function (x) {        // un tentativo rimasto a metà: prima si chiede alla stampante
      if (x.stato === "uscito") return chiudi(v);
      if (x.stato === "incerto") return forse("Non si sa se lo scontrino di prima è uscito: " + x.perche + "." + GUARDA);
      mem.togli(id); return manda();
    });
    return manda();

    function chiudi(rec) {
      var q = new Date(rec.quando), e = esito(rec.prima.prossimo, rec.prima.chiusure + 1, q.getFullYear() + "-" + due(q.getMonth() + 1) + "-" + due(q.getDate()), due(q.getHours()) + ":" + due(q.getMinutes()), rec.importo, true);
      mem.scrivi(id, { fatto: e, quando: rec.quando }); return e;
    }
    function pronta(i) {                                                    // se sta stampando un altro scontrino si aspetta: mandarne uno adesso annullerebbe quello
      return fotografia(t, att.domanda).then(function (f) {
        if (f.cifre && f.cifre.ferma) throw errore("La Epson è ferma: " + f.cifre.perche + ".");
        if (!f.aperto) return f;
        if (i >= att.occupata.length) throw errore("La Epson sta finendo un altro scontrino. Riprova fra poco.");
        return aspetta(att.occupata[i]).then(function () { return pronta(i + 1); });
      });
    }
    function errore(m) { var e = new Error(m); e.detto = true; return e; }

    function manda() {
      var r = richiesta(ordine, opz);
      if (r.errore) return Promise.resolve(no(r.errore));
      if (!opz.finto && !unisci(IMPOSTAZIONI, opz.impostazioni).confermato) return Promise.resolve(no("Gli scontrini dalla cassa nuova sono spenti: falli da DISH."));
      return pronta(0).then(function (f) {
        v = { prima: { prossimo: f.prossimo, chiusure: f.chiusure, incasso: f.incasso }, importo: r.totale, quando: Date.now(), tipo: opz.tipo };
        mem.scrivi(id, v);                                                  // da qui in poi non si rimanda più alla cieca
        return t(busta(r.xml), att.scontrino).then(function (x) {
          var risp = leggi(x && x.testo);
          if (risp && risp.ok && risp.info.fiscalReceiptNumber) {
            var d = daRisposta(risp.info), e = esito(d.numero, d.chiusura, d.data, d.ora, d.centesimi, false);
            if (d.centesimi !== r.totale) e.errore = "Sulla carta c'è scritto " + euro(d.centesimi).replace(".", ",") + " e non " + euro(r.totale).replace(".", ",") + ".";
            mem.scrivi(id, { fatto: e, quando: v.quando }); return e;
          }
          return dubbio(risp);
        }, function (err) {
          if (err && err.partita === false) { mem.togli(id); return no("La Epson non risponde. Lo scontrino non è uscito."); }
          return dubbio(null);
        });
      }, function (err) {                                                   // la fotografia non è riuscita: non è partito niente
        if (err && err.detto) return no(err.message);
        var c = err && err.foto && err.foto.cifre;
        return no(c && c.ferma ? "La Epson è ferma: " + c.perche + "." : "La Epson non risponde: è accesa?");
      });
    }

    function dubbio(risp) {
      var c = risp && risp.info ? leggiCifre(risp.info.printerStatus) : null;
      return verifica(v, t, att).then(function (x) {
        if (x.stato === "uscito") return chiudi(v);
        if (x.stato === "non uscito") {
          mem.togli(id);
          return no("Lo scontrino non è uscito" + (c && c.perche ? ": " + c.perche : risp && risp.codice ? " (" + risp.codice + ")" : "") + ". Si può rifare.");
        }
        return forse("Non si sa se lo scontrino è uscito: " + (c && c.ferma ? c.perche : x.perche) + "." + GUARDA);
      });
    }
  }

  // Quando è «incerto» decide chi guarda la carta. uscito = true: è fatto (numero, se si legge). uscito = false: si può rifare.
  function guardato(ordine, uscito, numero, opz) {
    var mem = (opz && opz.memoria) || MEMORIA, v = mem.leggi(ordine.id);
    if (!uscito) { mem.togli(ordine.id); return no(""); }
    var q = new Date(v && v.quando ? v.quando : Date.now());
    var e = esito(numero ? +numero : null, v && v.prima ? v.prima.chiusure + 1 : null, q.getFullYear() + "-" + due(q.getMonth() + 1) + "-" + due(q.getDate()), due(q.getHours()) + ":" + due(q.getMinutes()), v && v.importo ? v.importo : cent(ordine.totale), true);
    mem.scrivi(ordine.id, { fatto: e, quando: q.getTime() }); return e;
  }

  // ---------- una Epson finta dentro la pagina, per provare le schermate senza stampante ----------
  // guasto: "" | "carta" | "spenta" | "incerto"
  function finta(com) {
    var n = 46, z = 230, tot = 0;
    return function (testo) {
      var g = com && com.guasto;
      return aspetta(350).then(function () {
        function r(ok, cod, info) { return { testo: "<response success=\"" + ok + "\" code=\"" + cod + "\" status=\"2\"><addInfo>" + Object.keys(info).map(function (k) { return "<" + k + ">" + info[k] + "</" + k + ">"; }).join("") + "</addInfo></response>" }; }
        var st = g === "carta" || g === "coperchio" ? "30110" : "00110", d = new Date();
        if (com && g !== "incerto") com._mandato = false;
        if (g === "spenta") { var e = new Error("spenta"); e.partita = false; throw e; }
        if (testo.indexOf("command=\"1070\"") > 0) { if (g === "incerto" && com._mandato) throw new Error("silenzio"); return r(true, "", { printerStatus: st, responseCommand: "1070", responseData: "01" + ("000" + n).slice(-4) + "1" }); }
        if (testo.indexOf("data=\"2700\"") > 0) return r(true, "", { printerStatus: st, responseData: "2700+000000000+" + ("00000000" + z).slice(-9) });
        if (testo.indexOf("data=\"2800\"") > 0) return r(true, "", { printerStatus: st, responseData: "2800+000000000+" + ("00000000" + tot).slice(-9) });
        if (g === "incerto") { com._mandato = true; throw new Error("silenzio"); }
        var p = cent(/payment="([^"]*)"/.exec(testo)[1]); n++; tot += p;
        return r(true, "", { printerStatus: st, fiscalReceiptNumber: ("000" + (n - 1)).slice(-4), fiscalReceiptAmount: euro(p).replace(".", ","), fiscalReceiptDate: due(d.getDate()) + "/" + due(d.getMonth() + 1) + "/" + d.getFullYear(), fiscalReceiptTime: due(d.getHours()) + ":" + due(d.getMinutes()), zRepNumber: ("000" + (z + 1)).slice(-4) });
      });
    };
  }

  var D = { versione: VERSIONE, IMPOSTAZIONI: IMPOSTAZIONI, ATTESE: ATTESE, righe: righe, richiesta: richiesta, busta: busta, leggi: leggi, leggiCifre: leggiCifre, emetti: emetti, guardato: guardato,
    memoria: memoria, finta: finta, _descrizione: descrizione };
  root.DodiScontrino = D;
  if (typeof module !== "undefined" && module.exports) module.exports = D;
})(typeof self !== "undefined" ? self : this);
