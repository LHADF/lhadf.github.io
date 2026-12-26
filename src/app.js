/* ================== Cervus (LH ADF) ================== */
const SAL=window.Salmodia, CP=window.Completas;
let D=null; // Completas del día elegido (src/completas.js)
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- Estado ---------- */
const DEF={vista:'hoy', rito:'novus', modo:'canto', salmos:'primer', trad:true,
  zoom:1, theme:'light', tonos:{}, himno:{}, mariana:{}, examen:false, precesTodas:false, cal:'', cantado:true};
let S=DEF;
try{ const g=JSON.parse(localStorage.getItem('septies')||'null'); if(g){ S=Object.assign({},DEF,g); delete S.ves; if(!g.modo) S.modo=g.canto?'canto':(g.lengua==='es'?'es':'la');
  if(g.cal==null) S.cal=g.region==='PGY'?'PGY':''; delete S.region;   // antes se elegía país en Opciones; ahora, calendario en el inicio
  if(g.zoom==null) S.zoom=(g.lec||1.2)/1.2*({g:1.15,mg:1.3,max:1.5}[g.esc]||1);   // antes había dos controles (texto y aplicación): se unifican
  S.zoom=Math.min(2,Math.max(.8,Math.round(S.zoom*10)/10)); delete S.lec; delete S.esc; } }catch(e){}
if(S.salmos!=='primer') S.salmos='primer';   // ya no hay opción para cambiarlo: un valor viejo guardado («sin partitura») dejaba los salmos sin partitura
if(S.theme!=='dark') S.theme='light'; // claro por defecto; oscuro solo si se elige
// Reinicio único (como en el Cantoral): todos vuelven a claro una vez; si después eligen oscuro, se respeta
try{ if(!localStorage.getItem('temaClaro2026')){ S.theme='light'; localStorage.setItem('temaClaro2026','1'); guardar(); } }catch(e){}
S.antGreg=true; delete S.respCanto;
/* Una sola versión: Liturgia de las Horas en modo canto (salmos y lecturas en español pautado, lo demás en latín) */
S.rito='novus'; S.modo='canto';
function aplicarModo(kind, sec){
  S.canto = S.modo==='canto';
  if(sec && sec.la){ S.lengua=S.trad?'bi':'la'; return; }   // «Solo latín»: el latín (y su traducción, si está activa)
  if(sec && sec.es){ S.lengua='es'; return; } // textos de la base en español
  if(S.modo==='es') S.lengua='es';
  else if(S.modo==='la') S.lengua='bi';
  // salmos y lecturas en español; el cántico evangélico, todo en latín
  else S.lengua = ((kind==='salmo'&&!(sec&&sec.cantico))||kind==='lectura') ? 'es' : (S.trad?'bi':'la');
}
aplicarModo();
function guardar(){ try{ const {lengua,canto,antGreg,fecha,_marDia,_varDia,_prep,_elige,difuntos,comunOn,comunPrim,comunElige,...g}=S; localStorage.setItem('septies',JSON.stringify(g)); }catch(e){} }
let DH=null; // la hora abierta cuando no es Completas (Laudes o Vísperas)
const MAYORES={laudes:'Laudes', visperas:'Visperas', oficio:'Oficio', tercia:'Tercia', sexta:'Sexta', nona:'Nona'};
// Archivo de datos de cada hora (Tercia, Sexta y Nona comparten el de la Hora intermedia)
const ARCHIVO={laudes:'laudes', visperas:'visperas', oficio:'oficio', tercia:'intermedia', sexta:'intermedia', nona:'intermedia'};
const cargada=h=>!!window[(ARCHIVO[h]||h).toUpperCase()];
const R=()=> (S.vista==='hora' && MAYORES[S.hora] && DH) || D;
// Los datos de Laudes y de Vísperas van en archivos aparte: se cargan recién al abrir la hora
const _carga={};
function cargarHora(h){
  const a=ARCHIVO[h]||h;
  if(window[a.toUpperCase()]) return Promise.resolve();
  if(!_carga[a]) _carga[a]=new Promise((ok,mal)=>{ const sc=document.createElement('script'); sc.src=(window.HORAS_URL||{})[a]||a+'.js'; sc.onload=ok; sc.onerror=()=>{ _carga[a]=null; mal(); }; document.head.appendChild(sc); });
  return _carga[a];
}
const VES=()=>'es';
// Día litúrgico de hoy: antes de las 5 de la mañana, todavía son las Completas de ayer
function fechaHoy(){ const d=new Date(); if(d.getHours()<5) d.setDate(d.getDate()-1); return CP.iso(d); }
S.fecha=fechaHoy();
// Qué calendario se sigue (S.cal, se recuerda) y qué celebración optativa se eligió a mano cada día (S._varDia, no se guarda)
function SEL(){ return {cal:S.cal||'', dia:S._varDia||(S._varDia={})}; }
const linaje=c=>{ const l=[]; for(;c;c=window.CAL.padres[c]) l.push(c); return l; };
// Fichas del inicio (26/11/2026). Ya no dicen de qué calendario viene la celebración (eso queda en la nota del día):
// cada ficha es una decisión que se prende o se apaga, y aparece solo el día en que hace falta.
// - Lugar (siglas: ARG, BUE, PGY, CDE…): una por cada calendario que celebra distinto ese día. Encendida, se sigue ese
//   calendario (se recuerda, S.cal); apagada, el general.
// - «Feria»: cuando lo que corresponde es una memoria libre. Por defecto, la memoria; encendida, la feria (solo ese día).
// - «Sancta María in sábbato»: todos los sábados que la tienen. Sin memoria libre, por defecto la feria; con memoria libre,
//   por defecto la memoria y dos fichas, «Feria» y «Sancta María» (se excluyen). Encendida, solo ese día (27/11/2026).
//   En la ficha, en pantallas angostas, solo «Sancta María»; en la tarjeta, el nombre completo.
const SMS='Sancta María in sábbato';
function fichasCal(){
  const ops=CP.opcionesDia(S.fecha, SEL()), out=[]; if(!ops.length) return out;
  const base=ops[0].f, mio=linaje(S.cal), vistos=new Set();
  ops.filter(o=>o.tipo==='r' && !(o.f.n===base.n && o.f.g===base.g)).forEach(o=>o.siglas.forEach(sg=>{
    if(vistos.has(sg)) return; vistos.add(sg);
    out.push({id:'l:'+sg, tipo:'lugar', sg, txt:sg, on:mio.includes(sg), desc:o.f.n});
  }));
  const propio=CP.diaCal(S.fecha, {cal:S.cal||''}), act=CP.diaCal(S.fecha, SEL());   // lo del lugar, sin la elección del día
  if(propio.g==='Memoria libre' && propio.n!==SMS){
    const fer=ops.find(o=>o.f.g==='Feria');
    if(fer) out.push({id:'feria', tipo:'dia', txt:'Feria', n:fer.f.n===base.n?'':fer.f.n, on:act.g==='Feria', desc:fer.f.n});
  }
  if((propio.g==='Memoria libre' || propio.g==='Feria') && propio.n!==SMS && ops.some(o=>o.f.n===SMS))
    out.push({id:'sms', tipo:'dia', txt:SMS, corto:'Sancta María', n:SMS, on:act.n===SMS, desc:SMS});
  return out;
}
const claveElige=()=>S.fecha+(S.difuntos?'|dif':'');
/* ---------- Conmemoración (Juana, 1/12/2026; IGLH 239) ----------
   En Cuaresma, del 17 al 24 de diciembre y en la Octava de Navidad, las memorias solo se pueden conmemorar. Todo es del
   tiempo; un botón, como el de «Conclusión de Completas», agrega la conmemoración (S.conm = {f: fecha, n: celebración}):
   - Laudes y Vísperas: la oración del día sin la conclusión larga; después, la antífona del santo (la del Benedictus o la
     del Magníficat, propia o del común) y su oración, con la conclusión.
   - Oficio de lectura: después de la segunda lectura y su responsorio, la lectura del santo con su responsorio; la oración,
     la del santo.
   Solo si la base tiene algo del santo distinto de lo del día; nunca en las I Vísperas, ni en el Oficio de difuntos, ni
   en el modo común, ni en «Solo latín». */
function conmemorar(H, hora){
  if(!H || !/^(laudes|visperas|oficio)$/.test(hora) || H.primeras || CP._.modo.difuntos || CP._.modo.comun || SOLO_LA()) return H;
  const cms=CP.conmemoraciones(S.fecha, SEL()); if(!cms.length) return H;
  const Sx=H.secciones, idx=id=>Sx.findIndex(x=>x.k==='sec'&&x.id===id);
  const conSanto=n=>{ const s=SEL(), M=CP._.modo; M.conm=true; try{ return window[MAYORES[hora]].armar(S.fecha, {...s, dia:{...(s.dia||{}), [S.fecha]:n}}); } finally{ M.conm=false; } };
  const tras=(L,id)=>{ const i=L.findIndex(x=>x.k==='sec'&&x.id===id); return i<0?null:L[i+1]; };   // lo que sigue al título
  const txtEs=x=>x&&x.t&&(x.t.es!=null?x.t.es:x.t);
  // de cada conmemoración, lo que tiene propio (o del común) que no es lo del día
  const ops=cms.map(f=>{ const Hs=conSanto(f.n); if(!Hs) return null;
    const or=tras(Hs.secciones,'oracion'), orDia=tras(Sx,'oracion');
    const o={n:f.n, oracion: or && txtEs(or)!==txtEs(orDia) ? or : null};
    if(hora==='oficio'){ const a=Hs.secciones.findIndex(x=>x.k==='sec'&&x.id==='lectura2'); let b=a+1; while(b<Hs.secciones.length && !(Hs.secciones[b].k==='sec' && !/^lectura2-r$/.test(Hs.secciones[b].id))) b++;
      const lec=a>=0 ? Hs.secciones.slice(a,b) : [], lecDia=tras(Sx,'lectura2'), l1=lec.find(x=>x.k==='lectura_larga');
      o.lectura = l1 && lecDia && l1.t!==lecDia.t ? lec : null; }
    else { const ab=Hs.secciones.find(x=>x.k==='ant'&&x.id==='ab'), abDia=Sx.find(x=>x.k==='ant'&&x.id==='ab');
      o.ant = ab && txtEs(ab)!==txtEs(abDia) ? txtEs(ab) : null; }
    return (o.oracion || o.ant || o.lectura) ? o : null; }).filter(Boolean);
  if(!ops.length) return H;
  const on=S.conm && S.conm.f===S.fecha ? ops.find(o=>o.n===S.conm.n) : null;
  const btn={k:'conmbtn', ops:ops.map(o=>o.n), on:on?on.n:''};
  const L=[...Sx];
  if(hora==='oficio'){
    const a=idx('lectura2'); if(a<0) return H;
    let b=a+1; while(b<L.length && !(L[b].k==='sec' && L[b].id!=='lectura2-r')) b++;
    const ins=[btn];
    if(on){
      if(on.lectura){ const [s0,...resto]=on.lectura;
        ins.push({k:'sec', id:'conm', t:'Conmemoración', ref:s0.ref||''}, {k:'rub', t:on.n}, ...resto.map(x=>x.k==='sec'?{...x, id:'conm-r'}:x)); }
      else ins.push({k:'sec', id:'conm', t:'Conmemoración'}, {k:'rub', t:on.n});
      const io=L.findIndex(x=>x.k==='sec'&&x.id==='oracion');   // la oración, la del santo
      if(io>=0 && on.oracion) L[io+1]={...L[io+1], t:on.oracion.t};
    }
    L.splice(b, 0, ...ins);
  } else {
    const io=idx('oracion'), ib=idx('bendicion'); if(io<0 || ib<0) return H;
    const ins=[btn];
    if(on){
      L[io+1]={...L[io+1], t:{...L[io+1].t, es:CP.sinConclusion(txtEs(L[io+1]))}, amen:null};   // la del día, sin la conclusión larga
      ins.push({k:'sec', id:'conm', t:'Conmemoración'}, {k:'rub', t:on.n});
      if(on.ant) ins.push({k:'ant', id:'conm-ant', es:true, ast:true, n:'Ant.', t:{es:on.ant}});   // con asterisco, como la del cántico evangélico (Juana, 21/12/2026)
      if(on.oracion) ins.push({...on.oracion});
    }
    L.splice(ib, 0, ...ins);
  }
  return {...H, secciones:L};
}
function cargarDia(){
  if(!CP.enRango(S.fecha)) S.fecha=fechaHoy();
  const MODO=CP._.modo;
  MODO.difuntos=false; MODO.comun=null; MODO.inv=undefined;
  D=CP.armar(S.fecha, SEL());
  // Oficio de difuntos (botón del inicio): las horas, con todo del Oficio de difuntos. Invitatorio de Laudes: se puede quitar.
  MODO.difuntos=!!S.difuntos;
  // Comunes de los santos (botón del inicio): las horas como la celebración de un santo, con todo del común elegido.
  // Lo elegido en «Otras opciones» (S.comunElige) vale mientras se reza; MODO.comun.alts junta las opciones de cada elemento.
  MODO.comun = (S.comunOn && !S.difuntos) ? {...CP._.comunSantos({...(S.comunSel||{}), primeras:S.hora==='visperas' && !!S.comunPrim}), elige:S.comunElige||{}, alts:{}} : null;
  // Fuera del modo común, las «O bien» que rotan (y las demás opciones del común) también se pueden elegir: lo elegido
  // (S._elige, por día y hora; no se guarda) vale mientras se mira ese día.
  MODO.opc = MODO.comun ? null : {elige:(S._elige||{})[claveElige()]||{}, alts:{}};
  MODO.inv = (S.hora==='laudes' && S.invLaudes===false) ? false : undefined;
  // Celebraciones que pueden tomar de dos comunes (virgen mártir): el común elegido al comienzo de la hora, que vale
  // para todas las horas de ese día (S.comunDia = {f: fecha de la celebración, id}; se guarda)
  MODO.comunDia = S.comunDia || null;
  DH = (MAYORES[S.hora] && cargada(S.hora)) ? window[MAYORES[S.hora]].armar(S.fecha, SEL(), {complementaria:!!S.compl}) : null;
  if(DH) DH=conmemorar(DH, S.hora);   // conmemoración (Cuaresma, 17 al 24 de diciembre): el botón y, si se eligió, sus textos
  // Oficio de lectura unido a Laudes: después de las lecturas (y del Te Deum) siguen las Laudes desde la salmodia,
  // sin su invocación inicial ni su himno; el Oficio no tiene oración ni conclusión propias.
  // Oficio de lectura como primera oración del día: empieza con el invitatorio (el de Laudes de ese día)
  if(DH && S.hora==='oficio' && S.invOficio && window.LAUDES && CP.deIso(S.fecha).getDay()===0 && !MODO.difuntos){   // solo los domingos (ADF)
    MODO.inv=true; const Li=window.Laudes.armar(S.fecha, SEL()); MODO.inv=undefined;
    const a=Li.secciones.findIndex(s=>s.k==='sec'&&s.id==='invitatorio'), b=Li.secciones.findIndex(s=>s.k==='sec'&&s.id==='inicio');
    if(a>=0 && b>a) DH={...DH, secciones:[...Li.secciones.slice(a,b), ...DH.secciones]};
  }
  if(DH && S.hora==='oficio' && S.unirLaudes && window.LAUDES && !SOLO_LA()){
    const O=DH.secciones, corte=O.findIndex(s=>s.k==='sec'&&s.id==='oracion'), Lh=conmemorar(window.Laudes.armar(S.fecha, SEL()), 'laudes');
    if(Lh){ const i=Lh.secciones.findIndex(s=>s.k==='sec'&&s.id==='salmodia');
      // El Oficio pasa a ser la primera hora del día: empieza como Laudes (Dómine, lábia mea e invitatorio), no con «Deus in adiutórium»
      const iniL=(S.invOficio && CP.deIso(S.fecha).getDay()===0 && !MODO.difuntos) ? O.slice(0, O.findIndex(s=>s.k==='sec'&&s.id==='himno')) : Lh.secciones.slice(0, Lh.secciones.findIndex(s=>s.k==='sec'&&s.id==='himno')), iniO=O.findIndex(s=>s.k==='sec'&&s.id==='himno');
      DH={...DH, unidas:true, secciones:[...iniL, ...O.slice(iniO,corte), {k:'sec', id:'l-laudes', t:'Laudes', titulo:true}, ...Lh.secciones.slice(i).map(s=>s.k==='sec'?{...s,id:'l-'+s.id}:s)]}; }
  }
  // Uso ADF: Vísperas y Completas juntas. Después de la oración de Vísperas se omite su conclusión y siguen, de Completas:
  // examen de conciencia, cántico evangélico, oración, conclusión y antífona de la Virgen.
  if(DH && S.hora==='visperas' && S.unirCompletas && D && !SOLO_LA()){
    const V=DH.secciones, corte=V.findIndex(s=>s.k==='sec'&&s.id==='bendicion');
    const C=[]; let toma=false;
    for(const s of D.secciones){ if(s.k==='sec') toma=['examen','cantico','oracion','bendicion','mariana'].includes(s.id); if(toma) C.push(s.k==='sec'?{...s,id:'c-'+s.id,plegable:false}:{...s,pleg:false}); }
    DH={...DH, unidas:true, secciones:[...V.slice(0,corte), ...C]};
  }
  if(DH && MODO.difuntos) DH={...DH, difuntos:true, dia:{...DH.dia, titulo:'Oficio de difuntos', grado:'', nota:''}};
  if(DH && MODO.opc) DH={...DH, alts:MODO.opc.alts};
  if(DH && MODO.comun) DH={...DH, comun:true, alts:MODO.comun.alts, dia:{...DH.dia, titulo:MODO.comun.titulo, grado:MODO.comun.grado, nota:''}};
  D=enEspanol(D); DH=enEspanol(DH);
  if(SOLO_LA()){ const f=S.fecha, L=window.Latin;
    // Oficio de difuntos: las horas latinas del 2 de noviembre (Breviarium); Completas, las del día (1/12/2026)
    // Comunes: solo la Dedicación tiene latín (el 9/11/2027 de Breviarium), sin I Vísperas ni Hora intermedia (ese día
    // Breviarium da en la Hora intermedia la salmodia y las antífonas de la feria)
    const LC=window.BASE.latin_comunes||{}, intermedia=/^(tercia|sexta|nona)$/.test(S.hora);
    const fc=MODO.comun && !MODO.comun.primeras && !intermedia ? LC[MODO.comun.id] : null;
    const fh=MODO.difuntos ? (window.BASE.latin_difuntos||f) : fc || f;
    const nota=(x,a)=>x && {...x, dia:{...x.dia, nota:a}};
    const sinLatin='No hay texto latino para esta fecha (por ahora, del 29 de noviembre de 2026 al 30 de noviembre de 2027): va como «Español y latín».';
    const falta=[f, fh].filter((x,i,a)=>a.indexOf(x)===i && L.hay(x) && !L.cargado(x));
    if(falta.length) Promise.all(falta.map(cargarLatin)).then(()=>{ if(S.fecha===f){ cargarDia(); refrescarHoja(); } }, ()=>toast('No se pudo cargar el latín. Revisá la conexión.', 6000));
    else {
      D = L.hay(f) && L.tieneDia(f) ? L.armar(D, f, 'completas') : nota(D, sinLatin);
      if(DH) DH = MODO.comun && !fc ? nota(DH, MODO.comun.id==='dedicacion' ? (intermedia ? 'La Hora intermedia' : 'Las I Vísperas')+' del Común de la dedicación todavía no '+(intermedia?'está':'están')+' en latín: va'+(intermedia?'':'n')+' como «Español y latín».' : 'Este común todavía no está en latín (por ahora, solo el de la dedicación): va como «Español y latín».')
        : L.hay(fh) && L.tieneDia(fh) ? L.armar(DH, fh, S.hora, {complementaria:!!S.compl, difuntos:MODO.difuntos, comun:!!fc, dentro:!!(fc && /iglesia dedicada/i.test(MODO.comun.n||'') && !/fuera/i.test(MODO.comun.n||''))}) : nota(DH, sinLatin);
    } }
  S._marDia={}; // la antífona mariana elegida a mano vale solo para ese día
}
/* Solo español (Opciones → Lengua, 26/11/2026). Por defecto, como ADF: español y latín (invocación, Benedictus y
   Magníficat, Padre nuestro, conclusión, antífona de la Virgen y, en Completas, Nunc dimíttis y Salva nos). Con «Solo
   español», cada pieza latina se cambia por la de la Liturgia de las Horas en español (base/ordinario/espanol.yaml y
   window.BASE.espanol), los himnos latinos y gregorianos dejan de ofrecerse y no hay partituras latinas. La salmodia
   en español se sigue cantando en el modo del día (también el Benedictus y el Magníficat). El Sacrosanctæ queda en latín. */
const SOLO_ES=()=>S.idioma==='es';
const SOLO_LA=()=>S.idioma==='la';
// «Solo latín»: la hora latina de Universalis y breviarium.info, un archivo por mes (src/latin.js)
const _cargaLat={};
function cargarLatin(f){ const m='latin-'+window.Latin.mesDe(f);
  if(!_cargaLat[m]) _cargaLat[m]=new Promise((ok,mal)=>{ const sc=document.createElement('script'); sc.src=(window.HORAS_URL||{})[m]||m+'.js'; sc.onload=ok; sc.onerror=()=>{ _cargaLat[m]=null; mal(); }; document.head.appendChild(sc); });
  return _cargaLat[m]; }
const MARIANAS_ES=[['salve','Dios te salve'],['subtuum','Bajo tu amparo'],['ave','Salve, Reina de los cielos'],['alma','Madre del Redentor'],['regina','Reina del cielo']];
function enEspanol(r){
  if(!r || !SOLO_ES()) return r;
  const E=window.BASE.espanol, X=CP._, M=window.BASE.marianas, out=[];
  const pl=t=>[[t,'']];
  const vres=(l, cruz)=>l.map(([rol,t],i)=>({rol, todos:rol==='R', pares:pl(i===0&&cruz?cruz(t):t)}));
  const salmoEs=(id, s, ant, modo, pas, lema)=>{ const v=X.versosDe(s.texto);
    return {k:'salmo', es:true, id, ant, modo, titulo:{es:s.titulo}, lema:{es:lema!=null?lema:X.oracionCase(s.subtitulo||'')}, versos:{es:v.versos}, grupos:{es:v.grupos}, gloria:!pas}; };
  for(const s of r.secciones){
    switch(s.es_k){
      case 'inv': out.push({k:'vr', rec:[...vres(E.invocacion, t=>t.replace(/^(Dios mío,)/,'$1 ✠')),
        {rol:'', todos:true, pares:[], versos:[...E.gloria_invocacion, s.cuaresma?E.cuaresma:E.aleluia].map(pl)}]}); continue;
      case 'labia': out.push({k:'vr', rec:vres(E.labia)}); continue;
      case 'benedicamus': out.push({k:'vr', rec:vres(E.benedicamus)}); continue;
      case 'bendicion-completas': out.push({k:'vr', rec:vres(E.bendicion_completas, t=>t.replace(/ tranquila/,' ✠ tranquila'))}); continue;
      case 'ant-simeon': out.push({k:'ant', id:'ac', es:true, ast:true, n:'Ant.', t:{es:s.esT}}); continue;
      case 'ant-simeon-rep': out.push({k:'ant', rep:'ac', es:true}); continue;
      case 'simeon': out.push(salmoEs('cantico-simeon', window.BASE.salmos['cantico-simeon'], 'ac', undefined, s.pas, '')); continue;
      case 'benedictus': case 'magnificat': out.push(salmoEs(s.es_k, E[s.es_k], 'ab', s.modoDia, s.pas)); continue;
      case 'conclusion': out.push({...s, opciones:[
        {id:'laico', n:'Sin ministro ordenado', rec:vres(E.conclusion, t=>t.replace(/^El Señor nos/,'El Señor ✠ nos'))},
        {id:'ministro', n:'Con ministro ordenado', rec:vres(E.conclusion_ministro), despues:vres(E.despedida)}]}); continue;
    }
    switch(s.k){
      case 'deo': out.push({k:'deo', t:E.lectura_respuesta}); continue;
      case 'ant': case 'resp':   // las antífonas y responsorios en gregoriano (Christus factus est, «Oh», In manus tuas): en español
        if(s.es && s.gabc){ const {gabc, gabcRep, glosa, soloCanto, greg, modoGreg, ...o}=s; out.push(o); continue; } break;
      case 'himno': { const ops=s.opciones.filter(o=>o.lang==='es' && !o.lat && !o.gabc); if(ops.length){ out.push({...s, opciones:ops}); continue; } break; }
      case 'examen': out.push({...s, formulas:s.formulas.filter(f=>!f.latin)}); continue;
      case 'pater': out.push({...s, esLineas:E.padre_nuestro}); continue;
      case 'mariana': { const vistas=new Set(), ops=[];
        for(const o of s.opciones){ const m=MARIANAS_ES.find(([k])=>o.id.startsWith(k)); if(!m) continue;
          const a=[...(M.año||[]), ...(M.pascua||[])].find(x=>x.titulo.startsWith(m[1])); if(!a || vistas.has(m[0])) continue; vistas.add(m[0]);
          ops.push({id:'es-'+m[0], n:m[1], estEs:a.texto.map(e=>e.split('\n'))}); }
        if(ops.length){ out.push({...s, opciones:ops}); continue; } break; }
    }
    out.push(s);
  }
  return {...r, secciones:out};
}
cargarDia();
// S.trad (glosa bajo la partitura) lo usan las funciones heredadas del Cantoral
function aplicarTema(){ const r=document.documentElement; r.dataset.theme=S.theme==='dark'?'dark':'light'; const mt=document.querySelector('meta[name=theme-color]'); if(mt) mt.content=S.theme==='dark'?'#000000':'#ffffff'; r.style.setProperty('--sis',SIS()); r.style.setProperty('--esc',ESC()); r.style.setProperty('--lec',LEC()); }
// Un solo tamaño (S.zoom, de 80 % a 200 % de a 10 %): el texto de la hora crece todo eso; botones y títulos, la mitad (hasta 150 %).
// Tamaño de texto del sistema (iPhone y iPad: Ajustes › Pantalla › Tamaño del texto). Safari lo da con -apple-system-body
// (17 px es el tamaño normal); se multiplica por el tamaño propio de la app. Topes: 14/17 y 28/17 (26/11/2026).
// En la Mac -apple-system-body es más chico y no corresponde: solo en pantallas táctiles de Apple.
let _sis=null;
function SIS(){
  if(_sis!=null) return _sis; _sis=1;
  try{
    const ua=navigator.userAgent, apple=/iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints>1);
    if(apple && window.CSS && CSS.supports('font','-apple-system-body')){
      const d=document.createElement('span'); d.style.cssText='font:-apple-system-body;position:absolute;visibility:hidden';
      document.documentElement.appendChild(d); const px=parseFloat(getComputedStyle(d).fontSize); d.remove();
      if(px>0) _sis=Math.round(Math.min(28/17, Math.max(14/17, px/17))*100)/100;
    }
  }catch(e){}
  return _sis;
}
function ESC(){ return S.zoom<=1 ? 1 : Math.min(1.5, 1+(S.zoom-1)/2); }
function LEC(){ return 1.2*S.zoom/ESC(); }

/* ---------- Texto según lengua ---------- */
// Devuelve {p: principal, s: secundario (solo en bilingüe), falta: aviso}
function txt(o){
  if(!o) return {p:''};
  const es=VES();
  const esTxt=o[es]!=null?o[es]:null;
  if(S.lengua==='la'){ if(o.la!=null) return {p:o.la}; return {p:esTxt||'', falta:'la'}; }
  if(S.lengua==='es'){ if(esTxt!=null) return {p:esTxt}; return {p:o.la||'', falta:'es'}; }
  // bilingüe
  if(o.la!=null) return {p:o.la, s:esTxt};
  return {p:esTxt||'', falta:'la'};
}
const langPrincipal=()=>S.lengua==='es'?'es':'la';
function nombreVersion(){
  const v=R().versiones; const es=v[VES()]||{};
  if(S.lengua==='la') return '<b>Latín</b>';
  if(S.lengua==='es') return '<b>'+esc(es.n)+'</b>';
  return '<b>Latín</b> · '+esc(es.n);
}
// Capitular (docs/diseno.md): la primera letra, grande y roja, a lo alto de dos renglones, como la del gregoriano.
// Lecturas breves, himnos en español y cánticos evangélicos. No va si el texto empieza con ¡, ¿ u otro signo.
// Sinalefas de los himnos en español (base/himnos: «‿» entre las palabras que se unen; tools/sinalefas.py): la vocal
// final que se une a la palabra siguiente va en cursiva, y entre las palabras, un espacio común
const sinalefas=h=>h.replace(/(\p{L})([^\p{L}\s<]*)‿/gu,'<i class="sin">$1</i>$2 ').replace(/‿/g,' ');
const capiHTML=ch=>`<span class="capi">${esc(ch)}</span>`;
// Capitular en la primera letra de unos renglones ya armados (Pater noster; Juana, 4/12/2026): la letra sale del primer
// renglón y va delante, flotando a lo alto de dos renglones (con la traducción interlineal, el primero y su traducción)
function capitularLn(ls){
  let cap='';
  const l0=String(ls[0]||'').replace(/^((?:<[^>]+>)*)(\p{L})/u, (x,tags,ch)=>{ cap=ch; return tags; });
  return cap ? capiHTML(cap)+[l0, ...ls.slice(1)].join('') : ls.join('');
}
function capiTxt(t){ const s=String(t||''), m=/^\p{L}/u.exec(s); return m ? capiHTML(m[0])+esc(s.slice(m[0].length)) : esc(s); }
// Lectura breve con capitular y con la flexa (†) y el metro (*) para salmodiarla (CP._.marcarLectura).
// Las marcas van solo en el modo cantado; recitada, el texto llano (Juana, 27/11/2026).
// Ocultas por ahora también cantada, hasta que Juana las revise (26/12/2026): MARCAS_LECTURA en false; las pausas se siguen calculando.
const MARCAS_LECTURA=false;
function lecturaMarcada(p){
  const canta=CANTA() && MARCAS_LECTURA;
  // la raya del inciso no se separa de la palabra que abraza (U+2060, unión de palabras)
  const raya=h=>h.replace(/—(?=\p{L})/gu,'—\u2060').replace(/(\p{L}[.,;:!?»]?)—/gu,'$1\u2060—');
  return CP._.marcarLectura(p).map((x,i)=>raya(i?esc(x.t):capiTxt(x.t))+(canta&&x.sg?`&nbsp;<span class="sg">${x.sg}</span>`:'')).join(' ');
}
function marcas(s){ // ℣ ℟ * † ✠ en rojo
  return esc(s).replace(/✠/g,'<span class="cruz">✠</span>').replace(/ \* /g,' <span class="k">*</span> ').replace(/ † /g,' <span class="k">†</span> ');
}

/* ---------- Partituras (Exsurge, igual que el Cantoral) ---------- */
let _id=0; const GAB=new Map();
// sal: partitura de la salmodia (los acentos del modo van en 700, docs/diseno.md)
function partituraHTML(gabc, glosa, drop=true, sal=false, lengua='la', oir={}){ const id='g'+(++_id); GAB.set(id,{gabc,glosa,drop,oir}); return `<div class="partitura${sal?' sal-p':''}" lang="${lengua}" data-g="${id}"><p class="cargando">Preparando la partitura…</p></div>`; }
const cacheSvg=new Map();
function svgDe(id, ancho, tam){ // tam: tamaño de la letra y de la traducción, en unidades de la partitura
  const it=GAB.get(id); if(!it) return Promise.reject();
  const conGlosa=S.trad && it.glosa && it.glosa.length;
  const clave=(it.drop?'d':'n')+it.gabc.length+'|'+it.gabc.slice(-60)+'|'+ancho+'|'+(conGlosa?1:0)+'|'+(tam?tam.letra.toFixed(2)+'/'+tam.trad.toFixed(2):'')+'|'+it.gabc.slice(0,80);
  if(cacheSvg.has(clave)) return Promise.resolve(cacheSvg.get(clave));
  return fuentesListas().then(()=>new Promise((ok,mal)=>{
    try{
      let g=it.gabc; if(conGlosa) g=insertarTraduccion(g,it.glosa);
      const ctxt=contextoExsurge();
      if(tam){ ctxt.textStyles.lyric.size=tam.letra; ctxt.textStyles.translation.size=tam.trad; }   // mismo tamaño que el texto en español
      const maps=exsurge.Gabc.createMappingsFromSource(ctxt, gabcParaExsurge(gabcCuerpo(g))); espaciarSilabas(maps);
      const score=new exsurge.ChantScore(ctxt, maps, it.drop && !/initial-style:\s*0/.test(g));
      const modo=gabcModo(g); if(modo) score.annotation=new exsurge.Annotations(ctxt,'%'+ROMANO_MODO[modo]+'%');
      score.performLayoutAsync(ctxt,()=>score.layoutChantLines(ctxt,ancho,()=>{
        const svg=score.createSvgNode(ctxt);
        const w=parseFloat(svg.getAttribute('width')), h=parseFloat(svg.getAttribute('height'));
        if(!svg.getAttribute('viewBox')&&w&&h) svg.setAttribute('viewBox','0 0 '+w+' '+h);
        svg.removeAttribute('width'); svg.removeAttribute('height');
        // Las reglas de estilo de Exsurge valen para toda la página: se limitan a esta partitura (y a su tamaño de letra)
        const marca=tam?tam.letra.toFixed(2)+'-'+tam.trad.toFixed(2):'base'; svg.setAttribute('data-t',marca);
        svg.querySelectorAll('style').forEach(st=>{ st.textContent=st.textContent.replace(/svg\.Exsurge(?=[ .{:])/g,`svg.Exsurge[data-t="${marca}"]`); });
        anotarNotas(svg, score, g);   // la nota que da cada clave (src/nota.js)
        const html=svg.outerHTML.replace(/\u27E6/g,'[').replace(/\u27E7/g,']'); cacheSvg.set(clave,html); ok(html);
      }));
    }catch(e){ mal(e); }
  }));
}
function pintar(raiz){
  const els=[...(raiz||document).querySelectorAll('.partitura[data-g]')];
  cerrarPanel();   // el cartel de la clave (src/nota.js) quedaría suelto
  const zoom=LEC()*SIS()/1.15;
  return els.reduce((p,el)=>p.then(()=>{
    const ancho=Math.max(260, Math.round((el.clientWidth||600)/zoom/10)*10); el.dataset.w=ancho;
    // La partitura se dibuja con ancho «ancho» y se escala al ancho real: la letra se calcula para que, ya escalada,
    // mida lo mismo que el texto en español (y la traducción, lo mismo que la glosa: .84 em)
    const cuerpo=parseFloat(getComputedStyle(el).fontSize)||16, escala=(el.clientWidth||ancho)/ancho;
    const tam={letra:cuerpo/escala, trad:cuerpo*.84/escala};
    return svgDe(el.dataset.g, ancho, tam).then(html=>{ if(!el.isConnected) return; el.innerHTML=html; const svg=el.querySelector('svg'); uniformarRenglones(svg); if(S.trad) ajustarTraducciones(svg); zonasClave(svg); svg.querySelectorAll('.translation').forEach(t=>t.setAttribute('lang','es')); })
      .catch(()=>{ if(el.isConnected) el.innerHTML='<p class="cargando">No se pudo dibujar la partitura.</p>'; });
  }), Promise.resolve());
}

/* ---------- Salmos ---------- */
function antDe(id){ return R().secciones.find(s=>s.k==='ant'&&s.id===id); }
// Modo de un salmo o cántico. En Laudes y Vísperas (sal.modo, de laudes.js): el de la semana del salterio, o el que se
// eligió a mano en el desplegable para esta hora (S.tonos). En lo demás, el de la antífona.
const claveTono=sec=>`${S.fecha}|${R().hora||R().nombre||''}|${sec.id}`;
function tonoDe(sal){ if(sal.modo) return (S.tonos||{})[claveTono(sal)] || sal.modo; const a=antDe(sal.ant); return (a&&a.modo)||'8G'; }
// Indicación del modo, en rojo, con un desplegable para cambiarlo
function selectorModo(sec){
  const cod=SAL.tono(tonoDe(sec)).cod, def=SAL.tono(sec.modo).cod;
  const op=t=>`<option value="${t.cod}"${t.cod===cod?' selected':''}>${esc(t.corta)}</option>`, L=SAL.listaTonos();
  // arriba, los modos que se cantan en el salterio (por semana y domingo); los demás, en «Más modos» (CRU, 20/11/2026)
  const USADOS=['1g','2D','3a','4g','5a','6altF','7a','8G'], usados=USADOS.map(c=>L.find(t=>t.cod===c)).filter(Boolean);
  return `<label class="modo">Modo <select data-chg="tono" data-k="${esc(claveTono(sec))}" data-def="${def}" aria-label="Modo de la salmodia"><optgroup label="Modos">${usados.map(op).join('')}</optgroup><optgroup label="Más modos">${L.filter(t=>!USADOS.includes(t.cod)).map(op).join('')}</optgroup></select><span class="val" aria-hidden="true">${esc((L.find(t=>t.cod===cod)||{}).corta||cod)}</span></label>`;
}
// Devuelve las líneas (hemistiquios) de un verso, ya marcadas
const ESTRIBILLO=/^R\.\s/;
const CRUZ_ANT=SAL.CRUZ_ANT, omitirAnt=SAL.omitirAnt;   // antífona con † (salmodia.js)
// La antífona lleva † (en rojo) si el salmo que la usa empieza con ella
function cruzVale(antSec){
  const t=antSec && antSec.t && antSec.t.es; if(!t) return false;
  const sal=R().secciones.find(s=>s.k==='salmo' && s.ant===antSec.id);
  return !!(sal && sal.es && sal.versos.es && omitirAnt(sal.versos.es, t));
}
// Renglones de una mitad recitada: el que sigue en la misma mitad (« ¶ ») lleva la marca SAL.SIGUE (va más adentro)
const renglonesT=t=>t.split(' ¶ ').map((x,i)=>(i?SAL.SIGUE:'')+esc(x));
// Clase del renglón: h1 el primero, h2 los demás, h3 el que sigue en la misma mitad
const claseRenglon=(l,k)=>String(l).startsWith(SAL.SIGUE)?'h3':(k?'h2':'h1');
const sinSigue=l=>String(l).replace(SAL.SIGUE,'');
function lineasVerso(v, modo, cod, lang, intonar){
  v=v.replace(/✠\s*/g,'');
  if(modo==='texto' || ESTRIBILLO.test(v)){
    const d=SAL.dividirVerso(v); const out=[];
    if(d.flex) out.push(`${esc(d.flex)}&nbsp;<span class="sg">†</span>`);
    if(d.ter!=null && !d.med) out.push(...renglonesT(d.ter));   // solo la segunda mitad (antífona con †)
    else if(d.ter!=null){ const m=renglonesT(d.med); m[m.length-1]+='&nbsp;<span class="sg">*</span>'; out.push(...m, ...renglonesT(d.ter)); }   // « ¶ »: dos renglones en la misma mitad
    else out.push(...renglonesT(d.med));
    return out;
  }
  return SAL.renglonesVerso(SAL.pautarVerso(v,cod,lang,intonar));
}
// Traducción de un verso repartida en las mismas líneas que el latín
function glosaVerso(latV, glV){
  const a=SAL.dividirVerso(latV.replace(/✠\s*/g,'')), b=SAL.dividirVerso(String(glV||'').replace(/✠\s*/g,''));
  const out=[];
  if(a.flex!=null) out.push(b.flex!=null?b.flex:'');
  if(a.ter!=null){ out.push(b.ter!=null?(b.flex!=null||a.flex!=null?b.med:b.med):(b.med||'')); out.push(b.ter!=null?b.ter:''); }
  else out.push(b.ter!=null?b.med+' '+b.ter:(b.med||''));
  // si el español no tiene flexa y el latín sí, la primera mitad va bajo la flexa y la mediante
  if(a.flex!=null && b.flex==null && b.ter!=null){ out[0]=b.med; out[1]=''; }
  return out;
}
// cruz: el primer verso es lo que queda del que empezó la antífona (antífona con †): lleva la † al comienzo, como guía de
// dónde sigue el canto (26/11/2026)
function versosHTML(versos, modo, cod, lang, desde, glosas, ent, cruz){
  return versos.map((v,i)=>{
    const ls=lineasVerso(v,modo,cod,lang,(desde+i)===(ent||0));
    if(cruz && desde+i===0 && ls.length) ls[0]=`<span class="sg">†</span>&nbsp;`+ls[0];
    const gs=glosas?glosaVerso(v,glosas[i]):null;
    return `<p class="v">${ls.map((l,k)=>`<span class="${claseRenglon(l,k)}">${sinSigue(l)}</span>${gs&&gs[k]?`<span class="gl ${k?'h2':'h1'}">${esc(gs[k])}</span>`:''}`).join('')}</p>`;
  }).join('');
}
// Frases en versalitas dentro de un verso (25/11/2026): «et sanctum nomen eius» del Magníficat (con «et» desde el 4/12/2026). La versalita conserva las marcas
// de la pauta (negrita del acento, cursiva de la preparación). Devuelve los índices de las palabras que van en versalitas.
const VERSALITAS=[['et','sanctum','nomen','eius']];
function versalitas(ws){
  const n=ws.map(w=>w.replace(/\*\*|_/g,'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-zæœ]/g,'')), out=new Set();
  for(const f of VERSALITAS) for(let i=0;i+f.length<=n.length;i++) if(f.every((x,j)=>n[i+j]===x)) f.forEach((x,j)=>out.add(i+j));
  return out;
}
// Lo mismo en la letra de una partitura (GABC): cada sílaba de esas palabras, entre <sc> y </sc> (Exsurge las dibuja en
// versalitas, también dentro de <b> o <i>)
function versalitasGabc(g){
  const i0=g.indexOf('%%')+2, cuerpo=g.slice(i0), toks=[]; let m; const re=/([^()]*)(\([^)]*\))/g;
  while((m=re.exec(cuerpo))) toks.push({t:m[1], n:m[2]});
  const pal=[]; toks.forEach((x,i)=>{ if(!pal.length || /^\s/.test(x.t) || !x.t) pal.push([]); pal[pal.length-1].push(i); });
  const vs=versalitas(pal.map(p=>p.map(i=>toks[i].t.replace(/<[^>]+>/g,'')).join('').trim()));
  if(!vs.size) return g;
  pal.forEach((p,k)=>{ if(vs.has(k)) p.forEach(i=>{ const t=toks[i].t, ini=t.match(/^\s*/)[0]; if(t.trim()) toks[i].t=`${ini}<sc>${t.trim()}</sc>`; }); });
  return g.slice(0,i0)+toks.map(x=>x.t+x.n).join('')+cuerpo.slice(cuerpo.lastIndexOf(')')+1);
}
// Versos con marcas escritas a mano: **negrita** (acento) y _cursiva_ (preparación); * mediante, † flexa.
// glosas: por versículo, pares «latín → español» palabra por palabra, en el orden del texto (el * y la † no llevan par)
function versosMarcados(versos, glosas, capi){   // capi: capitular en el primer verso (cántico evangélico sin partitura)
  // las marcas de la pauta de canto (**negrita**, _cursiva_) solo en el modo cantado; recitado, texto llano
  const m0=t=>CANTA() ? esc(t).replace(/\*\*(.+?)\*\*/g,'<b class="ac">$1</b>').replace(/_(.+?)_/g,'<i>$1</i>') : esc(t.replace(/\*\*(.+?)\*\*/g,'$1').replace(/_(.+?)_/g,'$1'));
  return versos.map((v,i)=>{
    const pares=glosas&&glosas[i]||null; let k=0, resto=0;
    const mitades=v.split(/ \* /);
    const hs=mitades.map((h,hi)=>{ const ws=h.trim().split(/\s+/), vs=versalitas(ws); return ws.map((w,wi)=>{
        if(w==='†') return `<span class="sg">†</span>`;
        const m=t=>vs.has(wi) ? `<span class="vers">${m0(t)}</span>` : m0(t);
        if(!pares) return m(w);
        let tr='', ini=false;
        if(resto===0 && k<pares.length){ const p=pares[k++]; resto=String(p[0]).trim().split(/\s+/).length; tr=p[1]; ini=resto>1; }
        if(resto>0) resto--;
        const h=`<span class="w">${m(w)}${tr?`<span class="tr">${marcas(tr)}</span>`:''}</span>`;
        return ini ? {ini:h} : h;
      }); }).map(l=>l.reduce((a,x)=>{ // las dos primeras palabras de un par («ad dandam») no se separan de renglón
        const u=a[a.length-1]; if(u && typeof u==='object'){ a[a.length-1]=`<span class="nw">${u.ini} ${x}</span>`; } else a.push(x); return a; },[])
        .map(x=>typeof x==='object'?x.ini:x));
    const hs2=hs.map((ws,hi)=>{ // el asterisco no baja solo de renglón: va pegado a la última palabra
      if(hi<mitades.length-1 && ws.length){ const u=ws.pop(); ws.push(`<span class="nw">${u}&nbsp;<span class="sg">*</span></span>`); }
      return ws.join(' '); });
    let cap='';
    if(capi && i===0 && !pares) hs2[0]=hs2[0].replace(/^((?:<[^>]+>)*)(\p{L})/u, (x,tags,ch)=>{ cap=ch; return tags; });
    return `<p class="v${pares?' il':''}${cap?' capi-on':''}">${cap?capiHTML(cap):''}${hs2.map((h,n)=>`<span class="${n?'h2':'h1'}">${h}</span>`).join('')}</p>`;
  }).join('');
}
function salmoHTML(sal){
  const r=R(); const es=VES();
  // nombres de las partes como en la Liturgia de las Horas en español, aunque el texto vaya en latín
  const nombre=o=>({p:o[es]!=null?o[es]:(o.es!=null?o.es:o.la)});
  const t=nombre(sal.titulo); const lema=sal.lema?nombre(sal.lema):null;
  const L=langPrincipal();
  const keyP = S.lengua==='es' ? es : 'la';
  const keyS = S.lengua==='bi' ? (sal.versos[es]?es:'es79') : null;
  const vP=sal.versos[keyP]||sal.versos.la, gP=sal.grupos[keyP]||sal.grupos.la;
  const glP=(r.gloria[keyP]||r.gloria.la), glS=keyS?(r.gloria[keyS]):null;
  const cod=tonoDe(sal);
  // Se canta pautado y con partitura: en latín, siempre; en español, en Laudes y Vísperas (los que traen modo), si se canta
  const canta = sal.es ? !!sal.modo && CANTA() : S.canto && CANTA();   // recitado, también el latín va sin pautas (Juana, 4/12/2026)
  const modo=canta? S.salmos : 'texto';
  let h=`<div class="salmo-h"><div class="cab"><span class="t">${esc(cita(t.p))}</span>${sal.ref?`<span class="ref">${esc(sal.ref)}</span>`:''}${sal.modo&&canta?selectorModo(sal):''}</div>${lema&&lema.p?`<span class="lema">${esc(lema.p)}</span>`:''}</div>`;
  // Cántico Ap 19: «Aleluia» al principio y al final de cada estrofa; cantado, también en medio y doble al final. En negrita (todos).
  if(sal.aleluyas){
    const al=t=>`<p class="v todos"><b>${t}</b></p>`, R_=t=>`<p class="v todos"><span class="k">℟.</span> <b>${t}</b></p>`, c=CANTA();
    if(canta && sal.aleluyas.every(e=>e.length===2)){
      // Cantado, cada estrofa son dos versos del modo: «Aleluia» (flexa), primer renglón (mediante), «℟. Aleluia» (terminación);
      // segundo renglón (mediante), «℟. Aleluia, aleluia» (terminación). En negrita, solo los acentos del modo.
      const vs=sal.aleluyas.flatMap(e=>[`Aleluia. † ${e[0]} * Aleluia.`, `${e[1]} * Aleluia, aleluia.`]);
      const lin=(v,i)=>{ const ls=SAL.renglonesVerso(SAL.pautarVerso(v,cod,'es',i===0));
        return ls.map((l,k)=>`<p class="v">${k===ls.length-1?'<span class="k">℟.</span> ':''}${sinSigue(l)}</p>`).join(''); };
      if(modo==='primer'||modo==='todos') h+=partituraHTML(`name:salmo;\ntono:${cod};\n%%\n${SAL.gabcSalmo(modo==='todos'?vs:vs.slice(0,1),cod,'es',{marcas:true, renglones:true, siguiente:modo==='todos'?null:vs[1]})}`, null, false, true, 'es', OIR.salmo);
      const desde=(modo==='primer'||modo==='todos')?(modo==='todos'?vs.length:1):0;
      h+=`<div class="versos al19">${sal.aleluyas.map((e,k)=>{ const par=[2*k,2*k+1].filter(i=>i>=desde); return par.length?`<div class="est">${par.map(i=>lin(vs[i],i)).join('')}</div>`:''; }).join('')}</div>`;
    } else {
      h+=`<div class="versos al19">${sal.aleluyas.map(e=>`<div class="est">${al('Aleluia.')}${e.map((l,i)=>`<p class="v">${esc(l)}</p>`+(c && i<e.length-1?R_('Aleluia.'):'')).join('')}${R_(c?'Aleluia, aleluia.':'Aleluia.')}</div>`).join('')}</div>`;
    }
    if(sal.gloria) h+=`<div class="versos">${versosHTML(glP,canta?'pautado':'texto',cod,L,1,null)}</div>`;
    return h;
  }
  // antífona con †: lo que repite la antífona, en gris y sin cantar; la entonación, en el primer verso entero que sigue
  const aS=sal.es && keyP==='es' && antDe(sal.ant), om=aS ? omitirAnt(vP, txt(aS.t).p) : null;
  // la entonación: en el primer verso; sin entonación si la base lo dice (Ef 1, «Bendito sea Dios», CRU).
  // Si la antífona repite el comienzo del primer verso (hasta la flexa o el metro), lo que queda va solo en la partitura,
  // sin entonación (directo a la cuerda), y el verso siguiente tampoco la lleva (CRU, 24/11/2026)
  const ent=om ? (om.ent ? -1 : 0) : (sal.sinEnt ? -1 : 0), np=1;
  const cruzIni=!!(om && om.ent);   // la antífona dijo parte del verso: lo que sigue empieza con la †
  if(om) h+=`<div class="versos omit" title="Lo dice la antífona">${om.gris.map(v=>`<p class="v">${lineasVerso(v,'texto').map((l,k)=>`<span class="${claseRenglon(l,k)}">${sinSigue(l)}</span>`).join('')}</p>`).join('')}</div>`;
  // partitura
  let todos=(om?om.versos:vP).concat(sal.gloria?glP:[]);
  const inter = S.lengua==='bi' && sal.inter ? sal.inter : null;
  const interTodos = inter ? inter.concat(sal.gloria?(r.gloriaInter||[]):[]) : null;
  // estribillo («R. …», cántico de 1 Tm 3, 16): no va en la partitura; si está antes del primer verso, va antes de ella
  const i0=Math.max(0, todos.findIndex(v=>!ESTRIBILLO.test(v)));
  if(canta && modo==='primer' && i0>0){ h+=`<div class="versos">${versosHTML(todos.slice(0,i0),'pautado',cod,L,1,null)}</div>`; todos=todos.slice(i0); }
  if(canta && (modo==='primer'||modo==='todos')){ // el primer verso (o todos) en partitura, con la entonación
    const lista=modo==='todos'?todos.filter(v=>!ESTRIBILLO.test(v)):todos.slice(0,np);
    let g=SAL.gabcSalmo(lista,cod,L,{marcas:true, entonarEn:ent, renglones:true, siguiente:modo==='primer'&&todos[lista.length]&&!ESTRIBILLO.test(todos[lista.length])?todos[lista.length]:null});   // acento en negrita y preparatorias en cursiva, como en el pautado
    if(cruzIni) g=g.replace(/^(\([^)]*\)\s*)/,'$1†() ');   // la † al comienzo de lo que sigue de la antífona
    h+=partituraHTML(`name:salmo;\ntono:${cod};\n%%\n${g}`, null, false, true, 'es', OIR.salmo);
    // traducción de los versos que van en partitura, debajo de ella
    if(interTodos) h+=`<div class="versos inter gl-part">${lista.map((v,i)=>`<p class="v">${glosaVerso(v,interTodos[i]).map((x,k)=>x?`<span class="gl ${k?'h2':'h1'}">${esc(x)}</span>`:'').join('')}</p>`).join('')}</div>`;
    if(modo==='todos') return h;
  }
  const inicio=(canta&&modo==='primer')?np:0;
  const modoTxt=(canta&&modo!=='texto')?'pautado':'texto'; // sin canto: con * y †, sin pautas
  const resto=todos.slice(inicio);
  h+=`<div class="versos${inter?' inter':''}">${versosHTML(resto,modoTxt,cod,L,inicio,interTodos?interTodos.slice(inicio):null,ent,cruzIni)}</div>`;
  return h;
}

/* ---------- Secciones ---------- */
// Interlineal: el latín corre como texto común (espacios regulares, corta en cualquier palabra);
// la traducción de cada grupo cuelga debajo de su primera palabra y es la que se acomoda (ajustarGlosas).
const BI=()=>S.lengua==='bi';
function interHTML(pares){
  return pares.map(([a,b])=>{
    const m=/^([✠*†])\s+(.*)$/.exec(a); let sg='';
    if(m){ sg=m[1]; a=m[2]; b=String(b||'').replace(/^[✠*†]\s*/,''); }
    const ws=String(a).trim().split(/\s+/);
    const pal=ws.map((w,i)=>`<span class="w">${marcas(w)}${i===0&&b?`<span class="tr">${marcas(b)}</span>`:''}</span>`);
    if(pal.length>1) pal.splice(0,2,`<span class="nw">${pal[0]} ${pal[1]}</span>`);   // las dos primeras palabras del par («ad dandam») no se separan
    if(sg) pal[0]=`<span class="nw">${sg==='✠'?marcas(sg):`<span class="sg">${sg}</span>`} ${pal[0]}</span>`;   // el signo no queda solo al final del renglón
    return pal.join(' ');
  }).join(' ');
}
// Traducción interlineal: cada traducción arranca bajo su palabra latina; si se encima con la de al lado, se reparten
// las del renglón en el espacio libre de ambos lados (lo menos lejos posible de su palabra: el anclaje cede) y nunca se
// superponen. Si ni así entran en el ancho, el renglón se quiebra antes de la última palabra. El latín no se toca.
function colocarGlosas(m, izq, der, gap){
  // m: [{base,w}] en orden. Posiciones l con l[i] ≥ l[i-1]+w[i-1]+gap, izq ≤ l[0], l[n-1]+w[n-1] ≤ der, lo más cerca de base.
  const off=[]; let o=0; m.forEach((x,i)=>{ off.push(o); o+=x.w+gap; });
  const n=m.length, hi=der-off[n-1]-m[n-1].w; if(hi<izq-1) return false;
  const bl=[];   // regresión isótona (bloques que se juntan): y = l - off, no decreciente
  m.forEach((x,i)=>{ bl.push({s:x.base-off[i], c:1}); while(bl.length>1 && bl[bl.length-2].s/bl[bl.length-2].c > bl[bl.length-1].s/bl[bl.length-1].c){ const z=bl.pop(); bl[bl.length-1].s+=z.s; bl[bl.length-1].c+=z.c; } });
  let i=0; bl.forEach(z=>{ const y=Math.min(hi, Math.max(izq, z.s/z.c)); for(let k=0;k<z.c;k++,i++) m[i].l=y+off[i]; });
  return true;
}
function ajustarGlosas(raiz){
  raiz=raiz||document;
  raiz.querySelectorAll('br.ajuste').forEach(b=>b.remove());
  const todas=[...raiz.querySelectorAll('.il .tr')]; todas.forEach(t=>{ t.style.left=''; });
  if(!todas.length) return true;
  const cajaDe=t=>{ let c=t.parentElement.parentElement; while(c.parentElement&&/^inline/.test(getComputedStyle(c).display)) c=c.parentElement; return c; };   // la caja de bloque
  const cajas=new Map(); todas.forEach(t=>{ const c=cajaDe(t); if(!cajas.has(c)) cajas.set(c,[]); cajas.get(c).push(t); });
  let listo=true;
  for(const [caja,trs] of cajas){
    for(let vuelta=0; vuelta<60; vuelta++){
      trs.forEach(t=>{ t.style.left=''; });
      const cs=getComputedStyle(caja), cr=caja.getBoundingClientRect();
      if(!cr.width){ listo=false; break; }   // sin dibujar todavía: se rehace después
      const grupos=[]; let g=null;
      trs.forEach(t=>{ const top=t.parentElement.getBoundingClientRect().top; if(!g||Math.abs(top-g.top)>2){ g={top,it:[]}; grupos.push(g); } g.it.push(t); });
      let quebrar=null;
      grupos.forEach((g,gi)=>{
        if(quebrar) return;
        // el primer renglón empieza donde dice la sangría francesa (text-indent negativo); los que bajan, en el padding
        const izq=cr.left+parseFloat(cs.paddingLeft)+(gi===0?Math.min(0,parseFloat(cs.textIndent)||0):0), der=cr.right-parseFloat(cs.paddingRight);
        const gap=.45*parseFloat(getComputedStyle(g.it[0]).fontSize);
        const m=g.it.map(t=>{ const r=t.getBoundingClientRect(); return {t,base:r.left,w:r.width,l:r.left}; });
        if(!colocarGlosas(m, izq, der, gap)){
          // se quiebra una sola vez, antes de la primera palabra que ya no entra (no de a una desde el final:
          // los saltos se acumularían y dejarían palabras solas en renglones con lugar)
          let j=m.length-1; while(j>1 && !colocarGlosas(m.slice(0,j).map(o=>({base:o.base,w:o.w})), izq, der, gap)) j--;
          if(gi===grupos.length-1 && j===m.length-1 && j>1) j--;   // la última palabra no baja sola: baja con la anterior
          if(m.length>1){
            const w=m[j].t.parentElement, nw=w.parentElement.classList.contains('nw')?w.parentElement:null;
            if(!(nw && nw.contains(m[0].t))){ quebrar=nw||w; return; }
          }
          colocarGlosas(m, izq, Infinity, gap);   // no hay dónde quebrar (traducción más larga que el renglón): se deja correr sin encimarse
        }
        m.forEach(o=>{ if(Math.abs(o.l-o.base)>.5) o.t.style.left=(o.l-o.base)+'px'; });
      });
      if(!quebrar) break;
      const br=document.createElement('br'); br.className='ajuste'; quebrar.parentNode.insertBefore(br,quebrar);
    }
  }
  return listo;
}
// Se rehace cuando cambia lo que mide: la letra (al cargar), el ancho, el tamaño, o al volver a la app.
let _glosaPend=0;
function reajustarGlosas(){ cancelAnimationFrame(_glosaPend); _glosaPend=requestAnimationFrame(()=>{ if(S.vista==='hora' && $('#main') && !ajustarGlosas($('#main'))) setTimeout(reajustarGlosas,300); }); }
if(document.fonts&&document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', reajustarGlosas);
window.addEventListener('pageshow', reajustarGlosas);
document.addEventListener('visibilitychange', ()=>{ if(document.hidden) return; const a=_sis; _sis=null; if(SIS()!==a){ aplicarTema(); refrescarHoja(); } else reajustarGlosas(); });
if(window.ResizeObserver){ let _anchoMain=0; new ResizeObserver(es=>{ const w=Math.round(es[0].contentRect.width); if(w!==_anchoMain){ _anchoMain=w; reajustarGlosas(); } }).observe(document.documentElement); }
/* Cantado o recitado: un solo botón al comienzo decide todas las piezas gregorianas.
   Recitado: el texto latino de la pieza, con su traducción literal debajo (si está activa). */
const CANTA=()=>S.cantado!==false;
function lineaRec(l, extra){
  const uno=ps=> S.trad ? interHTML(ps) : marcas(ps.map(x=>x[0]).join(' '));
  // desde: antífona entonada (Salva nos): hasta ahí uno, con el asterisco; desde ahí todos, en negrita
  const ent = l.desde>0 && !l.versos ? (()=>{ const a=l.pares.slice(0,l.desde), b=l.pares.slice(l.desde);
    return S.trad ? `${uno(a)} <span class="todos">${interHTML([['* '+b[0][0], b[0][1]], ...b.slice(1)])}</span>`
      : `${uno(a)}&nbsp;<span class="k">*</span> <span class="todos">${uno(b)}</span>`; })() : null;
  const cuerpo = ent || (l.versos ? l.versos.map(v=>`<span class="ln">${uno(v)}</span>`).join('') : uno(l.pares));   // renglones con sentido (base)
  return `<span class="segs${l.todos?' todos':''}">${extra||''}${cuerpo}</span>`;
}
function recitadoHTML(rec, tipo){
  // sin traducción (solo español): texto llano, sin interlineal
  if(S.trad && rec.every(l=>(l.versos||[l.pares]).every(v=>v.every(p=>!p[1])))){ S.trad=false; try{ return recitadoHTML(rec, tipo); } finally{ S.trad=true; } }
  const il=S.trad?' il':'';
  if(tipo==='ant') return `<div class="ant rec${il}">${rec.map(l=>`<p><span class="n">Ant.</span> ${lineaRec(l)}</p>`).join('')}</div>`;
  if(tipo==='estrofas') return `<div class="himno rec${il}${rec.length>1?'':' sin-num'}">${rec.map((l,i)=>`<p class="est">${rec.length>1?`<span class="num">${i+1}.</span>`:''}${
      (l.versos||[l.pares]).map(v=>`<span class="ln">${lineaRec({...l,pares:v,versos:null})}</span>`).join('')}</p>`).join('')}</div>`;
  if(tipo==='prosa') return rec.map(l=>`<p class="rec${il}">${lineaRec(l)}</p>`).join('');
  return `<div class="vr rec${il}">${rec.map(l=>`<p class="${[l.rol!=='R'?'pv':'', l.rol?'':'sin-k'].join(' ').trim()}">${l.rol?`<span class="k">${l.rol==='R'?'℟':'℣'}.</span> `:''}${lineaRec(l)}</p>`).join('')}</div>`;
}
// Citas bíblicas al modo «capítulo: versículos» (Dn 3: 26-27), más preciso que la coma
// y el número del libro separado de la sigla, como en el libro: «1Co» → «1 Co» (26/11/2026)
function cita(t){ return String(t||'').replace(/(^|[\s;(—–])([123])(?=\p{Lu}(?:\p{Ll}|\s))/gu,'$1$2 ').replace(/(^|[;—–]\s*|\p{L}\.?\s+)(\d+), (?=\d)/gu,'$1$2: '); }
// Invocación inicial cantada: el «Glória Patri» va en su propia partitura, con capitular como la D de «Deus» (26/11/2026).
// La capitular no va en negrita (la G sola); lo que sigue, sí, como lo dice la asamblea; la segunda letra en mayúscula, como «DEus».
function partituraInvocacion(gabc, glosa){
  const i=gabc.search(/<b>Gl[óo]<\/b>\(/), clave=/%%\s*(\([cf]b?\d\))/.exec(gabc);
  if(i<0 || !clave) return partituraHTML(gabc, glosa, true, false, 'la', OIR.invocacion);
  const a=gabc.slice(0,i).replace(/\s*\(Z\)\s*$/,'')+'\n';
  const b='name:Gloria Patri;\n%%\n'+clave[1]+' '+gabc.slice(i).replace(/^<b>Gl([óo])<\/b>/,'G<b>L$1</b>');
  const j=glosa ? glosa.findIndex(p=>/^Gl[óo]ria/.test(p[0])) : -1;
  return partituraHTML(a, j>0?glosa.slice(0,j):glosa, true, false, 'la', OIR.invocacion) + partituraHTML(b, j>0?glosa.slice(j):null, true, false, 'la', OIR.invocacion);
}
function vrHTML(sec){
  if((!CANTA() || !sec.gabc) && sec.rec) return recitadoHTML(sec.rec);   // sin partitura: siempre recitado
  if(S.canto && S.antGreg && sec.gabc) return sec.tono ? partituraInvocacion(sec.gabc, sec.glosa) : partituraHTML(sec.gabc, sec.glosa, true, false, 'la', sec.es_k==='inv'||/^name:\s*Domine labia/m.test(sec.gabc) ? OIR.invocacion : {});
  if(BI() && sec.ilv) return `<div class="vr il"><p><span class="k">℣.</span> <span class="segs">${interHTML(sec.ilv)}</span></p><p><span class="k">℟.</span> <span class="segs">${interHTML(sec.ilr)}</span></p></div>`;
  const v=txt(sec.v), r=txt(sec.r);
  const ln=(k,o)=>`<p><span class="k">${k}.</span> ${marcas(o.p)}${o.s?`<span class="gl">${marcas(o.s)}</span>`:''}</p>`;
  return `<div class="vr">${ln('℣',v)}${ln('℟',r)}</div>`;
}
// Oración (docs/laudes.md, «Oración»): cantada, con los signos del tono del día en los lugares de la pausa mayor y
// de la subdivisión, y en la conclusión (CP._.marcarOracion); recitada, el texto llano, sin signos (Juana, 27/11/2026).
// Ocultos por ahora también cantada (Juana, 8/12/2026): MARCAS_ORACION en false; las pausas se siguen calculando.
const MARCAS_ORACION=false;
function oracionHTML(sec){
  const t=txt(sec.t), amen=sec.amen?` <span class="amen"><span class="k">℟.</span> <b>${esc(txt(sec.amen).p)}</b></span>`:'';
  const tr=CP._.marcarOracion(t.p, sec.orac), canta=CANTA() && MARCAS_ORACION;
  const cuerpo=tr.map(x=>esc(x.t)+(canta&&x.sg?`&nbsp;<span class="${x.sg==='|'?'k pausa':'k'}">${x.sg}</span>`:'')).join(' ');
  return `<p${canta?` data-tono="${sec.orac}"`:''}>${cuerpo}${amen}</p>`+(t.s?`<p class="gl">${esc(t.s)}</p>`:'');
}
function prosaHTML(o, amen, extra, il){
  if(BI() && il) return `<p class="il">${extra||''}${interHTML(il)}</p>`;
  const t=txt(o); let h='';
  if(t.falta==='la') h+=`<p class="aviso">Este texto todavía no tiene versión latina en el prototipo. Se muestra en español.</p>`;
  h+=`<p>${extra||''}${marcas(t.p)}${amen?` <span class="amen"><span class="k">℟.</span> <b>${esc(txt(amen).p)}</b></span>`:''}</p>`;
  if(t.s) h+=`<p class="gl">${marcas(t.s)}${amen?' '+esc(txt(amen).s||''):''}</p>`;
  return h;
}
let _hastaAnt=0;   // la repetición no lleva asterisco: la misma entonación que la primera vez
function antHTML(sec){
  const a=sec.rep?antDe(sec.rep):sec; if(!a) return '';
  if(!CANTA() && a.rec) return recitadoHTML(a.rec,'ant');
  // soloCanto: antífona propia en gregoriano (propios.yaml) que va si se canta; recitado, el texto español. Repetida: la de toda la asamblea
  if(S.canto && S.antGreg && a.gabc && (CANTA() || !a.soloCanto)) return `<div class="ant-greg">${partituraHTML(sec.rep && a.gabcRep ? a.gabcRep : a.gabc, a.glosa, true, false, 'la', S.hora==='completas' ? {hasta:_hastaAnt=NotaClave.hastaAsterisco(a.gabc)||_hastaAnt} : {})}</div>`;   // Completas: al escucharla, solo la entonación
  if(BI() && a.il) return `<div class="ant il"><p><span class="n">${esc(a.n||'Ant.')}</span> ${interHTML(a.il)}</p></div>`;
  const t=txt(a.t), cruz=!sec.rep && cruzVale(a), tp=t.p.replace(CRUZ_ANT,'');   // la † solo la primera vez, si vale
  // Antífona de un salmo o cántico, la primera vez: hasta el asterisco la entona uno (texto normal), desde ahí siguen todos
  // (negrita). Al repetirla al final, toda en negrita y sin asterisco (25/11/2026; el corte, CP._.asteriscoAnt)
  const sin=tp.replace(/ \* /,' '), ka=a.es && sec.ast ? CP._.asteriscoAnt(sin) : -1;
  const cuerpo= ka>=0 ? `${marcas(sin.slice(0,ka))}&nbsp;<span class="sg">*</span> <b>${marcas(sin.slice(ka+1))}</b>`
    : `${a.es?'<b>':''}${marcas(sin)}${a.es?'</b>':''}`;
  return `<div class="ant"><p><span class="n">${esc(a.n||'Ant.')}</span>${cuerpo}${cruz?'&nbsp;<span class="sg">†</span>':''}</p>${t.s?`<span class="gl">${esc(t.s.replace(/ \* /,' '))}</span>`:''}</div>`;
}
// Título corto para los botones: hasta ~24 letras, sin cortar en un artículo o preposición; «(solemne)» se conserva
function corto(n){
  const m=/^(.*?)(\s*\([^)]*\))?$/.exec(n), base=m[1], par=m[2]||'';
  if(base.length<=26) return n;
  let out=''; for(const w of base.split(' ')){ if((out+' '+w).trim().length>24) break; out=(out+' '+w).trim(); }
  out=out.replace(/(\s+(?:de|del|la|las|el|los|y|que|es|ya|en|a|mi|tu|su|con|por|para|nuestras?|nuestros?))+$/i,'').replace(/[,;:]$/,'');
  return out+par;
}
function botonesHTML(act, k, ops, o, efimera, label){
  return `<div class="opciones desliza" role="group" aria-label="${label}">${ops.map(x=>`<button data-act="${act}" data-k="${k}" data-v="${x.id}"${efimera?' data-e="1"':''} aria-pressed="${x===o}" title="${esc(x.n)}">${esc(corto(x.n))}</button>`).join('')}</div>`;
}
// En las filas deslizables, la opción elegida queda a la vista
function deslizarElegidos(raiz){
  (raiz||document).querySelectorAll('.opciones.desliza').forEach(f=>{
    const b=f.querySelector('[aria-pressed="true"]'); if(!b) return;
    const fr=f.getBoundingClientRect(), br=b.getBoundingClientRect();
    if(br.left<fr.left||br.right>fr.right) f.scrollLeft+= br.left-fr.left-(fr.width-br.width)/2;
    f.classList.toggle('mas', f.scrollWidth>f.clientWidth+1);
  });
}
function elegida(sec, clave, def){ const id=S[clave][sec.opciones[0].id]; return sec.opciones.find(o=>o.id===id)||def; }
function himnoHTML(sec){
  const ops=sec.opciones;
  const dc=sec.defCantado && CANTA() && ops.find(o=>o.id===sec.defCantado);   // cantado: el gregoriano primero (san Juan)
  const def= dc || (sec.def ? (ops.find(o=>o.id===sec.def)||ops[0]) : sec.es ? ops[0] : (ops.find(o=>o.lang===(S.lengua==='es'?VES():'la')) || ops[0]));
  // efímera (domingos y solemnidades): la elección vale solo mientras se mira ese día
  // El latín (recitado, «lat…») y el gregoriano («greg») se recuerdan para todos los días que los tienen, también en los
  // que la elección es efímera; si el día no tiene el segundo latino elegido, el primero.
  const mem=S.himno[ops[0].id], recordada=/^(lat|greg)/.test(mem||'') && (ops.find(x=>x.id===mem) || (/^lat/.test(mem) && ops.find(x=>x.id==='lat')));
  const o= sec.efimera ? (ops.find(x=>x.id===(S._marDia||{})['h:'+ops[0].id])||recordada||def) : (recordada||elegida(sec,'himno',def));
  let h='';
  if(ops.length>1 && !sec.sinBotones) h+=botonesHTML('himno', ops[0].id, dc ? [dc, ...ops.filter(x=>x!==dc)] : ops, o, sec.efimera, 'Himno');
  // Himno latino recitado: cada verso con su traducción literal debajo (si la traducción está activa)
  if(o.lat){
    const gl=t=>S.trad?`<span class="gl">${esc(t)}</span>`:'', num=o.est.length>1 && o.num!==false;
    // capitular en la primera estrofa, como en los himnos en español, y con su «1.» (Juana, 4/12/2026); con la traducción, abarca el primer verso y su
    // traducción (dos renglones); sin ella, los dos primeros versos (26/11/2026)
    const c0=[...(o.est[0]&&o.est[0][0]||'')][0]||'', capi=/^\p{L}$/u.test(c0) && o.est[0][0].length>1, lado=S.trad?1:2;
    return h+`<div class="himno lat${num?'':' sin-num'}">`+o.est.map((e,ie)=>{ const c=capi&&ie===0;
      return `<p class="est${c?' capi-on':''}">${num?`<span class="num">${ie+1}.</span>`:''}${c?capiHTML(c0):''}${e.map((l,il)=>`<span class="ln${c&&il<lado?' c':''}">${esc(c&&!il?l.slice(c0.length):l)}</span>${gl(o.lit[ie][il])}`).join('')}</p>`; }).join('')
      +(o.amen?`<p class="est amen-fin"><b>${esc(o.amen)}</b>${gl('Amén.')}</p>`:'')+'</div>'+(o.rub?`<p class="rub">${esc(o.rub)}</p>`:'');
  }
  // rubGreg: rúbrica del himno gregoriano (si la base la trae); cantado, arriba de la primera nota
  if(!CANTA() && o.rec) return h+(o.rubGreg?`<p class="rub">${esc(o.rubGreg)}</p>`:'')+recitadoHTML(o.rec,'estrofas');
  if(S.canto && o.gabc) return h+partituraHTML(o.rubGreg ? o.gabc.replace(/(%%[\s\S]*?\)\s*)(\S)/, (m,a,b)=>a+'<alt>¶'+o.rubGreg+'</alt>'+b) : o.gabc, S.trad?o.glosa:null);
  // Traducción anclada: cada par se ubica en la línea donde aparece su primera palabra latina, en orden
  const glosaLineas=(est,pares)=>{
    const pos=[]; est.forEach((e,ie)=>e.forEach((l,il)=>l.split(/\s+/).forEach(w=>{ const n=normPal(w); if(n) pos.push({n,ie,il}); })));
    const out=est.map(e=>e.map(()=>[])); let p=0;
    (pares||[]).forEach(([la,es])=>{ const ws=la.split(/\s+/).map(normPal).filter(Boolean); if(!ws.length) return;
      let q=-1; for(let k=p;k<pos.length;k++){ if(pos[k].n===ws[0] && (ws.length<2 || (pos[k+1]&&pos[k+1].n===ws[1]))){ q=k; break; } }
      if(q<0) return; out[pos[q].ie][pos[q].il].push(es); p=q+ws.length; });
    return out.map(e=>e.map(x=>x.join(' ')));
  };
  const bi=S.lengua==='bi' && o.lang==='la';
  const usarTrad=S.lengua==='es' && o.lang==='la' && o.trad;
  let est=usarTrad?o.trad.es:o.est, amen=usarTrad?(o.trad.amen||'Amén.'):(o.amen||'');
  // El Amén final va fuera de la última estrofa y en negrita (lo dicen todos). Si viene pegado al último verso, se separa.
  if(!amen && est.length){ const u=est[est.length-1], l=u[u.length-1]||'', m=/^(.*?)\s*((?:am[eé]n[,.]?\s*)+)$/i.exec(l);
    if(m){ amen='Amén.'; const resto=m[1].trim(); est=est.slice(0,-1).concat([resto?u.slice(0,-1).concat([resto]):u.slice(0,-1)]).filter(e=>e.length); } }
  const numerar=est.length>1; const GL=(bi&&!usarTrad)?glosaLineas(est,o.glosa):null;
  // capitular en la primera estrofa, en español y en latín (no en la continuación del Te Deum). Con la traducción interlineal,
  // la capitular abarca el primer verso latino y su traducción: los dos renglones de siempre (26/11/2026)
  const capi=o.id!=='tedeum2' && est.length && /^\p{L}/u.test(est[0][0]||'') && (est[0][0]||'').length>1;
  h+=`<div class="himno${numerar?'':' sin-num'}">`+est.map((e,ie)=>{
    const c=capi && ie===0;
    return `<p class="est${c?' capi-on':''}">${numerar?`<span class="num">${ie+1}.</span>`:''}${c?capiHTML([...e[0]][0]):''}${e.map((l,il)=>`<span class="ln${c&&il<(GL?1:2)?' c':''}">${sinalefas(esc(c&&!il?l.slice([...l][0].length):l))}</span>${GL?`<span class="gl">${esc(GL[ie][il])}</span>`:''}`).join('')}</p>`; }).join('')+(amen?`<p class="est amen-fin"><b>${esc(amen)}</b></p>`:'')+'</div>';
  return h;
}
// Invitatorio de los domingos del Tiempo Ordinario: gregoriano si se canta (salvo que se elija en español)
const INV=()=>(CANTA() && S.invit!=='es' && !SOLO_ES()) ? 'greg' : 'es';
// Oraciones antes y después del oficio (base/ordinario/oraciones-oficio.yaml): latín y, debajo de cada renglón, la traducción de ADF
function oracionOficioHTML(k){
  const O=window.BASE.oraciones[k];
  const es=SOLO_ES() && k==='preparatoria';   // solo español: la oración preparatoria, en la traducción de ADF (el Sacrosanctæ queda en latín)
  const ln=(ps,pre)=>`<p class="orof">${ps.map(([a,b],k)=>`<span class="ln">${k?'':(pre||'')}${esc(es?b:a)}${S.trad&&!es?`<span class="gl">${esc(b)}</span>`:''}</span>`).join('')}</p>`;
  let h=`<p class="rub">${esc(O.rubrica)}</p>`+ln(O.texto);
  if(O.pausa) h+=`<p class="rub">${esc(O.pausa)}</p>`+ln(O.final);
  if(O.respuesta) h+=ln(O.respuesta,'<span class="k">℟.</span> ')+ln(O.versiculo,'<span class="k">℣.</span> ')+ln(O.respuesta_versiculo,'<span class="k">℟.</span> ')+ln(O.despues);
  return h;
}
// Ángelus (en el tiempo pascual, Regína cæli), desde el inicio, debajo de las horas (Juana, 20/12/2026;
// base/ordinario/angelus.yaml). Se abre como una hora (barra con «Ángelus», volver y opciones). Cantado los domingos, fiestas
// y solemnidades; los demás días, recitado; el botón lo cambia para ese día. Regína cæli solemne en solemnidades y domingos
// de Pascua. Solo español: la versión española (`espanol` en el YAML), sin partitura.
const ANGELUS=r=>r && r.dia && r.dia.tiempo==='Tiempo pascual' ? 'regina_caeli' : 'angelus';
const angFiesta=r=>CP.deIso(S.fecha).getDay()===0 || /Solemnidad|Fiesta/.test((r.dia&&r.dia.grado)||'');
const angCanta=r=>S.angDia && S.angDia.f===S.fecha ? S.angDia.c : angFiesta(r);
function angelusHTML(){
  const r=R(), k=ANGELUS(r), A=window.BASE.angelus[k], es=SOLO_ES(), canta=!es && angCanta(r);
  const sol=k==='regina_caeli' && (CP.deIso(S.fecha).getDay()===0 || /Solemnidad/.test(r.dia.grado||''));
  // donde toca el solemne se puede elegir el simple (razones pastorales; Juana, 22/12/2026), para ese día
  const usaSol=sol && !(S.angSol && S.angSol.f===S.fecha && S.angSol.v==='simple');
  let h=`<p class="dia-h">${esc(r.dia.titulo)} · ${esc(r.dia.tiempo)}</p>`;
  if(!es) h+=`<div class="modo-canto${canta?'':' rec'}" role="group" aria-label="Cantado o recitado">${[[true,'Cantado'],[false,'Recitado']].map(([v,n])=>`<button data-act="angcanto" data-v="${v?'si':'no'}" aria-pressed="${canta===v}">${n}</button>`).join('')}</div>`;
  h+=`<p class="rub">${esc(A.rubrica)}</p>`;
  if(es){   // solo español: la versión española (renglones), no la traducción interlineal (21/12/2026)
    const t=S.trad; S.trad=false;
    try{ A.espanol.forEach(b=>{ h+=recitadoHTML(b.partes.map(q=>({rol:q.rol||'', todos:!!q.todos, pares:q.texto.map(x=>[x,'']), versos:q.texto.length>1?q.texto.map(x=>[[x,'']]):null})), 'vr'); }); }
    finally{ S.trad=t; }
    return h;
  }
  A.bloques.forEach(b=>{
    if(canta && b.gabc){ if(sol && b.gabc_solemne) h+=`<div class="opciones" role="group" aria-label="Tono del Regína cæli">${[['solemne','Solemne'],['simple','Simple']].map(([v,n])=>`<button data-act="angsol" data-v="${v}" aria-pressed="${(v==='solemne')===usaSol}">${n}</button>`).join('')}</div>`;
      h+= usaSol && b.gabc_solemne ? partituraHTML(b.gabc_solemne, b.glosa_solemne) : partituraHTML(b.gabc, b.partes.flatMap(q=>q.texto), b.capitular!==false); return; }
    h+=recitadoHTML(b.partes.map(q=>({rol:q.rol||'', todos:!!q.todos, pares:q.texto, versos:(v=>v&&v.length>1?v:null)(CP._.enLineas(q.texto, q.cortes))})), 'vr');   // un renglón: junto al ℣/℟
  });
  return h;
}
// Lecturas del Oficio: referencia u obra («Del libro…», «De las Catequesis…»), título y texto en párrafos
// «Solo latín»: el texto oficial en español debajo del latín (estrofas separadas por renglón en blanco)
function tradEs(est){ return `<div class="trad-es">${est.map(e=>`<p>${esc(e).replace(/\n/g,'<br>')}</p>`).join('')}</div>`; }
function lecturaLargaHTML(sec){
  const ps=String(sec.t).split(/\n+/).filter(Boolean);
  return `<div class="lec-larga">${sec.ref?`<p class="lec-obra">${esc(sec.ref)}</p>`:''}${sec.autor?`<p class="lec-obra">${esc(sec.autor).replace(/\n/g,'<br>')}</p>`:''}`
    +(sec.titulo?`<p class="lec-tit">${esc(CP._.oracionCase(sec.titulo))}</p>`:'')+ps.map(p=>`<p>${marcas(p)}</p>`).join('')+`</div>`;
}
function examenHTML(sec){
  const f=sec.formulas.find(x=>x.id===S.examenF)||sec.formulas[0];
  const br=t=>marcas(t).replace(/\n/g,'<br>');   // (con la ✠ del Indulgéntiam en rojo)
  const vr=(k,t)=>`<p${k==='V'?' class="pv"':''}><span class="k">${k==='V'?'℣':'℟'}.</span> ${k==='R'?`<b>${br(t)}</b>`:br(t)}</p>`;
  let h=`<div class="opciones desliza" role="group" aria-label="Fórmula">${sec.formulas.map(x=>`<button data-act="examenF" data-v="${x.id}" aria-pressed="${x===f}">${esc(x.titulo)}</button>`).join('')}</div>`;
  h+=`<p>${br(sec.invitacion)}</p>`;
  if(f.latin){ // Confíteor latino, con traducción literal debajo; lo dicen todos
    // un renglón por grupo de la base (cortes de ADF), en un solo párrafo
    h+=`<p class="todos confiteor${S.trad?' il':''}">${f.todos.map(g=>`<span class="ln">${S.trad?interHTML(g):esc(g.map(x=>x[0]).join(' '))}</span>`).join('')}</p>`;
    h+=`<div class="vr${S.trad?' il':''}">`+f.absolucion.map(([k,p])=>k==='rub' ? `<p class="rub sin-k">${esc(p)}</p>` : S.trad
      ? `<p><span class="k">${k==='V'?'℣':'℟'}.</span> <span class="segs${k==='R'?' todos':''}">${interHTML(p)}</span></p>`
      : vr(k,p.map(x=>x[0]).join(' '))).join('')+'</div>';
    return h;
  }
  if(f.todos) h+=f.todos.map(p=>`<p class="todos">${br(p)}</p>`).join('');
  if(f.versos) h+=`<div class="vr">${f.versos.map(([k,t])=>vr(k,t)).join('')}</div>`;
  return h+`<div class="vr">${sec.absolucion.map(([k,t])=>vr(k,t)).join('')}</div>`;
}
function respHTML(sec){
  // Cantado: en gregoriano (si hay melodía para el tiempo); recitado: en español
  if(CANTA() && sec.gabc) return partituraHTML(sec.gabc, S.trad?sec.glosa:null, true, false, 'la', /^office-part:\s*Antiph/m.test(sec.gabc) ? {} : OIR.responsorio)+(sec.rub?`<p class="rub">${esc(sec.rub)}</p>`:'');
  const es=VES(); const la=sec.l.la, sp=sec.l[es]||sec.l.es79||sec.l.es;
  const P= S.lengua==='es'? sp : la; const Sx= S.lengua==='bi'? (sec.lit? sec.lit.map((x,i)=>[la[i][0],x]) : sp) : null;
  return `<div class="vr">${P.map((x,i)=>x[0]==='rub' ? `<p class="rub">${esc(x[1])}</p>` : `<p${x[0]==='V'?' class="pv"':''}><span class="k">${x[0]==='V'?'℣':'℟'}.</span> ${x[0]==='R'?'<b>'+marcas(x[1])+'</b>':marcas(x[1])}${Sx&&Sx[i]?`<span class="gl">${marcas(Sx[i][1])}</span>`:''}</p>`).join('')}</div>`;
}
function marianaHTML(sec){
  const ops=sec.opciones;
  // efímera: la elección vale solo mientras se mira ese día (al volver a abrir, la primera opción)
  const o= sec.efimera ? (ops.find(x=>x.id===(S._marDia||{})[ops[0].id])||ops[0]) : elegida(sec,'mariana',ops[0]);
  let h= ops.length>1 ? botonesHTML('mariana', ops[0].id, ops, o, sec.efimera, 'Antífona') : '';
  if(o.estEs) return h+`<div class="himno sin-num">${o.estEs.map(e=>`<p class="est">${e.map(l=>`<span class="ln"><b>${esc(l)}</b></span>`).join('')}</p>`).join('')}</div>`;   // solo español: la dicen todos (negrita), como la latina
  if(!CANTA() && o.rec) return h+recitadoHTML(o.rec,'prosa');
  if(S.canto && S.antGreg && o.gabc) return h+partituraHTML(o.gabc, S.trad?o.glosa:null);
  const es=VES(); const la=o.l.la, sp=o.l[es]||o.l.es79||o.l.es;
  let P=S.lengua==='es'?sp:(la||sp); const Sx=S.lengua==='bi'&&la?sp:null;
  if(!la && S.lengua!=='es') h+=`<p class="aviso">Esta antífona está cargada solo en español en el prototipo.</p>`;
  const LIT=BI()&&la&&o.lit?o.lit:null;
  h+= LIT ? `<div class="himno sin-num"><p class="est">${P.map((l,i)=>`<span class="ln">${esc(l)}</span><span class="gl">${esc(LIT[i]||'')}</span>`).join('')}</p></div>`
     : `<div class="himno sin-num"><p class="est">${P.map(l=>`<span class="ln">${esc(l)}</span>`).join('')}</p>${Sx?`<p class="est gl">${Sx.map(l=>`<span class="ln">${esc(l)}</span>`).join('')}</p>`:''}</div>`;
  return h;
}

// Comunes de los santos: debajo de cada elemento que tiene varias opciones (las «O bien» y variantes del libro), un botón
// discreto para elegir cualquiera. Sección de la hora → elementos (claves de la base) que muestra.
const CAMPOS_SEC={invitatorio:['inv_ant'], himno:['himno'], salmodia:['salmodia','ant','versiculo'], lectura:['lectura','versiculo'], responsorio:['responsorio'],
  cantico:['ant_benedictus','ant_magnificat'], preces:['preces'], padrenuestro:['padrenuestro_intro'], oracion:['oracion'],
  lectura1:['lectura1'], 'lectura1-r':['resp1'], lectura2:['lectura2'], 'lectura2-r':['resp2']};
const NOMBRE_CAMPO={inv_ant:'Antífona del invitatorio', himno:'Himno', salmodia:'Salmodia', ant:'Antífona', versiculo:'Versículo', lectura:'Lectura breve', responsorio:'Responsorio breve',
  ant_benedictus:'Antífona del Benedictus', ant_magnificat:'Antífona del Magníficat', preces:'Preces', padrenuestro_intro:'Monición del Padre nuestro',
  oracion:'Oración', lectura1:'Primera lectura', resp1:'Responsorio', lectura2:'Segunda lectura', resp2:'Responsorio'};
function otrasHTML(r, id, vistas){
  if(!r.alts || !id || /^c-/.test(id)) return '';
  let hk=r.hora+(r.primeras?'1':'');
  if(/^l-/.test(id)){ hk='laudes'; id=id.slice(2); }   // Oficio unido a Laudes
  const ks=(CAMPOS_SEC[id]||[]).filter(c=>c!=='salmodia').map(c=>hk+'|'+c).filter(k=>r.alts[k] && !vistas.has(k));   // (la salmodia: debajo de la antífona del salmo que cambia)
  ks.forEach(k=>vistas.add(k));
  return ks.map(k=>`<div class="otras"><button class="discreto" data-act="otras" data-v="${esc(k)}">Otras opciones${ks.length>1?' · '+esc(NOMBRE_CAMPO[k.split('|')[1]].toLowerCase()):''}</button></div>`).join('');
}
// Salmodia con opciones (último salmo de Laudes de difuntos…): «Otras opciones» debajo de la antífona del salmo que cambia
function otrasSalmoHTML(r, secId, sec){
  if(!r.alts || !secId || !/^(l-)?salmodia$/.test(secId) || sec.rep) return '';
  const m=/^a(\d+)$/.exec(sec.id||''); if(!m) return '';
  const hk=/^l-/.test(secId) ? 'laudes' : r.hora+(r.primeras?'1':''), k=hk+'|salmodia', a=r.alts[k];
  return a && (a.dif||[]).includes(+m[1]-1) ? `<div class="otras"><button class="discreto" data-act="otras" data-v="${esc(k)}">Otras opciones</button></div>` : '';
}
function hojaOtras(k){
  const a=(R().alts||{})[k]; if(!a) return;
  hoja(NOMBRE_CAMPO[k.split('|')[1]]||'Opciones', `<ul class="opc-lista">${a.ops.map((o,i)=>`<li><button data-act="eligeop" data-k="${esc(k)}" data-v="${i}" aria-pressed="${i===a.i}"><span class="n">${esc(o.n)}</span>${o.ver?`<span class="v">${esc(o.ver)}</span>`:''}</button></li>`).join('')}</ul>`);
}
// Hoja del botón del inicio: el común, el caso y el grado (desplegables) y las horas
function hojaComunes(){
  const L=CP._.COMUNES_SANTOS, sel=S.comunSel=Object.assign({g:0, c:0, grado:'Memoria'}, S.comunSel||{}), G=L[sel.g]||L[0];
  const opt=(v,n,on)=>`<option value="${esc(String(v))}"${on?' selected':''}>${esc(n)}</option>`;
  const nom=n=>{ const x=n.replace(/^Común de (la )?/,''); return x[0].toUpperCase()+x.slice(1); };
  const sol=sel.grado==='Solemnidad';
  const hs=[['oficio','Oficio de lectura'],['laudes','Laudes'],['tercia','Tercia'],['sexta','Sexta'],['nona','Nona'], ...(sol?[['visperas1','I Vísperas']]:[]), ['visperas', sol?'II Vísperas':'Vísperas']];
  hoja('Comunes de los santos', `<p class="rub">Para celebrar a un santo que no está en el calendario, con los textos del común. Donde dice «N.», se dice el nombre.</p>
    <div class="elige-comun">
      <label><span>Común</span><select data-chg="comun" data-k="g">${L.map((x,i)=>opt(i, nom(x.n), i===sel.g)).join('')}</select></label>
      ${G.casos.length>1?`<label><span>Para</span><select data-chg="comun" data-k="c">${G.casos.map((x,i)=>opt(i, x.n, i===sel.c)).join('')}</select></label>`:''}
      <label><span>Grado</span><select data-chg="comun" data-k="grado">${['Memoria','Fiesta','Solemnidad'].map(x=>opt(x, x, x===sel.grado)).join('')}</select></label>
    </div>
    <ul class="horas">${hs.map(([id,n])=>`<li class="disp"><button data-act="abrircom" data-v="${id}"><span class="n">${n}</span><span class="h"></span><span class="chev">${CHEV(1)}</span></button></li>`).join('')}</ul>`);
}
document.addEventListener('change',e=>{
  const sel=e.target.closest('select[data-chg="comun"]'); if(!sel) return;
  const c=S.comunSel=Object.assign({g:0, c:0, grado:'Memoria'}, S.comunSel||{}), k=sel.dataset.k;
  if(k==='g'){ c.g=+sel.value; c.c=0; } else if(k==='c') c.c=+sel.value; else c.grado=sel.value;
  guardar(); hojaComunes();
  const f=$(`#capa select[data-k="${k}"]`); if(f) f.focus({preventScroll:true});
});

function horaHTML(){
  _id=0; GAB.clear();
  if(S.hora==='angelus') return angelusHTML();
  const r=R(); let h='', secAct=null; const vistas=new Set();
  const sinNombre=S.hora==='completas' || r.primeras;   // Completas y I Vísperas: sin el nombre de la celebración
  h+=`<p class="dia-h">${sinNombre?(r.primeras?'I Vísperas · ':''):esc(r.dia.titulo)+' · '}${esc(r.dia.tiempo)}${r.dia.visperas&&!sinNombre?`<br>${esc(r.dia.visperas)}`:''}${(f=>f.length>1?`<br>Calendario: ${esc((f.find(x=>x.on)||f[0]).txt)}`:'')(fichasCal())}</p>`;
  // dos comunes: primero los botones para elegirlo y, debajo, la nota de dónde se toma cada cosa
  if(r.dos && r.dos.ops.length>1) h+=`<div class="opciones desliza dos-comunes" role="group" aria-label="Común">${r.dos.ops.map(x=>`<button data-act="comundia" data-k="${r.dos.f}" data-v="${x.id}" aria-pressed="${x.id===r.dos.actual}" title="${esc(x.n)}">${esc(x.n)}</button>`).join('')}</div>`;   // en una línea que se desliza, como los himnos (26/11/2026)
  if(r.dia.nota) h+=`<p class="aviso">${esc(r.dia.nota)}</p>`;
  // I Vísperas del domingo: en ADF, antes de empezar, la oración preparatoria (introduce el oficio de toda la semana)
  if(r.hora==='visperas' && r.primeras && CP.deIso(S.fecha).getDay()===6)
    h+=`<div class="prep"><button class="discreto" data-act="prep" aria-expanded="${!!S._prep}">Oración preparatoria</button></div>`+(S._prep?`<div class="orof-b">${oracionOficioHTML('preparatoria')}</div>`:'');
  // Cantado | Recitado: interruptor deslizante, distinto de los botones de opciones (26/11/2026)
  h+=`<div class="modo-canto${CANTA()?'':' rec'}" role="group" aria-label="Cantado o recitado">${[[true,'Cantado'],[false,'Recitado']].map(([v,n])=>`<button data-act="cantado" data-v="${v?'si':'no'}" aria-pressed="${CANTA()===v}">${n}</button>`).join('')}</div>`;
  // Invitatorio: solo los domingos (ADF), en Laudes o en el Oficio de lectura, si es la primera oración del día
  const domInv = CP.deIso(S.fecha).getDay()===0 && !r.difuntos, invL = r.hora==='laudes' && domInv, invO = r.hora==='oficio' && domInv;
  if(invL || invO){ const on = invL ? S.invLaudes!==false : !!S.invOficio;
    h+=`<div class="opciones unir"><button data-act="invtog" aria-pressed="${on}">Invitatorio</button></div><p class="rub nota-inv">Si ${invL?'Laudes es':'el Oficio de lectura es'} la primera oración, se hace el Invitatorio.</p>`; }
  let pleg=null;
  r.secciones.forEach(sec=>{
    if(sec.k==='sec'){
      secAct=sec.id;
      // Vísperas: antes de la conclusión (o del examen, si ya están unidas), el botón para seguir con Completas
      if(r.hora==='visperas' && !r.latin && (sec.id==='bendicion'||sec.id==='c-examen')) h+=`<div class="opciones unir"><button data-act="unir" aria-pressed="${!!r.unidas}">Conclusión de Completas</button></div>`;
      if(r.hora==='oficio' && !r.latin && (sec.id==='oracion'||sec.id==='l-laudes')) h+=`<div class="opciones unir"><button data-act="unirl" aria-pressed="${!!r.unidas}">Seguir con Laudes</button></div>`;
      pleg=sec.plegable?sec.id:null;
      h+=`<h2 class="sec" id="s-${sec.id}">${esc(sec.t)}${sec.plegable?` <button data-act="examen" aria-expanded="${S.examen}">${S.examen?'Ocultar':'Mostrar'}</button>`:''}${sec.ref?`<span class="sref">${esc(cita(sec.ref))}</span>`:''}</h2>`;
      h+=otrasHTML(r, sec.id, vistas);   // «Otras opciones», justo debajo del título del elemento
      return;
    }
    if(sec.inv && sec.inv!==INV()) return;   // invitatorio: gregoriano o en español, según se eligió
    aplicarModo(sec.k, sec);
    if(sec.pleg && !S.examen) return;
    if(sec.k==='rub' && pleg && !S.examen) return;
    switch(sec.k){
      case 'rub': h+=`<p class="rub">${esc(sec.t)}</p>`; break;
      case 'conmbtn': h+=`<div class="opciones unir conm" role="group" aria-label="Conmemoración">${sec.ops.map(n=>`<button data-act="conm" data-v="${esc(n)}" aria-pressed="${sec.on===n}">Conmemoración de ${esc(corto(n.split(',')[0]))}</button>`).join('')}</div>`; break;
      case 'aviso': h+=`<p class="aviso">${esc(sec.t)}</p>`; break;
      case 'lectura_larga': h+=lecturaLargaHTML(sec); break;
      case 'salop': h+=`<div class="opciones" role="group" aria-label="Salmodia">${[['dia','Salmodia del día'],['comp','Complementaria']].map(([v,n])=>`<button data-act="salop" data-v="${v}" aria-pressed="${(v==='comp')===sec.comp}">${n}</button>`).join('')}</div>`; break;
      case 'vr': h+=vrHTML(sec); break;
      case 'vr1': { if(BI()&&sec.il){ h+=`<div class="vr il"><p><span class="k">${/^R\./.test(sec.t.la)?'℟':'℣'}.</span> <span class="segs">${interHTML(sec.il)}</span></p></div>`; break; } const t=txt(sec.t); h+=`<div class="vr"><p><span class="k">℣.</span> ${marcas(t.p.replace(/^R\. /,''))}${t.s?`<span class="gl">${marcas(t.s.replace(/^R\. /,''))}</span>`:''}</p></div>`; break; }
      case 'doxo': h+=prosaHTML(sec.t,null,'',sec.il); break;
      case 'prosa': h+=(sec.n?`<p class="rub">${esc(sec.n)}</p>`:'')+(sec.orac&&!sec.il&&sec.t&&sec.t.la==null&&!txt(sec.t).falta ? oracionHTML(sec) : prosaHTML(sec.t, sec.amen, '', sec.il)); break;
      case 'oremos': h+= BI()&&sec.il ? `<p class="il"><b>${interHTML(sec.il)}</b></p>` : `<p><b>${esc(txt(sec.t).p)}</b></p>`; break;
      case 'lectura': { const t=txt(sec.t); const ref=sec.ref?txt(sec.ref).p:''; if(BI()&&sec.il){ h+=`<p class="il"><span class="lec-ref">${esc(cita(ref))}</span>${interHTML(sec.il)}</p>`+(sec.aviso?`<p class="aviso">${esc(sec.aviso.txt)}</p>`:''); break; } h+=`<p class="lec-b">${ref?`<span class="lec-ref">${esc(cita(ref))}</span>`:''}${sec.la?capiTxt(t.p):lecturaMarcada(t.p)}</p>`+(t.s?`<p class="gl">${esc(t.s)}</p>`:'')+(sec.aviso&&S.lengua!=='es'?`<p class="aviso">${esc(sec.aviso.txt)}</p>`:''); break; }
      case 'himno': h+=himnoHTML(sec); break;
      case 'invop': if(CANTA()) h+=`<div class="opciones" role="group" aria-label="Invitatorio">${[['greg','Gregoriano'],['es','En español']].map(([v,n])=>`<button data-act="invit" data-v="${v}" aria-pressed="${INV()===v}">${n}</button>`).join('')}</div>`; break;
      case 'invgreg': h+=`<div class="ant-greg">${partituraHTML(sec.ant.gabc, S.trad?sec.ant.glosa:null)}</div><p class="rub">La antífona se repite después de cada estrofa.</p>`
        +sec.estrofas.map(e=>partituraHTML(e.gabc, S.trad?e.glosa:null, false, false, 'la', OIR.invocacion)).join(''); break;
      case 'ant': h+=antHTML(sec)+otrasSalmoHTML(r, secAct, sec); break;
      case 'salmoinv': {   // Salmo 94 del invitatorio: en estrofas, con capitular, «Venid, postrémonos por tierra» en versalitas
        // y la antífona repetida después de cada estrofa (después de la última, la repetición que sigue al salmo)
        const antRep=sec.ant ? `<div class="ant"><p><span class="n">Ant.</span><b>${marcas(sec.ant.replace(/ \* /,' '))}</b></p></div>` : '';
        const ln=(l,c)=>`<span class="ln${c?' c':''}">${esc(l).replace(/^(Venid, postrémonos por tierra)/i,'<span class="vers">$1</span>')}</span>`;
        h+=`<div class="salmo-h"><span class="t">${esc(cita(sec.titulo))}</span>${sec.lema?`<span class="lema">${esc(sec.lema)}</span>`:''}</div>`
          +`<div class="himno sin-num">${sec.estrofas.map((e,ie)=>{
              const cap=ie===0 && /^\p{L}/u.test(e[0]||'') ? [...e[0]][0] : '';
              return `<p class="est${cap?' capi-on':''}">${cap?capiHTML(cap):''}${e.map((l,il)=>ln(cap&&!il?l.slice(cap.length):l, cap&&il<2)).join('')}</p>`
                +(ie<sec.estrofas.length-1?antRep:''); }).join('')}</div>`+(sec.esTexto?tradEs(sec.esTexto):''); break; }
      case 'salmo': h+=salmoHTML(sec)+(sec.esTexto?tradEs(sec.esTexto):'')+(sec.rubrica?`<p class="rub">${esc(sec.rubrica)}</p>`:''); break;
      // «Solo latín» (src/latin.js): antífona, versículos y responsorios, preces y lecturas en latín, con el español debajo
      case 'antla': h+=`<div class="ant"><p><span class="n">Ant.</span><b>${marcas(sec.la)}</b></p>${sec.es?`<span class="gl">${esc(sec.es)}</span>`:''}</div>`; break;
      case 'vrla': { const k=x=>x==='V'?'℣':x==='R'?'℟':'';
        h+=`<div class="vr">${sec.l.map(([r,t])=>`<p${r==='V'?' class="pv"':''}>${r?`<span class="k">${k(r)}.</span> `:''}${r==='R'?'<b>'+marcas(t)+'</b>':marcas(t)}</p>`).join('')}</div>`;
        if(sec.es) h+=`<div class="trad-es">${sec.es.filter(x=>x[0]!=='rub').map(([r,t])=>`<p>${r?k(r)+'. ':''}${esc(t)}</p>`).join('')}</div>`; break; }
      case 'precesla': { const [intro,...resto]=sec.l;
        h+=`<p>${esc(intro)}</p>`+resto.map(t=>/^–/.test(t)?`<div class="vr"><p class="todos"><span class="k">℟.</span> ${esc(t.replace(/^–\s*/,''))}</p></div>`:`<p class="prece-la">${esc(t).replace(/\n/,'&nbsp;<span class="sg">–</span><br>')}</p>`).join('');
        if(sec.es && sec.es.preces) h+=`<div class="trad-es"><p>${esc(sec.es.intro)}</p><p>℟. ${esc(sec.es.respuesta)}</p>${sec.es.preces.map(p=>`<p>${esc(Array.isArray(p)?p.join(' '):p)}</p>`).join('')}</div>`; break; }
      case 'lecturala': h+=`<div class="lec-larga">${sec.ref?`<p class="lec-obra">${esc(sec.ref)}</p>`:''}${sec.sub?`<p class="lec-tit">${esc(sec.sub)}</p>`:''}`
          +(sec.verso ? `<p>${sec.ls.map(esc).join('<br>')}</p>` : sec.ls.map(t=>`<p>${esc(t)}</p>`).join(''))+`</div>`
          +(sec.es?`<div class="trad-es">${lecturaLargaHTML(sec.es)}</div>`:''); break;
      case 'resp': h+=respHTML(sec); break;
      case 'mariana': h+=marianaHTML(sec); break;
      case 'deo':   // ℟. Deo grátias, con su traducción (interlineal, palabra por palabra; si no, debajo)
        // cantado, en partitura, con la melodía del Liber (Juana, 12/12/2026)
        if(S.canto && CANTA() && sec.gabc){ h+=partituraHTML(sec.gabc, S.trad?sec.glosa:null, false); break; }
        h+= S.trad&&sec.il ? `<div class="vr il"><p><span class="k">℟.</span> <b class="segs">${interHTML(sec.il)}</b></p></div>`
          : `<div class="vr"><p><span class="k">℟.</span> <b>${esc(sec.t)}</b>${sec.tr&&S.trad?`<span class="gl">${esc(sec.tr)}</span>`:''}</p></div>`; break;   // la traducción, solo si está activa
      case 'examen': h+=examenHTML(sec); break;
      case 'cantico':
        // Laudes y Vísperas, cantado: el Benedictus o el Magníficat en el modo del día, con la entonación en cada verso
        if(sec.modo && !sec.gabc && CANTA()){
          const cod=tonoDe(sec), lista=S.salmos==='todos'?sec.versos:S.salmos==='pautado'?[]:sec.versos.slice(0,1);
          h+=`<div class="salmo-h"><div class="cab"><span class="t">${esc(sec.titulo)}</span>${selectorModo(sec)}</div></div>`;
          // con la capitular del gregoriano (en la partitura) o, si no hay partitura, en el primer verso
          if(lista.length) h+=partituraHTML(versalitasGabc(`name:cantico;\ntono:${cod};\n%%\n${SAL.gabcSalmo(lista,cod,'la',{entonarTodos:true, marcas:true, renglones:true, siguiente:sec.versos[lista.length]})}`), S.trad&&sec.inter?lista.flatMap((v,i)=>sec.inter[i]||[]):null, true, true, 'la', OIR.cantico);
          const resto=sec.versos.slice(lista.length);
          if(resto.length) h+=`<div class="versos${S.trad?' inter':''}">${versosMarcados(resto.map(v=>SAL.marcadoVerso(SAL.pautarVerso(v,cod,'la',true))),S.trad&&sec.inter?sec.inter.slice(lista.length):null, !lista.length)}</div>`;
          break;
        }
        h+=`<div class="salmo-h"><span class="t">${esc(sec.titulo)}</span></div>`
          +(!sec.gabc ? `<div class="versos${S.trad?' inter':''}">${versosMarcados(sec.versos,S.trad?sec.inter:null,true)}</div>`   // sin partitura (Benedictus): todo pautado
            : CANTA() ? partituraHTML(sec.gabc.replace(/initial-style:\s*0;?\n?/,''), S.trad?sec.glosa:null, true, true, 'la', OIR.cantico)   // Nunc dimíttis: acentos del modo en 700, como el pautado; capitular del gregoriano
              +`<div class="versos${S.trad?' inter':''}">${versosMarcados(sec.versos,S.trad?sec.inter:null)}</div>`
            : `<div class="versos${S.trad?' inter':''}">${versosMarcados([sec.verso1,...sec.versos],S.trad?[sec.inter1,...sec.inter]:null,true)}</div>`); break;
      case 'preces': {
        // Cada prece: flexa (†) en el corte del medio y asterisco (*) al final; la respuesta la dicen todos
        if(sec.renglones){ h+=sec.renglones.map(t=>`<p>${esc(t)}</p>`).join(''); break; }
        // después de cada prece, la respuesta (la dicen todos)
        const prece=pr=>{ const [a,b]=CP._.marcarPrece(pr);
          return (b ? `<p><span class="pa">${esc(a)}&nbsp;<span class="sg">†</span></span><span class="pb">${esc(b)}&nbsp;<span class="sg">*</span></span></p>`
              : `<p><span class="pa">${esc(a)}&nbsp;<span class="sg">*</span></span></p>`)   // prece sin corte
            +`<div class="vr"><p class="todos"><span class="k">℟.</span> ${esc(sec.respuesta)}</p></div>`; };
        // ADF reza solo 4 preces (en Vísperas, la última si es por los difuntos): las demás, en un desplegable
        // como el del examen de conciencia, con una nota al final de la línea que explica por qué (Juana, 14/12/2026)
        const A=sec.hora ? CP._.precesADF(sec.preces, sec.hora) : {ver:sec.preces.map((x,i)=>i), ocultas:[]}, oc=new Set(A.ocultas);
        const pleg=()=>`<div class="pleg-pr"><button class="tit" data-act="precesmas" aria-expanded="${!!S.precesTodas}">${S.precesTodas?'Menos preces':'Más preces'}</button>`
          +`<button class="nota" data-act="precesnota" data-v="${A.difuntos?'d':''}" aria-label="Por qué se ocultan estas preces">${ICO_NOTA}</button></div>`;
        h+=`<p>${esc(sec.intro)}</p><div class="vr"><p class="todos"><span class="k">℟.</span> ${esc(sec.respuesta)}</p></div>`
          +`<div class="preces">${sec.preces.map((pr,i)=>(i===A.ocultas[0]?pleg():'')+(oc.has(i)&&!S.precesTodas?'':prece(pr))).join('')}</div>`;
        break; }
      case 'pater':
        { // hasta el asterisco lo entona el que preside; desde ahí, todos (negrita). Un renglón por frase.
          if(sec.esLineas){   // solo español
            const ls=sec.esLineas.map(l=>{ const k=l.indexOf(' * ');
              return k<0 ? `<span class="ln todos">${esc(l)}</span>` : `<span class="ln">${esc(l.slice(0,k))} <span class="sg">*</span> <span class="todos">${esc(l.slice(k+3))}</span></span>`; });
            h+=(sec.intro?`<p>${esc(sec.intro)}</p>`:'')+`<p class="rec renglones capi-on">${capitularLn(ls)}</p>`; break; }
          const uno=ps=> S.trad ? interHTML(ps) : marcas(ps.map(x=>x[0]).join(' '));
          const ls=(sec.lineas||[sec.pares]).map(l=>{
            const k=l.findIndex(x=>/^\*/.test(x[0]));
            if(k<0) return `<span class="ln todos">${uno(l)}</span>`;
            const a=l.slice(0,k), b=l.slice(k).map((x,i)=>i?x:[x[0].replace(/^\*\s*/,''),x[1]]);
            return `<span class="ln">${uno(a)} <span class="sg">*</span> <span class="todos">${uno(b)}</span></span>`; });
          h+=(sec.intro?`<p>${esc(sec.intro)}</p>`:'')+`<p class="rec renglones capi-on${S.trad?' il':''}">${capitularLn(ls)}</p>`; break; }
      case 'conclusion': {
        const o=sec.opciones.find(x=>x.id===S.concl)||sec.opciones[0];
        h+=`<div class="opciones desliza" role="group" aria-label="Conclusión">${sec.opciones.map(x=>`<button data-act="concl" data-v="${x.id}" aria-pressed="${x===o}">${esc(x.n)}</button>`).join('')}</div>`+vrHTML(o)+(o.despues?recitadoHTML(o.despues):''); break; }
      case 'greg': h+=`<div class="salmo-h"><span class="t">${esc(sec.titulo)}</span>${sec.ref?`<span class="ref">${esc(sec.ref)}</span>`:''}</div>`+partituraHTML(sec.gabc, sec.glosa, false); break;
    }
  });
  aplicarModo();
  h+=`<p class="fin">✠</p>`;
  return h;
}

/* ---------- Portada ---------- */
// La hora que toca según el reloj: hasta 1:30 antes y después de su hora (Laudes 6, Tercia 9, Sexta 12, Nona 15, Vísperas 18, Completas 21).
// El Oficio de lectura se marca junto con Laudes.
function horasAhora(){ const d=new Date(), m=d.getHours()*60+d.getMinutes();
  const h=[['laudes',6],['tercia',9],['sexta',12],['nona',15],['visperas',18],['completas',21]].find(([id,x])=>id==='visperas' ? (m>=16*60+30 && m<=20*60+30) : Math.abs(m-x*60)<=90);
  return !h ? [] : h[0]==='laudes' ? ['oficio','laudes'] : [h[0]]; }
const HORAS=[['oficio','Oficio de lectura'],['laudes','Laudes'],['tercia','Tercia'],['sexta','Sexta'],['nona','Nona'],['visperas','Vísperas'],['completas','Completas']];
const COLORES={Verde:'#3f9142','Rosa o morado':'#d58aa0',Morado:'#6b3f8a',Rojo:'#b0302a',Blanco:'#fff',Rosa:'#d58aa0',Negro:'#333','Azul o blanco':'#4f7fbf'};
// «Rojo o color del Tiempo litúrgico» → rojo: el primero que nombra
const colorLit=c=>COLORES[c]||COLORES[(c||'').split(' ')[0]]||'#3f9142';
/* Calendario del mes (al tocar la fecha en el inicio): cada día con un globito de su color litúrgico */
let _calMes=null;
function hojaCalendario(){
  const M=CP._.MESES, hoy=fechaHoy();
  const [y,m]=(_calMes||S.fecha).slice(0,7).split('-').map(Number);
  const pad=n=>String(n).padStart(2,'0'), mes=`${y}-${pad(m)}`;
  const primero=new Date(y,m-1,1), dias=new Date(y,m,0).getDate(), hueco=primero.getDay();   // la semana empieza el domingo
  let celdas='<span></span>'.repeat(hueco);
  for(let d=1; d<=dias; d++){
    const f=`${mes}-${pad(d)}`, ok=CP.enRango(f), r=ok?CP.diaCal(f, SEL()):null;
    const cls=[f===S.fecha?'sel':'', f===hoy?'hoy':'', r&&/^(Domingo|Solemnidad)$/.test(r.g)?'mayor':''].join(' ').trim();
    celdas+= ok ? `<button class="${cls}" data-act="irdia" data-v="${f}" aria-label="${esc(d+' de '+M[m-1]+': '+r.n+' ('+r.c.toLowerCase()+')')}" ${f===S.fecha?'aria-current="date"':''}><span class="num">${d}</span><span class="globo" style="--col:${colorLit(r.c)}"></span></button>`
               : `<button disabled aria-label="${d}"><span class="num">${d}</span></button>`;
  }
  const antes=CP.enRango(CP.masDias(`${mes}-01`,-1)), despues=CP.enRango(`${m===12?y+1:y}-${pad(m===12?1:m+1)}-01`);
  const cuerpo=`<div class="calmes">
    <div class="calmes-h"><button class="iconbtn" data-act="calmes" data-v="-1" aria-label="Mes anterior" ${antes?'':'disabled'}>${CHEV(-1)}</button><h3>${M[m-1][0].toUpperCase()+M[m-1].slice(1)} ${y}</h3><button class="iconbtn" data-act="calmes" data-v="1" aria-label="Mes siguiente" ${despues?'':'disabled'}>${CHEV(1)}</button></div>
    <div class="calmes-s" aria-hidden="true"><span>D</span><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span></div>
    <div class="calmes-g">${celdas}</div>
    ${mes!==hoy.slice(0,7)?'<button class="discreto" data-act="calhoy">Volver a este mes</button>':''}
  </div>`;
  // ya abierto: se cambia solo el mes, sin volver a abrir la hoja
  const b=$('#capa .sheet-b'); if(b && b.querySelector('.calmes')) b.innerHTML=cuerpo; else hoja('Calendario', cuerpo);
}
// Vísperas del día: I Vísperas (sábados y vísperas de solemnidad), II Vísperas (domingos y solemnidades) o Vísperas
function nombreVisperas(){
  const hoy=CP.diaCal(S.fecha, SEL()), fm=CP.masDias(S.fecha,1), man=CP.enRango(fm)?CP.diaCal(fm, SEL()):null;
  if(!hoy) return 'Vísperas';
  if(man && man.pv && !(hoy.sol && !man.sol) && hoy.t!=='Triduo') return 'I Vísperas';
  return (hoy.dom || hoy.sol) ? 'II Vísperas' : 'Vísperas';
}
// Imagen de la tarjeta: la que toca al día y a la franja horaria (completas.js); si no hay, el coro
function iluHTML(f){
  const i=window.ILU_DIR && window.ILUS ? CP.ilustracion(f||S.fecha, SEL(), CP.franjaHoraria(new Date())) : null;
  const url=i==null ? window.ILU : window.ILU_DIR+window.ILUS.img[i]+'.webp', alt=i==null ? 'Coro cantando' : window.ILUS.d[i];
  return `<span class="ilu" role="img" aria-label="${esc(alt)}" style="--ilu:url(${url})"></span>`;
}
// Título del día: el nombre arriba y, en un renglón aparte, los títulos del santo («obispo y doctor de la Iglesia»,
// «papa y mártir», «reina»), en letra más fina. Se parte por las comas: lo que empieza en minúscula es título, salvo
// lo que empieza con «y» («y Metodio», «y compañeros»), que sigue al nombre. Si los títulos estaban intercalados
// («Andrés Dung-Lac, presbítero, y compañeros, mártires»), se juntan: «Andrés Dung-Lac y compañeros» / «presbítero y mártires».
function partesTitulo(t){
  const nombre=[], titulos=[];
  t.split(', ').forEach((x,i)=>{
    if(i>0 && /^[a-záéíóúñ]/.test(x) && !/^(y|e) /.test(x)) titulos.push(x);
    else if(i>0 && /^(y|e) /.test(x)) nombre.push(nombre.pop()+' '+x);
    else nombre.push(x);
  });
  // dos títulos: «presbítero y mártires»; tres o más: los de cada uno con «y», y el común al final: «papa y obispo, mártires»
  const tit=titulos.length>2 ? titulos.slice(0,-1).join(' y ')+', '+titulos[titulos.length-1] : titulos.join(' y ');
  return {nombre:nombre.join(', '), titulos:tit};
}
function tituloHTML(t){
  const p=partesTitulo(t);
  return esc(p.nombre)+(p.titulos?`<span class="tit">${esc(p.titulos)}</span>`:'');
}
// El título del día se achica hasta entrar en la tarjeta, que no cambia de proporción. Solo si ni al mínimo entra, la tarjeta crece.
function ajustarTitulo(){ document.querySelectorAll('.portada .dia').forEach(ajustarTarjeta); }
function ajustarTarjeta(dia){
  const txt=dia.querySelector('.txt'), h=txt&&txt.querySelector('h2'); if(!h) return;
  dia.classList.remove('crece'); h.style.fontSize='';
  const raiz=parseFloat(getComputedStyle(document.documentElement).fontSize)||16, min=raiz*1.05;
  let t=parseFloat(getComputedStyle(h).fontSize);
  while(txt.scrollHeight>txt.clientHeight+1 && t>min){ t=Math.max(min,t-1); h.style.fontSize=t+'px'; h.style.lineHeight=t<raiz*1.2?'1.2':''; }
  if(txt.scrollHeight>txt.clientHeight+1) dia.classList.add('crece');
}
let vigiaTitulo=null;
function vigilarTitulo(){
  ajustarTitulo();
  if(document.fonts&&document.fonts.ready) document.fonts.ready.then(ajustarTitulo);
  if(!vigiaTitulo && window.ResizeObserver){ let ancho=0; vigiaTitulo=new ResizeObserver(e=>{ const w=Math.round(e[0].contentRect.width); if(w!==ancho){ ancho=w; ajustarTitulo(); } }); }
  const d=$('.carrusel'); if(vigiaTitulo&&d){ vigiaTitulo.disconnect(); vigiaTitulo.observe(d); }
}
// Íconos dibujados (como volver y los tres puntos): flechas y nota del día
const CHEV=d=>`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d<0?'M15 5l-7 7 7 7':'M9 5l7 7-7 7'}"/></svg>`;
// Calendario: liviano, para equilibrar los tres puntos del otro lado (trazo más fino y gris de dato; 4/12/2026)
const ICO_CAL='<svg class="ico ico-cal" viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="5.5" width="15" height="14" rx="3"/><path d="M4.5 10h15M8.75 3.75v3.5M15.25 3.75v3.5"/></svg>';
const ICO_NOTA='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.7" r="1" fill="currentColor" stroke="none"/></svg>';
function portadaHTML(){
  const r=R(); const esHoy=S.fecha===fechaHoy(), ahora=esHoy?horasAhora():[];
  // Fichas del día (lugar, feria, Santa María en sábado): solo cuando hacen falta; cada una se prende o se apaga.
  // La nota del día va en la tarjeta, al lado del tipo de celebración (26/11/2026).
  const fc=fichasCal();
  const cals=fc.length ? `<div class="cals" role="group" aria-label="Opciones de este día">${fc.map(c=>`<button class="cal${c.tipo==='dia'?' txt':''}" data-act="cal" data-v="${esc(c.id)}" aria-pressed="${c.on}" aria-label="${esc(c.txt===c.desc?c.txt:c.txt+': '+c.desc)}">${c.corto?`${esc(c.corto)}<span class="largo">${esc(c.txt.slice(c.corto.length))}</span>`:esc(c.txt)}</button>`).join('')}</div>` : '';
  // Tarjeta de un día: la del día elegido y, a los costados, las de ayer y mañana, que asoman (carrusel; 4/12/2026).
  // Las de los costados son solo imagen (inert): la del medio es la que se usa.
  const tarjeta=(f, vecina)=>{
    if(vecina && !CP.enRango(f)) return '<div class="dia vecina vacia" aria-hidden="true"></div>';
    const t=CP.tarjeta(f, SEL()); if(!t) return '<div class="dia vecina vacia" aria-hidden="true"></div>';
    return `<div class="dia${vecina?' vecina':' actual'}"${vecina?' aria-hidden="true" inert':''}>
      <div class="txt">
        <div><div class="hoy">${esc(t.grado)}${t.nota?`<button class="nota" data-act="nota" aria-label="Nota de este día">${ICO_NOTA}</button>`:''}</div><h2>${tituloHTML(t.titulo)}</h2></div>
        <div class="meta"><span class="color" style="--col:${colorLit(t.color)}">${esc(t.tiempo)}</span>${t.salterio?`<span>${esc(t.salterio)}</span>`:''}${t.bio?'<button class="bio" data-act="bio">Síntesis biográfica</button>':''}</div>
      </div>
      <div class="arco">${iluHTML(f)}</div>
    </div>`;
  };
  const fa=CP.masDias(S.fecha,-1), fs=CP.masDias(S.fecha,1);
  return `<div class="portada"><h1 class="vh">Liturgia de las Horas</h1>
    <div class="navdia">
      <div class="lado"><button class="iconbtn calbtn" data-act="calendario" aria-label="Calendario">${ICO_CAL}</button></div>
      <button class="fecha" data-act="calendario" aria-label="${esc((esHoy?'Hoy, ':'')+r.fechaTxt)}. Abrir el calendario">${esHoy?'Hoy, ':''}${esc(esHoy?r.fechaTxt.toLowerCase():r.fechaTxt)}</button>
      <div class="lado der">${esHoy?'':'<button class="hoybtn" data-act="hoy">Hoy</button>'}<button class="iconbtn mas" data-act="opciones" aria-label="Opciones"><svg class="ico" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg></button></div>
    </div>
    <div class="carrusel" role="group" aria-roledescription="carrusel" aria-label="Día">
      <div class="pista">${tarjeta(fa,true)}${tarjeta(S.fecha,false)}${tarjeta(fs,true)}</div>
      <button class="paso paso-ant" data-act="dia" data-v="-1" aria-label="Día anterior"${CP.enRango(fa)?'':' hidden'}>${CHEV(-1)}</button>
      <button class="paso paso-sig" data-act="dia" data-v="1" aria-label="Día siguiente"${CP.enRango(fs)?'':' hidden'}>${CHEV(1)}</button>
    </div>
    ${cals}
    <div class="previas"><button data-act="oraciones">Oraciones antes y después del oficio</button></div>
    <ul class="horas">${HORAS.map(([id,n])=>{
      const ok=true, ya=ahora.includes(id);
      if(id==='visperas') n=nombreVisperas();
      return `<li class="${[ok?'disp':'',ya?'ahora':''].join(' ').trim()}"><button ${ok?`data-act="abrir" data-v="${id}"`:'disabled'} ${ya?'aria-current="time"':''}><span class="n">${esc(n)}</span><span class="h">${ok?esc(id==='completas'&&r.dia.visperas?'tras las I Vísperas':''):'<span class="pronto">en preparación</span>'}</span><span class="chev">${ok?CHEV(1):''}</span></button></li>`; }).join('')}</ul>
    <div class="previas despues"><button data-act="angelus">${esc(window.BASE.angelus[ANGELUS(r)].titulo)}</button></div>
    <section class="otros" aria-labelledby="otros-t"><h2 id="otros-t">Otros oficios</h2>
      <ul class="horas">${[['difuntos','Oficio de difuntos'],['comunes','Comunes de los santos']].map(([a,n])=>`<li class="disp"><button data-act="${a}"><span class="n">${n}</span><span class="h"></span><span class="chev">${CHEV(1)}</span></button></li>`).join('')}</ul></section>
    <p class="nota-proto">Versión de prueba: todas las horas, con el calendario ADF. Los textos y el santoral están en revisión; puede haber errores.</p>
  </div>`;
}

/* ---------- Render ---------- */
// Idioma del texto: el latín (interlineal, recitado, himnos latinos, oraciones del oficio, salmos con traducción) lleva lang="la"
// y su traducción, lang="es", para que los lectores de pantalla usen la pronunciación que corresponde (26/11/2026)
function marcarLenguas(raiz){
  if(!raiz) return;
  raiz.querySelectorAll('.il,.rec,.himno.lat,.orof,.confiteor,.versos.inter').forEach(e=>e.setAttribute('lang','la'));
  raiz.querySelectorAll('[lang="la"] .tr,[lang="la"] .gl').forEach(e=>e.setAttribute('lang','es'));
}
function render(){
  aplicarTema();
  const enHora=S.vista==='hora';
  $('#atras').hidden=!enHora; $('#top').hidden=!enHora;   // en el inicio no hay barra: los tres puntos van junto a la fecha
  $('#brand').innerHTML= enHora? `${esc(S.hora==='angelus' ? window.BASE.angelus[ANGELUS(R())].titulo : (R().nombre||'Completas'))}<small>${esc(D.fechaTxt)}</small>` : '<span class="vh">Liturgia de las Horas</span>';
  $('#main').innerHTML= enHora? `<article class="hora" lang="es">${horaHTML()}</article>` : portadaHTML();
  if(!enHora){ vigilarTitulo(); armarCarrusel(); if(typeof autoFin==='function') autoFin(); }
  armarPartes();
  if(enHora){ if(!ajustarGlosas($('#main'))) reajustarGlosas(); deslizarElegidos($('#main')); if(document.fonts&&document.fonts.ready) document.fonts.ready.then(reajustarGlosas); marcarLenguas($('#main')); pintar($('#main')); }
}

/* ---------- Hojas ---------- */
// Al cerrar una hoja, el foco vuelve al control que la abrió (o al que lo reemplazó al redibujar), sin desplazar la página
let _abrio=null;
function quien(el){ if(!el||!el.dataset) return null; const ks=['act','k','v'].filter(k=>el.dataset[k]!=null); return ks.length?ks.map(k=>`[data-${k}="${CSS.escape(el.dataset[k])}"]`).join(''):null; }
function hoja(titulo, cuerpo){
  abrirPartes(false);
  const habia=!!$('#capa'); quitarCapa(); if(!habia){ empujar('capa'); const a=document.activeElement; _abrio=a&&a!==document.body?{el:a, sel:quien(a)}:null; }
  const c=document.createElement('div'); c.className='capa'; c.id='capa';
  c.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(titulo)}"><div class="asa" aria-hidden="true"></div><div class="sheet-h"><h2>${esc(titulo)}</h2><button class="iconbtn" data-act="cerrar" aria-label="Cerrar"><svg class="ico" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="sheet-b">${cuerpo}</div></div>`;
  c.addEventListener('click',e=>{ if(e.target===c) cerrar(); });
  document.body.appendChild(c);
  const f=c.querySelector('.sheet-b button'); if(f) f.focus({preventScroll:true});
  marcarLenguas(c); arrastrarHoja(c);
}
// Deslizar hacia abajo para cerrar (como en el iPhone), en todos los sistemas y tamaños: con el dedo se agarra por la
// manija o el título, o por el contenido si está arriba de todo; con el mouse o el lápiz, por la manija o el título.
// La hoja sigue al dedo; si baja más de un tercio (como mucho 160 px) o se suelta rápido hacia abajo, se cierra; si no,
// vuelve a su lugar (26/11/2026).
function arrastrarHoja(c){
  const h=c.querySelector('.sheet'), cuerpo=c.querySelector('.sheet-b'); if(!h) return;
  const quieto=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let y0=0, x0=0, dy=0, desde=null, arrastra=false, cancela=false, vel=0, yAnt=0, tAnt=0;
  const empieza=(t,x,y)=>{
    const enCab=t.closest('.asa,.sheet-h'), enCuerpo=cuerpo&&cuerpo.contains(t);
    // no en desplegables ni en las filas que se deslizan de costado
    desde = t.closest('select,input,textarea') ? null : enCab ? 'cab' : (enCuerpo && cuerpo.scrollTop<=0 ? 'cuerpo' : null);
    if(!desde) return false;
    y0=yAnt=y; x0=x; tAnt=performance.now(); dy=0; vel=0; arrastra=false; cancela=false; return true;
  };
  const mueve=(x,y,e)=>{
    if(!desde || cancela) return;
    const d=y-y0, now=performance.now();
    if(!arrastra){
      if(Math.abs(x-x0)>Math.abs(d) && Math.abs(x-x0)>6){ cancela=true; return; }        // gesto de costado: no es para cerrar
      if(d<-4 || (desde==='cuerpo' && cuerpo.scrollTop>0)){ cancela=true; return; }       // hacia arriba: es desplazar el contenido
      if(d<8) return;
      arrastra=true; h.style.transition='none';
    }
    if(e.cancelable) e.preventDefault();
    dy=Math.max(0,d); h.style.transform=`translateY(${dy}px)`;
    c.style.backgroundColor=`color-mix(in srgb, var(--velo) ${Math.round(100*Math.max(0,1-dy/h.offsetHeight))}%, transparent)`;
    if(now>tAnt){ vel=(y-yAnt)/(now-tAnt); yAnt=y; tAnt=now; }
  };
  const suelta=()=>{
    if(!arrastra){ desde=null; return false; }
    arrastra=false; desde=null;
    const cierra = dy > Math.min(160, h.offsetHeight/3) || (vel>.6 && dy>30);
    const dur=quieto()?0:200;
    h.style.transition=`transform ${dur}ms ${cierra?'ease-in':'ease-out'}`; c.style.transition=`background-color ${dur}ms`;
    if(cierra){ h.style.transform=`translateY(${window.innerHeight}px)`; c.style.backgroundColor='transparent'; setTimeout(cerrar, dur); }
    else { h.style.transform=''; c.style.backgroundColor=''; }
    return true;
  };
  // dedo
  h.addEventListener('touchstart', e=>{ if(e.touches.length!==1){ desde=null; return; } empieza(e.target, e.touches[0].clientX, e.touches[0].clientY); }, {passive:true});
  h.addEventListener('touchmove', e=>mueve(e.touches[0].clientX, e.touches[0].clientY, e), {passive:false});
  h.addEventListener('touchend', suelta); h.addEventListener('touchcancel', suelta);
  // mouse y lápiz: solo por la manija o el título; si se arrastró, el clic del final no cuenta (no toca la X)
  let id=null, hubo=false;
  h.addEventListener('pointerdown', e=>{
    hubo=false;
    if(e.pointerType==='touch' || e.button!==0 || !e.target.closest('.asa,.sheet-h')) return;
    if(empieza(e.target, e.clientX, e.clientY)){ id=e.pointerId; hubo=false; }
  });
  h.addEventListener('pointermove', e=>{ if(e.pointerId!==id) return; mueve(e.clientX, e.clientY, e); if(arrastra && !hubo){ hubo=true; try{ h.setPointerCapture(id); }catch(_){} } });
  const fin=e=>{ if(e.pointerId!==id) return; id=null; suelta(); };
  h.addEventListener('pointerup', fin); h.addEventListener('pointercancel', fin);
  h.addEventListener('click', e=>{ if(hubo){ hubo=false; e.stopPropagation(); e.preventDefault(); } }, true);
}
// volver: true al cerrar la hoja (no al reemplazarla por otra ni al ir a otra vista)
function quitarCapa(volver){
  const c=$('#capa'); if(c) c.remove();
  if(!c || !volver) return; const a=_abrio; _abrio=null; if(!a) return;
  const el=a.el&&a.el.isConnected ? a.el : (a.sel && document.querySelector(a.sel));
  if(el && el.focus) el.focus({preventScroll:true});
}
function cerrar(){ if(!$('#capa')) return; if(history.state&&history.state.capa){ history.back(); } else quitarCapa(true); }
function empujar(tipo){ try{ history.pushState({capa:tipo==='capa', hora:S.vista==='hora'||tipo==='hora'},'',location.href); }catch(e){} }
// Al abrir la app ya en una hora (la vista se recuerda, también cuando el sistema la cerró en segundo plano) no había entrada
// en el historial y el gesto de volver salía de la app. Se agrega con el primer toque o tecla, porque Chrome salta al volver
// las entradas agregadas sin un gesto del usuario (26/11/2026)
function asegurarHistorial(){
  removeEventListener('pointerdown',asegurarHistorial,true); removeEventListener('keydown',asegurarHistorial,true);
  if(S.vista==='hora' && !(history.state&&(history.state.hora||history.state.capa))){ try{ history.replaceState({raiz:true},'',location.href); history.pushState({hora:true},'',location.href); }catch(e){} }
}
addEventListener('pointerdown',asegurarHistorial,true); addEventListener('keydown',asegurarHistorial,true);
window.addEventListener('popstate',()=>{
  if($('#capa')){ quitarCapa(true); return; }
  if(S.vista==='hora'){ S.vista='hoy'; guardar(); render(); window.scrollTo(0,0); }
});
/* Íconos de Opciones (Juana, 12/12/2026): de trazo fino como los demás (svg.ico), para que la hoja no sea solo texto.
   Los neumas del pentagrama van rellenos (class «r»). */
const ICO=(d,c='',w=24)=>`<svg class="ico ico-op${c?' '+c:''}" viewBox="0 0 ${w} 24"${w!==24?` style="width:${(w/24*1.375).toFixed(3)}em"`:''} aria-hidden="true">${d}</svg>`;
const ICO_OP={
  claro:ICO('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  oscuro:ICO('<path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/>'),
  cantado:ICO('<path class="fino" d="M2 5h28M2 10h28M2 15h28M2 20h28"/><rect class="r" x="6" y="12.8" width="4.4" height="4.4" rx=".5"/><rect class="r" x="13.8" y="7.8" width="4.4" height="4.4" rx=".5"/><rect class="r" x="21.6" y="10.3" width="4.4" height="4.4" rx=".5"/>','',32),
  recitado:ICO('<path d="M4 6h24M4 11h24M4 16h24M4 21h14"/>','',32),
  listo:ICO('<circle cx="12" cy="12" r="9"/><path d="M8 12.4l2.7 2.7L16.2 9.6"/>','ok'),
  bajar:ICO('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>'),
  otra:ICO('<path d="M19.5 11a7.5 7.5 0 0 0-13.4-4.2L4.5 8.5M4.5 4.5v4h4M4.5 13a7.5 7.5 0 0 0 13.4 4.2l1.6-1.7M19.5 19.5v-4h-4"/>'),
  instalar:ICO('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>'),
  toque:ICO('<circle cx="12" cy="12" r="2.6"/><path d="M7.6 7.6a6.2 6.2 0 0 0 0 8.8M16.4 7.6a6.2 6.2 0 0 1 0 8.8"/>'),
  auto:ICO('<path d="M5 5h10M5 9.5h10M5 14h6M18.5 7v11M15.5 15l3 3 3-3"/>'),
  pantalla:ICO('<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>'),
};
// seg: [valor, texto, ícono opcional]; sw: con ícono adelante, opcional
const seg=(act,vals,cur)=>`<div class="seg" role="group">${vals.map(([v,n,i])=>`<button data-act="${act}" data-v="${v}" aria-pressed="${cur===v}"${i?' class="con-ico"':''}>${i?ICO_OP[i]:''}${n}</button>`).join('')}</div>`;
const sw=(act,on,t,d,i)=>`<div class="fila${i?' con-ico':''}">${i?ICO_OP[i]:''}<span><span class="tt">${t}</span>${d?`<span class="dd">${d}</span>`:''}</span><button class="sw" role="switch" data-act="${act}" aria-checked="${on}" aria-label="${t}"></button></div>`;
function hojaOpciones(){
  hoja('Opciones',`
    <div class="grupo"><h3>Tamaño</h3><div class="tam"><button data-act="menos" aria-label="Achicar" ${S.zoom<=.8?'disabled':''}>A−</button><span>${Math.round(S.zoom*100)} %</span><button data-act="mas" aria-label="Agrandar" ${S.zoom>=2?'disabled':''}>A+</button></div></div>
    <div class="grupo"><h3>Aspecto</h3>${seg('theme',[['light','Claro','claro'],['dark','Oscuro','oscuro']],S.theme)}</div>
    <div class="grupo"><h3>Lengua</h3>${seg('idioma',[['adf','Español y latín'],['es','Solo español'],['la','Solo latín']],SOLO_ES()?'es':SOLO_LA()?'la':'adf')}
      <p class="hint">${SOLO_LA()?'En prueba. La hora latina de la Liturgia Horarum (Universalis y breviarium.info, calendario general). Por ahora, del 29 de noviembre de 2026 al 30 de noviembre de 2027.':SOLO_ES()?'Todo el oficio en español, también la invocación, el Benedictus y el Magníficat, el Padre nuestro, la conclusión y la antífona de la Virgen.':'Como en ADF: el oficio en español, con la invocación, el cántico evangélico, el Padre nuestro, la conclusión y la antífona de la Virgen en latín.'}</p></div>
    <div class="grupo"><h3>Canto</h3>
      ${seg('cantado',[['si','Cantado','cantado'],['no','Recitado','recitado']],CANTA()?'si':'no')}
      ${SOLO_ES()?'':sw('trad',S.trad,'Traducción del latín','Interlineal en el texto y glosa bajo los neumas')}
      ${opcionNota()}</div>
    <div class="grupo"><h3>Desplazamiento automático</h3>
      ${sw('autotoque',S.autoToque!==false,'Doble toque','Dos toques en el texto de la hora lo empiezan y lo pausan','toque')}
      ${S.vista==='hora' && !AU.on ? `<p class="autoempieza"><button class="btn con-ico" data-act="autoempezar">${ICO_OP.auto}Empezar ahora</button></p>` : ''}</div>
    ${grupoApp()}`);
}
/* Grupo «App» de Opciones (Juana, 11/12/2026): instalar, guardar todo para usar sin conexión y pantalla completa.
   La app y las horas ya se guardan al abrirla (sw.js, de armar.py); el botón «Guardar para usar sin conexión» guarda
   además las imágenes del inicio y, con «Solo latín», los meses en latín. Se baja a través del service worker, que lo
   guarda en su caché. Pantalla completa: la app instalada abre así (manifest, «fullscreen»); en el navegador, con el
   interruptor, donde se puede (no en el iPhone: Safari no deja esconder la barra de estado). */
const conSW=()=>!!(window.ILU_DIR && 'serviceWorker' in navigator && 'caches' in window && (location.protocol==='https:'||location.hostname==='localhost'));
const esIOS=()=>/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
const instalada=()=>{ try{ return matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone===true; }catch(e){ return false; } };
let _bajando=null;
const textoBajar=()=>_bajando ? `Guardando… ${_bajando.hechos} de ${_bajando.total}` : S.sinConexion ? 'Volver a guardar' : 'Guardar para usar sin conexión';
function grupoApp(){
  if(!conSW()) return '';
  const fecha=S.sinConexion ? CP.deIso(S.sinConexion).toLocaleDateString('es-AR') : '';
  // el interruptor, donde se puede y la app no abrió ya en pantalla completa (también en la app instalada en Android que
  // todavía abre con la barra: el manifest nuevo tarda en llegarle)
  const pc=document.fullscreenEnabled && (!!document.fullscreenElement || !matchMedia('(display-mode: fullscreen)').matches);
  return `<div class="grupo"><h3>App</h3>
    ${_instalar?`<p class="hint">Cervus queda como una app más, con su ícono, y abre sin conexión.</p><p><button class="btn con-ico" data-act="instalar">${ICO_OP.instalar}Instalar Cervus</button></p>`
      : !instalada() && esIOS() ? `<p class="hint">Para tenerla como una app más, con su ícono y en pantalla completa: en Safari, Compartir → «Agregar a inicio».</p>` : ''}
    <p class="hint${S.sinConexion?' estado':''}">${S.sinConexion ? `${ICO_OP.listo}<span>Todo guardado para usar sin conexión (${fecha}).</span>` : 'Las horas ya quedan guardadas al abrir Cervus. Esto guarda también las imágenes del inicio (unos 10 MB)'+(SOLO_LA()?' y los meses en latín (unos 14 MB)':'')+'.'}</p>
    <p><button class="btn con-ico" data-act="sinconexion" ${_bajando?'disabled':''}>${S.sinConexion?ICO_OP.otra:ICO_OP.bajar}<span class="txt">${textoBajar()}</span></button></p>
    ${pc ? sw('pantalla', !!document.fullscreenElement, 'Pantalla completa', 'Esconde la barra con la hora y la batería', 'pantalla') : ''}</div>`;
}
async function guardarSinConexion(){
  if(_bajando) return;
  const H=window.HORAS_URL||{}, urls=[...new Set([
    ...Object.entries(H).filter(([k])=>!k.startsWith('latin-') || SOLO_LA()).map(([,v])=>v),
    ...((window.ILUS&&window.ILUS.img)||[]).map(n=>window.ILU_DIR+n+'.webp')])];
  _bajando={hechos:0, total:urls.length, fallas:0};
  const pinta=()=>{ const b=$('[data-act="sinconexion"]'); if(b){ const t=b.querySelector('.txt')||b; t.textContent=textoBajar(); b.disabled=!!_bajando; } };
  pinta();
  try{ await navigator.serviceWorker.ready; }catch(e){}
  // sin service worker que controle la página (la primera vez), se guarda directo en la caché de las imágenes
  const directo=!navigator.serviceWorker.controller, ilu=directo ? await caches.open('cervus-ilu') : null;
  let i=0;
  const uno=async()=>{ while(i<urls.length){ const u=urls[i++];
    try{ if(directo){ if(u.includes('/ilu/')||u.startsWith(window.ILU_DIR)) await ilu.add(u); else { const r=await fetch(u); if(!r.ok) throw 0; } }
         else { const r=await fetch(u); if(!r.ok) throw 0; } }
    catch(e){ _bajando.fallas++; }
    _bajando.hechos++; pinta(); } };
  await Promise.all([1,2,3,4,5,6].map(uno));
  const fallas=_bajando.fallas; _bajando=null;
  if(fallas) toast(`No se pudo guardar todo (faltaron ${fallas}). Probá de nuevo con conexión.`, 6000);
  else { S.sinConexion=CP.iso(new Date()); guardar(); }
  if($('#capa') && $('[data-act="sinconexion"]')) hojaOpciones(); else pinta();
}
let _toast, _toastFin;
// Aviso breve: aparece y se desvanece (clases «entra» y «sale» de app.css)
// Avisos: solo lo que no se ve en pantalla (cargando, errores, fecha fuera del calendario). Los cambios de opciones no avisan:
// el botón elegido ya lo muestra (guías de Apple, 26/11/2026). Los errores quedan más tiempo.
function toast(m, ms=2200){
  clearTimeout(_toast); clearTimeout(_toastFin); let t=$('#toast');
  if(!t){ t=document.createElement('div'); t.id='toast'; t.className='toast'; t.setAttribute('role','status'); t.setAttribute('aria-live','polite'); document.body.appendChild(t); }
  t.innerHTML=`<span>${esc(m)}</span>`;
  if(t.hidden){ t.classList.add('entra'); t.hidden=false; void t.offsetWidth; }
  t.classList.remove('entra','sale');
  _toast=setTimeout(()=>{ t.classList.add('sale'); _toastFin=setTimeout(()=>{ t.hidden=true; t.classList.remove('sale'); },500); },ms);
}

/* ---------- Acciones ---------- */
// ancla: el botón tocado en la hora (himnos, comunes, opciones): queda en el mismo lugar de la pantalla. Sin esto, al cambiar
// el contenido de abajo el navegador «ancla» el desplazamiento en el texto viejo y salta al final del himno (26/11/2026)
function refrescarHoja(f, ancla){
  const y=$('#main')?window.scrollY:0; let sel=null, top=0, lect=null;
  if(ancla && ancla.closest && ancla.closest('#main')){ sel=['act','k','v'].filter(k=>ancla.dataset[k]!=null).map(k=>`[data-${k}="${CSS.escape(ancla.dataset[k])}"]`).join(''); top=ancla.getBoundingClientRect().top; }
  else if(S.vista==='hora' && $('#main') && y>0) lect=marcaLectura();   // desde las Opciones: queda a la vista lo que se estaba leyendo
  render(); window.scrollTo(0,y);
  const fijar = sel && $('#main '+sel) ? ()=>{ const n=$('#main '+sel); if(n){ const d=n.getBoundingClientRect().top-top; if(Math.abs(d)>1) window.scrollBy(0,d); } }
    : lect ? ()=>volverALectura(lect) : null;
  if(fijar){
    fijar();
    // las partituras y las glosas se dibujan después y cambian las alturas: se vuelve a fijar hasta que la persona toque
    if(window.ResizeObserver){ const ro=new ResizeObserver(fijar), fin=()=>{ ro.disconnect(); removeEventListener('touchstart',fin); removeEventListener('wheel',fin); removeEventListener('keydown',fin); };
      ro.observe($('#main')); addEventListener('touchstart',fin,{passive:true}); addEventListener('wheel',fin,{passive:true}); addEventListener('keydown',fin); setTimeout(fin,2500); }
  }
  partesActual();
  if(f) f();
}
/* ---------- Índice de las partes de la hora (Juana, 1/12/2026) ----------
   Una pestaña discreta pegada al borde derecho, con una rayita por cada parte (la actual, en rojo). Al tocarla se abre la
   lista de las partes; al tocar una, se va ahí. Se cierra al tocar afuera, al desplazar o con Esc. No tapa el texto:
   la pestaña ocupa el margen y la lista flota sobre él hasta que se elige o se cierra. */
const _partes={abierto:false, cerro:0, desde:0, raf:0};
function partesSecs(){ return [...document.querySelectorAll('#main article.hora > h2.sec[id]')]; }
function nombreParte(h){ return [...h.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim(); }
function armarPartes(){
  const nav=$('#partes'); if(!nav) return;
  const ss=S.vista==='hora' ? partesSecs() : [];
  _partes.abierto=false; nav.classList.remove('abierta');
  if(ss.length<3){ nav.hidden=true; nav.innerHTML=''; return; }
  nav.hidden=false;
  nav.innerHTML=`<button class="partes-b" data-act="partes" aria-expanded="false" aria-controls="partes-l" aria-label="Partes de la hora"><span class="rail" aria-hidden="true">${ss.map(()=>'<i></i>').join('')}</span></button>`
    +`<div class="partes-l" id="partes-l" hidden><ul>${ss.map(h=>`<li><button data-act="irparte" data-v="${esc(h.id)}">${esc(nombreParte(h))}</button></li>`).join('')}</ul></div>`;
  partesActual();
}
// La parte que se está leyendo: la última cuyo título ya pasó la línea de lectura (o la primera, arriba de todo)
function partesActual(){
  const nav=$('#partes'); if(!nav || nav.hidden) return;
  const ss=partesSecs(), L=lineaLectura()+window.innerHeight*.15;
  let k=0; ss.forEach((h,i)=>{ if(h.getBoundingClientRect().top<=L) k=i; });
  if((window.innerHeight+window.scrollY)>=document.documentElement.scrollHeight-2) k=ss.length-1;   // al final de todo, la última
  nav.querySelectorAll('.rail i').forEach((x,i)=>x.classList.toggle('on',i===k));
  nav.querySelectorAll('.partes-l button').forEach((b,i)=>{ if(i===k) b.setAttribute('aria-current','true'); else b.removeAttribute('aria-current'); });
  const b=nav.querySelector('.partes-b'); if(b && ss[k]) b.setAttribute('aria-label','Partes de la hora: '+nombreParte(ss[k]));
}
function abrirPartes(si){
  const nav=$('#partes'); if(!nav || nav.hidden) return;
  if(!si && !_partes.abierto) return;
  _partes.abierto=si; nav.classList.toggle('abierta',si);
  const l=nav.querySelector('.partes-l'), b=nav.querySelector('.partes-b'); if(!l||!b) return;
  l.hidden=!si; b.setAttribute('aria-expanded',si);
  if(si){ _partes.desde=Date.now(); const c=l.querySelector('[aria-current]')||l.querySelector('button'); if(c){ c.scrollIntoView({block:'nearest'}); c.focus({preventScroll:true}); } }
  else _partes.cerro=Date.now();
}
function irAParte(id){
  const h=document.getElementById(id); abrirPartes(false); if(!h) return;
  const t=$('#top'), r=h.getBoundingClientRect(), sube=r.top<0;
  // al subir vuelve la barra de arriba: el título queda debajo de ella; al bajar, la barra se esconde
  const off=(sube && t && !t.hidden ? t.getBoundingClientRect().height : 0)+12;
  const quieto=window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({top:Math.max(0, window.scrollY+r.top-off), behavior:quieto?'auto':'smooth'});
  h.setAttribute('tabindex','-1'); h.focus({preventScroll:true});   // VoiceOver sigue desde ahí
}
document.addEventListener('pointerdown',e=>{ if(_partes.abierto && !e.target.closest('#partes')) abrirPartes(false); },true);
document.addEventListener('keydown',e=>{ if(e.key==='Escape' && _partes.abierto){ abrirPartes(false); const b=$('#partes .partes-b'); if(b) b.focus(); } });

/* Lo que se está leyendo, para que no se corra al cambiar una opción (traducción, Cantado | Recitado, tamaño de letra…;
   Juana, 1/12/2026). La línea de lectura es el borde de arriba del texto visible (debajo de la barra, si se ve). Se guarda
   la sección y, dentro de ella, el bloque y la parte del bloque que están en esa línea; si al redibujar la sección tiene
   otros bloques (por ejemplo, partitura en lugar de texto), la proporción dentro de la sección. */
function lineaLectura(){ const t=$('#top'); return (t && !t.hidden && !t.classList.contains('oculta') ? Math.max(0,t.getBoundingClientRect().bottom) : 0)+24; }
function bloquesHora(){ return [...document.querySelectorAll('#main article.hora > *')]; }
function marcaLectura(){
  const L=lineaLectura(), bs=bloquesHora(); if(!bs.length) return null;
  let i=bs.findIndex(b=>b.getBoundingClientRect().bottom>L); if(i<0) i=bs.length-1;
  let s=i; while(s>0 && !(bs[s].matches('h2.sec[id]'))) s--;
  let e=i+1; while(e<bs.length && !bs[e].matches('h2.sec[id]')) e++;
  const r=bs[i].getBoundingClientRect(), r0=bs[s].getBoundingClientRect(), r1=(bs[e-1]||bs[i]).getBoundingClientRect();
  return {L, sec:bs[s].id||null, si:s, off:i-s, n:e-s, frac:r.height?(L-r.top)/r.height:0, fsec:(r1.bottom-r0.top)?(L-r0.top)/(r1.bottom-r0.top):0};
}
function volverALectura(m){
  const bs=bloquesHora(); if(!bs.length) return;
  let s=m.sec ? bs.findIndex(b=>b.id===m.sec) : -1; if(s<0) s=Math.min(m.si, bs.length-1);
  let e=s+1; while(e<bs.length && !bs[e].matches('h2.sec[id]')) e++;
  const L=m.L; let objetivo;   // la misma línea que al marcar (la barra puede haberse escondido al desplazar)
  if(e-s===m.n){ const r=bs[s+m.off].getBoundingClientRect(); objetivo=r.top+m.frac*r.height; }
  else { const r0=bs[s].getBoundingClientRect(), r1=bs[e-1].getBoundingClientRect(); objetivo=r0.top+m.fsec*(r1.bottom-r0.top); }
  const d=objetivo-L; if(Math.abs(d)>1) window.scrollBy(0,d);
}
// Desplegable del modo (salmos y cántico evangélico de Laudes y Vísperas): vale para esta hora de este día
document.addEventListener('change',e=>{
  const sel=e.target.closest('select[data-chg="tono"]'); if(!sel) return;
  const k=sel.dataset.k, v=sel.value; S.tonos=S.tonos||{};
  if(v===sel.dataset.def) delete S.tonos[k]; else S.tonos[k]=v;
  // se guardan solo los de los últimos días
  const lim=CP.masDias(fechaHoy(),-7); for(const c of Object.keys(S.tonos)) if(c.slice(0,10)<lim) delete S.tonos[c];
  guardar(); refrescarHoja();
});
/* Deslizar el dedo en el calendario: al mes anterior o siguiente (como las flechas). Hacia la izquierda, el siguiente.
   Solo gestos claramente horizontales: el desplazamiento vertical sigue igual. La tarjeta del inicio es un carrusel (abajo). */
function moverDia(n){
  const f=CP.masDias(S.fecha,n);
  if(!CP.enRango(f)){ toast('Fuera del calendario cargado', 6000); return false; }
  S.fecha=f; cargarDia(); render(); return true;
}
function moverMes(n){
  const b=$(`#capa [data-act="calmes"][data-v="${n}"]`); if(b && b.disabled) return false;
  const [y,m]=_calMes.slice(0,7).split('-').map(Number), d=new Date(y,m-1+n,1);
  _calMes=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`; hojaCalendario(); return true;
}
function entrar(el, n){
  if(!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.classList.remove('entra-sig','entra-ant'); void el.offsetWidth; el.classList.add(n>0?'entra-sig':'entra-ant');
}
let _toque=null, _deslizo=0;
document.addEventListener('touchstart',e=>{
  _toque=null;
  if(e.touches.length!==1) return;
  const z=e.target.closest('#capa .calmes'); if(!z) return;
  const t=e.touches[0]; _toque={x:t.clientX, y:t.clientY, t:Date.now()};
},{passive:true});
document.addEventListener('touchend',e=>{
  const q=_toque; _toque=null; if(!q) return;
  const t=e.changedTouches[0], dx=t.clientX-q.x, dy=t.clientY-q.y;
  if(Math.abs(dx)<50 || Math.abs(dx)<1.5*Math.abs(dy) || Date.now()-q.t>800) return;
  const n=dx<0?1:-1; _deslizo=Date.now();
  if(moverMes(n)) entrar($('#capa .calmes-g'), n);
},{passive:true});
document.addEventListener('touchcancel',()=>{ _toque=null; },{passive:true});
/* Carrusel de la tarjeta del inicio (4/12/2026). A los costados asoman las tarjetas de ayer y de mañana; la pista sigue
   al dedo y, si se lleva más de un cuarto o se suelta rápido, termina de pasar al día de al lado (como las páginas del
   iPhone); si no, vuelve. En los bordes del calendario cargado, resiste. Las flechas y ← → hacen el mismo paso. */
const sinMovimiento=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
let _pasando=false;
function pistaDx(p, dx, ms, curva){
  p.style.transition = ms ? `transform ${ms}ms ${curva||'cubic-bezier(.25,.8,.25,1)'}` : 'none';
  p.style.setProperty('--dx', dx+'px');
}
function pasarDia(n, desde){
  if(_pasando) return;
  const a=document.activeElement, foco=a&&a.classList&&a.classList.contains('paso');
  const mover=()=>{ moverDia(n); if(foco){ const b=$(`.carrusel .paso[data-v="${n}"]`)||$('.carrusel .paso:not([hidden])'); if(b&&!b.hidden) b.focus({preventScroll:true}); } };
  const p=$('.carrusel .pista'), f=CP.masDias(S.fecha,n);
  if(!p || !CP.enRango(f) || sinMovimiento()){ mover(); return; }
  const act=p.querySelector('.actual'), paso=act.getBoundingClientRect().width+parseFloat(getComputedStyle(p).columnGap||8);
  const resto=Math.abs(-n*paso-(desde||0)), ms=Math.round(Math.max(160, Math.min(320, resto*0.9)));
  _pasando=true;
  let listo=false; const fin=()=>{ if(listo) return; listo=true; _pasando=false; mover(); };
  p.addEventListener('transitionend', fin, {once:true}); setTimeout(fin, ms+80);
  requestAnimationFrame(()=>pistaDx(p, -n*paso, ms));
}
function armarCarrusel(){
  const c=$('.carrusel'), p=c&&c.querySelector('.pista'); if(!p) return;
  let x0=0, y0=0, dx=0, modo=null, vel=0, xAnt=0, tAnt=0, ancho=0;
  const hay=n=>CP.enRango(CP.masDias(S.fecha,n));
  c.addEventListener('touchstart', e=>{
    if(e.touches.length!==1 || _pasando){ modo=null; return; }
    const t=e.touches[0]; x0=xAnt=t.clientX; y0=t.clientY; tAnt=performance.now(); dx=0; vel=0; modo='?';
    ancho=p.querySelector('.actual').getBoundingClientRect().width;
  }, {passive:true});
  c.addEventListener('touchmove', e=>{
    if(!modo || modo==='v') return;
    const t=e.touches[0], d=t.clientX-x0, dv=t.clientY-y0;
    if(modo==='?'){
      if(Math.abs(d)<8 && Math.abs(dv)<8) return;
      modo = Math.abs(d)>Math.abs(dv) ? 'h' : 'v'; if(modo==='v') return;
    }
    if(e.cancelable) e.preventDefault();
    const n=d<0?1:-1;
    dx = hay(n) ? d : d/3;                     // en el borde del calendario, resiste
    const now=performance.now(); if(now>tAnt){ vel=(t.clientX-xAnt)/(now-tAnt); xAnt=t.clientX; tAnt=now; }
    c.classList.add('arrastra'); pistaDx(p, dx, 0);
  }, {passive:false});
  const suelta=()=>{
    if(modo!=='h'){ modo=null; return; }
    modo=null; _deslizo=Date.now(); c.classList.remove('arrastra');
    const n=dx<0?1:-1, va = hay(n) && (Math.abs(dx)>ancho/4 || (Math.abs(vel)>.45 && Math.sign(vel)===Math.sign(dx) && Math.abs(dx)>20));
    if(va) pasarDia(n, dx); else pistaDx(p, 0, 260);
  };
  c.addEventListener('touchend', suelta); c.addEventListener('touchcancel', suelta);
}
// ← → en la computadora: pasan de día en el inicio (si no hay una hoja abierta ni se está escribiendo)
document.addEventListener('keydown', e=>{
  if(S.vista==='hora' || $('#capa') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if(e.target.closest && e.target.closest('input,select,textarea')) return;
  if(e.key==='ArrowLeft' || e.key==='ArrowRight'){ e.preventDefault(); pasarDia(e.key==='ArrowRight'?1:-1); }
});
// el toque con que termina un deslizamiento no abre lo que había debajo (un día del calendario, la síntesis biográfica)
document.addEventListener('click',e=>{ if(Date.now()-_deslizo<400){ e.preventDefault(); e.stopPropagation(); } },true);

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]'); if(!b) return;
  const a=b.dataset.act, v=b.dataset.v;
  const abierta=$('#capa .sheet-h h2'); const enHoja=abierta?abierta.textContent:null;
  const reabrir=()=>{ if(enHoja==='Opciones') hojaOpciones(); };
  const cambio=()=>{ guardar(); refrescarHoja(reabrir, b); };
  const nV=k=>(R().versiones[k]||{}).n||k;
  const onOff=x=>x?'activado':'desactivado';
  switch(a){
    case 'cerrar': cerrar(); break;
    case 'partes': abrirPartes(!_partes.abierto); break;
    case 'irparte': irAParte(v); break;
    case 'difuntos': hoja('Oficio de difuntos', `<p class="rub">Con todos los textos del Oficio de difuntos, en lugar de los del día.</p><ul class="horas">${[['oficio','Oficio de lectura'],['laudes','Laudes'],['tercia','Tercia'],['sexta','Sexta'],['nona','Nona'],['visperas','Vísperas']].map(([id,n])=>`<li class="disp"><button data-act="abrirdif" data-v="${id}"><span class="n">${n}</span><span class="h"></span><span class="chev">${CHEV(1)}</span></button></li>`).join('')}</ul>`); break;
    case 'invtog': if(S.hora==='laudes') S.invLaudes=(S.invLaudes===false); else S.invOficio=!S.invOficio;
      { const sigue=()=>{ cargarDia(); guardar(); render(); };
        if(S.hora==='oficio' && S.invOficio && !cargada('laudes')) cargarHora('laudes').then(sigue, ()=>toast('No se pudo cargar el invitatorio.', 6000)); else sigue(); } break;
    case 'comunes': hojaComunes(); break;
    case 'otras': hojaOtras(v); break;
    case 'eligeop': {
      if(CP._.modo.comun) S.comunElige={...(S.comunElige||{}), [b.dataset.k]:+v};
      else { const c=claveElige(); S._elige={...(S._elige||{}), [c]:{...((S._elige||{})[c]||{}), [b.dataset.k]:+v}}; }
      cerrar(); cargarDia(); refrescarHoja(); break; }
    case 'abrircom': case 'abrirdif': case 'abrir': {
      S.difuntos=a==='abrirdif'; S.comunOn=a==='abrircom'; S.comunPrim=v==='visperas1'; S.comunElige={};
      if(a!=='abrir') quitarCapa();
      const hv=v==='visperas1' ? 'visperas' : v;
      const abrir=()=>{ S._marDia={}; S.hora=hv||'completas'; cargarDia(); S.vista='hora'; empujar('hora'); guardar(); render(); window.scrollTo(0,0); };
      const faltan=[hv, ...(hv==='oficio'&&(S.unirLaudes||S.invOficio)?['laudes']:[])].filter(h=>MAYORES[h]&&!cargada(h));   // Oficio unido a Laudes (o con invitatorio): también Laudes
      if(faltan.length){ toast('Cargando…'); Promise.all(faltan.map(cargarHora)).then(abrir, ()=>toast('No se pudo cargar la hora. Revisá la conexión.', 6000)); } else abrir();
      break; }
    case 'atras': if(history.state&&history.state.hora){ history.back(); } else { S.vista='hoy'; guardar(); render(); window.scrollTo(0,0); } break;
    case 'opciones': hojaOpciones(); break;
    case 'calendario': _calMes=S.fecha; hojaCalendario(); break;
    case 'calmes': if(moverMes(+v)){ const f=$(`#capa [data-act="calmes"][data-v="${v}"]`); if(f && !f.disabled) f.focus({preventScroll:true}); } break;
    case 'calhoy': _calMes=fechaHoy(); hojaCalendario(); break;
    case 'irdia': if(CP.enRango(v)){ S.fecha=v; cargarDia(); cerrar(); render(); } break;
    case 'dia': pasarDia(+v); break;
    case 'hoy': S.fecha=fechaHoy(); cargarDia(); render(); break;
    case 'cal': { const c=fichasCal().find(x=>x.id===v); if(!c) break;
      const d=SEL().dia;
      // lugar: se recuerda; al volver a prenderlo, vuelve el lugar de antes si es de ese país (BUE, al prender ARG)
      if(c.tipo==='lugar'){ if(c.on){ S.calAntes=S.cal; S.cal=''; } else S.cal=(S.calAntes && linaje(S.calAntes).includes(c.sg)) ? S.calAntes : c.sg; delete d[S.fecha]; }
      else if(c.on) delete d[S.fecha]; else d[S.fecha]=c.n;                      // feria o Santa María: solo ese día
      cargarDia(); cambio(); break; }
    case 'bio': { const f=CP.diaCal(S.fecha, SEL()); hoja(f.n, f.bio.split(/\n+/).map(p=>`<p class="nota-dia">${esc(p)}</p>`).join('')); break; }
    case 'nota': { const f=CP.diaCal(S.fecha, SEL()), fc=fichasCal();
      // notas del Calendario litúrgico ADF, una por renglón: «SIGLA<tab>texto»
      const ns=String(f.nota||'').split('\n').filter(Boolean).map(l=>{ const i=l.indexOf('\t'); return i<0?['',l]:[l.slice(0,i),l.slice(i+1)]; });
      const sg=[...new Set(fc.filter(c=>c.sg).map(c=>c.sg).concat(ns.map(n=>n[0])).filter(x=>x&&CP.calendarios[x]))];
      hoja(f.n, ns.map(([x,t])=>`<p class="nota-dia">${x?`<span class="sig">${esc(x)}</span>`:''}${esc(t)}</p>`).join('')
        +`<dl class="siglas">${sg.map(x=>`<div><dt>${esc(x)}</dt><dd>${esc(CP.calendarios[x]||'')}</dd></div>`).join('')}</dl>`); break; }
    case 'trad': S.trad=!S.trad; guardar(); refrescarHoja(reabrir); break;   // el cambio se ve al instante: sin aviso
    case 'salmos': if(S.salmos===v) break; S.salmos=v; cambio(); break;
    case 'examenF': S.examenF=v; cambio(); break;
    case 'himno': if(b.dataset.e){ S._marDia['h:'+b.dataset.k]=v;
        // el latín y el gregoriano se recuerdan también desde un día con la elección efímera; otro himno lo olvida
        if(/^(lat|greg)/.test(v)) S.himno[b.dataset.k]=v; else if(/^(lat|greg)/.test(S.himno[b.dataset.k]||'')) delete S.himno[b.dataset.k];
        guardar(); refrescarHoja(null, b); } else { S.himno[b.dataset.k]=v; cambio(); } break;
    case 'mariana': if(b.dataset.e){ S._marDia[b.dataset.k]=v; refrescarHoja(null, b); } else { S.mariana[b.dataset.k]=v; cambio(); } break;
    case 'concl': if(S.concl===v) break; S.concl=v; cambio(); break;
    case 'invit': if(INV()===v) break; S.invit=v; cambio(); break;
    case 'prep': S._prep=!S._prep; refrescarHoja(null, b); break;
    case 'angelus': S.hora='angelus'; S.vista='hora'; empujar('hora'); guardar(); render(); window.scrollTo(0,0); break;
    case 'angcanto': S.angDia={f:S.fecha, c:v==='si'}; cambio(); break;
    case 'angsol': S.angSol={f:S.fecha, v}; cambio(); break;
    case 'oraciones': { const O=window.BASE.oraciones; hoja(O.titulo, `<div class="orof-b">${['preparatoria','conclusiva'].map(k=>`<h3>${esc(O[k].titulo)}</h3>${oracionOficioHTML(k)}`).join('')}</div>`); break; }
    case 'unirl': { const sigue=()=>{ S.unirLaudes=!S.unirLaudes; cargarDia(); cambio(); };
      if(!S.unirLaudes && !window.LAUDES){ toast('Cargando…'); cargarHora('laudes').then(sigue, ()=>toast('No se pudo cargar Laudes. Revisá la conexión.', 6000)); } else sigue(); break; }
    case 'comundia': { if(S.comunDia && S.comunDia.f===b.dataset.k && S.comunDia.id===v) break;
      if(!S.comunDia && v==='virgenes') break;
      S.comunDia={f:b.dataset.k, id:v}; if(S._elige) delete S._elige[claveElige()];   // las «Otras opciones» elegidas eran del otro común
      cargarDia(); cambio(); break; }
    case 'salop': { const c=v==='comp'; if(!!S.compl===c) break; S.compl=c; cargarDia(); cambio(); break; }
    case 'unir': S.unirCompletas=!S.unirCompletas; cargarDia(); cambio(); break;
    case 'conm': S.conm = (S.conm && S.conm.f===S.fecha && S.conm.n===v) ? null : {f:S.fecha, n:v}; cargarDia(); cambio(); break;
    case 'cantado': { const c=v==='si'; if(CANTA()===c) break; S.cantado=c; cambio(); break; }
    case 'examen': S.examen=!S.examen; guardar(); refrescarHoja(); break;
    case 'precesmas': S.precesTodas=!S.precesTodas; guardar(); refrescarHoja(null, b); break;   // se recuerda, como el examen
    case 'precesnota': hoja('Preces', `<p class="nota-dia">ADF acostumbra rezar solo 4 preces.</p>`
      +(v==='d'?`<p class="nota-dia">En Vísperas se reza siempre la última, que es por los difuntos.</p>`:'')); break;
    case 'menos': case 'mas': { const z=Math.min(2,Math.max(.8,Math.round((S.zoom+(a==='mas'?.1:-.1))*10)/10)); if(z===S.zoom) break; S.zoom=z; cambio(); break; }
    case 'instalar': if(_instalar){ const p=_instalar; _instalar=null; cerrar(); p.prompt(); } break;
    case 'sinconexion': guardarSinConexion(); break;
    case 'autotoque': { S.autoToque=S.autoToque===false; guardar(); const sb=$('#capa .sheet-b'), st=sb?sb.scrollTop:0; hojaOpciones(); const nb=$('#capa .sheet-b'); if(nb) nb.scrollTop=st; break; }
    case 'autoempezar': cerrar(); autoEmpezar(); break;
    case 'autopausa': autoPausa(!AU.pausa); break;
    case 'autofin': autoFin(); break;
    case 'pantalla': S.pantalla=!document.fullscreenElement; guardar();
      (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({navigationUI:'hide'}))
      .catch(()=>toast('Este navegador no deja usar la pantalla completa.', 4000)).finally(()=>setTimeout(()=>{ if($('#capa')) hojaOpciones(); },150)); break;
    case 'idioma': if((S.idioma||'adf')===v) break; S.idioma=v; cargarDia(); cambio(); break;   // «Solo latín»: si falta el mes, cargarDia lo baja y vuelve a dibujar
    case 'theme': if(S.theme===v) break; S.theme=v; guardar(); aplicarTema(); reabrir(); break;   // sin aviso
  }
});
document.addEventListener('keydown',e=>{ if(e.key==='Escape') cerrar(); });
// Barras que se esconden al bajar y vuelven al subir
window.addEventListener('scroll',()=>{ if(_partes.abierto && Date.now()-_partes.desde>300) abrirPartes(false); if(!_partes.raf) _partes.raf=requestAnimationFrame(()=>{ _partes.raf=0; partesActual(); }); },{passive:true});
let yAnt=0; window.addEventListener('scroll',()=>{ const y=window.scrollY; const bajar=y>yAnt && y>120; if(S.vista==='hora'){ $('#top').classList.toggle('oculta',bajar); } yAnt=y; },{passive:true});
// Tocar el texto no muestra ni oculta la barra: solo desliza (Juana, 11/12/2026)
// Tocar dos o tres veces seguidas no selecciona palabras ni párrafos; mantener apretado tampoco (user-select en app.css), ni
// abre el menú del sistema en las pantallas táctiles (Juana, 11/12/2026)
document.addEventListener('contextmenu',e=>{ if(matchMedia('(pointer: coarse)').matches && !e.target.closest('input,textarea')) e.preventDefault(); });
$('#main').addEventListener('mousedown',e=>{ if(e.detail>1 && S.vista==='hora') e.preventDefault(); });
document.addEventListener('scroll',e=>{ const f=e.target; if(f.classList&&f.classList.contains('desliza')) f.classList.toggle('mas', f.scrollLeft+f.clientWidth<f.scrollWidth-2); },true);
let _rz; window.addEventListener('resize',()=>{ clearTimeout(_rz); _rz=setTimeout(()=>{ if(S.vista==='hora'){ ajustarGlosas($('#main')); pintar($('#main')); } },250); });

// Pantalla completa elegida (S.pantalla): el navegador la suelta al cerrar o recargar y solo deja volver a pedirla con un
// toque, así que se pide otra vez en el primer toque (Juana, 11/12/2026)
document.addEventListener('pointerup',()=>{ if(S.pantalla && document.fullscreenEnabled && !document.fullscreenElement
  && !matchMedia('(display-mode: fullscreen)').matches) document.documentElement.requestFullscreen({navigationUI:'hide'}).catch(()=>{}); },true);
// App instalable: el service worker (sw.js, de armar.py) guarda la app para abrirla sin conexión.
// No en el Artifact (sin ILU_DIR) ni abierta como archivo.
if(window.ILU_DIR && 'serviceWorker' in navigator && (location.protocol==='https:'||location.hostname==='localhost'))
  window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js')
    .then(()=>navigator.serviceWorker.ready).then(()=>{
      // la imagen del día se pidió antes de que el service worker tomara el control: se guarda ahora
      const m=getComputedStyle(document.querySelector('.ilu')||document.body).getPropertyValue('--ilu').match(/url\(["']?([^"')]+)/);
      if(m) caches.open('cervus-ilu').then(c=>c.match(m[1]).then(g=>g||c.add(m[1])));
    }).catch(()=>{}));
// Chrome avisa cuando se puede instalar: entonces «Instalar Cervus» aparece en Opciones
let _instalar=null;
window.addEventListener('beforeinstallprompt',e=>{ _instalar=e; });
window.addEventListener('appinstalled',()=>{ _instalar=null; toast('Cervus instalada'); });

/* ---------- Desplazamiento automático (Juana, 15/12/2026) ----------
   Dos toques en el texto de la hora empiezan el desplazamiento; con el desplazamiento en marcha, dos toques lo pausan y
   otros dos lo siguen. Abajo aparece un controlador chico: pausa/seguir, velocidad y terminar. La velocidad va en
   renglones por minuto (de 3 a 80, escala logarítmica), así que con letra más grande baja igual de rápido para la vista; se
   recuerda. Se detiene solo mientras hay una hoja abierta, la lista de partes, el dedo apoyado en la pantalla o la app en
   segundo plano, y sigue después; si la persona desplaza con el dedo, la rueda o el teclado, sigue desde ahí. Al llegar
   al final, queda en pausa. Mientras se desplaza, la pantalla no se apaga (Wake Lock, donde lo hay). El doble toque se
   puede apagar en Opciones («Desplazamiento automático»), que tiene además el botón «Empezar ahora». */
const AUTO_MIN=3, AUTO_MAX=80, AUTO_DEF=50;   // deslizador de 0 a 100; 50 ≈ 15 renglones por minuto
const AU={on:false, pausa:false, pos:0, ult:0, t:0, libre:0, dedo:false, raf:0, lock:null, fade:0, apaga:0, aprieta:false, guarda:0};
const autoRpm=()=>AUTO_MIN*Math.pow(AUTO_MAX/AUTO_MIN, (S.autoVel==null?AUTO_DEF:S.autoVel)/100);
function autoRenglon(){   // alto de un renglón del texto de la hora, en px
  const a=$('#main article.hora'); if(!a) return 28;
  const cs=getComputedStyle(a), lh=parseFloat(cs.lineHeight);
  return isFinite(lh) && lh>0 ? lh : parseFloat(cs.fontSize)*1.5;
}
const ICO_AU={
  pausa:'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>',
  seguir:'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5z"/></svg>',
  lento:'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9.5l5 5 5-5"/></svg>',
  rapido:'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 6.5l5 5 5-5M7 12.5l5 5 5-5"/></svg>',
  fin:'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};
function autoDibujar(){
  const c=$('#auto'); if(!c) return;
  if(!AU.on){ c.hidden=true; c.innerHTML=''; document.body.classList.remove('con-auto'); return; }
  const v=S.autoVel==null?AUTO_DEF:S.autoVel;
  if(!c.firstChild) c.innerHTML=`<button class="auto-b" data-act="autopausa"></button>`
    +`<span class="auto-v">${ICO_AU.lento}<input type="range" min="0" max="100" step="1" aria-label="Velocidad">${ICO_AU.rapido}</span>`
    +`<button class="auto-b" data-act="autofin" aria-label="Terminar el desplazamiento automático">${ICO_AU.fin}</button>`;
  const b=c.querySelector('[data-act="autopausa"]'), r=c.querySelector('input');
  b.innerHTML=AU.pausa?ICO_AU.seguir:ICO_AU.pausa; b.setAttribute('aria-label',AU.pausa?'Seguir':'Pausar');
  if(document.activeElement!==r) r.value=v;
  autoValor(r);
  c.classList.toggle('pausa',AU.pausa); c.hidden=false; document.body.classList.add('con-auto');
  autoDespertar();
}
function autoValor(r){ r.style.setProperty('--p', r.value+'%'); r.setAttribute('aria-valuetext', Math.round(autoRpm())+' renglones por minuto'); }
/* Con el desplazamiento en marcha, el controlador se atenúa a los 4 s sin tocarlo y se va a los 10 s (Juana, 15/12/2026),
   para dejar solo el texto. Cada toque en el controlador o cambio de velocidad vuelve a contar desde cero, y mientras el dedo
   está apoyado en él (arrastrando el deslizador) o tiene el foco del teclado no se va. En pausa no se atenúa ni se va.
   Escondido, vuelve con un toque en el texto de la hora (sin pausar) o con dos toques (que pausan). */
const AUTO_ATENUA=4000, AUTO_ESCONDE=10000;
function autoDespertar(){
  const c=$('#auto'); if(!c) return;
  c.classList.remove('quieta','fuera'); c.removeAttribute('aria-hidden'); c.inert=false;
  clearTimeout(AU.fade); clearTimeout(AU.apaga);
  if(!AU.on || AU.pausa || AU.aprieta) return;
  AU.fade=setTimeout(()=>{ if(AU.on && !AU.pausa && !AU.aprieta) c.classList.add('quieta'); },AUTO_ATENUA);
  AU.apaga=setTimeout(autoEsconder,AUTO_ESCONDE);
}
function autoEsconder(){
  const c=$('#auto'); if(!c || !AU.on || AU.pausa || AU.aprieta) return;
  if(c.querySelector(':focus-visible')){ AU.apaga=setTimeout(autoEsconder,AUTO_ESCONDE); return; }   // teclado: no se va
  if(c.contains(document.activeElement)) document.activeElement.blur();
  c.classList.add('quieta','fuera'); c.setAttribute('aria-hidden','true'); c.inert=true;
}
async function autoPantalla(si){   // que la pantalla no se apague mientras se desplaza
  try{
    if(si && !AU.lock && 'wakeLock' in navigator && document.visibilityState==='visible'){
      AU.lock=await navigator.wakeLock.request('screen'); AU.lock.addEventListener('release',()=>{ AU.lock=null; });
      if(!(AU.on && !AU.pausa)) autoPantalla(false);
    } else if(!si && AU.lock){ const l=AU.lock; AU.lock=null; await l.release(); }
  }catch(e){ AU.lock=null; }
}
function autoEmpezar(){
  if(S.vista!=='hora') return;
  const max=document.documentElement.scrollHeight-innerHeight;
  if(window.scrollY>=max-2) window.scrollTo(0, 0);   // al final de todo: desde el comienzo
  AU.on=true; AU.pausa=false; AU.pos=AU.ult=window.scrollY; AU.t=0; AU.libre=0;
  autoDibujar(); autoPantalla(true); if(!AU.raf) AU.raf=requestAnimationFrame(autoPaso);
}
function autoPausa(p){
  if(!AU.on) return;
  AU.pausa=p; AU.pos=AU.ult=window.scrollY; AU.t=0;
  if(!p){ const max=document.documentElement.scrollHeight-innerHeight; if(window.scrollY>=max-2){ AU.pausa=true; } }
  autoDibujar(); autoPantalla(!AU.pausa);
}
function autoFin(){
  if(!AU.on) return;
  AU.on=false; AU.pausa=false; if(AU.raf){ cancelAnimationFrame(AU.raf); AU.raf=0; }
  clearTimeout(AU.fade); clearTimeout(AU.apaga); autoPantalla(false); autoDibujar();
}
function autoPaso(ts){
  AU.raf=0; if(!AU.on) return;
  const dt=AU.t ? Math.min(.1,(ts-AU.t)/1000) : 0; AU.t=ts;
  const y=window.scrollY;
  // la persona desplazó (dedo, rueda, teclado, índice de partes) o la página cambió de alto: se sigue desde ahí
  if(Math.abs(y-AU.ult)>1.5){ AU.pos=y; AU.libre=ts+600; }
  const espera=AU.pausa || AU.dedo || document.hidden || !!$('#capa') || _partes.abierto || ts<AU.libre;
  if(!espera && dt){
    const max=document.documentElement.scrollHeight-innerHeight;
    if(AU.pos>=max-1){ AU.ult=y; autoPausa(true); }
    else {
      AU.pos=Math.min(max, AU.pos+autoRpm()/60*autoRenglon()*dt);
      const dpr=window.devicePixelRatio||1, yy=Math.round(AU.pos*dpr)/dpr;
      if(Math.abs(yy-y)>=1/dpr) window.scrollTo(0,yy);
    }
  }
  AU.ult=window.scrollY;
  AU.raf=requestAnimationFrame(autoPaso);
}
// El dedo apoyado (fuera del controlador) detiene el desplazamiento; al soltar, sigue después de la inercia
addEventListener('touchstart',e=>{ if(AU.on && !e.target.closest('#auto')) AU.dedo=true; },{passive:true,capture:true});
const autoSuelta=()=>{ if(AU.dedo){ AU.dedo=false; AU.libre=performance.now()+500; } };
addEventListener('touchend',autoSuelta,{passive:true,capture:true}); addEventListener('touchcancel',autoSuelta,{passive:true,capture:true});
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible' && AU.on && !AU.pausa) autoPantalla(true); });
// Controlador: velocidad (se recuerda), y se despierta al tocarlo
document.addEventListener('input',e=>{
  const r=e.target.closest('#auto input[type=range]'); if(!r) return;
  S.autoVel=+r.value; autoValor(r); autoDespertar();
  clearTimeout(AU.guarda); AU.guarda=setTimeout(guardar,400);
});
document.addEventListener('pointerdown',e=>{ if(e.target.closest('#auto')){ AU.aprieta=true; autoDespertar(); } },true);
const autoSuelto=()=>{ if(AU.aprieta){ AU.aprieta=false; autoDespertar(); } };
document.addEventListener('pointerup',autoSuelto,true); document.addEventListener('pointercancel',autoSuelto,true);
// Doble toque en el texto de la hora (no en botones, desplegables ni enlaces): empieza, pausa o sigue
let _tq=null, _tqAnt=null;
document.addEventListener('pointerdown',e=>{
  _tq=null;
  if(PANEL.el) return;   // con el cartel de la clave abierto, el toque lo cierra (src/nota.js)
  if(S.vista!=='hora' || S.autoToque===false || !e.isPrimary || (e.pointerType==='mouse' && e.button!==0)) return;
  if(!e.target.closest('#main article.hora') || e.target.closest('button,a,select,input,label,summary,.clave-z,[data-act],[role="switch"],[contenteditable]')) return;
  _tq={x:e.clientX, y:e.clientY, t:performance.now(), sy:window.scrollY};
},true);
document.addEventListener('pointerup',e=>{
  const q=_tq; _tq=null; if(!q || !e.isPrimary) return;
  const ahora=performance.now();
  // un toque: corto y quieto (si la página se movió con el dedo, fue un deslizamiento)
  if(ahora-q.t>350 || Math.hypot(e.clientX-q.x, e.clientY-q.y)>12 || Math.abs(window.scrollY-q.sy)>12 && !AU.on){ _tqAnt=null; return; }
  const a=_tqAnt;
  if(a && ahora-a.t<380 && Math.hypot(e.clientX-a.x, e.clientY-a.y)<40){
    _tqAnt=null;
    if(!AU.on) autoEmpezar(); else autoPausa(!AU.pausa);
  } else { _tqAnt={x:e.clientX, y:e.clientY, t:ahora}; if(AU.on){ const c=$('#auto'); if(c && c.classList.contains('fuera')) autoDespertar(); } }
},true);
document.addEventListener('pointercancel',()=>{ _tq=null; },true);
document.addEventListener('keydown',e=>{ if(e.key==='Escape' && AU.on && !$('#capa') && !_partes.abierto) autoFin(); });

// Si se recarga con Laudes abierta, primero se cargan sus datos
if(S.vista==='hora' && MAYORES[S.hora] && !cargada(S.hora)){ S.vista='hoy'; Promise.all([S.hora, ...(S.hora==='oficio'&&S.unirLaudes?['laudes']:[])].map(cargarHora)).then(()=>{ S.vista='hora'; cargarDia(); render(); }, ()=>{}); }
render();
