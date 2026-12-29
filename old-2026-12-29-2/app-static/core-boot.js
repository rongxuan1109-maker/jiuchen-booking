/* ============ 綁定 & 啟動 ============ */
$('loginBtn').addEventListener('click',doLogin);
applyTheme();
$('refreshBtn').addEventListener('click',doRefresh);
$('fab').addEventListener('click',()=>openNew(fmtDate(curDate),''));
document.querySelectorAll('.tab').forEach(t=>t.addEventListener('click',()=>switchTab(t.dataset.tab)));
window.addEventListener('load',()=>{ if(!window.PREVIEW_MODE&&'serviceWorker' in navigator&&!/app2\.html/.test(location.pathname)){ navigator.serviceWorker.register('sw.js').catch(()=>{}); } });
tryEnter();
