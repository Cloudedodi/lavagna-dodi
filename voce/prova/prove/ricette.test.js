/* Prove delle ricette: l'agente deve sapere di che cosa è fatto ogni prodotto e capire le modifiche dette in tutti i modi.
   Si lanciano con:  node voce/prova/prove/ricette.test.js   (aggiungere -v per vedere tutti gli errori)
   Le frasi non sono scritte a mano: sono costruite da lingua.js, prodotto per prodotto e ingrediente per ingrediente,
   in una ventina di modi di dire ciascuna. Così, quando si aggiunge un prodotto o si cambia una ricetta, la prova lo copre da sola.
   In più: nessuna parola che l'orecchio può scrivere deve restare «non capita», e il cervello non deve mai rompersi
   con parole messe a caso. */
var L = require("../lingua.js"), C = require("../cervello.js");
var MENO = "\u2212", ADESSO = new Date(2026, 11, 19, 19, 3);
var verboso = process.argv.indexOf("-v") >= 0;

var PRE = { piadina: "una piadina ", panino: "un panino ", insalatona: "un'insalatona " };
var DAVANTI = { piadina: "PIADINA ", panino: "PANINO ", insalatona: "INSALATONA " };
var BASE = { "POMODORO": true, "MOZZARELLA": true, "PANE": true };
var prodotti = L.VOCI.filter(function (v) { return v.c && !v.soloIng && v.c.length > 1; });
function forme(v) { return v.forme.filter(function (f) { return !f.plurale && !f.sentita; }).map(function (f) { return f.t; }); }
function detto(v) {
  if (v.n === "PATATINE") return "una pizza patatine"; // «una patatine» da sola sono le patate fritte
  return (PRE[v.cat] || (v.cat === "burger" ? "un " : "una ")) + forme(v)[0];
}
function riga(v) { return (DAVANTI[v.cat] || "") + v.n; }
function il(m, nome) { return L.articolo(m, nome, "il"); }
function del(m, nome) { return L.articolo(m, nome, "del"); }
var QUANTO = { poca: { f: "POCA", m: "POCO", fp: "POCHE", mp: "POCHI" }, tanta: { f: "TANTA", m: "TANTO", fp: "TANTE", mp: "TANTI" }, doppia: { f: "DOPPIA", m: "DOPPIO", fp: "DOPPIE", mp: "DOPPI" } };
var quanto = { poca: { f: "poca", m: "poco", fp: "poche", mp: "pochi" }, tanta: { f: "tanta", m: "tanto", fp: "tante", mp: "tanti" }, doppia: { f: "doppia", m: "doppio", fp: "doppie", mp: "doppi" } };

// numeri casuali con seme fisso: la prova è sempre la stessa
var seme = 20261219;
function rnd() { seme = (seme + 0x6D2B79F5) >>> 0; var t = Math.imul(seme ^ (seme >>> 15), 1 | seme); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
function alcuni(a, n) { var c = a.slice(), out = []; while (c.length && out.length < n) out.push(c.splice(Math.floor(rnd() * c.length), 1)[0]); return out; }

// gli ingredienti che si possono aggiungere, detti in un modo che non è ambiguo (non «prosciutto», non «cipolla» su un burger)
var AGGIUNTE = [];
L.VOCI.forEach(function (v) {
  if (!v.ing || v.intera || ["FORMAGGIO", "VERDURE", "SALUMI", "BACON", "PATATINE"].indexOf(v.n) >= 0) return;
  forme(v).forEach(function (f) { if (!L.GENERICHE[f] && !L.GRUPPI[f]) AGGIUNTE.push({ n: v.agg || v.n, t: f }); });
});

var casi = [], perTipo = {};
function caso(tipo, frase, attesa, dubbio) { casi.push({ tipo: tipo, frase: frase, attesa: attesa, dubbio: dubbio || "" }); }
function senza(v, mods, punto) { return "1 " + riga(v) + " [" + mods.join(", ") + "]" + (punto ? " ?" : "") + " | - | -"; }

prodotti.forEach(function (v) {
  var p = detto(v), ric = v.c, propria = v.ing && !v.ingTardi ? (v.agg || v.n) : null;
  // ---- 1. togliere ogni ingrediente della ricetta, in tutti i modi ----
  ric.forEach(function (X) {
    if (X === propria) return; // «una speck senza speck» non ha senso
    // le patatine nei panini e nelle piadine che le hanno già dentro: «con patatine» lì vuol dire una porzione a parte (provato a mano)
    if (X === "PATATINE" && (v.cat === "panino" || v.cat === "piadina")) return;
    L.modiDiDire(X, ric).forEach(function (m) {
      // «quattro formaggi senza formaggio»: lì la parola vale per più ingredienti e il cervello chiede quale (provato a mano)
      if (L.GENERICHE[m] && L.GENERICHE[m].filter(function (x) { return ric.indexOf(x) >= 0; }).length > 1) return;
      var ilm = il(m, X), g = L.genereDi(m, X), pron = { f: "la", m: "lo", fp: "le", mp: "li" }[g], att = senza(v, [MENO + " " + X]);
      caso("senza X", p + " senza " + m, att);
      caso("senza il X", p + " senza " + ilm, att);
      caso("no X", p + " no " + m, att);
      caso("niente X", p + " niente " + m, att);
      caso("non voglio il X", p + " non voglio " + ilm, att);
      caso("non mi metti il X", p + " non mi metti " + ilm, att);
      caso("non ci metti il X", p + " non ci metti " + ilm, att);
      caso("togli il X", p + " togli " + ilm, att);
      caso("toglimi il X", p + " toglimi " + ilm, att);
      caso("leva il X", p + " leva " + ilm, att);
      caso("levami il X", p + " levami " + ilm, att);
      caso("il X no", p + " " + ilm + " no", att);
      caso("X no", p + " " + m + " no", att);
      caso("il X non lo voglio", p + " " + ilm + " non " + pron + " voglio", att);
      caso("però senza X", p + " però senza " + m, att);
      caso("ma senza il X", p + " ma senza " + ilm, att);
      caso("| senza X", p + " | senza " + m, att);
      caso("senza | X", p + " senza | " + m, att);
      caso("sì | senza X | ok", p + " | sì | senza " + m + " | ok", att);
      caso("per favore senza X grazie", p + " per favore senza " + m + " grazie", att);
      caso("me la fai senza X", p + " me la fai senza " + m, att);
      caso("senza X e una coca cola", p + " senza " + m + " e una coca cola", "1 " + riga(v) + " [" + MENO + " " + X + "]; 1 COCA COLA | - | -");
      caso("senza X per le otto a nome rossi", p + " senza " + m + " per le otto a nome rossi", "1 " + riga(v) + " [" + MENO + " " + X + "] | 20:00 | Rossi");
      // ripensamenti: tolto e rimesso non lascia traccia
      caso("senza X anzi con il X", p + " senza " + m + " anzi con " + ilm, "1 " + riga(v) + " | - | -");
      caso("senza X no scusa con X", p + " senza " + m + " no scusa con " + m, "1 " + riga(v) + " | - | -");
      // poca, tanta, doppia: è una nota, con la parola accordata
      var gn = L.GENERE[X] || "f";
      caso("con poca X", p + " con " + quanto.poca[g] + " " + m, senza(v, [QUANTO.poca[gn] + " " + X]));
      caso("poca X", p + " " + quanto.poca[g] + " " + m, senza(v, [QUANTO.poca[gn] + " " + X]));
      caso("con tanta X", p + " con " + quanto.tanta[g] + " " + m, senza(v, [QUANTO.tanta[gn] + " " + X]));
      caso("con meno X", p + " con meno " + m, senza(v, [QUANTO.poca[gn] + " " + X]));
      var doppia = (X === "SVIZZERA" || X === "COTOLETTA") ? "+ " + X : "+ " + QUANTO.doppia[gn] + " " + X;
      caso("doppia X", p + " " + quanto.doppia[g] + " " + m, senza(v, [doppia]));
      caso("con X doppia", p + " con " + m + " " + quanto.doppia[g], senza(v, [doppia]));
      caso("con il X a parte", p + " con " + ilm + " a parte", senza(v, [X + " A PARTE"]));
      // aggiungere una cosa che c'è già: resta scritta, con la domanda
      caso("con X (c'è già)", p + " con " + m, senza(v, ["+ " + X], true), X + ": c'è già");
      caso("più X", p + " più " + m, senza(v, ["+ " + X]));
    });
  });
  // ---- 2. togliere una cosa che non c'è: resta scritta, con la domanda ----
  var fuori = AGGIUNTE.filter(function (a) { return ric.indexOf(a.n) < 0; });
  alcuni(fuori, 6).forEach(function (a) {
    caso("senza Y (non c'è)", p + " senza " + a.t, senza(v, [MENO + " " + a.n], true), a.n + ": non c'è");
  });
  // ---- 3. aggiungere ----
  alcuni(fuori, 8).forEach(function (a) {
    var ila = il(a.t, a.n), att = senza(v, ["+ " + a.n]);
    caso("con Y", p + " con " + a.t, att);
    caso("con il Y", p + " con " + ila, att);
    caso("più Y", p + " più " + a.t, att);
    caso("con aggiunta di Y", p + " con aggiunta di " + a.t, att);
    caso("aggiungi il Y", p + " aggiungi " + ila, att);
    caso("mettici il Y", p + " mettici " + ila, att);
    caso("ci metti il Y", p + " ci metti " + ila, att);
    caso("e in più il Y", p + " e in più " + ila, att);
    caso("con anche il Y", p + " con anche " + ila, att);
    caso("con sopra il Y", p + " con sopra " + ila, att);
    caso("| con Y", p + " | con " + a.t, att);
    caso("con | Y", p + " con | " + a.t, att);
    caso("con Y anzi senza Y", p + " con " + a.t + " anzi senza " + a.t, "1 " + riga(v) + " | - | -");
    var gn = L.GENERE[a.n] || "f", g = L.genereDi(a.t, a.n);
    caso("con poca Y (da aggiungere)", p + " con " + quanto.poca[g] + " " + a.t, senza(v, ["+ " + QUANTO.poca[gn] + " " + a.n]));
    caso("doppia Y", p + " con " + quanto.doppia[g] + " " + a.t, senza(v, ["+ " + QUANTO.doppia[gn] + " " + a.n]));
    caso("con il Y a parte", p + " con " + ila + " a parte", senza(v, ["+ " + a.n + " A PARTE"]));
  });
  // ---- 4. togliere una cosa e metterne un'altra ----
  // (fuori le parole che in quella ricetta valgono per più ingredienti, e il pane: «solo pane» non lo dice nessuno)
  function chiaro(m) { return !(L.GENERICHE[m] && L.GENERICHE[m].filter(function (x) { return ric.indexOf(x) >= 0; }).length > 1); }
  var dentro = ric.filter(function (X) { return X !== propria && X !== "PANE" && L.modiDiDire(X, ric).filter(chiaro).length; });
  alcuni(dentro, 3).forEach(function (X) {
    var m = alcuni(L.modiDiDire(X, ric).filter(chiaro), 1)[0], ilm = il(m, X), delm = del(m, X);
    alcuni(fuori, 3).forEach(function (a) {
      var ila = il(a.t, a.n), tm = MENO + " " + X, pa = "+ " + a.n, prima = senza(v, [tm, pa]), dopo = senza(v, [pa, tm]);
      caso("senza X ma con Y", p + " senza " + m + " ma con " + a.t, prima);
      caso("senza X con il Y", p + " senza " + m + " con " + ila, prima);
      caso("senza X però con il Y", p + " senza " + m + " però con " + ila, prima);
      caso("no X ma con Y", p + " no " + m + " ma con " + a.t, prima);
      caso("senza X ma Y", p + " senza " + m + " ma " + a.t, prima);
      caso("al posto del X il Y", p + " al posto " + delm + " " + ila, prima);
      caso("al posto del X metti il Y", p + " al posto " + delm + " metti " + ila, prima);
      caso("invece del X il Y", p + " invece " + delm + " " + ila, prima);
      caso("togli il X e metti il Y", p + " togli " + ilm + " e metti " + ila, prima);
      caso("cambia il X con il Y", p + " cambia " + ilm + " con " + ila, prima);
      caso("sostituisci il X col Y", p + " sostituisci " + ilm + " col " + a.t, prima);
      caso("con il Y al posto del X", p + " con " + ila + " al posto " + delm, dopo);
      if (!(v.n === "FUNGHI" && a.t === "porcini")) caso("Y al posto del X", p + " " + a.t + " al posto " + delm, dopo); // «una funghi porcini» è un'altra pizza
      caso("con Y invece del X", p + " con " + a.t + " invece " + delm, dopo);
      caso("con Y senza X", p + " con " + a.t + " senza " + m, dopo);
    });
  });
  // ---- 5. «solo»: resta quello, il resto si toglie ----
  if (v.cat !== "pizza" || !v.ing) alcuni(dentro, 2).forEach(function (X) {
    // quello che resta sempre: pomodoro e mozzarella nelle pizze (se non si chiede proprio uno dei due), il pane nei burger
    var m = L.modiDiDire(X, ric).filter(chiaro)[0], base = v.cat === "pizza" ? (BASE[X] ? {} : { "POMODORO": true, "MOZZARELLA": true }) : { "PANE": true };
    var tolti = ric.filter(function (x) { return x !== X && !base[x]; }).map(function (x) { return MENO + " " + x; });
    if (tolti.length) { caso("solo X", p + " solo " + m, senza(v, tolti)); caso("solo con il X", p + " solo con " + il(m, X), senza(v, tolti)); }
  });
});

var giuste = 0, sbagliate = [];
casi.forEach(function (k) {
  var c = C.capisci(k.frase, { adesso: ADESSO }), r = C.riassunto(c), scritta = C.testo(c);
  var ok = r === k.attesa && (!k.dubbio || scritta.indexOf(k.dubbio) >= 0) && !c.nonCapito.length;
  perTipo[k.tipo] = perTipo[k.tipo] || [0, 0];
  perTipo[k.tipo][1]++;
  if (ok) { giuste++; perTipo[k.tipo][0]++; }
  else sbagliate.push("[" + k.tipo + "] DETTO: " + k.frase + "\n  ATTESO: " + k.attesa + (k.dubbio ? "  + «" + k.dubbio + "»" : "") + "\n  USCITO: " + r + (c.nonCapito.length ? "\n  non capito: " + c.nonCapito.join(" / ") : ""));
});
console.log("Ricette: " + prodotti.length + " prodotti con la ricetta · " + giuste + " frasi giuste su " + casi.length);
var storti = Object.keys(perTipo).filter(function (t) { return perTipo[t][0] < perTipo[t][1]; });
if (storti.length) console.log("Modi di dire con errori:\n" + storti.map(function (t) { return "  " + t + ": " + (perTipo[t][1] - perTipo[t][0]) + " su " + perTipo[t][1]; }).join("\n"));

// ---- 6. ogni parola che l'orecchio può scrivere deve dire qualcosa al cervello ----
var nonCapite = {};
L.frasiPerOrecchio().forEach(function (f) {
  var c;
  try { c = C.capisci(f, { adesso: ADESSO }); } catch (e) { sbagliate.push("ROTTO con la frase dell'orecchio «" + f + "»: " + e.message); return; }
  if (!c.nonCapito.length) return;
  // un ingrediente detto senza un prodotto davanti («senza cipolla» da solo) non ha dove andare: si riprova con un prodotto davanti
  var c2 = C.capisci("un dodi burger e una capricciosa " + f, { adesso: ADESSO });
  c2.nonCapito.forEach(function (w) { w.split(" ").forEach(function (x) { nonCapite[x] = (nonCapite[x] || 0) + 1; }); });
});
// parole che valgono solo dentro un discorso (un mezzo metro, un orario, un ingrediente appena detto): da sole non dicono niente
["meta", "terzo", "quarti", "fuori", "fine", "uscita", "cottura"].forEach(function (w) { delete nonCapite[w]; });
var elencoNonCapite = Object.keys(nonCapite);
console.log("Parole dell'orecchio che il cervello non conosce: " + (elencoNonCapite.length ? elencoNonCapite.map(function (w) { return w + " (" + nonCapite[w] + ")"; }).join(", ") : "nessuna"));
if (elencoNonCapite.length) sbagliate.push("Il cervello non conosce queste parole che l'orecchio può scrivere: " + elencoNonCapite.join(", "));

// ---- 7. parole a caso: il cervello non deve mai rompersi né scrivere righe storte ----
var parole = {};
L.frasiPerOrecchio().forEach(function (f) { f.split(" ").forEach(function (w) { parole[w] = true; }); });
parole = Object.keys(parole).concat(["|", "|", "|", "[unk]"]);
var rotture = 0, giri = 30000;
for (var q = 0; q < giri; q++) {
  var n = 1 + Math.floor(rnd() * 24), t = [];
  for (var j = 0; j < n; j++) t.push(parole[Math.floor(rnd() * parole.length)]);
  var frase = t.join(" ");
  try {
    var cc = C.capisci(frase, { adesso: ADESSO }), scr = C.testo(cc) + " " + C.riassunto(cc);
    var storta = /undefined|NaN|null|\[object/.test(scr) || cc.righe.some(function (r) {
      return !(r.qta >= 1 && r.qta === Math.floor(r.qta)) || !r.n || !Array.isArray(r.mod) || !Array.isArray(r.note) ||
        r.mod.some(function (x) { return typeof x !== "string" || !x; }) || (r.gusti && r.gusti.length > 3);
    }) || (cc.ora && !/^\d\d:\d\d$/.test(cc.ora));
    if (storta) { rotture++; if (rotture <= 5) sbagliate.push("RIGA STORTA con «" + frase + "»:\n" + scr); }
  } catch (e) { rotture++; if (rotture <= 5) sbagliate.push("ROTTO con «" + frase + "»: " + e.stack.split("\n").slice(0, 3).join(" · ")); }
}
console.log("Parole a caso: " + (giri - rotture) + " frasi su " + giri + " senza rotture.");

if (sbagliate.length) {
  console.log("\n" + sbagliate.slice(0, verboso ? sbagliate.length : 40).join("\n\n") + (sbagliate.length > 40 && !verboso ? "\n\n… e altri " + (sbagliate.length - 40) + " (con -v si vedono tutti)" : ""));
  process.exit(1);
}
