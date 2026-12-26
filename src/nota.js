/* ---------- La nota de la clave (22/12/2026; en main, apagada por defecto, desde el 24/12/2026) ----------
   Solo funciona si se activa en Opciones → Canto → «Escuchar la melodía» (S.notaClave===true).
   Mantener apretada la clave de un tetragrama hace sonar la primera nota de ese renglón, para tomar la nota antes de cantar, y
   abre al lado un cartel chico con cinco controles en cruz: en el centro, escuchar o parar (ver «OIR»); arriba y abajo, la altura, de a medio tono; a la izquierda y a la derecha, más lento y más rápido.
   El cartel queda abierto al soltar y se cierra al tocar afuera. La altura se cambia solo con sus botones, no arrastrando el
   dedo (Juana, 24/12/2026). La altura (S.notaAlt) y la velocidad (S.notaVel) valen para todas las piezas y se recuerdan.

   Es una ayuda para entonar, no para aprender la pieza: toca un tramo y se detiene; otro toque sigue con el que viene.

   Altura. El tetragrama no fija la altura real: se fija la de la cuerda (la dominante del modo), por defecto en La, así todas las piezas quedan en una altura cómoda y las del mismo modo no saltan. La cuerda se sabe:
   - en la salmodia, por el tono (encabezado «tono:» del GABC);
   - en lo demás, por el modo, si la pieza termina en la final de ese modo (o en su cofinal);
   - si termina en otra nota (Salva nos, En clara vox), es la nota de la cuerda de ese modo que haya en la pieza;
   - sin modo (la invocación, el Nunc dimíttis), la nota que más se repite, o la que diga el encabezado «cuerda:» del GABC
     (una letra): el Ángelus, para que sus cuatro partes queden a la misma altura.
   Las alturas van en semitonos (como MIDI): La = 57 (220 Hz); suena una octava más arriba, en el registro de la flauta. */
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
  // velocidad: cada paso, un 12 %; el 0, 150 notas por minuto
  const TOPEV=6, vel=x=>Math.max(-TOPEV,Math.min(TOPEV,Math.round(+x||0))), factor=v=>Math.pow(1.12,vel(v)), pulso=v=>.4/factor(v);
  // De la secuencia a los pasos que suenan: {h: altura o null (pausa), d: pulsos, luz: [[renglón, nota]…], liga}. Con «abrevia»,
  // más de tres notas iguales seguidas (la cuerda del salmo) duran tres pulsos en total: se oye enseguida lo que cambia
  const CUERDA=3;
  function pasos(sec, abrevia){
    const out=[];
    for(let i=0;i<sec.length;){
      const h=sec[i][0]; let j=i+1; if(h!=null) while(j<sec.length && sec[j][0]===h) j++;
      const T=sec.slice(i,j), luz=T.map(x=>[x[2],x[3]]);
      if(abrevia && h!=null && T.length>CUERDA) for(let k=0;k<CUERDA;k++) out.push({h, d:k===CUERDA-1?Math.max(1,T[T.length-1][1]):1, luz, liga:0});
      else T.forEach((x,k)=>out.push({h, d:x[1], luz:h==null?[]:[luz[k]], liga:x[4]||0}));
      i=j;
    }
    return out;
  }
  // Cuántas notas hay antes del primer asterisco (la entonación); 0 si no lo tiene
  function hastaAsterisco(gabc){
    const c=gabc.slice(gabc.indexOf('%%')+2).replace(/\([cf]b?\d\)/,''), i=c.indexOf('*'); if(i<0) return 0;
    return (c.slice(0,i).match(/\([^)]*\)/g)||[]).reduce((n,g)=>n+(g.replace(/\[[^\]]*\]/g,'').replace(/[a-m][xy#]/g,'').match(/[a-m]/gi)||[]).length,0);
  }
  // Dónde está la primera pausa desde la nota i (en el salmo, la flexa, el metro o el final del verso)
  function primeraPausa(sec, i){ const k=sec.findIndex((x,j)=>j>i && x[0]==null); return k<0 ? sec.length : k; }
  const alt=x=>Math.max(-TOPE,Math.min(TOPE,Math.round(+x||0)));
  const real=(nota,cda,a)=>nota-cda+LA+alt(a);           // altura que suena
  const hz=n=>440*Math.pow(2,(n-69)/12);
  return {hastaAsterisco, primeraPausa, pasos, vel, factor, pulso, TOPEV, cuerda, real, hz, alt, TOPE, LA, tetra:n=>TETRA[clase(n)], nombre:n=>REAL[clase(n)]};
})();
if(typeof module!=='undefined' && module.exports) module.exports=NotaClave;

// Cómo se escucha cada pieza: corte, la pausa más chica en la que se detiene (en pulsos, como en «secuencia»); abrevia, si las
// notas repetidas de la cuerda duran solo tres pulsos; hasta, si termina en la nota de ese número; solo, si termina en la primera pausa. Sin nada (himnos, antífonas y
// lo demás): se detiene en cada pausa, aunque sea chica, y en el asterisco, y no abrevia.
const OIR={
  invocacion:{abrevia:true, corte:1.6},    // por partes: hasta la barra entera o la doble
  responsorio:{abrevia:true, corte:2.2},   // hasta la doble barra
  salmo:{abrevia:true, corte:2.2, solo:true},   // salmos: solo hasta la flexa o el metro (el renglón de la clave), y no sigue (Juana, 26/12/2026)
  cantico:{abrevia:true, corte:2.2},       // cánticos evangélicos en latín: el verso
};

// Guarda en cada renglón del SVG la nota que da su clave, y en el SVG, la cuerda (quedan en el HTML que se reutiliza)
function anotarNotas(svg, score, gabc){
  try{
    const notas=score.notations.flatMap(x=>x.notes||[]).map(n=>n.pitch.toInt()); if(!notas.length) return;
    const t=/^tono:\s*([^;]+);/m.exec(gabc), tono=t && SAL.tono(t[1]);
    let cda; const L=tono ? tono.tenor[tono.tenor.length-1] : (/^cuerda:\s*([a-m])/m.exec(gabc)||[])[1];
    if(L){ cda=score.startingClef.staffPositionToPitch('abcdefghijklm'.indexOf(L)-2).toInt(); }   // c = 0; las líneas, 1, 3, 5 y 7
    else cda=NotaClave.cuerda(notas, gabcModo(gabc));
    svg.setAttribute('data-cuerda', cda);
    svg.setAttribute('data-sec', JSON.stringify(secuencia(score)));
    const gs=[...svg.querySelectorAll('g.chantLine')];
    score.lines.forEach((l,i)=>{
      const n=score.notations.slice(l.notationsStartIndex, l.notationsStartIndex+l.numNotationsOnLine).find(x=>x.notes&&x.notes.length);
      if(!n || !gs[i]) return;
      gs[i].setAttribute('data-nota', n.notes[0].pitch.toInt()); gs[i].setAttribute('data-ni', n.notes[0].sourceIndex);
    });
  }catch(e){ console.warn("nota de la clave:",e); }   // sin la nota, la partitura queda como siempre
}
// La pieza como sonidos: [altura, pulsos, renglón, índice de la nota en el SVG, 1 si sigue ligada a la anterior]; los silencios
// de las pausas, [null, pulsos, renglón]. Cada nota vale un pulso; con punto, dos; con episema o antes de un quilisma, algo más.
function secuencia(score){
  const X=exsurge, sec=[], es=(n,k)=>X[k] && n instanceof X[k];
  score.lines.forEach((l,r)=>{
    for(const n of score.notations.slice(l.notationsStartIndex, l.notationsStartIndex+l.numNotationsOnLine)){
      if(n.notes && n.notes.length){
        n.notes.forEach((o,i)=>{
          const h=o.pitch.toInt(), ant=sec[sec.length-1];
          if(o.shape===X.NoteShape.Quilisma && ant && ant[0]!=null) ant[1]=Math.max(ant[1],1.6);
          const liga=ant && ant[0]===h && (i>0 || !(n.hasLyrics && n.hasLyrics())) ? 1 : 0;   // misma nota en la misma sílaba
          sec.push([h, o.morae&&o.morae.length ? 2 : o.episemata&&o.episemata.length ? 1.4 : 1, r, o.sourceIndex, liga]);
        });
      } else if(n.isDivider && sec.length){
        const p=es(n,'Virgula')?.3 : es(n,'QuarterBar')?.5 : es(n,'HalfBar')||es(n,'DominicanBar')?1 : es(n,'FullBar')?1.6 : 2.2;
        if(sec[sec.length-1][0]==null) sec[sec.length-1][1]=Math.max(p,sec[sec.length-1][1]); else sec.push([null,p,r]);
      } else if(sec.length && sec[sec.length-1][0]!=null && (n.lyrics||[]).some(l=>/\*/.test(l.originalText||l.text||''))) sec.push([null,.5,r]);   // asterisco sin barra
    }
  });
  while(sec.length && sec[sec.length-1][0]==null) sec.pop();
  return sec;
}
// Zona invisible sobre cada clave, de 44 px como mínimo (la clave mide unos 10)
function zonasClave(svg){
  if(!svg || S.notaClave!==true || !svg.viewBox.baseVal) return;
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

/* Sonido: un timbre de flauta, suave y claro, hecho con Web Audio (sin archivos). Cada nota es un sonido aparte: al cambiar, uno
   se apaga mientras el otro entra, sin deslizarse de una altura a la otra. */
const NT={ctx:null, voz:null, g:null, espera:0, duerme:0, act:null, onda:null};
function nuevaVoz(c, n, t){
  if(!NT.onda || NT.onda.c!==c) NT.onda={c, w:c.createPeriodicWave(new Float32Array(6), new Float32Array([0,1,.2,.09,.02,.008]), {disableNormalization:true})};
  const o=c.createOscillator(), g=c.createGain(), v=c.createOscillator(), vg=c.createGain();
  o.setPeriodicWave(NT.onda.w); o.frequency.value=NotaClave.hz(n+12);
  g.gain.setValueAtTime(0,t); g.gain.setTargetAtTime(.24,t,.022);
  v.frequency.value=4.8; vg.gain.setValueAtTime(0,t); vg.gain.setTargetAtTime(4,t+.45,.3); v.connect(vg).connect(o.detune);   // vibrato apenas, en las notas largas
  o.connect(g).connect(c.destination); o.start(t); v.start(t);
  return {n, fin(t, tau=.022){ t=Math.max(t,c.currentTime); g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0,t,tau); o.stop(t+tau*9); v.stop(t+tau*9); }};
}
function sonidoCtx(){
  if(!NT.ctx){ const A=window.AudioContext||window.webkitAudioContext; if(!A) return null; NT.ctx=new A(); }
  return NT.ctx;
}
// El iPhone solo deja sonar después de un toque completo: el primero de la app lo habilita, en silencio
function habilitarSonido(){
  if(S.notaClave!==true) return;
  const c=sonidoCtx(); if(!c) return;
  document.removeEventListener('click',habilitarSonido,true);
  try{ const b=c.createBufferSource(); b.buffer=c.createBuffer(1,1,22050); b.connect(c.destination); b.start(0); c.resume().then(dormirSonido,()=>{}); }catch(e){}
}
document.addEventListener('click',habilitarSonido,true);
// Sin sonar nada, el audio se suspende (batería) y devuelve la sesión al sistema
function dormirSonido(){
  clearTimeout(NT.duerme);
  NT.duerme=setTimeout(()=>{ if(NT.voz || !NT.ctx) return; NT.ctx.suspend().catch(()=>{}); try{ if(navigator.audioSession) navigator.audioSession.type='auto'; }catch(e){} },600);
}
function sonar(n){
  const c=sonidoCtx(); if(!c) return;
  clearTimeout(NT.duerme);
  // en el iPhone, que suene aunque esté en silencio (como un video): solo mientras dura la nota
  if(!NT.voz) try{ if(navigator.audioSession) navigator.audioSession.type='playback'; }catch(e){}
  if(c.state!=='running') c.resume().catch(()=>{});
  if(NT.voz) NT.voz.fin(c.currentTime);
  NT.voz=nuevaVoz(c, n, c.currentTime);
}
function callar(){
  const v=NT.voz; NT.voz=null; if(!v) return;
  v.fin(NT.ctx.currentTime,.05); dormirSonido();
}
let _breve=0;
function sonarBreve(n, ms=900){ clearTimeout(_breve); sonar(n); _breve=setTimeout(callar,ms); }


/* Reproducción. Cada nota se agenda un instante antes, con el reloj del audio. */
const TOCA={on:false, sec:null, i:0, t:0, timer:0, svg:null, cda:0, luz:[]};
function apagarLuz(){ TOCA.luz.forEach(x=>x.classList.remove('suena')); TOCA.luz=[]; }
// Pasos que se tocan desde un renglón (o desde un índice). 
function pasosDe(p){
  const sec=JSON.parse(p.svg.dataset.sec||'[]'), i=sec.findIndex(x=>x[2]>=p.renglon && x[0]!=null);
  if(i<0) return [];
  // solo la entonación (hasta el asterisco), si el renglón empieza dentro de ella
  let fin=sec.length;
  if(p.oir.hasta) for(let k=0,n=0;k<sec.length;k++) if(sec[k][0]!=null && ++n===p.oir.hasta){ if(k>=i) fin=k+1; break; }
  if(p.oir.solo) fin=NotaClave.primeraPausa(sec,i);
  return NotaClave.pasos(sec.slice(i,fin), !!p.oir.abrevia);
}
function encender(luz){
  apagarLuz(); const L=TOCA.svg ? TOCA.svg.querySelectorAll('g.chantLine') : [];
  luz.forEach(([r,k])=>{ if(L[r]) TOCA.luz.push(...L[r].querySelectorAll(`use[source-index="${k}"]:not(.clave)`)); });
  TOCA.luz.forEach(u=>u.classList.add('suena'));
}
function tocar(){
  const p=PANEL; if(!p.svg) return;
  const sec=p.pasos||(p.pasos=pasosDe(p)); if(!sec.length) return;
  const i=p.sigue||0;   // el tramo que sigue
  clearTimeout(_breve); callar();
  const c=sonidoCtx(); if(!c) return;
  Object.assign(TOCA,{on:true, sec, i, svg:p.svg, cda:p.cuerda});
  const empezar=()=>{ if(!TOCA.on || TOCA.sec!==sec) return; TOCA.t=c.currentTime+.06; tocarPaso(); };
  clearTimeout(NT.duerme); try{ if(navigator.audioSession) navigator.audioSession.type='playback'; }catch(e){}
  if(c.state==='running') empezar(); else c.resume().then(empezar,()=>parar());
  panelDibujar();
}
function tocarPaso(){
  if(!TOCA.on) return;
  if(!TOCA.svg.isConnected){ cerrarPanel(); return; }
  const x=TOCA.sec[TOCA.i], c=NT.ctx, t=Math.max(TOCA.t,c.currentTime);
  if(!x){ esperarTramo(0); return; }
  if(x.h==null && x.d>=(PANEL.oir.corte||0)){ esperarTramo(TOCA.i+1); return; }
  if(x.h==null){ if(NT.voz) NT.voz.fin(t,.04); NT.voz=null; }
  else {
    if(!x.liga || !NT.voz){   // si la nota se repite en otra sílaba, la anterior se corta un instante antes
      const h=NotaClave.real(x.h,TOCA.cda,S.notaAlt);
      if(NT.voz) NT.voz.fin(NT.voz.n===h ? t-.05 : t);
      NT.voz=nuevaVoz(c,h,t);
    }
    encender(x.luz);
  }
  TOCA.t=t+x.d*NotaClave.pulso(S.notaVel); TOCA.i++;
  TOCA.timer=setTimeout(tocarPaso, Math.max(0,(TOCA.t-c.currentTime)*1000-70));
}
// Al terminar un tramo (o la pieza): calla y deja listo el que sigue, con su primera nota en rojo y en el cartel
function esperarTramo(i){
  parar(); const x=PANEL.pasos && PANEL.pasos[i]; if(!x || !PANEL.el) return;
  PANEL.sigue=i; PANEL.nota=x.h; if(i) encender(x.luz); panelDibujar();
}
function parar(){ if(!TOCA.on) return; TOCA.on=false; clearTimeout(TOCA.timer); apagarLuz(); callar(); panelDibujar(); }

/* Cartel con los controles en cruz. Va en la página (no fijo): se desplaza con la partitura. */
const PANEL={el:null, svg:null, renglon:0, nota:0, cuerda:0, oir:{}, dice:0};
const ICO_NT={
  // altura: sostenido y bemol; velocidad: las flechas del desplazamiento automático, acostadas (una, lento; tres, rápido), todas hacia la derecha
  sube:'<path d="M9.5 5v15M14.5 4v15M6.5 10.2l11-2.4M6.5 16.2l11-2.4"/>', baja:'<path d="M9 3.5v16c3.2-1.7 6.2-4 6.2-6.6 0-3-3.6-3.3-6.2-.9"/>',
  lento:'<path d="M9.5 7l5 5-5 5"/>', rapido:'<path d="M4.5 7l5 5-5 5M9.5 7l5 5-5 5M14.5 7l5 5-5 5"/>',
  tocar:'<path class="r" d="M8.5 5.8v12.4L18.5 12z"/>', parar:'<rect class="r" x="7" y="7" width="10" height="10" rx="1.5"/>'};
const icoNT=k=>`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICO_NT[k]}</svg>`;
function abrirPanel(clave, g, svg){
  cerrarPanel();
  const v=document.createElement('div'); v.id='nota-v'; v.className='nota-v'; v.setAttribute('role','group'); v.setAttribute('aria-label','Escuchar la melodía');
  v.innerHTML=`<p class="nota-t" role="status"></p><div class="nota-c">`
    +[['sube','Más agudo'],['lento','Más lento'],['tocar','Escuchar'],['rapido','Más rápido'],['baja','Más grave']].map(([k,t])=>`<button class="nota-b nota-${k}" data-nota-b="${k}" aria-label="${t}">${icoNT(k)}</button>`).join('')+`</div>`;
  document.body.appendChild(v);
  Object.assign(PANEL,{el:v, svg, renglon:[...svg.querySelectorAll('g.chantLine')].indexOf(g), nota:+g.dataset.nota, cuerda:+svg.dataset.cuerda,
    oir:(GAB.get(svg.parentNode.dataset.g)||{}).oir||{}, pasos:null, sigue:0});
  panelDibujar();
  // a la derecha de la clave, para que el dedo no lo tape, y arriba del renglón; si no hay lugar, debajo
  const b=clave.getBoundingClientRect(), r=g.getBoundingClientRect(), barra=$('#top'), tope=(barra?Math.max(0,barra.getBoundingClientRect().bottom):0)+6, h=v.offsetHeight;
  const y=b.top-h-14>=tope ? b.top-h-14 : r.bottom+8;
  v.style.left=Math.min(b.right+24, document.documentElement.clientWidth-v.offsetWidth-10)+scrollX+'px'; v.style.top=y+scrollY+'px';
}
function panelDibujar(dice){
  const v=PANEL.el; if(!v) return;
  const q=v.querySelector('.nota-t'), r=NotaClave.real(PANEL.nota,PANEL.cuerda,S.notaAlt);
  const nota=`<b>${NotaClave.tetra(PANEL.nota)}</b> suena ${NotaClave.nombre(r)}`;
  clearTimeout(PANEL.dice);
  if(dice){ q.textContent=dice; PANEL.dice=setTimeout(()=>{ q.innerHTML=nota; },1500); } else q.innerHTML=nota;
  const b=v.querySelector('[data-nota-b="tocar"]');
  if(b.dataset.on!==String(TOCA.on)){ b.dataset.on=TOCA.on; b.innerHTML=icoNT(TOCA.on?'parar':'tocar'); b.setAttribute('aria-label',TOCA.on?'Parar':'Escuchar'); }
  const a=NotaClave.alt(S.notaAlt), w=NotaClave.vel(S.notaVel), lim=(k,x)=>v.querySelector(`[data-nota-b="${k}"]`).setAttribute('aria-disabled',x);
  lim('sube',a>=NotaClave.TOPE); lim('baja',a<=-NotaClave.TOPE); lim('rapido',w>=NotaClave.TOPEV); lim('lento',w<=-NotaClave.TOPEV);
}
function cerrarPanel(){ parar(); apagarLuz(); clearTimeout(PANEL.dice); if(PANEL.el) PANEL.el.remove(); PANEL.el=PANEL.svg=null; }
function ponerAltura(v){
  v=NotaClave.alt(v); if(v===NotaClave.alt(S.notaAlt)) return false;
  S.notaAlt=v;
  if(TOCA.on){ const x=TOCA.sec[TOCA.i-1]; if(x && x.h!=null && NT.voz) sonar(NotaClave.real(x.h,TOCA.cda,v)); }
  panelDibujar(); return true;
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-nota-b]'); if(!b || !PANEL.el) return;
  const k=b.dataset.notaB;
  if(k==='tocar'){ if(TOCA.on) parar(); else tocar(); return; }
  if(k==='sube'||k==='baja'){
    ponerAltura(NotaClave.alt(S.notaAlt)+(k==='sube'?1:-1)); guardar();
    if(!TOCA.on) sonarBreve(NotaClave.real(PANEL.nota,PANEL.cuerda,S.notaAlt));
  } else { S.notaVel=NotaClave.vel(NotaClave.vel(S.notaVel)+(k==='rapido'?1:-1)); guardar(); panelDibujar(`Velocidad ${Math.round(NotaClave.factor(S.notaVel)*100)} %`); }
});
// Tocar afuera cierra el cartel y calla (desplazar la página, no). El toque que lo abrió no cuenta
let _notaFin=0;
document.addEventListener('click',e=>{ if(PANEL.el && !NT.act && performance.now()-_notaFin>350 && !e.target.closest('.nota-v,.clave-z')) cerrarPanel(); },true);
document.addEventListener('keydown',e=>{ if(e.key==='Escape' && PANEL.el){ cerrarPanel(); e.stopImmediatePropagation(); } },true);

/* Gesto. Hay que sostener un poco (350 ms, también con el mouse), para que no suene por un toque sin querer. */
const NOTA_ESPERA=350;
function notaEmpieza(q){
  const g=q.zona.closest('g.chantLine'), svg=q.zona.ownerSVGElement, clave=g.querySelector('.clave');
  abrirPanel(clave, g, svg);
  NT.act={...q, nota:+g.dataset.nota, cuerda:+svg.dataset.cuerda,
    marca:[clave, ...g.querySelectorAll(`use[source-index="${g.dataset.ni}"]:not(.clave)`)]};
  NT.act.marca.forEach(x=>x.classList.add('suena'));
  clearTimeout(_breve); callar();
  sonar(NotaClave.real(NT.act.nota,NT.act.cuerda,S.notaAlt));
}
function notaTermina(suelta){
  clearTimeout(NT.espera); NT.g=null;
  const a=NT.act; if(!a) return; NT.act=null; _notaFin=performance.now();
  a.marca.forEach(x=>x.classList.remove('suena'));
  // si el sistema no lo dejó sonar antes de soltar (iPhone, primer toque), suena ahora, breve
  const muda=suelta && NT.ctx && NT.ctx.state!=='running'; callar();
  if(muda) sonarBreve(NotaClave.real(a.nota,a.cuerda,S.notaAlt));
}
document.addEventListener('pointerdown',e=>{
  if(NT.g || NT.act){ if(!e.isPrimary) notaTermina(); return; }   // un segundo dedo: es un pellizco
  if(S.notaClave!==true || !e.isPrimary || (e.pointerType==='mouse' && e.button!==0)) return;
  const z=e.target.closest && e.target.closest('.clave-z'); if(!z) return;
  const q={zona:z, id:e.pointerId, x:e.clientX, y:e.clientY}; NT.g=q;
  if(e.pointerType==='mouse') e.preventDefault();
  NT.espera=setTimeout(()=>{ if(NT.g===q) notaEmpieza(q); },NOTA_ESPERA);
},true);
document.addEventListener('pointermove',e=>{
  const q=NT.g; if(!q || e.pointerId!==q.id) return;
  if(!NT.act && Math.hypot(e.clientX-q.x,e.clientY-q.y)>8) notaTermina();   // antes de sonar, mover el dedo es desplazar la página
},true);
document.addEventListener('pointerup',e=>{ if(NT.g && e.pointerId===NT.g.id) notaTermina(true); },true);
document.addEventListener('pointercancel',e=>{ if(NT.g && e.pointerId===NT.g.id) notaTermina(); },true);
// mientras suena, mover el dedo no hace nada: ni cambia la altura ni desplaza la página
document.getElementById('main').addEventListener('touchmove',e=>{ if(NT.act && e.cancelable) e.preventDefault(); },{passive:false});
const notaCorte=()=>{ notaTermina(); parar(); clearTimeout(_breve); callar(); };
addEventListener('blur',()=>notaTermina()); document.addEventListener('visibilitychange',()=>{ if(document.hidden) notaCorte(); });
addEventListener('popstate',()=>{ notaTermina(); cerrarPanel(); });

// Opciones, grupo «Canto»: el interruptor. La altura y la velocidad se cambian en el cartel
function opcionNota(){ return sw('notaclave',S.notaClave===true,'Escuchar la melodía','Mantener apretada la clave del tetragrama da la primera nota y abre los controles'); }
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act="notaclave"]'); if(!b) return;
  S.notaClave=S.notaClave!==true; guardar(); cerrarPanel(); if(S.vista==='hora') pintar($('#main'));
  const sb=$('#capa .sheet-b'), st=sb?sb.scrollTop:0; hojaOpciones(); const nb=$('#capa .sheet-b'); if(nb) nb.scrollTop=st;
  const f=$('#capa [data-act="notaclave"]'); if(f) f.focus({preventScroll:true});
});
