/* URDF semantics: parent * origin(xyz,RzRyRx) * motion(axis,q). Metres/radians. */
import {MODEL} from './g1-model.mjs?v=2.0.0';
export {MODEL};
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const mul=(a,s)=>a.map(v=>v*s);
export const norm=a=>Math.hypot(...a);
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const I=[1,0,0,0,1,0,0,0,1];
export const mv=(R,v)=>[dot(R.slice(0,3),v),dot(R.slice(3,6),v),dot(R.slice(6,9),v)];
export const mm=(a,b)=>Array.from({length:9},(_,i)=>{const r=Math.floor(i/3),c=i%3;return a[r*3]*b[c]+a[r*3+1]*b[3+c]+a[r*3+2]*b[6+c];});
export const transpose=a=>[a[0],a[3],a[6],a[1],a[4],a[7],a[2],a[5],a[8]];
export function axisRotation(v,q){const n=norm(v),[x,y,z]=mul(v,1/n),c=Math.cos(q),s=Math.sin(q),u=1-c;return [c+x*x*u,x*y*u-z*s,x*z*u+y*s,y*x*u+z*s,c+y*y*u,y*z*u-x*s,z*x*u-y*s,z*y*u+x*s,c+z*z*u];}
export function rpy([r,p,y]){return mm(mm(axisRotation([0,0,1],y),axisRotation([0,1,0],p)),axisRotation([1,0,0],r));}
export function quaternion(R){let x,y,z,w;const tr=R[0]+R[4]+R[8];if(tr>0){const s=Math.sqrt(tr+1)*2;w=s/4;x=(R[7]-R[5])/s;y=(R[2]-R[6])/s;z=(R[3]-R[1])/s;}else if(R[0]>R[4]&&R[0]>R[8]){const s=Math.sqrt(1+R[0]-R[4]-R[8])*2;w=(R[7]-R[5])/s;x=s/4;y=(R[1]+R[3])/s;z=(R[2]+R[6])/s;}else if(R[4]>R[8]){const s=Math.sqrt(1+R[4]-R[0]-R[8])*2;w=(R[2]-R[6])/s;x=(R[1]+R[3])/s;y=s/4;z=(R[5]+R[7])/s;}else{const s=Math.sqrt(1+R[8]-R[0]-R[4])*2;w=(R[3]-R[1])/s;x=(R[2]+R[6])/s;y=(R[5]+R[7])/s;z=s/4;}return [x,y,z,w];}
export function rotationError(current,target){let q=quaternion(mm(target,transpose(current)));if(q[3]<0)q=mul(q,-1);const n=norm(q.slice(0,3));return n<1e-10?mul(q.slice(0,3),2):mul(q.slice(0,3),2*Math.atan2(n,q[3])/n);}
const joints=MODEL.joints.map(j=>({...j,R:rpy(j.rpy)}));
export const MOVABLE=joints.filter(j=>j.type!=='fixed');
export const JOINTS=Object.fromEntries(joints.map(j=>[j.name,j]));
export const ARM_NAMES=Object.fromEntries(['R','L'].map(s=>[s,joints.filter(j=>j.name.startsWith(s==='R'?'right_':'left_')&&/shoulder|elbow|wrist/.test(j.name)).map(j=>j.name)]));
export const DOWN=[0,-1,0,0,0,1,-1,0,0];
const base=robotY=>({p:[0,robotY,MODEL.rootHeight],R:rpy([0,0,Math.PI/2])});
function step(parent,j,q=0){const R=mm(parent.R,j.R),p=add(parent.p,mv(parent.R,j.xyz));return {p:j.type==='prismatic'?add(p,mul(mv(R,j.axis),q)):p,R:j.type==='revolute'?mm(R,axisRotation(j.axis,q)):R};}
export function forward(values={},robotY=0){const links={pelvis:base(robotY)};for(const j of joints)links[j.child]=step(links[j.parent],j,values[j.name]??0);return links;}
export function tcp(links,side){const f=links[(side==='R'?'right':'left')+MODEL.tcp.linkSuffix];return {p:add(f.p,mv(f.R,MODEL.tcp.xyz)),R:f.R};}
function armFK(side,q,robotY){const names=ARM_NAMES[side],start=step(step(step(base(robotY),JOINTS.waist_yaw_joint),JOINTS.waist_roll_joint),JOINTS.waist_pitch_joint);let f=start;const axes=[],origins=[];for(let i=0;i<names.length;i++){const j=JOINTS[names[i]],R=mm(f.R,j.R);origins.push(add(f.p,mv(f.R,j.xyz)));axes.push(mv(R,j.axis));f=step(f,j,q[i]);}const ext=JOINTS[(side==='R'?'right':'left')+'_base_joint'];f=step(f,ext);return {p:add(f.p,mv(f.R,MODEL.tcp.xyz)),R:f.R,axes,origins};}
function linearSolve(A,b){const n=b.length,m=A.map((row,i)=>[...row,b[i]]);for(let c=0;c<n;c++){let k=c;for(let r=c+1;r<n;r++)if(Math.abs(m[r][c])>Math.abs(m[k][c]))k=r;[m[c],m[k]]=[m[k],m[c]];if(Math.abs(m[c][c])<1e-15)return Array(n).fill(0);const d=m[c][c];for(let j=c;j<=n;j++)m[c][j]/=d;for(let r=0;r<n;r++)if(r!==c){const s=m[r][c];for(let j=c;j<=n;j++)m[r][j]-=s*m[c][j];}}return m.map(row=>row[n]);}
export function directionError(R){const d=mv(R,[1,0,0]),goal=[0,0,-1],a=cross(d,goal),n=norm(a);return n<1e-10?(dot(d,goal)>0?[0,0,0]:[Math.PI,0,0]):mul(a,Math.atan2(n,dot(d,goal))/n);}
export function solveArm(side,target,robotY=0,seed=null,iterations=65){
 const names=ARM_NAMES[side],bounds=names.map(n=>JOINTS[n].limit);let q=(seed??[-.55,side==='R'?-.15:.15,0,1.0,0,.9,side==='R'?-.2:.2]).map((v,i)=>clamp(v,bounds[i].lower,bounds[i].upper));
 const weight=.15;let best=null;
 for(let k=0;k<iterations;k++){
  const f=armFK(side,q,robotY),ep=sub(target,f.p),er=directionError(f.R),cost=norm(ep)**2+(weight*norm(er))**2;
  if(!best||cost<best.cost)best={q:[...q],f,cost};
  if(norm(ep)<.00015&&norm(er)<.0015)break;
  const cols=f.axes.map((a,i)=>[...cross(a,sub(f.p,f.origins[i])),...mul(sub(a,mul(mv(f.R,[1,0,0]),dot(a,mv(f.R,[1,0,0])))),weight)]),e=[...ep,...mul(er,weight)];
  // Damped least squares, then project every iterate onto the OEM joint box.
  const A=Array.from({length:6},(_,r)=>Array.from({length:6},(_,c)=>cols.reduce((s,j)=>s+j[r]*j[c],0)+(r===c?.00012:0)));
  const v=linearSolve(A,e),dq=cols.map(j=>dot(j,v)),scale=Math.max(1,...dq.map(x=>Math.abs(x)/.18));
  q=q.map((x,i)=>clamp(x+dq[i]/scale,bounds[i].lower,bounds[i].upper));
 }
 const f=best.f;return {q:best.q,tcp:f.p,rotation:f.R,target,error:norm(sub(target,f.p)),orientationError:norm(directionError(f.R))};
}
export function armState(side,q,target,robotY){const f=armFK(side,q,robotY);return {q,tcp:f.p,wrist:f.p,rotation:f.R,target,error:norm(sub(target,f.p)),orientationError:norm(directionError(f.R))};}
