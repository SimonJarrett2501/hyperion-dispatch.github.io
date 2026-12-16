const viewFields=['level','sys','body','ship','mapShip','follow','followLevel','focus','origin','shipCleared','mapCleared'];
export function captureView(ui,plot){
 const view=Object.fromEntries(viewFields.map(key=>[key,ui[key]]));
 view.focus=ui.focus?.slice()||null;
 return {view,zoom:plot.zoom,yaw:plot.yaw,pitch:plot.pitch};
}
export function restoreView(snapshot,ui,plot){
 plot.frameKey=null;
 Object.assign(ui,snapshot.view,{focus:snapshot.view.focus?.slice()||null});
 for(const key of ['zoom','yaw','pitch'])plot[key]=snapshot[key];
}
export class ViewHistory{
 constructor(){this.back=[];this.forward=[];}
 visit(current){this.back.push(current);this.forward.length=0;}
 move(direction,current){
  const source=this[direction],dest=direction==='back'?this.forward:this.back;
  if(!source.length)return null;
  dest.push(current);return source.pop();
 }
}
export function audibleHere(ui,world,port){
 if(ui.tab!=='console'||!port)return false;
 if(ui.level==='local')return ui.body===port.id;
 if(ui.level!=='system')return false;
 const a=world.byId.get(ui.sys),b=world.byId.get(port.sys);
 return a.id===b.id||a.group==='sirius'&&b.group===a.group;
}
