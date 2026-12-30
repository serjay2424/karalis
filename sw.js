const CACHE="karalis-demo-v16-5-prices";
const scope=self.registration.scope;
self.addEventListener("install",event=>event.waitUntil(
  caches.open(CACHE).then(cache=>cache.addAll([new Request(scope, {cache:"reload"}),"./manifest.webmanifest","./icon-192.png","./icon-512.png","./static/hero-mobile.webp"]))
));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())
    if(name.startsWith("karalis-demo-")&&name!==CACHE)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
  const req=event.request;
  if(req.method!=="GET"||!req.url.startsWith(scope))return;
  const path=req.url.slice(scope.length).split("?")[0];
  const home=path===""||path==="index.html";
  if(!home&&!/^(static\/(\d+(-small)?|hero(-mobile)?|about)\.webp|icon-(192|512)\.png|manifest\.webmanifest)$/.test(path))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const key=home?scope:req.url;
    const cached=await cache.match(key);
    if(!home&&cached)return cached;
    try{
      const response=await fetch(req,home?{cache:"no-cache"}:{});
      if(response.ok&&!response.redirected)await cache.put(key,response.clone()).catch(()=>{});
      return response;
    }catch(err){
      if(cached)return cached;
      if(path==="static/hero.webp")return cache.match(scope+"static/hero-mobile.webp");
      if(path.endsWith(".webp"))return cache.match(scope+"icon-192.png");
      throw err;
    }
  })());
});
self.addEventListener("message",event=>{
  if(event.data==="activate-update")event.waitUntil(self.skipWaiting());
});
