/* Cassa Dodi — l'orecchio che resta acceso tutta la sera (window.DodiOrecchio).

   Il microfono è sempre aperto, ma scrive solo dentro un ordine. L'ordine si apre con la frase della ragazza («Dodi, buonasera»,
   «dimmi pure»…) e si chiude con il saluto o dopo un silenzio. Il tasto resta di riserva.
   LA VOCE NON SI REGISTRA: l'audio sta in memoria una decina di secondi, il tempo di capirlo, e poi si butta. Non si salva e non parte.

   Usa quello che c'è già in voce/ senza cambiarlo: motore/vosk.js e il modello, microfono.js (il modo giusto di aprire il microfono),
   prova/lingua.js e prova/cervello.js. La parte che divide l'ascolto in pezzi e li dà a uno o più orecchi viene da
   voce/prova/index.html versione 8: i numeri P_… sono quelli provati lì (LEGGIMI.md, «Tre orecchi insieme»).

   Come si usa (il contratto è al punto 4 di dev/REGOLE.txt):
     DodiOrecchio.accendi(opzioni) -> Promise      spegni()      inizia("tasto")      finisci()
     quando("inizio", fn)  { id, fonte: "telefono"|"banco"|"tasto", sicurezza: 0..1, riaperto, frase }
     quando("parole", fn)  { id, testo, definitivo, fonte, sicurezza, nomiIncerti, ripetuto }   testo = tutto l'ordine fin qui, | nelle pause; ripetuto = la ragazza l'ha già ridetto
                           (può arrivare anche dopo «fine», se si scopre che una parola era dell'altro ordine)
     quando("fine", fn)    { id, motivo: "saluto"|"silenzio"|"tasto", perche, fonte, sicurezza }
     quando("stato", fn)   { ok, messaggio, ritardo, sente, pronto, buco: perché non sente, fa: da quanti millisecondi }
   Se arriva un «inizio» con un id già visto e riaperto: true, è lo stesso ordine che riprende.
   Solo con opzioni.diario: quando("episodio", fn), quando("domanda", fn), quando("battito", fn).
   Con opzioni.episodi (la schermata della cassa, dall'orecchio 10): solo quando("episodio", fn), una volta per ordine, quando non può più riprendere. È lo stesso
   rapporto del diario (che cosa ha capito da sola, coi nomi e i numeri coperti); il resto del diario resta spento e gli ordini nascono e finiscono come prima.
   Tutti i tempi delle decisioni si contano sull'audio, non sull'orologio: così una prova accelerata si comporta come una serata vera. */
(function (root) {
  "use strict";
  var QUI_DOVE = (function () { try { return root.document && root.document.currentScript ? root.document.currentScript.src : ""; } catch (e) { return ""; } })();
  // =====================================================================================================================
  // 0. I DUE LATI DEL MICROFONO (chiesto da Dorjan il 28/12: una ragazza al telefono e una al banco ordinano insieme, e finiva tutto in un ordine solo)
  // Un microfono stereo in mezzo sente da una parte il telefono e dall'altra il banco. Le due voci arrivano su tutti e due i lati, ma una più forte
  // dell'altra: si guarda ogni fettina di suono (32 millesimi di secondo) nota per nota, e ogni nota va al lato dove è più forte.
  // Escono due voci separate, anche quando parlano insieme. Se i due lati sono uguali (manopola non su «stereo») resta un ascolto solo.
  // =====================================================================================================================
  var LN = 512, LH = 256;
  function creaLati(su) {
    var cos = new Float32Array(LN / 2), sen = new Float32Array(LN / 2), rov = new Uint16Array(LN), fin = new Float32Array(LN), i, j;
    for (i = 0; i < LN / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / LN); sen[i] = -Math.sin(2 * Math.PI * i / LN); }
    for (i = 0; i < LN; i++) { var r = 0; for (j = 0; j < 9; j++) if (i & (1 << j)) r |= 1 << (8 - j); rov[i] = r; fin[i] = Math.sqrt(0.5 - 0.5 * Math.cos(2 * Math.PI * i / LN)); }
    function fft(re, im, indietro) {
      var a, b, q, len, passo, t;
      for (a = 0; a < LN; a++) { b = rov[a]; if (b > a) { t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } }
      for (len = 2; len <= LN; len <<= 1) {
        passo = LN / len;
        for (a = 0; a < LN; a += len) for (q = 0; q < len / 2; q++) {
          var c = cos[q * passo], s = indietro ? -sen[q * passo] : sen[q * passo], p = a + q, z = p + len / 2, xr = re[z] * c - im[z] * s, xi = re[z] * s + im[z] * c;
          re[z] = re[p] - xr; im[z] = im[p] - xi; re[p] += xr; im[p] += xi;
        }
      }
    }
    var K = LN / 2 + 1, codaS = new Float32Array(LN), codaD = new Float32Array(LN), n = 0, usS = new Float32Array(LN), usD = new Float32Array(LN), re = new Float32Array(LN), im = new Float32Array(LN),
      pS = new Float32Array(K), pD = new Float32Array(K), lS = new Float32Array(K), lD = new Float32Array(K), vere = null, diff = [], uguali = 0, diversi = 0, eS = 0, eD = 0;
    var ESP = 1.6, FONDO = Math.pow(10, -24 / 20);
    // 16 bande fra 250 e 5.000 Hz: servono a sapere se nello stesso istante il suono viene da due parti (due persone insieme) o da una sola
    var QB = 16, BN = [], fondoB = new Float32Array(QB).fill(1); for (i = 0; i <= QB; i++) BN.push(Math.max(8 + i, Math.round(250 * Math.pow(20, i / QB) * LN / 16000)));
    function daDuePartiInsieme() {
      var k, h, a, b, m, vive = 0, qS = 0, qD = 0, n;
      for (k = 0; k < QB; k++) {
        for (a = b = 0, h = BN[k]; h < BN[k + 1]; h++) { a += lS[h]; b += lD[h]; } n = BN[k + 1] - BN[k]; m = Math.max(a, b) / n;
        fondoB[k] = m < fondoB[k] ? 0.6 * fondoB[k] + 0.4 * m : fondoB[k] * 1.002; if (m < 16 * fondoB[k]) continue;
        vive++; if (a > 1.6 * b) qS++; else if (b > 1.6 * a) qD++;
      }
      return vive < 5 ? 0 : qS >= 0.25 * vive && qD >= 0.25 * vive ? 2 : 1;
    }
    // un giro ogni 16 millesimi di secondo: entra mezza finestra nuova, esce mezza finestra pronta
    function giro() {
      var k, h, sS = 0, sD = 0, outS = new Float32Array(LH), outD = new Float32Array(LH);
      for (k = LN - LH; k < LN; k++) { sS += codaS[k] * codaS[k]; sD += codaD[k] * codaD[k]; }
      eS = 0.9 * eS + 0.1 * sS / LH; eD = 0.9 * eD + 0.1 * sD / LH;
      if (sS + sD > 2 * LH * 1e-5) {      // sopra i -50 dB: qui si vede se i lati sono davvero due
        var d = 10 * Math.log((sS + 1e-9) / (sD + 1e-9)) / Math.LN10; if (Math.abs(d) > 0.4) diversi++; else uguali++;
        diff.push(d); if (diff.length > 600) diff.splice(0, 200);
        if (diversi + uguali >= 120) { vere = diversi > 0.3 * (diversi + uguali); diversi *= 0.5; uguali *= 0.5; }
      }
      for (k = 0; k < LN; k++) { re[k] = codaS[k] * fin[k]; im[k] = codaD[k] * fin[k]; }
      fft(re, im, false);
      // due segnali veri in una trasformata sola: si separano, si misura quanto è forte ogni nota di qua e di là
      for (k = 0; k < K; k++) {
        h = k ? LN - k : 0; var ar = (re[k] + re[h]) / 2, ai = (im[k] - im[h]) / 2, br = (im[k] + im[h]) / 2, bi = (re[h] - re[k]) / 2;
        pS[k] = 0.5 * pS[k] + 0.5 * (ar * ar + ai * ai); pD[k] = 0.5 * pD[k] + 0.5 * (br * br + bi * bi);
      }
      for (k = 0; k < K; k++) { var a0 = pS[k ? k - 1 : 0], a2 = pS[k < K - 1 ? k + 1 : k], b0 = pD[k ? k - 1 : 0], b2 = pD[k < K - 1 ? k + 1 : k]; lS[k] = a0 + 2 * pS[k] + a2 + 1e-10; lD[k] = b0 + 2 * pD[k] + b2 + 1e-10; }
      for (k = 0; k < K; k++) {
        h = k ? LN - k : 0; var q = Math.pow(lD[k] / lS[k], ESP), mS = Math.max(FONDO, 1 / (1 + q)), mD = Math.max(FONDO, q / (1 + q));
        ar = (re[k] + re[h]) / 2 * mS; ai = (im[k] - im[h]) / 2 * mS; br = (im[k] + im[h]) / 2 * mD; bi = (re[h] - re[k]) / 2 * mD;
        re[k] = ar - bi; im[k] = ai + br; if (h !== k && k) { re[h] = ar + bi; im[h] = br - ai; }
      }
      fft(re, im, true);
      for (k = 0; k < LN; k++) { usS[k] += re[k] * fin[k] / LN; usD[k] += im[k] * fin[k] / LN; }
      for (k = 0; k < LH; k++) { outS[k] = usS[k]; outD[k] = usD[k]; }
      usS.copyWithin(0, LH); usD.copyWithin(0, LH); usS.fill(0, LN - LH); usD.fill(0, LN - LH);
      codaS.copyWithin(0, LH); codaD.copyWithin(0, LH);
      su(outS, outD, daDuePartiInsieme(), sS, sD);
    }
    return {
      dai: function (S, D) { for (var k = 0; k < S.length; k++) { codaS[LN - LH + n] = S[k]; codaD[LN - LH + n] = D[k]; if (++n === LH) { n = 0; giro(); } } },
      // null finché non lo sa; true se i due lati sono davvero due; false se sono uguali
      diversi: function () { return vere; },
      piuForte: function () { return eS >= eD ? "sinistra" : "destra"; },
      misura: function () { var q = diff.slice().sort(function (x, y) { return x - y; }), p = function (f) { return q.length ? Math.round(q[Math.min(q.length - 1, Math.floor(f * q.length))] * 10) / 10 : null; }; return { diversi: vere, quanti: q.length, p10: p(0.1), p50: p(0.5), p90: p(0.9) }; }
    };
  }

  // ---------- IL VOLUME SI SISTEMA DA SOLO ----------
  // La manopola del volume del microfono si gira anche solo sfiorandola: il 29/12/2026 alle 10:16 è finita a zero e la voce è passata da -45 a -66 dB. Con la cappa
  // accesa, a -57 dB, gli ordini giusti scendono da 37 a 26 su 41. Le parole sentite bene dicono quanto è forte la voce com'esce dal microfono: il suono si alza finché
  // la voce non arriva a -34 dB, dove l'orecchio lavora meglio. Vale per tutti e due i lati, si ricorda da un'accensione all'altra, non abbassa mai.
  // =====================================================================================================================
  // 0c. L'ORECCHIO GRANDE (solo dentro l'app «Cassa Dodi», dalla versione 9: window.DodiGrande)
  // Quello piccolo conosce solo le parole del menù e della ragazza: le chiacchiere le storpia in pizze («mi dici il nome» -> «spinaci nome»). Quello grande scrive in italiano libero, e nelle prove
  // del 29/12/2026 col vivavoce ne ha presi giusti 219 su 246 contro 175; prodotti inventati nelle frasi di servizio: 4 su 864 contro 53. Però pesa, e ci mette un paio di secondi a frase.
  // Quindi: il piccolo sente sempre, apre gli ordini e fa vedere subito il testo; le frasi di un ordine aperto le rilegge il grande, e valgono le sue. Se manca, è spento, lento o cade,
  // si va avanti col piccolo come prima. Le parole libere le riporta al menù voce/prova/vicino.js. Il suono va all'app in memoria, e lì resta il tempo di capirlo.
  // =====================================================================================================================
  var GRANDE = { stato: null, attese: {}, fila: [], passo: 0, n: 0, conti: { chieste: 0, tornate: 0, prese: 0, vuote: 0, straniere: 0, perse: 0, sec: 0, ms: 0, piuLenta: 0, soste: 0 }, esiti: [], fermoFino: 0 }, COPERTI = {}, quantiCoperti = 0;
  // Chi rilegge: se c'è l'orecchio leggero (voce/prova/leggero.js, gira nella pagina e conosce il menù) lui, se no quello dell'app
  function leggeroPronto() { return !GRANDE.senzaLeggero && !!(root.DodiLeggero && root.DodiLeggero.acceso()); }
  function chiForte() { var c = leggeroPronto() ? "leggero" : "app"; if (c !== GRANDE.chi) { GRANDE.chi = c; GRANDE.passo = 0; GRANDE.fila = []; GRANDE.esiti = []; GRANDE.fermoFino = 0; } return c; }
  function grandePronto() {
    if (!root.DodiVicino) return false; if (chiForte() === "leggero") return true;
    return appPronta();
  }
  function appPronta() {
    var G = root.DodiGrande; if (!G || !G.senti) return false;
    if (!GRANDE.stato) { try { GRANDE.stato = JSON.parse(G.chiediStato ? G.chiediStato() : G.stato()); } catch (e) { GRANDE.stato = { fase: "?" }; } }
    return GRANDE.stato.fase === "acceso";
  }
  root.DodiForte = {
    _stato: function (s) { GRANDE.stato = s || { fase: "?" }; if (GRANDE.stato.fase !== "acceso") GRANDE.fila = [];
      if (GRANDE.stato.fase !== "acceso") for (var id in GRANDE.attese) { var q = GRANDE.attese[id]; delete GRANDE.attese[id]; q({ errore: GRANDE.stato.fase }); } },
    _detto: function (r) { if (r) tornatoGrande(r.id, r); var q = r && GRANDE.attese[r.id]; if (!q) return; delete GRANDE.attese[r.id]; q(r); }
  };
  // Sulla cassa ci mette 0,55-0,63 secondi per ogni secondo di voce (misurato il 29/12/2026 alle 22:46): se gli si dà tutto resta indietro anche di 16 secondi. Qui si tiene il conto di quanto va e di quanto ha davanti
  function oraGrande() { return GRANDE.ora ? GRANDE.ora() : Date.now(); }
  function passoGrande() { return GRANDE.passo || (Number(leggeroPronto() ? root.DodiLeggero.stato().velocita : GRANDE.stato && GRANDE.stato.velocita) || 0.3) * 1.1; }
  function arretratoGrande() { var ora = oraGrande(), t = 0, k, F = GRANDE.fila, v = passoGrande(); for (k = 0; k < F.length; k++) t += F[k].sec * v + 0.1; if (F.length) t -= Math.min(t, Math.max(0, (ora - F[0].da) / 1000)); return Math.max(0, t); }
  function tornatoGrande(id, r) {
    var F = GRANDE.fila, k; for (k = 0; k < F.length; k++) if (F[k].id === id) { F.splice(k, 1); break; } if (F.length) F[0].da = oraGrande();
    if (r && r.ms > 0 && r.sec > 1) { var v = Math.max(0.05, Math.min(3, r.ms / 1000 / r.sec)); GRANDE.passo = passoGrande() * 0.7 + v * 0.3; }
  }
  // dimmi: quello che per questa frase ha sentito l'orecchio piccolo. Il leggero lo chiede quando ha finito di ascoltare e prima di scrivere: i nomi del menù sentiti anche dal piccolo pesano di più
  function chiediGrande(x, fn, dimmi) {
    var n = x.length, id = "f" + (++GRANDE.n);
    if (chiForte() === "leggero") {
      GRANDE.attese[id] = fn; try { if (root.DodiLeggero.senti(id, x, dimmi)) { GRANDE.conti.chieste++; GRANDE.fila.push({ id: id, sec: n / 16000, da: oraGrande() }); return id; } } catch (e) {}
      delete GRANDE.attese[id]; return null;
    }
    if (!mandaApp(id, x, fn)) return null; GRANDE.conti.chieste++; GRANDE.fila.push({ id: id, sec: n / 16000, da: oraGrande() }); return id;
  }
  // Quando il leggero va, quello dell'app può riposare: tiene centinaia di MB, e la cassa ne ha 4 GB in tutto con DISH aperta. Se il leggero si rompe, si riaccende
  function riposaGrande(s) {
    var G = root.DodiGrande; if (!G || !G.spegni || GRANDE.confronta) return;
    try { if (s.fase === "acceso") setTimeout(function () { if (leggeroPronto()) { try { G.spegni(); } catch (e) {} } }, 20000); else if (s.fase === "rotto") G.accendi(); } catch (e) {}
  }
  function mandaApp(id, x, fn) {
    var n = x.length, b = new Uint8Array(2 * n), t = "", i, v;
    for (i = 0; i < n; i++) { v = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32768))); b[2 * i] = v & 255; b[2 * i + 1] = (v >> 8) & 255; }
    for (i = 0; i < b.length; i += 8192) t += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    GRANDE.attese[id] = fn; try { if (root.DodiGrande.senti(id, root.btoa(t))) return true; } catch (e) {} delete GRANDE.attese[id]; return false;
  }
  // solo per le prove a negozio chiuso: la stessa frase anche all'orecchio dell'app, per vedere nel diario chi dei due la capisce meglio
  function anchePerApp(x, fn) { if (!appPronta() || GRANDE.app > 2) return; GRANDE.app = (GRANDE.app || 0) + 1; if (!mandaApp("a" + (++GRANDE.n), x, function (r) { GRANDE.app--; fn(r); })) GRANDE.app--; }

  var VOLUME = { vuole: 0, voci: [], letto: false, scritto: 0 }, VOCE_GIUSTA = -34, ALZA_MAX = 26;
  function volumeMemoria(v) { try { if (v === undefined) { var m = root.localStorage.getItem("dodi-volume"); return m === null ? 8 : Number(m) || 0; } root.localStorage.setItem("dodi-volume", String(v)); } catch (e) { return 0; } }
  function imparaVolume(l) {                                                          // l: quanto era forte una parola, com'è uscita dal microfono
    if (!(l > -85 && l < -5)) return;
    VOLUME.voci.push(l); if (VOLUME.voci.length > 40) VOLUME.voci.shift();
    if (VOLUME.voci.length < 6) return;
    var b = VOLUME.voci.slice().sort(function (x, y) { return x - y; }), m = b[Math.floor(b.length * 0.4)];
    VOLUME.vuole = Math.max(0, Math.min(ALZA_MAX, VOCE_GIUSTA - m));
    if (Math.abs(VOLUME.vuole - VOLUME.scritto) >= 2) { VOLUME.scritto = VOLUME.vuole; volumeMemoria(Math.round(VOLUME.vuole)); }
  }

  // Tutto quello che segue è UN ascolto. Coi due lati del microfono ce ne sono due, che non si toccano: uno per il telefono e uno per il banco.
  // Il motore che toglie il rumore: uno solo, anche con due ascolti (ognuno ha il suo stato). Gira in un lavoratore a parte, cioè su un altro processore:
  // sulla cassa costa un quarto di processore per ogni ascolto, e la schermata deve restare libera. Questa funzione viene copiata dentro il lavoratore:
  // non può usare niente di quello che sta fuori. Nelle prove senza browser gira qui, uguale.
  function motorePulitore() {
    var U = null, mem = null, st = {}, PASSO = 256;
    // Prima della rete, una mano di filtro classico (Ephraim e Malah, 1985): impara com'è il rumore fermo dai momenti più quieti dell'ultimo secondo e lo
    // abbassa di 10 dB. Da sola la rete, con la cappa forte, perdeva metà delle righe: insieme ne tengono due su tre (prove del 29/12).
    var N = 512, HOP = 128, MEZZI = 257, FIN = new Float64Array(N), cs = new Float64Array(N), gira = new Uint16Array(N), tab = new Float64Array(1025), k0, b0, r0;
    for (k0 = 0; k0 < N; k0++) { FIN[k0] = Math.sqrt(0.5 - 0.5 * Math.cos(2 * Math.PI * k0 / N)); for (b0 = 0, r0 = 0; b0 < 9; b0++) r0 |= ((k0 >> b0) & 1) << (8 - b0); gira[k0] = r0; }
    for (k0 = 0; k0 < N / 2; k0++) { cs[2 * k0] = Math.cos(2 * Math.PI * k0 / N); cs[2 * k0 + 1] = -Math.sin(2 * Math.PI * k0 / N); }
    function e1(x) {
      var t = 0, u = 1, k; if (x <= 1) { for (k = 1; k < 30; k++) { u *= -x / k; t -= u / k; } return -Math.log(x) - 0.5772156649 + t; }
      for (t = 0, k = 60; k > 0; k--) t = k / (1 + k / (x + t)); return Math.exp(-x) / (x + t);
    }
    for (k0 = 0; k0 <= 1024; k0++) tab[k0] = Math.exp(0.5 * e1(Math.pow(10, -8 + k0 * 10 / 1024)));      // da 1e-8 a 100
    function trasf(re, im) {
      var i, j, l, p, q, m, c, z, xr, xi, t;
      for (i = 0; i < N; i++) { j = gira[i]; if (i < j) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
      for (l = 2; l <= N; l <<= 1) for (m = N / l, i = 0; i < N; i += l) for (j = 0; j < l / 2; j++) { c = cs[2 * j * m]; z = cs[2 * j * m + 1]; p = i + j; q = p + l / 2; xr = re[q] * c - im[q] * z; xi = re[q] * z + im[q] * c; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; }
    }
    function filtroNuovo() { return { en: new Float64Array(N), us: new Float64Array(N), S: null, min: [], ora: null, n: 0, pr: new Float64Array(MEZZI).fill(1), re: new Float64Array(N), im: new Float64Array(N) }; }
    // 128 campioni dentro, 128 fuori (di 384 campioni prima). Il minimo si cerca su 8 mucchi da 19 passi: 1,2 secondi
    function filtra(f, x, a, y) {
      var i, k, re = f.re, im = f.im, P, R, g, xi, v, G, u, t;
      f.en.copyWithin(0, HOP); for (i = 0; i < HOP; i++) f.en[N - HOP + i] = x[a + i];
      for (i = 0; i < N; i++) { re[i] = f.en[i] * FIN[i]; im[i] = 0; } trasf(re, im);
      if (!f.S) { f.S = new Float64Array(MEZZI); for (k = 0; k < MEZZI; k++) f.S[k] = re[k] * re[k] + im[k] * im[k] + 1e-14; f.ora = new Float64Array(f.S); }
      for (k = 0; k < MEZZI; k++) {
        P = re[k] * re[k] + im[k] * im[k] + 1e-14; f.S[k] = 0.8 * f.S[k] + 0.2 * P; if (f.S[k] < f.ora[k]) f.ora[k] = f.S[k];
        for (R = f.ora[k], i = 0; i < f.min.length; i++) if (f.min[i][k] < R) R = f.min[i][k]; R *= 1.5;
        g = Math.min(P / R, 1000); xi = Math.max(0.97 * f.pr[k] + 0.03 * Math.max(g - 1, 0), 0.00316); v = xi / (1 + xi);
        t = (Math.log(Math.max(v * g, 1e-8)) / Math.LN10 + 8) * 102.4; u = Math.min(1023, Math.max(0, t | 0)); G = Math.min(1, v * (tab[u] + (tab[u + 1] - tab[u]) * Math.min(1, t - u)));
        f.pr[k] = G * G * g; G = Math.max(G, 0.3162); re[k] *= G; im[k] *= G;
        if (k && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; }
      }
      if (++f.n % 19 === 0) { f.min.push(f.ora); if (f.min.length > 7) f.min.shift(); f.ora = new Float64Array(f.S); }
      for (i = 0; i < N; i++) im[i] = -im[i]; trasf(re, im);
      for (i = 0; i < N; i++) f.us[i] += re[i] / N * FIN[i] / 2;
      for (i = 0; i < HOP; i++) y[a + i] = f.us[i]; f.us.copyWithin(0, HOP); f.us.fill(0, N - HOP);
    }
    function via(id) { var q = st[id]; if (!q) return; delete st[id]; try { U.g(q.s); U.f(q.i); U.f(q.o); } catch (e) {} }
    return {
      apri: function (byte) {
        return WebAssembly.instantiate(byte, { a: { a: function () { throw new Error("gtcrn"); }, b: function (n) { try { mem.grow(Math.max(1, Math.ceil((n - mem.buffer.byteLength) / 65536))); return 1; } catch (e) { return 0; } } } }).then(function (w) { U = w.instance.exports; mem = U.c; U.d(); });
      },
      // resta: quanto suono com'era si rimette dentro, per l'orecchio e per cercare le pause
      nuovo: function (id, resta, restaPause) { via(id); var q = { s: U.e(), i: U.k(4 * PASSO), o: U.k(4 * PASSO), p: new Float32Array(PASSO), r: resta, rp: restaPause, f: filtroNuovo() }; if (!q.s || !q.i || !q.o) throw new Error("memoria"); st[id] = q; },
      via: via,
      // x: campioni a 16.000, a multipli di 256. Torna y (per l'orecchio) e z (per le pause), un passo dopo
      fai: function (id, x) {
        var q = st[id], y = new Float32Array(x.length), z = new Float32Array(x.length), w = new Float32Array(x.length), k, i, v, c;
        if (this.senzaFiltro) w = x; else for (k = 0; k + HOP <= x.length; k += HOP) filtra(q.f, x, k, w);
        for (k = 0; k + PASSO <= x.length; k += PASSO) {
          c = w.subarray(k, k + PASSO); new Float32Array(mem.buffer, q.i, PASSO).set(c); U.i(q.s, q.i, q.o); v = new Float32Array(mem.buffer, q.o, PASSO);
          for (i = 0; i < PASSO; i++) { y[k + i] = (1 - q.r) * v[i] + q.r * q.p[i]; z[k + i] = (1 - q.rp) * v[i] + q.rp * q.p[i]; }
          q.p.set(c);
        }
        return { y: y, z: z };
      },
      // quanto ci mette: secondi di lavoro per ogni secondo di suono. I primi giri sono lenti perché il browser lo sta ancora preparando: si tiene il migliore
      prova: function (adesso) {
        var t0 = adesso(), t, meglio = 9; this.nuovo("prova", 0, 0);
        do { t = adesso(); this.fai("prova", new Float32Array(7936)); meglio = Math.min(meglio, (adesso() - t) / 496); } while (adesso() - t0 < 1200 || (meglio > 0.3 && adesso() - t0 < 3000));
        via("prova"); return meglio;
      }
    };
  }
  var pulitore = null;
  function caricaPulitore(byte, indirizzo) {
    if (pulitore) return pulitore;
    pulitore = Promise.resolve(byte || root.fetch(indirizzo("voce/motore/gtcrn.wasm?v=1")).then(function (r) { if (!r.ok) throw new Error("gtcrn " + r.status); return r.arrayBuffer(); })).then(function (b) {
      if (byte || !root.Worker) { var M = motorePulitore(); return M.apri(b).then(function () { return { costo: 0, nuovo: M.nuovo, via: M.via, dai: function (id, x, fatto) { var r = M.fai(id, x); fatto(x, r.y, r.z, 0); } }; }); }
      return new Promise(function (ok, no) {
        var codice = "var M=(" + motorePulitore.toString() + ")(),ora=function(){return performance.now()};onmessage=function(e){var m=e.data,r,t;try{if(m.che==='apri'){M.apri(m.byte).then(function(){postMessage({che:'pronto',costo:M.prova(ora)})}).catch(function(x){postMessage({che:'no',testo:String(x&&x.message||x)})})}else if(m.che==='nuovo')M.nuovo(m.id,m.r,m.rp);else if(m.che==='via')M.via(m.id);else if(m.che==='dai'){t=ora();r=M.fai(m.id,m.x);postMessage({che:'ecco',id:m.id,n:m.n,x:m.x,y:r.y,z:r.z,ms:ora()-t},[m.x.buffer,r.y.buffer,r.z.buffer])}}catch(x){postMessage({che:'no',id:m.id,testo:String(x&&x.message||x)})}};";
        var W = new root.Worker(root.URL.createObjectURL(new root.Blob([codice], { type: "text/javascript" }))), chi = {}, n = 0, aperto = false, guardia = setTimeout(function () { rotto("non risponde"); }, 20000);
        function rotto(t) { clearTimeout(guardia); pulitore = null; try { W.terminate(); } catch (e) {} var c = chi; chi = {}; if (!aperto) no(new Error(t)); else Object.keys(c).forEach(function (k) { c[k].rotto(t); }); }
        W.onerror = function (e) { rotto(String((e && e.message) || "errore")); };
        W.onmessage = function (e) {
          var m = e.data, q;
          if (m.che === "no") return rotto(m.testo);
          if (m.che === "pronto") { clearTimeout(guardia); aperto = true; return ok({ costo: m.costo, nuovo: function (id, r, rp, seRotto) { chi[id] = { rotto: seRotto, coda: [] }; W.postMessage({ che: "nuovo", id: id, r: r, rp: rp }); }, via: function (id) { delete chi[id]; W.postMessage({ che: "via", id: id }); },
            dai: function (id, x, fatto) { if (!chi[id]) return; chi[id].coda.push(fatto); W.postMessage({ che: "dai", id: id, n: ++n, x: x }, [x.buffer]); } }); }
          q = chi[m.id]; if (q && q.coda.length) q.coda.shift()(m.x, m.y, m.z, m.ms);
        };
        W.postMessage({ che: "apri", byte: b }, [b]);
      });
    });
    pulitore.catch(function () { pulitore = null; });
    return pulitore;
  }
  function creaAscolto(secondo) {
  var VERSIONE = "orecchio-11";

  // =====================================================================================================================
  // 1. LE FRASI — si cambiano qui. Ogni parola deve essere conosciuta dal modello: lo controlla cassa/prove/orecchio-lingua.test.js
  // =====================================================================================================================
  // dove: "telefono", "banco" o "" (non si capisce dalla frase)
  // forte: true  = apre subito. Va bene solo per frasi che la ragazza dice a un cliente e a nessun altro.
  //        false = da sola non basta («dimmi pure» si dice anche a una collega): apre appena poi si sente un ordine.
  var FRASI = [
    { t: "dodi buonasera", dove: "telefono", forte: true },
    { t: "buonasera dodi", dove: "telefono", forte: true },
    // «Buonasera, da Dodi»: detta così il 30/12/2026 alle 11:23, e l'ordine non si era aperto
    { t: "buonasera da dodi", dove: "telefono", forte: true }, { t: "buongiorno da dodi", dove: "telefono", forte: true },
    { t: "dodi buongiorno", dove: "telefono", forte: true },
    { t: "buongiorno dodi", dove: "telefono", forte: true },
    { t: "dodi ciao dimmi", dove: "telefono", forte: true },
    { t: "dodi dimmi", dove: "telefono", forte: true },
    { t: "dodi ditemi", dove: "telefono", forte: true },
    { t: "pizzeria dodi", dove: "telefono", forte: true },
    { t: "pizza da dodi", dove: "telefono", forte: true },
    { t: "pronto dodi", dove: "telefono", forte: true },
    { t: "pizzeria buonasera", dove: "telefono", forte: true },
    { t: "pizzeria buongiorno", dove: "telefono", forte: true },
    { t: "l'ordine lo scrive il computer", dove: "", forte: true },
    { t: "lo scrive il computer", dove: "", forte: true },
    { t: "scrive il computer", dove: "", forte: true },
    // «Dodi, buonasera» a cui manca l'inizio (cassa, 29/12/2026 18:36). muta = non si insegna all'orecchio: la sente già così da solo
    { t: "di buonasera", dove: "telefono", forte: true, muta: true },
    { t: "di buongiorno", dove: "telefono", forte: true, muta: true },
    // «Dodi, dimmi» di cui arriva solo il nome, e poi il cliente che comincia: deboli, aprono solo se arriva un ordine (cassa, 30/12/2026: una telefonata intera persa)
    // «Pizzeria, dica», «Dodi, mi dica»: deboli anche queste (30/12/2026)
    { t: "pizzeria dica", dove: "telefono" }, { t: "pizzeria mi dica", dove: "telefono" }, { t: "pizzeria dimmi", dove: "telefono" }, { t: "pizzeria salve", dove: "telefono" }, { t: "dodi dica", dove: "telefono" }, { t: "dodi mi dica", dove: "telefono" },
    { t: "dodi ciao", dove: "telefono", muta: true }, { t: "dodi sono", dove: "telefono", muta: true }, { t: "dodi allora", dove: "telefono", muta: true }, { t: "dodi volevo", dove: "telefono", muta: true }, { t: "dodi vorrei", dove: "telefono", muta: true }, { t: "dodi senti", dove: "telefono", muta: true }, { t: "dodi senta", dove: "telefono", muta: true },
    { t: "chi è il prossimo", dove: "banco" },
    { t: "il prossimo", dove: "banco" },
    { t: "cosa ti preparo", dove: "banco" },
    { t: "cosa vi preparo", dove: "banco" },
    { t: "cosa le preparo", dove: "banco" },
    { t: "ciao dimmi", dove: "banco" },
    { t: "dimmi pure", dove: "banco" },
    { t: "ditemi pure", dove: "banco" },
    { t: "ciao ditemi", dove: "banco" },
    { t: "buonasera ditemi", dove: "banco" },
    { t: "buonasera dimmi", dove: "banco" },
    // al banco si dice in tanti modi (29/12: con le frasi di prima si apriva 21 volte su 70). Sono tutte deboli: aprono solo se subito dopo si sente un ordine
    { t: "ditemi", dove: "banco" }, { t: "ditemi tutto", dove: "banco" }, { t: "dimmi tutto", dove: "banco" }, { t: "buongiorno ditemi", dove: "banco" }, { t: "buongiorno dimmi", dove: "banco" },
    { t: "prego dimmi", dove: "banco" }, { t: "prego ditemi", dove: "banco" }, { t: "allora dimmi", dove: "banco" }, { t: "eccomi dimmi", dove: "banco" }, { t: "sì dimmi", dove: "banco" }, { t: "ok dimmi", dove: "banco" },
    { t: "mi dica", dove: "banco" }, { t: "dica pure", dove: "banco" }, { t: "prego dica", dove: "banco" }, { t: "buonasera dica", dove: "banco" }, { t: "buongiorno dica", dove: "banco" }, { t: "dite pure", dove: "banco" },
    { t: "cosa prendi", dove: "banco" }, { t: "cosa prendete", dove: "banco" }, { t: "cosa prende", dove: "banco" },
    { t: "cosa ti faccio", dove: "banco" }, { t: "cosa vi faccio", dove: "banco" }, { t: "cosa le faccio", dove: "banco" }, { t: "cosa desidera", dove: "banco" }, { t: "cosa desiderate", dove: "banco" },
    { t: "a chi tocca", dove: "banco" }, { t: "tocca a te", dove: "banco" }, { t: "tocca a lei", dove: "banco" }, { t: "tocca a voi", dove: "banco" },
    { t: "avete deciso", dove: "banco" }, { t: "avete già deciso", dove: "banco" }, { t: "hai deciso", dove: "banco" }, { t: "hai già deciso", dove: "banco" }, { t: "ha già deciso", dove: "banco" },
    { t: "avete scelto", dove: "banco" }, { t: "hai scelto", dove: "banco" }, { t: "ha scelto", dove: "banco" },
    { t: "vuoi ordinare", dove: "banco" }, { t: "volete ordinare", dove: "banco" }, { t: "vuole ordinare", dove: "banco" },
    // il solo saluto (o la frase col nome del locale sentita a metà): apre soltanto se subito dopo arriva un ordine detto bene, con la sua quantità
    // («dimmi» e «dica» da soli li dicono tutti, anche fra colleghe: stessa regola)
    { t: "dimmi", dove: "banco", saluto: true }, { t: "dica", dove: "banco", saluto: true }, { t: "buonasera", dove: "", saluto: true }, { t: "buongiorno", dove: "", saluto: true }
  ];
  // La frase che avvisa il cliente e fa partire l'ascolto insieme.
  var AVVISO = "Dodi, buonasera. L'ordine lo scrive il computer: dimmi pure.";
  // Modi più lunghi di dire le stesse frasi: servono solo a farle imparare all'orecchio.
  var FRASI_LUNGHE = ["dodi buonasera dimmi", "dodi buonasera ditemi", "dodi buonasera dimmi pure", "pizzeria dodi buonasera", "pizza da dodi buonasera",
    "pizza da dodi buonasera dimmi pure", "pronto pizzeria dodi", "pronto pizzeria dodi buonasera", "ciao dimmi pure", "buonasera ditemi pure", "buonasera dimmi pure",
    "che cosa ti preparo", "l'ordine lo scrive il computer dimmi pure", "dodi buonasera l'ordine lo scrive il computer dimmi pure",
    "buonasera l'ordine lo scrive il computer dimmi pure",
    "dodi buongiorno dimmi", "dodi buongiorno ditemi", "dodi buongiorno dimmi pure", "dodi buongiorno mi dica", "pizzeria dodi buongiorno", "pizza da dodi buongiorno", "pizza da dodi buongiorno dimmi pure",
    "pronto pizzeria dodi buongiorno", "dodi buonasera mi dica", "da dodi buonasera", "da dodi buongiorno", "buongiorno dimmi", "buongiorno ditemi", "buongiorno dimmi pure", "buongiorno ditemi pure", "buongiorno mi dica",
    "buongiorno dica", "buonasera mi dica", "buonasera dica", "buonasera dica pure", "mi dica", "mi dica pure", "dica pure", "prego mi dica", "prego dica", "prego dimmi", "prego dimmi pure", "prego ditemi", "signora mi dica", "signore mi dica",
    "dimmi tutto", "ditemi tutto", "ciao dimmi tutto", "allora dimmi", "allora ditemi", "allora mi dica", "eccomi dimmi", "eccomi dimmi pure", "sì dimmi", "sì dimmi pure", "sì mi dica", "tocca a te dimmi", "tocca a te dimmi pure",
    "ciao cosa prendi", "ciao cosa prendete", "che cosa prendi", "che cosa prendete", "allora cosa prendi", "cosa ti faccio oggi", "ciao cosa ti faccio", "allora avete deciso", "ciao avete già deciso", "avete già scelto", "ciao volete ordinare"];

  // COME SI PARLA DAVVERO AL TELEFONO (dalle prime telefonate vere in vivavoce, 29/12/2026). L'orecchio sceglie fra le frasi che gli si insegnano: «ok», che la ragazza dice in ogni frase, lui
  // lo sapeva appena, e scriveva la parola del menu più vicina: «coca», «bock», «poca», «porcini», «zucchini». «Mi dici il nome» diventava «spinaci nome», «in menù» «in meno»
  var OK_POI = ["", "poi", "perfetto", "allora", "perfetto allora", "va bene", "va benissimo", "grazie", "a dopo", "a dopo ciao", "ciao", "a posto", "altro", "poi altro", "dimmi", "dimmi pure", "e poi", "un attimo", "quindi", "sì", "sì sì",
    "per che ora", "a che ora", "a che nome", "a nome", "mi dai un nome", "mi dai il nome", "mi dici il nome", "mi dici un nome", "un nome", "il nome", "anche un nome", "e anche un nome", "in menù", "solo panino", "da bere", "tra un quarto d'ora", "tra una mezz'ora"];
  var ORE_AL_TELEFONO = ["le sette", "le sette e mezza", "le sette e un quarto", "le sette e tre quarti", "le sette e quarantacinque", "le sette e venti", "le otto", "le otto e mezza", "le otto e un quarto", "le otto e tre quarti", "le otto e quarantacinque",
    "le otto e venti", "le otto e cinquanta", "le otto meno un quarto", "le nove", "le nove e mezza", "le nove meno un quarto", "le dodici e mezza", "l'una"];
  var ORA_PRIMA = ["riesco per", "riesco verso", "facciamo per", "facciamo verso", "ok per", "ok riesco verso", "ok e riesco verso", "allora verso", "anche", "va bene per", "sì per", "ti va bene per", "non riesco prima delle"];
  var PARLATA = ["mi dai un nome", "mi dai il nome", "mi dici il nome", "mi dici un nome", "mi dice il nome", "mi dice un nome", "mi dite il nome", "mi lasci un nome", "mi lasci il nome", "mi fai un nome", "anche un nome", "e anche un nome", "e il nome", "e un nome", "splendido mi dici il nome",
    "splendido mi dai un nome", "splendido a che nome", "perfetto mi dai un nome", "perfetto a che nome", "splendido", "splendido a dopo", "e a che nome", "a nome di chi", "e per che ora", "per che ora le vuoi", "per che ora ti servono", "per che ora la vuoi", "e per che ora ti servono",
    "in menù o solo panino", "in menù con patatine o solo panino", "con patatine o solo panino", "con le patatine o solo il panino", "con menù con patatine o solo panino", "lo vuoi in menù", "lo vuole in menù", "li vuoi in menù", "vuole le patatine", "vuoi le patatine", "vuole patatine", "vuoi patatine",
    "menù o solo panino", "in menù", "sì in menù", "no solo panino", "solo panino", "solo il panino", "solo i panini", "solo panino sì", "panino sì", "senza patatine", "senza patatine solo panino", "sì con patatine", "sì con le patatine", "con patatine e coca", "con patatine e bibita",
    "e da bere", "da bere", "qualcosa da bere", "vuoi qualcosa da bere", "da bere niente", "niente da bere", "sono da asporto", "da asporto", "per asporto", "è da asporto", "sì da asporto", "da asporto sì", "da portare via", "un attimo", "un attimo solo", "attimo solo", "un secondo", "aspetta un attimo",
    "un attimo che guardo", "altro", "altro poi", "poi altro", "ti serve altro", "qualcos'altro", "prima possibile", "il prima possibile", "appena possibile", "subito", "adesso", "non riesco", "prima non riesco", "siamo pieni", "è pieno", "è un po' tardi", "va bene lo stesso", "sì va bene", "va benissimo", "sì sì",
    "sì grazie", "no grazie", "no basta così", "no no", "è possibile", "se è possibile", "volevo ordinare", "volevo ordinare una pizza", "volevo ordinare delle pizze", "volevo ordinare due pizze", "vorrei ordinare una pizza", "vorrei ordinare delle pizze", "vorrei ordinare due pizze", "ciao volevo ordinare",
    "ciao volevo ordinare delle pizze", "buonasera volevo ordinare", "buonasera vorrei ordinare delle pizze", "salve volevo ordinare", "senti volevo ordinare", "per stasera", "ordinare per stasera", "poi mi fai", "e poi mi fai", "e poi mi fai una", "e poi mi fai un", "poi fai", "e poi fai", "me ne fai un'altra",
    "me ne fai un'altra uguale", "me ne fai un altro uguale", "e un'altra uguale", "e un altro uguale", "vorrei prenotare", "vorrei prenotare un tavolo", "vorrei prenotare per stasera", "volevo prenotare un tavolo", "un tavolo per quattro", "siamo in quattro", "siamo in sei", "per quattro persone", "per sei persone",
    "quante persone", "quanti mezzi metri", "mezzi metri", "un metro", "per i bambini", "quanti pezzi", "quanto è grande", "quanto viene", "vengo dopo", "passo dopo", "arrivo", "tra dieci minuti", "tra venti minuti", "tra un quarto d'ora", "tra una mezz'ora", "fra una mezz'ora"];
  function frasiParlate() {
    var o = PARLATA.slice(); OK_POI.forEach(function (x) { o.push(("ok " + x).trim(), ("ok " + x).trim(), ("okay " + x).trim()); });
    ORA_PRIMA.forEach(function (x) { ORE_AL_TELEFONO.forEach(function (h) { if (x !== "non riesco prima delle") o.push(x + " " + h); else if (/^le /.test(h)) o.push("non riesco prima del" + h); }); });
    ORE_AL_TELEFONO.forEach(function (h) { o.push(h + " va bene", "al" + h + " va bene"); });
    return o;
  }

  // Frasi che somigliano a quelle qui sopra ma non sono la ragazza che prende un ordine. L'orecchio le deve conoscere, se no le scambia:
  // senza queste, il «signori, buonasera» del televisore diventava «dodi buonasera» (3 ordini inventati in un'ora di chiacchiere).
  var ESCHE = ["signori buonasera", "signora buonasera", "signore buonasera", "buonasera signora", "buonasera signori", "buonasera a tutti", "a tutti buonasera", "buonasera buonasera",
    "buonasera e benvenuti", "ragazzi buonasera", "buonasera ragazzi", "salve buonasera", "ciao buonasera", "buonasera accomodatevi", "buonasera avete posto", "buonasera siamo in quattro",
    "in pizzeria", "la pizzeria", "una pizzeria", "sono in pizzeria", "pizza da asporto", "pizza da portare via", "dimmi una cosa", "dimmi se", "dimmi quando", "dimmi come",
    "ditemi se", "ditemi quando", "ditemi voi", "cosa ti porto", "cosa ti serve", "cosa ti prendo", "cosa facciamo", "il prossimo anno", "il prossimo mese", "la prossima volta", "la prossima settimana", "il computer", "al computer",
    "signori buongiorno", "signora buongiorno", "signore buongiorno", "buongiorno signora", "buongiorno signori", "buongiorno a tutti", "a tutti buongiorno", "buongiorno buongiorno", "ragazzi buongiorno", "buongiorno ragazzi",
    "salve buongiorno", "ciao buongiorno", "buongiorno avete posto", "buongiorno a lei", "avete già ordinato", "hai già ordinato", "devi ordinare", "tocca a me", "tocca a noi", "non tocca a me", "dica che", "mi dica una cosa",
    "cosa prendo", "cosa prendiamo", "cosa faccio", "cosa hai deciso", "non ho deciso", "abbiamo deciso", "ha deciso di", "hai fatto", "cosa fai"];
  // dopo una frase debole, queste parole dicono che si sta parlando d'altro: «dimmi una cosa», «il prossimo anno»
  var ALTRO_DISCORSO = "anno mese cosa se quando come com'e cos'e dov'e perche che dove chi volta settimana sabato venerdi domenica lunedi un'altra".split(" ");

  // Il saluto che chiude. «forte» chiude (se poi non si parla più dell'ordine); gli altri accorciano solo l'attesa,
  // perché dopo «a posto così» di solito viene ancora «per che ora?» e «a che nome?».
  var SALUTI = [
    { t: "arrivederci", forte: true }, { t: "a dopo", forte: true }, { t: "a più tardi", forte: true }, { t: "buona serata", forte: true }, { t: "buona giornata", forte: true },
    { t: "ci vediamo dopo", forte: true }, { t: "ciao", forte: true },
    { t: "a posto così" }, { t: "nient'altro" }, { t: "niente altro" }, { t: "basta così" }, { t: "è tutto" }
  ];
  var SALUTI_LUNGHI = ["a posto così grazie ciao", "grazie ciao", "ciao grazie", "ciao ciao", "grazie arrivederci", "grazie mille arrivederci", "a dopo ciao", "va bene a dopo ciao",
    "va benissimo a dopo ciao", "ok a dopo", "ok a dopo ciao", "perfetto grazie ciao", "perfetto a dopo", "grazie a dopo", "va bene ciao", "ciao buona serata", "a posto ciao ciao", "ok ciao", "grazie mille ciao"];

  // Domande di servizio: nel diario si contano, con l'ora. Non aprono un ordine.
  var DOMANDE = [
    { id: "attesa", nome: "Quanto c'è da aspettare", d: ["quanto c'è da aspettare", "quanto devo aspettare", "quanto dobbiamo aspettare", "quanto ci vuole"] },
    { id: "pronta", nome: "È pronta?", d: ["è pronta", "è pronto", "sono pronte", "sono pronti"] },
    { id: "prezzo", nome: "Quanto costa", d: ["quanto costa", "quanto costano", "quanto viene", "quanto vengono"] },
    { id: "conto", nome: "Quanto ti devo", d: ["quanto ti devo", "quanto le devo", "quanto vi devo", "quant'è"] },
    { id: "carta", nome: "Carta", d: ["con la carta", "carta", "bancomat"] },
    { id: "contanti", nome: "Contanti", d: ["contanti"] },
    { id: "cambiare", nome: "Cambiare un ordine", d: ["vorrei cambiare", "devo cambiare", "cambiare l'ordine", "cambiare il mio ordine"] },
    { id: "aggiungere", nome: "Aggiungere a un ordine", d: ["vorrei aggiungere", "aggiungere"] },
    { id: "annullare", nome: "Annullare un ordine", d: ["annullare", "disdire"] },
    { id: "consegna", nome: "Consegnate?", d: ["consegnate", "fate consegne", "consegna a casa", "a domicilio"] },
    { id: "avete", nome: "Avete…?", d: ["avete"] },
    { id: "aperti", nome: "Siete aperti?", d: ["siete aperti", "a che ora chiudete", "a che ora aprite"] },
    { id: "ritiro", nome: "Ritiro", d: ["venuto a ritirare", "venuta a ritirare", "devo ritirare", "ritirare le pizze", "ritirare un ordine", "ho ordinato", "avevo ordinato"], muta: true }
  ];
  var SERVIZIO_LUNGHE = ["quanto c'è da aspettare adesso", "sono pronte le pizze", "è pronta la pizza", "carta o contanti", "con il bancomat", "in contanti", "vorrei cambiare il mio ordine",
    "vorrei aggiungere una margherita", "vorrei annullare l'ordine", "devo annullare l'ordine", "consegnate a casa", "avete la", "avete il", "ho ordinato prima", "sono venuto a ritirare",
    "sono venuta a ritirare le pizze", "lo scontrino", "euro", "cinque euro", "dieci euro", "venti euro", "sono venti euro"];
  // Il cliente che ordina senza che si sia sentita la frase della ragazza. Nel diario apre sempre; alla cassa solo con accendi({ ancheCliente: true }).
  var CLIENTE = ["vorrei ordinare", "volevo ordinare", "posso ordinare", "mi fai", "mi fate", "mi prepari", "mi preparate"];
  // parole con cui un cliente comincia un ordine
  var CHIEDE = ["vorrei ordinare", "volevo ordinare", "posso ordinare", "vorrei prenotare", "da asporto", "per asporto", "da portare via", "mi fai", "mi fate", "mi prepari", "vorrei", "volevo", "prendo", "prendiamo"];

  // =====================================================================================================================
  // 2. I NUMERI
  // =====================================================================================================================
  var N = {
    silenzio: 11,          // secondi senza voce: l'ordine si chiude
    silenzioPoi: 6,        // …dopo «a posto così», «basta così»
    dopoSaluto: 2,         // …dopo «ciao», «a dopo», «arrivederci»
    senzaUtili: 15,        // si parla ancora, ma da 15 secondi non si sente niente che c'entri con un ordine
    vuoto: 25,             // aperto con la frase, ma nessuno ordina: si chiude (domande, sbagli di numero)
    // Al telefono, finché manca un prodotto, l'ora o il nome, si aspetta di più: chi chiama prima chiede («quanti mezzi metri per sei persone?»), la ragazza intanto scrive su DISH, e
    // l'ordine arriva dopo un minuto. Coi numeri qui sopra due telefonate vere su quattro si sono spezzate (29/12/2026, 18:23 e 18:27)
    telefono: { silenzio: 25, silenzioPoi: 20, senzaUtili: 60, vuoto: 90, fermo: 40, riapre: 60 }, telefonoInTutto: 150,
    soloNome: { silenzio: 20, silenzioPoi: 15, senzaUtili: 30, vuoto: 90, fermo: 40, riapre: 40 },      // …se manca solo il nome
    riapre: 20,            // chi ricomincia entro 20 secondi riapre lo stesso ordine…
    cavoFermo: 4,          // il cavo del telefono dice «telefonata finita»: se entro 4 secondi non riprende, l'ordine aperto si chiude a quel momento
    cavoScatto: 7,         // …7 secondi, se l'ordine di quella telefonata è ancora aperto: non si sono salutati, e il cavo perde la telefonata anche a metà discorso
                           // (l'app la dà per finita dopo 3 secondi di silenzio perfetto). Vere, 01/01/2027: persa per 4 secondi alle 19:07 e per 6 alle 19:46,
                           // e l'ordine si spezzava in due. Due clienti diversi di fila: 8 secondi (18:06), ma lì il primo ordine l'aveva già chiuso il saluto
    cavoVera: 3,           // …ma solo se la telefonata è durata almeno 3 secondi: uno squillo, o il telefono che si sveglia un attimo, non chiude l'ordine di chi è al banco
    cavoAttesa: 15,        // alla cassa, con un ordine del banco aperto: una telefonata più corta di così è «rispondo e metto in attesa», e il banco va avanti (01/01/2027)
    cavoApre: 4,           // …e se dopo 4 secondi di telefonata la frase della ragazza non ha aperto niente (non detta, o non capita), l'ordine lo apre il cavo (cassa, 31/12/2026)
    // L'ordine aperto col tasto «Ascolta», alla cassa (banco: "tasto"): smette da solo quando il cliente ha finito. Prima restava in ascolto fino a 7 minuti, e scriveva
    // le chiacchiere di chi passava («+ crostini», 31/12/2026). Se smette troppo presto si tocca di nuovo «Ascolta»: l'ordine è lo stesso
    tasto: { silenzio: 12, silenzioPoi: 6, senzaUtili: 20, vuoto: 30, dopoSaluto: 4 },
    riapreSaluto: 10,      // …10, se si erano già salutati
    attesaDebole: 14,      // «dimmi pure»: l'ordine deve arrivare entro 14 secondi
    finestra: 15,          // senza frase (solo diario): le parole del menu si contano su 15 secondi
    puntiDebole: 0.6, puntiCliente: 1.6, puntiSenzaFrase: 2,
    // …ma se la frase della ragazza si è sentita chiara, a chi risponde si chiede meno: sta più lontano dal microfono, e «una diavola | per le otto» è già un ordine
    chiara: 0.9, puntiChiara: 0.6, sicuraChiara: 0.8, lontanoChiara: 18,
    puntiSaluto: 1, sicuraSaluto: 0.9,       // dopo un semplice «buonasera», invece, l'ordine dev'essere chiaro lui
    massimo: 420,          // un ordine non dura più di 7 minuti
    sicura: 0.8,           // sotto questa sicurezza (media della frase) una frase non conta per aprire
    fraseForte: 0.8, fraseDebole: 0.7,       // quanto dev'essere sicura la frase della ragazza
    sicuraCliente: 0.87, sicuraSenza: 0.95,  // …e una frase del cliente, quando quella della ragazza non si è sentita (solo diario)
    sicuraDentro: 0.86,    // …e non conta come «si sta ancora ordinando». Le chiacchiere sentite come menu stanno quasi sempre sotto
    sicuraFrase: 0.7,      // …ma se l'ordine l'ha aperto la ragazza (con la frase o col tasto) una quantità con un prodotto sentito bene basta anche col rumore
    lontano: 12,           // dB sotto la voce della ragazza: è qualcuno in sala, non il cliente
    vivavoce: 0.74, vivavoceSopra: 10, vivavoceLontano: 26,      // il cliente al telefono in vivavoce (vedi quantoLontano)
    vicinoComunque: 22,    // dB sopra il rumore: al telefono chi si sente così sta vicino al microfono, anche se la frase d'apertura era molto più forte (vedi vicinoComunque)
    clienteLontano: 22,    // …ma chi risponde alla ragazza con un ordine chiaro è il cliente, anche se sta a un metro e mezzo e lei a trenta centimetri dal microfono
    // un prodotto detto da solo, senza quantità: sotto 12 dB dal rumore non è una voce; fra 12 e 20 vale se è forte come chi ordina; mai se è 10 dB più debole di lui
    nudaRumore: 12, nudaSopra: 20, nudaVicino: 3, nudaSotto: 10,
    ricrea: 45 * 60,       // ogni 45 minuti di audio l'orecchio si rifà da capo (memoria pulita)
    ritardoAttesa: 8       // fuori da un ordine non si accumulano più di 8 secondi: il resto si butta
  };
  var HZ = 16000, BLOCCO = 4096, PEZZETTO = 512, SEC_BLOCCO = BLOCCO / HZ;
  // dalla prova comanda, versione 8 (provati lì: non cambiarli senza rifare quelle prove)
  var P_TMIN = 3, P_TMAX = 5, P_PRIMA = 0.5, P_DOPO = 0.6, P_MARGINE = 0.4, P_CHIUDE = 0.8, P_CODA = 0.26, P_PRE = 0.75, P_PAUSA = 0.5, P_VOCE = 6, P_QUIETO = 3, P_SCALDA = 1;
  // Con un orecchio solo si taglia di rado: ogni taglio può costare una parola (nella serata finta, tagliando ogni 4 secondi le comande giuste
  // scendono da 18 a 12 su 32; ogni 10 restano 17). Serve comunque, perché con la musica una pausa vera può non arrivare mai.
  // Lo stesso con più orecchi, finché quello che ascolta tiene il passo (la cassa: 0,91): i tagli corti servono solo a chi resta indietro.
  var U_TMIN = 9, U_TMAX = 14, U_INDIETRO = 2.5;      // secondi di suono in attesa: oltre, si passa a un altro orecchio
  var MODELLO = "voce/motore/modello-it-022a.tar.gz";
  var MUTO = -72, SENTE = -58, SORDO = -82;      // dB (MUTO e SENTE come nella prova comanda). SORDO: nemmeno il rumore della stanza

  // =====================================================================================================================
  // 3. ATTREZZI
  // =====================================================================================================================
  var w = root, doc = root.document || null;
  var QUI = QUI_DOVE;
  var opz = {}, L = null, C = null;
  var orologio = function () { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); };
  function arr(n, d) { var p = Math.pow(10, d == null ? 1 : d); return Math.round(n * p) / p; }
  function db(x) { return x > 0 ? 20 * Math.log(x) / Math.LN10 : -120; }
  function media(a) { var s = 0; for (var k = 0; k < a.length; k++) s += a[k]; return a.length ? s / a.length : 0; }
  function quantile(a, q) { if (!a.length) return -120; var b = a.slice().sort(function (x, y) { return x - y; }); return b[Math.min(b.length - 1, Math.floor(q * b.length))]; }
  function nuovoId() {
    try { if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID(); } catch (e) {}
    return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, function () { return Math.floor(Math.random() * 16).toString(16); });
  }
  function memoria(k, v) { try { if (v === undefined) return root.localStorage.getItem(k); if (v === null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, v); } catch (e) {} return null; }
  // forma per i confronti: minuscolo e senza accenti; l'apostrofo resta attaccato alla parola
  function piana(s) { return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’`´]/g, "'"); }
  function pezzetti(s) { return piana(s).replace(/[.,:;!?…]/g, " ").split(/\s+/).filter(Boolean); }

  var ascoltatori = {};
  function quando(nome, fn) { (ascoltatori[nome] = ascoltatori[nome] || []).push(fn); return function () { ascoltatori[nome] = ascoltatori[nome].filter(function (f) { return f !== fn; }); }; }
  function avvisa(nome, dati) { (ascoltatori[nome] || []).slice().forEach(function (f) { try { f(dati); } catch (e) { if (root.console) root.console.error("orecchio, chi ascolta «" + nome + "»:", e); if (nome !== "guasto") avvisa("guasto", { dove: nome, testo: String((e && e.message) || e).slice(0, 200) }); } }); }

  // le frasi pronte per il confronto
  var T = null;
  function preparaFrasi() {
    function conTok(x) { var y = {}; for (var k in x) y[k] = x[k]; y.tok = pezzetti(x.t); return y; }
    var fr = (opz.frasi || FRASI).map(conTok), sa = (opz.saluti || SALUTI).map(conTok);
    fr.sort(function (a, b) { return (b.forte ? 1 : 0) - (a.forte ? 1 : 0) || (a.saluto ? 1 : 0) - (b.saluto ? 1 : 0) || b.tok.length - a.tok.length; });
    sa.sort(function (a, b) { return b.tok.length - a.tok.length; });
    T = { frasi: fr, saluti: sa, domande: DOMANDE.map(function (q) { return { id: q.id, nome: q.nome, muta: q.muta, d: q.d.map(pezzetti).sort(function (a, b) { return b.length - a.length; }) }; }),
      chiede: CHIEDE.map(pezzetti), cliente: CLIENTE.map(pezzetti), nomi: {} };
    L.NOMI.concat(L.COGNOMI).forEach(function (n) { T.nomi[piana(n)] = true; });
    T.numeri = {}; Object.keys(L.NUMERI).forEach(function (n) { T.numeri[piana(n)] = L.NUMERI[n]; });
    // le parole dei prodotti e degli ingredienti, senza quelle che si dicono anche per altro
    T.nudi = {}; L.VOCI.forEach(function (v) { (v.forme || []).forEach(function (f) { pezzetti(f.t).forEach(function (x) { if (x.length > 3 && T.numeri[x] == null && !/^(alla|alle|allo|agli|dalla|della|delle|dello|degli|nella|senza|sopra|sotto|mezzo|mezzi|mezza|metro|metri|zero|bianca|grande|piccola|normale|naturale|frizzante)$/.test(x)) T.nudi[x] = true; }); }); });
  }
  // tutte le frasi nuove, per l'orecchio e per la prova delle parole
  function frasiNuove() {
    var out = [], volte = function (lista, n) { lista.forEach(function (f) { f = (f.t || f).toLowerCase().replace(/[.,:!?]/g, ""); for (var k = 0; k < n; k++) out.push(f); }); };
    volte((opz.frasi || FRASI).filter(function (f) { return !f.muta; }), 3); volte(FRASI_LUNGHE, 3); volte([AVVISO], 3); volte(ESCHE, 3); volte(opz.saluti || SALUTI, 3); volte(SALUTI_LUNGHI, 5);
    DOMANDE.forEach(function (q) { volte(q.d, 2); }); volte(SERVIZIO_LUNGHE, 2); volte(frasiParlate(), 1);
    return out;
  }
  // cerca la frase «tok» fra le parole; rende dove comincia e dove finisce (le parole sconosciute in mezzo si saltano)
  function cerca(parole, tok, da) {
    for (var i = da || 0; i < parole.length; i++) {
      if (parole[i].p !== tok[0]) continue;
      var j = i + 1, k = 1;
      while (k < tok.length && j < parole.length) { if (parole[j].p === tok[k]) { k++; j++; } else if (parole[j].w === "[unk]") j++; else break; }
      if (k === tok.length) return { da: i, a: j - 1 };
    }
    return null;
  }

  // =====================================================================================================================
  // 4. GLI ORECCHI (da voce/prova/index.html)
  // =====================================================================================================================
  var modelli = [], orecchi = [], grammatica = "", velocita = null, infoOrecchio = {};
  function indirizzo(rel) {
    var base = opz.radice || (QUI ? QUI.replace(/cassa\/[^\/]*$/, "") : "../");
    try { return new URL(rel, new URL(base, root.location ? root.location.href : undefined)).href; } catch (e) { return base + rel; }
  }
  function caricaPezzo(rel) {
    return new Promise(function (ok, no) {
      var s = doc.createElement("script"); s.src = indirizzo(rel); s.async = false;
      s.onload = ok; s.onerror = function () { no(new Error("manca " + rel)); };
      doc.head.appendChild(s);
    });
  }
  // Due motori uguali parola per parola. Quello veloce fa i conti quattro alla volta (sulla cassa quello di prima occupava un processore intero per orecchio: 0,95 secondi
  // di lavoro per ogni secondo di voce); serve un browser che conosca quelle istruzioni, dal 2023 in poi. Se manca, o se non si apre, si usa quello di prima.
  var MOTORE_PRIMA = "voce/motore/vosk.js?v=7", MOTORE_VELOCE = "voce/motore/vosk-veloce.js?v=1", motoreVeloce = null;
  function saCorrere() {
    try { return !opz.motoreDiPrima && !!root.WebAssembly && root.WebAssembly.validate(new Uint8Array(PROVA_ISTRUZIONI)); } catch (e) { return false; }
  }
  // (un programmino che usa una di quelle istruzioni: se il browser lo trova giusto, le conosce)
  var PROVA_ISTRUZIONI = [0, 97, 115, 109, 1, 0, 0, 0, 1, 8, 1, 96, 3, 123, 123, 123, 1, 123, 3, 2, 1, 0, 10, 13, 1, 11, 0, 32, 0, 32, 1, 32, 2, 253, 133, 2, 11];
  function caricaPezzi() {
    var c = Promise.resolve();
    function se(manca, rel) { if (manca) c = c.then(function () { return caricaPezzo(rel); }); }
    if (!opz.motore && !w.Vosk) {
      motoreVeloce = saCorrere();
      c = c.then(function () { return motoreVeloce ? caricaPezzo(MOTORE_VELOCE).catch(function () { motoreVeloce = false; return caricaPezzo(MOTORE_PRIMA); }) : caricaPezzo(MOTORE_PRIMA); });
    }
    se(!opz.senzaMicrofono && !w.DodiMic, "voce/microfono.js?v=8");
    se(!w.DodiLingua, "voce/prova/lingua.js?v=18");
    se(!w.DodiCervello, "voce/prova/cervello.js?v=40");
    // l'orecchio grande c'è solo nell'app nuova; se questi due non arrivano si va avanti col piccolo
    if ((w.DodiGrande || opz.leggero) && !w.DodiVicino) c = c.then(function () { return caricaPezzo("voce/prova/comuni.js?v=2").then(function () { return caricaPezzo("voce/prova/vicino.js?v=14"); }).catch(function () {}); });
    if (opz.leggero && !w.DodiLeggero) c = c.then(function () { return caricaPezzo("voce/prova/leggero.js?v=4").catch(function () {}); });
    return c.then(function () { L = w.DodiLingua; C = w.DodiCervello; if (!L || !C) throw new Error("mancano lingua.js o cervello.js"); });
  }
  function nuovoRiconoscitore(m, o) {
    var r = new m.KaldiRecognizer(HZ, grammatica);
    r.setWords(true);
    r.on("result", function (x) { if (o.rec === r) risposta(o, "finale", x); });
    r.on("partialresult", function (x) { if (o.rec === r) risposta(o, "parziale", x); });
    // (anche un errore è una risposta: se non lo si conta, da lì in poi le risposte finiscono al pezzo sbagliato)
    r.on("error", function (x) { infoOrecchio.errore = String(x && x.error).slice(0, 200); if (o.rec === r) { o.errori++; risposta(o, "errore", {}); } });
    return r;
  }
  function nuovoOrecchio(m) {
    var o = { m: m, rec: null, errori: 0, coda: [], sec: 0, lavoro: 0, ultimoRitorno: 0, uso: 0, fresco: true, natoA: nastro ? nastro.arrivati : 0, dato: 0 };
    o.rec = nuovoRiconoscitore(m, o);
    orecchi.push(o);
    return o;
  }
  function apriModello(suAvanzamento) {
    // Il secondo ascolto può usare il modello già aperto del primo. Un modello in più vuole 150 MB, e sulla cassa a volte non parte (30/12/2026, quattro volte di fila)
    if (opz.modelloDi) { var m0 = opz.modelloDi(); return m0 ? Promise.resolve(m0) : Promise.reject(new Error("il primo ascolto non è pronto")); }
    return new Promise(function (ok, no) {
      var V = opz.motore || w.Vosk, m, fatto = false;
      try { m = new V.Model(indirizzo(opz.modello || MODELLO), -1); } catch (e) { no(e); return; }
      if (suAvanzamento && m.addEventListener) m.addEventListener("avanzamento", function (ev) { suAvanzamento((ev && ev.detail) || {}); });
      m.on("error", function (x) { if (!fatto) { fatto = true; no(new Error(String((x && x.error) || "errore"))); } else infoOrecchio.errore = String(x && x.error); });
      m.on("load", function (x) { if (fatto) return; fatto = true; if (x && x.result) { modelli.push(m); ok(m); } else no(new Error("il modello non si apre")); });
    });
  }
  function camp(sec) { return Math.round(sec * HZ / PEZZETTO) * PEZZETTO; }
  function arretrato(o) { var t = 0; for (var k = 0; k < o.coda.length; k++) t += o.coda[k].sec; return t; }
  function ritardo() { var t = 0; for (var k = 0; k < orecchi.length; k++) t = Math.max(t, arretrato(orecchi[k])); return t; }
  // Da un ascolto solo a due: quello capito da un certo momento in poi veniva dalla somma di due voci. Si torna indietro a quel momento, si buttano parole e pezzi di dopo, e lo stesso suono si
  // riascolta dal lato giusto. r: campioni nel tempo di questo ascolto; torna da dove si riparte davvero (i blocchi sono interi)
  function riavvolgi(r) {
    if (!nastro) return null; r = Math.max(0, Math.min(nastro.arrivati, Math.floor(r / BLOCCO) * BLOCCO)); lasciaPezzi(); var t = r / HZ;
    function prima(q) { return (q.s + q.e) / 2 < t; }
    if (pul) { pul.salta = pul.fuori; pul.nAvanzo = 0; } nMucchio = 0; if (pompa) pompa.n = 0;
    nastro.audio = nastro.audio.filter(function (b) { return b.da < r; }); nastro.liv = nastro.liv.filter(function (q) { return q.s < r; }); nastro.timbri = nastro.timbri.filter(function (q) { return q.t < t; }); nastro.ore = nastro.ore.filter(function (q) { return q.t < t; });
    nastro.arrivati = nastro.entrati = r; nastro.tieni = r + 20 * HZ; nastro.fineUltimo = r; nastro.ultimaVoce = Math.min(nastro.ultimaVoce, r); nastro.ultimaFine = Math.min(nastro.ultimaFine, t); visto = Math.min(visto, t);
    parole = parole.filter(prima); if (attesa && attesa.e > t) attesa = null; if (precedente && precedente.e > t) precedente = null;
    if (!ord && chiuso && chiuso.fine > t) { ord = chiuso.ord; chiuso = null; ord.motivo = ord.perche = ""; avvisa("inizio", { id: ord.id, fonte: ord.fonte, sicurezza: arr(ord.sicurezza, 2), riaperto: true, frase: ord.frase }); }
    if (ord) { ord.parole = ord.parole.filter(prima); ord.conRighe = false; ord.saluto = ord.poi = null; delete ord.salutoVero; ord.ultimoUtile = Math.max(ord.da, Math.min(ord.ultimoUtile, t)); ultimoDisegno = 0; ultimoTesto = null; }
    return r;
  }
  function lasciaPezzi() {
    if (nastro.aperto) { var P = nastro.aperto; P.b = nastro.arrivati; P.vera = true; nastro.aperto = null; finaleA(P.o, P, true); }
    nastro.chiusure.forEach(function (Q) { finaleA(Q.o, Q, true); }); nastro.chiusure = []; nastro.lista = []; nastro.scaldo = null; nastro.fineUltimo = nastro.arrivati; nastro.cand = -1; nastro.tagliaOra = 0; nastro.ultimaDetta = nastro.ultimaTenuta = nastro.davanti = null;
  }
  // l'altro ascolto si ferma (è tornata una conversazione sola) o ricomincia da qui: quello che stava capendo non serve più
  function riposa() { if (!nastro) return; lasciaPezzi(); parole = []; attesa = precedente = null; if (!ord) archivia(); }
  // si sa già che da questa parte qualcuno ordina: l'ordine si apre al primo prodotto, anche se la frase della ragazza non si è sentita. Per un po' non si butta suono, anche se si è indietro
  function aspettaOrdine() { if (!nastro) return; attesa = { frase: { t: "(due insieme)", tok: [], dove: "", forte: false }, s: adesso(), e: adesso(), c: 1, liv: -120, punti: 0 }; nastro.tieni = nastro.arrivati + 20 * HZ; visto = adesso(); }

  function tuttoTornato() { for (var k = 0; k < orecchi.length; k++) if (orecchi[k].coda.length) return false; return true; }
  var conti = { dato: 0, lavoro: 0, buttati: 0, rifatti: 0, rotti: 0 }, previsti = 1;
  // Un orecchio può rompersi: il motore si ferma da solo («abort», visto sulla cassa il 28/12 alle 19:38 e il 29/12 alle 10:43) e da lì risponde solo errori. Quello che
  // stava ascoltando lo riprende un altro, dal suono degli ultimi 20 secondi, e intanto se ne accende uno nuovo. Prima si buttava l'ordine e restava un orecchio solo.
  function togliOrecchio(o) {
    if (o.rotto || !nastro) return; o.rotto = true; conti.rotti++; o.coda = [];
    var k = orecchi.indexOf(o), presi, q, suoi; if (k >= 0) orecchi.splice(k, 1);
    modelli = modelli.filter(function (m) { return m !== o.m; });
    if (opz.modelloDi) { if (opz.rotto) opz.rotto(o.m); }                              // il modello è dell'altro ascolto: lo dice a lui, che ne apre uno nuovo
    else try { o.m.worker.terminate(); } catch (e) { try { o.m.terminate(); } catch (e2) {} }
    if (!orecchi.length) { riparti(); return; }
    if (nastro.scaldo) { nastro.scaldo.chi = nastro.scaldo.chi.filter(function (c) { return c.o !== o; }); if (!nastro.scaldo.chi.length) nastro.scaldo = null; }
    suoi = nastro.lista.filter(function (P) { return P.o === o && !P.finito; });
    presi = nastro.chiusure.concat(nastro.aperto || []).filter(function (P) { return P.o !== o; }).map(function (P) { return P.o; });
    q = orecchi.filter(function (y) { return presi.indexOf(y) < 0; }).sort(function (a, b) { return arretrato(a) - arretrato(b); })[0];
    if (nastro.ultimoOrecchio === o) nastro.ultimoOrecchio = q || null;
    suoi.forEach(function (P) {
      P.sec0 = null; P.parole = []; P.parziale = ""; P.senzaTempi = "";
      if (!q) { P.finito = true; nastro.chiusure = nastro.chiusure.filter(function (y) { return y !== P; }); if (nastro.aperto === P) { P.b = nastro.arrivati; nastro.aperto = null; nastro.fineUltimo = nastro.arrivati; } return; }
      P.o = q; P.dato = Math.max(P.da, nastro.audio.length ? nastro.audio[0].da : P.da); P.t0 = P.dato / HZ;
      if (P === nastro.aperto) porta(P, nastro.arrivati);
      else { porta(P, Math.min(P.fino, nastro.arrivati)); if (nastro.chiusure.indexOf(P) < 0) finaleA(q, P, false); }
    });
    if (!q && suoi.length) assembla();
    rimetti();
  }
  // un orecchio in più, se ne manca uno
  function rimetti() {
    if (opz.senzaRiparti || opz.modelloDi) return;
    apriModello().then(function (m) {
      if (acceso && nastro && orecchi.length < previsti) { nuovoOrecchio(m); return; }
      modelli = modelli.filter(function (y) { return y !== m; }); try { m.worker.terminate(); } catch (e) { try { m.terminate(); } catch (e2) {} }
    }, function () {});
  }
  function daiA(o, x, P) {
    if (!x.length) return;
    if (P.sec0 == null) P.sec0 = o.sec;
    o.rec.acceptWaveformFloat(x, HZ);
    o.fresco = false;
    o.coda.push({ p: P, fine: false, sec: x.length / HZ, t: orologio(), fino: P.da == null ? null : (P.portato = (P.portato == null ? P.da : P.portato) + x.length) });      // (fino: vedi contaTel)
    o.sec += x.length / HZ; o.dato += x.length / HZ; conti.dato += x.length / HZ;
  }
  // chiude la frase del pezzo: «a caldo» l'orecchio tiene quello che ha imparato della voce; «a freddo» riparte da zero
  function finaleA(o, P, freddo) {
    if (P.sec0 == null) P.sec0 = o.sec;
    if (freddo) { daiA(o, new Float32Array(PEZZETTO), P); o.rec.retrieveFinalResult(); o.fresco = true; }
    else o.m.postMessage({ action: "retrieveFinalResult", recognizerId: o.rec.id, caldo: true });
    o.coda.push({ p: P, fine: true, sec: 0, t: orologio(), fino: P.portato == null ? null : P.portato });
  }
  function finto() { return { scaldo: true, t0: 0, sec0: null, parole: [], parziale: "", senzaTempi: "" }; }
  function rinfresca() { orecchi.forEach(function (o) { if (!o.fresco) finaleA(o, finto(), true); }); }
  // Ogni tanto l'orecchio si rifà da capo: il motore non restituisce mai la memoria presa, così invece resta sempre quella.
  function ricrea(o) {
    var vecchio = o.rec;
    o.rec = nuovoRiconoscitore(o.m, o); o.sec = 0; o.fresco = true; o.natoA = nastro.arrivati; conti.rifatti++;
    try { vecchio.remove(); } catch (e) {}
  }

  // ---------- la prova di velocità (con la frase finta di voce/prova/campione.wav) ----------
  function leggiWav(buf) {
    var v = new DataView(buf), pos = 12, sr = HZ, pcm = null;
    while (pos + 8 <= v.byteLength) {
      var id = String.fromCharCode(v.getUint8(pos), v.getUint8(pos + 1), v.getUint8(pos + 2), v.getUint8(pos + 3)), len = v.getUint32(pos + 4, true);
      if (id === "fmt ") sr = v.getUint32(pos + 12, true);
      if (id === "data") { pcm = new Int16Array(buf.slice(pos + 8, pos + 8 + Math.min(len, v.byteLength - pos - 8) - (len % 2))); break; }
      pos += 8 + len + (len % 2);
    }
    if (!pcm) throw new Error("campione non valido");
    var f = new Float32Array(pcm.length);
    for (var i = 0; i < pcm.length; i++) f[i] = pcm[i] / 32768;
    return { sr: sr, x: f };
  }
  function provaVelocita(o) {
    if (opz.velocita != null) return Promise.resolve(opz.velocita);
    return root.fetch(indirizzo("voce/prova/campione.wav")).then(function (r) { if (!r.ok) throw new Error("campione " + r.status); return r.arrayBuffer(); }).then(function (buf) {
      var c = leggiWav(buf), P = finto();
      return new Promise(function (ok) {
        var t0 = null, guardia = setTimeout(function () { P.quandoFine = null; ok(null); }, 90000);
        P.quandoPrimo = function () { if (t0 == null) t0 = orologio(); };
        P.quandoFine = function () { clearTimeout(guardia); ok(arr(((orologio() - t0) / 1000) / Math.max(0.5, c.x.length / c.sr - SEC_BLOCCO), 2)); };
        for (var i = 0; i < c.x.length; i += BLOCCO) daiA(o, c.x.subarray(i, Math.min(i + BLOCCO, c.x.length)), P);
        finaleA(o, P, true);
      });
    }).catch(function () { return null; });
  }

  // =====================================================================================================================
  // 5. L'AUDIO DIVISO IN PEZZI (da voce/prova/index.html, con una differenza: qui il nastro dura tutta la sera, quindi si butta la coda)
  // =====================================================================================================================
  var nastro = null, cavo = { su: false, giu: null, da: 0, fine: null, aperta: -1, tratti: [] };
  function nuovoNastro() {
    return { lista: [], aperto: null, chiusure: [], arrivati: 0, ultimaVoce: -1e9, fineUltimo: 0, cand: -1, audio: [], liv: [], ultimaFine: -1, giri: 0, n: 0, forzati: 0,
      scaldo: null, daScaldare: true, tagliaOra: 0, ultimaTenuta: null, ultimoOrecchio: null, entrati: 0, timbri: [], ore: [] };
  }
  function audioTra(a, b, crudo) {
    var out = new Float32Array(Math.max(0, b - a));
    for (var k = 0; k < nastro.audio.length; k++) {
      var bl = nastro.audio[k], da = Math.max(a, bl.da), fino = Math.min(b, bl.da + bl.x.length);
      if (fino > da) out.set((crudo && bl.c || bl.x).subarray(da - bl.da, fino - bl.da), da - a);
    }
    return out;
  }
  function porta(P, fino) {
    if (fino <= P.dato) return;
    var x = audioTra(P.dato, fino);
    for (var i = 0; i < x.length; i += BLOCCO) daiA(P.o, x.subarray(i, Math.min(i + BLOCCO, x.length)), P);
    P.dato = fino;
  }
  // Se chi ha ascoltato fin qui tiene il passo, continua lui: conosce già la voce e il rumore, e non ci sono giunte. Passare il suono da un orecchio
  // all'altro ogni pochi secondi, col rumore della cappa, costava 8 righe su 85 (prove del 29/12). Gli altri entrano solo se resta indietro.
  function tieneIlPasso(o) { return !!o && arretrato(o) < U_INDIETRO; }
  function scegliOrecchio() {
    var suo = nastro.ultimoOrecchio;
    if (tieneIlPasso(suo)) {
      for (var k = nastro.chiusure.length - 1; k >= 0; k--) if (nastro.chiusure[k].o === suo) { var Q = nastro.chiusure.splice(k, 1)[0]; porta(Q, Math.min(Q.fino, nastro.arrivati)); finaleA(suo, Q, Q.vera && !ord); }
      if (!nastro.aperto || nastro.aperto.o !== suo) { suo.uso = ++nastro.giri; return suo; }
    }
    var presi = nastro.chiusure.map(function (P) { return P.o; });
    if (nastro.aperto) presi.push(nastro.aperto.o);
    var liberi = orecchi.filter(function (o) { return presi.indexOf(o) < 0; });
    if (!liberi.length) {        // tutti impegnati: il pezzo che sta chiudendo da più tempo finisce subito, con l'audio che ha
      var P = nastro.chiusure.shift();
      porta(P, Math.min(P.fino, nastro.arrivati)); finaleA(P.o, P, false);
      liberi = [P.o];
    }
    liberi.sort(function (a, b) { return (arretrato(a) - arretrato(b)) || (a.uso - b.uso); });
    liberi[0].uso = ++nastro.giri;
    return liberi[0];
  }
  function apriPezzo(a, forzato, voce) {
    var prima = nastro.ultimoOrecchio, o = scegliOrecchio(), altro = !!prima && prima !== o; nastro.ultimoOrecchio = o;
    if (nastro.scaldo) {
      for (var k = nastro.scaldo.chi.length - 1; k >= 0; k--) if (nastro.scaldo.chi[k].o === o) { finaleA(o, nastro.scaldo.chi[k].P, false); nastro.scaldo.chi.splice(k, 1); }
      if (!nastro.scaldo.chi.length) nastro.scaldo = null;
    }
    var da = Math.max(0, forzato && altro ? a - camp(P_PRIMA) : a);
    if (nastro.audio.length && da < nastro.audio[0].da) da = nastro.audio[0].da;
    var P = { n: nastro.n++, a: a, b: null, da: da, t0: da / HZ, dato: da, o: o, forzato: forzato, daAltro: forzato && altro, aAltro: false, vera: false, fino: 0, sec0: null, parole: [], parziale: "", senzaTempi: "", finito: false };
    nastro.lista.push(P); nastro.aperto = P; nastro.tagliaOra = 0;
    P.voce = voce == null ? a : voce;      // (dove comincia la voce: il pezzo parte fino a P_PRE secondi prima)
    var rT = cavo.tratti[cavo.tratti.length - 1]; if (rT && (rT.a == null || da / HZ < rT.a)) P.tel = [{ r: rT, da: 0, a: null, chiuso: false }];      // (nato durante una telefonata: vedi contaTel)
    if (forzato) nastro.forzati++;
    if (nastro.daScaldare && ord && orecchi.length > 1) {    // comincia un ordine: gli altri orecchi ne ascoltano il primo secondo per prendere le misure
      nastro.daScaldare = false;
      nastro.scaldo = { P0: P, fino: da + camp(P_PRE + P_SCALDA), chi: [] };
      // (non chi sta ancora finendo il suo pezzo: il suo «finale» finiva alla prova e la frase del cliente spariva. Visto in cassa il 28/12, con tre orecchi)
      orecchi.forEach(function (q) { if (q !== o && !nastro.chiusure.some(function (Q) { return Q.o === q; })) nastro.scaldo.chi.push({ o: q, dato: da, P: finto() }); });
    }
  }
  function scalda() {
    var sc = nastro.scaldo, P0 = sc.P0;
    var fino = Math.min(sc.fino, nastro.arrivati, P0.b != null ? P0.b : Infinity);
    sc.chi.forEach(function (c) {
      if (fino <= c.dato) return;
      var x = audioTra(c.dato, fino);
      for (var i = 0; i < x.length; i += BLOCCO) daiA(c.o, x.subarray(i, Math.min(i + BLOCCO, x.length)), c.P);
      c.dato = fino;
    });
    if (fino >= sc.fino || (P0.b != null && fino >= P0.b)) { sc.chi.forEach(function (c) { finaleA(c.o, c.P, false); }); nastro.scaldo = null; }
  }
  function chiudiPezzo(b, vera) {
    var P = nastro.aperto;
    // taglio a forza: se l'orecchio tiene il passo continua lui, da dove era, e non serve accavallare il suono
    P.aAltro = !vera && orecchi.length > 1 && !tieneIlPasso(P.o);
    // (con un orecchio solo il taglio a forza non accavalla l'audio: l'orecchio continua da dove era)
    P.b = b; P.vera = vera; P.fino = b + (vera || P.aAltro ? camp(P_DOPO) : 0);
    nastro.aperto = null; nastro.chiusure.push(P); nastro.fineUltimo = b;
    // dentro un ordine, se la frase è lunga e lui è libero, non si aspetta nemmeno che abbia finito quello piccolo. Le altre aspettano di sapere che cosa c'è dentro (serveForte)
    if ((ord || attesa) && (b - P.a) / HZ >= F_LUNGA && conGrande() && arretratoGrande() < 0.5) chiediForte(P);
  }
  function puntoPiuBasso(da, a) {
    var meglio = null;
    for (var k = Math.max(0, nastro.liv.length - 420); k < nastro.liv.length; k++) { var q = nastro.liv[k]; if (q.s >= da && q.s < a && (!meglio || q.l < meglio.l)) meglio = q; }
    return meglio ? meglio.s : da;
  }
  function suPezzi(x, lv, crudo) {
    var t0 = nastro.arrivati, TMIN = P_TMIN, TMAX = P_TMAX;
    if (orecchi.length === 1 || (nastro.aperto && tieneIlPasso(nastro.aperto.o))) { TMIN = U_TMIN; TMAX = U_TMAX; }
    if ((ord || attesa) && conGrande()) { TMIN = Math.min(TMIN, 6); TMAX = Math.min(TMAX, 9); }      // al grande frasi non troppo lunghe: finché non finiscono non può cominciare
    nastro.audio.push({ da: t0, x: x, c: crudo });
    while (nastro.audio.length > 80) nastro.audio.shift();           // circa 20 secondi, poi l'audio non c'è più
    nastro.arrivati = t0 + x.length;
    // La sala prima del servizio (29/12/2026, dalle 11:16): il fondo va su e giù e un pezzo non si chiudeva mai, l'orecchio ascoltava 60 secondi su 60 e restava indietro di 8;
    // poi buttava anche le frasi buone. Chi resta indietro diventa più severo: lascia perdere i suoni deboli finché non si rimette in pari (dentro un ordine meno). Mai sopra i
    // -50 dB: lì, col volume che si sistema da solo, c'è una voce vicina
    var dietro = nastro.arrivati < nastro.tieni ? 0 : ritardo(), severo = ord || attesa ? Math.max(0, Math.min(8, (dietro - 3) * 2)) : Math.max(0, Math.min(14, (dietro - 1.5) * 3)), soglia = Math.max(rumore + P_VOCE, Math.min(rumore + P_VOCE + severo, -50));
    for (var k = 0; k < lv.length; k++) {
      var sp = t0 + k * PEZZETTO, ep = sp + PEZZETTO, taglio = -1;
      nastro.liv.push({ s: sp, l: lv[k], c: crudi[k], g: alzato || 0 });
      if (nastro.liv.length > 1400) nastro.liv.shift();         // 45 secondi
      if (lv[k] > soglia && lv[k] > -75) {
        if (!nastro.aperto) { nastro.cand = -1; apriPezzo(Math.max(nastro.fineUltimo, sp - camp(P_PRE)), false, sp); }
        else if (nastro.cand >= 0) {
          taglio = Math.floor((nastro.cand + sp) / 2 / PEZZETTO) * PEZZETTO; nastro.cand = -1;
          if (taglio > nastro.aperto.a) { chiudiPezzo(taglio, false); apriPezzo(taglio, true); }
        }
        nastro.ultimaVoce = ep;
      }
      var P = nastro.aperto;
      if (!P) { nastro.tagliaOra = 0; continue; }
      if (ep - nastro.ultimaVoce >= camp(P_CHIUDE)) {
        chiudiPezzo(Math.max(P.a + PEZZETTO, Math.min(ep, nastro.ultimaVoce + camp(P_CODA))), true); nastro.cand = -1; nastro.tagliaOra = 0;
      } else if (sp - P.a >= camp(TMIN) || nastro.tagliaOra) {
        if (lv[k] <= rumore + P_QUIETO) { if (nastro.cand < 0) nastro.cand = sp; }
        else if (nastro.cand < 0 && (sp - P.a >= camp(TMAX) || (nastro.tagliaOra && sp - nastro.tagliaOra >= camp(0.9)))) {
          // nessun attimo quieto: si taglia nel punto più basso
          taglio = puntoPiuBasso(nastro.tagliaOra ? Math.max(P.a + PEZZETTO, nastro.tagliaOra - camp(0.25)) : P.a + camp(TMIN), ep);
          if (taglio > P.a) { chiudiPezzo(taglio, false); apriPezzo(taglio, true); }
        }
      }
    }
    if (nastro.aperto) porta(nastro.aperto, nastro.arrivati);
    if (nastro.scaldo) scalda();
    var restano = [];
    nastro.chiusure.forEach(function (Q) {
      porta(Q, Math.min(Q.fino, nastro.arrivati));
      // Fuori da un ordine l'orecchio riparte da zero a ogni pausa vera: chi parla dopo è un'altra persona (provato il 19/12: tenerlo «caldo» peggiora)
      if (Q.dato >= Q.fino) finaleA(Q.o, Q, Q.vera && !ord); else restano.push(Q);
    });
    nastro.chiusure = restano;
  }
  function risposta(o, tipo, x) {
    var adesso = orologio(), m = o.coda.shift();
    if (!m) return;
    var fatica = adesso - Math.max(m.t, o.ultimoRitorno);
    o.lavoro += fatica; conti.lavoro += fatica / 1000; o.ultimoRitorno = adesso; ultimaRisposta = adesso;
    if (tipo === "errore" && o.errori >= 3) { togliOrecchio(o); return; }
    var P = m.p, r = (x && x.result) || {};
    if (P.quandoPrimo) P.quandoPrimo();
    if (tipo !== "errore") o.errori = 0;
    if (tipo === "finale") {
      var pp = r.result || [];
      for (var k = 0; k < pp.length; k++) P.parole.push({ s: P.t0 + (pp[k].start - P.sec0), e: P.t0 + (pp[k].end - P.sec0), w: pp[k].word, c: pp[k].conf == null ? 1 : pp[k].conf });
      if (!pp.length && r.text) P.senzaTempi += (P.senzaTempi ? " " : "") + r.text;
      P.parziale = "";
    } else P.parziale = r.partial || "";
    if (P.tel) contaTel(P, m.fino, tipo === "finale");
    if (m.fine) { P.finito = true; if (P.quandoFine) P.quandoFine(); }
    if (P.scaldo || !nastro) return;
    if (m.fine) assembla();
    else suParziale(P);
  }
  // mette in fila le parole dei pezzi finiti, in ordine (le regole ai tagli sono quelle della prova comanda)
  function assembla() {
    while (nastro.lista.length && nastro.lista[0].finito && !aspettaForte(nastro.lista[0])) {
      var P = nastro.lista.shift(), primaTenuta = true, nuove = [], giaDetto = nastro.ultimaFine, ultimaPrima = nastro.ultimaDetta;
      var limite = P.b / HZ + P_DOPO - P_MARGINE, inizio = (P.daAltro ? P.da : P.a) / HZ;
      if (P.senzaTempi && !P.parole.length) P.senzaTempi.split(" ").forEach(function (q, j) { P.parole.push({ s: P.a / HZ + 0.001 * j, e: P.a / HZ + 0.001 * j, w: q, c: 0.5, finta: true }); });
      P.parole.sort(function (a, b) { return a.s - b.s; });
      for (var k = 0; k < P.parole.length; k++) {
        var q = P.parole[k], mezzo = (q.s + q.e) / 2;
        if (!q.finta) {
          if (P.aAltro && !(q.e <= limite)) continue;
          if (mezzo <= nastro.ultimaFine || mezzo < inizio - (P.daAltro ? 0 : 0.35)) continue;
          if (P.daAltro && primaTenuta && nastro.ultimaTenuta && nastro.ultimaTenuta.w === q.w && q.s < nastro.ultimaFine + 0.2) continue;
        }
        q.p = piana(q.w); nuove.push(q); nastro.ultimaTenuta = q; primaTenuta = false;
        if (q.e > nastro.ultimaFine) nastro.ultimaFine = q.e;
      }
      nastro.piccole = (nastro.piccole || []).concat(nuove.map(function (y) { return { w: y.w, p: y.p, s: y.s, e: y.e, c: y.c }; })).slice(-40);
      suPezzoFinito(P, conForte(P, nuove, giaDetto, ultimaPrima)); if (P.forte && P.forte.coda) rileggiCoda(P.forte.coda);
    }
  }
  // ---------- le frasi rilette dall'orecchio grande (punto 0c) ----------
  // Capisce molto meglio se sente anche quello che è stato detto prima: davanti a ogni frase gli si ridanno i sei secondi di prima, veri, e si tengono solo le parole nuove. Prove del 29/12/2026 nel vivavoce brutto:
  // frase da sola 28 ordini giusti su 41, coi sei secondi 36, e con l'aiuto dell'orecchio piccolo (vicino.js) 37. Se la cassa è lenta se ne ridanno meno. Se prima c'è stato un silenzio lungo, a una frase corta si rimette
  // davanti la fine dell'ultima cosa detta: da sola può sembrargli un'altra lingua («tre pugliesi» -> russo).
  var F_BORDO = 0.3, F_PRIMA = 6, F_PRIMA_L = 2, F_MIRA = 5, F_LUNGA = 2.5, F_DAVANTI = 4, F_CORTA = 3.5, F_VUOTO = 0.25, F_SCADE = 2500;
  // sec: quanto è lunga la frase. Si sta dentro i 5 secondi fra quando finisce e quando è scritta: più lui è lento, o ha già frasi in coda, meno discorso di prima gli si ridà
  function quantoPrima(sec) { var v = passoGrande(), M = opz.primaMax == null ? (GRANDE.chi === "leggero" ? F_PRIMA_L : F_PRIMA) : opz.primaMax; return Math.max(sec < 1.5 ? Math.min(2, M) : Math.min(1.2, M), Math.min(M, (F_MIRA - arretratoGrande()) / v - sec - 0.6)); }
  function conGrande() { return opz.grande !== false && grandePronto() && !(orologio() < GRANDE.fermoFino); }
  // Se la cassa è troppo occupata per lui (5 frasi in ritardo su 12) si mette da parte per due minuti: meglio quello piccolo subito che aspettare per niente
  function comeAndata(bene) {
    var E = GRANDE.esiti; E.push(bene ? 0 : 1); if (E.length > 12) E.shift(); if (!bene) GRANDE.conti.perse++;
    if (E.length === 12 && E.reduce(function (a, b) { return a + b; }, 0) >= 5) { GRANDE.fermoFino = orologio() + 120000; GRANDE.esiti = []; GRANDE.conti.soste++; }
  }
  function chiediForte(P) {
    if (P.forte || !conGrande() || P.b == null) return;
    // (il banco ha la precedenza: le frasi della telefonata non sono dell'ordine del banco. Non si rileggono: così non restano in testa a chi rilegge la frase dopo)
    if (bancoFiltra(ord) && cavo.tratti.length && trattoDi(ord, (P.voce == null ? P.a : P.voce) / HZ, 0)) { P.forte = { stato: "no" }; return; }
    var f = P.forte = { stato: "chiesto", t: orologio() };
    f.scade = f.t + 2 * F_SCADE + 1000 * (arretratoGrande() + 1.8 * passoGrande() * ((P.b - P.a) / HZ + F_PRIMA));
    chiediDavvero(P, f);
  }
  // Da dove si può riascoltare: non prima del suono che c'è ancora. Con un ordine del banco aperto, non dentro la telefonata finita prima di questo pezzo; e per
  // l'ordine del telefono aperto al posto di quello del banco, non prima della telefonata. Se no chi rilegge sente anche l'altro, e le parole passano di là
  function primoSuono(P) {
    var p = nastro.audio.length ? nastro.audio[0].da : P.a, v = P.voce == null ? P.a : P.voce, i, r;
    if (bancoFiltra(ord)) { for (i = cavo.tratti.length - 1; i >= 0; i--) { r = cavo.tratti[i]; if (r.a != null && r.da > ord.da + 3 && camp(r.a) <= v + camp(0.05)) { p = Math.max(p, camp(r.a)); break; } } }
    else if (ord && ord.dopoBanco) p = Math.max(p, camp(ord.da));
    return p;
  }
  function chiediDavvero(P, f) {
    var primo = primoSuono(P), orlo = camp(P.vera ? F_BORDO : 0.05), da = Math.max(primo, P.a - (P.forzato ? camp(0.05) : camp(F_BORDO))), a = Math.min(nastro.arrivati, P.b + orlo), prima = quantoPrima((a - da) / HZ), coda = arretratoGrande(), d = nastro.davanti, salto, x, y, ctx;
    if (a - da < HZ * 0.35) { f.stato = "no"; return; }
    x = audioTra(da, a, true);
    if (d && prima > 0.05 && x.length < F_CORTA * HZ && da / HZ - d.t > prima - 1.5 && da / HZ - d.t < 30) { salto = d.x.length + camp(F_VUOTO); y = new Float32Array(salto + x.length); y.set(d.x, 0); y.set(x, salto); ctx = { da: d.t - d.x.length / HZ, lungo: d.x.length / HZ, intero: !!d.intero }; }
    else { salto = da - Math.max(primo, da - camp(prima)); y = audioTra(da - salto, a, true); ctx = { da: (da - salto) / HZ, lungo: salto / HZ, intero: false }; }
    nastro.davanti = { x: x.slice(Math.max(0, x.length - F_DAVANTI * HZ)), t: a / HZ, intero: x.length <= F_DAVANTI * HZ }; f.stato = "chiesto"; f.t = orologio(); f.scade = f.t + F_SCADE + 1000 * (coda + 1.8 * passoGrande() * (y.length / HZ + 0.6));
    var id = chiediGrande(y, function (r) {
      if (!nastro || P.forte !== f || f.stato !== "chiesto") return;
      var ms = orologio() - f.t, K = GRANDE.conti; K.tornate++; comeAndata(true); K.sec += y.length / HZ; K.ms += ms; if (ms > K.piuLenta) K.piuLenta = ms; f.ms = Math.round(ms);
      f.stato = "tornato"; f.parole = r.errore || !r.p ? null : paroleForti(r, salto / HZ, da / HZ, P); if (f.parole && !f.parole.straniera && ctx.lungo > 0.6) f.coda = codaRiletta(r, ctx); if (opz.traccia && r.p && r.p.length) spiaForte(r, f, P, salto / HZ, da / HZ); assembla();
    }, function () { return root.DodiVicino.suggerite ? root.DodiVicino.suggerite(P.parole) : []; });
    if (!id) f.stato = "no"; else if (opz.confronta && GRANDE.chi === "leggero") anchePerApp(y, function (r) { f.app = r.errore || !r.p ? "?" : paroleForti(r, salto / HZ, da / HZ, P).parole.map(function (q) { return q.w; }).join(" "); });
  }
  // ---------- la frase di prima, sentita una seconda volta ----------
  // Davanti a ogni frase gli si ridanno i due secondi di prima: quelle parole le scrive un'altra volta, e adesso sa anche cosa viene dopo. Spesso è la volta buona: «in anna, una porzione» -> «i nuggets, una porzione»,
  // «speck i zola in una patatina» -> «speck zola e una contadina» (telefonate del Mac sulla cassa, 30/12/2026). Il contesto però comincia dove capita: la prima parola può essere tagliata a metà.
  function codaRiletta(r, ctx) {
    var q = { p: [], s: [], d: [] }, c = [], k, g, w, dopo = ctx.da + ctx.lungo;
    for (k = 0; k < r.p.length && r.s[k] < ctx.lungo - 0.04; k++) { q.p.push(r.p[k]); q.s.push(ctx.da + r.s[k]); q.d.push(r.d ? r.d[k] : 0.08); c.push(r.c && r.c[k] != null ? r.c[k] : null); }
    if (k < r.p.length && !/^[\s\u2581]/.test(r.p[k])) while (q.p.length) { w = q.p.pop(); q.s.pop(); q.d.pop(); c.pop(); if (/^[\s\u2581]/.test(w)) break; }      // la parola a cavallo
    if (!ctx.intero && q.p.length) { q.p.shift(); q.s.shift(); q.d.shift(); while (q.p.length && !/^[\s\u2581]/.test(q.p[0])) { q.p.shift(); q.s.shift(); q.d.shift(); } }
    if (!q.p.length) return null;
    g = root.DodiVicino.parole(q, (nastro.piccole || []).filter(function (x) { var m = (x.s + x.e) / 2; return m > ctx.da && m < dopo; })); if (!g.parole.length || g.straniera) return null;
    copriCognomi(g); return { parole: g.parole, da: ctx.da, a: dopo, intero: ctx.intero };
  }
  function testoDi(pp) { return pp.map(function (q, k) { var y = pp[k + 1]; return q.w + (y && (q.pausa || y.s - q.e >= P_PAUSA) ? " |" : ""); }).join(" "); }
  function rileggiCoda(K) {
    if (root.DODI_CODA === 0 || !root.DodiVicino.rilettura) return;
    // (il banco ha la precedenza: quello che la rilettura ha sentito durante la telefonata non è dell'ordine del banco, e quello detto al banco prima della
    // telefonata non è dell'ordine del telefono aperto al suo posto)
    if (ord && K && K.parole && ((bancoFiltra(ord) && cavo.tratti.length) || ord.dopoBanco)) {
      var bf = bancoFiltra(ord), kp = K.parole.filter(function (q) { var mq = (q.s + q.e) / 2; return bf ? !trattoDella(ord, q) : mq > ord.da; });
      if (!kp.length) return; if (kp.length !== K.parole.length) K = { parole: kp, da: K.da, a: K.a, intero: K.intero };
    }
    var V = ord ? ord.parole : parole, qui = [], i, m;      // (vale anche prima che l'ordine si apra: «vorrei tre e mezz'ora» era «tre mezzi metri», e quelle parole entrano nell'ordine quando si apre)
    for (i = 0; i < V.length; i++) { m = (V[i].s + V[i].e) / 2; if (m > K.da - (K.intero ? 0.3 : 0.05) && m < K.a + 0.05) qui.push(i); }
    if (!qui.length || !qui.every(function (x) { return V[x].grande && !V[x].messa; }) || qui[qui.length - 1] - qui[0] !== qui.length - 1) return;
    var primo = qui[0], base = null, vecchie = qui.map(function (x) { return V[x]; });
    function pronte(n, prima) { var l = grandi({ parole: n.map(function (q) { return { w: q.w, p: q.p, s: Math.min(q.s, K.a - 0.02), e: Math.min(q.e, K.a), c: q.c, pausa: q.pausa, domanda: q.domanda, trovata: q.trovata, fisso: true }; }) }); l[l.length - 1].pausa = prima[prima.length - 1].pausa; return l; }
    root.DodiVicino.rilettura(vecchie, K.parole, K.intero, function (da, a, n) {
      if (base == null) base = voto(testoDi(V)); return [base, voto(testoDi(V.slice(0, primo + da).concat(pronte(n, vecchie.slice(da, a)), V.slice(primo + a))))];
    }, (nastro.piccole || []).filter(function (x) { return x.e > K.da - 0.5 && x.s < K.a + 0.5; })).forEach(function (x) {
      var n = pronte(x.parole, x.prima); if (opz.traccia) opz.traccia({ coda: [x.prima.map(function (q) { return q.w; }).join(" "), copriNomi(n.map(function (q) { return q.w; }).join(" "))], voti: x.voti, da: arr(K.da, 1) });
      n.forEach(suonoDi); GRANDE.conti.code = (GRANDE.conti.code || 0) + 1; V = V.slice(0, primo + x.da).concat(n, V.slice(primo + x.a));
      if (!ord) { parole = V; return; }
      ord.parole = V; ord.conRighe = false; ultimoDisegno = 0; ultimoTesto = null; guardaDentro(); V = ord ? ord.parole : parole;
    });
  }
  // Di notte, nelle prove: quello che ha scritto davvero, coi tempi dell'ultima parola e dove finiva il pezzo. Serve a capire perché a volte la coda di una frase sparisce
  function spiaForte(r, f, P, salto, da) { try { opz.traccia({ grezzo: copriNomi(r.p.join("").replace(/\u2581/g, " ").toLowerCase().replace(/[.,:;!?]/g, "").trim()), usato: copriNomi(f.parole.parole.map(function (q) { return q.w; }).join(" ")), da: arr(P.a / HZ, 1), a: arr(P.b / HZ, 1), primo: arr(r.s[0] - salto + da, 1), ultimo: arr(r.s[r.s.length - 1] - salto + da, 1), prima: arr(salto, 1), vera: !!P.vera, ms: f.ms }); } catch (e) {} }
  // Il leggero scrive la stessa frase in cinque modi, dal più probabile in giù. Se il primo non si capisce e il secondo è quasi uguale di suono ed è un ordine, vale il secondo.
  // Prove del 30/12/2026 su 378 frasi del menù: 295 giuste con una lettura sola, 312 scegliendo fra cinque; prodotti inventati nelle chiacchiere 14 su 480 invece di 12
  var PESO_SENSO = 2, voti = {}, quantiVoti = 0;
  function voto(t) {
    if (voti[t] != null) return voti[t]; if (++quantiVoti > 600) { voti = {}; quantiVoti = 0; }
    var c, v = 0; try { c = C.capisci(t, {}); } catch (e) { return (voti[t] = -9); }
    c.righe.forEach(function (x) { if (x.cat === "menu") return; v += x.qtaDetta || x.gusti ? 1 : 0.4; if (x.dubbio) v -= 0.6; });
    if (c.ora) v += 0.7; if (c.nome) v += 0.3; return (voti[t] = v - 0.5 * (c.nonCapito || []).length);
  }
  function paroleForti(r, salto, da, P) {
    var L = [r].concat(r.altre || []).slice(0, 5), g, meglio = null, k, x, s;
    for (k = 0; k < L.length; k++) {
      if (k && (!L[k].p || !L[k].p.length)) continue; x = unaLettura(L[k], salto, da, P); if (L.length < 2) { g = x; break; }
      s = PESO_SENSO * voto(x.parole.map(function (q) { return q.w + (q.pausa ? " |" : ""); }).join(" ").replace(/( \|)+$/, "")) + (L[k].lp || 0) - (r.lp || 0); if (meglio == null || s > meglio + 1e-6) { meglio = s; g = x; if (k) GRANDE.conti.seconde = (GRANDE.conti.seconde || 0) + 1; }
    }
    copriCognomi(g); return g;
  }
  // quello che non è menù, servizio o italiano comune può essere un cognome: nel diario va coperto. Lo stesso le maiuscole in mezzo alla frase, e quello che viene dopo «a nome»
  var DA_BANCO = /^(?:baby|asporto|bibit[ae]|prepar[iao]|prepariamo|preparate|prenot[ao]|prenotare|ordin[aei]|ordinare|ritir[aoi]|ritirare|passo|passiamo|squacquerone|gustos[ae]|abbiamo|avete|avevo|altr[aoei]|informazion[ei]|annullare|aggiungere|cambiare|dimmi|dica|pronto|pront[ae])$/;
  function copriCognomi(g) {
    var v = 9; g.parole.forEach(function (y) { y.p = piana(y.w); if (y.p === "nome" || y.p === "chiamo" || /^signor/.test(y.p)) v = 0; else v++; var b = y.p.replace(/^[a-z]{1,5}'(?=[a-z]{3})/, ""); if (DA_BANCO.test(b)) return; if (!root.DodiVicino.nota(y.w) && !(b !== y.p && root.DodiVicino.nota(b)) && (y.nome || v <= 2 || !(root.DodiVicino.comune(y.w) || b !== y.p && root.DodiVicino.comune(b)))) { if (!COPERTI[y.p]) { if (++quantiCoperti > 800) { COPERTI = {}; quantiCoperti = 0; } COPERTI[y.p] = 1; } } });
  }
  function unaLettura(r, salto, da, P) {
    var q = { p: [], s: [], d: [] }, k, g, dalla = -1, gia = nastro.ultimaFine;
    // Dove comincia il nuovo. Con lui si riascoltano anche i due secondi di prima: se lì c'è l'ultima parola già scritta, il nuovo è tutto quello che viene dopo, qualunque tempo gli abbia dato
    // («volevo ordinare tre | pizze e un panino»: «pizze» restava fuori da tutte e due le frasi, 30/12/2026)
    var u = nastro.ultimaDetta; if (salto && u && u.p && !u.finta) {
      var tu = u.s - da + salto, par = [], meglio = 0.6; for (k = 0; k < r.p.length; k++) { if (/^[\s\u2581]/.test(r.p[k]) || !par.length) par.push({ k: k, t: "", s: r.s[k] }); par[par.length - 1].t += r.p[k]; }
      par.forEach(function (x, j) { if (piana(x.t).replace(/[\u2581\s.,:;!?\u2026]/g, "") === u.p && Math.abs(x.s - tu) <= meglio) { meglio = Math.abs(x.s - tu); dalla = j + 1 < par.length ? par[j + 1].k : r.p.length; } });
    }
    // la coda di una parola cominciata prima («pu|re») non è una parola nuova
    for (k = 0; k < r.p.length; k++) if ((dalla >= 0 ? k >= dalla : r.s[k] >= salto - 0.08) && (q.p.length || !salto || /^[\s\u2581]/.test(r.p[k]))) { q.p.push(r.p[k]); q.s.push(r.s[k] - salto + da); q.d.push(r.d ? r.d[k] : 0.08); }
    if (dalla >= 0) for (k = 0; k < q.s.length && q.s[k] < gia + 0.01 + 0.002 * k; k++) q.s[k] = gia + 0.01 + 0.002 * k;
    if (P.parole.length && nastro.ultimaDetta && nastro.ultimaDetta.p === "ora") P.parole[0].dopoOra = true;      // «per che ora? | otto e dieci»
    if (P.parole.length && nastro.ultimaDetta && /^(nome|cognome|chiami|chiama)$/.test(nastro.ultimaDetta.p)) P.parole[0].dopoNome = true;                       // «nome? | Cristina»
    g = root.DodiVicino.parole(q, P.parole); g.parole = g.parole.filter(function (y) { var m = (y.s + y.e) / 2; return P.vera || m < P.b / HZ + 0.1; });
    return g;
  }
  // il pezzo più vecchio ha finito con quello piccolo: c'è ancora da aspettare quello grande?
  function aspettaForte(P) {
    if (!P.forte) { if (!conGrande() || !serveForte(P)) { P.forte = { stato: "no" }; return false; } chiediForte(P); }
    var f = P.forte, ora = orologio(), r;
    if (f.stato !== "chiesto") return false;
    if (ora < f.scade) return true;
    f.stato = "perso"; comeAndata(false); return false;
  }
  // fuori da un ordine il grande non si scomoda, a meno che in questo pezzo non cominci: la frase della ragazza, o qualcuno che ordina
  function serveForte(P) {
    var pp = P.parole.map(function (q) { return { w: q.w, p: piana(q.w), c: q.c, s: q.s, e: q.e }; }), t = pp.length ? trovaFrase(pp, false) : null;
    // «Dodi, buonasera» e basta: l'ordine si apre subito, senza aspettare. La sua voce serve da rincorsa per la frase dopo
    if (t && t.frase.forte && pp.length - (t.a - t.da + 1) <= 1) { rincorsa(P); return false; }
    if (!ord && !attesa) return pp.length > 0 && (!!t || punti(pp) >= N.puntiDebole);
    // «grazie ciao», «sì, va bene»: il piccolo queste le sa, e dove non ha sentito nemmeno una parola non c'è niente da rileggere
    return pp.some(function (q) { return q.c < 0.8 || !SOLO_GARBO.test(q.p); });
  }
  var SOLO_GARBO = /^(grazie|mille|ciao|si|ok|va|bene|benissimo|perfetto|buonasera|buona|sera|serata|giornata|dimmi|pure|a|dopo|arrivederci|prego|allora|ci|vediamo|salve|pronto|pizzeria|dodi|e)$/;
  function rincorsa(P) { var a = Math.min(nastro.arrivati, P.b + camp(F_BORDO)), da = Math.max(nastro.audio.length ? nastro.audio[0].da : P.a, P.a - camp(F_BORDO), a - F_DAVANTI * HZ); if (a - da > HZ * 0.4) nastro.davanti = { x: audioTra(da, a, true), t: a / HZ }; }
  function conForte(P, vosk, giaDetto, prima) { var l = scelte(P, vosk, giaDetto, prima); if (l.length) nastro.ultimaDetta = l[l.length - 1]; return l; }
  function scelte(P, vosk, giaDetto, prima) {
    var f = P.forte, g = f && f.parole, K = GRANDE.conti; if (!g) return vosk;
    function piano(l) { l.forEach(function (q) { q.c = arr(q.c * 0.85, 2); }); return l; }
    P.vosk = vosk.map(function (q) { return q.w; }).join(" ");
    if (g.straniera) { K.straniere++; return piano(vosk.filter(function (q) { return q.c >= 0.7; })); }                       // non ha capito: quello piccolo vale, ma meno
    g.parole = g.parole.filter(function (q) { return (q.s + q.e) / 2 > giaDetto; });                       // quello che era già nella frase di prima
    while (g.parole.length && prima && g.parole[0].w === prima.w && g.parole[0].s < prima.e + 0.5) g.parole = g.parole.slice(1);      // «dimmi pure | pure»: la stessa parola a cavallo
    tempiGiusti(g.parole, vosk, giaDetto);
    if (!g.parole.length) {
      K.vuote++; // non ci ha sentito nessuna parola: «strie», «speck» erano rumore. I saluti invece il piccolo li sa bene: senza «a dopo ciao» due telefonate finivano in un ordine solo (30/12/2026)
      if (vosk.length >= 2 && vosk.every(function (q) { return SOLO_GARBO.test(q.p); }) && vosk.some(function (q) { return /^(ciao|dopo|arrivederci|grazie)$/.test(q.p); }) && sicurezzaDi(vosk) >= 0.6) return vosk;
      // «(siamo aperti) fino alle due, ciao, grazie»: una domanda e basta. Il saluto in fondo si tiene, se finora nessuno ha ordinato: senza, la telefonata restava aperta due minuti e le chiacchiere
      // diventavano un tè alla pesca (cassa, 30/12/2026 alle 12:39)
      var fineS = [], h9; for (h9 = vosk.length - 1; h9 >= 0 && SOLO_GARBO.test(vosk[h9].p); h9--) fineS.unshift(vosk[h9]);
      if (fineS.length >= 2 && ord && !ord.conRighe && fineS.some(function (q) { return /^(ciao|arrivederci)$/.test(q.p); }) && sicurezzaDi(fineS) >= 0.6) return fineS;
      return vosk.length <= 3 || sicurezzaDi(vosk) < 0.9 ? [] : piano(vosk);
    }
    g.parole = nelBuco(g.parole, vosk);
    var tg = g.parole.map(function (q) { return { w: q.w, p: q.p || piana(q.w), c: q.c, s: q.s, e: q.e }; }), fV = trovaFrase(vosk, false), fG = trovaFrase(tg, false);
    // la frase della ragazza («Dodi, buonasera») la conosce meglio quello piccolo, che ha solo quelle: se lui l'ha sentita e il grande no, resta la sua e del grande si prende il resto
    if (fV && (!fG || (fV.frase.forte && !fG.frase.forte))) { var sua = vosk.slice(fV.da, fV.a + 1); g = { parole: g.parole.filter(function (q) { var m = (q.s + q.e) / 2; return m < fV.s - 0.05 || (m > fV.e + 0.05 && !(q.w === sua[sua.length - 1].w && q.s < fV.e + 0.3)); }) }; return grandi(g).concat(sua).sort(function (x, y) { return x.s - y.s; }); }
    return grandi(g);
  }
  // Chi rilegge ogni tanto si ferma a metà («e poi una wurstel…» e niente più, mentre il piccolo sente «…e patatine, per che ora? otto e un quarto»). Dove tace per quasi un secondo e il piccolo
  // ha sentito bene almeno due parole che servono (una quantità con un prodotto, l'ora, il nome, i saluti), lì valgono le sue (30/12/2026)
  function nelBuco(g, vosk) {
    if (!g.length || vosk.length < 2) return g;
    var out = g.slice(), k, j;
    for (k = 0; k <= g.length; k++) {
      var da = k ? g[k - 1].e : -1e9, a = k < g.length ? g[k].s : 1e9, l;
      l = vosk.filter(function (q) { return !q.finta && q.s >= da - 0.05 && q.e <= a + 0.05; });
      // un numero solo, in un vuoto piccolo, prima della stessa parola: «siamo in sei, tre mezzi metri» riletto «siamo in sei mezzi metri» (30/12/2026)
      if (l.length === 1 && k < g.length && a - da >= 0.3 && l[0].c >= 0.9 && T.numeri[piana(l[0].w)] != null && T.numeri[piana(g[k].w)] == null) { var poi = vosk[vosk.indexOf(l[0]) + 1]; if (poi && poi.w === g[k].w) { GRANDE.conti.buchi = (GRANDE.conti.buchi || 0) + 1; out.push({ w: l[0].w, p: piana(l[0].w), c: 0.9, s: l[0].s, e: l[0].e, fisso: true, piccolo: true }); continue; } }
      if (l.length < 2 || Math.min(a, l[l.length - 1].e) - Math.max(da, l[0].s) < 0.7) continue;
      // le stesse parole scritte accanto coi tempi un po' spostati
      var dietro = g.slice(Math.max(0, k - 4), k).map(function (q) { return q.w; }), davanti = g.slice(k, k + 4).map(function (q) { return q.w; });
      var come = function (w, L) { return L.some(function (x) { return x === w || (w.length > 3 && root.DodiVicino.distanza(x, w) <= 0.34); }); };
      for (j = l.length - 1; j >= 0; j--) if (come(l[j].w, dietro) && (l[j].s - da < 0.8)) { l = l.slice(j + 1); break; }
      for (j = 0; j < l.length; j++) if (come(l[j].w, davanti) && (a - l[j].e < 0.8)) { l = l.slice(0, j); break; }
      l = l.filter(function (q) { return q.c >= 0.5; });
      if (l.length < 2 || sicurezzaDi(l) < 0.85) continue;
      var pp = l.map(function (q) { return { w: q.w, p: piana(q.w), c: q.c, s: q.s, e: q.e }; });
      if (!(diceOra(pp) || cerca(pp, ["per", "che", "ora"]) || cerca(pp, ["a", "nome"]) || cerca(pp, ["ciao"]) || cerca(pp, ["grazie"]) || punti(pp, 0.8) >= 0.8)) continue;
      GRANDE.conti.buchi = (GRANDE.conti.buchi || 0) + 1; out = out.concat(l.map(function (q) { return { w: q.w, p: piana(q.w), c: arr(q.c * 0.9, 2), s: q.s, e: q.e, fisso: true, piccolo: true }; }));
    }
    return out.sort(function (x, y) { return x.s - y.s; });
  }
  // Quando comincia e finisce una parola lo dice meglio il piccolo (il grande sbaglia anche di tre decimi): dove hanno sentito la stessa parola valgono i suoi tempi. Servono a misurarne la forza:
  // chi parla da lontano si riconosce da lì, e col tempo sbagliato si misurava il silenzio accanto («una crudo e una rucola» del cliente in vivavoce scartata, 29/12/2026)
  function tempiGiusti(g, vosk, gia) {
    var a = g.length, b = vosk.length, T = [], i, j; if (!a || !b) return;
    for (i = 0; i <= a; i++) { T[i] = []; for (j = 0; j <= b; j++) T[i][j] = i && j ? Math.max(T[i - 1][j], T[i][j - 1], g[i - 1].w === vosk[j - 1].w && Math.abs(g[i - 1].s - vosk[j - 1].s) < 0.6 ? T[i - 1][j - 1] + 1 : 0) : 0; }
    for (i = a, j = b; i && j;) {
      if (g[i - 1].w === vosk[j - 1].w && Math.abs(g[i - 1].s - vosk[j - 1].s) < 0.6 && T[i][j] === T[i - 1][j - 1] + 1) { g[i - 1].s = vosk[j - 1].s; g[i - 1].e = vosk[j - 1].e; g[i - 1].fisso = true; i--; j--; }
      else if (T[i - 1][j] >= T[i][j - 1]) i--; else j--;
    }
    // le altre stanno fra quelle fissate, nell'ordine in cui sono state dette: se no «con le patatine» diventa «con patatine le» quando le parole si rimettono in fila per tempo (30/12/2026)
    for (i = 0; i < a; i++) if (!g[i].fisso) {
      for (j = i; j < a && !g[j].fisso;) j++;
      var A = i ? g[i - 1] : null, B = j < a ? g[j] : null, n = j - i, da = A ? A.e : -1e9, fino = B ? B.s : 1e9, k, q, giuste = true, prec = da;
      for (k = i; k < j; k++) { if (g[k].s < prec - 1e-6 || g[k].s > fino - 0.02) giuste = false; prec = g[k].s; }
      if (!giuste) {
        // non ci stanno coi loro tempi: si dividono lo spazio che c'è
        var s0 = A ? Math.min(A.e, (B ? B.s : 1e9) - 0.01) : Math.max(B.s - 0.12 * n, Math.min(B.s - 0.01, gia > 0 ? gia + 0.01 : -1e9)), s1 = B ? B.s : Math.max(g[j - 1].e, s0 + 0.12 * n); if (A && s0 <= A.s) s0 = A.s + 0.001; if (s1 <= s0) s1 = s0 + 0.004 * (n + 1);
        for (k = i; k < j; k++) { q = g[k]; q.s = s0 + (s1 - s0) * (k - i + (A ? 0.5 : 0)) / n; q.e = Math.max(q.s + 0.001, s0 + (s1 - s0) * (k - i + 1) / n); }
      } else for (k = i; k < j; k++) { q = g[k]; if (q.e < q.s + 0.05) q.e = q.s + 0.05; if (q.e > fino && fino > q.s) q.e = fino; }
      i = j - 1;
    }
  }
  function grandi(g) {
    return g.parole.map(function (q, k) {
      // lui dice quando comincia ogni parola, non bene quando finisce: per misurarne la forza le si dà la lunghezza giusta
      var poi = g.parole[k + 1], lunga = q.s + 0.08 + 0.055 * q.w.length; if (!q.fisso && q.e < lunga) q.e = poi ? Math.max(q.e, Math.min(lunga, poi.s - 0.01)) : lunga;
      if (q.e > nastro.ultimaFine) nastro.ultimaFine = q.e; return { cs: Math.max(q.c, 0.92), s: q.s, e: q.e, w: q.w, p: q.p || piana(q.w), c: q.c, pausa: q.pausa, domanda: q.domanda, grande: true };
    });
  }
  // quello che gli orecchi stanno ancora scrivendo (può cambiare): serve solo a far vedere l'ordine mentre nasce
  function testoInArrivo(prima) {
    var out = prima.slice();
    for (var q = 0; q < nastro.lista.length; q++) {
      var P = nastro.lista[q], t = [], k;
      if (ord && P.b != null && P.b / HZ <= ord.da) continue;
      var bp = bancoFiltra(ord) && cavo.tratti.length > 0;                       // (il banco ha la precedenza: quello che arriva dal telefono non è suo)
      var tp = telefonoFiltra(ord) && cavo.tratti.length > 0;                    // (e all'ordine del telefono non va quello che il microfono sente mentre il cavo tace: è la sala)
      for (k = 0; k < P.parole.length; k++) { var m = (P.parole[k].s + P.parole[k].e) / 2; if (m >= P.a / HZ - 0.3 && (!ord || m > ord.da) && !(bp && trattoDella(ord, P.parole[k])) && !(tp && inSala(ord, P.parole[k]))) t.push(P.parole[k].w); }
      if (P.parziale) {
        var pz = P.parziale.split(" ");
        // le parole non ancora ferme non hanno un tempo: quali sono del telefono lo dice contaTel
        if (P.tel && bp) pz = pz.filter(function (w, i) { return !P.tel.some(function (g) { return g.r.da > ord.da + 3 && i >= g.da && (!g.chiuso || i < g.a); }); });
        // (e all'ordine del telefono aperto al posto di quello del banco non vanno le parole dette al banco prima della telefonata)
        else if (P.tel && ord && ord.dopoBanco) pz = pz.filter(function (w, i) { return !P.tel.some(function (g) { return g.r.da >= ord.da && i < g.da; }); });
        // (l'ordine del telefono: delle parole non ancora ferme restano solo quelle dette dentro un tratto di telefonata)
        else if (tp) pz = P.tel ? pz.filter(function (w, i) { return P.tel.some(function (g) { return i >= g.da && (!g.chiuso || i < g.a); }); }) : [];
        t = t.concat(pz);
      }
      if (!t.length) continue;
      if (ord && P.a / HZ < ord.da) t = senzaFrase(t);
      if (P.forzato) {
        var tolte = 0;
        for (var n = Math.min(4, t.length, out.length); n >= 1 && !tolte; n--) {
          var uguali = true;
          for (var j = 0; j < n; j++) if (out[out.length - n + j] !== t[j]) { uguali = false; break; }
          if (uguali) tolte = n;
        }
        t = t.slice(tolte);
      } else if (out.length && out[out.length - 1] !== "|") out.push("|");
      out = out.concat(t);
    }
    return out.join(" ");
  }
  function senzaFrase(t) {
    var pp = t.map(function (x) { return { w: x, p: piana(x) }; });
    for (var k = 0; k < T.frasi.length; k++) { var f = cerca(pp, T.frasi[k].tok); if (f) return t.slice(f.a + 1); }
    return t;
  }

  // =====================================================================================================================
  // 6. DAL MICROFONO AI PEZZI: livello, rumore del locale, e se la voce esce da un telefono
  // =====================================================================================================================
  var crudi = [];
  var rumore = -60, storia = [], ultimoCampione = 0, livelloOra = -120, ultimoBlocco = 0, ultimaRisposta = 0;
  // Un microfono vero non dà mai zeri perfetti in mezzo al rumore: 2 millesimi di secondo di zeri di fila (32) sono un pezzo di suono perso per strada.
  var salute = null;
  function saluteNuova() { return { da: orologio(), campioni: 0, buchi: 0, vuoti: 0, tosati: 0, picco: 0, fila: 0, bande: [] }; }
  // Com'è fatto il rumore del locale: quanto suono c'è in 8 fasce, nei momenti più quieti e in quelli più forti dell'ultimo minuto. Sono 16 numeri, nessuna voce
  var FASCE = [70, 150, 300, 600, 1200, 2400, 4000, 6000, 7900];
  function bandeDi(h) { if (!h.bande.length) return null; var q = [], f = []; for (var k = 0; k < FASCE.length - 1; k++) { var c = h.bande.map(function (b) { return b[k]; }); q.push(arr(quantile(c, 0.2), 0)); f.push(arr(quantile(c, 0.9), 0)); } return { quiete: q, forti: f }; }
  function guardaSuono(x) {
    if (!salute) salute = saluteNuova();
    var h = salute, i, v; h.campioni += x.length;
    for (i = 0; i < x.length; i++) {
      v = x[i];
      if (v === 0) { if (++h.fila === 32) { h.buchi++; h.vuoti += 32; } else if (h.fila > 32) h.vuoti++; continue; }
      h.fila = 0; if (v < 0) v = -v; if (v > h.picco) h.picco = v; if (v > 0.985) h.tosati++;
    }
  }
  // x: quello che va all'orecchio · crudo: com'era dal microfono · y: quello su cui si cercano le pause
  function suAudio(x, crudo, y) {
    guardaSuono(crudo); crudi = [];
    var i, basso = 0, alto = -120, prec = ultimoCampione, livelli = [], s = 0;
    for (var a = 0; a + PEZZETTO <= x.length; a += PEZZETTO) {
      var sp = 0;
      var sc = 0;
      for (i = a; i < a + PEZZETTO; i++) { var d = y[i] - 0.97 * prec; prec = y[i]; sp += d * d; sc += crudo[i] * crudo[i]; }
      s += sc; crudi.push(db(Math.sqrt(sc / PEZZETTO)));
      var lp = db(Math.sqrt(sp / PEZZETTO));
      if (lp < basso) basso = lp;
      if (lp > alto) alto = lp;
      livelli.push(lp);
    }
    ultimoCampione = prec;
    var n = nastro.ore.length; if (!n || adesso() - nastro.ore[n - 1].t >= 1 || Date.now() - nastro.ore[n - 1].w > 3000) { nastro.ore.push({ t: adesso(), w: Date.now() }); if (n > 1500) nastro.ore.splice(0, 300); }
    livelloOra = db(Math.sqrt(s / x.length)); ultimoBlocco = orologio();
    // se il volume automatico si muove, si muove anche il rumore di prima: se no, mentre sale, per qualche secondo il fondo sembra una voce e il pezzo non si chiude mai
    if (alzato != null) { var mosso = alzato - (alzatoPrima == null ? alzato : alzatoPrima); if (mosso) storia = storia.map(function (v) { return v + mosso; }); alzatoPrima = alzato; }
    if (basso > -100) storia.push(basso);
    if (storia.length > 20) storia.shift();
    rumore = storia.length ? Math.min.apply(null, storia) : -90;
    // un apparecchio lento e una sala che non sta mai zitta: fuori da un ordine il ritardo non si accumula, si butta il vecchio
    if (!orecchi.length) { conti.buttati += x.length / HZ; nastro.arrivati += x.length; nastro.fineUltimo = nastro.arrivati; return; }      // si sta riaccendendo
    if (!ord && !attesa && ritardo() > N.ritardoAttesa && !(nastro.arrivati < nastro.tieni)) { salta(x, livelli, crudo); return; }
    suPezzi(x, livelli, crudo);
    tic();
  }
  function salta(x, livelli, crudo) {
    conti.buttati += x.length / HZ;
    for (var k = 0; k < livelli.length; k++) { nastro.liv.push({ s: nastro.arrivati + k * PEZZETTO, l: livelli[k], c: crudi[k], g: alzato || 0 }); if (nastro.liv.length > 1400) nastro.liv.shift(); }      // senza, le prime parole dopo sembravano dette da lontanissimo
    if (nastro.aperto) { var P = nastro.aperto; P.b = nastro.arrivati; P.vera = true; nastro.aperto = null; finaleA(P.o, P, true); nastro.fineUltimo = P.b; }
    nastro.chiusure.forEach(function (Q) { porta(Q, Math.min(Q.fino, nastro.arrivati)); finaleA(Q.o, Q, true); }); nastro.chiusure = [];
    nastro.audio.push({ da: nastro.arrivati, x: x, c: crudo }); if (nastro.audio.length > 80) nastro.audio.shift();
    nastro.arrivati += x.length; nastro.fineUltimo = nastro.arrivati; nastro.cand = -1;
  }

  // ---------- il timbro: un telefono in vivavoce non ha le frequenze alte ----------
  // Tre fasce: m = 400-3000 Hz (la voce), a = 4200-7000 Hz (le «s» e le «f»: una telefonata normale si ferma a 3400),
  // s = 7600-11500 Hz (qui non arriva nemmeno la telefonata buona, «HD»; c'è solo se il microfono la dà).
  var FFT_N = 1024, seno = null, finestra = null, fondo = { m: [], a: [], s: [] };
  function trasforma(re, im) {
    var n = FFT_N, i, j = 0, k, bit, len;
    if (!seno) { seno = new Float32Array(n / 2 * 2); for (i = 0; i < n / 2; i++) { seno[2 * i] = Math.cos(2 * Math.PI * i / n); seno[2 * i + 1] = -Math.sin(2 * Math.PI * i / n); } }
    for (i = 1; i < n; i++) { for (bit = n >> 1; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { var t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (len = 2; len <= n; len <<= 1) {
      var passo = n / len;
      for (i = 0; i < n; i += len) for (k = 0; k < len / 2; k++) {
        var c = seno[2 * k * passo], s = seno[2 * k * passo + 1], p = i + k, q = p + len / 2, xr = re[q] * c - im[q] * s, xi = re[q] * s + im[q] * c;
        re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
      }
    }
  }
  function fascia(re, im, hz, da, a) { var k0 = Math.ceil(da * FFT_N / hz), k1 = Math.min(FFT_N / 2 - 1, Math.floor(a * FFT_N / hz)), s = 0; if (k1 <= k0) return null; for (var k = k0; k <= k1; k++) s += re[k] * re[k] + im[k] * im[k]; return 10 * Math.log(s / (FFT_N * FFT_N) + 1e-14) / Math.LN10; }
  function timbro(x, hz) {
    if (hz < 15500) return;
    if (!finestra) { finestra = new Float32Array(FFT_N); for (var q = 0; q < FFT_N; q++) finestra[q] = 0.5 - 0.5 * Math.cos(2 * Math.PI * q / FFT_N); }
    var re = new Float32Array(FFT_N), im = new Float32Array(FFT_N), t = (nastro.arrivati + nMucchio) / HZ;
    for (var i = 0; i + FFT_N <= x.length; i += FFT_N) {
      for (var j = 0; j < FFT_N; j++) { re[j] = x[i + j] * finestra[j]; im[j] = 0; }
      trasforma(re, im);
      var v = { t: t + (i + FFT_N / 2) / hz, m: fascia(re, im, hz, 400, 3000), a: fascia(re, im, hz, 4200, 7000), s: hz > 24000 ? fascia(re, im, hz, 7600, Math.min(11500, hz * 0.46)) : null };
      nastro.timbri.push(v);
      if (salute && salute.bande.length < 1100) { var bb = []; for (var fb = 0; fb < FASCE.length - 1; fb++) bb.push(fascia(re, im, hz, FASCE[fb], FASCE[fb + 1])); salute.bande.push(bb); }
      ["m", "a", "s"].forEach(function (f) { if (v[f] == null) return; fondo[f].push(v[f]); if (fondo[f].length > 250) fondo[f].shift(); });
    }
    while (nastro.timbri.length && nastro.timbri[0].t < t - 45) nastro.timbri.splice(0, 200);
  }
  // di una parola: quanto è forte, e quanto forti sono le tre fasce
  function suonoDi(q) {
    var k, l = [], m = -140, a = -140, s = null, L0 = nastro.liv.length ? nastro.liv[0].s : 0;
    for (k = Math.max(0, Math.floor((q.s * HZ - L0) / PEZZETTO)); k < nastro.liv.length && nastro.liv[k].s < q.e * HZ; k++) l.push(nastro.liv[k].l - (nastro.liv[k].g || 0));
    q.liv = l.length ? quantile(l, 0.75) : -120;                                        // com'era all'uscita del microfono, senza il volume aggiunto qui (quello di quel momento)
    var tt = nastro.timbri, lo = 0, hi = tt.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (tt[mid].t < q.s - 0.03) lo = mid + 1; else hi = mid; }
    for (k = lo; k < tt.length && tt[k].t < q.e + 0.03; k++) { if (tt[k].m > m) m = tt[k].m; if (tt[k].a > a) a = tt[k].a; if (tt[k].s != null && (s == null || tt[k].s > s)) s = tt[k].s; }
    q.m = m; q.a = a; q.sopraA = a - quantile(fondo.a, 0.1); q.sopraM = m - quantile(fondo.m, 0.1); q.hs = s;
    // solo voci vere: un rumore preso per una parola («strie» a -81 dB, visto sulla cassa) non deve far alzare il volume
    if (l.length && q.c >= 0.9 && q.e - q.s > 0.15 && q.liv > -72 && q.sopraM >= 14) imparaVolume(q.liv);
  }
  // quanto era forte qui il suono in un momento qualunque (anche se qui non si è capito niente)
  function forteLi(s, e) {
    var l = [], L0 = nastro && nastro.liv.length ? nastro.liv[0].s : 0; if (!nastro || !nastro.liv.length) return null;
    for (var k = Math.max(0, Math.floor((s * HZ - L0) / PEZZETTO)); k < nastro.liv.length && nastro.liv[k].s < e * HZ; k++) l.push(nastro.liv[k].l - (nastro.liv[k].g || 0));
    return l.length ? quantile(l, 0.75) : null;
  }
  // di una frase: "telefono" se gli alti mancano, "vicino" se ci sono, "" se è troppo corta o troppo debole per dirlo
  function timbroDi(pp) {
    var sec = 0, mm = [], a = -140, sopra = -140, forte = -140;
    pp.forEach(function (q) { if (q.m == null || q.m < -120) return; sec += q.e - q.s; mm.push(q.m); if (q.a > a) a = q.a; if (q.sopraA > sopra) sopra = q.sopraA; if (q.sopraM > forte) forte = q.sopraM; });
    if (sec < 0.7 || mm.length < 2 || forte < 16) return "";
    return (a - quantile(mm, 0.6) < -27 || sopra < 7) ? "telefono" : "vicino";
  }

  // Porta l'audio a 16.000 campioni al secondo. Prima toglie quello che sta sopra i 7.600 Hz (un filtro di 48 pesi): facendo solo la media,
  // come nella prova comanda, i suoni acuti si ripiegano dentro la voce e la sporcano.
  var resto = new Float32Array(0), restoPos = 0, pesi = null, pesiPer = 0;
  function preparaPesi(hz) {
    var n = 48, k, fc = 7600 / hz, tot = 0; pesi = new Float32Array(n); pesiPer = hz;
    for (k = 0; k < n; k++) { var x = k - (n - 1) / 2, sinc = x === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * x) / (Math.PI * x); pesi[k] = sinc * (0.54 - 0.46 * Math.cos(2 * Math.PI * k / (n - 1))); tot += pesi[k]; }
    for (k = 0; k < n; k++) pesi[k] /= tot;
  }
  function a16k(x, da) {
    if (da === HZ) return x;
    if (pesiPer !== da) { preparaPesi(da); resto = new Float32Array(pesi.length); restoPos = 0; }
    var passo = da / HZ, n = pesi.length, tutto = new Float32Array(resto.length + x.length);
    tutto.set(resto, 0); tutto.set(x, resto.length);
    var quanti = Math.max(0, Math.floor((tutto.length - n - restoPos) / passo)), out = new Float32Array(quanti), pos = restoPos;
    for (var k = 0; k < quanti; k++) {
      var i0 = Math.floor(pos), fr = pos - i0, s = 0;
      if (fr < 1e-6) for (var j = 0; j < n; j++) s += tutto[i0 + j] * pesi[j];
      else for (var q = 0; q < n; q++) s += (tutto[i0 + q] * (1 - fr) + tutto[i0 + q + 1] * fr) * pesi[q];
      out[k] = s; pos += passo;
    }
    var usati = Math.floor(pos);
    resto = tutto.slice(usati); restoPos = pos - usati;
    return out;
  }
  // ---------- il rumore del locale: si toglie prima di dare il suono all'orecchio ----------
  // Prima un filtro classico (sta dentro motorePulitore), poi una rete piccola (GTCRN, licenza MIT, di Xiaobin Rong; voce/motore/gtcrn.wasm viene da @sapphi-red/web-noise-suppressor) che tiene la voce e abbassa cappa,
  // forno e ventole. Provata il 28/12 con una voce vera e il rumore di una cappa: i numeri sono in LEGGIMI.md. Lavora a passi di 256 campioni e rende il suono
  // 640 campioni dopo (4 centesimi di secondo). Si rimette dentro un po' del suono com'era: il fondo resta uguale e le pause si trovano. Se non parte, se si ferma o se l'apparecchio è
  // troppo lento, l'orecchio ascolta il suono com'è.
  var mucchio = new Float32Array(BLOCCO), pulito = new Float32Array(BLOCCO), pause = new Float32Array(BLOCCO), nMucchio = 0;
  var PASSO = 256, pul = null, RESTA = 0.3, RESTA_PAUSE = 0.2;
  function aBlocchi(x) {
    var P = pul, tot, n, b, a;
    if (!P) { impila(x, x, x); return; }
    tot = P.nAvanzo + x.length; n = tot - tot % PASSO;
    if (!n) { P.avanzo.set(x, P.nAvanzo); P.nAvanzo = tot; return; }
    b = new Float32Array(n); b.set(P.avanzo.subarray(0, P.nAvanzo)); a = n - P.nAvanzo; b.set(x.subarray(0, a), P.nAvanzo);
    P.avanzo.set(x.subarray(a)); P.nAvanzo = x.length - a;
    if (!P.fuori) P.da = orologio();
    P.fuori++;
    P.motore.dai(P.id, b, function (crudo, y, z, ms) { if (pul !== P) return; P.fuori--; P.da = orologio(); if (P.salta > 0) { P.salta--; return; } P.ms += ms; P.passi += crudo.length / PASSO; if (nastro) impila(crudo, y, z); });
  }
  function impila(crudo, x, y) {
    var i = 0, n, c;
    while (i < crudo.length) {
      n = Math.min(BLOCCO - nMucchio, crudo.length - i);
      mucchio.set(crudo.subarray(i, i + n), nMucchio); pulito.set(x.subarray(i, i + n), nMucchio); pause.set(y.subarray(i, i + n), nMucchio); nMucchio += n; i += n;
      if (nMucchio === BLOCCO) { c = new Float32Array(mucchio); nMucchio = 0; suAudio(new Float32Array(pulito), c, pause); if (!nastro) return; }
    }
  }
  function senzaPulizia(perche) { if (!pul) return; var P = pul; pul = null; infoOrecchio.pulizia = "si è fermata: " + String(perche).slice(0, 80); try { P.motore.via(P.id); } catch (e) {} }
  function accendiPulitore() {
    pul = null; if (opz.pulisci === false || !root.WebAssembly) return Promise.resolve();
    if (opz.resta != null) RESTA = opz.resta;
    if (opz.restaPause != null) RESTA_PAUSE = opz.restaPause;
    return caricaPulitore(opz.gtcrn, indirizzo).then(function (m) {
      if (!acceso) return;
      infoOrecchio.pulizia = arr(m.costo, 2);
      if (m.costo > (opz.lati ? 0.45 : 0.8)) { infoOrecchio.pulizia = "troppo lenta: " + arr(m.costo, 2); return; }
      var P = { motore: m, id: nuovoId(), avanzo: new Float32Array(PASSO), nAvanzo: 0, fuori: 0, da: 0, ms: 0, passi: 0 };
      m.nuovo(P.id, RESTA, RESTA_PAUSE, function (t) { if (pul === P) senzaPulizia(t); }); pul = P;
    }).catch(function (e) { infoOrecchio.pulizia = "non parte: " + String((e && e.message) || e).slice(0, 80); });
  }
  var alzatoPrima = null, alzato = null;                                                                   // di quanti dB è alzato adesso il suono di questo ascolto
  function alzaVolume(x) {
    if (opz.volume === false) return x;
    if (alzato === null) { if (!VOLUME.letto) { VOLUME.letto = true; VOLUME.vuole = VOLUME.scritto = Math.max(0, Math.min(ALZA_MAX, volumeMemoria())); } alzato = VOLUME.vuole; }
    var sec = x.length / HZ, d = VOLUME.vuole - alzato; alzato += Math.max(-6 * sec, Math.min(3 * sec, d));      // sale di 3 dB al secondo, scende di 6
    if (alzato < 0.5) return x;
    var g = Math.pow(10, alzato / 20), y = new Float32Array(x.length), s = 0, k, v;
    for (k = 0; k < x.length; k++) { v = x[k] * g; s += v * v; if (v > 0.6) v = 0.6 + 0.38 * Math.tanh((v - 0.6) / 0.38); else if (v < -0.6) v = -0.6 + 0.38 * Math.tanh((v + 0.6) / 0.38); y[k] = v; }      // le punte si arrotondano, non si tagliano
    var forte = db(Math.sqrt(s / Math.max(1, x.length))) + 21; if (forte > 0) alzato = Math.max(0, alzato - Math.min(6, forte));      // una voce vicina, o la manopola tornata su: subito più piano
    return y;
  }
  function dalMicrofono(x, hz) { if (!nastro) return; timbro(x, hz); x = alzaVolume(a16k(x, hz)); nastro.entrati += x.length; aBlocchi(x); }

  // =====================================================================================================================
  // 7. CHE COSA STA SUCCEDENDO: apre, scrive, chiude
  // =====================================================================================================================
  var ord = null;            // l'ordine aperto
  var chiuso = null;         // l'ultimo chiuso: per 20 secondi può riprendere
  var attesa = null;         // una frase debole («dimmi pure») che aspetta di sentire un ordine
  var parole = [];           // le ultime parole sentite (fuori da un ordine: 30 secondi)
  var visto = -1;            // fin dove le frasi sono già state guardate
  var ultimoTesto = "", ultimoDisegno = 0;
  function adesso() { return nastro.arrivati / HZ; }
  // il momento fino al quale l'orecchio ha già finito di ascoltare
  function fronte() { return nastro.lista.length ? nastro.lista[0].a / HZ : adesso(); }

  // le parole divise in frasi: una pausa di mezzo secondo chiude la frase
  function inFrasi(pp) {
    var out = [], f = null;
    pp.forEach(function (q) {
      if (f && q.s - f.e < P_PAUSA) { f.parole.push(q); f.e = Math.max(f.e, q.e); } else { f = { s: q.s, e: q.e, parole: [q] }; out.push(f); }
    });
    return out;
  }
  // le parole dell'orecchio grande hanno due sicurezze: c è della parola (un nome storpiato e ritrovato nel menù vale meno, e la riga porta il «?»), cs è della frase: l'ha capita, è qualcuno che parla
  function sicurezzaDi(pp) { return media(pp.map(function (q) { return q.cs == null ? q.c : q.cs; })); }
  function livelloDi(pp) { return quantile(pp.map(function (q) { return q.liv == null ? -120 : q.liv; }), 0.6); }
  // Il rumore della cucina prende la forma di parole corte del menu: «strie», «speck», «olive», «sprite», anche con sicurezza 100. Al pranzo del 29/12 ne arrivava più di una al
  // minuto, da sole, e dentro un ordine diventavano una pizza in più. Un prodotto detto da solo, senza quantità né articolo, vale se è una voce vera: esce bene dal rumore
  // (le parole false stavano quasi tutte fra 8 e 19 dB, le frasi vere fra 21 e 37) e non è molto più debole di chi sta ordinando.
  function nuda(f) { return f.parole.length <= 3 && f.parole.every(function (q) { return T.nudi[q.p] && q.liv != null && q.liv > -110 && q.sopraM != null; }); }
  function chiOrdina(frasi) {
    var l = frasi.filter(function (f) { return f.parole.length > 1 && !nuda(f) && sicurezzaDi(f.parole) >= N.sicura && livelloDi(f.parole) > -110; }).map(function (f) { return livelloDi(f.parole); });
    if (ord && ord.vicino > -110) l.push(ord.vicino);
    return l.length ? quantile(l, 0.25) : -120;
  }
  function soloRumore(f, chi) {
    if (!nuda(f)) return false;
    var sopra = quantile(f.parole.map(function (q) { return q.sopraM; }), 0.5), l = livelloDi(f.parole);
    // chi rilegge scrive in italiano libero: il rumore non gli sembra una pizza («allora, due… | classic»: era il cliente, più piano. 30/12/2026)
    if (f.parole.every(function (q) { return q.grande; })) return sopra < N.nudaRumore - 4;
    return sopra < N.nudaRumore || (chi > -110 ? l < chi - (sopra < N.nudaSopra ? N.nudaVicino : N.nudaSotto) : sopra < N.nudaSopra);
  }
  function testoDi(pp) { return inFrasi(pp).map(function (f) { return f.parole.map(function (q) { return q.w; }).join(" "); }).join(" | "); }
  function ha(pp, liste) { for (var k = 0; k < liste.length; k++) if (cerca(pp, liste[k])) return true; return false; }

  // Quanto una frase assomiglia a un ordine: 1 punto per ogni «quantità + prodotto» sentito bene, meno per un prodotto da solo,
  // mezzo o uno per «vorrei», «per le otto». Le chiacchiere fanno sentire parole del menu a caso, ma con poca sicurezza:
  // nella serata finta la metà delle frasi d'ordine vere sta sopra 0,98, la metà delle chiacchiere sotto 0,80.
  function punti(pp, soglia) {
    var c = sicurezzaDi(pp), p = 0;
    if (pp.length < 2 || c < (soglia || N.sicura)) return 0;
    var buone = pp.map(function (q) { return q.c >= 0.7 ? q.w : "[unk]"; }).join(" "), r, menu = 0;
    try { r = C.capisci(buone, {}); } catch (e) { return 0; }
    r.righe.forEach(function (x) { if (x.cat === "menu") { menu += x.qtaDetta ? 1 : 0.4; return; } p += (x.qtaDetta || x.gusti) ? 1 : 0.4; if (x.dubbio) p -= 0.3; });
    p = Math.max(p, menu);
    if (ha(pp, T.chiede)) p += p > 0 ? 0.7 : 0.4;
    if (cerca(pp, ["ordinare"])) p += 0.6;
    if (r.ora && p > 0) p += 0.4;
    if (pp.length < 3) p = Math.min(p, 0.8);
    return p * (c >= 0.9 ? 1 : 0.6);
  }
  // Le chiacchiere sentite come menu sono piene di parole che non c'entrano («…scamorza panna più i volevo al bene levami»): in un ordine vero ce n'è al massimo una.
  // Provato il 29/12 su 11 frasi di chiacchiere e 12 ordini: due o più fuori posto (nomi di persona compresi) succede solo nelle chiacchiere
  function confusa(pp) {
    var n = 0, r; pp.forEach(function (q, k) { var d = k ? pp[k - 1].p : ""; if (T.nomi[q.p] && d !== "nome" && d !== "di" && d !== "sono" && !T.nomi[d]) n++; });
    try { r = C.capisci(pp.map(function (q) { return q.c >= 0.7 ? q.w : "[unk]"; }).join(" "), {}); } catch (e) { return false; }
    var fuori = n + (r.nonCapito || []).length; if (fuori < 2) return false;
    // l'orecchio nuovo scrive l'italiano vero: in un ordine ci sono anche parole che col menù non c'entrano («la porti via?», «sì, aspetto qui»). Se le cose ordinate col loro numero sono di più, è un ordine
    return !(pp.every(function (q) { return q.grande; }) && fuori <= 1 + r.righe.filter(function (x) { return x.cat !== "menu" && (x.qtaDetta || x.gusti) && !x.dubbio; }).length);
  }
  function diceOra(pp) { try { return !!C.capisci(pp.map(function (q) { return q.c >= 0.7 ? q.w : "[unk]"; }).join(" "), {}).ora; } catch (e) { return false; } }
  // «ciao, direi»: era «ciao, dimmi» (cassa, 30/12/2026)
  var DIMMI = /^(dimi|direi|dimme|dime|dimma|dimmo|jimmy|gimmi|gimme|timmi)$/, DIMMI2 = /^(dio|di|dii|dii?mm|jim|tim|dimm|dini|tini)$/, SALUTA = /^(ciao|dodi|buonasera|buongiorno|prego)$/;
  function eDimmi(pp, k) { return k < 4 && (DIMMI.test(pp[k].p) || (k > 0 && DIMMI2.test(pp[k].p) && SALUTA.test(pp[k - 1].p))); }      // «ciao dio, allora faccio una bufala…»
  function trovaFrase(pp, soloForti) {
    var debole = null; if (pp.slice(0, 4).some(function (q, k) { return eDimmi(pp, k); })) pp = pp.map(function (q, k) { return eDimmi(pp, k) ? { w: q.w, p: "dimmi", s: q.s, e: q.e, c: Math.min(q.c, 0.85), cs: q.cs, liv: q.liv } : q; });
    for (var k = 0; k < T.frasi.length; k++) {
      var f = T.frasi[k];
      if ((soloForti || debole) && !f.forte) continue;
      var q = cerca(pp, f.tok);
      if (!q) continue;
      var dentro = pp.slice(q.da, q.a + 1), c = sicurezzaDi(dentro);
      if (c < N.fraseDebole) continue;
      // una frase forte sentita così così («dodi, buonasera» col rumore) vale come una debole: apre se subito dopo arriva un ordine
      if (f.forte && c < N.fraseForte) { if (soloForti || debole) continue; f = { t: f.t, tok: f.tok, dove: f.dove, forte: false }; }
      // le frasi deboli valgono solo se aprono il discorso: «…e poi dimmi pure se…» non è la ragazza che prende un ordine
      if (!f.forte && q.da > 3) continue;
      if (!f.forte && pp[q.a + 1] && pp[q.a + 1].s - pp[q.a].e < 0.4 && (ALTRO_DISCORSO.indexOf(pp[q.a + 1].p) >= 0 || (pp[q.a + 2] && pp[q.a + 2].p === "cosa"))) continue;
      var trovata = { frase: f, da: q.da, a: q.a, c: c, s: dentro[0].s, e: dentro[dentro.length - 1].e, liv: livelloDi(dentro) };
      if (f.forte) return trovata;
      debole = trovata;
    }
    return debole;
  }

  // la frase della ragazza sta arrivando: si chiude subito il pezzo, così l'orecchio la conferma senza aspettare la pausa
  function suParziale(P) {
    if (ord) { scrivi(false); return; }
    if (!P.parziale || P.richiesto) return;
    var pp = P.parziale.split(" ").map(function (x) { return { w: x, p: piana(x), c: 1, s: 0, e: 0 }; });
    if (trovaFrase(pp, false) || (attesa && punti(pp) >= N.puntiDebole)) { P.richiesto = true; if (nastro.aperto === P) nastro.tagliaOra = nastro.arrivati; }
  }
  function suPezzoFinito(P, nuove) {
    if (opz.traccia) traccia(P, nuove);
    nuove.forEach(suonoDi);
    if (opz.giudice && nuove.length) nuove = opz.giudice(nuove);
    nuove.forEach(function (q) { parole.push(q); });
    if (opz.diario && P.forte && P.forte.stato !== "no") { nastro.doppie = (nastro.doppie || []).slice(-60); nastro.doppie.push({ s: P.a / HZ, f: opz.confronta ? P.forte : null, come: P.forte.stato, ms: P.forte.ms || 0, p: P.vosk == null ? P.parole.map(function (q) { return q.w; }).join(" ") : P.vosk, g: P.forte.parole ? (P.forte.parole.straniera ? "(altra lingua)" : P.forte.parole.parole.map(function (q) { return q.w; }).join(" ")) : null }); }
    guarda();
    if (!ord) { var via = fronte() - 30; while (parole.length && parole[0].e < via) parole.shift(); }
  }
  // Con due ascolti: queste parole le ha sentite più forti l'altro lato nello stesso momento, quindi non sono di qui (vedi il giudice, punto 11)
  function togli(lista) {
    function resta(q) { return lista.indexOf(q) < 0; }
    taglia(parole, lista); parole = parole.filter(resta);
    if (chiuso) { var o = chiuso.ord, m = o.parole.length; taglia(o.parole, lista); o.parole = o.parole.filter(resta); if (o.parole.length !== m) riscriviChiuso(); }
    if (!ord) return;
    taglia(ord.parole, lista);
    var n = ord.parole.length; ord.parole = ord.parole.filter(resta);
    if (ord.parole.length === n) return;
    ord.conRighe = false; ord.ultimoUtile = ord.da; ultimoDisegno = 0; ultimoTesto = null; guardaDentro();
  }
  // la parola che resta subito prima di quelle tolte: se diceva l'ora, i minuti possono essere finiti sotto la voce dell'altro («per le otto [e un quarto]»)
  function taglia(pp, via) { pp.forEach(function (q, k) { var y = pp[k + 1]; if (y && via.indexOf(q) < 0 && via.indexOf(y) >= 0 && y.s - q.e < 0.7) q.tagliata = true; }); }
  // l'ordine appena chiuso ha perso parole che erano di un altro: si riscrive anche lui (la schermata lo tiene aperto finché la ragazza non conferma)
  function riscriviChiuso() {
    var vivo = ord, o = chiuso.ord, t; ord = o;
    try { t = testoOrdine(o.motivo === "saluto" ? chiuso.fine + 4 : chiuso.fine); } finally { ord = vivo; }
    if (t === o.testo) return;
    o.testo = t; avvisa("parole", { id: o.id, testo: t, definitivo: true, fonte: o.fonte, sicurezza: arr(o.sicurezza, 2), nomiIncerti: nomiIncerti(o.parole), ripetuto: !!(o.ripetute || o.daLei) });
  }
  // E il contrario: parole di questo ordine sentite meglio dall'altro lato (la ragazza che sta nel mezzo e ripete l'ordine)
  function metti(lista) {
    if (!ord || !lista.length) return;
    lista.forEach(function (q) { q.messa = true; });
    ord.parole = ord.parole.concat(lista).sort(function (x, y) { return x.s - y.s; });
    ultimoDisegno = 0; ultimoTesto = null; guardaDentro();
  }
  function parlato(pp) { return inFrasi(pp).map(function (f) { return f.parole.map(function (q) { return q.c >= 0.6 ? q.w : "[unk]"; }).join(" "); }).join(" | "); }
  // (l'ordine appena chiuso conta ancora: l'altro lato può finire di capire la stessa frase qualche secondo dopo)
  function questoOrdine() { return ord || (chiuso ? chiuso.ord : null); }
  // (e quello che filtra dall'altra parte, trenta dB sotto, non è un ordine di qui)
  function righeSenza(senza, piu) {
    var o = questoOrdine(); if (!o) return [];
    var pp = o.parole.filter(function (q) { return !senza || senza.indexOf(q) < 0; }).concat((piu || []).filter(function (q) { return q.s > o.da; }));
    return detto(inFrasi(pp).filter(function (f) { return !(o.vicino > -110) || livelloDi(f.parole) >= o.vicino - N.vivavoceLontano; }).map(function (f) { return parlato(f.parole); }).join(" | ")).righe;
  }
  // quanta parte di queste parole è già in questo ordine (da 0 a 1). Non si contano le parole di «senza»; si contano quelle di «piu», arrivate adesso e non ancora messe
  function ripete(pp, senza, piu) {
    var dice = detto(parlato(pp)).righe, mie = righeSenza(senza, piu).slice(), uguali = 0; if (!dice.length || !mie.length) return 0;
    dice.forEach(function (x) { for (var k = 0; k < mie.length; k++) if (mie[k].n === x.n && mie[k].cat === x.cat) { mie.splice(k, 1); uguali++; return; } });
    return uguali / dice.length;
  }
  // le parole di F (coi loro momenti) che dicono un prodotto detto nello stesso istante anche in G, col numero che hanno davanti. Con «giro» si prende tutto il pezzo di frase
  // attorno, finché le parole stanno nella frase dell'altro lato e di qua non sono più forti: la stessa voce sentita male («una coca zero poi delle zola bufala»)
  function stessoProdotto(F, G, giro) {
    var r = [];
    function metti1(x) { if (r.indexOf(x) < 0) r.push(x); }
    F.forEach(function (x, k) {
      var g = null, y, j, da, a; if (!T.nudi[x.q.p] || !G.some(function (z, n) { return z.q.p === x.q.p && Math.abs(z.s + z.e - x.s - x.e) < 0.7 && ((g = n), true); })) return;
      metti1(x); y = F[k - 1]; if (y && x.s - y.e < 0.35 && (T.numeri[y.q.p] != null || y.q.p === "un'") && !(y.d >= 10)) metti1(y);
      if (!giro) return;
      for (j = g; j > 0 && G[j].s - G[j - 1].e < 0.5; j--) {} da = G[j].s - 0.3;
      for (j = g; j < G.length - 1 && G[j + 1].s - G[j].e < 0.5; j++) {} a = G[j].e + 0.3;
      for (j = k - 1; j >= 0 && F[j].d != null && F[j].d < 3 && (F[j].s + F[j].e) / 2 > da && F[j + 1].s - F[j].e < 0.5; j--) metti1(F[j]);
      for (j = k + 1; j < F.length && F[j].d != null && F[j].d < 3 && (F[j].s + F[j].e) / 2 < a && F[j].s - F[j - 1].e < 0.5; j++) metti1(F[j]);
    });
    return r.length ? r : null;
  }
  // solo per le prove di notte (la pagina la chiede): che cosa è arrivato dagli orecchi in ogni pezzo di suono, e quanto era forte prima e dopo la pulizia
  function traccia(P, nuove) {
    function forte(k) { var v = nastro.liv.filter(function (q) { return q.s >= P.a && q.s < P.b; }).map(function (q) { return q[k]; }); return v.length ? arr(quantile(v, 0.9), 0) : null; }
    try { opz.traccia({ n: P.n, da: arr(P.a / HZ, 1), a: arr(P.b / HZ, 1), orecchio: orecchi.indexOf(P.o), taglio: (P.forzato ? "forzato " : "") + (P.vera ? "pausa" : ""), pulito: forte("l"), crudo: forte("c"), parole: copriNomi(P.parole.map(function (q) { return q.w; }).join(" ")), c: P.parole.length ? arr(sicurezzaDi(P.parole), 2) : null, tenute: nuove.length, stato: ord ? "ordine" : chiuso ? "chiuso" : "fuori" }); } catch (e) { /* è solo una prova */ }
  }
  function guarda() {
    var fr = fronte();
    if (!ord) {
      var giro = inFrasi(parole.filter(function (q) { return q.e > visto; }));
      for (var k = 0; k < giro.length && !ord; k++) {
        var f = giro[k], finita = fr - f.e >= P_PAUSA || k < giro.length - 1;
        guardaFuori(f, finita);
        if (finita && !ord) { if (opz.diario) diarioFrase(f, null); visto = Math.max(visto, f.e); }
      }
    }
    if (ord) guardaDentro();
  }
  // Si erano salutati e l'ordine era completo (prodotti, e l'ora o il nome): chi parla subito dopo è il cliente di prima solo se lo dice («aspetta», «anzi»,
  // «aggiungi»…) o se non ha fatto in tempo a finire. Se no è un altro cliente: sul banco del 28/12, con ordini di fila, finivano tutti in uno.
  var RIPRENDE = ["aspetta", "aspetti", "anzi", "aggiungi", "aggiungo", "aggiunga", "aggiungiamo", "aggiunta", "cambia", "cambiamo", "cambi", "togli", "tolga", "scusa", "scusi", "dimenticavo", "dimenticato", "anche", "ancora", "pure", "invece"];
  function eUnAltro(f, pp) {
    var o = chiuso.ord; if (o.cavoFine != null || (cavo.giu != null && delCavo(o, cavo.giu))) return true;      // la telefonata è stata riagganciata: chi parla adesso è in sala
    if (o.salutoVero != null) return !pp.slice(0, 6).some(function (q) { return RIPRENDE.indexOf(q.p) >= 0; });
    if (o.motivo !== "saluto" || f.s - chiuso.fine < 2) return false;
    var r; try { r = C.capisci(o.testo || "", {}); } catch (e) { return false; }
    if (!r.righe.length || !(r.ora || r.nome)) return false;
    return !pp.slice(0, 6).some(function (q) { return RIPRENDE.indexOf(q.p) >= 0; });
  }
  // chiuso coi prodotti ma senza l'ora o senza il nome (un «grazie, ciao» detto da un altro lì vicino): l'ora o il nome che arrivano subito dopo sono i suoi
  function loCompleta(pp) {
    if (sicurezzaDi(pp) < N.sicuraDentro) return false;
    var a, b; try { a = C.capisci(chiuso.ord.testo || "", {}); b = C.capisci(pp.map(function (q) { return q.c >= 0.7 ? q.w : "[unk]"; }).join(" "), {}); } catch (e) { return false; }
    return a.righe.length > 0 && ((!a.ora && !!b.ora) || (!a.nome && !!b.nome && !!cerca(pp, ["a", "nome"])));
  }
  function guardaFuori(f, finita) {
    var pp = f.parole, t = trovaFrase(pp, false);
    if (!t && precedente && f.s - precedente.e < 2.5 && precedente.e <= f.s) {
      var tt = f.s - precedente.e < 1.4 ? trovaFrase(precedente.parole.concat(pp), true) : null, np = precedente.parole.length;
      // «dodi | ciao, sono Marco: la solita quattro formaggi…»: il nome del locale da una parte della pausa e il cliente dall'altra (cassa, 30/12/2026: una telefonata intera persa)
      if (!tt && np <= 3) { tt = trovaFrase(precedente.parole.concat(pp), false); if (tt && !(tt.frase.dove === "telefono" && tt.da < np)) tt = null; }
      if (tt && tt.a >= np) { t = tt; t.a -= np; t.da = Math.max(0, t.da - np); }
    }
    if (finita) precedente = f;
    if (opz.spia && finita) opz.spia({ s: f.s, e: f.e, testo: pp.map(function (q) { return q.w; }).join(" "), c: sicurezzaDi(pp), liv: livelloDi(pp), punti: punti(pp), timbro: timbroDi(pp), sopra: arr(quantile(pp.map(function (q) { return q.sopraM == null ? 0 : q.sopraM; }), 0.5), 0), frase: t && t.frase.t, attesa: !!attesa, dl: quantoDiQua(pp) });
    if (t && (t.frase.forte || finita || pp.length > t.a + 1)) {
      if (t.frase.forte) { apri({ fonte: t.frase.dove || "banco", sicurezza: 0.6 + 0.3 * t.c, frase: t.frase, da: t.e, inizio: t.s, come: "frase", liv: t.liv, c: t.c }); return; }
      if (!attesa || (t.e > attesa.e && !(t.frase.saluto && !attesa.frase.saluto && t.e - attesa.e < N.attesaDebole))) attesa = { frase: t.frase, s: t.s, e: t.e, c: t.c, liv: t.liv, punti: 0 };
    }
    // chi ricomincia subito dopo aver chiuso riapre lo stesso ordine
    if (chiuso && finita && f.s >= chiuso.fine - 0.5 && f.s - chiuso.fine <= (chiuso.ord.motivo === "saluto" ? N.riapreSaluto : chiuso.riapre) && !(attesa && attesa.e > chiuso.fine) && !(opz.banco === "tasto" && chiuso.ord.come === "tasto")) {
      if (((punti(pp) >= 1 && sicurezzaDi(pp) >= 0.9) || loCompleta(pp)) && livelloDi(pp) >= chiuso.ord.vicino - N.lontano && !eUnAltro(f, pp)) { riapri(f); return; }
    }
    if (attesa && f.e > attesa.e) {
      if (f.s - attesa.e > N.attesaDebole) attesa = null;
      else {
        var saluto = !!attesa.frase.saluto, bene = attesa.c >= N.chiara && !saluto, basta = saluto ? N.puntiSaluto : bene ? Math.min(N.puntiChiara, N.puntiDebole) : N.puntiDebole;
        var dopo = pp.filter(function (q) { return q.s >= attesa.e - 0.05; }), p = dopo.length && livelloDi(dopo) >= attesa.liv - (bene || saluto ? Math.max(N.lontanoChiara, N.lontano) : N.lontano) && !confusa(dopo) ? punti(dopo) : 0;
        var poiOra = attesa.punti > 0 && !p && dopo.length && diceOra(dopo); if (poiOra) p = 0.4;      // «una diavola» e poi, dopo una pausa, «per le otto»
        if (finita || p >= basta) {
          if (sicurezzaDi(dopo) >= (saluto ? N.sicuraSaluto : bene ? Math.min(N.sicuraChiara, N.sicuraDentro) : N.sicuraDentro)) attesa.punti = poiOra ? attesa.punti + p : Math.max(attesa.punti, p);      // (briciole sentite male non fanno un ordine, nemmeno messe insieme)
          if (attesa.punti >= basta) { apri({ fonte: attesa.frase.dove || (timbroDi(dopo) === "telefono" ? "telefono" : "banco"), sicurezza: 0.5 + 0.25 * attesa.c, frase: attesa.frase, da: attesa.e, inizio: attesa.s, come: "frase", liv: attesa.liv, c: attesa.c }); return; }
        }
      }
    }
    // un ordine senza la frase: nel diario si apre lo stesso, così si conta quante volte manca
    if ((opz.diario || opz.ancheCliente) && finita && !ord) {
      var ps = confusa(pp) ? 0 : punti(pp), cs = sicurezzaDi(pp), dati = { fonte: timbroDi(pp) === "telefono" ? "telefono" : "banco", frase: null, come: "parole del menu", liv: livelloDi(pp) };
      if (ps >= N.puntiCliente && cs >= N.sicuraCliente && ha(pp, T.cliente)) { dati.sicurezza = 0.5; dati.da = f.s - 0.02; dati.inizio = f.s; apri(dati); return; }
      if (!opz.diario) return;
      senza.push({ s: f.s, e: f.e, p: cs >= N.sicuraSenza ? ps : 0 });
      senza = senza.filter(function (x) { return x.e > f.e - N.finestra; });
      var tot = 0, prima = null;
      senza.forEach(function (x) { tot += x.p; if (x.p > 0 && prima == null) prima = x.s; });
      if (tot >= N.puntiSenzaFrase) { dati.sicurezza = 0.3; dati.da = prima - 0.02; dati.inizio = prima; apri(dati); }
    }
  }
  var senza = [], precedente = null;

  function apri(d) {
    // Col cavo del telefono si sa quando c'è una telefonata: quello che si sente in quel momento è il telefono, comunque sia nato l'ordine (31/12/2026: una telefonata
    // aperta dalle «parole del menu» era finita nel diario come «banco»). Col tasto resta «tasto»: la schermata lo sa da «cavo».
    var inChiamata = nellaTelefonata(d.da) || (d.come === "cavo" && cavo.su), fonte = inChiamata && d.come !== "tasto" ? "telefono" : d.fonte;      // (aperto subito dal cavo: la telefonata c'è, anche se dura da meno di N.cavoVera)
    // Alla cassa (accendi({ banco: "tasto" })) un ordine al banco parte solo col tasto «Ascolta». L'ha deciso Dorjan il 31/12/2026: «Non deve scrivere l'ordine, il banco,
    // finché non gli do io un via». Il telefono si apre ancora con la frase della ragazza, o dal cavo.
    if (opz.banco === "tasto" && d.come !== "tasto" && fonte !== "telefono") { attesa = null; senza = []; return false; }
    if (inChiamata) cavo.aperta = cavo.da;
    ord = { id: d.id || nuovoId(), fonte: fonte, colCavo: inChiamata, daFrase: inChiamata ? "telefono" : d.frase ? d.frase.dove : "", sicurezza: d.sicurezza, frase: d.frase ? d.frase.t : "", come: d.come, da: d.da, inizio: d.inizio, vicino: d.liv == null ? -120 : d.liv, lei: d.come === "frase" && d.liv != null ? d.liv : -120, leiVera: d.come === "frase" && d.liv != null ? d.liv : -120, c: d.c, ultimoUtile: d.da, saluto: null, poi: null,
      parole: [], riaperto: 0, ritardoMax: 0, conRighe: false, apertoA: adesso() };
    ord.parole = parole.filter(function (q) { return (q.s + q.e) / 2 > d.da; });
    archivia(); attesa = null; senza = []; ultimoTesto = ""; nastro.daScaldare = true;
    if (inChiamata && !cavo.su && cavo.giu == null && cavo.fine != null) ord.cavoFine = cavo.fine;      // capito in ritardo: la telefonata è già finita, l'ordine arriva fin lì
    avvisa("inizio", { id: ord.id, fonte: ord.fonte, sicurezza: arr(ord.sicurezza, 2), riaperto: false, frase: ord.frase, cavo: inChiamata || (d.come === "tasto" && cavo.su) });
    guardaDentro();
    return true;
  }
  // l'ordine chiuso non può più riprendere: nel diario diventa un episodio
  function archivia() { if (chiuso && (opz.diario || opz.episodi)) diarioChiudi(chiuso.ord); chiuso = null; }
  function riapri(f) {
    ord = chiuso.ord; chiuso = null; attesa = null; senza = [];
    ord.riaperto++; ord.motivo = ""; ord.perche = ""; ord.riapertoDa = f.s; ord.ultimoUtile = f.e; nastro.daScaldare = true;
    ord.parole = ord.parole.concat(parole.filter(function (q) { return q.s >= f.s - 0.01 && ord.parole.indexOf(q) < 0; }));
    avvisa("inizio", { id: ord.id, fonte: ord.fonte, sicurezza: arr(ord.sicurezza, 2), riaperto: true, frase: ord.frase });
    guardaDentro();
  }

  // «Si sta ancora ordinando»: una frase sentita bene, detta vicino al microfono, che parla di prodotti, ore, nomi, o è una domanda della ragazza
  var CONVERSA = ["per che ora", "a che ora", "a che nome", "che nome", "a nome", "come ti chiami", "come si chiama", "ti chiami", "mi chiamo", "ce la fai", "ce la fate", "poi altro", "basta così", "è tutto", "a posto così", "nient'altro", "altro", "un attimo", "aspetta", "da portare via"].map(pezzetti);
  // Fino a quanti dB sotto la voce della ragazza una frase è ancora del cliente. Dal vivavoce lui esce piccolo e storto: capito all'80-90 per cento, 12-20 dB sotto di lei, ma
  // 20-30 sopra il rumore. Se dice una quantità con un prodotto, l'ora o il nome è lui: prima metà di queste frasi restava fuori, e l'ordine usciva vuoto (telefonate finte del 29/12)
  function quantoLontano(pp) {
    var c = sicurezzaDi(pp), sopra = quantile(pp.map(function (q) { return q.sopraM == null ? 0 : q.sopraM; }), 0.5), dice = c >= N.vivavoce && sopra >= N.vivavoceSopra && (punti(pp, N.vivavoce) >= 0.5 || diceOra(pp) || !!cerca(pp, ["a", "nome"]));
    return dice ? (sopra >= N.vivavoceSopra + 12 || (pp[0].grande && c >= 0.9) ? N.vivavoceLontano : N.clienteLontano) : c < 0.9 ? N.lontano : N.clienteLontano;
  }
  // Chi apre la telefonata spesso ha la bocca sul microfono (-29 dB) e poi parla normale (-42): misurando da lì le sue stesse parole restavano fuori, «troppo lontane», e la telefonata si
  // chiudeva a metà (vera, 29/12/2026 18:59: sette mezzi metri e l'ora trattata per due minuti)
  function vicinoComunque(pp) { return !!ord && ord.daFrase === "telefono" && sicurezzaDi(pp) >= N.sicuraFrase && quantile(pp.map(function (q) { return q.sopraM == null ? 0 : q.sopraM; }), 0.5) >= N.vicinoComunque; }
  // «poca, i bambini, mezzi metri, un'ora», capito a metà: nell'ordine non aggiunge niente, ma dice che la telefonata è ancora in corso
  var PARLA = "metri metro mezzi mezzo pizza pizze burger hamburger patatine menu piadina piadine panino panini ora ore quarto quarti mezza minuti persone bambini".split(" ");
  function siParlaDiPizze(pp) { return pp.some(function (q) { return q.c >= 0.6 && (PARLA.indexOf(q.p) >= 0 || T.nudi[q.p] || (T.numeri[q.p] >= 2)); }); }
  function utile(f) {
    var pp = f.parole, c = sicurezzaDi(pp), aperto = ord.come === "frase" || ord.come === "tasto" || ord.come === "cavo";
    if (c < (aperto ? N.sicuraFrase : N.sicuraDentro)) return false;
    if (ord.vicino > -110 && livelloDi(pp) < ord.vicino - (ord.daFrase === "telefono" ? quantoLontano(pp) : N.lontano) && !vicinoComunque(pp)) return false;
    if (soloRumore(f, chiOrdina(inFrasi(ord.parole)))) return false;
    if (c < N.sicuraDentro) return punti(pp, N.sicuraFrase) >= 0.55;      // (punti vale 0,6 per ogni «quantità + prodotto» quando la frase non è sicurissima)
    if (ha(pp, CONVERSA) || pp.some(function (q) { return /^(mezz'ora|mezz'oretta|oretta|minuti)$/.test(q.p); })) return true;
    if (pp.length === 1) return c >= 0.95 && (T.numeri[pp[0].p] != null || !!T.nomi[pp[0].p] || pp[0].p === "si" || pp[0].p === "ok");
    var r; try { r = C.capisci(pp.map(function (q) { return q.c >= 0.7 ? q.w : "[unk]"; }).join(" "), {}); } catch (e) { return false; }
    return r.righe.length > 0 || !!r.ora || !!r.nome;
  }
  // La ragazza è vicina al microfono, il cliente no: al banco la sua voce arriva 15-20 dB più bassa. Con la misura presa su di lei un ordine detto solo dal cliente si vedeva
  // sullo schermo e poi, dopo 25 secondi, spariva («nessun ordine»). Chi dice chiaro una quantità con un prodotto è il cliente: da lì in poi le distanze si prendono da lui
  function trovaCliente(frasi) {
    if (!(ord.vicino > -110)) return;
    frasi.forEach(function (f) {
      var pp = f.parole, ultima = pp[pp.length - 1], l = livelloDi(pp);
      if (ultima.guardata === pp.length || l >= ord.vicino || l < ord.vicino - N.clienteLontano) return;
      ultima.guardata = pp.length;
      if (sicurezzaDi(pp) >= 0.9 && punti(pp) >= 0.8 && !confusa(pp)) ord.vicino = l;
    });
  }
  function guardaDentro() {
    // (le parole messe dall'altro lato possono arrivare prima di quelle dette prima da questo: non contano per dire fin dove si è arrivati)
    var dentro = ord.parole, ultima = ord.da, messe = false;
    dentro.forEach(function (q) { if (q.messa) messe = true; else if (q.e > ultima) ultima = q.e; });
    if (bancoFiltra(ord) && cavo.tratti.length) {      // il banco ha la precedenza: quello che si è sentito durante la telefonata non è suo
      var toccati = [];
      parole = parole.filter(function (q) { var rq = trattoDella(ord, q); if (!rq) return true; (ord.fuori = ord.fuori || []).push(q); if (q.w !== "[unk]") rq.voci = (rq.voci || 0) + 1; if (toccati.indexOf(rq) < 0) toccati.push(rq); return false; });
      toccati.forEach(trattoCorto);
    }
    // L'ordine del telefono: quello che il microfono sente mentre il cavo tace è la sala (vedi inSala). Resta da parte: se la telefonata era finita torna a
    // disposizione di chi ordina dopo (chiudi); se riprende, nell'ordine non entra. Prima ci entrava, si vedeva sulla schermata e spariva alla chiusura
    if (telefonoFiltra(ord) && cavo.tratti.length) parole = parole.filter(function (q) { if (!inSala(ord, q)) return true; (ord.sala = ord.sala || []).push(q); return false; });
    parole.forEach(function (q) { if ((q.s + q.e) / 2 > Math.max(ultima, ord.da)) dentro.push(q); });
    if (messe) dentro.sort(function (x, y) { return x.s - y.s; });
    parole = [];
    var frasi = inFrasi(dentro), k, f, nuovo = null, resto2 = null, salutati = false, finoA = null;
    // un'altra telefonata mentre questo ordine è ancora aperto: si chiude questo e se ne apre un altro. Col rumore le pause non si sentono, e l'ora, i saluti
    // e il «pronto» di dopo arrivano tutti insieme: prima si guarda fin dove arriva questo ordine, poi si chiude
    // Col cavo si sa quando la telefonata è sempre la stessa. Lì la frase d'apertura sentita a metà ordine con un articolo o un numero lasciato a metà subito
    // prima («ok | e un | dodi dimmi») è «un dodi burger» sentito male, non lei che risponde a un'altra telefonata (cassa, 01/01/2027 19:37: un ordine spezzato
    // in due). Dopo i saluti, o senza quella parola appesa, vale come prima: con l'avviso di chiamata si passa da una telefonata all'altra senza che il cavo se
    // ne accorga, e lì «Dodi, buonasera» è davvero un altro ordine.
    // «La stessa telefonata»: se è già finita si guarda se la frase stava dentro (il secondo ascolto rilegge in ritardo, e la frase può saltare fuori a telefonata
    // chiusa); se è ancora in corso il cavo deve dirlo adesso (cavo.visto: se l'app smette di dirlo vale come prima).
    var stessa = function (t0) { return !!ord.colCavo && (ord.cavoFine != null ? t0.s < ord.cavoFine : (cavo.su || cavo.giu != null) && adesso() - cavo.visto < 3); };
    var appesa = function (f0, t0, k0) {
      var pr = t0.da > 0 ? f0.parole[t0.da - 1] : k0 > 0 && f0.s - frasi[k0 - 1].e < 2.5 ? frasi[k0 - 1].parole[frasi[k0 - 1].parole.length - 1] : null;
      return !!pr && /^(un|uno|una|il|due|tre|quattro|cinque|sei|menu|combo|con|col|altro|doppio)$/.test(pr.p || "");
    };
    for (k = 0; k < frasi.length && !nuovo; k++) {
      f = frasi[k];
      if (f.e < ord.da + 4) continue;
      var t = trovaFrase(f.parole, true);
      // (se si erano già salutati è un'altra telefonata anche quando la frase arriva attaccata alle chiacchiere: «vorrei due olive pizzeria dodi buonasera dimmi pure»)
      if (t && t.s >= ord.da + 4 && t.frase.dove === "telefono" && t.c >= 0.75 && (t.da <= 3 || salutati || trovaSaluto({ parole: f.parole.slice(0, t.da), e: t.s })) && !(stessa(t) && !salutati && appesa(f, t, k))) { nuovo = t; if (salutati) finoA = f.s; }
      // «prego, dimmi tutto» dopo un quarto di minuto che della telefonata non si sente più niente: è un cliente al banco, un altro ordine (vera, 29/12/2026 19:28: due ordini finiti in uno)
      if (!nuovo && ord.daFrase === "telefono" && f.s >= ord.da + 20) {
        var td = trovaFrase(f.parole, false), up = ord.da, kp; if (td && !td.frase.forte && !td.frase.saluto && td.da <= 2) { for (kp = 0; kp < k; kp++) if (utile(frasi[kp])) up = Math.max(up, frasi[kp].e); if (f.s - up >= N.senzaUtili) nuovo = td; }
      }
      // «ciao, dimmi» (o «buonasera, dimmi», «prego, dica») dopo qualche secondo di silenzio, con l'ordine di prima già completo: tocca a un altro. Il «dimmi» da solo no: può essere
      // la risposta a «scusa, ancora una cosa» (telefonate finte del 30/12/2026: due ordini in uno)
      if (!nuovo && k && f.s >= ord.da + 12) {
        var tc = trovaFrase(f.parole, false), prossima = frasi[k + 1], due2 = null;
        if (!tc || tc.frase.saluto) { if (f.parole.length <= 2 && prossima && prossima.s - f.e < 1.4) { due2 = trovaFrase(f.parole.concat(prossima.parole), false); if (due2 && !due2.frase.saluto && due2.da < f.parole.length) tc = due2; } }
        if (tc && !tc.frase.forte && !tc.frase.saluto && tc.da <= 1 && /^(ciao|buonasera|buongiorno|prego|salve) /.test(tc.frase.t) && f.s - frasi[k - 1].e >= 4 && tuttoDetto(f.s)) nuovo = tc;
      }
      // «buonasera, volevo ordinare…» quando qui c'è già tutto e da un po' non si dice più niente: è un'altra telefonata, anche se «Dodi» e i saluti di prima non si sono sentiti (30/12/2026)
      if (!nuovo && f.s >= ord.da + 12 && k && !f.parole.some(function (q) { return /^(grazie|ciao|arrivederci|serata)$/.test(q.p); })) {
        var tb = trovaFrase(f.parole, false), poi = frasi[k + 1], vuole = function (pp) { return pp.some(function (q) { return /^(vorrei|volevo|volevamo|vorremmo|posso|ordinare|ordino|prenotare)$/.test(q.p); }); };
        if (tb && tb.frase.saluto && /^(buon|salve)/.test(tb.frase.t) && tb.da <= 1 && f.s - frasi[k - 1].e >= 5 && (vuole(f.parole.slice(tb.a + 1)) || (poi && poi.s - f.e < 5 && vuole(poi.parole))) && (tuttoDetto(f.s) || (ord.conRighe && f.s - frasi[k - 1].e >= 7))) nuovo = tb;
      }
      // «dodi | due diavola e una bianca», da soli dopo un silenzio, con l'ordine di prima già completo: ha risposto a un'altra telefonata, non vuole un Dodi Burger (cassa, 30/12/2026)
      if (!nuovo && k && f.s >= ord.da + 12 && f.parole[0].p === "dodi" && !(f.parole[1] && /^(burger|hamburger|amburgo)$/.test(f.parole[1].p)) && f.s - frasi[k - 1].e >= 5 && f.parole[0].c >= 0.75 && tuttoDetto(f.s)) nuovo = { frase: { t: "dodi", tok: ["dodi"], dove: "telefono", forte: false }, da: 0, a: 0, c: Math.min(0.85, f.parole[0].c), s: f.parole[0].s, e: f.parole[0].e, liv: livelloDi(f.parole.slice(0, 1)) };
      var sf = f.s >= (ord.riapertoDa || 0) - 0.01 ? trovaSaluto(f) : null; if (sf && sf.forte) salutati = true;
    }
    if (nuovo) {
      resto2 = dentro.filter(function (q) { return q.s >= nuovo.s - 0.01; });
      // (dopo i saluti, quello che viene prima della frase nuova sono chiacchiere: non va né di qua né di là)
      ord.parole = dentro = dentro.filter(function (q) { return q.s < (finoA != null ? finoA : nuovo.s) - 0.01; }); frasi = inFrasi(dentro);
    }
    trovaCliente(frasi);
    // l'ultima frase utile, e il saluto dopo di lei
    if (!ord.conRighe) ord.conRighe = frasi.some(function (f1) { return utile(f1) && punti(f1.parole, N.sicuraFrase) >= 0.4; });
    ord.saluto = null; ord.poi = null; var salutoVero = null;
    frasi.forEach(function (f2) {
      var s = f2.s >= (ord.riapertoDa || 0) - 0.01 ? trovaSaluto(f2) : null, u = utile(f2);
      f2.saluto = s; f2.utile = u;
      // «grazie, a dopo, ciao, grazie, ciao ciao»: quando ci si saluta due volte e c'è già tutto la telefonata è finita, anche se subito dopo si sente ordinare: è un altro (vera, 29/12/2026 19:09)
      if (salutoVero == null && s && s.forte && quantiSaluti(f2.parole) >= 2 && tuttoDetto(f2.s)) salutoVero = s.e;
      if (salutoVero != null && f2.s > salutoVero + 0.3) return;
      if (ord.daFrase === "telefono" && vicinoComunque(f2.parole) && siParlaDiPizze(f2.parole)) ord.viva = Math.max(ord.viva || 0, f2.e);
      if (u && !(s && s.forte)) { ord.ultimoUtile = Math.max(ord.ultimoUtile, f2.e); if (ord.saluto != null && punti(f2.parole) >= 1) ord.saluto = null; }
      if (s && s.forte) { if (ord.saluto == null) ord.saluto = s.e; else ord.saluto = Math.min(s.e, ord.saluto + 4); }
      else if (s) ord.poi = s.e;
    });
    ord.salutoVero = salutoVero;
    if (opz.diario) frasi.forEach(function (f3) { if (!(salutoVero != null && f3.s > salutoVero + 0.3) && f3.e > visto && (nuovo || fronte() - f3.e >= P_PAUSA)) { diarioFrase(f3, ord); visto = f3.e; } });
    if (nuovo) {
      chiudi("silenzio", "un altro ordine", ord.saluto != null ? ord.saluto : codaDi(Math.max(ord.ultimoUtile, ord.da)));
      archivia(); parole = resto2;
      apri({ fonte: nuovo.frase.dove === "telefono" ? "telefono" : "banco", sicurezza: 0.6 + 0.3 * nuovo.c, frase: nuovo.frase, da: nuovo.e, inizio: nuovo.s, come: "frase", liv: nuovo.liv, c: nuovo.c });
      return;
    }
    scrivi(false);
    controllaFine();
  }
  var CORTESIE = {};
  "ciao grazie mille arrivederci arrivederla buona buonasera serata giornata a dopo si ok va bene benissimo prego anche te lei perfetto posto e presto ci vediamo di niente [unk]".split(" ").forEach(function (x) { CORTESIE[x] = true; });
  function trovaSaluto(f) {
    var pp = f.parole, meglio = null;
    T.saluti.forEach(function (s) {
      var da = 0, q;
      while ((q = cerca(pp, s.tok, da))) {
        da = q.da + 1;
        if (sicurezzaDi(pp.slice(q.da, q.a + 1)) < 0.6) continue;
        // dopo il saluto si continua a ordinare («ciao, vorrei due margherite»): non chiude
        if (pp.slice(q.a + 1).filter(function (x) { return !CORTESIE[x.p]; }).length >= 2) continue;
        // «ciao» di chi arriva non è quello di chi va via
        if (s.tok[0] === "ciao" && !ord.conRighe && f.e - ord.da < 9 && !cerca(pp, ["grazie", "ciao"]) && !cerca(pp, ["ciao", "ciao"]) && !cerca(pp, ["ciao", "grazie"])) continue;
        if (!meglio || (s.forte && !meglio.forte) || (!!s.forte === meglio.forte && pp[q.a].e > meglio.e)) meglio = { forte: !!s.forte, e: pp[q.a].e, da: q.da };
      }
    });
    return meglio;
  }
  // Il testo dell'ordine. Nella frase del saluto l'orecchio scrive spesso un prodotto che non c'è («ok, a dopo» -> «coca a dopo»):
  // lì un prodotto vale solo se ha la sua quantità davanti. Le voci lontane sentite male (la sala) restano fuori.
  function testoOrdine(fino) {
    var pezzi = [], tutte = inFrasi(ord.parole), chi = chiOrdina(tutte); ord.tolte = 0; ord.ripetute = 0;
    function troppoLontano(pp) { return ord.vicino > -110 && livelloDi(pp) < ord.vicino - (ord.daFrase === "telefono" ? quantoLontano(pp) : sicurezzaDi(pp) < 0.9 ? N.lontano : N.clienteLontano) && !vicinoComunque(pp); }
    // «allora, due… | classic»: detto subito dopo o subito prima di una frase tenuta, con la stessa forza: è la stessa persona
    function comeVicina(k) { var f = tutte[k], l = livelloDi(f.parole); return f.parole.every(function (q) { return q.grande; }) && [tutte[k - 1], tutte[k + 1]].some(function (g, j) { return g && (j ? g.s - f.e : f.s - g.e) <= 1.6 && Math.abs(livelloDi(g.parole) - l) <= 6 && !soloRumore(g, chi) && !troppoLontano(g.parole); }); }
    tutte.forEach(function (f, k) {
      if (fino != null && f.s > fino + 0.2) return;
      if (soloRumore(f, chi)) { ord.tolte++; return; }
      var pp = f.parole, s = trovaSaluto(f);
      if (troppoLontano(pp) && !comeVicina(k)) return;
      // «a nome rossi grazie ciao» in un fiato: il nome resta (prima si perdeva: si teneva solo da «grazie» in poi). Si toglie solo se lì in mezzo c'è un prodotto senza numero
      // («solo panino, perfetto, a dopo, ciao grazie» risposto a «con patatine o solo panino?» resta: era sparito, e la domanda restava aperta. Telefonata vera del 30/12/2026, 13:45)
      if (s && s.forte && s.da && ord.conRighe && !(pp.slice(0, s.da).every(function (q) { return q.grande; }) && pp.slice(0, s.da).some(function (q) { return RISPONDE.test(q.p); })) && !pp.slice(0, s.da).some(function (q) { return T.numeri[q.p] != null || q.p === "un'"; }) && detto(pp.slice(0, s.da).map(function (q) { return q.w; }).join(" ")).righe.length) {
        var conNome = cerca(pp.slice(0, s.da), ["a", "nome"]); pp = pp.slice(conNome ? conNome.da : s.da);
      }
      pezzi.push({ t: inTesto(pp), chi: chiParla(f.parole), c: sicurezzaDi(pp), timbro: timbroDi(f.parole), mezzo: !!opz.giudice && nelMezzo(f.parole) });
    });
    pezzi = unisciVoci(pezzi);
    // più di metà dei prodotti li ha detti la ragazza: l'ordine l'ha già ripetuto lei, anche quando il cliente non si è sentito
    var dette = 0, sue = 0; pezzi.forEach(function (x) { var n = detto(x.t).righe.length; dette += n; if (x.chi === "lei") sue += n; }); ord.daLei = dette > 0 && sue * 2 > dette;
    return pezzi.map(function (x) { return x.t; }).join(" | ");
  }
  var RISPONDE = /^(?:sol[oaei]|soltanto|con|senza|menu|cott[aoei]|media|medio|sangue|tagliat[aeio]|inter[aeio]|normal[ei]|zero|frizzante|naturale|quell[aoei]|anche|bianca|rossa|lattina|bottiglia|patatine)$/;
  // Un'ora tagliata a metà dalla voce di un altro non si scrive intera, si chiede: «per le otto meno |» per il cervello è un'ora sentita a metà
  var ORA_NUDA = /(?:^| )(?:per le|alle|verso le|per l'|all'|per) (?:una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici)(?: e)?$/;
  function inTesto(pp) {
    var t = ""; pp.forEach(function (q, k) { t += (t && !/ \| $/.test(t) ? " " : "") + q.w; if (q.tagliata && ORA_NUDA.test(t)) t = t.replace(/ e$/, "") + " meno" + (k < pp.length - 1 ? " | " : ""); else if (q.grande && q.pausa && k < pp.length - 1) t += " | "; });      // l'orecchio grande sente dove finisce la frase
    return t;
  }
  // di quanti dB la frase è più forte a sinistra (meno di zero: a destra); niente se l'altro lato non l'ha sentita
  function quantoDiQua(pp) { var d = pp.filter(function (q) { return q.dl != null; }).map(function (q) { return q.dl; }); return d.length ? arr(quantile(d, 0.5), 0) : null; }
  function nelMezzo(pp) { return pp.filter(function (q) { return q.dl != null && Math.abs(q.dl) <= 16; }).length * 2 > pp.length; }
  // Chi ha detto la frase: la ragazza sta lì, con la voce piena e forte come nella sua frase d'apertura; il cliente è più basso, o ha la voce tagliata del telefono
  function chiParla(pp) {
    if (!(ord.lei > -110)) return "";
    var t = timbroDi(pp), l = livelloDi(pp);
    if (t === "telefono") return "lui";
    if (nelMezzo(pp)) return "lei";      // coi due lati: il telefono si sente da una parte sola, lei che sta nel mezzo da tutte e due
    return l >= ord.leiVera - 6 ? "lei" : l <= ord.leiVera - 9 ? "lui" : "";
  }
  var dettoPrima = {}, quantiDetti = 0;
  function detto(t) {
    if (dettoPrima[t]) return dettoPrima[t];
    if (++quantiDetti > 400) { dettoPrima = {}; quantiDetti = 1; }
    var r; try { r = C.capisci(t, {}); } catch (e) { r = { righe: [] }; }
    return (dettoPrima[t] = { righe: r.righe.filter(function (x) { return x.cat !== "menu"; }), ora: r.ora || "", nome: r.nome || "" });
  }
  // La ragazza ripete l'ordine. Lei si sente bene, il cliente dal vivavoce no: se quello che ripete è lo stesso ordine, valgono le parole sue e quelle del cliente si tolgono, se
  // no la stessa pizza sentita male da lui e bene da lei usciva due volte (telefonate finte del 29/12: 14 righe in più su 87). Quello che dice lei di diverso resta al cervello:
  // quando propone («vuole anche una coca?»), quando lo dice più corto del cliente (le modifiche non si perdono), quando i numeri non tornano e lui si era sentito bene.
  var OFFRE = / (?:vuole|vuoi|volete|gradisce|anche|altro|altra|altri|altre|aggiungo|aggiungiamo|metto|mettiamo|finit[aeio]|abbiamo|oppure|invece|anzi|togli|tolgo|senza che|quale|quali|che|cosa|come|costa|costano|euro) /;
  var RIPETE = /^(?:(?:ok|si|perfetto|va bene|bene|benissimo) )*(?:allora|quindi|dunque|ripeto|ricapitolo|ricapitoliamo|riepilogo|riepiloghiamo)(?: |$)/;
  var RIFIUTA = /^((?:[^|]*? )?(?:mi dispiace|purtroppo|è finit[ao]|sono finit[ei]|non (?:la|lo|le|li|ne|ce l'|ce n'|l'|ce )?(?:abbiamo|facciamo|ho|c'è))(?: no)?)(?: \|)? (?:(?:allora|ok|va|bene|ah|beh|e|guarda|facciamo|fai|dammi|prendo) )*(?:un|una|uno|un'|due|tre|quattro|cinque|sei) /;
  function dentroDi(a, b) { a = a || []; b = b || []; for (var k = 0; k < a.length; k++) if (b.indexOf(a[k]) < 0) return false; return true; }
  // due mezzi metri sono lo stesso solo se hanno almeno un gusto uguale: «uno tutto margherita» e «l'altro metà crudo e metà salsiccia» sono due (30/12/2026)
  function stessiGusti(a, b) { return a.gusti.some(function (x) { return b.gusti.some(function (y) { return y.n === x.n; }); }); }
  function laRipete(suoi, sue, sicura, chiaro) {
    var libere = sue.slice(), uguali = 0, male = false, rimaste = [];
    suoi.forEach(function (p) {
      for (var k = 0; k < libere.length; k++) if (libere[k].n === p.n && libere[k].cat === p.cat && (p.cat !== "mezzometro" || !(p.gusti || []).length || !(libere[k].gusti || []).length || stessiGusti(p, libere[k]))) break;
      if (k === libere.length) { rimaste.push(p); return; }
      var g = libere.splice(k, 1)[0]; uguali++;
      if (!dentroDi(p.mod, g.mod) || !dentroDi(p.note, g.note) || (p.gusti || []).length > (g.gusti || []).length || (chiaro && p.qta !== g.qta)) male = true;
    });
    // «una diavola senza cipolla» sentita «una diavola, una cipolla»: la cipolla di troppo è la modifica che dice lei
    rimaste = rimaste.filter(function (p) { return !sue.some(function (g) { return (g.mod || []).some(function (m) { return m.replace(/^[^A-Z]+/, "") === p.n; }); }); });
    if (male || sue.length < uguali + rimaste.length) return uguali ? "allora" : "";
    if (!rimaste.length) return "si";
    if (!sicura || (!uguali && rimaste.length > 3)) return uguali ? "allora" : "";
    // Lui si è capito bene e non torna nemmeno una riga: è lui che va avanti, con la voce presa per quella di lei («una vecchia modena, una capricciosa senza» | «…e una margherita»: le prime
    // due sparivano, 30/12/2026). Si crede a lei solo se ha detto una cosa sola, al posto di una sola che le somiglia
    if (!uguali && chiaro && root.DodiVicino && !(rimaste.length === 1 && sue.length === 1 && root.DodiVicino.distanza(piana(rimaste[0].n), piana(sue[0].n)) <= 0.4)) return "";
    // i nomi sentiti male: al loro posto lei ne dice altrettanti con lo stesso numero, e dello stesso genere: una «diavola» capita bene non diventa una «cola» (il genere può
    // cambiare solo se da lui si era capito male e almeno metà dell'ordine torna)
    return rimaste.every(function (p) {
      for (var k = 0; k < libere.length; k++) if (((!chiaro && uguali >= rimaste.length) || genere(libere[k].cat) === genere(p.cat)) && (libere[k].qta === p.qta || !p.qtaDetta || p.dubbio)) { libere.splice(k, 1); return true; }
      return false;
    }) ? "si" : uguali ? "allora" : "";
  }
  function genere(c) { return c === "calzone" || c === "mezzometro" ? "pizza" : c; }
  var ORE_DETTE = ["dodici", "una", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci", "undici"], MINUTI_DETTI = { "00": "", "05": " e cinque", "10": " e dieci", "15": " e un quarto", "20": " e venti", "25": " e venticinque", "30": " e mezza", "35": " e trentacinque", "40": " e quaranta", "45": " e tre quarti", "50": " e cinquanta", "55": " e cinquantacinque" };
  function oraAParole(o) { var m = /^(\d\d):(\d\d)$/.exec(o || ""); return !m || MINUTI_DETTI[m[2]] == null ? "" : (+m[1] % 12 === 1 ? "per l'" : "per le ") + ORE_DETTE[+m[1] % 12] + MINUTI_DETTI[m[2]]; }
  function unisciVoci(pz) {
    // se il cliente ha la voce del telefono, una voce piena è di lei anche quando parla un po' più piano
    if (pz.some(function (x) { return x.timbro === "telefono"; })) pz.forEach(function (x) { if (!x.chi && x.timbro === "vicino") x.chi = "lei"; });
    if (!pz.some(function (x) { return x.chi === "lei" && detto(x.t).righe.length; }) || !pz.some(function (x) { return x.chi === "lui" && detto(x.t).righe.length; })) return pz;
    var tiene = [], k = 0;
    while (k < pz.length) {
      var x = pz[k];
      if (x.chi !== "lei" || !detto(x.t).righe.length || OFFRE.test(" " + x.t + " ")) { tiene.push(x); k++; continue; }
      // tutto quello che dice lei di fila
      var sue = [x], j = k + 1, prima = k && pz[k - 1].chi === "lei" ? pz[k - 1].t : "";
      while (j < pz.length && pz[j].chi === "lei" && !OFFRE.test(" " + pz[j].t + " ")) sue.push(pz[j++]);
      while (sue.length > 1 && !detto(sue[sue.length - 1].t).righe.length) { sue.pop(); j--; }
      var vG = detto(sue.map(function (y) { return y.t; }).join(" | ")).righe, scritti = tiene.filter(function (y) { return detto(y.t).righe.length; }), fatto = "", allora = false, da;
      // prima si guarda se è tutto l'ordine, poi se è solo l'ultimo pezzo («…e una diavola» «una diavola»)
      for (da = 0; da < scritti.length && !fatto; da++) {
        var suoi = scritti.slice(da); if (!suoi.some(function (y) { return y.chi === "lui"; })) break;
        var vP = detto(suoi.map(function (y) { return y.t; }).join(" | ")).righe, delTelefono = suoi.every(function (y) { return y.chi !== "lui" || y.timbro !== "vicino"; }) && tiene.some(function (y) { return y.timbro === "telefono"; }) &&
          sue.some(function (y) { return y.timbro === "vicino"; }) && sue.every(function (y) { return y.timbro !== "telefono"; });
        // coi due lati: quello che ripete lei si è sentito da tutte e due le parti, quello del cliente al telefono da una sola
        if (!delTelefono && ord.daFrase === "telefono") delTelefono = sue.every(function (y) { return y.mezzo; }) && suoi.every(function (y) { return !y.mezzo && y.chi === "lui"; });
        var dopoOra = tiene.some(function (y) { var d = detto(y.t); return !!d.ora || !!d.nome; }) || RIPETE.test(sue[0].t) || RIPETE.test(prima);
        fatto = laRipete(vP, vG, delTelefono && (dopoOra || (da === scritti.length - 1 && tiene[tiene.length - 1] === suoi[0])), suoi.every(function (y) { return y.c >= 0.9; }));
        if (fatto === "allora") { allora = dopoOra; fatto = ""; }
        if (!fatto) continue;
        tiene = tiene.map(function (y) {
          if (suoi.indexOf(y) < 0) return y;
          var d = detto(y.t), resta = [oraAParole(d.ora), d.nome ? "a nome " + d.nome.toLowerCase() : ""].filter(Boolean).join(" ");      // «una diavola per le otto»: l'ora resta
          // «no, senza lattosio no, mi dispiace | allora una marinara…» in un pezzo solo: il rifiuto è di lei, e resta (senza, la pizza rifiutata tornava buona)
          var rif = RIFIUTA.exec(y.t); if (rif) resta = rif[1] + (resta ? " | " + resta : "");
          return resta ? { t: resta, chi: y.chi, c: y.c, timbro: y.timbro } : null;
        }).filter(Boolean); ord.ripetute = (ord.ripetute || 0) + 1;
      }
      // un numero o una modifica non tornano: lo si dice al cervello con la parola che apre un riepilogo, così non scrive tutto due volte e chiede
      if (!fatto && allora && !RIPETE.test(sue[0].t) && !RIPETE.test(prima)) sue[0] = { t: "allora " + sue[0].t, chi: "lei", c: sue[0].c, timbro: sue[0].timbro };
      sue.forEach(function (y) { tiene.push(y); }); k = j;
    }
    return tiene;
  }
  function scrivi(definitivo, fino) {
    if (!ord) return;
    var t = testoOrdine(fino), ora = orologio();
    // «Basta» (il tasto), e l'ordine del banco già confermato che lascia il passo al telefono: l'ordine finisce adesso, ma le ultime parole l'orecchio le sta
    // ancora capendo, o rileggendo. Nel testo fermo restano come si vedevano. Prima sparivano, e sulla schermata sparivano le righe: con «Basta» toccato entro
    // due secondi dall'ultima parola (cinque o più col secondo ascolto) si perdeva l'ultima frase, e se l'ordine era tutto lì spariva l'ordine (01/01/2027)
    if (definitivo && (fino == null || ord.conArrivo) && nastro.lista.length) t = testoInArrivo(t ? t.split(" ") : []);
    if (!definitivo) {
      if (ora - ultimoDisegno < 240 && !opz.senzaMicrofono) return;
      var arrivo = testoInArrivo(t ? t.split(" ") : []);
      if (arrivo === ultimoTesto) return;
      t = arrivo;
    }
    ultimoDisegno = ora; ultimoTesto = t;
    fonteDalSuono();
    avvisa("parole", { id: ord.id, testo: t, definitivo: !!definitivo, fonte: ord.fonte, sicurezza: arr(ord.sicurezza, 2), nomiIncerti: nomiIncerti(ord.parole), ripetuto: !!(ord.ripetute || ord.daLei), cavo: !!ord.colCavo });
  }
  // I nomi scritti ma poco sicuri. Un cognome che l'orecchio non conosce diventa quello più vicino che sa («Costi» → «conti»): sotto 0,9 di sicurezza stanno
  // 6 nomi sbagliati su 10 e solo 1 giusto su 10 (307 giusti e 209 sbagliati, voci finte, 29/12). La schermata li mostra in giallo
  function nomiIncerti(pp) { var o = []; pp.forEach(function (q) { if (q.c < 0.9 && T.nomi[piana(q.w)] && o.indexOf(q.w) < 0) o.push(q.w); }); return o; }
  // il suono conferma o corregge quello che dice la frase
  function fonteDalSuono() {
    if (ord.come === "tasto" || ord.colCavo) return;
    var con = 0, manca = 0;
    inFrasi(ord.parole).forEach(function (f) { if (f.s < ord.da || sicurezzaDi(f.parole) < 0.7) return; var x = timbroDi(f.parole); if (x === "telefono") manca += f.e - f.s; else if (x) con += f.e - f.s; });
    if (con + manca < 1.5) return;
    var quota = manca / (con + manca), detta = ord.daFrase, base = ord.come === "frase" ? (detta ? 0.75 : 0.55) : 0.4;
    ord.quotaTelefono = arr(quota, 2);
    var suono = quota >= 0.3 ? "telefono" : quota <= 0.1 ? "banco" : "";
    if (!suono) { ord.sicurezza = Math.min(ord.sicurezza, base); return; }
    if (!detta || ord.come !== "frase") { ord.fonte = suono; ord.sicurezza = Math.min(0.75, base + 0.2); return; }
    if (suono === detta) ord.sicurezza = Math.min(0.95, base + 0.2);
    // La frase dice telefono e il suono è pulito: può essere una telefonata di buona qualità. La frase dice banco e gli alti mancano: di solito è un telefono.
    else if (suono === "telefono" && quota >= 0.5) { ord.fonte = "telefono"; ord.sicurezza = 0.55; }
    else { ord.fonte = detta; ord.sicurezza = 0.55; }
  }

  // a che ora vera corrisponde un momento del nastro
  function oraVera(sec) {
    if (!nastro || !nastro.ore.length) return Date.now();
    var o = nastro.ore, k = o.length - 1; while (k > 0 && o[k].t > sec) k--;
    return o[k].w + (sec - o[k].t) * 1000;
  }
  // i secondi passano anche quando nessuno parla
  function tic() {
    if (nastro.lista.length && nastro.lista[0].finito && nastro.lista[0].forte) assembla();
    if (attesa && fronte() - attesa.e > N.attesaDebole) attesa = null;
    if (chiuso && fronte() - chiuso.fine > chiuso.riapre + 6) archivia();
    if (cavo.giu != null && adesso() - cavo.giu >= (cavoAperto() ? N.cavoScatto : N.cavoFermo)) {
      var giu = cavo.giu, suo = ord || (chiuso && chiuso.ord); cavo.giu = null; cavo.fine = giu;
      if (suo && suo.cavoFine == null && delCavo(suo, giu)) suo.cavoFine = giu;
      // Aperto subito dal cavo (cavoSubito) ma non era una telefonata: uno squillo, il telefono che si sveglia un attimo (meno di N.cavoVera secondi).
      // Si chiude come «nessun ordine»: la schermata lo butta se è vuoto e nessuno l'ha toccato
      else if (ord && ord.come === "cavo" && ord.cavoFine == null && giu - cavo.da < N.cavoVera) { ord.cavoFine = giu; ord.cavoPerche = "nessun ordine"; }
    }
    // Arriva una telefonata mentre è aperto un ordine nato prima (al banco): da quel momento l'app passa all'orecchio il telefono e non più la sala, quindi quell'ordine
    // si ferma lì. Solo se la telefonata è vera (N.cavoVera): uno squillo non ferma niente
    // Il banco ha la precedenza (vedi bancoPrima). Dopo N.cavoVera secondi si dice alla schermata che c'è una telefonata (apre di fianco l'ordine del telefono);
    // dopo N.cavoAttesa vuol dire che l'ordine lo sta prendendo al telefono: il banco si ferma lì, e sotto apriDalCavo() apre quello del telefono
    if (bancoAspetta()) {
      var rB = cavo.tratti[cavo.tratti.length - 1];
      if (!rB.detto && adesso() - rB.da >= N.cavoVera) { rB.detto = true; avvisa("attesa", { id: ord.id, su: true }); }
      if (adesso() - rB.da >= N.cavoAttesa) fermaPerTelefono(rB, false);
    }
    if (ord && !ord.colCavo && ord.cavoFine == null && cavo.su && adesso() - cavo.da >= N.cavoVera) {
      if (ord.da >= cavo.da - 3) { ord.colCavo = true; cavo.aperta = cavo.da; if (ord.come !== "tasto") ord.fonte = "telefono"; }      // (la frase della ragazza è arrivata un attimo prima del cavo: è la stessa telefonata)
      else if (!bancoPrima(ord)) { ord.cavoFine = cavo.da; ord.cavoPerche = "arriva una telefonata"; }
    }
    if (ord) { ord.ritardoMax = Math.max(ord.ritardoMax, ritardo()); controllaFine(); }
    // La telefonata dura da N.cavoApre secondi e nessun ordine si è aperto: lo apre il cavo, dall'inizio della telefonata. Una volta sola per telefonata: se poi l'ordine
    // viene chiuso o cancellato non si riapre da solo. (cavoApre: false lo spegne)
    // Si aspetta che l'orecchio abbia sentito davvero quei 4 secondi (fronte): se è in ritardo, la frase può ancora arrivare.
    apriDalCavo();
    if (opz.diario) diarioTic();
    // nessun ordine, nessuno che parla, niente in coda: è il momento di rifare gli orecchi nati da più di 45 minuti
    if (!ord && !attesa && !nastro.aperto && !nastro.chiusure.length && !nastro.scaldo) orecchi.forEach(function (o) { if (!o.coda.length && nastro.arrivati - o.natoA > N.ricrea * HZ) ricrea(o); });
  }
  // Alla cassa (accendi({ cavoSubito: 0 })) non si aspetta né la frase né i 4 secondi: l'ordine si apre appena il cavo dice che la telefonata c'è.
  // Dorjan, 31/12/2026, sera: «appena entra la chiamata e c'è la risposta "Dodi, buonasera", si apre subito la schermata»; aspettando di capire la frase la cassa
  // ci metteva qualche secondo, e chi era davanti non capiva se la telefonata era stata sentita. La frase arriva dopo, dentro l'ordine già aperto.
  // Si guarda a ogni blocco di suono (tic) e, con cavoSubito, anche nel momento stesso in cui il cavo lo dice (telefonata): 01/01/2027, «c'è una differenza di un
  // secondo da quando schiaccio rispondi a quando si apre l'ordine… se riesci a migliorare meglio». Prima erano quattro decimi più l'attesa del blocco (un quarto di secondo)
  function apriDalCavo() {
    var finC = cavo.su ? adesso() : cavo.giu != null ? cavo.giu : cavo.fine, subito = typeof opz.cavoSubito === "number";
    if (opz.cavoApre !== false && !ord && cavo.aperta !== cavo.da && finC != null && (subito ? cavo.su && finC - cavo.da >= opz.cavoSubito : finC - cavo.da >= N.cavoApre && fronte() - cavo.da >= N.cavoApre)) { cavo.aperta = cavo.da; apri({ fonte: "telefono", sicurezza: 0.9, frase: null, da: Math.max(0, cavo.da - 0.2), inizio: cavo.da, come: "cavo" }); if (ord && ord.come === "cavo" && cavo.dopoBanco === cavo.da) ord.dopoBanco = true; }
  }
  // al telefono ci si saluta sempre: finché non ci si è salutati, e all'ordine manca qualcosa, la telefonata non è finita
  function quantiSaluti(pp) { var t = " " + pp.map(function (q) { return q.p; }).join(" ") + " "; return (t.match(/ (?:ciao|arrivederci|arrivederla)(?= )/g) || []).length + (/ a dopo /.test(t) ? 1 : 0) + (/ buona (?:serata|giornata) /.test(t) ? 1 : 0); }
  // l'ordine è già completo a quel momento: almeno un prodotto e l'ora
  function tuttoDetto(fino) {
    var t; try { t = testoOrdine(fino - 0.3); if (ord.testoS !== t) { ord.testoS = t; var r = C.capisci(t, {}); ord.tuttoS = r.righe.length > 0 && !!r.oraTesto; } } catch (e) { return false; }
    return !!ord.tuttoS;
  }
  function pazienza() {
    if (!ord || (ord.come !== "frase" && ord.come !== "cavo") || ord.daFrase !== "telefono") return N;
    if (ord.provato !== ultimoTesto) {
      ord.provato = ultimoTesto; ord.manca = "tutto";
      try { var r = C.capisci(ultimoTesto || "", {}); if (r.righe.length && r.oraTesto) ord.manca = r.nome ? "" : "nome"; } catch (e) {}
    }
    return ord.manca === "tutto" ? N.telefono : ord.manca === "nome" ? N.soloNome : N;
  }
  function controllaFine() {
    if (!ord) return;
    var fr = fronte(), voce = Math.max(nastro.ultimaVoce / HZ, ord.da, ord.zittoDa || 0), zitto = Math.max(0, fr - voce), utile2 = Math.max(ord.ultimoUtile, ord.da), fermo = fr - Math.max(utile2, ord.zittoDa || 0);
    // Il cavo del telefono ha detto che la telefonata è finita: quello che il microfono sente dopo è la sala, non il cliente (31/12/2026: a telefonata chiusa una chiacchiera
    // ha aggiunto una pizza a un ordine giusto). Si aspetta solo che l'orecchio abbia finito di sentire fino a quel momento
    if (ord.cavoFine != null) { if (fr - ord.cavoFine >= 0.8 || adesso() - ord.cavoFine > 20 || (ord.cavoBanco && !sentitoPrima(ord.cavoFine))) chiudi("telefonata", ord.cavoPerche || "", ord.cavoFine); return; }
    // Finché il cavo dice che la telefonata c'è, l'ordine non si chiude per il silenzio: il cliente pensa, la ragazza scrive. Finisce quando riattaccano
    if (ord.colCavo && cavo.su) { if (adesso() - ord.da > N.massimo) chiudi("silenzio", "troppo lungo"); return; }
    // Il cavo tace da poco e non si sa ancora se hanno riattaccato: lo decide tic, dopo N.cavoFermo o N.cavoScatto. Chi si è salutato, con un ordine dentro, ha
    // finito: si chiude subito, come prima. Se no decide il cavo. Niente chiusura per il silenzio: se il cliente sta solo pensando, la telefonata riprende.
    // E un ordine ancora vuoto non si chiude per un saluto sentito prima. Vera, 01/01/2027 19:07: «grazie ciao» nei primi tre secondi (lei salutava chi usciva),
    // il cavo ha perso la telefonata per un secondo e l'ordine si è chiuso lì; il cliente ha ordinato subito dopo e non è stato scritto niente.
    // (l'ordine aperto col tasto resta com'era)
    if (ord.come !== "tasto" && cavoAperto()) {
      if (ord.conRighe && ord.salutoVero != null && fr - ord.salutoVero >= 0.8) return chiudi("saluto", "", ord.salutoVero);
      if (ord.conRighe && ord.saluto != null && ord.saluto >= utile2 - 3 && fr - ord.saluto >= N.dopoSaluto) return chiudi("saluto", "", ord.saluto);
      if (adesso() - ord.da > N.massimo) chiudi("silenzio", "troppo lungo");
      return;
    }
    if (ord.come === "tasto") {
      if (adesso() - ord.da > N.massimo) return chiudi("silenzio", "troppo lungo");
      if (opz.banco !== "tasto") return;                 // (fuori dalla cassa resta com'era: finché non si tocca «Basta»)
      if (bancoAspetta()) return;                        // (sta rispondendo al telefono: l'ordine del banco aspetta, non si chiude)
      var Tt = N.tasto;
      if (ord.saluto != null && ord.saluto >= utile2 - 3 && fr - ord.saluto >= Tt.dopoSaluto) return chiudi("saluto", "", ord.saluto);
      if (ord.conRighe) {
        if (zitto >= (ord.poi != null && ord.poi >= utile2 - 1 ? Tt.silenzioPoi : Tt.silenzio)) return chiudi("silenzio", "", codaDi(utile2));
        if (fermo >= Tt.senzaUtili) return chiudi("silenzio", "si parla d'altro", codaDi(utile2));
      } else if (fr - ord.da >= Tt.vuoto && fermo >= Tt.silenzio) return chiudi("silenzio", "nessun ordine", utile2);
      return;
    }
    if (ord.salutoVero != null && fr - ord.salutoVero >= 0.8) return chiudi("saluto", "", ord.salutoVero);
    // salutati: si chiude dopo 2 secondi, anche se in sala si continua a parlare (chi ricomincia davvero riapre)
    if (ord.saluto != null && ord.saluto >= utile2 - 3 && fr - ord.saluto >= N.dopoSaluto) return chiudi("saluto", "", ord.saluto);
    var P = zitto >= N.silenzioPoi || fermo >= N.silenzio ? pazienza() : N;
    if (P !== N && ord.viva > utile2 && fermo < N.telefonoInTutto) fermo = Math.max(0, fr - ord.viva);
    if (ord.conRighe) {
      if (zitto >= (ord.poi != null && ord.poi >= utile2 - 1 ? P.silenzioPoi : P.silenzio)) return chiudi("silenzio", "", codaDi(utile2));
      if (fermo >= P.senzaUtili) return chiudi("silenzio", "si parla d'altro", codaDi(utile2));
    } else if (zitto >= P.silenzio + 3 || (fr - ord.da >= P.vuoto && fermo >= (P.fermo || N.silenzio))) return chiudi("silenzio", "nessun ordine", utile2);
    if (fr - ord.da > N.massimo) chiudi("silenzio", "troppo lungo");
  }
  // Dopo l'ultima frase che serve la telefonata va avanti ancora un po': «per che ora? | tra mezz'ora ce la fai? | sì, come ti chiami? | Matteo». Se chi chiude (un altro ordine, il silenzio)
  // taglia lì si perdono l'ora e il nome: si tiene quello che è stato detto di seguito, senza pause lunghe. Prodotti non ce ne sono, se no era una frase che serve (30/12/2026)
  function codaDi(fine) {
    var f = fine; inFrasi(ord.parole).forEach(function (x) { if (x.e > f && x.s - f <= 2.5 && x.e - fine <= 10) f = x.e; }); return f;
  }
  function chiudi(motivo, perche, quandoE) {
    var o = ord, fine = quandoE == null ? adesso() : quandoE, riapreP = motivo === "silenzio" && perche !== "un altro ordine" ? pazienza().riapre : N.riapre;
    // quello che si è sentito dopo la fine è di qualcun altro: fuori dall'ordine
    scrivi(true, motivo === "tasto" ? null : motivo === "saluto" ? fine + (o.salutoVero != null ? 0.1 : 4) : fine);
    o.motivo = motivo; o.perche = perche || ""; o.fine = fine; o.testo = ultimoTesto;
    if (motivo !== "tasto") { var dopo = o.parole.filter(function (q) { return q.s > fine + 0.2; }); o.parole = o.parole.filter(function (q) { return q.s <= fine + 0.2; }); if ((motivo === "silenzio" && perche !== "un altro ordine") || o.salutoVero != null || motivo === "telefonata") parole = dopo.concat(parole); }
    if (o.fuori && o.fuori.length && cavo.su) parole = o.fuori.filter(function (q) { return (q.s + q.e) / 2 >= cavo.da - 0.3; }).concat(parole).sort(function (x, y) { return x.s - y.s; });
    // (e quello che si è sentito in sala dopo la fine dell'ordine del telefono, messo da parte in guardaDentro, torna fra le parole per chi ordina dopo)
    if (o.sala && o.sala.length && motivo !== "tasto") parole = o.sala.filter(function (q) { return q.s > fine + 0.2; }).concat(parole).sort(function (x, y) { return x.s - y.s; });
    ord = null; chiuso = { ord: o, fine: fine, riapre: riapreP };
    visto = o.salutoVero != null || motivo === "telefonata" ? Math.max(visto, fine + 0.2) : Math.max(visto, fronte() - 0.01); senza = []; attesa = null; nastro.daScaldare = true;
    // l'orecchio riparte da zero per il prossimo cliente, se non sta già ascoltando qualcos'altro
    if (!nastro.aperto && !nastro.chiusure.length) rinfresca();
    avvisa("fine", { id: o.id, motivo: motivo, perche: o.perche, fonte: o.fonte, sicurezza: arr(o.sicurezza, 2) });
    if (motivo === "tasto") archivia();
  }

  // =====================================================================================================================
  // 8. IL DIARIO (solo con opzioni.diario): episodi e domande di servizio. Solo testo, niente nomi e niente numeri di telefono
  // =====================================================================================================================
  var ritiro = null;          // chi viene a ritirare: non è un ordine, ma nel diario si segna
  function copriNomi(t) {
    var out = [], tt = String(t).split(" "), k, corsa = [];
    function svuota() { if (corsa.length >= 4) out.push("NUMERO"); else out = out.concat(corsa); corsa = []; }
    for (k = 0; k < tt.length; k++) {
      var p = piana(tt[k]).replace(/[^a-z0-9']/g, "");
      if (p && (T.numeri[p] != null || p === "zero" || /^\d+$/.test(p))) { corsa.push(tt[k]); continue; }
      svuota();
      var costa = p === "costa" && k && /^quant/.test(piana(tt[k - 1]));
      if ((T.nomi[p] || COPERTI[p]) && !costa) { if (out[out.length - 1] !== "NOME") out.push("NOME"); } else out.push(tt[k]);
    }
    svuota();
    return out.join(" ").replace(/\d{5,}/g, "NUMERO");
  }
  function contaRighe(righe) {
    var c = { pizze: 0, mezzometro: 0, burger: 0, fritti: 0, piadine: 0 };
    righe.forEach(function (r) { if (r.cat === "mezzometro") c.mezzometro += r.qta; else if (r.cat === "pizza" || r.cat === "calzone") c.pizze += r.qta; else if (r.cat === "burger") c.burger += r.qta; else if (r.cat === "fritto") c.fritti += r.qta; else if (r.cat === "piadina") c.piadine += r.qta; });
    return c;
  }
  function domandeIn(pp) {
    var out = [];
    T.domande.forEach(function (q) {
      for (var k = 0; k < q.d.length; k++) {
        var x = cerca(pp, q.d[k]);
        if (!x) continue;
        var sua = pp.slice(x.da, x.a + 1);
        if (sicurezzaDi(sua) < 0.9 || sicurezzaDi(pp) < 0.8) continue;
        out.push({ id: q.id, nome: q.nome, muta: q.muta, s: sua[0].s }); break;
      }
    });
    return out;
  }
  function diarioFrase(f, o) {
    var dd = domandeIn(f.parole);
    dd.forEach(function (q) {
      if (o) { o.domande = o.domande || []; if (o.domande.indexOf(q.id) < 0) o.domande.push(q.id); }
      if (!q.muta) avvisa("domanda", { id: q.id, nome: q.nome, a: q.s, dentro: o ? o.id : (ritiro ? ritiro.id : "") });
    });
    if (o) return;
    var ids = dd.map(function (q) { return q.id; });
    var nome = !!cerca(f.parole, ["a", "nome"]);
    var segni = (ids.indexOf("ritiro") >= 0 ? (sicurezzaDi(f.parole) >= 0.92 ? 2 : 1) : 0) + (ids.indexOf("pronta") >= 0 ? 1 : 0) + (ids.indexOf("conto") >= 0 ? 1 : 0) + (ids.indexOf("carta") >= 0 || ids.indexOf("contanti") >= 0 ? 1 : 0) + (nome && ids.length ? 1 : 0);
    if (segni >= 1 && !ritiro) ritiro = { id: nuovoId(), s: f.s, e: f.e, punti: 0, domande: [], suoni: [] };
    if (ritiro && (segni || f.s - ritiro.e < 6)) {
      ritiro.e = Math.max(ritiro.e, f.e); ritiro.punti += segni;
      ids.forEach(function (x) { if (ritiro.domande.indexOf(x) < 0) ritiro.domande.push(x); });
    }
  }
  function diarioTic() {
    if (ritiro && (ord || fronte() - ritiro.e > 12)) {
      var r = ritiro; ritiro = null;
      if (r.punti >= 2 && r.e - r.s > 1) avvisa("episodio", { id: r.id, tipo: "ritiro", sicurezza: arr(Math.min(0.9, 0.35 + 0.15 * r.punti), 2), aperto: "parole", frase: "", inizio: r.s, fine: r.e, comanda: "", righe: [], conta: contaRighe([]), ora: "", dubbi: [], domande: r.domande.filter(function (x) { return x !== "ritiro"; }), motivo: "silenzio", riaperto: 0, ritardo: 0, rumore: arr(rumore, 0) });
    }
  }
  // Una riga per frase: a che secondo, quanto è forte, quanto sta sopra il rumore, sicurezza, timbro (t telefono, v voce), da che lato, e le parole coi nomi coperti. Ci sono anche le frasi
  // rimaste fuori dall'ordine: senza queste misure non si capisce come arriva davvero il cliente dal vivavoce (29/12/2026)
  // (in tutto non più di 3.500 lettere: l'archivio rifiuta le righe sopra le 8.000, e con quella si fermerebbe tutto il diario)
  function frasiDi(o) {
    var lunghe = 0;
    return inFrasi(o.parole).map(function (f) {
      var pp = f.parole, t = timbroDi(pp);
      return [arr(f.s - o.da, 1), arr(livelloDi(pp), 0), arr(quantile(pp.map(function (q) { return q.sopraM == null ? 0 : q.sopraM; }), 0.5), 0), Math.round(sicurezzaDi(pp) * 100), t ? t.charAt(0) : "", quantoDiQua(pp), copriNomi(pp.map(function (q) { return q.w; }).join(" ").replace(/\[unk\]/g, "\u2026")).slice(0, 120)];
    }).filter(function (x) { lunghe += JSON.stringify(x).length + 1; return lunghe <= 3500; });
  }
  // i due orecchi a confronto: a che secondo, quello piccolo, quello grande, quanto ci ha messo. Serve a decidere quale tenere, sulle telefonate vere (non più di 2.200 lettere)
  function confronto(o) {
    var lunghe = 0;
    return (nastro && nastro.doppie || []).filter(function (x) { return x.s >= o.da - 3 && x.s <= (o.fine || 1e9) + 1; }).map(function (x) { return [arr(x.s - o.da, 1), copriNomi(x.p).slice(0, 110), x.g == null ? x.come : copriNomi(x.g).slice(0, 130), x.ms].concat(x.f && x.f.app != null ? [copriNomi(x.f.app).slice(0, 130)] : []); }).filter(function (x) { lunghe += JSON.stringify(x).length + 1; return lunghe <= 2200; });
  }
  function diarioChiudi(o) {
    var c = C.capisci(o.testo || "", {}), dubbi = [];
    // nessuna frase sentita bene parlava di prodotti (una domanda, uno sbaglio di numero): quello che sembra un ordine è solo un dubbio
    // (se però l'ha aperto la ragazza, c'è l'ora e si sono salutati o c'è il nome, un ordine c'è stato per davvero)
    var intero = (o.come === "frase" || o.come === "cavo") && !!c.ora && (o.motivo === "saluto" || o.motivo === "telefonata" || !!c.nome);
    if (!o.conRighe && !intero && o.come !== "tasto" && c.righe.length) { dubbi.push("forse: " + c.righe.map(function (r) { return r.qta + " " + r.n; }).join(", ")); c = { righe: [], nonCapito: [], avvisi: c.avvisi, ora: "", oraTesto: "", nome: "" }; }
    c.righe.map(C.vera || function (r) { return r; }).forEach(function (r) { if (r.dubbio) dubbi.push(r.n + ": " + r.dubbio); });
    if (c.nonCapito.length) dubbi.push("sentito e non messo: " + c.nonCapito.join(", "));
    if (c.nomeChiesto) dubbi.push("nome non capito");
    c.avvisi.forEach(function (x) { x = /allergi/.test(x) ? "allergie o intolleranze nominate" : /per che giorno/.test(x) ? "ha detto " + (/\u00ab([^\u00bb]+)\u00bb/.exec(x) || ["", "un altro giorno"])[1] : ""; if (x && dubbi.indexOf(x) < 0) dubbi.push(x); });
    var vera = c.righe.length > 0;
    avvisa("episodio", {
      // quello che si è sentito dentro l'ordine, coi nomi e i numeri coperti: serve a capire perché una riga manca
      testo: copriNomi((o.testo || "").replace(/\[unk\]/g, "…")).slice(0, 700), c: arr(sicurezzaDi(o.parole.length ? o.parole : [{ c: 0 }]), 2),
      id: o.id, tipo: o.fonte === "telefono" ? "telefonata" : vera ? "banco" : "altro", sicurezza: arr(o.sicurezza, 2), aperto: o.come, frase: o.frase, inizio: o.inizio, fine: o.fine,
      comanda: copriNomi(C.riassunto({ righe: c.righe, oraTesto: c.oraTesto, nome: "" }).replace(/ \| - \| -$/, "").replace(/ \| -$/, "")),
      righe: c.righe.filter(function (r) { return r.cat !== "menu"; }).map(C.vera || function (r) { return r; }).map(function (r) { var y = { q: r.qta, n: r.n, c: r.cat }; if (r.mod.length) y.m = r.mod.slice(); if (r.note.length) y.t = r.note.slice(); if (r.gusti) y.g = r.gusti.map(function (g) { return g.n; }); return y; }),
      conta: contaRighe(c.righe), ora: c.ora || "", nome: c.nome ? "NOME" : "", dubbi: dubbi.map(copriNomi), domande: (o.domande || []).filter(function (x) { return x !== "ritiro"; }), tolte: o.tolte || 0, ripetuto: !!(o.ripetute || o.daLei || c.riletto),
      motivo: o.motivo + (o.perche ? " (" + o.perche + ")" : ""), riaperto: o.riaperto, ritardo: arr(o.ritardoMax, 1), rumore: arr(rumore, 0), livello: arr(o.vicino, 0), lei: o.leiVera > -110 ? arr(o.leiVera, 0) : null, frasi: frasiDi(o), grande: confronto(o), telefono: o.quotaTelefono == null ? null : o.quotaTelefono
    });
  }

  // =====================================================================================================================
  // 9. IL MICROFONO (il modo giusto di aprirlo sta in voce/microfono.js; qui c'è chi lo tiene d'occhio tutta la sera)
  // =====================================================================================================================
  var M = null, ctx = null, flusso = null, sorgente = null, nodo = null, mic = null, guardia = null, acceso = false, primoTocco = false;
  // Il motore audio si rifà a ogni apertura: sulla cassa, dopo un cambio di modo, quello vecchio può restare fermo (visto il 28/12: 0 blocchi).
  // Dentro l'app i campioni sono già pronti (16.000 al secondo): si prendono dal suo serbatoio, che ne tiene due secondi, e si danno all'orecchio.
  // Passando dai due motori audio della pagina, sulla cassa, il suono arrivava spezzato: misurati il 28/12 sulla T2s 79 buchi in 20 secondi, 12 secondi di
  // vuoto infilati in mezzo alle parole (e zero ordini in tutta la serata, col microfono sano). Dal serbatoio: zero buchi, e il primo ordine scritto giusto.
  var pompa = null;
  function latiDelMicrofono() { try { return root.DodiNativo && root.DodiNativo.lati && root.DodiNativo.leggiDue ? Number(root.DodiNativo.lati()) : 0; } catch (e) { return 0; } }
  function diretta() { return !!(root.DodiNativo && root.DodiNativo.leggi && opz.strada !== "vecchia"); }
  // i campioni di un lato, a blocchi come se venissero da un microfono suo
  function versaPezzo(P, y) {
    for (var i = 0; i < y.length; i++) { P.x[P.n++] = y[i]; if (P.n === BLOCCO) { P.n = 0; var x = P.x; P.x = new Float32Array(BLOCCO); misuraMic(x); dalMicrofono(x, HZ); if (pompa !== P) return; } }
  }
  function versaDue(P) {
    var s, b, n, i, u, v; try { s = root.DodiNativo.leggiDue(); } catch (e) { return; }
    if (!s) return;
    b = root.atob(s); n = b.length >> 2; var S = new Float32Array(n), D = new Float32Array(n);
    for (i = 0; i < n; i++) { u = b.charCodeAt(4 * i) | (b.charCodeAt(4 * i + 1) << 8); v = b.charCodeAt(4 * i + 2) | (b.charCodeAt(4 * i + 3) << 8); S[i] = (u > 32767 ? u - 65536 : u) / 32768; D[i] = (v > 32767 ? v - 65536 : v) / 32768; }
    opz.lati.arriva(S, D, function (y) { if (pompa === P) versaPezzo(P, y); });
  }
  function versa() {
    var P = pompa, s, b, n, i, v; if (!P || !acceso) return;
    if (P.due) { versaDue(P); return; }
    try { s = root.DodiNativo.leggi(); } catch (e) { return; }
    if (!s) return;
    b = root.atob(s); n = b.length >> 1;
    for (i = 0; i < n; i++) {
      v = b.charCodeAt(2 * i) | (b.charCodeAt(2 * i + 1) << 8); P.x[P.n++] = (v > 32767 ? v - 65536 : v) / 32768;
      if (P.n === BLOCCO) { P.n = 0; var x = P.x; P.x = new Float32Array(BLOCCO); misuraMic(x); dalMicrofono(x, HZ); if (pompa !== P) return; }
    }
  }
  function attaccaDiretta() {
    if (!mic) throw new Error("chiuso");
    if (!root.DodiNativo.pronto()) { var e = new Error("Il microfono dell'app non è pronto"); e.name = "NotReadableError"; throw e; }
    resto = new Float32Array(0); restoPos = 0; pesiPer = 0; nMucchio = 0; salute = saluteNuova();
    root.DodiNativo.vuota();
    pompa = { x: new Float32Array(BLOCCO), n: 0, giro: setInterval(versa, 100), lavoratore: null, due: !!opz.lati && latiDelMicrofono() === 2 };
    // un secondo orologio, in un lavoratore: quando la pagina sta dietro a DISH il suo può essere rallentato
    try { var W = new root.Worker(root.URL.createObjectURL(new root.Blob(["setInterval(function(){postMessage(1)},100)"], { type: "text/javascript" }))); W.onmessage = versa; pompa.lavoratore = W; } catch (e2) {}
  }
  function stacca() {
    if (pompa) { clearInterval(pompa.giro); try { if (pompa.lavoratore) pompa.lavoratore.terminate(); } catch (e) {} pompa = null; }
    try { if (sorgente) sorgente.disconnect(); } catch (e) {}
    try { if (flusso) flusso.getTracks().forEach(function (t) { t.onended = null; t.stop(); }); } catch (e) {}
    try { if (nodo) { nodo.onaudioprocess = null; nodo.disconnect(); } } catch (e) {}
    try { if (ctx) ctx.close(); } catch (e) {}
    sorgente = flusso = nodo = ctx = null;
  }
  function attacca(f) {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!mic) { f.getTracks().forEach(function (t) { t.stop(); }); throw new Error("chiuso"); }
    flusso = f;
    // (con il microfono preso dal cavo, su Android si tiene la frequenza dell'apparecchio)
    try { ctx = opz.nativo || (M.android && mic.usb) ? new AC() : new AC({ sampleRate: HZ }); } catch (e) { ctx = new AC(); }
    try { sorgente = ctx.createMediaStreamSource(flusso); }
    catch (e) { try { ctx.close(); } catch (e2) {} ctx = new AC(); sorgente = ctx.createMediaStreamSource(flusso); }
    resto = new Float32Array(0); restoPos = 0; pesiPer = 0; nMucchio = 0; salute = saluteNuova();
    var suo = ctx;
    nodo = ctx.createScriptProcessor(BLOCCO, 1, 1);
    nodo.onaudioprocess = function (ev) { var x = ev.inputBuffer.getChannelData(0); misuraMic(x); dalMicrofono(x, suo.sampleRate); };
    nodo.connect(ctx.destination); sorgente.connect(nodo);
    var tr = flusso.getAudioTracks()[0];
    if (tr) tr.onended = function () { if (mic) { mic.caduto = "il microfono si è staccato o l'ha preso un'altra app"; mic.zittoDa = Math.min(mic.zittoDa || Infinity, orologio()); mic.sicuro = false; mic.massimo = -120; mic.da = -1e9; } };
    if (ctx.state === "suspended" && ctx.resume) { ctx.resume(); return new Promise(function (ok) { setTimeout(ok, 250); }); }
  }
  function apriScelta(i, provate) {
    var s = mic.scelte[i];
    stacca();
    return (diretta() ? Promise.resolve().then(attaccaDiretta) : root.navigator.mediaDevices.getUserMedia(M.richiesta(s.modo, s.id)).then(attacca)).then(function () { mic.i = i; mic.da = orologio(); mic.massimo = -120; mic.buoni = 0; }).catch(function (e) {
      if (!mic || (e && (e.name === "NotAllowedError" || e.name === "SecurityError" || e.name === "NotFoundError"))) throw e;
      if (s.massimo == null) { s.massimo = -121; s.errore = (e && e.name) || ""; }
      if (provate + 1 >= mic.scelte.length) throw e;
      return apriScelta((i + 1) % mic.scelte.length, provate + 1);
    });
  }
  function apriMicrofono() {
    if (!root.navigator.mediaDevices || !root.navigator.mediaDevices.getUserMedia) return Promise.reject(new Error("questo browser non fa usare il microfono"));
    var r = M.ricordo(), prima = mic;
    mic = { scelte: [], i: 0, da: 0, massimo: -120, buoni: 0, sicuro: false, cambio: true, visti: 0, giri: 0, usb: false, eraUsb: !!(r && r.usb) || !!(prima && prima.eraUsb), zittoDa: prima ? prima.zittoDa : null, caduto: prima ? prima.caduto : "" };
    return M.chiedi().then(function (libero) { if (!libero) throw { name: "OccupatoQui" }; return M.ingressi(); }).then(function (lista) {
      mic.usb = !!M.usb(lista); mic.scelte = M.scelte(lista); return apriScelta(0, 0);
    }).then(M.ingressi).then(function (lista) {
      if (!!M.usb(lista) === mic.usb) return;
      mic.usb = !!M.usb(lista); var pr = mic.scelte[mic.i]; mic.scelte = M.scelte(lista); mic.i = 0;
      if (mic.scelte[0].modo !== pr.modo || mic.scelte[0].id !== pr.id) return apriScelta(0, 0);
    }).then(function () { if (mic) { mic.cambio = false; if (mic.usb) mic.eraUsb = true; } });
  }
  function misuraMic(x) {
    if (!mic || !mic.scelte.length) return;
    var adessoO = orologio(); mic.ultimo = adessoO; mic.scelte[mic.i].blocchi++;
    if (adessoO - mic.da < 400) return;
    var s = 0, i; for (i = 0; i < x.length; i++) s += x[i] * x[i];
    var l = db(Math.sqrt(s / x.length)), sc = mic.scelte[mic.i];
    if (l > mic.massimo) mic.massimo = l;
    if (sc.massimo == null || l > sc.massimo) sc.massimo = l;
    if (l >= SORDO) { if (mic.sicuro || l >= MUTO) { mic.zittoDa = null; mic.caduto = ""; } } else if (mic.zittoDa == null) mic.zittoDa = adessoO;
    if (l > -110) mic.zeriDa = null; else if (mic.zeriDa == null) mic.zeriDa = adessoO;
    if (l >= SENTE && !mic.sicuro && ++mic.buoni >= 2) { mic.sicuro = true; M.ricorda(sc.modo, sc.id ? sc.nome : "", mic.usb); }
  }
  // Dentro l'app «Cassa Dodi» (dev/microfono/) il suono arriva dall'app: lei sa se il microfono c'è, anche quando davanti c'è DISH.
  function nellApp() { return !!root.DodiNativo; }
  function appSenzaMicrofono() { try { return nellApp() && !root.DodiNativo.pronto(); } catch (e) { return false; } }
  // Una volta al secondo: il microfono sente? l'orecchio risponde? Se no lo dice, e ci riprova da solo finché non va.
  function sorveglia() {
    if (!acceso) return;
    if (pul && pul.fuori > 4 && orologio() - pul.da > 3000) senzaPulizia("non risponde");
    var ora = orologio(), nascosta = doc && doc.visibilityState === "hidden";
    if (!opz.senzaMicrofono && mic && !mic.cambio) {
      if (ctx && ctx.state === "suspended") { dillo(false, "Tocca lo schermo per ricominciare ad ascoltare.", "la pagina aspettava un tocco"); if (ctx.resume) ctx.resume(); return; }
      if (ctx && ctx.state === "interrupted" && ctx.resume) ctx.resume();
      // Sordo: non arriva più niente; oppure arrivano solo zeri (così fa Android quando toglie il microfono); oppure c'è silenzio e il cavo non si vede più.
      // Il silenzio da solo non basta: con il filtro del rumore, a locale vuoto, un microfono sano scende quasi a zero. 20 secondi di zeri o due minuti
      // di silenzio però sono troppi. Se la pagina è dietro a un'altra app bastano 3 secondi di zeri: è Android che ha tolto il microfono.
      var fermo = mic.ultimo ? ora - mic.ultimo : ora - mic.da, zitto = mic.zittoDa == null ? 0 : ora - mic.zittoDa, zeri = mic.zeriDa == null ? 0 : ora - mic.zeriDa;
      if (zitto > 2500 && mic.usb && (!mic.guardato || ora - mic.guardato > 4000)) { mic.guardato = ora; M.ingressi().then(function (lista) { if (mic && mic.usb && !M.usb(lista)) { mic.senzaCavo = true; mic.caduto = "il cavo del microfono si è staccato"; } }); }
      var perso = zeri > 1500 && appSenzaMicrofono();
      if (perso) mic.caduto = "l'app ha perso il microfono (cavo staccato, o se l'è preso DISH)";
      var sordo = fermo > 2500 || perso || zeri > (nascosta && !nellApp() ? 3000 : 20000) || (zitto > 3000 && (!mic.sicuro || mic.senzaCavo)) || zitto > 120000;
      if (!mic.sicuro && mic.massimo < MUTO) cercaAltroModo(ora);
      else if (sordo && (fermo > 4000 || zitto > 8000)) { if (!mic.riprovo || ora - mic.riprovo > 10000) { var rip = ora; riapriMicrofono(rip); } }
      if (ord && ord.come !== "tasto" && fermo > 15000) chiudi("silenzio", "il microfono si è fermato", Math.max(ord.ultimoUtile, ord.da));
      if (sordo) { dillo(false, percheMuto(nascosta && !nellApp()), nascosta && !nellApp() ? "la pagina era dietro a un'altra app" : mic.caduto || "il microfono non sentiva niente", Math.max(fermo, zitto, zeri)); return; }
    }
    var rotto = orecchi.some(function (o) { return o.errori > 20; });
    if (orecchi.length && (rotto || (!tuttoTornato() && ultimaRisposta && ora - ultimaRisposta > 45000 && ora - ultimoBlocco < 3000))) { dillo(false, "L'orecchio si è bloccato: lo riaccendo.", "l'orecchio si è bloccato", ora - ultimaRisposta); if (!opz.senzaRiparti) riparti(); return; }
    var rit = ritardo();
    dillo(true, ord ? (rit > 3 ? "Scrivo, con " + Math.round(rit) + " secondi di ritardo" : "Scrivo l'ordine") : rit > 6 ? "Ascolto, con un po' di ritardo" : "Ascolto", "");
  }
  function cercaAltroModo(ora) {
    var sc = mic.scelte[mic.i], da = (ora - mic.da) / 1000, k, prossima;
    if (da < (mic.giri ? 12 : (sc && sc.fidato ? 6 : 2.6))) return;
    if (!sc || mic.scelte.length < 2) { riapriMicrofono(ora); return; }
    if (sc.massimo == null) sc.massimo = -120;
    if (++mic.visti < mic.scelte.length) prossima = (mic.i + 1) % mic.scelte.length;
    else { riapriMicrofono(ora); return; }            // finito il giro si ricomincia da capo: intanto il cavo può essere stato riattaccato
    k = mic; k.cambio = true;
    apriScelta(prossima, 0).then(function () { k.cambio = false; }, function () { k.cambio = false; k.da = orologio(); });
  }
  function riapriMicrofono(ora) {
    if (!mic || mic.cambio) return;
    var giri = mic.giri + 1; mic.cambio = true;
    apriMicrofono().then(function () { mic.giri = giri; mic.riprovo = ora; }).catch(function (e) { if (mic) { mic.cambio = false; mic.giri = giri; mic.riprovo = orologio(); mic.da = orologio(); mic.errore = spiegaMic(e); if (mic.zittoDa == null) mic.zittoDa = orologio(); mic.caduto = mic.caduto || mic.errore; } });
  }
  function percheMuto(nascosta) {
    if (nascosta) return "La pagina è dietro a un'altra app: così il microfono si spegne.";
    if (nellApp()) return "L'app non sente il microfono: controlla che il cavo sia attaccato bene. Appena torna riparto da sola.";
    if (mic.errore && !mic.usb) return mic.errore;
    // sulla cassa, con DISH aperta, Chrome vede il microfono ma riceve silenzio assoluto (misure del 28/12): se l'è preso DISH
    if (mic.usb && mic.zeriDa != null && /T2s/i.test(root.navigator.userAgent)) return "Il microfono è sul muto, o l'ha preso DISH. Con DISH aperta apri il diario dall'app «Cassa Dodi».";
    if (mic.usb) return "Il microfono è collegato ma non arriva nessun suono: guarda che non sia sul muto.";
    if (mic.eraUsb || /T2s/i.test(root.navigator.userAgent)) return "Non vedo il microfono: controlla che il cavo sia attaccato bene da tutte e due le parti.";
    return "Non sento niente: controlla il microfono.";
  }
  function spiegaMic(e) {
    var n = e && e.name;
    if (n === "OccupatoQui") return "Il microfono lo sta usando un'altra pagina della voce: chiudila.";
    if (n === "NotAllowedError" || n === "SecurityError") return "Microfono bloccato: tocca il lucchetto vicino all'indirizzo e consenti il microfono.";
    if (n === "NotFoundError") return "Non vedo nessun microfono: controlla il cavo.";
    if (n === "NotReadableError" || n === "AbortError") return "Il microfono è occupato da un'altra app.";
    return "Il microfono non parte (" + (n || (e && e.message) || "errore") + ").";
  }
  var ultimoStato = null, bucoDa = null;
  // fa: da quanti millisecondi va avanti il problema (ci si accorge sempre un po' dopo)
  function dillo(ok, messaggio, motivo, fa) {
    var s = { ok: ok, messaggio: messaggio, ritardo: arr(ritardo(), 1), pronto: orecchi.length > 0, sente: ok, buco: ok ? "" : (motivo || messaggio), fa: ok ? 0 : Math.round(Math.max(0, Math.min(fa || 0, 600000))), inOrdine: !!ord, livello: arr(livelloOra, 0), rumore: arr(rumore, 0) };
    if (ultimoStato && ultimoStato.ok === s.ok && ultimoStato.messaggio === s.messaggio && Math.abs(ultimoStato.ritardo - s.ritardo) < 1 && ultimoStato.buco === s.buco) return;
    ultimoStato = s; avvisa("stato", s);
  }

  // =====================================================================================================================
  // 10. ACCENDERE E SPEGNERE
  // =====================================================================================================================
  function quantiOrecchi() {
    if (opz.orecchi) return Math.max(1, Math.min(4, opz.orecchi));
    var core = (root.navigator && root.navigator.hardwareConcurrency) || 1;
    // (nella serata finta un orecchio solo regge fino a 0,7 con 1 secondo di ritardo; a 1,0 resta indietro di 12)
    if (velocita == null || velocita <= 0.75 || core < 4) return 1;
    // se con tre orecchi la pagina è già caduta, ne usa uno solo
    if (memoria("dodi-orecchio-tre") === "accendo") { memoria("dodi-orecchio-tre", "caduta"); }
    if (memoria("dodi-orecchio-tre") === "caduta") return 1;
    return 3;
  }
  function accendi(o) {
    if (acceso) return Promise.resolve(infoOrecchio);
    opz = o || {}; if (opz.orologio) orologio = opz.orologio; GRANDE.ora = orologio; GRANDE.senzaLeggero = opz.leggero === false;
    for (var k in (opz.numeri || {})) N[k] = opz.numeri[k];
    acceso = true; infoOrecchio = { versione: VERSIONE }; conti = { dato: 0, lavoro: 0, buttati: 0, rifatti: 0, rotti: 0 };
    dillo(false, "Preparo l'orecchio…", "si stava accendendo");
    var t0 = orologio();
    return caricaPezzi().then(function () {
      preparaFrasi();
      grammatica = JSON.stringify(L.frasiPerOrecchio().concat(frasiNuove()));
      function aChePunto(d) {
        if (d.fase === "scarico") dillo(false, "Scarico l'orecchio: " + Math.min(100, Math.round(100 * d.fatto / (d.totale || 31700000))) + "% (solo la prima volta)", "si stava accendendo");
        else if (d.fase === "apro" || d.fase === "salvo") dillo(false, "Quasi pronto…", "si stava accendendo");
      }
      return apriModello(aChePunto).catch(function (e) {
        if (!motoreVeloce) throw e;
        motoreVeloce = false; infoOrecchio.motoreVeloce = "non parte: " + String((e && e.message) || e).slice(0, 80);      // si torna a quello di prima
        return caricaPezzo(MOTORE_PRIMA).then(function () { return apriModello(aChePunto); });
      });
    }).then(function (m) {
      infoOrecchio.motore = motoreVeloce == null ? "" : motoreVeloce ? "veloce" : "di prima";
      if (!acceso) throw new Error("spento");
      infoOrecchio.secCarico = arr((orologio() - t0) / 1000, 0);
      var primo = nuovoOrecchio(m);
      return provaVelocita(primo);
    }).then(function (v) {
      velocita = infoOrecchio.velocita = v;
      var quanti = previsti = quantiOrecchi(), altri = [];
      if (quanti > 1) memoria("dodi-orecchio-tre", "accendo");
      for (var q = 1; q < quanti; q++) altri.push(apriModello().then(nuovoOrecchio, function () { return null; }));
      return Promise.all(altri);
    }).then(accendiPulitore).then(function () {
      if (orecchi.length > 1) memoria("dodi-orecchio-tre", "ok");
      infoOrecchio.orecchi = orecchi.length;
      azzeraAscolto();
      if (opz.senzaMicrofono) return;
      M = w.DodiMic; M.inUso = function () { return acceso; };
      return apriMicrofono().catch(function (e) { mic.cambio = false; mic.errore = spiegaMic(e); mic.caduto = mic.errore; mic.zittoDa = orologio(); mic.da = orologio(); });
    }).then(function () {
      if (!opz.senzaMicrofono) {
        guardia = setInterval(sorveglia, 1000);
        try { root.navigator.mediaDevices.addEventListener("devicechange", cambiatoIngresso); } catch (e) {}
        if (doc) doc.addEventListener("visibilitychange", sorveglia);
        sorveglia();
      } else { dillo(true, "Ascolto", ""); if (secondo) guardia = setInterval(sorveglia, 1000); }
      // l'orecchio leggero si accende per ultimo, quando gli altri sentono già: se non parte non se ne accorge nessuno
      GRANDE.confronta = !!opz.confronta;
      if (opz.leggero && !secondo && w.DodiLeggero && w.DodiVicino) try { w.DodiLeggero.accendi({ radice: indirizzo(""), frasi: w.DodiLeggero.suggerimenti(L).join("\n"), peso: opz.leggero.peso, larghezza: opz.leggero.larghezza, spinta: opz.leggero.spinta, letture: opz.leggero.letture, suStato: riposaGrande }); } catch (e) {}
      return infoOrecchio;
    }).catch(function (e) { acceso = false; dillo(false, "L'orecchio non parte: " + ((e && e.message) || e), "l'orecchio non partiva"); throw e; });
  }
  // cavo attaccato o staccato a metà serata: si riguarda subito
  var ultimoCambio = 0;
  function cambiatoIngresso() {
    var ora = orologio(); if (!acceso || !mic || ora - ultimoCambio < 1500) return; ultimoCambio = ora;
    setTimeout(function () {
      if (!acceso || !mic || mic.cambio) return;
      M.ingressi().then(function (lista) { var usb = !!M.usb(lista); if (!mic || (usb === mic.usb && mic.sicuro && flusso && flusso.getAudioTracks()[0] && flusso.getAudioTracks()[0].readyState === "live" && mic.zittoDa == null)) return; if (!usb && mic.usb) mic.caduto = "il cavo del microfono si è staccato"; riapriMicrofono(orologio()); });
    }, 700);
  }
  function azzeraAscolto() { cavo = { su: false, giu: null, da: 0, fine: null, aperta: -1, tratti: [] }; nastro = nuovoNastro(); rumore = -60; storia = []; ord = chiuso = attesa = ritiro = null; parole = []; senza = []; precedente = null; visto = -1; ultimoCampione = 0; nMucchio = 0; alzatoPrima = null; if (pul) pul.nAvanzo = 0; resto = new Float32Array(0); restoPos = 0; }
  function spegni() {
    if (!acceso) return;
    if (ord) chiudi("tasto", "spento");
    archivia();
    acceso = false; clearInterval(guardia);
    if (doc) doc.removeEventListener("visibilitychange", sorveglia);
    try { root.navigator.mediaDevices.removeEventListener("devicechange", cambiatoIngresso); } catch (e) {}
    mic = null; stacca(); nastro = null;
    if (pul) { try { pul.motore.via(pul.id); } catch (e) {} pul = null; }
    if (opz.modelloDi) orecchi.forEach(function (o) { try { o.rec.remove(); } catch (e) {} });
    modelli.forEach(function (m) { try { m.terminate(); } catch (e) {} }); modelli = []; orecchi = [];
    ultimoStato = null; dillo(false, "Spento", "spento");
  }
  // l'orecchio non risponde più: si butta e se ne accende uno nuovo, senza toccare il microfono
  var inRipartenza = false;
  function riparti() {
    if (inRipartenza) return; inRipartenza = true;
    if (ord) chiudi("silenzio", "l'orecchio si è bloccato");
    modelli.forEach(function (m) { try { m.worker.terminate(); } catch (e) { try { m.terminate(); } catch (e2) {} } }); modelli = []; orecchi = []; conti.rifatti++;
    apriModello().then(function (m) {
      nuovoOrecchio(m); azzeraAscolto(); ultimaRisposta = orologio(); inRipartenza = false;
      for (var q = 1; q < previsti; q++) rimetti();                                      // e tornano anche gli altri
    }, function () { inRipartenza = false; ultimaRisposta = orologio(); setTimeout(function () { if (acceso && nastro && !orecchi.length) riparti(); }, 8000); });
  }
  // Il tasto di riserva. Con inizia("tasto", { id }) si continua a voce un ordine che c'è già, per esempio uno messo in sospeso:
  // in quel caso «parole» porta solo quello che si dice da adesso in poi. L'ordine aperto col tasto lo chiude solo il tasto.
  function inizia(come, extra) {
    if (!acceso || !nastro) return null;
    if (ord) chiudi("tasto", "un altro ordine");
    var t = adesso();
    archivia();
    apri({ id: extra && extra.id, fonte: "tasto", sicurezza: 1, frase: null, da: cavo.su ? Math.max(cavo.da - 0.2, t - 8) : t - 0.3, inizio: t, come: "tasto" });
    return ord.id;
  }
  function finisci() { if (ord) chiudi("tasto", ""); }
  // Il cavo del telefono (app 11): la pagina dice, più volte al secondo, se sul telefono degli ordini c'è una telefonata. Quando finisce si segna il momento
  // (tre decimi prima: il microfono ha già ripreso); se entro N.cavoFermo secondi non riprende (N.cavoScatto, se il suo ordine è ancora aperto), tic() chiude lì
  // l'ordine aperto. Una telefonata che riprende subito
  // (il telefono ogni tanto si ferma un attimo) non chiude niente. Senza cavo non cambia niente: nessuno chiama questa funzione.
  function telefonata(inCorso) {
    if (!acceso || !nastro) return;
    cavo.visto = adesso();
    if (inCorso) {
      var sale = !cavo.su, rN = null;
      if (sale) {      // comincia un tratto di telefonata (vedi IL BANCO HA LA PRECEDENZA, qui sotto)
        // (se al banco si è appena smesso di parlare, il pezzo finisce qui. A metà parola no: tagliata, «capricciosa» diventava «caprese»)
        if (bancoFiltra(ord) && nastro.arrivati - nastro.ultimaVoce >= camp(0.3)) tagliaQui();
        rN = { da: adesso(), a: null }; cavo.tratti.push(rN); if (cavo.tratti.length > 40) cavo.tratti.shift();
        nastro.lista.forEach(function (P) { (P.tel = P.tel || []).push({ r: rN, da: P.parziale ? P.parziale.split(" ").length : 0, a: null, chiuso: false }); });
      }
      if (!cavo.su && cavo.giu == null) { cavo.da = adesso(); cavo.fine = null; } cavo.su = true; cavo.giu = null;
      // l'ordine del banco che ha già lasciato il passo (confermato, o lei ha toccato quello del telefono) si ferma qui: quello del telefono si apre subito
      if (sale && ord && ord.cede && ord.cavoFine == null && bancoFiltra(ord) && rN.da > ord.da + 3) fermaPerTelefono(rN, ord.cede === 2);
      if (typeof opz.cavoSubito === "number") apriDalCavo(); return;
    }      // se riprende entro N.cavoFermo è sempre la stessa telefonata
    if (cavo.su) {
      cavo.su = false; cavo.giu = Math.max(0, adesso() - 0.3);
      var r = cavo.tratti[cavo.tratti.length - 1]; if (r && r.a == null) { if (bancoFiltra(ord)) tagliaQui(); r.a = adesso(); }
      // il banco ha la precedenza: la telefonata tace (è in attesa, o è finita) e l'ordine del banco riprende da qui
      if (r && bancoPrima(ord) && ord.cavoFine == null && r.da > ord.da + 3) { ord.zittoDa = cavo.giu; if (r.detto) avvisa("attesa", { id: ord.id, su: false }); else trattoCorto(r); }
    }
  }
  // =====================================================================================================================
  // IL BANCO HA LA PRECEDENZA (orecchio 9). Dorjan, 01/01/2027: «sono a banco… il tasto ascolta premuto… mi suona il telefono… rispondo… ti lascio in attesa un
  // attimo… mi apri la facciata dell'ordine di fianco, della chiamata in arrivo, e mi lasci finire l'ordine che sto prendendo a banco».
  // Alla cassa (banco: "tasto" e cavoSubito), con un ordine aperto col tasto da più di tre secondi:
  // - quello che si sente mentre il cavo dice «telefonata» (un «tratto») non è del banco: non entra nell'ordine, resta da parte in ord.fuori;
  // - l'ordine non si chiude, e quando il cavo tace (telefonata in attesa) riprende da lì;
  // - dopo N.cavoVera secondi di telefonata si dice alla schermata «attesa» { su: true } (apre di fianco l'ordine del telefono), e { su: false } quando tace;
  // - se il tratto dura più di N.cavoAttesa secondi l'ordine lo sta prendendo al telefono: il banco si ferma all'inizio del tratto e si apre quello del
  //   telefono, con tutte le sue parole;
  // - cedi(id): la schermata dice che quell'ordine lascia il passo (confermato, o lei ha toccato l'ordine del telefono). Da lì la telefonata apre subito il suo.
  // Con l'orecchio 8 le parole della telefonata finivano per qualche secondo nell'ordine del banco, che poi si chiudeva da solo.
  // =====================================================================================================================
  // Il suono cambia sorgente (dal microfono al telefono, o viceversa): il pezzo che l'orecchio stava ascoltando finisce qui. Così in un pezzo solo non ci sono mai
  // le due voci: il banco si ferma subito (non aspetta la prima pausa della telefonata) e la rilettura di una frase non mescola le parole dell'uno e dell'altro.
  // Solo con un ordine del banco aperto: le telefonate senza nessuno al banco restano com'erano
  function tagliaQui() { var P = nastro.aperto; if (!P) return; chiudiPezzo(Math.max(P.a + PEZZETTO, nastro.arrivati), false); nastro.cand = -1; nastro.tagliaOra = 0; }
  // L'ordine del telefono, alla cassa o nel diario: nato dentro una telefonata del cavo (e non è quello del banco)
  function telefonoFiltra(o) { return !!o && !!o.colCavo && !bancoFiltra(o); }
  // Mentre il cavo tace l'app passa all'orecchio il microfono della sala e non il telefono (nessuno dei due insieme: vedi l'app, Chiamata.java). Quindi una parola
  // sentita in quei secondi non è del cliente al telefono: è di chi parla vicino alla cassa. Vale per il buco in corso, per i buchi dentro la stessa telefonata
  // (il tratto finisce tre decimi prima che il cavo lo dica, e quello dopo comincia due decimi prima) e per tutto quello che viene dopo la fine della telefonata
  function inSala(o, q) {
    var m = (q.s + q.e) / 2, k, r, poi;
    if (o.telDa == null) o.telDa = cavo.da;      // (l'inizio della sua telefonata: quando arriva la prima parola è ancora quella in corso)
    // (conta quando la parola comincia, come alla chiusura: una parola del cliente tagliata a metà dal cavo resta sua)
    if (o.cavoFine != null) { if (q.s > o.cavoFine + 0.2) return true; }
    else if (!cavo.su && cavo.giu != null && q.s > cavo.giu + 0.2) return true;
    // i buchi dentro la sua telefonata. Quando riprende, la pagina lo sa con un po' di ritardo (lo chiede all'app tre volte al secondo, e la cassa è lenta):
    // le parole che cominciano negli ultimi sei decimi prima della ripresa sono già del telefono
    for (k = cavo.tratti.length - 2; k >= 0; k--) {
      r = cavo.tratti[k]; poi = cavo.tratti[k + 1];
      if (r.da < o.telDa - 0.01) break;          // (tratti di una telefonata di prima)
      if (r.a != null && q.s > r.a - 0.1 && m < poi.da - 0.6) return true;
    }
    return false;
  }
  function bancoFiltra(o) { return !!o && opz.banco === "tasto" && typeof opz.cavoSubito === "number" && o.come === "tasto" && !o.colCavo; }
  function bancoPrima(o) { return bancoFiltra(o) && !o.cede; }
  // il tratto di telefonata (cominciato più di tre secondi dopo l'ordine) che contiene quel momento. Sul nastro la voce del telefono comincia dopo l'inizio del tratto
  // (il cavo lo dice mentre il suono è ancora in viaggio) e finisce prima della fine (per dire «finita» l'app aspetta almeno otto decimi di silenzio)
  function trattoDi(o, t, prima) { for (var i = cavo.tratti.length - 1; i >= 0; i--) { var r = cavo.tratti[i]; if (r.da > o.da + 3 && t >= r.da - prima && (r.a == null || t <= r.a)) return r; } return null; }
  // Una parola è della telefonata se è cominciata dentro un tratto. Conta l'inizio, non il mezzo: l'ultima parola prima dell'attesa può finire tagliata, e chi
  // ascolta le dà una fine che sconfina nel banco (e la prima del banco, cominciata prima che il cavo dicesse «telefonata», resta del banco)
  function trattoDella(o, q) { for (var i = cavo.tratti.length - 1; i >= 0; i--) { var r = cavo.tratti[i]; if (r.da > o.da + 3 && q.s >= r.da - 0.05 && (r.a == null || q.s < r.a)) return r; } return null; }
  function bancoAspetta() { var r = cavo.tratti[cavo.tratti.length - 1]; return bancoPrima(ord) && ord.cavoFine == null && cavo.su && !!r && r.a == null && r.da > ord.da + 3; }
  // ha risposto e l'ha messa in attesa in meno di N.cavoVera secondi: non è uno squillo se dentro si è parlato. Si dice lo stesso alla schermata
  function trattoCorto(r) {
    if (!r || r.detto || r.a == null || r.a - r.da < 1.5 || (r.voci || 0) < 2 || !bancoPrima(ord) || r.da <= ord.da + 3) return;
    r.detto = true; avvisa("attesa", { id: ord.id, su: true }); avvisa("attesa", { id: ord.id, su: false });
  }
  // Ferma l'ordine del banco all'inizio di quel tratto. Subito se l'orecchio ha già sentito tutto fin lì (o se l'ordine è già confermato: quello che manca non serve);
  // se no appena ha finito di sentire (controllaFine, con cavoFine), e intanto le parole della telefonata restano fuori lo stesso.
  // Per l'ordine del telefono la telefonata comincia da questo tratto: quello che si è detto al banco mentre era in attesa non è suo
  function fermaPerTelefono(r, subito) {
    cavo.da = r.da; cavo.dopoBanco = r.da;
    if (subito || !sentitoPrima(r.da)) { if (sentitoPrima(r.da)) ord.conArrivo = true; chiudi("telefonata", "arriva una telefonata", r.da); return true; }      // (conArrivo: vedi scrivi)
    ord.cavoFine = r.da; ord.cavoPerche = "arriva una telefonata"; ord.cavoBanco = true; return false;
  }
  // c'è ancora un pezzo, con la voce cominciata prima di quel momento, che l'orecchio non ha finito di capire
  function sentitoPrima(t) { return nastro.lista.some(function (P) { return (P.voce == null ? P.a : P.voce) / HZ < t; }); }
  function cedi(id, confermato) {
    if (!acceso || !nastro || !ord || (id && ord.id !== id) || !bancoFiltra(ord)) return false;
    var r = cavo.tratti[cavo.tratti.length - 1], inLinea = cavo.su && !!r && r.a == null && r.da > ord.da + 3;
    ord.cede = confermato ? 2 : (ord.cede || 1);
    if (inLinea && (ord.cavoFine == null || confermato) && fermaPerTelefono(r, !!confermato) && typeof opz.cavoSubito === "number") apriDalCavo();
    return true;
  }
  // Le parole non ancora ferme di un pezzo (P.parziale) non hanno un tempo. Per sapere quali sono della telefonata si conta: P.tel = [{ r: il tratto, da: quante
  // parole c'erano quando chi ascolta è arrivato all'inizio del tratto, a: quante quando è arrivato alla fine }]. «fino» è il punto del nastro a cui è arrivato chi
  // ascolta quando ha dato questa risposta: sulla cassa capisce in ritardo, e conta quando una parola è stata detta, non quando è stata capita
  // TEL_CODA: una parola compare tra quelle non ferme qualche decimo dopo che è stata detta. Quelle che compaiono entro sei decimi dalla fine del tratto sono
  // ancora della telefonata (se era una del banco si vede appena il pezzo si ferma: un attimo dopo, ma nell'ordine giusto)
  var TEL_CODA = 0.6;
  function contaTel(P, fino, finale) {
    var n = finale || !P.parziale ? 0 : P.parziale.split(" ").length, h = fino == null ? adesso() : fino / HZ;
    P.tel = P.tel.filter(function (g) {
      if (h <= g.r.da) { g.da = n; g.a = null; }
      else if (g.r.a == null || h <= g.r.a + TEL_CODA) { if (finale) g.da = 0; g.a = n; }
      else { if (finale) return false; if (!g.chiuso) { g.chiuso = true; if (g.a == null) g.a = g.da; } }
      return true;
    });
    if (!P.tel.length) P.tel = null;
  }
  // L'ordine è di questa telefonata: è nato mentre c'era (o un attimo prima: la frase della ragazza), e la telefonata è durata abbastanza da non essere uno squillo.
  // L'ordine di chi era già al banco quando è squillato il telefono non lo chiude il cavo: finisce come sempre.
  // In quel momento del nastro c'era una telefonata sul cavo? L'orecchio capisce in ritardo (sulla cassa anche di qualche secondo): conta quando una cosa è stata detta,
  // non quando è stata capita. Tre secondi prima dell'inizio valgono ancora: la frase della ragazza può arrivare un attimo prima del cavo.
  // Uno squillo (meno di N.cavoVera secondi) non è una telefonata.
  function nellaTelefonata(t) { var fine = cavo.su ? Infinity : cavo.giu != null ? cavo.giu : cavo.fine; return fine != null && (cavo.su ? adesso() : fine) - cavo.da >= N.cavoVera && t >= cavo.da - 3 && t <= fine; }
  // Il cavo tace, ma l'ordine di questa telefonata è ancora aperto: non si sono salutati (se no l'avrebbe già chiuso il saluto). Può essere uno scatto del cavo
  function cavoAperto() { return !!ord && !!ord.colCavo && ord.cavoFine == null && cavo.giu != null && delCavo(ord, cavo.giu); }
  function delCavo(o, giu) { return !!o && (o.come !== "tasto" || !!o.colCavo) && giu - cavo.da >= N.cavoVera && o.da <= giu && o.da >= cavo.da - 3; }

  return {
    VERSIONE: VERSIONE, AVVISO: AVVISO, FRASI: FRASI, SALUTI: SALUTI, DOMANDE: DOMANDE, NUMERI: N,
    accendi: accendi, spegni: spegni, inizia: inizia, finisci: finisci, cedi: cedi, telefonata: telefonata, quando: quando, stato: function () { return ultimoStato; },
    acceso: function () { return acceso; },
    misure: function () { return { velocita: velocita, pulizia: pul && pul.passi ? arr(pul.ms / pul.passi / 16, 2) : infoOrecchio && infoOrecchio.pulizia || "", orecchi: orecchi.length, ascoltati: arr(conti.dato, 0), lavoro: arr(conti.lavoro, 0), buttati: arr(conti.buttati, 0), rifatti: conti.rifatti, rotti: conti.rotti, pezzi: nastro ? nastro.n : 0, forzati: nastro ? nastro.forzati : 0, ritardo: arr(ritardo(), 1), rumore: arr(rumore, 0), livello: arr(livelloOra, 0), errore: infoOrecchio.errore || "", minuti: nastro ? arr(adesso() / 60, 1) : 0 }; },
    oraVera: oraVera,
    // per il giudice: campioni entrati finora, che ordine è aperto, dove comincia e finisce la frase della ragazza in queste parole
    entrati: function () { return nastro ? nastro.entrati + (pompa ? pompa.n : 0) : -1; },
    aperto: function (senza, piu) {
      var o = questoOrdine(); if (!o) return null;
      return { righe: righeSenza(senza, piu).length > 0, da: o.da, lei: o.lei, chiuso: !ord, fine: ord ? null : chiuso.fine };
    },
    leiVera: function (db) { if (ord && db > ord.leiVera) ord.leiVera = db; },
    fraseIn: function (pp) { var t = trovaFrase(pp, false); return t ? [t.da, t.a] : null; },
    haOrdine: function () { return !!ord; }, riavvolgi: riavvolgi, riposa: riposa, aspettaOrdine: aspettaOrdine,
    // il modello che ha in mano; butta: l'altro ascolto si è accorto che è rotto; riparti: ne prende uno nuovo
    modello: function () { return orecchi.length ? orecchi[0].m : null; }, butta: function (m) { orecchi.filter(function (o) { return o.m === m; }).forEach(togliOrecchio); }, riparti: function () { if (acceso) riparti(); }, prestato: function () { return !!opz.modelloDi; },
    // che prodotti ci sono in queste parole, e quelli già in quest'ordine prima di un certo momento (nel tempo di questo ascolto)
    prodotti: function (prima) { var o = questoOrdine(); return o ? nomiDi(o.parole.filter(function (q) { return q.s < prima; })) : []; }, paroleDi: function (da, a) { var o = questoOrdine(); return o ? o.parole.filter(function (q) { return q.s >= da && q.e <= a; }) : []; },
    togli: togli, metti: metti, ripete: ripete, stessoProdotto: stessoProdotto, forteLi: forteLi,
    // la cassa, prima di stampare: l'orecchio grande sta ancora rileggendo qualcosa di questo ordine?
    rilegge: function (id) { return !!nastro && !!(ord ? ord.id === id : chiuso && chiuso.ord.id === id) && nastro.lista.some(function (Q) { return !!Q.forte && Q.forte.stato === "chiesto"; }); },
    ripara: function () { if (ctx && ctx.state !== "running" && ctx.resume) ctx.resume(); },
    // com'è arrivato il suono da quando si è aperto il microfono (o dall'ultima volta che lo si è chiesto): buchi, secondi vuoti, tosature
    salute: function (azzera) { var h = salute || saluteNuova(), sec = (orologio() - h.da) / 1000, r = { strada: pompa ? "diretta" : "vecchia", passati: arr(sec, 1), arrivati: arr(h.campioni / HZ, 1), buchi: h.buchi, vuoti: arr(h.vuoti / HZ, 2), tosati: h.tosati, picco: arr(db(h.picco), 0), bande: bandeDi(h), volume: arr(alzato || 0, 0) }; if (azzera) salute = saluteNuova(); return r; },
    strada: function (quale) { opz.strada = quale; if (acceso && mic && !mic.cambio) riapriMicrofono(orologio()); },
    // per le prove: audio dato a mano, senza microfono (accendi({ senzaMicrofono: true }))
    prova: { dai: dalMicrofono, adesso: function () { return nastro ? adesso() : 0; }, fronte: function () { return fronte(); }, inCoda: function () { return !tuttoTornato(); }, frasiNuove: function (o) { opz = o || {}; return frasiNuove(); },
      rompi: function () { modelli.forEach(function (m) { if (m.worker) m.worker.terminate(); }); },
      copriNomi: function (t) { if (!T) { L = w.DodiLingua; preparaFrasi(); } return copriNomi(t); }, dentro: function () { return { ord: ord, chiuso: chiuso, attesa: attesa, parole: parole.length, lista: nastro ? nastro.lista.length : 0, audio: nastro ? nastro.audio.length : 0 }; } }
  };
  }

  // =====================================================================================================================
  // 11. UNO O DUE ASCOLTI: window.DodiOrecchio è sempre uno solo per chi lo usa
  // Dal diario 36 (30/12/2026): anche coi due lati ne lavora uno, sulla somma. Con due sempre accesi una telefonata normale (la ragazza da una parte del microfono, il telefono dall'altra) usciva in
  // due mezzi ordini: 4 telefonate giuste su 14, contro 11 con un ascolto solo; e la cassa ci metteva 5,5 secondi a rileggere una frase invece di 2,5. Il secondo sta pronto e parte quando
  // si scopre che parlano davvero in due conversazioni (punto 11b).
  // accendi({ lati: true }): se l'app dà i due lati e la manopola del microfono è su «stereo», partono due ascolti. Ogni evento porta «lato»
  // ("sinistra" | "destra", "" se l'ascolto è uno) e «fonte» dice telefono o banco secondo il lato. quando("lati", fn): { diversi } quando si scopre
  // che i lati sono diventati due (o non lo sono più): la pagina, appena nessuno sta ordinando, si riapre.
  // =====================================================================================================================
  var primo = creaAscolto(false), altro = null, iscritti = [], spartiacque = null, inDue = false, fonti = { sinistra: "telefono", destra: "banco" }, detto = null, codaAltro = null;
  function ricorda(k, v) { try { if (v === undefined) return root.localStorage.getItem(k); if (v === null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, v); } catch (e) { return null; } }
  function conLato(chi, lato, fn, nome) {
    return function (d) {
      if (nome === "stato" && chi !== primo) return;                    // il microfono è uno solo: di come sta lo dice il primo
      if (chi !== primo && nome === "episodio" && d && !d.comanda && !(d.dubbi && d.dubbi.length) && String(d.testo || "").split(" ").length < 4) return;      // aperto per niente, e rimasto vuoto
      if (d && typeof d === "object") {
        if (chi !== primo) d.scarto = scarto.destra;                      // il suo orologio parte quando si sveglia
        d.vera = chi.oraVera; d.lato = chi !== primo ? latoAltro : divisi ? (scambiati ? "destra" : "sinistra") : "";
        // se uno dei due è al telefono, l'altro è al banco
        if (chi !== primo && (d.fonte === "telefono" || d.fonte === "banco")) d.fonte = fonteAltro; if (chi !== primo && nome === "episodio" && (d.tipo === "telefonata" || d.tipo === "banco")) d.tipo = fonteAltro === "telefono" ? "telefonata" : "banco";
        if (chi === primo && (nome === "inizio" || nome === "parole") && (d.fonte === "telefono" || d.fonte === "banco") && !divisi) fontePrimo = d.fonte;
      }
      fn(d);
    };
  }
  function avvisaLati(diversi) { if (detto === diversi) return; detto = diversi; iscritti.forEach(function (q) { if (q.nome === "lati") try { q.fn({ diversi: diversi }); } catch (e) {} }); }
  function creaSpartiacque() {
    var pronti = [], L = creaLati(function (s, d, segno, eS, eD) { pronti.push({ s: s, d: d, f: segno, eS: eS, eD: eD }); });
    return {
      misura: L.misura, piuForte: L.piuForte, diversi: L.diversi,
      arriva: function (S, D, alPrimo) {
        L.dai(S, D); var v = L.diversi(), k, p = pronti, m; pronti = []; comuni += S.length;
        if (v !== null && v !== inDue) { ricorda("dodi-lati", v ? "due" : null); avvisaLati(v); }
        if (altro) p.forEach(nellAnello);
        if (divisi) { for (k = 0; k < p.length; k++) { alPrimo(scambiati ? p[k].d : p[k].s); alSecondo(scambiati ? p[k].s : p[k].d); } orologi(); guardaSeRiunire(); return; }
        m = new Float32Array(S.length); for (k = 0; k < m.length; k++) m[k] = (S[k] + D[k]) / 2; alPrimo(m); orologi();
        if (altro && altro.acceso()) { if (due.dividi) dividi(alPrimo); else sospetta(); }
      }
    };
  }

  // =====================================================================================================================
  // 11b. PARLANO IN DUE? Tre passi: costa niente finché la risposta è no
  // 1. il suono: per almeno sei centesimi del tempo, negli ultimi 6 secondi, una parte delle note viene da sinistra e nello stesso istante un'altra da destra (creaLati, daDuePartiInsieme). Chi si alterna, come la
  //    ragazza e il cliente, non lo fa: nelle prove una telefonata resta sotto il quattro per cento dovunque stiano i due (sette se si interrompono), due ordini insieme passano l'otto.
  // 2. le parole: chi rilegge riascolta gli ultimi secondi di ogni lato da solo. Se da tutte e due le parti si ordina qualcosa di diverso, sono due clienti. Se no era rumore, o la ragazza che parla sopra.
  // 3. ci si divide: il primo ascolto torna indietro a dove è cominciata la confusione e da lì sente solo il suo lato, il secondo si sveglia e sente l'altro. Finito il secondo ordine si torna in uno.
  // =====================================================================================================================
  var divisi = false, scambiati = false, latoAltro = "destra", fontePrimo = "telefono", fonteAltro = "banco", anello = [], nAnello = 0, storia2 = [], ANELLO = 22 * 16000, due = nuovoSospetto(), conti2 = { chieste: 0, si: 0, massimo: 0 };
  function nuovoSospetto() { return { segni: [], voce: 0, doppi: 0, da: null, visti: 0, chiesto: null, dividi: null, ultima: -1e12, no: 0, soglia: 0.06, sicura: 0.085, picco: 0, prove: [], tAltro: 0, tDivisi: 0 }; }
  function nellAnello(q) {
    anello.push({ n: nAnello, s: q.s, d: q.d }); while (anello.length && anello[0].n < nAnello - ANELLO) anello.shift();
    due.segni.push({ n: nAnello, f: q.f }); if (q.f) due.voce++; if (q.f === 2) due.doppi++;
    while (due.segni.length && due.segni[0].n < nAnello - 6 * 16000) { var x = due.segni.shift(); if (x.f) due.voce--; if (x.f === 2) due.doppi--; }
    // da che parte veniva la voce, ogni decimo di secondo, per tre minuti: serve a sapere da che lato sta chi stava già ordinando
    var u = storia2[storia2.length - 1]; if (!u || nAnello - u.n >= 1600) { storia2.push(u = { n: nAnello, s: 1e-9, d: 1e-9 }); if (storia2.length > 1800) storia2.shift(); } if (q.f) { u.s += q.eS; u.d += q.eD; }
    nAnello += q.s.length;
  }
  function dallAnello(l, da, a) { var out = new Float32Array(Math.max(0, a - da)); anello.forEach(function (b) { var x = b[l], i = Math.max(da, b.n), j = Math.min(a, b.n + x.length); if (j > i) out.set(x.subarray(i - b.n, j - b.n), i - da); }); return out; }
  function forzaQui(l, da, a) { var x = dallAnello(l, Math.round(da), Math.round(a)), e = 0, k; for (k = 0; k < x.length; k++) e += x[k] * x[k]; return e / Math.max(1, x.length) + 1e-12; }
  function nomiDi(pp) {
    var t = pp.map(function (q, k) { return (k && q.s - pp[k - 1].e >= 0.5 ? "| " : "") + (q.c >= 0.6 ? q.w : "[unk]"); }).join(" "), r; try { r = root.DodiCervello.capisci(t, {}); } catch (e) { return []; }
    return r.righe.filter(function (x) { return x.cat !== "menu" && (x.qtaDetta || x.gusti); }).map(function (x) { return x.n; });
  }
  function sospetta() {
    var q = due, quota = q.voce ? q.doppi / q.voce : 0, A, k; if (q.voce > 100) { if (quota > conti2.massimo) conti2.massimo = quota; if (quota > q.picco) q.picco = quota; }
    // quando è cominciata la confusione: il primo istante doppio, finché non passano dieci secondi senza
    if (quota >= 0.02) { if (q.da == null) for (k = 0; k < q.segni.length; k++) if (q.segni[k].f === 2) { q.da = q.segni[k].n; break; } q.visti = nAnello; } else if (q.da != null && nAnello - q.visti > 10 * 16000) { q.da = null; q.picco = 0; q.prove = []; }
    if (q.chiesto) { if (nAnello - q.chiesto.fino > 15 * 16000) q.chiesto = null; return; }
    if (q.no && !primo.haOrdine()) q.no = 0;
    if (q.voce < 100 || quota < q.soglia || nAnello - q.ultima < (q.no > 6 ? 30 : q.no > 3 ? 10 : 2.5) * 16000 || !leggeroPronto() || !root.DodiVicino) return;
    A = primo.aperto(); if (!A || A.chiuso) return;                                    // conta solo se qualcuno sta già ordinando
    var fino = nAnello, da = Math.max(anello[0].n, fino - 5 * 16000), c = q.chiesto = { da: da, fino: fino, r: {} }; q.ultima = nAnello; conti2.chieste++;
    ["s", "d"].forEach(function (l) { if (!chiediGrande(dallAnello(l, da, fino), function (r) { GRANDE.conti.tornate++; c.r[l] = r || { errore: "?" }; if (c.r.s && c.r.d && due.chiesto === c) { due.chiesto = null; rispondono(c); } })) { if (due.chiesto === c) due.chiesto = null; } });
  }
  // dove si torna indietro: un paio di secondi prima della confusione, nel punto più quieto
  function primaDellaConfusione() {
    var inizio = Math.max(anello[0].n, due.da == null ? nAnello - 5 * 16000 : due.da), intorno = Math.max(anello[0].n, inizio - 3 * 16000), da = intorno, meglio = 1e9, n, e;
    for (n = intorno; n < inizio - 8000; n += 1600) { e = forzaQui("s", n, n + 3200) + forzaQui("d", n, n + 3200); if (e < meglio) { meglio = e; da = n + 1600; } } return da;
  }
  // di quello che ha capito da un lato valgono le parole che lì erano più forti che dall'altra parte
  function sue(c, l) {
    var r = c.r[l]; if (!r || r.errore || !r.p || !r.p.length) return []; var pp; try { pp = root.DodiVicino.parole({ p: r.p.slice(), s: r.s.slice(), d: (r.d || r.p.map(function () { return 0.08; })).slice() }, []).parole; } catch (e) { return []; }
    return pp.filter(function (q) { var a = c.da + q.s * 16000, b = c.da + Math.max(q.e, q.s + 0.18) * 16000, es = forzaQui("s", a, b), ed = forzaQui("d", a, b); return l === "s" ? es > 1.6 * ed : ed > 1.6 * es; });
  }
  var FRASE_D = /\b(?:pizzeria dodi|dodi buonasera|dodi buongiorno|pronto dodi|dodi dimmi)\b/;
  var DISCORSO = /\b(?:ordin(?:are|o|azione)|prenotare|vorrei|volevo|mi fai|dimmi|dica|prego|pizzeria|buonasera|buongiorno|che ora|a nome|che nome|il nome|basta cos[iì]|da bere|menu|solo panino|patatine|aggiunta|asporto|pizz[ae]|panin[oi]|burger|mezz[oi] metr[oi])\b/g;
  function rispondono(c) {
    var A = primo.aperto(), q = due; if (!A || A.chiuso) return;
    var S = sue(c, "s"), D = sue(c, "d"), nS = nomiDi(S), nD = nomiDi(D), gia = primo.prodotti(c.da / 16000 - scarto.sinistra), a, b, T, si; c.S = S; c.D = D;
    function dice(pp, nomi, altri) {      // di che parla: prodotti nuovi (non già nell'ordine, non detti anche dall'altra parte), l'ora, la frase con cui la ragazza risponde, il modo di chi ordina
      var n = nomi.filter(function (x) { return altri.indexOf(x) < 0; }), nuovi = n.filter(function (x) { return gia.indexOf(x) < 0; }).length, t = pp.map(function (y) { return y.w; }).join(" "), o = false, f = null, k; try { o = !!root.DodiCervello.capisci(t, {}).ora; } catch (e) {}
      if (FRASE_D.test(t)) for (k = 0; k < pp.length; k++) if (pp[k].w === "dodi") { f = pp[k].s; break; }
      return { parole: pp.length, nuovi: nuovi, ora: o, frase: f, discorso: (t.match(DISCORSO) || []).length + nuovi + (o ? 1 : 0) };
    }
    a = dice(S, nS, nD); b = dice(D, nD, nS); q.prove.push([a, b]); if (q.prove.length > 5) q.prove.shift();
    T = [0, 1].map(function (j) { return q.prove.reduce(function (s, x) { return { parole: s.parole + x[j].parole, discorso: s.discorso + x[j].discorso, nuovi: s.nuovi + x[j].nuovi }; }, { parole: 0, discorso: 0, nuovi: 0 }); });
    // due saluti in due momenti diversi; oppure prodotti diversi dalle due parti; oppure il suono è doppio da un pezzo e si parla di ordini di qua e di là
    si = (a.frase != null && b.frase != null && Math.abs(a.frase - b.frase) > 1) || (a.nuovi && b.nuovi) || (q.picco >= q.sicura && T[0].parole >= 3 && T[1].parole >= 3 && T[0].discorso && T[1].discorso);
    if (root.DODI_SPIA2) root.DODI_SPIA2(c, S, D, a, b, si, q.picco);
    if (si) { conti2.si++; q.no = 0; q.dividi = c; } else q.no++;
  }
  function dividi(alPrimo) {
    var c = due.dividi, s = 0, d = 0, k, da1, r, x, vuole; due.dividi = null; if (!altro.acceso()) return; var inizio = primaDellaConfusione();
    // da che lato stava chi ordinava prima: lo dicono i prodotti già scritti; se non ce ne sono, le parole di adesso uguali a quelle che il primo ha capito dalla somma
    var A = primo.aperto(), prima = primo.paroleDi(-1e9, inizio / 16000 - scarto.sinistra).filter(function (y) { return y.p !== "dodi" && y.p !== "buonasera"; }), P = prima.length >= 3 ? prima : [];
    P.forEach(function (y) { var a = (y.s + scarto.sinistra) * 16000, b = (y.e + scarto.sinistra) * 16000; storia2.forEach(function (h) { if (h.n > a - 1600 && h.n < b) { s += h.s; d += h.d; } }); });
    if (!P.length) { var ora = primo.paroleDi(c.da / 16000 - scarto.sinistra, 1e9); [c.S, c.D].forEach(function (L, j) { L.forEach(function (y) { var m = c.da / 16000 + y.s - scarto.sinistra; if (ora.some(function (z) { return z.w === y.w && Math.abs(z.s - m) < 0.6; })) { if (j) d++; else s++; } }); }); }
    scambiati = d > s; latoAltro = scambiati ? "sinistra" : "destra"; fonteAltro = fontePrimo === "telefono" ? "banco" : "telefono"; divisi = true; memoria = { sinistra: [], destra: [] };
    // il primo: indietro fin dove è cominciata la confusione (non più della frase della ragazza), e da lì solo il suo lato
    da1 = Math.max(inizio, A && !A.chiuso ? (A.da + scarto.sinistra) * 16000 + 800 : inizio); vuole = da1 - scarto.sinistra * 16000; provaP.n = 0; r = primo.riavvolgi(vuole); da1 += r - vuole;
    x = dallAnello(scambiati ? "d" : "s", Math.max(anello[0].n, Math.round(da1)), nAnello); for (k = 0; k < x.length; k += 256) alPrimo(x.subarray(k, Math.min(k + 256, x.length)));
    // il secondo si sveglia e comincia da lì
    altro.riposa(); altro.aspettaOrdine(); codaAltro = null; x = dallAnello(scambiati ? "s" : "d", inizio, nAnello); for (k = 0; k < x.length; k += 256) alSecondo(x.subarray(k, Math.min(k + 256, x.length)));
    due.tDivisi = due.tAltro = nAnello; orologi();
  }
  function guardaSeRiunire() {
    if (altro.haOrdine()) { due.tAltro = nAnello; return; }
    if (nAnello - due.tAltro < 3 * 16000 || nAnello - due.tDivisi < 9 * 16000) return;
    divisi = scambiati = false; altro.riposa(); codaAltro = null; memoria = { sinistra: [], destra: [] }; due = nuovoSospetto();
  }

  // Una voce che sta nel mezzo (la ragazza fra il telefono e il banco) arriva uguale su tutti e due i lati, e le stesse righe finivano in due ordini.
  // Due persone diverse non dicono le stesse parole nello stesso momento: quando succede è una voce sola, e la tiene il lato dove è più forte; se è pari, il
  // lato che ha già l'ordine aperto con dei prodotti. La frase della ragazza la tengono tutti e due: l'ordine che resta vuoto si chiude da solo.
  var SOLO_QUI = 10;       // dB: da qui in su la parola è di chi sta da questa parte
  var NEL_MEZZO = 16;      // dB fra i due lati (dopo la divisione, che li allarga): fin qui una voce può stare nel mezzo
  var memoria = { sinistra: [], destra: [] }, scarto = { sinistra: 0, destra: 0 }, comuni = 0;
  function orologi() {
    var a = primo.entrati(), b = altro ? altro.entrati() : -1;
    if (a >= 0) scarto.sinistra = (comuni - a) / 16000; if (b >= 0 && divisi) scarto.destra = (comuni - b - (codaAltro ? codaAltro.n : 0)) / 16000;
    if (altro && altro.acceso() && altro.prestato()) { var m1 = primo.modello(), m2 = altro.modello(); if (m1 && m2 && m1 !== m2) altro.riparti(); }      // il primo ha cambiato orecchio: il secondo gli va dietro
  }
  function giudica(lato, nuove) {
    if (!divisi || !altro) return nuove;
    var suo = lato === "destra" ? altro : primo, lui = lato === "destra" ? primo : altro, la = lato === "destra" ? "sinistra" : "destra", via = [], inPiu = [];
    var mie = nuove.map(function (q) { return { q: q, s: q.s + scarto[lato], e: q.e + scarto[lato] }; }), frasi = [], f = null;
    function parole(l) { return l.map(function (x) { return x.q; }); }
    function media(l, che) { return l.length ? l.reduce(function (t, x) { return t + (x.q[che] == null ? -90 : x.q[che]); }, 0) / l.length : -120; }
    function diLa(l, dove) { return l.map(function (x) { var q = {}; for (var k in x.q) q[k] = x.q[k]; q.s = x.s - scarto[dove]; q.e = x.e - scarto[dove]; return { q: q, s: x.s, e: x.e }; }); }
    function appaia(F, G) {      // le stesse parole negli stessi momenti: quante, e di quanti dB è più forte di qua
      var usate = [], diff = 0, n = 0, f1 = [], g1 = [];
      F.forEach(function (x) {
        for (var k = 0; k < G.length; k++) if (usate.indexOf(k) < 0 && G[k].q.p === x.q.p && Math.abs(G[k].s + G[k].e - x.s - x.e) < 0.8) { usate.push(k); f1.push(x); g1.push(G[k]); diff += (x.q.liv == null ? -90 : x.q.liv) - (G[k].q.liv == null ? -90 : G[k].q.liv); n++; return; }
      });
      return !n || n < 0.5 * Math.min(F.length, G.length) || (n < 2 && Math.min(F.length, G.length) > 1) ? null : { n: n, diff: diff / n, f: f1, g: g1 };
    }
    // della stessa voce sentita di qua e di là: le parole uguali, e quelle in mezzo capite in un altro modo. Una parola molto più forte dalla sua parte è di chi sta parlando lì
    // («per le otto» del banco, detto un attimo prima che dall'altra parte la ragazza ripetesse l'ordine)
    // (e lì una voce c'è davvero: se in quel momento da questa parte c'è solo il fondo, il tempo della parola è sbagliato di qualche decimo. «appena è pronto, arrivo tra un» finiva nell'altro ordine, 30/12/2026)
    function comuniDi(l, coppie) { return l.filter(function (x) { return coppie.indexOf(x) >= 0 || !(x.d >= SOLO_QUI && !(x.q.sopraM < 12)); }); }
    mie.forEach(function (x) { var z = lui.forteLi(x.s - scarto[la], x.e - scarto[la]); x.d = z == null || x.q.liv == null ? null : x.q.liv - z; });
    mie.forEach(function (x) { if (f && x.s - f[f.length - 1].e < 0.5) f.push(x); else frasi.push(f = [x]); });
    frasi.forEach(function (F) {
      var t = suo.fraseIn(parole(F)); if (t) F = F.filter(function (x, k) { return k < t[0] || k > t[1]; });
      if (!F.length) return;
      var da = F[0].s - 0.25, a = F[F.length - 1].e + 0.25, vicine = function (y) { return y.e > da && y.s < a; }, G = memoria[la].filter(vicine), uguali = appaia(F, G);
      // queste parole l'altro lato le ha già date a questo ordine, perché le aveva sentite meglio
      var date = memoria[lato].filter(function (y) { return y.data && vicine(y); }); if (date.length && appaia(F, date)) { via = via.concat(F); doppie += F.length; return; }
      // (le frasi di prima che arrivano insieme a questa non sono ancora nell'ordine: si contano lo stesso)
      var prime = parole(mie.filter(function (x) { return x.e <= F[0].s && via.indexOf(x) < 0; }).concat(inPiu).sort(function (x, y) { return x.s - y.s; }));
      var A = suo.aperto(null, prime), B = lui.aperto(parole(G)), ra = !!(A && !A.chiuso && A.righe), rb = !!(B && !B.chiuso && B.righe), finito = !!(B && B.chiuso && B.righe && F[0].s <= B.fine + scarto[la] + 1);
      if (A && B && !A.chiuso && !B.chiuso && Math.abs(A.da + scarto[lato] - B.da - scarto[la]) < 4) { suo.leiVera(B.lei); lui.leiVera(A.lei); }
      if (!uguali) {
        // qui non c'è un ordine, di là sì, e una voce vicina come quella della ragazza ne ripete i prodotti: è lei, che stava più da questa parte
        if (!ra && rb && B.lei > -110 && !G.length && media(F, "liv") >= Math.max(B.lei, A && A.lei > -110 ? A.lei : -120) - 8 && lui.ripete(parole(F)) >= 0.5) {
          var sue = diLa(F, la); lui.metti(parole(sue)); sue.forEach(function (x) { x.data = true; }); memoria[la] = memoria[la].concat(sue); via = via.concat(F); doppie += F.length;
        }
        else if (!ra && finito && media(F, "liv") >= Math.max(B.lei, A && A.lei > -110 ? A.lei : -120) - 8 && lui.ripete(parole(F)) >= 0.5) { via = via.concat(F); doppie += F.length; }
        // parlano in due: la frase non è la stessa, ma dentro c'è lo stesso prodotto detto nello stesso momento. È una voce sola sentita da tutte e due le parti: resta a chi l'ha già
        // nell'ordine, se no a chi l'ha sentito più forte, se no a chi ha sentito anche quanti
        else if (G.length && A && B) {
          var qui2 = suo.stessoProdotto(F, G), di2 = qui2 && suo.stessoProdotto(G, F);
          if (qui2 && di2) {
            var rA = ra ? suo.ripete(parole(qui2), null, prime) : 0, rB = rb || finito ? lui.ripete(parole(di2), parole(G)) : 0, d2 = media(qui2, "liv") - media(di2, "liv");
            var mio = rA >= 0.5 && rA > rB ? true : rB >= 0.5 && rB > rA ? false : Math.abs(d2) > 1.5 ? d2 > 0 : qui2.length !== di2.length ? qui2.length > di2.length : null;
            if (mio === true) { di2 = suo.stessoProdotto(G, F, true); lui.togli(parole(di2)); memoria[la] = memoria[la].filter(function (y) { return di2.indexOf(y) < 0; }); doppie += di2.length; }
            else if (mio === false) { qui2 = suo.stessoProdotto(F, G, true); via = via.concat(qui2); doppie += qui2.length; }
          }
        }
        return;
      }
      var diff = uguali.diff, n = uguali.n, apA = !!(A && !A.chiuso), apB = !!(B && !B.chiuso), vinco = Math.abs(diff) > 1.5 ? diff > 0 : apA && apB && ra !== rb ? ra : apA && !apB ? true : apB && !apA ? false : lato === "sinistra";
      // La ragazza sta nel mezzo, e quando ripete l'ordine del telefono può arrivare più forte dall'altra parte: usciva un secondo ordine uguale al primo (13 volte su 14, telefonate
      // finte del 29/12). Le parole che ripetono un ordine aperto sono di quell'ordine; quelle di una voce vicina come la sua frase d'apertura vanno all'ordine che ha già dei prodotti
      if (Math.abs(diff) <= NEL_MEZZO) {
        var forti = diff >= 0 ? parole(F) : parole(G), ripA = ra ? suo.ripete(forti, null, prime) : 0, ripB = rb || finito ? lui.ripete(forti, parole(G)) : 0;
        var vicinaA = ra && !rb && A.lei > -110 && media(F, "liv") >= A.lei - 8, vicinaB = rb && !ra && B.lei > -110 && media(G, "liv") >= B.lei - 8;
        if (ripA >= 0.5 && ripA > ripB || (!ripB && vicinaA)) vinco = true; else if (ripB >= 0.5 && ripB > ripA || (!ripA && vicinaB)) vinco = false;
      }
      var dl = Math.round((lato === "sinistra" ? diff : -diff) * 10) / 10; F.concat(G).forEach(function (x) { x.q.dl = dl; });      // (più di zero: più forte a sinistra)
      doppie += n;
      if (vinco) {
        var g2 = comuniDi(G, uguali.g), f2 = comuniDi(F, uguali.f);
        lui.togli(parole(g2)); memoria[la] = memoria[la].filter(function (y) { return g2.indexOf(y) < 0; });
        if (diff < -3 && media(g2, "c") >= media(f2, "c") - 0.05) { via = via.concat(f2); inPiu = inPiu.concat(diLa(g2, lato)); }      // di là si era sentita meglio: valgono quelle parole
      } else {
        var f3 = comuniDi(F, uguali.f), g3 = comuniDi(G, uguali.g);
        via = via.concat(f3);
        if (diff > 3 && media(f3, "c") >= media(g3, "c") - 0.05 && apB) {
          var nuoveSue = diLa(f3, la); lui.togli(parole(g3)); lui.metti(parole(nuoveSue)); nuoveSue.forEach(function (x) { x.data = true; });
          memoria[la] = memoria[la].filter(function (y) { return g3.indexOf(y) < 0; }).concat(nuoveSue);
        }
      }
    });
    mie.forEach(function (x, k) { var y = mie[k + 1]; if (y && via.indexOf(x) < 0 && via.indexOf(y) >= 0 && !inPiu.some(function (z) { return z.q.p === y.q.p && Math.abs(z.s - y.s) < 0.4; }) && y.s - x.e < 0.7) x.q.tagliata = true; });
    mie = mie.filter(function (x) { return via.indexOf(x) < 0; }).concat(inPiu).sort(function (x, y) { return x.s - y.s; });
    var fine = mie.length ? mie[mie.length - 1].e : 0; memoria[lato] = memoria[lato].filter(function (y) { return y.e > fine - 40; }).concat(mie);
    return mie.map(function (x) { return x.q; });
  }
  var doppie = 0;
  function alSecondo(y) { if (!codaAltro) codaAltro = { x: new Float32Array(4096), n: 0 }; for (var i = 0; i < y.length; i++) { codaAltro.x[codaAltro.n++] = y[i]; if (codaAltro.n === 4096) { var x = codaAltro.x; codaAltro = { x: new Float32Array(4096), n: 0 }; altro.prova.dai(x, 16000); } } }
  function lati() { try { return root.DodiNativo && root.DodiNativo.lati && root.DodiNativo.leggiDue ? Number(root.DodiNativo.lati()) : 0; } catch (e) { return 0; } }
  var O = {}, nome;
  for (nome in primo) O[nome] = primo[nome];
  O.quando = function (che, fn) {
    var q = { nome: che, fn: fn, via: [] }; iscritti.push(q); if (che !== "lati") { q.via.push(primo.quando(che, conLato(primo, "sinistra", fn, che))); if (altro) q.via.push(altro.quando(che, conLato(altro, "destra", fn, che))); }
    return function () { q.via.forEach(function (f) { f(); }); iscritti = iscritti.filter(function (x) { return x !== q; }); };
  };
  O.accendi = function (o) {
    if (primo.acceso()) return primo.accendi(o);
    o = o || {}; var p = {}, k; for (k in o) p[k] = o[k];
    if (o.fonti) fonti = o.fonti;
    var dueLati = !!o.lati && lati() === 2; inDue = dueLati && ricorda("dodi-lati") === "due"; detto = null; codaAltro = null;
    spartiacque = p.lati = dueLati ? creaSpartiacque() : null;
    if (o.spia) p.spia = function (f) { f.lato = !divisi ? "" : scambiati ? "destra" : "sinistra"; f.vera = primo.oraVera; o.spia(f); };
    if (!inDue) return primo.accendi(p);
    memoria = { sinistra: [], destra: [] }; comuni = 0; doppie = 0; p.giudice = function (q) { return giudica("sinistra", q); }; divisi = scambiati = false; anello = []; nAnello = 0; storia2 = []; due = nuovoSospetto(); conti2 = { chieste: 0, si: 0, massimo: 0 };
    // due ascolti con un orecchio l'uno: in tutto due, invece dei tre di quando è solo. Con quattro, sulla cassa, finiva la memoria: si rompevano uno dopo l'altro e un lato
    // restava sordo (29/12/2026, 10:43 e 10:58). Un orecchio a 0,95 tiene il passo da solo: stessi ordini giusti (40 e 38 su 41, silenzio e cappa).
    p.orecchi = o.orecchi || 1;
    function nasce() { altro = creaAscolto(true); iscritti.forEach(function (q) { if (q.nome !== "lati") q.via.push(altro.quando(q.nome, conLato(altro, "destra", q.fn, q.nome))); }); }
    nasce();
    var s = {}; for (k in p) s[k] = p[k]; s.senzaMicrofono = true; s.lati = null; if (o.unModello) inUno(); s.giudice = function (q) { return giudica("destra", q); }; if (o.spia) s.spia = function (f) { f.lato = latoAltro; f.vera = altro.oraVera; o.spia(f); };
    // Il secondo a volte non parte al primo colpo: sulla cassa la memoria della pagina di prima si libera con calma (30/12/2026, quattro volte di fila con un lato solo). Si riprova, senza spegnere il primo
    // Il secondo con un modello suo è più svelto quando ordinano in due; se la memoria non basta usa quello del primo: due riconoscitori nello stesso orecchio
    function inUno() { s.modelloDi = primo.modello; s.rotto = primo.butta; }
    function secondo(i, volte) {
      s.velocita = i.velocita == null ? 0.5 : i.velocita; return altro.accendi(s).then(function (j) { i.orecchi += j.orecchi; i.lati = 2; return i; }, function (e) {
        i.erroreLati = String((e && e.message) || e).slice(0, 200); i.proveLati = (i.proveLati || 0) + 1; try { altro.spegni(); } catch (e2) {}
        if (volte <= 1 || !primo.acceso()) { altro = null; inDue = false; return i; }
        if (!s.modelloDi && i.proveLati >= 2) { inUno(); i.unModello = true; nasce(); return secondo(i, volte - 1); }
        return new Promise(function (ok) { setTimeout(ok, opz_attesa); }).then(function () { if (!primo.acceso()) { altro = null; inDue = false; return i; } nasce(); return secondo(i, volte - 1); });
      });
    }
    var opz_attesa = o.attesaLati || 6000;
    return primo.accendi(p).then(function (i) { return secondo(i, 4); });
  };
  O.spegni = function () { if (altro) { altro.spegni(); altro = null; } inDue = false; primo.spegni(); };
  function diChi(id) { var d; if (altro && id) { d = altro.prova.dentro().ord; if (d && d.id === id) return altro; } return primo; }
  // «Ascolta»: il lato dove adesso c'è più voce; se lì c'è già un ordine che ascolta e l'altro è libero, l'altro. Così il secondo «Ascolta» non zittisce il primo
  O.inizia = function (come, extra) {
    if (!altro || !divisi) return primo.inizia(come, extra);
    var destra = (extra && extra.lato ? extra.lato === "destra" : !!spartiacque && spartiacque.piuForte() === "destra") !== scambiati, preso = function (x) { return !!x.prova.dentro().ord; };
    if (!(extra && extra.lato) && preso(destra ? altro : primo) && !preso(destra ? primo : altro)) destra = !destra;
    return (destra ? altro : primo).inizia(come, extra);
  };
  O.finisci = function (id) { if (id) { diChi(id).finisci(); return; } primo.finisci(); if (altro) altro.finisci(); };
  O.cedi = function (id, confermato) { return diChi(id).cedi(id, confermato); };      // (vedi cedi: l'ordine del banco lascia il passo al telefono)
  // il cavo del telefono vale per tutti e due gli ascolti: in telefonata dal cavo i due lati portano la stessa voce
  O.telefonata = function (inCorso) { primo.telefonata(inCorso); if (altro) try { altro.telefonata(inCorso); } catch (e) {} };
  O.misure = function () { var m = primo.misure(); if (altro) { var a = altro.misure(); m.altro = { ascoltati: a.ascoltati, lavoro: a.lavoro, buttati: a.buttati, rifatti: a.rifatti, rotti: a.rotti, ritardo: a.ritardo, orecchi: a.orecchi, rumore: a.rumore, errore: a.errore }; m.orecchi += a.orecchi; m.ritardo = Math.max(m.ritardo, a.ritardo); } m.lati = spartiacque ? spartiacque.misura() : null; m.inDue = inDue; if (inDue) { m.doppie = doppie; m.divisi = divisi; m.insieme = { adesso: due.voce ? Math.round(due.doppi / due.voce * 1000) / 1000 : 0, massimo: Math.round(conti2.massimo * 1000) / 1000, chieste: conti2.chieste, divisi: conti2.si }; conti2.massimo = 0; } return m; };
  O.inDue = function () { return inDue; };
  O.rilegge = function (id) { return primo.rilegge(id) || !!(altro && altro.rilegge(id)); };
  // come va l'orecchio grande: quante frasi, quanto ci mette, quante volte non ha fatto in tempo
  O.grande = function () { var K = GRANDE.conti, s = GRANDE.stato || {}, l = root.DodiLeggero && root.DodiLeggero.stato(); if (l && (leggeroPronto() || !root.DodiGrande)) s = l; return { c: !!(root.DodiGrande || l), chi: s === l ? "leggero" : "app", altro: l && s !== l ? l.fase + (l.errore ? ": " + l.errore : "") : undefined, passo: Math.round(passoGrande() * 1000) / 1000, fase: grandePronto() ? "acceso" : s.fase || "?", velocita: s.velocita || 0, lavoro: s.lavoro || 0, fili: s.fili || 0, provati: s.provati || "", memoria: s.memoria || 0, errore: s.errore || "", cadute: s.cadute || 0,
    chieste: K.chieste, tornate: K.tornate, prese: K.prese, vuote: K.vuote, straniere: K.straniere, perse: K.perse, soste: K.soste, buchi: K.buchi || 0, istruzioni: l ? l.istruzioni : undefined, riprove: l ? l.riprove : undefined, secondi: Math.round(K.sec), media: K.tornate ? Math.round(K.ms / K.tornate) : 0, piuLenta: Math.round(K.piuLenta) }; };
  O.prova.lati = creaLati;
  // solo per le prove: i due lati insieme. A blocchi come dal microfono vero: coi pezzetti da 256 il lato sinistro restava senza misure del volume (30/12/2026)
  var provaP = { x: new Float32Array(4096), n: 0 };
  O.prova.daiDue = function (S, D) { spartiacque.arriva(S, D, function (y) { for (var i = 0; i < y.length; i++) { provaP.x[provaP.n++] = y[i]; if (provaP.n === 4096) { var x = provaP.x; provaP = { x: new Float32Array(4096), n: 0 }; primo.prova.dai(x, 16000); } } }); };
  root.DodiOrecchio = O;
  if (typeof module !== "undefined" && module.exports) module.exports = root.DodiOrecchio;
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : this);
