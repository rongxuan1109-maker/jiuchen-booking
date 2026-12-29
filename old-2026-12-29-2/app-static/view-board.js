/* 白板(更多頁 → 底部面板):一整張白紙,打字就存,核心在 pad.js。九辰、佐升各一張,互不相干。
   不走 rd/guard:那兩個遇到「沒有權限」會把人登出,白板讀不到不可以影響其他功能。 */
async function bdAsk(c,make){                               // 通行證過期先續一次;最多等 15 秒;失敗一定丟錯
  const once=async()=>{ const q=make(SB[c].from('board_notes')); return await (q.retry?q.retry(false):q); };
  const run=(async()=>{
    const {data:s}=await SB[c].auth.getSession(); if(!s||!s.session) throw new Error('登入已失效');
    let r=await once();
    if(r.error&&/JWT expired|PGRST30[13]/i.test(r.error.code+' '+r.error.message)){
      _renewing=_renewing||renewAll().finally(()=>{ setTimeout(()=>{_renewing=null;},3000); });
      if(await _renewing==='ok') r=await once();
    }
    if(r.error) throw r.error; return (r.data||[])[0]||null;
  })();
  let t; const late=new Promise((_,rej)=>{ t=setTimeout(()=>rej(new Error('連線逾時')),READ_TIMEOUT); });
  try{ return await Promise.race([run,late]); } finally{ clearTimeout(t); run.catch(()=>{}); }
}
/* 有還沒人確認告知過的內容:「更多」鈕和白板那一列出現紅色驚嘆號;看完關上時問一次,確認了所有裝置才一起消失 */
const bdNew={}, bdSay=()=>{ const l=CKEYS.filter(c=>bdNew[c]).map(c=>cl(c).name); return l.length?l.join('、')+'有新內容':'大家共用的記事，不會跟著日期換掉'; };
function bdMark(){
  const any=CKEYS.some(c=>bdNew[c]), b=$('bdRow'); document.querySelector('.tab[data-tab=more]').classList.toggle('new',any);
  if(b){ b.classList.toggle('new',any); b.querySelector('small').textContent=bdSay(); }
}
const bd={}, bdOn={}, BD_COLS='content,updated_at,tags,seen';
CKEYS.forEach(c=>{ bd[c]=makePad((window.PREVIEW_MODE?'boardPreview_':'board_')+c,window.PREVIEW_MODE?padDemo():{
  get:()=>bdAsk(c,t=>t.select(BD_COLS).eq('id',1)), put:(s,at,k)=>bdAsk(c,t=>t.update({content:s,tag:k}).eq('id',1).eq('updated_at',at).select(BD_COLS)),
  ack:v=>bdAsk(c,t=>t.update({seen:v}).eq('id',1).select(BD_COLS)) },
  bad=>toast(bad?'白板還沒存到，連上網路會自動再存':'白板已存好'),(n,can)=>{ bdNew[c]=n; bdMark(); const r=$('bdRemind'); if(r&&sheetOwner&&sheetOwner.board===c) r.hidden=!can; }); });
function openBoard(){
  const c=view; openSheet(UI.sheet({title:'白板',tags:UI.clinicTag(c)+'<button type="button" class="btn s" id="bdRemind" onclick="bdRemind()" hidden>開啟提醒</button>',body:'<textarea class="in board" id="bdText" aria-label="白板" spellcheck="false"></textarea>'}),'board',{board:c,closed:()=>{ if(bd[c].ask()&&confirm('白板有新內容，請確認已告知同仁。\n\n按「確定」：驚嘆號將消失（所有電腦和手機）\n按「取消」：驚嘆號留著')) bd[c].ack().then(ok=>{ if(!ok) toast('連線中斷，驚嘆號先留著，請再打開白板確認一次'); }); }});
  bd[c].bind($('bdText')); bd[c].run();
}
/* 「開啟提醒」:驚嘆號重新亮起(所有電腦和手機) */
function bdRemind(){ const c=sheetOwner&&sheetOwner.board; if(c) bd[c].remind().then(ok=>toast(ok?'已開啟提醒，所有電腦和手機都會亮驚嘆號':'連線中斷，提醒沒有開啟，請再按一次')); }
/* 登入後叫一次:兩家各讀一次、接上即時通知 */
function boardStart(){ CKEYS.forEach(bdStart); }
function bdStart(c){
  bd[c].run();
  if(bdOn[c]||window.PREVIEW_MODE) return; bdOn[c]=true;    // 別台改了:自己一條即時通知,不跟預約的混在一起
  let t=0; try{ SB[c].channel('board-rt-'+c).on('postgres_changes',{event:'*',schema:'public',table:'board_notes'},()=>{ clearTimeout(t); t=setTimeout(bdCheck,500); }).subscribe(); }catch(e){}
}
/* 別台有改、切回來、每 30 秒:對一次;還有沒存到的字也會繼續存 */
const bdCheck=()=>CKEYS.forEach(c=>{ if(!document.hidden||bd[c].dirty()) bd[c].run(); });
setInterval(bdCheck,FRESH_MS); document.addEventListener('visibilitychange',bdCheck); window.addEventListener('online',bdCheck);
