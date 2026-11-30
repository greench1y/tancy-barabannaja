'use strict';
// звук бубна (фрейм-драм) на каждый удар палки.
// Модель: удар рукой толкает кожу в точке удара, кожа звенит своими модами (резонаторы), обод — деревом;
// всё в небольшой комнате; каждый персонаж в своём месте стереопанорамы и своим приёмом (дум, тон, тек, обод).
// у каждого свой бубен: тоны немного разные, выше — тише
const TAMB=(()=>{const KEY='tsbbar.sound',CKEY='tsbbar.drum.v1',SR=48000;let ctx=null,out=null,on=true,live={};
  try{on=localStorage.getItem(KEY)!=='0'}catch(e){}
  // настройки звука: конструктор в редакторе персонажа пишет их сюда, студия читает (и подхватывает из другой вкладки).
  // У каждого приёма свой бубен: f — тон (Гц), r — куда бьют (0 центр … 1 край), w — ширина удара (мс, меньше — жёстче),
  // damp — сколько звенит, glide — проседание тона, lvl — громкость, skin — доля кожи, wood — стук по дереву, wf — тон дерева (Гц), wt — длина дерева (с)
  // по умолчанию — настройки, которые выставил заказчик в конструкторе 2026-11-30
  const DEF={vol:1.5,room:.12,strokes:{
    dum:{f:63,r:.12,w:3,damp:1,glide:.05,lvl:1.1,skin:1,wood:0,wf:480,wt:.006},      // ладонью в центр: глубокий бум
    tone:{f:74,r:.5,w:1.8,damp:1,glide:.03,lvl:.85,skin:1,wood:0,wf:480,wt:.006},  // между центром и краем: певучий тон
    tek:{f:83,r:.62,w:1.1,damp:.35,glide:.02,lvl:.7,skin:1.01,wood:0,wf:480,wt:.006}, // пальцами у края: высокий короткий
    rim:{f:93,r:.95,w:1.2,damp:.1,glide:0,lvl:.5,skin:.25,wood:1.4,wf:480,wt:.006}}};// по деревянному ободу: сухой «ток»
  const clone=o=>JSON.parse(JSON.stringify(o));let cfg=clone(DEF);
  function load(){try{const v=JSON.parse(localStorage.getItem(CKEY)||'null');cfg=clone(DEF);if(v){if(v.vol!=null)cfg.vol=v.vol;if(v.room!=null)cfg.room=v.room;for(const k in cfg.strokes)Object.assign(cfg.strokes[k],v.strokes&&v.strokes[k]||{})}}catch(e){cfg=clone(DEF)}applyMaster()}
  function save(){try{localStorage.setItem(CKEY,JSON.stringify(cfg))}catch(e){}applyMaster()}
  function applyMaster(){if(out&&out.g){out.g.gain.value=cfg.vol;out.wet.gain.value=cfg.room}}
  addEventListener('storage',e=>{if(e.key===CKEY)load()});
  // детерминированный шум: в видео каждый удар звучит одинаково при каждой записи
  const rnd=seed=>{let s=(seed*2654435761+1013904223)>>>0;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)/4294967296}};
  function noise(c){if(c.__nb)return c.__nb;const n=c.sampleRate,b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0),r=rnd(7);for(let i=0;i<n;i++)d[i]=r()*2-1;return c.__nb=b}
  // удар рукой/пальцем: короткий импульс (приподнятый косинус) шириной w мс; площадь A выравнивает громкость резонаторов.
  // Чем короче импульс, тем ярче удар: он будит верхние моды. Шума нет — шипеть нечему
  function pulse(c,w){const key='__p'+w;if(c[key])return c[key];const n=Math.max(3,Math.round(c.sampleRate*w/1000)),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);let A=0;
    for(let i=0;i<n;i++){d[i]=.5-.5*Math.cos(2*Math.PI*i/(n-1));A+=d[i]/c.sampleRate}b.A=A;return c[key]=b}
  // комната: короткий хвост 0.8 с, глуше к концу; стерео, левый и правый разные
  function room(c){const n=Math.round(c.sampleRate*.8),b=c.createBuffer(2,n,c.sampleRate);for(let ch=0;ch<2;ch++){const d=b.getChannelData(ch),r=rnd(11+ch);let lp=0;
    for(let i=0;i<n;i++){const t=i/c.sampleRate,x=(r()*2-1)*Math.exp(-t/.22)*(t<.008?0:1),k=.15+.6*Math.exp(-t/.15);lp+=k*(x-lp);d[i]=lp}}return b}
  // общий выход: сухой звук + немного комнаты → срез ниже 45 Гц → громкость → мягкое ограничение пиков (tanh).
  // Компрессоры браузера «дышат»: давили атаку и раздували удар после неё, поэтому их нет
  function master(c){const bus=c.createGain(),hp=c.createBiquadFilter(),cv=c.createConvolver(),wet=c.createGain(),g=c.createGain(),sh=c.createWaveShaper();
    hp.type='highpass';hp.frequency.value=45;hp.Q.value=.6;cv.normalize=true;cv.buffer=room(c);wet.gain.value=cfg.room;g.gain.value=cfg.vol;
    const N=2048,cu=new Float32Array(N);for(let i=0;i<N;i++){const x=i/(N-1)*2-1;cu[i]=Math.abs(x)<.6?x:Math.sign(x)*(.6+.38*Math.tanh((Math.abs(x)-.6)/.38))}sh.curve=cu;sh.oversample='2x';
    bus.connect(hp);bus.connect(cv).connect(wet).connect(hp);hp.connect(g).connect(sh).connect(c.destination);bus.g=g;bus.wet=wet;return bus}
  // Кожа рамочного барабана — круглая мембрана. Моды (m — узловые диаметры, n — круги), частота через нули функций Бесселя.
  // Моды без диаметров (m=0) хорошо излучают и быстро гаснут — это глухой «бум» удара в центр;
  // моды с диаметрами (m≥1) излучают плохо, звенят долго и дают высоту тона — их будит удар ближе к краю.
  // затухание (с): кожа — не металл, верхние моды гаснут очень быстро; долго звучат только бас (0,1) и первый тон (1,1)
  const MODES=[[0,2.4048,.42],[1,3.8317,.4],[2,5.1356,.2],[0,5.5201,.1],[3,6.3802,.1],[1,7.0156,.08],[4,7.5883,.06],[2,8.4172,.05],[0,8.6537,.04],[5,8.7715,.04]];
  // J_m(x) рядом Тейлора: x здесь до ~9, 30 членов хватает с запасом
  function J(m,x){let s=0,t=Math.pow(x/2,m);for(let k=1;k<=m;k++)t/=k;for(let k=0;k<30;k++){s+=t;t*=-(x*x/4)/((k+1)*(k+1+m))}return s}
  const ZERO=2.4048,K=.9;
  function hit(c,dst,t,g=1,seed=0,pan=0,kind='dum'){const R=rnd(seed+1),S=cfg.strokes[kind]||cfg.strokes.dum,p=S.f/74,vel=g*S.lvl*(.9+.2*R()),r=Math.min(.99,Math.max(0,S.r+(R()-.5)*.08)),
      f1=S.f*(1+(R()-.5)*.012),body=c.createGain(),pn=c.createStereoPanner?c.createStereoPanner():null;
    body.gain.setValueAtTime(1,t);if(pn){pn.pan.value=Math.max(-1,Math.min(1,pan));body.connect(pn).connect(dst)}else body.connect(dst);
    const src=c.createBufferSource(),pb=pulse(c,S.w),A=pb.A,inp=c.createGain();src.buffer=pb;src.connect(inp);
    // Chrome выключает фильтр через ~0.5 с полной тишины на входе и обрывает хвост: подаём неслышный постоянный 1e-6 (полосовой его не пропускает), пока кожа звенит
    const keep=c.createConstantSource();keep.offset.value=1e-6;keep.connect(inp);keep.start(t);keep.stop(t+3/Math.sqrt(p));
    const res=(f,a,tau,gl)=>{if(f>5000||a<.01)return;const bp=c.createBiquadFilter(),mg=c.createGain();bp.type='bandpass';bp.Q.value=Math.PI*f*tau;
      if(gl>0){bp.frequency.setValueAtTime(f*(1+gl),t);bp.frequency.exponentialRampToValueAtTime(f,t+.18)}else bp.frequency.value=f;
      mg.gain.value=a*vel*tau/(2*A)*K;inp.connect(bp).connect(mg).connect(body)};
    // кожа: громкость моды = |J_m| в точке удара; моды с диаметрами тише в зале, но звенят
    // наклон спектра: чем выше мода, тем меньше её размах (∝ (f1/f)^1.6) — бас главный
    const amps=MODES.map(([m,z])=>Math.abs(J(m,z*r))*(m===0?1:.6)*Math.pow(ZERO/z,1.6)),sum=amps.reduce((x,y)=>x+y,0)||1;
    MODES.forEach(([m,z,tau],k)=>res(f1*z/ZERO,amps[k]/sum*S.skin,tau*S.damp/Math.sqrt(p),S.glide*Math.min(1,vel)));
    // обод: сухое дерево — низкие отзвуки, гаснут за 3–6 мс (длиннее — уже бамбук, в килогерцах — стекло)
    if(S.wood>0)[[1,1,1],[1.58,.5,.75],[2.46,.22,.5]].forEach(([fr,a,tr])=>res(S.wf*fr,a*S.wood,S.wt*tr,0));
    src.start(t);return body}
  // новый удар по тому же бубну глушит хвост прошлого, как ладонь на коже: хвосты не копятся и не хрипят
  const choke=(last,v,body,t)=>{const pr=last[v];if(pr)pr.gain.setTargetAtTime(0,t,.06);last[v]=body};
  // где стоит каждый персонаж (для стерео): по раскладке из figure.js, «отразить» меняет стороны
  const PANS={one:[0],h2:[-.45,.45],h2s:[-.45,.45],v2:[-.12,.12],v2s:[-.12,.12],four:[.35,.25,-.35,-.25],mix:[.35,.25,-.35,-.25]};
  // кто как бьёт: как в живом ансамбле — не все в центр. Один: на долю «дум», между долями «тек».
  // Двое: первый держит «дум», второй — тон на долях и «тек» между ними. Четверо: дум, тон/тек, тек, по ободу
  function strokeOf(n,i,beat){const on=Math.abs(beat-Math.round(beat))<1e-6,even=on&&Math.round(beat)%2===0;
    if(n===1)return on?(even?'dum':'tone'):'tek';if(i===0)return'dum';if(n===2||i===1)return on?'tone':'tek';return i===2?'tek':'rim'}
  // в редакторе персонажа render.js нет: те же формулы петли и рисунков
  const LL=s=>typeof loopLen==='function'?loopLen(s):3.2/(.5+s.tempo),
    PO=s=>{if(typeof patsOf==='function')return patsOf(s);const k=s.fkind||'one';return/^[hv]2/.test(k)?[null,s.pat||0]:k==='four'||k==='mix'?[null].concat(s.pats||[0,2,3]):[s.pat1==null?null:s.pat1]};
  // громкость идёт за ручкой «удар» по всей шкале: 0.1 — тихо, 0.5 — средне, 1 — громко
  // удары поста на отрезке [a,b) секунд: {t, p — тон, g — громкость, v — чей бубен, pan}
  // первый на каждую долю, остальные по своим рисункам (patsOf, DANCE.PATS); сильные доли громче
  function events(s,a,b){if(!s||!s.fig||!(s.hit>0))return[];const L=LL(s),q=L/4,k=s.fkind||'one',n={mix:4,four:4,h2:2,v2:2,h2s:2,v2s:2}[k]||1,ps=PO(s),amp=1.2*Math.pow(Math.min(1,s.hit),.75),r=[],pans=PANS[k]||PANS.one,fl=s.flip?-1:1;
    const add=(t,i,g,seed)=>{if(t<a-1e-9||t>=b)return;const k=strokeOf(n,i,t/q);r.push({t,g:g*Math.pow(cfg.strokes[k].f/74,-.9),seed,v:i,pan:(pans[i]||0)*fl,k})};
    for(let i=0;i<n;i++){const g0=amp*(n>2?.55:n>1?.55:.85);
      if(ps&&ps[i]!=null){const at=DANCE.PATS[ps[i]%DANCE.PATS.length].at;for(let l=Math.floor(a/L);l*L<b;l++)at.forEach((x,m)=>add(l*L+x*q,i,g0*.85*(Math.abs(x-Math.round(x))<1e-6?1:.78),l*64+m*4+i))}
      else for(let j=Math.ceil(a/q-1e-9);j*q<b;j++)add(j*q,i,g0*((j+(ps?0:i))%2?.72:1),j*4+i)}
    return r.sort((x,y)=>x.t-y.t)}
  // живое проигрывание: контекст создаётся по нажатию (иначе браузер молчит)
  function unlock(){if(!on)return;try{if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();out=master(ctx)}if(ctx.state!=='running')ctx.resume()}catch(e){}}
  function play(s,a,b){if(!on||!ctx||ctx.state!=='running')return;const now=ctx.currentTime+.005;for(const e of events(s,a,b))choke(live,e.v,hit(ctx,out,now,e.g,e.seed,e.pan,e.k),now)}
  // звуковая дорожка ролика: стерео 48 кГц
  async function render(s,D){const c=new OfflineAudioContext(2,Math.ceil(D*SR),SR),m=master(c),last={};for(const e of events(s,0,D))choke(last,e.v,hit(c,m,e.t,e.g,e.seed,e.pan,e.k),e.t);return c.startRendering()}
  // конструктор: один удар сейчас; ритм — заранее отрендеренная дорожка (по кругу), стоп
  let demo=null;
  function strike(kind){unlock();if(!ctx)return;const now=ctx.currentTime+.01;choke(live,'demo',hit(ctx,out,now,.9,Math.floor(Math.random()*1e6),0,kind),now)}
  async function loop(s){stop();unlock();if(!ctx)return;const D=LL(s)*Math.max(1,s.loops||1),b=await render(s,D),src=ctx.createBufferSource();src.buffer=b;src.loop=true;src.connect(ctx.destination);src.start();demo=src}
  function stop(){if(demo){try{demo.stop()}catch(e){}demo=null}}
  async function codec(){if(!on||!('AudioEncoder' in window))return null;for(const[c,m]of[['mp4a.40.2','aac'],['opus','opus']]){try{const r=await AudioEncoder.isConfigSupported({codec:c,sampleRate:SR,numberOfChannels:2,bitrate:128000});if(r.supported)return{codec:c,mc:m}}catch(e){}}return null}
  load();
  return{SR,DEF,events,unlock,play,render,codec,strike,loop,stop,save,load,get cfg(){return cfg},reset(){cfg=clone(DEF);save()},get on(){return on},set on(v){on=!!v;try{localStorage.setItem(KEY,on?'1':'0')}catch(e){}if(on)unlock();else if(ctx)ctx.suspend()}}})();
