import {projectDirection} from './axes.mjs';
import {norm,unit} from './physics.mjs';
import {COLORS as C,PALETTE} from '../art.mjs';

// Each ramp keeps the map's settlement colour on the illuminated hemisphere.
// Use a fixed 4x4 screen pattern, so animated light never produces random noise.
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const tones=new Map([
 [C.agrarian, [0,17,19,22]],
 [C.industrial,[0,3,5,7]],
 [C.garrison, [0,6,44,15]],
 [C.vacant, [0,5,7,63]]
].map(([type,indices])=>[type,indices.map(i=>parseInt(PALETTE[i].slice(1),16))]));

// Coordinates are in plot pixels. Screen X cross screen Y points away from
// the viewer, so the visible surface has negative view depth.
export function globeView(center,radius,scale,yaw,pitch,toStar){
 return {center,radius,scale,yaw,pitch,light:projectDirection(unit(toStar),yaw,pitch)};
}

// Sample only the part inside the viewport, even when following a ship at
// high zoom. The background and tracks outside the limb stay untouched.
export function shadePixels(data,left,top,width,height,globe,color){
 const {center:[cx,cy],radius:r,light:[lx,ly,lz]}=globe;
 const ramp=tones.get(color);
 for(let y=top,i=0;y<top+height;y++){
  const ny=(y+.5-cy)/r,zz=1-ny*ny,row=(y&3)<<2;
  for(let x=left;x<left+width;x++,i+=4){
   const nx=(x+.5-cx)/r,z2=zz-nx*nx;
   if(z2<0)continue;
   const nz=Math.sqrt(z2),cosine=nx*lx+ny*ly-nz*lz;
   // Diffuse starlight, a little terminator falloff and weak reflected
   // light keep the night hemisphere legible on a black instrument panel.
   const diffuse=Math.sqrt(Math.max(0,(cosine+.045)/1.045));
   const fill=.29+.64*nz-.15*ny-.10*nx;
   const edge=(1-nz)*(1-nz);
   const intensity=Math.min(3,fill+1.90*diffuse+.86*edge*edge);
   const step=Math.floor(intensity),threshold=(bayer[row+(x&3)]+.5)/16;
   const rgb=ramp[step+(intensity-step>threshold?1:0)];
   data[i]=rgb>>16;data[i+1]=(rgb>>8)&255;data[i+2]=rgb&255;data[i+3]=255;
  }
 }
}

export function shadeGlobe(ctx,globe,color){
 const {center:[cx,cy],radius:r}=globe;
 const left=Math.max(0,Math.floor(cx-r)),top=Math.max(0,Math.floor(cy-r));
 const width=Math.min(800,Math.ceil(cx+r))-left,height=Math.min(600,Math.ceil(cy+r))-top;
 if(width<=0||height<=0)return;
 const frame=ctx.getImageData(left,top,width,height);
 shadePixels(frame.data,left,top,width,height,globe,color);
 ctx.putImageData(frame,left,top);
}

// Use the same projection for tracks, contact points and the ship marker.
// Clamp integration/interpolation undershoot in the view, never in the save.
export function globePoint(globe,relative,landed=false){
 const {center:[cx,cy],radius,scale,yaw,pitch}=globe;
 const distance=norm(relative);
 const [dx,dy,dz]=projectDirection(distance?relative.map(v=>v/distance):[1,0,0],yaw,pitch);
 const range=landed?radius:Math.max(radius,distance*scale);
 const pos=[cx+dx*range,cy+dy*range,dz*range];
 const foot=[cx+dx*radius,cy+dy*radius];
 const hidden=dz>0&&(landed||(dx*dx+dy*dy)*range*range<radius*radius);
 return {pos,foot,hidden,landed,normal:[dx,dy,dz]};
}

// Break tracks at the plane through the centre. Paint far runs first, then
// the opaque globe, then near runs. Splitting where depth changes sign also
// handles a nearly edge-on orbit with very few integration samples.
export function splitTrack(points){
 if(points.length<2)return [];
 const runs=[];
 let near=points[0][2]<=0,run=[points[0]];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],next=b[2]<=0;
  if(next!==near){
   const f=a[2]/(a[2]-b[2]);
   const cross=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,0];
   run.push(cross);runs.push({near,points:run});
   run=[cross];near=next;
  }
  run.push(b);
 }
 runs.push({near,points:run});
 return runs;
}
