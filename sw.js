const BUILD=7;
const CACHE='voice-calc-v'+BUILD;
const base=self.registration.scope;
const absolute=p=>new URL(p,base).href;
const tagged=['style.css','calc.js','app.js'].map(p=>p+'?v='+BUILD);
const files=['index.html',...tagged,'manifest.webmanifest','icon-192.png','icon-512.png'];
const indexURL=absolute('index.html');
function isIndexOfBuild(html){return html.includes('<meta name="voice-calc-build" content="'+BUILD+'">')}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 // Fetch and verify the entire shell before activation; no partially updated build.
 const version=await fetch(absolute('version.json?install='+Date.now()),{cache:'no-store'});
 if(!version.ok||(await version.json()).build!==BUILD)throw Error('Deployment not ready');
 const responses=await Promise.all(files.map(async path=>{
  const url=absolute(path);const res=await fetch(url,{cache:'reload'});
  if(!res.ok)throw Error('Missing '+path);
  if(path==='index.html'&&!isIndexOfBuild(await res.clone().text()))throw Error('HTML build mismatch');
  if(tagged.includes(path)&&!(await res.clone().text()).startsWith('/* voice-calc-build:'+BUILD+' */'))throw Error('Asset build mismatch');
  return [url,res];
 }));
 const cache=await caches.open(CACHE);
 await Promise.all(responses.map(([url,res])=>cache.put(url,res)));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await Promise.all((await caches.keys()).filter(k=>/^voice-calc-v\d+$/.test(k)&&k!==CACHE).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('message',e=>{
 if(e.data?.type==='GET_BUILD')e.ports[0]?.postMessage({build:BUILD});
});
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||!u.href.startsWith(base))return;
 if(u.pathname===new URL(absolute('version.json')).pathname){
  e.respondWith(fetch(r,{cache:'no-store'}));return;
 }
 if(r.mode==='navigate'&&(u.pathname===new URL(base).pathname||u.pathname===new URL(indexURL).pathname)){
  e.respondWith((async()=>{
   // Serve the verified shell of the active worker. A newer one activates atomically.
   const cache=await caches.open(CACHE);
   const shell=await cache.match(indexURL);
   if(shell)return shell;
   return fetch(r,{cache:'no-store'});
  })());return;
 }
 if(tagged.some(p=>absolute(p)===u.href)||files.some(p=>absolute(p)===u.href)){
  e.respondWith(caches.open(CACHE).then(c=>c.match(r)).then(hit=>hit||fetch(r)));return;
 }
 // Requests for other revisions or cache-busting URLs never get a stale response.
 e.respondWith(fetch(r));
});
