import {AXES,projectDirection} from './engine/axes.mjs';
import {quantize} from './engine/palette.mjs';
import {COLORS as C,SPECTRAL_COLORS as SC,PALETTE,drawVessel,stationIcon,vesselColor,vesselSelected} from './art.mjs?v=377c95c8';
import {AU,LY,TAU,norm,mul,sub,add,ephemeris,orbitState} from './engine/physics.mjs';
import {globeView,globePoint,shadeGlobe,splitTrack} from './engine/globe.mjs?v=eb08c7f3';
import {spectral,systemVisible} from './engine/world.mjs';
import {language,msg,nameOf,numberLocale} from './locale.mjs';
const sectorRadiusLy=100;
const maxSectorZoom=sectorRadiusLy/.001;

// Layout is in map pixels. The anchor is always the projected ephemeris position.
function placeMarker(anchor,radius,occupied){
 const inside=([x,y])=>x>=radius&&x<=800-radius&&y>=radius&&y<=600-radius;
 const clear=([x,y])=>occupied.every(d=>Math.hypot(x-d.x,y-d.y)>=d.r+radius+3);
 if(inside(anchor)&&clear(anchor))return anchor;
 const obstacle=occupied.find(d=>Math.hypot(anchor[0]-d.x,anchor[1]-d.y)<d.r+radius+3);
 const [cx,cy]=obstacle?[obstacle.x,obstacle.y]:anchor;
 const angle=Math.atan2(anchor[1]-cy,anchor[0]-cx);
 const reach=Math.hypot(Math.max(Math.abs(cx-radius),Math.abs(800-radius-cx)),Math.max(Math.abs(cy-radius),Math.abs(600-radius-cy)));
 for(let ring=(obstacle?.r||0)+radius+4;ring<=reach;ring+=2*radius+5){
  const steps=Math.max(12,Math.ceil(TAU*ring/(radius+3)));
  for(let i=0;i<Math.min(steps,180);i++){
   const arc=angle+Math.ceil(i/2)*(i%2?1:-1)*TAU/steps;
   const candidate=[cx+ring*Math.cos(arc),cy+ring*Math.sin(arc)];
   if(inside(candidate)&&clear(candidate))return candidate;
  }
 }
 return null;
}
// Clip long sector segments before the canvas tessellates their dash pattern.
function clipSegment(a,b){
 let start=0,end=1;
 for(const [axis,max] of [[0,800],[1,600]]){
  const delta=b[axis]-a[axis];
  if(!delta){if(a[axis]<-2||a[axis]>max+2)return null;continue;}
  const t0=(-2-a[axis])/delta,t1=(max+2-a[axis])/delta;
  start=Math.max(start,Math.min(t0,t1));end=Math.min(end,Math.max(t0,t1));
  if(start>end)return null;
 }
 const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 return [at(start),at(end)];
}
export class Plot{
 constructor(canvas,sim,ui,handlers){this.c=canvas;this.labels=canvas.parentElement?.querySelector('.mapText');this.labelIndex=0;this.ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});this.sim=sim;this.w=sim.w;this.u=ui;this.h=handlers;this.yaw=-.54;this.pitch=.51;this.zoom=1;this.hit=[];this.pointer=null;this.dragged=false;this.appearances=new Map();
  canvas.onpointerdown=e=>{if(e.button!==0)return;canvas.setPointerCapture(e.pointerId);this.pointer=[e.clientX,e.clientY];this.dragged=false;};
  canvas.onpointermove=e=>{if(!this.pointer)return;const dx=e.clientX-this.pointer[0],dy=e.clientY-this.pointer[1];if(Math.abs(dx)+Math.abs(dy)>1)this.dragged=true;this.yaw+=dx*.009;this.pitch=Math.min(1.55,Math.max(-1.55,this.pitch+dy*.009));this.pointer=[e.clientX,e.clientY];this.draw();};
  canvas.onpointerup=e=>{if(e.button!==0||!this.pointer)return;this.pointer=null;if(!this.dragged)this.pick(e);};canvas.onpointercancel=()=>{this.pointer=null;};canvas.ondblclick=e=>{if(e.button===0)this.pick(e,true);};
  canvas.addEventListener('wheel',e=>{e.preventDefault();this.scale(e.deltaY>0?.8:1.25);},{passive:false});
  canvas.onkeydown=e=>{if(e.key==='+'||e.key==='=')this.scale(1.3);else if(e.key==='-')this.scale(1/1.3);else if(e.key.startsWith('Arrow')){e.preventDefault();this.yaw+=e.key==='ArrowLeft'?-.15:e.key==='ArrowRight'?.15:0;this.pitch+=e.key==='ArrowUp'?.1:e.key==='ArrowDown'?-.1:0;this.draw();}};
 }
 appear(port,ship,now=performance.now()){this.appearances.set(ship,{port,start:now});}
 pulseRings(ships,now){
  if(!this.appearances.size)return;
  const g=this.ctx;
  for(const {x,pos,selected,markerRadius,pid} of ships){
   const event=this.appearances.get(x.id);if(!event||event.port!==pid)continue;
   const progress=(now-event.start)/1800;if(progress<0||progress>=1)continue;
   g.save();g.globalAlpha=.95*(1-progress);g.strokeStyle=vesselColor(selected);g.lineWidth=2;
   g.setLineDash([]);g.beginPath();g.arc(pos[0],pos[1],markerRadius*(1+2.2*progress),0,TAU);g.stroke();g.restore();
  }
 }
 scale(f){
  const minimum=this.u.level==='local'?Math.min(.35,this.satelliteZoom()):.35;
  const target=this.zoom*f;
  if(this.u.level==='sector'){
   this.followDensity=null;
   this.zoom=Math.max(this.zoom<minimum?1e-16:minimum,Math.min(maxSectorZoom,target));
  }else this.zoom=this.zoom>90||this.zoom<minimum?Math.max(1e-16,Math.min(1e16,target)):Math.max(minimum,Math.min(90,target));
  this.draw();
 }
 projectionScale(base){
  const u=this.u,frame=u.level==='sector'?'sector':u.level==='system'?u.sys:u.body;
  const km=u.level==='sector'?LY:1;
  if(u.follow&&this.frameKey&&this.frameKey!==frame&&this.pixelsPerKm>0){
   const density=this.followDensity?.ship===u.ship?this.followDensity.value:this.pixelsPerKm;
   this.zoom=density*km/base;
   this.followDensity=frame==='sector'&&this.zoom>maxSectorZoom?{ship:u.ship,value:density}:null;
  }
  if(!u.follow||!this.frameKey)this.followDensity=null;
  if(u.level==='sector')this.zoom=Math.min(maxSectorZoom,this.zoom);
  this.frameKey=frame;this.k=base*this.zoom;this.pixelsPerKm=this.k/km;
 }
 satelliteZoom(){const sys=this.w.system(this.u.sys),body=sys.byId.get(this.u.body);
  if(!body)return 1;
  const base=this.localExtent(body,sys);
  const farthest=Math.max(base,...sys.bodies.filter(m=>m.parent===body.id).map(m=>m.a*(1+m.e)+m.r));
  return base/farthest;
 }
 localExtent(body,sys){
  if(body.kind==='station')return sys.byId.get(body.parent).r;
  const station=sys.bodies.find(b=>b.kind==='station'&&b.parent===body.id);
  return Math.max(body.r*5.5,(station?.a||0)*1.15);
 }
 reset(){this.zoom=1;this.yaw=-.54;this.pitch=.51;this.u.follow=false;this.u.focus=null;this.draw();}
 freeze(){
  if(this.u.follow&&this.center){
   this.u.focus=this.u.level==='local'&&this.localOrigin?sub(this.center,this.localOrigin):this.center.slice();
  }
  this.u.follow=false;
 }
 pick(e,double=false){const r=this.c.getBoundingClientRect(),x=(e.clientX-r.left)*800/r.width,y=(e.clientY-r.top)*600/r.height;
  let found=null,rank=Infinity,best=Infinity;
  for(const v of this.hit){
   const d=Math.hypot(v.x-x,v.y-y);
   if(d>Math.max(v.radius||0,v.priority?15:8))continue;
   const tier=v.type!=='ship'&&d<=(v.radius||1)?0:1;
   if(tier<rank||tier===rank&&d<best){found=v;rank=tier;best=d;}
  }
  if(found)this.h.pick(found,double);}
 proj(v){const p=projectDirection(sub(v,this.center),this.yaw,this.pitch);return [398+p[0]*this.k,304+p[1]*this.k,p[2]];}
 compass(){const canvas=document.getElementById('axes'),box=canvas.getBoundingClientRect();
  const width=Math.max(1,Math.round(box.width*devicePixelRatio)),height=Math.max(1,Math.round(box.height*devicePixelRatio));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const g=canvas.getContext('2d');g.setTransform(width/110,0,0,height/92,0,0);g.fillStyle=C.bg;g.fillRect(0,0,110,92);
  g.strokeStyle=C.border;g.strokeRect(.5,.5,109,91);const cx=55,cy=47;
  const projected=Object.entries(AXES).map(([key,v])=>({key,p:projectDirection(v,this.yaw,this.pitch)})).sort((a,b)=>a.p[2]-b.p[2]);
  for(const {key,p} of projected){const color={X:C.orange,Y:C.mint,Z:C.cyan}[key],x=cx+p[0]*31,y=cy+p[1]*31;
   g.strokeStyle=color;g.setLineDash([2,4]);g.beginPath();g.moveTo(cx-p[0]*17,cy-p[1]*17);g.lineTo(cx,cy);g.stroke();g.setLineDash([]);
   g.beginPath();g.moveTo(cx,cy);g.lineTo(x,y);g.stroke();g.fillStyle=color;g.fillRect(Math.round(x)-1,Math.round(y)-1,3,3);
   g.font='bold 16px "Sector Mono", monospace';g.fillText(key,Math.round(cx+p[0]*41)-4,Math.round(cy+p[1]*40)+4);}
  g.fillStyle=C.text;g.fillRect(cx-1,cy-1,3,3);}
 line(a,b,color,dash=[],width=1){
  if(this.u.level==='sector'&&this.zoom>90){
   const clipped=clipSegment(a,b);if(!clipped)return;
   [a,b]=clipped;
  }
  const g=this.ctx;g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dash);g.beginPath();g.moveTo(Math.round(a[0])+.5,Math.round(a[1])+.5);g.lineTo(Math.round(b[0])+.5,Math.round(b[1])+.5);g.stroke();g.setLineDash([]);g.lineWidth=1;}
 surfaceLeader({target,marker,selected}){
  // Outline individual dashes so both the day and night side stay legible.
  const dash=selected?[6,3]:[4,4];
  this.line(target,marker,C.bg,dash,selected?4:3);
  this.line(target,marker,selected?C.orange:C.mint,dash,selected?2:1.5);
 }
 path(pts,color,dash=[],close=false){this.strokePath(pts.map(p=>this.proj(p)),color,dash,close);}
 strokePath(pts,color,dash=[],close=false){
  if(pts.length<2)return;
  const g=this.ctx;g.strokeStyle=color;g.setLineDash(dash);g.beginPath();
  pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
  if(close)g.closePath();g.stroke();g.setLineDash([]);
 }
 // A pad is tangent to the sphere. It narrows at the limb. During descent
 // the altitude guide contracts until the moving mark touches that pad.
 contact({point,selected,marker,approach},radius){
  const {pos,foot,normal:[dx,dy,dz],landed,hidden}=point;
  if(hidden||radius<5)return;
  const g=this.ctx,ink=selected?C.orange:C.mint;
  if(landed||approach&&dz<=0){
   const major=Math.min(radius*.14,selected?9:5),minor=Math.max(1,major*Math.abs(dz));
   const oval=(extra,color)=>{
    g.beginPath();g.ellipse(foot[0],foot[1],minor+extra,major+extra,Math.atan2(dy,dx),0,TAU);
    g.fillStyle=color;g.fill();
   };
   oval(1,C.bg);
   if(landed||selected){
    oval(0,landed?ink:C.subdued);
    if(major>=3)oval(-.9,C.bg);
   }
   if(!landed&&Math.hypot(foot[0]-pos[0],foot[1]-pos[1])>4){
    this.line(foot,pos,C.bg);this.line(foot,pos,ink,[1,3]);
   }
  }
  if(marker!==pos){
   const size=selected?4:2;
   this.point(pos,size+2,C.bg);this.point(pos,size,ink);
  }
 }
 label(p,txt,color,dy=-8,bodyName=false,below=false){
  if(!this.labels)return;
  txt=txt==='ПРИСТЫКОВАН'?msg(txt):nameOf(txt);
  let label=this.labels.children[this.labelIndex++];
  if(!label){label=document.createElement('span');this.labels.append(label);}
  if(bodyName)label.dataset.bodyName=txt;else delete label.dataset.bodyName;
  label.style.transform=below?'translateX(-50%)':'';
  if(label.textContent!==txt)label.textContent=txt;label.style.left=((p[0]+(below?0:9))/8)+'%';label.style.top=((p[1]+dy)/6)+'%';label.style.color=color;
 }
 point(p,rad,color){const g=this.ctx;g.fillStyle=color;g.fillRect(Math.round(p[0]-rad/2),Math.round(p[1]-rad/2),rad,rad);}
 cross(p,col,size=10){for(const sx of [-1,1])for(const sy of [-1,1]){const e=[p[0]+sx*size,p[1]+sy*size];this.line(e,[e[0]-sx*4,e[1]],col);this.line(e,[e[0],e[1]-sy*4],col);}}
 hitAt(p,obj){const r=obj.radius||0;if(p[0]+r<0||p[0]-r>800||p[1]+r<0||p[1]-r>600)return;this.hit.push({x:p[0],y:p[1],...obj});}
 stage(){const g=this.ctx;g.fillStyle=C.bg;g.fillRect(0,0,800,600);g.lineWidth=1;
  for(let x=10;x<800;x+=20){this.line([x,0],[x,x%100===10?7:3],C.grid);this.line([x,600],[x,596],C.grid);}
  for(let y=10;y<600;y+=20){this.line([0,y],[y%100===10?7:3,y],C.grid);this.line([800,y],[795,y],C.grid);}
 }
 ring(r,color,dash=[],origin=[0,0,0]){const pts=[];for(let j=0;j<=100;j++)pts.push(add(origin,[r*Math.cos(j*TAU/100),r*Math.sin(j*TAU/100),0]));
  if(this.u.level==='sector'&&this.zoom>90){
   const projected=pts.map(v=>this.proj(v));
   for(let i=1;i<projected.length;i++)this.line(projected[i-1],projected[i],color,dash);
  }else this.path(pts,color,dash);
 }
 sector(){const u=this.u,w=this.w,sim=this.sim,ship=sim.getShip(u.ship),layers=u.layers;
  this.center=u.follow&&ship?sim.pos(ship):u.focus||[0,0,0];this.projectionScale(3.45);
  for(const r of [25,50,75,100]){this.ring(r,r===100?PALETTE[18]:PALETTE[3],r===100?[]:[4,4]);const p=this.proj([0,r,0]);this.label(p,String(r),C.subdued,2);}
  for(const v of Object.values(AXES).map(v=>mul(v,100))){this.line(this.proj(mul(v,-1)),this.proj(v),PALETTE[4],[2,5]);}
  const named=[],s=this.ctx,visible=st=>systemVisible(w,st,layers.systems);
  for(const st of w.stars){if(!visible(st))continue;const p=this.proj(st.p);if(p[0]<1||p[0]>799||p[1]<2||p[1]>598)continue;
   const spec=spectral(st),special=(w.systemPortCounts.get(st.group||st.id)||0)>=3;
   let color=SC[spec]||SC.UNKNOWN;
   if(!special){const n=st.id.length+Math.round(Math.abs(st.p[0])*19);color=n%3===0?PALETTE[5]:PALETTE[3];}
   this.point(p,special?3:1,color);this.hitAt(p,{type:'star',id:st.id});
   if(special&&(this.zoom>5||st.id===u.sys)&&Math.abs(st.p[2])>1){const foot=this.proj([st.p[0],st.p[1],0]);this.line(foot,p,PALETTE[17],[2,4]);this.point(p,3,color);}
   let overlay;
   if(layers.shortage||layers.load){
    const port=w.firstPort.get(st.id),record=port&&sim.s.ports[port.id];
    if(record&&(layers.shortage?record.production<.8:record.visits>1)){
     overlay=layers.shortage?C.danger:C.cyan;this.cross(p,overlay,6);
    }
   }
   if(special)named.push({st,p,overlay});
  }
  for(const x of sim.s.ships){
   const j=x.job;if(!j||x.host||!u.layers.classes[x.cls]||(x.mode==='AUTONOMOUS'&&!layers.auto))continue;
   const a=w.byId.get(sim.p(j.from).sys).p,b=w.byId.get(sim.p(j.to).sys).p,own=vesselSelected(u,x.id);
   if(layers.traffic||own){this.line(this.proj(a),this.proj(b),own?C.orange:PALETTE[19],own?[]:[2,3]);}
   if(x.cancelled&&sim.s.t-x.cancelled.t<1800)this.line(this.proj(x.cancelled.a),this.proj(x.cancelled.b),C.danger,[4,4]);
   if(x.phase==='cruise'||x.phase==='seek'&&!sim.localChasePort(x)){const p=this.proj(sim.pos(x));drawVessel(s,x.cls,p[0],p[1],{scale:own?.72:.38,selected:own});if(x.aboard.length)this.label(p,'ПРИСТЫКОВАН',own?C.orange:C.mint,own?17:10,false,true);this.hitAt(p,{type:'ship',id:x.id,priority:own,radius:own?15:8});}
  }
  const pa=sim.p(u.origin),pb=sim.p(u.dest);
  if(pa&&pb){const target=w.byId.get(pb.sys),a=this.proj(w.byId.get(pa.sys).p),b=this.proj(target.p);this.line(a,b,C.orange,[5,4]);if(visible(target))this.cross(b,C.orange,9);}
  const taken=[];const anchors=[u.sys,'sol',pb?.sys,'ross128','trappist1'];named.sort((a,b)=>(anchors.includes(a.st.id)?-1:0)-(anchors.includes(b.st.id)?-1:0));
  for(const {st,p,overlay} of named){const important=st.id===u.sys||st.id==='sol';const col=overlay||(st.id===u.sys?C.orange:C.mint);
   if(important&&(!u.mapCleared||st.id!==u.sys)){this.cross(p,col,12);this.point(p,5,col);}
   if(p[0]<30||p[0]>680||p[1]<52||p[1]>550)continue;
   if(taken.length>15||taken.some(q=>Math.abs(q[0]-p[0])<110&&Math.abs(q[1]-p[1])<22))continue;
   this.label(p,st.name.replace(/^Gaia /,'G '),important?col:PALETTE[7]);taken.push(p);
  }
  if(!u.follow&&!u.mapCleared&&u.sys!=='sol'){const st=w.byId.get(u.sys);if(visible(st))this.cross(this.proj(st.p),C.orange,13);}
  const scale=(sectorRadiusLy/this.zoom).toLocaleString(numberLocale,{maximumSignificantDigits:3})+' '+msg('св. лет');
  this.h.readout(msg('ГЕЛИОЦЕНТРИЧЕСКАЯ СК'),scale+' · ICRS',msg('✦ Звезда　 ▪ Система с 3+ космопортами　 ┄ Маршрут'));
 }
 physical(){const u=this.u,sim=this.sim,sys=this.w.system(u.sys),b=sys.byId.get(u.body)||sys.bodies[1]||sys.bodies[0],t=sim.s.t,states=ephemeris(sys,t),local=u.level==='local';
  const follow=sim.getShip(u.ship);const tracking=u.follow&&follow?sim.local(follow,t,local):null;
  const pair=sys.star.group==='sirius'&&!local?this.w.groups.get('sirius').filter(id=>id!==u.sys).map(id=>this.w.system(id)):[];
  const offset=other=>mul(sub(other.star.p,sys.star.p),LY);
  const radius=local?this.localExtent(b,sys):Math.max(...pair.map(other=>norm(offset(other))*1.15),...sys.bodies.filter(b=>b.depth===1).map(b=>b.a*(1+b.e)),sys.bodies[0].r*4);
  this.localOrigin=local?states.get(b.id).p:null;
  this.center=tracking&&tracking.sys===u.sys?tracking.local:add(this.localOrigin||[0,0,0],u.focus||[0,0,0]);this.projectionScale(235/radius);
  const solid=local&&(b.kind==='planet'||b.kind==='moon');
  const globe=solid?globeView(this.proj(this.localOrigin),Math.max(2,b.r*this.k),this.k,this.yaw,this.pitch,
   sub(states.get(sys.bodies[0].id).p,this.localOrigin)):null;
  const foreground=[],contacts=[],labels=[];
  let shipLine='';
  const track=(relative,bodyId,color,dash=[])=>{
   const origin=states.get(bodyId)?.p;
   if(!origin)return;
   if(!globe||bodyId!==b.id){this.path(relative.map(p=>add(origin,p)),color,dash);return;}
   const points=relative.map(p=>globePoint(globe,p).pos);
   for(const run of splitTrack(points)){
    const draw=()=>this.strokePath(run.points,color,dash);
    if(run.near)foreground.push(draw);else draw();
   }
  };
  const g=this.ctx;for(const r of [.25,.5,.75,1])this.ring(radius*r,PALETTE[3],[2,5],local?states.get(b.id).p:[0,0,0]);
  if(local){const origin=states.get(b.id).p;
   if(u.layers.spheres&&b.mu){for(const [r,col,txt] of [[b.soi,C.cyan,'SOI'],[b.r/Math.sqrt(.75),C.orange,'FEZ']]){if(!isFinite(r)||r*this.k>4000)continue;
    const p=this.proj(origin);g.strokeStyle=col;g.setLineDash([3,5]);g.beginPath();g.arc(p[0],p[1],r*this.k,0,TAU);g.stroke();g.setLineDash([]);
    this.label([p[0]+r*this.k,p[1]],txt,col,0);
    labels.push({x:p[0]+r*this.k+21,y:p[1]-8,r:17});}}
  }
  const occupied=[],bodies=[],ships=[],leaders=[],pulses=[];
  for(const other of pair){
   const origin=offset(other),p=this.proj(origin),color=SC[spectral(other.star)]||C.text;
   const companionStates=ephemeris(other,t);
   for(const planet of other.bodies.filter(o=>o.kind==='planet')){
    if(u.layers.orbits){const pts=[];for(let i=0;i<=85;i++)pts.push(add(origin,orbitState(planet,t+i*planet.period/85).p));this.path(pts,C.grid);}
    this.point(this.proj(add(origin,companionStates.get(planet.id).p)),3,C.subdued);
   }
   g.beginPath();g.fillStyle=color;g.arc(p[0],p[1],6,0,TAU);g.fill();
   this.label(p,other.star.name,color,-10);this.hitAt(p,{type:'component',id:other.star.id,radius:7,priority:true});
   occupied.push({x:p[0],y:p[1],r:7});
  }
  const visibleBodies=sys.bodies.filter(body=>local?(body.id===b.id||body.parent===b.id):body.depth<=1);
  for(const body of visibleBodies){
   const anchor=this.proj(states.get(body.id).p);
   if(body.parent&&u.layers.orbits&&(!local||body.parent===b.id)){
    const parent=states.get(body.parent).p,pts=[];
    for(let i=0;i<=85;i++)pts.push(add(parent,orbitState(body,t+i*body.period/85).p));
    this.path(pts,body.id===b.id?PALETTE[19]:C.grid,[]);
   }
   const size=body.kind==='station'?18:globe&&body===b?globe.radius:local?Math.max(2,Math.min(300,body.r*this.k)):body.kind==='star'?6:4;
   if(anchor[0]+size<0||anchor[0]-size>800||anchor[1]+size<0||anchor[1]-size>600)continue;
   const pos=local&&body.depth>1&&body.id!==b.id?placeMarker(anchor,size,occupied):anchor;
   if(!pos)continue;
   if(pos!==anchor)leaders.push([anchor,pos]);
   bodies.push({body,pos,size});occupied.push({x:pos[0],y:pos[1],r:size});
   if(globe&&body===b&&!u.mapCleared)labels.push({x:pos[0]+26,y:pos[1]-size-16,r:19});
  }
  occupied.push(...labels);
  const localShips=[];
  for(const x of sim.s.ships){
   const tracked=u.follow&&x.id===u.mapShip;
   if(x.host||(!tracked&&(!u.layers.classes[x.cls]||x.mode==='AUTONOMOUS'&&!u.layers.auto)))continue;
   const chase=sim.localChasePort(x),maneuver=x.phase==='depart'||x.phase==='arrive'||Boolean(chase);
   const noticed=this.appearances.get(x.id);
   if(!maneuver&&!local&&!noticed)continue;
   let pid=x.phase==='depart'?x.job.from:x.phase==='arrive'?x.job.boardAt||x.job.to:chase||x.port;
   if(x.phase==='dock'||x.phase==='undock'){
    const carrier=x.saved?x:sim.getShip(x.pair);
    pid=carrier?.contactAnchor?.pid||(x.job?.shuttleTask?carrier?.port:null);
   }else if(!maneuver&&!['orbit','idle','waitIntercept'].includes(x.phase))continue;
   const port=sim.p(pid);if(!port||port.sys!==u.sys||local&&port.body.id!==b.id)continue;
   const selected=vesselSelected(u,x.id);
   const state=sim.local(x,t,(selected||!!globe)&&maneuver);if(!state)continue;
   let touchdown=null;
   if((selected||local)&&['depart','arrive'].includes(x.phase)&&u.layers.prediction){
    const host=port.body,trace=sim.getArc(x).points,dt=t-x.start;
    track([...trace.filter(v=>v.t<dt).map(v=>v.p),state.rel.p],host.id,C.mint);
    track([state.rel.p,...trace.filter(v=>v.t>dt).map(v=>v.p)],host.id,C.cyan,[4,3]);
    if(globe){
     const end=globePoint(globe,trace.at(-1).p,x.phase==='arrive'&&x.cls!=='HERMES'&&!x.job.dockOrbit);
     if(!end.hidden){
      foreground.push(()=>this.cross(end.pos,C.amber,4));
      if(end.landed&&dt>=(x.end-x.start)/2)touchdown=end.foot;
     }
    }else this.cross(this.proj(add(states.get(host.id).p,trace.at(-1).p)),C.amber,4);
   }else if(x.phase==='orbit'&&local&&u.layers.prediction){
    const r=b.r*(x.orbitScale||1.55);
    track(Array.from({length:101},(_,i)=>[r*Math.cos(i*TAU/100),r*Math.sin(i*TAU/100),0]),b.id,C.cyan,[3,4]);
   }
   const old=x.cancelled?.local;
   if(old?.sys===u.sys&&u.layers.prediction&&old.points)track(old.points,old.body,C.danger,[4,3]);
   const landed=x.phase==='idle'||(['dock','undock'].includes(x.phase)&&Math.abs(norm(state.rel.p)-b.r)<1e-4);
   const point=globe&&globePoint(globe,state.rel.p,landed);
   if(point&&selected){
    const h=Math.max(0,norm(state.rel.p)-b.r);
    const altitude=h.toLocaleString(numberLocale,{maximumFractionDigits:h<1?2:1});
    shipLine=x.id+' · '+(landed?msg('На поверхности'):'h = '+altitude+' '+msg('км'));
    if(point.hidden)shipLine+=language==='en'?' · Beyond horizon':' · За горизонтом';
   }
   const p=point?point.pos:this.proj(state.local);if(p[0]<0||p[0]>800||p[1]<0||p[1]>600)continue;
   const markerRadius=selected?26:16;
   if(!local&&(!maneuver||occupied.some(d=>Math.hypot(p[0]-d.x,p[1]-d.y)<d.r+markerRadius+3))){
    if(noticed)pulses.push({x,pos:p,selected,markerRadius,pid});
    continue;
   }
   const approach=point&&['depart','arrive'].includes(x.phase)&&norm(state.rel.p)<b.r*1.5;
   localShips.push({x,p,markerRadius,selected,point,approach,pid,noticed,touchdown});
  }
  // Give the selected ship the shortest available leader to its contact.
  if(globe)localShips.sort((a,b)=>b.selected-a.selected);
  for(const {x,p,markerRadius,selected,point,approach,pid,noticed,touchdown} of localShips){
   const pos=local?placeMarker(p,markerRadius,occupied):p;
   let target=null;
   if(point&&!point.hidden&&pos&&globe.radius>=5){
    if(touchdown)target=touchdown;
    else if(pos!==p)target=point.landed?point.foot:p;
   }
   if(point)contacts.push({point,selected,marker:pos,approach,target});
   if(!pos)continue;
   if(pos!==p&&!target)leaders.push([p,pos]);
   occupied.push({x:pos[0],y:pos[1],r:markerRadius});
   const marker={x,pos,selected,markerRadius,pid};ships.push(marker);if(noticed)pulses.push(marker);
  }
  // External icons remain clickable when the hull is behind the horizon.
  for(const [anchor,pos] of leaders)this.line(anchor,pos,C.subdued,[2,3]);
  this.pulseRings(pulses,performance.now());
  for(const {body,pos,size} of bodies){
   if(body.kind==='station'){
    if(stationIcon)g.drawImage(stationIcon,pos[0]-size,pos[1]-size,2*size,2*size);
    if(body.id===b.id&&!u.mapCleared)this.cross(pos,C.orange,size+2);
    this.label(pos,body.name,C.amber,-size-4,true);this.hitAt(pos,{type:'body',id:body.id,radius:size,priority:true});continue;
   }
   const color=body.kind==='star'?(SC[spectral(sys.star)]||C.amber):!body.port?C.vacant:body.climate.settlement==='garrison'?C.garrison:body.climate.settlement==='industrial'?C.industrial:C.agrarian;
   if(local&&size>=5&&(body.kind==='planet'||body.kind==='moon')){
    const view=body===b?globe:globeView(pos,size,this.k,this.yaw,this.pitch,sub(states.get(sys.bodies[0].id).p,states.get(body.id).p));
    shadeGlobe(g,view,color);
   }else{g.beginPath();g.fillStyle=color;g.arc(pos[0],pos[1],size,0,TAU);g.fill();}
   if(body.id===b.id&&!u.mapCleared){this.cross(pos,C.orange,Math.max(9,size+3));this.label(pos,body.name,C.orange,local?-size-8:-8,body.kind!=='star');}
   else if(pair.length&&body.kind==='star')this.label(pos,body.name,C.mint,-12);
   else if(!local&&(pos[0]-398)**2+(pos[1]-304)**2>1500)this.label(pos,body.name,C.subdued,-8,body.kind!=='star');
   this.hitAt(pos,{type:'body',id:body.id,radius:size,priority:body.id===b.id});
  }
  for(const draw of foreground)draw();
  // Leaders sit over the shaded globe but underneath every landing pad.
  contacts.sort((a,b)=>a.selected-b.selected);
  for(const mark of contacts)if(mark.target)this.surfaceLeader(mark);
  for(const mark of contacts)this.contact(mark,globe.radius);
  for(const {x,pos,selected,markerRadius} of ships){
   drawVessel(g,x.cls,pos[0],pos[1],{scale:selected?.9:.55,selected});
   if(x.aboard.length)this.label(pos,'ПРИСТЫКОВАН',selected?C.orange:C.mint,selected?20:13,false,true);
   this.hitAt(pos,{type:'ship',id:x.id,priority:selected,radius:markerRadius});
  }
  const scale=local?Math.round(radius/this.zoom).toLocaleString(numberLocale)+' '+msg('км'):
   (radius/AU/this.zoom).toLocaleString(numberLocale,{minimumFractionDigits:2,maximumFractionDigits:2})+' '+msg('а.е.');
  this.h.readout(msg(local?'ОКРЕСТНОСТИ ТЕЛА':'СИСТЕМНАЯ СК'),scale,
   msg(local?'━ Факт　 ┄ Прогноз　 + Манёвр　 ┄ Отмена':'● Промышленный　 ◆ Гарнизон　 ● Аграрный / город　 ○ Незаселённый'),shipLine);
 }
 draw(){const now=performance.now();
  for(const [id,event] of this.appearances)if(now-event.start>=1800)this.appearances.delete(id);
  if(this.u.follow){
  const u=this.u,x=this.sim.getShip(u.ship);
  if(x){
   const pref=u.followLevel||'local',state=pref==='sector'?null:this.sim.local(x);
   if(state){u.sys=state.sys;u.body=state.body.id;u.level=pref;}
   else u.level='sector';
   this.sim.activeSystem=u.level==='sector'?null:u.sys;
  }
 }this.hit=[];this.labelIndex=0;this.stage();if(this.u.level==='sector')this.sector();else this.physical();this.ctx.putImageData(quantize(this.ctx.getImageData(0,0,800,600)),0,0);while(this.labels&&this.labels.childElementCount>this.labelIndex)this.labels.lastElementChild.remove();this.compass();}
}

