import {dispatchBlock,holdHint} from './guidance.mjs?v=8dc075bd';
import {renderOrbital,tickOrbital} from './orbital.mjs?v=083a6238';
import {createTutorial,tipBody,tipsAtBody} from './tutorial.mjs?v=2b05e8c6';
import {buildCatalog,cargoRequests,pickupPorts,stopCargo,destinationOrders,orderLabel,findCatalogBody,refreshCatalog,showCatalog} from './catalog.mjs?v=09b439ae';
import {bothNames,english,englishEvent,eventText,fold,language,msg,nameOf,numberLocale,quantity} from './locale.mjs';
import {CAPACITY} from './engine/fleet.mjs?v=45f638fa';
import {ViewHistory,captureView,restoreView,audibleHere} from './navigation.mjs';
import {bindTimeControls,bindFullscreen,vesselClickAction} from './controls.mjs';
import {axisCoordinates} from './engine/axes.mjs';
import {CLASSES,KEYS,GOODS,STATUS,PROFILES,demandLevel,demandLabels,cargoKinds,isService,createUniverse,SYSTEM_TYPES,systemLayers} from './engine/world.mjs';
import {Simulation,CONFIG,isIdle,phaseName,secondsFor,requestLoad} from './engine/sim.mjs?v=cec915b2';
import {LY,AU,DAY,norm,ephemeris,add,mul,dist} from './engine/physics.mjs';
import {Plot} from './map.mjs?v=931a594d';
import {COLORS,vesselSprite,vesselSelected,loadVesselIcons} from './art.mjs?v=377c95c8';
const $=id=>document.getElementById(id),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,d=0)=>n.toLocaleString(numberLocale,{maximumFractionDigits:d});
const clock=t=>{const n=Math.max(0,Math.floor(t));return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':');};
function duration(t){
 if(!Number.isFinite(t))return '—';
 const n=Math.ceil(t),parts=[];
 if(n>=3600)parts.push(Math.floor(n/3600)+' '+msg('ч'));
 if(n>=60)parts.push(Math.floor(n/60)%60+' '+msg('мин'));
 if(n%60||n<60)parts.push(n%60+' '+msg('с'));
 return parts.join(' ');
}
const option=(value,text,disabled=false)=>'<option value="'+esc(value)+'"'+(disabled?' disabled':'')+'>'+esc(text)+'</option>';
const row=(label,html)=>'<div class="readline"><span>'+esc(msg(label))+'</span><b>'+html+'</b></div>';
const btn=(act,label,id='')=>'<button class="pick" data-act="'+esc(act)+'" data-id="'+esc(id)+'">'+esc(msg(label))+'</button>';
const tbl=(head,rows)=>'<table><thead><tr>'+head.map(h=>'<th>'+msg(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>';
const tr=(cells)=>'<tr>'+cells.map(t=>'<td>'+t+'</td>').join('')+'</tr>';
function sprite(ship,size=46){
 const src=vesselSprite(ship.cls,vesselSelected(u,ship.id));
 return '<img class="glyph" alt="" data-class="'+ship.cls+'" src="'+src+'" width="'+size+'" height="'+size+'">';
}
const className=key=>msg(CLASSES[key][0]),cls=x=>className(x.cls),good=key=>msg(GOODS[key]);
let sim,w,u,plot,rate=1,tableFilter='',classFilter='',dataVersion=5,plans=[],catalogEntries=[],page=0,systemCount=0;
let syncFullscreen,notice='',saveState='Загрузка каталогов…';
const markupCache=new WeakMap();
export function refreshLanguage(){
 setText($('saveState'),msg(saveState));
 setText($('message'),eventText(notice));
 $('copyFeedback').hidden=true;
 if(!plot)return;
 syncFullscreen?.();
 if(u.tab!=='console')tableControls(false);
 if(u.tab==='worlds'){
  refreshCatalog($('tableContent'));
  setText($('tableCount'),quantity(systemCount,'systems'));
 }
 render();
 if(u.tab==='console')plot.draw();
 tutorial?.show();
}
let audio,tutorial,tipBeforeBody;
const views=new ViewHistory();
const slot=new URLSearchParams(location.search).get('shift')==='9'?'current-v9':'current';
const localSlot=slot==='current'?'hyperion-shift':'hyperion-shift-v9';
let db;
async function archiveShift(value){
 const key='archive-'+(value.engine?.t??0)+'-'+(value.format??0);
 if(!db){localStorage.setItem('hyperion-'+key,JSON.stringify(value));return;}
 await new Promise((resolve,reject)=>{
  const tx=db.transaction('session','readwrite');
  tx.objectStore('session').put(value,key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });
}
function matchesCatalog(value,world){
 const state=value?.engine;
 if(value?.format!==dataVersion||!state?.ports||!Array.isArray(state.ships))return false;
 const known=id=>world.portMap.has(id);
 return Object.keys(state.ports).length>0&&Object.keys(state.ports).every(known)
  &&state.ships.every(s=>known(s.home)&&known(s.port)&&(!s.job||known(s.job.from)&&known(s.job.to))&&s.queue.every(known))
  &&state.requests.every(r=>known(r.port))&&world.byId.has(value.ui?.sys)&&known(value.ui.origin)&&known(value.ui.dest);
}
async function readSave(){try{if(!db)return JSON.parse(localStorage.getItem(localSlot)||'null');return await new Promise(res=>{const r=db.transaction('session').objectStore('session').get(slot);r.onsuccess=()=>res(r.result);r.onerror=()=>res(null);});}catch{return null;}}
function save(){if(!sim)return;const value={engine:sim.s,ui:u,format:dataVersion};try{if(db){const tx=db.transaction('session','readwrite');tx.objectStore('session').put(value,slot);tx.oncomplete=()=>{showSaveState('Смена сохранена локально');};tx.onerror=()=>{showSaveState('Не удалось сохранить смену');};}else{localStorage.setItem(localSlot,JSON.stringify(value));showSaveState('Смена сохранена локально');}}catch{showSaveState('Не удалось сохранить смену');}}
function modal(title,html){$('dialogTitle').textContent=msg(title);$('dialogBody').innerHTML=html;if(!$('dialog').open)$('dialog').showModal();}
function notify(m){notice=m;setText($('message'),eventText(m));}
function showSaveState(m){saveState=m;setText($('saveState'),msg(m));}
const portName=id=>nameOf(w.portMap.get(id)?.name||'—');
const portSearch=id=>bothNames(w.portMap.get(id)?.name||'');
const portLink=id=>u.tab==='console'?esc(portName(id)):'<button type="button" class="portName" data-body-name="'+esc(portName(id))+'" title="'+msg('Скопировать название')+'">'+esc(portName(id))+'</button>';
function setMarkup(el,html){
 if(markupCache.get(el)!==html){el.innerHTML=html;markupCache.set(el,html);}
}
function setText(el,value){
 const text=String(value);
 if(el.textContent!==text){el.textContent=text;markupCache.delete(el);}
}
const selectOptions=(el,txt,value)=>{if(el.optionMarkup!==txt){el.innerHTML=txt;el.optionMarkup=txt;}el.value=value;};
function shipAtOrigin(x){return (x.port===u.origin&&isIdle(x)&&!x.job&&!x.host&&!x.pair&&!x.reservations.length)||x.id===u.ship;}
function selectedShip(){return sim.getShip(u.ship);}
function chooseOrigin(pid){detachShip();u.mapCleared=false;u.origin=pid;const available=sim.s.ships.filter(x=>x.port===pid&&isIdle(x)&&!x.job);u.mapShip=null;u.ship=(available.find(x=>x.cls==='AET')||available[0]||sim.s.ships.find(x=>x.port===pid))?.id;u.route='DIRECT';u.request=null;}
function refreshPlans(){const x=selectedShip();plans=x&&(u.origin!==u.dest||!isIdle(x)||x.orbitScale||u.request)?sim.plans(x,u.dest,u.request&&sim.s.requests.find(q=>q.id===u.request)):[];if(!plans.some(p=>p.type===u.route))u.route='DIRECT';if(!plans.some(p=>p.type===u.route&&p.carrier===u.carrier))u.carrier=null;}
function remember(){views.visit(captureView(u,plot));}
function detachShip(){
 if(u.mapShip||u.follow)audio.play('deselected');
 plot.freeze();u.mapShip=null;u.shipCleared=true;
 const icon=$('dialogBody').querySelector('.glyph');
 if(icon&&$('dialog').open)icon.src=vesselSprite(icon.dataset.class,false);
}
function travelHistory(direction){
 const target=views.move(direction,captureView(u,plot));if(!target)return;
 audio.stopLocal();restoreView(target,u,plot);
 sim.activeSystem=u.level==='sector'?null:u.sys;
 refreshPlans();plot.draw();render();
}
function setMap(level,sys=u.sys,body=null){const ws=w.system(sys);
 let target=body||(ws.byId.has(u.body)&&u.body)||ws.bodies[1]?.id||ws.bodies[0].id;
 if(level==='system'&&ws.byId.get(target)?.depth>1)target=ws.byId.get(target).parent;
 if(level===u.level&&sys===u.sys&&target===u.body&&!u.follow&&!u.mapShip&&!u.mapCleared)return;
 remember();audio.stopLocal();detachShip();Object.assign(u,{level,sys,body:target,focus:null,mapCleared:false});
 plot.zoom=1;sim.activeSystem=level==='sector'?null:sys;plot.draw();render();
}
function starInfo(star){
 const components=star.group?w.groups.get(star.group)||[]:[];
 const data=[
  '<p>'+esc(star.spec||msg('Спектральный класс не указан'))+'</p>',
  row('Расстояние от Солнца',fmt(norm(star.p),3)+' '+msg('св. лет')),
  row('X / Y / Z, св. лет',axisCoordinates(star.p).map(v=>fmt(v,2)).join(' / ')),
  row('Масса',fmt(star.mass,4)+' M☉'),
  row('Радиус',fmt(star.radius,4)+' R☉'),
  row('Температура',fmt(star.temperature)+' '+msg('К')),
  row('Светимость',fmt(star.luminosity,5)+' L☉'),
  row('Источник положения',esc(star.src)),
  row('Кратность',msg(star.multiple?'Отмечена в каталоге':'Нет отметки'))
 ];
 if(star.group==='sirius')data.push(row('Система',msg('Сириус · двойная')),row('Орбитальный период',msg('50,1284 года')));
 if(components.length)data.push(row('Компоненты',components.map(i=>btn('component',nameOf(w.byId.get(i).name),i)).join(' · ')));
 modal(nameOf(star.name),data.join('')+'<div id="starContents"></div>');
 showCatalog($('starContents'),catalogEntries.filter(g=>g.members.some(m=>m.star.id===star.id)),catalogOrigin(),{
  onBody:(body,component)=>{setMap('local',component.id,body.id);bodyInfo(body.id);}
 });
 const group=$('starContents').querySelector('details');
 if(group)group.open=true;
}
function bodyInfo(id=u.body){
 const sys=w.system(u.sys),b=sys.byId.get(id);
 if(!b)return;
 if(b.kind==='star')return starInfo(sys.star);
 if(tipBeforeBody?.(id))return;
 const port=w.portMap.get(id),stock=sim.s.ports[id],station=b.kind==='station';
 const requests=sim.s.requests.filter(q=>q.port===id&&q.state!=='done');
 const data=[];
 if(station){
  data.push(
   '<img src="./icons/HELIOS.png" width="64" height="64" alt="">',
   row('Тип',msg('Космический космопорт')),
   row('Орбита',msg('Геостационарная · Земля')),
   row('Радиус орбиты',fmt(b.a)+' '+msg('км')),
   row('Период',msg('23 ч 56 мин 4 с')),
   row('Манёвр',msg('1/20 штатного времени борта')),
   row('Собственная гравитация','0'),
   row('Сверхсветовой переход',msg('Доступен у причала')),
   '<p>'+msg('«Гермес» швартуется и разгружается прямо на станции.')+'</p>',
   '<h3>'+msg('Склад')+'</h3>',
   tbl(['Груз','Запас'],Object.keys(GOODS).map(k=>tr([good(k),fmt(stock.stock[k],1)])))
  );
 }else{
  const activity={active:'Активная',quiet:'Спокойная',unknown:'Измерения не указаны'};
  data.push(row('Статус',msg(STATUS[b.port?b.climate.settlement:'vacant'])));
  if(port){
   const profile=PROFILES[port.profile];
   data.push(row('Специализация',msg(profile.label)));
   if(profile.description)data.push('<p>'+msg(profile.description)+'</p>');
  }
  data.push(
   row('Поверхность',msg(b.climate.physical)),
   row('Радиус',fmt(b.r,1)+' '+msg('км')),
   row('Период',fmt(b.period/DAY,4)+' '+msg('сут')),
   row('Большая полуось',fmt(b.a/AU,6)+' '+msg('а.е.')),
   row('Поток от звезды',fmt(b.climate.flux,3)+' S⊕'),
   row('Консервативная обитаемая зона',msg(b.climate.hz?'Внутри':'Вне зоны')),
   row('Активность звезды',msg(activity[b.climate.activity]))
  );
  if(stock){
   data.push(
    row('Выпуск / служба',port.outputs.map(good).join(', ')||'—'),
    row('Производительность',fmt(stock.production*100)+' %'),
    '<h3>'+msg('Склад и расход')+'</h3>',
    tbl(['Ресурс','Запас','Расход за 3 мин','Спрос'],Object.keys(GOODS).map(k=>{
     const level=demandLevel(port,k);
     const demand=level===undefined?'—':msg(demandLabels[level])+(level?' · '+sim.orderSize(port,k):'');
     return tr([good(k),fmt(stock.stock[k],1),port.needs[k]?fmt(port.needs[k],2):'—',demand]);
    }))
   );
  }
  if(!b.climate.terrestrial)data.push('<p class="sub">'+msg('Поверхностная посадка недоступна.')+'</p>');
 }
 for(const q of requests){
  data.push(row(station?'Запрос станции':'Запрос космопорта',btn('request',q.id+' · '+good(q.kind),q.id)));
 }
 data.push('<div class="opActions">'+btn('nearBody','Окрестности',id));
 if(port)data.push(btn('origin','Отправление отсюда',id),btn('dest','Назначить пунктом прибытия',id));
 modal(nameOf(b.name),data.join('')+'</div>');
}
function dockedCount(x,key){
 return quantity(x.aboard.filter(id=>sim.getShip(id)?.cls===key).length,key);
}
function shipDetail(id){
 const x=sim.queryShip(id),spec=CLASSES[x.cls],loc=sim.local(x,sim.s.t,['depart','arrive'].includes(x.phase));
 const designation=language==='en'?cls(x)+' · '+msg(spec[1]):spec[1]+' '+spec[0]+(x.cls==='AET'?' · AET':'');
 let text='<p class="shipIdentity">'+sprite(x,192)+' <b>'+esc(designation)+'</b></p>';
 if(x.cls==='AET')text+='<p class="sub">'+msg('СКоростной Аэрокосмический Транспортник · Aerospace Express Transporter')+'</p>';
 text+=row('Режим / состояние',esc(x.mode+' · '+stateName(x)))+row('Приписка',esc(portName(x.home)))
  +row('FTL',fmt(spec[2],4)+' '+msg('св. лет/с'))
  +row(x.cls==='KARAKUM'||x.cls==='SAYAN'?'Манёвр при текущей загрузке':'Штатный манёвр',duration(secondsFor(x)))
  +row('Манёвр у «Гелиоса»',duration(secondsFor(x,w.portMap.get('sol:helios'))));
 const flight=x.host?sim.getShip(x.host)?.job:x.job;
 if(flight)text+=row('Текущий курс',esc(portName(flight.to)));
 text+=row('Свободно / вместимость',sim.free(x)+' / '+quantity(CAPACITY[x.cls],'units'));
 text+=row('Грузы и услуги',cargoKinds(x.cls).map(good).join(', '));
 if(spec[4])text+=row('Носитель',dockedCount(x,'AET')+' / '+dockedCount(x,'MANTA'))+row('Совместимость',spec[5].map(className).join(' / '))+
  row(language==='en'?'Berths taken or reserved / total':'Места заняты или забронированы / всего',(x.aboard.length+x.reservations.length)+' / '+spec[4]);
 if(x.host)text+=row('На борту',esc(x.host));
 if(x.interruptedRoute)text+=row('После расстыковки',esc(portName(x.interruptedRoute.to)));
 const manifest=x.job?.cargo||x.interruptedRoute?.cargo;
 if(manifest)text+=row('Груз',good(manifest.kind)+' × '+fmt(manifest.qty));
 for(const [kind,qty] of Object.entries(x.hold||{}))text+=row('Запас в трюме',good(kind)+' × '+fmt(qty));
 if(x.bulk)text+=row('Запас в трюме',good(x.bulk.kind)+' × '+fmt(x.bulk.qty));
 if(loc)text+=row('Тело отсчёта',esc(nameOf(loc.gate.body.name)))+
  row('Локальное g / g₀',fmt(loc.gate.ratio,4)+' / '+(language==='en'?'0.750':'0,750'))+
  row('Двигатель',loc.gate.allowed?'FTL READY':'FTL INHIBITED');
 text+='<div class="opActions">'+btn('follow','Привязать камеру',id)+btn('control','В пульт',id)+
  (sim.s.mode==='dispatcher'&&sim.canUndock(x)?btn('undockSelected','Расстыковаться',id):'')+'</div>';
 const history=x.history.toReversed().map(e=>'<div class="datum"><small>'+clock(e.t)+'</small> '+esc(eventText(e.text))+'</div>').join('');
 text+='<h3>'+msg('История борта')+'</h3><div class="listbox">'+(history||'<p>'+msg('В журнале ещё нет операций.')+'</p>')+'</div>';
 modal(msg('Борт')+' '+id,text);
}
function stateName(x){
 if(x.job?.lift)return language==='en'?'Orbital loading':'Орбитальная погрузка';
 if(x.job?.releasing||x.job?.offload)return language==='en'?'Unloading':'Разгрузка';
 if(x.job?.staging)return msg('Подъём на дальнюю орбиту');
 if(x.phase==='orbit'&&x.orbitScale)return msg('Дальняя орбита · ожидает приказа');
 if(x.phase==='arrive'&&sim.p(x.job.to).profile==='station')return msg('Заход на швартовку');
 if(x.phase==='depart'&&sim.p(x.job.from).profile==='station')return msg('Отход от станции');
 if(x.phase==='idle'&&sim.p(x.port).profile==='station')return msg('У причала');
 if(x.phase==='arrive'&&x.cls!=='HERMES'&&sim.s.t>x.start+(x.end-x.start)*.5)return msg('Спуск и посадка');
 return msg(phaseName[x.phase]);
}
function setTab(name){if(name!=='console'&&$('mapPanel').classList.contains('expanded'))$('fullscreen').click();if(u.tab!==name)audio.stopLocal();u.tab=name;$('console').hidden=name!=='console';$('tableView').hidden=name==='console';document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('selected',b.dataset.tab===name));if(name!=='console'){page=0;tableFilter='';classFilter='';tableControls();}render();}
function trafficRow(x){return tr([btn('ship',x.id,x.id),sprite(x)+esc(cls(x)),portLink(x.job?.from||x.port),x.job?portLink(x.job.to):'—','<span class="'+(x.mode==='OVERRIDE'?'amber':'green')+'">'+esc(stateName(x))+'</span>',esc(x.mode)]);}
const cargoAliases={ice:'техническая вода техвода тех. вода process water',oil:'сырая нефть crude oil'};
const requestStates={open:'Открыт',reserved:'Назначен',done:'Выполнен'};
function reqRow(q){
 return tr([btn('request',q.id,q.id),portLink(q.port),good(q.kind)+(q.evacuation?' · '+msg('эвакуация'):''),
  (q.delivered&&q.state!=='done'?fmt(q.delivered)+' / ':'')+fmt(q.qty),esc(msg(q.priority)),clock(q.deadline),msg(requestStates[q.state])]);
}
function tableControls(reset=true){
 const titles={fleet:'Реестр флота',requests:'Запросы миров',log:'Журнал смены',worlds:'Миры и космопорты'};
 if(!titles[u.tab])return;
 setText($('tableTitle'),msg(titles[u.tab]));
 if(reset){
  markupCache.delete($('tableContent'));
  delete $('tableContent').dataset.catalogKey;
  $('tableFilters').innerHTML='<input id="filterText"><select id="filterSelect"></select>';
  $('filterText').oninput=e=>{page=0;tableFilter=fold(e.target.value);renderTable();};
  $('filterSelect').onchange=e=>{page=0;classFilter=e.target.value;renderTable();};
 }
 $('filterText').setAttribute('aria-label',msg('Поиск по реестру'));
 $('filterText').placeholder=msg('Поиск по номеру или названию');
 $('filterSelect').setAttribute('aria-label',msg('Фильтр'));
 let choices;
 if(u.tab==='worlds')choices=Object.entries(PROFILES).map(([k,p])=>[k,p.label]);
 if(u.tab==='fleet')choices=KEYS.map(k=>[k,CLASSES[k][0]]);
 if(u.tab==='requests')choices=Object.entries(requestStates);
 if(u.tab==='log')choices=['Операции','Финансы','Запросы'].map(k=>[k,k]);
 selectOptions($('filterSelect'),option('',msg('Все'))+choices.map(([id,name])=>option(id,msg(name))).join(''),classFilter);
}
const fleetColumns=['Борт','Класс','Отправление','Назначение','Состояние','Режим'];
function renderTable(){
 if(u.tab==='console')return;
 let rows,heads,total=0;
 const slice=list=>{total=list.length;page=Math.max(0,Math.min(page,Math.ceil(total/80)-1));return list.slice(page*80,page*80+80);};
 const match=(...values)=>fold(values.join(' ')).includes(tableFilter);
 if(u.tab==='worlds'){
  const key=JSON.stringify([tableFilter,classFilter]);
  const root=$('tableContent');
  if(root.dataset.catalogKey!==key||!root.firstChild){
   root.dataset.catalogKey=key;
   systemCount=showCatalog(root,catalogEntries,catalogOrigin(),{query:tableFilter,profile:classFilter,onBody:(body,star)=>{setTab('console');setMap('local',star.id,body.id);bodyInfo(body.id);}});
   setText($('tableCount'),quantity(systemCount,'systems'));
  }
  return;
 }
 if(u.tab==='fleet'){
  const list=sim.s.ships.filter(x=>(!classFilter||classFilter===x.cls)&&(!tableFilter||
   match(x.id,x.cls,CLASSES[x.cls][0],portSearch(x.home),portSearch(x.port),x.mode)));
  heads=fleetColumns;
  rows=slice(list).map(trafficRow);
 }
 if(u.tab==='requests'){
  const list=sim.s.requests.filter(q=>(!classFilter||classFilter===q.state)&&(!tableFilter||
   match(q.id,portSearch(q.port),GOODS[q.kind],english(GOODS[q.kind]),cargoAliases[q.kind],q.evacuation?'эвакуация evacuation':''))).toReversed();
  // Promote the first teachable urgent request in this view only.
  const lesson=tutorial?.request;
  if(lesson&&list.includes(lesson)){
   const first=list.findIndex(q=>q.priority==='Срочный');
   list.splice(list.indexOf(lesson),1);list.splice(first,0,lesson);
  }
  heads=['Запрос','Космопорт','Груз / услуга','Объём','Приоритет','Срок','Статус'];
  rows=slice(list).map(reqRow);
 }
 if(u.tab==='log'){
  heads=['Время','Категория','Борт','Событие','Условные единицы'];
  const ledger=new Map(sim.s.ledger.map(l=>[l.id,l]));
  const list=sim.s.log.filter(e=>(!classFilter||e.type===classFilter)&&(!tableFilter||
   match(e.text,englishEvent(e.text),e.ship,e.type,english(e.type),ledger.get(e.id)?.code))).toReversed();
  rows=slice(list).map(e=>tr([clock(e.t),esc(ledger.get(e.id)?.code||msg(e.type)),e.ship?btn('ship',e.ship,e.ship):'—',
   esc(eventText(e.text)),ledger.has(e.id)?fmt(ledger.get(e.id).amount):'—']));
 }
 setText($('tableCount'),quantity(total,'records'));
 const pagination=total>80?'<div class="pages">'+(page>0?btn('page','Назад','-1'):'')+' '+(page+1)+' / '+
  Math.ceil(total/80)+' '+((page+1)*80<total?btn('page','Далее','1'):'')+'</div>':'';
 setMarkup($('tableContent'),rows.length?tbl(heads,rows)+pagination:'<p class="empty">'+msg('Записей по фильтру нет.')+'</p>');
}
function requestDistance(ly){
 const km=ly*LY,au=km/AU;
 if(au<.01)return fmt(km)+' '+msg('км');
 if(ly<.01)return fmt(au,3)+' '+msg('а.е.');
 return fmt(ly,3)+' '+msg('св. л.');
}
let copyTimeout;
function copyFeedback(message){
 const status=$('copyFeedback');
 (document.querySelector('dialog[open]')||document.body).append(status);
 status.textContent=message;status.hidden=false;
 clearTimeout(copyTimeout);copyTimeout=setTimeout(()=>{status.hidden=true;},2200);
}
async function copyBodyName(name){
 const previous=document.activeElement;
 try{
  try{await navigator.clipboard.writeText(name);}
  catch{
   const field=document.createElement('textarea');field.value=name;field.style.cssText='position:fixed;left:-10000px';
   (document.querySelector('dialog[open]')||document.body).append(field);
   try{field.select();if(!document.execCommand('copy'))throw Error();}
   finally{field.remove();if(previous?.isConnected)previous.focus({preventScroll:true});}
  }
 }catch{copyFeedback(msg('Буфер обмена недоступен.'));return;}
 copyFeedback(msg('Скопировано')+' · '+name);
}
function bindDrawer(){
 const panel=$('mapPanel'),grip=$('drawerGrip'),content=$('drawerContent'),aside=document.querySelector('aside.dispatch');
 const marker=document.createComment('dispatch');aside.before(marker);
 const setOpen=open=>{content.hidden=!open;grip.setAttribute('aria-expanded',String(open));};
 new MutationObserver(()=>{
  if(panel.classList.contains('expanded')){if(aside.parentNode!==content)content.append(aside);}
  else{setOpen(false);if(aside.parentNode===content)marker.after(aside);}
 }).observe(panel,{attributes:true,attributeFilter:['class']});
 let start=null,dragged=false;
 grip.onpointerdown=e=>{if(e.button!==0)return;start=e.clientX;dragged=false;grip.setPointerCapture(e.pointerId);};
 grip.onpointermove=e=>{if(start!==null&&Math.abs(start-e.clientX)>18){dragged=true;setOpen(e.clientX<start);}};
 grip.onpointerup=()=>{start=null;};grip.onpointercancel=()=>{start=null;dragged=false;};
 grip.onclick=e=>{if(!dragged||!e.detail)setOpen(content.hidden);dragged=false;};
}
function catalogOrigin(){
 const ship=u.follow&&sim.getShip(u.ship);
 if(ship)return sim.pos(ship);
 if(u.level==='sector')return u.focus||w.byId.get(u.sys).p;
 const star=w.byId.get(u.sys);
 return star.p.map((v,i)=>v+(plot.center?.[i]||0)/LY);
}
function openDirectory(kind){
 const stops=kind==='stops',browse=kind==='search';
 modal(({origin:'Отправление',destination:'Назначение',stops:'Остановки после первого прибытия',search:'Поиск по карте'})[kind],
  (stops?'<div id="stopList"></div>':'')+'<label class="field">'+msg('Поиск по названию')+
  '<input id="catalogSearch" type="search" autocomplete="off" placeholder="'+msg('Система, планета или спутник')+'"></label><div class="catalogScroll" id="directory"></div>'+
  (stops?btn('clearStops','Очистить'):''));
 const input=$('catalogSearch'),root=$('directory'),ship=selectedShip();
 const manifest=ship?.cls==='HERMES'&&ship.aboard.length?
  {...ship,hold:Object.fromEntries(cargoKinds(ship.cls).map(k=>[k,sim.freight(ship,k)]))}:ship;
 const pickups=kind==='destination'?pickupPorts(manifest,sim):null;
 let orders,requestedPorts,origin;
 const distances=new Map();
 function updateRoute(){
  const route=[u.dest,...u.queue];
  orders=stops||kind==='destination'?destinationOrders(sim.s.requests):null;
  const hold=stops?stopCargo(manifest,route,orders):null;
  requestedPorts=orders?cargoRequests(stops?{hold}:manifest,sim.s.requests):null;
  const states=new Map();
  function positionOf(id){
   const {sys,body}=sim.systemPort(id);
   if(!states.has(sys))states.set(sys,ephemeris(sys,sim.s.t));
   return add(sys.star.p,mul(states.get(sys).get(body.id).p,1/LY));
  }
  if(stops){
   for(const id of route)requestedPorts.delete(id);
   origin=positionOf(route.at(-1));
   const remaining=Object.entries(hold).map(([k,n])=>good(k)+' × '+fmt(n)).join(', ');
   $('stopList').innerHTML=route.map((id,i)=>row(i?String(i):msg('Назначение'),esc(portName(id)))).join('')+
    (remaining?row('Остаток в трюме',remaining):'');
  }else origin=pickups?.size||requestedPorts?.size?sim.pos(ship):catalogOrigin();
  distances.clear();
  const priorities=pickups?.size?pickups:requestedPorts;
  if(priorities)for(const id of priorities.keys())distances.set(id,dist(origin,positionOf(id)));
  input.value='';draw();root.scrollTop=0;input.focus();
 }
 function select(body,star){
  if(stops){if(body.id!==(u.queue.at(-1)||u.dest))u.queue.push(body.id);updateRoute();return;}
  $('dialog').close();
  if(browse){setMap('local',star.id,body.id);bodyInfo(body.id);return;}
  if(kind==='origin'){remember();audio.stopLocal();chooseOrigin(body.id);u.focus=null;u.sys=star.id;u.body=u.level==='system'&&body.depth>1?body.parent:body.id;sim.activeSystem=u.level==='sector'?null:u.sys;}
  else{u.dest=body.id;u.request=null;}
  refreshPlans();render();plot.draw();
 }
 function draw(){showCatalog(root,catalogEntries,origin,{query:input.value,portsOnly:!browse,requestedPorts,pickups,distances,orders,goods:GOODS,onBody:select,onStar:browse?star=>{$('dialog').close();setMap('system',star.id);}:null});}
 input.oninput=draw;
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){const exact=findCatalogBody(root,input.value);if(exact){e.preventDefault();exact.click();}}};
 if(stops)$('dialogBody').querySelector('[data-act="clearStops"]').onclick=()=>{u.queue=[];updateRoute();};
 updateRoute();
}
function shipmentLabel(ship,q){
 const qty=requestLoad(ship,q),remaining=q.qty-(q.delivered||0);
 if(qty>=remaining)return '';
 return language==='en'?qty+' of '+remaining+' this trip':qty+' из '+remaining+' за рейс';
}
function openRequest(id,candidates){
 const q=sim.s.requests.find(item=>item.id===id);
 if(!q)return;
 const rows=(candidates??sim.requestCandidates(q)).slice(0,40).map(({ship,distance})=>
  '<button class="row" data-act="assignReq" data-id="'+q.id+'|'+ship.id+'">'+esc([ship.id,cls(ship),shipmentLabel(ship,q)].filter(Boolean).join(' · '))+
  '<small>'+esc(portName(ship.port))+' · '+requestDistance(distance)+'</small></button>'
 ).join('');
 modal(msg('Запрос')+' '+q.id,'<p>'+esc(portName(q.port))+'</p>'+
  row('Груз / услуга',q.evacuation?msg('Эвакуация личного состава'):good(q.kind))+
  row('Доставлено / объём',fmt(q.delivered||0)+' / '+fmt(q.qty))+
  (q.evacuation?row('Пункт эвакуации',q.refuge?esc(portName(q.refuge)):msg('Ближайший урбанизированный мир')):'')+
  row('Срок',clock(q.deadline))+row('Вознаграждение',quantity(q.reward,'units'))+
  row('Состояние',msg(q.state==='reserved'?'Забронирован':requestStates[q.state]))+
  (q.state==='open'?'<h3>'+msg('Доступные суда · ближайшие к заказчику')+'</h3><div class="listbox">'+
   (rows||msg('Нет подходящего борта с грузом.'))+'</div>':''));
}
function info(){
 const stars=fmt(w.stats.stars),planets=fmt(w.stats.planets);
 const inhabited=fmt(w.stats.inhabited),systems=fmt(w.stats.systems),ports=fmt(w.ports.length-1);
 const paragraphs=language==='en'?[
  'The catalog lists '+stars+' stellar objects within 100 light-years and '+planets+' exoplanets from the NASA Exoplanet Archive. Components of multiple star systems have separate entries. Coverage depends on observations and cross-matching between catalogs.',
  'Positions come from Gaia GCNS, CNS5 and the LIFE Target Database. Solar System parameters come from NASA/JPL. Each world’s record shows the incident stellar flux, its position relative to the habitable zone and any stellar activity measurements.',
  'In this shift, '+inhabited+' of '+systems+' star systems are inhabited. The sector has '+ports+' surface spaceports and the Helios orbital station. Open Worlds to see each port’s industries and products. Mars smelts metal. Titan supplies hydrocarbons and fuel. Ross 128 b is an agrarian world. Proxima Centauri c is uninhabited. Gas giants have no surface ports.'
 ]:[
  'В каталоге '+stars+' звёздных объектов в пределах 100 световых лет и '+planets+' экзопланет из NASA Exoplanet Archive. Для кратных систем сохраняются их компоненты. Полнота зависит от наблюдений и перекрёстного отождествления.',
  'Координаты взяты из Gaia GCNS, CNS5 и LIFE Target Database. Параметры Солнечной системы — NASA/JPL. В карточке тела указаны поток излучения, обитаемая зона и доступные данные активности. Неизвестная активность отображается отдельно.',
  'В этой смене '+inhabited+' из '+systems+' звёздных систем заселены. Работают '+ports+' планетарных и спутниковых космопортов и орбитальная станция «Гелиос». Список портов, отрасли и выпуск доступны на вкладке «Миры». Марс — литейная планета, Титан поставляет углеводороды и топливо. Росс 128 b аграрная, Проксима Центавра c незаселённая. Газовые гиганты не получают поверхностных портов.'
 ];
 modal('Справочник сектора',paragraphs.map(p=>'<p>'+p+'</p>').join('')+
  row('Начальный бюджет',quantity(CONFIG.opening,'units'))+
  row('Финансирование',fmt(CONFIG.allocation)+' '+msg('ед. каждые 15 мин'))+
  row('Досрочный бонус',msg('32% награды'))+
  '<p><a href="./sources.html" target="_blank" rel="noopener">'+msg('Каталог и источники')+'</a></p>');
}
function layers(){
 const items=[['orbits','Орбиты небесных тел'],['prediction','Траектории и манёвры'],['spheres','SOI и границы FTL'],
  ['auto','Автономные рейсы'],['traffic','Плотность движения'],['shortage','Дефицит ресурсов'],['load','Загруженность космопортов']];
 const checkbox=(type,k,checked,label)=>'<label class="check"><input type="checkbox" data-'+type+'="'+k+'" '+(checked?'checked':'')+'> '+esc(label)+'</label>';
 const systems={vacant:'Необитаемые системы',industrial:'С промышленными мирами',agrarian:'С аграрными мирами',
  urban:'С урбанизированными мирами',garrison:'С планетами-гарнизонами'};
 modal('Слои карты','<section class="systemLayerSection"><div class="systemLayerHeader"><h3>'+msg('Звёздные системы · сектор')+'</h3>'+
  '<div><button class="thin" type="button" data-system-layers="all">'+msg('Все')+'</button> '+
  '<button class="thin" type="button" data-system-layers="none">'+msg('Снять все')+'</button></div></div>'+
  SYSTEM_TYPES.map(k=>checkbox('system-layer',k,u.layers.systems[k],msg(systems[k]))).join('')+'</section>'+
  items.map(([k,t])=>checkbox('layer',k,u.layers[k],msg(t))).join('')+
  '<h3>'+msg('Классы судов')+'</h3>'+KEYS.map(k=>checkbox('class',k,u.layers.classes[k],className(k))).join(''));
 for(const control of $('dialogBody').querySelectorAll('button[data-system-layers]')){
  control.onclick=()=>{
   const checked=control.dataset.systemLayers==='all';
   for(const key of SYSTEM_TYPES)u.layers.systems[key]=checked;
   for(const input of $('dialogBody').querySelectorAll('[data-system-layer]'))input.checked=checked;
   plot.draw();
  };
 }
}
function search(){openDirectory('search');}
function carrierRoster(c){
 if(!c||!CLASSES[c.cls][4])return '';
 const ids=[...new Set([...c.aboard,...c.reservations])];
 const rows=ids.map(id=>{
  const craft=sim.getShip(id);if(!craft)return '';
  const status=craft.phase==='dock'?'Стыкуется…':craft.phase==='undock'?'Отстыковывается…':craft.host===c.id?'Пристыкован':'Ожидает стыковки';
  const cargo=craft.job?.cargo||craft.interruptedRoute?.cargo;
  const release=sim.s.mode==='dispatcher'&&sim.canUndock(craft)?btn('undockSelected','Отстыковать',id):'';
  return '<div class="datum">'+btn('telemetry',id+' · '+cls(craft),id)+' · '+msg(status)+
   Object.entries(craft.hold||{}).map(([kind,qty])=>' · '+esc(good(kind))+' × '+fmt(qty)).join('')+
   (cargo?' · '+esc(good(cargo.kind))+' × '+fmt(cargo.qty):'')+' '+release+'</div>';
 });
 return '<section><h3>'+msg('Челноки и корветы носителя')+' '+esc(c.id)+'</h3>'+
  (rows.join('')||'<p class="sub">'+msg('Пристыкованных судов нет.')+'</p>')+'</section>';
}
function renderHold(x){
 const panel=$('holdControls');
 const options=sim.s.mode==='dispatcher'?sim.loadingOptions(x):[];
 panel.hidden=!options.length;
 if(!options.length)return;
 const key=[language,x.id,x.port,...options.map(o=>o.kind)].join('|');
 if(panel.dataset.key!==key){
  panel.dataset.key=key;
  panel.innerHTML=options.map(({kind})=>
   '<div class="holdRow" data-kind="'+kind+'"><label for="hold-'+kind+'">'+good(kind)+'</label>'+
   '<input type="number" step="1" min="0" inputmode="numeric" aria-label="'+good(kind)+' · '+msg('Взять на борт')+'">'+
   '<input id="hold-'+kind+'" type="range" min="0" step="1"><small id="stock-'+kind+'"></small></div>').join('');
  panel.onkeydown=e=>{
   if(e.key==='Enter'&&e.target.type==='number')e.target.blur();
  };
  panel.oninput=e=>{
   const input=e.target;
   if(input.type==='range')input.previousElementSibling.value=input.value;
   if(tutorial?.loading&&input.valueAsNumber===tutorial.request.qty)panel.onchange(e);
  };
  panel.onchange=e=>{
   const input=e.target,kind=input.closest('.holdRow').dataset.kind;
   if(tutorial&&(!tutorial.loading||kind!==tutorial.request.kind||input.valueAsNumber!==tutorial.request.qty))return;
   try{
    sim.setLoad(x.id,kind,input.valueAsNumber);
    notify('');save();
   }catch(err){notify(err.message);}
   const actual=sim.loadingOptions(x).find(o=>o.kind===kind);
   if(actual)for(const field of input.closest('.holdRow').querySelectorAll('input'))field.value=actual.qty;
   refreshPlans();render();plot.draw();
   tutorial?.loaded();
  };
 }
 for(const {kind,qty,available,max,compatible} of options){
  const row=panel.querySelector('[data-kind="'+kind+'"]');
  for(const input of row.querySelectorAll('input')){
   input.max=max;
   if(!row.matches(':focus-within'))input.value=qty;
   input.disabled=!max;
   input.setAttribute('aria-describedby','stock-'+kind);
  }
  row.classList.toggle('incompatible',!compatible);
  setText(row.querySelector('small'),msg('На складе')+' '+fmt(available)+' · '+
   (max?msg('до')+' '+fmt(max):holdHint(sim,x,{kind,compatible,available})));
 }
}
function renderServiceLoad(x){
 const field=$('serviceLoad'),input=$('serviceQty'),kind=x&&CLASSES[x.cls][6];
 const show=x&&isService(kind)&&isIdle(x)&&x.port===u.origin&&!x.job&&!x.pair&&!x.host&&!x.reservations.length&&
  !u.request&&sim.s.mode==='dispatcher'&&(kind==='crew'&&sim.openEvacuation(x.port));
 field.hidden=!show;
 const key=show?[x.id,x.port,u.dest,kind].join('|'):'';
 if(field.dataset.key!==key){input.value='0';field.dataset.key=key;}
 if(!show)return;
 const max=sim.pickupLimit(x,u.dest,kind);
 const label=kind==='crew'&&sim.openEvacuation(x.port)?msg('Эвакуировать'):msg('Взять на борт')+' · '+good(kind);
 input.max=max;setText($('serviceLabel'),label+' ('+msg('до')+' '+fmt(max)+')');
}
function routeReadout(opt,x){
 const km=(opt.distance*LY).toExponential(3);
 const metric=(key,value)=>'<div class="metric"><small>'+msg(key)+'</small><strong>'+value+'</strong></div>';
 return '<div class="metrics">'+metric('ДАЛЬНОСТЬ',fmt(opt.distance,3)+' '+msg('св. л.'))+
  metric('ПОЛНОЕ ВРЕМЯ',duration(opt.total))+'</div>'+
  '<div class="sub">'+fmt(opt.distance*LY/AU,1)+' '+msg('а.е.')+' · '+(language==='ru'?km.replace('.',','):km)+' '+msg('км')+'</div>'+
  row('Вылет / прибытие',duration(opt.departure)+' / '+duration(opt.arrival))+
  row('FTL'+(opt.docking?' / '+msg('стыковки'):''),duration(opt.ftl)+(opt.docking?' / '+duration(opt.docking):''))+
  (opt.wait?row('Ожидание окна',duration(opt.wait)):'')+
  (x?row('Свободно на борту',sim.free(x)+' / '+quantity(CAPACITY[x.cls],'units')):'')+
  row('Затраты отдела',quantity(opt.cost,'units'))+
  (opt.carrier?row('Носитель',esc(opt.carrier)):'');
}
function operations(x,q){
 const carriers=plans.filter(p=>p.type===u.route&&p.carrier);
 const sections=[];
 if(x?.job?.plan&&x.job.ride)sections.push(row(x.job.plan,msg('Носитель')+' · '+x.job.ride));
 if($('holdControls').hidden)for(const [kind,qty] of Object.entries(x?.hold||{}))
  sections.push(row(good(kind)+' '+msg('в трюме'),quantity(qty,'units')));
 if(x?.bulk&&$('holdControls').hidden)sections.push(row(good(x.bulk.kind)+' '+msg('в трюме'),quantity(x.bulk.qty,'units')+' · '+stateName(x)));
 sections.push(carrierRoster(x));
 if(carriers.length){
  sections.push('<label class="field">'+msg('Носитель')+'<select id="carrierSelect">'+
   carriers.map(p=>option(p.carrier,p.carrier+' · '+cls(sim.getShip(p.carrier))+' · '+duration(p.total))).join('')+'</select></label>');
 }
 if(q){
  const label=q.id+' · '+(q.state==='done'?good(q.kind):orderLabel(q,GOODS))+' · '+msg(requestStates[q.state]).toLowerCase();
  sections.push('<div class="requestLine">'+btn('request',label,q.id)+(u.request?' · '+msg('в плане'):'')+'</div>');
  if(x&&u.request===q.id&&q.state==='open'){
   const portion=shipmentLabel(x,q);
   if(portion)sections.push(row(good(q.kind),portion));
  }
 }
 sections.push('<div class="opActions">'+btn('stops',msg('Остановки')+(u.queue.length?' · '+u.queue.length:''))+
  (x?btn('telemetry','Телеметрия',x.id):'')+btn('notice','Уведомления')+
  (sim.s.mode==='dispatcher'&&sim.canJumpNow(x)?btn('jumpNow','Перейти в FTL сейчас',x.id):'')+'</div>');
 return sections.join('');
}
let blockedUntil=null;
function tickDispatch(){
 if(blockedUntil==null)return;
 const remaining=Math.max(0,blockedUntil-sim.s.t);
 setText($('dispatchTime'),(language==='en'?'Time remaining · ':'Осталось · ')+duration(remaining));
}
function renderDispatch(issue){
 const button=$('dispatch'),hint=$('dispatchHint');
 button.disabled=Boolean(issue);
 hint.hidden=!issue;
 blockedUntil=issue?.until??null;
 if(issue)button.setAttribute('aria-describedby','dispatchHint');
 else button.removeAttribute('aria-describedby');
 setText($('dispatchReason'),issue?.reason||'');
 setText($('dispatchAction'),issue?.action||'');
 $('dispatchTime').hidden=blockedUntil==null;
 if(blockedUntil==null)setText($('dispatchTime'),'');
 else tickDispatch();
}
function historyControl(id,stack){
 const button=$(id),wrapper=button.parentElement;
 button.disabled=!stack.length;
 if(button.disabled){
  wrapper.tabIndex=0;
  wrapper.setAttribute('aria-describedby',id+'Hint');
  button.setAttribute('aria-describedby',id+'Hint');
 }else{
  wrapper.removeAttribute('tabindex');
  wrapper.removeAttribute('aria-describedby');
  button.removeAttribute('aria-describedby');
 }
}
function shipOption(s){
 const label=s.id+' · '+cls(s),unavailable=!shipAtOrigin(s);
 if(!unavailable)return option(s.id,label+(isIdle(s)&&!s.job?'':' · '+stateName(s)));
 const wait=language==='en'?'wait or select another':'дождитесь или смените борт';
 if(s.host)return option(s.id,label+' · '+msg('На носителе')+' '+s.host+' · '+wait,true);
 if(s.pair||s.job||!isIdle(s)||s.reservations.length){
  const status=isIdle(s)&&!s.job?.lift?(language==='en'?'Busy':'Занят'):stateName(s);
  return option(s.id,label+' · '+status+' · '+wait,true);
 }
 return option(s.id,label+' · '+(language==='en'?'Set departure to ':'Смените отправление на ')+portName(s.port),true);
}
function routeOption(type,active,x){
 const off=type!==active&&!plans.some(p=>p.type===type);
 if(!off)return option(type,type);
 const en=language==='en';
 let why;
 if(!x)why=en?'Select a ship':'Выберите борт';
 else if(!plans.length)why=en?'Change destination':'Смените назначение';
 else if(active)why=en?'Route in progress':'Рейс уже начат';
 else if(!['AET','MANTA'].includes(x.cls))why=en?'Requires AET or MANTA':'Нужен СКАТ или МАНТА';
 else if(type==='INTERCEPT')why=en?'No intercept window · choose DIRECT':'Нет окна перехвата · выберите DIRECT';
 else why=en?'No available carrier route · choose DIRECT':'Нет рейса с носителем · выберите DIRECT';
 return option(type,type+' · '+why,true);
}
function render(){
 if(!sim)return;
 historyControl('mapBack',views.back);
 historyControl('mapForward',views.forward);
 setText($('balance'),quantity(sim.s.balance,'units'));
 $('mode').value=sim.s.mode;
 setText($('fleetNum'),sim.s.ships.length);
 setMarkup($('speed'),'×'+rate+' <kbd>Shift</kbd>');
 setText($('plotSpeed'),rate===1?'':msg('Время')+' ×'+rate);
 const selected=selectedShip();
 sim.loadingShip=u.tab==='console'&&sim.s.mode==='dispatcher'&&!u.shipCleared&&selected&&isIdle(selected)?selected.id:null;
 if(u.tab!=='console'){renderTable();return;}
 if(selected&&isIdle(selected)&&!selected.job&&selected.port!==u.origin&&u.mapShip===selected.id){
  u.origin=selected.port;refreshPlans();
 }
 setText($('origin'),portName(u.origin));setText($('destination'),portName(u.dest));
 const x=selectedShip(),choices=sim.s.ships.filter(s=>s.port===u.origin||s.home===u.origin||s.id===u.ship).sort((a,b)=>Number(!isIdle(a))-Number(!isIdle(b)));
 renderHold(x);renderServiceLoad(x);
 const lifting=renderOrbital(sim,x,u.request&&sim.s.requests.find(q=>q.id===u.request&&q.state==='open'),{
  duration,notify,refresh(commit){
   if(commit){refreshPlans();save();plot.draw();}
   render();
  }
 });
 selectOptions($('ship'),choices.map(shipOption).join(''),u.ship);
 const activeRoute=x?.job?.ride&&x.job.to===u.dest?x.job.plan:null;
 $('route').disabled=Boolean(activeRoute);
 $('routeHint').hidden=!activeRoute;
 if(activeRoute){
  setText($('routeHint'),language==='en'?'Route assigned via '+x.job.ride+'. Wait for release or select another ship.':
   'Назначен рейс с носителем '+x.job.ride+'. Дождитесь отделения или выберите другой борт.');
  $('route').setAttribute('aria-describedby','routeHint');
 }else $('route').removeAttribute('aria-describedby');
 selectOptions($('route'),['DIRECT','CARRIER','INTERCEPT'].map(type=>routeOption(type,activeRoute,x)).join(''),activeRoute||u.route);
 const plan=plans.find(p=>p.type===u.route&&(!u.carrier||p.carrier===u.carrier))||plans.find(p=>p.type===u.route);
 const opt=plan||{distance:0,total:0,departure:0,arrival:0,ftl:0,docking:0,cost:0};
 setMarkup($('routeReadout'),routeReadout(opt,x));
 const q=sim.s.requests.find(r=>r.id===u.request)||sim.s.requests.find(r=>r.port===u.dest&&r.state==='open'&&!r.evacuation&&(x&&sim.freight(x,r.kind)||x?.job?.cargo?.kind===r.kind))||sim.s.requests.find(r=>r.port===u.dest&&r.state==='open')||sim.s.requests.findLast(r=>r.port===u.dest);
 setMarkup($('operations'),operations(x,q));
 setMarkup($('alerts'),sim.s.log.slice(-3).reverse().map(e=>'<div><time>'+clock(e.t)+'</time><span>'+esc(eventText(e.text))+'</span></div>').join(''));
 if($('carrierSelect')){$('carrierSelect').value=opt.carrier;$('carrierSelect').onchange=e=>{u.carrier=e.target.value;render();};}
 renderDispatch(dispatchBlock(sim,x,u,plan,q,lifting));
 setText($('dispatch'),msg(sim.s.mode==='observer'?'Режим наблюдения':x&&!isIdle(x)?'Перенаправить борт':'Отправить борт'));
 const star=w.byId.get(u.sys),body=w.system(u.sys).byId.get(u.body);
 setText($('mapTitle'),msg({sector:'Карта сектора',system:'Карта системы',local:'Орбитальный планшет'}[u.level]));
 $('moons').hidden=u.level!=='local'||!w.system(u.sys).bodies.some(m=>m.kind==='moon'&&m.parent===u.body);
 for(const id of ['sector','system','local'])$(id).classList.toggle('on',u.level===id);
 setMarkup($('mapStrip'),u.mapCleared?'<div>'+msg('Ничего не выбрано')+'</div>':
  '<div><span>'+msg('ВЫБРАНО')+' </span><strong>'+esc(nameOf(u.level==='sector'?star.name:body?.name||star.name))+'</strong></div>'+
  (u.follow&&x?btn('telemetry',x.id+' · '+cls(x)+(x.host?' · '+msg('на')+' '+x.host:''),x.id):btn('object','Карточка объекта'))+
  '<span>'+quantity(w.stats.stars,'objects')+'</span>');
 const moving=sim.s.ships.filter(v=>v.job&&!v.host).sort((a,b)=>(b.phase==='cruise')-(a.phase==='cruise')||b.start-a.start);
 setMarkup($('traffic'),tbl(fleetColumns,moving.slice(0,5).map(trafficRow)));
}
function selectVessel(id){
 const current=sim.getShip(u.mapShip),next=sim.queryShip(id);
 const intent=vesselClickAction(sim,current?.id,next,u.mapShip||null);
 if(intent==='dock'){audio.play('selected');
  modal('СОВЕРШИТЬ СТЫКОВКУ?','<p>'+esc(current.id+' · '+cls(current)+' → '+next.id+' · '+cls(next))+'</p><div id="dockStatus" role="status"></div><div class="opActions">'+btn('dockYes','ДА',current.id+'|'+id)+btn('dockCancel','ОТМЕНА')+'</div>');return;
 }
 if(intent==='menu'){audio.play('selected');return shipDetail(id);}
 action('follow',id);
}
function action(act,id){
 if(act==='page'){page=Math.max(0,page+Number(id));renderTable();return;}
 if(act==='dockCancel'){if($('dialog').open)$('dialog').close();return;}
 if(act==='dockYes'||act==='undockSelected'){
  try{if(act==='dockYes')sim.dockSelected(...id.split('|'));else sim.undockSelected(id);}
  catch(err){if($('dockStatus'))$('dockStatus').textContent=eventText(err.message);else modal('Расстыковка','<p>'+esc(eventText(err.message))+'</p>');return;}
  $('dialog').close();save();refreshPlans();render();plot.draw();return;
 }
 if(act==='jumpNow'){sim.jumpNow(id);refreshPlans();render();plot.draw();save();return;}
 if(act==='ship')return selectVessel(id);if(act==='telemetry')return shipDetail(id);if(act==='request')return openRequest(id);if(act==='notice'){modal('Уведомления','<div class="listbox">'+sim.s.log.slice(-50).reverse().map(e=>'<div class="datum"><strong>'+clock(e.t)+'</strong> '+esc(eventText(e.text))+' '+(e.ship?btn('ship',e.ship,e.ship):'')+'</div>').join('')+'</div>');return;}
 if(act==='world'){setTab('console');const port=w.portMap.get(id);setMap(port.body.depth>1?'local':'system',port.sys,id);return bodyInfo(id);}
 if(act==='object')return bodyInfo(u.level==='sector'?w.system(u.sys).bodies[0].id:u.body);
 if(act==='stops')return openDirectory('stops');
 if(act==='addStop'||act==='clearStops')return;
 if($('dialog').open)$('dialog').close();
 if(act==='component'){setMap('system',id);return bodyInfo(w.system(id).bodies[0].id);}
 if(act==='star'){setMap('system',id);return;}
 if(act==='observed'){const [sys,name]=id.split('|');const b=w.system(sys).bodies.find(b=>b.rawName===name);setMap('local',sys,b.id);return bodyInfo(b.id);}
 if(act==='body'||act==='nearBody'){const sys=id.split(':')[0];setMap(act==='nearBody'||w.system(sys).byId.get(id)?.depth>1?'local':'system',sys,id);if(act==='body')bodyInfo(id);return;}
 if(act==='origin'){remember();chooseOrigin(id);}if(act==='dest'){u.dest=id;u.request=null;}
 if(['assignReq','follow','control'].includes(act)){
  const [requestId,shipId]=act==='assignReq'?id.split('|'):[null,id];
  const request=requestId?sim.s.requests.find(q=>q.id===requestId):null;
  if(requestId&&request?.state!=='open')return;
  const x=sim.queryShip(shipId);
  if(request&&(!isIdle(x)||x.job||x.host||x.pair||x.reservations.length))return openRequest(requestId);
  remember();
  if(u.mapShip&&u.mapShip!==shipId)audio.play('deselected');
  audio.play('selected');u.shipCleared=false;u.mapCleared=false;u.mapShip=x.id;u.ship=x.id;u.origin=x.port;u.request=requestId;u.route='DIRECT';
  const flight=x.host?sim.getShip(x.host)?.job:x.job;
  if(request)u.dest=request.port;
  else if(flight)u.dest=flight.to;
  if(request){
   plot.frameKey=null;plot.zoom=1;u.level='local';
  }
  if(request||act==='follow'){
   audio.stopLocal();u.followLevel=u.level;u.focus=null;u.follow=true;
  }
 }
 refreshPlans();plot.draw();setTab('console');
}
export async function init(sound,progress){
 audio=sound;
 await progress(0);
 db=await new Promise(resolve=>{
  try{
   const req=indexedDB.open('hyperion-dispatch-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('session');
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>resolve(null);
  }catch{resolve(null);}
 });
 await progress(15);
 const brandIcon=new Image();
 brandIcon.src='./icons/terminal.png';
 const [saveData]=await Promise.all([readSave(),loadVesselIcons(),$('bootEmblem').decode(),brandIcon.decode()]);
 await progress(30);
 const [sf,pf]=await Promise.all([fetch('./data/stars.json').then(r=>r.json()),fetch('./data/planets.json').then(r=>r.json())]);
 await progress(50);
 w=createUniverse(sf,pf);
 await progress(70);
 catalogEntries=buildCatalog(w,PROFILES,GOODS);
 const current=matchesCatalog(saveData,w)?saveData:null;
 if(saveData&&!current)await archiveShift(saveData);
 sim=new Simulation(w,current?.engine,current?.ui.request,current?.ui.ship);
 u=current?.ui||{tab:'console',level:'sector',sys:'sol',body:w.ports[0].id,origin:w.ports[0].id,dest:w.ports[1].id,ship:'D0001',route:'DIRECT',request:null,queue:[],focus:null,follow:false,layers:{orbits:true,prediction:true,spheres:true,auto:true,traffic:true,shortage:false,load:false,classes:Object.fromEntries(KEYS.map(c=>[c,true]))}};
 u.layers.systems=systemLayers(u.layers.systems);
 if(u.request&&!sim.s.requests.some(q=>q.id===u.request))u.request=null;
 if(u.shipCleared==null)u.shipCleared=!u.mapShip&&!u.follow;
 if(u.level==='system'&&w.system(u.sys).byId.get(u.body)?.depth>1)u.body=w.system(u.sys).byId.get(u.body).parent;
 plot=new Plot($('map'),sim,u,{readout:(frame,scale,legend,shipLine='')=>{
  setText($('plotLabel'),frame);
  setText($('plotScale'),scale);
  $('plotShip').hidden=!shipLine;setText($('plotShip'),shipLine);
  if(u.level==='system'){
   setMarkup($('legend'),'<i style="background:'+COLORS.industrial+'"></i>'+msg('Промышленный')+
    ' <i style="background:'+COLORS.garrison+'"></i>'+msg('Гарнизон')+
    ' <i style="background:'+COLORS.agrarian+'"></i>'+msg('Аграрный / город')+
    ' <i style="background:'+COLORS.vacant+'"></i>'+msg('Незаселённый'));
  }else setText($('legend'),legend);
 },pick:(pick,double)=>{
  if(pick.type==='ship'&&!double)selectVessel(pick.id);
  if(pick.type==='component')action('component',pick.id);
  if(pick.type==='star'){
   if(double)setMap('system',pick.id);
   else if(u.sys!==pick.id||u.follow||u.mapCleared){
    remember();detachShip();u.mapCleared=false;u.sys=pick.id;const sys=w.system(pick.id);
    u.body=(sys.bodies[1]||sys.bodies[0]).id;render();plot.draw();
   }
  }
  if(pick.type==='body'){
   if(double)setMap('local',u.sys,pick.id);
   else{if(u.body!==pick.id||u.follow||u.mapCleared){remember();u.mapCleared=false;audio.stopLocal();detachShip();if(u.level==='local'&&u.body!==pick.id)u.focus=null;u.body=pick.id;}bodyInfo(pick.id);plot.draw();render();}
  }
 }});
 sim.onRescueDeparture=(ship,request)=>{
  const selected=selectedShip();
  if(selected!==ship&&selected?.host!==ship.id)return;
  u.origin=ship.port;u.dest=ship.job.to;u.request=null;u.route='DIRECT';
  notify('Эвакуация · '+ship.id+' → '+sim.p(request.refuge).name);
 };
 const active=selectedShip(),carrier=active?.host?sim.getShip(active.host):active;
 const savedRescue=carrier?.job?.cargo?.request&&sim.s.requests.find(q=>q.id===carrier.job.cargo.request&&q.evacuation);
 if(savedRescue&&u.dest===savedRescue.port)u.dest=carrier.job.to;
 sim.onAppearance=(port,ship)=>{
  if(document.hidden||u.tab!=='console')return;
  if(audibleHere(u,w,sim.p(port))||u.follow&&u.followLevel!=='sector'&&u.ship===ship)plot.appear(port,ship);
 };
 sim.onSound=(kind,port,ship)=>{
  if(document.hidden)return;
  if(audibleHere(u,w,sim.p(port))||(kind==='ftl'&&u.tab==='console'&&u.follow&&u.followLevel!=='sector'&&u.ship===ship&&u.level==='sector'))audio.play(kind);
 };
 $('newFleetShift').hidden=Boolean(sim.s.fleetRevision===9||slot==='current-v9');
 $('brandMark').getContext('2d').drawImage(brandIcon,0,0);sim.activeSystem=u.level==='sector'?null:u.sys;refreshPlans();setTab(u.tab);plot.draw();showSaveState(current?'Смена восстановлена':'Смена открыта');
 if(saveData&&!current)notify('Каталог портов обновлён. Предыдущая смена сохранена в архиве браузера.');
 document.addEventListener('contextmenu',e=>{
  if(tutorial){e.preventDefault();return;}
  if(!e.target.closest?.('main, .panel, dialog, .nav, .mapPanel'))return;
  e.preventDefault();
  if(!u.mapCleared){remember();detachShip();u.mapCleared=true;plot.draw();render();}
 });
 $('mapBack').onclick=()=>travelHistory('back');$('mapForward').onclick=()=>travelHistory('forward');
 $('tableContent').addEventListener('click',e=>{
  const button=e.target.closest('button.portName');
  if(button&&document.getSelection()?.isCollapsed)copyBodyName(button.dataset.bodyName);
 });
 document.addEventListener('click',e=>{const a=e.target.closest('[data-act]'),b=e.target.closest('[data-tab]');if(a){try{action(a.dataset.act,a.dataset.id);}catch(err){notify(err.message);}}if(b)setTab(b.dataset.tab);});
 $('closeDialog').onclick=()=>$('dialog').close();$('dialog').addEventListener('click',e=>{if(e.target===$('dialog'))$('dialog').close();});
 $('dialogBody').onchange=e=>{if(e.target.dataset.layer)u.layers[e.target.dataset.layer]=e.target.checked;if(e.target.dataset.class)u.layers.classes[e.target.dataset.class]=e.target.checked;
  if(e.target.dataset.systemLayer)u.layers.systems[e.target.dataset.systemLayer]=e.target.checked;
  plot.draw();
 };
 $('origin').onclick=()=>openDirectory('origin');$('destination').onclick=()=>openDirectory('destination');
 $('ship').onchange=e=>action('follow',e.target.value);$('route').onchange=e=>{u.route=e.target.value;u.carrier=null;render();tutorial?.show();};
 $('dispatch').onclick=()=>{try{const x=selectedShip();if(u.request&&!sim.s.requests.some(q=>q.id===u.request&&q.state==='open'))throw Error('Запрос уже занят или закрыт. Выбери открытый запрос.');
  const input=$('serviceQty'),amount=$('serviceLoad').hidden?0:Number(input.value);
  if(!$('serviceLoad').hidden&&!input.reportValidity())return;
  const pickup=amount?{kind:CLASSES[x.cls][6],qty:amount}:null;
  sim.dispatch(x.id,u.dest,{type:u.route,request:u.request,pickup,queue:u.queue,targetCarrier:u.carrier});notify('Приказ принят · '+x.id+' · '+sim.p(u.dest).name);u.queue=[];u.request=null;u.route='DIRECT';refreshPlans();save();render();plot.draw();tutorial?.dispatched();}catch(err){notify(err.message);}};
 $('mode').onchange=e=>{sim.setMode(e.target.value);notify('');render();};$('sources').onclick=info;$('layers').onclick=layers;$('find').onclick=search;
 for(const id of ['sector','system','local'])$(id).onclick=()=>setMap(id);$('moons').onclick=()=>{remember();detachShip();u.focus=null;plot.zoom=plot.satelliteZoom();plot.draw();};$('zoomIn').onclick=()=>plot.scale(1.4);$('zoomOut').onclick=()=>plot.scale(1/1.4);$('recenter').onclick=()=>{remember();detachShip();plot.reset();render();};
 bindDrawer();
 syncFullscreen=bindFullscreen($('mapPanel'),$('fullscreen'),document);
 setText($('clock'),clock(sim.s.t));
 return ()=>{
  // A restored shift at the start time is still an existing shift.
  let first=!saveData&&sim.s.t===2700;
  try{
   first=first&&!localStorage.getItem('hyperion-briefed');
   localStorage.setItem('hyperion-briefed','1');
  }catch{}
  if(!first)return startClock();
  tutorial=createTutorial({sim,setTab,openRequest,clock,duration,plans:()=>plans,
   selectShip:(request,ship)=>action('assignReq',request+'|'+ship),
   finish(){
    tutorial=null;
    render();plot.draw();save();startClock();
   }
  });
  tutorial.show();
 };
}

function startClock(){
 const seen=new Set(),key=kind=>'hyperion-'+kind+'-briefed';
 for(const kind of ['liner','hermes']){
  try{if(localStorage.getItem(key(kind)))seen.add(kind);}catch{}
 }
 let body=tipBody(u);
 function checkLiner(openBody){
  if(tutorial||seen.size===2)return;
  const current=tipBody(u);
  if(!current){body=null;return;}
  if(openBody?openBody!==current:body===current||$('dialog').open)return;
  body=current;
  const queue=tipsAtBody(sim,current,seen);
  if(!queue.length)return;
  if($('dialog').open)$('dialog').close();
  function showNext(){
   const candidate=queue.shift();
   if(!candidate){
    prev=performance.now();
    if(openBody)bodyInfo(openBody);
    return;
   }
   const {kind,ship}=candidate;
   const cargo=(ship.bulk?.qty||0)+Object.values(ship.hold||{}).reduce((n,q)=>n+q,0);
   tutorial=createTutorial({
    tip:{kind,ship,full:cargo>=CAPACITY[ship.cls],icon:vesselSprite,caption:()=>ship.id+' · '+cls(ship)+' · '+portName(ship.port)},
    finish(){
     seen.add(kind);
     try{localStorage.setItem(key(kind),'1');}catch{}
     tutorial=null;showNext();
    }
   });
   tutorial.show();
  }
  showNext();
  return true;
 }
 tipBeforeBody=checkLiner;
 const setSpeed=n=>{if(rate!==n){rate=n;render();}};bindTimeControls(window,document,$('speed'),setSpeed);
 let prev=performance.now(),paint=prev,updated=prev,written=prev,dirty=true,second=-1;
 function frame(now){
  if(!tutorial)checkLiner();
  if(tutorial){prev=now;requestAnimationFrame(frame);return;}
  const elapsed=(now-prev)/1000;prev=now;if(elapsed>0&&sim.advance(elapsed*rate))dirty=true;
  const t=Math.floor(sim.s.t);
  if(t!==second){setText($('clock'),clock(t));tickOrbital(selectedShip(),sim.s.t,duration);tickDispatch();second=t;}
  if(now-paint>130){if(u.tab==='console')plot.draw();paint=now;}
  const activeShip=selectedShip();
  const movingPlan=u.tab==='console'&&activeShip&&(activeShip.phase==='cruise'||plans.some(p=>p.type==='INTERCEPT'||p.type==='CARRIER'&&!isIdle(activeShip)));
  const operationEnded=u.tab==='console'&&blockedUntil!=null&&sim.s.t>=blockedUntil;
  if(operationEnded||((dirty||movingPlan)&&now-updated>500&&document.getSelection()?.isCollapsed)){
   if(u.tab==='console'&&!$('dialog').open)refreshPlans();
   render();dirty=false;updated=now;
  }
  if(now-written>7000){save();written=now;}requestAnimationFrame(frame);}
 requestAnimationFrame(frame);
 window.addEventListener('pagehide',save);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)save();});
}

