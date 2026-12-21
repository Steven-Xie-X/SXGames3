const CACHE='fishing-v5';
const ASSETS=['./Fishing.html','./fishing-config.js','./supabase-client.js','./offline-bank.js','./fishing-icon.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('fishing-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.pathname.startsWith(new URL('./',self.location.href).pathname))return;e.respondWith(fetch(e.request).then(r=>{if(r.ok&&ASSETS.some(a=>new URL(a,self.location.href).pathname===u.pathname)){const copy=r.clone();caches.open(CACHE).then(c=>c.put(new Request(u.origin+u.pathname),copy));}return r;}).catch(()=>caches.match(new Request(u.origin+u.pathname))));});
