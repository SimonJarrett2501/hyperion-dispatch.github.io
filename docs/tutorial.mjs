import {language,msg,numberLocale} from './locale.mjs';
import {GOODS} from './engine/world.mjs';

const tr=(ru,en)=>language==='en'?en:ru;
const plural=new Intl.PluralRules('ru');
const genitive={
 fuel:'топлива',food:'провизии',ore:'руды',metal:'готового металла',
 oil:'углеводородов',ice:'льда',salt:'солей',crew:'личного состава',defense:'обороны'
};
export function cargoAmount(kind,n){
 const num=n.toLocaleString(numberLocale);
 if(language==='en')return num+(n===1?' unit of ':' units of ')+msg(GOODS[kind]).toLowerCase();
 const form=plural.select(n);
 if(kind==='machines')return num+' '+{one:'машину',few:'машины',many:'машин'}[form];
 if(kind==='parts')return num+' '+{one:'запчасть',few:'запчасти',many:'запчастей'}[form];
 const unit={one:'единица',few:'единицы',many:'единиц'}[form];
 return num+' '+unit+' '+genitive[kind];
}

// Follow the registry's newest-first order. Evacuations and preloaded orbital
// liners cannot teach surface loading, even if they could meet the contract.
export function findLesson(sim){
 for(let i=sim.s.requests.length-1;i>=0;i--){
  const q=sim.s.requests[i];
  if(q.state!=='open'||q.priority!=='Срочный'||q.evacuation||q.deadline<=sim.s.t||q.delivered||q.inTransit)continue;
  const candidates=sim.requestCandidates(q).filter(({ship})=>{
   if(ship.cls==='HERMES'||ship.phase!=='idle'||sim.p(ship.port).body.kind==='station')return false;
   return sim.loadingOptions(ship).some(o=>o.kind===q.kind&&o.compatible&&!o.qty&&o.max>=q.qty);
  });
  if(candidates.length)return {q,candidates,ship:candidates[0].ship};
 }
 return null;
}

const screens=[
 ['Терминал','Выбирайте борт, планируйте рейс и следите за полётом на карте.','Choose a ship, plan its flight and track it on the map.'],
 ['Флот','Здесь можно найти любой борт и проверить его состояние.','Find any ship and check its status.'],
 ['Миры','В каталоге указано, что производит каждый обитаемый мир.','Look up each inhabited world and what it produces.'],
 ['Запросы','Здесь миры запрашивают снабжение и помощь с эвакуацией.','Review requests for supplies and evacuations.'],
 ['Журнал','Здесь записаны приказы, события смены и операции по счёту отдела.','Review orders, shift events and the department’s finances.']
];
const steps=['welcome','tabs','requests','urgent','ship','load','route','send','speed','complete'];
const $=id=>document.getElementById(id);
const rect=node=>node.getBoundingClientRect();
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
function element(parent,tag,text,cls){
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 el.textContent=text;parent.append(el);return el;
}

// Only the actual controls used in this step and the briefing should receive
// input. In particular, a tab press must not reach the map behind the shade.
function limitInput(root,allowed,signal){
 for(const node of root.children){
  if(!(node instanceof HTMLElement)||node.hidden||node.inert||allowed.includes(node))continue;
  if(allowed.some(el=>node.contains(el)))limitInput(node,allowed,signal);
  else{
   node.inert=true;
   signal.addEventListener('abort',()=>{node.inert=false;});
  }
 }
}

export function createTutorial({sim,setTab,openRequest,selectShip,plans,clock,duration,finish}){
 const card=$('tour'),text=$('tourText'),next=$('tourNext'),skip=$('tourSkip');
 const veil=$('tourVeil'),pointer=$('tourPointer'),dialog=$('dialog');
 let step='welcome',lesson,controller,targets=[],anchor,sent=false,draft=0;
 function clear(){
  controller?.abort();
  if(card.parentElement!==document.body)document.body.append(card);
  dialog.classList.remove('tourRequest');
  for(const el of targets)el.classList.remove('tourLit','tourFrame');
  targets=[];anchor=null;pointer.hidden=true;
 }
 function end(){
  clear();
  if(dialog.open)dialog.close();
  card.hidden=veil.hidden=true;
  skip.onclick=next.onclick=null;
  document.documentElement.classList.remove('tourActive');
  finish();
 }
 function advance(){
  if(step==='complete')return end();
  if(step==='requests'){
   lesson=findLesson(sim);
   if(!lesson){end();setTab('requests');return;}
   setTab('requests');
  }
  if(step==='ship'){
   clear();
   selectShip(lesson.q.id,lesson.ship.id);
  }
  step=steps[steps.indexOf(step)+1];
  show();
 }
 function place(){
  if(step==='ship')return;
  const w=document.body.clientWidth,h=window.innerHeight,pad=12,gap=32;
  card.style.maxHeight=(h-2*pad)+'px';
  const width=card.offsetWidth;
  let left=(w-width)/2,top=(h-card.offsetHeight)/2;
  if(anchor){
   const a=rect(anchor);
   const bounds=targets.map(rect),first=Math.min(...bounds.map(t=>t.top)),last=Math.max(...bounds.map(t=>t.bottom));
   const edge=Math.min(...bounds.map(t=>t.left));
   const side=['load','route','send'].includes(step)&&edge>=width+gap+pad;
   if(side){
    left=edge-width-gap;
    top=(first+last-card.offsetHeight)/2;
   }else{
    left=step==='tabs'?rect($('mapPanel')).left:a.left+a.width/2-width/2;
    const offset=step==='tabs'?14:gap;
    const below=h-last-offset-pad,above=first-offset-pad;
    const under=below>=card.offsetHeight||below>=above;
    card.style.maxHeight=Math.max(80,under?below:above)+'px';
    top=under?last+offset:first-offset-card.offsetHeight;
    if(['requests','urgent','speed'].includes(step)){
     pointer.hidden=false;
     pointer.classList.toggle('down',!under);
     pointer.style.left=(a.left+a.width/2)+'px';
     pointer.style.top=(under?last+5:first-gap+4)+'px';
    }
   }
  }
  card.style.left=Math.round(clamp(left,pad,w-width-pad))+'px';
  card.style.top=Math.round(clamp(top,pad,h-card.offsetHeight-pad))+'px';
 }
 function align(){
  if(step==='ship'){
   dialog.scrollTop=0;
   dialog.querySelector('.listbox').scrollTop=0;
   if(rect(anchor).bottom>rect(dialog).bottom-8)dialog.scrollTop+=rect(anchor).bottom-rect(dialog).bottom+12;
   return;
  }
  if(!anchor){window.scrollTo(0,0);place();return;}
  const h=window.innerHeight;
  card.style.maxHeight=(h-24)+'px';
  const start=Math.min(...targets.map(t=>rect(t).top)),bottom=Math.max(...targets.map(t=>rect(t).bottom));
  const side=['load','route','send'].includes(step)&&Math.min(...targets.map(t=>rect(t).left))>=card.offsetWidth+44;
  const y=side?(h-bottom+start)/2:Math.min(h*.21,Math.max(14,h-card.offsetHeight-(bottom-start)-48));
  window.scrollBy(0,Math.round(start-Math.max(14,y)));
  place();
 }
 function show(){
  clear();
  controller=new AbortController();
  const {signal}=controller;
  card.dataset.step=step;card.hidden=veil.hidden=false;
  veil.classList.toggle('light',step==='welcome'||step==='complete');
  document.documentElement.classList.add('tourActive');
  text.replaceChildren();
  const q=lesson?.q;
  const allow=[card];
  const number=steps.indexOf(step)+1;
  $('tourIndex').textContent=String(number).padStart(2,'0')+' / '+steps.length;
  $('tourProgress').style.setProperty('--step',number);
  $('tourOffice').textContent=tr('ЦВКЛ','TsVKL');
  next.hidden=['urgent','ship','load'].includes(step);
  next.textContent=['welcome','requests'].includes(step)?tr('ПРОДОЛЖИТЬ','CONTINUE'):tr('ОК','OK');
  skip.hidden=step==='complete';skip.textContent=tr('ПРОПУСТИТЬ','SKIP');
  const line=(ru,en)=>element(text,'p',tr(ru,en));
  const title=(ru,en)=>element(text,'h2',tr(ru,en));
  function mark(el,frame=true){
   el.classList.add('tourLit');if(frame)el.classList.add('tourFrame');
   targets.push(el);anchor??=el;
  }
  function onSelect(button){
   anchor=button;allow.push(button);
   button.addEventListener('click',e=>{e.stopPropagation();advance();},{signal});
  }
  if(step==='welcome'){
   title('ПРИВЕТСТВУЕМ, ДИСПЕТЧЕР!','WELCOME, DISPATCHER!');
   line('ВЫ БЫЛИ ПОВЫШЕНЫ В ДОЛЖНОСТИ ДО РУКОВОДИТЕЛЯ ОТДЕЛА ЦЕНТРАЛЬНОГО СЕКТОРА ЦВКЛ.',
    'YOU HAVE BEEN PROMOTED TO HEAD OF THE CENTRAL SECTOR DEPARTMENT AT TsVKL.');
   line('КРАТКИЙ ЭКСКУРС НАЧНЁТСЯ ПО ВАШЕЙ ГОТОВНОСТИ.','THE BRIEFING WILL BEGIN WHEN YOU ARE READY.');
  }else if(step==='tabs'){
   mark($('tabs'),false);
   const list=element(text,'div','','tourScreens');
   for(const [name,ru,en] of screens){
    const box=element(list,'section','');
    element(box,'h3',msg(name));element(box,'p',tr(ru,en));
   }
  }else if(step==='requests'){
   line('Удовлетворим запрос одного из миров.','Let’s fulfill a request from one of the worlds.');
   const button=document.querySelector('#tabs [data-tab="requests"]');
   mark(button);onSelect(button);
  }else if(step==='urgent'){
   const button=$('tableContent').querySelector('[data-act="request"][data-id="'+q.id+'"]');
   $('tableContent').scrollLeft=0;
   mark(button.closest('tr'));onSelect(button);
   line('Этот запрос срочный! Его удовлетворяем в первую очередь. Нажмите на идентификатор запроса '+q.id+' слева.',
    'This request is urgent! It takes priority. Select the request ID '+q.id+' on the left.');
  }else if(step==='ship'){
   dialog.classList.add('tourRequest');
   openRequest(q.id,lesson.candidates);
   $('dialogBody').querySelector('h3').before(card);
   const button=$('dialogBody').querySelector('[data-act="assignReq"]');
   mark(button);onSelect(button);
   const reward=q.reward.toLocaleString(numberLocale),due=clock(q.deadline);
   line('За выполнение отдел получит '+reward+' ед. Доставите груз до '+due+' по времени смены — получите премию.',
    'The department earns '+reward+' units for delivery. Deliver before '+due+' on the shift clock to earn a bonus.');
   line('Выберите ближайший корабль из предложенных. Все эти корабли находятся в космопортах, где есть груз для этого срочного запроса.',
    'Select the nearest ship. Every ship listed here is at a spaceport with enough cargo to fulfill this urgent request.');
   dialog.addEventListener('cancel',e=>e.preventDefault(),{signal});
   dialog.addEventListener('click',e=>{if(e.target===dialog)e.stopImmediatePropagation();},{capture:true,signal});
  }else if(step==='load'){
   const slider=$('hold-'+q.kind),row=slider.closest('.holdRow');
   mark($('holdControls'),false);
   row.classList.add('tourCargo');signal.addEventListener('abort',()=>row.classList.remove('tourCargo'));
   allow.push(row);anchor=slider;
   slider.value=slider.previousElementSibling.value=draft;
   row.addEventListener('input',e=>{
    if(e.target.validity.valid&&Number.isFinite(e.target.valueAsNumber)){
     draft=e.target.valueAsNumber;
     slider.value=draft;
    }
   },{signal});
   const amount=cargoAmount(q.kind,q.qty);
   line('По запросу '+q.id+' нужно доставить '+amount+'. Установите ползунок «'+msg(GOODS[q.kind])+'» на '+q.qty+'.',
    'Request '+q.id+' calls for '+amount+'. Set the '+msg(GOODS[q.kind])+' slider to '+q.qty+'.');
   $('holdControls').scrollTop=0;
   if(rect(row).bottom>rect($('holdControls')).bottom)$('holdControls').scrollTop=rect(row).top-rect($('holdControls')).top-6;
  }else if(step==='route'){
   mark($('route'));mark($('routeReadout').querySelector('.metric:last-child'));allow.push($('route'));
   line('Если поблизости есть носитель, челнок может доставить груз значительно быстрее. Сравнивайте время для DIRECT и CARRIER. Операция может стоить дороже, но сверхурочные никто не отменял!',
    'With a carrier nearby, a shuttle can deliver cargo much faster. Compare the flight times for DIRECT and CARRIER. The operation may cost more, but there’s always overtime pay!');
   const options=plans(),carrier=options.find(p=>p.type==='CARRIER');
   if(carrier){
    const comparison=element(text,'div','','tourTimes');
    for(const p of [options.find(p=>p.type==='DIRECT'),carrier]){
     const row=element(comparison,'div','');
     element(row,'b',p.type);element(row,'span',duration(p.total));
     element(row,'span',p.cost.toLocaleString(numberLocale)+tr(' ед.',' units'));
    }
   }
  }else if(step==='send'){
   mark($('dispatch'));
   if(sent){
    line('Приказ принят. Экипаж и бригады космопортов сделают всё сами.','Order accepted. The crew and the spaceport teams will take it from here.');
   }else{
    allow.push($('dispatch'));
    line('Всё готово к отправке! Отдавайте приказ, и корабль взлетит. Дальше экипаж и бригады космопортов сделают всё сами.',
     'Ready for departure! Give the order and the ship will take off. The crew and the spaceport teams will handle the rest.');
    element(text,'small',tr('«ОК» оставит рейс в плане без отправки.','OK keeps the flight planned without sending the ship.'));
   }
  }else if(step==='speed'){
   mark($('speed'));
   element(text,'h3','P. S.');
   line('Не обязательно ждать целый час, пока челнок долетит до границы сектора. Зажмите Shift, чтобы ускорить время в 10 раз, а если зажать ещё и Ctrl, то в 50!',
    'No need to wait an hour for a shuttle to reach the edge of the sector. Hold Shift to run at 10× speed, or hold Ctrl and Shift together for 50×!');
  }else if(step==='complete'){
   title('БЛАГОДАРИМ ЗА ПРОХОЖДЕНИЕ ЭКСКУРСА.','THANK YOU FOR COMPLETING THE BRIEFING.');
   line('ХОРОШЕЙ СМЕНЫ, ТОВАРИЩ!','HAVE A GOOD SHIFT, COMRADE!');
   next.textContent=tr('НАЧАТЬ СМЕНУ ОФИЦИАЛЬНО','OFFICIALLY START THE SHIFT');
  }
  limitInput(step==='ship'?dialog:document.body,allow,signal);
  card.scrollTop=0;
  (next.hidden?anchor:next).focus({preventScroll:true});
  align();
  window.addEventListener('resize',align,{signal});
  window.visualViewport?.addEventListener('resize',align,{signal});
  window.addEventListener('scroll',place,{passive:true,signal});
 }
 skip.onclick=end;next.onclick=advance;
 return {
  show,
  get request(){return lesson?.q;},
  get loading(){return step==='load';},
  loaded(){
   if(step==='load'&&lesson.ship.hold?.[lesson.q.kind]===lesson.q.qty)advance();
  },
  dispatched(){if(step==='send'){sent=true;show();}}
 };
}
