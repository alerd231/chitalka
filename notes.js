let notes=store.get('notes'+K,[]),draft=null,current=null;
const blockOf=n=>(n.nodeType==3?n.parentElement:n).closest('[data-b]');
const offset=(block,node,off)=>{const r=document.createRange();r.selectNodeContents(block);r.setEnd(node,off);return r.toString().length};
window.paintNotes=()=>{
  text.querySelectorAll('[data-b]').forEach(block=>{
    const b=+block.dataset.b,list=notes.filter(n=>n.ch==ch&&n.parts.some(p=>p.b==b)),full=block.textContent;
    if(!list.length&&!block.querySelector('mark'))return;
    const spans=list.map(n=>({n,...n.parts.find(p=>p.b==b)})),cuts=[...new Set([0,full.length,...spans.flatMap(s=>[s.s,s.e])])].sort((a,c)=>a-c);
    block.textContent='';
    for(let i=0;i<cuts.length-1;i++){const [a,z]=[cuts[i],cuts[i+1]],hit=spans.find(s=>s.s<=a&&s.e>=z),t=full.slice(a,z);
      if(hit){const m=el('mark',t);m.onclick=()=>edit(hit.n);block.append(m)}else block.append(t)}
  })};
document.addEventListener('selectionchange',()=>{
  const s=getSelection();if(!s.rangeCount||s.isCollapsed||!String(s).trim()){$('#addNote').hidden=true;return}
  const r=s.getRangeAt(0),parts=[];
  text.querySelectorAll('[data-b]').forEach(block=>{if(!r.intersectsNode(block))return;
    const from=block.contains(r.startContainer)?offset(block,r.startContainer,r.startOffset):0,to=block.contains(r.endContainer)?offset(block,r.endContainer,r.endOffset):block.textContent.length;
    if(to>from)parts.push({b:+block.dataset.b,s:from,e:to})});
  if(!parts.length){$('#addNote').hidden=true;return}
  draft={ch,parts,quote:String(s).trim(),note:''};$('#addNote').hidden=false});
function edit(n){current=n;$('#quote').textContent=n.quote;$('#noteText').value=n.note;$('#del').hidden=!notes.includes(n);$('#editor').hidden=false}
const done=()=>{store.set('notes'+K,notes);$('#editor').hidden=true;const p=page;paintNotes();layout();show(p)};
$('#addNote').onpointerdown=e=>{e.preventDefault();window.noteAt=Date.now();const d=draft;getSelection().removeAllRanges();$('#addNote').hidden=true;edit(d)};
$('#save').onclick=()=>{current.note=$('#noteText').value.trim();if(!notes.includes(current))notes.push(current);done()};
$('#cancel').onclick=()=>$('#editor').hidden=true;
$('#del').onclick=()=>{notes=notes.filter(n=>n!==current);done()};
document.querySelector('[data-tab=notes]').onclick=()=>{
  const L=$('#list');L.textContent='';
  if(!notes.length)L.append(el('h4','Выделите текст на странице, чтобы сделать первую заметку.'));
  notes.forEach(n=>{const row=el('div',null,'row'),go=el('button',`«${n.quote.slice(0,90)}» ${n.note}`),ed=el('button','✎');
    go.onclick=async()=>{await open(n.ch,n.parts[0].b);const m=text.querySelector(`[data-b="${n.parts[0].b}"] mark`);if(m)show(pageOf(m));$('#drawer').hidden=true};
    ed.onclick=()=>edit(n);row.append(go,ed);L.append(row)})};
