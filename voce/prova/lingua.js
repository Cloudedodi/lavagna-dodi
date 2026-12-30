/* Dodi voce — la lingua dell'agente della cassa.
   Qui c'è TUTTO e SOLO quello che l'agente sa: il menu di Pizza da Dodi, le modifiche e i modi di dire
   di un ordine al telefono. Non sa altro. Per insegnargli una cosa nuova si aggiunge una riga qui.

   Regole per chi modifica:
   - "n" è il nome come esce in comanda (uguale a DISH); "d" sono i modi in cui si dice a voce.
   - Una forma con "+" davanti è un plurale ("+margherite").
   - Una forma con "~" davanti è un modo in cui l'orecchio sbaglia spesso ("~formaggi" quando perde «quattro»):
     il cervello la capisce lo stesso, ma all'orecchio non viene insegnata.
   - Una forma con "^" davanti è un modo di dire aggiunto dopo ("^lattuga"): vale come le altre, ma all'orecchio viene
     insegnata in fondo all'elenco delle frasi, così le frasi di prima restano uguali (vedi il blocco 8 in fondo).
   - "c" è di che cosa è fatto il prodotto, con i nomi che escono in comanda: serve a capire «senza prosciutto» (cotto o crudo?),
     «senza cipolla» su un burger (sotto aceto o caramellata?) e ad avvisare se si toglie una cosa che nel prodotto non c'è.
     Le ricette vengono dai menù stampati di novembre 2026 e dall'app HACCP. Se cambia una ricetta, si cambia qui.
   - Ogni parola deve essere fra quelle che l'orecchio conosce: lo controlla la prova automatica (prove/lingua.test.js).
   - Se una parola non c'è (nomi inventati come «Redolo»), si scrive come la sente l'orecchio: «burger edolo». */
(function (root) {
  "use strict";

  var VERSIONE = "lingua-dodi-10";

  // ---------- menu ----------
  // reparto: pizzeria | cucina | conto (non stampa). peso: quanto spesso si ordina (serve all'orecchio).

  // Pizze con un nome proprio. Dove manca "c" la ricetta non è scritta da nessuna parte (Bianca, Rossa, Stria, Segreta, calzoni):
  // lì l'agente scrive la modifica com'è detta, senza controllarla.
  var PIZZE = [
    { n: "MARGHERITA", d: ["margherita", "+margherite"], peso: 10, c: "POMODORO, MOZZARELLA" },
    { n: "MARINARA", d: ["marinara", "+marinare"], peso: 2, c: "POMODORO, AGLIO, ORIGANO" },
    { n: "BIANCA", d: ["bianca", "+bianche"], peso: 2 },
    { n: "ROSSA", d: ["rossa", "+rosse"], peso: 2 },
    { n: "STRIA", d: ["stria", "+strie"], peso: 2 },
    { n: "DIAVOLA", d: ["diavola", "+diavoli"], peso: 5, c: "POMODORO, MOZZARELLA, SALAME PICCANTE" },
    { n: "CAPRICCIOSA", d: ["capricciosa", "+capricciose"], peso: 4, c: "POMODORO, MOZZARELLA, COTTO, CARCIOFI, OLIVE, FUNGHI" },
    { n: "4 FORMAGGI", d: ["quattro formaggi", "~formaggi", "~quarto formaggi"], peso: 4, c: "POMODORO, MOZZARELLA, FONTINA, PROVOLA, ZOLA" },
    { n: "4 STAGIONI", d: ["quattro stagioni", "~quarto stagioni"], peso: 3, c: "POMODORO, MOZZARELLA, SALSICCIA, COTTO, FUNGHI, CARCIOFI" },
    { n: "5 STAGIONI", d: ["cinque stagioni"], peso: 1, c: "POMODORO, MOZZARELLA, COTTO, FUNGHI, CARCIOFI, SALSICCIA, SALAME PICCANTE" },
    { n: "AMATRICE", d: ["amatrice", "amatriciana"], peso: 1, c: "POMODORO, MOZZARELLA, PANCETTA, GRANA" },
    { n: "AMMUTTA MUDICA", d: ["muta modica", "a muta modica", "motta modica", "muta mollica"], peso: 1, c: "POMODORO, MOZZARELLA, PANNA, MELANZANE, SALSICCIA, GRANA" },
    { n: "ATOMICA", d: ["atomica", "+atomiche"], peso: 1, c: "POMODORO, MOZZARELLA, COTTO, FUNGHI, CARCIOFI, SALSICCIA, UOVA, GRANA" },
    { n: "BIZZARRA", d: ["bizzarra", "+bizzarre"], peso: 1, c: "POMODORO, MOZZARELLA, ZOLA, PORCINI, SALAME PICCANTE" },
    { n: "BOSCAIOLA", d: ["boscaiola", "+boscaioli", "~boscaiolo"], peso: 2, c: "MOZZARELLA, COTTO, PORCINI, GRANA, PANNA" },
    { n: "CIME DI RAPA E ACCIUGHE", d: ["cime di rapa e acciughe", "~cime di rapa acciughe"], peso: 1, c: "POMODORO, MOZZARELLA, CIME DI RAPA, ACCIUGHE" },
    { n: "CONTADINA", d: ["contadina", "+contadine"], peso: 1, c: "POMODORO, MOZZARELLA, PANCETTA, UOVA, GRANA" },
    { n: "GAGLIARDA", d: ["gagliarda", "+gagliarde"], peso: 1, c: "POMODORO, MOZZARELLA, PANCETTA, ZOLA, GRANA, SPINACI" },
    { n: "GUSTOSA", d: ["gustosa", "+gustose"], peso: 1, c: "MOZZARELLA, PANCETTA, FRIARIELLI, STRACCHINO" },
    { n: "MAGISTRALE", d: ["magistrale", "+magistrali"], peso: 1, c: "POMODORO, MOZZARELLA, CRUDO, STRACCHINO, RUCOLA" },
    { n: "MEDITERRANEA", d: ["mediterranea", "+mediterranee"], peso: 1, c: "POMODORO, MOZZARELLA, TONNO, POMODORINI, OLIVE, ORIGANO" },
    { n: "MEXICANA", d: ["mexicana", "messicana", "+messicane"], peso: 1, c: "POMODORO, MOZZARELLA, PANCETTA, CIPOLLA, GRANA, PEPERONCINO" },
    { n: "MILLE GUSTI", d: ["mille gusti"], peso: 1, c: "POMODORO, MOZZARELLA, COTTO, FUNGHI, CARCIOFI, SALSICCIA, OLIVE, CIPOLLA, SALAME PICCANTE" },
    { n: "NAPOLI", d: ["napoli"], peso: 2, c: "POMODORO, MOZZARELLA, ACCIUGHE, ORIGANO" },
    { n: "NORD PADANA", d: ["nord padana", "+nord padane"], peso: 1, c: "POMODORO, MOZZARELLA, ZOLA, RUCOLA, GRANA" },
    { n: "PORCELLINO", d: ["porcellino", "+porcellini"], peso: 1, c: "POMODORO, MOZZARELLA, COTTO, SALAME PICCANTE, PANCETTA, SALSICCIA" },
    { n: "PORCELLONE", d: ["porcellone"], peso: 1, c: "POMODORO, MOZZARELLA, COTTO, SALAME PICCANTE, PANCETTA, SALSICCIA, WURSTEL" },
    { n: "PUGLIESE", d: ["pugliese", "+pugliesi"], peso: 1, c: "POMODORO, CIPOLLA, GRANA" },
    { n: "PUTTANESCA", d: ["puttanesca"], peso: 1, c: "POMODORO, MOZZARELLA, AGLIO, OLIVE, PEPERONCINO, ACCIUGHE, CAPPERI" },
    { n: "REGINA BUFALA", d: ["regina bufala", "+regine bufala", "+regine bufale"], peso: 1, c: "POMODORO, BUFALA, BASILICO" },
    { n: "REGINA MARGHERITA", d: ["regina margherita", "+regine margherita"], peso: 1, c: "POMODORO, MOZZARELLA, BASILICO" },
    { n: "RUSTICA", d: ["rustica", "+rustiche"], peso: 1, c: "MOZZARELLA, SALSICCIA, PANCETTA, WURSTEL, GRANA, SPINACI" },
    { n: "SEGRETA", d: ["segreta", "+segrete"], peso: 1 },
    { n: "SICILIANA", d: ["siciliana", "+siciliane"], peso: 1, c: "POMODORO, MOZZARELLA, POMODORINI, OLIVE, RUCOLA, GRANA" },
    { n: "TONI", d: ["toni"], peso: 1, c: "POMODORO, MOZZARELLA, SALAME PICCANTE, SALSICCIA, POMODORINI, ORIGANO" },
    { n: "VECCHIA MODENA", d: ["vecchia modena", "+vecchie modena"], peso: 1, c: "MOZZARELLA, POMODORINI, PANCETTA, RADICCHIO, ACETO BALSAMICO" },
    { n: "VERDURE GRIGLIATE", d: ["verdure grigliate", "verdure", "~grigliate"], peso: 2, agg: "VERDURE GRIGLIATE", ingTardi: true, c: "POMODORO, MOZZARELLA, MELANZANE, ZUCCHINE, PEPERONI" },
    { n: "ZOLA E NOCI", d: ["zola e noci", "gorgonzola e noci", "~zola noci"], peso: 1, c: "POMODORO, MOZZARELLA, ZOLA, NOCI" },
    { n: "ZOLA E SALAMINO", d: ["zola e salamino", "gorgonzola e salamino", "~zola salamino"], peso: 1, c: "POMODORO, MOZZARELLA, ZOLA, SALAME PICCANTE" },
    { n: "CALZONE", d: ["calzone", "+calzoni"], peso: 2, cat: "calzone", m: true },
    { n: "CALZONE FARCITO", d: ["calzone farcito", "+calzoni farciti"], peso: 1, cat: "calzone", m: true }
  ];

  // Pizze che si chiamano come l'ingrediente (margherita + quello): valgono anche come aggiunta.
  // "agg" è il nome quando è un'aggiunta, se diverso da quello della pizza.
  // La loro ricetta è pomodoro, mozzarella e l'ingrediente (la Bufala è pomodoro e bufala).
  var PIZZE_INGREDIENTE = [
    { n: "COTTO", d: ["prosciutto cotto", "prosciutto", "cotto", "~cotta"], peso: 5 },
    { n: "CRUDO", d: ["prosciutto crudo", "crudo"], peso: 3 },
    { n: "SALSICCIA", d: ["salsiccia", "+salsicce"], peso: 6 },
    { n: "WURSTEL", d: ["wurstel", "würstel"], peso: 4 },
    { n: "PATATINE", d: ["patatine"], peso: 4 },
    { n: "FUNGHI", d: ["funghi"], peso: 4 },
    { n: "TONNO", d: ["tonno"], peso: 3 },
    { n: "CIPOLLA", d: ["cipolla", "cipolle"], peso: 3 },
    { n: "BUFALA", d: ["bufala", "mozzarella di bufala", "+bufale"], peso: 3, c: "POMODORO, BUFALA" },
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
    { n: "PEPERONI", d: ["peperoni"], peso: 2 },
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
    { n: "SALAME PICCANTE", d: ["salame piccante", "salamino piccante", "salamino", "^salame"], peso: 2, pizza: "DIAVOLA" },
    { n: "GRANA", d: ["grana", "parmigiano"], peso: 2 },
    { n: "GRANA SCAGLIE", d: ["scaglie di grana", "grana a scaglie"], peso: 1 },
    { n: "PROVOLA", d: ["provola"], peso: 1 },
    { n: "ACETO BALSAMICO", d: ["aceto balsamico", "balsamico"], peso: 1 },
    { n: "AGLIO", d: ["aglio"], peso: 1 },
    { n: "CAPPERI", d: ["capperi"], peso: 1 },
    { n: "ORIGANO", d: ["origano"], peso: 2 },
    { n: "PANNA", d: ["panna"], peso: 1 },
    { n: "PEPERONCINO", d: ["peperoncino"], peso: 1 },
    { n: "UOVA", d: ["uovo", "uova"], peso: 1 },
    { n: "BASILICO", d: ["basilico"], peso: 1 },
    { n: "FRIARIELLI", d: ["friarielli"], peso: 1 },
    { n: "FONTINA", d: ["fontina"], peso: 1 },
    { n: "SCAMORZA", d: ["scamorza"], peso: 1 },
    { n: "POMODORI SECCHI", d: ["pomodori secchi"], peso: 1 },
    { n: "PHILADELPHIA", d: ["philadelphia"], peso: 1 },
    { n: "MAIONESE", d: ["maionese"], peso: 2 },
    { n: "KETCHUP", d: ["ketchup"], peso: 2 },
    { n: "CHEDDAR", d: ["cheddar", "~giada"], peso: 2 },
    { n: "BACON", d: ["bacon"], peso: 2 },
    { n: "INSALATA", d: ["insalata", "^lattuga"], peso: 2 },
    { n: "SALSA", d: ["salsa", "salse"], peso: 2 },
    { n: "SALSA PICCANTE", d: ["salsa piccante"], peso: 1 },
    { n: "SALSA BARBECUE", d: ["salsa barbecue", "barbecue"], peso: 1 },
    { n: "OLIO PICCANTE", d: ["olio piccante"], peso: 1 },
    { n: "NUTELLA", d: ["nutella"], peso: 1 },
    { n: "CIPOLLA CARAMELLATA", d: ["cipolla caramellata"], peso: 1 },
    { n: "DOPPIA CARNE", d: ["doppia carne", "doppio hamburger"], peso: 1, intera: true, agg: "SVIZZERA" },
    // --- aggiunti il 19/12/2026 con le ricette (tardi: true = all'orecchio si insegnano nel blocco 8) ---
    // quello che c'è dentro i burger, con i nomi delle varianti di DISH
    { n: "SVIZZERA", d: ["carne", "svizzera", "hamburger"], peso: 2, tardi: true },
    { n: "COTOLETTA", d: ["cotoletta", "cotoletta di pollo"], peso: 2, tardi: true },
    { n: "CHEDDAR BIANCO", d: ["cheddar bianco"], peso: 1, tardi: true },
    { n: "CIPOLLA SOTTO ACETO", d: ["cipolla sotto aceto", "cipolla marinata"], peso: 1, tardi: true },
    { n: "PANCETTA ROSOLATA", d: ["pancetta rosolata", "pancetta croccante"], peso: 1, tardi: true },
    { n: "POMODORO CUORE DI BUE", d: ["cuore di bue", "pomodoro cuore di bue", "pomodoro a fette"], peso: 1, tardi: true },
    // parola generica: quale formaggio è lo dice la ricetta del prodotto (vedi GENERICHE)
    { n: "FORMAGGIO", d: ["formaggio", "formaggi"], peso: 2, tardi: true },
    // ingredienti del pannello nuovo e delle insalatone
    { n: "MORTADELLA", d: ["mortadella"], peso: 1, tardi: true },
    // sono fra le aggiunte di DISH e l'orecchio non le aveva: «patatine senza sale» diventava «senza salsa» (30/12/2026)
    { n: "PISTACCHIO", d: ["pistacchio", "granella di pistacchio", "granella di pistacchi", "crema di pistacchio", "pistacchi"], peso: 1, tardi: true },
    { n: "OLIO", d: ["olio", "olio di oliva", "olio d'oliva"], peso: 1, tardi: true },
    { n: "SALE", d: ["sale"], peso: 1, tardi: true },
    { n: "STRACCIATA DI BUFALA", d: ["stracciata di bufala", "stracciata", "stracciatella"], peso: 1, tardi: true },
    { n: "CROSTINI", d: ["crostini", "crostini di pane"], peso: 1, tardi: true },
    { n: "PANE", d: ["pane"], peso: 1, tardi: true },
    // parole che vogliono dire più ingredienti insieme (vedi GRUPPI): «senza verdure», «senza salumi»
    { n: "VERDURE", d: ["verdura"], peso: 1, tardi: true },
    { n: "SALUMI", d: ["salumi", "affettati"], peso: 1, tardi: true }
  ];

  // Ricette dai menù burger stampati (2024, 2025 e pannello di novembre 2026) e da quello che ha detto Dorjan il 06/12/2026.
  // «SALSA» è la salsa di quel burger, qualunque sia; «PANE» è il bun («senza pane», «solo pane e carne»).
  // Nell'app HACCP Dodi Burger e Classic Burger sono scambiati: qui valgono i menù.
  var BURGER = [
    { n: "DODI BURGER", d: ["dodi burger", "dodi"], peso: 8, c: "PANE, SVIZZERA, CHEDDAR, CIPOLLA SOTTO ACETO, PANCETTA ROSOLATA, SALSA" },
    { n: "CHICKEN BURGER", d: ["chicken burger", "chicken"], peso: 5, c: "PANE, COTOLETTA, INSALATA, POMODORO CUORE DI BUE, SALSA" },
    { n: "CLASSIC BURGER", d: ["classic burger", "classic"], peso: 3, c: "PANE, SVIZZERA, INSALATA, POMODORO CUORE DI BUE, SALSA" },
    { n: "BURGERREDOLO", d: ["burger edolo", "burger re dolo", "edolo", "~burgerredolo", "~burger redolo"], peso: 3, c: "PANE, SVIZZERA, CHEDDAR BIANCO, CIPOLLA CARAMELLATA, SALSA" },
    { n: "VEGGIE BURGER", d: ["veggie burger", "burger vegetariano", "veggie"], peso: 1 }
  ];

  var FRITTI = [
    { n: "PATATE FRITTE", d: ["patate fritte", "patatine fritte", "~patate", "^patatina", "^patatina fritta"], peso: 8, f: true },
    { n: "NUGGETS", d: ["nuggets", "nuggets di pollo", "nugget"], peso: 3 },
    { n: "MOZZARELLINE FRITTE", d: ["mozzarelline fritte", "mozzarelline"], peso: 2, f: true },
    { n: "ANELLI DI CIPOLLA", d: ["anelli di cipolla", "~anelli cipolla", "~anelli di pollo", "~anelli pollo", "~anelli"], peso: 2 },
    { n: "CROCCHETTE DI PATATE", d: ["crocchette di patate", "crocchette"], peso: 2, f: true },
    { n: "ALETTE DI POLLO ALLA PAPRICA", d: ["alette di pollo alla paprica", "alette di pollo", "alette"], peso: 1, f: true }
  ];

  // Le piadine con nome valgono solo dopo la parola «piadina».
  var PIADINE = [
    { n: "CRUDO", d: ["crudo"], peso: 3, c: "CRUDO, STRACCHINO, RUCOLA" },
    { n: "CAPRESE", d: ["caprese"], peso: 2, c: "BUFALA, POMODORINI, ORIGANO" },
    { n: "MODENA", d: ["modena"], peso: 1, c: "PANCETTA, RUCOLA, GRANA, ACETO BALSAMICO" },
    { n: "SAGRA", d: ["sagra"], peso: 1, c: "SALSICCIA, CIPOLLA, PROVOLA, MAIONESE" },
    { n: "PRIMAVERA", d: ["primavera"], peso: 1, c: "COTTO, FONTINA" },
    { n: "DODI", d: ["dodi"], peso: 2, c: "SALSICCIA, CIPOLLA, PEPERONI, SALSA PICCANTE, PROVOLA" },
    { n: "SHERYL", d: ["sheryl"], peso: 1, c: "CRUDO, PHILADELPHIA, POMODORINI, INSALATA" },
    { n: "NEELA", d: ["nela", "nilla"], peso: 1, c: "PANCETTA, MOZZARELLA, PATATINE" },
    { n: "TERZ", d: ["terzo", "terzi"], peso: 1, c: "COTTO, RUCOLA, GRANA, ACETO BALSAMICO" },
    { n: "LOLLO", d: ["lollo"], peso: 1, c: "SALMONE, PHILADELPHIA, INSALATA, POMODORINI" },
    { n: "DEP", d: ["dep"], peso: 1, c: "COTTO, MOZZARELLA, POMODORI SECCHI, BASILICO" },
    { n: "FILLO", d: ["fillo"], peso: 1, c: "MOZZARELLA, STRACCHINO, POMODORI SECCHI, RUCOLA, NOCI" },
    { n: "FANCI-FANCI", d: ["fancy fancy", "franci franci"], peso: 1, c: "SALSICCIA, PROVOLA, ZUCCHINE" },
    { n: "MICHELA", d: ["michela"], peso: 1, c: "SPECK, PROVOLA, FUNGHI" },
    { n: "PACI", d: ["paci"], peso: 1, c: "COTTO, FONTINA, RUCOLA, FUNGHI" },
    { n: "VIKI", d: ["viki"], peso: 1, c: "MELANZANE, POMODORI SECCHI, MOZZARELLA, ZUCCHINE" },
    { n: "GIO", d: ["gio"], peso: 1, c: "CRUDO, BUFALA, BASILICO" },
    { n: "ERSPLENDITO", d: ["er splendido", "splendido"], peso: 1, c: "FUNGHI, SPECK, SCAMORZA, RUCOLA, GRANA, NOCI" },
    { n: "DIETOLOGO", d: ["dietologo"], peso: 1, c: "COTTO, VERDURE GRIGLIATE" },
    { n: "RIKI", d: ["riki"], peso: 1, c: "BUFALA, PANCETTA, RUCOLA, NOCI" },
    { n: "NUTELLA", d: ["nutella"], peso: 2, c: "NUTELLA" }
  ];

  // I panini escono in comanda Pizzeria. Valgono solo dopo la parola «panino»: i loro nomi somigliano troppo
  // ad altre parole (boscaiolo / boscaiola, jonny / con) per fidarsi quando sono detti da soli.
  var PANINI = [
    { n: "ALL'ARRABBIATA", d: ["all'arrabbiata", "arrabbiata"], peso: 1, c: "POMODORO, MOZZARELLA, FUNGHI, SALAME PICCANTE" },
    { n: "ALPINO", d: ["alpino"], peso: 1, c: "MOZZARELLA, SALSICCIA, FONTINA, PATATINE" },
    { n: "BOSCAIOLO", d: ["boscaiolo"], peso: 1, c: "MOZZARELLA, MELANZANE, SPECK, 4 FORMAGGI" },
    { n: "INGORDO", d: ["ingordo"], peso: 1, c: "WURSTEL, PEPERONI, CIPOLLA CARAMELLATA, CHEDDAR BIANCO, SALSA" },
    { n: "JONNY", d: ["jonny", "johnny", "~giovanni"], peso: 1, c: "MOZZARELLA, WURSTEL, PATATINE" },
    { n: "MESSICANA", d: ["messicana", "messicano"], peso: 1, c: "MOZZARELLA, PANCETTA, CIPOLLA, PEPERONCINO, GRANA" },
    { n: "ZINGARATA", d: ["zingarate", "zingara"], peso: 1, c: "MOZZARELLA, PANCETTA, MELANZANE, ZOLA" }
  ];

  // Le insalatone valgono solo dopo «insalata» o «insalatona».
  var INSALATONE = [
    { n: "BETTY", d: ["betty"], peso: 1, c: "INSALATA, OLIVE, POMODORI SECCHI, TONNO, BUFALA" },
    { n: "CAPRESE", d: ["caprese"], peso: 1, c: "BUFALA, POMODORINI, BASILICO" },
    { n: "IMPERIALE", d: ["imperiale"], peso: 1, c: "INSALATA, CROSTINI, PANCETTA, GRANA" },
    { n: "NORDICA", d: ["nordica"], peso: 1, c: "INSALATA, POMODORINI, RUCOLA, SALMONE, TONNO" }
  ];

  var BEVANDE = [
    { n: "COCA COLA", d: ["coca cola", "coca", "+coche", "^lattina di coca", "+lattine di coca", "^coca in lattina"], peso: 8, f: true },
    { n: "COCA COLA BOTTIGLIA", d: ["bottiglia di coca cola", "coca cola grande", "coca grande", "coca cola in bottiglia", "^coca in bottiglia", "+coche in bottiglia", "+coche grandi", "^bottiglia di coca", "+bottiglie di coca"], peso: 2, f: true },
    { n: "COCA ZERO", d: ["coca zero", "coca cola zero", "+coche zero"], peso: 3, f: true },
    { n: "FANTA", d: ["fanta"], peso: 3, f: true },
    { n: "SPRITE", d: ["sprite"], peso: 2, f: true },
    { n: "ACQUA NATURALE", d: ["acqua naturale", "acqua liscia", "+acque naturali", "^bottiglia d'acqua naturale", "^bottiglietta d'acqua naturale", "+bottigliette d'acqua naturale"], peso: 3, f: true },
    { n: "ACQUA FRIZZANTE", d: ["acqua frizzante", "acqua gassata", "+acque frizzanti", "^acqua gasata", "+acque gasate", "^bottiglia d'acqua frizzante", "^bottiglietta d'acqua frizzante", "+bottigliette d'acqua frizzante"], peso: 2, f: true },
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
  // "burger" è il nome quando la riga è un burger (su DISH i burger hanno AL SANGUE, COTTURA MEDIA, BEN COTTO);
  // "solo" = vale solo per quel tipo di riga. Le forme con "^" sono state aggiunte dopo (vedi in cima).
  var COTTURE = [
    { n: "BEN COTTA", d: ["ben cotta", "ben cotte", "cotta bene", "molto cotta", "^ben cotto", "^ben cotti", "^cotto bene", "^bella cotta", "^più cotta"], burger: "BEN COTTO" },
    { n: "POCO COTTA", d: ["poco cotta", "poco cotte", "cotta poco", "^poco cotto", "^meno cotta", "^non troppo cotta"], burger: "POCO COTTO" },
    { n: "SOTTILE", d: ["sottile", "sottili", "bassa", "fina"] },
    { n: "TAGLIATA", d: ["tagliata", "tagliate", "a spicchi", "^già tagliata", "^tagliato", "^tagliati"] },
    { n: "TIRATA", d: ["tirata"] },
    { n: "ALTA", d: ["alta", "alto", "impasto alto", "^doppio impasto"] },
    { n: "BABY", d: ["baby"] },
    { n: "BASE MARGHERITA", d: ["^base margherita"], solo: "pizza" },      // «una bufala base margherita» (scritta così dalle ragazze su DISH, 29/12/2026): una nota per chi la fa, non un'altra pizza
    { n: "AL SANGUE", d: ["^al sangue"], solo: "burger" },
    { n: "COTTURA MEDIA", d: ["^cottura media", "^media cottura"], solo: "burger" }
  ];
  COTTURE.forEach(function (c) {
    c.prime = c.d.filter(function (f) { return f.charAt(0) !== "^"; });
    c.tardi = c.d.filter(function (f) { return f.charAt(0) === "^"; }).map(function (f) { return f.slice(1); });
    c.d = c.prime.concat(c.tardi);
  });

  // Dove va un ingrediente: «rucola a parte», «crudo fuori cottura», «bufala a crudo», «mozzarella in cottura» (come su DISH).
  var DOVE = [
    { n: "A PARTE", d: ["a parte"] },
    { n: "FUORI COTTURA", d: ["fuori cottura", "a crudo", "dopo cottura", "dopo la cottura", "a fine cottura", "all'uscita", "in uscita"] },
    { n: "IN COTTURA", d: ["in cottura"] }
  ];

  // ---------- le ricette: parole generiche, nomi che cambiano da un reparto all'altro, genere ----------
  // Parole generiche: a quale ingrediente si riferiscono lo dice la ricetta del prodotto. Vale il primo dell'elenco che c'è nella ricetta.
  //   «capricciosa senza prosciutto» -> − COTTO · «magistrale senza prosciutto» -> − CRUDO
  //   «dodi burger senza cipolla» -> − CIPOLLA SOTTO ACETO · «burger redolo senza cipolla» -> − CIPOLLA CARAMELLATA
  var GENERICHE = {
    "prosciutto": ["COTTO", "CRUDO"],
    "funghi": ["FUNGHI", "PORCINI"],
    "cipolla": ["CIPOLLA", "CIPOLLA SOTTO ACETO", "CIPOLLA CARAMELLATA"],
    "cipolle": ["CIPOLLA", "CIPOLLA SOTTO ACETO", "CIPOLLA CARAMELLATA"],
    "pancetta": ["PANCETTA", "PANCETTA ROSOLATA"],
    "bacon": ["PANCETTA ROSOLATA", "PANCETTA"],
    "pomodoro": ["POMODORO", "POMODORO CUORE DI BUE"],
    "mozzarella": ["MOZZARELLA", "BUFALA"],
    "cheddar": ["CHEDDAR", "CHEDDAR BIANCO"],
    "formaggio": ["MOZZARELLA", "CHEDDAR", "CHEDDAR BIANCO", "BUFALA", "PROVOLA", "FONTINA", "STRACCHINO", "SCAMORZA", "PHILADELPHIA", "ZOLA", "GRANA", "4 FORMAGGI"],
    "formaggi": ["MOZZARELLA", "CHEDDAR", "CHEDDAR BIANCO", "BUFALA", "PROVOLA", "FONTINA", "STRACCHINO", "SCAMORZA", "PHILADELPHIA", "ZOLA", "GRANA", "4 FORMAGGI"],
    "carne": ["SVIZZERA", "COTOLETTA"],
    "hamburger": ["SVIZZERA", "COTOLETTA"],
    "doppia carne": ["SVIZZERA", "COTOLETTA"],
    "doppio hamburger": ["SVIZZERA", "COTOLETTA"],
    "salsa": ["SALSA", "SALSA PICCANTE", "MAIONESE", "SALSA BARBECUE"],
    "salse": ["SALSA", "SALSA PICCANTE", "MAIONESE", "SALSA BARBECUE"],
    "grana": ["GRANA", "GRANA SCAGLIE"],
    "parmigiano": ["GRANA", "GRANA SCAGLIE"],
    "insalata": ["INSALATA"],
    "lattuga": ["INSALATA"]
  };
  // Parole che vogliono dire più ingredienti insieme: con «senza» si tolgono tutti quelli che ci sono nella ricetta, e la cassiera
  // vede un (?) per controllare. «dodi burger senza verdure», «capricciosa senza verdure», «porcellino senza salumi».
  var VERDURE_TUTTE = ["INSALATA", "POMODORO CUORE DI BUE", "CIPOLLA SOTTO ACETO", "CIPOLLA CARAMELLATA", "CIPOLLA", "FUNGHI", "PORCINI", "CARCIOFI", "OLIVE",
    "MELANZANE", "ZUCCHINE", "PEPERONI", "SPINACI", "RUCOLA", "RADICCHIO", "POMODORINI", "FRIARIELLI", "CIME DI RAPA", "VERDURE GRIGLIATE", "POMODORI SECCHI"];
  var SALUMI_TUTTI = ["COTTO", "CRUDO", "SPECK", "SALAME PICCANTE", "PANCETTA", "PANCETTA ROSOLATA", "WURSTEL", "SALSICCIA", "MORTADELLA"];
  var GRUPPI = { "verdure": VERDURE_TUTTE, "verdura": VERDURE_TUTTE, "salumi": SALUMI_TUTTI, "affettati": SALUMI_TUTTI };

  // Se nella ricetta non c'è (o la ricetta non si sa): come si chiama quell'ingrediente in quel reparto.
  var PER_CATEGORIA = {
    burger: { "pancetta": "PANCETTA ROSOLATA", "bacon": "PANCETTA ROSOLATA", "pomodoro": "POMODORO CUORE DI BUE", "formaggio": "CHEDDAR", "formaggi": "CHEDDAR",
      "carne": "SVIZZERA", "hamburger": "SVIZZERA", "cipolla": "CIPOLLA", "cipolle": "CIPOLLA", "insalata": "INSALATA" },
    piadina: { "pomodoro": "POMODORO CUORE DI BUE", "bacon": "PANCETTA", "formaggio": "FORMAGGIO", "formaggi": "FORMAGGIO", "insalata": "INSALATA" },
    panino: { "bacon": "PANCETTA", "formaggio": "FORMAGGIO", "formaggi": "FORMAGGIO", "insalata": "INSALATA" },
    insalatona: { "bacon": "PANCETTA", "formaggio": "FORMAGGIO", "formaggi": "FORMAGGIO", "insalata": "INSALATA" },
    pizza: { "bacon": "PANCETTA", "carne": "CARNE", "hamburger": "CARNE", "insalata": "INSALATA" }
  };
  // Aggiunte che non si capiscono senza chiedere: la cassiera vede la domanda accanto alla riga.
  var AMBIGUE = {
    burger: { "cipolla": "sotto aceto o caramellata?", "cipolle": "sotto aceto o caramellata?" },
    piadina: { "formaggio": "quale?", "formaggi": "quale?" },
    panino: { "formaggio": "quale?", "formaggi": "quale?" },
    insalatona: { "formaggio": "quale?", "formaggi": "quale?" },
    pizza: { "carne": "quale?", "hamburger": "quale?", "formaggio": "quale?", "formaggi": "quale?" }
  };

  // Genere e numero degli ingredienti, per scrivere POCA MOZZARELLA, POCO POMODORO, POCHI FUNGHI, POCHE OLIVE, DOPPIO CHEDDAR.
  var GENERE = {};
  [["f", "MOZZARELLA, BUFALA, SALSICCIA, CIPOLLA, PANCETTA, RUCOLA, PROVOLA, PANNA, FONTINA, SCAMORZA, PHILADELPHIA, MAIONESE, INSALATA, SALSA, " +
    "SALSA PICCANTE, SALSA BARBECUE, NUTELLA, CIPOLLA CARAMELLATA, CIPOLLA SOTTO ACETO, PANCETTA ROSOLATA, SVIZZERA, COTOLETTA, MORTADELLA, " +
    "STRACCIATA DI BUFALA, CARNE"],
   ["m", "POMODORO, COTTO, CRUDO, TONNO, ZOLA, GORGONZOLA, SPECK, RADICCHIO, SALMONE, STRACCHINO, SALAME PICCANTE, GRANA, ACETO BALSAMICO, AGLIO, ORIGANO, " +
    "PEPERONCINO, BASILICO, KETCHUP, CHEDDAR, CHEDDAR BIANCO, BACON, OLIO PICCANTE, POMODORO CUORE DI BUE, FORMAGGIO, PANE, PISTACCHIO, OLIO, SALE"],
   ["fp", "PATATINE, ACCIUGHE, CIME DI RAPA, MELANZANE, NOCI, OLIVE, ZUCCHINE, UOVA, VERDURE GRIGLIATE, GRANA SCAGLIE"],
   ["mp", "WURSTEL, FUNGHI, CARCIOFI, POMODORINI, PORCINI, SPINACI, CAPPERI, PEPERONI, FRIARIELLI, POMODORI SECCHI, CROSTINI"]
  ].forEach(function (g) { g[1].split(", ").forEach(function (n) { GENERE[n] = g[0]; }); });
  // …e dei modi di dire che hanno un genere diverso dal nome in comanda (servono per l'articolo nelle frasi dell'orecchio)
  var GENERE_DETTO = { "prosciutto": "m", "prosciutto cotto": "m", "prosciutto crudo": "m", "bacon": "m", "carne": "f", "hamburger": "m", "formaggio": "m",
    "lattuga": "f", "salame": "m", "salamino": "m", "zucchini": "mp", "uovo": "m", "cipolle": "fp", "cuore di bue": "m", "funghi porcini": "mp",
    "scaglie di grana": "fp", "grana a scaglie": "m", "parmigiano": "m", "alici": "fp", "gorgonzola": "m", "zola": "m", "balsamico": "m",
    "carciofini": "mp", "mozzarella di bufala": "f", "stracciata": "f", "stracciatella": "f", "barbecue": "f",
    "verdura": "f", "verdure": "fp", "salumi": "mp", "affettati": "mp" };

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

  // Aggiunti il 29/12/2026 (blocco 9): i nomi più comuni che mancavano e altri cognomi emiliani. Sono nomi in uso ovunque, non vengono da clienti.
  // Un nome che manca non resta vuoto: l'orecchio scrive quello che conosce di più vicino, o una parola del menu («Casini» → «carciofini»).
  var NOMI_2 = ("debora sabrina sonia patrizia antonella raffaella ivan omar walter bruno franco franca carla carlotta emma ginevra matilde nicole noemi rebecca vittoria asia anita caterina nadia tiziana " +
    "loredana donatella mirco loris ivano denis samuele samuel emanuele edoardo diego pasquale salvatore vincenzo gennaro raffaele sergio umberto vittorio valerio fabrizio maurizio gianluca giancarlo graziano " +
    "erika jessica katia lorena luciana marta miriam teresa susanna sandra sandro renato renata rita romina mirella milena manuela").split(" ");
  var COGNOMI_2 = ("vaccari baraldi malagoli vandelli zanasi casolari gualtieri pini forghieri selmi barbolini bertani iori campani bonacini braglia catellani davoli fantini fantuzzi ferrarini fornaciari " +
    "lusetti manzini menozzi morelli reverberi torelli zanichelli zanetti casini costi ghirardini magnani severi baroni gilioli guidetti zini bertolani corsini landini ruini bernardi cantelli gandolfi piacentini " +
    "tondelli venturelli venturi bedeschi fiorini orlandi olivieri serafini silvestri tosi turrini zannoni esposito").split(" ");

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

  // Parole di contorno aggiunte dopo (blocco 8): i modi di chiedere una modifica.
  var CONTORNO_2 = [
    "ma", "ma con", "ma senza", "però", "però con", "però senza", "invece", "invece di", "invece del", "invece della", "invece dei", "invece delle",
    "al posto", "al posto di", "al posto del", "al posto della", "al posto dello", "al posto dei", "al posto delle", "al posto degli",
    "non", "non voglio", "non la voglio", "non lo voglio", "non li voglio", "non le voglio", "non mi metti", "non ci metti", "non metterci", "non mettere",
    "niente", "togli", "toglimi", "togliere", "leva", "levami", "toglila", "toglilo", "metti", "mettici", "ci metti", "mi metti", "mettere", "aggiungi",
    "aggiungimi", "cambia", "sostituisci", "solo", "soltanto", "solamente", "in più", "extra", "sopra", "con sopra", "dentro", "con dentro",
    "poca", "poco", "pochi", "poche", "tanta", "tanto", "tanti", "tante", "molta", "molto", "abbondante", "troppa", "troppo", "non troppa", "non troppo",
    "senza troppa", "meno", "un po'", "un po' di", "con un po' di", "appena", "normale", "normali", "così com'è", "senza niente", "con tutto",
    "l'altra", "l'altro", "le altre", "gli altri", "tutte e due", "tutti e due", "tutte e tre", "tutti e tre", "entrambe", "entrambi",
    "una sì e una no", "una normale", "uno normale", "sì", "no", "quella", "quello", "quelle", "col", "coi"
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
      if (f.charAt(0) === "^") return { t: f.slice(1), plurale: false, tardi: true };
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
      if (v.tardi) x.tardi = true;
      if (v.ingTardi) { x.ing = true; x.ingTardi = true; }
      for (var k in extra || {}) x[k] = extra[k];
      // la ricetta: quella scritta, oppure (pizze che si chiamano come l'ingrediente) pomodoro, mozzarella e l'ingrediente
      if (v.c) x.c = v.c.split(", ");
      else if (x.cat === "pizza" && x.ing && !x.soloIng) x.c = ["POMODORO", "MOZZARELLA", x.agg || x.n];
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

  // ---------- margherita o bianca più un ingrediente: si parte dall'ingrediente ----------
  // Dorjan, 29/12/2026: «margherita con la salsiccia vale come una salsiccia, margherita con le patate vale come una patate: se il cliente dice bianca o margherita più un
  // ingrediente, noi partiamo direttamente dall'altro ingrediente». Vale per la comanda, per il prezzo e per riconoscere la ragazza che rilegge «allora una salsiccia».
  // Con più ingredienti «si parte sempre dal più caro, secondo gli ingredienti» (Dorjan, 29/12/2026): la pizza che costa di più fra quelle di quegli ingredienti, compresa
  // quella che ne ha due nel nome (zola e noci); a pari prezzo quella dell'ingrediente che in aggiunta costa di più, poi la prima detta. Così «cipolla e salsiccia» e «salsiccia
  // e cipolla» sono la stessa pizza allo stesso prezzo. Vale anche senza dire margherita, se il conto cambia: «una cipolla con la salsiccia» è una salsiccia con la cipolla.
  // La bufala no: non ha la mozzarella, quindi non si può scambiare con un'altra. Un ingrediente che non ha la sua pizza (grana, uova, panna…) resta un'aggiunta. Con la bianca resta «− POMODORO».
  var PIZZA_DI = {}, INGREDIENTI_DI = {}, RICETTA_DI = {}, SENZA_POMODORO = "\u2212 POMODORO";
  var COMPOSTE = [["ZOLA E NOCI", "ZOLA", "NOCI"], ["ZOLA E SALAMINO", "ZOLA", "SALAME PICCANTE"], ["CIME DI RAPA E ACCIUGHE", "CIME DI RAPA", "ACCIUGHE"]];
  VOCI.forEach(function (v) {
    if (v.cat === "pizza" && !v.soloIng) RICETTA_DI[v.n] = v.c || [];
    if (v.cat === "pizza" && v.ing) PIZZA_DI[v.agg || v.n] = v.n; else if (v.soloIng && v.pizza) PIZZA_DI[v.n] = v.pizza;
  });
  PIZZA_DI["4 FORMAGGI"] = "4 FORMAGGI";
  // [la pizza, il suo ingrediente in aggiunta], in euro da asporto: servono solo a scegliere la più cara. Sono quelli di cassa/listino.js e ricette.test.js controlla che
  // siano uguali: se si cambia listino vanno cambiati anche qui.
  var EURO_DI = {
    "SALMONE": [8.5, 2.5], "CRUDO": [8.5, 1.5], "SPECK": [8.5, 1.5], "4 FORMAGGI": [8.5, 1], "ZOLA E NOCI": [8.5, 9], "ZOLA E SALAMINO": [8.5, 9], "CIME DI RAPA E ACCIUGHE": [8.5, 9],
    "BUFALA": [8, 1.5], "CIME DI RAPA": [8, 1], "PORCINI": [8, 1], "TONNO": [8, 1], "VERDURE GRIGLIATE": [8, 1], "COTTO": [8, 0.5], "DIAVOLA": [8, 0.5], "PANCETTA": [8, 0.5],
    "SALSICCIA": [8, 0.5], "WURSTEL": [8, 0.5], "ACCIUGHE": [7.5, 0.5], "CARCIOFI": [7.5, 0.5], "FUNGHI": [7.5, 0.5], "GORGONZOLA": [7.5, 0.5], "MELANZANE": [7.5, 0.5],
    "NOCI": [7.5, 0.5], "OLIVE": [7.5, 0.5], "PATATINE": [7.5, 0.5], "PEPERONI": [7.5, 0.5], "POMODORINI": [7.5, 0.5], "RADICCHIO": [7.5, 0.5], "RUCOLA": [7.5, 0.5],
    "SPINACI": [7.5, 0.5], "STRACCHINO": [7.5, 0.5], "ZUCCHINE": [7.5, 0.5], "CIPOLLA": [7, 0.5]
  };      // (le pizze coi due ingredienti nel nome hanno 9: a pari prezzo vincono loro)
  Object.keys(PIZZA_DI).forEach(function (x) { INGREDIENTI_DI[PIZZA_DI[x]] = [x]; });
  COMPOSTE.forEach(function (x) { INGREDIENTI_DI[x[0]] = [x[1], x[2]]; });
  var AGGIUNTA = /^\+ (?:(DOPPI[AOEI]|POC[AO]|POCH[EI]|TANT[AOEI]) )?(.+?)(?: (A PARTE|FUORI COTTURA|IN COTTURA))?$/;
  function aggiunte(mod) { return (mod || []).map(function (t) { var m = AGGIUNTA.exec(t); return m ? { t: t, quanto: m[1] || "", ing: m[2], dove: m[3] || "" } : null; }).filter(Boolean); }
  // «una cipolla con la salsiccia» scritta come se fosse una margherita: [+ CIPOLLA, + SALSICCIA]. null = da questa pizza non ci si sposta
  function conIlSuo(n, mod) {
    var suo = INGREDIENTI_DI[n], via = false, dentro = "", resto = [];
    if (!suo || suo.length !== 1 || RICETTA_DI[n].indexOf("MOZZARELLA") < 0) return null;
    mod.forEach(function (t) {
      var a = /^\+ /.test(t) ? AGGIUNTA.exec(t) : null, nota = /^[+\u2212] /.test(t) ? null : AGGIUNTA.exec("+ " + t);
      if (t === "\u2212 " + suo[0]) via = true;
      if (a && a[2] === suo[0] && /^DOPPI/.test(a[1] || "") && !dentro) dentro = t; else if (nota && nota[2] === suo[0] && !dentro) dentro = "+ " + t; else resto.push(t);
    });
    return via ? null : [dentro || "+ " + suo[0]].concat(resto);
  }
  function unaPizza(n, mod, dubbio, sempre) {
    var sua = n !== "MARGHERITA" && n !== "BIANCA", nome = "", scelti = [], out = [], agg;
    if (sua && !(mod.length && (mod = conIlSuo(n, mod)))) return null;
    agg = aggiunte(mod);
    function prova(pizza, chi) {      // (la prima che arriva resta, se le altre non costano di più)
      var a = EURO_DI[pizza] || [0, 0], b = EURO_DI[nome] || [-1, 0];
      if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) { nome = pizza; scelti = chi; }
    }
    agg.forEach(function (a) { if (PIZZA_DI[a.ing] && !(sua && a.ing === "BUFALA")) prova(PIZZA_DI[a.ing], [a]); });
    COMPOSTE.forEach(function (x) { var due = [x[1], x[2]].map(function (i) { return agg.filter(function (a) { return a.ing === i; })[0]; }); if (due[0] && due[1]) prova(x[0], due); });
    // «con la bufala al posto della mozzarella»: è una bufala, con sopra il resto
    if (!sua && mod.indexOf("\u2212 MOZZARELLA") >= 0) agg.some(function (a) { if (a.ing !== "BUFALA") return false; nome = "BUFALA"; scelti = [a]; return true; });
    if (!nome || nome === n) return null;
    // chi ha detto il nome di una pizza la ritrova con quel nome, se il conto viene uguale: «una diavola con lo zola» costa già come una zola e salamino
    if (sua) {
      var diPiu = function (via) { return agg.reduce(function (t, a) { return t + (PIZZA_DI[a.ing] && via.indexOf(a.ing) < 0 ? EURO_DI[PIZZA_DI[a.ing]][1] : 0); }, 0); };
      if (EURO_DI[nome][0] + diPiu(INGREDIENTI_DI[nome]) === EURO_DI[n][0] + diPiu(INGREDIENTI_DI[n])) return null;
    }
    // finché c'è la domanda «sopra questa, o un'altra pizza?», «dentro o a parte?» la riga resta com'è stata detta
    if (!sempre && String(dubbio || "").split("; ").some(function (d) { return /in pi\u00f9, o \u00e8 un'altra|dentro o a parte/.test(d) && scelti.some(function (a) { return d.indexOf(a.ing + ":") === 0 || d.indexOf(PIZZA_DI[a.ing] + ":") === 0; }); })) return null;
    mod.forEach(function (t) {
      var a = scelti.filter(function (x) { return x.t === t; })[0];
      if (!a) { if (!(n === "BIANCA" && t === "+ POMODORO") && !(t === "\u2212 MOZZARELLA" && RICETTA_DI[nome].indexOf("MOZZARELLA") < 0)) out.push(t); }      // (nella bufala la mozzarella non c'è già)
      else if (/^DOPPI/.test(a.quanto)) out.push(t);
      else if (a.quanto || a.dove) out.push(t.slice(2));
    });
    if (n === "BIANCA" && mod.indexOf("+ POMODORO") < 0 && out.indexOf(SENZA_POMODORO) < 0 && RICETTA_DI[nome].indexOf("POMODORO") >= 0) out.unshift(SENZA_POMODORO);
    return { n: nome, mod: out };
  }
  // -> la riga come va scritta e pagata, oppure null se non cambia. «sempre»: anche se c'è ancora una domanda (serve al prezzo)
  function partiDa(r, sempre) {
    var o = {}, d, cambia = false;
    if (!r || (r.cat !== "pizza" && r.cat !== "mezzometro")) return null;
    if (r.cat === "pizza") { if (!(d = unaPizza(r.n, r.mod || [], r.dubbio, sempre))) return null; }
    else {
      var gusti = (r.gusti || []).map(function (g) { var x = g.n === "MARGHERITA" || g.n === "BIANCA" ? unaPizza(g.n, g.mod || [], r.dubbio, sempre) : null; if (!x) return g; cambia = true; var y = {}; for (var q in g) y[q] = g[q]; y.n = x.n; y.mod = x.mod; return y; });
      if (!cambia) return null; d = { gusti: gusti };
    }
    for (var k in r) o[k] = r[k];
    for (k in d) o[k] = d[k];
    // «una margherita con le verdure grigliate, senza peperoni»: nella verdure grigliate i peperoni ci sono
    if (d.n && r.dubbio) o.dubbio = r.dubbio.split("; ").filter(function (x) { var m = /^(.+): non c'\u00e8$/.exec(x); return !(m && RICETTA_DI[d.n].indexOf(m[1]) >= 0); }).join("; ");
    return o;
  }
  // Il contrario, per i confronti: la pizza scritta come margherita più i suoi ingredienti (SALSICCIA -> MARGHERITA + SALSICCIA · BIANCA -> MARGHERITA − POMODORO).
  // null = non è una di queste
  function comeMargherita(r) {
    var suoi = r.n === "MARGHERITA" ? [] : r.n === "BIANCA" ? [SENZA_POMODORO] : INGREDIENTI_DI[r.n] ? INGREDIENTI_DI[r.n].map(function (x) { return "+ " + x; }) : null, o = {};
    if (r.cat !== "pizza" || !suoi) return null;
    for (var k in r) o[k] = r[k];
    o.n = "MARGHERITA"; o.mod = suoi.concat((r.mod || []).filter(function (t) { return suoi.indexOf(t) < 0; }));
    o.con = aggiunte(o.mod).map(function (a) { return a.ing; }).filter(function (x, q, l) { return l.indexOf(x) === q; }).sort().join("|");
    return o;
  }
  aggiungi(MENU, "menu", "conto", { m: true });

  // ---------- come si dice un ingrediente ----------
  // I modi di dire l'ingrediente «nome» di una ricetta: le forme della sua voce più le parole generiche che, per quella ricetta,
  // vogliono dire proprio lui («prosciutto» per il COTTO della capricciosa, «cipolla» per la CIPOLLA SOTTO ACETO del dodi burger).
  var MODI_GIA_VISTI = {}; // (per non rifare il conto migliaia di volte quando si generano le frasi)
  function modiDiDire(nome, ricetta) {
    var chiaveModi = nome + "|" + ricetta.join(","), out = MODI_GIA_VISTI[chiaveModi];
    if (out) return out.slice();
    out = [];
    VOCI.forEach(function (v) {
      if (!v.ing || v.intera) return;
      v.forme.forEach(function (f) {
        if (f.plurale || f.sentita) return;
        var fam = GENERICHE[f.t], vale = null, k;
        if (fam) { for (k = 0; k < fam.length; k++) if (ricetta.indexOf(fam[k]) >= 0) { vale = fam[k]; break; } }
        else vale = v.agg || v.n;
        if (vale === nome && out.indexOf(f.t) < 0) out.push(f.t);
      });
    });
    MODI_GIA_VISTI[chiaveModi] = out;
    return out.slice();
  }
  function genereDi(detto, nome) { return GENERE_DETTO[detto] || GENERE[nome] || "m"; }
  // Forme con l'apostrofo che l'orecchio non ha fra le sue parole: lì l'articolo non si mette.
  var NON_DIRE = { "dell'origano": true };
  // «la cipolla», «il cheddar», «lo speck», «l'insalata», «i funghi», «gli spinaci», «le olive» (tipo "il")
  // «della cipolla», «del cheddar», «dello speck», «dell'insalata», «dei funghi», «degli spinaci», «delle olive» (tipo "del")
  function articolo(detto, nome, tipo) {
    var g = genereDi(detto, nome), del = tipo === "del";
    var vocale = /^[aeiouh]/.test(detto), impura = /^(s[bcdfgklmnpqrtvz]|z|gn|ps)/.test(detto), a;
    if (g === "f") a = vocale ? (del ? "dell'" : "l'") : (del ? "della " : "la ");
    else if (g === "m") a = vocale ? (del ? "dell'" : "l'") : impura ? (del ? "dello " : "lo ") : (del ? "del " : "il ");
    else if (g === "fp") a = del ? "delle " : "le ";
    else a = (vocale || impura) ? (del ? "degli " : "gli ") : (del ? "dei " : "i ");
    var t = a + detto;
    if (NON_DIRE[t.split(" ")[0]]) return del ? "di " + detto : detto; // «al posto di origano»
    return t;
  }
  var QUANTO = {
    poca: { f: "poca", m: "poco", fp: "poche", mp: "pochi" },
    tanta: { f: "tanta", m: "tanto", fp: "tante", mp: "tanti" },
    doppia: { f: "doppia", m: "doppio", fp: "doppie", mp: "doppi" }
  };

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
    // (le voci e le forme «tardi» restano fuori dai blocchi 1-7, che così non cambiano: si insegnano nel blocco 8)
    var ordinabili = VOCI.filter(function (v) { return !v.soloIng; });
    var ingredienti = VOCI.filter(function (v) { return v.ing && !v.intera && !v.tardi && !v.ingTardi; });
    var pizze = VOCI.filter(function (v) { return v.cat === "pizza"; });
    var liberi = ordinabili.filter(function (v) { return !v.soloDopo; });
    var cotture = [];
    COTTURE.forEach(function (c) { c.prime.forEach(function (f) { cotture.push(f); }); });

    function sing(v) { var f = v.forme.filter(function (x) { return !x.plurale && !x.sentita && !x.tardi; }); return f.length ? scegli(f).t : v.forme[0].t; }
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
        if (f.sentita || f.tardi) return;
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
        if (f.plurale || f.sentita || f.tardi) return;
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

    // 8. le ricette e le modifiche dette in tutti i modi (lingua-dodi-4, 19/12/2026). In fondo, come i blocchi 6 e 7.
    //    L'orecchio impara che cosa si toglie davvero da ogni prodotto («capricciosa senza carciofi», «dodi burger senza cipolla»)
    //    e i modi di chiederlo: «no», «niente», «al posto di», «invece di», «togli… metti…», «ma con», «solo», «poca», «tanta», «doppia».
    var tuttiIng = VOCI.filter(function (v) { return v.ing && !v.intera; });
    // (non le pizze che si chiamano come l'ingrediente: «una speck senza speck» non lo dice nessuno)
    var conRicetta = VOCI.filter(function (v) { return v.c && !v.soloIng && v.c.length > 1 && !(v.ing && !v.ingTardi); });
    var soloBurger = conRicetta.filter(function (v) { return v.cat === "burger"; });
    function formeDette(v) { return v.forme.filter(function (x) { return !x.plurale && !x.sentita; }).map(function (x) { return x.t; }); }
    var PREFISSO = { piadina: { s: "piadina", p: "piadine", f: true }, panino: { s: "panino", p: "panini", f: false }, insalatona: { s: "insalatona", p: "insalatone", f: true } };
    function prodottoDetto(v, n) { // «una capricciosa», «capricciosa», «un dodi burger», «una piadina crudo», «due margherite»
      var f = scegli(formeDette(v)), pre = PREFISSO[v.cat] || null, pl;
      if (n === 1 && !pre && rnd() < 0.12) return f;
      if (n > 1) { pl = v.forme.filter(function (x) { return x.plurale; }); if (pl.length) f = scegli(pl).t; }
      return conQuantita(v, n, f, pre);
    }
    var BASE = { "POMODORO": true, "MOZZARELLA": true, "PANE": true };
    // che cosa si aggiunge di solito a ogni tipo di prodotto (nomi come in comanda)
    var AGGIUNTE = {
      pizza: [],
      burger: ["CHEDDAR", "CHEDDAR", "CHEDDAR", "CHEDDAR BIANCO", "PANCETTA ROSOLATA", "PANCETTA ROSOLATA", "PANCETTA ROSOLATA", "CIPOLLA CARAMELLATA", "CIPOLLA SOTTO ACETO",
        "INSALATA", "INSALATA", "POMODORO CUORE DI BUE", "POMODORO CUORE DI BUE", "COTOLETTA", "COTOLETTA", "SVIZZERA", "KETCHUP", "MAIONESE", "SALSA BARBECUE", "UOVA"],
      piadina: ["ACETO BALSAMICO", "BUFALA", "CIPOLLA", "COTTO", "CRUDO", "FONTINA", "FUNGHI", "INSALATA", "KETCHUP", "MAIONESE", "MELANZANE", "MOZZARELLA", "NOCI",
        "PANCETTA", "PATATINE", "PEPERONI", "PHILADELPHIA", "POMODORI SECCHI", "POMODORINI", "PROVOLA", "RUCOLA", "SALSICCIA", "STRACCHINO", "ZUCCHINE", "SPECK", "GRANA"],
      insalatona: ["BUFALA", "CROSTINI", "INSALATA", "OLIVE", "PANCETTA", "POMODORI SECCHI", "POMODORINI", "RUCOLA", "SALMONE", "GRANA SCAGLIE", "TONNO", "MOZZARELLA", "NOCI"]
    };
    AGGIUNTE.panino = AGGIUNTE.piadina;
    ingredienti.forEach(function (v) { // per le pizze: gli ingredienti di sempre, i più ordinati più volte
      if (["KETCHUP", "MAIONESE", "CHEDDAR", "BACON", "INSALATA", "SALSA", "SALSA PICCANTE", "SALSA BARBECUE", "NUTELLA", "PHILADELPHIA", "CIPOLLA CARAMELLATA"].indexOf(v.n) >= 0) return;
      for (var q8 = 0; q8 < v.peso; q8++) AGGIUNTE.pizza.push(v.agg || v.n);
    });
    ["MORTADELLA", "STRACCIATA DI BUFALA", "VERDURE GRIGLIATE"].forEach(function (n8) { AGGIUNTE.pizza.push(n8); });
    function dettoDi(nome, ricetta) { var m = modiDiDire(nome, ricetta); return m.length ? scegli(m) : nome.toLowerCase(); }
    function dentroDi(v) { // un ingrediente della ricetta: nelle pizze quasi sempre un condimento, ogni tanto pomodoro o mozzarella
      var dicibili = v.c.filter(function (x) { return modiDiDire(x, v.c).length; }); // (i «quattro formaggi» del panino boscaiolo non hanno un nome a voce)
      var cond = dicibili.filter(function (x) { return !BASE[x]; });
      if (v.cat !== "pizza") return scegli(cond.length ? cond : dicibili); // il pane del burger non si toglie a caso
      return (!cond.length || rnd() < 0.15) ? scegli(dicibili) : scegli(cond);
    }
    function fuoriDi(v) { // un ingrediente che nella ricetta non c'è
      var lista = AGGIUNTE[v.cat] || AGGIUNTE.pizza, x, giri = 0;
      do { x = scegli(lista); giri++; } while (v.c.indexOf(x) >= 0 && giri < 30);
      return x;
    }
    function quanto(tipo, detto, nome) { return QUANTO[tipo][genereDi(detto, nome)]; }
    var COTTURE_PIZZA = [], COTTURE_BURGER = ["ben cotto", "ben cotto", "ben cotto", "al sangue", "al sangue", "cottura media", "cottura media", "media cottura", "poco cotto",
      "cotto bene", "con la carne ben cotta", "con la carne al sangue", "la carne ben cotta", "con l'hamburger ben cotto"];
    COTTURE.forEach(function (c8) { if (!c8.solo) c8.d.forEach(function (f8) { if (!/ cott[oi]$|^cotto |^tagliato$/.test(f8)) COTTURE_PIZZA.push(f8); }); });
    function cotturaDetta(v) {
      if (v.cat === "burger") return scegli(COTTURE_BURGER);
      if (v.cat === "pizza") return scegli(COTTURE_PIZZA);
      if (v.cat === "panino") return scegli(["ben cotto", "tagliato", "ben cotto"]);
      return scegli(["ben cotta", "tagliata", "poco cotta"]);
    }
    function modificaDetta(v) {
      var ric = v.c, X = dentroDi(v), x = dettoDi(X, ric), A = fuoriDi(v), a = dettoDi(A, [A]), r = rnd(), Y, y, gx = genereDi(x, X);
      var ilx = articolo(x, X, "il"), delx = articolo(x, X, "del"), ila = articolo(a, A, "il");
      if (r < 0.15) return "senza " + scegli([x, x, ilx]);
      if (r < 0.21) return scegli(["no ", "niente "]) + x;
      if (r < 0.26 && ric.length > 2) { Y = dentroDi(v); y = dettoDi(Y, ric); if (Y !== X) return "senza " + x + scegli([" e ", " e senza ", " senza ", " e niente "]) + y; }
      if (r < 0.39) return scegli(["senza ", "senza ", "senza ", "no "]) + x + scegli([" ma con ", " ma con ", " però con ", " con ", " e con ", " ma "]) + scegli([a, a, ila]);
      if (r < 0.46) return scegli(["al posto " + delx + " " + scegli([a, ila]), "con " + scegli([a, ila]) + " al posto " + delx, a + " al posto " + delx,
        "invece " + delx + " " + scegli([a, ila]), a + " invece " + delx, "al posto " + delx + " metti " + ila]);
      if (r < 0.52) return scegli(["togli " + ilx, "toglimi " + ilx, "leva " + ilx, "levami " + ilx, "togli " + ilx + " e metti " + ila, "cambia " + ilx + " con " + ila,
        "non voglio " + ilx, "non mi metti " + ilx, "non ci metti " + ilx, ilx + " no", x + " no",
        ilx + " non " + { f: "la", m: "lo", fp: "le", mp: "li" }[gx] + " voglio"]);
      if (r < 0.62) return scegli(["con " + quanto("poca", x, X) + " " + x, quanto("poca", x, X) + " " + x, quanto("poca", x, X) + " " + x, "con " + quanto("tanta", x, X) + " " + x,
        quanto("tanta", x, X) + " " + x, "con " + quanto("doppia", x, X) + " " + x, quanto("doppia", x, X) + " " + x, x + " " + quanto("doppia", x, X),
        "con " + x + " abbondante", "con meno " + x, "non " + (gx === "f" ? "troppa " : gx === "m" ? "troppo " : gx === "fp" ? "troppe " : "troppi ") + x,
        "con " + quanto("doppia", a, A) + " " + a, "con un po' di " + a]);
      if (r < 0.74) return scegli(["con ", "con ", "con ", "con ", "più ", "con aggiunta di ", "aggiungi ", "mettici ", "ci metti ", "e in più ", "con sopra ", "con anche ", "con in più "]) +
        scegli([a, a, ila]) + (rnd() < 0.25 ? " e " + dettoDi(fuoriDi(v), []) : "");
      if (r < 0.79) { Y = dentroDi(v); y = dettoDi(Y, ric); return "solo " + scegli(["", "", "con "]) + x + (Y !== X && rnd() < 0.5 ? " e " + y : ""); }
      if (r < 0.90 && v.cat !== "insalatona") return cotturaDetta(v);
      if (r < 0.95) return scegli(["con ", "", "con "]) + scegli([a, ila]) + " " + (v.cat === "pizza" ? scegli(["a parte", "a parte", "fuori cottura", "a crudo", "in cottura", "dopo cottura"]) : "a parte");
      return "senza " + x + (v.cat === "insalatona" ? "" : " " + cotturaDetta(v));
    }
    // 8a. da ogni prodotto, ogni ingrediente della sua ricetta
    conRicetta.forEach(function (v) {
      var base = (PREFISSO[v.cat] ? PREFISSO[v.cat].s + " " : "") + formeDette(v)[0];
      v.c.forEach(function (X) {
        var modi = modiDiDire(X, v.c);
        if (!modi.length) return;
        if (BASE[X] && (v.cat !== "pizza" || v.peso < 3)) return; // pomodoro e mozzarella: basta dirlo per le pizze più ordinate; il pane mai
        out.push(base + " senza " + modi[0]);
        if (modi.length > 1 && (v.peso > 2 || v.cat === "burger")) out.push(base + " senza " + modi[1]);
        if (v.cat === "burger") { out.push(base + " no " + modi[0]); out.push("un " + base + " senza " + articolo(modi[0], X, "il")); }
      });
    });
    // 8b. i burger, che sono i più cambiati
    for (i = 0; i < 170; i++) { var vb = pesato(soloBurger); out.push(prodottoDetto(vb, rnd() < 0.8 ? 1 : 2) + " " + modificaDetta(vb)); }
    ["dodi no carne ma con cotoletta", "un dodi burger no carne ma con la cotoletta", "chicken senza insalata ma con cheddar", "un chicken burger senza insalata ma con il cheddar",
      "dodi burger senza cipolla", "un dodi burger senza cipolla", "due dodi burger uno senza cipolla", "dodi burger senza bacon", "dodi burger senza cheddar", "dodi burger senza formaggio",
      "dodi burger senza salsa", "chicken burger senza pomodoro", "chicken burger senza salsa", "classic burger senza insalata", "classic burger senza pomodoro",
      "burger edolo senza cipolla", "burger edolo senza formaggio", "dodi burger solo carne", "dodi burger solo carne e formaggio", "dodi burger solo pane e carne",
      "un dodi burger con doppia carne", "un dodi burger doppio cheddar", "un chicken con formaggio", "un chicken con cheddar e bacon", "un classic con cheddar",
      "un dodi burger con la cotoletta al posto della carne", "un dodi burger al posto della carne la cotoletta", "senza carne", "no carne", "con cotoletta", "con la cotoletta",
      "la carne ben cotta", "la carne al sangue", "cottura media", "ben cotto", "al sangue", "solo carne", "solo pane e carne", "senza pane", "doppia carne"
    ].forEach(function (c) { out.push(c); });
    // 8c. tutti i prodotti con una modifica
    for (i = 0; i < 420; i++) { var vc = pesato(conRicetta); out.push(prodottoDetto(vc, rnd() < 0.85 ? 1 : 2) + " " + modificaDetta(vc)); }
    // 8d. le parole delle modifiche, da sole
    CONTORNO_2.forEach(function (c) { out.push(c); });
    DOVE.forEach(function (d8) { d8.d.forEach(function (f8) { out.push(f8); }); });
    COTTURE.forEach(function (c8) {
      c8.tardi.forEach(function (f8) {
        out.push(f8);
        if (c8.solo === "pizza") { ["una bufala base margherita", "una bufala con base margherita", "la bufala su base margherita", "una base margherita con", "due basi margherite", "base bianca", "una bufala base bianca", "una base bianca con", "due basi bianche", "base rossa", "una base rossa con"].forEach(function (x8) { out.push(x8); }); }
        else if (c8.solo === "burger" || / cott[oi]$|^cotto /.test(f8)) { out.push("un dodi burger " + f8); out.push("uno " + f8); }
        else { out.push("una margherita " + f8); out.push("tutte " + f8); }
      });
    });
    // 8e. ogni ingrediente con l'articolo e nei modi nuovi
    tuttiIng.forEach(function (v) {
      var nome = v.agg || v.n;
      formeDette(v).forEach(function (f8) {
        var il = articolo(f8, nome, "il"), del = articolo(f8, nome, "del");
        out.push("senza " + il); out.push("con " + il); out.push("no " + f8); out.push("niente " + f8); out.push(quanto("poca", f8, nome) + " " + f8);
        if (v.peso > 1 || v.tardi) { out.push("al posto " + del); out.push("togli " + il); out.push(quanto("tanta", f8, nome) + " " + f8); }
        if (v.tardi || v.ingTardi || v.forme.some(function (x) { return x.t === f8 && x.tardi; })) {
          // le voci e le forme aggiunte dopo: quello che il blocco 2 fa per le altre
          out.push("senza " + f8); out.push("con " + f8); out.push("e " + f8); out.push("più " + f8); out.push("una senza " + f8); out.push("uno senza " + f8); out.push("uno con " + f8);
        }
      });
    });
    // 8f. ordini interi con le modifiche, come al telefono
    for (i = 0; i < 300; i++) {
      var pz = [], nv = 1 + Math.floor(rnd() * 3);
      for (k = 0; k < nv; k++) {
        if (rnd() < 0.6) { var vo = pesato(conRicetta); pz.push(prodottoDetto(vo, rnd() < 0.8 ? 1 : 2) + " " + modificaDetta(vo)); }
        else pz.push(vocePiena());
      }
      var to = pz[0];
      for (k = 1; k < pz.length; k++) to += scegli(SEPARATORI) + pz[k];
      var ro = rnd();
      if (ro < 0.30) to = scegli(APERTURE) + " " + to;
      ro = rnd();
      if (ro < 0.15) to += " " + ora(); else if (ro < 0.25) to += " " + nome(); else if (ro < 0.30) to += " " + scegli(CHIUSURE);
      out.push(to);
    }
    // 8h. i ripensamenti: «anzi senza…», «no scusa con…»
    for (i = 0; i < 60; i++) {
      var vr = pesato(conRicetta), xr = dettoDi(dentroDi(vr), vr.c), yr = dettoDi(dentroDi(vr), vr.c), ar = dettoDi(fuoriDi(vr), []);
      out.push(scegli([prodottoDetto(vr, 1) + " senza " + xr + " anzi senza " + yr, prodottoDetto(vr, 1) + " senza " + xr + " anzi con " + xr,
        prodottoDetto(vr, 1) + " con " + ar + " anzi senza", "anzi senza " + xr, "anzi con " + ar, "no scusa senza " + xr, "no scusa con " + ar, "anzi " + cotturaDetta(vr)]));
    }
    ["anzi", "anzi no", "anzi senza", "anzi con", "no scusa", "no scusa senza", "no scusa con", "anzi sì", "le olive sì", "la cipolla sì"].forEach(function (c) { out.push(c); });
    // 8g. una sì e una no, tutte, l'altra
    for (i = 0; i < 90; i++) {
      var vg = pesato(conRicetta.filter(function (v) { return v.cat === "pizza" || v.cat === "burger"; })), ug = maschile(vg) ? "uno" : "una", ag = maschile(vg) ? "l'altro" : "l'altra";
      var tg = maschile(vg) ? "tutti" : "tutte", rg = rnd(), m1 = modificaDetta(vg), m2 = modificaDetta(vg);
      if (rg < 0.30) out.push(prodottoDetto(vg, 2) + " " + ug + " " + m1 + " e " + ug + " " + m2);
      else if (rg < 0.50) out.push(prodottoDetto(vg, 2) + " " + ug + " " + m1 + scegli([" e ", " ", " "]) + ag + " " + scegli([m2, "normale", "normale"]));
      else if (rg < 0.65) out.push(prodottoDetto(vg, 3) + " " + ug + " " + m1 + " " + ug + " " + m2);
      else if (rg < 0.85) out.push(prodottoDetto(vg, 2 + Math.floor(rnd() * 2)) + " " + scegli([tg, tg + " e due", tg + " e tre"]) + " " + m1);
      else out.push(prodottoDetto(vg, 2) + " di cui " + ug + " " + m1);
    }

    // 9. le ore in tutti i modi e le bibite col contenitore (lingua-dodi-5, 29/12/2026). In fondo, come gli altri: le frasi qui sopra restano uguali.
    //    Prima l'orecchio non aveva mai sentito «le sette e cinquanta», «le otto trenta», «fra un'oretta»: scriveva l'ora più vicina che conosceva.
    ["sei", "sette", "otto", "nove"].forEach(function (h9) {
      ["e mezza", "e un quarto", "e tre quarti", "meno un quarto", "meno dieci", "meno cinque", "meno venti", "e cinque", "e dieci", "e quindici", "e venti", "e venticinque", "e trenta",
        "e quaranta", "e quarantacinque", "e cinquanta", "trenta", "quindici", "quarantacinque", "quaranta", "venti", "dieci"].forEach(function (m9) { out.push("per le " + h9 + " " + m9); out.push("alle " + h9 + " " + m9); });
      ["entro le ", "dopo le ", "verso le ", "per le "].forEach(function (p9) { out.push(p9 + h9); });
    });
    ["dodici", "tredici", "diciotto", "diciannove", "venti", "ventuno"].forEach(function (h9) {
      out.push("per le " + h9); out.push("alle " + h9);
      ["e trenta", "e quindici", "e quarantacinque", "e dieci", "e venti", "e quaranta"].forEach(function (m9) { out.push("per le " + h9 + " " + m9); out.push("alle " + h9 + " " + m9); });
    });
    ["e mezza", "e un quarto", "e tre quarti", "meno un quarto", "meno dieci"].forEach(function (m9) { out.push("per le dodici " + m9); out.push("alle dodici " + m9); });
    ["mezzogiorno e dieci", "mezzogiorno e venti", "mezzogiorno e quaranta", "mezzogiorno e tre quarti", "l'una", "l'una meno un quarto", "l'una meno dieci", "l'una e dieci", "l'una e un quarto", "l'una e mezza"
    ].forEach(function (o9) { out.push("per " + o9); });
    ["mezz'ora", "una mezz'ora", "una mezzoretta", "un'ora", "un'oretta", "un'ora e mezza", "un'ora e un quarto", "un quarto d'ora", "tre quarti d'ora", "cinque minuti", "dieci minuti", "quindici minuti",
      "venti minuti", "trenta minuti", "quaranta minuti", "dieci quindici minuti"].forEach(function (q9) { out.push("fra " + q9); out.push("tra " + q9); });
    NOMI_2.concat(COGNOMI_2).forEach(function (n9) { volte(3, "a nome " + n9); out.push("nome " + n9); out.push("sono " + n9); out.push("a nome di " + n9); });
    // le forme aggiunte dopo di quello che si beve, con la loro quantità (i plurali li fa il blocco 1)
    VOCI.forEach(function (v) {
      if (v.cat !== "bevanda") return;
      v.forme.forEach(function (f) { if (f.tardi) { var u9 = /^acqua/.test(f.t) ? "un'" : "una "; volte(2, u9 + f.t); out.push("e " + u9 + f.t); out.push("due " + f.t); } });
    });

    // le domande della ragazza e le risposte corte del cliente: «un'acqua» «naturale o frizzante?» «una e una», «un tè» «alla pesca», «una coca» «zero»
    ["naturale o frizzante", "naturale", "frizzante", "una naturale", "una frizzante", "una naturale e una frizzante", "un'acqua naturale e una frizzante", "due naturali", "due frizzanti",
      "due naturali e una frizzante", "una e una", "limone o pesca", "al limone", "alla pesca", "uno al limone", "uno alla pesca", "uno alla pesca e uno al limone", "normale o zero", "zero", "una zero",
      "due zero", "una normale e una zero", "due coca e una zero", "due mezzi metri uno margherita e uno diavola", "due mezzi metri uno salsiccia e uno margherita"].forEach(function (c9) { out.push(c9); });

    // 10. le domande sui prodotti (29/12/2026): coi nomi di questo menu il cliente chiede spesso «cosa c'è nella gustosa?». Se l'orecchio non conosce la domanda ne
    //     scrive solo il nome, e il nome diventa una pizza che nessuno ha ordinato.
    VOCI.forEach(function (v) {
      if (!(v.cat === "burger" || (v.cat === "pizza" && !v.ing && !v.soloIng))) return;
      var f10 = v.forme.filter(function (x) { return !x.plurale && !x.sentita && !x.tardi; })[0].t, m10 = maschile(v), la = m10 ? "il " : "la ", nella = m10 ? "nel " : "nella ", ric = (v.c || []).filter(function (x) { return !BASE[x] && modiDiDire(x, v.c).length; });
      if (/^[aeiou]/.test(f10)) return;                                  // («l'amatrice» il modello non lo conosce)
      out.push("cosa c'è " + nella + f10); out.push(la + f10 + " com'è"); out.push("quanto costa " + la + f10);
      out.push(scegli(["com'è " + la + f10, la + f10 + " com'è fatta", "com'è fatta " + la + f10, "che cos'è " + la + f10])); out.push(scegli(["avete " + la + f10, "quanto viene " + la + f10]));
      out.push(scegli([la + f10 + " cosa ha dentro", la + f10 + " cosa ha", "gli ingredienti " + (m10 ? "del " : "della ") + f10, "cosa c'è dentro " + la + f10]));
      if (ric.length) { var i10 = dettoDi(scegli(ric), v.c); out.push(scegli([nella + f10 + " ci sono " + i10, "c'è " + i10 + " " + nella + f10, la + f10 + " ha " + i10])); }
    });
    // il conto detto dalla ragazza: se no «sono venti e cinquanta» diventa un'ora
    ["otto", "nove", "dieci", "undici", "dodici", "tredici", "quattordici", "quindici", "sedici", "diciassette", "diciotto", "diciannove", "venti", "ventuno", "ventidue", "ventitré", "ventiquattro", "venticinque", "ventisei", "ventisette",
      "ventotto", "ventinove", "trenta", "trentuno", "trentadue", "trentacinque", "quaranta", "quarantacinque", "cinquanta"].forEach(function (e10) {
      out.push("sono " + e10 + " euro"); out.push("sono " + e10 + " e cinquanta"); out.push(scegli(["fanno " + e10 + " euro", "in tutto " + e10 + " euro", "sono " + e10 + " euro e cinquanta", "viene " + e10 + " e cinquanta"]));
    });
    ["ne prendo una", "ne prendo due", "me ne fai due", "me ne fai una", "quanto viene il mezzo metro", "quanto costa il mezzo metro", "quanto viene", "quanto costa", "che birre avete", "quali birre avete", "che burger avete", "che pizze avete", "che piadine avete", "che bibite avete", "avete dei dolci",
      "che dolci avete", "avete il tiramisù", "avete la birra", "fate le piadine", "fate anche le piadine", "fate anche i burger", "avete anche i burger", "posso pagare col bancomat", "posso pagare con la carta", "si può pagare col bancomat",
      "vorrei prenotare un tavolo", "volevo prenotare un tavolo", "prenotare un tavolo per quattro", "un tavolo per due", "un tavolo per quattro", "un tavolo per sei persone", "per quattro persone", "per due persone", "per sei persone", "siamo in quattro",
      "siamo in due", "siete aperti domani", "siete aperti stasera", "avete posto", "c'è posto", "avete la pizza senza glutine", "fate la pizza senza glutine", "fate consegne a domicilio", "prendo quella", "allora quella", "mi fai quella", "va bene quella",
      "ok quella", "una di quelle", "due di quelle", "la prendo", "allora prendo quella", "gli ingredienti", "mi dici gli ingredienti", "mi dice gli ingredienti", "com'è fatta", "com'è fatto", "cosa ha dentro", "cosa c'è dentro"
    ].forEach(function (c10) { out.push(c10); });

    // 11. il cliente ci ripensa e la ragazza rilegge (29/12/2026): «anzi tre», «togli una margherita», «una napoli al posto della diavola», «la diavola non la voglio più».
    //     Prima l'orecchio scriveva «anzi poi margherite», «poi una margherita» (e una pizza da togliere diventava una pizza in più).
    ["una", "due", "tre", "quattro"].forEach(function (n11) {
      ["anzi ", "no ", "no scusa ", "no scusi ", "anzi facciamo ", "facciamo ", "in tutto "].forEach(function (p11) { out.push(p11 + n11); });
    });
    ["facciamole tre", "facciamole due", "facciamone tre", "facciamone due", "in meno", "una in meno", "una in più", "non la voglio più", "non lo voglio più", "lasciala stare", "la cambio con una", "al posto di una", "invece di una", "invece di due"
    ].forEach(function (c11) { volte(2, c11); });
    ["anche per me", "anche per lui", "per me uguale", "per me la stessa", "la stessa anche per me", "un'altra uguale", "un'altra per me", "altre due", "altre tre", "e una senza", "e uno senza", "e una normale", "e uno normale", "e una ben cotta", "una di quelle senza",
      "è finita", "sono finite", "l'abbiamo finita", "non ce l'abbiamo", "ok aggiungo una", "aggiungo una", "vuole patatine", "in menù", "solo il panino", "uno farcito", "una piccola", "tutti e tre", "tutte e tre", "tutti e due", "tutte e due", "quale birra", "cotto o crudo",
      "coca o fanta", "patatine o crocchette", "ok una", "ok due", "allora una", "allora due", "allora tre", "me ne fai tre", "ne prendo tre", "due porzioni", "tre porzioni", "per domani", "per domani sera"
    ].forEach(function (c11) { out.push(c11); });
    VOCI.forEach(function (v) {
      if (!(v.cat === "pizza" && !v.ing && !v.soloIng || v.cat === "burger" || v.cat === "fritto" || v.cat === "bevanda" || v.cat === "calzone" || v.ing && v.cat === "pizza")) return;
      var sing = v.forme.filter(function (x) { return !x.plurale && !x.sentita && !x.tardi; })[0], plur = v.forme.filter(function (x) { return x.plurale && !x.sentita; })[0]; if (!sing) return;
      var f11 = sing.t, p11 = plur ? plur.t : f11, m11 = maschile(v), una = m11 ? "un " : "una ", la = m11 ? "il " : "la ", della = m11 ? "del " : "della ", lo = m11 ? "lo" : "la";
      if (/^[aeiou]/.test(f11)) return;                                  // («l'amatrice», «un'atomica» il modello non li conosce)
      var n11 = scegli(["due", "tre", "tre", "quattro"]);
      out.push("anzi " + n11 + " " + p11); out.push(scegli(["no " + n11 + " " + p11, "no scusa " + n11 + " " + p11, "anzi facciamo " + n11 + " " + p11]));
      out.push("togli " + una + f11); out.push(scegli(["togli " + la + f11, una + f11 + " in meno", "togli " + una + f11, "niente " + f11]));
      out.push(scegli(["al posto " + della + f11, "invece " + della + f11])); out.push(scegli([la + f11 + " non " + lo + " voglio più", la + f11 + " " + lo + " cambio con", la + f11 + " no", "al posto " + della + f11]));
      if (v.cat === "pizza" && !v.ing) out.push(scegli(["una delle " + p11 + " senza", "le " + p11 + " facciamole tre", "in tutto " + n11 + " " + p11, "allora " + n11 + " " + p11 + " e una"]));
    });

    // 12. altri modi di correggersi, di offrire e di ordinare per qualcun altro (secondo controllo, 29/12/2026). Poche parole nuove e quasi sempre dentro una frase
    //     intera: ogni parola in più è una parola che l'orecchio può scambiare con un'altra.
    ["volevo dire tre", "volevo dire due", "no volevo dire", "scusa volevo dire tre", "mi sono sbagliato", "mi sono sbagliata", "ho sbagliato", "ho detto tre", "ho detto due", "avevo detto due", "cioè tre", "cioè due", "ho cambiato idea", "anzi due sole", "no una sola", "anzi una sola",
      "per mio marito una", "per mia moglie una", "per mio figlio una", "per mia figlia una", "per i bambini", "per i bambini due", "per il bambino una", "per la bambina una", "per lui una", "per lei una", "per me una", "per noi", "e per mio marito", "e per mia moglie", "mio marito", "mia moglie",
      "la stessa cosa", "e una uguale", "due uguali", "quante", "quante porzioni", "quante ne faccio", "quanti", "da bere", "qualcosa da bere", "vuole da bere", "da bere due coche", "da bere una coca", "vuole una coca", "vuole le patatine", "vuoi una coca", "ti metto una coca",
      "normali o zero", "normale o zero", "lattina o bottiglia", "in lattina o in bottiglia", "naturale o frizzante", "alta o normale", "quattro stagioni o quattro formaggi", "dentro o a parte", "due normali e una zero", "una normale e una zero", "in bottiglia", "una in bottiglia", "tutte normali",
      "manca una coca", "manca una margherita", "annulla tutto", "togli tutto", "la prima senza", "la prima con", "non ho la coca", "la coca non c'è", "è finita la bufala", "a che ora chiudete", "fino a che ora", "prima delle otto non riesco", "prima delle nove non riesco",
      "mettine due", "mettine tre", "fanne tre", "fammene due", "me ne metti due", "la cambio con", "la diavola la cambio con", "non la voglio la diavola", "non voglio più la", "falla marinara", "invece della", "al posto della", "due coche in bottiglia", "due coche grandi", "una coca in bottiglia"
    ].forEach(function (c12) { out.push(c12); });
    ["da bere", "quante", "volevo dire", "la stessa cosa", "per mio marito", "per mia moglie", "per i bambini"].forEach(function (c12) { volte(2, c12); });

    // 13. la patatina, che è la porzione e non la pizza (29/12/2026)
    ["una patatina", "e una patatina", "anche una patatina", "vorrei una patatina", "una margherita e una patatina", "un dodi burger e una patatina", "una patatina e una coca", "una patatina grande", "una patatina fritta",
      "una porzione di patatine", "due porzioni di patatine", "una pizza patatine", "una pizza con le patatine", "la porzione", "la pizza", "la pizza o la porzione", "la porzione o la pizza", "patatine fritte la porzione", "le patatine fritte"
    ].forEach(function (c13) { out.push(c13); });
    volte(2, "una patatina");

    out.push("[unk]");
    return out.map(function (f) { return f.replace(/\s+/g, " ").trim(); }).filter(Boolean);
  }

  var L = {
    VERSIONE: VERSIONE, VOCI: VOCI, MENU_REGOLE: MENU_REGOLE, COTTURE: COTTURE, DOVE: DOVE, GENERICHE: GENERICHE, PER_CATEGORIA: PER_CATEGORIA,
    AMBIGUE: AMBIGUE, GRUPPI: GRUPPI, GENERE: GENERE, NUMERI: NUMERI, NOMI: NOMI.concat(NOMI_2), COGNOMI: COGNOMI.concat(COGNOMI_2), NOMI_SCRITTI: NOMI_SCRITTI,
    GENERE_DETTO: GENERE_DETTO, CONTORNO: CONTORNO, CONTORNO_2: CONTORNO_2, chiave: chiave, senzaAccenti: senzaAccenti,
    modiDiDire: modiDiDire, articolo: articolo, genereDi: genereDi, frasiPerOrecchio: frasiPerOrecchio,
    partiDa: partiDa, comeMargherita: comeMargherita, COMPOSTE: COMPOSTE, EURO_DI: EURO_DI, PIZZA_DI: PIZZA_DI
  };
  if (typeof module !== "undefined" && module.exports) module.exports = L;
  else root.DodiLingua = L;
})(typeof self !== "undefined" ? self : this);
