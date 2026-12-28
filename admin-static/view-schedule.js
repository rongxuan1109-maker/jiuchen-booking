/* 九辰後台・排班 */

async function openShiftScheduler(){   // 排班按鈕入口:直接開細格編輯器
  if(!therapists.length){const{data}=await sb.from('therapists').select('*').order('sort_order',{ascending:true,nullsFirst:false}).order('id');if(data)therapists=data;}
  await loadSchedules();
  if(window._schedErr){ showToast('班表讀不到，請重新整理再試'); return; }   // 讀不到、或班表那張表讀回來 0 筆(例如登入過期;判斷在 core.js 的 loadSchedules)就不開:開了再存會把整週時段蓋掉。某一位沒排班是正常的,不擋
  if(_shiftTid===null)_shiftTid=therapists[0]?therapists[0].id:1;
  openSlotScheduler();
}
function openSlotScheduler(){
  _seTid=_shiftTid||(therapists[0]?therapists[0].id:1);
  const dow=new Date().getDay();_seWd=String(dow===0?1:dow);_seSel=null;
  renderSlotScheduler();
}
function renderSlotScheduler(){
  if(_seSel===null)_seSel=new Set(_seEff(_seTid,_seWd));
  const wdNames={'1':'一','2':'二','3':'三','4':'四','5':'五','6':'六'};
  const row=UI.row;
  const inner=`
      <div class="note">${UI.icon('info')}<div>亮起＝病人網路可約的「開始」時段，全暗＝這天不開放網路預約。只影響前台，後台代約不受限。記得一天一天按「儲存這一天」。</div></div>
      ${row('治療師',UI.chipsHtml({value:_seTid,items:therapists.map(t=>({v:t.id,label:t.name,color:thColor(t),onclick:`_seTid=${t.id};_seSel=null;renderSlotScheduler()`}))}))}
      ${row('星期',UI.chipsHtml({value:_seWd,items:Object.keys(wdNames).map(w=>({v:w,label:wdNames[w],onclick:`_seWd='${w}';_seSel=null;renderSlotScheduler()`}))}))}
      ${SLOT_GROUPS.map((g,gi)=>{
        const allOn=g.slots.every(t=>_seSel.has(t));
        return UI.row('',UI.timeCells(g.slots,{on:t=>_seSel.has(t),pressed:true,onclick:t=>`_seToggle('${t}')`}),
          {lbHtml:`<button type="button" class="lb grp-btn" onclick="_seGroup(${gi})"><b>${g.name}</b><small>${allOn?'整段開放中・點我關':'點我整段開放'}</small></button>`});}).join('')}`;
  const wrap=document.getElementById('seWrap');
  if(wrap){ wrap.innerHTML=inner; return; }   // 已開著→只換內容,不重開視窗
  UI.mount(UI.modalHtml({
    title:'排班（網路釋出時段）', body:`<div class="rows wide" id="seWrap">${inner}</div>`,
    primary:{label:'儲存這一天', onclick:'_seSave()'},
    cancel:{label:'關閉', onclick:'closeModal()'},
    danger:{label:'清空這天', onclick:'_seClear()'},
    close:'guardedCloseModal()'
  }));
}
function _seToggle(t){if(_seSel.has(t))_seSel.delete(t);else _seSel.add(t);renderSlotScheduler();}
function _seGroup(gi){
  const g=SLOT_GROUPS[gi];
  const allOn=g.slots.every(t=>_seSel.has(t));
  g.slots.forEach(t=>{if(allOn)_seSel.delete(t);else _seSel.add(t);});
  renderSlotScheduler();
}
function _seClear(){_seSel=new Set();renderSlotScheduler();}
