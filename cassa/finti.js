/* Cassa Dodi — i pezzi finti: window.DodiFinti.
   Fa la parte dell'orecchio e dell'archivio finché non arrivano quelli veri (cassa/orecchio.js e cassa/dati.js), con gli stessi nomi di dev/REGOLE.txt, punto 4.
   Quando quelli veri ci sono, questo file non li tocca: restano solo le telefonate finte, che la schermata usa in prova.
   Le stampanti finte non sono qui: le ha già dentro cassa/ponte.js.

   Clienti, numeri e ordini qui dentro sono tutti inventati.

     DodiFinti.telefonate            l'elenco: { id, titolo, guarda, parti: [{ fonte, chiama, testo }] }
     DodiFinti.recita(id, { passo }) fa partire una telefonata, parola per parola (passo = millisecondi fra una parola e l'altra)
     DodiFinti.ferma()
     DodiFinti.riempi()              mette in elenco una serata inventata
     DodiFinti.svuota()              ricomincia da capo
     DodiFinti.guasti                { archivio: "" | "rotto" | "muto", rete: "" | "staccata", orecchio: "" | "fermo" }   per provare quando va male
     DodiFinti.adesso()              l'ora finta: la prova comincia sempre alle 19:40, così si vedono ritardi e ore piene a qualunque ora la si apra */
(function (root) {
  "use strict";
  var F = {}, CHIAVE = "dodi-finti", PARTENZA = [19, 40];
  function due(n) { return (n < 10 ? "0" : "") + n; }
  function copia(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function campanelli() {
    var chi = {};
    return { quando: function (cosa, fn) { (chi[cosa] = chi[cosa] || []).push(fn); }, suona: function (cosa, dato) { (chi[cosa] || []).slice().forEach(function (fn) { try { fn(dato); } catch (e) { if (root.console) console.error(e); } }); } };
  }
  function ricorda() { try { var t = root.localStorage.getItem(CHIAVE); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
  function scrivi() { try { root.localStorage.setItem(CHIAVE, JSON.stringify(M)); } catch (e) { /* memoria spenta: vale finché la pagina è aperta */ } }

  // ---------- l'orologio finto ----------
  function giornoDi(d) { var x = new Date(d.getTime() - 5 * 3600000); return x.getFullYear() + "-" + due(x.getMonth() + 1) + "-" + due(x.getDate()); }
  function scartoNuovo() { var v = new Date(), f = new Date(v.getFullYear(), v.getMonth(), v.getDate(), PARTENZA[0], PARTENZA[1], 0); if (v.getHours() < 5) f = new Date(f.getTime() - 86400000); return f.getTime() - v.getTime(); }
  var M = ricorda();
  function daCapo() { M = { nato: Date.now(), scarto: scartoNuovo(), ordini: {}, clienti: copia(CLIENTI), finiti: ["FRIARIELLI"], numero: 0, pieno: false }; }
  F.adesso = function () { return new Date(Date.now() + (M ? M.scarto : 0)); };

  // ---------- clienti inventati ----------
  var CLIENTI = {
    c1: { id: "c1", nome: "Giuseppe", telefono: "333 000 0001", nota: "", solito: "due margherite | una diavola con funghi | una coca cola grande", ultimo: [7, "due margherite | una diavola con funghi | una coca cola grande"], persi: [[21, "20:00"]] },
    c2: { id: "c2", nome: "Laura", telefono: "333 000 0002", nota: "", solito: "una capricciosa | una tonno e cipolla", ultimo: [12, "una capricciosa | una tonno e cipolla | una fanta"], persi: [] },
    c3: { id: "c3", nome: "Paolo", telefono: "333 000 0003", nota: "", solito: "un mezzo metro met\u00e0 margherita met\u00e0 salsiccia", ultimo: [4, "un mezzo metro met\u00e0 margherita met\u00e0 salsiccia"], persi: [] },
    c4: { id: "c4", nome: "Giuseppe Prova", telefono: "333 000 0004", nota: "", solito: null, ultimo: [40, "un dodi burger con patatine fritte"], persi: [] },
    c5: { id: "c5", nome: "Elena", telefono: "333 000 0005", nota: "", solito: "una 4 stagioni | una margherita", ultimo: [9, "una quattro stagioni | una margherita"], persi: [[16, "19:30"], [30, "20:15"]] }
  };
  function righeDa(frase, modo) { return root.DodiListino.conto({ righe: root.DodiCervello.capisci(frase).righe.map(root.DodiCervello.vera), modo: modo || "asporto" }); }
  function uuid() {
    var b = [], i; try { b = Array.prototype.slice.call(root.crypto.getRandomValues(new Uint8Array(16))); } catch (e) { for (i = 0; i < 16; i++) b.push(Math.floor(Math.random() * 256)); }
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    return b.map(function (x, k) { return (k === 4 || k === 6 || k === 8 || k === 10 ? "-" : "") + ("0" + x.toString(16)).slice(-2); }).join("");
  }
  function ordineFinto(o) {
    var c = righeDa(o.frase, o.modo), d = new Date(F.adesso().getTime() + (o.fatto || -40) * 60000);
    return { id: uuid(), numero: o.numero || null, giorno: giornoDi(F.adesso()), creato: d.toISOString(), modificato: d.toISOString(), canale: o.canale || "telefono", modo: o.modo || "asporto",
      cliente: { id: null, nome: o.nome, telefono: "" }, ora: o.ora || "", righe: c.righe.map(function (r, i) { r.id = r.id || "r" + i; r.aMano = false; return r; }), nota: "", totale: c.totale, stato: "confermato",
      comande: [{ reparto: "pizzeria", motivo: "nuovo", quando: d.toISOString(), ok: true, errore: "" }], pagamento: o.pagato ? { tipo: o.pagato, importo: c.totale, quando: d.toISOString() } : null, scontrino: o.pagato ? { ok: true, incerto: false, numero: 40 } : null,
      ritirato: null, voce: { sentito: "", tocchi: 0, corrette: 0 }, prova: true, finto: true };
  }
  // la serata che si trova aprendo la prova: due in ritardo, un quarto d'ora pieno, uno già pagato
  var SERATA = [
    { nome: "Sara", ora: "19:25", frase: "due margherite | una quattro stagioni" }, { nome: "Fabio", ora: "19:35", frase: "due dodi burger con patatine fritte | due patatine fritte | due coca cola" },
    { nome: "Irene", ora: "19:45", frase: "una capricciosa | una margherita con patatine" }, { nome: "Carlo", ora: "20:00", frase: "un mezzo metro met\u00e0 margherita met\u00e0 diavola | una coca cola grande" },
    { nome: "Silvia", ora: "20:00", frase: "tre margherite | una napoli" }, { nome: "Enrico", ora: "20:00", canale: "banco", pagato: "contanti", frase: "un chicken burger con anelli di cipolla" },
    { nome: "Calcetto", ora: "20:15", frase: "sei margherite | quattro diavola | due wurstel e patatine" }, { nome: "Anna", ora: "20:15", frase: "quattro margherite | due boscaiola | due verdure grigliate" },
    { nome: "Mattia", ora: "20:30", frase: "due mezzi metri margherita | tre nuggets" }, { nome: "Lucia", ora: "20:45", frase: "una regina margherita | una vecchia modena | due patatine fritte" },
    { nome: "Gabriele", ora: "21:15", frase: "un burger edolo con patatine fritte e una bock | una piadina crudo" }
  ];
  F.riempi = function () {
    SERATA.forEach(function (s) { s.numero = ++M.numero; var o = ordineFinto(s); M.ordini[o.id] = o; });
    M.pieno = true; scrivi(); datiB.suona("ordini", {});
  };
  F.svuota = function () { F.ferma(); daCapo(); F.riempi(); try { Object.keys(root.localStorage).forEach(function (k) { if (/^dodi-(ponte-comande-finte|scontrini-finti)$/.test(k)) root.localStorage.removeItem(k); }); } catch (e) { /* niente memoria, niente da togliere */ } datiB.suona("finiti", M.finiti.slice()); };

  // ---------- l'archivio finto ----------
  var datiB = campanelli();
  F.guasti = { archivio: "", rete: "", orecchio: "" };
  function lento(fn) {
    return new Promise(function (ok, no) {
      if (F.guasti.archivio === "muto") return;                                   // non risponde mai
      setTimeout(function () { if (F.guasti.archivio === "rotto") return no(new Error("archivio rotto")); try { ok(fn()); } catch (e) { no(e); } }, 40);
    });
  }
  function ordineDi(cl, gg, frase) { var d = new Date(F.adesso().getTime() - gg * 86400000), c = righeDa(frase); return { id: cl.id + "-" + gg, giorno: giornoDi(d), ora: "20:00", modo: "asporto", cliente: { id: cl.id, nome: cl.nome, telefono: cl.telefono }, righe: c.righe, totale: c.totale, stato: "confermato" }; }
  function soloCliente(c) { return { id: c.id, nome: c.nome, telefono: c.telefono, nota: c.nota }; }
  function cifre(t) { return String(t || "").replace(/\D/g, "").replace(/^39(?=\d{9,})/, ""); }
  var dati = {
    finto: true,
    apri: function () { return lento(function () { if (!M || giornoDi(new Date(M.nato)) !== giornoDi(new Date()) || F.adesso().getHours() >= 23) daCapo(); if (!M.pieno) F.riempi(); scrivi(); return true; }); },
    salvaOrdine: function (o) {
      return lento(function () {
        var x = copia(o), p = M.ordini[x.id];
        if (!x.numero) x.numero = p && p.numero ? p.numero : x.stato === "confermato" ? ++M.numero : null;
        x.modificato = F.adesso().toISOString(); M.ordini[x.id] = x; scrivi(); setTimeout(function () { datiB.suona("ordini", { id: x.id }); }, 0);
        return copia(x);
      });
    },
    ordiniDelGiorno: function (g) { return lento(function () { return Object.keys(M.ordini).map(function (k) { return copia(M.ordini[k]); }).filter(function (o) { return o.giorno === g; }); }); },
    cercaClienti: function (q) {
      return lento(function () {
        var n = String(q.nome || "").toLowerCase(), t = cifre(q.telefono);
        return Object.keys(M.clienti).map(function (k) { return M.clienti[k]; }).filter(function (c) { return t ? cifre(c.telefono).indexOf(t) >= 0 : n && c.nome.toLowerCase().indexOf(n) === 0; }).slice(0, 5).map(soloCliente);
      });
    },
    schedaCliente: function (id) {
      return lento(function () {
        var c = M.clienti[id]; if (!c) return null;
        return { cliente: soloCliente(c), ultimi: c.ultimo ? [ordineDi(c, c.ultimo[0], c.ultimo[1])] : [], solito: c.solito ? ordineDi(c, c.ultimo[0], c.solito) : null,
          nonRitirati: (c.persi || []).map(function (p) { return { giorno: giornoDi(new Date(F.adesso().getTime() - p[0] * 86400000)), ora: p[1] }; }) };
      });
    },
    salvaCliente: function (c) { return lento(function () { var id = c.id || "n" + (Object.keys(M.clienti).length + 1), v = M.clienti[id] || { id: id, solito: null, ultimo: null, persi: [] }; v.nome = c.nome; v.telefono = c.telefono; v.nota = c.nota || ""; M.clienti[id] = v; scrivi(); return soloCliente(v); }); },
    carico: function (g) {
      return lento(function () {
        var out = {};
        Object.keys(M.ordini).forEach(function (k) {
          var o = M.ordini[k]; if (o.giorno !== g || o.stato !== "confermato" || !o.ora) return;
          var h = o.ora.split(":"), q = h[0] + ":" + due(Math.floor(+h[1] / 15) * 15), c = out[q] = out[q] || { pizze: 0, burger: 0 };
          o.righe.forEach(function (r) { if (r.cat === "pizza" || r.cat === "calzone") c.pizze += r.qta; if (r.cat === "mezzometro") c.pizze += r.qta * 2; if (r.cat === "burger") c.burger += r.qta; });
        });
        return out;
      });
    },
    finiti: function () { return lento(function () { return M.finiti.slice(); }); },
    segnaFinito: function (n) { return lento(function () { if (M.finiti.indexOf(n) < 0) M.finiti.push(n); scrivi(); datiB.suona("finiti", M.finiti.slice()); }); },
    togliFinito: function (n) { return lento(function () { M.finiti = M.finiti.filter(function (x) { return x !== n; }); scrivi(); datiB.suona("finiti", M.finiti.slice()); }); },
    quando: datiB.quando
  };
  F.dati = dati;
  F.chiama = function (tel) { var c = Object.keys(M.clienti).map(function (k) { return M.clienti[k]; }).filter(function (x) { return cifre(x.telefono) === cifre(tel); })[0]; datiB.suona("chiamata", { telefono: tel, cliente: c ? soloCliente(c) : null, quando: new Date().toISOString() }); };
  F.rete = function (ok) { F.guasti.rete = ok ? "" : "staccata"; datiB.suona("rete", { ok: ok }); };

  // ---------- l'orecchio finto ----------
  var orB = campanelli(), giro = null, conta = 0;
  F.orecchio = {
    finto: true, quando: orB.quando, spegni: function () { F.ferma(); },
    accendi: function () { return new Promise(function (ok, no) { if (F.guasti.orecchio) { orB.suona("stato", { ok: false, messaggio: "Il microfono non sente.", ritardo: 0 }); no(new Error("fermo")); } else { orB.suona("stato", { ok: true, messaggio: "", ritardo: 0 }); ok(); } }); },
    inizia: function () { if (F.guasti.orecchio) { orB.suona("stato", { ok: false, messaggio: "Il microfono non sente.", ritardo: 0 }); return; } F.ferma(); giro = { id: "tasto" + (++conta), vivo: true, tasto: true }; orB.suona("inizio", { id: giro.id, fonte: "tasto", sicurezza: 1 }); },
    finisci: function () { if (!giro) return; var g = giro; giro = null; g.vivo = false; orB.suona("fine", { id: g.id, motivo: "tasto" }); }
  };
  F.fermaOrecchio = function (si) { F.guasti.orecchio = si ? "fermo" : ""; if (si) F.ferma(); orB.suona("stato", { ok: !si, messaggio: si ? "Il microfono non sente." : "", ritardo: 0 }); };
  var insieme = [];
  F.ferma = function () { if (giro) { var g = giro; giro = null; g.vivo = false; } insieme.forEach(function (x) { x.vivo = false; }); insieme = []; };
  // due persone che ordinano nello stesso momento, una per lato del microfono: ogni ordine va per conto suo
  function insiemeParti(t, passo) {
    t.parti.forEach(function (p, i) {
      var g = { id: t.id + "-" + (++conta), vivo: true }, parole = p.testo.split(/\s+/).filter(Boolean), n = 0; insieme.push(g);
      function avanti() {
        if (!g.vivo) return; n++; var fine = n >= parole.length;
        orB.suona("parole", { id: g.id, testo: parole.slice(0, n).join(" "), definitivo: fine, fonte: p.fonte, lato: p.lato, nomiIncerti: p.nomiIncerti || [] });
        if (!fine) return void setTimeout(avanti, parole[n - 1] === "|" ? passo * 2 : passo);
        setTimeout(function () { if (!g.vivo) return; g.vivo = false; orB.suona("fine", { id: g.id, motivo: "saluto", fonte: p.fonte, lato: p.lato }); }, passo * 2);
      }
      setTimeout(function () { if (!g.vivo) return; orB.suona("inizio", { id: g.id, fonte: p.fonte, sicurezza: 0.9, lato: p.lato }); setTimeout(avanti, passo); }, i * passo * 3);
    });
  }
  function parti(t, i, passo) {
    var p = t.parti[i]; if (!p) return;
    var g = giro = { id: t.id + "-" + (++conta), vivo: true }, parole = p.testo.split(/\s+/).filter(Boolean), n = 0;
    if (p.chiama) F.chiama(p.chiama);
    function avanti() {
      if (!g.vivo) return;
      n++; var fine = n >= parole.length;
      orB.suona("parole", { id: g.id, testo: parole.slice(0, n).join(" "), definitivo: fine });
      if (!fine) { setTimeout(avanti, parole[n - 1] === "|" ? passo * 2 : passo); return; }
      setTimeout(function () { if (!g.vivo) return; g.vivo = false; if (giro === g) giro = null; orB.suona("fine", { id: g.id, motivo: "saluto" }); if (t.parti[i + 1]) setTimeout(function () { parti(t, i + 1, passo); }, passo * 3); }, passo * 2);
    }
    setTimeout(function () {
      if (!g.vivo) return;
      orB.suona("inizio", { id: g.id, fonte: p.fonte, sicurezza: p.sicurezza || 0.9 });
      setTimeout(avanti, passo);
      // squilla il telefono mentre si parla: la seconda parte comincia prima che finisca la prima
      if (p.interrotta) setTimeout(function () { if (!g.vivo) return; g.vivo = false; orB.suona("fine", { id: g.id, motivo: "silenzio" }); parti(t, i + 1, passo); }, passo * (parole.length + 5));
    }, p.chiama ? passo * 4 : 0);
  }
  F.recita = function (id, opz) {
    var t = F.telefonate.filter(function (x) { return x.id === id; })[0]; if (!t) return;
    F.ferma(); if (t.insieme) insiemeParti(t, (opz && opz.passo) || 330); else parti(t, 0, (opz && opz.passo) || 330);
  };

  // «|» è una pausa. Dentro c'è anche la ragazza che chiede, come la sente il microfono
  F.telefonate = [
    { id: "insieme", insieme: true, titolo: "Due ragazze insieme: telefono e banco", guarda: "Al banco ha toccato \u00abAscolta\u00bb. Due ordini si scrivono insieme. La coca \u00e8 finita in quello del banco ma era del telefono: toccala, poi \u00abSposta\u00bb.",
      parti: [{ fonte: "telefono", lato: "sinistra", nomiIncerti: ["conti"], testo: "dodi buonasera | vorrei due capricciose e una boscaiola | per che ora | per le otto trenta | a che nome | a nome conti | sono ventotto e cinquanta | va bene grazie ciao" },
        { fonte: "banco", lato: "destra", testo: "dimmi pure | cosa c'\u00e8 nella gustosa | pancetta friarielli e stracchino | allora una gustosa e due margherite | e una coca cola | per che ora | tra una mezz'ora | a nome marta | perfetto grazie" }] },
    { id: "semplice", titolo: "Telefono, facile", guarda: "Tre tocchi: Conferma, il nome, Contanti.",
      parti: [{ fonte: "telefono", testo: "dodi buonasera | si buonasera vorrei due margherite e una capricciosa senza prosciutto | per che ora | per le otto e mezza | a che nome | a nome marco | va bene grazie ciao" }] },
    { id: "banco", titolo: "Al banco, dopo \u00abAscolta\u00bb: burger, patate e coca", guarda: "Diventa men\u00f9 completo da solo. Si paga subito.",
      parti: [{ fonte: "banco", testo: "dimmi pure | ciao un dodi burger senza cipolla | con patatine fritte e una coca | altro | no basta cos\u00ec | il nome | tommaso | perfetto" }] },
    { id: "modifiche", titolo: "Telefono, tante modifiche", guarda: "Alle 20:15 il forno \u00e8 pieno: propone 20:30.",
      parti: [{ fonte: "telefono", testo: "dodi buonasera | allora una capricciosa senza carciofi con salsiccia | una tonno e cipolla ben cotta | una margherita con doppia mozzarella | e una diavola tagliata | per le otto e un quarto | alle otto e un quarto siamo pieni | va bene per le otto e mezza | s\u00ec | a nome elena | grazie arrivederci" }] },
    { id: "mezzometro", titolo: "Mezzo metro a tre gusti", guarda: "Il prezzo lo fa da solo, contando gli ingredienti.",
      parti: [{ fonte: "telefono", testo: "dodi buonasera | vorrei un mezzo metro | un terzo margherita un terzo salsiccia e patatine un terzo quattro formaggi | e una coca cola grande | per le nove meno un quarto | nome paolo | ciao" }] },
    { id: "ripensa", titolo: "Cambia idea mentre ordina", guarda: "La diavola sparisce, l'ora cambia.",
      parti: [{ fonte: "telefono", testo: "dodi buonasera | una diavola e due marinare | no la diavola no | una quattro stagioni | per le otto | anzi per le otto e mezza | a nome laura | grazie" }] },
    { id: "solito", titolo: "Giuseppe, cliente conosciuto", guarda: "Squilla il suo numero: tocca \u00abIl solito?\u00bb.",
      parti: [{ fonte: "telefono", chiama: "333 000 0001", testo: "dodi buonasera | ciao sono giuseppe il solito per favore | per le nove | perfetto a dopo ciao" }] },
    { id: "finito", titolo: "Chiede i friarielli, che sono finiti", guarda: "La riga gialla in basso lo dice.",
      parti: [{ fonte: "telefono", testo: "dodi buonasera | una salsiccia con friarielli e una margherita | per le nove meno un quarto | a nome chiara | ciao" }] },
    { id: "chiacchiere", titolo: "Chiacchiere in mezzo", guarda: "In comanda va solo l'ordine.",
      parti: [{ fonte: "telefono", testo: "dodi buonasera | ciao come va tutto bene | s\u00ec grazie e tu | qui piove da ieri | allora volevo tre margherite | ma hai visto la partita | no guarda lasciamo stare | e un chicken burger con anelli di cipolla | va bene | per le otto e mezza | a nome davide | ciao grazie buona serata" }] },
    { id: "due", titolo: "Uno al banco e squilla il telefono", guarda: "Al banco ha toccato \u00abAscolta\u00bb. Quando squilla, quello al banco resta in alto, in sospeso.",
      parti: [{ fonte: "banco", interrotta: true, testo: "dimmi pure | un chicken burger | e delle patatine fritte" }, { fonte: "telefono", testo: "dodi buonasera | una quattro formaggi e una napoli | per le nove | a nome stefano | grazie ciao" }] },
    { id: "sbaglia", titolo: "La voce capisce male", guarda: "Voleva due margherite, non marinare, e la coca non l'ha sentita: correggi mentre parla.",
      parti: [{ fonte: "telefono", testo: "dodi buonasera | due marinare | e una napoli senza acciughe | poi un dodi burger con patatine fritte | per le otto e mezza | a nome federica | allora ripeto due margherite una napoli senza acciughe un dodi burger con patatine fritte e una coca | s\u00ec giusto | grazie" }] },
    { id: "sala", titolo: "Mangiano qui", guarda: "Tocca \u00abSala\u00bb: cambiano i prezzi. Si paga subito.",
      parti: [{ fonte: "banco", testo: "dimmi pure | due margherite e una diavola | mangiate qui | s\u00ec qui | due coca cola e un'acqua frizzante | il nome | giulia | grazie" }] },
    { id: "dopo", titolo: "Aggiunge una cosa a ordine chiuso", guarda: "Conferma appena dice il nome: la coca arriva dopo.",
      parti: [{ fonte: "telefono", testo: "dodi buonasera | due wurstel e patatine | per le nove | a nome simone | va bene perfetto | | | | | ah scusa anche una coca cola | s\u00ec certo | grazie ciao" }] }
  ];

  // ---------- chi scrive su WhatsApp ----------
  F.messaggi = [
    { id: "w-facile", titolo: "Ordine in un messaggio", guarda: "Una scheda verde in alto: guardala e tocca \u00abConferma e rispondi\u00bb.", nome: "Marco", numero: "+39 333 000 0011", testi: ["Ciao vorrei 2 margherite e 1 diavola per le 20:45, grazie Marco"] },
    { id: "w-pezzi", titolo: "Ordine a pezzi, in tre messaggi", guarda: "Diventa un ordine solo.", nome: "Chiara B.", numero: "", testi: ["Buonasera!", "2 capricciose senza funghi\n1 dodi burger + patatine", "per le 20.30 se riuscite"] },
    { id: "w-conta", titolo: "Scrive 3 pizze ma ne elenca 2", guarda: "Lo dice in giallo sopra l'ordine.", nome: "+39 333 000 0012", numero: "+39 333 000 0012", testi: ["ciao 3 pizze per le 21: margherita, tonno e cipolla. Rossi"] },
    { id: "w-solito", titolo: "Scrive un cliente conosciuto", guarda: "Dal numero si riconosce e compare \u00abIl solito?\u00bb.", nome: "Giuseppe", numero: "+39 333 000 0001", testi: ["ciao mi fai 2 margherite e 1 diavola con funghi per le 21"] },
    { id: "w-domanda", titolo: "Una domanda", guarda: "Una riga in basso: un tocco apre la chat.", nome: "Anna", numero: "+39 333 000 0013", testi: ["Buonasera, avete la pizza senza glutine?"] },
    { id: "w-vocale", titolo: "Un vocale", guarda: "Lo si apre e lo si fa sentire al microfono della cassa.", nome: "Luca", numero: "+39 333 000 0014", testi: ["\ud83c\udfa4 Messaggio vocale (0:14)"] }
  ];
  var quantiScritti = 0;
  F.scrive = function (id, passo) {
    var m = F.messaggi.filter(function (x) { return x.id === id; })[0]; if (!m || !root.DodiScritti) return; quantiScritti++; var n = quantiScritti;
    m.testi.forEach(function (t, i) { setTimeout(function () { root.DodiScritti._arriva({ chiave: "finta-" + id, nome: m.nome, numero: m.numero.replace(/ /g, ""), testo: t, quando: Date.now() + n, gruppo: false, app: "finta", risponde: true }); }, i * (passo || 1500)); });
  };

  // ---------- al posto di quelli che mancano ----------
  if (!root.DodiDati) root.DodiDati = dati;
  if (!root.DodiOrecchio) root.DodiOrecchio = F.orecchio;
  if (!root.DodiPonte) root.DodiPonte = {
    finto: {}, modo: "manca", mostraIn: function () { }, stato: function () { return Promise.resolve({ comande: { ok: false, messaggio: "Le stampanti non sono collegate." }, fiscale: { ok: false, messaggio: "Le stampanti non sono collegate." } }); },
    stampaComande: function (o, z) { return Promise.resolve({ ok: false, comande: ["pizzeria", "cucina"].filter(function (r) { return o.righe.some(function (x) { return x.reparto === r; }); }).map(function (r) { return { reparto: r, motivo: (z && z.motivo) || "nuovo", quando: new Date().toISOString(), ok: false, errore: "Le stampanti non sono collegate." }; }), messaggio: "Le stampanti non sono collegate." }); },
    scontrino: function () { return Promise.resolve({ ok: false, incerto: false, errore: "La stampante degli scontrini non \u00e8 collegata: fallo da DISH." }); }, scontrinoGuardato: function () { return { ok: false }; }
  };
  if (!M) daCapo();
  F.versione = "finti-1";
  root.DodiFinti = F;
})(typeof self !== "undefined" ? self : this);
