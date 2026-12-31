/* 九辰後台・行事曆:日/週/月、側邊小日曆與清單、預約小卡、當日名單、拖曳。
   畫面只用 style.css 的 class 與 UI 小元件;色塊的位置、高度、顏色一律用 UI.vars() 給變數。 */

/* ── 換檢視、換日期 ── */
function _markView(){ [['btnDay','day'],['btnWeek','week'],['btnMonth','month']].forEach(([id,v])=>{const b=document.getElementById(id);if(b)b.className=curView===v?'on':'';}); }
function setView(v){ curView=v; _markView(); loadData(); }
/* 換一段日期(日=一天、週=一週、月=一個月)。入口:預約表上「日/週/月」正下方的「前一天/後一天」(admin.html #dateNav,只有「日」有,榮軒 2026-12-31 定);
   「回到今天」在左邊小月曆底下(goToday);也可以點頂端日期標題或小月曆 */
function navigate(dir){
  if(curView==='day')curDate=new Date(curDate.getFullYear(),curDate.getMonth(),curDate.getDate()+dir);
  else if(curView==='week')curDate=new Date(curDate.getFullYear(),curDate.getMonth(),curDate.getDate()+dir*7);
  else curDate=new Date(curDate.getFullYear(),curDate.getMonth()+dir,1);
  miniCalDate=new Date(curDate.getFullYear(),curDate.getMonth(),1);   // 跨月時左邊小月曆跟著翻
  loadData();
}
function goToday(){curDate=new Date();miniCalDate=new Date(curDate.getFullYear(),curDate.getMonth(),1);loadData();}   // 左邊小月曆底下「回到今天」:日/週/月各自回到含今天的那一段,小月曆也翻回本月

function render(){
  if(curPage!=='calendar')return;   // 病人頁開著時不要蓋掉
  _setBusy(false);_bmDrawn=_bmSig();
  document.body.classList.add('page-cal');
  _markView();renderThTabs();renderDateLabel();renderStats();
  if(curView==='day')renderDay();
  else if(curView==='week')renderWeek();
  else renderMonth();
  renderMiniCal();
}

/* ── 側邊:小日曆(點日期→主畫面跳到那天,日/週/月不變)、今日備註、今日預約 ── */
function renderMiniCal(keepList){   // keepList=只換月曆,底下的今日清單留著
  const panel=document.getElementById('miniCalPanel');
  if(!panel)return;
  panel.hidden=curPage!=='calendar'; if(panel.hidden)return;
  const list=keepList?panel.querySelector('#day-sidebar'):null, now=new Date();
  panel.innerHTML=`<div class="card tight" id="miniCal"></div>${renderDayNotesPanel()}${!keepList&&curView==='day'?_dayListHtml():''}`;
  if(list)panel.appendChild(list);
  const ws=getWeekStart(curDate), we=new Date(ws); we.setDate(ws.getDate()+6);
  const markWeek=()=>{ if(curView==='week')panel.querySelectorAll('.cal-d[data-d]').forEach(b=>b.classList.toggle('wk',b.dataset.d>=fmtDate(ws)&&b.dataset.d<=fmtDate(we))); };   // 週檢視:整週淡淡標起來
  UI.calendar('#miniCal',{mini:true,value:fmtDate(curDate),onPick:pickMiniDate,
    onMonth:(y,m)=>{miniCalDate=new Date(y,m,1);markWeek();},
    foot:`<button type="button" class="btn s" onclick="goToday()">回到今天</button><b>${now.getMonth()+1}/${now.getDate()}（${DAYS[now.getDay()]}）</b>`
  }).show(miniCalDate.getFullYear(),miniCalDate.getMonth());
  markWeek();
}
function miniCalNav(dir){
  miniCalDate=new Date(miniCalDate.getFullYear(),miniCalDate.getMonth()+dir,1);
  renderMiniCal(true);
}
function _goDate(ds){ const [y,mo,d]=ds.split('-').map(Number); curDate=new Date(y,mo-1,d); miniCalDate=new Date(y,mo-1,1); }
function pickMiniDate(ds){ _goDate(ds); loadData(); }                              // 日→該日/週→該週/月→該月
function gotoDayView(ds){ _goDate(ds); curView='day'; _markView(); loadData(); }   // 月檢視點某天→那天的日檢視

function _dayRows(ds){ return getFiltered(ds).filter(a=>a.status!=='cancelled').sort((a,b)=>a.appointment_time.localeCompare(b.appointment_time)); }

// 今日備註:只列出當天有備註的預約
function renderDayNotesPanel(){
  const ds=fmtDate(curDate);
  const rows=appointments.filter(a=>a.appointment_date===ds&&a.status!=='cancelled'&&!isEvent(a)&&noteText(a))
    .sort((a,b)=>a.appointment_time.localeCompare(b.appointment_time));
  if(!rows.length)return '';
  return `<section class="card tight side-notes"><div class="side-t">${UI.tile('note','s')}今日備註<small>${rows.length} 則</small></div><div class="list">${rows.map(a=>`
    <button type="button" class="nt" onclick="openModal(${a.id})"><span class="line tight"><time>${a.appointment_time.slice(0,5)}</time><b>${esc(a.patient_name)}</b>${proxyOf(a)?UI.tag('代約','proxy'):''}</span>${UI.tag(noteText(a),'note')}</button>`).join('')}</div></section>`;
}

// 今日預約:日檢視才有;可以收起來(這次開著後台期間記住)
let _dayListOff=false;
const _listBtn=()=>_dayListOff?'<span class="vh">‹</span>顯示清單':'隱藏清單<span class="vh">›</span>';
function _dayListHtml(){
  const ds=fmtDate(curDate), lv=_leaveGroups(ds).filter(g=>isEvent(g.a)), rows=_dayRows(ds).filter(a=>!isEvent(a));   // 休診:一位一條(寫法同上面那排標籤),不再一格一列
  const lvHtml=lv.map(g=>`<button type="button" class="mini-appt" onclick="${g.open}"${UI.vars({c:g.t?thColor(g.t):''})}><span class="grow wrap"><b>${esc(g.text)}</b></span>${UI.tag('休診','event')}</button>`).join('');
  return `<section class="card tight" id="day-sidebar">
    <div class="side-t">${UI.tile('list','s')}今日預約<span class="muted small">${rows.length+lv.length} 筆</span><button type="button" class="linkbtn small right" id="sidebarToggle" onclick="toggleDaySidebar()">${_listBtn()}</button></div>
    <div class="side-list" id="dayList"${_dayListOff?' hidden':''}>${lvHtml}${rows.length||lv.length?rows.map(a=>{ const n=noteText(a);
      return `<button type="button" class="mini-appt g" onclick="openModal(${a.id})"${UI.vars({c:apptBorder(a)})}><time>${a.appointment_time.slice(0,5)}</time><span class="nm">${thCode(a)?`<i>${esc(thCode(a))}</i>`:''}<b>${esc(a.patient_name)}${bm(a)}</b></span>${a.type==='new'?UI.tag('初診','new'):UI.tag('回診','return')}<small>${esc(a.patient_phone||'—')}</small>${n?UI.tag(n.slice(0,24)+(n.length>24?'…':''),'note'):''}</button>`; }).join('')
    :UI.empty({icon:'calendar',title:'今日無預約'})}</div></section>`;
}
function toggleDaySidebar(){
  _dayListOff=!_dayListOff;
  const l=document.getElementById('dayList'), b=document.getElementById('sidebarToggle');
  if(l)l.hidden=_dayListOff; if(b)b.innerHTML=_listBtn();
}

/* ── 日、週共用的零件 ── */
const _fg=c=>lumOf(c)>165?' dark':'';                         // 代表色太淺(例如未指定的黃)→深字
/* 時間軸顯示範圍(日、週大表與預約表的「當日預約」面板共用這一個函式):預設從 TL_START 開始;
   那個範圍有預約(或表單上選的時間)更早,就往前延伸到那一筆的整點。只管顯示;可以約的時間(TIMES)不變 */
const TL_START='08:00';
const TL_TAIL=1;   // 最後多畫一格(23:30–24:00),把時間軸畫到半夜 12 點。那一格只是畫出來:可以約的時間(TIMES)最晚 23:00 開始、23:30 結束,跟原本一樣,所以它不能點、拖到它會停在 23:30
function tlTimes(used){ let i0=TIMES.indexOf(TL_START); (used||[]).forEach(t=>{ const i=TIMES.indexOf(String(t||'').slice(0,3)+'00'); if(i>=0&&i<i0)i0=i; }); return TIMES.slice(i0); }
const _tlUsed=dates=>appointments.filter(a=>dates.includes(a.appointment_date)&&a.status!=='cancelled'&&!isEvent(a)&&!isMemo(a)).map(a=>a.appointment_time);
let TL=tlTimes();            // 大表現在畫的那幾格(renderDay / renderWeek 開頭重算)
const _at=(top,h)=>({top:`calc(var(--slot) * ${top})`,h:`calc(var(--slot) * ${h})`});
const _hoursHtml=()=>`<div class="tg-hours">${TL.filter(isHourMark).map(t=>`<span>${fmtAmPm(t)}</span>`).join('')}<span class="end">${fmtAmPm('00:00')}</span></div>`;
const _gridVars=()=>UI.vars({slot:SLOT_H+'px',n:TL.length+TL_TAIL});

// 休診/記事不進時間軸(不擋著約診),同一組合成一張,釘在最上面
function _leaveGroups(ds){
  // 同一天、同一位、同一個名稱的格子合成一組(不管當初分幾次標、中間有沒有斷開),一組一條標籤
  const m=new Map(), mn=t=>{const p=t.split(':').map(Number);return p[0]*60+p[1];};
  getFiltered(ds).filter(a=>(isEvent(a)&&a.status!=='cancelled')||isMemo(a)).slice().sort((a,b)=>a.appointment_time.localeCompare(b.appointment_time)).forEach(a=>{
    const k=(isMemo(a)?'m':'e')+'|'+(a.therapist_id==null?'all':a.therapist_id)+'|'+(a.patient_name||'');
    let g=m.get(k); if(!g){ const t=therapists.find(x=>x.id===a.therapist_id); g={a,t,who:a.therapist_id==null?(isMemo(a)?'':'全院'):(t?t.name:''),name:a.patient_name||'',spans:[],parts:new Map()}; m.set(k,g); }
    const st=mn(a.appointment_time.slice(0,5)), add=sp=>{const last=sp[sp.length-1]; if(last&&st<=last[1]) last[1]=Math.max(last[1],st+30); else sp.push([st,st+30]);};
    add(g.spans);
    let p=g.parts.get(a.note||''); if(!p){ p={id:a.id,spans:[]}; g.parts.set(a.note||'',p); } add(p.spans);   // 當初分幾次標的就有幾組(同一次標的備註欄開頭相同),各自記最早那一格
  });
  const sh=SLOT_GROUPS.map(g=>[g.name,g.slots]);   // 三診的名字與格子:core.js 的 SLOT_GROUPS(排班用的同一份)
  return [...m.values()].map(g=>{ g.parts=[...g.parts.values()].map(p=>({id:p.id,text:UI.leaveText({who:'',name:g.name,spans:p.spans,shifts:sh})}));
    g.open=g.parts.length>1?`leavePick('${ds}',${g.a.id})`:`openModal(${g.a.id})`;   // 只有一組照舊直接開;兩組以上先列出來選
    g.text=UI.leaveText({who:g.who,name:g.name,spans:g.spans,shifts:sh}); return g; });
}
/* 合併的標籤底下有兩組以上:先列出各組(時段+名稱),點哪一組開哪一組的詳情。日/週/月/當日名單/左側清單共用 */
function leavePick(ds,id){
  const g=_leaveGroups(ds).find(x=>x.a.id===id); if(!g)return; if(g.parts.length<2){ openModal(id); return; }
  closeDayPopover();
  UI.mount(UI.modalHtml({title:g.text, sub:'分 '+g.parts.length+' 次標的，請選要看哪一組', size:'s', cancel:{label:'關閉'},
    body:`<div class="list">${g.parts.map(p=>`<button type="button" class="pop-i" onclick="openModal(${p.id})"><i class="dot"${UI.vars({c:_evC(g.a)})}></i><b>${esc(p.text)}</b></button>`).join('')}</div>`}));
}
function _eventChips(ds){
  return _leaveGroups(ds).map(g=>`<button type="button" class="evt ${isMemo(g.a)?'memo':'rest'}" onclick="event.stopPropagation();${g.open}" title="${esc(g.text)}"${UI.vars({c:g.t?thColor(g.t):''})}><b>${esc(g.text)}</b></button>`).join('');
}

// 名字拆成「姓」和「其餘」:同時段並排太多人、一塊只剩三四十點寬時,樣式會只留姓(完整姓名在滑鼠提示;字本身沒少)
function _nm2(n){ n=String(n||''); const c=Array.from(n); return c.length>1?esc(c[0])+'<span class="ev-r">'+esc(c.slice(1).join(''))+'</span>':esc(n); }
// 一天的那一欄:格線是背景畫的;連續時段合成一塊。同時段有好幾位=交疊堆層(跟原本的後台一樣):第 col 欄從 col/cols 開始、一路延伸到右邊,後面的欄疊在上層(--z);點哪一塊哪一塊浮到最上(.lift)
function _dayCol(ds,rows,cls,extra){
  const items=groupConsecutiveAppts(rows).map(g=>{const s=TL.indexOf(g[0].appointment_time.slice(0,5));return{g,s,e:s+g.length};}).filter(x=>x.s>=0&&!isEvent(x.g[0]));
  layoutOverlap(items);
  const blocks=items.map(it=>{ const a=it.g[0], n=it.g.length, c=apptBg(a), rng=a.appointment_time.slice(0,5)+' – '+slotEnd(it.g[n-1].appointment_time), parts=partsText(a), p=_at(it.s,n);
    return `<div class="ev appt-block${n===1?' one':''}${_fg(c)}" draggable="true" data-id="${a.id}" title="${esc(a.patient_name)} ${rng}"
      ondragstart="onDragStart(event,${a.id})" ondragend="onDragEnd(event)" onclick="event.stopPropagation();apptClick(this,${a.id},event)"
      ${UI.vars({c,top:p.top,h:p.h,l:(it.col/it.cols*100).toFixed(2)+'%',w:((it.cols-it.col)/it.cols*100).toFixed(2)+'%',z:it.col||''})}><div class="ev-n"><i class="ev-th">${esc(thCode(a))}<small class="vh">—</small></i><b>${_nm2(a.patient_name)}${bm(a)}</b>${apptLabel(a)?`<i class="ev-tag">${apptLabel(a)}</i>`:''}</div><span class="ev-t">${rng}</span>${parts?`<span class="ev-p">${esc(parts)}</span>`:''}</div>`; }).join('');
  return `<div class="tg-col${cls||''}" data-ds="${ds}" onmousedown="calSelStart(event,this,'${ds}')" ondragover="onCellDragOver(event)" ondrop="onCellDrop(event,'${ds}','')">${blocks}${extra||''}<div class="tg-off" onmousedown="event.stopPropagation()"></div></div>`;
}

/* ── 日檢視:一眼看整天、所有治療師 ── */
function renderDay(){
  TL=tlTimes(_tlUsed([fmtDate(curDate)]));
  const ds=fmtDate(curDate), chips=_eventChips(ds); let now='';
  if(ds===fmtDate(new Date())){ const n=new Date(), mins=n.getHours()*60+n.getMinutes()-(+TL[0].slice(0,2))*60; if(mins>=0)now=`<div class="now"${UI.vars({top:`calc(var(--slot) * ${(mins/30).toFixed(2)})`})}></div>`; }   // 從時間軸的第一格起算
  document.getElementById('mainContent').innerHTML=`<section class="card pad0 fill" id="day-layout">
    <div class="evts day">${chips}</div>
    <div class="cal-scroll" id="day-scroll"><div class="tgrid"${_gridVars()}>${_hoursHtml()}${_dayCol(ds,_dayRows(ds),'',now)}</div></div></section>`;
  _dnPlace(); scrollCalToFirst('day-scroll');
}
/* 前一天/後一天:對齊「日/週/月」的中間。日期字長短會讓日/週/月左右移,所以同一個視窗寬度只對一次,連點時按鈕才不會跑掉。
   休診/記事的標籤排到它那裡時,塞一格空位讓後面的標籤跳過去(只有第一排會碰到) */
let _dnW=0,_dnX=0;
function _dnPlace(){
  const n=document.getElementById('dateNav'), row=document.querySelector('#day-layout>.evts'); if(!n||n.hidden||!row)return;
  const g=document.getElementById('calGrid').getBoundingClientRect(), w=n.offsetWidth;
  if(_dnW!==innerWidth){ const t=document.getElementById('viewToggle').getBoundingClientRect(); _dnW=innerWidth; _dnX=Math.round(Math.max(8,Math.min(t.left+t.width/2-w/2-g.left,g.width-w-16))); n.style.setProperty('--x',_dnX+'px'); }
  row.querySelectorAll('.gap').forEach(e=>e.remove());
  const x=n.getBoundingClientRect().left, top=row.firstElementChild&&row.firstElementChild.offsetTop; let end=row.getBoundingClientRect().left+8;
  for(const e of [...row.children]){ const r=e.getBoundingClientRect(); if(e.offsetTop!==top)break; if(r.right+8>x){ e.insertAdjacentHTML('beforebegin','<i class="gap"'+UI.vars({w:Math.max(0,Math.round(x+w-end-8))+'px'})+'></i>'); break; } end=r.right; }
}
window.addEventListener('resize',()=>{ if(curPage==='calendar'&&curView==='day')_dnPlace(); });

/* ── 週檢視 ── */
function renderWeek(){
  const ws=getWeekStart(curDate), today=fmtDate(new Date());
  const days=Array.from({length:7},(_,i)=>{const d=new Date(ws);d.setDate(ws.getDate()+i);return d;});
  TL=tlTimes(_tlUsed(days.map(fmtDate)));
  const head=days.map(d=>{ const ds=fmtDate(d), lb=lunarLabel(d);
    return `<div class="tg-day${ds===today?' today':''}${d.getDay()===0?' sun':''}"><div class="tg-day-h"><span>${DAYS[d.getDay()]}</span><b>${d.getDate()}</b>${lb.lunar?`<small${lb.hot?' class="hot"':''}>${lb.lunar}</small>`:''}${lb.holiday?`<small class="hot">${lb.holiday}</small>`:''}</div>${_eventChips(ds)}</div>`; }).join('');
  document.getElementById('mainContent').innerHTML=`<section class="card pad0 fill" id="week-layout">
    <div class="wk-head"><i></i>${head}</div>
    <div class="cal-scroll" id="week-scroll"><div class="tgrid week"${_gridVars()}>${_hoursHtml()}${days.map(d=>{const ds=fmtDate(d);return _dayCol(ds,_dayRows(ds),ds===today?' today':'');}).join('')}</div></div></section>`;
  scrollCalToFirst('week-scroll');
}

// 打開時停在有預約的地方:整段放得下就置中,放不下就從第一筆開始;沒有預約停在中午
function scrollCalToFirst(id){
  const c=document.getElementById(id);if(!c)return;
  if(window._noAutoScroll){window._noAutoScroll=false;return;}   // 拖放/存檔後的重畫不要自動捲
  const at=getFiltered(curView==='day'?fmtDate(curDate):null).filter(a=>a.status!=='cancelled'&&!isEvent(a)).map(a=>TL.indexOf(a.appointment_time.slice(0,5))).filter(i=>i>=0);
  const noon=TL.indexOf('12:00'), first=at.length?Math.min(...at):noon, last=at.length?Math.max(...at):noon;
  const y0=c.querySelector('.tg-col').getBoundingClientRect().top-c.getBoundingClientRect().top+c.scrollTop;
  const mid=y0+(first+last+1)/2*SLOT_H-c.clientHeight/2;
  c.scrollTop=Math.max(0,Math.round(Math.min(mid,y0+first*SLOT_H-12)));
}

/* ── 月檢視 ── */
const _monthRows=ds=>getFiltered(ds).filter(a=>a.status!=='cancelled'||isMemo(a));
const _evCls=a=>isMemo(a)?' memo':isEvent(a)?' rest':_fg(apptBg(a));
function _evC(a){ if(!isMemo(a)&&!isEvent(a))return apptBg(a); const t=therapists.find(x=>x.id===a.therapist_id); return t?thColor(t):''; }
function renderMonth(){
  const y=curDate.getFullYear(), m=curDate.getMonth(), first=new Date(y,m,1).getDay(), dim=new Date(y,m+1,0).getDate(), today=fmtDate(new Date());
  let cells='';
  for(let i=0;i<Math.ceil((first+dim)/7)*7;i++){
    const n=i-first+1; if(n<1||n>dim){cells+='<div class="mcell out"></div>';continue;}
    const d=new Date(y,m,n), ds=fmtDate(d), lb=lunarLabel(d), lv=_leaveGroups(ds), groups=groupConsecutiveAppts(_monthRows(ds).filter(a=>!isEvent(a)&&!isMemo(a))), more=Math.max(0,groups.length-3)+Math.max(0,lv.length-3);   // 休診/記事另外放一行(.mlv,最多 3 條),不佔預約的三筆額度;沒顯示出來的(預約+休診)都算進「還有 N 個」
    cells+=`<div class="mcell${ds===today?' today':''}${d.getDay()===0?' sun':''}" onclick="gotoDayView('${ds}')"><div class="mcell-d"><b>${n}</b>${lb.lunar?`<small${lb.hot?' class="hot"':''}>${lb.lunar}</small>`:''}${lb.holiday?`<small class="hot">${lb.holiday}</small>`:''}</div>${lv.length?`<div class="mlv">${lv.slice(0,3).map(g=>`<button type="button" class="mev${_evCls(g.a)}" onclick="event.stopPropagation();${g.open}" title="${esc(g.text)}"${UI.vars({c:_evC(g.a)})}><b>${esc(g.text)}</b></button>`).join('')}</div>`:''}${groups.slice(0,3).map(g=>{
      const a=g[0], k=g.length, t0=a.appointment_time.slice(0,5);
      return `<button type="button" class="mev${_evCls(a)}" onclick="event.stopPropagation();openModal(${a.id})" title="${esc(a.patient_name)} ${t0} – ${slotEnd(g[k-1].appointment_time)}"${UI.vars({c:_evC(a)})}>${thCode(a)?`<i>${esc(thCode(a))}<small class="vh">—</small></i>`:''}<b>${esc(a.patient_name)}${bm(a)}</b>${!isEvent(a)&&a.type==='new'&&!isMemo(a)?'<i class="ev-tag">初</i>':!isEvent(a)&&a.type==='new'?'<small class="vh">初</small>':''}<span>${t0}${k>1?'-'+g[k-1].appointment_time.slice(0,5):''}</span></button>`; }).join('')}${more>0?`<button type="button" class="mmore" onclick="event.stopPropagation();openDayPopover('${ds}',event)">還有 ${more} 個 ›</button>`:''}</div>`;
  }
  document.getElementById('mainContent').innerHTML=`<section class="card pad0 fill" id="month-layout"><div class="card-b mcal"><div class="mgrid-w">${DAYS.map(d=>`<span>${d}</span>`).join('')}</div><div class="mgrid">${cells}</div></div></section>`;
}

/* ── 浮在畫面上的小卡(預約小卡、當日名單)── */
function _popAt(pop,x,y){ pop.style.setProperty('--x',Math.round(x)+'px'); pop.style.setProperty('--y',Math.round(y)+'px'); }

// 月檢視「還有 N 個」→ 當日完整名單
function openDayPopover(ds,ev){
  closeDayPopover();
  const lv=_leaveGroups(ds), list=_monthRows(ds).filter(a=>!isEvent(a)&&!isMemo(a)).sort((a,b)=>a.appointment_time.localeCompare(b.appointment_time)), d=new Date(ds+'T00:00:00');
  const pop=document.createElement('div'); pop.id='dayPopover'; pop.className='pop at names';
  pop.innerHTML=`<div class="pop-h"><h2>${d.getMonth()+1}/${d.getDate()}（${DAYS[d.getDay()]}）</h2><button type="button" class="ibtn s" onclick="closeDayPopover()" title="關閉" aria-label="關閉">${UI.icon('x')}</button></div>
    <div class="pop-l">${lv.map(g=>`<button type="button" class="pop-i" onmousedown="closeDayPopover();${g.open}"><i class="dot"${UI.vars({c:_evC(g.a)})}></i><span class="nm"><b>${esc(g.text)}</b></span></button>`).join('')}${list.length||lv.length?list.map(a=>`<button type="button" class="pop-i" onmousedown="closeDayPopover();openModal(${a.id})"><i class="dot"${UI.vars({c:_evC(a)})}></i><time>${a.appointment_time.slice(0,5)}</time><span class="nm">${thCode(a)?`<i>${esc(thCode(a))}<small class="vh">—</small></i>`:''}<b>${esc(a.patient_name)}</b></span>${!isEvent(a)&&a.type==='new'?(isMemo(a)?'<small class="vh">初</small>':UI.tag('初','new')):''}</button>`).join(''):UI.empty({icon:'calendar',title:'無預約'})}</div>
    <div class="pop-f"><button type="button" class="btn s block" onmousedown="closeDayPopover();gotoDayView('${ds}')">看當日完整檢視 ›</button></div>`;
  document.body.appendChild(pop);
  const pad=8, x=(ev&&ev.clientX!=null)?ev.clientX:innerWidth/2, y=(ev&&ev.clientY!=null)?ev.clientY:innerHeight/2;
  _popAt(pop,Math.max(pad,Math.min(x,innerWidth-pop.offsetWidth-pad)),Math.max(pad,Math.min(y,innerHeight-pop.offsetHeight-pad)));
  setTimeout(()=>document.addEventListener('mousedown',_dayPopoverOutside),0);
}
function _dayPopoverOutside(e){ const p=document.getElementById('dayPopover'); if(p&&!p.contains(e.target))closeDayPopover(); }
function closeDayPopover(){ const p=document.getElementById('dayPopover'); if(p)p.remove(); document.removeEventListener('mousedown',_dayPopoverOutside); }

// 點預約色塊:那一塊浮起來,跳出小卡;記事/休診直接開原本的視窗
function _dropLift(){ document.querySelectorAll('.appt-block.lift').forEach(b=>b.classList.remove('lift')); }
function apptClick(el,id,ev){
  _dropLift(); el.classList.add('lift');
  const a=appointments.find(x=>x.id===id);
  if(a&&isEvent(a)){ openModal(id); return; }
  openApptPopover(el,id,ev);
}
function openApptPopover(el,id,ev){
  closeApptPopover();
  const a=appointments.find(x=>x.id===id); if(!a){ openModal(id); return; }
  const d=new Date(a.appointment_date+'T00:00:00');
  // 連續時段(如 60 分=兩格)顯示完整起訖
  const grp=groupConsecutiveAppts(appointments.filter(x=>x.appointment_date===a.appointment_date&&x.status!=='cancelled')).find(g=>g.some(x=>x.id===id))||[a];
  const px=proxyOf(a), note=noteText(a), parts=partsText(a), isNew=a.type==='new';
  const row=(ic,html)=>`<div class="pop-r">${UI.icon(ic,'s')}<div>${html}</div></div>`;
  const pop=document.createElement('div'); pop.id='apptPop'; pop.className='pop at appt-pop'; pop.style.setProperty('--c',apptBg(a));
  pop.onclick=e=>e.stopPropagation();
  pop.innerHTML=`<div class="pop-h"><h2><span class="no" id="popNo">${esc(chartNo(a.patient_name))}</span>${esc(a.patient_name)}${bm(a)}</h2>${isNew?UI.tag('初診','new'):''}<button type="button" class="ibtn s" onclick="closeApptPopover()" title="關閉" aria-label="關閉">${UI.icon('x')}</button></div>
    ${row('clock',`${d.getMonth()+1}月${d.getDate()}日（週${DAYS[d.getDay()]}）　<b>${a.appointment_time.slice(0,5)} – ${slotEnd(grp[grp.length-1].appointment_time)}</b>`)}
    ${row('user',esc(getThName(a.therapist_id)))}
    ${a.patient_phone?row('phone',esc(a.patient_phone)):''}${px?row('users',`代約：${esc(px.name)} 治療師`):''}${parts?row('body',esc(parts)):''}${note?row('note',esc(note)):''}
    <div class="pop-a"><button type="button" class="btn s" onclick="closeApptPopover();trkFromAppt('${esc(a.patient_name).replace(/'/g,'')}')">${UI.icon('clipboard')}治療紀錄</button>${isNew?`<button type="button" class="btn s" onclick="closeApptPopover();openIntakeView(${id})">${UI.icon('note')}初診問卷</button>`:''}</div>
    <div class="pop-f"><button type="button" class="btn s danger" onclick="closeApptPopover();cancelAppt(${id})">取消預約</button><span class="sp"></span><button type="button" class="btn s" onclick="closeApptPopover();openModal(${id})">修改</button><button type="button" class="btn s primary" onclick="bookNext(${id})">約下次</button></div>`;
  document.body.appendChild(pop);
  if(!patients.length) loadPatients().then(()=>{ const n=pop.querySelector('#popNo'); if(n)n.textContent=chartNo(a.patient_name); }).catch(()=>{});   // 剛開後台名單還沒到:到了再補上
  // 貼著游標的右上方(離手最近);上面放不下改右下,右邊放不下改左邊
  const pw=pop.offsetWidth, ph=pop.offsetHeight, gap=6, pad=8, r=el.getBoundingClientRect();
  const ax=(ev&&ev.clientX!=null)?ev.clientX:r.right, ay=(ev&&ev.clientY!=null)?ev.clientY:r.top;
  let x=ax+gap, y=ay-ph-gap;
  if(y<pad)y=ay+gap+pad;
  if(x+pw>innerWidth-pad)x=ax-pw-gap;
  _popAt(pop,Math.max(pad,x),Math.max(pad,Math.min(y,innerHeight-ph-pad)));
  setTimeout(()=>document.addEventListener('click',closeApptPopover,{once:true}),0);   // 點小卡以外的地方就關
}
function closeApptPopover(){ const p=document.getElementById('apptPop'); if(p)p.remove(); }

/* ── 拖色塊改時間 ── */
function onDragStart(e,id){
  dragApptId=id;
  e.dataTransfer.effectAllowed='move';
  e.dataTransfer.setData('text/plain',id);
  const el=e.target; setTimeout(()=>{if(el&&dragApptId===id)el.classList.add('drag');},0);
  const a=appointments.find(x=>x.id===id);
  if(a){
    window._dragName=a.patient_name;
    window._dragLen=(groupConsecutiveAppts(appointments.filter(x=>x.appointment_date===a.appointment_date&&x.status!=='cancelled')).find(g=>g.some(x=>x.id===id))||[a]).length;
    dragGhost=document.createElement('div');
    dragGhost.className='drag-ghost'+_fg(apptBg(a));
    dragGhost.style.setProperty('--c',apptBg(a));
    dragGhost.textContent=a.patient_name;
    document.body.appendChild(dragGhost);
    e.dataTransfer.setDragImage(dragGhost,-999,-999);
  }
  document.addEventListener('dragover',updateGhostPos);
}
// 依游標位置算「拖到哪一天、哪個時間」
function dragTargetAt(e){
  const cols=[...document.querySelectorAll('#day-scroll .tg-col,#week-scroll .tg-col')];
  const col=curView==='day'?cols[0]:cols.find(c=>{const r=c.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<r.right;});
  if(!col)return null;
  const i=Math.floor((e.clientY-col.getBoundingClientRect().top)/SLOT_H);
  if(i<0||i>=TL.length)return null;
  return {col,i,date:col.dataset.ds,time:TL[i],wd:curView==='week'?DAYS[new Date(col.dataset.ds+'T00:00:00').getDay()]:null};
}
function updateGhostPos(e){   // 小標籤跟著游標,寫出會落在哪個時間;那一格同時亮起來
  if(!dragGhost)return;
  _popAt(dragGhost,e.clientX+12,e.clientY-20);
  const t=dragTargetAt(e);
  dragGhost.textContent=(window._dragName||'')+(t?('　▸ '+(t.wd?('週'+t.wd+' '):'')+t.time):'');
  let box=document.getElementById('cal-drop');
  if(!t){ if(box)box.remove(); return; }
  if(!box){ box=document.createElement('div'); box.id='cal-drop'; box.className='ev-ghost'; }
  if(box.parentElement!==t.col)t.col.appendChild(box);
  const p=_at(t.i,window._dragLen||1); box.style.setProperty('--top',p.top); box.style.setProperty('--h',p.h);
}
function onDragEnd(){
  document.querySelectorAll('.appt-block.drag').forEach(el=>el.classList.remove('drag'));
  const box=document.getElementById('cal-drop'); if(box)box.remove();
  if(dragGhost){dragGhost.remove();dragGhost=null;}
  document.removeEventListener('dragover',updateGhostPos);
  dragApptId=null;
}
function onCellDragOver(e){ e.preventDefault(); if(dragApptId)e.dataTransfer.dropEffect='move'; }

// 重畫但保留目前捲動位置:拖放、存檔、同步後畫面不會跳
function renderKeepScroll(){
  if(curPage!=='calendar')return;
  const sc=()=>document.querySelector('#day-scroll,#week-scroll,#month-layout .mcal'), pn=document.getElementById('miniCalPanel');
  const id=sc()&&(sc().id||'month'), top=sc()?sc().scrollTop:0, pnTop=pn?pn.scrollTop:0;
  window._noAutoScroll=true;
  render();
  window._noAutoScroll=false;   // 月檢視用不到這個記號→要收掉,免得下次換日不會捲到預約位置
  if(sc()&&(sc().id||'month')===id)sc().scrollTop=top;
  if(pn)pn.scrollTop=pnTop;
}

/* ── 在空白處點一下(30 分)或拖出一段 → 開新增預約 ── */
function calSelStart(e,container,date){
  if(e.button!==0)return;
  if(e.target.closest('.appt-block'))return;   // 點在預約上→交給拖移
  _dropLift();
  const i=Math.floor((e.clientY-container.getBoundingClientRect().top)/SLOT_H);
  if(i<0||i>=TL.length)return;
  _calSel={cont:container,date,a:i,b:i,moved:false};
  _calDrawSel();
  document.addEventListener('mousemove',_calSelMove);
  document.addEventListener('mouseup',_calSelUp);
  e.preventDefault();
}
function _calSelMove(e){
  if(!_calSel)return;
  const i=Math.max(0,Math.min(TL.length-1,Math.floor((e.clientY-_calSel.cont.getBoundingClientRect().top)/SLOT_H)));
  if(i!==_calSel.a)_calSel.moved=true;
  _calSel.b=i;_calDrawSel();
}
function _calDrawSel(){
  if(!_calSel)return;
  const lo=Math.min(_calSel.a,_calSel.b), n=Math.abs(_calSel.a-_calSel.b)+1, p=_at(lo,n);
  let el=document.getElementById('cal-selbox');
  if(!el){el=document.createElement('div');el.id='cal-selbox';el.className='ev-ghost';}
  if(el.parentElement!==_calSel.cont)_calSel.cont.appendChild(el);
  el.style.setProperty('--top',p.top);el.style.setProperty('--h',p.h);
}
function _calSelUp(){
  document.removeEventListener('mousemove',_calSelMove);
  document.removeEventListener('mouseup',_calSelUp);
  const box=document.getElementById('cal-selbox');if(box)box.remove();
  if(!_calSel)return;
  const sel=_calSel;_calSel=null;
  const lo=Math.min(sel.a,sel.b), hi=Math.max(sel.a,sel.b);
  openNewApptRange(sel.date,TL[lo],slotEnd(TL[hi]));   // 單點＝30分、拖曳＝整段
}
function openNewApptRange(date,startT,endT){
  openNewApptAt(date,startT);
  const eEl=document.getElementById('na-end');if(eEl)eEl.value=endT;naTimeUiSync();
  if(typeof renderDayTimeline==='function')renderDayTimeline();
}
