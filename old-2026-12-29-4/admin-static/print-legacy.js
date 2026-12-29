/* 九辰後台・列印:治療紀錄卡、費用收據。照榮軒的 Word 範本,一個字都不要改。要在 core.js 之後載入 */
(function(){
'use strict';
var esc=TRKX.esc;   /* 【拆檔調整】列印卡用的是病人頁自己的 esc */
function doPrintCard(v,no){
  var area=document.getElementById('a6print')||(function(){var d=document.createElement('div');d.id='a6print';document.body.appendChild(d);return d;})();
  var pct=''; var pb=Number(v.painBefore),pa=Number(v.painAfter);
  if(!isNaN(pb)&&!isNaN(pa)&&pb>0&&pa<pb)pct='▼ 減輕 '+Math.round((pb-pa)/pb*100)+'%';
  area.innerHTML=
  '<div style="width:105mm;height:148.5mm;box-sizing:border-box;padding:7mm;background:#fdf8f1;font-family:\'Noto Sans TC\',sans-serif;color:#3d3026;display:flex;flex-direction:column;gap:2.4mm">'+
    '<div style="background:#c2571f;border-radius:3mm;padding:2mm 3.5mm;color:#fff;display:flex;justify-content:space-between;align-items:center"><b style="font-size:12.5pt;letter-spacing:1px">治療紀錄卡</b><span style="font-size:8.5pt">九辰物理治療所</span></div>'+
    '<div style="display:flex;gap:4mm;font-size:9pt"><span>姓名:<b>'+esc(TRK.sel)+'</b></span><span>日期:<b>'+esc(v.date||'')+'</b></span><span>第 <b>'+no+'</b> 次</span></div>'+
    '<div style="display:flex;gap:2.4mm">'+
      '<div style="flex:1;background:#fff;border-radius:3mm;padding:1.6mm 2mm;text-align:center"><div style="font-size:7.5pt;color:#a08b76;font-weight:700">疼痛 · 前</div><div style="font-size:16pt;font-weight:900;color:#c14a28">'+(v.painBefore===''?'－':esc(v.painBefore))+'<span style="font-size:7pt;color:#c0ad98;font-weight:400"> /10</span></div></div>'+
      '<div style="align-self:center;font-size:11pt;color:#c2571f;font-weight:900">➜</div>'+
      '<div style="flex:1;background:#fff;border-radius:3mm;padding:1.6mm 2mm;text-align:center"><div style="font-size:7.5pt;color:#a08b76;font-weight:700">疼痛 · 後</div><div style="font-size:16pt;font-weight:900;color:#38795a">'+(v.painAfter===''?'－':esc(v.painAfter))+'<span style="font-size:7pt;color:#c0ad98;font-weight:400"> /10</span></div></div>'+
      (pct?'<div style="flex:1.1;background:#e4f2ea;border-radius:3mm;padding:1.6mm 2mm;text-align:center;display:flex;flex-direction:column;justify-content:center"><div style="font-size:10pt;font-weight:900;color:#38795a">'+pct+'</div><div style="font-size:7pt;color:#5a8a72">疼痛減輕了!</div></div>':'')+
    '</div>'+
    '<div style="background:#fff;border-radius:3mm;padding:1.6mm 3mm;display:flex;align-items:center;gap:3mm"><b style="font-size:9pt">腫脹</b><span style="font-size:9.5pt;font-weight:700;color:#a5701f">'+esc(v.swelling||'—')+'</span><span style="font-size:7pt;color:#8a7361">(與健側比較)</span></div>'+
    '<div style="background:#fff;border-radius:3mm;padding:2mm 3mm;flex:1">'+
      '<div style="font-size:9.5pt;font-weight:900;color:#8a4a1c">✦ 今天治療師為你做了</div>'+
      (v.tx1?'<div style="display:flex;gap:2mm;margin-top:1.6mm;align-items:baseline"><span style="background:#faf0dd;color:#a5701f;font-size:7.5pt;font-weight:900;padding:0 2.4mm;border-radius:99px;white-space:nowrap">震波治療</span><span style="font-size:9pt">'+esc(v.tx1)+'</span></div>':'')+
      (v.tx2?'<div style="display:flex;gap:2mm;margin-top:1.6mm;align-items:baseline"><span style="background:#fdeae3;color:#c14a28;font-size:7.5pt;font-weight:900;padding:0 2.4mm;border-radius:99px;white-space:nowrap">徒手治療</span><span style="font-size:9pt;white-space:pre-wrap;line-height:1.5">'+esc(v.tx2)+'</span></div>':'')+
      (!v.tx1&&!v.tx2?'<div style="font-size:8.5pt;color:#8a7361;margin-top:1.6mm">(本次以運動治療為主)</div>':'')+
    '</div>'+
    '<div style="background:#fbe6d2;border-radius:3mm;padding:2mm 3mm;min-height:18mm"><div style="font-size:9.5pt;font-weight:900;color:#8a4a1c">🏠 回家小任務</div><div style="font-size:9pt;margin-top:1mm;white-space:pre-wrap;line-height:1.6;color:#5c452f">'+esc(v.home||' ')+'</div></div>'+
    '<div style="display:flex;gap:2.4mm">'+
      '<div style="flex:1.4;background:#fff;border-radius:3mm;padding:1.6mm 3mm"><div style="font-size:7.5pt;color:#a08b76;font-weight:700">下次見面</div><div style="font-size:10pt;font-weight:900">'+esc(v.nextVisit||'＿＿')+'</div></div>'+
      '<div style="flex:1;background:#fff;border-radius:3mm;padding:1.6mm 3mm"><div style="font-size:7.5pt;color:#a08b76;font-weight:700">你的治療師</div><div style="font-size:10pt;font-weight:900">'+esc(v.therapist||'＿＿')+'</div></div>'+
    '</div>'+
    '<div style="text-align:center;font-size:7.5pt;color:#b3906a">每一次進步,都值得被看見 ♡ 請保留本卡追蹤自己的復原</div>'+
  '</div>';
  document.body.classList.add('printing-card');
  var done=function(){ document.body.classList.remove('printing-card'); window.removeEventListener('afterprint',done); };
  window.addEventListener('afterprint',done);
  setTimeout(function(){window.print();},80);
}
TRKX.doPrintCard=doPrintCard;   /* 【拆檔調整】給 view-patients.js 叫 */
})();


/* ── 費用收據(2026-12-22 改成榮軒的 Word 新版型:A4、標楷體、治療明細多列) ──
   後台只帶基本資料(開立日期/病歷號碼/姓名),其他同仁自己填;按列印時把這張收據記一筆在「收據紀錄」 */
window.rcptClose=function(){ var p=document.getElementById('rcptPanel'); if(p)p.remove(); };
window.rcptNum=function(v){ var n=parseInt(String(v||'').replace(/[^0-9]/g,''),10); return isNaN(n)?null:n; };
window.rcptCalc=function(){
  var t=0, any=false;
  document.querySelectorAll('#rcptPaper .rdtl tr').forEach(function(tr){ var am=tr.querySelector('.ramt'); var v=am?rcptNum(am.value):null; if(v!==null){t+=v;any=true;} });
  var el=document.getElementById('rcptTotal'); if(el)el.value=any?t.toLocaleString()+' 元':'';
  var fee=document.getElementById('rcptFee'); if(fee&&(fee.dataset.auto==='1'||!fee.value)){ fee.value=any?t.toLocaleString()+' 元':''; fee.dataset.auto='1'; }
};
window.rcptRowHtml=function(v){
  v=v||[]; var q=function(s){return String(s==null?'':s).replace(/"/g,'&quot;');};
  return '<tr>'+[0,1,2,3].map(function(k){return '<td><input value="'+q(v[k])+'"></td>';}).join('')+
    '<td><input class="ramt" inputmode="numeric" value="'+q(v[4])+'" oninput="rcptCalc()"></td></tr>';
};
window.rcptAddRow=function(){ var tb=document.querySelector('#rcptPaper .rdtl tbody'); if(tb)tb.insertAdjacentHTML('beforeend',rcptRowHtml()); };
window.rcptDelRow=function(){ var tb=document.querySelector('#rcptPaper .rdtl tbody'); if(tb&&tb.rows.length>1){ tb.deleteRow(tb.rows.length-1); rcptCalc(); } };
window.rcptRows=function(paper){
  var rows=[];
  paper.querySelectorAll('.rdtl tr').forEach(function(tr){
    var v=Array.prototype.map.call(tr.querySelectorAll('input'),function(i){return String(i.value||'').trim();});
    if(v.some(function(s){return s!=='';}))rows.push(v);
  });
  return rows;
};
window.rcptSaveRecord=async function(){
  try{
    var paper=document.getElementById('rcptPaper'); if(!paper)return;
    var dts=paper.querySelectorAll('.rdt input');
    var y=parseInt(dts[0].value,10)+1911, mo=parseInt(dts[1].value,10), dd=parseInt(dts[2].value,10);
    var iso=(isNaN(y)||isNaN(mo)||isNaN(dd))?null:(y+'-'+String(mo).padStart(2,'0')+'-'+String(dd).padStart(2,'0'));
    var nm=(document.getElementById('rcptName').value||TRK.sel||'').trim();
    var pidv=parseInt((document.getElementById('rcptPid').value||'').trim(),10);
    /* 每一列存成一筆;身分證號是敏感個資,不存進資料庫 */
    var items=rcptRows(paper).map(function(v){ return {item:v.slice(0,4).filter(Boolean).join(' '), cols:v.slice(0,4), amt:rcptNum(v[4])||0}; });
    var visit=(document.getElementById('rcptVisit').value||'').trim();
    if(visit)items.unshift({meta:'visit',visit:visit});
    var total=0; items.forEach(function(it){ total+=it.amt||0; });
    if(!total){ var fv=rcptNum(document.getElementById('rcptFee').value); if(fv)total=fv; }
    var payload={patient_name:nm, patient_id:isNaN(pidv)?null:pidv, issue_date:iso, items:items, total:total};
    var key=JSON.stringify(payload);
    if(TRK._rcptSaved===key)return;          /* 同內容重印不重複記 */
    var r=await sb.from('receipts').insert(payload);
    if(!r.error){ TRK._rcptSaved=key; if(document.getElementById('rcptHistBody'))trkLoadReceipts(TRK.sel); }
  }catch(e){}
};
window.rcptPrint=function(saveFile){
  var src=document.getElementById('rcptPaper'); if(!src)return;
  if(saveFile&&window.showToast)showToast('列印視窗的「目的地」選「另存為 PDF」就能存檔');
  /* 另存PDF時的預設檔名=網頁標題 → 暫時改成「九辰收據_姓名_日期」 */
  var oldTitle=document.title, dts=src.querySelectorAll('.rdt input');
  document.title='九辰收據_'+((document.getElementById('rcptName')||{}).value||'').trim()+'_'+[0,1,2].map(function(k){return (dts[k]&&dts[k].value)||'';}).join('');
  rcptSaveRecord();
  src.querySelectorAll('input').forEach(function(i2){ i2.setAttribute('value',i2.value); });
  var area=document.getElementById('a6print')||(function(){var d=document.createElement('div');d.id='a6print';document.body.appendChild(d);return d;})();
  area.innerHTML=''; var cl=src.cloneNode(true);
  cl.querySelectorAll('.rnoprint').forEach(function(x){x.remove();});
  var tbl=cl.querySelector('.rdtl'); if(tbl&&tbl.rows.length>9)tbl.classList.add('lots');   /* 超過9列:列高變矮才塞得進一張A5 */
  area.appendChild(cl);
  var st=document.createElement('style'); st.id='rcptPageStyle';
  /* A5 紙;@page 邊界設 0 → 瀏覽器就不會在四角印日期、網址、標題,留白改由收據自己內縮 */
  st.textContent='@page{size:A5;margin:0} html,body{margin:0 !important} body.printing-card #a6print{left:0;right:0;width:auto}';
  document.head.appendChild(st);
  document.body.classList.add('printing-card');
  var done=function(){ document.title=oldTitle; document.body.classList.remove('printing-card'); var x=document.getElementById('rcptPageStyle'); if(x)x.remove(); area.innerHTML=''; window.removeEventListener('afterprint',done); };
  window.addEventListener('afterprint',done);
  setTimeout(function(){window.print();},80);
};
window.trkReceipt=async function(){
  var name=TRK.sel||'', pid='';
  try{ var q=await sb.from('patients').select('id').eq('name',name).limit(1); if(q.data&&q.data[0])pid=q.data[0].id||''; }catch(e){}
  rcptEnsureStyle();
  await trkReceiptBuild(name,'',pid,'',new Date());
};
window.rcptEnsureStyle=function(){
  if(!document.getElementById('rcptStyle')){
    var css=document.createElement('style'); css.id='rcptStyle';
    var KAI='"DFKai-SB","BiauKai","標楷體","Kaiti TC","STKaiti","KaiTi",serif';
    css.textContent=
      '#rcptPanel,#rcptHistPanel{position:fixed;top:0;right:0;width:min(680px,96vw);height:100vh;background:#efe9df;z-index:3000;box-shadow:-10px 0 34px rgba(60,40,20,.3);display:flex;flex-direction:column;animation:rcptIn .22s ease-out}'+
      '@keyframes rcptIn{from{transform:translateX(40%);opacity:.4}to{transform:none;opacity:1}}'+
      '#rcptBar,#rcptHistBar{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:#fff;border-bottom:1px solid #e3d5c3}'+
      '#rcptBar b,#rcptHistBar b{font-size:14px;color:#5c452f}'+
      '#rcptBar button,#rcptHistBar button{padding:8px 16px;border:none;border-radius:9px;font-size:13px;font-weight:900;cursor:pointer;font-family:inherit;margin-left:6px}'+
      '#rcptScroll,#rcptHistBody{overflow:auto;flex:1;padding:14px}'+
      '.rcpt-doc{-webkit-print-color-adjust:exact;print-color-adjust:exact;background:#fff;padding:26px 30px;box-sizing:border-box;font-family:'+KAI+';color:#111;width:100%;font-weight:700}'+
      '.rcpt-doc .rhd{display:flex;align-items:center;gap:16px;margin-bottom:22px}'+
      '.rcpt-doc .rlogo{height:84px;flex:none}'+
      '.rcpt-doc h1{font-size:30px;margin:0 0 6px;font-weight:700;letter-spacing:2px;white-space:nowrap;line-height:1.2}'+
      '.rcpt-doc h1 .rsub2{color:#b0541f;margin-left:22px}'+
      '.rcpt-doc .rdt{font-size:15px;white-space:nowrap;padding-left:60px}'+
      '.rcpt-doc h2{font-size:17px;margin:14px 0 6px;font-weight:700}'+
      '.rcpt-doc .rinfo div{font-size:17px;line-height:1.75;display:flex;align-items:baseline}'+
      '.rcpt-doc .rinfo .lb{display:inline-block;width:5.2em;flex:none}'+
      '.rcpt-doc .rinfo input{flex:1;max-width:340px}'+
      '.rcpt-doc input{border:none !important;border-bottom:1px dashed #d6c7b2 !important;border-radius:0 !important;background:transparent !important;box-shadow:none !important;padding:0 3px !important;font-size:inherit;font-family:inherit;font-weight:700;color:#111;width:100%;box-sizing:border-box}'+
      '.rcpt-doc .rdt input{width:2.6em;text-align:center}'+
      '.rcpt-doc table.rdtl{width:100%;border-collapse:separate;border-spacing:2px;table-layout:fixed}'+
      '.rcpt-doc .rdtl td{background:#fef1e6;height:30px;padding:0 6px;font-size:15px;-webkit-print-color-adjust:exact;print-color-adjust:exact}'+
      '.rcpt-doc .rdtl td:nth-child(4){width:21%}'+
      '.rcpt-doc .rdtl input{border-bottom:none !important;text-align:center}'+
      '.rcpt-doc .radd{margin-top:6px;border:1px dashed #c9a27a;background:#fff;color:#a0663a;border-radius:8px;padding:4px 12px;font-size:12px;font-weight:700;cursor:pointer;font-family:"Noto Sans TC",sans-serif}'+
      '.rcpt-doc .rtot{font-size:15px;margin-top:14px;display:flex;align-items:baseline;gap:6px}'+
      '.rcpt-doc .rtot .lb{text-decoration:underline}'+
      '.rcpt-doc .rtot input{width:180px}'+
      '.rcpt-doc .rsign{height:130px}'+
      '.rcpt-doc .rft{font-size:15px;display:flex;gap:40px;flex-wrap:wrap}'+
      '.rcpt-doc .rnote{font-size:13.5px;color:#7a6c57;font-weight:400;margin-top:4px}'+
      /* 列印版:虛線、空白輸入框都不印,只留字 */
      '#a6print .rcpt-doc input{border:none !important}'+
      /* 列印版=A5。整張榮軒 Word 範本(A4)等比例縮成 A5(×0.707):字級、邊界、LOGO、明細列高一起縮
         範本:邊界左右31.75mm上下25.4mm、抬頭24pt、日期12、標題14/13、基本資料14、共計12、地址12、備註11、明細列高10.8mm、LOGO24mm */
      '#a6print .rcpt-doc{width:148mm;max-width:none;min-height:209mm;padding:18mm 22.4mm 14mm;box-shadow:none;display:flex;flex-direction:column}'+
      '#a6print .rcpt-doc .rhd{gap:3mm;margin-bottom:5mm}'+
      '#a6print .rcpt-doc .rlogo{height:17mm}'+
      '#a6print .rcpt-doc h1{font-size:17.0pt;margin:0 0 1mm;letter-spacing:0}'+
      '#a6print .rcpt-doc h1 .rsub2{margin-left:4mm}'+
      '#a6print .rcpt-doc .rdt{font-size:8.5pt;padding-left:8mm}'+
      '#a6print .rcpt-doc h2{font-size:9.2pt;margin:2.5mm 0 1mm}'+
      '#a6print .rcpt-doc h2.rh14{font-size:9.9pt}'+
      '#a6print .rcpt-doc .rinfo div{font-size:9.9pt;line-height:1.3}'+
      '#a6print .rcpt-doc .rdtl{border-spacing:1.4px}'+
      '#a6print .rcpt-doc .rdtl td{font-size:8.5pt;height:7.6mm;padding:0 .7mm}'+
      '#a6print .rcpt-doc .rdtl.lots td{height:5.4mm}'+
      '#a6print .rcpt-doc .rtot{font-size:8.5pt;margin-top:2mm}'+
      '#a6print .rcpt-doc .rsign{flex:1;min-height:20mm;height:auto}'+
      '#a6print .rcpt-doc .rft{font-size:8.5pt;gap:6mm}'+
      '#a6print .rcpt-doc .rnote{font-size:7.8pt;margin-top:.7mm}';
    document.head.appendChild(css);
  }
};
window.trkReceiptBuild=async function(name,bd,pid,roc,now){
  rcptClose(); if(window.rcptHistClose)rcptHistClose();
  var q=function(s){return String(s==null?'':s).replace(/"/g,'&quot;');};
  var rows=''; for(var i=0;i<4;i++)rows+=rcptRowHtml();
  var panel=document.createElement('div'); panel.id='rcptPanel';
  panel.innerHTML=
    '<div id="rcptBar"><b>🧾 費用收據</b><span>'+
    '<button onclick="rcptPrint(true)" style="background:#fff;color:#b0541f;box-shadow:inset 0 0 0 1.5px #b0541f">💾 另存新檔</button>'+
    '<button onclick="rcptPrint()" style="background:#b0541f;color:#fff">🖨 列印</button>'+
    '<button onclick="rcptClose()" style="background:#e8e0d2;color:#5c5243">✕ 關閉</button></span></div>'+
    '<div id="rcptScroll"><div class="rcpt-doc" id="rcptPaper">'+
    '<div class="rhd"><img class="rlogo" src="icons/logo.png?v=2" onerror="this.remove()">'+
    '<div><h1>九辰物理治療所<span class="rsub2">費用收據</span></h1>'+
    '<div class="rdt">開立日期：民國 <input value="'+(now.getFullYear()-1911)+'"> 年 <input value="'+(now.getMonth()+1)+'"> 月 <input value="'+now.getDate()+'"> 日</div></div></div>'+
    '<h2 class="rh14">一、個案基本資料</h2>'+
    '<div class="rinfo">'+
      '<div><span class="lb">病歷號碼：</span><input id="rcptPid" value="'+q(pid)+'"></div>'+
      '<div><span class="lb">姓　　名：</span><input id="rcptName" value="'+q(name)+'"></div>'+
      '<div><span class="lb">身分證號：</span><input id="rcptIdno"></div>'+
      '<div><span class="lb">就醫時間：</span><input id="rcptVisit"></div>'+
      '<div><span class="lb">自費金額：</span><input id="rcptFee" oninput="this.dataset.auto=\'0\'"></div>'+
    '</div>'+
    '<h2>二、治療明細</h2>'+
    '<table class="rdtl"><tbody>'+rows+'</tbody></table>'+
    '<div class="rnoprint"><button class="radd" onclick="rcptAddRow()">＋ 加一列</button> <button class="radd" onclick="rcptDelRow()">－ 減一列</button></div>'+
    '<div class="rtot"><span class="lb">共計：</span><input id="rcptTotal"></div>'+
    '<h2>三、簽章</h2>'+
    '<div class="rsign"></div>'+
    '<div class="rft"><span>地址：高雄市楠梓區清豐二路108號2樓</span><span>電話：07-3516097</span></div>'+
    '<div class="rnote">收據正本只提供一次，恕不補發，請妥善保存。</div>'+
    '</div></div>';
  document.body.appendChild(panel);
};
window.trkRcptReprint=async function(i){
  var r=(TRK._rcptRows||[])[i]; if(!r)return;
  rcptHistClose();
  await trkReceipt();
  setTimeout(function(){
    var paper=document.getElementById('rcptPaper'); if(!paper)return;
    if(r.issue_date){
      var d=r.issue_date.split('-'); var dts=paper.querySelectorAll('.rdt input');
      dts[0].value=Number(d[0])-1911; dts[1].value=Number(d[1]); dts[2].value=Number(d[2]);
    }
    var its=r.items||[], tb=paper.querySelector('.rdtl tbody'), rows=[];
    its.forEach(function(it){
      if(it.meta==='visit'){ document.getElementById('rcptVisit').value=it.visit||''; return; }
      var c=it.cols||[it.qty?it.item+' ×'+it.qty:it.item,'','',''];          /* 舊版收據:項目放第一格 */
      rows.push(c.concat([it.amt?String(it.amt):'']));
    });
    while(rows.length<4)rows.push([]);
    tb.innerHTML=rows.map(rcptRowHtml).join('');
    rcptCalc();
    if(!rows.some(function(v){return v[4];})&&r.total){ var f=document.getElementById('rcptFee'); f.value=Number(r.total).toLocaleString()+' 元'; }
    TRK._rcptSaved=JSON.stringify({patient_name:r.patient_name,patient_id:r.patient_id,issue_date:r.issue_date,items:r.items,total:r.total});
  },400);
};
