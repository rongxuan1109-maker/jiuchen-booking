/* 畫面:要填要存的面板——新增/編輯預約、標記休診/記事、排班。
   欄位都是「標籤在上、格子在下」的 UI.row;幾選一用標籤鈕(名單長的用收起來的 UI.fold);日期用 UI.date;時間用 UI.time(全系統只有這一種)。 */

/* 選時間面板裡的三組方格 */
const TIME_GROUPS=[['早診',SHIFT_SLOTS.am],['下午診',SHIFT_SLOTS.pm],['晚診',SHIFT_SLOTS.eve]];

/* 類型：預約(複診/初診)與標記(記事/休診)分兩組 */
function typeChips(cur){
  return UI.chips([{cap:'預約'},{t:'複診',on:cur==='return',js:"switchToAppt('return')"},{t:'初診',on:cur==='new',js:"switchToAppt('new')"},
    {cap:'標記'},{t:'記事',on:cur==='act',js:"openEventKind('act')"},{t:'休診',on:cur==='rest',js:"openEventKind('rest')"}],'tight');
}
/* 治療師(或「對象」):名單長、只選一個 → 收起來的幾選一(平常一顆鈕,點了展開標籤鈕)。first=第一顆的字(不指定/全院);js(id)=按下去要跑什麼 */
function whoChips(c,cur,first,js){
  return UI.fold([{t:first,on:cur==='',js:'UI.pick(this);'+js('')}].concat(thList(c).map(t=>({t:t.name,c:thColor(t.id,c),on:String(cur)===String(t.id),js:'UI.pick(this);'+js(t.id)}))));
}

/* ============ 新增 / 編輯預約 ============ */
const setNote=v=>setF('note',noteBack(form.note,v));   // 代約的備註:換回原格式(行內事件裡的 form 是別的東西,所以要走函式)
function renderForm(){
  sheetMode='appt';
  const isNew=form.type==='new';
  const text=(id,k,o={})=>`<input class="in" id="${id}"${o.type?` type="${o.type}"`:''} value="${esc(form[k])}" oninput="setF('${k}',this.value)"${o.ph?` placeholder="${o.ph}"`:''}>`;
  // 原本就是內部格式的(代約、電腦版點選的部位):格子裡放翻好的字,打字時換回原格式放進 form;沒動就原樣存回去。
  // 這種格子的 id 多一個 -t,功能層存檔前那次「照格子再抄一遍」才不會把翻好的字抄進去
  const nt=/^(proxy|memo):/.test(form.note||'')?'-t':'', at=(form.area0||'').startsWith(PARTS)?'-t':'', by=proxyOf(form.note,form.c);
  openSheet(UI.sheet({
    title:form.mode==='edit'?'編輯預約':form.next?'約下次':'新增預約', tags:UI.clinicTag(form.c),
    body:`<div class="rows">
      <div class="pair">${UI.row('姓名',text('fName','name'),{req:1,for:'fName'})}${UI.row('電話',text('fPhone','phone',{type:'tel'}),{req:isNew,for:'fPhone'})}</div>
      ${UI.row('類型',typeChips(form.type))}
      ${UI.row('治療師',whoChips(form.c,form.therapist_id,'不指定',id=>`setF('therapist_id','${id}')`))}
      ${UI.row('日期',UI.date('fDate',{value:form.date,name:'日期',required:1,min:form.next?todayStr():'',set:v=>form.next?nextDay(v):setF('date',v)}),{for:'fDate-t'})}
      ${UI.row('時間',UI.time('fTm',{owner:form,get:()=>({start:form.time,end:form.end}),setStart:v=>onStartChange(v),setEnd:v=>setF('end',v),slots:TIME_GROUPS,chips:[30,60,90,120],...(form.next?{busy:nextBusy,head:nextHead}:{}),from:6*60,to:21*60+30,endMax:22*60}))}
      ${isNew?UI.row('生日',UI.date('fBirth',{value:form.birth,name:'生日',birth:1,set:v=>setF('birth',v)}),{for:'fBirth-t'})
        +UI.row('不適部位',`<input class="in" id="fArea${at}" value="${esc(partsText(form.area))}" oninput="setF('area',${at?'partsBack(this.value)':'this.value'})" placeholder="如：下背、右肩">`,{for:'fArea'+at})
        +UI.row('不適多久',text('fDur','dur',{ph:'如：兩週、一個月'}),{for:'fDur'})
        +UI.row('之前做過復健？',text('fPrev','prevpt',{ph:'有／沒有'}),{for:'fPrev'}):''}
      ${UI.row('備註',`<textarea class="in" id="fNote${nt}" oninput="${nt?'setNote(this.value)':"setF('note',this.value)"}" placeholder="代約請寫：代約:治療師名">${esc(noteText(form.note))}</textarea>${by?`<small class="hint">代約：${esc(by)} 治療師</small>`:''}`,{for:'fNote'+nt})}
    </div>`,
    foot:UI.foot({close:'取消',main:`<button type="button" class="btn primary" id="saveBtn" ${form.saving?'disabled':''} onclick="if(UI.datesOk())saveForm()">${form.saving?'儲存中…':form.mode==='edit'?'儲存變更':'確認新增'}</button>`})
  }),'form',form);
}
/* 功能層在開始/結束時間變了的時候會叫這個:把時間那一塊重畫(顯示幾點到幾點、亮哪一格) */
function updEndHint(){ UI.timeDraw('fTm'); }

/* ============ 標記休診 / 記事 ============ */
function memoSpan(k,v){   // 記事的時間可以不指定。選了開始或結束:另一頭還空著就先補半小時,「不指定」那顆跟著熄掉
  const redraw=!evf.timeStart;
  if(k==='s'){ if(!evf.timeEnd) evf.timeEnd=addMin(v,30); onEvStartChange(v); } else{ evf.timeEnd=v; if(redraw) evf.timeStart=minT(tMin(v)-30); }
  if(redraw) queueMicrotask(renderEventSheet);
}
function renderEventSheet(){
  sheetMode='event';
  const memo=evf.kind==='act';
  const evTime=UI.time('evTm',{owner:evf,get:()=>({start:evf.timeStart,end:evf.timeEnd}),setStart:v=>memo?memoSpan('s',v):onEvStartChange(v),setEnd:v=>memo?memoSpan('e',v):evf.timeEnd=v,slots:TIME_GROUPS,...(memo?{from:6*60,to:21*60+30,endMax:22*60}:{from:9*60,to:20*60+30,endMax:21*60})});
  const multi=evf.dateEnd&&evf.dateEnd!==evf.date;
  openSheet(UI.sheet({
    title:memo?'標記記事':'標記休診', tags:UI.clinicTag(evf.c),
    sub:memo?'只記一筆給自己人看，不擋預約，也不會上休診公告':'把時段標成不可約，會顯示在班表與 LINE 休診公告',
    body:`<div class="rows">
      ${UI.row('名稱',`<input class="in" id="evName" value="${esc(evf.name||'')}" oninput="evf.name=this.value" placeholder="${memo?'如：員工會議、教育訓練':'如：國定假日、出國'}">`,{for:'evName',req:memo})}
      ${UI.row('類型',typeChips(evf.kind))}
      ${UI.row('對象',whoChips(evf.c,evf.therapist_id,memo?'全部':'全院',id=>`evf.therapist_id='${id}'`))}
      ${UI.row('開始日期',UI.date('evD1',{value:evf.date,name:'開始日期',required:1,set:v=>{ evf.date=v; if(!evf.dateEnd||evf.dateEnd<evf.date)evf.dateEnd=evf.date; renderEventSheet(); }}),{for:'evD1-t'})}
      ${UI.row('結束日期',UI.date('evD2',{value:evf.dateEnd,name:'結束日期',required:1,min:evf.date,set:v=>{ evf.dateEnd=v; renderEventSheet(); }})+(multi?`<small class="hint">${evf.date} ～ ${evf.dateEnd}，每天都會${memo?'記':'標記'}</small>`:''),{for:'evD2-t'})}
      ${UI.row('時間',memo?UI.chips([{t:'不指定',on:!evf.timeStart,js:"UI.pick(this);evDefault();UI.timeDraw('evTm')"}])+evTime:evTime+'<small class="hint">整天＝09:00 – 21:00（預設）</small>')}
      ${memo?UI.row('備註',`<textarea class="in" id="evNote" oninput="evf.note=this.value">${esc(evf.note||'')}</textarea>`,{for:'evNote'}):''}
    </div>`,
    foot:UI.foot({close:'取消',main:`<button type="button" class="btn primary" id="evSaveBtn" ${evf.saving?'disabled':''} onclick="if(UI.datesOk())saveEvent()">${evf.saving?'儲存中…':'確認標記'}</button>`})
  }),'form',evf);
}

/* ============ 排班（網路釋出時段） ============ */
function renderSlotEditor(){
  const wdNames={'1':'一','2':'二','3':'三','4':'四','5':'五','6':'六'};
  if(se.sel===null) se.sel=new Set(seEff(se.c,se.tid,se.wd));
  const slotRows=TIME_GROUPS.map(([label,arr],gi)=>{
    const allOn=arr.every(t=>se.sel.has(t));
    return `<div class="row"><button type="button" class="grp-btn" onclick="seGroup(${gi})"><b>${label}</b><small>${allOn?'整段開放中・點我關':'點我整段開放'}</small></button><div class="time-cells">${arr.map(t=>`<button type="button" class="time-cell${se.sel.has(t)?' on':''}" onclick="seToggle('${t}')">${t}</button>`).join('')}</div></div>`;}).join('');
  openSheet(UI.sheet({
    title:'排班（網路釋出時段）', tags:UI.clinicTag(se.c),
    sub:'亮起＝病人網路可約的「開始」時段，全暗＝這天不開放・只影響前台，後台代約不受限',
    body:`<div class="rows">
      ${UI.row('治療師',UI.chips(thList(se.c).map(t=>({t:t.name,c:thColor(t.id,se.c),on:t.id===se.tid,js:`seSetTh(${t.id})`}))))}
      ${UI.row('星期',UI.chips(Object.keys(wdNames).map(w=>({t:wdNames[w],on:w===se.wd,js:`seSetWd('${w}')`})),'c6'))}
      ${slotRows}
    </div>`,
    foot:UI.foot({extra:`<button type="button" class="btn danger" onclick="seClear()">清空這天</button>`,main:`<button type="button" class="btn primary" id="seSaveBtn" ${se.saving?'disabled':''} onclick="seSave()">${se.saving?'儲存中…':'儲存這一天'}</button>`})
  }),'slots',se);   // 已開著→只換內容,不重跑動畫
}
