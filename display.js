'use strict';
const $=id=>document.getElementById(id);
let host=window.opener,currentURL='',revision=0;
const origin=()=>location.protocol==='file:'?'*':location.origin;
function ready(){if(host&&!host.closed)host.postMessage({type:'melody-ready'},origin())}
function render(p){
 const token=++revision,im=$('slide'),fallback=$('fallback'),badge=$('number');
 if(currentURL){URL.revokeObjectURL(currentURL);currentURL=''}
 $('waiting').hidden=true;document.body.classList.add('live');
 $('stage').style.setProperty('--round',p.color||'#0965ce');
 $('extra').textContent=p.extra||'';$('prompt').textContent=p.title||'';$('artist').textContent=p.artist||'';
 im.hidden=true;fallback.hidden=true;badge.hidden=true;
 if(p.image){
  const src=p.image instanceof Blob?(currentURL=URL.createObjectURL(p.image)):p.image;
  im.onload=()=>{if(token!==revision)return;im.hidden=false;fallback.hidden=true;badge.textContent=p.badge||'';badge.hidden=!p.badge};
  im.onerror=()=>{if(token!==revision)return;im.hidden=true;badge.hidden=true;fallback.hidden=false};
  im.src=src;
  if(im.complete&&im.naturalWidth)im.onload();
 }else fallback.hidden=false;
}
window.addEventListener('message',e=>{
 if(e.source!==host||!host||e.data?.type!=='melody-slide')return;
 if(location.protocol!=='file:'&&e.origin!==location.origin)return;
 render(e.data.payload||{});
});
async function fullscreen(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.body.requestFullscreen()}
 catch(e){$('fullButton').textContent='Разверни окно через меню браузера'}
}
document.addEventListener('fullscreenchange',()=>{$('fullButton').textContent=document.fullscreenElement?'Выйти из полноэкранного режима':'⛶ Во весь экран'});
document.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='f'){e.preventDefault();fullscreen()}});
ready();
