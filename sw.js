const C="pde-v6.6.1";
const CORE=["/","/materias/","/professores/","/offline/","/sobre/","/acessibilidade/","/mapa/","/assets/v5.css?v=6.6","/assets/v5.js?v=6.6","/assets/icon.svg?v=6.6","/assets/icon-192.png?v=6.6","/assets/icon-512.png?v=6.6","/manifest.webmanifest"];
const PUBLICO=/^\/(materias|professores|extras)\/[^/]+\/$/;
const ASSET_OK=/^\/assets\/(v5\.(css|js)|icon[^/]*\.(png|svg))$/;
function publico(path){return CORE.indexOf(path)>-1||PUBLICO.test(path);}
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);
if(e.request.method!=="GET"||u.origin!==location.origin)return;
if(e.request.mode==="navigate"){
  if(!publico(u.pathname))return; // login/privado: só rede, nunca cache
  e.respondWith(fetch(e.request).then(r=>{
    if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(u.pathname,cp));}return r;
  }).catch(()=>caches.match(u.pathname).then(r=>r||caches.match("/offline/")).then(r=>r||caches.match("/"))));return;}
if(!(ASSET_OK.test(u.pathname)||u.pathname==="/manifest.webmanifest"))return;
e.respondWith(caches.match(e.request).then(hit=>{
  const rede=fetch(e.request).then(n=>{if(n.ok){const cp=n.clone();caches.open(C).then(c=>c.put(e.request,cp));}return n;});
  return hit||rede;
}));});
self.addEventListener("notificationclick",e=>{e.notification.close();
  e.waitUntil(clients.matchAll({type:"window"}).then(cs=>{
    for(const c of cs){if("focus" in c)return c.focus();}
    return clients.openWindow("/#aulas-da-semana");}));});