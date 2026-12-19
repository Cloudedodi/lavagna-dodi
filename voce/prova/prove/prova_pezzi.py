"""Simulazione dei «tre orecchi insieme» della prova comanda (voce/prova/index.html), fuori dal browser.
Serve a scegliere i numeri P_… della pagina: se si cambiano lì, vanno riprovati qui (e viceversa).

La telefonata è divisa in pezzi (alle pause, o a forza quando si parla senza fermarsi); ogni pezzo va a un orecchio diverso
con un po' di audio in più prima e dopo, e delle parole sentite si tengono solo quelle che cadono dentro il pezzo.

Che cosa serve (non sta nel repository): python3 con i pacchetti «vosk» e «numpy», ffmpeg, il modello italiano scompattato
(lo stesso di voce/motore/modello-it-022a.tar.gz), le frasi dell'orecchio in un file json (l'elenco che esce da
frasiPerOrecchio() di lingua.js) e una cartella con le telefonate finte: telefonate.txt (id | frase detta | comanda attesa)
e audio/r1…rN/<id>.wav. L'uscita (un file .jsonl per prova, con quello che è stato sentito) va poi passata al cervello.

Uso: python3 -I prova_pezzi.py <modello> <frasi.json> <cartella del set> <pulito|telefono|rumore|misto|…> <etichetta> '<json con le prove>'
Ogni prova: {"nome": "...", "modo": "intero" (un orecchio solo, tutto l'audio) | "caldo" | "freddo", "tmin": 3, "tmax": 5,
 "prima": 0.5, "dopo": 0.6, "margine": 0.4, "pre": 0.75, "sogliaVoce": 6, "chiude": 0.8, "sogliaQuieto": 3, "regola": 3,
 "scalda": 1.0, "orecchi": 3, "vel": 2.18}   <- questi sono i numeri della versione 7 della pagina.
Altre chiavi, servite per le prove: "tieni" (gli stessi orecchi da una telefonata all'altra), "tutto", "zittoScaldo",
"zittoForzati", "zittoCon", "preScaldo", "sciacquo". Con PEZZI_SPIA=r1/c04 si guarda una telefonata sola, pezzo per pezzo;
con PEZZI_SOLO_RITARDI=1 non ascolta e fa solo i conti dei tempi. «misto» = ogni telefonata con una voce diversa."""
import io, json, subprocess, sys, wave
from pathlib import Path
import numpy as np
from vosk import KaldiRecognizer, Model, SetLogLevel

SetLogLevel(-1)
import os
SPIA = os.environ.get("PEZZI_SPIA", "")
modello_dir, gram_path, cartella, suono, etichetta, prove_json = sys.argv[1:7]
prove = json.loads(prove_json)
modello = Model(modello_dir)
gram = Path(gram_path).read_text(encoding="utf-8")
HZ, PEZZO, BLOCCO = 16000, 512, 4096

FILTRI = {
    "pulito": None,
    "telefono": "highpass=f=300,lowpass=f=3400,aecho=0.8:0.7:35:0.25,volume=-18dB",
    "acuta": "asetrate=16000*1.26,aresample=16000,atempo=0.7937,highpass=f=300,lowpass=f=3400,aecho=0.8:0.7:35:0.25,volume=-18dB",
    "grave": "asetrate=16000*0.84,aresample=16000,atempo=1.1905,highpass=f=300,lowpass=f=3400,aecho=0.8:0.7:35:0.25,volume=-18dB",
    "veloce": "atempo=1.3,highpass=f=300,lowpass=f=3400,aecho=0.8:0.7:35:0.25,volume=-18dB",
    "lenta": "atempo=0.8,highpass=f=300,lowpass=f=3400,aecho=0.8:0.7:35:0.25,volume=-18dB",
}
MISTO = ["telefono", "acuta", "grave", "veloce", "lenta"]   # «misto»: ogni telefonata una voce diversa (come i clienti veri)
def degrada(percorso, suono=suono):
    base = ["ffmpeg", "-loglevel", "error", "-i", percorso]
    fine = ["-ar", "16000", "-ac", "1", "-sample_fmt", "s16", "-f", "wav", "pipe:1"]
    if suono in FILTRI:
        cmd = base + (["-af", FILTRI[suono]] if FILTRI[suono] else []) + fine
    elif suono == "cucina":
        cmd = base + ["-f", "lavfi", "-i", "anoisesrc=d=120:c=brown:a=0.06:s=11", "-filter_complex",
                      "[0:a]highpass=f=300,lowpass=f=3400,aecho=0.8:0.85:60|130:0.4|0.25,volume=-20dB[v];[1:a]volume=-8dB[n];[v][n]amix=inputs=2:duration=first:normalize=0"] + fine
    else:  # rumore
        cmd = base + ["-f", "lavfi", "-i", "anoisesrc=d=120:c=pink:a=0.02:s=7", "-filter_complex",
                      "[0:a]highpass=f=300,lowpass=f=3400,aecho=0.8:0.7:35:0.25,volume=-18dB[v];[1:a]volume=-6dB[n];[v][n]amix=inputs=2:duration=first:normalize=0"] + fine
    grezzo = subprocess.run(cmd, stdout=subprocess.PIPE, check=True).stdout
    with wave.open(io.BytesIO(grezzo), "rb") as w:
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
    # come nella prova di prima: mezzo secondo di silenzio davanti e 0,8 in fondo
    return np.concatenate([np.zeros(HZ // 2, np.int16), x, np.zeros(int(HZ * 0.8), np.int16)])

def livelli(x):
    """dB di ogni pezzetto da 32 ms, senza i toni bassi (come fa la pagina)."""
    f = x.astype(np.float64) / 32768.0
    d = f - 0.97 * np.concatenate([[0.0], f[:-1]])
    n = len(d) // PEZZO
    e = np.sqrt((d[:n * PEZZO].reshape(n, PEZZO) ** 2).mean(axis=1))
    return np.where(e > 0, 20 * np.log10(np.maximum(e, 1e-12)), -120.0)

def dividi(x, p):
    """I pezzi [a, b) in campioni e se il confine è una pausa vera. Stessa logica che andrà nella pagina."""
    lv = livelli(x)
    n = len(lv)
    per_blocco = BLOCCO // PEZZO
    # rumore del locale: il pezzetto più basso degli ultimi 20 blocchi (circa 5 secondi), contato a blocchi come nella pagina
    rumore = np.full(n, -90.0)
    storia = []
    for b in range(0, n, per_blocco):
        basso = lv[b:b + per_blocco].min()
        if basso > -100: storia.append(basso)
        if len(storia) > 20: storia.pop(0)
        rumore[b:b + per_blocco] = min(storia) if storia else -90.0
    voce = (lv > rumore + p.get("sogliaVoce", 10)) & (lv > -75)
    quieto = lv <= rumore + p.get("sogliaQuieto", 6)
    pezzi, a, aperto, ultimo_voce, cand = [], None, False, -10**9, None
    tmin, tmax = int(p["tmin"] * HZ / PEZZO), int(p["tmax"] * HZ / PEZZO)
    coda, prima = int(0.26 * HZ / PEZZO), int(p.get("pre", 0.26) * HZ / PEZZO)   # silenzio tenuto dopo e prima della voce
    chiusura = int(p.get("chiude", 0.5) * HZ / PEZZO)                 # dopo quanto silenzio il pezzo si chiude
    for k in range(n):
        if voce[k]:
            if not aperto:
                aperto = True; cand = None
                a = max(0, k - prima) if not pezzi else max(pezzi[-1][1], k - prima)
            elif cand is not None:
                # la voce riprende dopo un attimo quieto, e il pezzo è già lungo: si taglia a metà di quel buco
                taglio = (cand + k) // 2
                if taglio > a: pezzi.append([a, taglio, False]); a = taglio
                cand = None
            ultimo_voce = k
        if aperto:
            if k - ultimo_voce >= chiusura:                              # pausa vera: il pezzo finisce poco dopo l'ultima voce
                b = max(a + 1, min(n, ultimo_voce + 1 + coda))
                pezzi.append([a, b, True]); aperto = False; cand = None
            elif k - a >= tmin:
                if quieto[k]:
                    if cand is None: cand = k
                elif cand is None and k - a >= tmax:                     # nessun attimo quieto: si taglia nel punto più basso
                    taglio = a + tmin + int(np.argmin(lv[a + tmin:k + 1]))
                    pezzi.append([a, taglio, False]); a = taglio
    if aperto: pezzi.append([a, n, True])
    return [(a * PEZZO, b * PEZZO, vera) for a, b, vera in pezzi if b > a]

def silenzio(x, pezzi, p, sec):
    """L'attimo di silenzio da dare a un orecchio prima di chiudere: zeri, oppure («stanza») il rumore vero della stanza,
    preso dall'inizio della telefonata, subito prima della prima voce."""
    n = int(sec * HZ)
    if p.get("zittoCon") != "stanza" or not pezzi: return np.zeros(n, np.int16)
    a0 = pezzi[0][0]
    quanto = min(n, int(p.get("pre", 0.26) * HZ))      # quanto silenzio c'è davvero prima della voce
    pezzo = x[a0:a0 + quanto]
    if len(pezzo) < HZ // 10: return np.zeros(n, np.int16)
    return np.resize(pezzo, n)                          # (se è più corto si ripete)

def parole_di(rec, js, base):
    r = json.loads(js)
    return [(base + w["start"], base + w["end"], w["word"]) for w in r.get("result", [])]

def ascolta(x, p):
    passo = BLOCCO
    if p["modo"] == "intero":
        rec = KaldiRecognizer(modello, HZ, gram); rec.SetWords(True)
        parole = []
        for i in range(0, len(x), passo):
            if rec.AcceptWaveform(x[i:i + passo].tobytes()): parole += parole_di(rec, rec.Result(), 0.0)
        parole += parole_di(rec, rec.FinalResult(), 0.0)
        return parole, [(0, len(x), True)], len(x) / HZ
    pezzi = dividi(x, p)
    N = p.get("orecchi", 3)
    if SPIA:
        lv = livelli(x)
        print("  livelli (dB ogni 0,26 s): " + " ".join(f"{lv[i:i + 8].max():.0f}" for i in range(0, len(lv), 8)))
    if p.get("tieni") and p["nome"] in TENUTI:
        orecchi = TENUTI[p["nome"]]                    # gli stessi orecchi della telefonata prima (come nella pagina)
    else:
        orecchi = []
        for _ in range(N):
            r = KaldiRecognizer(modello, HZ, gram); r.SetWords(True)
            orecchi.append({"rec": r, "dati": 0})        # dati = secondi già dati a questo orecchio (la sua linea del tempo)
        if p.get("tieni"): TENUTI[p["nome"]] = orecchi
    for o in orecchi: o["fin"] = 0                     # fin dove ha sentito questa telefonata (in campioni)
    tutte, lavoro, ultima_fine = [], 0.0, -1.0
    # «scalda»: all'inizio della telefonata gli orecchi che non hanno il primo pezzo ne ascoltano il primo secondo,
    # così quando tocca a loro hanno già preso le misure alla voce e alla linea (le parole non si tengono)
    if p.get("scalda") and pezzi:
        a0, b0 = pezzi[0][0], pezzi[0][1]
        fino0 = min(len(x), b0 + int(p["dopo"] * HZ)) if p["scalda"] < 0 else min(len(x), b0, a0 + int((p.get("pre", 0.26) + p["scalda"]) * HZ))
        da0 = a0 + int(max(0.0, p.get("pre", 0.26) - p.get("preScaldo", p.get("pre", 0.26))) * HZ)   # (parte più avanti se preScaldo è più corto)
        for o in orecchi[1:]:
            seg = x[da0:fino0]
            for i in range(0, len(seg), passo): o["rec"].AcceptWaveform(seg[i:i + passo].tobytes())
            if p.get("zittoScaldo"):
                # un attimo di silenzio dopo lo scaldo: l'orecchio finisce di ascoltare la coda (che è a metà parola) adesso,
                # e non se la ritrova davanti al suo primo pezzo vero
                z = silenzio(x, pezzi, p, p["zittoScaldo"])
                o["rec"].AcceptWaveform(z.tobytes()); o["dati"] += len(z) / HZ; lavoro += len(z) / HZ
            o["rec"].Result()
            o["dati"] += len(seg) / HZ; lavoro += len(seg) / HZ
    for q, (a, b, vera) in enumerate(pezzi):
        o = orecchi[q % N]
        prec_forzato = q > 0 and not pezzi[q - 1][2] and pezzi[q - 1][1] == a
        da = max(0, a - int(p["prima"] * HZ)) if prec_forzato else a
        if p.get("tutto"): da = min(da, o["fin"])       # (prova limite: ogni orecchio sente tutto quello che c'è stato prima)
        fino = min(len(x), b + int((p.get("dopoPausa", p["dopo"]) if vera else p["dopo"]) * HZ))
        seg = x[da:fino]
        base = da / HZ - o["dati"]                      # tempo dell'orecchio -> tempo della telefonata
        parole = []
        for i in range(0, len(seg), passo):
            if o["rec"].AcceptWaveform(seg[i:i + passo].tobytes()): parole += parole_di(o["rec"], o["rec"].Result(), base)
        if p["modo"] == "freddo":
            parole += parole_di(o["rec"], o["rec"].FinalResult(), base)
            o["dati"] = 0.0                               # dopo il finale l'orecchio riparte da zero
            base_dopo = None
        else:
            if p.get("zittoForzati") and not vera:
                # lo stesso dopo un pezzo tagliato a forza (finisce in mezzo al parlato)
                z = silenzio(x, pezzi, p, p["zittoForzati"])
                if o["rec"].AcceptWaveform(z.tobytes()): parole += parole_di(o["rec"], o["rec"].Result(), base)
                o["dati"] += len(z) / HZ; lavoro += len(z) / HZ
            parole += parole_di(o["rec"], o["rec"].Result(), base)
            o["dati"] += len(seg) / HZ
        lavoro += len(seg) / HZ
        o["fin"] = fino
        # Quali parole tenere. Dopo un taglio fatto a forza i due orecchi hanno sentito tutti e due le parole a cavallo.
        # Chi viene prima le sente meglio (ha tutto il discorso alle spalle): si tengono le sue fino a dove è sicuro di aver
        # finito di ascoltare (la fine dell'audio in più, meno un margine), e dall'orecchio dopo solo quelle che vengono oltre.
        ultimo = q == len(pezzi) - 1
        if SPIA:
            print(f"  pezzo {q} orecchio {q % N} [{a / HZ:.2f} - {b / HZ:.2f}] {'pausa' if vera else 'FORZATO'} · audio dato [{da / HZ:.2f} - {fino / HZ:.2f}]")
            print("     sentite: " + " ".join(f"{w}({s_:.2f}-{e_:.2f})" for (s_, e_, w) in sorted(parole)))
        limite = b / HZ if vera else b / HZ + p["dopo"] - p.get("margine", 0.4)
        prima_tenuta = True
        nuova = p.get("regola", 1) >= 2
        dal_primo = p.get("regola", 1) >= 3              # regola 3: il controllo sul tempo vale anche per il primo pezzo
        for (s, e, w) in sorted(parole):
            m = (s + e) / 2
            if nuova:
                # regola 2: prima di una pausa vera l'orecchio tiene tutto quello che ha sentito (la fine del pezzo la decide
                # il volume, e una parola detta piano in coda può finire oltre); chi viene dopo tiene solo quello che sta
                # oltre l'ultima parola già tenuta.
                if not ultimo and not vera and not e <= limite: continue
                if (q > 0 or dal_primo) and (m <= ultima_fine or m < (da if prec_forzato else a) / HZ): continue
                if prec_forzato and prima_tenuta and tutte and tutte[-1][2] == w and s < ultima_fine + 0.2: continue
            else:
                if not ultimo and not (e <= limite if not vera else m < limite): continue
                if prec_forzato:
                    if m <= ultima_fine or m < da / HZ: continue
                    if prima_tenuta and tutte and tutte[-1][2] == w and s < ultima_fine + 0.2: continue   # la stessa parola sentita da tutti e due
                elif q > 0 and m < a / HZ: continue
            tutte.append((s, e, w)); ultima_fine = max(ultima_fine, e); prima_tenuta = False
    for o in orecchi:
        if p["modo"] != "freddo" and not p.get("tieni"): o["rec"].FinalResult()
        elif p.get("sciacquo"):
            # a fine telefonata un attimo di silenzio a ogni orecchio: così finisce di ascoltare quello che gli era rimasto in sospeso
            z = np.zeros(int(p["sciacquo"] * HZ), np.int16)
            o["rec"].AcceptWaveform(z.tobytes()); o["rec"].Result(); o["dati"] += len(z) / HZ
    tutte.sort()
    return tutte, pezzi, lavoro

def testo(parole, pausa):
    out, prec = [], None
    for (s, e, w) in parole:
        if prec is not None and s - prec >= pausa: out.append("|")
        out.append(w); prec = e
    return " ".join(out)

def ritardi(pezzi, p, vel, n_orecchi):
    """Con un orecchio che ci mette «vel» secondi per ogni secondo di audio: quanto dopo la fine di ogni pezzo arriva il suo testo.
    Rende: ritardo peggiore, attesa alla fine, ritardo del secondo pezzo, ritardo medio."""
    liberi = [0.0] * n_orecchi
    peggio, fine_tel, secondo, somma = 0.0, 0.0, None, 0.0
    pre = p.get("pre", 0.26)
    if p.get("scalda") and pezzi and p["scalda"] > 0:
        a0, b0 = pezzi[0][0] / HZ, pezzi[0][1] / HZ
        pre_s = min(pre, p.get("preScaldo", pre))
        dur = max(0.0, min(b0, a0 + pre + p["scalda"]) - (a0 + pre - pre_s)) + p.get("zittoScaldo", 0)
        for k in range(1, n_orecchi): liberi[k] = a0 + pre + vel * dur      # parte quando si sente la voce
    for q, (a, b, vera) in enumerate(pezzi):
        prec_forzato = q > 0 and not pezzi[q - 1][2] and pezzi[q - 1][1] == a
        dopo = p.get("dopoPausa", p["dopo"]) if vera else p["dopo"]
        dur = (b - a) / HZ + (p["prima"] if prec_forzato else 0) + dopo + (0 if vera else p.get("zittoForzati", 0))
        k = min(range(n_orecchi), key=lambda i: liberi[i])
        parte = max(liberi[k], a / HZ)
        fine = max(parte + vel * dur, b / HZ + dopo)
        liberi[k] = fine
        peggio = max(peggio, fine - b / HZ); somma += fine - b / HZ
        if q == 1: secondo = fine - b / HZ
        fine_tel = fine - b / HZ if q == len(pezzi) - 1 else fine_tel
    return peggio, fine_tel, secondo, somma / max(1, len(pezzi))

TENUTI = {}
casi = [r.strip() for r in (Path(cartella) / "telefonate.txt").read_text(encoding="utf-8").splitlines() if r.strip() and not r.startswith("#")]
uscite = {p["nome"]: open(Path(cartella) / f"set-{etichetta}-{p['nome']}-{suono}.jsonl", "w", encoding="utf-8") for p in prove}
somme = {p["nome"]: {"audio": 0.0, "lavoro": 0.0, "pezzi": 0, "forzati": 0, "peggio": 0.0, "attesa": 0.0, "tel": 0, "secondo": 0.0, "nsec": 0, "medio": 0.0} for p in prove}
conta = 0
for d in sorted((Path(cartella) / "audio").glob("r*")):
    for riga in casi:
        conta += 1
        ident, detto, atteso = [c.strip() for c in riga.split("|", 2)]
        if SPIA and d.name + "/" + ident != SPIA: continue
        if SPIA: print("DETTO: " + detto)
        x = degrada(str(d / (ident + ".wav")), MISTO[conta % len(MISTO)]) if suono == "misto" else degrada(str(d / (ident + ".wav")))
        for p in prove:
            if os.environ.get("PEZZI_SOLO_RITARDI"):
                pezzi = dividi(x, p); parole = []; lavoro = 0.0
            else:
                parole, pezzi, lavoro = ascolta(x, p)
            s = somme[p["nome"]]
            s["audio"] += len(x) / HZ; s["lavoro"] += lavoro; s["pezzi"] += len(pezzi); s["forzati"] += sum(1 for z in pezzi if not z[2]); s["tel"] += 1
            if p["modo"] != "intero":
                pg, at, sec2, med = ritardi(pezzi, p, p.get("vel", 2.18), p.get("orecchi", 3))
                s["peggio"] = max(s["peggio"], pg); s["attesa"] += at; s["medio"] += med
                if sec2 is not None: s["secondo"] += sec2; s["nsec"] += 1
            if SPIA: print("  => " + testo(parole, p.get("pausa", 0.5)))
            uscite[p["nome"]].write(json.dumps({"id": d.name + "/" + ident, "detto": detto, "atteso": atteso, "sentito": testo(parole, p.get("pausa", 0.5)), "durata": round(len(x) / HZ, 1)}, ensure_ascii=False) + "\n")
for f in uscite.values(): f.close()
for p in prove:
    s = somme[p["nome"]]
    print(f"{p['nome']}: {s['tel']} telefonate · audio {s['audio']:.0f}s · dato agli orecchi {s['lavoro']:.0f}s ({s['lavoro'] / s['audio']:.2f}) · pezzi {s['pezzi']} (forzati {s['forzati']}) · ritardo peggiore {s['peggio']:.1f}s · attesa media alla fine {s['attesa'] / max(1, s['tel']):.1f}s · ritardo medio {s['medio'] / max(1, s['tel']):.1f}s · del secondo pezzo {s['secondo'] / max(1, s['nsec']):.1f}s")
