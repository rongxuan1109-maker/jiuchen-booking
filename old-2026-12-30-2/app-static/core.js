/* 功能層:登入、切診所、讀寫資料庫、同步、計算。從基準版 app.html 逐字搬過來,不要為了畫面改這支。 */
/* ============ 設定 ============ */
/* 兩家診所：各自獨立的資料庫與登入；每一筆資料都帶 _c 標記屬於哪一家，寫入時只寫回該家 */
const CLINICS={
  nc:{key:'nc',name:'九辰',full:'九辰物理治療所',url:'https://vmkdawpukwpsifqguljy.supabase.co',anon:'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZta2Rhd3B1a3dwc2lmcWd1bGp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4NjE2MDUsImV4cCI6MjA5NTQzNzYwNX0.hq8rbjKe3NOUhV1sbViBtuQLSzQuWCnK1_4QSrCy2xM',email:'admin@ninechen2020.com',color:'#c08a52',dark:'#a5703c',glow:'rgba(192,138,82,.12)',bg:'#f7f3ec',phone:'07-351-6097'},
  zs:{key:'zs',name:'佐升',full:'佐升物理治療所',url:'https://qnxuynjpifvjuigvxinf.supabase.co',anon:'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFueHV5bmpwaWZ2anVpZ3Z4aW5mIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYwMDk0ODQsImV4cCI6MjEwMTU4NTQ4NH0.TLfGHAl3xWfTPnk9KJXcbv1uVHPD1DlVUBpoomZm1_A',email:'admin@zuo-sheng.com',color:'#5689bc',dark:'#3f6f9f',glow:'rgba(86,137,188,.12)',bg:'#f1f5fa',phone:'07-731-3123'}
};
const CKEYS=Object.keys(CLINICS);
const DEFAULT_VIEW='nc';            // 九辰網址預設看九辰；佐升那份改成 'zs'
const SB={}; CKEYS.forEach(k=>{ SB[k]=supabase.createClient(CLINICS[k].url,CLINICS[k].anon,{auth:{persistSession:true,autoRefreshToken:true,storageKey:'sb-'+k+'-auth'},...(window.PV?{global:{fetch:PV.fetchFor(k)}}:{})}); });
let view=(()=>{ try{ const v=localStorage.getItem('clinicView'); return CLINICS[v]?v:DEFAULT_VIEW; }catch(e){ return DEFAULT_VIEW; } })();   // 只在九辰/佐升之間切換，不做合併（榮軒：會混到）
function activeClinics(){ return [view]; }      // 目前畫面用到的診所
function cl(c){ return CLINICS[c]||CLINICS[DEFAULT_VIEW]; }
function applyTheme(){
  document.documentElement.dataset.clinic=view;   // 樣式檔靠它分辨九辰／佐升的顏色
  try{ localStorage.setItem('clinicTheme',JSON.stringify({key:view})); }catch(e){}   // 記住是哪一家，下次開啟不會先閃錯顏色
  const seg=$('clinicSeg'); if(!seg) return;
  if(seg.children.length){ CKEYS.forEach((k,i)=>seg.children[i].classList.toggle('on',view===k)); return; }
  seg.innerHTML=CKEYS.map(k=>`<button class="${view===k?'on':''}" onclick="setView('${k}')">${cl(k).name}</button>`).join('');
}
function setView(v){ if(v===view||!CLINICS[v])return; view=v; try{localStorage.setItem('clinicView',v);}catch(e){} applyTheme(); bdMark(); switchTab(curTab); }

const SHIFT_SLOTS={am:['09:00','09:30','10:00','10:30','11:00'],pm:['15:00','15:30','16:00','16:30','17:00'],eve:['18:00','18:30','19:00','19:30','20:00']};
const ALL_SLOTS=[...SHIFT_SLOTS.am,...SHIFT_SLOTS.pm,...SHIFT_SLOTS.eve];
const WD=['日','一','二','三','四','五','六'];
const SERVICES=[{name:'複診一個部位'},{name:'複診兩個部位／親友一起'}];

/* ============ 小工具 ============ */
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function fmtDate(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function todayStr(){return fmtDate(new Date());}
function parseDate(s){const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d);}
function hm(t){return t?t.slice(0,5):'';}
function addMin(t,mins){const[h,m]=t.split(':').map(Number);const x=h*60+m+mins;return String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0');}
function isEvent(a){return typeof a.note==='string'&&a.note.startsWith('event:');}
function isMemo(a){return typeof a.note==='string'&&a.note.startsWith('memo:');}   // 記事：只記一筆、不擋預約（存成 cancelled，跟電腦版同一種）
let toastTimer;
function toast(msg,ms){const t=$('toast');t.textContent=msg;t.classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('on'),ms||2200);}
function authErr(e){ // 判斷是否 session 失效
  const m=(e&&(e.message||e.code||''))+''; return /JWT|token|permission|401|expired|not authenticated/i.test(m);
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// 臨時通行證(1小時)過期 → 先用長期換證卡自動續,不要直接踢出去。
// 回傳 'ok' 續上了 / 'dead' 換證卡真的失效(要重登) / 'net' 網路不穩(先別登出)
async function renewAll(){
  const rs=await Promise.all(CKEYS.map(async c=>{                              // 兩家同時續
    let r='net';
    for(let i=0;i<3;i++){
      try{
        const {data,error}=await SB[c].auth.refreshSession();
        if(!error&&data&&data.session){ r='ok'; break; }
        const st=error&&error.status, m=((error&&error.message)||'')+'';
        if(!data?.session&&!error){ r='dead'; break; }                       // 根本沒有登入資料
        if((st>=400&&st<500&&st!==429)||/refresh token|session.*missing|not found/i.test(m)){ r='dead'; break; }
      }catch(e){}
      await sleep(800*(i+1));                                               // 剛從背景醒來網路還沒好 → 等一下再試
    }
    return r;
  }));
  return rs.includes('dead')?'dead':rs.includes('net')?'net':'ok';
}
let _renewing=null;
async function guard(q){ // 包住查詢；通行證過期先自動續、再查一次，真的失效才導回登入
  let r=await q;
  for(let i=0;i<3&&r.error&&/issued at future/i.test(r.error.message||'');i++){ await sleep(2000); r=await q; } // 伺服器時鐘偏差:等一下再查,別登出
  if(!(r.error&&authErr(r.error))) return r;
  if(/issued at future/i.test(r.error.message||'')){ toast('伺服器忙碌，稍後再試'); throw r.error; }
  _renewing=_renewing||renewAll().finally(()=>{ setTimeout(()=>{_renewing=null;},3000); });
  const st=await _renewing;
  if(st==='ok'){ r=await q; if(!(r.error&&authErr(r.error))) return r; }    // 查詢物件可以重新送出
  if(st==='net'){ toast('網路不穩，稍後再試'); throw r.error; }
  toast('登入已失效，請重新登入'); await doLogout(); throw r.error;
}

/* ============ 資料 ============
   所有預約放在同一個「櫃子」：store[診所][日期]。
   畫面永遠只拿「現在這家＋現在這天」的格子來畫，所以晚到的舊回應頂多放進它自己的格子，不會畫錯日期或診所。
   seq＝號碼牌：資料是哪一號請求拿回來的；比較舊的號碼不能蓋掉比較新的。 */
let therapists=[], schedules={}, customSlots={}, curDate=new Date();   // therapists 每筆帶 _c；schedules[c][tid]
const thReady={}, thFlight={};
const tag=(rows,c)=>(rows||[]).map(r=>Object.assign(r,{_c:c}));
const byTime=(a,b)=>a.appointment_time.localeCompare(b.appointment_time)||a._c.localeCompare(b._c)||a.id-b.id;
const READ_TIMEOUT=15000, FRESH_MS=30000;     // 讀取最多等 15 秒；30 秒內看過的不重查（期間有變動由即時同步通知）
let SEQ=0;
const store={}, dirtyAll={}, dirtyDay={}, inflight={};
CKEYS.forEach(c=>{ store[c]={}; dirtyAll[c]=0; dirtyDay[c]={}; });

function hasStored(c){ try{ return !!localStorage.getItem('sb-'+c+'-auth'); }catch(e){ return true; } }
/* 統一的讀取入口：確認有通行證、失敗一定丟錯（不把「讀取失敗」當成「沒有預約」）、有逾時 */
async function rd(c,make){
  const run=(async()=>{
    const {data:s,error:e0}=await SB[c].auth.getSession();
    if(!s||!s.session){
      if(!hasStored(c)){ toast('登入已失效，請重新登入'); await sleep(1200); location.reload(); }
      throw e0||new Error('網路不穩');
    }
    let q=make(); if(q.retry) q=q.retry(false);           // 斷線就馬上回報，由下面 syncView 自己重試（程式庫內建的重試會悶住 7 秒沒消息）
    const r=await guard(q); if(r.error) throw r.error; return r;
  })();
  let t; const late=new Promise((_,rej)=>{ t=setTimeout(()=>rej(new Error('連線逾時')),READ_TIMEOUT); });
  try{ return await Promise.race([run,late]); } finally{ clearTimeout(t); run.catch(()=>{}); }
}
function loadTh(c){   // 一家的治療師＋班表，同時查
  if(thFlight[c]) return thFlight[c];
  const p=(async()=>{
    const [a,b]=await Promise.all([
      rd(c,()=>SB[c].from('therapists').select('*').order('sort_order',{ascending:true,nullsFirst:false}).order('id')),
      rd(c,()=>SB[c].from('therapist_schedules').select('therapist_id,shifts,custom_slots'))]);
    const mine=tag(a.data,c); therapists=[].concat(...CKEYS.map(k=>k===c?mine:thList(k)));
    const sh={}, cs={}; b.data.forEach(s=>{ sh[s.therapist_id]=s.shifts||{}; cs[s.therapist_id]=s.custom_slots||null; });
    schedules[c]=sh; customSlots[c]=cs; thReady[c]=true;
  })();
  thFlight[c]=p; const done=()=>{ delete thFlight[c]; }; p.then(done,done);
  return p;
}
function thList(c){ return therapists.filter(t=>t._c===c); }

function addDays(ds,n){ const d=parseDate(ds); d.setDate(d.getDate()+n); return fmtDate(d); }
function datesOf(s,e){ const out=[]; for(let d=s;d<=e;d=addDays(d,1)) out.push(d); return out; }
const dirtySeq=(c,d)=>Math.max(dirtyAll[c],dirtyDay[c][d]||0);
const isCurrent=(c,d,full)=>{ const e=store[c][d]; return !!e&&(!full||e.full)&&e.seq>dirtySeq(c,d); };   // 有資料、且之後沒收到變動通知
const isFresh=(c,d,full)=>isCurrent(c,d,full)&&Date.now()-store[c][d].at<FRESH_MS;
const keepRow=a=>a.status!=='cancelled'||(a.note||'').startsWith('memo:');      // 週/月/統計：不含取消單

function putDay(c,d,rows,seq,full){
  const e=store[c][d];
  if(e&&e.seq>seq){ if(e.local===e.seq) dirtyDay[c][d]=++SEQ; return; }         // 出發後本機又存過東西→這份作廢，標記要再核對
  if(e&&e.full&&!full){ const ids=new Set(rows.map(r=>r.id)); rows=rows.concat(e.rows.filter(r=>!keepRow(r)&&!ids.has(r.id))).sort(byTime); full=true; }
  store[c][d]={rows,seq,at:Date.now(),full,local:0};
}
async function fetchRange(c,s,e,full){
  // 週/月排除取消單；單次上限 1000 筆，超過的頁數一次同時抓完
  const PAGE=1000;
  const page=off=>rd(c,()=>{
    let q=SB[c].from('appointments').select('*',s===e?{}:{count:'exact'});
    if(!full) q=q.or('status.neq.cancelled,note.like.memo:*');
    q=s===e?q.eq('appointment_date',s):q.gte('appointment_date',s).lte('appointment_date',e);
    return q.order('appointment_date').order('appointment_time').order('id').range(off,off+PAGE-1);
  });
  const first=await page(0), offs=[]; for(let o=PAGE;o<(first.count||0);o+=PAGE) offs.push(o);
  const rest=await Promise.all(offs.map(page));
  return tag([].concat(first.data,...rest.map(r=>r.data)),c);
}
/* 抓一段日期放進櫃子；同一段正在抓就共用，不重複發 */
function pull(c,s,e,full,force){
  const key=[c,s,e,full?1:0].join('|'), ds=datesOf(s,e), cur=inflight[key];
  if(!force&&cur&&ds.every(d=>cur.seq>dirtySeq(c,d))) return cur.p;
  const seq=++SEQ;
  const p=fetchRange(c,s,e,full).then(rows=>{ const by={}; rows.forEach(r=>(by[r.appointment_date]=by[r.appointment_date]||[]).push(r)); ds.forEach(d=>putDay(c,d,(by[d]||[]).sort(byTime),seq,full)); });
  inflight[key]={seq,p}; const done=()=>{ if(inflight[key]&&inflight[key].seq===seq) delete inflight[key]; }; p.then(done,done);
  return p;
}
/* 從櫃子拿「目前診所」某段日期；缺任何一天就回 null（代表還不能畫） */
function rowsOf(s,e){
  const out=[]; for(const c of activeClinics()) for(const d of datesOf(s,e)){ const x=store[c][d]; if(!x) return null; out.push(...x.rows); }
  return out.sort((a,b)=>a.appointment_date.localeCompare(b.appointment_date)||byTime(a,b));
}
function dayRows(){ const ds=fmtDate(curDate); return rowsOf(ds,ds)||[]; }
function findRow(c,id){ for(const d in store[c]){ const r=store[c][d].rows.find(x=>x.id===id); if(r) return r; } return null; }
/* 把剛存好的列（或即時同步送來的列）直接補進櫃子，不必整天重抓 */
function applyRows(c,rows){
  const seq=++SEQ; const touch=d=>{ store[c][d].seq=store[c][d].local=seq; };
  rows.forEach(r=>{
    const old=findRow(c,r.id), m=Object.assign({},old,r,{_c:c}); if(!m.appointment_date) return;
    if(old){ const d=old.appointment_date; store[c][d].rows=store[c][d].rows.filter(x=>x.id!==r.id); touch(d); }
    const d=m.appointment_date;
    if(store[c][d]){ store[c][d].rows=store[c][d].rows.concat(m).sort(byTime); touch(d); } else dirtyDay[c][d]=seq;
  });
}
function markDirty(c,d){ if(d) dirtyDay[c][d]=++SEQ; else dirtyAll[c]=++SEQ; }

/* 寫入期間：先記下是自己寫的，稍後即時同步的「回聲」就不用再整頁重抓 */
const own={}; let writing=0, rtq=[];
function markOwn(c,ids){ const t=Date.now()+15000; ids.forEach(id=>{ own[c+':'+id]=t; }); }
async function writeTask(fn){ writing++; try{ return await fn(); } finally{ writing--; if(!writing){ const q=rtq; rtq=[]; q.forEach(x=>onRt(x[0],x[1])); } } }

function thName(id,c){const t=therapists.find(x=>x.id===id&&(!c||x._c===c));return t?t.name:(id==null?'不指定':'');}
/* 治療師代號：同電腦版 thCodeRaw／thCode */
function thCode(id,c){const t=therapists.find(x=>x.id===id&&(!c||x._c===c));return t?t.code||t.name.slice(-1):'未';}
function thColor(id,c){const t=therapists.find(x=>x.id===id&&(!c||x._c===c));return t&&t.color?t.color:'#F6BF26';}
function lumOf(hex){ if(!hex||hex[0]!=='#'||hex.length<7)return 0; return 0.299*parseInt(hex.slice(1,3),16)+0.587*parseInt(hex.slice(3,5),16)+0.114*parseInt(hex.slice(5,7),16); }

/* 把同一天+同病人+同治療師+時間相鄰的 confirmed 列合併成群組（60分=2列=1群） */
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
function groupAppts(rows){
  return _groupRows(rows.filter(a=>a.status==='confirmed'&&!isEvent(a)).slice()
    .sort((a,b)=>a.appointment_date.localeCompare(b.appointment_date)||a.appointment_time.localeCompare(b.appointment_time)));
}

/* ============ 登入 ============ */
async function sessionsOf(){ // 剛開App網路可能還沒好,續證失敗先等一下重試;兩家同時檢查
  const s={};
  await Promise.all(CKEYS.map(async c=>{
    s[c]=false;
    for(let i=0;i<3;i++){
      try{ const {data,error}=await SB[c].auth.getSession(); if(data&&data.session){ s[c]=true; break; } if(!error) break; }catch(e){}
      if(i<2) await sleep(700*(i+1));
    }
  }));
  return s;
}
async function tryEnter(){
  if(CKEYS.every(hasStored)){ enterApp(); return; }      // 登入過：直接進 App；通行證在讀資料時檢查，真的失效才回登入頁
  renderLoginRows(); $('login').style.display='flex'; $('app').style.display='none';
}
let _logging=false;
async function doLogin(){
  if(_logging) return; _logging=true; const btn=$('loginBtn'); btn.disabled=true;
  const err=$('loginErr'); err.textContent='登入中…';
  try{
    const el0=$('pwd_all'), pwd=el0?el0.value:'';
    const s=await sessionsOf(); const bad=[]; const need=CKEYS.filter(c=>!s[c]);
    if(need.length&&!pwd){ err.textContent='請輸入密碼'; return; }
    await Promise.all(need.map(async c=>{
      const {error}=await SB[c].auth.signInWithPassword({email:cl(c).email,password:pwd});
      if(error) bad.push(/fetch|network/i.test(error.message||'')?'網路不穩':cl(c).name+'登入失敗');
    }));
    if(bad.length){ err.textContent=(bad.length===CKEYS.length&&!bad.includes('網路不穩')?'密碼錯誤':bad.join('、'))+'，請再試一次'; const el=$('pwd_all'); if(el)el.value=''; renderLoginRows(); return; }
    err.textContent=''; await enterApp();
  }finally{ _logging=false; btn.disabled=false; }
}
async function doLogout(){ // 預覽只登出這台；正式照舊
  await Promise.all(CKEYS.map(async c=>{ try{ await (window.PREVIEW_MODE?SB[c].auth.signOut({scope:'local'}):SB[c].auth.signOut()); }catch(e){} })); location.reload(); }
async function enterApp(){
  $('login').style.display='none'; $('app').style.display='flex';
  applyTheme();
  curDate=new Date(); seenToday=todayStr(); switchTab('today');                 // 外框與骨架馬上出來；治療師、班表、今日預約同時查
  CKEYS.forEach(c=>{ if(!thReady[c]) loadTh(c).catch(()=>{}); });
  startRealtime(); boardStart();
  fixLeftover().then(paintBg);                            // 上次關掉 App 前沒取消成功的舊時段，補做
}

/* ============ 即時同步（Google式：別台裝置改了,這裡幾秒內自動更新） ============ */
let _rtTimer=null,_rtPending=false,_rtOn=false;
function sheetIsOpen(){ return !!$('sheetHost').querySelector('.sheet-bg:not(.closing)'); }
function rtRefresh(){ if(sheetIsOpen()){ _rtPending=true; return; } syncView(); }   // 表單開著先不打擾,關掉再刷
function onRt(c,p){
  if(writing){ rtq.push([c,p]); return; }                 // 自己正在存→等存完再看是不是回聲
  const row=p.new&&p.new.id!=null&&p.new.appointment_date&&p.new.appointment_time&&p.new.status?p.new:null;
  const id=row?row.id:(p.old&&p.old.id), old=id!=null?findRow(c,id):null;
  const mine=id!=null&&own[c+':'+id]>Date.now();
  if(p.eventType==='DELETE'){
    if(old){ const e=store[c][old.appointment_date]; e.rows=e.rows.filter(x=>x.id!==id); e.seq=e.local=++SEQ; markDirty(c,old.appointment_date); } else markDirty(c);
  }else if(row){
    applyRows(c,[window.PV?PV.row(c,'appointments',row):row]);
    if(!mine){ markDirty(c,row.appointment_date); if(old&&old.appointment_date!==row.appointment_date) markDirty(c,old.appointment_date); }
  }else markDirty(c);                                     // 通知沒帶內容→整家作廢，下次看到時重查
  if(!activeClinics().includes(c)) return;                // 另一家的變動：不動目前畫面
  paintBg();
  if(mine&&row) return;                                   // 自己寫入的回聲：不重抓
  clearTimeout(_rtTimer); _rtTimer=setTimeout(rtRefresh,600);   // 一批變動只核對一次
}
function startRealtime(){
  if(_rtOn)return; _rtOn=true;
  CKEYS.forEach(c=>{ try{
    let joined=false;
    SB[c].channel('appt-rt-'+c).on('postgres_changes',{event:'*',schema:'public',table:'appointments'},p=>onRt(c,p||{}))
    .on('postgres_changes',{event:'*',schema:'public',table:'therapist_schedules'},async()=>{
      try{ if(thFlight[c]) await thFlight[c]; }catch(e){}
      loadTh(c).catch(()=>{});                            // 班表/釋出時段變了→靜靜更新資料
    }).subscribe(st=>{ if(st!=='SUBSCRIBED')return; if(joined){ markDirty(c); if(activeClinics().includes(c)) rtRefresh(); } joined=true; });  // 斷線重連→補核對一次
  }catch(e){} });
  // App 從背景回到前景也核對一次(訂閱可能在休眠時斷線)：畫面留著，背後查，有不同才換
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden){ CKEYS.forEach(c=>markDirty(c)); rollDay(); paintBg(); rtRefresh(); fixLeftover().then(paintBg); } });
  window.addEventListener('online',()=>{ rtRefresh(); fixLeftover().then(paintBg); });
}

/* 隔天才切回來：原本停在「當時的今天」就跟到新的今天；特意翻去別天的不動。視窗開著先不動，關掉再換 */
let seenToday=todayStr();
function rollDay(){
  const t=todayStr(); if(t===seenToday||sheetIsOpen()) return;
  if(fmtDate(curDate)===seenToday) curDate=new Date();
  seenToday=t;
}

/* ============ 畫面更新：先畫手上有的，再背後核對 ============ */
let failKey='', _retryT=null, _retryN=0;
function setH(el,html){ if(!el||el._h===html) return false; el._h=html; el.innerHTML=html; return true; }   // 內容一樣就不碰畫面
function setT(id,t){ const el=$(id); if(el&&el.textContent!==t) el.textContent=t; }
function viewKey(){ return curTab+'|'+view+'|'+fmtDate(curDate); }
function weekOf(d){ const m=new Date(d.getFullYear(),d.getMonth(),d.getDate()-((d.getDay()+6)%7)); const s=fmtDate(m); return [s,addDays(s,6)]; }
function monthOf(d){ return [fmtDate(new Date(d.getFullYear(),d.getMonth(),1)),fmtDate(new Date(d.getFullYear(),d.getMonth()+1,0))]; }
function needRanges(){
  const ds=fmtDate(curDate), t=todayStr();
  if(curTab==='today') return [[ds,ds,true]];
  if(curTab==='week') return [weekOf(curDate)];
  if(curTab==='month') return [monthOf(curDate)];
  if(curTab==='more') return [[t,t,true],weekOf(new Date())];
  return [];
}
function staleJobs(){
  const jobs=[]; if(curTab==='patients') return jobs;
  activeClinics().forEach(c=>{
    if(!thReady[c]) jobs.push(loadTh(c));
    needRanges().forEach(([s,e,full])=>{ const bad=datesOf(s,e).filter(d=>!isFresh(c,d,full)); if(bad.length) jobs.push(pull(c,bad[0],bad[bad.length-1],!!full)); });
  });
  return jobs;
}
const thOk=()=>activeClinics().every(c=>thReady[c]);
function hasData(){ return curTab==='patients'||(thOk()&&needRanges().every(([s,e])=>rowsOf(s,e))); }
function paint(){
  if(sheetIsOpen()){ _rtPending=true; return; }
  if(curTab==='today')paintToday(); else if(curTab==='week')paintWeek(); else if(curTab==='month')paintMonth(); else if(curTab==='more')paintMore();
}
/* 背景更新用：一批只畫一次；手指還按著就等放開再換，避免按到一半東西被抽走 */
let _touching=false,_later=false,_bgT=0;
function paintBg(){ if(_bgT) return; _bgT=setTimeout(()=>{ _bgT=0; if(_touching){ _later=true; return; } paint(); },30); }
async function syncView(manual){
  const key=viewKey(); let ok=true;
  for(let n=0;n<4;n++){
    const jobs=staleJobs(); if(!jobs.length) break;
    ok=(await Promise.allSettled(jobs)).every(r=>r.status==='fulfilled');
    if(viewKey()!==key) return ok;                        // 已經看別頁了：那一頁自己會更新
    failKey=ok?'':key; paintBg();
    if(!ok) break;
  }
  clearTimeout(_retryT);
  if(ok){ _retryN=0; if(viewKey()===key) prefetchSoon(); }
  else if(_retryN<3){ _retryT=setTimeout(()=>{ if(viewKey()===key) syncView(); },[1500,4000,9000][_retryN++]); }
  else if(!manual&&hasData()) toast('網路不穩，畫面可能不是最新的');
  return ok;
}
function retryNow(){ failKey=''; _retryN=0; paint(); syncView(); }
/* 停下來 0.25 秒後，先把隔壁幾頁備好 */
let _pfT=null;
function prefetchSoon(){
  clearTimeout(_pfT); _pfT=setTimeout(()=>{
    if(document.hidden) return; const ds=fmtDate(curDate);
    const want=(c,s,e,full)=>{ if(datesOf(s,e).some(d=>!isCurrent(c,d,full))) pull(c,s,e,full).catch(()=>{}); };
    activeClinics().forEach(c=>{
      if(curTab==='today'){ want(c,addDays(ds,1),addDays(ds,1),true); want(c,addDays(ds,-1),addDays(ds,-1),true); const w=weekOf(curDate); want(c,w[0],w[1],false); }
      if(curTab==='week'){ const w=weekOf(curDate); [7,-7].forEach(n=>want(c,addDays(w[0],n),addDays(w[1],n),false)); }
    });
    if(curTab==='today') CKEYS.filter(c=>!activeClinics().includes(c)).forEach(c=>want(c,ds,ds,true));
  },250);
}
async function doRefresh(){
  const b=$('refreshBtn'); if(b.classList.contains('busy')) return; b.classList.add('busy');
  try{
    let ok; const fixed=await fixLeftover();
    if(curTab==='patients') ok=await searchPatients($('pSearch')?$('pSearch').value.trim():'');
    else{ rollDay(); CKEYS.forEach(c=>markDirty(c)); _retryN=0; ok=await syncView(true); }
    toast((ok===false?'網路不穩，稍後再試':'已重新整理')+(fixed?'，上次沒取消成功的舊時段已補取消':''),fixed?5000:0);
  }finally{ b.classList.remove('busy'); }
}

/* ============ Tab 切換 ============ */
let curTab='today';
function switchTab(tab){
  curTab=tab;
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('on',t.dataset.tab===tab));
  document.querySelectorAll('.page').forEach(p=>p.classList.toggle('on',p.id==='page-'+tab));
  $('fab').style.display=(tab==='today')?'flex':'none';
  document.querySelector('main').scrollTop=0;
  if(tab==='patients'){ renderPatients(); return; }
  paint(); syncView();
}

/* ============ 今日 ============ */
let _calKey='';
function renderToday(){ paint(); syncView(); }
/* 翻書式換日/換週/換月：日期與新內容立刻換上並滑入，舊內容用一張影子滑出；完全不等網路，連按會累計 */
let _ghost=null;
function slide(listId,dir,change){
  const old=$(listId); if(_ghost){ _ghost.remove(); _ghost=null; }
  let gh=null;
  if(old&&old.animate){ gh=old.cloneNode(true); gh.removeAttribute('id'); gh.setAttribute('aria-hidden','true'); gh.classList.add('slide-shadow');
    gh.style.top=old.offsetTop+'px'; gh.style.left=old.offsetLeft+'px'; gh.style.width=old.offsetWidth+'px'; gh.style.margin='0'; }
  change();
  const el=$(listId); if(!gh||!el) return;
  gh.style.maxHeight=el.offsetHeight+'px'; el.parentNode.appendChild(gh); _ghost=gh;
  gh.animate([{transform:'none',opacity:1},{transform:`translateX(${-dir*40}%)`,opacity:0}],{duration:160,easing:'ease-in',fill:'forwards'}).onfinish=()=>{ gh.remove(); if(_ghost===gh)_ghost=null; };
  el.getAnimations&&el.getAnimations().forEach(a=>a.cancel());
  el.animate([{transform:`translateX(${dir*40}%)`,opacity:0},{transform:'none',opacity:1}],{duration:220,easing:'ease-out'});
}
function shiftDay(n){ slide('todayList',n,()=>{ curDate=new Date(curDate.getFullYear(),curDate.getMonth(),curDate.getDate()+n); renderToday(); }); }

// 日檢視左右滑動換日(左滑=明天,右滑=昨天);滑動要夠水平才觸發,不干擾上下捲動
(function(){
  let sw=null;
  const pg=document.getElementById('page-today');
  if(!pg) return;
  pg.addEventListener('touchstart',e=>{ if(e.target.closest('#jumpCalBox'))return; const t=e.touches[0]; sw={x:t.clientX,y:t.clientY}; },{passive:true});
  pg.addEventListener('touchend',e=>{
    if(!sw) return;
    const t=e.changedTouches[0];
    const dx=t.clientX-sw.x, dy=t.clientY-sw.y; sw=null;
    if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(dy)*1.6){ if(dx<0) shiftDay(1); else shiftDay(-1); }
  },{passive:true});
})();


function tMin(t){const[h,m]=t.split(':').map(Number);return h*60+m;}
function minT(x){return String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0');}

/* ============ 週檢視 ============ */
function renderWeek(){ paint(); syncView(); }
function shiftWeek(n){ slide('weekList',n,()=>{ curDate=new Date(curDate.getFullYear(),curDate.getMonth(),curDate.getDate()+n*7); renderWeek(); }); }
// 週檢視左右滑動換週
(function(){
  let sw=null;
  const pg=document.getElementById('page-week');
  if(!pg) return;
  pg.addEventListener('touchstart',e=>{ const t=e.touches[0]; sw={x:t.clientX,y:t.clientY}; },{passive:true});
  pg.addEventListener('touchend',e=>{
    if(!sw) return;
    const t=e.changedTouches[0];
    const dx=t.clientX-sw.x, dy=t.clientY-sw.y; sw=null;
    if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(dy)*1.6){ shiftWeek(dx<0?1:-1); }
  },{passive:true});
})();

/* ============ 月檢視 ============ */
function renderMonth(){ paint(); syncView(); }
function shiftMonth(n){ slide('moGrid',n,()=>{ curDate=new Date(curDate.getFullYear(), curDate.getMonth()+n, 1); renderMonth(); }); }
// 月檢視左右滑動換月
(function(){
  let sw=null;
  const pg=document.getElementById('page-month');
  if(!pg) return;
  pg.addEventListener('touchstart',e=>{ const t=e.touches[0]; sw={x:t.clientX,y:t.clientY}; },{passive:true});
  pg.addEventListener('touchend',e=>{
    if(!sw) return;
    const t=e.changedTouches[0];
    const dx=t.clientX-sw.x, dy=t.clientY-sw.y; sw=null;
    if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(dy)*1.6){ shiftMonth(dx<0?1:-1); }
  },{passive:true});
})();
function jumpDay(ds){ curDate=parseDate(ds); switchTab('today'); }

/* ============ 病人 ============ */
let patientTimer, _psSeq=0;


/* ============ 網路釋出時段編輯器 ============ */
let se={c:null, tid:null, wd:null, sel:null};
function seEff(c,tid,wd){
  const cs=(customSlots[c]||{})[tid];
  if(cs && cs[wd]) return [...cs[wd]];
  const blocks=(schedules[c]&&schedules[c][tid]&&schedules[c][tid][wd])||[];
  const out=[]; blocks.forEach(b=>(SHIFT_SLOTS[b]||[]).forEach(t=>out.push(t)));
  return out;
}
function openSlotEditor(){
  const c=view;
  if(!thReady[c]){ toast('班表還在載入…'); loadTh(c).then(()=>{ if(!sheetIsOpen()&&curTab==='more') openSlotEditor(); },()=>toast('網路不穩，請再點一次')); return; }   // 沒載到班表就編輯會把其他天蓋掉
  se.c=c;
  se.tid=thList(se.c)[0]?thList(se.c)[0].id:null;
  const dow=new Date().getDay();
  se.wd=String(dow===0?1:dow);
  se.sel=null;
  renderSlotEditor();
}
function seGroup(gi){
  const arr=[SHIFT_SLOTS.am,SHIFT_SLOTS.pm,SHIFT_SLOTS.eve][gi];
  const allOn=arr.every(t=>se.sel.has(t));
  arr.forEach(t=>{if(allOn)se.sel.delete(t);else se.sel.add(t);});
  renderSlotEditor();
}
function seClear(){ se.sel=new Set(); renderSlotEditor(); }
function seSetTh(id){ se.tid=id; se.sel=null; renderSlotEditor(); }
function seSetWd(w){ se.wd=w; se.sel=null; renderSlotEditor(); }
function seToggle(t){ if(se.sel.has(t)) se.sel.delete(t); else se.sel.add(t); renderSlotEditor(); }
async function seSave(){
  if(se.saving) return; se.saving=true; renderSlotEditor();
  const c=se.c, tid=se.tid;
  const cur=(customSlots[c]||{})[tid]||{};
  const next={...cur}; next[se.wd]=[...se.sel].sort();
  let error; try{ ({error}=await SB[c].from('therapist_schedules').update({custom_slots:next}).eq('therapist_id',tid)); }catch(e){ error=e; }
  se.saving=false; const open=sheetOwner===se;
  if(error){ toast('儲存失敗：'+error.message); if(open)renderSlotEditor(); return; }
  customSlots[c]=customSlots[c]||{}; customSlots[c][tid]=next; toast('已儲存，前台立即生效'); if(open)renderSlotEditor();
}


/* ============ Sheet 基礎 ============ */
let sheetOwner=null;   // 目前開著的是哪一張（存檔回來時用來確認使用者還停在同一張）
function openSheet(html,kind,owner){
  const host=$('sheetHost'), bg=host.querySelector('.sheet-bg:not(.closing)'), body=html;
  sheetOwner=owner||{};
  if(bg){ // 已經開著→只換內容，不重跑滑入動畫；同一種表單保留捲動位置與游標
    const sh=bg.querySelector('.sheet'), same=!!kind&&bg.dataset.kind===kind, y=sh.scrollTop, act=document.activeElement, id=act&&sh.contains(act)?act.id:'';
    sh.innerHTML=body; bg.dataset.kind=kind||''; sh.scrollTop=same?y:0;
    if(same&&id&&$(id)) $(id).focus({preventScroll:true});
    return sheetOwner;
  }
  host.innerHTML=`<div class="sheet-bg" data-kind="${kind||''}" onclick="if(event.target===this)closeSheet()"><div class="sheet">${body}</div></div>`;
  const nb=host.querySelector('.sheet-bg');
  requestAnimationFrame(()=>requestAnimationFrame(()=>nb.classList.add('on')));
  return sheetOwner;
}
function closeSheet(){
  const bg=$('sheetHost').querySelector('.sheet-bg:not(.closing)'); if(!bg)return;
  if(document.activeElement&&bg.contains(document.activeElement)) document.activeElement.blur();
  const own=sheetOwner; bg.classList.remove('on'); bg.classList.add('closing'); sheetOwner=null; setTimeout(()=>bg.remove(),260);
  if(own&&own.closed) setTimeout(own.closed,0);            // 這張面板關上後要做的事(白板:確認已告知)
  if(seenToday!==todayStr()){ rollDay(); _rtPending=true; }
  if(_rtPending){ _rtPending=false; paintBg(); syncView(); }
}
/* 送出鈕：按下就鎖住並顯示進行中 */
function busyBtn(id,on,txt){ const b=$(id); if(b){ b.disabled=on; b.textContent=txt; } }

/* ============ 預約詳情 ============ */
/* 初診問卷檢視(App):同組找問卷,沒有退回同名病人最近一份 */
function findGroup(rows,c,id){ const rs=rows.filter(x=>x._c===c); const groups=groupAppts(rs); return groups.find(gr=>gr.some(x=>x.id===id))||rs.filter(x=>x.id===id); }
/* 找這筆預約該看的問卷：①掛在這組上、有內容的 ②同名同電話、有內容的 ③掛在這組上的（就算空白）④同名最近一份。
   ②排在③前面，是因為以前編輯初診會多存一份空白的，蓋住病人原本填的 */
const digits=x=>(x||'').replace(/\D/g,'');
const blankIntake=x=>!(x.birth_date||x.gender||x.discomfort_duration||x.previous_pt||x.surgery_history);
async function findIntake(c,ids,name,phone){
  const sb=SB[c], [r1,r2]=await Promise.all([
    sb.from('intake_forms').select('*').in('appointment_id',ids).order('id',{ascending:false}),
    sb.from('intake_forms').select('*, appointments!inner(patient_name,patient_phone,status)').eq('appointments.patient_name',name).order('id',{ascending:false}).limit(20)]);
  if(r1.error||r2.error) throw r1.error||r2.error;
  const own=r1.data, tel=digits(phone), same=r2.data.filter(x=>tel.length>=8&&digits(x.appointments.patient_phone)===tel);
  const row=own.find(x=>!blankIntake(x))||same.find(x=>!blankIntake(x))||own[0]||r2.data[0]||null;
  // own＝就掛在這組上；orphan＝同一人、但掛在已取消的舊單上（以前編輯留下的）。只有這兩種可以搬
  return {row, own:!!row&&own.some(x=>x.id===row.id), orphan:!!row&&same.some(x=>x.id===row.id&&x.appointments.status==='cancelled')};
}

/* 寫入後回頭看一眼：資料庫可能沒回錯誤、其實一筆都沒改到（例如權限擋下）。還找得到就丟錯，不可以說成功 */
async function mustBeGone(c,pick){
  let r; try{ r=await rd(c,()=>pick(SB[c].from('appointments').select('id')).limit(1)); }catch(e){ throw new Error('沒辦法確認有沒有成功，請重新整理看看'); }
  if(r.data.length) throw new Error('資料庫沒有改到，請重新整理再試');
}
/* 送出修改或刪除，並請資料庫把「真的改到的那幾筆」傳回來（只多一個要求回傳的標頭，網址和寫入內容都不變）。少於 n 筆就不算成功；沒有傳回名單才用上面那個再查一次 */
async function landed(c,q,pick,n=1){
  const {data,error}=await q.setHeader('Prefer','return=representation'); if(error) throw error;
  if(!Array.isArray(data)) return mustBeGone(c,pick);
  if(data.length<n) throw new Error('資料庫沒有改到，請重新整理再試');
}
/* 取消整組 */
let _cx=false;
async function cancelGroup(c,id){
  if(_cx) return;
  const g=findGroup(dayRows(),c,id); if(!g.length)return;
  const a=g[0], span=x=>hm(x[0].appointment_time)+'–'+addMin(hm(x[x.length-1].appointment_time),30);
  const others=groupAppts(dayRows().filter(x=>x._c===c&&x.appointment_date===a.appointment_date)).filter(x=>!x.some(r=>r.id===a.id)&&_sameGuest(x[0],a)).map(span);
  if(!confirm(_cancelAsk(g,a.patient_name,a.appointment_date,span(g),a.therapist_name||thName(a.therapist_id,c),others)))return;
  _cx=true; const me=sheetOwner; busyBtn('cxBtn',true,'取消中…');
  try{ await writeTask(async()=>{
    const ids=g.map(x=>x.id);
    await landed(c,SB[c].from('appointments').update({status:'cancelled'}).in('id',ids),q=>q.in('id',ids).neq('status','cancelled'),ids.length);
    markOwn(c,ids); applyRows(c,ids.map(i=>({id:i,status:'cancelled'})));
  }); }catch(e){ markDirty(c); toast('取消失敗：'+(e.message||e)); if(sheetOwner===me) busyBtn('cxBtn',false,'取消預約'); return; }
  finally{ _cx=false; }
  if(sheetOwner===me) closeSheet(); toast('已取消預約'); renderCur();
}
let _dx=false;
async function deleteEvent(c,eid){
  if(_dx) return; if(!eid){ toast('這個休診沒有編號，請用電腦版刪除'); return; }   // 沒編號會對到全部休診，擋下
  if(!confirm('確定刪除這個休診嗎？'))return; const sb=SB[c];
  _dx=true; const me=sheetOwner; busyBtn('delEvBtn',true,'刪除中…');
  try{ await writeTask(async()=>{
    const hit=[]; for(const d in store[c]) store[c][d].rows.forEach(r=>{ if((r.note||'').startsWith('event:'+eid)) hit.push(r.id); });
    const {error}=await sb.from('appointments').update({status:'cancelled'}).like('note','event:'+eid+'%').neq('status','cancelled'); if(error) throw error;
    // 休診本身已是 cancelled，用刪除標記：改 note 前綴為 del: 讓它不再被視為 event
    await landed(c,sb.from('appointments').update({note:'del:'+eid}).like('note','event:'+eid+'%'),q=>q.like('note','event:'+eid+'%'));
    markOwn(c,hit); applyRows(c,hit.map(i=>({id:i,status:'cancelled',note:'del:'+eid})));
  }); }catch(e){ markDirty(c); toast('刪除失敗：'+(e.message||e)); if(sheetOwner===me) busyBtn('delEvBtn',false,'刪除此休診'); return; }
  finally{ _dx=false; }
  if(sheetOwner===me) closeSheet(); toast('已刪除休診'); renderCur();
}
/* 記事：刪除＝整組真的刪掉（同電腦版 deleteEvent 的 memo 那一支） */
function dropMemo(c,eid){ const seq=++SEQ; for(const d in store[c]){ const e=store[c][d], left=e.rows.filter(r=>!(r.note||'').startsWith('memo:'+eid)); if(left.length!==e.rows.length){ e.rows=left; e.seq=e.local=seq; } } }
async function deleteMemo(c,eid){
  if(_dx||!eid) return;
  if(!confirm('確定刪除此記事？所有相關時段都會一併移除'))return;
  _dx=true; const me=sheetOwner; busyBtn('delEvBtn',true,'刪除中…');
  try{ await writeTask(async()=>{
    await landed(c,SB[c].from('appointments').delete().like('note','memo:'+eid+'%'),q=>q.like('note','memo:'+eid+'%'));
    dropMemo(c,eid);
  }); }catch(e){ markDirty(c); toast('刪除失敗：'+(e.message||e)); if(sheetOwner===me) busyBtn('delEvBtn',false,'刪除此記事'); return; }
  finally{ _dx=false; }
  if(sheetOwner===me) closeSheet(); toast('記事已刪除'); renderCur();
}
function renderCur(){ if(curTab!=='patients'){ paint(); syncView(); } }

/* ============ 新增 / 編輯 表單 ============ */
let form={}; // 暫存表單狀態
function openNew(dateStr,time,c){
  form={mode:'new',c:c||view,id:null,date:dateStr||fmtDate(curDate),time:time||'',end:time?minT(Math.min(22*60,tMin(time)+60)):'',therapist_id:'',type:'return',name:'',phone:'',note:'',birth:'',area:'',dur:'',prevpt:''};
  renderForm();
}
function openEdit(c,id){
  const g=findGroup(dayRows(),c,id); if(!g.length)return;
  const a=g[0]; const dur=g.length*30;
  const keepLine=(g.find(x=>x.line_user_id)||{}).line_user_id||null;   // 編輯前先留住LINE綁定,重建新列要帶回去
  form={mode:'edit',c:c,id:a.id,groupIds:g.map(x=>x.id),old:g.map(snapOf),line_user_id:keepLine,name0:a.patient_name||'',phone0:a.patient_phone||'',area0:a.symptoms||'',oldDate:a.appointment_date,date:a.appointment_date,time:hm(a.appointment_time),end:addMin(hm(a.appointment_time),dur),therapist_id:a.therapist_id==null?'':a.therapist_id,type:a.type||'return',name:a.patient_name||'',phone:a.patient_phone||'',note:a.note||'',birth:'',area:a.symptoms||'',dur:'',prevpt:''};
  renderForm();
}
/* 約下次(同電腦版)：另外新增一筆,不動原本那筆。帶入姓名、電話、治療師、同時段同時長、複診;日期留空、月曆直接打開,點了日期才存得了 */
function bookNext(c,id){
  const g=findGroup(dayRows(),c,id); if(!g.length)return;
  const a=g[0], t=hm(a.appointment_time);
  form={mode:'new',next:true,c:c,id:null,date:'',time:t,end:addMin(t,g.length*30),therapist_id:a.therapist_id==null?'':a.therapist_id,type:'return',name:a.patient_name||'',phone:a.patient_phone||'',note:'',birth:'',area:'',dur:'',prevpt:''};
  renderForm(); UI.dateToggle('fDate');
}
/* 約下次:點了日期 → 讀那天的預約,把時間方格打開,誰約了直接寫在格子裡 */
async function nextDay(v){
  const me=form; form.date=v; form.dayOk=false; if(!v){ updEndHint(); return; }
  UI.timeShow('fTm');
  try{ await pull(me.c,v,v,true); if(form===me&&me.date===v){ me.dayOk=true; updEndHint(); } }
  catch(e){ if(form===me&&me.date===v) toast('網路不穩，沒有讀到當天預約，請再點一次日期'); }
}
/* 那一天那一格,這位治療師有沒有人(含請假、全院休診)。沒指定治療師就不標 */
function nextBusy(t){
  const f=form, d=f.dayOk&&store[f.c]&&store[f.c][f.date]; if(!d||f.therapist_id==='') return '';
  const m=tMin(t), a=(d.rows||[]).find(a=>{ if(a.status!=='confirmed'||isMemo(a)) return false; const s=tMin(hm(a.appointment_time)); return s<m+30&&m<s+30&&(a.therapist_id===+f.therapist_id||(isEvent(a)&&a.therapist_id==null)); });
  return a?(a.patient_name||(isEvent(a)?'休診':'已約')):'';
}
const nextHead=()=>!form.date?'先選日期，就看得到當天誰約了':form.therapist_id===''?'選了治療師，才看得到誰約了':!form.dayOk?'正在讀當天的預約…':`${thName(+form.therapist_id,form.c)} ${form.date.slice(5).replace('-','/')} 當天，有名字的是已經約了`;
/* 類型選擇：預約(複診/初診)與標記(記事/休診)分兩個區塊 */
let sheetMode='';
function switchToAppt(t){
  if(sheetMode!=='appt') openNew((evf&&evf.date)||fmtDate(curDate),'',evf&&evf.c);
  form.type=t;
  if(form.time&&!form.end) form.end=addMin(form.time, t==='new'?30:60);
  renderForm();
}
/* 行內事件不能直接寫 form.x（瀏覽器會把 form 解析成 element.form=null），統一走這個安全入口 */
function setF(k,v){ form[k]=v; if(k==='end'||k==='time'||(form.next&&k==='therapist_id'))updEndHint(); }
function onStartChange(v){
  const prevDur=(form.time&&form.end)?(tMin(form.end)-tMin(form.time)):(form.type==='new'?30:60);
  form.time=v;
  form.end=v?minT(Math.min(22*60, tMin(v)+Math.max(30,prevDur))):'';
  updEndHint();
}
/* 靜音取消舊時段（清掉 LINE 綁定，病人不會收到取消通知）；沒成功再試兩次 */
async function cancelOld(c,ids){
  for(let i=0;i<3;i++){
    if(i) await sleep(700*i);
    const q=landed(c,SB[c].from('appointments').update({status:'cancelled',line_user_id:null}).in('id',ids),q=>q.in('id',ids).neq('status','cancelled'),ids.length);
    if(await q.then(()=>true,()=>false)){ markOwn(c,ids); applyRows(c,ids.map(id=>({id,status:'cancelled',line_user_id:null}))); return true; }
  }
  return false;
}
/* 還沒取消成功的舊時段：記在這支手機（一家一個鍵），App 關掉也不會忘；開 App、回前景、恢復連線、按 ↻ 時補做。
   一筆＝{v,c,oldIds,newIds,date,old,tries}；old＝每一格當時的樣子，補做前要跟資料庫完全對得上才取消，對不上就請人看。
   busy（存檔那邊正在取消，先不插手）、told（這次開 App 已提醒過）只在記憶體 */
const LEFT_KEY='leftoverCancel_', LEFT_V=2, LEFT_MAX=5, leftId=x=>x.c+':'+x.oldIds.join(',');
const snapOf=r=>({id:r.id,date:r.appointment_date,time:hm(r.appointment_time),name:r.patient_name||'',th:r.therapist_id==null?null:r.therapist_id,at:r.updated_at||null,gid:r.google_event_id||null});
/* 五項都一樣；資料庫有記「最後修改時間」「日曆編號」的話也要一樣（取消過又被恢復，五項會相同，只有這兩個看得出來） */
const sameSnap=(a,r)=>{ const b=snapOf(r); return ['id','date','time','name','th'].every(k=>a[k]===b[k])&&['at','gid'].every(k=>!a[k]||a[k]===b[k]); };
let leftover=[], _fixing=false, _badLeft=false;
const idList=v=>Array.isArray(v)&&v.length&&v.every(n=>Number.isSafeInteger(n)&&n>0);
function readLeft(c){                                      // 讀進來先檢查格式，不合的丟掉、記下要提示一次
  let raw=null, l=null; try{ raw=localStorage.getItem(LEFT_KEY+c); l=JSON.parse(raw||'[]'); }catch(e){}
  const ok=(Array.isArray(l)?l:[]).filter(x=>x&&idList(x.oldIds)&&idList(x.newIds)&&x.c===c&&/^\d{4}-\d\d-\d\d$/.test(x.date));
  if(raw&&(!Array.isArray(l)||ok.length!==l.length)){ _badLeft=true; saveLeft(c,ok); }
  return ok.map(x=>({...x,old:x.v===LEFT_V&&Array.isArray(x.old)&&x.old.every(Boolean)?x.old:null,tries:x.tries>0?+x.tries:0}));
}
function saveLeft(c,l){ try{ if(l.length) localStorage.setItem(LEFT_KEY+c,JSON.stringify(l)); else localStorage.removeItem(LEFT_KEY+c); }catch(e){} }
function writeLeft(x,on){
  const l=readLeft(x.c).filter(y=>leftId(y)!==leftId(x)); if(on){ const {busy,told,...keep}=x; l.push(keep); }
  saveLeft(x.c,l);
}
function addLeft(x){ leftover=leftover.filter(y=>leftId(y)!==leftId(x)); leftover.push(x); writeLeft(x,true); return x; }
function dropLeft(x){ leftover=leftover.filter(y=>leftId(y)!==leftId(x)); writeLeft(x,false); }
const leftAlert=t=>setTimeout(()=>alert(t||'新時段已建立，但舊時段沒取消成功，請重新整理確認'),50);   // 要動手處理的事，用一定要按掉的視窗
const dayText=d=>{ const x=parseDate(d); return (x.getMonth()+1)+'月'+x.getDate()+'日'; };
const leftWho=x=>x.old&&x.old[0]?`${x.old[0].name} 原本 ${dayText(x.old[0].date)} ${x.old[0].time}`:`有一筆改過時間的預約，原本 ${dayText(x.date)}`;
const rowText=(c,r)=>`${dayText(r.appointment_date)} ${hm(r.appointment_time)} ${r.patient_name||''}，${thName(r.therapist_id,c)||r.therapist_name||''}`;
/* 看一筆記錄現在能不能補：gone＝舊的已經沒了；ok＝完全對得上；ask＝對不上，請人看（now 是現在的樣子） */
function leftState(x,data){
  const get=i=>data.find(r=>r.id===i), on=r=>!!r&&r.status==='confirmed', olds=x.oldIds.map(get), live=olds.filter(on);
  if(!data.length) return {k:'ask',now:'讀不到這筆資料'};
  if(!live.length) return {k:'gone'};
  if(!x.newIds.every(i=>on(get(i)))) return {k:'ask',now:'舊時段還在，但新時段已經被取消'};
  const old=x.old||[], odd=olds.findIndex((r,i)=>!on(r)||!old[i]||!sameSnap(old[i],r));
  if(odd<0&&old.length===olds.length) return {k:'ok'};
  const r=on(olds[odd])?olds[odd]:live[0], b=snapOf(r), a=old.find(y=>y.id===r.id);
  const looks=a&&['date','time','name','th'].every(k=>a[k]===b[k]);                       // 看起來一樣，其實被動過（例如取消後又恢復）：要講出來，不然看不懂哪裡不同
  return {k:'ask',now:rowText(x.c,r)+(looks?'，後來有人動過':'')};
}
async function fixLeftover(){                              // 回傳這次補取消了幾筆
  if(_fixing) return 0;
  CKEYS.forEach(c=>readLeft(c).forEach(x=>{ if(!leftover.some(y=>leftId(y)===leftId(x))) leftover.push(x); }));
  if(_badLeft){ _badLeft=false; leftAlert('手機裡有一筆「舊時段還沒取消」的記錄壞掉，已經清掉，沒有自動處理。請看一下最近改過時間的預約，舊時段還在不在'); }
  const todo=leftover.filter(x=>!x.busy); if(!todo.length) return 0;
  _fixing=true; let ok=0, bad=0; const say=[];
  try{ for(const x of todo){
    const full=x.tries>=LEFT_MAX; if(full&&x.told) continue;
    if(!full){ x.tries++; writeLeft(x,true); }
    let data; try{ data=(await rd(x.c,()=>SB[x.c].from('appointments').select('*').in('id',x.oldIds.concat(x.newIds)))).data; }catch(e){ if(!full) bad++; continue; }
    const s=leftState(x,data);
    if(s.k==='ask') say.push(`${leftWho(x)} 的舊時段沒取消成功，但現在資料已不同（現在是：${s.now}），沒有自動處理，請到那一天確認`);
    else if(s.k==='ok'){
      if(full){ x.told=true; say.push(`${leftWho(x)} 的舊時段自動取消試了 ${LEFT_MAX} 次都沒成功，還會擋住病人預約，請到那一天手動取消`); continue; }
      if(await writeTask(()=>cancelOld(x.c,x.oldIds))) ok++; else{ bad++; continue; }
    }
    dropLeft(x); markDirty(x.c,x.date);
  } }finally{ _fixing=false; }
  if(ok) toast('上次沒取消成功的舊時段已補取消',5000);
  if(bad) leftAlert();
  if(say.length) leftAlert(say.join('\n\n'));
  return ok;
}
/* 初診問卷＋病歷：預約已成立，這裡失敗只回報是哪一份 */
const newIntake=(f,apptId)=>({appointment_id:apptId,birth_date:f.birth||null,discomfort_area:f.area,discomfort_duration:f.dur,previous_pt:f.prevpt,surgery_history:'',other_notes:f.note});
/* 編輯：原本的問卷改掛到新預約，只更新這次真的填了的欄位；絕不另建空白問卷 */
async function moveIntake(sb,f,apptId,it){
  const patch={}; if(f.birth)patch.birth_date=f.birth; if(f.area&&f.area!==f.area0)patch.discomfort_area=f.area; if(f.dur)patch.discomfort_duration=f.dur; if(f.prevpt)patch.previous_pt=f.prevpt;
  const typed=f.type==='new'&&Object.keys(patch).length>0; if(!typed) for(const k in patch) delete patch[k];
  if(it.error) return typed;                              // 沒查到原問卷在哪：不亂建；有填新內容才回報沒存到
  if(!(it.own||(it.orphan&&f.type==='new'))) return typed?!!(await sb.from('intake_forms').insert([newIntake(f,apptId)])).error:false;   // 本來就沒有問卷，這次有填才建
  patch.appointment_id=apptId;
  const {data,error}=await sb.from('intake_forms').update(patch).eq('id',it.row.id).select('id');
  return typed&&!!(error||!data||!data.length);           // 只是改掛失敗不吵人：原問卷還在，畫面會用姓名＋電話找到它
}
async function saveIntake(sb,f,apptId,name,phone,ex,it){
  const [q,p]=await Promise.all([
    f.mode==='edit'?moveIntake(sb,f,apptId,it):sb.from('intake_forms').insert([newIntake(f,apptId)]).then(r=>!!r.error),
    f.type!=='new'?{}:ex.error?ex:ex.data&&ex.data.length?{}:sb.from('patients').insert([{name,phone,body_parts:f.area?[f.area]:[],first_visit:f.date,note:f.note||null}])]);   // 查不到有沒有舊病歷時不硬建，避免重複
  return [q&&'問卷',p.error&&'病歷'].filter(Boolean);
}
async function saveForm(){
  if(form.saving) return;                                 // 連點只送一次
  // 儲存前直接從畫面欄位再同步一次（iOS 自動帶入/某些輸入法不觸發 oninput，會漏同步）
  [['fName','name'],['fPhone','phone'],['fBirth','birth'],['fArea','area'],['fDur','dur'],['fPrev','prevpt'],['fNote','note'],['fDate','date']].forEach(([id,k])=>{ const el=$(id); if(el&&el.value)form[k]=el.value; });
  const name=(form.name||'').trim(); const phone=(form.phone||'').trim();
  if(!name){ toast('請填姓名'); return; }
  if(form.type==='new'&&!phone){ toast('初診請填電話'); return; }
  if(!form.time){ toast('請選開始時間'); return; }
  if(!form.end||tMin(form.end)<=tMin(form.time)){ toast('請選結束時間'); return; }
  const me=form, f={...form}, c=f.c, sb=SB[c];   // f＝按下當下的內容，存檔途中不受影響
  me.saving=true; busyBtn('saveBtn',true,'儲存中…');
  const unlock=()=>{ me.saving=false; if(sheetOwner===me) busyBtn('saveBtn',false,f.mode==='edit'?'儲存變更':'確認新增'); };
  const thId=f.therapist_id===''?null:parseInt(f.therapist_id);
  const need=Math.round((tMin(f.end)-tMin(f.time))/30);
  const times=[]; for(let i=0;i<need;i++)times.push(addMin(f.time,i*30));
  const svc=f.type==='new'?'初診評估':(need===1?SERVICES[0].name:need===2?SERVICES[1].name:'複診 '+(need*30)+'分');
  try{
    const done=await writeTask(async()=>{
      // 防撞車:跟資料庫核對這組還在不在(可能剛被別台裝置改掉)；與撞號檢查同時查
      const check=async()=>{ if(f.mode!=='edit')return true; const {data,error}=await sb.from('appointments').select('id,status').in('id',f.groupIds); if(error)throw error; return data.filter(x=>x.status==='confirmed').length===f.groupIds.length; };
      const day=pull(c,f.date,f.date,true,true); if(thId==null) day.catch(()=>{});
      let [,same,ex,it]=await Promise.all([thId==null?null:day, check(), f.type==='new'?sb.from('patients').select('id').eq('phone',phone).limit(1):null,
        f.mode==='edit'?findIntake(c,f.groupIds,f.name0,f.phone0).catch(error=>({error})):null]);     // 原問卷用「改之前」的姓名電話找
      // 撞號提醒（同治療師時間區間重疊 confirmed，排除自己；自由時間可能非整半點，用區間判斷）
      if(same&&thId!=null){
        const selfIds=f.groupIds||[], ns=tMin(f.time), ne=ns+need*30;
        const clash=store[c][f.date].rows.some(a=>{
          if(a.status!=='confirmed'||a.therapist_id!==thId||selfIds.includes(a.id))return false;
          const s=tMin(hm(a.appointment_time));
          return s<ne&&ns<s+30;
        });
        if(clash){ if(!confirm('這位治療師該時段已有預約，仍要新增嗎？')) return 'stop'; same=await check(); }   // 停在提醒視窗的時間可能很久，再核對一次
      }
      if(!same) return 'moved';
      const rows=times.map((t,i)=>({therapist_id:thId,patient_name:name,patient_phone:phone,appointment_date:f.date,appointment_time:t+':00',type:f.type,service:i===0?svc:svc+'（續）',symptoms:f.area||'',note:f.note||'',status:'confirmed',line_user_id:f.line_user_id||null,therapist_name:thId==null?'不指定':thName(thId,c)}));
      const {data:ins,error}=await sb.from('appointments').insert(rows).select();
      if(error)throw error;
      const edit=f.mode==='edit', newIds=(ins||[]).map(x=>x.id);
      if(edit&&newIds.length!==rows.length) throw new Error('新時段沒有確認寫入，舊預約保留不動');
      markOwn(c,newIds); applyRows(c,ins||[]);
      // 新時段確定存好了，才取消舊的：中途斷線頂多暫時重複，不會兩邊都沒有。問卷/病歷不相依，同時送
      const left=edit?addLeft({v:LEFT_V,c,oldIds:f.groupIds,newIds,date:f.oldDate,old:f.old,tries:0,busy:true}):null;   // 先記下來再取消：取消到一半 App 被關掉也補得回來
      const [cut,lost]=await Promise.all([ edit?cancelOld(c,f.groupIds):true, (f.type==='new'||edit)&&ins&&ins[0]?saveIntake(sb,f,ins[0].id,name,phone,ex,it):[] ]);
      if(left){ left.busy=false; if(cut) dropLeft(left); }
      if(!cut){ markDirty(c,f.oldDate); markDirty(c,f.date); }
      return {cut,lost,ins};
    });
    if(done==='stop'){ unlock(); return; }
    if(done==='moved'){ toast('這筆預約剛被其他裝置修改過，請重新點開再操作'); markDirty(c); me.saving=false; if(sheetOwner===me) closeSheet(); renderCur(); return; }
    let hold=false;                                       // 確認卡出來了:表單先不關、繼續鎖著(saving 不放開),由 UI.noteOff / UI.noteGo 關
    if(done.lost.length) toast('預約已建立，但'+done.lost.join('、')+'沒存成功',6000); else if(done.cut) hold=toast(f.mode==='edit'?'已儲存變更':'已新增預約',0,{c,rows:done.ins,edit:f.mode==='edit',own:me})===true;
    me.saving=hold;
    if(sheetOwner===me&&!hold){ closeSheet(); curDate=parseDate(f.date); if(curTab==='today')renderToday(); else switchTab('today'); }
    else renderCur();                                     // 途中已關掉表單去看別頁：不硬拉回來
    if(!done.cut) leftAlert();
  }catch(e){ markDirty(c,f.date); toast('儲存失敗：'+(e.message||e)); unlock(); }
}

/* ============ 休診／記事 ============
   evf.kind：rest＝休診（擋預約）、act＝記事（不擋；以前叫活動，所以代號是 act）。記事另外有 note 備註，時間可以是空的（不指定） */
let evf={};
function openEventKind(kind){
  if(sheetMode==='event'){ if(evf.kind!==kind){ evf.kind=kind; evDefault(); } renderEventSheet(); return; }
  evf={kind,c:(form&&form.c)||view,date:(form&&form.date)||fmtDate(curDate),dateEnd:(form&&form.date)||fmtDate(curDate),therapist_id:'',timeStart:'09:00',timeEnd:'21:00',name:'',note:''};
  evDefault();
  renderEventSheet();
}
function openEventSheet(){
  evf={kind:'rest',c:view,date:fmtDate(curDate),dateEnd:fmtDate(curDate),therapist_id:'',timeStart:'09:00',timeEnd:'21:00',name:'',note:''};
  renderEventSheet();
}
async function onEvStartChange(v){
  evf.timeStart=v;
  if(evf.timeEnd&&tMin(evf.timeEnd)<=tMin(v)) evf.timeEnd=addMin(v,30);
}
async function saveEvent(){
  if(evf.saving) return;
  const el=$('evName'); if(el)evf.name=el.value;
  if(evf.kind==='act') return saveMemo();
  const name=(evf.name||'').trim()||'休診';
  const eid='ev'+Date.now().toString(36);
  const thId=evf.therapist_id===''?null:parseInt(evf.therapist_id);
  if(!evf.timeEnd||tMin(evf.timeEnd)<=tMin(evf.timeStart)){ toast('結束時間要晚於開始時間'); return; }
  const times=ALL_SLOTS.filter(t=>tMin(t)>=tMin(evf.timeStart)&&tMin(t)<tMin(evf.timeEnd));
  if(!times.length){ toast('這個時間範圍內沒有診所時段'); return; }
  let d=parseDate(evf.date); const end=parseDate(evf.dateEnd||evf.date);
  if(end<d){ toast('結束日期不能早於開始日期'); return; }
  if((end-d)/86400000>60){ toast('一次最多標 60 天'); return; }
  const rows=[];
  while(d<=end){
    const ds=fmtDate(d);
    times.forEach(t=>rows.push({therapist_id:thId,patient_name:name,patient_phone:'',appointment_date:ds,appointment_time:t+':00',type:'return',service:name,note:'event:'+eid,status:'confirmed',therapist_name:thId==null?'全部':thName(thId,evf.c)}));
    d.setDate(d.getDate()+1);
  }
  const me=evf, f={...evf}; me.saving=true; busyBtn('evSaveBtn',true,'儲存中…');
  try{ await writeTask(async()=>{
    const {data:ins,error}=await SB[f.c].from('appointments').insert(rows).select(); if(error) throw error;
    markOwn(f.c,(ins||[]).map(x=>x.id)); applyRows(f.c,ins||[]);
  }); }catch(e){ me.saving=false; toast('標記失敗：'+(e.message||e)); if(sheetOwner===me) busyBtn('evSaveBtn',false,'確認標記'); return; }
  me.saving=false; toast('已標記'+name);
  if(sheetOwner===me){ closeSheet(); curDate=parseDate(f.date); }
  renderCur();
}
/* 換類型時的預設時間：休診＝整天；記事＝先不指定（要指定再選） */
function evDefault(){ const memo=evf.kind==='act'; evf.timeStart=memo?'':'09:00'; evf.timeEnd=memo?'':'21:00'; }
/* 存記事：欄位、編號都照電腦版 submitNewEvent 的 memo 那一支（不擋預約、不上休診公告） */
async function saveMemo(){
  const name=(evf.name||'').trim(), note=(evf.note||'').trim();
  if(!name){ toast('請填寫名稱'); return; }
  if(evf.timeStart&&(!evf.timeEnd||tMin(evf.timeEnd)<=tMin(evf.timeStart))){ toast('結束時間要晚於開始時間'); return; }
  const times=evf.timeStart?[]:['12:00'];                  // 沒指定時間：跟電腦版一樣掛在中午 12:00
  if(evf.timeStart) for(let m=tMin(evf.timeStart);m<tMin(evf.timeEnd);m+=30) times.push(minT(m));
  const end=evf.dateEnd||evf.date; if(end<evf.date){ toast('結束日期不能早於開始日期'); return; }
  const dates=datesOf(evf.date,end); if(dates.length>31){ toast('一次最多選 31 天'); return; }
  const me=evf, f={...evf}, c=f.c, sb=SB[c], id=Math.random().toString(36).slice(2)+Date.now().toString(36), th=f.therapist_id===''?null:parseInt(f.therapist_id);
  const rows=dates.flatMap(d=>times.map(t=>({therapist_id:th,patient_name:name,patient_phone:'',appointment_date:d,appointment_time:t+':00',type:'new',service:note,symptoms:'',note:'memo:'+id,status:'cancelled',line_user_id:null,therapist_name:th==null?'全部':(thName(th,c)||null)})));
  me.saving=true; busyBtn('evSaveBtn',true,'儲存中…');
  try{ await writeTask(async()=>{
    const saved=[]; let error=null;
    for(let i=0;i<rows.length&&!error;i+=400){ const r=await sb.from('appointments').insert(rows.slice(i,i+400)).select(); error=r.error; if(r.data) saved.push(...r.data); }
    if(error){ if(saved.length) await sb.from('appointments').update({status:'cancelled',note:'del:'+id}).like('note','memo:'+id+'%'); throw error; }   // 只存了一部分：收掉，不留半套
    markOwn(c,saved.map(x=>x.id)); applyRows(c,saved);
  }); }catch(e){ me.saving=false; markDirty(c); toast('新增失敗：'+(e.message||e)); if(sheetOwner===me) busyBtn('evSaveBtn',false,'確認標記'); return; }
  me.saving=false; toast('記事已新增');
  if(sheetOwner===me){ closeSheet(); curDate=parseDate(f.date); }
  renderCur();
}


/* ============ 按下的立即回饋 ============
   iPhone 要掛觸控監聽，CSS 的 :active 才會穩定出現；另外自己加 .pressed，輕點一下也至少亮 0.1 秒 */
(function(){
  const TAP='.tab,.fab,.seg button,.btn,.ibtn,.chip,.li,.strip,.time-btn,.time-cell,.cal-d,.grp-btn,.evt,.tl-blk,.wday,.mcell,#dayCur';
  let el=null,x=0,y=0,t0=0,guardT=0;
  const off=()=>{ if(!el)return; const e=el; el=null; setTimeout(()=>e.classList.remove('pressed'),Math.max(0,100-(performance.now()-t0))); };
  const end=()=>{ off(); clearTimeout(guardT); guardT=setTimeout(()=>{ _touching=false; if(_later){ _later=false; paint(); } },80); };
  document.addEventListener('touchstart',e=>{
    _touching=true; clearTimeout(guardT); guardT=setTimeout(end,4000); off();
    const t=e.touches[0]; x=t.clientX; y=t.clientY; t0=performance.now();
    el=e.target.closest&&e.target.closest(TAP); if(el&&!el.disabled) el.classList.add('pressed'); else el=null;
  },{passive:true,capture:true});
  document.addEventListener('touchmove',e=>{ if(!el)return; const t=e.touches[0]; if(Math.abs(t.clientX-x)>10||Math.abs(t.clientY-y)>10) off(); },{passive:true,capture:true});
  document.addEventListener('touchend',end,{passive:true,capture:true});
  document.addEventListener('touchcancel',end,{passive:true,capture:true});
  document.body.addEventListener('touchstart',()=>{},{passive:true});
})();

