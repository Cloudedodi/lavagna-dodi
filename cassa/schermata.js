/* Cassa Dodi — la schermata che le ragazze hanno davanti.

   Il file ha due parti:
     1. LA VOCE E LA MANO   come si uniscono le righe che scrive la voce con quello che tocca la ragazza. Funzioni pure, senza pagina: le usano anche le
                            prove (cassa/prove/schermata/voce_mano.test.js). Si trovano in window.DodiUnione
     2. LA SCHERMATA        quello che si vede e i tocchi. Parte da sola quando la pagina è pronta

   Parla con gli altri pezzi solo coi nomi di dev/REGOLE.txt, punto 4: DodiOrecchio, DodiDati, DodiPonte, DodiListino, DodiCervello.
   Vecchi browser (Android 9 può avere un motore più indietro di Chrome): niente «?.», niente «??», niente gap nei flex. */

// =====================================================================================================================================
// 1. LA VOCE E LA MANO
// =====================================================================================================================================
/* La regola: quello che la ragazza ha toccato vince sempre su quello che continua ad arrivare dalla voce.

   Ogni prodotto dell'ordine è un «pezzo»:
     v   la riga come la vede la voce adesso (null se la voce non la sente: scritta a mano, o sparita)
     m   quello che ha deciso la ragazza, campo per campo: n cat reparto qta mod{ingrediente: "− COTTO"} note{} prezzi{} dubbi{}
     al  che cosa diceva la voce su quel campo nel momento in cui lei lo ha toccato
   Quello che si vede è v con sopra m. I campi che lei non ha toccato continuano a seguire la voce: se ha cambiato solo la quantità, «con le patatine»
   detto dopo arriva lo stesso. Se la voce dopo dice una cosa diversa su un campo toccato, non cambia niente: compare una domanda gialla.

   Il cervello rilegge ogni volta tutto il testo, quindi le righe della voce vanno riconosciute da un giro all'altro (allinea).
   E siccome il cervello non sa delle correzioni, dopo un tocco gli si ridà l'ordine già corretto, detto a parole sue (rifaiBase), più le parole arrivate
   dopo: così quando la ragazza ripete l'ordine al cliente lo riconosce come ripetizione e non raddoppia niente. */
(function (root) {
  "use strict";
  var MENO = "\u2212";
  function C() { return root.DodiCervello || require("../voce/prova/cervello.js"); }
  function L() { return root.DodiLingua || require("../voce/prova/lingua.js"); }
  function P() { return root.DodiListino || require("./listino.js"); }

  function copia(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function vuoto(o) { for (var k in o) return false; return true; }
  function parole(t) { return String(t || "").trim().split(/\s+/).filter(Boolean); }
  function chiaveMod(t) { return P().leggiMod(t).ing; }
  function insieme(a) { return (a || []).slice().sort().join("|"); }
  var GENERICI = { "BURGER": 1, "PIZZA": 1, "FRITTO": 1, "BIRRA": 1, "ACQUA": 1, "THE FREDDO": 1, "PANINO": 1, "INSALATONA": 1, "PIADINA": 1 };
  var IN_SOSPESO = { "senza che cosa?": 1, "con che cosa?": 1 };                 // frase ancora a metà: non è un dubbio vero

  // ---------- l'ordine mentre si fa ----------
  function nuovo(dati) {
    var l = { id: "", creato: "", canale: "banco", modo: "asporto", cliente: { id: null, nome: "", telefono: "" }, ora: "", subito: false, nota: "", consegna: null,
      pezzi: [], chiesti: [], menuNo: "", avvisi: [], toc: {}, al: {}, sentito: { ora: "", nome: "" }, voce: { id: null, testo: "", viva: false, base: null, taglio: 0, rifare: false, toccoA: 0 },
      conta: 0, tocchi: 0, corrette: 0, prima: null };
    for (var k in dati || {}) l[k] = dati[k];
    return l;
  }
  function rigaDi(b) {                                                               // solo quello che serve, copiato
    return { n: b.n, cat: b.cat, reparto: b.reparto, qta: b.qta, mod: (b.mod || []).slice(), note: (b.note || []).slice(),
      gusti: b.gusti ? b.gusti.map(function (g) { return { n: g.n, mod: (g.mod || []).slice() }; }) : null, dubbio: b.dubbio || "", inPiu: b.inPiu || undefined, prezzi: b.prezzi ? copia(b.prezzi) : undefined };
  }
  function inPiu(s) { return s.altra || !!(s.v && s.v.inPiu); }                        // detta apposta in più («altre due», «per mio marito…»): non è una rilettura
  function nuovoPezzo(l, v, pos) {
    var s = { id: "r" + (++l.conta), v: v || null, u: null, m: {}, al: {}, g: null, tolta: false, eco: null, pos: pos === undefined ? -1 : pos };
    if (v && v.gusti) gustiDaVoce(s, v.gusti);
    l.pezzi.push(s);
    return s;
  }
  function trova(l, id) { for (var i = 0; i < l.pezzi.length; i++) if (l.pezzi[i].id === id) return l.pezzi[i]; return null; }
  function toccato(s) { return !vuoto(s.m) || (s.g || []).some(function (g) { return !vuoto(g.m) || g.tolta || !g.v; }); }
  function impronta(s) { return JSON.stringify([s.m, (s.g || []).map(function (g) { return [g.m, !!g.tolta]; }), s.tolta]); }
  function siVede(s) { return !s.tolta && !s.eco && !s.divisa; }

  // ---------- quello che si vede: la voce con sopra la mano ----------
  function mettiMod(mod, sopra) {
    var out = [], fatti = {};
    mod.forEach(function (t) { var k = chiaveMod(t); if (sopra && k in sopra) { if (sopra[k] && !fatti[k]) out.push(sopra[k]); fatti[k] = 1; } else out.push(t); });
    Object.keys(sopra || {}).forEach(function (k) { if (!fatti[k] && sopra[k]) out.push(sopra[k]); });
    return out;
  }
  function vista(l, s) {
    var b = s.v || s.u || { mod: [], note: [], dubbio: "", qta: 1 }, m = s.m;
    var r = { id: s.id, qta: m.qta !== undefined ? m.qta : b.qta, n: m.n || b.n, cat: m.cat || b.cat, reparto: m.reparto || b.reparto, mod: b.mod.slice(), note: b.note.slice(), gusti: null };
    l.pezzi.forEach(function (e) {                                                   // la stessa riga ripetuta a voce con una modifica in più
      if (e.eco === s.id && e.v) e.v.mod.forEach(function (t) { if (!r.mod.some(function (x) { return chiaveMod(x) === chiaveMod(t); })) r.mod.push(t); });
    });
    if (m.mod) r.mod = mettiMod(r.mod, m.mod);
    if (m.note) { r.note = r.note.filter(function (t) { return m.note[t] !== false; }); Object.keys(m.note).forEach(function (t) { if (m.note[t] && r.note.indexOf(t) < 0) r.note.push(t); }); }
    if (s.g) r.gusti = s.g.filter(function (g) { return !g.tolta && !g.eco; }).map(function (g) { return { n: g.m.n || g.v.n, mod: mettiMod(g.v ? g.v.mod : [], g.m.mod) }; });
    r.dubbio = (b.dubbio || "").split("; ").filter(function (d) { return d && !(m.dubbi && m.dubbi[d]) && !(d === "con che gusti?" && r.gusti && r.gusti.length); }).join("; ");
    if (r.cat === "mezzometro" && !(r.gusti && r.gusti.length) && !r.dubbio && !(m.dubbi && m.dubbi["con che gusti?"])) r.dubbio = "con che gusti?";
    var pz = m.prezzi || (b.prezzi || null); if (pz) r.prezzi = pz;
    r.aMano = toccato(s);
    return r;
  }

  // ---------- le domande gialle ----------
  function bello(n) {
    var t = String(n || "").toLowerCase().replace(/^1\/2 metro/, "\u00bd metro").replace(/\bipa\b/, "IPA").replace(/\bdodi\b/, "Dodi").replace(/^the freddo/, "t\u00e8 freddo");
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function belloMod(t) { var m = /^([+\u2212]) (.*)$/.exec(t); return m ? m[1] + " " + m[2].toLowerCase() : bello(t); }
  // Il cervello scrive il dubbio in breve («CIPOLLA: sotto aceto o caramellata?»): qui diventa la domanda da fare al cliente, con le risposte pronte
  function comeSiChiede(d) {
    var m = /^([A-Z0-9' ]+): (.*)$/.exec(d), k = m ? m[1] : "", t = m ? m[2] : d, K = bello(k);
    if (/^ripetuta/.test(d)) return ["Ripetuta: \u00e8 un'altra?", [["altra", "S\u00ec, \u00e8 in pi\u00f9"], ["toglila", "No, toglila"]]];
    if (/^da qui/.test(d)) return ["Da qui \u00e8 ripetuto: sono altre?", [["altra", "S\u00ec, sono in pi\u00f9"], ["toglila", "No, toglila"]]];
    if (/^detta solo/.test(d)) return ["Detta solo alla fine: la vuole?", [["bene", "S\u00ec"], ["toglila", "No, toglila"]]];
    // il cliente ci ripensa, o la ragazza rilegge un numero diverso (cervello del 29/12/2026)
    var num = /\d+/.exec(d); num = num ? num[0] : "";
    if (/^nel riepilogo \d/.test(d)) return ["Rileggendo ha detto " + num + ": quante sono?", [["quante:" + num, num], ["bene", "Resta cos\u00ec"]]];
    if (/^in tutto \d+, o altre/.test(d)) return ["In tutto " + num + ", o altre " + num + "?", [["intutto", num + " in tutto"], ["bene", "Altre " + num]]];
    var pr2 = /^in tutto (\d+), prima (\d+)/.exec(d); if (pr2) return ["In tutto " + pr2[1] + "?", [["bene", "S\u00ec, " + pr2[1]], ["quante:" + pr2[2], "No, " + pr2[2]]]];
    if (/^da togliere: una o tutte/.test(d)) return ["Ne toglie una, o tutte?", [["meno:1", "Una"], ["toglila", "Tutte"], ["bene", "Nessuna"]]];
    if (/^da cambiare con/.test(d)) return ["Vuole altro al posto di questa: la tolgo?", [["toglila", "S\u00ec, toglila"], ["bene", "No, resta"]]];
    if (/^\u00e8 una delle \d/.test(d)) return ["\u00c8 una delle " + num + ", o un'altra?", [["bene", "Una delle " + num], ["unaltra", "Un'altra"]]];
    if (/^un'altra, o \u00e8 la stessa/.test(d)) return ["Un'altra, o \u00e8 la stessa?", [["bene", "Un'altra"], ["intutto", "\u00c8 la stessa"]]];
    if (/^un'altra uguale/.test(d)) return ["Un'altra uguale?", [["bene", "S\u00ec"], ["toglila", "No, toglila"]]];
    if (/^normale, o uguale a quella/.test(d)) return ["Normale, o uguale a quella di prima?", [["bene", "Normale"], ["comeprima", "Uguale"]]];
    if (/^ha detto di togliere tutto/.test(d)) return ["Ha detto di togliere tutto: questa la tolgo?", [["toglila", "S\u00ec, toglila"], ["bene", "No, resta"]]];
    if (/^con le patatine, o solo panino/.test(d)) return ["Con le patatine, o solo panino?", [["bene", "Solo panino"], ["patatine", "Con le patatine"]]];
    if (/^uno, o cinque burger/.test(d)) return ["Un chicken, o cinque burger?", [["bene", "Un chicken"], ["quante:5", "Cinque"]]];
    if (t === "con o senza?" && k) return [K + ": con o senza?", [["senza:" + k, "Senza"], ["bene", "Con"]]];
    if (/^una, o quindici/.test(d)) return ["Una, o quindici?", [["bene", "Una"], ["quante:15", "Quindici"]]];
    if (/^\u00e8 finita/.test(d)) return ["\u00c8 finita: la tolgo?", [["toglila", "S\u00ec, toglila"], ["bene", "No, resta"]]];
    if (/^\d+ porzioni, o i pezzi/.test(d)) return [num + " porzioni, o una da " + num + " pezzi?", [["quante:1", "Una porzione"], ["bene", num + " porzioni"]]];
    if (/^\d+ porzioni/.test(d)) return [num + " porzioni?", [["quante:" + num, "S\u00ec, " + num], ["bene", "No, resta cos\u00ec"]]];
    if (/vuole questa o l'altra/.test(d)) return ["Ha detto \u00abo\u00bb: vuole questa?", [["bene", "S\u00ec, anche questa"], ["toglila", "No, l'altra"]]];
    if (/^non la vuole pi/.test(d)) return ["Non la vuole pi\u00f9?", [["toglila", "S\u00ec, toglila"], ["bene", "No, resta"]]];
    if (/forse va tolta/.test(d)) return ["Ha cambiato idea: questa va tolta?", [["toglila", "S\u00ec, toglila"], ["bene", "No, resta"]]];
    if (/^in pi\u00f9, o \u00e8 un'altra/.test(t) && k) return [K + ": sopra questa, o un'altra pizza?", [["bene", "Sopra questa"], ["staccata:" + k, "Un'altra pizza"]]];
    if (/^un'altra, o sopra quella/.test(t) && k) return [K + ": un'altra pizza, o sopra quella prima?", [["bene", "Un'altra pizza"], ["soprala:" + k, "Sopra quella prima"]]];
    if (t === "non c'\u00e8") return [K + ": qui non c'\u00e8. Cosa vuole togliere?", [["bene", "Va bene cos\u00ec"], ["lascia:" + k, "Lascia stare"]]];
    if (t === "c'\u00e8 gi\u00e0") return [K + ": c'\u00e8 gi\u00e0. Doppio?", [["doppia:" + k, "S\u00ec, doppio"], ["lascia:" + k, "No, normale"]]];
    if (/sotto aceto o caramellata/.test(t)) return ["Cipolla sotto aceto o caramellata?", [["al:CIPOLLA SOTTO ACETO:" + k, "Sotto aceto"], ["al:CIPOLLA CARAMELLATA:" + k, "Caramellata"]]];
    if (t === "porzione o pizza?") return ["Patatine: la porzione o la pizza?", [["bene", "La porzione"], ["pizza:" + k, "La pizza"]]];
    if (t === "dentro o a parte?") return [K + ": dentro o a parte?", [["bene", "Dentro"], ["aparte:" + k, "A parte"]]];
    if (d === "naturale o frizzante?") return ["Naturale o frizzante?", [["prodotto:ACQUA NATURALE", "Naturale"], ["prodotto:ACQUA FRIZZANTE", "Frizzante"]]];
    if (d === "stria o sprite?") return ["Una stria, o una Sprite?", [["bene", "Stria"], ["prodotto:SPRITE", "Sprite"]]];
    var pr9 = /^ha detto (\d+) pizze, qui sono (\d+)/.exec(d); if (pr9) return ["Ha detto " + pr9[1] + " pizze, qui sono " + pr9[2] + ": " + (+pr9[1] > +pr9[2] ? "ne manca una?" : "ce n'\u00e8 una di troppo?"), [["bene", "Va bene cos\u00ec"]]];
    if (/^mezzo metro, o pizza met/.test(d)) return ["Un mezzo metro, o una pizza met\u00e0 e met\u00e0?", [["bene", "Mezzo metro"]]];
    if (/^rileggendo non l'ha detta/.test(d)) return ["Rileggendo non l'hai detta: c'\u00e8?", [["bene", "S\u00ec, c'\u00e8"], ["toglila", "No, toglila"]]];
    if (/^ha detto \u00abvegetariana/.test(d)) return ["Ha detto \u00abvegetariana\u00bb: \u00e8 questa?", [["bene", "S\u00ec, questa"], ["toglila", "No, toglila"]]];
    // le domande nate con l'orecchio nuovo (30/12/2026)
    if (d === "zero, o normale?" || d === "normale, o zero?") return ["Coca zero o normale?", [["prodotto:COCA ZERO", "Zero"], ["prodotto:COCA COLA", "Normale"]]];
    if (d === "altre, o sono le zero?") return ["Altre coche, o sono le zero di prima?", [["bene", "Altre, normali"], ["toglila", "Sono le zero"]]];
    if (d === "un'altra, o \u00e8 la zero?") return ["Un'altra coca, o \u00e8 la zero di prima?", [["bene", "Un'altra, normale"], ["toglila", "\u00c8 la zero"]]];
    if (/^ha detto light/.test(d)) return ["Ha detto light: va bene la zero?", [["bene", "S\u00ec, zero"], ["prodotto:COCA COLA", "No, normale"], ["toglila", "No, niente"]]];
    var pr10 = /^aveva chiesto (senza [a-z]+): va bene normale/.exec(d); if (pr10) return ["Aveva chiesto " + pr10[1] + ": va bene normale?", [["bene", "S\u00ec, normale"], ["toglila", "No, toglila"]]];
    var pr11 = /^\u00ab(.+)\u00bb non \u00e8 nel men\u00f9/.exec(d); if (pr11) return ["\u00ab" + bello(pr11[1]) + "\u00bb non \u00e8 nel men\u00f9: quale pizza?", [["toglila", "Nessuna, toglila"]]];
    var pr12 = /^ha detto (\d+) birre: quale altra/.exec(d); if (pr12) return ["Ha detto " + pr12[1] + " birre: qual \u00e8 l'altra?", [["toglila", "Nessun'altra"]]];
    var pr13 = /^(\d+) o (\d+)\?$/.exec(d); if (pr13) return [pr13[1] + " o " + pr13[2] + "?", [["bene", pr13[1]], ["quante:" + pr13[2], pr13[2]]]];
    if (/^una, o (?:due|tre|quattro|cinque|sei)\?$/.test(d)) return ["Una bottiglia, " + d.slice(5), [["quante:1", "Una"], ["bene", d.slice(7, -1).replace(/^./, function (c) { return c.toUpperCase(); })]]];
    if (d === "bianca, o rossa?") return ["Bianca o rossa?", [["senza:POMODORO", "Bianca"], ["bene", "Rossa"]]];
    if (d === "la vuole, o chiedeva?") return ["La vuole, o chiedeva soltanto?", [["bene", "La vuole"], ["toglila", "Chiedeva soltanto"]]];
    if (d === "un dodi burger?") return ["Un Dodi burger?", [["bene", "S\u00ec"], ["toglila", "No, toglila"]]];
    if (d === "limone o pesca?") return ["Limone o pesca?", [["prodotto:THE FREDDO LIMONE", "Limone"], ["prodotto:THE FREDDO PESCA", "Pesca"]]];
    // la ragazza rilegge un nome diverso da quello sentito prima, o si parla di una pizza che non si era sentita (cervello del 29/12/2026, pomeriggio)
    var pr3 = /^prima sentito (.+): giusto/.exec(d); if (pr3) return ["Prima avevo sentito " + bello(pr3[1]) + ": \u00e8 questa?", [["bene", "S\u00ec, questa"], ["era:" + pr3[1], "No, " + bello(pr3[1])]]];
    var pr14 = /^prima si era sentito (.+): giusta questa/.exec(d); if (pr14) return ["Prima avevo sentito " + bello(pr14[1]) + ": \u00e8 questa?", [["bene", "S\u00ec, questa"], ["era:" + pr14[1].toUpperCase(), "No, " + bello(pr14[1])]]];
    var pr15 = /^prima (\d+), nel riepilogo (\d+): sono/.exec(d); if (pr15) return ["Prima " + pr15[1] + ", rileggendo " + pr15[2] + ": quante sono?", [["bene", pr15[2]], ["quante:" + pr15[1], pr15[1]]]];
    if (/^prima non l'avevo sentita/.test(d)) return ["Prima non l'avevo sentita: la vuole?", [["bene", "S\u00ec"], ["toglila", "No, toglila"]]];
    if (/^un'altra\?$/.test(d)) return ["Un'altra, in pi\u00f9?", [["bene", "S\u00ec, un'altra"], ["toglila", "No, toglila"]]];
    if (/giusto\?$/.test(d)) return [d.charAt(0).toUpperCase() + d.slice(1), [["bene", "S\u00ec, giusto"]]];
    if (/quale|che pizza|gusti/.test(d)) return [m ? K + ": " + t : d.charAt(0).toUpperCase() + d.slice(1), k ? [["lascia:" + k, "Lascia stare"]] : []];
    return [m ? K + ": " + t : d.charAt(0).toUpperCase() + d.slice(1), [["bene", "Va bene cos\u00ec"]]];
  }
  // -> [{ tipo, testo, risposte: [[codice, scritta], …] }]
  function domande(l, s, r) {
    r = r || vista(l, s);
    var out = [];
    r.dubbio.split("; ").filter(Boolean).forEach(function (d) {
      if (IN_SOSPESO[d] && l.voce.viva && s.v) return;                              // sta ancora parlando
      var q = comeSiChiede(d); out.push({ tipo: "dubbio", chiave: d, testo: q[0], risposte: q[1] });
    });
    // dieci o pi\u00f9 della stessa cosa, sentite a voce: capita di rado, e un numero sentito male qui costa caro
    if (s.v && s.v.qta >= 10 && s.m.qta === undefined && !(s.m.dubbi && s.m.dubbi.tanti)) out.push({ tipo: "dubbio", chiave: "tanti", testo: "Sono proprio " + s.v.qta + "?", risposte: [["bene", "S\u00ec, " + s.v.qta]] });
    if (l.pezzi.some(function (e) { return e.eco === s.id && !e.risposto; })) out.push({ tipo: "eco", testo: "Sentita di nuovo: \u00e8 un'altra?", risposte: [["altra", "S\u00ec, un'altra"], ["bene", "No, \u00e8 questa"]] });
    if (s.svanita) out.push({ tipo: "svanita", testo: "Il cliente l'ha tolta?", risposte: [["toglila", "S\u00ec, toglila"], ["bene", "No, resta"]] });
    if (s.alposto) { var x = trova(l, s.alposto); if (x && siVede(x)) out.push({ tipo: "alposto", testo: "Al posto di " + bello(vista(l, x).n) + " o in pi\u00f9?", risposte: [["posto", "Al posto"], ["altra", "In pi\u00f9"]] }); }
    if (s.forse && !toccato(s) && trova(l, s.forse) && siVede(trova(l, s.forse))) out.push({ tipo: "doppia", testo: "C'\u00e8 gi\u00e0 uguale: \u00e8 in pi\u00f9?", risposte: [["altra", "S\u00ec, \u00e8 in pi\u00f9"], ["toglila", "No, toglila"]] });
    if (s.v) {
      if (s.m.qta !== undefined && s.v.qta !== s.al.qta && s.v.qta !== s.m.qta && !(s.al.qta === undefined && s.v.qta < s.m.qta)) out.push({ tipo: "sentito", campo: "qta", testo: "Ho sentito " + s.v.qta, risposte: [["voce", "Metti " + s.v.qta], ["bene", "Resta " + s.m.qta]] });
      if (s.m.n && s.v.n !== s.al.n && s.v.n !== s.m.n && !GENERICI[s.v.n]) out.push({ tipo: "sentito", campo: "n", testo: "Ho sentito " + bello(s.v.n), risposte: [["voce", "Metti " + bello(s.v.n)], ["bene", "Resta " + bello(s.m.n)]] });
      Object.keys(s.m.mod || {}).forEach(function (k) {
        var ora = s.v.mod.filter(function (t) { return chiaveMod(t) === k; })[0] || "";
        if (ora && ora !== (s.al.mod || {})[k] && ora !== s.m.mod[k]) out.push({ tipo: "sentito", campo: "mod", chiave: k, testo: "Ho sentito \u00ab" + belloMod(ora) + "\u00bb", risposte: [["voce", "Metti " + belloMod(ora)], ["bene", "Resta cos\u00ec"]] });
      });
    }
    return out;
  }

  // ---------- quello che fa la ragazza ----------
  function daRifare(l) { l.voce.rifare = true; l.voce.toccoA = parole(l.voce.testo).length; }
  function segna(l, s) { daRifare(l); if (!s.corretta && s.v) { s.corretta = true; l.corrette++; } if (!s.tolta) gemelle(l, s); }
  // Ha corretto una riga e adesso è uguale a una che la voce aveva sentito solo nel riepilogo: era quella, non un'altra
  var SOLO_ALLA_FINE = /^(detta solo|ripetuta|da qui)/;
  function gemelle(l, s) {
    var r = vista(l, s);
    l.pezzi.forEach(function (x) {
      if (x === s || !siVede(x) || !x.v || toccato(x) || !SOLO_ALLA_FINE.test(x.v.dubbio || "")) return;
      var y = vista(l, x); if (y.n === r.n && y.cat === r.cat && y.qta === r.qta && insieme(y.mod) === insieme(r.mod) && JSON.stringify(y.gusti) === JSON.stringify(r.gusti)) { x.eco = s.id; x.risposto = true; }
    });
  }
  function alMod(s, k) { s.al.mod = s.al.mod || {}; s.al.mod[k] = s.v ? s.v.mod.filter(function (t) { return chiaveMod(t) === k; })[0] || "" : ""; }
  // Tirata e alta si possono volere insieme («magari uno vuole la pizza tirata e alta anche», Dorjan, 31/12/2026, sera): la sottile esclude l'una e l'altra
  var ESCLUSE = [["BEN COTTA", "POCO COTTA"], ["BEN COTTO", "POCO COTTO", "AL SANGUE", "COTTURA MEDIA"], ["ALTA", "SOTTILE"], ["TIRATA", "SOTTILE"]];
  var mano = {
    qta: function (l, id, q) {
      var s = trova(l, id); if (!s) return;
      if (q < 1) return mano.togli(l, id);
      s.al.qta = s.v ? s.v.qta : undefined; s.m.qta = q; s.svanita = false; l.pezzi.forEach(function (x) { if (x.figlia === id) x.tolto = 0; }); segna(l, s);
    },
    togli: function (l, id) { var s = trova(l, id); if (!s) return; s.tolta = true; s.svanita = false; segna(l, s); },
    rimetti: function (l, id) { var s = trova(l, id); if (!s) return; s.tolta = false; if (vuoto(s.m)) s.m.dubbi = {}; segna(l, s); },
    prodotto: function (l, id, p) {                                                   // p = { n, cat, reparto }
      var s = trova(l, id); if (!s) return;
      var era = vista(l, s);
      s.al.n = s.v ? s.v.n : undefined; s.m.n = p.n; s.m.cat = p.cat; s.m.reparto = p.reparto; s.svanita = false;
      s.m.dubbi = s.m.dubbi || {}; era.dubbio.split("; ").forEach(function (d) { if (d) s.m.dubbi[d] = 1; });
      if (era.cat !== p.cat && !(era.cat === "pizza" && p.cat === "calzone")) {      // una pizza che diventa una bibita non tiene le modifiche
        s.m.mod = s.m.mod || {}; s.m.note = s.m.note || {};
        era.mod.forEach(function (t) { s.m.mod[chiaveMod(t)] = ""; alMod(s, chiaveMod(t)); }); era.note.forEach(function (t) { s.m.note[t] = false; });
        delete s.m.prezzi;
      }
      s.g = p.cat === "mezzometro" ? (s.g || []) : null;
      if (p.cat === "mezzometro" && era.cat === "pizza" && !s.g.length) s.g = [{ v: null, m: { n: era.n } }];       // «una diavola» che era un mezzo metro diavola
      segna(l, s);
    },
    mod: function (l, id, t, chiave) {                                                // t = "+ FUNGHI" | "− COTTO" | "" (come da menù)
      var s = trova(l, id); if (!s) return;
      var k = chiave || chiaveMod(t); alMod(s, k); s.m.mod = s.m.mod || {}; s.m.mod[k] = t; s.svanita = false; segna(l, s);
      s.m.dubbi = s.m.dubbi || {};                                                    // chi tocca quell'ingrediente ha risposto alla domanda su quell'ingrediente
      ((s.v || s.u || {}).dubbio || "").split("; ").forEach(function (d) { if (d.indexOf(k + ":") === 0 || IN_SOSPESO[d]) s.m.dubbi[d] = 1; });
    },
    nota: function (l, id, t, si) {
      var s = trova(l, id); if (!s) return;
      s.m.note = s.m.note || {}; s.m.note[t] = si;
      if (si) ESCLUSE.forEach(function (g) { if (g.indexOf(t) >= 0) g.forEach(function (x) { if (x !== t) s.m.note[x] = false; }); });
      segna(l, s);
    },
    gusto: function (l, id, i, n) {                                                   // i = posto fra i gusti che si vedono; n = "" lo toglie
      var s = trova(l, id); if (!s) return;
      s.g = s.g || []; var vivi = s.g.filter(function (g) { return !g.tolta && !g.eco; }), g = vivi[i];
      if (g && !n) g.tolta = true;
      else if (g) { g.al = g.v ? g.v.n : undefined; g.m.n = n; g.m.mod = {}; (g.v ? g.v.mod : []).forEach(function (t) { g.m.mod[chiaveMod(t)] = ""; }); }
      else if (n && vivi.length < 3) s.g.push({ v: null, m: { n: n } });
      s.m.dubbi = s.m.dubbi || {}; s.m.dubbi["con che gusti?"] = 1; segna(l, s);
    },
    modGusto: function (l, id, i, t, chiave) {
      var s = trova(l, id), g = s && (s.g || []).filter(function (x) { return !x.tolta && !x.eco; })[i]; if (!g) return;
      g.m.mod = g.m.mod || {}; g.m.mod[chiave || chiaveMod(t)] = t; segna(l, s);
    },
    prezzo: function (l, id, chiave, euro) { var s = trova(l, id); if (!s) return; s.m.prezzi = s.m.prezzi || copia((s.v || s.u || {}).prezzi) || {}; s.m.prezzi[chiave] = euro; segna(l, s); },
    // un prodotto dal menu: se l'ultima riga uguale non ha modifiche aumenta quella
    aggiungi: function (l, p, qta) {
      var vis = l.pezzi.filter(siVede), i, r;
      for (i = vis.length - 1; i >= 0; i--) {
        r = vista(l, vis[i]);
        if (r.n === p.n && r.cat === p.cat && !r.mod.length && !p.mod && !toccato(vis[i]) && SOLO_ALLA_FINE.test(r.dubbio)) { vis[i].m.dubbi = {}; vis[i].m.dubbi[r.dubbio.split("; ")[0]] = 1; segna(l, vis[i]); return vis[i]; }      // era in dubbio, e lei la batte: la vuole
        if (r.n === p.n && r.cat === p.cat && !r.mod.length && !r.note.length && !r.gusti && r.cat !== "mezzometro" && !vis[i].svanita && !p.mod) { mano.qta(l, vis[i].id, r.qta + (qta || 1)); return vis[i]; }
      }
      var s = nuovoPezzo(l, null);
      s.m = { n: p.n, cat: p.cat, reparto: p.reparto, qta: qta || p.qta || 1 };
      if (p.cat === "mezzometro") s.g = (p.gusti || []).map(function (g) { return { v: null, m: { n: g.n, mod: daMod(g.mod) } }; });
      if (p.mod && p.mod.length) s.m.mod = daMod(p.mod);
      if (p.note && p.note.length) { s.m.note = {}; p.note.forEach(function (t) { s.m.note[t] = true; }); }
      if (p.prezzi) s.m.prezzi = copia(p.prezzi);
      daRifare(l);
      return s;
    },
    // «due capricciose, una senza carciofi»: ne stacca una, subito sotto, che si cambia da sola
    dividi: function (l, id) {
      var s = trova(l, id); if (!s) return null; var r = vista(l, s); if (r.qta < 2) return s;
      mano.qta(l, id, r.qta - 1);
      var x = nuovoPezzo(l, null); x.m = { n: r.n, cat: r.cat, reparto: r.reparto, qta: 1 };
      if (r.mod.length) x.m.mod = daMod(r.mod);
      if (r.note.length) { x.m.note = {}; r.note.forEach(function (t) { x.m.note[t] = true; }); }
      if (r.prezzi) x.m.prezzi = copia(r.prezzi);
      if (r.gusti) x.g = r.gusti.map(function (g) { return { v: null, m: { n: g.n, mod: daMod(g.mod) } }; });
      l.pezzi.pop(); l.pezzi.splice(l.pezzi.indexOf(s) + 1, 0, x);
      return x;
    },
    // due persone insieme, e una cosa è finita nell'ordine sbagliato: la riga passa nell'altro. Di qua resta «spostata», così la voce non la rimette
    sposta: function (l, id, dove) {
      var s = trova(l, id); if (!s || !siVede(s) || dove === l) return null; var r = vista(l, s), x = nuovoPezzo(dove, null);
      x.m = { n: r.n, cat: r.cat, reparto: r.reparto, qta: r.qta };
      if (r.mod.length) x.m.mod = daMod(r.mod);
      if (r.note.length) { x.m.note = {}; r.note.forEach(function (t) { x.m.note[t] = true; }); }
      if (r.prezzi) x.m.prezzi = copia(r.prezzi);
      if (r.gusti) x.g = r.gusti.map(function (g) { return { v: null, m: { n: g.n, mod: daMod(g.mod) } }; });
      if (r.dubbio) x.u = { dubbio: r.dubbio, n: r.n, cat: r.cat, reparto: r.reparto, qta: r.qta, mod: r.mod.slice(), note: r.note.slice(), gusti: null };      // la domanda va con la riga
      daRifare(dove); mano.togli(l, id); s.spostata = { ordine: dove.id, riga: x.id, com: firmaSpostata(l, s) }; x.copiata = firma(vista(dove, x));
      return x;
    },
    // la voce ha cambiato ancora una riga già spostata («senza funghi», «anzi due»): il cambio la segue nell'altro ordine, se lì lei non l'ha già corretta.
    // Ritorna le righe che non è riuscita ad aggiornare: le deve guardare lei
    segui: function (l, trovaOrdine) {
      var fuori = [];
      l.pezzi.forEach(function (s) {
        if (!s.spostata || !s.spostata.ordine || !(s.v || s.u)) return;
        var adesso = firmaSpostata(l, s); if (adesso === s.spostata.com) return;
        var dove = trovaOrdine(s.spostata.ordine), x = dove && trova(dove, s.spostata.riga), r = nuda(l, s); s.spostata.com = adesso;
        if (!x || !siVede(x) || firma(vista(dove, x)) !== x.copiata) { fuori.push({ riga: r, ordine: s.spostata.ordine }); return; }
        x.m.n = r.n; x.m.cat = r.cat; x.m.reparto = r.reparto; x.m.qta = r.qta; x.m.mod = daMod(r.mod); x.m.note = {}; r.note.forEach(function (t) { x.m.note[t] = true; });
        x.g = r.gusti ? r.gusti.map(function (g) { return { v: null, m: { n: g.n, mod: daMod(g.mod) } }; }) : null;
        x.u = r.dubbio ? { dubbio: r.dubbio, n: r.n, cat: r.cat, reparto: r.reparto, qta: r.qta, mod: r.mod.slice(), note: r.note.slice(), gusti: null } : null;
        daRifare(dove); x.copiata = firma(vista(dove, x));
      });
      return fuori;
    },
    ora: function (l, ora) { l.toc.ora = true; l.al.ora = l.sentito.ora; l.ora = ora; l.subito = !ora; },
    nome: function (l, nome) { l.toc.nome = true; l.al.nome = l.sentito.nome; l.cliente.nome = nome; },
    // la risposta a una domanda gialla
    risposta: function (l, id, d, r) {
      var s = trova(l, id); if (!s) return;
      if (r === "toglila") { mano.togli(l, id); return; }
      if (d.tipo === "dubbio") {
        s.m.dubbi = s.m.dubbi || {}; s.m.dubbi[d.chiave] = 1;
        var x = r.split(":"), via = x[x.length - 1];
        if (x[0] === "lascia") mano.mod(l, id, "", via);
        if (x[0] === "patatine") mano.aggiungi(l, { n: "PATATE FRITTE", cat: "fritto", reparto: "cucina" }, vista(l, s).qta);
        if (x[0] === "senza") mano.mod(l, id, "\u2212 " + via, via);
        if (x[0] === "doppia") mano.mod(l, id, "+ DOPPIO " + via, via);
        if (x[0] === "al") { mano.mod(l, id, "", via); mano.mod(l, id, "+ " + x[1]); }
        if (x[0] === "aparte") { mano.mod(l, id, "", via); mano.aggiungi(l, { n: "PATATE FRITTE", cat: "fritto", reparto: "cucina" }, vista(l, s).qta); }
        if (x[0] === "prodotto") mano.prodotto(l, id, { n: via, cat: "bevanda", reparto: "conto" });
        if (x[0] === "era") { var suo = vista(l, s), era = L().VOCI.filter(function (v) { return v.n === via; }), voce = era.filter(function (v) { return v.cat === suo.cat; })[0] || era[0] || suo; mano.prodotto(l, id, { n: via, cat: voce.cat, reparto: voce.reparto }); }
        if (x[0] === "pizza") mano.prodotto(l, id, { n: via, cat: "pizza", reparto: "pizzeria" });
        if (x[0] === "quante") mano.qta(l, id, +via);
        if (x[0] === "meno") { mano.qta(l, id, vista(l, s).qta - +via); if (s.tolta) return; }
        if (x[0] === "staccata") { mano.mod(l, id, "", via); mano.aggiungi(l, { n: via === "SALAME PICCANTE" ? "DIAVOLA" : via, cat: "pizza", reparto: "pizzeria" }, 1); }                 // «una margherita wurstel»: erano due pizze
        if (x[0] === "soprala") { var visS = l.pezzi.filter(siVede), prS = visS.slice(0, visS.indexOf(s)).reverse().filter(function (y) { return vista(l, y).reparto === "pizzeria"; })[0]; if (prS) { mano.mod(l, prS.id, "+ " + via); mano.togli(l, id); return; } }      // «una margherita e speck»: è una sola
        if (x[0] === "comeprima") { var c1 = vista(l, s), vis1 = l.pezzi.filter(siVede), c2 = vis1.slice(0, vis1.indexOf(s)).reverse().map(function (y) { return vista(l, y); }).filter(function (z) { return z.n === c1.n && z.cat === c1.cat && (z.mod.length || z.note.length); })[0]; if (c2) { c2.mod.forEach(function (t) { mano.mod(l, id, t); }); c2.note.forEach(function (t) { mano.nota(l, id, t, true); }); } }      // «una capricciosa senza funghi… e un'altra»: uguale
        if (x[0] === "unaltra") { var u1 = vista(l, s), u2 = l.pezzi.filter(siVede).filter(function (y) { var z = vista(l, y); return y !== s && z.n === u1.n && z.cat === u1.cat && !z.mod.length; })[0]; if (u2) mano.qta(l, u2.id, vista(l, u2).qta + u1.qta); }      // «due capricciose e una senza carciofi»: sono tre
        if (x[0] === "intutto") { var q = vista(l, s); l.pezzi.filter(siVede).forEach(function (y) { var z = vista(l, y); if (y !== s && z.n === q.n && z.cat === q.cat && !z.mod.length) mano.togli(l, y.id); }); }
      }
      if (d.tipo === "eco") l.pezzi.forEach(function (e) { if (e.eco === s.id) { if (r === "altra") { e.eco = null; e.m.dubbi = {}; } else e.risposto = true; } });
      if (d.tipo === "doppia") { s.forse = null; s.m.dubbi = s.m.dubbi || {}; }
      if (d.tipo === "svanita") { s.svanita = false; if (vuoto(s.m)) s.m.dubbi = {}; }
      if (d.tipo === "alposto") { if (r === "posto") mano.togli(l, s.alposto); s.alposto = null; s.m.dubbi = s.m.dubbi || {}; }
      if (d.tipo === "sentito") {
        if (r === "voce") { if (d.campo === "qta") delete s.m.qta; if (d.campo === "n") { delete s.m.n; delete s.m.cat; delete s.m.reparto; } if (d.campo === "mod") delete s.m.mod[d.chiave]; if (vuoto(s.m)) s.m.dubbi = {}; }
        else { if (d.campo === "qta") s.al.qta = s.v.qta; if (d.campo === "n") s.al.n = s.v.n; if (d.campo === "mod") alMod(s, d.chiave); }
      }
      segna(l, s);
    }
  };
  // la riga com'è adesso per la voce, senza guardare che qui risulta tolta
  function nuda(l, s) { return vista(l, s); }
  function firmaSpostata(l, s) { var r = nuda(l, s); return firma(r) + "#" + r.dubbio; }
  function daMod(mod) { var o = {}; (mod || []).forEach(function (t) { o[chiaveMod(t)] = t; }); return o; }

  // ---------- riconoscere le righe della voce da un giro all'altro ----------
  // Quanto la riga nuova b somiglia al pezzo s. 0 = non possono essere la stessa cosa
  function somiglia(s, b) {
    var a = s.v;
    if (a.n === b.n && a.cat === b.cat) return 100 + (insieme(a.mod) === insieme(b.mod) ? 20 : 0) + (a.qta === b.qta ? 6 : 0) + (insieme(a.note) === insieme(b.note) ? 4 : 0);
    if (s.m.n === b.n && s.m.cat === b.cat) return 90;                               // adesso la voce dice quello che lei aveva già corretto
    if (GENERICI[a.n] && a.cat === b.cat) return 60;                                  // «una birra» … «moretti»
    if (toccato(s) || s.tolta || s.eco) return 0;                                     // quello che lei ha toccato non diventa un'altra cosa da solo
    return a.cat === b.cat ? 12 : 6;                                                  // l'orecchio ha cambiato idea sulla parola
  }
  // le righe restano nell'ordine in cui sono dette: si cerca l'abbinamento migliore senza incroci -> per ogni pezzo la posizione della sua riga, o -1
  function allinea(A, B, punti) {
    var n = A.length, m = B.length, T = [], i, j, out = [];
    for (i = 0; i <= n; i++) { T.push([]); for (j = 0; j <= m; j++) T[i].push(0); }
    for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) { var p = punti(A[i], B[j]); T[i][j] = Math.max(T[i + 1][j], T[i][j + 1], p ? p + T[i + 1][j + 1] : 0); }
    for (i = 0; i < n; i++) out.push(-1);
    for (i = 0, j = 0; i < n && j < m;) {
      var q = punti(A[i], B[j]);
      if (q && T[i][j] === q + T[i + 1][j + 1]) { out[i] = j; i++; j++; } else if (T[i + 1][j] >= T[i][j + 1]) i++; else j++;
    }
    return out;
  }
  // le bibite che finiscono in un menù perdono il loro posto: si riconoscono dal nome
  function perNome(A, B) {
    var presi = {}, out = A.map(function () { return -1; });
    [100, 60, 6].forEach(function (soglia) {
      A.forEach(function (s, i) { if (out[i] < 0) for (var j = 0; j < B.length; j++) if (!presi[j] && somiglia(s, B[j]) >= soglia) { out[i] = j; presi[j] = 1; break; } });
    });
    return out;
  }

  function gustiDaVoce(s, G) {
    s.g = s.g || [];
    var A = s.g.filter(function (g) { return g.v; }), dove = allinea(A, G, function (g, b) { return g.v.n === b.n ? 100 : g.m.n === b.n ? 90 : vuoto(g.m) && !g.tolta ? 12 : 0; }), presi = {};
    A.forEach(function (g, i) { if (dove[i] >= 0) { g.v = G[dove[i]]; presi[dove[i]] = 1; } else if (vuoto(g.m) || g.tolta || g.eco) s.g.splice(s.g.indexOf(g), 1); else g.v = null; });
    G.forEach(function (b, j) {
      if (presi[j]) return;
      var libero = s.g.filter(function (g) { return !g.v && !g.tolta && g.m.n === b.n; })[0];
      if (libero) { libero.v = b; return; }
      s.g.push({ v: b, m: {}, eco: s.g.some(function (g) { return g.m.n === b.n && !g.tolta; }) || undefined });
    });
  }

  // B = le righe che la voce vede adesso (solo cibo, o solo bevande)
  function unisci(l, B, bere, altra, adesso) {
    var A = l.pezzi.filter(function (s) { return s.v && (s.v.cat === "bevanda") === bere; }).sort(function (a, b) { return a.pos - b.pos; });
    var dove = bere ? perNome(A, B) : allinea(A, B, somiglia), di = {}, perse = [];
    A.forEach(function (s, i) {
      if (dove[i] < 0) { perse.push({ s: s, dopo: i ? dove.slice(0, i).reduce(function (x, y) { return Math.max(x, y); }, -1) : -1 }); return; }
      var b = B[dove[i]]; di[dove[i]] = s; s.prec = s.v; s.presa = 0; s.v = b; s.pos = dove[i]; s.svanita = false;
      // si era staccata per una parola sentita a metà («due margherite… una con…») e invece era un'altra cosa («una bianca»): il numero messo da lei torna alla riga di prima (30/12/2026)
      if (s.figlia && s.prec.n !== b.n && s.ered === impronta(s)) { var madre = trova(l, s.figlia); if (madre && s.tolto && madre.m.qta !== undefined) { madre.m.qta += s.tolto; madre.divisa = false; } s.figlia = null; s.tolto = 0; if (!s.tolta) { s.m = {}; s.al = {}; } }
      if (b.gusti && !(s.m.cat && s.m.cat !== "mezzometro")) gustiDaVoce(s, b.gusti); else if (!b.gusti && s.g && !s.m.cat) s.g = null;
    });
    // la voce non la dice più
    perse.forEach(function (x) {
      var s = x.s, ma = s.figlia && trova(l, s.figlia);
      // si era staccata per una parola sentita a metà («un… con…»), e lei non l'ha toccata: torna nella riga da cui veniva, col numero che aveva messo lei
      if (ma && s.ered === impronta(s) && l.scelta !== s.id) { if (s.tolto && ma.m.qta !== undefined) { ma.m.qta += s.tolto; ma.divisa = false; } l.pezzi.splice(l.pezzi.indexOf(s), 1); return; }
      if (s.eco || (!toccato(s) && !s.tolta && l.scelta !== s.id)) { l.pezzi.splice(l.pezzi.indexOf(s), 1); return; }
      s.u = s.v; s.v = null; s.sparita = adesso;
      if (!s.tolta) s.svanita = true;
    });
    // le righe nuove
    B.forEach(function (b, j) {
      if (di[j]) return;
      var s, k, t;
      // «tre margherite… una con wurstel»: la riga di prima si è divisa. Le correzioni valgono per tutti e due i pezzi, e il totale che ha messo lei resta
      for (k in di) {
        s = di[k]; if (!s.prec || s.prec.n !== b.n || s.prec.cat !== b.cat || s.prec.qta - s.v.qta - s.presa < b.qta) continue;
        s.presa += b.qta; t = nuovoPezzo(l, b, j); t.m = copia(s.m); delete t.m.qta; t.al = copia(s.al); delete t.al.qta; t.tolta = s.tolta; t.eco = s.eco; if (s.g && t.g) t.g = copia(s.g);
        t.figlia = s.id; t.ered = impronta(t); t.tolto = 0;
        if (s.m.qta !== undefined) { s.m.qta -= b.qta; t.tolto = b.qta; s.al.qta = s.v.qta; if (s.m.qta < 1) s.divisa = true; }
        di[j] = t; l.pezzi.splice(l.pezzi.indexOf(t), 1); l.pezzi.splice(l.pezzi.indexOf(s) + 1, 0, t);
        return;
      }
      if (!altra) {
        // una riga tolta che la voce ha perso e ritrovato subito: resta tolta
        s = l.pezzi.filter(function (x) { return x.tolta && !x.v && x.u && x.u.n === b.n && x.u.cat === b.cat && adesso - (x.sparita || 0) < 4000; })[0];
        // una riga scritta a mano che la voce non aveva sentito: è quella, non un'altra
        if (!s) s = l.pezzi.filter(function (x) { if (!siVede(x) || x.v) return false; var r = vista(l, x); return r.n === b.n && r.cat === b.cat; })[0];
        if (s) { s.v = b; s.pos = j; s.svanita = false; if (b.gusti) gustiDaVoce(s, b.gusti); return; }
        // SCRIVERE SUBITO GIUSTO: mentre il testo arriva (inArrivo) la riga nuova di un prodotto che sull'ordine si vede già non si scrive ancora. Può essere lei che
        // ripete, o una frase a metà: il cervello lo capisce qualche parola dopo, e la riga scritta spariva. Si scrive quando il testo sta fermo, se c'è ancora.
        // «Un'altra», «anche per me», «ancora» (altra, inPiu) si scrivono subito; mezzi metri e menù hanno dentro cose diverse: subito anche loro.
        // (Provato e scartato il 01/01/2027: tenerla solo se ha anche lo stesso numero. «Due margherite… una margherita ben cotta» tornava a scrivere 3 pizze e poi 2)
        if (l.voce.inArrivo && !b.inPiu && !b.gusti && b.cat !== "menu" && l.pezzi.some(function (x) { if (!siVede(x)) return false; var r = vista(l, x); return r.n === b.n && r.cat === b.cat && !r.gusti; })) { l.voce.tenute = (l.voce.tenute || 0) + 1; (l.voce.inAttesa = l.voce.inAttesa || {})[b.n + "#" + b.cat] = 1; return; }
        // un prodotto corretto a mano, e la voce che adesso lo dice giusto ma come riga nuova: si chiede
        s = l.pezzi.filter(function (x) { return siVede(x) && x.v && x.m.n === b.n && x.m.cat === b.cat && x.v.n !== b.n && !l.pezzi.some(function (e) { return e.eco === x.id; }); })[0];
        if (!s && /^ripetuta/.test(b.dubbio || "")) s = l.pezzi.filter(function (x) { return siVede(x) && x.v && x.m.n === b.n && x.m.cat === b.cat && !l.pezzi.some(function (e) { return e.eco === x.id; }); })[0];
        if (s) { nuovoPezzo(l, b, j).eco = s.id; return; }
      }
      t = nuovoPezzo(l, b, j);
      var persa = perse.filter(function (x) { return x.s.svanita && x.dopo < j && !B.some(function (y, q) { return q > x.dopo && q < j && !di[q]; }); })[0];
      if (persa) t.alposto = persa.s.id;
    });
    l.pezzi.forEach(function (s) { delete s.prec; delete s.presa; });
  }

  // ---------- ridare al cervello l'ordine già corretto ----------
  // Una riga detta a parole, in modo che il cervello la rilegga uguale. Si prova finché torna: "" = non si riesce a dire
  var DETTE = {};
  function numeroDetto(q) { var N = L().NUMERI; for (var k in N) if (N[k] === q && k !== "uno" && k !== "una" && k !== "un'") return k; return ""; }
  function forme(n, cat) {
    var out = [];
    L().VOCI.forEach(function (v) {
      if (cat ? v.cat !== cat || v.n !== n : (v.agg || v.n) !== n || !v.ing) return;
      v.forme.forEach(function (f) { if (!f.sentita && !f.plurale) out.push(f.t); });
    });
    return out;
  }
  function firma(r) { return [r.n, r.cat, r.qta, insieme(r.mod), insieme(r.note), JSON.stringify((r.gusti || []).map(function (g) { return [g.n, insieme(g.mod)]; }))].join("#"); }
  function rilette(t) { return P().pezziDa(C().capisci(t).righe, "asporto").pezzi; }
  function diciMod(t) {
    var m = P().leggiMod(t), nudo = t.replace(/^[+\u2212] /, ""), q = /^(DOPPI[AOEI]|POC[AO]|POCH[EI]|TANT[AOEI]) /.exec(nudo), d = / (A PARTE|FUORI COTTURA|IN COTTURA)$/.exec(nudo);
    var davanti = m.segno === MENO ? ["senza "] : m.segno === "+" ? ["con ", "pi\u00f9 "] : [""], out = [];
    davanti.forEach(function (x) { forme(m.ing).forEach(function (f) { out.push(x + (q ? q[1].toLowerCase() + " " : "") + f + (d ? " " + d[1].toLowerCase() : "")); }); });
    return out;
  }
  function provaDire(testa, voluta, passi) {                                          // aggiunge un pezzo di frase alla volta, tenendo quello che il cervello capisce giusto
    var t = testa;
    for (var i = 0; i < passi.length; i++) {
      var preso = "";
      for (var k = 0; k < passi[i].length && !preso; k++) { var r = rilette(t + " " + passi[i][k].t); if (r.length === 1 && passi[i][k].va(r[0])) preso = t + " " + passi[i][k].t; }
      if (!preso) return "";
      t = preso;
    }
    var u = rilette(t);
    return u.length === 1 && firma(u[0]) === voluta ? t : "";
  }
  function dici(r) {
    var voluta = firma(r);
    if (voluta in DETTE) return DETTE[voluta];
    var num = r.qta === 1 ? "un" : numeroDetto(r.qta), t = "", i;
    var passi = r.mod.map(function (x) { var k = chiaveMod(x); return diciMod(x).map(function (d) { return { t: d, va: function (y) { return y.mod.some(function (z) { return z === x; }) && y.n === r.n && !y.mod.some(function (z) { return r.mod.indexOf(z) < 0; }) && k; } }; }); });
    r.note.forEach(function (x) {
      var c = L().COTTURE.filter(function (y) { return y.n === x || y.burger === x; })[0];
      passi.push((c ? c.d : []).map(function (d) { return { t: d, va: function (y) { return y.note.indexOf(x) >= 0; } }; }));
    });
    if (num && r.cat === "mezzometro" && r.gusti && r.gusti.length) {
      var pezzo = r.gusti.length === 1 ? [""] : ["un terzo ", "met\u00e0 "];
      for (i = 0; i < pezzo.length && !t; i++) {
        var frase = num + " " + (r.qta === 1 ? "mezzo metro" : "mezzi metri"), va = true;
        r.gusti.forEach(function (g, gi) {
          if (!va) return;
          var trovata = "";
          forme(g.n, "pizza").forEach(function (f) { if (trovata) return; var x = frase + " " + pezzo[i] + f, u = rilette(x); if (u.length === 1 && u[0].gusti && u[0].gusti.length === gi + 1 && u[0].gusti[gi].n === g.n) trovata = x; });
          g.mod.forEach(function (m) { if (!trovata) return; var con = ""; diciMod(m).forEach(function (d) { if (con) return; var u = rilette(trovata + " " + d); if (u.length === 1 && u[0].gusti.length === gi + 1 && u[0].gusti[gi].mod.indexOf(m) >= 0) con = trovata + " " + d; }); trovata = con; });
          if (trovata) frase = trovata; else va = false;
        });
        if (va) t = provaDire(frase, voluta, passi);
      }
    } else if (num && r.cat !== "mezzometro") {
      var davanti = { piadina: "piadina ", panino: "panino ", insalatona: "insalatona " }[r.cat] || "", modi = r.n === "PIADINA" ? [""] : forme(r.n, r.cat);
      for (i = 0; i < modi.length && !t; i++) t = provaDire(num + " " + davanti + modi[i], voluta, passi);
    }
    DETTE[voluta] = t;
    return t;
  }

  function nudo(t) { return rilette(t).map(firma).join("&"); }
  var MENU_DETTI = { birra: "un men\u00f9 completo con birra", bibita: "un men\u00f9 completo con bibita", completo: "un men\u00f9 completo", "": "un men\u00f9 combo" };
  // Il testo si taglia a una pausa. Le parole rimaste in sospeso prima della pausa («senza…», «per le otto…», «e due…») si rileggono col resto:
  // si torna indietro finché, aggiunte all'ordine già corretto, non cambiano le righe
  function taglia(tok, base, voluta) {
    var i = tok.length, meglio = i;
    while (i > 0 && tok.length - i < 14) {
      i--;
      if (tok[i] === "|" && i < tok.length - 1) break;
      if (rilette(tok.slice(i).join(" ")).length) break;                             // qui c'è già un prodotto: è nell'ordine corretto. Se l'orecchio se lo rimangia, si deve vedere
      if (nudo(base + " " + tok.slice(i).join(" ")) === voluta) meglio = i;
    }
    return meglio;
  }
  var MODIFICA = /^(senza|con|col|coi|ma|pi[u\u00f9]|poc[aoh]|tant[aoe]|doppi[aoe]|al|ben|sottile|tirata|alta|baby|tagliat[aeo]|metti|togli|aggiungi|anzi|nella|nel|sulla|sul|quella|la|il|lo|l')$/;
  // «…un marinara | allora un wurstel |» mentre lei corregge una riga: ha appena cominciato a rileggere l'ordine dalla prima cosa. Quel pezzo resta da ascoltare
  // insieme al seguito («… un dodi burger, un marinara»): messo nell'ordine corretto diventerebbe «un'altra wurstel», in più e senza domanda (30/12/2026)
  function ripresa(vis, l, tok, p) {
    function uguali(a, b) { return firma(a) === firma(b); }
    for (var k = Math.floor((vis.length - 1) / 2); k >= 1; k--) {
      var coda = vis.slice(-k); if (!coda.every(function (s, i) { return s.v && !toccato(s) && !inPiu(s) && !s.tolta && uguali(vista(l, s), vista(l, vis[i])); })) continue;
      for (var i = p - 1; i > 0; i--) {
        if (tok[i - 1] !== "|" || tok[i] === "|") continue;
        var u = rilette(tok.slice(i, p).join(" ")); if (u.length > k) break;
        if (u.length === k) { if (u.every(function (r, j) { return uguali(r, vista(l, coda[j])); })) return { righe: coda, da: i }; break; }
      }
    }
    return null;
  }
  function rifaiBase(l, tok, p) {                                                      // p = quante parole ci sono fino alla pausa
    var vis = l.pezzi.filter(function (s) { return siVede(s) || (s.spostata && s.tolta && !s.eco && !s.divisa); }), dette = [], fuori = [], ripete = ripresa(l.pezzi.filter(siVede), l, tok, p);
    if (ripete) vis = vis.filter(function (s) { return ripete.righe.indexOf(s) < 0; });
    vis.forEach(function (s) {
      if (s.svanita) return;                                                          // il cliente l'ha tolta e lei non ha ancora risposto: la domanda resta
      var r = vista(l, s), t = dici(r); if (t) dette.push({ s: s, r: r, t: t }); else fuori.push(s);
    });
    // Le righe si ridicono nell'ordine dello schermo, che è quello in cui la ragazza le ripete al cliente. Se invece adesso arriva una modifica
    // («senza funghi»), l'ultima riga detta va in fondo: è di quella che stanno parlando
    var dopo = tok.slice(p).filter(function (w) { return w !== "|" && w !== "e"; })[0] || "";
    if (MODIFICA.test(dopo)) {
      var ultima = null; dette.forEach(function (x) { if (x.s.v && x.r.cat !== "bevanda" && (!ultima || x.s.pos >= ultima.s.pos)) ultima = x; });
      if (ultima) { dette.splice(dette.indexOf(ultima), 1); dette.push(ultima); }
    }
    var menu = l.chiesti.length && l.menuNo !== l.chiesti.join() ? l.chiesti.map(function (c) { return MENU_DETTI[c]; }).join(" | ") : "", prove = [], base = null;
    function frase(come) {
      var visti = {};
      return dette.map(function (x, i) {
        var k = x.r.cat + x.r.n, t = x.t;
        if (visti[k] && come) t = x.r.qta === 1 ? t.replace(/^un /, "un'altra ") : "altre " + t;
        visti[k] = 1; return (i ? "e " : "") + t;
      }).join(" | ");
    }
    [menu, ""].forEach(function (m) { [1, 0].forEach(function (c) { prove.push([m, frase(c)].filter(Boolean).join(" | ")); }); });
    var voluta = dette.map(function (x) { return firma(x.r); });
    function cibo(y) { return y.cat !== "bevanda"; }
    for (var i = 0; i < prove.length && base === null; i++) {
      var u = rilette(prove[i]), a = u.filter(cibo).map(firma).join("&"), b = dette.filter(function (x) { return cibo(x.r); }).map(function (x) { return firma(x.r); }).join("&");
      if (u.length === voluta.length && a === b && insieme(u.map(firma)) === insieme(voluta)) base = prove[i];
    }
    if (base === null) return false;
    var taglio = ripete ? ripete.da : taglia(tok.slice(0, p), base, nudo(base));
    // da adesso la voce «vede» l'ordine corretto. «grezza» è la riga come l'aveva sentita davvero: serve se l'orecchio riscrive parole vecchie
    var pos = 0;
    dette.forEach(function (x) {
      var s = x.s, d = (s.v || s.u || {}).dubbio || "";
      if (s.v && !s.grezza) s.grezza = { v: s.v, g: (s.g || []).map(function (g) { return g.v; }) };
      s.v = rigaDi(x.r); s.v.dubbio = d; s.pos = pos++; s.u = null; alTutto(s);
      if (s.g) s.g.forEach(function (g) { if (!g.tolta && !g.eco) g.v = { n: g.m.n || g.v.n, mod: mettiMod(g.v ? g.v.mod : [], g.m.mod) }; });
    });
    fuori.forEach(function (s) { if (s.v) { if (!s.grezza) s.grezza = { v: s.v, g: null }; s.u = rigaDi(vista(l, s)); s.v = null; if (vuoto(s.m)) s.m.dubbi = {}; } });
    if (ripete) ripete.righe.forEach(function (s) { s.pos = pos++; });
    l.pezzi = l.pezzi.filter(function (s) { if (s.eco) return false; if (s.tolta && s.v && !(s.spostata && dette.some(function (x) { return x.s === s; }))) { if (!s.grezza) s.grezza = { v: s.v, g: null }; s.u = s.v; s.v = null; } return true; });
    l.voce.base = base; l.voce.taglio = taglio; l.voce.testa = tok.slice(0, taglio).join(" ");
    l.voce.ora = l.sentito.oraTesto ? { ora: l.sentito.ora, t: l.sentito.oraTesto } : l.voce.ora; l.voce.nome = l.sentito.nome || l.voce.nome;
    l.voce.avvisi = l.avvisi.slice(); l.voce.chiesti = menu && base.indexOf(menu) === 0 ? [] : l.chiesti.slice();
    return true;
  }
  function alTutto(s) {                                                               // quello che la voce dice adesso, sui campi toccati, non è una novità
    if (s.m.qta !== undefined) s.al.qta = s.v.qta;
    if (s.m.n) s.al.n = s.v.n;
    Object.keys(s.m.mod || {}).forEach(function (k) { alMod(s, k); });
  }
  // l'orecchio ha riscritto parole vecchie: si torna a leggere il testo intero, con le righe com'erano state sentite davvero
  function togliBase(l) {
    l.voce.base = null; l.voce.taglio = 0;
    l.pezzi.forEach(function (s) {
      if (!s.grezza) return;
      s.v = s.grezza.v; s.u = null; if (s.g && s.grezza.g) s.g.forEach(function (g, i) { if (s.grezza.g[i]) g.v = s.grezza.g[i]; });
      delete s.grezza; alTutto(s);
    });
    l.voce.rifare = l.pezzi.some(function (x) { return x.tolta || toccato(x); });
  }
  // «Dodi, buonasera» è il saluto della ragazza, ma per il cervello «dodi» è il Dodi Burger: il saluto si toglie prima di farglielo leggere.
  // Solo in principio, solo se non c'è un numero davanti («un dodi burger» resta) e solo se dopo viene un saluto o una pausa
  var SALUTI = /^(buonasera|buongiorno|buona|salve|ciao|pronto|dimmi|dica|dicami|mi|sono|s[i\u00ec])$/, DAVANTI = /^(un|uno|una|il|lo|con|di|e|men[u\u00f9]|poi|anche|altro|\d+)$/;
  function senzaSaluto(tok, tasto) {
    for (var i = 0; i < tok.length && i < 9; i++) {
      if (tok[i] !== "dodi" || (i && (DAVANTI.test(tok[i - 1]) || L().NUMERI[tok[i - 1]]))) continue;
      var j = i + 1; if ((tok[j] === "burger" || tok[j] === "pizzeria") && (SALUTI.test(tok[j + 1] || "") || tok[j] === "pizzeria")) j++;
      if (SALUTI.test(tok[j] || "") || (!tasto && (j >= tok.length || tok[j] === "|") && j === i + 1) || j > i + 1) return tok.slice(0, i).concat(tok.slice(j));
    }
    return tok;
  }

  // ---------- arrivano parole ----------
  // testo = tutto l'ordine fin qui, come lo manda l'orecchio. adesso = millisecondi, ora = Date (per «fra mezz'ora»)
  // SCRIVERE SUBITO GIUSTO (Dorjan, 01/01/2027: «prima scrive Margherita, poi Margherita ben cotta, poi ne elimina una perché si rende conto che poteva essere un
  // errore. Questo mi manda un po' in confusione la ragazza… non deve aggiustarlo dopo, deve scriverlo subito giusto»). L'orecchio manda il testo una parola alla
  // volta e il cervello lo rilegge tutto ogni volta: a metà frase può vedere una seconda pizza che due parole dopo non c'è più. Con opz.inArrivo (il testo sta
  // ancora arrivando) qui non si legge la parola lasciata a metà in fondo, e unisci() non scrive ancora la riga nuova di un prodotto che sull'ordine c'è già.
  // Senza inArrivo (testo fermo o definitivo: lo decide la schermata) si scrive tutto com'è.
  // La coda: «…ben», «…senza», «…con la», «…in più», «…doppia»: il cervello la indovina («ben cotta?») o mette un «?» sulla riga, e la parola dopo lo smentisce
  var CODA = /(?: (?:ben|senza|con|col|coi|doppi[ao]|(?:in )?pi[u\u00f9])(?: (?:il|lo|la|i|gli|le|l'|un|una|uno|di|del|dello|della|dei|degli|delle))?)$/;
  function senzaCoda(tok) {
    var t = " " + tok.join(" "), n = 0;
    while (n++ < 3 && CODA.test(t)) t = t.replace(CODA, "");
    return t.trim() ? t.trim().split(" ") : [];
  }
  function senti(l, testo, opz) {
    opz = opz || {};
    var V = l.voce, tok = senzaSaluto(parole(testo), opz.tasto), adesso = opz.adesso || Date.now(), ora = opz.ora || new Date(adesso), p;
    V.inArrivo = !!opz.inArrivo; if (V.inArrivo) tok = senzaCoda(tok);
    if (V.base !== null && tok.slice(0, V.taglio).join(" ") !== V.testa) togliBase(l);
    if (V.rifare && l.pezzi.length) {                                                 // dopo un tocco: alla prima pausa si riparte dall'ordine corretto
      p = V.toccoA ? tok.lastIndexOf("|") : -1;
      if (p >= V.toccoA - 1) {
        if (p >= 0) { V.inArrivo = false; leggi(l, tok.slice(0, p + 1), adesso, ora); V.inArrivo = !!opz.inArrivo; }      // (fin qui si scrive tutto: una riga tenuta in sospeso andrebbe persa)
        V.rifare = false;
        if (!rifaiBase(l, tok, p + 1) && V.base !== null) { togliBase(l); V.rifare = false; }
      }
    }
    return leggi(l, tok, adesso, ora);
  }
  function leggi(l, tok, adesso, ora) {
    var V = l.voce, conBase = V.base !== null, intero = conBase ? (V.base + " " + tok.slice(V.taglio).join(" ")).trim() : tok.join(" ");
    var v = C().capisci(intero, { adesso: ora }), s = P().pezziDa(v.righe, l.modo), righe = s.pezzi.map(rigaDi), prima = l.conta;
    var vecchie = parole(V.testo), i = 0; while (i < tok.length && tok[i] === vecchie[i]) i++;
    var altra = /(^| )(altr[aoei]|un'altr[ao]|ancora|in pi[u\u00f9])( |$)/.test(tok.slice(i).join(" "));
    l.chiesti = s.chiesti.length ? s.chiesti : conBase && V.chiesti ? V.chiesti : [];
    righe.forEach(function (b, k) { b.ord = k; });
    var eranoTenute = V.inAttesa || {}; V.tenute = 0; V.inAttesa = {};
    unisci(l, righe.filter(function (b) { return b.cat !== "bevanda"; }), false, altra, adesso);
    unisci(l, righe.filter(function (b) { return b.cat === "bevanda"; }), true, altra, adesso);
    // le righe nate adesso, cibo e bibite insieme, stanno nell'ordine in cui sono state dette
    var nate = l.pezzi.filter(function (x) { return +x.id.slice(1) > prima; });
    if (nate.length > 1 && l.pezzi.slice(-nate.length).every(function (x) { return nate.indexOf(x) >= 0; })) l.pezzi = l.pezzi.slice(0, -nate.length).concat(nate.sort(function (a, b) { return a.v.ord - b.v.ord; }));
    nate.forEach(function (x) { x.altra = altra; });
    // una riga che aspettava (vedi senti) e si scrive adesso va al suo posto, dove è stata detta, non in fondo all'elenco
    nate.forEach(function (x) {
      if (!x.v || x.eco || !eranoTenute[x.v.n + "#" + x.v.cat]) return;
      var qui = l.pezzi.indexOf(x), prima_ = -1, i;
      for (i = 0; i < qui && prima_ < 0; i++) if (l.pezzi[i].v && l.pezzi[i].v.ord > x.v.ord) prima_ = i;
      if (prima_ >= 0) { l.pezzi.splice(qui, 1); l.pezzi.splice(prima_, 0, x); }
    });
    ripassi(l);
    // ora e nome
    var oraV = v.oraTesto ? { ora: v.ora || "", t: v.oraTesto } : conBase && V.ora ? V.ora : { ora: "", t: "" }, nomeV = v.nome && v.nome !== "?" ? v.nome : conBase && V.nome ? V.nome : "";
    l.sentito = { ora: oraV.ora, oraTesto: oraV.t, nome: nomeV, nomeChiesto: !!v.nomeChiesto || v.nome === "?", oraAltra: v.oraAltra || "" };
    if (!l.toc.ora) { l.ora = oraV.ora; l.subito = !oraV.ora && (!!oraV.t || l.canale === "banco"); }      // chi è al banco aspetta: appena pronto, se non dice un'ora
    if (!l.toc.nome && (nomeV || !l.cliente.id)) l.cliente.nome = nomeV || (l.cliente.telefono ? l.cliente.nome : "");
    l.riletto = !!v.riletto;
    // sentiti in mezzo a un discorso, senza numero: non diventano righe. Quelli che il rumore inventa sempre («noci», «bock») non si dicono nemmeno
    l.forse = (v.forse || []).filter(function (x) { return !x.rumore; });
    l.avvisi = v.avvisi.concat(conBase && V.avvisi ? V.avvisi.filter(function (x) { return v.avvisi.indexOf(x) < 0; }) : []);
    V.testo = tok.join(" ");
    return v;
  }
  function forseAnche(l) {
    var gia = {}, out = []; l.pezzi.filter(siVede).forEach(function (s) { gia[vista(l, s).n] = 1; });
    (l.forse || []).forEach(function (x) { if (!gia[x.n] && !(l.forseVisti || {})[x.n]) { gia[x.n] = 1; out.push(x); } });
    return out.slice(0, 4);
  }
  function oraSentita(l) { return !l.toc.ora && l.sentito.oraAltra && l.sentito.oraAltra !== l.ora ? l.sentito.oraAltra : l.toc.ora && l.sentito.ora && l.sentito.ora !== l.al.ora && l.sentito.ora !== l.ora ? l.sentito.ora : ""; }
  function nomeSentito(l) { return l.toc.nome && l.sentito.nome && l.sentito.nome !== l.al.nome && l.sentito.nome !== l.cliente.nome ? l.sentito.nome : ""; }

  // La ragazza (o il cliente) ripete quello che c'è già. Di solito se ne accorge il cervello; qui si guarda di nuovo, sull'ordine corretto e in qualsiasi
  // ordine: le ultime righe arrivate, da due in su, sono tutte uguali a righe che c'erano già -> sono una ripetizione
  function ripassi(l) {
    var vis = l.pezzi.filter(siVede), i = vis.length, gemelle = {}, coppie = [];
    function uguale(a, b) {
      if (a.n !== b.n && a.cat === b.cat) { var xa = L().comeMargherita(a), xb = L().comeMargherita(b); if (xa && xb && xa.con && xa.con === xb.con) { a = xa; b = xb; } }      // «una margherita con la salsiccia», «una salsiccia»
      return a.n === b.n && a.cat === b.cat && a.qta === b.qta && insieme(a.note) === insieme(b.note) && a.mod.every(function (t) { return b.mod.indexOf(t) >= 0; }) && JSON.stringify(a.gusti) === JSON.stringify(b.gusti);
    }
    while (i > 0) {
      var s = vis[i - 1]; if (!s.v || toccato(s) || inPiu(s)) break;
      var r = vista(l, s), g = null;
      for (var j = 0; j < i - 1 && !g; j++) if (!gemelle[vis[j].id] && uguale(r, vista(l, vis[j]))) g = vis[j];
      if (!g) break;
      gemelle[g.id] = 1; coppie.push([s, g]); i--;
    }
    coppie = coppie.filter(function (c) { return vis.indexOf(c[1]) < i; });
    if (coppie.length < 2 && rilettura(l, vis)) return;
    if (coppie.length < 2) {                                                          // una sola, ma di più pezzi o con una modifica: è troppo uguale per non chiederlo
      s = vis[vis.length - 1]; r = s && s.v && !toccato(s) && !inPiu(s) ? vista(l, s) : null;
      if (r && !r.dubbio && (r.qta > 1 || r.mod.length)) vis.slice(0, -1).forEach(function (x) { var y = vista(l, x); if (uguale(r, y) && insieme(r.mod) === insieme(y.mod)) s.forse = x.id; });
      return;
    }
    coppie.forEach(function (c) { c[0].eco = c[1].id; c[0].risposto = coppie.length >= 3 || coppie.length === i; });
  }

  // «due margherite e una diavola, e un'altra margherita» · «allora tre margherite e una diavola»: la ragazza rilegge tutto, ma con le quantità sommate.
  // Vale solo se le ultime righe, prodotto per prodotto, fanno esattamente il totale di quelle prima. Con un prodotto solo si chiede
  function rilettura(l, vis) {
    function chiave(r) { r = L().comeMargherita(r) || r; return [r.n, r.cat, insieme(r.mod), insieme(r.note), JSON.stringify(r.gusti || null)].join("#"); }
    function somme(pp) { var o = {}; pp.forEach(function (s) { var r = vista(l, s), k = chiave(r); o[k] = (o[k] || 0) + r.qta; }); return o; }
    for (var i = 1; i < vis.length; i++) {
      var coda = vis.slice(i), prima = vis.slice(0, i); if (!coda.every(function (s) { return s.v && !toccato(s) && !inPiu(s); })) continue;
      var A = somme(prima), B = somme(coda), ka = Object.keys(A), kb = Object.keys(B);
      if (ka.length !== kb.length || prima.length === coda.length || !kb.every(function (k) { return A[k] === B[k]; })) continue;
      if (kb.length === 1 && B[kb[0]] < 2) continue;
      coda.forEach(function (s) { var k = chiave(vista(l, s)); s.eco = prima.filter(function (x) { return chiave(vista(l, x)) === k; })[0].id; s.risposto = kb.length > 1; });
      return true;
    }
    return false;
  }

  // comincia un ascolto nuovo: quello che c'è già resta, le parole nuove si aggiungono
  function attacca(l, idVoce) { if (l.voce && l.voce.id && l.voce.id !== idVoce) l.passate = (l.passate || []).concat([l.voce.id]).slice(-6); l.voce = { id: idVoce, testo: "", viva: true, base: null, taglio: 0, rifare: l.pezzi.length > 0, toccoA: 0, da: Date.now() }; }

  // ---------- il conto e le righe finali ----------
  function conto(l) {
    var pezzi = l.pezzi.filter(siVede).map(function (s) { return vista(l, s); }), chiesti = l.menuNo === l.chiesti.join() && l.chiesti.length ? [] : l.chiesti;
    // «margherita con la salsiccia» è una SALSICCIA (regola di Dorjan del 29/12/2026, in lingua.js): così si legge, si stampa e si paga. Il pezzo resta com'è stato
    // detto o toccato, perché chi tocca «Salsiccia» un'altra volta deve ritrovarsi la margherita
    pezzi.forEach(function (r) { var d = L().partiDa(r); if (d) r.come = d; });
    if (l.modo === "consegna" && l.consegna !== null) pezzi.push({ id: "consegna", qta: 1, n: "CONSEGNA", cat: "consegna", reparto: "conto", mod: [], note: [], gusti: null, dubbio: "", prezzi: { "": l.consegna }, aMano: true });
    var r = P().daPezzi(pezzi.map(function (x) { return x.come || x; }), chiesti, l.modo);
    r.pezzi = pezzi; r.letti = pezzi.map(function (x) { return x.come || x; });
    return r;
  }
  // da un ordine già salvato (per cambiarlo dopo la conferma)
  function daOrdine(o) {
    var s = P().pezziDa(o.righe, o.modo), l = nuovo({ id: o.id, creato: o.creato, canale: o.canale, modo: o.modo, cliente: copia(o.cliente), ora: o.ora || "", subito: !o.ora, nota: o.nota || "" });
    s.pezzi.forEach(function (r) { if (r.n === "CONSEGNA") { l.consegna = r.prezzi ? r.prezzi[""] : r.prezzo; return; } nuovoPezzo(l, rigaDi(r), l.pezzi.length); });
    l.chiesti = s.chiesti; l.toc = { ora: true, nome: true };
    return l;
  }
  // tutte uguali a una riga sola, come la vuole la cucina: «2 DODI BURGER» e non due volte «1 DODI BURGER» perché uno è a menù
  function perCucina(righe) {
    var out = [], per = {};
    righe.forEach(function (r) {
      var k = [r.n, r.cat, r.mod.join("|"), r.note.join("|"), JSON.stringify(r.gusti), r.dubbio].join("#");
      if (per[k] && r.reparto !== "conto") { per[k].qta += r.qta; return; }
      var x = copia(r); per[k] = x; out.push(x);
    });
    return out;
  }
  function contaPizze(righe) { return righe.reduce(function (t, r) { return t + (r.cat === "pizza" || r.cat === "calzone" ? r.qta : r.cat === "mezzometro" ? r.qta * 2 : 0); }, 0); }

  var U = { nuovo: nuovo, senti: senti, attacca: attacca, vista: vista, domande: domande, mano: mano, conto: conto, daOrdine: daOrdine, perCucina: perCucina, contaPizze: contaPizze, siVede: siVede,
    trova: trova, GENERICI: GENERICI, forseAnche: forseAnche, oraSentita: oraSentita, nomeSentito: nomeSentito, bello: bello, belloMod: belloMod, copia: copia, toccato: toccato, chiaveMod: chiaveMod, senzaSaluto: senzaSaluto, _dici: dici, _rifaiBase: rifaiBase, _firma: firma };
  root.DodiUnione = U;
  if (typeof module !== "undefined" && module.exports) module.exports = U;
})(typeof self !== "undefined" ? self : this);


// =====================================================================================================================================
// 2. LA SCHERMATA
// =====================================================================================================================================
/* Quattro pezzi fermi: in cima gli ordini aperti, in mezzo quello che si sta facendo, in basso a sinistra una riga di avvisi, in basso a destra il tasto grande.
   Viste: elenco (chi deve ritirare) · ordine · ritiro (si paga) · sera · finiti · prova · codice (di Presenze, per collegare la cassa).
   Tutto si ridisegna da «S» con disegna(): gli elementi che non cambiano restano gli stessi, così il dito non perde mai il tasto che sta toccando.
   Ogni tasto ha data-fai="nome": l'azione sta in FAI.nome. */
(function (root) {
  "use strict";
  var doc = root.document;
  if (!doc) return;
  var U = root.DodiUnione, P = root.DodiListino, F = root.DodiFinti, bello = U.bello, copia = U.copia;

  var PROVA = true;                                  // finché siamo in prova: ordini segnati «prova», tasto «Prova» in alto. Lo spegne il comando
  var SERVIZI = [["12:00", "14:00"], ["18:00", "22:00"]], ANTICIPO = 15, CAPIENZA = 22;      // 22 pizze ogni 15 minuti (forno nuovo, Dorjan 28/12/2026)
  var CHIAVE = "dodi-cassa-aperti", CHIAVE_OGGI = "dodi-cassa-oggi", CHIAVE_IMP = "dodi-cassa-imp";

  var S = {
    vista: "elenco", aperti: [], attivo: null, ritiro: null, subito: false, panno: { tipo: "tasti", gruppo: "classiche" }, lato: "foglio",
    ordini: {}, finiti: [], carico: {}, avviso: null, rete: { ok: true, messaggio: "" }, orecchio: { ok: true, messaggio: "" }, ascolto: null, chiamata: null, vivi: {}, sicuro: null, schede: {}, messaggi: [], perse: [],
    imp: { capienza: CAPIENZA, tasti: "alfabeto", banco: "paga", elenco: "ore", risposta: "si", totale: false }
  };
  root.DodiSchermata = { stato: S, versione: "schermata-1" };

  // ---------- pezzi veri e pezzi finti ----------
  // Fuori dalla prova si usano sempre quelli veri. In prova si parte da una serata inventata (clienti, ritardi, forno pieno, telefonate finte): l'orecchio vero
  // scarica 32 MB e chiede il microfono, l'archivio vero all'inizio è vuoto. Sulla cassa i veri partono da soli; altrove si scelgono in «Prova».
  var sullaCassa = /T2s/i.test(root.navigator.userAgent) || !!root.DodiNativo;
  function vero(o, finto, scelta) { return !!o && !(F && o === finto) && (!PROVA || !F || (scelta ? scelta === "vero" : sullaCassa)); }
  function usaVero() { return vero(root.DodiOrecchio, F && F.orecchio, S.imp.orecchio); }
  function datiVeri() { return vero(root.DodiDati, F && F.dati, S.imp.archivio); }
  function orecchio() { return usaVero() || !F ? root.DodiOrecchio : F.orecchio; }
  function dati() { return datiVeri() || !F ? root.DodiDati : F.dati; }
  function guardaApparecchio() {                     // da Chrome 110 il modello non è più scritto nel nome del browser: si chiede. Se è la cassa, si riparte coi pezzi veri
    var d = root.navigator.userAgentData; if (!PROVA || sullaCassa || S.imp.orecchio || S.imp.archivio || !d || !d.getHighEntropyValues) return;
    d.getHighEntropyValues(["model"]).then(function (m) { if (!/T2s/i.test(m.model || "")) return; S.imp.orecchio = "vero"; S.imp.archivio = "vero"; riparti(); }, function () { /* restano quelli finti */ });
  }
  function riparti() {                               // si cambia archivio: via le copie di quello di prima e si ricarica la pagina
    S.aperti = []; S.attivo = null; S.ritiro = null; S.ordini = {}; S.vista = "elenco"; daSalvare = {}; scriviImp(); scriviAperti(); scriviOggi(); root.location.reload();
  }
  function telefono(n) { var d = dati(); return n && d && d.mostraNumero ? d.mostraNumero(n) : n; }

  // ---------- ore e parole ----------
  function due(n) { return (n < 10 ? "0" : "") + n; }
  function adesso() { return F && F.adesso && !datiVeri() && !S.imp.oraVera ? F.adesso() : new Date(); }
  function iso(d) {
    d = d || adesso(); var f = -d.getTimezoneOffset(), g = f < 0 ? "-" : "+"; f = Math.abs(f);
    return d.getFullYear() + "-" + due(d.getMonth() + 1) + "-" + due(d.getDate()) + "T" + due(d.getHours()) + ":" + due(d.getMinutes()) + ":" + due(d.getSeconds()) + g + due(Math.floor(f / 60)) + ":" + due(f % 60);
  }
  function giorno() { if (datiVeri() && dati().oggi) return dati().oggi(); var x = new Date(adesso().getTime() - 5 * 3600000); return x.getFullYear() + "-" + due(x.getMonth() + 1) + "-" + due(x.getDate()); }
  function minuti(t) { var p = String(t).split(":"), m = +p[0] * 60 + +p[1]; return m < 300 ? m + 1440 : m; }       // dopo mezzanotte è ancora la stessa sera
  function oraDi(m) { m = m % 1440; return due(Math.floor(m / 60)) + ":" + due(m % 60); }
  function ora() { var d = adesso(); return minuti(d.getHours() + ":" + d.getMinutes()); }
  function euro(x) { return x === null || x === undefined ? "prezzo?" : x.toFixed(2).replace(".", ","); }
  // un nome lungo su un tasto va a capo dove si può («Burger-redolo»), mai a metà di una sillaba
  function acapo(t) {
    return String(t).replace(/[a-z\u00e0-\u00f9']{9,}/gi, function (w) {
      var o = "", V = /[aeiou\u00e0-\u00f9]/i;
      for (var i = 0; i < w.length; i++) { var a = w[i - 1], b = w[i], c = w[i + 1]; if (i >= 3 && w.length - i >= 3 && !V.test(b) && b !== "'" && a !== "'" && V.test(c) && (V.test(a) || a === b || /[lrnm]/.test(a))) o += "\u00ad"; o += b; }
      return o;
    });
  }
  function piuEuro(x) { return (x < 0 ? "\u2212" : "+") + euro(Math.abs(x)); }
  function plurale(n, uno, tanti) { return n + " " + (n === 1 ? uno : tanti); }
  function uuid() {
    var b = [], i; try { b = Array.prototype.slice.call(root.crypto.getRandomValues(new Uint8Array(16))); } catch (e) { for (i = 0; i < 16; i++) b.push(Math.floor(Math.random() * 256)); }
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    return b.map(function (x, k) { return (k === 4 || k === 6 || k === 8 || k === 10 ? "-" : "") + ("0" + x.toString(16)).slice(-2); }).join("");
  }
  // il nome della riga come si legge meglio: «Piadina crudo», «½ metro»
  var DAVANTI = { piadina: "Piadina ", panino: "Panino ", insalatona: "Insalata " };
  function letta(r) { return r.come || (root.DodiLingua && root.DodiLingua.partiDa(r)) || r; }      // come si legge: «margherita con la salsiccia» è una Salsiccia
  function nome(r) { r = letta(r); return DAVANTI[r.cat] && r.n !== "PIADINA" && r.n !== "PANINO" && r.n !== "INSALATONA" ? DAVANTI[r.cat] + r.n.toLowerCase() : bello(r.n); }
  var CONTATE = [["pizza", "pizza", "pizze"], ["mezzometro", "", ""], ["burger", "burger", "burger"], ["fritto", "fritto", "fritti"], ["piadina", "piadina", "piadine"], ["panino", "panino", "panini"], ["insalatona", "insalata", "insalate"], ["altro", "altro", "altri"], ["bevanda", "da bere", "da bere"]];
  function riassunto(righe) {                        // «3 pizze, 2 burger, 1 fritto»
    var c = {}, o = [];
    P.pezziDa(righe).pezzi.forEach(function (r) { if (r.cat === "consegna") return; var k = r.cat === "calzone" ? "pizza" : r.cat; c[k] = (c[k] || 0) + r.qta; });
    CONTATE.forEach(function (x) { var n = c[x[0]]; if (n) o.push(x[0] === "mezzometro" ? (n === 1 ? "\u00bd metro" : n + " mezzi metri") : plurale(n, x[1], x[2])); });
    return o.join(", ");
  }

  // ---------- disegnare senza ricreare ----------
  function h(t, a) {
    var f = []; for (var i = 2; i < arguments.length; i++) metti(arguments[i]);
    function metti(x) { if (Array.isArray(x)) x.forEach(metti); else if (x !== null && x !== undefined && x !== false && x !== "") f.push(typeof x === "object" ? x : String(x)); }
    return { t: t, a: a || {}, f: f, k: a && a.k !== undefined ? t + "#" + a.k : null };
  }
  function attributi(e, v, n) {
    for (var k in v) if (!(k in n) && k !== "k") { if (k === "html") e.innerHTML = ""; else e.removeAttribute(k === "cl" ? "class" : k); }
    for (k in n) {
      if (k === "k" || v[k] === n[k]) continue;
      if (k === "html") e.innerHTML = n[k]; else if (n[k] === false || n[k] === null || n[k] === undefined) e.removeAttribute(k === "cl" ? "class" : k); else e.setAttribute(k === "cl" ? "class" : k, n[k] === true ? "" : n[k]);
    }
  }
  function crea(n) {
    if (typeof n === "string") return doc.createTextNode(n);
    var e = doc.createElement(n.t); e._n = n; attributi(e, {}, n.a); n.f.forEach(function (x) { e.appendChild(crea(x)); }); return e;
  }
  function aggiorna(e, n) {
    if (typeof n === "string") { if (e.data !== n) e.data = n; return; }
    attributi(e, e._n.a, n.a); e._n = n; if (!("html" in n.a)) figli(e, n.f);
  }
  function figli(e, nuovi) {
    var vecchi = Array.prototype.slice.call(e.childNodes), per = {}, usati = [], i = 0;
    vecchi.forEach(function (v) { if (v._n && v._n.k) per[v._n.k] = v; });
    nuovi.forEach(function (n, pos) {
      var d = null;
      if (n.k) d = per[n.k] || null;
      else {
        while (i < vecchi.length && vecchi[i]._n && vecchi[i]._n.k) i++;
        var v = vecchi[i];
        if (v) { i++; if (typeof n === "string" ? v.nodeType === 3 : v._n && v._n.t === n.t) d = v; }
      }
      if (d) { usati.push(d); aggiorna(d, n); } else d = crea(n);
      var qui = e.childNodes[pos]; if (qui !== d) e.insertBefore(d, qui || null);
    });
    vecchi.forEach(function (v) { if (usati.indexOf(v) < 0 && v.parentNode === e) e.removeChild(v); });
  }
  function tasto(fai, cl, a) { var o = { "data-fai": fai, cl: cl || "", type: "button" }; for (var k in a || {}) o[k] = a[k]; return ["button", o]; }
  function B(fai, cl, a) { var x = tasto(fai, cl, a), f = Array.prototype.slice.call(arguments, 3); return h.apply(null, x.concat(f)); }

  // ---------- figure ----------
  var ICO = {
    voce: "<svg viewBox='0 0 24 24'><rect x='9' y='2.5' width='6' height='11.5' rx='3' fill='currentColor'/><path d='M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round'/></svg>",
    cerca: "<svg viewBox='0 0 24 24'><circle cx='10.5' cy='10.5' r='6.5' fill='none' stroke='currentColor' stroke-width='2.4'/><path d='M15.5 15.5 21 21' stroke='currentColor' stroke-width='2.8' stroke-linecap='round'/></svg>",
    via: "<svg viewBox='0 0 24 24'><path d='M8.5 5H21v14H8.5L2.5 12z' fill='none' stroke='currentColor' stroke-width='2' stroke-linejoin='round'/><path d='m11.5 9 6 6m0-6-6 6' stroke='currentColor' stroke-width='2' stroke-linecap='round'/></svg>",
    soldi: "<svg viewBox='0 0 24 24'><rect x='2' y='6' width='20' height='12' rx='2' fill='none' stroke='currentColor' stroke-width='2'/><circle cx='12' cy='12' r='2.8' fill='currentColor'/><path d='M5.5 9.5v5m13-5v5' stroke='currentColor' stroke-width='2' stroke-linecap='round'/></svg>",
    carta: "<svg viewBox='0 0 24 24'><rect x='2' y='5' width='20' height='14' rx='2.5' fill='none' stroke='currentColor' stroke-width='2'/><path d='M2 10h20' stroke='currentColor' stroke-width='3.4'/><path d='M6 15h4' stroke='currentColor' stroke-width='2' stroke-linecap='round'/></svg>",
    cestino: "<svg viewBox='0 0 24 24'><path d='M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/></svg>",
    piu: "<svg viewBox='0 0 24 24'><path d='M12 5v14M5 12h14' fill='none' stroke='currentColor' stroke-width='2.8' stroke-linecap='round'/></svg>",
    spunta: "<svg viewBox='0 0 24 24'><path d='M4.5 12.5l5 5L19.5 7' fill='none' stroke='currentColor' stroke-width='3.2' stroke-linecap='round' stroke-linejoin='round'/></svg>"
  };
  function ico(n) { return h("i", { cl: "ico", html: ICO[n], "aria-hidden": "true" }); }

  // ---------- memoria dell'apparecchio ----------
  var orologioSalva = null;
  function ricordaAperti() {
    clearTimeout(orologioSalva); orologioSalva = setTimeout(scriviAperti, 120);
  }
  function scriviAperti() {
    try { root.localStorage.setItem(CHIAVE, JSON.stringify({ giorno: giorno(), aperti: S.aperti, attivo: S.attivo, vista: S.vista === "ordine" || S.vista === "ritiro" ? S.vista : "elenco", ritiro: S.ritiro, subito: S.subito, daSalvare: daSalvare, messaggi: S.messaggi, perse: S.perse })); } catch (e) { /* memoria piena o spenta: si va avanti */ }
  }
  // una copia degli ordini di oggi: se l'archivio tace, ricaricando la pagina l'elenco c'è lo stesso
  var orologioOggi = null;
  function ricordaOggi() { clearTimeout(orologioOggi); orologioOggi = setTimeout(scriviOggi, 700); }
  function scriviOggi() { clearTimeout(orologioOggi); try { root.localStorage.setItem(CHIAVE_OGGI, JSON.stringify({ giorno: giorno(), ordini: S.ordini })); } catch (e) { /* idem */ } }
  function rileggiAperti() {
    try { var i = JSON.parse(root.localStorage.getItem(CHIAVE_IMP) || "null"); for (var k in i || {}) S.imp[k] = i[k]; } catch (e) { /* si usano quelle di partenza */ }
    try { var og = JSON.parse(root.localStorage.getItem(CHIAVE_OGGI) || "null"); if (og && og.giorno === giorno()) { S.ordini = og.ordini || {}; Object.keys(S.ordini).forEach(function (id) { var o = S.ordini[id]; delete o.fermo; delete o.stampando; delete o.pagando; }); } } catch (e) { S.ordini = {}; }
    var m = null; try { m = JSON.parse(root.localStorage.getItem(CHIAVE) || "null"); } catch (e) { m = null; }
    if (!m || m.giorno !== giorno()) return;
    S.aperti = m.aperti || []; S.attivo = m.attivo; S.vista = m.vista; S.ritiro = m.ritiro; S.subito = !!m.subito; daSalvare = m.daSalvare || {}; S.messaggi = m.messaggi || []; S.perse = m.perse || [];
    S.aperti.forEach(function (l) { l.voce.viva = false; if (!daScritto(l)) l.voce.id = null; l.inCorso = false; l.inLinea = false; });      // l'ascolto di prima non c'è più: le righe restano com'erano
    Object.keys(daSalvare).forEach(function (id) { S.ordini[id] = daSalvare[id]; });
    if (S.vista === "ordine" && !attivo()) S.vista = "elenco";
    if (S.vista === "ritiro" && !S.ordini[S.ritiro]) S.vista = "elenco";
  }
  function scriviImp() { try { root.localStorage.setItem(CHIAVE_IMP, JSON.stringify(S.imp)); } catch (e) { /* vale finché la pagina è aperta */ } }

  // ---------- l'archivio: mai aspettarlo ----------
  var daSalvare = {}, DI_PASSAGGIO = ["fermo", "stampando", "daStampare", "pagando", "erroreScontrino", "tipoProvato", "daRispondere"];      // questi servono solo allo schermo
  function conTempo(p, ms) { return new Promise(function (ok) { var t = setTimeout(function () { ok(null); }, ms); Promise.resolve(p).then(function (x) { clearTimeout(t); ok(x || null); }, function () { clearTimeout(t); ok(null); }); }); }
  function chiediDati(cosa) { var a = Array.prototype.slice.call(arguments, 1), d = dati(); try { return Promise.resolve(d[cosa].apply(d, a)); } catch (e) { return Promise.reject(e); } }
  // salva e, se non riesce, riprova dopo: finché non è andata l'ordine resta nella memoria dell'apparecchio
  function salva(o) {
    daSalvare[o.id] = o; ricordaAperti(); ricordaOggi();
    var da = copia(o); DI_PASSAGGIO.forEach(function (k) { delete da[k]; });
    var p = chiediDati("salvaOrdine", da).then(function (x) {
      if (daSalvare[o.id] === o) delete daSalvare[o.id];
      if (x && x.numero && !o.numero) o.numero = x.numero;
      if (x && x.cliente && x.cliente.id && !o.cliente.id) o.cliente.id = x.cliente.id;
      S.archivioFermo = false; ricordaAperti(); return x;
    });
    p.catch(function () { S.archivioFermo = true; disegna(); });
    return p;
  }
  setInterval(function () { Object.keys(daSalvare).slice(0, 3).forEach(function (id) { salva(daSalvare[id]); }); }, 15000);
  function rileggiOrdini() {
    return chiediDati("ordiniDelGiorno", giorno()).then(function (l) {
      var via = {}; (l || []).forEach(function (o) { via[o.id] = 1; if (o.stato === "aperto" || o.stato === "sospeso") return; var qui = S.ordini[o.id]; if (daSalvare[o.id] || (qui && (qui.fermo || qui.stampando || qui.pagando))) return;
        if (!qui) { S.ordini[o.id] = o; return; }                                     // lo stesso ordine resta lo stesso oggetto: qualcuno lo può avere in mano
        Object.keys(qui).forEach(function (k) { if (!(k in o) && DI_PASSAGGIO.indexOf(k) < 0) delete qui[k]; }); for (var k in o) qui[k] = o[k]; });
      S.archivioFermo = false; ricordaOggi(); disegna();
    }, function () { S.archivioFermo = true; disegna(); });
  }
  function rileggiCarico() { chiediDati("carico", giorno()).then(function (c) { S.carico = c || {}; disegna(); }, function () { S.carico = caricoDaQui(); disegna(); }); }
  function caricoDaQui() {
    var c = {}; elencoOggi().forEach(function (o) { if (o.stato !== "confermato" || !o.ora) return; var q = quarto(o.ora); c[q] = c[q] || { pizze: 0, burger: 0 }; c[q].pizze += U.contaPizze(o.righe); }); return c;
  }
  function elencoOggi() { return Object.keys(S.ordini).map(function (k) { return S.ordini[k]; }); }
  function daRitirare() {
    return elencoOggi().filter(function (o) { return o.stato === "confermato" && !o.ritirato; }).sort(function (a, b) { return (a.ora ? minuti(a.ora) : 0) - (b.ora ? minuti(b.ora) : 0) || String(a.creato).localeCompare(String(b.creato)); });
  }
  function ritardo(o) { return o.ora && !o.ritirato && o.stato === "confermato" ? ora() - minuti(o.ora) : 0; }

  // ---------- il forno: prima ora libera ----------
  function quarto(t) { var m = minuti(t); return oraDi(m - m % 15); }
  function pizzeIn(q, l) { var n = (S.carico[q] || {}).pizze || 0; if (l && l.originale && l.originale.ora && quarto(l.originale.ora) === q) n -= U.contaPizze(l.originale.righe); return Math.max(0, n); }
  function pieno(t, n, l) {
    if (!n) return false;
    var cap = S.imp.capienza, quanti = Math.ceil(n / cap), q = minuti(quarto(t)), libere = 0;      // un ordine più grande di un quarto d'ora si spalma su quelli prima
    for (var i = 0; i < quanti; i++) libere += Math.max(0, cap - pizzeIn(oraDi(q - i * 15), l));
    return libere < n;
  }
  function posti() {                                 // i quarti d'ora che restano nel servizio di adesso (o nel prossimo)
    var da = ora() + ANTICIPO, out = [];
    SERVIZI.forEach(function (s) { if (out.length) return; for (var m = minuti(s[0]); m <= minuti(s[1]); m += 15) if (m >= da) out.push(oraDi(m)); });
    return out;
  }
  function primaLibera(n, l, da) { return posti().filter(function (t) { return (!da || minuti(t) >= minuti(da)) && !pieno(t, n, l); })[0] || ""; }
  // che cosa non va nell'ora scelta -> { testo, proponi } o null
  function guaioOra(l, n) {
    if (!l.ora || l.modo === "sala") return null;
    var m = minuti(l.ora), aperto = SERVIZI.some(function (s) { return m >= minuti(s[0]) && m <= minuti(s[1]) + 15; });
    if (!aperto) return { testo: "chiusi", proponi: primaLibera(n, l) };
    if (m < ora() + ANTICIPO - 5 && !l.modifica) return { testo: m < ora() ? "gi\u00e0 passata" : "troppo presto", proponi: primaLibera(n, l) };
    if (pieno(l.ora, n, l)) return { testo: "pieno", proponi: primaLibera(n, l, l.ora) || primaLibera(n, l) };
    return null;
  }

  // ---------- gli ordini aperti ----------
  // IL BANCO HA LA PRECEDENZA (01/01/2027). Dorjan: «Io sono a banco… il tasto ascolta premuto… mi suona il telefono… rispondo… dico al cliente Dodi buonasera e
  // ti lascio in attesa un attimo… mi apri la facciata dell'ordine di fianco, della chiamata in arrivo, e mi lasci finire l'ordine che sto prendendo a banco».
  // L'orecchio (dal 9) dice «attesa» quando, con un ordine del banco aperto col tasto, sul cavo c'è una telefonata (su: true) e quando tace (su: false: l'ha messa
  // in attesa, o è finita). In alto compare l'ordine del telefono, vuoto, che aspetta («in linea», poi «in attesa»); quello del banco resta davanti e va avanti.
  // Confermato il banco si passa lì da soli (daVedere); quando la telefonata riprende a scrivere, scrive lì (inizio).
  // Un ordine in attesa vuoto non si butta da solo cambiando scheda; dopo ATTESA_TIENI senza che sia successo niente torna un ordine come gli altri.
  var ATTESA_TIENI = 10 * 60000;
  function inAttesa(l) { return !!l && !!l.attesa && !l.modifica && (!!l.inLinea || Date.now() - l.attesa < ATTESA_TIENI); }
  function cheAspetta(l) { return inAttesa(l) && !l.voce.viva; }
  function attesa(e) {
    var att = S.aperti.filter(inAttesa)[0];
    if (e && e.su) {
      if (!att && S.aperti.some(function (x) { return x.canale === "telefono" && x.voce.viva; })) return;      // (coi due lati del microfono l'ordine del telefono c'è già, e ascolta)
      if (!att) { att = apri({ canale: "telefono" }); att.daVedere = true; var c = S.chiamata; if (c && !c.usata && Date.now() - c.t < 90000) usaChiamata(att); }
      att.attesa = Date.now(); att.inLinea = true;
    } else if (att) { att.inLinea = false; att.attesa = Date.now(); }
    ricordaAperti(); disegna();
  }
  function scadeAttesa() {
    S.aperti.filter(function (l) { return l.attesa && !inAttesa(l); }).forEach(function (l) {
      l.attesa = 0; l.inLinea = false;
      if (eVuoto(l) && !l.voce.viva && !toccato(l) && !l.cliente.nome && !l.modifica && !(S.attivo === l.id && S.vista === "ordine")) butta(l);
    });
  }
  // L'ordine del banco lascia il passo al telefono: quando è confermato, e quando lei tocca l'ordine del telefono che aspetta. Da lì la telefonata apre subito il suo
  // (se no l'orecchio aspetta un quarto di minuto prima di credere che l'ordine lo stia prendendo al telefono)
  function cedi(l, confermato) { var o = orecchio(); if (l && l.voce && l.voce.id && o && typeof o.cedi === "function") try { o.cedi(l.voce.id, !!confermato); } catch (e) { /* non è grave: vale la regola del quarto di minuto */ } }
  function cediBanco() { S.aperti.forEach(function (x) { if (x.voce.viva && x.canale !== "telefono" && !inAttesa(x)) cedi(x, false); }); }
  function attivo() { for (var i = 0; i < S.aperti.length; i++) if (S.aperti[i].id === S.attivo) return S.aperti[i]; return null; }
  function perVoce(id) { return S.aperti.filter(function (l) { return l.voce.id === id; })[0] || S.vivi[id] || null; }
  function eVuoto(l) { return !l.pezzi.filter(U.siVede).length && !l.modifica; }
  function apri(dati) {
    var l = U.nuovo({ id: uuid(), creato: iso(), giorno: giorno() }); for (var k in dati || {}) l[k] = dati[k];
    if (l.canale === "banco" && !l.modifica) l.subito = true;                        // chi è davanti alla cassa aspetta: appena pronto
    S.aperti.push(l); return l;
  }
  function mostra(l) {                               // porta un ordine sullo schermo; quello che c'era resta in alto, in sospeso
    var prima = attivo(); if (prima && prima !== l && eVuoto(prima) && !prima.voce.viva && !inAttesa(prima)) butta(prima);
    S.attivo = l.id; l.daVedere = false; l.nuovo = false; S.panno = { tipo: "tasti", gruppo: "classiche" }; S.lato = "foglio"; vai("ordine");
  }
  function butta(l, lei) {                           // lei = l'ha cancellato lei
    if (lei && !eVuoto(l)) filoOrdine("cassa: eliminato", l, null, false);
    S.aperti = S.aperti.filter(function (x) { return x !== l; }); if (S.attivo === l.id) S.attivo = null;
    if (l.voce.id && lei) buttati[l.voce.id] = 1;
    if (l.voce.viva && ascolti[l.voce.id]) zitto(l);
    if (l.scritto && !l.modifica && W()) W().chiudi(l.scritto);
    if (l.salvato && !l.modifica && !(S.ordini[l.id] && S.ordini[l.id].stato !== "aperto" && S.ordini[l.id].stato !== "sospeso")) salva(ordineDa(l, "annullato"));      // se era già confermato resta com'era
  }
  // millisecondi in cui un tocco non vale: è cambiata la schermata, sono cambiati i tasti, si sta leggendo «Tocca ancora». (Le prove col robot li azzerano)
  var ATTESA = root.DodiSchermata.attesa = { vista: 350, tasti: 260, sicuro: 380 };
  var cambioVista = 0, cambioTasti = 0, soldiDa = 0;
  function vai(v) {
    var a = v === "elenco" && S.vista === "ritiro" ? S.aperti.filter(function (x) { return x.daVedere; })[0] : null; if (a) return mostra(a);
    if (S.vista !== v) { S.vista = v; cambioVista = Date.now(); } S.sicuro = null; ricordaAperti(); disegna();
  }

  function ordineDa(l, stato) {
    var c = U.conto(l);
    return { id: l.id, numero: l.numero || null, giorno: l.giorno, creato: l.creato, modificato: iso(), canale: l.canale, modo: l.modo, cliente: copia(l.cliente), ora: l.ora || "",
      righe: c.righe.map(function (r) { var o = { id: r.id, qta: r.qta, n: r.n, cat: r.cat, reparto: r.reparto, mod: r.mod, note: r.note, gusti: r.gusti, dubbio: r.dubbio || "", prezzo: r.prezzo, aMano: !!r.aMano }; if (r.prezzi) o.prezzi = r.prezzi; return o; }),
      nota: l.nota || "", totale: c.totale, stato: stato, comande: l.comande || [], pagamento: null, scontrino: null, ritirato: null,
      voce: { sentito: stato === "aperto" || stato === "sospeso" ? l.voce.testo : "", tocchi: l.tocchi, corrette: l.corrette }, prova: PROVA, scritto: l.scritto || undefined };
  }
  // gli ordini a metà vanno anche in archivio, ogni tanto e senza aspettare
  var orologioAperti = {};
  function salvaAperto(l) {
    ricordaAperti(); if (eVuoto(l) || l.modifica) return;
    clearTimeout(orologioAperti[l.id]);
    orologioAperti[l.id] = setTimeout(function () { if (S.aperti.indexOf(l) < 0) return; l.salvato = true; chiediDati("salvaOrdine", ordineDa(l, S.attivo === l.id && S.vista === "ordine" ? "aperto" : "sospeso")).catch(function () { /* resta nella memoria dell'apparecchio */ }); }, 1500);
  }

  // ---------- il cliente conosciuto ----------
  function scheda(l) {
    var id = l.cliente.id; if (!id || S.schede[id]) return;
    S.schede[id] = { aspetta: true };
    chiediDati("schedaCliente", id).then(function (s) { if (s) S.schede[id] = s; else delete S.schede[id]; disegna(); }, function () { delete S.schede[id]; });
  }
  function schedaDi(l) { var s = l.cliente.id && S.schede[l.cliente.id]; return s && !s.aspetta ? s : null; }
  function mettiCliente(l, c) { l.cliente = { id: c.id, nome: l.toc.nome ? l.cliente.nome : c.nome, telefono: c.telefono || l.cliente.telefono }; l.candidati = null; if (!l.toc.nome) { l.cliente.nome = c.nome; } scheda(l); salvaAperto(l); }
  function cercaPerNome(l) {                          // un nome sentito o scritto: se in archivio c'è qualcuno si propone, senza decidere da soli
    var n = l.cliente.nome; if (!n || l.cliente.id || l.cercato === n) return; l.cercato = n;
    chiediDati("cercaClienti", { nome: n }).then(function (t) { if (l.cliente.nome === n && !l.cliente.id) { l.candidati = t && t.length ? t : null; disegna(); } }, function () { /* niente archivio, niente proposta */ });
  }
  function ilSolito(l) {
    var s = schedaDi(l), o = s && (s.solito || (s.ultimi || [])[0]); if (!o) return;
    P.pezziDa(o.righe, o.modo).pezzi.forEach(function (p) {
      if (U.conto(l).letti.some(function (x) { return x.n === p.n && x.cat === p.cat; })) return;
      U.mano.aggiungi(l, p, p.qta);
    });
  }

  // ---------- il filo con casa (filo.js, ottavo giro) ----------
  // A schermata aperta il diario è spento (l'app mostra una pagina alla volta): quello che la cassa sente e quello che lei conferma arriva a casa da qui.
  // Mai nomi, numeri di telefono, testo delle note, prezzi. Solo sulla cassa vera con l'orecchio vero: nelle prove col browser, coi dati finti, non parte niente.
  var PAGINA = "cassa-8";
  function filo() { var f = root.DodiFilo; return f && typeof f.scrivi === "function" && usaVero() ? f : null; }
  function filoRighe(righe) {
    return (righe || []).filter(function (r) { return r.cat !== "menu" && r.cat !== "consegna"; }).map(function (r) {
      var y = { q: r.qta, n: r.cat === "altro" ? "A MANO" : r.n, c: r.cat };            // una voce scritta coi tasti delle lettere può essere qualsiasi cosa: il suo nome resta fuori
      if (r.mod && r.mod.length) y.m = r.mod.slice(0, 14); if (r.note && r.note.length) y.t = r.note.slice(0, 8); if (r.gusti) y.g = r.gusti.map(function (g) { return g.n; }); if (r.dubbio) y.d = 1;
      return y;
    });
  }
  function filoComanda(righe) { return righe.map(function (y) { var e = (y.t || []).concat(y.m || []); return y.q + " " + y.n + (y.g ? " (" + y.g.join(" / ") + ")" : "") + (e.length ? " [" + e.join(", ") + "]" : ""); }).join("; "); }
  // l'ordine come l'ha confermato (o buttato) lei: insieme all'episodio dello stesso ascolto dice se la cassa l'aveva scritto giusto da sola
  function filoOrdine(che, l, o, modifica) {
    var f = filo(); if (!f) return;
    try {
      o = o || ordineDa(l, "annullato");
      var righe = filoRighe(o.righe), c = o.cliente || {};
      f.scrivi("serata", Date.now(), { che: che, da: "cassa", pagina: PAGINA, ordine: o.id, voce: l.voce.id || null, passate: (l.passate || []).slice(-6), canale: o.canale, modo: o.modo, ora: o.ora || "", subito: !!l.subito,
        righe: righe, comanda: filoComanda(righe).slice(0, 900), tocchi: l.tocchi || 0, corrette: l.corrette || 0, modifica: !!modifica, nome: c.nome ? "NOME" : "", telefono: !!c.telefono, nota: !!o.nota,
        dubbi: o.righe.filter(function (r) { return r.dubbio; }).length, parole: String(l.voce.testo || "").split(/\s+/).filter(Boolean).length });
    } catch (e) { /* il filo non deve mai fermare la cassa */ }
  }
  // l'ordine come l'ha capito da sola la cassa: lo dice l'orecchio quando l'ordine non può più riprendere (opzione «episodi»). Scritto come nel diario
  function filoEpisodio(e) {
    var f = filo(); if (!f || !e) return;
    try {
      var O = orecchio(), haOra = !!(e.vera || O.oraVera), vera = function (sec) { return e.vera ? e.vera(sec) : O.oraVera(sec); }, secondi = Math.max(0, (e.fine || 0) - (e.inizio || 0));
      var a = haOra ? vera(e.inizio) : Date.now() - secondi * 1000, b = haOra ? vera(e.fine) : a + secondi * 1000;      // (i tempi dell'orecchio sono secondi di suono: li porta all'ora vera lui)
      f.scrivi("episodio", a, { da: "cassa", pagina: PAGINA, voce: e.id, a: f.iso(b), durata: Math.max(1, Math.round((b - a) / 1000)), tipo: e.tipo, lato: e.lato || undefined, testo: e.testo, c: e.c, sicurezza: e.sicurezza, aperto: e.aperto, frase: e.frase,
        comanda: e.comanda, righe: e.righe, conta: e.conta, ora: e.ora, nome: e.nome || "", dubbi: e.dubbi, domande: e.domande, chiuso: e.motivo, ripreso: e.riaperto, ritardo: e.ritardo, rumore: e.rumore, livello: e.livello == null ? null : e.livello,
        lei: e.lei == null ? undefined : e.lei, ripetuto: e.ripetuto || undefined, fr: e.frasi || undefined, gr: e.grande && e.grande.length ? e.grande : undefined, telefono: e.telefono == null ? null : e.telefono });
    } catch (x) { /* idem */ }
  }
  function filoCavo() { try { var t = JSON.parse(root.DodiNativo.telefono()); return t.stato || (t.telefonata ? "telefonata" : "libero"); } catch (e) { return undefined; } }
  function filoBattito() {
    var f = filo(); if (!f) return;
    try {
      var O = orecchio(), st = (O.stato && O.stato()) || {}, m = (O.misure && O.misure()) || {};
      f.scrivi("battito", Date.now(), { da: "cassa", pagina: PAGINA, ok: !!S.orecchio.ok, messaggio: String(S.orecchio.messaggio || "").slice(0, 90) || undefined, buco: st.buco ? String(st.buco).slice(0, 60) : undefined, ritardo: m.ritardo, rumore: m.rumore, livello: m.livello,
        ascoltati: m.ascoltati, rotti: m.rotti, orecchi: m.orecchi, errore: m.errore || undefined, vista: S.vista, aperti: S.aperti.length, vivi: S.aperti.filter(function (l) { return l.voce.viva; }).length, oggi: Object.keys(S.ordini).length,
        cavo: filoCavo(), coda: f.stato().inCoda, stampante: !!(root.DodiPonte && root.DodiPonte.modo === "app") });
    } catch (e) { /* idem */ }
  }
  function filoParti() {
    var f = filo(); if (!f) return;
    try {
      f.accendi({ pagina: PAGINA + " " + (orecchio().VERSIONE || "") });
      f.scrivi("serata", Date.now(), { che: "cassa aperta", da: "cassa", pagina: PAGINA + " " + (orecchio().VERSIONE || ""), schermo: root.innerWidth + "x" + root.innerHeight, prova: PROVA });
      root.setTimeout(filoBattito, 8000); root.setInterval(filoBattito, 60000);
    } catch (e) { /* idem */ }
  }

  // ---------- l'orecchio ----------
  function accendiOrecchio() {
    function no() { S.orecchio = { ok: false, messaggio: S.orecchio.ok ? "Il microfono non parte." : S.orecchio.messaggio }; disegna(); }
    // lo stesso orecchio del diario (quello nuovo, dal 30/12): senza «leggero» ascolterebbe con quello vecchio.
    // cavoSubito: col cavo l'ordine si apre appena comincia la telefonata, senza aspettare di capire «Dodi, buonasera» (Dorjan, 31/12/2026, sera). Erano quattro
    // decimi; da quando ha contato «un secondo da quando schiaccio rispondi a quando si apre l'ordine… se riesci a migliorare meglio» (01/01/2027) è zero:
    // si apre nello stesso momento in cui il cavo dice che la telefonata c'è (orecchio 8)
    try { Promise.resolve(orecchio().accendi({ lati: true, banco: "tasto", cavoSubito: 0, episodi: true, leggero: { peso: 1.6, larghezza: 6, spinta: 1.6, letture: 1 } })).catch(no); } catch (e) { no(); }
  }
  var latiCambiati = false;
  function rifaiAscolto() { if (!latiCambiati || S.aperti.some(function (l) { return l.voce.viva; })) return; latiCambiati = false; try { orecchio().spegni(); } catch (e) { /* era già spento */ } accendiOrecchio(); }
  // Coi due lati del microfono possono essere aperti insieme due ordini a voce, uno al telefono e uno al banco: ognuno ha il suo id
  var ascolti = {};
  function restaVivo(id) { if (S.aperti.some(function (l) { return l.voce.id === id && l.voce.viva; })) return true; delete ascolti[id]; return false; }      // un ascolto morto senza salutare non resta appeso
  function smette(id) { delete ascolti[id]; if (S.ascolto === id) S.ascolto = Object.keys(ascolti).filter(restaVivo).pop() || null; }
  function zitto(l) { var id = l ? l.voce.id : S.ascolto; try { root.DodiOrecchio.finisci(id); if (F && F.orecchio !== root.DodiOrecchio) F.orecchio.finisci(id); } catch (e) { /* si era già fermato */ } if (l) l.voce.viva = false; if (id) smette(id); else S.ascolto = null; }
  var buttati = {};                                  // ordini che lei ha cancellato: se la voce ci torna sopra non si riaprono
  function inizio(e) {
    var l = S.vista === "ordine" ? attivo() : null, tel = e.fonte === "telefono" || !!e.cavo, suo = perVoce(e.id);      // (e.cavo: c'è una telefonata sul cavo, anche se l'ascolto è partito col tasto)
    if (buttati[e.id]) return;
    S.ascolto = e.id; ascolti[e.id] = 1;
    if (S.aperti.some(function (x) { return (x.passate || []).indexOf(e.id) >= 0 && x.voce.id !== e.id; })) { buttati[e.id] = 1; return; }      // un ascolto vecchio di un ordine che ne ha già uno nuovo
    if (suo) {                                       // lo stesso cliente ricomincia a parlare entro pochi secondi: riprende il suo ordine
      suo.voce.viva = true; suo.incerto = false; if (!S.vivi[e.id] && S.vista === "elenco") mostra(suo);
      disegna(); return;
    }
    // il banco ha la precedenza: in alto c'è l'ordine del telefono che aspetta (vedi «attesa»). La telefonata che comincia a scrivere è la sua
    var att = tel && e.fonte !== "tasto" ? S.aperti.filter(cheAspetta)[0] : null;
    if (att) {
      U.attacca(att, e.id); att.canale = "telefono"; att.attesa = 0; att.inLinea = false; if (!att.toc.ora && !att.ora) att.subito = false;
      var occupata = S.vista === "ordine" && attivo() && attivo() !== att && (attivo().voce.viva || lavora());
      if (S.vista !== "ritiro" && !occupata) mostra(att); else att.daVedere = true;
      var ca = S.chiamata; if (ca && !ca.usata && !att.cliente.telefono && Date.now() - ca.t < 90000) usaChiamata(att);
      disegna(); return;
    }
    if (e.fonte === "tasto" && l) { U.attacca(l, e.id); if (e.cavo && !l.modifica && eVuoto(l)) { l.canale = "telefono"; if (!l.toc.ora && !l.ora) l.subito = false; } if (inAttesa(l) || l.canale === "telefono") cedi(l, false); }      // il tasto «Ascolta» vale per l'ordine che si sta guardando
    // un ordine nuovo ancora vuoto prende la prima voce; se però lei ci ha già scritto un nome, quella del telefono è di un altro. Un ordine in sospeso
    // ripreso con un tocco continua solo al banco e solo se riprende subito: due clienti in un ordine sono peggio di due schede
    else if (l && !l.voce.viva && !l.modifica && !(l.cliente.telefono && tel) && (eVuoto(l) ? !tel || !toccato(l) : !tel && l.canale === "banco" && l.ripreso && Date.now() - l.ripreso < 25000)) { U.attacca(l, e.id); l.canale = tel ? "telefono" : "banco"; if (eVuoto(l)) l.subito = !tel; l.ripreso = 0; }
    else {
      if (l && forse(l)) butta(l);
      l = apri({ canale: tel ? "telefono" : "banco" }); U.attacca(l, e.id);
      // sta prendendo i soldi, o sta già scrivendo un altro ordine a voce: questo aspetta in alto (si vede che ascolta) e si apre appena lei ha finito
      var inCorso = S.vista === "ordine" && attivo() && attivo() !== l && (attivo().voce.viva || lavora());
      if (S.vista !== "ritiro" && !inCorso) mostra(l); else l.daVedere = true;
    }
    var c = S.chiamata; if (tel && c && !c.usata && Date.now() - c.t < 90000) usaChiamata(l);
    disegna();
  }
  function inMano() { var p = S.panno; return p.tipo === "riga" || p.tipo === "sposta" ? p.id : p.tipo === "prezzo" ? p.riga : (p.tipo === "tasti" || p.tipo === "cerca") && p.cambia ? p.cambia : null; }
  // sta lavorando su questo ordine: ha una tastiera o un pannello aperto, o l'ha toccato da poco. Lo schermo non cambia da solo sotto le sue dita
  function lavora() { var l = S.vista === "ordine" ? attivo() : null; return !!l && (S.panno.tipo !== "tasti" || !!S.panno.cambia || (Date.now() - (l.toccoDa || 0) < 12000 && (!eVuoto(l) || toccato(l)))); }
  function toccato(l) { return l.toc.ora || l.toc.nome || l.toc.modo || !!l.nota || l.pezzi.some(function (s) { return s.tolta || U.toccato(s); }); }
  function forse(l) { return !!l.incerto && !l.voce.viva && !toccato(l); }      // l'orecchio dice che non era un ordine, e lei non ha toccato niente
  // telefono o banco: prima lo dice la frase, poi lo corregge il suono
  function canaleDa(l, fonte) {
    if ((fonte !== "telefono" && fonte !== "banco") || fonte === l.canale || l.modifica || l.voce.tasto) return;
    l.canale = fonte; if (!l.toc.ora && !l.ora) l.subito = fonte === "banco";
  }
  // Chi ha chiamato e non ha trovato risposta. Il numero lo manda il cellulare degli ordini mentre squilla. Se entro un minuto e un quarto nessuno ci ha parlato, o se squilla un altro mentre lei è
  // al telefono, la chiamata è persa: si dice in basso, e con un tocco gli si scrive
  var RISPOSTA = 75000, PERSA_TIENI = 15 * 60000;
  function stessoNumero(a, b) { a = String(a || "").replace(/\D/g, ""); b = String(b || "").replace(/\D/g, ""); return a.length > 5 && a.slice(-9) === b.slice(-9); }
  function squilla(c) {
    var prima = S.chiamata, vive = S.aperti.filter(function (x) { return x.canale === "telefono" && x.voce.viva; }), senza = vive.filter(function (x) { return !x.cliente.telefono; });
    if (prima && !prima.usata && !stessoNumero(prima.telefono, c.telefono)) persa(prima); ritrovato(c.telefono);
    S.chiamata = { telefono: c.telefono || "", cliente: c.cliente || null, t: Date.now(), occupato: vive.length > senza.length };
    if (senza.length === 1) usaChiamata(senza[0]); disegna();
  }
  function persa(c) { if (c.persa || c.usata) return; c.persa = true; if (!c.telefono) return; ritrovato(c.telefono); S.perse.push({ telefono: c.telefono, cliente: c.cliente, t: c.t }); if (S.perse.length > 12) S.perse.shift(); ricordaAperti(); }
  function ritrovato(n) { S.perse = S.perse.filter(function (x) { return !stessoNumero(x.telefono, n); }); }      // ha richiamato, o ha già il suo ordine
  function guardaPerse() { var c = S.chiamata, ora_ = Date.now(); if (c && !c.usata && !c.persa && ora_ - c.t > RISPOSTA) persa(c); S.perse = S.perse.filter(function (x) { return ora_ - x.t < PERSA_TIENI && !elencoOggi().some(function (o) { return o.stato === "confermato" && stessoNumero(o.cliente.telefono, x.telefono) && Date.parse(o.creato) > x.t - 60000; }); }); }
  function usaChiamata(l) { var c = S.chiamata; c.usata = true; ritrovato(c.telefono); l.cliente.telefono = c.telefono; if (c.cliente) mettiCliente(l, c.cliente); }
  // SCRIVERE SUBITO GIUSTO (vedi U.senti): finché l'orecchio manda parole il testo è «in arrivo» e le righe dubbie aspettano. Quando non cambia più da FERMO_MS,
  // e l'orecchio grande ha finito di rileggere (al massimo FERMO_MAX), lo stesso testo si rilegge per intero e si scrive quello che aspettava. Anche prima di
  // «Conferma», e quando l'ordine finisce: niente resta in sospeso
  var FERMO_MS = 1500, FERMO_MAX = 6000, fermi = {};
  function fermaOra(id) { var f = fermi[id]; if (!f) return; clearTimeout(f.t); delete fermi[id]; parole(f.e, true); }
  function aspettaFermo(e) {
    var da = Date.now();
    (function giro(tra) {
      fermi[e.id] = { e: e, t: setTimeout(function () { var l = perVoce(e.id); if (l && rilegge(l) && Date.now() - da < FERMO_MAX) giro(300); else fermaOra(e.id); }, tra) };
    })(FERMO_MS);
  }
  function parole(e, fermo) {
    var l = perVoce(e.id); if (!l) return;
    if (fermi[e.id]) { clearTimeout(fermi[e.id].t); delete fermi[e.id]; }
    var inArrivo = !e.definitivo && !fermo;
    if (!S.vivi[e.id]) { canaleDa(l, e.fonte); if (e.cavo && l.canale !== "telefono" && !l.modifica) { l.canale = "telefono"; if (!l.toc.ora && !l.ora) l.subito = false; } }
    U.senti(l, e.testo, { adesso: Date.now(), ora: adesso(), tasto: !!e.fonte || /^tasto/.test(String(e.id)), inArrivo: inArrivo });      // (quello vero il saluto l'ha già tolto)
    if (inArrivo) aspettaFermo(e);
    if (e.nomiIncerti) l.nomiIncerti = e.nomiIncerti;
    l.ripetuto = !!e.ripetuto;
    l.scelta = S.attivo === l.id ? inMano() : null;
    U.mano.segui(l, function (id) { return S.aperti.filter(function (x) { return x.id === id; })[0]; }).forEach(function (x) {
      var o = S.ordini[x.ordine], d = S.aperti.filter(function (y) { return y.id === x.ordine; })[0]; if (!o && !d) return;
      avvisa("chiedi", "Nell'ordine " + (d ? chiE(d) : "di " + chiSono(o)) + " \u00e8 cambiata la riga spostata: " + x.riga.qta + " " + nome(x.riga) + x.riga.mod.map(function (t) { return " " + U.belloMod(t); }).join("") + "."); });
    if (S.vivi[e.id]) { dopoConferma(l); return; }
    // coi due lati del microfono la frase della ragazza apre tutti e due gli ordini: si va da soli su quello dove il cliente sta parlando
    var c = !fermo && S.vista === "ordine" ? attivo() : null;                 // (rileggendo un testo fermo non si salta da un ordine all'altro)
    if (c && c !== l && l.daVedere && c.voce.viva && eVuoto(c) && !toccato(c) && !eVuoto(l) && !lavora()) { l.daVedere = false; c.daVedere = true; mostra(l); cambioVista = Date.now() + 250; }
    cercaPerNome(l); salvaAperto(l); disegna();
  }
  function fine(e) {
    fermaOra(e.id);
    smette(e.id);
    if (S.vivi[e.id]) { var v = S.vivi[e.id]; v.voce.viva = false; scorda(e.id); disegna(); return; }
    var l = perVoce(e.id); if (!l) return; l.voce.viva = false; l.ripreso = 0;
    // «nessun ordine»: era una domanda o uno sbaglio di numero. Se lei ha toccato qualcosa resta; se qualche riga c'è, si chiede invece di farla sparire
    var niente = e.perche === "nessun ordine" && !toccato(l);
    if (eVuoto(l) && !inAttesa(l) && !toccato(l) && !(S.attivo === l.id && lavora()) && (niente || (!l.cliente.nome && !l.cliente.telefono))) { butta(l); if (S.vista === "ordine" && !attivo()) vai("elenco"); }
    else if (niente) l.incerto = true;
    salvaAperto(l); disegna();
  }
  function scorda(id) { setTimeout(function () { var v = S.vivi[id]; if (v && !v.novita && !v.voce.viva) delete S.vivi[id]; }, 40000); }      // l'orecchio riapre entro 20 secondi
  // l'ordine è già confermato e il cliente aggiunge qualcosa: non si perde, si propone
  function firmaRighe(l) { return U.conto(l).righe.map(function (r) { return r.qta + U._firma(r); }).join("&"); }
  function firmaTutto(l) { return [firmaRighe(l), l.ora || "", l.cliente.nome || "", l.cliente.telefono || "", l.nota || "", l.modo].join("@"); }      // anche l'ora, il nome e la nota sono un cambiamento
  function dopoConferma(l) {
    var o = S.ordini[l.id]; if (!o || o.stato !== "confermato") return;
    var righe = firmaRighe(l) !== l.firmata, altro = [];
    if (l.ora && l.ora !== o.ora) altro.push("la vuole per le " + l.ora);
    if (l.cliente.nome && l.cliente.nome !== o.cliente.nome) altro.push("a nome " + l.cliente.nome);
    if (allergie(l) > (l.avvisiPrima || 0)) altro.push("parla di allergie");
    if (!righe && !altro.length) { if (l.novita) { l.novita = null; if (S.avviso && S.avviso.fai === "novita") S.avviso = null; disegna(); } return; }
    var prima = U.conto(U.daOrdine(o)).letti, dopo = U.conto(l).letti, piu = [];
    dopo.forEach(function (r) { var p = prima.filter(function (x) { return x.n === r.n && x.cat === r.cat; }).reduce(function (t, x) { return t + x.qta; }, 0), q = dopo.filter(function (x) { return x.n === r.n && x.cat === r.cat; }).reduce(function (t, x) { return t + x.qta; }, 0); if (q > p) piu.push((q - p) + " " + nome(r)); });
    if (piu.length) altro.unshift("aggiunge: " + piu.join(", ")); else if (righe) altro.unshift("cambia qualcosa");
    l.novita = (o.cliente.nome || "Ordine " + (o.numero || "")) + (piu.length ? " " : ": ") + altro.join(", ") + ". Tocca per vedere.";      // resta finché lei non la guarda (avvisoFisso)
    avvisa("chiedi", l.novita, "novita", o.id);
  }
  function novitaDaVedere() { var k = Object.keys(S.vivi).filter(function (x) { var o = S.ordini[S.vivi[x].id]; return S.vivi[x].novita && o && o.stato === "confermato"; })[0]; return k ? { tipo: "chiedi", testo: S.vivi[k].novita, fai: "novita", id: S.vivi[k].id } : null; }

  // ---------- gli ordini scritti su WhatsApp (scritti.js) ----------
  // Un messaggio che è un ordine diventa una scheda in alto, e non copre mai quello che lei sta facendo. Il resto (una domanda, un tavolo, un vocale) è una riga in basso: un tocco e si apre la chat
  function W() { return root.DodiScritti || null; }
  function daScritto(l) { return !!l.scritto && /^w:/.test(l.voce.id || ""); }         // il testo è ancora solo quello del messaggio: nessuno ci ha parlato sopra
  function arrivaScritto(c) {
    var l = S.aperti.filter(function (x) { return x.scritto === c.id; })[0], o = c.ordine && S.ordini[c.ordine], tipo = c.letto.tipo;
    if (l) { if (tipo !== "grazie" || !eVuoto(l)) leggiScritto(l, c); if (S.attivo !== l.id || S.vista !== "ordine") l.nuovo = true; salvaAperto(l); disegna(); return; }
    if (tipo === "grazie") { if (o) W().chiudi(c.id); return; }                        // «ok grazie» dopo la conferma: non serve guardarlo
    if (o && o.stato === "confermato" && !o.ritirato) return mettiMessaggio(c, "cambia");
    if (tipo !== "ordine") return mettiMessaggio(c, tipo);
    l = apri({ canale: "scritto", scritto: c.id, nuovo: true }); U.attacca(l, "w:" + c.id); l.voce.viva = false; togliMessaggio(c.id);
    leggiScritto(l, c); salvaAperto(l); disegna();
  }
  function leggiScritto(l, c) {
    l.messaggio = { chi: c.nome, testi: c.messaggi.map(function (m) { return m.testo; }), quando: c.da, avvisi: (c.letto.avvisi || []).slice() };
    if (l.modifica || !daScritto(l)) { l.messaggio.ancora = true; return; }             // un cambiamento detto a parole («anzi fai 3») lo fa lei: le righe restano ferme e il messaggio si vede
    if (c.numero && !l.cliente.telefono) { l.cliente.telefono = c.numero; riconosci(l); }
    U.senti(l, c.letto.detto, { adesso: Date.now(), ora: new Date(adesso().getTime() - Math.max(0, Math.min(3600000, Date.now() - c.da))), tasto: true });
    if (!l.toc.nome && !l.cliente.nome) l.cliente.nome = c.letto.nome;
    l.oraChiesta = c.letto.ora || ""; l.scelta = S.attivo === l.id ? inMano() : null;
    if (!l.cliente.telefono) cercaPerNome(l);
  }
  function riconosci(l) {                            // il numero è quello di un cliente in archivio?
    var n = l.cliente.telefono; chiediDati("cercaClienti", { telefono: n }).then(function (t) {
      if (l.cliente.telefono !== n || l.cliente.id || !t || t.length !== 1) return; var detto = l.sentito.nome || (l.toc.nome ? l.cliente.nome : ""); mettiCliente(l, t[0]); if (detto) l.cliente.nome = detto; disegna(); }, function () { /* senza archivio resta il nome del messaggio */ });
  }
  function mettiMessaggio(c, tipo) {
    var u = c.messaggi[c.messaggi.length - 1], era = S.messaggi.filter(function (x) { return x.id === c.id; })[0]; togliMessaggio(c.id);
    S.messaggi.push({ id: c.id, nome: c.letto.nome || c.nome, tipo: era && era.tipo === "cambia" ? "cambia" : tipo, testo: c.testo || (u ? u.testo : ""), t: era ? era.t : Date.now(), ordine: c.ordine }); if (S.messaggi.length > 20) S.messaggi.shift(); ricordaAperti(); disegna();
  }
  function togliMessaggio(id) { S.messaggi = S.messaggi.filter(function (x) { return x.id !== id; }); }
  function corto(t, n) { t = String(t || "").replace(/\s*\n\s*/g, " \u00b7 ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "\u2026" : t; }
  function messaggioDaVedere() {
    var l = S.vista === "ordine" ? null : S.aperti.filter(function (x) { return x.scritto && x.nuovo; })[0], m = S.messaggi[0], n;
    if (l) return { tipo: "chiedi", testo: "Ordine su WhatsApp" + (l.cliente.nome ? " da " + l.cliente.nome : "") + ": " + corto(breve(U.conto(l).righe) + (l.ora ? ", " + l.ora : ""), 80), fai: "aperto", id: l.id };
    if (!m) { var p = S.perse[0], q; if (!p) return null; q = new Date(p.t + adesso().getTime() - Date.now()); return { tipo: "chiedi", testo: (p.cliente && p.cliente.nome ? p.cliente.nome : telefono(p.telefono)) + " ha chiamato alle " + due(q.getHours()) + ":" + due(q.getMinutes()) + " e non ha trovato risposta" + (W() && W().cellulare(p.telefono) ? ". Tocca per scrivergli" : ": richiamalo"), fai: "scriviPersa", id: p.telefono }; }
    n = m.nome || "Un cliente";
    var t = { cambia: n + " scrive ancora: \u00ab" + corto(m.testo, 70) + "\u00bb", vocale: n + " ha mandato un vocale: tocca e fallo sentire qui", foto: n + " ha mandato una foto o un allegato", chiamata: n + " ha chiamato su WhatsApp", tavolo: n + " chiede un tavolo: \u00ab" + corto(m.testo, 70) + "\u00bb" }[m.tipo] || n + " scrive: \u00ab" + corto(m.testo, 80) + "\u00bb";
    return { tipo: "chiedi", testo: t, fai: m.tipo === "cambia" ? "cambiaScritto" : "chat", id: m.id };
  }
  // la conferma al cliente: parte dal suo «Conferma», mai prima. In prova si vede e basta
  function testoConferma(o, chiesta, cambiato) { return W().conferma(o, { nome: nome, totale: S.imp.totale === true, chiesta: chiesta || "", cambiato: !!cambiato }); }
  function rispondiScritto(o, chiesta, vecchio) {
    if (!W()) return; W().chiudi(o.scritto, o.id); togliMessaggio(o.scritto); delete o.daRispondere; delete o.risposto;
    if (S.imp.risposta === "no" || (vecchio && vecchio.ora === o.ora && JSON.stringify(vecchio.righe.map(function (r) { return [r.qta, U._firma(r)]; })) === JSON.stringify(o.righe.map(function (r) { return [r.qta, U._firma(r)]; })))) return;
    var t = testoConferma(o, chiesta, vecchio); if (PROVA) return fumetto(t, o);
    if (W().rispondi(o.scritto, t)) o.risposto = iso(); else o.daRispondere = t;
  }
  function fumetto(t, o) { S.mandato = { testo: t, id: o.id }; if (cartaFinta) { var e = doc.createElement("p"); e.className = "fumetto"; e.textContent = t; cartaFinta.insertBefore(e, cartaFinta.firstChild); } }
  function offri(o) { return S.imp.risposta !== "no" && !o.scritto && o.canale === "telefono" && !o.risposto && !!W() && !!o.cliente.telefono && W().cellulare(o.cliente.telefono) && (PROVA || !!W().stato().app); }

  // ---------- avvisi: una riga sola, in basso a sinistra ----------
  var orologioAvviso = null;
  function avvisa(tipo, testo, fai, id) {
    clearTimeout(orologioAvviso); S.avviso = { tipo: tipo, testo: testo, fai: fai || null, id: id || null };
    if (tipo === "bene") orologioAvviso = setTimeout(function () { S.avviso = null; disegna(); }, fai ? 25000 : 7000);
    disegna();
  }

  // ---------- conferma e stampa ----------
  function fotografa(o) { return copia({ righe: o.righe, ora: o.ora, cliente: o.cliente, modo: o.modo, nota: o.nota }); }
  function perStampa(o) { var x = copia(o); x.righe = U.perCucina(x.righe); return x; }
  function chiSono(o) { return (o.cliente.nome || "Ordine" + (o.numero ? " " + o.numero : "")) + (o.ora ? " " + o.ora : ""); }
  // L'orecchio grande ci mette un paio di secondi a rileggere una frase: se la ragazza conferma proprio in quel momento si aspetta lui, non più di tre secondi. Una comanda giusta vale l'attesa
  function rilegge(l) { try { var o = orecchio(); return !!(l.voce && l.voce.id && l.voce.viva && o && o.rilegge && o.rilegge(l.voce.id)); } catch (e) { return false; } }
  function conferma(l) {
    if (l.voce && l.voce.id) fermaOra(l.voce.id);                             // quello che la voce teneva in sospeso si scrive prima di confermare
    if (l.inCorso || (eVuoto(l) && !l.modifica)) return;
    if (l.rilegge && Date.now() < l.rilegge) return;                          // sta già aspettando: un secondo tocco non cambia niente
    if (l.rilegge !== 0 && rilegge(l)) {
      l.rilegge = Date.now() + 3000; disegna();
      var giro = setInterval(function () { if (rilegge(l) && Date.now() < l.rilegge) return; clearInterval(giro); l.rilegge = 0; if (S.aperti.indexOf(l) >= 0) conferma(l); }, 100); return;
    }
    l.rilegge = null;
    var adesso_ = S.ordini[l.id];                    // l'ordine com'è in questo momento: mentre lei lo cambiava possono averlo pagato
    if (l.modifica && adesso_ && (adesso_.pagamento || adesso_.pagando)) return avvisa("chiedi", "\u00c8 gi\u00e0 pagato: per aggiungere fai un ordine nuovo.");
    l.inCorso = true;
    var vecchio = l.modifica && adesso_ ? adesso_ : l.originale || null, o = ordineDa(l, "confermato");
    filoOrdine("cassa: confermato", l, o, !!vecchio);
    if (o.scritto) rispondiScritto(o, l.oraChiesta, vecchio);
    if (vecchio) { o.numero = vecchio.numero; o.comande = vecchio.comande || []; o.uscito = vecchio.uscito; o.voce.tocchi += (vecchio.voce || {}).tocchi || 0; }
    o.fermo = true; o.daStampare = vecchio ? "modifica" : "nuovo"; S.ordini[o.id] = o; S.aperti = S.aperti.filter(function (x) { return x !== l; }); if (S.attivo === l.id) S.attivo = null;
    clearTimeout(orologioAperti[l.id]);
    // il cliente può parlare ancora, o ricominciare entro pochi secondi: quello che aggiunge si propone, non si perde e non apre un ordine doppio
    if (l.voce.id && !daScritto(l)) { cedi(l, true); S.vivi[l.voce.id] = l; l.originale = null; l.modifica = false; l.salvato = false; l.firmata = firmaRighe(l); l.avvisiPrima = allergie(l); l.novita = null; if (!l.voce.viva) scorda(l.voce.id); }
    if (!vecchio && (o.modo === "sala" || o.canale === "banco") && S.imp.banco === "paga") { S.ritiro = o.id; S.subito = true; soldiDa = Date.now() + 900; vai("ritiro"); }
    else { var poi = S.aperti.filter(function (x) { return x.daVedere; })[0]; if (poi) { mostra(poi); cambioVista = Date.now(); } else vai("elenco"); }      // l'altro cliente che stava già parlando
    var salvato = salva(o); scriviAperti(); scriviOggi();      // subito, senza aspettare: se la pagina si chiude adesso, riaprendola la comanda esce lo stesso
    salvato.then(function () { if (o.cliente.telefono && !o.cliente.id) return chiediDati("salvaCliente", { id: null, nome: o.cliente.nome, telefono: o.cliente.telefono, nota: "" }).then(function (c) { if (c && c.id) { o.cliente.id = c.id; salva(o); } }); }).catch(function (e) { if (e && e.codice === "NUMERO") avvisa("chiedi", chiSono(o) + ": il telefono \u00e8 sbagliato, la prossima volta non lo riconosco.", null, o.id); });
    // il numero lo dà l'archivio: si aspetta poco, la comanda deve uscire subito
    conTempo(salvato, 600).then(function () { return stampa(o, vecchio ? "modifica" : "nuovo"); });
  }
  function stampa(o, motivo) {
    var opz = { motivo: motivo }; if (motivo === "modifica") opz.prima = perStampa(o.uscito || o);
    var foto = fotografa(o); o.stampando = true; if (motivo !== "ristampa") o.daStampare = motivo; disegna();
    var p; try { p = Promise.resolve(root.DodiPonte.stampaComande(perStampa(o), opz)); } catch (e) { p = Promise.reject(e); }
    return p.then(function (r) { return r; }, function () { return { ok: false, comande: [], messaggio: "La stampante delle comande non risponde." }; }).then(function (r) {
      delete o.stampando; delete o.daStampare; o.fermo = false;
      (r.comande || []).forEach(function (c) { if (!c.gia) o.comande = (o.comande || []).concat([c]); });
      if (r.ok) { if (motivo !== "annullo" && motivo !== "ristampa") o.uscito = foto; o.nonUscita = null; if (S.avviso && S.avviso.id === o.id && S.avviso.fai === "riprova") S.avviso = null; }
      else o.nonUscita = { motivo: motivo, testo: r.messaggio || "La comanda non \u00e8 uscita.", incerta: (r.comande || []).some(function (c) { return c.incerto; }) };
      salva(o);
      if (!r.ok) avvisa("errore", chiSono(o) + ": " + (o.nonUscita.testo), "riprova", o.id);
      else if ((r.comande || []).length) { var of = motivo === "nuovo" && offri(o); avvisa("bene", (motivo === "modifica" ? "Modifica uscita \u00b7 " : motivo === "annullo" ? "Annullo uscito \u00b7 " : "Comanda uscita \u00b7 ") + chiSono(o) + (motivo === "annullo" || motivo === "ristampa" ? "" : o.risposto ? " \u00b7 risposto su WhatsApp" : of ? ". Tocca: conferma su WhatsApp" : ""), of ? "mandaConferma" : null, o.id); }
      else if (motivo === "modifica") avvisa("bene", "Segnato. In cucina non cambia niente.", null, o.id);
      disegna(); return r;
    });
  }

  // ---------- si paga ----------
  function paga(o, tipo) {
    if (o.pagando || o.pagamento || S.pagando) return;
    var cambia = S.aperti.filter(function (x) { return x.id === o.id && x.modifica; })[0], subito = S.subito;
    if (cambia) { mostra(cambia); return avvisa("chiedi", "Lo stavi cambiando: finisci la modifica, poi si paga."); }
    o.pagando = tipo; S.pagando = o.id; disegna();
    var c = U.conto(U.daOrdine(o)); if (!c.manca.length) { o.totale = c.totale; }
    function segna(e) {
      o.pagamento = { tipo: tipo, importo: o.totale, quando: iso() }; if (e) o.scontrino = e; else o.pagamento.daDish = true;
      if (!subito) o.ritirato = iso();
      salva(o); avvisa(e ? "bene" : "chiedi", e ? "Pagato, " + (tipo === "carta" ? "carta" : "contanti") + " \u00b7 " + euro(o.totale) + " \u00b7 " + chiSono(o) : "Segnato pagato. Lo scontrino fallo da DISH.", null, o.id);
      if (S.ritiro === o.id) { S.subito = false; S.ritiro = null; if (S.vista === "ritiro") vai("elenco"); }
    }
    if (S.imp.daDish) { delete o.pagando; S.pagando = null; segna(null); return; }
    var p; try { p = Promise.resolve(root.DodiPonte.scontrino(o, { tipo: tipo })); } catch (e) { p = Promise.reject(e); }
    p.then(function (e) { return e; }, function () { return { ok: false, incerto: true, errore: "La stampante degli scontrini non ha risposto." }; }).then(function (e) {
      delete o.pagando; S.pagando = null;
      if (e.ok) segna(e);
      else if (e.incerto) { o.scontrino = { ok: false, incerto: true, tipo: tipo, subito: subito }; salva(o); }
      else { o.erroreScontrino = e.errore || "Lo scontrino non \u00e8 uscito."; o.tipoProvato = tipo; }
      disegna();
    });
  }
  function guardato(o, si) {
    var inc = o.scontrino || {}, e; try { e = root.DodiPonte.scontrinoGuardato(o, si); } catch (x) { e = null; }
    if (si) {
      o.scontrino = e && e.ok ? e : { ok: true, incerto: false, numero: null, importo: o.totale }; o.pagamento = { tipo: inc.tipo, importo: o.totale, quando: iso() }; if (!inc.subito) o.ritirato = iso();
      salva(o); S.subito = false; S.ritiro = null; avvisa("bene", "Pagato \u00b7 " + euro(o.totale) + " \u00b7 " + chiSono(o), null, o.id); vai("elenco");
    } else { o.scontrino = null; o.erroreScontrino = "Non \u00e8 uscito: rifallo."; salva(o); disegna(); }
  }

  // ---------- domande, prezzi e proposte sull'ordine che si sta facendo ----------
  function guaiDi(l, c) {                            // id della riga -> quello che c'è da chiedere o da decidere
    var g = {};
    function metti(id, d) { (g[id] = g[id] || []).push(d); }
    l.pezzi.filter(U.siVede).forEach(function (s) {
      var r = c.pezzi.filter(function (x) { return x.id === s.id; })[0]; if (!r) return;
      U.domande(l, s, r).forEach(function (d) { metti(s.id, d); });
      // La versione del mezzo metro l'ha scelta lei col tasto «½ metro da 21», ma gli ingredienti ne dicono un'altra: lo dice la riga («7 ingredienti: è da 23?»)
      // e fra i quattro tasti delle versioni quello giusto diventa giallo. Si risponde lì: tocca il giallo, o ritocca quello acceso per dire «resta così».
      // Niente riquadro con le risposte sopra gli ingredienti: comparendo mentre lei tocca avrebbe spostato i tasti sotto il dito.
      if (r.cat === "mezzometro") {
        var fz = P.fasciaDi(r), giusta = fz.mano && fz.conta !== null ? P.fasciaPer(fz.conta) : null;
        if (giusta && giusta !== fz.id && (r.prezzi || {}).fasciaOk !== giusta) metti(s.id, { tipo: "fascia", giusta: giusta, testo: (fz.conta === 1 ? "1 ingrediente" : fz.conta + " ingredienti") + ": \u00e8 da " + soldi(P.prezzoFascia(giusta, l.modo)) + "?", risposte: [] });
      }
      var p = c.per[s.id]; if (!p || p.prezzo !== null || /quale|gusti|che pizza|naturale o|limone o/.test(r.dubbio)) return;
      p.cosa.forEach(function (x) {
        if (x === "gusti") return;
        var suo = x === r.n || r.cat === "mezzometro";
        metti(s.id, { tipo: "prezzo", ing: suo ? "" : x, testo: suo ? "Prezzo? Non \u00e8 a listino" : "Prezzo? + " + x.toLowerCase(), risposte: (suo ? [] : [["0", "Gratis"], ["0.5", "+0,50"], ["1", "+1,00"], ["1.5", "+1,50"], ["2", "+2,00"]]).concat([["altro", "Altro prezzo"]]) });
      });
    });
    c.menu.forEach(function (m) {
      if (!m.dubbio) return; var x = m.burger || m.fritto || m.bevanda;
      if (x) metti(x.id, { tipo: "menu", testo: "Men\u00f9: " + m.dubbio, risposte: (/fritto/.test(m.dubbio) ? [["fritti", "Scegli il fritto"]] : /bibita|birra/.test(m.dubbio) ? [["bere", "Scegli da bere"]] : /burger/.test(m.dubbio) ? [["burger", "Scegli il burger"]] : []).concat([["no", "Niente men\u00f9"]]) });
    });
    return g;
  }
  function prezzoDi(c, r) {                          // quanto costa la riga e perché: { euro, sotto }
    var p = c.per[r.id]; if (!p) return { euro: null, sotto: "" };
    var miei = c.menu.filter(function (m) { return m.burger && m.burger.id === r.id; }), t = 0, nomi = {};
    if (p.fuori) { if (p.prezzo === null) return { euro: null, sotto: "" }; t += p.fuori * p.prezzo; }
    if (p.menu) {
      if (r.cat === "burger") {
        if (p.extra === null) return { euro: null, sotto: "" };
        miei.forEach(function (m) { var x = P.prezzoMenu(m.nome, r.n, l_modo(c)); if (x === null) t = NaN; else t += x + p.extra; nomi[m.nome] = (nomi[m.nome] || 0) + 1; });
      }
      if (!p.fuori && r.cat !== "burger") return { euro: null, dentro: true, sotto: "nel men\u00f9" };
    }
    var s = Object.keys(nomi).map(function (n) { return (r.qta > 1 && nomi[n] !== r.qta ? nomi[n] + " " : "") + bello(n).replace("Menu", "men\u00f9").replace(" bibita", "").replace(" combo", " combo"); }).join(", ");
    if (p.menu && r.cat !== "burger") s = p.menu + " nel men\u00f9";
    return { euro: isNaN(t) ? null : t, sotto: s };
  }
  function l_modo(c) { return c.modo; }
  function finitiIn(c) {                             // [{ finito, riga }]
    var out = [];
    c.pezzi.forEach(function (r) {
      var dentro = [r.n].concat(r.cat === "mezzometro" ? [] : P.ricetta(r.n, r.cat) || []); (r.gusti || []).forEach(function (g) { dentro = dentro.concat(P.ricetta(g.n, "pizza") || []); (g.mod || []).forEach(function (t) { dentro.push(U.chiaveMod(t)); }); });
      var via = {}; r.mod.forEach(function (t) { var m = P.leggiMod(t); if (m.segno === "\u2212") via[m.ing] = 1; else dentro.push(m.ing); });
      S.finiti.forEach(function (f) { if (dentro.indexOf(f) >= 0 && !via[f]) out.push({ finito: f, riga: r }); });
    });
    return out;
  }
  function allergie(l) { return (l.avvisi || []).filter(function (x) { return /allergi/.test(x); }).length; }      // (gli altri avvisi del cervello sono «domani» e l'ora piena)
  // una riga sola: prima i problemi, poi cosa proporre
  function rigaSotto(l, c) {
    var f = finitiIn(c)[0], R = (root.DodiLingua || {}).MENU_REGOLE || { burger: [] };
    if (f) return { tipo: "chiedi", testo: bello(f.finito) + " finit" + (/A$/.test(f.finito) ? "a" : /[EI]$/.test(f.finito) ? "i" : "o") + ": " + nome(f.riga), fai: "riga", id: f.riga.id };
    if (allergie(l) && !l.allergiaVista) return { tipo: "chiedi", testo: "Ha parlato di allergie: chiedi e scrivilo nella nota", fai: "campo", id: "nota" };
    var av = (l.avvisi || []).filter(function (x) { return !/allergi/.test(x) && (l.avvisiVisti || []).indexOf(x) < 0; })[0]; if (av) return { tipo: "chiedi", testo: av.replace(/\.$/, "") + ". Tocca se va bene", fai: "avvisoVisto", id: "" };
    var sc = schedaDi(l), u = sc && (sc.ultimi || [])[0];
    if (u && u.conNota && !l.nota && !l.allergiaVista) return { tipo: "chiedi", testo: "L'altra volta c'era una nota: allergie?", fai: "campo", id: "nota" };
    var fo = c.pezzi.length ? U.forseAnche(l) : [];
    if (fo.length) return { tipo: "proponi", testo: "Ha detto anche " + fo.slice(0, 2).map(function (x) { return bello(x.n).toLowerCase(); }).join(" e ") + "?", fai: "forse" };
    return null;
  }
  // Quello che la ragazza può proporre al cliente. Dorjan, 31/12/2026: «bisogna che nella schermata alla ragazza escano fuori anche le domande, tipo se
  // vuole qualcosa da bere, se insieme ai panini vuole dei fritti. Dobbiamo incentivare l'upselling». Fino a tre tasti, col colore del gruppo che aprono.
  // Una proposta già toccata non torna (l.proposte): l'ha già chiesto.
  function proposte(l, c) {
    var R = (root.DodiLingua || {}).MENU_REGOLE || { burger: [] }, out = [], viste = l.proposte || {}, x;
    function ha(cat) { return c.pezzi.some(function (r) { return r.cat === cat; }); }
    function metti(id, testo, fai, g, dato) { if (!viste[id]) out.push({ id: id, testo: testo, fai: fai, g: g, dato: dato }); }
    if (!c.pezzi.length) return out;
    var soli = c.pezzi.filter(function (r) { return r.cat === "burger" && R.burger.indexOf(r.n) >= 0 && c.per[r.id].fuori > 0; })[0], combo = c.menu.filter(function (m) { return m.nome === "MENU COMBO" && !m.dubbio; }).length;
    if (soli) { x = P.prezzoMenu("MENU COMBO", soli.n, l.modo) - P.prezzoTasto(soli.n, "burger", l.modo); metti("patate", "Con le patate \u00e8 men\u00f9: " + piuEuro(x), "proposta", "fritti", "patate"); }
    else if ((ha("burger") || ha("panino") || ha("piadina")) && !ha("fritto")) metti("fritti", "Fritti?", "gruppo", "fritti", "fritti");
    if (combo) { x = P.prezzoMenu("MENU COMPLETO BIBITA", "DODI BURGER", l.modo) - P.prezzoMenu("MENU COMBO", "DODI BURGER", l.modo); metti("completo", "Con una bibita \u00e8 completo: " + piuEuro(x), "gruppo", "bere", "bere"); }
    else if (!ha("bevanda")) metti("bere", "Da bere?", "gruppo", "bere", "bere");
    return out.slice(0, 3);
  }
  function conto(l) { var c = U.conto(l); c.modo = l.modo; return c; }
  // Il menù battuto a mano (Dorjan, 31/12/2026, sera: «oltre ai burger ho bisogno che sotto ci sia il menu combo e il menu con bibita»). I tasti non mettono
  // una riga «menù»: mettono i pezzi che mancano (il burger se non ce n'è già uno fuori menù, il fritto, la bibita) e il prezzo lo fa il conto, come sempre.
  // Col menù vanno solo questi quattro fritti: «niente alette e nuggets, quindi non dare la possibilità alla cassiera di selezionarli nel menù».
  var MENU_FRITTI = ["PATATE FRITTE", "ANELLI DI CIPOLLA", "CROCCHETTE DI PATATE", "MOZZARELLINE FRITTE"];
  function menuFatti(c) { var m = c.menu.filter(function (x) { return x.burger && x.fritto; }); return { tutti: m.length, bere: m.filter(function (x) { return x.bevanda; }).length }; }
  function passoMenu(c, p) {                           // -> "burger" | "fritto" | "bibita" | "" (fatto)
    var R = (root.DodiLingua || {}).MENU_REGOLE || { burger: [] }, f = menuFatti(c);
    if (f.tutti <= p.da) return c.pezzi.some(function (r) { return r.cat === "burger" && R.burger.indexOf(r.n) >= 0 && c.per[r.id].fuori > 0; }) ? "fritto" : "burger";
    return p.quale === "bibita" && f.bere <= p.daBere ? "bibita" : "";
  }
  // La voce eliminata non resta nell'elenco. Per dieci secondi in basso c'è scritto cosa è stato tolto: un tocco lì la rimette com'era (un dito sbagliato capita)
  var orologioTolta = null;
  function tolta(r, id) {
    clearTimeout(orologioTolta); S.avviso = { tipo: "tolta", testo: "Tolta: " + r.qta + " " + nome(r) + ". Tocca qui per rimetterla.", fai: "rimetti", id: id };
    orologioTolta = setTimeout(function () { if (S.avviso && S.avviso.fai === "rimetti") { S.avviso = null; disegna(); } }, 10000);
  }

  // ---------- pezzi di schermata ----------
  // Ogni burger ha la sua salsa (Dorjan, 31/12/2026, sera: «per ogni burger voglio la propria salsa»). Dentro resta SALSA, come la scrive il cervello e come
  // esce sulla comanda: qui cambia solo quello che legge la ragazza. Del Classic e del Veggie il nome non si sa: resta «salsa».
  var SALSE = { "DODI BURGER": "SALSA MA CHE TO' DICO A FA'", "BURGERREDOLO": "SALSA SANGUE DI DRAGO", "CHICKEN BURGER": "SALSA CHICKEN FILL" }, SALSA_SOLA = /\bSALSA\b(?! (?:BARBECUE|PICCANTE))/;
  function mods(r, corto) {
    var o = []; r = letta(r);
    var pz = r.cat === "pizza" || r.cat === "calzone", sal = r.cat === "burger" ? SALSE[r.n] : null;
    (r.gusti || []).forEach(function (g, i) { o.push(h("span", { cl: "gusto" }, h("b", {}, (i + 1) + "\u00b0"), " " + bello(g.n), g.mod.map(function (t) { return mod(t); }))); });
    r.mod.forEach(function (t) { o.push(mod(pz && t === "\u2212 POMODORO" ? "BIANCA" : pz && t === "+ POMODORO" && (P.ricetta(r.n, r.cat) || []).indexOf("POMODORO") < 0 ? "ROSSA" : sal ? t.replace(SALSA_SOLA, sal) : t)); }); r.note.forEach(function (t) { o.push(h("span", { cl: "mod" }, t.toLowerCase())); });
    return o.length ? h("span", { cl: "mods" + (corto ? " corte" : "") }, o) : null;
  }
  function mod(t) { var m = /^([+\u2212]) (.*)$/.exec(t); return m ? h("span", { cl: "mod" }, h("b", { cl: m[1] === "+" ? "piu" : "meno" }, m[1]), m[2].toLowerCase()) : h("span", { cl: "mod" }, t.toLowerCase()); }

  function cima() {
    var rit = daRitirare(), tardi = rit.filter(function (o) { return ritardo(o) > 0; }).length;
    return h("header", { cl: "cima" },
      B("elenco", "scheda" + (S.vista === "elenco" || S.vista === "ritiro" ? " qui" : ""), { k: "elenco" }, h("b", {}, "Da ritirare"), h("span", { cl: "conta" }, String(rit.length)), tardi ? h("span", { cl: "conta tardi" }, tardi + " in ritardo") : null),
      // chiesto da Dorjan il 31/12/2026: «voglio un tasto con scritto nuovo ordine» anche quando ce n'è già uno aperto. Sta sempre qui, non si sposta
      doc.documentElement.className === "stretto" ? null : B("nuovo", "scheda nuovoOrdine", { k: "nuovo", "aria-label": "Nuovo ordine" }, ico("piu"), h("b", {}, "Nuovo ordine")),
      h("div", { cl: "aperti", k: "aperti" }, S.aperti.map(function (l) {
        var qui = S.vista === "ordine" && l.id === S.attivo, vis = l.pezzi.filter(U.siVede).length, asp = cheAspetta(l);      // (asp: l'ordine del telefono che aspetta, vedi «attesa»)
        var w = l.canale === "scritto", min = w && l.messaggio && !l.modifica ? Math.floor((Date.now() - l.messaggio.quando) / 60000) : 0;      // chi ha scritto aspetta una risposta: dopo un po' si dicono i minuti, dopo otto in rosso
        return B("aperto", "scheda aperta" + (qui ? " qui" : l.voce.viva ? " ascolta2" : w ? " chat" + (l.nuovo ? " nuovo" : "") + (min >= 8 ? " tardi" : "") : " sospeso") + (asp ? " telAspetta" + (l.inLinea ? " linea" : "") : ""), { k: l.id, "data-id": l.id }, h("b", {}, l.cliente.nome || (l.canale === "telefono" ? "Al telefono" : w ? "Su WhatsApp" : "Al banco")),
          h("span", { cl: "sotto" }, l.voce.viva ? h("i", { cl: "vivo" }) : asp ? h("i", { cl: "vivo tel" }) : null, asp ? (l.inLinea ? "in linea" : "in attesa") + (vis ? " \u00b7 " + vis : "") : qui ? (l.modifica ? "si cambia" : l.voce.viva ? "ascolto" : w ? "WhatsApp" : "aperto") : (l.voce.viva ? "ascolto" : w ? "WhatsApp" + (min >= 3 ? " \u00b7 " + min + " min" : "") : "in sospeso") + (vis && min < 3 ? " \u00b7 " + vis : "")));
      })),
      B("finiti", "scheda piccola" + (S.vista === "finiti" ? " qui" : ""), { k: "finiti" }, h("b", {}, "Finiti"), S.finiti.length ? h("span", { cl: "conta" }, String(S.finiti.length)) : null),
      B("sera", "scheda piccola" + (S.vista === "sera" ? " qui" : ""), { k: "sera" }, h("b", {}, "Fine serata")),
      PROVA ? B("prova", "scheda piccola prova" + (S.vista === "prova" ? " qui" : ""), { k: "prova" }, h("b", {}, "Prova"), h("span", { cl: "sotto" }, oraDi(ora()))) : null);
  }

  // ----- chi deve ritirare -----
  function carta(o, tardi) {
    var guaio = o.nonUscita ? "comanda non uscita" : o.scontrino && o.scontrino.incerto ? "guarda lo scontrino" : "";
    return B("ritiro", "carta" + (tardi ? " tardi" : "") + (guaio ? " guaio" : ""), { k: o.id, "data-id": o.id },
      tardi ? h("span", { cl: "minuti" }, h("b", {}, String(ritardo(o))), " min") : S.imp.elenco === "fila" ? h("span", { cl: "minuti" }, h("b", {}, o.ora || "Subito")) : null,
      h("span", { cl: "chi" }, h("b", {}, o.cliente.nome || "Ordine " + (o.numero || "")), h("span", { cl: "sotto" }, guaio || (tardi ? o.ora + " \u00b7 " : "") + (o.modo === "sala" ? "sala \u00b7 " : o.modo === "consegna" ? "consegna \u00b7 " : "") + riassunto(o.righe))),
      h("span", { cl: "euro" }, o.pagamento ? "pagato" : o.righe.some(function (r) { return r.prezzo === null; }) ? "prezzo?" : euro(o.totale)));
  }
  function vElenco() {
    var tutti = daRitirare(), tardi = tutti.filter(function (o) { return ritardo(o) > 0; }), ore = {}, ordine = [];
    tutti.filter(function (o) { return ritardo(o) <= 0; }).forEach(function (o) { var t = o.ora || "subito"; if (!ore[t]) { ore[t] = []; ordine.push(t); } ore[t].push(o); });
    if (!tutti.length) return h("main", { cl: "elenco vuoto", k: "elenco" }, h("p", { cl: "grande-t" }, "Nessuno da ritirare"), h("p", {}, S.orecchio.ok ? "Al telefono l'ordine si apre con \u00abDodi, buonasera\u00bb. Al banco tocca \u00abAscolta\u00bb o \u00abNuovo ordine\u00bb." : "Il microfono \u00e8 fermo: tocca \u00abNuovo ordine\u00bb e scrivi coi tasti."));
    if (S.imp.elenco === "fila") return h("main", { cl: "elenco", k: "elenco" }, h("div", { cl: "carte" }, tardi.map(function (o) { return carta(o, true); }), ordine.map(function (t) { return ore[t].map(function (o) { return carta(o, false); }); })));
    return h("main", { cl: "elenco", k: "elenco" },
      tardi.length ? h("section", { cl: "scaffale tardi", k: "tardi" }, h("h2", {}, "In ritardo"), h("div", { cl: "carte" }, tardi.map(function (o) { return carta(o, true); }))) : null,
      ordine.map(function (t) { return h("section", { cl: "scaffale", k: t }, h("h2", {}, t === "subito" ? "Subito" : t), h("div", { cl: "carte" }, ore[t].map(function (o) { return carta(o, false); }))); }));
  }

  // ----- l'ordine -----
  function campo(fai, cl, titolo, valore, sotto, a) { return B("campo", "campo " + cl, Object.assign({ "data-id": fai, k: fai }, a || {}), h("span", { cl: "sotto" }, titolo), h("b", {}, valore), sotto ? h("span", { cl: "nota" }, sotto) : null); }
  // il cognome che l'orecchio ha scritto senza esserne sicuro: giallo finché lei non lo guarda
  function nomeIncerto(l) {
    var n = l.cliente.nome; if (!n || l.toc.nome || l.cliente.id || l.nomeVisto === n || !l.nomiIncerti || !l.nomiIncerti.length) return false;
    n = n.toLowerCase().split(" "); return l.nomiIncerti.some(function (w) { return n.indexOf(w) >= 0; });
  }
  function testa(l, c) {
    var n = U.contaPizze(c.pezzi), g = guaioOra(l, n), libera = l.ora || l.subito ? "" : primaLibera(n, l), so = U.oraSentita(l), sn = U.nomeSentito(l), sc = schedaDi(l), persi = sc ? (sc.nonRitirati || []).length : 0, terzo;
    if (sc && (sc.solito || (sc.ultimi || [])[0])) {
      var o = sc.solito || sc.ultimi[0], u = (sc.ultimi || [])[0];
      terzo = B("solito", "campo solito", { k: "solito" }, h("b", {}, sc.solito && sc.solito.ripetuto === false ? "Come l'altra volta?" : "Il solito?"), h("span", { cl: "sotto" }, breve(o.righe)), u && breve(u.righe) !== breve(o.righe) ? h("span", { cl: "sotto" }, "Ultimo " + u.giorno.slice(8) + "/" + u.giorno.slice(5, 7) + ": " + breve(u.righe)) : null);
    } else if (l.candidati && !l.cliente.id) terzo = campo("cliente", "", "Conosciuto?", plurale(l.candidati.length, l.cliente.nome, l.cliente.nome) + " in elenco", "");
    else terzo = campo("telefono", l.cliente.telefono ? "" : "manca", "Telefono", telefono(l.cliente.telefono) || "\u2013", "");
    function posto(q) { return S.panno.tipo === q ? " qui" : ""; }
    return h("section", { cl: "testa", k: "testa" },
      campo("nome", (l.cliente.nome ? nomeIncerto(l) ? "giallo" : "" : "manca") + posto("nome"), nomeIncerto(l) ? "Il nome \u00e8 giusto?" : sc && l.cliente.telefono ? telefono(l.cliente.telefono) : l.modo === "sala" ? "Nome o tavolo" : "Nome", l.cliente.nome || "\u2013", sn ? "Ho sentito " + sn : persi ? plurale(persi, "ritiro mancato", "ritiri mancati") : ""),
      terzo,
      campo("ora", (l.ora || l.subito ? "" : "manca") + (g ? " giallo" : "") + posto("ora"), g ? g.testo + (g.proponi ? " \u00b7 proponi " + g.proponi : "") : "Ritiro", l.ora || (l.subito ? "Appena pronto" : "\u2013"), so ? "Ho sentito " + so : libera ? "prima libera " + libera : ""),
      // «tira via il tasto sala dallo schermo. Facciamo solo asporto, consegna»: la sala resta sul suo palmare con DISH (Dorjan, 31/12/2026)
      h("div", { cl: "modi", k: "modi" }, (S.imp.sala === "si" || l.modo === "sala" ? [["asporto", "Asporto"], ["sala", "Sala"], ["consegna", "Consegna"]] : [["asporto", "Asporto"], ["consegna", "Consegna"]]).map(function (m) { return B("modo", "scelta" + (l.modo === m[0] ? " qui" : ""), { "data-id": m[0], k: m[0], "aria-pressed": String(l.modo === m[0]) }, m[1]); })));
  }
  function breve(righe) {                            // «2 Margherita, 1 Diavola + funghi»
    return P.pezziDa(righe).pezzi.map(letta).map(function (r) { return r.qta + " " + nome(r) + (r.gusti ? " " + r.gusti.map(function (g) { return g.n.toLowerCase(); }).join("/") : "") + r.mod.map(function (t) { return " " + U.belloMod(t); }).join(""); }).join(", ");
  }
  function rigaOrdine(l, c, s, g) {
    if (s.spostata) return null;                     // è nell'altro ordine
    if (s.tolta) return null;                        // «se faccio elimina fai in modo che scompaia del tutto» (Dorjan, 31/12/2026, sera)
    var r = c.pezzi.filter(function (y) { return y.id === s.id; })[0], p = prezzoDi(c, r), gg = (g[s.id] || []).filter(function (d) { return d.tipo !== "prezzo"; }), qui = S.panno.tipo === "riga" && S.panno.id === s.id, nuova = s.visto === undefined;
    if (nuova) s.visto = Date.now();
    return B("riga", "riga g-" + P.gruppoDi(letta(r).n, r.cat) + (qui ? " qui" : "") + (gg.length ? " giallo" : "") + (Date.now() - s.visto < 900 && s.v ? " nuova" : ""), { k: s.id, "data-id": s.id, "aria-pressed": String(qui) },
      h("span", { cl: "qta" }, String(r.qta)),
      h("span", { cl: "cosa" }, h("b", {}, nome(r)), mods(r), gg.length ? h("span", { cl: "domanda" }, gg[0].testo + (gg.length > 1 ? "  (+" + (gg.length - 1) + ")" : "")) : null),
      h("span", { cl: "euro" + (p.euro === null && !p.dentro ? " senza" : "") }, p.dentro ? "" : euro(p.euro), p.sotto ? h("small", {}, p.sotto) : null));
  }
  // Le prime due telefonate vere (29/12/2026, a pranzo) erano senza vivavoce: la ragazza si sentiva benissimo, il cliente per niente, e l'ordine restava vuoto.
  // Dopo un quarto di minuto senza un prodotto lo si dice, invece di restare su «Ti ascolto…»
  function nonSiSente(l) { return l.voce.viva && Date.now() - (l.voce.da || Date.now()) > 15000; }
  function messaggioDi(l) {                          // quello che ha scritto il cliente, sempre sotto gli occhi di chi conferma
    var m = l.messaggio; if (!m) return null; var n = m.testi.length;
    return B("chat", "messaggio", { k: "messaggio", "data-id": l.scritto }, h("span", { cl: "sotto" }, "Scritto da " + m.chi + ". Tocca per aprire la chat"), m.testi.slice(-12).map(function (t, i, z) { return h("p", { cl: m.ancora && i === z.length - 1 ? "ultimo" : "" }, t); }), m.avvisi.map(function (t) { return h("p", { cl: "guardaci" }, t); }));
  }
  function vOrdine(l, c, g) {
    var righe = l.pezzi.filter(function (s) { return !s.eco && !s.divisa && !s.tolta; }), orfani = c.menu.filter(function (m) { return m.dubbio && !m.burger && !m.fritto && !m.bevanda; });
    return h("main", { cl: "ordine", k: "ordine" }, testa(l, c),
      h("section", { cl: "foglio", k: "foglio-" + l.id }, messaggioDi(l), h("div", { cl: "righe" },
        righe.map(function (s) { return rigaOrdine(l, c, s, g); }),
        orfani.length ? B("gruppo", "riga giallo", { k: "orfani", "data-id": "burger" }, h("span", { cl: "qta" }, String(orfani.length)), h("span", { cl: "cosa" }, h("b", {}, bello(orfani[0].nome).replace("Menu", "Men\u00f9")), h("span", { cl: "domanda" }, "Con che burger e che fritto?")), h("span", { cl: "euro" }, "")) : null,
        l.modo === "consegna" ? B("campo", "riga", { k: "consegna", "data-id": "consegna" }, h("span", { cl: "qta" }, ""), h("span", { cl: "cosa" }, h("b", {}, "Consegna"), h("span", { cl: "mods" }, "costo da scrivere a mano")), h("span", { cl: "euro" + (l.consegna === null ? " senza" : "") }, l.consegna === null ? "quanto?" : euro(l.consegna))) : null,
        l.nota ? B("campo", "riga nota", { k: "nota", "data-id": "nota" }, h("span", { cl: "qta" }, "!"), h("span", { cl: "cosa" }, h("b", {}, l.nota))) : null,
        !righe.length && l.modo !== "consegna" ? h("p", { cl: "attesa" + (nonSiSente(l) ? " forte" : (l.voce.viva && l.canale === "telefono") || cheAspetta(l) ? " tel" : ""), k: "attesa" }, nonSiSente(l) ? (l.canale === "telefono" ? "Non sento il cliente: metti il vivavoce, oppure ripeti tu l'ordine." : "Non sento il cliente: ripeti tu l'ordine.") : l.voce.viva ? (l.canale === "telefono" ? "Telefonata in corso. Ti ascolto\u2026" : "Ti ascolto\u2026") : cheAspetta(l) ? (l.inLinea ? "Telefonata in linea\u2026" : "Telefonata in attesa. Quando la riprendi, scrivo qui.") : "Tocca i prodotti, oppure \u00abAscolta\u00bb.") : null,
        B("lato", "riga soloStretto", { k: "piu", "data-id": "banco" }, h("span", { cl: "qta" }, "+"), h("span", { cl: "cosa" }, h("b", {}, "Aggiungi a mano"))))),
      h("section", { cl: "banco", k: "banco" }, banco(l, c, g)));
  }

  // ----- a destra: tasti, correzioni, ora, nome -----
  function chiudiPanno(testo) { return B("fatto", "tasto chiaro", { k: "fatto" }, testo || "Fatto"); }
  function gruppi() {
    return h("div", { cl: "gruppi", k: "gruppi" }, B("cerca", "tasto" + (S.panno.tipo === "cerca" ? " qui" : ""), { k: "cerca", "aria-label": "Cerca" }, ico("cerca")),
      P.tasti.map(function (g) { return B("gruppo", "tasto g-" + g.id + ((S.panno.tipo === "tasti" || S.panno.tipo === "menu") && S.panno.gruppo === g.id ? " qui" : ""), { k: g.id, "data-id": g.id }, g.nome); }), S.panno.cambia ? null : B("fatto", "tasto soloStretto", { k: "fine" }, "Fatto"));
  }
  var VENDUTI = {}; "MARGHERITA SALSICCIA DIAVOLA COTTO WURSTEL BUFALA PATATINE TONNO CRUDO PANCETTA FUNGHI MARINARA PORCINI CIPOLLA ROSSA STRIA SPECK GORGONZOLA".split(" ").concat(["NAPOLI", "4 STAGIONI", "VERDURE GRIGLIATE", "4 FORMAGGI", "VECCHIA MODENA", "CAPRICCIOSA", "ZOLA E SALAMINO", "REGINA MARGHERITA", "GAGLIARDA", "AMATRICE", "MAGISTRALE", "BOSCAIOLA", "BIZZARRA", "5 STAGIONI", "PORCELLONE"]).forEach(function (n, i) { VENDUTI[n] = i + 1; });
  function soldi(x) { return x === null || x === undefined ? "?" : Math.round(x * 100) % 100 ? euro(x) : String(Math.round(x)); }      // 16, 19, 21,50
  // I tasti di un gruppo sfumano dal più acceso al meno acceso (Dorjan, 31/12/2026, sera: «così ogni pizza sembra uguale… teniamo tutto rosso per le pizze
  // classiche, ma vai a sfumare dal più acceso a meno acceso e fai uguale per tutte le categorie»). Per ogni gruppo il colore del primo tasto e quello
  // dell'ultimo: in mezzo si mescolano. La scritta resta quella del gruppo (schermata.css, --gt): le prove controllano che si legga su ogni tasto (4,5 a 1).
  var SFUMA = { classiche: ["#d13f2f", "#7c241c"], bianche: ["#f6efe0", "#b5a88f"], speciali: ["#8a57d6", "#472a78"], mezzi: ["#17806f", "#0e4a43"], burger: ["#9a6234", "#553519"],
    fritti: ["#f7cf4a", "#b08d24"], piadine: ["#ee8a40", "#c26f2e"], panini: ["#d9b47a", "#9f7d47"], insalate: ["#2c8244", "#174a26"], bere: ["#2d76c4", "#1a4474"] };
  function sfuma(gruppo, t) {
    var c = SFUMA[gruppo], o = "#", i, a, b, v;
    for (i = 1; i < 6; i += 2) { a = parseInt(c[0].substr(i, 2), 16); b = parseInt(c[1].substr(i, 2), 16); v = Math.round(a + (b - a) * t).toString(16); o += v.length < 2 ? "0" + v : v; }
    return o;
  }
  function voceTasto(l, v, t) {
    var fin = S.finiti.indexOf(v.n) >= 0 || (P.ricetta(v.n, v.cat) || []).some(function (x) { return S.finiti.indexOf(x) >= 0; });
    var f = v.fascia ? P.fasce.filter(function (x) { return x.id === v.fascia; })[0] : null;
    var gr = P.gruppoDi(v.n, v.cat);
    return B("prodotto", "tasto voce g-" + gr + (fin ? " finito" : ""), { k: v.cat + v.n + (v.fascia || ""), "data-n": v.n, "data-cat": v.cat, "data-fascia": v.fascia || null, style: t === undefined || fin || !SFUMA[gr] ? null : "--k:" + sfuma(gr, t) },
      h("b", {}, f ? "\u00bd metro da " + soldi(P.prezzoFascia(f.id, l.modo)) : acapo(v.cat === "pizza" || v.cat === "piadina" && v.n !== "PIADINA" ? bello(v.n) : nome(v))), f ? h("small", {}, f.nome) : fin ? h("small", {}, "finito") : null);
  }
  function griglia(l, voci) {
    if (S.imp.tasti === "venduti") voci = voci.map(function (v, i) { return { v: v, i: i }; }).sort(function (a, b) { return (VENDUTI[a.v.n] || 99) - (VENDUTI[b.v.n] || 99) || a.i - b.i; }).map(function (x) { return x.v; });
    return h("div", { cl: "griglia", k: "g" + (S.panno.gruppo || "") + S.panno.tipo }, voci.map(function (v, i) { return voceTasto(l, v, voci.length > 1 ? i / (voci.length - 1) : 0); }));
  }
  function tastiera(ok) {
    return h("div", { cl: "tastiera", k: "tastiera" }, ["QWERTYUIOP", "ASDFGHJKL'", "ZXCVBNM"].map(function (r, i) {
      return h("div", { cl: "fila" }, r.split("").map(function (k) { return B("lettera", "tasto lettera", { k: k, "data-id": k }, k); }), i === 2 ? [B("lettera", "tasto lettera larga", { k: "via", "data-id": "via", "aria-label": "Cancella" }, ico("via")), B("lettera", "tasto lettera larga", { k: "spazio", "data-id": " " }, "spazio"), ok ? B("fatto", "tasto lettera larga chiaro", { k: "ok" }, ok) : null] : null);
    }));
  }
  function numeri(piu) { return h("div", { cl: "numeri", k: "numeri" }, ["1", "2", "3", "4", "5", "6", "7", "8", "9", piu, "0", "via"].map(function (k) { return k === "" ? h("span", { k: "x" }) : B("lettera", "tasto lettera", { k: k, "data-id": k }, k === "via" ? ico("via") : k); })); }
  function scritto(titolo, testo, vecchio) { return h("div", { cl: "scritto", k: "scritto" }, h("span", { cl: "sotto" }, titolo), h("b", { cl: testo ? "" : "vecchio" }, testo || vecchio || "\u00a0", h("i", { cl: "cursore" }))); }
  function trovati(l) { return h("div", { cl: "trovati", k: "trovati" }, (l.candidati || []).slice(0, 4).map(function (c) { return B("conosciuto", "tasto voce", { k: c.id, "data-id": c.id }, h("b", {}, c.nome), h("small", {}, telefono(c.telefono))); })); }

  function chiE(l) { return l.cliente.nome ? "di " + l.cliente.nome : l.canale === "telefono" ? "al telefono" : l.canale === "scritto" ? "su WhatsApp" : "al banco"; }
  // in quale ordine va la riga: quelli aperti in questo momento, o uno nuovo
  function vSposta(l, s) {
    var r = U.vista(l, s), altri = S.aperti.filter(function (x) { return x !== l && !x.modifica; });
    return [h("div", { cl: "titolo", k: "titolo" }, h("h3", {}, r.qta + " " + nome(r) + ": dove va?"), chiudiPanno("Lascia qui")),
      h("div", { cl: "griglia", k: "dove" }, altri.map(function (x) { return B("spostaIn", "tasto voce", { k: x.id, "data-id": x.id }, h("b", {}, x.cliente.nome || (x.canale === "telefono" ? "Al telefono" : "Al banco")), h("small", {}, x.pezzi.filter(U.siVede).slice(0, 3).map(function (q) { var v = U.vista(x, q); return v.qta + " " + nome(v); }).join(", ") || "vuoto")); }),
        B("spostaIn", "tasto voce", { k: "nuovo", "data-id": "nuovo" }, h("b", {}, "Un ordine nuovo")))];
  }
  function banco(l, c, g) {
    var p = S.panno, t = p.tipo;
    if (t === "sposta") { var sp = U.trova(l, p.id); if (sp && U.siVede(sp)) return vSposta(l, sp); tuttiTasti(); p = S.panno; t = p.tipo; }
    if (t === "riga") { var s = U.trova(l, p.id); if (s && U.siVede(s)) return correggi(l, c, s, g[s.id] || []); p = S.panno = { tipo: "tasti", gruppo: "classiche" }; t = "tasti"; }
    if (t === "ora") {
      var n = U.contaPizze(c.pezzi), gu = guaioOra(l, n), pp = posti(), libera = primaLibera(n, l), so = U.oraSentita(l);
      return [h("div", { cl: "titolo", k: "titolo" }, h("h3", {}, "Ora di ritiro"), B("subito", "tasto" + (l.subito && !l.ora ? " qui" : ""), { k: "subito" }, "Appena pronto"), B("ora5", "tasto stretto", { k: "m5", "data-id": "-5" }, "\u22125"), B("ora5", "tasto stretto", { k: "p5", "data-id": "5" }, "+5"), chiudiPanno()),
        so || gu ? h("div", { cl: "chiedi", k: "chiedi" }, h("p", {}, so ? "Ho sentito " + so : l.ora + " " + gu.testo), h("div", { cl: "risposte" }, so ? B("ora", "tasto", { k: "so", "data-id": so }, "Metti " + so) : gu.proponi ? B("ora", "tasto", { k: "gu", "data-id": gu.proponi }, "Metti " + gu.proponi) : null)) : null,
        h("div", { cl: "griglia ore", k: "ore" }, pp.map(function (q) { var pi = pizzeIn(q, l), pieno_ = pieno(q, Math.max(n, 1), l); return B("ora", "tasto orario" + (l.ora === q ? " qui" : "") + (pieno_ ? " pieno" : ""), { k: q, "data-id": q }, h("b", {}, q), h("small", {}, pieno_ ? "pieno" : q === libera ? "prima libera" : pi ? plurale(pi, "pizza", "pizze") : "\u00a0"), h("i", { cl: "barra" }, h("i", { style: "width:" + Math.min(100, Math.round(100 * pi / S.imp.capienza)) + "%" }))); })),
        h("div", { cl: "forno", k: "forno" }, h("span", {}, "Forno: " + S.imp.capienza + " pizze ogni quarto d'ora"), B("capienza", "tasto stretto", { k: "c-", "data-id": "-1" }, "\u2212"), B("capienza", "tasto stretto", { k: "c+", "data-id": "1" }, "+"))];
    }
    if (t === "nome") { var sn = U.nomeSentito(l); return [h("div", { cl: "titolo", k: "titolo" }, scritto(l.modo === "sala" ? "Nome o tavolo" : "Nome", p.testo, l.cliente.nome), sn ? B("nomeSentito", "tasto", { k: "sn" }, "Metti " + sn) : null, B("campo", "tasto", { k: "tel", "data-id": "telefono" }, telefono(l.cliente.telefono) || "Telefono")), trovati(l), tastiera("Fatto")]; }
    if (t === "forse") {
      var fo = U.forseAnche(l); if (!fo.length) { tuttiTasti(); p = S.panno; t = p.tipo; }
      else return [h("div", { cl: "titolo", k: "titolo" }, h("h3", {}, "Ha detto anche questo?"), B("forseNo", "tasto chiaro", { k: "forseNo" }, "No, niente")), h("div", { cl: "griglia", k: "forse" }, fo.map(function (x) { return B("forseSi", "tasto voce", { k: x.n, "data-id": x.n }, h("b", {}, bello(x.n)), h("small", {}, "s\u00ec, 1")); }))];
    }
    if (t === "telefono") return [h("div", { cl: "titolo", k: "titolo" }, scritto("Telefono", p.testo, telefono(l.cliente.telefono)), chiudiPanno()), h("div", { cl: "affianco", k: "affianco" }, numeri(""), trovati(l))];
    if (t === "cliente") return [h("div", { cl: "titolo", k: "titolo" }, h("h3", {}, "\u00c8 uno di questi?"), chiudiPanno("No, \u00e8 nuovo")), h("div", { cl: "griglia larghi", k: "cl" }, (l.candidati || []).map(function (x) { return B("conosciuto", "tasto voce", { k: x.id, "data-id": x.id }, h("b", {}, x.nome), h("small", {}, telefono(x.telefono))); }))];
    if (t === "nota") return [h("div", { cl: "titolo", k: "titolo" }, scritto("Nota: esce grande su tutte e due le comande", p.testo, ""), l.nota ? B("notaVia", "tasto", { k: "nv" }, "Togli") : null), h("div", { cl: "trovati", k: "rapide" }, ["Allergia: ", "Celiaco. ", "Senza lattosio. ", "Chiama quando \u00e8 pronto. "].map(function (x) { return B("frase", "tasto", { k: x, "data-id": x }, x.replace(/[.:] $/, "")); })), tastiera("Fatto")];
    if (t === "prezzo" || t === "consegna") return [h("div", { cl: "titolo", k: "titolo" }, scritto(t === "consegna" ? "Costo della consegna" : p.ing ? "Quanto in pi\u00f9 per " + p.ing.toLowerCase() : "Prezzo di " + bello(p.n), p.testo ? p.testo + " \u20ac" : "", ""), B("prezzoOk", "tasto chiaro", { k: "ok" }, "Fatto")), numeri(",")];
    if (t === "manuale") return [h("div", { cl: "titolo", k: "titolo" }, scritto(p.passo === 2 ? "Prezzo" : "Che cos'\u00e8?", p.passo === 2 ? (p.prezzo ? p.prezzo + " \u20ac" : "") : p.testo, ""), h("div", { cl: "tre" }, [["pizzeria", "Pizzeria"], ["cucina", "Cucina"], ["conto", "Solo conto"]].map(function (x) { return B("reparto", "scelta" + (p.reparto === x[0] ? " qui" : ""), { k: x[0], "data-id": x[0] }, x[1]); })), B("manualeOk", "tasto chiaro", { k: "ok" }, p.passo === 2 ? "Fatto" : "Prezzo")), p.passo === 2 ? numeri(",") : tastiera("")];
    if (t === "menu") {
      var pm = passoMenu(c, p), RM = (root.DodiLingua || {}).MENU_REGOLE || { burger: [], fritti: [], bibite: [] };
      if (!pm) { panno("tasti", { gruppo: "burger" }); p = S.panno; t = p.tipo; }
      else {
        var sc = pm === "burger" ? RM.burger.map(function (n) { return { n: n, cat: "burger" }; }) : pm === "fritto" ? MENU_FRITTI.filter(function (n) { return RM.fritti.indexOf(n) >= 0; }).map(function (n) { return { n: n, cat: "fritto" }; }) : RM.bibite.map(function (n) { return { n: n, cat: "bevanda" }; });
        return [gruppi(), h("div", { cl: "titolo", k: "titolo" }, h("h3", {}, (p.quale === "bibita" ? "Men\u00f9 con bibita" : "Men\u00f9 combo") + ": " + (pm === "burger" ? "quale burger?" : pm === "fritto" ? "quale fritto?" : "quale bibita?")), chiudiPanno("Lascia")),
          h("div", { cl: "griglia", k: "menu" + pm }, sc.map(function (v) { var fin = S.finiti.indexOf(v.n) >= 0; return B("menuScelta", "tasto voce g-" + P.gruppoDi(v.n, v.cat) + (fin ? " finito" : ""), { k: v.n, "data-n": v.n, "data-cat": v.cat }, h("b", {}, acapo(nome(v))), fin ? h("small", {}, "finito") : null); }))];
      }
    }
    if (t === "cerca") {
      var q = (p.testo || "").toUpperCase(), voci = []; if (q.length) P.tasti.forEach(function (gr) { gr.voci.forEach(function (v) { var nn = nome(v).toUpperCase(); if (nn.indexOf(q) === 0 || nn.indexOf(" " + q) >= 0 || v.n.indexOf(q) === 0) voci.push(v); }); });
      return [p.cambia ? cambiando(l, p) : gruppi(), h("div", { cl: "titolo", k: "titolo" }, scritto("Cerca", p.testo, "")), h("div", { cl: "trovati voci", k: "voci" }, voci.slice(0, 6).map(function (v) { return voceTasto(l, v); })), tastiera("")];
    }
    var gr = P.tasti.filter(function (x) { return x.id === p.gruppo; })[0] || P.tasti[0], tutte = gr.voci;
    return [p.cambia ? cambiando(l, p) : null, gruppi(), griglia(l, tutte), !p.cambia && gr.id === "mezzi" ? h("div", { cl: "griglia", k: "man" }, B("manuale", "tasto voce", { k: "manuale" }, h("b", {}, "Fuori men\u00f9"), h("small", {}, "nome e prezzo a mano"))) : null,
      !p.cambia && gr.id === "burger" ? h("div", { cl: "griglia", k: "menuTasti" }, [["", "Men\u00f9 combo", "burger e fritto"], ["bibita", "Men\u00f9 con bibita", "burger, fritto e bibita"]].map(function (x) { return B("menuMano", "tasto voce menuTasto", { k: "m" + x[0], "data-id": x[0] }, h("b", {}, x[1]), h("small", {}, x[2])); })) : null];
  }
  function cambiando(l, p) { var s = U.trova(l, p.cambia); return h("div", { cl: "titolo", k: "cambio" }, h("h3", {}, "Al posto di " + (s ? nome(U.vista(l, s)) : "") + ":"), B("riga", "tasto chiaro", { k: "annulla", "data-id": p.cambia }, "Lascia")); }

  // La correzione di una riga (rifatta il 31/12/2026: «c'è troppa confusione nei tasti… se lo schiaccia gli apre tutta una serie di menu, di modifiche o
  // di aggiunte»). In alto il prodotto coi tasti grossi. Sotto ogni cosa ha il suo posto e il suo colore: blu la cottura, rosso quello che si toglie
  // (a sinistra), verde quello che si aggiunge (a destra). Niente prezzi sui tasti: il prezzo si vede sulla riga.
  function correggi(l, c, s, guai) {
    var r = c.pezzi.filter(function (x) { return x.id === s.id; })[0], p = S.panno, cat = r.cat, gi = cat === "mezzometro" ? Math.min(p.gusto || 0, (r.gusti || []).length) : -1, gu = gi >= 0 ? (r.gusti || [])[gi] : null;
    var ric = P.ricetta(gu ? gu.n : r.n, gu ? "pizza" : cat) || [], mm = gu ? gu.mod : r.mod, per = {}, corpo = [];
    mm.forEach(function (t) { per[U.chiaveMod(t)] = t; });
    var sal = cat === "burger" ? SALSE[r.n] : null;
    function ing(n, dentro, riga) {
      var t = per[n], via = t && t.charAt(0) === "\u2212", si = t && !via, scritta = si ? t : n;
      if (sal) scritta = scritta.replace(SALSA_SOLA, sal);
      return B("ingr", "tasto ing" + (via ? " via" : si ? " qui" : ""), { k: (riga || (dentro ? "d" : "a")) + n, "data-id": n, "aria-pressed": String(!!t) }, h("b", {}, acapo((via ? "\u2212 " : "") + scritta.toLowerCase())));
    }
    var sopra = [testaRiga(l, r)];
    var dom = guai.filter(function (x) { return x.tipo !== "fascia"; }), dubF = guai.filter(function (x) { return x.tipo === "fascia"; })[0];
    if (dom.length) sopra.push(h("div", { cl: "chiedi", k: "chiedi" }, h("p", {}, dom[0].testo), dom[0].risposte.length ? h("div", { cl: "risposte" }, dom[0].risposte.map(function (x) { return B("risposta", "tasto", { k: x[0], "data-id": x[0] }, x[1]); })) : null));
    function finale(k) { return sopra.concat([h("div", { cl: "scorre", k: "sc" + s.id + (k || "") }, corpo)]); }
    function vicini(titolo) {
      var voci = P.tasti.reduce(function (a, x) { return a.concat(x.voci); }, []).filter(function (v) { return v.cat === cat && v.n !== r.n; });
      if (cat === "fritto" && (c.per[r.id] || {}).menu > 0) voci = voci.filter(function (v) { return MENU_FRITTI.indexOf(v.n) >= 0; });      // nel menù niente alette e nuggets
      corpo.push(titolo ? h("div", { cl: "eti cambio", k: "h3" }, titolo) : null, h("div", { cl: "griglia", k: "vic" }, voci.map(function (v) { return B("vicino", "tasto voce g-" + P.gruppoDi(v.n, v.cat), { k: v.n, "data-n": v.n, "data-cat": v.cat }, h("b", {}, acapo(cat === "bevanda" || cat === "burger" || cat === "fritto" ? nome(v) : bello(v.n)))); })));
    }
    if (U.GENERICI[r.n] && r.n !== "PIADINA") { vicini(""); return finale("g"); }                  // «una birra»: quale?
    if (cat === "mezzometro") {
      var fsc = P.fasciaDi(r);
      sopra.push(h("div", { cl: "rigaMezzo", k: "gusti" }, h("div", { cl: "tre gusti", k: "g" }, [0, 1, 2].map(function (i) { var x = (r.gusti || [])[i]; return i > (r.gusti || []).length ? null : B("gusto", "scelta" + (i === gi ? " qui" : ""), { k: String(i), "data-id": String(i) }, (i + 1) + "\u00b0 " + (x ? bello(x.n) : "+")); }),
        gu && !p.pizze ? B("gustoCambia", "scelta cambiaGusto", { k: "gc" }, "Cambia gusto") : null),
        // le quattro versioni di DISH. Accesa quella che vale adesso (scelta col tasto, o contata dagli ingredienti). Stanno qui e non nella testata: là, con «Solo uno» e «Sposta», non ci stavano
        h("div", { cl: "fasce", k: "fasce" }, P.fasce.map(function (x) { return B("fascia", "scelta" + (fsc.id === x.id ? " qui" : dubF && dubF.giusta === x.id ? " dubbio" : ""), { k: x.id, "data-id": x.id, "aria-pressed": String(fsc.id === x.id), "aria-label": "Mezzo metro da " + soldi(P.prezzoFascia(x.id, l.modo)) + ", " + x.nome }, soldi(P.prezzoFascia(x.id, l.modo))); }))));
      if (!gu || p.pizze) { corpo.push(h("div", { cl: "griglia", k: "pz" + gi }, (gu ? [B("gustoVia", "tasto voce elimina", { k: "via" }, h("b", {}, "Togli gusto"))] : []).concat(P.pizze().map(function (v) { return B("gustoPizza", "tasto voce g-" + P.gruppoDi(v.n, "pizza") + (gu && gu.n === v.n ? " qui" : ""), { k: v.n, "data-id": v.n }, h("b", {}, acapo(bello(v.n)))); })))); return finale("p" + gi); }
    }
    var cot = P.cotture[cat], basi = [];
    // «Insieme a tirata alta, metti anche l'opzione bianca e rossa… magari vuole una pancetta rossa» (Dorjan, 31/12/2026, sera). Sono il pomodoro tolto o
    // aggiunto, con un tocco solo. Accesa quella che la pizza è adesso: così «Bianca» e il tasto «Pomodoro» di «Togli» dicono sempre la stessa cosa
    if (cat === "pizza" || cat === "calzone") {
      var pom = per["POMODORO"] || "", rossaOra = ric.indexOf("POMODORO") >= 0 ? pom.charAt(0) !== "\u2212" : pom.charAt(0) === "+", biancaOra = ric.length ? !rossaOra : pom.charAt(0) === "\u2212";
      basi = [["BIANCA", "bianca", biancaOra], ["ROSSA", "rossa", rossaOra]].map(function (x) { return B("base", "tasto ing base " + x[1] + (x[2] ? " qui" : ""), { k: x[0], "data-id": x[0], "aria-pressed": String(x[2]) }, h("b", {}, x[1])); });
    }
    if (cot) corpo.push(h("div", { cl: "striscia come", k: "cot" }, h("span", { cl: "eti" }, basi.length ? "Come" : "Cottura"),
      h("div", { cl: "griglia fitta" + (basi.length ? " nove" : "") }, basi.concat(cot.map(function (t) { return B("cottura", "tasto ing modo-" + t.toLowerCase().replace(/ /g, "-") + (r.note.indexOf(t) >= 0 ? " qui" : ""), { k: t, "data-id": t, "aria-pressed": String(r.note.indexOf(t) >= 0) }, h("b", {}, t.toLowerCase())); })))));
    var agg = P.aggiungibili[cat];
    if (agg) {
      // Dorjan, 01/01/2027: «le aggiunte non sono in ordine alfabetico. Mettile in ordine alfabetico per facilità. Tieni magari solo una riga sopra con i…
      // prodotti più usati come aggiunte… mettili nella prima riga, e il resto della roba sotto… in ordine alfabetico». Nella prima riga le più battute su
      // DISH che questa pizza non ha già (P.piuUsate), sotto tutte le altre dalla A alla Z, col nome che si legge sul tasto (la salsa del burger ha il suo).
      // Davanti alle altre resta quello che è già stato aggiunto e non sta nell'elenco
      var usate = ((P.piuUsate || {})[cat] || []).filter(function (n) { return ric.indexOf(n) < 0 && agg.indexOf(n) >= 0; });
      var scritto = function (n) { return sal ? n.replace(SALSA_SOLA, sal) : n; };
      var altri = Object.keys(per).filter(function (n) { return ric.indexOf(n) < 0 && agg.indexOf(n) < 0; }), lista = altri.concat(agg.filter(function (n) { return ric.indexOf(n) < 0 && usate.indexOf(n) < 0; }).sort(function (a, b) { return scritto(a).localeCompare(scritto(b), "it"); }));
      corpo.push(h("div", { cl: "dueCol" + (ric.length ? "" : " sola"), k: "ta" + (gi >= 0 ? gi : "") },
        ric.length ? h("div", { cl: "col togli", k: "togli" }, h("div", { cl: "eti" }, "\u2212 Togli"), h("div", { cl: "griglia" }, ric.map(function (n) { return ing(n, true); }))) : null,
        h("div", { cl: "col aggiungi", k: "agg" }, h("div", { cl: "eti" }, h("span", {}, "+ Aggiungi"),
          [["doppia", "doppia"], ["poca", "poca"], ["parte", "a parte"]].map(function (x) { return B("come", "scelta piccola2" + ((p.come || "") === x[0] ? " qui" : ""), { k: "c" + x[0], "data-id": x[0], "aria-pressed": String((p.come || "") === x[0]) }, x[1]); })),
          usate.length ? h("div", { cl: "griglia usate", k: "usate" }, usate.map(function (n) { return ing(n, false, "u"); })) : null,
          h("div", { cl: "griglia", k: "tutte" }, lista.map(function (n) { return ing(n, false); })))));
    } else {
      if (ric.length) corpo.push(h("div", { cl: "striscia togli", k: "den" }, h("span", { cl: "eti" }, "\u2212 Togli"), h("div", { cl: "griglia fitta" }, ric.map(function (n) { return ing(n, true); }))));
      vicini("Cambia in");                           // bibite, fritti: i vicini di tasto, per cambiare con un tocco solo
    }
    return finale(gi >= 0 ? "g" + gi : "");
  }
  function testaRiga(l, r) {
    var f = r.cat === "mezzometro", altri = S.aperti.some(function (x) { return x !== l && !x.modifica; });
    // «Il tasto elimina mettilo più vicino, più verso dove si vedono gli ordini che si sta componendo»; «il tasto fatto mettimelo di facile uso» (Dorjan, 31/12/2026, sera)
    return h("div", { cl: "titolo dellaRiga g-" + P.gruppoDi(letta(r).n, r.cat), k: "titolo" }, B("togli", "tasto elimina", { k: "togli", "aria-label": "Elimina questa voce" }, ico("cestino"), h("span", {}, "Elimina")),
      B("quanti", "tasto stretto", { k: "-", "data-id": "-1", "aria-label": "Uno in meno" }, "\u2212"), h("b", { cl: "n" }, String(r.qta)), B("quanti", "tasto stretto", { k: "+", "data-id": "1", "aria-label": "Uno in pi\u00f9" }, "+"),
      h("h3", {}, acapo(nome(r))),
      r.qta > 1 ? B("dividi", "tasto", { k: "dividi" }, /^(burger|panino|calzone|mezzometro)$/.test(r.cat) ? "Solo uno" : "Solo una") : null,
      f ? null : B("cambia", "tasto", { k: "cambia" }, "Cambia"), l.modifica || !altri ? null : B("sposta", "tasto", { k: "sposta" }, "Sposta"),
      B("fatto", "tasto fattoRiga", { k: "fatto", "aria-label": "Fatto: torna ai tasti" }, ico("spunta"), h("span", {}, "Fatto")));
  }

  // ----- si paga -----
  function vRitiro(o) {
    var l = U.daOrdine(o), c = conto(l), inc = o.scontrino && o.scontrino.incerto;
    return h("main", { cl: "ritiro", k: "ritiro" },
      h("section", { cl: "foglio", k: "f" + o.id }, h("div", { cl: "righe" }, l.pezzi.map(function (s) { var r = c.pezzi.filter(function (x) { return x.id === s.id; })[0], p = prezzoDi(c, r);
        return h("div", { cl: "riga ferma", k: s.id }, h("span", { cl: "qta" }, String(r.qta)), h("span", { cl: "cosa" }, h("b", {}, nome(r)), mods(r)), h("span", { cl: "euro" + (p.euro === null && !p.dentro ? " senza" : "") }, p.dentro ? "" : euro(p.euro), p.sotto ? h("small", {}, p.sotto) : null)); }),
        l.modo === "consegna" && l.consegna !== null ? h("div", { cl: "riga ferma", k: "cons" }, h("span", { cl: "qta" }), h("span", { cl: "cosa" }, h("b", {}, "Consegna")), h("span", { cl: "euro" }, euro(l.consegna))) : null,
        o.nota ? h("div", { cl: "riga ferma nota", k: "nota" }, h("span", { cl: "qta" }, "!"), h("span", { cl: "cosa" }, h("b", {}, o.nota))) : null)),
      h("section", { cl: "cassa", k: "cassa" },
        h("p", { cl: "chi" }, h("b", {}, o.cliente.nome || "Ordine " + (o.numero || "")), h("span", {}, (o.ora || "appena pronto") + (o.modo === "sala" ? " \u00b7 sala" : o.modo === "consegna" ? " \u00b7 consegna" : "") + (o.cliente.telefono ? " \u00b7 " + telefono(o.cliente.telefono) : ""))),
        inc ? h("div", { cl: "guarda" }, h("p", { cl: "grande" }, "Lo scontrino \u00e8 uscito?"), h("p", { cl: "quanto" }, euro(o.totale) + " \u00b7 " + (o.scontrino.tipo === "carta" ? "carta" : "contanti")), h("p", {}, "La stampante non ha risposto. Guarda la carta: se c'\u00e8, \u00e8 fatto. Da solo non lo rimando.")) :
          [h("p", { cl: "totale" }, c.manca.length ? "prezzo?" : euro(o.totale)), o.pagamento ? h("p", { cl: "gia" }, "Gi\u00e0 pagato, " + (o.pagamento.tipo === "carta" ? "carta" : "contanti")) : c.manca.length ? h("p", { cl: "gia giallo" }, "Manca un prezzo: tocca \u00abCambia l'ordine\u00bb") : null],
        h("div", { cl: "azioni" }, o.pagamento || inc ? null : B("modifica", "tasto", { k: "mod" }, "Cambia l'ordine"), B("ristampa", "tasto", { k: "ris" }, "Ristampa la comanda"), o.pagamento || inc || S.subito ? null : B("nonritirato", "tasto", { k: "non", "data-id": o.id }, "Non \u00e8 venuto"), o.pagamento || inc ? null : B("annulla", "tasto" + (S.sicuro === "annulla" ? " sicuro" : ""), { k: "ann" }, S.sicuro === "annulla" ? "Tocca ancora: annullo" : "Annulla l'ordine"))));
  }

  // ----- fine serata -----
  function vSera() {
    var tutti = elencoOggi(), rest = daRitirare().filter(function (o) { return !o.pagamento; }), pag = daRitirare().filter(function (o) { return o.pagamento; }), non = tutti.filter(function (o) { return o.stato === "non_ritirato"; });
    function somma(t) { var p = tutti.filter(function (o) { return o.pagamento && o.pagamento.tipo === t; }); return { n: p.length, e: p.reduce(function (x, o) { return x + Math.round(o.pagamento.importo * 100); }, 0) / 100 }; }
    var con = somma("contanti"), car = somma("carta");
    return h("main", { cl: "sera", k: "sera" }, h("section", { cl: "chiNon" }, h("h2", {}, rest.length ? "Chi non \u00e8 venuto? Un tocco ciascuno" : "Nessuno da ritirare"),
      h("div", { cl: "carte" }, rest.map(function (o) { return B("nonritirato", "carta", { k: o.id, "data-id": o.id }, h("span", { cl: "chi" }, h("b", {}, o.cliente.nome || "Ordine " + (o.numero || "")), h("span", { cl: "sotto" }, (o.ora || "subito") + " \u00b7 " + riassunto(o.righe))), h("span", { cl: "euro" }, euro(o.totale))); }),
        non.map(function (o) { return B("nonritirato", "carta non", { k: o.id, "data-id": o.id, "aria-pressed": "true" }, h("span", { cl: "chi" }, h("b", {}, o.cliente.nome || "Ordine " + (o.numero || "")), h("span", { cl: "sotto" }, "non ritirato")), h("span", { cl: "euro" }, euro(o.totale))); }))),
      h("section", { cl: "conti" }, h("h2", {}, "Da confrontare con DISH"), [["Contanti", con], ["Carta", car], ["Totale", { n: con.n + car.n, e: Math.round((con.e + car.e) * 100) / 100 }]].map(function (x, i) { return h("p", { cl: i === 2 ? "tot" : "" }, h("span", {}, x[0]), h("b", {}, euro(x[1].e)), h("small", {}, plurale(x[1].n, "scontrino", "scontrini"))); }),
      pag.length ? B("chiudiPagati", "tasto", { k: "cp" }, pag.length === 1 ? "1 gi\u00e0 pagato ancora in elenco: \u00e8 ritirato" : pag.length + " gi\u00e0 pagati ancora in elenco: sono ritirati") : null));
  }

  // ----- prodotti finiti: due tocchi, «Finiti» e il nome -----
  var DA_FINIRE = "FRIARIELLI|BUFALA|PORCINI|CIME DI RAPA|SALSICCIA|COTTO|CRUDO|SPECK|SALAME PICCANTE|WURSTEL|PANCETTA|TONNO|SALMONE|ACCIUGHE|FUNGHI|CARCIOFI|OLIVE|CIPOLLA|PEPERONI|MELANZANE|ZUCCHINE|SPINACI|RADICCHIO|RUCOLA|POMODORINI|PATATINE|VERDURE GRIGLIATE|ZOLA|STRACCHINO|PROVOLA|FONTINA|SCAMORZA|GRANA|GRANA SCAGLIE|MOZZARELLA|PANNA|UOVA|NOCI|CAPPERI|BASILICO|POMODORI SECCHI|PHILADELPHIA|INSALATA|POMODORO CUORE DI BUE|SVIZZERA|COTOLETTA|CHEDDAR|CHEDDAR BIANCO|PANCETTA ROSOLATA|CIPOLLA SOTTO ACETO|CIPOLLA CARAMELLATA|PANE|PIADINA|NUTELLA|CROSTINI".split("|");
  function vFiniti() {
    var bere = P.tasti.filter(function (g) { return g.id === "fritti" || g.id === "bere"; }).reduce(function (a, g) { return a.concat(g.voci.map(function (v) { return v.n; })); }, []);
    return h("main", { cl: "finiti", k: "finiti" }, h("div", { cl: "griglia finire" }, DA_FINIRE.concat(bere).map(function (n) { var si = S.finiti.indexOf(n) >= 0; return B("finito", "tasto ing" + (si ? " via" : ""), { k: n, "data-id": n, "aria-pressed": String(si) }, h("b", {}, acapo(n === "SVIZZERA" ? "Carne burger" : bello(n))), si ? h("small", {}, "finito") : null); })));
  }

  // ----- il codice di Presenze Dodi: collega questo apparecchio all'archivio -----
  function vCodice() {
    return h("main", { cl: "codice", k: "codice" }, h("div", { cl: "titolo", k: "titolo" }, scritto("Codice per la cassa, da Presenze Dodi", S.panno.testo, "")), h("div", { cl: "fila", k: "cifre" }, "1234567890".split("").map(function (k) { return B("lettera", "tasto lettera", { k: k, "data-id": k }, k); })), tastiera(""));
  }

  // ----- prova -----
  function vProva() {
    var gu = root.DodiPonte.finto || {}, fg = F.guasti;
    function due_(nome_, valore, voci) { return h("div", { cl: "gusto2", k: nome_ }, h("span", {}, nome_), h("div", { cl: "tre" }, voci.map(function (v) { return B("imposta", "scelta" + (valore === v[1] ? " qui" : ""), { k: String(v[1]), "data-id": v[0], "data-v": String(v[1]) }, v[2]); }))); }
    return h("main", { cl: "provare", k: "prova" }, h("section", {}, h("h2", {}, "Telefonate finte"), h("div", { cl: "telefonate" }, F.telefonate.filter(function (t) { return t.id !== "sala" || S.imp.sala === "si"; }).map(function (t) { return B("recita", "carta", { k: t.id, "data-id": t.id }, h("span", { cl: "chi" }, h("b", {}, t.titolo), h("span", { cl: "sotto" }, t.guarda))); })),
        W() ? [h("h2", { k: "hw" }, "Messaggi finti su WhatsApp"), h("div", { cl: "telefonate", k: "mw" }, F.messaggi.map(function (t) { return B("scrive", "carta", { k: t.id, "data-id": t.id }, h("span", { cl: "chi" }, h("b", {}, t.titolo), h("span", { cl: "sotto" }, t.guarda))); }))] : null),
      h("section", { cl: "altro" }, h("h2", {}, "Quando va male"),
        due_("Stampanti", gu.guasto || "", [["guasto", "", "vanno"], ["guasto", "carta", "senza carta"], ["guasto", "spenta", "spente"], ["guasto", "incerto", "non rispondono"]]),
        due_("Microfono", usaVero() ? "vero" : fg.orecchio, [["orecchio", "", "finto"], ["orecchio", "fermo", "fermo"]].concat(root.DodiOrecchio !== F.orecchio ? [["orecchio", "vero", "vero"]] : [])), due_("Internet", fg.rete, [["rete", "", "c'\u00e8"], ["rete", "staccata", "manca"]]), due_("Archivio", datiVeri() ? "vero" : fg.archivio, [["archivio", "", "finto"], ["archivio", "rotto", "rotto"], ["archivio", "muto", "muto"]].concat(root.DodiDati !== F.dati ? [["archivio", "vero", "vero"]] : [])),
        h("h2", {}, "Come ti piace di pi\u00f9?"),
        due_("Chi ritira", S.imp.elenco, [["elenco", "ore", "a scaffali, per ora"], ["elenco", "fila", "in fila"]]), due_("Tasti", S.imp.tasti, [["tasti", "alfabeto", "in ordine alfabetico"], ["tasti", "venduti", "prima i pi\u00f9 venduti"]]), due_("Dopo Conferma al banco", S.imp.banco, [["banco", "paga", "si paga subito"], ["banco", "elenco", "torna all'elenco"]]),
        W() ? due_("Chi scrive su WhatsApp", S.imp.risposta, [["risposta", "si", "riceve la conferma"], ["risposta", "no", "nessuna risposta"]]) : null, W() ? due_("Totale nella conferma", S.imp.totale === true, [["totale", false, "no"], ["totale", true, "s\u00ec"]]) : null,
        W() && W().stato().c && !W().stato().permesso ? B("collegaMessaggi", "tasto", { k: "cm" }, "Fai leggere alla cassa i messaggi di WhatsApp") : null,
        !datiVeri() ? due_("Orologio", !!S.imp.oraVera, [["oraVera", false, "finto, dalle 19:40"], ["oraVera", true, "vero"]]) : null,
        !datiVeri() ? B("daccapo", "tasto", { k: "dc" }, "Ricomincia da capo") : null));
  }

  // ----- in basso: una riga di avvisi e il tasto grande, sempre lì -----
  function avviso(a, sotto, prop) {
    if (!a && prop && prop.length) return h("div", { cl: "avviso proposte", k: "avviso" }, h("div", { cl: "chips" }, prop.map(function (x) { return B("proponi", "tasto chip g-" + x.g, { k: x.id, "data-id": x.id }, x.testo); })), sotto ? h("span", { cl: "sentito" }, sotto) : null);
    if (!a) return h("div", { cl: "avviso", k: "avviso" }, sotto ? h("span", { cl: "sentito" }, sotto) : null);
    return B(a.fai || "nulla", "avviso " + a.tipo + (a.testo.length > 75 ? " lungo" : ""), { k: "avviso", "data-id": a.id || "" }, h("b", {}, a.testo), sotto ? h("span", { cl: "sentito" }, sotto) : null);
  }
  function avvisoFisso() {
    if (!PROVA && root.DodiPonte.modo !== "app") return { tipo: "errore", testo: "Stampanti finte: le comande NON escono. Apri la cassa dall'app." };
    var a = S.avviso; if (a && a.tipo === "errore") return a;
    var nu = elencoOggi().filter(function (o) { return o.nonUscita && (o.stato !== "annullato" || o.nonUscita.motivo === "annullo"); })[0]; if (nu) return { tipo: "errore", testo: chiSono(nu) + ": " + nu.nonUscita.testo, fai: "riprova", id: nu.id };
    if (!a || a.tipo === "bene") a = novitaDaVedere() || a;
    var ri = elencoOggi().filter(function (o) { return o.daRispondere && o.stato === "confermato"; })[0]; if (ri && (!a || a.tipo === "bene")) return { tipo: "chiedi", testo: chiSono(ri) + ": la conferma non \u00e8 partita. Tocca, si apre la chat col testo pronto", fai: "mandaConferma", id: ri.id };
    if (!a || (a.tipo === "bene" && !a.fai)) a = messaggioDaVedere() || a;
    if (a) return a;
    var c = S.chiamata; if (c && !c.usata && Date.now() - c.t < 30000) return { tipo: "bene", testo: "Chiama " + (c.cliente ? c.cliente.nome + " \u00b7 " : "") + (telefono(c.telefono) || "numero nascosto") };
    if (!S.orecchio.ok) return S.orecchio.parte ? { tipo: "bene", testo: S.orecchio.messaggio } : { tipo: "chiedi", testo: (S.orecchio.messaggio || "Il microfono \u00e8 fermo.").replace(/([^.!?\u2026])$/, "$1.") + " Scrivi coi tasti." };
    if (S.archivioFermo) return { tipo: "chiedi", testo: "Archivio fermo: si lavora lo stesso, salvo dopo." };
    // «solo su questo apparecchio» è come deve essere finché il database non c'è: si dice piano. Se manca la rete o un ordine è rifiutato, in giallo
    if (!S.rete.ok) return { tipo: /^(solo-qui|scollegato|apro)$/.test(S.rete.modo) && !S.rete.rifiutati ? "bene" : "chiedi", testo: S.rete.messaggio || "Senza internet: si lavora lo stesso.", fai: S.rete.modo === "scollegato" ? "codice" : null };
    return null;
  }
  function mancano(l, c, g) {
    var m = [], ng = 0, senza = 0;
    if (l.modo !== "sala" && !l.ora && !l.subito) m.push("l'ora"); if (!l.cliente.nome) m.push("il nome");
    Object.keys(g).forEach(function (k) { g[k].forEach(function (d) { if (d.tipo === "prezzo") senza++; else ng++; }); }); if (senza) m.push(senza === 1 ? "un prezzo" : senza + " prezzi");
    var t = m.length ? (m.length === 1 && senza > 1 ? "Mancano " : "Manca ") + (m.length > 1 ? m.slice(0, -1).join(", ") + " e " + m[m.length - 1] : m[0]) : "";
    if (nomeIncerto(l)) t += (t ? " \u00b7 " : "") + "Controlla il nome"; if (l.messaggio && !l.modifica && l.messaggio.avvisi.length) t += (t ? " \u00b7 " : "") + "Guarda il messaggio";
    // il cliente dal vivavoce si capisce male: con la ragazza che ripete l'ordine ne escono giusti quasi tutti, senza 3 su 4 (telefonate finte del 29/12). Si dice solo a telefonata aperta
    if (!t && !ng && l.canale === "telefono" && l.voce.viva && !l.ripetuto && !l.riletto) return "Ripeti l'ordine ad alta voce";
    return t + (ng ? (t ? " \u00b7 " : "") + plurale(ng, "domanda", "domande") : "");
  }
  function ascolta(l) { var v = l ? l.voce.viva : !!S.ascolto; return B("ascolta", "tasto ascolta" + (v ? " vivo" : ""), { k: "ascolta" }, ico("voce"), h("span", {}, v ? "Basta" : "Ascolta")); }
  function fondo(l, c, g) {
    if (S.vista === "ordine" && l) {
      var prop = proposte(l, c), a = S.avviso && S.avviso.tipo !== "bene" ? S.avviso : avvisoFisso(), sotto = l.voce.viva && l.voce.testo ? "\u2026" + l.voce.testo.replace(/ ?\| ?/g, ", ").split(" ").slice(-9).join(" ") : "";
      if (!a || a.tipo !== "errore" && a.fai !== "novita" && a.fai !== "rimetti" && !(a.tipo === "chiedi" && l.voce.viva && !S.orecchio.ok && Date.now() - (S.orecchio.da || 0) < 20000)) a = (forse(l) ? { tipo: "chiedi", testo: "Era un ordine? Se no, \u00abElimina ordine\u00bb." } : null) || rigaSotto(l, c) || (prop.length ? null : a && a.tipo !== "bene" ? a : null);
      var m = mancano(l, c, g), vuoto = eVuoto(l);
      // «rendi possibile anche eliminare tutto l'ordine con un tasto» (Dorjan, 31/12/2026): c'era già («Cancella»), ma non si capiva. Ora dice cosa fa
      return h("footer", { cl: "fondo", k: "fondo" }, ascolta(l), B("campo", "tasto", { k: "nota", "data-id": "nota" }, "Nota"), B("butta", "tasto elimina" + (S.sicuro === "butta" ? " sicuro" : ""), { k: "butta", "aria-label": "Elimina tutto l'ordine" }, S.sicuro === "butta" ? h("span", {}, "Tocca ancora") : l.modifica ? h("span", {}, "Lascia com'era") : [ico("cestino"), h("span", {}, "Elimina ordine")]),
        avviso(a, sotto, a ? null : prop), B("conferma", "grande" + (vuoto ? " spento" : ""), { k: "grande", "aria-disabled": String(vuoto) }, h("span", {}, h("b", {}, l.rilegge ? "Rileggo\u2026" : l.modifica ? "Stampa la modifica" : l.canale === "scritto" && S.imp.risposta !== "no" ? "Conferma e rispondi" : "Conferma e stampa"), m && !vuoto ? h("small", {}, m) : null), h("b", { cl: "tot" }, vuoto ? "" : c.manca.length ? euro(c.totale) + " +?" : euro(c.totale))));
    }
    if (S.vista === "ritiro") {
      var o = S.ordini[S.ritiro], inc = o.scontrino && o.scontrino.incerto, err = o.erroreScontrino ? { tipo: "errore", testo: o.erroreScontrino, fai: /DISH|spenti|collegat|scelta/i.test(o.erroreScontrino) ? "daDish" : null } : S.avviso && S.avviso.tipo !== "bene" ? S.avviso : S.subito ? { tipo: "bene", testo: o.stampando ? "La comanda sta uscendo\u2026" : "Comanda uscita. Paga adesso?" } : null, aspetta = Date.now() < soldiDa;
      if (err && err.fai === "daDish") err.testo += " Tocca qui se l'hai fatto da DISH.";
      return h("footer", { cl: "fondo", k: "fondo" }, B("elenco", "tasto", { k: "indietro" }, S.subito ? "Paga dopo" : "Indietro"), avviso(err),
        inc ? h("div", { cl: "due", k: "due" }, B("ce", "soldi verde", { k: "ce" }, "C'\u00e8"), B("nonce", "soldi chiaro", { k: "nonce" }, "Non c'\u00e8")) :
          o.pagamento ? h("div", { cl: "due", k: "due" }, B("ritirato", "soldi verde", { k: "rit" }, "Ritirato")) :
            h("div", { cl: "due" + (aspetta ? " aspetta" : ""), k: "due" }, ["contanti", "carta"].map(function (t) { return B("paga", "soldi " + (t === "carta" ? "chiaro" : "verde") + (o.pagando && o.pagando !== t ? " spento" : ""), { k: t, "data-id": t }, ico(t === "carta" ? "carta" : "soldi"), o.pagando === t ? "Stampo\u2026" : t === "carta" ? "Carta" : "Contanti"); })));
    }
    if (S.vista === "codice") return h("footer", { cl: "fondo", k: "fondo" }, B("elenco", "tasto", { k: "indietro" }, "Indietro"), avviso(S.avviso), B("collega", "grande" + (S.panno.testo ? "" : " spento"), { k: "grande" }, h("span", {}, h("b", {}, "Collega"))));
    return h("footer", { cl: "fondo", k: "fondo" }, S.vista === "elenco" ? ascolta(null) : null, avviso(avvisoFisso()), S.vista === "elenco" ? B("nuovo", "grande chiaro", { k: "grande" }, h("span", {}, h("b", {}, "Nuovo ordine"))) : B("elenco", "grande chiaro", { k: "grande" }, h("span", {}, h("b", {}, "Fatto"))));
  }

  // ---------- disegna ----------
  var radice = null, inCoda = false, ultimeRighe = 0, ultimaScelta = null;
  function disegna() { if (inCoda) return; inCoda = true; (root.requestAnimationFrame || function (f) { setTimeout(f, 16); })(disegnaOra); }
  function disegnaOra() {
    inCoda = false; if (!radice) return;
    var l = attivo(), c = null, g = {}, corpo;
    if (S.vista === "ordine" && !l) S.vista = "elenco"; if (S.vista === "ritiro" && !S.ordini[S.ritiro]) S.vista = "elenco";
    if (S.vista === "ordine") { c = conto(l); g = guaiDi(l, c); corpo = vOrdine(l, c, g); }
    else corpo = S.vista === "ritiro" ? vRitiro(S.ordini[S.ritiro]) : S.vista === "sera" ? vSera() : S.vista === "finiti" ? vFiniti() : S.vista === "prova" ? vProva() : S.vista === "codice" ? vCodice() : vElenco();
    doc.body.className = "v-" + S.vista + " lato-" + S.lato + (cartaFinta ? " conCarta" + (cartaFinta.children.length ? "" : " senzaCarta") : "");
    figli(radice, [cima(), corpo, fondo(l, c, g)]);
    if (S.vista === "ordine") {                      // la riga nuova si deve vedere, ma se lei sta correggendo non si muove niente
      var f = radice.querySelector(".righe"), n = f.children.length; if (n > ultimeRighe && S.panno.tipo !== "riga" && (l.voce.viva || ultimeRighe > 0)) f.parentNode.scrollTop = f.parentNode.scrollHeight; ultimeRighe = n;
      var q = S.panno.tipo === "riga" ? S.panno.id : null, e = q && q !== ultimaScelta ? f.querySelector(".riga.qui") : null; ultimaScelta = q;
      if (e) { var pa = f.parentNode, su = e.offsetTop - pa.offsetTop, giu = su + e.offsetHeight; if (su < pa.scrollTop) pa.scrollTop = su; else if (giu > pa.scrollTop + pa.clientHeight) pa.scrollTop = giu - pa.clientHeight; }
    } else { ultimeRighe = 0; ultimaScelta = null; }
  }

  // ---------- quello che fa ogni tasto ----------
  function panno(t, altro) { S.panno = { tipo: t }; for (var k in altro || {}) S.panno[k] = altro[k]; S.lato = "banco"; }
  function tuttiTasti() { S.panno = { tipo: "tasti", gruppo: S.panno.gruppo || "classiche" }; S.lato = "foglio"; }
  function comeMod(n, come) { var gen = (((root.DodiLingua || {}).GENERE || {})[n]) || "f", dd = { f: "DOPPIA", m: "DOPPIO", fp: "DOPPIE", mp: "DOPPI" }, pp = { f: "POCA", m: "POCO", fp: "POCHE", mp: "POCHI" }; return come === "doppia" ? "+ " + dd[gen] + " " + n : come === "poca" ? pp[gen] + " " + n : come === "parte" ? "+ " + n + " A PARTE" : "+ " + n; }
  var FAI = {
    nulla: function () { },
    codice: function () { S.avviso = null; vai("codice"); S.panno = { tipo: "codice", testo: "" }; },
    collega: function () {
      var t = (S.panno.testo || "").trim(); if (!t || S.collego) return; S.collego = true; avvisa("bene", "Collego\u2026");
      chiediDati("collega", t).then(function () { S.collego = false; avvisa("bene", "Collegata: gli ordini vanno in archivio da soli."); vai("elenco"); }, function (e) { S.collego = false; avvisa("chiedi", e && e.tipo === "errore" && e.message ? e.message : "Senza internet non si pu\u00f2 collegare."); });
    },
    elenco: function () { var l = attivo(); if (S.vista === "ordine" && l) { if (!inAttesa(l) && ((eVuoto(l) && !l.voce.viva) || forse(l))) butta(l, forse(l)); else { l.ripreso = 0; if (l.modifica && firmaTutto(l) === l.firmata) butta(l); } } S.subito = false; S.ritiro = null; S.attivo = null; vai("elenco"); },
    aperto: function (d) { var l = S.aperti.filter(function (x) { return x.id === d.id; })[0]; if (!l) return; if (S.attivo === l.id && S.vista === "ordine") return; l.ripreso = l.voce.viva ? 0 : Date.now(); mostra(l); if (inAttesa(l)) cediBanco(); },
    // «Nuovo ordine» si scrive coi tasti e non ascolta (per dettarlo c'è «Ascolta»). Quello che c'era resta in alto, in sospeso; se era vuoto sparisce
    nuovo: function () { var l = S.vista === "ordine" ? attivo() : null; if (l && eVuoto(l) && !l.voce.viva && !toccato(l) && !inAttesa(l)) return tuttiTasti(); mostra(apri({ canale: "banco" })); },
    finiti: function () { if (S.vista === "finiti") return tornaA(); S.primaDi = S.vista === "ordine" ? "ordine" : "elenco"; vai("finiti"); }, sera: function () { vai("sera"); }, prova: function () { vai("prova"); },
    ascolta: function () {
      var l = S.vista === "ordine" ? attivo() : null, r; if (l ? l.voce.viva : S.ascolto) return zitto(l);
      try { r = orecchio().inizia("tasto"); } catch (e) { r = null; }
      if (r === null) accendiOrecchio();             // era spento o non era partito: si riprova. Quando è pronto si tocca di nuovo
    },
    conferma: function () { var l = attivo(); if (l) conferma(l); },
    butta: function () { var l = attivo(); if (!l) return; if (!eVuoto(l) && !l.modifica && !forse(l) && S.sicuro !== "butta") return chiediSicuro("butta"); butta(l, true); vai("elenco"); },
    lato: function (d) { S.lato = d.id; if (S.panno.tipo !== "tasti") tuttiTasti(); S.lato = d.id; },
    riga: function (d) { if (S.panno.tipo === "riga" && S.panno.id === d.id) tuttiTasti(); else panno("riga", { id: d.id }); },
    fatto: function () { tuttiTasti(); }, rimetti: function (d) { U.mano.rimetti(attivo(), d.id); if (S.avviso && S.avviso.fai === "rimetti") S.avviso = null; },
    quanti: function (d) { var l = attivo(), s = U.trova(l, S.panno.id), r = U.vista(l, s); U.mano.qta(l, s.id, r.qta + +d.id); if (s.tolta) { tuttiTasti(); tolta(r, s.id); } },
    // «Menù combo» e «Menù con bibita»: si parte contando i menù che ci sono già, e si chiede un pezzo alla volta finché ce n'è uno in più
    menuMano: function (d) { var f = menuFatti(conto(attivo())); panno("menu", { gruppo: "burger", quale: d.id === "bibita" ? "bibita" : "", da: f.tutti, daBere: f.bere }); },
    menuScelta: function (d) { var l = attivo(), p = S.panno; U.mano.aggiungi(l, { n: d.n, cat: d.cat, reparto: P.reparto[d.cat] }); if (!passoMenu(conto(l), p)) panno("tasti", { gruppo: "burger" }); },
    // «Bianca» e «Rossa»: tolgono o mettono il pomodoro. Se la pizza è già così, tolgono la modifica (torna come da menù)
    base: function (d) {
      var l = attivo(), s = U.trova(l, S.panno.id), r = U.vista(l, s), ric = P.ricetta(r.n, r.cat) || [], pom = ric.indexOf("POMODORO") >= 0, ora_ = r.mod.filter(function (t) { return U.chiaveMod(t) === "POMODORO"; })[0] || "";
      var nuovo = d.id === "ROSSA" ? (pom ? "" : "+ POMODORO") : pom || !ric.length ? "\u2212 POMODORO" : "";
      if (!ric.length && ora_ === nuovo) nuovo = "";
      U.mano.mod(l, s.id, nuovo, "POMODORO");
    },
    dividi: function () { var x = U.mano.dividi(attivo(), S.panno.id); if (x) panno("riga", { id: x.id }); },
    sposta: function () { panno("sposta", { id: S.panno.id }); },
    spostaIn: function (d) {
      var l = attivo(), dove = d.id === "nuovo" ? apri({ canale: l.canale === "telefono" ? "banco" : "telefono" }) : S.aperti.filter(function (x) { return x.id === d.id; })[0]; if (!dove) return tuttiTasti();
      var r = U.vista(l, U.trova(l, S.panno.id)), n = r.qta + " " + nome(r); if (!U.mano.sposta(l, S.panno.id, dove)) return tuttiTasti();
      salvaAperto(l); salvaAperto(dove); tuttiTasti(); avvisa("bene", n + " \u00e8 passata " + (d.id === "nuovo" ? "in un ordine nuovo." : "nell'ordine " + chiE(dove) + "."));
    },
    togli: function () { var l = attivo(), id = S.panno.id, r = U.vista(l, U.trova(l, id)); U.mano.togli(l, id); tuttiTasti(); tolta(r, id); }, cambia: function () { var l = attivo(), r = U.vista(l, U.trova(l, S.panno.id)), gr = P.tasti.filter(function (g) { return g.voci.some(function (v) { return v.n === r.n && v.cat === r.cat; }); })[0]; panno("tasti", { gruppo: gr ? gr.id : "classiche", cambia: S.panno.id }); },
    gruppo: function (d) { panno("tasti", { gruppo: d.id, cambia: S.panno.cambia }); }, cerca: function () { panno("cerca", { testo: "", cambia: S.panno.cambia }); },
    prodotto: function (d) {
      var l = attivo(), v = { n: d.n, cat: d.cat, reparto: P.reparto[d.cat] }, p = S.panno; if (d.fascia) v.prezzi = { fascia: d.fascia };      // il mezzo metro nasce con la versione del suo tasto
      if (p.cambia) { var id = p.cambia; U.mano.prodotto(l, id, v); if (d.fascia) U.mano.prezzo(l, id, "fascia", d.fascia); if (v.cat === "mezzometro") panno("riga", { id: id }); else tuttiTasti(); return; }
      var s = U.mano.aggiungi(l, v); if (v.cat === "mezzometro") panno("riga", { id: s.id }); else if (p.tipo === "cerca") p.testo = "";
    },
    vicino: function (d) { U.mano.prodotto(attivo(), S.panno.id, { n: d.n, cat: d.cat, reparto: P.reparto[d.cat] }); tuttiTasti(); },
    ingr: function (d) {
      var l = attivo(), p = S.panno, s = U.trova(l, p.id), r = U.vista(l, s), gi = r.cat === "mezzometro" ? p.gusto || 0 : -1, gu = gi >= 0 ? r.gusti[gi] : null, ric = P.ricetta(gu ? gu.n : r.n, gu ? "pizza" : r.cat) || [], ora_ = (gu ? gu.mod : r.mod).filter(function (t) { return U.chiaveMod(t) === d.id; })[0] || "", nuovo;
      nuovo = ora_ ? (p.come && ora_ !== comeMod(d.id, p.come) ? comeMod(d.id, p.come) : "") : p.come ? comeMod(d.id, p.come) : ric.indexOf(d.id) >= 0 ? "\u2212 " + d.id : "+ " + d.id;
      if (gu) U.mano.modGusto(l, s.id, gi, nuovo, d.id); else U.mano.mod(l, s.id, nuovo, d.id);
      if (nuovo.charAt(0) === "+") r.dubbio.split("; ").forEach(function (x) { var m = /^([A-Z ]+): quale\?$/.exec(x); if (m && m[1] !== d.id) U.mano.mod(l, s.id, "", m[1]); });
      p.come = "";
    },
    come: function (d) { S.panno.come = S.panno.come === d.id ? "" : d.id; }, cottura: function (d) { var l = attivo(), s = U.trova(l, S.panno.id); U.mano.nota(l, s.id, d.id, U.vista(l, s).note.indexOf(d.id) < 0); },
    gusto: function (d) { S.panno.gusto = +d.id; S.panno.pizze = false; }, gustoCambia: function () { S.panno.pizze = true; }, gustoVia: function () { U.mano.gusto(attivo(), S.panno.id, S.panno.gusto || 0, ""); S.panno.pizze = false; S.panno.gusto = 0; },
    gustoPizza: function (d) { var l = attivo(), p = S.panno, i = p.gusto || 0, r; U.mano.gusto(l, p.id, i, d.id); r = U.vista(l, U.trova(l, p.id)); if (!p.pizze && r.gusti.length < 3) p.gusto = r.gusti.length; p.pizze = false; },
    risposta: function (d) {
      var l = attivo(), c = conto(l), g = guaiDi(l, c)[S.panno.id] || [], x = g[0], id = S.panno.id; if (!x) return;
      if (x.tipo === "prezzo") { if (d.id === "altro") return panno("prezzo", { riga: id, ing: x.ing, n: U.vista(l, U.trova(l, id)).n, testo: "" }); U.mano.prezzo(l, id, x.ing, +d.id); }
      else if (x.tipo === "menu") { if (d.id !== "no") return panno("tasti", { gruppo: d.id }); l.menuNo = l.chiesti.join(); }
      else if (x.tipo === "fascia") return;                                              // si risponde sui tasti delle versioni
      else U.mano.risposta(l, id, x, d.id);
      var s = U.trova(l, id); if (!s || !U.siVede(s) || !(guaiDi(l, conto(l))[id] || []).length) tuttiTasti();
    },
    campo: function (d) { var l = attivo(); if (d.id === "nome") l.nomeVisto = l.cliente.nome; if (S.panno.tipo === d.id) return tuttiTasti(); panno(d.id, { testo: d.id === "nota" ? l.nota : "" }); if (d.id === "nota") l.allergiaVista = true; },
    // da Consegna ad Asporto il riquadro del costo si chiude da solo (Dorjan, 31/12/2026: «mi rimane la schermata col costo della consegna, devo scrivere fatto»)
    modo: function (d) { var l = attivo(); l.modo = d.id; l.toc.modo = true; if (d.id === "sala" && !l.ora) l.subito = true; if (d.id === "consegna" && l.consegna === null) panno("consegna", { testo: "" }); else if (d.id !== "consegna" && S.panno.tipo === "consegna") tuttiTasti(); },
    // una proposta toccata: fa quello che deve (apre il gruppo, o mette le patate) e non torna più
    proponi: function (d) { var l = attivo(), x = proposte(l, conto(l)).filter(function (y) { return y.id === d.id; })[0]; if (!x) return; l.proposte = l.proposte || {}; l.proposte[x.id] = 1; FAI[x.fai]({ id: x.dato }); },
    // Un tocco su una delle quattro versioni. Quella che viene dal conto degli ingredienti: il prezzo torna a seguire gli ingredienti. Un'altra: vale quella,
    // e non si chiede più niente finché gli ingredienti non cambiano versione (lei l'ha scelta guardando i gusti: è una risposta, non una svista).
    fascia: function (d) {
      var l = attivo(), s = U.trova(l, S.panno.id); if (!s) return;
      var f = P.fasciaDi(U.vista(l, s)), daConto = f.conta === null || f.conta === undefined ? "" : P.fasciaPer(f.conta);
      if (daConto === d.id) { U.mano.prezzo(l, s.id, "fascia", ""); U.mano.prezzo(l, s.id, "fasciaOk", ""); }
      else { U.mano.prezzo(l, s.id, "fascia", d.id); U.mano.prezzo(l, s.id, "fasciaOk", daConto); }
    },
    ora: function (d) { U.mano.ora(attivo(), d.id); tuttiTasti(); }, subito: function () { U.mano.ora(attivo(), ""); tuttiTasti(); },
    ora5: function (d) { var l = attivo(); U.mano.ora(l, oraDi(minuti(l.ora || primaLibera(0, l) || "20:00") + +d.id)); }, capienza: function (d) { S.imp.capienza = Math.max(1, S.imp.capienza + +d.id); scriviImp(); },
    solito: function () { ilSolito(attivo()); }, conosciuto: function (d) { var l = attivo(), c = (l.candidati || []).filter(function (x) { return x.id === d.id; })[0]; if (c) mettiCliente(l, c); tuttiTasti(); },
    nomeSentito: function () { var l = attivo(); U.mano.nome(l, l.sentito.nome); tuttiTasti(); }, frase: function (d) { S.panno.testo = (S.panno.testo ? S.panno.testo.replace(/\s*$/, " ") : "") + d.id; attivo().nota = S.panno.testo.trim(); }, notaVia: function () { attivo().nota = ""; S.panno.testo = ""; tuttiTasti(); },
    lettera: function (d) { lettera(d.id); }, prezzoOk: function () { prezzoOk(); },
    manuale: function () { panno("manuale", { testo: "", prezzo: "", reparto: "pizzeria", passo: 1 }); }, reparto: function (d) { S.panno.reparto = d.id; },
    manualeOk: function () { var p = S.panno, l = attivo(), e = p.prezzo ? +p.prezzo.replace(",", ".") : null; if (p.passo === 1) { if (p.testo.trim()) p.passo = 2; return; } if (e === null || isNaN(e)) return; U.mano.aggiungi(l, { n: p.testo.trim().toUpperCase(), cat: "altro", reparto: p.reparto, prezzi: { "": e }, mod: [], note: [] }); tuttiTasti(); },
    forse: function () { panno("forse", {}); },
    forseSi: function (d) { var l = attivo(), x = U.forseAnche(l).filter(function (y) { return y.n === d.id; })[0]; if (!x) return; l.forseVisti = l.forseVisti || {}; l.forseVisti[x.n] = 1; U.mano.aggiungi(l, { n: x.n, cat: x.cat, reparto: x.reparto }, 1); if (!U.forseAnche(l).length) tuttiTasti(); },
    forseNo: function () { var l = attivo(); l.forseVisti = l.forseVisti || {}; U.forseAnche(l).forEach(function (x) { l.forseVisti[x.n] = 1; }); tuttiTasti(); },
    proposta: function (d) { var l = attivo(), c = conto(l); if (d.id === "patate") { var n = c.pezzi.reduce(function (t, r) { return t + (r.cat === "burger" ? c.per[r.id].fuori : 0); }, 0); U.mano.aggiungi(l, { n: "PATATE FRITTE", cat: "fritto", reparto: "cucina" }, Math.max(1, n)); } },
    finito: function (d) {
      var si = S.finiti.indexOf(d.id) >= 0; S.finiti = si ? S.finiti.filter(function (x) { return x !== d.id; }) : S.finiti.concat([d.id]);
      chiediDati(si ? "togliFinito" : "segnaFinito", d.id).catch(function () { /* vale su questo apparecchio */ }); tornaA(); avvisa("bene", bello(d.id === "SVIZZERA" ? "CARNE BURGER" : d.id) + (si ? ": di nuovo disponibile." : ": segnato finito fino a fine giornata."));
    },
    ritiro: function (d) { S.ritiro = d.id; S.subito = false; var o = S.ordini[d.id]; delete o.erroreScontrino; if (S.avviso && S.avviso.tipo === "bene") S.avviso = null; vai("ritiro"); },
    paga: function (d) { var o = S.ordini[S.ritiro]; if (!o || Date.now() < soldiDa) return; delete o.erroreScontrino; paga(o, d.id); },
    ce: function () { guardato(S.ordini[S.ritiro], true); }, nonce: function () { guardato(S.ordini[S.ritiro], false); }, daDish: function () { var o = S.ordini[S.ritiro]; S.imp.daDish = true; scriviImp(); delete o.erroreScontrino; paga(o, o.tipoProvato || "contanti"); },
    ritirato: function () { var o = S.ordini[S.ritiro]; o.ritirato = iso(); salva(o); S.ritiro = null; vai("elenco"); },
    nonritirato: function (d) { var o = S.ordini[d.id]; o.stato = o.stato === "non_ritirato" ? "confermato" : "non_ritirato"; salva(o); if (S.vista === "ritiro") { S.ritiro = null; vai("elenco"); avvisa("bene", chiSono(o) + ": segnato non ritirato."); } },
    chiudiPagati: function () { daRitirare().forEach(function (o) { if (o.pagamento) { o.ritirato = iso(); salva(o); } }); },
    modifica: function () { riapri(S.ordini[S.ritiro], null); }, ristampa: function () { stampa(S.ordini[S.ritiro], "ristampa"); },
    annulla: function () { var o = S.ordini[S.ritiro]; if (S.sicuro !== "annulla") return chiediSicuro("annulla"); o.stato = "annullato"; o.ritirato = null; salva(o); S.ritiro = null; S.subito = false; vai("elenco"); stampa(o, "annullo"); },
    riprova: function (d) { var o = S.ordini[d.id]; if (!o || o.stampando) return; S.avviso = null; stampa(o, o.nonUscita ? o.nonUscita.motivo : "nuovo"); },
    novita: function (d) { var o = S.ordini[d.id], l = null; Object.keys(S.vivi).forEach(function (k) { if (S.vivi[k].id === d.id) { l = S.vivi[k]; delete S.vivi[k]; } }); S.avviso = null; if (o) riapri(o, l); },
    avvisoVisto: function () { var l = attivo(); if (l) l.avvisiVisti = (l.avvisiVisti || []).concat(l.avvisi || []); },
    chat: function (d) { var m = S.messaggi.filter(function (x) { return x.id === d.id; })[0]; togliMessaggio(d.id); ricordaAperti(); if (!W() || !W().apri(d.id)) avvisa("chiedi", PROVA && !W().stato().c ? "In prova: qui si aprirebbe la chat" + (m ? " di " + m.nome : "") + "." : "Non riesco ad aprire la chat: apri WhatsApp dalla cassa."); },
    cambiaScritto: function (d) {
      var c = W() && W().chat(d.id), o = c && S.ordini[c.ordine]; togliMessaggio(d.id); if (!o) return; riapri(o, null); var l = S.aperti.filter(function (x) { return x.id === o.id; })[0];
      if (l && c.messaggi.length) { l.scritto = c.id; l.messaggio = { chi: c.nome, testi: c.messaggi.map(function (m) { return m.testo; }), quando: c.da, avvisi: [], ancora: true }; }
    },
    mandaConferma: function (d) {
      var o = S.ordini[d.id], t; if (!o || !W()) return; t = o.daRispondere || testoConferma(o); S.avviso = null; if (PROVA) { fumetto(t, o); return avvisa("bene", "In prova non mando niente. Il messaggio sarebbe questo: \u00ab" + corto(t, 60) + "\u00bb"); }
      delete o.daRispondere; if (W().apri(o.scritto || o.cliente.telefono, t)) { o.risposto = iso(); salva(o); } else avvisa("chiedi", "WhatsApp non si apre su questa cassa.");
    },
    scriviPersa: function (d) {
      var p = S.perse.filter(function (x) { return x.telefono === d.id; })[0]; if (!p) return; S.perse = S.perse.filter(function (x) { return x !== p; }); ricordaAperti(); if (!W() || !W().cellulare(p.telefono)) return;
      var t = "Ciao, abbiamo visto la tua chiamata ma eravamo al telefono. Scrivici qui il tuo ordine e l'ora: te lo confermiamo subito. Pizzeria Dodi";
      if (PROVA) { fumetto(t, { id: "" }); return avvisa("bene", "In prova non scrivo a nessuno. Il messaggio sarebbe: \u00ab" + corto(t, 60) + "\u00bb"); } if (!W().apri(p.telefono, t)) avvisa("chiedi", "WhatsApp non si apre su questa cassa.");
    },
    collegaMessaggi: function () { try { root.DodiMessaggi.chiedi(); } catch (e) { avvisa("chiedi", "Serve l'app nuova della cassa."); } },
    scrive: function (d) { F.scrive(d.id); vai("elenco"); },
    recita: function (d) { F.recita(d.id, { passo: +(S.imp.passo || 330) }); var t = F.telefonate.filter(function (x) { return x.id === d.id; })[0]; S.attivo = null; vai("elenco"); if (t.parti[0].fonte === "banco") disegna(); },
    imposta: function (d) {
      var v = d.v;
      if (d.id === "guasto") root.DodiPonte.finto.guasto = v; else if (d.id === "orecchio") { if (usaVero() && v !== "vero") { try { root.DodiOrecchio.spegni(); } catch (e) { /* era gi\u00e0 spento */ } } S.imp.orecchio = v === "vero" ? "vero" : "finto"; scriviImp(); S.orecchio = { ok: true, messaggio: "" }; F.fermaOrecchio(v === "fermo"); if (v === "vero") accendiOrecchio(); } else if (d.id === "rete") F.rete(!v); else if (d.id === "archivio") { if ((v === "vero") !== datiVeri()) { S.imp.archivio = v === "vero" ? "vero" : "finto"; return riparti(); } F.guasti.archivio = v; if (!v) { S.archivioFermo = false; Object.keys(daSalvare).forEach(function (id) { salva(daSalvare[id]); }); } } else { S.imp[d.id] = d.id === "oraVera" || d.id === "totale" ? v === "true" : v; scriviImp(); }
    },
    daccapo: function () { S.aperti = []; S.attivo = null; S.ritiro = null; S.ordini = {}; S.vivi = {}; S.avviso = null; S.chiamata = null; S.schede = {}; S.messaggi = []; S.perse = []; if (W()) W()._svuota(); daSalvare = {}; S.imp.daDish = false; S.pagando = null; scriviImp(); if (root.DodiPonte._dimentica) root.DodiPonte._dimentica(); F.svuota(); if (root.DodiPonte._dimentica) root.DodiPonte._dimentica(); if (root.DodiPonte.finto) { root.DodiPonte.finto.epson = null; root.DodiPonte.finto.memoria = null; } if (cartaFinta) cartaFinta.innerHTML = ""; scriviOggi(); rileggiOrdini(); rileggiCarico(); vai("elenco"); }
  };
  function tornaA() { if (S.primaDi === "ordine" && attivo()) vai("ordine"); else vai("elenco"); S.primaDi = null; }
  var orologioSicuro = null, sicuroDa = 0;
  function chiediSicuro(x) { S.sicuro = x; sicuroDa = Date.now(); clearTimeout(orologioSicuro); orologioSicuro = setTimeout(function () { S.sicuro = null; disegna(); }, 4000); disegna(); return "tieni"; }
  function portaNovita(gia, l, o) {                  // quello che il cliente ha aggiunto a voce passa nella modifica già aperta
    var prima = U.conto(U.daOrdine(o)).letti; function quanti(pp, r) { return pp.reduce(function (t, x) { return t + (x.n === r.n && x.cat === r.cat ? x.qta : 0); }, 0); }
    var visti = {}, dopo = U.conto(l).letti; dopo.forEach(function (r) { var k = r.n + r.cat, n = quanti(dopo, r) - quanti(prima, r); if (visti[k] || n < 1) return; visti[k] = 1; U.mano.aggiungi(gia, { n: r.n, cat: r.cat, reparto: r.reparto, mod: r.mod.length ? r.mod : null, note: r.note, gusti: r.gusti }, n); });
    if (l.ora && l.ora !== o.ora) U.mano.ora(gia, l.ora); if (l.cliente.nome && l.cliente.nome !== o.cliente.nome) U.mano.nome(gia, l.cliente.nome);
    if (allergie(l)) { gia.avvisi = l.avvisi; gia.allergiaVista = false; }
  }
  function riapri(o, l) {                            // cambiare un ordine già confermato. In cucina uscirà solo la differenza
    if (o.pagamento || o.pagando) return avvisa("chiedi", o.pagando ? "Sta uscendo lo scontrino: aspetta un attimo." : "\u00c8 gi\u00e0 pagato: per aggiungere fai un ordine nuovo.");
    var gia = S.aperti.filter(function (x) { return x.id === o.id; })[0];
    if (gia) { if (l && l !== gia) portaNovita(gia, l, o); S.ritiro = null; return mostra(gia); }      // lo stava già cambiando: si torna lì, con quello che il cliente ha aggiunto
    if (!l) { l = U.daOrdine(o); l.giorno = o.giorno; } else { l.toc.ora = l.toc.ora || !!l.ora; }
    l.modifica = true; l.originale = o; l.numero = o.numero; l.comande = o.comande; l.inCorso = false; l.tocchi = 0; l.firmata = firmaTutto(U.daOrdine(o)); l.novita = null;
    if (!o.uscito) o.uscito = fotografa(o);
    S.aperti.push(l); scheda(l); S.ritiro = null; mostra(l);
  }
  function lettera(k) {
    var p = S.panno, l = attivo(), num = p.tipo === "prezzo" || p.tipo === "consegna" || (p.tipo === "manuale" && p.passo === 2), t = p.tipo === "manuale" && p.passo === 2 ? p.prezzo : p.testo || "";
    if (k === "via") t = t.slice(0, -1); else if (num) { if (!/^\d{0,3}(,\d{0,2})?$/.test(t + k)) return; t += k; } else if (p.tipo === "telefono") t = (t + k).slice(0, 14); else t += p.tipo === "nome" || p.tipo === "nota" || p.tipo === "manuale" ? (t && !/ $/.test(t) ? k.toLowerCase() : k) : k;
    if (p.tipo === "manuale" && p.passo === 2) p.prezzo = t; else p.testo = t;
    if (p.tipo === "nome") { U.mano.nome(l, t.trim()); l.cercato = t.trim(); l.candidati = null; if (l.cliente.id && t.trim().length === 1) l.cliente = { id: null, nome: t.trim(), telefono: "" }; if (t.trim().length > 1) cercaClienti(l, { nome: t.trim() }); }
    if (p.tipo === "telefono") { l.cliente.telefono = t; l.cliente.id = null; l.candidati = null; if (t.length > 2) cercaClienti(l, { telefono: t }); }
    if (p.tipo === "nota") l.nota = t.trim();
  }
  function cercaClienti(l, q) { chiediDati("cercaClienti", q).then(function (t) { if (q.nome ? l.cliente.nome === q.nome : l.cliente.telefono === q.telefono) { l.candidati = t && t.length ? t : null; disegna(); } }, function () { /* niente archivio */ }); }
  function prezzoOk() {
    var p = S.panno, l = attivo(), e = p.testo ? +p.testo.replace(",", ".") : null; if (e === null || isNaN(e)) return tuttiTasti();
    if (p.tipo === "consegna") { l.consegna = e; return tuttiTasti(); }
    U.mano.prezzo(l, p.riga, p.ing, e); if ((guaiDi(l, conto(l))[p.riga] || []).length) panno("riga", { id: p.riga }); else tuttiTasti();
  }

  // ---------- i tocchi ----------
  function tocco(ev) {
    var e = ev.target; while (e && e !== doc && !(e.getAttribute && e.getAttribute("data-fai"))) e = e.parentNode;
    if (!e || e === doc) return;
    var fai = e.getAttribute("data-fai"), d = { id: e.getAttribute("data-id") || "", n: e.getAttribute("data-n"), cat: e.getAttribute("data-cat"), v: e.getAttribute("data-v"), fascia: e.getAttribute("data-fascia") || "" };
    // il secondo colpo di un doppio tocco non deve cadere sulla schermata che è appena comparsa
    if (Date.now() - cambioVista < ATTESA.vista || (Date.now() - cambioTasti < ATTESA.tasti && fai !== "lettera" && fai !== "quanti")) return;      // (chi scrive in fretta non perde la prima lettera)
    if (usaVero() && root.DodiOrecchio.ripara) root.DodiOrecchio.ripara();           // Chrome fa partire il suono solo dopo un tocco
    esegui(fai, d);
  }
  function esegui(fai, d) {
    if (!FAI[fai]) return;
    if (S.sicuro === fai && Date.now() - sicuroDa < ATTESA.sicuro) return;                     // «Tocca ancora» si deve poter leggere: un doppio tocco non basta
    var l = S.vista === "ordine" ? attivo() : null, o = S.vista === "ritiro" ? S.ordini[S.ritiro] : fai === "ritiro" ? S.ordini[d.id] : null, tasti = S.panno.tipo, chi = S.attivo; if (l && fai !== "conferma" && fai !== "elenco") l.toccoDa = Date.now();
    if (l) l.tocchi++; else if (o && o.voce) o.voce.tocchi = (o.voce.tocchi || 0) + 1;
    // SCRIVERE SUBITO GIUSTO: appena lei tocca l'ordine, la riga che la voce teneva in sospeso si scrive. Prima di correggere a mano deve vedere tutto quello che la
    // cassa ha sentito: nelle serate a caso, non vedendola, aggiungeva a mano la cosa che mancava e poi la riga arrivava lo stesso (una in più)
    if (l && l.voce && l.voce.id && l.voce.tenute) fermaOra(l.voce.id);
    if (S.sicuro && fai !== S.sicuro) S.sicuro = null;
    FAI[fai](d);
    if (S.attivo !== chi && Date.now() > cambioVista) cambioVista = Date.now(); if (S.panno.tipo !== tasti) cambioTasti = Date.now();      // è cambiato quello che c'è sotto il dito
    if (l && S.aperti.indexOf(l) >= 0) { l.scelta = S.attivo === l.id ? inMano() : null; l.pezzi = l.pezzi.filter(function (s) { return !(s.svanita && !U.toccato(s) && l.scelta !== s.id); }); salvaAperto(l); }
    disegna();
  }
  root.DodiSchermata.fai = esegui; root.DodiSchermata.disegna = disegna; root.DodiSchermata.conto = conto; root.DodiSchermata.attivo = attivo; root.DodiSchermata.primaLibera = primaLibera; root.DodiSchermata.nome = nome; root.DodiSchermata._perse = guardaPerse; root.DodiSchermata._scadeAttesa = scadeAttesa; root.DodiSchermata._squilla = squilla;

  // tastiera vera, per chi prova dal Mac
  doc.addEventListener("keydown", function (ev) {
    if (S.vista !== "ordine" || !attivo() || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var t = S.panno.tipo, k = ev.key;
    if (["cerca", "nome", "telefono", "nota", "prezzo", "consegna", "manuale"].indexOf(t) < 0) { if (/^[a-zA-Z]$/.test(k)) { panno("cerca", { testo: "" }); lettera(k.toUpperCase()); disegna(); } return; }
    if (k === "Backspace") k = "via"; else if (k === "Enter") { ev.preventDefault(); if (t === "prezzo" || t === "consegna") prezzoOk(); else if (t === "manuale") FAI.manualeOk(); else if (t !== "cerca") tuttiTasti(); disegna(); return; } else if (k === ".") k = t === "nota" ? "." : ","; else if (k.length !== 1) return; else k = k.toUpperCase();
    ev.preventDefault(); lettera(k); disegna();
  });

  // ---------- misure: tutto cresce insieme allo schermo ----------
  function misura() {
    var w = root.innerWidth, a = root.innerHeight, stretto = w < a * 1.15, f = stretto ? Math.min(w / 24.5, a / 43) : Math.max(16, Math.min(w / 80, a / 45));      // in verticale anche accanto a DISH, a schermo diviso
    if (!stretto && w < 1100) f = Math.max(9, w / 80);                              // un telefono girato: si vede tutto, più piccolo
    doc.documentElement.style.fontSize = f + "px"; doc.documentElement.className = stretto ? "stretto" : "largo"; disegna();
  }

  // ---------- partenza ----------
  var cartaFinta = null;
  function parti() {
    radice = doc.getElementById("app"); rileggiAperti();
    if (PROVA && root.DodiPonte.modo === "finto" && root.DodiPonte.mostraIn) { cartaFinta = doc.getElementById("carta"); root.DodiPonte.mostraIn(cartaFinta); }
    doc.addEventListener("click", tocco); root.addEventListener("resize", misura); misura();
    root.addEventListener("pagehide", function () { scriviAperti(); scriviOggi(); }); doc.addEventListener("visibilitychange", function () { if (doc.hidden) { scriviAperti(); scriviOggi(); } });
    [root.DodiOrecchio, F && F.orecchio].forEach(function (o, i, t) {
      if (!o || t.indexOf(o) !== i) return;
      o.quando("inizio", inizio); o.quando("parole", parole); o.quando("fine", fine); o.quando("attesa", attesa); o.quando("stato", function (e) { if (o !== orecchio()) return; S.orecchio = { ok: e.ok !== false, messaggio: e.messaggio || "", parte: e.buco === "si stava accendendo", da: e.ok === false ? (S.orecchio.ok ? Date.now() : S.orecchio.da) : 0 }; disegna(); });
      o.quando("lati", function (d) { if (o.inDue && d.diversi !== o.inDue()) latiCambiati = true; });
      o.quando("episodio", function (e) { if (o === orecchio()) filoEpisodio(e); });
    });
    setInterval(rifaiAscolto, 3000); if (W()) W().quando("chat", arrivaScritto);
    chiediDati("quando", "ordini", function () { rileggiOrdini(); rileggiCarico(); }); chiediDati("quando", "finiti", function (f) { if (Array.isArray(f)) S.finiti = f; else rileggiFiniti(); disegna(); });
    chiediDati("quando", "rete", function (r) { r = r && typeof r === "object" ? r : { ok: r !== false }; S.rete = { ok: r.ok !== false, messaggio: r.messaggio || "", modo: r.modo || "", rifiutati: r.rifiutati || 0 }; disegna(); });
    chiediDati("quando", "chiamata", squilla);
    S.aperti.forEach(scheda);
    conTempo(chiediDati("apri", { prova: PROVA }), 4000).then(function () { rileggiOrdini(); rileggiCarico(); rileggiFiniti(); });
    accendiOrecchio(); guardaApparecchio(); setTimeout(riprendiStampe, 1200); filoParti();
    try { Promise.resolve(root.DodiPonte.stato()).then(function (s) { if (s && s.comande && s.comande.ok === false) avvisa("chiedi", s.comande.messaggio); }, function () { /* lo si vede alla prima comanda */ }); } catch (e) { /* idem */ }
    setInterval(function () { guardaPerse(); scadeAttesa(); disegna(); }, 10000);                     // i minuti di ritardo camminano da soli
  }
  function riprendiStampe() { elencoOggi().forEach(function (o) { if (o.daStampare && !o.stampando && (o.stato === "confermato" || o.daStampare === "annullo")) stampa(o, o.daStampare); }); }
  function rileggiFiniti() { chiediDati("finiti").then(function (f) { S.finiti = f || []; disegna(); }, function () { /* si tengono quelli di qui */ }); }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", parti); else parti();
})(typeof self !== "undefined" ? self : this);
