/* ═══════════════════════════════════════════════════════════════════════
   九辰後台共用小元件(ui.js)。搭配 static/style.css 使用。
   這裡沒有任何讀寫資料庫的動作,只負責「畫」和「點了通知你」。

   用法速查(全部掛在 window.UI 底下)
   ────────────────────────────────────────────────────────────────
   【回傳一段 HTML 字串的】(直接塞進你的畫面字串裡)
   UI.icon('calendar')                     線條圖示。第二個參數 's' 小、'l' 大。名字清單:UI.icons
   UI.face('林曉晴', '#E8710A', 'l')        圓形頭像(名字第一個字)。顏色可不給
   UI.vars({c:'#E8710A', top:'52px'})      產生「只設變數」的屬性,治療師色與色塊位置都靠它。
                                           例:`<button class="ev"${UI.vars({c:色, top:'52px', h:'26px'})}>`
                                           畫面檔不准自己寫 style=,要用顏色或位置一律走這個
   UI.row('姓名', '<input class="in">', {req:true, hint:'說明', for:'na-name'})   一列表單(左標籤右格子);其他參數看函式上面的說明
   UI.row('電話', '0900-000-000', {text:true})                                   同一種列,右邊是純文字
   UI.chipsHtml({items:[{v:'new',label:'初診'},{v:'return',label:'複診'}], value:'return', id:'na-type'})
                                           標籤鈕(幾選一)。multi:true 可複選。點了會自己換亮,
                                           並在那個容器上發出 'ui:change' 事件(e.detail.value);
                                           也可以每顆給 onclick 字串。讀值:UI.chipValue('#na-type')
   UI.pickHtml({...同 chipsHtml})          收起來的幾選一:一顆鈕顯示現在選的,點了往下展開標籤鈕,選了就收(治療師、代約者)
   UI.modalHtml({...})                     彈窗的 HTML,參數見下;放上畫面用 UI.mount(html)
   UI.empty({icon:'search', title:'找不到', text:'換個關鍵字', btn:{label:'新增病人', onclick:'...'}})
   UI.loading('載入中')

   【彈窗】標題左上、✕ 右上、刪除在左下(紅字)、取消在主按鈕左邊、主按鈕右下且只有一顆
   UI.modalHtml({
     title:'新增預約', sub:'可省略的小字', icon:'calendar', size:'s|m|l'(預設 m), bodyCls:'panes p2|p3|half'(幾張卡橫排、上緣切齊,裡面放 .pane),cls:'at-top'(靠上),
     body:'<div class="rows">…</div>',
     primary:{label:'確認新增', onclick:'submitNewAppt()', id:'可省略'},
     cancel:{label:'取消', onclick:'guardedCloseModal()'},          // 不給就用 close
     danger:{label:'刪除預約', onclick:'deleteAppt(12)'},            // 可省略
     extra:[{label:'列印', onclick:'…', icon:'print'}],              // 可省略,次要按鈕
     close:'guardedCloseModal()'                                     // ✕ 與點背景時執行;預設 closeModal()
   })
   放上畫面:UI.mount(html);關掉:頁面的 closeModal()(只有這一個關窗函式)
   UI.modalHead({title, close, closeText})、UI.modalFoot({primary, extra, cancel:false})   只要標題列/按鈕列(抽屜用)
   UI.timeCells(['09:00',…], {any, on:t=>…, onclick:t=>…})   一排時間格

   【要掛到某個元素上的】(先把容器畫出來,再呼叫;第一個參數可給元素或 '#id')
   const cal = UI.calendar('#na-cal', {
     value:'2026-12-26',                  // 目前選的日期
     mini:false,                          // true=側邊小月曆
     sub: d => '十八',                    // 每一天底下的小字(農曆/節日);回 {text:'聖誕',hot:true} 會變紅
     marks: ds => 3,                      // 回傳真值就在那天右上角點一點(有預約)
     onPick: (ds, date) => {…},           // 點了某天
     onMonth: (y, m) => {…}               // 換月(m 是 0~11)
   });   cal.set('2026-12-30')  cal.get()  cal.redraw()

   const tf = UI.timeField('#na-time-box', {
     groups: SLOT_GROUPS,                 // [{name:'早診',slots:['09:00',…]},…] 照排班格線
     start:'09:00', end:'09:30',
     durations:[30,60,90,120],
     ids:{start:'na-time', end:'na-end'}, // 兩個藏起來的下拉的 id(真正的值在這裡,存檔程式照舊讀這兩個)
     times:TIMES,                         // 「其他時間」列出的全部時間;不給就用 01:00–23:00 每 30 分
     taken:['10:00'],                     // 已有預約的格子(顏色變淡,仍可點)
     onChange: ({start,end,minutes}) => {…}
   });   tf.set('15:00','16:00')  tf.get()

   【提示訊息】全系統只用這一個,不准用 alert
   UI.toast('已儲存')                      成功、失敗、沒填都是同一個位置、同一個樣子(不分顏色)

   【日期格】可以打字、也可以按右邊的鈕在下面展開月曆(生日、初診日期)
   UI.dateHtml({...})                      用法看函式上方的說明;存檔前 UI.datesOk(範圍) 檢查格式

   【其他】
   UI.mount(html)                          把彈窗放進 #modalArea
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ── 線條圖示:24 格、同一種筆畫(粗細在 style.css 的 svg.ic)── */
  const IC = {
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
    users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M2.8 19.5c0-3.4 2.8-5.4 6.2-5.4s6.2 2 6.2 5.4"/><path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.6c2.3.7 3.7 2.4 3.7 4.9"/>',
    phone: '<path d="M6.5 3h3L11 7.5 9 9a12 12 0 0 0 6 6l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5a2 2 0 0 1 2-2z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    chevL: '<path d="M14.5 6l-6 6 6 6"/>',
    chevR: '<path d="M9.5 6l6 6-6 6"/>',
    chevD: '<path d="M6 9.5l6 6 6-6"/>',
    chevU: '<path d="M6 14.5l6-6 6 6"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    arrowR: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/>',
    print: '<path d="M7 8V3h10v5M7 17H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-3"/><path d="M7 14h10v7H7z"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    note: '<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8.5 9h7M8.5 13h4"/>',
    clipboard: '<path d="M9 3.5h6v3H9z"/><path d="M9 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3M8.5 12h7M8.5 16h5"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v4.5h-4.5"/>',
    history: '<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.5h4.5M12 8v4.5l3 1.8"/>',
    logout: '<path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M19 12H9"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    grid: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.5h18M3 15h18M9 4v16M15 4v16"/>',
    list: '<path d="M8.5 6H20M8.5 12H20M8.5 18H20M4 6h.5M4 12h.5M4 18h.5"/>',
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    alert: '<path d="M12 4L2.8 20h18.4z"/><path d="M12 10v4.5M12 17.3v.2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/>',
    cake: '<path d="M4 20h16M5 20v-7h14v7M5 16c1.5 1.2 3.1 1.2 4.7 0s3.1-1.2 4.6 0 3.2 1.2 4.7 0M12 13V9M12 6.2v.3"/>',
    pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6h5"/>',
    hand: '<path d="M8 12V6a1.5 1.5 0 0 1 3 0v5M11 10.5V5a1.5 1.5 0 0 1 3 0v5.5M14 11V6.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 7-6 7-2.5 0-4-1-5.5-3.5L3.5 14a1.5 1.5 0 0 1 2.5-1.6L8 14.5"/>',
    home: '<path d="M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
    wave: '<path d="M4 12h2.5M10 7.5a6.5 6.5 0 0 1 0 9M13.5 5a10 10 0 0 1 0 14M17 2.5a13.5 13.5 0 0 1 0 19"/>',
    dumbbell: '<path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10"/>',
    body: '<circle cx="12" cy="5" r="2.5"/><path d="M12 7.5v7M7 10.5h10M12 14.5L8.5 21M12 14.5l3.5 6.5"/>',
    filter: '<path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    download: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M4 20h16"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    msg: '<path d="M4 5h16v11H9l-5 4z"/>',
    rest: '<circle cx="12" cy="12" r="9"/><path d="M5.7 5.7l12.6 12.6"/>',
    flag: '<path d="M5 21V4M5 5h12l-2.5 4 2.5 4H5"/>'
  };

  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const $ = t => (typeof t === 'string' ? document.querySelector(t) : t);
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const t2m = t => parseInt(t.slice(0, 2), 10) * 60 + parseInt(t.slice(3, 5), 10);
  const m2t = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

  function icon(name, size) {
    return '<svg class="ic' + (size ? ' ' + size : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (IC[name] || IC.info) + '</svg>';
  }
  /* 圖示方塊:每個圖示固定一組三色(左上、中間、右下);中間那色的深色就是線條顏色。沒列到的用 TILE_DEF。全系統的三色表只有這一份。
     字母對 style.css 的粉彩色票:o橘 y黃 g綠 c青 b藍 p紫 r粉 k咖啡米。每組至少一個暖色,跟咖啡色調才搭。
     大小:'s' 24 側邊小卡標題 / 'b' 28 浮起鈕裡 / 不給 32 卡片標題 / 'm' 40 頁面標題、登入頁 / 'l' 56 空白狀態。按鈕裡不放方塊(用 UI.icon) */
  const TILE = { check: 'gcy', calendar: 'obg', rest: 'yrp', plus: 'ygc', clipboard: 'ocg', note: 'ypr', list: 'gbp', clock: 'gbp', history: 'bko', receipt: 'oyg',
    edit: 'pbk', user: 'rog', users: 'bpr', search: 'kcy', alert: 'yro', info: 'kby', print: 'cgy', download: 'pcg', lock: 'kob', phone: 'gcy', body: 'opr', settings: 'bkg' }, TILE_DEF = 'kog';
  function tile(name, size) {
    const t = TILE[name] || TILE_DEF;
    return '<span class="tile ta-' + t[0] + ' tb-' + t[1] + ' td-' + t[2] + (size ? ' ' + size : '') + '" aria-hidden="true">' + icon(name) + '</span>';
  }
  /* 色標籤(只是標示、不能點)。kind=語意,顏色在 style.css 的 .tag.t-* 那一行:
     'new' 初診 / 'return' 回診 / 'proxy' 代約 / 'event' 記事、休診 / 'pain' 疼痛 / 'swell' 腫脹 / 'note' 備註原文(可換行)/ 不給=中性。
     o.color 給了就是實心(幾天前那種,底色由資料決定);o.off=淡掉(數量 0);o.num=後面接一個粗體數字;o.size:'l'=大的(工具列統計,跟標籤鈕同高)。
     'stat'=統計的第一顆(今日/本週/本月),顏色跟著使用者用小圓點挑的 */
  const TAGS = { new: 1, return: 1, proxy: 1, event: 1, pain: 1, swell: 1, note: 1, stat: 1 };
  function tag(text, kind, o) {
    o = o || {};
    return '<span class="tag' + (TAGS[kind] ? ' t-' + kind : '') + (o.color ? ' solid' : '') + (o.off ? ' off' : '') + (o.size ? ' ' + o.size : '') + '"' + (o.color ? vars({ c: o.color }) : '') + '>' + esc(text) + (o.num != null ? '<b>' + esc(o.num) + '</b>' : '') + '</span>';
  }
  /* 只准設變數:{c:'#E8710A', top:'52px'} → style="--c:#E8710A;--top:52px" */
  function vars(o) {
    const s = Object.keys(o || {}).filter(k => o[k] != null && o[k] !== '')
      .map(k => '--' + String(k).replace(/[^a-zA-Z0-9-]/g, '') + ':' + String(o[k]).replace(/[;"<>{}]/g, '')).join(';');
    return s ? ' style="' + s + '"' : '';
  }
  function face(name, color, size) {
    const ch = String(name || '').replace(/^[\s\-–—*·.0-9]+/, '').charAt(0) || '?';
    return '<span class="face' + (size ? ' ' + size : '') + '"' + vars({ c: color }) + ' aria-hidden="true" data-ch="' + esc(ch) + '"></span>';   // 字用樣式畫,不算進按鈕的文字
  }
  /* 一列表單(左標籤、右內容)。全系統的表單列都從這裡出,畫面檔不自己拼 <div class="row">。
     o:{req 必填星號, note 標籤後面的淡字, for 對應輸入格的 id, hint 格子下面的說明, text 右邊是純文字, pre 保留換行,
        lb:true 標籤用 <div class="lb">(右邊不是單一輸入格:標籤鈕、展開鈕…), lbCls 再加的 class(例 'pick'),
        lbHtml 左邊整個自己給(例:排班「早診/點我整段開放」那顆鈕), cls 列的 class, v 右邊那格再加的 class(例 'line')} */
  function row(label, html, o) {
    o = o || {};
    const tagName = o.lb ? 'div' : 'label';
    const left = o.lbHtml != null ? o.lbHtml : '<' + tagName + (o.lb ? ' class="lb' + (o.lbCls ? ' ' + o.lbCls : '') + '"' : (o.for ? ' for="' + esc(o.for) + '"' : '')) + '>' + esc(label) +
      (o.req ? '<i class="req">*</i>' : '') + (o.note ? '<span class="muted">' + esc(o.note) + '</span>' : '') + '</' + tagName + '>';
    return '<div class="row' + (o.cls ? ' ' + o.cls : '') + '">' + left + '<div class="v' + (o.text ? ' txt' : '') + (o.pre ? ' pre' : '') + (o.v ? ' ' + o.v : '') + '">' + html +
      (o.hint ? '<span class="hint">' + esc(o.hint) + '</span>' : '') + '</div></div>';
  }
  /* 一排時間格(選時間、自訂時段、排班、下次見面共用)。times:['09:00',…];
     o:{any 一列幾格跟著寬度排, id, group(放進 data-any,時間元件分開始/結束用), on:t=>是否選中, pressed 帶 aria-pressed,
        dataT 每格帶 data-t, cellId:t=>那一格的 id, onclick:t=>點了要跑的字串} */
  function timeCells(times, o) {
    o = o || {};
    return '<div class="time-cells' + (o.any ? ' any' : '') + '"' + (o.id ? ' id="' + esc(o.id) + '"' : '') + (o.group != null ? ' data-any="' + esc(o.group) + '"' : '') + '>' +
      (times || []).map(function (t) {
        const on = !!(o.on && o.on(t));
        return '<button type="button" class="time-cell' + (on ? ' on' : '') + '"' + (o.cellId ? ' id="' + esc(o.cellId(t)) + '"' : '') + (o.dataT ? ' data-t="' + esc(t) + '"' : '') +
          (o.pressed ? ' aria-pressed="' + on + '"' : '') + (o.onclick ? ' onclick="' + esc(o.onclick(t)) + '"' : '') + '>' + esc(t) + '</button>';
      }).join('') + '</div>';
  }
  function btnHtml(b, cls) {
    if (!b) return '';
    return '<button type="button" class="btn ' + cls + '"' + (b.id ? ' id="' + esc(b.id) + '"' : '') + (b.onclick ? ' onclick="' + esc(b.onclick) + '"' : '') +
(b.title ? ' title="' + esc(b.title) + '"' : '') + '>' + (b.icon ? icon(b.icon) : '') + esc(b.label) + '</button>';
  }
  function empty(o) {
    o = o || {};
    return '<div class="empty">' + tile(o.icon || 'search', 'l') + '<b>' + esc(o.title || '沒有資料') + '</b>' +
      (o.text ? '<span>' + esc(o.text) + '</span>' : '') + (o.btn ? btnHtml(o.btn, o.btn.primary ? 'primary' : '') : '') + '</div>';
  }
  function loading(text) {
    return '<div class="loading"><div class="spin"></div><span>' + esc(text || '載入中') + '</span></div>';
  }

  /* ── 標籤鈕 ──
     一顆:UI.chip({label 或 html, on, onclick, id, v, title, aria, icon, color, hue})(aria=字是代號時給全名)。全系統的標籤鈕都從這裡出來。
     color 給了=有代表色的那一種(前面有圓點);hue:true=跟有代表色的排在一起、自己沒有顏色的(全部、不指定),用品牌咖啡當代表色、沒有圓點 */
  function chip(o) {
    const on = !!o.on, hue = !!(o.color || o.hue);
    return '<button type="button" class="chip' + (hue ? ' hue' : '') + (on ? ' on' : '') + '"' + (o.id ? ' id="' + esc(o.id) + '"' : '') + (o.v != null ? ' data-v="' + esc(o.v) + '"' : '') +
      (o.data ? Object.keys(o.data).map(k => ' data-' + k + '="' + esc(o.data[k]) + '"').join('') : '') +
      ' aria-pressed="' + (on ? 'true' : 'false') + '"' + (o.onclick ? ' onclick="' + esc(o.onclick) + '"' : '') + (o.title ? ' title="' + esc(o.title) + '"' : '') + (o.aria ? ' aria-label="' + esc(o.aria) + '"' : '') + (hue ? vars({ c: o.color || 'var(--brand)' }) : '') + '>' +
      (o.color ? '<i class="dot"></i>' : '') + (o.icon ? icon(o.icon, 's') : '') + (o.html != null ? o.html : esc(o.label)) + '</button>';
  }
  function chipsHtml(o) {
    const val = o.multi ? (o.value || []) : o.value;
    const on = v => (o.multi ? val.indexOf(v) >= 0 : val === v), hue = (o.items || []).some(it => it.color);   // 有一顆有代表色,整排都用有代表色的那一種
    return '<div class="chips' + (o.cls ? ' ' + o.cls : '') + '" data-ui-chips' + (o.multi ? ' data-multi' : '') + (o.keep === false ? ' data-nokeep' : '') +
      (o.id ? ' id="' + esc(o.id) + '"' : '') + ' role="group">' +
      (o.items || []).map(it => chip({ v: it.v, on: on(it.v), onclick: it.onclick, title: it.title, color: it.color, hue: hue, icon: it.icon, label: it.label })).join('') + '</div>';
  }
  /* 收起來的幾選一:平常只有一顆鈕顯示現在選的那個(含代表色圓點),點了在那一列下面展開全部標籤鈕,選了就收起來。
     跟「時間」「治療部位」同一種「點了往下展開」。參數跟 chipsHtml 一樣(id 會放在裡面那排標籤鈕上,照舊聽 ui:change)。
     UI.pickHtml({id:'na-th-chips', value:'3', items:[{v:'',label:'不指定'},{v:'3',label:'王小明',color:'#E8710A'}]}) */
  function pickHtml(o) {
    const cur = (o.items || []).filter(it => String(it.v) === String(o.value == null ? '' : o.value))[0] || (o.items || [])[0] || { label: '' };
    return '<div class="pick" data-ui-pick><button type="button" class="strip pick-btn" aria-haspopup="true" aria-expanded="false">' +
      '<i class="dot"' + (cur.color ? vars({ c: cur.color }) : ' hidden') + '></i><b class="grow">' + esc(cur.label) + '</b><span class="vh">▾</span>' + icon('chevD') + '</button>' +
      '<div class="subform gone">' + chipsHtml(o) + '</div></div>';
  }
  function pickSync(box, open) {
    const btn = box.querySelector('.pick-btn'), sub = box.querySelector('.subform'), on = box.querySelector('.chip.on'), dot = btn.querySelector('.dot');
    if (on) {
      btn.querySelector('b').textContent = on.textContent;
      const d = on.querySelector('.dot'); dot.hidden = !d; if (d) dot.style.cssText = on.style.cssText;   // 代表色掛在標籤鈕上
    }
    sub.classList.toggle('gone', !open); btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && sub.scrollIntoView) sub.scrollIntoView({ block: 'nearest' });
  }
  document.addEventListener('click', function (ev) {
    const btn = ev.target.closest && ev.target.closest('[data-ui-pick]>.pick-btn'); if (!btn) return;
    pickSync(btn.parentNode, btn.getAttribute('aria-expanded') !== 'true');
  });
  document.addEventListener('ui:change', function (ev) {              // 選了一顆:鈕上的字跟著換,收起來
    const box = ev.target.closest && ev.target.closest('[data-ui-pick]'); if (box) pickSync(box, false);
  });
  /* 展開清單鈕:收起來是一顆鈕,點了在下面浮出一張清單(用 .drop/.drop-i,跟搜尋結果同一種清單)。
     o:{label,icon,tile(前面放圖示方塊),color,iconOnly,title,aria,end(清單靠右對齊),cls,id,items:[{label,note,icon,color,on,onclick,id,cls} 或 {sep:true}(分隔線)或 {head:'群組小標'}]}
     點外面、選了一項、按 Esc 都會收起;上下鍵在清單裡移動 */
  function menuHtml(o) {
    const lab = o.aria || o.title || o.label || '';
    return '<div class="menu' + (o.end ? ' end' : '') + (o.cls ? ' ' + o.cls : '') + '" data-ui-menu' + (o.id ? ' id="' + esc(o.id) + '"' : '') + '>' +
      '<button type="button" class="' + (o.iconOnly ? 'ibtn box' : 'btn') + '" aria-haspopup="true" aria-expanded="false"' + (o.title ? ' title="' + esc(o.title) + '"' : '') + (lab ? ' aria-label="' + esc(lab) + '"' : '') + (o.color ? vars({ c: o.color }) : '') + '>' +
      (o.color ? '<i class="dot"></i>' : '') + (o.tile ? tile(o.tile, 'b') : '') + (o.icon ? icon(o.icon) : '') + (o.iconOnly ? '' : esc(o.label) + icon('chevD', 's')) + '</button>' +
      '<div class="drop" role="menu" hidden>' + (o.items || []).map(function (it) {
        if (it.sep) return '<hr>';
        if (it.head) return '<div class="drop-h">' + esc(it.head) + '</div>';
        return '<button type="button" role="menuitem" class="drop-i' + (it.on ? ' on' : '') + (it.cls ? ' ' + it.cls : '') + '"' + (it.id ? ' id="' + esc(it.id) + '"' : '') + (it.onclick ? ' onclick="' + esc(it.onclick) + '"' : '') + (it.color ? vars({ c: it.color }) : '') + '>' +
          (it.color ? '<i class="dot"></i>' : '') + (it.icon ? icon(it.icon) : '') + (it.html != null ? it.html : '<span>' + esc(it.label) + (it.note ? '<small>' + esc(it.note) + '</small>' : '') + '</span>') + '</button>';
      }).join('') + '</div></div>';
  }
  function menuClose(except) {
    let n = 0;
    document.querySelectorAll('[data-ui-menu]>.drop:not([hidden])').forEach(function (d) {
      if (d === except) return; d.hidden = true; d.previousElementSibling.setAttribute('aria-expanded', 'false'); n++;
    });
    return n;
  }
  document.addEventListener('click', function (ev) {
    const btn = ev.target.closest && ev.target.closest('[data-ui-menu]>button');
    const d = btn && btn.nextElementSibling;
    menuClose(d);
    if (d) { d.hidden = !d.hidden; btn.setAttribute('aria-expanded', d.hidden ? 'false' : 'true'); }
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
    const box = ev.target.closest && ev.target.closest('[data-ui-menu]'); if (!box) return;
    const d = box.querySelector('.drop'); if (d.hidden) return;
    const its = [].slice.call(d.querySelectorAll('.drop-i')), i = its.indexOf(document.activeElement);
    const nx = its[(i + (ev.key === 'ArrowDown' ? 1 : -1) + its.length) % its.length] || its[0];
    if (nx) { nx.focus(); ev.preventDefault(); }
  });
  /* 請假標籤怎麼寫(電腦、手機同一套;純顯示,不碰資料)。把請假拆成 30 分一格,跟每一診的格子比:
     1. 三診的格子全部蓋到 → 「整天」(中午、收尾多蓋的不另外寫,整天已經包含)
     2. 蓋到的格子剛好等於某一診或某幾診的全部格子,沒有多也沒有少 → 寫診名(「早診」「早診、晚診」)
     3. 其他(多出一段、或某一診只蓋到一部分)→ 一律寫實際時間「09:00–14:00」,不連續的幾段用「、」隔開
     o={who:誰,name:名稱,spans:[[開始分,結束分]…已接好],shifts:[[診名,[每格開始時間…]]…]} */
  function leaveText(o) {
    const tMin = t => { const p = t.split(':').map(Number); return p[0] * 60 + p[1]; };
    const minT = x => String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
    const cells = new Set(); o.spans.forEach(s => { for (let m = s[0]; m < s[1]; m += 30) cells.add(m); });
    const full = o.shifts.filter(sh => sh[1].length && sh[1].every(t => cells.has(tMin(t))));
    const exact = full.length && full.reduce((n, sh) => n + sh[1].length, 0) === cells.size;
    const when = full.length && full.length === o.shifts.length ? '整天' : exact ? full.map(x => x[0]).join('、') : o.spans.map(s => minT(s[0]) + '–' + minT(s[1])).join('、') + ' ';
    return (o.who ? o.who + ' ' : '') + when + o.name;
  }
  function chipValue(t) {
    const el = $(t); if (!el) return null;
    const on = Array.prototype.map.call(el.querySelectorAll('.chip.on'), b => b.dataset.v);
    return el.hasAttribute('data-multi') ? on : (on[0] == null ? null : on[0]);
  }
  function setChip(t, v) {
    const el = $(t); if (!el) return;
    const multi = el.hasAttribute('data-multi');
    el.querySelectorAll('.chip').forEach(b => {
      const on = multi ? (v || []).map(String).indexOf(b.dataset.v) >= 0 : String(v) === b.dataset.v;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const pk = el.closest('[data-ui-pick]'); if (pk) pickSync(pk, false);
  }
  /* 全站只裝一次:點到 data-ui-chips 裡的標籤鈕就換亮,並發 ui:change */
  document.addEventListener('click', function (ev) {
    const b = ev.target.closest && ev.target.closest('[data-ui-chips] .chip'); if (!b) return;
    const box = b.closest('[data-ui-chips]');
    if (box.hasAttribute('data-multi')) b.classList.toggle('on');
    else {
      const was = b.classList.contains('on');
      box.querySelectorAll('.chip.on').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
      if (!(was && box.hasAttribute('data-nokeep'))) b.classList.add('on');   // 預設:單選一定留一顆;keep:false 才可以點掉
    }
    b.setAttribute('aria-pressed', b.classList.contains('on') ? 'true' : 'false');
    box.dispatchEvent(new CustomEvent('ui:change', { bubbles: true, detail: { value: chipValue(box), picked: b.dataset.v } }));
  });

  /* ── 彈窗 ── */
  /* 標題列(標題左上、✕ 右上)與按鈕列(刪除左下、次要、取消、主按鈕右下):彈窗用,從右邊滑出來的抽屜(收據)也用同一份。
     modalHead 的 o:{title, sub, head(標題右邊多放的東西), close, closeText:true(✕ 上面多蓋一層看不到的「關閉」兩個字,舊考卷認字用)} */
  function modalHead(o) {
    const close = o.close || 'closeModal()';   // 關窗只有一個函式:頁面的 closeModal()(view-shell.js;關掉後會補上開窗期間錯過的同步)
    return '<div class="modal-h"><h2 class="modal-title">' + esc(o.title || '') + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</h2>' +
      (o.head || '') + '<button type="button" class="ibtn" title="關閉" aria-label="關閉" onclick="' + esc(close) + '">' + (o.closeText ? '<span class="vh cover">關閉</span>' : '') + icon('x') + '</button></div>';
  }
  function modalFoot(o) {
    const cancel = o.cancel === false ? null : Object.assign({ label: '取消', onclick: o.close || 'closeModal()' }, o.cancel || {});
    return (o.primary || o.danger || cancel || (o.extra && o.extra.length))
      ? '<div class="modal-f modal-btns">' + btnHtml(o.danger, 'danger mBtn') + '<span class="sp"></span>' + (o.extra || []).map(b => btnHtml(b, '')).join('') +
        btnHtml(cancel, 'quiet') + btnHtml(o.primary, 'primary mBtn') + '</div>' : '';
  }
  function modalHtml(o) {
    const close = o.close || 'closeModal()';
    /* 點彈窗外面=關。多格的彈窗沒有外殼,卡與卡之間的空隙點到的是 .modal 本身,也算外面 */
    return '<div class="modal-bg" data-ui-modal onmousedown="this._d=(event.target===this||event.target===this.firstElementChild)" onclick="if((event.target===this||event.target===this.firstElementChild)&&this._d){' + esc(close) + '}">' +
      '<div class="modal' + (o.size && o.size !== 'm' ? ' ' + o.size : '') + (o.cls ? ' ' + o.cls : '') + '" role="dialog" aria-modal="true">' +
      modalHead(o) + '<div class="modal-b' + (o.bodyCls ? ' ' + o.bodyCls : '') + '">' + (o.body || '') + '</div>' + modalFoot(o) + '</div></div>';
  }
  function modalArea() {
    let a = document.getElementById('modalArea');
    if (!a) { a = document.createElement('div'); a.id = 'modalArea'; document.body.appendChild(a); }
    return a;
  }
  /* 把彈窗的 HTML 放進 #modalArea,回傳那張彈窗 */
  function mount(html) { const a = modalArea(); a.innerHTML = html; return a.querySelector('.modal'); }
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    if (cfm) { confirmClose(); ev.stopPropagation(); return; }
    { const md = document.querySelector('[data-ui-menu]>.drop:not([hidden])'); if (md) { const mb = md.previousElementSibling; menuClose(); mb.focus(); ev.stopPropagation(); return; } }
    const pop = document.querySelector('.time-pop:not([hidden])');
    if (pop) { pop.hidden = true; const b = pop.parentNode.querySelector('.time-btn'); if (b) b.setAttribute('aria-expanded', 'false'); ev.stopPropagation(); return; }
    /* 小卡、當日名單:按 Esc 就關(按它自己的 ✕,跟用滑鼠關一樣) */
    const card = document.querySelector('#apptPop,#dayPopover');
    if (card) { const x = card.querySelector('[title="關閉"]'); if (x) x.click(); else card.remove(); return; }
    /* 只是給人看、沒有可以填的格子的彈窗(詳情、問卷):Esc 等於按 ✕。
       有格子的表單不動:基準版按 Esc 不會關表單,免得填到一半被一個鍵清掉 */
    const m = document.querySelector('#modalArea .modal');
    if (m && !m.querySelector('input:not([type=hidden]):not([type=button]),textarea,select:not([hidden])')) { const x = m.querySelector('.modal-h [title="關閉"]'); if (x) x.click(); }
  });

  /* ── 防連點兩下 ──
     點一下跳出彈窗或小卡之後,手一抖的第二下會剛好落在新跳出來的東西上(月曆的某一天、確認鈕…),
     不知不覺改了日期甚至多存一筆。所以新東西出現之後:
       · 它還在滑進來的那 0.24 秒(MOVING,跟 style.css 的 rise 動畫一樣長),落在「打開它的那一下」同一個位置的點擊不算;
       · 0.4 秒內(WIN)瀏覽器判定是「連點兩下」的那一下也不算。
     人不可能在東西還沒停好之前就故意去點同一個位置,所以正常操作不會變慢。 */
  (function () {
    const WIN = 400, MOVING = 240, NEAR = 12;
    let last = null, opened = 0, at = null, fresh = null, eat = 0;
    const pos = e => ({ x: e.clientX, y: e.clientY, t: Date.now() });
    function swallow(e) {
      if (!fresh || !e.isTrusted && !e.clientX && !e.clientY) return false;
      if (Date.now() - opened > WIN) { fresh = null; return false; }
      if (!document.contains(fresh) || !(e.target instanceof Node) || !fresh.contains(e.target)) return false;
      const near = at && Math.abs(e.clientX - at.x) <= NEAR && Math.abs(e.clientY - at.y) <= NEAR;
      return e.detail > 1 || (near && Date.now() - opened <= MOVING);
    }
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick'].forEach(type =>
      document.addEventListener(type, function (e) {
        const down = type === 'pointerdown' || type === 'mousedown';
        /* 按下去那一刻被擋掉的,放開和「點到了」也一起擋(按久一點才放開也一樣) */
        if (swallow(e) || (!down && eat && Date.now() - eat < 1500)) {
          if (down) eat = Date.now(); else if (type === 'click') eat = 0;
          e.stopImmediatePropagation(); e.preventDefault(); return;
        }
        if (down) { last = pos(e); eat = 0; }
      }, true));
    const isNew = n => n.nodeType === 1 && (n.matches('.modal-bg,.modal,.pop,.sheet,.sheet-bg') || n.id === 'trkModal' || n.id === 'trkPop');
    function watch() {
      new MutationObserver(list => {
        for (const m of list) {
          const add = [...m.addedNodes].find(isNew); if (!add) continue;
          if ([...m.removedNodes].some(isNew) && fresh && Date.now() - opened < WIN) { fresh = add; continue; }   // 同一張表自己重畫:沿用原本的時間
          if ([...m.removedNodes].some(isNew) && !(last && Date.now() - last.t < 250)) continue;                  // 表單自己重畫(不是剛點開的)
          if (!last || Date.now() - last.t > 600) continue;                                                       // 不是滑鼠點開的(程式自己開的)
          fresh = add; opened = Date.now(); at = last;
        }
      }).observe(document.body, { childList: true, subtree: true });
    }
    if (document.body) watch(); else document.addEventListener('DOMContentLoaded', watch);
  })();

  /* ── 月曆 ── */
  function calendar(target, o) {
    const el = $(target); o = o || {};
    const today = ymd(o.today || new Date());
    let value = o.value || null;
    const base = value ? new Date(value + 'T00:00:00') : new Date(today + 'T00:00:00');
    let y = base.getFullYear(), m = base.getMonth();
    /* 標題可以點(o.jump!==false):日期格 →(點標題)→ 月份格(‹ › 換年)→(再點標題)→ 年份格(十二年一頁,‹ › 翻頁);點月/年就往回一層。
       三層都畫在同一塊格子區,高度記住日期格的高度,不會跳 */
    let mode = 'd', yp = 0;
    const tnow = new Date(today + 'T00:00:00');
    function drawBig() {
      const g = el.querySelector('.cal-g'); if (g && !g.classList.contains('big')) el.style.setProperty('--cal-gh', g.offsetHeight + 'px');
      const isM = mode === 'm', lab = isM ? ['上一年', '下一年'] : ['前十二年', '後十二年'];
      const nav = '<button type="button" class="ibtn s box" data-nav="-1" title="' + lab[0] + '">' + icon('chevL') + '</button>', nav2 = '<button type="button" class="ibtn s box" data-nav="1" title="' + lab[1] + '">' + icon('chevR') + '</button>';
      const title = isM ? '<button type="button" class="cal-t" data-up title="選年份"><b>' + y + ' 年</b>' + icon('chevD', 's') + '</button>' : '<span class="cal-t"><b>' + yp + ' – ' + (yp + 11) + '</b></span>';
      let h = '<div class="cal' + (o.mini ? ' mini' : '') + '"><div class="cal-h">' + (o.mini ? title + nav + nav2 : nav + title + nav2) + '</div><div class="cal-g big">';
      for (let i = 0; i < 12; i++) {
        const v = isM ? i : yp + i, on = isM ? i === m : v === y, td = isM ? (y === tnow.getFullYear() && i === tnow.getMonth()) : v === tnow.getFullYear();
        h += '<button type="button" class="cal-d' + (on ? ' on' : '') + (td ? ' today' : '') + '" data-' + (isM ? 'm' : 'y') + '="' + v + '">' + (isM ? (i + 1) + ' 月' : v) + '</button>';
      }
      el.innerHTML = h + '</div>' + (o.foot ? '<div class="cal-f">' + o.foot + '</div>' : '') + '</div>';
    }
    function draw() {
      if (mode !== 'd') return drawBig();
      const first = new Date(y, m, 1), n = new Date(y, m + 1, 0).getDate(), lead = first.getDay();
      const nav = '<button type="button" class="ibtn s box" data-nav="-1" title="上個月"><span class="vh cover">‹</span>' + icon('chevL') + '</button>';
      const nav2 = '<button type="button" class="ibtn s box" data-nav="1" title="下個月"><span class="vh cover">›</span>' + icon('chevR') + '</button>';
      const title = o.jump === false ? '<b>' + y + ' 年 ' + (m + 1) + ' 月</b>' : '<button type="button" class="cal-t" data-up title="選年月"><b>' + y + ' 年 ' + (m + 1) + ' 月</b>' + icon('chevD', 's') + '</button>';
      let h = '<div class="cal' + (o.mini ? ' mini' : '') + '"><div class="cal-h">' + (o.mini ? title + nav + nav2 : nav + title + nav2) + '</div><div class="cal-g">';
      h += WEEK.map(w => '<span class="cal-w">' + w + '</span>').join('');
      for (let i = 0; i < lead; i++) h += '<span class="cal-d out"></span>';
      for (let d = 1; d <= n; d++) {
        const dt = new Date(y, m, d), ds = ymd(dt);
        let sub = o.sub ? o.sub(dt) : null; if (typeof sub === 'string') sub = { text: sub };
        const off = o.disabled && o.disabled(ds);
        const cls = ['cal-d', dt.getDay() === 0 ? 'sun' : '', ds === today ? 'today' : '', ds === value ? 'on' : '', sub && sub.hot ? 'hot' : '', off ? 'off' : ''].filter(Boolean).join(' ');
        h += '<button type="button" class="' + cls + '" data-d="' + ds + '"' + (off ? ' disabled' : '') + (ds === value ? ' aria-pressed="true"' : '') + '>' + d +
          (sub && sub.pre ? '<small class="vh">' + esc(sub.pre) + '</small>' : '') + (sub && sub.text ? '<small>' + esc(sub.text) + '</small>' : '') + (o.marks && o.marks(ds) ? '<i></i>' : '') + '</button>';
      }
      h += '</div>' + (o.foot ? '<div class="cal-f">' + o.foot + '</div>' : '') + '</div>';
      el.innerHTML = h;
    }
    el.addEventListener('click', function (ev) {
      const nv = ev.target.closest('[data-nav]'), up = ev.target.closest('[data-up]'), pm = ev.target.closest('[data-m]'), py = ev.target.closest('[data-y]');
      if (up) { if (mode === 'd') mode = 'm'; else { mode = 'y'; yp = y - 4; } draw(); return; }
      if (pm) { m = +pm.dataset.m; mode = 'd'; draw(); if (o.onMonth) o.onMonth(y, m); return; }
      if (py) { y = +py.dataset.y; mode = 'm'; draw(); return; }
      if (nv && mode === 'm') { y += +nv.dataset.nav; draw(); return; }
      if (nv && mode === 'y') { yp += 12 * +nv.dataset.nav; draw(); return; }
      if (nv) { m += +nv.dataset.nav; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } draw(); if (o.onMonth) o.onMonth(y, m); return; }
      const d = ev.target.closest('.cal-d[data-d]');
      if (d && !d.disabled) { value = d.dataset.d; draw(); if (o.onPick) o.onPick(value, new Date(value + 'T00:00:00')); }
    });
    draw();
    return {
      el: el, get: () => value, redraw: draw,
      set: function (ds) { mode = 'd'; value = ds; if (ds) { const d = new Date(ds + 'T00:00:00'); y = d.getFullYear(); m = d.getMonth(); } draw(); },
      show: function (yy, mm) { mode = 'd'; y = yy; m = mm; draw(); }
    };
  }

  /* ── 時間元件 ── */
  function timeField(target, o) {
    const el = $(target); o = o || {};
    const step = o.step || 30;
    const durs = o.durations || [30, 60, 90, 120];
    const groups = o.groups || [];
    const ids = o.ids || {};
    let times = o.times; if (!times) { times = []; for (let t = 60; t <= 23 * 60; t += step) times.push(m2t(t)); }
    const ends = times.map(t => m2t(t2m(t) + step));
    const start0 = o.start || (groups[0] && groups[0].slots[0]) || '09:00';
    const end0 = o.end || m2t(t2m(start0) + durs[0]);
    let taken = o.taken || [];
    const opt = (l, sel) => l.map(t => '<option value="' + t + '"' + (t === sel ? ' selected' : '') + '>' + t + '</option>').join('');
    const cells = (l, k) => timeCells(l, { any: true, group: k, dataT: true });

    el.innerHTML = '<div class="time"><div class="time-line">' +
      '<button type="button" class="time-btn" aria-haspopup="true" aria-expanded="false"><span></span><span class="vh">▾</span>' + icon('chevD') + '</button>' +
      '<div class="chips" data-dur>' + durs.map(d => chip({ label: d + '分', data: { m: d } })).join('') + '</div></div>' +
      '<div class="time-pop" hidden><div class="time-grid">' +
      groups.map(g => '<span class="time-grp">' + esc(g.name) + '</span>' + timeCells(g.slots, { dataT: true })).join('') +
      '</div><div class="time-foot"><span data-note></span><button type="button" class="time-other">其他時間</button></div></div>' +
      '<div class="time-raw" hidden><span class="time-grp">開始</span><input type="button" class="time-cell on" tabindex="-1" data-sv aria-label="開始時間">' + cells(times, 's') +
      '<span class="time-grp">結束</span><input type="button" class="time-cell on" tabindex="-1" data-ev aria-label="結束時間">' + cells(ends, 'e') + '</div>' +
      '<select hidden tabindex="-1" data-s' + (ids.start ? ' id="' + esc(ids.start) + '"' : '') + '>' + opt(times, start0) + '</select>' +
      '<select hidden tabindex="-1" data-e' + (ids.end ? ' id="' + esc(ids.end) + '"' : '') + '>' + opt(ends, end0) + '</select></div>';
    const btn = el.querySelector('.time-btn'), pop = el.querySelector('.time-pop'), raw = el.querySelector('.time-raw');
    const sSel = el.querySelector('[data-s]'), eSel = el.querySelector('[data-e]');
    const has = (sel, v) => Array.prototype.some.call(sel.options, x => x.value === v);

    /* 畫面照兩個下拉現在的值重畫(別的程式直接改了下拉的值之後,叫 tf.pull() 就會跟上)*/
    function sync(fire) {
      const start = sSel.value, end = eSel.value, mins = t2m(end) - t2m(start);
      btn.firstChild.textContent = start + ' – ' + end;
      el.querySelector('[data-sv]').value = start; el.querySelector('[data-ev]').value = end;
      el.querySelectorAll('[data-dur] .chip').forEach(c => { const on = +c.dataset.m === mins; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      el.querySelectorAll('.time-grid .time-cell,[data-any=s] .time-cell').forEach(c => { c.classList.toggle('on', c.dataset.t === start); c.classList.toggle('taken', taken.indexOf(c.dataset.t) >= 0 && c.dataset.t !== start); });
      el.querySelectorAll('[data-any=e] .time-cell').forEach(c => c.classList.toggle('on', c.dataset.t === end));
      el.querySelector('[data-note]').textContent = o.note || (taken.length ? '字比較淡的格子已經有預約,仍然可以約' : '');
      if (fire && o.onChange) o.onChange({ start: start, end: end, minutes: mins });
    }
    function show(on) {
      pop.hidden = !on; btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    }
    /* 其他時間打開時:兩塊時間格各自捲到現在選的那一格,整塊捲進畫面(不用自己往下找) */
    function showRaw(on) {
      raw.hidden = !on; if (!on) return;
      raw.querySelectorAll('.time-cells').forEach(c => { const x = c.querySelector('.on'); if (x) c.scrollTop = x.offsetTop - c.offsetTop - c.clientHeight / 2 + x.offsetHeight / 2; });
      if (raw.scrollIntoView) raw.scrollIntoView({ block: 'nearest' });
    }
    /* 換開始時間:原本選的長度保留(至少 30 分) */
    function setStart(t) {
      if (!has(sSel, t)) return false;
      const dur = Math.max(step, t2m(eSel.value) - t2m(sSel.value));
      let end = m2t(t2m(t) + dur); if (!has(eSel, end)) end = m2t(t2m(t) + step);
      sSel.value = t; eSel.value = end; sync(true); return true;
    }
    function setDur(n) { const t = m2t(t2m(sSel.value) + n); if (!has(eSel, t)) return; eSel.value = t; sync(true); }

    btn.addEventListener('click', () => show(pop.hidden));
    el.addEventListener('click', function (ev) {
      const c = ev.target.closest('.time-cell');
      if (c && c.closest('[data-any=s]')) { sSel.value = c.dataset.t; if (eSel.value <= sSel.value) eSel.value = m2t(t2m(sSel.value) + step); sync(true); return; }   // 其他時間的開始:只在結束不晚於開始時才往後推
      if (c && c.closest('[data-any=e]')) { eSel.value = c.dataset.t; sync(true); return; }
      if (c) { if (setStart(c.dataset.t)) show(false); return; }
      const d = ev.target.closest('[data-dur] .chip'); if (d) { setDur(+d.dataset.m); return; }
      if (ev.target.closest('.time-other')) { showRaw(raw.hidden); show(false); }
    });
    document.addEventListener('mousedown', function out(ev) {
      if (!document.body.contains(el)) { document.removeEventListener('mousedown', out); return; }
      if (!pop.hidden && !pop.contains(ev.target) && !btn.contains(ev.target)) show(false);
    });
    sync(false);
    if (o.open) show(true);
    return {
      el: el, get: () => ({ start: sSel.value, end: eSel.value, minutes: t2m(eSel.value) - t2m(sSel.value) }),
      set: function (s, e, fire) { if (has(sSel, s)) sSel.value = s; if (e && has(eSel, e)) eSel.value = e; sync(!!fire); },
      pull: () => sync(false), setStart: setStart, setDur: setDur,
      setTaken: function (a) { taken = a || []; sync(false); },
      open: () => show(true), close: () => show(false), toggle: () => show(pop.hidden),
      showOther: on => { showRaw(on == null ? raw.hidden : !!on); show(false); }
    };
  }

  /* ── 日期格(生日、初診日期)── 可以直接打字(1988-08-08、1988/8/8、19880808),也可以按右邊的鈕開月曆;
     真正的值(YYYY-MM-DD 或空白)放在 id 那個藏起來的格子,看得到的那格 id 是「id-t」。
     UI.dateHtml({id:'np-birthday', value:'1988-08-08'})  存檔前用 UI.datesOk() 檢查有沒有打錯的日期 */
  function parseDate(s) {
    const m = String(s || '').trim().match(/^(\d{4})\D(\d{1,2})\D(\d{1,2})$/) || String(s || '').trim().match(/^(\d{4})(\d\d)(\d\d)$/); if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return +m[1] >= 1900 && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? ymd(d) : null;
  }
  function dateHtml(o) {
    const v = o.value || '';
    return '<div class="date-f"><input class="in" type="text" inputmode="numeric" autocomplete="off" maxlength="10" id="' + esc(o.id) + '-t" placeholder="' + esc(o.ph || '例：1988-08-08') + '" value="' + esc(v) + '">' +
      '<input type="hidden" id="' + esc(o.id) + '" value="' + esc(v) + '"><button type="button" class="ibtn box" data-date-open title="開月曆" aria-label="開月曆">' + icon('calendar') + '</button><div class="date-pop" hidden></div></div>';
  }
  function dateSet(f, ds) { f.querySelector('input[type=hidden]').value = ds || ''; const t = f.querySelector('.in'); t.value = ds || ''; t.classList.remove('bad'); }
  function dateOpen(f) {
    const pop = f.querySelector('.date-pop'), on = pop.hidden;
    document.querySelectorAll('.date-pop').forEach(p => { p.hidden = true; });
    if (!on) return;
    const v = parseDate(f.querySelector('input[type=hidden]').value), b = v ? new Date(v + 'T00:00:00') : new Date();
    pop.innerHTML = '<div></div>';   // 【保留·入口已拿掉】榮軒 2026-12-26:生日、初診日期月曆上面那排「前10年/前1年/後1年/後10年」拿掉,改用月曆自己的標題跳年月(跟別處同一種);裝回來的做法:工作區/第5段/備份/第7輪n前/ui.js 的 dateOpen 有原本那一排
    calendar(pop.lastChild, { value: v, onPick: ds => { dateSet(f, ds); pop.hidden = true; } });
    pop.hidden = false; pop.scrollIntoView({ block: 'nearest' });
  }
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-date-open]'); if (b) dateOpen(b.closest('.date-f')); });
  ['input', 'focusout'].forEach(k => document.addEventListener(k, ev => {
    const t = ev.target, f = t.closest && t.matches('.date-f>.in') && t.closest('.date-f'); if (!f) return;
    const hid = f.querySelector('input[type=hidden]'); if (k === 'focusout' && t.value === hid.value) return;   // 沒改過的原樣留著
    const ds = parseDate(t.value), bad = !ds && !!t.value.trim();
    hid.value = ds || '';
    if (k === 'focusout') { if (ds) t.value = ds; t.classList.toggle('bad', bad); } else if (!bad) t.classList.remove('bad');
  }));
  function datesOk() {
    const bad = document.querySelector('#modalArea .date-f>.in.bad'); if (!bad) return true;
    toast('日期格式不對，請打成 1988-08-08 這樣'); bad.focus(); return false;
  }

  /* ── 提示訊息 ── */
  /* 提示條(全系統只有這一條;新的會取代舊的):畫面下方一句話,2.5 秒自己消失。只是告知、不用人回應的都用它(已刪除、已儲存、哪裡沒填、失敗原因…)。
     要人看一眼再決定下一步的(預約存好了)用下面的確認卡 */
  function toast(msg, kind, ms) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    const off = () => { t.classList.remove('show'); clearTimeout(toast._t); };
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(off, ms || 2500);
    return t;
  }
  /* ── 確認卡 ── 預約存好之後,跳在螢幕正中間、疊在表單上面的小卡(就是一張 s 號的彈窗);表單先不關,等這張卡關掉才一起關。
     UI.confirmCard({title:'預約已新增', text:'已約好 …', action:{label:'看這一天', run:fn}, ms:8000, onClose:fn})
     出錯、一定要人看到的:UI.confirmCard({title:'更新失敗，沒能還原', text:'…', sticky:true, icon:'alert'})(不會自己消失;頁面程式用 showToast(字,{sticky:true,title}))
       · 卡還在的時候,底下的表單和整個頁面都鎖住(inert:點不到、Tab 不進去、Enter 送不出去),免得同一筆被存兩次;鍵盤焦點放在主按鈕上
       · 主按鈕 → 關卡、onClose()、再 action.run();「關閉」/ ✕ / Esc / 點卡片外面 / 時間到 → 關卡、onClose() */
  let cfm = null;
  function confirmClose(act) {
    const c = cfm; if (!c) return; cfm = null;
    clearTimeout(c.t); c.el.remove(); c.locked.forEach(x => { x.inert = false; });
    if (c.o.onClose) c.o.onClose();
    if (act && c.o.action) c.o.action.run();
  }
  function confirmCard(o) {
    confirmClose();
    const w = document.createElement('div');
    w.innerHTML = modalHtml({ title: o.title, size: 's', close: 'UI.confirmClose()', cancel: false,
      body: '<div class="line nowrap">' + tile(o.icon || 'check', 'm') + '<p class="grow">' + esc(o.text) + '</p></div>',
      extra: [{ label: '關閉', onclick: 'UI.confirmClose()' }], primary: o.action ? { label: o.action.label, onclick: 'UI.confirmClose(1)' } : null });
    const el = w.firstElementChild; el.id = 'confirmCard';
    const locked = [...document.body.children].filter(x => !x.inert); locked.forEach(x => { x.inert = true; });
    document.body.appendChild(el);
    cfm = { el: el, o: o, locked: locked, t: o.sticky ? 0 : setTimeout(confirmClose, o.ms || 8000) };   // sticky:不會自己消失(出錯要人看到的那種)
    el.addEventListener('keydown', ev => {   // Tab 只在這張卡的幾顆鈕之間繞
      if (ev.key !== 'Tab') return; const bs = [...el.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
      ev.preventDefault(); bs[(i + (ev.shiftKey ? -1 : 1) + bs.length) % bs.length].focus();
    });
    const b = el.querySelector('.modal-btns .btn.primary') || el.querySelector('.modal-btns .btn'); if (b) b.focus();
    return el;
  }
  /* 存好後確認條上的字。rows=資料庫存完回傳的那幾格(同一筆預約的每 30 分一格);who=治療師名字
     → 「已約好 陳美麗 3/17（三）15:00–16:00 劉恕愷」;修改 →「已更新 …」。回傳 {text,date,id,th}(id=最早那一格) */
  function savedText(o) {
    const rows = (o.rows || []).filter(r => r && r.status !== 'cancelled' && r.appointment_date && r.appointment_time).sort((a, b) => (a.appointment_date + a.appointment_time).localeCompare(b.appointment_date + b.appointment_time));
    if (!rows.length) return null;
    const a = rows[0], z = rows[rows.length - 1], d = new Date(a.appointment_date + 'T00:00:00'), hm = t => t.slice(0, 5);
    const end = (function (t) { const p = t.split(':').map(Number), m = p[0] * 60 + p[1] + 30; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); })(hm(z.appointment_time));
    return { text: (o.edit ? '已更新 ' : '已約好 ') + (a.patient_name || '') + ' ' + (d.getMonth() + 1) + '/' + d.getDate() + '（' + '日一二三四五六'[d.getDay()] + '）' + hm(a.appointment_time) + '–' + end + (o.who ? ' ' + o.who : ''), date: a.appointment_date, id: a.id, th: a.therapist_id };
  }

  /* 量這台電腦的捲軸佔多寬,寫進 --sbw(病人頁右欄靠它讓內容右緣跟上方列切齊) */
  (function () {
    const d = document.createElement('div'); d.className = 'main scroll'; d.style.cssText = 'position:absolute;top:-99px;width:60px;height:60px;margin:0';
    (document.body || document.documentElement).appendChild(d);
    document.documentElement.style.setProperty('--sbw', (d.offsetWidth - d.clientWidth) + 'px'); d.remove();
  })();

  window.UI = {
    icons: Object.keys(IC), esc: esc,
    icon: icon, tile: tile, face: face, vars: vars, row: row, empty: empty, loading: loading,
    chip: chip, tag: tag, menuHtml: menuHtml, menuClose: menuClose, chipsHtml: chipsHtml, pickHtml: pickHtml, leaveText: leaveText, chipValue: chipValue, setChip: setChip,
    modalHtml: modalHtml, modalHead: modalHead, modalFoot: modalFoot, timeCells: timeCells,
    calendar: calendar, timeField: timeField,
    dateHtml: dateHtml, datesOk: datesOk,
    toast: toast, confirmCard: confirmCard, confirmClose: confirmClose, savedText: savedText, mount: mount,
    /* 靜態 HTML 裡寫 <i data-ic="search"></i> 的地方換成圖示 */
    fill: function (root) { (root || document).querySelectorAll('[data-ic]').forEach(e => { e.outerHTML = icon(e.dataset.ic, e.dataset.icSize || ''); });
      (root || document).querySelectorAll('[data-tile]').forEach(e => { e.outerHTML = tile(e.dataset.tile, e.dataset.tileSize || ''); }); }
  };
})();
