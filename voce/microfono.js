/* Microfono Dodi: lo usano le due pagine della voce (controllo e prova comanda).
   Chiede il microfono nel modo che funziona su questo apparecchio e si ricorda quale.

   Perché serve (trovato il 28/12/2026 sulla cassa, Sunmi T2s Lite, Android 9, Chrome 125, microfono USB):
   - modo «grezzo» (senza filtri): Chrome su Android registra dal microfono interno. Sulla cassa quello interno non c'è:
     silenzio, anche con il microfono USB attaccato e funzionante.
   - modo «normale» (con la cancellazione dell'eco): Android usa il microfono USB, se c'è. «eco» è lo stesso senza gli altri
     due filtri (rumore e volume).
   - un microfono USB che ha anche la presa per le cuffie, Chrome su Android lo chiama «Wired headset», non «USB audio».
   - Android 9 fa ascoltare una pagina sola alla volta: se un'altra scheda tiene aperto il microfono, la seconda resta sorda.
     Per questo ogni pagina, prima di aprirlo, chiede alle altre di lasciarlo. */
(function () {
  "use strict";
  var CHIAVE = "dodi-voce-mic";
  var IO = Math.random().toString(36).slice(2) + Date.now().toString(36);
  var ANDROID = /Android/i.test(navigator.userAgent || "");
  var canale = null, altroOccupa = false;
  var M = { android: ANDROID, inUso: null, lascia: null };   // inUso(): la pagina lo sta usando per davvero? · lascia(): mollalo

  try { canale = new BroadcastChannel("dodi-voce-mic"); } catch (e) {}
  if (canale) canale.onmessage = function (ev) {
    var m = ev.data || {};
    if (!m.chi || m.chi === IO) return;
    if (m.cosa === "libera") {
      if (M.inUso && M.inUso()) canale.postMessage({ chi: IO, cosa: "occupato" });
      else if (M.lascia) M.lascia();
    } else if (m.cosa === "occupato") altroOccupa = true;
  };

  // chiede alle altre pagine di lasciare il microfono; risponde false se una lo sta usando per una telefonata
  M.chiedi = function () {
    altroOccupa = false;
    if (!canale) return Promise.resolve(true);
    try { canale.postMessage({ chi: IO, cosa: "libera" }); } catch (e) { return Promise.resolve(true); }
    return new Promise(function (ok) { setTimeout(function () { ok(!altroOccupa); }, 300); });
  };

  M.richiesta = function (modo, id) {
    var a = modo === "grezzo" ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } :
      modo === "eco" ? { echoCancellation: true, noiseSuppression: false, autoGainControl: false } : {};
    if (id) a.deviceId = { exact: id };
    return { audio: (modo !== "normale" || id) ? a : true, video: false };
  };

  M.ingressi = function () {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return Promise.resolve([]);
    return navigator.mediaDevices.enumerateDevices().then(function (ds) {
      var lista = [], visti = {};
      ds.forEach(function (d) {
        if (d.kind !== "audioinput" || d.deviceId === "communications" || visti[d.deviceId]) return;
        visti[d.deviceId] = 1;
        lista.push({ id: d.deviceId, nome: d.label || "" });
      });
      return lista;
    }).catch(function () { return []; });
  };
  // il microfono attaccato col cavo, se c'è
  M.usb = function (lista) { for (var k = 0; k < lista.length; k++) if (/usb|wired|cuffi|auricolar/i.test(lista[k].nome)) return lista[k]; return null; };

  M.ricordo = function () {
    try { var r = JSON.parse(localStorage.getItem(CHIAVE) || "null"); return r && (r.modo === "grezzo" || r.modo === "normale" || r.modo === "eco") ? r : null; } catch (e) { return null; }
  };
  M.ricorda = function (modo, scelto, usb) {
    try { localStorage.setItem(CHIAVE, JSON.stringify({ modo: modo, scelto: scelto || "", usb: !!usb })); } catch (e) {}
  };

  // i modi da provare, dal più probabile: prima quello che ha funzionato l'ultima volta
  M.scelte = function (lista) {
    var out = [], r = M.ricordo(), usb = M.usb(lista);
    function metti(modo, id, nome, fidato) {
      for (var k = 0; k < out.length; k++) if (out[k].modo === modo && out[k].id === id) return;
      out.push({ modo: modo, id: id, nome: nome, fidato: !!fidato, massimo: null, blocchi: 0 });
    }
    // (un ricordo preso senza USB non vale più se adesso l'USB c'è, e viceversa)
    if (r && !!r.usb === !!usb) {
      var id = "";
      if (r.scelto) lista.forEach(function (x) { if (x.nome === r.scelto) id = x.id; });
      if (!r.scelto || id) metti(r.modo, id, r.scelto, true);
    }
    if (ANDROID && usb) { metti("normale", "", ""); metti("eco", usb.id, usb.nome); metti("normale", usb.id, usb.nome); metti("grezzo", usb.id, usb.nome); metti("grezzo", "", ""); }
    else { metti("grezzo", "", ""); metti("normale", "", ""); }
    return out;
  };

  window.DodiMic = M;
})();
