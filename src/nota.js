/* ---------- La nota de la clave (en prueba, rama prueba-nota-clave; 22/12/2026) ----------
   Mantener apretada la clave de un tetragrama hace sonar la primera nota de ese renglón, para tomar la nota antes de cantar.
   Con la clave apretada, deslizar hacia arriba o hacia abajo sube o baja la altura de a medio tono, y se recuerda (S.notaAlt).

   Altura. El tetragrama no fija la altura real: se fija la de la cuerda (la dominante del modo), por defecto en La
   (220 Hz), así todas las piezas quedan en una altura cómoda y las del mismo modo no saltan. La cuerda se sabe:
   - en la salmodia, por el tono (encabezado «tono:» del GABC);
   - en lo demás, por el modo, si la pieza termina en la final de ese modo (o en su cofinal);
   - si termina en otra nota (Salva nos, En clara vox), es la nota de la cuerda de ese modo que haya en la pieza;
   - sin modo (la invocación, el Nunc dimíttis), la nota que más se repite, o la que diga el encabezado «cuerda:» del GABC
     (una letra): el Ángelus, para que sus cuatro partes queden a la misma altura.
   Las alturas van en semitonos (como MIDI): La = 57. */
const NotaClave=(()=>{
  // modo: [final, semitonos de la final a la cuerda]
  const MODOS={1:[2,7],2:[2,3],3:[4,8],4:[4,5],5:[5,7],6:[5,4],7:[7,7],8:[7,5]};
  const COFINAL={1:9,2:9,3:11,4:11,5:0,6:0};             // piezas transportadas a la, si o do (el Alma Redemptóris simple)
  const TETRA=['Do','Do♯','Re','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'];
  const REAL=['Do','Do♯','Re','Mi♭','Mi','Fa','Fa♯','Sol','Sol♯','La','Si♭','Si'];
  const LA=57, TOPE=7;
  const clase=n=>((n%12)+12)%12;
  // notas: alturas de la pieza, en orden. Devuelve la altura de la cuerda en el tetragrama
  function cuerda(notas, modo){
    if(!notas.length) return null;
    const m=MODOS[modo], fin=notas[notas.length-1];
    const max=Math.max(...notas), c=new Map(); notas.forEach(n=>c.set(n,(c.get(n)||0)+1));
    if(m){
      if(clase(fin)===m[0] || (clase(fin)===COFINAL[modo] && fin+m[1]<=max)) return fin+m[1];
      const l=notas.filter(n=>clase(n)===clase(m[0]+m[1])); if(l.length) notas=l;   // la nota de la cuerda, en su octava
    }
    let mejor=notas[0]; new Map(notas.map(n=>[n,c.get(n)])).forEach((v,n)=>{ if(v>c.get(mejor)) mejor=n; }); return mejor;
  }
  const alt=x=>Math.max(-TOPE,Math.min(TOPE,Math.round(+x||0)));
  const real=(nota,cda,a)=>nota-cda+LA+alt(a);           // altura que suena
  const hz=n=>440*Math.pow(2,(n-69)/12);
  return {cuerda, real, hz, alt, TOPE, LA, tetra:n=>TETRA[clase(n)], nombre:n=>REAL[clase(n)]};
})();
if(typeof module!=='undefined' && module.exports) module.exports=NotaClave;

// Guarda en cada renglón del SVG la nota que da su clave, y en el SVG, la cuerda (quedan en el HTML que se reutiliza)
function anotarNotas(svg, score, gabc){
  try{
    const notas=score.notations.flatMap(x=>x.notes||[]).map(n=>n.pitch.toInt()); if(!notas.length) return;
    const t=/^tono:\s*([^;]+);/m.exec(gabc), tono=t && SAL.tono(t[1]);
    let cda; const L=tono ? tono.tenor[tono.tenor.length-1] : (/^cuerda:\s*([a-m])/m.exec(gabc)||[])[1];
    if(L){ cda=score.startingClef.staffPositionToPitch('abcdefghijklm'.indexOf(L)-2).toInt(); }   // c = 0; las líneas, 1, 3, 5 y 7
    else cda=NotaClave.cuerda(notas, gabcModo(gabc));
    svg.setAttribute('data-cuerda', cda);
    const gs=[...svg.querySelectorAll('g.chantLine')];
    score.lines.forEach((l,i)=>{
      const n=score.notations.slice(l.notationsStartIndex, l.notationsStartIndex+l.numNotationsOnLine).find(x=>x.notes&&x.notes.length);
      if(!n || !gs[i]) return;
      gs[i].setAttribute('data-nota', n.notes[0].pitch.toInt()); gs[i].setAttribute('data-ni', n.notes[0].sourceIndex);
    });
  }catch(e){ console.warn("nota de la clave:",e); }   // sin la nota, la partitura queda como siempre
}
// Zona invisible sobre cada clave, de 44 px como mínimo (la clave mide unos 10)
function zonasClave(svg){
  if(!svg || S.notaClave===false || !svg.viewBox.baseVal) return;
  const cr=svg.getBoundingClientRect(); if(!cr.width) return;
  const k=svg.viewBox.baseVal.width/cr.width;   // unidades de la partitura por píxel
  svg.querySelectorAll('g.chantLine[data-nota]').forEach(g=>{
    const c=[...g.querySelectorAll('use')].find(u=>/Clef/.test(u.getAttribute('xlink:href')||u.getAttribute('href')||'')); if(!c) return;
    c.classList.add('clave');
    const b=c.getBoundingClientRect(), o=g.getBoundingClientRect(), m=g.getScreenCTM(); if(!m) return;
    const p=svg.createSVGPoint(); p.x=b.left+b.width/2; p.y=b.top+b.height/2; const q=p.matrixTransform(m.inverse());
    const an=44*k, al=Math.max(44*k, (b.height+16)*k), izq=(cr.left-m.e)/m.a;
    const r=document.createElementNS('http://www.w3.org/2000/svg','rect');
    r.setAttribute('class','clave-z'); r.setAttribute('x',Math.max(izq, q.x-an/2)); r.setAttribute('y',q.y-al/2);
    r.setAttribute('width',an); r.setAttribute('height',al); g.appendChild(r);
  });
}

/* Sonido: un timbre de flauta de órgano, sostenido, hecho con Web Audio (sin archivos). */
const NT={ctx:null, osc:null, gan:null, g:null, espera:0, duerme:0, act:null};
function sonidoCtx(){
  if(!NT.ctx){ const A=window.AudioContext||window.webkitAudioContext; if(!A) return null; NT.ctx=new A(); }
  return NT.ctx;
}
// El iPhone solo deja sonar después de un toque completo: el primero de la app lo habilita, en silencio
function habilitarSonido(){
  if(S.notaClave===false){ return; }
  const c=sonidoCtx(); if(!c) return;
  document.removeEventListener('click',habilitarSonido,true);
  try{ const b=c.createBufferSource(); b.buffer=c.createBuffer(1,1,22050); b.connect(c.destination); b.start(0); c.resume().then(dormirSonido,()=>{}); }catch(e){}
}
document.addEventListener('click',habilitarSonido,true);
// Sin sonar nada, el audio se suspende (batería) y devuelve la sesión al sistema
function dormirSonido(){
  clearTimeout(NT.duerme);
  NT.duerme=setTimeout(()=>{ if(NT.osc || !NT.ctx) return; NT.ctx.suspend().catch(()=>{}); try{ if(navigator.audioSession) navigator.audioSession.type='auto'; }catch(e){} },600);
}
function sonar(n){
  const c=sonidoCtx(); if(!c) return;
  clearTimeout(NT.duerme);
  if(NT.osc){ NT.osc.frequency.setTargetAtTime(NotaClave.hz(n), c.currentTime, .015); return; }
  // en el iPhone, que suene aunque esté en silencio (como un video): solo mientras dura la nota
  try{ if(navigator.audioSession) navigator.audioSession.type='playback'; }catch(e){}
  if(c.state!=='running') c.resume().catch(()=>{});
  const o=c.createOscillator(), g=c.createGain();
  if(!NT.onda) NT.onda=c.createPeriodicWave(new Float32Array(8), new Float32Array([0,1,.5,.3,.14,.08,.05,.03]));
  o.setPeriodicWave(NT.onda); o.frequency.value=NotaClave.hz(n);
  g.gain.setValueAtTime(0,c.currentTime); g.gain.setTargetAtTime(.3,c.currentTime,.03);
  o.connect(g).connect(c.destination); o.start(); NT.osc=o; NT.gan=g;
}
function callar(){
  const o=NT.osc, g=NT.gan, c=NT.ctx; NT.osc=NT.gan=null; if(!o) return;
  g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0,c.currentTime,.05); o.stop(c.currentTime+.35);
  dormirSonido();
}
let _breve=0;
function sonarBreve(n, ms=900){ clearTimeout(_breve); sonar(n); _breve=setTimeout(callar,ms); }

/* Gesto. Con el dedo hay que apoyar un instante (140 ms), para que desplazar la página desde ahí no suene; con el mouse, enseguida. */
const NOTA_ESPERA=140, NOTA_PASO=16;   // px por medio tono
function notaCartel(){
  const a=NT.act; let v=$('#nota-v');
  if(!a){ if(v) v.remove(); return; }
  if(!v){ v=document.createElement('div'); v.id='nota-v'; v.className='nota-v'; v.setAttribute('role','status'); document.body.appendChild(v); }
  const r=NotaClave.real(a.nota,a.cuerda,S.notaAlt);
  v.innerHTML=`<b>${NotaClave.tetra(a.nota)}</b><span>suena ${NotaClave.nombre(r)}</span><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 9.5 12 5l4.5 4.5M7.5 14.5 12 19l4.5-4.5"/></svg>`;
  if(!v.dataset.p){ const b=a.clave.getBoundingClientRect(), h=v.offsetHeight, top=b.top-h-14;   // a la derecha y arriba de la clave: el dedo no lo tapa
    v.style.left=Math.min(b.right+22, innerWidth-v.offsetWidth-12)+'px'; v.style.top=Math.max(12,top)+'px'; v.dataset.p='1'; }
}
function notaEmpieza(q){
  const g=q.zona.closest('g.chantLine'), svg=q.zona.ownerSVGElement;
  NT.act={...q, nota:+g.dataset.nota, cuerda:+svg.dataset.cuerda, alt0:NotaClave.alt(S.notaAlt), clave:g.querySelector('.clave'),
    marca:[g.querySelector('.clave'), ...g.querySelectorAll(`use[source-index="${g.dataset.ni}"]:not(.clave)`)]};
  NT.act.marca.forEach(x=>x.classList.add('suena'));
  clearTimeout(_breve);
  sonar(NotaClave.real(NT.act.nota,NT.act.cuerda,S.notaAlt)); notaCartel();
}
function notaTermina(suelta){
  clearTimeout(NT.espera); NT.g=null;
  const a=NT.act; if(!a) return; NT.act=null;
  a.marca.forEach(x=>x.classList.remove('suena')); notaCartel();
  if(NotaClave.alt(S.notaAlt)!==a.alt0) guardar();
  // si el sistema no lo dejó sonar antes de soltar (iPhone, primer toque), suena ahora, breve
  if(suelta && NT.ctx && NT.ctx.state!=='running'){ callar(); sonarBreve(NotaClave.real(a.nota,a.cuerda,S.notaAlt)); }
  else callar();
}
document.addEventListener('pointerdown',e=>{
  if(NT.g || NT.act){ if(!e.isPrimary) notaTermina(); return; }   // un segundo dedo: es un pellizco
  if(S.notaClave===false || !e.isPrimary || (e.pointerType==='mouse' && e.button!==0)) return;
  const z=e.target.closest && e.target.closest('.clave-z'); if(!z) return;
  const q={zona:z, id:e.pointerId, x:e.clientX, y:e.clientY}; NT.g=q;
  if(e.pointerType==='touch') NT.espera=setTimeout(()=>{ if(NT.g===q) notaEmpieza(q); },NOTA_ESPERA);
  else { e.preventDefault(); notaEmpieza(q); }
},true);
document.addEventListener('pointermove',e=>{
  const q=NT.g; if(!q || e.pointerId!==q.id) return;
  if(!NT.act){ if(Math.hypot(e.clientX-q.x,e.clientY-q.y)>8) notaTermina(); return; }
  const v=NotaClave.alt(NT.act.alt0+Math.trunc((q.y-e.clientY)/NOTA_PASO)); if(v===NotaClave.alt(S.notaAlt)) return;
  S.notaAlt=v; sonar(NotaClave.real(NT.act.nota,NT.act.cuerda,v)); notaCartel();
},true);
document.addEventListener('pointerup',e=>{ if(NT.g && e.pointerId===NT.g.id) notaTermina(true); },true);
document.addEventListener('pointercancel',e=>{ if(NT.g && e.pointerId===NT.g.id) notaTermina(); },true);
// mientras suena, el dedo cambia la altura y no desplaza la página
document.getElementById('main').addEventListener('touchmove',e=>{ if(NT.act && e.cancelable) e.preventDefault(); },{passive:false});
addEventListener('blur',()=>notaTermina()); document.addEventListener('visibilitychange',()=>{ if(document.hidden){ notaTermina(); callar(); } });
addEventListener('popstate',()=>notaTermina());

// Opciones, grupo «Canto»: el interruptor y, encendido, la altura (lo mismo que deslizar sobre la clave)
function opcionNota(){
  const on=S.notaClave!==false, a=NotaClave.alt(S.notaAlt);
  return sw('notaclave',on,'Nota en la clave','Mantener apretada la clave del tetragrama da la primera nota; deslizar hacia arriba o abajo cambia la altura')
    +(on?`<div class="tam nota-alt"><button data-act="notabaja" aria-label="Más grave" ${a<=-NotaClave.TOPE?'disabled':''}>♭</button><span>Cuerda en ${NotaClave.nombre(NotaClave.LA+a)}</span><button data-act="notasube" aria-label="Más agudo" ${a>=NotaClave.TOPE?'disabled':''}>♯</button></div>`:'');
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act^="nota"]'); if(!b || !/^nota(clave|baja|sube)$/.test(b.dataset.act)) return;
  const act=b.dataset.act;
  if(act==='notaclave'){ S.notaClave=S.notaClave===false; if(S.vista==='hora') pintar($('#main')); }
  else { S.notaAlt=NotaClave.alt((+S.notaAlt||0)+(act==='notasube'?1:-1)); sonarBreve(NotaClave.LA+S.notaAlt); }
  guardar();
  const sb=$('#capa .sheet-b'), st=sb?sb.scrollTop:0; hojaOpciones(); const nb=$('#capa .sheet-b'); if(nb) nb.scrollTop=st;
  const f=$(`#capa [data-act="${act}"]`); if(f && !f.disabled) f.focus({preventScroll:true});
});
