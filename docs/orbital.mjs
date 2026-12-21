import {liftHint} from './guidance.mjs?v=8dc075bd';
import {language,msg,quantity} from './locale.mjs';
import {GOODS} from './engine/world.mjs';
const tr=(ru,en)=>language==='en'?en:ru;
const el=id=>document.getElementById(id);
let draft=null;
export function renderOrbital(sim,c,request,{duration,notify,refresh}){
 const panel=el('orbitalLoad'),lift=c?.job?.lift;
 const key=c&&[c.id,c.port,request?.id].join('/');
 if(!c||c.cls!=='HERMES'||c.phase!=='orbit'){
  panel.hidden=true;draft=null;return false;
 }
 if(lift){
  panel.hidden=false;draft=null;panel.dataset.form='';
  panel.innerHTML='<div class="liftHeading">'+tr('ОРБИТАЛЬНАЯ ПОГРУЗКА','ORBITAL LOADING')+' · '+lift.mode+'</div>'+
   '<div class="liftStats">'+tr('Волна','Wave')+' '+lift.wave+' / '+lift.waves+' · '+lift.loaded+' / '+quantity(lift.total,'units')+'</div>'+
   '<progress value="'+lift.loaded+'" max="'+lift.total+'"></progress><div id="liftTime"></div>'+
   '<div class="sub">'+lift.team.map(id=>id+' · '+msg(({depart:'Взлёт',dock:'Стыковка',undock:'Расстыковка',arrive:'Посадка',carried:'Пристыкован',idle:'В космопорте'})[sim.getShip(id).phase])).join('<br>')+'</div>';
  tickOrbital(c,sim.s.t,duration);return true;
 }
 const info=sim.liftPlan(c);
 if(!info||sim.s.mode!=='dispatcher'){panel.hidden=true;draft=null;return false;}
 panel.hidden=false;
 const kinds=Object.keys(info.available);
 if(draft?.key!==key){
  draft={key,mode:'TRANSFER',cargo:Object.fromEntries(kinds.map(k=>[k,0]))};
  if(request&&kinds.includes(request.kind)){
   draft.cargo[request.kind]=Math.max(0,Math.min(info.capacity,info.available[request.kind],
    request.qty-(request.delivered||0)-sim.freight(c,request.kind)));
  }
 }
 const form=key+'|'+language;
 if(panel.dataset.form!==form){
  panel.dataset.form=form;
  panel.innerHTML='<div class="liftHeading">'+tr('ОРБИТАЛЬНАЯ ПОГРУЗКА','ORBITAL LOADING')+'</div>'+
   '<div class="liftModes"><button type="button" data-mode="TRANSFER">TRANSFER</button><button type="button" data-mode="DOCK">DOCK</button></div>'+
   '<div id="liftNote" class="sub"></div>'+
   kinds.map(k=>'<div class="holdRow" data-lift="'+k+'"><label for="lift-'+k+'">'+msg(GOODS[k])+'</label>'+
    '<input type="number" step="1" min="0" inputmode="numeric" aria-label="'+msg(GOODS[k])+'">'+
    '<input id="lift-'+k+'" type="range" min="0" step="1"><small id="liftStock-'+k+'"></small></div>').join('')+
   '<div id="liftEstimate" aria-live="polite"></div><button type="button" id="beginLift">'+tr('НАЧАТЬ ПОГРУЗКУ','START LOADING')+'</button>';
  for(const button of panel.querySelectorAll('[data-mode]'))button.onclick=()=>{
   draft.mode=button.dataset.mode;refresh(false);
  };
  for(const input of panel.querySelectorAll('input')){
   input.oninput=()=>{
    const k=input.closest('[data-lift]').dataset.lift;
    draft.cargo[k]=Math.min(+input.max,Math.max(0,Math.floor(input.valueAsNumber||0)));
    refresh(false);
   };
   input.onchange=()=>{input.value=draft.cargo[input.closest('[data-lift]').dataset.lift];};
  }
  el('beginLift').onclick=()=>{
   try{
    sim.startLift(c.id,draft.mode,draft.cargo);
    notify('');refresh(true);
   }catch(err){notify(err.message);refresh(false);}
  };
 }
 const plan=sim.liftPlan(c,draft.mode,draft.cargo);
 let left=plan.capacity;
 for(const k of kinds){
  draft.cargo[k]=Math.min(left,plan.available[k],draft.cargo[k]);
  left-=draft.cargo[k];
 }
 const current=sim.liftPlan(c,draft.mode,draft.cargo);
 for(const button of panel.querySelectorAll('[data-mode]'))button.setAttribute('aria-pressed',String(button.dataset.mode===draft.mode));
 el('liftNote').textContent=draft.mode==='DOCK'?
  tr('СКАТы останутся в ангаре с грузом и сядут в первом пункте назначения. Каждый занимает 80 ед.','Shuttles stay aboard with their cargo and land at the first destination. Each occupies 80 units.'):
  tr('СКАТы передадут груз в трюм и вернутся на поверхность.','Shuttles transfer cargo to the hold and return to the surface.');
 for(const row of panel.querySelectorAll('[data-lift]')){
  const k=row.dataset.lift,n=draft.cargo[k],max=Math.min(current.available[k],n+left);
  for(const input of row.querySelectorAll('input')){
   input.max=max;input.disabled=!max;
   input.setAttribute('aria-describedby','liftStock-'+k+(!max?' liftEstimate':''));
   if(input!==document.activeElement||input.type==='range'||input.value!==''&&+input.value!==n)input.value=n;
  }
  const stock=current.available[k];
  const limit=max?msg('до')+' '+max:
   !stock?tr('Нет запаса. Дождитесь пополнения.','Out of stock. Wait for supplies.'):
   current.capacity?tr('Лимит достигнут. Уменьшите другой груз.','Limit reached. Reduce another load.'):'';
  row.querySelector('small').textContent=msg('На складе')+' '+stock+(limit?' · '+limit:'');
 }
 const hint=liftHint(sim,c,current,request);
 el('liftEstimate').textContent=hint||
  (tr('СКАТы','AETs')+' '+current.count+' / '+current.team.length+' · '+tr('Волны','Waves')+' '+current.waves+' · '+duration(current.seconds));
 el('beginLift').disabled=Boolean(hint);
 el('beginLift').setAttribute('aria-describedby','liftEstimate');
 return current.total>0;
}
export function tickOrbital(c,t,duration){
 const time=el('liftTime');
 if(time&&c?.job?.lift)time.textContent=tr('Осталось ','Remaining ')+duration(Math.max(0,c.job.lift.until-t));
}
