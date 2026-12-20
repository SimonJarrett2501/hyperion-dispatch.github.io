import {CAPACITY,generateRosters,specializeFleet,HELIOS_FLEET} from './fleet.mjs?v=45f638fa';
import {CLASSES,MILITARY,KEYS,GOODS,canCarry,cargoKinds,canRequest,canSupply,isService,demandQuantity,demandLevel,hash,rng} from './world.mjs';
import {AU,LY,DAY,TAU,ZERO,add,sub,mul,dist,norm,mix,ephemeris,atGate,parking,approachEntry,localReference,integratedArc,arcAt} from './physics.mjs?v=8168a5ca';
export const CONFIG={opening:180000,allocation:3800,allocationInterval:900,stockUnit:32,bonusFraction:.32,version:5};
const idle=s=>s.phase==='idle'||s.phase==='orbit';
export const isIdle=idle;
export const phaseName={idle:'В космопорте',orbit:'На орбите',depart:'Выход на траекторию',cruise:'В сверхсветовом полёте',arrive:'Орбитальный захват',waitIntercept:'Ожидание окна перехвата',seek:'Перехват носителя',dock:'Стыковка',undock:'Расстыковка',carried:'На носителе',hold:'Ожидание стыковки'};
export const classInfo=s=>CLASSES[typeof s==='string'?s:s.cls];
const station=p=>p?.body.kind==='station';
const isBulk=cls=>cls==='KARAKUM'||cls==='SAYAN';
const berthSpace=cls=>cls==='GOLIATH'?0:80;
export function stockOnBoard(x,kind){
 return (x.bulk?.kind===kind?x.bulk.qty:0)+(x.hold?.[kind]||0);
}
// A foundry can ship a factory's metal order in shuttle-sized consignments.
// Keep the original order and deadline until the last consignment is delivered.
export function requestLoad(x,q){
 const remaining=q.qty-(q.delivered||0);
 return x.cls==='AET'&&q.kind==='metal'?Math.min(CAPACITY.AET,remaining):remaining;
}
function occupied(x){
 return berthSpace(x.cls)*x.aboard.length+(x.bulk?.qty||0)+(x.hold?Object.values(x.hold).reduce((a,b)=>a+b,0):0)+(x.job?.cargo?.qty||x.interruptedRoute?.cargo?.qty||0);
}
// A class alone gives the rated (fully loaded) time. Reservations affect space, not mass.
export function secondsFor(ship,port,additional=0){
 let seconds=classInfo(ship)[3]*60;
 if(isBulk(ship.cls)){
  const capacity=CAPACITY[ship.cls],empty=30*60;
  const load=Math.min(capacity,Math.max(0,occupied(ship)+additional));
  seconds=empty+(seconds-empty)*load/capacity;
 }
 return seconds/(station(port)?20:1);
}
export function operationCost(cls,time){return Math.round(CLASSES[cls][7]*(35+time*.024));}
export function requestPay(req,t){return {reward:req.reward,bonus:t<req.deadline?Math.round(req.reward*CONFIG.bonusFraction):0};}
const available=(p,c,i,random)=>({id:'D'+String(i).padStart(4,'0'),cls:c,home:p.id,port:p.id,phase:c==='HERMES'&&!station(p)?'orbit':'idle',mode:'AUTONOMOUS',start:0,end:null,job:null,path:null,aboard:[],reservations:[],host:null,history:[],queue:[],orbitPhase:random()*TAU});
export class Simulation{
 constructor(world,saved=null,plannedRequest=null,selectedShip=null){
  const earth=world.portMap.get('sol:earth').body,helios=world.portMap.get('sol:helios').body;
  this.stagingScale=1+(helios.a/earth.r-1)/2;
  this.w=world;this.arcs=new Map();this.activeSystem=null;
  if(saved){if(saved.version!==CONFIG.version)throw Error('Другая версия смены');this.s=saved;}
  else this.s={version:CONFIG.version,fleetRevision:9,t:0,balance:CONFIG.opening,mode:'dispatcher',ships:[],ports:{},requests:[],log:[],ledger:[],seq:0,reqSeq:0,nextAuto:0,nextEconomy:180,nextAllocation:CONFIG.allocationInterval,turn:0};
  const missingHub=!this.s.ports['sol:helios'];
  if(!saved||saved.economyRevision!==7)this.initialize();
  if(!this.s.baseRevision||missingHub){
   const s=this.s,hub=this.p('sol:helios'),random=rng(hash('helios:reinforcement'));
   let number=s.ships.reduce((n,x)=>Math.max(n,Number(x.id.slice(1))),0);
   const stationFleet=s.ships.filter(x=>x.home===hub.id);
   for(const [cls,total] of Object.entries(HELIOS_FLEET)){
    const count=stationFleet.filter(x=>x.cls===cls).length;
    for(let i=count;i<total;i++)s.ships.push(available(hub,cls,++number,random));
   }
   if(saved&&!s.baseRevision){
    // An old shift keeps its actual ship positions. Rebase only unused, uncommitted hulls.
    const transfers=specializeFleet(world.ports,s.ships,x=>x.id!==selectedShip&&x.port===x.home&&!x.history.length&&this.canTransfer(x));
    if(transfers.length)s.transfers=transfers.map(x=>x.id);
   }
   s.baseRevision=1;
  }
  this.byShip=new Map(this.s.ships.map(s=>[s.id,s]));

  if(!this.s.reserveRevision){
   for(const p of world.ports){
    this.addReserves(p);
   }
   for(const q of this.s.requests)if(q.state==='open'){
    if(q.kind==='crew'&&q.priority==='Срочный')q.evacuation=true;
   }
   this.s.reserveRevision=1;
  }
  if(saved&&!saved.lunarFactory)this.updateLunarFactory();
  this.s.lunarFactory=true;
  if(!this.s.demandRevision){
   if(saved)this.rebalanceRequests(plannedRequest);
   this.s.demandRevision=1;
  }
  if(!this.s.bulkOrbitRevision){
   for(const x of this.s.ships)if(isBulk(x.cls))this.prepareBulk(x,true);
   this.s.bulkOrbitRevision=1;
  }
  if(!saved){this.advance(2700);this.log('Смена диспетчера открыта.');}
 }
 updateLunarFactory(){
  const s=this.s,moon=this.p('sol:moon');
  for(const port of Object.values(s.ports))delete port.stock.goods;
  // Keep committed shipments and their original volume together through transshipment.
  for(const ship of s.ships){
   for(const cargo of [ship.job?.cargo,ship.interruptedRoute?.cargo,ship.bulk]){
    if(cargo?.kind==='goods')cargo.kind='parts';
   }
  }
  s.requests=s.requests.filter(q=>{
   if(q.state==='open'&&!q.delivered&&!q.inTransit){
    if(q.kind==='goods'||q.port===moon.id&&!canRequest(moon,q.kind))return false;
   }
   if(q.kind==='goods')q.kind='parts';
   return true;
  });
 }
 addReserves(p){
    const stock=this.s.ports[p.id].stock,random=rng(hash('reserve:'+p.id));
    for(const kind of Object.keys(GOODS))if(!isService(kind))
     stock[kind]+=p.outputs.includes(kind)?Math.floor(3100+random()*1601):Math.floor(160+random()*321);
 }
 initialize(){const s=this.s,addingPorts=s.economyRevision>=5;
  const established=this.w.ports.filter(p=>!p.body.obs?.frontier&&!p.replaces);
  const frontier=this.w.ports.filter(p=>p.body.obs?.frontier);
  const rosters=new Map([...generateRosters(established),...generateRosters(frontier),...generateRosters(this.w.ports.filter(p=>p.replaces))]);
  const slots=Array.from(rosters,([home,types])=>types.map(cls=>({home,cls}))).flat();
  specializeFleet(this.w.ports,slots);
  for(const list of rosters.values())list.length=0;
  for(const {home,cls} of slots)rosters.get(home).push(cls);
  let number=s.ships.reduce((n,x)=>Math.max(n,Number(x.id.slice(1))),0);
  const homes=new Map();
  for(const p of this.w.ports)if(!addingPorts&&p.profile==='garrison'){
   const replacement=p.near.map(id=>this.p(id)).find(other=>other.profile!=='garrison')||this.w.ports[0];
   homes.set(p.id,replacement.id);
  }
  for(const x of s.ships)if(homes.has(x.home)&&!MILITARY.includes(x.cls))x.home=homes.get(x.home);
  for(const p of this.w.ports){
   if(addingPorts&&s.ports[p.id])continue;
   const random=rng(hash(p.id)),existing=s.ports[p.id];
   const stock=Object.fromEntries(Object.keys(GOODS).map(k=>[k,Math.floor(28+random()*62)]));
   for(const kind of ['crew','defense'])if(!p.outputs.includes(kind))stock[kind]=0;
   for(const kind of p.outputs)stock[kind]+=50;
   if(existing){existing.stock={...stock,...existing.stock};continue;}
   s.ports[p.id]={stock,production:1,visits:0};
   if(s.reserveRevision)this.addReserves(p);
   for(const cls of rosters.get(p.id))s.ships.push(available(p,cls,++number,random));
   this.newRequest(p,this.chooseDemand(p,[]));
  }
  s.economyRevision=7;
  if(addingPorts){
   const former=new Set(this.w.ports.filter(p=>p.replaces).map(p=>p.replaces));
   s.requests=s.requests.filter(q=>q.state!=='open'||!former.has(q.port)||canRequest(this.p(q.port),q.kind));
   return;
  }
  // Old rosters can lose every military hull after reassigning civil registrations.
  const assigned=new Set(s.ships.map(x=>x.home));
  for(const id of homes.keys())if(!assigned.has(id))s.ships.push(available(this.p(id),'NEGEV',++number,rng(hash(id))));
  const retired=new Set(s.requests.filter(q=>q.state==='open'&&!q.delivered&&!q.inTransit&&!canRequest(this.p(q.port),q.kind)).map(q=>q.id));
  if(retired.size){
   for(const x of s.ships)if(retired.has(x.job?.cargo?.request))x.job.cargo.request=null;
   s.requests=s.requests.filter(q=>!retired.has(q.id));
   this.log('Обновление специализаций: отозвано неподходящих заявок — '+retired.size+'. Грузы в пути сохранены.',null,'Запросы');
  }
  // Older events saved only the generic body label and cannot identify the destination unambiguously.
  for(const entry of [...s.log,...s.ships.flatMap(x=>x.history)]){
   if(/(?:Планета|Спутник) модели \d+/.test(entry.text)){
    entry.originalText=entry.text;entry.text=entry.text.replace(/(?:Планета|Спутник) модели \d+/g,'космопорт');
   }
  }
 }
 getShip(id){return this.byShip.get(id);}
 p(id){return this.w.portMap.get(id);}
 log(text,ship=null,type='Операции'){const s=this.s,e={id:++s.seq,t:s.t,text,ship:ship?.id||null,type};s.log.push(e);if(ship)ship.history.push(e);return e;}
 book(type,amount,text,ship=null){this.s.balance+=amount;const e=this.log(text,ship,'Финансы');this.s.ledger.push({...e,code:type,amount,balance:this.s.balance});}
 orderSize(port,kind,no){
  const level=demandLevel(port,kind);
  if(level!==undefined)return demandQuantity[level];
  return kind==='fuel'?80+hash(port.id+no)%201:CONFIG.stockUnit;
 }
 chooseDemand(port,active,kinds=Object.keys(GOODS)){
  const choices=kinds.filter(kind=>canRequest(port,kind)&&!active.some(q=>q.kind===kind));
  const weight=kind=>demandLevel(port,kind)??1;
  const total=choices.reduce((sum,kind)=>sum+weight(kind),0);
  if(!total)return null;
  const seed=hash(active.length+'|'+port.id+'|'+this.s.t+'|'+this.s.reqSeq);
  let ticket=rng(seed)()*total;
  for(const kind of choices){
   ticket-=weight(kind);
   if(ticket<0)return kind;
  }
 }
 rebalanceRequests(plannedRequest){
  const s=this.s,old=Map.groupBy(s.requests.filter(q=>q.state!=='done'),q=>q.port);
  s.requests=s.requests.filter(q=>q.state==='done');
  for(const p of this.w.ports){
   const previous=old.get(p.id);
   if(!previous)continue;
   const active=previous.filter(q=>q.state==='reserved'||q.delivered||q.inTransit||
    q.id===plannedRequest&&canRequest(p,q.kind));
   s.requests.push(...active);
   const limit=Math.min(3,previous.length);
   // Reuse an existing ID only for the same cargo and destination.
   while(active.length<limit){
    const kind=this.chooseDemand(p,active);
    if(!kind)break;
    const existing=previous.find(q=>q.kind===kind);
    if(existing){
     existing.qty=this.orderSize(p,kind,Number(existing.id.slice(1)));
     s.requests.push(existing);active.push(existing);
    }else active.push(this.newRequest(p,kind));
   }
  }
  s.requests.sort((a,b)=>Number(a.id.slice(1))-Number(b.id.slice(1)));
 }
 newRequest(port,kind){
  if(!canRequest(port,kind))throw Error('Мир не запрашивает этот ресурс.');
  const s=this.s,no=++s.reqSeq,urgent=no%7===0;
  const q={id:'R'+String(no).padStart(5,'0'),port:port.id,kind,evacuation:kind==='crew'&&urgent,
   qty:this.orderSize(port,kind,no),created:s.t,deadline:s.t+(urgent?2400:6200)+(no%9)*150,
   priority:urgent?'Срочный':'Плановый',reward:(urgent?1450:850)+(no%6)*90,state:'open',holder:null};
  s.requests.push(q);return q;
 }
 queryShip(id){const r=this.getShip(id);if(!r)throw Error('Борт не найден');return r;}
 systemPort(pid){const p=this.p(pid);return {port:p,sys:this.w.system(p.sys),body:p.body};}
 anchor(pid,t,arrival=true,phase=0){const {port,sys,body}=this.systemPort(pid),states=ephemeris(sys,t),b=states.get(body.id);
  const rel=arrival?approachEntry(body,b.v):parking(body,t,phase);
  const loc=add(b.p,rel.p);return {global:add(sys.star.p,mul(loc,1/LY)),local:loc,rel,gate:atGate(sys,states,loc),sys:port.sys};
 }
 getArc(x){const pid=x.phase==='depart'?x.job.from:x.job.boardAt||x.job.to;const {sys,body}=this.systemPort(pid);const duration=x.end-x.start,key=[x.id,x.phase,x.start,x.end,x.job.to].join('/');
  if(!this.arcs.has(key)){if(this.arcs.size>65)this.arcs.clear();
   this.arcs.set(key,integratedArc(sys,body,x.phase==='depart'?(x.cls==='HERMES'||x.fromOrbit?'departOrbit':'depart'):'arrive',x.start,duration,{entry:x.entry,orbitOnly:x.cls==='HERMES'||x.job?.dockOrbit,scale:x.orbitScale,phase:x.orbitPhase,initial:x.restartAt}));}
  return this.arcs.get(key);
 }
 localChasePort(x){
  if(!['seek','hold'].includes(x.phase))return null;
  return x.job?.localChasePort??(x.job?.boardOrbit||x.job?.tender?x.port:null);
 }
 local(x,t=this.s.t,integrate=false){
  if(x.host)return this.local(this.queryShip(x.host),t,integrate);
  if(x.phase==='dock'||x.phase==='undock'){
   if(!x.saved&&x.pair)return this.local(this.queryShip(x.pair),t,integrate);
   if(!x.contactAnchor)return null;const prior=this.local({...x,...x.saved},x.start,integrate);if(!prior)return null;
   const {sys,body}=this.systemPort(x.contactAnchor.pid),states=ephemeris(sys,t),rel=x.saved.phase==='orbit'?parking(body,t,x.orbitPhase,x.orbitScale):prior.rel;
   const p=add(states.get(body.id).p,rel.p);return {...prior,rel,local:p,global:add(sys.star.p,mul(p,1/LY)),gate:atGate(sys,states,p)};
  }
  const chase=this.localChasePort(x);
  if(chase){
   const {sys,body}=this.systemPort(chase),states=ephemeris(sys,t),global=this.pos(x,t);
   const local=mul(sub(global,sys.star.p),LY),velocity=x.phase==='seek'?mul(sub(x.path.b,x.path.a),LY/(x.end-x.start)):ZERO;
   return {sys:sys.star.id,body,global,local,rel:{p:sub(local,states.get(body.id).p),v:sub(velocity,states.get(body.id).v)},gate:atGate(sys,states,local)};
  }
  if(!['idle','orbit','waitIntercept','depart','arrive'].includes(x.phase))return null;
  const pid=x.phase==='arrive'?x.job.boardAt||x.job.to:x.phase==='depart'?x.job.from:x.port;
  const {port,sys,body}=this.systemPort(pid),states=ephemeris(sys,t);
  let rel;
  if(idle(x)||x.phase==='waitIntercept')rel=x.phase!=='idle'?parking(body,t,x.orbitPhase,x.orbitScale):{p:x.ground||[body.r,0,0],v:ZERO};
  else if(integrate)rel=arcAt(this.getArc(x),t-x.start);
  else rel=localReference(body,x.phase==='depart'?(x.cls==='HERMES'||x.fromOrbit?'departOrbit':'depart'):'arrive',x.start,x.end-x.start,Math.min(x.end-x.start,Math.max(0,t-x.start)),x.entry,x.cls==='HERMES'||x.job?.dockOrbit,x.orbitPhase,x.restartAt,x.orbitScale);
  const local=add(states.get(body.id).p,rel.p);
  return {body,sys:port.sys,rel,local,global:add(sys.star.p,mul(local,1/LY)),gate:atGate(sys,states,local)};
 }
 pos(x,t=this.s.t){
  if(x.host)return this.pos(this.queryShip(x.host),t);
  if(x.phase==='dock'||x.phase==='undock'){
   if(!x.saved&&x.pair)return this.pos(this.queryShip(x.pair),t);
   if(x.contactAnchor){const {sys,body}=this.systemPort(x.contactAnchor.pid),now=ephemeris(sys,t).get(body.id);
    const rel=x.saved?.phase==='orbit'?parking(body,t,x.orbitPhase,x.orbitScale).p:x.contactAnchor.rel;
    return add(sys.star.p,mul(add(now.p,rel),1/LY));}
   return x.meetP;
  }
  if(x.phase==='hold')return x.meetP;
  if(x.phase==='cruise'||x.phase==='seek'){const f=Math.min(1,Math.max(0,(t-x.start)/(x.end-x.start||1)));return mix(x.path.a,x.path.b,f);}
  return this.local(x,t)?.global||this.w.byId.get(this.p(x.port).sys).p;
 }
 gateAt(pid,t,global){const {sys}=this.systemPort(pid);return atGate(sys,ephemeris(sys,t),mul(sub(global,sys.star.p),LY));}
 canAct(){if(this.s.mode!=='dispatcher')throw Error('Для приказа включи режим диспетчера.');}
 setMode(m){if(!['dispatcher','observer'].includes(m))throw Error('Неизвестный режим');this.s.mode=m;}
 free(x){
  return Math.max(0,CAPACITY[x.cls]-occupied(x)-berthSpace(x.cls)*x.reservations.length);
 }
 needsTender(x,to){return x.cls==='HERMES'&&!station(this.p(to))&&
  ![...x.aboard,...x.reservations].some(id=>{const z=this.getShip(id);return z?.cls==='AET'&&!z.manualBerth&&!z.job?.manualDock&&!z.pendingDock&&!z.job?.cargo&&!z.hold&&(!z.job||z.job.to===to);});}
 loadSpace(x,to){
  if(!this.needsTender(x,to))return this.free(x);
  if(x.aboard.length+x.reservations.length>=CLASSES[x.cls][4])return 0;
  return Math.max(0,this.free(x)-80);
 }
 // Shuttles in DOCK keep their own manifests. Only the hull occupies the hangar.
 ferries(c){return c.aboard.map(id=>this.getShip(id)).filter(x=>x?.ferryFor===c.id);}
 freight(c,kind){
  return stockOnBoard(c,kind)+(c.cls==='HERMES'&&c.aboard.length?this.ferries(c).reduce((n,x)=>n+stockOnBoard(x,kind),0):0);
 }
 surfaceShuttle(x,pid){
  return x.port===pid&&x.cls==='AET'&&x.phase==='idle'&&x.id!==this.loadingShip&&this.canTransfer(x);
 }
 liftPlan(c,mode='TRANSFER',cargo={}){
  if(!c||c.cls!=='HERMES'||c.phase!=='orbit'||c.job||c.pair||c.reservations.length||c.waitingBoard||
     !['TRANSFER','DOCK'].includes(mode)||station(this.p(c.port)))return null;
  const p=this.p(c.port),stock=this.s.ports[c.port].stock;
  const kinds=cargoKinds(c.cls).filter(k=>p.outputs.includes(k));
  if(!kinds.length)return null;
  const slots=CLASSES[c.cls][4]-c.aboard.length;
  const limit=mode==='DOCK'?Math.min(slots,Math.floor(this.free(c)/berthSpace(c.cls))):slots;
  const team=[];
  for(const x of this.s.ships){
   if(team.length>=limit)break;
   if(this.surfaceShuttle(x,c.port))team.push(x.id);
  }
  const capacity=!team.length?0:mode==='DOCK'?team.length*CAPACITY.AET:this.free(c);
  const available=Object.fromEntries(kinds.map(k=>[k,Math.floor(stock[k])]));
  const total=Object.values(cargo).reduce((n,q)=>n+q,0);
  const valid=total>0&&total<=capacity&&Object.entries(cargo).every(([k,q])=>kinds.includes(k)&&Number.isSafeInteger(q)&&q>=0&&q<=available[k]);
  const flights=Math.ceil(total/CAPACITY.AET),count=Math.min(team.length,flights);
  const waves=count?Math.ceil(flights/count):0;
  const seconds=waves*(secondsFor('AET',p)+60)*(mode==='TRANSFER'?2:1);
  return {mode,team,capacity,available,total,valid,flights,count,waves,seconds};
 }
 startLift(id,mode,cargo){
  this.canAct();
  return this.beginLift(this.queryShip(id),mode,cargo);
 }
 beginLift(c,mode,cargo,flight=null){
  const plan=this.liftPlan(c,mode,cargo);
  if(!plan?.valid)throw Error('Проверьте запас, вместимость и наличие свободных СКАТов.');
  const stock=this.s.ports[c.port].stock;
  // Reserve the whole manifest once. Subsequent waves draw only from pending.
  for(const [k,n] of Object.entries(cargo))stock[k]-=n;
  const lift={mode,pending:{...cargo},team:plan.team.slice(0,plan.count),total:plan.total,loaded:0,
   wave:0,waves:plan.waves,until:this.s.t+plan.seconds,flight};
  c.mode=flight?.mode||'ASSIGNED';
  c.job={from:c.port,to:flight?.to||c.port,lift};
  if(flight?.request){
   const q=this.s.requests.find(r=>r.id===flight.request);
   Object.assign(q,{state:'reserved',holder:c.id,inTransit:requestLoad(c,q)});
  }
  this.log('Орбитальная погрузка · '+mode+' · '+plan.total,c);
  this.launchWave(c);
  return plan;
 }
 launchWave(c){
  const lift=c.job.lift;
  lift.wave++;lift.active=0;
  for(const id of lift.team){
   const x=this.queryShip(id),hold={};let free=CAPACITY.AET;
   for(const [kind,left] of Object.entries(lift.pending)){
    const qty=Math.min(free,left);
    if(qty){hold[kind]=qty;lift.pending[kind]-=qty;free-=qty;}
   }
   if(free===CAPACITY.AET)break;
   lift.active++;x.hold=hold;
   if(lift.mode==='DOCK')c.reservations.push(id);
   this.launchTender(c,x,'load');
  }
 }
 launchTender(c,x,task){
  x.mode=c.mode;x.job={from:c.port,to:c.port,shuttleTask:task,ride:c.id,boardOrbit:true};
  x.fromOrbit=false;x.restartAt=null;
  if(x.ground)x.orbitPhase=Math.atan2(x.ground[1],x.ground[0]);
  x.entry={dockPhase:c.orbitPhase};
  this.setPhase(x,'depart',secondsFor(x,this.p(c.port)));
  this.log('Вылет к носителю · '+c.id,x);
 }
 finishWave(c){
  const lift=c.job.lift;
  if(--lift.active)return;
  if(lift.wave<lift.waves){this.launchWave(c);return;}
  c.job=null;c.mode='AUTONOMOUS';
  this.log('Погрузка завершена · '+lift.total,c);
  if(lift.flight){
   const f=lift.flight,req=f.request?this.s.requests.find(r=>r.id===f.request):f.pickup;
   this.start(c,f.to,f.mode,req);
   if(f.mode==='AUTONOMOUS')this.collectTenders(c);
  }
 }
 // Each external port runs its own contact clock. The carrier stays in orbit.
 shuttleEvent(x){
  const task=x.job.shuttleTask,c=this.queryShip(x.job.ride),p=this.p(c.port);
  if(x.phase==='depart'){
   x.pair=c.id;x.ground=null;
   this.setPhase(x,'dock',60);
   this.onSound?.('orbit',c.port,x.id);this.onSound?.('dock',c.port,x.id);
   this.log('Стыковка с '+c.id,x);return;
  }
  if(x.phase==='dock'){
   if(task==='load'){
    const lift=c.job.lift;
    lift.loaded+=Object.values(x.hold).reduce((n,q)=>n+q,0);
    if(lift.mode==='DOCK'){
     c.reservations=c.reservations.filter(id=>id!==x.id);
     c.aboard.push(x.id);x.host=c.id;x.ferryFor=c.id;x.pair=null;x.job=null;
     this.setPhase(x,'carried',null);this.log('Стыковка завершена · '+c.id,x);
     this.finishWave(c);return;
    }
    c.hold??={};
    for(const [k,n] of Object.entries(x.hold))c.hold[k]=(c.hold[k]||0)+n;
    delete x.hold;
   }else this.transferTender(c,x);
   this.setPhase(x,'undock',60);this.onSound?.('undock',c.port,x.id);return;
  }
  if(x.phase==='undock'){
   x.pair=null;x.host=null;x.port=c.port;x.job.ride=null;delete x.job.shuttleTask;
   if(task==='drop'){
    c.aboard=c.aboard.filter(id=>id!==x.id);delete x.ferryFor;
   }
   this.onAppearance?.(c.port,x.id);
   if(station(p)){this.setPhase(x,'idle',null);this.finish(x);}
   else{
    x.entry=parking(p.body,this.s.t,c.orbitPhase);x.fromOrbit=true;
    if(task==='load')x.job.returningTo=c.id;
    this.setPhase(x,'arrive',secondsFor(x,p));
   }
   if(task==='drop'&&!--c.job.releasing)this.serviceCarrier(c);
   if(task==='unload'){delete c.job.offload;this.serviceCarrier(c);}
  }
 }
 releaseFerries(c,team){
  c.job.releasing=team.length;
  const order=c.job.ferryOrder;
  for(const x of team){
   x.job={from:c.port,to:c.port,ride:c.id,shuttleTask:'drop'};
   if(order?.qty&&x.hold?.[order.kind]){
    const qty=Math.min(order.qty,x.hold[order.kind]);
    x.job.cargo={...order,qty};order.qty-=qty;
    x.hold[order.kind]-=qty;
    if(!x.hold[order.kind])delete x.hold[order.kind];
    if(!Object.keys(x.hold).length)delete x.hold;
   }
   x.pair=c.id;x.mode=c.mode;this.setPhase(x,'undock',60);
   this.onSound?.('undock',c.port,x.id);
  }
  delete c.job.ferryOrder;
 }
 openEvacuation(port){
  return this.s.requests.find(q=>q.port===port&&q.evacuation&&q.state==='open');
 }
 pickupLimit(x,to,kind){
  if(kind==='crew'&&canCarry(x.cls,kind)){
   const q=this.openEvacuation(x.port);
   if(q)return Math.min(this.loadSpace(x,x.port),q.qty-(q.delivered||0));
  }
  if(!canSupply(this.p(x.port),kind)||!canCarry(x.cls,kind))return 0;
  return Math.floor(Math.min(this.s.ports[x.port].stock[kind],this.loadSpace(x,to)));
 }
 loadingOptions(x){
  if(!x||x.phase!=='idle'||x.job||x.pair||x.host||x.reservations.length||x.interruptedRoute)return [];
  const port=this.p(x.port),stock=this.s.ports[x.port].stock;
  // A liner loading at the station needs room for a shuttle at its next surface stop.
  const space=x.cls==='HERMES'?this.loadSpace(x,null):this.free(x);
  const kinds=cargoKinds(x.cls);
  if(station(port))kinds.push(...Object.keys(GOODS).filter(kind=>!canCarry(x.cls,kind)));
  return kinds.filter(k=>canSupply(port,k)||stockOnBoard(x,k)>0).map(kind=>{
   const qty=stockOnBoard(x,kind);
   const available=canSupply(port,kind)?Math.floor(stock[kind]):0;
   const compatible=canCarry(x.cls,kind);
   return {kind,qty,available,compatible,max:compatible?qty+Math.min(available,space):0};
  });
 }
 setLoad(id,kind,qty){
  this.canAct();
  const x=this.queryShip(id),item=this.loadingOptions(x).find(v=>v.kind===kind);
  if(!item?.compatible||!Number.isSafeInteger(qty)||qty<0||qty>item.max)
   throw Error('Проверь назначение борта, доступный запас и количество к погрузке.');
  if(item.qty===qty)return;
  const stock=this.s.ports[x.port].stock;
  stock[kind]+=item.qty-qty;
  x.hold??={};
  if(x.bulk){x.hold[x.bulk.kind]=x.bulk.qty;x.bulk=null;}
  if(qty)x.hold[kind]=qty;
  else delete x.hold[kind];
  if(!Object.keys(x.hold).length)delete x.hold;
 }
 bulkKind(x,port){
  const outputs=this.p(port).outputs;
  if(x.cls==='KARAKUM'&&outputs.includes('fuel'))return 'fuel';
  if(x.cls==='SAYAN')return outputs.find(k=>['ore','ice','salt'].includes(k));
 }
 prepareBulk(x,opening=false){
  if(x.id===this.loadingShip||x.host||x.pair||x.reservations.length||x.pendingDock||x.queue.length||x.interruptedRoute)return;
  if(x.job&&!(opening&&x.job.staging))return;
  if(x.phase!=='idle'&&!(opening&&(x.phase==='orbit'||x.job?.staging)))return;
  const kind=this.bulkKind(x,x.port);
  if(!kind||x.bulk&&x.bulk.kind!==kind)return;
  if(!x.hold){
   const stock=this.s.ports[x.port].stock,qty=Math.floor(Math.min(this.free(x),stock[kind]));
   if(!qty&&!x.bulk)return;
   stock[kind]-=qty;x.bulk={kind,qty:(x.bulk?.qty||0)+qty};
  }
  x.orbitScale=this.stagingScale;x.fromOrbit=false;x.entry=null;
  x.restartAt=x.ground?{p:x.ground,v:ZERO}:null;
  if(x.ground)x.orbitPhase=Math.atan2(x.ground[1],x.ground[0]);
  if(opening){
   x.job=null;x.restartAt=null;x.ground=null;
   this.setPhase(x,'orbit',null);
   this.log('Дальняя орбита · ожидание приказа',x);
   return;
  }
  x.job={from:x.port,to:x.port,staging:true,cargo:null};
  this.setPhase(x,'depart',secondsFor(x,this.p(x.port)));
  const contents=x.hold||{[kind]:x.bulk.qty};
  this.log('Выход на дальнюю орбиту · '+Object.entries(contents).map(([k,n])=>GOODS[k]+' × '+n).join(', '),x);
 }
 canLoad(x,q){
  const remaining=requestLoad(x,q);
  if(remaining<=0)return false;
  if(q.evacuation)return canCarry(x.cls,'crew')&&this.loadSpace(x,q.port)>=remaining;
  if(!canCarry(x.cls,q.kind))return false;
  const needed=remaining-this.freight(x,q.kind);
  if(needed>0&&x.cls==='HERMES'&&x.phase==='orbit')return canSupply(this.p(x.port),q.kind)&&this.free(x)>=needed&&x.aboard.length<CLASSES.HERMES[4]&&this.s.ships.some(z=>this.surfaceShuttle(z,x.port));
  return needed<=0||!x.orbitScale&&canSupply(this.p(x.port),q.kind)&&this.loadSpace(x,q.port)>=needed;
 }
 canSupplyRequest(x,q){
  return this.canLoad(x,q)&&(q.evacuation||this.s.ports[x.port].stock[q.kind]+this.freight(x,q.kind)>=requestLoad(x,q));
 }
 requestCandidates(q){
  if(q.state!=='open')return [];
  const t=this.s.t,{sys,body}=this.systemPort(q.port);
  const destination=add(sys.star.p,mul(ephemeris(sys,t).get(body.id).p,1/LY));
  const candidates=[];
  for(const ship of this.s.ships){
   if(!idle(ship)||ship.job||ship.port===q.port&&!q.evacuation||ship.host||ship.pair||ship.reservations.length)continue;
   if(!this.canSupplyRequest(ship,q))continue;
   candidates.push({ship,distance:dist(this.pos(ship,t),destination)});
  }
  return candidates.sort((a,b)=>a.distance-b.distance || a.ship.id.localeCompare(b.ship.id));
 }
 hasSlot(c,small,{canUnload=small.cls==='AET'&&!small.hold&&!small.job?.cargo&&(!small.job||small.job.to===c.job?.to)}={}){
  const spec=CLASSES[c.cls],internal=c.cls!=='GOLIATH',count=c.aboard.length+c.reservations.length;
  if(c.job?.lift||c.job?.offload||c.job?.releasing||c.job?.staging||!spec[5].includes(small.cls)||count>=spec[4]||internal&&this.free(c)<80)return false;
  if((c.job?.cargo||c.hold)&&this.needsTender(c,c.job?.to)&&
    !canUnload)
   return count+1<spec[4]&&this.free(c)>=160;
  return true;
 }
 reserve(c,x,options){if(!this.hasSlot(c,x,options))throw Error('Совместимое место занято');c.reservations.push(x.id);}
 vicinity(id){const body=this.p(id)?.body;return body?.kind==='station'?body.parent:body?.id;}
 setPhase(x,phase,duration){
  if(phase==='depart'&&x.phase==='idle')this.onSound?.(station(this.p(x.job.from))?'undock':'takeoff',x.job.from,x.id);
  x.phase=phase;x.start=this.s.t;x.end=duration==null?null:this.s.t+duration;
 }
 direct(x,to,request=null){
  const added=request&&!x.job?Math.max(0,requestLoad(x,request)-this.freight(x,request.kind)):0;
  const staged=x.phase==='orbit'&&x.orbitScale,localLanding=staged&&x.port===to;
  const a=this.pos(x),b=this.anchor(to,this.s.t,true).global,distance=localLanding?0:dist(a,b),maneuver=secondsFor(x,this.p(to),added);
  const departure=idle(x)&&!(staged&&(localLanding||this.local(x).gate.allowed))?secondsFor(x,this.p(x.port),added):0;
  return {type:'DIRECT',distance,departure,arrival:maneuver,ftl:distance/CLASSES[x.cls][2],wait:0,docking:0,total:departure+maneuver+distance/CLASSES[x.cls][2],cost:operationCost(x.cls,departure+maneuver+distance/CLASSES[x.cls][2])};}
 forecastCarrier(c,t){
  if(idle(c))return this.pos(c,t);
  if(t<=c.end)return this.pos(c,t);
  if(c.phase==='depart'){const a=this.pos(c,c.end),anchor=this.anchor(c.job.to,c.end,true).global,dt=dist(a,anchor)/CLASSES[c.cls][2];if(t<=c.end+dt)return mix(a,anchor,(t-c.end)/(dt||1));}
  return this.anchor(c.job.to,t,false,c.orbitPhase).global;
 }
 contact(x,c,inFlight=false){const launch=this.s.t+(inFlight?0:secondsFor(x,this.p(x.port))),a=inFlight?this.pos(x):this.anchor(x.port,launch,false,x.orbitPhase).global;
  const until=c.phase==='depart'?c.end+(c.job?dist(this.pos(c),this.anchor(c.job.to,c.end,true).global)/CLASSES[c.cls][2]:0):c.end;
  if(!until||until<launch+1)return null;const speed=CLASSES[x.cls][2];
  const test=t=>dist(a,this.forecastCarrier(c,t))-speed*(t-launch);
  const span=until-launch;
  let prev=launch;
  for(let i=1;i<=40;i++){const t=launch+span*i/40;if(test(t)<=0){let lo=prev,hi=t;for(let j=0;j<36;j++){const m=(lo+hi)/2;if(test(m)<=0)hi=m;else lo=m;}
    const point=this.forecastCarrier(c,hi);const from=this.p(c.job.from),to=this.p(c.job.to);
    const nearby=dist(point,this.w.byId.get(from.sys).p)<.001?from:dist(point,this.w.byId.get(to.sys).p)<.001?to:null;
    if(!nearby||this.gateAt(nearby.id,hi,point).allowed)return {time:hi,point};}
   prev=t;}
  return null;
 }
 plans(x,to,request=null){
  const direct=this.direct(x,to,request),plans=[direct];
  if(request?.evacuation||!['AET','MANTA'].includes(x.cls))return plans;
  const maneuver=x.phase==='depart'||x.phase==='arrive';
  const port=x.phase==='arrive'?x.job.boardAt||x.job.to:x.port;
  if(to===port||!idle(x)&&!maneuver)return plans;
  if(maneuver&&(request||x.pair||x.host||x.pendingDock||x.job.ride||x.job.manualDock||x.job.tender||
     x.job.unloadingFor||x.job.evacTender||x.job.rescue||x.interruptedRoute))return plans;
  const choices=[];
  for(const c of this.s.ships){if(c===x||!this.hasSlot(c,x,{canUnload:x.cls==='AET'&&!x.hold&&!request&&to===c.job?.to})||c.host||c.pair||c.reservations.length&&c.job?.to!==to)continue;
   if(idle(c)&&c.port===port&&!c.job&&!c.pair){
    const source=this.p(port),remaining=maneuver?Math.max(0,x.end-this.s.t):0;
    const boardingFromOrbit=x.phase==='depart';
    const transfer=boardingFromOrbit!==(c.phase==='orbit')?secondsFor(x,source):0;
    const board=remaining+transfer,unboard=c.cls==='HERMES'&&!station(this.p(to))?direct.arrival:0;
    const leave=secondsFor(c,source,berthSpace(c.cls)),arrive=secondsFor(c,this.p(to),berthSpace(c.cls));
    const distance=dist(this.pos(c),this.anchor(to,this.s.t,true).global),ftl=distance/CLASSES[c.cls][2];
    const candidate={...direct,type:'CARRIER',carrier:c.id,distance,ftl,departure:board+leave,arrival:arrive+unboard,wait:0,docking:120,
     total:board+leave+ftl+arrive+unboard+120,cost:operationCost(c.cls,leave+arrive+ftl)+operationCost(x.cls,transfer+unboard+120)};
    choices.push(candidate);
   }else if(!maneuver&&['depart','cruise'].includes(c.phase)&&c.job.to===to){const meeting=this.contact(x,c);if(!meeting)continue;
    const launch=this.s.t+secondsFor(x,this.p(x.port)),lead=meeting.time-this.s.t;
    const chase=dist(this.anchor(x.port,launch,false,x.orbitPhase).global,meeting.point)/CLASSES[x.cls][2];
    const wait=Math.max(0,lead-secondsFor(x,this.p(x.port))-chase);
    const carrierDepart=c.phase==='depart'?Math.max(0,c.end-meeting.time):0;
    const lineStart=c.phase==='depart'&&meeting.time<c.end?this.forecastCarrier(c,c.end):meeting.point;
    const ride=dist(lineStart,this.anchor(to,meeting.time,true).global)/CLASSES[c.cls][2];
    const smallArrival=c.cls==='HERMES'&&!station(this.p(to))?direct.arrival:0,arrival=secondsFor(c,this.p(to),berthSpace(c.cls))+smallArrival;
    const time=lead+carrierDepart+ride+arrival+120;
    const candidate={...direct,type:'INTERCEPT',carrier:c.id,meeting,departure:secondsFor(x,this.p(x.port))+carrierDepart,arrival,ftl:chase+ride,wait,docking:120,total:time,cost:operationCost(x.cls,lead+smallArrival+120)};
    choices.push(candidate);
   }}
  return plans.concat(choices.sort((a,b)=>a.total-b.total));
 }
 contract(x,to,id){if(!id)return null;const r=this.s.requests.find(q=>q.id===id);
  if(!r||r.port!==to||r.state!=='open')throw Error('Запрос уже занят или относится к другому миру.');
  if(!canCarry(x.cls,r.kind))throw Error('Назначение судна не соответствует запросу.');
  if(r.evacuation){if(!this.canLoad(x,r))throw Error('Недостаточно места для эвакуации.');return r;}
  const needed=requestLoad(x,r)-this.freight(x,r.kind);
  if(needed>0&&!canSupply(this.p(x.port),r.kind))throw Error('Космопорт не предоставляет этот вид снабжения.');
  if(needed>0&&x.cls==='HERMES'&&x.phase==='orbit'&&!this.s.ships.some(z=>this.surfaceShuttle(z,x.port)))throw Error('Нет свободных СКАТов на поверхности.');
  if(!this.canLoad(x,r))throw Error('Недостаточно свободной вместимости.');
  if(this.s.ports[x.port].stock[r.kind]<needed)throw Error('В порту отправления недостаточно запаса.');return r;}
 load(x,shipment,auto=false){
  if(!shipment)return;
  if(shipment.evacuation){
   x.job.rescue=shipment.id;shipment.state='reserved';shipment.holder=x.id;return;
  }
  const {kind,id}=shipment,stock=this.s.ports[x.port].stock;
  const qty=requestLoad(x,shipment);
  const packed=Math.min(qty,this.freight(x,kind)-stockOnBoard(x,kind));
  const aboard=Math.min(qty-packed,stockOnBoard(x,kind));
  if(!this.canLoad(x,shipment)||stock[kind]<qty-packed-aboard)throw Error('Недостаточно места или груза.');
  if(aboard&&x.bulk?.kind===kind){
   x.bulk.qty-=aboard;
   if(!x.bulk.qty)x.bulk=null;
  }else if(aboard){
   x.hold[kind]-=aboard;
   if(!x.hold[kind])delete x.hold[kind];
   if(!Object.keys(x.hold).length)delete x.hold;
  }
  stock[kind]-=qty-packed-aboard;
  if(id)Object.assign(shipment,{inTransit:qty,state:'reserved',holder:x.id});
  if(packed)x.job.ferryOrder={kind,qty:packed,request:id||null,auto};
  x.job.cargo=qty>packed?{kind,qty:qty-packed,request:id||null,auto}:null;
 }
 switchCarrier(x,to,targetCarrier,queue){
  const plan=this.plans(x,to).find(p=>p.type==='CARRIER'&&(!targetCarrier||p.carrier===targetCarrier));
  if(!plan)throw Error('Этот маршрут сейчас недоступен.');
  if(queue.some(p=>!this.p(p)))throw Error('Неизвестная промежуточная остановка.');
  const carrier=this.queryShip(plan.carrier);
  if(to!==x.job.to)this.release(x);
  this.reserve(carrier,x,{canUnload:false});
  carrier.job={from:carrier.port,to,cargo:null,shared:true};
  carrier.mode='ASSIGNED';carrier.waitingBoard=true;
  if(queue.length)x.queue=[...queue];
  x.mode='ASSIGNED';
  Object.assign(x.job,{to,ride:carrier.id,plan:'CARRIER',boardOrbit:carrier.phase==='orbit'});
  // Keep the active arc. A surface rendezvous requires a real landing before boarding.
  if(x.phase==='arrive'||!x.job.boardOrbit)x.job.boardAt=carrier.port;
  this.book('OPERATING COST',-plan.cost,'Назначен CARRIER через борт '+carrier.id,x);
  return plan;
 }
 dispatch(id,to,{type='DIRECT',request=null,pickup=null,queue=[],targetCarrier=null}={}){
  this.canAct();const x=this.queryShip(id);if(!this.p(to))throw Error('Для посадки требуется космопорт.');
  if(pickup){
   if(request||!idle(x)||!isService(pickup.kind)||!Number.isSafeInteger(pickup.qty)||pickup.qty<=0||pickup.qty>this.pickupLimit(x,to,pickup.kind))
    throw Error('Проверь назначение борта, доступный запас и количество к погрузке.');
  }
  if(x.job?.shuttleTask||x.job?.returningTo)throw Error('Идёт орбитальная погрузка.');
  if(!idle(x)){
   if(type==='CARRIER'&&!request)return this.switchCarrier(x,to,targetCarrier,queue);
   if(type!=='DIRECT')throw Error('Этот маршрут сейчас недоступен.');
   return this.override(id,to,queue);
  }
  if(x.job||x.pair||x.reservations.length)throw Error('Борт занят обслуживанием или сбором челноков.');
  const localRescue=pickup?.kind==='crew'&&this.openEvacuation(x.port);
  if(localRescue){
   x.mode='ASSIGNED';x.job={from:x.port,to:x.port,cargo:null,rescueQty:pickup.qty};
   this.load(x,localRescue);this.finish(x);return;
  }
  if(x.port===to&&request){
   const q=this.contract(x,to,request);
   if(q.evacuation){x.mode='ASSIGNED';x.job={from:to,to,cargo:null};this.load(x,q);this.finish(x);return;}
  }
  if(x.port===to&&!(x.phase==='orbit'&&x.orbitScale&&!request))throw Error('Выбери другой порт.');
  const req=pickup?{port:to,kind:pickup.kind,qty:pickup.qty}:this.contract(x,to,request),plan=this.plans(x,to,req).find(p=>p.type===type&&(!targetCarrier||p.carrier===targetCarrier));if(!plan)throw Error('Этот маршрут сейчас недоступен.');
  if(queue.some(p=>!this.p(p)))throw Error('Неизвестная промежуточная остановка.');x.queue=[...queue];
  if(type==='DIRECT')this.start(x,to,'ASSIGNED',req);
  else{
   const carrier=this.queryShip(plan.carrier);this.reserve(carrier,x,{canUnload:x.cls==='AET'&&!x.hold&&!req&&to===carrier.job?.to});
   x.mode='ASSIGNED';x.job={from:x.port,to,cargo:null,ride:carrier.id,meeting:plan.meeting||null,plan:type};this.load(x,req);
   this.book('OPERATING COST',-plan.cost,'Назначен '+type+' через борт '+carrier.id,x);
   if(type==='CARRIER'){carrier.job={from:carrier.port,to,cargo:null,shared:true};carrier.mode='ASSIGNED';
    if(carrier.phase==='orbit'){carrier.waitingBoard=true;x.job.boardOrbit=true;x.restartAt=null;this.setPhase(x,'depart',secondsFor(x,this.p(x.port)));}
    else this.beginBoard(x,carrier,false,true);}
   else {this.setPhase(x,'depart',secondsFor(x,this.p(x.port)));this.log('Вылет на перехват '+carrier.id,x);}
  }
  return plan;
 }
 start(x,to,mode,req=null){
  if(x.cls==='HERMES'&&x.phase==='orbit'&&req&&!req.evacuation){
   const needed=requestLoad(x,req)-this.freight(x,req.kind);
   if(needed>0)return this.beginLift(x,'TRANSFER',{[req.kind]:needed},{to,mode,request:req.id,pickup:req.id?null:req});
  }
  const plan=this.direct(x,to,req),time=plan.total;x.mode=mode;x.fromOrbit=x.phase==='orbit';x.job={from:x.port,to,cargo:null};this.load(x,req,mode==='AUTONOMOUS');
  if(x.queue.length&&x.bulk){
   x.hold??={};
   x.hold[x.bulk.kind]=(x.hold[x.bulk.kind]||0)+x.bulk.qty;
   x.bulk=null;
  }
  if(!req&&x.bulk&&this.bulkKind(x,to)!==x.bulk.kind){x.job.cargo={...x.bulk,request:null,auto:mode==='AUTONOMOUS'};x.bulk=null;}
  x.entry=null;x.restartAt=null;if(!x.fromOrbit&&x.ground){x.orbitPhase=Math.atan2(x.ground[1],x.ground[0]);x.restartAt={p:x.ground,v:ZERO};}
  if(mode!=='AUTONOMOUS')this.book('OPERATING COST',-operationCost(x.cls,time),'Эксплуатационные расходы рейса',x);
  if(x.phase==='orbit'&&x.orbitScale&&!plan.departure){
   const local=this.local(x);
   if(to===x.port){
    x.job.returnToLoad=true;x.entry=local.rel;delete x.orbitScale;this.setPhase(x,'arrive',plan.arrival);
    this.log('Возвращение под погрузку · '+this.p(to).name,x);
   }else this.startCruise(x,local.global,to);
   return;
  }
  this.setPhase(x,'depart',secondsFor(x,this.p(x.port)));this.log('Отправление · '+this.p(to).name,x);}
 release(x){if(!x.job)return;
  const rescue=x.job.rescue&&this.s.requests.find(q=>q.id===x.job.rescue);
  if(rescue){rescue.state='open';rescue.holder=null;}
  for(const shipment of [x.job.cargo,x.job.ferryOrder])if(shipment){const q=this.s.requests.find(r=>r.id===shipment.request);if(!q?.evacuation){if(q?.state==='reserved'){q.inTransit=Math.max(0,(q.inTransit??q.qty)-shipment.qty);if(!q.inTransit){q.state='open';q.holder=null;}}shipment.request=null;}}
  for(const c of this.s.ships)if(c.reservations.includes(x.id))this.cancelBerth(c,x);
 }
 cancelBerth(c,x){
  c.reservations=c.reservations.filter(i=>i!==x.id);
  if(c.waitingBoard&&c.job?.shared&&!c.reservations.length){
   c.waitingBoard=false;c.job=null;c.mode='AUTONOMOUS';
  }
 }
 override(id,to,queue=[]){this.canAct();const x=this.queryShip(id);
  if(!['depart','cruise','arrive','seek','waitIntercept'].includes(x.phase)||x.pair)throw Error('Взаимная операция уже выполняется.');if(!this.p(to))throw Error('Нет космопорта.');
  if(x.job.shuttleTask||x.job.returningTo)throw Error('Идёт орбитальная погрузка.');
  if(x.job.evacTender)throw Error('Челнок поднимает эвакуированных к лайнеру.');
  const position=this.pos(x),old=x.job.to;if(old===to)throw Error('Судно уже направляется туда.');
  if(x.interruptedRoute){x.job.cargo=x.interruptedRoute.cargo;x.interruptedRoute=null;}
  if(x.job.staging&&x.bulk&&this.bulkKind(x,to)!==x.bulk.kind){
   x.job.cargo={...x.bulk,request:null,auto:false};x.bulk=null;
  }
  const holdCargo=x.job.cargo,local=this.local(x,this.s.t,false);
  x.cancelled={a:position,b:x.path?.b||this.anchor(old,this.s.t,true).global,t:this.s.t,local:local?{sys:local.sys,p:local.local,v:local.rel.v}:null};
  if(local&&['depart','arrive'].includes(x.phase)){
   const arc=this.getArc(x),dt=this.s.t-x.start;const rest=arc.points.filter(q=>q.t>=dt);const stride=Math.max(1,Math.ceil(rest.length/80));
   x.cancelled.local={sys:local.sys,body:local.body.id,points:[local.rel.p,...rest.filter((q,i)=>i%stride===0||i===rest.length-1).map(q=>q.p)]};
  }
  if(x.pendingDock)x.pendingDock=null;
  this.release(x);for(const smallId of [...x.reservations]){const small=this.getShip(smallId);if(small?.pendingDock===id)small.pendingDock=null;if(small?.job&&(small.job.ride===id||small.job.manualDock===id)){small.job.manualDock=null;small.job.ride=null;small.job.meeting=null;if(small.phase==='seek')this.startCruise(small,this.pos(small),small.job.to);}}x.reservations=[];
  const rescueOrder=holdCargo?.request&&this.s.requests.find(q=>q.id===holdCargo.request&&q.evacuation);
  if(rescueOrder&&this.safePort(this.p(to)))rescueOrder.refuge=to;
  const previousMode=x.mode;x.restartAt=null;x.mode='OVERRIDE';x.queue=[...queue];x.job={from:x.port,to,cargo:holdCargo};
  this.book('OVERRIDE COST',-Math.round(90*CLASSES[x.cls][7]),'Разворот с рейса к '+this.p(old).name,x);
  const remaining=dist(position,this.anchor(to,this.s.t,true).global)/CLASSES[x.cls][2]+secondsFor(x,this.p(to));
  this.book('OPERATING COST',-operationCost(x.cls,remaining),'Новый участок после разворота',x);
  if(local&&!local.gate.allowed){x.job.from=local.body.id;const port=this.p(local.body.id);if(port){x.port=port.id;}
    x.fromOrbit=false;x.entry=null;this.setPhase(x,'depart',secondsFor(x,this.p(x.port)));x.restartAt={p:local.rel.p,v:local.rel.v,t:this.s.t};}
  else{
   this.startCruise(x,position,to,local?.body.id);
  }
  this.log(previousMode+' → OVERRIDE · '+this.p(to).name,x);return x.job;
 }
 canJumpNow(x){return x?.phase==='depart'&&station(this.p(x.job.from))&&!x.job.ride&&!x.pair;}
 jumpNow(id){this.canAct();const x=this.queryShip(id);if(!this.canJumpNow(x))throw Error('Немедленный переход недоступен.');
  this.startCruise(x,this.pos(x),x.job.to);}
 startCruise(x,a,to,departurePort){
  const from=departurePort||this.localChasePort(x)||(['depart','waitIntercept','orbit','idle'].includes(x.phase)?x.port:null);
  if(from&&this.vicinity(from)!==this.vicinity(to))this.onSound?.('ftl',from,x.id);
  delete x.orbitScale;x.job.localChasePort=null;
  const b0=this.anchor(to,this.s.t,true).global;let dt=dist(a,b0)/CLASSES[x.cls][2];
  let target=this.anchor(to,this.s.t+dt,true);for(let i=0;i<2;i++){dt=dist(a,target.global)/CLASSES[x.cls][2];target=this.anchor(to,this.s.t+dt,true);}
  x.path={a:[...a],b:target.global};x.entry=target.rel;this.setPhase(x,'cruise',Math.max(.000001,dt));this.log('FTL · '+this.p(to).name,x);}
 startChase(x,a){
  const meet=x.job.meeting,site=this.local(x),from=site?.body.id;
  const local=from&&(x.job.boardOrbit||x.job.tender||this.gateAt(from,meet.time,meet.point).body.id===this.vicinity(from));
  x.job.localChasePort=local?from:null;
  if(from&&!local)this.onSound?.('ftl',from,x.id);
  x.path={a:[...a],b:[...meet.point]};this.setPhase(x,'seek',Math.max(.000001,dist(a,meet.point)/CLASSES[x.cls][2]));}
 dockSelected(smallId,carrierId){
  this.canAct();this.requestBerth(this.queryShip(smallId),this.queryShip(carrierId));
 }
 requestBerth(x,c){
  if(!this.hasSlot(c,x,{canUnload:false}))throw Error('Нет свободного совместимого места.');
  if(x.job?.shuttleTask||x.job?.returningTo||x.host||x.pair||c.host||c.pair||x.reservations.length||x.aboard.length||x.job?.ride||x.job?.manualDock||x.pendingDock)
   throw Error('Борт участвует в другой операции.');
  const flying=x.phase==='cruise';
  const maneuver=x.phase==='depart'||x.phase==='arrive';
  if(!(idle(x)&&!x.job)&&!flying&&!maneuver)throw Error('Борт занят обслуживанием.');
  const moving=['depart','cruise'].includes(c.phase);
  if(!moving&&(!idle(c)||c.job))throw Error('Носитель занят манёвром или обслуживанием.');
  if(maneuver){
   if(c.phase==='cruise'&&c.end<=x.end)throw Error('Носитель завершит участок до окончания манёвра.');
   this.reserve(c,x,{canUnload:false});x.pendingDock=c.id;this.log('Забронирована стыковка после текущего манёвра · '+c.id,x);return;
  }
  const meeting=moving?this.contact(x,c,flying):null;
  if(moving&&!meeting)throw Error('До конца текущего участка доступного окна перехвата нет.');
  const from=x.port,to=moving?c.job.to:c.port,here=this.pos(x);
  const travel=moving?meeting.time-this.s.t:from!==to||flying?this.direct(x,to).total:
   c.phase==='orbit'?secondsFor(x,this.p(from)):0;
  this.reserve(c,x,{canUnload:false});
  if(flying)x.interruptedRoute={to:x.job.to,cargo:x.job.cargo,mode:x.mode};
  x.mode='ASSIGNED';x.job={from,to,cargo:null,manualDock:c.id};x.restartAt=null;x.entry=null;
  if(moving){
   Object.assign(x.job,{ride:c.id,meeting});
   if(flying)this.startChase(x,here);else this.setPhase(x,'depart',secondsFor(x,this.p(from)));
  }else if(!flying&&from===to){
   if(c.phase==='idle')this.beginBoard(x,c,false);
   else{Object.assign(x.job,{ride:c.id,boardOrbit:true});this.setPhase(x,'depart',secondsFor(x,this.p(from)));}
  }else{
   x.job.dockOrbit=c.phase==='orbit';
   if(flying)this.startCruise(x,here,to);else this.setPhase(x,'depart',secondsFor(x,this.p(from)));
  }
  this.book('OPERATING COST',-operationCost(x.cls,60+travel),'Назначена стыковка с '+c.id,x);
 }
 canUndock(x){
  const c=this.getShip(x?.host);
  return Boolean(c&&!c.job?.lift&&!c.job?.releasing&&!c.job?.offload&&(!x.ferryFor||!c.job)&&x.phase==='carried'&&c.aboard.includes(x.id)&&!c.pair&&!c.waitingBoard&&(idle(c)||c.phase==='cruise'));
 }
 undockSelected(id){this.canAct();const x=this.queryShip(id),c=this.getShip(x.host);
  if(!this.canUndock(x))throw Error('Расстыковка сейчас недоступна.');
  delete x.ferryFor;
  const prior=x.interruptedRoute,job=x.job||{},cargo=job.cargo||prior?.cargo||null;
  const localEvac=idle(c)&&cargo?.kind==='crew'&&this.safePort(this.p(c.port))&&this.s.requests.some(q=>q.id===cargo.request&&q.evacuation);
  const to=localEvac?c.port:prior?.to||job.to||c.job?.to||c.port;
  x.job={...job,from:c.port,to,cargo,ride:null,manualDock:null};
  if(prior)x.mode=prior.mode;
  x.interruptedRoute=null;x.manualBerth=false;
  this.book('OPERATING COST',-operationCost(x.cls,60),'Назначена расстыковка с '+c.id,x);
  this.beginBoard(x,c,true);
 }
 beginBoard(x,c,unload,ground=false){
  if(unload){if(!c.aboard.includes(x.id))throw Error('Борт не на носителе');}
  else if(!c.reservations.includes(x.id))throw Error('Нет брони');
  const at=this.pos(c),where=this.local(c);
  if(where){
   if(x.phase==='seek'&&!this.localChasePort(x))this.onAppearance?.(where.body.id,x.id);
   this.onSound?.(unload?'undock':'dock',where.body.id,x.id);
  }
  c.contactAnchor=where?{pid:where.body.id,rel:where.rel.p}:null;c.saved={phase:c.phase,start:c.start,end:c.end,path:c.path};c.meetP=at;x.meetP=at;c.pair=x.id;x.pair=c.id;x.groundBoard=ground;
  this.setPhase(c,unload?'undock':'dock',60);this.setPhase(x,unload?'undock':'dock',60);this.log((unload?'Расстыковка с ':'Стыковка с ')+c.id,x);this.log((unload?'Отделение ':'Приём ')+x.id,c);
 }
 endBoard(c){const x=this.queryShip(c.pair),release=c.phase==='undock',ground=x.groundBoard,saved=c.saved,contactPort=c.contactAnchor?.pid;const duration=60;
  c.pair=null;x.pair=null;c.saved=null;c.contactAnchor=null;Object.assign(c,saved);if(c.end!=null){c.end+=duration;c.start+=duration;}
  if(!release){c.reservations=c.reservations.filter(id=>id!==x.id);c.aboard.push(x.id);x.host=c.id;this.setPhase(x,'carried',null);this.log('Стыковка завершена · '+c.id,x);
   if(x.job?.evacTender&&c.job?.rescue===x.job.evacTender){
    const q=this.s.requests.find(q=>q.id===x.job.evacTender);x.job=null;this.evacuate(c,q);return;
   }
   if(x.job?.manualDock){x.manualBerth=true;x.job=null;return;}
   if(ground||c.waitingBoard&&!c.reservations.length){c.waitingBoard=false;
    this.setPhase(c,'depart',secondsFor(c,this.p(c.port)));c.fromOrbit=saved.phase==='orbit';this.log('Совместный вылет · '+this.p(c.job.to).name,c);
   }else if(x.job?.tender){this.transferTender(c,x);this.beginBoard(x,c,true);}
  }else{
   c.aboard=c.aboard.filter(id=>id!==x.id);x.host=null;x.port=c.port;
   if(contactPort)this.onAppearance?.(contactPort,x.id);
   const to=x.job.to;if(c.phase==='idle'&&to===c.port){x.ground=c.ground;this.setPhase(x,'idle',null);this.log((station(this.p(to))?'У причала · ':'На поверхности · ')+this.p(to).name,x);this.finish(x);}
   else if(c.phase==='idle'){const cargo=x.job.cargo;this.start(x,to,x.mode);x.job.cargo=cargo;}
   else if(to===c.port){const {sys,body}=this.systemPort(to);const start=parking(body,this.s.t,c.orbitPhase,c.orbitScale);x.entry=start;x.fromOrbit=true;this.setPhase(x,'arrive',secondsFor(x,this.p(x.job.to)));}
   else this.startCruise(x,this.pos(c),to,contactPort);
   this.log('Отделение завершено · '+c.id,x);this.serviceCarrier(c);
  }
 }
 transferTender(c,x){
  const cargo=c.job?.cargo;if(!cargo||x.job?.cargo)return;
  const qty=Math.min(cargo.qty,this.free(x));if(!qty)return;
  x.job.unloadingFor=c.id;x.job.cargo={...cargo,qty};cargo.qty-=qty;if(!cargo.qty)c.job.cargo=null;
  x.mode=c.mode;const q=this.s.requests.find(r=>r.id===cargo.request);if(q&&!c.job.cargo)q.holder=x.id;
 }
 nextConsignment(x){
  if(!x.hold||x.job.cargo)return;
  let [kind,qty]=Object.entries(x.hold)[0];
  if(x.queue.length){
   const order=this.s.requests.find(q=>q.port===x.port&&q.state==='open'&&!q.evacuation&&
    x.hold[q.kind]>0&&q.qty>(q.delivered||0));
   if(!order)return;
   kind=order.kind;
   qty=Math.min(x.hold[kind],order.qty-(order.delivered||0));
   Object.assign(order,{state:'reserved',holder:x.id,inTransit:qty});
   x.job.cargo={kind,qty,request:order.id,auto:false};
  }else x.job.cargo={kind,qty,request:null,manual:true};
  x.hold[kind]-=qty;
  if(!x.hold[kind])delete x.hold[kind];
  if(!Object.keys(x.hold).length)delete x.hold;
 }
 serviceCarrier(c){if(!c.job||c.job.lift||c.job.offload||c.job.releasing||c.pair||!idle(c)||c.waitingBoard)return;
  if(c.cls==='HERMES'&&!station(this.p(c.port)))this.nextConsignment(c);
  // The liner unloads its own manifest at Helios, including when it carries shuttles.
  if(station(this.p(c.port))&&c.job?.cargo){this.deliver(c);}
  const existing=c.aboard.find(id=>this.getShip(id)?.job);
  if(existing){const small=this.getShip(existing);if(c.cls==='HERMES'&&c.job?.cargo&&small.job.to===c.port&&small.cls==='AET'&&!small.job.cargo&&!small.hold)this.transferTender(c,small);this.beginBoard(small,c,true);return;}
  if(c.cls==='HERMES'&&c.job?.cargo){
   const onboard=c.aboard.map(id=>this.getShip(id)).find(x=>x.cls==='AET'&&!x.hold&&!x.job?.cargo&&!x.manualBerth);
   if(onboard){onboard.job={from:c.port,to:c.port,tender:true};this.transferTender(c,onboard);this.beginBoard(onboard,c,true);return;}
   if(c.reservations.length)return;
   const tender=this.s.ships.find(x=>this.surfaceShuttle(x,c.port));
   if(tender&&this.free(c)<berthSpace(c.cls)&&c.aboard.length<CLASSES.HERMES[4]){
    c.job.offload=tender.id;this.launchTender(c,tender,'unload');return;
   }
   if(tender&&this.hasSlot(c,tender)){this.reserve(c,tender);tender.mode=c.mode;tender.job={from:c.port,to:c.port,ride:c.id,tender:true};tender.fromOrbit=false;this.setPhase(tender,'depart',secondsFor('AET',this.p(c.port)));this.log('Челнок к орбитальному лайнеру '+c.id,tender);}
   return;
  }
  this.finish(c);
 }
 deliver(x){
  do{
   this.nextConsignment(x);
   if(!x.job.cargo)break;
   this.deliverConsignment(x);
  }while(x.hold);
 }
 deliverConsignment(x){const j=x.job;
  if(j.cargo){const cargo=j.cargo,stock=this.s.ports[x.port].stock;stock[cargo.kind]+=cargo.qty;
   const q=cargo.manual?this.s.requests.find(r=>r.state==='open'&&!r.evacuation&&r.port===x.port&&r.kind===cargo.kind):
    this.s.requests.find(r=>r.id===cargo.request);
   if(q&&cargo.manual){
    q.state='reserved';q.inTransit=0;
    cargo.qty=Math.min(cargo.qty,q.qty-(q.delivered||0));
   }
   if(q?.state==='reserved'&&(q.evacuation?this.safePort(this.p(x.port)):q.port===x.port)){
    q.inTransit=Math.max(0,(q.inTransit??q.qty)-cargo.qty);q.delivered=(q.delivered||0)+cargo.qty;
    if(q.delivered<q.qty){if(!q.inTransit){q.state='open';q.holder=null;}j.cargo=null;return;}
    q.state='done';q.holder=null;q.completed=this.s.t;
    if(!cargo.auto){const pay=requestPay(q,this.s.t);this.book('REWARD',pay.reward,'Выполнен запрос '+q.id,x);if(pay.bonus)this.book('NEGATIVE COST',pay.bonus,'Досрочное выполнение '+q.id,x);}this.log('Доставка · '+GOODS[cargo.kind],x);}
  }
  j.cargo=null;
 }
 safePort(p){return p.profile==='urban'||p.profile==='agrarian';}
 refuge(x){
  const pos=this.pos(x);let best=null,min=Infinity;
  for(const p of this.w.ports){
   if(p.profile!=='urban'||p.id===x.port)continue;
   const sys=this.w.system(p.sys),offset=ephemeris(sys,this.s.t).get(p.body.id).p;
   const d=dist(pos,add(sys.star.p,mul(offset,1/LY)));
   if(d<min){min=d;best=p.id;}
  }
  return best;
 }
 evacuate(x,q){
  const destination=this.refuge(x),qty=x.job.cargo?.qty??x.job.rescueQty??(q.qty-(q.delivered||0));
  const mode=x.mode;this.start(x,destination,mode);
  x.job.cargo={kind:'crew',qty,request:q.id,auto:mode==='AUTONOMOUS'};
  q.inTransit=qty;q.refuge=destination;q.holder=x.id;
  this.onRescueDeparture?.(x,q);
  this.log('Эвакуация · '+qty+' чел. на борту · курс на '+this.p(destination).name,x);
 }
 finish(x){if(!x.job)return;
  const rescue=x.job.rescue&&this.s.requests.find(q=>q.id===x.job.rescue);
  if(rescue&&x.port===rescue.port){
   if(x.cls==='HERMES'&&x.phase==='orbit'){
    if(x.reservations.length)return;
    const onboard=x.aboard.map(id=>this.getShip(id)).find(z=>z.cls==='AET'&&!z.job&&!z.manualBerth);
    if(onboard){onboard.job={from:x.port,to:x.port};this.beginBoard(onboard,x,true);return;}
    const tender=this.s.ships.find(z=>z.port===x.port&&z.cls==='AET'&&!z.hold&&z.phase==='idle'&&!z.job&&!z.host&&!z.pair&&!z.reservations.length);
    if(!tender||!this.hasSlot(x,tender))return;
    this.reserve(x,tender);tender.mode=x.mode;
    tender.job={from:x.port,to:x.port,ride:x.id,boardOrbit:true,evacTender:rescue.id,cargo:{kind:'crew',qty:x.job.rescueQty??(rescue.qty-(rescue.delivered||0)),request:rescue.id}};
    tender.fromOrbit=false;this.setPhase(tender,'depart',secondsFor('AET',this.p(x.port)));return;
   }
   this.evacuate(x,rescue);return;
  }
  if(x.interruptedRoute){
   const old=x.interruptedRoute;x.interruptedRoute=null;
   if(x.port!==old.to){this.start(x,old.to,old.mode);x.job.cargo=old.cargo;return;}
   x.job.cargo=old.cargo;
  }
  if(!x.job.returnToLoad)this.deliver(x);
  x.job=null;x.entry=null;x.fromOrbit=false;x.restartAt=null;x.mode='AUTONOMOUS';
  if(x.queue.length){const next=x.queue.shift();if(next!==x.port)this.start(x,next,'ASSIGNED');}
 }
 arrive(x){x.port=x.job.boardAt||x.job.to;const p=this.p(x.port);this.s.ports[x.port].visits++;
  const local=this.local(x,x.end,this.activeSystem===p.sys);if(station(p)){x.ground=null;x.orbitPhase=0;}else if(local){x.ground=mul(local.rel.p,p.body.r/norm(local.rel.p));x.orbitPhase=Math.atan2(local.rel.p[1],local.rel.p[0])-Math.sqrt(p.body.mu/(1.55*p.body.r)**3)*this.s.t;}
  this.setPhase(x,(x.cls==='HERMES'||x.job.dockOrbit)&&!station(p)?'orbit':'idle',null);
  if(x.phase==='orbit')this.onSound?.('orbit',p.id,x.id);
  if(x.phase==='idle'&&!x.job.dockOrbit)this.onSound?.(station(p)?'dock':'landing',p.id,x.id);
  this.log(station(p)?'Швартовка · '+p.name:x.phase==='orbit'?'Захват орбиты · '+p.name:'Посадка · '+p.name,x);
  if(x.job.boardAt){
   const c=this.queryShip(x.job.ride);
   delete x.job.boardAt;
   x.job.from=x.port;
   if(c.phase==='idle')this.beginBoard(x,c,false,true);
   else{
    x.fromOrbit=false;x.entry=null;x.restartAt=x.ground?{p:x.ground,v:ZERO}:null;
    this.setPhase(x,'depart',secondsFor(x,p));
   }
   return;
  }
  if(x.job.manualDock){
   const c=this.getShip(x.job.manualDock);
   if(c?.pair&&c.port===p.id&&c.reservations.includes(x.id)){
    x.job.ride=c.id;x.meetP=local.global;this.setPhase(x,'hold',Math.max(.01,c.end-this.s.t));return;
   }
   if(c&&idle(c)&&c.port===p.id&&c.reservations.includes(x.id)){
    if(c.phase==='idle'){this.beginBoard(x,c,false);return;}
    x.job.ride=c.id;x.job.boardOrbit=true;const a=local.global,dt=dist(a,this.pos(c))/CLASSES[x.cls][2];
    x.job.meeting={time:this.s.t+dt,point:this.pos(c,this.s.t+dt)};this.startChase(x,a);return;
   }
  }
  if(x.job.cargo?.request&&!this.safePort(p)){
   const q=this.s.requests.find(q=>q.id===x.job.cargo.request);
   if(q?.evacuation){this.evacuate(x,q);return;}
  }
  if(x.job.returningTo){
   const c=this.queryShip(x.job.returningTo);
   this.finish(x);this.finishWave(c);return;
  }
  if(x.cls==='HERMES'&&x.aboard.length){
   const team=this.ferries(x);
   if(team.length){this.releaseFerries(x,team);return;}
  }
  const unloadingFor=x.job.unloadingFor;
  if(x.aboard.length||x.cls==='HERMES')this.serviceCarrier(x);else this.finish(x);
  const liner=this.getShip(unloadingFor);
  if(liner?.port===x.port&&(liner.job?.cargo||liner.hold))this.serviceCarrier(liner);
 }
 event(x){if(x.job?.shuttleTask){this.shuttleEvent(x);return;}
  if(x.phase==='dock'||x.phase==='undock'){if(x.saved)this.endBoard(x);return;}
  if(x.phase==='depart'&&x.job.staging){
   const b=this.p(x.port).body,n=Math.sqrt(b.mu/(b.r*x.orbitScale)**3);
   x.orbitPhase+=n*((x.end-x.start)/2-x.end);x.job=null;x.restartAt=null;x.ground=null;
   this.setPhase(x,'orbit',null);this.onSound?.('orbit',x.port,x.id);
   this.log('Дальняя орбита · ожидание приказа',x);return;
  }
  if(x.phase==='depart'){
   const local=this.local(x,this.s.t,this.activeSystem===this.p(x.job.from).sys);
   if(x.job.boardAt){
    x.entry=local.rel;x.restartAt=null;
    this.setPhase(x,'arrive',secondsFor(x,this.p(x.job.boardAt)));return;
   }
   if(!local.gate.allowed){this.log('FTL заблокирован · '+local.gate.body.name,x);x.end+=1;return;}
   x.restartAt=null;
   if(x.cls!=='HERMES'&&!x.fromOrbit&&!station(this.p(x.job.from)))this.onSound?.('orbit',x.job.from,x.id);
   if(x.job.ride){const c=this.getShip(x.job.ride);
    if(x.job.tender||x.job.boardOrbit){const dt=dist(local.global,this.pos(c))/CLASSES[x.cls][2],meet=this.forecastCarrier(c,this.s.t+dt);x.job.meeting={time:this.s.t+Math.max(.001,dt),point:meet};}
    const m=x.job.meeting;if(m){
     const body=local.body,n=body.mu?Math.sqrt(body.mu/(body.r*1.55)**3):0;x.orbitPhase=Math.atan2(local.rel.p[1],local.rel.p[0])-n*this.s.t;
     let fire=m.time;for(let i=0;i<4;i++)fire=m.time-dist(this.anchor(x.port,fire,false,x.orbitPhase).global,m.point)/CLASSES[x.cls][2];
     if(fire>this.s.t+.001){this.setPhase(x,'waitIntercept',fire-this.s.t);return;}
     this.startChase(x,local.global);return;}
   }
   this.startCruise(x,local.global,x.job.to);
  }else if(x.phase==='waitIntercept'){const here=this.local(x);if(!here.gate.allowed){this.setPhase(x,'waitIntercept',1);return;}this.startChase(x,here.global);
  }else if(x.phase==='hold'){const c=this.getShip(x.job.ride);if(!c||!c.reservations.includes(x.id)){x.job.manualDock=null;x.job.ride=null;this.startCruise(x,x.meetP,x.job.to);return;}if(c.pair){this.setPhase(x,'hold',Math.max(.01,c.end-this.s.t));return;}this.beginBoard(x,c,false);
  }else if(x.phase==='seek'){
   const c=this.getShip(x.job.ride),point=this.pos(x);
   if(c&&c.reservations.includes(x.id)&&c.pair&&(x.job.tender||x.job.boardOrbit)){
     const site=this.local(c);if(site&&!this.localChasePort(x))this.onAppearance?.(site.body.id,x.id);
     x.meetP=point;this.setPhase(x,'hold',Math.max(0.01,c.end-this.s.t));return;}
   const near=c?this.local(c):null,entryAllowed=!near||near.gate.allowed;
   if(c&&!c.pair&&entryAllowed&&c.reservations.includes(x.id)&&dist(point,this.pos(c))<1e-9){this.beginBoard(x,c,false);}

   else {if(c)this.cancelBerth(c,x);this.log('Встреча сорвалась · переход на прямой маршрут',x);x.job.manualDock=null;x.job.ride=null;this.startCruise(x,point,x.job.to);}
  }else if(x.phase==='cruise'){const target=this.anchor(x.job.to,this.s.t,true);const gate=this.gateAt(x.job.to,this.s.t,x.path.b);
   if(!gate.allowed){this.log('Выход FTL заблокирован · '+gate.body.name,x);this.startCruise(x,x.path.b,x.job.to);return;}
   x.restartAt=null;x.entry={p:sub(mul(sub(x.path.b,this.w.byId.get(target.sys).p),LY),ephemeris(this.w.system(target.sys),this.s.t).get(this.p(x.job.to).body.id).p),v:target.rel.v};
   this.setPhase(x,'arrive',secondsFor(x,this.p(x.job.to)));
   this.onAppearance?.(x.job.to,x.id);
   this.log('Выход FTL · скорость относительно звезды 0 км/с',x);
  }else if(x.phase==='arrive')this.arrive(x);
 }
 economy(){const s=this.s,orders=new Map();
  for(const q of s.requests){if(q.state==='done')continue;if(!orders.has(q.port))orders.set(q.port,[]);orders.get(q.port).push(q);}
  for(const p of this.w.ports){
   const a=s.ports[p.id],v=a.stock,needs=Object.entries(p.needs);
   a.production=Math.min(1,...needs.filter(([kind])=>!p.outputs.includes(kind)).map(([kind,rate])=>v[kind]/(rate*12)));
   for(const kind of p.outputs){
    const rate=p.profile==='agrarian'?90:p.profile==='garrison'?1:kind==='fuel'?24:8;
    v[kind]=Math.max(v[kind],Math.min(isService(kind)?650:5500,v[kind]+rate*a.production));
   }
   for(const [kind,rate] of needs)v[kind]=Math.max(0,v[kind]-rate);
   const active=orders.get(p.id)||[];
   if(active.length<3){
    const shortages=needs.filter(([kind,rate])=>canRequest(p,kind)&&v[kind]<=rate*36&&!active.some(q=>q.kind===kind))
     .sort(([a,ra],[b,rb])=>v[a]/ra-v[b]/rb);
    // Prioritize the shortest supply runway. Break ties with the same profile weights.
    while(shortages.length&&active.length<3){
     const [first,rate]=shortages[0],runway=v[first]/rate;
     const tied=shortages.filter(([kind,amount])=>v[kind]/amount===runway).map(([kind])=>kind);
     const kind=tied.length===1?first:this.chooseDemand(p,active,tied);
     shortages.splice(shortages.findIndex(item=>item[0]===kind),1);
     active.push(this.newRequest(p,kind));
    }
    const scheduled=(Math.floor(s.t/180)+p.index)%29===0;
    if(!active.length||scheduled&&active.length<3){
     const kind=this.chooseDemand(p,active);
     if(kind)this.newRequest(p,kind);
    }
   }
   for(const q of active)if(!q.delayed&&q.deadline<s.t){q.delayed=true;this.log('Задержка '+q.id+' · '+p.name,null,'Запросы');}
  }
 }
 collectTenders(c){
  const to=c.job.to,slots=Math.min(CLASSES[c.cls][4]-c.aboard.length,Math.floor(this.free(c)/berthSpace(c.cls)));
  if(station(this.p(to))||slots<1)return;
  const team=this.s.ships.filter(x=>this.surfaceShuttle(x,c.port)).slice(0,slots);
  if(!team.length)return;
  this.setPhase(c,'orbit',null);c.waitingBoard=true;
  for(const [n,x] of team.entries()){
   this.reserve(c,x);
   const dest=n===0?to:(this.w.ports.find(p=>p.sys===this.p(to).sys&&p.id!==to)?.id||to);
   x.job={from:c.port,to:dest,ride:c.id,boardOrbit:true};x.restartAt=null;x.fromOrbit=false;
   this.setPhase(x,'depart',secondsFor(x,this.p(c.port)));this.log('Сбор к носителю '+c.id,x);
  }
 }
 canTransfer(x){
  return idle(x)&&x.mode==='AUTONOMOUS'&&!x.job&&!x.hold&&!x.bulk&&!x.orbitScale&&!x.host&&!x.pair&&!x.pendingDock&&!x.interruptedRoute&&!x.aboard.length&&!x.reservations.length&&!x.queue.length;
 }
 autonomous(){const s=this.s,orders=new Map();
  if(s.transfers){
   for(const id of s.transfers.splice(0,3)){
    const x=this.getShip(id);
    if(x&&x.id!==this.loadingShip&&!x.history.length&&x.port!==x.home&&this.canTransfer(x))this.start(x,x.home,'AUTONOMOUS');
   }
   if(!s.transfers.length)delete s.transfers;
  }
  for(const x of s.ships)if(isBulk(x.cls))this.prepareBulk(x);
  for(const q of s.requests)if(q.state==='open'){if(!orders.has(q.port))orders.set(q.port,[]);orders.get(q.port).push(q);}
  for(let k=0;k<5;k++){const p=this.w.ports[s.turn++%this.w.ports.length],available=s.ships.filter(x=>x.port===p.id&&idle(x)&&x.id!==this.loadingShip&&!x.hold&&!x.bulk&&!x.orbitScale&&!this.bulkKind(x,p.id)&&!x.job&&!x.pair&&!x.reservations.length&&!x.aboard.length);
   if(!p.near.length||available.length<2||station(p)&&available.length<=24)continue;
   const candidates=p.near.flatMap(pid=>orders.get(pid)||[]).filter(q=>q.state==='open').sort((a,b)=>(a.priority==='Срочный'?-1:0)-(b.priority==='Срочный'?-1:0)||a.deadline-b.deadline);
   const request=candidates.find(q=>available.some(x=>this.canSupplyRequest(x,q)));
   if(request){
    const ready=available.filter(x=>this.canSupplyRequest(x,request));
    const x=ready.find(ship=>requestLoad(ship,request)===request.qty-(request.delivered||0))||ready[0];
    this.start(x,request.port,'AUTONOMOUS',request);
    if(x.cls==='HERMES'&&!x.job.lift&&!station(p))this.collectTenders(x);
   }
   else if(available.length>3&&!station(p)){
    const x=available[(s.turn*7)%available.length];
    const matches=port=>port.outputs.some(k=>canCarry(x.cls,k));
    // Keep specialists at their suppliers and prefer compatible ports on empty legs.
    if(x.home===p.id&&matches(p))continue;
    const nearby=p.near.filter(id=>matches(this.p(id))),choices=nearby.length?nearby:p.near;
    const to=choices[s.turn%choices.length];
    const destination=this.p(to),supported=cargoKinds(x.cls).filter(k=>canSupply(p,k)&&canRequest(destination,k));
    const kind=supported.sort((a,b)=>Number(p.outputs.includes(b))-Number(p.outputs.includes(a))||(s.ports[p.id].stock[b]-s.ports[to].stock[b])-(s.ports[p.id].stock[a]-s.ports[to].stock[a]))[0],qty=Math.min(kind==='defense'?1:6,this.loadSpace(x,to));this.start(x,to,'AUTONOMOUS');
    if((x.cls!=='HERMES'||station(p))&&kind&&qty>0&&s.ports[p.id].stock[kind]>qty&&s.ports[to].stock[kind]<s.ports[p.id].stock[kind]){s.ports[p.id].stock[kind]-=qty;x.job.cargo={kind,qty,request:null,auto:true};}
   }
  }
  for(const x of s.ships)if(x.phase==='orbit'&&x.job&&!x.pair)this.serviceCarrier(x);
 }
 advance(dt){if(!Number.isFinite(dt)||dt<0)throw Error('Некорректное время');const s=this.s,target=s.t+dt;let changed=false;
  while(s.t<target){let next=Math.min(target,s.nextAuto,s.nextEconomy,s.nextAllocation);for(const x of s.ships)if(x.end!=null)next=Math.min(next,x.end);s.t=Math.max(s.t,next);
   for(const x of s.ships)if(x.end!=null&&x.end<=s.t+1e-8){
    changed=true;this.event(x);
    if(x.pendingDock&&(x.phase==='cruise'||idle(x))){
     const c=this.getShip(x.pendingDock);x.pendingDock=null;
     if(c){c.reservations=c.reservations.filter(id=>id!==x.id);
      try{this.requestBerth(x,c);}catch(err){this.log('Стыковка отменена · '+err.message,x);}}
    }
   }
   if(s.nextEconomy<=s.t){changed=true;this.economy();s.nextEconomy+=180;}
   if(s.nextAllocation<=s.t){changed=true;this.book('ALLOCATION',CONFIG.allocation,'Центральное финансирование отдела');s.nextAllocation+=CONFIG.allocationInterval;}
   if(s.nextAuto<=s.t){changed=true;this.autonomous();s.nextAuto+=47;}
  }
  return changed;
 }
}

