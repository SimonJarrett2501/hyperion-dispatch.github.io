export const AU=149597870.7, LY=9460730472580.8, DAY=86400, MU_EARTH=398600.4355, MU_SUN=132712440041.94, R_EARTH=6371.0084, R_SUN=695700, TAU=2*Math.PI, ZERO=[0,0,0];
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
export const norm=a=>Math.hypot(...a);
export const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
export const unit=a=>mul(a,1/(norm(a)||1));
export const mix=(a,b,u)=>add(a,mul(sub(b,a),u));
export function gravityGate(radius,distance){const boundary=radius/Math.sqrt(.75);return {ratio:(radius/distance)**2,boundary,allowed:radius>0&&distance>boundary};}
export function rotation(i,w,o){const ci=Math.cos(i),si=Math.sin(i),cw=Math.cos(w),sw=Math.sin(w),co=Math.cos(o),so=Math.sin(o);return [co*cw-so*sw*ci,-co*sw-so*cw*ci,so*cw+co*sw*ci,-so*sw+co*cw*ci,sw*si,cw*si];}
const rad=Math.PI/180;
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function orientOrbit(angles,normal,xDirection){
 const z=unit(normal),x=unit(xDirection),y=cross(z,x);
 const translate=v=>add(add(mul(x,v[0]),mul(y,v[1])),mul(z,v[2]));
 const a=translate([angles[0],angles[2],angles[4]]),b=translate([angles[1],angles[3],angles[5]]);
 return [a[0],b[0],a[1],b[1],a[2],b[2]];
}
export function orbitBasis(angles,r,starPosition){
 if(r.source==='JPL'){
  if(r.plane==='laplace'&&Number.isFinite(r.poleRa)&&Number.isFinite(r.poleDec)){
   const a=r.poleRa*rad,d=r.poleDec*rad;return orientOrbit(angles,[Math.cos(d)*Math.cos(a),Math.cos(d)*Math.sin(a),Math.sin(d)],[-Math.sin(a),Math.cos(a),0]);}
  const e=23.43928*rad;return orientOrbit(angles,[0,-Math.sin(e),Math.cos(e)],[1,0,0]);}
 if(r.source==='NASA'&&norm(starPosition)){const z=unit(starPosition),east=unit(cross([0,0,1],z));return orientOrbit(angles,z,east);}
 return angles;
}
export function orbitState(b,t){
  if(!b.parent)return {p:ZERO,v:ZERO};
  const n=TAU/b.period,m=(b.mean+n*t)%TAU;let E=b.e>.8?Math.sign(m||1)*Math.PI:m;
  for(let k=0;k<18;k++){const delta=(E-b.e*Math.sin(E)-m)/(1-b.e*Math.cos(E));E-=delta;if(Math.abs(delta)<1e-13)break;}
  const c=Math.cos(E),s=Math.sin(E),f=Math.sqrt(1-b.e*b.e),de=n/(1-b.e*c),q=b.angles;
  const rot=(x,y)=>[q[0]*x+q[1]*y,q[2]*x+q[3]*y,q[4]*x+q[5]*y];
  return {p:rot(b.a*(c-b.e),b.a*f*s),v:rot(-b.a*s*de,b.a*f*c*de)};
}
export function ephemeris(sys,t){const states=new Map();for(const b of sys.bodies){const l=orbitState(b,t),p=states.get(b.parent);states.set(b.id,p?{p:add(p.p,l.p),v:add(p.v,l.v)}:l);}return states;}
export function atGate(sys,states,pos){let host=sys.bodies[0],depth=-1,f=Infinity;
  for(const b of sys.bodies.slice(1)){if(!b.mu)continue;const d=dist(pos,states.get(b.id).p);if(d<=b.soi&&(b.depth>depth||(b.depth===depth&&d/b.soi<f))){host=b;depth=b.depth;f=d/b.soi;}}
  return {body:host,...gravityGate(host.r,dist(pos,states.get(host.id).p))};}
function field(mu,d){const r=norm(d);return r>0?mul(d,mu/(r*r*r)):ZERO;}
export function tidalAcceleration(sys,states,host,pos){
  let a=field(host.mu,mul(pos,-1));const origin=states.get(host.id).p;
  for(const b of sys.bodies){if(b===host)continue;const d=sub(states.get(b.id).p,origin);a=add(a,sub(field(b.mu,sub(d,pos)),field(b.mu,d)));}return a;
}
export function midpoint(state,t,h,acc){const a0=acc(state.p,state.v,t),v=add(state.v,mul(a0,h/2));return {p:add(state.p,mul(v,h)),v:add(state.v,mul(acc(add(state.p,mul(state.v,h/2)),v,t+h/2),h))};}
export function parking(b,t,phase=0,scale=1.55){if(b.kind==='station')return {p:ZERO,v:ZERO};const r=scale*b.r,n=Math.sqrt(b.mu/r**3),q=n*t+phase;return {p:[r*Math.cos(q),r*Math.sin(q),0],v:[-r*n*Math.sin(q),r*n*Math.cos(q),0]};}
// Reference for the flight controller. The full external gravitational field remains in the numerical integration.
function transfer(body,T,time,ascending,phase=0,scale=1.55,correction=0){
  const u=Math.max(0,Math.min(1,time/T)),h=u*u*(3-2*u),dh=6*u*(1-u)/T,ddh=(6-12*u)/(T*T);
  const r0=ascending?body.r:body.r*scale,r1=ascending?scale*body.r:body.r;
  const r=r0+(r1-r0)*h,rd=(r1-r0)*dh,rdd=(r1-r0)*ddh,n=Math.sqrt(body.mu/(scale*body.r)**3);
  const angle=phase+correction*h+n*T*(ascending?u**3-.5*u**4:u-u**3+.5*u**4);
  const w=correction*dh+n*(ascending?h:1-h),wd=correction*ddh+n*(ascending?dh:-dh);
  const radial=[Math.cos(angle),Math.sin(angle),0],tangent=[-radial[1],radial[0],0];
  return {p:mul(radial,r),v:add(mul(radial,rd),mul(tangent,r*w)),a:add(mul(radial,rdd-r*w*w),mul(tangent,2*rd*w+r*wd))};
}
export function approachEntry(b,bodyVelocity){const v=mul(bodyVelocity,-1);const dir=norm(v)?unit(v):[1,0,0];return {p:mul(dir,b.r*1.8),v};}
function baseReference(b,kind,start,T,t,entry,orbitOnly=false,phase=0,scale=1.55){
  if(b.kind==='station'){
    if(kind!=='arrive'||!entry)return {p:ZERO,v:ZERO,a:ZERO};
    // Hermite capture from the FTL exit state to the moving berth.
    const u=Math.min(1,Math.max(0,t/T)),v=entry.v,p=entry.p;
    return {p:add(mul(p,1-3*u*u+2*u**3),mul(v,t*(1-u)**2)),
     v:add(mul(p,6*u*(u-1)/T),mul(v,1-4*u+3*u*u)),
     a:add(mul(p,(12*u-6)/T**2),mul(v,(6*u-4)/T))};
  }
  if(kind==='depart'){
    // Meet the liner at its future orbital longitude with matching velocity.
    const n=Math.sqrt(b.mu/(scale*b.r)**3);
    const offset=entry?.dockPhase==null?0:entry.dockPhase+n*(start+T/2)-phase;
    return transfer(b,T,t,true,phase,scale,Math.atan2(Math.sin(offset),Math.cos(offset)));
  }
  if(kind==='departOrbit'){const p=parking(b,start+t,phase,scale);return {...p,a:field(b.mu,mul(p.p,-1))};}
  const capture=T*.5,brake=Math.min(12,capture*.2);const initial=entry||{p:[b.r*1.8,0,0],v:ZERO};
  const stopped=add(initial.p,mul(initial.v,brake*.5)),arg=Math.atan2(stopped[1],stopped[0]);
  if(t<brake){const dt=Math.max(0,t);return {p:add(initial.p,mul(initial.v,dt-.5*dt*dt/brake)),v:mul(initial.v,1-dt/brake),a:mul(initial.v,-1/brake)};}
  const n=Math.sqrt(b.mu/(b.r*1.55)**3),ang=arg+n*(capture-brake)*.5;
  if(t<capture){
    const dt=capture-brake,u=(t-brake)/dt,s=u*u*(3-2*u),ds=6*u*(1-u)/dt,dds=(6-12*u)/(dt*dt);
    const angle=arg+n*dt*(u**3-.5*u**4),w=n*s,wd=n*ds;
    const startR=Math.hypot(stopped[0],stopped[1]),change=b.r*1.55-startR;
    const r=startR+change*s,rd=change*ds,d=[Math.cos(angle),Math.sin(angle),0],q=[-d[1],d[0],0];
    const p=mul(d,r),v=add(mul(d,rd),mul(q,r*w)),a=add(mul(d,change*dds-r*w*w),mul(q,2*rd*w+r*wd));
    p[2]=stopped[2]*(1-s);v[2]=-stopped[2]*ds;a[2]=-stopped[2]*dds;return {p,v,a};
  }
  if(orbitOnly){const p=parking(b,t-capture,ang);return {...p,a:field(b.mu,mul(p.p,-1))};}
  return transfer(b,T-capture,t-capture,false,ang);
}
// Blend an interrupted manoeuvre from its measured position and velocity; both offsets vanish at the endpoint.
export function localReference(b,kind,start,T,t,entry,orbitOnly=false,phase=0,initial=null,scale=1.55){
 const q=baseReference(b,kind,start,T,t,entry,orbitOnly,phase,scale);
 if(!initial)return q;
 const r0=baseReference(b,kind,start,T,0,entry,orbitOnly,phase,scale),dp=sub(initial.p,r0.p),dv=sub(initial.v,r0.v),u=Math.max(0,Math.min(1,t/T));
 const a=1-3*u*u+2*u**3,da=(-6*u+6*u*u)/T,dda=(-6+12*u)/(T*T);
 const h=T*(u-2*u*u+u**3),dh=1-4*u+3*u*u,ddh=(-4+6*u)/T;
 return {p:add(q.p,add(mul(dp,a),mul(dv,h))),v:add(q.v,add(mul(dp,da),mul(dv,dh))),a:add(q.a,add(mul(dp,dda),mul(dv,ddh)))};
}
export function integratedArc(sys,b,kind,t0,T,{entry=null,orbitOnly=false,phase=0,initial=null,scale=1.55}={}){
  const step=Math.min(12,T/60),points=[],ref=t=>localReference(b,kind,t0,T,t,entry,orbitOnly,phase,initial,scale);
  let state=ref(0),elapsed=0;points.push({t:0,p:state.p,v:state.v});
  const acc=(p,v,t)=>{const d=ref(t-t0),response=Math.max(9,Math.min(45,T/18));const correction=add(mul(sub(d.p,p),1/response**2),mul(sub(d.v,v),2/response));
    return add(tidalAcceleration(sys,ephemeris(sys,t),b,p),add(sub(d.a,field(b.mu,mul(d.p,-1))),correction));};
  while(elapsed<T-1e-8){const h=Math.min(T-elapsed,(kind==='arrive'&&elapsed<13)?0.6:step);state=midpoint(state,t0+elapsed,h,acc);elapsed+=h;points.push({t:elapsed,...state});}
  return {duration:T,points};
}
export function arcAt(arc,t){const q=arc.points;if(t<=0)return q[0];if(t>=arc.duration)return q.at(-1);let a=0,b=q.length-1;while(b-a>1){const j=(a+b)>>1;if(q[j].t<t)a=j;else b=j;}const f=(t-q[a].t)/(q[b].t-q[a].t);return {t,p:mix(q[a].p,q[b].p,f),v:mix(q[a].v,q[b].v,f)};}
export function rendezvous(from,target,v,speed){const d=sub(target,from),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),a=dot(v,v)-speed*speed,b=2*dot(d,v),c=dot(d,d);
  if(c<1e-24)return 0;if(Math.abs(a)<1e-16)return b<0?-c/b:null;const disc=b*b-4*a*c;if(disc<0)return null;
  const roots=[(-b-Math.sqrt(disc))/(2*a),(-b+Math.sqrt(disc))/(2*a)].filter(x=>x>=0);return roots.length?Math.min(...roots):null;}

