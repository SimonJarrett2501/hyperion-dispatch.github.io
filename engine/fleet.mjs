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
