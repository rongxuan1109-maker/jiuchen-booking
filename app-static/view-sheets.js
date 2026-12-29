/* 畫面:只看不填的面板——預約詳情、初診問卷、休診/記事詳情、病人詳情。
   外框都用 UI.sheet(標題左上、關閉右上、按鈕固定在下面),資料列都用 UI.info。 */

/* ============ 資料欄裡的內部格式 → 給人看的字(翻法同電腦版 proxyOf / noteText / partsText) ============
   備註「proxy:代約者編號|文字」、「memo:文字」;部位「部位:左肩膀,右膝蓋｜其他:肋骨」。只管顯示;表單改完由 noteBack / partsBack 換回原格式再存 */
const proxyOf=(n,c)=>{ const m=/^proxy:(\d+)/.exec(n||''), t=m&&therapists.find(x=>x.id===+m[1]&&x._c===c); return t?t.name:''; };
const noteText=n=>{ n=n||''; if(n.startsWith('proxy:')){ const i=n.indexOf('|'); return i<0?'':n.slice(i+1); } return n.startsWith('memo:')?n.slice(5):n; };
const noteBack=(raw,text)=>{ const m=/^proxy:[^|]*/.exec(raw||''); return m?m[0]+(text?'|'+text:''):(raw||'').startsWith('memo:')?'memo:'+text:text; };
const PARTS='部位:', PARTS_ETC='｜其他:';
const partsText=s=>{ s=s||''; if(!s.startsWith(PARTS)) return s; const [l,etc]=s.slice(PARTS.length).split(PARTS_ETC); return l.split(',').concat(etc?'其他:'+etc:[]).filter(Boolean).join('・'); };
const partsBack=text=>{ const [l,...etc]=text.split(/[・、,，\s]*其他[:：]/), p=l.split(/[・、,，]/).map(x=>x.trim()).filter(Boolean).join(','), e=etc.join('其他:').trim(); return p||e?PARTS+p+(e?PARTS_ETC+e:''):''; };

/* ============ 預約詳情 ============ */
function openApptDetail(c,id){
  const g=findGroup(dayRows(),c,id);
  if(!g.length)return; const a=g[0]; const dur=g.length*30; const t=hm(a.appointment_time); const sb=SB[c];
  const me=openSheet(UI.sheet({
    title:`<span class="no" id="pNo"></span>${esc(a.patient_name||'（無名）')}`,
    tags:`${a.type==='new'?UI.tag('初診','new'):UI.tag('複診','return')}${UI.clinicTag(c)}`,
    sub:`${dur} 分鐘 · ${a.line_user_id?'LINE 已綁定':'LINE 未綁定'}<br>${UI.icon('phone','s')} <span id="pMeta">${esc(a.patient_phone||'—')}</span>`,
    body:`<div class="rows lined">${UI.info('日期',`${a.appointment_date}（${WD[parseDate(a.appointment_date).getDay()]}）`)}${UI.info('時間',`${t} – ${addMin(t,dur)}`)}${UI.info('治療師',thName(a.therapist_id,c))}${a.symptoms?UI.info('不適部位',partsText(a.symptoms)):''}${proxyOf(a.note,c)?UI.info('代約',proxyOf(a.note,c)+' 治療師'):''}${noteText(a.note)?UI.info('備註',noteText(a.note)):''}</div>
      ${a.type==='new'?`<button type="button" class="btn block" onclick="openIntakeSheet('${c}',${a.id})">${UI.icon('note')}初診問卷</button>`:''}`,
    foot:UI.foot({danger:`<button type="button" class="btn danger" id="cxBtn" onclick='cancelGroup("${c}",${a.id})'>取消預約</button>`,extra:`<button type="button" class="btn" onclick='openEdit("${c}",${a.id})'>編輯</button>`,main:`<button type="button" class="btn primary" onclick='bookNext("${c}",${a.id})'>約下次</button>`})
  }),'detail');
  // 病歷號:背景查,放名字前面。同名的檔號碼不一致(可能是兩個人)就不顯示
  if(a.patient_name) (async()=>{ try{ const {data}=await sb.from('patients').select('*').eq('name',a.patient_name).limit(20); const s=new Set((data||[]).map(p=>p.chart_no||'')), n=$('pNo'); if(n&&s.size===1&&sheetOwner===me) n.textContent=[...s][0]; }catch(e){} })();
  // 生日背景撈取：初診問卷優先，沒有才用病歷表（兩邊同時查）
  (async()=>{
    let bd=null;
    try{
      const [i,pp]=await Promise.all([
        sb.from('intake_forms').select('birth_date').in('appointment_id',g.map(x=>x.id)).limit(1),
        a.patient_phone?sb.from('patients').select('birthday').eq('phone',a.patient_phone).limit(1):{data:null}]);
      bd=(i.data&&i.data[0]&&i.data[0].birth_date)||(pp.data&&pp.data[0]&&pp.data[0].birthday);
    }catch(e){}
    const meta=$('pMeta');
    if(meta&&bd&&sheetOwner===me){ const [y,m,d]=bd.split('-'); meta.textContent+=` · 生日 民國${+y-1911}.${m}.${d}`; }   // 只補在同一位病人的視窗
  })();
}

/* ============ 初診問卷 ============ */
async function openIntakeSheet(c,id){
  const g=findGroup(dayRows(),c,id);
  if(!g.length)return; const a=g[0];
  const roc=bd=>{ try{ const p=bd.split('-').map(Number); return `民國${p[0]-1911}年${p[1]}月${p[2]}日`; }catch(e){ return bd; } };
  const me={}; const draw=(sub,body)=>openSheet(UI.sheet({
    title:'初診問卷', sub:esc(a.patient_name)+sub, body,
    foot:UI.foot({main:`<button type="button" class="btn primary" onclick="openApptDetail('${c}',${a.id})">${UI.icon('back')}回預約</button>`})
  }),'intake',me);
  draw('',UI.loading());                 // 馬上打開，兩個來源同時查
  let f=null, bad=false;
  try{ f=(await findIntake(c,g.map(x=>x.id),a.patient_name,a.patient_phone)).row; }catch(e){ bad=true; }
  if(sheetOwner!==me) return;                             // 已經關掉或換張了
  draw(f?'・線上填寫於 '+esc((f.created_at||'').slice(0,10)):'',
    f?`<div class="rows lined wide">${UI.info('生日',f.birth_date?roc(f.birth_date):'')}${UI.info('性別',f.gender)}${UI.info('不適部位',partsText(f.discomfort_area))}${UI.info('持續多久了',f.discomfort_duration)}${UI.info('看過復健科/骨科',f.previous_pt)}${UI.info('手術史',f.surgery_history)}${UI.info('其他說明',noteText(f.other_notes))}</div>`
    :bad?UI.empty('wifi','網路不穩，問卷沒有讀到','請再點一次','s')
    :UI.empty('doc','沒有線上初診問卷','可能由櫃檯代約，或現場填紙本','s'));
}

/* ============ 休診／記事詳情 ============ */
function openEventDetail(c,id){
  const e=dayRows().find(x=>x._c===c&&x.id===id); if(!e)return;
  if(isMemo(e)){
    const id=e.note.slice(5), who=[...new Set(dayRows().filter(x=>x._c===c&&x.note===e.note).map(x=>x.therapist_id==null?'全部治療師':thName(x.therapist_id,c)))].join('、');
    openSheet(UI.sheet({
      title:esc(e.patient_name||'記事'), tags:UI.clinicTag(c), sub:UI.icon('note','s')+' 記事・只記一筆，不擋預約',
      body:`<div class="rows lined">${UI.info('日期',e.appointment_date)}${UI.info('時間',hm(e.appointment_time))}${UI.info('治療師',who)}${e.service?UI.info('備註',e.service):''}</div>`,
      foot:UI.foot({danger:`<button type="button" class="btn danger" id="delEvBtn" onclick="deleteMemo('${c}','${esc(id)}')">刪除此記事</button>`})
    }),'event-detail');
    return;
  }
  const eid=(e.note||'').slice(6);
  openSheet(UI.sheet({
    title:esc(e.patient_name||'休診'), tags:UI.clinicTag(c),
    sub:UI.icon('ban','s')+' '+(e.therapist_id==null?'全院公休':esc(thName(e.therapist_id,c))+' 請假')+'・這段時間不可約',
    body:`<div class="rows lined">${UI.info('日期',e.appointment_date)}${UI.info('時間',hm(e.appointment_time))}</div>`,
    foot:UI.foot({danger:`<button type="button" class="btn danger" id="delEvBtn" onclick="deleteEvent('${c}','${esc(eid)}')">刪除此休診</button>`})
  }),'event-detail');
}

/* ============ 病人詳情 ============ */
async function openPatient(p){
  const c=p._c||view;
  const me=openSheet(UI.sheet({
    title:esc(p.name), tags:UI.clinicTag(c), sub:UI.icon('phone','s')+' '+esc(p.phone||'（無電話）'),
    body:`<div class="rows lined">${p.chart_no!==undefined?UI.info('病歷號',p.chart_no||'—'):''}${p.first_visit?UI.info('初診日',p.first_visit):''}${p.body_parts&&p.body_parts.length?UI.info('不適部位',p.body_parts.map(partsText).join('、')):''}${noteText(p.note)?UI.info('備註',noteText(p.note)):''}</div>
      <div id="pHistory">${UI.loading()}</div>`,
    foot:UI.foot({})
  }),'patient');
  try{
    const {data}=await rd(c,()=>SB[c].from('appointments').select('id,appointment_date,appointment_time,therapist_id,type,service,status,google_event_id,patient_name,patient_phone').or(`patient_phone.eq.${p.phone},patient_name.eq.${p.name}`).order('appointment_date',{ascending:false}).limit(200));
    const rows=tag(data,c).filter(a=>!isEvent(a)&&!isMemo(a));
    const groups=groupAppts(rows.filter(a=>a.status==='confirmed')).reverse();   // 新的在上面
    const box=$('pHistory'); if(!box||sheetOwner!==me)return;
    box.innerHTML=`<h3 class="sec-t">${UI.tile('clock','s')}就診紀錄 · 共 ${groups.length} 次</h3>`+
      (groups.length?`<div class="rows lined dense">${groups.slice(0,40).map(g=>{const a=g[0];return UI.info(a.appointment_date,`${hm(a.appointment_time)} · ${thName(a.therapist_id,c)} · ${g.length*30}分`);}).join('')}</div>`:'<div class="sub">尚無就診紀錄</div>');
  }catch(e){ const box=$('pHistory'); if(box&&sheetOwner===me) box.innerHTML='<div class="sub">網路不穩，就診紀錄沒有讀到，請關掉再點一次</div>'; }
}
