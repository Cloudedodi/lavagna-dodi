# Finge la cassa (Android 9, microfono USB) dentro Chrome e guarda se le pagine della voce sentono.
# Si lancia con:  python3 voce/prova/prove/prova_microfono.py [A B D E F G I T]   (serve playwright con Chrome)
import os, asyncio, sys, http.server, threading, functools, json, time
from playwright.async_api import async_playwright
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
def servi(cart,porta):
    s=http.server.ThreadingHTTPServer(('127.0.0.1',porta),functools.partial(H,directory=cart)); threading.Thread(target=s.serve_forever,daemon=True).start()
RADICE=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..','..'))
servi(RADICE,8123)
UA_CASSA="Mozilla/5.0 (Linux; Android 9; T2s_LITE Build/PKQ1.190101.001) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.6422.165 Safari/537.36"
UA_PALM="Mozilla/5.0 (Linux; Android 12; L2s_PRO Build/SP1A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/81.0.4044.138 Mobile Safari/537.36"
SIM='''(() => {
  const S = window.__sim = Object.assign({ usb:true, grezzo:"vuoto", normale:"voce", permesso:true, muto:false, chiamate:[] }, %s);
  const md = navigator.mediaDevices; let buf=null, T0=performance.now();
  const IO=Math.random().toString(36).slice(2);
  const AC=window.AudioContext;
  async function audio(){ if(!buf){ const c=new AC(); buf=await c.decodeAudioData(await (await fetch('/voce/prova/campione.wav')).arrayBuffer()); c.close(); } return buf; }
  md.enumerateDevices=async()=>{ const l=[['default','Predefinito'],['spk','Speakerphone']]; if(S.usb) l.push(['usb',S.nome||'Wired headset']); else l.push(['ear','Headset earpiece']);
    return l.map(([deviceId,n])=>({kind:'audioinput',deviceId,label:S.permesso?n:'',groupId:''})); };
  md.getUserMedia=async(c)=>{
    const a=c.audio===true?{}:c.audio; const modo=a.echoCancellation===false?'grezzo':(a.noiseSuppression===false?'eco':'normale');
    S.chiamate.push(modo+(a.deviceId?'+id':''));
    S.permesso=true;
    // Android 9: una sola registrazione alla volta
    const chi=localStorage.getItem('simPreso'); if(chi && chi!==IO) { const e=new Error('occupato'); e.name='NotReadableError'; throw e; }
    localStorage.setItem('simPreso',IO);
    let cosa=S[modo==='eco'?(S.eco?'eco':'normale'):modo]; if(cosa==='voce' && (S.muto)) cosa='zero';
    if(cosa==='voce' && !S.usb && modo==='normale' && S.soloUsb) cosa='zero';
    const x=new AC(); const d=x.createMediaStreamDestination(); 
    if(cosa==='voce'){ const b=await audio(); const lungo=x.createBuffer(1,Math.round(x.sampleRate*7),x.sampleRate); const o=lungo.getChannelData(0), q=b.getChannelData(0); const k=b.sampleRate/x.sampleRate;
      for(let i=0;i<o.length;i++) o[i]=(Math.random()-.5)*0.002; const ini=Math.round(1.2*x.sampleRate); for(let i=0;i<b.length/k && ini+i<o.length;i++) o[ini+i]+=(q[Math.floor(i*k)]||0)*(S.volume||0.35);
      const s=x.createBufferSource(); s.buffer=lungo; s.loop=true; s.connect(d); s.start(0, ((performance.now()-T0)/1000)%%7); }
    else if(cosa==='vuoto'){ const r=x.createBuffer(1,x.sampleRate,x.sampleRate), o=r.getChannelData(0); for(let i=0;i<o.length;i++) o[i]=(Math.random()-.5)*0.0002; const s=x.createBufferSource(); s.buffer=r; s.loop=true; s.connect(d); s.start(); }
    const st=d.stream; st.getTracks().forEach(t=>{ const stop=t.stop.bind(t); t.stop=()=>{ stop(); x.close().catch(()=>{}); if(localStorage.getItem('simPreso')===IO) localStorage.removeItem('simPreso'); }; });
    return st; };
  window.addEventListener('pagehide',()=>{ if(localStorage.getItem('simPreso')===IO) localStorage.removeItem('simPreso'); });
})();'''
async def pronto(pg,sec=120):
    await pg.wait_for_function("!document.getElementById('c-tel').classList.contains('nasc')",timeout=sec*1000)
async def telefonata(pg,sec):
    await pg.click('#b-inizia'); await pg.wait_for_timeout(int(sec*1000)); 
    stato=await pg.inner_text('#s-vivo'); await pg.click('#b-fine')
    await pg.wait_for_function("document.getElementById('f-fine').classList.contains('nasc')",timeout=60000); await pg.wait_for_timeout(200)
    return stato
async def main():
    async with async_playwright() as p:
        br=await p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--autoplay-policy=no-user-gesture-required'])
        async def nuova(sim,ua=UA_CASSA,porta=8123,ctx=None):
            if ctx is None: ctx=await br.new_context(user_agent=ua,viewport={'width':1336,'height':752})
            pg=await ctx.new_page(); pg.on('pageerror',lambda e:print('   ERRORE PAGINA',e)); await pg.add_init_script(SIM%json.dumps(sim)); return ctx,pg
        quali=sys.argv[1:]
        def si(n): return not quali or n in quali
        base='http://127.0.0.1:%d/voce/prova/?orecchi=1'
        if si('A'):
            c,pg=await nuova({}); await pg.goto(base%8123); await pronto(pg)
            await pg.click('#b-mic'); await pg.wait_for_function("/Ti sento|Non|pian/.test(document.getElementById('m-mic').textContent)",timeout=40000)
            print('A prova microfono:',await pg.inner_text('#m-mic'),'| chiamate',await pg.evaluate('__sim.chiamate'),'| ricordo',await pg.evaluate("localStorage['dodi-voce-mic']"))
            await telefonata(pg,8.5); print('A telefonata:',await pg.inner_text('#sentito'),'|',(await pg.inner_text('#comanda')).replace('\n',' / '))
            await pg.click('#b-giusta'); print('A riquadro:\n   '+(await pg.inner_text('#esito')).replace('\n','\n   ')); await c.close()
        if si('B'):
            c,pg=await nuova({'permesso':False}); await pg.goto(base%8123); await pronto(pg); await telefonata(pg,8.5)
            print('B prima volta, permesso da dare:',await pg.inner_text('#sentito'),'| chiamate',await pg.evaluate('__sim.chiamate')); await c.close()
        if si('D'):
            c,pg=await nuova({'usb':False,'grezzo':'voce','normale':'voce'},ua=UA_PALM); await pg.goto(base%8123); await pronto(pg); await telefonata(pg,8.5)
            print('D palmare senza USB:',await pg.inner_text('#sentito'),'| chiamate',await pg.evaluate('__sim.chiamate')); await c.close()
        if si('E'):
            c,pg=await nuova({'usb':False,'normale':'zero'}); await pg.goto(base%8123); await pg.evaluate("localStorage['dodi-voce-mic']=JSON.stringify({modo:'normale',scelto:'',usb:true})"); await pronto(pg)
            st=await telefonata(pg,11); print('E cavo staccato: stato',st,'| dopo:',await pg.inner_text('#m-sorda'),'| tasto:',await pg.inner_text('#b-scarta'),'| chiamate',await pg.evaluate('__sim.chiamate'))
            await pg.click('#b-scarta'); print('E contate:',await pg.inner_text('#t-tel')); await c.close()
        if si('F'):
            c,pg=await nuova({'muto':True}); await pg.goto(base%8123); await pronto(pg); await pg.click('#b-mic')
            await pg.wait_for_function("/Ti sento|muto|Non/.test(document.getElementById('m-mic').textContent)",timeout=40000); print('F muto:',await pg.inner_text('#m-mic'),'| chiamate',await pg.evaluate('__sim.chiamate')); await c.close()
        if si('I'):
            c,pg=await nuova({'grezzo':'voce','normale':'zero'}); await pg.goto(base%8123); await pronto(pg); await telefonata(pg,22)
            print('I modo giusto al contrario (cambia da sola in telefonata):',await pg.inner_text('#sentito'),'| chiamate',await pg.evaluate('__sim.chiamate')); await c.close()
        if si('T'):   # tre orecchi insieme, come sugli apparecchi lenti
            c,pg=await nuova({}); await pg.goto((base%8123).replace('orecchi=1','orecchi=3')); await pronto(pg); await telefonata(pg,9)
            print('T tre orecchi:',await pg.inner_text('#sentito'),'| chiamate',await pg.evaluate('__sim.chiamate')); await c.close()
        if si('G'):
            c,ctrl=await nuova({}); await ctrl.goto('http://127.0.0.1:8123/voce/'); await ctrl.click('#b-avvio'); await ctrl.wait_for_function("!document.getElementById('c-voce').classList.contains('nasc')",timeout=20000)
            await ctrl.click('#b-voce'); await ctrl.wait_for_function("document.getElementById('b-voce').textContent==='Riprova la voce'",timeout=40000)
            print('G controllo:',await ctrl.inner_text('#m-voce'),'| chiamate',await ctrl.evaluate('__sim.chiamate'),'| ricordo',await ctrl.evaluate("localStorage['dodi-voce-mic']"),'| preso',await ctrl.evaluate("localStorage['simPreso']||'libero'"))
            print('   '+(await ctrl.inner_text('#esito')).replace('\n','\n   '))
            _,pg=await nuova({},ctx=c); await pg.goto(base%8123); await pronto(pg); await pg.click('#b-inizia'); await pg.wait_for_timeout(7500)
            await ctrl.bring_to_front(); await ctrl.click('#b-voce'); await ctrl.wait_for_timeout(1500); print('G controllo durante la telefonata:',await ctrl.inner_text('#m-voce'))
            await pg.bring_to_front(); await pg.click('#b-fine'); await pg.wait_for_timeout(2500); print('G telefonata con tutte e due aperte:',await pg.inner_text('#sentito'))
            await ctrl.bring_to_front(); await ctrl.click('#b-voce'); await ctrl.wait_for_timeout(6500); print('G controllo dopo la telefonata:',await ctrl.inner_text('#m-voce')); await c.close()
        await br.close()
asyncio.run(main())
