import {KEYS,MILITARY,hash} from './world.mjs';

export const CAPACITY={AET:40,MANTA:30,GOLIATH:80,DAMOCLES:80,NEGEV:120,HERMES:400,KARAKUM:600,SAYAN:600};
export const MULTIPLIER={AET:1.5,MANTA:.667,GOLIATH:1,DAMOCLES:.333,NEGEV:.333,HERMES:1,KARAKUM:.5,SAYAN:.333};
export function generateRosters(ports){
 const slots=Object.fromEntries(KEYS.map(cls=>[cls,[]])),rosters=new Map();
 for(const p of ports){
  const original=p.index<=140,count=original?(p.index<4?12:5+p.index%4):2+hash(p.id)%2;
  rosters.set(p.id,[]);
  for(let i=0;i<count;i++){
   let cls;
   if(p.profile==='garrison')cls=MILITARY[i%MILITARY.length];
   else if(!original)cls=i<2?'AET':KEYS[hash(p.id+'carrier')%KEYS.length];
   else cls=i===count-1?'AET':p.index<4?KEYS[i%8]:KEYS[(p.index*3+i)%8];
   slots[cls].push(p);
  }
 }
 for(const cls of KEYS){
  const old=slots[cls],target=Math.round(old.length*MULTIPLIER[cls]);
  for(let i=0;i<target;i++){
   const p=old[Math.floor(i*old.length/target)];rosters.get(p.id).push(cls);
  }
 }
 return rosters;
}

// Keep the class totals from each catalogue expansion, then distribute the combined fleet.
export const HELIOS_FLEET={AET:18,HERMES:10,KARAKUM:2,SAYAN:2};
export function specializeFleet(ports,ships,eligible=()=>true){
 const bases=new Map(ports.map(p=>[p.id,{p,ships:[]}]));
 for(const x of ships)bases.get(x.home)?.ships.push(x);
 const transfers=[];
 function fill(cls,profiles,perWorld,source,limit=Infinity){
  const targets=[],donors=[];
  for(const base of bases.values()){
   const {p,ships}=base;
   if(profiles.includes(p.profile))targets.push(base);
   else if(p.index>=4&&source.includes(p.profile)){
    const candidates=ships.filter(x=>x.cls===cls&&eligible(x));
    // Retain local service, including at least two shuttles at outlying extraction ports.
    const spare=cls==='AET'?candidates.length-2:ships.length-1;
    donors.push(...candidates.slice(0,Math.max(0,spare)));
   }
  }
  const order=p=>p.sys==='sol'?-1:hash(cls+p.id);
  targets.sort((a,b)=>order(a.p)-order(b.p));
  donors.sort((a,b)=>hash(cls+a.home)-hash(cls+b.home));
  let used=0;
  for(const {p,ships} of targets){
   const present=ships.filter(x=>x.cls===cls).length;
   for(let i=present;i<perWorld;i++){
    if(!donors.length||used>=limit)return;
    const x=donors.pop(),old=bases.get(x.home).ships;
    old.splice(old.indexOf(x),1);
    x.home=p.id;ships.push(x);transfers.push(x);used++;
   }
  }
 }
 const extraction=['mine','salt'],industry=['foundry','factory','urban','agrarian'];
 fill('KARAKUM',['oil'],2,[...extraction,...industry,'ice']);
 fill('SAYAN',['mine'],1,[...industry,'oil'],4);
 fill('SAYAN',['ice'],1,[...industry,'oil','mine']);
 fill('SAYAN',['salt'],1,[...industry,'oil','mine'],145);
 fill('HERMES',[...industry,'ice'],4,['mine','oil']);
 fill('HERMES',['salt'],1,['mine','oil'],600);
 fill('AET',industry,8,extraction);
 for(const [cls,count] of Object.entries({MANTA:6,GOLIATH:3,DAMOCLES:1,NEGEV:3}))
  fill(cls,['garrison'],count,[...extraction,'oil','ice','foundry','factory','agrarian']);
 fill('NEGEV',['urban'],4,extraction);
 return transfers;
}
