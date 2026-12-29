// 九辰後台 App — Service Worker（外殼快取，讓 App 秒開；有網路時背景更新）
// ★ 這個檔由「組包.py」產生：每次上線 CACHE 換新號碼，九辰自己的舊快取在啟用時清掉（同網域別的系統，例如佐升 App 的不碰）。
const CACHE='jiuchen-app-v61';
// 手機 App 開起來要用到的每一個檔。樣式與程式的 ?v= 是檔案內容的指紋：內容一變、網址就變，不會新舊混用。
const SHELL=[
  'app.html',
  'manifest.webmanifest',
  'icons/logo-mark.png',
  'app-static/style.css?v=0a013b08bd',
  'app-static/core-early.js?v=98fce031d6',
  'app-static/core.js?v=9a3de00ec8',
  'app-static/pad.js?v=1296af9cd7',
  'app-static/ui.js?v=8e14f41d6b',
  'app-static/view-calendar.js?v=73a0939293',
  'app-static/view-sheets.js?v=8da1d18fa5',
  'app-static/view-forms.js?v=171ae3b332',
  'app-static/view-board.js?v=942e6a79e0',
  'app-static/view-pages.js?v=25ab905f09',
  'app-static/core-boot.js?v=398f79762b'
];

self.addEventListener('install',e=>{
  self.skipWaiting();
  // no-store：直接跟伺服器拿，不吃 GitHub Pages 的 10 分鐘暫存。
  // 少拿到任何一個檔就算安裝失敗、繼續用舊版，不會出現「一半新、一半舊」。
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'no-store'})))));
});

self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('jiuchen-app-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET') return;                       // 只快取 GET
  const url=new URL(req.url);
  // Supabase API / 認證：一律走網路（不可快取即時資料）
  if(url.hostname.endsWith('supabase.co')) return;
  const own=url.origin===location.origin;
  // 後台自己的樣式與程式（帶內容指紋）：同一個網址內容永遠一樣 → 有存過就直接用
  if(own&&/\/(admin|app)-static\//.test(url.pathname)&&url.searchParams.has('v')){
    e.respondWith(caches.open(CACHE).then(async cache=>{
      const cached=await cache.match(req); if(cached) return cached;
      const res=await fetch(req); if(res.status===200) cache.put(req,res.clone()); return res;
    }));
    return;
  }
  // 其他（頁面、圖示、CDN）：stale-while-revalidate（先給快取、背景更新），跟原本一樣
  // 自家檔案帶 no-store：不讓瀏覽器的 10 分鐘暫存卡住舊版（上線與退回時都要靠這個）
  const opts=own?{cache:'no-store'}:{};
  e.respondWith(
    caches.open(CACHE).then(async cache=>{
      const cached=await cache.match(req);
      const network=fetch(req,opts).then(res=>{ if(res&&res.status===200) cache.put(req,res.clone()); return res; }).catch(()=>cached);
      return cached||network;
    })
  );
});
