// La moltiplicazione di matrici del motore, rifatta con le istruzioni a 128 bit.
// Il motore chiama solo C += alfa * A' * B (T, N): ogni numero di C è la somma dei prodotti fra una colonna di A e una colonna di B, tutte e due di fila in memoria.
// La versione di prima (f2c, BLAS di riferimento) fa una moltiplicazione alla volta e aspetta la somma; qui se ne fanno 4 per istruzione, su MR colonne di A e NR di B insieme.
#include <wasm_simd128.h>
#ifdef RELAX
#define MA(s,x,y) wasm_f32x4_relaxed_madd(x,y,s)
#else
#define MA(s,x,y) wasm_f32x4_add(s, wasm_f32x4_mul(x,y))
#endif
#ifndef MR
#define MR 4
#endif
#ifndef NR
#define NR 4
#endif
#ifndef KC
#define KC 160
#endif
typedef float f; typedef v128_t v;
__attribute__((import_module("a"), import_name("vecchia"))) extern void vecchia(const char*, const char*, const int*, const int*, const int*, const f*, const f*, const int*, const f*, const int*, const f*, f*, const int*);
#define IN static inline __attribute__((always_inline))
IN f somma(v x) { v y = wasm_f32x4_add(x, wasm_i32x4_shuffle(x, x, 2, 3, 0, 1)); return wasm_f32x4_extract_lane(wasm_f32x4_add(y, wasm_i32x4_shuffle(y, y, 1, 0, 3, 2)), 0); }
// quattro somme in una volta
IN v somme4(v a, v b, v c, v d) {
  v ab = wasm_f32x4_add(wasm_i32x4_shuffle(a, b, 0, 4, 1, 5), wasm_i32x4_shuffle(a, b, 2, 6, 3, 7)), cd = wasm_f32x4_add(wasm_i32x4_shuffle(c, d, 0, 4, 1, 5), wasm_i32x4_shuffle(c, d, 2, 6, 3, 7));
  return wasm_f32x4_add(wasm_i64x2_shuffle(ab, cd, 0, 2), wasm_i64x2_shuffle(ab, cd, 1, 3));
}
#define L(p) wasm_v128_load(p)
// mr colonne di A (1..4) per nr colonne di B (1..4), lunghe k
IN void nocciolo(int mr, int nr, int k, const f* a, int lda, const f* b, int ldb, f alfa, f* c, int ldc) {
  const f *a0 = a, *a1 = a + lda, *a2 = a1 + lda, *a3 = a2 + lda, *b0 = b, *b1 = b + ldb, *b2 = b1 + ldb, *b3 = b2 + ldb;
  v z = wasm_f32x4_splat(0), s00 = z, s10 = z, s20 = z, s30 = z, s01 = z, s11 = z, s21 = z, s31 = z, s02 = z, s12 = z, s22 = z, s32 = z, s03 = z, s13 = z, s23 = z, s33 = z;
  int l = 0, k4 = k & ~3;
  for (; l < k4; l += 4) {
    v x0 = L(b0 + l), x1, x2, x3, y;
    if (nr > 1) x1 = L(b1 + l); if (nr > 2) x2 = L(b2 + l); if (nr > 3) x3 = L(b3 + l);
    y = L(a0 + l); s00 = MA(s00, y, x0); if (nr > 1) s01 = MA(s01, y, x1); if (nr > 2) s02 = MA(s02, y, x2); if (nr > 3) s03 = MA(s03, y, x3);
    if (mr > 1) { y = L(a1 + l); s10 = MA(s10, y, x0); if (nr > 1) s11 = MA(s11, y, x1); if (nr > 2) s12 = MA(s12, y, x2); if (nr > 3) s13 = MA(s13, y, x3); }
    if (mr > 2) { y = L(a2 + l); s20 = MA(s20, y, x0); if (nr > 1) s21 = MA(s21, y, x1); if (nr > 2) s22 = MA(s22, y, x2); if (nr > 3) s23 = MA(s23, y, x3); }
    if (mr > 3) { y = L(a3 + l); s30 = MA(s30, y, x0); if (nr > 1) s31 = MA(s31, y, x1); if (nr > 2) s32 = MA(s32, y, x2); if (nr > 3) s33 = MA(s33, y, x3); }
  }
#define RESTO(q, p) ({ f t_ = 0; for (int h = k4; h < k; h++) t_ += (q)[h] * (p)[h]; t_; })
  if (mr == 4) {
    v al = wasm_f32x4_splat(alfa);
#define COL(j, sa, sb, sc, sd, bj) if (nr > j) { v t = somme4(sa, sb, sc, sd); if (k4 < k) t = wasm_f32x4_add(t, wasm_f32x4_make(RESTO(a0, bj), RESTO(a1, bj), RESTO(a2, bj), RESTO(a3, bj))); f* cj = c + j * ldc; wasm_v128_store(cj, wasm_f32x4_add(L(cj), wasm_f32x4_mul(al, t))); }
    COL(0, s00, s10, s20, s30, b0) COL(1, s01, s11, s21, s31, b1) COL(2, s02, s12, s22, s32, b2) COL(3, s03, s13, s23, s33, b3)
  } else {
#define UNO(i, j, s, ai, bj) if (mr > i && nr > j) c[i + j * ldc] += alfa * (somma(s) + (k4 < k ? RESTO(ai, bj) : 0));
    UNO(0, 0, s00, a0, b0) UNO(1, 0, s10, a1, b0) UNO(2, 0, s20, a2, b0) UNO(0, 1, s01, a0, b1) UNO(1, 1, s11, a1, b1) UNO(2, 1, s21, a2, b1)
    UNO(0, 2, s02, a0, b2) UNO(1, 2, s12, a1, b2) UNO(2, 2, s22, a2, b2) UNO(0, 3, s03, a0, b3) UNO(1, 3, s13, a1, b3) UNO(2, 3, s23, a2, b3)
  }
}
__attribute__((export_name("nuova"))) void nuova(const char* ta, const char* tb, const int* m_, const int* n_, const int* k_, const f* alfa_, const f* a, const int* lda_, const f* b, const int* ldb_, const f* beta_, f* c, const int* ldc_) {
  int m = *m_, n = *n_, k = *k_, lda = *lda_, ldb = *ldb_, ldc = *ldc_; f alfa = *alfa_, beta = *beta_;
  // tutto quello che non è il caso solito lo fa la funzione di prima
  if (*ta != 'T' || *tb != 'N' || m <= 0 || n <= 0 || k <= 0 || lda < k || ldb < k || ldc < m || alfa == 0) { vecchia(ta, tb, m_, n_, k_, alfa_, a, lda_, b, ldb_, beta_, c, ldc_); return; }
  if (beta != 1) for (int j = 0; j < n; j++) for (int i = 0; i < m; i++) c[i + j * ldc] = beta == 0 ? 0 : beta * c[i + j * ldc];
  for (int p = 0; p < k; p += KC) {
    int kk = k - p < KC ? k - p : KC, i = 0; const f *A = a + p, *B = b + p;
    for (; i < m; ) {
      int mr = m - i >= MR ? MR : m - i >= 2 && MR >= 2 ? 2 : 1, j = 0;
      const f* Ai = A + (long)i * lda;
#define GIRO(r) for (; j + NR <= n; j += NR) nocciolo(r, NR, kk, Ai, lda, B + (long)j * ldb, ldb, alfa, c + i + (long)j * ldc, ldc); for (; j < n; j++) nocciolo(r, 1, kk, Ai, lda, B + (long)j * ldb, ldb, alfa, c + i + (long)j * ldc, ldc);
      if (mr == MR) { GIRO(MR) } else if (mr == 2) { GIRO(2) } else { GIRO(1) }
      i += mr;
    }
  }
}
