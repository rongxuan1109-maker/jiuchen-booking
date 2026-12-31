/* 九辰後台・白板:一整張白紙,浮在整個系統最上層,可以收放,跟日期無關。打字就存,核心在 pad.js。
   登入後就會讀:有還沒人確認告知過的內容,「白板」鈕角落出現紅色驚嘆號;看完關上時問一次,確認了所有裝置才一起消失。讀不到只影響這張紙,其他功能照常。 */
const BOARD=(()=>{
  const q=async f=>{ const r=await _safe(f(sb.from('board_notes')).abortSignal(AbortSignal.timeout(15000)));   // 最多等 15 秒,卡住就算沒存到、會再試
     if(r.error)throw r.error; return (r.data||[])[0]||null; }, C='content,updated_at,tags,seen';
  const db=window.PREVIEW_MODE?padDemo():{ get:()=>q(t=>t.select(C).eq('id',1)), put:(s,at,k)=>q(t=>t.update({content:s,tag:k}).eq('id',1).eq('updated_at',at).select(C)), ack:v=>q(t=>t.update({seen:v}).eq('id',1).select(C)) };
  return makePad(window.PREVIEW_MODE?'boardPreview':'board',db,bad=>showToast(bad?'白板還沒存到，連上網路會自動再存':'白板已存好'),
    (n,can)=>{ const r=document.getElementById('boardRemind'); if(r)r.hidden=!can; const b=document.getElementById('boardBtn'); b.classList.toggle('new',n); b.title=n?'白板有新內容':''; });
})();
const _bdOpen=()=>!document.getElementById('boardPanel').hidden;
/* 位置:白板的右緣對齊「白板」鈕的右緣(按鈕太靠左、放不下時就貼左邊界);日期字變長、換頁、改視窗大小都跟著對 */
function _bdPlace(){
  const p=document.getElementById('boardPanel'); if(p.hidden)return; const W=document.documentElement.clientWidth, gap=24;
  p.style.setProperty('--x',Math.max(gap,Math.min(W-document.getElementById('boardBtn').getBoundingClientRect().right,W-gap-p.offsetWidth))+'px');
}
{ const ro=new ResizeObserver(_bdPlace); ['dateLabel','thTabs','boardBtn'].forEach(i=>ro.observe(document.getElementById(i))); window.addEventListener('resize',_bdPlace); }
let _bdWatch=false, _bdT=0;
function toggleBoard(){
  const p=document.getElementById('boardPanel'), b=document.getElementById('boardBtn'), open=p.hidden, inside=p.contains(document.activeElement);
  if(open)p.innerHTML='<textarea class="in" aria-label="白板" spellcheck="false"></textarea><button type="button" class="btn s" id="boardRemind" onclick="boardRemind()" hidden>開啟提醒</button>';
  p.hidden=!open; b.setAttribute('aria-expanded',String(open)); _bdPlace(); if(open)BOARD.bind(p.firstElementChild); BOARD.run();
  if(open)return;
  BOARD.unbind();
  if(inside)b.focus();
  if(BOARD.ask()&&confirm('白板有新內容，請確認已告知同仁。\n\n按「確定」：驚嘆號將消失（所有電腦和手機）\n按「取消」：驚嘆號留著'))BOARD.ack().then(ok=>{ if(!ok)showToast('連線中斷，驚嘆號先留著，請再打開白板確認一次'); });
}
/* 「開啟提醒」:驚嘆號重新亮起(所有電腦和手機) */
function boardRemind(){ document.querySelector('#boardPanel>.in').focus(); BOARD.remind().then(ok=>showToast(ok?'已開啟提醒，所有電腦和手機都會亮驚嘆號':'連線中斷，提醒沒有開啟，請再按一次')); }
/* 登入後叫一次:讀一次、接上即時通知 */
function boardStart(){
  BOARD.run();
  if(!_bdWatch&&!window.PREVIEW_MODE){ _bdWatch=true; try{ sb.channel('board-rt').on('postgres_changes',{event:'*',schema:'public',table:'board_notes'},()=>{ clearTimeout(_bdT); _bdT=setTimeout(_bdSync,500); }).subscribe(); }catch(e){} }
}
/* 別台有改、切回視窗、每 30 秒:對一次;還有沒存到的字也會繼續存 */
function _bdSync(){ if((!document.hidden||BOARD.dirty())&&sessionStorage.getItem('admin_auth')==='1')BOARD.run(); }
document.addEventListener('visibilitychange',_bdSync); window.addEventListener('online',_bdSync); setInterval(_bdSync,30000);
/* Esc 收起;游標不在白板上、又有別的東西開著就先讓它們收,注音選字中的 Esc 不算(捕捉階段:要在 ui.js 關清單之前看) */
document.addEventListener('keydown',ev=>{
  if(ev.key!=='Escape'||ev.isComposing||ev.keyCode===229||!_bdOpen()||!document.getElementById('boardPanel').contains(document.activeElement)&&document.querySelector('.modal,.pop,.sheet,.drop:not([hidden])'))return;
  ev.stopPropagation();
  toggleBoard();
},true);
