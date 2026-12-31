{
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let movies=[],tab='later',editing=null,form={},lastDel=null,toastT;

/* storage: IndexedDB on this device */
const idb=new Promise((res,rej)=>{const r=indexedDB.open('moviediary',1);r.onupgradeneeded=()=>r.result.createObjectStore('movies',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
async function tx(mode,fn){const db=await idb;return new Promise((res,rej)=>{const t=db.transaction('movies',mode),r=fn(t.objectStore('movies'));t.oncomplete=()=>res(r?.result);t.onerror=()=>rej(t.error)})}
const getAll=()=>tx('readonly',s=>s.getAll());
const putMany=list=>tx('readwrite',s=>{for(const m of list)s.put(m)});
async function persist(m){try{await putMany([m])}catch(e){flash('Couldn’t save: '+(e.message||e))}}
async function remove(m){try{await tx('readwrite',s=>s.delete(m.id))}catch(e){flash('Couldn’t delete')}}

const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const hue=s=>{let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))>>>0;return h};
const posterSrc=m=>m.posterData||m.poster||'';
const fmtDate=s=>{if(!s)return'';const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'})};
const NEON=['#ff3fa4','#2ee6ff','#ffd23f','#b14dff','#3dff8b','#ff7a2e','#ff4d6d'];

function genPoster(m){
  const h=hue(m.title||'?'),c=NEON[h%NEON.length],r=(h>>5)%3;
  const art=[`<circle cx="50" cy="34" r="16" fill="none" stroke="${c}" stroke-width="1.2" opacity=".75"/><circle cx="50" cy="34" r="10" fill="none" stroke="${c}" stroke-width=".8" opacity=".45"/>`,
    `<path d="M50 18 L54 30 L67 30 L57 38 L61 51 L50 43 L39 51 L43 38 L33 30 L46 30 Z" fill="none" stroke="${c}" stroke-width="1.2" stroke-linejoin="round" opacity=".75"/>`,
    `<path d="M22 46 Q50 14 78 46" fill="none" stroke="${c}" stroke-width="1.2" opacity=".75"/><path d="M30 46 Q50 24 70 46" fill="none" stroke="${c}" stroke-width=".8" opacity=".45"/>`][r];
  return `<div class="gen" style="--c:${c}"><svg viewBox="0 0 100 150" preserveAspectRatio="xMidYMid meet">${art}</svg><span>${esc(m.title)}</span></div>`;
}

function render(){
  const q=$('q').value.trim().toLowerCase(),s=$('sort').value;
  for(const t of['watched','later'])$('c-'+t).textContent=movies.filter(m=>m.list===t).length;
  let list=movies.filter(m=>m.list===tab&&(!q||(m.title+' '+(m.year||'')+' '+(m.note||'')).toLowerCase().includes(q)));
  const by={new:(a,b)=>(b.added||0)-(a.added||0),year:(a,b)=>(b.year||0)-(a.year||0),rate:(a,b)=>(b.rating||0)-(a.rating||0),abc:(a,b)=>a.title.localeCompare(b.title,'en')}[s];
  list.sort(by);
  const g=$('grid');
  if(!list.length){
    g.innerHTML=`<div class="empty"><h2>${q?'No such picture':tab==='watched'?'The house lights are up':'Coming attractions'}</h2><p>${q?'Try another title':tab==='watched'?'Tap “Add a picture” to put your first poster in the lobby':'Save the movies you want to see next'}</p></div>`;
    return;
  }
  g.innerHTML=list.map(m=>{
    const src=posterSrc(m);
    return `<article class="mv" data-id="${esc(m.id)}" tabindex="0"><div class="ps">${src?`<img src="${esc(src)}" alt="" loading="lazy">`:genPoster(m)}${m.year?`<span class="yr">${esc(m.year)}</span>`:''}${m.list==='watched'&&m.rating?`<span class="st">★ ${esc(m.rating)}</span>`:''}</div><h3>${esc(m.title)}</h3><p>${esc(m.list==='watched'?(fmtDate(m.date)||''):'On the list')}</p></article>`;
  }).join('');
}
function setTab(t){tab=t;for(const b of document.querySelectorAll('.tab'))b.setAttribute('aria-selected',b.dataset.t===t);render()}

/* dialog */
const DROP='<span>Tap to add<br>a poster</span>';
function stars(){ $('stars').innerHTML=[1,2,3,4,5].map(n=>`<button type="button" data-n="${n}" class="${n<=(form.rating||0)?'on':''}" aria-label="${n} of 5">★</button>`).join('') }
function seg(){for(const b of $('fList').children)b.setAttribute('aria-pressed',b.dataset.v===form.list);$('watchedOnly').hidden=form.list!=='watched'}
function drop(){const src=form.newPoster||posterSrc(form);$('drop').innerHTML=src?`<img src="${esc(src)}" alt="Poster">`:DROP}
function open(m){
  editing=m||null;
  form=m?{...m}:{list:tab,rating:0,date:today()};
  delete form.newPoster;
  $('fTitle').value=form.title||'';$('fYear').value=form.year||'';$('fNote').value=form.note||'';$('fDate').value=form.date||'';
  $('delBtn').hidden=!m;$('save').textContent=m?'Save':'Add';
  stars();seg();drop();$('dlg').showModal();
}
async function shrink(file){
  try{const img=await createImageBitmap(file),w=Math.min(400,img.width),h=Math.round(img.height*w/img.width),c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,0,0,w,h);return c.toDataURL('image/jpeg',.8)}
  catch(e){return await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(file)})}
}
async function takeFile(file){if(!file||!file.type.startsWith('image/'))return;form.newPoster=await shrink(file);drop()}

$('f').addEventListener('submit',async e=>{
  e.preventDefault();
  const title=$('fTitle').value.trim();if(!title)return;
  const m={...(editing||{}),id:editing?.id||('m'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)),title,year:$('fYear').value.replace(/\D/g,'').slice(0,4),note:$('fNote').value.trim(),list:form.list,rating:form.list==='watched'?(form.rating||0):0,date:form.list==='watched'?$('fDate').value:'',added:editing?.added||Date.now()};
  if(editing&&editing.list==='later'&&m.list==='watched'&&!m.date)m.date=today();
  if(form.newPoster){m.posterData=form.newPoster;delete m.poster}
  const i=movies.findIndex(x=>x.id===m.id);if(i>=0)movies[i]=m;else movies.push(m);
  $('dlg').close();if(m.list!==tab)setTab(m.list);else render();
  persist(m);
});
$('delBtn').onclick=()=>{
  const m=editing;if(!m)return;
  movies=movies.filter(x=>x.id!==m.id);lastDel=m;$('dlg').close();render();remove(m);
  flash('“'+m.title+'” deleted',true);
};
$('undo').onclick=()=>{if(!lastDel)return;movies.push(lastDel);persist(lastDel);lastDel=null;render();$('toast').classList.remove('on')};
function flash(msg,undo){$('tmsg').textContent=msg;$('undo').hidden=!undo;$('toast').classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>$('toast').classList.remove('on'),6000)}

$('cancel').onclick=()=>$('dlg').close();
$('stars').onclick=e=>{const n=+e.target.dataset.n;if(n){form.rating=form.rating===n?0:n;stars()}};
$('fList').onclick=e=>{const v=e.target.dataset.v;if(v){form.list=v;if(v==='watched'&&!$('fDate').value)$('fDate').value=today();seg()}};
$('drop').onclick=()=>$('file').click();
$('drop').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('file').click()}};
$('file').onchange=e=>{takeFile(e.target.files[0]);e.target.value=''};
$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('on')};
$('drop').ondragleave=()=>$('drop').classList.remove('on');
$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('on');takeFile(e.dataTransfer.files[0])};
$('dlg').addEventListener('paste',e=>{const it=[...e.clipboardData.items].find(i=>i.type.startsWith('image/'));if(it){e.preventDefault();takeFile(it.getAsFile())}});
$('fTitle').addEventListener('input',()=>{form.title=$('fTitle').value;if(!form.newPoster&&!posterSrc(form))drop()});

$('addBtn').onclick=()=>open();
for(const b of document.querySelectorAll('.tab'))b.onclick=()=>setTab(b.dataset.t);
$('q').oninput=render;$('sort').onchange=render;
$('grid').onclick=e=>{const a=e.target.closest('.mv');if(a)open(movies.find(m=>m.id===a.dataset.id))};
$('grid').onkeydown=e=>{if(e.key==='Enter'){const a=e.target.closest('.mv');if(a)open(movies.find(m=>m.id===a.dataset.id))}};

/* backup */
$('exp').onclick=async()=>{
  const name='movie-diary-'+today()+'.json',file=new File([JSON.stringify({app:'movie-diary',v:1,movies})],name,{type:'application/json'});
  if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:name});return}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
$('imp').onclick=()=>$('impFile').click();
$('impFile').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
    const d=JSON.parse(await f.text()),list=(Array.isArray(d)?d:d.movies||[]).filter(m=>m&&m.id&&m.title);
    if(!list.length){flash('That file has no movies in it');return}
    await putMany(list);const ids=new Set(list.map(m=>m.id));movies=movies.filter(m=>!ids.has(m.id)).concat(list);render();
    flash('Restored '+list.length+' movies');
  }catch(err){flash('Couldn’t read that backup file')}
};

/* start */
(async()=>{
  try{
    movies=await getAll();
    if(!movies.length&&!localStorage.getItem('md.seeded')){
      const[r,p,q]=await Promise.all([fetch('movies.json',{cache:'no-store'}),fetch('posters.json'),fetch('kposters.json')]);movies=await r.json();localStorage.setItem('md.titles','3');localStorage.setItem('md.kp','1');const P=Object.assign(p.ok?await p.json():{},q.ok?await q.json():{});for(const m of movies)if(m.poster&&P[m.poster]){m.posterData=P[m.poster];delete m.poster}await putMany(movies);localStorage.setItem('md.seeded','1');
    }
    if(localStorage.getItem('md.titles')!=='3'){
      try{const r=await fetch('movies.json',{cache:'no-store'});if(r.ok){const src=new Map((await r.json()).map(x=>[x.id,x]));const up=[];
        for(const m of movies){const x=src.get(m.id);if(!x)continue;let ch=0;
          if(m.title!==x.title||(m.note||'')!==(x.note||'')){m.title=x.title;m.note=x.note||'';ch=1}
          if(x.list==='watched'&&m.list!=='watched'){m.list='watched';ch=1}
          if(ch)up.push(m)}
        if(up.length)await putMany(up);localStorage.setItem('md.titles','3')}}catch(e){}
    }
    if(!localStorage.getItem('md.kp')){
      try{const[r,q]=await Promise.all([fetch('movies.json',{cache:'no-store'}),fetch('kposters.json')]);if(r.ok){const src=await r.json(),P=q.ok?await q.json():{},have=new Map(movies.map(m=>[m.id,m])),up=[];
        for(const x of src){const m=have.get(x.id);
          if(!m){if(!x.id.startsWith('k'))continue;const n={...x};if(n.poster&&P[n.poster]){n.posterData=P[n.poster];delete n.poster}movies.push(n);up.push(n)}
          else if(x.list==='watched'&&x.date&&m.list!=='watched'){m.list='watched';m.date=m.date||x.date;if(!m.rating)m.rating=x.rating;up.push(m)}}
        if(up.length)await putMany(up);localStorage.setItem('md.kp','1')}}catch(e){}
    }
    { // films added to movies.json after an install reach the installed app; films deleted here don't come back
      const B=+localStorage.getItem('md.sync')||1797950000000;
      try{const r=await fetch('movies.json',{cache:'no-cache'});if(r.ok){const src=await r.json(),have=new Set(movies.map(m=>m.id)),up=[];let mx=B;
        for(const x of src){const a=Math.max(x.added||0,x.updated||0);if(a>mx)mx=a;if(a<=B)continue;const m=movies.find(y=>y.id===x.id);if(!m){const n={...x};delete n.poster;delete n.updated;movies.push(n);up.push(n)}else if((x.updated||0)>B){let ch=0;if(x.list==='watched'&&m.list!=='watched'){m.list='watched';ch=1}if(x.posterData&&(!m.posterData||(x.pv||0)>(m.pv||0))){m.posterData=x.posterData;m.pv=x.pv||0;ch=1}if(ch)up.push(m)}}
        if(up.length)await putMany(up);localStorage.setItem('md.sync',String(mx))}}catch(e){}
    }
    if((+localStorage.getItem('md.pv')||0)<1){ // original-language posters replace the old ones
      try{const rs=await Promise.all(['new1posters.json','new2posters.json'].map(f=>fetch(f,{cache:'no-cache'})));if(rs.every(r=>r.ok)){const N=Object.assign({},...await Promise.all(rs.map(r=>r.json()))),up=[];
        for(const m of movies)if(N[m.id]){m.posterData=N[m.id];delete m.poster;up.push(m)}
        if(up.length)await putMany(up);localStorage.setItem('md.pv','1')}}catch(e){}
    }
    navigator.storage?.persist?.().catch(()=>{});
    $('note').textContent='Your movies are saved on this device. Save a backup now and then to keep them safe.';
  }catch(e){$('note').textContent='Couldn’t open storage: '+(e.message||e)}
  if(!movies.some(m=>m.list==='later')&&movies.some(m=>m.list==='watched'))setTab('watched');else render();
})();

if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{})})}).catch(()=>{});
}
