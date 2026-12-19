// Prova di stress: prende le frasi delle prove (con la comanda attesa) e le sporca come succede al telefono:
// saluti davanti, ringraziamenti in fondo, esitazioni prima di una quantità, pause in più o in meno, la cassiera che dice «sì».
// La comanda dovrebbe restare la stessa: non è una prova da passare, è uno strumento per trovare i punti deboli
// (alcune frasi cambiano apposta: una pausa o un «sì» in più a volte cambia davvero il senso). Uso: node voce/prova/prove/storpia.js [-v] [seme]
const fs = require("fs"), path = require("path");
const C = require("../cervello.js");
let src = fs.readFileSync(path.join(__dirname, "cervello.test.js"), "utf8");
src = src.slice(src.indexOf("var CASI = ["), src.indexOf("var giuste = 0"));
const CASI = new Function(src + "; return CASI;")();
const ADESSO = new Date(2026, 11, 19, 19, 3);
let seme = Number(process.argv.find(a => /^\d+$/.test(a)) || 7);
function caso() { seme = (seme * 1103515245 + 12345) & 0x7fffffff; return seme / 0x7fffffff; }
function scegli(a) { return a[Math.floor(caso() * a.length)]; }
const QTA = new Set("un uno una due tre quattro cinque sei sette otto nove dieci".split(" "));
const LEGA = new Set("senza con col e ed ma di del della dei delle al alla il la lo le i gli l' piu extra doppia doppio poca poco tanta tanto solo no niente non anzi invece posto metti togli cui quali per alle verso tra fra nome altra altro altre altri ancora anche poi mezzo metro terzo quarto meta".split(" "));
const MODI = {
  saluto: t => scegli(["buonasera", "salve volevo ordinare", "pronto buonasera", "ciao senti mi fai", "buonasera vorrei ordinare", "sì buonasera allora"]) + " " + t,
  grazie: t => t + " " + scegli(["grazie", "grazie mille", "basta così grazie", "ok perfetto grazie", "va bene grazie arrivederci", "a posto così"]),
  esita: t => { // un'esitazione prima di una quantità che apre una riga nuova
    const w = t.split(" "), posti = [];
    for (let k = 1; k < w.length; k++) if (QTA.has(w[k]) && !LEGA.has(w[k - 1]) && !QTA.has(w[k - 1]) && w[k - 1] !== "|") posti.push(k);
    if (!posti.length) return null;
    const k = scegli(posti);
    return w.slice(0, k).concat(scegli(["ehm", "eh", "allora", "dunque", "aspetta", "insomma", "diciamo"]).split(" "), w.slice(k)).join(" ");
  },
  pausaInPiu: t => { // una pausa prima di una quantità che apre una riga nuova
    const w = t.split(" "), posti = [];
    for (let k = 1; k < w.length; k++) if (QTA.has(w[k]) && !LEGA.has(w[k - 1]) && !QTA.has(w[k - 1]) && w[k - 1] !== "|") posti.push(k);
    if (!posti.length) return null;
    const k = scegli(posti);
    return w.slice(0, k).concat(["|"], w.slice(k)).join(" ");
  },
  pausaInMeno: t => { const w = t.split(" "), posti = w.map((x, k) => x === "|" ? k : -1).filter(k => k >= 0); if (!posti.length) return null; const k = scegli(posti); return w.slice(0, k).concat(w.slice(k + 1)).join(" "); },
  cassiera: t => { const w = t.split(" "), posti = w.map((x, k) => x === "|" ? k : -1).filter(k => k >= 0); if (!posti.length) return null; const k = scegli(posti); return w.slice(0, k).concat(["|", scegli(["sì", "ok", "va bene", "dimmi", "sì poi"]), "|"], w.slice(k + 1)).join(" "); },
};
const verboso = process.argv.includes("-v");
const esiti = {};
for (const nome of Object.keys(MODI)) {
  let tot = 0, ok = 0; const male = [];
  for (const c of CASI) {
    // la frase com'è deve già tornare (lo controllano le prove normali)
    for (let giro = 0; giro < 2; giro++) {
      const t = MODI[nome](c[0]);
      if (!t || t === c[0]) continue;
      tot++;
      let r;
      try { r = C.riassunto(C.capisci(t, { adesso: ADESSO })); } catch (e) { r = "ROTTO: " + e.message; }
      if (r === c[1]) ok++; else male.push({ da: c[0], t, atteso: c[1], uscito: r });
    }
  }
  esiti[nome] = { tot, ok, male };
  console.log(nome + ": " + ok + " su " + tot + " restano uguali");
  if (verboso) male.slice(0, 400).forEach(m => console.log("   DETTO:  " + m.t + "\n   ATTESO: " + m.atteso + "\n   USCITO: " + m.uscito));
}
