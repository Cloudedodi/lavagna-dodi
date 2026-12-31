/* Cassa Dodi — il ponte fra la schermata e le stampanti: window.DodiPonte.

   Ha due modi e sceglie da solo:
     «app»    la pagina gira dentro la nostra app Android (c'è window.DodiApp) e la stampante delle comande è stata scelta: escono comande vere
     «finto»  la pagina gira in un browser qualsiasi, oppure nell'app ma nessuno ha ancora scelto la stampante: la comanda si disegna sullo
              schermo e non esce niente. Un ordine vero (prova: false) nell'app senza stampante scelta non si disegna: dà errore

   Quello che serve alle altre pagine (nomi fissi, vedi dev/REGOLE.txt punto 4):
     DodiPonte.stato()                                -> Promise { comande: { ok, messaggio }, fiscale: { ok, messaggio } }
     DodiPonte.stampaComande(ordine, { motivo, prima }) -> Promise { ok, comande: [{ reparto, motivo, quando, ok, errore }] }
     DodiPonte.scontrino(ordine, { tipo })            -> Promise { ok, incerto, numero, chiusura, data, ora, importo, errore }
   Nelle comande possono esserci due segni in più: incerto (non si sa se è uscita: si guarda la carta), gia (era già uscita, non è stata ristampata). «data» dello scontrino è 2026-12-28, «importo» è in euro.
   In più:
     DodiPonte.scontrinoGuardato(ordine, uscito, numero)   quando lo scontrino è «incerto» e qualcuno ha guardato la carta: uscito = true / false
     DodiPonte.impostazioni({ pizzeria: { ip, colonne }, cucina: { ip, colonne }, fiscale: { ip } })   quale stampante per chi; colonne 42 o 48.
                                                      Nell'app se lo ricorda l'app (DodiApp.ricorda), così vale per tutte le pagine; nel browser, il browser
     DodiPonte.componi(ordine, { motivo, prima })     -> i fogli, senza stamparli (per l'anteprima)
     DodiPonte.disegna(foglio)                        -> un <canvas> con la comanda come esce sulla carta
     DodiPonte.mostraIn(elemento)                     dove disegnare la carta finta (se no sta da sola in alto a destra)
     DodiPonte.finto.guasto = "carta" | "coperchio" | "spenta" | "incerto"    per provare le schermate quando va male
   Le stampanti vere (foto del 28/12): comande = Epson TM-m30, scontrini = Epson FP-81 II RT, tutte e due col cavo di rete.
   La comanda si compone qui: per cambiarne l'aspetto si cambia questo file, l'app sulla cassa resta la stessa.

   Regole che non si toccano:
   - per ogni reparto esce UNA comanda: se si tocca due volte, o si ricarica la pagina, non ne esce una seconda. Per averla di nuovo c'è «ristampa»;
   - da sola la cassa riprova solo quando è sicura che alla stampante non è arrivato niente;
   - niente si taglia: quello che non sta in una riga va a capo.
   Vecchi browser (Chrome 81 del palmare): niente novità del linguaggio. */
(function (root) {
  "use strict";
  var VERSIONE = "ponte-2";
  var inNodo = typeof module !== "undefined" && module.exports && typeof require === "function";
  function cervello() { return root.DodiCervello || (inNodo ? require("../voce/prova/cervello.js") : null); }
  function moduloScontrino() { return root.DodiScontrino || (inNodo ? require("./scontrino.js") : null); }

  // ---------- parole ----------
  // Le lettere che le termiche sanno scrivere (tabella 858, quella europea). Le altre si traducono: mai un quadratino, mai un comando nascosto.
  var SA = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×áíóúñÑªº¿®½¼¡«»ÁÂÀ©ãÃÊËÈ€ÍÎÏÌÓßÔÒõÕµÚÛÙýÝ±¾§÷°·¹³²";
  var TRADUCI = { "\u2212": "-", "\u2010": "-", "\u2011": "-", "\u2013": "-", "\u2014": "-", "\u2018": "'", "\u2019": "'", "\u2032": "'", "\u00b4": "'", "\u201c": "\"", "\u201d": "\"",
    "\u201e": "\"", "\u2026": "...", "\u2022": "·", "\u0142": "l", "\u0141": "L", "\u0111": "d", "\u0110": "D", "\u0131": "i", "\u0153": "oe", "\u0152": "OE", "\u00a0": " ", "\t": " ", "\n": " ", "\r": " " };
  function pulisci(t) {
    var s = String(t === null || t === undefined ? "" : t), out = "";
    if (s.normalize) s = s.normalize("NFC");
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (TRADUCI[c] !== undefined) { out += TRADUCI[c]; continue; }
      if ((c >= " " && c <= "~") || SA.indexOf(c) >= 0) { out += c; continue; }
      var base = c.normalize ? c.normalize("NFD").charAt(0) : "";
      if (base >= "A" && base <= "z") out += base;       // «ș» diventa «s»; faccine e segni strani spariscono
    }
    return out.replace(/ +/g, " ").trim();
  }
  function maiuscole(t) { return pulisci(t).toUpperCase(); }
  function spazi(n) { return new Array(n + 1).join(" "); }
  function due(n) { return (n < 10 ? "0" : "") + n; }

  function aCapo(testo, larghezza) {
    var out = [], riga = "";
    function metti(p, stacco) {
      while (p.length > larghezza) {                    // una parola più lunga della riga si divide, non si taglia
        if (riga) { out.push(riga); riga = ""; }
        out.push(p.slice(0, larghezza)); p = p.slice(larghezza);
      }
      if (!p) return;
      if (!riga) riga = p;
      else if ((riga + stacco + p).length <= larghezza) riga += stacco + p;
      else { out.push(riga); riga = p; }
    }
    testo.split(" ").forEach(function (p) {
      if (p.length <= larghezza) return metti(p, " ");
      p.split("-").forEach(function (x, i, t) { metti(x + (i < t.length - 1 ? "-" : ""), i ? "" : " "); });   // i doppi cognomi si dividono al trattino
    });
    if (riga) out.push(riga);
    return out;
  }

  function isoConFuso(d) {
    var f = -d.getTimezoneOffset(), s = f < 0 ? "-" : "+"; f = Math.abs(f);
    return d.getFullYear() + "-" + due(d.getMonth() + 1) + "-" + due(d.getDate()) + "T" + due(d.getHours()) + ":" + due(d.getMinutes()) + ":" + due(d.getSeconds()) +
      s + due(Math.floor(f / 60)) + ":" + due(f % 60);
  }

  // ---------- la carta ----------
  // Un foglio è un elenco di righe: { c: 1 se centrata, p: [pezzi] }, e ogni pezzo { t: testo, l: larghezza 1-4, a: altezza 1-4, n: neretto, i: bianco su nero }.
  // La carta da 80 mm porta 42 o 48 lettere normali secondo la stampante: si parte da 42, che va bene su tutte.
  var COLONNE = 42;

  function Foglio(reparto, motivo, colonne) { this.reparto = reparto; this.motivo = motivo; this.col = colonne || COLONNE; this.righe = []; }
  Foglio.prototype.riga = function (pezzi, centrata) { this.righe.push({ c: centrata ? 1 : 0, p: pezzi }); return this; };
  Foglio.prototype.testo = function (t, l, a, stile, centrata) {     // stile: "n" neretto, "i" bianco su nero
    var f = this, s = stile || "";
    aCapo(t, Math.floor(f.col / l)).forEach(function (r) { f.riga([pezzo(r, l, a, s)], centrata); });
    return f;
  };
  Foglio.prototype.fascia = function (t, l, a) {                      // una fascia nera da un bordo all'altro
    var f = this, w = Math.floor(f.col / l);
    aCapo(t, w - 2).forEach(function (r) { var s = Math.floor((w - r.length) / 2); f.riga([pezzo(spazi(s) + r + spazi(w - r.length - s), l, a, "ni")], true); });
    return f;
  };
  Foglio.prototype.vuota = function () { return this.riga([pezzo(" ", 1, 1, "")]); };
  Foglio.prototype.filo = function () { return this.riga([pezzo(new Array(this.col + 1).join("-"), 1, 1, "")]); };
  // testo che va a capo restando allineato sotto la prima parola; «davanti» sono i pezzi prima (rientro, segno…)
  Foglio.prototype.rientro = function (davanti, t, l, a, stile) {
    var f = this, largo = davanti.reduce(function (s, p) { return s + p.t.length * p.l; }, 0);
    aCapo(t, Math.floor((f.col - largo) / l)).forEach(function (r, i) {
      f.riga((i ? [pezzo(spazi(largo), 1, a, "")] : davanti).concat([pezzo(r, l, a, stile)]));
    });
    return f;
  };
  function pezzo(t, l, a, stile) { return { t: t, l: l, a: a, n: stile.indexOf("n") >= 0 ? 1 : 0, i: stile.indexOf("i") >= 0 ? 1 : 0 }; }

  // ---------- le righe della comanda ----------
  var GUSTO = /^\* (\d+)\u00b0 (.+)$/, SEGNO = /^([+\u2212-]) (.+)$/;

  // una modifica: «+» in nero su bianco, «−» in bianco su nero, così da lontano non si confondono
  function scriviMod(f, t, rientro) {
    var m = SEGNO.exec(t);
    if (t === "BIANCA") return f.rientro([pezzo(spazi(rientro), 1, 2, "")], " BIANCA ", 1, 2, "ni");       // senza pomodoro: si deve vedere prima di stendere
    if (!m) return f.rientro([pezzo(spazi(rientro), 1, 2, "")], maiuscole(t), 1, 2, "n");
    var piu = m[1] === "+";
    f.rientro([pezzo(spazi(rientro), 1, 2, ""), pezzo(piu ? "+" : "-", 2, 2, piu ? "n" : "ni"), pezzo(" ", 1, 2, "")], maiuscole(m[2]), 1, 2, "n");
  }

  // le righe di una voce: il titolo viene da DodiCervello.comanda, che scrive i nomi come su DISH
  function scriviVoce(f, righe) {
    var gusti = righe.some(function (r) { return GUSTO.test(r.testo); }), tutto = false;
    righe.forEach(function (r) {
      if (r.tipo === "voce") {
        f.rientro([pezzo(r.qta + " ", 2, 2, "n")], maiuscole(r.testo), 2, 2, "n");
        if (r.dubbio) f.rientro([pezzo(spazi(4), 1, 2, ""), pezzo(" ? ", 1, 2, "ni"), pezzo(" ", 1, 2, "")], maiuscole(r.dubbio), 1, 2, "n");
        return;
      }
      var g = GUSTO.exec(r.testo);
      if (g && !SEGNO.test(g[2])) return f.rientro([pezzo(spazi(4), 1, 2, ""), pezzo(g[1] + "\u00b0 ", 2, 2, "n")], maiuscole(g[2]), 2, 2, "n");
      if (g) return scriviMod(f, g[2], 10);
      if (gusti && !tutto) { tutto = true; f.riga([pezzo(spazi(4), 1, 1, ""), pezzo("SU TUTTO IL MEZZO METRO:", 1, 1, "n")]); }
      scriviMod(f, r.testo, 4);
    });
  }

  // una riga dell'ordine (com'è al punto 3 delle regole) nella forma che vuole il cervello
  function perCervello(r) {
    return { qta: r.qta, n: String(r.n || ""), cat: r.cat, reparto: r.reparto, mod: r.mod || [], note: r.note || [], dubbio: r.dubbio || "",
      gusti: r.gusti ? r.gusti.map(function (g) { return { n: g.n, mod: g.mod || [] }; }) : null };
  }
  function comandaDi(righe) {
    var per = {};
    cervello().comanda({ righe: righe.map(perCervello) }).forEach(function (b) { per[b.id] = b.righe; });
    return per;
  }
  function vociDi(ordine, reparto) { return ((ordine && ordine.righe) || []).filter(function (r) { return r.reparto === reparto && r.qta > 0; }); }
  function insiemeDi(ordine, reparto) {
    var b = comandaDi((ordine && ordine.righe) || [])[reparto] || [];
    var x = b.filter(function (r) { return r.tipo === "insieme"; })[0];
    return x ? x.testo : "";
  }

  var REPARTI = [["pizzeria", "PIZZERIA"], ["cucina", "CUCINA"]];        // «conto» (bibite e menù) non si stampa
  var MODI = { asporto: "ASPORTO", sala: "IN SALA", consegna: "CONSEGNA" };
  function nomeCliente(o) { return maiuscole((o.cliente && o.cliente.nome) || o.nome || ""); }
  function oraScritta(o) { return pulisci(o.ora || "") || "APPENA PRONTO"; }

  function testata(f, o, motivo, titolo, adesso, copia) {
    if (o.prova !== false) f.fascia("PROVA CASSA NUOVA", 1, 1);
    if (motivo === "modifica") f.fascia("MODIFICA", 2, 2);
    if (motivo === "ristampa" || (copia && motivo === "nuovo")) f.fascia("RISTAMPA", 2, 2);
    if (motivo === "ristampa" || copia) f.testo("Se ne hai gi\u00e0 una uguale, vale una sola.", 1, 1, "n", true);
    if (motivo === "annullo") f.fascia("ANNULLATO", 2, 2).testo("NON FARE", 2, 2, "n", true);
    f.testo(nomeCliente(o) || (o.numero ? "ORDINE " + o.numero : "SENZA NOME"), 2, 2, "n");
    var ora = oraScritta(o);
    f.testo(ora, ora.length <= 5 ? 4 : 2, ora.length <= 5 ? 4 : 2, "n");
    f.testo((MODI[o.modo] || maiuscole(o.modo) || "ASPORTO") + (o.numero ? " \u00b7 ordine " + o.numero : "") + " \u00b7 scritto alle " + due(adesso.getHours()) + ":" + due(adesso.getMinutes()), 1, 1, "n");
    f.fascia(titolo, 2, 2);
  }
  function scriviNota(f, nota) {
    if (nota) f.vuota().rientro([pezzo(" NOTA ", 1, 2, "ni"), pezzo(" ", 1, 2, "")], pulisci(nota), 1, 2, "n");
  }

  function foglioIntero(o, reparto, titolo, motivo, opz) {
    var voci = vociDi(o, reparto);
    if (!voci.length) return null;
    var f = new Foglio(reparto, motivo, opz.colonne);
    testata(f, o, motivo, titolo, opz.adesso, opz.copia);
    voci.forEach(function (r) { scriviVoce(f, comandaDi([r])[reparto].filter(function (x) { return x.tipo !== "insieme"; })); });
    scriviNota(f, o.nota);
    var ins = insiemeDi(o, reparto);
    if (ins) f.vuota().fascia(ins, 2, 2);
    return f;
  }

  // ---------- la modifica: solo le differenze ----------
  function contenuto(r) { var x = perCervello(r); return [x.n, x.cat, JSON.stringify(x.gusti), x.mod.join("|"), x.note.join("|")].join("#"); }
  function conQta(r, n) { var x = perCervello(r); x.qta = n; return x; }

  // Si contano i pezzi uguali prima e dopo: quello che manca si toglie, quello che avanza si aggiunge. Se lo stesso prodotto
  // è solo cambiato (una modifica in più o in meno) diventa un «cambia».
  function differenze(a, b) {
    function conta(righe) {
      var ordine = [], per = {};
      righe.forEach(function (r) { var k = contenuto(r); if (!per[k]) { per[k] = { k: k, r: r, q: 0, id: [] }; ordine.push(per[k]); } per[k].q += r.qta; per[k].id.push(r.id); });
      return { lista: ordine, per: per };
    }
    var A = conta(a), B = conta(b), via = [], nuovi = [], cambia = [];
    A.lista.forEach(function (x) { var y = B.per[x.k], n = x.q - (y ? y.q : 0); if (n > 0) via.push({ r: x.r, q: n, id: x.id }); });
    B.lista.forEach(function (y) { var x = A.per[y.k], n = y.q - (x ? x.q : 0); if (n > 0) nuovi.push({ r: y.r, q: n, id: y.id }); });
    function accoppia(uguali) {
      nuovi.forEach(function (y) {
        via.forEach(function (x) {
          if (!x.q || !y.q || x.r.n !== y.r.n || x.r.cat !== y.r.cat || !uguali(x, y)) return;
          var q = Math.min(x.q, y.q);
          cambia.push({ era: conQta(x.r, q), ora: conQta(y.r, q) }); x.q -= q; y.q -= q;
        });
      });
    }
    accoppia(function (x, y) { return x.id.some(function (i) { return i !== undefined && i !== null && y.id.indexOf(i) >= 0; }); });   // la stessa riga
    accoppia(function () { return true; });                                                                                            // lo stesso prodotto
    function resto(l) { return l.filter(function (x) { return x.q > 0; }).map(function (x) { return conQta(x.r, x.q); }); }
    return { togli: resto(via), aggiungi: resto(nuovi), cambia: cambia };
  }

  function soloDettagli(r, reparto) { return comandaDi([r])[reparto].filter(function (x) { return x.tipo === "mod"; }); }

  function foglioModifica(prima, o, reparto, titolo, opz) {
    var a = vociDi(prima, reparto), b = vociDi(o, reparto);
    if (!a.length && !b.length) return null;
    if (!a.length) return foglioIntero(o, reparto, titolo, "nuovo", opz);      // questo reparto non sapeva niente: per lui è una comanda normale
    var d = differenze(a, b), avvisi = [];
    if (nomeCliente(prima) !== nomeCliente(o)) avvisi.push(["NOME CAMBIATO", "prima era " + (nomeCliente(prima) || "senza nome")]);
    if (oraScritta(prima) !== oraScritta(o)) avvisi.push(["ORA CAMBIATA", "prima era " + oraScritta(prima)]);
    if ((prima.modo || "asporto") !== (o.modo || "asporto")) avvisi.push([MODI[o.modo] || maiuscole(o.modo), "prima era " + (MODI[prima.modo] || maiuscole(prima.modo) || "ASPORTO")]);
    var notaCambiata = pulisci(prima.nota) !== pulisci(o.nota);
    var insB = b.length ? insiemeDi(o, reparto) : "", insiemeCambiato = b.length > 0 && insiemeDi(prima, reparto) !== insB;
    if (!avvisi.length && !notaCambiata && !insiemeCambiato && !d.togli.length && !d.aggiungi.length && !d.cambia.length) return null;

    var f = new Foglio(reparto, "modifica", opz.colonne);
    testata(f, o, "modifica", titolo, opz.adesso, opz.copia);
    avvisi.forEach(function (x) { f.riga([pezzo(" " + x[0] + " ", 1, 2, "ni")]).testo(x[1], 1, 2, "n"); });
    function gruppo(nome, voci) {
      if (!voci.length) return;
      f.vuota().riga([pezzo(" " + nome + " ", 2, 2, "ni")]);
      voci.forEach(function (r) { scriviVoce(f, comandaDi([r])[reparto].filter(function (x) { return x.tipo !== "insieme"; })); });
    }
    gruppo("TOGLI", d.togli);
    gruppo("AGGIUNGI", d.aggiungi);
    if (d.cambia.length) {
      f.vuota().riga([pezzo(" CAMBIA ", 2, 2, "ni")]);
      d.cambia.forEach(function (x) {
        var voce = comandaDi([x.ora])[reparto].filter(function (r) { return r.tipo === "voce"; });
        scriviVoce(f, voce);
        f.rientro([pezzo("  ", 1, 1, "")], "prima era:", 1, 1, "");
        elencoMod(f, soloDettagli(x.era, reparto), true);
        f.rientro([pezzo("  ", 1, 1, "")], "ADESSO:", 1, 1, "n");
        elencoMod(f, soloDettagli(x.ora, reparto), false);
      });
    }
    if (notaCambiata) { if (pulisci(o.nota)) scriviNota(f, o.nota); else f.vuota().riga([pezzo(" NOTA TOLTA ", 1, 2, "ni")]).testo("prima era: " + pulisci(prima.nota), 1, 1, ""); }
    if (insiemeCambiato) f.vuota().fascia(insB || "NON PI\u00d9 INSIEME", 2, 2);
    f.vuota().testo(b.length ? "Tutto il resto resta uguale." : "Dalla " + reparto + " non serve pi\u00f9 niente.", 1, 1, "n", true);
    return f;
  }
  function elencoMod(f, righe, piccolo) {
    if (!righe.length) return f.rientro([pezzo(spazi(4), 1, piccolo ? 1 : 2, "")], "COME DA MEN\u00d9", 1, piccolo ? 1 : 2, piccolo ? "" : "n");
    if (!piccolo) return scriviVoce(f, righe);
    righe.forEach(function (r) { f.rientro([pezzo(spazi(4), 1, 1, "")], pulisci(r.testo.replace(/^\* /, "")), 1, 1, ""); });
  }

  // Tutti i fogli di un ordine. motivo: "nuovo" | "modifica" | "ristampa" | "annullo"
  function componi(ordine, opz) {
    opz = opz || {};
    var o = { motivo: opz.motivo || "nuovo", adesso: opz.adesso || new Date(), colonne: opz.colonne || COLONNE, copia: !!opz.copia };
    var fogli = [];
    REPARTI.forEach(function (r) {
      if (opz.reparto && opz.reparto !== r[0]) return;
      var f = o.motivo === "modifica" && opz.prima ? foglioModifica(opz.prima, ordine, r[0], r[1], o) : foglioIntero(ordine, r[0], r[1], o.motivo === "modifica" ? "nuovo" : o.motivo, o);
      if (f) fogli.push({ reparto: r[0], motivo: f.motivo, colonne: f.col, righe: f.righe });
    });
    return fogli;
  }

  // ---------- quale stampante per chi ----------
  // Si ricorda sull'apparecchio. Oggi pizzeria e cucina escono tutte e due dalla stampante del bar: stesso indirizzo per i due reparti.
  var CHIAVE_IMP = "dodi-ponte-stampanti", CHIAVE_FATTE = "dodi-ponte-comande";
  function ricorda(k) { try { var t = root.localStorage && root.localStorage.getItem(k); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
  function scrivi(k, v) { try { if (root.localStorage) root.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* memoria spenta: vale finché la pagina resta aperta */ } }
  var IMP = null;
  // La prova delle stampanti è una pagina dentro l'app, la cassa arriva da internet: per il browser sono due siti, con due memorie. Quella giusta è dell'app.
  function dallApp() { try { var t = conApp() && typeof root.DodiApp.ricordate === "function" ? root.DodiApp.ricordate() : ""; return t ? JSON.parse(t) : null; } catch (e) { return null; } }
  function impostazioni(nuove) {
    if (!IMP) IMP = dallApp() || ricorda(CHIAVE_IMP) || {};
    if (nuove) {
      Object.keys(nuove).forEach(function (k) { IMP[k] = nuove[k]; }); scrivi(CHIAVE_IMP, IMP);
      try { if (conApp() && typeof root.DodiApp.ricorda === "function") root.DodiApp.ricorda(JSON.stringify(IMP)); } catch (e) { /* resta quella del browser */ }
    }
    return IMP;
  }
  function scelta() { var i = impostazioni(); return !!((i.pizzeria || {}).ip || (i.cucina || {}).ip); }
  function vere() { return conApp() && scelta(); }      // le comande escono davvero

  // ---------- parlare con l'app ----------
  function conApp() { return !!(root.DodiApp && typeof root.DodiApp.chiedi === "function"); }
  var attese = {}, contatore = 0;
  function chiedi(cosa, dati, tempo, avanti) {
    return new Promise(function (ok, no) {
      var id = "d" + (++contatore) + "-" + Date.now();
      var sveglia = setTimeout(function () { delete attese[id]; no(new Error("l'app non risponde")); }, tempo);
      attese[id] = { avanti: avanti, ok: function (r) { clearTimeout(sveglia); delete attese[id]; ok(r); } };
      try { root.DodiApp.chiedi(id, cosa, JSON.stringify(dati || {})); } catch (e) { clearTimeout(sveglia); delete attese[id]; no(e); }
    });
  }
  // le chiama l'app
  function risposta(id, r) { if (attese[id]) attese[id].ok(r || {}); }
  function avanzamento(id, fatti, totale) { if (attese[id] && attese[id].avanti) attese[id].avanti(fatti, totale); }
  function chiSono() { try { return JSON.parse(root.DodiApp.chi()); } catch (e) { return { app: "?", sa: [] }; } }

  // Quello che l'app risponde quando va male, detto alla ragazza
  var ERRORI = {
    spenta: "non risponde: è accesa? Il cavo è attaccato?", occupata: "è occupata da un altro programma: riprova fra poco", carta: "ha finito la carta", coperchio: "ha il coperchio aperto",
    muta: "non dice chi \u00e8: pu\u00f2 essere quella degli scontrini, l\u00ec non mando niente",
    guasta: "segnala un guasto: spegnila e riaccendila", caduta: "si è staccata mentre stampava: guarda se la comanda è uscita", cartameta: "ha finito la carta a metà: cambia il rotolo e guarda se la comanda esce da sola",
    silenzio: "non ha confermato: guarda se la comanda è uscita", fiscale: "è la Epson degli scontrini: lì le comande non si stampano", indirizzo: "ha un indirizzo sbagliato", lontana: "non è nella rete della cassa"
  };
  function detto(r) { return r.codice ? (ERRORI[r.codice] || r.codice) : ""; }
  function frase(chi, r) { var t = ERRORI[r.codice] ? chi + " " + ERRORI[r.codice] : r.codice || chi + " non risponde"; return t.charAt(0).toUpperCase() + t.slice(1) + (/[.?!]$/.test(t) ? "" : "."); }

  // ---------- il modo finto ----------
  // finto.guasto: "" | "carta" | "coperchio" | "spenta" | "incerto"      finto.mostra = false per non disegnare niente
  var finto = { guasto: "", mostra: true, stampate: [] }, casella = null;
  function mandaFinta(foglio) {
    return new Promise(function (ok) {
      setTimeout(function () {
        var g = finto.guasto;
        if (g === "carta" || g === "coperchio" || g === "spenta") return ok({ ok: false, codice: g });
        finto.stampate.push(foglio); if (finto.mostra) mostra(foglio);
        ok(g === "incerto" ? { ok: false, incerto: true, codice: "silenzio" } : { ok: true });
      }, 350);
    });
  }
  function disegna(foglio, larga) {
    var doc = root.document, W = 12, H = 24, bordo = 14, righe = foglio.righe.map(function (r) { return { r: r, a: r.p.reduce(function (m, p) { return Math.max(m, p.a); }, 1) }; });
    var alt = righe.reduce(function (s, x) { return s + x.a * H + (x.a > 1 ? 8 : 4); }, bordo * 2), c = doc.createElement("canvas"), g = c.getContext("2d");
    c.width = foglio.colonne * W + bordo * 2; c.height = alt; c.style.width = larga ? larga + "px" : "100%"; c.style.display = "block";
    c.setAttribute("role", "img"); c.setAttribute("aria-label", foglio.righe.map(function (r) { return r.p.map(function (p) { return p.t; }).join("").trim(); }).filter(Boolean).join(". "));
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.textBaseline = "middle"; g.textAlign = "center";
    var y = bordo;
    righe.forEach(function (x) {
      var largo = x.r.p.reduce(function (s, p) { return s + p.t.length * p.l * W; }, 0), px = bordo + (x.r.c ? (foglio.colonne * W - largo) / 2 : 0);
      x.r.p.forEach(function (p) {
        for (var i = 0; i < p.t.length; i++) {
          var top = y + (x.a - p.a) * H;
          if (p.i) { g.fillStyle = "#000"; g.fillRect(px, top, W * p.l, H * p.a); }
          g.save(); g.translate(px + W * p.l / 2, top + H * p.a / 2); g.scale(p.l, p.a);
          g.font = (p.n ? "bold " : "") + "20px 'DejaVu Sans Mono', 'Roboto Mono', 'Courier New', monospace"; g.fillStyle = p.i ? "#fff" : "#000"; g.fillText(p.t.charAt(i), 0, 1, W); g.restore();
          px += W * p.l;
        }
      });
      y += x.a * H + (x.a > 1 ? 8 : 4);
    });
    return c;
  }
  // La carta finta esce in alto a destra, se ne va da sola e non copre il tasto principale, che sta in basso.
  function mostraIn(elemento) { casella = elemento || null; }
  function mostra(foglio) {
    var doc = root.document; if (!doc || !doc.body) return;
    if (casella) { casella.insertBefore(disegna(foglio), casella.firstChild); return; }
    var pila = doc.getElementById("dodi-carta-finta");
    if (!pila) {
      pila = doc.createElement("div"); pila.id = "dodi-carta-finta";
      pila.style.cssText = "position:fixed;top:8px;right:8px;z-index:60;max-height:70vh;overflow:hidden;pointer-events:none;text-align:right";
      doc.body.appendChild(pila);
    }
    var x = doc.createElement("div"); x.style.cssText = "display:inline-block;vertical-align:top;margin:0 0 8px 8px;box-shadow:0 2px 14px rgba(0,0,0,.6);pointer-events:auto;cursor:pointer;background:#fff";
    x.appendChild(disegna(foglio, 230)); pila.appendChild(x);
    function via() { if (x.parentNode) x.parentNode.removeChild(x); }
    x.onclick = via; setTimeout(via, 12000);
  }

  // ---------- stampare le comande ----------
  // Per ogni ordine e reparto si ricorda l'ultima cosa uscita: così un secondo tocco, o una pagina ricaricata, non ne fa uscire un'altra.
  // Quelle disegnate stanno da un'altra parte: se dopo si sceglie la stampante, non contano come uscite.
  var inCorso = {}, FATTE = null, FATTE_DI = "";
  function fatte() { var k = CHIAVE_FATTE + (vere() ? "" : "-finte"); if (!FATTE || FATTE_DI !== k) { FATTE = ricorda(k) || {}; FATTE_DI = k; } return FATTE; }
  function segna(k, v) {
    var f = fatte(); f[k] = v;
    var chiavi = Object.keys(f); if (chiavi.length > 600) chiavi.sort(function (a, b) { return f[a].t - f[b].t; }).slice(0, chiavi.length - 500).forEach(function (x) { delete f[x]; });
    scrivi(FATTE_DI, f);
  }
  function impronta(t) { var h = 5381; for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0; return h.toString(36); }
  var FERMO = new Date(2000, 0, 1);      // l'ora di stampa non deve cambiare l'impronta
  // l'ultima comanda intera (o l'ultimo annullo) uscita per quel reparto, letta dall'ordine: serve se la memoria dell'apparecchio è vuota
  function ultimaUscita(ordine, reparto) {
    return (ordine.comande || []).filter(function (c) { return c.reparto === reparto && c.ok && (c.motivo === "nuovo" || c.motivo === "annullo"); }).pop() || null;
  }

  function stampaComande(ordine, opz) {
    opz = opz || {};
    var motivo = opz.motivo || "nuovo", imp = impostazioni(), code = {};
    if (motivo === "modifica" && !opz.prima) return Promise.resolve({ ok: false, comande: [], messaggio: "Per la modifica serve l'ordine com'era prima." });
    var fogli = componi(ordine, { motivo: motivo, prima: opz.prima, adesso: FERMO });
    // cambia solo la pizza, ma la comanda della cucina non era mai uscita: esce adesso intera, se no non la fa nessuno
    if (motivo === "modifica") componi(ordine, { motivo: "nuovo", adesso: FERMO }).forEach(function (f) {
      if (maiUscita(f.reparto) && !fogli.some(function (x) { return x.reparto === f.reparto; })) { f.mai = true; fogli.push(f); }
    });
    var lavori = fogli.map(function (f) { return prepara(f.reparto, f); });

    // la prima comanda in quel reparto non è mai arrivata
    function maiUscita(reparto) {
      var m = fatte()[ordine.id + "|" + reparto] || {};
      return !m.nuovo && !ultimaUscita(ordine, reparto) && !!(m.incerta || (ordine.comande || []).some(function (c) { return c.reparto === reparto && !c.ok; }));
    }

    function prepara(reparto, fermo) {
      var k = ordine.id + "|" + reparto, m = fatte()[k] || {}, u = ultimaUscita(ordine, reparto), tipo = fermo.motivo;
      var maiArrivata = (tipo === "modifica" || fermo.mai) && maiUscita(reparto);      // adesso serve intera, non la differenza
      if (maiArrivata) tipo = "nuovo";
      var chiave = k + "|" + (motivo === "modifica" && !maiArrivata ? "modifica|" + impronta(JSON.stringify(fermo.righe)) : tipo);
      if (inCorso[chiave]) return inCorso[chiave];                   // secondo tocco mentre stampa: è la stessa comanda
      var gia = "";
      if (motivo === "nuovo" || maiArrivata) gia = m.nuovo ? (m.annullo > m.nuovo ? "" : m.nuovoQuando) : u && u.motivo === "nuovo" ? u.quando || "prima" : "";
      else if (motivo === "ristampa") gia = m.ultima === chiave && Date.now() - m.t < 4000 ? m.quando : "";
      else gia = m.ultima === chiave ? m.quando : "";
      if (gia) return Promise.resolve({ reparto: reparto, motivo: tipo, quando: gia, ok: true, errore: "", gia: true });

      // dopo un «non si sa» la comanda nuova esce con scritto RISTAMPA: in cucina, se sono due, capiscono che è la stessa
      var copia = m.incerta === chiave, quando = new Date();
      var f = componi(ordine, { motivo: tipo, prima: opz.prima, reparto: reparto, adesso: quando, copia: copia, colonne: (imp[reparto] || {}).colonne })[0];
      // l'app non stampa due volte la stessa chiave: il numero in fondo conta le comande già uscite, così una pagina ricaricata a metà
      // rimanda la stessa chiave (e non ne esce un'altra), mentre una comanda nuova davvero ne ha una diversa
      function stampa() { return manda(f, chiave + "#" + (m.n || 0), ordine.prova === false); }
      var ip = conApp() ? (imp[reparto] || {}).ip || "" : "";
      code[ip] = ip ? (code[ip] || Promise.resolve()).then(stampa) : stampa();      // due comande sulla stessa stampante: una dopo l'altra
      var p = code[ip].then(function (r) {
        var v = fatte()[k] || {}, t = Date.now(), q = isoConFuso(quando);
        if (r.ok || r.incerto) v.n = (v.n || 0) + 1;
        if (r.ok) { v.ultima = chiave; v.t = t; v.quando = q; v.incerta = ""; if (tipo === "nuovo") { v.nuovo = t; v.nuovoQuando = q; } if (tipo === "annullo") v.annullo = t; }
        else { v.t = v.t || t; v.incerta = r.incerto ? chiave : (v.incerta || (tipo === "nuovo" ? "mai" : "")); }
        segna(k, v); delete inCorso[chiave];
        var u = { reparto: reparto, motivo: tipo, quando: q, ok: !!r.ok, errore: r.ok ? "" : frase("La stampante della " + reparto, r) };
        if (r.incerto) u.incerto = true;
        return u;
      });
      inCorso[chiave] = p;
      return p;
    }

    return Promise.all(lavori).then(function (c) {
      return { ok: c.every(function (x) { return x.ok; }), comande: c, messaggio: c.length ? c.filter(function (x) { return !x.ok; }).map(function (x) { return x.errore; }).join(" ") : "Niente da stampare." };
    });
  }

  function manda(foglio, chiave, ordineVero) {
    if (!conApp() || (!scelta() && !ordineVero)) return mandaFinta(foglio);
    var s = impostazioni()[foglio.reparto];
    if (!s || !s.ip) return Promise.resolve({ ok: false, codice: "La stampante della " + foglio.reparto + " non è ancora scelta" });
    return chiedi("stampa", { chiave: chiave, ip: s.ip, porta: s.porta || 9100, righe: foglio.righe }, 45000)
      .catch(function () { return { ok: false, incerto: true, codice: "silenzio" }; });
  }

  // ---------- lo stato ----------
  // Da chiedere all'apertura e quando qualcosa va storto, non di continuo: la Epson la usa anche DISH.
  function stato() {
    if (!conApp()) {
      var g = finto.guasto, male = g === "carta" || g === "coperchio" || g === "spenta";
      return Promise.resolve({ comande: { ok: !male, messaggio: male ? frase("La stampante delle comande", { codice: g }) : "Stampante finta" }, fiscale: { ok: !male, messaggio: male ? frase("La Epson", { codice: g }) : "Epson finta" } });
    }
    if (!scelta()) return Promise.resolve({ comande: { ok: false, messaggio: "Stampante non ancora scelta: le comande si vedono qui e non esce niente." }, fiscale: { ok: false, messaggio: "La Epson non è ancora scelta." } });
    var imp = impostazioni(), viste = {}, reparti = ["pizzeria", "cucina"].filter(function (r) { var ip = (imp[r] || {}).ip; if (!ip) return true; if (viste[ip]) return false; viste[ip] = true; return true; });
    var comande = Promise.all(reparti.map(function (r) {
      if (!(imp[r] || {}).ip) return { ok: false, messaggio: "La stampante della " + r + " non è ancora scelta." };
      return chiedi("statoComande", { ip: imp[r].ip, porta: imp[r].porta || 9100 }, 15000).then(function (x) { return { ok: !!x.ok, messaggio: x.ok ? "" : frase("La stampante della " + r, x) }; },
        function () { return { ok: false, messaggio: "L'app non risponde." }; });
    })).then(function (t) { return { ok: t.every(function (x) { return x.ok; }), messaggio: t.map(function (x) { return x.messaggio; }).filter(Boolean).join(" ") || "Pronte" }; });
    var fiscale = !(imp.fiscale || {}).ip ? Promise.resolve({ ok: false, messaggio: "La Epson non è ancora scelta." }) : statoEpson(imp.fiscale.ip).then(function (x) { return { ok: x.ok, messaggio: x.messaggio }; });
    return Promise.all([comande, fiscale]).then(function (t) { return { comande: t[0], fiscale: t[1] }; });
  }

  // ---------- lo scontrino ----------
  function fogliettoFinto(ordine, r, tipo) {
    var f = new Foglio("conto", "scontrino");
    f.fascia("SCONTRINO FINTO - NON VALE", 1, 1).testo("PIZZA DA DODI", 2, 2, "n", true).vuota();
    r.righe.forEach(function (x) { var imp = ((x.qta * x.prezzo) / 100).toFixed(2).replace(".", ","), n = (x.qta > 1 ? x.qta + " x " : "") + x.descrizione; n = n.slice(0, 41 - imp.length); f.riga([pezzo(n + spazi(42 - n.length - imp.length) + imp, 1, 1, "")]); });
    f.vuota().testo("TOTALE " + (r.totale / 100).toFixed(2).replace(".", ","), 2, 2, "n").testo(tipo === "carta" ? "Pagamento elettronico" : "Contanti", 1, 1, "");
    if (ordine.numero) f.testo("Ordine " + ordine.numero, 1, 1, "");
    return { reparto: "conto", motivo: "scontrino", colonne: 42, righe: f.righe };
  }
  function scontrino(ordine, opz) {
    opz = opz || {};
    var S = moduloScontrino(), no = function (t) { return Promise.resolve({ ok: false, incerto: false, numero: null, chiusura: null, data: "", ora: "", importo: null, errore: t }); };
    if (!S) return no("Manca scontrino.js.");
    if (!conApp()) {
      finto.epson = finto.epson || S.finta(finto); finto.memoria = finto.memoria || S.memoria("dodi-scontrini-finti");
      return S.emetti(ordine, { tipo: opz.tipo, trasporto: finto.epson, memoria: finto.memoria, finto: true, attese: { verifiche: [300, 300, 300] } }).then(function (e) {
        if (e.ok && finto.mostra && !e.disegnato && !S.righe(ordine).errore) { mostra(fogliettoFinto(ordine, S.righe(ordine), opz.tipo)); }
        return e;
      });
    }
    if ((chiSono().sa || []).indexOf("fiscale") < 0) return no("Questa app non sa fare gli scontrini: falli da DISH.");
    var ip = (impostazioni().fiscale || {}).ip;
    if (!ip) return no("La Epson non è ancora scelta.");
    return S.emetti(ordine, { tipo: opz.tipo, impostazioni: impostazioni().fisco, trasporto: function (testo, attesa) {
      return chiedi("fiscale", { ip: ip, testo: testo, attesa: attesa }, attesa + 6000).then(function (r) {
        if (r.ok) return { testo: r.testo };
        var e = new Error(r.codice || "silenzio"); e.partita = r.partita !== false; throw e;        // «partita: false» lo dice l'app solo se non si è neanche collegata
      });
    } });
  }
  // quando lo scontrino è «incerto»: chi guarda la carta dice se è uscito
  function scontrinoGuardato(ordine, uscito, numero) { var S = moduloScontrino(); return S.guardato(ordine, uscito, numero, conApp() ? null : { memoria: finto.memoria }); }

  // ---------- per la schermata di prova (stampanti.html) ----------
  function cerca(avanti) {
    if (conApp()) return chiedi("cerca", {}, 120000, avanti);
    return new Promise(function (ok) {
      var n = 0, t = setInterval(function () {
        n += 32; if (avanti) avanti(Math.min(n, 254), 254);
        if (n < 254) return;
        clearInterval(t);
        ok({ ok: true, finta: true, reti: [{ nome: "finta", ip: "192.168.77.10", base: "192.168.77" }], provati: 254, secondi: 1.6, trovati: [
          { ip: "192.168.77.1", porte: [80], mac: "", marca: "" }, { ip: "192.168.77.21", porte: [9100, 80, 443, 8008], mac: "64:EB:8C:00:00:21", marca: "Epson" },
          { ip: "192.168.77.22", porte: [9100], mac: "", marca: "" }, { ip: "192.168.77.23", porte: [80, 443, 9100], mac: "00:26:AB:00:00:23", marca: "Epson" }] });
      }, 200);
    });
  }
  // Il foglietto di prova dice anche da che indirizzo esce: così dalla foto si capisce quale stampante sta dove. Le righe A e B sono gli stessi
  // accenti con due tabelle di lettere diverse; l'ultima riga è lunga 48 lettere: se va a capo la carta ne porta 42.
  function foglioProva(ip, adesso) {
    var f = new Foglio("prova", "prova"), d = adesso || new Date(), acc = "perch\u00e9 caff\u00e8 gi\u00e0 cos\u00ec pi\u00f9 per\u00f2 \u00c0\u00c8\u00c9\u00cc\u00d2\u00d9";
    f.testo("PROVA CASSA DODI", 2, 2, "n").testo(ip, 2, 2, "n");
    f.testo(due(d.getDate()) + "/" + due(d.getMonth() + 1) + "/" + d.getFullYear() + "  " + due(d.getHours()) + ":" + due(d.getMinutes()), 1, 2, "n");
    f.riga([pezzo("A: " + acc, 1, 1, "")]); f.riga([pezzo("B: " + acc, 1, 1, "")]); f.righe[f.righe.length - 1].tab = 1252;
    f.riga([pezzo("+", 2, 2, "n"), pezzo(" AGGIUNTA    ", 1, 2, "n"), pezzo("-", 2, 2, "ni"), pezzo(" TOLTA", 1, 2, "n")]);
    f.riga([pezzo("123456789012345678901234567890123456789012345678", 1, 1, "")]);
    return { reparto: "prova", motivo: "prova", colonne: 42, righe: f.righe };
  }
  function prova(ip, porta) {
    var f = foglioProva(ip);
    if (!conApp()) { f.colonne = 48; return mandaFinta(f).then(function (r) { r.finta = true; r.modello = "finta"; r.messaggio = detto(r); return r; }); }
    return chiedi("stampa", { chiave: "prova|" + ip + "|" + Date.now(), ip: ip, porta: porta || 9100, righe: f.righe, chi: true }, 45000)
      .catch(function () { return { ok: false, incerto: true, codice: "silenzio" }; }).then(function (r) { r.messaggio = detto(r); return r; });
  }

  // «Come sta la Epson»: solo queryPrinterStatus, le due domande di stato della guida. Qui si traducono le risposte.
  function data8(t) { return /^\d{8}$/.test(t || "") ? t.slice(6) + "/" + t.slice(4, 6) + "/" + t.slice(0, 4) : (t || "?"); }
  function spiegaEpson(r) {
    var u = { ok: false, messaggio: "", righe: [] };
    if (!r || !r.ok) { u.messaggio = frase("La Epson", r || {}); if (r && r.http) u.righe.push("web: risposta " + r.http); return u; }
    var b = r.base || {}, t = r.rt || {}, c = /^[0-9A-B]{5}$/.test(b.printerStatus || b.fpStatus || "") ? (b.printerStatus || b.fpStatus) : "";
    var carta = { "0": "carta ok", "2": "carta quasi finita", "3": "carta finita o coperchio aperto" }[c.charAt(0)] || "carta ?", doc = c.charAt(3) === "1" ? "nessuno scontrino aperto" : c ? "c'è un documento aperto" : "documento ?";
    u.ok = !!c && c.charAt(0) !== "3" && c.charAt(0) !== "4";
    u.messaggio = u.ok ? "La Epson risponde: " + carta + ", " + doc + "." : c ? "La Epson risponde ma è ferma: " + carta + "." : b.code === "FP_NO_ANSWER" ? "La Epson c'è, ma la parte degli scontrini non risponde a noi." : "La Epson risponde, ma in modo strano.";
    if (!c) u.righe.push("codice " + (b.code || "?") + " \u00b7 stato " + (b.status || "?") + " \u00b7 riuscita " + (b.success || "?") + " \u00b7 web " + (r.http || "?"));
    u.righe.push("cifre " + (c || "?") + " \u00b7 firmware " + (b.cpuRel || "?") + " \u00b7 memoria " + (b.mfRel || "?") + " (" + (b.mfStatus || "?") + ")");
    if (t.rtMainStatus || t.rtDailyOpen) {
      u.righe.push("telematico " + (t.rtType || "") + " " + (t.rtMainStatus || "?") + "/" + (t.rtSubStatus || "?") + " \u00b7 giornata " + (t.rtDailyOpen === "1" ? "aperta" : t.rtDailyOpen === "0" ? "chiusa" : "?"));
      u.righe.push("file da mandare " + (t.rtFileToSend || "?") + " \u00b7 vecchi " + (t.rtOldFileToSend || "?") + " \u00b7 scartati " + (t.rtFileRejected || "?") + " \u00b7 certificato fino al " + data8(t.rtExpiryCD));
    }
    return u;
  }
  function statoEpson(ip) {
    if (!conApp()) return new Promise(function (ok) { setTimeout(function () {
      ok(spiegaEpson(finto.guasto === "spenta" ? { ok: false, codice: "spenta" } : { ok: true, base: { printerStatus: finto.guasto === "carta" ? "30110" : "00110", cpuRel: "finto", mfRel: "finta", mfStatus: "0" }, rt: { rtType: "M", rtMainStatus: "02", rtSubStatus: "08", rtDailyOpen: "1", rtFileToSend: "0", rtOldFileToSend: "0", rtFileRejected: "0", rtExpiryCD: "20310115" } }));
    }, 400); });
    return chiedi("statoEpson", { ip: ip }, 30000).then(spiegaEpson, function () { return spiegaEpson({ ok: false, codice: "l'app non risponde" }); });
  }

  root.DodiPonte = {
    versione: VERSIONE, stato: stato, stampaComande: stampaComande, scontrino: scontrino, scontrinoGuardato: scontrinoGuardato, impostazioni: impostazioni,
    componi: componi, disegna: disegna, mostraIn: mostraIn, finto: finto, cerca: cerca, prova: prova, statoEpson: statoEpson, app: function () { return conApp() ? chiSono() : null; },
    _risposta: risposta, _avanti: avanzamento, _aCapo: aCapo, _pulisci: pulisci, _differenze: differenze, _foglioProva: foglioProva, _spiegaEpson: spiegaEpson,
    _dimentica: function () { FATTE = null; FATTE_DI = ""; IMP = null; inCorso = {}; }            // solo per le prove: come se la pagina si ricaricasse
  };
  Object.defineProperty(root.DodiPonte, "modo", { get: function () { return vere() ? "app" : "finto"; } });
  if (inNodo) module.exports = root.DodiPonte;
})(typeof self !== "undefined" ? self : this);
