// Rimonta il motore: prende vosk.wat (il wasm di oggi scritto in chiaro), cambia SOLO la funzione che moltiplica le matrici, e rifà vosk.js uguale in tutto il resto.
const fs = require('fs'), W = '/tmp/lab/wasm/';
const wabt = () => require(W + 'w/node_modules/wabt')();
exports.FN = 1912;
let righe = null;
exports.funzione = function (n) { righe = righe || fs.readFileSync(W + 'vosk.wat', 'utf8').split('\n'); const a = righe.findIndex((x) => x.startsWith('  (func (;' + n + ';)')), b = righe.findIndex((x, i) => i > a && x.startsWith('  (func (;' + (n + 1) + ';)')); return { a, b, testo: righe.slice(a, b) }; };
exports.cambia = function (n, nuovo) { const f = exports.funzione(n); return righe.slice(0, f.a).concat(nuovo, righe.slice(f.b)).join('\n'); };
exports.wasm = async function (wat) { const w = await wabt(), m = w.parseWat('v.wat', wat, { simd: true, relaxed_simd: true }); m.validate({ simd: true, relaxed_simd: true }); return Buffer.from(m.toBinary({ write_debug_names: false }).buffer); };
exports.incorpora = function (wasm, dove, aggiusta) {
  let w = fs.readFileSync(W + 'worker.js', 'utf8'), v = fs.readFileSync(W + 'vosk.js', 'utf8');
  const i = w.indexOf('AGFzbQE'), j = w.indexOf('"', i), vecchio = Buffer.from(fs.readFileSync(W + 'worker.js')).toString('base64');
  if (v.split(vecchio).length !== 2) throw new Error('il lavoratore non si ritrova dentro vosk.js');
  w = w.slice(0, i) + wasm.toString('base64') + w.slice(j); if (aggiusta) w = aggiusta(w);
  fs.writeFileSync(dove, v.split(vecchio).join(Buffer.from(w, 'utf8').toString('base64')));
};
