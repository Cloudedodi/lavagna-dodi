/* Prova della lingua: ogni parola delle frasi d'esempio deve essere fra quelle che l'orecchio conosce,
   altrimenti l'orecchio la ignora e quella voce del menu non verrà mai sentita.
   Si lancia con:  node voce/prova/prove/lingua.test.js
   Legge l'elenco delle parole dal modello (voce/motore/modello-it-022a.tar.gz, file graph/words.txt): serve il comando tar. */
var fs = require("fs"), path = require("path"), cp = require("child_process");
var L = require("../lingua.js");
var C = require("../cervello.js");

var modello = path.join(__dirname, "..", "..", "motore", "modello-it-022a.tar.gz");
var elenco = cp.execFileSync("tar", ["-xzOf", modello, "modello-it/graph/words.txt"], { maxBuffer: 64 * 1024 * 1024 }).toString("utf8");
var parole = {};
elenco.split("\n").forEach(function (r) { var k = r.lastIndexOf(" "); if (k > 0) parole[r.slice(0, k)] = true; });

var frasi = L.frasiPerOrecchio();
var mancanti = {}, diverse = {}, errori = [];
frasi.forEach(function (f) {
  if (/  |^ | $/.test(f)) errori.push("spazi doppi in: «" + f + "»");
  f.split(" ").forEach(function (w) { diverse[w] = true; if (!parole[w]) mancanti[w] = (mancanti[w] || 0) + 1; });
});
// le frasi devono essere sempre le stesse a parità di menu
if (JSON.stringify(frasi) !== JSON.stringify(L.frasiPerOrecchio())) errori.push("le frasi cambiano da un giro all'altro");
// ogni voce del menu, detta nel suo modo più semplice, deve tornare nella comanda con il suo nome
var perse = [];
L.VOCI.forEach(function (v) {
  if (v.soloIng) return;
  v.forme.forEach(function (f) {
    var davanti = v.cat === "piadina" ? "una piadina " : v.cat === "insalatona" ? "una insalatona " : (v.cat === "panino" && v.soloDopo) ? "un panino " : "due ";
    if (v.n === "PATATINE") davanti = "una pizza "; // «patatine» da sole sono le patate fritte: la pizza va chiamata «pizza patatine»
    var c = C.capisci(davanti + f.t, {});
    // un menù detto da solo esce come menù da completare («MENU COMPLETO» senza dire con che cosa): basta che sia un menù dello stesso tipo
    var stesso = c.righe.length && (c.righe[0].n === v.n || (v.cat === "menu" && c.righe[0].cat === "menu" && v.n.indexOf(c.righe[0].n) === 0));
    // una forma sentita male che vale solo come ingrediente («senza cotta» per «senza cotto»): si prova lì
    if (!stesso && f.sentita && v.ing) {
      var c2 = C.capisci("una capricciosa senza " + f.t, {});
      stesso = c2.righe.length === 1 && c2.righe[0].mod.join(" ").indexOf(v.agg || v.n) >= 0;
    }
    if (!stesso) perse.push("«" + davanti + f.t + "» -> " + C.riassunto(c) + " (attesa " + v.n + ")");
  });
});
console.log("Lingua " + L.VERSIONE + ": " + frasi.length + " frasi, " + Object.keys(diverse).length + " parole diverse, " + L.VOCI.length + " voci di menu.");
var k = Object.keys(mancanti);
if (k.length) errori.push("parole che l'orecchio non conosce: " + k.join(", "));
if (perse.length) errori.push("voci che il cervello non riconosce:\n  " + perse.join("\n  "));
if (errori.length) { console.log("ERRORI:\n" + errori.join("\n")); process.exit(1); }
console.log("Tutte le parole sono conosciute dall'orecchio e tutte le voci tornano in comanda.");
