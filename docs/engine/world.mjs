import {AU,DAY,TAU,R_EARTH,R_SUN,MU_EARTH,MU_SUN,rotation,orbitBasis,dist,norm} from './physics.mjs';
import {establishedPorts} from './established.mjs';
export const MILITARY=['MANTA','GOLIATH','NEGEV','DAMOCLES'];
export const CLASSES={
 AET:['СКАТ','Челнок',.0167,10,0,[],'crew',1], MANTA:['МАНТА','Корвет',.015,10,0,[],'defense',1.5],
 GOLIATH:['Голиаф','Линкор',.1,20,1,['AET','MANTA'],'defense',6], NEGEV:['Негев','Десантный корабль',.11,15,0,[],'crew',4],
 DAMOCLES:['Дамокл','Ракетоносец',.1,20,0,[],'defense',5],HERMES:['Гермес','Космический лайнер',1.2,5,4,['AET','MANTA'],'crew',5.5],
 KARAKUM:['Каракум','Сверхтяжёлый танкерный лайнер',.9,90,2,['AET'],'fuel',10],SAYAN:['Саян','Сверхтяжёлый шахтёрский лайнер',.89,90,2,['AET'],'ore',10]};
export const KEYS=Object.keys(CLASSES), GOODS={fuel:'Топливо',food:'Провизия',ore:'Руда',metal:'Готовый металл',machines:'Машины',parts:'Запчасти',oil:'Углеводороды',ice:'Лёд',salt:'Соли',crew:'Личный состав',defense:'Оборона'};
export function cargoKinds(cls){
 const additional={AET:['food','metal','machines','parts'],HERMES:['food','metal','machines','parts','ice','salt'],KARAKUM:['oil'],SAYAN:['ice','salt']};
 return [CLASSES[cls][6],...(additional[cls]||[])].filter(Boolean);
}
export function canCarry(cls,kind){return cargoKinds(cls).includes(kind);}
export const STATUS={garrison:'Планета-гарнизон',industrial:'Промышленный',urban:'Урбанизированный',agrarian:'Аграрный',vacant:'Незаселённый'};
export const SYSTEM_TYPES=['vacant','industrial','agrarian','urban','garrison'];
export const systemLayers=(saved={})=>Object.fromEntries(SYSTEM_TYPES.map(type=>[type,saved?.[type]!==false]));
export function systemVisible(world,star,layers){
 if(!layers)return true;
 const types=world.systemTypes.get(star.group||star.id);
 for(const type of types)if(layers[type]!==false)return true;
 return false;
}
// Consumption per three model minutes and output per cycle are scenario parameters.
export const PROFILES={
 station:{label:'Космический космопорт',outputs:[],needs:{fuel:1.3,food:1.2}},
 foundry:{description:'Выплавка металлов из руды.',label:'Литейная планета',outputs:['metal'],needs:{fuel:3.9,ore:2.4,parts:.4}},
 mine:{description:'Добыча руды.',label:'Шахтёрская планета',outputs:['ore'],needs:{metal:.7,machines:.5,parts:.6}},
 oil:{description:'Добыча углеводородов и производство готового топлива.',label:'Нефтяная планета',outputs:['oil','fuel'],needs:{metal:.8}},
 ice:{description:'Добыча водяного или уникального льда.',label:'Ледяная планета',outputs:['ice'],needs:{metal:.6}},
 salt:{description:'Добыча солей, включая сульфаты и нитраты.',label:'Соляная планета',outputs:['salt'],needs:{metal:.6}},
 garrison:{description:'Военная база.',label:'Планета-гарнизон',outputs:['crew','defense'],needs:{food:3.6,parts:.5,machines:.3}},
 agrarian:{label:'Аграрный мир',outputs:['food'],needs:{ice:.9,salt:.35,machines:.4,parts:.3}},
 urban:{label:'Урбанизированный мир',outputs:['crew'],needs:{ore:.5,metal:.8,ice:.6,salt:.4,oil:.5,parts:.5,machines:.3}},
 factory:{label:'Заводская планета',description:'Переработка готового металла, углеводородов и солей в заводскую продукцию.',outputs:['machines','parts'],needs:{metal:1.6,oil:1.5,salt:1.2}}
};
export const isService=kind=>kind==='crew'||kind==='defense';
export const canSupply=(p,kind)=>p.outputs.includes(kind)||p.id==='sol:helios'&&Object.hasOwn(GOODS,kind);
// Request levels are independent of warehouse consumption and shipment size.
// Ice supplies process water. The oil cargo covers crude hydrocarbons.
export const demandLabels=['Нет','Мало','Средне','Много','Очень много'];
export const demandQuantity=[0,4,12,40,80];
const demandKinds=['crew','food','defense','parts','machines','ore','salt','ice','metal','fuel','oil'];
const demandLevels={
 urban:    [0,1,2,2,2,0,0,1,2,3,0],
 agrarian: [1,0,2,2,1,0,2,2,1,1,2],
 garrison: [1,3,0,3,3,0,0,2,1,4,0],
 factory:  [3,3,2,0,0,1,2,3,4,3,4],
 mine:     [3,3,2,3,3,0,0,2,2,3,1],
 salt:     [2,1,1,2,2,0,0,3,1,1,1],
 ice:      [2,1,1,1,2,0,1,0,1,1,1],
 foundry:  [2,2,2,3,2,4,2,2,0,3,1],
 oil:      [1,1,2,2,2,1,2,3,1,0,0]
};
for(const [profile,levels] of Object.entries(demandLevels)){
 const def=PROFILES[profile];
 def.demand=Object.fromEntries(demandKinds.map((kind,i)=>[kind,levels[i]]));
}
// Helios retains its existing supply rules.
PROFILES.station.demand={};
export function demandLevel(p,kind){
 return PROFILES[p.profile].demand[kind];
}
export function canRequest(p,kind){
 if(!Object.hasOwn(GOODS,kind))return false;
 const level=demandLevel(p,kind);
 return level===undefined?Object.hasOwn(p.needs,kind):level>0;
}
export function hash(value){let v=2166136261;for(const c of String(value))v=Math.imul(v^c.charCodeAt(0),16777619);return v>>>0;}
export function rng(seed){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
export const solarNames={Earth:'Земля',Moon:'Луна',Mercury:'Меркурий',Venus:'Венера',Mars:'Марс',Jupiter:'Юпитер',Saturn:'Сатурн',Uranus:'Уран',Neptune:'Нептун',Europa:'Европа',Io:'Ио',Titan:'Титан',Ganymede:'Ганимед',Callisto:'Каллисто',Phobos:'Фобос',Deimos:'Деймос',Triton:'Тритон',Enceladus:'Энцелад',Iapetus:'Япет'};
export const bodyName=n=>solarNames[n]||n.replace('Proxima Cen ','Проксима Центавра ').replace('Ross 128 ','Росс 128 ');
export const keyOf=n=>n.toLowerCase().replace(/[^a-zа-я0-9]+/gi,'-').replace(/-$/,'');
const phys={O:[30,9,35000],B:[5,3,16000],A:[2,1.8,8500],F:[1.25,1.2,6500],G:[1,1,5700],K:[.72,.74,4400],M:[.26,.32,3200],L:[.075,.1,1900],T:[.05,.09,1000],D:[.6,.014,10000]};
export function spectral(s){const v=(s.spec||'').toUpperCase().match(/^[\s*]*(D|[OBAFGKMLTY])/);return v?v[1]:null;}
// Published stellar activity, plus the orbital flux and next free designation in the scenario.
const frontierFarms={
 'HD 96700':{rhk:-4.938,flux:.94,letter:'g'},
 'HD 70642':{rhk:-4.90,flux:.88,letter:'d'},
 'HD 46375':{rhk:-4.98,flux:.82,letter:'d'},
 'HD 52265':{rhk:-5.01,flux:1.02,letter:'d'}
};
export function activity(s){
 if(s.id==='proxima'||s.id==='trappist1')return 'active';if(s.id==='ross128')return 'quiet';
 const rhk=s.rhk??frontierFarms[s.name]?.rhk;
 if(Number.isFinite(rhk))return rhk>=-4.75?'active':'quiet';return 'unknown';
}
// Incident flux at the conservative runaway/maximum greenhouse limits (Kopparapu et al., 1 Earth mass).
export function habitableFlux(temp){const t=Math.min(7200,Math.max(2600,temp||5780))-5780;
 const poly=c=>c.reduceRight((v,a)=>v*t+a,0);
 return [poly([.356,6.171e-5,1.698e-9,-3.198e-12,-5.575e-16]),poly([1.107,1.332e-4,1.58e-8,-8.308e-12,-1.931e-15])];}
export function classify(r,star,flux,terrestrial){
 const [low,high]=habitableFlux(star.temperature),hz=flux>=low&&flux<=high,act=activity(star);
 const physical=r.kind==='moon'?'Спутник':terrestrial?'Скалистая планета':'Газовый или ледяной гигант';
 const detail={flux,hz,activity:act,physical,terrestrial,settlement:'vacant',canon:false};
 const locked={'Proxima Cen b':'industrial','TRAPPIST-1 d':'industrial','Ross 128 b':'agrarian','Proxima Cen c':'vacant'};
 if(Object.hasOwn(locked,r.name))return {...detail,settlement:locked[r.name],canon:true};
 if(!terrestrial)return detail;
 if(r.name==='Earth')return {...detail,settlement:'urban'};
 if(hz && act!=='active')return {...detail,settlement:act==='quiet'?'agrarian':'urban'};
 if(flux>.08&&flux<3.8)return {...detail,settlement:'industrial'};
 return detail;
}
function nameNewBodies(sys){
 const planets=sys.bodies.filter(b=>b.kind==='planet');
 const generated=planets.filter(b=>b.rawName.startsWith('Планета модели ')).sort((a,b)=>a.a-b.a);
 const assigned=new Set(planets.filter(b=>!generated.includes(b)).map(b=>b.rawName.match(/ ([b-z])$/i)?.[1].toLowerCase()));
 let letter='b'.charCodeAt(0);
 for(const b of generated){
  while(assigned.has(String.fromCharCode(letter)))letter++;
  b.name=sys.star.name+' '+String.fromCharCode(letter++);
 }
 const moons=sys.bodies.filter(b=>b.kind==='moon'&&b.rawName.startsWith('Спутник модели ')).sort((a,b)=>a.a-b.a);
 const counts=new Map();
 for(const moon of moons){
  const index=(counts.get(moon.parent)||0)+1;counts.set(moon.parent,index);
  moon.name=sys.byId.get(moon.parent).name+' '+(['I','II','III','IV','V','VI'][index-1]||index);
 }
}
const relocationHosts=new Set(['G 272-61B','G 88-35','PM J22008+2214','Wolf 359','Gl 725 A',
 '61 Cyg B','61 Cyg A','HD 53705','omi Aql','HD 166620','omi02 Eri']);
const industries=['foundry','mine','oil','ice','salt','factory'];
const EPOCH_JD=2461375.5; // common epoch of the reproducible demonstration, not a Hyperion chronology
export function createUniverse(starFile,planetFile){
 const stars=starFile.stars, byId=new Map(stars.map(s=>[s.id,s])), observed=new Map(),cache=new Map();
 for(const b of planetFile.bodies){if(!observed.has(b.host))observed.set(b.host,[]);observed.get(b.host).push(b);}
 const groups=new Map();for(const s of stars)if(s.group){if(!groups.has(s.group))groups.set(s.group,[]);groups.get(s.group).push(s.id);}
 const families=new Map();
 for(const star of stars){
  const key=star.group||star.id;if(!families.has(key))families.set(key,[]);families.get(key).push(star);
 }
 const populated=new Set(establishedPorts.map(([pid])=>{const star=byId.get(pid.split(':')[0]);return star.group||star.id;}));
 const groupKey=s=>s.group||s.id;
 for(const star of stars)if(norm(star.p)<=20)populated.add(groupKey(star));
 const bySeed=(a,b)=>hash('sector/'+a)-hash('sector/'+b)||a.localeCompare(b);
 const target=Math.round(families.size*.8);
 for(const key of [...families.keys()].sort(bySeed)){if(populated.size>=target)break;populated.add(key);}
 const system=id=>{
  if(cache.has(id))return cache.get(id);
  const s=byId.get(id);if(!s)throw Error('Неизвестный каталоговый объект');
  const random=rng(hash(id)),fallback=phys[spectral(s)]||phys.M;
  const star={...s,mass:s.m||fallback[0],radius:s.r||fallback[1],temperature:s.teff||fallback[2]};
  star.luminosity=s.lum||star.radius**2*(star.temperature/5772)**4;
  const root={id:id+':star',name:s.name,r:star.radius*R_SUN,mu:star.mass*MU_SUN,depth:0,parent:null,kind:'star',model:!s.r||!s.m,soi:Infinity};
  const bodies=[root],named=new Map(),sys={star,bodies,byId:new Map([[root.id,root]])};cache.set(id,sys);
  const raw=[...(observed.get(id)||[])];
  if(id==='proxima'&&!raw.some(b=>b.name==='Proxima Cen c'))raw.push({name:'Proxima Cen c',source:'Сценарий',a:1.48,m:5.8,r:1.7,kind:'planet'});
  if(id!=='sol'&&(raw.length||random()>.035)){
   const count=raw.length?1+Math.floor(random()*2):2+Math.floor(random()*5);
   for(let j=0;j<count;j++){
    const nominal=(.45+j*1.1+random()*.35)*Math.max(.026,Math.sqrt(star.luminosity));
    const name='Планета модели '+(j+1);
    raw.push({name,source:'Сценарий',a:nominal,r:.45+random()*(j%3===2?5:1.05),kind:'planet'});
    if(random()<.41)raw.push({name:'Спутник модели '+(j+1),parent:name,source:'Сценарий',a:(.0007+random()*.002)*Math.cbrt(star.mass),r:.13+random()*.3,kind:'moon'});
   }
  }
  if(populated.has(groupKey(s))&&!raw.some(r=>r.kind==='moon'||(r.r||Math.max(.4,Math.min(13,(r.m||1)**.29)))<=1.7&&(r.m||1)<12)){
   const name='Планета модели '+(raw.length+1);
   raw.push({name,source:'Сценарий',kind:'planet',a:Math.max(.04,Math.sqrt(star.luminosity)),r:.9,m:.8});
  }
  raw.sort((a,b)=>(a.kind==='moon')-(b.kind==='moon'));
  const farm=frontierFarms[s.name];
  if(farm)raw.push({name:s.name+' '+farm.letter,kind:'planet',source:'Сценарий',frontier:true,
   a:Math.sqrt(star.luminosity/farm.flux),e:.01,r:1,m:1});
  function addBody(r){
   const parent=r.parent?named.get(r.parent):root;if(!parent)return;
   const rad=r.r||Math.max(.4,Math.min(13,(r.m||1)**.29)),mass=r.m||Math.max(.01,rad<1.8?rad**3.2:rad**2.1);
   const a=r.a?Math.abs(r.a)*AU:r.days?Math.cbrt(parent.mu*(r.days*DAY/TAU)**2):Math.max(root.r*4,.8*AU*Math.sqrt(star.luminosity));
   const period=r.days?r.days*DAY:TAU*Math.sqrt(a**3/(parent.mu+mass*MU_EARTH));
   const inclination=(r.i??(random()*8))*Math.PI/180,w=(r.w??random()*360)*Math.PI/180,o=(r.node??random()*360)*Math.PI/180;
   const mean=r.peri?(EPOCH_JD-r.peri)*DAY/period*TAU:r.mean!=null?r.mean*Math.PI/180+(EPOCH_JD-2451545)*DAY/period*TAU:random()*TAU;
   const flux=r.flux|| (r.parent?parent.climate.flux:star.luminosity/(a/AU)**2);
   const terrestrial=r.kind==='moon'||(rad<=1.7 && mass<12);
   const b={id:id+':'+keyOf(r.name),starId:id,name:bodyName(r.name),rawName:r.name,kind:r.kind,source:r.source,parent:parent.id,depth:parent.depth+1,
    r:rad*R_EARTH,mu:mass*MU_EARTH,a,e:Math.min(.97,Math.max(0,r.e??random()*.065)),period,angles:orbitBasis(rotation(inclination,w,o),r,star.p),mean:mean%TAU,
    soi:a*(mass*MU_EARTH/parent.mu)**.4,modeled:r.source==='Сценарий'||!r.a||!r.r||!r.m||r.node==null||r.mean==null&&r.peri==null,
    climate:classify(r,star,flux,terrestrial),obs:r,port:false};
   b.climate.settlement='vacant';bodies.push(b);named.set(r.name,b);sys.byId.set(b.id,b);
  }
  raw.forEach(addBody);
  nameNewBodies(sys);
  if(relocationHosts.has(s.name)){
   const occupied=new Set(bodies.filter(b=>b.kind==='planet').map(b=>b.name.split(' ').at(-1)));
   const letter=[...'bcdefghijklmnopqrstuvwxyz'].find(c=>!occupied.has(c));
   const [low,high]=habitableFlux(star.temperature);
   const flux=(Math.max(low,.7)+Math.min(high,1.1))/2;
   addBody({name:s.name+' '+letter,kind:'planet',source:'Сценарий',relocation:true,
    a:Math.sqrt(star.luminosity/flux),r:1,m:1,e:.01});
  }
  return sys;
 };
 const relocations=[];
 const ports=[],portMap=new Map(),settledFamilies=new Set();
 function settle(body,profile){
  if(portMap.has(body.id))return;
  if(relocationHosts.has(byId.get(body.starId).name)&&['urban','agrarian'].includes(profile)&&body.climate.flux<.7){
   relocations.push({old:body,profile});
   profile=industries[hash('industry/'+body.id)%industries.length];
  }
  if(!profile||profile==='industrial')profile=hash(body.id)%2?'mine':'salt';
  const def=PROFILES[profile],star=byId.get(body.starId);
  const p={id:body.id,sys:star.id,name:body.name,body,index:ports.length,profile,
   outputs:def.outputs,needs:{fuel:1.3,food:1.2,...def.needs}};
  body.port=true;body.climate.settlement=['agrarian','urban','garrison'].includes(profile)?profile:'industrial';
  settledFamilies.add(groupKey(star));ports.push(p);portMap.set(p.id,p);
 }
 for(const [id,role] of establishedPorts){const body=system(id.split(':')[0]).byId.get(id);settle(body,role);
  if(['Venus','Mars','Europa','Ganymede','Titan','Iapetus','Triton','Enceladus'].includes(body.rawName))body.climate.canon=true;
 }
 const sol=system('sol'),earth=portMap.get('sol:earth').body;
 const period=86164.0905;
 const station={id:'sol:helios',name:'Гелиос',rawName:'Гелиос',starId:'sol',kind:'station',
  parent:earth.id,depth:earth.depth+1,mu:0,r:0,soi:0,port:true,period,
  a:Math.cbrt(earth.mu*(period/TAU)**2),angles:rotation(0,0,0),e:0,mean:0};
 sol.bodies.push(station);sol.byId.set(station.id,station);
 const orbitalPort={id:station.id,sys:'sol',name:station.name,body:station,index:ports.length,
  profile:'station',outputs:PROFILES.station.outputs,needs:PROFILES.station.needs};
 ports.push(orbitalPort);portMap.set(station.id,orbitalPort);
 const farms=[];
 for(const star of stars){
  if(!populated.has(groupKey(star))||activity(star)!=='quiet')continue;
  const sys=system(star.id);
  for(const b of sys.bodies){
   if(b.obs?.relocation||b.obs?.frontier||b.port||!b.climate?.terrestrial||!b.climate.hz||b.climate.canon)continue;
   const parent=sys.byId.get(b.parent);
   if(b.kind==='planet'||(b.kind==='moon'&&parent?.kind==='planet'&&!parent.climate.terrestrial&&parent.r/R_EARTH>=6))farms.push(b);
  }
 }
 farms.sort((a,b)=>bySeed(a.id,b.id));
 if(farms.length<4)throw Error('Недостаточно пригодных аграрных миров');
 for(const b of farms.slice(0,4))settle(b,'agrarian');
 for(const key of populated){
  if(settledFamilies.has(key))continue;
  const options=families.get(key).flatMap(s=>system(s.id).bodies).filter(b=>!b.obs?.relocation&&!b.obs?.frontier&&b.climate?.terrestrial&&!b.climate.canon);
  options.sort((a,b)=>Number(b.climate.hz)-Number(a.climate.hz)||Number(b.source!=='Сценарий')-Number(a.source!=='Сценарий')||bySeed(a.id,b.id));
  settle(options[0]);
 }
 for(const star of stars.filter(s=>frontierFarms[s.name])){
  const body=system(star.id).bodies.find(b=>b.obs?.frontier);
  settle(body,'agrarian');
 }
 for(const {old,profile} of relocations){
  const next=system(old.starId).bodies.find(b=>b.obs?.relocation);
  settle(next,profile);
  portMap.get(next.id).replaces=old.id;
 }
 const grid=new Map(),cell=p=>p.map(x=>Math.floor(x/5));
 for(const p of ports){const k=cell(byId.get(p.sys).p).join('/');if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p);}
 for(const p of ports){const v=byId.get(p.sys).p,[i,j,k]=cell(v);p.near=[];
  for(let x=i-1;x<=i+1;x++)for(let y=j-1;y<=j+1;y++)for(let z=k-1;z<=k+1;z++)
   for(const q of grid.get([x,y,z].join('/'))||[])if(p!==q&&dist(v,byId.get(q.sys).p)<=5)p.near.push(q.id);
 }
 const firstPort=new Map(),systemPortCounts=new Map();
 // All components of a multiple stellar system share the types of its settled worlds.
 const systemTypes=new Map([...families.keys()].map(key=>[key,new Set()]));
 for(const p of ports){
  if(!firstPort.has(p.sys))firstPort.set(p.sys,p);
  const key=groupKey(byId.get(p.sys));
  systemPortCounts.set(key,(systemPortCounts.get(key)||0)+1);
  if(p.body.climate)systemTypes.get(key).add(p.body.climate.settlement);
 }
 for(const types of systemTypes.values())if(!types.size)types.add('vacant');
 return {stars,byId,observed,groups,firstPort,families,populated,systemPortCounts,systemTypes,system,ports,portMap,
  stats:{systems:families.size,inhabited:settledFamilies.size,stars:stars.length,planets:planetFile.bodies.filter(b=>b.source==='NASA').length,ports:ports.length}};
}
