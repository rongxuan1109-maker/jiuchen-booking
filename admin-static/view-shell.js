/* 九辰後台・外殼:登入、上方列、換頁、搜尋、治療師籤、統計、深色、提示、彈窗開關。
   ★最後載入:檔尾有開機動作,會用到前面所有檔。畫面只用 style.css 的 class 與 UI 小元件。 */

function _enterApp(){ boardStart();
  document.getElementById('loginScreen').hidden=true;
  document.getElementById('appBody').hidden=false;
  document.getElementById('mainContent').innerHTML=UI.loading('載入中');
  loadData();
  setTimeout(()=>{if(!patients.length)loadPatients();},2500);   // 空檔先抓病人名單,第一次搜尋就不用等
}
function _showLogin(){ document.getElementById('boardPanel').hidden=true;
  document.getElementById('loginScreen').hidden=false;
  document.getElementById('appBody').hidden=true;
}
async function doLogin(){
  const pwd = document.getElementById('loginPwd').value;
  const errEl = document.getElementById('loginErr');
  errEl.textContent = '登入中…';
  try{
    const { error } = await sb.auth.signInWithPassword({ email: ADMIN_EMAIL, password: pwd });
    if(error){
      errEl.textContent = '密碼錯誤，請再試一次';
      document.getElementById('loginPwd').value = '';
      document.getElementById('loginPwd').focus();
      return;
    }
    sessionStorage.setItem('admin_auth','1');
    errEl.textContent = '';
    _enterApp();
  }catch(e){
    errEl.textContent = '連線異常，請稍後再試';
  }
}
async function doLogout(){
  try{ await sb.auth.signOut(); }catch(e){}
  sessionStorage.removeItem('admin_auth');
  location.reload();
}

/* ── 深色模式(記在這台電腦)── */
function applyTheme(){
  const dark=localStorage.getItem('admin_theme')==='dark';
  document.body.classList.toggle('dark',dark);
  document.documentElement.classList.toggle('dark',dark);
  const b=document.getElementById('themeToggle'); if(b)b.innerHTML=UI.icon(dark?'sun':'moon')+'<span>'+(dark?'淺色模式':'深色模式')+'</span>';
}
function toggleTheme(){
  const dark=localStorage.getItem('admin_theme')==='dark';
  localStorage.setItem('admin_theme', dark?'light':'dark');
  applyTheme();
}
UI.fill();
applyTheme();
// 延後到整段程式都定義好再跑
setTimeout(function(){
  loadStatColor();                                  // 統計框顏色記憶
  if(localStorage.getItem('miniCollapsed')===''){   // 小日曆收合還原(見下面 toggleMiniPanel 的說明)
    const g=document.getElementById('calGrid'); if(g)g.classList.remove('mini-collapsed');
  }
},0);
// 手機初次載入版面有時沒算準 → 載入與旋轉後自動重排校正
function relayoutSoon(){ if(window.innerWidth<=640 && typeof render==='function' && sessionStorage.getItem('admin_auth')==='1'){ setTimeout(()=>{try{render();}catch(e){}},120); setTimeout(()=>{try{render();}catch(e){}},450); } }
window.addEventListener('load', relayoutSoon);
window.addEventListener('orientationchange', ()=>setTimeout(relayoutSoon,200));

/* ── 提示訊息:全系統只有這一個 ── */
/* 提示訊息。存預約成功時 core 會多帶 {rows:資料庫回傳的那幾格, edit, card:那張表單}:改成螢幕中間的確認卡(內容取自回傳的那一筆)+「看這一天」;
   表單這時還開著(鎖住),確認卡關掉時才一起關(要關的是「當初那張」:中途已經換成別張就不動) */
function showToast(msg,o){
  if(o&&o.sticky){ UI.confirmCard({title:o.title||'請注意',text:msg,sticky:true,icon:'alert'}); return; }   // 出了事要人看到才行的:螢幕中間的卡,不會自己消失,要按「關閉」
  const t=o&&o.rows&&therapists.find(x=>x.id===(o.rows[0]||{}).therapist_id), sv=o&&o.rows?UI.savedText({rows:o.rows,edit:o.edit,who:t?t.name:'不指定'}):null;
  if(!sv){ if(o&&o.card)_closeIfSame(o.card); UI.toast(msg); return; }   // 存好了但資料庫沒回傳那幾格:沒東西可以寫在確認卡上,照舊關表單+提示條(表單留著會被再按一次)
  _savedCard=o.card||null;
  UI.confirmCard({title:msg,text:sv.text,ms:8000,onClose:()=>{ _savedCard=null; _closeIfSame(o.card); },action:{label:'看這一天',run:()=>viewSaved(sv.date,sv.id,sv.th)}});
}
/* 看這一天:跳到那天的日檢視(在病人頁就先切回日曆;只看某位治療師而這筆不是他的→回到全部),那筆色塊捲進畫面、閃兩下 */
function viewSaved(ds,id,th){
  if(curThId!==0&&curThId!==th)curThId=0;
  _goDate(ds); curView='day'; _markView();
  if(curPage!=='calendar')setPage('calendar'); else loadData();
  let n=0; const tick=()=>{ const b=document.querySelector('#day-scroll .appt-block[data-id="'+id+'"]');
    if(b&&fmtDate(curDate)===ds){ b.scrollIntoView({block:'center'}); b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); setTimeout(()=>{const x=document.querySelector('#day-scroll .appt-block[data-id="'+id+'"]'); if(x&&!x.classList.contains('flash'))x.classList.add('flash');},400); return; }   // 資料重新載入會重畫一次,閃到一半被換掉就補一次
    if(++n<40)setTimeout(tick,100); };
  setTimeout(tick,60);
}

/* ── 換頁:日曆 / 病人 ── */
function setPage(page){
  curPage = page;
  _loadSeq++;_navPending=false;_setBusy(false);   // 換頁→還在等的日期載入作廢
  const calActive = page==='calendar';
  document.body.classList.toggle('page-cal', calActive);
  document.getElementById('btnCalPage').className=calActive?'on':'';
  document.getElementById('btnPatientsPage').className=calActive?'':'on';
  ['miniCalPanel'].forEach(id=>{const el=document.getElementById(id); if(el)el.hidden=!calActive;});   // 治療師籤與排班兩頁都在(跟原本一樣)
  document.getElementById('calGrid').className=calActive?'cols':'cols no-side';   // 病人頁不放左邊的小日曆
  closeStatPalette();
  if(page==='patients') renderPatients();
  else loadData();
}

/* ── 上方搜尋:打字找病人 → 點了跳到病人頁 ── */
/* 【保留·入口已拿掉】榮軒 2026-12-26:頂端的搜尋欄拿掉(找病人到「病人」頁);裝回來的做法:拿掉 admin.html #dateBarCenter 的 hidden。toolbarSearchInput、tbBlur、tbPickPatient 照舊可用 */
let _tbSeq=0;
function _tbBox(){ return document.getElementById('toolbarSearchResults'); }
function tbBlur(){ setTimeout(()=>{const b=_tbBox(); if(b)_tbShow(b,false);},200); }
async function toolbarSearchInput(q){
  q=(q||'').trim();
  const my=++_tbSeq;            // 只有最後一次打的字能改畫面
  const box=_tbBox();
  if(!box)return;
  if(!q){_tbShow(box,false);box.innerHTML='';return;}
  if(!patients.length){
    box.innerHTML='<div class="drop-empty">載入中…</div>';_tbShow(box,true);
    await loadPatients(); if(my!==_tbSeq)return;
  }
  // 來訪統計(右邊的「幾天前」)較慢→名單先出來,統計到了再補上
  if(!_pvReady())loadPatientVisits().then(()=>{ if(my===_tbSeq&&_pvReady()&&!box.hidden)_tbDraw(box,q); });
  _tbDraw(box,q);
}
function _tbDraw(box,q){
  const ql=q.toLowerCase();
  const matches=patients.filter(p=>(p.name&&p.name.toLowerCase().includes(ql))||(p.phone&&p.phone.indexOf(q)>=0)).slice(0,8);
  if(!matches.length){
    box.innerHTML='<div class="drop-empty">找不到符合的病人</div>';
    _tbShow(box,true);return;
  }
  box.innerHTML=matches.map(p=>{
    const v=patientVisitInfo(p);
    return `<button type="button" class="drop-i" onmousedown="tbPickPatient(${p.id})">${UI.face(p.name)}
      <span class="grow"><b>${esc(p.name)}</b><small>${esc(p.phone||'無電話')}</small></span>
      ${v?UI.tag(relTime(v.last),'',{color:relColor(v.last)}):`<small class="muted">${_pvReady()?'尚無就診':''}</small>`}
    </button>`;
  }).join('');
  _tbShow(box,true);
}
function _tbShow(box,on){ box.hidden=!on; box.style.display=on?'block':''; }   // 藏/顯示靠 hidden;style.display 是給考卷看的記號(六支的 2、3 號用它判斷清單開了沒),不要拿掉
function tbPickPatient(id){
  const box=_tbBox(); if(box)_tbShow(box,false);
  const inp=document.getElementById('toolbarSearch');if(inp)inp.value='';
  _tbSeq++;
  const p=patients.find(x=>x.id===id);
  if(p)trkOpenPatient(p);       // 開病人頁並選中這位(在 view-patients.js)
}

// 等資料時的立即回饋:先換日期標題與小日曆選中,舊內容淡掉且點不到(不會把舊資料當成新日期的)
function _setBusy(on){
  ['mainContent','statsRow','day-sidebar'].forEach(id=>{const el=document.getElementById(id);if(el)el.classList.toggle('is-busy',on);});
}
function _showPending(){ if(!therapists.length)return; renderDateLabel();renderMiniCal(true);_setBusy(true); }

/* ── 治療師籤(只看某一位)+ 排班 ── */
/* 上方那排只放「現在看的範圍有上班」的治療師(榮軒 2026-12-27):日=那天的星期有班;週、月=一週裡任何一天有班(班表是照星期排的)。
   班表=core.js 的 schedules/customSlots(跟排班視窗同一份,用 _seEff 判斷);開機時這裡叫一次現有的 loadSchedules() 去讀。
   沒班但那個範圍有預約/休診/記事的人照樣顯示;現在選中的那位一定顯示;班表還沒讀到或讀不到→全部顯示。只管這一排,別處的治療師名單不變 */
let _thSchedAsked=false, _thOff=0;   // _thOff=現在選中、但這個範圍沒班也沒預約的那一位(清單上註明)
function _thShown(){
  if(!_thSchedAsked&&therapists.length){ _thSchedAsked=true; Promise.resolve().then(loadSchedules).catch(()=>{}); }   // 讀完會自己重畫(見下面「班表一變就重畫」)
  _thOff=0;
  if(!Object.keys(schedules||{}).length) return therapists;
  let a=curDate,b=curDate;
  if(curView==='week'){ a=getWeekStart(curDate); b=new Date(a); b.setDate(a.getDate()+6); }
  else if(curView==='month'){ a=new Date(curDate.getFullYear(),curDate.getMonth(),1); b=new Date(curDate.getFullYear(),curDate.getMonth()+1,0); }
  const A=fmtDate(a), Z=fmtDate(b), wds=curView==='day'?[String(curDate.getDay())]:['0','1','2','3','4','5','6'];
  const busy=new Set(appointments.filter(x=>x.therapist_id!=null&&x.appointment_date>=A&&x.appointment_date<=Z&&(x.status!=='cancelled'||isMemo(x))).map(x=>x.therapist_id));
  const on=t=>busy.has(t.id)||wds.some(w=>_seEff(t.id,w).length);
  return therapists.filter(t=>{ if(on(t))return true; if(t.id===curThId){_thOff=t.id;return true;} return false; });
}
/* 這一排的字用代號(thCodeRaw,跟預約色塊開頭同一個來源),全名放滑鼠提示;別處的治療師名單維持全名 */
function renderThTabs(){
  const cur=therapists.find(t=>t.id===curThId), list=_thShown(), off={day:'這天沒班',week:'這週沒班',month:'這個月沒班'}[curView];
  const box=document.getElementById('thTabs'), wasOpen=!!box.querySelector('.drop:not([hidden])');   // 清單正開著時被背景同步重畫:畫完照樣開著,不要突然收掉
  box.innerHTML=UI.menuHtml({
    label:cur?'人員·'+thCodeRaw(cur):'人員', tile:cur?'':'users', color:cur?thColor(cur):'', title:'看哪一位治療師', aria:'治療師：'+(cur?cur.name:'全部'),
    items:[{head:{day:'今日上班',week:'本週上班',month:'本月上班'}[curView]},{label:'全部',icon:'users',on:curThId===0,onclick:'selectTh(0)'}]
      .concat(list.map(t=>({label:t.name,note:t.id===_thOff?off:'',color:thColor(t),on:curThId===t.id,onclick:`selectTh(${t.id})`})))
      .concat([{sep:true},{label:'排班…',icon:'calendar',onclick:'openShiftScheduler()'}])});
  if(wasOpen){ const b=box.querySelector('[data-ui-menu]>button'); b.nextElementSibling.hidden=false; b.setAttribute('aria-expanded','true'); }
}
/* 班表一變就重畫「人員」鈕:開機讀到、別台改了班表(core.js 收到通知會再讀一次)、自己在排班視窗按了儲存。
   core.js 不改:在這裡把它的 loadSchedules、_seSave 各包一層,做完多畫一次 */
['loadSchedules','_seSave'].forEach(k=>{ const f=window[k]; window[k]=async function(){ const r=await f.apply(this,arguments); try{renderThTabs();}catch(e){} return r; }; });
function selectTh(id){curThId=id;if(_navPending)renderThTabs();else render();}

function renderDateLabel(){
  let txt='';
  const mobile=window.innerWidth<=640;
  if(curView==='day'){
    const d=curDate;
    const lb=lunarLabel(d);
    if(mobile){
      txt=`${d.getMonth()+1}/${d.getDate()}（${DAYS[d.getDay()]}）`+(lb.holiday?`<small class="hot">${lb.holiday}</small>`:'');
    } else {
      txt=`${d.getFullYear()} 年 ${d.getMonth()+1} 月 ${d.getDate()} 日（${DAYS[d.getDay()]}）`
         +(lb.lunar?`<small>${lb.lunar}</small>`:'')+(lb.holiday?`<small class="hot">${lb.holiday}</small>`:'');
    }
  } else if(curView==='week'){
    const ws=getWeekStart(curDate);const we=new Date(ws);we.setDate(ws.getDate()+6);
    txt=`${ws.getMonth()+1}/${ws.getDate()} – ${we.getMonth()+1}/${we.getDate()}`;
  } else {
    txt=`${curDate.getFullYear()} 年 ${curDate.getMonth()+1} 月`;
  }
  document.getElementById('dateNav').hidden=curView!=='day';
  document.getElementById('dateLabel').innerHTML=`${UI.tile('calendar','b')}<span>${txt}</span><span class="vh">▼</span>${UI.icon('chevD')}`;
}

/* ── 統計:今日/本週/本月 幾位、初診、回診 + 換色小圓點 ──
   【保留·入口已拿掉】榮軒 2026-12-27:統計那一排沒在看,先拿掉;裝回來的做法:拿掉 admin.html #statsRow 的 hidden(renderStats、換色、使用者存的顏色都還在,每次照常畫進去) */
function renderStats(){
  const ds=curView==='day'?fmtDate(curDate):null;
  const f=getFiltered(ds).filter(a=>a.status!=='cancelled'&&!isEvent(a));   // 只算預約訂單，排除記事/休診
  // 先依「日期」分組，各自合併連續同病人時段，再加總 → 一筆訂單算一個（兩部位60分=1，不被當2格）；避免跨天誤併
  const byDate={};
  f.forEach(a=>{(byDate[a.appointment_date]=byDate[a.appointment_date]||[]).push(a);});
  let groups=[];
  Object.values(byDate).forEach(list=>{groups=groups.concat(groupConsecutiveAppts(list));});
  const newCount=groups.filter(g=>g[0].type==='new').length;
  const retCount=groups.filter(g=>g[0].type==='return').length;
  const scope=curView==='day'?'今日':curView==='week'?'本週':'本月';
  document.getElementById('statsRow').innerHTML=`
    ${UI.tag(scope,'stat',{num:groups.length,size:'l'})}${UI.tag('初診','new',{num:newCount,size:'l'})}${UI.tag('回診','return',{num:retCount,size:'l'})}
    <button class="swatch" id="statSwatchBtn" onclick="toggleStatPalette(event)" title="換統計框顏色" aria-label="換統計框顏色"></button>`;
}

/* ── 左側小日曆:收合 / 展開 ──
   【保留·入口已拿掉】重寫時:收合鈕(admin.html 的 #miniToggle)不顯示。這裡只剩「記住收或開」與切換 class;樣式檔已經沒有 .mini-collapsed 的規則,
   裝回來的做法:拿掉 #miniToggle 的 hidden,並在 style.css 補一條 #calGrid.mini-collapsed 把左欄收掉(例:grid-template-columns:minmax(0,1fr),.side 不顯示) */
function toggleMiniPanel(){
  const g=document.getElementById('calGrid');
  const collapsed=g.classList.toggle('mini-collapsed');
  localStorage.setItem('miniCollapsed',collapsed?'1':'');
}

/* ── 統計框換色 ── */
function _statKey(){ return localStorage.getItem('statColor')||'beige'; }
function applyStatColor(key){
  const p=STAT_PALETTES[key]||STAT_PALETTES.beige, r=document.documentElement.style;
  if(p===STAT_PALETTES.beige){ ['--stat-bg','--stat-fg','--stat-bd','--stat-num'].forEach(k=>r.removeProperty(k)); return; }   // 預設那組=不指定,統計第一顆用色標籤原本的咖啡淡底
  r.setProperty('--stat-bg',p.bg);r.setProperty('--stat-fg',p.fg);
  r.setProperty('--stat-bd',p.bd);r.setProperty('--stat-num',p.num);
}
function loadStatColor(){applyStatColor(_statKey());}
function setStatColor(key){
  localStorage.setItem('statColor',key);
  applyStatColor(key);
  closeStatPalette();
}
function toggleStatPalette(e){
  e.stopPropagation();
  if(document.getElementById('statPalette')){closeStatPalette();return;}
  const rc=document.getElementById('statSwatchBtn').getBoundingClientRect(), cur=_statKey();
  const pop=document.createElement('div');pop.id='statPalette';pop.className='palette';
  pop.style.setProperty('--x',Math.max(8,Math.min(rc.left-60,window.innerWidth-190))+'px');
  pop.style.setProperty('--y',(rc.bottom+8)+'px');
  pop.innerHTML=Object.keys(STAT_PALETTES).map(k=>`<button onclick="setStatColor('${k}')" title="${k}" class="swatch${k===cur?' on':''}"${UI.vars({c:STAT_PALETTES[k].bg,bd:STAT_PALETTES[k].fg})}></button>`).join('');
  document.body.appendChild(pop);
  setTimeout(()=>document.addEventListener('click',closeStatPalette,{once:true}),0);
}
function closeStatPalette(){const p=document.getElementById('statPalette');if(p)p.remove();}

/* 存檔中(主按鈕顯示「儲存中…」的那一兩秒):表單裡的東西先不給按,免得這時又開了治療紀錄之類的別的視窗。取消、✕ 照常可按 */
document.addEventListener('click',ev=>{
  const b=_mainBtn(); if(!b||!b.dataset.busy||!ev.target.closest)return;
  if(!ev.target.closest('#modalArea .modal')||ev.target.closest('.modal-h,.modal-f'))return;
  ev.stopPropagation(); ev.preventDefault();
},true);

/* 預約存檔再加一道保險(不靠按鈕):這張表單正在存、或它已經存好而確認卡還開著的時候,再叫一次存檔函式直接不做——
   不管是連點、按 Enter,還是別的程式直接叫 submitNewAppt()/submitEditAppt()。「已經存好的那張表單」由 showToast 記在 _savedCard;
   確認卡還開著時另外開一張新表單來存(不同的一筆)不擋。core.js 的存檔函式本身不改,只在外面包一層;寫進資料庫的內容與順序照舊 */
let _savedCard=null;
['submitNewAppt','submitEditAppt'].forEach(k=>{ const f=window[k]; let going=false;
  window[k]=async function(){ const card=document.querySelector('#modalArea .modal');
    if(going||(card&&card===_savedCard&&document.getElementById('confirmCard')))return;
    going=true; try{ return await f.apply(this,arguments); } finally{ going=false; } }; });

/* 【保留·入口已拿掉】榮軒 2026-12-26:「居家運動處方」從畫面拿掉;core.js 的 EX_LIB(運動清單)、saveHomeExercise(存檔)還在,沒有畫面會叫它,不是廢碼不要刪。
   裝回來的做法:工作區/第5段/居家運動-拿下來的程式.md 有拿下來的畫面程式與步驟 */

/* ── 彈窗開關 ── */
function closeModal(){
  const m=document.getElementById('modalArea');
  m.innerHTML='';
  if(window._rtPend){window._rtPend=false; _rtKick(true);}
}
/* 點視窗外的背景要關閉時：表單若已填了東西，先問一聲，避免一個誤觸就把填到一半的資料全部清掉 */
function guardedCloseModal(){
  const card=document.querySelector('#modalArea .modal');
  if(card){
    const filled=[...card.querySelectorAll('input,textarea')].some(el=>{
      if(el.type==='checkbox'||el.type==='radio'||el.type==='hidden'||el.type==='button') return false;
      return (el.value||'').trim()!=='';
    });
    if(filled && !confirm('這個視窗還沒儲存，確定要關閉並放棄已填的內容嗎？')) return;
  }
  closeModal();
}

// 重新整理／重開後：檢查是否有有效的登入 session，有才進後台，否則回到登入畫面
(async ()=>{
  try{
    const { data:{ session } } = await sb.auth.getSession();
    if(session){
      sessionStorage.setItem('admin_auth','1');
      _enterApp();
    }else{
      sessionStorage.removeItem('admin_auth');
      _showLogin();
    }
  }catch(e){
    _showLogin();
  }
})();

/* ── iOS 加入主畫面提示 ── */
(function(){
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent.toLowerCase());
  const isStandalone = window.navigator.standalone === true;
  const dismissed = localStorage.getItem('a2hs_dismissed');
  if(isIOS && !isStandalone && !dismissed){
    const b = document.getElementById('a2hsBanner');
    if(b){ b.hidden=false; }
  }
})();
function dismissA2hs(){
  localStorage.setItem('a2hs_dismissed','1');
  const b = document.getElementById('a2hsBanner');
  if(b) b.hidden=true;
}
