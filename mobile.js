'use strict';
// телефон: ссылки и кнопки проекта из шапки уходят в меню под кнопкой ☰; на широком экране возвращаются на место
(()=>{const bar=document.querySelector('.topbar');if(!bar)return;
  const mq=matchMedia('(max-width:760px)'),b=document.createElement('button'),drop=document.createElement('div');
  b.className='tbmbtn';b.type='button';b.innerHTML='<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  drop.className='tbdrop';drop.id='tbdrop';b.setAttribute('aria-controls','tbdrop');bar.appendChild(b);document.body.appendChild(drop);
  const set=v=>{document.body.classList.toggle('mopen',v);b.setAttribute('aria-expanded',v);b.title=b.ariaLabel=v?'закрыть меню':'меню'};set(false);
  b.onclick=e=>{e.stopPropagation();set(!document.body.classList.contains('mopen'))};
  addEventListener('pointerdown',e=>{if(document.body.classList.contains('mopen')&&!drop.contains(e.target)&&!b.contains(e.target))set(false)});
  addEventListener('keydown',e=>{if(e.key==='Escape')set(false)});
  drop.addEventListener('click',e=>{if(e.target.closest('a,button'))set(false)});
  // что переносим: ссылки (гайд, редактор персонажа) и кнопки проекта; место запоминаем, чтобы вернуть
  const parts=()=>[bar.querySelector(':scope>span:not(.tbproj)'),bar.querySelector(':scope>.tbproj')].filter(Boolean);
  const home=new Map();
  function place(){const m=mq.matches;if(!m)set(false);
    for(const p of parts().concat([...drop.querySelectorAll(':scope>span')])){
      if(m&&p.parentElement===bar){home.set(p,p.nextSibling);drop.appendChild(p);p.style.display='flex';p.style.flexDirection='column'}
      else if(!m&&p.parentElement===drop){const n=home.get(p);bar.insertBefore(p,n&&n.parentElement===bar?n:bar.querySelector('.tbnav'));p.style.display='flex';p.style.flexDirection=''}}
    const spans=drop.querySelectorAll(':scope>span');drop.querySelectorAll('hr').forEach(h=>h.remove());if(spans.length>1)spans[0].after(document.createElement('hr'))}
  place();mq.addEventListener('change',place);
  // кнопки проекта появляются после загрузки студии
  new MutationObserver(()=>{if(mq.matches&&bar.querySelector(':scope>.tbproj'))place()}).observe(bar,{childList:true})})();
