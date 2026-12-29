/* 九辰後台・病人頁:名單、就診紀錄、治療紀錄與小彈窗、收據紀錄清單、新增/編輯病人 */


function openTracking(name){
  localStorage.setItem('ptrack_open', name);
  if(window.trkFromAppt) trkFromAppt(name);
}

/* ── 新增/編輯病人 ──
   存檔程式(core.js)照欄位 id 讀:np-* / ep-*;部位放在 window._npParts / _editParts;
   生日、初診日期的值在藏起來的格子裡(UI.dateHtml),看得到的那格可以直接打字,也可以按月曆選。 */
function _ptRows(k,p){   // k='np' 新增、'ep' 編輯
  p=p||{};
  const row=(label,id,html,o)=>UI.row(label,html,Object.assign({for:id},o));
  const fn=k==='np'?'npTogglePart':'epTogglePart';
  return `<div class="rows">
    ${row('姓名',k+'-name',`<input class="in" id="${k}-name" value="${esc(p.name||'')}">`,{req:1})}
    ${row('電話',k+'-phone',`<input class="in" id="${k}-phone" type="tel" value="${esc(p.phone||'')}">`)}
    ${row('治療部位','',UI.chipsHtml({id:k+'-parts',multi:true,value:p.body_parts||[],items:BODY_PARTS.map(b=>({v:b,label:b,onclick:`${fn}('${b}')`}))}),{note:'（可多選）'})}
    ${row('生日',k+'-birthday-t',UI.dateHtml({id:k+'-birthday',value:p.birthday}))}
    ${row('初診日期',k+'-first-t',UI.dateHtml({id:k+'-first',value:p.first_visit,ph:'例：2026-01-15'}))}
    ${row('備註',k+'-note',`<textarea class="in" id="${k}-note"${k==='np'?' placeholder="過敏、慢性病、特殊注意事項…"':''}>${esc(p.note||'')}</textarea>`)}
  </div>`;
}
/* 從治療紀錄小視窗裡打開表單:小視窗退到表單後面 */
function _trkUnder(){ const m=document.getElementById('trkModal'); if(m)m.classList.add('under'); }

function openNewPatient(){
  window._npParts=[];
  UI.mount(UI.modalHtml({
    title:'新增病人資料', body:_ptRows('np'),
    primary:{label:'儲存', onclick:'if(UI.datesOk())submitNewPatient()'},
    cancel:{label:'取消', onclick:'closeModal()'},
    close:'guardedCloseModal()'
  }));
  _trkUnder();
}

/* 標籤鈕會自己換亮,這裡只記住選了哪些 */
function npTogglePart(p){
  if(!window._npParts)window._npParts=[];
  const idx=window._npParts.indexOf(p);
  if(idx>=0)window._npParts.splice(idx,1);else window._npParts.push(p);
}
function epTogglePart(bp){
  if(!window._editParts)window._editParts=[];
  const idx=window._editParts.indexOf(bp);
  if(idx>=0)window._editParts.splice(idx,1);else window._editParts.push(bp);
}

function editPatientOld(id){
  const p=patients.find(x=>x.id===id);
  if(!p)return;
  window._editParts=[...(p.body_parts||[])];
  UI.mount(UI.modalHtml({
    title:p.name, size:'l', cls:'at-top', bodyCls:'panes half',
    sub:`${p.phone||'無電話'} · 病患編號 #${p.id} · 加入日期：${p.first_visit||(p.created_at?p.created_at.slice(0,10):'—')}`,
    body:`<div class="pane">${_ptRows('ep',p)}</div>
      <div class="pane"><div class="stackv"><div class="card-t">${UI.tile('history')}就診紀錄</div><div class="stackv" id="pt-history">${UI.loading('載入中…')}</div></div></div>`,
    primary:{label:'儲存', onclick:`if(UI.datesOk())savePatient(${p.id})`},
    cancel:{label:'取消', onclick:'closeModal()'},
    danger:{label:'刪除', onclick:`deletePatient(${p.id})`},
    close:'guardedCloseModal()'
  }));
  _trkUnder();
  loadPatientHistory(p);
}

// 載入並顯示某病患的所有就診紀錄（用電話/姓名比對）
async function loadPatientHistory(p){
  const el=document.getElementById('pt-history');if(!el)return;
  let rows=[];
  if(p.phone){
    const{data}=await sb.from('appointments').select('appointment_date,appointment_time,type,service,therapist_id,status,note,symptoms').eq('patient_phone',p.phone).limit(500);
    if(data)rows=rows.concat(data);
  }
  const{data:byName}=await sb.from('appointments').select('appointment_date,appointment_time,type,service,therapist_id,status,note,symptoms').eq('patient_name',p.name).limit(500);
  if(byName)rows=rows.concat(byName);
  // 去重 + 排除記事/休診 + 依日期時間新到舊
  const seen=new Set();
  rows=rows.filter(a=>{
    if(a.note&&a.note.startsWith('event:'))return false;
    const k=a.appointment_date+a.appointment_time;if(seen.has(k))return false;seen.add(k);return true;
  }).sort((a,b)=>(b.appointment_date+b.appointment_time).localeCompare(a.appointment_date+a.appointment_time));
  if(!rows.length){el.innerHTML=UI.empty({icon:'history',title:'尚無就診紀錄'});return;}
  // 時段分布摘要（非重疊區間）
  const valid=rows.filter(a=>a.status!=='cancelled');
  const buckets=[['近1月',0,30],['1–3月',30,90],['3–6月',90,180],['半年–1年',180,365],['1年以上',365,9e9]];
  const counts=buckets.map(()=>0);
  const validDays=[...new Set(valid.map(a=>a.appointment_date))];   // 一天算一次（60 分鐘佔兩列不重複算）
  validDays.forEach(d=>{const days=Math.floor((new Date()-new Date(d+'T00:00:00'))/86400000);
    for(let i=0;i<buckets.length;i++){if(days>=buckets[i][1]&&days<buckets[i][2]){counts[i]++;break;}}});
  el.innerHTML=`<div class="sub">總共 ${validDays.length} 次就診</div>
    <div class="line tight">${buckets.map((b,i)=>UI.tag(b[0]+' '+counts[i],'',{off:!counts[i]})).join('')}</div>
    <div class="list">${rows.slice(0,30).map(a=>{
      const th=a.therapist_id?(therapists.find(t=>t.id===a.therapist_id)||{}).name||'':'不指定', nt=noteText(a);
      return `<div class="li from-top${a.status==='cancelled'?' off':''}">
        ${UI.tag(relTime(a.appointment_date),'',{color:relColor(a.appointment_date)})}
        <div class="grow"><div class="li-main">${a.appointment_date} ${a.appointment_time.slice(0,5)}</div>
          <div class="muted">${a.type==='new'?'初診':'複診'}${th?' · '+esc(th):''}</div>${nt?`<div class="sub">備註：${esc(nt)}</div>`:''}</div>
        <button type="button" class="btn s" onclick="event.stopPropagation();openTracking('${String(p.name).replace(/'/g,'')}')">治療紀錄</button>
      </div>`;
    }).join('')}</div>${rows.length>30?'<div class="hint">（僅顯示最近 30 筆）</div>':''}`;
}

/* ══ 原 admin-trk.js 的畫面部分 ══ */
(function(){
'use strict';
/* 【拆檔調整】從 core.js / print-legacy.js 拿回同一包的小工具 */
var rec=TRKX.rec,esc=TRKX.esc,fmtNv=TRKX.fmtNv,trkIdle=TRKX.trkIdle,trkSyncSoon=TRKX.trkSyncSoon,trkShown=TRKX.trkShown,doPrintCard=TRKX.doPrintCard;
var THS=['榮軒','維庭','若椏','佩琪','恕愷'];
var THCODE={'榮軒':'軒','維庭':'維','若椏':'椏','佩琪':'王','恕愷':'愷'};
var TX2OPTS=['關節鬆動術','神經鬆動術','軟組織筋膜處理','動作模式調整','運動訓練'];
var HOMEOPTS=['回家多休息','多熱敷','避免激烈運動','非必要不吃止痛藥/消炎藥/感冒藥'];

window.trkFromAppt=function(name){
  var pagePanel=document.getElementById('trkPanel');
  if(pagePanel&&!(pagePanel.closest&&pagePanel.closest('#trkModal'))){ trkSelect(name); return; }  /* 病人頁開著就原地切換,不疊彈窗 */
  TRK.sel=name; TRK.cv={}; TRK.cvIdx=null; TRK.pop=null; TRK.msg='';
  var old=document.getElementById('trkModal'); if(old)old.remove();
  var m=document.createElement('div'); m.id='trkModal';
  m.innerHTML=UI.modalHtml({title:name,cancel:false,close:'trkCloseModal()',body:'<div id="trkPanel"></div>'})+'<div id="trkPop"></div>';   /* 不放進 #modalArea:要能跟預約表同時開著 */
  document.body.appendChild(m);
  renderTrkPanel(); trkSyncSoon();
};
window.trkCloseModal=function(){ var m=document.getElementById('trkModal'); if(m)m.remove(); };
window.trkSelect=function(name){ TRK.sel=name; TRK.cv={}; TRK.cvIdx=null; TRK.pop=null; TRK.msg=''; renderTrkPanel(); markSel(); };
window.trkPage=function(d){ TRK.page=(TRK.page||0)+d; TRK.skipLoad=true; renderPatients(); };
setTimeout(function(){
  /* 2026-10-22修:搜尋函式原本只認舊病歷頁的元件,在新病人頁打字沒反應 */
  window.debouncedSearch=function(v){
    patientFilter=v; TRK.page=0;
    clearTimeout(TRK._searchT);
    TRK._searchT=setTimeout(function(){
      if(document.getElementById('trkPtListWrap'))trkRenderList();
    },300);
  };
},0);
/* 上方搜尋點到某位病人→開病人頁、清單翻到那一頁並選中 */
window.trkOpenPatient=function(p){
  patientFilter=''; partFilter=''; recencyFilter='';
  var i=patients.findIndex(function(x){return x.id===p.id;});
  TRK.sel=p.name; TRK.cv={}; TRK.cvIdx=null; TRK.pop=null; TRK.msg=''; TRK.page=Math.max(0,Math.floor(i/50)); TRK.reveal=true;
  setPage('patients');
};
function markSel(){ document.querySelectorAll('.trk-pt').forEach(function(el){ el.classList.toggle('on',el.dataset.name===TRK.sel); }); }

/* ── 覆寫病人頁 ── */
window.renderPatients=function(){
  if(curPage!=='patients'){ if(trkShown())renderTrkPanel(); return; }   /* 從行事曆的小視窗建檔/改資料→不要把行事曆換掉 */
  var el=document.getElementById('mainContent');
  TRK.skipLoad=false;
  var need=[];   /* 名單、來訪統計都留在記憶體;只有第一次(或按了「最近」篩選)才需要等 */
  if(!patients.length)need.push(loadPatients());
  if(recencyFilter&&!_pvReady())need.push(loadPatientVisits());
  if(need.length&&!document.getElementById('trkPtListWrap'))el.innerHTML=UI.loading('載入中');
  else if(need.length)document.getElementById('trkPtListWrap').innerHTML=UI.loading('載入中…');
  var draw=function(){
    if(curPage!=='patients')return;   /* 等待期間已切回行事曆 */
    trkSyncSoon(); trkFreshPatients();
    var filtered=patients.filter(patientPassFilters);
    if(TRK.sel==null&&filtered.length)TRK.sel=filtered[0].name;
    TRK._narrow=window.innerWidth<900;   /* 窄螢幕由 style.css 改成直排 */
    var chip=function(on,js,label){ return UI.chip({on:on,onclick:js,html:label}); };
    var recChip=function(v,label){ return chip(recencyFilter===v,"recencyFilter='"+v+"';TRK.page=0;renderPatients()",label); };
    var partChip=function(v,label){ return chip(partFilter===v,"partFilter='"+v+"';TRK.page=0;renderPatients()",label); };
    el.innerHTML=
    '<div class="cols wide-side pt">'+
      '<div class="side">'+
        '<div class="card tight"><div class="rows short dense">'+
          '<div class="line nowrap">'+
            '<div class="search grow">'+UI.icon('search')+'<input class="in" id="ptSearch" placeholder="搜尋姓名或電話…" value="'+esc(patientFilter)+'" oninput="debouncedSearch(this.value)"></div>'+
            '<button type="button" class="btn" onclick="trkSearchNow()">搜尋</button>'+
            '<button type="button" class="btn primary" onclick="openNewPatient()">'+UI.icon('plus')+'新增</button>'+
          '</div>'+
          UI.row('最近','<div class="chips">'+recChip('','全部')+recChip('3','3個月')+recChip('6','6個月')+recChip('12','一年')+'</div>',{lb:true})+
          UI.row('部位','<div class="chips">'+partChip('','全部')+BODY_PARTS.map(function(p){return partChip(p,p);}).join('')+'</div>',{lb:true})+
        '</div></div>'+
        '<div class="pt-list" id="trkPtListWrap"></div>'+
      '</div>'+
      '<div class="main scroll"><div id="trkPanel"></div></div>'+
    '</div><div id="trkPop"></div>';
    trkRenderList(); renderTrkPanel(); markSel();
    if(TRK.reveal){ TRK.reveal=false; var on=trkOnPage(); if(on)on.scrollIntoView({block:'center'}); }
  };
  if(need.length)Promise.all(need).then(draw); else draw();
};
/* 名單超過 1 分鐘→背景重抓,有變才更新左邊清單(不清空、不跳位置) */
function trkOnPage(){ return Array.prototype.find.call(document.querySelectorAll('.trk-pt'),function(x){return x.dataset.name===TRK.sel;}); }
function trkListKeep(){   /* 重畫左邊清單但不跳位置 */
  var q='#trkPtListWrap [data-list]', sc=document.querySelector(q); if(!sc)return; var top=sc.scrollTop;
  trkRenderList(); markSel(); sc=document.querySelector(q); if(sc)sc.scrollTop=top;
}
function trkFreshPatients(){
  if(Date.now()-_ptAt<60000){ loadPatientVisits(); return; }
  var before=JSON.stringify(patients), selOf=function(){ return JSON.stringify(patients.find(function(x){return x.name===TRK.sel;})||null); }, s0=selOf();
  loadPatients().then(function(){
    loadPatientVisits();
    if(curPage!=='patients'||!document.getElementById('trkPtListWrap')||JSON.stringify(patients)===before)return;
    var on=trkOnPage(); trkListKeep();
    if(on&&!trkOnPage()){   /* 名單多了人、順序往後推→翻到選中那位所在的頁 */
      var i=patients.filter(patientPassFilters).findIndex(function(x){return x.name===TRK.sel;});
      if(i>=0){ TRK.page=Math.floor(i/50); trkRenderList(); markSel(); var c=trkOnPage(); if(c)c.scrollIntoView({block:'center'}); }
    }
    if(trkIdle()&&selOf()!==s0)renderTrkPanel();
  });
}
window.addEventListener('resize',function(){  /* 轉向/縮放跨過斷點→重排 */
  var n=window.innerWidth<900;
  if(TRK._narrow!=null&&n!==TRK._narrow&&document.getElementById('trkPanel')&&!document.getElementById('trkModal')){ TRK._narrow=n; TRK.skipLoad=true; renderPatients(); }
});

/* ── 右側:紀錄卡+歷史 ── */
window.renderTrkPanel=function(){
  var el=document.getElementById('trkPanel'); if(!el)return;
  if(!TRK.sel){ el.innerHTML=UI.empty({icon:'user',title:'從左側選擇病患'}); return; }
  var p=patients.find(function(x){return x.name===TRK.sel;})||(TRK.fbp&&TRK.fbp[TRK.sel])||null;
  /* 沒建病歷檔的病人:退回翻預約資料(電話)與初診問卷(生日),撈到就補畫 */
  if(!TRK.fb)TRK.fb={};
  if(!TRK.fbp)TRK.fbp={};
  if(!p && TRK.fb[TRK.sel]===undefined){
    TRK.fb[TRK.sel]=null;
    (function(n){ (async function(){
      try{
        var fb={};
        var pq=await sb.from('patients').select('*').eq('name',n).limit(1);
        if(pq.data&&pq.data[0]) TRK.fbp[n]=pq.data[0];
        var a=await sb.from('appointments').select('id,patient_phone').eq('patient_name',n).neq('patient_phone','').order('id',{ascending:false}).limit(1);
        if(a.data&&a.data[0]&&a.data[0].patient_phone) fb.phone=a.data[0].patient_phone;
        var ids=await sb.from('appointments').select('id').eq('patient_name',n).order('id',{ascending:false}).limit(60);
        if(ids.data&&ids.data.length){
          var f=await sb.from('intake_forms').select('birth_date').in('appointment_id',ids.data.map(function(x){return x.id;})).limit(1);
          if(f.data&&f.data[0]&&f.data[0].birth_date) fb.birthday=f.data[0].birth_date;
        }
        TRK.fb[n]=fb;
        if(TRK.sel===n) renderTrkPanel();
      }catch(e){}
    })(); })(TRK.sel);
  }
  var fb=(!p&&TRK.fb[TRK.sel])||{};
  var r=rec(TRK.sel); var visits=r?r.visits:[];
  var btn=function(js,ic,label,cls){ return '<button type="button" class="btn'+(cls?' '+cls:'')+'" onclick="'+js+'">'+UI.icon(ic)+label+'</button>'; };
  var kv=function(k,v){ return '<div><small>'+k+'</small><b>'+esc(v)+'</b></div>'; };
  /* 歷史紀錄=每次的治療紀錄(疼痛、腫脹、做了什麼),新的在上面 */
  var hist=visits.length?visits.slice().reverse().map(function(v,ri){
    var i=visits.length-1-ri;
    var pain=(v.painBefore!==''&&v.painAfter!=='')?UI.tag('疼痛 '+v.painBefore+'→'+v.painAfter,'pain'):'';
    var swb=v.swelling?UI.tag('腫脹:'+v.swelling,'swell'):'';
    var body=[v.tx1&&('震波:'+v.tx1),v.tx2&&('徒手:'+v.tx2),v.home&&('回家:'+v.home)].filter(Boolean).join('\n');
    return '<div class="rec-i"><div class="rec-h"><b>'+esc(v.date||'')+'</b>'+pain+swb+'<i class="sp"></i>'+
      '<button type="button" class="btn s" onclick="trkPrint('+i+')">列印</button>'+
      '<button type="button" class="btn s danger" onclick="trkDel('+i+')">刪除</button></div>'+
      (body?'<p>'+esc(body)+'</p>':'')+'</div>';
  }).join(''):UI.empty({icon:'clipboard',title:'尚無治療紀錄'});
  el.innerHTML='<div class="trk">'+
    '<div class="phead">'+(el.closest('#trkModal')?'':UI.face(TRK.sel)+'<h2 class="grow"><b>'+esc(TRK.sel)+'</b></h2>')+'<div class="line">'+   /* 小視窗的標題列已經有姓名,裡面不再放一次 */
      (p?btn('editPatientOld('+p.id+')','edit','<span class="vh">\u270E</span>編輯基本資料'):btn('openNewPatient()','plus','建立基本資料'))+
      btn('trkRcptHistPanel()','history','收據紀錄')+
      btn('trkReceipt()','receipt','開收據','primary')+
    '</div></div>'+
    '<div class="card"><div class="card-t">'+UI.tile('user')+'病患基本資料</div><div class="trk-kv">'+
      (p&&p.chart_no!==undefined?kv('病歷號',p.chart_no||'—'):'')+   /* 診所系統的病歷號(7 碼);這家的資料沒有這一欄就不顯示 */
      kv('電話',(p&&p.phone)||fb.phone||'—')+
      kv('生日',(p&&p.birthday)||fb.birthday||'—')+
      (p&&p.first_visit?kv('初診',p.first_visit):'')+
      (p&&p.body_parts&&p.body_parts.length?kv('部位',Array.isArray(p.body_parts)?p.body_parts.join('/'):p.body_parts):'')+
      kv('治療紀錄',visits.length+' 次')+
    '</div>'+(p&&p.note?'<div class="note">'+UI.icon('note')+'<div>'+esc(p.note)+'</div></div>':'')+'</div>'+
    '<div class="card" id="trkHistory"><div class="card-t">'+UI.tile('clipboard')+'歷史紀錄（'+visits.length+' 次）</div><div class="rec">'+hist+'</div></div>'+
    '<div class="card" id="trkApptHist">'+(TRK.ah&&TRK.ah.n===TRK.sel?TRK.ah.h:'<div class="muted">就診紀錄載入中…</div>')+'</div>'+
  '</div>';
  trkLoadApptHist(TRK.sel);
};

window.trkSet=function(k,v){ TRK.cv[k]=v; renderTrkPanel(); };
window.trkSetQ=function(k,v){ TRK.cv[k]=v; };  /* 打字不重繪 */
window.trkNew=function(){ TRK.cv={}; TRK.cvIdx=null; TRK.msg=''; renderTrkPanel(); };
window.trkView=function(i){ var r=rec(TRK.sel); if(!r||!r.visits[i])return; var v=r.visits[i];
  TRK.cv={painBefore:v.painBefore||'',painAfter:v.painAfter||'',swelling:v.swelling||'',tx1:v.tx1||'',tx2:v.tx2||'',home:v.home||'',nextVisit:v.nextVisit||'',therapist:v.therapist||''};
  TRK.cvIdx=i; TRK.msg='正在檢視/編輯 '+(v.date||'')+' 的紀錄'; renderTrkPanel(); };
window.trkCopy=function(){
  var cv=TRK.cv;
  var code=THCODE[cv.therapist]||'';
  var t0=new Date(); var md=(t0.getMonth()+1)+'/'+t0.getDate();
  var tidy=function(s){return s.replace(/[ \t\u3000]+/g,' ').trim();};
  var tx1Line='';
  if(cv.tx1){ var t=tidy(cv.tx1); var m=t.match(/^(\d+)\s*(.*)$/); tx1Line=m?(' EMS '+m[1]+' /(療程) '+m[2]).replace(/\s+$/,''):(' EMS '+t); }
  var lines=[(md+' '+code+tx1Line).trim(),'評估：',''];
  lines.push('今日腫脹程度：'+(cv.swelling||''));
  if(cv.painBefore&&cv.painAfter!==''&&cv.painAfter!=null)lines.push('今日治療後疼痛'+cv.painBefore+'>'+cv.painAfter+'分');
  if(cv.tx2)cv.tx2.split('\n').map(tidy).filter(Boolean).forEach(function(l){lines.push(l);});
  var text=lines.join('\n');
  var ok=function(){ TRK.copied=true; renderTrkPanel(); setTimeout(function(){TRK.copied=false;renderTrkPanel();},2000); };
  var fb=function(){ var ta=document.createElement('textarea'); ta.value=text; ta.className='vh'; document.body.appendChild(ta); ta.select();
    var done=false; try{done=document.execCommand('copy');}catch(e){} document.body.removeChild(ta); if(done)ok(); else UI.toast('複製失敗，請手動複製：\n\n'+text,'err',15000); };
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(ok,fb); else fb();
};
window.trkPrint=function(i){ var r=rec(TRK.sel); if(!r||!r.visits[i])return; doPrintCard(r.visits[i],i+1); };
window.trkSavePrint=function(){ var idx=trkSave(); var r=rec(TRK.sel); if(idx==null||!r)return; doPrintCard(r.visits[idx],idx+1); };

/* ── 彈出選單 ── */
window.trkPop=function(kind){ TRK.pop=kind; if(kind==='nv'&&!TRK.cal){var n=new Date();TRK.cal={y:n.getFullYear(),m:n.getMonth()};} renderPop(); };
window.trkClosePop=function(){ TRK.pop=null; renderPop(); renderTrkPanel(); };
window.trkPickPain=function(k,n){ TRK.cv[k]=String(n); trkClosePop(); };
window.trkPickTh=function(t){ TRK.cv.therapist=t; trkClosePop(); };
window.trkHomeChip=function(t){ var cur=TRK.cv.home||''; var on=cur.indexOf(t)>=0;
  TRK.cv.home=on?cur.split('\n').filter(function(l){return l.trim()!==t;}).join('\n'):(cur?cur.replace(/\n?$/,'\n'):'')+t; renderPop(); };
window.trkHomeText=function(v){ TRK.cv.home=v; };
window.trkTx2Chip=function(t){ var cur=TRK.cv.tx2||''; var on=cur.indexOf(t)>=0;
  TRK.cv.tx2=on?cur.split('\n').filter(function(l){return l.trim()!==t;}).join('\n'):(cur?cur.replace(/\n?$/,'\n'):'')+t; renderPop(); };
window.trkTx2Text=function(v){ TRK.cv.tx2=v; };
window.trkCalNav=function(d){ var c=TRK.cal; var m=c.m+d; TRK.cal=m<0?{y:c.y-1,m:11}:(m>11?{y:c.y+1,m:0}:{y:c.y,m:m}); renderPop(); };
window.trkPickDate=function(iso){ TRK.nvDate=iso; TRK.cv.nextVisit=fmtNv(iso,TRK.nvTime); renderPop(); };
window.trkPickTime=function(t){ TRK.nvTime=t; TRK.cv.nextVisit=fmtNv(TRK.nvDate,t); renderPop(); };
window.renderPop=function(){
  var el=document.getElementById('trkPop'); if(!el)return;
  if(!TRK.pop){ el.innerHTML=''; delete el.dataset.kind; return; }
  var titles={pb:'疼痛分數 · 治療前',pa:'疼痛分數 · 治療後',th:'你的治療師',nv:'下次見面時間',home:'回家小任務',tx2:'徒手治療'};
  var row=function(label,note,html){ return UI.row(label,html,{note:note}); };
  var pick=function(list,cur,fn){ return UI.chipsHtml({multi:true,value:list.filter(function(t){return (cur||'').indexOf(t)>=0;}),items:list.map(function(t){return {v:t,label:t,onclick:fn+"('"+t+"')"};})}); };
  var k=TRK.pop, size='', done=true, body='';
  if(k==='pb'||k==='pa'){
    var f=k==='pb'?'painBefore':'painAfter'; done=false;
    body=UI.chipsHtml({cls:'even',value:String(TRK.cv[f]),items:Array.from({length:11},function(_,n){return {v:String(n),label:String(n),onclick:"trkPickPain('"+f+"',"+n+")"};})});
  } else if(k==='th'){
    done=false; size='s';
    body=UI.chipsHtml({value:TRK.cv.therapist,items:THS.map(function(t){return {v:t,label:t,onclick:"trkPickTh('"+t+"')"};})});
  } else if(k==='tx2'){
    body='<div class="rows">'+row('常用手法','（可複選）',pick(TX2OPTS,TRK.cv.tx2,'trkTx2Chip'))+
      row('補充說明','（部位、細節）','<textarea class="in" oninput="trkTx2Text(this.value)" rows="4" placeholder="如：左肩 放鬆後側關節囊…">'+esc(TRK.cv.tx2||'')+'</textarea>')+'</div>';
  } else if(k==='home'){
    body='<div class="rows">'+row('常用衛教','（可複選）',pick(HOMEOPTS,TRK.cv.home,'trkHomeChip'))+
      row('補充說明','','<textarea class="in" oninput="trkHomeText(this.value)" rows="4" placeholder="其他注意事項、運動處方…">'+esc(TRK.cv.home||'')+'</textarea>')+'</div>';
  } else if(k==='nv'){
    var times=[];
    for(var t=0;t<25;t++)times.push(String(8+Math.floor(t/2)).padStart(2,'0')+':'+(t%2?'30':'00'));   /* 08:00–20:00 */
    body='<div class="stackv"><div id="trk-cal"></div><div class="time-raw"><span class="time-grp">時間</span>'+UI.timeCells(times,{any:true,on:function(tt){return tt===TRK.nvTime;},onclick:function(tt){return "trkPickTime('"+tt+"')";}})+'</div></div>';
  }
  var b=el.dataset.kind===k&&el.querySelector('.modal-b');
  if(b)b.innerHTML=body;   /* 同一個小彈窗只換內容,不重新跳出來 */
  else{ el.dataset.kind=k; el.innerHTML=UI.modalHtml({title:titles[k],size:size,body:body,close:'trkClosePop()',cancel:false,primary:done?{label:'完成',onclick:'trkClosePop()'}:null}); }
  if(k==='nv'){
    var today=fmtDate(new Date());
    UI.calendar('#trk-cal',{value:TRK.nvDate,disabled:function(ds){return ds<today;},
      onPick:function(ds){trkPickDate(ds);},onMonth:function(y,m){TRK.cal={y:y,m:m};}}).show(TRK.cal.y,TRK.cal.m);
  }
};
/* 【拆檔調整】給 core.js 叫 */
TRKX.trkListKeep=trkListKeep; TRKX.markSel=markSel;
})();

/* ── 就診紀錄(預約場次歷史):資料卡下方,含已取消劃線 ── */
window.trkLoadApptHist=async function(name){
  try{
    var q=await sb.from('appointments').select('appointment_date,appointment_time,type,therapist_id,status,service,note')
      .eq('patient_name',name).order('appointment_date',{ascending:false}).order('appointment_time',{ascending:false}).limit(1000);
    var el=document.getElementById('trkApptHist'); if(!el||TRK.sel!==name)return;
    /* 同一天同狀態黏成一筆(60分鐘佔兩列只算一次),顯示當天最早的時間 */
    var gmap={}, rows=[];
    (q.data||[]).forEach(function(a){
      if(a.note&&(a.note.indexOf('event:')===0||a.note.indexOf('memo:')===0||a.note.indexOf('del:')===0))return;
      var k=a.appointment_date+'|'+(a.status==='cancelled'?'c':'v');
      if(gmap[k]){ if((a.appointment_time||'')<(gmap[k].appointment_time||'')){ gmap[k].appointment_time=a.appointment_time; } if(a.type==='new')gmap[k].type='new'; return; }
      gmap[k]={appointment_date:a.appointment_date,appointment_time:a.appointment_time,type:a.type,therapist_id:a.therapist_id,status:a.status};
      rows.push(gmap[k]);
    });
    var valid=rows.filter(function(a){return a.status!=='cancelled';});
    if(!rows.length){ el.innerHTML='<div class="card-t">'+UI.tile('history')+'就診紀錄</div>'+UI.empty({icon:'history',title:'尚無就診紀錄'}); return; }
    var thName=function(id){ try{ var t=(therapists||[]).find(function(x){return x.id===id;}); return t?t.name:''; }catch(e){ return ''; } };
    el.innerHTML='<div class="card-t">'+UI.tile('history')+'就診紀錄（有效 '+valid.length+' 次）</div><div class="list">'+
      rows.slice(0,20).map(function(a){
        var c=a.status==='cancelled';
        return '<div class="li'+(c?' off':'')+'"><div class="li-main">'+esc(a.appointment_date)+' '+esc((a.appointment_time||'').slice(0,5))+'</div>'+
          '<div class="muted">'+(a.type==='new'?'初診':'複診')+(thName(a.therapist_id)?' · '+esc(thName(a.therapist_id)):'')+(c?' · 已取消':'')+'</div></div>';
      }).join('')+'</div>'+
      (rows.length>20?'<div class="hint">（顯示最近 20 筆）</div>':'');
    TRK.ah={n:name,h:el.innerHTML};
  }catch(e){}
};

/* ── 收據紀錄:開過的收據都留底,可重印可刪 ── */
window.trkLoadReceipts=async function(name){
  try{
    var q=await sb.from('receipts').select('id,issue_date,total,items,created_at').eq('patient_name',name).order('id',{ascending:false}).limit(30);
    var el=document.getElementById('rcptHistBody'); if(!el||TRK.sel!==name)return;
    var rows=q.data||[];
    if(!rows.length){ el.innerHTML=UI.empty({icon:'receipt',title:'尚無收據紀錄'}); return; }
    TRK._rcptRows=rows;
    el.innerHTML='<div class="card"><div class="list">'+rows.map(function(r,i){
      var its=(r.items||[]).filter(function(x){return !x.meta;}).map(function(x){return x.item;}).join('、');
      return '<div class="li"><div class="li-main"><div class="line"><b>'+esc(r.issue_date||String(r.created_at||'').slice(0,10))+'</b><b class="money">$'+Number(r.total||0).toLocaleString()+'</b></div>'+
          '<div class="muted">'+esc(its.slice(0,40))+(its.length>40?'…':'')+'</div></div>'+
        '<button type="button" class="btn s" onclick="trkRcptReprint('+i+')">檢視</button>'+
        '<button type="button" class="btn s danger" onclick="trkRcptDel('+r.id+')">刪除</button></div>';
    }).join('')+'</div></div>';
  }catch(e){}
};

/* 收據、收據紀錄共用的抽屜標題列(標題左上、✕ 右上) */
function rcptHead(title,close){ return UI.modalHead({title:title,close:close,closeText:true}); }
window.rcptHistClose=function(){ var p=document.getElementById('rcptHistPanel'); if(p)p.remove(); };
window.trkRcptHistPanel=function(){
  rcptEnsureStyle();
  rcptClose(); rcptHistClose();
  var panel=document.createElement('div'); panel.id='rcptHistPanel'; panel.className='sheet';
  panel.innerHTML=rcptHead('收據紀錄 — '+(TRK.sel||''),'rcptHistClose()')+
    '<div id="rcptHistBody">'+UI.loading('載入中…')+'</div>';
  document.body.appendChild(panel);
  trkLoadReceipts(TRK.sel);
};
/* 收據本體由 print-legacy.js 畫(一個字都不動);畫好之後只把外框的按鈕列換成新版型 */
(function(){
  var build=window.trkReceiptBuild;
  window.trkReceiptBuild=async function(){
    await build.apply(this,arguments);
    var panel=document.getElementById('rcptPanel'), bar=document.getElementById('rcptBar'); if(!panel||!bar)return;
    /* 標題列、按鈕列跟所有彈窗同一份(UI.modalHead / UI.modalFoot):主按鈕(列印)最右邊 */
    var t=document.createElement('template');
    t.innerHTML=rcptHead('費用收據','rcptClose()')+UI.modalFoot({cancel:false,extra:[{label:'另存新檔',icon:'download',onclick:'rcptPrint(true)'}],primary:{label:'列印',icon:'print',onclick:'rcptPrint()'}});
    panel.classList.add('sheet'); bar.replaceWith(t.content.firstChild); panel.appendChild(t.content.lastChild);
  };
})();

window.trkSearchNow=function(){
  var i=document.getElementById('ptSearch');
  patientFilter=(i&&i.value)||'';
  TRK.page=0;
  if(document.getElementById('trkPtListWrap'))trkRenderList();
  else if(typeof renderPatients==='function'){ TRK.skipLoad=true; renderPatients(); }
};

window.trkRenderList=function(){
  var wrap=document.getElementById('trkPtListWrap'); if(!wrap)return;
  var filtered=patients.filter(patientPassFilters);
  var PAGE=50, totalPages=Math.max(1,Math.ceil(filtered.length/PAGE));
  if(TRK.page==null||TRK.page<0)TRK.page=0;
  if(TRK.page>=totalPages)TRK.page=totalPages-1;
  var pageItems=filtered.slice(TRK.page*PAGE,TRK.page*PAGE+PAGE);
  wrap.innerHTML=
    '<div class="pt-count">共 '+filtered.length+' 位病人'+(totalPages>1?' · 第 '+(TRK.page+1)+' / '+totalPages+' 頁':'')+'</div>'+
    '<div data-list="1">'+
    (filtered.length?pageItems.map(function(p){
      var r=(window._trkRec?window._trkRec(p.name):null); var n=r?r.visits.length:0;
      return '<button type="button" class="pitem trk-pt'+(p.name===TRK.sel?' on':'')+'" data-name="'+esc(p.name)+'" onclick="trkSelect(\''+esc(p.name).replace(/'/g,'')+'\')">'+UI.face(p.name)+
        '<div class="grow"><span class="pt-top"><b>'+esc(p.name)+'</b><small>'+(n?n+' 次紀錄':'')+'</small></span>'+
        '<small>'+esc(p.phone||'無電話')+(p.birthday?' · <span class="bday">'+esc(p.birthday)+'</span>':'')+(p.body_parts&&p.body_parts.length?' · '+esc(p.body_parts.join('/')):'')+'</small></div></button>';
    }).join(''):UI.empty({icon:'search',title:'沒有符合條件的病人',text:'換個關鍵字，或把篩選改回「全部」'}))+
    '</div>'+
    (totalPages>1?'<div class="pager">'+
      '<button type="button" class="btn s" onclick="trkPage(-1)"'+(TRK.page<=0?' disabled':'')+'>‹ 上一頁</button>'+
      '<div>'+(TRK.page+1)+' / '+totalPages+'</div>'+
      '<button type="button" class="btn s" onclick="trkPage(1)"'+(TRK.page>=totalPages-1?' disabled':'')+'>下一頁 ›</button>'+
    '</div>':'');
};
