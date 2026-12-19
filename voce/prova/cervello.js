/* Dodi voce — il cervello dell'agente della cassa.
   Riceve le parole sentite dall'orecchio (tutte minuscole, senza punteggiatura; «|» = pausa) e scrive la comanda
   come la vuole Dodi: divisa in PIZZERIA e CUCINA, nomi come su DISH, aggiunte con «+», tolte con «−»,
   ora di ritiro e nome. Conosce solo quello che c'è in lingua.js. Funzioni pure: le usano la pagina e le prove. */
(function (root) {
  "use strict";
  var L = root.DodiLingua || (typeof require === "function" ? require("./lingua.js") : null);

  var MENO = "\u2212"; // il segno − delle tolte

  // ---------- indice delle forme dette ----------
  var INDICE = null;
  function indice() {
    if (INDICE) return INDICE;
    var per = {};
    function metti(testo, dato) {
      var t = L.chiave(testo).split(" ");
      var voce = { tok: t, len: t.length };
      for (var k in dato) voce[k] = dato[k];
      (per[t[0]] = per[t[0]] || []).push(voce);
    }
    L.VOCI.forEach(function (v) { v.forme.forEach(function (f) { metti(f.t, { v: v, plurale: f.plurale }); }); });
    L.COTTURE.forEach(function (c) { c.d.forEach(function (f) { metti(f, { cottura: c.n }); }); });
    Object.keys(per).forEach(function (k) { per[k].sort(function (a, b) { return b.len - a.len; }); });
    INDICE = per;
    return per;
  }

  // tutte le voci che cominciano alla posizione i, le più lunghe prima
  function trova(tok, i) {
    var lista = indice()[tok[i]] || [], out = [];
    for (var k = 0; k < lista.length; k++) {
      var c = lista[k], ok = true;
      if (i + c.len > tok.length) continue;
      for (var j = 1; j < c.len; j++) if (tok[i + j] !== c.tok[j]) { ok = false; break; }
      if (ok) out.push(c);
    }
    return out;
  }

  // ---------- parole ----------
  var NUM = {};
  Object.keys(L.NUMERI).forEach(function (k) { NUM[L.chiave(k).replace(/ /g, "")] = L.NUMERI[k]; });
  NUM["un'"] = 1;
  var NOMI = {};
  L.NOMI.concat(L.COGNOMI).forEach(function (n) { NOMI[L.chiave(n)] = true; });

  function insieme(s) { var o = {}; s.split(" ").forEach(function (w) { o[w] = true; }); return o; }
  // parole che non cambiano niente
  var COLLA = insieme("la il lo le i gli l' di del della delle dei degli dell' d' al alla alle ai allo");
  var SEPARA = insieme("poi dopo anche inoltre ancora quindi allora dunque ecco");
  var RIEMPI = {};
  L.CONTORNO.forEach(function (c) { L.chiave(c).split(" ").forEach(function (w) { RIEMPI[w] = true; }); });
  ("buonasera buongiorno salve ciao pronto arrivederci grazie mille prego serata giornata buona si ok okay va bene benissimo perfetto " +
    "certo esatto giusto accordo dimmi dica pure vorrei volevo ordinare posso asporto portare via fai fa fate prepari metti mettimi prendo " +
    "prendiamo ci sono basta cosi tutto nient' niente qualcos' posto qui che quando passi quanto attimo momento aspetta viene quant' " +
    "passo io prenderle vengo ritiro stasera bambini bambino ricapitolo ricapitolando ripeto in mi ne o a c' da su per tra fra " +
    "minuti ora ore bibita lattina lattine bottiglia bottiglie pure solo normale normali classica semplice " +
    "grande grandi piccola media ritirare prendere arrivo arriviamo veniamo passiamo come sempre solito favore cortesia gentilmente " +
    "cui quali uguale uguali insieme paio riga pero invece voglio falla fammela fatela fatemela deve devono essere proprio " +
    "diviso divisa dividi gusti gusto").split(" ").forEach(function (w) { RIEMPI[w] = true; });
  var ALLERGIA = insieme("allergia allergie allergico allergica celiaco celiaca intollerante intolleranza glutine lattosio");
  var DOPPIO = insieme("doppia doppio doppi doppie");
  var TANTO = insieme("tanta tanto molta abbondante");
  var POCO = insieme("poca poco");
  var UNO = insieme("un uno una");
  // «la quattro stagioni bianca», «il dodi burger senza cipolla»: l'articolo davanti a una voce già in comanda la richiama
  var RICHIAMA = insieme("la le il lo i gli alla alle al allo ai agli sulla sulle sul sullo sui nella nelle nel nei quella quelle quello quelli");
  var UNA_SOLA = insieme("la il lo alla al allo sulla sul sullo nella nel quella quello");
  var FRA_VOCE_E_MODIFICA = insieme("poi pero invece la le lo li l' voglio vorrei volevo me mi fai fa fate fammi fammela falla fatela fatemela e " +
    "deve devono essere per favore proprio tutta tutte tutto |");

  // ---------- ora di ritiro ----------
  var MINUTI = { mezza: 30, mezzo: 30, quarto: 15, cinque: 5, dieci: 10, quindici: 15, venti: 20, venticinque: 25, trenta: 30,
    trentacinque: 35, quaranta: 40, quarantacinque: 45, cinquanta: 50, cinquantacinque: 55 };
  var ORE_PAROLA = { una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12,
    tredici: 13, quattordici: 14, diciotto: 18, diciannove: 19, venti: 20, ventuno: 21, ventidue: 22, ventitre: 23, mezzogiorno: 12 };
  function due(n) { return (n < 10 ? "0" : "") + n; }

  // minuti dopo l'ora: "e mezza", "e un quarto", "e tre quarti", "e venti", "meno un quarto", "meno dieci", "trenta"
  function leggiMinuti(tok, j, ora) {
    var w = tok[j];
    if (w === "e") {
      if (tok[j + 1] === "un" && tok[j + 2] === "quarto") return { len: 3, m: 15 };
      if (tok[j + 1] === "tre" && tok[j + 2] === "quarti") return { len: 3, m: 45 };
      // «le otto e un quattro» non vuol dire niente: l'orecchio ha scambiato «quarto» con «quattro»
      if (tok[j + 1] === "un" && tok[j + 2] === "quattro" && tok[j + 3] !== "formaggi" && tok[j + 3] !== "stagioni") return { len: 3, m: 15 };
      if (MINUTI[tok[j + 1]] != null) return { len: 2, m: MINUTI[tok[j + 1]] };
      // «le otto e mezz'ora»: l'orecchio ha allungato «e mezza»
      if (tok[j + 1] === "mezz'" && tok[j + 2] === "ora") return { len: 3, m: 30 };
      if (tok[j + 1] === "mezzora") return { len: 2, m: 30 };
      return null;
    }
    if (w === "meno") {
      if (tok[j + 1] === "un" && tok[j + 2] === "quarto") return { len: 3, m: -15 };
      // «meno un quattro»: come sopra, «quarto» sentito «quattro»
      if (tok[j + 1] === "un" && tok[j + 2] === "quattro" && tok[j + 3] !== "formaggi" && tok[j + 3] !== "stagioni") return { len: 3, m: -15 };
      if (MINUTI[tok[j + 1]] != null && MINUTI[tok[j + 1]] <= 25) return { len: 2, m: -MINUTI[tok[j + 1]] };
      return null;
    }
    // l'orecchio a volte perde la «e»: "otto un quarto", "otto tre quarti", "otto mezza"
    if (w === "un" && tok[j + 1] === "quarto") return { len: 2, m: 15 };
    if (w === "tre" && tok[j + 1] === "quarti") return { len: 2, m: 45 };
    if (w === "mezza" || (w === "mezzo" && tok[j + 1] !== "metro")) return { len: 1, m: 30 };
    // "venti trenta", "diciannove quarantacinque": solo dopo un'ora detta con il numero pieno
    if (ora >= 12 && MINUTI[w] != null && w !== "mezza" && w !== "mezzo" && w !== "quarto") return { len: 1, m: MINUTI[w] };
    return null;
  }

  function componi(h, m) {
    if (h >= 1 && h <= 11) h += 12; // in pizzeria «le otto» sono le 20, «l'una» le 13
    if (m < 0) { h -= 1; m += 60; }
    if (h > 23 || m > 59) return null;
    return due(h) + ":" + due(m);
  }

  function leggiOra(tok, i, adesso, forza) {
    var j = i, spunto = !!forza, w = tok[j];
    // tra / fra ... minuti, mezz'ora, un quarto d'ora, un'ora
    var conTra = (w === "tra" || w === "fra");
    var prima = tok[i - 1];
    var mezzoraSola = (w === "mezz'" || w === "mezzora") && (forza || prima === "in" || prima === "a" || prima === "per" || prima === undefined || prima === "|" ||
      tok[i + (w === "mezzora" ? 1 : 2)] === undefined || tok[i + (w === "mezzora" ? 1 : 2)] === "|");
    if (conTra || mezzoraSola || (NUM[w] != null && NUM[w] >= 5 && tok[j + 1] === "minuti") || (w === "un" && tok[j + 1] === "quarto" && tok[j + 2] === "d'")) {
      var k = conTra ? j + 1 : j, min = null, len = 0;
      if (tok[k] === "mezz'" && tok[k + 1] === "ora") { min = 30; len = 2; }
      else if (tok[k] === "mezzora") { min = 30; len = 1; }
      else if (tok[k] === "un" && tok[k + 1] === "quarto" && tok[k + 2] === "d'" && tok[k + 3] === "ora") { min = 15; len = 4; }
      else if (tok[k] === "tre" && tok[k + 1] === "quarti" && tok[k + 2] === "d'" && tok[k + 3] === "ora") { min = 45; len = 4; }
      else if (tok[k] === "un'" && tok[k + 1] === "ora") { min = 60; len = 2; if (tok[k + 2] === "e" && tok[k + 3] === "mezza") { min = 90; len = 4; } }
      else if (NUM[tok[k]] != null && NUM[tok[k]] >= 5 && tok[k + 1] === "minuti") { min = NUM[tok[k]]; len = 2; }
      if (min == null) return null;
      len += k - i;
      var t = new Date(adesso.getTime() + min * 60000);
      var mm = Math.round(t.getMinutes() / 5) * 5, hh = t.getHours();
      if (mm === 60) { mm = 0; hh = (hh + 1) % 24; }
      return { len: len, ora: due(hh) + ":" + due(mm), testo: "TRA " + min + " MIN" };
    }
    if (w === "appena" && (tok[j + 1] === "possibile" || tok[j + 1] === "pronte" || tok[j + 1] === "pronta" || tok[j + 1] === "pronto")) return { len: 2, ora: null, testo: "APPENA PRONTO" };
    if (w === "il" && tok[j + 1] === "prima" && tok[j + 2] === "possibile") return { len: 3, ora: null, testo: "APPENA PRONTO" };
    if (w === "prima" && tok[j + 1] === "possibile") return { len: 2, ora: null, testo: "APPENA PRONTO" };
    if (w === "subito") return { len: 1, ora: null, testo: "APPENA PRONTO" };

    // parole che annunciano un orario
    if ((w === "passo" || w === "vengo" || w === "ritiro" || w === "arrivo" || w === "passiamo" || w === "veniamo") &&
        (tok[j + 1] === "alle" || tok[j + 1] === "per" || tok[j + 1] === "verso" || tok[j + 1] === "all'" || tok[j + 1] === "a")) { j++; w = tok[j]; }
    if (w === "per" || w === "verso") {
      if (tok[j + 1] === "le" || tok[j + 1] === "l'") { j += 2; spunto = true; }
      else if (tok[j + 1] === "mezzogiorno") { j += 1; spunto = true; }
    } else if (w === "alle" || w === "all'" || w === "ore") { j += 1; spunto = true; }
    else if (w === "a" && tok[j + 1] === "mezzogiorno") { j += 1; spunto = true; }
    if (spunto && tok[j] === "ore") j++;
    var h = ORE_PAROLA[tok[j]];
    if (h == null) return null;
    var min2 = leggiMinuti(tok, j + 1, h);
    if (!spunto) {
      // senza «per le / alle»: vale solo un'ora con i minuti ("otto e mezza", "venti e trenta") o mezzogiorno
      if (tok[j] !== "mezzogiorno" && !min2) return null;
      // "due e mezza": non è un'ora in cui la pizzeria è aperta
      if (!((h >= 6 && h <= 10) || h === 12 || h === 13 || (h >= 18 && h <= 22) || h === 1)) return null;
    }
    var o = componi(h, min2 ? min2.m : 0);
    if (!o) return null;
    return { len: j + 1 + (min2 ? min2.len : 0) - i, ora: o, testo: o };
  }

  // ---------- nome ----------
  function maiuscola(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function nomeScritto(w) { return L.NOMI_SCRITTI[w] || maiuscola(w); }
  function leggiNome(tok, i) {
    var j = i, w = tok[j], forte = false;
    if (w === "a" && tok[j + 1] === "nome") { j += 2; forte = true; if (tok[j] === "di") j++; }
    else if (w === "nome" || w === "cognome") { j += 1; forte = true; if (tok[j] === "e'" || tok[j] === "e") j++; }
    else if (w === "il" && tok[j + 1] === "nome") { j += 2; forte = true; if (tok[j] === "e'" || tok[j] === "e") j++; }
    else if (w === "mi" && tok[j + 1] === "chiamo") { j += 2; forte = true; }
    else if (w === "sono" || w === "per" || w === "signor" || w === "signora") { j += 1; }
    else return null;
    var parti = [];
    while (parti.length < 2 && NOMI[tok[j]]) { parti.push(nomeScritto(tok[j])); j++; }
    if (parti.length) return { len: j - i, nome: parti.join(" ") };
    if (forte && tok[j] === "[unk]") return { len: j + 1 - i, nome: "?" };
    if (forte) return { len: j - i, nome: null }; // «a nome» senza un nome capito: lo chiede la cassiera
    return null;
  }

  // ---------- righe ----------
  function clona(r) {
    return { qta: r.qta, qtaDetta: r.qtaDetta, n: r.n, cat: r.cat, reparto: r.reparto, mod: r.mod.slice(), note: r.note.slice(),
      gusti: r.gusti ? r.gusti.map(function (g) { return { n: g.n, mod: g.mod.slice(), ing: g.ing }; }) : null, dubbio: r.dubbio, ing: r.ing, aperto: false };
  }

  function capisci(testo, opz) {
    opz = opz || {};
    var adesso = opz.adesso || new Date();
    var tok = L.chiave(testo).split(" ").filter(Boolean);
    // «un un terzo», «una una margherita»: l'orecchio a volte raddoppia l'articolo
    tok = tok.filter(function (w, k) { return !(UNO[w] && UNO[tok[k + 1]]); });
    var S = { righe: [], cur: null, qta: null, cat: null, modo: null, extra: "", dopoE: false, attaccato: false, anzi: false,
      ultimaMod: null, ora: null, oraTesto: null, nome: null, nomeChiesto: false, oraChiesta: false, avvisi: [], nonCapito: [], tutte: false,
      allergie: [], catPref: null, fuoco: null, riferita: false, nuovoGusto: false, menuQta: null };

    function avviso(t) { if (S.avvisi.indexOf(t) < 0) S.avvisi.push(t); }
    function nonCapito(w) {
      var u = S.nonCapito;
      if (u.length && u[u.length - 1].fine === i) { u[u.length - 1].t += " " + w; u[u.length - 1].fine = i + 1; }
      else u.push({ t: w, fine: i + 1 });
    }
    function chiudiContesto() { S.modo = null; S.extra = ""; S.dopoE = false; S.attaccato = false; S.tutte = false; }
    // il richiamo di una voce già detta finisce quando comincia qualcos'altro
    function fineRichiamo() { S.fuoco = null; S.riferita = false; }
    function fineMenu() { S.menuQta = null; }
    function nuovaRiga(dati) {
      // «due menù dodi burger con patatine»: burger, fritto e bevanda detti dopo un menù senza quantità ne prendono il numero
      var delMenu = dati.cat === "burger" || dati.cat === "fritto" || dati.cat === "bevanda";
      var prec = S.cur;
      var r = { qta: S.qta != null ? S.qta : (delMenu && S.menuQta ? S.menuQta : 1), qtaDetta: S.qta != null, n: dati.n, cat: dati.cat, reparto: dati.reparto, mod: [], note: [],
        gusti: null, dubbio: dati.dubbio || "", ing: !!dati.ing, aperto: false };
      if (dati.cat === "menu") {
        // «due dodi burger a menù»: il menù vale per tutti i burger appena detti, se non ha un suo numero
        if (prec && prec.cat === "burger") { r.per = prec; if (S.qta == null) r.qta = prec.qta; }
        S.menuQta = r.qta;
      } else if (!delMenu) S.menuQta = null;
      if (S.anzi && S.cur) { S.cur.dubbio = S.cur.dubbio || "detto «anzi»: forse va tolta"; }
      S.anzi = false;
      if (S.cur) S.cur.aperto = false;
      fineRichiamo();
      S.righe.push(r); S.cur = r; S.qta = null; S.cat = null; S.modo = null; S.extra = ""; S.ultimaMod = null; S.dopoE = false; S.attaccato = true;
      return r;
    }
    function rigaDaVoce(v) {
      var n = v.n;
      if (v.soloIng) n = v.pizza || v.n;
      return nuovaRiga({ n: n, cat: v.soloIng ? "pizza" : v.cat, reparto: v.soloIng ? "pizzeria" : v.reparto, ing: v.ing && !v.soloIng });
    }
    // dove vanno aggiunte e tolte: sull'ultimo gusto del mezzo metro, se è aperto, se no sulla riga
    function bersaglio() {
      var r = S.cur;
      if (S.fuoco) return S.fuoco;
      if (!r) return null;
      if (r.cat === "menu") {
        if (r.per) return r.per;
        for (var qm = S.righe.length - 1; qm >= 0; qm--) if (S.righe[qm].cat === "burger") return S.righe[qm];
      }
      if (r.gusti && r.gusti.length) return r.gusti[r.gusti.length - 1];
      return r;
    }
    function aggiungiMod(segno, cosa, extra) {
      var b = bersaglio();
      if (!b) return false;
      var testo = (segno ? segno + " " : "") + (extra ? extra + " " : "") + cosa;
      if (b.mod.indexOf(testo) < 0) b.mod.push(testo);
      S.ultimaMod = { dove: b, idx: b.mod.indexOf(testo) };
      S.attaccato = true;
      return true;
    }
    function nomeAggiunta(v) { return v.agg || v.n; }
    function chiudiCategoria() {
      // «una piadina», «un panino», «una birra» senza dire quale
      if (!S.cat) return;
      var c = S.cat; S.cat = null;
      if (c === "piadina") nuovaRiga({ n: "PIADINA", cat: "piadina", reparto: "cucina", ing: true });
      else if (c === "panino") nuovaRiga({ n: "PANINO", cat: "panino", reparto: "pizzeria", ing: true, dubbio: "quale panino?" });
      else if (c === "insalatona") nuovaRiga({ n: "INSALATONA", cat: "insalatona", reparto: "cucina", dubbio: "quale insalatona?" });
      else if (c === "birra") nuovaRiga({ n: "BIRRA", cat: "bevanda", reparto: "conto", dubbio: "quale birra?" });
      else if (c === "pizza" && S.qta != null && S.pizzaSola) nuovaRiga({ n: "PIZZA", cat: "pizza", reparto: "pizzeria", ing: true, dubbio: "quale pizza?" });
      S.pizzaSola = false;
    }
    function scegli(cands, filtro) {
      for (var k = 0; k < cands.length; k++) if (cands[k].v && filtro(cands[k].v)) return cands[k];
      return null;
    }
    // la voce è già in comanda? Cerca dall'ultima riga indietro, anche fra i gusti dei mezzi metri.
    function giaDetta(v) {
      var n = v.soloIng ? (v.pizza || v.n) : v.n;
      for (var q = S.righe.length - 1; q >= 0; q--) {
        var r = S.righe[q];
        if (r.gusti) { for (var g = r.gusti.length - 1; g >= 0; g--) if (r.gusti[g].n === n) return { riga: r, gusto: r.gusti[g] }; }
        else if (r.n === n && r.cat === v.cat) return { riga: r, gusto: null };
      }
      return null;
    }
    // dopo la voce (dalla posizione j) arriva una modifica? «poi bianca», «la voglio ben cotta», «senza cipolla»
    function segueModifica(j) {
      var salti = 0;
      while (j < tok.length && FRA_VOCE_E_MODIFICA[tok[j]] && salti < 5) { j++; salti++; }
      var w2 = tok[j];
      if (w2 === undefined) return false;
      if (w2 === "senza" || w2 === "piu" || w2 === "aggiunta" || w2 === "extra" || w2 === "bianca" || w2 === "rossa" || w2 === "bianche" || w2 === "rosse") return true;
      if (w2 === "con") return NUM[tok[j + 1]] == null;
      if (DOPPIO[w2] || TANTO[w2] || POCO[w2]) return true;
      if (w2 === "a" && tok[j + 1] === "parte") return true;
      if (w2 === "cotta" || w2 === "cotte") return true;
      var cc = trova(tok, j);
      for (var k2 = 0; k2 < cc.length; k2++) if (cc[k2].cottura) return true;
      return false;
    }
    function pizzaA(j) {
      var cc = trova(tok, j);
      for (var k3 = 0; k3 < cc.length; k3++) if (cc[k3].v && cc[k3].v.cat === "pizza" && !cc[k3].plurale) return cc[k3];
      return null;
    }
    // Dentro un mezzo metro aperto: «un terzo», «diviso in tre», «tre gusti», «a metà» dividono i gusti, non sono quantità.
    // Ritorna quante parole sono (0 = non è una divisione).
    function frazione(j) {
      var w0 = tok[j], d = tok[j + 1], n;
      if ((w0 === "un" || w0 === "uno" || w0 === "una") && (d === "terzo" || d === "pezzo" || d === "parte")) return 2;
      if (w0 === "terzo" || w0 === "terzi") return 1;
      // l'orecchio a volte sente «un quarto stagioni» per «un terzo quattro stagioni»: «un» divide, il resto è il gusto
      if (w0 === "un" && d === "quarto" && (tok[j + 2] === "stagioni" || tok[j + 2] === "formaggi")) return 1;
      // «un tè» in fondo a un mezzo metro già diviso in terzi è un «un terzo» sentito a metà
      if (w0 === "un" && (d === "te" || d === "the") && S.cur.frazioni && (tok[j + 2] === undefined || tok[j + 2] === "|" || pizzaA(j + 2))) return 2;
      if ((w0 === "due" || w0 === "tre") && (d === "gusti" || d === "terzi" || d === "parti" || d === "pezzi")) return 2;
      if (w0 === "diviso" || w0 === "divisa" || w0 === "dividi") {
        n = 1;
        if (tok[j + n] === "in" || tok[j + n] === "a") n++;
        if (tok[j + n] === "tre" || tok[j + n] === "due" || tok[j + n] === "meta") n++;
        if (tok[j + n] === "gusti" || tok[j + n] === "parti") n++;
        return n;
      }
      if ((w0 === "in" || w0 === "a" || w0 === "con") && (d === "tre" || d === "due") && (tok[j + 2] === "gusti" || tok[j + 2] === "parti")) return 3;
      if (w0 === "a" && d === "meta") return 2;
      // «mezzo metro tre: margherita, diavola, capricciosa» (anche «altre due…» sentito male): un numero seguito da più gusti in fila
      if (!S.cur.gusti.length) {
        n = (w0 === "altre" || w0 === "a" || w0 === "in" || w0 === "con") ? 1 : 0;
        if (tok[j + n] === "due" || tok[j + n] === "tre") {
          var p1 = pizzaA(j + n + 1);
          if (p1) { var dopo = j + n + 1 + p1.len; if (tok[dopo] === "e") dopo++; if (pizzaA(dopo)) return n + 1; }
        }
      }
      return 0;
    }
    function eProdottoA(j) {
      var c = trova(tok, j);
      for (var k = 0; k < c.length; k++) if (c[k].v && !c[k].v.soloIng) return true;
      return false;
    }

    var i = 0;
    while (i < tok.length) {
      var w = tok[i], m, c, cands, v, k;

      if (w === "|") { // pausa
        S.modo = null; S.extra = ""; S.dopoE = false; S.attaccato = false; S.tutte = false;
        i++; continue;
      }
      if (w === "[unk]") { S.attaccato = false; S.dopoE = false; i++; continue; }

      // --- dentro un mezzo metro aperto: «un terzo», «diviso in tre», «tre gusti» ---
      if (S.cur && S.cur.gusti && S.cur.aperto && !S.cat && S.qta == null) {
        var fr = frazione(i);
        if (fr) { S.cur.frazioni = true; S.nuovoGusto = true; S.modo = null; S.extra = ""; S.dopoE = false; S.attaccato = false; i += fr; continue; }
      }

      // --- allergie: sempre un avviso, non si perde mai ---
      if (ALLERGIA[w]) {
        if (S.allergie.indexOf(w) < 0) S.allergie.push(w);
        if ((w === "glutine" || w === "lattosio") && S.modo === "senza" && S.cur) aggiungiMod("", "SENZA " + w.toUpperCase() + " (!)");
        S.modo = (w === "glutine" || w === "lattosio") ? null : "allergia"; S.qta = null; i++; continue;
      }

      // --- comandi a voce: cancella l'ultima, togli la diavola ---
      if (w === "cancella" || w === "togli" || w === "elimina" || w === "togliamo") {
        var j = i + 1;
        while (COLLA[tok[j]]) j++;
        if (tok[j] === "ultima" || tok[j] === "ultimo") {
          j++; if (tok[j] === "riga") j++;
          if (S.righe.length) { S.righe.pop(); S.cur = S.righe.length ? S.righe[S.righe.length - 1] : null; }
          fineRichiamo(); chiudiContesto(); i = j; continue;
        }
        cands = trova(tok, j);
        var tolta = false;
        for (k = 0; k < cands.length && !tolta; k++) {
          if (!cands[k].v) continue;
          var nomeV = cands[k].v.soloIng ? (cands[k].v.pizza || "") : cands[k].v.n;
          for (var q = S.righe.length - 1; q >= 0; q--) {
            if (S.righe[q].n === nomeV) { S.righe.splice(q, 1); S.cur = S.righe.length ? S.righe[S.righe.length - 1] : null; tolta = true; i = j + cands[k].len; break; }
          }
        }
        if (tolta) { fineRichiamo(); chiudiContesto(); continue; }
        // «togli la cipolla» su una riga aperta vale «senza»
        if (S.cur && scegli(cands, function (x) { return x.ing; })) { S.modo = "senza"; i = j; continue; }
        i++; continue;
      }

      // --- la cassiera chiede l'ora o il nome ---
      if ((w === "che" || w === "quale") && (tok[i + 1] === "ora" || tok[i + 1] === "orario")) { S.oraChiesta = true; S.qta = null; chiudiContesto(); i += 2; continue; }
      if ((w === "tra" || w === "fra") && tok[i + 1] === "quanto") { S.oraChiesta = true; S.qta = null; chiudiContesto(); i += 2; continue; }
      if (w === "quando" && (tok[i + 1] === "passi" || tok[i + 1] === "passa" || tok[i + 1] === "vieni" || tok[i + 1] === "viene")) { S.oraChiesta = true; S.qta = null; chiudiContesto(); i += 2; continue; }
      if (S.nomeChiesto && !S.nome && NOMI[w]) {
        var pn = [nomeScritto(w)];
        if (NOMI[tok[i + 1]]) pn.push(nomeScritto(tok[i + 1]));
        S.nome = pn.join(" "); S.qta = null; chiudiContesto();
        i += pn.length; continue;
      }

      // --- ora di ritiro ---
      m = leggiOra(tok, i, adesso, S.oraChiesta && !S.ora && !eProdottoA(i + 1) && tok[i + 1] !== "pizze" && tok[i + 1] !== "pizza");
      if (m) {
        chiudiCategoria();
        S.ora = m.ora; S.oraTesto = m.testo; S.qta = null; S.oraChiesta = false; fineRichiamo(); fineMenu(); chiudiContesto();
        if (S.cur) S.cur.aperto = false;
        i += m.len; continue;
      }
      // --- nome ---
      m = leggiNome(tok, i);
      if (m) {
        chiudiCategoria();
        if (m.nome) S.nome = m.nome; else S.nomeChiesto = true;
        S.qta = null; fineRichiamo(); fineMenu(); chiudiContesto();
        if (S.cur) S.cur.aperto = false;
        i += m.len; continue;
      }

      // --- parole che cambiano il senso di quello che segue ---
      if (w === "senza") { S.modo = "senza"; S.extra = ""; S.dopoE = false; i++; continue; }
      if (w === "con" || w === "piu" || w === "aggiunta" || w === "aggiungi" || w === "extra") {
        // «con una coca»: è un altro prodotto, non un'aggiunta
        S.modo = "con"; S.extra = ""; S.dopoE = false; i++; continue;
      }
      if (DOPPIO[w]) {
        cands = trova(tok, i);
        if (!cands.length) { S.modo = "con"; S.extra = w.toUpperCase(); i++; continue; }
      }
      if (TANTO[w]) { S.modo = "nota"; S.extra = "TANTA"; i++; continue; }
      if (POCO[w] && !(tok[i + 1] === "cotta" || tok[i + 1] === "cotte")) { S.modo = "nota"; S.extra = "POCA"; i++; continue; }
      if (w === "anzi") { S.anzi = S.attaccato; chiudiContesto(); i++; continue; }
      if (w === "no" && (tok[i + 1] === "scusa" || tok[i + 1] === "scusi")) { S.anzi = S.attaccato; chiudiContesto(); i += 2; continue; }
      if (w === "tutte" || w === "tutti") { S.tutte = true; i++; continue; }
      if (w === "a" && tok[i + 1] === "parte") {
        if (S.ultimaMod) { var um = S.ultimaMod; if (um.dove.mod[um.idx].indexOf(" A PARTE") < 0) um.dove.mod[um.idx] += " A PARTE"; }
        else if (S.cur && S.cur.note.indexOf("A PARTE") < 0) S.cur.note.push("A PARTE");
        i += 2; continue;
      }
      if (w === "meta" || w === "mezza") {
        if (S.cur && S.cur.gusti && S.cur.aperto) S.nuovoGusto = true;
        else nonCapito(w);
        S.modo = null; S.dopoE = false; S.attaccato = false;
        i++; continue;
      }

      // «cotta» da sola: l'orecchio ha perso «ben» o «poco». Quasi sempre è «ben cotta», ma va chiesto.
      if ((w === "cotta" || w === "cotte") && S.cur && S.cur.reparto === "pizzeria" && (S.attaccato || S.riferita)) {
        if (S.cur.note.indexOf("BEN COTTA") < 0 && S.cur.note.indexOf("POCO COTTA") < 0) { S.cur.note.push("BEN COTTA"); S.cur.dubbio = S.cur.dubbio || "ben cotta o poco cotta?"; }
        S.modo = null; i++; continue;
      }

      // --- categorie ---
      if (w === "mezzo" && tok[i + 1] === "metro" || w === "mezzi" && tok[i + 1] === "metri") {
        chiudiCategoria();
        var mmr = nuovaRiga({ n: "1/2 METRO", cat: "mezzometro", reparto: "pizzeria" });
        mmr.gusti = []; mmr.aperto = true;
        i += 2; continue;
      }
      if (w === "pizza" || w === "pizze" || w === "pizzette") { chiudiCategoria(); S.cat = "pizza"; S.pizzaSola = (w === "pizza"); S.modo = null; i++; continue; }
      if (w === "piadina" || w === "piadine" || w === "piada" || w === "piade") { chiudiCategoria(); S.cat = "piadina"; S.modo = null; i++; continue; }
      if (w === "panino" || w === "panini") { chiudiCategoria(); S.cat = "panino"; S.modo = null; i++; continue; }
      if ((w === "insalatona" || w === "insalatone" || (w === "insalata" && !S.modo))) { chiudiCategoria(); S.cat = "insalatona"; i++; continue; }
      if (w === "birra" || w === "birre") {
        cands = trova(tok, i);
        if (!cands.length) { chiudiCategoria(); S.cat = "birra"; S.modo = null; i++; continue; }
      }
      if (w === "porzione" || w === "porzioni" || w === "vaschetta") { chiudiCategoria(); S.cat = "fritto"; S.modo = null; i++; continue; }
      if (w === "hamburger" || w === "burger") {
        cands = trova(tok, i);
        if (!scegli(cands, function (x) { return x.cat === "burger"; })) {
          chiudiCategoria();
          nuovaRiga({ n: "BURGER", cat: "burger", reparto: "cucina", dubbio: "quale burger?" });
          i++; continue;
        }
      }
      if (w === "acqua") {
        cands = trova(tok, i);
        if (!cands.length) { chiudiCategoria(); nuovaRiga({ n: "ACQUA", cat: "bevanda", reparto: "conto", dubbio: "naturale o frizzante?" }); i++; continue; }
      }
      if ((w === "the" || w === "te") && !(w === "te" && S.qta == null && (eProdottoA(i + 1) || tok[i + 1] === "porzioni" || tok[i + 1] === "pizze"))) {
        cands = trova(tok, i);
        if (!cands.length && S.qta != null) { chiudiCategoria(); nuovaRiga({ n: "THE FREDDO", cat: "bevanda", reparto: "conto", dubbio: "limone o pesca?" }); i++; continue; }
      }
      if (w === "menu") {
        cands = trova(tok, i);
        if (!cands.length) { chiudiCategoria(); nuovaRiga({ n: "MENU", cat: "menu", reparto: "conto" }); i++; continue; }
      }

      // --- voci del menu ---
      cands = trova(tok, i);
      c = null;
      if (cands.length) {
        // cottura e impasto
        var cot = null;
        for (k = 0; k < cands.length; k++) if (cands[k].cottura) { cot = cands[k]; break; }
        var primaVoce = scegli(cands, function () { return true; });
        if (cot && (!primaVoce || cot.len >= primaVoce.len)) {
          if (S.tutte) { S.righe.forEach(function (r) { if (r.reparto === "pizzeria" && r.note.indexOf(cot.cottura) < 0) r.note.push(cot.cottura); }); S.tutte = false; }
          else if (S.cur) { if (S.cur.note.indexOf(cot.cottura) < 0) S.cur.note.push(cot.cottura); S.attaccato = true; }
          S.modo = null; i += cot.len; continue;
        }

        // 1) dopo senza / con / doppia: un ingrediente
        if (S.modo) {
          c = scegli(cands, function (x) { return x.ing; });
          if (c && S.modo === "allergia") { if (S.allergie.indexOf(nomeAggiunta(c.v)) < 0) S.allergie.push(nomeAggiunta(c.v)); i += c.len; continue; }
          if (S.modo === "allergia") { S.modo = null; c = null; }
          if (c && S.modo === "con" && S.qta != null) c = null; // «con una coca cola»
          // «mezzo metro con salsiccia»: è il primo gusto, non un'aggiunta
          if (c && S.modo === "con" && S.cur && S.cur.gusti && S.cur.aperto && (!S.cur.gusti.length || S.nuovoGusto) && !c.v.soloIng) c = null;
          if (c) {
            v = c.v;
            if (S.modo === "con" && v.n === "PATATINE" && S.cur && (S.cur.cat === "burger" || S.cur.cat === "panino" || S.cur.cat === "piadina" || S.cur.cat === "menu")) {
              // «dodi burger con patatine», «a menù con patatine»: le patate sono un fritto a parte
              var qb = S.cur.qta;
              S.qta = qb; nuovaRiga({ n: "PATATE FRITTE", cat: "fritto", reparto: "cucina" }); S.cur.qtaDetta = false;
              i += c.len; continue;
            }
            if (!S.cur) { nonCapito(tok.slice(i, i + c.len).join(" ")); i += c.len; continue; }
            if (S.modo === "senza") aggiungiMod(MENO, nomeAggiunta(v));
            else if (S.modo === "nota") aggiungiMod("", nomeAggiunta(v), S.extra);
            else aggiungiMod("+", nomeAggiunta(v), S.extra);
            S.extra = S.modo === "nota" ? S.extra : "";
            S.dopoE = false;
            i += c.len; continue;
          }
          S.modo = null; S.extra = "";
        }

        // 2) dopo una parola di categoria
        if (S.cat === "piadina") {
          c = scegli(cands, function (x) { return x.cat === "piadina"; });
          if (c) { rigaDaVoce(c.v); i += c.len; continue; }
          c = scegli(cands, function (x) { return x.ing; });
          if (c) { chiudiCategoria(); aggiungiMod("+", nomeAggiunta(c.v)); i += c.len; continue; }
          chiudiCategoria();
        } else if (S.cat === "insalatona") {
          c = scegli(cands, function (x) { return x.cat === "insalatona"; });
          if (c) { rigaDaVoce(c.v); i += c.len; continue; }
          chiudiCategoria();
        } else if (S.cat === "panino") {
          c = scegli(cands, function (x) { return x.cat === "panino"; }) || scegli(cands, function (x) { return x.cat === "burger"; });
          if (c) { rigaDaVoce(c.v); i += c.len; continue; }
          chiudiCategoria();
        } else if (S.cat === "birra") {
          c = scegli(cands, function (x) { return x.cat === "bevanda"; });
          if (c) { rigaDaVoce(c.v); i += c.len; continue; }
          chiudiCategoria();
        } else if (S.cat === "fritto") {
          c = scegli(cands, function (x) { return x.cat === "fritto"; });
          if (c) { rigaDaVoce(c.v); i += c.len; continue; }
          if (scegli(cands, function (x) { return x.n === "PATATINE"; })) { nuovaRiga({ n: "PATATE FRITTE", cat: "fritto", reparto: "cucina" }); i += 1; continue; }
          nuovaRiga({ n: "FRITTO", cat: "fritto", reparto: "cucina", dubbio: "quale fritto?" });
          i += cands[0].len; continue;
        } else if (S.cat === "pizza") {
          c = scegli(cands, function (x) { return x.cat === "pizza" || x.cat === "calzone"; });
          if (c) { rigaDaVoce(c.v); i += c.len; continue; }
          c = scegli(cands, function (x) { return x.soloIng; });
          if (c) {
            if (c.v.pizza) rigaDaVoce(c.v);
            else { nuovaRiga({ n: "PIZZA", cat: "pizza", reparto: "pizzeria", ing: true, dubbio: "che pizza è?" }); aggiungiMod("+", nomeAggiunta(c.v)); }
            i += c.len; continue;
          }
          S.cat = null; S.pizzaSola = false;
        }

        // 3) senza contesto: prima quello che si può ordinare da solo
        if (S.catPref) {
          c = scegli(cands, function (x) { return x.cat === S.catPref; });
          if (c) { rigaDaVoce(c.v); i += c.len; continue; }
        }
        c = scegli(cands, function (x) { return !x.soloDopo && !x.soloIng; });
        var soloIngr = !c ? scegli(cands, function (x) { return x.soloIng; }) : null;
        if (c) {
          v = c.v;
          // «la quattro stagioni bianca», «la diavola senza cipolla» dette dopo: è la voce già in comanda, non una in più
          // L'articolo spesso si perde o diventa «e», «per», «a» (soprattutto dopo una pausa): vale anche così, se la voce
          // è già in comanda, non ha una quantità davanti e dopo arriva una modifica.
          var prima1 = tok[i - 1];
          var conArticolo = !!RICHIAMA[prima1];
          var senzaArticolo = prima1 === undefined || prima1 === "|" || prima1 === "e" || prima1 === "per" || prima1 === "a" || prima1 === "o" ||
            (S.cur && S.attaccato && S.cur.n === (v.soloIng ? (v.pizza || v.n) : v.n));
          if (S.qta == null && (conArticolo || senzaArticolo) && (v.cat === "pizza" || v.cat === "calzone" || v.cat === "burger" || v.cat === "fritto")) {
            var rif = giaDetta(v);
            // mentre si elencano i gusti di un mezzo metro, un nome senza articolo è un gusto nuovo, non un richiamo
            var elencaGusti = S.cur && S.cur.gusti && S.cur.aperto && S.cur.gusti.length < 3;
            if (rif && !conArticolo && elencaGusti && !(rif.gusto && rif.riga === S.cur)) rif = null;
            if (rif && segueModifica(i + c.len)) {
              if (S.cur) S.cur.aperto = false;
              S.cur = rif.riga; S.cur.aperto = false; S.fuoco = rif.gusto; S.riferita = true;
              S.ultimaMod = null; S.modo = null; S.extra = ""; S.dopoE = false; S.attaccato = true; S.nuovoGusto = false;
              if (!rif.gusto && rif.riga.qta > 1 && UNA_SOLA[tok[i - 1]]) rif.riga.dubbio = rif.riga.dubbio || "tutte e " + rif.riga.qta + "?";
              i += c.len; continue;
            }
          }
          var mm = S.cur && S.cur.gusti && S.cur.aperto ? S.cur : null;
          // bianca / rossa subito dopo una pizza: è una modifica
          if ((v.n === "BIANCA" || v.n === "ROSSA") && S.qta == null && S.cur && (S.attaccato || S.riferita) &&
              (S.cur.cat === "pizza" || mm || (S.riferita && S.cur.gusti))) {
            aggiungiMod(v.n === "BIANCA" ? MENO : "+", "POMODORO");
            i += c.len; continue;
          }
          // gusti del mezzo metro
          if (mm && S.qta == null && v.cat === "pizza") {
            var ug = mm.gusti.length ? mm.gusti[mm.gusti.length - 1] : null;
            // «salsiccia e patatine» resta un gusto solo; «margherita e salsiccia» sono due gusti
            if (ug && ug.ing && v.ing && !S.nuovoGusto && (S.dopoE || S.attaccato)) {
              aggiungiMod("+", nomeAggiunta(v)); S.dopoE = false;
              i += c.len; continue;
            }
            if (mm.gusti.length < 3) {
              mm.gusti.push({ n: v.n, mod: [], ing: !!v.ing }); S.ultimaMod = null; S.attaccato = true; S.dopoE = false; S.nuovoGusto = false;
              i += c.len; continue;
            }
            mm.dubbio = mm.dubbio || "più di 3 gusti?";
          }
          // «tonno e cipolla», «wurstel patatine»: un ingrediente attaccato a una pizza che si chiama come un ingrediente
          if (v.ing && S.qta == null && S.cur && !mm && S.cur.ing && (S.dopoE || S.attaccato) && S.cur.gusti == null) {
            aggiungiMod("+", nomeAggiunta(v)); S.dopoE = false;
            i += c.len; continue;
          }
          // «patatine» da sole, senza dire pizza: sono le patate fritte
          if (v.n === "PATATINE") {
            var dopoP = trova(tok, i + c.len + (tok[i + c.len] === "e" ? 1 : 0));
            var pizzaConAltro = S.qta != null && scegli(dopoP, function (x) { return x.ing && x.cat === "pizza"; });
            if (!pizzaConAltro) { nuovaRiga({ n: "PATATE FRITTE", cat: "fritto", reparto: "cucina" }); i += c.len; continue; }
          }
          if (v.cat !== S.catPref) S.catPref = null;
          rigaDaVoce(v);
          if (v.cat === "menu") S.cur.forma = c.tok.join(" ");
          if (c.plurale && !S.cur.qtaDetta) S.cur.dubbio = S.cur.dubbio || "quante?";
          i += c.len; continue;
        }
        if (soloIngr) {
          v = soloIngr.v;
          if (S.qta != null || !S.cur) {
            if (v.pizza) rigaDaVoce(v);
            else if (S.qta != null) { nuovaRiga({ n: "PIZZA", cat: "pizza", reparto: "pizzeria", ing: true, dubbio: "che pizza è?" }); aggiungiMod("+", nomeAggiunta(v)); }
            else nonCapito(tok.slice(i, i + soloIngr.len).join(" "));
          } else aggiungiMod("+", nomeAggiunta(v));
          i += soloIngr.len; continue;
        }
        // nomi che valgono solo dopo «piadina» o «insalatona», detti da soli: non si indovina
      }

      // --- quantità ---
      var seguePiu = eProdottoA(i + 1) || tok[i + 1] === "pizze" || tok[i + 1] === "porzioni" || tok[i + 1] === "piadine" || tok[i + 1] === "panini";
      var quartoPerQuattro = w === "quarto" && tok[i - 1] !== "un" && tok[i - 1] !== "e" && tok[i - 1] !== "meno" && seguePiu;
      var tePerTre = w === "te" && S.qta == null && seguePiu;
      if ((NUM[w] != null && NUM[w] <= 30) || quartoPerQuattro || tePerTre) {
        var n = quartoPerQuattro ? 4 : tePerTre ? 3 : NUM[w], len = 1;
        if (w === "un" && tok[i + 1] === "paio") { n = 2; len = 2; if (tok[i + 2] === "di") len = 3; }
        // «due margherite, una senza mozzarella»: una delle due
        var jj = i + len;
        while (tok[jj] === "di" || tok[jj] === "cui" || tok[jj] === "delle" || tok[jj] === "quali" || tok[jj] === "invece") jj++;
        var cotDopo = (trova(tok, jj)[0] || {}).cottura;
        if (S.cur && S.cur.qta > n && !S.cat && (tok[jj] === "senza" || tok[jj] === "con" || cotDopo)) {
          var copia = clona(S.cur);
          S.cur.qta -= n; S.cur.aperto = false;
          copia.qta = n; copia.qtaDetta = true;
          fineRichiamo();
          S.righe.push(copia); S.cur = copia; S.ultimaMod = null; chiudiContesto(); S.attaccato = true;
          i = jj; continue;
        }
        // «un'altra senza mozzarella», «un altro uguale»: la stessa voce di prima
        var dopoAltra = tok[jj + 1];
        if ((tok[jj] === "altra" || tok[jj] === "altro" || tok[jj] === "altre" || tok[jj] === "altri") && S.cur &&
            (dopoAltra === undefined || dopoAltra === "|" || dopoAltra === "senza" || dopoAltra === "con" || dopoAltra === "uguale" ||
             dopoAltra === "uguali" || (trova(tok, jj + 1)[0] || {}).cottura)) {
          var altra = clona(S.cur);
          altra.qta = n; altra.qtaDetta = true; altra.mod = []; altra.note = []; altra.dubbio = "";
          if (altra.gusti) altra.gusti = [];
          S.cur.aperto = false;
          fineRichiamo();
          S.righe.push(altra); S.cur = altra; S.ultimaMod = null; chiudiContesto(); S.attaccato = true;
          i = jj + 1; if (tok[i] === "uguale" || tok[i] === "uguali") i++;
          continue;
        }
        if (S.cat === "pizza" || S.cat === "birra") { S.cat = null; S.pizzaSola = false; } // «tre pizze: una margherita…» era solo un annuncio
        else if (S.cat === "piadina" || S.cat === "panino" || S.cat === "insalatona") { S.catPref = S.cat; S.cat = null; } // «due piadine: una crudo e una sagra»
        else chiudiCategoria();
        S.qta = n; S.modo = null; S.extra = ""; S.dopoE = false; S.attaccato = false;
        fineRichiamo(); fineMenu();
        if (S.cur) S.cur.aperto = false;
        i += len; continue;
      }

      // --- il resto ---
      if (w === "e") { S.dopoE = true; i++; continue; }
      if (w === "altra" || w === "altro" || w === "altre" || w === "altri") { i++; continue; }
      if (COLLA[w]) { i++; continue; }
      if (SEPARA[w]) { chiudiContesto(); i++; continue; }
      if (RIEMPI[w]) { S.dopoE = false; S.attaccato = false; i++; continue; }
      if (w === "no") { S.dopoE = false; S.attaccato = false; i++; continue; }
      nonCapito(w);
      S.dopoE = false; S.attaccato = false;
      i++;
    }
    chiudiCategoria();
    S.righe = componiMenu(S.righe);
    if (S.allergie.length) avviso("Ha parlato di allergie o intolleranze (" + S.allergie.join(", ") + "): chiedi bene prima di confermare.");

    S.righe.forEach(function (r) {
      if (r.gusti && !r.gusti.length) r.dubbio = r.dubbio || "con che gusti?";
      delete r.aperto; delete r.frazioni; delete r.forma; delete r.per;
    });
    return {
      righe: S.righe, ora: S.ora, oraTesto: S.oraTesto, nome: S.nome, nomeChiesto: S.nomeChiesto && !S.nome,
      avvisi: S.avvisi, nonCapito: S.nonCapito.map(function (x) { return x.t; })
    };
  }

  // ---------- i menù a prezzo fisso ----------
  // Come su DISH: MENU COMBO = burger + fritto; MENU COMPLETO = burger + fritto + bibita (o birra). Regola di Dorjan (19/12/2026):
  // burger e fritto nello stesso ordine vanno a menù anche se il cliente non lo dice. In Cucina burger e fritto restano righe
  // normali (vanno cucinati); il menù va fra le righe che non stampano, con scritto che cosa c'è dentro, e la bevanda che
  // entra in un menù non resta fra le bevande a parte. Che cosa può stare in un menù e i prezzi per scegliere stanno in lingua.js.
  function componiMenu(righe) {
    var R = L.MENU_REGOLE;
    if (!R) return righe;
    var P = R.prezzi, k;
    function ha(lista, n) { return lista.indexOf(n) >= 0; }
    function nomeParte(r) { return r ? nomeInComanda(r) : "?"; }

    // 1. i menù chiesti a voce, nell'ordine in cui sono stati detti
    var chiesti = [], attaccati = [];
    righe.forEach(function (r) {
      if (r.cat !== "menu") return;
      var tipo = r.n === "MENU COMBO" ? "combo" : r.n === "MENU COMPLETO BIRRA" ? "birra" :
        r.n === "MENU COMPLETO BIBITA" ? (r.forma === "menu completo" || r.forma === "menu completi" ? "completo" : "bibita") : "";
      for (var q = 0; q < r.qta; q++) chiesti.push(tipo);
      if (r.per && attaccati.indexOf(r.per) < 0) attaccati.push(r.per);
    });
    righe = righe.filter(function (r) { return r.cat !== "menu"; });

    // 2. i pezzi, uno per uno
    var burger = [], burgerFuori = [], fritti = [], frittiFuori = [], bibite = [], birre = [];
    righe.forEach(function (r) {
      for (var q = 0; q < r.qta; q++) {
        if (r.cat === "burger") (ha(R.burger, r.n) || r.n === "BURGER" ? burger : burgerFuori).push(r);
        else if (r.cat === "fritto") (ha(R.fritti, r.n) || r.n === "FRITTO" ? fritti : frittiFuori).push(r);
        else if (r.cat === "bevanda") { if (ha(R.bibite, r.n)) bibite.push(r); else if (ha(R.birre, r.n) || r.n === "BIRRA") birre.push(r); }
      }
    });
    var quanti = Math.max(Math.min(burger.length, fritti.length), chiesti.length);
    if (!quanti) return righe;
    // i burger a cui il cliente ha attaccato la parola «menù» passano davanti
    burger = burger.filter(function (r) { return attaccati.indexOf(r) >= 0; }).concat(burger.filter(function (r) { return attaccati.indexOf(r) < 0; }));
    // il menù costa uguale con qualunque fritto: se i fritti sono più dei menù, dentro vanno i più cari e fuori restano
    // i meno cari; quelli scelti restano nell'ordine in cui sono stati detti
    if (fritti.length > quanti) {
      var conPosto = fritti.map(function (r, pos) { return { r: r, pos: pos }; });
      conPosto.sort(function (a, b) { return ((P[b.r.n] || 0) - (P[a.r.n] || 0)) || (a.pos - b.pos); });
      var dentro = conPosto.slice(0, quanti).sort(function (a, b) { return a.pos - b.pos; }).map(function (x) { return x.r; });
      fritti = dentro;
    }
    // quanto risparmia il cliente se la bevanda entra nel menù invece di restare a parte
    var guadagnoBibita = P.bibita - (P.completoBibita - P.combo);
    function guadagnoBirra(r) { return (P[r.n] || 0) - (P.completoBirra - P.combo); }
    birre.sort(function (a, b) { return guadagnoBirra(b) - guadagnoBirra(a); });

    // 3. burger e fritto di ogni menù
    var menu = [];
    for (k = 0; k < quanti; k++) {
      var m = { tipo: k < chiesti.length ? chiesti[k] : "", dubbi: [], bevanda: null, birra: false };
      m.burger = burger.shift() || null;
      if (!m.burger) { m.burger = burgerFuori.shift() || null; m.dubbi.push(m.burger ? nomeParte(m.burger).toLowerCase() + " non è nei menù" : "quale burger?"); }
      m.fritto = fritti.shift() || null;
      if (!m.fritto) { m.fritto = frittiFuori.shift() || null; m.dubbi.push(m.fritto ? nomeParte(m.fritto).toLowerCase() + " non è nei menù" : "quale fritto?"); }
      menu.push(m);
    }
    // 4. la bevanda: prima a chi l'ha chiesta a voce…
    menu.forEach(function (m) {
      if (m.tipo === "birra") { m.bevanda = birre.shift() || null; m.birra = true; if (!m.bevanda) m.dubbi.push("quale birra?"); }
      else if (m.tipo === "bibita") { m.bevanda = bibite.shift() || null; if (!m.bevanda) m.dubbi.push("quale bibita?"); }
      else if (m.tipo === "completo") {
        if (bibite.length) m.bevanda = bibite.shift();
        else if (birre.length) { m.bevanda = birre.shift(); m.birra = true; }
        else m.dubbi.push("con bibita o con birra?");
      }
    });
    // …poi agli altri, solo se al cliente conviene (la birra che costa meno della differenza resta a parte)
    menu.forEach(function (m) {
      if (m.bevanda || m.tipo === "birra" || m.tipo === "bibita" || m.tipo === "completo") return;
      var gb = bibite.length ? guadagnoBibita : -1, gr = birre.length ? guadagnoBirra(birre[0]) : -1;
      if (gb <= 0 && gr <= 0) return;
      if (gr > gb) { m.bevanda = birre.shift(); m.birra = true; } else m.bevanda = bibite.shift();
    });

    // 5. le righe dei menù (quelli uguali insieme) e le bevande rimaste a parte
    var usate = [];
    var fatti = [], perChiave = {};
    menu.forEach(function (m) {
      var nome = m.bevanda ? (m.birra ? "MENU COMPLETO BIRRA" : "MENU COMPLETO BIBITA") :
        m.tipo === "birra" ? "MENU COMPLETO BIRRA" : m.tipo === "bibita" ? "MENU COMPLETO BIBITA" : m.tipo === "completo" ? "MENU COMPLETO" : "MENU COMBO";
      var parti = [];
      if (m.burger || m.fritto) { parti.push(nomeParte(m.burger)); parti.push(nomeParte(m.fritto)); }
      if (m.bevanda) { parti.push(nomeParte(m.bevanda)); usate.push(m.bevanda); }
      else if (nome !== "MENU COMBO" && parti.length) parti.push("?");
      var dubbio = !parti.length ? "con che burger e che fritto?" : m.dubbi.join(", ");
      var chiave = nome + "|" + parti.join("+") + "|" + dubbio;
      if (perChiave[chiave]) { perChiave[chiave].qta++; return; }
      var riga = { qta: 1, qtaDetta: true, n: nome, cat: "menu", reparto: "conto", mod: parti.length ? [parti.join(" + ")] : [], note: [], gusti: null, dubbio: dubbio, ing: false };
      perChiave[chiave] = riga; fatti.push(riga);
    });
    usate.forEach(function (r) { r.qta--; });
    return righe.filter(function (r) { return r.qta > 0; }).concat(fatti);
  }

  // ---------- comanda scritta ----------
  var REPARTI = [["pizzeria", "PIZZERIA"], ["cucina", "CUCINA"], ["conto", "BEVANDE E MENU (non stampa)"]];

  // In cucina e in pizzeria alcuni nomi sono uguali (CRUDO pizza e CRUDO piadina): davanti a piadine, panini e insalatone
  // si scrive che cosa sono, così chi legge non si confonde.
  var DAVANTI = { piadina: "PIADINA ", panino: "PANINO ", insalatona: "INSALATONA " };
  function nomeInComanda(r) {
    var pre = DAVANTI[r.cat] || "";
    return pre && r.n.indexOf(pre.trim()) !== 0 ? pre + r.n : r.n;
  }

  // Ritorna i blocchi della comanda: [{ id, titolo, righe: [{ tipo: "voce"|"mod"|"insieme", testo, qta, dubbio }] }]
  function comanda(c) {
    var blocchi = [];
    var haPizzeria = c.righe.some(function (r) { return r.reparto === "pizzeria"; });
    var haCucina = c.righe.some(function (r) { return r.reparto === "cucina"; });
    REPARTI.forEach(function (rp) {
      var righe = [];
      var delReparto = c.righe.filter(function (r) { return r.reparto === rp[0]; });
      if (rp[0] === "conto") delReparto = delReparto.filter(function (r) { return r.cat === "menu"; }).concat(delReparto.filter(function (r) { return r.cat !== "menu"; }));
      delReparto.forEach(function (r) {
        righe.push({ tipo: "voce", qta: r.qta, testo: nomeInComanda(r), dubbio: r.dubbio || "" });
        if (r.gusti) r.gusti.forEach(function (g, gi) {
          righe.push({ tipo: "mod", testo: "* " + (gi + 1) + "\u00b0 " + g.n });
          g.mod.forEach(function (x) { righe.push({ tipo: "mod", testo: "* " + (gi + 1) + "\u00b0 " + x }); });
        });
        r.mod.forEach(function (x) { righe.push({ tipo: "mod", testo: x }); });
        r.note.forEach(function (x) { righe.push({ tipo: "mod", testo: x }); });
      });
      if (!righe.length) return;
      if (haPizzeria && haCucina && rp[0] === "pizzeria") righe.push({ tipo: "insieme", testo: "INSIEME ALTRO" });
      if (haPizzeria && haCucina && rp[0] === "cucina") righe.push({ tipo: "insieme", testo: "INSIEME PIZZA" });
      blocchi.push({ id: rp[0], titolo: rp[1], righe: righe });
    });
    return blocchi;
  }

  function intestazione(c) {
    var p = [];
    if (c.nome) p.push(c.nome === "?" ? "NOME ?" : c.nome.toUpperCase());
    if (c.oraTesto) p.push(c.ora && c.oraTesto !== c.ora ? c.ora + " (" + c.oraTesto + ")" : c.oraTesto);
    return p.join(" \u00b7 ");
  }

  // comanda in testo semplice, per il riquadro del risultato e per le prove
  function testo(c) {
    var out = [];
    var t = intestazione(c);
    if (t) out.push(t);
    comanda(c).forEach(function (b) {
      out.push(b.titolo);
      b.righe.forEach(function (r) {
        if (r.tipo === "voce") out.push(r.qta + "  " + r.testo + (r.dubbio ? "  (?) " + r.dubbio : ""));
        else out.push("   " + r.testo);
      });
    });
    return out.join("\n");
  }

  // una riga sola, per confrontare nelle prove: "2 MARGHERITA; 1 TONNO [+ CIPOLLA] | 20:30 | Marco"
  function riassunto(c) {
    var v = c.righe.map(function (r) {
      var extra = [];
      if (r.gusti) r.gusti.forEach(function (g, gi) { extra.push((gi + 1) + "\u00b0 " + g.n); g.mod.forEach(function (x) { extra.push((gi + 1) + "\u00b0 " + x); }); });
      extra = extra.concat(r.mod, r.note);
      return r.qta + " " + nomeInComanda(r) + (extra.length ? " [" + extra.join(", ") + "]" : "") + (r.dubbio ? " ?" : "");
    });
    return v.join("; ") + " | " + (c.oraTesto || "-") + " | " + (c.nome || "-");
  }

  var C = { capisci: capisci, comanda: comanda, intestazione: intestazione, testo: testo, riassunto: riassunto, leggiOra: leggiOra };
  if (typeof module !== "undefined" && module.exports) module.exports = C;
  else root.DodiCervello = C;
})(typeof self !== "undefined" ? self : this);
