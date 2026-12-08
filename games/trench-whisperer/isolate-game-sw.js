self.addEventListener("install", event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event=>{
  const req=event.request;
  // Model/CDN and local data reads keep native streaming and HTTP cache semantics.
  if(req.mode!=="navigate" && req.destination!=="worker" && req.destination!=="sharedworker")return;
  if(!req.url.startsWith(self.registration.scope))return;
  event.respondWith((async()=>{
    const response=await fetch(req);
    const headers=new Headers(response.headers);
    headers.set("Cross-Origin-Opener-Policy","same-origin");
    headers.set("Cross-Origin-Embedder-Policy","require-corp");
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  })());
});
