/* Cassa Dodi — la memoria della cassa: window.DodiDati.

   Prima si salva sull'apparecchio (IndexedDB), poi si manda in rete da solo. Senza internet si lavora uguale: quando torna, parte tutto
   nell'ordine in cui è stato fatto e senza doppioni. salvaOrdine risponde quando l'ordine è scritto sull'apparecchio: da lì in poi non si perde più,
   nemmeno chiudendo la pagina. La comanda si stampa dopo quella risposta (sono pochi millesimi di secondo).

   Nomi fissi (dev/REGOLE.txt, punto 4)
     DodiDati.apri({ prova: true })                -> Promise       si chiama una volta, all'apertura; non aspetta la rete
     DodiDati.salvaOrdine(ordine)                  -> Promise<ordine>   alla conferma ci mette numero e giorno: usare l'ordine che torna
     DodiDati.ordiniDelGiorno(giorno)              -> Promise<ordine[]> anche quelli in sospeso e quelli presi dall'altro apparecchio
     DodiDati.cercaClienti({ telefono } | { nome })-> Promise<cliente[]>   al massimo 5, il più recente prima
     DodiDati.schedaCliente(id)                    -> Promise<{ cliente, ultimi, solito, nonRitirati }>
     DodiDati.salvaCliente({ id, nome, secondoNome, telefono, nota }) -> Promise<cliente>   si rifiuta con e.codice = "SALUTE" | "NUMERO" | "FORMA"
     DodiDati.carico(giorno)                       -> Promise<{ "20:15": { pizze, burger } }>
     DodiDati.finiti() · segnaFinito(nome) · togliFinito(nome)
     DodiDati.quando("ordini" | "finiti" | "chiamata" | "rete", fn)
   In più
     DodiDati.stato()            -> { ok, modo, messaggio, inAttesa, rifiutati, posto }   modo: "rete" | "senza-rete" | "solo-qui" | "scollegato" | "apro"
                                    messaggio è vuoto quando va tutto bene. È lo stesso oggetto che arriva con quando("rete").
     DodiDati.oggi()             il giorno di lavoro (prima delle 5 vale ieri)      DodiDati.nuovoId()   un identificativo per un ordine nuovo
     DodiDati.numero(testo)      «333 000 1234» -> «+393330001234», vuoto se è nascosto o sbagliato      DodiDati.mostraNumero(numero)   il contrario
     DodiDati.riprova()          prova subito a mandare              DodiDati.rifiutati()   -> Promise<[{ id, numero, giorno, nome, motivo }]>
     DodiDati.collega(codice, nome) -> Promise   quando modo è "scollegato": il codice lo dà Presenze Dodi (Altro, nuova timbratrice). Serve nell'app della cassa,
                                    che ha una memoria separata da quella di Chrome e non trova il collegamento già fatto

   Regole che non si toccano
   - Alla cassa non arrivano mai soldi spesi, prezzi di ordini vecchi o quanti ordini ha fatto un cliente: li toglie già il database (cassa.per_la_cassa),
     e qui lo stesso quando si lavora senza rete. Gli ordini già arrivati nel database restano sull'apparecchio solo oggi e ieri.
   - Allergie e malattie nella scheda si rifiutano: vanno nella nota di quell'ordine.
   - Ogni apparecchio ha i suoi numeri d'ordine: la cassa da 1, il palmare da 501. Così senza rete non si ripetono.
   - Se due apparecchi cambiano lo stesso ordine, ognuno manda solo le voci che ha cambiato lui.
   - Le parole qui sotto (semplice, salute, nomeScheda, numero) sono scritte uguali in cassa/sql/clienti.sql: se si cambiano, si cambiano in tutti e due.
   Vecchi browser: niente che sia più nuovo di Chrome 66. */
(function (root) {
  "use strict";
  const VERSIONE = "dati-1";
  // lo stesso indirizzo e la stessa chiave pubblica di HACCP e Presenze: chi non ha il segreto del dispositivo non ci fa niente
  let INDIRIZZO = "https://mwebwmxmtxsgeoktmhkc.supabase.co/rest/v1/rpc/";
  const CHIAVE = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im13ZWJ3bXhtdHhzZ2Vva3RtaGtjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwMjcxNjIsImV4cCI6MjEwNjYwMzE2Mn0.dpHkU74-N-_tFRhBT4PT54IAaiedBtCoCyfX_tGPQm8";
  const OGNI = 4000, OGNI_NASCOSTA = 20000, OGNI_CHIUSO = 30000, LAVAGNA_OGNI = 30000, ATTESE = [2000, 4000, 8000, 15000];     // millesimi fra un giro e l'altro
  const PER_POSTO = 500, GIORNO = 86400000, LOTTO = 25;

  // ---------- parole, numeri, ore ----------
  function testo(t, massimo) { return String(t === null || t === undefined ? "" : t).replace(/[\u0000-\u0020\u007f-\u00a0\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g, " ").trim().slice(0, massimo).trim(); }
  const STRANE = "ŁłØøĐđıÆæŒœß", NORMALI = "LlOoDdiAaOos";
  function semplice(t) {
    return String(t === null || t === undefined ? "" : t).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[ŁłØøĐđıÆæŒœß]/g, c => NORMALI[STRANE.indexOf(c)])
      .toLowerCase().replace(/[^a-z0-9\u00c0-\u1fff\u2070-\ud7ff\uf900-\uffff]+/g, " ").trim();
  }
  const SALUTE = /(^| )(allerg|anafil|intoller|celiac|ciliac|glutin|lattosio|favism|diabet|malatt|malat[oaie]( |$)|incinta|gravidanz|cardiopat|infart|epiless|tumore|cancro|chemio|disabil|invalid|handicap|carrozzin|autis(mo|tic)|demenz|alzheim|parkins|depress|psichiatr|epatit|hiv( |$))/;
  function salute(t) { return SALUTE.test(semplice(t)); }
  function nomeScheda(t) {                 // dall'ordine alla scheda il nome si ferma prima di una parola di salute
    const parole = testo(t, 60).split(" "), i = parole.findIndex(salute);
    return i < 0 ? parole.join(" ") : parole.slice(0, i).join(" ").replace(/[ \-(,;:/]+$/, "");
  }
  function numero(t) {
    const s = String(t === null || t === undefined ? "" : t).toLowerCase().replace(/^\s*tel:/, "").replace(/[\s\u00a0().\-/]+/g, "");
    let n;
    if (!/^\+?[0-9]+$/.test(s)) return "";
    if (s[0] === "+") n = s.slice(1);
    else if (s.slice(0, 2) === "00") n = s.slice(2);
    else if (/^(0[0-9]{5,10}|3[0-9]{8,9}|8[0-9]{5,9})$/.test(s)) n = "39" + s;     // italiano scritto senza prefisso
    else if (/^[1-9][0-9]{10,14}$/.test(s)) n = s;                                    // col prefisso del paese ma senza il +
    else return "";
    if (/^39/.test(n)) return /^39(3[0-9]{8,9}|0[0-9]{5,10}|8[0-9]{5,9})$/.test(n) ? "+" + n : "";
    return /^[1-9][0-9]{7,14}$/.test(n) ? "+" + n : "";
  }
  function mostraNumero(n) {
    const m = /^\+39(\d+)$/.exec(n || "");
    if (!m) return String(n || "").replace(/^\+(\d+)$/, (x, c) => "+" + c.replace(/(\d{3})(?=\d)/g, "$1 "));
    const s = m[1];
    if (s[0] === "0") { const p = /^0[26]/.test(s) ? 2 : /^0[1345789][0159]/.test(s) ? 3 : 4; return s.slice(0, p) + " " + s.slice(p); }
    return s[0] === "3" ? s.slice(0, 3) + " " + s.slice(3, 6) + " " + s.slice(6) : s.slice(0, 3) + " " + s.slice(3);
  }

  let scarto = 0;                          // di quanto è sbagliato l'orologio dell'apparecchio: lo dice il database
  function adesso() { return Date.now() + (Math.abs(scarto) > 90000 ? scarto : 0); }
  const ROMA = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  function aRoma(ms) { const p = {}; ROMA.formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; }); return { giorno: p.year + "-" + p.month + "-" + p.day, ore: +p.hour % 24, minuti: +p.minute }; }
  function oggi() { return aRoma(adesso() - 5 * 3600000).giorno; }
  function giornoPrima(g) { return new Date(new Date(g + "T12:00:00Z").getTime() - GIORNO).toISOString().slice(0, 10); }
  function due(n) { return (n < 10 ? "0" : "") + n; }
  function iso(ms) {
    const d = new Date(ms), f = -d.getTimezoneOffset(), a = Math.abs(f);
    return d.getFullYear() + "-" + due(d.getMonth() + 1) + "-" + due(d.getDate()) + "T" + due(d.getHours()) + ":" + due(d.getMinutes()) + ":" + due(d.getSeconds()) + "." + ("00" + d.getMilliseconds()).slice(-3) +
      (f < 0 ? "-" : "+") + due(Math.floor(a / 60)) + ":" + due(a % 60);
  }
  let ultimoIstante = 0;
  function istante() { ultimoIstante = Math.max(adesso(), ultimoIstante + 1); return iso(ultimoIstante); }      // mai due uguali: è anche il segno che distingue le versioni di un ordine

  function nuovoId() {
    const b = root.crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    return Array.prototype.map.call(b, (x, i) => ([4, 6, 8, 10].indexOf(i) >= 0 ? "-" : "") + ("0" + x.toString(16)).slice(-2)).join("");
  }
  const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  function idGiusto(id) {                  // se la schermata usa un identificativo suo («ordine-12»), se ne ricava uno buono, sempre lo stesso
    const s = String(id).toLowerCase(); if (ID.test(s)) return s;
    let h = "";
    for (let k = 0; k < 4; k++) { let x = 2166136261 ^ k * 40503; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); x ^= x >>> 15; h += ("0000000" + (Math.imul(x, 2246822519) >>> 0).toString(16)).slice(-8); }
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-8" + h.slice(13, 16) + "-a" + h.slice(17, 20) + "-" + h.slice(20);
  }

  // una copia pulita: senza caratteri che il database rifiuta (il carattere zero e le mezze faccine)
  function copia(v) {
    if (typeof v === "string") { if (!/[\u0000\ud800-\udfff]/.test(v)) return v; let s = ""; for (const c of v) { const n = c.codePointAt(0); if (n && (n < 0xd800 || n > 0xdfff)) s += c; } return s; }
    if (typeof v === "number") return isFinite(v) ? v : null;
    if (Array.isArray(v)) return v.map(x => copia(x === undefined ? null : x));
    if (v && typeof v === "object") { const o = {}; Object.keys(v).forEach(k => { if (v[k] !== undefined && typeof v[k] !== "function") o[copia(k)] = copia(v[k]); }); return o; }
    return v === undefined ? null : v;
  }
  function firma(v) {                      // due oggetti uguali hanno la stessa firma, in qualsiasi ordine siano le voci
    if (Array.isArray(v)) return "[" + v.map(firma).join(",") + "]";
    if (v && typeof v === "object") return "{" + Object.keys(v).filter(k => v[k] !== undefined && v[k] !== null).sort().map(k => JSON.stringify(k) + ":" + firma(v[k])).join(",") + "}";
    return JSON.stringify(v === undefined ? null : v);
  }

  // ---------- gli ordini: cosa è cambiato, e come si mettono insieme due modifiche ----------
  function diversi(prima, dopo) {          // le voci cambiate. Numero, giorno e ora di nascita non si svuotano mai
    const out = Object.keys(dopo).filter(k => k !== "id" && k !== "modificato" && !((k === "numero" || k === "giorno" || k === "creato") && !dopo[k]) && firma(prima[k]) !== firma(dopo[k]));
    if (out.indexOf("righe") >= 0 !== out.indexOf("totale") >= 0) { out.splice(0, out.length, ...out.filter(k => k !== "righe" && k !== "totale"), "righe", "totale"); }     // vanno sempre insieme
    return out;
  }
  function sommaComande(a, b) { const visti = {}; return (a || []).concat(b || []).filter(c => { const k = [c.reparto, c.motivo, c.quando].join("|"); if (visti[k]) return false; visti[k] = 1; return true; }); }
  function applica(su, da, campi, somma) { const o = Object.assign({}, su); campi.forEach(k => { if (da[k] !== undefined) o[k] = k === "comande" && somma ? sommaComande(su.comande, da.comande) : da[k]; }); return o; }
  function unione(a, b) { return (a || []).concat((b || []).filter(x => (a || []).indexOf(x) < 0)); }
  const VERI = { confermato: 1, non_ritirato: 1 }, STATI = { aperto: 1, sospeso: 1, confermato: 1, non_ritirato: 1, annullato: 1 };
  // raddrizza quello che la schermata potrebbe sbagliare: un ordine con una voce scritta male è meglio di un ordine che il database rifiuta
  function raddrizza(d) {
    const cose = v => v && typeof v === "object" && !Array.isArray(v), parola = v => v === null || v === undefined || typeof v === "object" ? "" : String(v);
    d.righe = Array.isArray(d.righe) ? d.righe.filter(cose) : []; d.comande = Array.isArray(d.comande) ? d.comande.filter(cose) : []; d.ora = parola(d.ora); d.nota = parola(d.nota);
    if (!STATI[d.stato]) d.stato = "aperto";
    if (!(Number.isInteger(d.numero) && d.numero > 0)) d.numero = null;
    if (typeof d.totale !== "number" || d.totale < 0) d.totale = Math.round(d.righe.reduce((s, r) => s + (+r.qta || 0) * (+r.prezzo || 0), 0) * 100) / 100;
    if (!cose(d.voce)) delete d.voce;
    if (!Date.parse(d.creato)) d.creato = iso(adesso());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.giorno || "") || isNaN(Date.parse(d.giorno))) d.giorno = oggi();
    const c = cose(d.cliente) ? d.cliente : {}; d.cliente = { id: ID.test(parola(c.id).toLowerCase()) ? c.id.toLowerCase() : null, nome: testo(parola(c.nome), 60), telefono: numero(parola(c.telefono)) || testo(parola(c.telefono), 30) };
    return d;
  }

  // un ordine vecchio come lo vede la cassa: le stesse voci di cassa.per_la_cassa, senza un prezzo
  function perLaCassa(o) {
    return { id: null, giorno: o.giorno, ora: o.ora || "", stato: o.stato, canale: o.canale || null, modo: o.modo || null, nome: (o.cliente && o.cliente.nome) || "", conNota: !!testo(o.nota, 10),
      righe: (o.righe || []).map(r => ({ id: r.id === undefined ? null : r.id, qta: r.qta, n: r.n, cat: r.cat, reparto: r.reparto, mod: r.mod || [], note: r.note || [], gusti: r.gusti || null, dubbio: "", aMano: !!r.aMano })) };
  }
  function inBreve(righe) {
    const l = (righe || []).filter(r => r.cat !== "menu"), o = l.filter(r => r.reparto !== "conto").concat(l.filter(r => r.reparto === "conto"));
    return o.slice(0, 3).map(r => r.qta + " " + testo(r.n, 40)).join(", ") + (o.length > 3 ? "…" : "");
  }
  function solito(ordini) {                // fra gli ultimi 10 quello ripetuto di più, se no l'ultimo. «ordini» è dal più recente
    const l = ordini.filter(o => o.stato === "confermato").slice(0, 10), per = {}; let meglio = null;
    l.forEach((o, i) => { const k = (o.righe || []).map(r => [r.qta, r.n, firma(r.gusti), (r.mod || []).slice().sort().join(",")].join("|")).sort().join(";"); per[k] = per[k] || { o: o, volte: 0, i: i }; per[k].volte++; });
    Object.keys(per).forEach(k => { const x = per[k]; if (!meglio || x.volte > meglio.volte || (x.volte === meglio.volte && x.i < meglio.i)) meglio = x; });
    return meglio ? Object.assign(perLaCassa(meglio.o), { ripetuto: meglio.volte > 1 }) : null;
  }
  function quarto(ora, creato) {           // senza ora («appena pronto»): un quarto d'ora dopo che è stato scritto
    const m = /^([01]?[0-9]|2[0-3]):([0-5][0-9])$/.exec(ora || "");
    const r = m ? { ore: +m[1], minuti: +m[2] } : aRoma((Date.parse(creato) || adesso()) + 900000);
    return due(r.ore) + ":" + due(Math.floor(r.minuti / 15) * 15);
  }
  function pezzi(righe) {                  // mezzo metro = 2 pizze, un calzone una; i panini non si contano, come sulla Lavagna
    const q = { pizze: 0, burger: 0 };
    (righe || []).forEach(r => { const n = Math.min(Math.max(Math.trunc(+r.qta) || 0, 0), 999); if (r.cat === "pizza" || r.cat === "calzone") q.pizze += n; else if (r.cat === "mezzometro") q.pizze += 2 * n; else if (r.cat === "burger") q.burger += n; });
    return q;
  }

  // ---------- la memoria dell'apparecchio ----------
  // Quattro cassetti: ordini, clienti, finiti, varie. «coda» c'è solo su quello che deve ancora partire: è anche l'ordine di partenza.
  const NEGOZI = ["ordini", "clienti", "finiti", "varie"];
  let idb = null, scorta = null, memoriaRotta = "";
  function apriMemoria() {
    return new Promise((ok, no) => {
      const sveglia = setTimeout(() => no(new Error("non risponde")), 5000), r = root.indexedDB.open("dodi-cassa", 1);
      r.onupgradeneeded = () => {
        const db = r.result, o = db.createObjectStore("ordini", { keyPath: "id" }); o.createIndex("giorno", "giorno"); o.createIndex("coda", "coda"); o.createIndex("rifiuto", "rifiuto"); o.createIndex("tel", "tel"); o.createIndex("di", "di");
        ["clienti", "finiti"].forEach(n => { const s = db.createObjectStore(n, { keyPath: "id" }); s.createIndex("coda", "coda"); s.createIndex("rifiuto", "rifiuto"); }); db.createObjectStore("varie", { keyPath: "id" });
      };
      r.onsuccess = () => { clearTimeout(sveglia); const db = r.result; db.onversionchange = () => { db.close(); if (idb === db) idb = null; }; db.onclose = () => { if (idb === db) idb = null; }; ok(db); };
      r.onerror = () => { clearTimeout(sveglia); no(r.error || new Error("non si apre")); };
    });
  }
  // Un lavoro sulla memoria: o tutto o niente. La promessa si scioglie quando è scritto davvero sul disco.
  async function lavora(modo, fn) {
    if (!scorta && !idb) { try { idb = await apriMemoria(); } catch (e) { passaAllaScorta(e); } }
    if (scorta) return conLaScorta(fn);
    try { return await conIdb(modo, fn); } catch (e) {
      if (!e || (e.name !== "InvalidStateError" && e.name !== "UnknownError" && e.name !== "QuotaExceededError")) throw e;
      idb = null; try { idb = await apriMemoria(); return await conIdb(modo, fn); } catch (e2) { passaAllaScorta(e2); return conLaScorta(fn); }
    }
  }
  function conIdb(modo, fn) {
    return new Promise((ok, no) => {
      const t = idb.transaction(NEGOZI, modo, { durability: "strict" }), chiedi = r => new Promise((k, m) => { r.onsuccess = () => k(r.result); r.onerror = () => m(r.error); });
      let esito, guaio = null;
      t.oncomplete = () => ok(esito); t.onabort = () => no(guaio || t.error || new Error("memoria: lavoro interrotto"));
      const s = n => t.objectStore(n), T = {
        uno: (n, id) => chiedi(s(n).get(id)), tutti: n => chiedi(s(n).getAll()), ordiniPer: (indice, v) => chiedi(s("ordini").index(indice).getAll(v)), metti: (n, v) => chiedi(s(n).put(v)), togli: (n, id) => chiedi(s(n).delete(id)),
        inCoda: (n, quanti) => chiedi(s(n).index("coda").getAll(null, quanti)), conta: (n, indice) => chiedi(s(n).index(indice).count())
      };
      let p; try { p = Promise.resolve(fn(T)); } catch (e) { p = Promise.reject(e); }
      p.then(x => { esito = x; }, e => { guaio = e; try { t.abort(); } catch (x) { no(e); } });
    });
  }
  // La scorta: se la memoria del browser non si apre, si lavora in quella della pagina e si tiene una copia nella memoria piccola (localStorage).
  const CHIAVE_SCORTA = "dodi-cassa-scorta"; let filaScorta = Promise.resolve();
  function leggiScorta() { try { return JSON.parse(root.localStorage.getItem(CHIAVE_SCORTA) || "null"); } catch (e) { return null; } }
  function passaAllaScorta(e) { memoriaRotta = "La memoria di questo apparecchio non funziona bene (" + testo(e && (e.message || e.name), 40) + "): non chiudere la pagina finché gli ordini non sono partiti."; scorta = leggiScorta() || {}; NEGOZI.forEach(n => { scorta[n] = scorta[n] || {}; }); }
  function conLaScorta(fn) {
    const lavoro = filaScorta.then(async () => {
      const c = JSON.parse(JSON.stringify(scorta)), v = n => Object.keys(c[n]).map(k => c[n][k]), perCoda = (a, b) => a.coda - b.coda;
      const x = await fn({ uno: async (n, id) => c[n][id], tutti: async n => v(n), ordiniPer: async (indice, w) => v("ordini").filter(o => o[indice] === w), metti: async (n, r) => { c[n][r.id] = JSON.parse(JSON.stringify(r)); }, togli: async (n, id) => { delete c[n][id]; },
        inCoda: async (n, quanti) => v(n).filter(r => r.coda).sort(perCoda).slice(0, quanti), conta: async (n, i) => v(n).filter(r => r[i]).length });
      scorta = c; try { root.localStorage.setItem(CHIAVE_SCORTA, JSON.stringify(c)); } catch (e) { memoriaRotta = "La memoria di questo apparecchio è piena: gli ordini restano solo finché la pagina è aperta."; }
      return x;
    });
    filaScorta = lavoro.catch(() => {}); return lavoro;
  }
  async function riprendiScorta() {        // la memoria grande è tornata: ci si rimette quello che era rimasto nella scorta
    const s = scorta ? null : leggiScorta(); if (!s) return;
    await lavora("readwrite", async T => { for (const n of ["ordini", "clienti", "finiti"]) for (const k of Object.keys(s[n] || {})) { const c = await T.uno(n, k); if (!c || s[n][k].coda) await T.metti(n, s[n][k]); } });
    try { root.localStorage.removeItem(CHIAVE_SCORTA); } catch (e) { /* si riprova la prossima volta */ }
  }
  // un ordine si scrive sempre da qui: fuori dal foglio tiene il giorno, il numero di telefono e di chi è, per ritrovarlo in fretta
  function mettiOrdine(T, x) {
    const c = x.doc.cliente || {}, tel = VERI[x.doc.stato] ? numero(c.telefono) : ""; x.giorno = x.doc.giorno; delete x.tel; delete x.di;
    if (tel) x.tel = tel; if (c.id && VERI[x.doc.stato]) x.di = c.id;
    return T.metti("ordini", x);
  }
  async function varie(T, id) { return (await T.uno("varie", id)) || { id: id }; }
  async function prossimaCoda(T) { const f = await varie(T, "fila"); f.n = (f.n || 0) + 1; await T.metti("varie", f); return f.n; }

  // ---------- chi ascolta, e come sta la rete ----------
  const ascolta = { ordini: [], finiti: [], chiamata: [], rete: [] };
  function quando(evento, fn) {
    if (!ascolta[evento] || typeof fn !== "function") throw new Error("DodiDati.quando: evento sconosciuto «" + evento + "»");
    ascolta[evento].push(fn); if (evento === "rete") setTimeout(() => chiama(fn, stato()), 0);
    return () => { ascolta[evento] = ascolta[evento].filter(f => f !== fn); };
  }
  function chiama(fn, d) { try { fn(d); } catch (e) { setTimeout(() => { throw e; }, 0); } }     // un errore della schermata non ferma i salvataggi
  function avvisa(evento, d) { ascolta[evento].forEach(fn => chiama(fn, d)); }
  const canale = typeof root.BroadcastChannel === "function" ? new root.BroadcastChannel("dodi-dati") : null;    // le altre pagine aperte sullo stesso apparecchio
  if (canale) canale.onmessage = e => { if (e.data && ascolta[e.data.cosa] && e.data.cosa !== "rete") avvisa(e.data.cosa, e.data.d); contaCoda().catch(() => {}); };
  function dillo(cosa, d) { avvisa(cosa, d); if (canale) canale.postMessage({ cosa: cosa, d: d }); }

  let modo = "apro", perche = "", ordiniFermi = 0, altroFermo = 0, rifiutati = 0, schedeRifiutate = 0, posto = null, ultimoDetto = "";
  function stato() {
    const o = ordiniFermi === 1 ? "1 ordine" : ordiniFermi + " ordini", min = Math.round(scarto / 60000), coda = ordiniFermi ? ": " + o + " da mandare" : altroFermo ? ": qualcosa da mandare" : "";
    let m = "";
    if (memoriaRotta) m = memoriaRotta;
    else if (rifiutati) m = (rifiutati === 1 ? "1 ordine non accettato" : rifiutati + " ordini non accettati") + " dal database: resta" + (rifiutati === 1 ? "" : "no") + " su questo apparecchio.";
    else if (schedeRifiutate) m = "Una scheda cliente non è stata accettata dal database.";
    else if (modo === "solo-qui") m = "Si salva solo su questo apparecchio: il database non è ancora installato.";
    else if (modo === "scollegato") m = "Si salva solo su questo apparecchio: non è collegato. " + (perche || "Collegalo da Presenze Dodi.");
    else if (modo === "senza-rete") m = (perche ? "Il database ha un problema (" + perche + ")" : "Senza internet") + coda + ".";
    else if (Math.abs(scarto) > 120000) m = "L'orologio di questo apparecchio è " + (min > 0 ? "indietro" : "avanti") + " di " + Math.abs(min) + " minuti.";
    return { ok: !m, modo: modo, messaggio: m, inAttesa: ordiniFermi + altroFermo, rifiutati: rifiutati, posto: posto };
  }
  function diStato() { const s = JSON.stringify(stato()); if (s !== ultimoDetto) { ultimoDetto = s; avvisa("rete", stato()); } }
  function cambia(m, p) { modo = m; perche = p || ""; diStato(); }
  async function contaCoda() {
    const c = await lavora("readonly", async T => [await T.conta("ordini", "coda"), await T.conta("clienti", "coda") + await T.conta("finiti", "coda"), await T.conta("ordini", "rifiuto"), await T.conta("clienti", "rifiuto")]);
    ordiniFermi = c[0]; altroFermo = c[1]; rifiutati = c[2]; schedeRifiutate = c[3]; diStato();
  }

  // ---------- parlare col database ----------
  function segreto() { try { return root.localStorage.getItem("timbro_segreto"); } catch (e) { return null; } }
  function guaio(tipo, messaggio, codice) { const e = new Error(messaggio || tipo); e.tipo = tipo; e.codice = codice || ""; return e; }
  async function api(nome, args, tempo) {
    const c = new AbortController(), sveglia = setTimeout(() => c.abort(), tempo || 8000);
    let res, t, j;
    try {
      res = await root.fetch(INDIRIZZO + nome, { method: "POST", cache: "no-store", signal: c.signal, headers: { "Content-Type": "application/json", apikey: CHIAVE, Authorization: "Bearer " + CHIAVE }, body: JSON.stringify(Object.assign({ p_segreto: segreto() }, args)) });
      t = await res.text(); j = t ? JSON.parse(t) : null;             // il wifi di un albergo risponde «200» con una pagina sua: non è il database
    } catch (e) { throw guaio("rete"); } finally { clearTimeout(sveglia); }
    if (res.ok) return j;
    if (j && (j.hint === "NON_AUTORIZZATO" || j.hint === "RUOLO")) throw guaio("segreto", j.message, j.hint);
    if (res.status === 404 || res.status === 401 || res.status === 403) throw guaio("manca");     // funzioni non installate, o spente dal titolare
    if (res.status >= 500 || res.status === 408 || res.status === 429 || !j) throw guaio("rete");
    throw guaio("errore", j.message, j.hint);
  }

  let opzioni = { prova: true }, collegato = false, inGiro = null, ancora = false, sveglia = null, cadute = 0, lavagnaPresa = 0, ultimaChiamata = 0, forzaLavagna = false, ioSono = "", ultimaPulizia = "";
  function dopo(ms) { clearTimeout(sveglia); sveglia = setTimeout(giro, ms); }
  function ritmo() {                       // svelto dalle 11 alle 15 e dalle 17 all'una, perché chi chiama deve comparire mentre squilla; se no piano: il traffico del database non è infinito
    if (opzioni.ogni) return opzioni.ogni;      // solo per le prove
    if (root.document && root.document.hidden) return OGNI_NASCOSTA;
    const h = aRoma(adesso()).ore; return h >= 17 || h < 1 || (h >= 11 && h < 15) ? OGNI : OGNI_CHIUSO;
  }
  function giro() {                        // manda quello che aspetta, poi chiede le novità. Uno alla volta
    if (inGiro) { ancora = true; return inGiro; }
    clearTimeout(sveglia);
    inGiro = unGiro().then(null, e => { cambia("senza-rete"); dopo(ATTESE[ATTESE.length - 1]); if (root.console) root.console.warn("DodiDati", e); }).then(() => { inGiro = null; if (ancora) { ancora = false; if (modo === "rete") giro(); } });
    return inGiro;
  }
  async function unGiro() {
    if (!segreto()) { collegato = false; cambia("scollegato"); return dopo(10000); }
    try {
      if (!collegato) await collega();
      await mandaClienti(); await mandaOrdini(); await mandaFiniti(); await prendiNovita();
      cadute = 0; cambia("rete"); dopo(ritmo());
      if (ultimaPulizia !== oggi()) await pulizie();
    } catch (e) {
      if (!e.tipo) throw e;
      collegato = false;
      if (e.tipo === "manca") { cambia("solo-qui"); dopo(60000); }
      else if (e.tipo === "segreto") { cambia("scollegato", e.message); dopo(60000); }
      else { cambia("senza-rete", e.tipo === "errore" ? e.message : ""); dopo(ATTESE[Math.min(cadute++, ATTESE.length - 1)]); }
    }
  }
  function schermoGrande() { const s = root.screen || {}; return Math.min(s.width || 0, s.height || 0) >= 700; }
  async function collega() {
    const t0 = Date.now(), r = await api("cassa_apri", { p_apparecchio: ioSono, p_grande: schermoGrande() });
    if (!r || !r.ok) throw guaio("rete");
    scarto = Date.parse(r.adesso) - (t0 + Date.now()) / 2;
    await lavora("readwrite", async T => {
      const v = await varie(T, "rete");
      if (v.nascita && v.nascita !== r.nascita) {                     // il database è stato rifatto: gli si ridà quello che c'è qui (oggi e ieri)
        for (const o of await T.tutti("ordini")) if (o.base) { o.base = null; o.campi = null; if (!o.coda) { o.coda = await prossimaCoda(T); o.invio = nuovoId(); } await mettiOrdine(T, o); }
      }
      if (v.nascita !== r.nascita) v.passo = 0;
      v.nascita = r.nascita; v.posto = r.posto; v.ultimo = { giorno: r.giorno, n: r.ultimo_numero }; posto = r.posto;
      await T.metti("varie", v);
    });
    collegato = true; await contaCoda();
  }

  async function mandaOrdini() {
    for (let quanti = LOTTO; ;) {
      const lotto = await lavora("readonly", T => T.inCoda("ordini", quanti)); if (!lotto.length) return;
      let esiti;
      try {
        const r = await api("cassa_salva", { p_apparecchio: ioSono, p_invii: lotto.map(x => ({ invio: x.invio, base: x.base || null, campi: x.campi, ordine: x.doc })) }, 15000);
        esiti = r && r.esiti; if (!esiti || esiti.length !== lotto.length) throw guaio("rete");
      } catch (e) {
        if (e.tipo !== "errore") throw e;
        if (lotto.length > 1) { quanti = 1; continue; }              // uno di questi fa rifiutare tutto il pacco: si cerca quale, uno alla volta
        esiti = [{ ok: false, errore: e.message }]; quanti = LOTTO;
      }
      const toccati = await lavora("readwrite", async T => { const l = []; for (let i = 0; i < lotto.length; i++) if (await arrivato(T, lotto[i], esiti[i])) l.push(lotto[i].id); return l; });
      await contaCoda(); if (toccati.length) dillo("ordini", { ids: toccati, da: "rete" });
    }
  }
  // il database ha risposto su un ordine: «foto» è com'era quando è partito
  async function arrivato(T, foto, e) {
    const x = await T.uno("ordini", foto.id); if (!x) return false;
    if (!x.coda && (x.base || 0) >= e.versione) return false;       // l'ha già sistemato un'altra pagina aperta su questo apparecchio
    if (!e.ok) { if (x.invio === foto.invio) { x.rifiuto = testo(e.errore, 200) || "rifiutato"; delete x.coda; await mettiOrdine(T, x); } return true; }
    delete x.rifiuto;
    const mio = foto.doc.cliente || {}, server = e.ordine || Object.assign({}, foto.doc, { cliente: Object.assign({}, mio, { id: e.cliente_id }) }), prima = firma(Object.assign({}, x.doc, { modificato: "" }));
    if (mio.id && e.cliente_id && mio.id !== e.cliente_id) await stessaPersona(T, mio.id, e.cliente_id);
    if (x.invio === foto.invio) { ricorda(x, x.doc); x.doc = server; delete x.coda; x.campi = null; x.invio = null; }
    else { const mie = diversi(foto.doc, x.doc); ricorda(x, x.doc); x.doc = applica(server, x.doc, mie, true); x.campi = mie; }      // cambiato di nuovo mentre viaggiava: resta in coda solo il resto
    x.base = e.versione;
    const cambiato = prima !== firma(Object.assign({}, x.doc, { modificato: "" })); if (cambiato) x.doc.modificato = istante();
    await mettiOrdine(T, x); return cambiato;
  }
  function ricorda(x, doc) { x.prima = (x.prima || []).concat([{ m: doc.modificato || "", doc: doc }]).slice(-8); }     // le ultime versioni: servono a capire cosa ha cambiato davvero chi salva un ordine tenuto aperto da un po'
  async function stessaPersona(T, vecchio, giusto) {
    const a = await varie(T, "alias"); a.di = a.di || {}; a.di[vecchio] = giusto; await T.metti("varie", a);
    const c = await T.uno("clienti", vecchio); if (c) { await T.togli("clienti", vecchio); if (!(await T.uno("clienti", giusto))) { c.id = giusto; if (c.dati) c.dati.id = giusto; await T.metti("clienti", c); } }
    for (const o of await T.ordiniPer("di", vecchio)) { o.doc.cliente.id = giusto; await mettiOrdine(T, o); }
  }
  async function idVero(T, id) { const a = await varie(T, "alias"); return (a.di && a.di[id]) || id; }

  async function prendiNovita() {
    const conLavagna = forzaLavagna || Date.now() - lavagnaPresa > LAVAGNA_OGNI;
    for (let altri = true; altri;) {
      const v = await lavora("readonly", T => varie(T, "rete")), r = await api("cassa_novita", { p_dopo: v.passo || 0, p_lavagna: conLavagna });
      if (!r || !r.ordini) throw guaio("rete");
      scarto = Math.abs(Date.parse(r.adesso) - Date.now()) > 90000 ? Date.parse(r.adesso) - Date.now() : 0;
      const esito = await lavora("readwrite", async T => {
        const ids = []; let finiti = false;
        for (const n of r.ordini) {
          const id = n.dati.id; let x = await T.uno("ordini", id);
          if (x && (x.base || 0) >= n.versione) continue;
          if (!x) x = { id: id, doc: n.dati };
          else {
            const prima = x.doc; ricorda(x, x.doc);
            if (x.coda || x.rifiuto) { const mie = x.campi || diversi(n.dati, x.doc); x.doc = applica(n.dati, x.doc, mie, true); x.campi = mie; if (!mie.length) { delete x.coda; x.campi = null; x.invio = null; } } else x.doc = n.dati;
            if (firma(Object.assign({}, prima, { modificato: "" })) === firma(Object.assign({}, x.doc, { modificato: "" }))) { x.base = n.versione; await mettiOrdine(T, x); continue; }
          }
          x.base = n.versione; x.doc.modificato = istante(); await mettiOrdine(T, x); ids.push(id);
        }
        for (const f of r.finiti || []) { const id = r.giorno + "|" + f.nome, c = await T.uno("finiti", id); if (c && Date.parse(c.quando) >= Date.parse(f.quando)) continue; if (!c || c.attivo !== f.attivo) finiti = true; await T.metti("finiti", { id: id, giorno: r.giorno, nome: f.nome, attivo: f.attivo, quando: f.quando }); }
        // chi è stato cancellato dal titolare (o da solo dopo 24 mesi) si dimentica anche qui: scheda, nome sugli ordini e versioni di prima
        const w = await varie(T, "rete"), nuovi = (r.dimenticati || []).filter(id => (w.dimenticati || []).indexOf(id) < 0);
        if (nuovi.length) {
          const eraSuo = d => d.cliente && nuovi.indexOf(d.cliente.id) >= 0;
          for (const id of nuovi) await T.togli("clienti", id);
          for (const x of await T.tutti("ordini")) if (!x.coda && (eraSuo(x.doc) || (x.prima || []).some(p => eraSuo(p.doc)))) { if (eraSuo(x.doc)) { x.doc.cliente = { id: null, nome: "", telefono: "" }; x.doc.nota = ""; x.doc.modificato = istante(); ids.push(x.id); } x.prima = []; await mettiOrdine(T, x); }
        }
        w.dimenticati = r.dimenticati || []; w.passo = Math.max(w.passo || 0, r.passo || 0); if (r.lavagna) w.lavagna = { giorno: r.giorno, ore: r.lavagna }; if (r.chiamata) w.chiamata = r.chiamata.id; await T.metti("varie", w);
        return { ids: ids, finiti: finiti };
      });
      if (conLavagna) { lavagnaPresa = Date.now(); forzaLavagna = false; }
      if (r.ordini.length) await contaCoda();
      if (esito.ids.length) dillo("ordini", { ids: esito.ids, da: "rete" }); if (esito.finiti) dillo("finiti", null);
      if (r.chiamata && r.chiamata.id > ultimaChiamata) { ultimaChiamata = r.chiamata.id; avvisa("chiamata", { telefono: r.chiamata.telefono, cliente: r.chiamata.cliente, quando: r.chiamata.quando }); }
      altri = !!r.altri;
    }
  }

  // Quello che è già arrivato nel database resta qui solo oggi e ieri. Quello che non è ancora partito resta finché serve.
  async function pulizie() {
    const ieri = giornoPrima(oggi()), vecchio = Date.now() - 2 * GIORNO;
    await lavora("readwrite", async T => {
      for (const o of await T.tutti("ordini")) if (o.giorno < ieri && !o.coda && !o.rifiuto) await T.togli("ordini", o.id);
      for (const c of await T.tutti("clienti")) if (!c.coda && !c.rifiuto && (c.visto || 0) < vecchio) await T.togli("clienti", c.id);
      for (const f of await T.tutti("finiti")) if (f.giorno < oggi() && !f.coda) await T.togli("finiti", f.id);
      await T.togli("varie", "alias");       // gli identificativi vecchi li sa anche il database
    });
    ultimaPulizia = oggi();
  }

  // ---------- quello che chiama la schermata ----------
  let aperto = null;
  function apri(o) {
    if (aperto) return aperto;
    opzioni = Object.assign(opzioni, o || {}); if (opzioni.indirizzo) INDIRIZZO = opzioni.indirizzo;      // «indirizzo» serve solo alle prove
    aperto = (async () => {
      await riprendiScorta().catch(() => {});
      await lavora("readwrite", async T => {
        const io = await varie(T, "io"); if (!io.chi) { io.chi = nuovoId(); await T.metti("varie", io); } ioSono = io.chi;
        const v = await varie(T, "rete"); if (v.posto !== undefined) posto = v.posto; ultimaChiamata = v.chiamata || 0;
        for (const n of ["ordini", "clienti"]) for (const x of await T.tutti(n)) if (x.rifiuto) { delete x.rifiuto; x.coda = await prossimaCoda(T); x.invio = nuovoId(); await T.metti(n, x); }      // i rifiutati si riprovano a ogni apertura
      });
      await pulizie(); await contaCoda();
      if (root.navigator && root.navigator.storage && root.navigator.storage.persist) root.navigator.storage.persist().catch(() => {});
      if (root.addEventListener) root.addEventListener("online", () => { cadute = 0; giro(); });
      if (root.document) root.document.addEventListener("visibilitychange", () => { if (!root.document.hidden) giro(); });
      giro();
      return stato();
    })();
    return aperto;
  }
  function pronto() { return aperto || apri(); }

  async function salvaOrdine(ordine) {
    if (!ordine || typeof ordine !== "object") throw guaio("errore", "Nessun ordine da salvare.", "FORMA");
    await pronto();
    const dato = copia(ordine); dato.id = dato.id ? idGiusto(dato.id) : nuovoId();
    const doc = await lavora("readwrite", async T => {
      const x = (await T.uno("ordini", dato.id)) || null; let d, campi;
      if (x) {
        // cosa ha cambiato davvero chi salva: rispetto alla versione che aveva in mano, non a quella di adesso
        const segno = dato.modificato || ""; let base = x.doc; if (x.doc.modificato !== segno) for (const p of x.prima || []) if (p.m === segno) base = p.doc;
        campi = diversi(base, dato); d = applica(x.doc, dato, campi);
      } else { d = Object.assign({}, dato); campi = null; }
      raddrizza(d); d.prova = opzioni.prova !== false || d.prova === true; const tel = numero(d.cliente.telefono);
      if (VERI[d.stato]) {
        if (!d.numero) d.numero = await prossimoNumero(T, d.giorno);
        if (d.voce) d.voce = Object.assign({}, d.voce, { sentito: "" });       // confermato: le parole sentite si dimenticano
        d.cliente.id = await diChi(T, d.cliente.id, tel, d.cliente.nome);
      }
      const y = x || { id: d.id, base: null };
      if (x) { ricorda(y, x.doc); campi = unione(y.base ? y.campi : null, diversi(x.doc, d)); }
      ricorda(y, dato);
      d.modificato = istante(); y.doc = d; delete y.rifiuto;
      // in rete vanno gli ordini confermati (e quello che gli succede dopo). «Aperto» e «sospeso» restano qui
      if (y.base || d.numero) { if (!x || campi.length || y.coda) { y.campi = y.base ? campi : null; y.invio = nuovoId(); if (!y.coda) y.coda = await prossimaCoda(T); } }
      await mettiOrdine(T, y); return d;
    });
    await contaCoda(); dillo("ordini", { ids: [doc.id], da: "qui" }); if (ordiniFermi) giro();
    return copia(doc);
  }
  // il numero della giornata: la cassa da 1, il palmare da 501
  async function prossimoNumero(T, giorno) {
    const v = await varie(T, "rete"), p = v.posto !== undefined ? v.posto : schermoGrande() ? 0 : 1; let n = p * PER_POSTO;
    if (v.ultimo && v.ultimo.giorno === giorno && v.ultimo.n > n && v.ultimo.n < n + PER_POSTO) n = v.ultimo.n;
    for (const o of await T.ordiniPer("giorno", giorno)) if (o.doc.numero > n && o.doc.numero <= p * PER_POSTO + PER_POSTO) n = o.doc.numero;
    return n + 1;
  }
  // di chi è, con quello che si sa qui: il numero comanda; senza numero vale la scheda scelta; col solo nome nessuna scheda
  async function diChi(T, id, tel, nome) {
    if (id) id = await idVero(T, id);
    if (!tel) return id;
    const suo = await delNumero(T, tel); if (suo) return suo.id;
    const c = (id && (await T.uno("clienti", id))) || { id: id || nuovoId(), nome: nomeScheda(nome), secondoNome: "", telefoni: [], nota: "" };
    c.telefoni = unione(c.telefoni, [tel]); c.visto = Date.now(); await T.metti("clienti", c); return c.id;
  }
  function daOrdini(l) {                   // una scheda ricavata dagli ordini, quando non c'è altro
    if (!l.length) return null; const c = l[0].doc.cliente, tel = []; l.forEach(o => { const t = numero(o.doc.cliente.telefono); if (t && tel.indexOf(t) < 0) tel.push(t); });
    return { id: c.id, nome: nomeScheda(c.nome), secondoNome: "", telefoni: tel, nota: "" };
  }
  async function delNumero(T, tel) { const c = (await T.tutti("clienti")).filter(k => k.telefoni.indexOf(tel) >= 0)[0]; return c || daOrdini((await T.ordiniPer("tel", tel)).filter(o => o.di)); }
  async function perId(T, id) { return (await T.uno("clienti", id)) || daOrdini(await T.ordiniPer("di", id)); }
  // tutti i clienti che conosce questo apparecchio, ognuno coi suoi ordini: quelli cercati o salvati da poco e quelli degli ordini che ha
  async function conosciuti(T) {
    const per = {}; (await T.tutti("clienti")).forEach(c => { per[c.id] = { c: c, l: [] }; });
    (await T.tutti("ordini")).forEach(o => { if (o.di) (per[o.di] = per[o.di] || { c: null, l: [] }).l.push(o); });
    return Object.keys(per).map(k => ({ c: per[k].c || daOrdini(per[k].l), o: per[k].l.map(x => x.doc).sort(piuNuovo) }));
  }
  function piuNuovo(a, b) { return a.giorno === b.giorno ? (a.creato < b.creato ? 1 : -1) : a.giorno < b.giorno ? 1 : -1; }
  function vista(c, ordini) {              // la stessa forma di cassa.cliente_cassa
    const u = ordini[0]; const qui = u ? { giorno: u.giorno, ora: u.ora || "", testo: inBreve(u.righe) } : null, prima = c.ultimo || null;
    return { id: c.id, nome: c.nome || "", secondoNome: c.secondoNome || "", telefono: c.telefoni[0] || "", telefoni: c.telefoni.slice(), nota: c.nota || "", ultimo: qui && (!prima || prima.giorno <= qui.giorno) ? qui : prima, nonRitirati: Math.max(c.nonRitirati || 0, ordini.filter(o => o.stato === "non_ritirato").length) };
  }
  async function suoi(T, id) { return (await T.ordiniPer("di", id)).map(o => o.doc).sort(piuNuovo); }

  async function ordiniDelGiorno(giorno) {
    await pronto(); const l = await lavora("readonly", T => T.ordiniPer("giorno", giorno || oggi()));
    return l.map(o => copia(o.doc)).sort((a, b) => (a.numero || 1e9) - (b.numero || 1e9) || (a.creato < b.creato ? -1 : 1));
  }

  function inRete() { return modo === "rete" && !!segreto(); }
  async function cercaClienti(q) {
    await pronto(); const tel = numero(q && q.telefono), nome = tel ? "" : semplice(q && q.nome); if (!tel && nome.length < 2) return [];
    const qui = await lavora("readonly", async T => {
      if (tel) { const c = await delNumero(T, tel); return c ? [vista(c, await suoi(T, c.id))] : []; }
      const parole = nome.split(" ");
      return (await conosciuti(T)).filter(k => parole.every(p => (" " + semplice(k.c.nome + " " + (k.c.secondoNome || ""))).indexOf(" " + p) >= 0)).map(k => vista(k.c, k.o)).sort((a, b) => { const x = (a.ultimo || {}).giorno || "", y = (b.ultimo || {}).giorno || ""; return x === y ? 0 : x > y ? -1 : 1; }).slice(0, 5);
    });
    if (!inRete()) return qui;
    let r; try { r = await api("cassa_cerca", { p_telefono: tel || null, p_nome: nome || null }, 2500); } catch (e) { return qui; }      // rete lenta: si usa quello che si sa
    r = r || [];
    if (r.length) await lavora("readwrite", async T => { for (const c of r) { const x = await T.uno("clienti", c.id); if (!x || !x.coda) await T.metti("clienti", Object.assign({}, c, { visto: Date.now() })); } });
    return r.concat(qui.filter(c => !r.some(x => x.id === c.id || x.telefoni.some(t => c.telefoni.indexOf(t) >= 0)))).slice(0, 5);
  }

  async function schedaCliente(id) {
    await pronto(); if (!id) return { cliente: null, ultimi: [], solito: null, nonRitirati: [] };
    const qui = await lavora("readonly", async T => {
      const vero = await idVero(T, id), c = await perId(T, vero), l = await T.ordiniPer("di", vero), o = l.map(x => x.doc).sort(piuNuovo), fermi = l.filter(x => x.coda && !x.base).map(x => x.doc).sort(piuNuovo);
      return { fermi: fermi, scheda: { cliente: c ? vista(c, o) : null, ultimi: o.slice(0, 5).map(perLaCassa), solito: solito(o), nonRitirati: o.filter(x => x.stato === "non_ritirato").slice(0, 5).map(x => ({ giorno: x.giorno, ora: x.ora || "" })) } };
    });
    if (!inRete()) return qui.scheda;
    let r; try { r = await api("cassa_scheda", { p_id: ID.test(String(id)) ? id : null }, 2500); } catch (e) { return qui.scheda; }
    if (!r || !r.cliente) return qui.scheda;
    r.ultimi = qui.fermi.map(perLaCassa).concat(r.ultimi).slice(0, 5);        // quelli non ancora partiti il database non li sa
    return r;
  }

  async function salvaCliente(c) {
    await pronto(); c = c || {};
    const dati = {}, tel = numero(c.telefono); [["nome", 60], ["secondoNome", 60], ["nota", 120]].forEach(k => { if (c[k[0]] !== undefined && c[k[0]] !== null) dati[k[0]] = testo(c[k[0]], k[1]); });
    if (salute(dati.nome) || salute(dati.secondoNome) || salute(dati.nota)) throw guaio("errore", "Allergie e malattie non si scrivono nella scheda: vanno nella nota dell'ordine.", "SALUTE");
    if (!tel && testo(c.telefono, 30)) throw guaio("errore", "Il numero non è giusto: controlla le cifre.", "NUMERO");
    if (tel) dati.telefono = tel;
    const id = await lavora("readwrite", async T => {
      const dato = c.id ? await idVero(T, c.id) : null, suo = tel ? await delNumero(T, tel) : null, mio = dato ? await perId(T, dato) : null;
      if (!mio && !suo && !dato && !dati.nome && !tel) throw guaio("errore", "Serve il nome o il numero.", "FORMA");
      const x = Object.assign({ secondoNome: "", nota: "" }, mio || suo || { id: dato || nuovoId(), nome: "", telefoni: [] });
      if (dati.nome && (mio || !suo || !x.nome)) x.nome = dati.nome; if (dati.secondoNome !== undefined) x.secondoNome = dati.secondoNome; if (dati.nota !== undefined && (mio || !suo || dati.nota)) x.nota = dati.nota;
      if (tel && !suo) x.telefoni = unione(x.telefoni, [tel]);
      x.dati = Object.assign({}, x.dati, dati, { id: x.id }); x.visto = Date.now(); x.coda = x.coda || await prossimaCoda(T); x.invio = nuovoId(); delete x.rifiuto;
      await T.metti("clienti", x); return x.id;
    });
    await contaCoda(); let extra = null;
    if (inRete()) { try { extra = await Promise.race([mandaClienti(id), new Promise(k => setTimeout(k, 3000))]); } catch (e) { if (e.tipo === "errore") throw e; } } else giro();
    const v = await lavora("readonly", async T => { const vero = await idVero(T, id), x = await perId(T, vero); return x ? vista(x, await suoi(T, vero)) : null; });
    if (v && extra) v.numeroDi = extra; return v;
  }
  // «atteso» è la scheda che la schermata sta aspettando: se il database la rifiuta, l'errore torna a lei
  async function mandaClienti(atteso) {
    let preso = null;
    for (const x of await lavora("readonly", T => T.inCoda("clienti"))) {
      let r = null, no = null;
      try { r = await api("cassa_cliente_salva", { p_dati: x.dati }); if (!r || !r.cliente) throw guaio("rete"); } catch (e) { if (e.tipo !== "errore") throw e; no = e; }
      await lavora("readwrite", async T => {
        const c = await T.uno("clienti", x.id); if (!c) return;
        if (no) { if (atteso === x.id) await T.togli("clienti", x.id); else { c.rifiuto = testo(no.message, 200); delete c.coda; await T.metti("clienti", c); } return; }
        const giusto = Object.assign({}, r.cliente, { visto: Date.now() }); if (c.invio !== x.invio) { giusto.coda = c.coda; giusto.invio = c.invio; giusto.dati = Object.assign({}, c.dati, { id: giusto.id }); }
        if (r.cliente.id !== x.id) await stessaPersona(T, x.id, r.cliente.id);
        await T.metti("clienti", giusto);
      });
      if (atteso === x.id) { preso = r && r.numeroDi; if (no) { await contaCoda(); throw no; } }
    }
    await contaCoda(); return preso;
  }

  async function carico(giorno) {
    await pronto(); const g = giorno || oggi(), somma = {}, v = await lavora("readonly", async T => [await T.ordiniPer("giorno", g), await varie(T, "rete")]);
    function metti(ora, q) { if (!q.pizze && !q.burger) return; const s = somma[ora] = somma[ora] || { pizze: 0, burger: 0 }; s.pizze += q.pizze; s.burger += q.burger; }
    v[0].forEach(o => { if (VERI[o.doc.stato]) metti(quarto(o.doc.ora, o.doc.creato), pezzi(o.doc.righe)); });
    let lav = v[1].lavagna && v[1].lavagna.giorno === g ? v[1].lavagna.ore : null;           // quello che c'è solo sulla Lavagna, com'era l'ultima volta che c'era la rete
    if (!lav && g !== oggi() && inRete()) { try { lav = (await api("cassa_carico", { p_giorno: g }, 2500)).lavagna; } catch (e) { lav = null; } }
    Object.keys(lav || {}).forEach(k => metti(k, lav[k]));
    return Object.keys(somma).sort().reduce((o, k) => { o[k] = somma[k]; return o; }, {});
  }

  async function finiti() { await pronto(); const g = oggi(), l = await lavora("readonly", T => T.tutti("finiti")); return l.filter(f => f.giorno === g && f.attivo).map(f => f.nome).sort(); }
  async function segna(nome, attivo) {
    await pronto(); const n = testo(nome, 60).toUpperCase(), g = oggi(); if (!n) return finiti();
    await lavora("readwrite", async T => T.metti("finiti", { id: g + "|" + n, giorno: g, nome: n, attivo: attivo, quando: iso(adesso()), coda: await prossimaCoda(T) }));
    await contaCoda(); dillo("finiti", null); giro(); return finiti();
  }
  async function mandaFiniti() {
    for (const f of await lavora("readonly", T => T.inCoda("finiti"))) {
      try { await api("cassa_finito", { p_nome: f.nome, p_attivo: f.attivo, p_quando: f.quando }); } catch (e) { if (e.tipo !== "errore") throw e; }
      await lavora("readwrite", async T => { const x = await T.uno("finiti", f.id); if (x && x.coda === f.coda) { delete x.coda; await T.metti("finiti", x); } });
    }
    await contaCoda();
  }

  // lo stesso collegamento di Presenze e HACCP: un codice usa e getta diventa il segreto di questo apparecchio
  async function collegaCon(codice, nome) {
    await pronto();
    const r = await api("attiva", { p_segreto: undefined, p_codice: testo(codice, 40), p_nome: testo(nome, 60) || (schermoGrande() ? "Cassa nuova" : "Palmare"), p_piattaforma: "web" });
    if (!r || !r.ok) throw guaio("errore", (r && r.errore) || "Il codice non va bene.", "CODICE");
    root.localStorage.setItem("timbro_segreto", r.segreto); collegato = false; await API.riprova(); return stato();
  }

  const API = {
    versione: VERSIONE, apri: apri, salvaOrdine: salvaOrdine, ordiniDelGiorno: ordiniDelGiorno, cercaClienti: cercaClienti, schedaCliente: schedaCliente, salvaCliente: salvaCliente, carico: carico,
    collega: collegaCon, finiti: finiti, segnaFinito: n => segna(n, true), togliFinito: n => segna(n, false), quando: quando, stato: stato, oggi: oggi, nuovoId: nuovoId, numero: numero, mostraNumero: mostraNumero,
    rifiutati: async () => { await pronto(); return (await lavora("readonly", T => T.tutti("ordini"))).filter(o => o.rifiuto).map(o => ({ id: o.id, numero: o.doc.numero, giorno: o.giorno, nome: (o.doc.cliente || {}).nome || "", motivo: o.rifiuto })); },
    riprova: tutto => { cadute = 0; if (tutto) forzaLavagna = true; return pronto().then(giro).then(() => inGiro || null); },
    parole: { testo: testo, semplice: semplice, salute: salute, nomeScheda: nomeScheda, inBreve: inBreve, quarto: quarto, pezzi: pezzi, diversi: diversi, applica: applica }
  };
  root.DodiDati = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
