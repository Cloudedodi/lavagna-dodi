/* L'ORECCHIO LEGGERO.  window.DodiLeggero
   È TinyASR, il motore che Telegram ha messo a disposizione di tutti a dicembre 2026 (licenza Apache 2.0, vedi voce/motore/LICENZE.txt), ricostruito con due aggiunte nostre: gli si suggeriscono
   tutti i nomi del menù, le quantità e le ore (voce/motore/leggero/dodi.wasm, sorgenti e modifiche in voce/motore/leggero/LEGGIMI.txt), e si dà una frase già tagliata.
   Fa il lavoro dell'orecchio grande dell'app (cassa/orecchio.js, 0c) ma gira nella pagina, in un operaio a parte: 32 MB da scaricare una volta sola invece di 640, e una frazione del lavoro.
   Prove del 29/12/2026 su 378 frasi del menù dette da 6 voci: 289 giuste contro le 286 dell'orecchio grande e le 229 del piccolo.

     DodiLeggero.accendi({ radice, frasi, peso, larghezza, sa })   scarica (o ripesca) il modello e si accende; dice com'è messo con suStato(s)
     DodiLeggero.acceso() -> sì o no        DodiLeggero.stato() -> { fase, velocita, ... }
     DodiLeggero.senti(id, campioni a 16 kHz, dimmi) -> sì se l'ha presa. Prima di scrivere chiede a dimmi() le parole che per quella frase ha sentito l'orecchio piccolo; la risposta arriva a DodiForte._detto({ id, t, p, s, d, c, sec, ms }), come quella dell'app
     DodiLeggero.spegni()
   Il suono resta in memoria, va all'operaio e lì finisce.
   Dalla versione 10 l'app «Cassa Dodi» porta lo stesso motore dentro di sé (window.DodiLeggeroApp) e usa direttamente i processori della cassa: se c'è, il lavoro va a lei. Se qualcosa non va, si torna qui da soli. */
(function (radice) {
  "use strict";
  var QUI = (function () { try { return document.currentScript.src; } catch (e) { return ""; } })();
  var S = { fase: "spento", strada: "", velocita: 0, errore: "", presi: 0, totale: 0, secondi: 0, suggerite: 0, istruzioni: "" }, W = null, suStato = null, VER = 3;

  // ---------- l'operaio: sta in un testo perché così è un file solo ----------
  function operaio() {
    var X = null, M = 0, F = 0, BORDO = 0.3, HZ = 16000, larghezza = 8;
    function metti(b) { var p = X.tinyasr_alloc(b.byteLength); new Uint8Array(X.memory.buffer, p, b.byteLength).set(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); return p; }
    function scritta(t) { return new TextEncoder().encode(t + "\0"); }
    function leggi(p) { var u = new Uint8Array(X.memory.buffer), e = p; while (u[e]) e++; return new TextDecoder().decode(u.slice(p, e)); }
    function dillo(o) { self.postMessage(o); }
    // il modello si tiene da parte nel browser (la seconda volta si apre anche senza internet) e passa a pezzetti: sulla cassa la memoria è poca, e tenerlo intero due o tre volte la riempie
    async function prendi(url) {
      var cas = null, r = null, presi = 0, ultimo = 0; try { cas = await caches.open("dodi-leggero"); r = await cas.match(url); } catch (e) {}
      if (r) return r.body;
      r = await fetch(url); if (!r.ok) throw new Error("scarico " + r.status); var tot = Number(r.headers.get("content-length")) || 0;
      var conta = r.body.pipeThrough(new TransformStream({ transform: function (c, k) { presi += c.length; if (Date.now() - ultimo > 500) { ultimo = Date.now(); dillo({ che: "scarico", presi: presi, totale: tot }); } k.enqueue(c); } }));
      if (!cas) return conta;
      try { (await cas.keys()).forEach(function (x) { if (x.url !== url) cas.delete(x); }); await cas.put(url, new Response(conta, { headers: { "content-type": "application/octet-stream" } })); r = await cas.match(url); if (r) return r.body; } catch (e) { try { await cas.delete(url); } catch (e2) {} }
      return (await fetch(url)).body;                                                       // non c'è posto per tenerlo: si scarica e basta
    }
    function forte(x) { var n = Math.floor(x.length / 320), e = new Float32Array(n), i, j, s; for (i = 0; i < n; i++) { for (s = 0, j = 0; j < 320; j++) s += x[i * 320 + j] * x[i * 320 + j]; e[i] = s / 320; } if (!n) return 0; e.sort(); for (s = 0, i = Math.floor(n * 0.7), j = n - i; i < n; i++) s += e[i]; return Math.sqrt(s / j); }
    // in due tempi: prima ascolta (il lavoro pesante), poi scrive, con in più le parole che per quella frase ha sentito l'orecchio piccolo
    function ascolta(x) {
      var f = forte(x), g = f <= 1e-6 ? 1 : Math.max(0.2, Math.min(80, 0.1 / f)), pk = 0, i, b = Math.round(BORDO * HZ), y; for (i = 0; i < x.length; i++) if (Math.abs(x[i]) > pk) pk = Math.abs(x[i]); if (pk * g > 0.95) g = 0.95 / pk;
      y = new Float32Array(x.length + 2 * b); for (i = 0; i < x.length; i++) y[b + i] = x[i] * g;
      var p = metti(y); X.dodi_frase_ascolta(F, p, y.length);  X.tinyasr_dealloc(p, y.length * 4);
    }
    function scrivi(sec, frasi) {
      if (X.dodi_frase_spinta) { var a = scritta(frasi || ""), q = metti(a); X.dodi_frase_spinta(F, q, frasi ? spinta : 0); X.tinyasr_dealloc(q, a.length); }
      var H = JSON.parse(leggi(X.dodi_frase_leggi(F, larghezza, letture))).h, o;
      function una(h) { return { lp: h.lp, p: h.p, s: h.f.map(function (z) { return Math.round(z * 40 - BORDO * 1000) / 1000; }), d: h.f.map(function () { return 0.08; }), c: h.c }; }
      o = una(H[0] || { lp: 0, p: [], f: [], c: [] }); o.t = o.p.join("").replace(/\u2581/g, " ").trim(); o.altre = H.slice(1).map(una); o.sec = sec; return o;
    }
    function senti(x) { ascolta(x); return scrivi(x.length / HZ); }
    var spinta = 1.6, letture = 1, inMano = null, coda = [];
    function prossima() { while (!inMano && coda.length) { var q = coda.shift(), t = performance.now(); ascolta(q.x); inMano = { id: q.id, sec: q.x.length / HZ, ms: performance.now() - t }; dillo({ che: "ascoltato", id: q.id }); } }
    var passo = "";
    function perche(e) { var x = String(e && e.message || e); try { var p = X && X.dodi_errore(); if (p) x += " · " + leggi(p).replace(/\s+/g, " "); } catch (e2) {} return (passo + ": " + x + (X ? " · " + Math.round(X.memory.buffer.byteLength / 1048576) + " MB" : "")).slice(0, 260); }
    self.onmessage = async function (ev) {
      var q = ev.data;
      try {
        if (q.che === "accendi") {
          larghezza = q.larghezza || 4; if (q.spinta != null) spinta = q.spinta; letture = q.letture || 1; passo = "scarico"; var t0 = performance.now(), flusso = await prendi(q.modello), er, n = q.grezzo, p, k = 0, l, c;
          passo = "motore"; dillo({ che: "accendo" }); X = (await WebAssembly.instantiate(await (await fetch(q.motore)).arrayBuffer(), { env: { now: function () { return performance.now() / 1000; } } })).instance.exports; X.dodi_ascolta_errori();
          // si spacchetta direttamente nella memoria del motore, senza tenerne altre copie
          passo = "spacchetto"; p = X.tinyasr_alloc(n); if (!p) throw new Error("non c'è memoria"); l = flusso.pipeThrough(new DecompressionStream("gzip")).getReader();
          while (!(c = await l.read()).done) { if (k + c.value.length > n) throw new Error("modello rovinato"); new Uint8Array(X.memory.buffer, p + k, c.value.length).set(c.value); k += c.value.length; }
          if (k !== n) throw new Error("modello a metà: " + k); passo = "apro"; er = X.tinyasr_alloc(512); M = X.dodi_carica(p, n, er, 512); if (!M) throw new Error(leggi(er)); X.tinyasr_dealloc(p, n);
          passo = "suggerisco"; F = X.dodi_frase_new(M, metti(scritta("it"))); if (!F) throw new Error("manca l'italiano"); var su = scritta(q.frasi || ""), ps = metti(su), quante = X.dodi_frase_suggerisci(F, ps, q.peso == null ? 1.6 : q.peso); X.tinyasr_dealloc(ps, su.length);
          // quanto è svelto qui: quattro secondi di fruscio, tre volte (la prima scalda)
          passo = "provo"; var x = new Float32Array(4 * HZ), v = 9, r, t; for (k = 0; k < x.length; k++) x[k] = (Math.random() - 0.5) * 0.1 * (1 + Math.sin(k / 900)); for (r = 0; r < 3; r++) { t = performance.now(); senti(x); v = Math.min(v, (performance.now() - t) / 4000); }
          passo = "sento"; dillo({ che: "acceso", velocita: Math.round(v * 1000) / 1000, suggerite: quante, secondi: Math.round((performance.now() - t0) / 100) / 10, memoria: Math.round(X.memory.buffer.byteLength / 1048576) }); return;
        }
        if (q.che === "senti") { coda.push(q); prossima(); }
        if (q.che === "scrivi" && inMano && inMano.id === q.id) { var t1 = performance.now(), chi = inMano, o = scrivi(chi.sec, q.frasi); inMano = null; o.che = "detto"; o.id = chi.id; o.ms = Math.round(chi.ms + performance.now() - t1); dillo(o); prossima(); }
      } catch (e) { var pq = perche(e), una = q.che === "senti" || q.che === "scrivi"; if (una) { inMano = null; dillo({ che: "detto", id: q.id, errore: pq }); } if (!una || /unreachable|memory|bounds/i.test(pq)) dillo({ che: "rotto", errore: pq }); }
    };
  }

  // ---------- la strada dell'app: un operaio travestito, così tutto il resto è uguale ----------
  function inTesto(x) { var n = x.length, b = new Uint8Array(2 * n), t = "", i, v; for (i = 0; i < n; i++) { v = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32768))); b[2 * i] = v & 255; b[2 * i + 1] = (v >> 8) & 255; } for (i = 0; i < b.length; i += 8192) t += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return root.btoa(t); }
  function dallApp(q) {
    function una(h) { return { lp: h.lp, p: h.p, s: h.f.map(function (z) { return Math.round(z * 40 - 300) / 1000; }), d: h.f.map(function () { return 0.08; }), c: h.c }; }
    var o = una(q.h[0] || { lp: 0, p: [], f: [], c: [] }); o.t = o.p.join("").replace(/\u2581/g, " ").trim(); o.altre = q.h.slice(1).map(una); o.sec = q.sec; o.ms = q.ms; o.id = q.id; o.che = "detto"; return o;
  }
  function operaioApp(A) {
    var vivo = true, cane = setTimeout(function () { arriva({ che: "rotto", errore: "l'app non risponde" }); }, 120000), io = {
      onmessage: null,
      postMessage: function (q) {
        var ok = false; try {
          if (q.che === "accendi") ok = A.accendi(q.frasi || "", q.peso == null ? 1.6 : q.peso, q.spinta == null ? 1.6 : q.spinta, q.larghezza || 4, q.letture || 1);
          else if (q.che === "senti") ok = A.senti(q.id, inTesto(q.x)); else if (q.che === "scrivi") ok = A.scrivi(q.id, q.frasi || "");
        } catch (e) {}
        if (!ok) setTimeout(function () { arriva(q.che === "accendi" ? { che: "rotto", errore: "l'app dice di no" } : { che: "detto", id: q.id, errore: "l'app dice di no" }); }, 0);
      },
      terminate: function () { vivo = false; clearTimeout(cane); DodiLeggero._app = null; try { A.spegni(); } catch (e) {} }
    };
    function arriva(q) { if (vivo && io.onmessage) io.onmessage({ data: q }); }
    DodiLeggero._app = function (q) {
      if (q.che === "stato") { if (!/^(accendo|provo|acceso|rotto)$/.test(q.fase)) return; if (q.fase === "acceso") clearTimeout(cane); q.che = q.fase; }
      arriva(q.che === "detto" && q.h ? dallApp(q) : q);
    };
    return io;
  }

  // «relaxed simd»: le istruzioni che fanno i conti a quattro a quattro ancora più in fretta (Chrome dal 2023)
  var PROVA = [0, 97, 115, 109, 1, 0, 0, 0, 1, 8, 1, 96, 3, 123, 123, 123, 1, 123, 3, 2, 1, 0, 10, 13, 1, 11, 0, 32, 0, 32, 1, 32, 2, 253, 147, 2, 11];
  function sveltoDavvero() { try { return WebAssembly.validate(new Uint8Array(PROVA)); } catch (e) { return false; } }
  function cambia(o) { for (var k in o) if (k !== "che") S[k] = o[k]; if (suStato) try { suStato(S); } catch (e) {} }
  function indirizzo(base, rel) { try { return new URL(rel, base || QUI.replace(/voce\/prova\/[^\/]*$/, "") || root.location.href).href; } catch (e) { return rel; } }
  var root = radice;
  var GREZZO = 36923569, ultima = null, riprove = 0;
  function accendi(o) {
    o = o || {}; if (W) return; ultima = o; suStato = o.suStato || null; var A = root.DodiLeggeroApp, app = false; try { app = !o.soloPagina && !!(A && A.pronto && A.pronto()); } catch (e) {} S.strada = app ? "app" : "pagina"; var r = !o.normali && sveltoDavvero(), b = o.radice ? new URL(o.radice, root.location.href).href : "";
    try {
      W = app ? operaioApp(A) : new Worker(URL.createObjectURL(new Blob(["(" + operaio.toString() + ")()"], { type: "text/javascript" })));
      W.onmessage = function (ev) {
        var q = ev.data; if (q.che === "detto") { delete dette[q.id]; if (root.DodiForte) root.DodiForte._detto(q); return; }
        if (q.che === "ascoltato") { var f = "", d = dette[q.id]; delete dette[q.id]; try { f = d ? d().join("\n") : ""; } catch (e) {} W.postMessage({ che: "scrivi", id: q.id, frasi: f }); return; }
        cambia({ fase: q.che, velocita: q.velocita || S.velocita, errore: q.errore || S.errore, presi: q.presi || S.presi, totale: q.totale || S.totale, secondi: q.secondi || S.secondi, suggerite: q.suggerite || S.suggerite, memoria: q.memoria || S.memoria, fili: q.fili || S.fili, provati: q.provati || S.provati }); if (q.che === "rotto") caduto();
      };
      W.onerror = function (e) { cambia({ fase: "rotto", errore: String(e && e.message || "operaio").slice(0, 200) }); caduto(); };
      cambia({ fase: app ? "accendo" : "scarico", istruzioni: app ? "app" : r ? "svelte" : "normali" });
      W.postMessage({ che: "accendi", motore: indirizzo(b, "voce/motore/leggero/" + (r ? "dodi-r.wasm" : "dodi.wasm") + "?v=" + VER), modello: indirizzo(b, "voce/motore/leggero/it.tzf.gz?v=1"), grezzo: GREZZO, frasi: o.frasi, peso: o.peso, spinta: o.spinta, letture: o.letture, larghezza: o.larghezza });
    } catch (e) { cambia({ fase: "rotto", errore: String(e && e.message || e).slice(0, 200) }); W = null; }
  }
  // Si è rotto: si riprova da capo fra un po', la prima volta con le istruzioni normali. Dopo tre volte si lascia perdere: c'è sempre quello dell'app, o il piccolo
  // Se era quello dell'app, si passa subito a quello della pagina
  function caduto() { var app = S.strada === "app"; spegni("rotto"); if (!app) riprove++; S.riprove = riprove; if (app) S.appRotta = S.errore; if ((app || riprove <= 3) && ultima) { var o = {}; for (var k in ultima) o[k] = ultima[k]; if (app) o.soloPagina = true; else if (riprove === 1) o.normali = true; setTimeout(function () { if (!W) accendi(o); }, app ? 500 : 4000 * riprove); } }
  function spegni(come) { if (W) try { W.terminate(); } catch (e) {} W = null; if (S.fase !== "rotto") cambia({ fase: come || "spento" }); if (come !== "rotto") ultima = null; }
  var dette = {};
  function senti(id, x, dimmi) { if (!W || S.fase !== "acceso") return false; if (dimmi) dette[id] = dimmi; var y = new Float32Array(x); W.postMessage({ che: "senti", id: id, x: y }, [y.buffer]); return true; }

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
