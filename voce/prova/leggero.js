/* L'ORECCHIO LEGGERO.  window.DodiLeggero
   È TinyASR, il motore che Telegram ha messo a disposizione di tutti a dicembre 2026 (licenza Apache 2.0, vedi voce/motore/LICENZE.txt), ricostruito con due aggiunte nostre: gli si suggeriscono
   tutti i nomi del menù, le quantità e le ore (voce/motore/leggero/dodi.wasm, sorgenti e modifiche in voce/motore/leggero/LEGGIMI.txt), e si dà una frase già tagliata.
   Fa il lavoro dell'orecchio grande dell'app (cassa/orecchio.js, 0c) ma gira nella pagina, in un operaio a parte: 32 MB da scaricare una volta sola invece di 640, e una frazione del lavoro.
   Prove del 29/12/2026 su 378 frasi del menù dette da 6 voci: 289 giuste contro le 286 dell'orecchio grande e le 229 del piccolo.

     DodiLeggero.accendi({ radice, frasi, peso, larghezza, sa })   scarica (o ripesca) il modello e si accende; dice com'è messo con suStato(s)
     DodiLeggero.acceso() -> sì o no        DodiLeggero.stato() -> { fase, velocita, ... }
     DodiLeggero.senti(id, campioni a 16 kHz) -> sì se l'ha presa; la risposta arriva a DodiForte._detto({ id, t, p, s, d, c, sec, ms }), come quella dell'app
     DodiLeggero.spegni()
   Il suono resta in memoria, va all'operaio e lì finisce. */
(function (radice) {
  "use strict";
  var QUI = (function () { try { return document.currentScript.src; } catch (e) { return ""; } })();
  var S = { fase: "spento", velocita: 0, errore: "", presi: 0, totale: 0, secondi: 0, suggerite: 0, istruzioni: "" }, W = null, suStato = null, VER = 1;

  // ---------- l'operaio: sta in un testo perché così è un file solo ----------
  function operaio() {
    var X = null, M = 0, F = 0, BORDO = 0.3, HZ = 16000, larghezza = 8;
    function metti(b) { var p = X.tinyasr_alloc(b.byteLength); new Uint8Array(X.memory.buffer, p, b.byteLength).set(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); return p; }
    function scritta(t) { return new TextEncoder().encode(t + "\0"); }
    function leggi(p) { var u = new Uint8Array(X.memory.buffer), e = p; while (u[e]) e++; return new TextDecoder().decode(u.slice(p, e)); }
    function dillo(o) { self.postMessage(o); }
    // il modello si tiene da parte nel browser: la seconda volta si apre anche senza internet
    async function prendi(url) {
      var cas = null, r = null; try { cas = await caches.open("dodi-leggero"); r = await cas.match(url); } catch (e) {}
      if (r) return new Uint8Array(await r.arrayBuffer());
      r = await fetch(url); if (!r.ok) throw new Error("scarico " + r.status);
      var tot = Number(r.headers.get("content-length")) || 0, pezzi = [], n = 0, ultimo = 0, l = r.body.getReader(), q;
      while (!(q = await l.read()).done) { pezzi.push(q.value); n += q.value.length; if (Date.now() - ultimo > 500) { ultimo = Date.now(); dillo({ che: "scarico", presi: n, totale: tot }); } }
      var u = new Uint8Array(n), k = 0; pezzi.forEach(function (p) { u.set(p, k); k += p.length; });
      try { if (cas) { (await cas.keys()).forEach(function (x) { if (x.url !== url) cas.delete(x); }); await cas.put(url, new Response(u, { headers: { "content-type": "application/octet-stream" } })); } } catch (e) {}
      return u;
    }
    function forte(x) { var n = Math.floor(x.length / 320), e = new Float32Array(n), i, j, s; for (i = 0; i < n; i++) { for (s = 0, j = 0; j < 320; j++) s += x[i * 320 + j] * x[i * 320 + j]; e[i] = s / 320; } if (!n) return 0; e.sort(); for (s = 0, i = Math.floor(n * 0.7), j = n - i; i < n; i++) s += e[i]; return Math.sqrt(s / j); }
    function senti(x) {
      var f = forte(x), g = f <= 1e-6 ? 1 : Math.max(0.2, Math.min(80, 0.1 / f)), pk = 0, i, b = Math.round(BORDO * HZ), y; for (i = 0; i < x.length; i++) if (Math.abs(x[i]) > pk) pk = Math.abs(x[i]); if (pk * g > 0.95) g = 0.95 / pk;
      y = new Float32Array(x.length + 2 * b); for (i = 0; i < x.length; i++) y[b + i] = x[i] * g;
      var p = metti(y); X.dodi_frase_ascolta(F, p, y.length); X.tinyasr_dealloc(p, y.length * 4);
      var h = JSON.parse(leggi(X.dodi_frase_leggi(F, larghezza, 1))).h[0] || { p: [], f: [], c: [] };
      return { t: h.p.join("").replace(/\u2581/g, " ").trim(), p: h.p, s: h.f.map(function (z) { return Math.round(z * 40 - BORDO * 1000) / 1000; }), d: h.f.map(function () { return 0.08; }), c: h.c, sec: x.length / HZ };
    }
    self.onmessage = async function (ev) {
      var q = ev.data;
      try {
        if (q.che === "accendi") {
          larghezza = q.larghezza || 8; var t0 = performance.now(), a = await prendi(q.modello), w = await (await fetch(q.motore)).arrayBuffer(), er, n = 0, p, k, l, c;
          dillo({ che: "accendo" }); X = (await WebAssembly.instantiate(w, { env: { now: function () { return performance.now() / 1000; } } })).instance.exports;
          // la grandezza vera sta scritta in fondo al file compresso: si spacchetta direttamente nella memoria del motore, senza tenerne due copie
          n = new DataView(a.buffer, a.byteOffset + a.length - 4).getUint32(0, true); p = X.tinyasr_alloc(n); k = 0; l = new Blob([a]).stream().pipeThrough(new DecompressionStream("gzip")).getReader(); a = null;
          while (!(c = await l.read()).done) { if (k + c.value.length > n) throw new Error("modello rovinato"); new Uint8Array(X.memory.buffer, p + k, c.value.length).set(c.value); k += c.value.length; }
          if (k !== n) throw new Error("modello a metà"); er = X.tinyasr_alloc(512); M = X.dodi_carica(p, n, er, 512); if (!M) throw new Error(leggi(er)); X.tinyasr_dealloc(p, n);
          F = X.dodi_frase_new(M, metti(scritta("it"))); if (!F) throw new Error("manca l'italiano"); var su = metti(scritta(q.frasi || "")), quante = X.dodi_frase_suggerisci(F, su, q.peso == null ? 1.6 : q.peso);
          // quanto è svelto qui: quattro secondi di fruscio, due volte (la prima scalda)
          var x = new Float32Array(4 * HZ), v = 9, r, t; for (k = 0; k < x.length; k++) x[k] = (Math.random() - 0.5) * 0.1 * (1 + Math.sin(k / 900)); for (r = 0; r < 3; r++) { t = performance.now(); senti(x); v = Math.min(v, (performance.now() - t) / 4000); }
          dillo({ che: "acceso", velocita: Math.round(v * 1000) / 1000, suggerite: quante, secondi: Math.round((performance.now() - t0) / 100) / 10, memoria: Math.round(X.memory.buffer.byteLength / 1048576) }); return;
        }
        if (q.che === "senti") { var t1 = performance.now(), o = senti(q.x); o.che = "detto"; o.id = q.id; o.ms = Math.round(performance.now() - t1); dillo(o); }
      } catch (e) { dillo({ che: q.che === "senti" ? "detto" : "rotto", id: q.id, errore: String(e && e.message || e).slice(0, 200) }); if (q.che === "senti" && /unreachable|memory|bounds/i.test(String(e))) dillo({ che: "rotto", errore: String(e).slice(0, 200) }); }
    };
  }

  // «relaxed simd»: le istruzioni che fanno i conti a quattro a quattro ancora più in fretta (Chrome dal 2023)
  var PROVA = [0, 97, 115, 109, 1, 0, 0, 0, 1, 8, 1, 96, 3, 123, 123, 123, 1, 123, 3, 2, 1, 0, 10, 13, 1, 11, 0, 32, 0, 32, 1, 32, 2, 253, 147, 2, 11];
  function sveltoDavvero() { try { return WebAssembly.validate(new Uint8Array(PROVA)); } catch (e) { return false; } }
  function cambia(o) { for (var k in o) if (k !== "che") S[k] = o[k]; if (suStato) try { suStato(S); } catch (e) {} }
  function indirizzo(base, rel) { try { return new URL(rel, base || QUI.replace(/voce\/prova\/[^\/]*$/, "") || root.location.href).href; } catch (e) { return rel; } }
  var root = radice;
  function accendi(o) {
    o = o || {}; if (W) return; suStato = o.suStato || null; var r = sveltoDavvero(), b = o.radice ? new URL(o.radice, root.location.href).href : "";
    try {
      W = new Worker(URL.createObjectURL(new Blob(["(" + operaio.toString() + ")()"], { type: "text/javascript" })));
      W.onmessage = function (ev) {
        var q = ev.data; if (q.che === "detto") { if (root.DodiForte) root.DodiForte._detto(q); return; }
        cambia({ fase: q.che, velocita: q.velocita || S.velocita, errore: q.errore || "", presi: q.presi || S.presi, totale: q.totale || S.totale, secondi: q.secondi || S.secondi, suggerite: q.suggerite || S.suggerite, memoria: q.memoria || S.memoria }); if (q.che === "rotto") spegni("rotto");
      };
      W.onerror = function (e) { cambia({ fase: "rotto", errore: String(e && e.message || "operaio").slice(0, 200) }); spegni("rotto"); };
      cambia({ fase: "scarico", istruzioni: r ? "svelte" : "normali" });
      W.postMessage({ che: "accendi", motore: indirizzo(b, "voce/motore/leggero/" + (r ? "dodi-r.wasm" : "dodi.wasm") + "?v=" + VER), modello: indirizzo(b, "voce/motore/leggero/it.tzf.gz?v=" + VER), frasi: o.frasi, peso: o.peso, larghezza: o.larghezza });
    } catch (e) { cambia({ fase: "rotto", errore: String(e && e.message || e).slice(0, 200) }); W = null; }
  }
  function spegni(come) { if (W) try { W.terminate(); } catch (e) {} W = null; if (S.fase !== "rotto") cambia({ fase: come || "spento" }); }
  function senti(id, x) { if (!W || S.fase !== "acceso") return false; var y = new Float32Array(x); W.postMessage({ che: "senti", id: id, x: y }, [y.buffer]); return true; }

  // ---------- cosa suggerirgli ----------
  // I nomi del menù da soli e con la quantità davanti («due margherite»), «con» e «senza» gli ingredienti, le ore. L'elenco nasce da lingua.js, così resta quello del menù di oggi.
  function suggerimenti(L) {
    var o = {}, u = []; function m(t) { t = t.replace(/ +/g, " ").trim(); if (!o[t]) { o[t] = 1; u.push(t); } }
    L.VOCI.forEach(function (v) {
      var ing = /ingr/.test(v.cat), plu = v.forme.some(function (x) { return x.plurale; }), piadina = v.cat === "piadina", vocale;
      v.forme.forEach(function (f) {
        var t = f.t; if (t.length < 3) return; vocale = /^[aeiouh]/.test(t); m(t);
        if (piadina) { m("piadina " + t); m("una piadina " + t); return; }
        if (!ing) { if (!f.plurale) (vocale ? ["un'", "una ", "un "] : ["una ", "un "]).forEach(function (a) { m(a + t); }); if (f.plurale || !plu) ["due", "tre", "quattro", "cinque", "sei"].forEach(function (a) { m(a + " " + t); }); }
        if (v.cat === "fritto") ["una porzione di ", "degli ", "delle ", "dei ", "con le ", "con gli "].forEach(function (a) { m(a + t); });
        if (ing || /pizz/.test(v.cat)) ["con ", "senza ", "aggiunta di ", "metà "].forEach(function (a) { m(a + t); });
        if (/pizz/.test(v.cat) && !f.plurale) { m("tutto " + t); m("uno " + t); }
      });
    });
    ("mezzo metro, mezzi metri, un mezzo metro, due mezzi metri, tre mezzi metri, solo panino, solo il panino, con patatine, con le patatine, menu con patatine, in menu con patatine, in menu, con menu o solo panino, menu con patatine o solo panino, o solo panino, una piadina, due piadine, " +
      "dodi, pizzeria dodi, pizzeria dodi buonasera, dodi buonasera, buonasera, da asporto, a nome, a che nome, mi dici il nome, per che ora, a che ora, un quarto d'ora, mezz'ora, vorrei ordinare, volevo ordinare, posso ordinare, dimmi pure, basta così, da bere, qualcosa da bere, " +
      "senza cipolla, senza glutine, ben cotta, poco cotta, tirata, tagliata, tagliate, già tagliata, già tagliate, alta, a parte, patatine a parte, da un litro, una coca da un litro, acqua frizzante, acqua naturale, una pizza, due pizze, tre pizze, quattro pizze, cinque pizze, una porzione, " +
      "un altro, un'altra, l'altro metà, aggiunta di, siamo pieni, va bene, a dopo ciao").split(", ").forEach(m);
    ["sette", "otto", "nove", "dieci"].forEach(function (h) { ["", "per le ", "alle ", "verso le "].forEach(function (a) { ["", " e un quarto", " e mezza", " meno un quarto", " e dieci", " e venti", " meno dieci", " e cinque", " meno cinque", " e tre quarti", " e trenta", " e quindici", " e quarantacinque", " meno venti", " e venticinque"].forEach(function (z) { if (a || z) m(a + h + z); }); }); });
    return u;
  }
  var DodiLeggero = { accendi: accendi, spegni: spegni, senti: senti, acceso: function () { return !!W && S.fase === "acceso"; }, stato: function () { return S; }, suggerimenti: suggerimenti, VERSIONE: VER };
  if (radice) radice.DodiLeggero = DodiLeggero; if (typeof module !== "undefined" && module.exports) module.exports = DodiLeggero;
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : this);
