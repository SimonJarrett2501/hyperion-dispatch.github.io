// ICRS/J2000 direction of Sgr A* (SIMBAD radio position). Use its equatorial projection.
const ra=(17+45/60+40.03599/3600)*Math.PI/12;
export const AXES=Object.freeze({X:[Math.cos(ra),Math.sin(ra),0],Y:[-Math.sin(ra),Math.cos(ra),0],Z:[0,0,1]});
export const axisCoordinates=p=>Object.values(AXES).map(a=>p.reduce((n,x,i)=>n+x*a[i],0));
export function projectDirection(p,yaw,pitch){
 const c=Math.cos(yaw),s=Math.sin(yaw),y=p[0]*s+p[1]*c;
 return [p[0]*c-p[1]*s,y*Math.sin(pitch)-p[2]*Math.cos(pitch),y*Math.cos(pitch)+p[2]*Math.sin(pitch)];
}
