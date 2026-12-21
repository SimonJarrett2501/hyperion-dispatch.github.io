import {language,msg,quantity} from './locale.mjs';
import {canCarry,canSupply,CLASSES,GOODS,KEYS} from './engine/world.mjs';
import {isIdle,requestLoad} from './engine/sim.mjs?v=cec915b2';

const tr=(ru,en)=>language==='en'?en:ru;
const block=(reason,action,until=null)=>({reason,action,until});
const bringShuttle=()=>tr('Направьте сюда свободный СКАТ или дождитесь его возвращения.',
 'Send an empty AET here or wait for one to return.');
const noShuttle=()=>tr('На поверхности нет свободных СКАТов.','No AETs are free on the surface.');
const freeBerth=()=>tr('Отстыкуйте один из бортов через меню носителя.',
 'Undock a ship from the carrier menu.');
const changeShip=()=>tr('Выберите другой борт в карточке запроса.','Choose another ship in the request details.');
const outOfStock=()=>tr('Запас исчерпан. Дождитесь пополнения или смените порт.',
 'Out of stock. Wait for supplies or change ports.');

export function holdHint(sim,x,item){
 if(!item.compatible){
  const ships=KEYS.filter(k=>canCarry(k,item.kind)).map(k=>msg(CLASSES[k][0])).join(' / ');
  return tr('Борт несовместим. Выберите ','Incompatible ship. Select ')+ships+'.';
 }
 if(!item.available)return outOfStock();
 if(x.cls==='HERMES'&&sim.needsTender(x,null)){
  if(x.aboard.length>=CLASSES.HERMES[4])return tr('Нет места для СКАТа. ','No berth for an AET. ')+freeBerth();
  if(sim.free(x)>0)return tr('Место зарезервировано для СКАТа. Уменьшите другой груз.',
   'Space reserved for an AET. Reduce another load.');
 }
 return tr('Нет места. Уменьшите другой груз или смените борт.',
  'No space left. Reduce another load or switch ships.');
}

export function liftHint(sim,c,plan,request){
 if(plan.valid)return '';
 if(!plan.total&&request&&!request.evacuation&&sim.freight(c,request.kind)>=requestLoad(c,request)){
  return tr('Весь груз для '+request.id+' на борту. Нажмите «Отправить борт» ниже.',
   'All cargo for '+request.id+' is aboard. Select “Dispatch ship” below.');
 }
 if(!sim.free(c))return tr('Трюм заполнен. Разгрузите лайнер или выберите другой борт.',
  'Hold full. Unload the liner or choose another ship.');
 if(c.aboard.length>=CLASSES.HERMES[4])return tr('Все узлы стыковки заняты. ','All docking ports are occupied. ')+freeBerth();
 if(plan.mode==='DOCK'&&sim.free(c)<80)return tr('Для СКАТа нужно 80 ед. Выберите TRANSFER или освободите место.',
  'Each AET needs 80 units. Select TRANSFER or free up space.');
 if(!plan.team.length)return noShuttle()+' '+bringShuttle();
 if(!Object.values(plan.available).some(n=>n>0))return outOfStock();
 return tr('Количество к погрузке не задано. Передвиньте ползунок или введите число.',
  'No amount set for loading. Move a slider or enter a number.');
}

function requestBlock(sim,x,q){
 if(!q||q.state!=='open'){
  const reason=!q?tr('Запрос снят.','Request withdrawn.'):
   q.state==='done'?tr('Запрос '+q.id+' уже выполнен.','Request '+q.id+' is complete.'):
   q.holder?tr('Запрос '+q.id+' уже выполняет '+q.holder+'.',q.holder+' is handling request '+q.id+'.'):
    tr('Запрос '+q.id+' уже назначен.','Request '+q.id+' is already assigned.');
  return block(reason,tr('Выберите другой запрос или смените назначение.',
   'Select another request or change the destination.'));
 }
 if(sim.canSupplyRequest(x,q))return null;
 const wanted=requestLoad(x,q),needed=wanted-sim.freight(x,q.kind);
 if(!canCarry(x.cls,q.kind))return block(tr('Борт '+x.id+' не подходит для этого запроса.',
  'Ship '+x.id+' cannot handle this request.'),changeShip());
 if(q.evacuation)return block(tr('Для эвакуации недостаточно места.','Not enough space for evacuation.'),changeShip());
 const goods=msg(GOODS[q.kind]);
 if(!canSupply(sim.p(x.port),q.kind)||x.orbitScale)return block(
  tr('Здесь нельзя пополнить запас «'+goods+'».','Cannot load '+goods+' here.'),changeShip());
 const orbital=x.cls==='HERMES'&&x.phase==='orbit';
 if(orbital&&x.aboard.length>=CLASSES.HERMES[4])return block(
  tr('Все узлы стыковки заняты.','All docking ports are occupied.'),freeBerth());
 const space=orbital?sim.free(x):sim.loadSpace(x,q.port);
 if(space<needed)return block(tr('Нужно ещё '+quantity(needed,'units')+', свободно '+space+'.',
  'Need '+quantity(needed,'units')+' more, only '+space+' free.'),
  tr('Уменьшите другой груз или выберите более вместительный борт.',
   'Reduce another load or choose a larger ship.'));
 const stock=Math.floor(sim.s.ports[x.port].stock[q.kind]);
 if(stock<needed)return block(tr(goods+' · требуется ещё '+quantity(needed,'units')+', на складе '+stock+'.',
  goods+' · need '+quantity(needed,'units')+' more, '+stock+' in stock.'),
  tr('Дождитесь пополнения или выберите другой борт в запросе.',
   'Wait for supplies or choose a different ship in the request.'));
 if(orbital&&!sim.s.ships.some(s=>sim.surfaceShuttle(s,x.port)))return block(noShuttle(),bringShuttle());
 return block(tr('Борт не может выполнить запрос '+q.id+'.','Ship cannot fulfill '+q.id+'.'),changeShip());
}

// A disabled order always has a matching explanation. Deadlines are in shift time.
export function dispatchBlock(sim,x,ui,plan,q,draft){
 const observer=sim.s.mode!=='dispatcher',job=x?.job,lift=job?.lift;
 const switchMode=()=>tr('Переключите режим на «Диспетчер».','Switch to Dispatcher mode.');
 if(lift){
  const returning=lift.loaded===lift.total;
  const reason=returning?
   tr('«Гермес» '+x.id+' загружен. '+(lift.active===1?'СКАТ возвращается':'СКАТы возвращаются')+' на поверхность.',
    'Hermes '+x.id+' is loaded. '+(lift.active===1?'The AET is':'The AETs are')+' returning to the surface.'):
   tr('Идёт погрузка на «Гермес» '+x.id+'.','Hermes '+x.id+' is being loaded.');
  let action;
  if(lift.flight)action=tr('Дождитесь окончания погрузки. Лайнер отправится автоматически.',
   'Wait for loading to finish. The liner will depart automatically.');
  else if(observer)action=switchMode();
  else if(ui.request&&(!q||q.id!==ui.request||q.state!=='open'))action=tr(
   'Дождитесь окончания погрузки и выберите другой запрос.',
   'Wait for loading to finish and choose another request.');
  else if(x.port===ui.dest)action=tr('Дождитесь окончания погрузки и выберите назначение.',
   'Wait for loading to finish and choose a destination.');
  else if(returning)action=tr('Дождитесь посадки и нажмите «Отправить борт».',
   'Wait for landing, then select “Dispatch ship”.');
  else action=tr('Дождитесь окончания погрузки и нажмите «Отправить борт».',
   'Wait for loading to finish, then select “Dispatch ship”.');
  return block(reason,action,lift.until);
 }
 if(observer)return block(tr('В режиме наблюдения приказы недоступны.','Orders are disabled in observer mode.'),switchMode());
 if(!x)return block(tr('Борт не выбран.','No ship selected.'),
  tr('Выберите борт или другой порт отправления.','Choose a ship or another departure port.'));
 if(job?.shuttleTask||job?.returningTo){
  const id=job.returningTo||job.ride;
  const reason=job.returningTo?tr(x.id+' возвращается от носителя '+id+'.',x.id+' is returning from '+id+'.'):
   job.shuttleTask==='load'?tr(x.id+' загружает носитель '+id+'.',x.id+' is loading carrier '+id+'.'):
   tr(x.id+' разгружает носитель '+id+'.',x.id+' is unloading carrier '+id+'.');
  return block(reason,tr('Дождитесь окончания операции или выберите другой челнок.',
   'Wait for the operation to finish or select another shuttle.'));
 }
 if(x.pair)return block((x.phase==='undock'?tr('Расстыковка с ','Undocking from '):tr('Стыковка с ','Docking with '))+x.pair+'.',
  tr('Дождитесь завершения манёвра.','Wait for the maneuver to finish.'),x.end);
 if(x.phase==='carried')return block(tr(x.id+' на борту носителя '+x.host+'.',x.id+' is aboard carrier '+x.host+'.'),
  sim.canUndock(x)?tr('Откройте карточку борта и нажмите «Расстыковаться».','Open the ship details and select “Undock”.'):
  tr('Дождитесь отделения или выберите носитель.','Wait for release or select the carrier.'));
 if(isIdle(x)){
  if(job?.offload||job?.releasing)return block(tr('Идёт разгрузка '+x.id+'.','Unloading '+x.id+'.'),
   tr('Дождитесь передачи груза челнокам.','Wait for cargo transfer to finish.'));
  if(x.reservations.length||x.waitingBoard)return block(
   tr('Борт '+x.id+' ожидает стыковки.','Ship '+x.id+' is waiting for docking.'),
   tr('Дождитесь прибытия челноков или выберите другой борт.','Wait for the shuttles or choose another ship.'));
  if(job&&x.cls==='HERMES'&&(job.cargo||job.rescue))return block(
   job.rescue?tr('Эвакуация ожидает СКАТа.','Evacuation is waiting for an AET.'):
   tr('Для разгрузки '+x.id+' нужен СКАТ.',x.id+' needs an AET to unload.'),bringShuttle());
  if(job)return block(tr('Борт '+x.id+' занят обслуживанием.',x.id+' is being serviced.'),
   tr('Дождитесь завершения или выберите другой борт.','Wait for service to finish or choose another ship.'));
 }
 if(ui.request){
  const issue=requestBlock(sim,x,q?.id===ui.request?q:null);
  if(issue)return issue;
 }
 if(draft)return block(tr('Груз для '+x.id+' выбран. Погрузка ещё не началась.',
  'Cargo selected for '+x.id+'. Loading has not started.'),
  ui.request?tr('Нажмите «Начать погрузку» в разделе «Орбитальная погрузка».','Select “Start loading” under “Orbital loading”.'):
  tr('Нажмите «Начать погрузку» выше или обнулите ползунки.',
   'Select “Start loading” above or reset the sliders to zero.'));
 if(!plan)return block(ui.origin===ui.dest?tr('Порты отправления и назначения совпадают.',
  'Departure and destination are the same.'):tr('Маршрут недоступен.','Route unavailable.'),
  tr('Выберите другой пункт назначения.','Choose another destination.'));
 if(job?.evacTender)return block(tr('Челнок поднимает людей к лайнеру.','The shuttle is evacuating passengers.'),
  tr('Дождитесь стыковки или выберите другой борт.','Wait for docking or select another ship.'));
 if(x.phase==='hold')return block(tr('Борт ожидает стыковки.','Waiting to dock.'),
  tr('Дождитесь завершения стыковки.','Wait for docking to finish.'));
 if(!isIdle(x)&&job?.to===ui.dest&&plan.type!=='CARRIER')return block(
  tr('Борт '+x.id+' уже следует в этот порт.',x.id+' is already bound for this port.'),
  tr('Для перенаправления смените назначение.','Choose another destination to reroute.'));
 return null;
}
