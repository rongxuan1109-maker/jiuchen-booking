/* ═══════════════════════════════════════════════════════════════════════
   共用元件(手機版):圖示、面板外框、表單列、標籤鈕、月曆、日期格、選時間、防連點、鍵盤不擋字、深色模式。
   畫面檔(view-*.js)只組合這裡的元件,不自己發明樣子;樣子全部寫在 style.css。
   跟電腦版後台的 static/ui.js 是同一套做法(UI.icon / UI.vars / UI.calendar…),手機多了面板與日期格。
   ═══════════════════════════════════════════════════════════════════════ */
const UI=(()=>{
  const $=id=>document.getElementById(id), root=document.documentElement;
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  /* ── 圖示:全系統都是同一種細線圖示,不用表情符號 ── */
  const ICON={
    prev:'<path d="M14.5 6l-6 6 6 6"/>', next:'<path d="M9.5 6l6 6-6 6"/>', down:'<path d="M6 9.5l6 6 6-6"/>',
    close:'<path d="M6 6l12 12M18 6L6 18"/>', plus:'<path d="M12 5v14M5 12h14"/>', back:'<path d="M19 12H5M11 6l-6 6 6 6"/>',
    refresh:'<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4"/>',
    calendar:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
    clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
    phone:'<path d="M6.5 3.5h3l1.5 4-2 1.5a12 12 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/>',
    check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    ban:'<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
    note:'<rect x="5" y="4.5" width="14" height="16" rx="2.5"/><path d="M9 3.5h6v3H9zM8.5 11h7M8.5 15h5"/>',
    edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    doc:'<path d="M7 3.5h7l4 4v13H7zM14 3.5v4h4M9.5 12h5M9.5 16h5"/>',
    search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    wifi:'<path d="M4 9.5a12 12 0 0 1 16 0M7 13a7.5 7.5 0 0 1 10 0M10 16.3a3 3 0 0 1 4 0M4 4l16 16"/>',
    nouser:'<circle cx="10" cy="8.2" r="3.6"/><path d="M3.2 20.2c.7-3.5 3.5-5.4 6.8-5.4 1.2 0 2.3.2 3.3.7M16 15l5 5M21 15l-5 5"/>',
    logout:'<path d="M14 4.5h4a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-4M10 8l-4 4 4 4M6 12h9"/>',
    moon:'<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
    today:'<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/><circle cx="12" cy="15.2" r="1.4"/>',
    week:'<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M8 3v4M16 3v4M3.5 10h17M9.2 10v10.5M14.8 10v10.5"/>',
    month:'<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M8 3v4M16 3v4M3.5 10h17M9.2 10v10.5M14.8 10v10.5M3.5 15.2h17"/>',
    people:'<circle cx="12" cy="8.2" r="3.6"/><path d="M5.2 20.2c.7-3.5 3.5-5.4 6.8-5.4s6.1 1.9 6.8 5.4"/>',
    more:'<path d="M4.5 7.2h15M4.5 12h15M4.5 16.8h15"/>'
  };
  const icon=(n,cls)=>`<svg class="ic${cls?' '+cls:''}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]||''}</svg>`;

  /* ── 位置、代表色這種「每一塊都不一樣」的數字:只能用變數帶進去(整個畫面層唯一寫 style 的地方)── */
  const vars=o=>{ const s=Object.keys(o).filter(k=>o[k]!=null&&o[k]!=='').map(k=>'--'+k+':'+esc(o[k])).join(';'); return s?` style="${s}"`:''; };

  /* ── 圖示方塊:每個圖示固定一組三色(左上、中間、右下);中間那色的深色就是線條顏色。沒列到的用 TILE_DEF。全系統的三色表只有這一份。
        字母對 style.css 的粉彩色票:o橘 y黃 g綠 c青 b藍 p紫 r粉 k咖啡米。跟電腦版 ui.js 的 TILE 同一份;
        手機的圖示名字不一樣的,用同一個意思的那一組:ban=rest、today/week/month=calendar、people/nouser=user、doc=clipboard、wifi=alert。
        大小:'s' 24 日期列、小標題 / 不給 32 / 'm' 40 清單每一列的開頭 / 'l' 56 空白狀態。按鈕裡不放方塊(用 UI.icon) ── */
  const TILE={check:'gcy',calendar:'obg',rest:'yrp',plus:'ygc',clipboard:'ocg',note:'ypr',list:'gbp',clock:'gbp',history:'bko',receipt:'oyg',
    edit:'pbk',user:'rog',users:'bpr',search:'kcy',alert:'yro',info:'kby',print:'cgy',download:'pcg',lock:'kob',phone:'gcy',body:'opr',settings:'bkg',
    ban:'yrp',today:'obg',week:'obg',month:'obg',people:'rog',nouser:'rog',doc:'ocg',wifi:'yro'}, TILE_DEF='kog';
  const tile=(name,size)=>{ const t=TILE[name]||TILE_DEF; return `<span class="tile ta-${t[0]} tb-${t[1]} td-${t[2]}${size?' '+size:''}" aria-hidden="true">${icon(name)}</span>`; };
  /* ── 色標籤(只是標示、不能點)。kind=語意,顏色在 style.css 的 .tag.t-* 那一行(同電腦版):
        'new' 初診 / 'return' 回診(複診)/ 'proxy' 代約 / 'event' 休診 / 'pain' / 'swell' / 'note' / 不給=中性。
        o.color 給了就是實心(底色由資料決定);o.off=淡掉;o.num=後面接一個粗體數字;o.size:'l'=大的(統計);o.id=給那個數字的 id(之後只換數字) ── */
  const TAGS={new:1,return:1,proxy:1,event:1,pain:1,swell:1,note:1};
  const tag=(text,kind,o={})=>`<span class="tag${TAGS[kind]?' t-'+kind:''}${o.color?' solid':''}${o.off?' off':''}${o.size?' '+o.size:''}"${o.color?vars({c:o.color}):''}>${esc(text)}${o.num!=null?`<b${o.id?` id="${o.id}"`:''}>${esc(o.num)}</b>`:''}</span>`;

  /* ── 小零件 ── */
  const clinicTag=c=>`<span class="tag solid" data-c="${c}">${esc(cl(c).name)}</span>`;                 // 這一筆是哪一家
  const empty=(ic,title,sub,cls)=>`<div class="empty${cls?' '+cls:''}">${tile(ic,'l')}<b>${title}</b>${sub?`<span>${sub}</span>`:''}</div>`;
  const loading=()=>'<div class="loading"><div class="spin"></div></div>';
  /* 表單的一列:標籤在上、格子在下。o.req=必填(紅星)、o.for=格子的 id */
  const row=(label,html,o={})=>`<div class="row"><label${o.for?` for="${o.for}"`:''}>${label}${o.req?'<i class="req">*</i>':''}</label>${html}</div>`;
  /* 只給人看的一列:標籤在左、內容在右。沒有內容畫「—」 */
  const info=(label,v)=>`<div class="row"><div class="lb">${label}</div><div class="v">${v==null||v===''?'—':esc(String(v))}</div></div>`;
  /* 標籤鈕。一顆:UI.chip({t:字, on:是否選中, js:按下去跑什麼, c:代表色(可省), hue:跟有代表色的排在一起、自己沒有顏色(不指定/全部), off:不能按})。
     全系統的標籤鈕都從這裡出來。有代表色的那一種:平常白底、前面有代表色圓點,選中才是很淡的代表色底;hue 的用主色當代表色、沒有圓點 */
  const chip=x=>{ const hue=!!(x.c||x.hue); return `<button type="button" class="chip${hue?' hue':''}${x.on?' on':''}" aria-pressed="${x.on?'true':'false'}"${x.off?' disabled':''} onclick="${x.js}"${hue?vars({c:x.c||'var(--brand)'}):''}>${x.c?'<i class="dot"></i>':''}${esc(x.t)}</button>`; };
  /* 一排標籤鈕(幾選一)。items=[{t,on,js,c} 或 {cap:中間的小分類字}];有一顆有代表色,整排都用有代表色的那一種 */
  const chips=(items,cls)=>{ const hue=items.some(x=>x.c); return `<div class="chips${cls?' '+cls:''}">${items.map(x=>x.cap?`<span class="chips-cap">${x.cap}</span>`:chip({...x,hue})).join('')}</div>`; };
  /* 同一排裡只亮被按的那一顆(不重畫整張面板時用) */
  const pick=el=>{ el.parentNode.querySelectorAll('.chip').forEach(b=>{ b.classList.toggle('on',b===el); b.setAttribute('aria-pressed',b===el?'true':'false'); }); const box=el.closest('.pick'); if(box) foldSync(box,false); };
  /* 收起來的幾選一(名單長、只選一個:治療師、對象;同電腦版的 UI.pickHtml):平常只有一顆鈕顯示現在選的(含代表色圓點),
     點了在那一列下面展開全部標籤鈕,選了就收起來。items 跟 chips 一樣,每顆的 js 要以 UI.pick(this) 開頭 */
  const fold=items=>{ const cur=items.find(x=>x.on)||items[0]||{t:''};
    return `<div class="pick"><button type="button" class="strip" aria-haspopup="true" aria-expanded="false" onclick="UI.foldTap(this)"><i class="dot"${cur.c?vars({c:cur.c}):' hidden'}></i><b class="grow">${esc(cur.t)}</b>${icon('down','s')}</button><div class="subform" hidden>${chips(items)}</div></div>`; };
  function foldSync(box,open){
    const btn=box.querySelector('.strip'), sub=box.querySelector('.subform'), on=sub.querySelector('.chip.on'), dot=btn.querySelector('.dot');
    if(on){ btn.querySelector('b').textContent=on.textContent; const d=on.querySelector('.dot'); dot.hidden=!d; if(d) dot.style.cssText=on.style.cssText; }
    sub.hidden=!open; btn.setAttribute('aria-expanded',open?'true':'false'); if(open) sub.scrollIntoView({block:'nearest'});
  }
  const foldTap=btn=>foldSync(btn.parentNode,btn.getAttribute('aria-expanded')!=='true');

  /* ── 底部面板的外框:標題左上、關閉右上;內容;按鈕固定在最下面。
        o={title, tags(標題旁的小籤), sub(標題下的說明), body, foot(按鈕們)} ── */
  const head=(title,tags,js)=>`<div class="sheet-h"><h2>${title}</h2>${tags||''}<button type="button" class="ibtn s" title="關閉" aria-label="關閉" onclick="${js}">${icon('close')}</button></div>`;   // 標題列:底部面板、確認卡共用
  const sheet=o=>`${head(o.title,o.tags,'closeSheet()')}
    <div class="sheet-b">${o.sub?`<div class="sheet-sub">${o.sub}</div>`:''}${o.body||''}</div>
    <div class="sheet-f">${o.foot||''}</div>`;
  /* 面板最下面那排按鈕。danger=最左的紅字鈕、close=「取消」或「關閉」、main=主按鈕(最右、最大) */
  const foot=o=>(o.danger||'')+(o.extra||'')+`<button type="button" class="btn${o.main?'':' wide'}" onclick="closeSheet()">${o.close||'關閉'}</button>`+(o.main||'');

  /* ── 月曆(全系統選日期只有這一個)。
        o={y, m(0–11), sel:'YYYY-MM-DD', min:'YYYY-MM-DD'(更早的不能選), pick(ds)→按那天要跑的程式字串, nav(n)→翻月要跑的程式字串,
           marks:{ds:{c:[代表色…], more:還有更多}}} ── */
  function calendar(o){
    const first=new Date(o.y,o.m,1).getDay(), dim=new Date(o.y,o.m+1,0).getDate(), t=todayStr();
    const nav=(n,name,ic)=>calNav(name,ic,o.nav(n));
    let h=`<div class="cal" data-y="${o.y}" data-m="${o.m}" data-nav="${o.nav('#')}"><div class="cal-h">${nav(-1,'上個月','prev')}<button type="button" class="btn s cal-t" data-rep title="選年月" onclick="UI.calBig(this,'m',${o.y})"><b>${o.y} 年 ${o.m+1} 月</b>${icon('down','s')}</button>${nav(1,'下個月','next')}</div><div class="cal-g">`+WD.map(w=>`<div class="cal-w">${w}</div>`).join('')+'<span></span>'.repeat(first);
    for(let d=1;d<=dim;d++){
      const ds=fmtDate(new Date(o.y,o.m,d)), mk=o.marks&&o.marks[ds];
      h+=`<button type="button" class="cal-d${ds===o.sel?' on':ds===t?' today':''}${(first+d-1)%7===0?' sun':''}"${o.min&&ds<o.min?' disabled':''} onclick="${o.pick(ds)}">${d}${mk?`<span class="cal-m">${mk.c.map(c=>`<i${vars({c})}></i>`).join('')}${mk.more?'<em>+</em>':''}</span>`:''}</button>`;
    }
    return h+'</div></div>';
  }

  /* 點月曆標題選年月(同電腦版):日期 →(點標題)→ 月份(‹ › 換年)→(再點標題)→ 年份(十二年一頁,‹ › 翻頁);點年回月份、點月回日期。
     只換這張月曆裡面的格子;最後點月份才照原本「翻幾個月」那條路(data-nav,# 換成差幾個月)重畫,所以選年月不會改到已經填好的值。
     v=月份頁的那一年,或年份頁的第一年 */
  const calNav=(name,ic,js)=>`<button type="button" class="ibtn box s" data-rep title="${name}" aria-label="${name}" onclick="${js}">${icon(ic)}</button>`;
  function calBig(el,mode,v){
    const c=el.closest('.cal'), y=+c.dataset.y, m=+c.dataset.m, isM=mode==='m', g=c.querySelector('.cal-g'), now=new Date(), ty=now.getFullYear(), step=isM?1:12;
    if(!g.classList.contains('big')) c.style.setProperty('--cal-gh',g.offsetHeight+'px');
    const go=n=>`UI.calBig(this,'${mode}',${v+n*step})`;
    const title=isM?`<button type="button" class="btn s cal-t" data-rep title="選年份" onclick="UI.calBig(this,'y',${v-4})"><b>${v} 年</b>${icon('down','s')}</button>`:`<span class="cal-t"><b>${v} – ${v+11}</b></span>`;
    const cell=i=>{ const n=isM?i:v+i, on=isM?v===y&&i===m:n===y, td=isM?v===ty&&i===now.getMonth():n===ty;
      return `<button type="button" class="cal-d${on?' on':td?' today':''}" data-rep onclick="${isM?c.dataset.nav.replace('#',(v-y)*12+i-m):`UI.calBig(this,'m',${n})`}">${isM?i+1+' 月':n}</button>`; };
    c.innerHTML=`<div class="cal-h">${calNav(isM?'上一年':'前十二年','prev',go(-1))}${title}${calNav(isM?'下一年':'後十二年','next',go(1))}</div><div class="cal-g big">${Array.from({length:12},(_,i)=>cell(i)).join('')}</div>`;
  }

  /* ── 日期格:一個可以打字的格子 + 月曆鈕。真正的值(YYYY-MM-DD)放在藏起來的那一格(id 就是原本的 fDate、fBirth)。
        o={value, name:欄位名字(提示用), required:不能空白, birth:生日(可打民國年), min, set(v):選好之後要做的事} ── */
  const DF={};
  const showDay=(v,o)=>!v?'':o.birth?v.replace(/-/g,''):`${v}（${WD[parseDate(v).getDay()]}）`;   // 生日格只顯示數字(手機是數字鍵盤,打不出 - 和 /),讀法寫在格子下面
  /* 生日格下面那行核對字:民國 79 年・西元 1990 年 3 月 16 日 */
  const sayDay=v=>{ if(!v) return ''; const d=parseDate(v), y=d.getFullYear(); return `${y>1911?'民國 '+(y-1911)+' 年・':''}西元 ${y} 年 ${d.getMonth()+1} 月 ${d.getDate()} 日`; };
  /* 看得懂:8 碼=西元(19900316);6、7 碼=民國(790316、0790316、1160319);有分隔的 2027-03-19、2027/3/19、民國 79/3/16(年不到 200 就是民國)。
     看不懂回 null;空白回 '' */
  function parseDay(s){
    s=String(s||'').replace(/[（(].*$/,'').replace('民國','').trim(); if(!s) return '';
    const m=s.match(/^(\d{1,4})\s*[-\/.年]\s*(\d{1,2})\s*[-\/.月]\s*(\d{1,2})\s*日?$/); let y,mo,d;
    if(m){ y=+m[1]; mo=+m[2]; d=+m[3]; } else if(/^\d{8}$/.test(s)){ y=+s.slice(0,4); mo=+s.slice(4,6); d=+s.slice(6); } else if(/^\d{6,7}$/.test(s)){ y=+s.slice(0,-4); mo=+s.slice(-4,-2); d=+s.slice(-2); } else return null;
    if(y<200) y+=1911;
    const dt=new Date(y,mo-1,d); if(y<1900||y>2100||dt.getFullYear()!==y||dt.getMonth()!==mo-1||dt.getDate()!==d) return null;
    return fmtDate(dt);
  }
  function date(id,o){
    DF[id]=o; const v=o.value||'';
    return `<div class="date-f" data-date="${id}"><input class="in" id="${id}-t" type="text" inputmode="${o.birth?'numeric':'none'}" autocomplete="off" enterkeyhint="done" value="${showDay(v,o)}" placeholder="${o.birth?'西元 19900316 或民國 790316':'點一下選日期'}"><button type="button" class="ibtn box" title="開月曆" aria-label="開月曆" onclick="UI.dateToggle('${id}')">${icon('calendar')}</button><input type="hidden" id="${id}" value="${v}">${o.birth?`<small class="hint" id="${id}-h">${sayDay(v)}</small>`:''}<div class="date-pop" hidden></div></div>`;
  }
  const popOf=id=>{ const t=$(id+'-t'); return t?t.parentNode.querySelector('.date-pop'):null; };
  function dateDraw(id){
    const o=DF[id], p=popOf(id); if(!p) return;
    p.innerHTML=calendar({y:o.ym[0],m:o.ym[1],sel:$(id).value,min:o.min,pick:ds=>`UI.datePick('${id}','${ds}')`,nav:n=>`UI.dateNav('${id}',${n})`});
  }
  function dateOpen(id){
    const o=DF[id], p=popOf(id); if(!o||!p) return;
    document.querySelectorAll('.date-pop').forEach(x=>{ if(x!==p) x.hidden=true; });
    const base=$(id).value||(o.birth?fmtDate(new Date(new Date().getFullYear()-40,0,1)):(o.min&&o.min>todayStr()?o.min:todayStr())), d=parseDate(base);
    o.ym=[d.getFullYear(),d.getMonth()]; dateDraw(id); p.hidden=false; p.scrollIntoView({block:'nearest'});
  }
  function dateToggle(id){ const p=popOf(id); if(p&&!p.hidden) p.hidden=true; else dateOpen(id); }
  function dateNav(id,n){ const o=DF[id], d=new Date(o.ym[0],o.ym[1]+n,1); o.ym=[d.getFullYear(),d.getMonth()]; dateDraw(id); }
  const BAD={fmt:'看不懂，請打西元 19900316 或民國 790316',future:'生日不能是未來的日子'};
  function dateSay(id,txt,bad){ const h=$(id+'-h'); if(h){ h.textContent=txt; h.classList.toggle('bad',!!bad); } }
  function dateSet(id,v){ const o=DF[id], t=$(id+'-t'); t.classList.remove('bad'); o.bad=''; t.value=showDay(v,o); dateSay(id,sayDay(v)); if($(id).value===v) return; $(id).value=v; o.value=v; o.set(v); }
  function datePick(id,ds){ const p=popOf(id); if(p) p.hidden=true; dateSet(id,ds); }
  /* 打字打完(離開格子)時檢查。看不懂、或必填卻空白:格子標紅,不把怪日期交給功能層 */
  function dateCommit(id){
    const o=DF[id], t=$(id+'-t'); if(!o||!t) return true;
    const v=parseDay(t.value), bad=v===null?'fmt':v===''&&o.required?'empty':o.birth&&v>todayStr()?'future':'';
    if(bad){ t.classList.add('bad'); o.bad=bad; dateSay(id,BAD[bad]||'',1); return false; }
    dateSet(id,v); return true;
  }
  /* 按儲存之前:面板裡每個日期都要是真的日期,否則說出是哪一格、不送出 */
  function datesOk(){
    const bg=$('sheetHost').querySelector('.sheet-bg:not(.closing)'); if(!bg) return true;
    for(const id of [...bg.querySelectorAll('.date-f')].map(b=>b.dataset.date)){
      if(dateCommit(id)) continue;
      const o=DF[id]; toast(o.bad==='empty'?'請選'+o.name:o.bad==='future'?BAD.future:o.name+'看不懂，請重新選一次'); $(id+'-t').scrollIntoView({block:'center'}); return false;
    }
    return true;
  }
  document.addEventListener('change',e=>{ const b=e.target.closest&&e.target.closest('.date-f'); if(b&&e.target.type==='text') dateCommit(b.dataset.date); });
  document.addEventListener('focusout',e=>{ const b=e.target.closest&&e.target.closest('.date-f'); if(b&&e.target.type==='text'&&e.target.isConnected) dateCommit(b.dataset.date); });
  document.addEventListener('input',e=>{ const b=e.target.closest&&e.target.closest('.date-f'), id=b&&b.dataset.date; if(!id||!DF[id]||!DF[id].birth||e.target.type!=='text') return;   // 生日:邊打邊在下面寫出讀成哪一天,讓人核對
    const v=parseDay(e.target.value); e.target.classList.remove('bad'); dateSay(id,v?(v>todayStr()?BAD.future:sayDay(v)):'',v&&v>todayStr()); });
  document.addEventListener('focusin',e=>{ const b=e.target.closest&&e.target.closest('.date-f'); document.querySelectorAll('.date-pop').forEach(p=>{ if(!b||!b.contains(p)) p.hidden=true; }); });   // 去填別格,月曆就收起來
  document.addEventListener('click',e=>{ const t=e.target; if(t.matches&&t.matches('.date-f>input[type=text]')){ const id=t.parentNode.dataset.date; if(DF[id]&&!DF[id].birth&&popOf(id).hidden) dateOpen(id); } });   // 預約日期:點格子就開月曆(不跳鍵盤)

  /* ── 選時間(全系統只有這一種;做法同電腦版):一列=時間鈕(幾點到幾點)+「其他時間」鈕,下面一排「幾分鐘」標籤鈕。
        面板平常收著。點時間鈕 → 在下面展開面板:早診/下午診/晚診的方格,點一格=開始時間;
        點「其他時間」→ 同一塊面板換成「開始」「結束」兩排(全部時間都有),取代方格,不會兩塊疊在一起。選完就收起來。
        o={owner:這張表單(換一張就收起來), get()→{start,end}, setStart(v), setEnd(v), slots:[[組名,[時間…]]…],
           chips:[30,60…]或不給, busy(t)→這一格已經有誰(空字串=空的;不給就不標), head()→方格最上面那行字, from/to:開始時間的範圍(分鐘), endMax:結束最晚(分鐘)}   o.open=''(收著)|'grid'(方格)|'raw'(其他時間) ── */
  const TM={};
  function time(id,o){ const old=TM[id]; o.open=old&&old.owner===o.owner?old.open:''; TM[id]=o; return `<div class="time" id="${id}">${timeInner(id)}</div>`; }
  function timeInner(id){
    const o=TM[id], v=o.get(), s=v.start||'', e=v.end||'', ok=!!s&&!!e&&tMin(e)>tMin(s), d=ok?tMin(e)-tMin(s):0;
    const cell=(k,t,on)=>`<button type="button" class="time-cell${on?' on':''}" onclick="UI.timeTap('${id}','${k}','${t}')">${t}</button>`;
    const slot=t=>{ const w=o.busy?o.busy(t):''; return w?cell('s',t,t===s).replace('time-cell','time-cell two taken').replace(`>${t}<`,`>${t}<small>${esc(w)}</small><`):o.busy?cell('s',t,t===s).replace('time-cell','time-cell two'):cell('s',t,t===s); };   // 已經有人的格子:淡底+名字,還是點得下去(存檔時會再問)
    const hit=ok&&o.busy?[...Array(Math.ceil(d/30)).keys()].map(i=>minT(tMin(s)+i*30)).find(t=>o.busy(t)):'';
    const range=(a,b,cur)=>{ const l=[]; for(let m=a;m<=b;m+=30) l.push(minT(m)); if(cur&&!l.includes(cur)){ l.push(cur); l.sort(); } return l; };
    let h=`<div class="time-line"><button type="button" class="time-btn${s&&e&&!ok?' bad':''}" aria-expanded="${!!o.open}" onclick="UI.timeOpen('${id}')"><b>${s?s+' – '+(e||'？'):'選時間'}</b>${icon('down','s')}</button><button type="button" class="btn" aria-pressed="${o.open==='raw'}" onclick="UI.timeMore('${id}')">其他時間</button></div>`;
    if(o.chips) h+=`<div class="chips even">${o.chips.map(n=>chip({t:n+'分',on:d===n,off:!s||tMin(s)+n>o.endMax,js:`UI.timeTap('${id}','d',${n})`})).join('')}</div>`;
    if(s&&e&&!ok) h+='<div class="hint bad">結束時間要晚於開始時間</div>';
    if(hit) h+=`<div class="hint bad">${hit} 已經有 ${esc(o.busy(hit))}</div>`;
    if(o.open==='grid') h+=`<div class="time-pop">${o.head&&o.head()?`<div class="hint">${esc(o.head())}</div>`:''}<div class="time-grid">${o.slots.map(([n,l])=>`<div class="time-grp">${n}</div><div class="time-cells">${l.map(slot).join('')}</div>`).join('')}${s&&!o.slots.some(g=>g[1].includes(s))?`<div class="time-grp">目前</div><div class="time-cells">${cell('s',s,true)}</div>`:''}</div></div>`;
    if(o.open==='raw') h+=`<div class="time-pop"><div class="time-raw"><div class="time-grp">開始</div><div class="time-cells">${range(o.from,o.to,s).map(t=>cell('s',t,t===s)).join('')}</div><div class="time-grp">結束</div><div class="time-cells">${range(s?tMin(s)+30:o.from+30,o.endMax,e).map(t=>cell('e',t,t===e)).join('')}</div></div></div>`;
    return h;
  }
  function timeDraw(id,show){
    const el=$(id); if(!el||!TM[id]) return; el.innerHTML=timeInner(id);
    if(!show) return; const pop=el.querySelector('.time-pop'), on=pop&&pop.querySelector('.time-cell.on');
    if(on&&TM[id].open==='raw') on.scrollIntoView({block:'center'}); else if(pop) pop.scrollIntoView({block:'nearest'});   // 剛展開:整塊捲進畫面;其他時間直接捲到現在選的那格
  }
  /* 點一格。方格上選開始:有「幾分鐘」的表單(結束會跟著走)選完就收;沒有的(休診/記事,還要選結束)留著。其他時間:選了結束才收 */
  function timeTap(id,k,v){
    const o=TM[id], cur=o.get();
    if(k==='s'){ o.setStart(v); if(o.open==='grid'&&o.chips) o.open=''; } else if(k==='e'){ o.setEnd(v); o.open=''; } else if(cur.start) o.setEnd(minT(tMin(cur.start)+v));
    timeDraw(id);
  }
  function timeOpen(id){ const o=TM[id]; o.open=o.open?'':'grid'; timeDraw(id,1); }
  function timeShow(id){ TM[id].open='grid'; timeDraw(id,1); }
  function timeMore(id){ const o=TM[id]; o.open=o.open==='raw'?'grid':'raw'; timeDraw(id,1); }

  /* ── 請假/休診/公休/記事標籤上的字(手機、電腦同一種寫法;純顯示,不碰資料)。把請假拆成 30 分一格,跟每一診的格子比:
     1. 三診的格子全部蓋到 → 「王佩琪 整天請假」(中午、收尾多蓋的不另外寫,整天已經包含)
     2. 蓋到的格子剛好等於某一診或某幾診的全部格子,沒有多也沒有少 → 寫診名「王佩琪 早診請假」「王佩琪 早診、晚診請假」
     3. 其他(多出一段、或某一診只蓋到一部分)→ 一律寫實際時間「王佩琪 09:00–14:00 請假」,不連續的幾段用「、」隔開
     o={who:'王佩琪'或'全院', name:'請假'(那一筆原本的名稱), spans:[[開始分鐘,結束分鐘]…](同一位同一天合併好的), shifts:[['早診',['09:00',…]],…]} ── */
  function leaveText(o){
    const cells=new Set(); o.spans.forEach(([a,b])=>{ for(let m=a;m<b;m+=30) cells.add(m); });
    const full=o.shifts.filter(([,l])=>l.length&&l.every(t=>cells.has(tMin(t))));
    const exact=full.length&&full.reduce((n,[,l])=>n+l.length,0)===cells.size;
    const when=full.length&&full.length===o.shifts.length?'整天':exact?full.map(x=>x[0]).join('、'):o.spans.map(([a,b])=>minT(a)+'–'+minT(b)).join('、')+' ';
    return (o.who?o.who+' ':'')+when+o.name;
  }

  /* ── 深色模式:記在這支手機(跟電腦版同一個名字 admin_theme)── */
  function dark(on){ const v=on==null?!root.classList.contains('dark'):!!on; root.classList.toggle('dark',v); try{ if(v) localStorage.setItem('admin_theme','dark'); else localStorage.removeItem('admin_theme'); }catch(e){} return v; }
  const isDark=()=>root.classList.contains('dark');
  /* 手機最上面那條(狀態列)的顏色跟著上方列的底色走 */
  const paintBar=()=>{ const m=document.querySelector('meta[name=theme-color]'), c=getComputedStyle(root).getPropertyValue('--pan').trim(); if(m&&c) m.setAttribute('content',c); };
  new MutationObserver(paintBar).observe(root,{attributes:true,attributeFilter:['class','data-clinic']});

  /* ── 防連點:手抖在同一個位置連點兩下,而第一下已經把那裡換成別的東西(開了面板、換了頁、換了按鈕),第二下就不算。
        不然第二下會按到剛換上來的另一顆鈕(例如「編輯」的位置換成「儲存變更」)。
        同一顆鈕還在原地的(登入、分頁、前後翻日)不擋,它們自己會處理;月曆翻月每次都重畫,標 data-rep 表示可以連按 ── */
  let last={t:-1e9,x:0,y:0,el:null};
  document.addEventListener('click',e=>{
    if(!e.isTrusted) return;
    const now=performance.now(), rep=e.target.closest&&e.target.closest('[data-rep]');
    if(!rep&&e.target!==last.el&&now-last.t<400&&Math.abs(e.clientX-last.x)<24&&Math.abs(e.clientY-last.y)<24){ last.t=now; e.preventDefault(); e.stopImmediatePropagation(); return; }
    last={t:now,x:e.clientX,y:e.clientY,el:e.target};
  },true);

  /* ── 鍵盤跳出來時:面板縮到看得到的範圍裡;「剛點進去」的那一格捲到中間,不被鍵盤和下面那排按鈕擋住。
        只在剛聚焦、鍵盤正在升起來(看得到的高度變了)時捲這一次;之後使用者自己捲、可視區跟著動,都不再搶回去 ── */
  const vv=window.visualViewport; let want=null;
  function fit(ev){
    root.style.setProperty('--vvh',(vv?vv.height:window.innerHeight)+'px'); root.style.setProperty('--vvt',(vv?vv.offsetTop:0)+'px');
    if(!want||!ev||ev.type!=='resize') return; const a=want.el;
    if(performance.now()-want.t>1500){ want=null; return; }
    setTimeout(()=>{ if(document.activeElement===a) a.scrollIntoView({block:'center'}); },60);
  }
  document.addEventListener('focusin',e=>{ const a=e.target; want=/^(INPUT|TEXTAREA)$/.test(a.tagName)&&a.inputMode!=='none'?{el:a,t:performance.now()}:null; });
  document.addEventListener('focusout',()=>{ want=null; });
  ['touchmove','wheel'].forEach(n=>document.addEventListener(n,()=>{ want=null; },{passive:true,capture:true}));   // 使用者自己開始捲了
  if(vv){ vv.addEventListener('resize',fit); vv.addEventListener('scroll',fit); } window.addEventListener('resize',fit); fit();

  /* ── 提示訊息:功能層遇到斷線會把瀏覽器的英文原文(TypeError: Failed to fetch)接在「儲存失敗：」後面,這裡換成白話。
        只換這幾種斷線的英文,其他訊息一個字不動 ── */
  const say0=window.toast, plain=m=>String(m).replace(/(?:TypeError:\s*)?(?:Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.?|Network request failed)/i,'網路不通，沒有送出去');
  /* 提示條(全系統同一個):一句話、自己消失。note(字,{ms:停幾毫秒}) */
  function note(msg,o){ say0(plain(msg),(o||{}).ms); }
  /* 確認卡(螢幕正中間,一次一張;同電腦版):標題+右上 ✕、成功圖示方塊+一句話、「關閉」+主按鈕「看這一天」;標題列、按鈕列就是底部面板那兩條。蓋住整個畫面、底下的表單鎖住(inert),所以存好的那一筆不會再送一次。
     表單留到這張卡關掉時才一起關(榮軒 2026-12-26:「顯示提醒的時候 表單先不要關掉 按跳轉再關掉跳轉」)。
     noteOff=關卡+關那張表單、留在原地(「關閉」、點卡片外、時間到、切家切頁都走這裡);noteGo=同樣關掉再跳過去 */
  let ask=null;
  function noteOff(){
    if(!ask) return; const a=ask; ask=null; clearTimeout(a.timer); a.el.remove(); $('sheetHost').inert=false;
    if(a.own&&sheetOwner===a.own) closeSheet();
  }
  function noteGo(){ const a=ask; noteOff(); if(a) a.fn(); }
  function askOut(){ if(ask&&Date.now()-ask.t>800) noteOff(); }   // 剛跳出來的瞬間不算:連點「確認新增」的下一下會落在卡片外面
  function askOpen(text,o){
    noteOff(); $('toast').classList.remove('on'); if(document.activeElement) document.activeElement.blur();
    const el=document.createElement('div'); el.className='ask-bg'; el.addEventListener('click',e=>{ if(e.target===el) askOut(); });
    el.innerHTML=`<div class="ask" role="alertdialog" aria-modal="true" aria-label="${o.title}">${head(o.title,'','UI.noteOff()')}<div class="sheet-b ask-t">${tile('check','m')}<p class="grow">${text.split(' ').map(w=>`<span>${esc(w)}</span>`).join(' ')}</p></div><div class="sheet-f"><button type="button" class="btn" onclick="UI.noteOff()">關閉</button><button type="button" class="btn primary" onclick="UI.noteGo()">看這一天</button></div></div>`;
    document.body.appendChild(el); $('sheetHost').inert=true;
    ask={el,own:o.own,fn:o.fn,t:Date.now(),timer:setTimeout(noteOff,8000)};
  }
  /* 切到另一家、換頁:卡片先收掉 */
  ['setView','switchTab'].forEach(n=>{ const f=window[n]; window[n]=function(){ noteOff(); return f.apply(this,arguments); }; });
  /* 存好後的確認。saved({c:哪一家, rows:資料庫存檔後回傳的那幾列, edit:是不是修改, own:送出的那張表單});出了確認卡回傳 true(表單先不關)。
     途中已關掉表單、又開了別張面板的,不擋那張,只用提示條講。字只用回傳的列來寫(姓名、日期、起迄、治療師),不看表單;rows 是空的就不出現。
     savedText 多給 at(現在畫面上是哪一家):跟存入的那一家不同時,姓名前面加診所短名「九辰|」;沒給 at 或同一家就不加(只有一家的電腦版不用給) */
  function savedText(o){
    const r=o.rows.slice().sort((a,b)=>a.appointment_time.localeCompare(b.appointment_time)), a=r[0], d=parseDate(a.appointment_date);
    return {id:a.id, date:a.appointment_date, text:`${o.edit?'已更新':'已約好'} ${o.at&&o.at!==o.c?cl(o.c).name+'|':''}${a.patient_name||''} ${d.getMonth()+1}/${d.getDate()}（${WD[d.getDay()]}）${hm(a.appointment_time)}–${minT(tMin(hm(r[r.length-1].appointment_time))+30)} ${a.therapist_id==null?'不指定':thName(a.therapist_id,o.c)||a.therapist_name||''}`.trim()};
  }
  function saved(o){
    const s=savedText({...o,at:view});
    if(sheetIsOpen()&&sheetOwner!==o.own){ note(s.text,{ms:8000}); return false; }
    const b=sheetOwner===o.own&&$('saveBtn'); if(b) b.textContent='已存好';
    askOpen(s.text,{title:o.edit?'預約已更新':'預約已新增',own:o.own,fn:()=>seeDay(o.c,s.date,s.id)}); return true;
  }
  /* 「看這一天」:切到那一家、跳到那天的今日頁,那一筆色塊閃兩下並捲進畫面。flash=正在閃的那筆(畫面重畫也還會閃) */
  let flash=null;
  function seeDay(c,ds,id){
    if(sheetIsOpen()) return;
    flash={c,id,until:Date.now()+4000};
    if(c!==view) setView(c);
    curDate=parseDate(ds); if(curTab==='today') renderToday(); else switchTab('today');
    let n=0; (function find(){ const b=document.querySelector(`.tl-blk[data-id="${id}"]`); if(b) b.scrollIntoView({block:'center'}); else if(n++<40) setTimeout(find,100); })();
  }
  const flashing=(c,id)=>!!flash&&flash.c===c&&flash.id===id&&Date.now()<flash.until;
  window.toast=(msg,ms,done)=>{ if(done&&done.rows&&done.rows.length) return saved(done); note(msg,{ms}); return false; };

  /* ── 寫在 app.html 裡的按鈕(上方列、分頁列、新增鈕):依 data-ic 補上圖示 ── */
  document.querySelectorAll('[data-ic]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.ic)));
  paintBar();

  return {icon,tile,tag,vars,clinicTag,empty,loading,row,info,chips,pick,fold,foldTap,sheet,foot,calendar,calBig,date,dateToggle,dateNav,datePick,datesOk,time,timeDraw,timeTap,timeOpen,timeShow,timeMore,leaveText,noteOff,noteGo,flashing,dark,isDark};
})();
