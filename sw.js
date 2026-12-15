// Rahl service worker (template: VERSION and CORE are filled in by the build)
// - app shell: network-first for page navigations (a deploy shows on the next open), cache fallback offline
// - static data (Quran text, font, libraries): cache-first, precached with cache:'reload' so a stale HTTP cache is never frozen in
// - tafsir: cached on first use
// - recitations: served from the audio cache when the user downloaded the surah
const VERSION="1.1.0-1334d6ee40"; // replaced at build time (vite.config.ts)
const NAMES=["rahlstg-shell-","rahlstg-data-v1","rahlstg-audio-v1"]; // [shell prefix, data cache, audio cache] — filled in by the build per environment
const SHELL=NAMES[0]+VERSION, DATA=NAMES[1], AUDIO=NAMES[2];
const CORE=["./","apple-touch-icon.png","assets/amiri-arabic-400-normal-C_1DQziU.woff","assets/amiri-arabic-400-normal-D0NIBXga.woff2","assets/amiri-arabic-700-normal-D8FrblyB.woff2","assets/amiri-arabic-700-normal-dUd6sHq-.woff","assets/amiri-latin-400-normal-Bv6IM0kz.woff","assets/amiri-latin-400-normal-Czk41Rjn.woff2","assets/amiri-latin-700-normal-BH9dHmOv.woff","assets/amiri-latin-700-normal-DIjoEGk6.woff2","assets/ibm-plex-sans-arabic-arabic-400-normal-CyU-ddYS.woff2","assets/ibm-plex-sans-arabic-arabic-400-normal-EA1o-u_Q.woff","assets/ibm-plex-sans-arabic-arabic-500-normal-C4MQITzh.woff2","assets/ibm-plex-sans-arabic-arabic-500-normal-DPXcppbm.woff","assets/ibm-plex-sans-arabic-arabic-600-normal-0pRdybE_.woff2","assets/ibm-plex-sans-arabic-arabic-600-normal-MJZ0liF5.woff","assets/ibm-plex-sans-arabic-arabic-700-normal-9rXc6cUL.woff","assets/ibm-plex-sans-arabic-arabic-700-normal-DrtBj6UE.woff2","assets/ibm-plex-sans-arabic-latin-400-normal-Bo5KPYvw.woff2","assets/ibm-plex-sans-arabic-latin-400-normal-CFZh1unN.woff","assets/ibm-plex-sans-arabic-latin-600-normal-Dk5eISD_.woff","assets/ibm-plex-sans-arabic-latin-600-normal-KrqB56Mw.woff2","assets/index-CVAF4w8l.css","assets/index-DEjnmqKX.js","assets/inter-latin-400-normal-C38fXH4l.woff2","assets/inter-latin-400-normal-CyCys3Eg.woff","assets/inter-latin-600-normal-CiBQ2DWP.woff","assets/inter-latin-600-normal-LgqL8muc.woff2","favicon-32.png","favicon.ico","hafs.ttf","icon-192.png","icon-512.png","icon-maskable-192.png","icon-maskable-512.png","imla.json","index.html","lib/591.supabase.js","lib/adhan.min.js","lib/supabase.min.js","manifest.json","quran.json"]; // replaced at build time with every built file except tafsir
// Install only a consistent set: a CDN may still serve the previous index.html for minutes after a deploy. If the page
// just fetched references files that are not in this build, give up now (the current version stays intact) and let the
// browser retry on a later launch, instead of activating a cache whose page cannot load.
const refsOf=html=>[...html.matchAll(/(?:src|href)="(?:\.\/)?(assets\/[^"]+)"/g)].map(m=>m[1]);
self.addEventListener('install',e=>{e.waitUntil((async()=>{
  // check the page first, so a stale page never lands in a cache, even briefly
  for(const k of ['index.html','./']){const r=await fetch(new Request(k,{cache:'reload'}));const miss=r.ok?refsOf(await r.text()).filter(a=>!CORE.includes(a)):['(missing '+k+')'];
    if(miss.length)throw new Error('stale '+k+': '+miss.join(','))}
  const c=await caches.open(SHELL);
  await c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})));
  for(const k of ['index.html','./']){const r=await c.match(k);const miss=r?refsOf(await r.text()).filter(a=>!CORE.includes(a)):['(missing '+k+')'];
    if(miss.length){await caches.delete(SHELL);throw new Error('stale '+k+': '+miss.join(','))}}
  await self.skipWaiting()})())});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>(NAMES[0]==='rahl-shell-'?(k.startsWith('rahl-shell-')||k.startsWith('noor-shell')):k.startsWith(NAMES[0]))&&k!==SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
const put=(cache,req,res)=>{if(res&&res.ok)caches.open(cache).then(c=>c.put(req,res)).catch(()=>{});};
self.addEventListener('fetch',e=>{
  const req=e.request,u=new URL(req.url);
  if(u.hostname==='everyayah.com'){e.respondWith(caches.open(AUDIO).then(c=>c.match(req.url)).then(r=>r||fetch(req)));return}
  if(req.method!=='GET')return;
  if(req.mode==='navigate'){e.respondWith(fetch(req.url,{cache:'no-cache',credentials:'same-origin'}).then(r=>{if(!r.ok)return r;return r.clone().text().then(h=>{if(!refsOf(h).some(a=>!CORE.includes(a))){put(SHELL,'index.html',r.clone());return r}
    // page from another build (stale CDN, or a newer deploy this worker does not know yet): serve our own consistent copy
    return caches.match('index.html',{ignoreSearch:true}).then(own=>own||r)})}).catch(()=>caches.match('index.html',{ignoreSearch:true})));return}
  if(u.origin===location.origin&&u.pathname.includes('/t/')){e.respondWith(caches.open(DATA).then(async c=>{const hit=await c.match(req);if(hit)return hit;const r=await fetch(req);if(r.ok)c.put(req,r.clone());return r}));return}
  if(u.origin===location.origin){e.respondWith(caches.match(req,{ignoreSearch:true}).then(hit=>hit||fetch(req).then(r=>{put(SHELL,req,r.clone());return r})));return}
  if(u.hostname.endsWith('gstatic.com')||u.hostname.endsWith('googleapis.com')){e.respondWith(caches.match(req).then(hit=>hit||fetch(req).then(r=>{put(SHELL,req,r.clone());return r})))}
});
