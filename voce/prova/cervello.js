/* Dodi voce — il cervello dell'agente della cassa.
   Riceve le parole sentite dall'orecchio (tutte minuscole, senza punteggiatura; «|» = pausa) e scrive la comanda
   come la vuole Dodi: divisa in PIZZERIA e CUCINA, nomi come su DISH, aggiunte con «+», tolte con «−»,
   ora di ritiro e nome. Conosce solo quello che c'è in lingua.js. Funzioni pure: le usano la pagina e le prove.
   Sa di che cosa è fatto ogni prodotto (le ricette in lingua.js): così capisce «senza prosciutto» (cotto o crudo?),
   «dodi no carne ma con cotoletta», «al posto del cotto il salamino», «solo carne», «poca mozzarella», e mette un (?)
   quando si toglie una cosa che nel prodotto non c'è o si aggiunge una cosa che c'è già. */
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
    L.VOCI.forEach(function (v) { v.forme.forEach(function (f) { metti(f.t, { v: v, plurale: f.plurale, sentita: !!f.sentita }); }); });
    L.COTTURE.forEach(function (c) { c.d.forEach(function (f) { metti(f, { cottura: c.n, cot: c }); }); });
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

  // ---------- le ricette ----------
  // di che cosa è fatto ogni prodotto: "pizza|CAPRICCIOSA" -> ["POMODORO", "MOZZARELLA", "COTTO", …]
  var RICETTE = null;
  function ricette() {
    if (RICETTE) return RICETTE;
    RICETTE = {};
    L.VOCI.forEach(function (v) { if (v.c && !v.soloIng) RICETTE[v.cat + "|" + v.n] = v.c; });
    return RICETTE;
  }
  var GENERICHE = {};
  Object.keys(L.GENERICHE || {}).forEach(function (k) { GENERICHE[L.chiave(k)] = L.GENERICHE[k]; });
  var PER_CAT = L.PER_CATEGORIA || {}, AMBIGUE = L.AMBIGUE || {};
  var GRUPPI = {};
  Object.keys(L.GRUPPI || {}).forEach(function (k) { GRUPPI[L.chiave(k)] = L.GRUPPI[k]; });
  // nomi che non sono un ingrediente vero: se restano scritti così, va chiesto quale
  var NOMI_GENERICI = { "CARNE": true, "FORMAGGIO": true, "VERDURE": true, "SALUMI": true };
  // POCA MOZZARELLA, POCO POMODORO, POCHI FUNGHI, POCHE OLIVE
  var ACCORDO = {
    doppia: { f: "DOPPIA", m: "DOPPIO", fp: "DOPPIE", mp: "DOPPI" },
    tanta: { f: "TANTA", m: "TANTO", fp: "TANTE", mp: "TANTI" },
    poca: { f: "POCA", m: "POCO", fp: "POCHE", mp: "POCHI" }
  };
  // dove va un ingrediente: «a parte», «fuori cottura», «a crudo», «in cottura»
  var DOVE = [];
  (L.DOVE || []).forEach(function (d) { d.d.forEach(function (f) { DOVE.push({ tok: L.chiave(f).split(" "), n: d.n }); }); });
  DOVE.sort(function (a, b) { return b.tok.length - a.tok.length; });
  function leggiDove(tok, i) {
    for (var k = 0; k < DOVE.length; k++) {
      var d = DOVE[k], ok = true;
      for (var j = 0; j < d.tok.length; j++) if (tok[i + j] !== d.tok[j]) { ok = false; break; }
      if (ok) return { len: d.tok.length, n: d.n };
    }
    return null;
  }
  // righe di modifica: a quale ingrediente si riferisce «+ DOPPIA MOZZARELLA», «POCO POMODORO», «+ RUCOLA A PARTE»
  var RIGA_QTA = /^(DOPPI[AOEI]|POC[AO]|POCH[EI]|TANT[AOEI]) /, RIGA_DOVE = / (A PARTE|FUORI COTTURA|IN COTTURA)$/;
  function ingredienteDellaRiga(t) { return t.replace(/^[+\u2212] /, "").replace(RIGA_QTA, "").replace(RIGA_DOVE, ""); }
  // cotture che non possono stare insieme: vale l'ultima detta
  var ESCLUSIVE = [["BEN COTTA", "POCO COTTA"], ["BEN COTTO", "POCO COTTO", "AL SANGUE", "COTTURA MEDIA"]];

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
    "diviso divisa dividi gusti gusto facciamo facciamole facciamone facciamoli lasciala lascialo stare cambio lui lei stessa stesso abbiamo aggiungo vuole quale sera farcito").split(" ").forEach(function (w) { RIEMPI[w] = true; });
  (L.CONTORNO_2 || []).forEach(function (c) { L.chiave(c).split(" ").forEach(function (w) { RIEMPI[w] = true; }); });
  ("ma vorrei sopra dentro su tutto tutta quella quello quelle quelli cosi com' e' gia bella bello bene meglio davvero mi raccomando " +
    "attenzione magari tipo cioe praticamente diciamo insomma comunque eh ehm me te ce lo " +
    "ah oh beh ho avevo detto sbagliato sbagliata cambiato idea sole sola mio mia miei mie marito moglie figlio figlia bambina noi quante quanti faccio qualcosa vuoi ti metto manca annulla seconda chiudete fino riesco mettine fanne fammene falla bere dire avrei bisogno guardi senta aspetti orario bimbi bimbe").split(" ").forEach(function (w) { RIEMPI[w] = true; });
  var ALLERGIA = insieme("allergia allergie allergico allergica celiaco celiaca intollerante intolleranza glutine lattosio");
  var DOPPIO = insieme("doppia doppio doppi doppie");
  var TANTO = insieme("tanta tanto tanti tante molta molto molti molte abbondante abbondanti");
  var POCO = insieme("poca poco pochi poche pochissima pochissimo");
  var TROPPO = insieme("troppa troppo troppi troppe");
  var SOLO = insieme("solo soltanto solamente");
  var TOGLI = insieme("togli toglimi togliere togliamo leva levami");
  var METTI = insieme("metti mettici mettimi mettere metterci aggiungi aggiungimi mettiamo mettiamoci metta mettete mettono");
  var PREP_DI = insieme("di del dello della dell' dei degli delle");
  // fra «non» e l'ingrediente: «non voglio la cipolla», «non mi metti la cipolla», «non ci va la cipolla»
  var DOPO_NON = insieme("voglio vorrei volevo mi ci metti mettere metterci mettermi mettete metta va vanno deve devono essere esserci sia siano " +
    "la il lo le i gli l' troppa troppo troppi troppe tanta tanto tanti tante");
  var NEGA_DOPO = insieme("toglila toglilo toglili toglile");
  var TOGLI_DOPO = insieme("togli toglie togliamo levi leva cambi cambia sostituisci");
  var UNO = insieme("un uno una");
  var SOLO_IMPASTO = insieme("BABY ALTA SOTTILE TIRATA");
  // la cassiera che ripete: parole che aggiungono («e una margherita», «un'altra»), che confermano, e dove finisce una riga detta
  var AGGIUNGE = insieme("e ed poi dopo anche inoltre ancora piu pure aggiungi aggiunge aggiunga aggiungiamo aggiungete aggiungere aggiungimi aggiungici");
  var APRE_RIEPILOGO = insieme("allora quindi dunque perfetto ok okay bene ecco ripeto ricapitolo ricapitolando ricapitoliamo riepilogo cioe");
  var ALTRA = insieme("altra altro altre altri");
  // il cliente ci ripensa: «anzi», «no scusa»… e quello che si può dire prima del numero nuovo («anzi facciamo tre», «le margherite fammene tre»)
  var RIPENSA = insieme("anzi no scusa scusi scusate");
  var FAMMENE = insieme("facciamo facciamole facciamoli facciamone fai fa fate falle falli fanne fammele fammeli fammene fammi faccia faccio metti metta mettile mettili mettine mettimene mettimi " +
    "sono siano diventano diventa voglio vorrei vogliamo prendo prendiamo dammi dammene in tutto ne me mi ce le li ci che erano era aspetta aspetti meglio piuttosto allora solo soltanto");
  // «facciamone tre», «mettine tre»: dopo, il numero da solo vale per l'ultima cosa detta
  var FARNE = insieme("facciamo facciamone fanne fammene mettine mettimene mettiamone dammene fai fate faccia metta metti");
  var CAMBIA = insieme("cambio cambiamo cambi cambia cambiala cambialo cambiamela cambiamelo cambiami cambiarla cambiarlo sostituisci sostituisco sostituiamo sostituiscila diventa scambiala");
  // piadine e panini che si chiamano come quello che c'è dentro: «una piadina crudo e rucola» è una sola
  var PIADINA_ING = insieme("CRUDO COTTO SPECK SALSICCIA TONNO MORTADELLA PIADINA PANINO");
  var NORMALE = insieme("normale normali classica classico semplice");
  var UGUALE = insieme("uguale uguali identica identico identiche identici");
  var MASCHI = insieme("funghi wurstel crudo cotto tonno speck carciofi peperoni porcini pomodorini salmone stracchino gorgonzola radicchio spinaci prosciutto carciofi friarielli");
  var CATEGORIA = insieme("pizza pizze piadina piadine panino panini insalatona insalatone birra birre acqua acque porzione porzioni bibita bibite");
  var LASCIA = insieme("lasciala lascialo lasciale lasciali lascia lasciamo");
  var SEGNA_LEI = insieme("aggiungo segno scrivo metto confermo aggiunta aggiunto aggiunte segnata segnate segnato messa messe");
  var RILEGGE = insieme("aggiungo segno scrivo metto abbiamo ho hai avete segnato segnate segnata scritto preso sarebbero sarebbe faccio facciamo ripasso rileggo leggo confermo ti vi le tutto ordine l'");
  // quello che il rumore e le chiacchiere inventano più spesso
  // le parole che accompagnano un ordine, e quelle con cui uno ordina davvero: servono a capire quando un prodotto nominato è solo una chiacchiera
  var DI_PASSAGGIO = /^(e|ed|o|un|una|uno|il|la|lo|le|i|gli|l'|di|del|della|dei|delle|con|col|coi|senza|per|a|al|alla|alle|in|da|su|che|mi|me|ci|ti|te|tu|io|lui|lei|noi|voi|loro|quindi|pero|invece|ecco|eh|ah|oh|beh|dai|guarda|senti|scusa|scusi|pizza|pizze|normale|normali|classica|classico|sempre|tutto|tutti|tutte|solo|piu|meno|tanto|poco|bella|bello|ben|bene|se|puoi|puo|possibile|menu|completo|completa|combo|burger|panino|panini|piadina|piadine|insalatona|bibita|bibite|birra|birre|porzione|porzioni|fritto|fritti|fritta|fritte|mezzo|mezza|metro|metri|mezzi|lattina|lattine|bottiglia|bottiglie|litro|piccola|piccole|media|medie|grande|grandi|\|)$/;
  var ORDINA_LUI = /^(vorrei|voglio|volevo|vorremmo|volevamo|vuole|vogliono|prendo|prendiamo|prenderei|prendero|prende|facciamo|faccio|fammi|fai|fa|mettimi|metti|mettiamo|mettici|metta|aggiungi|aggiungimi|aggiungiamo|aggiunge|aggiungere|dammi|dacci|portami|ordino|ordinare|ordina|ordiniamo|serve|servono|servirebbe|segna|segnami|scrivi|scrivimi|altra|altro|altre|altri|mangia|bere|mia|mio|sua|suo|figli[aoe]?|moglie|marito|compagn[ao]|bambin[aoi]|bimb[aoi]|piccol[ao]|nonn[aoi]|papa|mamma|fratello|sorella|cugin[aoi]|zi[ao]|amic[ao]|ragazz[aoi]|signor[aei]?|persona|persone|ognuno|testa)$/;
  var SOSPETTI = { NOCI: 1, BOCK: 1, BUD: 1, SPINACI: 1, STRIA: 1, SPECK: 1, SPRITE: 1, TONI: 1, SALMONE: 1, MORETTI: 1, FANTA: 1, "COCA COLA": 1 };
  var CONFERMA = insieme("si ok okay bene benissimo perfetto certo esatto giusto accordo");
  var FERMA = insieme("si ok okay bene benissimo perfetto certo esatto giusto accordo va no anzi poi allora quindi dunque ecco grazie basta " +
    "per alle verso tra fra entro che nome ricapitolo ricapitolando ricapitoliamo ripeto riepilogo cancella elimina buonasera arrivederci ciao");
  // «la quattro stagioni bianca», «il dodi burger senza cipolla»: l'articolo davanti a una voce già in comanda la richiama
  var RICHIAMA = insieme("la le il lo i gli alla alle al allo ai agli sulla sulle sul sullo sui nella nelle nel nei dalla dalle dal dallo dai quella quelle quello quelli");
  // parole di chi ordina, mai di chi rilegge: «mettimi due margherite», «vorrei una coca»
  var CHIEDE_LUI = insieme("mettimi mettici dammi fammi vorrei volevo vorremmo voglio vogliamo prendo prendiamo prenderei facciamo vuole");
  // cose dette in generale, che richiamano una riga precisa: «togli l'acqua», «la piadina no», «il burger no»
  var IN_GENERALE = { acqua: ["ACQUA", "ACQUA NATURALE", "ACQUA FRIZZANTE"], acque: ["ACQUA", "ACQUA NATURALE", "ACQUA FRIZZANTE"], the: ["THE FREDDO", "THE FREDDO LIMONE", "THE FREDDO PESCA"], te: ["THE FREDDO", "THE FREDDO LIMONE", "THE FREDDO PESCA"],
    coca: ["COCA COLA", "COCA ZERO", "COCA COLA BOTTIGLIA"], coche: ["COCA COLA", "COCA ZERO", "COCA COLA BOTTIGLIA"], piadina: "piadina", piadine: "piadina", panino: "panino", panini: "panino", burger: "burger", hamburger: "burger", insalatona: "insalatona", insalatone: "insalatona",
    patatine: ["PATATE FRITTE"], patate: ["PATATE FRITTE"] };
  // «per mio marito», «io…», «lui…», «per i bambini», «il secondo ordine»: chi parla ordina per un'altra persona, non sta ripetendo
  var PERSONA = /(?:^| )((?:per |a )(?:me|lui|lei|loro|noi)|(?:(?:il|la|i|le|gli) )?(?:mi[oae]|miei|mie|su[oa]|tu[oa]|suoi|sue)(?: [a-z']+)?|(?:il|la|i|le) (?:bambin[oaie]|bimb[oaie]|ragazz[oaie]|figli[oae]?|nonn[oaie]|marito|moglie|mamma|papa|piccol[oaie]|signor[ea]|suocer[oa])|io|lui|lei|un altro ordine|l' altro ordine|altro ordine|(?:il )?(?:primo|secondo|terzo)(?: ordine)?)(?= |$)/;
  var UNA_SOLA = insieme("la il lo alla al allo sulla sul sullo nella nel quella quello");
  var FRA_VOCE_E_MODIFICA = insieme("poi pero ma invece la le lo li l' voglio vorrei volevo me mi fai fa fate fammi fammela falla fatela fatemela e " +
    "deve devono essere per favore proprio tutta tutte tutto |");

  // ---------- ora di ritiro ----------
  var MINUTI = { mezza: 30, mezzo: 30, quarto: 15, cinque: 5, dieci: 10, quindici: 15, venti: 20, venticinque: 25, trenta: 30,
    trentacinque: 35, quaranta: 40, quarantacinque: 45, cinquanta: 50, cinquantacinque: 55 };
  var ORE_PAROLA = { una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12,
    tredici: 13, quattordici: 14, diciotto: 18, diciannove: 19, venti: 20, ventuno: 21, ventidue: 22, ventitre: 23, mezzogiorno: 12 };
  function due(n) { return (n < 10 ? "0" : "") + n; }

  // minuti dopo l'ora: "e mezza", "e un quarto", "e tre quarti", "e venti", "meno un quarto", "meno dieci", "trenta"
  function finisceLi(tok, k) {
    if (tok[k] === "|") k++;
    var w = tok[k];
    return w === undefined || w === "nome" || w === "grazie" || w === "ciao" || w === "arrivederci" || ((w === "a" || w === "che" || w === "anche") && tok[k + 1] === "nome") || (w === "a" && (tok[k + 1] === "che" || tok[k + 1] === "posto" || tok[k + 1] === "dopo")) ||
      w === "ok" || w === "perfetto" || (w === "va" && (tok[k + 1] === "bene" || tok[k + 1] === "benissimo"));
  }
  // lì comincia un prodotto (anche dopo «pizze» o «porzioni di»): il numero prima è una quantità
  function prodottoLi(tok, k) {
    return tok[k] === "pizze" || tok[k] === "pizza" || tok[k] === "porzioni" || tok[k] === "mezzi" || tok[k] === "piadine" || tok[k] === "panini" || tok[k] === "menu" || trova(tok, k).some(function (x) { return x.v; });
  }
  function leggiMinuti(tok, j, ora) {
    var w = tok[j];
    if (w === "e") {
      if (tok[j + 1] === "un" && tok[j + 2] === "quarto") return { len: 3, m: 15 };
      if (tok[j + 1] === "un" && tok[j + 2] === "|" && finisceLi(tok, j + 2) && tok[j + 3] !== undefined) return { len: 2, m: 15 };      // «le sette e un | a nome…»: il «quarto» si è perso
      if (tok[j + 1] === "tre" && tok[j + 2] === "quarti") return { len: 3, m: 45 };
      // «le otto e un quattro» non vuol dire niente: l'orecchio ha scambiato «quarto» con «quattro»
      if (tok[j + 1] === "un" && tok[j + 2] === "quattro" && tok[j + 3] !== "formaggi" && tok[j + 3] !== "stagioni") return { len: 3, m: 15 };
      // «alle otto e dieci margherite»: il numero è la quantità di quello che segue, non i minuti
      if (MINUTI[tok[j + 1]] != null && !(NUM[tok[j + 1]] != null && trova(tok, j + 2).some(function (x) { return x.v; }))) return { len: 2, m: MINUTI[tok[j + 1]] };
      if (MINUTI[tok[j + 1]] != null) return null;
      // «le sette e metà», «le otto e me la»: dopo l'ora è «e mezza» sentito male (8 ore sbagliate su 18 nelle serate finte, 29/12)
      if (tok[j + 1] === "meta" && !prodottoLi(tok, j + 2)) return { len: 2, m: 30 };
      if (tok[j + 1] === "me" && tok[j + 2] === "la" && finisceLi(tok, j + 3)) return { len: 3, m: 30 };
      if (tok[j + 1] === "me" && finisceLi(tok, j + 2)) return { len: 2, m: 30 };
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
      if (tok[j + 1] === "quarti") return { len: 2, m: -15 };            // «otto meno quarti»: col rumore «un quarto» si sente così
      return null;
    }
    // l'orecchio a volte perde la «e»: "otto un quarto", "otto tre quarti", "otto mezza"
    if (w === "un" && tok[j + 1] === "quarto") return { len: 2, m: 15 };
    if (w === "tre" && tok[j + 1] === "quarti") return { len: 2, m: 45 };
    if (w === "quarti") return { len: 1, m: 45 };                        // «le sette quarti»: «e tre» si è perso
    if (w === "mezza" || (w === "mezzo" && tok[j + 1] !== "metro")) return { len: 1, m: 30 };
    // «le otto mezz'ora»: è «le otto e mezza» sentito male
    if (w === "mezz'" && tok[j + 1] === "ora") return { len: 2, m: 30 };
    if (w === "mezzora") return { len: 1, m: 30 };
    // Col rumore «e mezza» diventa altro: «le nove senza», «le sette metro», «le otto metà»; e «e un quarto» diventa «con quarto». Vale solo se lì la frase
    // finisce o arriva il nome: con qualcosa dietro («senza cipolla», «metà margherita») resta quello che è (serate finte e voce vera, 29/12)
    if ((w === "senza" || w === "metro" || w === "metà" || w === "meta") && finisceLi(tok, j + 1)) return { len: 1, m: 30 };
    // «per le otto metà allora due salsicce», «otto metà dica ciao»: dopo «metà» non c'è un gusto, quindi è ancora «e mezza» (scene parlate, 29/12)
    if (w === "meta" && /^(allora|ti|di|dica|dimmi|si|bene|ecco|poi|quindi|perche|la|le|lo)$/.test(tok[j + 1] || "") && !prodottoLi(tok, j + 1) && !prodottoLi(tok, j + 2)) return { len: 1, m: 30 };
    if (w === "meta" && /^(allora|quindi)$/.test(tok[j + 1] || "")) return { len: 1, m: 30 };
    if (w === "senza" && tok[j + 1] === "al" && finisceLi(tok, j + 2)) return { len: 2, m: 30 };
    if (w === "me" && tok[j + 1] === "la" && finisceLi(tok, j + 2)) return { len: 2, m: 30 };
    // «allora alle sette me… ciao»: «mezza» tagliata a metà dal saluto (telefonata vera del 29/12/2026, 18:19: usciva 19:00 invece di 19:30)
    if (w === "me" && finisceLi(tok, j + 1)) return { len: 1, m: 30, debole: true };
    if (w === "con" && tok[j + 1] === "quarto") return { len: 2, m: 15 };
    // «le otto trenta», «le sette quarantacinque», «le otto quarto»: l'ora detta senza la «e». Da quindici in su basta che dopo non venga un prodotto
    // («le otto quindici margherite»); cinque, dieci e venti solo se lì la frase finisce («alle otto dieci margherite» sono dieci pizze)
    if (w === "quarto" && tok[j + 1] !== "d'" && tok[j + 1] !== "stagioni" && tok[j + 1] !== "formaggi" && !prodottoLi(tok, j + 1)) return { len: 1, m: 15 };
    if (ora < 12 && MINUTI[w] != null && w !== "quarto" && w !== "mezza" && w !== "mezzo" && tok[j + 1] !== "minuti" &&
        (w === "cinque" || w === "dieci" || w === "venti" ? finisceLi(tok, j + 1) || (tok[j + 1] === "|" && !prodottoLi(tok, j + 2) && !prodottoLi(tok, j + 3)) : !prodottoLi(tok, j + 1))) return { len: 1, m: MINUTI[w] };
    // "venti trenta", "diciannove quarantacinque": solo dopo un'ora detta con il numero pieno
    if (ora >= 12 && MINUTI[w] != null && w !== "mezza" && w !== "mezzo" && w !== "quarto") return { len: 1, m: MINUTI[w] };
    return null;
  }

  // «alle otto | e mezza», «alle otto meno | un quarto»: una pausa in mezzo all'ora non la spezza
  function minutiDopoPausa(tok, j, ora) {
    var senza = [], pos = [], pause = 0, k;
    for (k = j; k < tok.length && senza.length < 4; k++) {
      if (tok[k] === "|") { if (++pause > 1) break; continue; }
      senza.push(tok[k]); pos.push(k);
    }
    if (senza[0] !== "e" && senza[0] !== "meno") return null;
    var m = leggiMinuti(senza, 0, ora);
    if (!m) return null;
    var fine = pos[m.len - 1] + 1;
    if (tok.slice(j, fine).indexOf("|") < 0) return null;
    if (trova(tok, fine).length) return null; // «alle otto | e dieci margherite»: quello dopo è un prodotto, non i minuti
    return { len: fine - j, m: m.m };
  }

  function componi(h, m) {
    if (h >= 1 && h <= 11) h += 12; // in pizzeria «le otto» sono le 20, «l'una» le 13
    if (m < 0) { h -= 1; m += 60; }
    if (h > 23 || m > 59) return null;
    return due(h) + ":" + due(m);
  }

  // «sono venti e cinquanta», «fanno diciannove e cinquanta», «venti e cinquanta euro»: è il conto, non l'ora di ritiro
  // «facciamo alle sette», «no alle sette», «anche alle sette»: propone un'altra ora, non ripete quella di prima
  var PROPONE = / (?:facciamo|faccio|fare|farla|farle|riesco|riusciamo|riesci|riuscite|posso|possiamo|puoi|puo|potete|anzi|invece|anche|prima|meglio|no|non|solo|sposto|spostiamo|spostare|mettiamo|cambio|cambiamo|se|oppure|o|pieno|piena|pieni|piene|scusa|scusi|scusate|volevo|dire|magari|direi|guarda|guardi|aspetta|aspetti) /;
  var CONTO = insieme("sono fanno fa viene vengono costa costano totale tutto devi devo dare spendi paghi paga euro");
  function eIlConto(tok, i, fine, gia, prezzo) {
    if (prezzo || CONTO[tok[i - 1]] || (CONTO[tok[i - 2]] && !NUM[tok[i - 1]]) || tok[fine] === "euro" || tok[fine] === "centesimi" || tok[fine] === "l'") return true;
    return !!gia && tok[fine - 1] === "cinquanta";
  }
  function leggiOra(tok, i, adesso, forza, gia, prezzo) {
    var j = i, spunto = !!forza, w = tok[j];
    // «aglio e mezza», «aglio e un quarto»: è «alle otto e mezza» detto in fretta
    if (w === "aglio" && tok[j + 1] === "e" && (tok[j + 2] === "mezza" || tok[j + 2] === "un" && tok[j + 3] === "quarto" || tok[j + 2] === "tre" && tok[j + 3] === "quarti")) {
      var ma = leggiMinuti(tok, j + 1, 8); if (ma) return { len: 1 + ma.len, ora: componi(8, ma.m), testo: componi(8, ma.m) };
    }
    // tra / fra ... minuti, mezz'ora, un quarto d'ora, un'ora
    var conTra = (w === "tra" || w === "fra");
    var prima = tok[i - 1];
    var mezzoraSola = (w === "mezz'" || w === "mezzora") && (forza || prima === "in" || prima === "a" || prima === "per" || prima === undefined || prima === "|" ||
      tok[i + (w === "mezzora" ? 1 : 2)] === undefined || tok[i + (w === "mezzora" ? 1 : 2)] === "|");
    if (conTra || mezzoraSola || (NUM[w] != null && NUM[w] >= 5 && tok[j + 1] === "minuti") || (w === "un" && tok[j + 1] === "quarto" && tok[j + 2] === "d'")) {
      var k = conTra ? j + 1 : j, min = null, len = 0;
      if (conTra && tok[k] === "una" && (tok[k + 1] === "mezz'" || tok[k + 1] === "mezza" || tok[k + 1] === "mezzora" || tok[k + 1] === "mezzoretta")) k++;   // «fra una mezz'ora»
      if ((tok[k] === "mezz'" || tok[k] === "mezza") && (tok[k + 1] === "ora" || tok[k + 1] === "oretta")) { min = 30; len = 2; }
      else if (tok[k] === "mezzora" || tok[k] === "mezzoretta") { min = 30; len = 1; }
      else if (tok[k] === "un" && tok[k + 1] === "quarto" && tok[k + 2] === "d'" && tok[k + 3] === "ora") { min = 15; len = 4; }
      else if (tok[k] === "tre" && tok[k + 1] === "quarti" && tok[k + 2] === "d'" && tok[k + 3] === "ora") { min = 45; len = 4; }
      else if ((tok[k] === "un'" || tok[k] === "un") && (tok[k + 1] === "ora" || tok[k + 1] === "oretta")) {
        min = 60; len = 2;
        if (tok[k + 2] === "e" && tok[k + 3] === "mezza") { min = 90; len = 4; }
        else if (tok[k + 2] === "e" && tok[k + 3] === "un" && tok[k + 4] === "quarto") { min = 75; len = 5; }
      }
      else if (NUM[tok[k]] != null && NUM[tok[k]] >= 5 && tok[k + 1] === "minuti") { min = NUM[tok[k]]; len = 2; }
      // «tra dieci quindici minuti»: vale il più lungo
      else if (conTra && NUM[tok[k]] != null && NUM[tok[k + 1]] > NUM[tok[k]] && tok[k + 2] === "minuti") { min = NUM[tok[k + 1]]; len = 3; }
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
    // «entro le otto», «dopo le otto», «dalle otto in poi»: l'ora è quella. («dopo le quattro formaggi» no)
    if ((w === "entro" || w === "dopo") && (tok[j + 1] === "le" || tok[j + 1] === "l'") && !prodottoLi(tok, j + 2)) { j += 2; spunto = true; }
    else if (w === "dalle" && !prodottoLi(tok, j + 1)) { j += 1; spunto = true; }
    // «per la mezza», «alla mezza»: mezzogiorno e mezzo, detto a pranzo
    else if ((w === "alla" || w === "per" && tok[j + 1] === "la") && tok[j + (w === "alla" ? 1 : 2)] === "mezza" && finisceLi(tok, j + (w === "alla" ? 2 : 3)) && adesso.getHours() < 14) {
      return { len: w === "alla" ? 2 : 3, ora: "12:30", testo: "12:30" };
    }
    else if (w === "per" || w === "verso") {
      if (tok[j + 1] === "le" || tok[j + 1] === "l'") { j += 2; spunto = true; }
      else if (tok[j + 1] === "mezzogiorno") { j += 1; spunto = true; }
    } else if (w === "alle" || w === "all'" || w === "ore") { j += 1; spunto = true; }
    else if (w === "a" && tok[j + 1] === "mezzogiorno") { j += 1; spunto = true; }
    else if (w === "le" && ORE_PAROLA[tok[j + 1]] >= 6 && ORE_PAROLA[tok[j + 1]] <= 10 && !prodottoLi(tok, j + 2)) {
      var mz = leggiMinuti(tok, j + 2, ORE_PAROLA[tok[j + 1]]), dz = j + 2 + (mz ? mz.len : 0);           // «riesco alle sette e tre quarti, anche le otto | le otto sì va bene» (vera, 29/12/2026)
      if (/^(anche|facciamo|bene|benissimo|ok|okay|meglio|riesco)$/.test(prima || "") || /^(si|ok|okay|va|perfetto|benissimo)$/.test(tok[dz] || "")) { j += 1; spunto = true; }
    }
    if (spunto && tok[j] === "ore") j++;
    var h = ORE_PAROLA[tok[j]];
    if (tok[j] === "nome" && j > i && (tok[j - 1] === "le" || tok[j - 1] === "alle") && !NOMI[tok[j + 1]]) h = 9;       // «per le nome»: è «le nove»
    if (h == null) return null;
    // «una mezz'ora», «una mezzoretta» sono trenta minuti, non l'una e mezza
    if (tok[j] === "una" && tok[j - 1] !== "all'" && tok[j - 1] !== "l'" && (tok[j + 1] === "mezz'" || tok[j + 1] === "mezza" || tok[j + 1] === "mezzora" || tok[j + 1] === "mezzoretta")) return null;
    var min2 = leggiMinuti(tok, j + 1, h) || (spunto ? minutiDopoPausa(tok, j + 1, h) : null);
    if (!spunto) {
      // senza «per le / alle»: vale solo un'ora con i minuti ("otto e mezza", "venti e trenta") o mezzogiorno
      if (tok[j] !== "mezzogiorno" && (!min2 || min2.debole)) return null;
      if (eIlConto(tok, i, j + 1 + (min2 ? min2.len : 0), gia, prezzo)) return null;
      // "due e mezza": non è un'ora in cui la pizzeria è aperta
      if (!((h >= 6 && h <= 10) || h === 12 || h === 13 || (h >= 18 && h <= 22) || h === 1)) return null;
    }
    // «per le nove meno | a nome rossi»: i minuti si sono persi (era «nove e mezza», o «nove meno un quarto»). Le nove precise sono sbagliate di sicuro:
    // l'ora resta da chiedere, e se la ragazza la ripete si scrive quella (banco con la gente in sala, 29/12/2026)
    if (!min2 && spunto && tok[j + 1] === "meno" && finisceLi(tok, j + 2)) return { len: j + 2 - i, ora: null, testo: null, persa: true };
    var o = componi(h, min2 ? min2.m : 0);
    if (!o) return null;
    return { len: j + 1 + (min2 ? min2.len : 0) - i, ora: o, testo: o, h: h, minuti: !!min2 };
  }

  // ---------- nome ----------
  function maiuscola(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function nomeScritto(w) { return L.NOMI_SCRITTI[w] || maiuscola(w); }
  // ---------- domande sui prodotti ----------
  // «cosa c'è nella gustosa?», «la toni com'è fatta?», «quanto costa la margherita?», «avete la bufala?», «che birre avete?»: chiede, non ordina
  var ART = insieme("la il lo l' le i gli un' un una uno del dello della dell' dei degli delle di anche ancora pure per caso tipo");
  var DENTRO_DOMANDA = insieme("fatta fatto fatte fatti c' ce ci sono nella nel nello nelle nei sulla sul sullo la il lo l' le i gli dentro sopra ha hanno a di e con su ho li po un una sta");
  var ART_SOLO = insieme("la il lo l'");
  var VUOLE = insieme("prendo prendiamo fai fa fate vorrei volevo voglio vogliamo facciamo metti mettimi dammi prepari preparami allora faccio aggiungi aggiungimi e anche poi");
  var SERVIZIO = insieme("fatta fatto fatte fatti nella nel nello sulla sul avete vendete tiramisu dolci pagare puo prenotare siamo siete aperti aperto chiudete aprite domani consegne consegna domicilio dici dice cosa cos' com' ha hanno " +
    "ingredienti dentro c' costa costano viene vengono tavolo tavoli persone bancomat carta contanti posto fate");
  // le parole del conto: numeri troppo grandi per essere una quantità, euro, «fanno»
  var PREZZI = insieme("euro centesimi fanno totale ventiquattro ventisei ventisette ventotto ventinove trentuno trentadue trentatre trentaquattro trentacinque trentasei quaranta quarantacinque cinquanta cinquantacinque sessanta");
  var PAGA = insieme("bancomat carta contanti satispay carte");
  var IN_QUELLA = insieme("nella nel nello sulla sul sullo nilla nela");
  var COM_E = insieme("com' come cosa quanto ha hanno costa viene cos'");
  var CODA_DOMANDA = insieme("com' come cosa che cos' e fatta fatto fatte fatti fanta ha hanno dentro sopra costa costano viene vengono quanto c' ci sono la i le gli il lo l' o");
  var ATTACCA_NOME = insieme("della dell' dello dei delle degli al alla di del con e che d' lo la il piu sono meno su");
  var MENU_GENERICO = insieme("acqua acque birra birre pizza pizze panino panini piadina piadine burger hamburger insalata insalatona menu te the fritte fritti bottiglia lattina baby");
  // IL NOME. Dopo «nome?» e dopo «a nome…» quello che dice il cliente è il nome, anche se l'elenco non lo conosce: «Casali», «Arianna», «Officina Bertoni», «Comune di Sassuolo».
  // Prima, quando il nome non era nell'elenco, il posto restava vuoto: 20 volte su 63 nelle telefonate finte (30/12/2026)
  var DITTE = insieme("officina autofficina carrozzeria studio ufficio uffici comune municipio banca bar ristorante trattoria hotel albergo ceramica ceramiche farmacia parafarmacia ditta azienda impresa negozio parrucchiera parrucchiere parrucchieri " +
    "estetista palestra piscina scuola scuole asilo ferramenta tabaccheria edicola cartoleria oratorio parrocchia polisportiva gommista elettrauto falegnameria tipografia lavanderia supermercato agenzia immobiliare assicurazione assicurazioni vigili carabinieri " +
    "caserma ospedale ambulatorio poliambulatorio dentista veterinario magazzino distributore benzinaio edil edile edilizia cantiere cooperativa concessionaria autolavaggio autoscuola forno panificio macelleria gelateria fioraio fiorista gioielleria ottica libreria biblioteca posta poste sindacato avis famiglia fratelli");
  var NON_NOME = insieme("subito poca poco avevo aveva avevate avevamo birra birre quarto quarti solo sola prima anzi posto piena pieno pieni pronte pronti normale normali com' vuoi vuole volete vogliamo puoi annulla annullo annulliamo annullare cancella cancello cancelliamo elimina togli toglie toglila toglilo togliamo leva levala cambia cambio cambiamo aggiungi aggiungimi aggiungiamo ripeti ripeto guarda guardi senti senta scelgo chiedo chiede chiamo chiama chiami arrivo arriva combo menu si no ok okay va vabbe bene benissimo perfetto allora quindi aspetta aspetti aspettate attimo un una uno un' il lo la le i gli l' di del della dello dell' dei degli delle d' a ad al alla alle ai agli allo all' da dal dalla in con per su sul sulla e ed o oppure che chi come cosa cos' " +
    "quale quali quanto quanta quanti quante quando dove perche mio mia mie miei tuo tua suo sua sempre solito solita stesso stessa uguale so sai sa sono sei siamo siete e' era ho hai ha abbiamo avete hanno metti metta mettila mettilo mettiamo scrivi scriva scrivo segna segni faccia faccio facciamo fai fa fate fare dica dimmi dici dice " +
    "mi ti ci vi se ne ce te me lei lui noi voi loro io tu grazie prego scusa scusi scusami scusate ciao salve buona buon buongiorno buonasera buonanotte serata giornata sera mattina domani oggi stasera pranzo cena dopo presto arrivederci piu meno anche ancora poi adesso ora ore minuti mezz' mezza mezzo verso circa entro fra tra " +
    "numero telefono cellulare cognome nome nominativo codice pizza pizze pizzeria piadina piadine panino panini burger hamburger insalata insalatona ordine ordinare ritiro ritirare consegna domicilio asporto tavolo tavoli persone euro totale conto contanti bancomat carta satispay non niente nulla nessuno altro altra basta tutto tutta tutti tutte " +
    "tagliata tagliate tagliati tagliato tagli taglia intera intere cotta cotte cotto cotti sottile doppia doppio baby senza eh ah oh mah boh beh ehm mhm uhm pronto pronta passo passa passi vengo viene vieni vediamo sentiamo giusto esatto certo ecco dai qui qua li gia forse magari davvero vorrei volevo voglio prendo prendiamo posso puo potete quello quella quelli quelle questo questa");
  function parolaComune(x) { var C = root.DodiComuni || (typeof require === "function" ? require("./comuni.js") : null); if (!C) return true; if (!parolaComune.viste) { parolaComune.viste = {}; C.forEach(function (f, k) { f.split(" ").forEach(function (y) { parolaComune.viste[y] = k + 1; }); }); } return !!parolaComune.viste[x]; }
  // «q» è la prima parola dopo la domanda (o dopo «a nome»). Dà { f: dove finisce, parti } o niente
  function nomeLibero(tok, q) {
    var parti = [], ditta = false, y, salti = 0;
    while (salti < 6 && /^(?:si|ok|e'|e|di|del|della|dello|dell'|dei|sono|siamo|mi|chiamo|a|nome|metti|metta|scrivi|scriva|segna|faccia|fai|fa|allora|il|la|lo|l'|i|eh|ah|per|sempre|qui|signor|signora|signorina|cognome)$/.test(tok[q] || "") && !(tok[q] === "per" && /^(?:le|la|l'|all'|una?|due|tre)$/.test(tok[q + 1] || ""))) { q++; salti++; }
    if (DITTE[tok[q]]) { ditta = true; parti.push(maiuscola(tok[q++])); }
    while ((y = tok[q]) !== undefined && y !== "|" && parti.length < (ditta ? 5 : 3)) {
      if (ditta && /^(?:di|del|della|dello|dell'|dei|delle|degli|da|san|santa|e)$/.test(y) && tok[q + 1] && tok[q + 1] !== "|" && !NON_NOME[tok[q + 1]] && NUM[tok[q + 1]] == null) { parti.push(/^san/.test(y) ? maiuscola(y) : y); q++; continue; }
      if (NUM[y] != null || NON_NOME[y] || y === "[unk]" || !/^[a-z\u00e0-\u00ff'-]{2,}$/.test(y)) break;
      if (!NOMI[y] && !ditta && trova(tok, q).length) { if (!parti.length) return null; break; }
      if (!NOMI[y] && parti.length && !ditta && parolaComune(y) && tok[q + 1] !== undefined && tok[q + 1] !== "|") break;
      parti.push(ditta ? maiuscola(y) : nomeScritto(y)); q++;
    }
    return parti.length ? { f: q, parti: parti } : null;
  }
  // «…per le otto e un quarto | Luca | ciao Luca», «…per l'una e mezza | dottoressa Galli»: la domanda non si è sentita, ma un nome detto da solo dopo l'ora è di chi ordina. È un nome «debole»: se poi se ne sente uno
  // dopo «nome?», vale quello
  var TITOLI = insieme("dottor dottoressa signor signora avvocato geometra maestra maestro don suor professor professoressa ingegner");
  function eNomeProprio(x) { var C = root.DodiComuni || (typeof require === "function" ? require("./comuni.js") : null); if (!C || !C.nomi) return false; if (!eNomeProprio.visti) { eNomeProprio.visti = {}; C.nomi.split(" ").forEach(function (n) { eNomeProprio.visti[n] = 1; }); C.cognomi.split(" ").forEach(function (n) { eNomeProprio.visti[n] = 2; }); } var v5 = eNomeProprio.visti[x]; if (!v5 || NUM[x] != null || NON_NOME[x]) return 0; return v5 === 1 ? ((" " + (C.ambigui || "") + " ").indexOf(" " + x + " ") >= 0 ? 0 : 1) : parolaComune(x) ? 0 : v5; }
  function nomeDaSolo(tok, i, chiesto) {
    if (i && tok[i - 1] !== "|") return null; var f = i; while (tok[f] !== undefined && tok[f] !== "|") f++; var w = tok.slice(i, f), a = 0; if (!w.length || w.length > 5) return null;
    if (chiesto) while (a < w.length - 1 && /^(?:ciao|a|dopo|grazie|ok|si|perfetto|arrivederci|allora|bene|va)$/.test(w[a])) a++; else while (a < w.length - 1 && /^(?:si|ok|e'|va|bene|perfetto|benissimo|certo|sono)$/.test(w[a])) a++;
    if (/^(?:alle|le|per|sette|otto|nove|dieci|undici|dodici|venti)$/.test(w[a])) { var a5 = a; while (a5 < w.length - 1 && (NUM[w[a5]] != null || /^(?:alle|le|per|e|meno|mezza|un|quarto|quarti|in|punto)$/.test(w[a5]))) a5++; if (a5 > a && eNomeProprio(w[a5])) a = a5; }
    var x = w[a], quanti = w.length - a; if (trova(tok, i + a).length) return null;
    if ((DITTE[x] || TITOLI[x]) && quanti >= 2 && quanti <= 4) { var lib = nomeLibero(tok, i + a); if (TITOLI[x] && quanti === 2 && !NON_NOME[w[a + 1]]) return { len: f - i, nome: /^signor/.test(x) ? nomeScritto(w[a + 1]) : maiuscola(x) + " " + nomeScritto(w[a + 1]) }; return lib && lib.f === f ? { len: f - i, nome: lib.parti.join(" ") } : null; }
    var chi = eNomeProprio(x); if (!chi || quanti > 2 || (quanti === 2 && (NON_NOME[w[a + 1]] || (parolaComune(w[a + 1]) && !NOMI[w[a + 1]]) || trova(tok, i + a + 1).length))) return null;
    return { len: f - i, nome: w.slice(a).map(nomeScritto).join(" ") };
  }
  function leggiNome(tok, i, chiesto) {
    var j = i, w = tok[j], forte = false;
    if (w === "a" && tok[j + 1] === "nome") { j += 2; forte = true; if (tok[j] === "di") j++; }
    else if (w === "nome" || w === "cognome") { j += 1; forte = true; if (tok[j] === "e'" || tok[j] === "e") j++; }
    else if (w === "il" && tok[j + 1] === "nome") { j += 2; forte = true; if (tok[j] === "e'" || tok[j] === "e") j++; }
    else if (w === "mi" && tok[j + 1] === "chiamo") { j += 2; forte = true; }
    else if (w === "sono" || w === "per" || w === "signor" || w === "signora") { j += 1; forte = !!chiesto && w === "sono"; if (w === "sono") { var j5 = j; while (/^(?:la|il|l'|io|sempre|ancora|il signor|la signora|signora|signor)$/.test(tok[j5] || "")) j5++; if (eNomeProprio(tok[j5]) === 1 || (j5 > j && NOMI[tok[j5]] && !trova(tok, j5).length)) { var l5 = nomeLibero(tok, j5); return l5 && l5.parti[0] === nomeScritto(tok[j5]) ? { len: l5.f - i, nome: l5.parti.join(" ") } : { len: j5 + 1 - i, nome: nomeScritto(tok[j5]) }; } } }
    else return null;
    var parti = [];
    var jn = j; while (parti.length < 2 && NOMI[tok[j]]) { parti.push(nomeScritto(tok[j])); j++; }
    if (forte && !(tok[jn] === "|" && w === "sono")) { var lib = nomeLibero(tok, tok[jn] === "|" ? jn + 1 : jn); if (lib && (tok[jn] !== "|" || lib.f === tok.length || lib.parti.length) && (parti.length < lib.parti.length || !parti.length)) return { len: lib.f - i, nome: lib.parti.join(" ") }; }
    if (parti.length) return { len: j - i, nome: parti.join(" ") };
    if (forte && tok[j] === "[unk]") return { len: j + 1 - i, nome: "?" };
    // «a nome Casini» esce «a nome carciofini», «Zobbi» «dodi», «Fioroni» «peperoni»: un cognome che l'orecchio non conosce diventa la parola del menu più
    // vicina. Dopo «a nome», senza una quantità, non è un prodotto: il nome resta da chiedere (cognomi di qui detti da voci finte, 29/12)
    if (forte) {
      var q = tok[j] === "|" ? j + 1 : j, presi = 0, passi = 0;
      while (passi < 4 && tok[q] !== undefined && tok[q] !== "|" && NUM[tok[q]] == null && !UNO[tok[q]]) {
        if (NOMI[tok[q]]) { if (presi) { parti.push(nomeScritto(tok[q])); q++; } break; }
        var qui = trova(tok, q), lungo = 0;
        qui.forEach(function (x) { if (x.len > lungo) lungo = x.len; });
        if (!lungo && MENU_GENERICO[tok[q]]) lungo = 1;
        if (lungo) { presi++; q += lungo; } else if (ATTACCA_NOME[tok[q]] && (trova(tok, q + 1).length || ATTACCA_NOME[tok[q + 1]] || MENU_GENERICO[tok[q + 1]])) q++; else break;
        passi++;
      }
      if (presi) return { len: q - i, nome: parti.length ? parti.join(" ") : presi === 1 && /^(?:margherita|toni|michela|gio|betty|riki|viki|jonny|lollo)$/.test(tok[q - 1]) ? nomeScritto(tok[q - 1]) : "?" };
    }
    if (forte) return { len: j - i, nome: null }; // «a nome» senza un nome capito: lo chiede la cassiera
    return null;
  }

  // ---------- prima di leggere: le frasi storte si mettono in riga ----------
  // Il cliente si corregge in mille modi («volevo dire tre», «la bufala | non la voglio più», «una coca la cambio con una fanta»), la ragazza offre e il cliente
  // rifiuta («vuole una coca? | no grazie»), chiede «normali o zero?», elenca le birre che ci sono. Qui, una volta sola e prima di tutto il resto, la frase si riscrive
  // nella forma che il cervello conosce già, oppure si toglie se non ordina niente. Ogni regola nasce da un errore trovato (secondo controllo, 29/12/2026).
  // Le parole diventano una riga di codici: N1 = numero, P2 = prodotto, Q3 = prodotto che è anche un ingrediente, B4 = bibita, M5 = menù, I6 = ingrediente.
  var COD = { "<P>": "[PQB]\\d+", "<F>": "[PQ]\\d+", "<S>": "[PB]\\d+", "<B>": "B\\d+", "<I>": "[QI]\\d+", "<T>": "[PQBMI]\\d+", "<N>": "N\\d+", "<A>": "(?:la|il|lo|le|i|gli|l')", "<D>": "(?:di|del|dello|della|dell'|dei|degli|delle|d')",
    "<CAT>": "(?:pizz[ae]|piadin[ae]|panin[oi]|birr[ae]|acqu[ae]|bibit[ae]|porzion[ei]|burger|hamburger|insalaton[ae]|men[u\u00f9])",
    "<MA>": "(?:no|anzi|scus[ai]|scusate|ma|eh|ah|aspett[ai]|guard[ai]|sent[ai]|si|ok|sa cosa|allora)",
    "<CORR>": "(?:vole(?:vo|vamo) dire|intendev(?:o|amo)|dicev(?:o|amo)|(?:avevo|avevamo|ho) detto|mi sono sbagliat[oa]|ho sbagliato|mi correggo|mi sono confus[oa]|cioe|(?:ho )?cambi(?:o|ato) idea|ci (?:ho ripensato|ripenso)|dovevano essere|doveva essere|erano|(?:e )?(?:il|al) contrario)",
    "<FAI>": "(?:facciamo|facciamone|fai|fa|faccia|fate|fammi|fammene|fanne|metti|metta|mettiamo|mettine|mettimene|mettimi|mettiamone|dammi|dammene|me ne fai|me ne fa|me ne faccia|me ne metta|me ne metti|ne facciamo|ne faccia|ne metta)",
    "<CAMBIA>": "(?:cambio|cambiamo|cambi|cambia|cambiala|cambialo|cambiale|cambiali|cambiamela|cambiamelo|cambiami|cambiarla|cambiarlo|cambiare|cambiarmi|sostituisci|sostituisco|sostituiamo|sostituire|sostituiscila|scambia|scambiala)",
    "<FALLA>": "(?:falla|fallo|falle|falli|fammela|fammelo|fatela|fatelo|facciamola|facciamolo|facciamole|facciamoli|la faccio|la facciamo|la fai|la fa|la faccia|lo faccio|diventa)",
    "<TOGLI>": "(?:togli|toglimi|toglie|togliete|togliamo|tolgo|tolga|leva|levami|leviamo|levo|levi|annulla|annullami|annulliamo|cancella|cancellami|elimina|eliminami)" };
  function forma(t, g) { return new RegExp(t.replace(/<[A-Z]+>/g, function (m) { return COD[m] || m; }), g || ""); }
  var F = {
    corregge: forma(" (?:<MA> )*<CORR>(?: (?:che|sono|<MA>|<FAI>|\\|))*(?= <N> )", "g"),
    anziPausa: forma(" (?:no|anzi)(?: (?:<MA>|\\|))*(?= (?:<FAI> )?<N> )", "g"),
    nonDue: forma(" (?:<MA> )*non <N> (?:\\| )?(?:ma |sono )*(?=<N> )", "g"),
    nonSono: forma(" (?:<A>|<D>) (<P>) non (?:sono |erano )?<N> (?:\\| |ma |sono |erano )*(<N>)(?= )", "g"),
    togliTutto: forma(" (?:<TOGLI> (?:tutto(?: l' ordine| quanto)?|l' ordine)|non vogl(?:io|iamo) piu niente|lasci(?:a|amo) (?:stare|perdere) tutto)(?= \\| )", "g"),
    togliamola: forma(" (?:(?:togliam|leviam|togl|annull|cancell|elimin|lev)[a-z]*l[aoei]) (<A> (?:<P>|<CAT>))(?= )", "g"),
    allora: forma(" \\| (?:(?:ok|si|perfetto|bene) )*(?:allora|quindi|dunque) (?:<A> )?(<P>)((?: e)? (?:<A> )?<P>)+(?= \\| )", "g"),
    invece: forma(" (?:invece|al posto) <D> <N> (<P>) (?:\\| )?(?:<FAI> )?(<N>)(?= (?:\\||e|per|grazie) )", "g"),
    anziDi: forma(" (?:anzi|<FAI>) (<N>) (?:<D> |(?:pizz[ae]|piadin[ae]|panin[oi]|birr[ae]|porzion[ei]|burger|hamburger|insalaton[ae]) )(<P>)(?= )", "g"),
    togliDi: forma(" (?:togline|toglimene|togliamone|levane|levamene|leviamone) (<N>) <D> (<P>)(?= )", "g"),
    inMeno: forma(" (<N>) in meno (?:<D> )?(<P>)(?= )", "g"),
    togliPausa: forma(" (<TOGLI>|niente) \\| (?=(?:<A> |<N> )?(?:<P>|<CAT>) )", "g"),
    pausaVia: forma(" \\| ((?:(?:<MA>|senta|senti) )*<A> (?:<P>|<CAT>)) \\| (?=(?:no \\||no (?:per|alle|grazie)|toglil[aoei]|levala|(?:leviam|togliam|elimin|annull|cancell)[a-z]*l[aoei]|lasc(?:ia|i|iamo) (?:stare|perdere)|non (?:la|lo|le|li|l') (?:voglio|vorrei|vogliamo|fare|metter[ae]|metta)|(?:me |ce )?(?:la |lo |le |li )<CAMBIA>)(?: |$))", "g"),
    togli: forma(" <TOGLI>(?= (?:<A> |<N> (?:<D> )?)?(<P>|<CAT>) )", "g"),
    nonLa: forma(" (<A>) (<P>|<CAT>) (?:non (?:la|lo|le|li|l') (?:voglio|vorrei|vogliamo|fare|faccia|fai|prendo|prendiamo|metti|mettere|metta)|non (?:(?:mi |ci )?serv(?:e|ono)|farl[aoei]|metterl[aoei])|non me (?:la|lo|le|li) (?:fare|fai|faccia|metta|mettere)|(?:la|lo|le|li) (?:tolgo|togliamo|leviamo|levo|levi|togli|tolga|toglie|elimino|elimina|annulla|annullo|cancella)|(?:leviam|togliam|lev|togl|togli|elimin|annull|cancell)[a-z]*l[aoei]|elimina|annulla|cancella|(?:(?:la|lo|le|li) )?lasc(?:ia|i|iamo) (?:stare|perdere))( piu)?(?= )", "g"),
    nonVoglio: forma(" non (?:la voglio|voglio|vogliamo|vorrei|fare|farmi|farci|mettere|mettermi|metterci|metta|fai|faccia|prendo|prendiamo|mi fare|mi mettere)( piu)? <A> (<P>)(?= (?:\\||per|e|grazie|scus[ai]|ok|allora) )", "g"),
    niente: forma(" \\| (?:(?:<MA>|facciamo) )*(?:niente|senza)( piu)? (?:<A> )?(<P>)(?= \\| )", "g"),
    unaCambia: forma(" (<N>) (?:<D> )?(<P>) (?:me |ce )?(?:la |lo |le |li )?<CAMBIA> (?:con |in )?(?:(<N>) |<A> )?(<P>)(?= )", "g"),
    unaFalla: forma(" (<N>) (?:<D> )?(<P>) (?:me |ce )?(?:la |lo |le |li )?<FALLA> (?:diventare )?(?:(<N>) |<A> )?(P\\d+)(?= )", "g"),
    laCambia: forma(" (<A>) (<P>) (?:me |ce )?(?:la |lo |le |li )?<CAMBIA> (?:\\| )?(?:con |in )?(?:(<N>) |<A> )?(<P>)(?= )", "g"),
    laFalla: forma(" (<A>) (<P>) (?:me |ce )?(?:la |lo |le |li )?<FALLA> (?:\\| )?(?:diventare )?(?:(<N>) |<A> )?(P\\d+)(?= )", "g"),
    cambiaLa: forma(" (?:(?:mi|ci|me|posso|possiamo|puo|vorrei|si puo) )*<CAMBIA> (<A>|<N>) (<P>) (?:con|in|per) (?:(<N>) |<A> )?(<P>)(?= )", "g"),
    inveceChe: forma(" (?:invece|al posto|anziche) (?:che )?(<A>) (<P>)(?= )", "g"),
    laAnzi: forma(" (<A>) (<P>) anzi (<N>) (<P>)(?= )", "g"),
    postoPausa: forma(" (<N> <P>) \\| (?:invece|al posto) (<D>) (<P>)(?= \\| )", "g"),
    quanteDi: forma(" \\| (?:(?:e|ma) )?quant[ei] (<P>) \\| (?:<MA> )*(<N>)(?= (?:\\||per|grazie|e|scus[ai]) )", "g"),
    quanteP: forma(" \\| (?:(?:e|ma) )?quant[ei] (<P>)(?= \\| )", "g"),
    quante: forma(" (?:<N> |<A> |<D> )?(<P>) \\| (?:(?:e|ma) )?(?:quant[ei](?: porzion[ei]| ne [a-z']+)?|<N> porzion[ei]) \\| (?:<MA> )*(<N>)(?= (?:\\||per|grazie|e|scus[ai]) )", "g"),
    manca: forma(" manca(?:no)? (?:anche |ancora )?(<N>) (<P>)(?= )", "g"),
    finitaA: forma(" (?:non (?:ho|abbiamo|c' e|ci sono)(?: piu)?|(?:ho|abbiamo) finito|mi (?:e finit[ao]|sono finit[ei])|sono finit[ei]|e finit[ao]) (?:<A> )?(<P>)(?= )", "g"),
    finitaB: forma(" (?:<A> )?(<P>) (?:non (?:c' e|ci sono|ce l' (?:ho|abbiamo)|l' (?:ho|abbiamo)|ce (?:la|le|li|lo) (?:ho|abbiamo)|si puo fare)(?: piu)?|e terminat[ao]|sono terminat[ei])(?= )", "g"),
    prima: forma(" prima (?:delle|dell'|de le) ((?:(?!non |\\| )[^ ]+ )+)non (?:riesco|riusciamo|ce la (?:faccio|facciamo)|posso|possiamo|si puo|c' e posto|e possibile)(?= )", "g"),
    zeroLa: forma(" zero (la|le) (<B>)(?= )", "g"),
    laPizza: forma(" \\| ((?:<MA> )*)(la|le|il|i) (?:pizz[ae]|burger|hamburger) (?:(?:con|alla|al|di) (?:<A> )?|col |coi )?(<P>)(?= )", "g")
  };
  var RIFIUTA = /^(?:no|no no|no no no)(?: (?:grazie|basta|cosi|a|posto|siamo|niente|altro|va|bene|solo|quello|quella|quelli|quelle|ok|anzi|per|adesso|ora|ho|tutto|sono|e|no|signora|scusi|lascia|stare|perdere))*$/;
  var OFFRE = /(?:^| )(?:vuole|vuoi|volete|gradisce|ti metto|le metto|vi metto|ci metto|ci mettiamo|metto anche|aggiungo|ci va|lo facciamo in|la facciamo in|lo fa in|lo vuole in)(?: |$)/;
  // le scelte che la ragazza fa scegliere con «o»: di che cosa si parla
  var SCELTE = { normale: "tipo", normali: "tipo", zero: "tipo", lattina: "formato", bottiglia: "formato", piccola: "formato", piccole: "formato", grande: "formato", grandi: "formato", alta: "impasto", baby: "impasto", sottile: "impasto", tirata: "impasto",
    cotto: "salume", crudo: "salume", stagioni: "quattro", formaggi: "quattro", dentro: "dove", sopra: "dove", parte: "dove" };
  // Mezzo secondo di pausa in mezzo a una frase («per le | otto», «una quattro | formaggi», «non | la voglio», «vuole una | coca») non la deve spezzare: la pausa
  // si toglie quando la parola prima non può chiudere una frase, quella dopo non può aprirla, o le due insieme sono un nome solo.
  var NON_CHIUDE = insieme("la il lo le i gli l' un' di del dello della dell' dei degli delle d' a al alla alle ai agli all' da dal in con col per tra fra su e ed o non anzi invece anche altre altri togline toglimene quant' com' cos' c'");
  var NON_APRE = insieme("o e' fritte fritti cola");
  function comeUltimo(t) { for (var z = Math.max(0, t.length - 4); z < t.length; z++) if (trova(t, z).some(function (x) { return x.v && z + x.len === t.length; })) return true; return false; }
  // E il contrario: due voci attaccate senza pausa («due margherite vuole una coca | no grazie», «normali o zero normali»): la pausa si rimette
  function aggiungiPause(t) {
    var out = [], k;
    for (k = 0; k < t.length; k++) {
      var a = out[out.length - 1], b = t[k], sin = out.slice(out.lastIndexOf("|") + 1);
      if (a && a !== "|" && sin.length > 1) {
        var due9 = b + " " + (t[k + 1] || "");
        if ((/^(vuole|vuoi|volete|gradisce|aggiungo)$/.test(b) || /^(ti|le|vi|ci) (metto|mettiamo|vuole)$/.test(due9) || /^(lo|la) facciamo$/.test(due9) && t[k + 2] === "in") && comeUltimo(out) && !PERSONA.test(sin.slice(-2).join(" "))) out.push("|");
        else if (/^quant[ei]$/.test(b) && (t[k + 1] === "|" || t[k + 1] === "porzioni" || t[k + 1] === "ne") && comeUltimo(out)) out.push("|");
        else if (/^no (grazie|no|basta|senza|solo)$/.test(due9) && /(^| )(vuole|vuoi|volete|metto|aggiungo|con|anche|facciamo|una porzione)( |$)/.test(sin.join(" "))) out.push("|");
        else if (SCELTE[a] && SCELTE[a] === SCELTE[b] && sin[sin.length - 2] === "o") out.push("|");                // «lattina o bottiglia | bottiglia»
        else if (/^(ok|allora|bene)$/.test(b) && NUM[t[k + 1]] != null && trova(t, k + 2).some(function (x) { return x.v; }) && comeUltimo(out) && sin.length > 2) out.push("|");
      }
      out.push(b);
    }
    return out;
  }
  function inOra(t) {                                                                                        // «alle diciotto e venti», «per le sei quindici»: l'ultimo numero è dell'ora
    var z = t.length - 1; while (z >= 0 && t[z] !== "|" && (NUM[t[z]] != null || /^(e|meno|un|mezza|mezzo|quarto|quarti)$/.test(t[z]))) z--;
    return z >= 0 && /^(le|alle|all'|l'|ore|verso|per|dopo|entro|prima|siamo|in|sono|dalle)$/.test(t[z]);
  }
  function unisciPause(t) {
    var out = [], k;
    for (k = 0; k < t.length; k++) {
      if (t[k] !== "|" || !out.length || t[k + 1] === undefined || out[out.length - 1] === "|") { out.push(t[k]); continue; }
      var a = out[out.length - 1], aa = out[out.length - 2], b = t[k + 1], solo = aa === undefined || aa === "|", unisci = false, z, q;
      var fine = k + 1; while (fine < t.length && t[fine] !== "|" && fine < k + 6) fine++;
      var dopo = t.slice(k + 1, fine), num = NUM[a] != null && NUM[a] <= 30 && !/^(fanno|fa|euro)$/.test(aa || "") && !inOra(out);
      var comeProd = trova(dopo, 0).some(function (x) { return x.v; }) || CATEGORIA[b] != null, conO = dopo.indexOf("o") >= 0 || (t[fine] === "|" && t[fine + 1] === "o");
      var inizio = out.lastIndexOf("|") + 1, prima = out.slice(inizio).join(" "), poi = dopo.join(" ");
      if (NON_CHIUDE[a] && !(NUM[b] != null && /^(le|alle|all'|l')$/.test(a) && trova(t, k + 2).some(function (x) { return x.v; })) && !(a === "e" && /^(cos'|com'|c'|dov'|qual|quant')$/.test(aa || ""))) unisci = true;              // («com'è | …» invece può finire lì)
      else if (/^(me|te|ce|mi|ci)$/.test(a) && /^(la|lo|le|li|ne)$/.test(b)) unisci = true;
      else if (NON_APRE[b] || (b === "porzioni" && /^quant[ei]$/.test(a))) unisci = true;
      else if (((a === "altra" || a === "altro") && /^(un|un'|una)$/.test(aa || "") && NUM[b] == null) || (/^(un|un'|una|uno)$/.test(a) && ALTRA[b])) unisci = true;
      else if (num && /^(facciamol[ei]|fall[ei]|mettil[ei]|fammel[ei])$/.test(aa || "")) unisci = false;                                          // «le napoli facciamole tre | bianche…»
      else if (num && /^(anzi|scusa|no)$/.test(aa || "") && trova(dopo, 0).length && trova(dopo, 0).every(function (x) { return !x.v || (x.v.soloIng && !x.v.pizza); })) unisci = false;      // «due capricciose | anzi tre | uova…»: le tre sono capricciose
      else if (num && (NUM[b] == null || (b === "quattro" && /^(stagioni|formaggi)$/.test(t[k + 2] || ""))) && comeProd) unisci = true;                // «tre | margherite»
      else if (num && b === "in" && t[k + 2] === "meno") unisci = true;
      else if (NUM[b] != null && /^(facciamole|facciamoli|fammele|fammeli|fatele|fateli|falle|falli|diventano|fai|fa|fate|faccia)$/.test(a)) unisci = true;     // «le coche facciamole | quattro»
      else if (/^(vuole|vuoi|volete|aggiungo|vorrei|voglio|prendo|prendiamo)$/.test(a) && !/(^| )(cosa|che|chi|quale|quali|quanto|quante|come)( |$)/.test(prima) && (NUM[b] != null || RICHIAMA[b] || b === "l'" || b === "delle" || comeProd)) unisci = true;      // «vuoi | una coca»
      else if ((/^quant[ei]$/.test(a) && b === "ne") || (/^(quali|quale)$/.test(a) && CATEGORIA[b] != null) || (a === "siete" && /^apert/.test(b))) unisci = true;
      else if ((a === "mezzo" && b === "metro") || (a === "mezzi" && b === "metri") || (a === "mezz'" && b === "ora")) unisci = true;
      else if (/^(ha|hanno)$/.test(b) && new RegExp("^(?:(?:ma|e|no|si) )?(?:la|il|le|i|lo|l') ").test(prima) && prima.split(" ").length <= 4 && comeUltimo(out)) unisci = true;     // «la capricciosa | ha i funghi?»
      else if (a === "no" && solo && dopo.length === 1 && comeProd && trova(dopo, 0).some(function (x) { return x.v && x.v.cat === "bevanda"; })) unisci = true;                  // «moretti | no | ichnusa»
      else if (a === "no" && solo && dopo.length === 1 && /^(frizzante|naturale|zero)$/.test(b)) unisci = true;
      else if (dopo.length <= 4 && /^(per|a) /.test(poi) && PERSONA.test(poi) && PERSONA.exec(poi)[0].trim() === poi && comeUltimo(out)) unisci = true;                             // «una margherita e una coca | per lui»
      else if (prima.split(" ").length <= 4 && PERSONA.test(prima) && PERSONA.exec(prima)[0].trim() === prima.replace(/^(e|poi|invece) /, "") && (NUM[b] != null || comeProd)) unisci = true;            // «lui | una margherita»
      else if (num && !solo && /^(un|una|uno|un')$/.test(a) && /^(senza|con|col|ben|poco|baby|uguale|in|zero|normale|al|alta|bianca|grande|piccola|naturale|frizzante)$/.test(b)) unisci = true;      // «e una | senza olive»
      else if (NUM[b] != null && /^(facciamo|facciamone|fanne|fammene|mettine|mettimene|dammene)$/.test(a)) unisci = true;                             // «facciamone | tre»
      else if (/^(del|dello|della|dell'|dei|degli|delle|di)$/.test(b) && (a === "invece" || (a === "posto" && /^(al|a)$/.test(aa || "")) || UNO[a])) unisci = true;
      else if (b === "in" && t[k + 2] === "menu") unisci = true;
      else if (/^(cambio|cambi|cambia|cambiamo|metto)$/.test(a) && (RICHIAMA[b] || b === "anche" || b === "con")) unisci = true;
      else {                                                                                                   // «una quattro | formaggi», «patatine | fritte», «dodi | burger», «una piadina | crudo»
        for (z = Math.max(0, out.length - 4); z < out.length && !unisci; z++) {
          if (out.slice(z).indexOf("|") >= 0) continue;
          var pr = out.slice(z).concat(dopo), qui = out.length - z;
          if (conO) continue;                                                                // «un'acqua | naturale o frizzante?»: è la domanda
          if (trova(pr, 0).some(function (x) { return x.v && x.len > qui; })) unisci = true;
          var dd = nomeDoppio(pr, 0); if (dd && dd.len > qui) unisci = true;
        }
      }
      if (!unisci) out.push("|");
    }
    return out;
  }
  // «una margherita e una patatine»: la porzione o la pizza? Se la ragazza lo chiede («la pizza o la porzione?») e il cliente risponde, si scrive quella giusta
  function porzioneOPizza(t) {
    if (t.indexOf("patatine") < 0) return t;
    var pz = t.join(" ").split("|").map(function (x) { return x.trim(); }), k, z;
    var DOM = /^(?:(?:la|le|una|patatine|patatina|vuole|vuoi|intende|intendi|dice|e'|ma|allora) )*(?:pizza|pizze|porzione|porzioni|patatine fritte|fritte)(?:(?: (?:alle|con|con le|di|da))? patatine)? o (?:(?:la|le|una) )*(?:pizza|pizze|porzione|porzioni|patatine|fritte)(?: (?:di|con|con le))?(?: (?:patatine|fritte|patatine fritte))?$/;
    var RIS = /^(?:(?:no|si|ok|ah|eh|allora|certo|patatine|patatina|la|le|una|in|solo|proprio) )*(pizza|pizze|porzione|porzioni|patatine fritte|fritte)(?: (?:di|con|con le))?(?: (?:patatine|fritte|patatine fritte))?(?: a parte)?(?: (?:grazie|si|ok|va bene|perfetto))*$/;
    for (k = 0; k < pz.length - 1; k++) {
      // «una patatine per la bimba | la pizza con le patatine? | sì, la pizza»
      if (/(?:^| )(?:una|due|tre|quattro|cinque|sei) patatine(?: per (?:il|la|i|le|mio|mia|un|una|lui|lei|me) ?\S*(?: \S+)?)?$/.test(pz[k]) && /^(?:(?:e|ma|allora|intende|intendi|dice|quindi|vuole|vuoi) )*(?:la |le )?pizz[ae](?: (?:con le|con|alle) patatine)?$/.test(pz[k + 1]) && /^(?:si|esatto|certo|ok|giusto)(?: |$)/.test(pz[k + 2] || "")) { pz[k] = pz[k].replace(/ patatine((?: per .*)?)$/, function (m, c) { return " pizza patatine" + c; }).replace(/^patatine/, "pizza patatine"); pz[k + 1] = "ok"; pz[k + 2] = pz[k + 2].replace(/^((?:si|esatto|certo|ok|giusto) )+(?:la |le )?pizz[ae](?: (?:con le|con|alle) patatine)?(?= |$)/, "ok"); continue; }
      // «una patatine fritte da portare via | la pizza con le patatine o la porzione? | la porzione»
      if (/(?:^| )(?:un|una|due|tre|quattro|cinque|sei) patatine fritte(?: |$)/.test(pz[k]) && DOM.test(pz[k + 1]) && (z = RIS.exec(pz[k + 2] || ""))) { if (/pizz/.test(z[1])) pz[k] = pz[k].replace(/ patatine fritte(?= |$)/, " pizza patatine"); pz.splice(k + 1, 2); k--; continue; }
      if (!/(^| )(?:un|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci) patatine$/.test(pz[k])) continue;
      var fin = k + 1, chiesto = DOM.test(pz[fin]); if (chiesto) fin++;
      var m = RIS.exec(pz[fin] || ""); if (!m || NUM[(pz[fin] || "").split(" ")[0]] != null && !chiesto) { if (chiesto) { pz.splice(k + 1, 1); } continue; }
      var m2 = /^no /.test(pz[fin + 1] || "") ? RIS.exec(pz[fin + 1]) : null; if (m2) { m = m2; fin++; }              // «la pizza? | no la porzione»
      pz[k] = pz[k].replace(/patatine$/, /pizz/.test(m[1]) ? "pizza patatine" : "patatine fritte"); pz.splice(k + 1, fin - k);
      if (/^(?:si|ok|certo|va bene|perfetto)(?: grazie| ok| si)*$/.test(pz[k + 1] || "") && k + 1 < pz.length) pz.splice(k + 1, 1);
    }
    z = []; pz.forEach(function (x, n) { if (n) z.push("|"); if (x) z = z.concat(x.split(" ")); }); return z;
  }
  // «Menù con patatine, o solo panino?»: la ragazza lo chiede a ogni burger (telefonate vere del 29/12/2026, due su cinque; «solo» si sente quasi sempre «sono»). La domanda non ordina niente,
  // conta la risposta: «solo panino, sì» = niente; «menù», «con patatine» = le patatine. Se la risposta non si è sentita si chiede
  var PAN_SOLO = "(?:(?:solo|sono|soltanto|solamente|sola)(?: (?:il|i|un))? panin[oi]|panin[oi] (?:solo|soli|da solo|da soli|e basta|singolo|singoli|semplice|semplici))";
  var PAN_MENU = "(?:(?:con|in|a|al|col|il|i|le|la) )*(?:menu|patatine|patate|patatina|patatine fritte)(?: (?:con|e|in|menu|il|le|la|da|patatine|patate|patatina|fritte|fritta|bibita|bibite|bere|completo|combo))*";
  var PAN_DOM = new RegExp("(?:^| )(?:(?:lo|la|li|le|vuoi|vuole|volete|fai|faccio|facciamo|prendi|prende|prendete|sempre|normale) )*(?:" + PAN_MENU + "(?: (?:o|oppure))? " + PAN_SOLO + "|" + PAN_SOLO + " (?:o|oppure) " + PAN_MENU + ")(?= (?:si|ok|o|e|grazie|per|va|perfetto|allora)(?: |$)|$)");
  var PAN_RIS = /^(?:(?:no|si|ok|allora|va|bene|perfetto|solo|sono|il|i|un|soltanto) )*panin[oi](?: (?:si|ok|grazie|solo|soli|va|bene|e|basta|cosi|no|perfetto|qui|qua|del|di|da|che|li|a|dopo|ciao|arrivederci|benissimo|ottimo|allora|buona|serata|giornata))*$/;
  var PAN_O = new RegExp("^(?:o|oppure) (?:" + PAN_SOLO + "|" + PAN_MENU + ")(?: |$)"), PAN_FINE = new RegExp("(?:^| )(?:" + PAN_MENU + "|" + PAN_SOLO + ")$");
  // nella ricetta di «nome» c'è già l'ingrediente detto con queste parole?
  function nellaRicetta(nome, parole) {
    var v = L.VOCI.filter(function (x) { return x.n === nome && x.c; })[0], nomi = trova(parole, 0).filter(function (z) { return z.len === parole.length; }).map(function (z) { return z.ing || (z.v && (z.v.agg || z.v.n)); }).filter(Boolean);
    return !!v && v.c.some(function (c) { return nomi.some(function (n) { return c === n || c.split(" ")[0] === n; }); });
  }
  // «in menù, o solo?», «con patatine o da solo?», «solo o in menù?», «con patatine o senza?»: la stessa domanda senza dire «panino», e la risposta anche («solo», «da solo», «normale», «senza»). Qui si
  // scrivono tutte e due con «solo panino», così il resto le tratta allo stesso modo (30/12/2026: «con patatine o solo | solo» metteva le patatine, zitto)
  var SOLO_CORTO = "(?:(?:da )?sol[oiae]|sol[oi] quell[oi]|sol[oi] (?:il |i |l' ?)?(?:burger|hamburger|dodi|chicken|classic|veggie)|(?:solo )?cosi(?: com' e)?|normal[ei]|semplic[ei]|singol[oi]|senza(?: niente| nulla)?|senza (?:le |il )?(?:patatin[ae]|patate|menu))";
  var SOLO_DOPO = new RegExp("^((?:.* )?" + PAN_MENU + ") (?:o|oppure) " + SOLO_CORTO + "$"), SOLO_PRIMA = new RegExp("^(.* )?" + SOLO_CORTO + " (?:o|oppure) (" + PAN_MENU + ")$");
  var SOLO_RISP = new RegExp("^(?:(?:no|si|ok|allora|va bene|facciamo|fai|fammi|fammelo|li|lo|e) )*" + SOLO_CORTO + "(?: (?:grazie|va bene|si|ok|perfetto|per favore|basta|e basta|dai))*$");
  function oSolo(t) {
    var s = " " + t.join(" ") + " "; if (!/ (?:o|oppure) /.test(s) || !/ (?:menu|patatin[ae]|patate) /.test(s)) return t;
    var pz = s.split("|").map(function (x) { return x.trim(); }), k, m, q, fatto = false;
    for (k = pz.length - 1; k > 0; k--) if (new RegExp("^(?:o|oppure) (?:" + SOLO_CORTO + "|" + PAN_MENU + ")$").test(pz[k]) && new RegExp("(?:^| )(?:" + PAN_MENU + "|" + SOLO_CORTO + ")$").test(pz[k - 1])) { pz[k - 1] += " " + pz[k]; pz.splice(k, 1); }      // spezzata dal respiro
    for (k = 0; k < pz.length; k++) {
      m = SOLO_DOPO.exec(pz[k]); var prima = m ? m[1] + " o solo panino" : (m = SOLO_PRIMA.exec(pz[k])) ? (m[1] || "") + m[2] + " o solo panino" : ""; if (!prima) continue;
      // si parla di un burger? (l'ultima cosa detta fino a qui)
      var ult = null; for (q = k; q >= 0 && !ult; q--) { var w = pz[q].split(" "), qui = vociIn(w).filter(function (x) { return !/^PATAT/.test(x.nomi[0]); }).pop(); if (/(?:^| )(?:burger|hamburger|panin[oi])(?: (?!(?:un|una|due|tre|quattro) )\S+)*$/.test(pz[q])) ult = "burger"; else if (qui) ult = qui.cat; }
      if (ult !== "burger" && ult !== "panino") continue;
      pz[k] = prima.replace(/  +/g, " ").trim(); fatto = true;
      for (q = k + 1; q < pz.length && /^(?:(?:si|ok|allora|eh|ah|mah|boh) ?)*$/.test(pz[q]); q++) { }
      if (q < pz.length && SOLO_RISP.test(pz[q])) pz[q] = "solo panino";
    }
    return fatto ? pz.join(" | ").split(" ").filter(Boolean) : t;
  }
  // «un menù Dodi con patatine e coca | anzi, solo il burger» · «…| niente menù, solo panino» · «…| il Classic solo panino»: il menù non lo vuole più. Le patatine e la bibita del menù vanno via con lui (30/12/2026)
  // Le forme storte di una serie della sera (30/12/2026): «quattro quattro margherite», «due cotto, una di queste con le olive», «…senza salsa. Patatine? | due porzioni», «la seconda falla wurstel e patatine»,
  // «un calzone con prosciutto e funghi | calzone farcito, quindi», «alle nove meno cinque | facciamo nove»
  function VOCE_PIZZA(x) { var w = x.trim().split(" "), l = vociIn(w); return l.length > 0 && l[l.length - 1].cat === "pizza" && l[l.length - 1].f === w.length; }      // finisce con una pizza?
  // LE PAUSE. L'orecchio taglia dove chi parla riprende fiato: «due piadine | una col crudo e rucola», «cinque menù Dodi | cottura media», «due pizze | diavola e napoli». Qui i pezzi della stessa
  // frase si riattaccano, prima di ogni altra regola (30/12/2026: le telefonate finte tagliate a ogni virgola ne sbagliavano una su sei in più)
  var P_COME = "(?:tutt[eio] )?(?:cottura media|cottura al sangue|al sangue|ben cott[aeio]|poco cott[aeio]|tagliat[aeio](?: a (?:quadretti|spicchi|fette|meta))?|a quadretti|quasi bruciat[aeio]|bell[aeo] croccant[ei]|intere)";
  var P_MOD = "(?:con|senza|col|coi|alt[ae]|sottil[ei]|ben cott[aeio]|poco cott[aeio]|baby|tagliat[aeio]|bianc[ah]e?|ross[ae]|inter[aeio]|normal[ei]|classic[ae]|doppi[ao]|al sangue|la fai|lo fai|la vorrei|lo vorrei|la facciamo|la vuole|lo vuole)";
  function pauseUnite(t) {
    var s = " " + t.join(" ") + " "; if (s.indexOf(" | ") < 0) return t;
    var p = s.trim().split(/ ?\| ?/).filter(Boolean), k, j, m, prima = p.join("|"), N1 = "(?:due|tre|quattro|cinque|sei|sette|otto|nove|dieci)", num = function (w, v) { return NUM[w[v.i - 1]]; };
    var unisci = function (a, b, con) { p[a] = p[a] + " " + (con || "") + p[b]; p.splice(b, 1); }, soloCose = function (x) { var w = x.split(" "), q = 0, n = 0; while (q < w.length) { if (/^(?:e|ed|scaglie|di|la|il|le|i|un|po|po')$/.test(w[q])) { q++; continue; } var c = trova(w, q).filter(function (z) { return z.ing || (z.v && (z.v.ing || z.v.soloIng || z.v.cat === "pizza")); }).sort(function (a, b) { return b.len - a.len; })[0]; if (!c) return 0; n++; q += c.len; } return n; };
    for (k = 0; k + 1 < p.length; k++) { if (/^(?:(?:allora|dunque|ecco|quindi|senti|senta|anzi|no anzi|no scusa|aspetta che sento|ok allora) ?)+$/.test(p[k]) && !/^(?:si|no|ok)(?: |$)/.test(p[k + 1])) { unisci(k, k + 1); k--; continue; }
      if (k && /^(?:da portare via|da asporto|per asporto|da portar via|d'asporto|per favore|grazie|per piacere|se si puo|se possibile)$/.test(p[k]) && vociIn(p[k - 1].split(" ")).length && !/^(?:si|no|ok)(?: |$)/.test(p[k + 1])) { p.splice(k, 1); k--; continue; }
      if (k && /^(?:come si chiama|com' ?e'? che si chiama|come si dice|come la chiamate|quella li|aspetta|un attimo|fammi pensare|non mi viene)$/.test(p[k]) && /(?:^| )(?:una|uno|la|con|una pizza)$/.test(p[k - 1])) { unisci(k - 1, k); unisci(k - 1, k); k--; continue; } }
    // «una verdure | grigliate», «mare e | monti»: il respiro in mezzo a un nome di più parole. «un chicken | con patatine»
    for (k = 0; k + 1 < p.length; k++) { var w20 = p[k].split(" "), x20 = p[k + 1].split(" "), tutte20 = w20.concat(x20), a20 = false; if (/^acqu[ae]$/.test(w20[w20.length - 1])) continue;
      for (j = Math.max(0, w20.length - 3); j < w20.length && !a20; j++) { var c20 = trova(tutte20, j).filter(function (z) { return z.v && z.v.cat === "pizza" && !z.v.soloIng && !/CALZONE/.test(z.v.n) && j + z.len > w20.length; }), dentro20 = trova(w20, j).filter(function (z) { return z.v; }); if (c20.length && !(dentro20.length && /^(?:e|con|o)$/.test(x20[0]) && !/^(?:e|con)$/.test(w20[w20.length - 1])) && !/^(?:cotto|crudo|naturale|frizzante|piccola|grande)$/.test(x20[0])) a20 = true; }
      if (a20 || (/(?:^| )(?:dodi|classic|chicken|veggie)(?: burger)?$/.test(p[k]) && NUM[w20[w20.length - (w20[w20.length - 1] === "burger" ? 3 : 2)]] != null && /^con (?:le )?(?:patatine|anelli|crocchette)(?: |$)/.test(p[k + 1]) && !/^(?:no|solo|anzi)(?: |$)/.test(p[k + 2] || ""))) { unisci(k, k + 1); k--; continue; }
      // «un Dodi burger in | menù con patatine», «una margherita con | le olive», «una wurstel e | patatine»: la frase resta appesa
      if (/(?:^| )(?:in|con|di|col|coi|al|alla|alle|ai|senza|con le|con la|con il|con i)$/.test(p[k]) && !/(?:^| )(?:o|oppure) \S+(?: \S+)?$/.test(p[k]) && vociIn(w20).length && !/^(?:si|no|ok|cosa|che|quale|quali|come|con|per|a|alle|e|una|un|due|tre)(?: |$)/.test(p[k + 1]) || (/[a-z] e$/.test(p[k]) && vociIn(w20).length && (trova(x20, 0).some(function (z) { return z.ing || z.v; }) || NUM[x20[0]] != null) && !/^(?:si|no|ok)(?: |$)/.test(p[k + 1]))) { unisci(k, k + 1); k--; continue; }
      // «due | margherite»: il numero e poi il respiro
      if (/(?:^| )(?:un|una|due|tre|quattro|cinque|sei|dieci)$/.test(p[k]) && !/(?:^| )(?:le|alle|all'|per le|verso le|in|a|ore|circa|e|o|anche|solo) (?:un|una|due|tre|quattro|cinque|sei|dieci)$|^(?:(?:ok|si|allora|va bene|facciamo|sono|siamo) )*(?:un|una|due|tre|quattro|cinque|sei|dieci)$/.test(k ? p[k] : "") && NUM[x20[0]] == null && trova(x20, 0).some(function (z) { return z.v && z.v.cat === "pizza" && !z.v.soloIng; })) { unisci(k, k + 1); k--; } }
    for (k = 0; k + 1 < p.length; k++) if (/(?:^| )(?:una|uno) (?:come si chiama|com' ?e'? che si chiama|come si dice)$/.test(p[k]) && /^quell[ao] /.test(p[k + 1])) unisci(k, k + 1);
    // «un mezzo metro con tre gusti | margherita | prosciutto e funghi | quattro formaggi»
    for (k = 0; k + 1 < p.length; k++) if ((m = /mezzo metro (?:.*?)(due|tre) gusti$/.exec(p[k]))) { j = k + 1; var g9 = 0; while (j < p.length && g9 < NUM[m[1]] && soloCose(p[j]) && !/^(?:un|una|due|tre|si|no|ok) /.test(p[j])) { g9++; j++; } if (g9 === NUM[m[1]]) { while (j - 1 > k) { unisci(k, k + 1); j--; } } }
    for (k = 0; k < p.length; k++) {
      if (k && /^inter[oa]$/.test(p[k]) && p[k - 1] === "no") { unisci(k - 1, k); k--; }
      // «mezzo metro diviso in tre | capricciosa»: tre gusti, non tre capricciose
      p[k] = p[k].replace(/(^| )(divis[oa]|spezzat[oa]|tagliat[oa]) in (due|tre)$/, "$1$2 in $3 gusti").replace(/(mezzo metro) (?:(?:divis[oa]|spezzat[oa]|fatto) )?in (due|tre)(?= |$)(?! (?:gusti|parti|pezzi|persone|minuti|teglie|cartoni|scatole|spicchi|quadretti|di noi))/g, "$1 con $2 gusti");
      if (!k) continue; var a = p[k - 1], b = p[k], dopo = p[k + 1] || "", wa = a.split(" "), wb = b.split(" "), va = vociIn(wa), vb = vociIn(wb), ult = va[va.length - 1];
      // «quattro margherite | di cui una doppia», «e una sottile | sempre margherita», «quella semplice | col pomodoro e la mozzarella»
      if (/^di cui /.test(b) || (/^sempre /.test(b) && vb.length) || (/(?:^| )(?:quella|quello) (?:semplice|normale|classica)$/.test(a) && /^(?:col|coi|con) /.test(b))) { unisci(k - 1, k); k--; continue; }
      // «due piadine | una col crudo e una col cotto», «due diavole | una con le olive», «tre margherite | e una la fai senza mozzarella», «i Dodi uno senza cipolla | uno senza salsa e uno intero»
      if (ult && p[k - 2] !== a && new RegExp("^(?:(?:e|allora|pero|ma) )*(?:un|una|uno|due|tre) " + P_MOD + "(?: |$)").test(b)) {
        var testa = wa.slice(0, ult.i), dice = num(wa, ult), nome = wa.slice(ult.i, ult.f).join(" ");
        if (dice >= 2 && ult.f === wa.length && !/^(?:patatine|patate|coca|coche|birr|acqu)/.test(nome)) { unisci(k - 1, k); k--; continue; }
        if (new RegExp("(?:^| )un[oa] (?:senza|con|col|coi) (?:(?!un[oa] )\\S+ ?){1,6}$").test(a) && /^un[oa] /.test(b) && b.replace(/^(un[oa]) (?:con|col|coi) (?:(?:la|il|le|i) )?/, "$1 ").indexOf(a.slice(a.search(/un[oa] (?:senza|con|col|coi) (?!.* un[oa] (?:senza|con|col|coi) )/)).replace(/^(un[oa]) (?:con|col|coi) (?:(?:la|il|le|i) )?/, "$1 ")) !== 0 && new RegExp("(?:^|\\|)[^|]*(?:(?:le|i) \\S+|" + N1 + " \\S+(?: \\S+)?) un[oa] (?:senza|con|col|coi) ").test(p.slice(0, k).join("|"))) { unisci(k - 1, k); k--; continue; }
      }
      if (/(?:^| )(?:due|tre|quattro|cinque) (?:piadine|burger|hamburger|panini|insalate|insalatone|calzoni|pizze)$/.test(a) && new RegExp("^(?:e )?(?:un|una|uno|due|tre) " + P_MOD + " ").test(b)) { unisci(k - 1, k); k--; continue; }
      if (/(?:^| )menu(?: (?:completi?|combo))? (?:dodi|classic|chicken|veggie)(?: burger)?$/.test(a) && new RegExp("^" + P_COME + "$").test(b)) { unisci(k - 1, k); k--; continue; }
      // «due Classic, uno con bacon | in menù tutti e due con patatine»
      if (va.some(function (v) { return v.cat === "burger"; }) && /^(?:e )?(?:in menu tutti(?: e (?:due|tre|quattro))?|tutti(?: e (?:due|tre|quattro))? in menu) (?:con|e) /.test(b) && !va.some(function (v) { return v.cat !== "burger" && num(wa, v) != null; })) { unisci(k - 1, k); k--; continue; }
      if (va.some(function (v) { return v.cat === "burger"; }) && /^tutt[ei](?: e (?:due|tre|quattro|cinque))? (?:a |in )?(?:cottura media|cottura al sangue|media|al sangue|ben cott[aeio])$/.test(b) && !/(?:cottura|come)$/.test(a)) { unisci(k - 1, k); k--; continue; }
      // «due piadine una col cotto | fontina…», «una piadina con cotto … | e una con le verdure»: la seconda è un'altra piadina
      if (ult && /^e un[oa] (?:con|col|coi) /.test(b) && /(?:^| )un[oa]? (?:piadina|insalatona|insalata|panino) (?:con|col|coi) /.test(a) && !vb.some(function (v) { return v.cat !== "pizza"; })) { unisci(k - 1, k); k--; continue; }
      // «cinque menù Dodi | cottura media», «tutti in menù…»: com'è fatto quello appena detto. Se glielo chiede («cottura? | media») ci pensano le altre regole
      if (ult && ult.f >= wa.length - 4 && new RegExp("^" + P_COME + "$").test(b) && !/(?:cottura|come|cotte|tagliat[ae])$/.test(a) && !/^no(?: |$)/.test(dopo) && num(wa, ult) != null) { unisci(k - 1, k); k--; continue; }
      if (/^(?:quasi bruciat[aeio]|bell[aeo] (?:croccant[ei]|cald[aeio]|cott[ae]))$/.test(b) && k > 0) { p.splice(k, 1); k--; continue; }
      // «una bella pizza con crudo | rucola | pomodorini e scaglie di grana», «una piadina con cotto | fontina e insalata»: l'elenco continua (se ridice quello che c'è già, è lei che ripete)
      if (/(?:^| )(?:un|una|uno|l'altra|l' altra|altra)(?: (?!con |col |coi )\S+){0,3} (?:con|col|coi)(?: (?:il|la|le|i|lo|l'))? (?!\|)\S.*$/.test(a) && NUM[wb[0]] == null && !/^(?:e|o|no|si|cotto|crudo) ?(?:un|una|due|tre|$)/.test(b)) {
        var coda = a.slice(a.search(/ (?:con|col|coi)(?: |$)(?!.* (?:con|col|coi) )/)).replace(/^ (?:con|col|coi) (?:(?:il|la|le|i|lo|l') )?/, ""), m2 = /^(.*?)(?= e un[ao]?(?: |$)|$)/.exec(b)[1], nb = soloCose(m2);
        if (nb && soloCose(coda) && !/(?:^| )(?:o|oppure)(?: |$)/.test(m2) && !m2.split(" ").some(function (x) { return x.length > 3 && (" " + p.slice(0, k).join(" ") + " ").indexOf(" " + x + " ") >= 0; }) && !/^(?:cotto|crudo)$/.test(m2)) { unisci(k - 1, k, /^e /.test(b) ? "" : "e "); k--; continue; } }
      // «quello col bacon ben cotto | l'altro media»
      if (/(?:ben cott[oa]|al sangue|media|alta|sottile|baby)$/.test(a) && /(?:^| )(?:quell[oa]|un[oa]|il|la) /.test(a) && /^(?:e )?(?:l' ?altr[oa]|gli altri|le altre) (?:(?:tutti|tutte|invece) )?(?:ben cott|al sangue|cottura|media|medio|alt[ae]|sottil|normal)/.test(b)) { unisci(k - 1, k); k--; continue; }
      // «una crudo | ma il crudo me lo mettete a parte»
      if (ult && /^ma (?:il|la|le|i|l') \S+ (?:me l[oaei]|l[oaei]|mettetel[oaei]|a parte|fuori|a crudo)/.test(b)) { unisci(k - 1, k); k--; continue; }
      // «i panini in menù? | sì | con patatine e due Coche»
      if (/^(?:si|certo|ok)$/.test(b) && /(?:^| )menu$/.test(a) && /^(?:con|col|e) (?:(?:le|la|una|due|tre) )?(?:patatine|coca|coche|crocchette|anelli|fanta|birra|nuggets)/.test(dopo)) { unisci(k, k + 1); continue; }
      // «quattro menù | due Dodi | un Classic e un Chicken | tutti con patatine e Coca»
      if (/^tutt[ei] (?:con |in menu con )/.test(b) && va.length && va.every(function (v) { return v.cat === "burger"; })) { j = k - 1; while (j > 0 && (/^(?:(?:allora|ciao|vorrei|volevo|mi fai|facciamo|fammi) )*(?:due|tre|quattro|cinque|sei|sette|otto) menu$/.test(p[j - 1]) || (vociIn(p[j - 1].split(" ")).length && vociIn(p[j - 1].split(" ")).every(function (v) { return v.cat === "burger" && num(p[j - 1].split(" "), v) != null; })))) j--; if (j < k - 1) { while (k - 1 > j) { unisci(j, j + 1, /^e /.test(p[j + 1]) || / menu$/.test(p[j]) ? "" : "e "); k--; } unisci(k - 1, k); k--; continue; } }
      // «un Dodi | un Classic e un Veggie | tutti e tre con patatine»
      if ((m = /^tutt[ei] e (tre|quattro|cinque|sei) /.exec(b))) { var q = NUM[m[1]], c = 0; for (j = k - 1; j >= 0 && k - j < 5; j--) { var wj = p[j].split(" "), vj = vociIn(wj); if (!vj.length) break; vj.forEach(function (v) { c += num(wj, v) || 1; }); if (c >= q) break; } if (c === q && j < k - 1 && j >= 0) { while (k - 1 > j) { unisci(j, j + 1, /^e /.test(p[j + 1]) ? "" : "e "); k--; } continue; } }
    }
    // «due pizze | diavola e napoli», «tre pizze | diavola | diavola | margherita»: il numero le conta, non è della prima
    for (k = 0; k + 1 < p.length; k++) if ((m = new RegExp("^(.*?)(?:^| )(" + N1 + ") pizze(?: allora)?$").exec(p[k]) || new RegExp("^((?:.* )?(?:me ne fai|me ne fate|fammene|fatemene|ne prendo|ne prendiamo|ne vorrei|ne volevo|ne facciamo|facciamone|ne voglio|ne vogliamo)) (" + N1 + ")$").exec(p[k])) && !/(?:altre|per|su|le|di)$/.test(m[1])) {
      var att = NUM[m[2]], cose = [], fin = k + 1, bene = true; for (; fin < p.length && cose.length < att && bene; fin++) { var wf = p[fin].split(" "), pos = 0; vociIn(wf).forEach(function (v) { if (v.cat !== "pizza" || !/^(?:(?:e|poi|la|una|il|allora) ?)*$/.test(wf.slice(pos, v.i).join(" "))) bene = false; cose.push(wf.slice(v.i, v.f).join(" ")); pos = v.f; }); if (pos !== wf.length) bene = false; if (!pos) break; }
      if (!bene || cose.length !== att || cose.length < 2) continue;
      var conta = []; cose.forEach(function (x) { var u = conta[conta.length - 1]; if (u && u.x === x) u.n++; else conta.push({ x: x, n: 1 }); });
      p.splice(k, fin - k, (m[1] ? m[1].replace(/ e$/, "") + " | " : "") + conta.map(function (u) { return (u.n > 1 ? UNITA9[u.n] : "una") + " " + u.x; }).join(" e ")); }
    // «cinque pizze: margherita, margherita, diavola, funghi e wurstel»: detto tutto d'un fiato, sono cinque
    for (k = 0; k < p.length; k++) if ((m = new RegExp("^(.*?)(?:^| )(" + N1 + ") pizze (?!uguali|baby|con |alte|piccole|normali|tutte|per |alle )(.+)$").exec(p[k])) && !/(?:altre|per|su|le|di)$/.test(m[1])) {
      var wl = m[3].split(" "), cose2 = [], pos2 = 0, bene2 = true, q2 = 0; while (q2 < wl.length && bene2) { if (/^(?:e|poi|una|la)$/.test(wl[q2])) { q2++; continue; } var c2 = trova(wl, q2).filter(function (z) { return z.v && !z.v.soloIng && z.v.cat === "pizza"; }).sort(function (a, b) { return a.len - b.len; }).pop(); if (!c2) { bene2 = false; break; } cose2.push(wl.slice(q2, q2 + c2.len).join(" ")); q2 += c2.len; }
      if (bene2 && cose2.length === NUM[m[2]]) { var conta2 = []; cose2.forEach(function (x) { var u = conta2[conta2.length - 1]; if (u && u.x === x) u.n++; else conta2.push({ x: x, n: 1 }); }); p[k] = (m[1] ? m[1].replace(/ e$/, "") + " " : "") + conta2.map(function (u) { return (u.n > 1 ? UNITA9[u.n] : "una") + " " + u.x; }).join(" e "); } }
    // «tre pizze baby per i bambini | due margherite e una wurstel»: baby tutte e tre. E lei: «tre baby, due margherite e una wurstel»
    for (k = 0; k < p.length; k++) if ((m = new RegExp("^(.*?)(?:^| )(" + N1 + ") (?:pizze |margherite )?(baby|piccole)(?: per (?:i|le|la|il|mia|mio|miei|mie|dei|delle) ?\\S*(?: (?!un|una|due|tre|quattro)\\S+)?)?(?: (?=un|una|due|tre|quattro)(.+))?$").exec(p[k])) && (m[4] || p[k + 1])) {
      var li = (m[4] || p[k + 1]).split(" "), vl = vociIn(li), som = 0, bene3 = vl.length >= 1, pos3 = 0; vl.forEach(function (v) { var n = num(li, v); if (n == null || v.cat !== "pizza" || !/^(?:(?:e|poi|la|una|un|due|tre|quattro|cinque|sei) ?)*$/.test(li.slice(pos3, v.i).join(" "))) bene3 = false; else som += n; pos3 = v.f; });
      if (!bene3 || pos3 !== li.length || som !== NUM[m[2]] || (vl.length === 1 && !m[4] && k + 1 >= p.length)) continue;
      for (j = vl.length - 1; j >= 0; j--) li.splice(vl[j].f, 0, "baby"); p[k] = ((m[1] || "").replace(/ e$/, "") + " " + li.join(" ")).trim(); if (!m[4]) p.splice(k + 1, 1); }
    // LA RILETTURA A PEZZI: «wurstel bianca | margherita solo pomodoro | tonno | giusto», «diavola e olive | diavola e funghi | margherita alta e margherita sottile»: senza numeri, tutte cose già ordinate e tutte
    for (k = 2; k + 1 < p.length; k++) { var ord = [], tot = 0; for (j = 0; j < k; j++) { var wo = p[j].split(" "); vociIn(wo).forEach(function (v) { var n = num(wo, v); if (n != null && v.cat === "pizza") { ord.push(v.nomi[0]); tot += n; } }); } if (ord.length < 2) continue;
      var diverse = ord.filter(function (x, i) { return ord.indexOf(x) === i; }).length, e = k, viste = [], ok9 = true, gr = null; while (e < p.length && ok9) { var we = p[e].split(" "), ve = vociIn(we); if (!ve.length || ve.some(function (v) { return num(we, v) != null || v.cat !== "pizza"; })) break; if (/^(?:si|no|ok|per|alle|e) /.test(p[e]) && e === k) { ok9 = false; break; } var primo = ve[0]; if (primo.i > 1) break; ve = ve.filter(function (v) { return ord.indexOf(v.nomi[0]) >= 0; }); if (!ve.length) break; viste.push(p[e]); e++; gr = gruppiDi(viste.join(" ").split(" "), true); if (gr && viste.length > 1 && gr.every(function (g) { return g.p && ord.indexOf(g.p) >= 0; }) && ord.every(function (x) { return gr.some(function (g) { return g.p === x; }); }) && (gr.length === tot || (gr.length === ord.length || gr.length === diverse) && !(vociIn((p[e] || "").split(" ")).length && e < p.length && vociIn(p[e].split(" ")).every(function (v) { return ord.indexOf(v.nomi[0]) >= 0 && num(p[e].split(" "), v) == null; })))) { p.splice(k, viste.length, viste.join(" ")); ok9 = null; } }
      if (ok9 === null) break; }
    return p.join("|") === prima ? t : p.join(" | ").split(" ").filter(Boolean);
  }
  // LA RIPETIZIONE UGUALE: «sì e una napoli | e una napoli», «una normale e una senza mozzarella | una normale e una senza mozzarella», e più corta con gli stessi numeri: «due margherite baby e due margherite normali | due baby e due normali»
  var RIEMPE = /^(?:(?:si|ok|okay|va bene|allora|e|ed|poi|perfetto|bene|benissimo|certo|dunque|ecco|quindi|esatto|giusto|dopo|ah|eh|oh|beh|be|dai|bon|ciao|buonasera|buongiorno|salve|senti|senta|guarda|guardi|vorrei|volevo|vorremmo|volevamo|voglio|vogliamo|ordinare|prendere|prendo|prendiamo|prenderei|mi fai|mi fate|ci fai|ci fate|fammi|fatemi|facci|facciamo|mi dai|mi date|mettimi|metti|mettici|per me|per noi) )+/, RIEMPD = /(?: (?:si|ok|okay|va bene|perfetto|poi|basta|basta cosi|grazie|benissimo|altro|giusto|esatto|certo))+$/;
  // NELLO STESSO FIATO. Sulla cassa, mentre parlano, il testo arriva senza pause: le mette l'orecchio grande qualche secondo dopo (prova con le voci finte del 31/12/2026:
  // «…una margherita sì una margherita» è rimasto un pezzo solo per otto secondi, e la riga doppia con la domanda era lì). Due volte di fila lo stesso prodotto con lo stesso
  // numero, con in mezzo niente o solo un «sì», è lei che ripete: resta il primo. Vale anche con la stessa parolina davanti a tutti e due («e una coca e una coca»); con la
  // parolina solo davanti al secondo («una margherita e una margherita») è un'aggiunta. Se dopo il secondo arriva una modifica («…ben cotta», «…senza mozzarella») vale solo
  // col «sì» in mezzo, e la modifica va sul primo: senza il «sì» può essere uno che ne ordina due diverse.
  // (se dopo la seconda il discorso la continua, «…e cipolla», «…con le patatine», «…wurstel», è un'altra pizza col suo nome e non si tocca: «una salsiccia una salsiccia e
  // cipolla» sono due pizze. Quante se ne tolgono, e di che cosa, si ricorda in ecoFiato.tolti: se poi lei rilegge «due margherite» il conto torna, ed erano due davvero.)
  var MODSI9 = /^(?:senza|ben cott[aeio]|poco cott[aeio]|baby|tagliat[aeio]|bianc(?:a|he)|ross[ae]|alt[ae]|sottil[ei]|tirat[ae]|al sangue|cottura|medi[ao]) /;
  var SI_FIATO9 = /^(?:(?:si|ok|okay|va bene|allora|perfetto|bene|benissimo|certo|dunque|ecco|quindi|esatto|giusto|ah|eh)(?: |$))+$/;
  function ecoFiato(t) {
    var fuori = [], w = [], tolte = 0, tolti = {};
    t.concat(["|"]).forEach(function (x) {
      if (x !== "|") { w.push(x); return; }
      var giri9 = 0, ancora9 = true;
      while (ancora9 && giri9++ < 12 && w.length > 3) {
        ancora9 = false; var v = vociIn(w);
        for (var q9 = 1; q9 < v.length && !ancora9; q9++) {
          var a9 = v[q9 - 1], b9 = v[q9]; if (a9.i < 1 || b9.i - 1 < a9.f) continue;
          var na9 = NUM[w[a9.i - 1]], nb9 = NUM[w[b9.i - 1]]; if (na9 == null || na9 !== nb9 || a9.cat !== b9.cat || a9.nomi.join("|") !== b9.nomi.join("|")) continue;      // lo stesso prodotto, anche detto più corto («una coca cola… una coca»)
          var mezzo9 = w.slice(a9.f, b9.i - 1), ea9 = /^(?:e|ed|poi)$/.test(w[a9.i - 2] || "") ? w[a9.i - 2] : "", eb9 = mezzo9.length && /^(?:e|ed|poi)$/.test(mezzo9[mezzo9.length - 1]) ? mezzo9.pop() : "";
          if (ea9 !== eb9 || (mezzo9.length && !SI_FIATO9.test(mezzo9.join(" ")))) continue;
          var d0 = w[b9.f], d1 = w[b9.f + 1];
          if (d0 !== undefined && MODSI9.test(w.slice(b9.f).join(" ") + " ")) { if (!mezzo9.length) continue; }
          else if (d0 !== undefined && (/^(?:con|col|coi|piu)$/.test(d0) || (/^(?:e|ed)$/.test(d0) && d1 !== undefined && NUM[d1] == null && !/^(?:poi|basta|per|alle|a|da|la|il|le|i|lo|gli|anche)$/.test(d1)) || trova(w, b9.f).length)) continue;
          b9.nomi.forEach(function (n9) { tolti[b9.cat + "|" + n9] = (tolti[b9.cat + "|" + n9] || 0) + nb9; });
          w.splice(b9.i - 1 - (eb9 ? 1 : 0), b9.f - b9.i + 1 + (eb9 ? 1 : 0)); tolte++; ancora9 = true;
        }
      }
      fuori = fuori.concat(w, ["|"]); w = [];
    });
    fuori.pop(); ecoFiato.quante = tolte; ecoFiato.tolti = tolti; return tolte ? fuori : t;
  }
  function ecoUguale(t) {
    t = ecoFiato(t); ecoUguale.quante = ecoFiato.quante; ecoUguale.tolti = ecoFiato.tolti;
    var s = " " + t.join(" ") + " "; if (s.indexOf(" | ") < 0) return t;
    var p = s.trim().split(/ ?\| ?/).filter(Boolean), k, q, tocca = false, lunga = p.length >= 4, netto = function (x) { return (x + " ").replace(RIEMPE, "").trim().replace(RIEMPD, ""); }, numeri = function (w) { return w.filter(function (x) { return NUM[x] != null; }).map(function (x) { return NUM[x]; }).join(","); };
    var altra = /(?:^| )(?:altr[aeo]|un'altra|ancora|anche|pure|oppure|o)(?: |$)/, corta = function (wa, wb) { q = 0; wa.forEach(function (x) { if (q < wb.length && x === wb[q]) q++; }); return q === wb.length; }, via = [];
    // uguale parola per parola, dentro una telefonata: è lei che ripete, anche con la «e» davanti
    // Dorjan, 31/12/2026: «quando la ragazza ripete l'ordine il sistema non lo legge come un secondo prodotto» («una margherita» · «sì, una margherita»). Prima valeva solo dentro una
    // telefonata lunga; adesso sempre, anche col «sì» da solo in mezzo («una margherita | sì | una margherita») e senza pausa («una margherita sì una margherita»). Così quello che
    // il cliente dice subito dopo («ben cotta», «anzi una diavola») va sulla riga vera, non su quella ripetuta. Se davanti alla seconda c'è una parola che la prima non aveva («e una…»,
    // «poi una…», «per me una…», «vorrei una…») non è lei che ripete: è un'aggiunta, e ci pensano le regole di dopo (prima, nelle telefonate lunghe, spariva in silenzio).
    // (quante ne ha ripetute si conta: serve alla schermata, che durante la telefonata chiede «Ripeti l'ordine ad alta voce» finché lei non l'ha fatto)
    var SI9 = "(?:si|ok|okay|va bene|allora|perfetto|bene|benissimo|certo|dunque|ecco|quindi|esatto|giusto|ah|eh|oh|beh|be|dai|bon|ciao|buonasera|buongiorno|salve|senti|senta|guarda|guardi)", soloSi9 = new RegExp("^(?:" + SI9 + "(?: |$))+$"), viaSi9 = new RegExp("(?:^| )" + SI9 + "(?= |$)", "g");
    var davanti9 = function (x) { var m9 = RIEMPE.exec(x + " "); return m9 ? m9[0].replace(viaSi9, " ").replace(/ +/g, " ").trim() : ""; };
    for (k = 1; k < p.length; k++) { var liscia = function (x) { return netto(x).replace(/((?!calzon|un[aoe]?$)\S{4,}) (?:normal[ei]|semplic[ei]|classic(?:a|he))$/, "$1"); }, j9 = k - 1; while (j9 > 0 && soloSi9.test(p[j9])) j9--; var a1 = liscia(p[j9]), b1 = liscia(p[k]), d9 = davanti9(p[k]); if (b1 && a1 === b1 && !altra.test(p[k]) && !/^(?:(?:e|ok|si|allora) )*(?:poi|aggiung\S*) /.test(p[k]) && numeri(b1.split(" ")) && vociIn(b1.split(" ")).length && (!d9 || d9 === davanti9(p[j9]))) { via.push(k); k++; } }
    if (via.length) { for (k = 1; k < p.length; k++) { if (via.indexOf(k) >= 0 || via.indexOf(k - 1) >= 0 || altra.test(p[k])) continue; var wa1 = netto(p[k - 1]).split(" "), wb1 = netto(p[k]).split(" "), na1 = numeri(wa1); if (na1 && na1 === numeri(wb1) && wb1.length >= 2 && wb1.length < wa1.length && vociIn(wb1).length && vociIn(wb1).length === vociIn(wa1).length && corta(wa1, wb1)) via.push(k); } via.forEach(function (x) { var wx9 = netto(p[x]).split(" "), vx9 = vociIn(wx9); ecoUguale.quante += Math.max(1, vx9.length); vx9.forEach(function (z) { var nz9 = NUM[wx9[z.i - 1]] || 1; z.nomi.forEach(function (n9) { ecoUguale.tolti[z.cat + "|" + n9] = (ecoUguale.tolti[z.cat + "|" + n9] || 0) + nz9; }); }); p[x] = "ok"; }); tocca = true; }
    // «una margherita | sì una margherita ben cotta»: col «sì» davanti è lei che ripete, e la modifica detta subito dopo va sulla pizza di prima. È la regola di
    // ecoFiato («una margherita sì una margherita ben cotta», senza pausa) anche quando la pausa c'è: sulla cassa la pausa arriva dopo le parole, e la riga in più
    // nasceva in ritardo (01/01/2027, cervello 39). Senza il «sì» restano due, come prima: può essere uno che ne ordina due diverse
    for (k = 1; k < p.length; k++) {
      var j10 = k - 1; while (j10 > 0 && soloSi9.test(p[j10])) j10--;
      var a10 = netto(p[j10]), m10 = new RegExp("^((?:" + SI9 + " )+)(.+)$").exec(p[k]) || (j10 < k - 1 ? [p[k], "", p[k]] : null);      // (il «sì» può stare da solo nel pezzo in mezzo)
      if (!a10 || !m10 || altra.test(p[k]) || m10[2].slice(0, a10.length + 1) !== a10 + " ") continue;
      var c10 = m10[2].slice(a10.length + 1), w10 = a10.split(" "), v10 = vociIn(w10);
      if (!MODSI9.test(c10 + " ") || v10.length !== 1 || !numeri(w10) || v10[0].f !== w10.length) continue;
      v10.forEach(function (z) { var nz10 = NUM[w10[z.i - 1]] || 1; z.nomi.forEach(function (n10) { ecoUguale.tolti[z.cat + "|" + n10] = (ecoUguale.tolti[z.cat + "|" + n10] || 0) + nz10; }); });
      ecoUguale.quante++; p[k] = m10[1] + c10; tocca = true;
    }
    // più corta, con gli stessi numeri: «due margherite baby e due margherite normali | due baby e due normali», «due margherite una normale e una senza mozzarella | una normale e una senza mozzarella»
    for (k = 1; k < p.length; k++) {
      var a = netto(p[k - 1]), b = netto(p[k]); if (!b || a === b || altra.test(p[k])) continue; var wa = a.split(" "), wb = b.split(" "), nb = numeri(wb); if (nb.split(",").length < 2 || wb.length < 4) continue;
      if ((" " + a).slice(-b.length - 1) === " " + b || (nb === numeri(wa) && vociIn(wb).length < vociIn(wa).length && corta(wa, wb))) { p[k] = "ok"; tocca = true; }
    }
    return tocca ? p.join(" | ").split(" ").filter(Boolean) : t;
  }
  // ---------- LE TELEFONATE VERE DEL 01/01/2027 (cervello 40) ----------
  // Prima sera col cavo: cinque ordini confrontati con quelli battuti su DISH, nessuno scritto giusto. Qui, sul testo e un pezzo alla volta (i pezzi li dividono
  // le pause «|»), si toglie quello che dice LEI e non è un ordine e si raddrizzano tre modi di dire che l'orecchio scrive storti. Accanto a ogni regola la telefonata.
  var SI_0101 = /^(si|esatto|certo|giusto|ok|okay)$/, VUOI_0101 = /^(vuoi|vuole|volete|vorresti|volevi|desidera|desideri)$/;
  var TIPI_0101 = { pizza: "pizza", pizze: "pizza", burger: "burger", hamburger: "burger", piadina: "piadina", piadine: "piadina", panino: "panino", panini: "panino", fritto: "fritto", fritti: "fritto",
    insalata: "insalata", insalate: "insalata", insalatona: "insalata", insalatone: "insalata", calzone: "calzone", calzoni: "calzone" };
  var VUOTE_0101 = insieme("il lo la i gli le l' un uno una un' di dei delle degli del della dello con col coi e ed o poi allora anche ok si no giusto per a da in che ne me mi ti te ci");
  function vere0101(tok) {
    var p = [[]], k, j, n, cambiato = false;
    tok.forEach(function (w) { if (w === "|") p.push([]); else p[p.length - 1].push(w); });
    function dopo(i) { for (var x = i + 1; x < p.length; x++) if (p[x].length) return x; return -1; }      // il primo pezzo non vuoto dopo
    function prima(i) { for (var x = i - 1; x >= 0; x--) if (p[x].length) return x; return -1; }
    function piene(a) { return a.filter(function (w) { return !VUOTE_0101[w] && NUM[w] == null; }); }       // le parole che dicono qualcosa
    function dentro(a, b) { return a.length > 0 && a.every(function (w) { return b.indexOf(w) >= 0; }); }
    function via(i) { p[i] = []; cambiato = true; }
    // 1. «un burgerredolo con gli alici» (19:18): le alici sono femminili; dopo «gli» l'orecchio ha sentito male «anelli», il fritto del menù
    for (k = 0; k < p.length; k++) for (j = 1; j < p[k].length; j++) if (p[k][j] === "alici" && p[k][j - 1] === "gli") { p[k][j] = "anelli"; cambiato = true; }
    // 2. «una gagliarda con il posto della pancetta alla salsiccia» (18:03): è «al posto della pancetta la salsiccia», che si capisce già
    for (k = 0; k < p.length; k++) for (j = 0; j + 3 < p[k].length; j++) {
      var a = p[k];
      if (a[j + 1] !== "posto" || !/^(il|al)$/.test(a[j]) || !/^(del|della|dello|dei|degli|delle|dell'|di)$/.test(a[j + 2])) continue;
      if (a[j] === "al" && a[j - 1] !== "con") continue;                                   // detto bene: non si tocca
      a[j] = "al"; if (a[j - 1] === "con") { a.splice(j - 1, 1); j--; }
      for (n = j + 3; n < Math.min(a.length, j + 7); n++) if (/^(alla|allo|alle|agli|ai)$/.test(a[n])) { a[n] = { alla: "la", allo: "lo", alle: "le", agli: "gli", ai: "i" }[a[n]]; break; }
      cambiato = true;
    }
    // 3. «poi | con la salsiccia | due con la salsiccia» (19:13): la prima volta ha cominciato la frase, la seconda l'ha detta intera
    for (k = 0; k < p.length; k++) {
      j = dopo(k); if (j < 0 || p[k].length < 2 || !/^(con|col)$/.test(p[k][0])) continue;
      if (NUM[p[j][0]] != null && p[j].slice(1).join(" ") === p[k].join(" ")) via(k);
    }
    // 4. Le domande di lei non sono ordini: «vuoi due patatine» (19:13), «sei proprio con le patatine o no» (20:27), «vuole aggiunta di pomodoro» (19:26).
    //    Con un «sì» subito dopo (o un «ok» in fondo alla domanda stessa, quando l'orecchio attacca la risposta) la domanda resta com'era e vale come ordine;
    //    se no si toglie: la risposta del cliente arriva nel pezzo dopo. Prima «vuoi anche le patatine | no» scriveva le patatine.
    //    («con patatine o solo panino» resta com'è: ci pensa soloPanino, più sotto.)
    for (k = 0; k < p.length; k++) {
      var f = p[k]; if (!f.length) continue;
      var v = VUOI_0101.test(f[0]) ? 1 : /^(la|le|lo|li|ne|ci)$/.test(f[0]) && VUOI_0101.test(f[1] || "") ? 2 : 0;
      var ono = f.length >= 3 && f[f.length - 2] === "o" && f[f.length - 1] === "no";
      if ((!v && !ono) || f.some(function (w, i) { return i > 0 && w === "o" && f[i + 1] === "solo"; })) continue;
      j = dopo(k);
      if ((j >= 0 && SI_0101.test(p[j][0])) || (!ono && f.length > 2 && SI_0101.test(f[f.length - 1]))) continue;      // ha detto di sì: resta com'era
      via(k);
    }
    // 5. Lei ricontrolla: «dei nuggets | … | dei nuggets ok» (20:27), «e una cotto salsiccia bianca alta | quattro salsiccia | giusto» (19:52). Un pezzo che non
    //    dice niente di nuovo rispetto a uno dei due pezzi pieni prima, seguito da «giusto» (o che finisce con «ok» o «giusto»), è un controllo e non una riga in più.
    //    Se dentro c'è un numero da due in su NON si tocca: la quantità ridetta da lei serve più sotto a capire se erano due ordini («due margherite | due
    //    margherite | allora quattro margherite giusto» sono quattro). Un caso solo: «quattro» davanti alla parola che prima veniva dopo «cotto» è «cotto» risentito.
    for (k = 1; k < p.length; k++) {
      var g = p[k]; if (!g.length) continue;
      var coda = g.length > 1 && /^(ok|giusto)$/.test(g[g.length - 1]); j = dopo(k);
      if (!coda && !(j >= 0 && p[j].length <= 2 && p[j][0] === "giusto")) continue;
      var corpo = coda ? g.slice(0, -1) : g, mie = piene(corpo), a1 = prima(k), a2 = a1 >= 0 ? prima(a1) : -1;
      var numeri5 = corpo.filter(function (w) { return NUM[w] >= 2; });
      if (numeri5.length) {
        var q5 = corpo.indexOf("quattro"), dopoQ = q5 >= 0 ? corpo[q5 + 1] : "";
        if (numeri5.length !== 1 || numeri5[0] !== "quattro" || !dopoQ || a1 < 0 || !p[a1].some(function (w, i) { return w === "cotto" && p[a1][i + 1] === dopoQ; })) continue;
      }
      if ((a1 >= 0 && dentro(mie, p[a1])) || (a2 >= 0 && dentro(mie, p[a2]))) via(k);
    }
    // 6. «… una cotto salsiccia bianca alta | … | giusto | sì | bianca» (19:52): «bianca» da sola, poco dopo che è stata detta di una pizza, è ancora il controllo
    //    di lei, non una pizza bianca in più. Dopo una domanda con due scelte («bianca o rossa», «col pomodoro o bianca») invece è la risposta del cliente: resta.
    for (k = 1; k < p.length; k++) {
      if (p[k].length !== 1 || !/^(bianca|rossa|bianche|rosse)$/.test(p[k][0])) continue;
      for (j = k - 1, n = 0; j >= 0 && n < 4; j--) {
        if (!p[j].length) continue; n++;
        if (p[j].length > 1 && p[j].indexOf(p[k][0]) >= 0) { if (p[j].indexOf("o") < 0) via(k); break; }
      }
    }
    // 7. «io volevo una piadina paci | stasera purtroppo facciamo solo pizze e burger» (19:36; il 30/12 a pranzo «facciamo solo piadine e burger»): è lei che dice
    //    che cosa si fa oggi. La frase non è un ordine, e la cosa chiesta subito prima, se è di un altro tipo (lo dice la parola: piadina, pizza, panino…), non si fa.
    //    Solo se in quel pezzo c'è una cosa sola: se ce ne sono due resta tutto e la toglie lei a mano.
    for (k = 0; k < p.length; k++) {
      var h = p[k], q7 = -1;
      for (j = 0; j + 2 < h.length; j++) if (/^(facciamo|abbiamo|sono)$/.test(h[j]) && /^(solo|soltanto)$/.test(h[j + 1]) && TIPI_0101[h[j + 2]] && /[ei]$|^burger$|^hamburger$/.test(h[j + 2])) { q7 = j; break; }
      if (q7 < 0) continue;
      var fatte = {}, fin = q7 + 2;
      while (fin < h.length && (TIPI_0101[h[fin]] || /^(e|ed|o)$/.test(h[fin]))) { if (TIPI_0101[h[fin]]) fatte[TIPI_0101[h[fin]]] = 1; fin++; }
      if (h.length - fin > 2) { p[k] = h.slice(fin); cambiato = true; } else via(k);
      for (j = prima(k), n = 0; j >= 0 && n < 4; j = prima(j), n++) {
        var tipi = p[j].filter(function (w) { return TIPI_0101[w]; }); if (!tipi.length) continue;
        var cose = p[j].filter(function (w) { return NUM[w] != null || /^(un|uno|una|un')$/.test(w); }).length;
        if (cose <= 1 && tipi.every(function (w) { return !fatte[TIPI_0101[w]]; })) via(j);
        break;
      }
    }
    // 8. «due pizze bianche | con prosciutto cotto | e verdure grigliate» (19:36): dopo un pezzo che comincia con «con», «e» più un ingrediente e nient'altro
    //    è la stessa lista che va avanti, non un'altra pizza. (Con un numero o «una» davanti resta un'altra: «con la salsiccia | e una coca».)
    for (k = 1; k < p.length; k++) {
      var e8 = p[k], c8 = prima(k); if (c8 < 0 || e8.length < 2 || e8.length > 5 || !/^(e|ed)$/.test(e8[0]) || !/^(con|col|coi)$/.test(p[c8][0])) continue;
      var r8 = e8.slice(/^(il|lo|la|i|gli|le|l')$/.test(e8[1]) ? 2 : 1);
      if (!r8.length || !trova(r8, 0).some(function (z) { return z.v && z.v.ing && z.len === r8.length; })) continue;
      p[c8] = p[c8].concat(e8); via(k);
    }
    if (!cambiato) return tok;
    var fuori = []; p.forEach(function (x) { if (!x.length) return; if (fuori.length) fuori.push("|"); fuori = fuori.concat(x); });
    return fuori;
  }
  function formeStorte(t) {
    t = ecoUguale(vere0101(t));
    // «siamo in due, guardiamo la partita»: sono le persone. «fattura | media»: era «cottura». «quanto ci vuole per due burger? | venti minuti»: chiede solo il tempo
    var s1 = " " + t.join(" ") + " ", s2 = s1.replace(/ (?:se |che |perche |noi |tanto )*siamo in (?:due|tre|quattro|cinque|sei|sette|otto|dieci)(?= (?!pizze|\|))/g, " siamo qui").replace(/ \| (?:fattura|fatture|coltura|cultura|pottura|dottura) (?=(?:\| )?(?:media|medio|al sangue|ben cott|tutt[ei] (?:e due )?(?:media|al sangue|ben)|quell[oa] col|il (?:dodi|classic)|i (?:dodi|classic)))/g, " | cottura ")
      .replace(/ (?:quanto|quanti minuti|che tempi|quanto tempo)(?: c' ?e'?| ci)? (?:vuole|vogliono|mettete|metti|da aspettare|di attesa|aspetto|si aspetta) (?:(?:per|a fare|da aspettare per|di attesa per) )(?:due|tre|quattro|cinque|sei|un po di|qualche) (?:burger|hamburger|pizze|piadine|panini|pizza)(?: (?!\||e |con |una |due )\S+){0,3} (?=\| (?:(?:guarda|circa|ci vogliono|ci vuole|sono|sui|un|una|eh|adesso|minimo|almeno) )*(?:dieci|quindici|venti|venticinque|trenta|quaranta|mezz|ora |tre quarti))/g, " ok ");
    // il respiro in mezzo al nome («quattro | stagioni», «Coca | zero»), la parola doppia («una quattro quattro formaggi») e il «una» che l'orecchio perde («…e bufala con pomodorini», «salsiccia e cipolla e salsiccia e friarielli»)
    s2 = s2.replace(/ quattro \| (stagioni|formaggi)(?= )/g, " quattro $1").replace(/ (coca|coche) \| zero(?= (?:\||e |per |alle |grazie |$)| ?$)/g, " $1 zero").replace(/ (acqua|acque) \| (naturale|naturali|frizzante|frizzanti)(?= )(?! (?:o |\| (?:o )?(?:naturale|naturali|frizzante|frizzanti|no|si)(?: |$)))/g, " $1 $2").replace(/ (patatine) \| (fritte)(?= )/g, " $1 $2").replace(/ (mezzo|mezzi) \| (metro|metri)(?= )/g, " $1 $2")
      .replace(/ (una|un|la) quattro quattro (stagioni|formaggi)(?= )/g, " $1 quattro $2").replace(/ (una|un|la|due|tre) \1 (?=\S)/g, " $1 ").replace(/ una quattro (formaggi|stagioni) ((?:.* )?)\| quattro quattro \1(?= )/, " una quattro $1 $2| quattro $1").replace(/ (piadina|piadine|insalatona|porzione|porzioni|burger|pizza|pizze|menu|birra|birre|acqua|mezzo|metro) \1(?= )/g, " $1").replace(/ \| (cotto|crudo|speck|tonno|wurstel|salsiccia) \1 (?=e |con )/g, " | $1 ")
      .replace(/ e (bufala|wurstel|tonno|speck|salsiccia|crudo|cotto|verdure|quattro formaggi) (?=con (?:(?:le|la|il|i|lo|l') )?(?!patatine e coca)[a-z]+ )/g, function (m, x, pos, tt) { return / (?:con|senza)(?: (?:le|la|il|i|lo|l'))?(?: \S+){0,2} $/.test(tt.slice(0, pos) + " ") && !/ (?:una|un|due|tre) \S+ e \S+ $/.test(tt.slice(0, pos) + " ") ? m : " e una " + x + " "; })
      .replace(/ (salsiccia|crudo|cotto|speck|wurstel|tonno|bufala) ((?:(?!\||una |un |due |tre |quattro )\S+ ){1,5}?)e \1 (?=e |con |\||$)/g, " $1 $2e una $1 ");
    // «una diavola ce l'avete senza glutine? | no | ah, allora una diavola normale»: la prima era solo la domanda
    s2 = s2.replace(/ (?:un|una|due|tre|quattro) ((?:(?!\||una |un |due )\S+ ){1,4}?)((?:ce )?l[aeo]?' ?(?:avete|hai|avreste)|ce l[aeo] (?:avete|hai)|l[aeo] (?:fate|fai|potete fare|puoi fare)|si puo (?:avere|fare)) ((?:anche )?(?:senza glutine|senza lattosio|integral[ei]|al kamut|di kamut|gluten free|al carbone|ai cereali|con l' ?impasto integrale))(?= \| (?:(?:eh|ah|guardi|guarda|mi dispiace|purtroppo) )*(?:no|purtroppo|non) )/g, " $2 $3")
      // «una patatina grande | la porzione è unica | ah ok, allora due porzioni»: due, non una più due
      .replace(/ (?:(?:un|una|le|delle|e) )*patatin[ae](?: fritt[ae])? (?:grand[ei]|maxi|piccol[ae]|medi[ae]|dopp[ie]a?|abbondant[ei]) \| ((?:(?!\|)\S+ )*?(?:porzione|misura|grandezza)(?: (?!\|)\S+)*?(?: unica| una sola| sempre quella| quella| sola)?) \| ((?:(?:ah|eh|ok|allora|va bene|si|bene|dai|facciamo|fammene|fanne|me ne fai|dammene|dimmene) )*)(un|una|due|tre|quattro)(?: porzion[ei])?(?: di patatine(?: fritte)?)?(?= (?:\||e |per |grazie |$)| ?$)/g, function (m, x, y, n) { return / (?:unica|una sola|sola|sempre quella|quella)$/.test(" " + x) || /(?:^| )(?:abbiamo|c' ?e'?|facciamo|e'?|esiste) (?:solo |soltanto )?(?:una|quella)(?: sola)? (?:porzione|misura|grandezza)/.test(x) ? " | " + n + " porzion" + (NUM[n] > 1 ? "i" : "e") + " di patatine fritte" : m; })
      // «classic senza salsa, con patatine? | no, solo panino»: le ha chieste lei
      .replace(/ con (?:le )?(?:patatine|patate|anelli|crocchette|fritto)(?: fritte)?(?: e (?:la )?(?:bibita|coca|bevanda|da bere|fanta))? \| (?=(?:no )+(?:grazie )?(?:sol[oi]|soltanto|solamente|senza) (?:(?:il|i|un) )?(?:panin[oi]|burger|quello|patatine|niente)(?= ))/g, " | ")
      // «ho ordinato due margherite a nome Paolo | sì | volevo aggiungere una diavola», «avevo ordinato una pizza, volevo sapere se è pronta»: quello è già fatto
      .replace(/ (?:ho|avevo|abbiamo|avevamo|aveva|ha)(?: (?:gia|appena|prima))* (?:ordinato|prenotato|preso|chiesto)(?: (?:prima|poco fa|gia|io|stamattina|oggi))* (?:un|una|uno|due|tre|quattro|cinque|sei|sette|otto|dieci|delle|dei) ((?:(?!\||volevo |vorrei |volevamo |posso |possiamo )\S+ )*?)(?=(?:(?:e|ma|ecco) )*(?:\| (?:(?:si|ok|dimmi|certo|mi dica|bene|ah|va bene|come ti chiami|a che nome|a nome \S+|NOME|esatto) ?)*){0,3}(?:\| )?(?:(?:e|ecco|ok|allora|niente|scusa|scusi|ma) )*(?:volevo|vorrei|volevamo|vorremmo|posso|possiamo|mi puoi|puoi|si puo|riesci a|riuscite a|e'? gia|e'? pront|sono pront|e'? possibile) ?(?:(?:solo|gia|dirmi|sapere|chiedere|chiederti|chiedervi|capire) )*(?:aggiunger|aggiung|metter|sapere|se (?:e|era|sono|erano|posso|si)|a che punto|quando|quanto|cambiar|spostar|anticipar|posticipar|annullar|disdir|togliere|pront|[ae] ))/g, function (m, x) { return " ho ordinato prima " + ((/ (a nome \S+) /.exec(" " + x) || [])[1] ? /(a nome \S+) /.exec(x)[1] + " " : ""); });
    // «il mezzo metro margherita quanto viene? | quindici euro | allora un mezzo metro margherita»: chiede il prezzo, poi lo ordina (prima spariva, zitto)
    if (/ (?:quanto|quant') /.test(s2) && / metr[oi] /.test(s2)) { var pq = s2.trim().split(" | "); for (k = 0; k + 1 < pq.length; k++) if (/(?:^| )(?:quanto|quant') ?(?:viene|vengono|costa|costano|fa|fanno|e'?|sta)(?: |$)/.test(pq[k]) && / mezz[oi] metr[oi] /.test(" " + pq[k] + " ") && pq.slice(k + 1).some(function (x) { return /(?:^| )(?:un|uno|due|tre|il|quello) mezz[oi] metr[oi](?: |$)/.test(x) && !/(?:^| )(?:quanto|quant')(?: |$)/.test(x); })) pq[k] = "quanto costa"; s2 = " " + pq.join(" | ") + " "; }
    // «patatine per i Chicken»: il burger è quello, con le patatine
    s2 = s2.replace(/ (?:(?:e|ok|allora|si|le) )*(patatine|patate|anelli|crocchette)(?: fritte)? (?:per|con|solo per|solo con) (i|gli|il|lo|tutti e due i|entrambi i) (chicken|dodi|classic|veggie)(?: burger)?(?= (?:\||e |si |ok |$)| ?$)/g, " $2 $3 con $1");
    if (s2 !== s1) t = s2.split(" ").filter(Boolean);
    t = pauseUnite(t); var s = " " + t.join(" ") + " ", k, j, m; if (/ patatine (?:per (?:(?!\|)\S+ ){1,3})?\| (?:(?!\|)\S+ )*?(?:pizz[ae]|porzion[ei])(?: (?:(?:alle|con|con le|di|da) )?patatine)? (?:o |\| si )/.test(s)) { t = porzioneOPizza(t); s = " " + t.join(" ") + " "; }
    s = s.replace(/ (due|tre|quattro|cinque|sei|sette|otto|nove|dieci) \1 (?!formaggi|stagioni|\||porzion|e )(?=\S)/g, " $1 ").replace(/ (un[ao]|due|tre) (?:di quest[ei]|di quell[ei]|di (?:loro|esse)|delle (?:due|tre|quattro|cinque)|dei (?:due|tre|quattro)) (?=(?:con|senza|col|coi|ben|baby|alta|tagliata|bianca|doppi[ao]) )/g, " di cui $1 ")
      .replace(/ (?:(?:vuoi|volete|vuole|anche|e) )?(?:le |delle )?(patatine(?: fritte)?|anelli(?: di cipolla)?|crocchette|nuggets|mozzarelline) \| (?:(?:si|ok|allora) )*(un|una|due|tre|quattro|cinque|sei) porzion([ei])(?= )(?! di )/g, function (m, f, n, x, pos, tt) { return /(?: un| una| due| tre| quattro| con| e)$/.test(tt.slice(0, pos)) ? m : " | " + n + " porzion" + x + " di " + (/^patatine/.test(f) ? "patatine fritte" : f); })
      .replace(/ (?!\||e |con |due |tre |una |un |le |di |quattro |senza )(\S+) ((?:e )?(?:(?:vuoi|volete|vuole|anche|con) )?(?:le |delle )?patatine(?: fritte)?) \| (?=(?:(?:si|ok|allora) )*(?:un|una|due|tre|quattro|cinque|sei) porzion[ei] )/g, " $1 | $2 | ");
    if (/ coc(?:a|he) /.test(s)) s = s.replace(/ (due|tre|quattro|cinque|sei) e zero(?= (?:\||e |$|per |va bene |ok ))/g, function (m, n, pos, tt) { return / (?:alle|le|ore|per le|sono le) $/.test(tt.slice(0, pos) + " ") ? m : " " + n + " zero"; });
    // «ah ok, mangiamo piadine e burger»: i generi, al plurale e senza numero, non ordinano niente (telefonata vera del 30/12/2026)
    s = s.replace(/ (\S+) (?:(?:le|i|gli|delle|dei|solo|soltanto|anche) )?(?:piadine|panini|pizze|insalate|insalatone|burger|hamburger)(?: (?:e|o|ed|oppure) (?:(?:le|i|gli|delle|dei|anche) )?(?:piadine|panini|pizze|insalate|insalatone|burger|hamburger))+(?= (?:\||e basta|oggi|a pranzo|va bene|allora|ok|$))/g, function (m, p) { return NUM[p] != null || /^(?:altr[ei]|in|menu|con|per|nel|nei)$/.test(p) ? m : p === "|" ? " | ok" : " " + p; });
    // «ok, una piadina, come la vuoi? | cotto e formaggio | ok, una piadina cotto e formaggio»: è una (telefonata vera del 30/12/2026)
    s = s.replace(/ (un|una|due|tre) (piadin[ae]|panin[oi]|insalat[ae]|insalaton[ae]|pizz[ae]) (?:(?:e|si) )?(?:come (?:l[aeoi]|te l[aeoi]|ve l[aeoi]|gliel[aeoi]) (?:vuoi|vuole|volete|faccio|facciamo|preparo)|qual[ei]|con cosa|con che cosa|che gusto|di che tipo)((?: \|(?: (?!\|)\S+)*?){1,5}?) \| ((?:(?:ok|allora|quindi|si|va bene|perfetto|e) )*)\1 \2(?= (?!\|))/g, function (m, n, g, mezzo, t) { return " ok" + mezzo + " | " + t + n + " " + g; });
    // «…e un chicken con patatine, ok. Sono un Dodi, un chicken e una patatine»: da «sono» in poi rilegge tutto (telefonata vera del 29/12/2026)
    s = s.replace(/ (?!\||che |ci |quante |quanti |quando |allora |quindi |ripeto |come |cosa |chi |se |quelle |quelli |in |poi |e )(\S+) sono (?=(?:un|una|uno|due|tre|quattro|cinque) (?:(?!\|)\S+ ?){2,})/g, function (m, p5, pos, tt) { var poi5 = tt.slice(pos + m.length).split("|")[0].trim().split(" "), pr5 = tt.slice(0, pos + p5.length + 1).split("|").pop().trim().split(" "), num5 = function (w) { return vociIn(w).filter(function (z) { return NUM[w[z.i - 1]] != null || NUM[w[z.i - 2]] != null; }); }; var a5 = num5(poi5), b5 = num5(pr5); return a5.length >= 2 && b5.length >= 1 && b5.every(function (z) { return a5.some(function (y) { return y.nomi.some(function (n) { return z.nomi.indexOf(n) >= 0; }); }); }) ? " " + p5 + " | allora " : m; });
    // «ho ordinato prima due margherite per le otto, volevo aggiungere una Coca»: si scrive solo quello che aggiunge
    s = s.replace(/ (?:(?:ho|avevo|abbiamo|avevamo|ha) )?(?:gia |appena )?(?:ordinato|preso|prenotato|chiamato)(?: (?:prima|poco fa|gia))? ((?:(?!\||volevo |vorrei |volevamo |posso |possiamo |vorremmo )\S+ )*?)(?=(?:\| )?(?:(?:e|ecco|ok|allora|niente|scusa|scusi) )*(?:volevo|vorrei|volevamo|posso|possiamo|vorremmo|mi) (?:aggiunger\S*|aggiungi\S*|metter\S* anche) )/g, function (m, x) { var w9 = x.trim().split(" "); return vociIn(w9).some(function (z) { return NUM[w9[z.i - 1]] != null; }) ? " ho ordinato prima " + ((/ (a nome \S+) /.exec(" " + x) || [])[1] ? /(a nome \S+) /.exec(x)[1] + " " : "") : m; });
    // «due calzoni normali e uno farcito»: sono tre
    s = s.replace(/ (un|uno|due|tre|quattro) calzon[ei] (normal[ei]|classic[io]|semplic[ei]) (?:e|piu) (un[oa]?|due|tre) farcit[oi](?= )/g, function (m, a, n, b) { return " " + a + " " + (NUM[a] > 1 ? "calzoni normali" : "calzone normale") + " e " + (NUM[b] > 1 ? b + " calzoni farciti" : "un calzone farcito"); })
      .replace(/ (un|uno|due|tre|quattro) calzon[ei] farcit[oi] (?:e|piu) (un[oa]?|due|tre) (?:normal[ei]|classic[io]|semplic[ei])(?= )/g, function (m, a, b) { return " " + a + " " + (NUM[a] > 1 ? "calzoni farciti" : "calzone farcito") + " e " + (NUM[b] > 1 ? b + " calzoni normali" : "un calzone normale"); });
    // «tre calzoni… | calzoni normali o farciti? | due normali e uno farcito», «due calzoni | farciti? | uno farcito e uno normale», «| uno e uno»
    if (/ calzoni /.test(s)) s = s.replace(/ (due|tre|quattro|cinque) calzoni (?!normal|farcit|classic)((?:(?!\||calzon)\S+ )*)\| (?:(?:ok|i|li|calzoni|vuole|vuoi|volete|tutti) )*(?:normal[ei]|farcit[oi]|classic[io])(?: o (?:normal[ei]|farcit[oi]|classic[io]))? \| (?:(?:si|ok|allora|facciamo|no|beh) )*(?:(un[oa]?|due|tre|quattro) (normal[ei]|farcit[oi]) e (un[oa]?|due|tre|quattro) (normal[ei]|farcit[oi])|un[oa] e un[oa]|un[oa] per (?:tipo|sorta))(?= )/g, function (m, n, a, x, cx, y, cy) {
      if (!x) { if (n !== "due") return m; x = y = "uno"; cx = "normale"; cy = "farcito"; } if (NUM[x] + NUM[y] !== NUM[n] || cx.charAt(0) === cy.charAt(0)) return m;
      var d9 = function (q, c) { var f9 = /^f/.test(c); return NUM[q] > 1 ? q + (f9 ? " calzoni farciti" : " calzoni normali") : f9 ? "un calzone farcito" : "un calzone normale"; }; return " " + d9(x, cx) + " e " + d9(y, cy) + " " + a + "| ok"; });
    // «due menù col Chicken…, uno con la Coca e uno con la Fanta»: una Coca e una Fanta
    s = s.replace(/ (un[oa]|due|tre|quattro) con (?:la |il |le |l' ?|una )?(coca(?: zero)?|coche|fanta|sprite|acqua(?: naturale| frizzante)?|birra|moretti|ichnusa|bud|the(?: alla pesca| al limone)?) (?:e|\| (?:e )?) ?(?:l' ?altr[oa]|(un[oa]|due|tre|quattro)) con (?:la |il |le |l' ?|una )?(coca(?: zero)?|coche|fanta|sprite|acqua(?: naturale| frizzante)?|birra|moretti|ichnusa|bud|the(?: alla pesca| al limone)?)(?= )/g, function (m, a, x, b, y) { return " " + a.replace("uno", "una") + " " + x + " e " + (b || "una").replace("uno", "una") + " " + y; });
    // «una patatine, una patatine e wurstel e una porzione di patatine fritte»: la prima è la pizza, perché la porzione la dice a parte
    if (/ (?:un|una|due|tre|quattro) (?:porzion[ei] di )(?:patatine|patate)(?: fritte)? /.test(s) || / (?:una|due|tre) pizz[ae] patatine /.test(s)) s = s.replace(/ (una|due|tre) patatine (?=(?:\||una |due |tre |e una |e due |per |alle )\S*)(?!e wurstel)/g, function (m, n, pos, tt) { var qui5 = tt.slice(tt.lastIndexOf("|", pos) + 1).split("|")[0]; if (!/ porzion[ei] di (?:patatine|patate)(?: fritte)? /.test(qui5 + " ") && !new RegExp(" " + n + " pizz[ae] patatine ").test(tt)) return m; return / (?:burger|dodi|classic|chicken|veggie|menu)(?: \S+){0,4} $/.test(tt.slice(0, pos).replace(/ (?:pizzeria |da )?dodi (?=buon|ciao|salve|dimmi|\|)/g, " ") + " ") ? m : " " + n + " " + (n === "una" ? "pizza" : "pizze") + " patatine "; });
    // «le pizze le tagliate? | se lo chiede sì», «me ne tagliate tutte?» (sentito così: «me le tagliate tutte?»), «un crudo non tagliato»
    s = s.replace(/ ((?:la |il |le |i |l' ?)(?:(?!\|)\S+ ){1,3}?(?:(?:l' ?|la |lo |le |li )?(?:ho|abbiamo) finit[aoie]|(?:e'?|sono) finit[aoie]|non c' ?e'?(?: piu)?|non ce l' ?(?:ho|abbiamo)(?: piu)?)) ((?:(?:pero|ma|allora) )?(?:le|ti|vi|gli) (?:va|vanno|andrebbe) bene (?=(?:un|una|due|tre|la|il|le|i) ))/g, " $1 | $2");
    s = s.replace(/ (?:me|ce) ne tagliate tutt[ei](?= )/g, " me le tagliate tutte").replace(/ non tagliat[aeoi](?= )/g, " normale");
    // «che burger avete? | abbiamo il Dodi | il Classic | il Chicken e il Veggie | allora un Classic»: l'elenco detto a pezzi (telefonata finta, 30/12/2026)
    if (/ (?:che|quali|cosa) (?:(?:tipo|tipi) (?:di )?)?(?:burger\S*|hamburger\S*|panin[oi]|piadin[ae]|pizz[ae]|birr[ae]|bibit[ae]|insalat\S*)?[^|]*(?:avete|hai|fate|ci sono|c' e'?|avreste)[^|]* \| /.test(s)) {
      var pe = s.trim().split(" | "); for (k = 1; k < pe.length; k++) {
        var we = pe[k].split(" "), ve = vociIn(we); if (!ve.length || !/^(?:(?:si|allora|ok|dunque|guarda) )*(?:abbiamo|ho|ci sono|c' ?e'?|facciamo|teniamo) (?:anche |solo )?(?:il|la|i|le|l'|lo|gli)(?: |$)/.test(pe[k] + " ") || ve.some(function (v) { return NUM[we[v.i - 1]] != null; }) || !/ (?:che|quali|cosa) [^|]*(?:avete|hai|fate|ci sono|c' e'?|avreste)/.test(" " + pe[k - 1])) continue;
        var dette = []; ve.forEach(function (v) { dette = dette.concat(v.nomi); }); for (j = k + 1; j < pe.length; j++) { var wj = pe[j].split(" "), vj = vociIn(wj), pos9 = 0; if (!vj.length || !vj.every(function (v) { var t9 = wj.slice(pos9, v.i).join(" "); pos9 = v.f; return /^(?:(?:e|poi|anche|il|la|i|le|l'|lo|gli|e poi) ?)+$/.test(t9) && !v.nomi.some(function (n) { return dette.indexOf(n) >= 0; }); }) || pos9 !== wj.length) break; vj.forEach(function (v) { dette = dette.concat(v.nomi); }); }
        var poi9 = pe.slice(j).some(function (x) { var w9 = x.split(" "); return vociIn(w9).some(function (v) { return NUM[w9[v.i - 1]] != null || v.nomi.some(function (n) { return dette.indexOf(n) >= 0; }); }); }); if (j > k + 1 && poi9) for (var q9 = k + 1; q9 < j; q9++) pe[q9] = "ok"; break; }
      s = " " + pe.join(" | ") + " ";
    }
    // «due birre medie | abbiamo solo in bottiglia | Moretti e Ichnusa | ok | due Ichnusa»: le marche le dice lei
    s = s.replace(new RegExp(" \\| ((?:(?:no|si|guarda|le|la|ok) )*(?:abbiamo|ho|ci sono|c' ?e'?) (?:solo )?(?:quell[ae] |la |le )?(?:in|da) bottiglia) \\| (" + BIRRE9 + " (?:e|o) " + BIRRE9 + ")(?= \\|)", "g"), function (m, a, b, pos, tt) { return new RegExp(" " + BIRRE9 + " ").test(tt.slice(pos + m.length)) ? " | " + a + " " + b : m; });
    // «pizza al taglio ne avete? | no | solo tonda e mezzo metro» (sentito «solo tonno»)
    if (/ taglio /.test(s)) s = s.replace(/ solo tonn[oai] e (?:(?:il|i|al) )?(mezz[oi] metr[oi])(?= )/g, " solo tonda e $1");
    // «due piadine | una crudo crudo e rucola e una cotto»: la seconda volta dice cosa c'è dentro
    s = s.replace(/ (un|una|uno|due|tre) (crudo|cotto|speck|salsiccia|tonno|bufala|stracchino|wurstel|funghi|verdure) \2 (?=(?:e|con) )/g, " $1 $2 ");
    // «senza lattosio si può? | sì | con mozzarella senza lattosio»
    s = s.replace(/ (?:con|e|usiamo|mettiamo|c' ?e'?|abbiamo) (?:la )?mozzarella (?:(?:che e'?|quella) )?senza lattosio(?= )/g, " senza lattosio");
    // «due menù Dodi, uno con la Coca…»: è il burger, non il nome del locale. E se spiega «con patatine e bibita», le patatine sono quelle
    s = s.replace(/ (un|uno|due|tre|quattro|cinque) menu (?:(?:completi?|combo|col|con il|del|con) )*dodi (?!burger |classic|chicken|veggie)/g, " $1 menu dodi burger ");
    // «avete delle insalate? | sì, le insalatone, col tonno o col pollo | una col pollo»: una insalatona
    s = s.replace(/ (insalat(?:a|e|ona|one)|piadin[ae]) ((?:(?!\|)\S+ )*?(?:col|coi|con (?:il|la|le|l'|lo|i)|al|alla|all') (?!\|)(?:(?!\|)\S+ )+)\| ((?:(?:allora|ok|si|beh|bene|perfetto|mi fai|fammi|fammene|facciamo|prendo|vorrei|volevo) )*)(un|una|due|tre) ((?:col|coi|con (?:il|la|le|l'|lo|i)|al|alla|all') (?=\S))/g, function (m, g, a, t, n, c) { return / (?:un|una|due|tre|quattro) $/.test(" " + a) ? m : " " + g + " " + a + "| " + t + n + " " + (/^insal/.test(g) ? "insalatona" : n === "una" || n === "un" ? "piadina" : "piadine") + " " + c; });
    // «un mezzo metro margherita, salsiccia e funghi | tre gusti: margherita, salsiccia e funghi | esatto»: tre gusti, uno per terzo
    if (/ tre gusti /.test(s) && (s.match(/ mezz[oi] metr[oi] /g) || []).length <= 2) {
      var pt = s.trim().split(" | "); for (k = 0; k + 1 < pt.length; k++) if (/(?:^| )(?:un|uno|il) mezzo metro (?:(?:con|di|a) )?\S/.test(pt[k]) && !/ (?:meta|terzo) /.test(" " + pt[k] + " ")) { for (var g8 = 0; g8 < 2 && k + 1 < pt.length; g8++) { var wa8 = pt[k].replace(/^.*mezzo metro /, "").split(" "), wb8 = pt[k + 1].split(" "), pos8 = 0, lb8 = vociIn(wb8); if (vociIn(wa8).length >= 3 || !lb8.length || !lb8.every(function (v) { var t8 = wb8.slice(pos8, v.i).join(" "); pos8 = v.f; return /^(?:(?:e|con|poi) ?)*$/.test(t8); }) || pos8 !== wb8.length) break; pt[k] += " " + pt[k + 1]; pt.splice(k + 1, 1); }
        for (j = k + 1; j < pt.length && j < k + 4; j++) if (/(?:^| )tre gusti$/.test(pt[j])) while (j + 1 < pt.length && vociIn(pt[j + 1].split(" ")).length && !/(?:^| )(?:un|una|due|tre|per|alle)(?: |$)/.test(pt[j + 1])) { pt[j] += " " + pt[j + 1]; pt.splice(j + 1, 1); } break; }
      for (k = 0; k < pt.length; k++) { if (!(m = /^(.*(?:^| )(?:un|uno|il) mezzo metro) (?:(?:con|di|a|ai|coi|i|gusti|tre|da) )*(.+)$/.exec(pt[k])) || / (?:meta|terzo|tutto) /.test(" " + m[2] + " ")) continue;
        var wt = m[2].split(" "), vt = []; for (var it = 0; it < wt.length; it++) { var ct = trova(wt, it).filter(function (z) { return z.v || z.ing; }).sort(function (a, b) { return b.len - a.len; })[0]; if (ct) { vt.push({ i: it, f: it + ct.len }); it += ct.len - 1; } else if (!/^(?:e|con|la|il|i|le|l'|una|un|coi|col)$/.test(wt[it])) break; }
        if (vt.length !== 3 || it < wt.length) continue; var nomiT = vt.map(function (z) { return wt.slice(z.i, z.f).join(" "); }); pt[k] = m[1] + " un terzo " + nomiT.join(" un terzo ");
        for (j = k + 1; j < pt.length && j <= k + 3; j++) if (/(?:^| )tre gusti /.test(pt[j]) && nomiT.every(function (n) { return (" " + pt[j] + " ").indexOf(" " + n + " ") >= 0; })) pt[j] = "ok"; break; }
      s = " " + pt.join(" | ") + " ";
    }
    // «due mezzi metri: il primo margherita e diavola, il secondo salsiccia e friarielli e quattro formaggi»: uno così e uno così
    if (/ mezzi metri /.test(s) && / primo /.test(s) && / secondo /.test(s)) s = s.replace(/ (?:e )?(?:il )?primo (?:(?:lo faccio|fallo|fammelo|e'?|con|di|a) )*(?!\||per |e )/g, " uno ").replace(/ (?:e )?(?:il )?(?:secondo|terzo|quarto) (?:(?:lo faccio|fallo|fammelo|e'?|con|di|a) )*(?!\||per |e )/g, " e uno ");
    // «una baby col wurstel e una sottile ai porcini», «una alta ai quattro formaggi»: com'è fatta, detto prima del nome
    s = s.replace(/ (un[ao]?|due|tre|quattro) (?:pizz[ae] )?(baby|sottil[ei]|alt[ae]|ben cott[ae]|tagliat[ae]) (ai|agli|alle|alla|al|coi|col|con (?:il |i |la |le |gli |l' ?)?) ?((?:quattro )?[a-z']+)(?= (?:\||e |per |una |due |tre |poi |$))/g, function (m, n, come, p, x) {
      var w = x.split(" "), c = trova(w, 0).filter(function (z) { return z.v && !z.v.soloIng && z.v.cat === "pizza" && z.len === w.length; })[0]; return c ? " " + n + " " + x + " " + come : m; });
    s = s.replace(/ (tutt[ie](?: e (?:due|tre|quattro|cinque))?) menu(?= \|)/g, " $1 in menu");
    // LA RISPOSTA CORREGGE LA DOMANDA (serie dei burger, 30/12/2026): «un'acqua | frizzante? | naturale», «una birra | Moretti? | Ichnusa», «con cipolla | quale cipolla? | quella caramellata»
    if (/ acqu[ae] /.test(s)) for (k = 0; k < 3; k++) s = s.replace(/ (acqu[ae] (?:(?!\||natural|frizzant|gassat|liscia)(?!un[ao]? |due |tre )\S+ ){0,2})\| ((?:(?:ok|e|la|vuole|vuoi|allora) )*)(?:natural[ei]|frizzant[ei]|gassat[ae]|liscia) \| ((?:(?:no|eh|beh|mah|meglio|allora|facciamo) )*)(natural[ei]|frizzant[ei]|gassat[ae]|liscia)(?= (?:\||per |alle |grazie|ok|va bene|$))/g, " $1| $4");
    if (/ birr[ae] /.test(s)) s = s.replace(new RegExp(" (birr[ae] (?:(?!\\||" + BIRRE9 + ")(?!un[ao]? |due |tre )\\S+ ){0,2})\\| (?:(?:ok|la|una|va bene|allora) )*" + BIRRE9 + "(?: va bene)? \\| (?:(?:eh|beh|mah|meglio|allora|facciamo|la|una) )*(" + BIRRE9 + ")(?= (?:\\||per |alle |grazie|ok|va bene|$))", "g"), " $1| $2");
    s = s.replace(/^(.*) cipolla (?!caramellata|sotto|cruda|rossa)((?:(?!cipolla ).)*?)\| (?:(?:ok|ma|e) )*(?:(?:che|quale) cipolla|cipolla (?:quale|come)|quale|(?:la )?(?:cipolla )?(?:sotto aceto|caramellata|cruda|rossa) o (?:quella )?(?:sotto aceto|caramellata|cruda|rossa)) \| (?:(?:quella|la|cipolla|normale) )*(caramellata|sotto aceto)(?= )/, "$1 cipolla $3 $2| ok | ok");
    // «due Dodi in menù, uno senza cipolla e uno normale»: la cipolla la toglie a uno solo (30/12/2026: spariva a tutti e due, zitto)
    s = s.replace(/ (due|tre|quattro|cinque|sei) (dodi burger|dodi|classic burger|classic|chicken burger|chicken|veggie burger|veggie) (?:in |a )?menu(?: completo| completi)? (?=(?:con (?:(?!\||un[oa] |due |tre )\S+ ){1,6}?)?(?:\| )?(?:e )?(?:un[oa]|due|tre|quattro|l' ?altro) (?:senza|con (?!la coca|la fanta|coca|fanta|sprite|la sprite|patatine|le patatine)|normal|ben |al sangue|cottura|poc|sol))/g, " $1 menu $2 ");
    // «tre menù, uno col Dodi, uno col Classic e uno col Chicken»: un menù per ciascuno (30/12/2026: ne contava sei)
    s = s.replace(/ (due|tre|quattro|cinque) menu (?:\| )?((?:(?:e )?(?:un[oa]|due|tre) (?:col|coi|con il|con i|con|di|del|da) (?:dodi|classic|chicken|veggie)(?: burger)? (?:\| )?){2,5})(?!(?:e |con |tutti |le )*(?:patatine|patate|nuggets|anelli|burger))/g, function (m, n, x) { var t0 = 0; x.replace(/(?:^| )(un[oa]|due|tre) (?:col|coi|con|di|del|da) /g, function (y, a) { t0 += NUM[a]; return y; }); return t0 !== NUM[n] ? m : " " + x.replace(/(^| )(un[oa]|due|tre) (?:col|coi|con il|con i|con|di|del|da) (?=dodi|classic|chicken|veggie)/g, function (y, sp, a) { return sp + (NUM[a] === 1 ? "un" : a) + " menu "; }); });
    // «un Dodi doppio… | doppia svizzera? | sì, doppia»: una svizzera in più
    if (/ (?:dodi|classic|veggie|chicken)(?: burger)? doppi[oa] /.test(s)) s = s.replace(/ (dodi|classic|veggie|chicken)( burger)? doppi[oa](?= (?:\||in |con |e |senza |per |$))/g, " $1$2 con doppia svizzera").replace(/ \| (?:(?:quindi|cioe|ok) )*doppi[ao] (?:svizzera|carne|hamburger|polpetta) \| (?:(?:si|esatto|certo|ok) )+(?:doppi[ao](?: (?:svizzera|carne|hamburger))? )?/g, " | ok | si ").replace(/ con doppia svizzera ((?:(?!\|)\S+ )*)\| (?:(?:quindi|cioe|ok) )*doppi[ao] (?:svizzera|carne|hamburger|polpetta)(?= )/g, " con doppia svizzera $1| ok");
    // PIZZE CON TANTE MODIFICHE (serie del 30/12/2026)
    // «una piadina col cotto e una con la salsiccia»: anche la seconda è una piadina (diventava una pizza, zitto)
    if (/ piadin[ae] /.test(s)) s = " " + s.trim().split(" | ").map(function (x) { if (/(?:^| )(?:due|tre|quattro|cinque|sei) piadine (?:(?:da portare via|per favore|allora|cioe) )*(?:un|una|due|tre) /.test(x)) return x; var w = x.split(" "), cat9 = null, out = []; for (var a = 0; a < w.length; a++) { if (/^piadin[ae]$/.test(w[a])) cat9 = "piadina"; else if (/^(?:pizz[ae]|burger|hamburger|panin[oi]|dodi|chicken|classic|veggie|calzon[ei]|mezz[oi]|insalaton[ae]|menu|porzion[ei])$/.test(w[a])) cat9 = null;
      else if (NUM[w[a]] != null && !/^(?:con|coi|col|alla|alle|al|ai|agli|allo|all')$/.test(w[a + 1] || "") && trova(w, a + 1).some(function (z) { return z.v && !z.v.soloIng && !z.v.ing; })) cat9 = null;
      out.push(w[a]); if (cat9 === "piadina" && /^(?:una|due|tre|un' altra|altra)$/.test(w[a]) && /^(?:con|coi|col)$/.test(w[a + 1] || "") && !/^(?:cui|di)$/.test(w[a - 1] || "") && !/^(?:due|tre|quattro|cinque|sei) piadine(?: |$)/.test(x)) out.push(NUM[w[a]] > 1 ? "piadine" : "piadina"); } return out.join(" "); }).join(" | ") + " ";
    // «le piadine le tagliamo a metà? | sì»
    s = s.replace(/ \| ((?:(?:e|ok|allora) )*)(?:le |la |i |il |l' ?)(?:piadin[ae]|pizz[ae]|panin[oi]) (?:(?:le|la|li|lo|te le|ve le|te la|gliel[ae]) )?(?:tagliamo|taglio|tagliate|tagliata|tagliati|tagliato|vol(?:ete|e|i) tagliat[aeio]|vuo(?:le|i) tagliat[aeio])(?: (?:a meta|in due|in quattro|a spicchi|in mezzo))?(?= \|)/g, " | $1le vuoi tagliate").replace(/ tagliat([aeio]) (?:a meta|in mezzo)(?= )/g, " tagliat$1");
    // «il crudo lo metto a fine cottura | sì», «la bufala la metto dopo»
    s = s.replace(/ (il|la|lo|le|i|l') ?([a-z']+) (?:l[oaei]) (?:metto|mettiamo|aggiungo|aggiungiamo|mettete|metti|lascio) (?:a fine cottura|dopo cottura|fuori cottura|a crudo|dopo|alla fine|in uscita)(?= )/g, " $1 $2 a fine cottura");
    // «il pomodoro sopra il calzone non lo metto»: spiega
    s = s.replace(/ \| ((?:(?:no|ma|guarda|eh|ok) )*)(?:il|la|lo|le|i|l') ?[a-z']+ (?:(?:sopra|sul|sulla|sull'|dentro|fuori|nel|nella|di|al|alla) ?(?:(?:il|la|al|alla|nel|nella|l') ?)?[a-z']+ ){0,2}non (?:l[oaei]|ce l[oaei]|ci|si) (?:metto|mettiamo|va|vanno|mette|facciamo)(?: (?:mai|di solito|noi))*(?= \|)/g, " | ok");
    // «un calzone senza pomodoro fuori | … non lo metto»: non c'è mai stato
    s = s.replace(/ (calzon[ei](?: (?:farcit[oi]|normal[ei]))?) senza (?:il )?pomodoro (?:fuori|sopra|di sopra)(?= )/g, " $1");
    // «con la mozzarella quella di verdure? | no, con lo stracchino»
    s = s.replace(/ \| (?:(?:ok|e|ma) )*con (?:la |il |lo |le |i |l' ?)?([a-z']+) quell[ao] (?:con le|con la|con il|con i|con|di|coi|col|ai|al|alle|alla) ?[a-z']+(?: [a-z']+)? \| (no|si|ok|certo)(?: grazie)?(?: con (?:la |lo |il |le |i |l' ?)?([a-z']+))?(?= )/g, function (m, x, r, y) { return y ? " | con " + y : /^no/.test(r) ? " | ok" : " | con " + x; });
    // «champignon al posto dei porcini»
    s = s.replace(/ (?:funghi )?champignon(?= )/g, " funghi");
    // «una zola e pere | le pere non le ho, zola e noci? | sì, zola e noci»: al suo posto
    s = s.replace(/ (un[ao]) ([a-z']+) e ([a-z']+) ((?:(?!\|)\S+ ){0,6}?)\| ((?:(?:no|eh|ah|guarda|mi dispiace|purtroppo) )*)(?:(?:le|la|il|i|lo|l'|gli) ?)?\3 (?:non (?:l[eaio]|ce l[eaio]|ce l') ?(?:ho|abbiamo|teniamo)|non (?:c' ?e'?|ci sono)|(?:sono |e'? )?finit[aeio])(?: (?:pero|ma|se vuoi|se vuole|abbiamo|ho|c' ?e'?|solo))* (?:\| )?((?:(?!\|)\S+ ){1,4})\| (?:(?:si|ok|va bene|allora|perfetto|benissimo|quella|dai) )*((?:(?!\|)\S+ ){0,4})(?=\||$)/g, function (m, n, x, y, coda, pre, alt, ris) {
      alt = alt.trim().replace(/^(?:la|una|il|un) /, "").replace(/ (?:va bene|ti va|le va|si|ok)$/, ""); if (trova([y], 0).length) return m; var a = vociIn(alt.split(" ")), b = trova(alt.split(" "), 0).filter(function (z) { return z.v && z.v.cat === "pizza" && z.len === alt.split(" ").length; })[0]; if (!b && !(a.length && a[0].i === 0 && /^[a-z']+ (?:e|con) [a-z']+$/.test(alt))) return m; ris = ris.trim().replace(/^(?:la|una|il|un) /, ""); if (ris && ris !== alt && ris !== "va bene" && ris !== "grazie") return m; return " " + n + " " + alt + " " + coda + "| ok | ok "; });
    // «due classici e uno col pollo», «un panino di pollo», «un burger vegetariano» (30/12/2026: sparivano, zitti)
    if (!/ calzon/.test(s)) s = s.replace(/ classici(?= )/g, " classic");
    s = s.replace(/ (?:cheese ?burger|cisburger|cis burger)(?: con (?:il )?(?:formaggio|cheddar))?(?= )/g, " hamburger con cheddar");
    // «due panini, uno col pollo e uno normale»
    s = s.replace(/ (due|tre) (?:panini|hamburger|burger) (?:\| )?((?:un[oa]?|due) (?:col pollo|di pollo|con pollo|chicken|classic|dodi|veggie)) (?:e )?(un[oa]?|due) (?:normal[ei]|semplic[ei])(?= )/g, function (m, n, a, b) { return " " + a + " e " + b.replace("uno", "un") + " hamburger"; });
    s = s.replace(/ (un|uno|due|tre|quattro|cinque|sei) (?:(?:panin[oi]|burger|hamburger) )?(?:col|con il|con|di|al) pollo(?= )(?! fritto)/g, function (m, n) { return " " + (n === "uno" ? "un" : n) + " chicken"; }).replace(/ (un|uno|due|tre|quattro) (?:panin[oi]|burger|hamburger) (?:vegetarian[oi]|vegetal[ei]|vegan[oi]|senza carne)(?= )/g, function (m, n) { return " " + (n === "uno" ? "un" : n) + " veggie"; });
    // UNA COSA PARTICOLARE PER TELEFONATA (serie del 30/12/2026)
    // «avete la pizza con la salsiccia e i friarielli? | certo | allora due di quelle e una margherita» (spariva, zitto)
    s = s.replace(/ (?:(?:ma|senti|scusa|voi) )*(?:avete|fate|hai|fai|c' ?e'?|si puo avere|esiste) (?:anche |ancora )?(?:la |una |il |un |le |i |l' ?)?((?:(?!\|)\S+ ){1,8}?)\| ((?:(?:si|certo|certamente|ok|esatto|come no|sicuro|assolutamente) (?:\| )?)+)((?:(?:allora|ok|bene|perfetto|me ne|fai|fammene|ne prendo|prendo|facciamo|vorrei|mi fai) )*)(un[ao]|due|tre|quattro|cinque) (?:di (?:quell[aeio]|quest[aeio])(?: li)?|cosi|uguali)(?= )/g, function (m, d, si, t9, n) {
      var w = d.trim().split(" "); return vociIn(w).length || trova(w, w.length - 1).length ? " ok | ok | " + t9 + n + " " + (/^(?:con|coi|col|ai|alla|alle) /.test(d) ? (NUM[n] > 1 ? "pizze " : "pizza ") : "") + d.trim().replace(/^pizza /, NUM[n] > 1 ? "pizze " : "pizza ") : m; });
    // «volevo una piadina e una pizza: la piadina cotto e fontina, la pizza ai funghi»
    s = s.replace(/ (un[ao]?) (piadina|pizza|burger|panino|insalata|insalatona|calzone|mezzo metro) e (un[ao]?) (piadina|pizza|burger|panino|insalata|insalatona|calzone|mezzo metro) (?:\| )?(?:il|la|l') ?\2 ((?:(?!\||(?:il|la) (?:piadina|pizza|burger|panino|insalata|insalatona|calzone|mezzo) )\S+ )+)(?:\| )?(?:e )?(?:il|la|l') ?\4 (?=\S)/g, " $1 $2 $5e $3 $4 ");
    // «una speck e brie, ah no, il brie non ce l'avete: una speck e zola»
    s = s.replace(/ un[ao] ([a-z']+) (?:e )?([a-z']+) (?:\| )?(?:(?:ah|eh|no|anzi|scusa|gia) (?:\| )?)+(?:(?:il|la|lo|le|i|l') ?)?\2 non (?:ce l' ?(?:avete|hai|abbiamo|ha)|c' ?e'?|l[aoei] (?:avete|fate|hai)|ce n' ?e'?)(?: piu)? (?:\| )?(?=(?:(?:allora|facciamo|ok|quindi) )*un[ao] )/g, " ");
    // «…una bufala. E una bufala. | margherita, diavola, bufala»: l'ha detta a qualcuno e poi ripetuta, lei ne conta una
    s = s.replace(/ una ((?:quattro )?[a-z']+) (?:\| )?e una \1 \| ((?:(?!\|)\S+ )*)(?=\||$)/g, function (m, x, r) { var w = r.trim().split(" "), l = vociIn(w), vx = trova(x.split(" "), 0).filter(function (z) { return z.v && !z.v.soloIng && z.v.cat === "pizza" && z.len === x.split(" ").length; })[0]; return vx && l.length >= 2 && l.filter(function (v) { return v.nomi.indexOf(vx.v.n) >= 0; }).length === 1 && l.every(function (v) { var n = NUM[w[v.i - 1]]; return n == null || n === 1; }) ? " una " + x + " | " + r : m; });
    // «un menù Dodi e un menù Classic con patatine e due Coche»: le bibite sono due, le patatine anche
    s = s.replace(/ (un menu (?:(?!\||con |un menu |due )\S+ )+(?:e |\| e |\| )un menu (?:(?!\||con |un menu |due )\S+ )+)con (?:le )?(patatine(?: fritte)?|crocchette|anelli di cipolla) e due (?=(?:coche|coca|fanta|sprite|birre|acque|the|bibite)(?: |$))/g, function (m, a, f) { return " " + a + "con due " + f + " e due "; });
    // «mi fai la sua solita margherita senza basilico»: è una (spariva, zitto)
    s = s.replace(/ (?:la|il|una|un) (?:(?:mia|sua|nostra|tua|vostra|loro) )?solit[ao] (?:pizza )?(?=(\S+)(?: (\S+))?)/g, function (m, a, b) { return trova([a, b || ""].filter(Boolean), 0).some(function (z) { return z.v && !z.v.soloIng; }) ? " una " : m; });
    // «le margherite: due normali, una senza mozzarella e una ben cotta»: sono quelle quattro
    s = s.replace(/ (due|tre|quattro|cinque|sei|sette|otto|nove|dieci) (?!pizz)([a-z']+) ((?:(?!le |i )\S+ ){0,8}?)(?:\| )?(?:e )?(?:le|i) ([a-z']+) (?:\| )?((?:un[ao]|due|tre|quattro|cinque) (?:normal[ei]|classic(?:a|he)|con|senza|col|coi|ben cott[ae]|poco cott[ae]|alt[ae]|sottil[ei]|baby|tagliat[ae]|bianc(?:a|he)) (?:(?!\|)\S+ )*?)(?=\||$)/g, function (m, n, x, mezzo, y, br) { var a = trova([x], 0).filter(function (z) { return z.v && z.v.cat === "pizza"; })[0], b = trova([y], 0).filter(function (z) { return z.v && z.v.cat === "pizza"; })[0]; if (!a || !b || a.v.n !== b.v.n) return m; var tot = 0; br.replace(/(?:^| )(un[ao]|due|tre|quattro|cinque) /g, function (q, z) { tot += NUM[z]; return q; }); return tot > NUM[n] ? m : " " + n + " " + x + " " + br + (mezzo ? (/^(?:e|\|) /.test(mezzo) ? "" : "e ") + mezzo : ""); });
    // «tagliate tutte per favore», «me le tagli tutte?»: tutte
    s = s.replace(/ \| ((?:(?:e|ok|si|anche|poi|allora) )*)(?:(?:me le|le|mi) )?(?:tagliate|tagliatele|tagliamele|tagliatemele|tagli|tagliale) tutte(?: e (?:due|tre|quattro|cinque|sei))?((?: (?:per favore|grazie|per cortesia|se puoi|mi raccomando))*)(?= \|| ?$)/g, " | $1tutte tagliate");
    // «le diavole una cipolla» (l'orecchio perde il «con»), «due Coche non ce l'avete» (lo dice lui: non le ordina)
    s = s.replace(/ (le|i) ([a-z']+) (un[ao]|due) (cipolla|olive|funghi|rucola|grana|cotto|crudo|speck|tonno|patatine|wurstel|salsiccia|acciughe|capperi|zola|brie|noci|verdure)(?= (?:\||e )|$)/g, function (m, a, x, n, y) { return trova([x], 0).some(function (z) { return z.v && z.v.cat === "pizza"; }) ? " " + a + " " + x + " " + n + " con " + y : m; })
      .replace(/ \| (?:(?:ah|no|ok|eh) )*(?:(?:un[ao]?|due|tre|il|la|le|i) )?(?:(?!\|)\S+ ){1,3}non (?:ce l' ?avete|ce l' ?hai|l[aei] avete|l[aei] hai)(?: piu)?(?= \|)/g, " | ok");
    // «una margherita va bene? | sì dai, margherita, con un po' di salamino»: la stessa
    s = s.replace(/ (una) (\S+) va bene \| ((?:si|ok|dai|certo|va bene) (?:(?:dai|certo|va bene|la|una) )*)\2 (?=(?:con|col|coi|senza) )/g, " ok | una $2 ");
    // «con la salsiccia mettici i funghi», «sulla margherita mi metti le olive»: un'aggiunta a quella
    s = s.replace(/ (?:con|sulla|sul|nella|nel|alla|al|su) (?:la |il |l' ?)?([a-z']+(?: formaggi| stagioni)?) (?:mi |ci )?(?:mettici|mettimi|metti|mettete|aggiungi|aggiungici|aggiungimi|aggiungete) (?:anche |pure )?((?:la|il|i|le|lo|gli|un po di|delle|dei|del) \S+)(?= )/g, function (m, x, y) { return trova(x.split(" "), 0).some(function (z) { return z.v && z.v.cat === "pizza" && !z.v.soloIng; }) ? " la " + x + " con " + y : m; });
    // «patatine, la pizza? | sì, la pizza»
    if (/ patatine (?:\| )?(?:(?:intendi|dici|intende) )?(?:la )?pizza (?:con le patatine )?\| (?:si|esatto|certo)(?: \|)?(?: (?:la )?pizza)? /.test(s)) s = s.replace(/ (una|due|tre|quattro) patatine(?= (?:\||una |due |tre |e |per |alle ))(?! (?:e |\| )?wurstel)/, " $1 pizza patatine").replace(/ patatine (?:\| )?(?:(?:intendi|dici|intende) )?(?:la )?pizza (?:con le patatine )?\| (si|esatto|certo)(?: \|)?(?: (?:la )?pizza)?(?= )/, " | $1");
    // «cottura? | due medie e uno ben cotto»: con un burger solo in ballo sono i suoi
    s = s.replace(/ (?:\| )?((?:(?:e|la|che|come) )*(?:cottura|cotture)(?: (?!\|)\S+){0,3}) \| ((?:(?:allora|facciamo|beh) )*)(un[oa]|due|tre|quattro) (medi[aeo]|al sangue|ben cott[oaie]|cottura media) e (un[oa]|due|tre|quattro|l' ?altr[oa]|gli altri) (medi[aeo]|al sangue|ben cott[oaie]|cottura media)(?= )/g, function (m, dom, t9, a, x, b, y, pos, tt) { var bu = {}; tt.slice(0, pos).replace(/ (un|uno|una|due|tre|quattro|cinque|sei) (?:menu )?(dodi|classic|chicken|veggie)(?= )/g, function (q, n, z) { bu[z] = Math.max(bu[z] || 0, NUM[n]); return q; }); var nb = Object.keys(bu); if (nb.length !== 1) return m; var c = function (z) { return /^med|^cott/.test(z) ? "cottura media" : /sangue/.test(z) ? "al sangue" : "ben cotto"; }, n2 = NUM[b] != null ? NUM[b] : bu[nb[0]] - NUM[a]; if (NUM[a] + n2 !== bu[nb[0]]) return m; return " | i " + nb[0] + " " + (NUM[a] === 1 ? "uno" : a) + " " + c(x) + " e " + (n2 === 1 ? "uno" : UNITA9[n2]) + " " + c(y); });
    // «una pizza metà e metà si può? Metà diavola e metà margherita | solo sul mezzo metro | allora una diavola»: quella chiesta non c'è
    s = s.replace(/ (?:una )?(?:pizza )?(?:meta e meta|mezza e mezza)(?: (?!\|)\S+){0,12}(?: \| (?!solo |no )(?:(?!\|)\S+ ?){1,8}){0,2} \| (?:(?:no|ah|eh|guarda) )*(?:solo|soltanto|si fa solo|la facciamo solo|lo facciamo solo) (?:sul|nel|col|con il|il|sui|nei) mezz[oi] metr[oi](?= )/g, " ok | ok");
    // «niente brie, stracchino? | va bene, speck e stracchino»
    s = s.replace(/ niente (brie|squacquerone|provola|scamorza|mascarpone|nduja|burrata|rosmarino|basilico|bresaola|lardo|taleggio|asiago|pecorino|mortadella) (?:\| )?((?:(?:va bene|ti va|ti metto|facciamo|ho|abbiamo|c' ?e'?|solo) )*(?:(?:lo|la|il|le|i) )?[a-z]+) \| (?=(?:va bene|ok|si|allora))/g, " il $1 non ce l' ho | $2 | ");
    // «una margherita e basta | una margherita | sì»: «e basta» chiude, non cambia la pizza (raddoppiava, zitto)
    s = s.replace(/ (un|una|uno|due|tre|quattro|cinque|sei) ((?:(?!\||panin|e basta|basta |solo )\S+ ){1,8}?)(?:e basta cosi|e basta|basta cosi|basta|e nient ?'? ?altro|nient ?'? ?altro)(?= (?:grazie |ok |va bene )*(?:\| (?!(?:anzi|no|ah|aspetta|e |anche)(?: |$))|$)| ?$)/g, " $1 $2".replace(/ $/, ""));
    // «una wurstel e patatine | ok | e una porzione di patatine»: la porzione è quella fritta, un'altra cosa (spariva, zitto: 30/12/2026)
    if (/ (?:wurstel|salsiccia|margherita|bianca|pizza|cotto) (?:e|con|con le) patatine /.test(s)) s = s.replace(/ ((?:un|una|due|tre|quattro|cinque|sei) porzion[ei]) (?:di )?patatine (?!fritte|a parte)/g, " $1 di patatine fritte ").replace(/ \| e (?=(?:un|una|due|tre|quattro|cinque|sei) porzion[ei] di patatine fritte )/g, " | ");
    // «con un po' di salamino»: è un'aggiunta normale
    s = s.replace(/ (con|piu|anche|e) un po ?'? (?:di |d' ?)(?=\S)/g, " $1 ");
    // «tutti solo panino e tre porzioni di patatine»: non sono «tutti e tre»
    s = s.replace(/ tutt[ei] sol[oi] (?:il |i )?panin[oi] e (?=(?:un|una|due|tre|quattro|cinque|sei) )/g, " solo panino | ");
    // «due menù con patatine e Coca | … Coca normale? | una normale e una zero»: una e una
    s = s.replace(/ (?:(?:la|le|e) )?coc(?:a|he) (?:normal[ei]|zero)(?: o (?:normal[ei]|zero))? \| ((?:(?:si|no|allora|facciamo|beh) )*)(un[ao]|due|tre) (normal[ei]|zero) e (?:l' ?altra|(un[ao]|due|tre)) (normal[ei]|zero)(?= )/g, function (m, t9, a, x, b, y, pos, tt) { if (x.charAt(0) === y.charAt(0)) return m; var c = function (n, z) { return n + " " + (NUM[n] > 1 ? "coche" : "coca") + (/^z/.test(z) ? " zero" : ""); }, prima = tt.slice(0, pos); return " ok | " + c(a, x) + " e " + c(b || "una", y) + (/ coc(?:a|he)(?: |$)/.test(prima) ? " cocadivisa" : ""); });
    if (/ cocadivisa(?= |$)/.test(s)) { m = s.indexOf(" cocadivisa"); var pr17 = s.slice(0, s.lastIndexOf(" ok | ", m)), po17 = s.slice(s.lastIndexOf(" ok | ", m)).replace(" cocadivisa", ""); var iu = pr17.search(/ (?:e |con )?(?:la |una |due |tre |quattro )?coc(?:a|he)(?= (?!.* coc(?:a|he)(?: |$)))/); s = (iu >= 0 ? pr17.slice(0, iu) + pr17.slice(iu).replace(/^ (?:e |con )?(?:la |una |due |tre |quattro )?coc(?:a|he)/, "") : pr17) + po17; }
    // «ho chiamato prima per due margherite, posso cambiarne una in una diavola?»
    s = s.replace(/ (due|tre|quattro|cinque|sei) (\S+) ((?:(?!un[ao] |due |tre )\S+ ){0,10}?)(?:\| )?(?:(?:mi|ti|senti|allora) )*(?:posso|possiamo|potrei|riesco a|si puo|puoi|potete|vorrei|volevo) (?:cambiar|sostituir|modificar|cambi)\S* (?:una (?:margherita )?)?(?:in|con|e fare|e metto|e mettere) (?:una )?((?:(?!\||per |alle |se |grazie )\S+ ){1,3})/g, function (m, n, x, mezzo, y) { var a = trova([x], 0).filter(function (z) { return z.v && z.v.cat === "pizza"; })[0], b = trova(y.trim().split(" "), 0).filter(function (z) { return z.v && z.v.cat === "pizza"; })[0]; if (!a || !b || a.v.n === b.v.n || !/ (?:una |cambiarne |sostituirne )/.test(m)) return m; var r = NUM[n] - 1; return " " + UNITA9[r] + " " + (r === 1 ? a.v.n.toLowerCase() : x) + " e una " + y + mezzo; });
    // «alle otto e mezza | mezz'ora» (lei ripete «mezza»), «birra: Moretti, Ichnusa? | Moretti», «siamo in due, guardiamo la partita»
    s = s.replace(/ ((?:alle|le|per le|verso le) \S+ e mezz[ao]) \| ((?:(?:ok|va bene|si|allora) )*)mezz' ?ora (?=\||$)/g, " $1 | $2ok ")
      .replace(/ (?:che |quale )?(?:birr[ae] )(moretti) (?:o |e )?(ichnusa) \| ((?:(?:si|la|una|due|tre) )*)(moretti|ichnusa)(?= )/g, function (m, a, b, n, c, pos, tt) { return / (?:un[ao]|due|tre|quattro) $/.test(tt.slice(0, pos) + " ") ? m : " ok | " + n + c; });
    // un'altra serie (30/12/2026): «una birra ce l'avete alla spina? | no, solo in bottiglia»
    s = s.replace(/ (?:una |la |le |delle )?(?:birr[ae]|coca|coche) (?:ce l' ?(?:avete|hai)|l[ae] avete)(?: (?:anche|alla spina|in lattina|grande|in bottiglia))*(?= \|)/g, " avete").replace(/ una birra (?:a testa|ciascuno|per uno|a persona) \| ((?:(?:quindi|allora|ok) )*)(due|tre|quattro|cinque|sei) birr[ae] /g, " ok | $1$2 birre ")
      // «due birre | Moretti o Ichnusa? (l'orecchio: «e») | Ichnusa»: due di quella
      .replace(/ (due|tre|quattro|cinque|sei) (birr[ae]|acqu[ae]|bibit[ae]) \| (moretti|ichnusa|naturale|frizzante|coca|fanta|sprite) (?:e|o) (moretti|ichnusa|naturale|frizzante|coca|fanta|sprite) \| ((?:(?:tutt[ei] e due|tutte|entrambe|le) )*)(\S+)(?= \|| ?$)/g, function (m, n, b, x, y, t9, z) { return x !== y && (z === x || z === y) ? " " + n + " " + (/^bib/.test(b) ? "" : b + " ") + z + " | ok | ok" : m; });
    // «adesso, cinque minuti | dieci. Nome?»: decide lei
    s = s.replace(/ (cinque|dieci|quindici|venti) minuti \| ((?:(?:no|facciamo|meglio|eh|anche|ci vogliono|minimo|almeno) )*)(dieci|quindici|venti|trenta|quaranta)(?: minuti)? (?:\| )?(?=nome|a che nome|che nome|il nome|va bene|ok)/g, function (m, a, x, b) { return NUM[b] > NUM[a] ? " | tra " + b + " minuti | " : m; });
    // «margherita, margherita e capricciosa | due margherite e una capricciosa»: due. «tre pizze: diavola, diavola, margherita. Le diavole una con cipolla»
    s = s.replace(/ (margherita|diavola|bufala|capricciosa|napoli|marinara|wurstel|crudo|cotto|tonno|speck|salsiccia) (?:\| )?\1 (?=(?:e )?[a-z])/g, function (m, x, pos, tt) { if (/ (?:un|una|due|tre|quattro) $/.test(tt.slice(0, pos) + " ")) return m; var poi = tt.slice(pos + m.length), rad = x.replace(/[ae]$/, ""); return new RegExp(" (?:due|le|i) " + rad).test(" " + poi) ? " due " + x + " " : m; })
      .replace(/ (due|tre|quattro) (?!pizz)([a-z']+) ((?:(?!le |i )\S+ ){0,8}?)(?:\| )?(?:e )?(?:le|i) ([a-z']+) (un[ao]|due) ((?:con|senza|col|coi) (?:(?!\||un[ao] |due |e )\S+ ){1,3})(?=\||$)/g, function (m, n, x, mezzo, y, q, mod) { var a = trova([x], 0).filter(function (z) { return z.v && z.v.cat === "pizza"; })[0], b = trova([y], 0).filter(function (z) { return z.v && z.v.cat === "pizza"; })[0]; return a && b && a.v.n === b.v.n && NUM[q] < NUM[n] ? " " + n + " " + x + " " + q + " " + mod + (mezzo ? (/^e /.test(mezzo) ? "" : "e ") + mezzo.replace(/^e /, "e ").replace(/^(?=(?!un[ao] |due |tre |e )\S)/, "una ") : "") : m; });
    // «una margherita senza lattosio e una normale | senza lattosio la prima | sì»
    s = s.replace(/ \| (?:(?:ok|allora|quindi) )*((?:senza|con) (?:(?:la|il|le|i) )?[a-z']+) (?:e'? )?(?:la prima|il primo|la seconda|il secondo|quella|quello)(?= \|)/g, function (m, x, pos, tt) { return tt.slice(0, pos).indexOf(" " + x + " ") >= 0 || (tt.slice(0, pos) + " ").indexOf(" " + x + " ") >= 0 ? " | ok" : m; });
    // «tre mezzi metri: uno margherita, uno misto wurstel e salsiccia, uno coi quattro formaggi»
    if (/ mezz[oi] metr[oi] /.test(s)) s = s.replace(/ (uno|un altro|l' ?altro|un terzo|un mezzo metro) (?:tutto )?(?:misto|mezzo e mezzo|fatto|diviso)(?: (?:con|di|a))? (?=\S)/g, " $1 ").replace(/ (uno|un altro|l' ?altro) (?:coi|con i|ai|col|con le|alle|alla|con la) (?=(?:quattro formaggi|quattro stagioni|wurstel|funghi|patatine|verdure|salsiccia|bufala|cotto|crudo|speck|tonno|porcini|carciofi) )/g, " $1 ");
    // «con doppie patatine | due porzioni di patatine? | sì»: due porzioni
    s = s.replace(/ con (?:le )?doppi[ae] (?:\| )?(?:porzion[ei] di )?patatine(?: fritte)? ((?:(?!\|)\S+ )*)\| (?:(?:quindi|ok|allora) )*due (?:porzioni di )?patatine(?: fritte)?(?= )/g, " con doppie patatine $1| ok")
      .replace(/ ((?:dodi|classic|chicken|veggie|burger)(?: (?:burger|grande|normale))?) (?:con|e) (?:le )?doppi[ae] (?:\| )?(?:porzion[ei] di )?patatine(?: fritte)?(?= )/g, " $1 con due porzioni di patatine fritte");
    // «siamo uno in più: aggiunge una margherita? | certo, una margherita in più»
    s = s.replace(/ ((?:aggiung|mett)\S* (?:anche )?(?:un[ao]?|due|tre) ((?:(?!\||un[ao] |due )\S+ ){1,3}?))\| ((?:(?:certo|ok|si|va bene|perfetto|certamente) (?:\| )?)*)(?:un[ao]?|due|tre) \2(?:in piu |aggiunt[ae] |va bene |ok )*(?=\||$)/g, " $1| $3ok ");
    // «cottura dei burger?», «cottura per i panini?»
    s = s.replace(/ (cottura|cotture) (?:dei|degli|per i|per gli|del|di tutti i) (?:burger|hamburger|panin[oi])(?= )/g, " cottura");
    // «sei hamburger per una festa: tre Dodi, due Classic e un Veggie»: il primo numero è l'annuncio
    s = s.replace(/ (due|tre|quattro|cinque|sei|sette|otto|nove|dieci|dodici) (?:hamburger|burger|panini) ((?:(?:per (?:una|un|la|il|i|le|dei|delle|gli|noi|tutti) ?(?:(?!un |una |uno |due |tre |quattro |cinque |sei |\|)\S+)?|in tutto|totali|allora) )*)(?:\| )?(?=(?:un|uno|una|due|tre|quattro|cinque|sei) )/g, function (m, n, per, pos, tt) {
      var conta = function (quanti9) { var w = tt.slice(pos + m.length).split("|").slice(0, quanti9).join(" ").trim().split(/ +/), t0 = 0; vociIn(w).forEach(function (v) { if (v.cat === "burger" || v.cat === "panino") t0 += NUM[w[v.i - 1]] != null ? NUM[w[v.i - 1]] : 1; }); return t0; }; return conta(1) === NUM[n] || conta(2) === NUM[n] ? " " : m; });
    // «due Classic | uno con salsa e cipolla | uno senza salsa»: tutto insieme
    s = s.replace(/ (due (?:dodi|classic|chicken|veggie)(?: burger)?) \| (un[oa] (?:con|senza|col|coi|normale|al sangue|ben cotto)(?: (?!\|)\S+)*) \| (?:e )?((?:un[oa]|l' ?altr[oa]) (?:con|senza|col|coi|normale|al sangue|ben cotto|completo)(?: (?!\|)\S+)*)(?= \|)/g, " $1 $2 $3");
    // «due Dodi menù, uno senza cipolla con Coca, l'altro completo con Sprite»: una bibita per ciascuno
    s = s.replace(/ (un[oa]) ((?:(?:senza|con) (?!coca|coche|fanta|sprite|acqua|birra|the |la coca|la fanta|la sprite)(?:(?!\||con |senza |uno |l' ?altro )\S+ ){1,3}|complet[oa] |normal[ei] )?)con (?:la |l' ?|una )?(coca(?: zero)?|fanta|sprite|acqua(?: naturale| frizzante)?|birra|moretti|ichnusa|the(?: alla pesca| al limone)?) (?:\| )?(?:e )?(?:l' ?altr[oa]|un[oa]|un altro) ((?:(?:senza|con) (?!coca|coche|fanta|sprite|acqua|birra|the |la coca|la fanta|la sprite)(?:(?!\||con |senza |uno |l' ?altro )\S+ ){1,3}|complet[oa] |normal[ei] )?)con (?:la |l' ?|una )?(coca(?: zero)?|fanta|sprite|acqua(?: naturale| frizzante)?|birra|moretti|ichnusa|the(?: alla pesca| al limone)?)(?= )/g, function (m, u, a, x, b, y) { return a || b ? " " + u + " " + (a || "normale ").replace(/^complet[oa]/, "normale") + "e " + u + " " + (b || "normale ").replace(/^complet[oa]/, "normale") + "| una " + x + " e una " + y : m; })
      .replace(/ (l' ?altr[oa]|un[oa]|un altro) complet[oa](?= (?:\||e |con |$))/g, " $1 normale").replace(/ (media|al sangue|ben cott[oa]) e (?:\1)(?= )/g, " $1 tutti e due");
    // «due di olive ascolane… | le olive ascolane sono finite | allora due di anelli»: non sono le olive della pizza
    if (/ ascolane /.test(s)) { s = s.replace(/ (un[ao]?|due|tre|quattro|cinque) (?:di )?(?:olive )?ascolane(?= )/g, function (m, n) { return " " + n + " porzion" + (NUM[n] > 1 ? "i" : "e") + " di olive ascolane"; });
      s = s.replace(/ \| ((?:(?:guarda|eh|no|purtroppo|mi dispiace|ma) )*)(?:le )?(?:olive )?ascolane (?:(?:purtroppo|oggi|stasera) )*(?:sono (?:finite|terminate|esaurite)|non ci sono|non ce le ho|le ho finite|non le ho|non le abbiamo|finite)(?: (?:oggi|stasera|purtroppo|mi dispiace))*(?= \|)/g, " | ascolanefinite"); if (/ ascolanefinite /.test(s)) s = s.replace(/ (?:e |piu )?(?:un[ao]?|due|tre|quattro|cinque) porzion[ei] di olive ascolane(?= )/g, "").replace(/ ascolanefinite(?= )/g, " ok"); }
    // anziani, modi di dire (serie del 30/12/2026): «ecco sì, una margherita», «belle cotte», «doppia pasta», «mi dicono wurstel»
    s = s.replace(/ (?:(?:volevo|vorrei|solo|chiedo|scusi|scusa|avrei bisogno di|mi serve) )*un' ?informazione (?=\S)/g, " ").replace(/ ecco (si|ok|esatto|brava|bravo) /g, " $1 ").replace(/ bell[ae] cott[ae](?= )/g, " ben cotte").replace(/ bell[oi] cott[oi](?= )/g, " ben cotto").replace(/ (?:doppia pasta|pasta doppia|doppio impasto|impasto doppio|con la pasta alta|pasta alta|impasto alto)(?= )/g, " alta")
      .replace(/ (?:mi dicono|mi dice|mi ha detto|mi hanno detto|hanno deciso|ha deciso|dicono|mi dica)(?: che vuole| che vogliono| di fare)? (?:una |la |un )?(?=(?:margherita|diavola|wurstel|cotto|crudo|napoli|bufala|capricciosa|speck|tonno|salsiccia|marinara|patatine|gustosa|rustica|boscaiola|verdure|zola|funghi|quattro formaggi|quattro stagioni)(?: |$))/g, " una ");
    // «volevo una pizza | mi dica | quella semplice, col pomodoro e la mozzarella»: una margherita
    s = s.replace(/ (?:quella|la|una) (?:semplic[ei]|normal[ei]|classica|base|solita semplice)(?: (?:con|col) (?:il |la )?pomodoro(?: (?:\| )?(?:e )?(?:la )?mozzarella)?)(?: e basta)?((?: \| (?:(?:ok|allora|quindi|e|e') )*(?:una |la )?margherita(?: normale)?(?: \| (?:(?:si|esatto|ok|brava|certo) (?:\| )?)+(?:una |la )?margherita)?)?)(?= )/g, function (m, eco) { return " una margherita" + (eco ? " | ok" : ""); }).replace(/ (?:(?:volevo|vorrei|voglio|mi fa|mi fai|avrei bisogno di) )?un[ao] pizza ((?:(?:semplice|e basta|per favore|grazie) )*)\| ((?:(?:mi|dica|dimmi|che|quale|pizza|come|la|vuole|certo|si|ok|prego|pure|dica pure) ){1,5})\| una margherita(?= )/g, " ok | ok | una margherita");
    // «me ne fai tre? margherita, diavola, napoli»: una per nome
    s = s.replace(/ ((?:me ne|ce ne|ne) (?:fai|fa|fate|faccia|prepari|faccio|prendo|prendiamo|vorrei|servono|servirebbero|bastano)) (due|tre|quattro|cinque)(?: pizze)? ((?:(?!\||un[ao]? |due |tre |quattro )\S+ ){1,3}?)\| ((?:(?:(?!\||un[ao]? |due |tre )\S+ ){1,3}?\| ){1,4})/g, function (m, v, n, a, b) { var tutte = (a + "| " + b).split("|").map(function (x) { return x.trim(); }).filter(Boolean), pr = tutte.slice(0, NUM[n]); if (pr.length < NUM[n] || !pr.every(function (x) { var w = x.replace(/^(?:e|poi) /, "").split(" "), l = vociIn(w); return l.length === 1 && l[0].cat === "pizza" && l[0].i === 0 && l[0].f === w.length; }) || /^(?:margherite|diavol[ei]|capricciose|bufale)$/.test(pr[0])) return m; return " " + pr.map(function (x) { return "una " + x.replace(/^(?:e|poi) /, ""); }).join(" | ") + " | " + tutte.slice(NUM[n]).map(function (x) { return x + " | "; }).join(""); }).replace(/ ((?:me ne|ce ne|ne) (?:fai|fa|fate|faccia|prepari|faccio|prendo|prendiamo|vorrei|servono|servirebbero|bastano)|facciamo|fammene|fanne|fatemene) (due|tre|quattro|cinque|sei|sette|otto)(?: pizze)? (?:\| )?(?!di |con |per |alla |alle |col |pizz)((?:(?!\|)\S+ )+)(?=\||$)/g, function (m, v, n, x) {
      var w = x.trim().split(" "), l = vociIn(w), pos = 0; if (l.length !== NUM[n] || l.some(function (z) { return z.cat !== "pizza"; }) || l[0].i !== 0 || /^(?:margherite|diavol[ei]|capricciose|bufale|marinare|boscaiole|gustose|rustiche|siciliane|napoletane|salsicce|vegetariane|farcite)$/.test(w[l[0].f - 1])) return m; for (var q = 0; q < l.length; q++) { if (!/^(?:(?:e|la|il|poi) ?)*$/.test(w.slice(pos, l[q].i).join(" "))) return m; pos = l[q].f; } if (w.length !== pos && !/^(?:(?:grazie|per favore|per|alle|ok|va bene)(?: |$))/.test(w.slice(pos).join(" "))) return m;
      return " " + l.map(function (z) { return "una " + w.slice(z.i, z.f).join(" "); }).join(" ") + " " + (w.length > pos ? w.slice(pos).join(" ") + " " : ""); });
    // «metà coi wurstel e metà col salamino»: due gusti
    if (/ mezz[oi] metr[oi] /.test(s)) s = s.replace(/ (meta|un terzo) (?:col|coi|con (?:il|i|la|le|gli|l')|con|ai|agli|alle|alla|al) ?(?=[a-z])/g, " $1 ").replace(/ (meta|un terzo) (?:sal(?:amino|ame)(?: piccante)?|piccante)(?= (?:\||e (?:l' ?altra )?(?:meta|un terzo)|per |meta|un terzo|$))/g, " $1 diavola");
    // «…una margherita baby | baby margherita»: la rilegge al contrario
    s = s.replace(/ \| ((?:(?:ok|allora|quindi|e) )*)(baby|sottile|alta) (margherita|wurstel|cotto|patatine|diavola|bufala|marinara)(?= (?:\||per |$))/g, " | $1$3 $2");
    // «una sottile, sempre margherita», «una piccola per il bimbo, margherita»
    s = s.replace(/ (un[ao]) (sottile|alta|baby|piccola|piccolina|ben cotta|tagliata) (?:(?:per (?:il|la|mia|mio|un) \S+|sempre|anche|pure|ancora) )+(margherita|wurstel|cotto|patatine|diavola|bufala|marinara|crudo|speck|napoli|capricciosa)(?= )/g, function (m, n, c, x) { return " " + n + " " + x + " " + c.replace(/^piccol.*/, "baby"); });
    // «i calzoni con prosciutto e mozzarella? | sì, normali»: lo chiede lei, e c'è già
    s = s.replace(/ \| (?:(?:ok|allora|e) )*(?:il|i|la|le|l') ?((?:(?!\||con )\S+ ){1,2}?)con (?:(?!\|)\S+ ){1,5}?\| ((?:si|ok|esatto|certo) (?:\| )?)?(?:normal[ei]|classic[ihe]|quell[oi] normal[ei])(?= )/g, function (m, x, si, pos, tt) { var w = x.trim().split(" "), l = vociIn(w); return l.length === 1 && vociIn(tt.slice(0, pos).trim().split(" ")).some(function (z) { return z.nomi.some(function (n) { return l[0].nomi.indexOf(n) >= 0; }); }) ? " | ok | ok" : m; });
    // LA STESSA SERIE SENTITA DALL'ORECCHIO (30/12/2026)
    // «una rossa con l'aglio»: è la marinara. «una capperi… | una capricciosa»: era «una capri»
    if (!/ marinar[ae] /.test(s)) s = s.replace(/ rossa con (?:l' ?)?aglio(?: e (?:l' ?)?origano)?(?= )/g, " marinara"); if (/ un[ao] capperi /.test(s) && / capricciosa /.test(s)) s = s.replace(/ un[ao] capperi(?= )/g, " una capricciosa");
    // «una senza mozzarella con le acciughe | … e rossa con acciughe | sì | rossa con le acciughe»: è quella
    if ((m = / senza (?:la )?mozzarella (?:e )?con (?:le |la |il |i |l' ?)?([a-z']+) /.exec(s))) { var da7 = m.index + m[0].length, x7 = m[1].replace(/[^a-z']/g, ""); s = s.slice(0, da7) + (" " + s.slice(da7)).replace(new RegExp(" (?:(?:e|l' ?ultima|quella|la) )*rossa (?:con |e )?(?:le |la |il |i |l' ?)?" + x7 + "(?= )", "g"), function (mm, pos, tt) { return /(?: un| una| due| tre)$/.test(tt.slice(0, pos)) ? mm : " |"; }).slice(1).replace(/(?: \|)+(?= \|)/g, ""); }
    // «ah, patatine! Una pizza patatine»
    s = s.replace(/ (?:(?:ah|al|le|la|si) )*patatine (?:\| )?(un[ao]) pizza (?:a |alle |con |con le |di )?patatine(?= )/g, " $1 pizza patatine");
    // «mezza porzione? | mezza no | la porzione è una | allora una porzione»
    s = s.replace(/ mezza no \| (?=la porzione)/g, " mezza no ").replace(/ (un[ao]) mezza porzione di (patatine(?: fritte)?|anelli(?: di cipolla)?|crocchette|nuggets|mozzarelline)((?: (?!\|)\S+)*) \| ((?:(?!\|)\S+ )*?(?:mezza no|la porzione)(?: (?!\|)\S+)*) \| ((?:(?:ok|ah|allora|va bene|si|e) (?:\| )?)*)(un[ao]|due|tre) porzion([ei])(?! di )(?= )/g, function (m, a, f, b, g, t9, n, e9) { return " ok | ok | " + t9 + n + " porzion" + e9 + " di " + f; });
    // «quattro stagioni senza olive e wurstel e patatine»: i wurstel lì non ci sono, è un'altra pizza
    s = s.replace(/ ((?:quattro stagioni|capricciosa|margherita|diavola|napoli|siciliana|verdure|boscaiola|gustosa|rustica|bufala)) senza (?:le |la |il |i |l' ?)?([a-z']+) e (wurstel)(?= e patatine )/g, function (m, p, x, y, pos, tt) { var v = trova(p.split(" "), 0).filter(function (z) { return z.v && z.v.cat === "pizza"; })[0], r9 = v ? ricette()["pizza|" + v.v.n] : null, yy = trova([y], 0)[0], ny = yy ? (yy.v ? yy.v.agg || yy.v.n : yy.ing.n || yy.ing) : ""; return !r9 || r9.indexOf(ny) >= 0 || r9.indexOf(String(ny).replace(/PATATINE FRITTE|PATATE FRITTE/, "PATATINE")) >= 0 ? m : " " + p + " senza " + x + " | e " + y; });
    // «cancella l'ordine di Torricelli, non veniamo più»: nessun ordine
    if (/ (?:non (?:veniamo|vengo|passiamo|passo) piu|(?:cancell\S*|annull\S*|disdi\S*) (?:l' ?ordine|la prenotazione|tutto|\|)) /.test(s) && !s.trim().split(" | ").some(function (x) { var w = x.split(" "); return vociIn(w).some(function (v) { return NUM[w[v.i - 1]] != null; }); })) s = " " + s.trim().split(" | ").map(function (x) { return vociIn(x.split(" ")).length ? "ok" : x; }).join(" | ") + " ";
    // «fate un menù per l'ultimo dell'anno? | no | il menù normale»
    s = s.replace(/ (?:fate|avete|fai|hai|c' ?e'?|ci sara) (?:un|il|dei|qualche) menu(?: (?!con |dodi|classic|chicken|veggie)(?!\|)\S+)* \| (?:(?:no|si|eh|guarda) (?:\| )?)+(?:(?:solo|c' ?e'?|abbiamo|facciamo) )*(?:il |la )?menu (?:normale|solito|di sempre)(?= )/g, " ok | ok");
    // «avete delle insalate? | sì | le insalatone | Betty | Nordica, Imperiale | nella Nordica cosa c'è? | … | allora una Nordica»: l'elenco, col respiro in mezzo
    if (/ (?:avete|fate|hai|ci sono|vendete) (?:anche )?(?:delle|dei|le|i|gli|degli) (?:insalat\S*|piadin\S*|panin\S*|burger|hamburger|birr\S*|dolc\S*|fritt\S*|bibit\S*) /.test(s)) {
      var pl = s.trim().split(" | "); for (k = 0; k < pl.length; k++) if (/(?:^| )(?:avete|fate|hai|ci sono|vendete) (?:anche )?(?:delle|dei|le|i|gli|degli) (?:insalat\S*|piadin\S*|panin\S*|burger|hamburger|birr\S*|dolc\S*|fritt\S*|bibit\S*)$/.test(pl[k])) break;
      var fineL = -1; for (j = k + 1; j < pl.length; j++) { var wl = pl[j].split(" "), vl = vociIn(wl); if (wl.some(function (w, q) { return NUM[w] != null && !/^(?:un po)/.test(wl.slice(q).join(" ")); }) || /(?:^| )(?:allora|vorrei|volevo|fammi|mi fai|prendo|facciamo|dammi)(?: |$)/.test(pl[j]) || /(?:^| )cosa(?: |$)|(?:^| )che (?:c'|gust|ingred)/.test(pl[j])) break; if (vl.length || /(?:^| )(?:insalat|piadin|panin)/.test(pl[j])) fineL = j; }
      if (fineL > k && j < pl.length) for (var ql = k + 1; ql <= fineL; ql++) if (vociIn(pl[ql].split(" ")).length || /(?:^| )(?:insalat|piadin|panin)/.test(pl[ql])) pl[ql] = "ok"; s = " " + pl.join(" | ") + " ";
    }
    // «una rossa semplice | solo pomodoro? | sì, solo il pomodoro»; «piano: due margherite, tre diavole…» (rilegge)
    s = s.replace(/ solo (?:il |col |con il )pomodoro(?= )/g, " solo pomodoro").replace(/ (ross[ae]) (?:semplic[ei] |normal[ei] )?\| (?:(?:quest[ae]|quindi|cioe|ok|si|ross[ae]|e|allora) )*solo pomodoro (?:\| )?((?:(?:si|ok|esatto|certo|perfetto) )*)(?:(?:\| )?solo pomodoro )?(?=\||$|e |per )/g, " $1 solo pomodoro | $2").replace(/ \| (?:piano|aspetta piano|piano piano|vado piano|scrivo) (?=(?:un|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci) )/g, " | ripeto ");
    // «tagliati i mezzi metri? | sì»: quelli, non la pizza detta dopo
    if (/ mezz[oi] metr[oi] /.test(s)) s = s.replace(/ \| ((?:(?:ok|e|allora|li|lo) )*)(?:tagliat[aeoi] (?:il|i) mezz[oi] metr[oi]|(?:il|i) mezz[oi] metr[oi] (?:l[oi] )?(?:tagliat[aeoi]|tagliamo|taglio|tagli|vuole tagliat[oi]|vuoi tagliat[oi]|volete tagliat[oi])) \| (?!no |inter|non )((?:(?:si|ok|certo|grazie|perfetto|va bene) )*)/g, " | tagliati i mezzi metri | $2").replace(/^(.*) \| tagliati i mezzi metri (?=\| )/, function (m, a) {
      var pzm = a.trim().split(" | "); for (var qm = 0; qm < pzm.length; qm++) { var wm = pzm[qm].split(" "), im; if (!/(?:^| )(?:un|uno|due|tre|quattro|cinque|sei) mezz[oi] metr[oi](?: |$)/.test(pzm[qm])) continue;
        if (/ mezzo metro/.test(" " + pzm[qm])) pzm[qm] = pzm[qm].replace(/((?:^| )(?:un|uno) mezzo metro)(?= |$)/g, "$1 tagliato"); else { im = 0; pzm[qm] = (" " + pzm[qm] + " ").replace(/ (?:e )?(?:uno|un altro|l' ?altro) (?=\S)/g, function (mm, pos9, tt9) { im++; return im > 1 ? " tagliato" + mm : mm; }).trim(); if (im) { var ul9 = Math.max(pzm[qm].lastIndexOf("uno "), pzm[qm].lastIndexOf("altro ")); pzm[qm] = pzm[qm].slice(0, ul9) + pzm[qm].slice(ul9).replace(/((?: e)? (?:una|due|tre|quattro|cinque|sei) (?!formaggi|stagioni)\S.*)?$/, function (mm) { return " tagliato" + (mm || ""); }); } else { var g7 = 0; for (var qg = qm + 1; qg < pzm.length && g7 < 4; qg++) if (/^(?:e )?(?:uno|un altro|l' ?altro) \S/.test(pzm[qg]) && !/ tagliat/.test(pzm[qg])) { pzm[qg] += " tagliato"; g7++; } else if (g7) break; if (!g7) pzm[qm] += " tagliati"; } }
        // la rilettura («il primo margherita e diavola, il secondo…») dice le stesse cose
        for (var qr = qm + 1; qr < pzm.length; qr++) if (/^(?:(?:ok|allora|quindi|si) )*(?:uno|il primo) \S.* e (?:uno|un altro|l' ?altro|il secondo) \S/.test(pzm[qr]) && !/ tagliat/.test(pzm[qr]) && !/ mezz/.test(" " + pzm[qr])) { im = 0; pzm[qr] = (" " + pzm[qr] + " ").replace(/ (?:e )?(?:uno|un altro|l' ?altro) (?=\S)/g, function (mm) { im++; return im > 1 ? " tagliato" + mm : mm; }).trim() + " tagliato"; }
        break; }
      return " " + pzm.join(" | ") + " | ok "; });
    // «ciao Dodi, quattro menù…»: lì è il nome del locale
    s = s.replace(/^( (?:(?:pronto|si|eh|ah|ok) )*(?:ciao|salve|buonasera|buona sera|buongiorno)) dodi (?!burger |classic|chicken|veggie|in |con |senza |al |ben |e |\||$)/, "$1 ").replace(/( \| (?:(?:pronto|si|eh|ah|ok) )*(?:ciao|salve|buonasera|buona sera|buongiorno)) dodi (?=(?:un|una|uno|due|tre|quattro|cinque|sei|sette|otto|vorrei|volevo|senti|mi|posso|sono|allora) )/, "$1 ");
    // «una per tipo, quindi: margherita, diavola, crudo…»: rilegge
    s = s.replace(/ (?:quindi |allora |ok )*(?:un[ao] (?:per|di ogni|di) (?:tipo|sorta|ognun[ao]|ciascun[ao])) (?:quindi |allora |cioe )?(?=(?!\||e |per )\S+ (?!\|)\S+ (?!\|))/g, function (m, pos, tt) { var w = tt.slice(pos + m.length).split("|")[0].trim().split(" "), l = vociIn(w), pr = tt.slice(0, pos).trim().split(" "), lp = vociIn(pr); return l.length >= 3 && l.every(function (v) { return NUM[w[v.i - 1]] == null && lp.some(function (z) { return z.nomi.some(function (n) { return v.nomi.indexOf(n) >= 0; }); }); }) ? " ripeto " : m; });
    // «…quella coi carciofi anche con le olive | carciofi e olive, per che ora?»: la ridice com'è adesso
    s = s.replace(/ (?:quella|quello|la) (?:coi|col|con (?:il|i|la|le|gli|l')|ai|agli|alle|alla|al|con) ?([a-z']+) (?:anche|pure|mettici|falla) (?:con |coi |col )?(?:il |la |le |i |gli |l' ?)?([a-z']+) \| (?:(?:ok|allora|quindi|si|va bene) )*\1 (?:(?:e|con|con le|con il|con la|con i|coi|col) )?\2(?= )/g, function (m) { return m.slice(0, m.lastIndexOf("|")) + "| ok"; });
    // «quella coi carciofi anche con le olive»: su quella che c'è già
    s = s.replace(/ (?:quella|quello|e quella|la) (?:coi|col|con (?:il|i|la|le|gli|l')|ai|agli|alle|alla|al|con) ?([a-z']+) (?:(?:anche|pure|mettici|metti|falla|fammela|ci metti|ci metta|me la fai|la voglio|la vuole|la vorrei|vorrei|aggiungi) )+(con |senza |ben |col |coi |tagliata|alta|baby|sottile|(?:il |la |le |i |gli |l' ?)?(?=[a-z']))/g, function (m, x, p, pos, tt) { var w = [x], c = trova(w, 0).filter(function (z) { return z.v && !z.v.soloIng && z.v.cat === "pizza"; })[0]; if (!c) return m; var lp = vociIn(tt.slice(0, pos).trim().split(" ")); return lp.some(function (z) { return z.nomi.indexOf(c.v.n) >= 0; }) ? " la " + x + " " + (/^(?:con|senza|ben|col|coi|tagl|alta|baby|sott)/.test(p) ? "" : "con ") + p : m; });
    // «cottura? | il Dodi al sangue, il Classic media»: la cottura è media
    s = s.replace(/ (dodi|classic|cheese|bacon|burger|hamburger|uno|entrambi|tutti|due|tutti e due) medi[ao](?= (?:\||e |il |l' ?|un |uno |per |$))/g, " $1 cottura media");
    // «una Coca grande | ho solo lattine | allora due lattine», «| va bene»: lattine di Coca (spariva tutto, zitto: 30/12/2026)
    s = s.replace(/ (un[ao]?|due|tre|quattro|cinque|sei) (coc(?:a|he)(?: cola)?|fanta|sprite|birr[ae]|acqu[ae]) (?:grand[ei]|da (?:un )?litro(?: e mezzo)?|in bottiglia|bottiglia) ((?:(?!\|)\S+ )*)\| (?:(?:no|eh|guarda|mi dispiace|ma|si) )*(?:noi )?(?:(?:le|la|l' ?|ce le|ce l' ?|non le|non la|non ce le) ?)?(?:(?:abbiamo|ho|teniamo|facciamo|ci sono|c' ?e'?) )?(?:solo |soltanto )(?:(?:in|le|la|da|a) )?lattin[ae] \| ((?:(?:ok|allora|va bene|si|ah|beh|facciamo|fai|dammi|dammene|fammi|fammene|bene|perfetto|fa niente|non importa) )*)(?:(un[ao]?|due|tre|quattro|cinque|sei|sette|otto|nove|dieci) lattin[ae] )?((?:di coca |allora |grazie |va bene |quell[ae] |in lattina |lattina |lattine )*)(?=\||$|per |alle |e )/g, function (m, n, c, resto, si, n2, coda) {
      if (!n2 && !si && !coda) return m; var q = n2 || n, plur = NUM[q] > 1; return " " + resto + "| ok | " + q + " " + (/^coc/.test(c) ? (plur ? "coche" : "coca") : /^birr/.test(c) ? (plur ? "birre" : "birra") : /^acqu/.test(c) ? (plur ? "acque" : "acqua") : c) + " "; });
    // «tre Coche grandi | le abbiamo solo in lattina | allora venti lattine di Coca»: quelle grandi non ci sono
    s = s.replace(/ (un[ao]?|due|tre|quattro|cinque|sei) coc(?:a|he) (?:grand[ei]|da (?:un )?litro(?: e mezzo)?|in bottiglia|bottiglia) ((?:(?!\|)\S+ )*)\| ((?:(?:no|eh|guarda|mi dispiace|ma) )*(?:noi )?(?:(?:le|la|l' ?|ce le|ce l' ?|non le|non la|non ce le) ?)?(?:abbiamo|ho|teniamo|facciamo|ci sono|c' ?e'?) (?:(?!\|)\S+ ){0,3}?(?:solo |in )?(?:(?:in|le|la|da) )?lattin[ae]) \| ((?:(?:ok|allora|va bene|si|ah|beh|facciamo|fai|dammi|dammene|fammi|fammene) )*)(?=(?:un[ao]?|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|dodici|quindici|venti) )/g, " $2| ok | $4");
    // «ieri ho preso una pizza da voi e mancava il crudo»: racconta
    s = s.replace(/ ((?:(?!\|)\S+ )*)(ieri|l' ?altra sera|l' ?altro giorno|l' ?altra volta|l' ?ultima volta|la volta scorsa|sabato scorso|domenica scorsa|la settimana scorsa) ((?:(?!\|)\S+ )*?)(mancava|mancavano|non c' ?era|non c' ?erano|avete dimenticat\S*|vi siete dimenticat\S*|era (?:fredda|bruciata|cruda|salata|sbagliata)|erano (?:fredde|bruciate|crude|salate|sbagliate)) ((?:(?!\|)\S+ )*)(?=\||$)/g, function (m, a, q, b, c, d) { return NUM[(d.trim().split(" ")[0])] != null || / (?:stasera|adesso|oggi|vorrei|volevo|fammi) /.test(" " + d) ? m : " ok "; });
    // «una bianca con patate | patate a fette o patatine fritte? | patatine fritte»: ce le vuole sopra
    s = s.replace(/ (con (?:le )?)patate ((?:(?!\|)\S+ )*)\| (?:(?:ok|con|le) )*patat[ae] (?:a fette|al forno|lesse|normali|bollite|fritte) o (?:le )?(?:patatine(?: fritte)?|fritte) \| (?:(?:si|ok|no|con|le) )*(?:patatine(?: fritte)?|fritte)(?= )/g, " $1patatine $2| ok | ok")
      .replace(/ (con (?:le )?)patate ((?:(?!\|)\S+ )*)\| (?:(?:ok|con|le) )*(?:patatine(?: fritte)?|fritte) o (?:le )?patat[ae] (?:a fette|al forno|lesse|normali|bollite|fritte) \| (?:(?:si|ok|no|con|le) )*(?:patatine(?: fritte)?|fritte)(?= )/g, " $1patatine $2| ok | ok");
    // «le Moretti le ho da trentatré»: dice solo com'è
    s = s.replace(/ \| (?:(?:ok|guarda|pero|ma|si) )*(?:la|le|il|i|l') ?((?:(?!\|)\S+ ){1,2}?)(?:la |le |lo |li |ce l' ?|ce le |ce la )?(?:ho|abbiamo) (?:solo |soltanto )?(?:da|in|di) (?:(?!\|)\S+ ?){1,3}(?=\||$)/g, function (m, x) { return vociIn(x.trim().split(" ")).length ? " | ok " : m; });
    // «una margherita senza lattosio si può? | sì, con mozzarella senza lattosio»
    if (/ senza lattosio /.test(s)) s = s.replace(/ \| ((?:(?:si|certo|ok) )+)con (?:la )?mozzarella (?:senza lattosio|delattosata)(?= (?:\||$))/g, " | $1");
    // «margherita piccolina»: baby
    s = s.replace(/ (margherit[ae]|wurstel|cotto|patatine|bianca|bianche|diavol[ae]|pizz[ae]) (?:piccol[ae]|piccolin[ae]|piccin[ae]|mini)(?= )/g, " $1 baby");
    // «rucola e grana col pomodoro o bianca? | bianca»
    s = s.replace(/ (?:col|con|con il|rossa col|rossa con) pomodoro (?:o )?(?:bianca|senza(?: pomodoro)?)(?= \| (?:(?:si|no|ok|la|quella|allora) )*(?:bianca|rossa|senza|col|con) )/g, " rossa o bianca").replace(/ (?:col|con|con il|rossa col|rossa con) pomodoro o (?:bianca|senza(?: pomodoro)?)(?= (?:\||$))/g, " rossa o bianca").replace(/ (?:bianca|senza(?: pomodoro)?) o (?:col|con|con il) pomodoro(?= (?:\||$))/g, " bianca o rossa");
    // «allora tre margherite e una la fai senza mozzarella»: di quelle tre
    s = s.replace(/ (due|tre|quattro|cinque|sei|sette|otto) ((?:(?!\||e )\S+ ){1,3}?)e (un[ao]|due|tre) (?:me |ce )?(?:l[ae]|l[oi]) (?:fai|fate|faccia|facciamo|vorrei|voglio|vogliamo|metti|prepari) (?=(?:senza|con|ben|baby|alta|bianca|tagliat|doppi)\S*(?: |$))/g, function (m, n, x, u) { return NUM[u] < NUM[n] && vociIn(x.trim().split(" ")).length === 1 ? " " + n + " " + x + "di cui " + u + " " : m; });
    // «cottura della carne? | media, tutti e due»
    s = s.replace(/ (?:cottura )?(media|al sangue|ben cott[ioe]|poco cott[ioe]) (tutt[ie] e (?:due|tre|quattro)|tutt[ie]|entramb[ie])(?= (?:\||per favore |grazie |$))/g, function (m, c, q) { return " " + q + " " + (c === "media" ? "cottura media" : c); });
    // «senza pomodoro il veggie»: la modifica detta prima
    s = s.replace(/ \| ((?:(?:ok|si|allora|e|no|poi) )*)((?:senza (?:(?!\||il |la |le |i |l')\S+ ){1,2}?|(?:ben cott[aoei]|poco cott[aoei]|tagliat[aoei]) ))(il|la|l'|le|i) ((?:(?!\|)\S+ ){1,2}?)(?=\||$)/g, function (m, t9, mod, art, n9) { var w9 = n9.trim().split(" "); return trova(w9, 0).some(function (z) { return z.v && !z.v.soloIng && !z.v.ing && z.len === w9.length; }) ? " | " + t9 + art + " " + n9 + mod : m; });
    // «che salsa? | veggie»: una salsa sentita male, non un burger
    s = s.replace(/ (?:che|quale|quali) sals[ae] \| ((?:(?:si|ok|la|il) )*)((?:(?!\|)\S+ ){1,2}?)(?=\||$)/g, function (m, t9, x9) { var w9 = x9.trim().split(" "); return trova(w9, 0).some(function (z) { return z.v && !z.v.soloIng && !z.v.ing && /^(?:burger|pizza|piadina|panino|insalatona)$/.test(z.v.cat) && z.len === w9.length; }) ? " che salsa | ok " : m; });
    s = s.replace(/ (con (?:le )?patatine(?: fritte)?) sol[oi] (?:il |i )?panin[oi] (?:e|con|piu) (?:le )?patatine(?: fritte)?(?= )/g, " $1");
    // «due Dodi con patatine e una coca | in menù uno solo, quindi? | sì, un menù con la coca e uno solo con le patatine»: spiega quello che ha già ordinato
    s = s.replace(/ \| (?:(?:si|ok|allora|quindi|esatto|giusto|no) )*(?:un|uno|una|due|tre) (?:in )?menu (?:completo )?con (?:la |il |l' ?|una |un )?((?:(?!\|)\S+ ){1,2}?)e (?:un|uno|una|due|tre|l' ?altr[oa]|gli altri|le altre) (?:solo |soltanto )?(?:con (?:le |le sole )?patatine|senza (?:la )?bibita|combo) (?=\||$)/g, function (m, b9, pos, tt) {
      var be9 = b9.trim().split(" ")[0], pr9 = tt.slice(0, pos); return new RegExp(" (?:due|tre|quattro) \\S+(?: \\S+)? (?:in menu )?con (?:le )?patatine(?: fritte)? e (?:un|una|due|tre|un') ?" + be9.replace(/[^a-z']/g, "") + "(?= |$)").test(pr9 + " ") ? " | ok " : m; });
    // «due margherite e un Dodi | il panino no»: non lo vuole più (se di panini ne aveva chiesto uno solo)
    s = s.replace(/ \| (?:(?:no|scusa|scusi|anzi|ah|eh) )*(?:il|i) (?:panin[oi]|burger|hamburger) no(?: (?:grazie|va bene|scusa))* (?=\||$)/g, function (m, pos, tt) { var n9 = 0; tt.slice(0, pos).split("|").forEach(function (x) { var w9 = x.trim().split(" "); vociIn(w9).forEach(function (z) { if (/^(?:burger|panino)$/.test(z.cat)) n9 += NUM[w9[z.i - 1]] === 1 || NUM[w9[z.i - 2]] === 1 ? 1 : 2; }); }); return n9 === 1 && !/ menu | patatine | bibita /.test(tt.slice(tt.slice(0, pos).lastIndexOf("|"), pos)) ? " | niente burger " : m; });
    // «quattro Classic | in menù? | due in menù con patatine e coca e due solo panino»: gli altri due sono quelli di prima, non due panini in più (30/12/2026)
    s = s.replace(/ (un[oa]?|due|tre|quattro|cinque) ((?:in|con|col) (?:il )?menu (?:(?!\|)\S+ )*?)e (?:(?:l' ?)?altr[oaie] )?(?:un[oa]?|due|tre|quattro|cinque|gli altri(?: due| tre)?|le altre) (?:sol[oi] (?:il |i )?(?:panin[oi]|burger|hamburger)|senza(?: menu)?|sol[oi]|normal[ei])(?= (?:\||ok |grazie |per |$))/g, function (m, n, x) { return " " + n + " " + x.trim(); });
    // «una diavola, grazie | solo una diavola? | sì»: lo chiede per essere sicura
    s = s.replace(/ \| (?:(?:ok|si|allora|quindi) )*(?:sol[oaei]|soltanto|solamente) ((?:(?!\|)\S+ ){2,6}?)(?=\|)/g, function (m, r9, pos, tt) {
      var w9 = r9.trim().split(" "), v9 = vociIn(w9), pr9 = tt.slice(0, pos).split("|").map(function (x) { return x.trim(); }), tutte9 = [], u9; pr9.forEach(function (x) { var y9 = x.split(" "); vociIn(y9).forEach(function (z) { if (NUM[y9[z.i - 1]] != null) tutte9.push({ n: NUM[y9[z.i - 1]], z: z }); }); });
      if (!v9.length || v9.length !== tutte9.length || NUM[w9[0]] == null) return m; return v9.every(function (z, q9) { return NUM[w9[z.i - 1]] === tutte9[q9].n && z.nomi.some(function (n) { return tutte9[q9].z.nomi.indexOf(n) >= 0; }); }) ? " | ok " : m; });
    // «…wurstel e patatine, dieci minuti»: l'ora in coda sta da sola, così non se ne va insieme alla riga ripetuta
    s = s.replace(/ (?!\||tra |fra |e |ed |meno |in |ogni |per |di |a |da |solo |circa |almeno |ancora |altri |le |alle |verso )(\S+) ((?:cinque|dieci|quindici|venti|venticinque|trenta|quaranta) minuti|un quarto d' ora|(?:una )?mezz' ora) (?=\||$)/g, function (m, p, o) { return NUM[p] != null ? m : " " + p + " | " + o + " "; });
    var pz = s.trim().split("|").map(function (x) { return x.trim(); }), cambiato = false;
    for (k = 0; k + 1 < pz.length; k++) if (/(?:^| )(?:un|una|uno)$/.test(pz[k]) && vociIn(pz[k + 1].split(" ")).some(function (z) { return z.i === 0; })) { pz[k] += " " + pz[k + 1]; pz.splice(k + 1, 1); cambiato = true; }
    // «tre Dodi | cipolla | uno normale e… | tre Dodi ben cotti | uno senza cipolla | uno normale | uno senza insalata»: li ridice tutti divisi, e il conto torna. Vale la seconda volta
    for (k = 1; k < pz.length; k++) {
      var w8 = pz[k].replace(/^(?:(?:ok|allora|quindi|si|perfetto|bene) )+/, "").split(" "), n8 = NUM[w8[0]], v8 = n8 >= 2 ? trova(w8, 1).filter(function (z) { return z.v && /^(?:burger|panino|pizza|piadina)$/.test(z.v.cat); }).sort(function (a, b) { return b.len - a.len; })[0] : null; if (!v8) continue;
      for (j = 0; j < k; j++) { var w9 = pz[j].split(" "), q9 = -1; w9.forEach(function (y, q) { if (q9 < 0 && NUM[y] === n8 && trova(w9, q + 1).some(function (z) { return z.v && z.v.n === v8.v.n; })) q9 = q; }); if (q9 >= 0) break; } if (j >= k) continue;
      var tot8 = 0, h8, parla8 = w8.slice(1 + v8.len).join(" ") + " | " + pz.slice(k + 1, k + 6).join(" | "), m8 = parla8.match(/(?:^| )(?:un[ao]?|due|tre|quattro) (?=(?:con|senza|normal|classic|ben|poco|al|cottura|baby|alta|tagliat|doppi)\S*(?: |$))/g) || []; m8.forEach(function (x) { tot8 += NUM[x.trim()]; }); if (m8.length < 2 || tot8 !== n8) continue;
      // in mezzo non dev'esserci altro di ordinato: solo pezzi di quella riga
      var altro8 = false; for (h8 = j; h8 < k && !altro8; h8++) { var w0 = pz[h8].split(" "); altro8 = vociIn(w0).some(function (z) { return NUM[w0[z.i - 1]] != null && z.nomi.indexOf(v8.v.n) < 0; }); } if (altro8 || k - j < 2) continue;
      pz[j] = w9.slice(0, q9).join(" ") || "ok"; for (h8 = j + 1; h8 < k; h8++) if (!/(?:^| )(?:per le|alle|minuti|ora|nome)(?: |$)/.test(pz[h8])) pz[h8] = "ok"; cambiato = true; break;
    }
    function ordinate(fino) { var l = []; for (var a = 0; a < fino; a++) { var w = pz[a].split(" "), qui = []; w.forEach(function (y, q) { if (NUM[y] == null || !(NUM[y] >= 1)) return; var q2 = q + 1; while (/^(?:altr[aoei]|pizz[ae]|panin[oi]|piadin[ae]|con|col|coi|alla|al|di|la|il|le|i|gli|l')$/.test(w[q2] || "")) q2++; if (trova(w, q2).some(function (z) { return z.v; })) qui.push({ j: a, q: q, f: w.length }); }); qui.forEach(function (x, n9) { if (qui[n9 + 1]) x.f = qui[n9 + 1].q; while (x.f > x.q + 1 && /^(?:e|poi|anche)$/.test(w[x.f - 1])) x.f--; }); l = l.concat(qui); } return l; }
    for (k = 1; k < pz.length; k++) {
      // «…quattro margherite, di cui una doppia mozzarella | esatto»: ridice tutto l'ordine in una frase, e lui conferma. Se prima si era parlato solo di quel prodotto, vale questa
      if (k + 1 < pz.length && (m = /^((?:(?:ok|allora|quindi|ripeto|bene|perfetto) )*)(due|tre|quattro|cinque|sei|sette|otto|nove|dieci) ((?:\S+ ){1,3}?)di cui (?:un[ao]?|due|tre|quattro|cinque) \S.*$/.exec(pz[k])) && /(?:^| )(?:esatto|giusto|esattamente|corretto)(?: |$)/.test(pz[k + 1])) {
        var suo5 = trova(m[3].trim().split(" "), 0).filter(function (z) { return z.v && z.len === m[3].trim().split(" ").length; }).map(function (z) { return z.v.n; })[0], tutti5 = []; if (!suo5) continue;
        for (j = 0; j < k; j++) vociIn(pz[j].split(" ")).forEach(function (z) { if (!/^(?:e|con|senza|piu|doppi[ao]|di)$/.test(pz[j].split(" ")[z.i - 1] || "")) tutti5 = tutti5.concat([z.nomi]); });
        if (tutti5.length && tutti5.every(function (n) { return n.indexOf(suo5) >= 0; })) { for (j = 0; j < k; j++) if (vociIn(pz[j].split(" ")).length || /^(?:(?:e|poi|no|anzi|di cui) )*un[ao] (?:con|senza|doppi)/.test(pz[j])) pz[j] = "ok"; cambiato = true; continue; }
      }
      // «la seconda falla wurstel e patatine»
      if ((m = /^(?:(?:no|scusa|scusi|anzi|ah|eh|aspetta|senti|guarda|ma|ok) )*(?:la|il|l'|alla|al|nella) ?(prima|primo|seconda|secondo|terza|terzo|quarta|quarto|ultima|ultimo) (?:pizza |piadina |burger )?(?:(?:me la|me lo|ce la|la|lo) )?(?:falla|fallo|fammela|fammelo|facciamola|facciamolo|fai|fa|faccia|facciamo|metti|mettila|mettilo|diventa|voglio|vorrei|cambio con|cambia con|cambiala con|cambialo con|cambiamo con)(?: diventare)? (?:(?:una|un|la|il|con) )*(\S.*)$/.exec(pz[k])) && vociIn(m[2].split(" ")).length && !m[2].split(" ").some(function (y) { return NUM[y] != null; })) {
        var l5 = ordinate(k), n5 = { prim: 0, second: 1, terz: 2, quart: 3 }[m[1].slice(0, -1)], x5 = /^ultim/.test(m[1]) ? l5[l5.length - 1] : l5[n5]; if (!x5 || l5.length < 2) continue; var w5 = pz[x5.j].split(" "); if (NUM[w5[x5.q]] !== 1) continue;
        pz[x5.j] = w5.slice(0, x5.q + 1).concat(m[2].replace(/(?: (?:grazie|per favore|va bene|ok))+$/, "").split(" "), w5.slice(x5.f)).join(" "); pz[k] = "ok"; cambiato = true; continue;
      }
      // «un calzone con prosciutto e funghi | calzone farcito, quindi»: è lo stesso
      if (/^(?:(?:ok|allora|quindi|va bene|e|il|un|bene) )*calzone farcito(?: (?:allora|quindi|ok|uno|un|giusto|va bene))*$/.test(pz[k])) { var c5 = pz.slice(0, k).join(" | "); if ((c5.match(/ calzone /g) || []).length === 1 && / calzone (?:con|e|al|col) /.test(c5) && c5.indexOf("farcito") < 0) { pz[k] = "ok"; calz9 = true; cambiato = true; } continue; }
      // «alle nove meno cinque | facciamo nove»: l'ora tonda
      if ((m = /^((?:(?:no|ok|guarda|meglio|allora|eh) )*)(?:facciamo|fai|diciamo|meglio) (?:le |alle )?(sette|otto|nove|dieci|undici|dodici|venti|ventuno)(?: in punto| precise)?((?: (?:va bene|ok))*)$/.exec(pz[k])) && /(?:^| )(?:per le|alle|le|verso|ora)(?: |$)/.test(pz[k - 1] + " " + (pz[k - 2] || "")) && !vociIn(pz[k - 1].split(" ")).length) { pz[k] = m[1] + "facciamo per le " + m[2] + m[3]; cambiato = true; }
    }
    return cambiato || s.trim() !== t.join(" ") ? pz.join(" | ").split(" ").filter(Boolean) : t;
  }
  var calz9 = false;
  function nienteMenu(t) {
    var s = " " + t.join(" ") + " "; if (s.indexOf("|") < 0 || !/ (?:sol[oi]|soltanto|solamente|niente menu|senza menu) /.test(s) || !/ (?:menu|patatine|fritte) /.test(s)) return t;
    var pz = s.trim().split("|").map(function (x) { return x.trim(); }), k, j, q, m, fatto = false, SCUSE = "(?:(?:no|anzi|ma|scusa|scusi|scusami|guarda|aspetta|ok|allora|si|ah|eh|niente|fai|fammi|fammelo|fammela|facciamo|fate|lascia|metti|dai|meglio|e|il menu no|niente menu|senza menu|non in menu|non lo voglio in menu|il menu non lo voglio) )*", FINE = "(?: (?:grazie|senza menu|va bene|ok|basta|niente menu|per favore|senza niente|e basta))*$";
    function burgerIn(w) { var l = [], q = 0; while (q < w.length) { var c = trova(w, q).filter(function (z) { return z.v && /^(?:burger|panino)$/.test(z.v.cat); }).sort(function (a, b) { return b.len - a.len; })[0]; if (c) { l.push({ q: q, len: c.len, n: c.v.n }); q += c.len; } else q++; } return l; }
    for (k = 1; k < pz.length; k++) {
      m = new RegExp("^(" + SCUSE + ")(?:(?:solo|soltanto|solamente) (?:(?:il|i|l'|un|la) )?(.+?)(?: da sol[oa])?|(?:(?:il|l'|un) )?(.+?) (?:da sol[oa]|solo panino|solo burger|senza menu|non in menu))" + FINE).exec(pz[k]); if (!m && !(m = /^((?:(?:no|anzi|ma|scusa|scusi|guarda|ok|allora|ah|eh) )*(?:niente|senza) menu)(?: (?:grazie|va bene|ok))*$/.exec(pz[k]))) continue;
      var che = m[2] || m[3] || "", chi = che ? burgerIn(che.split(" "))[0] : null, nome = chi && chi.len === che.split(" ").length ? chi.n : "", generico = !che || /^(?:panin[oi]|burger|hamburger)$/.test(che); if (!nome && !generico) continue;
      for (j = k - 1; j >= 0 && /^(?:(?:ok|si|eh|ah|va bene|perfetto) ?)*(?:(?:e|con|da|che|quale|cosa|di) )*(?:bibita|bibite|bevanda|bere|fritto|)$/.test(pz[j]); j--) { } if (j < 0) continue;
      // «un Dodi burger | con le patatine? | no, solo il burger»: la domanda è di lei, e non ordina niente (30/12/2026)
      if (/^(?:(?:e|vuoi|vuole|volete|lo vuoi|lo vuole|la vuoi|ok|allora|anche) )*(?:(?:con|in|col|e) )?(?:le |il )?(?:patatine(?: fritte)?|menu(?: completo| combo)?)(?: (?:e|con) (?:la )?(?:bibita|coca|da bere))?$/.test(pz[j]) && /^(?:(?:no|anzi|guarda|scusa) )/.test(pz[k] + " ")) { for (var j7 = j - 1; j7 >= 0 && /^(?:(?:ok|si|eh|ah|va bene|perfetto) ?)*$/.test(pz[j7]); j7--) { } if (j7 >= 0 && burgerIn(pz[j7].split(" ")).length && !/ menu | patatine /.test(" " + pz[j7] + " ")) { pz[j] = pz[k] = "ok"; fatto = true; continue; } }
      var w = pz[j].split(" "), suoi = burgerIn(w).filter(function (b) { return !nome || b.n === nome; }); if (suoi.length !== 1 || !(/ menu /.test(" " + pz[j] + " ") || /(?:^| )(?:no|anzi|niente|scus[aei]\S*|guarda|senza) /.test(m[1] + " "))) continue; var b = suoi[0];
      var da = b.q; while (da > 0 && /^(?:menu|completo|combo|con|il|un|di|del|da|in|grande|bibita|hamburger|burger|panino)$/.test(w[da - 1]) && !(w[da - 1] === "un" && w[da] !== "menu" && w[da - 2] !== "con")) da--;
      var num = NUM[w[da - 1]] != null ? w[da - 1] : NUM[w[da]] != null ? w[da++] : ""; if (!num || NUM[num] > 1) continue; var inizio = w.slice(0, da - 1), a = b.q + b.len, tolte = 0, resta = [];
      // dopo il nome: restano le modifiche («senza cipolla», «al sangue»); «in menù», il fritto e la bibita vanno via, fino alla prossima cosa col numero
      for (q = a; q < w.length;) {
        var c = trova(w, q).filter(function (z) { return z.v && /^(?:fritto|bevanda)$/.test(z.v.cat); }).sort(function (x, y) { return y.len - x.len; })[0]; if (/^patatine$/.test(w[q]) && !c) c = { len: 1 };
        if (c && resta[resta.length - 1] !== "senza") { while (/^(?:con|e|la|le|il|i|gli|l'|una|un|uno|in|al|alla|degli|delle)$/.test(resta[resta.length - 1] || "")) resta.pop(); q += c.len; if (w[q] === "fritte") q++; tolte++; continue; }
        if (w[q] === "menu") { while (/^(?:in|con|il|a|al|un|e)$/.test(resta[resta.length - 1] || "")) resta.pop(); q++; tolte++; while (/^(?:completo|combo|grande)$/.test(w[q] || "")) q++; continue; }
        if (NUM[w[q]] != null && !(trova(w, q + 1).some(function (z) { return z.v && /^(?:fritto|bevanda)$/.test(z.v.cat); }))) { resta = resta.concat(w.slice(q)); break; }
        resta.push(w[q++]);
      }
      if (!tolte && !/ menu /.test(" " + w.slice(0, b.q).join(" ") + " ")) continue;
      pz[j] = inizio.concat([/^(?:un|una|uno)$/.test(num) ? "un" : num], w.slice(b.q, a), resta).join(" "); pz[k] = "ok"; fatto = true;
    }
    return fatto ? pz.join(" | ").split(" ").filter(Boolean) : t;
  }
  function soloPanino(t) {
    t = (" " + t.join(" ") + " ").replace(/ sol[oi] (?:i |il )?panini(?= )/g, " solo panino").trim().split(" "); t = oSolo(t);
    if (!/ panin[oi] /.test(" " + t.join(" ") + " ")) return { t: t, chiedi: false };
    // «in menù? | no, solo i panini e le mozzarelline»: ridice quello che ha già ordinato
    var pz5 = t.join(" ").split("|").map(function (x) { return x.trim(); }), fr5 = new RegExp("^(?:(?:no|si|ok|grazie|allora) )*sol[oi] (?:i |il )?panin[oi]((?: (?:e|piu|con) (?:(?:le|la|gli|i|una|un|l'|delle|degli|due|de|te) )?(?:porzion[ei] di )?" + FRITTI9 + ")+)(?: (?:grazie|va bene|ok))*$"), m5;
    for (var k5 = 1; k5 < pz5.length; k5++) if ((m5 = fr5.exec(pz5[k5])) && pz5.slice(0, k5).some(function (x) { var w5 = x.split(" "); return vociIn(w5).some(function (z) { return /^(?:burger|panino)$/.test(z.cat) && (NUM[w5[z.i - 1]] != null || NUM[w5[z.i - 2]] != null); }); }) && (m5[1].match(new RegExp(FRITTI9, "g")) || []).every(function (f) { return (" " + pz5.slice(0, k5).join(" ") + " ").indexOf(" " + f.split(" ")[0] + " ") >= 0; })) { pz5[k5] = "no solo panino"; t = pz5.join(" | ").split(" ").filter(Boolean); }
    var pz = t.join(" ").split("|").map(function (x) { return x.trim(); }), out = [], k, chiedi = false, visto = false;
    // «menù con patatine | o solo panino?»: la domanda spezzata dal respiro è una sola
    for (k = pz.length - 1; k > 0; k--) if (PAN_O.test(pz[k]) && PAN_FINE.test(pz[k - 1])) { pz[k - 1] += " " + pz[k]; pz.splice(k, 1); }
    function haPanino(x) { var w = x.split(" "); return w.some(function (y, q) { return trova(w, q).some(function (z) { return z.v && (z.v.cat === "burger" || z.v.cat === "panino"); }) || y === "burger" || y === "hamburger" || (/^panin[oi]$/.test(y) && NUM[w[q - 1]] != null); }); }
    for (k = 0; k < pz.length; k++) {
      var x = pz[k], m = PAN_DOM.exec(x), prima = m ? x.slice(0, m.index).trim() : "";
      if (m && /(?:^| )senza(?: le)?$/.test(prima)) x = (prima + " patatine " + x.slice(m.index + m[0].length).trim()).trim();      // «e un altro senza patatine, solo panino»: lo dice lui, non è la domanda
      else if (m && (visto || haPanino(prima))) {
        var q = k + 1; while (/^(?:(?:si|ok|allora|eh|ah) ?)+$/.test(pz[q] || "")) q++;
        // «con patatine o solo panino | cos'è che vuoi | ti | con le mozzarelline» (cassa, 01/01/2027 19:37): risponde con un altro fritto, dopo un'altra domanda
        // di lei. Il fritto entra nel menù da solo e non c'è più niente da chiedere (cervello 40)
        var q9 = q; while (q9 < q + 3 && /^(?:cos' e che (?:vuoi|vuole|volete)|(?:che )?cosa (?:vuoi|vuole|volete)|con (?:che )?cosa|ti|te|dimmi|cioe|eh|ah)$/.test(pz[q9] || "")) q9++;
        if (PAN_RIS.test(pz[q] || "")) pz[q] = "ok";
        else if (new RegExp("^(?:(?:no|si|ok|allora|anche|facciamo|fai|fammi) )*(?:con|col|coi) (?:(?:le|la|gli|i|l'|delle|degli|dei) )?" + FRITTI9 + "(?: (?:si|ok|grazie|va bene))*$").test(pz[q9] || "")) { /* ha risposto */ }
        else if (!new RegExp("^(?:(?:no|si|ok|allora|va bene|anche|facciamo|fai|fammi) )*(?:senza (?:le )?)?" + PAN_MENU).test(pz[q] || "")) chiedi = true;
        x = (prima.replace(/(?:^| )tutt[ei](?: e (?:due|tre|quattro|cinque|sei))?$/, "") + " " + x.slice(m.index + m[0].length).trim()).trim() || "ok";      // «tutti solo panino e tre patatine»: non sono «tutti e tre»
      } else if (visto && PAN_RIS.test(x)) { x = "ok"; if (/^(?:(?:ok|e|li|le|lo|si|allora|vuoi|vuole|volete|fai|facciamo|in|con|al|il|tutti|tutte|entrambi|due|tre|quattro|cinque) )*menu$/.test(out[out.length - 1] || "")) out[out.length - 1] = "ok"; }      // «menù? | no, solo il panino»
      if (haPanino(x)) visto = true;
      out.push(x);
    }
    return { t: out.join(" | ").split(" ").filter(Boolean), chiedi: chiedi };
  }
  // LE DOMANDE CHE LA RAGAZZA FA PER ESSERE SICURA, su cose già dette: non aggiungono niente. Telefonate rifatte il 30/12/2026 su quelle vere del 29:
  // «…e una porzione di patatine fritte a parte | le patatine a parte, non sulla pizza? | no no, a parte» · «in menù con patatine? | sì, con patatine tutti e due»
  // «degli anelli di cipolla e delle crocchette | una porzione e una porzione? | sì, una e una» · «…e uno tonno e cipolla | tonno e cipolla tutto? | sì, tutto»
  function perSicurezza(t) {
    var s = " " + t.join(" ") + " "; if (!/ (parte|porzione|patatine|tutto|tutta|una e una|uno e uno) /.test(s)) return t;
    var pz = s.trim().split("|").map(function (x) { return x.trim(); }), viste = false, k, x, m, qualcosa = false, prima = "";
    for (k = 0; k < pz.length; k++) {
      x = pz[k];
      if (viste && /^(?:(?:si|no|ok|e|ma|allora|quindi|bene|certo|scusa|ti|di|li|ci) )*(?:non|no) (?:sull[ae]|nell[ae]|sopra(?: la| alla)?|dentro(?: la| alla)?|in|insieme(?: alla)?) pizz[ae](?: (?:vero|giusto|si|no|ok))*$/.test(x)) { pz[k] = "ok"; continue; }
      if (viste && /^(?:(?:si|no|ok|e|ma|allora|quindi|bene|certo|scusa|ti|di|li|ci) )*(?:(?:le|la) )?(?:(?:patatin[ae]|patat[ae])(?: fritt[ae])? )?a parte(?: (?:non|no) (?:sull[ae]|nell[ae]|sopra|dentro|in|insieme)(?: (?:la|le|alla|alle))?(?: pizz[ae])?)?(?: (?:vero|giusto|si|no|ok|grazie|certo))*$/.test(x)) { pz[k] = "ok"; continue; }
      if (viste && /^(?:\S+ ){1,3}patatine a parte$/.test(x) && !/(?:^| )(?:un|una|due|tre|quattro|cinque|sei|con|altr[eao]|anche|piu|ancora|porzion[ei]) /.test(x)) { pz[k] = "ok"; continue; }
      if (/(?:porzion[ei] di patat|patatine fritte|patate fritte|patatine a parte|(?:una|due|tre) patatin[ae] a parte)/.test(x)) viste = true;
      if (qualcosa && /^(?:(?:si|ok|allora|quindi|e|bene|certo) )*un[ao](?: porzione)? (?:(?:e|ha|a|o) )?un[ao](?: porzione)?(?: (?:si|ok|giusto|va bene|perfetto|grazie))*$/.test(x)) {
        // dice i numeri delle ultime due cose: «due anelli di cipolla (era «degli anelli») e delle crocchette | una porzione e una porzione?»
        for (var kp = k - 1; kp >= 0 && (pz[kp] === "ok" || pz[kp] === ""); kp--) { }
        if (kp >= 0) { var wp = pz[kp].split(" "), dove = []; wp.forEach(function (y, q) { if (!dove.length || q >= dove[dove.length - 1].f) { var c9 = trova(wp, q).filter(function (z) { return z.v && !z.v.soloIng; }).sort(function (g, h) { return h.len - g.len; })[0]; if (c9) dove.push({ i: q, f: q + c9.len }); } });
          if (dove.length === 2) dove.slice().reverse().forEach(function (d) { var u = wp[d.i - 1]; if (u !== undefined && (NUM[u] != null || /^(?:degli|delle|dei|gli|le|i)$/.test(u))) wp[d.i - 1] = "una"; }); pz[kp] = wp.join(" "); }
        pz[k] = "ok"; continue;
      }
      if (/(?:^| )(?:in |con |al |a )?menu(?: con (?:le )?patatine)?$/.test(prima) && /^(?:(?:si|ok|certo|va bene|perfetto|e|sei|\S{1,3}) ){0,3}con (?:le )?patatine(?: (?:tutt[ie] e due|entramb[ie]|tutt[ie]|si|ok|grazie|per tutt[ie](?: e due)?))*$/.test(x) && pz.slice(0, k).some(function (y) { return /(?:^| )patatin[ae](?: |$)/.test(y); })) { pz[k] = "ok"; continue; }
      m = /^(?:(?:ok|si|allora|quindi) )*(.+?) (?:tutto|tutta|tutto quanto|intero|intera)(?: quant[oa])?$/.exec(x);
      if (m && m[1].length > 4 && (" " + prima).slice(-m[1].length - 1) === " " + m[1]) { pz[k] = "ok"; continue; }
      if (!qualcosa) { var w = x.split(" "); qualcosa = w.some(function (y, q) { return trova(w, q).some(function (z) { return z.v && !z.v.soloIng; }); }); }
      if (x && !/^(?:si|ok|certo|va bene|perfetto)$/.test(x)) prima = x;
    }
    return pz.join(" | ").split(" ").filter(Boolean);
  }
  // LE PIZZE CHE DA NOI NON CI SONO. «Una carbonara», «due americane»: prima sparivano senza dire niente, o diventavano una delle nostre che suona simile. Adesso diventano «PIZZA» con la domanda.
  // Se la ragazza ha già detto che non c'è («la carbonara non ce l'abbiamo»), non resta niente (30/12/2026)
  var ESTRANEE = "(?:carbonar[ae]|calabres[ei]|tiroles[ei]|roman[ae]|american[ae]|hawaian[ae]|parmigian[ae]|burrat[ae]|ortolan[ae]|valtellin[ae]|vulcan[oi]|infern[oi]|pescator[ae]|montanar[ae]|campagnol[ae]|tropical[ei]|norma|nettuno|bismarck|biancaneve|genoves[ei]|emilian[ae]|modenes[ei]|bolognes[ei]|romagnol[ae]|sard[ae]|toscan[ae]|ligure|lucan[ae]|abruzzes[ei]|catanes[ei]|palermitan[ae]|sorrentin[ae]|kebab|tedesc[ah]e?|grec[ah]e?|spagnol[ae]|turc[ah]e?|cacciator[ae]|tartuf[oi]|tartufat[ae]|bresaol[ae]|gamberetti|frutti di mare|mare e monti|terra e mare|quattro salumi|al pesto|pesto)", fuori9 = [];
  // Modi di dire che confondevano (30/12/2026)
  function dettoStrano(t) {
    var s = " " + t.join(" ") + " ", p = s, togli9 = [];
    // «ho chiamato cinque minuti fa»: non è l'ora dell'ordine (30/12/2026)
    s = s.replace(/ (?:(?:neanche|circa|tipo|un) )?(?:(?:un|due|tre|cinque|sette|dieci|quindici|venti|trenta|quaranta|pochi|qualche) minut[oi]|minuto|mezz' ?ora|mezzora|un' ?ora|ora|or' ?ora|poco|un po'?) fa(?= )/g, " prima").replace(/ (?:(?:anche|pure|magari|massimo) )?(?:un|due|tre|cinque|dieci|quindici|venti) minut[oi] (?:dopo|prima|in piu|in meno|di ritardo|piu tardi)(?= )/g, "");
    // «una pizza da dividere in tre», «tagliata in sei»: non sono tre pizze
    s = s.replace(/ (?:da )?(divider[el]a?|dividerl[ao]|divis[ao]|tagliat[ao]|tagliarl[ao]|tagliare) in (?:due|tre|quattro|cinque|sei|otto|dodici)(?: (?:pezzi|parti|fette|spicchi|persone))?(?= )/g, function (m, w) { return /^tagl/.test(w) ? " tagliata" : ""; });
    // «una speck e brie, no scusa, speck e zola»: è la stessa, detta meglio
    s = s.replace(/ (un|una|uno|due|tre|quattro|cinque|sei) ((?:pizz[ae] )?)(\S{4,})((?: (?!\||un |una |uno |due |tre |quattro )\S+){0,5}?) (?:no scus[ai]|no aspett[ai]|anzi no|no anzi|scus[ai] no|scus[ai]|anzi|no no|no(?= (?:(?:un|una|uno|la|il|l') )?\S+ (?:e|con) )) (?:(?:un|una|uno|la|il|l') )?\3(?= (?!no ))/g, function (m, n, pz, nome) { return trova([nome], 0).some(function (z) { return z.v && !z.v.soloIng; }) ? " " + n + " " + pz + nome : m; });
    // «un hamburger | quale? | il Dodi»: risponde. (Non «un dodi e un classic | quale in menù? | il dodi»: c'era già)
    s = s.replace(/ \| ((?:(?:ok|si|certo) )?(?:qual[ei]|che (?:burger|hamburger|panino|tipo)|che)(?: (?!\|)\S+){0,3}) \| (?:il|lo|la|quello|quella|l'|un|uno) (?=(dodi|chicken|classic|veggie|burgerredolo|burger) )/g, function (m, d, nome, dove, tutta) { return new RegExp(" (?:un|una|uno|due|tre|quattro|cinque|i|menu) " + nome + " ").test(tutta.slice(0, dove + 1)) ? m : " | " + d + " | un "; });
    // «cottura? | media»
    s = s.replace(/ \| (?:(?:la|e|e la|come|come la vuoi la|come la vuole la|che) )?cottura(?: (?:della carne|del burger|dell' hamburger|della svizzera|normale|media))? \| (?:(?:la|una|direi|allora) )?(media|al sangue|ben cott[ao]|poco cott[ao])(?= )/g, function (m, c) { return " | ok | " + (c === "media" ? "cottura media" : c); });
    // «…esatto, tagliati, grazie»: detto da solo al plurale vale per tutti (30/12/2026: ne tagliava uno)
    s = s.replace(/ \| ((?:(?:esatto|si|ok|perfetto|giusto|va bene|certo|gia|bene|grazie|anche|pero) )*)(tagliate|tagliati)((?: (?:grazie|per favore|per cortesia|se puoi|se puo|se riesci|mi raccomando))*) (?=\||$)/g, function (m, a, w, b, dove, tutta) { return (a || b) && !/^\| (?:no|inter)/.test(tutta.slice(dove + m.length)) ? " | tutte tagliate " : m; });
    // «la capricciosa senza uovo, se c'è»
    s = s.replace(/ (?:sempre )?se (?:(?:c'|ce l'|ci) ?(?:e'?|ha|hanno|sono|avete)|possibile|e'? possibile|si puo|potete|riuscite)(?= (?:\||e (?:un|una|due|tre|quattro) |per |grazie|$))/g, "");
    // «l'uovo nella capricciosa non c'è»: allora il «senza uovo» di prima non serve
    s = s.replace(/ \| (?:(?:no|guarda|ma|eh|si|pero) )*(?:(?:il|lo|la|l'|i|le|gli) )?((?!non )\S+(?: \S+)?) (?:nella|nel|nell'|sulla|sul|sull'|dentro la|in) (?:(?:pizza|la|il) )?(\S+(?: \S+)?) (?:gia )?non (?:c' e'?|ci sono|ce l' ha|ce l' hanno|ci va|ci vanno|ce li ha|ce le ha)(?= )/g, function (m, ing, nome, dove, tutta) {
      var i9 = trova(ing.split(" "), 0).filter(function (z) { return z.len === ing.split(" ").length; }), p9 = trova(nome.split(" "), 0).filter(function (z) { return z.v && z.len === nome.split(" ").length; }); if (!i9.length || !p9.length) return m; togli9.push([ing, nome]); return " | ok"; });
    togli9.splice(0).forEach(function (c) { var q9 = s.indexOf(" " + c[1] + " "); if (q9 < 0) return; var coda9 = s.slice(q9 + c[1].length + 1), taglio9 = coda9.search(/ (?:\||e (?:un|una|due|tre|quattro|poi) )/), qui9 = taglio9 < 0 ? coda9 : coda9.slice(0, taglio9); s = s.slice(0, q9 + c[1].length + 1) + qui9.replace(new RegExp(" (?:e )?senza (?:(?:il|lo|la|l'|i|le|gli) )?" + c[0].replace(/[^a-z' ]/g, "") + "(?= |$)"), "") + (taglio9 < 0 ? "" : coda9.slice(taglio9)); });
    // «due baby, margherita e wurstel»: una per tipo (30/12/2026)
    s = s.replace(/ (due|tre|quattro) (?:pizz[ae] )?baby (?:\| )?((?:(?!\||un |una |uno |due |tre |quattro |con |senza |per |alle )\S+ )+)/g, function (m, n, lista) {
      var w = lista.trim().split(" "), q = 0, nomi = [], c; while (q < w.length) { if (/^(?:e|ed)$/.test(w[q]) || w[q] === "") { q++; continue; } c = trova(w, q).filter(function (z) { return z.v && z.v.cat === "pizza" && !z.v.soloIng; }).sort(function (a, b) { return b.len - a.len; })[0]; if (!c) break; nomi.push(w.slice(q, q + c.len).join(" ")); q += c.len; }
      return nomi.length === NUM[n] && nomi.length > 1 ? " " + nomi.map(function (x) { return "una " + x + " baby"; }).join(" e ") + " " + w.slice(q).join(" ") + (q < w.length ? " " : "") : m; });
    // «una bianca con cotto e funghi e una patatine e wurstel tagliate»: una sola non è «tagliate», lo sono tutte (30/12/2026, telefonate p)
    s = s.replace(/((?: (?!\|)\S+)*) (un|una|uno) ((?:(?!\||un |una |uno |due |tre |quattro |tutt)\S+ ){1,8}?)((?:ben |poco )?(?:tagliate|tagliati|cotte|cotti|sottili|alte))(?= (?:\||e (?!un)|per |grazie|$))/g, function (m, testa, n, cosa, come) { return / (?:un|una|uno|due|tre|quattro|cinque) /.test(testa + " ") && !/ (?:tutt[ei]|le|i|gli) /.test(" " + cosa) && !/ (?:patatine|crocchette|alette|olive|verdure|melanzane|zucchine|acciughe) $/.test(" " + cosa) ? testa + " " + n + " " + cosa + "tutte " + come : m; });
    // «due Dodi in menù con patatine, uno con la coca e uno con la Fanta»: due menù diversi · «cottura della carne? | media»
    s = s.replace(/ (due|tre|quattro|cinque|sei|sette|otto|nove|dieci|dodici) ((?:\S+ ){1,3}?)(?:in |a )?menu ((?:(?:con|e) (?:le )?patatine(?: fritte)? )?)(?:\| )?(?:di cui )?(?:e )?(un|uno|una|due|tre|quattro|cinque|sei) (?:con |alla |al )?(?:la |il |l' ?)?((?!con )\S+(?: (?!e |uno |una |un |due |tre |quattro |cinque |sei |l')\S+)?) (?:\| )?(?:e )?(un|uno|una|due|tre|quattro|cinque|sei|l' ?altr[oa]|gli altri|le altre) (?:con |alla |al )?(?:la |il |l' ?)?((?!con )\S+(?: (?:zero|naturale|frizzante|lemon|limone|pesca|al limone|alla pesca))?)(?= )/g, function (m, tot, nome, pat, n1, b1, n2, b2) {
      var nb = trova(nome.trim().split(" "), 0).filter(function (z) { return z.v && /^(?:burger|panino|piadina)$/.test(z.v.cat) && z.len === nome.trim().split(" ").length; }), beve = function (x) { return trova(x.trim().split(" "), 0).some(function (z) { return z.v && z.v.cat === "bevanda" && z.len === x.trim().split(" ").length; }); };
      var N = NUM[tot], a = NUM[n1], b = NUM[n2] == null ? N - a : NUM[n2]; if (!nb.length || !beve(b1) || !beve(b2) || a + b !== N || b < 1) return m; pat = pat.trim().replace(/^(?:con|e) (?:le )?/, "con ") || "con patatine"; var sua = function (n, be) { return (n === 1 ? "un" : UNITA9[n]) + " " + nome.trim() + " in menu " + pat + " e " + be.trim(); };
      return " " + sua(a, b1) + " e " + sua(b, b2); });
    s = s.replace(/ (?:cottura|cotta|cotti) (?:della |dell' ?|del |di )(?:carne|hamburger|burger|svizzera)(?= )/g, " cottura").replace(/ cottura (?:\| )?(media|al sangue|ben cott[aeio]) (?:per )?(?:(?:le|i) )?tutt[ei](?: e (?:due|tre|quattro))?(?= )/g, " | tutti cottura $1").replace(/ (?:per )?tutt[ei] e (?:due|tre|quattro) (?:la |con )?(?:cottura|cotta) (media|al sangue)(?= )/g, " tutti cottura $1").replace(/ (?:e )?(?:che|quale|quali) sals[ae](?: (?:vuoi|vuole|volete|metto|mettiamo|ti metto|preferisci|preferisce|ci metto))? \| (?:(?:la|il|solo|ok|si|quella|salsa) )*(ketchup|maionese|barbecue|bbq|senape|salsa rosa|piccante|aioli)(?= )/g, " con salsa $1").replace(/ con salsa (ketchup|maionese|senape)(?= )/g, " con $1").replace(/ (?:e )?(?:che|quale|quali) sals[ae](?: (?:vuoi|vuole|volete|metto|mettiamo|ti metto|preferisci|preferisce|ci metto))?(?= (?:\||$))/g, " | ok");
    // «se riesci tagliale tutte» · «una con cipolla e una senza niente» · «venti e zero cinque»
    s = s.replace(/ (?:(?:e|se riesci|se riuscite|se potete|se puoi|puoi|potete|me le) )*(?:tagliale|tagliatele|tagliarle|tagliamele|tagliatemele|tagliarmele|me le tagli|me le tagliate|le puoi tagliare|le potete tagliare)(?: tutte)?(?= )/g, " tutte tagliate").replace(/ (un|una|uno) senza niente(?= (?:\||e |per |$))/g, " $1 normale").replace(/ e zero (cinque|otto|uno|due|tre|quattro|sei|sette|nove)(?= )/g, " e $1");
    // «due Chicken, uno in menù con patatine e tè alla pesca, l'altro solo panino»: uno e uno
    s = s.replace(/ due ((?:\S+ ){1,3}?)(?:di cui )?(?:un|uno|una) (?:in |a )?menu ((?:(?!\||un |uno |una |due |l' ?altr)\S+ )*?)(?:e )?(?:un altro|l' ?altr[oa]|un|uno|una) (solo panino|da sol[oa]|sol[oa]|normale)(?= )/g, function (m, nome, con, come) { var w9 = nome.trim().split(" "); return trova(w9, 0).some(function (z) { return z.v && /^(?:burger|panino)$/.test(z.v.cat) && z.len === w9.length; }) ? " un " + nome.trim() + " in menu " + con.replace(/ e $/, " ") + "e un " + nome.trim() + " solo panino" : m; });
    // «la pizza a pranzo la fate? | no, oggi solo panini, piadine e burger»: dice che cosa c'è
    s = s.split("|").map(function (x) {
      if (/ (?:un|una|uno|due|tre|quattro|cinque|sei) /.test(x) || !/ (?:panini|piadine|insalatone|insalate|pizze|fritti|burger|hamburger)(?: \S+){0,3} $/.test(x)) return x;      // («niente piadina», «solo il burger»: quello è un ordine che cambia)
      if (/ (?:il|l'|un|quel|solo) (?:burger|hamburger) $/.test(x) && !/ (?:oggi|abbiamo|facciamo|fate|avete|panini|piadine|insalatone) /.test(x)) return x;
      return /(?:^| )(?:abbiamo|facciamo|fate|avete|ci sono|c' ?e'?|oggi|a pranzo|solo|soltanto|solamente)(?: (?!un |una |uno |due |tre |quattro )\S+){0,3}? (?:panin[oi]|piadin[ae]|burger|hamburger|insalaton[ae]|insalate|pizze|fritti)(?:(?: (?:e|o|poi|anche|i|le|gli))* (?:panin[oi]|piadin[ae]|burger|hamburger|insalaton[ae]|insalate|pizze|fritti))* $/.test(x) && !/ solo panin[oi] $/.test(x.replace(/ (?:oggi|facciamo|abbiamo|fate|avete) .*/, " @")) ? " ok " : x; }).join("|");
    s = s.split("|").map(function (x) { return /^ (?:(?:e|o|anche|poi|solo|oggi|i|le|gli|delle|dei|con|sì|si|no) )*(?:panini|piadine|burger|hamburger|insalatone|insalate|pizze|fritti)(?:(?: (?:e|o|poi|anche|i|le|gli|oppure))* (?:panini|piadine|burger|hamburger|insalatone|insalate|pizze|fritti|panino|piadina|insalatona))* $/.test(x) && !/^ (?:burger|hamburger) $/.test(x) ? " ok " : x; }).join("|");
    // «tagliate a metà? | sì, tutti e due»: tutte · «un Dodi al sangue | un Classic ben cotto | tutti e due con patatine»: la pausa non stacca
    s = s.replace(/ \| (?:(?:le|li|ve li|te li|ve le|te le) )?tagliat([ei])(?: (?:a meta|in due))?(?= \| (?:(?:si|ok|certo|grazie|perfetto) )*(?:si|ok|certo|grazie|perfetto|tutt[ei]|entramb[ie])(?: |$))/g, " | tutte tagliate").replace(/ \| (tutt[ei] e (?:due|tre|quattro)|entramb[ei]) (?=con )/g, " $1 ").replace(/((?: (?!\|)\S+)+) \| ((?:e |poi )?(?:un|una|uno) (?:(?!\|)\S+ ){1,6}?tutt[ei] e due )/g, function (m, a, b) { return / (?:un|una|uno) (?:(?!un |una |uno )\S+ ?)+$/.test(a) && (b.match(/(?:^| )(?:un|una|uno) /g) || []).length === 1 ? a + " e " + b.replace(/^(?:e|poi) /, "") : m; }).replace(/ \| tutte tagliate \| (?:(?:si|ok|certo) )*(?:\| )?tutt[ei](?: e (?:due|tre|quattro))?(?= (?:\||$))/g, " | tutte tagliate | ok");
    s = s.replace(/ \| (?:(?:e|allora|ok) )*((?!il |un |uno |due |tre )(?:(?!\|)\S+ ){1,2}?)(?:cottura media|media|cottura|che cottura|come lo (?:vuoi|vuole|faccio|facciamo)(?: di cottura)?) \| (?=(?:(?:si|no|lo|ok|allora|la|per favore) )*(?:ben cott[oa]|poco cott[oa]|al sangue|media|cottura media|normale)(?: |$))/g, function (m, n) { var w9 = n.trim().split(" "); return trova(w9, 0).some(function (z) { return z.v && z.v.cat === "burger" && z.len === w9.length; }) ? " | il " + n + "cottura media | " : m; });
    s = s.replace(/ (?:il|del) pane (?:lo|la|ce lo) (?:vuole|vuoi|volete|metto|mettiamo|aggiungo)(?= )/g, " | ok");
    // «nel veggie metto tutto?» · «senza pomodoro il veggie»: il veggie senza pomodoro
    s = s.replace(/ (?:nel|nella|sul|sulla|nell'|sull') (?:\S+ ){1,3}?(?:ci )?(?:metto|mettiamo|vuoi|vuole|volete|lascio) (?:tutto|di tutto|tutti gli ingredienti)(?= (?:\||$))/g, " | ok");
    s = s.replace(/ \| ((?:(?:si|no|ok|allora|guarda) )*)(senza (?:(?:il|lo|la|l'|i|le|gli) )?(?:(?!\||il |la |lo |i |le |gli |per |e )\S+ ){1,3}?)(il|la|lo|l'|i|le|gli) ((?:(?!\|)\S+ ?){1,3}?) (?=(?:\||$|per |e |grazie))/g, function (m, pre, sen, art, nome) { return trova(nome.trim().split(" "), 0).some(function (z) { return z.v && !z.v.soloIng && z.len === nome.trim().split(" ").length; }) ? " | " + pre + art + " " + nome.trim() + " " + sen.trim() + " " : m; });
    // «la speck e brie ce l'avete? | il brie no, abbiamo speck e zola | allora una speck e zola»: chiede, non ordina
    s = s.replace(/ (?:e )?(?:la|il|lo|l'|le|i) ((?:(?!\||una |un |due |tre )\S+ ){1,5}?)(?:ce l' ?avete|ce l' ?hai|la fate|lo fate|le fate|li fate|ce le avete|ce li avete|la avete|c' ?e'?)(?: ancora| anche)? \| ((?:(?!\|)\S+ )*?)(?:no|non (?:ce )?(?:l' ?|la |lo |le |li )?(?:abbiamo|facciamo|ho))((?: (?!\|)\S+)*)(?= )/g, function (m, cosa, prima, dopo) { return vociIn(cosa.trim().split(" ")).length || new RegExp("(?:^| )" + ALTRI9 + "(?: |$)").test(cosa) ? " ok | ok" : m; });
    // «quattro pizze: due margherite, una con il crudo e una con le verdure»: se i conti tornano solo contandole tutte, sono altre pizze e non due margherite con qualcosa sopra (30/12/2026)
    var dette9 = pizzeDette(s.trim().split(/ +/)); if (dette9 >= 3) {
      var ps9 = s.trim().split("|").map(function (x) { return x.trim(); }), conta5 = function (x) { var w = x.split(" "), som = 0; w.forEach(function (y, q) { if (NUM[y] >= 1 && !/^(?:pizze|euro|minuti|persone|e|\|)$/.test(w[q + 1] || "") && !/^(?:alle|le|per|ore|tra|fra)$/.test(w[q - 1] || "")) som += NUM[y]; }); return som; };
      // anche con una pausa in mezzo («quattro pizze | due margherite | una con il crudo e una con le verdure»)
      ps9.some(function (x, y) { for (var z = y, som = 0; z < ps9.length && z <= y + 4; z++) { som += conta5(ps9[z]); if (som > dette9) return false; if (som === dette9) { if (!ps9.slice(y, z + 1).some(function (q) { return /(?:^| )(?:un|una|uno) con /.test(q); }) || (z > y && !ps9.slice(0, y + 1).some(function (q) { return /(?:^| )pizze(?: |$)/.test(q); }))) return false; for (var q9 = y; q9 <= z; q9++) ps9[q9] = (" " + ps9[q9] + " ").replace(/ (?:e )?(?:poi )?(un|una|uno) con /g, " poi $1 con ").trim(); return true; } } return false; });
      s = " " + ps9.join(" | ") + " "; }
    // «una rucola a crudo», «una con il crudo messo dopo»: è lui quello a crudo, non un'altra pizza (30/12/2026: ne faceva due, zitto)
    s = s.replace(/ (un|una|uno|due|tre|quattro|cinque|sei) (?:pizz[ae] )?(?:(?:con|al|alla|col|coi) )?(?:(?:il|la|lo|i|gli|le|l') )?(prosciutto crudo|crudo|rucola|bufala|speck|salmone|stracciata di bufala|stracciata|pomodorini|bresaola) (?:(?:messo|messa|aggiunto|aggiunta|mettilo|mettila) (?:dopo|alla fine|a crudo|in uscita|a fine cottura|fuori cottura)(?: (?:la )?cottura)?|a crudo|fuori cottura|dopo (?:la )?cottura|in uscita|a fine cottura)(?= )/g, " $1 $2 con $2 a crudo");
    s = s.replace(/ ((?:prosciutto )?crudo|rucola|bufala|grana|scaglie di grana|speck|salmone) (?:messo|messa|aggiunto|aggiunta|mettilo|mettila) (?:dopo|alla fine|a crudo|in uscita|a fine cottura)(?: (?:la )?cottura)?(?= )/g, " $1 a crudo");
    // «una mexicana, poi?»: in fondo alla frase «poi» lo chiede lei, e la mexicana è quella di prima
    s = s.replace(/ ((?!(?:e|ma|si|no|ok|allora|bene|\|) )\S+) (e poi|poi) \| /g, " $1 | $2 | ").replace(/ ((?!(?:e|ma|si|no|ok|allora|bene|\|) )\S+) (e poi|poi) $/, " $1 | $2 ");
    // «tre menù con il Dodi burger»: il menù è quello
    s = s.replace(/ (menu (?:completo )?(?:con|col|al|del|da)) (?:il|lo|la|l'|un|uno|una|i) (?=(?:dodi|chicken|classic|veggie|burger|burgerredolo|hamburger) )/g, " $1 ");
    // «due baby margherita e una normale diavola», «…e una normale alle melanzane»: normale vuol dire non baby
    s = s.replace(/ (un|una|uno|due|tre|quattro|cinque|sei) (?:pizz[ae] )?normal[ei] (?:(?:al|alla|alle|ai|agli) )?(?=(\S+)(?: (\S+))?(?: (\S+))? )/g, function (m, n, a, b, c) { return trova([a, b, c].filter(Boolean), 0).some(function (z) { return z.v && z.v.cat === "pizza"; }) ? " " + n + " " : m; });
    // «una pizza con mozzarella, pomodorini, rucola e grana»: la mozzarella (e il pomodoro) ci sono già. Se non c'è altro è una margherita
    s = s.replace(/ (pizz[ae]) con (?:(?:il |la )?(?:pomodoro|mozzarella)(?! di )(?: e)? ){1,2}(?=(\S*))/g, function (m, z, dopo) { return trova([dopo], 0).some(function (x) { return x.ing || (x.v && (x.v.ing || x.v.soloIng)); }) || /^(?:quattro|salame|verdure|aceto|olio|scaglie)$/.test(dopo) ? " " + z + " con " : /^(?:\||per|e|alle|)$/.test(dopo) ? " " + z + " margherita " : m; });
    // «una birra rossa»: il colore della birra, non la pizza rossa · «con pane normale»: il pane c'è già
    s = s.replace(/ (birr[ae]) (?:ross[ae]|bianc(?:a|he)|biond[ae]|scur[ae]|chiar[ae])(?= )/g, " $1").replace(/ (?:con |col )?(?:il )?pane normale(?= )/g, "");
    // «subito, dieci minuti? | quindici | va bene»: vale il numero che dice lei (30/12/2026)
    s = s.replace(/ (?:(?:tra|fra) )?(cinque|dieci|quindici|venti|trenta) (minuti(?: \S+){0,2}) \| (?:(?:no|eh|guarda|meglio|almeno|sono|ce ne vogliono|ne servono) )*(dieci|quindici|venti|venticinque|trenta|quaranta)(?= \|(?: (?:ok|si|va bene|perfetto|certo|d'accordo|benissimo|grazie))+(?: |$))/g, function (m, a, c, b) { return NUM[b] > NUM[a] ? " tra " + b + " minuti | ok" : m; });
    // «tra dieci minuti | facciamo venti | va bene venti»: vale l'ora che dice lei e lui accetta (30/12/2026: restava la prima)
    s = s.replace(/ (tra|fra) (\S+) (minuti)((?: (?!\|)\S+){0,5}) \| (?:(?:no|eh|guarda|meglio|diciamo|facciamo|fai|almeno|ci vuole|ci vogliono|sono|un po di piu) )+(?:(?:tra|fra) )?(cinque|dieci|quindici|venti|venticinque|trenta|trentacinque|quaranta|quarantacinque|cinquanta|mezz'ora|un'ora)(?: minuti)?((?: (?!\|)\S+){0,3}) \| (?=(?:(?:ah|e|si) )*(?:va bene|ok|si|perfetto|benissimo|d'accordo|certo)(?: |$))/g, function (m, a, n, mi, x, nuovo) { return (NUM[n] == null ? m : " " + a + " " + nuovo + (/ora$/.test(nuovo) ? "" : " minuti") + " | ok | "); });
    // «una coca piccola | una lattina | sì»: è la stessa coca, dice com'è
    s = s.replace(/ ((?:un|una|due|tre|quattro) (?:coca(?: cola)?|coche|fanta|sprite|birr[ae]|coca zero) (?:piccol[ae]|medi[ae]|normal[ei]|grand[ei])) \| (?:(?:in|da|ok|si|allora) )*(?:un|una|due|tre|quattro|in|la|le) (?:lattin[ae]|bottigli[ae]|bottigliett[ae])(?= )/g, " $1 | ok");
    // «due panini con la cotoletta»: da noi è il chicken burger · «abbiamo la mozzarella senza lattosio | perfetto»: lo dice lei, non è un'aggiunta
    s = s.replace(/ (un|uno|due|tre|quattro|cinque|sei) (?:panin[oi]|hamburger|burger) (?:con |al |di |col )(?:la |il )?(?:cotoletta(?: di pollo)?|pollo(?: fritto| impanato)?)(?= )/g, " $1 chicken burger").replace(/ \| (?:(?:si|certo|ok) )*(?:abbiamo|c' e|ho) (?:la )?mozzarella senza lattosio(?= )/g, " | ok");
    // «con un filo d'olio»
    s = s.replace(/ (?:un )?filo (?:d'|di) ?olio(?= )/g, " olio");
    // «la baby quanto è grande?», «quant'è grande il mezzo metro?»: una domanda
    s = s.replace(/ (?:(?:ma|e|la|il|le|una|un) )*(?:pizz[ae] |mezzo metro |baby |pizz[ae] baby )+(?:quant' ?e'?|quanto e'?|com' e'?) (?:grande|grandi|lung[oa]|larg[oa])(?= )/g, " ok").replace(/ (?:quant' ?e'?|quanto e'?) (?:grande|grandi|lung[oa]|larg[oa]) (?:(?:la|il|una|un) )?(?:pizz[ae] baby|baby|mezzo metro|pizz[ae])(?= )/g, " ok");
    // «una pizza grande | grande abbiamo il mezzo metro | ok allora un mezzo metro»
    s = s.replace(/ (?:un|una|due) pizz[ae] (?:grand[ei]|famigli[ae]|gigant[ei]|maxi)((?: \|(?: (?!un |una |due |\|)\S+)*){0,2} \|(?: \S+)*? (?:mezzo metro|mezzi metri) )/g, " ok$1");
    return s === p ? t : s.trim().split(/ +/);
  }
  // «La boscaiola ha i funghi porcini? | sì, porcini e salsiccia | ottimo, me ne dia due»: chiede cosa c'è sopra, non ordina. «Me ne dia due» è di quella (30/12/2026: due pizze in più, zitte)
  var INGR9 = /^(?:il|lo|la|l'|i|le|gli|e|o|con|di|dei|del|della|delle|si|no|certo|esatto|solo|anche|ha|c'|e'|ci|sono|sopra|dentro|poi|un|po|po'|piu|tutto|quello|basta|ok)$/;
  function soloIngredienti(w) { var q = 0, n = 0, c; while (q < w.length) { c = trova(w, q).filter(function (z) { return z.ing || z.v && (z.v.ing || z.v.soloIng); }).sort(function (a, b) { return b.len - a.len; })[0]; if (c) { q += c.len; n++; } else if (INGR9.test(w[q]) || new RegExp("^" + ALTRI9 + "$").test(w[q])) q++; else return -1; } return n; }
  function chiedeCosaHa(t) {
    var s = " " + t.join(" ") + " "; if (!/ (?:ha|hanno|c'|ci sono|con|dentro|sopra|ai|hai) /.test(s) || s.indexOf("|") < 0) return t;
    var pz = s.split("|").map(function (x) { return x.trim(); }), k, m, v, q, r, cosa9, fatto = false, NUM9 = "(una|un|uno|due|tre|quattro|cinque|sei)";
    for (k = 0; k < pz.length; k++) {
      m = /^((?:.* )?)(?:la|il|lo|l'|le|i|nella|sulla|nel|sul) ((?:pizza )?\S+(?: \S+){0,2}?) (?:ha|hanno|c' ha|c' e'?|ci sono|viene con|e'? con|sono con|ce l' ha)(?: (?:sopra|dentro|anche|gia|solo))* (.+)$/.exec(pz[k]) || (/^(?:si|no|certo|esatto)(?: |$)/.test(pz[k + 1] || "") ? /^((?:.* )?)(?:la|il|lo|l'|le|i) ((?:pizza )?\S+(?: \S+){0,2}?) (?:ai|a i|hai i|hai) (.+)$/.exec(pz[k]) : null); cosa9 = null;
      if (!m && (cosa9 = /^((?:.* )?)(?:la|il|lo|l'|le|i|nella|sulla|nel|sul) ((?:pizza |piadina |insalatona )?\S+(?: \S+){0,2}?) (?:(?:che )?cosa |che |cos' ?|com' ?|come )(?:ha|hanno|c' e'?|e'?|e' fatta|mettete|ci mettete|contiene)(?: (?:sopra|dentro|di buono|fatta|fatto))*$/.exec(pz[k])) && soloIngredienti((pz[k + 1] || "").split(" ")) >= 1 && !/(?:^| )(?:una|due|tre) /.test(pz[k + 1]) && !pz.slice(0, k).concat([cosa9[1]]).some(function (x) { return (" " + x + " ").indexOf(" " + cosa9[2].replace(/^(?:pizza|piadina|insalatona) /, "") + " ") >= 0; })) m = [cosa9[0], cosa9[1], cosa9[2], pz[k + 1]];
      if (!m) continue;
      var gen9 = /^(piadina|insalatona) /.exec(m[2]), nm = m[2].replace(/^(?:pizza|piadina|insalatona) /, "").split(" "); v = trova(nm, 0).filter(function (z) { return z.v && (z.v.cat === "pizza" || cosa9 || gen9) && z.len === nm.length; })[0]; if (gen9) nm = [gen9[1]].concat(nm); if (!v || vociIn(m[1].split(" ")).length || soloIngredienti(m[3].split(" ")) < 1) continue;
      if (/ (?:un|una|uno|due|tre|quattro) $/.test(" " + m[1])) continue;
      pz[k] = m[1].trim() || "ok"; fatto = true; for (q = k + 1; q < k + 4 && pz[q] !== undefined && !/(?:^| )(?:una|due|tre|quattro) /.test(pz[q]) && soloIngredienti(pz[q].split(" ")) >= 0; q++) pz[q] = "ok";
      for (r = q; r < pz.length && r < q + 3; r++) {
        var n9 = new RegExp("(^| )(?:(?:me|mi|ce|gliene|ne) ?(?:ne )?(?:dia|dai|da|fai|fa|faccia|metta|metti|prepari|prepara|segni|segna|prendo|voglio|vorrei|prendiamo|facciamo|mandi)|fammene|fammine|dammene|mettimene|fanne|facciamone|prendiamone|preparamene|segnamene) " + NUM9 + "(?= |$)").exec(pz[r]);
        if (n9 && !trova(pz[r].split(" "), pz[r].slice(0, n9.index + n9[0].length).split(" ").length).some(function (z) { return z.v; })) { pz[r] = pz[r].slice(0, n9.index) + n9[1] + n9[2] + " " + nm.join(" ") + pz[r].slice(n9.index + n9[0].length); break; }
        var u9 = /(^| )(?:allora|ok|si|va bene|perfetto|dai) (?:quella|prendo quella|la prendo|fammi quella|una di quelle|vada per quella)(?= |$)/.exec(pz[r]); if (u9) { pz[r] = pz[r].slice(0, u9.index) + u9[1] + "una " + nm.join(" ") + pz[r].slice(u9.index + u9[0].length); break; }
      }
    }
    return fatto ? pz.join(" | ").split(" ").filter(Boolean) : t;
  }
  // «Due piadine, una crudo e una cotto e fontina», «tre insalatone, una nordica e due caprese», «due panini: un alpino e una messicana»: dopo l'annuncio le prossime due, tre… sono di quel genere,
  // non pizze. Si scrive solo quando ci sono tutte (30/12/2026: la seconda piadina diventava una pizza, zitto)
  var GENERI9 = { "piadine": ["piadina", "piadina"], "insalatone": ["insalatona", "insalatona"], "panini": ["panino", "panino"] };
  function dentroCategoria(t) {
    var out = t.slice(), k, q, g, tot, messe, i;
    for (k = 1; k < out.length; k++) {
      g = GENERI9[out[k]]; if (!g || !(NUM[out[k - 1]] >= 2)) continue; tot = 0; messe = [];
      for (q = k + 1; q < out.length && tot < NUM[out[k - 1]]; q++) {
        if (/^(?:\||e|allora|poi|sono|si|ok|dimmi|come|quali|che|gusti|gusto|bene|va|ah|eh|:)$/.test(out[q])) continue;
        i = q; var n = NUM[out[q]]; if (/^l'?$/.test(out[q]) && /^altr[oa]$/.test(out[q + 1] || "")) { n = 1; i = q + 1; } else if (/^l'altr[oa]$/.test(out[q])) n = 1; else if (n != null && /^altr[aeio]$/.test(out[q + 1] || "")) i = q + 1;
        // «due piadine | una crudo e stracchino | … | cotto e fontina»: ne manca una, e quella detta senza numero dopo una pausa è lei
        if ((n == null || !(n >= 1)) && messe.length && tot === NUM[out[k - 1]] - 1 && out[q - 1] === "|") {
          var ult9 = trova(out, q).filter(function (z) { return z.v && (z.v.cat === g[1] || (g[1] !== "panino" && z.v.cat === "pizza" && (z.v.ing || z.v.soloIng))); }).sort(function (a, b) { return b.len - a.len; })[0], ne9 = ult9 ? out.slice(q, q + ult9.len).join(" ") : "";
          if (ult9 && /^(?:e|con|\|)$/.test(out[q + ult9.len] || "|") && !messe.some(function (z) { return z[3] === ne9; }) && !out.slice(k, q).some(function (z, y) { return /^(?:nome|ora|chiami)$/.test(z); })) { messe.push([q, q - 1, 1, ne9]); tot++; q += ult9.len - 1; continue; }
        }
        if (n == null || !(n >= 1)) { if (!messe.length) break; continue; }
        var da = i + 1; if (/^(?:con|al|alla|ai|col)$/.test(out[da] || "")) da++; if (/^(?:il|lo|la|le|i|gli|l')$/.test(out[da] || "") && da > i + 1) da++;
        var c = trova(out, da).filter(function (z) { return z.v && (z.v.cat === g[1] || (g[1] !== "panino" && z.v.cat === "pizza" && (z.v.ing || z.v.soloIng))) || (g[1] !== "panino" && z.ing); }).sort(function (a, b) { return b.len - a.len; })[0];
        if (!c || out[i + 1] === g[0]) { messe = []; break; }
        messe.push([q, i, n, c.tok ? c.tok.join(" ") : out.slice(da, da + c.len).join(" ")]); tot += n; q = da + c.len - 1;
      }
      if (!messe.length || tot !== NUM[out[k - 1]]) continue;
      for (q = messe.length - 1; q >= 0; q--) out.splice(messe[q][0], messe[q][1] - messe[q][0] + 1, messe[q][2] === 1 ? "una" : UNITA9[messe[q][2]], messe[q][2] > 1 ? out[k] : g[0]);
      out.splice(k - 1, 2, "ok");
      // «tre panini, un alpino e due messicana | un alpino, due messicana»: le ridice senza dire «panino»
      var fine9 = out.indexOf("|", k), dopo9 = fine9 < 0 ? "" : " " + out.slice(fine9).join(" ") + " ";
      if (dopo9) { messe.forEach(function (x) { if (new RegExp(" pizz[ae] " + x[3] + " ").test(dopo9)) return;
          var numeroNome = x[3].replace(/[^a-z' ]/g, "").replace(/(c|g)[ao]$/, "$1(?:[ao]|h[ei]|i)").replace(/[aeio]$/, "[aeio]");      // «due messicana | due messicane»
          dopo9 = dopo9.replace(new RegExp(" ((?:un|una|uno|due|tre|quattro|cinque|l' altr[oa]) )?" + numeroNome + "(?= )", "g"), function (m, nn, dove9, tutta9) { var pr = tutta9.slice(0, dove9).split(" ").pop(); return !nn && /^(?:con|e|piadina|piadine|insalatona|insalatone|panino|panini|di|al|alla|il|lo|la|senza|doppio|un|una|uno|due|tre|quattro|cinque|altra|altro)$/.test(pr) && pr !== "e" ? m : " " + (nn || "") + (nn && NUM[nn.trim()] > 1 ? Object.keys(GENERI9).filter(function (z) { return GENERI9[z] === g; })[0] : g[0]) + " " + x[3]; }); });
        out = out.slice(0, fine9).concat(dopo9.trim().split(/ +/)); }
      k = 0; if (out.length > 600) break;
    }
    return out;
  }
  // I nomi detti al contrario. «Una salamino e zola» è la zola e salamino. «Una friarielli e salsiccia», «una pizza con la grana e la rucola»: il primo non è una pizza (grana, uova, friarielli… sono solo
  // aggiunte), il secondo sì: si scrive prima quello che è una pizza, se no restava «una pizza, quale?» (30/12/2026)
  function alContrario(t) {
    var s = " " + t.join(" ") + " ", out, k, q, a, b, c;
    if (/ (?:salamino|salame) /.test(s) && / (?:zola|gorgonzola) /.test(s)) t = s.replace(/ (un|una|uno|due|tre|quattro|cinque|sei|pizza|pizze|meta|mezza) ((?:pizz[ae] )?(?:con |col |al |alla )?(?:il |lo |la )?)(?:salamino(?: piccante)?|salame piccante|salame) (?:e |con |ed )?(?:lo |il |la |le )?(?:zola|gorgonzola)(?= )/g, " $1 $2zola e salamino").trim().split(" ");
    out = t.slice();
    for (k = 0; k < out.length; k++) {
      if (NUM[out[k]] == null && !/^(?:pizza|pizze|meta|mezza)$/.test(out[k])) continue;
      q = k + 1; if (/^pizz[ae]$/.test(out[q] || "")) q++; var conPizza = q > k + 1 || /^pizz[ae]$/.test(out[k]); if (/^(?:con|col|ai|alla|al|coi)$/.test(out[q] || "")) { if (!conPizza) continue; q++; } if (/^(?:la|il|lo|le|i|gli|l')$/.test(out[q] || "")) q++;
      a = trova(out, q).filter(function (z) { return z.v; }).sort(function (x, y) { return y.len - x.len; })[0]; if (!a || !a.v.soloIng || a.v.pizza) continue;
      b = q + a.len; if (!/^(?:e|ed|con)$/.test(out[b] || "")) continue; b++; if (/^(?:la|il|lo|le|i|gli|l')$/.test(out[b] || "")) b++;
      c = trova(out, b).filter(function (z) { return z.v; }).sort(function (x, y) { return y.len - x.len; })[0]; if (!c || c.v.cat !== "pizza" || !c.v.ing || c.v.soloIng) continue;
      out = out.slice(0, q).concat(out.slice(b, b + c.len), ["e"], out.slice(q, q + a.len), out.slice(b + c.len)); k = b + c.len - 1;
    }
    return out;
  }
  function fuoriMenu(t) {
    t = alContrario(dettoStrano(dentroCategoria(chiedeCosaHa(t)))); fuori9 = []; var s = (" " + t.join(" ") + " ").replace(/ (un|una|uno|due|tre|quattro|cinque|sei|la|le|pizza|pizze|metro|meta|tutto|tutta|e|con) napoletan[ae](?= )/g, " $1 napoli"); t = s.trim().split(" "); if (!new RegExp(" " + ESTRANEE + " ").test(s)) return t;
    var re = new RegExp(" (un|una|uno|un'|due|tre|quattro|cinque|sei) (pizz[ae] )?((?:(?:al|alla|ai|con|con la|con il|con i|coi|col) )?)(" + ESTRANEE + ")(?= )", "g"), via = {};
    s = s.replace(re, function (m, n, pz, con, w, dove) {
      if (con && !pz) return m;      // «una con la burrata»: è una pizza nostra con una cosa in più, lo chiede già il resto
      if (trova(w.split(" "), 0).some(function (z) { return z.v && !z.v.soloIng && z.len === w.split(" ").length; })) return m;      // nel menù c'è
      var poi = s.slice(dove + m.length), rif = poi.split("|").slice(0, 5).some(function (x) { return x.indexOf(" " + w + " ") >= 0 && / (?:non|finit[aeio]|dispiace|purtroppo|niente|no) /.test(x); }) || /^ (?:\| (?:(?:eh|ah|no|mi|dispiace|purtroppo|quella|quello|la|lo) )*(?:no )?(?:non (?:ce )?(?:la|lo|l'|le|li|ne|c'|ce l') ?(?:abbiamo|facciamo|ho|e'|e)|quella non|non c' e|non e nel menu|mi dispiace))/.test(poi);
      if (rif) { via[w] = 1; return " ok @via"; }
      if (fuori9.indexOf(w) < 0) fuori9.push(w); return " " + n + " pizzaestranea" + fuori9.indexOf(w);
    });
    // con lei se ne va quello che ci andava sopra («una bresaola e rucola»)
    s = s.replace(/ @via((?: (?!\||un |una |uno |un' |due |tre |quattro |cinque |poi |per |alle )\S+)*)(?= )/g, "");
    // la frase in cui lei dice che non c'è: via
    if (Object.keys(via).length) s = " " + s.trim().split("|").map(function (x) { x = " " + x.trim() + " "; return Object.keys(via).some(function (w) { return x.indexOf(" " + w + " ") >= 0; }) && / (?:non|finit[aeio]|dispiace|purtroppo|no) /.test(x) && !new RegExp(" (?:allora|facciamo|fai|fammi) (?:un|una|due|tre) ").test(x) ? "ok" : x.trim(); }).join(" | ") + " ";
    return s.split(" ").filter(Boolean);
  }
  // IL PRANZO SENZA PIZZA. «Una Fillo», «un Alpino», «due piadine Riki e una Viki»: i nomi che ci sono solo fra le piadine o fra i panini valgono anche senza dire «piadina» o «panino». Prima sparivano,
  // zitti (30/12/2026, telefonate del pranzo: 13 giuste su 24). «Una crudo», «una messicana», «una dodi» restano quello che sono: la pizza, il burger
  function senzaGenere(t) {
    t = (" " + t.join(" ") + " ").replace(/ (panin[oi]) (?:al |alla |di )?(alpini|boscaiol[aie]|messican[ie]|zingarati)(?= )/g, function (m, p, n) { return " " + p + " " + (n === "alpini" ? "alpino" : n === "zingarati" ? "zingarata" : /^b/.test(n) ? "boscaiolo" : "messicana"); }).trim().split(" ");
    var out = [], q = 0, ctx = "", da, c, pp, nome, w0 = " " + t.join(" ") + " ", metri = / metr[oi] /.test(w0), dette = / panin[oi] /.test(w0), n;
    // «caprese | una betty | …»: detto da solo, di quelli che non sono nomi di persona
    var pezzi5 = w0.trim().split("|").map(function (x) { return x.trim(); }), agg5 = false; pezzi5 = pezzi5.map(function (x, k) {
      var nudo5 = x.replace(/^(?:(?:e|allora|si|ok|ciao|buongiorno|vorrei|volevo|poi) )+/, "").split(" "); if (!nudo5[0] || nudo5.length > 3 || /(?:^| )nome(?: |$)/.test(pezzi5[k - 1] || "") || /(?:^| )(?:quale|quali|che|o|oppure|avete|fate)(?: |$)/.test((pezzi5[k - 1] || "") + " " + x)) return x;
      var c5 = trova(nudo5, 0).filter(function (z) { return z.v && z.len === nudo5.length; }); if (!c5.length || c5.some(function (z) { return !/^(?:piadina|panino|insalatona)$/.test(z.v.cat) || /^(?:MICHELA|GIO|VIKI|RIKI|PACI|TERZ|DEP|MODENA|DODI|LOLLO|JONNY|BETTY|SHERYL|NEELA)$/.test(z.v.n); })) return x;
      if (pezzi5.some(function (y, j) { return j !== k && (" " + y + " ").indexOf(" " + nudo5.join(" ") + " ") >= 0 && j < k; })) return x;
      agg5 = true; if (c5.length === 1) return x.slice(0, x.length - nudo5.join(" ").length) + "una " + (c5[0].v.cat === "insalatona" ? "insalatona " : "") + nudo5.join(" "); return x.slice(0, x.length - nudo5.join(" ").length) + "una " + nudo5.join(" "); });
    if (agg5) t = pezzi5.join(" | ").split(" ");
    while (q < t.length) {
      if (/^piadin[ae]$/.test(t[q])) ctx = "piadina"; else if (/^panin[oi]$/.test(t[q])) ctx = "panino"; else if (/^(?:insalat[ae]|insalaton[ae])$/.test(t[q])) ctx = "insalatona"; else if (/^pizz[ae]$/.test(t[q])) ctx = "pizza";
      if (NUM[t[q]] == null && !(/^altr[aoei]$/.test(t[q]) && /^(?:l'|un'|un|le|gli)$/.test(t[q - 1] || ""))) { out.push(t[q++]); continue; }
      da = q + 1; while (/^altr[aoei]$/.test(t[da] || "")) da++; if (/^(?:alla|all'|al|con|di)$/.test(t[da] || "")) da++; if (da - q > 1 && /^(?:la|l')$/.test(t[da] || "")) da++;
      c = trova(t, da); pp = c.filter(function (z) { return z.v && /^(?:piadina|panino)$/.test(z.v.cat); }).sort(function (a, b) { return b.len - a.len; })[0]; nome = pp ? t.slice(da, da + pp.len) : []; n = pp ? pp.v.n : "";
      var doppio = pp && c.some(function (z) { return z.len >= pp.len && z !== pp && (z.ing || z.cottura || z.v && z.v.cat !== pp.v.cat); }), uno = /^(?:un|uno)$/.test(t[q]);
      if (doppio) {      // lo stesso nome sta anche altrove: decide come lo dice
        if (n === "BOSCAIOLO" && nome[0] === "boscaiolo" && (uno || ctx === "panino")) { doppio = false; if (!dette) scelte9.push({ di: ["BOSCAIOLO"], t: "panino, o la pizza Boscaiola?" }); }
        else if (n === "NUTELLA") doppio = / pizz[ae] (?:alla|con la|con|di) nutella /.test(w0);
        else if (n === "DODI" && pp.v.cat === "piadina" && t[q] === "una" && ctx === "piadina") doppio = false;
        else if (n === "MESSICANA" && nome[0] === "messicana" && ctx === "panino") { doppio = false; if (!dette) scelte9.push({ di: ["MESSICANA"], t: "panino, o pizza?" }); }
        else if (n === "CAPRESE") { if (ctx === "piadina") doppio = false; else if (ctx !== "insalatona") { scelte9.push({ di: ["CAPRESE"], t: "insalatona, o piadina?" }); out.push(t[q], NUM[t[q]] > 1 ? "insalatone" : "insalatona"); out = out.concat(nome); q = da + pp.len; continue; } }
      }
      if (!pp || doppio || (n === "TERZ" && (uno || metri))) { out.push(t[q++]); continue; }
      out.push(t[q]); if (/^altr[aoei]$/.test(t[q + 1] || "")) out.push(t[q + 1]);
      out.push(NUM[t[q]] > 1 ? (pp.v.cat === "piadina" ? "piadine" : "panini") : pp.v.cat); if (n === "NUTELLA" || n === "ALL'ARRABBIATA") out = out.concat(t.slice(q + 1, da).filter(function (x) { return !/^altr/.test(x); })); out = out.concat(nome); ctx = pp.v.cat; q = da + pp.len;
      if (n === "MODENA" && !/ piadin[ae] /.test(w0)) scelte9.push({ di: ["MODENA"], t: "piadina, o la pizza Vecchia Modena?" });
    }
    return out;
  }
  // L'ECO, IN GENERALE. Le regole sulle ripetizioni nascevano una per telefonata; questa guarda solo il contenuto: se in un pezzo tutti i prodotti, gli ingredienti e i numeri c'erano già, ognuno sulla
  // sua pizza («capricciosa» con la sua «senza olive»), l'ha ridetto la ragazza e non è un altro ordine. Quello che viene dopo («…a che ora?», «…lo taglio?», «…che salsa?») resta.
  // Almeno due cose dette: una sola («una margherita | una margherita») può essere la seconda persona, e ci pensano le altre regole (30/12/2026: 15 giuste su 24 al primo colpo, quasi tutte per questo)
  var ECO_NO = /^(?:poi|anche|ancora|inoltre|altr[aoei]|un'altr[ao]|aggiung\S*|no|non|anzi|invece|togli\S*|leva\S*|pero|ma|vorrei|volevo|voglio|vorremmo|mi|me|fammi|fai|fa|fate|faccia|prendo|prendiamo|prenderei|dammi|dai|metti|mettimi|o|oppure|scusa|scusi|cambi\S*|due di|io|lui|lei|marito|moglie|figli[oa])$/;
  var ECO_TESTA = /^(?:allora|ok|okay|si|quindi|perfetto|benissimo|bene|va|certo|dunque|ripeto|ricapitolo|ricapitolando|ricapitoliamo|riepilogo|abbiamo|sono|sarebbero|ho|hai|detto|scritto|giusto|esatto|e'|e|un|una|uno|il|la|lo|l'|i|gli|le|dei|delle|degli|di|d'|cui|da|con|col|coi|al|alla|ai|alle|allo|posto|del|della|dello|dell'|sopra|piu|pizz[ae]|porzion[ei]|bottigli[ae]|bottigliett[ae]|lattin[ae]|birr[ae]|piadin[ae]|panin[oi]|insalaton[ae]|insalat[ae]|burger|hamburger|menu|in|meta|tutt[oaei]|mezzo|mezzi|metro|metri|gust[oi]|primo|secondo|terzo|normal[ei]|tond[aei]|rotond[aei]|tutto|quell[aeio]|grazie)$/;
  var ECO_CODA = /^(?:che|quale|quali|quanto|quanti|quante|come|cottura|vuoi|vuole|volete|gradisce|altro|altra|poi|nome|nominativo|orario|ora|lo|li|le|la|taglio|tagli\S*|taglia\S*|te|ti|basta|va|giusto|per|alle|all'|verso|entro|fra|tra|a|da|in|sì|si|ok|perfetto|quando|aggiungo|serve|bibite|bevande|bere|solo|passi|passa|viene|vieni)$/;
  function ecoPiena(t) {
    ecoPiena.quante = 0; var pz = t.join(" ").split("|").map(function (x, q9, a9) { x = x.trim(); if (q9 && a9.slice(0, q9).some(function (z) { var z9 = z.trim().split(" "); return vociIn(z9).some(function (v) { return /^(?:burger|panino)$/.test(v.cat) && NUM[z9[v.i - 1]] != null; }); }) && / ?sol[oi] (?:il |i )?panin[oi](?: |$)/.test(x)) { var y9 = (" " + x + " ").replace(/ sol[oi] (?:il |i )?panin[oi](?= )/g, "").replace(/^ e (?=\S)/, " ").trim(); if (vociIn(y9.split(" ")).length) x = y9; } return x.split(" ").filter(Boolean); }), prima = [], gr = 0, k, aperta = null, cambi = [];
    // che cosa c'è in un pezzo: prodotti, ingredienti (col «senza»), cotture, mezzi metri; «g» è la riga a cui appartengono
    function cose(w, continua, k0) {
      var l = [], q = 0, num = null, ini = -1, togli = false, lega = continua, primaCosa = true, nuovo = false; if (!continua) gr++;
      function metti(o) { o.k = k0; o.ini = ini >= 0 ? ini : o.q; l.push(o); num = null; ini = -1; lega = false; nuovo = false; primaCosa = false; }
      while (q < w.length) {
        var x = w[q], c = trova(w, q).filter(function (z) { return z.v || z.ing || z.cottura; }).sort(function (a, b) { return b.len - a.len; })[0];
        if (x === "dodi" && (/^(?:pizzeria|da|pronto)$/.test(w[q - 1] || "") || /^(?:buongiorno|buonasera|buona|ciao|dimmi|ditemi|salve|sono|mi)$/.test(w[q + 1] || ""))) { q++; continue; }      // il nome del locale
        if (/^insalat[ae]$/.test(x) && trova(w, q + 1).some(function (z) { return z.v && z.v.cat === "insalatona"; })) { q++; continue; }      // («un'insalata Caprese»: è il genere)
        if (x === "|") { lega = /^(?:con|col|coi|senza|piu|ben|poco)$/.test(w[q + 1] || ""); togli = false; if (!lega) nuovo = nuovo || false; q++; if (!lega) { l.pausa = true; } continue; }
        if (/^mezz[oi]$/.test(x) && /^metr[oi]$/.test(w[q + 1] || "")) { gr++; metti({ q: q, f: q + 2, nomi: ["1/2 METRO"], n: num, g: gr, cat: "mezzometro" }); q += 2; togli = false; continue; }
        // «quattro naturali», «due zero»: l'acqua e la coca dette a metà
        if (!c && num != null && w[q - 1] !== "acqua" && /^(?:natural[ei]|frizzant[ei]|gas+at[aei]|zero)$/.test(x) && ini === q - 1) { gr++; metti({ q: q, f: q + 1, nomi: [/^n/.test(x) ? "ACQUA NATURALE" : x === "zero" ? "COCA ZERO" : "ACQUA FRIZZANTE"], n: num, g: gr, cat: "bevanda" }); q++; continue; }
        if (!c) {
          if (NUM[x] != null && !/^(?:e|un quarto)$/.test(w[q + 1] || "")) { num = NUM[x]; ini = q; gr++; lega = false; togli = false; primaCosa = false; nuovo = true; }
          else if (/^altr[aoei]$/.test(x)) { gr++; lega = false; togli = false; num = null; nuovo = true; }
          else if (/^(?:senza|niente)$/.test(x) || (x === "posto" && /^d/.test(w[q + 1] || ""))) { togli = true; lega = true; }
          else if (/^(?:con|col|coi|piu|al|alla|ai|alle|allo|doppi[ao]|poc[ao]|tant[ao]|sopra)$/.test(x)) { lega = true; if (/^(?:con|col|coi|piu)$/.test(x)) togli = false; }
          else if (x === "ma") togli = false;
          q++; continue;
        }
        var zero9 = !!(c.v && c.v.n === "COCA COLA" && w[q + c.len] === "zero"); if (zero9) c = { v: { n: "COCA ZERO", cat: "bevanda" }, len: c.len + 1 };      // «due lattine di coca zero»
        var nomi = c.cottura ? [c.cottura] : zero9 ? ["COCA ZERO"] : trova(w, q).filter(function (z) { return z.v && z.len === c.len; }).map(function (z) { return z.v.n; }), solo = !!c.cottura || !!(c.v && c.v.soloIng), sopra = solo || !!(c.v && c.v.ing); if (!nomi.length) nomi = [w.slice(q, q + c.len).join(" ")];
        if (!lega && !solo && num == null && !primaCosa && !nuovo && l.length && (!sopra || !(l[l.length - 1].f === q || /^(?:e|di|il|la|lo|l'|le|i|gli)$/.test(w[q - 1] || "")) || l.pausa)) gr++;      // «diavola margherita», «…e una coca»: un'altra riga
        l.pausa = false;
        metti({ q: q, f: q + c.len, nomi: nomi.map(function (z) { return (togli && sopra ? "-" : "") + z; }), n: num, g: gr, cott: !!c.cottura, norm: /^(?:normal[ei]|classic[ah]e?)$/.test(w[q + c.len] || ""), cat: c.v ? c.v.cat : "", solo: solo, sopra: sopra, con: lega, info: num == null && !lega && /^(?:la|il|lo|le|i|gli|l')$/.test(w[q - 1] || "") && !(l.length && l[l.length - 1].g === gr) }); q += c.len;
        if (togli && !/^(?:e|ne)$/.test(w[q] || "")) togli = false;
      }
      return l;
    }
    function dettoFin(k) { return " " + pz.slice(0, k).map(function (x) { return x.join(" "); }).join(" ") + " "; }
    function pari(a, b) { return a.nomi.some(function (x) { return b.nomi.some(function (y) { return x === y || /^[RV]IKI$/.test(x) && /^[RV]IKI$/.test(y) || /^CALZONE/.test(x) && /^CALZONE/.test(y) && /(?:^| )farcit/.test(dettoFin(b.k + 1) + " " + (pz[b.k + 1] || []).join(" ") + " " + (pz[b.k + 2] || []).join(" ")) || /^COCA COLA/.test(x) && /^COCA COLA/.test(y) || x === "COCA ZERO" && y === "COCA COLA" && !b.norm || (a.f - a.q === 1 && !a.norm && /^(?:COCA|ACQUA|BIRRA) ?/.test(x) && x.split(" ")[0] === y.split(" ")[0]) || /^PATAT(?:E FRITTE|INE)$/.test(x) && /^PATAT(?:E FRITTE|INE)$/.test(y) || /^(?:DIAVOLA|SALAME PICCANTE)$/.test(x) && /^(?:DIAVOLA|SALAME PICCANTE)$/.test(y); }); }); }
    function dellaRiga(g) { return prima.filter(function (p) { return p.g === g; }); }
    function quanteIn(g) { var nd = dellaRiga(g).filter(function (p) { return p.n != null; })[0]; return nd ? nd.n : 1; }
    // i pezzi da «k» in poi, «m» di fila, sono l'eco? Dà che cosa ha toccato, o niente
    function guarda(k, m) {
      var w = [], y; for (y = k; y < k + m; y++) w = w.concat(y > k ? ["|"] : [], pz[y]);
      if (ECO_NO.test(w[0]) || (w[0] === "e" && NUM[w[1]] != null) || PERSONA.test(w.join(" ")) || (m > 1 && / \| (?:(?:ok|si|allora|poi) )*(?:e |poi )+(?:un|una|uno|due|tre|quattro|cinque) /.test(" " + w.join(" ") + " ")) || / (?:le|i|gli|la|il) (?:\S+ ){1,3}?(?:sono|erano|e'|facciamol[aeio]|fall[aeio]) (?:un|una|uno|due|tre|quattro|cinque|sei) /.test(" " + w.join(" ") + " ") || (m > 1 && / (?:le|i|gli) (?:(?!\|)\S+ ){1,2}?(?:due|tre|quattro|cinque|sei|sette|otto|nove|dieci) \| /.test(" " + w.join(" ") + " "))) return null;
      var l = cose(w, false, k), vere = l.filter(function (x) { return !x.cott; }); if (vere.length < 2) return null;
      var inizioUltimo = w.lastIndexOf("|") + 1, coda = w.length, tutto = dettoFin(k);
      // IL RIEPILOGO CONFERMATO: «allora un wurstel, un dodi burger, una marinara | sì, esatto». Comincia con «allora», e chi ascolta conferma. Se una riga o un numero sono diversi da prima, vale il riepilogo (con la
      // domanda), e quello che si era sentito male se ne va. Prima raddoppiava, zitto: 16 ordini su 1500 (30/12/2026). 2 = «esatto», «giusto»; 1 = «sì», «va bene»
      var dopo5 = (pz[k + m] || []).join(" "), fine5 = w.slice(inizioUltimo).join(" "), conferma = !/^(?:(?:ok|okay|bene|benissimo|perfetto|va|si|certo) )*(?:allora|ripeto|ricapitol\S*|riepilog\S*|quindi|dunque) /.test(w.join(" ") + " ") ? 0 :
        /(?:^| )(?:esatto|giusto|esattamente|corretto)(?: |$)/.test(dopo5) || (/ (?:giusto|esatto|corretto)$/.test(fine5) && /^(?:si|esatto|giusto|ok|certo|va bene|perfetto)(?: |$)/.test(dopo5)) ? 2 : /^(?:(?:si|ok|certo|perfetto|va bene|benissimo|bene|brav[oa]|basta|tutto) ?)+$/.test(dopo5) ? 1 : 0, numeri = [];
      // fin dove arriva l'eco: la prima parola che comincia una domanda, dopo almeno due cose
      for (y = Math.max(vere[1].f, inizioUltimo); y < w.length; y++) if (ECO_CODA.test(w[y]) && !(/^sol[oi]$/.test(w[y]) && tutto.indexOf(" " + w[y] + " ") >= 0) && !(/^altr[ao]$/.test(w[y]) && (w[y - 1] === "l'" || l.some(function (x) { return x.q > y && x.q <= y + 3 && !x.cott; }))) && !(/^(?:a|da|in|la|le|lo|li|si|ok|va|per)$/.test(w[y]) && l.some(function (x) { return x.q > y && x.q <= y + 2 && !x.cott; })) && !l.some(function (x) { return y >= x.q && y < x.f; })) { coda = y; break; }
      var dentro = l.filter(function (x) { return x.q < coda; }), domanda = false, giri = [], ultimo = null, visti = {}, usate = [], nuove = [], ricche = [], volte9 = {};
      if (m > 1 && !dentro.some(function (x) { return x.q >= inizioUltimo; })) return null;      // l'ultimo pezzo non dice niente: la finestra è troppo larga
      for (y = 0; y < dentro.length; y++) {
        var x = dentro[y], buone = prima.filter(function (p) { return usate.indexOf(p) < 0 && pari(x, p) && !dellaRiga(p.g).some(function (z) { return z.info; }); });
        if (!buone.length) {
          if (x.n == null && !x.cott && !x.con && ultimo && pari(x, ultimo) && dentro[y - 1].f === x.q && (volte9[ultimo.g] = (volte9[ultimo.g] || 1) + 1) <= quanteIn(ultimo.g)) continue;
          if (y >= 2 && x.n == null && /^(?:la|il|lo|le|i|gli|l')$/.test(w[x.q - 1] || "") && usate.some(function (p) { return pari(x, p); })) { coda = x.q - 1; domanda = true; break; }
          if (x.cott && !dentro.slice(y).some(function (z) { return !z.cott; })) { coda = x.q; break; }
          // «…e nuggets con ketchup»: in più sull'ultima, il resto lo ripete
          if (x.con && x.n == null && x.sopra && y >= 2 && ultimo && ultimo.g === prima[prima.length - 1].g && !dentro.slice(y + 1).some(function (z) { return !z.sopra || z.n != null; })) { coda = x.q; while (coda > 0 && !/^(?:con|col|coi|senza|piu)$/.test(w[coda])) coda--; if (coda > dentro[y - 1].f - 1) break; }
          // «una rucola» sentito da lui, «crudo e rucola» da lei: è quella, detta intera
          var poi9 = dentro[y + 1]; if (x.sopra && !x.solo && !x.con && x.n == null && y && poi9 && poi9.sopra && poi9.g === x.g && !poi9.con && w.slice(x.f, poi9.q).join(" ") === "e") { var sua9 = prima.filter(function (p) { return usate.indexOf(p) < 0 && pari(poi9, p) && !visti[p.g] && dellaRiga(p.g).length === 1; })[0]; if (sua9) { ricche.push({ k: sua9.k, q: sua9.q, f: sua9.f, w: w.slice(x.q, poi9.f) }); giri.push(sua9.g); visti[sua9.g] = 1; usate.push(sua9); ultimo = sua9; y++; continue; } }
          // una riga che prima non si era capita («una ostela» sentito da lui, «una wurstel» da lei): resta solo quella
          if ((y || conferma === 2) && !x.cott && (x.n != null || (!x.con && !x.sopra))) { var fin = y + 1; while (fin < dentro.length && dentro[fin].g === x.g) fin++; nuove.push({ da: x.ini, a: fin < dentro.length ? dentro[fin].ini : coda, nomi: x.nomi }); y = fin - 1; ultimo = null; continue; }
          return null; }
        var precise9 = buone.length > 1 ? buone.filter(function (p) { return !visti[p.g] && p.nomi.some(function (n) { return x.nomi.indexOf(n) >= 0; }); }) : []; if (precise9.length && precise9.length < buone.length && x.cat === "bevanda") buone = precise9;
        var scelta = (ultimo && buone.filter(function (p) { return p.g === ultimo.g; })[0]) || (x.con && x.n == null && ultimo ? null : buone.filter(function (p) { return !visti[p.g] && ultimo && p.g > ultimo.g; })[0] || buone.filter(function (p) { return !visti[p.g]; })[0]); if (!scelta) return null;
        if (x.n != null && x.n !== quanteIn(scelta.g)) {
          // «due menù Dodi, una coca e una Fanta»: erano due righe da uno
          var pezzi7 = buone.filter(function (p) { return !visti[p.g] && dellaRiga(p.g)[0] === p; }); if (pezzi7.length < 2 || !/^(?:burger|panino|piadina)$/.test(x.cat) || pezzi7.reduce(function (n, p) { return n + quanteIn(p.g); }, 0) !== x.n) {
            if (dellaRiga(scelta.g)[0] !== scelta || visti[scelta.g] || scelta.info || prima.filter(function (p) { return pari(x, p) && !p.info; }).length > 1 || / (?:di cui|delle quali|dei quali|di quest[ei]|di quell[ei]|in tutto|normal[ei]|un[ao] (?:con|col|senza)) /.test(tutto)) return null;      // («cinque margherite di cui due col crudo | quindi tre normali e due col crudo»: i numeri cambiano per forza)
            numeri.push({ p: scelta, n: x.n, w: w[x.ini] }); giri.push(scelta.g); visti[scelta.g] = 1; usate.push(scelta); ultimo = scelta; if (x.q >= inizioUltimo) scelta.ultimo = k; continue; }
          pezzi7.forEach(function (p) { usate.push(p); giri.push(p.g); visti[p.g] = 1; }); ultimo = pezzi7[pezzi7.length - 1]; continue; }
        if (/^[RV]IKI$/.test(x.nomi[0]) && x.nomi[0] !== scelta.nomi[0]) scelte9.push({ di: scelta.nomi, t: "Riki, o Viki?" });
        // «due lattine di coca» sentito da lui, «due zero» da lei: lei l'ha sentito bene, è la zero (30/12/2026)
        if (x.nomi[0] === "COCA ZERO" && scelta.nomi[0] === "COCA COLA" && !scelta.norm) ricche.push({ k: scelta.k, q: scelta.q, f: scelta.f, w: ["coca", "zero"], dubbio: { di: ["COCA ZERO"], t: "zero, o normale?" } });
        if (x.nomi[0] === "COCA COLA BOTTIGLIA" && scelta.nomi[0] === "COCA COLA") ricche.push({ k: scelta.k, q: scelta.q, f: scelta.f, w: ["coca", "grande"] });
        if (!ultimo || ultimo.g !== scelta.g) { giri.push(scelta.g); visti[scelta.g] = 1; } usate.push(scelta); ultimo = scelta; if (x.q >= inizioUltimo) scelta.ultimo = k; else if (scelta.ultimo === k) scelta.ultimo = -1;
      }
      var tante5 = giri.length + nuove.length, giuste5 = giri.length - numeri.length, prime5 = prima.filter(function (p, q9) { return !p.info && !p.cott && dellaRiga(p.g)[0] === p; }).map(function (p) { return p.g; }), diverso = (numeri.length || nuove.length) && conferma && tante5 >= prime5.length - 1 && tante5 <= prime5.length + 1 && giuste5 >= 1 &&
        (conferma === 2 ? giuste5 * 2 >= tante5 || (tante5 === prime5.length && usate[0] && dellaRiga(usate[0].g)[0] === prima[0]) : giuste5 >= 2 && (giuste5 * 3 >= tante5 * 2 - 1 || (tante5 === prime5.length && giuste5 * 2 >= tante5)));
      if (numeri.length && !diverso && !(giuste5 >= 3 && numeri.length === 1 && !nuove.length)) return null;
      if (!diverso && nuove.length && (nuove.length * 2 > giri.length || giri.length < 2 || (m > 1 && nuove[nuove.length - 1].da >= inizioUltimo && !usate.some(function (p) { return p.ultimo === k; })))) return null;
      // due righe da una, dette coi numeri e una per pezzo («una margherita | una diavola | una margherita | una diavola»): può essere la seconda persona, decidono le altre regole
      if (m > 1 && giri.length < 3 && !/^(?:allora|quindi|ripeto|ricapitol\S*|dunque)$/.test(w[0]) && dentro.every(function (x, q9) { return x.n === 1 || (q9 && x.g === dentro[q9 - 1].g); }) && !/^(?:si|esatto|giusto|perfetto|ok|certo|brav[oa])(?: |$)/.test((pz[k + m] || []).join(" "))) return null;
      // ogni riga toccata dev'esserci col suo primo nome; se è una riga sola, tutta intera
      if ((!diverso && usate.filter(function (p) { return !p.cott; }).length < 2) || !giri.every(function (g) { var sue = dellaRiga(g); return usate.indexOf(sue[0]) >= 0 || sue[0].con || (g === giri[0] && giri.length >= 3 && dentro[0].g !== (dentro[1] || {}).g && dentro[0].sopra) || (giri.length >= 3 && giri.length === prime5.length && giri.every(function (z, q9) { return z === prime5[q9]; }) && dentro.every(function (x) { return x.n == null; }) && giri.filter(function (z) { return usate.indexOf(dellaRiga(z)[0]) < 0; }).length === 1) || (sue.length >= 2 && /^(?:MARGHERITA|BIANCA|ROSSA)$/.test(sue[0].nomi[0]) && sue.slice(1).every(function (p) { return p.cott || usate.indexOf(p) >= 0; })); }) || (giri.length === 1 && !diverso && dellaRiga(giri[0]).some(function (p, q9, a9) { return usate.indexOf(p) < 0 && !(q9 === 0 && a9.length >= 3 && /^(?:MARGHERITA|BIANCA|ROSSA)$/.test(p.nomi[0])); }))) return null;
      // «una margherita e una coca | una diavola e una fanta | una margherita e una fanta»: ne salta in mezzo e dà i numeri, è la terza persona. (Se comincia con «allora…» è lei che ripete)
      if (!/^(?:allora|quindi|ripeto|ricapitol\S*|riepilog\S*|dunque|ok|okay|bene|benissimo|perfetto|va|si|certo)$/.test(w[0])) { var minG = Math.min.apply(null, giri), maxG = Math.max.apply(null, giri); if (prima.some(function (p) { return p.g > minG && p.g < maxG && giri.indexOf(p.g) < 0 && !p.info; }) && giri.every(function (g) { return dentro.some(function (x) { return x.n != null && usate.some(function (p) { return p.g === g && pari(x, p); }); }); })) return null; }
      // in mezzo solo parole che non dicono niente, o che c'erano già
      for (y = 0; y < coda; y++) if (w[y] !== "|" && !l.some(function (x) { return y >= x.q && y < x.f; }) && !nuove.some(function (x) { return y >= x.da && y < x.a; }) && !ECO_TESTA.test(w[y]) && NUM[w[y]] == null && (ECO_NO.test(w[y]) || tutto.indexOf(" " + w[y] + " ") < 0)) return null;
      var resto = w.slice(coda).filter(function (x) { return x !== "|"; }), tagliate = /^(?:tagliate|tagliati|ben cotte|sottili)$/.test(resto.join(" ")) && giri.length > 1; while (resto.length && /^(?:e|un|una|uno)$/.test(resto[0])) resto.shift();
      // «…e tre Ichnusa. Le Ichnusa normali o non filtrate?», «…wurstel. La wurstel con le patatine? | no»: la domanda non ordina
      if (domanda && (/ (?:o|oppure) /.test(" " + resto.join(" ") + " ") || /^(?:no|solo)(?: |$)/.test((pz[k + m] || []).join(" ")))) { resto = []; if (pz[k + m] && !/(?:^| )(?:con|una|un|due|tre|anche|farcit|zero)(?: |$)/.test(pz[k + m].join(" "))) pz[k + m] = ["ok"]; }
      if (/^(?:con )?(?:la )?base (?:margherita|normale|rossa)$/.test(resto.join(" "))) resto = [];
      numeri.forEach(function (z) { ricche.push({ k: z.p.k, q: z.p.ini, f: z.p.n != null ? z.p.ini + 1 : z.p.ini, w: [z.w], dubbio: { di: z.p.nomi, t: "prima " + quanteIn(z.p.g) + ", nel riepilogo " + z.n + ": sono " + z.n + "?" } }); });
      // «una pugliese, una gustosa, una Dodi | pugliese, gustosa e Toni»: al femminile, e lei ripete Toni: è la pizza
      var toni5 = !diverso && nuove.length === 1 && nuove[0].nomi[0] === "TONI" && prime5.filter(function (g) { return giri.indexOf(g) < 0; }), dodi5 = toni5 && toni5.length === 1 && dellaRiga(toni5[0])[0]; dodi5 = dodi5 && dodi5.nomi.indexOf("DODI BURGER") >= 0 && pz[dodi5.k][dodi5.ini] === "una";
      if ((diverso || dodi5) && nuove.length && tante5 <= prime5.length) {      // quelle nuove prendono il posto di quelle che nel riepilogo non ci sono, nell'ordine in cui erano state dette
        var via5 = prime5.filter(function (g) { return giri.indexOf(g) < 0; }); if (via5.length === nuove.length) nuove = nuove.filter(function (x) {
          var g = via5.shift(), sue = dellaRiga(g), k5 = sue[0].k; if (sue.some(function (p) { return p.k !== k5; })) return true; var al5 = w.slice(x.da, x.a).filter(function (z, q9, a9) { return z !== "|" && !(q9 === a9.length - 1 && z === "e"); });
          if (NUM[al5[0]] == null && sue[0].n != null) al5.unshift(pz[k5][sue[0].ini]);
          ricche.push({ k: k5, q: Math.min.apply(null, sue.map(function (p) { return p.ini; })), f: Math.max.apply(null, sue.map(function (p) { return p.f; })), w: al5, dubbio: { di: x.nomi, t: "prima si era sentito " + sue[0].nomi[0].toLowerCase() + ": giusta questa?" } }); return false; });
      }
      return { m: m, l: l, usate: usate, giri: giri, resto: tagliate ? ["tutte"].concat(resto) : resto, ricche: ricche, nuove: nuove.map(function (x) { return w.slice(x.da, x.a).filter(function (z, q9, a9) { return z !== "|" && !(q9 === a9.length - 1 && z === "e"); }); }) };
    }
    for (k = 0; k < pz.length; k++) {
      var grEra = gr, w = pz[k], l = cose(w, k > 0 && /^(?:con|col|coi|senza|piu|ben|poco)$/.test(w[0] || ""), k); if (!l.length) continue;
      // l'eco continua nei pezzi dopo, anche una cosa alla volta («allora due margherite e due coche | e una diavola | manca la coca | ah sì, e una coca»)
      if (aperta && k - aperta.k <= 2 && l.some(function (x) { return !x.cott; })) {
        var nuove = [], giuste = l.every(function (x) { var p = prima.filter(function (z) { return aperta.usate.indexOf(z) < 0 && nuove.indexOf(z) < 0 && pari(x, z); })[0]; if (p) { if (x.n != null && x.n !== quanteIn(p.g)) return false; nuove.push(p); return true; } return false; });
        if (!giuste && aperta.ultime.length && l.length <= aperta.ultime.length && l.every(function (x) { return aperta.ultime.some(function (z) { return pari(x, z) && (x.n == null || z.n == null || x.n === z.n); }); }) && /^(?:(?:ah|si|e|ok|giusto|esatto|certo|scusa) )*(?:si|giusto|esatto|certo|e) /.test(w.join(" ") + " ")) { giuste = true; nuove = []; }
        if (giuste && w.every(function (x, y) { return l.some(function (z) { return y >= z.q && y < z.f; }) || ECO_TESTA.test(x) || NUM[x] != null || /^(?:manca|mancano|ah|anche|poi|giusto|a|basta|tutto|cosi)$/.test(x) || (!ECO_NO.test(x) && dettoFin(k).indexOf(" " + x + " ") >= 0); }) && !/(?:^| )(?:un'altr[ao]|altr[aoei]|ancora|aggiung\S*|vorrei|volevo|per me|per lui|per lei)(?: |$)/.test(w.join(" "))) { aperta.usate = aperta.usate.concat(nuove); aperta.ultime = l; aperta.k = k; ecoPiena.quante += nuove.length; pz[k] = ["ok"]; continue; }
        aperta = null;
      }
      var e = null; if (k > 0 && prima.length > 1) for (var m = Math.min(6, pz.length - k); m >= 1 && !e; m--) { gr = grEra; e = guarda(k, m); }
      if (!e) {
        gr = grEra; var qui = cose(w, k > 0 && /^(?:con|col|coi|senza|piu|ben|poco)$/.test(w[0] || ""), k);
        // «la speck con qualcosa? | con zola»: parla di quella già detta
        qui.forEach(function (x) { if (!x.info) return; var sua = prima.filter(function (p) { return pari(x, p) && !p.info && dellaRiga(p.g)[0] === p; })[0]; if (!sua) return; var g9 = x.g; if (!qui.some(function (z) { return z.g > g9; })) gr = sua.g; qui.forEach(function (z) { if (z.g === g9) z.g = sua.g; }); x.info = false;
          var qn = x.f; while (/^(?:sono|erano|facciamole|facciamoli|fammele|fammeli|falle|falli|fanne|mettine|diventano|in|tutto|invece|pero)$/.test(w[qn] || "")) qn++; if (NUM[w[qn]] > 0 && (qn + 1 === w.length || /^(?:e|scusa|scusi|grazie|per|in)$/.test(w[qn + 1]))) sua.n = NUM[w[qn]]; });      // «le capricciose tre»: adesso sono tre
        prima = prima.concat(qui); continue; }
      ecoPiena.quante += e.giri.length; aperta = { k: k + e.m - 1, usate: e.usate, ultime: e.l }; cambi = cambi.concat(e.ricche);
      for (var y = k; y < k + e.m; y++) pz[y] = ["ok"];
      if (/^tutte (?:tagliate|tagliati)$/.test(e.resto.join(" ")) && /^(?:no|intere|intera|non|niente)(?: |$)/.test((pz[k + e.m] || []).join(" "))) { e.resto = []; pz[k + e.m] = ["ok"]; }
      var tiene = e.nuove.reduce(function (a, b) { return a.concat(b); }, []); if (tiene.length) { gr++; var sole = cose(tiene, false, k); prima = prima.concat(sole); aperta = null; sole.forEach(function (x, y) { if (!x.cott && (!y || x.g !== sole[y - 1].g)) scelte9.push({ di: x.nomi, t: "detta solo nel riepilogo" }); }); }
      tiene = tiene.concat(tiene.length && e.resto.length ? ["|"] : [], e.resto); if (tiene.length) pz[k + e.m - 1] = tiene; k += e.m - 1;
    }
    cambi.sort(function (a, b) { return b.k - a.k || b.q - a.q; }).forEach(function (c) { if (c.dubbio) scelte9.push(c.dubbio); pz[c.k] = pz[c.k].slice(0, c.q).concat(c.w, pz[c.k].slice(c.f)); });
    return ecoPiena.quante ? pz.map(function (x) { return x.join(" "); }).join(" | ").split(" ").filter(Boolean) : t;
  }
  // CHI È IN MENÙ. «In menù? | i due Chicken sì, il Veggie solo panino | patatine e Coca? | sì»: prima il Veggie detto con «no» spariva dall'ordine, zitto, e le patatine erano una per tutti. Si riscrive in modo
  // semplice: «i due chicken in menu con patatine e coca» (30/12/2026)
  function menuChi(t) {
    var s0 = " " + t.join(" ") + " "; if (s0.indexOf("|") < 0 || s0.indexOf(" menu") < 0) return t;
    var pz = s0.trim().split("|").map(function (x) { return x.trim(); }), k, j, m, fatto = false;
    var BIB9 = "(?:coca(?: cola)?(?: zero)?|coche|zero|fanta|sprite|acqua(?: naturale| frizzante)?|bibita|birra|the(?: freddo)?(?: alla pesca| al limone| pesca| limone)?|" + BIRRE9 + ")";
    var CONT = new RegExp("^(?:(?:ok|e|con|quindi|le|la|allora|sempre|tutt[ei]) )*(" + FRITTI9 + ")(?: (?:e|con|piu) (?:la |una |le |l' ?)?(" + BIB9 + "))?(?: (?:per tutt[ei]|tutt[ei](?: e (?:due|tre))?|normal[ei]|va bene|giusto|grazie|ok))*$");
    function vuoto(x) { return /^(?:(?:ok|eh|ah|oh|si|va bene|allora|bene|certo|perfetto) ?)*$/.test(x); }
    function burger(w) { return vociIn(w).filter(function (v) { return v.cat === "burger"; }); }
    function ordinati(fino) { var l = []; for (var a = 0; a < fino; a++) { var w = pz[a].split(" "), tutti = vociIn(w); tutti.forEach(function (v, q) { if (v.cat !== "burger") return; var i = v.i - 1, inMenu = false; while (i > 0 && /^(?:menu|completo|completi|combo|con|col|di|del|burger|hamburger|panin[oi])$/.test(w[i])) { if (w[i] === "menu") inMenu = true; i--; }
      if (NUM[w[i]] == null) return; var b = q + 1; while (b < tutti.length && NUM[w[tutti[b].i - 1]] == null && NUM[w[tutti[b].i - 2]] == null) b++; var fin = b < tutti.length ? tutti[b].i - 1 : w.length, coda = w.slice(v.f, fin).join(" "); if (/(?:^| )(?:in|col|con il|a) menu(?: |$)/.test(coda)) inMenu = true;
      var fi9 = fin; while (fi9 > v.f && /^(?:e|ed|poi|piu|un|una|uno)$/.test(w[fi9 - 1])) fi9--; for (var pe9 = v.f; pe9 < fi9; pe9++) if (w[pe9] === "per" && /^(?:me|te|lui|lei|noi|loro|mio|mia|il|la|i|le|un|una|mi)$/.test(w[pe9 + 1] || "")) { fi9 = pe9; break; }
      l.push({ k: a, fine: fi9, i: v.i, f: v.f, n: NUM[w[i]], num: w[i], v: v, nome: w.slice(v.i, v.f).join(" "), menu: inMenu, pieno: new RegExp("(?:^| )" + FRITTI9 + "(?: |$)").test(coda) }); }); } return l; }
    function stesso(a, b) { return a.nomi.some(function (n) { return b.nomi.indexOf(n) >= 0; }); }
    function frase(o, dentro) { return (o.n === 1 ? "il " : "i " + o.num + " ") + o.nome + " in menu" + (dentro ? " con " + dentro : ""); }
    function contenuto(da) { for (var a = da; a < pz.length && vuoto(pz[a]); a++) { } var c = a < pz.length ? CONT.exec(pz[a]) : null; if (!c || /^(?:no|anzi|un[oa]?|due|tre) /.test((pz[a + 1] || "") + " ")) return null; return { k: a, t: c[1] + (c[2] ? " e " + c[2] : "") }; }
    // il respiro in mezzo: «i due Classic sì | il Chicken no», «patatine | cosa da bere?», «solo uno | quello con la cipolla» (dal suono, 30/12/2026)
    var SINO = /^(?:(?:ok|allora|e|no|si) )*(?:il|i|l'|la|lo) ?(?:due |tre |quattro )?(?:dodi|classic|chicken|veggie)(?: burger)? (?:si|no|sol[oa]|in menu|normale|senza|da solo)(?: (?:si|no|panino|grazie|quello|menu|niente))*$/;
    for (k = 1; k + 1 < pz.length; k++) {
      if (SINO.test(pz[k]) && SINO.test(pz[k + 1])) { pz[k] += " " + pz[k + 1].replace(/^(?:ok|allora) /, ""); pz.splice(k + 1, 1); fatto = true; k--; continue; }
      if (new RegExp("^(?:(?:ok|e|con|le) )*" + FRITTI9 + "$").test(pz[k]) && /^(?:e )?(?:(?:cosa|che cosa|che|quale) )?(?:da bere|bibit[ae])(?: (?:vuoi|vuole|volete))?$/.test(pz[k + 1]) && /(?:^| )menu(?: |$)|(?:^| )(?:si|no)$/.test(pz.slice(0, k).join(" "))) { pz[k] += " e " + pz[k + 1].replace(/^e /, ""); pz.splice(k + 1, 1); fatto = true; continue; }
      if (/^(?:(?:ok|allora|no|si) )*(?:solo |soltanto )?un[oa](?: solo)?$/.test(pz[k]) && /menu$/.test(pz[k - 1]) && /^(?:solo )?quell[oa] (?:con|senza|col|coi) /.test(pz[k + 1])) { pz[k] += " " + pz[k + 1]; pz.splice(k + 1, 1); fatto = true; }
    }
    // «due Classic e un Chicken, in menù? | i due Classic sì, il Chicken no»: la domanda in coda a quello che ripete
    for (k = 1; k + 1 < pz.length; k++) if ((m = /^(.+) in menu$/.exec(pz[k])) && burger(m[1].split(" ")).length && /^(?:(?:ok|allora|no|si|beh|eh) )*(?:(?:solo|soltanto) )?(?:(?:il|i|l'|la|lo|le) (?:due |tre |quattro )?(?:dodi|classic|chicken|veggie|burger)|tutt[ei]|un[oa] solo|solo un[oa]|nessuno|entrambi)(?: |$)/.test(pz[k + 1])) { pz.splice(k, 1, m[1], "in menu"); fatto = true; k++; }
    // «…tutti in menù con la Coca»: vale per ogni burger detto prima
    for (k = 0; k < pz.length; k++) if ((m = new RegExp("^(.*?)(?:^| )(?:e )?(?:tutt[ie]|entrambi)(?: e (?:due|tre|quattro|cinque|sei))? in menu(?: completo)? con (?:la |le |l' ?|una )?(" + BIB9 + "|" + FRITTI9 + ")(?: (?:e|con) (?:la |le |l' ?|una )?(" + BIB9 + "|" + FRITTI9 + "))?$").exec(pz[k]))) {
      pz[k] = m[1].trim(); var Ot = ordinati(k + 1).filter(function (o) { return !o.menu; }), dentro9 = [m[2], m[3]].filter(Boolean); if (!Ot.length || dentro9.some(function (x) { return new RegExp("^" + FRITTI9 + "$").test(x); })) { pz[k] = m[0].trim(); continue; } var fr9 = dentro9.filter(function (x) { return new RegExp("^" + FRITTI9 + "$").test(x); })[0], bi9 = dentro9.filter(function (x) { return x !== fr9; })[0], che9 = "in menu con " + [fr9, bi9].filter(Boolean).join(" e ");
      Ot.sort(function (a, b) { return b.k - a.k || b.f - a.f; }).forEach(function (o) { var w = pz[o.k].split(" "); w.splice(o.f, 0, che9); pz[o.k] = w.join(" "); }); if (!pz[k]) pz[k] = "ok"; fatto = true; }
    // «in menù? | solo uno, quello con la cipolla»
    for (k = 1; k + 1 < pz.length; k++) if (/^(?:(?:ok|e|li|le|lo|la|vuoi|vuole|volete|allora|sono) )*(?:in |a )?menu$/.test(pz[k]) && (m = /^(?:(?:ok|allora|no|si) )*(?:solo |soltanto )?un[oa](?: solo)? (?:solo )?quell[oa] ((?:con|senza) (?:la |il |le |i |l' ?)?)(\S+)(?: \S+)?$/.exec(pz[k + 1]))) {
      for (j = k - 1; j >= 0; j--) { var gr9 = new RegExp("(^| )(un[oa] (?:(?!un[oa] |due |\\|)\\S+ )*?" + m[1].split(" ")[0] + " (?:(?!un[oa] |due |\\|)\\S+ )*?" + m[2].replace(/[^a-z']/g, "") + "(?: (?:caramellata|sotto aceto|rossa))?)(?= |$)").exec(pz[j]); if (gr9) { var du9 = /^(.*?)(?:^| )due (dodi burger|dodi|classic burger|classic|chicken burger|chicken|veggie burger|veggie) (un[oa] .+? )(?:e )?(un[oa] .+)$/.exec(pz[j]); if (du9) { var g1 = du9[3].trim().replace(/^un[oa] /, ""), g2 = du9[4].trim().replace(/^un[oa] /, ""), primo9 = gr9[2].replace(/^un[oa] /, "").indexOf(g1) === 0 || g1.indexOf(gr9[2].replace(/^un[oa] /, "")) >= 0, suo9 = primo9 ? g1 : g2, altro9 = primo9 ? g2 : g1; pz[j] = (du9[1] + " un " + du9[2] + (/^normal/.test(altro9) ? "" : " " + altro9) + " e un " + du9[2] + " " + suo9 + " in menu").trim(); }
        else pz[j] = pz[j].slice(0, gr9.index + gr9[0].length) + " in menu" + pz[j].slice(gr9.index + gr9[0].length); pz[k] = pz[k + 1] = "ok"; fatto = true; break; } } }
    for (k = 1; k < pz.length; k++) {
      var tutti = null, solo = null;
      // «patatine, e cosa da bere? | una Coca e una Fanta»: le patatine sono dei menù
      if ((m = new RegExp("^(?:(?:ok|allora|con|le|quindi) )*(" + FRITTI9 + ")(?: e| con|,)? (?:(?:cosa|che cosa|che|quale|quali|e|da|la|le) )*(?:da bere|bere|bibit[ae])(?: (?:vuoi|vuole|volete|ti metto|vi metto|metto))?$").exec(pz[k]))) { var vuoti9 = ordinati(k).filter(function (o) { return o.menu && !o.pieno; }); if (vuoti9.length) { vuoti9.sort(function (a, b) { return b.k - a.k || b.f - a.f; }).forEach(function (o) { var w = pz[o.k].split(" "), f = o.f; if (/^(?:in|col|a)$/.test(w[f]) && w[f + 1] === "menu") f += 2; w.splice(f, 0, "con", m[1]); pz[o.k] = w.join(" "); }); pz[k] = "ok"; fatto = true; continue; } }
      if (/^(?:(?:ok|e|li|le|lo|la|vuoi|vuole|volete|vi|ve li|allora|sono|anche|fai|facciamo|faccio|tutti|li vuoi|li vuole|li volete|i panini|i burger|gli hamburger|i due panini|i due burger) )*(?:in |a |con il |col )?menu(?: (?:completo|combo|tutti|tutti e (?:due|tre)|entrambi|o (?:solo|soltanto) (?:il |i )?(?:panin[oi]|burger)|o (?:normal[ei]|sol[oi])|con patatine e (?:coca|bibita)))*$/.test(pz[k])) tutti = true;
      else if ((m = /^(?:(?:ok|e|vuoi|vuole|volete|allora|anche|lo) )*(?:in |a |con il |col )?menu (?:anche )?(?:il |lo |l' ?|la |i )(\S+(?: \S+)?)$/.exec(pz[k]))) { solo = burger(m[1].split(" "))[0]; if (!solo) continue; }
      else {
        // «due menù Chicken e un Veggie | patatine e Coca? | sì»: una porzione e una bibita per ogni menù
        var tp9 = new RegExp("^(?:(?:ok|con|le|allora|quindi|e) )*(" + FRITTI9 + ") (?:(?:a|per) )?(?:tutt[ei](?: e (?:due|tre|quattro))?|entrambi)$").exec(pz[k]); if (tp9 && !/^(?:no|sol[oa]|un[oa] sol|anzi|niente|senza)(?: |$)/.test(pz[k + 1] || "")) { var vt9 = ordinati(k).filter(function (o) { return o.menu && !o.pieno; }); if (vt9.length) { vt9.sort(function (a, b) { return b.k - a.k || b.f - a.f; }).forEach(function (o) { var w = pz[o.k].split(" "), f = o.f; if (/^(?:in|col|a)$/.test(w[f]) && w[f + 1] === "menu") f += 2; w.splice(f, 0, "con", tp9[1]); pz[o.k] = w.join(" "); }); pz[k] = "ok"; fatto = true; continue; } }
        var c9 = CONT.exec(pz[k]); if (!c9 || !c9[2] || /^(?:no|anzi) /.test((pz[k + 1] || "") + " ")) continue; var senza = ordinati(k).filter(function (o) { return o.menu && !o.pieno; }); if (!senza.length || senza.reduce(function (a, o) { return a + o.n; }, 0) < 2) continue;
        senza.sort(function (a, b) { return b.k - a.k || b.f - a.f; }).forEach(function (o) { var w = pz[o.k].split(" "), f = o.f; if (/^(?:in|col|a)$/.test(w[f]) && w[f + 1] === "menu") f += 2; w.splice(f, 0, "con", c9[1] + " e " + c9[2]); pz[o.k] = w.join(" "); }); pz[k] = "ok"; fatto = true; continue;
      }
      var O = ordinati(k).filter(function (o) { return !o.menu; }); O = O.filter(function (o, a) { return !O.some(function (y, b) { return b < a && y.k < o.k && y.n === o.n && stesso(y.v, o.v); }); }); if (!O.length) continue;      // detti due volte (lui, poi lei che ripete): una sola, la prima
      for (j = k + 1; j < pz.length && /^(?:(?:eh|ah|allora|mah|boh|beh|ok) ?)*$/.test(pz[j]); j++) { } if (j >= pz.length) continue;
      var A = pz[j], wa = A.split(" "), M = burger(wa), stato = O.map(function () { return null; });
      if (solo) {      // «in menù il Classic? | no, solo quello» · «| sì, con patatine e Coca»
        var suo = O.filter(function (o) { return stesso(o.v, solo); })[0]; if (!suo) continue;
        if (/^(?:no|solo|soltanto|normale|liscio)(?: |$)/.test(A)) { pz[k] = "ok"; if (/^(?:(?:no|solo|soltanto|quello|normale|liscio|il|panino|burger|grazie|va bene|cosi) ?)+$/.test(A)) pz[j] = "ok"; fatto = true; continue; }
        if (/^(?:si|ok|certo|va bene)(?: |$)/.test(A)) { var d9 = new RegExp("(" + FRITTI9 + ")(?: (?:e|con|piu) (?:la |una |le |l' ?)?(" + BIB9 + "))?").exec(A), c8 = d9 ? { t: d9[1] + (d9[2] ? " e " + d9[2] : "") } : contenuto(j + 1); pz[k] = "ok"; pz[j] = frase(suo, c8 && c8.t); if (c8 && c8.k) pz[c8.k] = "ok"; fatto = true; continue; }
        continue;
      }
      if (!M.length) { if (O.reduce(function (a, o) { return a + o.n; }, 0) >= 2 && /^(?:(?:si|ok|certo|va bene) )*tutt[ie](?: e (?:due|tre|quattro))?(?: (?:grazie|in menu|si))*$/.test(A)) stato = O.map(function () { return true; });
        // «i panini in menù? | sì, con patatine e due Coche»: tutti. E anche se dice tante bibite quanti sono i burger
        else if (/^(?:si|ok|certo|va bene) (?:in menu )?(?:con )?/.test(A) && !/(?:^| )(?:un[oa]? solo|solo un[oa]?|il |l' ?altro)/.test(A) && (/(?:^| )(?:i|gli) (?:due |tre )?(?:panini|burger|hamburger) /.test(pz[k] + " ") || (m = new RegExp("^(?:si|ok|certo|va bene) (?:in menu )?(?:con )?(?:le )?" + FRITTI9 + " e (due|tre|quattro|cinque) (?:coche|fanta|fante|sprite|acque|birre|bibite)").exec(A)) && NUM[m[1]] === O.reduce(function (a, o) { return a + o.n; }, 0)) && O.reduce(function (a, o) { return a + o.n; }, 0) >= 2) {
          var fA = new RegExp("(" + FRITTI9 + ")").exec(A), bA = /(?:^| )(?:e |con )((?:un[ao]?|due|tre|quattro|cinque) (?:coc(?:a|he)|fant[ae]|sprite|acqu[ae]|birr[ae]|bibit[ae]|the)(?: zero| naturali?| frizzanti?)?(?: e (?:un[ao]?|due|tre) (?:coc(?:a|he)|fant[ae]|sprite|acqu[ae]|birr[ae]|the)(?: zero)?)*)/.exec(A);
          O.slice().sort(function (a, b) { return b.k - a.k || b.f - a.f; }).forEach(function (o) { var w = pz[o.k].split(" "); w.splice(o.fine, 0, "in menu" + (fA ? " con " + fA[1] : "")); pz[o.k] = w.join(" "); }); pz[k] = "ok"; pz[j] = bA ? bA[1] : "ok"; fatto = true; k = j; continue; }
        else continue; }
      else {
        if (M.some(function (v) { var n = NUM[wa[v.i - 1]]; return n != null && !/^(?:il|i|la|le|gli|tutti)$/.test(wa[v.i - 2] || "") && !O.some(function (o) { return stesso(o.v, v) && o.n === n; }); })) continue;      // un numero nuovo: sta ordinando altro
        var testa = wa.slice(0, M[0].i).join(" "), capito = false;
        M.forEach(function (v, q) {
          var coda = wa.slice(v.f, q + 1 < M.length ? M[q + 1].i : wa.length).join(" "), si = /^(?:si(?: |$)|in menu|col menu|con (?:le )?patat|completo|menu)/.test(coda) || (q === M.length - 1 && /(?:^| )in menu$/.test(coda) && !/(?:^| )(?:no|solo|senza|normale)(?: |$)/.test(coda)), no = /^(?:no(?: |$)|sol[oa]|normale|senza|liscio|da solo|non in menu|niente|panino)/.test(coda);
          if (!si && !no && /(?:^| )(?:solo|soltanto|si|solo per|per)(?: (?:il|lo|l'|i|la|due|tre))*$/.test(testa) || (!si && !no && M.length === 1 && !coda)) { si = true; }
          if (!si && !no && q + 1 < M.length && /^(?:e|ed) ?(?:il|lo|l'|i|la)?$/.test(coda.trim())) { var cd2 = wa.slice(M[q + 1].f).join(" "); si = /^(?:si(?: |$)|in menu)/.test(cd2); no = /^(?:no(?: |$)|sol[oa]|normale|senza)/.test(cd2); }      // «il Dodi e il Classic sì»
          O.forEach(function (o, a) { if (stesso(o.v, v) && (si || no)) { stato[a] = si; capito = true; } }); });
        if (!capito) continue;
        var altri = /(?:^| )(?:gli altri|l' ?altro|le altre|l' ?altra|il resto)(?: (?:due|tre))? (si|no|solo|normal\S*|senza|in menu)(?: |$)/.exec(A), dopoAltri = altri ? /^(?:si|in menu)$/.test(altri[1]) : null;
        var hannoSi = stato.some(function (x) { return x === true; }); stato = stato.map(function (x) { return x === null ? (altri ? dopoAltri : !hannoSi) : x; });
      }
      var inMenu = O.filter(function (o, a) { return stato[a]; }), dA = new RegExp("(" + FRITTI9 + ") (?:e|con|piu) (?:la |una |le |l' ?|due |tre |quattro |cinque )?(" + BIB9 + ")(?: |$)").exec(A), cont = dA ? { t: dA[1] + " e " + dA[2] } : contenuto(j + 1);
      pz[k] = "ok"; pz[j] = inMenu.map(function (o) { return frase(o, cont && cont.t); }).join(" e ") || "ok"; if (cont && cont.k) pz[cont.k] = "ok"; fatto = true; k = j;
    }
    return fatto ? pz.join(" | ").split(" ").filter(Boolean) : t;
  }
  // CI RIPENSA, E COSE CHE MANCANO. «La coca non c'è | va bene una Fanta», «un Dodi burger e una coca | anzi un chicken», «il panino no», «senza acqua», «aspetti, tre margherite», «lattina o bottiglia? |
  // lattina», «quanto costa il Dodi? | undici euro | ok, due». Prima restavano tutte e due le cose, con la domanda; adesso si scrive quello che vuole (il giudice, 30/12/2026)
  var BIRRE9 = "(?:moretti|ichnusa|bud|heineken|corona|menabrea|peroni|nastro azzurro|becks|ceres|messina)";
  // cosa ordina un pezzo, con le modifiche: [{ p: pizza, m: ["ben cotta", "+OLIVE"…] }], una voce per pizza. null se c'è qualcosa che non è né pizza né modifica
  // le cose dette in un pezzo, di ogni genere: { l: [{ f: famiglia, n: numero o null }], ing: [ingredienti], ignote: parole sconosciute }
  function cose17(w, ordinate) {
    var l = [], ing = [], spec = [], ignote = 0, dentro = false, fam = function (n) { return /ACQUA/.test(n) ? "ACQUA" : /^(?:MORETTI|ICHNUSA|BUD|HEINEKEN|CORONA|BIRRA)/.test(n) ? "BIRRA" : /^COCA COLA/.test(n) ? "COCA" : /^PIADINA/.test(n) ? "PIADINA" : n; };
    var nIns = null; for (var i = 0; i < w.length; i++) {
      var prec = w[i - 1] || "", n = NUM[prec] != null ? NUM[prec] : null; if (nIns != null) { n = nIns; nIns = null; } var g = /^piadin[ae]$/.test(w[i]) ? "PIADINA" : /^panin[oi]$/.test(w[i]) ? "PANINO" : /^insalaton[ae]$|^insalat[ae]$/.test(w[i]) ? "INSALATONA" : /^acqu[ae]$/.test(w[i]) ? "ACQUA" : /^birr[ae]$/.test(w[i]) ? "BIRRA" : "";
      if (NUM[w[i]] != null && !(w[i] === "quattro" && /^(?:formaggi|stagioni)$/.test(w[i + 1] || ""))) { dentro = false; if (!/^(?:piadin[ae]|panin[oi]|insalat\S*|acqu[ae]|birr[ae]|natural[ei]|frizzant[ei]|pizz[ae]|menu|mezz[oi]|porzion[ei])$/.test(w[i + 1] || "") && !trova(w, i + 1).length) ignote++; continue; }      // «le margherite tre»: cambia il numero, non rilegge
      if (/^(?:naturale|naturali|frizzante|frizzanti)$/.test(w[i])) { spec.push(w[i].slice(0, 6)); if (n != null) l.push({ f: "ACQUA", n: n }); continue; }
      if (g) { l.push({ f: g, n: n }); dentro = /^(?:PIADINA|PANINO)$/.test(g); if (g === "INSALATONA" && trova(w, i + 1).some(function (z) { return z.v && /^INSALATONA|BETTY|NORDICA|IMPERIALE|CAPRESE/.test(z.v.n); })) { l.pop(); nIns = n; } continue; }
      var c = trova(w, i).filter(function (z) { return z.v || z.ing; }).sort(function (a, b) { return b.len - a.len; })[0];
      if (c) { var nome = c.v ? c.v.n : c.ing.n || c.ing, f = fam(nome), eIng = c.ing || (c.v && (c.v.ing || c.v.soloIng || c.v.cat === "pizza"));
        if (n == null && eIng && (dentro || c.ing && !c.v || (/^(?:e|con|col|coi|senza|ai|alle|alla|al|la|le|il|i)$/.test(prec) && !(ordinate && ordinate[f])))) ing.push(nome); else { l.push({ f: f, n: n }); dentro = false; if (f !== nome || f === "BIRRA") spec.push(nome); }
        i += c.len - 1; continue; }
      if (!/^(?:e|ed|con|col|coi|senza|la|le|il|i|lo|l'|di|del|ai|alle|alla|al|in|menu|ok|allora|quindi|perfetto|ripeto|pizz[ae]|burger|grande|poi|ciao|buonasera|vorrei|volevo|prendo|mi|fai|fa|per|asporto|da|ma|anche)$/.test(w[i])) ignote++;
    }
    return { l: l, ing: ing, ignote: ignote, spec: spec };
  }
  function gruppiDi(w, rilegge, ordinate9) {
    var l = [], cur = null, i = 0, ignote = 0, STILI = /^(?:ben cott[aeio]|poco cott[aeio]|alt[ae]|sottil[ei]|baby|tagliat[aeio]|normal[ei]|al sangue|cottura media|bianc[ah]e?)$/;
    function nuovo(n) { cur = { n: n, p: null, m: [] }; l.push(cur); }
    while (i < w.length) {
      var due2 = (w[i] + " " + (w[i + 1] || "")), sty = STILI.test(due2) ? 2 : STILI.test(w[i]) ? 1 : 0;
      if (cur && w[i] === "solo" && w[i + 1] === "pomodoro") { cur.m.push("-MOZZARELLA"); i += 2; continue; }
      if (sty) { if (!cur) nuovo(1); if (/^bianc/.test(w[i])) cur.m.push("-POMODORO"); else if (!/^normal/.test(w[i])) cur.m.push(w.slice(i, i + sty).join(" ").replace(/[aeio]$/, "")); i += sty; continue; }
      if (/^(?:un|una|uno|due|tre|quattro|cinque|sei)$/.test(w[i]) && !(w[i] === "quattro" && /^(?:formaggi|stagioni)$/.test(w[i + 1] || ""))) { nuovo(NUM[w[i]]); i++; continue; }
      if (/^(?:(?:di|cui|delle|quali|poi|allora|quindi|ok|si|ripeto|l'|altra|altro|invece|ma|la|le|il|i|gli|lo|l'altra)|pizz[ae])$/.test(w[i])) { i++; continue; }
      if (/^(?:poc|tant|molt|doppi)[aeioh]+$/.test(w[i]) && cur) { var ca = trova(w, i + 1).filter(function (z) { return z.ing || (z.v && (z.v.ing || z.v.soloIng)); }).sort(function (a, b) { return b.len - a.len; })[0]; if (ca) { cur.m.push(w[i].slice(0, 4) + (ca.v ? ca.v.agg || ca.v.n : ca.ing.n || ca.ing)); i += 1 + ca.len; continue; } }
      if (/^(?:e|ed|con|col|coi)$/.test(w[i]) && /^(?:poc|tant|molt|doppi)[aeioh]+$/.test(w[i + 1] || "")) { i++; continue; }
      var senza2 = w[i] === "senza", con2 = /^(?:e|ed|con|col|coi|piu|ai|alle|alla|al|agli)$/.test(w[i]); if (senza2 || con2) { var q = i + 1; while (/^(?:la|le|il|i|gli|lo|l'|con|di)$/.test(w[q] || "")) q++; if (NUM[w[q]] != null && !(w[q] === "quattro") || STILI.test(w[q] || "") || STILI.test((w[q] || "") + " " + (w[q + 1] || "")) || /^(?:senza|con|poi)$/.test(w[q] || "")) { i++; continue; }
        var c = trova(w, q), ig = c.filter(function (z) { return z.ing || (z.v && (z.v.ing || z.v.soloIng)); }).sort(function (a, b) { return b.len - a.len; })[0], pi = c.filter(function (z) { return z.v && !z.v.soloIng && z.v.cat === "pizza"; }).sort(function (a, b) { return b.len - a.len; })[0];
        if (pi && con2 && ordinate9 && cur && ordinate9.indexOf(pi.v.n) >= 0) { nuovo(1); cur.p = pi.v.n; i = q + pi.len; continue; }
        if (ig && cur) { cur.m.push((senza2 ? "-" : "+") + (ig.v ? ig.v.agg || ig.v.n : ig.ing.n || ig.ing)); i = q + ig.len; continue; } if (pi && !senza2) { i = q; continue; } return null; }
      var cp = trova(w, i).filter(function (z) { return z.v && !z.v.soloIng && z.v.cat === "pizza"; }).sort(function (a, b) { return b.len - a.len; })[0]; if (cp) { if (cur && !cur.p && !cur.m.length) cur.p = cp.v.n; else if (rilegge || !cur) { nuovo(1); cur.p = cp.v.n; } else return null; i += cp.len; continue; }
      if (!rilegge && ignote < 4 && w[i] !== "|") { ignote++; i++; continue; }
      return null;
    }
    // «due diavole, una con le olive e una coi funghi»
    var out = []; for (var a = 0; a < l.length; a++) { var g = l[a]; if (!g.p) { out.push({ p: null, m: g.m, n: g.n }); continue; } var figli = [], resto = g.n, b = a + 1; while (b < l.length && !l[b].p && l[b].n <= resto && g.n > 1) { figli.push(l[b]); resto -= l[b].n; b++; } figli.forEach(function (f) { for (var h = 0; h < f.n; h++) out.push({ p: g.p, m: g.m.concat(f.m) }); }); for (var h2 = 0; h2 < resto; h2++) out.push({ p: g.p, m: g.m.slice() }); a = b - 1; }
    return out;
  }
  function ripensamenti(t) {
    var s0 = " " + t.join(" ") + " "; if (s0.indexOf("|") < 0 && s0.indexOf(" due menu ") < 0) return t;
    var pz = s0.trim().split("|").map(function (x) { return x.trim(); }), fatto = false, k, j, m, o, y, w, z;
    var SCUSE = "(?:(?:no|anzi|guarda|guardi|eh|ah|oh|ok|mi dispiace|purtroppo|scusa|scusi|scusami|pero|ma|allora|oggi|stasera|senti|aspetta|aspetti|si|facciamo|e) )*", CODA = "(?: (?:purtroppo|mi dispiace|oggi|stasera|scusa|scusi|pero|grazie|va bene|ok|allora|dai|invece|per favore|anzi|piu|adesso|sai|per stasera))*", ART = "(?:la |il |lo |l' ?|le |i |gli |una |un |del |della |dell' ?)?";
    function gruppo(c) { return /^(?:burger|panino|piadina|insalatona)$/.test(c) ? "panini" : /^(?:pizza|calzone)$/.test(c) ? "pizza" : c; }
    function stessa(a, b) { return a.nomi.some(function (n) { return b.nomi.indexOf(n) >= 0; }); }
    // le cose ordinate col numero nei pezzi prima di «fino»
    function ordinate(fino) {
      var l = []; for (var a = 0; a < fino; a++) { var ww = pz[a].split(" "); vociIn(ww).forEach(function (v) {
        if (ww[v.i] === "dodi" && (/^(?:pizzeria|da|pronto)$/.test(ww[v.i - 1] || "") || /^(?:buongiorno|buonasera|buona|ciao|dimmi|ditemi|salve|sono|mi|dica)$/.test(ww[v.i + 1] || "") || (!a && ww.length === 1))) return;      // il nome del locale
        var q = v.i - 1; while (q > 0 && (/^(?:pizz[ae]|piadin[ae]|panin[oi]|burger|hamburger|insalat[ae]|insalatona|menu|completo|combo|porzion[ei]|di|bell[ae]|buon[ae]|lattin[ae]|bottigli[ae]|birr[ae]|al|alla|alle|allo|agli|ai|con|col|coi)$/.test(ww[q]) || (/^(?:la|il|le|i|gli|lo|l')$/.test(ww[q]) && /^(?:con|di|su)$/.test(ww[q - 1])))) q--;
        l.push({ k: a, q: NUM[ww[q]] != null ? q : -1, n: NUM[ww[q]] != null ? NUM[ww[q]] : null, i: v.i, f: v.f, nomi: v.nomi, cat: v.cat }); }); }
      return l; }
    function finoA(o, l) { var x = l.filter(function (y) { return y.k === o.k && y.i > o.i; })[0], ww = pz[o.k].split(" "), f = x ? (x.q >= 0 ? x.q : x.i) : ww.length; if (x && x.q < 0) while (f > o.f && /^(?:il|la|le|i|gli|lo|l')$/.test(ww[f - 1])) f--; return f; }
    // toglie una cosa con tutto quello che le va dietro («una diavola senza olive»)
    var tolte5 = [];
    function togli(o, l) { tolte5 = tolte5.concat(o.nomi); var ww = pz[o.k].split(" "), da = o.q >= 0 ? o.q : o.i, f = finoA(o, l); if (o.q < 0) while (da > 0 && /^(?:il|la|le|i|gli|lo|l'|e|con|una|un)$/.test(ww[da - 1])) da--;
      var prima = ww.slice(0, da), dopo = ww.slice(f); while (prima.length && /^(?:e|ed|con|piu|poi)$/.test(prima[prima.length - 1])) prima.pop(); if (!prima.length) while (dopo.length && /^(?:e|ed|poi)$/.test(dopo[0])) dopo.shift(); if (prima.length && dopo.length && !/^(?:e|ed|poi)$/.test(dopo[0]) && !/^(?:ciao|buonasera|vorrei|volevo|si|ok|allora|fammi|mi|fai)$/.test(prima[prima.length - 1])) dopo.unshift("e"); pz[o.k] = prima.concat(dopo).join(" ") || "ok"; fatto = true; }
    function metti(o, parole, l) { var ww = pz[o.k].split(" "), da = o.q >= 0 ? o.q : o.i, f = finoA(o, l), coda = ww.slice(o.f, f), e = []; while (coda.length && /^(?:e|ed|poi)$/.test(coda[coda.length - 1])) e.unshift(coda.pop()); pz[o.k] = ww.slice(0, da).concat(parole, e, ww.slice(f)).join(" "); fatto = true; }
    function numera(o, parola) { var ww = pz[o.k].split(" "); if (o.q < 0) return false; ww[o.q] = parola; pz[o.k] = ww.join(" "); fatto = true; return true; }
    // il numero davanti a una cosa, anche attraverso «menù» («due menù completi col Dodi»)
    function quantiCon(w9, i) { var q9 = i - 1, menu9 = false; while (q9 > 0 && /^(?:menu|completo|completi|combo|col|con|il|di|del)$/.test(w9[q9])) { if (w9[q9] === "menu") menu9 = true; q9--; } return (menu9 || q9 === i - 1) && NUM[w9[q9]] != null && !/^(?:il|la)$/.test(w9[q9 - 1] || "") ? NUM[w9[q9]] : null; }
    function vuoto(x) { return /^(?:(?:ok|eh|ah|oh|si|va bene|allora|bene|certo|perfetto|mh|mah|aspetta|peccato|mi dispiace|purtroppo|dai) ?)*$/.test(x); }
    for (k = 0; k < pz.length; k++) {
      var x = pz[k], prima = null; if (vuoto(x)) continue; var qui = vociIn(x.split(" "));
      // «quanto costa il Dodi? | undici euro | e con le patatine? | tredici e cinquanta | ok, due»: i prezzi non sono ore, e «due» sono Dodi
      if (qui.length === 1 && /^(?:(?:e|ma|scusa|senti|ok|allora|ciao|buonasera) )*quanto (?:costa|viene|costano|vengono|fa|e'?|sono) (?:la |il |un |una |lo |l' ?|le |i |gli )/.test(x)) {
        var pat9 = "", con9 = x.split(" ").slice(qui[0].f).join(" "), prezzo9 = true, spegni9 = []; if (/^(?:in menu|con (?:le )?patatine|menu)/.test(con9)) pat9 = " " + con9;
        for (j = k + 1; j < pz.length && j <= k + 6; j++) {
          if (prezzo9 && /^(?:(?:viene|costa|sono|fa|e'?|il|la|un|quello|lo|facciamo) )*[a-z']+(?: euro)?(?: e (?:mezzo|[a-z']+))?(?: euro)?$/.test(pz[j]) && NUM[pz[j].replace(/^(?:(?:viene|costa|sono|fa|e'?|il|la|quello|lo) )*/, "").split(" ")[0]] != null && !/^(?:un[oa]?|due|tre)$/.test(pz[j])) { if (/ e /.test(pz[j]) && !/euro/.test(pz[j])) { pz[j] = "euro"; fatto = true; } else spegni9.push(j); prezzo9 = false; continue; }
          if ((m = /^(?:(?:e|ma|ok) )*((?:con|in) (?:le |il )?(?:patatine(?: fritte)?|menu))$/.exec(pz[j]))) { pat9 = " " + m[1]; prezzo9 = true; spegni9.push(j); continue; }
          if ((m = /^(?:(?:ok|va bene|perfetto|allora|bene|si|e|dai|benissimo|facciamo|fammene|fanne|ne prendo|dammene|mettine) )*(un[oa]?|due|tre|quattro|cinque|sei)(?: (?:allora|grazie|va bene|dai|cosi|per favore|ok))*$/.exec(pz[j]))) {
            prima = ordinate(k); o = prima.filter(function (p) { return p.q >= 0 && stessa(p, qui[0]); }); if (o.length === 1 && !pat9) { if (NUM[m[1]] !== o[0].n) numera(o[0], m[1]); pz[j] = "ok"; spegni9.forEach(function (q) { pz[q] = "ok"; }); } else if (!o.length) { pz[j] = m[1] + " " + x.split(" ").slice(qui[0].i, qui[0].f).join(" ") + pat9; pz[k] = "ok"; spegni9.forEach(function (q) { pz[q] = "ok"; }); } fatto = true; break; }
          if (vuoto(pz[j])) continue;
          if (vociIn(pz[j].split(" ")).some(function (v) { return NUM[pz[j].split(" ")[v.i - 1]] != null; }) || / (?:alle|per le|nome) /.test(" " + pz[j] + " ")) break;
          prezzo9 = false;
        }
        // «quanto viene il menù col Dodi? | tredici e cinquanta con patatine e bibita | e la pizza più burger? | … | allora due menù Dodi»: la domanda non aggiunge niente
        if (pz[k] !== "ok" && pz.slice(k + 1).some(function (y9) { var w9 = y9.split(" "); return vociIn(w9).some(function (v) { return stessa(v, qui[0]) && quantiCon(w9, v.i) != null; }); })) {
          pz[k] = "ok"; fatto = true; var spiega9 = false;
          for (j = k + 1; j < pz.length; j++) {      // fino a quando ordina: i prezzi, e «e la quattro stagioni?»
            w = pz[j].split(" "); z = vociIn(w); if (z.some(function (v) { return quantiCon(w, v.i) != null; }) || / (?:alle|per le|nome) /.test(" " + pz[j] + " ")) break;
            if (/^(?:(?:viene|costa|sono|fa|e'?|il|quello|lo|si) )*[a-z']+(?: euro)?(?: e (?:mezzo|[a-z']+))?(?: euro)? (?:con|comprese|compresi) (?:le )?patatine(?: fritte)?(?: e (?:la )?(?:bibita|coca|da bere))?$/.test(pz[j]) && NUM[pz[j].replace(/^(?:(?:viene|costa|sono|fa|e'?|il|quello|lo|si) )*/, "").split(" ")[0]] != null) { pz[j] = "euro"; spiega9 = true; }
            else if (/^(?:(?:viene|costa|sono|fa|e'?|il|quello|lo|si) )*[a-z']+(?: euro)? e [a-z']+(?: euro)?$/.test(pz[j]) && NUM[pz[j].replace(/^(?:(?:viene|costa|sono|fa|e'?|il|quello|lo|si) )*/, "").split(" ")[0]] >= 4) pz[j] = "euro";
            else if ((z.length || / (?:burger|pizza|pizze|piadina|piadine|panino|panini|menu) /.test(" " + pz[j] + " ")) && /^(?:e|ed|invece) (?:la|il|le|i|l'|lo|una|un|con) /.test(pz[j]) && !/^e (?:un|una) .* (?:grazie|per favore)$/.test(pz[j])) pz[j] = "ok"; }
          // «…con patatine e bibita»: l'ha spiegato lei, nei menù che ordina le patatine sono quelle
          if (spiega9) for (; j < pz.length; j++) if (/(?:^| )menu (?!.*(?:patatine|patate|nuggets|anelli|crocchette|mozzarelline))/.test(pz[j])) { w = pz[j].split(" "); z = vociIn(w).filter(function (v) { return v.cat === "burger" || v.cat === "panino"; })[0]; if (z) { w.splice(z.f, 0, "con", "patatine"); pz[j] = w.join(" "); } } }
        if (pz[k] === "ok") continue;
      }
      if (!k) continue;
      // È FINITA: «la coca non c'è», «ho finito la bufala», «il crudo è finito»
      var alt9 = null, x0 = x.replace(/^(?:(?:ah|si|e|era|ero|per|l'|l' ordine|ordine|di|prima|guarda|guardi|senta|senti|volevo|dirle|dirti|avvisarla|avvisarti|che|perche|purtroppo) )+(?=(?:la|il|lo|le|i|gli) \S+(?: \S+)? (?:l' ?|la |lo |le |li )?(?:ho|abbiamo|e'|sono) finit)/, ""); if (qui.length === 2 && (m = new RegExp("^(.+) (?:(?:pero|ma|se vuoi|se vuole|se volete|al massimo|solo|c' ?e'?(?: solo)?|ci sarebbe|ci sono|o|ho(?: solo)?|abbiamo(?: solo)?|ti (?:do|faccio|metto)|posso (?:darti|farti|metterti|darle|farle)|va bene|facciamo|le va bene) )+(" + ART.slice(0, -1) + "(?:\\S+(?: \\S+){0,2}?))" + CODA + "$").exec(x))) { var pz9 = m[2].split(" "), al9 = vociIn(pz9); if (al9.length === 1 && al9[0].f === pz9.length && stessa(al9[0], qui[1])) { alt9 = pz9.slice(al9[0].i); x0 = m[1]; } }
      if ((qui.length === 1 || alt9) && (m = new RegExp("^" + SCUSE + "(?:(?:non (?:ho|abbiamo|c' ?e'?|ce l' ?(?:ho|abbiamo))(?: piu)?|(?:l' ?)?(?:ho|abbiamo|e'?) finit[oa]|siamo senza|manca|finit[oa]) " + ART + "(.+?)|(?:la |il |lo |l' ?|le |i |gli )?(.+?) (?:(?:stasera|oggi|adesso|purtroppo|mi dispiace|pero) )*(?:non (?:c' ?e'?|ce l' ?(?:ho|abbiamo)|l' ?(?:ho|abbiamo)|ce n' ?e'?|ce ne|ne (?:ho|abbiamo))(?: piu)?|(?:e'?|sono) finit[aoie]|(?:l' ?|la |lo |le )(?:ho|abbiamo) finit[aoie]|manca|finit[aoie]))" + CODA + "$").exec(x0))) {
        y = (m[1] || m[2]).split(" "); z = vociIn(y); if (z.length === 1 && z[0].i === 0 && z[0].f === y.length) {
          prima = ordinate(k); o = prima.filter(function (p) { return p.q >= 0 && stessa(p, z[0]); }); o = o[o.length - 1];
          if (!prima.some(function (p) { return stessa(p, z[0]); })) { pz[k] = "ok"; fatto = true; continue; }
          if (o) {
            // «Sprite non ne ho, ho la Fanta | va bene (la Fanta)»: quella che propone lei
            if (alt9 && k + 1 < pz.length && (/^(?:(?:si|ok|va bene|certo|perfetto|dai|allora|bene|benissimo|quella|quello|vada|e) ?)+(?:grazie|lo stesso|uguale)?$/.test(pz[k + 1]) || (vociIn(pz[k + 1].split(" ")).length === 1 && alt9.join(" ") === pz[k + 1].split(" ").slice(vociIn(pz[k + 1].split(" "))[0].i, vociIn(pz[k + 1].split(" "))[0].f).join(" ") && NUM[pz[k + 1].split(" ")[vociIn(pz[k + 1].split(" "))[0].i - 1]] == null))) { metti(o, [pz[o.k].split(" ")[o.q]].concat(alt9), prima); pz[k] = pz[k + 1] = "ok"; continue; }
            for (j = k + 1; j < pz.length && vuoto(pz[j]); j++) { }
            var q9 = j < pz.length ? vociIn(pz[j].split(" ")) : [], ww = j < pz.length ? pz[j].split(" ") : [];
            if (q9.length && !new RegExp("^" + SCUSE + "(?:quanto|che|cosa|avete|hai|avreste|quale|quali) ").test(pz[j])) {
              var v9 = q9[0], num9 = v9.i && NUM[ww[v9.i - 1]] != null ? NUM[ww[v9.i - 1]] : null, gia9 = prima.filter(function (p) { return p !== o && p.q >= 0 && stessa(p, v9); })[0];
              if (gia9 && num9 != null && q9.length === 1) { numera(gia9, num9 > gia9.n ? ww[v9.i - 1] : ww[v9.i - 1]); if (num9 <= gia9.n) scelte9.push({ di: gia9.nomi, t: "in tutto " + num9 + ", prima " + gia9.n }); pz[j] = "ok"; prima = ordinate(k); togli(prima.filter(function (p) { return p.q >= 0 && stessa(p, z[0]); }).pop(), prima); }
              else if (num9 == null && gruppo(v9.cat) === gruppo(o.cat) || (num9 === 1 && o.n === 1 && q9.length === 1)) { var resto9 = ww.slice(v9.f).join(" "); metti(o, [pz[o.k].split(" ")[o.q]].concat(ww.slice(v9.i, v9.f)), prima); pz[j] = resto9 && !vuoto(resto9) ? resto9 : "ok"; if (/^(?:e|con|senza|ben|poc[ao]|piu|tagliata|baby|alta) /.test(pz[j] + " ")) { var u9 = ordinate(k).filter(function (p) { return p.k === o.k && stessa(p, v9); })[0]; if (u9 && !/^e /.test(pz[j])) { var w9 = pz[o.k].split(" "); w9.splice(u9.f, 0, pz[j]); pz[o.k] = w9.join(" "); pz[j] = "ok"; } } }
              else togli(o, prima);
              pz[k] = "ok"; fatto = true; continue;
            }
            if (j < pz.length && new RegExp("^" + SCUSE + "(?:va bene(?: lo stesso| cosi)?|ok|fa niente|non fa niente|niente|pazienza|non importa|allora niente|lascia stare|lasciamo stare|no grazie|niente allora|basta cosi|fa lo stesso)" + CODA + "$").test(pz[j])) { togli(o, prima); pz[k] = pz[j] = "ok"; continue; }
          }
        }
      }
      // «avete la pizza con la nduja? | no, c'è la diavola | allora una diavola»: lo diceva lei, per spiegare
      if (qui.length && qui.every(function (v) { return NUM[x.split(" ")[v.i - 1]] == null; }) && /(?:^| )(?:c' ?e'?|ci sono|abbiamo|ho|ci sarebbe|facciamo|teniamo) (?:anche |solo |pero )?(?:la|il|le|i|l'|lo|gli) /.test(x + " ") && !/(?:^| )(?:vorrei|volevo|prendo|voglio|fammi|mi fai)(?: |$)/.test(x)) {
        for (j = k + 1; j < pz.length && vuoto(pz[j]); j++) { } w = j < pz.length ? pz[j].split(" ") : []; if (vociIn(w).some(function (v) { return NUM[w[v.i - 1]] != null && qui.some(function (u) { return stessa(u, v); }); })) { pz[k] = "ok"; fatto = true; continue; }
      }
      // «una rossa con l'aglio… | la rossa con l'aglio è la marinara | ah ok, marinara»: il nome giusto lo dice lei
      if (qui.length >= 2 && (m = /^(?:(?:ah|allora|ok|no|guarda|si|ma|eh|quindi) )*(?:la |quella |il |l' ?)?(\S.*?) (?:e'?|sarebbe|si chiama|la chiamiamo|da noi e'?|da noi si chiama) (?:la |una |il |un )?(\S.*?)(?: (?:da noi|qui|giusto|ok|quindi))*$/.exec(x)) && !/(?:^| )(?:un|una|due|tre) /.test(m[1])) {
        var dA9 = vociIn(m[1].split(" ")), dB9 = vociIn(m[2].split(" ")); if (dA9.length >= 1 && dB9.length === 1 && dB9[0].i === 0 && dB9[0].f === m[2].split(" ").length && dB9[0].cat === "pizza" && dA9[0].i === 0) {
          prima = ordinate(k); o = prima.filter(function (p) { return p.q >= 0 && stessa(p, dA9[0]); }).pop(); var resto7 = m[1].split(" ").slice(dA9[0].f).join(" "), suo7 = o ? pz[o.k].split(" ").slice(o.f, finoA(o, prima)).join(" ") : "";
          if (o && (/(?:^| )(?:sarebbe|si chiama|la chiamiamo)(?: |$)/.test(x) || (resto7 && / e'? la /.test(x) && /^(?:(?:ah|allora|ok|no|guarda|si|ma|eh|quindi) )*(?:la|quella|il) /.test(x) && /^(?:(?:ah|ok|si|va bene|esatto|allora|ecco|giusto|brava) ?)+/.test(pz[k + 1] || ""))) && (!resto7 || resto7.replace(/^con (?:la |il |l' ?|le |i )?/, "").split(" ")[0] === suo7.replace(/^con (?:la |il |l' ?|le |i )?/, "").split(" ")[0])) { metti(o, [pz[o.k].split(" ")[o.q]].concat(m[2].split(" ")), prima); if (suo7) { var w11 = pz[o.k].split(" "); prima = ordinate(k); var o11 = prima.filter(function (p) { return p.k === o.k && stessa(p, dB9[0]); })[0]; if (o11) { var f11 = finoA(o11, prima); pz[o.k] = w11.slice(0, o11.f).concat(/^(?:e|poi)$/.test(w11[f11 - 1]) ? [w11[f11 - 1]] : [], w11.slice(f11)).join(" "); } }
            pz[k] = "ok"; fatto = true; for (j = k + 1; j < pz.length && vuoto(pz[j]); j++) { } if (j < pz.length) { w = pz[j].replace(/^(?:(?:ah|ok|si|allora|ecco|va bene|perfetto|la|una) )+/, "").split(" "); z = vociIn(w); if (z.length && z[0].i === 0 && stessa(z[0], dB9[0]) && !/(?:^| )(?:altra|due|tre) /.test(pz[j])) pz[j] = w.slice(z[0].f).join(" ") || "ok"; } continue; } }
      }
      // «una pizza con tutto | prosciutto, funghi, carciofi, olive | una capricciosa | sì, una capricciosa»: quello che ha elencato è la capricciosa
      if (k && qui.length === 1 && qui[0].cat === "pizza" && /^(?:(?:ah|allora|ok|quindi|si|e|e'|eh) )*(?:una |la |e' una |e' la )?$/.test(x.split(" ").slice(0, qui[0].i).join(" ") + (qui[0].i ? " " : "")) && qui[0].f === x.split(" ").length) {
        for (j = k - 1; j >= 0 && vuoto(pz[j]); j--) { } var el9 = j >= 0 ? pz[j].replace(/^(?:(?:eh|allora|mah|beh|con|ma|dunque|si|il|la) )+/, "").split(" ") : [], ing9 = [], solo9 = el9.length > 0; for (var ie = 0; ie < el9.length && solo9; ie++) { if (/^(?:e|con|il|la|i|le|gli|l'|poi|anche)$/.test(el9[ie])) continue; var ce = trova(el9, ie).filter(function (c) { return c.ing || c.v; }).sort(function (a, b) { return b.len - a.len; })[0]; if (!ce || NUM[el9[ie]] != null) { solo9 = false; break; } ing9.push(ce.v ? ce.v.agg || ce.v.n : ce.ing.n || ce.ing); ie += ce.len - 1; }
        var ricX = ricette()["pizza|" + qui[0].nomi[0]]; if (solo9 && ing9.length >= 3 && ricX && ing9.filter(function (n) { return ricX.indexOf(n) >= 0 || (n === "PROSCIUTTO" && ricX.indexOf("COTTO") >= 0); }).length >= ing9.length - 1 && !ordinate(j).some(function (p) { return p.q >= 0 && stessa(p, qui[0]); })) { pz[j] = "ok"; pz[k] = "una " + x.split(" ").slice(qui[0].i).join(" "); fatto = true; for (var jp = j - 1; jp >= 0; jp--) if (/(?:^| )(?:una|la) pizza (?:con tutto|con un po' di tutto|completa)$/.test(pz[jp])) { pz[jp] = pz[jp].replace(/(?:una|la) pizza (?:con tutto|con un po' di tutto|completa)$/, "").trim() || "ok"; break; } 
          for (j = k + 1; j < pz.length && vuoto(pz[j]); j++) { } if (j < pz.length) { w = pz[j].replace(/^(?:(?:ah|ok|si|allora|ecco|va bene|perfetto|esatto) )+/, "").split(" "); z = vociIn(w); if (z.length && stessa(z[0], qui[0]) && /^(?:una|la)?$/.test(w.slice(0, z[0].i).join(" "))) pz[j] = w.slice(z[0].f).join(" ") || "ok"; } continue; }
      }
      // «avete burger senza carne? | sì | Veggie | ok | un Veggie in menù»: il nome lo dice lei, l'ordine viene dopo
      if (qui.length === 1 && /^(?:(?:si|ok|certo|c' ?e'?|abbiamo) )*(?:il |la |lo |l' ?|le |i )?$/.test(x.split(" ").slice(0, qui[0].i).join(" ") + (qui[0].i ? " " : "")) && qui[0].f === x.split(" ").length && pz.slice(Math.max(0, k - 2), k).some(function (y) { return /(?:^| )(?:avete|fate|hai|c' ?e'?|ci sono|esiste)(?: |$)/.test(y); })) {
        for (j = k + 1; j < pz.length && j <= k + 3; j++) { w = pz[j].split(" "); if (vociIn(w).some(function (v) { return NUM[w[v.i - 1]] != null && stessa(v, qui[0]); })) break; } if (j < pz.length && j <= k + 3 && !ordinate(k).some(function (p) { return stessa(p, qui[0]); })) { pz[k] = "ok"; fatto = true; continue; } }
      // «alla diavola puoi togliere le olive? | non ci sono le olive nella diavola»: spiega com'è fatta
      if (qui.length && qui.every(function (v) { return NUM[x.split(" ")[v.i - 1]] == null; }) && /^(?:(?:no|guarda|ma|eh|pero|si) )*(?:(?:non ci sono|non c' ?e'?|ci sono gia|c' ?e'? gia|non ci va|non ci vanno|non ha|non hanno) (?:(?!\|)\S+ ){1,4}?(?:nella|nel|nell'|nelle|sulla|sul|sull'|sulle|dentro|sopra)(?: |$)|(?:nella|nel|nell'|nelle|sulla|sul|sull'|sulle|la|il|l') ?(?:(?!\|)\S+ ){1,3}?(?:non ci sono|non c' ?e'?|ci sono gia|c' ?e'? gia|non ha|non hanno) )/.test(x + " ") && !/(?:^| )(?:vorrei|volevo|fammi|voglio|prendo)(?: |$)/.test(x)) {
        // «(al)la diavola puoi togliere le olive? | non ci sono…»: e se nessuno l'ha ordinata col numero, la domanda non la ordina
        for (j = k - 1; j >= 0 && vuoto(pz[j]); j--) { } if (j >= 0 && /(?:^| )(?:puoi|potete|puo|riesci|si puo) (?:togliere|togliermi|levare|non mettere)(?: |$)/.test(pz[j]) && !ordinate(k).some(function (p) { return p.q >= 0 && qui.some(function (u) { return stessa(p, u); }); })) pz[j] = "ok";
        pz[k] = "ok"; fatto = true; continue; }
      // «la Nordica così com'è? | senza cipolla»: si parla di quella, non dell'ultima detta
      if (qui.length === 1 && k + 1 < pz.length && (m = new RegExp("^(?:(?:e|ok|ma|allora|la) )*(?:la |il |l' ?|lo )(.+?)(?: (?:cosi com' ?e'?|normale|cosi|com' ?e'?|completa|completo|come la (?:faccio|vuoi|vuole|facciamo)|come lo (?:faccio|vuoi|vuole|facciamo)|la vuoi normale|la facciamo normale|tutta|con tutto|va bene cosi|va bene normale|la faccio normale))$").exec(x)) && m[1].split(" ").length === qui[0].f - qui[0].i && /^(?:(?:no|si|ok|anzi|ecco|allora) )*(?:senza|con|col|coi|piu|ben cott[ao]|poco cott[ao]|tagliat[ao]|sottile|alta|baby|poc[ao]|doppi[ao]) /.test(pz[k + 1] + " ")) {
        prima = ordinate(k); o = prima.filter(function (p) { return stessa(p, qui[0]); }); w = pz[k + 1].replace(/^(?:(?:no|si|ok|anzi|ecco|allora) )+/, "").split(" ");
        if (o.length === 1 && !vociIn(w).some(function (v) { return NUM[w[v.i - 1]] != null; })) { var w7 = pz[o[0].k].split(" "), fin7 = finoA(o[0], prima), e7 = /^(?:e|ed|poi)$/.test(w7[fin7 - 1]) ? 1 : 0; pz[o[0].k] = w7.slice(0, fin7 - e7).concat(w, fin7 < w7.length ? ["|"] : [], w7.slice(fin7)).join(" "); pz[k] = pz[k + 1] = "ok"; fatto = true; continue; }
      }
      // «una margherita | due diavole | no scusa | una diavola e due margherite»: ha ridetto tutto, vale l'ultima (qui, prima che si cerchino le ripetizioni di lei)
      if (/^(?:(?:no|anzi|aspetta|aspetti|ah|eh|ok) )*(?:scusa|scusi|scusami|anzi|no no|mi sono sbagliat[oa]|ho sbagliato)(?: (?:no|scusa|allora|dunque))*$/.test(x) && k + 1 < pz.length) {
        var pr12 = ordinate(k), w12 = pz[k + 1].split(" "), po12 = vociIn(w12).filter(function (v) { return NUM[w12[v.i - 1]] != null; });
        if (pr12.length && pr12.every(function (p) { return p.q >= 0; }) && po12.length >= pr12.length && po12.length >= 2 && pr12.every(function (p) { return po12.some(function (v) { return stessa(p, v); }); })) { for (var g12 = 0; g12 < 20 && (prima = ordinate(k)).length; g12++) togli(prima[prima.length - 1], prima); pz[k] = "ok"; fatto = true; continue; } }
      // «…una pizza con crudo, rucola… e una con salamino e zola | il crudo lo metto a fine cottura»: sulla pizza col crudo, non sull'ultima
      if ((m = /^(?:(?:ok|allora|poi|ma|e) )*(?:il|la|lo|le|i|l') ?([a-z']+) a fine cottura(?: (?:ok|va bene|giusto))*$/.exec(x)) && NUM[m[1]] == null) {
        prima = ordinate(k); var chi14 = prima.filter(function (p) { return (" " + pz[p.k].split(" ").slice(p.q >= 0 ? p.q : p.i, finoA(p, prima)).join(" ") + " ").indexOf(" " + m[1] + " ") >= 0; }); if (chi14.length && prima.length > 1 && chi14[chi14.length - 1] !== prima[prima.length - 1]) { var o14 = chi14[chi14.length - 1], w14 = pz[o14.k].split(" "), f14 = finoA(o14, prima); while (f14 > o14.f && /^(?:e|ed|poi)$/.test(w14[f14 - 1])) f14--; w14.splice(f14, 0, "con", "il", m[1], "a", "fine", "cottura"); pz[o14.k] = w14.join(" "); pz[k] = "ok"; fatto = true; continue; } }
      // «sei margherite e sei Coche | le margherite tutte normali? | una senza basilico»: una delle sei
      if (qui.length === 1 && k + 1 < pz.length && /^(?:(?:ok|e|ma|allora) )*(?:le|i|gli) $/.test(x.split(" ").slice(0, qui[0].i).join(" ") + " ") && /^(?:(?:le|li|sono|faccio|facciamo|fate|vuole|vuoi|volete) )*(?:tutt[ei] )?(?:normal[ei]|ugual[ei]|classic(?:he|i)|semplic[ei])$/.test(x.split(" ").slice(qui[0].f).join(" "))) {
        prima = ordinate(k); o = prima.filter(function (p) { return p.q >= 0 && p.n >= 2 && stessa(p, qui[0]); }).pop(); if (o) { m = /^(?:(?:no|beh|allora|ma|solo|anzi|si) )*((?:un[ao]|due|tre) (?:senza|con|col|coi|ben|poco|baby|alta|alte|sottile|tagliat[ae]|al) .+)$/.exec(pz[k + 1]);
          if (m && !vociIn(m[1].split(" ")).some(function (v) { return NUM[m[1].split(" ")[v.i - 1]] != null; }) && NUM[m[1].split(" ")[0]] < o.n) { var w15 = pz[o.k].split(" "); w15.splice.apply(w15, [o.f, 0].concat(m[1].split(" "))); pz[o.k] = w15.join(" "); pz[k] = pz[k + 1] = "ok"; fatto = true; continue; } if (/^(?:si|certo|esatto|ok|tutt[ei])(?: |$)/.test(pz[k + 1])) { pz[k] = "ok"; fatto = true; continue; } } }
      // RILEGGE TUTTO, di ogni genere e senza numeri: «Betty | piadina crudo e stracchino | due acque | sì». Vale solo se ci sono tutte le cose ordinate, nient'altro, e almeno una detta senza numero
      if (!/^(?:e |poi |anche |altr|ancora |aggiungi|piu |vorrei|volevo|mi fai|fammi|invece|no |anzi |si )/.test(x)) {
        var tutto17 = pz.slice(0, k).filter(function (y) { return !/^(?:(?:pizzeria|da|pizza|buonasera|buongiorno|pronto|ciao|qui) )*dodi(?: (?:buonasera|buongiorno|dimmi|dica|mi dica|ciao|prego))*$/.test(y); }).map(function (y) { return cose17(y.split(" "), null); }), ord17 = {}, ing17 = {}, spec17 = {}, letti17 = null, tut17 = 0, strane17 = 0;
        tutto17.forEach(function (c) { c.l.forEach(function (o) { if (o.n != null || !ord17[o.f] && !c.ignote && c.l.length === 1) { (ord17[o.f] = ord17[o.f] || []).push(o.n == null ? 1 : o.n); tut17++; } }); c.ing.forEach(function (n) { ing17[n] = 1; }); c.spec.forEach(function (n) { spec17[n] = 1; }); if (c.l.length) strane17 += c.ignote; });
        var nomi17 = Object.keys(ord17); if (tut17 >= 2 && nomi17.length >= 2) for (var r17 = 1; r17 <= 5 && k + r17 <= pz.length && !letti17; r17++) {
          if (r17 > 1 && /^(?:poi|anche|altr|ancora|vorrei|volevo|si|no|ok)(?: |$)/.test(pz[k + r17 - 1])) break;
          var c17 = cose17(pz.slice(k, k + r17).join(" ").split(" "), ord17), senza17 = 0, ok17 = !c17.ignote && c17.l.length >= 2 || (r17 < 2 && !c17.ignote && c17.l.length === 1);
          if (!ok17 || !c17.l.every(function (o) { var q = ord17[o.f]; if (!q) return false; if (o.n == null) { senza17++; return true; } var tot = q.reduce(function (x, y) { return x + y; }, 0); return q.indexOf(o.n) >= 0 || tot === o.n; }) || c17.ing.some(function (n) { return !ing17[n] && !(n === "STRACCHINO" && strane17); }) || c17.spec.some(function (n) { return !spec17[n]; })) break;      // «squacquerone», che lei chiama stracchino
          if (senza17 && c17.l.length >= 2 && nomi17.every(function (f) { return c17.l.some(function (o) { return o.f === f; }); })) letti17 = r17; }
        if (letti17) { for (j = k; j < k + letti17; j++) pz[j] = "ok"; fatto = true; continue; } }
      // «due Dodi in menù con patatine e Coca | due menù Dodi | per che ora?»: li conta lei, non sono altri due
      if ((/ menu /.test(" " + x + " ") || /(?:^| )(?:un|uno|due|tre|quattro|cinque|sei) (?:dodi|classic|chicken|veggie)(?: burger)? (?:media|al sangue|ben cott[oi]|cottura media)(?: |$)/.test(x)) && /^(?:(?:ok|allora|quindi|ripeto|perfetto|va bene|bene|si) )*(?:un|uno|una|due|tre|quattro|cinque|sei) /.test(x)) {
        var RM = /(?:^| )(un|uno|una|due|tre|quattro|cinque|sei) (?:menu )?(?:(?:completi?|combo|col|con il|con|del) )*(dodi|classic|chicken|veggie)(?: burger)?(?= |$)/g, fatto15 = 0;
        var gia15 = {}, prima15 = pz.slice(0, k).join(" | "); prima15.replace(/(?:^| )(un|uno|una|due|tre|quattro|cinque|sei) (?:menu )?(?:(?:completi?|combo|col|con il|con|del) )*(dodi|classic|chicken|veggie)(?: burger)?(?= |$)/g, function (m0, n, b) { gia15[b] = (gia15[b] || 0) + NUM[n]; return m0; });
        for (var r15 = 1; r15 <= 3 && k + r15 <= pz.length && !fatto15; r15++) { if (r15 > 1 && !/^(?:e |poi )?(?:un|uno|una|due|tre) menu /.test(pz[k + r15 - 1])) break;
          var detti15 = {}, resta15 = pz.slice(k, k + r15).join(" ").replace(RM, function (m0, n, b) { detti15[b] = (detti15[b] || 0) + NUM[n]; return " "; }).replace(/ +/g, " ").trim(), cott15 = (/(?:cottura media|al sangue|ben cott[oi]|media)/.exec(resta15) || [""])[0], nomi15 = Object.keys(detti15);
          if (nomi15.length && !resta15.replace(/(?:^| )(?:ok|allora|quindi|ripeto|perfetto|va bene|bene|si|e|poi|con|le|la|tutti|e due|cottura|media|al sangue|ben cott[oi]|patatine(?: fritte)?|coca|coche|fanta|due|tre|completi?|giusto|esatto)(?= |$)/g, "").trim() && / (?:menu|patatine|fritti|crocchette|anelli) /.test(" " + prima15 + " ") && nomi15.length === Object.keys(gia15).length && nomi15.every(function (b) { return gia15[b] === detti15[b]; })) {
            for (j = k; j < k + r15; j++) pz[j] = "ok"; if (cott15 && prima15.indexOf(cott15) < 0) pz[k] = "cottura " + cott15.replace(/^cottura /, ""); fatto = true; fatto15 = 1; } }
        if (fatto15) continue; }
      // RIDICE TUTTO L'ORDINE, anche a pezzi: «una diavola con cipolla | una diavola e una margherita», «una ben cotta e una poco cotta». Se è uguale a tutto quello che c'è, è una rilettura
      if (!/^(?:poi |anche |altr|ancora |aggiungi|piu |vorrei|volevo|mi fai|fammi)/.test(x) && / /.test(x)) {
        var pul = function (y) { return y.replace(/^(?:(?:ciao|buonasera|allora|senti|volevo|vorrei|mi fa|mi fai|fammi|prendo|si|ok|ecco|facciamo|e|per asporto|da asporto) )+/, "").split(" "); }, tutto14 = [], sano = true;
        for (j = 0; j < k && sano; j++) { var v14 = vociIn(pz[j].split(" ")); if (!v14.length || /^(?:(?:pizzeria|da|pizza|buonasera|buongiorno|pronto|ciao|qui) )*dodi(?: (?:buonasera|buongiorno|dimmi|dica|mi dica|ciao|prego))*$/.test(pz[j])) continue; if (v14.some(function (v) { return v.cat !== "pizza"; })) { sano = false; break; } var g14 = gruppiDi(pul(pz[j]), false); if (!g14 || !g14.length || g14.some(function (g) { return !g.p; })) sano = false; else tutto14 = tutto14.concat(g14); }
        if (sano && tutto14.length >= 2 && !/(?:^| )(?:un|una|uno|due|tre|quattro(?! (?:formaggi|stagioni))|cinque|sei) /.test(x)) { var nomi16 = tutto14.map(function (g) { return g.p; }).filter(function (n) { return !tutto14.some(function (g) { return g.m.some(function (y) { return y.slice(1) === n; }); }); }), g15 = gruppiDi(pul(x), true, nomi16); if (g15 && g15.length === tutto14.length && g15.every(function (g, i) { return g.p && g.p === tutto14[i].p && g.m.every(function (y) { return tutto14[i].m.some(function (z) { return z === y || z.slice(-6) === y.slice(-6); }); }); })) { pz[k] = "ok"; fatto = true; continue; } }
        if (sano && tutto14.length >= 2) { var giu = null; for (var r14 = 1; r14 <= 4 && k + r14 <= pz.length && !giu; r14++) { var pezzo14 = pz.slice(k, k + r14); if (r14 > 1 && !vociIn(pezzo14[r14 - 1].split(" ")).length || vociIn(pezzo14[r14 - 1].split(" ")).some(function (v) { return v.cat !== "pizza"; })) break; var nomi14 = tutto14.map(function (g) { return g.p; }).filter(function (n) { return !tutto14.some(function (g) { return g.m.some(function (y) { return y.slice(1) === n; }); }); }), gg = gruppiDi(pul(pezzo14.join(" ")), true, nomi14); if (!gg || gg.length > tutto14.length) break; if (gg.length < tutto14.length) continue;
            var lib14 = tutto14.slice(); if (gg.every(function (g) { for (var h = 0; h < lib14.length; h++) if (g.m.slice().sort().join("|") === lib14[h].m.slice().sort().join("|") && (g.p ? g.p === lib14[h].p : g.m.length)) { lib14.splice(h, 1); return true; } return false; }) && gg.some(function (g) { return g.m.length; })) giu = r14; }
          if (giu) { for (j = k; j < k + giu; j++) pz[j] = "ok"; fatto = true; continue; } } }
      // LA RILETTURA CON LE MODIFICHE, senza numeri o senza nomi: «una ben cotta e una poco cotta», «diavola e olive, diavola e funghi, margherita alta e margherita sottile» (30/12/2026: si raddoppiava)
      if (!/^(?:e |poi |anche |altr|ancora |aggiungi|piu |vorrei|volevo|mi fai|fammi)/.test(x) && / /.test(x)) {
        var coda13 = /^(.*?)((?: (?:per che ora|a che ora|che ora|nome|altro|poi|va bene|ok|perfetto|giusto|esatto)(?: .*)?)?)$/.exec(x), gr13 = gruppiDi(coda13[1].split(" "), true); if (gr13 && gr13.length >= 2 && gr13.some(function (g) { return g.m.length; }) && gr13.every(function (g) { return g.p || g.m.length; })) {
          for (var ind = 1; ind <= 3 && k - ind >= 0; ind++) { var or13 = gruppiDi(pz[k - ind].replace(/^(?:(?:ciao|buonasera|allora|senti|volevo|vorrei|mi fa|mi fai|fammi|prendo|si|ok|ecco|facciamo) )+/, "").split(" "), false); if (!or13 || or13.length !== gr13.length || or13.some(function (g) { return !g.p; })) continue; var lib = or13.slice(), tutte13 = gr13.every(function (g) { for (var h = 0; h < lib.length; h++) { var o13 = lib[h], uguali = g.m.slice().sort().join("|") === o13.m.slice().sort().join("|"); if (uguali && (!g.p || g.p === o13.p)) { lib.splice(h, 1); return true; } } return false; });
            if (tutte13 && (gr13.every(function (g) { return !g.p; }) || !/(?:^| )(?:un|una|due|tre|quattro) /.test(coda13[1]))) { pz[k] = coda13[2].trim() || "ok"; fatto = true; break; } } if (pz[k] !== x) continue; } }
      // «zola e noci, verdure grigliate | sei verdure senza peperoni» è «sì, le verdure senza peperoni»: ne aveva ordinata una, e lei l'ha appena riletta
      if (qui.length && k && (m = /^sei (.+?) ((?:senza|con|col|coi|ben|poco|tagliat[ae]|baby|alta|sottile|con poc[ao]) .+)$/.exec(x)) && qui[0].i === 1 && !/ e (?:un|una|due|tre) /.test(x) && vociIn(pz[k - 1].split(" ")).some(function (v) { return stessa(v, qui[0]) && NUM[pz[k - 1].split(" ")[v.i - 1]] == null; })) { var sei9 = ordinate(k).filter(function (p) { return p.q >= 0 && stessa(p, qui[0]); }); if (sei9.length === 1 && sei9[0].n < 6) { pz[k] = x = "si " + (sei9[0].n > 1 ? "le " : "la ") + m[1] + " " + m[2]; qui = vociIn(x.split(" ")); fatto = true; } }
      // «una diavola | una diavola | per che ora?», «| una diavola, per che ora?», «| una diavola | sì»: la ripete lei
      if (qui.length && k) {
        var DOM18 = "(?:(?:ok|bene|perfetto|va bene|e|allora) )*(?:per che ora|a che ora|che ora|per quando|quando|nome|il nome|a che nome|che nome|a nome|altro|poi$|serve altro|vuoi altro|da bere|cottura|orario)(?: |$)", dentro18 = new RegExp("^(.+?) " + DOM18).exec(x), solo18 = (dentro18 ? dentro18[1] : x).replace(/^(?:(?:ok|allora|si|quindi|va bene|perfetto|e|bene) )+/, ""), prima18 = pz[k - 1].replace(/^(?:(?:ok|allora|si|quindi|va bene|perfetto|e|bene|ciao|buonasera|vorrei|volevo|mi fai|fammi|ah|eh|senti|prendo) )+/, "").replace(/(?: (?:grazie|per favore))+$/, "");
        if (solo18 === prima18 && vociIn(solo18.split(" ")).length && (dentro18 || new RegExp("^" + DOM18).test(pz[k + 1] || "") || /^(?:si|esatto|giusto|esattamente)(?: |$)/.test(pz[k + 1] || ""))) { pz[k] = dentro18 ? x.slice(dentro18[1].length + 1) : "ok"; fatto = true; continue; } }
      // «bianca semplice? | sì, bianca semplice»: è quella che ha già ordinato
      if (qui.length === 1 && k && (m = /^(?:(?:si|ok|allora|va bene|quindi) )*(?:la )?(\S+(?: \S+)?) (?:semplice|normale|liscia)(?: (?:va bene|ok|grazie))*$/.exec(x)) && NUM[x.split(" ")[qui[0].i - 1]] == null && qui[0].f - qui[0].i === m[1].split(" ").length) { var sem = ordinate(k).filter(function (p) { return p.q >= 0 && stessa(p, qui[0]); }); if (sem.length === 1 && sem[0].n === 1) { pz[k] = "ok"; fatto = true; continue; } }
      // «una diavola | diavola | sei con le olive» è «sì, con le olive»
      if (k && /^sei (?:con|senza|col|coi) /.test(x) && vociIn(pz[k - 1].split(" ")).some(function (v) { return v.cat === "pizza" && NUM[pz[k - 1].split(" ")[v.i - 1]] == null; }) && !ordinate(k).some(function (p) { return p.n >= 6; })) { pz[k] = x = "si " + x.slice(4); qui = vociIn(x.split(" ")); fatto = true; }
      // «Moretti? | sei Moretti» è «sì, Moretti»
      if ((m = /^sei ((?!\|)\S+(?: \S+){0,2})$/.exec(x)) && pz[k - 1].replace(/^(?:(?:e|ok|allora|la|le|una) )+/, "") === m[1] && qui.length === 1) { pz[k] = "si " + m[1]; pz[k - 1] = "ok"; fatto = true; x = pz[k]; if (ordinate(k).some(function (p) { return p.q >= 0 && stessa(p, qui[0]); })) { pz[k] = "ok"; continue; } }
      // «le birre in bottiglia, che marca? | Moretti»: se l'ha già detta è quella
      if (qui.length === 1 && qui[0].cat === "bevanda" && new RegExp("^(?:(?:la|una|si|sempre) )*" + BIRRE9 + "$").test(x) && /(?:^| )(?:che|quale) (?:marca|birra)$/.test(pz[k - 1]) && ordinate(k - 1).some(function (p) { return p.q >= 0 && stessa(p, qui[0]); })) { pz[k] = pz[k - 1] = "ok"; fatto = true; continue; }
      // «due pizze margherite e una | due margherite e una Coca | sì»: la frase rimasta a metà la finisce lei
      if ((m = /^(.*\S) (?:e|piu|poi) un[ao]?$/.exec(pz[k - 1])) && qui.length >= 2) { var pr6 = m[1].split(" "), v6 = vociIn(pr6), w6 = x.split(" "); var qn = function (w, v) { var q = v.i - 1; while (q > 0 && /^(?:pizz[ae]|piadin[ae])$/.test(w[q])) q--; return NUM[w[q]]; }; if (v6.length && v6.length === qui.length - 1 && v6.every(function (v, a) { return stessa(v, qui[a]) && qn(pr6, v) != null && qn(pr6, v) === qn(w6, qui[a]); }) && qn(w6, qui[qui.length - 1]) === 1) { pz[k - 1] = "ok"; fatto = true; } }
      // «melanzane | zucchine | peperoni e radicchio | … | allora una vegetariana»: spiega com'è fatta
      if (qui.length && !/(?:^| )(?:con|di|e|una|pizza|senza|un|del|della)$/.test(pz[k - 1]) && !/^(?:e|con|senza|poi) /.test(x)) {
        var run = [], ing0 = [], kk = k; for (; kk < pz.length && kk < k + 5; kk++) { var wk = pz[kk].split(" "), lk = vociIn(wk), pos0 = 0; if (vuoto(pz[kk]) && kk > k) continue; if (!lk.length || !lk.every(function (v) { var t0 = wk.slice(pos0, v.i).join(" "); pos0 = v.f; return /^(?:(?:e|con|anche|poi|il|la|le|i|gli) ?)*$/.test(t0); }) || pos0 !== wk.length) break; run.push(kk); lk.forEach(function (v) { var c = trova(wk, v.i).filter(function (z) { return z.len === v.f - v.i; }); var i0 = c.filter(function (z) { return z.ing; })[0]; ing0.push(i0 ? i0.ing.n || i0.ing : v.nomi[0]); }); }
        if (run.length && ing0.length >= 3) { var dopo0 = null; for (j = run[run.length - 1] + 1; j < pz.length && j < k + 9 && !dopo0; j++) { var wd = pz[j].split(" "); dopo0 = vociIn(wd).filter(function (v) { return v.cat === "pizza" && NUM[wd[v.i - 1]] != null; })[0] || null; } var rd = dopo0 ? ricette()["pizza|" + dopo0.nomi[0]] : null;
          if (rd && ing0.filter(function (n) { return rd.indexOf(n) >= 0; }).length >= ing0.length - 1 && ing0.length <= rd.length + 1) { run.forEach(function (q) { pz[q] = "ok"; }); fatto = true; continue; } } }
      // «…la pizza coi wurstel ma senza pomodoro | si può? | certo | bianca coi wurstel»: è quella
      if (qui.length && (m = /^(?:(?:certo|ok|si|allora|quindi|e|va bene) )*bianc[ah]e? (?:(?:con|coi|col|con il|con i|con le|con la|ai|alle|al) )?(\S+(?: \S+)?)$/.exec(x)) && !/(?:^| )(?:un|una|due|tre) /.test(x)) { var vb = vociIn(m[1].split(" ")); if (vb.length === 1 && vb[0].i === 0) { prima = ordinate(k); o = prima.filter(function (p) { return stessa(p, vb[0]); }).pop(); if (o && /(?:^| )senza (?:il )?pomodoro(?: |$)/.test(pz.slice(o.k, k).join(" "))) { pz[k] = "ok"; fatto = true; continue; } } }
      // «…quella coi carciofi anche con le olive | carciofi e olive, per che ora?»: la ridice com'è adesso
      if ((m = /^(?:(?:ok|allora|quindi|si|perfetto|va bene|bene) )*([a-z']+) (?:e|con|con le|con il|con la|con i|coi|col) ([a-z']+)(?= (?:ok|va bene|per che ora|a che ora|che ora|nome|poi|altro|perfetto)|$)/.exec(x)) && NUM[m[1]] == null) {
        var e8 = trova([m[1]], 0).filter(function (z) { return z.v && !z.v.soloIng && z.v.cat === "pizza"; })[0], i8 = trova([m[2]], 0)[0]; if (e8 && i8) { prima = ordinate(k); o = prima.filter(function (p) { return p.cat === "pizza" && p.nomi.indexOf(e8.v.n) >= 0; }).pop(); if (o) { var c8b = pz[o.k].split(" ").slice(o.f, finoA(o, prima)).join(" "); if (new RegExp("(?:^| )(?:e|con|con le|con il|con la|con i|con gli|coi|col) " + m[2].replace(/[^a-z' ]/g, "") + "(?: |$)").test(c8b)) { pz[k] = x.slice(m[0].length).trim() || "ok"; fatto = true; continue; } } }
      }
      // LA COTTURA AL BURGER GIUSTO: «il Classic? | ben cotto», «il Dodi come lo vuoi di cottura? | …» (finiva sulla margherita detta dopo), «cottura per Dodi e Classic? | al sangue tutti e due»,
      // «cottura? | quello col bacon ben cotto, l'altro media» (30/12/2026)
      var COT = "(ben cott[aoie]|poco cott[aoie]|al sangue|(?:cottura )?medi[aoe]|sangue)", cot9 = function (c) { return /medi/.test(c) ? "cottura media" : /sangue/.test(c) ? "al sangue" : c; };
      if (k + 1 < pz.length && qui.every(function (v) { return /^(?:burger|panino)$/.test(v.cat) && NUM[x.split(" ")[v.i - 1]] == null; }) && (qui.length ? /^(?:(?:e|ed|ok|ma|allora|il|i|la|lo|l'|come|vuole|vuoi|volete|vogliamo|cotto|cotti|cottura|cotture|di|del|dei|per|che|quale|quali|preferisce|preferisci|preferite|invece|li|faccio|facciamo|fa|sono|e') ?)*$/.test(x.split(" ").filter(function (y, h) { return !qui.some(function (v) { return h >= v.i && h < v.f; }); }).join(" ")) : /(?:^| )(?:cottur[ae]|cott[oi])(?: |$)/.test(x))) {
        prima = ordinate(k); var tuttiB = prima.filter(function (p) { return /^(?:burger|panino)$/.test(p.cat); }), ris = pz[k + 1];
        if (qui.length && (m = new RegExp("^(?:(?:no|si|ok|allora|lo|li|la|facciamo|fai|fallo|falli|tutt[ie]|tutti e (?:due|tre)|entrambi) )*" + COT + "(?: (?:tutt[ie](?: e (?:due|tre))?|per tutti|entrambi|per tutti e due|grazie|per favore|va bene|ok|cottura))*$").exec(ris))) {
          var suoi = tuttiB.filter(function (p) { return qui.some(function (u) { return stessa(p, u); }); });
          if (suoi.length === qui.length && prima[prima.length - 1] !== suoi[suoi.length - 1] || (suoi.length === qui.length && qui.length > 1)) { suoi.slice().sort(function (a, b) { return b.k - a.k || b.f - a.f; }).forEach(function (p) { var w8 = pz[p.k].split(" "); w8.splice(p.f, 0, cot9(m[1])); pz[p.k] = w8.join(" "); }); pz[k] = pz[k + 1] = "ok"; fatto = true; continue; }
        }
        if ((m = new RegExp("^(?:(?:allora|ok|si|beh) )*quell[oa] (con|col|coi|senza) (?:la |il |le |i |l' ?)?([a-z']+) (?:lo |fallo )?" + COT + " (?:e )?(?:quell' ?altr[oa]|l' ?altr[oa]|l' ?altro invece|uno) (?:(?:normale|invece|fallo|lo) )*" + COT + "(?= |$)").exec(ris))) {
          for (j = k - 1; j >= 0; j--) { var gu = new RegExp("^(.*?)(?:^| )due (dodi burger|dodi|classic burger|classic|chicken burger|chicken|veggie burger|veggie) ((?:(?!un[oa] ).)*?)(?:di cui )?un[oa] ((?:con|col|coi|senza) (?:la |il |le |i |l' ?)?" + m[2].replace(/[^a-z']/g, "") + "(?: (?:caramellata|sotto aceto|rosolata|e (?:la |il |le |l' ?)?[a-z']+))?)(?: (?:e )?(?:un[oa]|l' ?altr[oa]) (?:normale|senza niente|completo|liscio))?(?= |$)").exec(pz[j]); if (!gu) continue;
            pz[j] = (gu[1] + " un " + gu[2] + " " + gu[4] + " " + cot9(m[3]) + " e un " + gu[2] + " " + cot9(m[4]) + " " + gu[3] + pz[j].slice(gu[0].length)).replace(/ +/g, " ").trim(); pz[k] = "ok"; pz[k + 1] = ris.slice(m[0].length).trim() || "ok"; fatto = true; break; }
          if (pz[k] === "ok") continue;
        }
      }
      // «una piadina crudo e squacquerone | lo stracchino abbiamo | va bene lo stracchino»: dentro c'è già
      if (qui.length === 1 && (m = /^(?:(?:si|ok|certo|allora) )*va bene (?:lo |la |il |l' ?|le |i )([a-z']+)$/.exec(x)) && new RegExp("(?:^| )" + m[1].replace(/[^a-z']/g, "") + "(?: |$)").test(pz[k - 1]) && /(?:^| )(?:abbiamo|ho|c' ?e'?|teniamo|usiamo|mettiamo)(?: |$)/.test(pz[k - 1])) {
        prima = ordinate(k - 1); o = prima[prima.length - 1]; var ri7 = o ? ricette()[(/(?:^| )piadin[ae] (?:con |col |al )?(?:\S+ )?$/.test(pz[o.k].split(" ").slice(0, o.i).join(" ") + " ") ? "piadina" : o.cat) + "|" + o.nomi[0]] : null, in7 = trova([m[1]], 0)[0], no7 = in7 ? (in7.v ? in7.v.agg || in7.v.n : in7.ing.n || in7.ing) : ""; if (ri7 && ri7.indexOf(no7) >= 0) { pz[k] = pz[k - 1] = "ok"; fatto = true; continue; } }
      // «la napoletana sarebbe la napoli? | sì, con le acciughe»: ci sono già
      if ((m = /^(?:(?:si|esatto|certo|giusto|quella|ecco) )+con (?:la |il |le |i |gli |l' ?|lo )?(\S+(?: \S+)?)(?: (?:grazie|giusto|esatto))*$/.exec(x)) && k) {
        var ig9 = m[1].split(" "), ci9 = trova(ig9, 0).filter(function (c) { return (c.ing || (c.v && c.v.ing)) && c.len === ig9.length; })[0], ni9 = ci9 ? (ci9.v ? ci9.v.agg || ci9.v.n : ci9.ing.n || ci9.ing) : ""; if (ci9) { prima = []; for (j = k - 1; j >= 0 && !prima.length; j--) { prima = vociIn(pz[j].split(" ")); } var ult7 = prima[prima.length - 1], ric7 = ult7 ? ricette()[ult7.cat + "|" + ult7.nomi[0]] : null; if (ric7 && ric7.indexOf(ni9) >= 0) { pz[k] = "si"; fatto = true; continue; } }
      }
      // «cottura del Classic? | ben cotto»: è di quello, anche se nel frattempo ha detto altro
      if (qui.length === 1 && qui[0].cat === "burger" && /^(?:(?:ok|e|la|che|allora) )*cottura (?:(?:del|dei|della|delle|dell'|per|di) )?(?:(?:il|i|la|le) )?/.test(x) && k + 1 < pz.length) {
        for (j = k + 1; j < pz.length && vuoto(pz[j]); j++) { } m = j < pz.length ? /^(?:(?:la|il|si|ok|lo|li|voglio|vorrei|facciamo|allora|beh|cottura) )*(al sangue|medi[ao]|ben cott[oai]|poco cott[oai]|ben fatt[oi]|poco fatt[oi])(?: (?:grazie|va bene|ok|per favore|tutt[ei](?: e due)?))*$/.exec(pz[j]) : null;
        if (m) { prima = ordinate(k); o = prima.filter(function (p) { return p.q >= 0 && stessa(p, qui[0]); }); if (o.length === 1) { w = pz[o[0].k].split(" "); w.splice(o[0].f, 0, /^medi/.test(m[1]) ? "cottura media" : m[1].replace("fatto", "cotto").replace("fatti", "cotti")); pz[o[0].k] = w.join(" "); pz[k] = pz[j] = "ok"; fatto = true; continue; } }
      }
      // «…prosciutto e funghi… | prosciutto cotto? | sì, cotto»
      if ((m = /^(?:(?:ok|e|il) )*prosciutto (cotto|crudo)$/.exec(x)) && k + 1 < pz.length && (y = /^(?:(?:si|no|ok|certo|esatto) )*(?:prosciutto )?(cotto|crudo|si|certo|esatto)(?: (?:grazie|va bene))*$/.exec(pz[k + 1]))) {
        for (j = k - 1; j >= 0; j--) if (/(?:^| )prosciutto(?! cotto| crudo)(?: |$)/.test(pz[j])) break; if (j >= 0) { var qs9 = /^(?:cotto|crudo)$/.test(y[1]) ? y[1] : m[1]; pz[j] = pz[j].replace(/(^| )prosciutto(?! cotto| crudo)(?= |$)/, "$1prosciutto " + qs9); pz[k] = pz[k + 1] = "ok"; fatto = true; continue; }
      }
      // «ANZI un chicken», «no, una Fanta»: al posto dell'ultima cosa dello stesso genere
      if (qui.length === 1 && (m = new RegExp("^((?:(?:no|anzi|scusa|scusi|scusami|aspetta|aspetti|guarda|ah|eh|facciamo|fai|fammi|mettimi|metti|meglio|allora|dai|invece|ma|senti|si|ok|voglio|vorrei|prendo) )*)(un|una|uno) (.+?)" + CODA + "$").exec(x)) && /(?:^| )(?:no|anzi|scusa|scusi|scusami|meglio|invece)(?: |$)/.test(" " + m[1] + " ")) {
        w = x.split(" "); y = qui[0]; if (NUM[w[y.i - 1]] === 1 && !/(?:^| )(?:altr[ao]|anche|ancora|poi|piu)(?: |$)/.test(x)) {
          prima = ordinate(k); o = prima.filter(function (p) { return p.q >= 0; }).pop(); var forte9 = /(?:^| )(?:anzi|scusa|scusi|scusami|meglio|invece)(?: |$)/.test(m[1]), ult9 = o;
          if (forte9) { var pari9 = prima.filter(function (p) { return p.q >= 0 && gruppo(p.cat) === gruppo(y.cat); }); o = pari9.length === 1 || pari9[pari9.length - 1] === ult9 ? pari9[pari9.length - 1] : null; }
          var mezzo9 = o ? pz.slice(o.k + 1, k) : []; if (o && !mezzo9.every(vuoto)) o = null;
          if (o && !forte9 && !(o.k === k - 1 && o === ult9 && finoA(o, prima) === pz[o.k].split(" ").length && !/(?:^| )(?:basta|altro|cosi|grazie)(?: |$)/.test(pz[o.k]))) o = null;
          if (o && o.n === 1 && gruppo(o.cat) === gruppo(y.cat) && !stessa(o, y)) { var nuove9 = w.slice(y.i - 1).join(" ").replace(/(?: (?:grazie|va bene|ok|dai|allora|invece|per favore|anzi))+$/, "").split(" "), di9 = o.nomi[0].toLowerCase(); metti(o, nuove9, prima); if (!forte9) scelte9.push({ di: y.nomi, t: "prima sentito " + o.nomi[0] + ": giusto?" }); pz[k] = "ok"; continue; }
        }
      }
      // «moretti | anzi, Ichnusa»: cambia la marca, non il numero
      if ((m = new RegExp("^(?:(?:no|anzi|scusa|scusi|meglio|facciamo|guarda|allora|ah|eh) )*(?:anzi|no|meglio|facciamo) (?:la |una |l' ?|le |delle )?(" + BIRRE9 + ")" + CODA + "$").exec(x))) {
        for (j = k - 1; j >= 0; j--) if (new RegExp("(?:^| )" + BIRRE9 + "(?: |$)").test(pz[j])) break;
        if (j >= 0 && pz.slice(j + 1, k).every(vuoto) && (pz[j].match(new RegExp("(?:^| )" + BIRRE9 + "(?= |$)", "g")) || []).length === 1) { pz[j] = pz[j].replace(new RegExp("(^| )" + BIRRE9 + "(?= |$)"), "$1" + m[1]); pz[k] = "ok"; fatto = true; continue; }
      }
      // «senza acqua», «la coca no», «niente birra», «il panino no», «niente da bere»: una bibita o un panino intero si toglie. Le pizze no: «senza tonno» può essere una modifica
      if ((m = new RegExp("^" + SCUSE + "(?:(?:senza|niente|togli|toglimi|togliamo|leva|levami|lascia stare|lasciamo stare|non voglio(?: piu)?) (?:la |il |lo |l' ?|le |i |gli )?(acqua|acque|coca|coche|coca cola|coca zero|fanta|sprite|birra|birre|bibita|bibite|da bere|bere|panino|panini|burger|hamburger|" + BIRRE9 + ")|(?:la |il |l' ?|le |i |lo |gli )(acqua|coca|coca cola|coca zero|fanta|sprite|birra|bibita|bibite|panino|burger|hamburger|" + BIRRE9 + ") no)" + CODA + "$").exec(x))) {
        var che9 = m[1] || m[2]; prima = ordinate(k).filter(function (p) { return /^(?:da bere|bere|bibite|bibita)$/.test(che9) ? p.cat === "bevanda" : /^(?:panin[oi]|burger|hamburger)$/.test(che9) ? /^(?:burger|panino)$/.test(p.cat) : /^acqu/.test(che9) ? p.nomi.some(function (n) { return /^ACQUA/.test(n); }) : /^birr/.test(che9) ? new RegExp("(?:^| )" + BIRRE9 + "(?: |$)").test(p.nomi[0].toLowerCase()) : p.nomi.some(function (n) { return n.toLowerCase().indexOf(che9.replace(/^coche$/, "coca").split(" ")[0]) === 0; }); });
        if (/(?:^| )senza (?:il |i )?(?:panin[oi]|burger|hamburger)/.test(x)) prima = [];      // («senza hamburger» è la carne)
        if (prima.length && (prima.length === 1 || prima[0].cat === "bevanda" && /^(?:da bere|bere|bibite)$/.test(che9))) { while (prima.length) { var tutte9 = ordinate(k), b9 = prima.pop(); togli(tutte9.filter(function (p) { return p.k === b9.k && p.i === b9.i; })[0], tutte9); } pz[k] = "ok"; continue; }
      }
      // «una diavola non la fai più», «la diavola non la voglio più»
      if (qui.length === 1 && (m = new RegExp("^" + SCUSE + ART + "(.+?) non (?:la|lo|le|li) (?:fai|fare|faccia|voglio|vogliamo|volevo|mettere|metti|prendo|prendiamo) piu" + CODA + "$").exec(x)) && !NUM[m[1].split(" ")[0]]) {
        prima = ordinate(k); o = prima.filter(function (p) { return p.q >= 0 && stessa(p, qui[0]); }); if (o.length === 1) { togli(o[0], prima); pz[k] = "ok"; continue; }
      }
      if (tolte5.length && qui.length === 1 && new RegExp("^(?:(?:ok|allora|si|va bene|bene|quindi) )*(?:tolgo|togliamo|tolt[ao]|levo|leviamo|niente|senza) " + ART + "\\S+(?: \\S+){0,2}$").test(x) && tolte5.some(function (n) { return qui[0].nomi.indexOf(n) >= 0; }) && !ordinate(k).some(function (p) { return p.q >= 0 && stessa(p, qui[0]); })) { pz[k] = "ok"; fatto = true; continue; }
      // «due margherite, una senza mozzarella | anzi tre margherite, una senza mozzarella»: la stessa frase col numero giusto · «due margherite… | no scusa, una piadina crudo e una margherita»: ridice tutto
      if (qui.length && (m = /^((?:(?:no|anzi|scusa|scusi|scusami|aspetta|aspetti|ah|eh|facciamo|fai|fammi|allora) )*(?:anzi|scusa|scusi|scusami) (?:(?:no|anzi|scusa|scusi|scusami|aspetta|aspetti|facciamo|fai|fammi|allora|vorrei|volevo) )*)(.+)$/.exec(x)) && NUM[m[2].split(" ")[0]] != null) {
        prima = ordinate(k); var senzaNum = function (v) { return v.split(" ").map(function (q) { return NUM[q] != null ? "#" : q.replace(/[aeio]$/, ""); }).join(" "); }, dette9 = prima.slice(), nuovo9 = m[2].split(" "), qn9 = vociIn(nuovo9).filter(function (v) { return NUM[nuovo9[v.i - 1]] != null || NUM[nuovo9[v.i - 2]] != null; });
        if (senzaNum(pz[k - 1]) === senzaNum(m[2]) && qn9.length) { pz[k - 1] = m[2]; pz[k] = "ok"; fatto = true; continue; }
        if (qn9.length >= 2 && dette9.length && dette9.length <= qn9.length && dette9.some(function (p) { return p.q >= 0; }) && dette9.every(function (p) { return qn9.some(function (v) { return stessa(p, v); }); }) && !/(?:^| )(?:altr[aoei]|ancora|anche|aggiung\S*|poi)(?: |$)/.test(x)) { for (var giri9 = 0; giri9 < 20 && (dette9 = ordinate(k)).length; giri9++) togli(dette9[dette9.length - 1], dette9); pz[k] = m[2]; continue; }
      }
      // «due margherite e due diavole | anzi tre e una»
      if (!qui.length && (m = /^(?:(?:no|anzi|scusa|scusi|aspetta|facciamo|ah|eh) )+(\S+) e (\S+)(?: (?:va bene|grazie|ok))*$/.exec(x)) && NUM[m[1]] >= 1 && NUM[m[2]] >= 1 && !/^(?:un quarto|mezza|venti|dieci|cinque)$/.test(m[2])) {
        for (j = k - 1; j >= 0 && vuoto(pz[j]); j--) { } o = ordinate(k).filter(function (p) { return p.k === j && p.q >= 0; }); if (o.length === 2 && !/(?:^| )(?:alle|per le|ora)(?: |$)/.test(pz[j])) { var due9 = [m[1], m[2]]; o.forEach(function (p, q) { numera(p, due9[q]); }); pz[k] = "ok"; continue; }
      }
      // «due menù Dodi con patatine e coca | togli un menù»
      if (/^(?:(?:no|anzi|scusa|scusi|aspetta|guarda|ok) )*(?:togli|toglimi|togline|leva|levane|fanne|fai) (?:un|uno)(?: (?:solo|in meno|menu|di menu|dei menu|dei due))*$/.test(x) && / menu /.test(" " + x + " ") && (m = s0.match(/ (?:due|tre|quattro) menu /g) || []).length === 1) {
        for (j = k - 1; j >= 0; j--) if (/(?:^| )(?:due|tre|quattro) menu /.test(pz[j])) break; if (j >= 0) { var quanti9 = / ?(due|tre|quattro) menu /.exec(pz[j])[1], meno9 = { due: "un", tre: "due", quattro: "tre" }[quanti9]; if (/(?:^| )fa(?:nne|i) /.test(x)) meno9 = "un"; pz[j] = pz[j].replace(new RegExp("(^| )" + quanti9 + " (?=menu )"), "$1" + meno9 + " "); pz[k] = "ok"; fatto = true; continue; }
      }
      // «ripeto: … una wurstel | no, tre margherite e tre diavole | ok, tre e tre | e una wurstel | sì»: finisce di rileggere
      if (qui.length === 1 && (m = /^(?:e |poi |e poi )?(\S+) (.+)$/.exec(x)) && NUM[m[1]] >= 1 && qui[0].f - qui[0].i === m[2].split(" ").length && /^(?:si|esatto|giusto|perfetto|ok)(?: |$)/.test(pz[k + 1] || "")) {
        for (j = k - 1; j > 0; j--) if (/^(?:(?:ok|va bene|bene|perfetto) )*(?:ripeto|ricapitol\S*|riepilog\S*) /.test(pz[j])) break;
        if (j > 0) { o = ordinate(k); var inRil = o.filter(function (p) { return p.k === j && p.n === NUM[m[1]] && stessa(p, qui[0]); }), inPrima = o.filter(function (p) { return p.k < j && p.n === NUM[m[1]] && stessa(p, qui[0]); }); if (inRil.length === 1 && inPrima.length) { pz[k] = "ok"; fatto = true; continue; } }
      }
      // «due margherite | … | aspetta che sento. Allora, tre margherite, di cui una senza mozzarella | ok, tre di cui una senza mozzarella»: finora c'era solo quella, e il numero nuovo è il totale
      if (qui.length === 1 && (m = /^((?:(?:no|anzi|aspetta|aspetti|scusa|scusi|senti|allora|che sento|che chiedo|un attimo|un momento|eccomi|ecco|si|ok|dunque|facciamo|fai|quindi) )+)(\S+) (.+)$/.exec(x)) && /(?:^| )(?:aspett\S|sento|chiedo|attimo|momento|eccomi)/.test(m[1]) && NUM[m[2]] >= 2 && qui[0].i === m[1].split(" ").length) {
        prima = ordinate(k); if (prima.length && prima.every(function (p) { return stessa(p, qui[0]); }) && prima.some(function (p) { return p.q >= 0; }) && prima.every(function (p) { return p.n == null || p.n < NUM[m[2]]; })) {
          for (var g9 = 0; g9 < 20 && (prima = ordinate(k)).length; g9++) togli(prima[prima.length - 1], prima); pz[k] = m[2] + " " + m[3];
          for (j = k + 1; j < pz.length && vuoto(pz[j]); j++) { } var r7 = j < pz.length ? new RegExp("^(?:(?:ok|allora|quindi|si|perfetto|va bene) )*" + m[2] + "(?: \\S+)? di cui (?:un[ao]|due|tre) (?:senza|con|ben cott[ae]|baby|alta|tagliat[ae])(?: (?!per |che |alle |a )\\S+){0,3}").exec(pz[j]) : null; if (r7) pz[j] = pz[j].slice(r7[0].length).trim() || "ok"; continue; }
      }
      // «aspetti, tre margherite», «facciamo tre margherite»: in tutto tre. Con la domanda, se non ha detto «anzi»
      if (qui.length === 1 && (m = new RegExp("^((?:(?:no|anzi|aspetta|aspetti|aspettate|scusa|scusi|facciamo|facciamone|facciamole|mettiamo|mettiamone|metti|mettine|fai|fanne|fammi|meglio|guarda|senti|ok|si|allora) )+)(\\S+) (.+?)" + CODA + "$").exec(x)) && NUM[m[2]] >= 2 && qui[0].i === m[1].split(" ").length && /(?:^| )(?:aspett\S+|scusa|scusi|facciam\S+|mettiam\S+|mettine|fai|fanne|metti|meglio|guarda)(?: |$)/.test(" " + m[1])) {
        w = x.split(" "); prima = ordinate(k); o = prima.filter(function (p) { return p.q >= 0 && stessa(p, qui[0]); });
        if (o.length === 1 && o[0].n !== NUM[m[2]] && finoA(o[0], prima) <= o[0].f + 1 && w.slice(qui[0].f).join(" ").replace(/^(?:(?:dai|va bene|grazie|allora|invece|in tutto|ok|per favore) ?)+$/, "") === "") { var era9 = o[0].n; numera(o[0], m[2]); if (!/(?:^| )(?:no|anzi|scusa|scusi)(?: |$)/.test(" " + m[1])) scelte9.push({ di: o[0].nomi, t: "in tutto " + NUM[m[2]] + ", prima " + era9 }); pz[k] = "ok"; continue; }
      }
      // «tre margherite e due coche | anzi due margherite e una bufala | e tre coche»: sta ancora correggendo
      if (qui.length === 1 && /^(?:no|anzi|scusa) /.test(pz[k - 1]) && vociIn(pz[k - 1].split(" ")).length && (m = /^(?:e |poi |e poi )(\S+) (\S+(?: \S+){0,2})$/.exec(x)) && NUM[m[1]] >= 2 && qui[0].i === x.split(" ").indexOf(m[1]) + 1 && qui[0].f === x.split(" ").length) {
        prima = ordinate(k - 1); o = prima.filter(function (p) { return p.q >= 0 && stessa(p, qui[0]); }); if (o.length === 1 && o[0].n !== NUM[m[1]]) { numera(o[0], m[1]); pz[k] = "ok"; continue; }
      }
      // «due menù completi col Dodi, patatine e coca | anzi uno con la Fanta»: una coca e una Fanta
      if (qui.length === 1 && qui[0].cat === "bevanda" && (m = /^(?:(?:no|anzi|ma|scusa|scusi|pero|invece|e) )+(?:un[oa]?|l' ?altr[oa]) (?:in menu )?(?:con |col )(?:la |il |una |l' ?)?(\S+(?: \S+){0,2})$/.exec(x))) {
        prima = ordinate(k); o = prima.filter(function (p) { return p.cat === "bevanda"; }).pop(); var bg9 = prima.filter(function (p) { return p.cat === "burger" || p.cat === "panino"; }).pop(), nb9 = bg9 ? (bg9.n || (/(?:^| )(due|tre|quattro) menu /.exec(pz[bg9.k] + " ") ? NUM[/(?:^| )(due|tre|quattro) menu /.exec(pz[bg9.k] + " ")[1]] : 1)) : 0, nd9 = o ? o.n || nb9 : 0;
        if (o && nd9 >= 2 && nd9 <= 5 && !stessa(o, qui[0])) { var ww2 = pz[o.k].split(" "), nome9 = ww2.slice(o.i, o.f), da9 = o.q >= 0 ? o.q : o.i; while (o.q < 0 && da9 > 0 && /^(?:la|il|l'|una|un)$/.test(ww2[da9 - 1])) da9--; pz[o.k] = ww2.slice(0, da9).concat([nd9 === 2 ? "una" : { 3: "due", 4: "tre", 5: "quattro" }[nd9]], nome9.map(function (n) { return nd9 === 2 ? n.replace(/^coche$/, "coca") : n; }), ["e", "una"], m[1].split(" "), ww2.slice(o.f)).join(" "); pz[k] = "ok"; fatto = true; continue; }
      }
      // «una coca | lattina o bottiglia grande? | lattina»
      if (/^(?:(?:ok|in|la|una|vuoi|vuole|volete|da|e|coca) )*(?:lattina|piccola|normale|bottiglia|bottiglia grande|grande)(?: (?:da|di) \S+)? o (?:(?:la|una|in|da|quella) )*(?:lattina|piccola|normale|bottiglia|bottiglia grande|grande|litro(?: e mezzo)?|un litro)(?: grande)?$/.test(x) && k + 1 < pz.length) {
        for (j = k + 1; j < pz.length && vuoto(pz[j]); j++) { }
        if (j < pz.length && (m = /^(?:(?:no|si|ok|in|la|una|quella|allora|facciamo|beh|eh) )*(lattina|lattine|piccola|normale|bottiglia|bottiglia grande|grande|litro|un litro)(?: (?:grazie|va bene|per favore|normale))*$/.exec(pz[j]))) { prima = ordinate(k); o = prima.filter(function (p) { return /^COCA COLA/.test(p.nomi[0]); }).pop(); if (o && !/^(?:grande|bottiglia)$/.test(pz[o.k].split(" ")[o.f] || "")) { if (/bottiglia|grande|litro/.test(m[1])) { var w3 = pz[o.k].split(" "); w3.splice(o.f, 0, "grande"); pz[o.k] = w3.join(" "); } pz[k] = pz[j] = "ok"; fatto = true; continue; } }
      }
      // «una prosciutto | cotto? | no, crudo»
      if (/^(?:cotto|crudo)$/.test(x) && k + 1 < pz.length && (m = /^no (?:il |quello )?(cotto|crudo)(?: grazie)?$/.exec(pz[k + 1])) && m[1] !== x && /(?:^| )prosciutto$/.test(pz[k - 1])) { pz[k - 1] += " " + m[1]; pz[k] = pz[k + 1] = "ok"; fatto = true; continue; }
      // «un burger | Dodi, Classic o Chicken? | Dodi»
      if (qui.length >= 2 && qui.every(function (v) { return v.cat === "burger" && NUM[x.split(" ")[v.i - 1]] == null; }) && / (?:o|oppure) /.test(" " + x + " ") && k + 1 < pz.length) {
        for (j = k + 1; j < pz.length && vuoto(pz[j]); j++) { } var r9 = j < pz.length ? vociIn(pz[j].split(" ")) : [];
        if (r9.length === 1 && r9[0].cat === "burger") for (var h = k - 1; h >= 0 && h >= k - 3; h--) if ((m = /(?:^| )(?:un|uno|una|due|tre|quattro) ((?:hamburger|burger|panin[oi])(?: burger)?)$/.exec(pz[h]))) { pz[h] = pz[h].slice(0, pz[h].length - m[1].length) + pz[j].split(" ").slice(r9[0].i, r9[0].f).join(" "); var c9 = pz[j].split(" ").slice(r9[0].f).join(" "); pz[k] = "ok"; pz[j] = c9 && !vuoto(c9) ? c9 : "ok"; fatto = true; break; }
        if (pz[k] === "ok") continue;
      }
      // «che differenza c'è tra la gustosa e la rustica? | la gustosa ha i friarielli, la rustica la salsiccia»: lo spiega
      if (/(?:^| )(?:che differenza|differenza (?:tra|fra)|cosa cambia (?:tra|fra))(?: |$)/.test(x)) { pz[k] = "ok"; fatto = true; for (j = k + 1; j < pz.length && j <= k + 3; j++) { w = pz[j].split(" "); z = vociIn(w); if (z.length && z.every(function (v) { return NUM[w[v.i - 1]] == null; }) && /(?:^| )(?:ha|hanno|c' ?e'?|ci sono|invece|con|e'?)(?: |$)/.test(pz[j])) pz[j] = "ok"; else break; } continue; }
      // «una margherita grande | noi abbiamo il mezzo metro | no, normale»
      if (/^(?:(?:no|guarda|eh|allora|guardi|si|ok) )*(?:noi )?(?:abbiamo|facciamo|teniamo|c' ?e'?)(?: solo| anche)? (?:il |i )?mezz[oi] metr[oi](?: .*)?$/.test(x) && !vociIn(x.split(" ")).length) { for (j = k + 1; j < pz.length && vuoto(pz[j]); j++) { } if (j < pz.length && /^(?:no|normale|quella normale|una normale)(?: |$)/.test(pz[j])) { pz[k] = "ok"; if (/^(?:no )?(?:quella |una )?normale(?: (?:grazie|va bene))*$/.test(pz[j])) pz[j] = "ok"; fatto = true; continue; } }
      // «aggiungimi una capricciosa | una capricciosa», «al posto della diavola una napoli | una napoli»: lo ripete chi scrive
      if (qui.length === 1 && (m = /^(?:(?:ok|va bene|si|allora|perfetto) )*(un|una|uno) (.+?)(?: (?:ok|va bene|perfetto|si))*$/.exec(x)) && /(?:^| )(?:aggiung\S*|al posto|invece|cambi\S*)(?: |$)/.test(pz[k - 1])) {
        w = pz[k - 1].split(" "); z = vociIn(w).filter(function (v) { return NUM[w[v.i - 1]] === 1; }); y = m[2].split(" "); if (z.length === 1 && stessa(z[0], qui[0]) && qui[0].f - qui[0].i === y.length) { pz[k] = "ok"; fatto = true; continue; }
      }
      // «la coca zero | coca zero, ok»
      if (qui.length === 1 && (m = /^(?:(?:ok|va bene|si|allora|perfetto) )*(.+?)(?: (?:ok|va bene|perfetto|si|certo))+$/.exec(x)) && NUM[m[1].split(" ")[0]] == null) { y = m[1].split(" "); w = pz[k - 1].split(" "); z = vociIn(w); if (qui[0].f - qui[0].i === y.length && z.length && stessa(z[z.length - 1], qui[0]) && z[z.length - 1].f === w.length) { pz[k] = "ok"; fatto = true; continue; } }
      // «due Dodi, due patatine e due coche | … | allora due menù Dodi | sì»: sono gli stessi, chiamati menù
      if (qui.length && /^(?:(?:ok|va bene|perfetto|bene|si) )*(?:allora|quindi|ripeto|dunque|ricapitol\S*) /.test(x) && / (un|uno|due|tre|quattro|cinque) menu /.test(" " + x)) {
        prima = ordinate(k); var x9 = (" " + x + " ").replace(/ (un|uno|due|tre|quattro|cinque) menu (?:(?:completi|completo|combo|con|col|di|del) )*((?:il |i )?)((?:\S+ ){1,2}?)(?=e |\||con |con$|$|una |due |tre |un |patat|coc)/g, function (m, n, a, b) { var B = b.trim().split(" "), vb = vociIn(B); if (vb.length !== 1 || vb[0].f !== B.length || vb[0].cat !== "burger") return m; var suo = prima.filter(function (p) { return p.n === NUM[n] && stessa(p, vb[0]); }), fr = prima.filter(function (p) { return p.cat === "fritto"; }); return suo.length === 1 && fr.length ? " " + n + " " + b : m; }).trim();
        if (x9 !== x) { pz[k] = x9; fatto = true; continue; }
      }
      // «due margherite | una coca? | no grazie»: la proponeva lei? Si chiede
      if (qui.length === 1 && /^(?:bevanda|fritto|dolce)$/.test(qui[0].cat) && k + 1 < pz.length && /^no(?: (?:no|grazie|va bene cosi|basta cosi|niente|a posto|siamo a posto))*$/.test(pz[k + 1]) && (m = /^(?:(?:e|da|bere|vuoi|vuole|volete|anche|magari|ti|metto|aggiungo|poi) )*(?:un|una|uno|due|tre) (.+)$/.exec(x)) && qui[0].f - qui[0].i === m[1].split(" ").length && ordinate(k).some(function (p) { return p.q >= 0 && !/^(?:bevanda|fritto|dolce)$/.test(p.cat); })) { scelte9.push({ di: qui[0].nomi, t: "la vuole, o chiedeva?" }); fatto = true; continue; }
      // «una coca a testa»
      if (qui.length === 1 && (m = /^(?:(?:e|poi|anche|ok|si|allora) )*(un|una|uno) (.+?) a testa(?: (?:grazie|va bene))*$/.exec(x)) && qui[0].f - qui[0].i === m[2].split(" ").length) { var teste9 = ordinate(k).reduce(function (n, p) { return n + (p.q >= 0 && /^(?:pizza|calzone|burger|panino|piadina|insalatona)$/.test(p.cat) ? p.n : 0); }, 0) + (s0.match(/ \| (?:e )?(?:anche (?:per )?(?:lui|lei|me|noi)|(?:per )?(?:lui|lei) uguale)(?= )/g) || []).length, P9 = { 2: "due", 3: "tre", 4: "quattro", 5: "cinque", 6: "sei", 7: "sette", 8: "otto" }[teste9]; if (P9) { pz[k] = "e " + P9 + " " + m[2]; scelte9.push({ di: qui[0].nomi, t: "una a testa: " + teste9 + ", giusto?" }); fatto = true; continue; } }
      // «…spinaci e ricotta | la ricotta non la teniamo | allora spinaci e basta»
      if (qui.length === 1 && (m = /^(?:(?:allora|ok|va bene|si|solo|no|e|fai|facciamo) )*(?:la |una |un |il |solo )?(.+?) (?:e basta(?: cosi)?|soltanto|normale allora|e stop)(?: (?:grazie|allora|va bene))*$/.exec(x)) && qui[0].f - qui[0].i === m[1].split(" ").length) { o = ordinate(k).filter(function (p) { return p.q >= 0 && stessa(p, qui[0]); }); if (o.length === 1 && o[0].n === 1) { pz[k] = "ok"; fatto = true; continue; } }
      // «sei margherite, due senza mozzarella e una tagliata | … | sì, tre normali, due senza mozzarella e una tagliata»: le ridice divise, e il conto torna
      if (k && NUM[x.replace(/^(?:(?:si|ok|allora|quindi|esatto|giusto|perfetto|e) )+/, "").split(" ")[0]] >= 1 && /(?:^| )(?:normal|classic)[a-z]*$/.test(x) && !qui.length && k + 1 < pz.length && NUM[(pz[k + 1].replace(/^e /, "").split(" ")[0])] >= 1 && /^(?:e )?\S+ (?:senza|con|ben|baby|alta|tagliat|doppi)/.test(pz[k + 1]) && !vociIn(pz[k + 1].split(" ")).some(function (v) { return NUM[pz[k + 1].split(" ")[v.i - 1]] != null; })) { x = pz[k] = x + " " + pz[k + 1]; pz[k + 1] = "ok"; fatto = true; }
      if (k && (y = x.replace(/^(?:(?:si|ok|allora|quindi|esatto|giusto|perfetto|e) )+/, "").split(" ")) && NUM[y[0]] >= 1 && /^(?:normal|classic|senza$|con$|ben$|baby$|alta$|tagliat|doppi)/.test(y[1] || "") && !vociIn(y).some(function (v) { return NUM[y[v.i - 1]] != null; })) {
        var tot7 = 0, modi7 = [], ok7 = true; y.forEach(function (q, h7) { if (NUM[q] != null && NUM[q] >= 1 && /^(?:normal|classic|senza$|con$|ben$|baby$|alta$|tagliat|doppi)/.test(y[h7 + 1] || "")) { tot7 += NUM[q]; modi7.push(/^(?:senza|con|ben|doppi)/.test(y[h7 + 1]) ? y[h7 + 1] + " " + (y[h7 + 2] || "") : y[h7 + 1].slice(0, 6)); } });
        o = ordinate(k).filter(function (p) { return p.n === tot7 && tot7 >= 2; }).pop(); if (o && modi7.length >= 2) { var detto7 = pz[o.k].split(" ").slice(o.f).join(" ") + " " + pz.slice(o.k + 1, k).join(" "); modi7.forEach(function (q) { if (!/^(?:normal|classi)/.test(q) && detto7.indexOf(q) < 0) ok7 = false; }); if (ok7) { pz[k] = "ok"; fatto = true; continue; } }
      }
      // «una margherita sola» quando c'è già
      if (qui.length === 1 && (m = /^(?:(?:ok|allora|quindi|e|si|no) )*(un|una|uno) (.+?) sol[ao](?: (?:grazie|va bene|allora))*$/.exec(x)) && qui[0].f - qui[0].i === m[2].split(" ").length) { o = ordinate(k).filter(function (p) { return p.q >= 0 && stessa(p, qui[0]); }); if (o.length === 1) { if (o[0].n !== 1) numera(o[0], m[1]); pz[k] = "ok"; fatto = true; continue; } }
    }
    // «due menù, uno col Dodi e uno col Chicken, patatine e due coche»
    var s9 = " " + pz.join(" | ") + " ", s8 = s9.replace(/ due menu ((?:completi |combo |grandi )?)(?:\| )?(?:di cui )?un[oa]? (?:con |col |in |di |e )?(?:il |un )?((?:(?!\|)\S+ ){1,2}?)(?:e |\| (?:e )?)(?:l' ?altr[oa] |un[oa]? )(?:con |col |di |e )?(?:il |un )?((?:(?!\|)\S+ ){1,2}?)(?=\||con |patat|e |due |in )/g, function (m, c, a, b, pos, tt) {
      var A = a.trim().split(" "), B = b.trim().split(" "), va = vociIn(A), vb = vociIn(B); if (va.length !== 1 || vb.length !== 1 || va[0].cat !== "burger" || vb[0].cat !== "burger" || va[0].f !== A.length || vb[0].f !== B.length) return m;
      return " un menu " + a + "e un menu " + b; });
    if (s8 !== s9) { s8 = s8.replace(/( un menu (?:(?!\|)\S+ ){1,2}?e un menu (?:(?!\|)\S+ ){1,2}?)(?:\| )?(?:con (?:le )?)?patatine( fritte)?(?= )/, "$1e due patatine$2"); return s8.trim().split(" ").filter(Boolean); }
    return fatto ? pz.join(" | ").split(" ").filter(Boolean) : t;
  }
  // «QUESTO O QUELLO?». La domanda della ragazza con le due strade dentro non ordina niente: conta la risposta, e va messa sulla cosa di cui si parlava («un'acqua… | naturale o frizzante? | naturale»,
  // «bianca o rossa? | rossa», «coca normale o zero? | zero», «che insalatona, nordica, imperiale o betty? | la nordica»). Ventiquattro telefonate scritte a mano il 30/12/2026: sei venivano sbagliate, zitte
  var FRITTI9 = "(?:patatine(?: fritte)?|patate(?: fritte)?|nuggets|anelli(?: di cipolla)?|crocchette(?: di patate)?|mozzarelline(?: fritte)?|olive ascolane|ascolane|alette(?: di pollo)?)", MARCHE9 = "(?:moretti|ichnusa|bud|heineken|corona|menabrea|peroni|nastro azzurro|becks|ceres)", INS9 = "(?:nordica|imperiale|betty)";
  var RISP9 = "(?:(?:si|no|ok|e|allora|beh|boh|mah|facciamo|metti|dai|direi|anzi|la|le|lo|il|i|una|un|un'|quella|quelle|quello|solo|sempre|grazie|per favore|va bene|tutt[ei]|e due) )*", CODA9 = "(?: (?:grazie|va bene|per favore|si|ok|dai|allora|quella|quelle|perfetto|e basta|tutt[ei](?: e due)?))*$";
  var ALTRI9 = "(?:squacquerone|squaquerone|cotechino|zampone|salame dolce|peperoncini|uova strapazzate|ricotta|burrata|brie|bresaola|n'?duja|ananas|mascarpone|taleggio|asiago|gamber[io]|gamberetti|cozze|vongole|mais|piselli|ceci|fagioli|broccoli|asparagi|zucca|rosmarino|pecorino|caciocavallo|provolone|emmental|feta|tofu|kebab|miele|tartufo|pesto|lardo|guanciale|porchetta|coppa|culatello|bottarga|alici fresche|pollo|patate|patate al forno|scarola|cavolo|sedano|cetrioli|avocado|mandorle|pinoli|nocciole)";
  // «Una margherita con la burrata | la burrata non ce l'abbiamo, stracciata di bufala | va bene la stracciata», «…con gli asparagi | non ce li ho | allora funghi», «| non abbiamo il brie | fa niente»:
  // quello che manca si toglie dalla pizza, e la risposta dice che cosa ci va al suo posto. La pizza resta quella di prima (30/12/2026)
  function cosaManca(t) {
    var s0 = " " + t.join(" ") + " "; if (!/ (?:non|no|finit[aoei]|senza|niente|manca|mancano) /.test(s0) || s0.indexOf("|") < 0) return t;
    var pz = s0.split("|").map(function (x) { return x.trim(); }), k, m, j, r, fatto = false;
    // «una crudo e squacquerone, avete lo squacquerone? | no, lo stracchino | va bene»: al suo posto quello che dice lei (30/12/2026)
    for (k = 0; k + 1 < pz.length; k++) {
      m = new RegExp("(?:^| )(?:ma |ce )?(?:avete|hai|tenete|c' e'?|ce l' avete|ce l' hai)(?: anche)? (?:(?:il|lo|la|l'|i|le|gli) )?(" + ALTRI9 + ")$").exec(pz[k]);
      // «una crudo e toni | avete lo toni | no | lo stracchino | va bene»: quello che chiede si è sentito male, ma è la stessa parola tutte e due le volte e al suo posto lei dà un ingrediente
      if (!m && (m = /(?:^| )(?:avete|hai|tenete|ce l' avete|ce l' hai) (?:il|lo|la|l'|i|le|gli) (\S{3,}(?: \S{3,})?)$/.exec(pz[k])) && !(new RegExp("(?:^| )(?:e|con|al|alla) (?:(?:il|lo|la|l'|i|le|gli) )?" + m[1].replace(/[^a-z' ]/g, "") + "$").test((pz[k].slice(0, m.index).trim() || pz[k - 1] || "")) && /^(?:(?:no|guarda|eh|purtroppo|mi dispiace) ?)+/.test(pz[k + 1]))) m = null;
      if (!m) continue; if (/^(?:(?:no|guarda|eh|purtroppo|mi dispiace) ?)+$/.test(pz[k + 1]) && pz[k + 2]) { pz[k + 2] = pz[k + 1] + " " + pz[k + 2]; pz.splice(k + 1, 1); }
      var al9 = /^(?:(?:no|guarda|eh|purtroppo|mi dispiace|quello|quella) )+(?:(?:solo|abbiamo|ho|c' e'?|pero|ma|se vuoi|al suo posto) )*(?:(?:il|lo|la|l'|i|le|gli) )?(.+)$/.exec(pz[k + 1]), pr9 = pz[k].slice(0, m.index).trim(), dov9 = k; if (!pr9 && k) { dov9 = k - 1; pr9 = pz[k - 1]; }
      if (!al9 || !new RegExp("(?:^| )" + m[1] + "(?: |$)").test(pr9) || !vociIn(pr9.split(" ")).length || !trova(al9[1].split(" "), 0).some(function (z) { return z.len === al9[1].split(" ").length && (z.ing || z.v && (z.v.ing || z.v.soloIng)); })) continue;
      pz[dov9] = (" " + pr9 + " ").replace(" " + m[1] + " ", " " + al9[1] + " ").trim(); if (dov9 !== k) pz[k] = "ok"; pz[k + 1] = "ok"; fatto = true;
      // «va bene, crudo e stracchino. L'altra…»: la ridice
      var ul9 = vociIn(pz[dov9].split(" ")).pop(), ri9 = /^((?:(?:va bene|ok|si|allora|perfetto|benissimo|certo|dai|quindi) )*)(.*)$/.exec(pz[k + 2] || ""), tale9 = ul9 && pz[dov9].split(" ").slice(ul9.i).join(" ").replace(/^(?:piadina|pizza|insalatona|panino) /, ""); if (ri9) ri9[2] = ri9[2].replace(/^(?:piadina|pizza|insalatona|panino) /, "");
      if (ri9 && tale9 && (ri9[2] + " ").indexOf(tale9 + " ") === 0) pz[k + 2] = ("ok " + ri9[2].slice(tale9.length)).replace(/ +/g, " ").trim(); else if (ri9 && new RegExp("^(?:(?:il|lo|la|l'|i|le|gli) )?" + al9[1] + "$").test(ri9[2])) pz[k + 2] = "ok";
    }
    var SCUSE = "(?:(?:no|guarda|guardi|eh|ah|mi|dispiace|purtroppo|pero|scusa|scusi|ma|oggi|stasera) )*", ART = "(?:il|la|lo|l'|i|le|gli)";
    var MANCA1 = new RegExp("^" + SCUSE + ART + " ?((?:(?!non |e' |sono |l' |le |li |no$)\\S+ ?){1,3}?) ?(?:non (?:ce )?(?:l'|la|lo|le|li|ne|c'|ci) ?(?:ho|abbiamo|e'?|sono)(?: piu)?|(?:e'?|sono) finit[aoei]|(?:l'|le|li) ?(?:ho|abbiamo) finit[aoei]|manca|mancano)(?: (?:pero |ma )?(?:(?:ho|abbiamo|c' e|se vuoi|se vuole|posso mettere|ti metto|le metto|al suo posto|solo) )*(.+))?$");
    var MANCA2 = new RegExp("^" + SCUSE + "(?:non (?:ce )?(?:(?:l'|la|lo|le|li|ne) ?)?(?:abbiamo|ho|teniamo|usiamo|c' e|ci sono)|siamo senza|(?:e'?|ho|abbiamo) finito)(?: piu)? (?:" + ART + " ?)?((?:\\S+ ?){1,3}?)$");
    var MANCA3 = new RegExp("^" + SCUSE + "non (?:ce )?(?:l'|la|lo|le|li|ne|c'|ci) ?(?:ho|abbiamo|e'?|sono)(?: piu)?$");
    function pulita(x) { return (x || "").replace(/[^a-z' ]/g, "").trim(); }
    function dopo(q) { for (q++; q < pz.length; q++) if (pz[q] && !/^(?:(?:ok|eh|ah|mah|boh|beh) ?)+$/.test(pz[q])) return q; return -1; }
    for (k = 1; k < pz.length; k++) {
      var no5 = new RegExp("^(?:(?:no|eh|guarda|purtroppo|mi dispiace) )*(?:(?:il|la|lo|i|gli|le) )?(" + ALTRI9 + ") (?:no|niente|purtroppo no|non c' e|oggi no)(?: (?:pero |ma )?(?:(?:il|la|lo|i|gli|le) )?(.+) si)?$").exec(pz[k]); if (!no5 || !no5[2]) continue;
      for (j = k - 1; j >= 0 && j >= k - 3; j--) { var re5 = new RegExp(" (?:(?:e|con|piu) (?:(?:il|la|lo|i|gli|le) )?)?" + no5[1] + "(?= )"); if (re5.test(" " + pz[j] + " ") && vociIn(pz[j].split(" ")).length) { pz[j] = (" " + pz[j] + " ").replace(re5, "").trim(); pz[k] = "ok"; fatto = true; if (pz[k + 1] && /^(?:(?:ok|va bene|si|allora) )*(?:solo |soltanto )?(?:(?:con )?(?:il|la|lo|i|gli|le) )?(\S+)(?: (?:allora|va bene|ok|grazie))*$/.test(pz[k + 1]) && (" " + pz[j] + " ").indexOf(" " + pz[k + 1].replace(/^(?:(?:ok|va bene|si|allora|solo|soltanto|con|il|la|lo|i|gli|le) )+/, "").replace(/(?: (?:allora|va bene|ok|grazie))+$/, "") + " ") >= 0) pz[k + 1] = "ok"; break; } }
    }
    for (k = 1; k + 2 < pz.length; k++) {
      if (!/(?:^| )non (?:ce )?(?:l'|la|lo|le|li) ?(?:ho|abbiamo)$/.test(pz[k])) continue; var of5 = /^(?:(?:pero|ma|se vuoi|c' e|abbiamo|ho|lo|la|il) )*(\S+(?: \S+){0,2}?) (?:va bene|ti va|le va|ok|va bene lo stesso|al suo posto)$/.exec(pz[k + 1]); if (!of5 || soloIngredienti(of5[1].split(" ")) < 1 || !/^(?:(?:si|ok|va bene|perfetto|certo|benissimo) ?)+$/.test(pz[k + 2])) continue;
      var ign5 = null; for (j = k - 1; j >= 0 && j >= k - 4 && !ign5; j--) { var w6 = pz[j].split(" "); w6.forEach(function (y, q9) { if (!ign5 && y.length >= 6 && !parolaComune(y) && !trova(w6, q9).length && NUM[y] == null && !RIEMPI[y] && !NOMI[y] && (q9 ? /^(?:e|con|di|la|lo|il)$/.test(w6[q9 - 1]) || trova(w6, q9 - 1).length : /(?:crudo|cotto|speck|zola|fontina|con|e)$/.test(pz[j - 1] || ""))) ign5 = { j: j, q: q9 }; }); }
      if (!ign5) continue; var w7 = pz[ign5.j].split(" "); w7[ign5.q] = of5[1]; pz[ign5.j] = w7.join(" "); if (!ign5.q && ign5.j && !/^(?:e|con) /.test(pz[ign5.j]) && !/ (?:e|con)$/.test(pz[ign5.j - 1])) { pz[ign5.j - 1] += " e " + pz[ign5.j]; pz[ign5.j] = "ok"; } pz[k] = pz[k + 1] = pz[k + 2] = "ok"; fatto = true;
    }
    for (k = 1; k < pz.length; k++) {
      var x = pz[k], cosa = "", offre = ""; if (vociIn(x.split(" ")).some(function (z) { return NUM[x.split(" ")[z.i - 1]] != null; })) continue;
      if ((m = MANCA3.exec(x))) {      // «non ce li ho»: l'ultima cosa messa sopra con «con», se da noi non c'è
        for (j = k - 1; j >= 0 && j >= k - 2 && !cosa; j--) { var w3 = new RegExp(" (?:con|e|sopra) (?:" + ART + " ?)?(" + ALTRI9 + ")$").exec(" " + pz[j]); if (w3) cosa = w3[1]; }
      } else if ((m = MANCA1.exec(x))) { cosa = pulita(m[1]); offre = (m[2] || "").trim(); } else if ((m = MANCA2.exec(x))) cosa = pulita(m[1]);
      if (!cosa || cosa.length < 3 || trova(cosa.split(" "), 0).some(function (z) { return z.len === cosa.split(" ").length && z.v && !z.v.ing && !z.v.soloIng; })) continue;
      var re = new RegExp(" (?:(?:con|e|al|alla|allo|ai|agli|alle|sopra|anche) )+(?:" + ART + " ?)?" + cosa + "(?= )"); for (j = k - 1; j >= 0 && j >= k - 4 && !re.test(" " + pz[j] + " "); j--) { }
      // «una pizza con crudo | burrata e pomodorini | la burrata non ce l'abbiamo»: l'elenco spezzato da una pausa è della pizza di prima
      if (j < 0 || j < k - 4) for (var j5 = k - 1; j5 > 0 && j5 >= k - 3; j5--) { var w4 = pz[j5].replace(/(?: (?:si puo fare|si puo|fare|e possibile|la fate|la fai|ce l' avete|ce l' hai))+$/, "").split(" "); if ((pz[j5] + " ").indexOf(cosa + " ") === 0 && soloIngredienti(w4) >= 0 && vociIn(pz[j5 - 1].split(" ")).length && !vociIn(w4).some(function (z) { return NUM[w4[z.i - 1]] != null; })) { pz[j5 - 1] += (/ (?:con|e)$/.test(pz[j5 - 1]) ? " " : " e ") + w4.join(" "); pz[j5] = "ok"; if (pz[j5 + 1] === "fare") pz[j5 + 1] = "ok"; break; } }
      // «una pizza con crudo, burrata e pomodorini»: in mezzo all'elenco, senza «con» davanti
      if (j < 0 || j < k - 4) { re = new RegExp(" " + cosa + "(?= )"); for (j = k - 1; j >= 0 && j >= k - 4; j--) { var w5 = pz[j].split(" "), q5 = (" " + pz[j] + " ").search(re); if (q5 > 0 && / (?:con|e) /.test(" " + pz[j].slice(0, q5) + " ") && vociIn(w5).length) break; } }
      if (j < 0 || j < k - 4 || !vociIn(pz[j].split(" ")).length) continue;
      var prima = (" " + pz[j] + " ").replace(re, "").replace(/ (?:con sopra|sopra|con)(?= $)/, "").trim(); if (!vociIn(prima.split(" ")).length) continue;
      if (!offre && k + 1 < pz.length) { var of9 = /^(?:(?:pero|ma|se vuoi|se vuole|solo|al suo posto|guarda) )*(?:c' e'?|ci sono|abbiamo|ho|posso metterti|posso mettere|ti metto|le metto|possiamo mettere) (.+)$/.exec(pz[k + 1]); if (of9 && of9[1].split(" ").length <= 5 && soloIngredienti(of9[1].split(" ")) >= 1) { offre = of9[1]; pz[k + 1] = "ok"; } }
      var era5 = pz[j], posto5 = offre.replace(/(?: (?:va bene|ok|ti va|le va|vi va|lo stesso|uguale|al suo posto|invece|se vuoi|se vuole))+$/, ""); offre = posto5;
      pz[j] = prima; for (r = j + 1; r <= k; r++) if (r === k || (" " + pz[r] + " ").indexOf(" " + cosa + " ") >= 0 && !vociIn(pz[r].split(" ")).length) pz[r] = "ok"; fatto = true;
      r = dopo(k); if (r < 0) continue;
      // «il brie non ce l'ho | speck e stracchino? | no | allora speck e zola»: quello che offre lei, e lui dice di no
      var no6 = dopo(r); if (no6 >= 0 && vociIn(pz[r].split(" ")).length && !pz[r].split(" ").some(function (z) { return NUM[z] != null; }) && !/^(?:allora|ok|va bene|no|si) /.test(pz[r]) && /^no(?: |$)/.test(pz[no6])) { pz[r] = "ok"; pz[no6] = pz[no6].replace(/^(?:no ?)+/, "").trim() || "ok"; r = pz[no6] === "ok" ? dopo(no6) : no6; if (r < 0) continue; }
      var y = pz[r], ny = y.replace(/^(?:(?:va bene|ok|allora|ah|si|no|perfetto|benissimo|facciamo|metti|mettici|mettiamo|fai|beh|dai|peccato|quindi|magari|cambiamo|solo|soltanto) )+/, ""), nw = ny.split(" ");
      if (/^(?:(?:va bene|ok|allora|fa|ah|si|no|dai|beh|facciamo|la faccia|fai|togli|toglila|lascia|falla) ?)*(?:niente|senza|lo stesso|normale|cosi|non importa|pazienza|stare|perdere|uguale)(?: (?:va bene|allora|grazie|cosi|ok|quella|quello|niente|normale))*$/.test(y)) { pz[r] = "ok"; continue; }
      if (offre && trova(offre.split(" "), 0).some(function (z) { return z.ing || z.v && (z.v.ing || z.v.soloIng); }) && (/^(?:(?:va bene|ok|si|perfetto|benissimo|certo|allora|quella|quello|anche) ?)+$/.test(y) || (" " + offre + " ").indexOf(" " + ny.replace(new RegExp("^(?:con )?(?:" + ART + " )?"), "") + " ") >= 0)) {
        // al posto di quello che manca, dov'era: «crudo, squacquerone e rucola… | lo squacquerone non ce l'ho, stracchino va bene? | sì» = crudo, stracchino e rucola
        if ((" " + era5 + " ").indexOf(" " + cosa + " ") >= 0) { pz[j] = (" " + era5 + " ").replace(" " + cosa + " ", " " + offre + " ").trim(); pz[r] = "ok"; } else pz[r] = "con " + offre; continue; }
      // «allora speck e zola»: ridice la pizza com'è adesso
      prima = prima.replace(/(?: (?:e|con|piu|si puo fare|si puo|e' possibile|e possibile|la fate|la fai|me la fai|ce l' avete|ce l' hai|riesci|si puo avere))+$/, "");
      var ultima9 = vociIn(prima.split(" ")).pop(), ridice = vociIn(nw)[0]; if (ultima9 && ridice && ridice.i === 0 && ridice.nomi[0] === ultima9.nomi[0] && ultima9.f === prima.split(" ").length) { pz[j] = prima + (nw.length > ridice.f ? " " + nw.slice(ridice.f).join(" ") : ""); pz[r] = "ok"; continue; }
      // «allora funghi», «allora con i funghi»: al suo posto
      var nn = ny.replace(new RegExp("^(?:con )?(?:" + ART + " )?"), "").split(" "), q = 0, soli = nn[0] !== ""; while (q < nn.length && soli) { if (/^(?:e|con|di)$/.test(nn[q]) || new RegExp("^" + ART + "$").test(nn[q])) { q++; continue; } var tt = trova(nn, q).filter(function (z) { return z.ing || z.v && (z.v.ing || z.v.soloIng); }).sort(function (a, b) { return b.len - a.len; })[0]; if (!tt) soli = false; else q += tt.len; }
      if (soli) pz[r] = (" " + prima.replace(/ patate(?= |$)/, " patatine") + " ").indexOf(" " + nn.join(" ") + " ") >= 0 ? "ok" : "con " + nn.join(" ");
    }
    return fatto ? pz.join(" | ").split(" ").filter(Boolean) : t;
  }
  var giorni9 = [];      // «il trentuno», «ultimo dell'anno»: detti in tutta la telefonata, anche in una domanda
  function sceltaTraDue(t) {
    scelte9 = []; var s0 = " " + t.join(" ") + " ";
    // «volevo cambiare l'ordine di prima | al posto della capricciosa una diavola»: prima non si era detto nessun prodotto, la capricciosa sta nell'ordine già fatto. Si scrive la diavola e si avvisa
    if (/ (?:al posto|invece) d/.test(s0)) { var m9 = / (?:al posto|invece) (?:di|del|della|dello|dell'|dei|delle|degli) (?:(?:una|un|la|il|quella|quello) )?(\S+(?: \S+){0,2}?) (?:\| )?(?:(?:fammi|fai|mi fai|metti|mettimi|facciamo|vorrei|volevo|voglio|prendo|mi metti|ok) )*(?=(?:un|una|uno|due|tre) (\S+(?: \S+){0,2}))/.exec(s0);
      if (m9 && !vociIn(s0.slice(0, m9.index).replace(/ (?:bianc\S+|ross[aeio]|dodi(?= (?:buon|salve|ciao|dimmi|pronto|\|)))(?= )/g, "").trim().split(" ")).length) { var x9 = vociIn(m9[1].split(" "))[0], y9 = vociIn(m9[2].split(" "))[0]; if (x9 && y9 && x9.i === 0 && x9.f === m9[1].split(" ").length && x9.cat === y9.cat) {
        s0 = s0.slice(0, m9.index) + " " + s0.slice(m9.index + m9[0].length); s0 = s0.replace(new RegExp(" (?:al posto|invece) (?:di|del|della|dello|dell'|dei|delle|degli) " + m9[1].replace(/[^a-z' ]/g, "") + "(?= )", "g"), ""); t = s0.trim().split(" "); scelte9.push({ di: y9.nomi, t: "al posto di " + x9.nomi[0] + ", nell'ordine di prima" }); } } }
    if (/ mezza /.test(s0)) { s0 = s0.replace(/ (un|una|uno|pizza|la|fare|fai|fa|\|) mezza ((?:(?!mezza |\||per |alle )\S+ ){1,4})e (?:una )?mezza (?=\S)/g, " $1 meta $2e meta "); t = s0.trim().split(" "); } if (!/ (?:o|oppure|avete|ci sono|c' e|altro|glutine|lattosio|(?:delle|di quelle|di) (?:due|tre|quattro)|com' e|cosa c' e|che c' e|cosa ha|ingredienti|cosa mettete|come (?:e|la fate)|cos' ?ha|non (?:ci|c'|ce|li|ha)|meta|farcit[oi]|classic[oi]) /.test(s0) && !new RegExp(" (?:abbiamo|ho|ci sono) (?:\\S+ ){0,4}?" + MARCHE9 + " e " + MARCHE9 + " ").test(s0)) return t;
    var pz = t.join(" ").split("|").map(function (x) { return x.trim(); }), k, m, y, r, j;
    function dopo(k) { for (var q = k + 1; q < pz.length; q++) if (pz[q] && !/^(?:(?:ok|eh|ah|allora|mah|boh|beh) ?)+$/.test(pz[q])) return q; return -1; }
    function ultima(k, re) { for (var q = k; q >= 0; q--) if (re.test(" " + pz[q] + " ")) return q; return -1; }
    function risponde(q, re) { return q >= 0 ? new RegExp("^" + RISP9 + "(?:" + re + ")" + CODA9).exec(pz[q]) : null; }
    var unaEuna = "una e una|uno e uno|una e un' altra|una per tipo|una per sorta|una di ognuna|uno di ognuno|una a testa|meta e meta|entrambe|tutte e due";
    for (k = 1; k < pz.length; k++) {
      var x = pz[k]; if (!x) continue;
      // «calzone normale o farcito? | farcito»: è quello già detto, non un altro
      if ((m = /^(?:(?:e|ma|allora|ok|si|il|lo|un) )*calzone (?:(?:lo |la )?(?:vuole|vuoi|volete|facciamo|fai|faccio) )?(?:normale|classico|farcito) (?:o|oppure|a|e|ho|od) (?:quello )?(?:farcito|normale|classico)$/.exec(x)) && (j = ultima(k - 1, / calzone /)) >= 0) {
        r = dopo(k); if ((y = risponde(r, "(?:un )?(?:calzone )?(farcito|normale|classico)"))) { if (/farcito/.test(y[0]) && !/ calzone farcito /.test(" " + pz[j] + " ")) pz[j] = (" " + pz[j] + " ").replace(/ calzone (?!farcito)/, " calzone farcito ").trim(); pz[k] = pz[r] = "ok"; continue; }
      }
      // «cosa avete? | moretti, ichnusa, bud»: è l'elenco di quello che c'è
      if (/(?:^| )(?:cosa|che|quali|quante|che birre|che burger|che gusti|che bibite) (?:avete|ci sono|c' e|hai|tenete|fate)$/.test(x) || /^(?:avete|ci sono|che c' e)$/.test(x)) {
        r = dopo(k); if (r >= 0 && !pz[r].split(" ").some(function (w) { return NUM[w] != null; }) && !/(?:^| )(?:allora|vorrei|volevo|prendo|facciamo|mi fai|dammi)(?: |$)/.test(pz[r])) {
          var w9 = pz[r].split(" "), cose = 0; for (j = 0; j < w9.length; j++) if (trova(w9, j).some(function (z) { return z.v && !z.v.soloIng; })) cose++; if (cose >= 2) { pz[r] = "ok"; pz[k] = "ok"; continue; }
        }
      }
      // «la boscaiola com'è? | è bianca con porcini e salsiccia»: spiega, non ordina
      if (/(?:^| )(?:com' e|come e|com' e fatta|come la fate|cosa c' e|che c' e|cosa ci mettete|cosa mettete|cosa ha|che ingredienti|con cosa|cosa ci va)(?: (?:sopra|dentro|sulla|nella|fatta|di|su|la|il) ?.*)?$/.test(pz[k - 1]) && !x.split(" ").some(function (w, q) { return NUM[w] != null && !/^(?:un po)/.test(x.split(" ").slice(q).join(" ")); }) && !/(?:^| )(?:allora|vorrei|prendo|facciamo|mi fai|dammi)(?: |$)/.test(x) && pz.slice(k + 1, k + 4).some(function (y) { var w = y.split(" "); return vociIn(w).some(function (z) { return NUM[w[z.i - 1]] != null; }); }) && !pz.slice(k + 1, k + 4).some(function (y) { return /(?:^| )(?:la prendo|lo prendo|prendo quell[ao]|quell[ae] li|ne prendo|va bene quell[ao]|quell[ao])(?: |$)/.test(y); })) { pz[k] = "ok"; if (!pz[k - 1].split(" ").some(function (w) { return NUM[w] != null; })) pz[k - 1] = "ok"; continue; }
      // «una pizza mezza margherita e mezza diavola | metà e metà solo nel mezzo metro | allora una margherita e una diavola»
      if (/(?:^| )(?:non (?:le |la |si |ne |ce )?(?:l' ?)?(?:facciamo|fa|fanno|possiamo|abbiamo)|solo (?:nel|nei|sul|sui|sulla|col|il|al)|si fa solo)(?: |$)/.test(x) && /(?:^| )(?:meta|mezza|mezzo metro|mezzi metri)(?: |$)/.test(x) && !/(?:^| )(?:allora|vorrei) /.test(x) && (j = ultima(k - 1, / (?:meta|mezza) \S+(?: \S+){0,3} e (?:meta|mezza) /)) >= 0 && !/ metr[io] /.test(" " + pz[j] + " ")) {
        r = dopo(k); if (r >= 0 && / (?:un|una|due|tre) /.test(" " + pz[r] + " ")) { pz[j] = (" " + pz[j] + " ").replace(/ (?:un|una|uno) (?:pizza )?(?:meta|mezza) .*$/, " ok").trim(); pz[k] = "ok"; continue; }
      }
      // «due calzoni e un calzone farcito | due classici e un farcito»: li ridice in corto
      if (/^(?:(?:ok|si|allora|e|quindi) )*(?:(?:un|uno|due|tre|quattro) (?:classic[oi]|normal[ei]|farcit[oi])(?: e | |$)){1,2}$/.test(x) && / calzon[ei] /.test(" " + pz[k - 1] + " ") && x.split(" ").filter(function (w) { return NUM[w] >= 2; }).every(function (w) { return (" " + pz[k - 1] + " ").indexOf(" " + w + " calzoni ") >= 0; }) && (!/farcit/.test(x) || /farcit/.test(pz[k - 1]))) { pz[k] = "ok"; continue; }
      // «due margherite | una senza mozzarella | delle due? | no, un'altra, una margherita senza mozzarella»: la parte di prima non vale, quella giusta la ridice
      if (/^(?:(?:una|quindi|ma|allora|sempre) )*(?:delle|di quelle|di) (?:due|tre|quattro|cinque)(?: (?:margherite|pizze|normali))?$/.test(x) && k > 0) {
        r = dopo(k); if (r >= 0 && /^no(?: |$)/.test(pz[r]) && / (?:un' ?altra|altra|in piu|a parte|oltre) /.test(" " + pz[r] + " ")) { if (/^(?:(?:ok|si|e|poi) )*(?:una|un|uno|due) (?:con|senza|ben|baby|alta|bianca|tagliata)/.test(pz[k - 1]) && trova(pz[r].split(" "), pz[r].split(" ").length - 1).length + 1 && pz[r].split(" ").some(function (w, q) { return trova(pz[r].split(" "), q).some(function (z) { return z.v && !z.v.soloIng; }); })) { pz[k - 1] = "ok"; } pz[k] = "ok"; pz[r] = pz[r].replace(/^no /, "").replace(/^(un' ?altra) una /, "$1 "); continue; }
        if (r >= 0 && /^(?:si|esatto|certo)(?: |$)/.test(pz[r])) { pz[k] = "ok"; continue; }
      }
      // «una napoli senza capperi | non ci sono i capperi | ah ok, normale allora»: già non c'erano
      if ((m = /^(?:(?:ah|ma|no|guarda|eh|pero) )*non (?:ci sono|c' e|ce li ha|ce l' ha|li ha|ha|ci vanno|ci va) (?:gia )?(?:i |gli |le |la |il |lo |l' ?)?(\S+)(?: (?:nella|nel|sulla|sul|gia|di suo)(?: \S+)?)?$/.exec(x) || /^(?:(?:ah|ma|no|guarda|eh|pero) )*(?:i|gli|le|la|il|lo|l') ?(\S+) non (?:ci sono|c' e|ce li ha|ce l' ha|ce la ha|li ha|ci vanno|ci va)(?: (?:di suo|gia|sopra|nella \S+|sulla \S+|dentro))?$/.exec(x)) && (j = ultima(k - 1, new RegExp(" senza (?:i |gli |le |la |il |lo |l' ?)?" + m[1].replace(/[^a-z']/g, "") + " "))) >= 0) {
        var suo5 = vociIn(pz[j].split(" ")).pop(); if (suo5 && nellaRicetta(suo5.nomi[0], [m[1].replace(/[^a-z']/g, "")])) { pz[k] = "ok"; continue; }      // (nella ricetta invece c'è: il «senza» resta)
        pz[j] = (" " + pz[j] + " ").replace(new RegExp(" senza (?:i |gli |le |la |il |lo |l' ?)?" + m[1].replace(/[^a-z']/g, "") + " "), " ").trim(); pz[k] = "ok"; r = dopo(k); if (r >= 0 && /^(?:(?:ah|ok|si|va|bene|allora|beh|e) )*(?:(?:un|una|due|la|le) \S+(?: \S+)? )?normal[ei](?: (?:allora|ok|va bene))*$/.test(pz[r]) && vociIn(pz[r].split(" ")).every(function (z) { return vociIn(pz[j].split(" ")).some(function (y) { return y.nomi[0] === z.nomi[0]; }); })) pz[r] = "ok"; continue;
      }
      // «…e una pugliese | aspetta, la pugliese cos'ha? | cipolla e pecorino | ah no, allora una napoli»: la napoli al posto della pugliese
      if (/(?:^| )(?:cos' ?ha|cosa ha|cosa c' e|che c' e|com' e|come e|che ingredienti ha|cosa ci va|con cosa e)(?: |$)/.test(x) && !x.split(" ").some(function (w) { return NUM[w] != null; })) {
        var chi9 = vociIn(x.split(" ")).filter(function (z) { return z.cat === "pizza"; })[0]; if (chi9) for (r = k + 1; r < pz.length && r <= k + 3; r++) if (/^(?:(?:ah|eh|mah|beh|ok) )*no(?: no)? (?:(?:allora|facciamo|metti|mettimi|meglio|prendo|fammi|fai|mi fai) )+(?:un|una|due|tre) /.test(pz[r])) {
          var par9 = x.split(" ").slice(chi9.i, chi9.f).join(" "); if ((j = ultima(k - 1, new RegExp(" (?:un|una|due|tre) " + par9 + " "))) >= 0) { for (q8 = 0; q8 < k; q8++) pz[q8] = (" " + pz[q8] + " ").replace(new RegExp(" (?:e |poi )?(?:un|una|due|tre) " + par9 + "(?= )", "g"), " ").replace(/  +/g, " ").trim() || "ok"; for (q8 = k; q8 < r; q8++) pz[q8] = "ok"; pz[r] = pz[r].replace(/^(?:(?:ah|eh|mah|beh|ok) )*no(?: no)? /, "").replace(/^(?:(?:allora|facciamo|metti|mettimi|meglio|prendo|fammi|fai|mi fai) )+/, "e "); } break;
        }
      }
      // «una margherita senza glutine | non ce l'abbiamo | allora una margherita normale» · «una margherita senza lattosio, si può fare? | no, mi dispiace | allora una marinara»
      if (x === "glutine non abbiamo") pz[k] = "ok";
      if ((j = ultima(k - 1, / senza (?:glutine|lattosio) /)) >= 0 && k - j <= 3) {
        var che9 = / senza (glutine|lattosio) /.exec(" " + pz[j] + " ")[1], CHIEDE9 = /(?:^| )(?:si puo|si puo fare|si fa|la fate|le fate|fate|avete|c' e|ci sono|ce l' avete|possibile|riuscite|potete|esiste)(?: |$)/;
        var NONCE9 = / non (?:ce )?(?:l' ?|c' ?|la |lo |le |li |ne )?(?:abbiamo|facciamo|teniamo|e|possiamo|ho|riusciamo) /, nega9 = NONCE9.test(" " + x + " ") || new RegExp("^(?:(?:no|eh|ah|purtroppo|guarda) )*(?:senza )?" + che9 + " (?:no|non)(?: |$)").test(x) || /^(?:(?:no|eh|ah|ma|guarda) )*(?:mi dispiace|purtroppo no|purtroppo|no)$/.test(x) && (CHIEDE9.test(pz[j]) || CHIEDE9.test(pz[j + 1] || ""));
        if (nega9 && !vociIn(x.split(" ")).length) {
          for (r = k; r < pz.length && (r === k || /^(?:(?:ok|eh|ah|allora|mah|boh|beh|no|mi dispiace|dispiace|purtroppo|peccato|capito|va bene) ?)*$/.test(pz[r]) && !/^(?:(?:ok|ah) )*va bene$/.test(pz[r]) || new RegExp("^(?:(?:no|eh|ah|purtroppo|guarda) )*(?:senza )?" + che9 + " (?:no|non)(?: |$)").test(pz[r]) || NONCE9.test(" " + pz[r] + " ") && !vociIn(pz[r].split(" ")).length); r++) pz[r] = "ok";
          if (r >= pz.length) r = -1; var voc9 = vociIn(pz[j].split(" ")), rip9 = r >= 0 ? vociIn(pz[r].split(" ")) : [], chi7 = null;
          if (!voc9.length) continue; var qui9 = pz[j].split(" ").indexOf("senza"); voc9.forEach(function (z) { if (z.i < qui9 || qui9 < 0) chi7 = z; }); chi7 = chi7 || voc9[voc9.length - 1];
          if (r >= 0 && /(?:^| )(?:allora niente|niente grazie|no grazie|lascia(?:mo)? (?:stare|perdere)|non la prendo)(?: |$)/.test(pz[r].replace(/fa niente/g, "")) && voc9.length === 1) { pz[j] = pz[r] = "ok"; continue; }
          var altra9 = rip9.length && !rip9.some(function (z) { return z.nomi[0] === chi7.nomi[0]; }) && /(?:^| )(?:allora|facciamo|metti|prendo|dammi|fammi|mi fai|meglio|vorrei) /.test(pz[r]);
          if (altra9 && /^(?:pizza|calzone)$/.test(rip9[0].cat)) {      // ne prende un'altra: quella che voleva senza glutine se ne va
            var w8 = pz[j].split(" "), d8 = chi7.i; while (d8 > 0 && (NUM[w8[d8 - 1]] != null || /^(?:pizz[ae]|di|la|le|e|vorrei|allora)$/.test(w8[d8 - 1]))) d8--; pz[j] = w8.slice(0, d8).join(" ") || "ok"; for (q8 = j + 1; q8 < k; q8++) if (CHIEDE9.test(pz[q8])) pz[q8] = "ok"; continue;
          }
          pz[j] = (" " + pz[j] + " ").replace(new RegExp(" (?:la base )?senza " + che9 + " "), " ").trim(); if (rip9.length === 1 && rip9[0].nomi[0] === chi7.nomi[0]) pz[r] = "ok";
          scelte9.push({ di: chi7.nomi, t: "aveva chiesto senza " + che9 + ": va bene normale?" }); continue;
        }
      }
      // l'acqua
      if ((m = /^(.*?)(?:^| )(?:(?:la|le|l'|una|un') ?)?(?:natural[ei]|lisc[ei]a?|lisce) (?:o|oppure) (?:(?:una|la|le) )?(?:frizzant[ei]|gass?at[ae])$/.exec(x)) || (m = /^(.*?)(?:^| )(?:(?:la|le|l'|una|un') ?)?(?:frizzant[ei]|gass?at[ae]) (?:o|oppure) (?:(?:una|la|le) )?(?:natural[ei]|lisc[ei]a?|lisce)$/.exec(x))) {
        r = dopo(k); pz[k] = m[1].trim() || "ok"; if (/(?:^| )acqu[ae]$/.test(pz[k]) && !/(?:^| )(?:e|un'|una|due|tre|quattro) ?acqu[ae]$/.test(pz[k])) pz[k] = pz[k].replace(/(?:^| )(?:l'|la|le)? ?acqu[ae]$/, "").trim() || "ok";
        if (risponde(r, unaEuna) && (j = ultima(k, / due (?:bottigli[ae] (?:di |d' ?)?|bottigliette (?:di |d' ?)?)?acqu[ae] /)) >= 0) { for (var q8 = j; q8 <= k; q8++) pz[q8] = (" " + pz[q8] + " ").replace(/ due (?:bottigli[ae] (?:di |d' ?)?|bottigliette (?:di |d' ?)?)?acqu[ae] /, q8 === j ? " una acqua naturale e una acqua frizzante " : " ").trim() || "ok"; pz[r] = "ok"; continue; }
        if ((y = risponde(r, "natural[ei]|lisc[ei]a?|lisce|frizzant[ei]|gass?at[ae]")) && (j = ultima(k, / acqu[ae] /)) >= 0) { var tipo8 = /frizz|gas/.test(y[0]) ? "frizzante" : "naturale"; for (q8 = 0; q8 <= k; q8++) pz[q8] = (" " + pz[q8] + " ").replace(/ (acqu[ae]) (?!(?:natural|frizz|lisc|gas))/g, " $1 " + tipo8 + " ").trim(); pz[r] = "ok"; }
        continue;
      }
      // la coca
      if ((m = /^(.*?)(?:^| )(?:(?:la|le|una|due) )?(?:(?:coca|coche|cola|coca cola) )?(?:normal[ei]|classic[ah]e?|quella normale) (?:o|oppure) (?:(?:la|una|quella) )?(?:coca )?(?:zero|light)$/.exec(x)) || (m = /^(.*?)(?:^| )(?:(?:la|le|una|due) )?(?:(?:coca|coche|cola|coca cola) )?(?:zero|light) (?:o|oppure) (?:(?:la|una|quella) )?(?:coca )?(?:normal[ei]|classic[ah]e?)$/.exec(x))) {
        if (ultima(k - 1, / (?:coca|coche|cola) /) >= 0) {
          r = dopo(k); pz[k] = m[1].trim().replace(/(?:^| )e$/, "") || "ok"; j = ultima(k - 1, / (?:coca|coche|cola) /);
          if (risponde(r, "normal[ei]|classic[ah]e?|coca normale|coca cola|coca")) { pz[r] = "ok"; continue; }
          if (risponde(r, "zero|coca zero|coche zero|light|senza zucchero")) { pz[j] = (" " + pz[j] + " ").replace(/ (coca cola|coca|coche|cola) (?!.* (?:coca|coche|cola) )(?!zero)/, " $1 zero ").trim(); pz[r] = "ok"; continue; }
          if ((risponde(r, unaEuna) || risponde(r, "normale e (?:una )?zero|zero e (?:una )?normale")) && / (?:due) (?:coche|coca|coca cola) /.test(" " + pz[j] + " ")) { pz[j] = (" " + pz[j] + " ").replace(/ due (?:coca cola|coche|coca) /, " una coca e una coca zero ").trim(); pz[r] = "ok"; continue; }
          if (r < 0 || !/(?:normal|zero|classic|light)/.test(pz[r])) scelte9.push({ di: ["COCA COLA"], t: "normale, o zero?" }); continue;
        }
      }
      // bianca o rossa
      if ((m = /^(.*?)(?:^| )(?:(?:la|le|base|la vuoi|la vuole|la fai|la faccio) )*(?:bianc(?:a|he) (?:o|oppure) (?:(?:con|base|la) )*(?:ross[ae]|pomodoro|col pomodoro|normale)|ross[ae] (?:o|oppure) (?:(?:base|la) )*bianc(?:a|he))$/.exec(x))) {
        r = dopo(k); pz[k] = m[1].trim() || "ok"; if ((" " + pz[k - 1] + " ").indexOf(" " + pz[k].replace(/^(?:(?:ok|si|allora|va bene|perfetto) )+/, "") + " ") >= 0) pz[k] = "ok";      // ripete la pizza e chiede com'è la base
        if (risponde(r, "ross[ae]|normal[ei]|(?:con|col) pomodoro|pomodoro|con il pomodoro")) { pz[r] = "ok"; continue; }
        if (risponde(r, "bianc(?:a|he)|senza pomodoro")) { for (j = pz[k] === "ok" ? k - 1 : k; j > 0 && /^(?:(?:ok|si|va bene) ?)*$/.test(pz[j]); j--) { } pz[j] += " senza pomodoro"; pz[r] = "ok"; continue; }
        scelte9.push({ di: "pizza", t: "bianca, o rossa?" }); continue;
      }
      // porzione o pizza
      if (/(?:^| )(?:porzion[ei]|a parte) (?:o|oppure) (?:(?:la|una|sulla|sopra la) )?pizza$|(?:^| )(?:pizza|sulla pizza) (?:o|oppure) (?:(?:la|una|a) )?(?:porzion[ei]|parte)$/.test(x)) {
        r = dopo(k); j = ultima(k - 1, / patatin[ae] /); if (j < 0) continue;
        if (risponde(r, "porzion[ei](?: di patatine)?(?: a parte)?|a parte|porzion[ei] normale")) { pz[k] = pz[r] = "ok"; if (!/porzion/.test(pz[j])) pz[j] = (" " + pz[j] + " ").replace(/ (una|un|due|tre|quattro|delle) (?=patatin[ae] )/, function (m, n) { return " " + n + (n === "una" || n === "un" ? " porzione di " : " porzioni di "); }).trim(); continue; }
        if (risponde(r, "pizz[ae](?: con (?:le )?patatine)?|sulla pizza")) { pz[k] = pz[r] = "ok"; pz[j] = (" " + pz[j] + " ").replace(/ (una|un|due|tre|quattro) (?=patatin[ae] )/, " $1 pizza ").trim(); continue; }
      }
      // «in menù» | «con patatine, o altro?» | «patatine»
      if ((m = new RegExp("^(?:(?:con|e|le|vuoi|vuole|allora) )*(?:le )?" + FRITTI9 + "(?: (?:o|oppure|e))? (?:(?:con|le|gli|i) )*(?:" + FRITTI9 + " (?:o|oppure) )?(?:altro|qualcos' altro|" + FRITTI9 + ")$").exec(x)) && / (?:o|oppure) /.test(" " + x + " ") && ultima(k - 1, / (?:menu|burger|dodi|chicken|classic|veggie) /) >= 0) {
        r = dopo(k); pz[k] = "ok"; if (r >= 0 && new RegExp("^" + RISP9 + FRITTI9 + CODA9).test(pz[r]) && !/(?:^| )(?:una|un|due|tre|con) /.test(pz[r])) { j = ultima(k - 1, / (?:menu|burger|dodi|chicken|classic|veggie) /); pz[j] += " con " + pz[r].replace(new RegExp("^" + RISP9), "").replace(new RegExp(CODA9), ""); pz[r] = "ok"; } continue;
      }
      // l'insalatona
      if (new RegExp("(?:^| )" + INS9 + "(?: " + INS9 + ")* (?:o|oppure) (?:la )?" + INS9 + "$").test(x) && (j = ultima(k - 1, / insalat(?:a|e|ona|one) /)) >= 0) {
        r = dopo(k); pz[k] = "ok"; if ((y = risponde(r, "(" + INS9 + ")"))) { var n8 = new RegExp(INS9).exec(y[0])[0]; pz[j] = (" " + pz[j] + " ").replace(new RegExp(" (insalat(?:a|e|ona|one)) (?!" + INS9 + ")"), " insalatona " + n8 + " ").trim(); pz[r] = "ok"; } continue;
      }
      // le birre: «moretti o ichnusa? | una e una»
      if ((m = new RegExp("^(?:(?:la|le|una|un'|abbiamo|ho|c' e|ci sono|solo|birra|birre|in|bottiglia|bottiglie|lattina|lattine|piccola|piccole|media|medie|grande|da|di|trentatre|sessantasei|quale|che|vuole|vuoi|volete|e|ma|allora|ok|si) )*(" + MARCHE9 + ")(?: (?:e )?" + MARCHE9 + ")* " + (/(?:^| )(?:abbiamo|ho|ci sono|c' ?e'?) /.test(x) ? "(?:o|oppure|e)" : "(?:o|oppure)") + " (?:(?:la|una|un'|l') ?)?(" + MARCHE9 + ")$").exec(x)) && (j = ultima(k - 1, / birr[ae] /)) >= 0) {
        r = dopo(k); if (risponde(r, unaEuna) && / due birr[ae] /.test(" " + pz[j] + " ")) { pz[j] = (" " + pz[j] + " ").replace(/ due birr[ae] /, " una " + m[1] + " e una " + m[2] + " ").trim(); pz[k] = pz[r] = "ok"; }
        else if (r >= 0 && new RegExp(" " + MARCHE9 + " ").test(" " + pz[r] + " ")) {      // «due birre | moretti o ichnusa? | moretti»: due moretti
          pz[k] = "ok"; var ma9 = new RegExp("^" + RISP9 + "(?:tutt[ei] (?:e due )?|due )?(" + MARCHE9 + ")" + CODA9).exec(pz[r]); if (ma9 && !/(?:^| )(?:una|un) /.test(pz[r].replace(/^(?:no |si |allora )*/, "")) && / birr[ae] /.test(" " + pz[j] + " ")) { pz[j] = (" " + pz[j] + " ").replace(/ birr[ae] (?:(?:media|medie|piccola|piccole|grande|grandi|chiara|bionda|in bottiglia|in lattina) )*/, " " + ma9[1] + " ").trim(); pz[r] = "ok"; }
        } continue;
      }
      // «tre margherite per i bambini e una bufala per noi | baby o normali? | baby»: sono quelle dei bambini, o quelle che sono più d'una; non l'ultima detta (30/12/2026)
      if (/^(?:(?:le|la|per|i|bambini|vuoi|vuole|faccio|allora|sono|fatte) )*(?:baby (?:o|oppure) (?:normal[ei]|grand[ei]|inter[ae])|normal[ei] (?:o|oppure) baby)$/.test(x)) {
        r = dopo(k); pz[k] = "ok"; if (risponde(r, "normal[ei]|grand[ei]|inter[ae]")) { pz[r] = "ok"; continue; }
        if (risponde(r, "baby")) {
          for (j = k - 1; j >= 0 && !vociIn(pz[j].split(" ")).some(function (z) { return z.cat === "pizza"; }); j--) { } if (j < 0) continue; var wb = pz[j].split(" "), pb = vociIn(wb).filter(function (z) { return z.cat === "pizza"; });
          var bimbi = pb.filter(function (z, y) { return /(?:^| )(?:bimb\S*|bambin\S*|piccol[ei]|figli\S*)(?: |$)/.test(wb.slice(z.f, y + 1 < pb.length ? pb[y + 1].i : wb.length).join(" ")); }), piu8 = pb.filter(function (z) { return NUM[wb[z.i - 1]] >= 2; }), chi6 = bimbi.length === 1 ? bimbi[0] : piu8.length === 1 && pb.length > 1 ? piu8[0] : pb.length === 1 ? pb[0] : null;
          if (chi6) {      // (anche dove l'ha già detta o ripetuta prima)
            for (var qb = 0; qb <= j; qb++) { var wq = pz[qb].split(" "), sue = vociIn(wq).filter(function (z) { return z.cat === "pizza" && z.nomi[0] === chi6.nomi[0] && (NUM[wq[z.i - 1]] || 1) === (NUM[wb[chi6.i - 1]] || 1); }).pop(); if (sue) pz[qb] = wq.slice(0, sue.f).concat(["baby"], wq.slice(sue.f)).join(" "); }
            pz[r] = "ok";
          }
        }
        continue;
      }
      // tagliate o intere
      if (/^(?:(?:le|la|vuoi|vuole|faccio|allora|te) )*(?:tagliat[aei] (?:o|oppure) (?:(?:le|la) )?(?:inter[aei]|normal[ei]|no)|inter[aei] (?:o|oppure) (?:(?:le|la) )?tagliat[aei])$/.test(x)) {
        r = dopo(k); pz[k] = "ok"; if (risponde(r, "inter[aei]|normal[ei]|non tagliat[aei]|non serve|no")) { pz[r] = "ok"; continue; } if (risponde(r, "tagliat[aei]")) { pz[r] = "tutte tagliate"; } continue;
      }
      // con o senza patatine
      if ((m = /^(?:(?:la|le|lo|li|vuoi|vuole|volete|allora) )*con (?:o|oppure) senza (?:le |la |il |lo |i |gli |l')?(.+)$/.exec(x)) || (m = /^(?:(?:la|le|lo|li|vuoi|vuole|volete|allora) )*con (?:le |la |il |lo |i |gli |l' ?)?((?:(?!con |senza )\S+ ){1,3})(?:o|oppure) senza(?: \S+)?$/.exec(x))) {
        var cosa8 = m[1].trim(), chi8 = null, q7; if (!trova(cosa8.split(" "), 0).some(function (z) { return z.len === cosa8.split(" ").length; })) continue; for (q7 = k - 1; q7 >= 0 && !chi8; q7--) chi8 = vociIn(pz[q7].split(" ")).filter(function (z) { return z.cat !== "bevanda" && z.cat !== "fritto"; }).pop() || null;
        var suo8 = !!chi8 && nellaRicetta(chi8.nomi[0], cosa8.split(" ")); if (!chi8) continue;
        r = dopo(k); pz[k] = "ok"; if (r >= 0 && new RegExp("^" + RISP9 + "(?:con|normale|con (?:le |la |il |lo |i |gli |l' ?)?" + cosa8 + ")" + CODA9).test(pz[r])) { pz[r] = "ok"; for (j = k - 1; j > 0 && /^(?:(?:ok|si|va bene) ?)*$/.test(pz[j]); j--) { } if (!suo8 && (" " + pz[j] + " ").indexOf(" " + cosa8 + " ") < 0) pz[j] += " con " + cosa8; } else if (r >= 0 && new RegExp("^" + RISP9 + "senza(?: " + cosa8 + ")?" + CODA9).test(pz[r])) pz[r] = suo8 ? "senza " + cosa8 : "ok"; continue;
      }
      // «una piadina | crudo o cotto? | cotto»
      if ((m = /^(?:(?:al|con|col|il|prosciutto) )*(crudo|cotto) (?:o|oppure) (?:(?:al|con|col|il|prosciutto) )*(crudo|cotto)$/.exec(x)) && /(?:^| )(?:una|un|due|tre) (?:piadin[ae]|panin[oi]|calzon[ei])$/.test(pz[k - 1])) { r = dopo(k); if ((y = risponde(r, "crudo|cotto"))) { pz[k - 1] += " " + /(crudo|cotto)/.exec(y[0])[0]; pz[k] = pz[r] = "ok"; } }
    }
    return pz.join(" | ").split(" ").filter(Boolean);
  }
  var scelte9 = [];
  // BOTTA E RISPOSTA. La ragazza domanda su cose già dette, offre quello che c'è, conta le pizze, ridice l'ultima cosa: niente di questo è una riga in più. E il cliente risponde a pezzi: «una
  // normale e una alta», «allora due», «tutti e due con patatine». Quaranta telefonate mai viste e trenta ordini scritti di getto (30/12/2026): prima ne tornavano 8 su 20 alla prima lettura.
  // Qui si riscrive il testo, un passaggio per volta, e poi si legge come sempre. Prove: prove/domande.test.js
  function vociIn(w) {
    var out = [], q = 0, c; while (q < w.length) { c = trova(w, q).filter(function (z) { return z.v && !z.v.soloIng; }).sort(function (a, b) { return b.len - a.len; });
      if (c.length) { out.push({ i: q, f: q + c[0].len, cat: c[0].v.cat, nomi: c.filter(function (z) { return z.len === c[0].len; }).map(function (z) { return z.v.n; }) }); q += c[0].len; } else { if (/^pizzaestranea\d/.test(w[q])) out.push({ i: q, f: q + 1, cat: "pizza", nomi: [w[q]] }); q++; } }
    return out;
  }
  // Quante pizze ha detto di volere («volevo ordinare tre pizze», «dieci pizze, per che ora?»). Non «altre due pizze», non «due pizze margherita», non «un mezzo metro sono tre pizze»
  function pizzeDette(t) {
    var n = 0; if (/ mezz[oi] metr[oi] | al metro /.test(" " + t.join(" ") + " ")) return 0;
    t.forEach(function (w, k) {
      if (w !== "pizze" || !(NUM[t[k - 1]] >= 2)) return; var p = t[k - 2] || "", d = t[k + 1];
      if (/^(?:le|alle|all'|l'|ore|verso|altre|altri|ancora|piu|le|prime|ultime|o|su|di|ogni|per)$/.test(p) || /^(?:altre|ancora|piu|anche|o|gia|al|a|su|di|euro|baby|uguali)$/.test(d || "") && !/^(?:a|al)$/.test(d || "")) return;
      if (/^(?:aggiung\S*|metti\S*|togli\S*|anche|poi|erano|ieri|quanto|quante|costano|vengono)$/.test(p) || (p === "e" && !/^(?:un|una|due|tre)$/.test(t[k - 4] || ""))) return;
      if (d !== undefined && d !== "|" && trova(t, k + 1).some(function (c) { return c.v; })) return;
      if (/^(?:con|alla|al|ai|alle)$/.test(d || "") && t[k + 2] !== undefined && trova(t, k + 2).concat(trova(t, k + 3)).some(function (c) { return c.v; })) return;
      n = NUM[t[k - 1]]; for (k++; t[k] === "|"; k++) { } if (/^(?:no|anzi)$/.test(t[k] || "")) { while (/^(?:no|anzi|sono|facciamo|scusa)$/.test(t[k] || "")) k++; if (NUM[t[k]] >= 2 && (t[k + 1] === undefined || !trova(t, k + 1).some(function (c) { return c.v; }))) n = NUM[t[k]]; }      // «tre pizze? | no, quattro»
    });
    return n;
  }
  // le aggiunte di tutti i giorni: dette dopo una pausa, senza «con», sono sulla pizza di prima
  var COPPIE_NOTE = { "CRUDO": "RUCOLA GRANA", "SPECK": "GORGONZOLA ZOLA GRANA", "TONNO": "CIPOLLA", "COTTO": "FUNGHI", "SALSICCIA": "FRIARIELLI CIPOLLA", "MARINARA": "POMODORINI ACCIUGHE", "BUFALA": "POMODORINI", "RUCOLA": "GRANA" };
  var DOM_VUOTE = /^(?:si|no|ok|e|ma|allora|quindi|bene|va|certo|scusa|scusami|aspetta|guarda|perfetto|pero|poi|vuole|vuoi|volete|dimmi|grazie|quell[aeio]|sol[oaei]|proprio|ah|eh|oh|sono|invece|intendi|intende|dici|dice|cioe|esatto|giusto|ecco)$/, DOM_ART = /^(?:le|la|il|i|gli|lo|l'|delle|dei|degli|della|dell'|del)$/;
  var DOM_COME = /^(?:normal[ei]|alt[aeio]|bass[aei]|sottil[ei]|fin[ae]|inter[aeio]|tagliat[aei]|tirat[aei]|baby|classic[aeoh]+|grand[ei]|piccol[aeio])$/;
  var NOMI_VERI = {}; [].concat(L.NOMI || [], L.COGNOMI || []).forEach(function (x) { NOMI_VERI[L.chiave(x)] = 1; }); "margherita michela toni gio viki riki nela nilla modena terzi".split(" ").forEach(function (x) { NOMI_VERI[x] = 1; });
  var UNITA9 = ["", "una", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci"];
  // due ingredienti che di solito stanno sulla stessa pizza
  var COPPIE9 = ["PATATINE+WURSTEL", "CIPOLLA+TONNO", "COTTO+FUNGHI", "CRUDO+RUCOLA", "CIPOLLA+SALSICCIA", "FRIARIELLI+SALSICCIA", "PATATINE+SALSICCIA", "FUNGHI+SALSICCIA", "BUFALA+CRUDO", "BUFALA+POMODORINI", "CRUDO+STRACCHINO", "POMODORINI+RUCOLA", "RUCOLA+SPECK", "GORGONZOLA+SPECK", "GORGONZOLA+NOCI", "RUCOLA+STRACCHINO", "GORGONZOLA+RADICCHIO", "FUNGHI+PORCINI", "MELANZANE+ZUCCHINE"];
  function domande(t) {
    var pz, V9, k, j, q, m, w, v, g;
    function via(k) { pz[k] = ["ok"]; V9[k] = []; }
    // i prodotti che la ragazza ha ridetto, uno per uno: servono alla cassa per smettere di ricordarle «ripeti l'ordine ad alta voce»
    var ridette9 = {};
    function ridetto(k) { V9[k].forEach(function (x) { for (var a = 0; a < k; a++) for (var b = 0; b < V9[a].length; b++) if (!ridette9[a + "." + b] && stesso(V9[a][b], x)) { ridette9[a + "." + b] = 1; return; } }); via(k); }
    function rifai(k, w) { pz[k] = w.length ? w : ["ok"]; V9[k] = vociIn(pz[k]); }
    function frase(k) { return pz[k].join(" "); }
    function numero(k, x) { var n = NUM[pz[k][x.i - 1]]; return n == null ? null : n; }
    function stesso(a, b) { return a.nomi.some(function (n) { return b.nomi.indexOf(n) >= 0; }); }
    function gia(k, v) { for (var a = k - 1; a >= 0; a--) for (var b = V9[a].length - 1; b >= 0; b--) if (stesso(V9[a][b], v)) return { k: a, v: V9[a][b] }; return null; }
    function vuote(l) { return l.every(function (x) { return DOM_VUOTE.test(x); }); }
    function nude(l) { var a = 0, b = l.length; while (a < b && DOM_VUOTE.test(l[a])) a++; while (b > a && DOM_VUOTE.test(l[b - 1])) b--; return l.slice(a, b); }
    function conNumeri(k) { return pz[k].some(function (x, y) { return NUM[x] != null && V9[k].every(function (z) { return y < z.i || y >= z.f; }); }); }

    // «dieci pizza alle otto»: ha perso la «e» in fondo · «parlo con la pizzeria dodi?»: è il nome del locale, non un burger
    t = t.map(function (w, q) { return w === "pizza" && NUM[t[q - 1]] >= 2 && !/^(?:le|alle|all'|l'|ore|verso|per|entro|dopo)$/.test(t[q - 2] || "") ? "pizze" : w; });
    if (t[0] === "dodi" && /^(?:di|dimi|dim|direi)$/.test(t[1] || "") && (NUM[t[2]] != null || t[2] === "|" || /^(?:ciao|buonasera|allora|vorrei|volevo)$/.test(t[2] || ""))) t = t.slice(2);      // «Dodi, dimmi. | Due diavola…» (cassa, 30/12/2026)
    t = t.filter(function (w, q) { return !(w === "burger" && q < 3 && (t[q + 1] === "buonasera" || (t[q + 1] === "|" && t[q + 2] === "buonasera"))); });      // «Dodi, buonasera» sentito «burger buonasera» (cassa, 30/12/2026)
    t = t.filter(function (w, q) { return !(w === "dodi" && t[q + 1] !== "burger" && (t[q - 1] === "pizzeria" || (t[q - 1] === "da" && NUM[t[q - 2]] == null) || (q < 6 && t.slice(0, q).every(function (x) { return x === "|" || /^(?:pronto|si|ciao|buonasera|buongiorno|salve|parlo|con|la|il|da|qui|e|e'|siete|ok)$/.test(x); }) && (t[q + 1] === "|" || t[q + 1] === undefined || /^(?:buonasera|buongiorno|ciao|salve|si|pizza|pizzeria|dimmi|dica|mi|prego|pronto)$/.test(t[q + 1]))))); });
    // «tutti solo panino, e a parte una patatina»: vuol dire «e poi», non è una cosa da servire a parte (30/12/2026)
    t = (" " + t.join(" ") + " ").replace(/ (?:e|poi|e poi) a parte (?=(?:un|una|uno|due|tre|quattro|dei|delle|degli) )/g, " e poi ").trim().split(" ");
    // «una patatine tagliata»: si taglia la pizza, non la porzione
    t = (" " + t.join(" ") + " ").replace(/ (una|due|tre) patatine (?=(?:e |ben )?(?:tagliat[ae]|cott[ae]|alt[ae]|sottil[ei]|baby|senza (?:mozzarella|pomodoro)|con (?:doppia )?(?:mozzarella|wurstel|salsiccia|grana|bufala|speck|cotto|crudo))(?: |$))/g, " $1 pizza patatine ").trim().split(" ");
    // «tre burger dodi in menù con patatine»: tre dodi burger (le patatine restavano una)
    t = (" " + t.join(" ") + " ").replace(/ (burger|hamburger) (dodi|chicken|classic|veggie)(?= )/g, " $2 burger")
      // «una crudo ma il crudo mettilo dopo», «la bufala la metti a crudo»: a crudo, dopo la cottura
      .replace(/ (?:ma |e |pero |solo che |che )?(?:il|la|l'|i|le|lo) (crudo|prosciutto crudo|bufala|mozzarella di bufala|rucola|speck|grana|bresaola|burrata|pomodorini|cotto|stracchino|philadelphia|salmone) (?:(?:la|lo|li|le) )?(?:metti|mettete|mettimi|mettila|mettilo|mettili|mettetela|mettetelo|voglio|vorrei|fai|vuole)(?: (?:la|lo|li|le))? (?:a crudo|dopo(?: (?:la )?cottura)?|fuori cottura|in uscita)(?: dopo (?:la )?cottura)?(?= )/g, " con $1 fuori cottura")
      // «una pomodorini rucola e grana | la rucola a crudo»: è la rucola, non l'ultima cosa detta (30/12/2026: andava sulla grana)
      .replace(/( \|(?: (?:si|ok|ma|e|pero|allora|solo|magari))*) (?:il|la|l'|i|le|lo|gli) (crudo|prosciutto crudo|bufala|mozzarella di bufala|rucola|speck|grana|grana a scaglie|pomodorini|cotto|stracchino|philadelphia|salmone|cipolla|olive|patatine|mortadella|stracciata) (?:a crudo|dopo(?: (?:la )?cottura)?|fuori cottura|in uscita)(?= )/g, "$1 con $2 fuori cottura")
      .replace(/( \|(?: (?:si|ok|ma|e|pero|allora|solo|magari))*) (?:il|la|l'|i|le|lo|gli) (crudo|prosciutto crudo|bufala|mozzarella di bufala|rucola|speck|grana|grana a scaglie|pomodorini|cotto|stracchino|philadelphia|salmone|cipolla|olive|mortadella|stracciata) (?:(?:mettimela|mettimelo|mettila|mettilo|la|lo|le|li|mettili|mettile) (?:metti |mettete )?)?a parte(?= )/g, "$1 con $2 a parte").trim().split(" ");
    // «un dodi burger | le patatine a parte»: è una porzione (e col burger fa il menù), non patatine dentro il panino
    if (/ (?:burger|dodi|chicken|classic|veggie) /.test(" " + t.join(" ") + " ")) t = (" " + t.join(" ") + " ").replace(/((?:burger|dodi|chicken|classic|veggie)(?: (?!(?:un|una|uno|due|tre|quattro) )[^ ]+)*?) (?:e |con )?(?:le |la )?patatin[ae] a parte(?= )/g, "$1 e una porzione di patatine").trim().split(" ");
    // «una pizza con zucchine e gamberetti, la fate?»: la domanda in fondo non cambia la pizza
    t = (" " + t.join(" ") + " ").replace(/ ((?:un|una|due|tre) (?:pizz[ae] )?(?:(?!\| )\S+ ){1,6})(?:(?:me |ce )?(?:la|le|lo) (?:fate|fai|fa|potete fare|puoi fare)|si puo fare|si puo avere|e possibile|ce l' ?avete)(?: per favore)?(?= \|)/g, " $1").replace(/  +/g, " ").trim().split(" ");
    // «un mezzo metro per le otto | sì, che gusti? | metà…»: l'ora in mezzo staccava i gusti dal mezzo metro (30/12/2026)
    t = (" " + t.join(" ") + " ").replace(/ (un|due|tre|quattro|cinque) (mezz[io] metr[io]) ((?:per|alle|verso|all') (?:(?:le|l') )?(?:una|sei|sette|otto|nove|dieci|undici|dodici|diciotto|diciannove|venti|ventuno|ventidue)(?: (?:e|meno) (?:un quarto|mezza|tre quarti|cinque|dieci|quindici|venti|venticinque|trenta|quarantacinque))?)(?= \|)/g, " $3 $1 $2").trim().split(" ");
    // «togli le tre fanta», «le tre fanta toglile»: togli tre fanta (30/12/2026: restavano)
    t = (" " + t.join(" ") + " ").replace(/ (togli|toglimi|togliamo|leva|levami|leviamo|cancella|cancellami|elimina|annulla) (?:le|i|gli|quelle|quei) (due|tre|quattro|cinque|sei|sette|otto|nove|dieci)(?= )/g, " $1 $2").replace(/ (?:le|i|gli) (due|tre|quattro|cinque|sei) ((?:(?!le |i |gli |e |con |senza |\|)\S+ ){1,3})(?:toglile|toglili|levale|levali|cancellale|cancellali|toglimele|toglimeli)(?= )/g, " togli $1 $2").replace(/  +/g, " ").trim().split(" ");
    // «uno tutto… | margherita»: la pausa è in mezzo al gusto (30/12/2026)
    t = (" " + t.join(" ") + " ").replace(/ (uno|un|primo|secondo|terzo|altro|metro) tutt[oa] \| (?=(\S+))/g, function (m, a, x) { return NUM[x] != null || /^(?:e|si|no|ok|il|l'|per|a|nome)$/.test(x) ? m : " " + a + " tutto "; }).trim().split(" ");
    // «una bianca, no scusa… | una sola diavola e una bianca»: il ripensamento va con quello che viene dopo la pausa (30/12/2026)
    t = (" " + t.join(" ") + " ").replace(/( \| |^ )([^|]*?[^ |]) (no (?:scusa|scusi|aspetta|aspetti|anzi)|anzi no) \| (?=(?:un|una|uno|due|tre|quattro|cinque|sei|solo|facciamo|metti|mettimi|fai|fammi) )/g, function (m, a, x, y) { return /^(?:(?:no|ok|si|e|allora) )*(?:il|la|le|i|gli|l') /.test(x + " ") || !/(?:^| )(?:un|una|uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci) /.test(x + " ") ? m : a + x + " | " + y + " "; }).trim().split(" ");
    // «sì, un'insalatona nordica» di cui resta «nordica»: con quel nome c'è solo l'insalatona
    // «nome? | (un) Betty», «| Gio»: hanno il nome di una piadina o di un'insalatona, ma lì è chi ordina (30/12/2026)
    t = (" " + t.join(" ") + " ").replace(/ (?:nome|cognome|chiami|chiama) \| (?:(?:un|una|si|ok|e|sono|di|la|il) )*(betty|gio|michela|jonny|lollo|toni|riki|viki) (?=\||$)/g, " | a nome $1 ").trim().split(" ");
    t = (" " + t.join(" ") + " ").replace(/ (un|una|uno|due|tre) (nordic(?:a|he)|imperial[ei]|betty)(?= )/g, " $1 insalatona $2").replace(/ \| (?:e )?(nordica|imperiale|betty)(?= (?:\||e |con |senza |$))/g, " | una insalatona $1").trim().split(" ");
    pz = t.join(" ").split("|").map(function (x) { return x.trim().split(" ").filter(Boolean); }); V9 = pz.map(vociIn);
    // «nome? | Rossi | … ok Rossi, allora…»: la persona non è una pizza rossa
    for (k = 0; k + 1 < pz.length; k++) if (/(?:^| )(?:nome|cognome|chiami|chiama)$/.test(frase(k))) {
      var chi9 = nude(pz[k + 1]); if (chi9.length !== 1 || NUM[chi9[0]] != null) continue;
      for (m = k + 2; m < pz.length; m++) if (pz[m].indexOf(chi9[0]) >= 0) rifai(m, pz[m].filter(function (x, y) { return !(x === chi9[0] && y < 4 && !(NUM[pz[m][y - 1]] != null) && !DOM_ART.test(pz[m][y - 1] || "") && (y === 0 || DOM_VUOTE.test(pz[m][y - 1]) || /^(?:ciao|dopo|a|grazie)$/.test(pz[m][y - 1]))); }));
    }

    // «il calzone è classic? | sì, classic»: classico. Di burger qui non si è parlato
    if (t.indexOf("classic") >= 0 && !/(?:^| )(?:burger|hamburger|panin[oi]|menu|dodi|chicken|patatine)(?: |$)/.test(t.join(" "))) for (k = 0; k < pz.length; k++) {
      if (!/(?:^| )(?:calzon[ei]|pizz[ae]|margherit[ae]|impasto)(?: |$)/.test(pz.slice(Math.max(0, k - 2), k + 1).map(function (x) { return x.join(" "); }).join(" ")) || (k && NUM[pz[k - 1][pz[k - 1].length - 1]] != null)) continue;
      if (pz[k].some(function (x, y) { return x === "classic" && NUM[pz[k][y - 1]] == null; })) rifai(k, pz[k].map(function (x, y) { return x === "classic" && NUM[pz[k][y - 1]] == null ? "normale" : x; }));
    }
    // «uno metà margherita e metà diavola», e di mezzi metri in tutta la telefonata non si è sentito niente: metà e metà si fanno solo quelli. Si scrive, e si chiede (30/12/2026)
    domande.meta = false; if (!/(?:^| )(?:metro|metri)(?: |$)/.test(t.join(" "))) for (k = 0; k < pz.length; k++) {
      var i8 = pz[k].indexOf("meta"), j8 = pz[k].indexOf("meta", i8 + 1); if (i8 < 0 || j8 < 0 || !V9[k].some(function (x) { return x.i > i8 && x.i < j8 && x.cat === "pizza"; }) || !V9[k].some(function (x) { return x.i > j8 && x.cat === "pizza"; })) continue;
      var q8 = i8; if (/^(?:pizza|una|un|uno)$/.test(pz[k][q8 - 1] || "")) q8--; if (/^(?:una|un|uno)$/.test(pz[k][q8 - 1] || "") && pz[k][q8] === "pizza") q8--;
      if (NUM[pz[k][q8 - 1]] >= 2) continue; rifai(k, pz[k].slice(0, q8).concat(["un", "mezzo", "metro"], pz[k].slice(i8))); domande.meta = true;
    }
    // «tre mezzi metri | uno tutto margherita | salsiccia e metà funghi | e il terzo metà…»: davanti si è perso «uno metà» (30/12/2026)
    for (k = 1; k < pz.length; k++) {
      m = /^(?:(?:e|allora|poi) )?/.exec(frase(k))[0].split(" ").length - 1; if (V9[k].length < 2 || V9[k][0].i !== m || V9[k][0].cat !== "pizza" || V9[k][1].cat !== "pizza" || pz[k][V9[k][0].f] !== "e" || pz[k][V9[k][0].f + 1] !== "meta" || V9[k][1].i !== V9[k][0].f + 2) continue;
      if (!pz.slice(0, k).some(function (x) { return /(?:^| )(?:due|tre|quattro|cinque|sei) mezzi metri(?: |$)/.test(x.join(" ")); }) || (/(?:^| )(?:metro|metri|gusti|gusto)$/.test(frase(k - 1)) && !pz.slice(k + 1, k + 4).some(function (x) { return /^(?:(?:e|poi|invece) )*(?:uno|un altro|l' altro|il secondo|altro|secondo|il terzo)(?: |$)/.test(x.join(" ")); }))) continue;
      rifai(k, pz[k].slice(0, m).concat(["uno", "meta"], pz[k].slice(m)));
    }
    // «uno metà cotto e verdure grigliate»: un «metà» solo, l'altra metà è quella che viene dopo la «e»
    for (k = 0; k < pz.length; k++) if (/(?:^| )(?:mezzo metro|uno|l' altro|primo|secondo)(?: \S+)? meta /.test(frase(k)) || (k && /mezz[io] metr[io]$/.test(frase(k - 1)) && pz[k][0] === "meta")) {
      var im = pz[k].lastIndexOf("meta"); if (V9[k].filter(function (x) { return x.i > im; }).length !== 2 || (k + 1 < pz.length && pz[k + 1].indexOf("meta") >= 0)) continue;
      var im0 = pz[k].slice(0, im).lastIndexOf("meta"); if (im0 >= 0 && !pz[k].slice(im0, im).some(function (x) { return /^(?:uno|altro|metro|primo|secondo)$/.test(x); })) continue;
      var dm = V9[k].filter(function (x) { return x.i > im; }); if (dm[0].i === im + 1 && dm[0].cat === "pizza" && dm[1].cat === "pizza" && pz[k][dm[0].f] === "e" && dm[1].i === dm[0].f + 1 && !(/^wurstel$|^wurstel /.test(pz[k][dm[0].i]) && /^patatine$/.test(pz[k][dm[1].i]))) rifai(k, pz[k].slice(0, dm[1].i).concat(["meta"], pz[k].slice(dm[1].i)));
    }
    // «due coche light»: c'è solo la zero, e lo si chiede
    domande.light = false; for (k = 0; k < pz.length; k++) for (j = 1; j < pz[k].length; j++) if (/^(?:light|lait|laight|diet)$/.test(pz[k][j]) && /^(?:coca|coche|cola)$/.test(pz[k][j - 1])) { rifai(k, pz[k].slice(0, j).concat(["zero"], pz[k].slice(j + 1))); domande.light = true; }
    // «due the al limone | due the»
    var theDetti = {};
    for (k = 0; k < pz.length; k++) for (j = 1; j < pz[k].length; j++) if (/^(?:the|te|t\u00e8|thè|tea)$/.test(pz[k][j]) && NUM[pz[k][j - 1]] != null) {
      q = j + 1; if (/^fredd[oi]$/.test(pz[k][q] || "")) q++; m = /^(?:al|alla|a|di)$/.test(pz[k][q] || "") ? q + 1 : q; g = /^(?:limone|pesca)$/.test(pz[k][m] || "") ? pz[k][m] : "";
      if (g) theDetti[g] = { n: NUM[pz[k][j - 1]], k: k };
      else { var s9t = Object.keys(theDetti); if (s9t.length === 1 && theDetti[s9t[0]].n === NUM[pz[k][j - 1]] && theDetti[s9t[0]].k < k && !(k + 1 < pz.length && /^(?:(?:al|alla) )?(?:limone|pesca)/.test(frase(k + 1))) && !pz[k].some(function (x) { return /^(?:anche|altr[aoei]|poi|aggiung\S+|piu)$/.test(x); })) rifai(k, pz[k].slice(0, q).concat([s9t[0]], pz[k].slice(q))); }
    }
    for (k = 1; k + 1 < pz.length; k++) {
      w = nude(pz[k]).filter(function (x) { return !/^(?:grande|litro|da|un|un'|una|uno|bottiglia|di|d'|mezzo|e)$/.test(x); }); if (!(w.length === 2 && /^acqu[ae]$/.test(w[0]) && /^(?:natural[ei]|frizzant[ei])$/.test(w[1])) || !/^(?:si|esatto|giusto|certo)(?: |$)/.test(frase(k + 1)) || /^(?:e|poi|anche) /.test(frase(k))) continue;
      for (j = k - 1; j > 0 && vuote(pz[j]); j--) { } if (pz[j].some(function (x, y) { return /^acqu[ae]$/.test(x) && pz[j].slice(y, y + 8).some(function (z) { return z.slice(0, 7) === w[1].slice(0, 7); }) && !(NUM[pz[j][y - 1]] >= 2); })) via(k);
    }
    // «due bottiglie d'acqua naturale | due bottiglie d'acqua»: ripete senza dire quale. È quella di prima, se il numero è lo stesso (30/12/2026)
    var tipoA = /^(?:naturale|naturali|frizzante|frizzanti|liscia|lisce|gass?ata|gass?ate)$/, acqueDette = {};
    for (k = 0; k < pz.length; k++) {
      var trovate9 = [], y9;
      for (y9 = 0; y9 < pz[k].length; y9++) if (/^acqu[ae]$/.test(pz[k][y9])) {
        var z9 = y9 - 1; while (z9 >= 0 && /^(?:di|d'|da|bottigli[ae]|bottigliett[ae]|porzion[ei])$/.test(pz[k][z9])) z9--;
        trovate9.push({ i: y9, n: NUM[pz[k][z9]] || null, t: tipoA.test(pz[k][y9 + 1] || "") ? pz[k][y9 + 1] : "" });
      }
      if (trovate9.length === 1 && !trovate9[0].t && trovate9[0].n && !pz[k].some(function (x) { return /^(?:anche|altra|altre|altro|poi|aggiungi|aggiungo|aggiungiamo|piu|naturale|naturali|frizzante|frizzanti)$/.test(x); })) {
        var solo9 = Object.keys(acqueDette); if (solo9.length === 1 && acqueDette[solo9[0]].n === trovate9[0].n && k - acqueDette[solo9[0]].k <= 6 && !(k + 1 < pz.length && tipoA.test(pz[k + 1][0] || ""))) rifai(k, pz[k].slice(0, trovate9[0].i + 1).concat([acqueDette[solo9[0]].t], pz[k].slice(trovate9[0].i + 1)));
      }
      trovate9.forEach(function (x) { if (x.t) acqueDette[/^[nl]/.test(x.t) ? "n" : "f"] = { n: x.n, t: x.t, k: k }; });
    }
    // Il riepilogo a pezzi, coi respiri in mezzo: «allora la margherita | e le due coche | la diavola, giusto? | sì». Comincia con «allora» (o dopo l'ora, il nome, «basta così»), e ogni cosa che dice c'era
    // già, una per una, con lo stesso numero. Anche accorciata («due coche» per due coche zero, «la diavola» per la diavola senza cipolla). Non aggiunge niente (30/12/2026: raddoppiava zitto)
    var GENERE9 = /^(?:di|d'|porzion[ei]|bottigli[ae]|bottigliett[ae]|lattin[ae]|pizz[ae]|birr[ae]|burger|hamburger|piadin[ae]|calzon[ei]|insalat[ae]|insalaton[ae]|freddo|freddi|menu)$/, CHIUDE9 = /^(?:giusto|posto|a|tutto|tutti|tutte|in|basta|corretto|cosi|ciao|okay|ricapitol\S*|riepilog\S*|ripeto|dunque|ho|abbiamo|sarebbero|mi|hai|detto|cioe)$/;
    function famiglia9(x) { var n = x.nomi.join(" "); return /^COCA /.test(n) ? "coca" : /^ACQUA/.test(n) ? "acqua" : /^THE /.test(n) ? "the" : ""; }
    // i prodotti di una frase, uno per cosa ordinata: gli ingredienti dopo «senza» o «con» non sono pizze, il mezzo metro coi suoi gusti è una cosa sola, patatine e bibita «in menù» stanno col burger
    var CATE9 = { piadina: "piadina", piadine: "piadina", panino: "panino", panini: "panino", insalata: "insalatona", insalatona: "insalatona", insalatone: "insalatona", calzone: "calzone", calzoni: "calzone" };
    // quell'ingrediente l'ultima cosa detta ce l'ha già nella ricetta?
    function diSuo9(k, ing) {
      var chi = null, a; for (a = k; a >= 0 && !chi; a--) chi = V9[a].filter(function (z) { return z.cat !== "bevanda" && z.cat !== "fritto" && !(a === k && pz[k].slice(z.i, z.f).indexOf(ing) >= 0); }).pop() || null;
      return !!chi && nellaRicetta(chi.nomi[0], [ing]);
    }
    function veri9(a) {
      var p9 = pz[a]; if (p9.veri) return p9.veri;
      var l = V9[a].filter(function (z) { return !(/^cott[aeio]$/.test(p9[z.i]) && /^(?:ben|bene|poco|molto|piu|meno)$/.test(p9[z.i - 1] || "")); }).map(function (z) { return { i: z.i, f: z.f, cat: z.cat, nomi: z.nomi, gen: CATE9[p9[z.i - 1]] || CATE9[p9[z.i - 2]] && /^(?:con|al|alla|di)$/.test(p9[z.i - 1]) && CATE9[p9[z.i - 2]] || "" }; }), y, f;
      p9.forEach(function (x, y) {      // il tè qui non è ancora un prodotto: lo diventa più avanti
        if (!/^(?:the|te|tea)$/.test(x) || (y && /^(?:a|per|con|di|e)$/.test(p9[y - 1]) && !/^(?:al|alla|freddo|freddi)$/.test(p9[y + 1] || ""))) return; var f = y + 1; if (/^fredd[oi]$/.test(p9[f] || "")) f++; if (/^(?:al|alla|a|di)$/.test(p9[f] || "") && /^(?:limone|pesca)$/.test(p9[f + 1] || "")) f++;
        if (/^(?:limone|pesca)$/.test(p9[f] || "") && !l.some(function (z) { return z.i <= f && z.f > y; })) l.push({ i: y, f: f + 1, cat: "bevanda", nomi: ["THE FREDDO " + p9[f].toUpperCase()], gen: "" });
      });
      p9.forEach(function (x, y) { if (/^birr[ae]$/.test(x) && !l.some(function (z) { return z.cat === "bevanda" && z.i >= y && z.i <= y + 1; })) l.push({ i: y, f: y + 1, cat: "bevanda", nomi: ["BIRRA"], gen: "" }); });
      for (y = 0; y + 1 < p9.length; y++) if (/^mezz[io]$/.test(p9[y]) && /^metr[io]$/.test(p9[y + 1])) {
        var N = NUM[p9[y - 1]] || 1, uni = 0, gusti = []; f = y + 2;
        while (f < p9.length) {
          var w9 = p9[f], it = l.filter(function (z) { return z.i === f; })[0];
          if (it && it.cat === "pizza") { if (!(gusti.length && /^(?:senza|con|piu|doppi[ao]|poc[ao])$/.test(p9[f - 1])) && gusti.indexOf(it.nomi[0]) < 0) gusti.push(it.nomi[0]); f = it.f; continue; }
          if (it) break;
          if (NUM[w9] != null || /^(?:altro|altra|l'|secondo|terzo|primo)$/.test(w9)) { if (N >= 2 && (uni ? uni < N : !gusti.length) && !(NUM[w9] >= 2) && [1, 2, 3, 4].some(function (d) { return l.some(function (z) { return z.i === f + d && z.cat === "pizza"; }); })) { if (w9 !== "l'") uni++; f++; continue; } break; }
          if (/^(?:e|con|di|alla|al|tutt[oai]|meta|gust[oi]|senza|piu|doppi[ao]|poc[ao]|ben|cott[oa]|tagliat[oa]|ai|alle)$/.test(w9)) { f++; continue; }
          if (gusti.length && trova(p9, f).some(function (z) { return z.ing || z.soloIng || (z.v && z.v.soloIng); }) && /^(?:senza|con|e|piu|doppi[ao]|poc[ao])$/.test(p9[f - 1])) { f++; continue; }
          break;
        }
        while (f > y + 2 && /^(?:e|con|di|alla|al|tutt[oai]|meta|l')$/.test(p9[f - 1])) f--;
        l = l.filter(function (z) { return z.i < y || z.i >= f; }); l.push({ i: y, f: f, cat: "mezzometro", nomi: ["1/2 METRO"], gusti: gusti, gen: "" });
      }
      l.sort(function (x, y) { return x.i - y.i; });
      var fuori = l.filter(function (x, q) {
        // dentro il menù di un burger: «in menù con patatine e una coca»
        for (var b = q - 1; b >= 0; b--) { if (l[b].cat === "burger") break; if (!(l[b].cat === "fritto" || l[b].cat === "bevanda" || /^PATATINE/.test(l[b].nomi[0]))) { b = -1; break; } }
        if (b >= 0 && (x.cat === "fritto" || x.cat === "bevanda" || /^PATATINE/.test(x.nomi[0]))) {
          var men = p9.indexOf("menu", Math.max(0, l[b].i - 1)), nb = NUM[p9[l[b].i - 1]] || 1, nx = NUM[p9[x.i - 1]]; if (men >= 0 && men < x.i && !(nx > nb) && !DOM_ART.test(p9[x.i - 1]) && p9.slice(Math.max(men, l[b].f) + 1, x.i).every(function (z, r) { return /^(?:con|e|un'|una|un|uno|due|tre|quattro|le|la|una|porzione|di|patatin[ae]|fritt[ei]|dentro|insieme)$/.test(z) || l.some(function (t) { return t.i <= Math.max(men, l[b].f) + 1 + r && t.f > Math.max(men, l[b].f) + 1 + r; }); })) return false;
        }
        if (x.cat === "pizza" && !x.gusti && DOM_ART.test(p9[x.i - 1] || "") && /^(?:con|senza|col|posto|invece|e)$/.test(p9[x.i - 2] || "") && (p9[x.i - 2] !== "e" || (q && l[q - 1].mod9))) { x.mod9 = 1; return false; }      // «col crudo al posto del cotto»
        if (x.gusti || quantiQui(a, x) != null || DOM_ART.test(p9[x.i - 1] || "")) return true;
        // «due spinaci e stracchino»: lo stracchino è sulla pizza
        if (q && p9[x.i - 1] === "e" && quantiQui(a, l[q - 1]) != null && x.cat === "pizza" && l[q - 1].cat === "pizza" && trova(p9, x.i).some(function (z) { return z.v && (z.v.ing || z.v.soloIng); })) return false;
        for (var q9 = x.i - 1; q9 >= 0 && NUM[p9[q9]] == null; q9--) { if (/^(?:limone|pesca|paprica|menu)$/.test(p9[q9])) return p9[q9] !== "menu"; if (/^(?:senza|con|coi|col|doppi[ao]|poc[ao]|tant[ao]|piu|al|alla|invece|posto)$/.test(p9[q9]) && !x.gen) return false; }
        return true;
      });
      p9.veri = fuori; return fuori;
    }
    // la stessa cosa? Stesso nome, stesso genere (la piadina crudo non è la crudo), e per i mezzi metri gli stessi gusti
    function pari8(x, y) {
      if ((x.cat === "mezzometro") !== (y.cat === "mezzometro")) return false;
      if (x.cat === "mezzometro") return !x.gusti.length || !y.gusti.length || x.gusti.every(function (z) { return y.gusti.indexOf(z) >= 0; }) || y.gusti.every(function (z) { return x.gusti.indexOf(z) >= 0; });
      if (x.nomi[0] === "BIRRA" || y.nomi[0] === "BIRRA") return [x, y].every(function (z) { return z.nomi[0] === "BIRRA" || L.MENU_REGOLE.birre.indexOf(z.nomi[0]) >= 0; });
      return stesso(x, y) && (!x.gen || !y.gen || x.gen === y.gen);
    }
    function codaDi(a, x) {
      var vv = veri9(a), y = vv.indexOf(x), ultima = y + 1 >= vv.length, l = pz[a].slice(x.f, ultima ? pz[a].length : vv[y + 1].i), b = a + 1;
      while (l.length && (NUM[l[l.length - 1]] != null || DOM_ART.test(l[l.length - 1]) || /^(?:e|poi|di|porzion[ei])$/.test(l[l.length - 1]))) l.pop();
      for (; ultima && b < pz.length && b <= a + 3 && !veri9(b).length && (vuote(pz[b]) || /^(?:e |ma )?(?:con|senza|ben|poco|tagliat[ae]|alt[ae]|bass[ae]|in menu|menu|sol[oa]|patatin[ae]|bibita|da sol[oai]|tutt[ei]|normal[ei])(?: |$)/.test(frase(b))); b++) l = l.concat(pz[b]);
      return l;
    }
    function quantiQui(k9, x) {
      var q9 = x.i - 1; while (q9 >= 0 && GENERE9.test(pz[k9][q9])) q9--; if (q9 >= 0 && NUM[pz[k9][q9]] != null) return NUM[pz[k9][q9]];
      return NUM[pz[k9][x.f]] != null && !V9[k9].some(function (z) { return z.i === x.f + 1; }) && (x.f + 1 >= pz[k9].length || /^(?:e|si|ok|giusto|va|grazie)$/.test(pz[k9][x.f + 1])) ? NUM[pz[k9][x.f]] : null;
    }
    // L'eco, cosa per cosa: «una tonno senza pomodoro | una tonno | e una speck | una speck». Se succede almeno due volte, o se subito dopo chiede «altro?», «poi?», è lei che ripete (30/12/2026)
    var echi9 = [];
    for (k = 1; k < pz.length; k++) {
      if (!veri9(k).length || /^(?:e|poi|anche|ancora|altr[aoei]|un'altr[ao]|anzi|no|non|vorrei|volevo|facciamo|togli\S*|aggiung\S*)(?: |$)/.test(frase(k)) || pz[k].some(function (x) { return /^(?:no|non|anzi|altr[aoei]|un'altr[ao]|anche|invece|togli\S*|vuole|vuoi|volete|quant[aoei])$/.test(x); })) continue;
      for (j = k - 1; j > 0 && vuote(pz[j]) && k - j < 3; j--) { }
      var vj9 = veri9(j), vk9 = veri9(k); if (!vk9.length || vj9.length < vk9.length || echi9.some(function (x) { return x.k === j; })) continue;
      if (vj9.slice(-vk9.length).some(function (x) { return quantiQui(j, x) == null && DOM_ART.test(pz[j][x.i - 1] || ""); })) continue;      // «la diavola è piccante? | no | ok, una diavola»: prima non l'aveva ordinata
      if (vk9.some(function (x) { return L.MENU_REGOLE.birre.indexOf(x.nomi[0]) >= 0; }) && !vj9.some(function (x) { return x.nomi.some(function (n) { return L.MENU_REGOLE.birre.indexOf(n) >= 0; }); }) || (/(?:^| )birr[ae](?: |$)/.test(frase(j)) && !new RegExp("(?:^| )" + BIRRE9 + "(?: |$)").test(frase(j)) && new RegExp("(?:^| )" + BIRRE9 + "(?: |$)").test(frase(k)))) continue;      // «due birre | va bene, due Moretti»: dice quali
      var suoi9 = vj9.slice(-vk9.length), code9 = codaDi(j, vj9[vj9.length - 1]), ecoSi = vk9.every(function (x, y) { var n = quantiQui(k, x), n0 = quantiQui(j, suoi9[y]) || 1; return (n == null || n === n0) && (pari8(x, suoi9[y]) || (vk9.length === 1 && x.cat === "pizza" && suoi9[y].nomi[0] === "MARGHERITA" && code9.indexOf("con") >= 0 && pz[k].slice(x.i).every(function (t) { return DOM_VUOTE.test(t) || code9.indexOf(t) >= 0; }))); }) &&
        pz[k].every(function (x, y) { return vk9.some(function (z) { return y >= z.i && y < z.f; }) || DOM_VUOTE.test(x) || DOM_ART.test(x) || NUM[x] != null || GENERE9.test(x) || (y > vk9[0].i && (code9.indexOf(x) >= 0 || pz[j].indexOf(x) >= 0)); });
      // «una capricciosa senza cotto col crudo a crudo | una capricciosa col crudo al posto del cotto | sì»: le stesse aggiunte, dette con altre parole
      var certo8 = false; if (!ecoSi && vk9.length === 1 && vj9.length && pari8(vk9[0], vj9[vj9.length - 1]) && (quantiQui(k, vk9[0]) || 1) === (quantiQui(j, vj9[vj9.length - 1]) || 1) && pz[k].length <= 14 && pz[k].length > vk9[0].f) {
        var ri9 = function (l) { return capisci("", { tok: l, grezzo: true, giro: 9 }).righe.filter(function (r) { return r.cat === vk9[0].cat; }).map(function (r) { return r.n + "|" + r.mod.concat(r.note).map(function (x) { return x.replace(/ FUORI COTTURA$/, "").replace(/^(?!\+|\u2212|-)/, "+ "); }).sort().join(","); }); };
        var da8 = vj9[vj9.length - 1].i; while (da8 > 0 && (GENERE9.test(pz[j][da8 - 1]) || NUM[pz[j][da8 - 1]] != null)) da8--; try { var r1 = ri9(pz[j].slice(da8)), r2 = ri9(pz[k].filter(function (x, y) { return y >= vk9[0].i - 1; })); if (r1.length === 1 && r2.length === 1 && r1[0] === r2[0] && r1[0].indexOf("|") < r1[0].length - 1) ecoSi = certo8 = true; } catch (e) { }
      }
      // «una diavola per le otto | sì», e l'ora c'era già
      if (!ecoSi && vk9.length === 1 && (m = /^(.*?) ((?:per|alle|verso) (?:(?:le|l') )?.+)$/.exec(frase(k))) && pz.slice(0, k).some(function (x) { return (" " + x.join(" ") + " ").indexOf(" " + m[2] + " ") >= 0; }) && pari8(vk9[0], vj9[vj9.length - 1]) && nude(m[1].split(" ")).every(function (x) { return pz[j].indexOf(x) >= 0; })) ecoSi = certo8 = true;
      var ora8 = /(?:^| )((?:per|alle|verso) (?:(?:le|l') )?(?:una|sei|sette|otto|nove|dieci|undici|diciotto|diciannove|venti|ventuno|ventidue)(?: .*)?)$/.exec(frase(k)); if (ecoSi && ((ora8 && pz.slice(0, k).some(function (x) { return (" " + x.join(" ") + " ").indexOf(" " + ora8[1] + " ") >= 0; })) || (/^(?:ok|va bene|perfetto|benissimo)(?: |$)/.test(frase(k)) && k - j > 1))) certo8 = true;
      if (!ecoSi) continue; for (m = k + 1; m < pz.length && /^(?:ok|si)$/.test(frase(m)); m++) { }
      echi9.push({ k: k, certo: certo8 || m < pz.length && !veri9(m).length && /^(?:(?:ok|si|perfetto|va bene) )*(?:e )?(?:poi|altro|e|e poi|basta|basta cosi|dimmi|cos' ?altro|nient'altro|qualcos'altro|qualcosa d'altro|dopo|da bere)$/.test(frase(m)) });
    }
    echi9.forEach(function (x) { if (echi9.length >= 2 || x.certo) ridetto(x.k); });
    // «due pizze con patatine e wurstel, una col ketchup sopra | due wurstel e patatine, una col ketchup | sì»: parole diverse, ma lette danno le stesse righe. È lei che ripete (30/12/2026: raddoppiava zitto)
    function righe9(l) {
      try { return capisci("", { tok: l, grezzo: true, giro: 9 }).righe.filter(function (r) { return r.cat !== "menu"; }).map(function (r) { return L.partiDa && L.partiDa(r, true) || r; }).map(function (r) { return r.qta + "|" + r.cat + "|" + r.n + "|" + r.mod.concat(r.note).slice().sort().join(",") + "|" + (r.gusti || []).map(function (g) { return g.n + ":" + (g.mod || []).slice().sort().join(","); }).join("/"); }).sort(); } catch (e) { return []; }
    }
    for (k = 1; k < pz.length; k++) {
      if (!V9[k].length || pz[k].length < 3 || pz[k].length > 24 || /^(?:e|poi) |^(?:ok |si )*(?:altr[aoei]|un'altr[ao]|anche|ancora|anzi|no|aggiung\S*|togli\S*|vorrei|volevo|poi|invece)(?: |$)/.test(frase(k)) || pz[k].some(function (x) { return /^(?:altr[aoei]|un'altr[ao]|ancora|anzi|invece|togli\S*|io|lui|lei|noi|primo|prima|secondo|seconda|terzo|terza)$/.test(x); }) || /(?:^| )per (?:me|te|lui|lei|noi|loro|mio|mia|i miei|le mie|il|la|i|gli)(?: |$)/.test(frase(k))) continue;      // («per me una margherita e una coca | per lui una margherita e una coca»: sono due ordini)
      for (j = k - 1; j > 0 && vuote(pz[j]); j--) { } if (k - j > 2 || !V9[j].length || pz[j].length > 30 || !V9[k].some(function (x) { return V9[j].some(function (y) { return stesso(x, y); }); }) || !pz[j].some(function (x) { return NUM[x] != null; }) || nude(pz[k]).join(" ") === nude(pz[j]).join(" ")) continue;      // (le stesse identiche parole le guarda già il resto)
      var tutto8 = V9[k].length >= 2 && !conNumeri(k) && V9[k].every(function (x) { return numero(k, x) == null; }) && V9[k].length === V9[j].length && V9[k].every(function (x, y) { return stesso(x, V9[j][y]) || (x.nomi.indexOf("COTTO") >= 0 && V9[j][y].nomi.indexOf("COTTO") >= 0); }) && pz[k].every(function (x, y) { return V9[k].some(function (z) { return y >= z.i && y < z.f; }) || DOM_VUOTE.test(x) || DOM_ART.test(x); });
      if (!tutto8) { if (conNumeri(k) === false && V9[k].every(function (x) { return numero(k, x) == null; })) continue; var qui8 = righe9(pz[k]), li8 = righe9(pz[j]); if (qui8.length !== li8.length || !qui8.length || qui8.join(";") !== li8.join(";") || (qui8.length === 1 && /\|\|$/.test(qui8[0]))) continue; }
      if (k + 1 < pz.length && /^(?:no|anzi)(?: |$)/.test(frase(k + 1)) || pz[k].some(function (x) { return /^(?:per|alle|verso|tra|fra|nome)$/.test(x) && pz[j].indexOf(x) < 0; })) continue; ridetto(k);
    }
    // «una pizza rossa con aglio e origano | una marinara | sì»: la ragazza la chiama col suo nome. Stessi ingredienti = la stessa pizza (30/12/2026: ne faceva due)
    function tutti9(l) {
      try { var rr = capisci("", { tok: l, grezzo: true, giro: 9 }).righe.filter(function (r) { return r.cat === "pizza"; }); if (rr.length !== 1) return null; var r0 = rr[0], v0 = L.VOCI.filter(function (x) { return x.n === r0.n && x.c; })[0], base = v0 ? v0.c.slice() : r0.n === "ROSSA" ? ["POMODORO"] : r0.n === "PIZZA" ? ["POMODORO", "MOZZARELLA"] : null; if (!base || r0.note.length) return null;
        for (var q = 0; q < r0.mod.length; q++) { var mm = /^([+\u2212]) ([A-Z0-9 ']+)$/.exec(r0.mod[q]); if (!mm || / (?:A PARTE|FUORI COTTURA|IN COTTURA)$/.test(mm[2]) || /^(?:DOPPI|POC|TANT)/.test(mm[2])) return null; if (mm[1] === "+") { if (base.indexOf(mm[2]) < 0) base.push(mm[2]); } else base = base.filter(function (x) { return x !== mm[2]; }); }
        return { q: r0.qta, n: r0.n, mod: r0.mod.length, k: base.sort().join("+") }; } catch (e) { return null; }
    }
    for (k = 1; k < pz.length; k++) {
      if (veri9(k).length !== 1 || veri9(k)[0].cat !== "pizza" || nude(pz[k]).length > 5 || /^(?:e|poi|anche|un'altr[ao]|altr[ao])(?: |$)/.test(frase(k))) continue; for (j = k - 1; j > 0 && vuote(pz[j]); j--) { }
      if (!/(?:^| )(?:con|al|alla|ai|e) /.test(frase(j)) || !veri9(j).length && !/(?:^| )(?:una|due|tre) (?:pizz[ae] )?(?:con|al|alla) /.test(frase(j)) || k - j > 2) continue;
      var da7 = 0; pz[j].forEach(function (x, y) { if (/^(?:un|una|uno|due|tre|quattro|cinque)$/.test(x) && !(pz[j][y + 1] === "|")) da7 = y; }); var a7b = tutti9(pz[j].slice(da7)), b7b = tutti9(pz[k]); if (!a7b || !b7b || b7b.mod || a7b.q !== b7b.q || a7b.k !== b7b.k || new RegExp(" (?!(?:con|col|al|alla|ai|e) )\\S+ " + pz[k].slice(veri9(k)[0].i, veri9(k)[0].f).join(" ") + " ").test(" " + frase(j) + " ")) continue;
      if (NUM[pz[j][da7]] != null && NUM[pz[k][0]] == null) rifai(k, [pz[j][da7]].concat(pz[k]));      // («e una con le verdure | verdure grigliate»: senza il numero finiva sulla pizza di prima)
      rifai(j, pz[j].slice(0, da7)); while (pz[j].length > 1 && /^(?:e|poi)$/.test(pz[j][pz[j].length - 1])) rifai(j, pz[j].slice(0, -1));
    }
    // «una napoli | acciughe e capperi | sì»: dice che cosa c'è sopra. Quello che c'è già non si riscrive, il resto è in più: non è un'altra pizza
    for (k = 1; k < pz.length; k++) {
      w = nude(pz[k]); if (w.length < 2 || conNumeri(k)) continue; for (j = k - 1; j > 0 && vuote(pz[j]); j--) { } if (k - j > 2 || !veri9(j).length) continue;
      var su9 = veri9(j)[veri9(j).length - 1]; if (su9.cat !== "pizza" || su9.gusti || quantiQui(j, su9) == null || codaDi(j, su9).some(function (x) { return !DOM_VUOTE.test(x); })) continue; var q6 = 0, ing6 = [], ok6 = true;
      while (q6 < w.length && ok6) { if (/^(?:e|con|di)$/.test(w[q6])) { q6++; continue; } var t6 = trova(w, q6).filter(function (z) { return z.ing || (z.v && (z.v.ing || z.v.soloIng)); }).sort(function (x, y) { return y.len - x.len; })[0]; if (!t6) { ok6 = false; break; } ing6.push(w.slice(q6, q6 + t6.len)); q6 += t6.len; }
      if (!ok6 || ing6.length < 2) continue; var gia6 = ing6.filter(function (x) { return nellaRicetta(su9.nomi[0], x) && !/^(?:pomodoro|mozzarella)$/.test(x[0]); }); if (!gia6.length) continue;
      var piu6 = ing6.filter(function (x) { return !nellaRicetta(su9.nomi[0], x); }); if (!piu6.length) via(k); else rifai(k, ["con"].concat(piu6.map(function (x) { return x.join(" "); }).join(" e ").split(" ")));
    }
    // «due margherite, una con doppia mozzarella | una doppia mozzarella | sì»: ripete la variante, non ne aggiunge un'altra (30/12/2026: ne faceva due, zitto)
    for (k = 1; k < pz.length; k++) {
      if (!(m = /^(?:(?:ok|si|allora|quindi|perfetto|va bene) )*(un|una|uno|due|tre|quattro) ((?:con|senza) )?(.+?)(?: (?:ok|va bene|perfetto|si|giusto))*$/.exec(frase(k)))) continue; for (j = k - 1; j > 0 && vuote(pz[j]); j--) { }
      var var9 = new RegExp("(?:^| )" + (/^un/.test(m[1]) ? "un[ao]?" : m[1]) + " (" + (m[2] || "(?:con|senza) ") + "(?:la |le |il |lo |i |gli |l' ?)?" + m[3].replace(/^(?:la|le|il|lo|i|gli|l') /, "").replace(/[^a-z0-9' ]/g, "") + ")$").exec(frase(j));
      if (!var9 || var9.index < 1 || !veri9(j).length) continue; if (veri9(k).some(function (x) { return !(trova(pz[k], x.i).some(function (z) { return z.v && (z.v.ing || z.v.soloIng); })); })) continue;
      if (k + 1 < pz.length && /^(?:no|anzi)(?: |$)/.test(frase(k + 1))) continue; via(k);
    }
    // «cinque margherite | ma due senza mozzarella | tre margherite e due senza mozzarella | esatto»: lei fa la sottrazione. Tre più due fa le cinque di prima, e le due erano quelle (30/12/2026)
    for (k = 1; k < pz.length; k++) {
      if (veri9(k).length !== 1 || !(m = /^(?:(?:quindi|allora|ok|si|sono|perfetto|e) )*\S+ .+? e (\S+) ((?:senza|con|ben|poco|tagliat[ae]|alt[ae]|bianc[ah]e?|baby) ?.*?)(?: (?:giusto|esatto|va bene|ok))*$/.exec(frase(k))) || !(NUM[m[1]] >= 1) || !(numero(k, V9[k][0]) >= 1)) continue;
      var pri8 = gia(k, V9[k][0]), tot8 = pri8 && numero(pri8.k, pri8.v), quel8 = m[2].trim(); if (!tot8 || tot8 !== numero(k, V9[k][0]) + NUM[m[1]]) continue;
      for (j = k - 1; j >= pri8.k; j--) if ((" " + frase(j) + " ").indexOf(" " + m[1] + " " + quel8 + " ") >= 0) { via(k); break; }
    }
    for (k = 1; k + 1 < pz.length; k++) {      // «una stria e due bianche | una stria e due bianche tagliate? | sì, tutte tagliate»: ripete tutto e chiede come le vuole
      w = pz[k]; var come9 = w[w.length - 1]; if (!/^(?:tagliate|normali|intere|bianche|rosse|basse|alte|sottili)$/.test(come9) || w.length < 3 || !/^(?:si|no|tutt[ei]|ok|certo|esatto)(?: |$)/.test(frase(k + 1))) continue;
      for (j = k - 1; j > 0 && vuote(pz[j]); j--) { } var dic9 = nude(w.slice(0, -1)).filter(function (x) { return x !== "e"; }).join(" "), pri9 = nude(pz[j]).filter(function (x) { return x !== "e"; }).join(" "); if ((" " + pri9).slice(-dic9.length - 1) !== " " + dic9 || !veri9(j).length || pz[j].indexOf(come9) >= 0) continue;
      ridetto(k); if (/^no(?: |$)/.test(frase(k + 1)) || /^(?:normali|intere)$/.test(come9)) { if (!veri9(k + 1).length && !conNumeri(k + 1)) via(k + 1); } else if (vuote(pz[k + 1]) || new RegExp("^(?:(?:si|ok|certo|esatto|grazie) )*(?:tutt[ei](?: e (?:due|tre|quattro|cinque))? ?)?(?:" + come9 + ")?$").test(frase(k + 1))) { rifai(k + 1, ["tutte", come9]); }
    }
    for (k = 1; k < pz.length; k++) {      // «una margherita, una margherita con olive, una margherita con wurstel e una con funghi | quattro margherite»: le conta
      var vk8 = veri9(k); if (vk8.length !== 1 || !(quantiQui(k, vk8[0]) >= 3) || nude(pz[k]).length !== 2) continue; for (j = k - 1; j > 0 && vuote(pz[j]); j--) { }
      var conta8 = 0, altro8 = false; pz[j].forEach(function (x, y) { if (NUM[x] != null && !/^(?:sette|otto|nove)$/.test(x)) conta8 += NUM[x]; }); if (veri9(j).filter(function (x) { return pari8(x, vk8[0]); }).length >= 2 && veri9(j).every(function (x) { return pari8(x, vk8[0]); }) && conta8 === quantiQui(k, vk8[0])) ridetto(k);
    }
    for (k = 1; k < pz.length; k++) {      // «due margherite baby | due baby»: ridice solo il numero e come le vuole
      w = nude(pz[k]); if (w.length < 2 || w.length > 3 || NUM[w[0]] == null || veri9(k).length || !DOM_COME.test(w[1])) continue; for (j = k - 1; j > 0 && vuote(pz[j]); j--) { }
      if (V9[j].length && w.every(function (x) { return pz[j].indexOf(x) >= 0; }) && pz[j].join(" ").indexOf(w.slice(1).join(" ")) >= 0) via(k);
    }
    domande.zero = false; domande.diversi = []; domande.soloFine = [];
    for (k = 1; k < pz.length; k++) {
      if (!veri9(k).length) continue;
      var forte9 = /^(?:(?:ok|si|perfetto|bene|benissimo|va|certo|grazie|d'accordo|okay) )*(?:allora|quindi|dunque|ripeto|ricapitol\S*|riepilog\S*)(?: |$)/.test(frase(k)), debole9 = /^(?:ok|okay|perfetto|bene|benissimo|va bene)(?: |$)/.test(frase(k));
      for (j = k - 1; j > 0 && vuote(pz[j]); j--) if (/(?:^| )(?:allora|quindi|dunque)(?: |$)/.test(frase(j))) forte9 = true;
      var evento9 = !veri9(j).length && /(?:^| )(?:alle|per le|per l'|nome|basta|posto|altro|tutto|euro)(?: |$)/.test(frase(j)), daCapo9 = !veri9(k - 1).length && /(?:^| )(?:aspett[ai]|scus[ai]|attimo|dicevo|ripet\S*|come|capito)(?: |$)/.test(frase(k - 1)); if (!forte9 && !debole9 && !evento9 && !daCapo9) continue;
      // quello che c'era prima, una voce per cosa; «un'altra margherita» si somma, la stessa cosa ridetta uguale conta una volta (ma si tiene a mente che erano due)
      var prima9 = []; for (m = 0; m < k; m++) veri9(m).forEach(function (x) {
        var n = quantiQui(m, x), c9 = codaDi(m, x), davanti = pz[m].slice(Math.max(0, x.i - 3), x.i), inPiu = davanti.some(function (z) { return /^(?:altr[aoei]|ancora)$/.test(z); }) || /^(?:e )?(?:anche|aggiung\S*|mi aggiungi|poi anche)(?: |$)/.test(frase(m));
        if (n == null && DOM_ART.test(pz[m][x.i - 1] || "")) return; if (n == null) n = 1;      // («la margherita sei euro»: è un prezzo, non un ordine)
        var stessa = prima9.filter(function (y) { return pari8(x, y.v) && c9.filter(function (z) { return !DOM_VUOTE.test(z); }).every(function (z) { return y.coda.indexOf(z) >= 0; }); })[0];
        if (stessa && inPiu) { stessa.n += n; return; } if (stessa && stessa.n === n) { stessa.volte++; return; } prima9.push({ v: x, n: n, coda: c9, volte: 1, parole: pz[m].slice(x.i, x.f) });
      });
      if (prima9.length < 2) continue;
      var presi9 = [], giro9 = [], zero9 = false, male9 = [], extra9 = null, leggi9 = function (k9, largo) {
        var p9 = pz[k9], y = 0, ult = null, miei = [], vv9 = veri9(k9); while (y < p9.length) {
          var it = vv9.filter(function (z) { return z.i === y; })[0], w9 = p9[y];
          if (it && ult && !it.gusti && quantiQui(k9, it) == null && !DOM_ART.test(p9[y - 1] || "") && p9.slice(it.i, it.f).every(function (z) { return ult.coda.indexOf(z) >= 0; })) { y = it.f; continue; }      // «tonno e cipolla»: la cipolla è sulla tonno
          if (!it) { var cr9 = V9[k9].filter(function (z) { return z.i === y; })[0]; if (cr9 && !(ult && p9.slice(cr9.i, cr9.f).every(function (z) { return ult.coda.indexOf(z) >= 0; }))) it = { i: cr9.i, f: cr9.f, cat: cr9.cat, nomi: cr9.nomi, gen: "" }; }
          if (it) {
            var n = quantiQui(k9, it), nuova = function (z) { return presi9.indexOf(z) < 0 && miei.indexOf(z) < 0; }, libera = function (z) { return nuova(z) && (n == null || n === z.n || (z.volte > 1 && n === z.n * z.volte)); };
            var sua9 = codaDi(k9, it).filter(function (z) { return !DOM_VUOTE.test(z) && !CHIUDE9.test(z); }), pari9l = prima9.filter(function (z) { return pari8(it, z.v) && libera(z); });
            var e9 = pari9l.filter(function (z) { return sua9.length && sua9.every(function (t) { return z.coda.indexOf(t) >= 0; }); })[0] || (sua9.length ? null : pari9l.filter(function (z) { return !z.coda.some(function (t) { return !DOM_VUOTE.test(t); }); })[0]) || pari9l[0];
            // «una margherita con wurstel e patatine» ridetta «una wurstel e patatine», e il contrario: è la stessa pizza
            var parole9n = p9.slice(it.i, it.f); if (!e9 && it.cat === "pizza") e9 = prima9.filter(function (z) { return z.v.nomi[0] === "MARGHERITA" && libera(z) && z.coda.indexOf("con") >= 0 && parole9n.concat(sua9).every(function (t) { return z.coda.indexOf(t) >= 0; }); })[0];
            if (!e9 && it.nomi[0] === "MARGHERITA" && sua9[0] === "con") { e9 = prima9.filter(function (z) { return z.v.cat === "pizza" && libera(z) && sua9.indexOf(z.parole[0]) >= 0 && z.coda.every(function (t) { return DOM_VUOTE.test(t) || sua9.indexOf(t) >= 0; }); })[0]; if (e9) e9.coda = e9.coda.concat(sua9); }
            if (!e9 && famiglia9(it) && (e9 = prima9.filter(function (z) { return famiglia9(z.v) === famiglia9(it) && libera(z); })[0]) && famiglia9(it) === "coca" && it.nomi.indexOf("COCA ZERO") >= 0) zero9 = true;
            // «una diavola… | allora due diavola»: la cosa è quella, il numero no
            if (!e9 && largo && n != null && (e9 = prima9.filter(function (z) { return pari8(it, z.v) && nuova(z); })[0])) male9.push({ e: e9, n: n });
            // una cosa che prima non si era sentita, in fondo alla frase: resta, con la domanda
            if (!e9 && largo && !extra9 && vv9[vv9.length - 1] === it && !prima9.some(function (z) { return pari8(it, z.v); })) { var da9 = y; while (da9 > 0 && (GENERE9.test(p9[da9 - 1]) || NUM[p9[da9 - 1]] != null || DOM_ART.test(p9[da9 - 1]))) da9--; extra9 = { v: it, k: k9 }; return { miei: miei, resto: p9.slice(da9) }; }
            if (!e9) return null; miei.push(e9); ult = e9; y = it.f; if (famiglia9(it) === "coca" && /^(?:normal[ei]|classic[ah]e?)$/.test(p9[y] || "")) { if (e9.v.nomi.indexOf("COCA ZERO") >= 0) zero9 = true; y++; } continue;
          }
          if (ult && /^(?:per|alle|verso|entro|all')$/.test(w9) && (NUM[p9[y + 1]] != null || /^(?:le|l'|un'|un|una)$/.test(p9[y + 1] || ""))) return { miei: miei, resto: p9.slice(y) };
          if (DOM_VUOTE.test(w9) || DOM_ART.test(w9) || NUM[w9] != null || GENERE9.test(w9) || CHIUDE9.test(w9) || (ult && ult.coda.indexOf(w9) >= 0)) { y++; continue; }
          return null;
        }
        return { miei: miei, resto: [] };
      };
      for (m = k; m < pz.length; m++) {
        if (!veri9(m).length) { if (vuote(pz[m]) || pz[m].every(function (x) { return DOM_VUOTE.test(x) || CHIUDE9.test(x); })) continue; break; }
        if (m > k && (/^(?:e )?(?:anche|ancora|no|anzi|aggiung\S*|vorrei|volevo|altr[aoei]|mancan?o?|manca)(?: |$)/.test(frase(m)) || /(?:^| )(?:pero|al posto|invece|anzi|cambi\S*|togli\S*|leva\S*)(?: |$)/.test(frase(m)))) break;      // («…e una marinara, a posto | sì»: chiude, non cambia niente)
        var m0 = male9.length, x0 = extra9; g = leggi9(m, forte9 || evento9); if (!g) { male9.length = m0; extra9 = x0; break; } g.miei.forEach(function (z) { presi9.push(z); }); giro9.push({ k: m, resto: g.resto }); if (g.resto.length) { m++; break; }
      }
      var tenute9 = presi9, giuste8 = presi9.length - male9.length, T9 = prima9.length, manca9 = prima9.filter(function (z) { return tenute9.indexOf(z) < 0; });
      // «…per le nove | ok, una patatine | ok, ciao»: una porzione già detta, ripetuta da lei per ultima
      var sola9 = presi9.length === 1 && !male9.length && !extra9 && (forte9 || debole9) && evento9 && (presi9[0].v.cat === "fritto" || /^PATATINE/.test(presi9[0].v.nomi[0])) && giro9.length === 1 && !giro9[0].resto.length && !pz.slice(giro9[0].k + 1).some(function (x, y) { return veri9(giro9[0].k + 1 + y).length; });
      if (sola9) { ridetto(giro9[0].k); continue; }
      if (presi9.length < 2 && !(extra9 && presi9.length)) continue;
      if (extra9 && (manca9.length || male9.length || presi9.length < 2)) continue; if (male9.length && (male9.length > Math.max(1, Math.floor(T9 / 3)) || manca9.length > 1 || !giuste8)) continue;
      if (!(!manca9.length || (T9 >= 3 && manca9.length <= 1) || (forte9 && !male9.length))) continue; if (daCapo9 && !forte9 && !debole9 && !evento9 && manca9.length) continue;
      while (m < pz.length && vuote(pz[m])) m++; var dopo9 = m < pz.length ? veri9(m) : [], poi9 = m < pz.length ? frase(m) : "";
      if (/^(?:(?:si|ok|ah|eh|scusa) )*(?:no|anzi|non)(?: |$)/.test(poi9)) {
        if (!dopo9.length) continue;      // «no, due»: parla dell'ultima cosa detta da lei. Deve vedere tutto anche chi legge
        // «allora due diavola | no, una diavola»: corregge proprio il numero che non tornava
        var suo9 = dopo9.length === 1 && male9.filter(function (z) { return pari8(z.e.v, dopo9[0]); })[0];
        if (suo9 && pz[m].every(function (x, y) { return (y >= dopo9[0].i && y < dopo9[0].f) || DOM_VUOTE.test(x) || DOM_ART.test(x) || NUM[x] != null || GENERE9.test(x) || /^(?:solo|sola|una|scusa|e'|soltanto)$/.test(x) || suo9.e.coda.indexOf(x) >= 0; })) {
          var n9 = quantiQui(m, dopo9[0]); if (n9 == null || n9 === suo9.e.n) male9.splice(male9.indexOf(suo9), 1); else suo9.n = n9;
          giro9.push({ k: m, resto: [] }); m++;
        }
      }
      // «manca la diavola», «e anche due fanta»: è quella che lei aveva saltato
      if (manca9.length && dopo9.length === 1 && /^(?:(?:si|ok|ah|eh|scusa) )*(?:manca|mancano|mancava|e|anche|piu|e poi)(?: |$)/.test(poi9)) {
        var persa9 = manca9.filter(function (z) { var n = quantiQui(m, dopo9[0]); return pari8(z.v, dopo9[0]) && (n == null || n === z.n); })[0];
        if (persa9 && pz[m].every(function (x, y) { return (y >= dopo9[0].i && y < dopo9[0].f) || DOM_VUOTE.test(x) || DOM_ART.test(x) || NUM[x] != null || GENERE9.test(x) || /^(?:manca|mancano|mancava|anche|piu)$/.test(x) || persa9.coda.indexOf(x) >= 0; })) { giro9.push({ k: m, resto: [] }); manca9.splice(manca9.indexOf(persa9), 1); m++; }
      }
      // «…e una diavola | sì, e una diavola»: lui conferma l'ultima
      for (; m < pz.length && veri9(m).length && /^(?:(?:ah|eh|oh) )?(?:si|ok|esatto|giusto|certo|perfetto)(?: |$)/.test(frase(m)); m++) { presi9 = []; g = leggi9(m, false); if (!g || g.resto.length) break; giro9.push({ k: m, resto: [] }); }
      if (forte9 && manca9.length === 1 && manca9[0].v.cat !== "bevanda" && !pz.slice(0, k).some(function (x) { return x.indexOf("metro") >= 0 || x.indexOf("metri") >= 0; })) domande.saltata = manca9[0].v.nomi;
      male9.forEach(function (z) { domande.diversi.push({ nomi: z.e.v.nomi, era: z.e.n, n: z.n }); }); if (extra9) domande.soloFine.push(extra9.v.nomi);
      giro9.forEach(function (x) { ridetto(x.k); if (x.resto.length) rifai(x.k, x.resto); }); if (zero9) domande.zero = true; k = giro9[giro9.length - 1].k;
    }
    // «i due dodi in menù con due coche, il veggie da solo»: due riferimenti nella stessa frase si guardano uno per volta
    for (k = pz.length - 1; k >= 0; k--) for (j = V9[k].length - 1; j > 0; j--) {
      v = V9[k][j]; q = v.i - 1; if (v.cat !== "burger") continue; if (NUM[pz[k][q]] >= 2) q--;
      if (q > 0 && /^(?:i|gli|il|la|lo|l')$/.test(pz[k][q]) && !/^(?:o|con|senza|di|per|a|da|su|come|anche)$/.test(pz[k][q - 1]) && gia(k, v)) { var ta = q; if (/^(?:e|poi|invece)$/.test(pz[k][q - 1])) ta--; if (!ta) continue; pz.splice(k + 1, 0, pz[k].slice(q)); V9.splice(k + 1, 0, vociIn(pz[k + 1])); rifai(k, pz[k].slice(0, ta)); break; }
    }
    // «per quante persone è un mezzo metro? | eh, due | allora facciamone uno cotto e funghi»: quell'«uno» è il mezzo metro, e la domanda non ne ordinava un altro
    for (k = 0; k < pz.length; k++) {
      if (!/mezzo metro|mezzi metri|al metro/.test(frase(k)) || V9[k].length || !/(?:quant|come|cosa|costa|viene|funziona|sarebbe|fate|avete|grande|prezzo|euro)|^(?:(?:ok|allora|guarda|si) )*(?:il|i|gli) mezz[oi] metr[oi]/.test(frase(k))) continue;
      for (m = k + 1; m < pz.length && m <= k + 4; m++) {
        var t9 = " " + frase(m) + " ", r9 = / (?:(?:ne|me ne) (?:prendo|prendiamo|faccio|facciamo|vorrei|voglio|vogliamo|fai|fa|dai|prepari|ordino)|facciamone|fammene|fanne|dammene|preparamene|mettimene) (uno|un|due|tre) (?=\S)/.exec(t9);
        if (r9) { rifai(m, (t9.slice(0, r9.index) + (NUM[r9[1]] === 1 ? " un mezzo metro " : " " + r9[1] + " mezzi metri ") + t9.slice(r9.index + r9[0].length)).trim().split(" ")); for (j = k; j < m; j++) if (!V9[j].length && /mezzo metro|mezzi metri|al metro/.test(frase(j))) via(j); break; }
        if (V9[m].length) break;
      }
    }
    // «quanto costa la capricciosa? | nove euro | e la quattro stagioni? | nove anche»: chiede il prezzo anche di quella
    for (k = 2; k + 1 < pz.length; k++) {
      if (!V9[k].length || conNumeri(k) || !/^(?:(?:e|ok|invece|mentre|allora) )*(?:la|il|le|i|gli|lo|l') /.test(frase(k)) || !(/(?:^| )(?:euro|costa|costano|viene|vengono)(?: |$)|^(?:sei|sette|otto|nove|dieci|undici|dodici)(?: e (?:mezzo|cinquanta))?$/.test(frase(k - 1)) && !V9[k - 1].length || /^(?:(?:anche|sempre|quella|lei|costa|viene) )*(?:sei|sette|otto|nove|dieci|undici|dodici)(?: (?:euro|e mezzo|e cinquanta))*$/.test(frase(k + 1)))) continue;
      for (j = k - 2; j >= 0 && j >= k - 7 && !/(?:^| )(?:quanto|quant'|prezzo|costa|costano|viene|vengono)(?: |$)/.test(frase(j)); j--) { } if (j < 0 || j < k - 7) continue;
      if (!V9[k + 1].length && /^(?:(?:anche|sempre|pure|uguale|quella|lei|costa|viene|sono) )*(?:(?:sei|sette|otto|nove|dieci|undici|dodici|quattro|cinque|tre)(?: (?:e )?(?:mezzo|cinquanta))?(?: euro)?(?: (?:e )?(?:mezzo|cinquanta))?(?: (?:anche|uguale|sempre|pure|quella|lei))*|uguale|lo stesso|stesso prezzo|la stessa cosa|anche(?: quella| lei)?)$/.test(frase(k + 1))) { via(k); via(k + 1); }
    }
    // «quanto capricciosa | nove euro»: il prezzo, detto e sentito in fretta
    for (k = 0; k + 1 < pz.length; k++) if (V9[k].length === 1 && /^(?:(?:e|ma|scusa|scusi|senta|ciao|buonasera|buongiorno) )*(?:quanto|quant'|quanta)(?: |$)/.test(frase(k)) && !conNumeri(k) && !V9[k + 1].length && /^(?:(?:sono|costa|viene|la|fa) )*(?:cinque|sei|sette|otto|nove|dieci|undici|dodici)(?: e (?:mezzo|cinquanta))? euro/.test(frase(k + 1))) { via(k); via(k + 1); }
    // «quanto viene la capricciosa? | nove euro | allora due e una margherita»: le due sono quelle di cui ha chiesto
    for (k = 1; k < pz.length; k++) {
      for (q = 0; q < pz[k].length && NUM[pz[k][q]] == null && (DOM_VUOTE.test(pz[k][q]) || /^(?:fammene|fanne|dammene|mettine|mettimene|facciamone|preparamene|ne|me|mi|ce|prendo|prendiamo|fai|fa|dai|vorrei|voglio|vogliamo)$/.test(pz[k][q])); q++) { }
      if (NUM[pz[k][q]] == null || !(pz[k][q + 1] === "e" && NUM[pz[k][q + 2]] != null && V9[k].some(function (x) { return x.i === q + 3; })) || (q && /^(?:le|alle|all'|ore)$/.test(pz[k][q - 1]))) continue;
      for (j = k - 1; j >= 0 && j >= k - 3; j--) if (V9[j].length) break;
      if (j >= 0 && V9[j] && V9[j].length === 1 && /(?:^| )(?:quanto|quant'|prezzo|costa|costano|viene|vengono|avete|fate|c' e|ci sono|cosa c'|com' e)(?: |$)/.test(pz[j].slice(0, V9[j][0].i).join(" ")) && numero(j, V9[j][0]) == null) rifai(k, pz[k].slice(0, q + 1).concat(pz[j].slice(V9[j][0].i, V9[j][0].f), pz[k].slice(q + 1)));
    }
    for (k = 0; k < pz.length; k++) {
      // «un dodi e un chicken, tutti e due con patatine»: una porzione a testa
      var bur9 = V9[k].filter(function (x) { return x.cat === "burger"; }), tb9 = bur9.reduce(function (n, x) { return n + (numero(k, x) || 1); }, 0);
      if (bur9.length && tb9 >= 2 && UNITA9[tb9]) { var s9 = (" " + frase(k) + " ").replace(/ (?:(?:in|col|con) menu )?(?:tutt[ie](?: e (?:due|tre|quattro|cinque))?|entramb[ie]|tutti quanti) (?:in menu )?(?:con|coi) (?:le )?patatin[ae](?: fritt[ae])?(?: e (?:la )?(coca|fanta|sprite)(?= ))?(?= )/, function (m, b) { return " con " + UNITA9[tb9] + " patatine" + (b ? " e " + UNITA9[tb9] + " " + b : ""); }).trim(); if (s9 !== frase(k)) rifai(k, s9.split(" ")); }
      if (!bur9.length && k && (m = /^(?:(?:ok|si|e|allora) )*(?:(?:in|col|con) menu )?(?:tutt[ie](?: e (?:due|tre|quattro|cinque))?|entramb[ie]|tutti quanti) (?:in menu )?(?:con|coi) (?:le )?patatin[ae](?: fritt[ae])?( e .*)?$/.exec(frase(k)))) {
        for (q = k - 1; q > 0 && q >= k - 3 && !V9[q].length; q--) { }      // («due chicken | uno senza pomodoro | tutti e due in menù con patatine e coca»)
        var b8 = V9[q].filter(function (x) { return x.cat === "burger"; }), n8 = b8.reduce(function (n, x) { return n + (numero(q, x) || 1); }, 0);
        if (b8.length && b8.length === V9[q].length && n8 >= 2 && UNITA9[n8]) rifai(k, ("con " + UNITA9[n8] + " patatine" + (m[1] || "").replace(/^ e (?:la )?(coca|coca zero|fanta|sprite)$/, " e " + UNITA9[n8] + " $1")).split(" "));
      }
      // «le patatine a tutti e due? | sì», «patatine per tutti? | no, solo per il chicken»: la domanda e la risposta, le patatine (o i menù) c'erano già
      if (k && /^(?:(?:ok|allora|e|quindi|si|le|con|vuole|vuoi|anche|metto|facciamo) )*patatin[ae](?: fritt[ae])? (?:a|per|con|su|in) (?:tutt[ie]|entramb[ie])(?: e (?:due|tre|quattro|cinque))?$/.test(frase(k)) && pz.slice(0, k).some(function (x) { return /(?:^| )(?:patatin[ae]|menu)(?: |$)/.test(x.join(" ")); })) {
        var menu9 = pz.slice(0, k).some(function (x) { return /(?:^| )patatin[ae](?: |$)/.test(x.join(" ")); }) ? null : /(?:^| )(due|tre|quattro|cinque|sei) menu(?: |$)/.exec(pz.slice(0, k).map(function (x) { return x.join(" "); }).join(" "));
        if (menu9) rifai(k, [menu9[1], "patatine", "fritte"]); else via(k); if (k + 1 < pz.length && V9[k + 1].length === 1 && /^(?:no )?(?:solo|soltanto) (?:(?:per|con|al|a|nel|sul|a fianco del) )?(?:(?:il|la|l') )?$/.test(pz[k + 1].slice(0, V9[k + 1][0].i).join(" ") + " ") && vuote(pz[k + 1].slice(V9[k + 1][0].f).filter(function (x) { return x !== "burger"; }))) via(k + 1);
      }
      // «sei tagliate | no | intere»: «le vuoi tagliate?» sentito male. Un numero seguito da un no secco non ne taglia nessuna (30/12/2026)
      if (k + 1 < pz.length && /^(?:(?:ok|allora|e|le|la|te|ve) )*(?:un|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci) tagliat[aei]$/.test(frase(k)) && !V9[k].length) {
        var q29 = 0, n29 = NUM[pz[k][pz[k].length - 2]]; for (j = 0; j < k; j++) V9[j].forEach(function (x) { if (/^(?:pizza|calzone|mezzometro)$/.test(x.cat)) q29 += numero(j, x) || 1; });
        if (/^no$/.test(frase(k + 1)) && k + 2 < pz.length && /^tutt[ei](?: (?:e (?:due|tre|quattro|cinque)|grazie))*$/.test(frase(k + 2))) { rifai(k, ["tutte", "tagliate"]); via(k + 1); via(k + 2); }
        else if (/^(?:no|intere|intera)(?: (?:no|grazie|intere|intera|va|bene|cosi|normali|normale))*$/.test(frase(k + 1))) rifai(k, ["le", "vuoi", "tagliate"]);
        else if (n29 > q29 && q29 && /^(?:si|certo|ok|esatto|tutte|perfetto)(?: |$)/.test(frase(k + 1)) && !V9[k + 1].length) rifai(k, ["tutte", "tagliate"]);
      }
      // «tagliate? | no, intere»
      if (k + 1 < pz.length && /^(?:(?:ok|allora|e|le|la|te|ve|gia|vuole|vuoi|volete|si) )*(?:tagliat[aei]|taglio|tagliamo)$/.test(frase(k)) && /^(?:no|(?:(?:no|ok|grazie|anzi) )*(?:intere|intera|interi|intero)|non serve|non importa)(?: |$)/.test(frase(k + 1)) && !V9[k + 1].length) { via(k); rifai(k + 1, pz[k + 1].filter(function (x) { return !/^inter[aeio]$/.test(x); })); }
      if (k + 1 < pz.length && /^(?:(?:ok|allora|e|le|la|te|ve|gia|vuole|vuoi|volete|si) )*(?:tagliat[aei]|taglio|tagliamo)$/.test(frase(k)) && /^(?:(?:si|ok|certo|grazie) )*tutt[ei](?: (?:e (?:due|tre|quattro|cinque)|grazie|si|quante))*$/.test(frase(k + 1))) { rifai(k, ["tutte", "tagliate"]); via(k + 1); }
      // «due pizze, una con funghi e l'altra con funghi e salsiccia»
      if (/ (?:una|uno) .* e l' altr[ao] /.test(" " + frase(k) + " ") && V9[k].length >= 2) { s9 = (" " + frase(k) + " ").replace(/ e l' altr([ao]) (?!no |si |uguale |senza |ben )/, function (m, x) { return x === "a" ? " e una " : " e uno "; }).trim(); if (s9 !== frase(k)) rifai(k, s9.split(" ")); }
      // «una crudo, rucola e grana | grana a scaglie? | sì»
      m = /^(?:(?:ok|la|il|le) )*(grana a scaglie|scaglie di grana)$/.exec(frase(k)); if (m && k && /(?:^| )grana$/.test(frase(k - 1))) { rifai(k - 1, pz[k - 1].slice(0, -1).concat(m[1].split(" "))); via(k); }
      // «due margherite | e poi una con wurstel e patatine»: «poi» comincia una cosa nuova (30/12/2026: spariva una margherita, zitto)
      for (j = 0; j < V9[k].length; j++) {
        v = V9[k][j]; q = v.i - 1; w = pz[k]; if (v.cat !== "pizza") continue; if (DOM_ART.test(w[q])) q--; if (!/^(?:con|coi|col)$/.test(w[q]) || !/^(?:una|due|tre|quattro|cinque)$/.test(w[q - 1]) || w[q - 2] !== "poi") continue;
        var pri7 = null; for (var a7 = k; a7 >= 0 && !pri7; a7--) pri7 = V9[a7].filter(function (x) { return x.cat !== "bevanda" && !(a7 === k && x.i >= v.i); }).pop() || null; if (!pri7 || !/^(?:pizza|calzone)$/.test(pri7.cat)) continue;
        rifai(k, w.slice(0, q).concat(w.slice(v.i))); j = -1;
      }
      // «due pizze con la salsiccia… e una col gorgonzola»: la prima ha già il suo nome, la seconda è un'altra pizza. (Con le margherite resta la domanda: «è una delle due, o un'altra?»)
      for (j = 0; j < V9[k].length; j++) {
        v = V9[k][j]; q = v.i - 1; w = pz[k]; if (v.cat !== "pizza") continue; if (DOM_ART.test(w[q])) q--; if (!/^(?:con|coi|col)$/.test(w[q]) || w[q - 1] !== "una" || w[q - 2] !== "e" || (w[v.f] && !/^(?:e|per|poi|una|due|tre|alle|grazie|basta)$/.test(w[v.f]))) continue;
        var pri8 = null; for (var a8 = k; a8 >= 0 && !pri8; a8--) pri8 = V9[a8].filter(function (x) { return x.cat !== "bevanda" && !(a8 === k && x.i >= v.i); }).pop() || null; if (!pri8 || pri8.cat !== "pizza" || /^(?:MARGHERITA|BIANCA|ROSSA)$/.test(pri8.nomi[0]) || stesso(pri8, v)) continue; a8++; if (NUM[pz[a8][pri8.i - 1]] == null && !/(?:^| )(?:due|tre|quattro|cinque|sei) pizze (?:con|col|coi)(?: (?:la|il|le|i|gli|l'))?$/.test(pz[a8].slice(0, pri8.i).join(" "))) continue; if (!/^(?:SALSICCIA|WURSTEL|COTTO|CRUDO|SPECK|FUNGHI|GORGONZOLA|TONNO|BUFALA|PORCINI|CARCIOFI|OLIVE|PATATINE)$/.test(pri8.nomi[0]) || !/^(?:SALSICCIA|WURSTEL|COTTO|CRUDO|SPECK|FUNGHI|GORGONZOLA|TONNO|BUFALA|PORCINI|CARCIOFI|OLIVE|PATATINE)$/.test(v.nomi[0])) continue;
        rifai(k, w.slice(0, q).concat(w.slice(v.i))); j = -1;
      }
      // «due margherite e una con le verdure grigliate»: non è una delle due, è un'altra pizza (i burger «uno con patatine» no)
      var annuncio9 = /(?:^| )(due|tre|quattro|cinque|sei|sette|otto|nove|dieci) pizze(?: |$)/.exec(pz.slice(0, k + 1).map(function (x) { return x.join(" "); }).join(" ")), pizze9 = 0;
      if (annuncio9) V9.slice(0, k + 1).forEach(function (l, y) { l.forEach(function (x) { if (x.cat !== "pizza") return; var qx = x.i - 1; if (DOM_ART.test(pz[y][qx])) qx--; if (/^(?:con|coi|col|alla|alle|al|ai)$/.test(pz[y][qx])) qx--; if (NUM[pz[y][qx]] != null) pizze9 += NUM[pz[y][qx]]; }); });
      if (annuncio9 && NUM[annuncio9[1]] === pizze9) for (j = 0; j < V9[k].length; j++) {
        v = V9[k][j]; q = v.i - 1; w = pz[k]; if (v.cat !== "pizza") continue; if (DOM_ART.test(w[q])) q--;
        if (/^(?:con|coi|col|alla|alle|al|ai)$/.test(w[q]) && /^(?:una|due|tre|quattro|cinque)$/.test(w[q - 1]) && w[q - 2] === "e" && !/^tutt[ie]$/.test(w[q - 3] || "") && j && V9[k][j - 1].cat === "pizza" && V9[k][j - 1].f <= q - 1 && numero(k, V9[k][j - 1]) != null) { rifai(k, w.slice(0, q).concat(w.slice(v.i))); j = -1; }
      }
    }
    for (k = 0; k < pz.length; k++) {
      var f9 = frase(k), poi7 = k + 1 < pz.length ? frase(k + 1) : "";
      // «la quattro stagioni è uguale», «com'è la capricciosa?»: ne parlano, non la ordinano
      if (V9[k].length === 1 && !conNumeri(k) && DOM_ART.test(pz[k][V9[k][0].i - 1] || "") && /^(?:non (?:c' e|ce l' (?:ho|abbiamo|avete))|c' e ancora|ce l' avete|esiste|(?:e'?|sono|sarebbe|ha|hanno|viene|vengono|costa|costano) ?(?:uguale|uguali|simile|simili|buona|buone|buono|buoni|come|piccante|piccanti|la stessa|lo stesso|quella|quello|quale|quanto|cosa|dentro|sopra|$))/.test(pz[k].slice(V9[k][0].f).join(" ")) && !(k && /non (?:ce l'|c' e)/.test(f9) && V9[k - 1].some(function (x) { return stesso(x, V9[k][0]); }))) { via(k); continue; }
      // «margherita? | sì, margherita con poco pomodoro»: la dice lei, e lui la dice meglio
      if (V9[k].length === 1 && !conNumeri(k) && nude(pz[k]).length === V9[k][0].f - V9[k][0].i && k + 1 < pz.length && V9[k + 1].length === 1 && stesso(V9[k + 1][0], V9[k][0]) && /^(?:si|ok|certo|esatto)$/.test(pz[k + 1][0]) && vuote(pz[k + 1].slice(0, V9[k + 1][0].i)) && nude(pz[k + 1].slice(V9[k + 1][0].f)).length) { via(k); continue; }
      // «menù? | no, solo il panino» · «in menù? | uno in menù e uno no | quale? | il dodi con patatine e coca»
      if (/^(?:(?:ok|e|li|le|lo|si|allora|vuoi|vuole|volete|fai|facciamo|in|con|al|il) )*menu$/.test(f9) && /^(?:no(?: |$)|(?:uno|una|un) (?:in|con|col|si) ?(?:il )?(?:menu )?e (?:uno|una|l' altr[oa]) (?:no|senza|solo|normale|da solo)|sol[oa] (?:il |i )?panin)/.test(poi7) && !V9[k + 1].length) { via(k); if (!/burger|hamburger/.test(poi7)) via(k + 1); if (k + 2 < pz.length && /^(?:(?:ok|e|allora) )*qual[ei](?: |$)/.test(frase(k + 2)) && !V9[k + 2].length) via(k + 2); continue; }
      // «nome? | crostini»: dopo «nome?» una parola sola è una persona (Cristina), non un ingrediente
      if (k && /(?:^| )(?:nome|cognome|chiami|chiama)$/.test(frase(k - 1)) && nude(pz[k]).length === 1 && !conNumeri(k) && trova(nude(pz[k]), 0).length && trova(nude(pz[k]), 0).every(function (x) { return !x.v || x.v.soloIng; }) && !NOMI_VERI[nude(pz[k])[0]]) { via(k); if (k + 1 < pz.length && /^(?:(?:ok|ciao|va|bene|perfetto|grazie|allora) )+\S+(?: (?:a dopo|ciao|grazie|a|dopo))*$/.test(poi7) && poi7.indexOf(nude(f9.split(" "))[0]) >= 0) rifai(k + 1, pz[k + 1].filter(function (x) { return x !== nude(f9.split(" "))[0]; })); continue; }
      // «due classic, uno con patatine e uno senza»
      if ((m = /^(.*?)(?:^| )(un[oa]) (?:con|in) ((?:la |il |le |i |gli |lo |l' ?)?(\S+)) e (un[oa]) senza$/.exec(f9)) && diSuo9(k, m[4])) { rifai(k, ((m[1] ? m[1] + " " : "") + m[2] + " normale e " + m[5] + " senza " + m[3]).split(" ")); f9 = frase(k); }
      if (/(?:^| )(un[oa]) (?:con|in) .+ e un[oa] senza$/.test(f9)) { rifai(k, pz[k].slice(0, -1).concat("normale")); f9 = frase(k); }
      // «vorrei una pizza metà e metà, si può?»: è una domanda · «salse? | maionese e ketchup»: anche quella
      if (!V9[k].length && /(?:^| )(?:una|la|le|due) pizz[ae] (?:meta e meta|con due gusti|divis[ae] (?:in due|a meta))(?: |$)/.test(f9)) { via(k); continue; }
      if (/^(?:(?:ok|vuole|vuoi|volete|le|con|anche|delle|metto|qualche) )*sals[ae]$/.test(f9) && k && !/^(?:senza|con|e|di|poca|piu|altra|doppia|della|la)$/.test(pz[k - 1][pz[k - 1].length - 1] || "")) { via(k); continue; }
      // «una speck e brie | il brie non ce l'ho | allora speck e zola»: quello che manca si toglie, e la pizza ridetta è la stessa
      if (k && !V9[k].length && /^(?:(?:ok|allora|quindi|si) )*(?:due|tre|quattro) mezzi metri$/.test(f9) && pz.slice(0, k).map(function (x) { return x.join(" "); }).join(" | ").split("mezzo metro").length - 1 === NUM[pz[k][pz[k].length - 3]]) { via(k); continue; }      // li ha contati lei
      m = k && !V9[k].length ? /^(?:(?:il|la|lo|i|le|gli) )?(\S{4,}) (?:no|non ce l' ho|non c' e)$/.exec(f9) : null;
      if (!(m && V9[k - 1].length && !trova([m[1]], 0).length)) m = k ? /^(?:(?:no|guarda|eh|ah|mi|dispiace|purtroppo|pero) )*(?:il|la|lo|l'|i|le|gli) (.+?) (?:non (?:ce )?(?:l'|la|lo|le|li|ne|c') ?(?:ho|abbiamo|e'?|e)(?: piu)?|(?:e'?|sono) finit[aoei]|(?:l'|le|li) ho finit[aoei]|(?:l'|le|li) abbiamo finit[aoei])$/.exec(f9) : null;
      if (!m && k) m = /^(?:(?:no|guarda|eh|ah|mi|dispiace|purtroppo|pero|scusa) )*(?:non (?:abbiamo|ho|c' e|teniamo|usiamo)|niente|siamo senza|(?:e'?|ho|abbiamo) finito) (?:piu )?(?:(?:il|la|lo|l'|i|le|gli) )?((?!\|)\S+(?: \S+)?)$/.exec(f9); if (m && !(" " + frase(k - 1) + " ").match(new RegExp(" (?:e|con|con il|con la|con le|con i|al|alla|ai) " + m[1].replace(/[^a-z ']/g, "") + " "))) m = m[0] === f9 && /^(?:(?:no|guarda|eh|ah|mi|dispiace|purtroppo|pero|scusa) )*(?:non (?:abbiamo|ho|c' e|teniamo|usiamo)|niente|siamo senza|(?:e'?|ho|abbiamo) finito) /.test(f9) ? null : m;
      if (m && V9[k - 1].length) {
        var pr6 = " " + frase(k - 1) + " ", cosa6 = m[1].replace(/[^a-z ']/g, ""), via6 = pr6.replace(new RegExp(" (?:e|con|con il|con la|con le|con i|al|alla|ai) " + cosa6 + "(?= )"), "");
        // «…e una mare e monti | la mare e monti non ce l'abbiamo»: una pizza che qui non esiste (di quelle che esistono si chiede: «è finita?»)
        if (via6 === pr6 && cosa6.length > 5 && !cosa6.split(" ").some(function (x, y, l) { return CATEGORIA[x] || trova(l, y).length; })) via6 = pr6.replace(new RegExp(" (?:e |ed )?(?:un|una|uno|due|tre|quattro|cinque) " + cosa6 + "(?= (?:e )?(?:$|(?:un|una|uno|due|tre|quattro|cinque) ))"), "");
        if (via6 !== pr6) {
          rifai(k - 1, via6.trim().split(" ")); via(k); var ult6 = V9[k - 1][V9[k - 1].length - 1], pz6 = k + 1 < pz.length ? nude(pz[k + 1]) : [], v6 = vociIn(pz6)[0];
          if (ult6 && v6 && v6.i === 0 && stesso(v6, ult6) && /^(?:e|con|senza)$/.test(pz6[v6.f] || "") && ult6.f === pz[k - 1].length) { rifai(k - 1, pz[k - 1].concat(pz6.slice(v6.f))); via(k + 1); }
          continue;
        }
      }
      // «una margherita senza lattosio si può fare? | no | senza lattosio no, mi dispiace | allora una marinara»: quella chiesta non c'è, e ne prende un'altra (30/12/2026)
      if (k && V9[k - 1].length === 1 && !V9[k].length && /^(?:(?:eh|ah|guarda|guardi|mi|dispiace|purtroppo) )*no(?: |$)/.test(f9) &&
          /(?:^| )(?:si (?:puo|riesce|potrebbe)|riuscite|riesci|potete|puoi|la fate|le fate|la fai|fate|e possibile|avete|c' e|hai)(?: |$)/.test(frase(k - 1))) {
        for (m = k + 1; m < pz.length && m <= k + 4 && !V9[m].length; m++) { }
        var rif7 = pz.slice(k, m).map(function (x) { return x.join(" "); }).join(" ");
        if (m < pz.length && V9[m].length && /(?:^| )(?:non|dispiace|purtroppo|finit[aoei])(?: |$)|(?:^| )no .*(?:^| )no(?: |$)/.test(rif7) && /^(?:(?:ah|ok|va bene|bene|si) )*(?:allora|facciamo|prendo|dammi|fammi|mettimi|fai)(?: |$)/.test(frase(m)) && V9[m].every(function (x) { return numero(m, x) != null; })) { via(k - 1); for (j = k; j < m; j++) via(j); continue; }
      }
      // lo stesso quando della domanda si è perso «si può fare»: «una margherita senza | bufale | no, senza lattosio no, mi dispiace | (allora) una marinara…» (30/12/2026)
      if (k && !V9[k].length && /^(?:(?:eh|ah|guarda|guardi|ok) )*(?:no|mi dispiace|purtroppo)(?: |$)/.test(f9) && /(?:^| )(?:dispiace|purtroppo)(?: |$)/.test(f9) && /(?:^| )senza (?:lattosio|glutine|\S+ no)(?: |$)/.test(f9)) {
        var conNumeri7 = function (y) { return pz[y].slice(pz[y].indexOf("senza")).some(function (x) { return NUM[x] != null; }); };      // («…senza X e una diavola»: dopo ce n'è un'altra)
        j = k - 1; if (k > 1 && /(?:^| )senza$/.test(frase(k - 2)) && pz[j].length <= 2) j = k - 2; else while (j > 0 && j > k - 3 && !V9[j].length) j--;
        if (/(?:^| )senza(?: |$)/.test(frase(j)) && V9[j].length && V9[j].filter(function (x) { return x.i < pz[j].indexOf("senza"); }).length === 1 && V9[j].length <= 2 && !conNumeri7(j)) {
          for (m = k + 1; m < pz.length && m <= k + 4 && !V9[m].length; m++) { } var dopo7 = pz.slice(k + 1, m).map(function (x) { return x.join(" "); }).join(" ");
          if (/(?:^| )(?:normale|lo stesso|va bene cosi|uguale|comunque)(?: |$)/.test(dopo7)) { rifai(j, pz[j].slice(0, pz[j].indexOf("senza"))); for (q = j + 1; q <= k; q++) via(q); continue; }
          if (m < pz.length && V9[m] && V9[m].length) { for (q = j; q <= k; q++) via(q); continue; }
        }
      }
      // «una margherita senza glutine | non la facciamo | allora niente, grazie»
      if (k && /^(?:(?:no|guarda|guardi|eh|mi|dispiace|purtroppo|quella|quelle|quello|quelli) )*(?:non (?:la|lo|le|li) (?:facciamo|abbiamo|fanno|faccio|ho)|non ce (?:l'|la|lo|le|li|ne) ?(?:abbiamo|ho)|non c' e|finit[aoei])/.test(f9) && /(?:^| )(?:niente|lascia|lasci|fa niente|lo stesso|non importa|peccato)(?: |$)/.test(poi7) && V9[k - 1].length === 1) { via(k - 1); continue; }
    }
    // «un calzone farcito, uno normale»: uno normale è un altro calzone
    for (k = 0; k < pz.length; k++) for (j = 0; j < V9[k].length; j++) if (/^CALZONE/.test(V9[k][j].nomi[0]) && !(numero(k, V9[k][j]) >= 2)) { q = V9[k][j].f; if (pz[k][q] === "e") q++; if (/^(?:uno|un|due|tre)$/.test(pz[k][q]) && /^(?:normal[ei]|classic[oi]|semplic[ei]|liscio)$/.test(pz[k][q + 1] || "")) { rifai(k, pz[k].slice(0, q + 1).concat(["calzone"], pz[k].slice(q + 2))); break; } }
    for (k = 0; k < pz.length; k++) {
      w = pz[k]; v = V9[k];
      // «sei salto», «sei fagliate»: era «sì, altro?», «sì, tagliate?». Un sei con dietro una parola che non vuol dire niente non aspetta un prodotto
      if (w.length === 2 && w[0] === "sei" && k && !v.length && !trova(w, 1).length && !CATEGORIA[w[1]] && NUM[w[1]] == null && !/^(?:di|mezz[io]|metr[io]|porzion[ei]|pezz[io]|person[ae]|e|un)$/.test(w[1]) && pz[k + 1] && !vociIn(pz[k + 1]).some(function (x) { return x.i === 0; })) { via(k); continue; }
      if (!v.length) continue;
      var numeri = conNumeri(k);
      // «le olive ascolane no | ho le mozzarelline, le crocchette»: quello che c'è, senza «o». Con l'articolo o dopo un «no», e nessuna era già in comanda (cassa, 30/12/2026)
      m = !numeri && /^(?:(?:no|ok|si|allora|pero|ma|guarda|guardi|eh|mi|dispiace|purtroppo) )*(?:ho|abbiamo|avrei|avremmo|ci sono|c' (?:e|ho)) (?:(?:solo|solamente|anche|ancora|le|i|gli|la|il|lo|l') )*/.exec(frase(k) + " ");
      if (m && m[0].trim().split(" ").length === v[0].i && k && !/^(?:(?:si|ok) )*(?:giusto|esatto|corretto|perfetto)/.test(k + 1 < pz.length ? frase(k + 1) : "") && (/^no(?: |$)|(?:^| )no$|(?:^| )(?:avete|hai|fate|ci sono|c' e|quali|quale|cosa|che)(?: |$)/.test(frase(k - 1)) || /^no /.test(frase(k)) || [k + 1, k + 2].some(function (z) { return z < pz.length && V9[z].some(function (x) { return numero(z, x) != null && v.some(function (y) { return stesso(x, y); }); }); })) && v.every(function (x) { return !gia(k, x); }) && w.slice(v[0].i).every(function (x, y) { return y += v[0].i, DOM_ART.test(x) || DOM_VUOTE.test(x) || /^(?:o|oppure|fritt[aeio]|di|con|come)$/.test(x) || v.some(function (z) { return y >= z.i && y < z.f; }); })) { via(k); continue; }
      // «ho le mozzarelline o le crocchette», «abbiamo coca o fanta»: quello che c'è, da scegliere
      for (j = 0; j + 1 < v.length; j++) {
        var fra = w.slice(v[j].f, v[j + 1].i).filter(function (x) { return !DOM_ART.test(x); }); if (!(fra.length === 1 && /^(?:o|oppure)$/.test(fra[0]))) continue;
        q = v[j].i - 1; while (q >= 0 && (DOM_ART.test(w[q]) || /^(?:solo|anche|ancora|solamente|da|bere)$/.test(w[q]))) q--;
        var offre = q >= 0 && /^(?:ho|abbiamo|avrei|avremmo|sono|faccio|facciamo)$/.test(w[q]) && (w[q] !== "sono" || /^(?:ci|c')$/.test(w[q - 1] || "")) || (q >= 1 && w[q] === "e" && w[q - 1] === "c'");
        // «le crocchette o le mozzarelline? | crocchette»: nessuna delle due era già ordinata, e la risposta dice quale
        var scelta = !offre && !numeri && v.length === 2 && DOM_ART.test(w[v[0].i - 1] || "") && vuote(w.slice(0, v[0].i - 1)) && vuote(w.slice(v[1].f)) && !gia(k, v[0]) && !gia(k, v[1]);
        if (!offre && !scelta) continue;
        if (offre) rifai(k, w.slice(0, w[q] === "sono" || w[q] === "e" ? q - 1 : q).concat(["ok"], w.slice(v[j + 1].f))); else via(k);
        for (m = k + 1; m < pz.length && m <= k + 2; m++) { var r = V9[m][0]; if (r && (stesso(r, v[j]) || stesso(r, v[j + 1])) && pz[m].slice(0, r.i).every(function (x) { return DOM_VUOTE.test(x) || DOM_ART.test(x) || x === "di"; })) { rifai(m, ["una"].concat(pz[m].slice(r.i))); break; } if (r) break; }
        w = pz[k]; v = V9[k]; break;
      }
      if (!v.length) continue;
      if (v.length === 1 && !numeri) {
        g = gia(k, v[0]); var davanti = w.slice(0, v[0].i), dietro = w.slice(v[0].f), art = DOM_ART.test(davanti[davanti.length - 1] || ""); if (art) davanti = davanti.slice(0, -1);
        // «funghi normali»: di quelle già dette · «le margherite normali?»: la domanda (la risposta, «una normale e una alta», si guarda più sotto)
        // (anche se la domanda si è sentita male, «le margherite belli o male? | normali»: la risposta dice che cosa era)
        var risp3 = art && dietro.length && dietro.length <= 5 && pz[k + 1] && !V9[k + 1].length && DOM_COME.test(nude(pz[k + 1])[0] || "") && !dietro.some(function (x) { return NUM[x] != null || /^(?:con|senza|le|alle|su|sulla)$/.test(x); });
        if (g && vuote(davanti) && dietro.length && (risp3 || (DOM_COME.test(dietro[0]) && dietro.slice(1).every(function (x) { return DOM_COME.test(x) || DOM_VUOTE.test(x) || x === "o"; }))) && (art || /^(?:normal[ei]|classic[aeoh]+)$/.test(dietro[0]))) {
          // prima c'era «funghi porcini?» e basta: era la domanda (la «o» in mezzo non si sente)
          if (k - 1 > g.k && V9[k - 1].length === 1 && !conNumeri(k - 1) && vuote(pz[k - 1].slice(0, V9[k - 1][0].i)) && V9[k - 1][0].f === pz[k - 1].length && pz[k - 1].slice(V9[k - 1][0].i).join(" ").indexOf(w.slice(v[0].i, v[0].f).join(" ")) >= 0) via(k - 1);
          // «le margherite baby o normali? | normali ma tagliate»: tagliate sono le margherite, non l'ultima pizza detta (30/12/2026)
          var come3 = [], dove3 = -1;
          for (m = k + 1; m < pz.length && m <= k + 3 && !V9[m].length && dove3 < 0; m++) {
            if (!pz[m].every(function (x) { return DOM_COME.test(x) || DOM_VUOTE.test(x) || /^(?:ben|cott[aei]|poco|tutt[ei]|cosi)$/.test(x); })) break;
            come3 = nude(pz[m]).filter(function (x) { return !/^(?:normal[ei]|classic[aeo]|ma|e|pero|tutt[ei]|cosi)$/.test(x) && !DOM_VUOTE.test(x); }); if (come3.length) dove3 = m;
          }
          // «le margherite tagliate? | sì», «le margherite tagliate, grazie»: se nessuno dice di no, sono tagliate
          if (!come3.length && dove3 < 0 && dietro.indexOf("o") < 0 && !(pz[k + 1] && /^(?:no|normal[ei]|inter[ei])$/.test(nude(pz[k + 1])[0] || pz[k + 1][0]))) come3 = dietro.filter(function (x) { return DOM_COME.test(x) && !/^(?:normal[ei]|classic[aeoh]+)$/.test(x); });
          if (come3.length && come3.every(function (x) { return DOM_COME.test(x) || /^(?:tagliat[aeio]|inter[aeio]|ben|cott[aei]|poco)$/.test(x); }) && pz[g.k][g.v.f] !== "di") { rifai(g.k, pz[g.k].slice(0, g.v.f).concat(come3, pz[g.k].slice(g.v.f))); if (dove3 >= 0) via(dove3); }
          via(k); continue;
        }
        // «tutto margherita?» sul mezzo metro margherita
        if (g && g.k >= k - 2 && /^tutt[oaie]$/.test(davanti[davanti.length - 1] || "") && vuote(davanti.slice(0, -1)) && vuote(dietro)) { via(k); continue; }
        // «con le patatine? | una patatina sola da dividere»: conta la risposta, che ha il numero
        var fritte9 = /^patat(?:in)?[ae]$/.test(w[v[0].i]); if ((fritte9 || /^(?:fritto|bevanda)$/.test(v[0].cat)) && !g && davanti.length && davanti.every(function (x) { return DOM_VUOTE.test(x) || /^(?:con|anche|pure|ci|le|metto|mettiamo|facciamo|gradisce|da|bere)$/.test(x); }) && vuote(dietro)) {
          for (m = k + 1; m < pz.length && m <= k + 2 && !V9[m].length && vuote(pz[m]); m++) { }
          var r2 = V9[m] && V9[m][0]; if (r2 && (stesso(r2, v[0]) || (fritte9 && /^patat(?:in)?[ae]$/.test(pz[m][r2.i]))) && numero(m, r2) != null && vuote(pz[m].slice(0, r2.i - 1))) { via(k); continue; }
        }
      }
      // «i due dodi in menù con le patatine e due coche»: sono i due già detti · «il veggie da solo»: è quello già detto
      if (v[0].cat === "burger") {
        g = gia(k, v[0]); var a9 = v[0].i - 1, n9 = NUM[w[a9]] != null ? NUM[w[a9]] : null; if (n9 != null) a9--;
        if (g && a9 >= 0 && /^(?:i|gli|le|il|la|lo|l')$/.test(w[a9]) && vuote(w.slice(0, a9)) && (n9 == null || n9 === (numero(g.k, g.v) || 1))) {
          var coda = w.slice(v[0].f); if (coda[0] === "burger") coda = coda.slice(1);
          if (!coda.length || coda.indexOf("no") < 0 && coda.every(function (x) { return DOM_VUOTE.test(x) || /^(?:da|panin[oi]|normal[ei]|cosi)$/.test(x); })) { if (coda.length) { via(k); continue; } }
          else if (/^(?:in|con|col|al)$/.test(coda[0]) && (n9 != null || coda[1] === "menu")) { attacca9(g, k, coda); continue; }
        }
      }
    }
    // quello che si dice di un burger già ordinato va messo lì dove era stato detto; e la domanda «in menù?» di prima non serve più
    function attacca9(g, k, coda) {
      var dove = g.v.f + (pz[g.k][g.v.f] === "burger" ? 1 : 0); via(k); rifai(g.k, pz[g.k].slice(0, dove).concat(coda, pz[g.k].slice(dove)));
      for (var m = k - 1; m > g.k; m--) if (/^(?:(?:ok|e|li|le|lo|si|allora|vuoi|vuole|fai|facciamo) )*(?:in|con|col|al) (?:il )?menu$/.test(frase(m))) via(m);
    }
    // «tre funghi | una cotto e funghi ben cotta»: quei funghi sono sulla cotto, non sono le tre di prima
    for (k = 0; k < pz.length; k++) for (j = 1; j < V9[k].length; j++) {
      v = V9[k][j]; var pv9 = V9[k][j - 1]; if (v.cat !== "pizza" || pv9.cat !== "pizza" || pv9.f !== v.i - 1 || pz[k][v.i - 1] !== "e" || numero(k, pv9) == null || /^(?:uno|un)$/.test(pz[k][pv9.i - 1])) continue;
      if (/^(?:ben|cott[ae]|tagliat[ae]|alt[ae]|sottil[ei]|baby|senza|poco)$/.test(pz[k][v.f] || "") && (gia(k, v) || V9[k].slice(0, j - 1).some(function (x) { return stesso(x, v); }))) rifai(k, pz[k].map(function (x, y) { return y === v.i - 1 ? "con" : x; }));
    }
    // «posso aggiungere una margherita? | sì… trovato, aggiunta una margherita»: è lei che dice cosa ha fatto (cassa, 30/12/2026)
    for (k = 1; k < pz.length; k++) {
      m = /^(?:(?:ok|si|perfetto|trovat[oa]|allora|va bene|bene|ecco|fatto) )*aggiunt[aoei] (?=(?:un|una|uno|due|tre|quattro|cinque|sei) )/.exec(frase(k)); if (!m || !V9[k].length || V9[k][0].i !== m[0].trim().split(" ").length + 1) continue;
      if (V9[k].every(function (x) { return !!gia(k, x); })) via(k); else rifai(k, frase(k).replace(/(^| )aggiunt[aoei] /, "$1").split(" "));
    }
    // «due dodi e un classic senza salsa il classic», «una margherita e una diavola, tagliata la margherita»: in fondo dice di quale parlava (30/12/2026)
    for (k = 0; k < pz.length; k++) {
      if (V9[k].length < 2) continue; v = V9[k][V9[k].length - 1]; var pre4 = V9[k][V9[k].length - 2];
      if (v.f !== pz[k].length || !/^(?:il|la|lo|l')$/.test(pz[k][v.i - 1]) || /^(?:e|o|con|poi|anche|per|di|a|oppure|su|come)$/.test(pz[k][v.i - 2] || "")) continue;
      var suo4 = V9[k].slice(0, -1).filter(function (x) { return stesso(x, v); }); if (suo4.length !== 1 || numero(k, suo4[0]) !== 1) continue;
      var come4 = pz[k].slice(pre4.f, v.i - 1); if (!come4.length || !come4.every(function (x, y) { return DOM_COME.test(x) || /^(?:senza|con|poc[ao]|ben|cott[aeo]|tagliat[aeo])$/.test(x) || /^(?:senza|con|poc[ao])$/.test(come4[y - 1] || ""); })) continue;
      if (suo4[0] === pre4) rifai(k, pz[k].slice(0, v.i - 1)); else rifai(k, pz[k].slice(0, suo4[0].f).concat(come4, pz[k].slice(suo4[0].f, pre4.f)));
    }
    // «allora una tonno tonno, basta così»: la seconda è la ragazza che la ridice, senza pausa in mezzo (cassa, 30/12/2026)
    for (k = 0; k < pz.length; k++) for (j = V9[k].length - 1; j > 0; j--) {
      v = V9[k][j]; var pr2 = V9[k][j - 1]; if (v.i === pr2.f && stesso(v, pr2) && pz[k].slice(v.i, v.f).join(" ") === pz[k].slice(pr2.i, pr2.f).join(" ") && numero(k, pr2) != null && !/^(?:al|invece)$/.test(pz[k][v.f] || "")) rifai(k, pz[k].slice(0, v.i).concat(pz[k].slice(v.f)));
    }
    // «due burger con doppia carne | (quali?) | dodi»: gli si dà il nome, con quello che aveva già detto (30/12/2026)
    for (k = 1; k < pz.length; k++) {
      w = nude(pz[k]).filter(function (x) { return !DOM_ART.test(x) && !/^(?:tutt[ei]|e|due|burger)$/.test(x); }); if (V9[k].length !== 1 || V9[k][0].cat !== "burger" || V9[k][0].nomi[0] === "BURGER" || conNumeri(k) || w.join(" ") !== pz[k].slice(V9[k][0].i, V9[k][0].f).filter(function (x) { return x !== "burger"; }).join(" ")) continue;
      for (j = k - 1; j >= 0 && j >= k - 2; j--) {
        q = pz[j].findIndex(function (x, y) { return /^(?:burger|hamburger)$/.test(x) && NUM[pz[j][y - 1]] != null && /^(?:con|senza)$/.test(pz[j][y + 1] || ""); });
        if (q > 0) { rifai(j, pz[j].slice(0, q).concat(w, ["burger"], pz[j].slice(q + 1))); via(k); break; } if (V9[j].some(function (x) { return x.cat === "burger"; })) break;
      }
    }
    // «una quattro stagioni, una cinque stagioni e una amatrice | quattro, cinque e amatrice»: la ragazza le ridice in corto, non sono cinque amatrici (30/12/2026)
    for (k = 1; k < pz.length; k++) {
      if (!pz[k].some(function (x, y) { return /^(?:quattro|cinque)$/.test(x) && !/^(?:stagioni|formaggi)$/.test(pz[k][y + 1] || ""); }) || !V9[k - 1].some(function (x) { return /^(?:4|5) /.test(x.nomi[0]); })) continue;
      w = nude(pz[k]).filter(function (x) { return x !== "e" && !DOM_ART.test(x); }); if (w.length > 1 && w.every(function (x) { return pz[k - 1].indexOf(x) >= 0; }) && w.length < pz[k - 1].length) ridetto(k);
    }
    // «una di patatine | e una di… (non capito)»: un'altra porzione di qualcosa. Non si perde, si chiede quale (cassa, 30/12/2026)
    for (k = 0; k < pz.length; k++) {
      m = /^(.*?)(?:(?:e|poi) )?(una|due|tre) di (\S+)$/.exec(frase(k)); if (!m || NUM[m[3]] != null || DI_PASSAGGIO.test(m[3]) || CONFERMA[m[3]] || /^(?:quell[aeio]|quest[aeio]|cui|loro|noi|voi|ognun[ao]|ciascun[ao]|tutt[oaei]|numero|pizz[ae]|quant[eio]|ogni|fritt[io]|bere)$/.test(m[3]) || trova([m[3]], 0).length) continue;
      var fri5 = function (x) { return x.cat === "fritto" || x.nomi.indexOf("PATATINE") >= 0 || x.nomi.indexOf("PATATE FRITTE") >= 0; };
      if (V9[k].some(fri5) || (k && V9[k - 1].some(fri5) && vuote(m[1].trim().split(" ").filter(Boolean)))) rifai(k, (m[1] + "e " + m[2] + " fritte").trim().split(" "));
    }
    // «e il burger in menù»: ce n'è uno solo, è quello
    for (k = 1; k < pz.length; k++) {
      m = /^(?:(?:e|ok|si|allora|poi|invece) )*(?:il|l'|quel) (?:burger|hamburger|panino) ((?:in|con|col|al|senza) .+)$/.exec(frase(k)); if (!m || V9[k].some(function (x) { return x.cat === "burger" || x.cat === "panino"; })) continue;
      var soli = []; for (j = 0; j < k; j++) V9[j].forEach(function (x) { if (x.cat === "burger") soli.push({ k: j, v: x }); }); if (soli.length !== 1 || (numero(soli[0].k, soli[0].v) || 1) !== 1) continue;
      var poi8 = k + 1 < pz.length ? /^(?:(?:si|ok|certo|esatto) )+((?:con|coi) .+)$/.exec(frase(k + 1)) : null; if (poi8 && V9[k + 1].length && V9[k + 1].every(function (x) { return x.cat !== "burger"; })) via(k + 1); else poi8 = null;
      attacca9(soli[0], k, (m[1] + (poi8 ? " " + poi8[1] : "")).split(" "));
    }
    // «due margherite | (normali?) | una normale e una alta», «tre margherite, una con doppia mozzarella | una con doppia mozzarella e due normali»: sono quelle appena dette, divise
    for (k = 1; k < pz.length; k++) {
      w = nude(pz[k]); if (w.length < 2 || w.length > 14 || NUM[w[0]] == null) continue;
      var parti = w.join(" ").split(/ e (?=(?:una|un|uno|due|tre|quattro|cinque) )/).map(function (x) { return x.split(" "); }), tot9 = 0, tutte9 = parti.length > 1 && parti.every(function (x) { tot9 += NUM[x[0]] || 0; return x.length > 1 && (/^(?:con|senza|ben)$/.test(x[1]) ? x.length > 2 : x.slice(1).every(function (z) { return DOM_COME.test(z) || /^(?:cott[ae])$/.test(z); })) && (!vociIn(x).length || /^(?:con|senza)$/.test(x[1])); });
      if (!tutte9) continue;
      for (g = null, j = k - 1; j >= 0 && j >= k - 4 && !g; j--) for (q = V9[j].length - 1; q >= 0 && !g; q--) if (numero(j, V9[j][q]) === tot9 && /^(?:pizza|burger|calzone|piadina)$/.test(V9[j][q].cat)) g = { k: j, v: V9[j][q] };
      if (!g) continue;
      var diverse = parti.filter(function (x) { return !/^normal/.test(x[1]); }).map(function (x) { return x.join(" "); }), detto9 = pz.slice(g.k, k).map(function (x) { return x.join(" "); }).join(" | ");
      if (diverse.every(function (x) { return detto9.indexOf(x) >= 0; })) via(k); else if (pz[g.k][g.v.f] !== "di" && !diverse.some(function (x) { return detto9.indexOf(x) >= 0; })) { via(k); rifai(g.k, pz[g.k].slice(0, g.v.f).concat(["di", "cui"], diverse.join(" e ").split(" "), pz[g.k].slice(g.v.f))); }
    }
    // «una margherita, una margherita e una capricciosa | due margherite e una capricciosa»: dette una per una, e lei le conta
    for (k = 1; k < pz.length; k++) for (j = 0; j < V9[k].length; j++) {
      v = V9[k][j]; var nq = numero(k, v), uno9 = [], altre9 = false; if (!(nq >= 2 && nq <= 4)) continue;
      for (m = 0; m < k; m++) V9[m].forEach(function (x) { if (!stesso(x, v)) return; if (numero(m, x) === 1 && !/^(?:e|con|senza|meta|ben|alta|baby|tagliata)$/.test((pz[m][x.f] === "e" && NUM[pz[m][x.f + 1]] != null) ? "" : pz[m][x.f] || "")) uno9.push({ k: m, v: x }); else altre9 = true; });
      if (altre9 || uno9.length !== nq || uno9.some(function (x) { return x.k !== uno9[0].k; })) continue;
      w = pz[uno9[0].k].slice(); for (q = uno9.length - 1; q > 0; q--) { var dq = uno9[q].v.i - 1; if (w[dq - 1] === "e") dq--; w.splice(dq, uno9[q].v.f - dq); } w[uno9[0].v.i - 1] = UNITA9[nq]; rifai(uno9[0].k, w); break;
    }
    // «(…) e una margherita | due capricciose e una margherita»: ridice subito tutto quello di prima, coi suoi numeri, e di più: vale la seconda
    for (k = 1; k < pz.length; k++) {
      if (V9[k].length < 2 || V9[k].length > 5 || !V9[k].every(function (x) { return numero(k, x) != null; }) || /(?:^| )(?:poi|anche|ancora|altr[aoei]|un'altr[ao]|aggiung\S*|per (?:me|lui|lei|mi[oa]|noi|loro)|invece|no|non|togli\S*|meta|metro|metri)(?: |$)/.test(frase(k)) || pz[k][0] === "e") continue;
      for (j = k - 1; j >= 0 && !V9[j].length && vuote(pz[j]); j--) { } if (j < 0 || !V9[j].length || V9[j].length >= V9[k].length || /(?:^| )(?:per (?:me|lui|lei|mi[oa]|noi|loro)|meta|metro|metri)(?: |$)/.test(frase(j)) || pz.slice(0, j).some(function (x, y) { return V9[y].some(function (z) { return numero(y, z) != null; }); }) || /^(?:(?:ok|perfetto|bene|si) )*(?:ricapitol|riepilog|ripeto|allora|quindi|dunque|cioe)/.test(frase(k))) continue;
      if (V9[j].every(function (x) { var n = numero(j, x); return n != null && x.f === pz[j].length || n != null && /^(?:e|per)$/.test(pz[j][x.f] || ""); }) && V9[j].every(function (x) { return V9[k].some(function (y) { return stesso(x, y) && numero(k, y) === numero(j, x); }); })) { w = pz[j]; rifai(j, w.slice(0, V9[j][0].i - 1).filter(function (x) { return x !== "e"; }).concat("ok")); }
    }
    // Il riepilogo uguale a quello che si era scritto, con o senza i numeri: «ok Davide, allora margherita, marinara, mezzo metro metà capricciosa e metà tonno, mexicana»: non dice niente di nuovo
    for (k = 1; k < pz.length; k++) {
      if (V9[k].length < 2 || /(?:^| )(?:anche|ancora|altr[aoei]|un'altr[ao]|aggiung\S*|invece|no|non|togli\S*|vorrei|volevo|anzi|cambi\S*)(?: |$)/.test(frase(k)) || /^e(?: |$)/.test(frase(k)) || /(?:^| )(?:o|oppure)(?: |$)/.test(frase(k))) continue;
      var apre9 = /^(?:(?:ok|si|perfetto|bene|va bene|benissimo) )*(?:\S+ )?(?:allora|quindi|dunque|ripeto|ricapitol\S*|riepilog\S*|cioe)(?: |$)/.test(frase(k)), oraDetta9 = pz.slice(0, k).some(function (x) { return /(?:^| )(?:che ora|quando|per le|alle|per l')(?: |$)/.test(x.join(" ")); });
      var nuda9 = !conNumeri(k); if (!apre9 && !(V9[k].length >= 3 && oraDetta9) && !nuda9) continue;
      // se dopo il riepilogo si parla ancora dell'ordine («manca la coca», «no, due margherite», «e una diavola») deve vederlo anche chi legge
      if ((apre9 || (oraDetta9 && !nuda9)) && pz.slice(k + 1).some(function (x, y) { return V9[k + 1 + y].length || /(?:^| )(?:manca|manc\S*|no|anzi|zero|aggiung\S*|dimentic\S*|scordat\S*|e un[ao]?|togli\S*)(?: |$)/.test(x.join(" ")); })) continue;
      var usate9 = {}, tutto9 = V9[k].every(function (x) { var n = numero(k, x); for (var a = 0; a < k; a++) for (var b = 0; b < V9[a].length; b++) if (!usate9[a + "." + b] && stesso(V9[a][b], x) && !(numero(a, V9[a][b]) == null && DOM_ART.test(pz[a][V9[a][b].i - 1] || "")) && (n == null || n === (numero(a, V9[a][b]) || 1))) { usate9[a + "." + b] = 1; return true; } return false; });
      if (!tutto9) continue;
      // la ragazza rilegge tutto l'ordine e di una cosa non dice niente: se l'è dimenticata lei, o il cliente l'aveva tolta con parole che non si sono capite. Si chiede (30/12/2026)
      if (apre9 && V9[k].length >= 2) {
        var saltate = []; for (m = 0; m < k; m++) V9[m].forEach(function (x) { if (x.cat !== "bevanda" && numero(m, x) != null && !V9[k].some(function (y) { return stesso(x, y); }) && !saltate.some(function (y) { return stesso(x, y); })) saltate.push(x); });
        if (saltate.length === 1 && !/(?:^| )(?:meta|metro|metri|menu)(?: |$)/.test(frase(k))) domande.saltata = saltate[0].nomi;
      }
      var parole9 = {}; pz.slice(0, k).forEach(function (x) { x.forEach(function (y) { parole9[y] = 1; }); });
      if (pz[k].every(function (x, y) { return parole9[x] || DOM_ART.test(x) || DOM_VUOTE.test(x) || NUM[x] != null || /^(?:ripeto|ricapitol\S*|riepilog\S*|dunque|di|con|a|al|alla|in|tutt[oaie]|un|una|uno)$/.test(x) || (y < 3 && !trova(pz[k], y).length); })) ridetto(k);
    }
    function pr0(k, w) { for (var a = k - 1; a >= 0 && a >= k - 3; a--) if (V9[a].length) return (" " + frase(a) + " ").indexOf(" " + w.join(" ") + " ") >= 0; return false; }
    // L'eco: ridice, senza numeri, le ultime parole di prima («…e metà salsiccia e cipolla | salsiccia e cipolla, ok», «e una bufala | e bufala, tre pizze»). E la rilettura coi numeri in fondo
    // («patatine due, nuggets e mozzarelline una»)
    for (k = 1; k < pz.length; k++) {
      if (!V9[k].length && !pz[k].some(function (x, y) { return trova(pz[k], y).some(function (z) { return z.ing || z.soloIng || z.cottura || (z.v && z.v.soloIng); }); })) continue;
      w = nude(pz[k]); if (w.length > 2 && w[w.length - 2] === "base" && /^(?:margherita|rossa)$/.test(w[w.length - 1])) { w = nude(w.slice(0, /^(?:con|su|a)$/.test(w[w.length - 3]) ? -3 : -2)); if (vociIn(w).length && NUM[w[0]] == null && pr0(k, w)) { ridetto(k); continue; } }
      if (/^tutt[oaie]$/.test(w[0]) && w.length > 1) w = w.slice(1); if (w.length > 2 && NUM[w[w.length - 2]] != null && /^(?:pizze|pizza|burger|pezzi|cose)$/.test(w[w.length - 1])) w = nude(w.slice(0, -2));
      var vw = vociIn(w), senzaNumeri = !w.some(function (x, y) { return NUM[x] != null && vw.every(function (z) { return y < z.i || y >= z.f; }); });
      for (j = k - 1; j > 0 && (vuote(pz[j]) || (!V9[j].length && k - j <= 2 && pz[j].length <= 3 && !conNumeri(j))); j--) { }
      var pr9 = nude(pz[j]);
      if (pz[k].some(function (x) { return /^(?:no|non|togli|toglila|toglile|toglimi|leva|levala|levami|cancella|elimina|via|anzi|invece|cambia|cambio|meno|piu|altr[aoei]|un'altr[ao]|ancora|aggiungi|aggiungo|anche|pure)$/.test(x); }) && pr9.slice(-w.length).join(" ") !== w.join(" ")) continue;
      if (/^(?:no|non)$/.test(pz[k][0]) || /^(?:no|via)$/.test(pz[k][pz[k].length - 1])) continue;
      if (/^(?:senza|con|coi|col|e|di|un|una|uno|due|tre|poca|poco|doppi[ao]|tant[oa]|piu|al|alla|ai|togli|toglimi|leva|levami|cancella|elimina|cambia|cambiami|invece|posto|metti|mettimi|aggiungi)$/.test(pz[k - 1][pz[k - 1].length - 1] || "")) continue;      // «…e acciughe senza | acciughe»: la frase continua
      // «…di cui una tagliata | ok, una tagliata»
      if (!V9[k].length && w.length > 1 && (" " + pr9.join(" ") + " ").indexOf(" " + w.join(" ") + " ") >= 0) { ridetto(k); continue; }
      // «la diavola | non la voglio più», «la diavola | la cambio con una napoli»: comincia una correzione, non è l'eco
      if (/^(?:la|il|le|i|gli|lo|l')$/.test(w[0]) && k + 1 < pz.length && /^(?:(?:ok|si|e|poi|scusa) )*(?:no|non|togli|leva|cancella|elimina|cambi|invece|anzi|al posto|diventa|falla|fammela|la |le |lo |li |via|basta|mettici|ci )/.test(frase(k + 1) + " ")) continue;
      // «…e verdure | verdure grigliate?»: dice per intero l'ultima cosa detta
      if (senzaNumeri && vw.length === 1 && vw[0].i === 0 && vw[0].f === w.length && j === k - 1 && V9[j].length && stesso(V9[j][V9[j].length - 1], vw[0]) && V9[j][V9[j].length - 1].f === pz[j].length && !/(?:^| )(?:o|oppure|vuole|vuoi|volete|abbiamo|ho)(?: |$)/.test(frase(j))) { ridetto(k); continue; }
      var cose9 = w.filter(function (x) { return !DOM_ART.test(x) && !DOM_VUOTE.test(x) && !/^(?:con|di|a|al|alla|in|tutt[oaie])$/.test(x); });
      if (senzaNumeri && cose9.length && pr9.length > w.length && cose9.every(function (x) { return pr9.indexOf(x) >= 0; }) && !/(?:^| )(?:o|oppure)(?: |$)/.test(pr9.join(" ")) && !/(?:^| )(?:vuole|vuoi|volete|quanto|avete|ho|abbiamo|avrei|c'|ci sono|quale|quali)(?: |$)/.test(pz[j].slice(0, 4).join(" ")) && pr9[0] !== "anche") { ridetto(k); continue; }
      // «una stria, una rossa e due bianche | stria, rossa, due bianche»: gli stessi numeri, dove li dice
      var solo9 = function (x) { return x !== "e" && !DOM_VUOTE.test(x); };
      if (vw.length >= 2 && !/^(?:e|poi|anche|altr[aoei])$/.test(pz[k][0]) && w.filter(solo9).join(" ") === pr9.filter(solo9).join(" ")) { ridetto(k); continue; }      // tale e quale a prima, detto da lei
      // «una zola e una contadina | speck e zola, contadina»: ridice le stesse cose con una parola in più, che dal cliente si era persa. Vale come le dice lei (30/12/2026)
      if (senzaNumeri && vw.length >= 2 && V9[j].length >= 2 && V9[j].every(function (x) { return numero(j, x) != null && x.cat === "pizza"; }) && V9[j].every(function (x) { return vw.some(function (y) { return stesso(x, y); }); }) && !pz[k].some(function (x) { return AGGIUNGE[x] && x !== "e"; })) {
        var suo8 = function (l) { return l.filter(function (x) { return NUM[x] == null && x !== "e" && !DOM_ART.test(x) && !DOM_VUOTE.test(x); }); }, di8 = suo8(pz[j].slice(V9[j][0].i - 1)), lei8 = suo8(w), piu8 = [], h8 = 0;
        lei8.forEach(function (x) { if (x === di8[h8]) h8++; else piu8.push(x); });
        if (h8 === di8.length && piu8.length === 1 && trova(w, w.indexOf(piu8[0])).some(function (y) { return y.v && (y.v.ing || y.v.soloIng) && y.len === 1; })) {
          var x8 = w.indexOf(piu8[0]), dopo8 = w[x8 + 1] === "e" ? w[x8 + 2] : null, prima8 = w[x8 - 1] === "e" ? w[x8 - 2] : null, nuova8 = pz[j].slice(), y8;
          if (dopo8 && (y8 = nuova8.indexOf(dopo8)) >= 0) nuova8.splice(y8, 0, piu8[0], "e"); else if (prima8 && (y8 = nuova8.indexOf(prima8)) >= 0) nuova8.splice(y8 + 1, 0, "e", piu8[0]); else nuova8 = null;
          if (nuova8) { ridetto(k); rifai(j, nuova8); continue; }
        }
      }
      if (!senzaNumeri && vw.length >= 2 && vw[0].i === 0 && NUM[w[0]] == null && !pz[k].some(function (x) { return AGGIUNGE[x] && x !== "e" || /^(?:altr[aoei]|ancora|anche|no|non|togli)$/.test(x); }) && vw.every(function (x) { var n = NUM[w[x.i - 1]]; return V9[j].some(function (y) { return stesso(x, y) && (n == null || n === (numero(j, y) || 1)); }); })) { ridetto(k); continue; }
      if (!senzaNumeri && vw.length >= 2 && vw[0].i === 0 && NUM[w[w.length - 1]] != null && vw.every(function (x) { return !!gia(k, x) || (/^patatin/.test(w[x.i]) && pz.slice(0, k).some(function (y) { return / patatin/.test(" " + y.join(" ")); })); })) ridetto(k);
    }
    // «…e a parte una patatine, dei nuggets | una di patatine | una di nuggets»: conta le porzioni di quelle appena dette, non ne ordina altre (30/12/2026)
    for (k = 1; k < pz.length; k++) {
      if (V9[k].length !== 1 || !/^(?:(?:e|allora|quindi|ok|dunque) )*(?:un|una|uno) (?:di |porzione (?:di )?)/.test(frase(k)) || pz[k].some(function (x) { return AGGIUNGE[x] && x !== "e"; }) || !vuote(pz[k].slice(V9[k][0].f)) || !(V9[k][0].cat === "fritto" || /^patatin/.test(pz[k][V9[k][0].i]))) continue;
      for (j = k - 1; j >= 0 && j >= k - 3; j--) if (V9[j].some(function (x) { return stesso(x, V9[k][0]) && !(numero(j, x) >= 2); })) { ridetto(k); break; }
    }
    // «una margherita e due coche zero | allora una margherita e due coche»: chi ripete accorcia il nome. Se tutto il resto è uguale, coi numeri, è lo stesso ordine (30/12/2026)
    function famiglia(x) { var n = x.nomi.join(" "); return /^COCA /.test(n) ? "coca" : /^ACQUA/.test(n) ? "acqua" : /^THE /.test(n) ? "the" : ""; }
    function eZero(x) { return x.nomi.indexOf("COCA ZERO") >= 0; }
    domande.altreCoche = false;
    for (k = 1; k < pz.length; k++) {
      if (!V9[k].length || pz[k].some(function (x) { return /^(?:anche|altra|altre|altro|altri|poi|aggiungi|aggiungo|aggiungiamo|piu|no|non|togli|anzi)$/.test(x); })) continue;
      var pari9 = 0, corte9 = [], tutto9 = V9[k].every(function (x) {
        var n = numero(k, x), corta = null, a, b9;
        for (a = k - 1; a >= 0; a--) for (b9 = V9[a].length - 1; b9 >= 0; b9--) {
          var y = V9[a][b9], ny = numero(a, y); if (n != null && ny != null && n !== ny) continue;
          if (stesso(x, y)) { if (n != null || (V9[k].length > 2 && (ny || 1) === 1)) pari9++; return true; }
          if (!corta && n != null && ny === n && famiglia(x) && famiglia(x) === famiglia(y)) corta = { x: x, y: y, a: a };
        }
        if (corta) corte9.push(corta); return !!corta;
      });
      if (!tutto9 || !corte9.length) continue;
      if (!pari9) {      // solo «due coche», subito dopo «due coche zero»: può essere lei che ripete, o altre due. Si chiede
        if (corte9.length === 1 && famiglia(corte9[0].x) === "coca" && eZero(corte9[0].y) && !eZero(corte9[0].x) && corte9[0].a === k - 1) domande.altreCoche = true;
        continue;
      }
      corte9.sort(function (a, b) { return b.x.i - a.x.i; }).forEach(function (c) {
        var fin = c.x.f, norm = /^(?:normal[ei]|classic[ah]e?|classica)$/.test(pz[k][fin] || ""); if (famiglia(c.x) === "coca" && (eZero(c.x) !== eZero(c.y)) && (eZero(c.x) || norm)) domande.zero = true;
        if (norm) fin++; rifai(k, pz[k].slice(0, c.x.i).concat(pz[c.a].slice(c.y.i, c.y.f), pz[k].slice(fin)));
      });
    }
    // «due mezzi metri margherita e una coca | due mezzi metri e una coca», «un mezzo metro diavola | un mezzo metro | sì»: ripete senza i gusti (30/12/2026)
    for (k = 1; k < pz.length; k++) {
      m = -1; for (j = 0; j + 2 < pz[k].length + 1; j++) if (NUM[pz[k][j]] != null && /^mezz[io]$/.test(pz[k][j + 1] || "") && /^metr[io]$/.test(pz[k][j + 2] || "")) { if (m >= 0) { m = -2; break; } m = j; }
      if (m < 0 || (pz[k][m + 3] !== undefined && !/^(?:e|si|ok|giusto|perfetto|va|grazie|quindi)$/.test(pz[k][m + 3])) || pz[k].some(function (x) { return /^(?:anche|altra|altre|altro|altri|poi|aggiungi|aggiungo|no|non|togli|anzi|quant[oaie]|meta)$/.test(x); })) continue;
      var gusti9 = null; for (j = k - 1; j >= 0 && !gusti9; j--) for (q = 0; q + 2 < pz[j].length; q++) if (NUM[pz[j][q]] === NUM[pz[k][m]] && /^mezz[io]$/.test(pz[j][q + 1]) && /^metr[io]$/.test(pz[j][q + 2])) {
        gusti9 = V9[j].filter(function (x) { return x.i > q + 2 && x.cat === "pizza"; }); for (g = j + 1; g < k && !gusti9.length; g++) gusti9 = V9[g].filter(function (x) { return x.cat === "pizza"; }); break;
      }
      if (!gusti9 || !gusti9.length || !V9[k].every(function (x) { var d = gia(k, x); return d && (numero(k, x) || 1) === (numero(d.k, d.v) || 1); })) continue;
      if (k + 1 < pz.length && V9[k + 1].length && !conNumeri(k + 1) && numero(k + 1, V9[k + 1][0]) == null) { if (!V9[k + 1].every(function (x) { return gusti9.some(function (y) { return stesso(x, y); }); })) continue; via(k + 1); }
      w = pz[k].slice(0, m).concat(pz[k].slice(m + 3)); while (/^(?:e|allora|quindi)$/.test(w[0] || "")) w.shift(); rifai(k, w);
      if (V9[k].length && pz[k].every(function (x, y) { return DOM_VUOTE.test(x) || DOM_ART.test(x) || NUM[x] != null || V9[k].some(function (z) { return y >= z.i && y < z.f; }); })) ridetto(k);
    }
    // «due patatine e una mozzarelline | allora tre fritti»: è la somma di quelli già detti (30/12/2026)
    for (k = 1; k < pz.length; k++) {
      m = -1; for (j = 1; j < pz[k].length; j++) if (/^(?:fritti|fritture|fritte)$/.test(pz[k][j]) && NUM[pz[k][j - 1]] >= 2 && /^(?:e|si|ok|giusto|perfetto|va|grazie|in|undefined)$/.test(String(pz[k][j + 1]))) m = j;
      if (m < 0 || pz[k].some(function (x) { return /^(?:anche|altra|altre|altro|altri|poi|aggiungi|aggiungo|no|non|togli|anzi|quant[oaie]|mist[oaie])$/.test(x); })) continue;
      var perNome9 = {}, somma9 = 0; for (j = 0; j < k; j++) V9[j].forEach(function (x) { if (x.cat === "fritto" || /^patatin/.test(pz[j][x.i])) perNome9[x.nomi[0]] = Math.max(perNome9[x.nomi[0]] || 0, numero(j, x) || 1); });
      Object.keys(perNome9).forEach(function (x) { somma9 += perNome9[x]; }); if (somma9 === NUM[pz[k][m - 1]]) { w = pz[k].slice(0, m - 1).concat(pz[k].slice(m + 1)); rifai(k, w); }
    }
    // «quante margherite? | tre», e delle margherite prima non si era sentito niente (30/12/2026)
    for (k = 0; k + 1 < pz.length; k++) {
      if (V9[k].length !== 1 || V9[k + 1].length || !/^quant[ei]$/.test(pz[k][V9[k][0].i - 1] || "") || !vuote(pz[k].slice(V9[k][0].f)) || gia(k, V9[k][0])) continue;
      m = /^(?:(?:solo|sono|soltanto|ne|facciamo|faccio|prendo|si|ok|allora|eh|me) )*(una|uno|un|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)(?: (?:grazie|sola|solo|basta))*$/.exec(frase(k + 1)); if (!m) continue;
      rifai(k + 1, [m[1]].concat(pz[k].slice(V9[k][0].i, V9[k][0].f))); via(k);
    }
    // «quante pizze? | solo due | speck e zola e una contadina»: quel due è la risposta, non sono due speck (30/12/2026)
    for (k = 1; k < pz.length; k++) {
      m = /^(?:(?:solo|sono|soltanto|ne|facciamo|faccio|prendo|si|ok|allora) )*(due|tre|quattro|cinque|sei|sette|otto|nove|dieci)(?: grazie)?$/.exec(frase(k)); if (!m || V9[k].length || !/(?:^| )quante pizze(?: (?:vuoi|vuole|volete|sono|faccio|facciamo|ti faccio|vi faccio))?$/.test(frase(k - 1)) || V9.slice(0, k).some(function (x) { return x.length; })) continue;
      via(k); domande.quante = NUM[m[1]];
      if (k + 1 < pz.length && V9[k + 1].length && vuote(pz[k + 1].slice(0, V9[k + 1][0].i)) && V9[k + 1][0].cat === "pizza") rifai(k + 1, pz[k + 1].slice(0, V9[k + 1][0].i).concat(["una"], pz[k + 1].slice(V9[k + 1][0].i)));
    }
    // «una crudo | rucola e grana | e una marinara con pomodorini || crudo | rucola e grana | marinara con pomodorini»: le stesse parole nello stesso ordine, senza numeri, coi respiri in altri
    // posti: è lei che ripete tutto (30/12/2026)
    var parole8 = function (y) { return pz[y].filter(function (x) { return NUM[x] == null && !/^(?:e|con|col|coi|un'|pizz[ae])$/.test(x) && !DOM_ART.test(x) && !DOM_VUOTE.test(x) && !/^(?:vorrei|volevo|voglio|prendo|prendiamo|facciamo|faccio|mi|fai|fa|fate|fare|ci|metti|da|portare|via|per|asporto|ciao|buonasera|buongiorno|salve|senti|senta|ascolta|stasera|oggi|adesso|puoi|puo|potete|potresti|potrei|ordinare|ordino|serve|servono|preparate|prepari|segni|segna|favore|cortesia)$/.test(x); }); };
    for (k = 1; k < pz.length; k++) {
      if (!V9[k].length || pz[k].some(function (x) { return NUM[x] != null; }) || pz[k].some(function (x) { return AGGIUNGE[x] && x !== "e" || /^(?:no|non|togli|anzi|invece)$/.test(x); })) continue;
      var suoi8 = [], conta8 = 0, trovato8 = -1, fine8; for (fine8 = k; fine8 < pz.length && fine8 < k + 6; fine8++) {
        if (pz[fine8].some(function (x) { return NUM[x] != null || (AGGIUNGE[x] && x !== "e") || /^(?:no|non|togli|anzi|invece)$/.test(x); })) break;
        suoi8 = suoi8.concat(parole8(fine8)); conta8 += V9[fine8].length; if (conta8 < 2 || !V9[fine8].length) continue;
        var prima8 = [], nn8 = 0; for (j = k - 1; j >= 0 && j >= k - 7 && prima8.length < suoi8.length; j--) { prima8 = parole8(j).concat(prima8); V9[j].forEach(function (x) { if (numero(j, x) != null) nn8++; }); }
        if (nn8 >= 2 && prima8.join(" ") === suoi8.join(" ")) { trovato8 = fine8; break; }
      }
      if (trovato8 >= 0) { for (m = k; m <= trovato8; m++) if (V9[m].length) ridetto(m); else via(m); k = trovato8; }
    }
    // «due margherite, una col crudo e una con le verdure | due margherite, crudo e verdure grigliate»: le stesse cose, tutte e solo quelle, coi numeri che tornano: le ripete lei (30/12/2026)
    for (k = 1; k < pz.length; k++) {
      var l7 = V9[k]; if (l7.length < 2 || !l7.some(function (x) { return numero(k, x) != null; }) || pz[k].some(function (x) { return (AGGIUNGE[x] && x !== "e") || /^(?:no|non|togli|anzi|invece|altr[eaio]|con|senza|meta|mezzo|mezzi)$/.test(x); })) continue;
      var prima7 = [], j7; if (l7.every(function (x) { return numero(k, x) != null; }) || /^(?:e|ed|poi|anche)$/.test(pz[k][0])) continue;
      var sopra7 = function (q, x) { return / (?:con|col|coi|senza|al|alla|a)(?: (?:il|la|lo|i|gli|le|l'))? $/.test(" " + pz[q].slice(Math.max(0, x.i - 2), x.i).join(" ") + " "); };
      for (j7 = 0; j7 < k; j7++) V9[j7].forEach(function (x) { if (!sopra7(j7, x)) prima7.push({ x: x, n: numero(j7, x) }); }); if (prima7.length !== l7.length) { for (j7 = k - 1; j7 >= 0 && !V9[j7].length; j7--) { } prima7 = j7 < 0 ? [] : V9[j7].filter(function (x) { return !sopra7(j7, x); }).map(function (x) { return { x: x, n: numero(j7, x) }; }); }
      if (prima7.length !== l7.length || !prima7.every(function (y) { return y.n != null; })) continue;
      if (l7.every(function (x) { var i7 = -1; prima7.forEach(function (y, q) { if (i7 < 0 && y && stesso(y.x, x)) i7 = q; }); if (i7 < 0) return false; var ny = prima7[i7].n, nx = numero(k, x); prima7[i7] = null; prima7 = prima7.map(function (z) { return z; }); return nx == null ? ny === 1 : nx === ny; })) ridetto(k);
    }
    // «quattro pizze: due margherite, una al crudo e una con le verdure | due margherite | verdure grigliate | sì»: quelle annunciate ci sono già tutte, quello che segue uguale lo ripete lei, anche
    // solo in parte. Se di una dice di più («due cotto e buon die» sentito da lui, «due cotto e funghi» da lei) vale come la dice lei (30/12/2026: raddoppiavano)
    (function () {
      var N7 = pizzeDette(pz.map(function (x) { return x.join(" "); }).join(" | ").split(" ")); if (!(N7 >= 2)) return;
      var quante7 = function (y, x) { var c = x.i - 1, giri = 0; while (c >= 0 && giri++ < 4 && /^(?:con|col|coi|al|alla|ai|alle|la|il|lo|l'|i|gli|le|pizz[ae])$/.test(pz[y][c])) c--; return NUM[pz[y][c]] == null ? null : { n: NUM[pz[y][c]], i: c }; };
      var righe7 = [], fetta7 = function (y, x, da) { var fine = pz[y].length; V9[y].forEach(function (z) { if (z.i <= x.i) return; var u = quante7(y, z), dv = u ? u.i : righe7.some(function (r) { return stesso(r.x, z); }) ? z.i : fine; if (dv < fine) fine = dv; }); for (var c7 = x.f; c7 < fine; c7++) if (/^(?:per|alle|verso|nome|chiami|si|ok|grazie|esatto|giusto|tutt[ei])$/.test(pz[y][c7])) fine = c7; while (fine > x.f && /^(?:e|ed|poi)$/.test(pz[y][fine - 1])) fine--; return { da: da, fine: fine }; };
      var ricca7 = function (w) { var c = 0, tot7 = 0, t7; while (c < w.length) { t7 = trova(w, c).filter(function (z) { return z.ing || z.v && (z.v.ing || z.v.soloIng); }).sort(function (x, y) { return y.len - x.len; })[0]; if (t7) { tot7++; c += t7.len; } else c++; } return tot7; };
      var somma7 = 0, b7 = -1, y7, x7, u7, z7;
      // «quattro pizze | margherite | una al crudo e una con le verdure | due margherite…»: il numero perso lo dice lei, e i conti tornano
      for (y7 = 0; y7 < pz.length - 2; y7++) if (V9[y7].length === 1 && V9[y7][0].cat === "pizza" && !conNumeri(y7) && vuote(pz[y7].slice(0, V9[y7][0].i)) && V9[y7][0].f === pz[y7].length && !V9.slice(0, y7).some(function (x) { return x.length; })) {
        for (z7 = y7 + 1; z7 < pz.length && z7 <= y7 + 6; z7++) { if (V9[z7].length && stesso(V9[z7][0], V9[y7][0]) && (u7 = quante7(z7, V9[z7][0]))) break; }
        if (z7 < pz.length && z7 <= y7 + 6 && z7 > y7 + 1) { var noti7 = 0; V9.slice(y7 + 1, z7).forEach(function (l, y) { l.forEach(function (x) { var u = quante7(y7 + 1 + y, x); if (u && /^(?:pizza|calzone)$/.test(x.cat)) noti7 += u.n; }); }); if (noti7 && noti7 + u7.n === N7) rifai(y7, [UNITA9[u7.n] || String(u7.n)].concat(pz[y7].slice(V9[y7][0].i))); }
      } else if (V9[y7].length) break;
      for (y7 = 0; y7 < pz.length && b7 < 0; y7++) for (z7 = 0; z7 < V9[y7].length; z7++) {
        x7 = V9[y7][z7]; if (!/^(?:pizza|calzone)$/.test(x7.cat)) continue; u7 = quante7(y7, x7); if (!u7) { if (z7 && trova(pz[y7], x7.i).some(function (z) { return z.ing || z.v && z.v.ing; })) continue; return; }
        if (b7 >= 0) return; somma7 += u7.n; righe7.push({ k: y7, x: x7, n: u7.n, i: u7.i, usata: false }); if (somma7 > N7) return; if (somma7 === N7) b7 = y7;
      }
      if (b7 < 0) return; var eco7 = [], cambi7 = [];
      for (y7 = b7 + 1; y7 < pz.length && y7 <= b7 + 7; y7++) {
        if (!V9[y7].length) { if (/(?:^| )(?:nome|chiami|aggiung\S*|altr[aoe]|anche|ancora)(?: |$)/.test(frase(y7))) break; continue; }
        if (pz[y7].some(function (x) { return (AGGIUNGE[x] && x !== "e") || /^(?:no|non|togli|toglimi|anzi|invece|altr[eaio]|poi|anche|ancora|mezz[oi]|meta)$/.test(x); }) || PERSONA.test(frase(y7)) || pz[y7].some(function (x) { return /^(?:o|oppure|qualcosa|com|come|qual|quale|quali|che|cosa|quanto)$/.test(x); }) || /^(?:(?:ok|si|e|ma|allora|perfetto) )*(?:la|il|lo|le|i|gli|l') /.test(frase(y7)) || (V9[y7].every(function (x) { return !quante7(y7, x); }) && pz[y7].some(function (x) { return /^(?:con|senza)$/.test(x); })) || (y7 > b7 + 1 && !eco7.length && /^(?:e|ed)$/.test(pz[y7][0]))) break;
        var suoi7 = [], bene7 = V9[y7].every(function (x, y) {
          u7 = quante7(y7, x); var chi7 = righe7.filter(function (r) { return !r.usata && stesso(r.x, x) && (!u7 || r.n === u7.n); })[0]; if (!chi7) return !u7 && y > 0 && trova(pz[y7], x.i).some(function (z) { return z.ing || z.v && z.v.ing; });
          chi7.usata = true; suoi7.push(chi7); var f1 = fetta7(chi7.k, chi7.x, chi7.i), f2 = fetta7(y7, x, u7 ? u7.i : x.i), w1 = pz[chi7.k].slice(f1.da, f1.fine), w2 = pz[y7].slice(f2.da, f2.fine); if (!u7) w2.unshift(UNITA9[chi7.n] || "una"); if (ricca7(w2) > ricca7(w1)) cambi7.push({ k: chi7.k, da: f1.da, fine: f1.fine, w: w2 }); return true;
        }); if (!bene7 || !suoi7.length) { suoi7.forEach(function (r) { r.usata = false; cambi7 = cambi7.filter(function (c) { return !(c.k === r.k && c.da === r.i); }); }); break; }
        eco7.push(y7);
      }
      if (!eco7.length) return; eco7.forEach(function (y) {      // l'ora e il nome detti nella stessa frase restano
        var c = V9[y][V9[y].length - 1].f; while (c < pz[y].length && !/^(?:per|alle|verso|nome|fra|tra|all')$/.test(pz[y][c])) c++; var coda7 = pz[y].slice(c); ridetto(y); if (coda7.length) rifai(y, coda7); }); cambi7.sort(function (x, y) { return y.k - x.k || y.da - x.da; }).forEach(function (c) { rifai(c.k, pz[c.k].slice(0, c.da).concat(c.w, pz[c.k].slice(c.fine))); });
    })();
    // «tre pizze | margherita, diavola e funghi»: tante quante ne ha annunciate, dette di fila e senza numeri: una per tipo, non tre margherite (30/12/2026). «Wurstel e patatine», «tonno e cipolla» sono
    // una pizza sola: se il conto torna solo dividendole non si tocca
    for (k = 0; k < pz.length; k++) {
      m = /(?:^| )(due|tre|quattro|cinque|sei|sette|otto|nove|dieci) pizze(?: |$)/.exec(frase(k)); if (!m || /^(?:le|alle|ore|altre)$/.test(frase(k).slice(0, m.index).split(" ").pop() || "")) continue;
      var nn2 = NUM[m[1]], dove2 = k, da2 = (frase(k).slice(0, m.index) + m[0]).trim().split(" ").length, l2 = V9[k].filter(function (x) { return x.i >= da2; });
      if (!l2.length) { if (V9[k].length) break; for (j = k + 1; j < pz.length && j <= k + 5 && !V9[j].length && !conNumeri(j); j++) { } if (j >= pz.length || !V9[j].length) break; dove2 = j; da2 = 0; l2 = V9[j]; }
      var w2 = pz[dove2], giu2 = l2.length >= 2 && l2.every(function (x, y) {
        if (!/^(?:pizza|calzone)$/.test(x.cat) || numero(dove2, x) != null || NUM[w2[x.f]] != null) return false; var prima2 = w2.slice(y ? l2[y - 1].f : da2, x.i).join(" "); return y ? /^(?:e|ed|poi|e poi)?$/.test(prima2) : vuote(w2.slice(da2, x.i)) || /^(?:(?:allora|sono|sarebbero|abbiamo|e|con|le) )*(?:allora|sono|sarebbero|abbiamo|le)$/.test(prima2);
      }); if (!giu2) break;
      var gr2 = [], solo2 = function (x) { return trova(w2, x.i).some(function (z) { return z.v && z.v.ing && z.v.n === x.nomi[0]; }); };
      l2.forEach(function (x, y) { var pr2 = l2[y - 1]; if (pr2 && gr2[gr2.length - 1].length === 1 && solo2(pr2) && solo2(x) && COPPIE9.indexOf([pr2.nomi[0], x.nomi[0]].sort().join("+")) >= 0) gr2[gr2.length - 1].push(x); else gr2.push([x]); });
      if (gr2.length === nn2 && !(nn2 === 2 && l2.length === 2 && solo2(l2[0]) && solo2(l2[1]))) { var n2 = w2.slice(); gr2.slice().reverse().forEach(function (g) { n2 = n2.slice(0, g[0].i).concat(["una"], n2.slice(g[0].i)); }); rifai(dove2, n2); }
      break;
    }
    // «per le otto tre pizze | dimmi | marinara senza aglio | margherita con basilico | e una quattro formaggi»: il tre è l'annuncio, non sono tre marinare
    for (k = 0; k < pz.length - 1; k++) {
      m = /(?:^| )(due|tre|quattro|cinque|sei|sette|otto|nove|dieci) pizze(?= (?:per|alle|a|da|d'|verso|tra|fra|si|si'|grazie|pero|ma)(?: |$)|$)/.exec(frase(k)); if (!m || /^(?:le|alle|ore)$/.test((frase(k).slice(0, m.index).split(" ").pop() || "")) ) continue;
      // si contano quelle col loro numero; quelle senza valgono una solo se aprono il pezzo («marinara senza aglio | margherita con basilico»), non in mezzo («due salmone e rucola»)
      var nn = NUM[m[1]], conta9 = 0, sole9 = []; for (j = k + 1; j < pz.length && conta9 < nn; j++) {
        if (/(?:^| )(?:nome|chiami)(?: |$)/.test(frase(j))) break;
        V9[j].forEach(function (x, y) { if (!/^(?:pizza|calzone)$/.test(x.cat) || conta9 >= nn) return; var nx = numero(j, x); if (nx != null) conta9 += nx; else if (!y && vuote(pz[j].slice(0, x.i))) { sole9.push({ k: j, i: x.i }); conta9++; } });
      }
      // «due pizze | una crudo | rucola e grana | e una marinara»: quelle col numero fanno già due, la rucola sta sulla crudo (30/12/2026)
      if (sole9.length && sole9.every(function (x) { return trova(pz[x.k], x.i).some(function (y) { return y.v && (y.v.ing || y.v.soloIng); }); })) {
        var numer9 = 0, visti9 = [], basta9 = false; for (j = k + 1; j < pz.length && !basta9; j++) {
          if (/(?:^| )(?:nome|chiami)(?: |$)/.test(frase(j))) break;
          V9[j].forEach(function (x) { if (basta9 || !/^(?:pizza|calzone)$/.test(x.cat)) return; var nx = numero(j, x); if (nx == null) { visti9.push(x); return; } if (visti9.some(function (z) { return stesso(z, x); })) { basta9 = true; return; } numer9 += nx; if (numer9 >= nn) basta9 = true; });
        }
        if (numer9 === nn) sole9 = [];
      }
      if (conta9 === nn && sole9.length) { sole9.reverse().forEach(function (x) { rifai(x.k, pz[x.k].slice(0, x.i).concat(["una"], pz[x.k].slice(x.i))); }); rifai(k, (frase(k).slice(0, m.index) + frase(k).slice(m.index + m[0].length)).trim().split(" ").filter(Boolean)); }
      break;
    }
    // «un mezzo metro con tre gusti si può? | massimo due | allora margherita e capricciosa»: quelli sono i gusti
    if ((" " + pz.map(function (x) { return x.join(" "); }).join(" | ") + " ").split(" mezzo metro ").length === 2) for (k = 0; k < pz.length - 1; k++) {
      q = pz[k].indexOf("metro"); if (q < 1 || pz[k][q - 1] !== "mezzo") continue; if (V9[k].some(function (x) { return x.i > q; }) || pz[k].indexOf("meta") >= 0) break;
      for (m = k + 1; m < pz.length && m <= k + 4 && !V9[m].length; m++) { }
      if (m < pz.length && m <= k + 4 && V9[m].length && V9[m].length <= 3 && !conNumeri(m) && V9[m].every(function (x) { return x.cat === "pizza"; }) && pz[m].indexOf("meta") < 0 && pz.slice(k, m).some(function (x) { return /(?:^| )gust[io](?: |$)/.test(x.join(" ")); })) { var g9 = nude(pz[m]); rifai(k, pz[k].slice(0, q + 1).concat(g9)); via(m); }
      break;
    }
    for (k = 1; k < pz.length; k++) {
      // «no aspetta, le diavole una sola»: la diavola è una
      m = /^(?:(?:no|si|ok|anzi|scusa|scusi|aspetta|allora) )+(?:le|i|gli) (.+) (una|uno|due|tre) sol[oaei]$/.exec(frase(k));
      if (m && V9[k].length === 1) { g = gia(k, V9[k][0]); if (g && numero(g.k, g.v) >= 2) { w = pz[g.k].slice(); w[g.v.i - 1] = m[2]; rifai(g.k, w); via(k); if (k + 1 < pz.length && V9[k + 1].length === 1 && stesso(V9[k + 1][0], g.v) && (numero(k + 1, V9[k + 1][0]) || 1) === NUM[m[2]] && vuote(pz[k + 1].slice(0, V9[k + 1][0].i - 1)) && vuote(pz[k + 1].slice(V9[k + 1][0].f))) via(k + 1); continue; } }
      // «quattro pizze | tutte margherite»
      m = /^(?:(?:si|ok|allora|sono|le|facciamo|falle|fammele) )*tutt[ei] (?:e (?:due|tre|quattro|cinque) )?(?:(?:alla|al|con|di) )?(?=(.+))/.exec(frase(k));
      if (m && V9[k].length === 1 && V9[k][0].cat === "pizza" && !pz.slice(0, k).some(function (x, y) { return V9[y].length; })) { var an9 = /(?:^| )(due|tre|quattro|cinque|sei|sette|otto|nove|dieci|dodici|quindici|venti) pizze(?: |$)/.exec(pz.slice(0, k).map(function (x) { return x.join(" "); }).join(" ")); if (an9) {
        rifai(k, [an9[1]].concat(pz[k].slice(V9[k][0].i)));
        // «quattro pizze… tutte margherite | quattro margherite tagliate»: le conta la ragazza, sono quelle; valgono le sue parole
        for (m = k + 1; m < pz.length && m <= k + 2; m++) if (V9[m].length === 1 && stesso(V9[m][0], V9[k][0]) && numero(m, V9[m][0]) === NUM[an9[1]]) { if (pz[m].length > pz[k].length) via(k); else via(m); break; } else if (V9[m].length) break;
      } }
    }
    // «due diavola, una bianca | no scusa | una sola diavola e una bianca»: ridice tutto quello che aveva appena detto, vale la seconda volta (30/12/2026)
    for (k = 1; k < pz.length; k++) {
      var testa8 = 0; while (testa8 < pz[k].length && /^(?:no|anzi|scusa|scusi|aspetta|aspetti|pardon|allora|facciamo|eh)$/.test(pz[k][testa8])) testa8++;
      var ripensa8 = /(?:^| )(?:no|anzi|scusa|scusi|aspetta|aspetti|pardon)(?: |$)/; if (!(testa8 && ripensa8.test(pz[k].slice(0, testa8).join(" "))) && !(/^(?:(?:no|anzi|scusa|scusi|aspetta|aspetti|pardon|eh|allora) ?)+$/.test(frase(k - 1)) && ripensa8.test(frase(k - 1)))) continue;
      if (V9[k].length < 2 || !V9[k].every(function (x) { var q9 = x.i - 1; if (/^sol[oaei]$/.test(pz[k][q9])) q9--; return NUM[pz[k][q9]] != null; }) || /(?:^| )(?:anche|ancora|altr[aoei]|un'altr[ao]|aggiung\S*|invece|togli\S*|meta|metro|posto)(?: |$)/.test(frase(k))) continue;
      // (l'ordine di prima può essere in più pezzi: «due diavola | una bianca | no scusa | una sola diavola e una bianca»)
      var acc8 = [], seg8 = [], qui8 = k; for (j = k - 1; j >= 0 && j >= k - 6 && acc8.length < V9[k].length; j--) {
        if (!V9[j].length) { if ((!seg8.length && j < k - 3) || (seg8.length && !vuote(pz[j]))) break; continue; }
        if (/(?:^| )(?:meta|metro|menu|con|senza)(?: |$)/.test(frase(j)) || !V9[j].every(function (x) { return numero(j, x) != null && V9[qui8].some(function (y) { return stesso(x, y); }) && !acc8.some(function (y) { return stesso(x, y); }); })) break;
        acc8 = V9[j].concat(acc8); seg8.unshift(j);
      }
      if (acc8.length > 1 && acc8.length <= V9[k].length && acc8.every(function (x) { return !gia(seg8[0], x); }) && V9[k].every(function (x) { return acc8.some(function (y) { return stesso(x, y); }) || !gia(seg8[0], x); })) { seg8.forEach(function (y) { rifai(y, pz[y].slice(0, V9[y][0].i - 1).concat("ok")); }); rifai(k, pz[k].slice(testa8)); }
    }
    // «due funghi | due funghi | no aspetta, una ai funghi e una ai porcini»: sono sempre quelle due, dette meglio
    for (k = 1; k < pz.length; k++) {
      if (!/^(?:no|anzi|scusa|aspetta)$/.test(pz[k][0]) || V9[k].length < 2 || pz[k].indexOf("no", 1) >= 0) continue;
      var tot8 = V9[k].reduce(function (n, x) { var q9 = x.i - 1; while (q9 > 0 && /^(?:ai|al|alla|alle|con|coi|di|il|la|le|i|gli)$/.test(pz[k][q9])) q9--; return n + (NUM[pz[k][q9]] || 99); }, 0);
      for (j = k - 1; j >= 0 && !V9[j].length; j--) { } if (j < 0) continue; g = V9[j][V9[j].length - 1]; if (numero(j, g) !== tot8 || tot8 < 2 || !V9[k].some(function (x) { return stesso(x, g); })) continue;
      q = 0; while (q < pz[k].length && NUM[pz[k][q]] == null) q++; var lista8 = pz[k].slice(q);
      for (m = j - 1; m >= 0 && m >= j - 2; m--) if (V9[m].length && frase(m).slice(-(numero(m, V9[m][V9[m].length - 1]) != null ? pz[m].slice(V9[m][V9[m].length - 1].i - 1).join(" ").length : 0)) === pz[j].slice(g.i - 1).join(" ") && V9[j].length === 1) { via(j); j = m; g = V9[m][V9[m].length - 1]; break; } else if (V9[m].length) break;
      rifai(j, pz[j].slice(0, g.i - 1).concat(lista8, pz[j].slice(g.f))); via(k);
    }
    // «volevo tre burger | due dodi e un veggie»: il primo numero è l'annuncio, se quelli che dice dopo fanno tre
    for (k = 0; k < pz.length - 1; k++) {
      w = pz[k]; q = w.length - 1; if (!/^(?:burger|hamburger)$/.test(w[q]) || !(NUM[w[q - 1]] >= 2 || NUM[w[q - 1]] === 1 && /(?:^| )pizz[ae] e (?:un|uno) (?:burger|hamburger)$/.test(frase(k))) || (V9[k].length && V9[k][V9[k].length - 1].f === w.length)) continue;
      var somma = 0; for (m = k + 1; m < pz.length && somma < NUM[w[q - 1]]; m++) V9[m].forEach(function (x) { if (x.cat === "burger" && somma < NUM[w[q - 1]]) somma += numero(m, x) != null ? numero(m, x) : 99; });
      if (somma === NUM[w[q - 1]] || (NUM[w[q - 1]] === 1 && somma > 1)) rifai(k, w.slice(0, q - 1).concat("ok"));      // («due pizze e un burger» è l'annuncio, il chicken arriva dopo)
      break;
    }
    // il mezzo metro ridetto, o cambiato a metà
    var testo9 = pz.map(function (x) { return x.join(" "); }), quanti = testo9.join(" | ").split("mezzo metro").length - 1;
    if (quanti === 1 && testo9.join(" ").indexOf("mezzi metri") < 0) {
      for (var kh = 0; kh < pz.length && testo9[kh].indexOf("mezzo metro") < 0; kh++) { }
      var ph = pz[kh].indexOf("metro") + 1, gusti = V9[kh].filter(function (x) { return x.i >= ph && x.cat === "pizza"; }), poi9 = [];
      if (gusti.length && gusti.length <= 2) for (k = kh + 1; k < pz.length; k++) {
        if (pz[k].indexOf("meta") < 0) continue;
        // «metà la fai con il prosciutto cotto»: metà cotto
        testo9[k] = (" " + frase(k) + " ").replace(/ meta (?:(?:la|lo|me la|me lo|ce la|ce lo) )?(?:fai|fa|faccia|fammi|facciamo|facciamola|fammela|falla|mettici|mettila|vorrei|voglio|viene|sia) (?:(?:con|col|coi|alla|al|a|di|solo|anche|tutta) )*(?:(?:il|la|le|i|lo|gli|l') )?/g, " meta ").trim();
        if (testo9[k] !== frase(k)) rifai(k, testo9[k].split(" "));
        m = /(?:^|^(.*?) )meta (.+?) e (?:(?:l' altra|l' altro|un' altra) )?meta (.+?)((?: (?:va bene|per|ok|si|giusto|perfetto|allora|e poi|e un|e una|e un'|e due|e tre|grazie|basta|e basta|da|alle|no)(?: .*)?)?)$/.exec(testo9[k]);
        if (m) {
          var A9 = vociIn(m[2].split(" "))[0], B9 = vociIn(m[3].split(" "))[0]; if (!A9 || !B9 || (m[1] && vociIn(m[1].split(" ")).length)) continue;
          var ora9 = gusti.concat(poi9.map(function (x) { return x.v; })), ha9 = function (x) { return ora9.some(function (y) { return stesso(x, y); }); };
          if (!ha9(A9) && !ha9(B9)) continue;
          if (!(ha9(A9) && ha9(B9) && ora9.length === 2)) {
            poi9.forEach(function (x) { rifai(x.k, x.resto); });
            var ultimo9 = gusti[gusti.length - 1].f; rifai(kh, pz[kh].slice(0, ph).concat(("meta " + m[2] + " e meta " + m[3]).split(" "), pz[kh].slice(ultimo9))); gusti = V9[kh].filter(function (x) { return x.i >= ph && x.cat === "pizza"; }).slice(0, 2); poi9 = [];
          }
          rifai(k, ("ok " + (m[1] || "") + " " + m[4]).split(" ").filter(Boolean));
        } else { var iM = pz[k].indexOf("meta"), c9 = V9[k].filter(function (x) { return x.i === iM + 1 && x.cat === "pizza"; })[0]; if (c9) poi9.push({ k: k, v: c9, resto: pz[k].slice(0, iM).concat(["ok"], pz[k].slice(c9.f)) }); }
      }
    }
    domande.ridette = Object.keys(ridette9).length;
    return pz.map(function (x) { return x.join(" "); }).join(" | ").split(" ").filter(Boolean);
  }
  // «Due mezzi metri | un mezzo metro tutto margherita | e l'altro metà crudo e metà salsiccia», «tre mezzi metri e una pizza | come li facciamo? | uno margherita e diavola, uno capricciosa…»:
  // il numero detto prima è l'annuncio, poi dice come sono. Se i «come» sono tanti quanti ne ha annunciati, si riscrive «un mezzo metro…» per ognuno e l'annuncio si toglie
  // «uno metà diavola e metà tonno» rimasto come due pizze: rende le parole con «mezzo metro» davanti a «metà». dubbio = i due gusti, quando può essere anche una pizza sola
  function metaPersa(t, perse, righe) {
    function pizzaA(q) { var r = null; trova(t, q).forEach(function (z) { if (z.v && !z.v.soloIng && z.v.cat === "pizza" && (!r || z.len > r.len)) r = { n: z.v.n, len: z.len }; }); return r; }
    for (var k = 0; k < perse.length; k++) {
      var a = perse[k], pa = pizzaA(a + 1), b = perse[k + 1], da = a, n = null, prima = null, q, fine;
      if (!pa) continue;
      if (b != null && t.slice(a, b).indexOf("|") < 0 && pizzaA(b + 1)) {      // «uno metà X e metà Y»
        if (t[da - 1] === "pizza" || t[da - 1] === "pizze") da--; if (NUM[t[da - 1]] != null) { n = t[da - 1]; da--; }
        prima = pizzaA(a + 1).n + "+" + pizzaA(b + 1).n;
      } else {                                                                    // «una X metà Y», «una X e metà Y»
        for (q = Math.max(0, a - 5); q < a; q++) { var pq = pizzaA(q); if (pq && (q + pq.len === a || (q + pq.len === a - 1 && t[a - 1] === "e")) && UNO[t[q - 1]]) { da = q - 1; n = t[q - 1]; prima = pq.n + "+" + pa.n; break; } }
        if (!prima) continue;
        t = t.slice(0, da + 1).concat(["meta"], t.slice(da + 1)); 
      }
      if (NUM[n] > 6) continue;
      var piu = NUM[n] >= 2, uguale = t.slice(0, da).concat([piu ? n : "un", piu ? "mezzi" : "mezzo", piu ? "metri" : "metro"], t.slice(t[da] === "meta" ? da : t.indexOf("meta", da)));
      // «| mezzo metro? | sì»: lo dice lei, subito dopo. È quello, e non si chiede
      var detto = false, giu = uguale.indexOf("|", da), giri = 0;
      while (giu >= 0 && giri < 3) {
        fine = uguale.indexOf("|", giu + 1); var pezzo = uguale.slice(giu + 1, fine < 0 ? uguale.length : fine).join(" ");
        if (/^(?:(?:e|ok|allora|quindi|nel|il|in|sul|di|si|perfetto|va|bene|lo|la|vuoi|vuole|facciamo|fa|come|sempre) )*(?:un )?mezzo metro(?: (?:giusto|vero|quindi|no|si|ok|allora|va|bene))*$/.test(pezzo)) { uguale.splice(giu + 1, (fine < 0 ? uguale.length : fine) - giu - 1, "ok"); detto = true; break; }
        if (!/^(?:(?:si|ok|va|bene|allora|perfetto|esatto|e|quindi|un|attimo) ?)*$/.test(pezzo)) break; giu = fine; giri++;
      }
      return { tok: uguale, dubbio: detto || (/^(?:uno|un)$/.test(n || "") && righe.some(function (r) { return r.cat === "mezzometro" && r.gusti && r.gusti.length; })) ? null : prima };
    }
    return null;
  }
  function annuncioMetri(t) {
    var N9 = { due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6 }, h = -1, k, n = 0, segni = [];
    for (k = 1; k < t.length - 1; k++) if (t[k] === "mezzi" && t[k + 1] === "metri" && N9[t[k - 1]]) { h = k - 1; n = N9[t[k - 1]]; break; }
    // «otto mezzi metri | che gusti? | quattro margherita, due diavola, uno verdure e uno prosciutto»: il conto torna, ogni numero è di mezzi metri (30/12/2026: diventavano pizze)
    (function () {
      var N8 = { due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10 }, q, x, tot, quali, pause, y;
      for (q = 1; q < t.length - 1; q++) if (t[q] === "mezzi" && t[q + 1] === "metri" && N8[t[q - 1]]) {
        for (tot = 0, quali = [], pause = 0, x = q + 2; x < t.length && tot < N8[t[q - 1]]; x++) {
          if (t[x] === "|") { if (++pause > 4) break; continue; } if (t[x] === "mezzo" || t[x] === "mezzi") { quali = []; break; }
          if (NUM[t[x]] == null || NUM[t[x]] > 10 || /^(?:alle|per|le|l'|ore)$/.test(t[x - 1])) continue; for (y = x + 1; y < x + 4 && /^(?:tutt[oaie]|con|di|alla|al|a|meta|sono|li|fai|falli|facciamo)$/.test(t[y] || ""); y++) { }
          if (!trova(t, y).some(function (z) { return z.v && !z.v.soloIng && z.v.cat === "pizza"; })) { quali = []; break; } tot += NUM[t[x]]; quali.push(x);
        }
        if (tot === N8[t[q - 1]] && quali.length >= 2 && quali.some(function (z) { return NUM[t[z]] >= 2; })) { var nuovo = t.slice(); quali.slice().reverse().forEach(function (z) { if (NUM[nuovo[z]] === 1) nuovo.splice(z, 1, "un", "mezzo", "metro"); else nuovo.splice(z, 1, nuovo[z], "mezzi", "metri"); }); nuovo.splice(q - 1, 3); t = nuovo; h = -1; }
        break;
      }
    })();
    if (h < 0) return t;
    function pizzaQui(q) { return trova(t, q).some(function (z) { return z.v && !z.v.soloIng && z.v.cat === "pizza"; }); }
    function comeE(q) { for (var j = q; j < t.length && j < q + 5; j++) { if (t[j] === "|" || NUM[t[j]] != null && j > q) return false; if (pizzaQui(j)) return true; if (!/^(tutto|tutta|con|di|alla|a|meta|il|la|le|metro)$/.test(t[j]) && j > q + 1) return false; } return false; }
    var fine = h + 3; while (fine < t.length && t[fine] !== "|") fine++;
    // subito dopo l'annuncio ci sono già i gusti («due mezzi metri margherita e diavola»): non è un annuncio
    if (fine > h + 3 && comeE(h + 3) && NUM[t[h + 3]] == null) return t;
    // «crudo crudo e rucola»: la stessa parola due volte di fila è detta una volta
    t = t.filter(function (w, j) { return j <= h + 3 || w === "|" || NUM[w] != null || w !== t[j - 1]; });
    // «tonno e cipolla tutto? | sì, tutto»: la ragazza ripete uno di quelli già detti, non è un altro gusto
    (function () {
      var pz = [], da = h + 3, j; for (j = h + 3; j <= t.length; j++) if (j === t.length || t[j] === "|") { if (j > da) pz.push([da, j]); da = j + 1; }
      function nude(x) { return x.filter(function (w) { return !/^(uno|un|una|e|con|tutto|tutta|tutti|si|ok|di|la|il|allora|quindi)$/.test(w); }); }
      for (j = pz.length - 1; j > 0; j--) {
        var x = t.slice(pz[j][0], pz[j][1]), m = nude(x); if (!m.length || m.length > 4 || !/^tutt[oa]$/.test(x[x.length - 1]) || /^(un|mezzo)$/.test(x[0]) && x[1] !== undefined && x[1] === "mezzo") continue;
        var prima = t.slice(h + 3, pz[j][0]).join(" ").split(/ \| | (?:e |che )?(?=(?:uno|l'altro|un mezzo metro|un altro) )/); if (prima.some(function (y) { var w = " " + y + " "; return m.every(function (z) { return w.indexOf(" " + z + " ") >= 0; }); })) t.splice(pz[j][0], x.length, "ok");
      }
    })();
    // «un altro mezzo metro tonno e cotto», «l'altro mezzo metro…», «il secondo mezzo metro…»: il «mezzo metro» ridetto fa parte del segno. Prima restava lì, e dopo
    // il «un mezzo metro» messo al posto di «un altro» ne nasceva un secondo, vuoto: tre mezzi metri invece di due (prova di Dorjan sulla cassa, 31/12/2026)
    function metro9(q) { return t[q] === "mezzo" && t[q + 1] === "metro" ? 2 : 0; }
    function cerca9(anche) {
      var s = []; for (var k = h + 3; k < t.length; k++) {
        if (t[k] === "|") continue;
        if ((t[k] === "un" || t[k] === "uno") && t[k + 1] === "mezzo" && t[k + 2] === "metro") { s.push([k, 3]); k += 2; continue; }
        // «l'altra metà salsiccia e patatine» è l'altra metà dello stesso mezzo metro, non l'altro mezzo metro (telefonata vera del 29/12/2026: due mezzi metri diventavano tre)
        if (t[k] === "l'" && t[k + 1] === "altra" && t[k + 2] === "meta") { k += 2; continue; }
        if (t[k] === "l'altra" && t[k + 1] === "meta") { k++; continue; }
        if (t[k] === "l'" && /^altr[oa]$/.test(t[k + 1] || "") && comeE(k + 2)) { s.push([k, 2 + metro9(k + 2)]); k += 1 + metro9(k + 2); continue; }
        if (/^l'altr[oa]$/.test(t[k]) && comeE(k + 1)) { s.push([k, 1 + metro9(k + 1)]); k += metro9(k + 1); continue; }
        // «allora mezzo metro margherita | l'altro mezzo metro…»: detto senza «un», a inizio frase. Con l'articolo davanti («il mezzo metro margherita ben cotto») parla di uno già detto
        if (t[k] === "mezzo" && t[k + 1] === "metro" && /^(?:\||allora|poi|e|dunque|quindi|ok)$/.test(t[k - 1] || "|") && comeE(k + 2)) { s.push([k, 2]); k++; continue; }
        if (/^(?:primo|secondo|terzo)$/.test(t[k]) && comeE(k + 1)) { var ip = t[k - 1] === "il" ? 1 : 0; s.push([k - ip, 1 + ip + metro9(k + 1)]); k += metro9(k + 1); continue; }      // «il primo margherita e salsiccia, il secondo diavola e verdure»
        if ((t[k] === "uno" || (t[k] === "un" && t[k + 1] === "altro")) && comeE(k + (t[k] === "un" ? 2 : 1))) { var lu9 = t[k] === "un" ? 2 : 1; s.push([k, lu9 + metro9(k + lu9)]); k += lu9 - 1 + metro9(k + lu9); continue; }
        if (anche && t[k] === "un" && pizzaQui(k + 1)) { s.push([k, 1]); continue; }      // «un capricciosa e quattro formaggi»: di una pizza si dice «una»
        if (anche === "una" && t[k] === "una" && t[k - 1] !== "poi" && t[k - 2] !== "poi" && dueGusti(k + 1)) { s.push([k, 1]); continue; }      // «una capricciosa e quattro formaggi»: due pizze sarebbero «una capricciosa e una quattro formaggi»
      }
      return s;
    }
    function coppie() {
      var l = [], q, p, d; for (q = h + 4; q + 2 < t.length; q++) if (t[q] === "e" && t[q + 1] === "meta" && pizzaQui(q + 2)) {
        p = q - 1; while (p > h + 2 && t[p] !== "|" && !pizzaQui(p)) p--; if (p <= h + 2 || t[p] === "|") return [];
        while (p - 1 > h + 2 && t[p - 1] !== "|" && trova(t, p - 1).some(function (z) { return z.v && !z.v.soloIng && z.v.cat === "pizza" && z.len > 1; })) p--;
        while (p - 2 > h + 2 && /^(?:e|con)$/.test(t[p - 1]) && pizzaQui(p - 2)) p -= 2;
        d = p; while (d > h + 3 && /^(?:una|uno|un|meta|altro|altra|l'altro|l'altra|l')$/.test(t[d - 1])) d--;
        l.push([d, p - d]);
      }
      return l;
    }
    function dueGusti(q) { var c = trova(t, q).filter(function (z) { return z.v && !z.v.soloIng && z.v.cat === "pizza"; }).sort(function (a, b) { return b.len - a.len; })[0]; return !!c && t[q + c.len] === "e" && pizzaQui(q + c.len + 1); }
    segni = cerca9(false); if (segni.length < n) { var piu = cerca9(true); if (piu.length !== n) piu = cerca9("una"); if (piu.length === n) segni = piu; }
    // ne manca uno: dopo l'ultimo detto per intero («tutto margherita») arrivano altri gusti con «metà»: è l'altro, il suo «uno» non si è sentito
    if (segni.length === n - 1 && n > 1) {
      for (var j9 = segni[segni.length - 1][0] + segni[segni.length - 1][1]; j9 < t.length && t[j9] !== "|"; j9++);
      for (j9++; j9 < t.length; j9++) { var f9 = t.indexOf("|", j9); if (f9 < 0) f9 = t.length; var s9 = t.slice(j9, f9); if (s9.indexOf("meta") >= 0 && NUM[s9[0] === "e" ? s9[1] : s9[0]] == null) { segni.push([j9, 0]); break; } j9 = f9; }
    }
    // «tre mezzi metri e una pizza | … | e poi uno wurstel e patatine»: quello detto dopo «poi» è la pizza
    for (var j8 = segni.length - 1; j8 >= n && segni.length > n; j8--) { var p8 = segni[j8][0]; if (segni[j8][1] !== 1 || (t[p8 - 1] !== "poi" && t[p8 - 2] !== "poi")) break; t[p8] = "una"; segni.splice(j8, 1); }
    // «due mezzi metri | una margherita e metà wurstel e patatine | diavola e metà bufala»: ogni «e metà» chiude un mezzo metro («uno metà…», «l'altro metà…» non si sono sentiti, 30/12/2026)
    if (segni.length !== n) {
      var cp9 = coppie();
      // «due mezzi metri | metà margherita metà diavola | metà capricciosa metà quattro stagioni»: detto senza la «e» fra le due metà. Si prova a metterla: se così le
      // coppie sono tante quanti i mezzi metri annunciati, erano quelle (31/12/2026: uscivano due mezzi metri a tre gusti e una pizza da sola)
      if (cp9.length !== n) {
        var t0 = t, conE = t.slice(), q7, c7;
        for (q7 = h + 3; q7 < conE.length - 2; q7++) {
          if (conE[q7] !== "meta") continue;
          c7 = trova(conE, q7 + 1).filter(function (z) { return z.v && !z.v.soloIng && z.v.cat === "pizza"; }).sort(function (a, b) { return b.len - a.len; })[0];
          if (c7 && conE[q7 + 1 + c7.len] === "meta") { conE.splice(q7 + 1 + c7.len, 0, "e"); q7 += c7.len + 1; }
        }
        if (conE.length !== t.length) { t = conE; cp9 = coppie(); if (cp9.length !== n) { t = t0; cp9 = []; } }
      }
      if (cp9.length === n) segni = cp9;
    }
    if (segni.length !== n) return t;
    // «…e una pizza»: anche quella è annunciata, se dopo dice quale
    var fa = h + 3; if (t[fa] === "e" && NUM[t[fa + 1]] != null && /^pizz[ae]$/.test(t[fa + 2] || "") && (t[fa + 3] === "|" || t[fa + 3] === undefined)) { for (k = segni[n - 1][0] + segni[n - 1][1] + 1; k < t.length; k++) if (NUM[t[k]] != null && pizzaQui(k + 1) && t.slice(segni[n - 1][0], k).indexOf("|") >= 0) { fa += 3; break; } }
    // e anche la domanda «come li facciamo, i mezzi metri?» non ne aggiunge altri
    var out = [], q = 0; for (k = 0; k < t.length; k++) { if (k === h) { k = fa - 1; continue; } if (k > h && /^(i|il|gli|questi|sti)$/.test(t[k]) && /^mezz[io]$/.test(t[k + 1] || "") && /^metr[io]$/.test(t[k + 2] || "")) { k += 2; continue; } if (q < segni.length && segni[q][0] === k) { out.push("un", "mezzo", "metro"); q++; if (!segni[q - 1][1]) { if (t[k] !== "e") out.push(t[k]); continue; } k += segni[q - 1][1] - 1; continue; } out.push(t[k]); }
    return out;
  }
  // «due dodi burger in menù» si sente spesso «in meno» (voci finte al telefono, 29/12/2026: 5 volte su 24). Vicino a un burger, e se non se ne toglie uno già detto, è il menù
  function menuPerMeno(t) {
    if (t.indexOf("meno") < 1) return t;
    var visti = {}, q = 0, ultimo = -1, primo = false, t2 = t.slice();
    while (q < t.length) {
      var c = trova(t, q).filter(function (z) { return z.v && z.v.cat === "burger"; }).sort(function (a, b) { return b.len - a.len; })[0];
      if (c) { primo = !visti[c.v.n]; visti[c.v.n] = true; q += c.len; ultimo = q; continue; }
      if (t[q] === "meno" && ultimo >= 0 && /^(in|con|al|il)$/.test(t[q - 1]) && (t[q + 1] === undefined || /^(\||con|e|per|si|ok|o|oppure|grazie|completo)$/.test(t[q + 1]))) {
        var pr = t[q - 2];
        if (/^(vuole|vuoi|volete|fai|faccio|facciamo|prendi|prende|prendete|lo|li|la|le|fa|faccia|o|oppure)$/.test(pr) || (primo && (q - 1 === ultimo || (pr === "|" && q - 2 === ultimo)))) t2[q] = "menu";
      }
      q++;
    }
    return t2;
  }
  // «perfetto a dopo ciao spinaci»: dopo i saluti un prodotto senza numero è un rumore, o un altro che parla (telefonata vera del 29/12/2026)
  function dopoISaluti(t) {
    var pz = t.join(" ").split("|").map(function (x) { return x.trim(); }), visto = false;
    return pz.map(function (x) {
      var w = x.split(" "), m = visto ? /^((?:(?:ok|si|va|bene|perfetto|grazie|mille|allora|ci|vediamo|benissimo) )*(?:a dopo|arrivederci|ciao|buona serata|buona giornata)(?: (?:ciao|grazie|a dopo|buona serata|arrivederci|mille))*) (.+)$/.exec(x) : null;
      if (m) { var r = m[2].split(" "), c = trova(r, 0).filter(function (z) { return z.v; }).sort(function (a, b) { return b.len - a.len; })[0]; if (c && c.len === r.length) return m[1]; }
      if (!visto) visto = w.some(function (y, q) { return trova(w, q).some(function (z) { return z.v && !z.v.soloIng; }); });
      return x;
    }).join(" | ").split(" ").filter(Boolean);
  }
  function raddrizza(tok0) {
    var A, s;
    tok0 = aggiungiPause(unisciPause(tok0));
    // «una baby margherita» → «una margherita baby»
    for (var kb = 1; kb < tok0.length - 1; kb++) if (tok0[kb] === "baby" && (NUM[tok0[kb - 1]] != null || /^pizz[ae]$/.test(tok0[kb - 1]))) {
      var pb9 = trova(tok0, kb + 1).filter(function (x) { return x.v && !x.v.soloIng && x.v.cat === "pizza"; }).sort(function (a, b) { return b.len - a.len; })[0];
      if (pb9) { tok0 = tok0.slice(0, kb).concat(tok0.slice(kb + 1, kb + 1 + pb9.len), ["baby"], tok0.slice(kb + 1 + pb9.len)); }
    }
    // ---- parole → codici, codici → parole ----
    function scrivi(t) {
      A = []; var out = [], j = 0;
      while (j < t.length) {
        var cc = trova(t, j).filter(function (x) { return x.v; }), p = null, k, dop = nomeDoppio(t, j);
        if (dop) { out.push("P" + A.length); A.push({ t: t.slice(j, j + dop.len), n: dop.v.cat + " " + dop.v.n, cat: dop.v.cat }); j += dop.len; continue; }
        for (k = 0; k < cc.length; k++) if (!p || cc[k].len > p.len || (cc[k].len === p.len && p.v.soloIng && !cc[k].v.soloIng)) p = cc[k];
        if (p && (p.len > 1 || NUM[t[j]] == null)) {
          var ing = cc.some(function (x) { return x.len === p.len && (x.v.ing || x.v.soloIng); }), let1 = p.v.soloIng ? "I" : p.v.cat === "menu" ? "M" : p.v.cat === "bevanda" ? "B" : ing ? "Q" : "P";
          out.push(let1 + A.length); A.push({ t: t.slice(j, j + p.len), n: p.v.soloIng ? (p.v.pizza || p.v.n) : p.v.n, cat: p.v.cat }); j += p.len; continue;
        }
        if (NUM[t[j]] != null && NUM[t[j]] >= 1 && NUM[t[j]] <= 30) { out.push("N" + A.length); A.push({ t: [t[j]], num: NUM[t[j]] }); j++; continue; }
        out.push(t[j]); j++;
      }
      s = " | " + out.join(" ") + " | ";
    }
    function leggi() { var out = []; s.split(" ").forEach(function (w) { if (!w) return; var m = /^[NPQBMI](\d+)$/.exec(w); if (m) out = out.concat(A[+m[1]].t); else out.push(w); }); return out; }
    function che(c) { return A[+c.slice(1)]; }
    function num(c) { return c ? che(c).num : 1; }
    // la stessa cosa detta prima del punto «fin»
    function gia(c, fin) { var x = che(c), ge = IN_GENERALE[x.t.join(" ")], pr = s.slice(0, fin).match(/[PQB]\d+/g) || []; return pr.some(function (y) { y = che(y); return y.n === x.n || (ge && (typeof ge === "string" ? y.cat === ge : ge.indexOf(y.n) >= 0)); }); }
    function regola(re, fai) { s = s.replace(re, function () { var a = arguments, p = a[a.length - 2], r = fai.apply(null, [a[0]].concat(Array.prototype.slice.call(a, 1, -2)).concat([p])); return r == null ? a[0] : r; }); }
    var della = function (art) { return /^(le|i|gli)$/.test(art) ? "delle" : "della"; };
    scrivi(tok0);

    // ---- pezzo per pezzo, fra una pausa e l'altra ----
    var pz = s.trim().split("|").map(function (x) { return x.trim(); }).filter(Boolean), out = [], k;
    function parole(x) { return (x || "").split(" ").map(function (w) { var m = /^[NPQBMI](\d+)$/.exec(w); return m ? A[+m[1]].t.join(" ") : w; }).join(" "); }
    function conta(x, re) { return ((x || "").match(re) || []).length; }
    function ultimo(re, metti) { for (var q = out.length - 1; q >= 0; q--) if (re.test(out[q])) { out[q] = out[q].replace(re, metti); return true; } return false; }
    for (k = 0; k < pz.length; k++) {
      var x = pz[k], y = pz[k + 1], z = pz[k + 2], px = parole(x), py = parole(y), roba = conta(x, /[PQBM]\d+/g), numeri = conta(x, /N\d+/g), prec = out.join(" ");
      // «una con wurstel | una con wurstel»: la ragazza ripete la modifica
      if (k && px === parole(pz[k - 1]) && forma("^(?:e )?<N> (?:senza|con|col|ben|poco|baby|alta|normal[ei]|al) ").test(x)) continue;
      // «le vuole tagliate? | no grazie», «le taglio? | sì», «come lo vuole cotto?»
      if (/^come (?:lo|la|li|le) (?:vuole|vuoi|volete|preferisce|preferisci|faccio|facciamo)(?: cott[aoei])?$/.test(px)) continue;
      var tg = /^(?:(?:ma|e) )?(?:la|le|lo|li|gliela|gliele) (?:vuole|vuoi|volete|faccio|facciamo|taglio|tagliamo)(?: (gia )?(tagliat[aeio]|ben cott[aeio]|alt[aeio]|sottil[ei]|baby))?$/.exec(px);
      if (tg && y && (tg[2] || /tagli/.test(px))) { if (/^no( grazie| no| normal[ei])?$/.test(py)) { k++; continue; } out.push(tg[2] || "tagliate"); if (/^(si|ok|certo|va bene)( grazie| ok)?$/.test(py)) k++; continue; }
      // gli orari del locale, e gli impegni di chi chiama: non cambiano l'ora di ritiro
      if (!roba && /(^| )(chiudete|chiudi|chiude|chiudiamo|aprite|apre|apriamo|aperti|aperto|aperte)( |$)/.test(px)) { if (/(^| )(che ora|quando)( |$)/.test(px) && y && !conta(y, /[PQBM]\d+/g) && /N\d+/.test(y)) k++; continue; }
      if (!roba && /^(e )?se (faccio|facciamo|sono|siamo|arrivo) (in )?(tardi|ritardo)/.test(px)) continue;
      if (!roba && /^(poi|perche|che|siccome|tanto) .*(all|alle|le) .*\b(ho|abbiamo|devo|dobbiamo|comincia|inizia|parte)\b/.test(px)) continue;
      // «che birre avete? | moretti, ichnusa e bud», «cosa c'è dentro? | cotto, carciofi e funghi», «da bere coca, birra, acqua?»: un elenco, nessuno ordina
      if (y && !conta(y, /N\d+/g) && !/(^| )(senza|con|nome|vorrei|per|me)( |$)/.test(py) && conta(y, /[PQB]\d+/g) >= (/^(noi )?(abbiamo|ci sono|c' e|ho)( |$)/.test(py) ? 1 : 2) && /(^| )(che|quali|quale) .*(avete|hai|ha|ci sono|c' e|fate|tenete)( |$)/.test(px)) { out.push(x); k++; continue; }
      if (y && !conta(y, /[NPBM]\d+/g) && conta(y, /[QI]\d+/g) >= 2 && !/(^| )(senza|con|pizza|piadina|panino|nome|vorrei|per|me)( |$)/.test(py) && /(^| )(cosa c' e|cosa ha|com' e fatt[ao]|cosa ci (?:metti|mettete|va))( (dentro|sopra))?$/.test(px)) { out.push(x); k++; continue; }
      // «la margherita sei, la diavola otto»: i prezzi · «la gustosa ha i friarielli», «la boscaiola è bianca con…», «la diavola è piccante»: com'è fatta
      if (forma("^(?:<A> )?<P> <N>(?: e (?:<N>|mezza))?(?: euro)?(?: e)?(?: (?:<A> )?<P> <N>(?: e (?:<N>|mezza))?(?: euro)?(?: e)?)+$").test(x) && forma("^<A> ").test(x)) continue;
      if (/(^| )che differenza( |$)/.test(px)) continue;
      var fate9 = forma("^(?:(?:ma|e|poi|scusa|scusi) )*(?:<A> )(<P>|<CAT>) (?:la|lo|le|li) (?:fate|avete|fanno|potete|puoi)(?: .*)?$").exec(x); if (!numeri && fate9 && !new RegExp("(^| )" + parole(fate9[1]) + "( |$)").test(parole(prec))) { if (/^(si|no|certo)( |$)/.test(py) && !conta(y, /[PQBN]\d+/g)) k++; continue; }
      if (!numeri && forma("^(?:(?:ma|e|no|si|allora|guardi|guarda|beh) )*<A> <P> (?:ha|hanno|contiene|sarebbe) ").test(x)) { if (/^(si|no|certo)( |$)/.test(py) && !conta(y, /[PB]\d+/g) && !conta(y, /N\d+/g)) k++; continue; }
      if (!numeri && forma("^(?:(?:ma|e|no|si|allora|guardi|guarda|beh) )*<A> <P> (?:e|sono) ").test(x) && /^\S.* (?:e|sono) (?:(?:molto|tanto|un po'|abbastanza|piu|proprio|sempre) )?(?:bianc|ross[ae]|piccant|buon|quella con|fatt[ae] con|senza|con)/.test(px.replace(/^(?:(?:ma|e|no|si|allora|guardi|guarda|beh) )*/, "")) && !/^\S+ \S+ e con /.test(px)) { if (/^(un po'|si|no|molto|abbastanza|poco)$/.test(py)) k++; continue; }
      // «moretti o ichnusa?», «dodi, classic o chicken?»: è lei che chiede quale
      if (!numeri && roba >= 2 && prec && !/(^| )(cotto|crudo)( |$)/.test(px) && forma("^(?:(?:allora|ma|e|<A>|vuole|vuoi) )*<P>(?: (?:(?:<A>|e) )*<P>)* o (?:<A> )?<P>$").test(x)) { var sc9 = y && /^([PQB]\d+)(?: grazie| ok| va bene)?$/.exec(y); if (sc9 && (x.match(/[PQB]\d+/g) || []).some(function (c) { return che(c).n === che(sc9[1]).n; }) && !/(^| )(birr[ae]|acqu[ae]|the|te|bibit[ae]|burger|hamburger|pizz[ae]|panin[oi]|piadin[ae])( |$)/.test(parole(prec)) && !(prec.match(/[PQB]\d+/g) || []).some(function (c) { return che(c).n === che(sc9[1]).n; })) pz[k + 1] = "una " + y; continue; }      // («coca o fanta? | fanta»: è la risposta)
      // «la cipolla va bene?»
      if (forma("^(?:<A> )?(?:Q\\d+|I\\d+) (?:va bene|la tengo|la lascio|le lascio|li lascio|ok)$").test(x) && prec) { if (/^no( grazie)?$/.test(py)) { out.push("senza " + /[QI]\d+/.exec(x)[0]); k++; } else if (/^(si|ok|certo|va bene)( grazie| certo)?$/.test(py)) k++; continue; }
      // «una prosciutto | cotto? | sì», «… | cotto? | no crudo»
      if (/^(?:con il |col |al |il )?(cotto|crudo)$/.test(px) && /prosciutto$/.test(parole(out[out.length - 1] || ""))) {
        var quale0 = /(cotto|crudo)$/.exec(px)[1], no0 = /^no (?:con il |il |al )?(cotto|crudo)( grazie)?$/.exec(py); if (no0) quale0 = no0[1];
        out[out.length - 1] = parole(out[out.length - 1]).replace(/prosciutto$/, quale0); scriviIn(out.length - 1); if (no0 || /^(si|ok|certo|va bene)( grazie)?$/.test(py)) k++; continue;
      }
      var bibite = (px.match(/(^| )(coca|birra|birre|acqua|fanta|sprite|the|te|vino)(?= |$)/g) || []).length; if (bibite > roba) roba = bibite;
      if (!numeri && roba >= 2 && /^(da bere|vuole|vuoi|volete|abbiamo|noi abbiamo|c' e|ci sono)( |$)/.test(px) && prec && (roba >= 3 || RIFIUTA.test(py) || conta(y, /N\d+/g))) { if (RIFIUTA.test(py)) k++; continue; }
      // «è bianca | sì va bene»: dice com'è la pizza
      if (/^(e|sono) (tutt[ae] )?(bianc[ah]e?|ross[ae])$/.test(px) && /^(si|ok|va bene|certo|perfetto|bene)( |$)/.test(py) && /[PQ]\d+$/.test(out[out.length - 1] || "")) continue;
      // «la cipolla la vuole? | no»
      if (/^(?:(?:ma|e|con) )?(?:la|il|le|i|gli|l') [QI]\d+ (?:la|lo|le|li) (?:vuole|vuoi|volete|metto|mettiamo|lascio|lasciamo|tengo)$/.test(x)) { var ci = /[QI]\d+/.exec(x)[0]; if (RIFIUTA.test(py)) { out.push("senza " + ci); k++; } else if (/^(si|ok|certo|va bene)( grazie| certo)?$/.test(py)) k++; continue; }
      var coda9 = /^(.*[PQBN]\d+) (?:la|il|le|i|gli|l') ([QI]\d+) (?:la|lo|le|li) (?:vuole|vuoi|volete|metto|mettiamo|lascio)$/.exec(x);
      if (coda9) { out.push(coda9[1]); if (/^no( grazie)?$/.test(py)) { out.push("senza " + coda9[2]); k++; } else if (/^(si|ok|certo|va bene)( grazie| certo)?$/.test(py)) k++; else if (y && /^no senza/.test(py)) pz[k + 1] = y.replace(/^no /, ""); continue; }
      // «vuole una coca? | no grazie», «con le patatine? | no solo quello», «ti metto due coche? | no una fanta»
      if (y && prec && (roba || /[I]\d+/.test(x)) && ((OFFRE.test(" " + px + " ") && !/(^| )(io|lui|lei|mio|mia|marito|moglie|figlio|figlia|fratello|sorella|bambin[oai]|lo voglio|la voglio)( |$)/.test(px)) || (!numeri && /^(con|anche|pure|e anche) /.test(x)))) {
        if (RIFIUTA.test(py) || /^no senza$/.test(py)) { k++; continue; }
        if (/^no (?:N\d+ |solo )/.test(y) && !/^no N\d+ (?:$|grazie|per)/.test(y) && conta(y, /[PQB]\d+/g)) { pz[k + 1] = y.replace(/^no /, ""); continue; }
        var qn = /^(?:si|ok|certo|si si) (N\d+)(?: grazie| ok)?$/.exec(y), ult = /(?:N\d+ |(?:la|le|il|i|gli|l'|delle|dei) )?([PQB]\d+)$/.exec(x);
        if (qn && ult) { out.push(x.slice(0, ult.index) + qn[1] + " " + ult[1]); k++; continue; }
        if (ult && /^(?:si|ok|certo|si si) N\d+ [PQB]\d+/.test(y)) { var due1 = /^\S+(?: si)? N\d+ ([PQB]\d+)/.exec(y); if (due1 && che(due1[1]).t.join(" ").split(" ")[0] === che(ult[1]).t.join(" ").split(" ")[0]) continue; }
      }
      // «una margherita | mozzarella di bufala? | no normale»
      if (y && prec && !numeri && /[PQI]\d+/.test(x) && x.split(" ").length <= 4 && /^no (normale|normali|classica)( grazie)?$/.test(py)) { k++; continue; }
      // «una coca | no anzi niente», «no lascia stare»
      if (y && /^(?:e |poi |anche )*N\d+ [PQB]\d+$/.test(x) && /^(?:no )?(?:anzi )?(?:niente|no|lascia stare|lascia perdere|lasciamo stare|lasciamo perdere)(?: (?:niente|grazie|va bene|basta cosi|cosi|basta|scus[ai]))*$/.test(py) && /anzi|niente|lasc/.test(py) && prec) { k++; continue; }
      // «normali o zero? | normali», «lattina o bottiglia?», «cotto o crudo?», «alta o normale?»
      var sc = /^(?:(?:la|le|li|lo|il|i|al|alla|in|da|a|con|di|vuole|vuoi|volete|la vuole|le vuole|le vuoi|la vuoi|la fai|la faccio) )*([a-z]+|[NPQIB]\d+)(?: [a-z']+)? o (?:(?:la|le|li|lo|il|i|al|alla|in|da|a|con|di) )*([a-z]+|[NPQIB]\d+)$/.exec(x), g1, g2;
      if (sc && prec) {
        g1 = parole(sc[1]).split(" ").pop(); g2 = parole(sc[2]).split(" ").pop(); var gr = SCELTE[g1], g3 = SCELTE[g2]; if (gr === "impasto" && g3 === "tipo" && g2 !== "zero" || gr === "tipo" && g3 === "impasto") gr = g3 = "impasto";
        if (gr && gr === g3 && g1 !== g2) {
          var ris = py.replace(/^(?:(?:si|ok|allora|no|ah|eh|la|le|il|in|al|con|alla|da|a|tutt[ei]|tutta) )+/, "").replace(/( grazie| ok| per favore| va bene)+$/, ""), quale = SCELTE[ris.split(" ")[0]] ? ris.split(" ")[0] : "", misto = y && conta(y, /N\d+/g) >= 1;
          if (gr === "salume" && /prosciutto/.test(parole(prec))) {
            if (misto) { ultimo(/(?:N\d+ )?(?:al |con il |con |col )?([QIP]\d+)(?=$| )(?!.*[QIP]\d+)/, y); k++; continue; }
            if (quale) { for (var q9 = out.length - 1; q9 >= 0; q9--) if (/prosciutto/.test(parole(out[q9]))) { out[q9] = parole(out[q9]).replace(/prosciutto(?: cotto| crudo)?(?!.*prosciutto)/, quale); scriviIn(q9); break; } k++; continue; }
            continue;
          }
          if (gr === "tipo") { if (misto) { pz[k + 1] = parole(y).replace(/(?:e )?(?:un'|una|un|due|tre|quattro|cinque|sei) normal[ei]/, "").replace(/^ *e /, "").trim(); if (!pz[k + 1]) k++; else { scriviPz(k + 1); } } else if (/^normal/.test(quale)) k++; continue; }
          if (gr === "formato") { if (/^(bottigli|grand)/.test(quale)) { for (var q8 = out.length - 1; q8 >= 0; q8--) if (/coc[ah]/.test(parole(out[q8]))) { out[q8] = parole(out[q8]).replace(/(coca cola|coca|coche)(?!.*coc[ah])/, "$1 in bottiglia"); scriviIn(q8); break; } k++; } else if (quale) k++; continue; }
          if (gr === "impasto") { if (/^normal/.test(quale)) k++; continue; }
          if (gr === "quattro") { if (quale) { for (var q7 = out.length - 1; q7 >= 0; q7--) if (/quattro (stagioni|formaggi)/.test(parole(out[q7]))) { out[q7] = parole(out[q7]).replace(/quattro (stagioni|formaggi)(?!.*quattro (stagioni|formaggi))/, "quattro " + quale); scriviIn(q7); break; } k++; } continue; }
          if (gr === "dove" && /^(dentro|sopra)/.test(quale)) { k++; continue; }
          if (gr === "dove") continue;
        }
      }
      out.push(x);
    }
    function ricodifica(t) { var base = A, s0 = s; scrivi(t.split(" ").filter(Boolean)); var r = s.replace(/^ \| | \| $/g, "").replace(/\b([NPQBMI])(\d+)\b/g, function (m, a, b) { return a + (base.length + +b); }); A = base.concat(A); s = s0; return r; }
    function scriviIn(q) { out[q] = ricodifica(out[q]); }
    function scriviPz(q) { pz[q] = ricodifica(pz[q]); }
    s = " | " + out.join(" | ") + " | ";

    // ---- le frasi intere ----
    // «volevo dire tre», «cioè tre margherite», «non due ma tre», «è il contrario: tre margherite e due diavole» → «anzi…»
    regola(F.nonSono, function (m, p, n, o) { return gia(p, o) ? " anzi " + n + " " + p : null; });
    regola(F.nonDue, function () { return " anzi "; });
    regola(F.corregge, function (m, o) {
      var dopo = /^ N\d+ ([PQB]\d+)/.exec(s.slice(o + m.length)), c = dopo && dopo[1];
      if (c && !gia(c, o)) return /cioe|detto|erano|dicev/.test(m) ? (/\|/.test(m) ? " |" : "") : null;
      return " anzi";
    });
    regola(F.anziPausa, function (m, o) {
      if (!/\||aspett|guard|sent|si|ok|cosa/.test(m)) return null;
      if (/^ no \|/.test(m) && forma("(?:^|\\|) (?:no )?(?:la|il|lo|l') (?:<P>)$").test(s.slice(0, o))) return null;      // «no la boscaiola no | una…»: il «no» toglie la boscaiola, non corregge un numero
      var pezzo = s.slice(0, o).split("|"); if (/^ no \|/.test(m) && !/[PQB]\d+/.test(pezzo[pezzo.length - 2] || "") && !(/N\d+/.test(pezzo[pezzo.length - 2] || "") && !/^ (?:<FAI> )?N\d+ [PQB]/.test(s.slice(o + m.length)))) return null;      // «tagliata? | no | due margherite»: il «no» risponde
      var c = forma("^ (?:<FAI> )?<N> (?:<CAT> )?(<P>)").exec(s.slice(o + m.length));
      if (c ? !gia(c[1], o) : !forma("^ (?:<FAI> )?<N> (?:\\||e|per|grazie|scus[ai]|sol[aeio]|va|dai|ok|si) ").test(s.slice(o + m.length))) return null;
      return " anzi";
    });
    regola(F.invece, function (m, p, n, o) { return gia(p, o) ? " anzi " + n + " " + p : null; });
    regola(F.anziDi, function (m, n, p, o) { return gia(p, o) ? " anzi " + n + " " + p : null; });
    // «togline una di coca», «una in meno di margherita», «tolgo una diavola», «la diavola non serve», «non voglio più la diavola», «niente coca»
    regola(F.togliTutto, function () { return " togli tutto"; });
    regola(F.togliamola, function (m, p) { return " togli " + p; });
    regola(F.allora, function (m) { var o = arguments[arguments.length - 1]; return (m.match(/[PQB]\d+/g) || []).every(function (c) { return gia(c, o); }) ? "" : null; });      // «allora crudo e bufala»: rilegge
    regola(F.togliDi, function (m, n, p) { return " togli " + n + " " + p; });
    regola(F.inMeno, function (m, n, p) { return " togli " + n + " " + p; });
    regola(F.togliPausa, function (m, t) { return " " + t + " "; });
    regola(F.pausaVia, function (m, c) { return " | " + c + " "; });
    regola(F.togli, function (m, p, o) { return /^[PB]/.test(p) && !gia(p, o) ? null : " togli"; });
    regola(F.nonLa, function (m, art, p, piu, o) { return " " + art + " " + p + " non la voglio" + (piu || (/^[PB]/.test(p) && gia(p, o)) ? " piu" : ""); });
    regola(F.nonVoglio, function (m, piu, p, o) { return gia(p, o) && (piu || /^[PB]/.test(p)) ? " la " + p + " non la voglio piu" : null; });
    regola(F.niente, function (m, piu, p, o) {
      if (/^Q/.test(p)) { if (che(p).t.join(" ") !== "patatine" || !/(^| )(patatine fritte|patate fritte|con patatine|con le patatine)( |$)/.test(parole(s.slice(0, o)))) return null;
        var ultP = (s.slice(0, o).match(/[PQB]\d+/g) || []).pop(); if (!ultP || !/^(burger|fritto|bevanda)$/.test(che(ultP).cat)) return null; return " | le patatine non la voglio piu"; }
      return gia(p, o) ? " | la " + p + " non la voglio piu" : null; });
    // «una coca la cambio con una fanta», «mi cambi la diavola con una napoli», «una margherita falla marinara» → «al posto della diavola una napoli»
    function scambia(m, prima, p1, n2, p2, o) {
      if (!gia(p1, o) || /^(BIANCA|ROSSA)$/.test(che(p2).n) || che(p1).n === che(p2).n || (/^Q/.test(p1) && /^Q/.test(p2) && !n2)) return null;
      return " al posto " + prima + " " + p1 + " " + (n2 || (/\bN\d+$/.test(prima) ? prima.split(" ").pop() : "una")) + " " + p2;
    }
    regola(F.unaCambia, function (m, n1, p1, n2, p2, o) { return scambia(m, "di " + n1, p1, n2, p2, o); });
    regola(F.unaFalla, function (m, n1, p1, n2, p2, o) { return scambia(m, "di " + n1, p1, n2, p2, o); });
    regola(F.laAnzi, function (m, art, p1, n2, p2, o) { return scambia(m, della(art), p1, n2, p2, o); });
    regola(F.laCambia, function (m, art, p1, n2, p2, o) { return scambia(m, della(art), p1, n2, p2, o); });
    regola(F.laFalla, function (m, art, p1, n2, p2, o) { return scambia(m, della(art), p1, n2, p2, o); });
    regola(F.cambiaLa, function (m, art, p1, n2, p2, o) { return scambia(m, /^N/.test(art) ? "di " + art : della(art), p1, n2, p2, o); });
    regola(F.inveceChe, function (m, art, p1, o) { return gia(p1, o) ? " al posto " + della(art) + " " + p1 : null; });
    regola(F.postoPausa, function (m, np, d, p) { return " " + np + " al posto " + d + " " + p; });
    // «quante? | tre»
    regola(F.quanteDi, function (m, p, n, o) { return gia(p, o) ? " | anzi " + n + " " + p : null; });
    regola(F.quanteP, function (m, p, o) { return gia(p, o) ? "" : null; });
    regola(F.quante, function (m, p, n) { return " " + n + " " + p; });
    regola(F.manca, function (m, n, p) { return num(n) === 1 ? " un' altra " + p : " altre " + n + " " + p; });
    // «non ho la coca», «la coca non c'è», «ho finito la bufala» → «la coca e finita»
    regola(F.finitaA, function (m, p, o) { return " la " + p + " e finita"; });
    regola(F.finitaB, function (m, p, o) { return " la " + p + " e finita"; });
    // «prima delle otto non riesco» → «per le otto»
    regola(F.prima, function (m, h) { return " per le " + h.trim(); });
    s = s.replace(/ c' e anche (?=N\d+ [PQB]\d+ )/g, " anche ");
    regola(F.zeroLa, function (m, a, p) { return " " + a + " " + p + " zero"; });
    // «una pizza con la pancetta… | la pizza pancetta, cheddar…»: con «la» è quella già detta, non un'altra (telefonata vera del 29/12/2026)
    regola(F.laPizza, function (m, ma, art, p, o) { return gia(p, o) && /^(pizza|burger)$/.test(che(p).cat) ? " | " + ma + art + " " + p : null; });
    s = s.replace(/(?: \|)+(?= )/g, " |");
    return leggi().join(" ").replace(/^(?:\| )+/, "").replace(/(?: \|)+$/, function (m) { return tok0[tok0.length - 1] === "|" ? " |" : ""; }).split(" ").filter(Boolean);
  }

  // «piadina crudo», «panino salsiccia», «insalatona primavera»: la categoria e il nome insieme
  var CAT_DOPPIA = { piadina: "piadina", piadine: "piadina", panino: "panino", panini: "panino", insalatona: "insalatona", insalatone: "insalatona" };
  function nomeDoppio(tok, j) {
    var cat = CAT_DOPPIA[tok[j]]; if (!cat) return null;
    var k = j + 1; if (/^(al|alla|con|col|di)$/.test(tok[k] || "")) k++; if (/^(il|la|lo|l')$/.test(tok[k] || "") && k === j + 2) k++;
    var c = trova(tok, k).filter(function (x) { return x.v && x.v.cat === cat && !x.v.soloIng; })[0];
    return c ? { v: c.v, len: k - j + c.len } : null;
  }

  // ---------- righe ----------
  function clona(r) {
    return { qta: r.qta, qtaDetta: r.qtaDetta, n: r.n, cat: r.cat, reparto: r.reparto, mod: r.mod.slice(), note: r.note.slice(),
      gusti: r.gusti ? r.gusti.map(function (g) { return { n: g.n, mod: g.mod.slice(), ing: g.ing }; }) : null, dubbio: r.dubbio,
      dubbi: r.dubbi ? r.dubbi.slice() : null, ing: r.ing, aperto: false, inPiu: r.inPiu };
  }

  function capisci(testo, opz) {
    opz = opz || {};
    var ecoTolti9 = opz.ecoTolti || {};      // quante ripetizioni si sono tolte prima di leggere, per prodotto (ecoUguale): servono se poi lei rilegge un numero più alto
    var adesso = opz.adesso || new Date();
    var tok = opz.tok ? opz.tok.slice() : L.chiave(testo).split(" ").filter(Boolean), pieni = "";
    // quello che la ragazza dice del locale non è dell'ordine (telefonate vere del 29/12/2026): «siamo pieni fino alle dieci», «l'impasto bianco l'abbiamo finito», «ti richiamo tra cinque minuti»
    if (!opz.tok && !opz.grezzo && /pien[io]|impasto|chiam|sentiamo|risento|glutine/.test(testo)) tok = (" " + tok.join(" ") + " ")
      .replace(/ (?:siamo )?pien[io] (?:fino|fin|fina|fine|prima) (?:a|alle|all'|le|delle) ((?:(?:sei|sette|otto|nove|dieci|undici|dodici|una|venti|ventuno|ventidue|e|un|quarto|quarti|tre|mezza|meno|trenta|quindici|quaranta|quarantacinque|cinque|cinquanta) )+)/g, function (m, h) { pieni = h.trim(); return " | "; })
      .replace(/ (?:non (?:abbiamo|c' e|ho)(?: piu)?|abbiamo finito|abbiamo piu) (?:l' |il |di |dell' )?impasto(?: (?:bianco|soffice|integrale|cereali|normale|classico))?(?= )/g, " |").replace(/ (?:l' |il )?impasto(?: (?:bianco|soffice|integrale|cereali|normale|classico))? (?:(?:lo |l' )?non (?:c' e|ce l' abbiamo)(?: piu)?|(?:lo |l' )?(?:abbiamo |ho |e )?(?:finito|terminato))(?= )/g, " |")
      .replace(/ (?:guarda |guardi )?(?:il |la |le |che )?senza (?:il )?glutine (?:noi |purtroppo )*(?:non (?:lo|la|le|li|l'|ce l'|ne) (?:facciamo|abbiamo|ho|faccio|fanno|teniamo)|non c' e)(?: piu)?(?= )/g, " | glutine non abbiamo |")
      .replace(/ (?:(?:ti|vi|la|mi|le) (?:richiam[oi]|chiam[oi]|risento|sento)|tre chiamo|ci sentiamo)(?: (?:tra|fra) (?:\S+ ){1,3}?(?:minut[oi]|ora|mezz'ora|attimo|momento|poco))?(?= )/g, function (m) { return / (?:tra|fra) /.test(m) ? " |" : m; }).split(" ").filter(Boolean);
    // «un un terzo», «una una margherita»: l'orecchio a volte raddoppia l'articolo
    tok = tok.filter(function (w, k) { return !(UNO[w] && UNO[tok[k + 1]]); });
    // «due tonno | cipolla tutte e due»: la cipolla va su quelle due, non è un'altra pizza
    if (!opz.tok) tok = tok.map(function (w, k) {
      if (!/^tutt[ie]$/.test(w) || !(NUM[tok[k + 1]] >= 2 || (tok[k + 1] === "e" && NUM[tok[k + 2]] >= 2))) return w;
      var a1 = k; while (a1 > 0 && tok[a1 - 1] !== "|") a1--;
      if (a1 > 0 && k > a1 && trova(tok, a1).some(function (x) { return a1 + x.len === k && (x.ing || x.soloIng || (x.v && x.v.ing)); })) tok["con" + a1] = 1;
      return w;
    }).reduce(function (l, w, k) { if (tok["con" + k]) l.push("con"); l.push(w); return l; }, []);
    // «venti cotta»: è «ben cotta» sentito male
    tok = tok.map(function (w, k) { return w === "venti" && /^cott[aeio]$/.test(tok[k + 1] || "") ? "ben" : w; });
    // «una poca formaggi», «una bock formaggi», «una coca stagioni»: era «quattro» (sentito così sulla cassa il 29/12/2026, tre volte su cinque)
    tok = tok.map(function (w, k) { return /^(poca|poco|bock|coca|quanta|quanto|quarto|quarta)$/.test(w) && /^(formaggi|stagioni)$/.test(tok[k + 1] || "") && NUM[tok[k - 1]] != null ? "quattro" : w; });
    // «due coca zero una strie»: di stria si dice «una stria»; «una strie» è «una sprite» sentita male (banco con la cappa accesa, 29/12/2026)
    // Ma dopo una pizza e prima delle bibite («una rossa con le acciughe e una strie | da bere niente?») è la stria: lì si chiede (cassa, 30/12/2026)
    var strieB = !!opz.strieB;
    tok = tok.map(function (w, k) {
      if (w !== "strie" || !UNO[tok[k - 1]]) return w;
      var prima9 = vociIn(tok.slice(0, k).filter(function (x) { return x !== "|"; })); if (prima9.length && prima9[prima9.length - 1].cat === "pizza" && prima9.every(function (x) { return x.cat !== "bevanda"; })) { strieB = true; return "stria"; }
      return "sprite";
    });
    // «da bere? | un tè alla pesca e una stria»: in mezzo alle bibite è la sprite (cassa, 30/12/2026)
    if (!opz.tok && tok.indexOf("stria") >= 0) tok = tok.map(function (w, k) {
      if (w !== "stria" || !UNO[tok[k - 1]] && !(NUM[tok[k - 1]] >= 2)) return w;
      if (tok.slice(0, k).some(function (x, q) { return x === "stria" && (tok[q - 2] === "|" || q < 2) && (tok[q + 1] === "|" || tok[q + 1] === "e"); }) && !tok.slice(0, k).some(function (x) { return /^(?:coc[ah]e?|fanta|the|te|acqu[ae]|birr[ae])$/.test(x); })) return w;      // l'ha già detta da sola, e di bibite non si parlava
      var a9 = tok.lastIndexOf("|", k) + 1, f9 = tok.indexOf("|", k); if (f9 < 0) f9 = tok.length; if (/^(?:tagliat[ae]|ben|con|senza|alta|sottile|bianca|al|di)$/.test(tok[k + 1] || "")) return w; var altri9 = vociIn(tok.slice(a9, k)).filter(function (x) { return x.nomi.indexOf("STRIA") < 0; });
      var chiede9 = / da bere (?:\| )?(?:(?:si|ok|allora|un attimo|eh) (?:\| )?)*$/.test(" " + tok.slice(Math.max(0, a9 - 8), a9).join(" ") + " ") && altri9.length === 0;
      return chiede9 || (altri9.length && altri9.every(function (x) { return x.cat === "bevanda"; })) ? "sprite" : w;
    });
    // «per le otto menù quarto», «alle nove menù dieci»: è «meno un quarto», «meno dieci» (col rumore della pizzeria, 29/12/2026)
    tok = tok.map(function (w, k) {
      if (w !== "menu" || NUM[tok[k - 1]] == null || !/^(le|alle|all'|l'|ore|verso)$/.test(tok[k - 2] || "")) return w;
      if (/^quart[oi]$/.test(tok[k + 1] || "")) return "meno un";
      return (tok[k + 1] === "un" && /^(quarto|quattro)$/.test(tok[k + 2] || "")) || /^(cinque|dieci|venti|venticinque)$/.test(tok[k + 1] || "") ? "meno" : w;
    }).join(" ").replace(/meno un quarti/g, "meno un quarto").split(" ").filter(Boolean);
    // «per che ora? | alle nove alle dieci»: di fila, senza respiro, sono le nove e dieci. L'altra ora si fa vedere (30/12/2026)
    var altraOraB = opz.altraOraB || null;
    if (!opz.tok) tok = (" " + tok.join(" ") + " ").replace(/ (\S+) (le|alle) (sei|sette|otto|nove|dieci|undici|dodici|diciotto|diciannove|venti|ventuno|ventidue) (?:alle|le) (cinque|dieci|venti)(?= (?:\||a nome|nome|grazie|va|ok|si|ciao)| $)/g, function (m, p9, a, h, mi) { if (/^(?:tra|fra|dalle|verso|o|ma|anzi|no)$/.test(p9) || NUM[h] === NUM[mi]) return m; altraOraB = mi; return " " + p9 + " " + a + " " + h + " e " + mi; }).trim().split(" ").filter(Boolean);
    // «per le otto e mezza | all'una una coca e due margherite»: l'ora c'era già, e «allora» si è sentito «all'una»
    var suoi1 = tok.indexOf("all'"), oraPrima = false, k1; for (k1 = 0; k1 < suoi1 - 1; k1++) if ((tok[k1] === "le" || tok[k1] === "alle") && NUM[tok[k1 + 1]] != null) oraPrima = true;
    if (oraPrima && tok[suoi1 + 1] === "una") {
      var con1 = tok[suoi1 + 2] === "con" ? 3 : 2;                                                      // «all'una con coca»: «allora una coca»
      if (NUM[tok[suoi1 + 2]] != null) tok.splice(suoi1, 2, "allora"); else if (trova(tok, suoi1 + con1).some(function (x) { return x.v; })) tok.splice(suoi1, con1, "allora", "una");
    }
    // «rossi | otto birra ciao ciao»: «per le» si è perso, e la birra è un saluto sentito male. Otto birre senza dire quali non le ordina nessuno così
    tok = tok.map(function (w, k) { return ORE_PAROLA[w] >= 7 && ORE_PAROLA[w] <= 9 && tok[k + 1] === "birra" && tok[k + 2] === "ciao" && !/^(le|alle|ore)$/.test(tok[k - 1] || "") ? "per le " + w : w; }).join(" ").split(" ").filter(Boolean);
    // «per le otto birra ciao ciao», «per le otto birra | ciao», «birra | ciao»: una birra così non la ordina nessuno, è un saluto sentito male
    tok = tok.filter(function (w, k) { return !(w === "birra" && (tok[k + 1] === "ciao" || (tok[k + 1] === "|" && tok[k + 2] === "ciao")) && !(UNO[tok[k - 1]] || (NUM[tok[k - 1]] != null && !/^(le|alle|all'|l'|ore)$/.test(tok[k - 2] || "")))); });
    // «birrai bud»: «birre bud». («Mastri birrai» è un nome)
    tok = tok.map(function (w, k) { return w === "birrai" && tok[k - 1] !== "mastri" && trova(tok, k + 1).some(function (x) { return x.v && x.v.cat === "bevanda"; }) ? "birre" : w; });
    // «al posto carciofi il salamino»: «al posto dei carciofi»
    tok = tok.map(function (w, k) { return w === "posto" && tok[k - 1] === "al" && !/^(di|del|dei|della|delle|dello|degli|dell'|d'|suo|loro|la|il|lo|le|i|gli|l'|\|)$/.test(tok[k + 1] || "|") && trova(tok, k + 1).length ? "posto di" : w; }).join(" ").split(" ").filter(Boolean);
    // «non la boscaiola no»: «no, la boscaiola no» · «anzi diavola sola»: «anzi una diavola sola»
    tok = tok.map(function (w, k) {
      var c4;
      if (w === "non" && /^(la|le|il|i|lo|gli|l')$/.test(tok[k + 1] || "")) { c4 = trova(tok, k + 2)[0]; if (c4 && tok[k + 2 + c4.len] === "no") return "no"; }
      if (w === "anzi" && NUM[tok[k + 1]] == null) { c4 = trova(tok, k + 1)[0]; if (c4 && c4.v && !c4.plurale && /^sol[oa]$/.test(tok[k + 1 + c4.len] || "") && !trova(tok, k + 2 + c4.len).length) return "anzi una"; }
      return w;
    }).join(" ").split(" ").filter(Boolean);
    // «spinaci nome», «venti noci il nome»: era «mi dici il nome» (telefonate vere del 29/12/2026)
    tok = tok.filter(function (w, k) { return !(/^(spinaci|noci|zucchini|porcini|poca|crostini)$/.test(w) && !/^(con|senza|e|di|agli|gli|i|le|ai)$/.test(tok[k - 1] || "") && (tok[k + 1] === "nome" || /^(il|un|gli|due|di|anche)$/.test(tok[k + 1] || "") && tok[k + 2] === "nome")); });
    // «e un alto senza patatine»: «un altro» (telefonata vera del 29/12/2026). Di una pizza si dice «alta»
    tok = tok.map(function (w, k) { return w === "alto" && tok[k - 1] === "un" ? "altro" : w; });
    // «una patatina con zola e spinaci»: è la pizza con le patatine, le porzioni non hanno il gorgonzola. (Con ketchup, maionese o cheddar invece sì)
    tok = tok.map(function (w, k) { if (w !== "patatina" || !/^(con|coi|col)$/.test(tok[k + 1] || "") || /^(porzione|di|e)$/.test(tok[k - 1] || "")) return w; var q = k + 2; while (/^(il|lo|la|le|i|gli|l')$/.test(tok[q] || "")) q++; return /^(zola|gorgonzola|spinaci|funghi|olive|cipolla|salsiccia|wurstel|speck|tonno|cotto|crudo|prosciutto|radicchio|melanzane|zucchine|peperoni|rucola|salamino|carciofi|acciughe|capperi|porcini|noci|bufala|mozzarella|stracchino|pomodorini|salmone)$/.test(tok[q] || "") ? "patatine" : w; });
    // «una patate patatine»: detta una volta, sentita due. Con «patate» davanti è la porzione
    tok = tok.map(function (w, k) { return w === "patatine" && tok[k - 1] === "patate" ? "fritte" : w; });
    // «un menù con dodi burger, poca | con le patatine»: «poca» in fondo, vicino a un burger, è «coca» (telefonata vera del 29/12/2026)
    if (!opz.tok && !opz.grezzo) tok = tok.map(function (w, k) { return w === "poca" && (tok[k + 1] === undefined || tok[k + 1] === "|") && / (burger|menu|chicken|patatine|dodi) /.test(" " + tok.slice(Math.max(0, tok.lastIndexOf("|", k) + 1), k).join(" ") + " ") ? "coca" : w; });
    // «due di metri margherita»: «due mezzi metri» · «un panino col pollo»: è il chicken burger, altri panini col pollo non ce ne sono · «cinque burger» senza dire quali: è «chicken burger» sentito male
    // (telefonate vere del 29/12/2026). Se subito dopo dice quali («cinque burger, due dodi e tre chicken») restano cinque
    // «una vegetariana»: nel menù non c'è con questo nome, la più vicina è Verdure grigliate. Si scrive quella e si chiede (30/12/2026)
    var vegB = !!opz.vegB;
    if (!opz.tok && !opz.grezzo) tok = tok.map(function (w, k) { if (!/^vegetarian[ae]$/.test(w) || /^(?:burger|hamburger|panino)$/.test(tok[k - 1] || "")) return w; vegB = true; return "verdure grigliate"; }).join(" ").replace(/verdure grigliate (?:con|e) (?:le |la |delle )?verdur[ae](?: (?:grigliat[ae]|alla griglia))?(?= |$)/g, function (m) { return vegB ? "verdure grigliate" : m; }).split(" ").filter(Boolean);      // («la vegetariana con le verdure grigliate?»: dice com'è fatta)
    var cinqueB = !!opz.cinque;
    if (!opz.tok && !opz.grezzo) tok = (" " + tok.join(" ") + " ").replace(/ (un|uno|una|due|tre|quattro|cinque|sei) di (metr[io]) /g, function (m, n7, x7) { return " " + n7 + (x7 === "metro" ? " mezzo metro " : " mezzi metri "); })
      .replace(/ (?:panin[oi]|burger|hamburger)(?: (?:con|col|coi|al|di|con il|con lo|con del))? pollo /g, " chicken burger ")
      // «due panini col pollo, i chicken burger»: dice due volte la stessa cosa · «una coca da un litro» è la bottiglia
      .replace(/ chicken burger (?:il|i|del|dei|di) chicken(?: burger)? /g, " chicken burger ")
      // «due burger, i classic»
      .replace(/ (un|uno|due|tre|quattro|cinque|sei) (?:panin[oi]|burger|hamburger) (?:(?:\| )?(?:il|i|quelli|del|dei) (classic|chicken|dodi|veggie|edolo)|e (classic|chicken|dodi|veggie|edolo)(?=(?: burger)? (?:\||$)))(?: burger)? /g, function (m, n7, x7, y7) { return " " + n7 + " " + (x7 || y7) + " burger "; })
      .replace(/ (?:una |la )?bottigli([ae]) di coca(?: cola)? da (?:un |uno )?litro(?: e mezz[oa])? /g, function (m, x7) { return (/^ una /.test(m) ? " una" : "") + " bottigli" + x7 + " di coca "; })
      .replace(/ (coca|coche)(?: cola)?(?: grand[ei])? da (?:un |uno )?litro(?: e mezz[oa])? /g, function (m, x7) { return x7 === "coche" ? " coche grandi " : " coca grande "; })
      .replace(/ (un |una |uno |due |tre |quattro |sei )?cinque (?:burger|hamburger) (?=(.*))/g, function (m, n7, x7) {
        var poi7 = x7.split(" ").slice(0, 14), quali7 = poi7.some(function (y, k) { return trova(poi7, k).some(function (z) { return z.v && z.v.cat === "burger" && z.v.n !== "BURGER"; }) && (k < 2 || NUM[poi7[k - 1]] != null); });
        if (!n7 && !quali7) cinqueB = true;
        return n7 ? " " + n7 + "chicken burger " : quali7 ? m : " chicken burger ";
      }).split(" ").filter(Boolean);
    // «una bufala base margherita», «…con base bianca»: di che base la vuole. Bianca e rossa si capiscono già da sole; «base margherita» è una nota per chi la fa. Se davanti c'è il numero
    // invece della pizza («una base margherita con le patatine») è proprio la margherita
    if (!opz.tok && /(^| )bas[ei] /.test(tok.join(" "))) tok = (" " + tok.join(" ") + " ").replace(/ (?:con |su |sulla |a |in )?(?:la |una )?bas[ei] (bianca|bianche|rossa|rosse) /g, function (m, c9) { return (/^ una bas/.test(m) ? " una " : " ") + c9 + " "; })
      .replace(/ ((?:con |su |sulla |a |in )(?:la |una )?|la )?bas[ei] (margherit[ae]) /g, function (m, p9, c9, da9, t9) {
        var prima9 = t9.slice(0, da9).trim().split(" ").filter(Boolean), u9 = prima9[prima9.length - 1];
        var sua = !u9 || NUM[u9] != null || (u9 === "|" && !prima9.some(function (x, k) { return x !== "|" && trova(prima9, k).some(function (y) { return y.v && !y.v.soloIng && y.v.cat === "pizza"; }); }));
        return sua && !p9 ? " " + c9 + " " : " base margherita ";
      }).split(" ").filter(Boolean);
    var paninoB = !!opz.paninoB, ridette = opz.rilette || 0, saltataB = opz.saltataB || null, quantePizze = opz.quantePizze || 0, metaB = opz.metaB || false, zeroB = opz.zeroB || "", sceltaB = opz.sceltaB || [], fuoriB = opz.fuoriB || [], diversiB = opz.diversiB || [], soloFineB = opz.soloFineB || [];
    if (!opz.tok && !opz.grezzo) quantePizze = pizzeDette(tok);
    // le parole di allergia si segnano prima di toccare la frase: qualunque riscrittura le può togliere, l'avviso no
    var allergieB = opz.tok || opz.grezzo ? [] : tok.filter(function (x, y, l) { return ALLERGIA[x] && l.indexOf(x) === y; });
    if (!opz.tok) { giorni9 = []; if (!opz.grezzo) { var fr5g = " " + tok.join(" ") + " "; if (/ (?:per il|il|del) trentuno (?!minuti|euro)/.test(fr5g) && !/ (?:e|meno) il trentuno /.test(fr5g)) giorni9.push("il trentuno"); if (/ ultimo dell'? ?anno /.test(fr5g)) giorni9.push("ultimo dell'anno"); if (/ (?:il|per il) primo (?:gennaio|dell'? ?anno) /.test(fr5g)) giorni9.push("il primo"); } }
    if (!opz.tok && !opz.grezzo) { calz9 = false; var sp9 = soloPanino(nienteMenu(menuChi(formeStorte(dopoISaluti(menuPerMeno(tok)))))); domande.ridette = 0; domande.saltata = null; domande.quante = 0; tok = annuncioMetri(domande(ecoPiena(perSicurezza(senzaGenere(ripensamenti(sceltaTraDue(cosaManca(fuoriMenu(sp9.t))))))))); ridette = domande.ridette + ecoPiena.quante + (ecoUguale.quante || 0); ecoTolti9 = ecoUguale.tolti || {}; saltataB = domande.saltata; sceltaB = scelte9; fuoriB = fuori9; diversiB = domande.diversi; soloFineB = domande.soloFine; metaB = !!domande.meta; zeroB = domande.zero ? "zero" : domande.altreCoche ? "altre" : domande.light ? "light" : ""; if (domande.quante && !quantePizze) quantePizze = domande.quante; paninoB = sp9.chiedi; }
    if (!opz.tok && !opz.grezzo) tok = raddrizza(porzioneOPizza(tok));
    // quante volte un pezzo è ridetto uguale subito dopo («due margherite | due margherite | una diavola | una diavola»): da due in su è la ragazza che ripete ogni cosa
    var ripete = opz.ripete || 0;
    if (!opz.tok && !opz.grezzo) {
      var pezzi9 = tok.join(" ").split("|").map(function (x) { return x.trim().replace(/^(?:(?:e|ed|poi|ok|si|va bene|perfetto|allora|vorrei|volevo|mi fai|mi dai|prendo) )+/, "").replace(/(?: (?:ok|si|grazie|va bene|perfetto))+$/, ""); });
      pezzi9.forEach(function (x, k) { if (k && x && x === pezzi9[k - 1] && x.split(" ").length > 1) ripete++; });
    }
    var S = { righe: [], cur: null, qta: null, cat: null, modo: null, extra: "", dopoE: false, attaccato: false, anzi: false,
      ultimaMod: null, ora: null, oraTesto: null, nome: null, nomeChiesto: false, oraChiesta: false, avvisi: [], nonCapito: [], oscure: {}, segAltro: {}, tutte: false,
      allergie: [], catPref: null, fuoco: null, riferita: false, nuovoGusto: false, menuQta: null,
      // modoUsato: dopo «senza» è già arrivato un ingrediente · forte: aggiunta chiesta apposta («più», «extra», «doppia»)
      // scambio: «al posto di X…» (dopo X arriva quello che lo sostituisce) · gruppo: righe a cui vale «tutte senza…»
      // resto: le righe rimaste dopo «una senza…» (per «l'altra…») · soloFatto: «solo X» ha già tolto il resto della ricetta
      modoUsato: false, forte: false, scambio: false, gruppo: null, resto: null, soloFatto: false, catArticolo: false, anziMod: null, spostato: null, inAttesa: [], chiudiDopo: false, aspettaSostituto: null, ultimaVoce: null,
      // per riconoscere la cassiera che ripete: seg = pezzo fra due pause · nate = le righe nell'ordine in cui sono nate, con le parole
      // da cui partono · eventi = dove comincia un'altra cosa (ora, nome, richiamo di una riga) · qtaDa, catDa = dove è cominciata la riga in arrivo
      // daGuardare = righe nate da quando si è guardato l'ultima volta · tagli = le parole da togliere prima di rifare il giro
      seg: 0, oraDa: null, oraFine: null, ripasso: null, scelta: null, correggo: null, segni: [], dubbioPoi: null, quindici: null, nate: [], eventi: {}, natoA: {}, qtaDa: null, catDa: null, appenaNata: null, daGuardare: [], tagli: [], rilette: [], porzioni: [], metaPerse: [] };

    S.ripeteTutto = ripete >= 2;
    function avviso(t) { if (S.avvisi.indexOf(t) < 0) S.avvisi.push(t); }
    if (calz9 && !opz.grezzo) scelte9.push({ di: ["CALZONE"], t: "o il Calzone farcito?" });
    if (!opz.grezzo) giorni9.forEach(function (g) { avviso("Ha detto \u00ab" + g + "\u00bb: controlla per che giorno \u00e8."); });
    function nonCapito(w) {
      var u = S.nonCapito;
      w.split(" ").forEach(function (x, k) { if (x !== "meta") S.oscure[i + k] = true; });
      if (u.length && u[u.length - 1].fine === i) { u[u.length - 1].t += " " + w; u[u.length - 1].fine = i + 1; }
      else u.push({ t: w, fine: i + 1 });
    }
    // ---- dubbi: quello che la cassiera deve chiedere, accanto alla riga ----
    function dubbio(r, t) { if (!r || !t) return; r.dubbi = r.dubbi || []; if (r.dubbi.indexOf(t) < 0) r.dubbi.push(t); }
    // una domanda che resta anche quando si rifà il giro senza le parole ripetute
    function segna(r, t) { dubbio(r, t); S.segni.push({ riga: r, t: t }); }
    function viaDubbio(r, inizio) { if (r && r.dubbi) r.dubbi = r.dubbi.filter(function (x) { return x.indexOf(inizio) !== 0; }); }
    // «senza» detto e poi niente che si capisca: va chiesto
    function senzaAVuoto() { if (S.modo === "senza" && !S.modoUsato && S.cur) dubbio(S.cur, "senza che cosa?"); }
    // «con» detto e poi niente che si capisca (non «con una coca cola», che è un altro prodotto)
    function conAVuoto() { if (S.modo === "con" && !S.extra && !S.modoUsato && S.cur && S.cur.reparto !== "conto") dubbio(S.cur, "con che cosa?"); }
    function apriModo(m, extra, forte) {
      if (!(m === "senza" && S.modo === "senza")) senzaAVuoto(); // «senza senza funghi»: l'orecchio ha solo raddoppiato
      S.modo = m; S.extra = extra || ""; S.forte = !!forte; S.modoUsato = false; S.dopoE = false; S.scambio = false; S.chiudiDopo = false;
    }
    // le modifiche dette prima di un prodotto che poi non è arrivato: non si sa di che cosa sono
    function lasciaInAttesa() { S.inAttesa.forEach(function (a) { S.nonCapito.push({ t: a.testo, fine: -1 }); }); S.inAttesa = []; }
    function lasciaModo() { senzaAVuoto(); S.modo = null; S.extra = ""; S.scambio = false; }
    function chiudiContesto() { senzaAVuoto(); S.modo = null; S.extra = ""; S.dopoE = false; S.attaccato = false; S.tutte = false; S.gruppo = null; S.scambio = false; }
    // il richiamo di una voce già detta finisce quando comincia qualcos'altro
    function fineRichiamo() { S.fuoco = null; S.riferita = false; }
    function fineMenu() { S.menuQta = null; }
    function nuovaRiga(dati) {
      // «due menù dodi burger con patatine»: burger, fritto e bevanda detti dopo un menù senza quantità ne prendono il numero
      var delMenu = dati.cat === "burger" || dati.cat === "fritto" || dati.cat === "bevanda";
      var prec = S.cur;
      // «due chicken in menù con patatine | poi degli anelli di cipolla»: il fritto del menù c'è già, questo è uno solo
      if (dati.cat === "menu") S.menuFritto = null; else if (dati.cat === "fritto" && S.menuQta) { if (S.qta == null && S.menuFritto != null && S.seg > S.menuFritto) S.menuQta = null; else if (S.menuFritto == null) S.menuFritto = S.seg; }
      var r = { qta: S.qta != null ? S.qta : (delMenu && S.menuQta ? S.menuQta : 1), qtaDetta: S.qta != null, n: dati.n, cat: dati.cat, reparto: dati.reparto, mod: [], note: [],
        gusti: null, dubbio: dati.dubbio || "", ing: !!dati.ing, aperto: false };
      if (dati.cat === "menu") {
        // «due dodi burger a menù»: il menù vale per tutti i burger appena detti, se non ha un suo numero
        if (prec && prec.cat === "burger") { r.per = prec; if (S.qta == null) r.qta = prec.qta; }
        S.menuQta = r.qta;
      } else if (!delMenu) S.menuQta = null;
      // «due dodi burger con le patatine fritte»: una porzione per burger, come con «patatine»
      if (dati.cat === "fritto" && S.qta == null && /(^| )con( le)?$/.test(tok.slice(Math.max(0, i - 2), i).join(" ")) && prec && prec.cat === "burger" && prec.qta > 1 && !S.menuQta) r.qta = prec.qta;
      // «due dodi burger con patatine e coca cola»: anche la bibita è una per burger
      if (dati.cat === "bevanda" && S.qta == null && tok[i - 1] === "e" && prec && prec.cat === "fritto" && !prec.qtaDetta && prec.qta > 1 && !S.menuQta) {
        var suo = S.righe[S.righe.indexOf(prec) - 1]; if (suo && suo.cat === "burger" && suo.qta === prec.qta) r.qta = prec.qta;
      }
      if (S.anzi && S.cur) { S.cur.dubbio = S.cur.dubbio || "detto «" + (S.anzi === true ? "anzi" : S.anzi) + "»: forse va tolta"; }
      S.anzi = false;
      var da = dati.da != null ? dati.da : i;
      if (S.qta != null && S.qtaDa != null && S.qtaDa < da) da = S.qtaDa;
      if (S.catDa != null && S.catDa < da) da = S.catDa;
      if (S.qta != null && S.qtaDa != null && !(S.catDa != null && S.catDa > S.qtaDa) && !(S.catPos != null && S.catPos > S.qtaDa && S.catPos < i) && tok.slice(S.qtaDa, i).indexOf("|") < 0) for (var ks = S.qtaDa + 1; ks < Math.min(i, tok.length); ks++) if (S.oscure[ks]) r.lontana = true;      // «un terzo toni»: il numero non è suo
      if (S.qta >= 5 && S.qtaDa > 0 && /^(le|alle|ore|verso)$/.test(tok[S.qtaDa - 1]) && i > S.qtaDa + 1) r.lontana = true;      // «e le sette | di capperi», «anche le otto anche la bock»: era l'ora
      if (S.qta >= 2 && S.qtaDa != null && !(S.catDa != null && S.catDa > S.qtaDa) && !(S.catPos != null && S.catPos > S.qtaDa && S.catPos < i) && tok.slice(S.qtaDa + 1, Math.min(i, tok.length)).some(function (x) { return /^(me|mi|ti|ci|vi|dunque|allora|quindi|per|che|poi|pero|si|ok|okay|perfetto)$/.test(x); })) r.lontana = true;      // «sei me dunque patatine»
      if (S.qta >= 2 && S.qtaDa > 0 && /^tutt[ie]$/.test(tok[tok[S.qtaDa - 1] === "e" ? S.qtaDa - 2 : S.qtaDa - 1] || "") && !/^(le|i|gli|con)$/.test(tok[S.qtaDa + 1] || "")) r.lontana = true;      // «cipolla, tutti due, ok» sentito «tutti due bock»: due di quelle di prima
      r.pos = Math.max(da, dati.da != null ? dati.da : i); r.da = da; r.dopo = dati.dopo != null ? dati.dopo : null; r.seg = S.seg; r.qta0 = r.qta; r.qtaDetta0 = r.qtaDetta; r.agg = aggiuntaA(da, Math.min(i, tok.length)); r.aggForte = r.agg && aggiuntaForteA(da, Math.min(i, tok.length)); r.altra = inPiuA(da, Math.min(i, tok.length));
      S.nate.push(r); S.natoA[da] = true; S.daGuardare.push(r); S.appenaNata = r.dopo == null ? r : null;
      (opz.segni || []).forEach(function (g) { if (g.da !== da) return; if (g.nome) { r.n = g.nome; r.dubbio = ""; r.ing = false; if (g.t) dubbio(r, g.t); S.segni.push({ riga: r, nome: g.nome, t: g.t }); return; } if (g.n) { r.qta = r.qta0 = g.n; r.qtaDetta = r.qtaDetta0 = r.confermata = true; S.segni.push({ riga: r, n: g.n }); } else segna(r, g.t); });
      if (tok[da - 1] === "o" && prec && prec.dopo === da - 1 && !opz.grezzo) dubbio(r, "detto \u00abo\u00bb: vuole questa o l'altra?");
      if (S.dubbioPoi && S.dubbioPoi.n === r.n && (!S.dubbioPoi.cat || S.dubbioPoi.cat === r.cat) && S.dubbioPoi.seg === S.seg) dubbio(r, S.dubbioPoi.t);
      S.dubbioPoi = null;
      if (S.quindici === da) { segna(r, "una, o quindici?"); S.quindici = null; }
      senzaAVuoto();
      if (S.cur) S.cur.aperto = false;
      fineRichiamo();
      S.righe.push(r); S.cur = r; S.qta = null; S.cat = null; S.modo = null; S.extra = ""; S.ultimaMod = null; S.dopoE = false; S.attaccato = true;
      S.gruppo = null; S.scambio = false; S.forte = false; S.resto = null; S.anziMod = null; S.spostato = null;
      // le modifiche dette prima del prodotto («senza cipolla un dodi burger») vanno su questa riga
      if (S.inAttesa.length && r.reparto !== "conto") {
        var attese = S.inAttesa; S.inAttesa = [];
        attese.forEach(function (a) { unaModifica(a.op, a.c, a.forte, r); });
        S.ultimaMod = null;
      }
      return r;
    }
    // detta apposta come una in più: «un'altra margherita», «altre due», «aggiungi una diavola» («aggiungo» invece lo dice lei)
    function inPiuA(da, fin) {
      var q, passi = 0; for (q = da; q < fin; q++) if (ALTRA[tok[q]]) return true;
      for (q = da - 1; q >= 0 && passi < 4 && tok[q] !== "|"; q--, passi++) {
        if (ALTRA[tok[q]] || /^aggiung(i|imi|ici|a|e|iamo|ete|ere)$/.test(tok[q])) return true;
        if (!RIEMPI[tok[q]] && !COLLA[tok[q]] && !AGGIUNGE[tok[q]]) return false;
      }
      return false;
    }
    // «due margherite ancora», «due coche in più»
    function dopoInPiu(r) { var d = r.dopo == null ? -1 : r.dopo; return d >= 0 && (tok[d] === "ancora" || ((tok[d] === "in" || tok[d] === "di") && tok[d + 1] === "piu")); }
    // per chi è la riga: «per mio marito una margherita», «una margherita per lui», «io una diavola». Se comincia con «allora» è lei che rilegge
    function personaDi(r) {
      if (r.da == null || opz.grezzo) return "";
      var a = daPezzo(r.da), pri = tok.slice(a, r.da).join(" "), m = null, x, re = new RegExp(PERSONA.source, "g");
      if (/(^| )(allora|quindi|dunque|ricapitol[a-z]*|ripeto|riepilogo)( |$)/.test(pri)) return "";
      while ((x = re.exec(pri))) m = x[1];
      if (m) return m.replace(/^(per|a) /, "");
      if (r.dopo == null) return "";
      x = PERSONA.exec(tok.slice(r.dopo, finoPezzo(r.dopo)).join(" ")); return x && /^(per|a|il|la|i|le|mi|su|tu)/.test(x[1]) && x[1] !== "io" ? x[1].replace(/^(per|a) /, "") : "";
    }
    // un'altra persona che non aveva ancora ordinato
    function altraPersona(r) {
      var p9 = personaDi(r); if (!p9) return false;
      return !S.nate.some(function (x) { return x !== r && x.da < r.da && x.seg !== r.seg && personaDi(x) === p9; });
    }
    // «mettimi due margherite», «vorrei una coca», «mi fai due margherite»: è lui che ordina, non lei che ripete
    function chiedeLui(r) {
      for (var q = r.da - 1, passi = 0; q >= 0 && tok[q] !== "|" && passi < 4; q--, passi++) if (CHIEDE_LUI[tok[q]] || (tok[q] === "mi" && /^(fai|fa|dai|da|metti|mette|prepari|porti)$/.test(tok[q + 1] || ""))) return true;
      return false;
    }
    function fuori(r) { return !!r.altra || dopoInPiu(r) || altraPersona(r); }
    // la riga che comincia in «da» è detta come un'aggiunta? («e una margherita», «poi una diavola», «un'altra margherita»)
    function aggiuntaA(da, fin) {
      for (var q = da; q < fin; q++) if (ALTRA[tok[q]]) return true;
      var j = da - 1, passi = 0, pausa = false;
      var primaOra = S.oraFine != null && S.oraFine <= da ? S.oraFine : 0;                                     // «le otto e un quarto | tre margherite»: quella «e» è dell'ora
      while (j >= primaOra && passi < 4 && !AGGIUNGE[tok[j]] && !ALTRA[tok[j]] && ((tok[j] === "|" && !pausa) || (RIEMPI[tok[j]] && !CONFERMA[tok[j]]))) { if (tok[j] === "|") pausa = true; j--; passi++; }
      if (j >= primaOra && tok[j] === "e" && /^c'?$/.test(tok[j - 1] || "")) return false;      // «c'è una margherita»: un «sì» sentito male, non «e una margherita» (31/12/2026)
      return j >= primaOra && (!!AGGIUNGE[tok[j]] || !!ALTRA[tok[j]]);
    }
    // …ed è detta APPOSTA come una in più? Valgono «anche», «ancora», «in più», «aggiungi», «un'altra»; non valgono «e» e «poi», che dicono solo che l'elenco
    // va avanti. Dorjan, 31/12/2026: «due chicken… e un chicken, ma senza pomodoro» era uno dei due, non un terzo: «quando fa la modifica di uno già nominato
    // intende quello lì, non ne aggiunge un altro in più».
    var AGGIUNGE_PIANO = { e: 1, ed: 1, poi: 1, dopo: 1 };
    function aggiuntaForteA(da, fin) {
      for (var q = da; q < fin; q++) if (ALTRA[tok[q]]) return true;
      var j = da - 1, passi = 0, pausa = false, primaOra = S.oraFine != null && S.oraFine <= da ? S.oraFine : 0;
      while (j >= primaOra && passi < 5 && (AGGIUNGE_PIANO[tok[j]] || (!AGGIUNGE[tok[j]] && !ALTRA[tok[j]] && ((tok[j] === "|" && !pausa) || (RIEMPI[tok[j]] && !CONFERMA[tok[j]]))))) { if (tok[j] === "|") pausa = true; j--; passi++; }
      return j >= primaOra && ((!!AGGIUNGE[tok[j]] && !AGGIUNGE_PIANO[tok[j]]) || !!ALTRA[tok[j]]);
    }
    // «un'acqua | naturale o frizzante? | frizzante», «due acque, una naturale e una frizzante», «un'acqua naturale e una frizzante», «un tè | alla pesca», «una coca | zero»
    var TIPI = { naturale: "ACQUA NATURALE", naturali: "ACQUA NATURALE", liscia: "ACQUA NATURALE", lisce: "ACQUA NATURALE", frizzante: "ACQUA FRIZZANTE", frizzanti: "ACQUA FRIZZANTE",
      gassata: "ACQUA FRIZZANTE", gassate: "ACQUA FRIZZANTE", gasata: "ACQUA FRIZZANTE", gasate: "ACQUA FRIZZANTE", limone: "THE FREDDO LIMONE", pesca: "THE FREDDO PESCA", zero: "COCA ZERO" };
    var FAMIGLIE = { "ACQUA NATURALE": "ACQUA", "ACQUA FRIZZANTE": "ACQUA", "THE FREDDO LIMONE": "THE FREDDO", "THE FREDDO PESCA": "THE FREDDO", "COCA ZERO": "COCA COLA" };
    function tipoBibita(j) {
      var k = j, z;
      if ((tok[k] === "al" || tok[k] === "alla") && (tok[k + 1] === "limone" || tok[k + 1] === "pesca")) k++;
      var n = TIPI[tok[k]], fam = n && FAMIGLIE[n], ultima = null, generica = null;
      if (!n) return null;
      S.righe.forEach(function (r) { if (r.n === fam) generica = r; if (r.n === fam || FAMIGLIE[r.n] === fam) ultima = r; });
      if (!ultima && S.qta == null) return null;                                                               // (con la quantità la bibita è quella, anche se «acqua» si è perso)
      if (tok[k + 1] === "o") { z = k + 2; if (tok[z] === "al" || tok[z] === "alla") z++; if (TIPI[tok[z]] || tok[z] === "normale") return { len: z + 1 - j }; } // è la domanda della ragazza
      return { len: k + 1 - j, n: n, fam: fam, generica: generica, ultima: ultima };
    }
    function mettiTipo(t) {
      var q = S.qta, g = t.generica, aggiunta = S.dopoE || AGGIUNGE[tok[i - 1]] || (UNO[tok[i - 1]] || NUM[tok[i - 1]] != null) && AGGIUNGE[tok[i - 2]];
      S.qta = null; S.dopoE = false;
      if (!t.n) return;
      if (t.fam === "COCA COLA" && g && q != null && !g.normali && (aggiunta || q >= g.qta)) g = null;        // «due coche e una zero»: è un'altra
      if (g && (q == null || q >= g.qta)) { g.n = t.n; if (q != null) { g.qta = q; g.qtaDetta = true; } g.dubbio = ""; S.cur = g; S.attaccato = true; return; }
      if (g && t.fam !== "COCA COLA") {                                                                       // «due acque, una naturale e una frizzante»: questa è la prima, le altre aspettano
        var restano = g.qta - q; g.n = t.n; g.qta = g.qta0 = q; g.dubbio = ""; S.qta = restano; S.qtaDa = i;
        nuovaRiga({ n: t.fam, cat: "bevanda", reparto: "conto", dubbio: t.fam === "ACQUA" ? "naturale o frizzante?" : "limone o pesca?" }); S.cur.agg = true; return;
      }
      if (g) g.qta -= q;                                                                                      // «due coca, una zero»
      else if (q == null) { if (t.ultima && t.ultima.n !== t.n && (tok[i - 1] === "no" || tok[i - 1] === "anzi" || tok[i - 1] === "scusa")) t.ultima.n = t.n; return; }
      S.qta = q; nuovaRiga({ n: t.n, cat: "bevanda", reparto: "conto" });
    }
    // «un hamburger | quale? | dodi», «due burger: un dodi e un chicken»: le righe che seguono dicono quale, quella senza nome se ne va
    function burgerDetti() {
      for (var k = 0; k < S.righe.length; k++) {
        var g = S.righe[k], j = k + 1, tolte = 0;
        if (g.n !== "BURGER" || g.mod.length || g.note.length) continue;
        while (S.righe[j] && S.righe[j].n === "BURGER" && !S.righe[j].mod.length) S.righe.splice(j, 1);          // «quale burger?» detto dalla ragazza
        if (!S.righe[j] || S.righe[j].cat !== "burger" || S.righe[j].agg) continue;
        viaDubbio(S.righe[j], "un dodi burger?");
        // «due hamburger | quali? | dodi»: tutti e due
        if (!S.righe[j].qtaDetta && !(S.righe[j + 1] && S.righe[j + 1].cat === "burger")) { S.righe[j].qta = g.qta; S.righe[j].qtaDetta = g.qtaDetta; }
        while (S.righe[j] && S.righe[j].cat === "burger" && S.righe[j].n !== "BURGER" && tolte + S.righe[j].qta <= g.qta) { tolte += S.righe[j].qta; j++; }
        if (tolte >= g.qta) { S.righe.splice(k, 1); k--; } else g.qta -= tolte;
      }
    }
    // «due birre | quale? | moretti»: la marca detta dopo, da sola, dice quali erano. «due birre | una bud e una moretti» pure
    function birreDette() {
      if (S.birreAnn && !S.righe.some(function (r) { return r.n === "BIRRA"; })) {
        var marche9 = S.righe.filter(function (r) { return L.MENU_REGOLE.birre.indexOf(r.n) >= 0 && r.da != null && r.da >= S.birreAnn.da; }), quante9 = marche9.reduce(function (t, r) { return t + r.qta; }, 0);
        if (marche9.length && quante9 < S.birreAnn.n && marche9[0].qtaDetta && !/(?:^| )(?:allora|anzi|facciamo|solo|no)(?: |$)/.test(tok.slice(daPezzo(marche9[0].da), marche9[0].da).join(" "))) {
          S.righe.splice(S.righe.indexOf(marche9[marche9.length - 1]) + 1, 0, { qta: S.birreAnn.n - quante9, qtaDetta: true, n: "BIRRA", cat: "bevanda", reparto: "conto", mod: [], note: [], gusti: null, dubbio: "ha detto " + S.birreAnn.n + " birre: quale altra?", ing: false, seg: marche9[0].seg });
        }
        return;
      }
      for (var k = 0; k < S.righe.length; k++) {
        var g = S.righe[k], dopo = S.righe.slice(k + 1).filter(function (r) { return L.MENU_REGOLE.birre.indexOf(r.n) >= 0 && !r.altra; }), tolte = 0, q;
        while (dopo.length && dopo[0].agg) dopo.shift();                                                       // «… e una ichnusa»: sta con la moretti detta subito prima
        dopo = dopo.filter(function (r) { return !r.agg || r.seg === dopo[0].seg; });
        if (g.n !== "BIRRA" || !dopo.length) continue;
        if (!dopo[0].qtaDetta) { dopo[0].qta = dopo[0].qta0 = g.qta; dopo[0].qtaDetta = g.qtaDetta; dopo[0].confermata = !!g.qtaDetta; S.righe.splice(k, 1); k--; continue; }
        if (g.da != null && dopo[0].da != null ? daPezzo(g.da) === daPezzo(dopo[0].da) : g.seg === dopo[0].seg) continue;      // «due birre e tre bud» nella stessa frase: sono altre (la birra senza marca nasce una pausa dopo: conta dove è stata detta)
        for (q = 0; q < dopo.length && tolte + dopo[q].qta <= g.qta; q++) tolte += dopo[q].qta;
        // «una birra media | abbiamo solo in bottiglia | allora due ichnusa»: ha cambiato, quella di prima non c'è più
        var pr8 = dopo[0].da == null ? "" : tok.slice(daPezzo(dopo[0].da), dopo[0].da).join(" ");
        if (tolte >= g.qta || (dopo.length === 1 && dopo[0].corretta) || /(?:^| )(?:allora|facciamo|faccio|prendo|dammi|va bene|meglio|quindi)(?: |$)/.test(pr8)) { S.righe.splice(k, 1); k--; } else g.qta -= tolte;
      }
    }
    // che cosa comincia in j: un prodotto del menu, un ingrediente o una categoria. { len, v } oppure null
    function menuA(j) {
      var dop9 = nomeDoppio(tok, j); if (dop9) return dop9;
      var c = trova(tok, j).filter(function (x) { return x.v; }), p = scegli(c, function (x) { return !x.soloIng; }) || scegli(c, function () { return true; });
      if (p) return { len: p.len, v: p.v };
      if (tok[j] === "mezzo" && tok[j + 1] === "metro") return { len: 2, v: null };
      return MENU_GENERICO[tok[j]] || tok[j] === "bibite" || tok[j] === "fritti" || tok[j] === "dolci" ? { len: 1, v: null } : null;
    }
    function salta(j, lista, max) { var n = 0; while (n < max && lista[tok[j]] && !(UNO[tok[j]] && lista !== ART && menuA(j + 1))) { j++; n++; } return j; }
    function chiesta(v) { S.domandaSeg = S.seg; if (v && !v.soloIng && (v.cat === "pizza" || v.cat === "burger" || v.cat === "calzone" || v.cat === "fritto")) { S.chiesta = v; S.chiestaSeg = S.seg; } }
    // Se in j comincia una domanda ritorna quante parole sono, se no 0
    function domandaA(j) {
      var w0 = tok[j], k, m2;
      if (S.modo) return 0;
      if (w0 === "quanto" && (tok[j + 1] === "costa" || tok[j + 1] === "costano" || tok[j + 1] === "viene" || tok[j + 1] === "vengono")) {
        S.prezzoSeg = S.seg;
        k = salta(j + 2, ART, 3); m2 = menuA(k); if (!m2) return 2; chiesta(m2.v); return k + m2.len - j;
      }
      if ((w0 === "avete" || w0 === "vendete" || (w0 === "fate" && tok[j - 1] !== "mi" && tok[j - 1] !== "ci" && tok[j - 1] !== "me")) && NUM[tok[j + 1]] == null) {
        k = salta(j + 1, ART, 3); m2 = menuA(k); if (!m2) return 0; chiesta(m2.v); return k + m2.len - j;
      }
      // «c'è la cipolla nel dodi burger?», «ci sono le olive?». Con «una…» o un numero no: «ci sono due margherite»
      if ((w0 === "c'" && tok[j + 1] === "e") || (w0 === "ci" && tok[j + 1] === "sono")) {
        if (UNO[tok[j + 2]] || NUM[tok[j + 2]] != null) return 0;
        k = salta(j + 2, ART, 2); m2 = menuA(k); if (!m2) return 0; chiesta(m2.v); return k + m2.len - j;
      }
      if (w0 === "ingredienti") { k = salta(j + 1, ART, 2); m2 = menuA(k); if (!m2) return 1; chiesta(m2.v); return k + m2.len - j; }
      if ((w0 === "che" || w0 === "quali" || w0 === "quale") && !(tok[j + 1] === "ora" || tok[j + 1] === "nome")) {
        k = salta(j + 1, insieme("tipo tipi di altre altri"), 3); m2 = menuA(k);
        if (m2 && !m2.v && /^(avete|fate|ci|c'|vendete)$/.test(tok[k + m2.len] || "")) { S.domandaSeg = S.seg; return k + m2.len + 1 - j; }
      }
      if (MENU_GENERICO[w0] && S.qta == null && (tok[j + 1] === "avete" || tok[j + 1] === "vendete")) { S.domandaSeg = S.seg; return 2; }   // «(che) burger avete?»
      if (w0 === "cosa" || w0 === "cos'" || (w0 === "coca" && tok[j + 1] === "c'") || (w0 === "com'" || w0 === "come") && (tok[j + 1] === "e" || tok[j + 1] === "sono")) {
        k = salta(j + 1, DENTRO_DOMANDA, 5); m2 = menuA(k); if (!m2 || (NUM[tok[k - 1]] != null && k - 1 > j)) return 0; chiesta(m2.v); return k + m2.len - j;
      }
      return 0;
    }
    // il prodotto che finisce in «dopo» è l'inizio di una domanda? («la gustosa com'è fatta», «la magistrale cosa ha dentro», «la quattro stagioni ha i carciofi»)
    function domandaDopo(dopo, v, conArt) {
      var a = tok[dopo], b = tok[dopo + 1], k, ing2, ric2 = (v && v.c) || [];
      // «nella capricciosa ci sono le olive?», «la magistrale coca (cosa) ha dentro»
      if ((a === "ci" && b === "sono" && NUM[tok[dopo + 2]] == null && !UNO[tok[dopo + 2]]) || (a === "c'" && b === "e") || (a === "coca" && (b === "ha" || b === "c'"))) return 2;
      // «la quattro stagioni (ha) i carciofi?»: un ingrediente che c'è già, detto col suo articolo o attaccato
      if (conArt) { k = a === "a" || a === "ha" || a === "e" ? dopo + 1 : dopo; if (a !== "e" || ART[tok[k]] && !UNO[tok[k]]) { k = salta(k, insieme("la le i gli il lo"), 1); ing2 = scegli(trova(tok, k), function (x) { return x.ing; }); if (ing2 && ric2.indexOf(ing2.v.agg || ing2.v.n) >= 0) return k + ing2.len - dopo; } }
      if (!COM_E[a] || (a === "come" && b === "sempre") || (a === "cosa" && b === "ti") || (a === "ha" && !menuA(salta(dopo + 1, ART, 2)))) return 0;
      k = dopo; while (CODA_DOMANDA[tok[k]] && k - dopo < 7) k++;
      return k - dopo;
    }
    // la ragazza risponde dicendo gli ingredienti: «mozzarella, pancetta, friarielli e stracchino». Solo ingredienti fino alla pausa, e almeno uno è di quella pizza
    function rispostaA(j) {
      if (!S.chiesta || S.seg - S.chiestaSeg > 2 || S.seg === S.chiestaSeg) return 0;
      var k = j, suoi = 0, tutti = 0, ric = S.chiesta.c || [];
      while (tok[k] !== undefined && tok[k] !== "|") {
        if (tok[k] === "con" && tutti === 0) { k++; continue; }
        if (NUM[tok[k]] != null && !(tok[k] === "quattro" && tok[k + 1] === "formaggi") || UNO[tok[k]] || tok[k] === "senza" || tok[k] === "con" || tok[k] === "togli" || tok[k] === "per" || tok[k] === "alle") return 0;
        var ii = scegli(trova(tok, k), function (x) { return x.ing; });
        if (ii) { tutti++; if (ric.indexOf(ii.v.agg || ii.v.n) >= 0) suoi++; k += ii.len; } else k++;
      }
      return suoi && suoi * 2 >= tutti ? k - j : 0;
    }
    // «una sei carciofi», «capricciosa sei carciofi»: è «senza» sentito male, se i carciofi in quella pizza ci sono. «e sei funghi» no: sono sei pizze
    function seiPerSenza(j) {
      if (tok[j] !== "sei" || !S.cur || S.cat || S.cur.reparto === "conto" || S.modo || tok[j - 1] === "e" || !(S.attaccato || UNO[tok[j - 1]])) return false;
      // «una diavola sei pollo»: «senza cipolla». Se la cipolla in quella pizza non c'è, si chiede
      if (tok[j + 1] === "pollo" && (S.cur.cat === "pizza" || S.cur.gusti)) {
        if ((ricettaDi(bersaglio()) || []).indexOf("CIPOLLA") >= 0) { tok[j] = "senza"; tok[j + 1] = "cipolla"; } else { dubbio(S.cur, "cipolla: con o senza?"); tok[j] = tok[j + 1] = "ok"; }
        return true;
      }
      var c = scegli(trova(tok, j + 1), function (x) { return x.ing; }), b = bersaglio(), ric = c && ricettaDi(b), n = ric && risolvi(c, b).n;
      if (!ric || ric.indexOf(n) < 0 || n === b.n) return false;
      tok[j] = "senza"; return true;
    }
    function rigaDaVoce(v) {
      var n = v.n;
      if (v.soloIng) n = v.pizza || v.n;
      // «a nome Gianni Toni»: il secondo pezzo del nome sembra una pizza
      if (S.dopoNome === i && S.qta == null) { S.dopoNome = null; return nuovaRiga({ n: n, cat: v.soloIng ? "pizza" : v.cat, reparto: v.soloIng ? "pizzeria" : v.reparto, ing: v.ing && !v.soloIng, dubbio: "detto dopo il nome: \u00e8 il cognome?" }); }
      // («una salame piccante e olive»: detta con l'ingrediente, come «una tonno e cipolla»: è una pizza sola)
      return nuovaRiga({ n: n, cat: v.soloIng ? "pizza" : v.cat, reparto: v.soloIng ? "pizzeria" : v.reparto, ing: v.ing || !!v.soloIng });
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
      if (b.mod.indexOf(testo) < 0) { b.mod.push(testo); segnaRiguarda(b); }
      S.ultimaMod = { dove: b, testo: testo, nome: cosa, dentro: false, segno: segno, riga: rigaDi(b), c: null, fine: 0 };
      S.attaccato = true;
      return true;
    }
    function nomeAggiunta(v) { return v.agg || v.n; }

    // ---- le ricette ----
    function categoriaDi(b) { var c = (b && b.cat) || "pizza"; return c === "calzone" || c === "mezzometro" ? "pizza" : c; } // i gusti del mezzo metro sono pizze
    function ricettaDi(b) { return b ? (ricette()[((b && b.cat) || "pizza") + "|" + b.n] || null) : null; }
    function rigaDi(b) { return b && b.cat ? b : S.cur; }
    // Che ingrediente è, per quel prodotto: «prosciutto» è COTTO sulla capricciosa e CRUDO sulla magistrale,
    // «cipolla» è CIPOLLA SOTTO ACETO sul dodi burger. dentro = nella ricetta c'è; ric = la ricetta si conosce.
    function risolvi(c, b) {
      var detto = c.tok.join(" "), fam = GENERICHE[detto] || [c.v.agg || c.v.n], ric = ricettaDi(b), cat = categoriaDi(b), k;
      if (ric) {
        var ciSono = fam.filter(function (x) { return ric.indexOf(x) >= 0; });
        // «quattro formaggi senza formaggio»: ce n'è più d'uno, si scrive il primo e si chiede quale
        if (ciSono.length) return { n: ciSono[0], dentro: true, ric: true, chiedi: "", quale: ciSono.length > 1 ? "quale " + detto + "?" : "" };
      }
      var def = (PER_CAT[cat] && PER_CAT[cat][detto]) || fam[0];
      return { n: def, dentro: false, ric: !!ric, chiedi: (AMBIGUE[cat] && AMBIGUE[cat][detto]) || (NOMI_GENERICI[def] ? "quale?" : ""), quale: "" };
    }
    function eMeno(t) { return t.charAt(0) === MENO; }
    function ePiu(t) { return t.charAt(0) !== MENO; } // aggiunte e note: + X, + DOPPIA X, POCA X
    function righeDi(b, nome) { return b.mod.filter(function (t) { return ingredienteDellaRiga(t) === nome; }); }
    function togliRighe(b, nome, filtro) {
      var prima = b.mod.length;
      b.mod = b.mod.filter(function (t) { return !(ingredienteDellaRiga(t) === nome && (!filtro || filtro(t))); });
      return prima !== b.mod.length;
    }
    function scriviMod(b, testo, r, segno, c) {
      if (b.mod.indexOf(testo) < 0) { b.mod.push(testo); segnaRiguarda(b); }
      S.ultimaMod = { dove: b, testo: testo, nome: r.n, dentro: r.dentro, segno: segno, riga: rigaDi(b), c: c, fine: 0 };
    }
    // op: "senza" | "con" | "doppia" | "tanta" | "poca" — su un bersaglio (riga o gusto del mezzo metro)
    function unaModifica(op, c, forte, b) {
      var r = risolvi(c, b), riga = rigaDi(b), nome = r.n;
      if (op === "senza" && b.cat === "pizza" && /^PATAT/.test(nome) && r.ric && !r.dentro && !righeDi(b, nome).length && S.righe.some(function (x) { return x.cat === "burger"; })) { S.ultimaMod = null; return; }      // «un dodi burger e due margherite | senza patatine»: parla del burger
      if (op === "senza" && b.cat === "burger" && /^PATAT/.test(nome) && !r.dentro) {                       // «senza patatine, solo panino»: niente menù
        var pf = S.righe.indexOf(b); if (S.righe[pf + 1] && S.righe[pf + 1].n === "PATATE FRITTE" && S.righe[pf + 1].qta === b.qta && (!S.righe[pf + 1].qtaDetta || S.righe[pf + 1].da === b.da)) S.righe.splice(pf + 1, 1);
        S.ultimaMod = null; return;
      }
      if (op === "senza") {
        var cera = togliRighe(b, nome, ePiu); // «con cipolla… anzi senza»: via l'aggiunta
        viaDubbio(riga, nome + ":");
        if (cera && !r.dentro) { S.ultimaMod = null; return; }
        if (NOMI_GENERICI[nome]) dubbio(riga, nome + ": quale?");
        else if (r.ric && !r.dentro && nome !== "SALE" && nome !== "OLIO" && nome !== "BASILICO") dubbio(riga, nome + ": non c'\u00e8");      // (sale e olio ci sono sempre, anche se la ricetta non li scrive)
        if (r.quale) dubbio(riga, nome + ": " + r.quale);
        scriviMod(b, MENO + " " + nome, r, MENO, c);
        return;
      }
      var tolto = togliRighe(b, nome, eMeno); // «senza cipolla… anzi con»: via la tolta
      viaDubbio(riga, nome + ":");
      if (op === "con") {
        if (tolto && r.dentro) { S.ultimaMod = null; return; }
        var gia8 = righeDi(b, nome).filter(ePiu)[0];
        if (gia8) S.ultimaMod = { dove: b, testo: gia8, nome: nome, dentro: r.dentro, segno: "+", riga: riga, c: c, fine: 0 };      // «…rucola e grana | la rucola a crudo»: quello che segue è della rucola
        if (righeDi(b, nome).length) return; // già scritto, anche come doppia o poca
        if (r.dentro && !forte) dubbio(riga, nome + ": c'\u00e8 gi\u00e0");
        if (!r.dentro && r.chiedi) dubbio(riga, nome + ": " + r.chiedi);
        scriviMod(b, "+ " + nome, r, "+", c);
        return;
      }
      togliRighe(b, nome, ePiu);
      if (!r.dentro && r.chiedi) dubbio(riga, nome + ": " + r.chiedi);
      var parola = ACCORDO[op][L.GENERE[nome] || "f"];
      // «doppia carne», «doppia cotoletta» su un burger che ce l'ha: è un pezzo in più (su DISH: + SVIZZERA)
      if (op === "doppia" && r.dentro && (nome === "SVIZZERA" || nome === "COTOLETTA")) scriviMod(b, "+ " + nome, r, "+", c);
      else if (op === "doppia") scriviMod(b, "+ " + parola + " " + nome, r, "+", c);
      // poca / tanta di una cosa che nel prodotto c'è già è una nota; se non c'è, è un'aggiunta
      else scriviMod(b, (r.ric && !r.dentro ? "+ " : "") + parola + " " + nome, r, r.ric && !r.dentro ? "+" : "", c);
    }
    function modificaAppenaDetta() { var um = S.ultimaMod; return um && um.fine && i - um.fine <= 1 ? um : null; }
    var SALSE = insieme("KETCHUP MAIONESE SALSA");
    function modifica(op, c, forte) {
      var dest = S.gruppo && S.gruppo.length ? S.gruppo : [bersaglio()];
      if (!dest[0]) return false;
      // «dodi burger con patatine e coca cola, senza cipolla»: la cipolla non si toglie dalla coca né dalle patate, ma dal burger
      // (ketchup, maionese e salse sulle patate fritte restano lì, a meno che si stia già modificando il burger)
      var d0 = dest[0];
      if (!S.gruppo && (d0.cat === "bevanda" || d0.cat === "fritto")) {
        var nomeS = risolvi(c, d0).n;
        var salsaSulFritto = d0.cat === "fritto" && (SALSE[nomeS] || nomeS.indexOf("SALSA") === 0) && S.spostato !== d0;
        if (!salsaSulFritto) {
          for (var qs = S.righe.length - 1; qs >= 0; qs--) {
            var rq = S.righe[qs];
            if (rq.cat !== "bevanda" && rq.cat !== "fritto" && rq.cat !== "menu") { dest = [rq]; S.spostato = d0; break; }
          }
        }
      }
      // mezzo metro «capricciosa e margherita, senza funghi»: i funghi si tolgono dal gusto che li ha, non dall'ultimo detto
      if (!S.gruppo && !S.fuoco && S.cur && S.cur.gusti && S.cur.gusti.indexOf(d0) >= 0 && op !== "con" && op !== "doppia" && !risolvi(c, d0).dentro) {
        var conLui = S.cur.gusti.filter(function (g) { return risolvi(c, g).dentro; });
        if (conLui.length === 1) dest = [conLui[0]];
      }
      // «senza funghi anzi senza carciofi»: la modifica detta prima di «anzi» viene sostituita da questa
      if (S.anziMod) {
        var am = S.anziMod; S.anziMod = null;
        if (risolvi(c, am.dove).n !== am.nome) {
          var ka = am.dove.mod.indexOf(am.testo);
          if (ka >= 0) am.dove.mod.splice(ka, 1);
          viaDubbio(am.riga, am.nome + ":");
        }
      }
      dest.forEach(function (b) { unaModifica(op, c, forte, b); });
      if (S.ultimaMod) S.ultimaMod.fine = i + c.len;
      S.attaccato = true; S.modoUsato = true; S.anzi = false;
      return true;
    }
    // «solo carne», «solo pomodoro e mozzarella»: resta quello, il resto della ricetta si toglie
    function soloIngrediente(c) {
      var b = bersaglio(), ric = ricettaDi(b), r = risolvi(c, b);
      if (!ric) { // ricetta non scritta: una nota «SOLO X + Y»
        var ks = -1;
        b.mod.forEach(function (t, kq) { if (t.indexOf("SOLO ") === 0) ks = kq; });
        if (ks < 0) b.mod.push("SOLO " + r.n); else if (b.mod[ks].split(" + ").indexOf(r.n) < 0 && b.mod[ks] !== "SOLO " + r.n) b.mod[ks] += " + " + r.n;
        S.ultimaMod = null; S.attaccato = true; S.modoUsato = true; S.anzi = false;
        return;
      }
      if (!r.dentro) { modifica("con", c, true); return; }
      var base = categoriaDi(b) === "pizza" ? ["POMODORO", "MOZZARELLA"] : ["PANE"];
      if (!S.soloFatto) {
        var salvaBase = base.indexOf(r.n) < 0; // «solo funghi» su una pizza: pomodoro e mozzarella restano
        ric.forEach(function (x) {
          if (x === r.n || (salvaBase && base.indexOf(x) >= 0)) return;
          togliRighe(b, x); b.mod.push(MENO + " " + x);
        });
        S.soloFatto = true;
      } else togliRighe(b, r.n, eMeno);
      S.ultimaMod = null; S.attaccato = true; S.modoUsato = true; S.anzi = false;
    }
    // l'ingrediente che comincia alla posizione j (saltando gli articoli): { c, j, articolo } oppure null
    function ingA(j) {
      var art = false;
      while (j < tok.length && COLLA[tok[j]]) { art = true; j++; }
      var cc = trova(tok, j);
      for (var k = 0; k < cc.length; k++) {
        if (!cc[k].v || !cc[k].v.ing) continue;
        if (cc[0].v && !cc[0].v.ing && cc[0].len > cc[k].len) return null; // «patatine fritte»: vince il prodotto, che è più lungo
        return { c: cc[k], j: j, articolo: art };
      }
      return null;
    }
    // «capricciosa con poco cotto»: su una pizza o una piadina che ha il prosciutto cotto, «poco cotto» è poco prosciutto
    function pocoProsciutto() {
      if (tok[i] !== "poco" || tok[i + 1] !== "cotto") return false;
      var bp = bersaglio();
      if (!bp || categoriaDi(bp) === "burger") return false;
      return (ricettaDi(bp) || []).indexOf("COTTO") >= 0 || tok[i - 1] === "con" || tok[i - 1] === "di"; // «con poco cotto» è sempre il prosciutto
    }
    function cotturaA(j) { var cc = trova(tok, j); for (var k = 0; k < cc.length; k++) if (cc[k].cottura) return cc[k]; return null; }
    // «al posto di/del…», «invece di/del…»: quante parole sono (0 = non è)
    function alPostoA(j) {
      var n = 0;
      if ((tok[j] === "al" || tok[j] === "a") && tok[j + 1] === "posto") n = 2;
      else if (tok[j] === "invece") n = 1;
      else return 0;
      return PREP_DI[tok[j + n]] ? n + 1 : 0;
    }
    // dopo l'ingrediente: «cipolla no», «la cipolla non la voglio», «la cipolla toglila» → quante parole sono
    function negatoA(j) {
      var a = tok[j], n;
      if (a === "no" && tok[j + 1] !== "scusa" && tok[j + 1] !== "scusi" && !ingA(j + 1)) return 1;
      if (NEGA_DOPO[a]) return 1;
      if (a === "non") {
        n = 1;
        if (tok[j + n] === "ce" || tok[j + n] === "ci") n++;
        if (tok[j + n] === "la" || tok[j + n] === "lo" || tok[j + n] === "li" || tok[j + n] === "le") n++;
        if (tok[j + n] === "voglio" || tok[j + n] === "vorrei" || tok[j + n] === "mettere" || tok[j + n] === "metti") return n + 1;
      }
      // «i carciofi li togli», «il cotto lo cambi con il salamino»
      if ((a === "la" || a === "lo" || a === "li" || a === "le") && TOGLI_DOPO[tok[j + 1]]) return 2;
      return 0;
    }
    // comincia una modifica? (dopo «una», «uno», «l'altra»: «due margherite, una senza mozzarella»)
    function modificaA(j, diCui) {
      var a = tok[j];
      if (a === "senza") return true;
      if (a === "con" || a === "col") return NUM[tok[j + 1]] == null;
      if ((a === "no" || a === "niente") && ingA(j + 1)) return true;
      if (cotturaA(j) || a === "ben") return true;
      if ((DOPPIO[a] || TANTO[a] || POCO[a]) && ingA(j + 1)) return true;
      if (SOLO[a] && ingA(j + 1 + (tok[j + 1] === "con" ? 1 : 0))) return true;
      if (diCui && (a === "bianca" || a === "rossa")) return true;
      return false;
    }
    // da «j» a «k» ci sono solo ingredienti (due o più), senza numeri?
    function soloIngredienti(j, k) {
      var quanti9 = 0;
      while (/^(e|e'|c'|ha|sono|allora|si|ci)$/.test(tok[j] || "") && j < k) j++;                           // «è una pizza con gorgonzola, noci e speck»
      if (UNO[tok[j]] && /^(pizza|piadina|panino|burger|hamburger)$/.test(tok[j + 1] || "") && (tok[j + 2] === "con" || tok[j + 2] === "col")) j += 3;
      while (j < k) {
        if (NUM[tok[j]] != null || tok[j] === "senza" || tok[j] === "cui") return false;                      // (i numeri stanno anche fra le parole di contorno: «un tavolo per due»)
        if (tok[j] === "e" || tok[j] === "con" || COLLA[tok[j]] || (RIEMPI[tok[j]] && tok[j] !== "si")) { j++; continue; }
        var x9 = ingA(j); if (!x9 || NUM[tok[j]] != null) return false; quanti9++; j = x9.j + x9.c.len;
      }
      return quanti9 >= 2;
    }
    // dopo «una», «uno»: comincia una modifica che vale per un'altra cosa con lo stesso nome? («…e una senza mozzarella», «…e uno ben cotto», «…e una normale»)
    // «un menù con dodi burger, coca e patatine | e un altro uguale»: si copia tutto il menù, non solo l'ultima cosa detta (telefonata vera del 29/12/2026: venivano due patatine)
    function gruppoMenu() {
      if (!S.cur || S.cur.gusti || opz.grezzo) return null;
      var ib = S.righe.length - 1; while (ib >= 0 && S.righe[ib].cat !== "burger") ib--;
      if (ib < 0) return null;
      var g = S.righe.slice(ib).filter(function (r) { return r.cat !== "menu"; });
      return g.length > 1 && g.slice(1).every(function (r) { return r.cat === "fritto" || r.cat === "bevanda"; }) && (S.righe.indexOf(S.cur) >= ib || S.cur.cat === "menu") ? g : null;
    }
    function copiaGruppo(g, n, fine, tale) {
      if (S.cur) S.cur.aperto = false; fineRichiamo();
      var primo = null, base = g[0].qta;
      g.forEach(function (r) {
        var c = clona(r); c.qta = c.qta0 = r.qta === base ? n : r.qta; c.qtaDetta = c.qtaDetta0 = true; c.dubbio = ""; c.dubbi = !tale && !primo && (r.mod.length || r.note.length) ? ["normale, o uguale a quella di prima?"] : []; if (!tale) { c.mod = []; c.note = []; }
        c.figlie = null; c.daUna = false; c.agg = c.altra = true; c.giudicata = c.tagliata = c.via = false; c.gemella = c.ecoTaglio = null; c.da = c.pos = i; c.dopo = fine; c.seg = S.seg; S.nate.push(c); S.righe.push(c); if (!primo) primo = c;
      });
      S.natoA[i] = true; S.cur = primo; S.ultimaMod = null; S.resto = null; chiudiContesto(); S.cur = primo; S.attaccato = true;
    }
    function unaltraCosi(j) {
      var r = S.cur; if (!r || S.cat || S.qta != null || r.reparto === "conto" || r.cat === "menu" || r.gusti || r.n === "PIZZA" || r.n === "BURGER" || S.righe.indexOf(r) < 0 || tok[i - 1] === "cui") return false;
      if (NORMALE[tok[j]]) return !!(r.mod.length || r.note.length) && !(S.resto && S.resto.qta > 0);
      if (tok[i] === "un" && (POCO[tok[j]] || tok[j] === "po'")) return false;                             // «una margherita un poco cotta»
      if (tok[j] === "con" || tok[j] === "col") return r.cat === "burger" && NUM[tok[j + 1]] == null && !!ingA(j + 1 + (DOPPIO[tok[j + 1]] || TANTO[tok[j + 1]] || POCO[tok[j + 1]] ? 1 : 0)) && tok[i - 1] === "e";       // «una con le olive» è la pizza alle olive
      return modificaA(j, true) && !(tok[j] === "senza" && (tok[j + 1] === undefined || tok[j + 1] === "|")) && tok[j] !== "bianca" && tok[j] !== "rossa";
    }
    // ---------- il cliente ci ripensa ----------
    // «anzi tre margherite», «no scusa, due», «le margherite facciamole tre», «togli una margherita», «una margherita in meno», «una napoli al posto della diavola»,
    // «la diavola non la voglio più», «una delle margherite senza mozzarella». Vale solo per quello che è già in comanda: altrimenti si va avanti come sempre.
    // Prima (fino al 29/12/2026) «due margherite, anzi tre margherite» scriveva 2 e 3, e «togli una margherita» ne aggiungeva una.
    function numeroA(j) {
      if (tok[j] === "un" && tok[j + 1] === "paio") return { n: 2, len: tok[j + 2] === "di" ? 3 : 2 };
      if ((tok[j] === "re" || tok[j] === "te") && (RIPENSA[tok[j - 1]] || FAMMENE[tok[j - 1]] || dettoA(j + 1))) return { n: 3, len: 1 };
      if ((tok[j] === "bue" || tok[j] === "cui") && (RIPENSA[tok[j - 1]] || FAMMENE[tok[j - 1]] || tok[j - 1] === "di" && tok[j] === "bue")) return { n: 2, len: 1 };
      return NUM[tok[j]] != null && NUM[tok[j]] >= 1 && NUM[tok[j]] <= 30 ? { n: NUM[tok[j]], len: 1 } : null;
    }
    // l'inizio e la fine del pezzo, fra due pause, in cui sta la parola j
    function daPezzo(j) { while (j > 0 && tok[j - 1] !== "|") j--; return j; }
    // Nelle telefonate vere (29/12/2026) le parole corte delle chiacchiere prendono la forma di un prodotto: «ok» diventa «bock» o «coca», «mi dici il nome» diventa «spinaci nome». Chi ordina
    // dice quasi sempre «una», «due». Un prodotto senza numero, in una frase dove si parla d'altro (o fra quelli che il rumore inventa più spesso), non si scrive fra le righe: resta da
    // parte, e la ragazza lo aggiunge con un tocco. Se in tutto l'ordine nessuno dice i numeri, resta com'è
    // quante parole di una frase non c'entrano con un ordine: né nomi del menù, né numeri, né parole di passaggio
    function libere(a, b, r) {
      for (var k = a, n = 0; k < b;) {
        var c = trova(tok, k), l = c.length ? Math.max.apply(null, c.map(function (x) { return x.len; })) : 0, w = tok[k];
        if (l) { k += l; continue; }
        if (!DI_PASSAGGIO.test(w) && !CONFERMA[w] && !AGGIUNGE[w] && !NUM[w] && !(k >= r.da && k < (r.dopo == null ? r.pos + 1 : r.dopo))) n++;
        k++;
      }
      return n;
    }
    function mettiDaParte() {
      if (opz.grezzo) return [];
      function nuda(r) { return !r.qtaDetta0 || r.lontana; }
      function chiedeOra(r) { return / (?:che|quale) ora /.test(" " + tok.slice(daPezzo(r.da), r.da).join(" ") + " "); }
      var vere = S.righe.filter(function (r) { return r.da != null && r.cat !== "menu" && !nuda(r) && !chiedeOra(r); }), via = [];
      if (!vere.length) return via;
      S.righe.forEach(function (r) {
        if (r.da == null || r.cat === "menu" || r.volte || r.confermata || r.gemella || r.gusti || r.conArt || r.quanteNonDette && r.cat !== "pizza" || S.rilette.indexOf(r) >= 0) return;
        var ora9 = chiedeOra(r); if (!nuda(r) && !ora9) return;
        if ((birraDaDire && L.MENU_REGOLE.birre.indexOf(r.n) >= 0) || (burgerDaDire && r.cat === "burger")) return;      // «due birre | quali? | moretti»
        var a = daPezzo(r.da), b = finoPezzo(r.da), p = tok.slice(a, b), prima = a > 1 ? tok.slice(daPezzo(a - 2), a - 1).join(" ") : "";
        if (!r.lontana && !ora9) {
          var qui9 = S.righe.slice(0, S.righe.indexOf(r)).filter(function (x) { return x.seg === r.seg && x.cat !== "menu"; }), ult9 = qui9[qui9.length - 1];
          var pr9 = r.pos - 1; if (pr9 > a && /^(?:le|gli|i|la|il|l'|delle|degli|dei)$/.test(tok[pr9])) pr9--;
          if (qui9.some(function (x) { return vere.indexOf(x) >= 0; }) && (AGGIUNGE[tok[pr9]] || (ult9 && ult9.dopo === r.pos && via.indexOf(ult9) < 0))) return;      // «una margherita e coca», «una margherita, coca, patatine»
          // «buonasera signora, un chicken burger con anelli di cipolla»: è il contorno di quel burger, anche se lì accanto c'è una parola che non si conosce (30/12/2026)
          if (r.cat === "fritto" && ult9 && via.indexOf(ult9) < 0 && /^(?:con|coi|col|menu)$/.test(tok[pr9]) && (r.pos - (ult9.dopo == null ? ult9.pos : ult9.dopo) <= 4 || tok[pr9] === "menu" || tok[pr9 - 1] === "menu")) return;
          if (/(^| )(bere|bibita|bibite|altro|cosa|quale|quali|vuole|vuoi|volete|o)( |$)/.test(prima)) return;                           // «da bere? | coca», «coca o fanta? | fanta»
          if (tok[r.pos - 1] === "meta") return;
          // «ciao, tre menù con il Dodi burger, patatine e coca»: il numero è davanti a «menù» (30/12/2026)
          if (r.cat === "burger" && / menu(?: completo| combo)?(?: (?:con|col|di|del|al|a))? $/.test(" " + tok.slice(Math.max(a, r.pos - 4), r.pos).join(" ") + " ")) return;
          if ((r.cat === "fritto" || r.cat === "bevanda") && / menu /.test(" " + tok.slice(Math.max(a, r.pos - 8), r.pos).join(" ") + " ") && S.righe.some(function (x) { return x.cat === "menu" && x.seg === r.seg; })) return;
          // «buonasera senta, chicken burger in menù con anelli di cipolla»: il numero si è perso, ma un menù è un ordine (30/12/2026)
          if (r.cat === "burger" && r.dopo != null && /^(?:burger )?(?:(?:in|col|con|al) (?:il )?menu|con (?:le |gli |una |anche le )?(?:patat|anelli|nuggets|crocchette|mozzarelline))/.test(tok.slice(r.dopo, r.dopo + 5).join(" "))) return;
          if (r.cat === "fritto" && ult9 && ult9.cat === "burger" && via.indexOf(ult9) < 0 && tok.slice(ult9.pos, r.pos).indexOf("menu") >= 0) return;
          // «burgerredolo e una patatine»: fa parte dell'elenco, il numero se l'è mangiato la linea
          if (!SOSPETTI[r.n] && r.dopo != null && /^(e|ed|in|ne)$/.test(tok[r.dopo]) && vere.some(function (x) { return x.da > r.dopo && x.da <= r.dopo + 2; }) && libere(a, r.da, r) < 2) return;
          if ((r.dubbi || []).indexOf("la vuole, o chiedeva?") >= 0) return;                                                             // c'è già la domanda
        }
        var sporca = r.lontana || ora9 || S.segAltro[r.seg] || p.some(function (w, k) { return Math.abs(a + k - r.pos) <= 5 && (S.oscure[a + k] || /^(\[unk\]|nome|ciao|arrivederci|perfetto|serata|giornata)$/.test(w)); });      // (lontano, nella stessa frase, può esserci un nome: non vuol dire che lì si chiacchierava)
        // «quella ancora insieme crudo», «consegna solo il salame domani»: due parole che non c'entrano e nessuno che ordina = si sta parlando
        if (!sporca && !p.some(function (w) { return ORDINA_LUI.test(w); }) && libere(a, b, r) >= 2) sporca = true;
        if (!sporca && r.cat === "bevanda" && S.righe.some(function (x) { return x.cat === "burger" || x.cat === "menu"; })) return;       // «… patatine | coca e basta così»
        // detto da solo fra due pause («sprite»): se era rumore l'ha già tolto l'orecchio, che ne conosce la forza
        if (!sporca && p.every(function (w, k) { return (a + k >= r.pos && a + k < (r.dopo == null ? r.pos + 1 : r.dopo)) || CONFERMA[w] || AGGIUNGE[w] || w === "grazie"; })) return;
        if (sporca || SOSPETTI[r.n]) via.push(r);
      });
      S.righe = S.righe.filter(function (r) { return via.indexOf(r) < 0; });
      return via;
    }
    function ecoIngredienti(j) {
      var b = S.cur && S.cur.seg >= S.seg - 3 && S.righe.indexOf(S.cur) >= 0 && S.cur.reparto !== "conto" && S.cur.cat !== "menu" && !S.cur.gusti ? S.cur : null, f = finoPezzo(j), quanti = 0, k = j, nudi = 0;
      if (!b || S.qta != null || S.cat || S.modo || S.inAttesa.length) return 0;
      while (k < f) {
        if (/^(e|con|col|coi|il|la|le|i|gli|lo|l'|si|ok|allora|va|bene|anche|poi|piu|perfetto)$/.test(tok[k])) { k++; continue; }
        var c = scegli(trova(tok, k), function (x) { return x.ing || x.soloIng; }); if (!c || !b.mod.length) return 0;
        var r = risolvi(c, b); if (!righeDi(b, r.n).filter(ePiu).length) return 0;
        if (c.v && !c.v.soloIng && !c.v.ing) nudi++;
        quanti++; k += c.len;
      }
      return quanti && !nudi ? f : 0;
    }
    function finoPezzo(j) { while (j < tok.length && tok[j] !== "|") j++; return j; }
    // il prodotto detto in «j»: le sue righe già in comanda (vuoto se non c'è ancora), e se il nome è anche un ingrediente
    function dettoA(j) {
      var cc = trova(tok, j), k5, v5, n5, bb, primo = null;
      // «le piadine crudo», «un panino con la salsiccia»: il nome è di due parole
      var due5 = nomeDoppio(tok, j);
      if (due5) return { righe: S.righe.filter(function (r) { return !r.gusti && r.n === due5.v.n && r.cat === due5.v.cat; }), len: due5.len, v: due5.v, n: due5.v.n, ing: false, doppio: true, plurale: /^(piadine|panini|insalatone)$/.test(tok[j]) };
      for (k5 = 0; k5 < cc.length && cc[k5].len === cc[0].len; k5++) {
        v5 = cc[k5].v; if (!v5 || v5.cat === "menu" || v5.cat === "mezzometro") continue;
        n5 = v5.soloIng ? (v5.pizza || "") : v5.n; if (!n5) continue;
        var rr = S.righe.filter(function (r) { return !r.gusti && r.n === n5 && (r.cat === v5.cat || v5.soloIng); });
        var d5 = { righe: rr, len: cc[k5].len, v: v5, n: n5, ing: !!(v5.ing || v5.soloIng || ingA(j)), plurale: !!cc[k5].plurale };
        if (rr.length) return d5;
        if (!v5.soloIng && (!primo || (primo.ing && !d5.ing))) primo = d5;
      }
      if (!primo && (tok[j] === "birra" || tok[j] === "birre")) {
        bb = S.righe.filter(function (r) { return r.n === "BIRRA"; }); var marca = scegli(trova(tok, j + 1), function (x) { return x.cat === "bevanda" && L.MENU_REGOLE.birre.indexOf(x.n) >= 0; });
        if (marca && S.righe.some(function (r) { return r.n === marca.v.n; })) { bb = S.righe.filter(function (r) { return r.n === marca.v.n; }); return { righe: bb, len: 1 + marca.len, v: marca.v, n: marca.v.n, ing: false }; }
        if (bb.length) return { righe: bb, len: 1 + (marca ? marca.len : 0), v: null, n: "BIRRA", ing: false, marca: marca ? marca.v.n : "" };
        if (marca) return { righe: [], len: 1 + marca.len, v: marca.v, n: marca.v.n, ing: false };
        if (!marca) { bb = S.righe.filter(function (r) { return L.MENU_REGOLE.birre.indexOf(r.n) >= 0; }); if (bb.length === 1) return { righe: bb, len: 1, v: null, n: bb[0].n, ing: false, generico: true }; }
      }
      // «due birre… anzi tre birre bud»: quelle senza marca adesso ce l'hanno
      if (primo && !primo.righe.length && L.MENU_REGOLE.birre.indexOf(primo.n) >= 0 && /^birr[ae]$/.test(tok[j])) { bb = S.righe.filter(function (r) { return r.n === "BIRRA"; }); if (bb.length) return { righe: bb, len: primo.len, v: primo.v, n: "BIRRA", ing: false, marca: primo.n }; }
      // «togli l'acqua», «la piadina no», «il burger no»: detto in generale, e di quelle in comanda ce n'è una riga sola
      var ge = IN_GENERALE[tok[j]], ig = ge && S.cur ? ingA(j) : null;
      if (ig && (tok[j] !== "patatine" || risolvi(ig.c, bersaglio()).dentro)) ge = null;                      // «al posto dell'hamburger»: è un ingrediente
      if (ge && !(primo && primo.righe.length) && !(primo && primo.len > 1)) {
        bb = S.righe.filter(function (r) { return typeof ge === "string" ? r.cat === ge || (ge === "panino" && r.cat === "burger") : ge.indexOf(r.n) >= 0; });
        if (bb.length === 1) return { righe: bb, len: 1, v: null, n: bb[0].n, ing: false, generico: true };
      }
      return primo;
    }
    // è un ingrediente della cosa di cui si sta parlando? («una tonno… togli il tonno»: è l'ingrediente, non la pizza)
    function eIngrediente(j, d) { if (!d.ing || !S.cur) return false; var x = ingA(j); return !!x && (S.cur.n !== d.n || !!(d.v && d.v.soloIng)) && !!risolvi(x.c, bersaglio()).dentro; }
    // subito prima di «j» si parlava dell'ultima riga? (in mezzo solo pause e parole vuote)
    function appenaDetta(j) {
      var r = S.cur, f, x; if (!r || S.righe.indexOf(r) < 0) return false;
      f = r.dopo == null ? j : r.dopo; if (S.ultimaMod && S.ultimaMod.fine && S.ultimaMod.fine > f) f = S.ultimaMod.fine;
      if (r.corretta > f) f = r.corretta;                                                                    // «anzi tre | anzi quattro», «anzi tre | no due»
      for (x = f; x < j; x++) if (S.eventi[x] || !(tok[x] === "|" || RIEMPI[tok[x]] || COLLA[tok[x]]) || AGGIUNGE[tok[x]] || tok[x] === "senza" || tok[x] === "con") return false;
      return true;
    }
    // dopo il numero non arriva il nome di una cosa, un'ora, un prezzo: «anzi tre», «anzi tre e una coca», «anzi tre per le otto»
    function numeroSolo(j) {
      var a = tok[j]; if (a === undefined || a === "|") return true;
      if (/^(sol[aeio]|soltanto|solamente)$/.test(a)) return numeroSolo(j + 1);                              // «anzi due sole», «no una sola»
      if (a === "e" || a === "poi") return eProdottoA(j + 1) || (NUM[tok[j + 1]] != null && (eProdottoA(j + 2) || CATEGORIA[tok[j + 2]] != null)) || tok[j + 1] === "un'" || tok[j + 1] === "basta";
      if (a === "per" || a === "a" || a === "in" || a === "al" || a === "non" || a === "senza" || a === "con") return true;
      if (NUM[a] != null || CATEGORIA[a] != null || PREZZI[a] || COLLA[a] || ALTRA[a] || eProdottoA(j) || ingA(j) || cotturaA(j)) return false;
      return !/^(minut[oi]|second[oi]|person[ea]|euro|mezz[oaie]|mezz'|quart[oi]|or[ae]|volt[ea]|pezz[oi]|ett[oi]|metr[oi]|spicchi|gust[oi]|part[ei]|tavol[oi]|giorn[oi]|piu|meno|uguale|uguali|normal[ei]|cui|qui|quell[aeio]|men[u\u00f9]|zero|naturale|naturali|frizzante|frizzanti|piccol[aeio]|grand[ei]|lattin[ae]|bottigli[ae])$/.test(a);
    }
    function sistemate(r) { if (r) r.segC = S.seg; if (S.cur) S.cur.aperto = false; S.eventi[i] = true; fineRichiamo(); fineMenu(); chiudiContesto(); S.cur = r || (S.righe.length ? S.righe[S.righe.length - 1] : null); S.ultimaMod = null; S.qta = null; S.cat = null; S.anzi = false; S.resto = null; if (S.cur) { S.cur.aperto = false; S.attaccato = !!r; } }
    function quante(righe, n, marca) {
      if (marca) { righe[righe.length - 1].n = marca; righe[righe.length - 1].dubbio = ""; }
      var r = righe[righe.length - 1], altre = 0;
      if (righe.length === 1 && r.dubbi && r.dubbi.some(function (x) { return x.indexOf("in tutto ") === 0; })) {
        var vecchia = S.righe.filter(function (x) { return x !== r && x.n === r.n && x.cat === r.cat && !x.mod.length && !x.gusti; })[0];
        if (vecchia) { S.righe.splice(S.righe.indexOf(r), 1); r.via = true; r = vecchia; }
      }
      if (righe.length > 1) {
        var liscia = righe.filter(function (x) { return !x.mod.length && !x.note.length; })[0];
        righe.forEach(function (x) { if (x !== liscia) altre += x.qta; });
        if (!liscia || n <= altre) { sistemate(r); dubbio(r, "in tutto " + n + "?"); return; }
        r = liscia;
      }
      // «tre margherite | due senza mozzarella | anzi una»: cambia quante sono senza, le pizze restano tre (30/12/2026)
      var madre9 = righe.length === 1 && r.daUna ? S.righe.filter(function (x) { return x !== r && (x.figlie || []).indexOf(r) >= 0; })[0] : null;
      if (madre9 && !madre9.quanteNonDette && n < r.qta + madre9.qta) { madre9.qta += r.qta - n; madre9.qta0 = madre9.qta; }
      r.qta = r.qta0 = n - altre; r.qtaDetta = r.qtaDetta0 = true; r.quanteNonDette = false; if (r.dubbio === "quante?") r.dubbio = "";
      sistemate(r); S.correggo = S.seg;
    }
    function togline(righe, n, inMeno) {                                                                           // via n pezzi (0 = tutta la riga)
      var r = righe.filter(function (x) { return !x.mod.length; })[0] || righe[righe.length - 1];
      if (n && r.quanteNonDette) { sistemate(r); return; }                                                 // quante erano non si sa: resta «quante?»
      if (inMeno && !r.qtaDetta0 && r.qta <= n && !r.gusti && !S.righe.some(function (x) { return x.cat === "menu"; })) { sistemate(r); dubbio(r, "quante restano?"); return; }      // «margherita e due coche… una margherita in meno»: il numero di prima si è perso
      if (n && r.qta > n) { r.qta -= n; r.qta0 = r.qta; sistemate(r); return; }
      rigaTolta(r); S.righe.splice(S.righe.indexOf(r), 1); sistemate(null);
    }
    // «invece di due», «al posto di due», «e non due» dopo la quantità nuova
    function eNonPiu(j) {
      var ap9 = alPostoA(j), k9 = ap9 ? j + ap9 : tok[j] === "e" && tok[j + 1] === "non" ? j + 2 : tok[j] === "non" ? j + 1 : 0, n9 = k9 && numeroA(k9);
      return n9 && !eProdottoA(k9 + n9.len) ? k9 + n9.len - j : 0;
    }
    // fra poco arriva un prodotto? (entro poche parole vuote) → dove comincia, col suo numero
    function prossimoProdotto(j) {
      for (var passi = 0; j < tok.length && passi < 7; passi++, j++) {
        if (tok[j] === "con" || tok[j] === "col" || tok[j] === "senza") return null;
        var n9 = numeroA(j); if (n9 && eProdottoA(j + n9.len)) return { da: j, n: n9.n };
        if (eProdottoA(j)) return { da: j, n: 1 };
        if (n9 && CATEGORIA[tok[j + n9.len]]) return { da: j, n: n9.n };
        if (!(tok[j] === "|" || RIEMPI[tok[j]] || COLLA[tok[j]] || FAMMENE[tok[j]] || METTI[tok[j]])) return null;
      }
      return null;
    }
    // «la margherita sei euro», «la margherita viene sei e cinquanta»: la ragazza dice il prezzo, nessuno ordina
    function prezzoDetto() {
      if (!RICHIAMA[tok[i]] || S.qta != null || S.cat) return 0;
      var cc = trova(tok, i + 1), c6 = nomeDoppio(tok, i + 1) || scegli(cc, function (x) { return !x.soloIng; }), j6, verbo = false, n6 = 0;
      if (!c6) return 0;
      // «la bufala è finita», «le bufale sono finite», «la bufala l'abbiamo finita»: se è in comanda si chiede, se no non si scrive
      for (j6 = i + 1 + c6.len; /^(e|e'|sono|l'|abbiamo|le|purtroppo|oggi)$/.test(tok[j6] || ""); j6++);
      if (j6 > i + 1 + c6.len && /^finit[aoei]$/.test(tok[j6] || "")) {
        var g6 = dettoA(i + 1); if (g6 && g6.righe.length) dubbio(g6.righe[0], "\u00e8 finita?");
        S.eventi[i] = true; S.attaccato = false; S.dopoE = false; if (S.cur) S.cur.aperto = false; return j6 + 1 - i;
      }
      if (!ART_SOLO[tok[i]]) return 0;
      for (j6 = i + 1 + c6.len; /^(sono|viene|vengono|costa|costano|fa|e|e'|sta|solo|a)$/.test(tok[j6] || ""); j6++) if (/^(viene|vengono|costa|costano)$/.test(tok[j6])) verbo = true;
      while (n6 < 3 && (NUM[tok[j6]] != null || PREZZI[tok[j6]] && tok[j6] !== "euro" || n6 && tok[j6] === "e" && (NUM[tok[j6 + 1]] != null || PREZZI[tok[j6 + 1]]))) { j6++; n6++; }
      if (!n6 || !(tok[j6] === "euro" || verbo)) return 0;
      if (tok[j6] === "euro") { j6++; if (tok[j6] === "e" && (NUM[tok[j6 + 1]] != null || PREZZI[tok[j6 + 1]])) j6 += 2; }
      S.eventi[i] = true; S.attaccato = false; S.dopoE = false; if (S.cur) S.cur.aperto = false;
      return j6 - i;
    }
    function ciRipensa() {
      if (opz.grezzo) return 0;
      var w = tok[i], j, n, d, passi, k6, sospeso = S.qta != null || !!S.cat;                              // «una birra, anzi tre coca»: la birra è ancora da scrivere
      if (sospeso ? !(RIPENSA[w] && S.cat) : !S.righe.length) return 0;
      // «anzi tre margherite», «no scusa facciamo tre margherite», «anzi tre»
      // (anche «facciamone tre», «mettine tre», «me ne fai due»: il numero da solo vale per l'ultima cosa detta)
      var fare = (FARNE[w] && tok[i - 1] !== "mi") || ((w === "me" || w === "ne") && (FARNE[tok[i + 1]] || (tok[i + 1] === "ne" && FARNE[tok[i + 2]])));
      if (RIPENSA[w] || w === "facciamo" || w === "meglio" || (fare && !sospeso)) {
        for (j = i + 1, passi = 0; passi < 5 && (RIPENSA[tok[j]] || FAMMENE[tok[j]] || (fare && tok[j] === "ne")); passi++) j++;
        if (RIPENSA[w] && !sospeso && SOLO[tok[i + 1]] && S.righe.length > 1) {
          var detti9 = [], z7, fp = finoPezzo(i), nn7;
          for (z7 = i + 2; z7 < fp; ) { nn7 = numeroA(z7); var dd7 = dettoA(z7 + (nn7 ? nn7.len : 0)); if (dd7 && dd7.righe.length) { dd7.righe.forEach(function (r) { detti9.push(r); if (nn7 && dd7.righe.length === 1) { r.qta = r.qta0 = nn7.n; } }); z7 += (nn7 ? nn7.len : 0) + dd7.len; } else if (tok[z7] === "e" || COLLA[tok[z7]] || RIEMPI[tok[z7]]) z7++; else { detti9 = []; break; } }
          if (detti9.length) { S.eventi[i] = true; S.righe.forEach(function (r) { if (detti9.indexOf(r) < 0) dubbio(r, "non la vuole più?"); }); sistemate(detti9[detti9.length - 1]); return fp - i; }
        }
        n = numeroA(j);
        // «tre margherite | due senza mozzarella | anzi tutte e tre»
        if (RIPENSA[w] && !sospeso && /^tutt[ei]$/.test(tok[j] || "") && S.cur && S.cur.daUna && S.righe.indexOf(S.cur) >= 0 && appenaDetta(i)) {
          var ma9 = S.righe.filter(function (x) { return x !== S.cur && (x.figlie || []).indexOf(S.cur) >= 0; })[0], kt = j + 1; if (tok[kt] === "e" && NUM[tok[kt + 1]] != null) kt += 2;
          if (ma9 && !ma9.mod.length && !ma9.note.length && (tok[kt] === undefined || /^(\||grazie|per|a|alle|e)$/.test(tok[kt]))) { S.cur.qta += ma9.qta; S.cur.qta0 = S.cur.qta; S.righe.splice(S.righe.indexOf(ma9), 1); ma9.via = true; sistemate(S.cur); return kt - i; }
        }
        // «una margherita con doppia mozzarella | anzi normale»
        if (RIPENSA[w] && !sospeso && NORMALE[tok[j]] && (tok[j + 1] === undefined || /^(\||grazie|per|a|alle|e)$/.test(tok[j + 1])) && S.cur && S.righe.indexOf(S.cur) >= 0 && (S.cur.mod.length || S.cur.note.length) && appenaDetta(i)) {
          S.cur.mod = []; S.cur.note = []; S.cur.dubbio = ""; S.cur.dubbi = null; sistemate(S.cur); return j + 1 - i;
        }
        if (RIPENSA[w] && !sospeso && S.cur && S.cur.gusti && S.cur.gusti.length && S.righe.indexOf(S.cur) >= 0) {
          if (n && /^mezz[oi]$/.test(tok[j + n.len] || "") && /^metr[oi]$/.test(tok[j + n.len + 1] || "") && !eProdottoA(j + n.len + 2)) { quante([S.cur], n.n); return j + n.len + 2 - i; }
          if (!n && scegli(trova(tok, j), function (x) { return !x.soloIng && x.cat === "pizza"; }) && tok[i - 1] === "|") { S.eventi[i] = true; S.cur.gusti = []; S.cur.aperto = true; S.nuovoGusto = true; S.ultimaMod = null; S.modo = null; S.extra = ""; S.attaccato = false; return j - i; }
        }
        // «tre margherite, una senza mozzarella | anzi due senza mozzarella»: quante delle tre
        if (RIPENSA[w] && !sospeso && n && S.cur && S.cur.daUna && S.resto && S.righe.indexOf(S.resto) >= 0) {
          var t6 = j + n.len; while (/^sol[aeio]$/.test(tok[t6] || "")) t6++;
          if (modificaA(t6, true) && n.n <= S.cur.qta + S.resto.qta) {
            var tot6 = S.cur.qta + S.resto.qta, qui6 = S.cur, altra6 = S.resto; S.eventi[i] = true; qui6.qta = qui6.qta0 = n.n;
            if (tot6 > n.n) altra6.qta = altra6.qta0 = tot6 - n.n; else S.righe.splice(S.righe.indexOf(altra6), 1);
            qui6.mod = []; qui6.note = []; S.ultimaMod = null; S.modo = null; S.extra = ""; S.dopoE = false; S.attaccato = true; return t6 - i;
          }
        }
        var comeOra = tok.slice(i + 1, j).some(function (x) { return x === "le" || x === "alle"; }), pocheN = n && n.n <= 5 && !comeOra;
        // «per le otto | no scusa le nove»: si parlava dell'ora
        if (RIPENSA[w] && S.ora && S.oraFine != null && !sospeso && !tok.slice(S.oraFine, i).some(function (x) { return x !== "|" && !RIEMPI[x]; })) {
          var o6 = leggiOra(tok, j, adesso, true, null, false), h6 = o6 && o6.ora ? Number(o6.ora.slice(0, 2)) : 0;
          if (o6 && o6.ora && (pocheN || !(h6 >= 11 && h6 <= 14 || h6 >= 17))) {                           // «per le otto | anzi tre», «no scusa due»: tre margherite, non le tre. «anzi le due» è l'ora
            o6 = null; if (pocheN && !dettoA(j + n.len) && numeroSolo(j + n.len) && S.cur && S.righe.indexOf(S.cur) >= 0 && S.cur.cat !== "menu") { quante([S.cur], n.n); return j + n.len - i; }
          }
          if (o6 && !eProdottoA(j + o6.len) && !(n && dettoA(j + n.len))) { S.eventi[i] = true; S.ora = o6.ora; S.oraTesto = o6.testo; S.oraDetta = o6; S.oraAltra = null; S.oraFine = j + o6.len; chiudiContesto(); return j + o6.len - i; }
        }
        // «due margherite e una coca | no scusa margherite»: il numero si è perso. Sono quelle che ci sono già, e si chiede quante
        if (!n && RIPENSA[w] && !sospeso && (d = dettoA(j)) && d.plurale && d.righe.length && !d.marca && !d.doppio && !eIngrediente(j, d) &&
          (tok[j + d.len] === undefined || tok[j + d.len] === "per" || (tok[j + d.len] === "|" && !modificaA(j + d.len + 1, true) && !negatoA(j + d.len + 1) && !FAMMENE[tok[j + d.len + 1]] && !(numeroA(j + d.len + 1) && numeroSolo(j + d.len + 2) && !(UNO[tok[j + d.len + 1]] && tok[j + d.len + 2] === "per"))))) {
          sistemate(d.righe[d.righe.length - 1]); segna(d.righe[d.righe.length - 1], "in tutto quante?"); return j + d.len - i;
        }
        if (!n) return 0;
        d = dettoA(j + n.len);
        // «un burger e due patate | anzi facciamo tre dodi burger»: quello di prima, di cui non si era capito quale, adesso ha il nome
        var generica = !sospeso && RIPENSA[w] && d && !d.righe.length && d.v && !d.v.soloIng ? S.righe.filter(function (r) { return r.n === { burger: "BURGER", pizza: "PIZZA", fritto: "FRITTO" }[d.v.cat] && !r.mod.length; }) : [];
        if (generica.length === 1) { quante(generica, n.n, d.n); return j + n.len + d.len - i; }
        if (d && d.righe.length) {
          k6 = j + n.len + d.len; var coda = eNonPiu(k6);
          if (!RIPENSA[w] && !coda) {                                                                      // «facciamo tre margherite» da solo può essere un'aggiunta: si chiede
            if ((w === "facciamo" || fare) && !d.righe.some(function (x) { return x.qta === n.n; })) S.dubbioPoi = { n: d.n, cat: d.righe[0].cat, seg: S.seg, t: "in tutto " + n.n + ", o altre " + n.n + "?" };
            return 0;
          }
          if (sospeso) categoriaRimasta();
          quante(d.righe, n.n, d.marca); return k6 + coda - i;
        }
        if (sospeso) return 0;
        // «tre margherite… | allora due margherite e una diavola | no tre»: si parla delle margherite, il numero che non tornava
        if (RIPENSA[w] && !d && S.diversa && S.seg - S.diversa.seg <= 2 && S.righe.indexOf(S.diversa.riga) >= 0 && numeroSolo(j + n.len)) { d = { righe: [S.diversa.riga] }; viaDubbio(d.righe[0], "nel riepilogo"); S.segni = S.segni.filter(function (g) { return g.riga !== d.righe[0]; }); quante(d.righe, n.n); S.diversa = null;
          S.segni.push({ riga: d.righe[0], n: n.n }); S.tagli.push([i, j + n.len]); return j + n.len - i;                                        // (il giro si rifà senza la rilettura: il numero resta segnato)
        }
        // «due menù dodi burger con patatine e coca | anzi uno», «anzi due menù»: tutto il menù
        var im = -1, dopoN = j + n.len, dettoMenu = trova(tok, dopoN).filter(function (x) { return x.v && x.v.cat === "menu"; })[0] || (tok[dopoN] === "menu" ? { len: 1 } : null); S.righe.forEach(function (r, q) { if (r.cat === "menu") im = q; });
        if (RIPENSA[w] && im >= 0 && !d && (dettoMenu || (numeroSolo(dopoN) && appenaDetta(i)))) {
          var delMenu9 = S.righe.slice(im), eraQ = S.righe[im].qta;
          if (delMenu9.every(function (r) { return r.qta === eraQ; }) && delMenu9.length <= 4) {
            delMenu9.forEach(function (r) { r.qta = r.qta0 = n.n; r.qtaDetta = r.qtaDetta0 = true; }); sistemate(S.righe[S.righe.length - 1]); S.correggo = S.seg;
            if (dettoMenu) { dopoN += dettoMenu.len; if (tok.slice(dopoN, finoPezzo(dopoN)).every(function (x, q) { return x === "con" || x === "e" || !eProdottoA(dopoN + q) || (dettoA(dopoN + q) || { righe: [] }).righe.length; })) dopoN = finoPezzo(dopoN); }
            return dopoN - i;
          }
        }
        if (RIPENSA[w] && !d && S.cur && S.cur.cat !== "menu" && appenaDetta(i) && numeroSolo(j + n.len) && !S.oraChiesta) { k6 = eNonPiu(j + n.len); quante([S.cur], n.n); return j + n.len + k6 - i; }
        // «due margherite | facciamo tre», «una diavola | me ne fai due»
        if (fare && !d && S.cur && S.righe.indexOf(S.cur) >= 0 && S.cur.cat !== "menu" && !S.cur.gusti && !comeOra && numeroSolo(j + n.len) && !modificaA(j + n.len, true) && !S.oraChiesta && !(S.chiesta && S.seg - S.chiestaSeg <= 4) && (n.n <= 5 || !S.ora)) {
          var vicina = S.righe[S.righe.length - 2], piuDuna = vicina && vicina.seg === S.cur.seg && vicina.reparto !== "conto" && S.cur.reparto !== "conto" && vicina.qta !== n.n, chi = S.cur;
          var era7 = chi.qta; quante([S.cur], n.n); if (piuDuna) dubbio(chi, "in tutto " + n.n + ", prima " + era7 + "?"); return j + n.len - i;
        }
        return 0;
      }
      n = numeroA(i);
      if (n) {
        d = dettoA(i + n.len);
        if (d && d.righe.length) {
          k6 = i + n.len + d.len;
          if (S.togliendo === S.seg && S.qta == null) { togline(d.righe, n.n); return k6 - i; }                       // «togli un dodi burger e una patatine fritte»
          if (S.correggo === S.seg && S.qta == null) { quante(d.righe, n.n, d.marca); return k6 - i; }                // «anzi tre margherite e due coca»
          if (tok[k6] === "in" && tok[k6 + 1] === "tutto" && S.qta == null) { quante(d.righe, n.n, d.marca); return k6 + 2 - i; }      // «tre margherite in tutto»
          var coda2 = eNonPiu(k6); if (coda2) { quante(d.righe, n.n, d.marca); return k6 + coda2 - i; }               // «tre margherite invece di due»
          if ((tok[k6] === "in" || tok[k6] === "di") && tok[k6 + 1] === "meno") { togline(d.righe, n.n, true); return k6 + 2 - i; }
          // «due margherite e una diavola | tre margherite»: senza «altre» né «anzi» non si sa se sono tre in tutto. Si chiede
          if (tok[i - 1] === "sono" && daPezzo(i) === i - 1 && S.qta == null && !S.cat && d.righe.length === 1 && d.righe[0].qta === n.n && d.righe[0].seg < S.seg && !modificaA(k6, true)) { sistemate(d.righe[0]); d.righe[0].corretta = k6; return k6 - i; }
          var pri7 = " " + tok.slice(daPezzo(i), i).join(" ") + " ", tot7 = 0; d.righe.forEach(function (r) { tot7 += r.qta; });
          if (S.qta == null && !S.cat && !S.ripasso && tot7 !== n.n && d.righe.every(function (r) { return r.seg < S.seg && r.qta !== n.n; }) && !modificaA(k6, true) && !(tok[k6] === "ancora" || tok[k6 + 1] === "piu") &&
              !inPiuA(i, k6) && !(S.correggo === S.seg - 1 ? / (anche|ancora|poi|inoltre|pure|dopo|piu) / : / (anche|ancora|poi|inoltre|pure|dopo|piu) | e $/).test(pri7) && !PERSONA.test(pri7) && !PERSONA.test(tok.slice(k6, finoPezzo(k6)).join(" "))) S.dubbioPoi = { n: d.n, cat: d.righe[0].cat, seg: S.seg, t: "in tutto " + n.n + ", o altre " + n.n + "?" };
        }
        // «una delle margherite senza mozzarella»
        if (tok[i + n.len] === "delle" || tok[i + n.len] === "dei" || tok[i + n.len] === "di") {
          d = dettoA(i + n.len + 1);
          var qui8 = i + n.len + 1 + (d ? d.len : 0), grande = d && d.righe.filter(function (x) { return x.qta > n.n; })[0];
          if (grande && tok[qui8] === "|" && modificaA(qui8 + 1, true)) qui8++;                               // «una delle margherite | senza mozzarella»
          if (grande && modificaA(qui8, true)) { sistemate(grande); if (dividi(n.n)) return qui8 - i; }
          // «una delle margherite…» e il resto non si è capito: non è una margherita in più, e si chiede come la vuole
          else if (grande && (tok[qui8] === undefined || tok[qui8] === "|")) { sistemate(grande); dubbio(grande, "una come la vuole?"); return qui8 - i; }
        }
        return 0;
      }
      if (w === "in" && tok[i + 1] === "tutto" && (n = numeroA(i + 2))) {                                    // «in tutto tre margherite»
        d = dettoA(i + 2 + n.len); if (d && d.righe.length) { quante(d.righe, n.n, d.marca); return 2 + n.len + d.len; }
        return 0;
      }
      // «una napoli al posto della diavola», «al posto della diavola una napoli»
      var ap = alPostoA(i), male = false;                                                                    // male = la preposizione si è sentita male: «al posto la diavola», «invece una diavola una napoli»
      if (!ap && (tok[i] === "al" || tok[i] === "a") && tok[i + 1] === "posto" && ART_SOLO[tok[i + 2]]) { ap = 2; male = true; }
      if (!ap && tok[i] === "invece" && numeroA(i + 1)) { ap = 1; male = true; }
      if (ap) {
        j = i + ap; while (COLLA[tok[j]] || tok[j] === "quella" || tok[j] === "quelle") j++;
        n = trova(tok, j).some(function (x) { return x.v && x.len > 1; }) ? null : numeroA(j); if (n && n.n === 1 && tok[i + ap - 1] !== "di") male = true; if (n) j += n.len;
        // «mezzo metro margherita e diavola | al posto della diavola wurstel»
        if (S.cur && S.cur.gusti && S.cur.gusti.length) {
          var via9 = scegli(trova(tok, j), function (x) { return !x.soloIng && x.cat === "pizza"; }), g9 = via9 && S.cur.gusti.filter(function (g) { return g.n === via9.v.n; })[0], k9 = via9 ? j + via9.len : 0;
          while (g9 && (COLLA[tok[k9]] || METTI[tok[k9]] || UNO[tok[k9]] || tok[k9] === "mi" || tok[k9] === "|")) k9++;
          var ora9 = g9 && scegli(trova(tok, k9), function (x) { return !x.soloIng && x.cat === "pizza"; });
          if (ora9) { S.eventi[i] = true; g9.n = ora9.v.n; g9.mod = []; g9.ing = !!ora9.v.ing; S.ultimaMod = null; S.nuovoGusto = false; return k9 + ora9.len - i; }
        }
        d = dettoA(j);
        if (male) {                                                                                         // allora vale solo se la prima è già in comanda e subito dopo ne arriva un'altra col suo numero
          var p9 = d && d.righe.length && !d.ing ? j + d.len : 0;
          if (!p9 || (n ? !(numeroA(p9) && eProdottoA(p9 + numeroA(p9).len)) : false)) return 0;
        }
        var laPizza9 = /^(della|la|una)$/.test(tok[j - 1]) && MASCHI[tok[j]] && d && d.righe.length;            // «al posto della funghi»: è la pizza
        if (!d || (d.v && d.v.soloIng) || (!laPizza9 && eIngrediente(j, d)) || (d.ing && !d.righe.length)) return 0;
        k6 = j + d.len;
        if (!d.righe.length) return k6 - i;                                                                // non c'è (più): non si aggiunge di certo
        var poi = prossimoProdotto(k6);
        // «una tonno, al posto del tonno il salmone»: è l'ingrediente. «al posto della tonno una napoli»: è la pizza
        if (d.ing && S.cur && S.cur.n === d.n && !(poi && numeroA(poi.da))) return 0;
        var una = S.cur, tante = n ? n.n : /^(delle|dei|degli)$/.test(tok[i + ap - 1]) ? 0 : 1;
        if (una && una.seg === S.seg && d.righe.indexOf(una) < 0 && appenaDetta(i) && (una.cat === "bevanda") === (d.righe[0].cat === "bevanda") && !(poi && tok.slice(k6, poi.da).indexOf("|") < 0)) {
          togline(d.righe, tante && Math.max(tante, Math.min(una.qta, d.righe[0].qta))); S.cur = una; S.attaccato = true; return k6 - i;
        }
        if (!poi) { S.eventi[i] = true; dubbio(d.righe[d.righe.length - 1], "da cambiare con che cosa?"); return k6 - i; }
        togline(d.righe, tante && Math.max(tante, Math.min(poi.n, d.righe[0].qta))); return poi.da - i;
      }
      // «togli una margherita», «togline una», «toglimi la diavola» quando non c'è
      if (TOGLI[w] || w === "cancella" || w === "elimina" || w === "togline" || w === "toglimene" || w === "levane" || w === "levamene") {
        for (j = i + 1, passi = 0; passi < 3 && (tok[j] === "mi" || tok[j] === "ne" || tok[j] === "via" || tok[j] === "pure"); passi++) j++;
        n = numeroA(j);
        if (n) {
          d = dettoA(j + n.len);
          if (d && d.righe.length) { var dice9 = d.righe[d.righe.length - 1]; togline(d.righe, n.n, true); if (d.marca && S.righe.indexOf(dice9) >= 0) { dice9.n = d.marca; dice9.dubbio = ""; } S.togliendo = S.seg; return j + n.len + d.len - i; }
          // «un burger e una margherita | togli un dodi burger», e di dodi non ce n'è: non se ne aggiunge uno di certo. Se c'è un burger di cui non si era capito quale, è lui
          if (d && !d.righe.length && d.v && !d.ing) {
            var gen9 = S.righe.filter(function (r) { return r.n === { burger: "BURGER", pizza: "PIZZA", fritto: "FRITTO" }[d.v.cat]; }); S.eventi[i] = true;
            if (gen9.length === 1) { gen9[0].n = d.n; gen9[0].dubbio = "quante?"; gen9[0].quanteNonDette = true; if (gen9[0].qta > n.n) togline(gen9, n.n); }
            sistemate(gen9[0] || S.cur); return j + n.len + d.len - i;
          }
          if (!d && appenaDetta(i) && numeroSolo(j + n.len)) { togline([S.cur], n.n); return j + n.len - i; }
        }
        while (COLLA[tok[j]]) j++;
        d = n ? null : dettoA(j);
        // «togli l'acqua», «togli la piadina», «togli il burger»
        if (d && d.righe.length && (d.generico || d.doppio || (tok[j - 1] === "la" && MASCHI[tok[j]])) && (d.righe[0].qta === 1 || /^(le|i|gli)$/.test(tok[j - 1]))) { togline(d.righe, 0); return j + d.len - i; }
        // «togli tutto», «annulla tutto»: si chiede su ogni riga
        if (!n && (tok[j] === "tutto" || tok[j] === "ordine") && (tok[j + 1] === undefined || tok[j + 1] === "|" || /^(quanto|l'|ordine|grazie|per|e)$/.test(tok[j + 1]))) { S.eventi[i] = true; S.righe.forEach(function (r) { dubbio(r, "ha detto di togliere tutto"); }); return j + 1 - i; }
        if (d && d.righe.length === 1 && d.righe[0].qta > 1 && !d.plurale && !d.marca && !eIngrediente(j, d) && !/^(le|i|gli)$/.test(tok[j - 1])) {      // «togli margherita» quando sono tre: una o tutte?
          sistemate(d.righe[0]); dubbio(d.righe[0], "da togliere: una o tutte?"); return j + d.len - i;
        }
        return d && !d.righe.length && !d.ing ? j + d.len - i : 0;
      }
      if (w === "niente" || (w === "cambia" || w === "cambiami" || w === "cambio" || w === "cambiamo" || w === "sostituisci")) {
        for (j = i + 1; COLLA[tok[j]] || tok[j] === "piu"; ) j++;
        d = dettoA(j);
        var mioIng = w === "niente" && d && d.ing && d.righe.length && S.cur && (S.cur.n === d.n && S.cur.cat === "pizza" ? !S.cur.mod.length && !S.cur.gusti && S.cur.seg < S.seg : !eIngrediente(j, d) && d.righe[0].seg < S.seg);
        if (mioIng && (tok[j + d.len] === undefined || tok[j + d.len] === "|")) { togline(d.righe, 0); return j + d.len - i; }
        if (w === "niente" && d && d.generico && d.righe[0].qta === 1) { togline(d.righe, 0); return j + d.len - i; }
        if (w === "niente" && tok[i + 1] === "da" && tok[i + 2] === "bere") { S.righe.forEach(function (r) { if (r.cat === "bevanda") dubbio(r, "non la vuole più?"); }); return 3; }
        if (w === "niente" && !d && IN_GENERALE[tok[j]] && !ingA(j)) return j + 1 - i;                         // «ok niente acqua»: è già stata tolta
        if (!d || eIngrediente(j, d) || (d.ing && (w === "niente" || !d.righe.length))) return 0;   // «niente funghi»: è l'ingrediente
        k6 = j + d.len;
        if (w === "niente") { if (d.righe.length) togline(d.righe, 0); return k6 - i; }
        if (!d.righe.length || tok[k6] !== "con" && tok[k6] !== "in") return 0;
        poi = prossimoProdotto(k6 + 1); if (!poi) return 0;
        togline(d.righe, poi.n); return poi.da - i;
      }
      // «le margherite facciamole tre», «la diavola non la voglio più», «la diavola la cambio con una napoli», «la margherita una senza mozzarella»
      if (RICHIAMA[w] || w === "di" || w === "delle" || w === "l'") {
        // «la prima con le olive», «la seconda senza cipolla»
        var or9 = { prima: 1, primo: 1, seconda: 2, secondo: 2, terza: 3, terzo: 3, ultima: 99, ultimo: 99 }[tok[i + 1]];
        if (or9 && modificaA(i + 2, true) && !S.riferita) {
          var cibo9 = S.righe.filter(function (r) { return r.reparto !== "conto"; }), conta9 = 0, q9 = null; var nuda9 = S.righe.filter(function (r) { return r.n === "PIZZA" && !r.mod.length && !r.note.length; })[0]; if (or9 === 99) q9 = cibo9[cibo9.length - 1]; else if (nuda9) q9 = nuda9; else cibo9.forEach(function (r) { if (!q9 && conta9 + r.qta >= or9) q9 = r; conta9 += r.qta; });
          if (q9) { S.eventi[i] = true; if (S.cur) S.cur.aperto = false; fineRichiamo(); S.cur = q9; S.ultimaMod = null; S.modo = null; S.extra = ""; S.dopoE = false; if (q9.qta > 1) dividi(1); S.riferita = true; S.attaccato = true; return 2; }
        }
        // «allora la diavola | e le due salsicce», «le due salsicce ben cotte»: con l'articolo e il numero sono quelle già dette, non altre due (30/12/2026: raddoppiavano zitte)
        if (/^(?:le|i|gli|quelle|quelli)$/.test(w) && !/^(?:per|alle|verso|entro|dopo|tra|fra|dalle|sulle|anche|altre|altri)$/.test(tok[i - 1] || "") && S.qta == null && !S.cat && (n = numeroA(i + 1)) && n.n >= 2 && !eProdottoA(i + 1)) {
          j = i + 1 + n.len; d = dettoA(j); if (d && !d.righe.length && d.n === "COCA COLA") d.righe = S.righe.filter(function (r) { return r.n === "COCA ZERO"; });
          var tot9 = 0, giuste9; if (d && d.righe.length && !eIngrediente(j, d) && !/^(?:in|da|euro|e mezza)$/.test(tok[j + d.len] || "")) {
            d.righe.forEach(function (r) { tot9 += r.qta; }); giuste9 = d.righe.filter(function (r) { return r.qta === n.n; }); k6 = j + d.len;
            var chi9 = giuste9.length ? giuste9[giuste9.length - 1] : d.righe[d.righe.length - 1];
            if (chi9.seg < S.seg) {
              S.eventi[i] = true; if (S.cur) S.cur.aperto = false; fineRichiamo(); S.cur = chi9; S.ultimaMod = null; chiudiContesto(); S.dopoE = false;
              if (!giuste9.length && tot9 !== n.n) { if (n.n < chi9.qta && modificaA(k6, true)) { dividi(n.n); S.attaccato = true; return k6 - i; } dubbio(chi9, chi9.qtaDetta && d.righe.length === 1 ? chi9.qta + " o " + n.n + "?" : "in tutto " + n.n + "?"); }
              if (S.rilette.indexOf(chi9) < 0) S.rilette.push(chi9); S.riferita = true; S.attaccato = true; return k6 - i;
            }
          }
        }
        j = i + 1; d = dettoA(j); var laPizza = w === "la" && MASCHI[tok[j]] && d && d.righe.length;
        // «le napoli facciamole tre», e di napoli non se n'erano sentite: sono tre napoli, e si chiede
        if (d && !d.righe.length && d.v && !d.v.soloIng && /^(le|i|gli)$/.test(w) && S.qta == null && !S.cat && !eIngrediente(j, d)) {
          for (k6 = j + d.len, passi = 0; passi < 6 && FAMMENE[tok[k6]]; passi++) k6++;
          n = numeroA(k6);
          if (n && passi && numeroSolo(k6 + n.len) && !modificaA(k6 + n.len, true)) { S.qta = n.n; S.qtaDa = i; rigaDaVoce(d.v); dubbio(S.cur, "prima non l'avevo sentita: giusto?"); S.cur.dopo = k6 + n.len; return k6 + n.len - i; }
        }
        if (!d || !d.righe.length || (!laPizza && eIngrediente(j, d))) return 0;
        k6 = j + d.len;
        for (j = k6, passi = 0; passi < 6 && FAMMENE[tok[j]]; passi++) j++;
        n = numeroA(j);
        if (n && tok.slice(k6, j).indexOf("no") >= 0 && d.righe.length === 1 && d.righe[0].qta === n.n) n = null;      // «la boscaiola no | una…»: era già una, quindi non la vuole
        if (n && (passi || w === "le" || w === "i" || w === "gli" || w === "di") && numeroSolo(j + n.len) && !modificaA(j + n.len, true)) { quante(d.righe, n.n, d.marca); return j + n.len + eNonPiu(j + n.len) - i; }
        if (n && j === k6 && modificaA(j + n.len, true) && d.righe.some(function (x) { return x.qta > n.n; })) { sistemate(d.righe.filter(function (x) { return x.qta > n.n; })[0]); S.riferita = true; return k6 - i; }
        var via = negatoA(k6);
        // «una wurstel | la wurstel no»: senza i wurstel non è più quella pizza, quindi non la vuole
        if (via && (laPizza || (w === "la" && d.ing && S.cur && S.cur.n === d.n && S.cur.cat === "pizza" && !S.cur.mod.length && !S.cur.gusti && S.cur.seg < S.seg))) { if (tok[k6 + via] === "piu") via++; togline(d.righe, 0); return k6 + via - i; }
        if (via && d.ing && S.cur && S.cur.n === d.n && tok[k6 + via] !== "piu") return 0;                 // «una piadina crudo, il crudo non lo voglio»: è l'ingrediente
        if (via && (tok[k6] !== "no" || d.righe[0].cat === "bevanda" || d.generico || d.doppio || (d.ing && S.cur && S.cur.n !== d.n))) { if (tok[k6 + via] === "piu") via++; togline(d.righe, 0); return k6 + via - i; }
        for (j = k6; j < k6 + 3 && tok[j] !== undefined && tok[j] !== "|" && tok[j] !== "voglio"; ) j++;
        if (tok[j] === "voglio" && tok[j + 1] === "piu" && (tok[j + 2] === undefined || /^(\||e|per|grazie|a|poi)$/.test(tok[j + 2]))) { sistemate(d.righe[0]); dubbio(d.righe[0], "non la vuole più?"); return j + 2 - i; }
        j = k6; if (tok[j] === "la" || tok[j] === "lo" || tok[j] === "le" || tok[j] === "li") j++;
        if (LASCIA[tok[j]] && (tok[j].length > 6 || tok[j + 1] === "stare" || tok[j + 1] === "perdere")) { togline(d.righe, 0); j++; if (tok[j] === "stare" || tok[j] === "perdere") j++; return j - i; }
        if (CAMBIA[tok[j]]) {
          j++; if (tok[j] === "con" || tok[j] === "in") j++;
          poi = prossimoProdotto(j); if (poi) { togline(d.righe, poi.n); return poi.da - i; }
        }
        if (d.generico && ART_SOLO[w] && d.righe[0].cat !== "bevanda" && modificaA(k6, true) && S.qta == null && !S.cat) { S.eventi[i] = true; if (S.cur) S.cur.aperto = false; fineRichiamo(); S.cur = d.righe[0]; S.riferita = true; S.ultimaMod = null; chiudiContesto(); S.attaccato = true; return k6 - i; }
        // «la piadina crudo», detta ancora con l'articolo: è quella che c'è già
        if (d.doppio && ART_SOLO[w] && d.righe[0].seg < S.seg && S.qta == null && !S.cat) { S.eventi[i] = true; if (S.cur) S.cur.aperto = false; fineRichiamo(); S.cur = d.righe[0]; S.riferita = true; S.ultimaMod = null; chiudiContesto(); S.attaccato = true; return k6 - i; }
      }
      return 0;
    }
    // «due margherite, una senza mozzarella»: stacca n pezzi dalla riga di adesso (o da quelli rimasti) per modificarli. Vero se l'ha fatto.
    function dividi(n) {
      var daDividere = null;
      // «margherite, una senza mozzarella»: quante sono non si è sentito. Ogni «una…» diventa una riga in più, e sulla prima resta «quante?»
      var nonSiSa = n !== 1 ? null : S.cur.quanteNonDette ? S.cur : (S.cur.daUna && S.resto && S.resto.quanteNonDette && S.righe.indexOf(S.resto) >= 0 ? S.resto : null);
      if (nonSiSa) { /* si fa qui sotto */ }
      // «tre margherite: una senza mozzarella, una ben cotta»: la seconda «una» è presa da quelle rimaste
      else if (S.cur.daUna && S.resto && S.righe.indexOf(S.resto) >= 0 && S.resto.qta >= n) daDividere = S.resto;
      else if (S.cur.qta > n) daDividere = S.cur;
      if (nonSiSa) {
        var inPiu = clona(nonSiSa);
        inPiu.qta = 1; inPiu.qtaDetta = true; inPiu.daUna = true; inPiu.dubbio = "";
        S.cur.aperto = false; fineRichiamo();
        (nonSiSa.figlie = nonSiSa.figlie || []).push(inPiu);
        S.righe.push(inPiu); S.cur = inPiu;
        S.ultimaMod = null; chiudiContesto(); S.attaccato = true; S.resto = nonSiSa;
        return true;
      }
      if (!daDividere) return false;
      S.cur.aperto = false;
      fineRichiamo();
      if (daDividere.qta === n) { S.cur = daDividere; S.cur.daUna = true; S.resto = null; } // era l'ultima rimasta
      else {
        var copia = clona(daDividere);
        daDividere.qta -= n; daDividere.aperto = false;
        copia.qta = n; copia.qtaDetta = true; copia.daUna = true;
        (daDividere.figlie = daDividere.figlie || []).push(copia);
        S.righe.push(copia); S.cur = copia; S.resto = daDividere;
      }
      var restoDopo = S.resto;
      S.ultimaMod = null; chiudiContesto(); S.attaccato = true; S.resto = restoDopo;
      return true;
    }
    // l'ingrediente appena scritto è stato detto subito prima di questa parola? («mozzarella doppia», «cipolla poca»)
    function dopoIngrediente() { var um = S.ultimaMod; return !!(um && um.fine === i && um.segno === "+" && um.c); }
    function rifaiUltima(op) { var um = S.ultimaMod; unaModifica(op, um.c, true, um.dove); if (S.ultimaMod) S.ultimaMod.fine = i + 1; }
    function ultimoBurger() { for (var qb2 = S.righe.length - 1; qb2 >= 0; qb2--) if (S.righe[qb2].cat === "burger") return S.righe[qb2]; return null; }
    function mettiCottura(r, cdef) {
      if (r.cat === "menu") r = r.per || ultimoBurger() || r;
      if (cdef.solo && r.cat !== cdef.solo) return;
      if (r.reparto === "conto") return; // bevande e menù non si cuociono
      if (SOLO_IMPASTO[cdef.n] && r.reparto !== "pizzeria") return; // baby, alta, sottile, tirata: solo quello che si fa con l'impasto
      var nome = (r.cat === "burger" && cdef.burger) || cdef.n;
      ESCLUSIVE.forEach(function (g) { if (g.indexOf(nome) >= 0) r.note = r.note.filter(function (x) { return x === nome || g.indexOf(x) < 0; }); });
      if (nome === "ALTA") r.note = r.note.filter(function (x) { return x !== "SOTTILE" && x !== "TIRATA"; });
      if (nome === "SOTTILE" || nome === "TIRATA") r.note = r.note.filter(function (x) { return x !== "ALTA"; });
      if (r.note.indexOf(nome) < 0) r.note.push(nome);
    }
    // a quali righe vale «tutte…», «tutti e due…»
    function gruppoDi(parola, quante) {
      var q, out = [];
      if (!S.righe.length) return null;
      if (quante != null) {
        // «un dodi e un classic con patatine | tutti e due senza salse»: i burger, non le patatine (30/12/2026: in cucina arrivavano «patatine senza salsa»)
        var cibo8 = S.righe.filter(function (r) { return r.reparto !== "conto" && r.cat !== "menu" && r.cat !== "fritto"; }), suFritto = !!S.cur && (S.cur.cat === "fritto" || S.cur.reparto === "conto" || S.cur.cat === "menu"), soloCibo = cibo8.length && !(suFritto && /^(?:tutte|entrambe)$/.test(parola));
        if (S.cur && S.cur.qta >= quante && !(suFritto && soloCibo)) return null; // «due margherite, tutte e due ben cotte»: è la riga di adesso
        var somma = 0, tra8 = soloCibo ? cibo8 : S.righe.filter(function (r) { return r.reparto !== "conto" && r.cat !== "menu"; });
        for (q = tra8.length - 1; q >= 0 && somma < quante; q--) { out.unshift(tra8[q]); somma += tra8[q].qta; }
        return out.length > 1 ? out : null;
      }
      var cur = S.cur, filtro;
      var maschile = parola === "tutti" || parola === "entrambi";
      // «tutti» sono i burger e i panini, «tutte» le pizze (o le piadine, se si sta parlando di quelle)
      var burgerEPanini = S.righe.filter(function (r) { return r.cat === "burger" || r.cat === "panino"; });
      var quiVicino = cur && (cur.cat === "burger" || cur.cat === "panino" || burgerEPanini.indexOf(S.righe[S.righe.length - 2]) >= 0);
      if (maschile && burgerEPanini.length && quiVicino) return burgerEPanini;
      // «tre menù Dodi… e tre Coca Zero | tutti cottura media»: l'ultima cosa detta è una bibita, ma la cottura è dei burger
      if (maschile && burgerEPanini.length && (/ (?:cottura|cotta|cotti|cotto|media|medi|al sangue) /.test(" " + tok.slice(i, i + 6).join(" ").split("|")[0] + " ") && !/ tagliat/.test(" " + tok.slice(i, i + 6).join(" ")) || !S.righe.some(function (r) { return r.reparto === "pizzeria" && r.cat !== "panino"; }))) return burgerEPanini;
      if (cur && cur.cat === "burger") filtro = function (r) { return r.cat === "burger"; };
      else if (cur && cur.cat === "piadina" && !maschile) filtro = function (r) { return r.cat === "piadina"; };
      else if (cur && cur.reparto === "cucina" && maschile) filtro = function (r) { return r.reparto === "cucina"; };
      else filtro = function (r) { return r.reparto === "pizzeria"; };
      out = S.righe.filter(filtro);
      return out.length ? out : null;
    }
    // dove le patatine dette con «con» sono un fritto a parte: burger e menù; panini e piadine che le hanno già dentro
    function patatineAParte(r) {
      if (r.cat === "burger" || r.cat === "menu") return true;
      return (r.cat === "panino" || r.cat === "piadina") && (ricettaDi(r) || []).indexOf("PATATINE") >= 0;
    }
    function chiudiCategoria(forza) {
      // «una piadina», «un panino», «una birra» senza dire quale
      if (!S.cat) return;
      var c = S.cat; S.cat = null;
      // «…e tre birre | ok | Ichnusa»: la categoria era stata detta prima della pausa, col suo numero. Senza il suo posto l'«ok» sembrava in mezzo fra il numero e la birra,
      // e la riga finiva fra le cose sentite per caso: tre birre sparivano, zitte (30/12/2026)
      if (S.catDa == null && S.catPos != null && S.qtaDa != null && S.catPos > S.qtaDa) S.catDa = S.catPos;
      if (c === "piadina") nuovaRiga({ n: "PIADINA", cat: "piadina", reparto: "cucina", ing: true, da: S.catDa, dopo: Math.min(i, tok.length) });
      else if (c === "panino") nuovaRiga({ n: "PANINO", cat: "panino", reparto: "pizzeria", ing: true, dubbio: "quale panino?", da: S.catDa, dopo: Math.min(i, tok.length) });
      else if (c === "insalatona") nuovaRiga({ n: "INSALATONA", cat: "insalatona", reparto: "cucina", dubbio: "quale insalatona?", da: S.catDa, dopo: Math.min(i, tok.length) });
      else if (c === "birra") nuovaRiga({ n: "BIRRA", cat: "bevanda", reparto: "conto", dubbio: "quale birra?", da: S.catDa, dopo: Math.min(i, tok.length) });
      else if (c === "pizza" && (forza || (S.qta != null && S.pizzaSola))) nuovaRiga({ n: "PIZZA", cat: "pizza", reparto: "pizzeria", ing: true, dubbio: "quale pizza?", da: S.catDa, dopo: Math.min(i, tok.length) });
      S.pizzaSola = false;
    }
    // «due birre e una coca», «due panini per che ora»: quello che è stato detto col suo numero ma senza il nome non si perde, si scrive con la domanda.
    // («tre pizze» no: è quasi sempre un annuncio, e i nomi arrivano dopo)
    function categoriaRimasta() { if (S.qta != null && (S.cat === "birra" || S.cat === "piadina" || S.cat === "panino" || S.cat === "insalatona")) chiudiCategoria(true); }
    // dopo «due birre», il numero che arriva dice quali sono («una bud e una moretti») o parla d'altro («una coca», «una per le otto»)?
    function diceQuali(j) {
      while (tok[j] === "di" || tok[j] === "la" || tok[j] === "il" || tok[j] === "l'" || tok[j] === "al" || tok[j] === "alla" || tok[j] === "allo") j++;
      var c = S.cat, ammessi = L.MENU_REGOLE.birre;
      // «un panino e una piadina»: sono due cose, non «un panino piadina». Prima il panino spariva, zitto (30/12/2026)
      if (c !== "birra" && (tok[j] === "piadina" || tok[j] === "panino" || tok[j] === "insalatona")) return tok[j] === c;
      if (c !== "birra" && (tok[j] === "con" || tok[j] === "senza" || tok[j] === "bianca" || tok[j] === "rossa")) return true;
      return trova(tok, j).some(function (x) { return x.v && (c === "birra" ? ammessi.indexOf(x.v.n) >= 0 : x.v.cat === c || (c === "panino" && x.v.cat === "burger") || !!x.v.ing || !!x.v.soloIng); });
    }
    // «per che ora?» della ragazza sentito male e seguito dall'ora: «più uova per le otto», «per uova | per le otto», «poi ancora per le nove». Se no in cucina arrivano le uova.
    // Ritorna quante parole sono (0 = no). «con più uova» resta un'aggiunta.
    function perCheOra(j) {
      var a = tok[j], b = tok[j + 1], n = 0, k;
      if ((a === "per" || a === "fina") && b === "uova") return 2;
      if ((a === "piu" || a === "poi" || a === "che") && b === "uova" && tok[j - 1] !== "con") n = 2;
      else if (a === "uova" && !S.modo && (j === 0 || tok[j - 1] === "|" || tok[j - 1] === "e" || (S.cur && S.cur.dopo === j))) n = 1;
      else if ((a === "poi" || a === "che" || a === "per") && b === "ancora") n = 2;
      else if (a === "per" && (b === "coca" || b === "poca" || b === "una")) n = 2;
      if (!n) return 0;
      k = j + n; if (tok[k] === "|") k++;
      return (tok[k] === "per" || tok[k] === "alle" || tok[k] === "all'" || tok[k] === "verso" || tok[k] === "entro") && leggiOra(tok, k, adesso, false, null, false) ? n : 0;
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
      if (v.cat === "pizza" || v.pizza) for (q = S.righe.length - 1; q >= 0; q--) { var pd = S.righe[q].cat === "pizza" && L.partiDa(S.righe[q], true); if (pd && pd.n === n) return { riga: S.righe[q], gusto: null }; }
      return null;
    }
    // dopo la voce (dalla posizione j) arriva una modifica? «poi bianca», «la voglio ben cotta», «senza cipolla»
    function segueModifica(j) {
      var salti = 0;
      while (j < tok.length && FRA_VOCE_E_MODIFICA[tok[j]] && salti < 5) { j++; salti++; }
      var w2 = tok[j];
      if (w2 === undefined) return false;
      if (w2 === "senza" || w2 === "piu" || w2 === "aggiunta" || w2 === "extra" || w2 === "bianca" || w2 === "rossa" || w2 === "bianche" || w2 === "rosse") return true;
      if (w2 === "con" || w2 === "col") return NUM[tok[j + 1]] == null;
      if ((w2 === "no" || w2 === "niente" || w2 === "meno" || SOLO[w2] || TOGLI[w2] || METTI[w2]) && ingA(j + 1 + (tok[j + 1] === "con" ? 1 : 0))) return true;
      if (w2 === "non" || alPostoA(j)) return true;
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
      // «mezzo metro: una salsiccia, una capricciosa e una gustosa»: finché il mezzo metro non ha gusti (o li sta prendendo così),
      // «una…» seguita da una pizza è un gusto, non un'altra pizza. Non dopo «e» sul primo («un mezzo metro e una margherita»).
      if ((w0 === "un" || w0 === "una") && S.cur.gusti.length < 3 && (S.cur.conUna || (!S.cur.gusti.length && tok[j - 1] !== "e" && tok[j - 1] !== "ed")) && pizzaA(j + 1)) {
        S.cur.conUna = true; return 1;
      }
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
    // «la piadina crudo senza rucola», detta dopo averla già ordinata: è quella, non un'altra
    function richiamoDopoCategoria(c2) {
      if (S.qta != null || !S.catArticolo) return false;
      var rif2 = giaDetta(c2.v);
      if (!rif2 || !segueModifica(i + c2.len)) return false;
      if (S.cur) S.cur.aperto = false;
      S.cur = rif2.riga; S.fuoco = null; S.riferita = true; S.cat = null; S.catArticolo = false;
      S.ultimaMod = null; S.modo = null; S.extra = ""; S.dopoE = false; S.attaccato = true;
      return true;
    }
    // ---- la cassiera che ripete ----
    // La riga «a», sentita adesso, è la stessa di «e», già in comanda? (stesso prodotto, stessa quantità se detta, nessuna modifica in più)
    function stessaRiga(a, e) {
      var k4;
      if (a.cat === e.cat && a.n !== e.n) { var st9 = stessaPizza(a, e); if (st9) { a = st9[0]; e = st9[1]; } }
      if (a.n !== e.n || a.cat !== e.cat) return false;
      if (a.qtaDetta && a.qta !== e.qta) return false;
      for (k4 = 0; k4 < a.mod.length; k4++) if (e.mod.indexOf(a.mod[k4]) < 0) return false;
      for (k4 = 0; k4 < a.note.length; k4++) if (e.note.indexOf(a.note[k4]) < 0) return false;
      if (a.gusti) {
        if (!e.gusti || a.gusti.length !== e.gusti.length) return false;
        for (k4 = 0; k4 < a.gusti.length; k4++) {
          if (a.gusti[k4].n !== e.gusti[k4].n) return false;
          for (var m4 = 0; m4 < a.gusti[k4].mod.length; m4++) if (e.gusti[k4].mod.indexOf(a.gusti[k4].mod[m4]) < 0) return false;
        }
      }
      return true;
    }
    // ---------- la cassiera che ripete ----------
    // L'agente sente anche la cassiera. Se ripete quello che ha appena detto il cliente («due margherite» · «due margherite, sì»),
    // le righe non vanno scritte due volte. A ogni pausa si guarda l'ordine in cui le righe sono nate: un blocco di righe uguale al
    // blocco subito prima, detto senza «e», «poi», «un'altra», è una ripetizione. Quando è sicuro (più righe, quantità da due in su,
    // modifiche, un «sì» subito dopo) quelle parole si tolgono e alla fine si rifà il giro senza; quando non lo è («una margherita» ·
    // «una margherita» può essere anche la seconda persona che la vuole) le righe restano tutte e due e sulla seconda va la domanda.
    // Allo stesso modo una riga rimasta a metà («senza…» e poi niente, «margherite» senza il numero) seguita dalla stessa voce
    // detta per intero viene sostituita da quella.
    function contenute(x, y) { for (var q = 0; q < x.length; q++) if (y.indexOf(x[q]) < 0) return false; return true; }
    // «una margherita con la salsiccia» e «una salsiccia», «con wurstel e patatine» e «una patatine e wurstel»: nomi diversi, stessa pizza. Rende le due righe scritte
    // allo stesso modo (margherita più gli ingredienti), o null se non sono la stessa. Gli ingredienti in più devono essere gli stessi: «una margherita» non ripete «una salsiccia»
    function stessaPizza(a, e) {
      var x = L.comeMargherita(a), y = L.comeMargherita(e);
      if (!x || !y || x.con !== y.con || (!x.con && !(contenute(x.mod, y.mod) && contenute(y.mod, x.mod)))) return null;
      return [x, y];
    }
    // sub: «a» non dice niente di più di «e» (la ripete) · sup: «a» dice tutto quello di «e» · precisa: completa una riga rimasta a metà
    function paragona(a, e) {
      // «un dodi in menù con patatine | ok | un dodi solo panino»: sono due (30/12/2026: il secondo spariva)
      if (a.cat === "burger" && e.cat === "burger" && a.soloPanino && !e.soloPanino && a.seg > e.seg && S.righe.some(function (m) { return m.cat === "menu" || m.cat === "fritto"; })) return { sub: false, sup: false, precisa: false };
      var no = { sub: false, sup: false, precisa: false };
      if (a.cat === e.cat && a.n !== e.n) { var st8 = stessaPizza(a, e); if (st8) { a = st8[0]; e = st8[1]; } }
      if (a.n !== e.n || a.cat !== e.cat) return no;
      var sub = contenute(a.mod, e.mod) && contenute(a.note, e.note), sup = contenute(e.mod, a.mod) && contenute(e.note, a.note), precisa = false, q;
      if (a.qtaDetta0 && (a.qta0 !== e.qta0 || e.quanteNonDette)) sub = false;
      if (e.quanteNonDette || (!e.qtaDetta0 && a.qtaDetta0 && a.qta0 !== e.qta0 && a.seg > e.seg)) { if (a.qtaDetta0) precisa = true; else sup = false; }
      else if (a.qta0 !== e.qta0) sup = false;
      var ga = a.gusti || [], ge = e.gusti || [];
      if (!!a.gusti !== !!e.gusti || ga.length !== ge.length) return no;
      for (q = 0; q < ga.length; q++) {
        if (ga[q].n !== ge[q].n) return no;
        sub = sub && contenute(ga[q].mod, ge[q].mod); sup = sup && contenute(ge[q].mod, ga[q].mod);
      }
      // i pezzi staccati («due margherite, una senza mozzarella»): chi ripete può dirne di meno, chi precisa li dice tutti
      var fa = a.figlie || [], fe = e.figlie || [];
      if (fa.length > fe.length) sub = false;
      if (fe.length > fa.length) sup = false;
      for (q = 0; q < Math.min(fa.length, fe.length); q++) {
        sub = sub && contenute(fa[q].mod, fe[q].mod) && contenute(fa[q].note, fe[q].note);
        sup = sup && contenute(fe[q].mod, fa[q].mod) && contenute(fe[q].note, fa[q].note);
      }
      if (a.qtaDetta0 && e.qtaDetta0 && a.qta0 === e.qta0 && a.qta0 >= 2 && sup && fa.length > fe.length && contenute(a.mod, e.mod) && contenute(a.note, e.note)) precisa = true;
      var du = e.dubbi || [];
      if (du.indexOf("senza che cosa?") >= 0 && a.mod.some(function (t) { return t.charAt(0) === MENO && e.mod.indexOf(t) < 0; })) precisa = true;
      if (du.indexOf("con che cosa?") >= 0 && a.mod.some(function (t) { return t.charAt(0) !== MENO && e.mod.indexOf(t) < 0; })) precisa = true;
      return { sub: sub, sup: sup, precisa: precisa };
    }
    // dove finisce quello che si è detto di una riga: alla pausa, alla riga dopo, o a una parola che parla d'altro
    function finePezzo(r) {
      var j = r.dopo == null ? Math.min(i, tok.length) : r.dopo, minimo = j;
      while (j < tok.length && tok[j] !== "|" && !FERMA[tok[j]] && !(tok[j] === "a" && tok[j + 1] === "nome") && !S.eventi[j] && !S.natoA[j]) j++;
      while (j > minimo && AGGIUNGE[tok[j - 1]]) j--;
      return j;
    }
    // una riga tolta a voce («no, la diavola no»): se era una delle due «ripetute», di diavole ce n'era una sola e l'altra era la cassiera
    function rigaTolta(r) {
      r.via = true;
      var g = r.gemella;
      if (g && !g.via) { var eco = r.ecoTaglio ? r : g; if (eco.ecoTaglio) S.tagli.push(eco.ecoTaglio); }
    }
    // Il ripasso in un altro ordine, o che salta qualcosa: «due tonno, una diavola e una coca | per le nove | allora una coca e due tonno». La regola qui sotto
    // vuole le righe uguali e nello stesso ordine; qui basta che ogni riga detta ci sia già. Ci vuole però un segno che sia un ripasso: comincia con «allora»,
    // «quindi»…, oppure l'ora era già stata detta, oppure subito dopo arriva «giusto?», «sì». Una cosa sola e di un pezzo, senza segni, resta com'è.
    function cEraGia(a, libere) {
      var forse = null, j;
      for (j = 0; j < libere.length; j++) {
        var e = libere[j], q0 = e.qta0, cf = paragona(a, e);
        if (!cf.sub && e.qta !== q0) { e.qta0 = e.qta; cf = paragona(a, e); e.qta0 = q0; }                // «due tonno, anzi tre»: adesso sono tre
        if (cf.sub && cf.sup) return e;
        if (cf.sub && !forse) forse = e;
      }
      return forse;
    }
    // «allora due margherite e due birre»: le birre sono quelle che ci sono già, con la loro marca
    function famigliaDi(a, libere) {
      var fam = a.mod.length || a.gusti ? null : a.n === "BIRRA" ? function (x) { return L.MENU_REGOLE.birre.indexOf(x.n) >= 0 || x.n === "BIRRA"; } : a.n === "ACQUA" ? function (x) { return /^ACQUA/.test(x.n); } : a.n === "THE FREDDO" ? function (x) { return /^THE FREDDO/.test(x.n); } :
        a.n === "BURGER" ? function (x) { return x.cat === "burger"; } : null;
      if (!fam) return null;
      var rr = libere.filter(function (x) { return fam(x); }), tot = rr.reduce(function (t, x) { return t + x.qta; }, 0);
      return rr.length && (a.qtaDetta0 ? tot === a.qta0 : rr.length === 1) ? rr : null;
    }
    function apreRipasso(r) {                                                                              // «allora», «ok allora abbiamo», «quindi sono»
      for (var j = r.da - 1, passi = 0; j >= 0 && passi < 5; j--, passi++) {
        if (APRE_RIEPILOGO[tok[j]]) return !(tok[j] === "bene" && /^cott[aeio]$/.test(tok[j - 1] || ""));    // («cotta bene» non apre niente)
        if (tok[j] === "e" && CATEGORIA[tok[j - 1]] && NUM[tok[j - 2]] != null) { j -= 2; continue; }          // «allora sei pizze e sei coche», «quindi due pizze e due birre»
        if (AGGIUNGE[tok[j]]) return false;                                                                // «allora aggiungi due napoli», «allora anche una coca»
        if (CATEGORIA[tok[j]] && NUM[tok[j - 1]] != null) { j--; continue; }                                    // «allora sei pizze e sei coche»
        if (tok[j] !== "|" && !RIEMPI[tok[j]] && !RILEGGE[tok[j]]) return false;
      }
      return false;
    }
    // «va bene | una salsiccia» dopo «una salsiccia e friarielli»: quel «va bene» non apre nessun riepilogo, è un'altra pizza (30/12/2026)
    function apreVero(r) { return /(?:^| )(?:allora|quindi|dunque|ripeto|ricapitol\S*|riepilog\S*|cioe)(?: |$)/.test(tok.slice(Math.max(0, r.da - 5), r.da).join(" ")); }
    function guardaRilettura(lista) {
      var nuove = lista.filter(function (r) { return !r.via && !r.giudicata && S.righe.indexOf(r) >= 0; }), da, R = S.ripasso;
      if (!nuove.length) return;
      var aperto = !!R && S.nate[S.nate.indexOf(nuove[0]) - 1] === R.ultima;
      // «allora Gianni | margherita | marinara | quattro formaggi»: una per volta, col respiro in mezzo. Una sola non dice niente, tre di fila che c'erano già sono la rilettura (30/12/2026)
      var fila = [], inFila = false; if (!aperto && S.fila && S.fila.length && S.nate[S.nate.indexOf(nuove[0]) - 1] === S.fila[S.fila.length - 1] && S.fila.every(function (x) { return !x.via && !x.giudicata && S.righe.indexOf(x) >= 0; })) fila = S.fila;
      S.fila = null;
      if (!aperto && nuove.every(function (x) { return !x.agg && !fuori(x); })) {
        var tutta9 = fila.concat(nuove), lib9 = S.righe.slice(0, S.righe.indexOf(tutta9[0])), c9 = tutta9.every(function (x) { var y = cEraGia(x, lib9); if (y) lib9.splice(lib9.indexOf(y), 1); return !!y; });
        if (c9) { if (tutta9.length >= 3 && fila.length) { nuove = tutta9; inFila = true; } else S.fila = tutta9; }
      }
      for (da = 0; da < nuove.length; da++) {
        var prima = nuove[da], apre = apreRipasso(prima), detta = S.oraDa != null && S.oraDa < prima.da;
        if (!aperto && da && !apre && !(detta && S.oraDa > nuove[da - 1].da)) continue;                    // dentro uno stesso pezzo comincia solo dopo «allora» o dopo l'ora
        // («allora ripeto: … olive capperi | e salsiccia e un dodi…»: senza un numero, dopo «ripeto», non è un'aggiunta: è una riga a cui manca il nome)
        if (!aperto && prima.agg && !apre && !(S.dettoRipeto != null && prima.seg >= S.dettoRipeto && !prima.qtaDetta0)) continue;
        var libere = aperto ? R.libere.slice() : S.righe.slice(0, S.righe.indexOf(prima)).filter(function (x) { return x.da == null || !S.tagli.some(function (t) { return x.da >= t[0] && x.da < t[1]; }); }), tutte = aperto ? R.tutte : libere.slice(), gia = [], altre = [], diverse = [], nomi9 = [], contate9 = [];
        // quante ripetizioni dello stesso prodotto si sono tolte: prima di leggere (ecoUguale) e in questo giro (le righe col segno eco9)
        var echi9 = function (a) { var n9 = ecoTolti9[a.cat + "|" + a.n] || 0; S.nate.forEach(function (x) { if (x.eco9 && x.n === a.n && x.cat === a.cat && !x.mod.length && !x.note.length && !x.gusti && x.da < a.da) n9 += x.qta0; }); return n9; };
        nuove.slice(da).forEach(function (a) {
          var f0 = fuori(a), e = f0 ? (a.altra ? cEraGia(a, libere.filter(function (x) { return x.altra; })) : null) : cEraGia(a, libere);
          if (e) { libere.splice(libere.indexOf(e), 1); gia.push(a); return; }
          // «allora ripeto: … olive e capperi, una salsiccia e un dodi…»: del nome della pizza si è persa la voce, e restano gli ingredienti che quella pizza ha già
          // (ma «sì | e una salsiccia», col suo numero e dopo un sì, è il cliente che aggiunge)
          var p8 = daPezzo(a.da), agg8 = a.agg && a.qtaDetta0 && tok[p8 - 1] === "|" && !!CONFERMA[tok[p8 - 2]];
          var vero8 = apre && apreVero(prima);      // («ok | due funghi» dopo «due cotto e funghi» non è un riepilogo: sono altre due)
          if (!f0 && !e && !agg8 && (S.dettoRipeto != null && a.seg >= S.dettoRipeto || vero8) && !a.gusti && a.cat === "pizza" && tutte.some(function (x) { var suoi = x.mod.map(function (m) { return m.replace(/^. /, ""); }); return x.cat === "pizza" && x.n !== a.n && suoi.indexOf(a.n) >= 0 && a.mod.every(function (m) { return x.mod.indexOf(m) >= 0; }) ||
            // «…e un dodi senza | pancetta con aggiunta di pomodoro»: lo stesso coi burger, se il numero non si è sentito (30/12/2026)
            x.cat === "burger" && !a.qtaDetta0 && suoi.some(function (s) { return s.indexOf(a.n) === 0; }) && a.mod.every(function (m) { return x.mod.some(function (q) { return q.indexOf(m) === 0; }); }); })) { a.monca = true; gia.push(a); return; }
          var fam9 = f0 ? null : famigliaDi(a, libere);
          if (fam9) { fam9.forEach(function (x) { libere.splice(libere.indexOf(x), 1); }); gia.push(a); return; }
          // «un dodi burger con patatine e un chicken con patatine | allora un dodi, un chicken e due patatine»: le due righe insieme
          var insieme9 = f0 || a.mod.length || a.gusti || !a.qtaDetta0 ? [] : libere.filter(function (x) { return x.n === a.n && x.cat === a.cat && !x.mod.length && !x.gusti; });
          if (insieme9.length > 1 && insieme9.reduce(function (t, x) { return t + x.qta; }, 0) === a.qta0) { insieme9.forEach(function (x) { libere.splice(libere.indexOf(x), 1); }); gia.push(a); return; }
          // «due burger e due fritte… | allora due dodi burger e due patate fritte»: prima non si era capito quali, adesso sì
          var qual9 = f0 || a.mod.length || a.gusti || !(apre || aperto) ? null : libere.filter(function (x) { return x.n === { burger: "BURGER", pizza: "PIZZA", fritto: "FRITTO" }[a.cat] && !x.mod.length && x.qta === a.qta0; })[0];
          if (qual9) { libere.splice(libere.indexOf(qual9), 1); gia.push(a); nomi9.push([a, qual9, ""]); return; }
          // la rilettura è già passata di lì: «allora due margherite e una coca | sì | e una margherita per mia figlia» è un'aggiunta
          if (aperto && a.agg && !f0) {
            if (R.recenti.some(function (x) { return x.seg === a.seg - 1 && x.n === a.n && x.cat === a.cat && x.qta0 === a.qta0; }) && !a.mod.length && !/ (anche|ancora|aggiung[a-z]*|altr[aoei]) /.test(" " + tok.slice(daPezzo(a.da), a.da).join(" ") + " ")) { gia.push(a); return; }
            f0 = true;
          }
          // «una margherita | una margherita | … | due margherite e una capricciosa | sì»: quella tolta perché ripetuta era in più davvero. Il numero che dice lei torna contando
          // le ripetizioni tolte: la riga prende quel numero, senza domanda (Dorjan, 31/12/2026: la ripetizione non è un secondo prodotto, ma se lei rilegge «due» sono due)
          var uno9 = f0 || a.note.length || a.mod.length || a.gusti || !a.qtaDetta0 ? null : libere.filter(function (x) { return x.n === a.n && x.cat === a.cat && !x.mod.length && !x.note.length && !x.gusti; })[0];
          if (uno9 && a.qta0 > uno9.qta && uno9.qta + echi9(a) === a.qta0) { libere.splice(libere.indexOf(uno9), 1); gia.push(a); contate9.push([a, uno9]); return; }
          // «due margherite… | allora tre margherite e una coca»: la stessa cosa, ma il numero non torna. Non sono altre tre: si chiede
          e = f0 || a.note.length || a.mod.length || a.gusti || !a.qtaDetta0 ? null : tutte.filter(function (x) { return x.n === a.n && x.cat === a.cat && !x.mod.length && !x.gusti; })[0];
          if (e && (apre || aperto)) { if (libere.indexOf(e) >= 0) libere.splice(libere.indexOf(e), 1); gia.push(a); diverse.push([a, e]); } else altre.push(a);
        });
        // «due olive e una bufala… per le nove | allora due napoli e una bufala»: la ragazza rilegge, e lei il cliente l'ha sentito meglio di noi. Stesso numero, nome
        // diverso: vale il suo, e si dice cosa si era sentito prima
        if (gia.length && altre.length === 1 && detta && !altre[0].mod.length && !altre[0].gusti && (altre[0].qtaDetta0 ? apre : (apre || aperto) && tutte.length - libere.length >= 2 && gia.every(function (x) { return !x.qtaDetta0; })) && !fuori(altre[0])) {
          var suo9 = altre[0], era9 = libere.filter(function (x) { return x.cat === suo9.cat && x.qta === suo9.qta0 && x.n !== suo9.n && !x.mod.length && !x.gusti && !x.agg; });
          if (era9.length === 1) { libere.splice(libere.indexOf(era9[0]), 1); gia.push(suo9); gia.sort(function (x, y) { return x.da - y.da; }); altre = []; nomi9.push([suo9, era9[0], "prima sentito " + era9[0].n + ": giusto?"]); }
        }
        var k = gia.length, u = altre.length, un = gia[0];
        if (!k) { if (aperto) { S.ripasso = null; aperto = false; da = -1; } continue; }
        var f = finePezzo(gia[k - 1]), dopo = !!CONFERMA[tok[f]] || (tok[f] === "|" && !!CONFERMA[tok[f + 1]]);
        var uguali = k === 1 && tutte.some(function (e) { var c = paragona(un, e); return c.sub && c.sup; });
        var forte = (un.qtaDetta0 && un.qta0 >= 2) || un.mod.length || un.note.length || (un.gusti && un.gusti.length);
        var lei = SEGNA_LEI[tok[prima.da - 1]] || SEGNA_LEI[tok[prima.da - 2]];                               // «ok, aggiungo una diavola»: parla lei
        var ripeto9 = S.dettoRipeto != null && prima.seg >= S.dettoRipeto && prima.seg <= S.dettoRipeto + 1;   // «ripeto: una margherita»
        var sicuro = aperto || inFila || ripeto9 || (!u && S.dettoRipeto != null && gia.every(function (x) { return x.monca; })) || (k >= 1 && !u && lei) || (k >= 3 && u <= 1) || (k === 2 && u <= 1 && (apre || detta || dopo)) ||
          (k === 1 && !u && ((apre && (apreVero(prima) || (uguali && un.cat !== "fritto") || !un.qtaDetta0) && (forte || detta || dopo)) || (detta && forte && uguali && !chiedeLui(un)))) || (k === 1 && u === 1 && apre && detta && forte) ||
          // l'ora c'era già, e questa frase ridice tutto quello che si era scritto più qualcos'altro: «una vecchia modena | per le nove e mezza | una vecchia modena e una nord padana»
          (detta && !aperto && u && u <= 2 && k === tutte.length && !libere.length && prima.seg > tutte[tutte.length - 1].seg && !chiedeLui(un));
        if (!sicuro) continue;
        tutte.forEach(function (x) { if (libere.indexOf(x) < 0 && S.rilette.indexOf(x) < 0) S.rilette.push(x); });
        diverse.forEach(function (c) {
          if (c[1].quanteNonDette || !c[1].qtaDetta0) { S.segni.push({ riga: c[1], n: c[0].qta0 }); return; }                  // «margherite e una marinara | allora tre margherite…»: erano tre
          if (c[0].qta0 !== c[1].qta) { segna(c[1], "nel riepilogo " + c[0].qta0 + ": quante sono?"); S.diversa = { riga: c[1], seg: S.seg }; }
        });
        nomi9.forEach(function (c) { S.segni.push({ riga: c[1], nome: c[0].n, t: c[2] }); });
        contate9.forEach(function (c) { S.segni.push({ riga: c[1], n: c[0].qta0 }); });
        gia.forEach(function (a) {
          var j = a.da; while (j > 0 && AGGIUNGE[tok[j - 1]]) j--;
          S.tagli.push([j, finePezzo(a)]); a.giudicata = true;
        });
        if (!aperto) altre.forEach(function (a) { if (!fuori(a)) segna(a, "detta solo nel riepilogo"); });
        S.ripasso = { libere: libere, tutte: tutte, ultima: nuove[nuove.length - 1], recenti: gia.slice() };
        return;
      }
    }
    // due pezzi di fila, fra una pausa e l'altra, con le stesse identiche parole («e una quattro formaggi | e una quattro formaggi»): il secondo lo dice lei
    function pariPari(o, b) {
      if (b.seg !== o.seg + 1 || !(AGGIUNGE[tok[b.da - 1]] || b.altra)) return false;
      var f2 = b.da, i2, i1, d1, d2; while (f2 > 0 && tok[f2 - 1] !== "|") f2--;
      i2 = f2; i1 = f2 - 2; while (i1 > 0 && tok[i1 - 1] !== "|") i1--;
      for (d2 = i2, d1 = i1; tok[d2] !== undefined && tok[d2] !== "|"; d2++, d1++) if (tok[d1] !== tok[d2]) return false;
      return tok[d1] === "|";
    }
    // «tre margherite e una diavola | … | una margherita ben cotta»: è una delle tre, o un'altra? Si guarda quando la riga nasce e, dal 31/12/2026, anche quando
    // la modifica arriva al respiro dopo («due chicken | … | e un chicken | ma senza pomodoro»: alla pausa la riga non aveva ancora niente, e restava un chicken in più)
    function unaDelle(ultima) {
      var nate = S.nate, q = nate.indexOf(ultima);
      if (q < 1 || ultima.unaDelle) return;
      if ((ultima.mod.length || ultima.note.length) && !(ultima.mod.length && ultima.cat === "pizza" && ultima.mod.every(function (x) { return x.charAt(0) === "+" && !/^\+ (?:DOPPI|TANT|POC|PIU)/.test(x); })) && !(ultima.aggForte === undefined ? ultima.agg : ultima.aggForte) && !fuori(ultima) && ultima.qtaDetta0 &&      // («una crudo e rucola» dopo «due crudo» è un'altra pizza, col suo nome)
        !ultima.daUna && ultima.reparto !== "conto" && !ultima.gusti) {
        var intera = nate.slice(0, q).filter(function (r) { return !r.via && !r.tagliata && S.righe.indexOf(r) >= 0 && r.n === ultima.n && r.cat === ultima.cat && r.seg < ultima.seg && !r.mod.length && !r.note.length && r.qta > ultima.qta; })[0];
        if (intera && ((ultima.dubbi || []).indexOf("detta solo nel riepilogo") >= 0 || (intera.dubbi || []).some(function (x) { return x.indexOf("nel riepilogo") === 0; }))) intera = null;      // la rilettura ha già la sua domanda
        if (intera && nate.slice(0, q).some(function (r) { var c4 = paragona(ultima, r); return !r.via && c4.sub && c4.sup; })) intera = null;      // quella modificata c'è già: la sta ripetendo
        if (intera && !S.tagli.some(function (t) { return ultima.da >= t[0] && ultima.da < t[1]; })) { dubbio(ultima, "\u00e8 una delle " + intera.qta + ", o un'altra?"); intera.qta -= ultima.qta; ultima.unaDelle = true; }
      }
    }
    // una riga nata in un respiro di prima ha appena preso la sua prima modifica: alla prossima pausa si riguarda
    function segnaRiguarda(b) { if (b && b.cat && b.seg != null && b.seg < S.seg && !b.unaDelle && S.daGuardare.indexOf(b) < 0 && S.righe.indexOf(b) >= 0) S.riguarda = b; }
    function guardaRipetizioni(allaFine) {
      if (opz.grezzo) { S.daGuardare = []; return; }
      if (!allaFine && S.modo && !S.modoUsato && S.modo !== "allergia") return; // «senza…» ancora appeso: si guarda alla prossima pausa
      var nate = S.nate, lista = S.daGuardare;
      S.daGuardare = [];
      if (S.riguarda) { var rg = S.riguarda; S.riguarda = null; if (lista.indexOf(rg) < 0 && S.righe.indexOf(rg) >= 0 && !rg.via && !rg.giudicata) unaDelle(rg); }
      guardaRilettura(lista);
      lista.forEach(function (ultima) {
        var q = nate.indexOf(ultima), h, k;
        if (q < 1 || ultima.giudicata) return;
        // «tre margherite e una diavola | … | una margherita ben cotta»: è una delle tre, o un'altra?
        unaDelle(ultima);
        if (false && (ultima.mod.length || ultima.note.length) && !(ultima.mod.length && ultima.cat === "pizza" && ultima.mod.every(function (x) { return x.charAt(0) === "+" && !/^\+ (?:DOPPI|TANT|POC|PIU)/.test(x); })) && !ultima.agg && !fuori(ultima) && ultima.qtaDetta0 &&      // («una crudo e rucola» dopo «due crudo» è un'altra pizza, col suo nome)
          !ultima.daUna && ultima.reparto !== "conto" && !ultima.gusti) {
          var intera = nate.slice(0, q).filter(function (r) { return !r.via && !r.tagliata && S.righe.indexOf(r) >= 0 && r.n === ultima.n && r.cat === ultima.cat && r.seg < ultima.seg && !r.mod.length && !r.note.length && r.qta > ultima.qta; })[0];
          if (intera && ((ultima.dubbi || []).indexOf("detta solo nel riepilogo") >= 0 || (intera.dubbi || []).some(function (x) { return x.indexOf("nel riepilogo") === 0; }))) intera = null;      // la rilettura ha già la sua domanda
          if (intera && nate.slice(0, q).some(function (r) { var c4 = paragona(ultima, r); return !r.via && c4.sub && c4.sup; })) intera = null;      // quella modificata c'è già: la sta ripetendo
          if (intera && !S.tagli.some(function (t) { return ultima.da >= t[0] && ultima.da < t[1]; })) { dubbio(ultima, "\u00e8 una delle " + intera.qta + ", o un'altra?"); intera.qta -= ultima.qta; }
        }
        // «le diavola sono due | due diavola | due tonno e cipolla | una bianca con il crudo»: ripetuta la correzione, va avanti a rileggere il resto, una cosa per respiro (cassa, 30/12/2026)
        var DC = S.dopoCorr;
        if (DC && nate[q - 1] === DC.ultima && ultima.seg - DC.ultima.seg <= 1 && !ultima.altra && !fuori(ultima) && (!ultima.agg || tok.slice(daPezzo(ultima.da), ultima.da).every(function (x) { return !AGGIUNGE[x] || x === "e"; }))) {
          var suo3 = DC.resto.filter(function (r) { var c5 = paragona(ultima, r); return !r.via && c5.sub && c5.sup; })[0];
          if (suo3) { S.tagli.push([ultima.da, finePezzo(ultima)]); ultima.giudicata = true; DC.resto.splice(DC.resto.indexOf(suo3), 1); DC.ultima = ultima; if (S.rilette.indexOf(suo3) < 0) S.rilette.push(suo3); return; }
        }
        // «le margherite sono tre | tre margherite, ok»: ripete la correzione
        if (!ultima.agg && !fuori(ultima)) {
          var toccata = nate.slice(0, q).filter(function (r) { return r.segC === ultima.seg - 1 && !r.via && S.righe.indexOf(r) >= 0; }).filter(function (r) { var z0 = r.qta0; r.qta0 = r.qta; var c0 = paragona(ultima, r); r.qta0 = z0; return c0.sub && c0.sup; })[0];
          if (toccata) {
            S.tagli.push([ultima.da, finePezzo(ultima)]); ultima.giudicata = true; var ult3 = ultima, resto3 = nate.slice(0, q).filter(function (r) { return r !== toccata && !r.via && !r.tagliata && S.righe.indexOf(r) >= 0; });
            for (var t0 = nate.indexOf(toccata), z3 = 1; nate[q + z3] && nate[q + z3].seg === ultima.seg && t0 + z3 < q; z3++) {
              var ca = nate[q + z3], cb = nate[t0 + z3], c3 = paragona(ca, cb); if (!c3.sub || !c3.sup || cb.via || ca.altra) break;
              S.tagli.push([ca.da, finePezzo(ca)]); ca.giudicata = true; ult3 = ca; if (resto3.indexOf(cb) >= 0) resto3.splice(resto3.indexOf(cb), 1);
            }
            S.dopoCorr = { ultima: ult3, resto: resto3 };
            return;
          }
        }
        // «due margherite | altre due margherite | quattro margherite allora»: è la somma, non altre quattro
        if (!ultima.mod.length && !ultima.gusti && ultima.qtaDetta0 && !fuori(ultima)) {
          var uguali9 = nate.slice(0, q).filter(function (r) { return !r.via && !r.tagliata && r.n === ultima.n && r.cat === ultima.cat && !r.gusti && r.seg < ultima.seg && S.righe.indexOf(r) >= 0 && !S.tagli.some(function (t) { return r.da >= t[0] && r.da < t[1]; }); });
          if (uguali9.length > 1 && uguali9.reduce(function (t, r) { return t + r.qta; }, 0) === ultima.qta0) { S.tagli.push([ultima.da, finePezzo(ultima)]); ultima.giudicata = true; return; }
        }
        for (h = Math.floor((q + 1) / 2); h >= 1; h--) {
          var B = nate.slice(q - h + 1, q + 1), O = nate.slice(q - 2 * h + 1, q - h + 1), tuttiSub = true, tuttiSup = true, precisa = false;
          var eco9 = h === 1 && pariPari(O[0], B[0]);
          // «e un'altra margherita | sì, un'altra margherita», «e una diavola | sì, e una diavola»: anche l'aggiunta ridetta subito dopo è lei che ripete, non una terza (31/12/2026)
          if (h === 1 && !eco9 && O[0].n === B[0].n && O[0].cat === B[0].cat && !dopoInPiu(B[0]) && !altraPersona(B[0]) && ((B[0].altra && O[0].altra && !(AGGIUNGE[tok[B[0].da - 1]] && !AGGIUNGE[tok[O[0].da - 1]])) ||      // («un'altra… | e un'altra…»: con la «e» solo sulla seconda è una terza)
              (B[0].agg && O[0].agg && !B[0].altra && !O[0].altra && B[0].seg !== O[0].seg && tok.slice(daPezzo(B[0].da), B[0].da).some(function (x) { return CONFERMA[x]; })))) eco9 = true;
          if (B[0].agg && !eco9 && h >= 2 && !B.some(function (r) { return r.giudicata || r.altra; }) && / (poi|anche|ancora|inoltre) /.test(" " + tok.slice(daPezzo(B[0].da), B[0].da).join(" ") + " ") && B.every(function (r, z) { return paragona(r, O[z]).sub && paragona(r, O[z]).sup; })) {
            B.forEach(function (r) { r.altra = true; r.giudicata = true; }); dubbio(B[0], "ripetuta: \u00e8 un'altra?"); break;
          }
          if ((B[0].agg && !eco9) || B.some(function (r) { return r.giudicata || (r.altra && !eco9); }) || O.some(function (r) { return r.tagliata; })) continue;
          for (k = 0; k < h; k++) {
            var cf = paragona(B[k], O[k]);
            tuttiSub = tuttiSub && cf.sub; tuttiSup = tuttiSup && cf.sup; precisa = precisa || cf.precisa;
          }
          // «una margherita con… | una margherita con la bufala»: la prima è rimasta appesa a «con» o «senza», la seconda la completa
          var jq = B[0].da - 1;
          while (jq >= 0 && tok[jq] === "|") jq--;
          if (h === 1 && (tok[jq] === "con" || tok[jq] === "col" || tok[jq] === "senza") && B[0].mod.length > O[0].mod.length) precisa = true;
          // «una crudo e porcini | una pizza crudo, porcini e salsiccia»: ridetta per intero, senza «e» davanti (telefonata vera del 29/12/2026). «Una margherita | una margherita con le olive» sono due
          if (h === 1 && tuttiSup && !tuttiSub && O[0].mod.length && B[0].mod.length > O[0].mod.length && !B[0].agg && !B[0].gusti && B[0].qta0 === O[0].qta0 && B[0].seg - O[0].seg >= 1 && B[0].seg - O[0].seg <= 2) precisa = true;
          var dopoPrima = O[h - 1].dopo == null ? O[h - 1].da : O[h - 1].dopo;
          if (h === 1 && !tuttiSub && B[0].dopo != null && CONFERMA[tok[B[0].dopo]] && B[0].n === O[0].n && B[0].cat === O[0].cat &&
              (!B[0].qtaDetta0 || B[0].qta0 === O[0].qta0) && !tok.slice(dopoPrima, B[0].da).some(function (x) { return CONFERMA[x]; })) {
            S.tagli.push([B[0].da, B[0].dopo]); B[0].giudicata = true; break;
          }
          if (!tuttiSub && !(tuttiSup && precisa)) continue;
          // «per me una margherita e una coca | per mio marito una margherita e una coca»: sono altre. «suo marito», «lei»: può essere la ragazza che rilegge, si chiede
          if (altraPersona(B[0]) || dopoInPiu(B[h - 1])) {
            B.forEach(function (r) { r.altra = true; r.giudicata = true; }); if (/^(su[oaei]|lei|loro)/.test(personaDi(B[0]))) dubbio(B[0], "ripetuta: \u00e8 un'altra?");
            break;
          }
          if (!tuttiSub) { S.tagli.push([O[0].da, finePezzo(O[h - 1])]); O.forEach(function (r) { r.tagliata = true; }); break; }
          var fineB = finePezzo(B[h - 1]), dopoO = O[h - 1].dopo == null ? O[h - 1].da : O[h - 1].dopo;
          var inMezzo = tok.slice(dopoO, B[0].da).some(function (x) { return CONFERMA[x]; });
          var unPezzo = B.every(function (r) { return r.seg === B[0].seg; });
          var sicuro;
          if (unPezzo) {
            sicuro = h >= 2 || B.some(function (r, n2) {
              return (r.qtaDetta0 && r.qta0 >= 2) || r.mod.length || r.note.length || (r.gusti && r.gusti.length) || (r.figlie && r.figlie.length) ||
                (r.quanteNonDette && O[n2].qta0 >= 2); // «tre margherite» · «margherite»: al plurale e senza numero non è un'altra pizza
            }) || (!inMezzo && !!CONFERMA[tok[fineB]]) || (h === 1 && !!O[0].via !== !!B[0].via); // una delle due è già stata tolta a voce: ce n'era una sola
            // «un dodi burger anche le patatine | patatine e»: ridetta subito dopo, senza numero, è la ragazza che la scrive (telefonata vera del 29/12/2026)
            if (!sicuro && h === 1 && !B[0].qtaDetta0 && !B[0].agg && !B[0].mod.length && B[0].seg - O[0].seg === 1 && (O[0].qtaDetta0 || O[0].cat === "fritto") && (B[0].da === daPezzo(B[0].da))) sicuro = true;
          } else {
            // il riepilogo detto con le pause in mezzo: vale se comincia con «allora», «quindi»…, se finisce con «giusto?», o se ripete tutto l'ordine
            sicuro = !!APRE_RIEPILOGO[tok[jq]] || !!CONFERMA[tok[fineB]] || (h >= 3 && q - 2 * h + 1 === 0);
          }
          // «due bufala e pomodorini | sì | due bufala»: quella semplice, col suo numero, può essere un'altra pizza. Non sparisce in silenzio: si chiede (30/12/2026)
          var semplice9 = h === 1 && !tuttiSup && B[0].cat === "pizza" && B[0].qtaDetta0 && !B[0].mod.length && O[0].mod.some(function (x) { return x.charAt(0) === "+" && !/^\+ (?:DOPPI|TANT|POC|PIU)/.test(x); }) && !apreVero(B[0]) && !(S.dettoRipeto != null && B[0].seg >= S.dettoRipeto);
          if (semplice9) sicuro = false;
          var daB = daPezzo(B[0].da), confB = B[0].da > daB && B[0].seg === Math.max(O[h - 1].seg, O[h - 1].segC || 0) + 1 && tok.slice(daB, B[0].da).every(function (x) { return CONFERMA[x] || x === "va"; });
          if (unPezzo && !sicuro && h === 1 && S.ripeteTutto && B[0].seg === O[0].seg + 1 && !B[0].altra) sicuro = true;    // «una diavola | una diavola»: in questo ordine ripete ogni cosa
          if (unPezzo && !sicuro && confB && !semplice9) sicuro = true;                                                      // «una diavola | ok una diavola»: è la ragazza che conferma
          if (sicuro && chiedeLui(B[0]) && !chiedeLui(O[0]) && !CONFERMA[tok[fineB]]) { sicuro = false; inMezzo = false; }                       // «due margherite | mettimi due margherite»: si chiede
          if (!sicuro && h === 1 && S.tagli.length && B[0].agg) sicuro = true;                               // sta ripetendo tutto quello che dice il cliente
          // Dorjan, 31/12/2026: «quando la ragazza ripete l'ordine il sistema non lo legge come un secondo prodotto» («una margherita» · «sì, una margherita»). Un prodotto solo, ridetto
          // uguale subito dopo, è lei che lo ripete: resta una riga, senza domanda, anche se il «sì» si è perso, è arrivato da solo o non c'è stata pausa. Nei 260 testi sentiti dalla cassa
          // dal 28 al 31/12 (serate e prove insieme) la domanda «ripetuta: è un'altra?» era uscita 8 volte: nelle 7 che si capiscono non era mai un'altra. Chi ne vuole un'altra lo dice
          // («un'altra», «e una…», «poi…», «anche…», «due»), e di qui non passa.
          // La domanda resta in quattro casi: «mettimi…» dopo che era già scritta, quella semplice dopo una con le aggiunte, quella ridetta al plurale senza numero, e «metà… metà…».
          // (Non resta più per quelle dette di fila in un fiato, «una margherita una margherita una diavola»: sulla cassa, mentre parlano, il testo arriva senza pause, e lì
          // cliente e ragazza sono sempre «in un fiato». Se erano davvero due e lei alla fine rilegge «due margherite», esce «nel riepilogo 2: quante sono?».)
          var chiede9 = chiedeLui(B[0]) && !chiedeLui(O[0]);
          if (unPezzo && !sicuro && h === 1 && !semplice9 && !chiede9 && !B[0].quanteNonDette && !/^(?:meta|mezza|mezzo)$/.test(tok[B[0].da - 1] || "") && !/^(?:meta|mezza|mezzo)$/.test(tok[B[0].da] || "")) sicuro = true;      // («una bufala | bufale»: al plurale possono essere di più, si chiede come prima)
          // «una margherita e una diavola | una margherita | una diavola»: dette in un fiato, e subito dopo ridette una per volta. È lei che le rilegge mentre le guarda
          if (!unPezzo && !sicuro && h >= 2 && !chiede9 && O.every(function (r) { return r.seg === O[0].seg; }) && B[0].seg - O[0].seg <= 2 && B.every(function (r, z) { return !z || r.seg - B[z - 1].seg <= 1; })) sicuro = true;
          if (sicuro) B.forEach(function (r) { r.eco9 = true; });      // (serve alla rilettura: se poi lei dice un numero più alto, queste erano in più davvero)
          if (sicuro) { S.tagli.push([B[0].da, fineB]); O.forEach(function (x) { if (S.rilette.indexOf(x) < 0) S.rilette.push(x); }); }
          else if (!unPezzo) dubbio(B[0], "da qui \u00e8 ripetuto: sono altre?");
          else { dubbio(B[0], "ripetuta: \u00e8 un'altra?"); B[0].gemella = O[0]; O[0].gemella = B[0]; B[0].ecoTaglio = [B[0].da, fineB]; }
          B.forEach(function (r) { r.giudicata = true; });
          break;
        }
      });
    }
    // da qui in poi continua a dire pizze senza numero, una per respiro («| diavola | capricciosa»)
    function elencaSenzaNumeri(j) {
      while (tok[j] !== undefined && tok[j] !== "|") { if (NUM[tok[j]] != null) return false; j++; }
      while (tok[j] === "|") j++;
      if (tok[j] === undefined || NUM[tok[j]] != null) return false;
      return !!scegli(trova(tok, j), function (x) { return x.cat === "pizza" && !x.soloIng; });
    }
    function eProdottoA(j) {
      var c = trova(tok, j);
      for (var k = 0; k < c.length; k++) if (c[k].v && !c[k].v.soloIng) return true;
      return false;
    }

    var i = 0;
    while (i < tok.length) {
      var w = tok[i], m, c, cands, v, k;
      if (S.appenaNata) { S.appenaNata.dopo = i; S.appenaNata = null; }
      if (S.qta == null) S.qtaDa = null;
      if (!S.cat) S.catDa = null;

      if (w === "|") { // pausa
        // «senza | mozzarella»: una pausa subito dopo «senza» o «con» non cambia il senso di quello che segue
        if (!(S.modo && !S.modoUsato && S.modo !== "allergia")) { S.modo = null; S.extra = ""; }
        S.dopoE = false; S.attaccato = false; S.tutte = false; S.gruppo = null; S.scambio = false;
        // «venti | di | dimmi tutto | fra quando | volevo patate» (cassa, 29/12/2026): un numero detto tre pause fa non è la quantità di quello che arriva adesso
        if (S.qta != null && S.qtaDa != null && tok.slice(S.qtaDa, i).filter(function (x) { return x === "|"; }).length >= 2) { S.qta = null; S.qtaDa = null; }
        if (S.qta >= 5 && !S.cat && S.qtaDa === daPezzo(i - 1) && S.qtaDa === i - 1 && tok[i + 1] === "per") { S.qta = null; S.qtaDa = null; }
        lasciaInAttesa();
        guardaRipetizioni(false);
        S.seg++; if (S.catDa != null) S.catPos = S.catDa; S.catDa = null;
        i++;
        // «una margherita con aglio e cipolla, tirata | aglio, cipolla | tirata»: la ragazza ripete solo gli ingredienti. Ci sono già tutti: non è un'altra pizza (telefonata vera del 29/12/2026)
        if (!opz.grezzo) { var eco8 = ecoIngredienti(i); if (eco8) { S.eventi[i] = true; i = eco8; } }
        continue;
      }
      // «ricapitolo…», «ripeto…»: quello che segue è il riepilogo dell'ordine già preso. Le righe che ci sono già non si scrivono
      // un'altra volta; se nel riepilogo c'è una cosa che in comanda non c'è, si aggiunge con la domanda.
      if ((w === "ricapitolo" || w === "ricapitolando" || w === "ricapitoliamo" || w === "ripeto" || w === "riepilogo") && S.righe.length && !opz.grezzo) {
        S.eventi[i] = true; chiudiCategoria(); guardaRipetizioni(true); S.ripasso = null; if (S.cur) S.cur.aperto = false; S.qta = null; S.dettoRipeto = S.seg;
        fineRichiamo(); chiudiContesto(); i++; continue;
      }
      if (w === "[unk]") { senzaAVuoto(); S.attaccato = false; S.dopoE = false; i++; continue; }
      var ripensato = prezzoDetto() || ciRipensa();
      if (ripensato) { i += ripensato; if (S.correggo === S.seg && S.cur) S.cur.corretta = i; continue; }

      // «cotto o crudo?», «coca o fanta?»: tutta una frase con due cose senza numero e «o» in mezzo è una domanda, e la parola sola che segue è la risposta
      if ((i === 0 || tok[i - 1] === "|") && S.qta == null && !S.cat && !opz.grezzo) {
        var o1 = menuA(i), o2 = o1 && o1.v && tok[i + o1.len] === "o" ? menuA(i + o1.len + 1) : null, oFine = o2 && o2.v ? i + o1.len + 1 + o2.len : 0;
        if (oFine && (tok[oFine] === undefined || tok[oFine] === "|")) { S.scelta = { seg: S.seg, v: [o1.v, o2.v] }; S.eventi[i] = true; i = oFine; continue; }
        if (S.scelta && S.scelta.seg === S.seg - 1 && o1 && o1.v && (tok[i + o1.len] === undefined || tok[i + o1.len] === "|" || CONFERMA[tok[i + o1.len]] || tok[i + o1.len] === "grazie")) {
          var scelto = ingA(i);
          if (scelto && S.cur && S.cur.reparto !== "conto" && S.scelta.v[0].cat !== "bevanda") {
            if (!risolvi(scelto.c, bersaglio()).dentro) modifica("con", scelto.c, true);                       // se c'è già nella ricetta non cambia niente
            S.scelta = null; S.eventi[i] = true; i += o1.len; continue;
          }
        }
      }
      // «anche per me», «per me uguale», «la stessa anche per me»: un'altra come quella appena detta
      if ((i === 0 || tok[i - 1] === "|" || tok[i - 1] === "e") && S.righe.length && S.qta == null && !S.cat && !opz.grezzo) {
        var fr = i, parti = []; while (fr < tok.length && tok[fr] !== "|" && parti.length < 8) parti.push(tok[fr++]);
        if (tok[fr] === "|" || tok[fr] === undefined) {
          var tuttaFr = parti.join(" ").replace(/ (grazie|si|ok|va bene)$/, "");
          var senzaP = (" " + tuttaFr + " ").replace(/ (e|si|allora|poi|invece|una?|uno|un'|un) /g, " ").replace(/ (?:per |a )?(?:(?:il |la |i |le )?(?:mi[oae]|miei|mie) [a-z]+|me|lui|lei|loro|noi|io|(?:il|la|i|le) (?:bambin[oaie]|bimb[oaie]|ragazz[oaie]|figli[oae]?|marito|moglie|mamma|papa)) /, " @ ").trim();
          if (/^(@ (uguale|lo stesso|la stessa|la stessa cosa|stessa cosa|idem|pure|anche)|(anche|uguale|lo stesso|la stessa|la stessa cosa|stessa cosa|idem|pure)( anche)? @)$/.test(senzaP) || /^(si )?(anche (per|a) (me|lui|lei|noi|loro)|anche io|anch' io|idem)$/.test(tuttaFr) || /^(uguale|lo stesso|la stessa|stessa cosa|la stessa cosa)( anche)? (per|a) (me|lui|lei|loro)$/.test(tuttaFr) || /^(per|a) (me|lui|lei|loro) (uguale|lo stesso|la stessa|anche|la stessa cosa|idem)$/.test(tuttaFr)) {
            var ultimoSeg = S.righe[S.righe.length - 1].seg, copie = S.righe.filter(function (r) { return r.seg === ultimoSeg && r.cat !== "menu"; }).slice(/(^| )una( |$)/.test(tuttaFr) ? -1 : -3);
            copie.forEach(function (r) {
              var c = clona(r); c.qta = c.qta0 = 1; c.qtaDetta = c.qtaDetta0 = true; c.dubbio = ""; c.dubbi = ["un'altra uguale?"]; c.figlie = null; c.daUna = false; c.agg = c.altra = true; c.giudicata = c.tagliata = c.via = false; c.gemella = c.ecoTaglio = null;
              c.da = i; c.dopo = fr; c.seg = S.seg; S.nate.push(c); S.righe.push(c); S.cur = c;
            });
            S.natoA[i] = true; S.ultimaMod = null; S.resto = null; chiudiContesto(); if (S.cur) S.cur.aperto = false; i = fr; continue;
          }
          // «la gustosa cosa c'è? | gorgonzola noci e speck»: lei dice che cosa c'è dentro, nessuno ordina
          if (S.domandaSeg === S.seg - 1 && parti.length >= 2 && soloIngredienti(i, fr)) { S.eventi[i] = true; i = fr; continue; }
        }
      }
      if (S.domandaSeg === S.seg - 1 && S.qta == null && !S.cat && !S.righe.length && (i === 0 || tok[i - 1] === "|") && !opz.grezzo) {
        var fr2 = i; while (fr2 < tok.length && tok[fr2] !== "|") fr2++;
        if (fr2 - i >= 2 && soloIngredienti(i, fr2)) { S.eventi[i] = true; i = fr2; continue; }
      }
      // «la bufala è finita», «non ce l'abbiamo»: quella che ha chiesto non si può fare
      if ((w === "finita" || w === "finite" || w === "finito" || w === "finiti") && S.righe.length && !opz.grezzo) {
        var fin = null, z9; for (z9 = Math.max(0, i - 5); z9 < i && !fin; z9++) { var d9 = dettoA(z9); if (d9 && d9.righe.length) fin = d9.righe[0]; }
        dubbio(fin || S.cur, "\u00e8 finita?"); i++; continue;
      }
      if (w === "non" && (tok[i + 1] === "ce" || tok[i + 1] === "l'") && S.cur && !opz.grezzo) {
        var z8 = i + 1; while (tok[z8] === "ce" || tok[z8] === "l'") z8++;
        // «una siciliana e una zingara | la zingara non ce l'abbiamo»: è la zingara che manca, non la siciliana
        var diChe = tok.slice(daPezzo(i), i).filter(function (x) { return !DI_PASSAGGIO.test(x) && !ART[x] && !CONFERMA[x] && !/^(?:dispiace|purtroppo|guarda|guardi|scusa|no|quella|quello|questa|oggi|stasera|piu)$/.test(x); });
        if ((tok[z8] === "abbiamo" || tok[z8] === "ho") && diChe.length && !trova(diChe, 0).some(function (z) { return z.v && z.v.n === S.cur.n; })) { i = z8 + 1; continue; }
        if (tok[z8] === "abbiamo" || tok[z8] === "ho") { dubbio(S.cur, "\u00e8 finita?"); i = z8 + 1; continue; }
      }
      if (w === "domani" && !opz.grezzo && (tok[i - 1] === "per" || tok[i + 1] === "sera" || tok[i + 1] === "a")) avviso("Ha detto \u00abdomani\u00bb: controlla per che giorno \u00e8.");
      // «per sabato sera», «per il trentuno», «per capodanno», «dopodomani»: non è per stasera (30/12/2026). Il giorno di oggi non si segnala
      if (!opz.grezzo) { var g5 = { domenica: 0, lunedi: 1, martedi: 2, mercoledi: 3, giovedi: 4, venerdi: 5, sabato: 6 }[w], p5 = tok[i - 1] || "|";
        if ((g5 != null && g5 !== adesso.getDay() && /^(?:per|di|\||questo|questa|facciamo|il|la|e|prossimo|prossima|invece|ordine)$/.test(p5)) || w === "dopodomani" || (w === "capodanno" && p5 !== "buon"))
          avviso("Ha detto \u00ab" + (w.replace(/di$/, "d\u00ec")) + "\u00bb: controlla per che giorno \u00e8."); }

      // --- «due mezzi metri, uno margherita e uno diavola»: sono due mezzi metri diversi ---
      if (S.cur && S.cur.gusti && S.cur.aperto && !S.cat && S.qta == null && (w === "uno" || w === "un" || w === "una" || (w === "l'" && (tok[i + 1] === "altro" || tok[i + 1] === "altra"))) &&
          (S.cur.divisi || (S.cur.qta > 1 && !S.cur.gusti.length && tok[i - 1] !== "e" && tok[i - 1] !== "ed"))) {
        var im = i + (w === "l'" ? 2 : 1);
        while (tok[im] === "tutto" || tok[im] === "tutta" || tok[im] === "con" || tok[im] === "di" || tok[im] === "alla" || tok[im] === "meta") im++;
        if (pizzaA(im)) {
          if (S.cur.divisi) {
            var restaM = S.cur.divisi - 1; S.cur.divisi = 0; S.qta = 1; S.qtaDa = i;
            nuovaRiga({ n: "1/2 METRO", cat: "mezzometro", reparto: "pizzeria" }); S.cur.gusti = []; S.cur.aperto = true; S.cur.divisi = restaM; S.cur.agg = true;
          } else { S.cur.divisi = S.cur.qta - 1; S.cur.qta = S.cur.qta0 = 1; }
          S.nuovoGusto = true; S.modo = null; S.extra = ""; S.dopoE = false; S.attaccato = false; i = tok[im - 1] === "meta" ? im - 1 : im; continue;
        }
      }
      if (S.domandaSeg === S.seg && (w === "allora" || w === "vorrei" || w === "prendo" || w === "facciamo" || w === "quindi" || w === "mi")) S.domandaSeg = null;
      // «posso pagare col bancomat», «con la carta»: non è un'aggiunta
      if (w === "con" || w === "col" || w === "in") {
        var pg = i + 1; if (tok[pg] === "il" || tok[pg] === "la") pg++;
        if (PAGA[tok[pg]]) { i = pg + 1; continue; }
      }
      // --- domande: «cosa c'è nella gustosa?» non è un ordine ---
      if (!opz.grezzo || S.righe.length) {
        var qd = domandaA(i) || ((tok[i - 1] === "|" || i === 0) ? rispostaA(i) : 0);
        if (qd) { chiudiCategoria(); S.qta = null; S.dopoE = false; S.attaccato = false; if (S.cur) S.cur.aperto = false; i += qd; continue; }
        // «ok, prendo quella», «mi fai quella», «la prendo»: quella di cui ha appena chiesto
        if (S.chiesta && S.seg - S.chiestaSeg <= 4 && (((w === "quella" || w === "quello") && !eProdottoA(i + 1) && !ingA(i + 1) && tok[i + 1] !== "li" && tok[i + 1] !== "di") || (w === "la" && (tok[i + 1] === "prendo" || tok[i + 1] === "prendiamo")) ||
            ((w === "quelle" || w === "quelli") && tok[i - 1] === "di" && S.qta != null))) {
          rigaDaVoce(S.chiesta); S.chiesta = null; i += w === "la" ? 2 : 1; continue;
        }
        // «ne prendo due», «me ne fai una»: di quella di cui ha appena chiesto
        if (S.chiesta && w === "ne" && S.seg - S.chiestaSeg <= 4 && VUOLE[tok[i + 1]] && NUM[tok[i + 2]] != null && NUM[tok[i + 2]] <= 20 && !prodottoLi(tok, i + 3)) {
          S.qta = NUM[tok[i + 2]]; S.qtaDa = i + 2; rigaDaVoce(S.chiesta); S.chiesta = null; i += 3; continue;
        }
      }
      // --- dentro un mezzo metro aperto: «un terzo», «diviso in tre», «tre gusti» ---
      if (S.cur && S.cur.gusti && S.cur.aperto && !S.cat && S.qta == null) {
        var fr = frazione(i);
        if (fr) { S.cur.frazioni = true; S.nuovoGusto = true; S.modo = null; S.extra = ""; S.dopoE = false; S.attaccato = false; i += fr; continue; }
      }

      // --- allergie: sempre un avviso, non si perde mai ---
      if (ALLERGIA[w]) {
        if (S.allergie.indexOf(w) < 0) S.allergie.push(w);
        if ((w === "glutine" || w === "lattosio") && S.modo === "senza" && S.cur && S.domandaSeg !== S.seg) aggiungiMod("", "SENZA " + w.toUpperCase() + " (!)");
        S.modo = (w === "glutine" || w === "lattosio") ? null : "allergia"; S.qta = null; i++; continue;
      }

      // --- comandi a voce: cancella l'ultima, togli la diavola, togli la cipolla ---
      if (w === "cancella" || w === "elimina" || TOGLI[w]) {
        S.eventi[i] = true;
        var j = i + 1;
        while (COLLA[tok[j]]) j++;
        if (tok[j] === "ultima" || tok[j] === "ultimo") {
          j++; if (tok[j] === "riga") j++;
          if (S.righe.length) { rigaTolta(S.righe.pop()); S.cur = S.righe.length ? S.righe[S.righe.length - 1] : null; }
          fineRichiamo(); chiudiContesto(); i = j; continue;
        }
        cands = trova(tok, j);
        var ingTolto = TOGLI[w] && S.cur ? scegli(cands, function (x) { return x.ing; }) : null;
        var nomeTolto = ingTolto && !ingTolto.v.soloIng ? ingTolto.v.n : ""; // la pizza che si chiama come l'ingrediente
        // «togli la cipolla» dopo un prodotto che la cipolla ce l'ha: è una tolta, non una riga da cancellare
        // (ma «una salsiccia… togli la salsiccia» cancella la pizza salsiccia)
        if (ingTolto && !(nomeTolto && S.cur.n === nomeTolto && S.cur.cat === "pizza") && risolvi(ingTolto, bersaglio()).dentro) { apriModo("senza"); i = j; continue; }
        var tolta = false;
        for (k = 0; k < cands.length && !tolta; k++) {
          if (!cands[k].v) continue;
          var nomeV = cands[k].v.soloIng ? (cands[k].v.pizza || "") : cands[k].v.n;
          for (var q = S.righe.length - 1; q >= 0; q--) {
            if (S.righe[q].n === nomeV) { rigaTolta(S.righe.splice(q, 1)[0]); S.cur = S.righe.length ? S.righe[S.righe.length - 1] : null; tolta = true; i = j + cands[k].len; break; }
          }
        }
        if (tolta) { fineRichiamo(); chiudiContesto(); continue; }
        // «togli la cipolla» su una riga aperta vale «senza»
        if (ingTolto) { apriModo("senza"); i = j; continue; }
        i++; continue;
      }

      // --- la cassiera chiede l'ora o il nome ---
      if ((w === "che" || w === "quale") && (tok[i + 1] === "ora" || tok[i + 1] === "orario")) { categoriaRimasta(); S.oraChiesta = true; S.qta = null; chiudiContesto(); i += 2; continue; }
      if ((w === "tra" || w === "fra") && tok[i + 1] === "quanto") { categoriaRimasta(); S.oraChiesta = true; S.qta = null; chiudiContesto(); i += 2; continue; }
      if (w === "quando" && (tok[i + 1] === "passi" || tok[i + 1] === "passa" || tok[i + 1] === "vieni" || tok[i + 1] === "viene")) { categoriaRimasta(); S.oraChiesta = true; S.qta = null; chiudiContesto(); i += 2; continue; }
      // «un'acqua quattro stagioni», tutto attaccato: è «una quattro stagioni» con una sillaba di troppo (chi vuole l'acqua dice «un'acqua e una…»)
      if (w === "acqua" && (tok[i - 1] === "un'" || tok[i - 1] === "un" || tok[i - 1] === "una") && tok[i + 1] === "quattro" && (tok[i + 2] === "stagioni" || tok[i + 2] === "formaggi")) { i++; continue; }
      var finta = perCheOra(i);
      if (finta) { categoriaRimasta(); S.oraChiesta = true; S.qta = null; chiudiContesto(); if (S.cur) S.cur.aperto = false; i += finta; continue; }
      // «maria | maria chi? | maria rossi»: adesso c'è anche il cognome
      if (S.nome && S.nome.indexOf(" ") < 0 && NOMI[w] && nomeScritto(w) === S.nome && NOMI[tok[i + 1]] && nomeScritto(tok[i + 1]) !== S.nome && (tok[i + 2] === undefined || tok[i + 2] === "|" || tok[i + 2] === "si" || tok[i + 2] === "per")) {
        S.nome = nomeScritto(w) + " " + nomeScritto(tok[i + 1]); S.qta = null; chiudiContesto(); i += 2; continue;
      }
      if (!S.nome && S.righe.length && (S.ora || S.nomeChiesto) && (m = nomeDaSolo(tok, i, S.nomeChiesto))) { S.nome = m.nome; S.nomeDebole = true; S.segAltro[S.seg] = true; S.eventi[i] = true; S.qta = null; fineRichiamo(); fineMenu(); chiudiContesto(); if (S.cur) S.cur.aperto = false; i += m.len; continue; }
      if (S.nomeChiesto && (!S.nome || S.nomeDebole) && NOMI[w]) { S.nomeDebole = false;
        var pn = [nomeScritto(w)];
        if (NOMI[tok[i + 1]]) pn.push(nomeScritto(tok[i + 1]));
        S.nome = pn.join(" "); S.qta = null; chiudiContesto();
        i += pn.length; continue;
      }

      // --- ora di ritiro ---
      m = tok[i - 1] === "cui" ? null : leggiOra(tok, i, adesso, S.oraChiesta && !S.ora && !eProdottoA(i + 1) && tok[i + 1] !== "pizze" && tok[i + 1] !== "pizza", S.ora && !S.oraChiesta, S.prezzoSeg != null && S.seg - S.prezzoSeg <= 2 && !S.oraChiesta);
      if (m) {
        chiudiCategoria();
        S.eventi[i] = true;
        // «sette e mezza | allora alle sette | ciao»: chi ripete ha perso i minuti, non ha cambiato l'ora. Resta quella intera, e l'altra si fa vedere
        var o7 = S.oraDetta, pezzo7 = " " + tok.slice(daPezzo(i), i).join(" ") + " ";
        if (!m.persa && S.ora && o7 && o7.minuti && !m.minuti && m.ora && m.h === o7.h && m.ora !== S.ora && !PROPONE.test(pezzo7)) S.oraAltra = m.ora;
        else if (!m.persa) { S.ora = m.ora; S.oraTesto = m.testo; S.oraDetta = m; S.oraAltra = null; }
        S.segAltro[S.seg] = true;
        S.qta = null; S.oraChiesta = !!m.persa; fineRichiamo(); fineMenu(); chiudiContesto(); if (S.oraDa == null) S.oraDa = i; S.oraFine = i + m.len;
        if (S.cur) S.cur.aperto = false;
        i += m.len; continue;
      }
      // --- nome ---
      m = leggiNome(tok, i, S.nomeChiesto && (!S.nome || S.nomeDebole));
      if (m) {
        chiudiCategoria();
        S.eventi[i] = true;
        S.segAltro[S.seg] = true;
        if (m.nome) { S.nome = m.nome; S.nomeDebole = false; } else S.nomeChiesto = true;
        S.dopoNome = m.nome ? i + m.len : null;
        S.qta = null; fineRichiamo(); fineMenu(); chiudiContesto();
        if (S.cur) S.cur.aperto = false;
        i += m.len; continue;
      }

      // --- parole che cambiano il senso di quello che segue ---
      // «un po' di cipolla», «un po' più cotta»: «un po'» non è una quantità
      if ((w === "un" || w === "uno") && (tok[i + 1] === "po'" || tok[i + 1] === "pochino" ||
          ((tok[i + 1] === "filo" || tok[i + 1] === "pizzico" || tok[i + 1] === "goccio" || tok[i + 1] === "poco") && (tok[i + 2] === "di" || tok[i + 2] === "d'")))) {
        i += 2;
        if (tok[i] === "di" || tok[i] === "d'") i++;
        if (!S.modo && S.cur && ingA(i)) apriModo("con", "", true);
        continue;
      }
      // dove va l'ingrediente appena detto: «a parte», «fuori cottura», «a crudo», «in cottura»
      var dv = leggiDove(tok, i);
      if (!dv && w === "parte" && S.ultimaMod && S.ultimaMod.fine === i) dv = { len: 1, n: "A PARTE" }; // «la rucola parte»: l'orecchio ha perso la «a»
      if (dv) {
        var um = S.ultimaMod;
        if (um && (dv.n === "A PARTE" || (um.fine && i - um.fine <= 1))) {
          var kk = um.dove.mod.indexOf(um.testo);
          if (kk >= 0 && um.segno !== MENO && !RIGA_DOVE.test(um.testo)) {
            var conDove = um.testo + " " + dv.n;
            // «con la rucola a parte» su una pizza che la rucola ce l'ha già: non è un'aggiunta in più
            if (um.dentro && um.testo === "+ " + um.nome) { conDove = um.nome + " " + dv.n; viaDubbio(um.riga, um.nome + ":"); }
            um.dove.mod[kk] = conDove; um.testo = conDove;
          }
          i += dv.len; continue;
        }
        if (dv.n === "A PARTE") {
          if (S.cur && !/^(?:pizza|calzone|mezzometro|burger|panino|piadina|insalatona|bevanda|fritto|menu)$/.test(S.cur.cat) && S.cur.note.indexOf("A PARTE") < 0) S.cur.note.push("A PARTE");      // («…e una diavola a parte»: vuol dire «in più», non è una nota per la cucina)
          i += dv.len; continue;
        }
      }
      if (w === "senza") {
        if (tok[i + 1] === "menu") { i += 2; continue; } // «senza menù»: a menù ci va lo stesso (regola di Dorjan), ma non è un menù chiesto
        if ((tok[i + 1] === "niente" || tok[i + 1] === "nulla") && S.cur && !ingA(i + 2)) {
          var bn = bersaglio();
          if (bn.mod.indexOf("SENZA NIENTE") < 0) bn.mod.push("SENZA NIENTE");
          dubbio(rigaDi(bn), "senza niente: che cosa resta?");
          S.attaccato = true; i += 2; continue;
        }
        apriModo("senza"); i++; continue;
      }
      if ((w === "con" || w === "col" || w === "coi" || w === "piu" || w === "aggiunta" || w === "extra") && !cotturaA(i)) {
        // «con una coca»: è un altro prodotto, non un'aggiunta (lo decide la quantità che segue)
        apriModo("con", "", w !== "con" && w !== "col" && w !== "coi"); i++; continue;
      }
      if (DOPPIO[w] && !trova(tok, i).length) {
        if (dopoIngrediente() && !ingA(i + 1)) { rifaiUltima("doppia"); i++; continue; } // «mozzarella doppia»
        apriModo("con", "doppia", true); i++; continue;
      }
      if ((TANTO[w] || POCO[w]) && (!cotturaA(i) || pocoProsciutto())) {
        var quanta = TANTO[w] ? "tanta" : "poca";
        if (dopoIngrediente() && !ingA(i + 1)) { rifaiUltima(quanta); i++; continue; } // «cipolla poca», «mozzarella abbondante»
        apriModo("nota", quanta, true); i++; continue;
      }
      // «senza troppa cipolla», «non troppa mozzarella»
      if (TROPPO[w] && S.modo === "senza" && !S.modoUsato) { S.modo = "nota"; S.extra = "poca"; S.forte = true; i++; continue; }
      // «anzi», «no scusa»: se subito prima c'era una modifica e adesso ne arriva un'altra, è quella di prima che viene sostituita
      if (w === "anzi") { S.anzi = S.attaccato || (appenaDetta(i) && !!prossimoProdotto(i + (w === "no" ? 2 : 1))); S.anziMod = modificaAppenaDetta(); chiudiContesto(); i++; continue; }
      if (w === "no" && (tok[i + 1] === "scusa" || tok[i + 1] === "scusi" || tok[i + 1] === "aspetta" || tok[i + 1] === "aspetti")) { S.anzi = S.attaccato || (appenaDetta(i) && !!prossimoProdotto(i + (w === "no" ? 2 : 1))); S.anziMod = modificaAppenaDetta(); chiudiContesto(); i += 2; continue; }
      if (w === "no" && (tok[i + 1] === "senza" || tok[i + 1] === "con") && modificaAppenaDetta()) { S.anziMod = modificaAppenaDetta(); chiudiContesto(); i++; continue; }
      // «no cipolla», «niente cipolla»
      if ((w === "no" || w === "niente") && S.cur && tok[i + 1] !== "altro" && ingA(i + 1)) { apriModo("senza"); i++; continue; }
      // «non voglio la cipolla», «non mi metti la cipolla», «non troppa cipolla»
      if (w === "non" && !cotturaA(i)) {
        var jn = i + 1, pocaN = false;
        while (jn < tok.length && DOPO_NON[tok[jn]] && jn - i <= 5) { if (TROPPO[tok[jn]] || TANTO[tok[jn]]) pocaN = true; jn++; }
        if (S.cur && ingA(jn)) { if (pocaN) apriModo("nota", "poca", true); else apriModo("senza"); i = jn; continue; }
        i++; continue;
      }
      // «senza cotto ma salamino»: dopo una tolta, «ma» + ingrediente è un'aggiunta
      if (w === "ma" || w === "pero" || (w === "marco" && S.modo === "senza" && S.modoUsato && S.ultimaMod && S.ultimaMod.fine === i && ingA(i + 1))) {
        var umm = S.ultimaMod;
        if (umm && umm.nuda && umm.dentro && umm.fine === i && umm.testo === "+ " + umm.nome && (tok[i + 1] === "con" || tok[i + 1] === "col" || ingA(i + 1))) {
          var km = umm.dove.mod.indexOf(umm.testo);
          if (km >= 0) {
            umm.dove.mod[km] = MENO + " " + umm.nome; umm.testo = umm.dove.mod[km]; umm.segno = MENO;
            viaDubbio(umm.riga, umm.nome + ":"); dubbio(umm.riga, umm.nome + ": da togliere?");
            S.modo = "senza"; S.modoUsato = true;
          }
        }
        if (S.modo === "senza" && S.modoUsato && ingA(i + 1)) apriModo("con");
        S.dopoE = false; i++; continue;
      }
      // «al posto del cotto il salamino», «il salamino al posto del cotto», «invece dei funghi le olive»
      var ap = S.cur ? alPostoA(i) : 0;
      if (ap && ingA(i + ap) && S.ultimaVoce && S.ultimaVoce.riga === S.cur && S.ultimaVoce.fine === i && S.cur.ing && S.cur.cat === "pizza" &&
          S.cur.qta === 1 && !S.cur.mod.length && !S.cur.note.length && S.righe.length >= 2) {
        var rigaPrima = S.righe[S.righe.length - 2], tolto = ingA(i + ap).c;
        var bPrima = rigaPrima.gusti && rigaPrima.gusti.length ? rigaPrima.gusti[rigaPrima.gusti.length - 1] : rigaPrima;
        // vale se quello che si toglie c'è nel prodotto di prima («una salsiccia al posto di…» non è un modo di ordinare una pizza)
        if (rigaPrima.reparto !== "conto" && risolvi(tolto, bPrima).dentro) {
          var candAggiunta = S.ultimaVoce.c;
          S.righe.pop(); S.cur = rigaPrima; S.fuoco = null; S.ultimaVoce = null; S.qta = null;
          modifica("con", candAggiunta, true);
          if (S.ultimaMod) S.ultimaMod.fine = i; // «…salsiccia al posto dei funghi»: l'aggiunta è appena stata detta
        }
      }
      // «al posto dei…» e poi niente che si capisca
      if (ap && !ingA(i + ap) && (tok[i + ap] === undefined || tok[i + ap] === "|" || tok[i + ap] === "[unk]" || tok[i + ap] === "con")) {
        dubbio(S.cur, "al posto di che cosa?"); i += ap; continue;
      }
      if (ap && ingA(i + ap)) {
        var um2 = S.ultimaMod, appenaAggiunto = um2 && um2.segno === "+" && um2.fine && i - um2.fine <= 2;
        apriModo("senza"); S.scambio = !appenaAggiunto; S.chiudiDopo = !!appenaAggiunto;
        i += ap; continue;
      }
      if ((w === "cambia" || w === "sostituisci") && S.cur && ingA(i + 1)) { apriModo("senza"); S.scambio = true; i++; continue; }
      // «senza il cotto e al suo posto il salamino»
      if (w === "al" && ((tok[i + 1] === "suo" && tok[i + 2] === "posto") || (tok[i + 1] === "posto" && tok[i + 2] === "suo")) && S.modo === "senza" && S.modoUsato) {
        apriModo("con"); i += 3; continue;
      }
      // «mettici la bufala», «ci metti il cheddar», «aggiungi i funghi»: un'aggiunta, se dopo c'è un ingrediente senza numero
      if (METTI[w] && S.cur) {
        var jm = i + 1;
        while (tok[jm] === "anche" || tok[jm] === "pure" || tok[jm] === "sopra" || tok[jm] === "dentro" || tok[jm] === "su" || tok[jm] === "e" || COLLA[tok[jm]]) jm++;
        if (NOMI[tok[jm]] && ingA(jm + 1)) jm++; // «mettici angela bufala»: «anche la» sentito come un nome
        var im = ingA(jm), sopraQuello = w === "mettici" || w === "metterci" || w.indexOf("aggiung") === 0 || tok[i - 1] === "ci"; // «mettici», «ci metti», «aggiungi»: su quello di prima
        if (im && (sopraQuello || S.attaccato || S.riferita || S.modo || im.c.v.soloIng || tok[jm - 1] !== tok[i])) { apriModo("con", "", w.indexOf("aggiung") === 0); i = jm; continue; }
      }
      // «solo carne», «solo pomodoro e mozzarella»
      if (SOLO[w] && S.cur) {
        var js = i + 1;
        // «solo con…», «solo pane e carne»: il pane c'è sempre
        while (tok[js] === "con" || tok[js] === "col" || tok[js] === "il" || tok[js] === "pane" || (tok[js] === "e" && tok[js - 1] === "pane")) js++;
        var is = ingA(js), bs = bersaglio();
        if (is && ricettaDi(bs) && risolvi(is.c, bs).dentro) { apriModo("solo"); S.soloFatto = false; i = js; continue; }
        // la ricetta non si sa («un hamburger solo carne e formaggio»): si scrive com'è detto
        if (is && !ricettaDi(bs) && (S.attaccato || S.riferita) && (bs.cat === "burger" || bs.cat === "panino" || bs.cat === "piadina" || bs.cat === "pizza" || bs.cat === "calzone")) {
          apriModo("solo"); S.soloFatto = false; i = js; continue;
        }
      }
      // «un calzone | farcito», «due calzoni, uno normale e uno farcito»
      if ((w === "farcito" || w === "farciti") && !S.cat) {
        var calz = S.cur && S.cur.n === "CALZONE" ? S.cur : S.righe.filter(function (r) { return r.n === "CALZONE"; }).pop();
        if (calz) { if (S.qta != null && calz.qta > S.qta) { calz.qta -= S.qta; nuovaRiga({ n: "CALZONE FARCITO", cat: "calzone", reparto: calz.reparto }); } else { calz.n = "CALZONE FARCITO"; S.qta = null; } i++; continue; }
      }
      // «un chicken burger, solo il panino»: niente menù
      if (/^pizzaestranea\d/.test(w)) { chiudiCategoria(); lasciaModo(); nuovaRiga({ n: "PIZZA", cat: "pizza", reparto: "pizzeria", ing: true, dubbio: "\u00ab" + (fuoriB[+w.slice(13)] || "?") + "\u00bb non \u00e8 nel men\u00f9: quale pizza?" }); i++; continue; }
      if (w === "solo" && S.cur && S.cur.cat === "burger") { var sp = tok[i + 1] === "il" ? i + 2 : i + 1; if (tok[sp] === "panino" || tok[sp] === "burger" || tok[sp] === "hamburger") { S.cur.soloPanino = true; i = sp + 1; continue; } }
      // «con meno mozzarella»
      if (w === "meno" && S.cur && !cotturaA(i) && UNO[tok[i + 1]] && ingA(i + 2) && ingA(i + 2).c.v.soloIng) { apriModo("nota", "poca", true); i += 2; continue; } // «meno un mozzarella»
      if (w === "meno" && S.cur && !cotturaA(i) && ingA(i + 1)) {
        // «capricciosa meno i funghi» li toglie; «con meno funghi» ne vuole pochi
        if (ingA(i + 1).articolo && tok[i - 1] !== "con") apriModo("senza"); else apriModo("nota", "poca", true);
        i++; continue;
      }
      if ((w === "tranne" || w === "eccetto") && S.cur && ingA(i + 1)) { apriModo("senza"); i++; continue; }
      // «tutte ben cotte», «tutte e due senza cipolla», «entrambi senza salsa»
      if (w === "tutte" || w === "tutti" || w === "entrambe" || w === "entrambi") {
        var jt = i + 1, quanteT = (w === "entrambe" || w === "entrambi") ? 2 : null;
        if (tok[jt] === "e" && NUM[tok[jt + 1]] >= 2) { quanteT = NUM[tok[jt + 1]]; jt += 2; }
        else if (tok[jt] === "e" && NUM[tok[jt + 1]] == null && NUM[tok[jt + 2]] >= 2 && NUM[tok[jt + 2]] <= 6 && modificaA(jt + 3, true)) { quanteT = NUM[tok[jt + 2]]; jt += 3; } // «tutte e re due»
        else if (NUM[tok[jt]] >= 2 && NUM[tok[jt]] <= 6 && modificaA(jt + 1, true)) { quanteT = NUM[tok[jt]]; jt += 1; } // «tutte due ben cotte»
        // «con patatine tutti e tre»: le patatine sono tre
        if (S.cur && S.cur.cat === "fritto" && !S.cur.qtaDetta && !modificaA(jt, true) && S.righe.length > 1) {
          var tantiB = quanteT || S.righe.reduce(function (t9, r9) { return t9 + (r9.cat === "burger" || r9.cat === "panino" ? r9.qta : 0); }, 0);
          if (tantiB > 1) { S.cur.qta = S.cur.qta0 = tantiB; S.cur.qtaDetta = true; i = jt; continue; }
        }
        S.gruppo = gruppoDi(w, quanteT); S.tutte = true;
        i = jt; continue;
      }
      // «l'altra senza cipolla», «l'altro normale»: quella rimasta dopo «una senza…»
      if ((w === "altra" || w === "altro" || w === "altre" || w === "altri") && (tok[i - 1] === "l'" || tok[i - 1] === "le" || tok[i - 1] === "gli") &&
          S.resto && S.resto.qta > 0 && S.righe.indexOf(S.resto) >= 0) {
        if (S.cur) S.cur.aperto = false;
        fineRichiamo(); S.cur = S.resto; S.resto = null; S.ultimaMod = null; chiudiContesto(); S.attaccato = true;
        i++; continue;
      }
      // «il primo senza cipolla, il secondo senza salsa»: come «uno senza… l'altro senza…»
      if ((w === "primo" || w === "prima" || w === "secondo" || w === "seconda") && S.cur && !S.cat && S.qta == null &&
          (tok[i - 1] === "il" || tok[i - 1] === "la" || tok[i - 1] === "al" || tok[i - 1] === "alla" || tok[i - 1] === "nel" || tok[i - 1] === "nella") &&
          modificaA(i + 1, true) && dividi(1)) { i++; continue; }
      // «dodi burger media»: la cottura media, detta con una parola sola
      if ((w === "media" || w === "medio") && S.cur && (S.attaccato || S.riferita)) {
        var rbm = S.cur.cat === "menu" ? (S.cur.per || ultimoBurger()) : S.cur;
        if (rbm && rbm.cat === "burger") {
          // «tutti cottura media», coi menù in mezzo: vale per tutti i burger
          var tutti5 = S.tutte ? S.righe.filter(function (r) { return r.cat === "burger"; }) : [rbm]; (tutti5.length ? tutti5 : [rbm]).forEach(function (r) { mettiCottura(r, { n: "COTTURA MEDIA", solo: "burger" }); }); i += tok[i + 1] === "cottura" ? 2 : 1; continue; }
      }
      if (w === "meta" || w === "mezza") {
        if (S.cur && S.cur.gusti && S.cur.aperto) S.nuovoGusto = true;
        else if (S.cur && (S.cur.cat === "pizza" || S.cur.cat === "calzone") && (modificaA(i + 1, true) || (tok[i - 1] === "con" && ingA(i + 1)))) { dubbio(S.cur, "detto «metà»: solo su mezza pizza?"); i++; continue; }
        else { nonCapito(w); if (w === "meta") S.metaPerse.push(i); }
        S.modo = null; S.dopoE = false; S.attaccato = false;
        i++; continue;
      }

      // «ben» e poi una parola che non è «cotta»: l'orecchio ha sbagliato la seconda («ben tè», «ben otto»). Si scrive ben cotta, con la domanda.
      if (w === "ben" && !cotturaA(i) && S.cur && S.cur.reparto !== "conto") {
        (S.gruppo && S.gruppo.length ? S.gruppo : [S.cur]).forEach(function (r) { mettiCottura(r, { n: "BEN COTTA", burger: "BEN COTTO" }); dubbio(r, "ben cotta?"); });
        i += (tok[i + 1] === "te" || tok[i + 1] === "the" || tok[i + 1] === "otto" || tok[i + 1] === "tre" || tok[i + 1] === "con") ? 2 : 1;
        S.attaccato = true; continue;
      }
      // «cotta» da sola: l'orecchio ha perso «ben» o «poco». Quasi sempre è «ben cotta», ma va chiesto.
      if ((w === "cotta" || w === "cotte") && S.cur && S.cur.reparto === "pizzeria" && (S.attaccato || S.riferita) && !(S.modo === "senza" && !S.modoUsato)) {
        if (S.cur.note.indexOf("BEN COTTA") < 0 && S.cur.note.indexOf("POCO COTTA") < 0) { S.cur.note.push("BEN COTTA"); S.cur.dubbio = S.cur.dubbio || "ben cotta o poco cotta?"; }
        S.modo = null; i++; continue;
      }

      // --- categorie ---
      if ((w === "mezzo" && tok[i + 1] === "metro" || w === "mezzi" && tok[i + 1] === "metri") && /^quant[oaie]$/.test(tok[i - 1] || "") && !opz.grezzo) { S.qta = null; i += 2; continue; }      // «quanti mezzi metri per sei persone?»
      if (w === "mezzo" && tok[i + 1] === "metro" || w === "mezzi" && tok[i + 1] === "metri") {
        chiudiCategoria();
        var pg9 = S.cur && S.cur.cat === "pizza" && !S.cur.qtaDetta && !S.cur.mod.length && !S.cur.note.length && S.cur.seg === S.seg && S.cur.dopo === (S.qtaDa != null ? S.qtaDa : i) && tok[S.cur.dopo - 1] !== "e" && !opz.grezzo ? S.cur : null;
        var mmr = nuovaRiga({ n: "1/2 METRO", cat: "mezzometro", reparto: "pizzeria" });
        mmr.gusti = []; mmr.aperto = true;
        if (pg9) { mmr.gusti.push({ n: pg9.n, mod: [], ing: pg9.ing }); S.righe.splice(S.righe.indexOf(pg9), 1); pg9.via = true; dubbio(mmr, "gusto " + pg9.n + ": giusto?"); }      // «speck, due mezzi metri»
        i += 2; continue;
      }
      // «un metro margherita e diavola»: l'orecchio ha perso «mezzo», oppure lo vuole intero. Lo chiede la ragazza
      if (w === "metro" && S.qta != null && (UNO[tok[i - 1]] || NUM[tok[i - 1]] != null)) {
        chiudiCategoria();
        var mmi = nuovaRiga({ n: "1/2 METRO", cat: "mezzometro", reparto: "pizzeria", dubbio: "mezzo metro o metro intero?" });
        mmi.gusti = []; mmi.aperto = true;
        i++; continue;
      }
      if (w === "pizza" || w === "pizze" || w === "pizzette") { chiudiCategoria(); S.cat = "pizza"; S.catDa = i; S.pizzaSola = (w === "pizza"); S.modo = null; i++; continue; }
      if (w === "piadina" || w === "piadine" || w === "piada" || w === "piade") { chiudiCategoria(); S.cat = "piadina"; S.catDa = i; S.catArticolo = !!RICHIAMA[tok[i - 1]]; lasciaModo(); i++; continue; }
      if (w === "panino" || w === "panini") { chiudiCategoria(); S.cat = "panino"; S.catDa = i; S.catArticolo = !!RICHIAMA[tok[i - 1]]; lasciaModo(); i++; continue; }
      if ((w === "insalatona" || w === "insalatone" || (w === "insalata" && !S.modo &&
          (S.qta != null || !S.cur || scegli(trova(tok, i + 1), function (x) { return x.cat === "insalatona"; }))))) { chiudiCategoria(); S.cat = "insalatona"; S.catDa = i; S.catArticolo = !!RICHIAMA[tok[i - 1]]; i++; continue; }
      if (w === "birra" || w === "birre") {
        cands = trova(tok, i);
        if (!cands.length) { chiudiCategoria(); S.cat = "birra"; S.catDa = i; S.modo = null; i++; continue; }
      }
      if ((w === "porzione" || w === "porzioni") && S.qta != null && !S.cat && S.cur && S.cur.cat === "fritto" && S.cur.seg !== S.seg && (tok[i + 1] === undefined || tok[i + 1] === "|" || tok[i + 1] === "per" || CONFERMA[tok[i + 1]] || tok[i + 1] === "grazie")) {
        if (!S.cur.qtaDetta) { S.cur.qta = S.cur.qta0 = S.qta; S.cur.qtaDetta = true; } else if (S.qta === 1 && S.cur.qta >= 5) S.cur.qta = S.cur.qta0 = 1; else if (S.qta > 1 && S.qta !== S.cur.qta) dubbio(S.cur, S.qta + " porzioni?");
        S.qta = null; i++; continue;
      }
      if (S.qta != null && (w === "porzione" || w === "porzioni") && !opz.grezzo) S.porzioni.push({ da: i, qta: S.qta, seg: S.seg });
      if (w === "porzione" || w === "porzioni" || w === "vaschetta") { chiudiCategoria(); S.cat = "fritto"; S.catDa = i; S.modo = null; i++; continue; }
      // «senza hamburger», «solo hamburger», «l'hamburger no», «l'hamburger ben cotto» detti di un burger: lì è la carne
      var eLaCarne = w === "hamburger" && (S.modo || (S.qta == null && S.cur && ultimoBurger() &&
        (tok[i - 1] === "l'" || tok[i - 1] === "dell'" || negatoA(i + 1) || cotturaA(i + 1))));
      if ((w === "hamburger" || w === "burger") && !eLaCarne) {
        cands = trova(tok, i);
        if (!scegli(cands, function (x) { return x.cat === "burger"; })) {
          chiudiCategoria();
          // «un dodi burger senza cipolla, burger, patatine»: «burger» da solo e senza numero è quello di prima (telefonata vera del 29/12/2026)
          var suo8 = S.qta == null && !opz.grezzo ? S.righe.filter(function (r) { return r.cat === "burger" && r.n !== "BURGER" && r.seg >= S.seg - 1; }).pop() : null;
          if (suo8) { S.eventi[i] = true; if (S.cur) S.cur.aperto = false; fineRichiamo(); S.cur = suo8; S.riferita = true; S.ultimaMod = null; chiudiContesto(); i++; continue; }
          nuovaRiga({ n: "BURGER", cat: "burger", reparto: "cucina", dubbio: "quale burger?" });
          i++; continue;
        }
      }
      if (w === "acqua" || w === "acque") {
        cands = trova(tok, i);
        // «naturale o frizzante, l'acqua?»: è quella di prima
        if (!cands.length && S.qta == null && (tok[i - 1] === "l'" || tok[i - 1] === "dell'") && S.righe.some(function (r) { return /^ACQUA/.test(r.n); })) { i++; continue; }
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

      // --- «naturale», «una frizzante», «al limone», «zero» dette da sole: dicono com'è la bibita di prima ---
      if (w === "normale" && tok[i + 1] === "o" && tok[i + 2] === "zero") { S.qta = null; i += 3; continue; }
      if ((w === "normale" || w === "normali") && S.qta != null && S.cur && S.cur.n === "COCA COLA" && S.cur.qta > S.qta) { S.cur.normali = S.qta; S.qta = null; i++; continue; }
      // «naturale o frizzante?» «una e una»
      if ((w === "una" || w === "uno") && tok[i + 1] === "e" && tok[i + 2] === w && S.cur && S.cur.qta === 2 && (S.cur.n === "ACQUA" || S.cur.n === "THE FREDDO") && !prodottoLi(tok, i + 3) && !TIPI[tok[i + 3]]) {
        var fam2 = S.cur.n; S.qta = 1; mettiTipo({ n: fam2 === "ACQUA" ? "ACQUA NATURALE" : "THE FREDDO LIMONE", fam: fam2, generica: S.cur, ultima: S.cur });
        S.cur.n = fam2 === "ACQUA" ? "ACQUA FRIZZANTE" : "THE FREDDO PESCA"; S.cur.dubbio = ""; i += 3; continue;
      }
      var tb = tipoBibita(i);
      if (tb && !S.modo) { mettiTipo(tb); i += tb.len; continue; }

      // --- voci del menu ---
      cands = trova(tok, i);
      c = null;
      if (cands.length) {
        // cottura e impasto
        var cot = null;
        for (k = 0; k < cands.length; k++) if (cands[k].cottura) { cot = cands[k]; break; }
        var primaVoce = scegli(cands, function () { return true; });
        if (cot && (!primaVoce || cot.len >= primaVoce.len)) {
          // «due baby e una margherita», «una pizza baby»: che pizza è non l'ha detto. Prima sparivano
          if (cot.cot.n === "BABY" && S.qta != null && (!S.cat || S.cat === "pizza") && !opz.grezzo) {
            S.cat = null; S.pizzaSola = false; nuovaRiga({ n: "PIZZA", cat: "pizza", reparto: "pizzeria", dubbio: "che pizza \u00e8?" }); mettiCottura(S.cur, cot.cot); S.attaccato = true; i += cot.len; continue;
          }
          var insiemeC = S.gruppo && S.gruppo.length ? S.gruppo : S.cur ? [S.cur] : [], cottaD = cot.tok.join(" ");
          // «un dodi burger con patatine e una coca | ben cotto»: la coca non si cuoce, è il burger
          if (!(S.gruppo && S.gruppo.length) && S.cur && (S.cur.cat === "bevanda" || S.cur.cat === "fritto")) {
            var daCuocere = S.righe.filter(function (r) { return r.reparto !== "conto" && r.cat !== "fritto" && r.cat !== "menu" && (/cott[oi]$|sangue|media/.test(cottaD) ? r.cat === "burger" || r.cat === "panino" : r.reparto === "pizzeria" || r.cat === "piadina"); });
            if (daCuocere.length) { var ultC = daCuocere[daCuocere.length - 1]; S.cur.aperto = false; S.cur = ultC; insiemeC = [ultC]; if (/(cotte|cotti|tagliate|tagliati|sottili)$/.test(cottaD)) insiemeC = daCuocere.filter(function (r) { return r.seg === ultC.seg; }); }
          }
          // «una margherita e una diavola | tagliate»: al plurale, dopo una pausa, vale per tutte quelle dette insieme
          else if (!(S.gruppo && S.gruppo.length) && S.cur && S.cur.qta === 1 && tok[i - 1] === "|" && S.cur.seg === S.seg - 1 && /(cotte|cotti|tagliate|tagliati|sottili)$/.test(cottaD)) insiemeC = S.righe.filter(function (r) { return r.seg === S.cur.seg && r.reparto === S.cur.reparto && r.cat !== "fritto"; });
          if (!(S.gruppo && S.gruppo.length) && S.cur && S.cur.qta === 1 && S.cur.dopo === i && /^(ben cotte|poco cotte|tagliate|tagliati|sottili)$/.test(cot.tok.join(" "))) {
            var precC = S.righe[S.righe.indexOf(S.cur) - 1]; if (precC && precC.seg === S.cur.seg && precC.reparto === S.cur.reparto && precC.dopo === S.cur.da - 1 && tok[S.cur.da - 1] === "e") insiemeC = [precC, S.cur];
          }
          insiemeC.forEach(function (r) { mettiCottura(r, cot.cot); }); if (S.cur) S.cur.corretta = i + cot.len;
          // «una marinara alta a posto così»: spesso è «altro?» «a posto così»
          var dopoAlta = tok[i + cot.len];
          if (S.cur && cot.cot.n === "ALTA" && (dopoAlta === "basta" || dopoAlta === "no" || (dopoAlta === "a" && tok[i + cot.len + 1] === "posto"))) dubbio(S.cur, "alta, o ha detto \u00abaltro\u00bb?");
          if (S.cur) S.attaccato = true;
          S.anzi = false; lasciaModo(); i += cot.len; continue;
        }

        // 1) dopo senza / con / doppia / poca / solo: un ingrediente
        if (S.modo) {
          c = scegli(cands, function (x) { return x.ing; });
          // («una margherita con zola e noci»: sono due ingredienti, anche se insieme fanno il nome di una pizza)
          var dueIng = S.modo === "con" && S.qta == null && !S.cat && S.cur && (S.cur.cat === "pizza" || S.cur.cat === "calzone") && !S.cur.gusti && cands[0].v && L.COMPOSTE.some(function (x9) { return x9[0] === cands[0].v.n; });
          if (c && cands[0].v && !cands[0].v.ing && cands[0].len > c.len && !dueIng) c = null; // «con patatine fritte»: vince il prodotto, che è più lungo
          // «una margherita con le patatine fritte»: sulla pizza sono un ingrediente, non un piatto a parte. Si chiede
          if (!c && S.modo === "con" && S.qta == null && S.cur && S.cur.cat === "pizza" && !S.cur.gusti && scegli(cands, function (x) { return x.n === "PATATE FRITTE"; }) && tok[i + cands[0].len] !== "a") {
            var pat9 = scegli(trova(["patatine"], 0), function (x) { return x.ing; });
            if (pat9 && !risolvi(pat9, bersaglio()).dentro) { modifica("con", pat9, true); dubbio(S.cur, "PATATINE: dentro o a parte?"); i += cands[0].len; continue; }
          }
          if (c && S.modo === "allergia") { if (S.allergie.indexOf(nomeAggiunta(c.v)) < 0) S.allergie.push(nomeAggiunta(c.v)); i += c.len; continue; }
          if (S.modo === "allergia") { S.modo = null; c = null; }
          if (c && S.modo === "con" && S.qta != null) c = null; // «con una coca cola»
          // «mezzo metro con salsiccia»: è il primo gusto, non un'aggiunta
          if (c && S.modo === "con" && !S.extra && S.cur && S.cur.gusti && S.cur.aperto && (!S.cur.gusti.length || S.nuovoGusto) && !c.v.soloIng) c = null;
          // «mezzo metro con poca mozzarella, salsiccia, capricciosa…»: la modifica vale per tutto il mezzo metro ed è già stata detta;
          // la pizza che arriva dopo, senza «e» né «con», è il primo gusto (un mezzo metro senza gusti non esiste)
          if (c && S.modoUsato && S.cur && S.cur.gusti && S.cur.aperto && !S.cur.gusti.length && !c.v.soloIng && c.v.cat === "pizza" &&
              tok[i - 1] !== "e" && tok[i - 1] !== "ed" && tok[i - 1] !== "con" && tok[i - 1] !== "col" && !PREP_DI[tok[i - 1]] && !COLLA[tok[i - 1]] &&
              !POCO[tok[i - 1]] && !TANTO[tok[i - 1]] && !DOPPIO[tok[i - 1]] && tok[i - 1] !== "senza" && tok[i - 1] !== "piu") { lasciaModo(); c = null; }
          // «una pizza con poca mozzarella», «un panino senza salsa»: la riga non c'è ancora
          if (c && S.cat) {
            if (S.cat === "pizza" && !c.v.soloIng && S.modo === "con" && !S.extra) c = null; // «pizza con wurstel»: è la pizza wurstel
            else { var tieni = [S.modo, S.extra, S.forte, S.modoUsato]; chiudiCategoria(true); S.modo = tieni[0]; S.extra = tieni[1]; S.forte = tieni[2]; S.modoUsato = tieni[3]; }
          }
          if (c) {
            v = c.v;
            if (S.modo === "con" && !S.extra && v.n === "PATATINE" && S.cur && patatineAParte(S.cur) && !righeDi(bersaglio(), "PATATINE").length) {
              // «dodi burger con patatine», «a menù con patatine»: le patate sono un fritto a parte
              var qb = S.cur.qta;
              S.qta = qb; nuovaRiga({ n: "PATATE FRITTE", cat: "fritto", reparto: "cucina" }); S.cur.qtaDetta = false;
              i += c.len; continue;
            }
            if (!S.cur) {
              // «senza cipolla un dodi burger»: la modifica è detta prima del prodotto. Si tiene da parte per la prima riga che arriva.
              S.inAttesa.push({ op: S.modo === "senza" ? "senza" : (S.extra || "con"), c: c, forte: S.forte, testo: tok.slice(i, i + c.len).join(" ") });
              S.modoUsato = true; i += c.len; continue;
            }
            // «con la carne ben cotta», «l'hamburger al sangue»: è la cottura del burger, la carne non si aggiunge
            var carne = risolvi(c, bersaglio()).n;
            if ((carne === "SVIZZERA" || carne === "COTOLETTA") && S.modo !== "senza" && cotturaA(i + c.len)) { i += c.len; continue; }
            // (se la parola è proprio un ingrediente della ricetta, «piadina dietologo senza verdure», è una tolta normale)
            var gruppo = S.modo === "senza" && !risolvi(c, bersaglio()).dentro ? GRUPPI[c.tok.join(" ")] : null;
            // «capricciosa senza carne»: su una pizza, una piadina o un panino la carne sono i salumi
            if (S.modo === "senza" && !gruppo && c.tok.join(" ") === "carne" && categoriaDi(bersaglio()) !== "burger" && !risolvi(c, bersaglio()).dentro) gruppo = GRUPPI.salumi;
            if (gruppo) {
              // «senza verdure», «senza salumi»: via tutti quelli che ci sono nella ricetta, e un (?) per controllare
              (S.gruppo && S.gruppo.length ? S.gruppo : [bersaglio()]).forEach(function (bg) {
                var rg = ricettaDi(bg), tolti = rg ? gruppo.filter(function (x) { return rg.indexOf(x) >= 0; }) : [];
                if (tolti.length) {
                  tolti.forEach(function (x) { togliRighe(bg, x); bg.mod.push(MENO + " " + x); });
                  dubbio(rigaDi(bg), "senza " + c.tok.join(" ") + ": tolte queste, giusto?");
                } else {
                  var tg = MENO + " " + (c.tok[0] === "salumi" || c.tok[0] === "affettati" ? "SALUMI" : "VERDURE");
                  if (bg.mod.indexOf(tg) < 0) bg.mod.push(tg);
                  dubbio(rigaDi(bg), tg.slice(2) + ": quali?");
                }
              });
              S.ultimaMod = null; S.attaccato = true; S.modoUsato = true; S.anzi = false;
            } else if (S.modo === "solo") soloIngrediente(c);
            else {
              modifica(S.modo === "senza" ? "senza" : (S.extra || "con"), c, S.forte || !!v.intera);
              // «con patatine» in una piadina o in un panino: dentro o a parte? Meglio chiedere
              if (S.modo === "con" && v.n === "PATATINE" && (S.cur.cat === "panino" || S.cur.cat === "piadina") && S.cur.mod.indexOf("+ PATATINE") >= 0) dubbio(S.cur, "PATATINE: dentro o a parte?");
            }
            // «al posto del cotto il salamino»: tolto il cotto, quello che segue è l'aggiunta
            if (S.modo === "senza" && S.scambio) { S.modo = "con"; S.forte = false; S.scambio = false; S.aspettaSostituto = i + c.len; S.modoUsato = false; }
            else if (S.modo === "senza" && S.chiudiDopo) { // «Y al posto di X»: finito
              S.modo = null; S.chiudiDopo = false;
              // «con la bufala al posto della mozzarella e il crudo»: l'elenco di quello che ci va sopra continua. «… e la crudo», con l'articolo della pizza, è un'altra
              var ap9 = i + c.len + 1, art9 = tok[ap9 - 1] === "e" && S.cur && S.cur.cat === "pizza" ? { il: "m", lo: "m", la: "f", i: "mp", gli: "mp", le: "fp" }[tok[ap9]] : null, seg9;
              if (tok[ap9 - 1] === "e" && S.cur && S.cur.cat === "pizza") {
                seg9 = scegli(trova(tok, ap9 + (art9 ? 1 : 0)), function (x) { return x.ing; });
                if (seg9 && (!art9 || L.genereDi(seg9.tok.join(" "), seg9.v.n) === art9)) { S.modo = "con"; S.extra = ""; S.modoUsato = true; }
              }
            }
            if (S.modo === "con") S.extra = "";
            S.dopoE = false;
            i += c.len; continue;
          }
          lasciaModo();
        }

        // 2) dopo una parola di categoria
        if (S.cat === "piadina") {
          c = scegli(cands, function (x) { return x.cat === "piadina"; });
          if (c) { if (!richiamoDopoCategoria(c)) rigaDaVoce(c.v); i += c.len; continue; }
          c = scegli(cands, function (x) { return x.ing; });
          if (c) { chiudiCategoria(); modifica("con", c, true); i += c.len; continue; }
          chiudiCategoria();
        } else if (S.cat === "insalatona") {
          c = scegli(cands, function (x) { return x.cat === "insalatona"; });
          if (c) { if (!richiamoDopoCategoria(c)) rigaDaVoce(c.v); i += c.len; continue; }
          chiudiCategoria();
        } else if (S.cat === "panino") {
          c = scegli(cands, function (x) { return x.cat === "panino"; }) || scegli(cands, function (x) { return x.cat === "burger"; });
          if (c) { if (!richiamoDopoCategoria(c)) rigaDaVoce(c.v); i += c.len; continue; }
          chiudiCategoria();
        } else if (S.cat === "birra") {
          c = scegli(cands, function (x) { return x.cat === "bevanda" && L.MENU_REGOLE.birre.indexOf(x.n) >= 0; });
          if (c) { rigaDaVoce(c.v); if (tok[i - 1] === "birre" && !S.cur.qtaDetta) { S.cur.dubbio = S.cur.dubbio || "quante?"; S.cur.quanteNonDette = true; } i += c.len; continue; }      // «e birre bud»: il numero si è perso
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
            else { nuovaRiga({ n: "PIZZA", cat: "pizza", reparto: "pizzeria", ing: true, dubbio: "che pizza è?" }); modifica("con", c, true); }
            i += c.len; continue;
          }
          S.cat = null; S.pizzaSola = false;
        }

        // Un ingrediente detto dopo il prodotto e seguito da «no», «non la voglio», «al posto di…», «a parte», «poca», «doppia»
        // è una modifica di quel prodotto, non un'altra pizza: «dodi burger la cipolla no», «magistrale rucola a parte».
        var ci = S.qta == null && S.cur && !S.cat ? scegli(cands, function (x) { return x.ing; }) : null;
        if (ci && !(cands[0].v && !cands[0].v.ing && cands[0].len > ci.len)) {
          var dopoI = i + ci.len, neg = negatoA(dopoI);
          if (neg) { modifica("senza", ci, false); i = dopoI + neg; continue; }
          // «le olive sì»: se erano state tolte tornano, se no è un'aggiunta
          if (tok[dopoI] === "si" && (ci.v.soloIng || risolvi(ci, bersaglio()).dentro || RICHIAMA[tok[i - 1]])) { modifica("con", ci, false); i = dopoI + 1; continue; }
          var doveDopo = leggiDove(tok, dopoI);
          var qualcosaDopo = doveDopo || ((DOPPIO[tok[dopoI]] || TANTO[tok[dopoI]] || POCO[tok[dopoI]]) && !ingA(dopoI + 1) && !cotturaA(dopoI));
          var inForno = doveDopo && doveDopo.n !== "A PARTE"; // «fuori cottura», «in cottura»: è per forza un ingrediente della pizza
          if (alPostoA(dopoI) || (qualcosaDopo && !ci.v.soloIng && (inForno || risolvi(ci, bersaglio()).dentro || S.cur.reparto !== "pizzeria"))) {
            modifica("con", ci, true); i = dopoI; continue;
          }
        }

        // 3) senza contesto: prima quello che si può ordinare da solo
        if (S.catPref) {
          c = scegli(cands, function (x) { return x.cat === S.catPref; });
          if (c) { rigaDaVoce(c.v); i += c.len; continue; }
        }
        c = scegli(cands, function (x) { return !x.soloDopo && !x.soloIng; });
        var soloIngr = !c ? scegli(cands, function (x) { return x.soloIng; }) : null;
        // «una boscaiolo», «boscaiolo» a inizio frase: è la pizza boscaiola sentita male; «un boscaiolo» resta non capito (potrebbe essere il panino)
        if (c && c.sentita && c.v.n === "BOSCAIOLA" && (tok[i - 1] === "un" || tok[i - 1] === "uno" || tok[i - 1] === "il")) c = null;
        // «cotta» per «cotto» vale solo dopo «senza» o «con» (lì è il prosciutto); da sola non è una pizza
        if (c && c.sentita && c.tok.join(" ") === "cotta") c = null;
        // «cipolla caramellata», «pancetta rosolata»: il nome più lungo è un ingrediente, non la pizza cipolla
        if (c && cands[0].v && cands[0].v.soloIng && cands[0].len > c.len) { soloIngr = cands[0]; c = null; }
        if (c) {
          v = c.v;
          // «la quattro stagioni bianca», «la diavola senza cipolla» dette dopo: è la voce già in comanda, non una in più
          // L'articolo spesso si perde o diventa «e», «per», «a» (soprattutto dopo una pausa): vale anche così, se la voce
          // è già in comanda, non ha una quantità davanti e dopo arriva una modifica.
          var prima1 = tok[i - 1];
          var conArticolo = !!RICHIAMA[prima1];
          var senzaArticolo = prima1 === undefined || prima1 === "|" || prima1 === "e" || prima1 === "per" || prima1 === "a" || prima1 === "o" ||
            (S.cur && S.attaccato && S.cur.n === (v.soloIng ? (v.pizza || v.n) : v.n));
          var dopoNo = tok[i + c.len] === "no" ? tok[i + c.len + 1] : null;
          // «la diavola no», «no la diavola no, una capricciosa»: dopo il «no» non arriva un ingrediente (quello sarebbe «senza…»)
          var nonLaVuole = tok[i + c.len] === "no" && !ingA(i + c.len + 1) && (dopoNo === undefined || dopoNo === "|" || NUM[dopoNo] != null || AGGIUNGE[dopoNo] ||
            RIEMPI[dopoNo] || dopoNo === "scusa" || dopoNo === "anzi" || dopoNo === "meglio" || dopoNo === "facciamo");
          if (S.qta == null && (conArticolo || senzaArticolo || (nonLaVuole && (prima1 === "no" || prima1 === "da"))) && (v.cat === "pizza" || v.cat === "calzone" || v.cat === "burger" || v.cat === "fritto")) {
            var rif = giaDetta(v);
            // mentre si elencano i gusti di un mezzo metro, un nome senza articolo è un gusto nuovo, non un richiamo
            var elencaGusti = S.cur && S.cur.gusti && S.cur.aperto && S.cur.gusti.length < 3;
            if (rif && !conArticolo && elencaGusti && !(rif.gusto && rif.riga === S.cur)) rif = null;
            // «la diavola no»: quella già ordinata non la vuole più
            if (rif && !rif.gusto && nonLaVuole && (conArticolo || prima1 === "no" || prima1 === "da" || prima1 === "|" || prima1 === undefined)) {
              S.eventi[conArticolo ? i - 1 : i] = true; rigaTolta(rif.riga);
              S.righe.splice(S.righe.indexOf(rif.riga), 1);
              S.cur = S.righe.length ? S.righe[S.righe.length - 1] : null;
              fineRichiamo(); chiudiContesto(); S.ultimaMod = null;
              i += c.len + 1; continue;
            }
            var suQuella = rif && /^(sulla|sulle|sul|sullo|sui|alla|alle|al|allo|nella|nelle|nel|nello)$/.test(prima1) ? i + c.len : 0;
            if (suQuella && /^(la|il|lo|le|i|gli|l'|anche|ci|mi|vorrei|voglio)$/.test(tok[suQuella] || "")) {
              var kq = suQuella; while (/^(la|il|lo|le|i|gli|l'|anche|ci|mi|vorrei|voglio)$/.test(tok[kq] || "") || METTI[tok[kq]]) kq++;
              if (ingA(kq) && !negatoA(kq + ingA(kq).c.len)) {
                S.eventi[i - 1] = true; if (S.cur) S.cur.aperto = false; S.cur = rif.riga; S.cur.aperto = false; S.fuoco = rif.gusto; S.riferita = true; S.ultimaMod = null; S.dopoE = false; S.attaccato = true; S.nuovoGusto = false; apriModo("con"); i = kq; continue;
              }
            }
            if (rif && segueModifica(i + c.len)) {
              S.eventi[conArticolo ? i - 1 : i] = true;
              if (S.cur) S.cur.aperto = false;
              S.cur = rif.riga; S.cur.aperto = false; S.fuoco = rif.gusto; S.riferita = true;
              S.ultimaMod = null; S.modo = null; S.extra = ""; S.dopoE = false; S.attaccato = true; S.nuovoGusto = false;
              if (!rif.gusto && rif.riga.qta > 1 && UNA_SOLA[tok[i - 1]]) rif.riga.dubbio = rif.riga.dubbio || "tutte e " + rif.riga.qta + "?";
              i += c.len; continue;
            }
          }
          // «la gustosa com'è fatta?», «nella capricciosa ci sono le olive?»: sta chiedendo
          if (S.qta == null && !S.cat) {
            var codaD = domandaDopo(i + c.len, v, ART_SOLO[prima1] || IN_QUELLA[prima1]);
            // «una rustica nella segreta una toni»: in mezzo a un elenco «nella» è «una» sentita male. Si scrive, e si chiede
            var dopoN = tok[i + c.len], elencoN = !codaD && S.domandaSeg !== S.seg && /^(nella|nel|nello)$/.test(tok[i - 1] || "") && v.cat === "pizza" && !v.soloIng && !giaDetta(v) && S.cur && S.cur.seg === S.seg && S.cur.qtaDetta && S.righe.length &&
              (dopoN === undefined || dopoN === "|" || dopoN === "per" || NUM[dopoN] != null || UNO[dopoN] || (dopoN === "e" && (NUM[tok[i + c.len + 1]] != null || UNO[tok[i + c.len + 1]])));
            if (elencoN) { rigaDaVoce(v); dubbio(S.cur, "la vuole, o chiedeva?"); i += c.len; continue; }
            if (codaD || S.domandaSeg === S.seg || (IN_QUELLA[tok[i - 1]] && !giaDetta(v))) {
              chiesta(v); S.dopoE = false; S.attaccato = false; if (S.cur) S.cur.aperto = false; i += c.len + codaD; continue;
            }
          }
          var mm = S.cur && S.cur.gusti && S.cur.aperto ? S.cur : null;
          // bianca / rossa subito dopo una pizza: è una modifica
          if ((v.n === "BIANCA" || v.n === "ROSSA") && S.qta == null && S.cur && (S.attaccato || S.riferita) &&
              (S.cur.cat === "pizza" || mm || (S.riferita && S.cur.gusti))) {
            (S.gruppo && S.gruppo.length ? S.gruppo : [bersaglio()]).forEach(function (bb) {
              var rb = ricettaDi(bb), haPomodoro = rb ? rb.indexOf("POMODORO") >= 0 : null;
              // «boscaiola bianca» (lo è già), «margherita rossa» (lo è già): non cambia niente
              if ((v.n === "BIANCA" && haPomodoro === false) || (v.n === "ROSSA" && haPomodoro === true)) return;
              var tb = (v.n === "BIANCA" ? MENO : "+") + " POMODORO";
              if (bb.mod.indexOf(tb) < 0) bb.mod.push(tb);
            });
            S.ultimaMod = null; S.attaccato = true; S.anzi = false;
            i += c.len; continue;
          }
          // gusti del mezzo metro
          if (mm && S.qta == null && v.cat === "pizza") {
            var ug = mm.gusti.length ? mm.gusti[mm.gusti.length - 1] : null;
            // «salsiccia e patatine» resta un gusto solo; «margherita e salsiccia» sono due gusti
            if (ug && ug.ing && v.ing && !S.nuovoGusto && (S.dopoE || S.attaccato)) {
              modifica("con", c, true); S.dopoE = false;
              i += c.len; continue;
            }
            if (mm.gusti.length < 3) {
              mm.gusti.push({ n: v.n, mod: [], ing: !!v.ing }); S.ultimaMod = null; S.attaccato = true; S.dopoE = false; S.nuovoGusto = false;
              i += c.len; continue;
            }
            mm.dubbio = mm.dubbio || "più di 3 gusti?";
          }
          // «tonno e cipolla», «wurstel patatine»: un ingrediente attaccato a una pizza che si chiama come un ingrediente
          if (v.ing && S.qta == null && S.cur && !mm && (S.cur.ing || (S.cur.cat === "piadina" || S.cur.cat === "panino") && PIADINA_ING[S.cur.n]) && (S.dopoE || S.attaccato) && S.cur.gusti == null) {
            modifica("con", c, true); S.dopoE = false;
            i += c.len; continue;
          }
          // «una margherita wurstel»: quasi sempre è una sola, coi wurstel sopra. «una margherita e speck»: può essere «e una speck» che ha perso «una». Si chiede
          if (v.ing && v.cat === "pizza" && S.qta == null && !S.cat && S.cur && !mm && S.cur.cat === "pizza" && !S.cur.gusti && S.cur.seg === S.seg && S.cur.n !== v.n && !opz.grezzo && S.cur.qtaDetta && S.cur.dopo === i - (prima1 === "e" ? 1 : 0) && !risolvi(c, bersaglio()).dentro &&
              (prima1 === "e" || prima1 !== "|") && !RICHIAMA[prima1]) {
            if (prima1 !== "e") { var suaR = S.cur; modifica("con", c, true); if (suaR.n !== "BIANCA" && suaR.n !== "ROSSA") dubbio(suaR, v.n + ": in pi\u00f9, o \u00e8 un'altra?"); S.attaccato = true; S.modo = "con"; S.extra = ""; S.modoUsato = true; i += c.len; continue; }      // («… wurstel e patatine»: anche le patatine)
            // «una con salamino e peperoni»: dopo «con» sono tutti e due su quella (30/12/2026)
            if (/ (?:con|col|coi) /.test(" " + tok.slice(S.cur.da == null ? i : S.cur.da, i).join(" ") + " ")) { modifica("con", c, true); S.dopoE = false; i += c.len; continue; }
            if (v.n !== "PATATINE" && !CONFERMA[tok[i + c.len]]) { rigaDaVoce(v); dubbio(S.cur, v.n + ": un'altra, o sopra quella prima?"); i += c.len; continue; }
          }
          // «una crudo, | rucola e grana»: la virgola è diventata una pausa. Chi dice «una» davanti a ogni pizza e poi un ingrediente da solo parla della pizza di prima; le coppie di tutti i giorni
          // si mettono e basta, le altre si chiedono. Se dopo continua a elencare senza numeri («una margherita | funghi | diavola») sono pizze (30/12/2026)
          if (v.ing && v.cat === "pizza" && v.n !== "PATATINE" && S.qta == null && !S.cat && !S.modo && S.cur && !mm && S.cur.cat === "pizza" && !S.cur.gusti && S.cur.seg === S.seg - 1 && prima1 === "|" && S.cur.qtaDetta && S.cur.dopo === i - 1 && S.cur.n !== v.n && !opz.grezzo &&
              !risolvi(c, bersaglio()).dentro && !S.righe.some(function (r) { return r !== S.cur && r.cat === "pizza" && (r.n === v.n || !r.qtaDetta); }) && !elencaSenzaNumeri(i + c.len)) {
            var suaP = S.cur, coppia9 = (COPPIE_NOTE[suaP.n] || "").split(" ").indexOf(v.n) >= 0; modifica("con", c, true); if (!coppia9) dubbio(suaP, v.n + ": in pi\u00f9, o \u00e8 un'altra?"); S.attaccato = true; S.modo = "con"; S.extra = ""; S.modoUsato = true; i += c.len; continue;
          }
          // «un dodi burger cipolla», «un dodi burger zola»: attaccato al burger e senza numero parla del burger, non è la pizza che si chiama così (telefonata vera del
          // 29/12/2026: ne usciva una pizza alla cipolla). Se nella ricetta c'è già, si è perso «senza»: vale quello se di quel burger l'aveva già detto, se no si chiede
          if (v.ing && v.cat === "pizza" && v.n !== "PATATINE" && S.qta == null && !S.cat && S.cur && S.cur.cat === "burger" && S.cur.seg === S.seg && !opz.grezzo && S.cur.dopo === i && !RICHIAMA[prima1]) {
            var suB = S.cur, inB = risolvi(c, suB);
            if (c.tok.join(" ") === "cotto") { mettiCottura(suB, { n: "BEN COTTA", burger: "BEN COTTO" }); dubbio(suB, "ben cotto: giusto?"); i += c.len; continue; }
            if (!inB.dentro) { modifica("con", c, true); dubbio(suB, inB.n + ": in pi\u00f9, o \u00e8 un'altra?"); S.attaccato = true; S.modo = "con"; S.extra = ""; S.modoUsato = true; i += c.len; continue; }
            if (S.righe.some(function (r) { return r !== suB && r.n === suB.n && r.cat === "burger" && r.mod.indexOf(MENO + " " + inB.n) >= 0; })) modifica("senza", c, false); else dubbio(suB, inB.n + ": con o senza?");
            i += c.len; continue;
          }
          // «patatine» da sole, senza dire pizza: sono le patate fritte
          if (v.n === "PATATINE") {
            // «una patatine con i wurstel»: sopra le patate fritte i wurstel non si mettono, quindi è la pizza
            var conP = tok[i + c.len] === "con" ? 1 + (/^(il|lo|la|i|gli|le|un|una|po)$/.test(tok[i + c.len + 1] || "") ? 1 : 0) : 0;
            var dopoP = trova(tok, i + c.len + (tok[i + c.len] === "e" ? 1 : conP));
            var pizzaConAltro = S.qta != null && (scegli(dopoP, function (x) { return x.ing && x.cat === "pizza" && !(conP && x.n === "PANCETTA"); }) || ((tok[i - 1] === "con" || tok[i - 1] === "alle") && (!S.cur || S.cur.cat === "pizza")));
            // «due margherite con le patatine | ok, due patatine»: è la pizza di prima, detta come la scrive lei. Se non sta rileggendo («ok», «allora»…) si chiede
            var pizzaPat = S.qta != null && !opz.grezzo && !S.righe.some(function (r) { return r.n === "PATATE FRITTE" && r.seg < S.seg && r.qta === S.qta; }) && S.righe.some(function (r) { return r.cat === "pizza" && r.seg < S.seg && r.qta === S.qta && (L.partiDa(r) || r).n === "PATATINE"; });
            if (pizzaPat && (CONFERMA[tok[daPezzo(i)]] || /^(allora|quindi|dunque|ripeto|ricapitol[a-z]*|ecco|va)$/.test(tok[daPezzo(i)]))) pizzaConAltro = true;
            if (!pizzaConAltro) {
              // «una margherita e una patatine»: c'è anche la pizza che si chiama così. Vicino a un burger o a un altro fritto è la porzione
              var forsePizza = pizzaPat || S.qta === 1 && tok[i - 1] === "una" && !opz.grezzo && S.cur && S.cur.cat === "pizza" && !S.righe.some(function (r) { return /^(burger|fritto|panino|piadina|menu)$/.test(r.cat); });
              nuovaRiga({ n: "PATATE FRITTE", cat: "fritto", reparto: "cucina" }); if (forsePizza) dubbio(S.cur, "PATATINE: porzione o pizza?"); i += c.len; continue;
            }
          }
          if (v.cat !== S.catPref) S.catPref = null;
          var nomeC = v.soloIng ? (v.pizza || v.n) : v.n;
          if (!mm && !S.cat && !opz.grezzo) {
            var eccola = S.righe.filter(function (r) { return !r.gusti && r.n === nomeC && r.cat === v.cat && r.seg < S.seg; }).pop(), finC = tok[i + c.len], daC = daPezzo(i);
            // con l'articolo e senza numero è quella che c'è già, non un'altra; ripetuta da sola e senza numero («una margherita | margherita») è la ragazza
            if (eccola && S.qta == null && (ART_SOLO[prima1] || (eccola.seg >= S.seg - 2 && v.cat !== "menu" && (i === daC || tok.slice(daC, i).every(function (x) { return CONFERMA[x] || x === "va"; })) && (finC === undefined || finC === "|" || CONFERMA[finC] || finC === "grazie")))) {
              eccola.volte = true; S.eventi[ART_SOLO[prima1] ? i - 1 : i] = true; if (S.cur) S.cur.aperto = false; fineRichiamo(); S.cur = eccola; S.riferita = true; S.ultimaMod = null; chiudiContesto(); i += c.len; continue;
            }
            // «la gustosa? | va bene, una gustosa»: è quella di cui si parlava
            var chiesta9 = S.qta != null ? S.righe.filter(function (r) { return r.artSolo && !r.confermata && r.n === nomeC && r.cat === v.cat && !r.mod.length && r.seg < S.seg; }).pop() : null;
            if (chiesta9) {
              chiesta9.qta = chiesta9.qta0 = S.qta; chiesta9.qtaDetta = chiesta9.qtaDetta0 = true; chiesta9.artSolo = false; chiesta9.conArt = null; chiesta9.da = S.qtaDa == null ? i : S.qtaDa; chiesta9.dopo = i + c.len; chiesta9.seg = S.seg; chiesta9.giudicata = false;
              S.nate.splice(S.nate.indexOf(chiesta9), 1); S.nate.push(chiesta9); S.natoA[chiesta9.da] = true; if (S.daGuardare.indexOf(chiesta9) < 0) S.daGuardare.push(chiesta9);
              if (S.cur) S.cur.aperto = false; fineRichiamo(); S.cur = chiesta9; S.qta = null; S.ultimaMod = null; chiudiContesto(); S.attaccato = true; i += c.len; continue;
            }
            // «allora due margherite e una coca | no, la coca zero»: cambia il tipo di quella che c'è
            var famC = FAMIGLIE[v.n], capo9 = famC && S.qta == null && ART_SOLO[prima1] ? S.righe.filter(function (r) { return r.n === famC && r.seg < S.seg; }).pop() : null;
            if (capo9 && (capo9.qta === 1 || /^(le|i|gli)$/.test(prima1))) { capo9.n = v.n; capo9.dubbio = ""; S.eventi[i - 1] = true; if (S.cur) S.cur.aperto = false; fineRichiamo(); S.cur = capo9; S.ultimaMod = null; chiudiContesto(); i += c.len; continue; }
          }
          var artSolo = S.qta == null && !S.cat && ART_SOLO[prima1] && !VUOLE[tok[i - 2]] && !VUOLE[tok[i - 3]] && (v.cat === "pizza" || v.cat === "burger" || v.cat === "calzone");
          var dodiSolo = v.n === "DODI BURGER" && c.tok.length === 1 && S.qta == null, dopoDodi = tok[i + 1];
          var conArt = S.qta == null && ART_SOLO[prima1];
          rigaDaVoce(v);
          if (conArt) S.cur.conArt = S.seg + 1;
          if (artSolo) S.cur.artSolo = true;
          // «dodi» da solo è anche il nome del locale («a posto, Dodi»): senza quantità e senza modifiche si chiede
          if (dodiSolo && !/^(senza|con|col|no|a|menu|e|ma|per[oò]|solo)$/.test(dopoDodi || "")) dubbio(S.cur, "un dodi burger?");
          S.ultimaVoce = { riga: S.cur, c: c, fine: i + c.len };
          if (v.cat === "menu") S.cur.forma = c.tok.join(" ");
          if (!c.plurale && !S.cur.qtaDetta && v.cat === "pizza") S.cur.senzaNumero = true;
          if (c.plurale && !S.cur.qtaDetta) { S.cur.dubbio = S.cur.dubbio || "quante?"; S.cur.quanteNonDette = true; }
          i += c.len; continue;
        }
        if (soloIngr && S.qta == null && S.domandaSeg === S.seg && !S.modo) { i += soloIngr.len; continue; } // «… ci sono le olive?»
        if (soloIngr) {
          v = soloIngr.v;
          if (S.qta != null || !S.cur) {
            var dentroPrima = S.cur && S.qta === 1 && !v.pizza && tok[i - 1] !== "con" && risolvi(soloIngr, bersaglio());
            if (dentroPrima && dentroPrima.dentro && UNO[tok[i - 1]]) {
              // «una margherita e una mozzarella»: «una mozzarella» non si ordina. Era «no mozzarella» o «e mozzarella»: lo chiede la cassiera
              dubbio(rigaDi(bersaglio()), dentroPrima.n + ": da togliere o in pi\u00f9?"); S.qta = null;
            }
            else if (v.pizza) rigaDaVoce(v);
            else if (S.qta != null) { nuovaRiga({ n: "PIZZA", cat: "pizza", reparto: "pizzeria", ing: true, dubbio: "che pizza è?" }); modifica("con", soloIngr, true); }
            else nonCapito(tok.slice(i, i + soloIngr.len).join(" "));
          } else {
            // «la carne ben cotta» detto dopo un burger: è la cottura, la carne non si aggiunge
            var carne2 = risolvi(soloIngr, bersaglio()).n;
            if (!((carne2 === "SVIZZERA" || carne2 === "COTOLETTA") && cotturaA(i + soloIngr.len))) {
              var dopoPausa = tok[i - 1] === "|" && !S.modo && S.cur.reparto !== "conto" && !S.scambio;
              modifica("con", soloIngr, !!v.intera); if (S.ultimaMod) S.ultimaMod.nuda = true;
              // «una zola e noci | salamino»: detto da solo dopo una pausa può essere un'altra pizza che ha perso il «una»
              if (dopoPausa && S.cur) dubbio(S.cur, (v.pizza ? risolvi(soloIngr, bersaglio()).n : soloIngr.tok.join(" ")) + ": in pi\u00f9, o \u00e8 un'altra?");
            }
          }
          i += soloIngr.len; continue;
        }
        // nomi che valgono solo dopo «piadina» o «insalatona», detti da soli: non si indovina
      }

      // «una … fritte»: il nome si è perso, ma un fritto lo vuole. Meglio una riga con la domanda che niente
      if ((w === "fritte" || w === "fritti") && S.qta != null && !S.cat) { nuovaRiga({ n: "FRITTO", cat: "fritto", reparto: "cucina", dubbio: "quale fritto?" }); i++; continue; }
      if (seiPerSenza(i)) continue;
      // «una otto e funghi»: è «cotto e funghi» senza la prima lettera
      if (w === "otto" && (UNO[tok[i - 1]] || tok[i - 1] === "|" || i === 0) && ((tok[i + 1] === "e" && ingA(i + 2) && !prodottoLi(tok, i + 3)) || (UNO[tok[i - 1]] && ingA(i + 1)))) { tok[i] = "cotto"; continue; }
      // «una tonno pollo»: sulle pizze il pollo non c'è, è la cipolla
      if (w === "pollo" && S.cur && (S.cur.cat === "pizza" || S.cur.gusti) && (S.attaccato || S.dopoE || S.modo)) { tok[i] = "cipolla"; continue; }
      // «una diavola | pollo per che ora»: dopo una pausa non si sa se era «con» o «senza»
      if (w === "pollo" && S.qta == null && S.cur && (S.cur.cat === "pizza" || S.cur.gusti) && tok[i - 1] === "|" && S.cur.seg === S.seg - 1) { dubbio(S.cur, "cipolla: con o senza?"); i++; continue; }
      if (UNO[w]) seiPerSenza(i + 1);

      // «sono diciassette, mi dici il nome» (sentito «sono diciassette spinaci nome»): è il conto. «Sono dodici margherite» no
      if (NUM[w] >= 11 && S.qta == null && !S.cat && /^(sono|fanno|fa|viene|vengono|totale)$/.test(tok[i - 1] || "") && !trova(tok, i + 1).some(function (x) { return x.v && !x.v.ing && !x.v.soloIng; }) && !/^(pizze|burger|birre|acque|piadine|panini|mezzi)$/.test(tok[i + 1] || "")) { i++; continue; }
      // «un'ora», «un attimo», «sei persone»: il numero non è di una pizza
      if (NUM[w] != null && S.qta == null && !S.cat && tok[i + 1] === "da" && /^(asporto|portare|portar)$/.test(tok[i + 2] || "")) { i += 3; continue; }
      if (NUM[w] != null && S.qta == null && !S.cat && /^(ora|oretta|orette|attimo|attimino|minuto|minutino|momento|momentino|secondo|secondino|giorno|giorni|settimana|settimane|volta|volte|persona|persone|mese|mesi|anno|anni)$/.test(tok[i + 1] || "")) { i += 2; continue; }
      // --- quantità ---
      var seguePiu = eProdottoA(i + 1) || /^(pizze|porzioni|piadine|panini|birre|acque|bibite|insalatone|lattine|bottiglie)$/.test(tok[i + 1] || "") || (tok[i + 1] === "mezzi" && tok[i + 2] === "metri");
      var quartoPerQuattro = w === "quarto" && tok[i - 1] !== "un" && tok[i - 1] !== "e" && tok[i - 1] !== "meno" && seguePiu;
      // «re capricciose», «te diavola»: «tre» senza la prima lettera («burger re dolo» no). «bue coche», «cui margherite»: «due» («cuore di bue», «di cui una…» no)
      var tePerTre = (w === "te" || w === "re" && tok[i - 1] !== "burger") && S.qta == null && seguePiu;
      var buePerDue = (w === "bue" || w === "cui") && tok[i - 1] !== "di" && S.qta == null && seguePiu;
      // «quindici diavola»: quasi sempre è «quindi una diavola» detto in fretta. Se quella riga c'è già è lei che rilegge; se no si chiede
      if (w === "quindici" && !S.cat && S.qta == null && eProdottoA(i + 1) && !opz.grezzo && S.righe.length) {
        tok.splice(i, 1, "quindi", "una"); S.quindici = i + 1; continue;
      }
      if ((NUM[w] != null && NUM[w] <= 30) || quartoPerQuattro || tePerTre || buePerDue) {
        if (w === "otto" && S.modo === "senza" && !S.modoUsato && S.cur && (tok[i - 1] === "senza" || tok[i - 1] === "il" || tok[i - 1] === "del")) {
          // «senza il otto»: dopo «senza» non può essere un numero, è il prosciutto cotto sentito male
          var cotto = (indice()["cotto"] || []).filter(function (x) { return x.v && x.len === 1 && x.v.ing; })[0];
          if (cotto) { modifica("senza", cotto, false); i++; continue; }
        }
        var n = quartoPerQuattro ? 4 : tePerTre ? 3 : buePerDue ? 2 : NUM[w], len = 1;
        // «due birre | una per le otto e mezza»: è «per che ora?» sentito male, o un avanzo. Non è una pizza e non è il numero di quello che viene prima
        if (n === 1 && S.qta == null && tok[i + 1] === "per" && leggiOra(tok, i + 1, adesso, false, null, false)) { S.oraChiesta = true; i++; continue; }
        if (n === 1 && S.cat && tok[i + 1] === "per" && leggiOra(tok, i + 1, adesso, false, null, false)) { categoriaRimasta(); S.oraChiesta = true; i++; continue; }
        if ((tok[i + len] === "piccola" || tok[i + len] === "piccole" || tok[i + len] === "lattina" || tok[i + len] === "lattine") && S.cur && !S.cat && /^COCA COLA/.test(S.cur.n) && !eProdottoA(i + len + 1) && tok[i + len + 1] !== "di") {
          if (S.cur.n === "COCA COLA BOTTIGLIA" || S.cur.qtaDetta) { S.qta = n; S.qtaDa = i; nuovaRiga({ n: "COCA COLA", cat: "bevanda", reparto: "conto" }); i += len + 1; continue; }
        }
        if (n === 1 && S.cur && !S.cat) {
          var umq = S.ultimaMod;
          // «senza il cotto, una con salamino»: su una riga da un pezzo solo, subito dopo una tolta, è «ma con salamino» sentito male
          // (l'orecchio scambia spesso «ma» con «una»; un'altra pizza si ordina dopo una pausa o con il suo nome)
          if (S.cur.qta === 1 && (tok[i + 1] === "con" || tok[i + 1] === "col") && umq && umq.segno === MENO && umq.fine === i && NUM[tok[i + 2]] == null && ingA(i + 2)) { i++; continue; }
          // «invece del salamino una salsiccia»: si aspettava quello che lo sostituisce, «una» è «la» sentito male
          if (S.modo === "con" && S.aspettaSostituto != null && (i - S.aspettaSostituto <= 1 || (i - S.aspettaSostituto === 2 && tok[i - 1] === "|")) && ingA(i + 1)) { S.aspettaSostituto = null; i++; continue; }
        }
        if (w === "un" && tok[i + 1] === "paio") { n = 2; len = 2; if (tok[i + 2] === "di") len = 3; }
        // «due dodi burger in menù, uno con coca e uno con birra bud»: il numero è della bibita
        if ((tok[i + len] === "con" || tok[i + len] === "col") && S.cur && !S.cat && (S.cur.cat === "burger" || S.cur.cat === "menu" || S.menuQta)) {
          var bev = scegli(trova(tok, i + len + 1), function (x) { return x.cat === "bevanda" || x.cat === "fritto"; });
          if (bev) { S.qta = n; S.qtaDa = i; S.dopoE = false; i += len + 1; continue; }
        }
        // «una coca zero e una normale»
        if (NORMALE[tok[i + len]] && S.cur && !S.cat && S.cur.n === "COCA ZERO" && !S.righe.some(function (r) { return r.n === "COCA COLA"; })) { S.qta = n; S.qtaDa = i; nuovaRiga({ n: "COCA COLA", cat: "bevanda", reparto: "conto" }); i += len + 1; continue; }
        // «due margherite, una senza mozzarella»: una delle due
        var jj = i + len;
        while (tok[jj] === "di" || tok[jj] === "cui" || tok[jj] === "delle" || tok[jj] === "quali" || tok[jj] === "invece") jj++;
        if (S.cur && !S.cat && S.cur.cat === "bevanda" && S.cur.n !== "COCA ZERO" && NORMALE[tok[jj]] && jj === i + len && (tok[jj + 1] === undefined || tok[jj + 1] === "|")) {
          var cibo8 = S.righe.filter(function (r) { return r.reparto !== "conto" && r.cat !== "menu"; }).pop(); if (cibo8 && (cibo8.mod.length || cibo8.note.length)) { S.cur.aperto = false; fineRichiamo(); S.cur = cibo8; S.ultimaMod = null; S.resto = null; }
        }
        if (S.cur && !S.cat && (S.cur.cat === "fritto" || S.cur.cat === "bevanda") && modificaA(jj, true) && !(tok[jj] === "con" && scegli(trova(tok, jj + 1), function (x) { return x.cat === "bevanda" || x.cat === "fritto"; }))) {
          var bur9 = S.righe.filter(function (r) { return r.reparto !== "conto" && r.cat !== "fritto" && r.cat !== "menu" && !r.gusti; }).pop();
          if (bur9 && bur9.qta > n && S.righe.length - S.righe.indexOf(bur9) <= 3) { S.cur.aperto = false; fineRichiamo(); S.cur = bur9; S.ultimaMod = null; S.resto = null; }
          // «un menù con dodi burger, coca e patatine, uno senza la cipolla»: di burger ce n'è uno, è quello
          else if (bur9 && bur9.cat === "burger" && bur9.qta === n && !opz.grezzo) { S.cur.aperto = false; fineRichiamo(); S.cur = bur9; S.ultimaMod = null; S.resto = null; chiudiContesto(); S.attaccato = true; i = jj; continue; }
        }
        // «due margherite normali e una con le olive»: le due restano due. «tre margherite | una normale, una con le olive e una baby»: sono le tre
        if (S.cur && !S.cat && S.qta == null && S.cur.reparto !== "conto" && NORMALE[tok[jj]] && jj === i + len && S.cur.qta > n && !S.cur.mod.length && !S.cur.note.length && !S.cur.gusti && !S.cur.daUna) { S.cur.contate = true; S.cur.dopo = jj + 1; S.attaccato = false; i = jj + 1; continue; }
        var restanoN = S.cur && S.cur.dopo != null && /^normal[ei]$/.test(tok[S.cur.dopo] || "") && !S.cur.contate && jj === i + len && tok[i - 1] === "e";
        var conE = tok[i - 1] === "e" && jj === i + len && S.cur && !S.cur.daUna && !S.cur.contate && S.cur.qta > n && (S.cur.dopo === i - 1 || (tok[i - 2] === "|" && S.cur.dopo === i - 2)), tuttiE = S.cur ? S.cur.qta : 0;
        var poiUna = tok[i - 1] === "poi" && jj === i + len && tok[jj] !== "con" && tok[jj] !== "col" && S.cur && S.cur.cat === "pizza" && !S.cur.daUna;      // «due margherite | poi una senza mozzarella»: sono tre
        if (S.cur && !S.cat && modificaA(jj, jj > i + len || tok[i - 1] === "cui" || tok[i - 1] === "quali") && tok[i - 1] !== "piu" && !restanoN && !poiUna && dividi(n)) {
          if (jj > i + len || tok[i - 1] === "cui" || tok[i - 1] === "quali") S.cur.diCui = true;
          if (conE) dubbio(S.cur, "è una delle " + tuttiE + ", o un'altra?");                                 // «due capricciose e una senza carciofi»: in tutto due o tre?
          i = jj; continue;
        }
        // «una margherita e una senza mozzarella», «un dodi burger al sangue e uno ben cotto», «una capricciosa senza funghi e una normale»: è un'altra dello stesso nome.
        // Prima (fino al 29/12/2026) la seconda spariva: si toglieva la mozzarella all'unica scritta
        if (jj === i + len && ((restanoN && modificaA(jj, true)) || unaltraCosi(jj))) {
          // «una capricciosa e una capricciosa senza carciofi | una senza carciofi»: c'è già, la sta ripetendo
          var leva = tok[jj] === "senza" && tok[i - 1] === "|" ? ingA(jj + 1) : null, stessa = !leva ? null : S.righe.filter(function (r) { return r.n === S.cur.n && r.cat === S.cur.cat && r.mod.indexOf(MENO + " " + risolvi(leva.c, r).n) >= 0; })[0];
          if (stessa) { S.cur.aperto = false; fineRichiamo(); S.cur = stessa; S.ultimaMod = null; chiudiContesto(); S.attaccato = true; i = jj; continue; }
          var sua = tok[i - 1] === "e" || tok[i - 1] === "poi" || tok[i - 1] === "anche" || tok[i - 1] === "piu", gem = clona(S.cur);
          gem.qta = gem.qta0 = n; gem.qtaDetta = gem.qtaDetta0 = true; gem.mod = []; gem.note = []; gem.dubbio = ""; gem.dubbi = []; gem.figlie = null; gem.daUna = false; gem.agg = true; gem.altra = false; gem.giudicata = gem.tagliata = gem.via = false; gem.gemella = gem.ecoTaglio = null;
          S.cur.aperto = false; fineRichiamo();
          gem.da = i; gem.dopo = jj; gem.seg = S.seg; S.nate.push(gem); S.natoA[i] = true; S.daGuardare.push(gem);
          S.righe.push(gem); S.cur = gem; S.ultimaMod = null; S.resto = null; chiudiContesto(); S.attaccato = true;
          if (!sua) dubbio(gem, "un'altra, o è la stessa?");                                                  // senza la «e» potrebbe essere «ma senza…» sentito male
          i = NORMALE[tok[jj]] ? jj + 1 : jj; continue;
        }
        // «una margherita con le olive | e una uguale», «due uguali», «una con tutto» (dopo una senza qualcosa), «una coca in lattina e una in bottiglia»
        if (S.cur && !S.cat && S.qta == null && jj === i + len && S.righe.indexOf(S.cur) >= 0 && S.cur.cat !== "menu" && !S.cur.gusti && !opz.grezzo) {
          var capoG = S.cur.reparto === "conto" && UGUALE[tok[jj]] ? S.righe.filter(function (r) { return r.seg === S.cur.seg && r.cat !== "menu"; }) : [];
          if (capoG.length > 1 && capoG.some(function (r) { return r.reparto !== "conto"; })) {
            var zf = jj + 1; if (tok[zf] === "ma" || tok[zf] === "pero") zf++;
            var altraB = tok[zf] === "con" || tok[zf] === "col" ? scegli(trova(tok, zf + 1 + (COLLA[tok[zf + 1]] || UNO[tok[zf + 1]] ? 1 : 0)), function (x) { return x.cat === "bevanda"; }) : null, fineG = altraB ? zf + 1 + (COLLA[tok[zf + 1]] || UNO[tok[zf + 1]] ? 1 : 0) + altraB.len : jj + 1;
            if (S.cur) S.cur.aperto = false; fineRichiamo();
            capoG.forEach(function (r, zq) {
              var c = clona(r); c.qta = c.qta0 = n; c.qtaDetta = c.qtaDetta0 = true; if (altraB && c.cat === "bevanda") c.n = altraB.v.n; c.dubbio = ""; c.dubbi = zq ? [] : ["un'altra uguale?"]; c.figlie = null; c.daUna = false; c.agg = c.altra = true; c.giudicata = c.tagliata = c.via = false; c.gemella = c.ecoTaglio = null;
              c.da = i; c.dopo = fineG; c.seg = S.seg; S.nate.push(c); S.righe.push(c); S.cur = c;
            });
            S.natoA[i] = true; S.ultimaMod = null; S.resto = null; chiudiContesto(); S.cur.aperto = false; i = fineG; continue;
          }
          var gm1 = UGUALE[tok[jj]] ? gruppoMenu() : null;
          if (gm1) { copiaGruppo(gm1, n, jj + 1, true); i = jj + 1; continue; }
          var fineU = UGUALE[tok[jj]] ? jj + 1 : tok[jj] === "con" && tok[jj + 1] === "tutto" && S.cur.mod.length ? jj + 2 : tok[jj] === "senza" && (tok[jj + 1] === undefined || tok[jj + 1] === "|") && tok[i - 1] === "e" && S.cur.mod.some(function (t) { return t.charAt(0) === "+"; }) ? jj + 1 : 0;
          if (fineU) {
            var tale2 = !!UGUALE[tok[jj]], cop = clona(S.cur); cop.qta = cop.qta0 = n; cop.qtaDetta = cop.qtaDetta0 = true; if (!tale2) { cop.mod = []; cop.note = []; } cop.dubbio = ""; cop.dubbi = []; cop.figlie = null; cop.daUna = false;
            cop.agg = cop.altra = true; cop.giudicata = cop.tagliata = cop.via = false; cop.gemella = cop.ecoTaglio = null; cop.da = i; cop.dopo = fineU; cop.seg = S.seg; S.nate.push(cop); S.natoA[i] = true;
            if (tale2 && n > 1 && tok[i - 1] !== "e" && tok[i - 1] !== "altre" && tok[i - 1] !== "altri") cop.dubbi = ["in tutto " + n + ", o altre " + n + "?"];
            S.cur.aperto = false; fineRichiamo(); S.righe.push(cop); S.cur = cop; S.ultimaMod = null; S.resto = null; chiudiContesto(); S.attaccato = true; i = fineU; continue;
          }
          var fo = tok[jj] === "in" || tok[jj] === "da" ? jj + 1 : jj, nuovoF = /^COCA COLA/.test(S.cur.n) ? (/^(bottigli[ae]|grand[ei])$/.test(tok[fo] || "") ? "COCA COLA BOTTIGLIA" : /^(lattin[ae]|piccol[ae])$/.test(tok[fo] || "") ? "COCA COLA" : "") : "";
          if (nuovoF && !eProdottoA(fo + 1) && tok[fo + 1] !== "di" && tok[fo + 1] !== "d'" && (nuovoF !== S.cur.n || tok[i - 1] === "e")) { S.qta = n; S.qtaDa = i; nuovaRiga({ n: nuovoF, cat: "bevanda", reparto: "conto" }); S.cur.agg = S.cur.altra = true; i = fo + 1; continue; }
        }
        // «un'altra senza mozzarella», «un altro uguale»: la stessa voce di prima
        var dopoAltra = tok[jj + 1];
        if ((tok[jj] === "altra" || tok[jj] === "altro" || tok[jj] === "altre" || tok[jj] === "altri") && S.cur &&
            (dopoAltra === undefined || dopoAltra === "|" || dopoAltra === "a" || dopoAltra === "per" || dopoAltra === "grazie" || dopoAltra === "e" || dopoAltra === "senza" || dopoAltra === "con" || UGUALE[dopoAltra] || NORMALE[dopoAltra] || dopoAltra === "ancora" ||
             (trova(tok, jj + 1)[0] || {}).cottura)) {
          var gm2 = (UGUALE[dopoAltra] || (S.cur.cat !== "burger" && /^altr[oi]$/.test(tok[jj]) && (dopoAltra === undefined || /^(\||grazie|e|senza|con)$/.test(dopoAltra)))) ? gruppoMenu() : null;
          if (gm2) { var fg2 = jj + 1; while (UGUALE[tok[fg2]] || tok[fg2] === "ancora") fg2++; copiaGruppo(gm2, n, fg2, !!UGUALE[dopoAltra]); i = fg2; continue; }
          var altra = clona(S.cur), tale = !!UGUALE[dopoAltra];                                                // «un'altra uguale» tiene anche le modifiche, «un'altra normale» no
          altra.qta = n; altra.qtaDetta = true; if (!tale) { altra.mod = []; altra.note = []; } altra.dubbio = "";
          if (!tale && (S.cur.mod.length || S.cur.note.length) && (dopoAltra === undefined || dopoAltra === "|" || dopoAltra === "grazie" || dopoAltra === "e")) altra.dubbi = ["normale, o uguale a quella di prima?"];
          if (altra.gusti) altra.gusti = [];
          S.cur.aperto = false;
          fineRichiamo();
          altra.da = i; altra.dopo = jj + 1; altra.seg = S.seg; altra.qta0 = n; altra.qtaDetta0 = true; altra.agg = true; altra.altra = true; S.nate.push(altra); S.natoA[i] = true;
          S.righe.push(altra); S.cur = altra; S.ultimaMod = null; chiudiContesto(); S.attaccato = true;
          i = jj + 1; while (UGUALE[tok[i]] || NORMALE[tok[i]] || tok[i] === "ancora") i++;
          continue;
        }
        // «quanto costa la margherita? | sei»: è il prezzo
        if (S.chiesta && S.prezzoSeg === S.chiestaSeg && S.seg === S.chiestaSeg + 1 && S.qta == null && !S.cat && (tok[i + len] === undefined || tok[i + len] === "|" || tok[i + len] === "e" && NUM[tok[i + len + 1]] != null)) { S.eventi[i] = true; i += len; while (i < tok.length && tok[i] !== "|") i++; continue; }
        // «una margherita | quanto è grande? | … | ok allora due»: due in tutto? Si segna e si chiede
        var daN = daPezzo(i), finN = finoPezzo(i), attorno = tok.slice(daN, i).concat(tok.slice(i + len, finN));
        if (!opz.grezzo && !S.chiesta && !S.oraChiesta && !S.cat && S.qta == null && S.cur && S.righe.indexOf(S.cur) >= 0 && S.cur.cat !== "menu" && !S.cur.gusti && S.cur.seg < S.seg && n <= 10 && n !== S.cur.qta && (n > 1 || finN >= tok.length - 1 || CONFERMA[tok[finN + 1]]) && attorno.some(function (x) { return x === "allora" || x === "quindi"; }) && attorno.every(function (x) { return CONFERMA[x] || /^(allora|quindi|va|facciamo|grazie|no|dai)$/.test(x); })) {
          var era8 = S.cur.qta; quante([S.cur], n); if (S.cur) { dubbio(S.cur, "in tutto " + n + ", prima " + era8 + "?"); S.cur.corretta = finN; } i = finN; continue;
        }
        // «com'è fatta la marinara? | … | me la fai senza aglio», «una senza aglio»
        if (S.chiesta && S.seg > S.chiestaSeg && S.seg - S.chiestaSeg <= 4 && !S.cat && S.qta == null && n <= 20 && !opz.grezzo && modificaA(i + len, true) && tok[i + len] !== "con" && (!S.cur || S.cur.seg < S.chiestaSeg)) { S.qta = n; S.qtaDa = i; rigaDaVoce(S.chiesta); S.chiesta = null; i += len; continue; }
        // «com'è fatta la marinara? | pomodoro aglio e origano | ok una»: è quella di cui parlavano
        if (S.chiesta && S.seg > S.chiestaSeg && !(S.prezzoSeg === S.chiestaSeg && S.seg === S.chiestaSeg + 1) && S.seg - S.chiestaSeg <= 4 && !S.cat && S.qta == null && n <= 20 && !opz.grezzo && (tok[i + len] === undefined || tok[i + len] === "|" || tok[i + len] === "grazie" || tok[i + len] === "per" && tok[i + len + 1] === "le")) {
          var daSeg = i; while (daSeg > 0 && tok[daSeg - 1] !== "|") daSeg--;
          var solo9 = true; for (var y9 = daSeg; y9 < i; y9++) if (tok[y9] === "per" || tok[y9] === "in" || !(RIEMPI[tok[y9]] || SEPARA[tok[y9]] || AGGIUNGE[tok[y9]]) || NUM[tok[y9]] != null) solo9 = false;
          if (solo9) { S.qta = n; S.qtaDa = i; rigaDaVoce(S.chiesta); S.chiesta = null; i += len; continue; }
        }
        if (!S.cat && S.qta == null && S.cur && !S.oraChiesta && !opz.grezzo && S.righe.indexOf(S.cur) >= 0 && S.cur.seg === S.seg - 1 && S.cur.qta === n && !S.cur.quanteNonDette && (tok[i + len] === undefined || tok[i + len] === "|") && tok.slice(daPezzo(i), i).every(function (x) { return CONFERMA[x] || x === "va"; })) { S.cur.segC = S.seg; i += len; S.cur.corretta = i; continue; }
        if (S.cat && S.qta != null && S.cat !== "pizza" && (tok[i - 1] === "anzi" || tok[i - 1] === "no" || tok[i - 1] === "scusa") && (!prodottoLi(tok, i + len) || /^birr[ae]$/.test(tok[i + len]))) {
          S.qta = n; S.qtaDa = i; i += len; if (S.cat === "birra" && /^birr[ae]$/.test(tok[i] || "")) i++;           // «due birre, anzi tre», «due birre, anzi tre birre bud»
          continue;
        }
        if (!diceQuali(i + len) || (S.cat === "birra" && S.qta != null && n > S.qta)) categoriaRimasta();     // «due birre e tre bud»: sono cinque
        if (S.cat === "birra" && S.qta >= 2 && !opz.grezzo) S.birreAnn = { n: S.qta, da: S.catDa == null ? i : S.catDa };      // «tre birre | due bud»: ne manca una (30/12/2026: spariva)
        if (S.cat === "pizza" || S.cat === "birra") { S.cat = null; S.pizzaSola = false; } // «tre pizze: una margherita…» era solo un annuncio
        else if (S.cat === "piadina" || S.cat === "panino" || S.cat === "insalatona") { S.catPref = S.cat; S.cat = null; } // «due piadine: una crudo e una sagra»
        else chiudiCategoria();
        senzaAVuoto();
        // «ma con un…» e poi niente: l'aggiunta è rimasta a metà
        var dopoNumero = tok[i + len];
        // («ma con un… a posto così»: dopo il numero solo parole di contorno fino alla pausa)
        var soloContorno = RIEMPI[dopoNumero] || COLLA[dopoNumero];
        for (var jc = i + len; soloContorno && jc < tok.length && tok[jc] !== "|"; jc++) if (!RIEMPI[tok[jc]] && !COLLA[tok[jc]]) soloContorno = false;
        if (!seguePiu && !S.cat && (dopoNumero === undefined || dopoNumero === "|" || dopoNumero === "[unk]" || soloContorno)) conAVuoto();
        S.qta = n; S.qtaDa = i; S.modo = null; S.extra = ""; S.dopoE = false; S.attaccato = false; S.gruppo = null; S.scambio = false; S.anziMod = null;
        fineRichiamo(); fineMenu();
        if (S.cur) S.cur.aperto = false;
        i += len; continue;
      }

      // --- il resto ---
      if (w === "e") { S.dopoE = true; if (S.qta != null && !S.cat && tok[i - 1] === "|" && S.righe.length) S.qta = null; i++; continue; }      // «sì una | e delle crocchette»: l'«una» non è delle crocchette
      if ((w === "altre" || w === "altri") && S.cur && !S.cat && S.qta == null && S.cur.cat !== "menu" && numeroA(i + 1) && (numeroSolo(i + 1 + numeroA(i + 1).len) || UGUALE[tok[i + 1 + numeroA(i + 1).len]]) && !modificaA(i + 1 + numeroA(i + 1).len, true)) {      // «poi altre due»
        var piu2 = numeroA(i + 1), gm3 = UGUALE[tok[i + 1 + piu2.len]] ? gruppoMenu() : null;
        if (gm3) { copiaGruppo(gm3, piu2.n, i + 2 + piu2.len, true); i = i + 2 + piu2.len; continue; }
        var al2 = clona(S.cur); al2.qta = al2.qta0 = piu2.n; al2.qtaDetta = al2.qtaDetta0 = true; if (!UGUALE[tok[i + 1 + piu2.len]]) { al2.mod = []; al2.note = []; } al2.dubbio = ""; al2.dubbi = []; al2.figlie = null; al2.daUna = false; al2.agg = al2.altra = true; al2.giudicata = al2.tagliata = al2.via = false; al2.gemella = al2.ecoTaglio = null; if (al2.gusti) al2.gusti = [];
        S.cur.aperto = false; fineRichiamo(); al2.da = i; al2.dopo = i + 1 + piu2.len; al2.seg = S.seg; S.nate.push(al2); S.natoA[i] = true; S.righe.push(al2); S.cur = al2; S.ultimaMod = null; S.resto = null; chiudiContesto(); S.attaccato = true; i += 1 + piu2.len; continue;
      }
      if (w === "altra" || w === "altro" || w === "altre" || w === "altri") { i++; continue; }
      if ((w === "la" || w === "il" || w === "lo" || w === "l'") && S.cur && S.cur.daUna && S.resto && S.resto.qta > 0 && S.righe.indexOf(S.resto) >= 0 && modificaA(i + 1, true)) {
        // «uno senza cipolla e la senza salsa»: è «l'altro senza salsa» sentito a metà
        S.cur.aperto = false; fineRichiamo(); S.cur = S.resto; S.resto = null; S.ultimaMod = null; chiudiContesto(); S.attaccato = true;
        i++; continue;
      }
      if (COLLA[w]) { i++; continue; }
      if (SEPARA[w]) {
        if (w === "anche" || w === "ancora" || w === "inoltre") S.anzi = false;                              // «anzi, anche una coca»: non sostituisce niente
        if ((w === "anche" || w === "ancora") && S.modo) { i++; continue; } // «con anche la bufala»: si resta dentro l'aggiunta
        chiudiContesto(); i++; continue;
      }
      if (w === "no") {
        // «una diavola, no, una capricciosa»: detto subito dopo una voce e subito prima di un'altra, è un ripensamento
        if (S.cur && S.cur.dopo === i && S.cur.seg === S.seg && NUM[tok[i + 1]] != null && eProdottoA(i + 2)) S.anzi = "no";
        else if (S.cur && tok[i - 1] === "|" && S.cur.seg === S.seg - 1 && !S.cur.giudicata && NUM[tok[i + 1]] != null && !opz.grezzo) {                      // «una coca | no una fanta»
          var dopo9 = scegli(trova(tok, i + 2), function (x) { return !x.soloIng; });
          if (dopo9 && (dopo9.v.cat === "bevanda") === (S.cur.cat === "bevanda") && S.righe.indexOf(S.cur) >= 0) S.anzi = "no";
        }
        var solaB = S.cur && S.cur.cat === "bevanda" && S.righe.indexOf(S.cur) >= 0 && S.cur.seg >= S.seg - 1 && !opz.grezzo ? scegli(trova(tok, i + 1), function (x) { return x.cat === "bevanda"; }) : null;
        if (solaB && solaB.v.n !== S.cur.n && (tok[i + 1 + solaB.len] === undefined || tok[i + 1 + solaB.len] === "|" || tok[i + 1 + solaB.len] === "grazie")) { S.eventi[i] = true; S.cur.n = solaB.v.n; S.cur.dubbio = ""; S.cur.dopo = null; sistemate(S.cur); i += 1 + solaB.len; continue; }
        S.dopoE = false; S.attaccato = false; i++; continue;
      }
      if (/^scus[ai]$/.test(w) && S.cur && S.cur.dopo === i && S.cur.seg === S.seg && NUM[tok[i + 1]] != null && eProdottoA(i + 2)) S.anzi = "scusa";
      if (RIEMPI[w]) {
        S.dopoE = false;
        if (!((w === "mi" || w === "ci") && METTI[tok[i + 1]])) S.attaccato = false; // «ci metti il cheddar» resta attaccato al prodotto
        i++; continue;
      }
      if (w === "persone" || w === "tavolo" || w === "tavoli" || PREZZI[w] || /^(centimetr[io]|centesimi|grad[io]|ann[io]|gramm[io]|ett[io]|chil[io]|litr[io]|mes[ei]|giorn[io]|settiman[ae]|volt[ae]|second[io]|spicchi|fette)$/.test(w)) S.qta = null;             // «un tavolo per quattro persone»
      if (TIPI[w] || SERVIZIO[w] || PREZZI[w]) { S.dopoE = false; S.attaccato = false; i++; continue; } // «naturale», «zero» da soli, senza una bibita prima: non vogliono dire niente
      senzaAVuoto();
      nonCapito(w);
      S.dopoE = false; S.attaccato = false;
      i++;
    }
    if (S.appenaNata) { S.appenaNata.dopo = tok.length; S.appenaNata = null; }
    senzaAVuoto(); conAVuoto();
    chiudiCategoria();
    lasciaInAttesa(); // modifiche rimaste senza un prodotto
    // (uso interno: le righe così come sono, prima di comporre i menù — serve a riconoscere la cassiera che ripete)
    if (opz.grezzo) return { righe: S.righe, ora: S.ora, oraTesto: S.oraTesto, nome: S.nome, nonCapito: S.nonCapito.map(function (x) { return x.t; }) };

    // «…e uno metà diavola e metà tonno», ed è rimasto come due pizze: metà e metà si fanno solo nel mezzo metro. Si ripassa la frase con «mezzo metro» al suo posto (30/12/2026)
    if (S.metaPerse.length && (opz.giro || 0) < 3) {
      var rif9 = metaPersa(tok, S.metaPerse, S.righe);
      if (rif9) return capisci("", { adesso: adesso, tok: rif9.tok, giro: (opz.giro || 0) + 1, ecoTolti: ecoTolti9, segni: opz.segni, ripete: ripete, cinque: cinqueB, vegB: vegB, strieB: strieB, saltataB: saltataB, diversiB: diversiB, sceltaB: sceltaB, fuoriB: fuoriB, soloFineB: soloFineB, metaB: metaB === true ? true : rif9.dubbio ? (metaB || []).concat([rif9.dubbio]) : metaB, paninoB: paninoB, quantePizze: quantePizze, altraOraB: altraOraB, zeroB: zeroB, rilette: ridette + S.rilette.length });
    }
    guardaRipetizioni(true);
    if (S.tagli.length && (opz.giro || 0) < 3) {
      var viaParole = {};
      S.tagli.forEach(function (t) { for (var q = t[0]; q < t[1]; q++) viaParole[q] = true; });
      // «senti, la pizza alla nutella la fate? | sì | allora una nutella e due margherite»: resta la prima, ma il numero l'ha detto la seconda volta: è ordinata, non era solo una domanda (30/12/2026: spariva)
      S.nate.forEach(function (r) {
        if (r.da == null || !viaParole[r.da] || !r.qtaDetta0 || r.cat === "menu") return;
        var o9 = S.righe.filter(function (x) { return x !== r && x.da != null && x.da < r.da && !viaParole[x.da] && !x.qtaDetta0 && x.n === r.n && x.cat === r.cat && x.qta === r.qta0 && x.mod.join() === r.mod.join(); })[0];
        if (o9 && !S.segni.some(function (g) { return g.riga === o9; })) S.segni.push({ riga: o9, n: r.qta0 });
      });
      var tolti9 = {}; Object.keys(ecoTolti9).forEach(function (k9) { tolti9[k9] = ecoTolti9[k9]; });
      S.nate.forEach(function (r) { if (r.eco9 && !r.mod.length && !r.note.length && !r.gusti && r.cat !== "menu") tolti9[r.cat + "|" + r.n] = (tolti9[r.cat + "|" + r.n] || 0) + r.qta0; });
      var segni = S.segni.filter(function (g) { return g.riga.da != null && !viaParole[g.riga.da] && S.righe.indexOf(g.riga) >= 0; }).map(function (g) { var da = 0; for (var q = 0; q < g.riga.da; q++) if (!viaParole[q]) da++; return { da: da, t: g.t, n: g.n, nome: g.nome }; });
      return capisci("", { adesso: adesso, tok: tok.filter(function (x, q) { return !viaParole[q]; }), giro: (opz.giro || 0) + 1, ecoTolti: tolti9, segni: segni, ripete: ripete, cinque: cinqueB, vegB: vegB, strieB: strieB, saltataB: saltataB, diversiB: diversiB, sceltaB: sceltaB, fuoriB: fuoriB, soloFineB: soloFineB, metaB: metaB, paninoB: paninoB, quantePizze: quantePizze, altraOraB: altraOraB, zeroB: zeroB, rilette: ridette + S.rilette.length });
    }
    // «una piadina cotto e fontina»: è la Primavera. Stessi ingredienti, tutti e solo quelli, di una piadina (o di un panino) col nome: si scrive quella, come la margherita con la salsiccia è una salsiccia
    S.righe.forEach(function (r) {
      if (!(r.cat === "piadina" && r.n === "PIADINA" || r.cat === "panino" && r.n === "PANINO") || !r.mod.length || !r.mod.every(function (m) { return /^\+ /.test(m); })) return;
      var suoi5 = r.mod.map(function (m) { return m.slice(2); }).sort().join("|"), R5 = ricette(), chi5 = Object.keys(R5).filter(function (k5) { return k5.indexOf(r.cat + "|") === 0 && R5[k5].length === r.mod.length && R5[k5].slice().sort().join("|") === suoi5; })[0]; if (!chi5) return;
      r.n = chi5.split("|")[1]; r.mod = []; if (r.dubbio === "quale panino?") { r.dubbio = ""; r.dubbi = (r.dubbi || []).filter(function (x) { return x !== "quale panino?"; }); }
    });
    // Riki e Viki all'orecchio sono la stessa parola: due righe con lo stesso nome («due Riki e una Riki») sono una e una, ma quale si chiede
    var rv5 = S.righe.filter(function (r) { return r.cat === "piadina" && /^[RV]IKI$/.test(r.n); });
    if (rv5.length === 2 && rv5[0].n === rv5[1].n && !rv5[0].mod.length && !rv5[1].mod.length) { rv5[1].n = rv5[0].n === "RIKI" ? "VIKI" : "RIKI"; rv5.forEach(function (r) { dubbio(r, "Riki, o Viki?"); }); }
    // «una piadina Fanci Fanci e una alla Nutella» sentito «…e nutella»: la Nutella su una piadina salata non ci va, è un'altra piadina
    var frase5 = " " + tok.join(" ") + " ";
    if (/ e (?:(?:alla|di) )?nutella /.test(frase5) && !/ (?:con|piu|ma|metti|mettici|aggiungi|aggiungici|la|di) nutella /.test(frase5.replace(/ e (?:alla|di) nutella /g, " "))) S.righe.slice().forEach(function (r) {
      var k5 = r.cat === "piadina" && r.n !== "PIADINA" && r.n !== "NUTELLA" ? r.mod.indexOf("+ NUTELLA") : -1; if (k5 < 0) return; r.mod.splice(k5, 1);
      var nu5 = { qta: 1, qtaDetta: false, n: "NUTELLA", cat: "piadina", reparto: "cucina", mod: [], note: [], gusti: null, dubbio: "", ing: false, aperto: false, da: r.da, seg: r.seg }; S.righe.splice(S.righe.indexOf(r) + 1, 0, nu5); dubbio(nu5, "un'altra piadina, vero?");
    });
    // «una piadina crudo e stracchino»: nella Crudo lo stracchino c'è già, non è un'aggiunta da pagare. La rucola non l'ha detta: si chiede
    if (!/ (?:piu|doppi[oa]|extra|tant[oa]|aggiunta(?: di)?|altr[oa]|molt[oa]|ancora) (?:(?:lo|la|il|del|della|dello|di) )?(?:stracchino|rucola|crudo|prosciutto|formaggi[o]?) /.test(frase5)) S.righe.forEach(function (r) {
      if (r.cat !== "piadina" || r.n !== "CRUDO") return; var ric5 = ricette()["piadina|CRUDO"] || [], gia5 = r.mod.filter(function (m) { return /^\+ /.test(m) && ric5.indexOf(m.slice(2)) >= 0; }); if (!gia5.length) return;
      r.mod = r.mod.filter(function (m) { return gia5.indexOf(m) < 0; }); gia5.forEach(function (m) { viaDubbio(r, m.slice(2) + ": c'è già"); }); var non5 = ric5.filter(function (x) { return x !== "CRUDO" && gia5.indexOf("+ " + x) < 0 && r.mod.indexOf("\u2212 " + x) < 0; }); if (non5.length) dubbio(r, "c'è anche " + non5.join(" e ").toLowerCase() + ": va bene?");
    });
    // «sei pizze: tre margherite, una wurstel…» sentito «sei bizzarre»: se le altre fanno proprio quel numero, erano le pizze da contare
    var biz5 = S.righe.filter(function (r) { return r.cat === "pizza"; }); if (biz5.length > 2 && biz5[0].n === "BIZZARRA" && biz5[0].qta >= 3 && biz5.slice(1).reduce(function (t, r) { return t + r.qta; }, 0) === biz5[0].qta) S.righe.splice(S.righe.indexOf(biz5[0]), 1);
    // «una pesca» detta da sola, senza aver parlato di tè o di bibite: forse è un frutto, o una chiacchiera (cassa, 30/12/2026)
    S.righe.forEach(function (r) { if (/^THE FREDDO/.test(r.n) && !/ (?:te|the|tea|estathe|esta|bere|bibit[ae]|coca|coche|cola|fanta|sprite|acqua|acque|lattin[ae]|bottigli[ae]|birr[ae]|menu) /.test(frase5) && !S.righe.some(function (x) { return x !== r && x.cat === "bevanda"; })) dubbio(r, "un tè?"); });
    var birraDaDire = S.righe.some(function (r) { return r.n === "BIRRA"; }), burgerDaDire = S.righe.some(function (r) { return r.n === "BURGER"; });
    burgerDetti(); birreDette();
    // «in menù con patatine? | sì, con patatine tutti e due»: sono la porzione, non una cosa da mettere dentro il burger (30/12/2026)
    S.righe.slice().forEach(function (r) {
      var k9 = r.cat === "burger" ? r.mod.indexOf("+ PATATINE") : -1; if (k9 < 0) return; r.mod.splice(k9, 1);
      if (!S.righe.some(function (x) { return x.n === "PATATE FRITTE"; })) S.righe.splice(S.righe.indexOf(r) + 1, 0, { qta: r.qta, qtaDetta: false, n: "PATATE FRITTE", cat: "fritto", reparto: "cucina", mod: [], note: [], gusti: null, dubbio: "", ing: false, aperto: false, da: r.da, seg: r.seg });
    });
    if (paninoB && !S.righe.some(function (r) { return r.cat === "menu" || r.n === "PATATE FRITTE"; })) { var ult9 = S.righe.filter(function (r) { return r.cat === "burger" || r.cat === "panino"; }).pop(); if (ult9) dubbio(ult9, "con le patatine, o solo panino?"); }
    // «un mezzo metro vecchia modena e quattro stagioni | poi un mezzo metro diavola e tonno | quindi sono due mezzi metri | sì»: è il conto di quelli già detti, non altri due.
    // Vale se il numero è proprio quello dei mezzi metri già descritti prima, e non è detto come un'aggiunta («e altri due mezzi metri») (31/12/2026)
    S.righe.slice().forEach(function (r) {
      if (!(r.n === "1/2 METRO" && r.gusti && !r.gusti.length && !r.divisi && r.qtaDetta0 && !r.agg && !r.altra && !r.mod.length && !r.note.length) || S.righe.indexOf(r) < 0) return;
      var gia9 = S.righe.slice(0, S.righe.indexOf(r)).filter(function (x) { return x.n === "1/2 METRO" && x.gusti && x.gusti.length; }).reduce(function (tt, x) { return tt + x.qta; }, 0);
      var p8 = r.da == null ? "" : " " + tok.slice(daPezzo(r.da), finoPezzo(r.da)).join(" ") + " ";
      if (gia9 > 0 && gia9 === r.qta && (r.qta >= 2 || / (?:quindi|allora|sono|totale|tutto|giusto|ripeto|confermo|ricapitolando) /.test(p8))) S.righe.splice(S.righe.indexOf(r), 1);
    });
    var metri9 = S.righe.filter(function (r) { return r.n === "1/2 METRO" && r.gusti && !r.gusti.length && !r.divisi; });
    if (metri9.length) {
      var pieni9 = S.righe.filter(function (r) { return r.n === "1/2 METRO" && r.gusti && r.gusti.length; });
      var contati9 = metri9.filter(function (r) { return r.qtaDetta0; });
      metri9.forEach(function (r, k) {
        var p9 = " " + tok.slice(daPezzo(r.da), finoPezzo(r.da)).join(" ") + " ";
        if (/ quant[oaei] /.test(p9) || (!r.qtaDetta0 && (pieni9.length || contati9.length || metri9.length > k + 1))) S.righe.splice(S.righe.indexOf(r), 1);
      });
    }
    // «volevo ordinare tre pizze e un panino | sì, dimmi pure | … | un dodi burger senza pancetta»: il panino di prima era l'annuncio, poi dice qual è (30/12/2026)
    S.righe.filter(function (r) { return r.n === "PANINO" && r.dubbio === "quale panino?" && !r.mod.length && r.da != null; }).forEach(function (g) {
      var fine9 = finoPezzo(g.da), dopo9 = S.righe.filter(function (x) { return x !== g && (x.cat === "burger" || (x.cat === "panino" && x.n !== "PANINO")) && x.da > fine9; }), tot9 = 0; dopo9.forEach(function (x) { tot9 += x.qta; });
      if (tot9 >= g.qta) S.righe.splice(S.righe.indexOf(g), 1);
    });
    // «sì, in anna… | una porzione | per che ora»: il nome del fritto non si è capito («i nuggets»), ma una porzione di qualcosa l'ha chiesta: non si perde, si chiede (cassa, 30/12/2026)
    S.porzioni.forEach(function (p) {
      if (S.righe.some(function (r) { return r.cat === "fritto" && r.seg != null && Math.abs(r.seg - p.seg) <= 2; })) return;
      var dopo9 = []; for (var q9 = p.da + 1; q9 < tok.length && tok[q9] !== "|"; q9++) dopo9.push(tok[q9]);
      var poi9 = tok.slice(p.da + 1).join(" ").split("|").slice(1, 3).join(" ");
      if (/(?:^| )(?:pizz[ae]|person[ae]|grand[ei]|piccol[ei]|abbondant[ei]|o|oppure|meta|metro|quant[ei]|quanto)(?: |$)/.test(dopo9.join(" ")) || /(?:^| )(?:no|non|niente|finit[aoei]|lascia)(?: |$)/.test(poi9) || dopo9.length > 5) return;
      var dove9 = S.righe.length; for (q9 = 0; q9 < S.righe.length; q9++) if (S.righe[q9].da != null && S.righe[q9].da > p.da) { dove9 = q9; break; }
      S.righe.splice(dove9, 0, { qta: p.qta, qtaDetta: true, n: "FRITTO", cat: "fritto", reparto: "cucina", mod: [], note: [], dubbio: "quale fritto?", ing: false, seg: p.seg });
    });
    // «due bottiglia d'acqua»: così non lo dice nessuno, o erano due bottiglie o una bottiglia (30/12/2026)
    S.righe.forEach(function (r) { var nb = r.cat === "bevanda" && r.da != null ? tok[r.da] : ""; if (nb && NUM[nb] >= 2 && r.qta === NUM[nb] && tok[r.da + 1] === "bottiglia" && tok.join(" ").indexOf(nb + " bottiglie") < 0) dubbio(r, "una, o " + nb + "?"); });
    // «coca normale o zero?», e la risposta non si è sentita
    sceltaB.forEach(function (d) { var r9 = S.righe.filter(function (r) { return d.di === "pizza" ? r.cat === "pizza" : d.di.indexOf(r.n) >= 0; }).pop(); if (r9) dubbio(r9, d.t); });
    // i numeri che nel riepilogo non tornavano, e le cose dette solo lì
    diversiB.forEach(function (d) {
      var r9 = S.righe.filter(function (r) { return d.nomi.indexOf(r.n) >= 0 && r.cat !== "menu"; }), tot9 = r9.reduce(function (a, r) { return a + r.qta; }, 0); if (!r9.length || tot9 === d.n) return;
      var sua9 = r9.filter(function (r) { return r.qta === d.era; })[0] || r9[0], eco9 = ecoTolti9[sua9.cat + "|" + sua9.n] || 0;
      // quella tolta perché ripetuta era in più davvero: col suo numero il conto di lei torna (31/12/2026)
      if (eco9 && tot9 + eco9 === d.n && !sua9.mod.length && !sua9.gusti) { sua9.qta = sua9.qta0 = sua9.qta + eco9; sua9.qtaDetta = sua9.qtaDetta0 = true; return; }
      segna(sua9, "nel riepilogo " + d.n + ": quante sono?");
    });
    soloFineB.forEach(function (d) { S.righe.forEach(function (r) { if (d.indexOf(r.n) >= 0 && !(r.dubbi || []).length) dubbio(r, "detta solo nel riepilogo"); }); });
    if (zeroB === "zero") S.righe.forEach(function (r) { if (r.n === "COCA ZERO" || r.n === "COCA COLA") dubbio(r, "zero, o normale?"); });
    if (zeroB === "light") S.righe.forEach(function (r) { if (r.n === "COCA ZERO") dubbio(r, "ha detto light: va bene la zero?"); });
    if (zeroB === "altre" && S.righe.some(function (r) { return r.n === "COCA ZERO"; })) S.righe.forEach(function (r) { if (r.n === "COCA COLA") dubbio(r, r.qta > 1 ? "altre, o sono le zero?" : "un'altra, o \u00e8 la zero?"); });
    if (vegB) S.righe.forEach(function (r) { if (r.n === "VERDURE GRIGLIATE") dubbio(r, "ha detto \u00abvegetariana\u00bb: \u00e8 questa?"); });
    if (saltataB) { var salt9 = S.righe.filter(function (r) { return saltataB.indexOf(r.n) >= 0 && r.cat !== "menu"; }); if (salt9.length === 1 && S.righe.filter(function (r) { return r.cat !== "menu" && r.cat !== "bevanda"; }).length > 2 && !(salt9[0].dubbi || []).length) dubbio(salt9[0], "rileggendo non l'ha detta: c'\u00e8?"); }
    if (metaB) S.righe.forEach(function (r) { if (r.cat === "mezzometro" && (metaB === true || metaB.indexOf((r.gusti || []).map(function (g) { return g.n; }).join("+")) >= 0)) dubbio(r, "mezzo metro, o pizza met\u00e0 e met\u00e0?"); });
    if (strieB) S.righe.forEach(function (r) { if (r.n === "STRIA" && r.qta === 1 && !r.mod.length && !r.note.length) dubbio(r, "stria o sprite?"); });
    if (cinqueB) S.righe.forEach(function (r) { if (r.n === "CHICKEN BURGER" && !r.qtaDetta) dubbio(r, "uno, o cinque burger?"); });
    // «la gustosa», detta una volta sola, con l'articolo e senza «vorrei»: spesso è una domanda che l'orecchio ha preso a metà. Due in fila («la diavola e la capricciosa») sono un ordine
    S.righe.forEach(function (r) {
      // «tre margherite e una diavola | poi margherita»: detta ancora da sola, senza numero (spesso è «togli una margherita» sentito male): si chiede
      // «una crudo e rucola e wurstel e patatine» (l'orecchio perde il «una»): due pizze note in fila, o tutto sopra una? E le verdure grigliate dopo una coppia
      if (r.cat === "piadina" && r.n === "PIADINA" && !r.dubbio && !(r.dubbi || []).length) { var agg21 = r.mod.filter(function (x) { return /^\+ /.test(x); }).map(function (x) { return x.slice(2); }), u21 = agg21.length; if (u21 >= 3 && (agg21[u21 - 1] === "VERDURE GRIGLIATE" || u21 >= 4 && COPPIE9.indexOf([agg21[u21 - 2], agg21[u21 - 1]].sort().join("+")) >= 0)) dubbio(r, (agg21[u21 - 1] === "VERDURE GRIGLIATE" ? "" : agg21[u21 - 2] + " E ") + agg21[u21 - 1] + ": in pi\u00f9, o \u00e8 un'altra?"); }
      if (r.cat === "pizza" && !r.dubbio && !(r.dubbi || []).length && !r.gusti) { var agg19 = r.mod.filter(function (x) { return /^\+ /.test(x); }).map(function (x) { return x.slice(2).replace(/^(?:DOPPI|TANT|POC|MOLT)\S+ /, ""); }), cop19 = function (x, y) { return COPPIE9.indexOf([x, y].sort().join("+")) >= 0; }, primo19 = agg19.findIndex(function (x) { return cop19(r.n, x) || (COPPIE_NOTE[r.n] || "").split(" ").indexOf(x) >= 0; });
        if (primo19 >= 0 && agg19.length >= 2) { var altre19 = agg19.filter(function (x, i) { return i !== primo19; }), due19 = altre19.indexOf("VERDURE GRIGLIATE") >= 0 ? "VERDURE GRIGLIATE" : ""; for (var q19 = 0; q19 + 1 < altre19.length && !due19; q19++) if (cop19(altre19[q19], altre19[q19 + 1])) due19 = altre19[q19] + " E " + altre19[q19 + 1]; if (due19) dubbio(r, due19 + ": in pi\u00f9, o \u00e8 un'altra?"); } }
      if (r.senzaNumero && !r.mod.length && !r.note.length && !r.dubbio && !(r.dubbi || []).length && S.righe.some(function (x) { return x !== r && x.n === r.n && x.cat === r.cat && x.qta > 1 && !x.gusti && x.seg < r.seg; })) dubbio(r, "un'altra?");
      if (r.artSolo && !r.confermata && !r.mod.length && !r.note.length && !S.righe.some(function (x) { return x !== r && x.conArt === r.conArt; })) dubbio(r, "la vuole, o chiedeva?");
    });
    // «due mezzi metri, uno margherita»: dell'altro non ha detto i gusti
    S.righe.slice().forEach(function (r) { if (r.divisi > 0) S.righe.splice(S.righe.indexOf(r) + 1, 0, { qta: r.divisi, qtaDetta: true, n: r.n, cat: r.cat, reparto: r.reparto, mod: [], note: [], gusti: [], dubbio: "", ing: false }); });
    // detta apposta in più, o per un'altra persona: la schermata non la scambia per una rilettura
    S.righe.forEach(function (r) { if (r.altra || (r.da != null && altraPersona(r) && S.righe.some(function (x) { return x !== r && x.n === r.n && x.cat === r.cat && x.da < r.da; }))) r.inPiu = true; });
    // «sei mozzarelline», «una da sei di crocchette»: sei porzioni, o i pezzi di una?
    S.righe.forEach(function (r) { if (/^(MOZZARELLINE FRITTE|CROCCHETTE DI PATATE|NUGGETS|ANELLI DI CIPOLLA|ALETTE DI POLLO ALLA PAPRICA)$/.test(r.n) && r.qtaDetta && r.qta >= 5) dubbio(r, r.qta + " porzioni, o i pezzi?"); });
    var daParte = mettiDaParte();
    // «dodici margherite, quattro col salamino e quattro con le patatine»: fra le dodici, o in più? Se ha detto quante sono in tutto lo decide il conto; se no si chiede (30/12/2026: ne spariva otto, zitto)
    S.righe.forEach(function (r) {
      if (r.cat !== "pizza" || !r.figlie) return; var f9 = r.figlie.filter(function (x) { return S.righe.indexOf(x) >= 0; }), s9 = f9.reduce(function (t, x) { return t + x.qta; }, 0), altra9 = f9.filter(function (x) { return x.n !== r.n || x.mod.some(function (m) { return /^\+ /.test(m); }); }); if (!s9) return;
      var tot9 = S.righe.reduce(function (t, x) { return t + (x.cat === "pizza" || x.cat === "calzone" ? x.qta : 0); }, 0);
      if (quantePizze && tot9 !== quantePizze) { if (tot9 + s9 === quantePizze) { r.qta += s9; r.figlie = null; f9.forEach(function (x) { x.dubbi = (x.dubbi || []).filter(function (d) { return !/^\u00e8 una delle/.test(d); }); if (/^\u00e8 una delle/.test(x.dubbio || "")) x.dubbio = x.dubbi.join("; "); }); } return; }
      if (!quantePizze && !r.daUna && !r.mod.length && !r.note.length && !f9.some(function (x) { return x.diCui; }) && altra9.length === f9.length && f9.some(function (x) { return x.qta >= 2; }) && !f9.some(function (x) { return /una delle/.test((x.dubbi || []).join(" ") + (x.dubbio || "")); })) dubbio(r, "in tutto " + (r.qta + s9) + ", o " + (r.qta + s9) + " pi\u00f9 " + (s9 === 1 ? "un'altra" : "altre " + s9) + "?");
    });
    // «volevo prenotare quattro pizze…», «dieci pizze, per che ora?»: se qui il conto non torna ne manca una, o ce n'è una di troppo. Non passa in silenzio (30/12/2026)
    if (quantePizze) {
      // «…due tonno, una vegetariana e una patatine»: se i conti tornano con la patatine, è la pizza (30/12/2026)
      var pt9 = S.righe.filter(function (r) { return r.n === "PATATE FRITTE" && (r.dubbi || []).indexOf("PATATINE: porzione o pizza?") >= 0; }), pz9 = S.righe.reduce(function (t, r) { return t + (r.cat === "pizza" || r.cat === "calzone" ? r.qta : 0); }, 0);
      if (pt9.length && pz9 + pt9.reduce(function (t, r) { return t + r.qta; }, 0) === quantePizze) pt9.forEach(function (r) { r.n = "PATATINE"; r.cat = "pizza"; r.reparto = "pizzeria"; r.ing = true; r.dubbi = r.dubbi.filter(function (x) { return x !== "PATATINE: porzione o pizza?"; }); if (r.dubbio) r.dubbio = r.dubbio === "PATATINE: porzione o pizza?" ? "" : r.dubbio; });
      var soloPz = S.righe.filter(function (r) { return r.cat === "pizza"; }), quanteNe = function (l) { return l.reduce(function (t, r) { return t + r.qta; }, 0); }, conCalz = S.righe.filter(function (r) { return r.cat === "pizza" || r.cat === "calzone"; }), mangiare = S.righe.filter(function (r) { return /^(?:pizza|calzone|piadina|panino|burger)$/.test(r.cat); });
      if (soloPz.length && !S.righe.some(function (r) { return r.cat === "mezzometro"; }) && [quanteNe(soloPz), quanteNe(conCalz), quanteNe(mangiare), quanteNe(conCalz.concat(S.righe.filter(function (r) { return r.cat === "piadina"; })))].indexOf(quantePizze) < 0 && !conCalz.some(function (r) { return /altra|ripetut|quante|togli|tolta|riepilogo|in tutto|porzion/.test((r.dubbi || []).join(" ") + " " + (r.dubbio || "")); })) dubbio(soloPz[soloPz.length - 1], "ha detto " + quantePizze + " pizze, qui sono " + quanteNe(conCalz) + ": manca qualcosa?");
    }
    S.righe = componiMenu(S.righe);
    allergieB.forEach(function (w) { if (S.allergie.indexOf(w) < 0 && !S.righe.some(function (r) { return r.mod.concat(r.note).some(function (x) { return x.indexOf(w.toUpperCase()) >= 0; }); })) S.allergie.push(w); });
    if (S.allergie.length) avviso("Ha parlato di allergie o intolleranze (" + S.allergie.join(", ") + "): chiedi bene prima di confermare.");

    if (/ (?:solo|solamente|soltanto) (?:con |col |il )*pane | pane (?:e )?carne /.test(" " + tok.join(" ") + " ")) S.righe.forEach(function (r) { if (r.cat !== "pizza" && r.mod.indexOf("+ PANE") >= 0) r.mod = r.mod.filter(function (m) { return m !== "+ PANE"; }); });      // «solo pane, carne e formaggio»: nel panino il pane c'è sempre
    // «una boscaiola senza porcini, con i funghi normali»: per la lingua «funghi» lì vuol dire porcini, e si annullavano (30/12/2026)
    var tt14 = " " + tok.join(" ") + " "; if (/ porcini /.test(tt14) && (/ senza (?:i )?(?:funghi )?porcini (?:(?!\||una |due )\S+ ){0,3}?(?:con |e )(?:i |dei )?funghi (?!porcini)/.test(tt14) || / funghi (?:normali |freschi )?al posto dei (?:funghi )?porcini /.test(tt14))) S.righe.forEach(function (r) { var ric14 = r.gusti ? null : ricettaDi(r); if (ric14 && ric14.indexOf("PORCINI") >= 0 && ric14.indexOf("FUNGHI") < 0 && (r.mod.indexOf("\u2212 PORCINI") >= 0 || !r.mod.some(function (m) { return /FUNGHI|PORCINI/.test(m); })) && r.mod.indexOf("+ FUNGHI") < 0) { if (r.mod.indexOf("\u2212 PORCINI") < 0) r.mod.push("\u2212 PORCINI"); r.mod.push("+ FUNGHI"); } });
    // «una tonno senza cipolla e una tonno con cipolla»: nella tonno la cipolla non c'è, lo dice solo per distinguerle. Niente domanda
    S.righe.forEach(function (r) { var ric7 = r.gusti ? null : ricettaDi(r); if (!ric7) return; r.mod = r.mod.filter(function (m) { if (!/^\u2212 /.test(m) || ric7.indexOf(m.slice(2)) >= 0) return true; var che7 = m.slice(2); if (!S.righe.some(function (x) { return x !== r && x.n === r.n && x.cat === r.cat && x.mod.indexOf("+ " + che7) >= 0; })) return true;
      var via7 = function (d) { return d.indexOf(che7 + ": non c'\u00e8") !== 0; }; if (r.dubbi) r.dubbi = r.dubbi.filter(via7); if (r.dubbio) r.dubbio = r.dubbio.split("; ").filter(via7).join("; "); return false; }); });
    S.righe.forEach(function (r) {
      if (r.gusti && !r.gusti.length) r.dubbio = r.dubbio || "con che gusti?";
      if (r.dubbi && r.dubbi.length) r.dubbio = (r.dubbio ? [r.dubbio] : []).concat(r.dubbi).join("; ");
      delete r.aperto; delete r.frazioni; delete r.forma; delete r.per; delete r.dubbi; delete r.daUna; delete r.quanteNonDette;
      if (!r.inPiu) delete r.inPiu;
      delete r.da; delete r.dopo; delete r.seg; delete r.qta0; delete r.qtaDetta0; delete r.agg; delete r.figlie; delete r.via; delete r.altra; delete r.contate; delete r.corretta; delete r.segC;
      delete r.lontana; delete r.volte; delete r.pos; delete r.soloPanino;
      delete r.giudicata; delete r.tagliata; delete r.gemella; delete r.ecoTaglio; delete r.conUna; delete r.normali; delete r.divisi; delete r.artSolo; delete r.conArt; delete r.confermata;
    });
    // «una alle verdure | con cosa? | verdure grigliate»: lo spiega, non le aggiunge due volte
    S.righe.forEach(function (r) { if (r.n === "VERDURE GRIGLIATE") r.mod = r.mod.filter(function (x) { return x !== "+ VERDURE GRIGLIATE"; }); });
    // «un dodi in menù con patatine senza sale»: il sale è delle patatine, non del burger
    S.righe.forEach(function (r, k) { if (r.cat !== "burger" || !r.mod.some(function (x) { return / SALE$/.test(x); })) return; var fr = S.righe.slice(k + 1).filter(function (x) { return x.cat === "fritto"; })[0]; if (!fr) return; fr.mod = fr.mod.concat(r.mod.filter(function (x) { return / SALE$/.test(x); })); r.mod = r.mod.filter(function (x) { return !/ SALE$/.test(x); }); });
    if (pieni && !S.ora && S.righe.length) avviso("Siete pieni fino alle " + pieni + ": per che ora?");
    // «una patatine» nel riepilogo, e in ordine c'è già la pizza con le patatine: è quella
    S.righe.slice().forEach(function (r) { if (r.n === "PATATE FRITTE" && (r.dubbio || "").indexOf("detta solo nel riepilogo") >= 0 && S.righe.some(function (x) { return x.cat === "pizza" && x.qta === r.qta && (x.n === "PATATINE" || (x.n === "MARGHERITA" && x.mod.length === 1 && x.mod[0] === "+ PATATINE")); })) S.righe.splice(S.righe.indexOf(r), 1); });
    if (altraOraB === "dieci" && S.oraDetta && S.oraDetta.minuti && !S.oraAltra) S.oraAltra = "22:00";
    return {
      pieni: pieni, righe: S.righe, ora: S.ora, oraTesto: S.oraTesto, nome: S.nome, nomeChiesto: S.nomeChiesto && !S.nome,
      avvisi: S.avvisi, nonCapito: S.nonCapito.map(function (x) { return x.t; }),
      forse: daParte.map(function (r) { return { n: r.n, cat: r.cat, reparto: r.reparto, qta: 1, rumore: !!SOSPETTI[r.n] }; }),
      oraAltra: S.oraAltra && S.oraAltra !== S.ora ? S.oraAltra : "",
      riletto: S.righe.length > 0 && (ridette + S.rilette.length) * 2 > S.righe.filter(function (r) { return r.cat !== "menu"; }).length      // la ragazza ha ripetuto l'ordine, o almeno più di metà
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

  // Come si scrive la riga: «margherita con la salsiccia» è una SALSICCIA (regola di Dorjan del 29/12/2026, in lingua.js). capisci() rende le righe come sono state
  // dette, perché la schermata ci mette sopra i tocchi della ragazza; tutto quello che si legge o si stampa passa da qui.
  function vera(r) { return (L.partiDa && L.partiDa(r)) || r; }

  // Ritorna i blocchi della comanda: [{ id, titolo, righe: [{ tipo: "voce"|"mod"|"insieme", testo, qta, dubbio }] }]
  function comanda(c0) {
    var blocchi = [], c = { righe: c0.righe.map(vera) };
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
        // una pizza senza pomodoro in cucina si chiama «bianca»: così la scrivono le ragazze su DISH (comanda vera del 29/12/2026). Sta per prima: è la base
        var bianca = (r.cat === "pizza" || r.cat === "calzone") && r.mod.indexOf(MENO + " POMODORO") >= 0;
        if (bianca) righe.push({ tipo: "mod", testo: "BIANCA" });
        r.mod.forEach(function (x) { if (!bianca || x !== MENO + " POMODORO") righe.push({ tipo: "mod", testo: x }); });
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
    var v = c.righe.map(vera).map(function (r) {
      var extra = [];
      if (r.gusti) r.gusti.forEach(function (g, gi) { extra.push((gi + 1) + "\u00b0 " + g.n); g.mod.forEach(function (x) { extra.push((gi + 1) + "\u00b0 " + x); }); });
      extra = extra.concat(r.mod, r.note);
      return r.qta + " " + nomeInComanda(r) + (extra.length ? " [" + extra.join(", ") + "]" : "") + (r.dubbio ? " ?" : "");
    });
    return v.join("; ") + " | " + (c.oraTesto || "-") + " | " + (c.nome || "-");
  }

  var C = { capisci: capisci, comanda: comanda, intestazione: intestazione, testo: testo, riassunto: riassunto, leggiOra: leggiOra, vera: vera };
  if (typeof module !== "undefined" && module.exports) module.exports = C;
  else root.DodiCervello = C;
})(typeof self !== "undefined" ? self : this);
