const C="pde-v6.5";
const CORE=["/","/materias/","/professores/","/conta/","/offline/","/sala/","/sala/professor/","/sala/aluno/","/professor/","/tarefa/","/trilha/","/assets/v5.css?v=6.5","/assets/v5.js?v=6.5","/assets/icon.svg?v=6.5","/assets/icon-192.png?v=6.5","/assets/icon-512.png?v=6.5","/manifest.webmanifest"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);
if(e.request.method!=="GET"||u.origin!==location.origin)return;
if(u.pathname==="/videos-data.js")return; // pesado: só online, fora da casca
if(e.request.mode==="navigate"){e.respondWith(fetch(e.request).then(r=>{
  if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(u.pathname,cp));}return r;
}).catch(()=>caches.match(u.pathname).then(r=>r||caches.match("/offline/")).then(r=>r||caches.match("/"))));return;}
e.respondWith(caches.match(e.request).then(hit=>{
  const rede=fetch(e.request).then(n=>{if(n.ok){const cp=n.clone();caches.open(C).then(c=>c.put(e.request,cp));}return n;});
  return hit||rede;
}));});
self.addEventListener("notificationclick",e=>{e.notification.close();
  e.waitUntil(clients.matchAll({type:"window"}).then(cs=>{
    for(const c of cs){if("focus" in c)return c.focus();}
    return clients.openWindow("/#aulas-da-semana");}));});