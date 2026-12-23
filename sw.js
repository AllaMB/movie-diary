const C='movie-diary-v10';
const CORE=['./','index.html','app.js','manifest.json','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(CORE.map(p=>fetch(p,{cache:'no-cache'}).then(res=>res.ok&&c.put(p,res))))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{
  const old=(await caches.keys()).filter(k=>k!==C);
  await Promise.all(old.map(k=>caches.delete(k)));
  await self.clients.claim();
  // an older version was running: reload open windows so they switch to the new code right away
  if(old.length)for(const c of await self.clients.matchAll({type:'window'}))c.navigate(c.url).catch(()=>{});
})())});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);if(/(posters|movies)\.json$/.test(u.pathname))return;if(u.origin!==location.origin&&!/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))return;
  const code=u.origin===location.origin&&(r.mode==='navigate'||/(\/|\.html|\.js|manifest\.json)$/.test(u.pathname));
  if(code){
    // the app's own code: always try the network first (skipping the browser's 10-minute cache), fall back to the saved copy offline
    e.respondWith(caches.open(C).then(async c=>{
      try{const res=await fetch(u.href,{cache:'no-cache'});if(res.ok)c.put(r.mode==='navigate'?'./':u.pathname,res.clone());return res}
      catch(err){return (await c.match(r,{ignoreSearch:true}))||(await c.match('./'))||Response.error()}
    }));
    return;
  }
  e.respondWith(caches.open(C).then(async c=>{
    const hit=await c.match(r,{ignoreSearch:u.origin===location.origin});
    const net=fetch(r).then(res=>{if(res.ok||res.type==='opaque')c.put(r,res.clone());return res}).catch(()=>hit);
    if(hit){e.waitUntil(net);return hit}
    return net;
  }));
});
