/* 九辰後台・核心:怎麼存、怎麼算、怎麼同步。原樣搬自基準版,這一層的邏輯不要改。要最先載入 */
/* ── 登入（改用 Supabase Auth 真帳號；帳號固定內建，治療師只需輸入密碼）── */
const ADMIN_EMAIL = 'admin@ninechen2020.com';

/* ── Supabase ── */
const SUPABASE_URL = 'https://vmkdawpukwpsifqguljy.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZta2Rhd3B1a3dwc2lmcWd1bGp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4NjE2MDUsImV4cCI6MjA5NTQzNzYwNX0.hq8rbjKe3NOUhV1sbViBtuQLSzQuWCnK1_4QSrCy2xM';
// 病人建檔的寫入加 keepalive:請求送出後就算馬上關分頁,瀏覽器也會把它送完
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {global:{fetch:(u,o)=>
  fetch(u, o&&/^(POST|PATCH)$/.test(o.method||'')&&/\/rest\/v1\/patients(\?|$)/.test(String(u)) ? {...o,keepalive:true} : o)}});

const DAYS = ['日','一','二','三','四','五','六'];
// 時間軸：上午 01:00 ～ 下午 23:00，每 30 分鐘一格（顯示時整點標籤、半點分隔線變淡）
const TIMES = (function(){
  const arr=[];
  for(let h=1;h<=23;h++){
    arr.push((h<10?'0'+h:''+h)+':00');
    if(h<23) arr.push((h<10?'0'+h:''+h)+':30');
  }
  return arr;
})();
// 一格=30分鐘的高度。電腦版「依螢幕高度自動算」：讓可視範圍一次看得到 12 小時(=24 格)；
// 公式 (可視高 / 24)，並夾在 26~44px 之間（太小字會擠、太大又看不到 12 小時）。手機也用公式(下限22)讓一次看到 12 小時。
const SLOT_H = window.innerWidth<=640 ? Math.max(15, Math.round((window.innerHeight - 95) / 42)) : Math.max(26, Math.min(44, Math.round((window.innerHeight - 170) / 24)));
const DEFAULT_TIME = '09:00'; // 月檢視/新增預約的預設時段
const isHourMark = t => t.endsWith(':00');
// 時間軸標示：09:00→上午9時、15:00→下午3時、12:00→中午12時、00:00→凌晨12時
function fmtAmPm(t){
  let h=parseInt(t.slice(0,2),10);
  let ap = h<6?'凌晨':(h<12?'上午':(h===12?'中午':'下午'));
  let hh=h%12; if(hh===0)hh=12;
  return ap+hh+'時';
}

// 治療師代表色覆蓋（DB anon 無法改 therapists，故在前端指定）
// 治療師代表色：對齊 Google 日曆顏色（劉恕愷尚未上班，維持資料庫紅色不動）
const TH_COLOR_OVERRIDE={'徐若椏':'#E8710A','張維庭':'#616161','江榮軒':'#039BE5','王佩琪':'#8E24AA'};
function thColor(t){ return (t&&TH_COLOR_OVERRIDE[t.name])||t.color||'#c08a52'; }

let therapists=[], appointments=[];
let curThId=0, curView='day', curDate=new Date();
let miniCalDate=new Date();   // 左側小日曆目前瀏覽的月份（與主檢視日期獨立）
let dragApptId=null, dragGhost=null;
let birthMonthMap={};      // phone -> birth_month
let birthMonthNameMap={};  // name  -> birth_month（電話對不到時用姓名）

// 回傳 true=有抓到新生日資料（需要重畫一次）；false=全都查過了（不必重畫，避免閃爍）
async function loadBirthMonths(list){
  list=list||appointments;
  // ★只查「還沒查過」的病患★：已知的(含查無資料、值為 null 的佔位)就跳過，避免每次載入都重查＋重畫
  const phones=[...new Set(list.map(a=>a.patient_phone).filter(Boolean))].filter(p=>!(p in birthMonthMap));
  const names=[...new Set(list.map(a=>a.patient_name).filter(Boolean))].filter(n=>!(n in birthMonthNameMap));
  if(!phones.length&&!names.length)return false;   // 這批病人全都查過了 → 不必重畫
  // 找這些病患的初診預約（分別用電話、姓名比對，再合併）
  const _q=(col,list)=>list.length?sb.from('appointments').select('id,patient_phone,patient_name').eq('type','new').in(col,list):Promise.resolve({data:[]});
  const [_r1,_r2]=await Promise.all([_q('patient_phone',phones),_q('patient_name',names)]);   // 兩個查詢互不相依→同時發
  if(_r1.error||_r2.error)return false;   // 查詢失敗→不要記成「查無生日」,下次再查
  let newAppts=(_r1.data||[]).concat(_r2.data||[]);
  let added=false;
  if(newAppts.length){
    const seen=new Set();
    newAppts=newAppts.filter(a=>seen.has(a.id)?false:(seen.add(a.id),true));
    const ids=newAppts.map(a=>a.id);
    const metaById=Object.fromEntries(newAppts.map(a=>[a.id,{phone:a.patient_phone,name:a.patient_name}]));
    const{data:forms}=await sb.from('intake_forms').select('appointment_id,birth_date').in('appointment_id',ids).not('birth_date','is',null);
    (forms||[]).forEach(f=>{
      const meta=metaById[f.appointment_id];
      if(!meta||!f.birth_date)return;
      const mo=parseInt(f.birth_date.split('-')[1]);
      if(meta.phone&&!birthMonthMap[meta.phone]){birthMonthMap[meta.phone]=mo;added=true;}
      if(meta.name&&!birthMonthNameMap[meta.name]){birthMonthNameMap[meta.name]=mo;added=true;}
    });
  }
  // 查無生日的病患用 null 佔位，下次就不會再查、也不會再觸發重畫
  phones.forEach(p=>{if(!(p in birthMonthMap))birthMonthMap[p]=null;});
  names.forEach(n=>{if(!(n in birthMonthNameMap))birthMonthNameMap[n]=null;});
  return added;
}

function bm(a){
  let m=(a.patient_phone&&birthMonthMap[a.patient_phone])||birthMonthNameMap[a.patient_name];
  return m?` ·${m}月`:'';
}


function fmtDate(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function getWeekStart(d){const s=new Date(d);s.setDate(d.getDate()-(d.getDay()+6)%7);return s;}   /* 一週從週一開始(週日算上一週的最後一天) */

/* ── 農曆 & 節日 ── */
const _LUNAR_DAY=['','初一','初二','初三','初四','初五','初六','初七','初八','初九','初十',
  '十一','十二','十三','十四','十五','十六','十七','十八','十九','二十',
  '廿一','廿二','廿三','廿四','廿五','廿六','廿七','廿八','廿九','三十'];
const _LUNAR_MON=['','正月','二月','三月','四月','五月','六月','七月','八月','九月','十月','冬月','臘月'];

let _lunarFmt=null;
function getLunar(date){
  try{
    _lunarFmt=_lunarFmt||new Intl.DateTimeFormat('zh-TW-u-ca-chinese',{month:'short',day:'numeric'});   // 做一次,之後共用
    const p=_lunarFmt.formatToParts(date);
    let mo='',dy='';
    p.forEach(x=>{if(x.type==='month')mo=x.value;if(x.type==='day')dy=x.value;});
    // Safari 有時回傳阿拉伯數字，轉換為中文
    const dyN=parseInt(dy);if(!isNaN(dyN)&&dyN>=1&&dyN<=30)dy=_LUNAR_DAY[dyN];
    const moN=parseInt(mo);if(!isNaN(moN)&&moN>=1&&moN<=12)mo=_LUNAR_MON[moN];
    const f={
      '正月初一':'春節','正月初二':'春節','正月初三':'春節',
      '正月十五':'元宵','五月初五':'端午','七月初七':'七夕',
      '七月十五':'中元','八月十五':'中秋','九月初九':'重陽',
      '十二月廿九':'除夕','十二月三十':'除夕',
    };
    return{mo,dy,show:dy==='初一'?mo:dy,fest:f[mo+dy]||null};
  }catch(e){return null;}
}
const _twH={'1/1':'元旦','2/28':'和平','4/4':'清明','4/5':'清明',
            '5/1':'勞動','10/10':'國慶','12/25':'聖誕','12/31':'跨年'};
function twHoliday(date){return _twH[`${date.getMonth()+1}/${date.getDate()}`]||null;}
function isEvent(a){return !!(a.note&&a.note.startsWith('event:'));}
function isMemo(a){return !!(a.note&&a.note.startsWith('memo:'));}   /* 活動(內部行程,不擋預約) */
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
// 某時段(HH:MM)的結束時間 = +30 分
function slotEnd(t){t=t.slice(0,5);let[h,m]=t.split(':').map(Number);m+=30;if(m>=60){m-=60;h++;}return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;}

/* 同一位病人的格子怎麼歸成「一筆一筆的預約」(2026-12-28 佐升:重複的兩組接在一起,取消會一起刪)。每 30 分鐘一格,同一天、同病人、同治療師、時間剛好接上才可能同一筆。
   一個時間一個時間往下走,先把這個時間的格子一起配給前面還接得上的各筆(分數高的先配),配不到的自己成一筆:
   ・（續）格:只接「去掉（續）後服務文字一樣」的那筆;還沒滿的優先,再看同日曆編號、列號相近。那筆已滿又不同編號→是別筆剩下的,不接
   ・沒有（續）、有寫服務的格:多半是另一筆的開頭;只有舊資料(整筆都沒寫（續）、還沒滿、文字一樣)才接
   ・服務空白的格(Google 匯入、舊資料):同編號就接;兩邊編號不同不接 */
const _cont=x=>/[（(]續[）)]/.test(x.service||''), _base=x=>(x.service||'').replace(/[（(]續[）)]/g,'').trim();
const _slots=x=>{ const s=_base(x), m=/(\d+)\s*分/.exec(s); return m?m[1]/30:/一個部位|人數一位$/.test(s)?1:/兩個部位|一位以上/.test(s)?2:0; };   // 服務文字講的是幾格;看不出來(初診、空白)=0
function _joinScore(g,y,rows){   // y 接在 g 後面合不合理:0=不接,越大越該接
  const h=g[0], l=g[g.length-1], G=l.google_event_id, K=y.google_event_id, same=!!K&&g.some(x=>x.google_event_id===K), diff=!!(G&&K)&&!same;
  if(/^(event|memo):/.test(y.note||'')||/^(event|memo):/.test(h.note||''))return y.note===h.note?1:0;   // 休診、記事:同一張才接
  const n=g.length, cap=_slots(h), s=_base(y), t=_base(h);
  if(_cont(y)){
    if(s!==t)return same&&(!s||!t)?3:0;
    const max=_cont(h)?Math.max(1,cap-1):Math.max(2,cap), full=n>=max;   // 看不出幾格的當 2 格(60 分)來排先後
    if(full&&!same&&(diff||cap>1))return 0;
    return 8+(full?same&&!cap?6:0:8)+(same?4:0)+(!G===!K?1:0);   // 看不出幾格的(初診)超過 2 格也可能是 90 分以上:同編號的那筆還接得上,就排在不同編號、還沒滿的前面
  }
  if(!s&&same)return 6;
  const flip=same&&s===t&&g.every(_cont);   // 以前拖亂的:（續）跑到開頭前面,同編號、同文字還是同一筆
  if(diff||(g.some(_cont)&&!flip)||(cap&&n>=cap)||(t&&!cap&&!s))return 0;
  if(s&&((t&&s!==t)||(!t&&!same&&(G||_slots(y)))||rows.some(z=>_cont(z)&&_base(z)===s&&_mins(z)===_mins(y)+30&&!(K&&z.google_event_id&&K!==z.google_event_id))))return 0;   // 自己後面有（續）=它是開頭
  return same?6:2;
}
const _mins=x=>x.appointment_time.slice(0,2)*60+ +x.appointment_time.slice(3,5);
function _groupRows(list){
  const by=new Map(), out=new Map();
  list.forEach(x=>{ const k=JSON.stringify([x._c,x.appointment_date,x.patient_name,x.patient_phone,x.therapist_id]); by.has(k)?by.get(k).push(x):by.set(k,[x]); });
  by.forEach(rows=>{
    const gs=[];
    [...new Set(rows.map(_mins))].sort((a,b)=>a-b).forEach(t=>{
      const now=rows.filter(x=>_mins(x)===t), open=gs.filter(g=>_mins(g[g.length-1])===t-30), took=new Set(), done=new Set(), pairs=[];
      open.forEach(g=>now.forEach(y=>{ const s=_joinScore(g,y,rows); if(s)pairs.push({g,y,s,d:Math.abs(y.id-g[g.length-1].id)||0}); }));
      pairs.sort((a,b)=>b.s-a.s||a.d-b.d).forEach(({g,y})=>{ if(done.has(g)||took.has(y))return; g.push(y); done.add(g); took.add(y); });
      now.forEach(y=>{ if(!took.has(y))gs.push([y]); });
    });
    gs.forEach(g=>out.set(g[0],g));
  });
  return list.filter(x=>out.has(x)).map(x=>out.get(x));   // 照原本的先後排
}
/* 取消前的確認文字:寫清楚是哪一筆、多久;同一天還有別筆就講明不會動到。電腦與手機同一套字。
   LINE:正式系統的取消通知只認沒有（續）的那一格,只剩（續）格綁著 LINE 時不會發 */
function _cancelAsk(rows,name,date,time,who,others){
  const d=new Date(date+'T00:00:00'), line=rows.filter(x=>x.line_user_id);
  return `要取消這一筆嗎？\n\n${name}　${d.getMonth()+1}/${d.getDate()}（${'日一二三四五六'[d.getDay()]}）${time}${who?'　'+who:''}\n共 ${rows.length*30} 分鐘`
    +(others.length?`\n\n同一天另外還有 ${others.length} 筆（${others.join('、')}），不會動到。`:'')
    +(line.some(x=>!/（續）/.test(x.service||''))?'\n\n病人會收到 LINE 取消通知。':line.length?'\n\n病人這次不會收到 LINE 通知，請自己跟病人說一聲。':'\n\n病人沒有綁 LINE，不會收到通知。');
}
const _sameGuest=(x,a)=>x.patient_name===a.patient_name&&(x.patient_phone===a.patient_phone||!x.patient_phone||!a.patient_phone);   // 只用在「另外還有幾筆」的提示:Google 匯入的常常沒有電話
/* 將同病人連續時段合併成群組，供跨時段方塊使用 */
function groupConsecutiveAppts(appts){
  return _groupRows([...appts].sort((a,b)=>a.appointment_time.localeCompare(b.appointment_time)));
}
// Google 風格重疊排版：每個 item 需有 s(起始格),e(結束格)；計算 col(第幾欄)、cols(總欄數)、span(向右擴張幾欄)
function layoutOverlap(items){
  items.sort((a,b)=> a.s-b.s || a.e-b.e);
  let columns=[], lastEnd=null;
  const flush=()=>{
    const n=columns.length;
    columns.forEach((col,ci)=>col.forEach(ev=>{
      ev.col=ci; ev.cols=n;
      let span=1;
      for(let k=ci+1;k<n;k++){
        if(columns[k].some(o=>o!==ev && o.s<ev.e && o.e>ev.s)) break;
        span++;
      }
      ev.span=span;
    }));
    columns=[];
  };
  for(const ev of items){
    if(lastEnd!==null && ev.s>=lastEnd){ flush(); lastEnd=null; }
    let placed=false;
    for(const col of columns){
      if(col[col.length-1].e<=ev.s){ col.push(ev); placed=true; break; }
    }
    if(!placed) columns.push([ev]);
    lastEnd=(lastEnd===null)?ev.e:Math.max(lastEnd,ev.e);
  }
  if(columns.length) flush();
  return items;
}
function lunarLabel(date){
  const L=getLunar(date);const H=twHoliday(date);
  const lunar=L?.show||'';
  const holiday=L?.fest||H||'';
  return{lunar,holiday,hot:!!(L?.fest||H),text:holiday||lunar};
}

/* ── 存檔回饋:按下去立刻鎖住按鈕並顯示「儲存中…」,做完恢復原名(同一顆按鈕做完前再點無效) ── */
let _writing=0;                                   // 正在存檔的件數(>0 時先不理會即時同步)
async function _withBusy(btn,job){
  if(btn&&btn.dataset.busy)return;                // 連點防護
  if(_saveLock){ showToast('連線中斷後還沒重新讀到資料，先不能儲存；請等一下或重新整理'); return; }
  const old=btn?btn.innerHTML:'';
  if(btn){btn.dataset.busy='1';btn.disabled=true;btn.classList.add('is-busy');btn.textContent='儲存中…';}
  _writing++;
  try{ return await job(); }
  catch(e){ showToast('儲存失敗，請檢查網路後再試一次'); }
  finally{
    _writing--;
    if(btn&&btn.isConnected){delete btn.dataset.busy;btn.disabled=false;btn.classList.remove('is-busy');btn.innerHTML=old;}
  }
}
function _mainBtn(){ return document.querySelector('#modalArea .modal-btns .mBtn.primary'); }
/* 存完要關的是「當初那個視窗」:等待期間若已關掉、改開別的視窗,就不要誤關 */
function _closeIfSame(card){ if(card&&card.isConnected)closeModal(); }
/* 「失敗後還原」共用:steps=一串做一次還原寫入的函式(回傳一個結果或一組結果);每一步都看 error,沒成功的隔 0.4 秒重試,最多再 2 次(標了 once 的不重試:重新新增可能變兩份)。全部成功才回 true */
async function _undoAll(steps){
  const one=async f=>{ for(let k=0;k<(f.once?1:3);k++){ if(k)await new Promise(r=>setTimeout(r,400)); try{ const r=await f(), rs=Array.isArray(r)?r:[r]; if(!rs.some(x=>!x||x.error))return true; }catch(e){} } return false; };
  return (await Promise.all(steps.map(one))).every(Boolean);
}
/* ── 存檔有寫入失敗之後怎麼收尾(共用:修改預約、記事/休診、拖放都只走這裡)──
   失敗分兩種:資料庫明講的錯(有錯誤代碼)=那個寫入沒進去;連線類(沒回應、逾時、丟例外;沒有代碼)=「不確定有沒有寫進去」,不可以盲目還原,要先把資料庫現況讀回來看。
   o.parts=這次存檔的每一個寫入:{res=結果, applied(現況)=從現況看它有沒有寫進去(false／true 或寫進去的那幾列／'some'=只進去一部分), undo(結果)=把它改回去, some()=明講錯誤時是否仍有一部分寫進去, once=還原不可重試}
   o.read()=讀回受影響那幾列的現況(讀不到回 null);o.done(現況,各寫入的狀態)=其實都寫進去了→照成功收尾;o.fail('none'沒寫進去｜'undone'已改回, 錯誤)=說明失敗;o.what=哪一筆(沒能還原時寫在卡上);o.incomplete=就算都寫進去也不算完成(只做了前半步) */
const _unsure=e=>!!e&&!e.code;
const _safe=q=>Promise.resolve().then(()=>q).then(r=>r||{error:{message:'沒有回應'}},e=>({error:{message:String((e&&e.message)||e||'連線中斷')}}));
let _saveLock=false;
async function _peek(build){ const r=await _safe(build(sb.from('appointments').select('*'))); return r.error?null:(r.data||[]); }
async function _settle(o){
  const P=o.parts, err=(P.find(p=>p.res.error)||{res:{}}).res.error, need=P.some(p=>_unsure(p.res.error));
  let snap=null;
  if(need){
    for(let k=0;k<3&&!snap;k++){ if(k)await new Promise(r=>setTimeout(r,400)); snap=await o.read(); }
    if(!snap){                                   // 連現況都讀不到:明講不確定,儲存先鎖住,讀得到為止
      _saveLock=true;
      showToast('連線中斷，不確定有沒有存到，請重新整理後看這一天再決定要不要重做',{sticky:true,title:'連線中斷'});
      while(!snap){ await new Promise(r=>setTimeout(r,3000)); snap=await o.read(); }
      _saveLock=false;
    }
  }
  const st=P.map(p=>!p.res.error?true:_unsure(p.res.error)?p.applied(snap):(p.some&&p.some()?'some':false));
  if(need&&!o.incomplete&&st.every(x=>x&&x!=='some')&&!P.some(p=>p.res.error&&!_unsure(p.res.error))){ await o.done(snap,st); return; }
  const back=P.map((p,i)=>st[i]?Object.assign(()=>p.undo(st[i]===true?p.res:{data:st[i]}),{once:!!p.once}):null).filter(Boolean);
  if(!back.length){ o.fail('none',err); }
  else if(await _undoAll(back)){ o.fail('undone',err); }
  else { await _undoFailed(o.what); return; }
  if(need){ try{ _invalidateCache(); await loadData(); }catch(e){} }   // 不確定過的:畫面一律照資料庫重畫
}
/* 還原沒成功:醒目、不會自己消失的提示(講清楚哪一筆),並重新讀資料,讓畫面跟資料庫一致 */
async function _undoFailed(what){
  showToast('更新失敗，而且沒能還原：'+what+' 現在的狀態可能不對，請重新整理後檢查這一天',{sticky:true,title:'更新失敗，沒能還原'});
  try{ _invalidateCache(); await loadData(); }catch(e){}
}

const BODY_PARTS = ['頸部','肩部','腰部','膝蓋','上肢','下肢','其他'];
let curPage = 'calendar';
let patients = [];
let patientFilter = '';
let partFilter = '';

let _ptAt=0,_ptJob=null;      // 名單上次抓完的時間／正在抓的那一趟
async function loadPatients(){
  // 2026-10-22修:自動翻頁突破單次1000筆上限(病人已1654位,搜不到後段的人)
  if(_ptJob)return _ptJob;     // 已經在抓→等同一趟,不要每個字各抓一整套
  _ptJob=(async()=>{
    const PAGE=1000,q=(f)=>sb.from('patients').select('*',f===0?{count:'exact'}:undefined).order('name').order('id').range(f,f+PAGE-1);
    const [a,b]=await Promise.all([q(0),q(PAGE)]);      // 前兩頁同時抓
    if(a.error||!a.data||(b.error&&a.count>PAGE))return; // 失敗→保留原本名單
    let all=a.data.concat(b.data||[]);
    const rest=[];for(let f=PAGE*2;f<(a.count||0);f+=PAGE)rest.push(q(f));
    const rs=await Promise.all(rest); if(rs.some(r=>r.error))return;
    rs.forEach(r=>{all=all.concat(r.data||[]);});
    if(all.length){patients=all;_ptAt=Date.now();}
  })();
  try{ await _ptJob; }finally{ _ptJob=null; }
}
/* 這個名字的病歷號。同名的檔號碼不一致(可能是兩個人)就不顯示,免得認錯 */
function chartNo(name){ const s=new Set(patients.filter(p=>p.name===name).map(p=>p.chart_no||'')); return s.size===1?[...s][0]:''; }
/* 剛存好的病人資料直接補進名單,不必整份重抓 */
function _ptApply(rows,delId){
  if(delId!=null)patients=patients.filter(p=>p.id!==delId);
  (rows||[]).forEach(r=>{const i=patients.findIndex(p=>p.id===r.id); if(i>=0)patients[i]=r; else if(patients.length)patients.push(r);});
  _ptAt=0;   // 下次進病人頁在背景對一次(順便把排序排好)
}


// 整合病患：用「電話→姓名」比對，找不到才建立（first_visit = 第一次加入日期）
async function findPatient(name, phone){
  if(!name) return null;
  if(phone){
    // 電話+姓名都符=同一人;同電話不同名=家人各自建檔
    // 同名但舊檔沒電話=同一人(補電話);同名且電話不同=真同名,另建新檔
    const [r1,r2]=await Promise.all([
      sb.from('patients').select('id,phone,first_visit').eq('phone',phone).eq('name',name).limit(1),
      sb.from('patients').select('id,phone,first_visit').eq('name',name).limit(5)]);
    if(r1.error||r2.error)throw r1.error||r2.error;      // 查詢失敗≠查無此人,不然會重複建檔
    return (r1.data&&r1.data[0])||(r2.data||[]).find(p=>!p.phone)||null;
  }
  const{data,error}=await sb.from('patients').select('id,phone,first_visit').eq('name',name).limit(1);
  if(error)throw error;
  return (data&&data[0])||null;
}
async function savePatientLink(found, name, phone, date, parts, note){
  if(!name) return;
  let r=null;
  if(!found){
    r=await sb.from('patients').insert([{name,phone:phone||null,body_parts:(parts&&parts.length?parts:[]),first_visit:date||null,note:note||null}]).select();
  } else if(phone&&!found.phone){
    r=await sb.from('patients').update({phone}).eq('id',found.id).select();  // 補上原本缺的電話
  }
  if(r&&r.error){ showToast('預約已存，但病人建檔失敗：'+r.error.message); return; }
  if(r&&r.data)_ptApply(r.data);
}

// 從所有預約算出每位病患「最近來訪日期」與來訪次數（給篩選/分眾用）
let patientLastVisit={};   // 'p:電話' 或 'n:姓名' -> {last, count}
let recencyFilter='';      // '' | '3' | '6' | '12'（最近幾個月）
let _pvAt=0;             // 上次算完的時間（5 分鐘內不重抓）
let _pvJob=null;
function _pvReady(){ return _pvAt>0; }
async function loadPatientVisits(){
  if(Date.now()-_pvAt<300000&&Object.keys(patientLastVisit).length)return;
  if(_pvJob)return _pvJob;   // 已經在算→等同一趟
  _pvJob=_loadPatientVisits();
  try{ await _pvJob; }finally{ _pvJob=null; }
}
async function _loadPatientVisits(){
  // 單次查詢上限 1000 筆 → 要翻頁抓完；一次看診=同一人同一天（60 分鐘佔兩列只算一次）
  const PAGE=1000,q=(from)=>sb.from('appointments').select('patient_name,patient_phone,appointment_date,note',from===0?{count:'exact'}:undefined).neq('status','cancelled').order('id').range(from,from+PAGE-1);
  const first=await q(0);
  if(first.error||!first.data)return;
  let rows=first.data;
  const total=first.count||rows.length,rest=[];
  for(let f=PAGE;f<total;f+=PAGE)rest.push(q(f));
  (await Promise.all(rest)).forEach(r=>{if(r.data)rows=rows.concat(r.data);});
  const map={},seen=new Set();
  rows.forEach(a=>{
    if(!a.patient_name)return;
    if(a.note&&(a.note.startsWith('event:')||a.note.startsWith('memo:')))return;
    const keys=[];
    if(a.patient_phone)keys.push('p:'+a.patient_phone);
    keys.push('n:'+a.patient_name);
    keys.forEach(k=>{
      const dk=k+'|'+a.appointment_date,isNew=!seen.has(dk);seen.add(dk);
      const v=map[k]||(map[k]={last:a.appointment_date,count:0});
      if(isNew)v.count++;
      if(a.appointment_date>v.last)v.last=a.appointment_date;
    });
  });
  patientLastVisit=map;_pvAt=Date.now();
}
function patientVisitInfo(p){
  return (p.phone&&patientLastVisit['p:'+p.phone])||patientLastVisit['n:'+p.name]||null;
}
function recencyCutoff(){
  if(!recencyFilter)return null;
  const n=new Date();n.setMonth(n.getMonth()-parseInt(recencyFilter));
  return n.toISOString().slice(0,10);
}
function patientPassFilters(p){
  const nameMatch=!patientFilter||p.name.includes(patientFilter)||(p.phone&&p.phone.includes(patientFilter));
  const partMatch=!partFilter||(p.body_parts&&p.body_parts.includes(partFilter));
  let recMatch=true;
  if(recencyFilter){const info=patientVisitInfo(p);const cut=recencyCutoff();recMatch=!!(info&&info.last>=cut);}
  return nameMatch&&partMatch&&recMatch;
}
// 相對時間：今天／X天前／X週前／X個月前／X年前
function relTime(dateStr){
  if(!dateStr)return'';
  const d=new Date(dateStr+'T00:00:00'),now=new Date();
  const days=Math.floor((now-d)/86400000);
  if(days<0)return'未來';
  if(days===0)return'今天';
  if(days===1)return'昨天';
  if(days<7)return days+'天前';
  if(days<14)return'上週';
  if(days<30)return Math.floor(days/7)+'週前';
  if(days<365){const m=Math.floor(days/30);return m+'個月前';}
  const y=Math.floor(days/365),rm=Math.floor((days%365)/30);
  return y+'年'+(rm?rm+'個月':'')+'前';
}
// 相對時間的顏色（越近越亮）
function relColor(dateStr){
  const d=new Date(dateStr+'T00:00:00'),days=Math.floor((new Date()-d)/86400000);
  if(days<30)return'#2e7d32';      // 近1月 綠
  if(days<90)return'#6b4fb0';      // 近3月 紫
  if(days<180)return'#c08a52';     // 近半年 暖
  if(days<365)return'#9b8a74';     // 半年-1年 灰
  return'#bbb';                    // 更早 淺灰
}

async function submitNewPatient(){
  const name=document.getElementById('np-name').value.trim();
  if(!name){showToast('請填寫姓名');return;}
  const card=document.querySelector('#modalArea .modal');
  await _withBusy(_mainBtn(),async()=>{
  const{data,error}=await sb.from('patients').insert([{
    name,phone:document.getElementById('np-phone').value.trim()||null,
    body_parts:window._npParts||[],
    birthday:document.getElementById('np-birthday').value||null,
    first_visit:document.getElementById('np-first').value||null,
    note:document.getElementById('np-note').value.trim()||null
  }]).select();
  if(!error){_ptApply(data);_closeIfSame(card);showToast('病人資料已儲存');renderPatients();}
  else showToast('儲存失敗：'+error.message);
  });
}

async function savePatient(id){
  const name=document.getElementById('ep-name').value.trim();
  if(!name){showToast('姓名不能空白');return;}
  const card=document.querySelector('#modalArea .modal');
  await _withBusy(_mainBtn(),async()=>{
  const{data,error}=await sb.from('patients').update({
    name,phone:document.getElementById('ep-phone').value.trim()||null,
    body_parts:window._editParts||[],
    birthday:document.getElementById('ep-birthday').value||null,
    first_visit:document.getElementById('ep-first').value||null,
    note:document.getElementById('ep-note').value.trim()||null
  }).eq('id',id).select();
  if(!error){_ptApply(data);_closeIfSame(card);showToast('病人資料已更新');renderPatients();}
  else showToast('儲存失敗：'+error.message);
  });
}

async function deletePatient(id){
  if(!confirm('確定刪除此病人資料？'))return;
  const{error}=await sb.from('patients').delete().eq('id',id);
  if(error){showToast('刪除失敗：'+error.message);return;}
  _ptApply(null,id);closeModal();showToast('已刪除');renderPatients();
}

const _apptCache=new Map(); // cacheKey -> {s, e, data, ts, n}   ts=0 代表「可以先看、但要在背景重抓」
const _CACHE_TTL=90000; // 90秒快取

function _getDateRange(){
  let s,e;
  if(curView==='day'){s=e=fmtDate(curDate);}
  else if(curView==='week'){
    const ws=getWeekStart(curDate);const we=new Date(ws);we.setDate(ws.getDate()+6);
    s=fmtDate(ws);e=fmtDate(we);
  } else {
    const first=new Date(curDate.getFullYear(),curDate.getMonth(),1);
    const last=new Date(curDate.getFullYear(),curDate.getMonth()+1,0);
    s=fmtDate(first);e=fmtDate(last);
  }
  return {s,e,key:`${s}_${e}`};
}

/* ── 本機資料的維護 ──
   存檔後不再「整頁清掉重抓」,而是把變動直接補進每一份快取;
   若剛好有查詢在半路上(存檔前就出發),回來時也會補上同樣的變動,不會把舊畫面蓋回來。 */
let _loadSeq=0,_navPending=false;                 // 換日期的序號／是否正在等新日期的資料
let _fetchN=0,_staleAt=0,_mutN=0;
const _muts=[];                                   // 最近的本機變動
const _own=new Map(),_ownEid=new Map();           // 自己剛寫的:列 id／活動代碼 → 用來認出「回聲」
const _SHOWN=['id','therapist_id','patient_name','patient_phone','appointment_date','appointment_time','type','service','symptoms','note','status'];
const _sig=a=>_SHOWN.map(k=>a[k]==null?'':String(a[k])).join('|');
const _sameRows=(x,y)=>x.length===y.length&&x.every((a,i)=>_sig(a)===_sig(y[i]));
const _byOrder=(a,b)=>a.appointment_date<b.appointment_date?-1:a.appointment_date>b.appointment_date?1:a.appointment_time<b.appointment_time?-1:a.appointment_time>b.appointment_time?1:a.id-b.id;
function _mutate(data,s,e,m){
  const ids=new Set(m.up.map(r=>r.id).concat(m.del));
  const out=data.filter(a=>!ids.has(a.id)&&!(m.eid&&(a.note||'').startsWith(m.eid)));
  m.up.forEach(r=>{if(r.appointment_date>=s&&r.appointment_date<=e&&(r.status!=='cancelled'||isMemo(r)))out.push(r);});
  return out.sort(_byOrder);
}
// up=新增或改過的整列、del=消失的 id、eid=整組消失的活動(例 'event:abc')
function _applyLocal({up=[],del=[],eid=''}){
  const now=Date.now(),m={n:++_mutN,up,del,eid};
  _muts.push(m); if(_muts.length>60)_muts.shift();
  if(eid){ _ownEid.set(eid.split(':')[1],now); _apptCache.forEach(c=>c.data.forEach(a=>{if((a.note||'').startsWith(eid))_own.set(a.id,{row:null,t:now});})); }
  del.forEach(id=>_own.set(id,{row:null,t:now}));
  up.forEach(r=>_own.set(r.id,{row:r,t:now}));
  _apptCache.forEach(c=>{c.data=_mutate(c.data,c.s,c.e,m);});
  const cur=_apptCache.get(_getDateRange().key);
  appointments=cur?cur.data:_mutate(appointments,'0000','9999',m);
}
// 「先改畫面、後存檔」的動作,存成功後再補一次:存檔途中若剛好重抓過,拿到的可能還是舊的
function _confirmLocal(m){
  const same=(m.up||[]).every(r=>(_own.get(r.id)||{}).row===r)&&(m.del||[]).every(id=>(_own.get(id)||{}).row===null);
  if(!same)return;                                  // 之後又改過同一筆→以後面那次為準
  const old=appointments; _applyLocal(m); if(!_sameRows(old,appointments))_softRender();
}
function _cachePut(s,e,key,data,ts,n){
  const old=_apptCache.get(key); if(old&&old.n>n)return old;   // 較晚出發的查詢已經回來過→舊的不蓋
  const c={s,e,data,ts,n}; _apptCache.delete(key); _apptCache.set(key,c);
  if(_apptCache.size>40)_apptCache.delete(_apptCache.keys().next().value);
  return c;
}
// 找得到「涵蓋這段日期」的現成資料就直接用(整月抓好了,點其中一天不必再問)
function _cover(s,e){ let best=null; _apptCache.forEach(c=>{if(c.s<=s&&c.e>=e&&(!best||c.ts>best.ts))best=c;}); return best; }
function _cacheFor(s,e,key){
  const c=_cover(s,e); if(!c||(c.s===s&&c.e===e))return c;
  return _cachePut(s,e,key,c.data.filter(a=>a.appointment_date>=s&&a.appointment_date<=e),c.ts,c.n);
}

async function _fetchAppts(s,e,key){
  // 2026-10-06修:只載有效資料(取消單畫面從不顯示)+自動翻頁——資料庫單次最多回1000筆,
  // 整月資料超過1000筆時後面日期整批被截斷(10/17全院休診消失案)
  const all=[]; const PAGE=1000,FULL=window.PREVIEW_MODE?800:PAGE;   // 預覽時疊上覆蓋清單會少幾筆,放寬「還有下一頁」的判斷
  const n=++_fetchN,t0=Date.now(),m0=_mutN;
  for(let off=0;;off+=PAGE){
    const{data,error}=await sb.from('appointments').select('*')
      .or('status.neq.cancelled,note.like.memo:*')
      .gte('appointment_date',s).lte('appointment_date',e)
      .order('appointment_date').order('appointment_time').order('id')
      .range(off,off+PAGE-1);
    if(error||!data)return null;      // 讀取失敗→回 null 讓畫面提示,不要當成「沒人約」也不要存進快取
    all.push(...data);
    if(data.length<FULL)break;
  }
  let rows=all; _muts.forEach(m=>{if(m.n>m0)rows=_mutate(rows,s,e,m);});
  return _cachePut(s,e,key,rows,t0<_staleAt?0:Date.now(),n).data;
}

/* 背景預抓:現在這頁的前一頁和後一頁 */
let _pfT=null; const _pfBusy=new Set();
async function _prefetchRange(s,e){
  const key=`${s}_${e}`; if(_cover(s,e)||_pfBusy.has(key))return;
  _pfBusy.add(key); try{ const d=await _fetchAppts(s,e,key); if(d)await loadBirthMonths(d); }catch(e){}finally{ _pfBusy.delete(key); }
}
const _addDays=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
function _prefetchMonth(y,m){ return _prefetchRange(fmtDate(new Date(y,m,1)),fmtDate(new Date(y,m+1,0))); }
function _prefetchAdjacent(){
  clearTimeout(_pfT);
  _pfT=setTimeout(()=>{
    if(curPage!=='calendar')return;
    if(curView==='month'){ const y=curDate.getFullYear(),m=curDate.getMonth(); _prefetchMonth(y,m+1);_prefetchMonth(y,m-1); return; }
    const a=curView==='day'?curDate:getWeekStart(curDate),len=curView==='day'?1:7;   // 日:一次抓前後各 7 天;週:前後各一週
    const prevS=fmtDate(_addDays(a,-len)),prevE=fmtDate(_addDays(a,-1)),nextS=fmtDate(_addDays(a,len)),nextE=fmtDate(_addDays(a,2*len-1));
    if(!_cover(prevS,prevE)||!_cover(nextS,nextE))_prefetchRange(fmtDate(_addDays(a,-7)),fmtDate(_addDays(a,curView==='day'?7:13)));
  },600);
}
// 查生日月份;畫面上的「·N月」真的會變才重畫(以前不管有沒有新資料都多畫一次)
let _bmDrawn='';
const _bmSig=()=>appointments.map(bm).join();
function _birthThenDraw(){ loadBirthMonths(appointments).then(()=>{if(_bmSig()!==_bmDrawn)_softRender();}).catch(()=>{}); }
// 背景更新用的重畫:不跳位置;不在行事曆頁、或正在等新日期時不畫
function _softRender(){ if(curPage==='calendar'&&!_navPending)renderKeepScroll(); }
// 背景重抓的結果換上去:內容真的不同才重畫
function _softSwap(key,data){
  if(curPage!=='calendar'||_navPending||key!==_getDateRange().key)return;
  if(_modalOpen()){window._rtPend=true;return;}                       // 表單開著→先不動底下的資料
  if(dragApptId||_calSel){setTimeout(()=>{const c=_apptCache.get(key);if(c)_softSwap(key,c.data);},400);return;}
  const changed=!_sameRows(appointments,data); appointments=data;
  if(changed){ renderKeepScroll(); _birthThenDraw(); }
}

async function loadData(){
  if(sessionStorage.getItem('admin_auth')!=='1')return;
  if(curPage!=='calendar')return;              // 在病人頁時不要把畫面換回行事曆
  const my=++_loadSeq;
  const{s,e,key}=_getDateRange();
  const thQ=()=>sb.from('therapists').select('*').order('sort_order',{ascending:true,nullsFirst:false}).order('id');
  const cached=_cacheFor(s,e,key);
  // 有快取就先即時渲染
  if(cached){
    if(!therapists.length){
      const{data:ths}=await thQ();
      if(ths)therapists=ths;
      if(my!==_loadSeq)return;
    }
    _navPending=false;
    appointments=cached.data;
    render();
    _birthThenDraw();
    // 快取過期才背景刷新
    if(Date.now()-cached.ts>_CACHE_TTL)_fetchAppts(s,e,key).then(data=>{if(data)_softSwap(key,data);});
    _prefetchAdjacent();
    return;
  }
  // 無快取：治療師 & 預約同時查
  _navPending=true;_showPending();
  const[thRes,apptData]=await Promise.all([
    therapists.length?Promise.resolve({data:therapists}):thQ(),
    _fetchAppts(s,e,key)
  ]);
  if(thRes.data)therapists=thRes.data;
  if(my!==_loadSeq)return;                     // 等待期間又換了日期→這份只留在快取,不蓋掉新畫面
  _navPending=false;
  // apptData 為 null 代表讀取失敗（成功但沒資料會是空陣列）→ 出提示，別讓治療師誤以為「今天沒人約」
  if(apptData)appointments=apptData;
  else showToast('讀取預約失敗，請檢查網路後重新整理');
  render();
  _birthThenDraw();   // 生日標記真的有變才重畫
  if(apptData){
    const c=_apptCache.get(key); if(c&&!c.ts)_rtKick(true);   // 等待期間別台有改→再對一次
    _prefetchAdjacent();
  }
}

function _invalidateCache(){_staleAt=Date.now();_apptCache.clear();}

/* ════════ 治療師排班（每週固定班表）════════ */
let schedules={};            // {therapist_id: {"1":["am","pm"], ...}}  星期1~6=一~六、0=日
let _shiftTid=null;          // 排班視窗目前選的治療師
const SHIFT_BLOCKS=[
  {code:'am', name:'早診',  time:'09:00–11:00'},
  {code:'pm', name:'下午診',time:'15:00–17:00'},
  {code:'eve',name:'晚診',  time:'18:00–20:00'},
];

let customSlots={};          // {therapist_id: {"3":["09:00",...]} | null}  網路釋出時段自訂
async function loadSchedules(){
  const{data,error}=await sb.from('therapist_schedules').select('therapist_id,shifts,custom_slots');
  window._schedErr=!!(error||!data||!data.length); if(window._schedErr)return;   /* 讀不到、或整張表讀回來 0 筆(例如登入過期):保留原本的班表,不清空 */
  schedules={};customSlots={};
  (data||[]).forEach(r=>{schedules[r.therapist_id]=r.shifts||{};customSlots[r.therapist_id]=r.custom_slots||null;});
}

/* ════════ 排班＝網路釋出時段(細到每個30分鐘格,唯一版本) ════════ */
const SLOT_GROUPS=[
  {name:'早診',  slots:['09:00','09:30','10:00','10:30','11:00']},
  {name:'下午診',slots:['15:00','15:30','16:00','16:30','17:00']},
  {name:'晚診',  slots:['18:00','18:30','19:00','19:30','20:00']},
];
let _seTid=null,_seWd='1',_seSel=null;
function _seEff(tid,wd){
  const cs=customSlots[tid];
  if(cs&&cs[wd])return[...cs[wd]];
  const blocks=(schedules[tid]||{})[wd]||[];
  const out=[];SLOT_GROUPS.forEach((g,i)=>{const code=['am','pm','eve'][i];if(blocks.includes(code))g.slots.forEach(t=>out.push(t));});
  return out;
}
async function _seSave(){
  const tid=_seTid,cur=customSlots[tid]||{};
  const next={...cur};next[_seWd]=[..._seSel].sort();
  await _withBusy(_mainBtn(),async()=>{
    const{error}=await sb.from('therapist_schedules').update({custom_slots:next}).eq('therapist_id',tid);
    if(error){showToast('儲存失敗：'+error.message);return;}
    customSlots[tid]=next;showToast('已儲存，前台立即生效 ✓');
  });
}

function getFiltered(dateStr){
  return appointments.filter(a=>{
    const dm=dateStr?a.appointment_date===dateStr:true;
    const tm=curThId===0||a.therapist_id===curThId||((isEvent(a)||isMemo(a))&&a.therapist_id===null);
    return dm&&tm;
  });
}

/* ── 統計框換色（同色可挑，記 localStorage）── */
const STAT_PALETTES={
  pink :{bg:'#fef8fa',fg:'#bf7889',bd:'#f9edf0',num:'#b06378'},
  beige:{bg:'#faf6ef',fg:'#9b8358',bd:'#efe6d4',num:'#7a5638'},
  blue :{bg:'#f4f9fa',fg:'#5a8a93',bd:'#eaf2f3',num:'#3f7077'},
  green:{bg:'#f4faf5',fg:'#5f9270',bd:'#e7f0e8',num:'#3f7050'},
  grey :{bg:'#f7f7f8',fg:'#8a8580',bd:'#ededee',num:'#6b665f'},
};

// 代約：note 以 proxy:<代約者id> 記錄，回傳代約者治療師物件
function proxyOf(a){
  if(!a||!a.note||a.note.indexOf('proxy:')!==0) return null;
  const m=a.note.match(/^proxy:(\d+)/);
  if(!m) return null;
  return therapists.find(t=>t.id===parseInt(m[1]))||null;
}
// 取出乾淨的病人備註（排除 event:、剝掉 proxy:id| 前綴）；舊資料 fallback symptoms
function noteText(a){
  if(!a) return '';
  let n=a.note||'';
  if(n.indexOf('event:')===0) return '';
  if(n.indexOf('memo:')===0) n=n.slice(5);
  if(n.indexOf('proxy:')===0){ const i=n.indexOf('|'); n=(i>=0)?n.slice(i+1):''; }
  n=n.trim();
  if(!n && a.symptoms && String(a.symptoms).indexOf(PARTS_MARK)!==0) n=String(a.symptoms).trim();   // 舊後台備註存在 symptoms（但「部位:」開頭是治療部位，不算備註）
  return n;
}
// 組合 note 欄位：代約者id + 病人備註共存
function buildNote(proxyId, text){
  text=(text||'').trim();
  if(proxyId) return 'proxy:'+proxyId+(text?'|'+text:'');
  return text;
}
function thCodeRaw(t){ return t.code || t.name.slice(-1); }
function thCode(a){
  if(!a.therapist_id) return '未';
  const t=therapists.find(x=>x.id===a.therapist_id);
  if(!t) return '未';
  const tc=thCodeRaw(t);
  const p=proxyOf(a);
  if(p) return thCodeRaw(p)+'約'+tc;   // 代約顯示：軒約維
  return tc;
}
function evRangeText(ts){
  // 全部格子都選=整天;否則把連續段各自列出:7:00–10:30、18:00–23:30
  const idx=[...new Set(ts.map(t=>TIMES.indexOf(t.slice(0,5))))].filter(i=>i>=0).sort((a,b)=>a-b);
  if(idx.length>=TIMES.length) return '整天';
  if(!idx.length) return '';
  const f=t=>t.replace(/^0/,'');
  const segs=[]; let st=idx[0], pv=idx[0];
  for(let k=1;k<=idx.length;k++){ const c=idx[k];
    if(c!==pv+1){ segs.push(f(TIMES[st])+'–'+f(slotEnd(TIMES[pv]))); st=c; } pv=c; }
  return segs.join('、');
}
function apptBg(a){
  /* Google 日曆風：整塊實心填代表色 */
  if(isEvent(a)) return '#E57373';                     /* 活動/休診：淡紅 */
  if(proxyOf(a)) return '#7986CB';                     /* 代約：薰衣草 */
  if(a.therapist_id){const t=therapists.find(x=>x.id===a.therapist_id);if(t)return thColor(t);}
  return '#F6BF26';                                    /* 未指定：黃色 */
}
// 依底色亮度自動選字色（亮底→深字、暗底→白字），確保每張卡片都清楚易讀
function lumOf(hex){
  if(!hex||hex[0]!=='#'||hex.length<7) return 0;
  const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);
  return 0.299*r+0.587*g+0.114*b;
}
function apptColor(a){
  if(isEvent(a)) return '#fff';                             // 活動:白字
  if(window.innerWidth<=640) return '#222';                 // 手機：統一深字（測試，像未指定那樣）
  return lumOf(apptBg(a))>165 ? '#2b2b2b' : '#fff';
}
function apptBorder(a){
  if(isEvent(a)) return '#E57373';                     /* 活動:淡紅邊 */
  if(proxyOf(a)) return '#7986CB';                     /* 代約薰衣草邊 */
  if(a.therapist_id){const t=therapists.find(x=>x.id===a.therapist_id);if(t)return thColor(t);}
  return '#F6BF26';                                    /* 未指定：黃色 */
}
function apptLabel(a){ return a.type==='new'?'初':''; }

/* 病人預約資訊小卡：放在標籤旁的空白處（不蓋標籤），按「修改」才開完整詳情 */
/* 找這筆預約該看的問卷(規則同手機版)：①掛在這組上、有內容的 ②同名同電話、有內容的 ③掛在這組上的(就算空白) ④都沒有→同名最近一份。
   ②排在③前面,是因為手機版以前編輯初診會多存一份空白的,蓋住病人原本填的 */
async function findIntake(ids,name,phone){
  const digits=x=>(x||'').replace(/\D/g,''),tel=digits(phone);
  const filled=x=>x.birth_date||x.gender||x.discomfort_duration||x.previous_pt||x.surgery_history;
  const [r1,r2]=await Promise.all([
    sb.from('intake_forms').select('*').in('appointment_id',ids).order('id',{ascending:false}),
    sb.from('intake_forms').select('*, appointments!inner(patient_name,patient_phone)').eq('appointments.patient_name',name).order('id',{ascending:false}).limit(20)]);
  const own=r1.data||[],named=r2.data||[],same=named.filter(x=>tel.length>=8&&digits(x.appointments.patient_phone)===tel);
  return own.find(filled)||same.find(filled)||own[0]||named[0]||null;
}
function getThName(id){if(!id)return'不指定';const t=therapists.find(x=>x.id===id);return t?t.name+' 治療師':'不指定';}

// ── 主畫面（日／週）在空白時間軸上「按著拖出一段」→ 直接開新預約並帶入開始～結束（像 Google 日曆）──
let _calSel=null;
async function onCellDrop(e, newDate, newTime){
  e.preventDefault();e.currentTarget.classList.remove('drag-over');
  if(!dragApptId)return;
  if(_saveLock){ showToast('連線中斷後還沒重新讀到資料，先不能搬動；請等一下或重新整理'); onDragEnd(); return; }
  const a=appointments.find(x=>x.id===dragApptId);
  if(!a)return;
  // 用游標實際位置算落點（日＝時間；週＝哪天＋時間），拖到哪放哪（即使該時段已有人也能精準落下，重疊會並排顯示）
  const _tgt=dragTargetAt(e);
  if(_tgt){ newDate=_tgt.date; newTime=_tgt.time; }
  // 找出這張卡片代表的整組（連續同病人時段）→ 整組一起搬，保持相對位置
  const dayAppts=appointments.filter(x=>x.appointment_date===a.appointment_date&&x.status!=='cancelled');
  const grp=(groupConsecutiveAppts(dayAppts).find(g=>g.some(x=>x.id===dragApptId))||[a])
            .slice().sort((x,y)=>x.appointment_time.localeCompare(y.appointment_time));
  const baseIdx=TIMES.indexOf(grp[0].appointment_time.slice(0,5));
  const newBaseIdx=TIMES.indexOf(newTime);
  if(newBaseIdx<0)return;
  if(grp[0].appointment_date===newDate && baseIdx===newBaseIdx)return;
  // 每格依相對位移計算新時間
  const moves=grp.map(x=>{
    const off=TIMES.indexOf(x.appointment_time.slice(0,5))-baseIdx;
    const ni=newBaseIdx+off;
    return {row:x, nt:(ni>=0&&ni<TIMES.length)?TIMES[ni]+':00':null};
  });
  if(moves.some(m=>m.nt===null)){showToast('超出時間範圍');return;}
  const before=grp.map(x=>({...x}));
  onDragEnd();                                  // 卡片等一下會重畫,先把拖曳小標籤收乾淨
  const after=moves.map(m=>({...m.row,appointment_date:newDate,appointment_time:m.nt}));
  _applyLocal({up:after});
  renderKeepScroll();                           // 先搬給你看(保留捲動位置),同時在背後存檔
  _writing++;
  _dragQ=_dragQ.then(async()=>{                 // 連續拖好幾次→照順序存
    const put=(id,d,t)=>sb.from('appointments').update({appointment_date:d,appointment_time:t}).eq('id',id);
    const rs=await Promise.all(moves.map(m=>_safe(put(m.row.id,newDate,m.nt))));
    const bad=rs.find(r=>r.error);
    if(!bad){_confirmLocal({up:after});showToast(`已移至 ${newDate.slice(5)} ${newTime}`);return;}
    // 半套寫入救援：把「已經寫進資料庫」的幾格也改回原位，避免一筆預約被拆散在兩個時段(回應沒回來的那幾格先讀回來核對)
    await _settle({
      parts:moves.map((m,i)=>({res:rs[i],
        applied:snap=>{ const c=snap.find(x=>x.id===m.row.id); return !!c&&c.appointment_date===newDate&&String(c.appointment_time).slice(0,5)===m.nt.slice(0,5); },
        undo:()=>put(before[i].id,before[i].appointment_date,before[i].appointment_time)})),
      read:()=>_peek(q=>q.in('id',moves.map(m=>m.row.id))),
      done:()=>{ _confirmLocal({up:after}); showToast(`已移至 ${newDate.slice(5)} ${newTime}`); },
      fail:()=>{ _applyLocal({up:before}); renderKeepScroll(); showToast('同步失敗，已還原，請再試一次'); _rtKick(true); },   // 再跟資料庫對一次
      what:`${a.patient_name||''} ${before[0].appointment_date} ${before[0].appointment_time.slice(0,5)} 那筆預約（搬到 ${newDate} 途中）`});
  }).catch(()=>{}).finally(()=>{_writing--;});
  await _dragQ;
}
let _dragQ=Promise.resolve();

/* ============ 即時同步（別台裝置改了預約,這裡幾秒內自動更新;彈窗開著先不打擾） ============ */
let _rtT=null,_rtQ=[],_rtForce=false;
function _modalOpen(){ const m=document.getElementById('modalArea'); return !!(m&&m.innerHTML.trim()); }
/* 這則通知的內容,本機是不是早就有了?(自己剛存的會繞一圈回來=回聲;內容相同就不必重抓) */
function _isEcho(p){
  const nw=p&&p.new&&p.new.id!=null?p.new:null, id=nw?nw.id:(p&&p.old&&p.old.id);
  if(id==null)return false;
  const o=_own.get(id), fresh=o&&Date.now()-o.t<120000;
  if(!nw)return !!(fresh&&o.row===null);                       // 刪除
  if(nw.status==='cancelled'&&!isMemo(nw)){
    if(fresh&&o.row===null)return true;
    const m=(nw.note||'').match(/^(?:event|del):(\w+)/); if(m&&Date.now()-(_ownEid.get(m[1])||0)<120000)return true;
  }
  let row=fresh?o.row:null;
  if(!row)_apptCache.forEach(c=>{row=row||c.data.find(a=>a.id===id);});
  if(!row||_sig(row)!==_sig(nw))return false;
  // 看得到的內容一樣,只是同步引擎補了 Google 連結之類→默默補進本機,不必重抓重畫
  const patch=a=>{if(a.id===id)['google_event_id','line_user_id','therapist_name','updated_at'].forEach(k=>{if(k in nw)a[k]=nw[k];});};
  _apptCache.forEach(c=>c.data.forEach(patch));
  return true;
}
function _rtEvent(p){ _rtQ.push(p); _rtKick(); }
function _rtKick(force){                 // force=不管有沒有通知都對一次(切回視窗、存檔失敗後)
  if(force===true)_rtForce=true;
  clearTimeout(_rtT); _rtT=setTimeout(_rtRun,800);
}
async function _rtRun(){
  if(_writing>0||dragApptId||_calSel){ clearTimeout(_rtT);_rtT=setTimeout(_rtRun,400); return; }   // 正在存檔或拖曳→等一下
  const q=_rtQ; _rtQ=[];
  if(q.filter(p=>!_isEcho(p)).length)_rtForce=true;
  if(!_rtForce)return;
  _rtForce=false;
  _staleAt=Date.now(); _apptCache.forEach(c=>{c.ts=0;});       // 其他頁:先看舊的、背景再更新
  if(_modalOpen()){ window._rtPend=true; return; }
  if(sessionStorage.getItem('admin_auth')!=='1'||curPage!=='calendar'||_navPending)return;
  const{s,e,key}=_getDateRange(),data=await _fetchAppts(s,e,key);
  if(data)_softSwap(key,data);                                 // 畫面不清空、位置不動、有變才畫一次
}
try{
  sb.channel('appt-rt').on('postgres_changes',{event:'*',schema:'public',table:'appointments'},_rtEvent)
    .on('postgres_changes',{event:'*',schema:'public',table:'therapist_schedules'},async()=>{
      if(_modalOpen()) return;                  // 排班視窗開著時別蓋掉未儲存的勾選
      try{ await loadSchedules(); }catch(e){}   // 班表/釋出時段變了→靜靜更新資料
    }).subscribe();
}catch(e){}
document.addEventListener('visibilitychange',()=>{ if(!document.hidden) _rtKick(true); });
/* 部位存進預約 symptoms：格式 "部位:左肩膀,右膝蓋｜其他:肋骨"（前綴避免跟舊備註混淆）*/
const PARTS_MARK='部位:';
function buildPartsSymptoms(parts, other){
  parts=parts||[]; other=(other||'').trim();
  if(!parts.length && !other) return '';
  return PARTS_MARK + parts.join(',') + (other?('｜其他:'+other):'');
}
function parseParts(symptoms){
  const s=String(symptoms||'');
  if(s.indexOf(PARTS_MARK)!==0) return {parts:[], other:''};
  const body=s.slice(PARTS_MARK.length);
  const SEP='｜其他:';
  const i=body.indexOf(SEP);
  const partStr=i>=0?body.slice(0,i):body;
  const other=i>=0?body.slice(i+SEP.length):'';
  return {parts:partStr?partStr.split(',').filter(Boolean):[], other};
}
// 把某筆預約的治療部位組成可讀文字（標籤短顯示、小卡完整都用這個）
function partsText(a){
  const p=parseParts(a&&a.symptoms);
  let arr=p.parts.slice();
  if(p.other) arr.push('其他:'+p.other);
  return arr.join('・');
}
const EX_LIB=[
  { tag:'肩頸', color:'#7AA095', items:[
    { title:'肩頸放鬆運動', url:'https://www.youtube.com/watch?v=Utmh8WTKObc' },
  ]},
  { tag:'下背', color:'#C18A5E', items:[
    { title:'5分鐘脊椎伸展', url:'https://www.youtube.com/watch?v=cborst0Nai8' },
    { title:'貓牛式伸展', url:'https://www.youtube.com/watch?v=cborst0Nai8' },
  ]},
  { tag:'膝蓋', color:'#6E94A6', items:[
    { title:'膝關節保養運動', url:'https://www.youtube.com/watch?v=hBkbEDyjXpo' },
  ]},
  { tag:'銀髮', color:'#A6896E', items:[
    { title:'下肢肌力訓練', url:'https://www.youtube.com/watch?v=JBlgmgeTJbg' },
  ]},
];
async function saveHomeExercise(lineUserId){
  const msg=document.getElementById('hx-msg');
  const items=[...document.querySelectorAll('.hx-cb:checked')].map(cb=>({title:cb.dataset.title,url:cb.dataset.url,tag:cb.dataset.tag,color:cb.dataset.color}));
  const note=(document.getElementById('hx-note').value||'').trim();
  if(!items.length){ msg.style.color='var(--new-color)'; msg.textContent='請至少勾選一項運動'; return; }
  if(!lineUserId){ msg.style.color='var(--new-color)'; msg.textContent='這位病人沒有 LINE 綁定，無法推送（請他用 LINE 線上預約一次）'; return; }
  msg.style.color='var(--muted)'; msg.textContent='儲存中…';
  try{
    const {error}=await sb.from('home_exercises').upsert({line_user_id:lineUserId,items,note,updated_at:new Date().toISOString()},{onConflict:'line_user_id'});
    if(error) throw error;
    msg.style.color='var(--accent)'; msg.textContent='✅ 已儲存指派（'+items.length+' 支），病人打「我的運動」就收得到';
  }catch(e){ msg.style.color='var(--new-color)'; msg.textContent='儲存失敗：'+(e.message||e); }
}

// 開始→結束 之間要佔的 30 分鐘格子（含開始、不含結束）；end<=start 至少回傳 1 格
function slotRange(start, end){
  const out=[]; let t=start, guard=0;
  while(t<end && guard<60){ out.push(t); t=slotEnd(t); guard++; }
  if(!out.length) out.push(start);
  return out;
}


// 重疊檢查：同治療師、同日、時段相交 → 跳確認（後台允許重疊，只提醒一聲）。回 true=可繼續、false=使用者取消
let _askedAt=0;   // 上次跳出「時段重疊」詢問的時間
let _patQ=Promise.resolve();   // 病人建檔排隊,避免連續約同一位新病人時重複建檔
/* 預約存好後在背後建病人檔。查詢失敗會再試一次;還沒做完就要關分頁→瀏覽器會先問;最後仍失敗→提示 */
function _linkPatient(pat,name,phone,date,parts,note){
  const hold=e=>{e.preventDefault();e.returnValue='';};
  window.addEventListener('beforeunload',hold);
  _patQ=pat.catch(()=>findPatient(name,phone)).then(f=>savePatientLink(f,name,phone,date,parts,note))
    .catch(()=>showToast('預約已存，但病人建檔失敗，請到病人頁確認「'+name+'」'))
    .finally(()=>window.removeEventListener('beforeunload',hold));
}
async function checkOverlapConfirm(date, thId, slots, excludeIds){
  if(!thId) return true;
  const{data}=await sb.from('appointments').select('id,patient_name,appointment_time,note,status').eq('appointment_date',date).eq('therapist_id',parseInt(thId)).neq('status','cancelled');
  const ex=new Set(excludeIds||[]), slotSet=new Set(slots);
  const clash=(data||[]).filter(x=>!ex.has(x.id)&&!isEvent(x)&&slotSet.has(x.appointment_time.slice(0,5)));
  if(!clash.length) return true;
  _askedAt=Date.now();
  const names=[...new Set(clash.map(x=>x.patient_name))].join('、');
  return confirm(`⚠️ 這個時段該治療師已經有預約：${names}\n\n此預約會與其他時段重疊，確定要繼續嗎？（現場自行分流）`);
}
async function submitNewAppt(){
  const name=document.getElementById('na-name').value.trim();
  const phone=document.getElementById('na-phone').value.trim();
  const thId=document.getElementById('na-th').value;
  const date=`${_naSelY}-${String(_naSelM+1).padStart(2,'0')}-${String(_naSelD).padStart(2,'0')}`;
  const time=document.getElementById('na-time').value;
  const note=document.getElementById('na-note').value.trim();
  if(!name||!time){showToast('請填寫姓名與時段');return;}
  if(window._naType==='new'&&!phone){showToast('初診請填寫電話');return;}
  const partsSym=buildPartsSymptoms(window._naParts,(document.getElementById('na-other')||{}).value);   // 治療部位存進 symptoms
  // 依「開始→結束」建出連續 30 分鐘格子（每格一筆，前台才會把整段封鎖）
  const endV=document.getElementById('na-end')?document.getElementById('na-end').value:slotEnd(time);
  const slots=slotRange(time, endV);
  const durMin=slots.length*30;
  const service=window._naType==='new'?'初診評估':('複診'+durMin+'分鐘');
  const proxyId=document.getElementById('na-proxy')?document.getElementById('na-proxy').value:(window._naProxyId||'');
  window._naProxyId=proxyId?parseInt(proxyId):null;
  const type=window._naType||'return',parts=(window._naParts||[]).slice(),card=document.querySelector('#modalArea .modal');
  await _withBusy(_mainBtn(),async()=>{
    const pat=_patQ.then(()=>findPatient(name,phone));             // 查病人跟查重疊互不相依→同時進行
    pat.catch(()=>{});
    if(!await checkOverlapConfirm(date, thId, slots, [])) return;   // 重疊提醒
    // 多格一次寫入:要嘛整組成功、要嘛整組沒寫(以前一格一趟,可能只寫進一半)
    const{data,error}=await sb.from('appointments').insert(slots.map((t,i)=>({
      therapist_id:thId?parseInt(thId):null,
      patient_name:name,patient_phone:phone,
      appointment_date:date,appointment_time:t+':00',
      type,service:i===0?service:service+'（續）',
      symptoms:partsSym,note:buildNote(proxyId,note),status:'confirmed'
    }))).select();
    if(error){showToast('新增失敗：'+error.message);return;}
    _linkPatient(pat,name,phone,date,parts,note);   // 每次預約都整合病患:用電話/姓名比對,找不到才建立(關窗前就先送出)
    window._naProxyId=null;
    _applyLocal({up:data||[]});
    showToast('預約已新增',{rows:data||[],card});renderKeepScroll();
    if(!data||data.length!==slots.length)_rtKick(true);
    _birthThenDraw();
  });
}
// ── 編輯預約：儲存變更（更新姓名/電話/治療師/日期/時段/類型/服務/備註）──
async function submitEditAppt(id){
  const a=appointments.find(x=>x.id===id);   // 編輯前的原始資料（用來找第二格兄弟列）
  const name=document.getElementById('na-name').value.trim();
  const phone=document.getElementById('na-phone').value.trim();
  const thId=document.getElementById('na-th').value;
  const date=`${_naSelY}-${String(_naSelM+1).padStart(2,'0')}-${String(_naSelD).padStart(2,'0')}`;
  const time=document.getElementById('na-time').value;
  const note=document.getElementById('na-note').value.trim();
  if(!name||!time){showToast('請填寫姓名與時段');return;}
  if(window._naType==='new'&&!phone){showToast('初診請填寫電話');return;}
  const partsSym=buildPartsSymptoms(window._naParts,(document.getElementById('na-other')||{}).value);   // 治療部位存進 symptoms
  const endV=document.getElementById('na-end')?document.getElementById('na-end').value:slotEnd(time);
  const slots=slotRange(time, endV);
  const durMin=slots.length*30;
  const service=window._naType==='new'?'初診評估':('複診'+durMin+'分鐘');
  const proxyId=document.getElementById('na-proxy')?document.getElementById('na-proxy').value:'';
  const thVal=thId?parseInt(thId):null;
  const noteVal=buildNote(proxyId,note);
  // 找出這筆原本的整組連續格子（含本身），由早到晚排序
  let oldGroup=[a].filter(Boolean);
  if(a){
    const _dl=appointments.filter(x=>x.appointment_date===a.appointment_date&&x.status==='confirmed');
    oldGroup=(groupConsecutiveAppts(_dl).find(g=>g.some(x=>x.id===id))||[a]).slice()
      .sort((x,y)=>x.appointment_time.localeCompare(y.appointment_time));
  }
  const type=window._naType||'return',card=document.querySelector('#modalArea .modal'),oldIds=oldGroup.map(x=>x.id);
  await _withBusy(_mainBtn(),async()=>{
    // 防撞車:存檔前跟資料庫核對這組還健在(可能剛被手機App等其他裝置改掉,本機畫面已過時)
    const alive=async()=>{
      if(!a||!oldGroup.length)return true;
      const {data:_cur}=await sb.from('appointments').select('id,status').in('id',oldIds);
      return !!_cur&&_cur.filter(x=>x.status==='confirmed').length===oldGroup.length;
    };
    const pat=_patQ.then(()=>findPatient(name,phone)); pat.catch(()=>{});
    const t0=Date.now(),first=alive();                                  // 三個查詢互不相依→同時進行
    if(!await checkOverlapConfirm(date, thId, slots, oldIds)) return;   // 重疊提醒（排除自己）
    let ok=await first;
    if(ok&&_askedAt>=t0)ok=await alive();                               // 剛剛停下來問過人→存檔前再核對一次
    if(!ok){
      showToast('這筆預約剛被其他裝置修改過，已重新載入，請再操作一次');
      _closeIfSame(card); _invalidateCache(); await loadData(); return;
    }
    // 對齊到新時段：能更新就更新、不夠就新增、多出來就軟刪(各項同時送出)
    const T=()=>sb.from('appointments'),jobs=[],undo=[],extra=[],chk=[];
    const same=(c,r)=>!!c&&Object.keys(r).every(k=>String(c[k]==null?'':c[k])===String(r[k]==null?'':r[k])), known=new Set(appointments.map(x=>x.id));   // 核對用:資料庫那一列跟這次要寫的內容一不一樣;存檔前本機就認得的編號
    const thName=thVal==null?'不指定':((therapists.find(t=>t.id===thVal)||{}).name||null);
    slots.forEach((t,i)=>{
      const row={therapist_id:thVal,patient_name:name,patient_phone:phone,
        appointment_date:date,appointment_time:t+':00',
        type,service:i===0?service:service+'（續）',symptoms:partsSym,note:noteVal};
      if(thName)row.therapist_name=thName;          // 換治療師時名字欄位要跟著換
      const o=oldGroup[i];
      if(o){
        jobs.push(T().update(row).eq('id',o.id).select());
        undo.push(()=>T().update(Object.fromEntries(Object.keys(row).map(k=>[k,o[k]]))).eq('id',o.id));
        chk.push(snap=>same(snap.find(x=>x.id===o.id),row));
      }else{
        // 延長時長新增的半格:繼承整組的治療師名/Google連結/LINE綁定,避免被同步引擎當成獨立新預約(孤兒問題)
        const inherit={therapist_name:thName, google_event_id:oldGroup[0]?.google_event_id||null, line_user_id:oldGroup[0]?.line_user_id||null};
        extra.push({...row,...inherit,status:'confirmed'});
      }
    });
    if(extra.length){
      jobs.push(T().insert(extra).select());
      undo.push(r=>T().update({status:'cancelled',line_user_id:null}).in('id',(r.data||[]).map(x=>x.id)));
      chk.push(snap=>{ const n=snap.filter(x=>!known.has(x.id)&&x.status==='confirmed'&&extra.some(e=>same(x,{appointment_date:e.appointment_date,appointment_time:e.appointment_time,patient_name:e.patient_name,patient_phone:e.patient_phone,therapist_id:e.therapist_id,service:e.service,note:e.note}))); return n.length>=extra.length?n:false; });   // 這次新增的半格:只認存檔前沒見過、內容跟這次一樣的列
    }
    const gone=oldGroup.slice(slots.length);
    if(gone.length){
      // 縮短時長多出來的格子＝軟性移除，不是真的取消預約：一併清掉 line_user_id，
      // 讓 Make 的取消通知條件(status=cancelled 且 line_user_id 存在)不成立，病人才不會收到「預約已取消」
      jobs.push(T().update({status:'cancelled', line_user_id:null}).in('id',gone.map(x=>x.id)));
      undo.push(()=>Promise.all(gone.map(x=>T().update({status:'confirmed',line_user_id:x.line_user_id||null}).eq('id',x.id))));
      chk.push(snap=>gone.every(g=>(snap.find(x=>x.id===g.id)||{}).status==='cancelled'));
    }
    const fin=up=>{
    _linkPatient(pat,name,phone,date,[],note);      // 編輯也整合病患
    _applyLocal({up,del:gone.map(x=>x.id)});
    showToast('預約已更新',{rows:up,edit:1,card});renderKeepScroll();
    if(up.length!==slots.length)_rtKick(true);
    _birthThenDraw();
    };
    const rs=await Promise.all(jobs.map(_safe)),bad=rs.find(r=>r.error);
    if(bad){
      // 已寫進去的改回原樣,不留半套;回應沒回來的先讀回來核對;沒能改回就明講(共用 _settle)
      await _settle({
        parts:rs.map((r,i)=>({res:r,applied:chk[i],undo:undo[i]})),
        read:async()=>{ const [x,y]=await Promise.all([_peek(q=>q.in('id',oldIds)),_peek(q=>q.eq('appointment_date',date).eq('patient_name',name))]); return x&&y?x.concat(y.filter(r=>!x.some(z=>z.id===r.id))):null; },
        done:(snap,st)=>{ const nu=Math.min(slots.length,oldGroup.length); fin(oldGroup.slice(0,nu).map(o=>snap.find(x=>x.id===o.id)).filter(Boolean).concat(extra.length?(Array.isArray(st[nu])?st[nu]:(rs[nu].data||[])):[])); },   // 其實都存進去了:用讀回來的那幾列照成功收尾
        fail:(k,e)=>{ showToast(k==='none'&&_unsure(e)?'儲存失敗：連線中斷，資料沒有變動，請再試一次':'儲存失敗，已還原：'+e.message); _rtKick(true); },
        what:`${(a&&a.patient_name)||name} ${(a&&a.appointment_date)||date} ${oldGroup[0]?oldGroup[0].appointment_time.slice(0,5):''} 起共 ${oldGroup.length} 格的預約`});
      return;
    }
    fin(rs.flatMap(r=>r.data||[]));
  });
}


const _span=g=>g[0].appointment_time.slice(0,5)+'–'+slotEnd(g[g.length-1].appointment_time);
async function cancelAppt(id){
  const a=appointments.find(x=>x.id===id);
  // 一小時=兩格(兩筆)；找出「同一筆預約的所有連續格子」一起取消，不用按兩次
  let ids=[id],rows=a?[a]:[],others=[];
  if(a){
    try{
      const sameDay=appointments.filter(x=>x.appointment_date===a.appointment_date&&x.status!=='cancelled');
      const all=groupConsecutiveAppts(sameDay), grp=all.find(g=>g.some(x=>x.id===id));
      if(grp&&grp.length){ids=grp.map(x=>x.id);rows=grp;}
      others=all.filter(g=>g!==grp&&!isEvent(g[0])&&!isMemo(g[0])&&_sameGuest(g[0],a)).map(_span);
    }catch(e){}
  }
  const n=ids.length;
  if(!confirm(a?_cancelAsk(rows,a.patient_name,a.appointment_date,_span(rows),a.therapist_name||(a.therapist_id==null?'不指定':(therapists.find(t=>t.id===a.therapist_id)||{}).name||''),others):'確定要取消這個預約嗎？'))return;
  _writing++;
  _applyLocal({del:ids});renderKeepScroll();showToast('取消中…');   // 先從畫面拿掉,背後存檔
  let error=null;
  try{ ({error}=await sb.from('appointments').update({status:'cancelled'}).in('id',ids)); }catch(e){ error=e; }
  _writing--;
  if(error){ _applyLocal({up:rows});renderKeepScroll();showToast('取消失敗，已還原：'+(error.message||'請檢查網路'));_rtKick(true);return; }
  _confirmLocal({del:ids});
  showToast(`已取消預約（${n*30} 分鐘）`);
}
async function restoreAppt(id){
  const{error}=await sb.from('appointments').update({status:'confirmed'}).eq('id',id);
  if(error){showToast('恢復失敗：'+(error.message||'請檢查網路'));return;}
  showToast('已恢復預約');_invalidateCache();await loadData();
}

/* ── 活動功能 ── */
function _genEventId(){ return Math.random().toString(36).slice(2)+Date.now().toString(36); }

let _evCalY=new Date().getFullYear(), _evCalM=new Date().getMonth();
let _evSelY=new Date().getFullYear(), _evSelM=new Date().getMonth(), _evSelD=new Date().getDate();

// 新增預約的行事曆狀態
let _naCalY=new Date().getFullYear(), _naCalM=new Date().getMonth();
let _naSelY=new Date().getFullYear(), _naSelM=new Date().getMonth(), _naSelD=new Date().getDate();

async function submitNewEvent(){
  const title=document.getElementById('ev-title').value.trim();
  const date=`${_evSelY}-${String(_evSelM+1).padStart(2,'0')}-${String(_evSelD).padStart(2,'0')}`;
  const note=document.getElementById('ev-note').value.trim();
  if(!title||!date){showToast('請填寫名稱');return;}
  if(!window._evTimes.length){
    if(window._evKind==='memo'){ window._evTimes=['12:00']; }   // 活動記事免選時段,預設掛中午(純顯示用落點)
    else { showToast('請選擇時段'); return; }
  }
  if(!window._evThs.length){
    if(window._evKind==='memo'){ window._evThs=['all']; }   // 活動記事=純顯示便利貼,不用選人,自動當全部
    else { showToast('請選擇影響治療師（或按「全部」）'); return; }
  }
  const eventId=_genEventId();
  const evPfx=window._evKind==='memo'?'memo':'event';
  const evSt=window._evKind==='memo'?'cancelled':'confirmed';   /* 活動用cancelled=不擋前台預約,純顯示 */
  const isAll=window._evThs.includes('all');
  const thIds=isAll?[null]:window._evThs;
  const dates=[];
  { const _s=new Date(date+'T00:00:00'); const _e=new Date((window._evSelEnd||date)+'T00:00:00');
    for(let _d=new Date(_s); _d<=_e; _d.setDate(_d.getDate()+1)) dates.push(fmtDate(_d)); }
  if(dates.length>31){showToast('一次最多選 31 天');return;}
  const rows=[];
  for(const dd of dates){
  for(const t of window._evTimes){
    for(const thId of thIds){
      rows.push({
        therapist_id:thId,
        patient_name:title,
        patient_phone:'',
        appointment_date:dd,
        appointment_time:t+':00',
        type:'new',
        service:note||'',
        symptoms:'',
        note:`${evPfx}:${eventId}`,
        status:evSt,
        line_user_id:null,
        therapist_name:isAll?'全部':(therapists.find(x=>x.id===thId)?.name||null)
      });
    }
  }
  }
  const eid=window._evEditEid,oldKind=window._evEditKind,kw=window._evKind==='memo'?'記事':'休診',card=document.querySelector('#modalArea .modal');
  await _withBusy(_mainBtn(),async()=>{
    let gone=null;
    const A=()=>sb.from('appointments'), was=eid&&oldKind==='memo'?appointments.filter(x=>(x.note||'').startsWith(`memo:${eid}`)):[];   // 原本那組記事在本機的樣子(刪除的回應沒回來時,靠它放回去)
    const what=`「${title}」${dates[0]}${dates.length>1?' 起 '+dates.length+' 天':''}的${eid?(oldKind==='memo'?'記事':'休診'):kw}`;
    const read=async()=>{ const [x,y]=await Promise.all([_peek(q=>q.like('note',`${evPfx}:${eventId}%`)),eid?_peek(q=>q.like('note',`${oldKind}:${eid}%`)):[]]); return x&&y?x.concat(y):null; };
    const oldPart=r=>oldKind==='memo'
      ?{res:r,once:true,applied:snap=>!snap.some(x=>(x.note||'').startsWith(`memo:${eid}`)),undo:()=>{ const g=(gone&&gone.length?gone:was).map(({id,...x})=>x); return g.length?A().insert(g):{}; }}
      :{res:r,applied:snap=>{ const o=snap.filter(x=>(x.note||'').startsWith(`event:${eid}`)); return o.length>0&&o.every(x=>x.status==='cancelled'); },undo:()=>A().update({status:'confirmed'}).like('note',`event:${eid}%`)};
    const fail=(k,e)=>{ showToast(k==='none'&&_unsure(e)?(eid?'更新':'新增')+'失敗：連線中斷，資料沒有變動，請再試一次':(eid?'更新':'新增')+'失敗'+(eid?'，已還原':'')+'：'+e.message); _rtKick(true); };
    if(eid){
      let e0;
      if(oldKind==='memo'){ ({data:gone,error:e0}=await _safe(A().delete().like('note',`memo:${eid}%`).select())); }
      else { ({error:e0}=await _safe(A().update({status:'cancelled'}).like('note',`event:${eid}%`))); }
      if(e0&&!_unsure(e0)){showToast('更新失敗：'+e0.message);return;}
      if(e0){ await _settle({parts:[oldPart({error:e0})],read,incomplete:true,done:()=>{},fail,what}); return; }   // 收掉舊的那一步回應沒回來:讀回來看,收掉了就放回去
    }
    let error=null; const saved=[];
    for(let _i=0;_i<rows.length&&!error;_i+=400){
      const r=await _safe(A().insert(rows.slice(_i,_i+400)).select()); error=r.error; if(r.data)saved.push(...r.data);
    }
    const fin=saved=>{
    _applyLocal({up:saved,eid:eid?`${oldKind}:${eid}`:''});
    if(window._evEditEid===eid){window._evEditEid=null;window._evEditKind=null;}
    _closeIfSame(card);showToast(kw+(eid?'已更新':'已新增'));renderKeepScroll();
    if(saved.length!==rows.length)_rtKick(true);
    };
    if(error){
      // 新的沒寫成功→已寫進去的那幾批收掉、原本那組放回去,不要讓休診憑空消失;回應沒回來的先讀回來核對(共用 _settle)
      const newPart={res:{error},some:()=>saved.length>0,
        applied:snap=>{ const n=snap.filter(x=>(x.note||'').startsWith(`${evPfx}:${eventId}`)&&x.status===evSt); return n.length>=rows.length?n:(n.length?'some':false); },
        undo:()=>A().update({status:'cancelled',note:'del:'+eventId}).like('note',`${evPfx}:${eventId}%`)};
      await _settle({parts:(eid?[oldPart({})]:[]).concat(newPart),read,done:(snap,st)=>fin(st[st.length-1]),fail,what:what+`（共 ${rows.length} 格）`});
      return;
    }
    fin(saved);
  });
}

async function deleteEvent(id){
  const a=appointments.find(x=>x.id===id);
  if(!a)return;
  const kw=isMemo(a)?'記事':'休診';
  if(!confirm('確定刪除此'+kw+'？所有相關時段都會一併移除'))return;
  const m=(a.note||'').match(/(event|memo):(\w+)/);
  const card=document.querySelector('#modalArea .modal');
  await _withBusy(document.querySelector('#modalArea .modal-btns .mBtn.danger'),async()=>{
  let error;
  if(m&&m[1]==='memo'){
    ({error}=await sb.from('appointments').delete().like('note',`memo:${m[2]}%`));
  } else if(m){
    ({error}=await sb.from('appointments').update({status:'cancelled',note:'del:'+m[2]}).like('note',`event:${m[2]}%`));
  } else {
    ({error}=await sb.from('appointments').update({status:'cancelled'}).eq('id',id));
  }
  if(error){showToast('刪除失敗：'+error.message);return;}
  _applyLocal(m?{eid:`${m[1]}:${m[2]}`}:{del:[id]});
  _closeIfSame(card);showToast(kw+'已刪除');renderKeepScroll();
  });
}

/* ══ 病人頁治療紀錄:本機紀錄、雲端同步、存檔/刪除(原 admin-trk.js 前半) ══ */
(function(){
'use strict';
window.TRK={sel:null,cv:{},cvIdx:null,pop:null,cal:null,nvDate:'',nvTime:'',msg:'',copied:false,page:0,skipLoad:false};

var LSX=window.PREVIEW_MODE?'_preview':'';   /* 預覽時用另一格本機儲存,不碰正式版的離線資料 */
function db(){ try{return JSON.parse(localStorage.getItem('ptrack_v1'+LSX))||{patients:[]};}catch(e){return{patients:[]};} }
function saveDb(d){ localStorage.setItem('ptrack_v1'+LSX,JSON.stringify(d)); }
var _recRaw=null,_recMap={};
function rec(name){   /* 只讀用:整包紀錄沒變就不重新解析(清單一次要查 50 位) */
  var raw=localStorage.getItem('ptrack_v1'+LSX);
  if(raw!==_recRaw){ _recRaw=raw; _recMap={}; db().patients.forEach(function(x){ if(!_recMap['n:'+x.name])_recMap['n:'+x.name]=x; }); }
  return _recMap['n:'+name]||null;
}
window._trkRec=rec;
function today(){ var d=new Date(); return d.getFullYear()+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+String(d.getDate()).padStart(2,'0'); }
function nowHM(){ var d=new Date(); return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'); }
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'); }
function fmtNv(d,t){ if(!d)return''; var p=d.split('-').map(Number); var wd='日一二三四五六'[new Date(p[0],p[1]-1,p[2]).getDay()]; return p[1]+'/'+p[2]+'('+wd+')'+(t?' '+t:''); }

/* ── 雲端同步層:Supabase treatment_records ↔ localStorage(離線快取) ── */
function genCid(){ return 'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,8); }
function delQ(){ try{return JSON.parse(localStorage.getItem('ptrack_del_v1'+LSX))||[];}catch(e){return[];} }
function saveDelQ(a){ localStorage.setItem('ptrack_del_v1'+LSX,JSON.stringify(a)); }
function sbc(){ return (typeof sb!=='undefined')?sb:null; }
function toRow(name,v){
  var p=(typeof patients!=='undefined'&&patients||[]).find(function(x){return x.name===name;});
  return {cid:v.cid, patient_id:p?p.id:null, patient_name:name,
    date:v.date||'', time:v.time||'', pain_before:v.painBefore==null?'':String(v.painBefore),
    pain_after:v.painAfter==null?'':String(v.painAfter), swelling:v.swelling||'', tx1:v.tx1||'',
    tx2:v.tx2||'', home:v.home||'', next_visit:v.nextVisit||'', therapist:v.therapist||'',
    updated_at:new Date().toISOString()};
}
window.trkPush=function(){
  var c=sbc(); if(!c||!navigator.onLine)return Promise.resolve(false);
  return c.auth.getSession().then(function(s){
    if(!s.data.session)return false;
    var d=db(), rows=[], changed=false;
    d.patients.forEach(function(r){ r.visits.forEach(function(v){
      if(!v.cid){ v.cid=genCid(); v._dirty=1; changed=true; }
      if(v._dirty)rows.push(toRow(r.name,v));
    });});
    if(changed)saveDb(d);
    var q=delQ(), chain=Promise.resolve(), okAll=true;
    if(rows.length)chain=chain.then(function(){ return c.from('treatment_records').upsert(rows,{onConflict:'cid'}); }).then(function(res){
      if(res.error){ okAll=false; return; }
      var done={}; rows.forEach(function(r){done[r.cid]=1;});
      var d2=db(); d2.patients.forEach(function(r){ r.visits.forEach(function(v){ if(v._dirty&&done[v.cid])delete v._dirty; });});
      saveDb(d2);
    });
    if(q.length)chain=chain.then(function(){ return c.from('treatment_records').delete().in('cid',q); }).then(function(res){
      if(res&&res.error){ okAll=false; return; } saveDelQ([]);
    });
    return chain.then(function(){ return okAll; });
  }).catch(function(){ return false; });
};
window.trkPull=function(){
  var c=sbc(); if(!c||!navigator.onLine)return Promise.resolve(false);
  return c.auth.getSession().then(function(s){
    if(!s.data.session)return false;
    var PAGE=1000, FULL=window.PREVIEW_MODE?800:PAGE, all=[];   /* 單次最多回 1000 筆→翻頁抓完;預覽疊覆蓋清單會少幾筆,放寬判斷 */
    var next=function(off){
      return c.from('treatment_records').select('*').order('created_at',{ascending:true}).order('cid').range(off,off+PAGE-1).then(function(res){
        if(res.error||!res.data)return null;                    /* 任何一頁失敗→整次不算,不拿半套蓋掉本機 */
        all=all.concat(res.data);
        return res.data.length<FULL?all:next(off+PAGE);
      });
    };
    return next(0).then(function(rows){
      if(!rows)return false;
      var pendDel={}; delQ().forEach(function(cid){pendDel[cid]=1;});
      var map={}, d=db();
      rows.forEach(function(row){
        if(pendDel[row.cid])return;
        if(!map[row.patient_name])map[row.patient_name]={id:row.patient_id||row.id,name:row.patient_name,dx:'',visits:[]};
        map[row.patient_name].visits.push({cid:row.cid,date:row.date||'',time:row.time||'',
          painBefore:row.pain_before||'',painAfter:row.pain_after||'',swelling:row.swelling||'',
          tx1:row.tx1||'',tx2:row.tx2||'',home:row.home||'',nextVisit:row.next_visit||'',therapist:row.therapist||''});
      });
      d.patients.forEach(function(r){ r.visits.forEach(function(v){   /* 沒推上去的髒資料補回,以本機為準 */
        if(!v._dirty)return;
        if(!map[r.name])map[r.name]={id:r.id,name:r.name,dx:r.dx||'',visits:[]};
        var arr=map[r.name].visits, ix=-1;
        for(var i=0;i<arr.length;i++)if(arr[i].cid===v.cid){ix=i;break;}
        if(ix>=0)arr[ix]=v; else arr.push(v);
      });});
      var out={patients:Object.keys(map).map(function(k){
        map[k].visits.sort(function(a,b){ var x=(a.date||'')+' '+(a.time||''), y=(b.date||'')+' '+(b.time||''); return x<y?-1:(x>y?1:0); });
        return map[k];
      })};
      saveDb(out);
      return true;
    });
  }).catch(function(){ return false; });
};
var _syncAt=0;
function trkIdle(){ return !TRK.pop&&TRK.cvIdx==null&&!Object.keys(TRK.cv||{}).length; }
function trkShown(){ return !!document.getElementById('trkPanel'); }   /* 病人頁或治療紀錄小視窗開著 */
window.trkSync=function(){
  _syncAt=Date.now();
  var before=localStorage.getItem('ptrack_v1'+LSX);
  return trkPush().then(function(){ return trkPull(); }).then(function(ok){
    if(!ok)return ok;
    if(trkIdle()&&trkShown()&&localStorage.getItem('ptrack_v1'+LSX)!==before){ renderTrkPanel(); trkListKeep(); }   /* 內容有變才重畫 */
    return ok;
  });
};
/* 看得到紀錄時才整份對;平常只把「離線時沒推上去的」補推(沒有就不連線) */
function trkTick(){ return trkShown()?trkSync():trkPush(); }
function trkSyncSoon(){ if(Date.now()-_syncAt>10000)trkSync(); }
window.addEventListener('online',function(){ trkTick(); });
setTimeout(function(){
  var c=sbc();
  if(c&&c.auth&&c.auth.onAuthStateChange)c.auth.onAuthStateChange(function(ev){ if(ev==='SIGNED_IN')setTimeout(trkTick,0); });
  trkTick();
},800);
setInterval(function(){ if(trkIdle())trkTick(); },60000);
window.trkDel=function(i){ if(!confirm('刪除這筆紀錄?'))return; var d=db(); var r=d.patients.find(function(x){return x.name===TRK.sel;}); if(!r)return;
  var v=r.visits[i]; if(v&&v.cid){ var q=delQ(); q.push(v.cid); saveDelQ(q); }
  r.visits.splice(i,1); saveDb(d); trkPush(); if(TRK.cvIdx===i)trkNew(); else renderTrkPanel(); };
window.trkSave=function(){
  var d=db(); var r=d.patients.find(function(x){return x.name===TRK.sel;});
  if(!r){ r={id:Date.now(),name:TRK.sel,dx:'',visits:[]}; d.patients.push(r); }
  if(TRK.cvIdx!=null&&r.visits[TRK.cvIdx]){ Object.assign(r.visits[TRK.cvIdx],TRK.cv,{_dirty:1}); if(!r.visits[TRK.cvIdx].cid)r.visits[TRK.cvIdx].cid=genCid(); TRK.msg='已更新紀錄 ✓'; }
  else{ r.visits.push(Object.assign({date:today(),time:nowHM(),cid:genCid(),_dirty:1},TRK.cv)); TRK.cvIdx=r.visits.length-1; TRK.msg='已儲存 '+today()+' 的紀錄 ✓'; }
  saveDb(d); renderTrkPanel(); markSel();
  var savedIdx=TRK.cvIdx;
  trkPush().then(function(ok){ if(ok&&TRK.msg&&TRK.msg.indexOf('✓')>=0&&TRK.msg.indexOf('雲端')<0){ TRK.msg=TRK.msg+'（已同步雲端）'; renderTrkPanel(); } });
  return savedIdx;
};
/* 【拆檔調整】原本同一包裡直接互叫的內部小工具,改掛在 window.TRKX 讓另外兩個檔也叫得到;這兩個畫面函式住在 view-patients.js */
function trkListKeep(){ return TRKX.trkListKeep(); }
function markSel(){ return TRKX.markSel(); }
window.TRKX={rec:rec,esc:esc,fmtNv:fmtNv,trkIdle:trkIdle,trkSyncSoon:trkSyncSoon,trkShown:trkShown};
})();
window.trkRcptDel=async function(id){
  if(!confirm('刪除這筆收據紀錄?'))return;
  try{ const{error}=await sb.from('receipts').delete().eq('id',id); if(error)throw error; trkLoadReceipts(TRK.sel); }catch(e){ showToast('刪除失敗：'+((e&&e.message)||'請檢查網路')); }
};
