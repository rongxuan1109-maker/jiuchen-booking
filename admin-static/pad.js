/* 白板的核心:一整張紙、直接打、自動存(電腦、手機同一份,逐字相同)。整張只有一份內容:表 board_notes 的 id=1。
   ・停手約 1 秒就存;存之前先記在這台機器,斷線、關掉都不會不見,連上就自動補存
   ・存的時候帶「當初讀到的 updated_at」:別台先存過就先把兩邊的字合在一起再存,不蓋掉別人的
   ・注音選字中不動格子裡的字 */
/* 以「行」為單位的三方合併:兩邊新增的行都放進去、刪掉的都拿掉。同一行兩邊都改過→兩行都原樣留著、別人的在前。
   不逐字拼:兩個人把「10 包」各改成 15、20,拼起來會變成沒有人寫過的「25 包」。回 {v:合好的字, at(我這邊的游標位置)→合好後的位置} */
function padMerge(base,mine,theirs){
  const cut=s=>s===''?[]:s.split('\n'), B=cut(base), n=B.length;
  /* 每一邊:ins[i]=在第 i 行前面多出來的行(記它是第幾行)、del[i]=第 i 行不見了、to[i]=第 i 行現在是第幾行 */
  const diff=X=>{
    const ins=Array.from({length:n+1},()=>[]), del=Array(n).fill(false), to=[]; let a=0,e=0;
    while(a<n&&a<X.length&&B[a]===X[a]){ to[a]=a; a++; } while(e<n-a&&e<X.length-a&&B[n-1-e]===X[X.length-1-e]){ to[n-1-e]=X.length-1-e; e++; }
    const h=n-e-a, w=X.length-e-a, D=Array.from({length:h+1},()=>new Uint16Array(w+1));
    for(let i=h-1;i>=0;i--)for(let k=w-1;k>=0;k--)D[i][k]=B[a+i]===X[a+k]?D[i+1][k+1]+1:Math.max(D[i+1][k],D[i][k+1]);
    let i=0,k=0; while(i<h||k<w){ if(i<h&&k<w&&B[a+i]===X[a+k]){ to[a+i]=a+k; i++;k++; } else if(k<w&&(i===h||D[i][k+1]>=D[i+1][k])) ins[a+i].push(a+k++); else del[a+i++]=true; }
    return {ins,del,to};
  };
  const X=cut(mine), Y=cut(theirs), M=diff(X), T=diff(Y), out=[], my=[]; let len=0;     // my[我的第幾行]=[合好後從哪個字開始, 那一行還在不在]
  const put=(l,k)=>{ if(k!=null) my[k]=[len,true]; out.push(l); len+=l.length+1; };
  for(let i=0;i<=n;i++){
    const t=T.ins[i], m=M.ins[i], same=t.length===m.length&&t.every((y,z)=>Y[y]===X[m[z]]);
    if(!same) t.forEach(y=>put(Y[y])); m.forEach(x=>put(X[x],x));
    if(i<n&&!M.del[i]){ if(T.del[i]) my[M.to[i]]=[len,false]; else put(B[i],M.to[i]); }
  }
  const v=out.join('\n');
  return {v,at:x=>{ const b=mine.slice(0,x).split('\n'), r=my[b.length-1]; return Math.min(v.length,r?r[0]+(r[1]?b[b.length-1].length:0):0); }};
}
/* db={get():讀那一列, put(字,當初的 updated_at,這一次的記號):存,回那一列或 null(別人先改過)}。那一列的 tags=最近存進去的記號(資料庫記的);失敗都丟錯。say(true/false)=沒存到/恢復了 */
/* 驚嘆號:資料庫的 seen=有人確認告知過的那幾行;內容裡有不在 seen 的行就 news(true),所有裝置看到的都一樣;第二個值=可不可以「開啟提醒」(有字、而且現在沒亮)。
   db.ack(字)=寫入 seen。這次打開之後自己打的行記在 mine:關上時不用自己確認,驚嘆號留給同事看 */
function makePad(key,db,say,news){
  let ta=null, text='', base='', at=null, sent=[], busy=false, typing=false, bad=false, told=false, fails=0, t=0, seen='', mine=new Set();
  try{ const d=JSON.parse(localStorage.getItem(key)||'null'); if(d&&typeof d.text==='string'&&typeof d.base==='string'&&d.at) { ({text,base,at}=d); sent=d.sent||[]; } }catch(e){}
  const dirty=()=>text!==base;
  let kept=dirty();
  const keep=()=>{ try{ if(dirty()){ localStorage.setItem(key,JSON.stringify({text,base,at,sent})); kept=true; } else if(kept){ localStorage.removeItem(key); kept=false; } }catch(e){} };
  function show(v,at){                                     // 換成新的字,游標留在原來那個字旁邊
    text=v; if(!ta||ta.value===v) return;
    const s=at(ta.selectionStart), e=at(ta.selectionEnd), y=ta.scrollTop; ta.value=v; if(document.activeElement===ta) ta.setSelectionRange(s,e); ta.scrollTop=y;
  }
  const rows=v=>v.split('\n').map(x=>x.trim()).filter(Boolean);
  const unread=v=>{ const o=new Set(rows(seen)); return rows(v).filter(x=>!o.has(x)); };
  function tell(){ const n=unread(text).length>0; news(n,!n&&rows(text).length>0); }
  async function mark(v){                                  // 改「確認過哪幾行」;沒存到就還原
    const old=seen; seen=v; tell();
    try{ const r=await db.ack(v); if(!r) throw 0; seen=r.seen; tell(); return true; }catch(e){ seen=old; tell(); return false; }
  }
  const state=()=>{ if(!ta) return; ta.readOnly=at==null; ta.placeholder=at==null&&bad?'暫時讀不到，等一下會自動再試':''; };
  function take(r){                                        // 讀到資料庫的那一份。沒人改過=上次送出的還沒進去(可能還在路上),記號先留著
    seen=r.seen||''; if(r.updated_at===at) return;
    const me=sent.filter(x=>(r.tags||[]).includes(x.k)).pop(), m=padMerge(me?me.v:base,text,r.content); base=r.content; at=r.updated_at; show(m.v,m.at);   // 有我的記號=那一版其實存進去了,從那一版開始算
    sent=[]; keep();
  }
  const later=ms=>{ clearTimeout(t); t=setTimeout(run,ms); };
  /* 先存(有改的話),沒改就讀一次最新的。上次送出沒收到回應的:先讀,認出有沒有存進去,再送 */
  async function run(){
    clearTimeout(t); if(busy) return; if(typing){ later(800); return; }
    busy=true; let err=false, again=false;
    try{
      if(at==null||!dirty()||sent.length){ const r=await db.get(); if(!r) throw 0; if(typing) again=true; else take(r); }
      for(let i=0;i<4&&dirty()&&!typing;i++){
        const was=at; const old=sent.find(x=>x.v===text), k=old?old.k:Math.random().toString(36).slice(2,10); if(!old) sent=sent.concat({k,v:text}).slice(-30); keep(); const r=await db.put(text,at,k);   // sent=送出過、還不確定有沒有存到的那幾版
        if(r){ const o=new Set(rows(base)); rows(r.content).forEach(x=>{ if(!o.has(x)) mine.add(x); }); base=r.content; at=r.updated_at; seen=r.seen||''; sent=[]; keep(); }
        else{ const c=await db.get(); if(!c||c.updated_at===was) throw 0; if(typing) break; take(c); }
      }
    }catch(e){ err=true; }
    busy=false; bad=err; fails=err?fails+1:0; if(err?dirty()&&!told:told){ told=err; say(err); } state(); tell();
    if(err) later(dirty()||ta&&ta.offsetParent?5000:Math.min(300000,5000*2**fails));   // 沒人在等的時候,越久越少試
    else if(again||dirty()) later(800);
  }
  return {
    dirty, run,
    ask:()=>unread(base).some(x=>!mine.has(x)),                 // 關上之前:有沒有別人寫的、還沒人確認過的
    /* 確認已告知:現在看到的(自己剛打的除外)都算確認過 */
    ack:()=>{ const o=rows(seen); return mark(rows(base).filter(x=>!mine.has(x)||o.includes(x)).join('\n')); },
    /* 開啟提醒:全部當成還沒確認,驚嘆號再亮起來;按的人自己關上時不用問 */
    remind:()=>{ rows(text).forEach(x=>mine.add(x)); return mark(''); },
    bind(el){                                              // 把畫面上那張紙接上來
      ta=el; typing=false; mine=new Set(); ta.value=text; state();
      const live=f=>()=>{ if(ta===el) f(); };               // 收起來之後,舊的那張不再理會
      el.addEventListener('compositionstart',live(()=>{ typing=true; }));
      el.addEventListener('compositionend',live(()=>{ typing=false; text=el.value; keep(); tell(); later(800); }));
      el.addEventListener('input',live(()=>{ text=el.value; keep(); tell(); if(!typing) later(800); }));   // 驚嘆號一打字就亮,不等存好
      el.addEventListener('blur',live(()=>{ typing=false; text=el.value; keep(); tell(); if(dirty()) run(); }));
    },
    unbind(){ if(ta) text=ta.value; ta=null; typing=false; keep(); tell(); if(dirty()) run(); }
  };
}
/* 預覽用:記憶體裡的一張紙,不連任何資料庫 */
function padDemo(){ let r={content:window.PAD_DEMO||'',updated_at:'0',tags:[],seen:''}, n=0; return {get:async()=>r,put:async(s,at,k)=>at===r.updated_at?(r={...r,content:s,updated_at:String(++n),tags:[k]}):null,ack:async v=>r={...r,seen:v}}; }
