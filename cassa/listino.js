/* Cassa Dodi — i prezzi: window.DodiListino.

   Due listini: «oggi» (quello che batte DISH, letto dal back office il 3/11/2026) e «nuovo» (dal documento «Prezzi del menu Dodi: analisi e
   listino nuovo» e dal pannello di prova del 26/11/2026). Vale «oggi» finché Dorjan non appende i pannelli nuovi: poi si cambia una parola sola,
   DodiListino.inUso = "nuovo".

   Regola: un prezzo che non si sa NON si inventa. La riga resta senza prezzo, la schermata scrive «prezzo?» e la voce finisce in DodiListino.daChiedere.

   Cosa c'è (nomi fissi, dev/REGOLE.txt punto 4):
     inUso                         "oggi" | "nuovo"
     prezzoRiga(riga, modo)     -> { prezzo, manca, cosa }          prezzo di UN pezzo, aggiunte comprese; cosa = quello che non ha prezzo
     conto(ordine)              -> { righe, totale, manca: [] }     le righe col prezzo giusto, menù compresi. Rifarlo due volte non cambia niente
   e in più, per la schermata:
     daPezzi(pezzi, chiesti, modo) -> { righe, totale, manca, menu, per }    dai singoli prodotti alle righe finali, coi menù composti
     pezziDa(righe)             -> { pezzi, chiesti }                il contrario: dalle righe finali ai singoli prodotti
     tasti                         i gruppi di tasti, coi nomi e l'ordine dell'anteprima palmare del 3/11/2026
     prezzoTasto(n, cat, modo)     il prezzo scritto sul tasto
     aggiunta(ing, cat)            quanto costa aggiungere un ingrediente (null = non si sa)

   Una riga senza prezzo la può sistemare la ragazza: riga.aMano = true e riga.prezzi = { "CHEDDAR": 0.5 } (il prezzo dell'aggiunta) oppure
   { "": 12 } (il prezzo del prodotto). */
(function (root) {
  "use strict";
  var VERSIONE = "listino-5";
  var L = root.DodiLingua || (typeof require === "function" ? require("../voce/prova/lingua.js") : null);

  // ---------- i prezzi di oggi: [asporto, sala] ----------
  var OGGI = {
    pizza: {
      // classiche
      "ACCIUGHE": [7.5, 8.5], "BIANCA": [6, 7], "BUFALA": [8, 9], "CARCIOFI": [7.5, 8.5], "CIME DI RAPA": [8, 9], "CIPOLLA": [7, 8], "COTTO": [8, 9],
      "CRUDO": [8.5, 9.5], "DIAVOLA": [8, 9], "FUNGHI": [7.5, 8.5], "GORGONZOLA": [7.5, 8.5], "MARGHERITA": [6, 7], "MARINARA": [5, 6],
      "MELANZANE": [7.5, 8.5], "NOCI": [7.5, 8.5], "OLIVE": [7.5, 8.5], "PANCETTA": [8, 9], "PATATINE": [7.5, 8.5], "PEPERONI": [7.5, 8.5],
      "POMODORINI": [7.5, 8.5], "PORCINI": [8, 9], "RADICCHIO": [7.5, 8.5], "ROSSA": [4.5, 5.5], "RUCOLA": [7.5, 8.5], "SALMONE": [8.5, 9.5],
      "SALSICCIA": [8, 9], "SPECK": [8.5, 9.5], "SPINACI": [7.5, 8.5], "STRACCHINO": [7.5, 8.5], "STRIA": [3.5, 4.5], "TONNO": [8, 9],
      "WURSTEL": [8, 9], "ZUCCHINE": [7.5, 8.5],
      // speciali
      "4 FORMAGGI": [8.5, 9.5], "4 STAGIONI": [9, 10], "5 STAGIONI": [9.5, 10.5], "AMATRICE": [8.5, 9.5], "AMMUTTA MUDICA": [9.5, 10.5],
      "ATOMICA": [9.5, 10.5], "BIZZARRA": [9.5, 10.5], "BOSCAIOLA": [9.5, 10.5], "CAPRICCIOSA": [9.5, 10.5], "CIME DI RAPA E ACCIUGHE": [8.5, 9.5],
      "CONTADINA": [9, 10], "GAGLIARDA": [9.5, 10.5], "GUSTOSA": [9.5, 10.5], "MAGISTRALE": [9.5, 10.5], "MEDITERRANEA": [9, 10],
      "MEXICANA": [9, 10], "MILLE GUSTI": [10.5, 10.5], "NAPOLI": [7.5, 8.5], "NORD PADANA": [8.5, 9.5], "PORCELLINO": [9, 10],
      "PORCELLONE": [9.5, 10.5], "PUGLIESE": [7, 8], "PUTTANESCA": [9, 10], "REGINA BUFALA": [8, 9], "REGINA MARGHERITA": [7, 7],
      "RUSTICA": [9.5, 10.5], "SEGRETA": [9, 10], "SICILIANA": [9, 10], "TONI": [9, 10], "VECCHIA MODENA": [9, 9], "VERDURE GRIGLIATE": [8, 9],
      "ZOLA E NOCI": [8.5, 9.5], "ZOLA E SALAMINO": [8.5, 9.5]
    },
    calzone: { "CALZONE": [8, 9], "CALZONE FARCITO": [8.5, 9.5] },
    // mezzo metro: a fasce, secondo quanti ingredienti diversi ci sono sopra (pomodoro e mozzarella non contano)
    mezzometro: { "0": [16, 17], "1-2": [19, 20], "3-4": [21, 22], "5+": [23, 24] },
    burger: { "BURGERREDOLO": [11, 12], "CHICKEN BURGER": [11, 12], "CLASSIC BURGER": [11, 12], "DODI BURGER": [11, 12], "VEGGIE BURGER": [9, 10] },
    fritto: { "ALETTE DI POLLO ALLA PAPRICA": [5.5, 6.5], "ANELLI DI CIPOLLA": [3.5, 4.5], "CROCCHETTE DI PATATE": [4, 4], "MOZZARELLINE FRITTE": [4.5, 5.5],
      "NUGGETS": [5, 6], "PATATE FRITTE": [3.5, 4.5] },
    piadina: { "PIADINA": [3.5, 4.5], "CAPRESE": [7.5, 7.5], "CRUDO": [7.5, 8.5], "DEP": [7.5, 8.5], "DIETOLOGO": [7.5, 8.5], "DODI": [8.5, 9.5],
      "ERSPLENDITO": [9, 10], "FANCI-FANCI": [7, 8], "FILLO": [8, 9], "GIO": [8, 9], "LOLLO": [9, 10], "MICHELA": [8, 9], "MODENA": [7.5, 8.5],
      "NEELA": [7.5, 8.5], "NUTELLA": [4.5, 5.5], "PACI": [7.5, 8.5], "PRIMAVERA": [6, 7], "RIKI": [9, 10], "SAGRA": [7.5, 8.5], "SHERYL": [7.5, 8.5],
      "TERZ": [7.5, 8.5], "VIKI": [7.5, 8.5] },
    panino: { "ALL'ARRABBIATA": [8, 9], "ALPINO": [8.5, 9.5], "BOSCAIOLO": [9, 10], "INGORDO": [9.5, 10.5], "JONNY": [8, 9], "MESSICANA": [8.5, 9.5], "ZINGARATA": [8, 9],
      "MENU PREZZO FISSO": [15, 15] },         // chiesto da Dorjan il 29/12/2026 alle 22:55: su DISH è fra i Panini, 15 euro, e la comanda esce in cucina
    insalatona: { "BETTY": [8, 9], "CAPRESE": [7.5, 8.5], "IMPERIALE": [7.5, 8.5], "NORDICA": [8.5, 9.5] },
    bevanda: { "ACQUA FRIZZANTE": [1, 1.5], "ACQUA NATURALE": [1, 1.5], "COCA COLA": [2.5, 3], "COCA COLA BOTTIGLIA": [3.5, 4.5], "COCA ZERO": [2.5, 3],
      "FANTA": [2.5, 3], "SPRITE": [2.5, 3], "THE FREDDO LIMONE": [2.5, 3.5], "THE FREDDO PESCA": [2.5, 3],
      "BOCK": [6, 6], "BUD": [3, 3], "ICHNUSA": [4, 4.5], "ITALIAN PILS": [6, 6], "KELLER": [6, 6], "MASTRI BIRRAI BIONDA": [9, 9], "MORETTI": [4, 4.5], "SESSION IPA": [6, 6] },
    // il menù costa uguale con qualunque burger
    menu: { "MENU COMBO": [13.5, 14.5], "MENU COMPLETO BIBITA": [15, 16], "MENU COMPLETO BIRRA": [19, 20] },
    // aggiunte: un prezzo solo, asporto e sala
    aggiunte: {
      pizza: { "ACCIUGHE": 0.5, "ACETO BALSAMICO": 0, "AGLIO": 0, "BUFALA": 1.5, "CAPPERI": 0.5, "CARCIOFI": 0.5, "CIME DI RAPA": 1, "CIPOLLA": 0.5, "FUNGHI": 0.5,
        "GRANA": 0.5, "GRANA SCAGLIE": 0.5, "MELANZANE": 0.5, "MOZZARELLA": 0.5, "NOCI": 0.5, "OLIVE": 0.5, "ORIGANO": 0.5, "PANCETTA": 0.5, "PANNA": 0, "PATATINE": 0.5,
        "PEPERONCINO": 0, "PEPERONI": 0.5, "POMODORINI": 0.5, "POMODORO": 0.5, "PORCINI": 1, "COTTO": 0.5, "CRUDO": 1.5, "PROVOLA": 0.5, "4 FORMAGGI": 1, "RADICCHIO": 0.5,
        "RUCOLA": 0.5, "SALAME PICCANTE": 0.5, "SALSICCIA": 0.5, "SPECK": 1.5, "SPINACI": 0.5, "STRACCHINO": 0.5, "TONNO": 1, "UOVA": 0.5, "VERDURE GRIGLIATE": 1, "WURSTEL": 0.5, "ZOLA": 0.5,
        // detti da Dorjan il 29/12/2026 alle 12:09 (su DISH non avevano un prezzo)
        "OLIO": 0, "SALE": 0, "FRIARIELLI": 1, "POMODORI SECCHI": 1, "SCAMORZA": 0.5, "PHILADELPHIA": 0.5, "ZUCCHINE": 0.5, "FONTINA": 0.5, "SALMONE": 2.5, "MORTADELLA": 2.5, "STRACCIATA DI BUFALA": 2 },
      // sui burger li ha detti Dorjan il 29/12/2026: «la svizzera più 4 euro, la cotoletta più 3 euro, bacon più 1, cheddar più 50, insalata, pomodoro in più più 50, eccetera».
      // Quello che qui non c'è costa come sulla pizza. Le salse in più sono gratis (detto da lui il 29/12/2026 alle 12:08)
      burger: { "SVIZZERA": 4, "COTOLETTA": 3, "BACON": 1, "PANCETTA ROSOLATA": 1, "PANCETTA": 1, "CHEDDAR": 0.5, "CHEDDAR BIANCO": 0.5, "INSALATA": 0.5, "POMODORO": 0.5, "POMODORO CUORE DI BUE": 0.5,
        "CIPOLLA": 0.5, "CIPOLLA CARAMELLATA": 0.5, "CIPOLLA SOTTO ACETO": 0.5, "PATATINE": 0.5,
        "SALSA": 0, "KETCHUP": 0, "MAIONESE": 0, "SALSA BARBECUE": 0, "SALSA PICCANTE": 0 }
    },
    impasto: { "ALTA": 0.5, "TIRATA": 1, "BABY": 0 }
  };

  // ---------- i prezzi nuovi ----------
  // Asporto scritto per intero; null = nei documenti non c'è. In sala: +0,50 (deciso da Dorjan il 26/11/2026; nel documento prezzi c'è ancora «+1 € di oggi»).
  var SALA_NUOVO = 0.5;
  var NUOVO = (function () {
    function piu(gruppo, quanto, salvo) {
      var o = {};
      Object.keys(OGGI[gruppo]).forEach(function (n) { o[n] = salvo && n in salvo ? salvo[n] : OGGI[gruppo][n][0] + quanto; });
      return o;
    }
    // le pizze con un ingrediente vanno tutte a 8,50; crudo e speck 9,50; salmone 10
    var pizza = piu("pizza", 0.5, { "MARGHERITA": 6.5, "MARINARA": 5.5, "BIANCA": null, "ROSSA": null, "STRIA": null, "CRUDO": 9.5, "SPECK": 9.5, "SALMONE": 10,
      "ATOMICA": 10.5, "MAGISTRALE": 10.5, "5 STAGIONI": 10.5, "REGINA BUFALA": 9.5 });
    ("ACCIUGHE BUFALA CARCIOFI CIPOLLA COTTO DIAVOLA FUNGHI GORGONZOLA MELANZANE NOCI OLIVE PANCETTA PATATINE PEPERONI POMODORINI PORCINI RADICCHIO RUCOLA " +
      "SALSICCIA SPINACI STRACCHINO TONNO WURSTEL ZUCCHINE").split(" ").concat("CIME DI RAPA").forEach(function (n) { pizza[n] = 8.5; });
    return {
      pizza: pizza,
      calzone: { "CALZONE": null, "CALZONE FARCITO": null },
      mezzometro: { "0": 17.5, "1-2": 20.5, "3-4": 22.5, "5+": 24.5 },
      burger: { "BURGERREDOLO": 12, "CHICKEN BURGER": 11, "CLASSIC BURGER": 11.5, "DODI BURGER": 12.5, "VEGGIE BURGER": null },
      fritto: piu("fritto", 0.5),
      piadina: piu("piadina", 0.5, { "PIADINA": null, "LOLLO": 10 }),
      panino: piu("panino", 0.5, { "MENU PREZZO FISSO": 15 }),
      insalatona: piu("insalatona", 0.5, { "NORDICA": 9.5 }),
      bevanda: piu("bevanda", 0, { "ACQUA FRIZZANTE": 1.5, "ACQUA NATURALE": 1.5 }),
      menu: { "MENU COMBO": { piu: 2.5 }, "MENU COMPLETO BIBITA": { piu: 4 }, "MENU COMPLETO BIRRA": null },     // il burger più…
      aggiunte: { pizza: (function () {
        var o = {};
        Object.keys(OGGI.aggiunte.pizza).forEach(function (n) { o[n] = OGGI.aggiunte.pizza[n] === 0 ? 0 : 1; });
        o["CRUDO"] = o["SPECK"] = o["STRACCIATA DI BUFALA"] = 2; o["SALMONE"] = o["MORTADELLA"] = 2.5;
        o["BUFALA"] = null;                    // 1,00 sul pannello del 26/11, 2,00 nel documento: decide Dorjan
        return o;
      })(), burger: OGGI.aggiunte.burger },
      impasto: { "ALTA": 1, "TIRATA": 1.5, "BABY": -1 }
    };
  })();

  // Quello che manca o non è chiaro, da chiedere a Dorjan (lo legge anche dev/schermata.txt)
  var DA_CHIEDERE = [
    "Aggiunte su piadine, panini, insalatone e calzoni: valgono come sulla pizza (sui burger le ha dette Dorjan il 29/12/2026). Va bene?",
    "Aggiunte sulla pizza ancora senza prezzo: basilico, cheddar, salse. Le altre le ha dette Dorjan il 29/12/2026.",
    "Mezzo metro: conto gli ingredienti diversi, senza pomodoro, mozzarella e quelli gratis (aglio, panna, aceto, peperoncino, basilico). Con una Capricciosa sono 4. È così?",
    "In sala, su DISH, questi non hanno il +1: Regina Margherita, Mille Gusti, Vecchia Modena, Crocchette, piadina Caprese. E il tè al limone fa +1 mentre quello alla pesca +0,50. Li lascio così?",
    "Pizze gourmet della sala (Marinara, Sette consistenze, Via Emilia): non hanno né tasto né prezzo.",
    "Listino nuovo, mancano: calzone, calzone farcito, Bianca, Rossa, Stria, Veggie burger, piadina vuota, menù completo con birra. La bufala in aggiunta è 1,00 sul pannello e 2,00 nel documento.",
    "Listino nuovo in sala: +0,50 (detto il 26/11) o +1 (scritto nel documento)?"
  ];

  // ---------- mattoni ----------
  var D = { inUso: "oggi" };
  function lista() { return D.inUso === "nuovo" ? NUOVO : OGGI; }
  function cent(x) { return Math.round(x * 100); }
  function numero(x) { return typeof x === "number" && isFinite(x); }
  function daCoppia(v, modo) {                       // oggi: [asporto, sala]; nuovo: asporto, e la sala si calcola
    if (v === null || v === undefined) return null;
    if (numero(v)) return modo === "sala" ? v + SALA_NUOVO : v;
    return modo === "sala" ? v[1] : v[0];
  }
  var PESO = /^(DOPPI[AOEI]|POC[AO]|POCH[EI]|TANT[AOEI]) /, DOVE = / (A PARTE|FUORI COTTURA|IN COTTURA)$/;
  // «+ DOPPIA MOZZARELLA A PARTE» -> { segno: "+", ing: "MOZZARELLA", doppia: true }
  function leggiMod(t) {
    var m = /^([+\u2212-]) /.exec(t), nudo = t.replace(/^[+\u2212-] /, "");
    return { segno: m ? (m[1] === "+" ? "+" : "\u2212") : "", ing: nudo.replace(PESO, "").replace(DOVE, ""), doppia: /^DOPPI/.test(nudo) };
  }

  var RICETTE = null;
  function ricetta(n, cat) {
    if (!RICETTE) {
      RICETTE = { "pizza|PEPERONI": ["POMODORO", "MOZZARELLA", "PEPERONI"] };
      if (L) L.VOCI.forEach(function (v) { if (v.c && !v.soloIng) RICETTE[v.cat + "|" + v.n] = v.c; });
      ["BIANCA", "ROSSA", "STRIA"].forEach(function (x) { RICETTE["pizza|" + x] = RICETTE["pizza|" + x] || []; });     // solo base: niente ingredienti da contare
    }
    return RICETTE[cat + "|" + n] || null;
  }

  // sui burger valgono i prezzi dei burger e poi quelli della pizza; su piadine, panini e insalatone il contrario
  function aggiunta(ing, cat) {
    var a = lista().aggiunte, dove = cat === "burger" ? [a.burger, a.pizza] : cat === "piadina" || cat === "panino" || cat === "insalatona" ? [a.pizza, a.burger] : cat === "pizza" || cat === "mezzometro" || cat === "calzone" ? [a.pizza] : [];
    for (var k = 0; k < dove.length; k++) if (ing in dove[k]) return dove[k][ing];
    return null;
  }
  // «margherita con la salsiccia» si paga come una SALSICCIA (regola di Dorjan del 29/12/2026, in lingua.js)
  function vera(r) { return (L && L.partiDa && L.partiDa(r, true)) || r; }

  // Gli ingredienti che contano sul mezzo metro. null = c'è un gusto di cui non si sa la ricetta
  var BASE = { "POMODORO": 1, "MOZZARELLA": 1, "BASILICO": 1 };
  // Dorjan, 31/12/2026: «Viene contato ingrediente tutto quello che è un'aggiunta col prezzo, tutti i salumi, tutti i formaggi, non l'origano, non
  // l'aceto balsamico. Un mezzo metro margherita con l'origano rimane margherita». L'origano su DISH costa 0,50 ma qui non conta.
  var NON_CONTA = { "ORIGANO": 1, "ACETO BALSAMICO": 1, "AGLIO": 1, "PEPERONCINO": 1, "OLIO": 1, "SALE": 1, "PANNA": 1 };
  // le quattro versioni del mezzo metro, coi nomi di DISH: 1/2 MARGHERITA, 1/2 METRO 1-2, 1/2 METRO 3-4, 1/2 METRO 5+ (confermate da Dorjan il 31/12/2026:
  // «si giusto, ma 4 stagioni è considerato già un mezzo metro con 4 ingredienti»)
  var FASCE = [{ id: "0", nome: "Margherita", corto: "Margherita" }, { id: "1-2", nome: "1-2 ingredienti", corto: "1-2" }, { id: "3-4", nome: "3-4 ingredienti", corto: "3-4" }, { id: "5+", nome: "5 o pi\u00f9", corto: "5+" }];
  function fasciaPer(n) { return n === 0 ? "0" : n <= 2 ? "1-2" : n <= 4 ? "3-4" : "5+"; }
  // In che versione è un mezzo metro: quella scelta col tasto (riga.prezzi.fascia), se no quella che viene contando gli ingredienti.
  // -> { id, mano, conta, ignoto }: id null = non si sa ancora (mancano i gusti, o c'è un gusto senza ricetta)
  function fasciaDi(riga) {
    var mano = (riga.prezzi || {}).fascia, c = riga.gusti && riga.gusti.length ? contaIngredienti(riga.gusti) : { n: null, ignoto: "gusti" };
    if (mano && lista().mezzometro[mano]) return { id: mano, mano: true, conta: c.n, ignoto: "" };
    return { id: c.n === null ? null : fasciaPer(c.n), mano: false, conta: c.n, ignoto: c.ignoto };
  }
  function contaIngredienti(gusti) {
    var visti = {}, n = 0, ignoto = "";
    function metti(ing) { if (visti[ing]) return; visti[ing] = 1; if (BASE[ing] || NON_CONTA[ing] || OGGI.aggiunte.pizza[ing] === 0) return; n++; }
    (gusti || []).forEach(function (g) {
      var r = ricetta(g.n, "pizza"), via = {};
      (g.mod || []).forEach(function (t) { var m = leggiMod(t); if (m.segno === "\u2212") via[m.ing] = 1; });
      if (r) r.forEach(function (x) { if (!via[x]) metti(x); });
      else if (g.n) ignoto = g.n;
      (g.mod || []).forEach(function (t) { var m = leggiMod(t); if (m.segno === "+") { if (m.doppia) n++; else metti(m.ing); } });
    });
    return ignoto ? { n: null, ignoto: ignoto } : { n: n, ignoto: "" };
  }

  // Il prezzo di un prodotto da solo, senza aggiunte
  function base(riga, modo) {
    var P = lista();
    if (riga.cat === "mezzometro") {
      var f = fasciaDi(riga);
      if (!f.id) return { p: null, cosa: f.ignoto || "gusti" };
      return { p: daCoppia(P.mezzometro[f.id], modo), cosa: "" };
    }
    var g = P[riga.cat], v = g ? g[riga.n] : undefined;
    return { p: daCoppia(v, modo), cosa: riga.n };
  }

  // Aggiunte e impasto di un pezzo -> { p, manca: ["CHEDDAR"] }
  function extra(riga) {
    var p = 0, manca = [], mano = riga.prezzi || {}, paganti = 0;
    // «una volta che uno mette delle aggiunte non c'è un'implementazione ulteriore di prezzo. Il prezzo di mezzo metro rimane quello» (Dorjan, 31/12/2026)
    if (riga.cat === "mezzometro") return { p: 0, manca: [] };
    (riga.mod || []).forEach(function (t) {
      var m = leggiMod(t);
      if (m.segno !== "+" || riga.cat === "menu") return;
      var a = m.ing in mano && m.ing ? mano[m.ing] : aggiunta(m.ing, riga.cat);
      if (!numero(a)) manca.push(m.ing); else { p += a; if (a > 0) paganti++; }
    });
    (riga.note || []).forEach(function (t) { var a = lista().impasto[t]; if (numero(a) && (riga.cat === "pizza" || riga.cat === "mezzometro" || riga.cat === "calzone")) p += a; });
    // listino nuovo: il primo ingrediente sulla Margherita la porta a 8,50, dal secondo +1,00
    if (D.inUso === "nuovo" && riga.cat === "pizza" && riga.n === "MARGHERITA" && paganti) p += 1;
    return { p: p, manca: manca };
  }

  function prezzoRiga(riga, modo) {
    riga = vera(riga);
    var mano = riga.prezzi || {}, b = numero(mano[""]) ? { p: mano[""], cosa: "" } : base(riga, modo), e = extra(riga);
    if (riga.cat === "menu") return prezzoMenu(riga.n, burgerDi(riga), modo);
    if (b.p === null) return { prezzo: null, manca: true, cosa: [b.cosa].concat(e.manca) };
    if (e.manca.length) return { prezzo: null, manca: true, cosa: e.manca };
    return { prezzo: (cent(b.p) + cent(e.p)) / 100, manca: false, cosa: [] };
  }

  // ---------- i menù a prezzo fisso ----------
  // Stesse regole di voce/prova/cervello.js (Dorjan, 19/12/2026): burger + fritto va a menù anche se il cliente non lo dice; la bibita entra sempre,
  // la birra solo se così costa meno. Quali prodotti possono stare in un menù lo dice lingua.js (MENU_REGOLE).
  function regole() { return (L && L.MENU_REGOLE) || { burger: [], fritti: [], bibite: [], birre: [] }; }
  function ha(a, x) { return a.indexOf(x) >= 0; }
  function prezzoMenu(nome, burger, modo) {
    var v = lista().menu[nome], p = null;
    if (v && v.piu !== undefined) { p = daCoppia(lista().burger[burger], modo); if (p !== null) p += v.piu; }     // nuovo: il burger più…
    else p = daCoppia(v, modo);                                                                                     // oggi: uguale per tutti i burger
    return p === null ? { prezzo: null, manca: true, cosa: [nome] } : { prezzo: p, manca: false, cosa: [] };
  }
  function parti(riga) { return riga.mod && riga.mod[0] ? riga.mod[0].split(" + ") : []; }
  function burgerDi(riga) { return parti(riga)[0] || ""; }
  function solo(cat, n, modo) { var x = daCoppia((lista()[cat] || {})[n], modo); return x === null ? 0 : x; }

  // pezzi: [{ id, qta, n, cat, … }]. chiesti: ["", "completo", "bibita", "birra"] = i menù chiesti a voce («menù completo con birra»); "" = combo.
  // -> [{ nome, burger, fritto, bevanda, dubbio }], uno per menù; burger, fritto e bevanda sono l'id del pezzo e il suo nome
  function componiMenu(pezzi, chiesti, modo) {
    var R = regole(), M = lista().menu;
    chiesti = chiesti || [];
    var burger = [], burgerFuori = [], fritti = [], frittiFuori = [], bibite = [], birre = [];
    pezzi.forEach(function (r) {
      for (var q = 0; q < r.qta; q++) {
        if (r.cat === "burger") (ha(R.burger, r.n) || r.n === "BURGER" ? burger : burgerFuori).push(r);
        else if (r.cat === "fritto") (ha(R.fritti, r.n) || r.n === "FRITTO" ? fritti : frittiFuori).push(r);
        else if (r.cat === "bevanda") { if (ha(R.bibite, r.n)) bibite.push(r); else if (ha(R.birre, r.n) || r.n === "BIRRA") birre.push(r); }
      }
    });
    var quanti = Math.max(Math.min(burger.length, fritti.length), chiesti.length), k, menu = [];
    if (!quanti) return menu;
    if (fritti.length > quanti) {              // dentro vanno i fritti più cari, nell'ordine in cui sono stati detti
      fritti = fritti.map(function (r, i) { return { r: r, i: i }; }).sort(function (a, b) { return (solo("fritto", b.r.n, modo) - solo("fritto", a.r.n, modo)) || (a.i - b.i); })
        .slice(0, quanti).sort(function (a, b) { return a.i - b.i; }).map(function (x) { return x.r; });
    }
    function prezzoSolo(nome) { var v = M[nome]; return v === null || v === undefined ? null : v.piu !== undefined ? v.piu : daCoppia(v, modo); }
    var combo = prezzoSolo("MENU COMBO"), conBibita = prezzoSolo("MENU COMPLETO BIBITA"), conBirra = prezzoSolo("MENU COMPLETO BIRRA");
    function conviene(r) { return solo("bevanda", r.n, modo) - (conBibita - combo); }
    function convieneBirra(r) { return conBirra === null ? -1 : solo("bevanda", r.n, modo) - (conBirra - combo); }
    // nel menù entra la bevanda più cara: al cliente costa meno (a parità di prezzo, quella detta prima)
    function perPrezzo(l) { return l.map(function (r, i) { return { r: r, i: i }; }).sort(function (a, b) { return (solo("bevanda", b.r.n, modo) - solo("bevanda", a.r.n, modo)) || (a.i - b.i); }).map(function (x) { return x.r; }); }
    bibite = perPrezzo(bibite); birre = perPrezzo(birre);
    for (k = 0; k < quanti; k++) {
      var m = { tipo: k < chiesti.length ? chiesti[k] : "", burger: null, fritto: null, bevanda: null, birra: false, dubbi: [] };
      m.burger = burger.shift() || null;
      if (!m.burger) { m.burger = burgerFuori.shift() || null; m.dubbi.push(m.burger ? m.burger.n.toLowerCase() + " non è nei menù" : "quale burger?"); }
      m.fritto = fritti.shift() || null;
      if (!m.fritto) { m.fritto = frittiFuori.shift() || null; m.dubbi.push(m.fritto ? m.fritto.n.toLowerCase() + " non è nei menù" : "quale fritto?"); }
      menu.push(m);
    }
    menu.forEach(function (m) {
      if (m.tipo === "birra") { m.bevanda = birre.shift() || null; m.birra = true; if (!m.bevanda) m.dubbi.push("quale birra?"); }
      else if (m.tipo === "bibita") { m.bevanda = bibite.shift() || null; if (!m.bevanda) m.dubbi.push("quale bibita?"); }
      else if (m.tipo === "completo") {
        if (bibite.length) m.bevanda = bibite.shift();
        else if (birre.length) { m.bevanda = birre.shift(); m.birra = true; }
        else m.dubbi.push("con bibita o con birra?");
      }
    });
    menu.forEach(function (m) {
      if (m.bevanda || m.tipo) return;
      var gb = bibite.length ? conviene(bibite[0]) : -1, gr = birre.length ? convieneBirra(birre[0]) : -1;
      if (gb <= 0 && gr <= 0) return;
      if (gr > gb) { m.bevanda = birre.shift(); m.birra = true; } else m.bevanda = bibite.shift();
    });
    menu.forEach(function (m) {
      m.nome = m.bevanda ? (m.birra ? "MENU COMPLETO BIRRA" : "MENU COMPLETO BIBITA") : m.tipo === "birra" ? "MENU COMPLETO BIRRA" : m.tipo === "bibita" ? "MENU COMPLETO BIBITA" :
        m.tipo === "completo" ? "MENU COMPLETO" : "MENU COMBO";
      var p = m.burger || m.fritto ? [m.burger ? m.burger.n : "?", m.fritto ? m.fritto.n : "?"] : [];
      if (m.bevanda) p.push(m.bevanda.n); else if (m.nome !== "MENU COMBO" && p.length) p.push("?");
      m.parti = p; m.dubbio = p.length ? m.dubbi.join(", ") : "con che burger e che fritto?";
    });
    return menu;
  }

  // ---------- dai prodotti alle righe finali ----------
  function copiaRiga(r) {
    var o = {};
    Object.keys(r).forEach(function (k) { o[k] = r[k]; });
    o.mod = (r.mod || []).slice(); o.note = (r.note || []).slice();
    return o;
  }
  // Le righe finali hanno la forma del cervello: burger e fritto restano (li stampa la cucina) ma dentro un menù costano zero più le aggiunte, la bevanda del
  // menù non ha una riga sua, il prezzo sta sulla riga del menù. Se di due burger solo uno è a menù la riga si divide, così ogni riga ha un prezzo solo.
  function daPezzi(pezzi, chiesti, modo) {
    var menu = componiMenu(pezzi, chiesti, modo), dentro = {}, righe = [], manca = [], totale = 0, per = {};
    menu.forEach(function (m) { [m.burger, m.fritto, m.bevanda].forEach(function (x) { if (x) dentro[x.id] = (dentro[x.id] || 0) + 1; }); });
    function aggiungi(r, prezzo, cosa, menuRiga) {
      r.prezzo = prezzo;
      if (prezzo === null) manca.push({ id: r.id, n: r.n, cosa: cosa }); else totale += r.qta * cent(prezzo);
      if (menuRiga) r.nelMenu = true; else delete r.nelMenu;
      righe.push(r);
    }
    pezzi.forEach(function (r) {
      if (!(r.qta > 0)) return;
      var nMenu = Math.min(dentro[r.id] || 0, r.qta), fuori = r.qta - nMenu, p = prezzoRiga(r, modo), e = extra(vera(r)), x;
      per[r.id] = { menu: nMenu, fuori: fuori, prezzo: p.prezzo, cosa: p.cosa, extra: e.manca.length ? null : e.p };
      if (r.cat === "bevanda") { if (fuori) { x = copiaRiga(r); x.qta = fuori; aggiungi(x, p.prezzo, p.cosa); } return; }
      if (nMenu) { x = copiaRiga(r); x.qta = nMenu; aggiungi(x, e.manca.length ? null : e.p, e.manca, true); }
      if (fuori) { x = copiaRiga(r); x.qta = fuori; if (nMenu) x.id = r.id + "b"; aggiungi(x, p.prezzo, p.cosa); }
    });
    var perChiave = {}, n = 0;
    menu.forEach(function (m) {
      var k = m.nome + "|" + m.parti.join("+") + "|" + m.dubbio;
      if (perChiave[k]) { perChiave[k].qta++; return; }
      perChiave[k] = { id: "menu" + (++n), qta: 1, n: m.nome, cat: "menu", reparto: "conto", mod: [m.parti.join(" + ")], note: [], gusti: null, dubbio: m.dubbio, aMano: false };
      if (!m.parti.length) perChiave[k].mod = [];               // «due menù combo» e ancora niente burger né fritto: resta la domanda
    });
    Object.keys(perChiave).forEach(function (k) {
      var r = perChiave[k], p = r.mod.length ? prezzoMenu(r.n, burgerDi(r), modo) : { prezzo: null, cosa: ["menù da completare"] };
      aggiungi(r, p.prezzo, p.cosa);
    });
    return { righe: righe, totale: totale / 100, manca: manca, menu: menu, per: per };
  }

  // Dalle righe finali (o da quelle del cervello) ai singoli prodotti: i menù spariscono, la loro bevanda torna una riga, le righe divise si riuniscono.
  // chiesti = i menù che da soli non verrebbero fuori: chiesti a voce («menù completo con birra») o rimasti a metà («menù con il dodi burger…» e niente fritto)
  var TIPO = { "MENU COMPLETO BIRRA": "birra", "MENU COMPLETO BIBITA": "bibita", "MENU COMPLETO": "completo", "MENU COMBO": "" };
  function pezziDa(righe, modo) {
    var pezzi = [], tipi = [], bere = {}, perId = {}, aMeta = false;
    (righe || []).forEach(function (r) {
      if (r.cat === "menu") {
        var p = parti(r), beve = p.length === 1 ? p[0] : p[2];                  // una parte sola: si sa solo la bevanda
        for (var q = 0; q < r.qta; q++) tipi.push(TIPO[r.n] || "");
        if (p.length < 2 || ha(p, "?")) aMeta = true;
        if (beve && beve !== "?") {
          if (bere[beve]) bere[beve].qta += r.qta;
          else bere[beve] = { id: null, qta: r.qta, n: beve, cat: "bevanda", reparto: "conto", mod: [], note: [], gusti: null, dubbio: "", aMano: false };
        }
        return;
      }
      var x = copiaRiga(r), padre = r.id && /b$/.test(r.id) ? perId[r.id.slice(0, -1)] : null;
      delete x.nelMenu;
      if (padre && padre.n === r.n) { padre.qta += r.qta; return; }
      pezzi.push(x); if (r.id) perId[r.id] = x;
    });
    Object.keys(bere).forEach(function (n) {
      var gia = pezzi.filter(function (x) { return x.cat === "bevanda" && x.n === n; })[0];
      if (gia) gia.qta += bere[n].qta; else pezzi.push(bere[n]);
    });
    pezzi.forEach(function (x, i) { if (!x.id) x.id = "p" + i; });
    var soli = componiMenu(pezzi, [], modo).map(function (m) { return TIPO[m.nome]; }), chiesti = [];
    tipi.forEach(function (t) { var i = soli.indexOf(t); if (i >= 0) soli.splice(i, 1); else chiesti.push(t); });
    if (chiesti.length || aMeta) while (chiesti.length < tipi.length) chiesti.push("");
    return { pezzi: pezzi, chiesti: chiesti };
  }

  function conto(ordine) {
    var s = pezziDa(ordine.righe, ordine.modo), r = daPezzi(s.pezzi, s.chiesti, ordine.modo);
    return { righe: r.righe, totale: r.totale, manca: r.manca };
  }

  // ---------- i tasti ----------
  // Gruppi, nomi e ordine alfabetico come nell'anteprima del palmare del 3/11/2026. I menù non hanno un tasto: burger + fritto lo diventano da soli.
  var REPARTO_DI = { "MENU PREZZO FISSO": "cucina" };                                  // come su DISH; gli altri panini escono in pizzeria
  function voci(cat, nomi) { return nomi.map(function (n) { return { n: n, cat: cat, reparto: REPARTO_DI[n] || REPARTO[cat] }; }); }
  var REPARTO = { pizza: "pizzeria", calzone: "pizzeria", mezzometro: "pizzeria", panino: "pizzeria", burger: "cucina", fritto: "cucina", piadina: "cucina", insalatona: "cucina", bevanda: "conto" };
  var CLASSICHE = ["ACCIUGHE", "BIANCA", "BUFALA", "CARCIOFI", "CIME DI RAPA", "CIPOLLA", "COTTO", "CRUDO", "DIAVOLA", "FUNGHI", "GORGONZOLA", "MARGHERITA", "MARINARA", "MELANZANE", "NOCI", "OLIVE",
    "PANCETTA", "PATATINE", "PEPERONI", "POMODORINI", "PORCINI", "RADICCHIO", "ROSSA", "RUCOLA", "SALMONE", "SALSICCIA", "SPECK", "SPINACI", "STRACCHINO", "STRIA", "TONNO", "WURSTEL", "ZUCCHINE"];
  var SPECIALI = Object.keys(OGGI.pizza).filter(function (n) { return CLASSICHE.indexOf(n) < 0; });
  // Le pizze bianche (senza pomodoro), chieste come gruppo a parte da Dorjan il 31/12/2026. Su DISH non hanno una cartella: l'elenco viene dalle ricette
  // ed è da confermare con lui. Stanno solo qui, non anche fra classiche e speciali: un prodotto ha un tasto solo.
  var BIANCHE = ["BIANCA", "BOSCAIOLA", "GUSTOSA", "RUSTICA", "STRIA", "VECCHIA MODENA"];
  function senzaBianche(nomi) { return nomi.filter(function (n) { return BIANCHE.indexOf(n) < 0; }); }
  // Ogni gruppo ha il suo colore (schermata.css, «g-» più l'id). I mezzi metri hanno un tasto per versione, come su DISH.
  var TASTI = [
    { id: "classiche", nome: "Classiche", voci: voci("pizza", senzaBianche(CLASSICHE)) },
    { id: "bianche", nome: "Bianche", voci: voci("pizza", BIANCHE) },
    // i calzoni stanno con le speciali: «i calzoni mettili nei speciali e tirali via dai mezzi metri, perché non c'entrano niente» (Dorjan, 31/12/2026, sera)
    { id: "speciali", nome: "Speciali", voci: voci("pizza", senzaBianche(SPECIALI)).concat(voci("calzone", ["CALZONE", "CALZONE FARCITO"])) },
    { id: "mezzi", nome: "\u00bd metro", voci: FASCE.map(function (f) { return { n: "1/2 METRO", cat: "mezzometro", reparto: REPARTO.mezzometro, fascia: f.id }; }) },
    { id: "burger", nome: "Burger", voci: voci("burger", Object.keys(OGGI.burger)) },
    { id: "fritti", nome: "Fritti", voci: voci("fritto", Object.keys(OGGI.fritto)) },
    { id: "piadine", nome: "Piadine", voci: voci("piadina", Object.keys(OGGI.piadina)) },
    { id: "panini", nome: "Panini", voci: voci("panino", Object.keys(OGGI.panino)) },
    { id: "insalate", nome: "Insalate", voci: voci("insalatona", Object.keys(OGGI.insalatona)) },
    { id: "bere", nome: "Bere", voci: voci("bevanda", Object.keys(OGGI.bevanda)) }
  ];
  // in che gruppo sta un prodotto: serve per il colore della riga e per riaprire il gruppo giusto
  function gruppoDi(n, cat) {
    for (var i = 0; i < TASTI.length; i++) if (TASTI[i].voci.some(function (v) { return v.n === n && v.cat === cat; })) return TASTI[i].id;
    return cat === "pizza" || cat === "calzone" ? "speciali" : cat === "mezzometro" ? "mezzi" : cat === "burger" || cat === "menu" ? "burger" : cat === "fritto" ? "fritti" : cat === "piadina" ? "piadine" : cat === "panino" ? "panini" : cat === "insalatona" ? "insalate" : cat === "bevanda" ? "bere" : "";
  }
  function pizze() { return TASTI.reduce(function (a, g) { return a.concat(g.voci.filter(function (v) { return v.cat === "pizza"; })); }, []).sort(function (a, b) { return a.n < b.n ? -1 : a.n > b.n ? 1 : 0; }); }
  // Che cosa si può aggiungere, per reparto: gli elenchi dell'anteprima palmare, in testa quello che si aggiunge di più (report DISH gennaio-ottobre 2026)
  var AGGIUNGIBILI = {
    pizza: ["PATATINE", "FUNGHI", "CIPOLLA", "ZOLA", "RUCOLA", "SALSICCIA", "GRANA SCAGLIE", "POMODORINI", "MOZZARELLA", "OLIVE", "COTTO", "SALAME PICCANTE", "WURSTEL", "BUFALA", "STRACCHINO", "PORCINI",
      "CRUDO", "PEPERONI", "CARCIOFI", "CIME DI RAPA", "CAPPERI", "ACCIUGHE", "ORIGANO", "PANCETTA", "SPINACI", "GRANA", "NOCI", "RADICCHIO", "POMODORO", "TONNO", "AGLIO", "VERDURE GRIGLIATE", "SPECK",
      "PROVOLA", "MELANZANE", "ZUCCHINE", "UOVA", "PANNA", "PEPERONCINO", "ACETO BALSAMICO", "FRIARIELLI", "BASILICO", "SALMONE", "FONTINA"],
    burger: ["SVIZZERA", "CHEDDAR", "CHEDDAR BIANCO", "PANCETTA ROSOLATA", "INSALATA", "POMODORO CUORE DI BUE", "CIPOLLA CARAMELLATA", "CIPOLLA SOTTO ACETO", "COTOLETTA", "SALSA", "KETCHUP", "MAIONESE", "PATATINE"],
    piadina: ["BUFALA", "CIPOLLA", "COTTO", "CRUDO", "FONTINA", "FUNGHI", "INSALATA", "KETCHUP", "MAIONESE", "MELANZANE", "MOZZARELLA", "NOCI", "NUTELLA", "ORIGANO", "PANCETTA", "PATATINE", "PEPERONI", "PHILADELPHIA",
      "POMODORI SECCHI", "POMODORINI", "POMODORO CUORE DI BUE", "PROVOLA", "RUCOLA", "SALSA", "SALSICCIA", "STRACCHINO", "ZUCCHINE", "ACETO BALSAMICO"],
    panino: ["CIPOLLA", "MOZZARELLA", "FONTINA", "FUNGHI", "MELANZANE", "PANCETTA", "PATATINE", "PEPERONCINO", "POMODORO", "SALAME PICCANTE", "SALSICCIA", "GRANA SCAGLIE", "SPECK", "WURSTEL", "ZOLA", "KETCHUP", "MAIONESE"],
    insalatona: ["BUFALA", "CROSTINI", "INSALATA", "OLIVE", "PANCETTA", "POMODORI SECCHI", "POMODORINI", "RUCOLA", "SALMONE", "GRANA SCAGLIE", "TONNO", "MOZZARELLA"]
  };
  AGGIUNGIBILI.mezzometro = AGGIUNGIBILI.calzone = AGGIUNGIBILI.pizza;
  // Le aggiunte più battute sulle pizze: la schermata le mette in una riga sola, la prima, e sotto tutte le altre dalla A alla Z
  // (Dorjan, 01/01/2027: «le aggiunte non sono in ordine alfabetico… tieni solo una riga sopra con i 5 prodotti più usati», e dopo aver visto i numeri:
  // «mettili tutti e 8 come primi, anzi fai 7, tira via i pomodorini, mettili nella prima riga, e il resto… in ordine alfabetico»).
  // L'ordine è quello delle volte che sono state battute su DISH in tutto il 2026 (report fatturato per articolo, letto il 01/01/2027); ottavi i pomodorini,
  // che Dorjan ha tolto. I numeri stanno nel cantiere (dev/giro5-01-01.txt), non qui.
  var PIU_USATE = { pizza: ["PATATINE", "FUNGHI", "CIPOLLA", "ZOLA", "RUCOLA", "SALSICCIA", "GRANA SCAGLIE"] };
  PIU_USATE.mezzometro = PIU_USATE.calzone = PIU_USATE.pizza;
  var COTTURE = {
    pizza: ["TIRATA", "ALTA", "BEN COTTA", "POCO COTTA", "SOTTILE", "TAGLIATA", "BABY"],
    burger: ["BEN COTTO", "COTTURA MEDIA", "AL SANGUE", "POCO COTTO"]
  };
  COTTURE.mezzometro = COTTURE.calzone = COTTURE.pizza;

  D.versione = VERSIONE;
  D.prezzoRiga = prezzoRiga; D.conto = conto; D.daPezzi = daPezzi; D.pezziDa = pezziDa; D.componiMenu = componiMenu;
  D.aggiunta = aggiunta; D.ricetta = ricetta; D.leggiMod = leggiMod; D.contaIngredienti = contaIngredienti;
  D.fasce = FASCE; D.fasciaDi = fasciaDi; D.fasciaPer = fasciaPer; D.gruppoDi = gruppoDi; D.pizze = pizze; D.bianche = BIANCHE;
  D.prezzoFascia = function (id, modo) { return daCoppia(lista().mezzometro[id], modo); };
  D.prezzoTasto = function (n, cat, modo) { return cat === "mezzometro" ? daCoppia(lista().mezzometro["0"], modo) : daCoppia((lista()[cat] || {})[n], modo); };
  D.prezzoMenu = function (nome, burger, modo) { return prezzoMenu(nome, burger, modo).prezzo; };
  D.tasti = TASTI; D.aggiungibili = AGGIUNGIBILI; D.piuUsate = PIU_USATE; D.cotture = COTTURE; D.reparto = REPARTO;
  D.daChiedere = DA_CHIEDERE; D._listini = { oggi: OGGI, nuovo: NUOVO };
  root.DodiListino = D;
  if (typeof module !== "undefined" && module.exports) module.exports = D;
})(typeof self !== "undefined" ? self : this);
