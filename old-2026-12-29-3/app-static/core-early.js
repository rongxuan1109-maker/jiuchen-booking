/* 程式庫還沒載好之前就先決定畫哪一頁：登入過→直接出 App 外框；沒登入→登入頁（不再先閃登入頁） */
(function(){
  if(window.PREVIEW_MODE) document.getElementById('pvBar').classList.remove('hidden');
  var inn=false;
  try{ inn=!!localStorage.getItem('sb-nc-auth')&&!!localStorage.getItem('sb-zs-auth');
    var th=JSON.parse(localStorage.getItem('clinicTheme')||'null'); if(th&&th.key) document.documentElement.dataset.clinic=th.key;
  }catch(e){}
  document.getElementById(inn?'app':'login').style.display='flex';
  if(inn) document.getElementById('page-today').innerHTML='<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
})();
