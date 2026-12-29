/* 九辰後台・預約表單:新增/修改預約、約下次、記事/休診、當日時間軸、部位、初診問卷、選擇日期 */
/* 初診問卷檢視:先開視窗轉圈,抓到再把內容放進去 */
async function openIntakeView(id){
  const a=appointments.find(x=>x.id===id); if(!a) return;
  let grpIds=[id];
  try{ const sameDay=appointments.filter(x=>x.appointment_date===a.appointment_date&&x.status!=='cancelled'); const grp=groupConsecutiveAppts(sameDay).find(g=>g.some(x=>x.id===id)); if(grp)grpIds=grp.map(x=>x.id); }catch(e){}
  const card=UI.mount(UI.modalHtml({title:`初診問卷 — ${a.patient_name}`,body:UI.loading('載入中'),cancel:{label:'關閉',onclick:'closeModal()'},close:'guardedCloseModal()'}));
  let f=null,err=false;
  try{
    f=await findIntake(grpIds,a.patient_name,a.patient_phone);
  }catch(e){ err=true; }
  if(!card.isConnected) return;   // 還沒抓到就被關掉、或已改開別的視窗
  const row=(k,v)=>UI.row(k,v?esc(String(v)):'<span class="muted">—</span>',{text:true});
  const roc=bd=>{ try{ const p=bd.split('-').map(Number); return `民國 ${p[0]-1911} 年 ${p[1]} 月 ${p[2]} 日`; }catch(e){ return bd; } };
  card.querySelector('.modal-b').innerHTML=err?UI.empty({icon:'alert',title:'讀不到初診問卷',text:'請檢查網路，關掉後再點一次'})
    :!f?UI.empty({icon:'clipboard',title:'這位病人沒有留下線上初診問卷',text:'（可能由櫃檯代約，或現場填紙本）'})
    :`<div class="rows lined wide">
      ${row('生日', f.birth_date?roc(f.birth_date):'')}
      ${row('性別', f.gender)}
      ${row('不適部位', f.discomfort_area)}
      ${row('持續多久了', f.discomfort_duration)}
      ${row('看過復健科／骨科', f.previous_pt)}
      ${row('手術史', f.surgery_history)}
      ${row('其他說明', f.other_notes)}
    </div><p class="hint">線上填寫於 ${(f.created_at||'').slice(0,16).replace('T',' ')}</p>`;
}

/* 約下次：幫現場/不會用手機的病人快速約下一次回診。
   開「新增預約」表單(不動原本那筆)，預帶 姓名/電話/同治療師/複診，日期預設下週同一天、同時段，只要點日期確認即可。 */
function bookNext(id){
  const a=appointments.find(x=>x.id===id); if(!a){ closeApptPopover(); return; }
  closeApptPopover();
  // 算出「這次」的完整時長（連續幾格→結束時間），約下次時自動沿用同樣長度（na-end 仍可手動再調）
  let endT='';
  try{
    const sameDay=appointments.filter(x=>x.appointment_date===a.appointment_date&&x.status!=='cancelled');
    const grp=groupConsecutiveAppts(sameDay).find(g=>g.some(x=>x.id===id));
    if(grp&&grp.length>1) endT=slotEnd(grp[grp.length-1].appointment_time);   // 例：60分=2格→帶+60分結束
  }catch(e){}
  const d=new Date(a.appointment_date+'T00:00:00');   // 停在這次看診的日期,下次日期由櫃檯自己點(不再自動跳下週)
  const nd=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const nt=a.appointment_time.slice(0,5);                                        // 預設同時段
  window._pendingProxyTh=a.therapist_id||'';     // 預選同一位治療師
  openNewApptAt(nd, nt);                          // 走「新增」流程（不會改到原本那筆）
  window._naType='return'; naSelectType('return');// 約下次＝複診
  const setv=(i,v)=>{const el=document.getElementById(i); if(el)el.value=v;};
  setv('na-name', a.patient_name||'');
  setv('na-phone', a.patient_phone||'');
  // ★ 下次自動沿用這次時長（在 naSelectType 之後設，避免被重置）
  if(endT){ const eEl=document.getElementById('na-end'); if(eEl){ eEl.value=endT; if(typeof renderDayTimeline==='function') renderDayTimeline(); naTimeUiSync(); } }
  const t=document.querySelector('#modalArea .modal-title'); if(t)t.textContent='約下次（複診）';
}

/* ── MODALS ── */
let dpYear=new Date().getFullYear(), dpMonth=new Date().getMonth();

let _dpCal=null;
/* 選擇日期:只有一張月曆(共用元件)。要跳年、月:點月曆標題 → 月份格 → 再點 → 年份格。頁尾「今天」回今天 */
function openDatePicker(){
  dpYear=curDate.getFullYear(); dpMonth=curDate.getMonth();
  UI.mount(UI.modalHtml({title:'選擇日期',size:'s',cancel:{label:'關閉',onclick:'closeModal()'},close:'guardedCloseModal()',body:'<div id="dp-form"><div id="dp-cal"></div></div>'}));
  _dpCal=UI.calendar('#dp-cal',{value:fmtDate(curDate), sub:_calSub,
    foot:'<span class="muted">點上面的年月可以跳到別的月份、年份</span><button type="button" class="btn s" onclick="dpToday()">今天</button>',
    onPick:(ds,d)=>dpSelectDay(d.getFullYear(),d.getMonth(),d.getDate()),
    onMonth:(y,m)=>{dpYear=y;dpMonth=m;}});
}
function renderDatePicker(){ if(!document.getElementById('dp-form')){ openDatePicker(); return; } _dpCal.show(dpYear,dpMonth); }
/* 【保留·入口已拿掉】榮軒 2026-12-26:「選擇日期」視窗原本那排年份、月份標籤鈕拿掉,改點月曆標題跳年月;裝回來的做法:在視窗裡放回會叫 dpPickYear(年)、dpPickMonth(0~11) 的鈕(這兩個函式照舊會把月曆換過去) */
function dpPickYear(y){dpYear=y;renderDatePicker();}
function dpPickMonth(m){dpMonth=m;renderDatePicker();}
function dpToday(){ const t=new Date(); dpSelectDay(t.getFullYear(),t.getMonth(),t.getDate()); }
/* 月曆格子下面的小字:農曆;有節日就顯示節日(共用) */
function _calSub(d){ const lb=lunarLabel(d),all=[lb.lunar,lb.holiday].filter(Boolean); if(!all.length)return null; const show=all.pop(); return {text:show,pre:all.join(''),hot:lb.hot}; }
function dpSelectDay(y,m,d){   // 跟點左邊小日曆同一個走法:日檢視→那天、週檢視→含那天的那一週、月檢視→那個月(檢視不變)
  closeModal(); pickMiniDate(fmtDate(new Date(y,m,d)));
}

function openModal(id){
  const a=appointments.find(x=>x.id===id);
  if(!a)return;
  const row=(k,v)=>UI.row(k,esc(v),{text:true}), when=a.appointment_date+' '+a.appointment_time.slice(0,5);
  // 記事/休診
  if(isEvent(a)||isMemo(a)){
    UI.mount(UI.modalHtml({
      title:isMemo(a)?'記事詳情（內部行程）':'休診詳情', size:'s',
      body:`<div class="rows lined">${row('名稱',a.patient_name)}${row('日期時間',when)}${row('治療師',a.therapist_name==='全部'?'全部治療師':getThName(a.therapist_id))}${a.service?row('備註',a.service):''}</div>`,
      primary:{label:'修改',onclick:`editEventOpen(${a.id})`},
      cancel:{label:'關閉',onclick:'closeModal()'},
      danger:{label:'刪除',onclick:`deleteEvent(${a.id})`},
      close:'guardedCloseModal()'
    }));
    return;
  }
  // 已取消的預約：顯示恢復選項
  if(a.status==='cancelled'){
    UI.mount(UI.modalHtml({
      title:'預約詳情（已取消）', size:'s',
      body:`<div class="rows lined">${row('姓名',a.patient_name)}${row('日期時間',when)}</div>`,
      primary:{label:'恢復預約',onclick:`restoreAppt(${a.id});closeModal()`},
      cancel:{label:'關閉',onclick:'closeModal()'},
      close:'guardedCloseModal()'
    }));
    return;
  }
  // 一般預約：直接開可編輯的詳情（點任何欄位即可修改）
  openEditAppt(id);
}



/* ════════ 治療部位選取器（正面/反面・每部位左右・可複選・其他自由打）════════ */
const BODY_MAP = {
  front: [
    {g:'頭頸・軀幹', items:['顳顎關節','前胸','腹部']},
    {g:'上肢',       items:['肩膀','手肘','前臂橈側','手腕','手掌','手指']},
    {g:'下肢',       items:['髖關節','前大腿','膝蓋','小腿','腳踝','腳背','腳趾']},
  ],
  back: [
    {g:'頭頸・軀幹', items:['頸椎','上背','下背','骨盆']},
    {g:'上肢',       items:['肩膀','手肘','前臂尺側','手背','手指']},
    {g:'下肢',       items:['薦髂關節','髖關節','臀部','後大腿','膝窩','小腿','足跟','足底','腳趾']},
  ],
};
let _naBodyView='front';
function setBodyView(v){ _naBodyView=v; renderBodyPicker(); }
function bodyHas(side,name){ return (window._naParts||[]).includes(side+name); }
function toggleBodyPart(side,name){
  if(!window._naParts)window._naParts=[];
  const k=side+name, i=window._naParts.indexOf(k);
  if(i>=0)window._naParts.splice(i,1); else window._naParts.push(k);
  renderBodyPicker();
  updateBodySummary();
}
/* 預約表裡「治療部位」的小表:點那一列 → 直接在下面展開(跟時間方格同一種),不蓋住別的欄位 */
function _subToggle(id,caret,strip){
  const p=document.getElementById(id); if(!p)return false;
  const open=p.classList.toggle('gone')===false;
  const c=document.getElementById(caret); if(c)c.textContent=open?'▴':'▾';
  const st=document.getElementById(strip); if(st)st.setAttribute('aria-expanded',open?'true':'false');
  return open;
}
/* 捲到整張小表看得到;小表太高放不下時,讓那一列留在最上面(才看得到摘要跟著變) */
function _subShow(id,strip){
  const p=document.getElementById(id), st=document.getElementById(strip); if(!p||!st)return;
  p.scrollIntoView({block:'nearest'});
  const box=p.closest('.pane'); if(box&&st.getBoundingClientRect().top<box.getBoundingClientRect().top)st.scrollIntoView({block:'start'});
}
function toggleBodyPicker(){
  if(!_subToggle('na-body-picker','na-body-caret','na-body-summary'))return;
  renderBodyPicker(); _subShow('na-body-picker','na-body-summary');
}

// ── 當日預約(預約表第三格,一打開就在):那一天「該治療師」排了哪些、哪裡有空。點空白處=帶入開始時間;按著拖=選一段 ──
const _TL_H=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tl-h'))||16;   // 一格(30 分)的高度:只寫在 style.css 的 --tl-h,這裡讀它
/* 【保留·入口已拿掉】榮軒 2026-12-26:當日預約面板的「收起」「完成」兩顆鈕拿掉(面板改成一直開著);裝回來的做法:在 .tl-h、.tl-f 各放回一顆 onclick="toggleDayTimeline()" 的鈕 */
function toggleDayTimeline(){
  const p=document.getElementById('na-daytl'); if(!p)return;
  if(p.classList.contains('gone')){
    _dtlCache=null;   // 每次打開都抓最新
    p.classList.remove('gone'); const sc=document.getElementById('na-daytl-scroll'); if(sc)delete sc.dataset.ds;   // 重新打開要重新捲到開始時間
    renderDayTimeline();
  }else p.classList.add('gone');
}
let _dtlCache=null;
async function renderDayTimeline(){
  naTimeUiSync();
  const panel=document.getElementById('na-daytl'); if(!panel||panel.classList.contains('gone'))return;
  const wrap=document.getElementById('na-daytl-body'); if(!wrap)return;
  const ds=`${_naSelY}-${String(_naSelM+1).padStart(2,'0')}-${String(_naSelD).padStart(2,'0')}`;
  const thId=document.getElementById('na-th')?document.getElementById('na-th').value:'';
  const startSel=document.getElementById('na-time')?document.getElementById('na-time').value:'';
  const endSel=document.getElementById('na-end')?document.getElementById('na-end').value:'';
  const d=new Date(ds+'T00:00:00');
  const thName=thId?(((therapists.find(t=>String(t.id)===String(thId))||{}).name||'')+' 治療師'):'全部治療師';
  const hd=document.getElementById('na-daytl-head'); if(hd)hd.textContent=`${d.getMonth()+1}/${d.getDate()}（週${DAYS[d.getDay()]}）· ${thName}`;
  // ★直接去資料庫抓「那一天」的預約★（因為 appointments 只載目前檢視範圍，選到別天會抓不到）。同一天快取，換天才重抓。
  let allList;
  const dayQ=()=>sb.from('appointments').select('id,patient_name,therapist_id,appointment_date,appointment_time,status,note,type').eq('appointment_date',ds).neq('status','cancelled');
  const have=_cover(ds,ds);
  if(_dtlCache && _dtlCache.ds===ds){ allList=_dtlCache.list; }
  else if(have){
    // 本機已有那天的資料→立刻畫,同時在背後抓最新;有不同才再畫一次
    allList=have.data.filter(a=>a.appointment_date===ds&&a.status!=='cancelled'&&!isEvent(a));
    const mine=_dtlCache={ds,list:allList};
    dayQ().then(({data})=>{
      if(!data||_dtlCache!==mine)return;
      const fresh=data.filter(a=>!isEvent(a)),k=l=>l.map(a=>[a.id,a.appointment_time,a.therapist_id,a.patient_name].join('|')).sort().join();
      if(k(fresh)===k(mine.list))return;
      mine.list=fresh; if(!_tlDrag)renderDayTimeline();
    });
  }
  else{
    wrap.innerHTML=UI.loading('載入當天預約中…');
    const{data}=await dayQ();
    allList=(data||[]).filter(a=>!isEvent(a));
    _dtlCache={ds,list:allList};
    if(panel.classList.contains('gone'))return;   // 抓回來時若已關閉就不畫
    const curDs=`${_naSelY}-${String(_naSelM+1).padStart(2,'0')}-${String(_naSelD).padStart(2,'0')}`;
    if(curDs!==ds) return;   // 抓回來時日期已被換掉 → 這次作廢，交給新的渲染（避免競態蓋畫面）
  }
  let list = thId ? allList.filter(a=>String(a.therapist_id||'')===String(thId)) : allList;
  const groups=groupConsecutiveAppts(list);
  const H=_TL_H;
  const T=_naTL=tlTimes(allList.filter(a=>!isMemo(a)).map(a=>a.appointment_time).concat(startSel?[startSel]:[]));   // 顯示範圍:08:00 起,有更早的預約或選的時間就往前
  let html=T.map(t=>t.endsWith(':00')?`<div class="tl-row hour"><time>${t}</time></div>`:'<div class="tl-row"></div>').join('')+'<div class="tl-row off"><time class="end">24:00</time></div>'.repeat(TL_TAIL);   // 最後一格只是畫到 24:00,不能點(見 TL_TAIL)
  groups.forEach(g=>{
    const a=g[0], si=T.indexOf(a.appointment_time.slice(0,5)); if(si<0)return;
    html+=`<div class="tl-ev"${UI.vars({c:apptBg(a),fg:apptColor(a),top:si*H+'px',h:(g.length*H-1)+'px'})} title="${esc(a.patient_name)}">${esc((thCode(a)?thCode(a)+'-':'')+a.patient_name)}</div>`;
  });
  if(startSel&&endSel){
    const si=T.indexOf(startSel), n=slotRange(startSel,endSel).length;
    if(si>=0) html+=`<div class="tl-sel"${UI.vars({top:si*H+'px',h:n*H+'px'})}></div>`;
  }
  wrap.innerHTML=html;
  const du=document.getElementById('na-tl-dur'), dn=startSel&&endSel?slotRange(startSel,endSel).length:0;   // 卡片外面的時長小標籤:按了跟左邊「30分」「60分」是同一個函式
  if(du) du.innerHTML=dn?[30,60].map(m=>UI.chip({label:m+'分',on:dn*30===m,onclick:`naSetDur(${m})`})).join(''):'';
  wrap.onmousedown=tlMouseDown;   // 在時間軸上按著拖曳，選一段時間（開始→結束）
  // 剛打開或換了一天:捲到表單上的開始時間,讓選取的那一段落在可視範圍中間偏上(沒選時間就從 08:00 起);同一天重畫不跳位置
  const sc=document.getElementById('na-daytl-scroll'); if(sc&&sc.dataset.ds!==ds){sc.dataset.ds=ds;const si=T.indexOf(startSel); sc.scrollTop=si>=0?Math.max(0,si*H-Math.round(sc.clientHeight*.3)):0;}
  _tlDurAt(T.indexOf(startSel),dn); if(sc)sc.onscroll=()=>_tlDurAt();
}
/* 時長小標籤貼在卡片外面的右邊,跟著虛線框走(捲動也跟);框靠近最下面時往上收,整個才看得到;框捲出畫面或沒選時間就不出現。不給參數=位置不變、只重算捲動 */
let _tlDurBox=[-1,0];
function _tlDurAt(i,n){
  if(i!==undefined)_tlDurBox=[i,n]; [i,n]=_tlDurBox;
  const el=document.getElementById('na-tl-dur'), sc=document.getElementById('na-daytl-scroll'), bd=document.getElementById('na-daytl-body'); if(!el||!sc||!bd)return;
  const y=bd.offsetTop-sc.scrollTop+i*_TL_H, a=sc.offsetTop, b=a+sc.clientHeight;
  el.classList.toggle('gone',i<0||!n||y+n*_TL_H<=a||y>=b);
  el.style.setProperty('--top',Math.max(a,Math.min(y,b-el.offsetHeight))+'px');
}
// 在時間軸上拖曳選時段：按住=起點，拖到=終點，放開→自動填開始/結束（單點=保留原時長）
let _tlDrag=null, _naTL=TIMES;   // _naTL=當日預約面板現在畫的那幾格
function _tlSlotAtY(y){
  const wrap=document.getElementById('na-daytl-body'); if(!wrap)return -1;
  const i=Math.floor((y-wrap.getBoundingClientRect().top)/_TL_H);
  return (i>=0&&i<_naTL.length)?i:-1;
}
function _tlDrawSel(){
  const wrap=document.getElementById('na-daytl-body'); if(!wrap||!_tlDrag)return;
  const lo=Math.min(_tlDrag.a,_tlDrag.b), hi=Math.max(_tlDrag.a,_tlDrag.b);
  let el=document.getElementById('na-tl-selbox');
  if(!el){ el=document.createElement('div'); el.id='na-tl-selbox'; el.className='tl-sel'; wrap.appendChild(el); }
  el.style.setProperty('--top',(lo*_TL_H)+'px'); el.style.setProperty('--h',((hi-lo+1)*_TL_H)+'px'); _tlDurAt(lo,hi-lo+1);
}
/* 預約表單裡的「取消此預約」:確認窗按「確定」才關表單(跟原本一樣:先送出、馬上關);按「取消」表單留著、填的還在。
   core.js 的 cancelAppt 不改:它一開頭就問確認,這裡只記下那一次的回答 */
function cancelApptForm(id){
  const ask=window.confirm; let yes=false;
  window.confirm=function(m){ return (yes=ask.call(window,m)); };
  try{ cancelAppt(id); } finally{ window.confirm=ask; }
  if(yes) closeModal();
}
function tlMouseDown(e){
  if(e.button)return;   // 只認滑鼠左鍵(右鍵、中鍵不改開始時間)
  const i=_tlSlotAtY(e.clientY); if(i<0)return;
  _tlDrag={a:i,b:i};
  _tlDrawSel();
  document.addEventListener('mousemove',_tlMove);
  document.addEventListener('mouseup',_tlUp);
  e.preventDefault();
}
function _tlMove(e){ if(!_tlDrag)return; const i=_tlSlotAtY(e.clientY); if(i>=0){_tlDrag.b=i;_tlDrawSel();} }
function _tlUp(){
  document.removeEventListener('mousemove',_tlMove);
  document.removeEventListener('mouseup',_tlUp);
  if(!_tlDrag)return;
  const lo=Math.min(_tlDrag.a,_tlDrag.b), hi=Math.max(_tlDrag.a,_tlDrag.b);
  _tlDrag=null;
  if(lo===hi){ pickTimelineSlot(_naTL[lo]); }   // 單點＝保留原本時長
  else{                                          // 拖曳＝明確 開始→結束
    const sEl=document.getElementById('na-time'), eEl=document.getElementById('na-end');
    if(sEl)sEl.value=_naTL[lo]; if(eEl)eEl.value=slotEnd(_naTL[hi]);
    renderDayTimeline();
  }
}
function pickTimelineSlot(t){
  const sEl=document.getElementById('na-time'), eEl=document.getElementById('na-end'); if(!sEl)return;
  const cur=slotRange(sEl.value, eEl?eEl.value:slotEnd(sEl.value)).length||1;   // 保留原本時長
  sEl.value=t;
  if(eEl){ const si=TIMES.indexOf(t), li=Math.min(TIMES.length-1, si+cur-1); eEl.value=slotEnd(TIMES[li]); }
  renderDayTimeline();
}

// 更新「治療部位」那一行的摘要文字（已選的部位＋其他）
function updateBodySummary(){
  const t=document.getElementById('na-body-summary-text'); if(!t)return;
  let arr=(window._naParts||[]).slice();
  const o=(document.getElementById('na-other')||{}).value;
  if(o&&o.trim()) arr.push('其他:'+o.trim());
  t.textContent=arr.length?arr.join('・'):'＋ 點此選擇部位';
  t.classList.toggle('muted',!arr.length);
}
function renderBodyPicker(){
  const wrap=document.getElementById('na-body-picker'); if(!wrap)return;
  const side=(sd,name)=>{const on=bodyHas(sd,name);return UI.chip({on,title:sd+name,onclick:`toggleBodyPart('${sd}','${name}')`,label:sd});};
  wrap.innerHTML=`
    <div class="sub-h">${UI.chipsHtml({value:_naBodyView,items:[{v:'front',label:'正面',onclick:"setBodyView('front')"},{v:'back',label:'反面',onclick:"setBodyView('back')"}]})}
      <button type="button" class="ibtn s right" onclick="toggleBodyPicker()" title="收起" aria-label="收起">${UI.icon('x')}</button></div>
    ${BODY_MAP[_naBodyView].map(grp=>`<div class="sub-t">${grp.g}</div><div class="parts">${grp.items.map(name=>`<div class="part"><span>${name}</span>${side('左',name)}${side('右',name)}</div>`).join('')}</div>`).join('')}
    <div class="sub-f"><button type="button" class="btn s right" onclick="toggleBodyPicker()">完成</button></div>`;
}
function openNewAppt(){openNewApptAt(fmtDate(curDate),DEFAULT_TIME);}

/* ── 新增 / 修改預約:三格並排=基本資料|月曆|當日預約(點日期→當日預約換成那一天;點空白處帶入時間)──
   存檔程式(core.js)照欄位 id 讀:na-name na-phone na-th na-time na-end na-note na-proxy na-other;
   治療師、代約者、開始、結束的值放在藏起來的下拉裡,畫面上按的是標籤鈕與時間格。 */
let _naTF=null,_naCal=null;
function openNewApptAt(date, time, edit){
  edit=edit||null;
  window._naType=edit?(edit.type||'return'):'return';
  window._naParts=edit?parseParts(edit.symptoms).parts.slice():[];   // 編輯時載入已存部位
  _naBodyView='front';
  window._naProxyId = edit ? (proxyOf(edit)?proxyOf(edit).id:null) : null;
  const preThId=edit?(edit.therapist_id||''):(window._pendingProxyTh||(curThId!==0?curThId:''));
  window._pendingProxyTh=null;
  // 初始化行事曆狀態
  const _d=new Date(date+'T00:00:00');
  _naCalY=_d.getFullYear();_naCalM=_d.getMonth();
  _naSelY=_d.getFullYear();_naSelM=_d.getMonth();_naSelD=_d.getDate();
  const naTy=window._naType;
  // 結束時間預設：編輯時=這筆連續時段的結尾；新增時=開始+30分
  let endTime;
  if(edit){
    const _dl=appointments.filter(x=>x.appointment_date===edit.appointment_date&&x.status==='confirmed');
    const _grp=groupConsecutiveAppts(_dl).find(g=>g.some(x=>x.id===edit.id));
    const _last=(_grp&&_grp.length?_grp[_grp.length-1]:edit).appointment_time.slice(0,5);
    endTime=slotEnd(_last);
  }else{ endTime=slotEnd(time); }

  const row=UI.row;
  const thName=id=>(therapists.find(t=>t.id==id)||{}).name||'';
  const pp=edit?parseParts(edit.symptoms):{parts:[],other:''};
  const showParts=!!(edit&&((window._naParts||[]).length||pp.other));     // 治療部位:空白時不顯示,舊預約有內容才顯示
  const pickSel=(id,first,list,cur)=>`<select id="${id}" hidden tabindex="-1"><option value="">${first}</option>${list.map(t=>`<option value="${t.id}" ${t.id==cur?'selected':''}>${esc(t.name)}</option>`).join('')}</select>`;
  const left=`<div class="pane"><div class="rows">
      ${window._naProxyId?`<div class="note">${UI.icon('users')}<div>代約：<b>${esc(thName(window._naProxyId))}</b> 幫 <b>${esc(thName(preThId)||'（請選治療師）')}</b> 代約</div></div>`:''}
      ${row('類型',UI.chipsHtml({id:'na-type',value:naTy,items:[{v:'new',label:'初診',onclick:"naSelectType('new')"},{v:'return',label:'複診',onclick:"naSelectType('return')"}]})+
        (edit?'':`<button type="button" class="btn s right" onclick="closeModal();openNewEventOn('${date}')">記事/休診</button>`),{req:1,v:'line'})}
      ${row('姓名',`<input class="in" id="na-name" value="${edit?esc(edit.patient_name||''):''}">`,{req:1})}
      ${row('電話',`<input class="in" id="na-phone" type="tel" value="${edit?esc(edit.patient_phone||''):''}">`,{note:'（初診必填）'})}
      ${row('治療師',UI.pickHtml({id:'na-th-chips',value:String(preThId||''),items:[{v:'',label:'不指定'}].concat(therapists.map(t=>({v:String(t.id),label:t.name,color:thColor(t)})))})+pickSel('na-th','不指定',therapists,preThId),{req:1,lb:1,lbCls:'pick'})}
      ${row('代約者',UI.pickHtml({id:'na-proxy-chips',value:String(window._naProxyId||''),items:[{v:'',label:'無（本人預約）'}].concat(therapists.map(t=>({v:String(t.id),label:t.name,color:thColor(t)})))})+pickSel('na-proxy','無（本人預約）',therapists,window._naProxyId),{lb:1,lbCls:'pick'})}
      ${row('時間','<div id="na-time-box"></div>',{req:1})}
      ${showParts?row('治療部位',`<div class="strip" id="na-body-summary" onclick="toggleBodyPicker()"><b class="grow" id="na-body-summary-text">＋ 點此選擇部位</b><i class="vh" id="na-body-caret">▾</i>${UI.icon('chevD')}</div>`+
        `<input class="in" id="na-other" oninput="updateBodySummary()" placeholder="例：左肩、右膝" value="${esc(pp.other||'')}"><div id="na-body-picker" class="subform gone"></div>`,{v:'line'})
        :`<div hidden><div id="na-body-summary" onclick="toggleBodyPicker()"><b id="na-body-summary-text">＋ 點此選擇部位</b><i id="na-body-caret">▾</i></div><div id="na-body-picker" class="subform gone"></div></div><input id="na-other" type="hidden" value="">`}
      ${row('備註',`<textarea class="in s" id="na-note" rows="2" placeholder="代約人姓名/關係/電話、特殊需求…">${edit?esc(noteText(edit)||''):''}</textarea>`)}
      ${edit?row('紀錄',`<button type="button" class="btn" onclick="openTracking('${String(edit.patient_name||'').replace(/'/g,'')}')">${UI.icon('clipboard')}治療紀錄</button>`):''}
    </div></div>`;
  /* 三張卡橫排:基本資料|月曆|當日預約(一打開就在,不用先點日期)。收起、完成兩顆鈕拿掉了(toggleDayTimeline 留著) */
  const right=`<div class="pane bare" id="na-cal-wrap"></div>
    <div class="pane bare hold"><div class="tl" id="na-daytl" data-ui="daytl">
        <div class="tl-h"><b id="na-daytl-head"></b></div>
        <div class="tl-scroll" id="na-daytl-scroll"><div class="tl-body" id="na-daytl-body"></div></div>
        <div class="tl-f"><div class="grow">點空白處帶入時間，可拖一段</div></div>
    </div><div class="chips col tl-dur gone" id="na-tl-dur"></div></div>`;
  UI.mount(UI.modalHtml({
    title:edit?'預約詳情':'新增預約', size:'l', cls:'at-top', bodyCls:'panes p3', body:left+right,
    primary:{label:edit?'確認修改':'確認新增', onclick:edit?`submitEditAppt(${edit.id})`:'submitNewAppt()'},
    cancel:{label:'取消', onclick:'closeModal()'},
    danger:edit?{label:'取消此預約', onclick:`cancelApptForm(${edit.id})`}:null,
    close:'guardedCloseModal()'
  }));
  const bind=(chips,sel,after)=>document.getElementById(chips).addEventListener('ui:change',e=>{document.getElementById(sel).value=e.detail.value||''; if(after)after();});
  bind('na-th-chips','na-th',renderDayTimeline);
  bind('na-proxy-chips','na-proxy');
  _naCal=UI.calendar('#na-cal-wrap',{
    value:date,
    // 格子上只顯示一行小字:節日 > 今日 > 農曆;其餘的字藏著(順序跟原本一樣:農曆、今日、節日)
    sub:d=>{const lb=lunarLabel(d),td=fmtDate(d)===fmtDate(new Date()),all=[lb.lunar,td?'今日':'',lb.holiday].filter(Boolean); if(!all.length)return null; const show=all.pop(); return {text:show,pre:all.join(''),hot:!!(lb.holiday||lb.hot||td)};},
    onPick:(ds,d)=>naDayPick(d.getFullYear(),d.getMonth(),d.getDate()),
    onMonth:(y,m)=>{_naCalY=y;_naCalM=m;}
  });
  _naTF=UI.timeField('#na-time-box',{groups:SLOT_GROUPS,times:TIMES,start:time,end:endTime,ids:{start:'na-time',end:'na-end'},onChange:()=>renderDayTimeline()});
  // 先在背景把這個月和下個月抓好→等一下點日期時,當天時間軸馬上出來
  setTimeout(()=>{if(_modalOpen()){_prefetchMonth(_d.getFullYear(),_d.getMonth());_prefetchMonth(_d.getFullYear(),_d.getMonth()+1);}},150);
  updateBodySummary();
  renderDayTimeline();   // 當日預約一打開就畫
}

/* ── 「時間」一列:畫面由 UI.timeField 負責(時間方格 + 30/60/90/120 分 + 其他時間),實際值在 #na-time / #na-end ── */
function naTimeUiSync(){ if(_naTF&&document.body.contains(_naTF.el))_naTF.pull(); }   // 別處直接改了開始/結束的值之後,叫這個讓畫面跟上
function naSetDur(n){ if(_naTF)_naTF.setDur(n); }
function naPickSlot(t){ if(_naTF&&_naTF.setStart(t))_naTF.close(); }   // 點班表上的時間=選好並關上
function naTimeOther(){ if(_naTF)_naTF.showOther(); }                  // 班表以外的時間:展開全部時間格
function naTimeToggle(ev){ if(ev)ev.stopPropagation(); if(_naTF)_naTF.toggle(); }
// 改開始時間時，結束自動不早於「開始+30」
function naSyncEnd(){
  const sEl=document.getElementById('na-time'), eEl=document.getElementById('na-end');
  if(!sEl||!eEl)return;
  if(eEl.value<=sEl.value) eEl.value=slotEnd(sEl.value);
  naTimeUiSync();
}
function naSelectType(t){
  window._naType=t;
  UI.setChip('#na-type',t);
}

// ── 編輯預約：開啟預填表單 ──
function openEditAppt(id){
  const a=appointments.find(x=>x.id===id);
  if(!a)return;
  // 一律用整組連續時段的「第一格」開啟編輯，避免點到 60 分鐘預約的第二格(續)時，
  // 存檔把預約誤砍成 30 分鐘、還連帶誤發一則「預約已取消」給病人
  const dayList=appointments.filter(x=>x.appointment_date===a.appointment_date&&x.status==='confirmed');
  const grp=(groupConsecutiveAppts(dayList).find(g=>g.some(x=>x.id===a.id))||[a])
    .slice().sort((x,y)=>x.appointment_time.localeCompare(y.appointment_time));
  const head=grp[0]||a;
  openNewApptAt(head.appointment_date, head.appointment_time.slice(0,5), head);
}

const EV_BLK={am:SLOT_GROUPS[0].slots,pm:SLOT_GROUPS[1].slots,eve:SLOT_GROUPS[2].slots};   // 三診各有哪幾格:只有 core.js 的 SLOT_GROUPS 一份(排班用的同一份),這裡不另外抄
function evPickBlock(b){
  if(b==='all'){
    const allOn=TIMES.every(t=>window._evTimes.includes(t));
    window._evTimes=allOn?[]:TIMES.slice();
  } else {
    const on=EV_BLK[b].every(t=>window._evTimes.includes(t));
    if(on) window._evTimes=window._evTimes.filter(t=>!EV_BLK[b].includes(t));
    else EV_BLK[b].forEach(t=>{if(!window._evTimes.includes(t))window._evTimes.push(t);});
  }
  _renderEventModal();
}
function evToggleCustom(){window._evCustomOpen=!window._evCustomOpen;_renderEventModal();}
function evSetKind(k){
  window._evKind=k;
  if(k!=='memo'){
    const allOn=TIMES.every(t=>window._evTimes.includes(t));
    if(!allOn){ const ok=[...EV_BLK.am,...EV_BLK.pm,...EV_BLK.eve]; window._evTimes=window._evTimes.filter(t=>ok.includes(t)); }
  }
  _renderEventModal();
}
function openNewEvent(){
  window._evKind='close';
  window._evSelEnd=null;window._evArmed=false;
  window._evCustomOpen=false;
  window._evEditEid=null;
  window._evTimes=[];
  window._evThs=[];
  const n=new Date();
  _evCalY=n.getFullYear();_evCalM=n.getMonth();
  _evSelY=n.getFullYear();_evSelM=n.getMonth();_evSelD=n.getDate();
  _evMount();
}

/* ── 記事/休診表:左邊表格、右邊月曆(跟新增預約同一種排法)。
   視窗只畫一次,之後按什麼就只更新那幾顆的亮暗(_evSync);存檔程式讀 #ev-title、#ev-note 和 window._ev* ── */
let _evCal=null;
function _evIso(){ return `${_evSelY}-${String(_evSelM+1).padStart(2,'0')}-${String(_evSelD).padStart(2,'0')}`; }
function _renderEventModal(){ if(document.getElementById('ev-form')) _evSync(); else _evMount(); }
function _evMount(){
  const chip=(id,label,call,color,hue)=>UI.chip({id,html:label,onclick:call,color,hue});
  const row=(label,html,o)=>UI.row(label,html,Object.assign({lb:!(o&&o.for)},o));
  const left=`<div class="pane"><div class="rows" id="ev-form">
      ${row('類型',`<div class="chips">${chip('ev-k-close','休診<small>擋預約・上公告</small>',"evSetKind('close')")}${chip('ev-k-memo','記事<small>內部行程・不擋預約</small>',"evSetKind('memo')")}</div>`,{req:1})}
      ${row('名稱','<input class="in" id="ev-title">',{req:1,for:'ev-title'})}
      ${row('封鎖時段',`<div class="chips">
          ${chip('ev-b-all','整天',"evPickBlock('all')")}${chip('ev-b-am','早診 9–11',"evPickBlock('am')")}${chip('ev-b-pm','午診 15–17',"evPickBlock('pm')")}${chip('ev-b-eve','晚診 18–20',"evPickBlock('eve')")}
          ${chip('ev-custom',`自訂時段 <span class="vh" id="ev-custom-caret">▾</span>${UI.icon('chevD','s')}`,'evToggleCustom()')}
        </div>
        <div class="time-raw" id="ev-custom-wrap" hidden>
          <span class="time-grp">可複選</span><div class="line"><button type="button" class="btn s right" onclick="evSelectAllTimes()">全選</button><button type="button" class="btn s" onclick="evClearTimes()">清除</button></div>
          ${UI.timeCells(TIMES,{any:true,id:'ev-times-wrap',cellId:t=>'ev-t-'+t.replace(':','-'),onclick:t=>`evToggleTime('${t}')`})}
        </div>`,{req:1})}
      ${row('影響治療師',`<div class="chips">${chip('ev-th-all','全部',"evToggleTh('all')",'',true)}${therapists.map(t=>chip('ev-th-'+t.id,esc(t.name),`evToggleTh(${t.id})`,thColor(t))).join('')}</div>`)}
      ${row('備註（選填）','<textarea class="in s" id="ev-note" rows="2"></textarea>',{for:'ev-note'})}
    </div></div>`;
  const right=`<div class="pane bare" id="ev-cal"></div>`;
  UI.mount(UI.modalHtml({
    title:(window._evEditEid?'修改':'新增')+'記事/休診', size:'l', cls:'at-top', bodyCls:'panes p2', body:left+right,
    primary:{label:window._evEditEid?'儲存修改':(window._evKind==='memo'?'新增記事':'新增休診'),onclick:'submitNewEvent()'},
    cancel:{label:'取消',onclick:'closeModal()'},
    close:'guardedCloseModal()'
  }));
  _evCal=UI.calendar('#ev-cal',{
    value:_evIso(),
    sub:_calSub,
    foot:'<div class="ev-range"><b id="ev-range"></b><span class="muted">點兩個日期＝連續多天</span></div>',   // 月曆每次重畫頁尾都是空的,字由 _evMarkDays 補
    onPick:(ds,d)=>evPickDay(d.getFullYear(),d.getMonth(),d.getDate()),
    onMonth:(y,m)=>{_evCalY=y;_evCalM=m;_evMarkDays();}
  });
  _evSync();
}
function _evOn(id,on){ const b=document.getElementById(id); if(b){b.classList.toggle('on',!!on);b.setAttribute('aria-pressed',on?'true':'false');} }
/* 月曆元件一次只會亮一天,連續多天由這裡把中間那幾天也點亮 */
function _evMarkDays(){
  const a=_evIso(), b=window._evSelEnd||a;
  _evCal.el.querySelectorAll('.cal-d[data-d]').forEach(x=>{const on=x.dataset.d>=a&&x.dataset.d<=b; x.classList.toggle('on',on); x.setAttribute('aria-pressed',on?'true':'false');});
  const e=window._evSelEnd, md=s=>{const d=new Date(s+'T00:00:00');return `${d.getMonth()+1}/${d.getDate()}（${'日一二三四五六'[d.getDay()]}）`;};   // 跟上方日期、當日名單同一種寫法
  const r=document.getElementById('ev-range'); if(r)r.textContent=`已選：${md(a)}${e?` ～ ${md(e)}（${Math.round((new Date(e)-new Date(a))/86400000)+1} 天）`:''}`;
}
function _evSync(){
  const memo=window._evKind==='memo', has=t=>window._evTimes.includes(t);
  _evOn('ev-k-close',!memo); _evOn('ev-k-memo',memo);
  const mb=_mainBtn(); if(mb&&!window._evEditEid&&!mb.dataset.busy) mb.textContent=memo?'新增記事':'新增休診';   // 主按鈕的字跟著類型
  document.getElementById('ev-title').placeholder=memo?'例如：員工會議、教育訓練':'例如：公休、請假、颱風休診';
  // 時段:用診次勾選;「自訂時段」只有記事才有(休診只跟診次)
  const tl=document.getElementById('ev-b-all').closest('.row').firstElementChild.firstChild; if(tl) tl.nodeValue=memo?'時段':'封鎖時段';   // 列名跟著類型:記事不擋預約,不寫「封鎖」(只改顯示)
  const allOn=TIMES.every(has), inBlks=t=>EV_BLK.am.includes(t)||EV_BLK.pm.includes(t)||EV_BLK.eve.includes(t);
  const hasOdd=!allOn&&window._evTimes.some(t=>!inBlks(t)), showCustom=memo&&(window._evCustomOpen||hasOdd);
  _evOn('ev-b-all',allOn); ['am','pm','eve'].forEach(b=>_evOn('ev-b-'+b,EV_BLK[b].every(has)));
  _evOn('ev-custom',showCustom); document.getElementById('ev-custom').hidden=!memo; document.getElementById('ev-custom').setAttribute('aria-expanded',showCustom?'true':'false');
  document.getElementById('ev-custom-caret').textContent=showCustom?'▴':'▾';
  document.getElementById('ev-custom-wrap').hidden=!showCustom;
  TIMES.forEach(t=>_evOn('ev-t-'+t.replace(':','-'),has(t)));
  // 治療師
  const allTh=window._evThs.includes('all');
  _evOn('ev-th-all',allTh); therapists.forEach(t=>_evOn('ev-th-'+t.id,allTh||window._evThs.includes(t.id)));
  // 日期
  _evCal.show(_evCalY,_evCalM); _evMarkDays();
}

function _renderNaCal(){
  if(!_naCal||!document.body.contains(_naCal.el))return;
  _naCal.set(`${_naSelY}-${String(_naSelM+1).padStart(2,'0')}-${String(_naSelD).padStart(2,'0')}`);
  _naCal.show(_naCalY,_naCalM);
}
function _naCalPrev(){_naCalM--;if(_naCalM<0){_naCalM=11;_naCalY--;}_renderNaCal();}
function _naCalNext(){_naCalM++;if(_naCalM>11){_naCalM=0;_naCalY++;}_renderNaCal();}
function naDayPick(y,m,d){
  _naSelY=y;_naSelM=m;_naSelD=d;_renderNaCal();
  // 點日期 → 第三格的當日預約換成那一天
  const p=document.getElementById('na-daytl');
  if(p && p.classList.contains('gone')) toggleDayTimeline();
  else renderDayTimeline();
}
function openNewEventOn(dateStr){
  window._evEditEid=null;
  window._evKind='close';
  window._evSelEnd=null;window._evArmed=true;
  window._evCustomOpen=false;
  const d=new Date(dateStr+'T00:00:00');
  _evCalY=d.getFullYear();_evCalM=d.getMonth();
  _evSelY=d.getFullYear();_evSelM=d.getMonth();_evSelD=d.getDate();
  window._evTimes=[];window._evThs=[];
  _evMount();
}
function editEventOpen(id){
  const a=appointments.find(x=>x.id===id); if(!a)return;
  const m=(a.note||'').match(/(event|memo):(\w+)/); if(!m)return;
  const eid=m[2];
  window._evKind=m[1]==='memo'?'memo':'close';
  window._evEditKind=m[1];
  const rows=appointments.filter(x=>(x.note||'').includes(m[1]+':'+eid)&&(m[1]==='memo'||x.status!=='cancelled'));
  const d=new Date(a.appointment_date+'T00:00:00');
  _evCalY=d.getFullYear();_evCalM=d.getMonth();
  _evSelY=d.getFullYear();_evSelM=d.getMonth();_evSelD=d.getDate();
  window._evTimes=[...new Set(rows.map(r=>r.appointment_time.slice(0,5)))].sort();
  const ths=[...new Set(rows.map(r=>r.therapist_id))];
  window._evThs=ths.includes(null)?['all']:ths;
  window._evEditEid=eid;
  window._evCustomOpen=false;
  const _dts=[...new Set(rows.map(r=>r.appointment_date))].sort();
  if(_dts.length>1){ const l=_dts[0].split('-').map(Number); _evSelY=l[0];_evSelM=l[1]-1;_evSelD=l[2]; window._evSelEnd=_dts[_dts.length-1]; } else { window._evSelEnd=null; }
  window._evArmed=true;
  _evMount();
  document.getElementById('ev-title').value=a.patient_name||'';
  document.getElementById('ev-note').value=a.service||'';
}
function _evCalPrev(){_evCalM--;if(_evCalM<0){_evCalM=11;_evCalY--;}_renderEventModal();}
function _evCalNext(){_evCalM++;if(_evCalM>11){_evCalM=0;_evCalY++;}_renderEventModal();}
function evPickDay(y,m,d){
  const iso=`${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  const startIso=`${_evSelY}-${String(_evSelM+1).padStart(2,'0')}-${String(_evSelD).padStart(2,'0')}`;
  if(!window._evArmed||window._evSelEnd||iso<startIso){ _evSelY=y;_evSelM=m;_evSelD=d; window._evSelEnd=null; window._evArmed=true; }
  else if(iso===startIso){ window._evSelEnd=null; }
  else { window._evSelEnd=iso; }
  _renderEventModal();
}

function evToggleTime(t){
  const idx=window._evTimes.indexOf(t);
  if(idx>=0)window._evTimes.splice(idx,1);else window._evTimes.push(t);
  window._evCustomOpen=true; _evSync();        // 正在點格子,不要因為剛好剩診次時段就自己收起來
}
function evSelectAllTimes(){ window._evTimes=[...TIMES]; window._evCustomOpen=true; _evSync(); }
function evClearTimes(){ window._evTimes=[]; window._evCustomOpen=true; _evSync(); }
function evToggleTh(id){
  if(id==='all'){
    window._evThs=window._evThs.includes('all')?[]:['all'];    // 按全部=四位自動反白;再按=清空
  } else if(window._evThs.includes('all')){
    window._evThs=therapists.map(t=>t.id).filter(x=>x!==id);   // 全亮時點某人=把他熄掉,其餘保留
  } else {
    const idx=window._evThs.indexOf(id);
    if(idx>=0)window._evThs.splice(idx,1);else window._evThs.push(id);       // 點誰亮誰
    if(window._evThs.length===therapists.length)window._evThs=['all'];       // 四位點滿=等於全部
  }
  _evSync();
}
