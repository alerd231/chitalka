const $=s=>document.querySelector(s),view=$('#view'),text=$('#text');
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const cfg=store.get('cfg',{size:19,lh:1.55,pad:22,font:'serif',theme:'light'});
const cache={},BOOK=store.get('book',null),K=BOOK||'';let ch=0,page=0,pages=1,pctMode=0,token=0;
window.BOOK_LOAD=(n,b)=>cache[n]=b;
const load=n=>cache[n]?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src=`data/ch${String(n).padStart(2,'0')}.js`;s.onload=ok;s.onerror=no;document.head.append(s)});
const el=(tag,t,c)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;if(c)e.className=c;return e};
const step=()=>view.clientWidth+60;
const pageOf=e=>Math.max(0,Math.floor(((e.getClientRects()[0]||e.getBoundingClientRect()).left-text.getBoundingClientRect().left+2)/step()));
function applyCfg(){const r=document.documentElement;r.dataset.theme=cfg.theme;r.style.setProperty('--size',cfg.size+'px');r.style.setProperty('--lh',cfg.lh);r.style.setProperty('--pad',cfg.pad+'px');r.style.setProperty('--font',cfg.font=='serif'?"Georgia,'PT Serif',serif":'system-ui,sans-serif');store.set('cfg',cfg)}
function layout(){text.style.transform='';text.style.columnWidth=view.clientWidth+'px';pages=pageOf($('#end'))+1;$('#range').max=pages-1}
function show(p){page=Math.max(0,Math.min(p,pages-1));text.style.transform=`translateX(${-page*step()}px)`;$('#range').value=page;label();const b=anchor();store.set('pos'+K,{ch,b})}
function anchor(){const list=[...text.querySelectorAll('[data-b]')];let best=0;for(const e of list){if(pageOf(e)>page)break;best=+e.dataset.b}return best}
function paper(){let n=INDEX[ch].start;for(const [i,b] of (cache[ch]||[]).entries()){if(i>anchor())break;if(b[0]=='pg')n=b[1]}return n}
function label(){const n=paper();$('#pct').textContent=pctMode==0?Math.round((n-1+(page+1)/pages*.99)/TOTAL*100)+'%':pctMode==1?`стр. ${n} из ${TOTAL}`:`${page+1} / ${pages} в главе`}
async function open(n,block=0,last=false){
  if(n<0||n>=INDEX.length)return;const t=++token;
  try{await load(n)}catch{text.textContent='Не удалось загрузить главу. Проверьте, что папка data загружена целиком.';return}
  if(t!=token)return;ch=n;text.textContent='';$('#title').textContent=INDEX[n].t;text.append(el('h1',INDEX[n].t));
  cache[n].forEach(([k,v],i)=>{if(k=='pg'||(k=='h2'&&v==INDEX[n].t))return;const e=el(k=='p'||k=='box'?'p':k,v,k=='box'?'box':'');e.dataset.b=i;text.append(e)});
  if(SUMMARIES[n]){const s=el('section',null,'sum');s.append(el('h2',BOOK?'Главное из главы':'Краткий пересказ главы'),el('p',SUMMARIES[n]));text.append(s)}
  const end=el('span','\u200b');end.id='end';text.append(end);
  window.paintNotes?.();layout();
  const e=block&&text.querySelector(`[data-b="${block}"]`);show(last?pages-1:e?pageOf(e):0);
}
const turn=d=>{if(page+d<0)open(ch-1,0,true);else if(page+d>=pages)open(ch+1);else show(page+d)};
let sx=null,swiped=false;
view.addEventListener('pointerdown',e=>{sx=e.clientX;swiped=false});
view.addEventListener('pointerup',e=>{if(sx!=null&&Math.abs(e.clientX-sx)>50&&String(getSelection())===''){swiped=true;turn(e.clientX<sx?1:-1)}});
document.addEventListener('click',e=>{
  if(!e.target.closest('main')&&e.target!==document.body)return;
  if(Date.now()-(window.noteAt||0)<700||swiped||String(getSelection())||e.target.closest('mark'))return;
  if(!$('#settings').hidden){$('#settings').hidden=true;return}
  const x=e.clientX/innerWidth;if(x<.3)turn(-1);else if(x>.7)turn(1);else document.body.classList.toggle('clean')});
document.addEventListener('keydown',e=>{if(e.target.tagName=='TEXTAREA')return;if(e.key=='ArrowRight'||e.key==' ')turn(1);if(e.key=='ArrowLeft')turn(-1)});
$('#range').oninput=e=>show(+e.target.value);
$('#pct').onclick=()=>{pctMode=(pctMode+1)%3;label()};
function relayout(){const b=anchor();applyCfg();layout();const e=text.querySelector(`[data-b="${b}"]`);show(e?pageOf(e):0)}
$('#setBtn').onclick=()=>$('#settings').hidden=!$('#settings').hidden;
$('#settings').onclick=e=>{const d=e.target.dataset;if(d.s){const [lo,hi]={size:[14,32],lh:[1.2,2.2],pad:[10,58]}[d.s];cfg[d.s]=Math.round(Math.min(hi,Math.max(lo,cfg[d.s]+ +d.v))*10)/10}if(d.font)cfg.font=d.font;if(d.theme)cfg.theme=d.theme;relayout()};
let tt;addEventListener('resize',()=>{clearTimeout(tt);tt=setTimeout(relayout,150)});
function toc(){const L=$('#list');L.textContent='';let part;
  INDEX.forEach((c,n)=>{if(c.p!=part)L.append(el('h4',part=c.p));
    const b=el('button',(!BOOK&&n&&n<20?n+'. ':'')+c.t,n==ch?'cur':'');L.append(b);
    if(n==ch)c.h.forEach(([i,t,k])=>{if(t==c.t)return;const h=el('button',t,'h '+k);h.onclick=()=>{open(n,i);$('#drawer').hidden=true};L.append(h)});
    b.onclick=async()=>{if(n==ch){open(n);$('#drawer').hidden=true}else{await open(n);toc()}}});
}
$('#menuBtn').onclick=()=>{$('#drawer').hidden=false;toc()};
$('#close').onclick=()=>$('#drawer').hidden=true;
document.querySelector('[data-tab=toc]').onclick=toc;
applyCfg();
addEventListener('load',async()=>{
  if(BOOK){const book=await idb('readonly',s=>s.get(BOOK)).catch(()=>null);if(!book)return switchBook(null);
    INDEX=book.index;TOTAL=book.total;SUMMARIES=book.summaries;book.chapters.forEach((c,i)=>cache[i]=c);document.title=book.name}
  const p=store.get('pos'+K,{ch:0,b:0});open(p.ch,p.b)});
