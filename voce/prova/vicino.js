/* DALL'ORECCHIO GRANDE AL MENÙ.  window.DodiVicino
   L'orecchio grande (nell'app, vedi cassa/orecchio.js) scrive in italiano libero: capisce le chiacchiere, ma i nomi delle pizze non li sa e li scrive come suonano: «modana»,
   «putanesca», «una matrice», «pellotto e un quarto». Qui diventano le parole che conosce il cervello. Le parole che esistono davvero restano come sono, così una chiacchiera non diventa una pizza.

     DodiVicino.parole(risposta) -> { parole: [{ w, s, e, c, pausa, domanda, nome, trovata }], straniera }
         risposta: { p: [pezzi di parola], s: [quando comincia ognuno], d: [quanto dura] } com'è scritta dall'app, coi secondi dall'inizio della frase
     DodiVicino.testo("Una vecchia Modana.") -> "una vecchia modena"

   Come: si prova a leggere ogni pezzo di frase come una voce del menù che suona simile, e di tutta la frase si tiene la lettura che costa meno. Una parola che in italiano non esiste costa,
   una comune no; dopo «una», «due»… ci si aspetta un prodotto, e lì costa anche quella comune. Prove: prove/vicino.test.js. */
(function (radice) {
  "use strict";
  var NODO = typeof module !== "undefined" && module.exports, L = radice && radice.DodiLingua, COM = radice && radice.DodiComuni;
  if (NODO && !L) L = require(process.env.LINGUA || "./lingua.js"); if (NODO && !COM) COM = require(process.env.COMUNI || "./comuni.js");
  var VERSIONE = "vicino-2";

  // ---------- come suona ----------
  function suono(t) {
    return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]/g, "").replace(/ph/g, "f").replace(/th/g, "t").replace(/w/g, "v").replace(/[yj]/g, "i").replace(/x/g, "s").replace(/qu/g, "ku")
      .replace(/q/g, "k").replace(/ck/g, "k").replace(/sc(?=[ei])/g, "S").replace(/gn/g, "N").replace(/gli/g, "Li").replace(/ch/g, "k").replace(/gh/g, "g").replace(/c(?=[ei])/g, "C").replace(/g(?=[ei])/g, "G").replace(/c/g, "k").replace(/h/g, "").replace(/(.)\1+/g, "$1");
  }
  // quanto si confondono due suoni: 0 = lo stesso, 1 = non c'entrano
  var CP = {};
  ("ao.45 ae.4 ei.35 ou.35 ai.6 au.6 eo.6 eu.7 io.7 iu.6 pb.35 td.35 kg.35 fv.35 sz.35 CG.35 bv.35 pv.55 bf.6 pf.5 mn.3 lr.4 ln.5 nr.6 Ll.3 Nn.3 Ss.4 SC.4 zC.5 zt.6 sC.6 dn.6 dl.6 dr.6 mb.6 mp.6 mv.6 gv.6 kt.6 pt.65 bd.6 gd.6 pk.65 Gz.5 Gs.7 fs.7 ft.7").split(" ")
    .forEach(function (x) { var v = Number("0" + x.slice(2)); CP[x[0] + x[1]] = v; CP[x[1] + x[0]] = v; });
  function manca(c) { return "aeiou".indexOf(c) >= 0 ? 0.5 : /[rnlm]/.test(c) ? 0.6 : 0.85; }
  function distanza(a, b, basta) {
    var n = a.length, m = b.length, p = [0], q, i, j, c, meno;
    for (j = 1; j <= m; j++) p[j] = p[j - 1] + manca(b[j - 1]);
    for (i = 1; i <= n; i++) {
      q = [p[0] + manca(a[i - 1])]; meno = q[0];
      for (j = 1; j <= m; j++) { c = a[i - 1] === b[j - 1] ? 0 : CP[a[i - 1] + b[j - 1]] || 1; q[j] = Math.min(p[j - 1] + c, p[j] + manca(a[i - 1]), q[j - 1] + manca(b[j - 1])); if (q[j] < meno) meno = q[j]; }
      if (meno > basta) return 99; p = q;
    }
    return p[m];
  }

  // ---------- le parole che si sanno ----------
  var MENU = [], VOCE = {}, PLURALI = {}, NOTE = {}, DENTRO = {}, GIA = {}, PIU = 1, COMUNI = {}, pronto = false;
  var NUM = /^(un|uno|una|un'|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici|tredici|quattordici|quindici|sedici|diciassette|diciotto|diciannove|venti|ventuno|ventidue|ventitre|venticinque|trenta|trentacinque|quaranta|quarantacinque|cinquanta|cinquantacinque|mezzo|mezza|mezzi|paio)$/;
  var LEGA = /^(e|ed|o|con|senza|per|a|ad|al|alla|alle|ai|le|la|il|lo|i|gli|l'|di|da|dal|dalle|in|nel|nella|su|sul|poi|anche|più|piu|no|sì|si|ok|okay|allora|nome|ciao|grazie|ore|quarto|meno|mi|me|ti|te|ci|vi|che|ora|verso|del|della|dei|delle|è|ho|ha|c'è|non|se|ma|tra|fra)$/;
  var SERVIZIO = /^(lattosio|glutine|celiaco|celiaca|intollerante|intolleranti|allergico|allergica|allergia|allergie|alta|alte|alto|bassa|sottile|sottili|intera|intere|intero|interi|spicchi|ascolane|po'|po|piadina|piadine|vorrei|volevo|voglio|vorremmo|ordinare|ordine|ordini|perfetto|perfetta|dopo|bene|benissimo|va|facciamo|faccio|fammi|riesco|riesce|servono|serve|pizze|pizza|panino|panini|solo|sola|stasera|possibile|tavolo|prenotare|persone|persona|asporto|quanti|quante|quanto|altro|altra|altri|altre|uguale|basta|così|cosi|bere|dimmi|dica|dici|dice|dai|dammi|scusa|scusi|scusate|secondo|attimo|guardo|sono|fai|fa|prima|sera|buona|buonasera|buongiorno|buone|pure|chi|quello|quella|quelle|quelli|questo|questa|mezz'ora|porzione|porzioni|menu|menù|aspetta|anzi|togli|metti|mettimi|mettiamo|aggiungi|aggiunta|taglia|tagliata|tagliate|cotta|cotte|normale|normali|classica|telefono|numero|lattina|bottiglia|naturale|frizzante|limone|pesca|posto|via|portare|passo|vengo|veniamo|arrivo|pronto|pronta|pronte|sempre|insieme|invece|dentro|sopra|fuori|parte|cognome|euro|resto|carta|contanti|arrivederci|perché|quando|dove|come|cosa|qui|lì|là|adesso|subito|presto|tardi)$/;
  // come si dicono, quando si scrivono in un altro modo
  var SI_DICE = [["wurstel", "viustel"], ["wurstel", "bustel"], ["wurstel", "biustel"], ["wurstel", "vustel"], ["wurstel", "biustole"], ["wurstel", "fiustel"], ["patatine fritte", "patata fritta"], ["patatine fritte", "patatina fritta"], ["mozzarelline fritte", "mozzarellina fritta"],
    ["mozzarelline fritte", "mozzarella fritta"], ["verdure grigliate", "verdura grigliata"], ["verdure grigliate", "verdure alla griglia"], ["cheddar", "ceddar"], ["cheddar", "cedar"], ["bacon", "beicon"], ["ketchup", "checiap"], ["philadelphia", "filadelfia"], ["bud", "bad"], ["bud", "bat"], ["bud", "buzz"],
    ["speck", "spec"], ["alette di pollo", "alette"], ["nuggets", "nagghetz"], ["nuggets", "naghets"], ["tonno", "tonne"], ["nord padana", "nostra tara"], ["nord padana", "nostra dara"], ["nord padana", "nor padara"]];
  // frasi che non sono prodotti ma che servono intere
  var FRASI = ["dimmi pure", "buonasera", "pizzeria dodi", "pizza da dodi", "dodi", "mezzo metro", "mezzi metri", "acqua frizzante", "acqua naturale", "bottiglia d'acqua", "bottiglie d'acqua", "bottiglie d'acqua naturale", "bottiglie d'acqua frizzante", "bottiglietta d'acqua", "bottigliette d'acqua", "il prima possibile", "da asporto", "da portare via", "mi dici il nome", "a nome", "solo panino", "con patatine"];
  var STORTE = [["verdura grigliata", "verdure grigliate"], ["verdura grigliate", "verdure grigliate"], ["patata fritta", "patatine fritte"], ["patatina fritta", "patatine fritte"], ["mozzarellina fritta", "mozzarelline fritte"], ["buona sera", "buonasera"], ["d'odi", "dodi"], ["d'oddi", "dodi"], ["doddi", "dodi"], ["dody", "dodi"],
    ["una per due grigliate", "una verdure grigliate"], ["un pomodorini", "un po"], ["che gomma", "che nome"], ["abbena", "appena"], ["abena", "appena"], ["chicchetto", "chicken"], ["chicchetti", "chicken"], ["cicken", "chicken"], ["chiken", "chicken"], ["chicchen", "chicken"], ["cichen", "chicken"], ["chichen", "chicken"], ["chicchin", "chicken"], ["metro sotto", "metro tutto"], ["metro sutto", "metro tutto"], ["prosciutto il cotto", "prosciutto cotto"], ["prosciutto e cotto", "prosciutto cotto"], ["prosciutto il crudo", "prosciutto crudo"], ["piedina", "piadina"], ["piedine", "piadine"], ["pedina", "piadina"], ["pedine", "piadine"], ["piadima", "piadina"], ["piadina te", "piadina dep"], ["piadina tè", "piadina dep"], ["piadina deb", "piadina dep"], ["piadina depp", "piadina dep"], ["piadina e splendido", "piadina er splendido"], ["piadina è splendido", "piadina er splendido"], ["piadina il splendido", "piadina er splendido"], ["nemmeno con patatine", "in menu con patatine"], ["nemmeno con le patatine", "in menu con patatine"], ["nel menu con patatine", "in menu con patatine"], ["pianina", "piadina"], ["piantina", "piadina"], ["piatina", "piadina"], ["fiadina", "piadina"], ["tiadina", "piadina"], ["mezzometro", "mezzo metro"], ["tonni", "tonno"], ["mezzo mezzo", "mezzo metro"], ["mezzomese", "mezzo metro"], ["mezzomezzo", "mezzo metro"], ["mezzo mestro", "mezzo metro"], ["mezzo mettro", "mezzo metro"], ["sensa", "senza"], ["sentza", "senza"], ["senz'", "senza"], ["una e cinque stagioni", "una cinque stagioni"], ["una e quattro stagioni", "una quattro stagioni"], ["hamburger redolo", "burgerredolo"], ["burger redolo", "burgerredolo"], ["okay", "ok"], ["occhei", "ok"]];
  // «dodivolcché con le patatine» era «dodi burger con le patatine»; «tre metri metri» erano mezzi metri
  var STORTE_R = [[/ dodi(?:b|v|p|f)[a-zàèéìòù]{2,}(?= )/g, " dodi burger"], [/ mezzi metri metri(?= )/g, " mezzi metri"], [/ metri metri(?= )/g, " mezzi metri"], [/ (due|tre|quattro|cinque) e mezz[io] metr[io](?= )/g, " $1 mezzi metri"],
    // i wurstel come li scrive l'orecchio leggero quando li dice la ragazza: «una rustica in salsiccia», «una busta salsiccia», «una vorster e patatine» (cassa, 30/12/2026)
    // (la Rustica è una pizza vera: «una rustica con salsiccia» resta; «rustica in salsiccia» invece non lo dice nessuno)
    [/ rustic[ahe] in (?=(?:salsicci[ae]|salsicce|patatine) )/g, " wurstel e "], [/ (un|una|due|tre|quattro|cinque|sei|e|con|di|la) (?:r[uo]test[aeio]|r[uo]ster?|bust[aei]|bors[aei]|v[ou]r?st[a-z]{1,3}|w[ou]r?st[a-z]{1,3}|f[ou]r?st[a-z]{1,3}) (?=(?:(?:e|in|con|le|e le) )?(?:salsicci[ae]|salsicce|patatine|cipoll[ae]) )/g, " $1 wurstel "], [/ wurstel (?:e )?le patatine(?= )/g, " wurstel e patatine"],
    // le ore: «per le otto in quarto», «facciamo per le otto in mezzo» · «un chicken in ma non con anelli»: in menù con · «una coca alle due birre»: e due birre (alle due si è chiusi)
    [/ (le|alle|ore|verso|per|bene|facciamo) (sei|sette|otto|nove|dieci|undici) in (?:un )?(?:quarto|quattro|quarti)(?= )/g, " $1 $2 e un quarto"], [/^ (sei|sette|otto|nove|dieci|undici) in (?:un )?(?:quarto|quattro|quarti)(?= )/, " $1 e un quarto"], [/ (sei|sette|otto|nove|dieci|undici) in mezz[oa](?= )(?! metro)/g, " $1 e mezza"],
    [/ in ma non(?= )/g, " in menu"], [/ alle (due|tre|quattro|cinque) (?=(?:birr[ae]|coc(?:a|he)|acqu[ae]|patatin[ae]|margherit[ae]|diavol[ae]|marinar[ae]|pizz[ae]|dodi|chicken|classic|fant[ae]|sprite|ichnusa|moretti|piadin[ae]) )/g, " e $1 "],
    // «una normale e un'altra»: una normale e una alta · «la speck in qualcosa?» · «olive a scolane»
    [/ (un|una|due|tre|quattro) normal([ei]) e un'altra $/, " $1 normal$2 e una alta "], [/ in qualcosa(?= )/g, " con qualcosa"],
    // «prosciutto ai punti», «prosciutto il pugno»: prosciutto e funghi · «allora da quattro formaggi»: una quattro formaggi (cassa, 30/12/2026)
    [/ (prosciutto|cotto) (?:e |ed |ai |a |i |il |è |in )?(?:il |i )?(?:pugn[oi]|punt[oi]|pung[oi]|punghi|fugh[ie]|fung[eoi]|unghi|funz[ie]|furgh?i)(?= )/g, " $1 e funghi"], [/ (?:da|na|ha) (quattro|cinque) (?=(?:formaggi|stagioni) )/g, " una $1 "],
    // «sì, che wurstel?», «buono tutto margherita», «una mare monti»: che gusti, uno tutto, una mare e monti (che non c'è: lo dice la ragazza) · «ciao alla pezza con i porcini»: hai la pizza (30/12/2026)
    [/ (che|quali|con che) wurstel(?= )/g, " $1 gusti"], [/ (?:buono|bono|duono|muno|puno) tutto(?= )/g, " uno tutto"], [/ (un|una|la|due) mar[ei] (?:e |ai |i )?mont[eio](?= )/g, " $1 mare e monti"],
    [/ (?:hai la|ha la|alla|a la|avete la|ai la|fate la) (?:pezza|pizzà|tizza|bizza)(?= )/g, " hai la pizza"],
    // «fra tre quarti dura»: d'ora · «in menù con le sette e una coca zero»: con le crocchette (30/12/2026)
    [/ (tre quarti|quarto|mezz) (?:dura|d ora|dora|di ora|duro|d'oro|d'or|dore|d'ore|d'hora)(?= )/g, " $1 d'ora"], [/ (in men[uù] con) (?:le|i|la) (?:sette|sei|crosette|corsette|calzette|forchette|casette)(?= )/g, " $1 le crocchette"],
    [/ (?:mattagliat|mat+agliat|materiat|mata gliat|ma ta gliat|matagliat|battagliat)([aei])(?= )/g, " ma tagliat$1"],
    // «per stasera dovrei che mezzi metri»: vorrei tre mezzi metri
    [/ dovr(?:ei|ai|e)(?= (?:che|tre|due|un|una|uno|quattro|cinque|sei|ordinare|prenotare|prendere) )/g, " vorrei"], [/ (vorrei|volevo|volevamo|vorremmo|facciamo|faccio|fammi|mi fai|prendo|prendiamo|ordinare|sono) (?:che|trè|te|tra) (?=mezzi metri )/g, " $1 tre "],
    // «due bottiglie di cocaale»: d'acqua naturale
    [/ (bottigli[ae]|bottigliett[ae]) (?:di |d')?(?:coca ?(?:ale|rale|turale|naturale)|coc?ale|cocquale|ac?qua ?(?:ale|rale|turale)|acquale)(?= )/g, " $1 d'acqua naturale"],
    // «ok, allora verdure e una margherita»: allora due e una margherita (della pizza di cui si parlava)
    [/ (allora|ok|sì|si|facciamo|prendo|quindi|perfetto) (?:verdure|verdue|ver due|perdue|verdura)(?= e un[ao] )/g, " $1 due"],
    // «una combusta e patatine»: una con wurstel e patatine
    [/ (?:combust[aeio]l?|con bust[aeio]l?|con bistel|con vust[aei]l?|compust[aei]l?)(?: (?:e|in|e le|e i))? (?=patatin)/g, " con wurstel e "], [/ (un[ao]?) (?:combust[aeio]l?|con bust[aei]l?)(?= )/g, " $1 con wurstel"],
    // «grazie, a dotto»: a dopo, non una pizza al cotto · «inna di nuggets»: e una di · «vorrei tre e mezz'ora»: tre mezzi metri · «dei napes», «una di patatine e una di napolis»: i nuggets (cassa, 30/12/2026)
    [/ (grazie|ciao|perfetto|va bene|okay|ok)(?: (?:e|a|ad))? (?:a?dd?ott[oi]|cott[oi]|dott[oi]|nott[oi]|adop[aeiou]|dop[aeiu]|dobb?[oi]|adob+o)(?= (?:\||grazie|ciao|$))/g, " $1 a dopo"], [/ inna(?= )/g, " una"],
    [/ (vorrei|volevo|volevamo|vorremmo|facciamo|faccio|fammi|mi fai|mi fate|prendo|prendiamo|ordinare|ordino|dammi|mi dai) (due|tre|quattro|cinque|sei|sette|otto)(?: e)? mezz'?or[ae](?= )/g, " $1 $2 mezzi metri"],
    [/ (dei|di|delle|coi|con i|con le|i) (?:nap(?:e|ol[ie]|l[ei])s|nav[ei]ts?|nab[ei]ts?|napits?|napets?)(?= )/g, " $1 nuggets"], [/ (patatin[ea]|crocchett[ea]|cipolla|mozzarellin[ea]|alette)( (?:e )?(?:una|un'altra|due) )di napoli(?= )/g, " $1$2di nuggets"],
    // «dei nuclets»: i nuggets (nessuna parola italiana finisce così)
    [/ n[uaeo](?:g|gg|c|cc|ch|k|ck|cl|gl|q)[a-z]{0,4}(?:ts|tz|t|s|z)(?= )/g, " nuggets"],
    // «olive mozzarelline crocchette»: «ho le mozzarelline, le crocchette» · «metà margherita in metà cotto»: e metà · «metà pane con prosciutto cotto»: metà la fai con (cassa, 30/12/2026)
    [/ olive (?=(?:mozzarelline|crocchette|patatine|nuggets|alette|anelli) )/g, " ho le "], [/ (met[aà] [a-zàèéìòù' ]{3,40}?) in (met[aà])(?= )/g, " $1 e $2"], [/ (met[aà]) (?:pane|la pane|rifai|lafai) (?=(?:con|col|al) )/g, " $1 la fai "],
    // «due margherite beni per i bimbi»: baby (cassa, 30/12/2026)
    [/ (?:beni|bebi|bebe|bebè|beibi|bevi|babi|beby) (?=per (?:il |la |i |le |mio |mia |un |una )?(?:bimb|bambin|piccol|figli|nipot))/g, " baby "], [/ (una|due|tre) fritt[aeo] di patat(?:e|ine)(?= )/g, " $1 patatine fritte"],
    // «una porzione di noci»: sono i nuggets · «una salmone è un rucola»: e rucola (di una pizza si dice «una»)
    [/ (porzion[ei]) (?:di )?(?:noci|nocci|naghi|nagget)(?= )/g, " $1 di nuggets"], [/ (?:e|è|ed) un (rucola|cipoll[ae]|grana|zola|gorgonzola|patatine|pomodorini|olive|capperi|acciughe|noci)(?= )/g, " e $1"], [/ (?:a|all'|al) ?scolan[aei](?= )/g, " ascolane"],
    // «una barbecue monti»: mare e monti (che non c'è) · «la marinara tonila»: toglila
    [/ (un|una|due|la|il|le) (?:barbecue|barbeque|mare|marre|marie|barche|marbe) (?:e )?monti(?= )/g, " $1 mare e monti"], [/ (?:ton+ila|toila|togila|tol+ila|to nila|togli la|togliela)(?= (?:\||$|e |facciamo|ok|grazie|dai))/g, " toglila"],
    // telefonate finte delle 11:05 del 30/12/2026: «tre mezz'ora» (tra), «briace l'avete» (brie ce l'avete), «sette e tre tre quarti», «è una con le verdure» (e una), «alto» da solo (altro?)
    [/ tre mezz'ora(?= )/g, " tra mezz'ora"], [/ (?:briace|briac|bria ce|briaci|brice) l'(?=avete|hai|abbiamo)/g, " brie ce l'"], [/ e tre tre quarti(?= )/g, " e tre quarti"], [/^ è (?=(?:un|una|uno|due|tre|quattro|cinque) (?:con |al |alla |pizza |margherit|diavol|marinar|capriccios|napoli|quattro |cinque |coca|fanta|acqua|birr|porzion|bufala|tonno|wurstel|salsicci|crudo|cotto|speck|bianca|rossa|baby|normale |piadin|insalat|dodi|chicken|classic|veggie))/g, " e "],
    [/^ (?:alto|artro|atro|autro|altru|altr) (?=\|? ?$)/g, " altro "],
    // «no me | giada»: nome
    [/ no me(?= (?:\| )?(?!la |lo |le |li |ne |l')[a-z]{3,}(?: (?!\|)[a-z]+)? (?:\||$)|(?: \|)? $)/g, " nome"],
    // «burrata ai pomodorini», «rucola ai funghi»: nell'elenco di quello che va sopra era «e» (non dopo una pizza: «una margherita ai funghi»)
    [/ (burrata|rucola|grana|stracciata|cipolla|olive|patatine|pomodorini|philadelphia|stracchino|brie|noci|acciughe) ai (pomodorini|funghi|porcini|friarielli|carciofi|peperoni|capperi|wurstel)(?= )/g, " $1 e $2"],
    // «ok, altro? | due ichnusa» sentito «sei salto ichnusa»: non sono sei
    [/ (?:sei|sì|si) (?:salto|sarto|saltro|latro|saltri|atro)(?= )/g, " sì altro |"],
    // telefonate finte delle 10:20 del 30/12/2026: «ottimo, menedia due», «moto e cinque», «fatto in punto», «due babi», «con le aciute», «ce la bufala»
    [/ (?:men[eèi]|me nè|me ne|me né) ?(?:dea|di a|dì a|tia|dio|dja) (?=(?:un|una|uno|due|tre|quattro|cinque|sei) )/g, " me ne dia "],
    [/ (?:men[eè]|me nè|me ne|me né) ?(dia|dai|fai|faccia|metta|metti|prepari|mandi|segni) (?=(?:un|una|uno|due|tre|quattro|cinque|sei) )/g, " me ne $1 "],
    [/ (?:moto|motto|oto|òtto|otho|botto|lotto) e (cinque|dieci|un quarto|venti|venticinque|mezz[ao]|trenta|trentacinque|quaranta|tre quarti)(?= )/g, " otto e $1"], [/ (?:fatto|moto|motto|oto|botto|lotto|molto) in (?:\| )?punto(?= )/g, " otto in punto"],
    [/ (un|una|due|tre|quattro|pizz[ae]|la|le) (?:babi|bebi|beibi|beby|babie|bebè|beiby|babbi)(?= )/g, " $1 baby"],
    [/ (con|col|con le|senza|senza le|le|e|di|alle|più) (?:a[cs]{0,2}iu(?:g|t|d|tt|gg|ng|m|n)[a-zè]{0,4}|asciutt[ei]|accium[a-z]{1,4})(?= )/g, " $1 acciughe"],
    [/ (?:ce|cè|c'e) (la|lo|il|le|i|l') ?(?=(?:bufala|mozzarella|stracciata|stracchino|provola|scamorza|fontina|zola|gorgonzola|philadelphia|crudo|cotto|speck|salsiccia|pancetta|salame|salamino) )/g, " c'è $1 "],
    // «una wurstel in salsiccia»: davanti a un ingrediente «in» non si dice mai, era «e»
    [/ in (?=(?:salsicci[ae]|salsicce|patatine|cipoll[ae]|funghi|olive|capperi|gorgonzola|zola|mozzarella|wurstel|prosciutto|crudo|cotto|speck|rucola|grana|pancetta|salame|acciughe|tonno|peperoni|carciofi|melanzane|zucchine|spinaci|radicchio|stracchino|bufala|friarielli|porcini|provola|scamorza|noci|pomodorini) )/g, " e "]];
  var FISSE = ["si può fare", "si puo fare", "si può", "si puo", "mare e monti", "frutti di mare", "un filo d'olio", "filo d'olio", "filo di olio", "senza sale", "poco sale",
    // («due birre piccole» diventava due barbecue, «due birre medie» due moretti: 30/12/2026)
    "birre piccole", "birra piccola", "birre medie", "birra media", "birre grandi", "birra grande", "birre alla spina", "birra alla spina", "birra rossa", "birre rosse", "birra bianca", "birre bianche", "birre bionde", "birra bionda", "coche medie", "coche piccole", "coche grandi", "acque piccole", "acque grandi"];
  // cibi e pizze che da noi non ci sono: parole vere, restano come sono («senza ricotta» diventava «senza cotta», «due americane» due mexicane: 30/12/2026)
  var ALTRI_CIBI = "ricotta burrata burrate brie bresaola nduja 'nduja ananas mascarpone taleggio asiago gamberi gamberetti gambero cozze vongole mais piselli ceci fagioli broccoli asparagi zucca rosmarino pecorino caciocavallo provolone emmental camembert feta tofu kebab maionese ketchup senape miele tartufo pesto carbonara carbonare calabrese calabresi tirolese tirolesi romana romane americana americane hawaiana hawaiane parmigiana parmigiane ortolana ortolane valtellina vulcano inferno pescatora montanara montanare campagnola tropicale norma nettuno bismarck biancaneve genovese emiliana modenese bolognese romagnola sarda toscana ligure lucana abruzzese catanese palermitana sorrentina tedesca greca spagnola turca cacciatora tartufata tiramisù tiramisu sorbetto gelato dolce dolci caffè".split(" ");
  function prepara() {
    if (pronto) return; pronto = true; if (!L && radice) L = radice.DodiLingua; if (!COM && radice) COM = radice.DodiComuni;
    function metti(t, detto, v) { var k = suono(detto || t); if (GIA[k + "|" + t]) return; GIA[k + "|" + t] = 1; MENU.push({ t: t, k: k, v: v, e: / e /.test(t) }); }
    function nota(t) { NOTE[t] = 1; var p = t.split(" "); if (p.length > PIU) PIU = p.length; p.forEach(function (w) { DENTRO[w] = 1; }); }
    L.VOCI.forEach(function (v) { v.forme.forEach(function (f) { metti(f.t, null, 1); nota(f.t); VOCE[f.t] = 1; if (f.plurale && !v.forme.some(function (y) { return !y.plurale && y.t === f.t; })) PLURALI[f.t] = 1; }); });
    SI_DICE.forEach(function (x) { if (NOTE[x[0]]) metti(x[0], x[1], 1); });
    FRASI.forEach(function (t) { metti(t, null, 0); nota(t); });
    // dette così come sono: non si scambiano con un prodotto che suona uguale («si può fare» con bufale, «mare e monti» con birra moretti: telefonate finte del 30/12/2026)
    FISSE.forEach(function (t) { NOTE[t] = 1; PIU = Math.max(PIU, t.split(" ").length); });
    ALTRI_CIBI.forEach(function (t) { if (!NOTE[t] && !DENTRO[t]) NOTE[t] = 1; });
    (COM || []).forEach(function (f, k) { f.split(" ").forEach(function (w) { COMUNI[w] = [5, 4.2, 3.5][k]; }); });
  }

  // ---------- numeri e ore ----------
  var UNITA = ["zero", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci", "undici", "dodici", "tredici", "quattordici", "quindici", "sedici", "diciassette", "diciotto", "diciannove"], DECINE = { 2: "venti", 3: "trenta", 4: "quaranta", 5: "cinquanta", 6: "sessanta", 7: "settanta", 8: "ottanta", 9: "novanta" };
  function lettere(n) { if (n < 20) return UNITA[n]; if (n > 99) return String(n); var d = DECINE[Math.floor(n / 10)], u = n % 10; return u === 0 ? d : (u === 1 || u === 8 ? d.slice(0, -1) : d) + UNITA[u]; }
  function piana(t) {
    return t.toLowerCase().normalize("NFC").replace(/<unk>/g, " ").replace(/[’`´]/g, "'").replace(/\b1\/2\b/g, " mezzo ").replace(/€/g, " euro ")
      .replace(/(\d{1,2})[:.](\d{2})(?!\d)/g, function (m, a, b) { return +a < 25 ? " " + lettere(+a) + (b === "00" ? "" : " e " + lettere(+b)) + " " : m; }).replace(/\b(alle|le|per|verso) ((?:1\d|2[0-3]|[1-9])[0-5]\d)\b(?! *(?:euro|numero))/g, function (m, q, n) { var h = Math.floor(+n / 100), z = +n % 100; return q + " " + lettere(h) + (z ? " e " + lettere(z) : ""); }).replace(/\b(\d{1,2})-1 quarto/g, function (m, a) { return lettere(+a) + " meno un quarto"; }).replace(/\b(\d{1,2})-(\d{1,2})\b/g, function (m, a, b) { return lettere(+a) + (/^(5|05|10|20|25)$/.test(b) ? " meno " : " e ") + lettere(+b); })
      .replace(/\b\d{1,2}\b/g, function (m) { return lettere(+m); }).replace(/([.,!?;:…¿¡]|\s-\s)+/g, " | ").replace(/[«»"“”()]/g, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim().replace(/^(\| )+|( \|)+$/g, "").replace(/(\| )+/g, "| ");
  }
  // le ore storpiate: «pellotto e un quarto», «tre dotto è un quarto», «quelle otto», «m9»; e «a nove Rossi», che è «a nome»: per l'ora si dice «alle»
  // «due dodi e un bel», «il babby da solo»: fra gli hamburger è il veggie (l'orecchio l'inglese lo scrive come può) (cassa, 30/12/2026)
  function veggie(t) { t = " " + t.trim() + " "; if (/ (?:margherit[ae]|pizz[ae]|bimb[aeio]|bambin[aeio]|piccol[aeio]|figli[ao]?) /.test(t) && / baby /.test(t)) return t; return !/ (?:dodi (?!buonasera|dimmi|dica|\||ciao|si |prego)|chicken|classic|burger|hamburger) /.test(t.replace(/ (?:pizzeria|pizza da|da) dodi(?= )/g, " ")) ? t : t.replace(/ (un|il|i|due|tre) (?:babb[yi]|bab[yi]|beb[yi]|begg?[yi]|begh?i|vegh?i|veg[yi]|vegg[yi]|vegghi|bib|bibi|bel|bell[oi]|beige)(?= (?:\| )?(?:da solo|da soli|solo panino|in menu|senza|con|e|\||$)| *$)/g, function (m, a) { return " " + (a === "i" ? "il" : a) + " veggie burger"; }); }
  // «per le otto e un quarto nove Orsola»: è «nome? Orsola». Dopo un'ora detta per intero un «nove» da solo, con dietro niente o una parola che non è del menù, non vuol dire altro (cassa, 30/12/2026)
  function noveNome(t) {
    return (" " + t.trim() + " ").replace(/ (quarto|quarti|mezza|cinque|dieci|venti|venticinque|trenta|trentacinque|quaranta|quarantacinque|cinquanta|sette|otto) nove(?= )/g, function (m, a, dove, tutto) {
      var prima = tutto.slice(0, dove).split(" ").slice(-6).join(" "), poi = tutto.slice(dove + m.length).trim().split(" ")[0]; if (!/(?:^| )(?:le|alle|per|verso|ore|l'|all')(?: |$)/.test(prima)) return m;
      return !poi || poi === "|" || (!DENTRO[poi] && !COMUNI[poi] && !NUM.test(poi) && !/^(?:e|meno|pizz|person|euro|minut)/.test(poi)) ? " " + a + " | nome" : m;
    }).trim();
  }
  function ore(t) {
    return (" " + t.replace(/(\S*)' /g, function (m, a) { return /^(po|mo|to|va|da|fa|sta|di)$/.test(a) ? m : a + "'"; }) + " ").replace(/ ottom(?= (?:e|meno) )/g, " otto")
      // «perché ora?» è «per che ora?»; «un altro chicchetta»: chicken
      .replace(/ perch[eéè] or[ae](?= (?:\||per|alle|verso|le|l'|sette|otto|nove|dieci|facciamo|facciam|va|vanno|vuoi|vieni|vi|te|la|li|passi|passate|venite|a|appena|tra|fra|di|ci|botto|cotto)|\s*$)/g, " per che ora").replace(/ (?:perché|perchè|perche|per che) (?=(?:un|una|tre) (?:quarto|mezz) ?or)/g, " ")
      // «due burger classic» detto in fretta: «due funghi di classic»
      .replace(/ (?:funghi|fughi|burghi|borghi|burgh|borgo|burga|burghe) (?:(?:di|i|il|e|è|a) )?classic(?= )/g, " burger classic")
      .replace(/ (?:ch?i(?:c|k|cc|ck|kk)h?|scic|cic)(?:e|i)(?:n|t|tt|nn|m)[aeio]?(?= )(?! d[ie] )/g, function (m) { return COMUNI[m.trim()] ? m : " chicken"; })
      // «in menù con patatine?» della ragazza, detto in fretta: «a me un contadine», «nel me con patatine»
      .replace(/ (?:in|a|al|nel|e|ha|un|con) me(?:n|no|nu)? (?:un |con |una |nu |n )?(?:con (?:le )?)?(?:contadin[ae]|patatin[ae]|contatine|tatine)(?= )/g, " in menu con patatine")
      // «con zola e spinaci»: «contro le spinaci», «con sola e…»
      .replace(/ (?:contro|controllo|con sol[ae]|con zol[oe]|con tola|con sala) (?:le|la|e|l'|il|gli|i) (?=(?:spinaci|noci|speck|salamino|salame|salsiccia|patatine|funghi|radicchio|cipolla|pancetta|crudo|cotto|rucola|wurstel|melanzane|zucchine|peperoni|olive|porcini) )/g, " con zola e ").replace(/ (le |alle |verso )?(sette|otto|nove|dieci) (?:in|a|di|ed|è|ne) mezz[oa](?= )/g, " $1$2 e mezza").replace(/ ottomin[oi] /g, " otto meno ").replace(/ (sette|otto|nove|dieci|undici) (?:mino|mina|minu|mena|menu|mene|min|menno) (un quarto|quarto|dieci|cinque|venti)(?= )/g, " $1 meno $2").replace(/ per luna(?= (?:e|meno|\|)| $)/g, " per l'una").replace(/ (?:ho|ha|oh|a) (sol[oa]|solamente|soltanto)(?= (?:il )?(?:panino|panini|burger))/g, " o $1").replace(/ (e|è|meno) (?:a )?un (?:quattro|quarzo|quadro|quarta)(?= )/g, " $1 un quarto")
      // «per le 12, 30», «sette e il quarantacinque», «diciannove le quarantacinque»
      .replace(/ (le|alle|verso) (sei|sette|otto|nove|dieci|undici|dodici|diciotto|diciannove|venti|ventuno) (?:\||e il|e i|e le|le) (cinque|dieci|quindici|venti|venticinque|trenta|trentacinque|quaranta|quarantacinque|cinquanta|cinquantacinque)(?= (?:\||a nome|grazie|va bene)| $)/g, " $1 $2 e $3")
      .replace(/ (?:per |pe |pel |alle |verso )?(?:l'|d'|quell'|dell'|all')otto(?= (?:\| )?(?:e|è|che|meno|in) )/g, " per le otto")
      // qualunque cosa finisca in «otto» prima di «e un quarto» è l'ora; se davanti c'è già «le» va bene com'è, e «due cotto e mezza» è un'altra cosa
      .replace(/( (?:per|pel|pe|tre|un|il|lo|quelle|quel|re))? (\S{0,10}?)otto(?= (?:\| )?(?:e|è|ed|che|meno|in|minuti|me) (?:in |il )?(?:un |uno )?(?:quarto|quinto|mezza ))/g, function (m, a, pezzo, dove, tutto) {
        var prima = a ? a.trim() : tutto.slice(0, dove).split(" ").pop();
        if (/^(dici|vent|quarant|cinquant|sessant)$/.test(pezzo) || (!pezzo && /^(le|alle|dalle|delle|sulle)$/.test(prima)) || (/^c$/.test(pezzo) && /^(un|una|due|tre|quattro|cinque|con|più|il)$/.test(prima))) return m;
        return /^(le|alle|dalle|delle|sulle)$/.test(prima) && !a ? " otto" : " per le otto";
      })
      .replace(/otto (?:minuti|me in|meno in|men|me|meno in|in) un quarto/g, "otto meno un quarto")
      // «prende nove e mezza», «perle nove e mezza»
      .replace(/ (?:prende|prendi|pende|perle|perde|per de|per lei|parle|perla) (sette|otto|nove|dieci)(?= (?:\| )?(?:e|meno|\|) | $)/g, " per le $1").replace(/ ottime in un quarto/g, " otto meno un quarto").replace(/ otto (?:uno quarto|un quarto)(?= )/g, " otto meno un quarto").replace(/ otto (?:quattro|uno)(?= (?:\||va bene|ok|okay|sì|si|a nome|nome|grazie|ciao|perfetto|facciamo|e basta)(?: |$)| $)/g, " otto meno un quarto")
      .replace(/ (sette|otto|nove|dieci|undici) (?:\| )?(?:è|che|e il|ed il|che il|e) (?:un |uno |il )?(quarto|quinto|mezza|mezzo)(?= )/g, function (m, a, q) { return " " + a + " e " + (/^qu/.test(q) ? "un quarto" : "mezza"); }).replace(/ (sette|nove|dieci|undici) meno (?:in )?(?:un )?quarto/g, " $1 meno un quarto")
      .replace(/ (?:quelle|tra le|re le|per re|tre le|pelle) (sette|otto|nove|dieci)(?= e | meno )/g, " per le $1").replace(/ m(sette|otto|nove|dieci)(?= e | meno )/g, " per le $1").replace(/ (?:lue|rue) /g, " due ").replace(/ a (?:nove|nuove|nomi) (?!e |meno |\|)/g, " a nome ").replace(/ anome /g, " a nome ").replace(/ (?:per le ){2,}/g, " per le ")
      .replace(/ (?:cotta|corta|quota|quotta|quatta|quarta|quarto|quatto|cotto|quattra|parte|carta|quattro)(?: a| di| dei| e| ai)? formaggi(?= )/g, " quattro formaggi").replace(/ (?:(?:al|nor|nord|mar|non|nel|la nostra|nostra|le|il) )?(?:\S*padana|\S*padane)(?= )/g, " nord padana").replace(/ (una|due|tre) (?:quattro|quarto|quotto|quotta)(?= \|| $| e | per | con | senza )/g, " $1 cotto").replace(/ (due|tre|quattro|cinque|sei) (?:cazzo|cazze|fatto|gatto|coatto|cozzo|coto)(?= \|| $| e | per | con | senza )/g, " $1 cotto").replace(/\s+/g, " ").trim();
  }

  // ---------- la lettura che costa meno ----------
  var MEM = {}, quantiMem = 0;
  function simili(span) {
    var k = suono(span), r = MEM[k]; if (r) return r; r = [];
    if (k.length >= 3) MENU.forEach(function (m) { var l = Math.max(k.length, m.k.length), d; if (Math.abs(k.length - m.k.length) > l * 0.4) return; d = distanza(k, m.k, l * 0.3) / l; if (d <= 0.3) r.push({ m: m, d: d }); });
    r.sort(function (a, b) { return a.d - b.d || b.m.t.length - a.m.t.length; }); if (++quantiMem > 4000) { MEM = {}; quantiMem = 0; } return (MEM[k] = r.slice(0, 4));
  }
  // L'AIUTO DELL'ORECCHIO PICCOLO. Lui sa solo le parole del menù: nelle chiacchiere sbaglia sempre, ma dove il grande ha scritto una parola che non esiste («una conocla») o fuori posto («due fatto»)
  // spesso il nome giusto l'ha preso lui. Qui: le voci del menù che ha sentito, coi tempi. Prove del 29/12/2026: su 41 ordini nel vivavoce brutto ne sbagliavano 13 l'uno e 13 l'altro, ma insieme solo 7.
  function vociDi(l) {
    var o = [], i, j, n, t, a, x; l = (l || []).filter(function (q) { return q && q.w && !q.finta; });
    for (i = 0; i < l.length; i++) for (n = Math.min(PIU, l.length - i); n >= 1; n--) {
      a = l.slice(i, i + n); t = a.map(function (q) { return q.w; }).join(" ").replace(/ü/g, "u").replace(/^un'/, ""); if (!VOCE[t]) continue;
      for (x = 0, j = 0; j < n; j++) x += a[j].c == null ? 1 : a[j].c; o.push({ t: t, k: suono(t), s: a[0].s, e: a[n - 1].e, c: x / n, numero: i ? l[i - 1].w : "" }); i += n - 1; break;
    }
    return o.filter(function (v) { return v.c >= 0.5 && v.k.length >= 3; });
  }
  // Quello che ha sentito l'orecchio piccolo, da suggerire a chi rilegge solo per quella frase: ogni voce del menù col suo numero («due anelli di cipolla») o con «con/senza», e le ore
  function suggerite(piccolo) {
    prepara(); var l = (piccolo || []).filter(function (q) { return q && q.w && !q.finta; }), o = {}, i, j, n, a, t, c, prima;
    function metti(x) { o[x.replace(/ü/g, "u")] = 1; }
    for (i = 0; i < l.length; i++) for (n = Math.min(PIU, l.length - i); n >= 1; n--) {
      a = l.slice(i, i + n); t = a.map(function (q) { return q.w; }).join(" "); if (!VOCE[t.replace(/ü/g, "u").replace(/^un'/, "")]) continue;
      for (c = 0, j = 0; j < n; j++) c += a[j].c == null ? 1 : a[j].c; if (c / n < 0.5) { break; }
      metti(t); prima = i ? l[i - 1].w : ""; if (NUM.test(prima) || /^(con|senza)$/.test(prima)) metti(prima + " " + t); i += n - 1; break;
    }
    t = " " + l.map(function (q) { return (q.c == null ? 1 : q.c) >= 0.5 ? q.w : "|"; }).join(" ") + " "; var re = /(?:per (?:le|l')|alle|verso (?:le|l')|all') ?(?:una|sei|sette|otto|nove|dieci|undici|dodici|diciotto|diciannove|venti|ventuno|ventidue)(?: (?:e|meno) (?:un quarto|mezza|cinque|dieci|quindici|venti|venticinque|trenta|quaranta|quarantacinque)| mezza| trenta)?(?= )/g, m;
    while ((m = re.exec(t))) metti(m[0]);
    re = / (?:sette|otto|nove|dieci) (?:(?:e|meno) (?:un quarto|mezza|dieci|quindici|venti|venticinque|trenta|quaranta|quarantacinque)|mezza|trenta|dieci|venti|quindici)(?= )/g; while ((m = re.exec(t))) metti(m[0].trim());
    return Object.keys(o);
  }
  // dopo «una», «due»… queste non sono mai un prodotto sentito male
  var ALTRO = /^(cos[ae]|attimin[oi]|attim[oi]|moment[oi]|secondi|minut[oi]|minutin[oi]|or[ae]|orett[ae]|mezz'?ora|giorn[oi]|settiman[ae]|mes[ei]|ann[oi]|volt[ae]|person[ae]|uomo|uomini|donn[ae]|bambin[oaie]|ragazz[oaie]|amic[oaihe]+|figli[oa]?|signor[aei]?|famigli[ae]|domand[ae]|informazion[ei]|cortesi[ae]|favor[ei]|piacer[ei]|ordin[ei]|ordinazion[ei]|prenotazion[ei]|tavol[oi]|post[oi]|macchin[ae]|numer[oi]|telefon[oi]|telefonat[ae]|chiamat[ae]|vi[ae]|pian[oi]|port[ae]|casa|case|chiesa|scuola|parol[ae]|man[oi]|problem[ai]|error[ei]|euro|sold[oi]|cont[oi]|scontrin[oi]|fattur[ae]|scont[oi]|offert[ae]|pezz[oi]|pezzettin[oi]|part[ei]|metà|cart[ae]|carton[ei]|scatol[ae]|borsa|borse|sacchett[oi]|piatt[oi]|bicchier[ei]|bottigli[ae]|tovagliol[oi]|forchett[ae]|coltell[oi]|cos'altro|po'|poco|paio|sol[oa]|unic[oa]|altr[oaie]|stess[oa]|second[oa]|prim[oa]|bell[oa]|buon[oa]|grand[ei]|piccol[oaei]+|normal[ei]|maxi|dopp[oi]a?|taglia|tagliat[ae]|serat[ae]|sera|sere|mattin[ae]|pomeriggi[oi]?|nott[ei]|cen[ae]|pranz[oi]|fest[ae]|compleann[oi]|gent[ei]|fil[ae]|idea|idee|mail|messaggi[oi]?|vocal[ei]|fot[oi]|foglio|penna|lista|menù|menu)$/;
  function saputa(w) { return NUM.test(w) || LEGA.test(w) || SERVIZIO.test(w) || !!NOTE[w] || (/^un'./.test(w) && (saputa(w.slice(3)) || !!DENTRO[w.slice(3)])); }
  // finisce come un verbo o un avverbio: esiste, anche se è rara («capirei» non sono capperi)
  var ITALIANA = /..(erei|irei|eresti|iresti|erebbe|irebbe|eremmo|assi|essi|ando|endo|iamo|mente|zione|zioni|issim[oaei])$/;
  function tenerla(w, posto) { if (saputa(w)) return 0; if (DENTRO[w]) return 0.12; var z = COMUNI[w] || (ITALIANA.test(w) ? 3.5 : 0); return posto ? (z >= 5 ? 0.42 : z ? 0.44 : 0.5) : z >= 5 ? 0.1 : z >= 4.2 ? 0.2 : z ? 0.28 : 0.42; }
  function drizza(fr) { var g = " " + fr + " "; STORTE.forEach(function (x) { g = g.split(" " + x[0] + " ").join(" " + x[1] + " "); }); STORTE_R.forEach(function (x) { g = g.replace(x[0], x[1]); }); return g.trim(); }
  // tempi: [{ s, e }] di ogni parola di fr, già drizzata; voci: quello che ha sentito l'orecchio piccolo (vociDi)
  // «nome? | Cristina»: la parola dopo è di una persona, non sono crostini (cassa, 30/12/2026)
  var CHIEDE_NOME = /(?:^| )(?:nome|cognome|chiami|chiama|chiamo)$/;
  var CHI = "";      // l'ultimo nome detto: «ok Rossi, allora…» non sono pizze rosse
  function leggiFrase(fr, tempi, voci, dopoNome) {
    var w, n, c, da, i, l, o = []; w = drizza(fr).split(" ").filter(Boolean); if (!tempi || tempi.length !== w.length || !voci || !voci.length) voci = null; n = w.length; c = [0]; da = []; for (i = 1; i <= n; i++) c[i] = 1e9;
    function prova(a, costo, che) { if (costo < c[a]) { c[a] = costo; da[a] = che; } }
    if (dopoNome && n && !NUM.test(w[0]) && !LEGA.test(w[0]) && !SERVIZIO.test(w[0]) && w[0].length > 2) CHI = w[0];
    for (i = 0; i < n; i++) {
      var prima = i ? w[i - 1] : "", nome = prima === "nome" || (dopoNome && !NUM.test(w[i]) && !LEGA.test(w[i]) && (i === 0 || (i === 1 && !NOTE[w[0]] && !NUM.test(w[0])))) || (!!CHI && w[i] === CHI && !NUM.test(prima)), posto = /^(un|una|uno|un'|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|con|senza)$/.test(prima) && !/^(un|una|uno)$/.test(w[i]);
      prova(i + 1, c[i] + (nome ? 0 : tenerla(w[i], posto)), { i: i, t: w[i] });
      for (l = Math.min(PIU, n - i); l >= 2; l--) { var sp0 = w.slice(i, i + l).join(" "); if (NOTE[sp0]) prova(i + l, c[i] - 0.01 * (l - 1), { i: i, t: sp0 }); }
      if (nome) continue;
      if (prima === "sei") posto = false;      // «quando sei pronta»: quasi sempre è il verbo
      for (l = 1; l <= Math.min(5, n - i); l++) {
        var s = w.slice(i, i + l), sp = s.join(" ");
        if (voci && l <= 4) aiuta(i, l, s, posto, prima);
        if (l > 1 && !NOTE[sp] && (s.some(function (x) { return x === "metà"; }) || verePiuProdotto(s))) continue;      // «uno metà salsiccia» diventava «uno salsiccia», e il mezzo metro perdeva mezzo gusto (30/12/2026)
        if (l > 1 && s.every(function (x) { return saputa(x) && !DENTRO[x]; })) continue;      // «un po', ma dimmi»: tutte parole di servizio, non sono pomodorini (30/12/2026)
        if (NOTE[sp] || (NUM.test(s[0]) && !/^quart[oa]/.test(s[0])) || LEGA.test(s[l - 1]) || /^(e|ed|o|con|senza)$/.test(s[0]) || (l === 1 && saputa(w[i]))) continue;
        if (s.some(function (x, k) { return k && /^(un|una|uno|due|tre|quattro|cinque|con|senza|per)$/.test(x) || k && /^un'/.test(x); })) continue;
        var articolo = /^un'./.test(s[0]) ? "un'" : ""; if (articolo) sp = sp.slice(3);
        var ponte = s.slice(1, -1).some(function (x) { return /^(e|ed|o|è)$/.test(x); }), dopo = w[i + l] || "", attacca = NOTE[dopo] && !LEGA.test(dopo) && !NUM.test(dopo) && !SERVIZIO.test(dopo) ? 0.1 : 0;
        simili(sp).forEach(function (x) {
          var m = x.m, d = x.d; if ((ponte && !m.e) || (m.k.length <= 4 && d > (posto ? 0.2 : 0.12)) || (m.k.length <= 3 && d > 0.13) || (!m.v && d > 0.2)) return;
          // dove il piccolo ha sentito chiaro un'altra cosa del menù, un nome ricostruito a orecchio vale meno
          var contro = voci && d > 0.1 && m.v && voci.some(function (v) { return v.t !== m.t && v.c >= 0.85 && Math.min(tempi[i + l - 1].e, v.e) - Math.max(tempi[i].s, v.s) > 0.5 * (v.e - v.s) && v.t.indexOf(m.t) < 0 && m.t.indexOf(v.t) < 0; }) ? 0.1 + 0.5 * d : 0;
          // …e dove hanno sentito tutti e due la stessa, vale di più («lui boscaiolo», e il piccolo: «due boscaiola»)
          var insieme = voci && m.v && d <= (posto ? 0.3 : 0.15) && voci.some(function (v) { return v.t === m.t && Math.min(tempi[i + l - 1].e, v.e) - Math.max(tempi[i].s, v.s) > 0.3 * (v.e - v.s); }) ? 0.12 : 0;
          // «zola e rocci»: metà del nome è già giusta
          var esatte = m.v && l > 1 && d <= 0.2 ? s.filter(function (x) { return x.length > 3 && (" " + m.t + " ").indexOf(" " + x + " ") >= 0; }).length : 0;
          prova(i + l, c[i] - insieme - 0.1 * Math.min(2, esatte) + contro + 0.06 + 2.2 * d * Math.min(1, m.k.length / 7 + 0.25) + (d <= 0.12 ? -0.03 : 0.02) * (l - 1) + (LEGA.test(s[0]) ? 0.08 : 0) - (posto && m.v ? 0.05 : 0) + (m.v ? attacca : 0), { i: i, t: articolo + m.t, d: d, era: sp });
        });
      }
    }
    // «mia margherita», «sola diavola»: il prodotto è scritto giusto e il resto sono parole vere. Non c'è niente da ricostruire
    function verePiuProdotto(s) {
      function vera(x) { return !DENTRO[x] && (saputa(x) || ALTRO.test(x) || COMUNI[x] >= 4.2); }
      for (var q = 1; q < s.length; q++) if ((VOCE[s.slice(q).join(" ")] && s.slice(0, q).every(vera)) || (VOCE[s.slice(0, s.length - q).join(" ")] && s.slice(s.length - q).every(vera))) return true;
      return false;
    }
    // questo pezzo potrebbe essere la voce che il piccolo ha sentito nello stesso momento?
    function aiuta(i, l, s, posto, prima) {
      if (NOTE[s.join(" ")] && !VOCE[s.join(" ")] && l > 1 || s.indexOf("metà") >= 0) return;
      var S = tempi[i].s, E = tempi[i + l - 1].e, k, d, x, ignote = 0;
      var coda = l > 1 && DENTRO[s[l - 1]] ? s[l - 1] : "";
      if (s.some(function (y) { return NUM.test(y) || /^(con|senza|per|alle|ore|nome|ciao|grazie|sì|no|ok)$/.test(y) || (SERVIZIO.test(y) && !VOCE[y]); }) || LEGA.test(s[l - 1])) return;
      s.forEach(function (y) { if (!saputa(y) && !DENTRO[y] && !COMUNI[y] && !ITALIANA.test(y)) ignote++; });
      if (!ignote && !coda && (!posto || prima === "con" || prima === "senza" || l > 3 || s.some(function (y) { return ALTRO.test(y) || NOTE[y]; }))) return;
      voci.forEach(function (v) {
        if (Math.min(E, v.e) - Math.max(S, v.s) < 0.5 * Math.min(E - S, v.e - v.s) || Math.abs(S - v.s) > 0.5 || Math.abs(E - v.e) > 0.5) return;
        // «il maggiore noci», e il piccolo lì ha sentito «zola e noci»: la fine è la stessa, il pezzo davanti non è una parola di passaggio
        var gemella = coda && v.t.split(" ").length > 1 && v.t.split(" ").pop() === coda && !s.slice(0, -1).some(function (y) { return (" " + v.t + " ").indexOf(" " + y + " ") >= 0 ? false : y.length < 4 && !/^(e|è)$/.test(y) || LEGA.test(y) && !/^(e|è)$/.test(y) || ALTRO.test(y) || VOCE[y]; }) && s[0].length >= 4;
        if (!ignote && coda && !gemella) return;
        k = suono(s.join("")); d = distanza(k, v.k, 99) / Math.max(1, k.length, v.k.length); if (d > (gemella ? 0.75 : ignote ? 0.62 : 0.5)) return;
        x = gemella ? 0.03 + 0.08 * d : 0.05 + 0.72 * d + (v.c < 0.8 ? 0.06 : 0) + 0.04 * (l - 1); prova(i + l, c[i] + x, { i: i, t: v.t, d: Math.min(0.2, d * 0.4), era: s.join(" "), aiuto: true });
      });
    }
    for (i = n; i > 0; i = da[i].i) o.unshift(da[i]);
    return dueDavanti(o);      // [{ t: parole, d: quanto era diversa, era }]
  }
  // «Clodi, buonasera»: la virgola in mezzo al saluto non è una pausa
  // e «grazie, a dotto» è «a dopo» (30/12/2026)
  function attacca(t) { return t.replace(/(^| )(grazie|ciao|perfetto|va bene|okay|ok) \| (?:a (?:dd?ott[oi]|cott[oi]|nott[oi]|dop[aeiu]|dobb?[oi])|add?ott[oi]|adop[aeiou])(?= \||(?: grazie| ciao)+(?: |$)|$)/g, "$1$2 | a dopo").replace(/(^|\| )(\S+(?: \S+)?) \| (buonasera|buona sera)(?= |$)/g, function (m, a, x, b) { var u = x.split(" ").pop(); return somiglia(u, "dodi") <= 0.36 ? a + x + " " + b : m; }); }
  // «tue margherite», «fur boscaiole»: davanti a un prodotto al plurale è «due»
  function dueDavanti(l) {
    for (var h0 = 2; h0 + 1 < l.length; h0++) if (/^(a|la|e|è|ha|al)$/.test(l[h0 - 1].t) && /^(santa|sensa|sansa|senta|sente|sanza|senzo|senz)$/.test(l[h0].t) && VOCE[l[h0 - 2].t] && VOCE[l[h0 + 1].t]) { l[h0] = { i: l[h0 - 1].i, t: "senza", d: 0.12, era: l[h0 - 1].t + " " + l[h0].t }; l.splice(h0 - 1, 1); }
    for (var h = 1; h + 1 < l.length; h++) if (/^(santa|sansa|senz|sento|sente|senti|senta|cento|sanza|sensa|sette|senzo)$/.test(l[h].t) && VOCE[l[h - 1].t] && VOCE[l[h + 1].t] && (l[h].t !== "sette" || !PLURALI[l[h + 1].t] && !/e$/.test(l[h + 1].t))) l[h] = { i: l[h].i, t: "senza", d: 0.12, era: l[h].t };
    for (var j = 0; j + 2 < l.length; j++) if (/^(tu|du|due)$/.test(l[j].t) && l[j + 1].t === "e" && PLURALI[l[j + 2].t]) { l[j] = { i: l[j].i, t: "due", d: 0.1, era: "tu e" }; l.splice(j + 1, 1); }
    // «due bottiglie di acqua naturale» finiva al singolare: il numero davanti e la «e» in fondo dicono che sono due (30/12/2026)
    for (var b9 = 1; b9 < l.length; b9++) if (/^bottiglia /.test(l[b9].t) && /^\S*e(?: |$)/.test(l[b9].era || "") && /^(?:due|tre|quattro|cinque|sei)$/.test(l[b9 - 1].t)) l[b9].t = l[b9].t.replace("bottiglia", "bottiglie");
    // «sì, che gustel?», finito «wurstel»: che gusti
    for (var g9 = 1; g9 < l.length; g9++) if (l[g9].t === "wurstel" && l[g9].era && /^(che|quali)$/.test(l[g9 - 1].t)) l[g9] = { i: l[g9].i, t: "gusti", d: 0.12, era: l[g9].era };
    // «Clodi, buonasera», «godi buonasera»: è il nome del locale
    if (l.length > 1 && l[1].t === "buonasera" && /^(toni|tonno|todi|dori|dori?|tony)$/.test(l[0].t)) l[0] = { i: l[0].i, t: "dodi", d: 0.1, era: l[0].t };
    for (j = 0; j + 1 < l.length; j++) if (l[j + 1].t === "buonasera" && !NOTE[l[j].t] && !LEGA.test(l[j].t) && l[j].t.indexOf(" ") < 0 && somiglia(l[j].t, "dodi") <= 0.36) l[j] = { i: l[j].i, t: "dodi", d: 0.1, era: l[j].t };
    for (var k = 0; k + 1 < l.length; k++) if (/^(tue|sue|fue|fur|bue|lue|rue|que|duè|dui|tui|tu e)$/.test(l[k].t) && PLURALI[l[k + 1].t]) l[k] = { i: l[k].i, t: "due", d: 0.1, era: l[k].t }; return l;
  }
  function somiglia(a, b) { a = suono(a); b = suono(b); return distanza(a, b, 99) / Math.max(1, a.length, b.length); }
  function testo(t, spia) { prepara(); CHI = ""; var prima = ""; return attacca(noveNome(veggie(ore(piana(t))))).split(" | ").map(function (fr) { var dn = CHIEDE_NOME.test(prima); prima = fr; return leggiFrase(fr, null, null, dn).map(function (x) { if (spia && x.era) spia.push(x.era + " → " + x.t + " (" + x.d.toFixed(2) + ")"); return x.t; }).join(" "); }).join(" | "); }

  // ---------- coi tempi ----------
  function parole(r, piccolo) {
    prepara(); var voci = vociDi(piccolo), g = [], k, t, straniera = false;
    // 1. dai pezzi di parola alle parole scritte
    for (k = 0; k < r.p.length; k++) {
      t = String(r.p[k]).replace(/\u2581/g, " "); if (/[\u0370-\u1fff\u3040-\u9fff]/.test(t)) straniera = true; var a = r.s[k], b = a + Math.max(0.04, Math.min(0.32, r.d && r.d[k] || 0.08));
      if (/^[.:]$/.test(t) && g.length && /\d$/.test(g[g.length - 1].x) && /^\d/.test(String(r.p[k + 1] || ""))) { g[g.length - 1].x += t; continue; }      // «7» «.» «45»
      if (/^\s*[.,!?;:…]+$/.test(t)) { if (g.length) { g[g.length - 1].pausa = true; if (/\?/.test(t)) g[g.length - 1].domanda = true; } continue; }
      if (/^\s/.test(t) || !g.length) g.push({ x: t.trim(), s: a, e: b, inizio: !g.length || !!g[g.length - 1].pausa }); else { g[g.length - 1].x += t; g[g.length - 1].e = b; }
      if (/[.,!?;:…]$/.test(t) && !/\d[.:]$/.test(g[g.length - 1].x)) g[g.length - 1].pausa = true;
    }
    g = g.filter(function (q) { return q.x; }); if (!g.length) return { parole: [], straniera: straniera };
    // 2. ogni parola scritta com'è, in minuscolo e coi numeri in lettere: può diventarne più d'una («7.45»)
    var v = [], frasi = [[]];
    g.forEach(function (q) {
      var p = piana(q.x).split(" ").filter(function (y) { return y && y !== "|"; }), z = /^[A-ZÀÈÉÌÒÙ]/.test(q.x) && !q.inizio;
      p.forEach(function (y, j) { var o = { w: y, s: q.s + (q.e - q.s) * j / p.length, e: q.s + (q.e - q.s) * (j + 1) / p.length, nome: z }; v.push(o); frasi[frasi.length - 1].push(o); }); if (q.pausa) { if (p.length) { v[v.length - 1].pausa = true; if (q.domanda) v[v.length - 1].domanda = true; } frasi.push([]); }
    });
    if (!v.length) return { parole: [], straniera: straniera };
    // 3. la frase riletta col menù, e i tempi rimessi a posto: le parole rimaste uguali fanno da paletti, le altre si spartiscono lo spazio in mezzo
    var nuove = [], dopo = attacca(noveNome(veggie(ore(v.map(function (o) { return o.w + (o.pausa ? " |" : ""); }).join(" ").replace(/( \|)+$/, ""))))).split(" | "), sconosciute = 0, tutte = 0;
    var grezze = [], posti = []; if (voci.length) { dopo.forEach(function (fr) { posti.push(grezze.length); if (fr && fr !== "|") drizza(fr).split(" ").forEach(function (w) { if (w) grezze.push({ w: w }); }); }); paletti(v, grezze); }
    dopo.forEach(function (fr, quale) {
      if (!fr || fr === "|") return;
      var l = leggiFrase(fr, voci.length ? grezze.slice(posti[quale], posti[quale + 1] == null ? grezze.length : posti[quale + 1]) : null, voci, quale ? CHIEDE_NOME.test(dopo[quale - 1] || "") : !!((piccolo || [])[0] || {}).dopoNome); l.forEach(function (x) { x.t.split(" ").forEach(function (w) { tutte++; if (!x.era && !saputa(w) && !DENTRO[w] && !COMUNI[w]) sconosciute++; nuove.push({ w: w, c: x.era ? Math.max(0.62, Math.round((0.95 - 1.5 * x.d) * 100) / 100) : 0.95, trovata: !!x.era, aiuto: !!x.aiuto }); }); });
      if (nuove.length) nuove[nuove.length - 1].pausa = true;
    });
    paletti(v, nuove); if (voci.length || (piccolo || []).length) nuove = daiNumeri(nuove, piccolo || []); if (tutte >= 3 && sconosciute / tutte > 0.55) straniera = true;
    return { parole: nuove, straniera: straniera };
  }
  // I numeri e le ore il piccolo li sa bene (ha solo quelli e il menù). Due casi soli: davanti a un prodotto il grande ha scritto una parolina che somiglia a un numero («lui boscaiola») e lì il piccolo ha
  // sentito «due»; al posto dell'ora ha scritto qualcosa che non è un'ora («quelle essenze mezza», «farcito diciannove e mezza») e lì il piccolo ha sentito «per le sette e mezza»
  var PAROLINA = /^(lui|bue|tue|sue|fue|rue|lue|qui|vi|gli|duo|dui|do|dove|re|te|ne|tra|fra|ci|un|una|uno|il|la|le|lo|i|che|chi|poi|puoi|noi|voi|suoi|tuoi|quattra|chiatto|cinqua)$/, ORARIO = /^(una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici|diciotto|diciannove|venti|ventuno|ventidue)$/;
  function daiNumeri(n, p) {
    p = p.filter(function (q) { return q && q.w && !q.finta; });
    n.forEach(function (q, k) {
      var d = n[k + 1]; if (!d || !PAROLINA.test(q.w) || q.pausa || !DENTRO[d.w] || LEGA.test(d.w) || NUM.test(d.w) || (NUM.test(q.w) && (PLURALI[d.w] == null || /^(marinare|diavole|bufale|capricciose|napoli|rustiche|bianche|rosse|siciliane|pugliesi|contadine|boscaiole|mexicane|gustose)$/.test(d.w)))) return;      // («una marinare»: è la «a» in fondo che si sente male, non il numero: cassa, 30/12/2026)
      p.forEach(function (x, j) { if (NUM.test(x.w) && !/^(un|una|uno|mezz.)$/.test(x.w) && (x.c == null || x.c >= 0.6) && Math.abs(x.s - q.s) < 0.5 && p[j + 1] && p[j + 1].w === d.w) { q.w = x.w; q.trovata = q.aiuto = true; q.c = 0.72; } });
    });
    for (var j = 0; j + 2 < p.length; j++) {
      // «per che ora? | otto e dieci»: dopo la domanda l'ora si dice anche da sola
      var sola = (j > 0 ? p[j - 1].w === "ora" : !!p[j].dopoOra) && ORARIO.test(p[j].w) && /^(e|meno|mezza|dieci|venti|cinque|un|quarto|trenta|quindici)$/.test(p[j + 1].w);
      if (!sola && !((p[j].w === "per" || p[j].w === "verso") && (p[j + 1].w === "le" || p[j + 1].w === "l'") && ORARIO.test(p[j + 2].w)) && !(p[j].w === "alle" && ORARIO.test(p[j + 1].w))) continue;
      var f = sola ? j : p[j].w === "alle" ? j + 1 : j + 2, somma = 0, m; if (p[f + 1] && /^(e|meno)$/.test(p[f + 1].w) && p[f + 2] && (NUM.test(p[f + 2].w) || p[f + 2].w === "mezza")) { f += 2; if (p[f].w === "un" && p[f + 1] && p[f + 1].w === "quarto") f++; } else if (p[f + 1] && (/^(mezza|trenta)$/.test(p[f + 1].w) || (sola && /^(dieci|venti|cinque|quindici)$/.test(p[f + 1].w)))) f++;
      for (m = j; m <= f; m++) somma += p[m].c == null ? 1 : p[m].c; var fineUguale = n.some(function (q) { return q.w === p[f].w && Math.abs(q.s - p[f].s) < 0.5; });      // «mondo dieci» e «otto dieci»: la fine è la stessa
      if (somma / (f - j + 1) < (fineUguale ? 0.6 : sola ? 0.8 : 0.85)) { j = f; continue; }
      var da = -1, a = -1; n.forEach(function (q, k) { var x = (q.s + q.e) / 2; if (x > p[j].s - 0.12 && x < p[f].e + 0.12) { if (da < 0) da = k; a = k; } });
      if (da < 0) { j = f; continue; }
      while (da < a && (VOCE[n[da].w] || DENTRO[n[da].w]) && !NUM.test(n[da].w) && !LEGA.test(n[da].w) && n[da].w !== "cotto") da++;      // la coda del prodotto di prima
      var qui = n.slice(da, a + 1).map(function (q) { return q.w; }), sua = " " + (da ? n[da - 1].w + " " : "") + qui.join(" ") + " ";
      if (!/ (?:per le|alle|verso le|dalle|le|per l'|all'|ore) ?(?:una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici|diciotto|diciannove|venti|ventuno|ventidue|un'ora)/.test(sua) && qui.some(function (w) { return /^(mezza|mezzo|quarto|trenta)$/.test(w) || ORARIO.test(w) || ((sola || f - j >= 4) && !saputa(w) && !DENTRO[w] && !COMUNI[w]); })
        && !qui.some(function (w) { return VOCE[w] && !NUM.test(w) && !(w === "cotto" && p[f - 2].w === "otto" || w === "cotto" && /quarto$/.test(qui[qui.length - 1])); })) {
        var nuovo = p.slice(j, f + 1).map(function (q) { return { w: q.w, s: q.s, e: q.e, c: 0.8, trovata: true, aiuto: true }; }); nuovo[nuovo.length - 1].pausa = n[a].pausa; n = n.slice(0, da).concat(nuovo, n.slice(a + 1));
      }
      j = f;
    }
    return n;
  }
  // Le stesse parole sentite due volte: «vecchie» è come le aveva scritte, «nuove» è la seconda lettura (sa anche cosa è venuto dopo). Dove tornano uguali sono i punti fermi; dove cambiano vale la seconda
  // se l'ordine si capisce meglio, o, a pari merito, se la prima era una parola storpiata o sconosciuta e la seconda no. «voto(da, a, parole)» dice quanto si capisce prima e dopo il cambio.
  // intero = la seconda comincia dov'era cominciata la frase. Ritorna i cambi, dall'ultimo al primo: [{ da, a, parole }]
  function sicura(l) { var t = 0; l.forEach(function (q) { t += q.trovata || q.era ? Math.min(0.8, q.c == null ? 0.8 : q.c) : saputa(q.w) || DENTRO[q.w] || COMUNI[q.w] ? 0.95 : 0.4; }); return l.length ? t / l.length : 0; }
  function altraCosa(v, n, piccolo) {
    function cose(l, chiare) { return l.filter(function (q) { return VOCE[q.w] && !NUM.test(q.w) && !(chiare && (q.trovata || q.era)); }); }
    var perse = cose(v, true).filter(function (q) { return !n.some(function (x) { return x.w === q.w; }); }), nate = cose(n).filter(function (q) { return !v.some(function (x) { return x.w === q.w; }); });
    if (!perse.length || !nate.length) return false;
    return !nate.every(function (q) { return piccolo.some(function (x) { return x.w && Math.abs(x.s - q.s) < 1 && x.w.slice(0, 5) === q.w.slice(0, 5); }); });
  }
  function rilettura(vecchie, nuove, intero, voto, piccolo) {
    prepara(); var a = vecchie.length, b = nuove.length, T = [], i, j, fermi = [], cambi = []; if (!a || !b) return cambi;
    function pari(x, y) { return x.w === y.w && Math.abs(x.s - y.s) < 0.7; }
    for (i = 0; i <= a; i++) { T[i] = []; for (j = 0; j <= b; j++) T[i][j] = i && j ? Math.max(T[i - 1][j], T[i][j - 1], pari(vecchie[i - 1], nuove[j - 1]) ? T[i - 1][j - 1] + 1 : 0) : 0; }
    for (i = a, j = b; i && j;) { if (pari(vecchie[i - 1], nuove[j - 1]) && T[i][j] === T[i - 1][j - 1] + 1) { fermi.unshift([i - 1, j - 1]); i--; j--; } else if (T[i - 1][j] >= T[i][j - 1]) i--; else j--; }
    if (!fermi.length && !intero) return cambi;
    var bordi = [[-1, -1]].concat(fermi, [[a, b]]);
    for (var k = bordi.length - 2; k >= 0; k--) {
      var da = bordi[k][0] + 1, fino = bordi[k + 1][0], n = nuove.slice(bordi[k][1] + 1, bordi[k + 1][1]), prima = k === 0 && !intero, fine = k === bordi.length - 2;
      if (prima) {      // a sinistra la seconda comincia dove capita: si parte dalla parola detta più o meno nello stesso momento (i tempi ballano di due o tre decimi)
        if (!n.length || da >= fino) continue; for (i = da, j = da; i < fino; i++) if (Math.abs(vecchie[i].s - n[0].s) <= Math.abs(vecchie[j].s - n[0].s)) j = i; if (Math.abs(vecchie[j].s - n[0].s) > 0.7) continue; da = j;
      }
      var v = vecchie.slice(da, fino); if (!n.length || !v.length) continue;
      if (v.map(function (q) { return q.w; }).join(" ") === n.map(function (q) { return q.w; }).join(" ")) continue;
      if (n.length < v.length * 0.6 || n.length > v.length * 2 + 2 || v.length > 8) continue;      // («certo per che ora per le otto guarda» che diventa «lo»: si è persa lei)
      if (fine && n.length < v.length && v.slice(0, n.length).every(function (q, y) { return q.w === n[y].w; })) continue;      // l'ultima parola sta a cavallo
      var p = voto(da, fino, n), meglio = p[1] > p[0] + 0.25, uguale = Math.abs(p[1] - p[0]) <= 0.1 && !(fine && n.length < v.length) && sicura(n) > sicura(v) + 0.08;
      // una pizza sentita bene non diventa un'altra pizza se non l'ha sentita così anche l'orecchio piccolo: «due diavola, una bianca» riletto «due bianca, una bianca» (cassa, 30/12/2026)
      if ((meglio || uguale) && piccolo && altraCosa(v, n, piccolo)) continue;
      // «una mare e monti», «si può fare»: parole vere, scritte bene la prima volta. La seconda, tagliata a metà, ne farebbe un prodotto
      if ((meglio || uguale) && FISSE.some(function (t) { var g = " " + vecchie.map(function (q) { return q.w; }).join(" ") + " ", y = g.indexOf(" " + t + " "); if (y < 0) return false; var primo = g.slice(0, y).split(" ").length - 1, quante = t.split(" ").length; return primo < fino && primo + quante > da; })) continue;
      function lungo(l) { return l.reduce(function (t, q) { return t + q.w.length; }, 0); }
      if (lungo(n) < lungo(v) * 0.6 && (fine || n.every(function (q) { return q.w.length < 3 || LEGA.test(q.w); }))) continue;      // «funghi, porcini» che diventa «funghi o»: la parola a cavallo si è persa
      // un prodotto che prima non c'era vale, ma un po' meno: la riga porta il «?»
      if (meglio || uguale) n.forEach(function (q) { if (VOCE[q.w] && !v.some(function (x) { return x.w === q.w; })) q.c = Math.min(q.c == null ? 1 : q.c, 0.78); });
      if (meglio || uguale) { cambi.push({ da: da, a: fino, parole: n, prima: v, voti: p, meglio: meglio }); break; }
    }
    return cambi;
  }
  // stessa parola nello stesso ordine: la più lunga fila in comune (sono poche decine di parole)
  function paletti(v, n) {
    var a = v.length, b = n.length, T = [], i, j, segni = [];
    for (i = 0; i <= a; i++) { T[i] = []; for (j = 0; j <= b; j++) T[i][j] = i && j ? (v[i - 1].w === n[j - 1].w ? T[i - 1][j - 1] + 1 : Math.max(T[i - 1][j], T[i][j - 1])) : 0; }
    for (i = a, j = b; i && j;) { if (v[i - 1].w === n[j - 1].w && T[i][j] === T[i - 1][j - 1] + 1) { segni.unshift([i - 1, j - 1]); i--; j--; } else if (T[i - 1][j] >= T[i][j - 1]) i--; else j--; }
    segni.push([a, b]); var pv = 0, pn = 0;
    segni.forEach(function (g) {
      var q = g[1] - pn, m = g[0] - pv, k, da, fino, tot, x;
      if (q > 0) {      // le nuove fra due paletti prendono il tempo delle vecchie fra gli stessi paletti (se non ce n'erano, il buco in mezzo)
        da = m > 0 ? v[pv].s : pv ? v[pv - 1].e : v[0].s; fino = m > 0 ? v[g[0] - 1].e : g[0] < a ? v[g[0]].s : v[a - 1].e; if (!(fino > da)) fino = da + 0.02 * q;
        for (tot = 0, k = pn; k < g[1]; k++) tot += n[k].w.length; for (x = 0, k = pn; k < g[1]; k++) { n[k].s = da + (fino - da) * x / tot; x += n[k].w.length; n[k].e = da + (fino - da) * x / tot; if (m > 0 && v.slice(pv, g[0]).some(function (y) { return y.nome; }) && !n[k].trovata) n[k].nome = true; }
      }
      if (g[0] < a) { var y = v[g[0]], z = n[g[1]]; z.s = y.s; z.e = y.e; if (y.nome) z.nome = true; if (y.domanda) z.domanda = true; }
      pv = g[0] + 1; pn = g[1] + 1;
    });
  }

  var A = { VERSIONE: VERSIONE, testo: testo, parole: parole, rilettura: rilettura, suggerite: suggerite, suono: suono, distanza: somiglia, piana: piana, nota: function (w) { prepara(); return saputa(w) || !!DENTRO[w]; }, comune: function (w) { prepara(); return COMUNI[w] || 0; } };
  if (radice) radice.DodiVicino = A;
  if (NODO) module.exports = A;
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : null);
