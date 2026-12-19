/* Dodi voce — la lingua dell'agente della cassa.
   Qui c'è TUTTO e SOLO quello che l'agente sa: il menu di Pizza da Dodi, le modifiche e i modi di dire
   di un ordine al telefono. Non sa altro. Per insegnargli una cosa nuova si aggiunge una riga qui.

   Regole per chi modifica:
   - "n" è il nome come esce in comanda (uguale a DISH); "d" sono i modi in cui si dice a voce.
   - Una forma con "+" davanti è un plurale ("+margherite").
   - Una forma con "~" davanti è un modo in cui l'orecchio sbaglia spesso ("~formaggi" quando perde «quattro»):
     il cervello la capisce lo stesso, ma all'orecchio non viene insegnata.
   - Ogni parola deve essere fra quelle che l'orecchio conosce: lo controlla la prova automatica (prove/lingua.test.js).
   - Se una parola non c'è (nomi inventati come «Redolo»), si scrive come la sente l'orecchio: «burger edolo». */
(function (root) {
  "use strict";

  var VERSIONE = "lingua-dodi-3";

  // ---------- menu ----------
  // reparto: pizzeria | cucina | conto (non stampa). peso: quanto spesso si ordina (serve all'orecchio).

  // Pizze con un nome proprio.
  var PIZZE = [
    { n: "MARGHERITA", d: ["margherita", "+margherite"], peso: 10 },
    { n: "MARINARA", d: ["marinara", "+marinare"], peso: 2 },
    { n: "BIANCA", d: ["bianca", "+bianche"], peso: 2 },
    { n: "ROSSA", d: ["rossa", "+rosse"], peso: 2 },
    { n: "STRIA", d: ["stria", "+strie"], peso: 2 },
    { n: "DIAVOLA", d: ["diavola"], peso: 5 },
    { n: "CAPRICCIOSA", d: ["capricciosa", "+capricciose"], peso: 4 },
    { n: "4 FORMAGGI", d: ["quattro formaggi", "~formaggi", "~quarto formaggi"], peso: 4 },
    { n: "4 STAGIONI", d: ["quattro stagioni", "~quarto stagioni"], peso: 3 },
    { n: "5 STAGIONI", d: ["cinque stagioni"], peso: 1 },
    { n: "AMATRICE", d: ["amatrice", "amatriciana"], peso: 1 },
    { n: "AMMUTTA MUDICA", d: ["muta modica", "a muta modica", "motta modica", "muta mollica"], peso: 1 },
    { n: "ATOMICA", d: ["atomica", "+atomiche"], peso: 1 },
    { n: "BIZZARRA", d: ["bizzarra", "+bizzarre"], peso: 1 },
    { n: "BOSCAIOLA", d: ["boscaiola"], peso: 2 },
    { n: "CIME DI RAPA E ACCIUGHE", d: ["cime di rapa e acciughe"], peso: 1 },
    { n: "CONTADINA", d: ["contadina"], peso: 1 },
    { n: "GAGLIARDA", d: ["gagliarda"], peso: 1 },
    { n: "GUSTOSA", d: ["gustosa"], peso: 1 },
    { n: "MAGISTRALE", d: ["magistrale"], peso: 1 },
    { n: "MEDITERRANEA", d: ["mediterranea"], peso: 1 },
    { n: "MEXICANA", d: ["mexicana", "messicana"], peso: 1 },
    { n: "MILLE GUSTI", d: ["mille gusti"], peso: 1 },
    { n: "NAPOLI", d: ["napoli"], peso: 2 },
    { n: "NORD PADANA", d: ["nord padana"], peso: 1 },
    { n: "PORCELLINO", d: ["porcellino"], peso: 1 },
    { n: "PORCELLONE", d: ["porcellone"], peso: 1 },
    { n: "PUGLIESE", d: ["pugliese"], peso: 1 },
    { n: "PUTTANESCA", d: ["puttanesca"], peso: 1 },
    { n: "REGINA BUFALA", d: ["regina bufala"], peso: 1 },
    { n: "REGINA MARGHERITA", d: ["regina margherita"], peso: 1 },
    { n: "RUSTICA", d: ["rustica"], peso: 1 },
    { n: "SEGRETA", d: ["segreta"], peso: 1 },
    { n: "SICILIANA", d: ["siciliana"], peso: 1 },
    { n: "TONI", d: ["toni"], peso: 1 },
    { n: "VECCHIA MODENA", d: ["vecchia modena"], peso: 1 },
    { n: "VERDURE GRIGLIATE", d: ["verdure grigliate", "verdure"], peso: 2, agg: "VERDURE GRIGLIATE" },
    { n: "ZOLA E NOCI", d: ["zola e noci", "gorgonzola e noci"], peso: 1 },
    { n: "ZOLA E SALAMINO", d: ["zola e salamino", "gorgonzola e salamino"], peso: 1 },
    { n: "CALZONE", d: ["calzone", "+calzoni"], peso: 2, cat: "calzone", m: true },
    { n: "CALZONE FARCITO", d: ["calzone farcito"], peso: 1, cat: "calzone", m: true }
  ];

  // Pizze che si chiamano come l'ingrediente (margherita + quello): valgono anche come aggiunta.
  // "agg" è il nome quando è un'aggiunta, se diverso da quello della pizza.
  var PIZZE_INGREDIENTE = [
    { n: "COTTO", d: ["prosciutto cotto", "prosciutto", "cotto"], peso: 5 },
    { n: "CRUDO", d: ["prosciutto crudo", "crudo"], peso: 3 },
    { n: "SALSICCIA", d: ["salsiccia", "+salsicce"], peso: 6 },
    { n: "WURSTEL", d: ["wurstel", "würstel"], peso: 4 },
    { n: "PATATINE", d: ["patatine"], peso: 4 },
    { n: "FUNGHI", d: ["funghi"], peso: 4 },
    { n: "TONNO", d: ["tonno"], peso: 3 },
    { n: "CIPOLLA", d: ["cipolla", "cipolle"], peso: 3 },
    { n: "BUFALA", d: ["bufala", "mozzarella di bufala"], peso: 3 },
    { n: "GORGONZOLA", d: ["gorgonzola", "zola"], peso: 2, agg: "ZOLA" },
    { n: "SPECK", d: ["speck"], peso: 2 },
    { n: "PANCETTA", d: ["pancetta"], peso: 2 },
    { n: "ACCIUGHE", d: ["acciughe", "alici"], peso: 1 },
    { n: "CARCIOFI", d: ["carciofi", "carciofini"], peso: 1 },
    { n: "CIME DI RAPA", d: ["cime di rapa"], peso: 1 },
    { n: "MELANZANE", d: ["melanzane"], peso: 1 },
    { n: "NOCI", d: ["noci"], peso: 1 },
    { n: "OLIVE", d: ["olive"], peso: 1 },
    { n: "POMODORINI", d: ["pomodorini"], peso: 1 },
    { n: "PORCINI", d: ["funghi porcini", "porcini"], peso: 1 },
    { n: "RADICCHIO", d: ["radicchio"], peso: 1 },
    { n: "RUCOLA", d: ["rucola"], peso: 2 },
    { n: "SALMONE", d: ["salmone"], peso: 1 },
    { n: "SPINACI", d: ["spinaci"], peso: 1 },
    { n: "STRACCHINO", d: ["stracchino"], peso: 1 },
    { n: "ZUCCHINE", d: ["zucchine", "zucchini"], peso: 1 }
  ];

  // Solo aggiunte o tolte (non sono pizze).
  var INGREDIENTI = [
    { n: "MOZZARELLA", d: ["mozzarella"], peso: 4 },
    { n: "POMODORO", d: ["pomodoro"], peso: 4 },
    { n: "SALAME PICCANTE", d: ["salame piccante", "salamino piccante", "salamino"], peso: 2, pizza: "DIAVOLA" },
    { n: "GRANA", d: ["grana", "parmigiano"], peso: 2 },
    { n: "GRANA SCAGLIE", d: ["scaglie di grana", "grana a scaglie"], peso: 1 },
    { n: "PROVOLA", d: ["provola"], peso: 1 },
    { n: "ACETO BALSAMICO", d: ["aceto balsamico", "balsamico"], peso: 1 },
    { n: "AGLIO", d: ["aglio"], peso: 1 },
    { n: "CAPPERI", d: ["capperi"], peso: 1 },
    { n: "ORIGANO", d: ["origano"], peso: 2 },
    { n: "PANNA", d: ["panna"], peso: 1 },
    { n: "PEPERONCINO", d: ["peperoncino"], peso: 1 },
    { n: "PEPERONI", d: ["peperoni"], peso: 2 },
    { n: "UOVA", d: ["uovo", "uova"], peso: 1 },
    { n: "BASILICO", d: ["basilico"], peso: 1 },
    { n: "FRIARIELLI", d: ["friarielli"], peso: 1 },
    { n: "FONTINA", d: ["fontina"], peso: 1 },
    { n: "SCAMORZA", d: ["scamorza"], peso: 1 },
    { n: "POMODORI SECCHI", d: ["pomodori secchi"], peso: 1 },
    { n: "PHILADELPHIA", d: ["philadelphia"], peso: 1 },
    { n: "MAIONESE", d: ["maionese"], peso: 2 },
    { n: "KETCHUP", d: ["ketchup"], peso: 2 },
    { n: "CHEDDAR", d: ["cheddar"], peso: 2 },
    { n: "BACON", d: ["bacon"], peso: 2 },
    { n: "INSALATA", d: ["insalata"], peso: 2 },
    { n: "SALSA", d: ["salsa", "salse"], peso: 2 },
    { n: "SALSA PICCANTE", d: ["salsa piccante"], peso: 1 },
    { n: "SALSA BARBECUE", d: ["salsa barbecue", "barbecue"], peso: 1 },
    { n: "OLIO PICCANTE", d: ["olio piccante"], peso: 1 },
    { n: "NUTELLA", d: ["nutella"], peso: 1 },
    { n: "CIPOLLA CARAMELLATA", d: ["cipolla caramellata"], peso: 1 },
    { n: "DOPPIA CARNE", d: ["doppia carne", "doppio hamburger"], peso: 1, intera: true }
  ];

  var BURGER = [
    { n: "DODI BURGER", d: ["dodi burger", "dodi"], peso: 8 },
    { n: "CHICKEN BURGER", d: ["chicken burger", "chicken"], peso: 5 },
    { n: "CLASSIC BURGER", d: ["classic burger", "classic"], peso: 3 },
    { n: "BURGERREDOLO", d: ["burger edolo", "burger re dolo", "edolo"], peso: 3 },
    { n: "VEGGIE BURGER", d: ["veggie burger", "burger vegetariano"], peso: 1 }
  ];

  var FRITTI = [
    { n: "PATATE FRITTE", d: ["patate fritte", "patatine fritte"], peso: 8, f: true },
    { n: "NUGGETS", d: ["nuggets", "nuggets di pollo", "nugget"], peso: 3 },
    { n: "MOZZARELLINE FRITTE", d: ["mozzarelline fritte", "mozzarelline"], peso: 2, f: true },
    { n: "ANELLI DI CIPOLLA", d: ["anelli di cipolla"], peso: 2 },
    { n: "CROCCHETTE DI PATATE", d: ["crocchette di patate", "crocchette"], peso: 2, f: true },
    { n: "ALETTE DI POLLO ALLA PAPRICA", d: ["alette di pollo alla paprica", "alette di pollo", "alette"], peso: 1, f: true }
  ];

  // Le piadine con nome valgono solo dopo la parola «piadina».
  var PIADINE = [
    { n: "CRUDO", d: ["crudo"], peso: 3 }, { n: "CAPRESE", d: ["caprese"], peso: 2 }, { n: "MODENA", d: ["modena"], peso: 1 },
    { n: "SAGRA", d: ["sagra"], peso: 1 }, { n: "PRIMAVERA", d: ["primavera"], peso: 1 }, { n: "DODI", d: ["dodi"], peso: 2 },
    { n: "SHERYL", d: ["sheryl"], peso: 1 }, { n: "NEELA", d: ["nela", "nilla"], peso: 1 }, { n: "TERZ", d: ["terzo", "terzi"], peso: 1 },
    { n: "LOLLO", d: ["lollo"], peso: 1 }, { n: "DEP", d: ["dep"], peso: 1 }, { n: "FILLO", d: ["fillo"], peso: 1 },
    { n: "FANCI-FANCI", d: ["fancy fancy", "franci franci"], peso: 1 }, { n: "MICHELA", d: ["michela"], peso: 1 },
    { n: "PACI", d: ["paci"], peso: 1 }, { n: "VIKI", d: ["viki"], peso: 1 }, { n: "GIO", d: ["gio"], peso: 1 },
    { n: "ERSPLENDITO", d: ["er splendido", "splendido"], peso: 1 }, { n: "DIETOLOGO", d: ["dietologo"], peso: 1 },
    { n: "RIKI", d: ["riki"], peso: 1 }, { n: "NUTELLA", d: ["nutella"], peso: 2 }
  ];

  // I panini escono in comanda Pizzeria. Valgono solo dopo la parola «panino»: i loro nomi somigliano troppo
  // ad altre parole (boscaiolo / boscaiola, jonny / con) per fidarsi quando sono detti da soli.
  var PANINI = [
    { n: "ALL'ARRABBIATA", d: ["all'arrabbiata", "arrabbiata"], peso: 1 }, { n: "ALPINO", d: ["alpino"], peso: 1 },
    { n: "BOSCAIOLO", d: ["boscaiolo"], peso: 1 }, { n: "INGORDO", d: ["ingordo"], peso: 1 }, { n: "JONNY", d: ["jonny", "johnny"], peso: 1 },
    { n: "MESSICANA", d: ["messicana", "messicano"], peso: 1 }, { n: "ZINGARATA", d: ["zingarate", "zingara"], peso: 1 }
  ];

  // Le insalatone valgono solo dopo «insalata» o «insalatona».
  var INSALATONE = [
    { n: "BETTY", d: ["betty"], peso: 1 }, { n: "CAPRESE", d: ["caprese"], peso: 1 },
    { n: "IMPERIALE", d: ["imperiale"], peso: 1 }, { n: "NORDICA", d: ["nordica"], peso: 1 }
  ];

  var BEVANDE = [
    { n: "COCA COLA", d: ["coca cola", "coca"], peso: 8, f: true },
    { n: "COCA COLA BOTTIGLIA", d: ["bottiglia di coca cola", "coca cola grande", "coca grande", "coca cola in bottiglia"], peso: 2, f: true },
    { n: "COCA ZERO", d: ["coca zero", "coca cola zero"], peso: 3, f: true },
    { n: "FANTA", d: ["fanta"], peso: 3, f: true },
    { n: "SPRITE", d: ["sprite"], peso: 2, f: true },
    { n: "ACQUA NATURALE", d: ["acqua naturale", "acqua liscia"], peso: 3, f: true },
    { n: "ACQUA FRIZZANTE", d: ["acqua frizzante", "acqua gassata"], peso: 2, f: true },
    { n: "THE FREDDO LIMONE", d: ["tè al limone", "tè limone"], peso: 1, m: true },
    { n: "THE FREDDO PESCA", d: ["tè alla pesca", "tè pesca"], peso: 1, m: true },
    { n: "MORETTI", d: ["moretti", "birra moretti"], peso: 2, f: true },
    { n: "ICHNUSA", d: ["ichnusa", "birra ichnusa"], peso: 2, f: true },
    { n: "BUD", d: ["bud"], peso: 1, f: true },
    { n: "ITALIAN PILS", d: ["italian pils", "pils"], peso: 1, f: true },
    { n: "BOCK", d: ["bock"], peso: 1, f: true },
    { n: "KELLER", d: ["keller"], peso: 1, f: true },
    { n: "SESSION IPA", d: ["session ipa", "ipa"], peso: 1, f: true },
    { n: "MASTRI BIRRAI BIONDA", d: ["mastri birrai"], peso: 1, f: true }
  ];

  var MENU = [
    { n: "MENU COMBO", d: ["menu combo", "menù combo", "combo"], peso: 2 },
    { n: "MENU COMPLETO BIBITA", d: ["menu completo con bibita", "menù completo con bibita", "menu completo", "menù completo",
      "~menu completi", "~menu completo con la bibita", "~menu completo bibita", "~completo con bibita", "~completo con la bibita"], peso: 2 },
    { n: "MENU COMPLETO BIRRA", d: ["menu completo con birra", "menù completo con birra",
      "~menu completo con la birra", "~menu completo birra", "~completo con birra", "~completo con la birra"], peso: 1 }
  ];

  // I tre menù a prezzo fisso, come sono su DISH (controllati sul back office il 03/11/2026):
  //   MENU COMBO = burger + fritto · MENU COMPLETO BIBITA = burger + fritto + bibita · MENU COMPLETO BIRRA = burger + fritto + birra.
  // Qui sotto c'è che cosa può stare dentro un menù. Regola di Dorjan (19/12/2026): burger e fritto nello stesso ordine
  // vanno a menù anche se il cliente non dice «menù».
  // I prezzi (asporto) servono solo a scegliere il menù che fa spendere meno al cliente, NON sono il conto:
  // la bibita entra sempre nel menù (completo bibita costa meno di combo + bibita); la birra solo se così costa meno
  // (con Bud, Ichnusa e Moretti conviene combo + birra a parte). Se cambiano i prezzi o i menù su DISH, si cambia qui.
  var MENU_REGOLE = {
    burger: ["BURGERREDOLO", "CHICKEN BURGER", "CLASSIC BURGER", "DODI BURGER"],
    fritti: ["ANELLI DI CIPOLLA", "CROCCHETTE DI PATATE", "MOZZARELLINE FRITTE", "PATATE FRITTE"],
    bibite: ["COCA COLA", "COCA ZERO", "FANTA", "SPRITE", "THE FREDDO LIMONE", "THE FREDDO PESCA"],
    birre: ["BOCK", "BUD", "ICHNUSA", "ITALIAN PILS", "KELLER", "MASTRI BIRRAI BIONDA", "MORETTI", "SESSION IPA"],
    prezzi: {
      combo: 13.5, completoBibita: 15, completoBirra: 19, bibita: 2.5,
      "ANELLI DI CIPOLLA": 3.5, "CROCCHETTE DI PATATE": 4, "MOZZARELLINE FRITTE": 4.5, "PATATE FRITTE": 3.5,
      "BOCK": 6, "BUD": 3, "ICHNUSA": 4, "ITALIAN PILS": 6, "KELLER": 6, "MASTRI BIRRAI BIONDA": 9, "MORETTI": 4, "SESSION IPA": 6
    }
  };

  // Impasto e cottura: come si dice -> come esce in comanda.
  var COTTURE = [
    { n: "BEN COTTA", d: ["ben cotta", "ben cotte", "cotta bene", "molto cotta"] },
    { n: "POCO COTTA", d: ["poco cotta", "poco cotte", "cotta poco"] },
    { n: "SOTTILE", d: ["sottile", "sottili", "bassa", "fina"] },
    { n: "TAGLIATA", d: ["tagliata", "tagliate", "a spicchi"] },
    { n: "TIRATA", d: ["tirata"] },
    { n: "ALTA", d: ["alta", "alto", "impasto alto"] },
    { n: "BABY", d: ["baby"] }
  ];

  // ---------- parole di contorno ----------
  var NUMERI = {
    un: 1, uno: 1, una: 1, "un'": 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10,
    undici: 11, dodici: 12, tredici: 13, quattordici: 14, quindici: 15, sedici: 16, diciassette: 17, diciotto: 18,
    diciannove: 19, venti: 20, ventuno: 21, ventidue: 22, ventitre: 23, venticinque: 25, trenta: 30, trentacinque: 35,
    quaranta: 40, quarantacinque: 45, cinquanta: 50, cinquantacinque: 55
  };

  // Nomi di battesimo e cognomi che l'orecchio può scrivere dopo «a nome». Pochi e comuni: ogni nome in più
  // è una parola che può essere scambiata per un'altra. Un nome che non è qui esce come «NOME ?» e lo scrive la cassiera.
  var NOMI = ("marco luca andrea matteo francesco alessandro giuseppe antonio giovanni roberto stefano paolo davide simone lorenzo " +
    "riccardo federico daniele michele nicola fabio massimo claudio alberto giorgio enrico mario luigi pietro carlo mauro gianni " +
    "giacomo filippo tommaso gabriele mattia leonardo cristian manuel alex dorian maria anna giulia sara laura chiara francesca " +
    "valentina alessia martina federica elisa silvia paola elena roberta simona cristina monica barbara daniela claudia giorgia " +
    "sofia aurora alice beatrice veronica giada irene ilaria serena stefania angela lucia").split(" ");
  var COGNOMI = ("rossi ferrari bianchi russo romano colombo ricci marino greco gallo conti costa giordano mancini rizzo lombardi " +
    "barbieri fontana santoro mariani rinaldi caruso ferrara galli martini leone longo gentile martinelli vitale serra villa " +
    "conte ferri fabbri marini grasso valentini monti pellegrini farina guidi bertolini montanari ferretti benassi bonini " +
    "corradini fontanesi incerti iotti manfredi pagani prandi ruffini sassi spaggiari tagliavini zanni vezzani").split(" ");
  // come si scrive un nome sentito, quando è diverso da come suona
  var NOMI_SCRITTI = { dorian: "Dorjan", nicolo: "Nicolò" };

  // Parole che l'orecchio deve poter sentire senza scambiarle per il menu: saluti, sì, ok, domande della cassiera.
  var CONTORNO = [
    "buonasera", "buongiorno", "salve", "ciao", "pronto", "arrivederci", "grazie", "grazie mille", "prego", "a dopo", "a tra poco",
    "buona serata", "buona giornata", "sì", "sì sì", "ok", "okay", "va bene", "va benissimo", "perfetto", "certo", "esatto", "giusto",
    "d'accordo", "dimmi", "dica", "mi dica", "dimmi pure", "allora", "dunque", "ecco", "vorrei ordinare", "volevo ordinare",
    "vorrei", "volevo", "volevo ordinare delle pizze", "vorrei ordinare delle pizze da asporto", "da asporto",
    "da portare via", "per asporto", "mi fai", "mi fa", "mi fate", "mi prepari", "mi metti", "mettimi", "prendo", "prendiamo",
    "ci sono", "poi", "e poi", "dopo", "anche", "e anche", "ancora", "inoltre", "basta così", "è tutto", "nient'altro", "niente altro",
    "altro", "poi altro", "a posto così", "a che nome", "che nome", "per che ora",
    "a che ora", "quando passi", "tra quanto", "un attimo", "un momento", "aspetta", "scusa", "scusi", "anzi", "anzi no", "no",
    "no no", "no scusa", "volevo dire", "quanto viene", "quant'è", "passo io", "passo a prenderle", "vengo a prenderle",
    "le ritiro io", "ritiro", "per il ritiro", "per stasera", "stasera", "tutte tagliate", "tutte ben cotte", "le pizze", "delle pizze",
    "tre pizze", "quattro pizze", "due pizze", "cinque pizze", "sei pizze", "una pizza", "per i bambini", "per il bambino",
    "allora ricapitolo", "ricapitolando", "ripeto", "quindi", "in tutto", "sono", "mi chiamo", "a nome", "a nome di", "nome",
    "cognome", "per le", "alle", "verso le", "per l'", "all'", "tra", "fra", "minuti", "mezz'ora", "un quarto d'ora", "un'ora",
    "appena possibile", "il prima possibile", "appena pronte", "subito", "di", "da", "del", "della", "delle", "dei", "il", "la",
    "le", "i", "lo", "gli", "degli", "e", "o", "che", "ne", "ci", "mi", "si", "c'è", "allergia", "allergico", "allergica", "celiaco",
    "celiaca", "intollerante", "intolleranza", "lattosio", "glutine", "senza glutine", "senza lattosio"
  ];

  // ---------- strumenti ----------
  function senzaAccenti(s) {
    return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  // forma per i confronti: minuscolo, senza accenti, apostrofi staccati ("un'acqua" -> "un' acqua")
  function chiave(s) {
    return senzaAccenti(s).toLowerCase().replace(/[’`´]/g, "'").replace(/'/g, "' ").replace(/[^a-z0-9'\[\]| ]+/g, " ").replace(/\s+/g, " ").trim();
  }

  function forme(v) {
    return (v.d || []).map(function (f) {
      if (f.charAt(0) === "+") return { t: f.slice(1), plurale: true };
      if (f.charAt(0) === "~") return { t: f.slice(1), plurale: false, sentita: true };
      return { t: f, plurale: false };
    });
  }

  // elenco unico di tutte le voci, con categoria e reparto
  var VOCI = [];
  function aggiungi(lista, cat, reparto, extra) {
    lista.forEach(function (v) {
      var x = { n: v.n, cat: v.cat || cat, reparto: reparto, forme: forme(v), peso: v.peso || 1, m: !!v.m, f: !!v.f };
      if (v.agg) x.agg = v.agg;
      if (v.pizza) x.pizza = v.pizza;
      if (v.intera) x.intera = true;
      if (v.soloDopo) x.soloDopo = true;
      for (var k in extra || {}) x[k] = extra[k];
      VOCI.push(x);
    });
  }
  aggiungi(PIZZE, "pizza", "pizzeria");
  aggiungi(PIZZE_INGREDIENTE, "pizza", "pizzeria", { ing: true });
  aggiungi(INGREDIENTI, "ingrediente", null, { ing: true, soloIng: true });
  aggiungi(BURGER, "burger", "cucina", { m: true });
  aggiungi(FRITTI, "fritto", "cucina");
  aggiungi(PIADINE, "piadina", "cucina", { soloDopo: true });
  aggiungi(PANINI, "panino", "pizzeria", { m: true, soloDopo: true });
  aggiungi(INSALATONE, "insalatona", "cucina", { soloDopo: true });
  aggiungi(BEVANDE, "bevanda", "conto");
  aggiungi(MENU, "menu", "conto", { m: true });

  // ---------- frasi per l'orecchio ----------
  // L'orecchio impara la lingua da un elenco di frasi d'esempio: più una frase è frequente, più se l'aspetta.
  // Le frasi sono generate dal menu qui sopra, sempre uguali a parità di menu (numeri casuali con seme fisso).
  function casuale(seme) {
    var s = seme >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  var QTA_1M = ["un", "un", "un", "uno"];
  var QTA_PIU = ["due", "due", "due", "tre", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci"];
  var ORE_DETTE = ["sette", "sette e mezza", "sette e un quarto", "sette e tre quarti", "otto", "otto e mezza", "otto e un quarto",
    "otto meno un quarto", "otto e tre quarti", "nove", "nove e mezza", "nove meno un quarto", "nove e un quarto", "sei e mezza",
    "sei e tre quarti", "dieci", "venti", "venti e trenta", "venti e quindici", "venti e quarantacinque", "diciannove",
    "diciannove e trenta", "diciannove e quindici", "diciannove e quarantacinque", "ventuno", "ventuno e trenta", "ventuno e quindici",
    "diciotto e trenta", "diciotto e quarantacinque", "dodici e mezza", "dodici e un quarto", "tredici", "tredici e trenta",
    "sette e venti", "sette e quaranta", "otto e dieci", "otto e venti", "otto e quaranta", "otto meno dieci", "nove meno dieci"];
  var ORE_SOLE = ["mezzogiorno", "mezzogiorno e mezzo", "mezzogiorno e un quarto"];
  var ORE_UNA = ["all'una", "per l'una", "all'una e mezza", "per l'una e mezza", "all'una e un quarto"];
  var TRA_QUANTO = ["tra dieci minuti", "tra un quarto d'ora", "tra venti minuti", "tra mezz'ora", "fra mezz'ora", "tra tre quarti d'ora",
    "tra un'ora", "fra venti minuti", "tra quaranta minuti", "tra venticinque minuti", "tra quindici minuti", "tra trenta minuti"];

  function frasiPerOrecchio(opz) {
    opz = opz || {};
    var rnd = casuale(opz.seme || 20261219);
    var out = [];
    function scegli(a) { return a[Math.floor(rnd() * a.length)]; }
    function pesato(lista) {
      var tot = 0, i; for (i = 0; i < lista.length; i++) tot += lista[i].peso;
      var r = rnd() * tot; for (i = 0; i < lista.length; i++) { r -= lista[i].peso; if (r <= 0) return lista[i]; }
      return lista[lista.length - 1];
    }
    function volte(n, f) { for (var q = 0; q < n; q++) out.push(f); }
    var ordinabili = VOCI.filter(function (v) { return !v.soloIng; });
    var ingredienti = VOCI.filter(function (v) { return v.ing && !v.intera; });
    var pizze = VOCI.filter(function (v) { return v.cat === "pizza"; });
    var liberi = ordinabili.filter(function (v) { return !v.soloDopo; });
    var cotture = [];
    COTTURE.forEach(function (c) { c.d.forEach(function (f) { cotture.push(f); }); });

    function sing(v) { var f = v.forme.filter(function (x) { return !x.plurale && !x.sentita; }); return f.length ? scegli(f).t : v.forme[0].t; }
    function plur(v) { var f = v.forme.filter(function (x) { return x.plurale; }); return f.length ? scegli(f).t : sing(v); }
    function ing() { return sing(pesato(ingredienti)); }
    function maschile(v) { return v.m || v.cat === "panino" || v.cat === "burger" || v.cat === "menu"; }
    // la parola di categoria davanti: sempre per piadine e insalatone, a volte per panini e pizze
    function davanti(v, sempre) {
      if (v.cat === "piadina") return { s: "piadina", p: "piadine", f: true };
      if (v.cat === "insalatona") return { s: "insalatona", p: "insalatone", f: true };
      if (v.cat === "panino" && (v.soloDopo || sempre || rnd() < 0.6)) return { s: "panino", p: "panini", f: false };
      if (v.cat === "pizza" && (sempre || rnd() < 0.12)) return { s: "pizza", p: "pizze", f: true };
      return null;
    }
    // "una margherita", "un dodi burger", "un'acqua naturale", "una piadina crudo", "due margherite"
    function conQuantita(v, n, forma, pre) {
      if (n === 1) {
        if (pre) return (pre.f ? "una " : "un ") + pre.s + " " + forma;
        if (/^(acqua|insalat)/.test(forma)) return "un'" + forma;
        return (maschile(v) ? scegli(QTA_1M) : "una") + " " + forma;
      }
      return QTA_PIU[Math.min(n - 2, 10)] + " " + (pre ? pre.p + " " : "") + forma;
    }
    function voce(v, n) {
      var pre = davanti(v, false);
      if (v.cat === "fritto" && rnd() < 0.3) return (n === 1 ? "una porzione di " : QTA_PIU[Math.min(n - 2, 10)] + " porzioni di ") + sing(v);
      if (n === 1 && rnd() < 0.06 && !pre && v.cat !== "bevanda") return sing(v);
      return conQuantita(v, n, n === 1 ? sing(v) : plur(v), pre);
    }
    function modifica(v) {
      var r = rnd();
      if (v.cat === "pizza" || v.cat === "calzone") {
        if (r < 0.30) return "senza " + ing();
        if (r < 0.55) return "con " + ing();
        if (r < 0.62) return "con " + ing() + " e " + ing();
        if (r < 0.68) return "senza " + ing() + " e " + ing();
        if (r < 0.80) return scegli(cotture);
        if (r < 0.86) return scegli(["bianca", "rossa", "senza pomodoro", "senza mozzarella"]);
        if (r < 0.92) return scegli(["con doppia mozzarella", "doppia mozzarella", "con aggiunta di " + ing(), "più " + ing()]);
        return "e " + ing();
      }
      if (v.cat === "burger" || v.cat === "panino" || v.cat === "piadina") {
        if (r < 0.5) return "senza " + ing();
        if (r < 0.8) return "con " + ing();
        return scegli(["senza salsa", "senza cipolla", "senza pomodoro", "con bacon", "con cheddar", "senza insalata", "con patatine"]);
      }
      if (v.cat === "fritto") return scegli(["con ketchup", "con maionese", "con ketchup e maionese", "con salsa barbecue", "senza salsa"]);
      return "";
    }
    function vocePiena() {
      var v = pesato(rnd() < 0.85 ? liberi : ordinabili);
      var n = rnd() < 0.7 ? 1 : 2 + Math.floor(rnd() * rnd() * 5);
      var t = voce(v, n), m;
      if (n > 1 && (v.cat === "pizza" || v.cat === "burger") && rnd() < 0.22) {
        // "due margherite una senza mozzarella", "tre dodi burger di cui uno senza pomodoro"
        m = modifica(v);
        if (m && m.indexOf("e ") !== 0) return t + scegli([" ", " ", " di cui "]) + (maschile(v) ? "uno " : "una ") + m;
      }
      if (rnd() < (v.cat === "pizza" ? 0.3 : 0.15)) { m = modifica(v); if (m) t += " " + m; }
      return t;
    }
    function mezzoMetro() {
      var g = [], n = 1 + Math.floor(rnd() * 3), i;
      for (i = 0; i < n; i++) g.push(sing(pesato(pizze)));
      var t = scegli(["un mezzo metro ", "un mezzo metro ", "mezzo metro ", "due mezzi metri ", "un mezzo metro con ", "un mezzo metro metà "]);
      if (t.indexOf("metà") >= 0 && g.length > 1) return t + g[0] + " metà " + g[1];
      return t + g.join(scegli([" e ", " ", " e "]));
    }
    function ora() {
      var r = rnd();
      if (r < 0.62) return scegli(["per le ", "per le ", "per le ", "alle ", "alle ", "verso le ", "passo alle ", "vengo alle ", "ritiro alle "]) + scegli(ORE_DETTE);
      if (r < 0.70) return scegli(["per ", "a ", "verso "]) + scegli(ORE_SOLE);
      if (r < 0.76) return scegli(ORE_UNA);
      if (r < 0.93) return scegli(TRA_QUANTO);
      return scegli(["appena possibile", "il prima possibile", "appena pronte", "subito"]);
    }
    function nome() {
      var r = rnd(), n = scegli(NOMI), c = scegli(COGNOMI);
      var chi = r < 0.42 ? n : r < 0.84 ? c : n + " " + c;
      return scegli(["a nome ", "a nome ", "a nome ", "a nome ", "nome ", "a nome di ", "sono ", "mi chiamo ", "cognome "]) + chi;
    }
    var APERTURE = ["buonasera vorrei ordinare", "buonasera volevo ordinare", "ciao vorrei ordinare", "salve volevo ordinare delle pizze",
      "buonasera", "pronto buonasera", "ciao", "allora", "dunque", "sì allora", "mi fai", "mi fa", "mi prepari", "vorrei", "volevo",
      "prendo", "ciao volevo ordinare da asporto", "buongiorno vorrei ordinare", "allora mi fai"];
    var SEPARATORI = [" ", " ", " e ", " e ", " e ", " poi ", " e poi ", " e anche ", " poi ancora "];
    var CHIUSURE = ["basta così", "è tutto", "nient'altro", "grazie", "grazie mille", "perfetto grazie", "va bene grazie", "a dopo", "grazie ciao", "a posto così"];

    // 1. ogni voce del menu con la sua quantità: così l'orecchio le conosce tutte
    ordinabili.forEach(function (v) {
      var pre = davanti(v, true), pesoV = Math.min(3, v.peso);
      if (v.cat === "pizza" || (v.cat === "panino" && !v.soloDopo)) pre = null;
      v.forme.forEach(function (f) {
        if (f.sentita) return;
        if (f.plurale) { ["due", "tre", "quattro"].forEach(function (q) { out.push(q + " " + (pre ? pre.p + " " : "") + f.t); }); return; }
        volte(pesoV, conQuantita(v, 1, f.t, pre));
        out.push(conQuantita(v, 2, f.t, pre));
        if (!pre) { out.push("tre " + f.t); if (v.peso > 1) { out.push("quattro " + f.t); out.push("e tre " + f.t); } }
        if (v.cat === "pizza" || v.cat === "burger") out.push((maschile(v) ? "togli il " : "togli la ") + f.t);
        if (v.cat !== "bevanda" && v.cat !== "menu") out.push((pre ? pre.s + " " : "") + f.t);
        if (v.cat === "pizza") { out.push("una pizza " + f.t); out.push("pizza " + f.t); }
        if (v.cat === "panino" && !v.soloDopo) out.push("un panino " + f.t);
        if (v.cat === "fritto") {
          out.push("una porzione di " + f.t); out.push("due porzioni di " + f.t); out.push("tre porzioni di " + f.t);
          out.push((v.f ? "delle " : /^[aeiou]/.test(f.t) ? "degli " : "dei ") + f.t);
        }
        if (v.cat === "insalatona") { out.push("un'insalata " + f.t); out.push("insalata " + f.t); }
        if (v.cat === "piadina") out.push("una piada " + f.t);
      });
    });
    // 2. ogni ingrediente con senza / con / e
    ingredienti.forEach(function (v) {
      v.forme.forEach(function (f) {
        if (f.plurale || f.sentita) return;
        out.push("senza " + f.t); out.push("con " + f.t); out.push("e " + f.t); out.push("più " + f.t);
        out.push("aggiunta di " + f.t); out.push("una senza " + f.t); out.push("una con " + f.t);
        if (v.cat === "pizza") { out.push("una margherita con " + f.t); out.push("una " + f.t + " e " + ing()); }
      });
    });
    VOCI.filter(function (v) { return v.intera; }).forEach(function (v) { v.forme.forEach(function (f) { out.push("con " + f.t); out.push(f.t); }); });
    ["doppia mozzarella", "con doppia mozzarella", "doppia bufala", "doppio cotto", "doppio crudo", "doppia salsiccia", "doppio cheddar",
      "doppio bacon", "doppi wurstel", "doppie patatine", "doppio grana", "tanta mozzarella", "poca mozzarella", "poco pomodoro",
      "tanto pomodoro", "poca cipolla", "tanta cipolla", "uno senza pomodoro", "uno senza cipolla", "uno senza salsa", "uno con bacon",
      "di cui una senza mozzarella", "di cui una bianca", "di cui una ben cotta", "di cui uno senza pomodoro", "una bianca", "una rossa",
      "una ben cotta", "una senza pomodoro", "una senza mozzarella"].forEach(function (c) { out.push(c); });
    // 3. cotture, orari, nomi, parole di contorno
    cotture.forEach(function (c) { out.push(c); out.push("una margherita " + c); out.push("tutte " + c); });
    ORE_DETTE.forEach(function (o) { volte(2, "per le " + o); volte(2, "alle " + o); out.push("verso le " + o); out.push(o); });
    ORE_SOLE.forEach(function (o) { out.push("per " + o); out.push("a " + o); out.push(o); });
    ORE_UNA.forEach(function (o) { out.push(o); });
    TRA_QUANTO.forEach(function (o) { volte(2, o); out.push(o.replace(/^(tra|fra) /, "")); });
    NOMI.forEach(function (n) { volte(3, "a nome " + n); out.push("nome " + n); out.push("sono " + n); out.push("a nome di " + n); });
    COGNOMI.forEach(function (n) { volte(3, "a nome " + n); out.push("nome " + n); out.push("cognome " + n); out.push("a nome di " + n); });
    volte(6, "a nome [unk]"); volte(2, "nome [unk]");
    CONTORNO.forEach(function (c) { out.push(c); });
    Object.keys(NUMERI).forEach(function (n) { if (NUMERI[n] <= 12 && n !== "un'") { out.push(n); if (NUMERI[n] > 1) out.push(n + " pizze"); } });
    ["mezzo metro", "un mezzo metro", "due mezzi metri", "tre mezzi metri", "mezzi metri", "metà e metà",
      "un panino", "due panini", "una piadina", "due piadine", "una pizza", "un hamburger", "due hamburger", "un burger", "una birra",
      "due birre", "un'acqua", "dell'acqua", "una bibita", "una lattina", "una bottiglia", "una porzione", "due porzioni", "un menu",
      "un menù", "un'altra", "un altro", "altre due", "un'altra margherita", "un paio di margherite", "a parte", "tutto a parte",
      "cancella l'ultima", "togli l'ultima", "cancella l'ultima riga", "togli la", "togli il", "cancella", "elimina", "insieme",
      "una patatine", "due patatine", "delle patatine", "una uguale", "un'altra uguale", "per favore"
    ].forEach(function (c) { out.push(c); });

    // 4. ordini interi, come al telefono
    var quanti = opz.ordini || 2600, i, k;
    for (i = 0; i < quanti; i++) {
      var pezzi = [], nVoci = 1 + Math.floor(rnd() * 4);
      for (k = 0; k < nVoci; k++) pezzi.push(rnd() < 0.07 ? mezzoMetro() : vocePiena());
      var t = pezzi[0];
      for (k = 1; k < pezzi.length; k++) t += scegli(SEPARATORI) + pezzi[k];
      var r = rnd();
      if (r < 0.30) t = scegli(APERTURE) + " " + t;
      r = rnd();
      if (r < 0.16) t += " " + ora();
      else if (r < 0.26) t += " " + nome();
      else if (r < 0.34) t += " " + (rnd() < 0.5 ? ora() + " " + nome() : nome() + " " + ora());
      else if (r < 0.40) t += " " + scegli(CHIUSURE);
      out.push(t);
    }
    // 5. chiusure tipiche da sole
    for (i = 0; i < 200; i++) { out.push(ora()); out.push(nome()); if (i % 3 === 0) out.push(ora() + " " + nome()); }

    // 6. mezzi metri divisi in terzi o a metà, e voci richiamate dopo per cambiarle («la quattro stagioni bianca»).
    //    Stanno in fondo apposta: così le frasi qui sopra restano uguali quando si aggiunge qualcosa qui.
    function gusto() { return sing(pesato(pizze)); }
    // davanti a una vocale si direbbe «l'atomica»: per i richiami si usano solo i gusti che cominciano per consonante
    function gustoLa() { var g; do { g = gusto(); } while (/^[aeiou]/.test(g)); return g; }
    function terzi() {
      var a = gusto(), b = gusto(), c = gusto(), r = rnd();
      if (r < 0.45) return "un terzo " + a + " un terzo " + b + scegli([" un terzo ", " e un terzo "]) + c;
      if (r < 0.60) return a + " un terzo " + b + " un terzo " + c + " un terzo";
      if (r < 0.80) return scegli(["diviso in tre ", "a tre gusti ", "tre gusti ", "con tre gusti "]) + a + " " + b + scegli([" e ", " "]) + c;
      return scegli(["diviso in tre ", "tre gusti "]) + "un terzo " + a + " un terzo " + b + " un terzo " + c;
    }
    function meta() {
      var a = gusto(), b = gusto();
      return scegli(["metà " + a + " e metà " + b, "metà " + a + " metà " + b, "due gusti " + a + " e " + b, "metà e metà " + a + " e " + b]);
    }
    function cambio() {
      var r = rnd();
      if (r < 0.30) return scegli(["bianca", "bianca", "rossa"]);
      if (r < 0.55) return "senza " + ing();
      if (r < 0.75) return "con " + ing();
      return scegli(cotture);
    }
    var LEGA = ["", "", "", "però ", "poi ", "la voglio ", "me la fai ", "invece "];
    for (i = 0; i < 160; i++) out.push(scegli(["un mezzo metro ", "un mezzo metro ", "mezzo metro ", "poi un mezzo metro "]) + (rnd() < 0.7 ? terzi() : meta()));
    for (i = 0; i < 60; i++) { var gr = gustoLa(); out.push("un mezzo metro un terzo " + gr + " un terzo " + gusto() + " un terzo " + gusto() + " la " + gr + " " + scegli(LEGA) + cambio()); }
    for (i = 0; i < 120; i++) {
      var pr = gustoLa(), altra = vocePiena();
      out.push(scegli(["una " + pr + " e " + altra, altra + " e una " + pr, "due " + pr + " " + altra]) + " la " + pr + " " + scegli(LEGA) + cambio());
    }
    for (i = 0; i < 60; i++) out.push("la " + gustoLa() + " " + scegli(LEGA) + cambio());
    ["un terzo", "e un terzo", "un terzo e un terzo", "diviso in tre", "a tre gusti", "tre gusti", "due gusti", "con tre gusti", "a metà",
      "metà e metà", "un mezzo metro diviso in tre", "un mezzo metro a tre gusti", "un mezzo metro tre gusti", "un mezzo metro due gusti",
      "però bianca", "la voglio bianca", "me la fai bianca", "la voglio ben cotta", "me la fai ben cotta", "però senza", "invece senza",
      "a menù", "menù", "con il menù", "in menù", "a menù con patate fritte", "menù con patate fritte"
    ].forEach(function (c) { out.push(c); });
    pizze.forEach(function (v) { if (v.peso > 1) { out.push("un terzo " + sing(v)); out.push("metà " + sing(v)); } });

    // 7. i menù detti a voce: «dodi burger a menù», «menù completo con coca cola», «il menù con le patatine»
    var burgerMenu = VOCI.filter(function (v) { return v.cat === "burger" && MENU_REGOLE.burger.indexOf(v.n) >= 0; });
    var frittiMenu = VOCI.filter(function (v) { return v.cat === "fritto" && MENU_REGOLE.fritti.indexOf(v.n) >= 0; });
    var bibiteMenu = VOCI.filter(function (v) { return MENU_REGOLE.bibite.indexOf(v.n) >= 0; });
    var birreMenu = VOCI.filter(function (v) { return MENU_REGOLE.birre.indexOf(v.n) >= 0; });
    for (i = 0; i < 150; i++) {
      var bm = sing(pesato(burgerMenu)), fm = sing(pesato(frittiMenu)), dm = rnd() < 0.75 ? sing(pesato(bibiteMenu)) : sing(pesato(birreMenu)), rm = rnd();
      var qm = scegli(["un ", "un ", "un ", "due ", ""]);
      if (rm < 0.14) out.push(qm + bm + " a menù");
      else if (rm < 0.26) out.push(qm + bm + " a menù con " + fm);
      else if (rm < 0.36) out.push("un menù " + bm + " e " + fm);
      else if (rm < 0.46) out.push(qm + "menù " + bm + " con " + fm);
      else if (rm < 0.58) out.push("un menù completo " + bm + " " + fm + " e " + dm);
      else if (rm < 0.68) out.push(qm + bm + " menù completo con " + dm);
      else if (rm < 0.78) out.push(qm + bm + " con " + fm + " e " + dm);
      else if (rm < 0.88) out.push("un menù completo con " + dm);
      else out.push(qm + bm + " " + scegli(["col menù", "con il menù", "in menù"]) + " " + fm);
    }
    ["a menù", "a menù", "il menù", "col menù", "con il menù", "in menù", "un menù", "due menù", "tre menù", "menù completo", "un menù completo",
      "due menù completi", "menù completo con bibita", "menù completo con birra", "menù completo con la bibita", "menù completo con la birra",
      "a menù con patate fritte", "menù con patate fritte", "uno a menù", "tutti e due a menù", "tutti a menù", "senza menù", "solo il burger"
    ].forEach(function (c) { out.push(c); });

    out.push("[unk]");
    return out.map(function (f) { return f.replace(/\s+/g, " ").trim(); }).filter(Boolean);
  }

  var L = {
    VERSIONE: VERSIONE, VOCI: VOCI, MENU_REGOLE: MENU_REGOLE, COTTURE: COTTURE, NUMERI: NUMERI, NOMI: NOMI, COGNOMI: COGNOMI, NOMI_SCRITTI: NOMI_SCRITTI,
    CONTORNO: CONTORNO, chiave: chiave, senzaAccenti: senzaAccenti, frasiPerOrecchio: frasiPerOrecchio
  };
  if (typeof module !== "undefined" && module.exports) module.exports = L;
  else root.DodiLingua = L;
})(typeof self !== "undefined" ? self : this);
