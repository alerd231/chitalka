// Книги, добавленные из PDF: разбор прямо в браузере, хранение в IndexedDB
const idb=(mode,fn)=>new Promise((ok,no)=>{const o=indexedDB.open('books',1);o.onupgradeneeded=()=>o.result.createObjectStore('b',{keyPath:'id'});o.onerror=()=>no(o.error);
  o.onsuccess=()=>{const t=o.result.transaction('b',mode),r=fn(t.objectStore('b'));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)}});
const switchBook=id=>{store.set('book',id);location.reload()};
const HEAD=/^(глава|часть|раздел|тема|лекция|chapter|part)\s+[\dIVXLC]+/i,FINAL=/^(выводы|заключение|итоги|резюме|summary|conclusions?)\.?$/i;
function join(a,b){return /\u00ad$|\p{Ll}-$/u.test(a)&&/^\p{Ll}/u.test(b)?a.slice(0,-1)+b:(a+' '+b).replace(/\u00ad/g,'')}

async function readLines(doc,status){
  const out=[];
  for(let p=1;p<=doc.numPages;p++){
    const page=await doc.getPage(p),vp=page.getViewport({scale:1}),rows=[];
    for(const it of (await page.getTextContent()).items){
      if(!it.str?.trim())continue;
      const [x,y]=vp.convertToViewportPoint(it.transform[4],it.transform[5]),size=Math.hypot(it.transform[2],it.transform[3]);
      let row=rows.find(r=>Math.abs(r.y-y)<size*.45);
      if(!row)rows.push(row={y,items:[]});
      row.items.push({x,size,w:it.width,s:it.str});
    }
    out.push(rows.sort((a,b)=>a.y-b.y).map(r=>{
      r.items.sort((a,b)=>a.x-b.x);let s='',end=null;
      for(const i of r.items){if(end!=null&&i.x-end>i.size*.15&&!s.endsWith(' '))s+=' ';s+=i.s;end=i.x+i.w}
      const main=r.items.reduce((a,b)=>b.s.length>a.s.length?b:a);
      return {s:s.replace(/\s+/g,' ').trim(),x:r.items[0].x,end,y:r.y,size:main.size,edge:r.y<vp.height*.08||r.y>vp.height*.92,p};
    }));
    page.cleanup();
    if(p%10==0||p==doc.numPages)status(`Читаю страницу ${p} из ${doc.numPages}`);
  }
  return out;
}

function summarize(blocks){
  const h=blocks.findLastIndex(b=>b[0][0]=='h'&&FINAL.test(b[1]));
  if(h>=0){let t='';for(const b of blocks.slice(h+1)){if(b[0][0]=='h'||t.length>600)break;if(b[0]=='p')t+=b[1]+' '}if(t)return t.trim()}
  const all=blocks.filter(b=>b[0]=='p').map(b=>b[1]).join(' ');
  const sent=(all.match(/[^.!?]+[.!?]+/g)||[]).map(s=>s.trim()).filter(s=>s.length>60&&s.length<300);
  const stem=s=>(s.toLowerCase().match(/\p{L}{5,}/gu)||[]).map(w=>w.slice(0,6)),freq={};
  sent.flatMap(stem).forEach(w=>freq[w]=(freq[w]||0)+1);
  return sent.map((s,i)=>{const w=stem(s);return {s,i,v:w.reduce((a,k)=>a+freq[k],0)/(w.length+4)}}).sort((a,b)=>b.v-a.v).slice(0,4).sort((a,b)=>a.i-b.i).map(x=>x.s).join(' ');
}

async function convert(file,status){
  const pdfjs=await import('./lib/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.mjs';
  const doc=await pdfjs.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise;
  const pages=await readLines(doc,status),lines=pages.flat();
  if(lines.reduce((a,l)=>a+l.s.length,0)<doc.numPages*30)throw new Error('В этом PDF почти нет текста: похоже, это картинки страниц. Нужен PDF с распознанным текстом.');
  const weight={};lines.forEach(l=>{const k=Math.round(l.size*2)/2;weight[k]=(weight[k]||0)+l.s.length});
  const body=+Object.entries(weight).sort((a,b)=>b[1]-a[1])[0][0];
  const key=l=>l.s.replace(/[\d\s.]+/g,''),seen={};lines.filter(l=>l.edge).forEach(l=>seen[key(l)]=(seen[key(l)]||0)+1);

  const marks={};
  const walk=async items=>{for(const it of items||[]){try{const d=typeof it.dest=='string'?await doc.getDestination(it.dest):it.dest;if(d){const n=typeof d[0]=='object'?await doc.getPageIndex(d[0]):d[0];marks[n+1]??=it.title.trim()}}catch{}}};
  let outline=await doc.getOutline();
  if(outline?.length==1&&outline[0].items.length)outline=outline[0].items;
  await walk(outline);
  const useOutline=Object.keys(marks).length>1;

  const chapters=[];let cur,last=null;
  const start=(t,p)=>{cur={t,start:p,b:[]};chapters.push(cur);last=null};
  start('Начало',1);
  pages.forEach((rows,i)=>{
    const p=i+1;
    if(useOutline&&marks[p]){if(cur.b.some(b=>b[0]!='pg'))start(marks[p],p);else cur.t=marks[p]}
    cur.b.push(['pg',p]);
    const text=rows.filter(l=>!(l.edge&&(seen[key(l)]>2||/^[\dIVXLC\s.–-]+$/i.test(l.s))));
    const xs=text.filter(l=>Math.abs(l.size-body)<1).map(l=>l.x).sort((a,b)=>a-b),left=xs[Math.floor(xs.length*.1)]??0;
    const right=Math.max(...text.map(l=>l.end),0);
    let prev=null;
    for(const l of text){
      const named=HEAD.test(l.s)&&l.s.length<90;
      if((l.size>body*1.15||named||FINAL.test(l.s))&&l.s.length<120&&/\p{L}{2}/u.test(l.s)){
        const kind=l.size>body*1.4||named?'h2':'h3',tail=cur.b.at(-1);
        if(prev?.head&&tail[0]==kind&&l.y-prev.y<l.size*1.8)tail[1]=join(tail[1],l.s);
        else{
          if(!useOutline&&kind=='h2'&&cur.b.filter(b=>b[0]=='p').length>3){start(l.s,p);cur.b.push(['pg',p])}
          else if(!useOutline&&cur.t=='Начало'&&kind=='h2')cur.t=l.s;
          cur.b.push([kind,l.s]);
        }
        last=null;prev={...l,head:true};continue;
      }
      const small=l.size<body*.88;
      const fresh=!prev||prev.head||small!=prev.small||l.x-left>body*.8&&!/^\p{Ll}/u.test(l.s)||l.y-prev.y>l.size*1.8||prev.end<right-body*4&&/[.!?:»"]$/.test(prev.s);
      const carry=last!=null&&(!prev&&/^\p{Ll}/u.test(l.s)||prev&&!fresh);
      if(carry&&cur.b[last])cur.b[last][1]=join(cur.b[last][1],l.s);
      else{cur.b.push([small?'box':'p',l.s]);last=cur.b.length-1}
      prev={...l,small};
    }
  });
  // если заголовков не нашлось, делим по 20 страниц
  if(chapters.length==1&&doc.numPages>30){
    const all=chapters.pop().b;let part;
    for(const b of all){if(b[0]=='pg'&&(b[1]-1)%20==0){part={t:`Страницы ${b[1]}–${Math.min(b[1]+19,doc.numPages)}`,start:b[1],b:[]};chapters.push(part)}part.b.push(b)}
  }
  const name=file.name.replace(/\.pdf$/i,'');
  const book={id:'b'+Date.now(),name,total:doc.numPages,
    index:chapters.map(c=>({t:c.t,p:name,start:c.start,h:c.b.map((b,i)=>[i,b[1],b[0]]).filter(x=>x[2]=='h2'||x[2]=='h3')})),
    chapters:chapters.map(c=>c.b),summaries:chapters.map(c=>summarize(c.b))};
  await doc.destroy();
  return book;
}

$('#libBtn').onclick=async()=>{$('#library').hidden=false;$('#status').textContent='';
  const L=$('#books');L.textContent='';
  const own=el('button','Политология — Хейвуд');own.onclick=()=>switchBook(null);L.append(el('p'));L.lastChild.append(own);
  for(const b of await idb('readonly',s=>s.getAll())){
    const row=el('p'),go=el('button',b.name),del=el('button','Удалить');
    go.onclick=()=>switchBook(b.id);
    del.onclick=async()=>{if(del.textContent=='Удалить'){del.textContent='Точно удалить?';return}
      await idb('readwrite',s=>s.delete(b.id));localStorage.removeItem('pos'+b.id);localStorage.removeItem('notes'+b.id);
      if(store.get('book')==b.id)switchBook(null);else row.remove()};
    row.append(go,del);L.append(row);
  }
};
$('#libClose').onclick=()=>$('#library').hidden=true;
$('#file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  const status=t=>$('#status').textContent=t;e.target.disabled=true;status('Открываю файл…');
  try{const book=await convert(file,status);await idb('readwrite',s=>s.put(book));switchBook(book.id)}
  catch(err){status(err.name=='PasswordException'?'PDF защищён паролем. Сними пароль и добавь снова.':'Не получилось: '+err.message)}
  e.target.disabled=false;e.target.value='';
};
