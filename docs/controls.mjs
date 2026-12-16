import {msg} from './locale.mjs';

export function bindTimeControls(win,doc,button,setSpeed){
 let shift=false,ctrl=false,pressed=false;
 const update=()=>setSpeed(shift?(ctrl?50:10):pressed?10:1);
 const modifiers=e=>{shift=e.shiftKey;ctrl=e.ctrlKey;update();};
 const reset=()=>{shift=ctrl=pressed=false;update();};
 win.addEventListener('keydown',modifiers);win.addEventListener('keyup',modifiers);
 win.addEventListener('blur',reset);doc.addEventListener('visibilitychange',()=>{if(doc.hidden)reset();});
 button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);pressed=true;modifiers(e);};
 button.onpointerup=button.onpointercancel=button.onlostpointercapture=()=>{pressed=false;update();};
}
export function bindFullscreen(panel,button,doc){
 let fallback=false;
 const sync=()=>{
  const active=doc.fullscreenElement===panel||fallback;
  panel.classList.toggle('expanded',active);button.setAttribute('aria-pressed',String(active));
  button.title=msg(active?'Выйти из полного экрана':'На весь экран');button.setAttribute('aria-label',button.title);
 };
 button.onclick=async()=>{
  if(doc.fullscreenElement===panel)await doc.exitFullscreen();
  else if(fallback)fallback=false;
  else{try{await panel.requestFullscreen();}catch{fallback=true;}}
  sync();
 };
 doc.addEventListener('fullscreenchange',sync);
 doc.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||doc.querySelector('dialog[open]'))return;
  if(fallback){fallback=false;sync();button.focus();}
  else if(doc.fullscreenElement===panel)doc.exitFullscreen().catch(()=>{});
 });
 return sync;
}

export function vesselClickAction(sim,selectedId,next,previousClick=selectedId){
 const selected=sim.getShip(selectedId);
 if(selected===next)return previousClick===next.id?'menu':'follow';
 if(selected&&sim.s.mode==='dispatcher'&&!selected.host&&sim.hasSlot(next,selected,{canUnload:false}))return 'dock';
 return 'follow';
}
