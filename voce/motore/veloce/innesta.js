// innesta.js <nome>: mette il nocciolo nuovo al posto della funzione 1912; quella di prima resta in fondo, per i casi che il nuovo non fa
const M = require('./monta.js'), fs = require('fs'), N = process.argv[2], D = '/tmp/lab/wasm/v-' + N;
(async () => {
  const wabt = await require('/tmp/lab/wasm/w/node_modules/wabt')(), k = wabt.readWasm(fs.readFileSync('k-' + N + '.wasm'), { readDebugNames: false, simd: true, relaxed_simd: true });
  const t = k.toText({ foldExprs: false, inlineExport: false }).split('\n'), funzioni = t.map((x, i) => /^  \(func \(;\d+;\)/.test(x) ? i : -1).filter((i) => i >= 0), quale = +/\(export "nuova" \(func (\d+)\)\)/.exec(t.join('\n'))[1];
  let a = funzioni.find((i) => t[i].startsWith('  (func (;' + quale + ';)')), b = a + 1; while (!/^  \(|^\)/.test(t[b])) b++;
  let mio = t.slice(a, b); if (mio.some((x) => /global\.|call_indirect|memory\.(grow|copy|fill)/.test(x))) throw new Error('il nocciolo usa la pila o altro: ' + mio.filter((x) => /global\.|memory\./.test(x)).slice(0, 3));
  // dove finisce l'elenco delle funzioni del motore
  const wat = fs.readFileSync('/tmp/lab/wasm/vosk.wat', 'utf8'), ultima = Math.max(...[...wat.matchAll(/^  \(func \(;(\d+);\)/gm)].map((m) => +m[1])), nuovaN = ultima + 1;
  const calls = new Set(mio.filter((x) => /^\s*call /.test(x)).map((x) => x.trim())); if (calls.size !== 1 || ![...calls][0].endsWith(' 0')) throw new Error('chiamate strane ' + [...calls]);
  mio = mio.map((x) => x.replace(/^(\s*)call 0$/, '$1call ' + nuovaN)); mio[0] = mio[0].replace(/\(func \(;\d+;\) \(type \d+\)/, '(func (;1912;) (type 37)');
  const vecchia = M.funzione(M.FN).testo.slice(); vecchia[0] = vecchia[0].replace('(;1912;)', '(;' + nuovaN + ';)');
  let righe = M.cambia(M.FN, mio).split('\n'); const u = righe.findIndex((x) => x.startsWith('  (func (;' + ultima + ';)')); let v = u + 1; while (!/^  \(/.test(righe[v])) v++;
  righe.splice(v, 0, ...vecchia);
  const w = await M.wasm(righe.join('\n')); fs.mkdirSync(D, { recursive: true }); fs.writeFileSync(D + '/vosk.wasm', w); M.incorpora(w, D + '/vosk.js');
  ['index.html', 'grammatica.json', 'a.raw', 'b.raw', 'm-base.tar.gz', 'm-f51.tar.gz', 'm-f99.tar.gz', 'm-b8f51.tar.gz'].forEach((x) => { try { fs.symlinkSync('/tmp/lab/wasm/' + x, D + '/' + x); } catch (e) { } });
  console.log(N, 'nocciolo', fs.statSync('k-' + N + '.wasm').size, 'byte · motore', w.length, '· istruzioni a 128 bit', mio.filter((x) => /f32x4|v128/.test(x)).length);
})().catch((e) => { console.error(e); process.exit(1); });
