/* 畫面:登入的密碼列、病人(搜尋與名單)、更多。 */

/* ============ 登入 ============ */
function renderLoginRows(){
  // 兩家共用同一組密碼 → 只要一個密碼框(隱藏的帳號欄讓手機密碼管理員記得住)
  $('loginRows').innerHTML=`<input type="text" name="username" autocomplete="username" value="治療師後台" hidden>${UI.row('密碼','<input class="in" id="pwd_all" type="password" inputmode="text" placeholder="後台密碼" autocomplete="current-password">',{for:'pwd_all'})}`;
  const el=$('pwd_all'); if(el) el.addEventListener('keydown',e=>{if(e.key==='Enter')doLogin();});
}

/* ============ 病人 ============ */
const P_HINT=()=>UI.empty('search','輸入姓名或電話查詢病人');
function renderPatients(){
  $('topTitle').textContent='病人'; $('topSub').textContent=''; _psSeq++; clearTimeout(patientTimer);
  const el=$('page-patients');
  el.innerHTML=`<div class="search">${UI.icon('search','s')}<input class="in" id="pSearch" placeholder="輸入姓名或電話搜尋" inputmode="search" enterkeyhint="search" autocomplete="off"></div><div id="pResult">${P_HINT()}</div>`;
  const later=v=>{ clearTimeout(patientTimer); patientTimer=setTimeout(()=>searchPatients(v.trim()),300); };
  $('pSearch').addEventListener('input',e=>{ if(!e.isComposing) later(e.target.value); else clearTimeout(patientTimer); });   // 注音還沒選完字先不查
  $('pSearch').addEventListener('compositionend',e=>later(e.target.value));
}
async function searchPatients(q){
  const box=$('pResult'); if(!box)return; const my=++_psSeq, live=()=>my===_psSeq&&box===$('pResult');   // 只收最後一次查詢的結果
  if(!q){ box.classList.remove('dim'); box.innerHTML=P_HINT(); return; }
  if(!box.querySelector('.li')) box.innerHTML=UI.loading(); else box.classList.add('dim');   // 已有結果就先留著
  let data=[];
  try{ const rs=await Promise.all(activeClinics().map(async c=>tag((await rd(c,()=>SB[c].from('patients').select('id,name,phone,body_parts,note,first_visit').or(`name.ilike.%${q}%,phone.ilike.%${q}%`).limit(50))).data,c))); data=[].concat(...rs); }
  catch(e){ if(live()){ box.classList.remove('dim'); box.innerHTML=UI.empty('wifi','網路不穩，沒有查到結果','請再試一次'); } return false; }
  if(!live()) return; box.classList.remove('dim');
  if(!data.length){ box.innerHTML=UI.empty('nouser','找不到符合的病人'); return; }
  box.innerHTML=`<div class="card list">${data.map(p=>`<button type="button" class="li" onclick='openPatient(${JSON.stringify(p).replace(/&/g,"&amp;").replace(/'/g,"&#39;")})'><span class="li-main"><b>${esc(p.name)}</b><small>${esc(p.phone||'（無電話）')}${p.first_visit?' · 初診 '+esc(p.first_visit):''}</small></span>${UI.icon('next')}</button>`).join('')}</div>`;
}

/* ============ 更多 ============ */
const darkSay=()=>UI.isDark()?'現在是深色，點一下換回淺色':'現在是淺色，點一下換成深色';
function moreDark(el){ UI.dark(); el.querySelector('small').textContent=darkSay(); }   // 只換那一行字,不重畫整頁
function paintMore(){
  setT('topTitle','更多'); setT('topSub','');
  const item=(ic,title,sub,js,cls)=>`<button type="button" class="li${cls?' '+cls:''}" onclick="${js}">${UI.tile(ic,'m')}<span class="li-main"><b>${title}</b>${sub?`<small>${sub}</small>`:''}</span>${UI.icon('next')}</button>`;
  setH($('page-more'),`<div class="stats">${UI.tag('今日預約','',{num:'–',size:'l',id:'stToday'})}${UI.tag('本週預約','',{num:'–',size:'l',id:'stWeek'})}</div>
    <div class="card list">
      ${item('clock','排班（網路釋出時段）','設定病人在網路上可以約的時段','openSlotEditor()')}
      ${item('ban','標記休診／記事','休診會擋預約；記事只記一筆、不擋','openEventSheet()')}
      ${item('edit','白板',bdSay(),'openBoard()').replace('class="li"','class="li" id="bdRow"')}
      ${item('today','回今日班表','',"switchTab('today')")}
      ${item('moon','深色模式',darkSay(),'moreDark(this)')}
      ${item('logout','登出','','doLogout()','danger')}
    </div>
    <div class="foot">${activeClinics().map(c=>cl(c).full+' '+cl(c).phone).join('<br>')}<br>治療師後台（兩家版）</div>`);
  bdMark();
  const t=todayStr(), w=weekOf(new Date()), a=rowsOf(t,t), b=rowsOf(w[0],w[1]);
  if(a) setT('stToday',String(groupAppts(a).length));
  if(b) setT('stWeek',String(groupAppts(b).length));
}
