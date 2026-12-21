'use strict';
const $=id=>document.getElementById(id),copy=val=>JSON.parse(JSON.stringify(val)),uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const KEY='melody-original-v2', TEAMKEY=KEY+'-teams', dataDefault=copy(window.GAME_DATA);
function load(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}}
let data=load(KEY,copy(dataDefault)), teams=load(TEAMKEY,[{name:'Команда 1',score:0},{name:'Команда 2',score:0}]),played=new Set(),pos=0,steps=[],editor=false,stageToken=0,audioToken=0,stageURL='',audioURL='',loadedAudio='',timer,db;
const audio=$('audio');audio.volume=.8;
function save(){try{localStorage.setItem(KEY,JSON.stringify(data));localStorage.setItem(TEAMKEY,JSON.stringify(teams))}catch(e){toast('Не удалось сохранить настройки: '+e.message)}}
function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,4200)}
function el(tag,t,c){let n=document.createElement(tag);if(t!=null)n.textContent=t;if(c)n.className=c;return n}
function button(t,f,c){let b=el('button',t,c);b.onclick=f;return b}
function input(label,value,onchange,type='text'){let l=el('label',label),i=el(type==='textarea'?'textarea':'input');if(type!=='textarea')i.type=type;if(type==='number')i.min=0;i.value=value??'';i.onchange=()=>{onchange(type==='number'?Math.max(0,Number(i.value)||0):i.value);save()};l.append(i);return l}
function filesDB(){return db||=new Promise((res,rej)=>{const r=indexedDB.open('melody-original-media',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function dbOp(mode,fn){let d=await filesDB();return new Promise((res,rej)=>{let tx=d.transaction('files',mode),r=fn(tx.objectStore('files')),v;r.onsuccess=()=>v=r.result;tx.oncomplete=()=>res(v);tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error)})}
async function storeFile(f){let id='local:'+uid()+'|'+f.name;await dbOp('readwrite',s=>s.put(f,id));return id}
async function resolve(ref){if(!ref)return '';if(!ref.startsWith('local:'))return ref;let b=await dbOp('readonly',s=>s.get(ref));if(!b)throw Error('Локальный файл не найден');return URL.createObjectURL(b)}
function sequence(){steps=[];for(let image of data.opening||[])steps.push({image,type:'opening',label:'Вступление'});data.rounds.forEach((r,ri)=>{for(let image of r.intro||[])steps.push({image,r,ri,type:'intro',label:r.title});let count=0;r.songs.forEach((s,si)=>{let number=s.warmup?0:++count;steps.push({r,ri,s,si,number,type:'question',image:s.questionImage,label:'Задание '+number});steps.push({r,ri,s,si,number,type:'answer',image:s.answerImage,label:'Ответ '+number})})});for(let image of data.closing||[])steps.push({image,type:'closing',label:'Итоги'});if(!steps.length)steps.push({type:'empty',label:'Добавь задания'});pos=Math.min(pos,steps.length-1)}
function current(){return steps[pos]}
function audioRef(){let c=current();return c.s?(c.type==='answer'?c.s.answer||c.s.question:c.type==='question'?c.s.question:''):''}
function stop(){audioToken++;audio.pause();audio.removeAttribute('src');audio.load();if(audioURL){URL.revokeObjectURL(audioURL);audioURL=''}loadedAudio='';syncAudio()}
function go(p){if(p<0||p>=steps.length)return;stop();pos=p;if(current().type==='answer')played.add(current().s.id);render()}
function move(d){go(pos+d)}
function reveal(){let c=current();if(c.type==='question')go(pos+1);else if(c.type==='answer')go(pos-1)}
async function showStage(){let token=++stageToken,c=current(),r=c.r,s=c.s;
 $('stage').style.setProperty('--round',r?.color||'#0965ce');
 if(stageURL){URL.revokeObjectURL(stageURL);stageURL=''}
 const slide=$('slide'),fallback=$('fallback'),badge=$('number');slide.hidden=true;fallback.hidden=true;badge.hidden=true;
 if(c.image){try{let src=await resolve(c.image);if(token!==stageToken){if(src.startsWith('blob:'))URL.revokeObjectURL(src);return}if(src.startsWith('blob:'))stageURL=src;slide.src=src;slide.hidden=false;slide.onerror=()=>{if(token===stageToken){slide.hidden=true;fallback.hidden=false;toast('Картинка не открылась')}};if(s&&s.original){badge.textContent='№'+c.number;badge.hidden=false}return}catch(e){toast(e.message)}}
 if(token!==stageToken)return;fallback.hidden=false;$('extra').textContent=r?r.title+(s?' · №'+c.number:''):'Угадай мелодию';$('prompt').textContent=c.type==='answer'?s.title:c.type==='question'?(s.prompt||'Что за песня?'):c.label;$('artist').textContent=c.type==='answer'?s.artist||'':'';
}
function render(){const c=current(),r=c.r;showStage();showPrivateAnswer();sendAudience();$('progress').textContent='Слайд '+(pos+1)+' из '+steps.length+' · '+played.size+' / '+data.rounds.reduce((n,r)=>n+r.songs.length,0)+' заданий сыграно';$('status').textContent=c.label+(c.s?' · '+(c.s.warmup?'Разминка':c.s.points+' баллов'):'');$('prev').disabled=!pos;$('next').disabled=pos>=steps.length-1;$('reveal').disabled=!c.s;$('reveal').textContent=c.type==='answer'?'Скрыть ответ':'Показать ответ';$('play').disabled=!audioRef();syncAudio();const tabs=$('rounds');tabs.replaceChildren(button('Начало',()=>go(0),c.type==='opening'?'active':''));data.rounds.forEach((v,i)=>{let b=button((i+1)+'. '+v.title,()=>{let x=steps.findIndex(s=>s.r===v);if(x>=0)go(x)},r===v?'active':'');b.style.setProperty('--round',v.color);tabs.append(b)});if(data.closing?.length)tabs.append(button('Итоги',()=>go(steps.findIndex(s=>s.type==='closing')),c.type==='closing'?'active':''));
 const qs=$('questions');qs.replaceChildren();if(r){let n=0;r.songs.forEach((s,i)=>{let label=s.warmup?'0':String(++n),b=button(label,()=>go(steps.findIndex(t=>t.s===s&&t.type==='question')),c.s===s?'active':'');if(played.has(s.id))b.classList.add('done');b.title=label==='0'?'Разминка':'Задание '+label;qs.append(b)})}
 renderTeams();
}
function renderTeams(){let list=$('teams');list.replaceChildren();teams.forEach(t=>{let box=el('div',null,'team'),head=el('div',null,'spread'),a=el('div',null,'actions'),points=current()?.s?.points??100;head.append(el('strong',t.name),el('span',String(t.score),'score'));a.append(button('+ '+points,()=>{t.score+=points;save();renderTeams()}),button('− '+points,()=>{t.score-=points;save();renderTeams()}));box.append(head,a);list.append(box)})}
function addTeam(){teams.push({name:'Команда '+(teams.length+1),score:0});save();editor?renderEditor():renderTeams()}
function restart(){if(!confirm('Сбросить счёт и начать игру заново?'))return;teams.forEach(t=>t.score=0);played.clear();save();go(0)}
function fmt(t){t=Math.floor(Number.isFinite(t)?t:0);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
function syncAudio(){$('play').textContent=!audio.paused&&!audio.ended?'Ⅱ Пауза':current()?.type==='answer'?'▶ Музыка ответа':'▶ Музыка';$('time').textContent=fmt(audio.currentTime);$('duration').textContent=fmt(audio.duration);$('seek').value=audio.duration?100*audio.currentTime/audio.duration:0}
async function togglePlay(){const ref=audioRef();if(!ref)return;if(!audio.paused){audio.pause();return}if(loadedAudio!==ref){stop();let token=audioToken;try{let src=await resolve(ref);if(token!==audioToken){if(src.startsWith('blob:'))URL.revokeObjectURL(src);return}if(src.startsWith('blob:'))audioURL=src;audio.src=src;loadedAudio=ref}catch(e){toast(e.message);return}}try{if(audio.ended)audio.currentTime=0;await audio.play()}catch(e){toast('Музыка не воспроизводится: '+e.message)}}
['play','pause','timeupdate','durationchange','ended'].forEach(e=>audio.addEventListener(e,syncAudio));
function switchView(edit){editor=edit;stop();$('game').hidden=edit;$('editor').hidden=!edit;$('gameTab').classList.toggle('active',!edit);$('editTab').classList.toggle('active',edit);if(edit)renderEditor();else{sequence();render()}}
// Host and projection windows are separate. Send only the public slide, never the private answer.
let audience=null,audienceReady=false,audienceTimer,projectionToken=0,privateToken=0,privateURL='';
const projectionOrigin=()=>location.protocol==='file:'?'*':location.origin;
function updateAudienceStatus(){
 const connected=audience&&!audience.closed&&audienceReady;
 $('audienceStatus').textContent=connected?'● Экран зрителей подключён':audience&&!audience.closed?'◌ Подключение экрана…':'○ Экран зрителей не открыт';
 $('audienceStatus').classList.toggle('connected',!!connected);
 $('audienceButton').textContent=connected?'↗ Перейти к экрану зрителей':'↗ Открыть экран зрителей';
}
function openAudience(){
 if(editor)switchView(false);
 if(audience&&!audience.closed){audience.focus();sendAudience();return}
 audienceReady=false;
 audience=window.open('display.html','melody-audience','popup,width=1200,height=750');
 if(!audience){toast('Разреши всплывающие окна для этой страницы и попробуй снова.');updateAudienceStatus();return}
 updateAudienceStatus();
 clearInterval(audienceTimer);
 audienceTimer=setInterval(()=>{if(!audience||audience.closed){audience=null;audienceReady=false;updateAudienceStatus();clearInterval(audienceTimer)}},1000);
}
function getPublicSlide(c){
 const song=c.s,r=c.r;
 return {image:c.image||'',color:r?.color||'#0965ce',badge:song&&song.original?'№'+c.number:'',
 extra:r?r.title+(song?' · №'+c.number:''):'Угадай мелодию',
 title:c.type==='answer'?song.title:c.type==='question'?(song.prompt||'Что за песня?'):c.label,
 artist:c.type==='answer'?song.artist||'':''};
}
async function sendAudience(){
 const token=++projectionToken,target=audience;
 if(!target||target.closed||!audienceReady)return;
 const payload=getPublicSlide(current());
 if(payload.image.startsWith('local:')){
  try{const blob=await dbOp('readonly',s=>s.get(payload.image));if(!blob)throw Error('Картинка не найдена');payload.image=blob}
  catch(e){payload.image='';toast('Не удалось передать картинку: '+e.message)}
 }
 if(token!==projectionToken||target!==audience||target.closed)return;
 target.postMessage({type:'melody-slide',payload},projectionOrigin());
}
window.addEventListener('message',e=>{
 if(e.source!==audience||!audience||!e.data||e.data.type!=='melody-ready')return;
 if(location.protocol!=='file:'&&e.origin!==location.origin)return;
 audienceReady=true;updateAudienceStatus();sendAudience();
});
async function showPrivateAnswer(){
 const token=++privateToken,c=current(),s=c.s,im=$('privateImage');
 if(privateURL){URL.revokeObjectURL(privateURL);privateURL=''}
 im.hidden=true;im.removeAttribute('src');$('privateAnswer').hidden=!s;
 if(!s)return;
 $('privateTitle').textContent=s.title;
 $('privateArtist').textContent=s.artist||'';
 $('privateState').textContent=c.type==='question'?'Ответ пока не виден зрителям':'Ответ показан на экране';
 if(s.answerImage){try{let src=await resolve(s.answerImage);if(token!==privateToken){if(src.startsWith('blob:'))URL.revokeObjectURL(src);return}if(src.startsWith('blob:'))privateURL=src;im.src=src;im.hidden=false;im.onerror=()=>{if(token===privateToken)im.hidden=true}}catch(e){/* Title and artist remain visible. */}}
}
document.addEventListener('keydown',e=>{if(editor||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return;if(e.code==='Space'){e.preventDefault();togglePlay()}else if(e.key==='Enter'){e.preventDefault();reveal()}else if(e.key==='ArrowRight'){e.preventDefault();move(1)}else if(e.key==='ArrowLeft'){e.preventDefault();move(-1)}});
function mediaField(s,key,title,isImage){let box=el('div',null,'mediaBox'),ref=s[key]||'';box.append(el('h3',title));if(isImage&&ref){let im=el('img');resolve(ref).then(src=>{im.src=src}).catch(()=>{});box.append(im)}let desc=ref?(ref.startsWith('local:')?'Загружено: '+ref.split('|').slice(1).join('|'):ref.startsWith('data:')?'Загруженный файл':'Исходный файл: '+ref.split('/').pop()):'Не добавлен';box.append(el('p',desc));let f=el('input');f.type='file';f.accept=isImage?'image/*':'audio/*,.mp3,.wav,.m4a,.ogg';f.onchange=async()=>{if(!f.files[0])return;try{s[key]=await storeFile(f.files[0]);if(isImage)s.original=false;save();renderEditor();toast('Файл сохранён')}catch(e){toast('Ошибка загрузки: '+e.message)}};box.append(f);if(ref)box.append(button('Убрать файл',()=>{s[key]='';if(isImage)s.original=false;save();renderEditor()},'danger'));return box}
let openRounds=new Set(),openSongs=new Set();
function keepOpen(){document.querySelectorAll('details[data-round]').forEach(x=>{if(x.open)openRounds.add(x.dataset.round);else openRounds.delete(x.dataset.round)});document.querySelectorAll('details[data-song]').forEach(x=>{if(x.open)openSongs.add(x.dataset.song);else openSongs.delete(x.dataset.song)})}
function reorder(arr,i,d){if(i+d<0||i+d>=arr.length)return;[arr[i],arr[i+d]]=[arr[i+d],arr[i]];save();renderEditor()}
function renderEditor(){keepOpen();let te=$('editorTeams');te.replaceChildren(el('h2','Команды'));teams.forEach((t,i)=>{let a=el('div',null,'roundHead');a.append(input('Название',t.name,v=>t.name=v),button('Удалить',()=>{teams.splice(i,1);save();renderEditor()},'danger'));te.append(a)});te.append(button('+ Команда',addTeam));
 let list=$('roundEditor');list.replaceChildren();data.rounds.forEach((r,ri)=>{let d=el('details',null,'editorRound');d.dataset.round=r.id;d.open=openRounds.has(r.id);d.append(el('summary',(ri+1)+'. '+r.title+' — '+r.songs.length+' заданий'));let head=el('div',null,'roundHead');head.append(input('Название раунда',r.title,v=>r.title=v),input('Цвет',r.color,v=>r.color=v,'color'),button('↑',()=>reorder(data.rounds,ri,-1)),button('↓',()=>reorder(data.rounds,ri,1)),button('Удалить раунд',()=>{if(confirm('Удалить раунд?')){data.rounds.splice(ri,1);save();renderEditor()}},'danger'));d.append(head);
 let intro=el('details');intro.append(el('summary','Слайды вступления'));(r.intro||[]).forEach((ref,i)=>{let fake={image:ref},box=mediaField(fake,'image','Слайд '+(i+1),true);let f=box.querySelector('input');f.onchange=async()=>{if(f.files[0]){r.intro[i]=await storeFile(f.files[0]);save();renderEditor()}};let rem=box.querySelector('button');if(rem)rem.onclick=()=>{r.intro.splice(i,1);save();renderEditor()};intro.append(box)});let add=el('input');add.type='file';add.accept='image/*';add.onchange=async()=>{if(add.files[0]){(r.intro||=[]).push(await storeFile(add.files[0]));save();renderEditor()}};intro.append(add);d.append(intro);
 let n=0;r.songs.forEach((s,si)=>{let ed=el('details',null,'songEditor');ed.dataset.song=s.id;ed.open=openSongs.has(s.id);ed.append(el('summary',(s.warmup?'Разминка':++n)+'. '+s.title+' — '+s.artist));let row=el('div',null,'roundHead');row.append(button('↑',()=>reorder(r.songs,si,-1)),button('↓',()=>reorder(r.songs,si,1)),button('Удалить задание',()=>{if(confirm('Удалить задание?')){r.songs.splice(si,1);save();renderEditor()}},'danger'));let fields=el('div',null,'fields');fields.append(input('Название песни',s.title,v=>s.title=v),input('Исполнитель',s.artist,v=>s.artist=v),input('Баллы',s.points,v=>s.points=v,'number'),input('Текст вопроса для текстовой карточки',s.prompt,v=>s.prompt=v,'textarea'));let l=el('label','Разминка (номер 0) '),check=el('input');check.type='checkbox';check.style.width='auto';check.checked=s.warmup;check.onchange=()=>{s.warmup=check.checked;save();renderEditor()};l.append(check);fields.append(l,mediaField(s,'questionImage','Картинка вопроса',true),mediaField(s,'answerImage','Картинка ответа',true),mediaField(s,'question','Музыка вопроса',false),mediaField(s,'answer','Музыка ответа',false));ed.append(row,fields);d.append(ed)});
 d.append(button('+ Песня',()=>{let s={id:uid(),title:'Новая песня',artist:'',prompt:'Что за песня?',points:100,warmup:false,original:false,questionImage:'',answerImage:'',question:'',answer:''};r.songs.push(s);openSongs.add(s.id);openRounds.add(r.id);save();renderEditor()},'primary'));list.append(d)})}
function addRound(){let r={id:uid(),title:'Новый раунд',color:'#0965ce',intro:[],songs:[]};data.rounds.push(r);openRounds.add(r.id);save();renderEditor()}
function blobData(blob){return new Promise((res,rej)=>{let r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(blob)})}
async function portable(x){if(typeof x==='string'&&x.startsWith('local:')){let b=await dbOp('readonly',s=>s.get(x));if(!b)throw Error('Не найден файл '+x.split('|').pop());return await blobData(b)}if(Array.isArray(x))return Promise.all(x.map(portable));if(x&&typeof x==='object'){let o={};for(let k of Object.keys(x))o[k]=await portable(x[k]);return o}return x}
async function exportData(){try{toast('Подготавливаю файл…');let d=await portable(data),blob=new Blob(['window.GAME_DATA = '+JSON.stringify(d,null,2)+';\n'],{type:'text/javascript'}),a=el('a');a.href=URL.createObjectURL(blob);a.download='game-data.js';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('game-data.js готов')}catch(e){toast(e.message)}}
async function importData(file){if(!file)return;try{let raw=(await file.text()).trim().replace(/^window\.GAME_DATA\s*=\s*/,'').replace(/;\s*$/,'');let d=JSON.parse(raw);if(!Array.isArray(d.rounds)||!d.rounds.every(r=>Array.isArray(r.songs)))throw Error('Не подходит формат файла');if(!confirm('Заменить содержимое текущей игры?'))return;data=d;for(let r of data.rounds){for(let s of r.songs){for(let k of ['question','answer','questionImage','answerImage'])if(s[k]?.startsWith('data:'))s[k]=await storeFile(new File([await(await fetch(s[k])).blob()],k))}for(let i=0;i<(r.intro||[]).length;i++)if(r.intro[i]?.startsWith('data:'))r.intro[i]=await storeFile(new File([await(await fetch(r.intro[i])).blob()],'intro'))}pos=0;played.clear();save();renderEditor();toast('Настройки импортированы')}catch(e){toast('Ошибка импорта: '+e.message)}}
function resetContent(){if(confirm('Вернуть первоначальное содержимое из game-data.js?')){data=copy(dataDefault);localStorage.removeItem(KEY);pos=0;played.clear();renderEditor()}}
sequence();render();
