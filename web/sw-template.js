// Cache only the exact static build. Login pages, redirects, profile data and
// other site routes never become offline entries.
const tag='@@VERSION@@';
const name='hanink-shell-'+tag;
const shell=new URL('./Hangeulit_Offline.html',self.location.href).href;
const scope=new URL(self.registration.scope);
self.addEventListener('install',e=>e.waitUntil((async()=>{
  // Plain-text asset keeps the packaged offline copy byte-identical across hosts.
  const r=await fetch(new URL('./offline-shell.txt',self.location.href),{cache:'reload',credentials:'same-origin'});
  if(!r.ok||r.type!=='basic'||new URL(r.url).origin!==scope.origin)throw Error('Unexpected response');
  const bytes=await r.arrayBuffer();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if(hash!=='@@HASH@@')throw Error('Static build unavailable');
  const cache=await caches.open(name);
  await cache.put(shell,new Response(bytes,{headers:{'Content-Type':'text/html;charset=utf-8','X-Hangeulit':tag,'X-Content-Type-Options':'nosniff'}}));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(k=>k.startsWith('hanink-shell-')&&k!==name).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET'||url.origin!==scope.origin||e.request.mode!=='navigate')return;
  if(![scope.pathname,scope.pathname+'index.html',scope.pathname+'Hangeulit_Offline.html'].includes(url.pathname))return;
  e.respondWith(fetch(e.request).catch(async error=>{
    const saved=await (await caches.open(name)).match(shell);
    if(saved)return saved;
    throw error;
  }));
});
