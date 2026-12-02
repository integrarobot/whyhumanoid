// SI transforms and full-tensor principal axes. Quaternions are XYZW throughout.
export const add = (a,b) => a.map((v,i)=>v+b[i]);
export const sub = (a,b) => a.map((v,i)=>v-b[i]);
export const scale = (a,s) => a.map((v)=>v*s);
export const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
export const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const norm = (a) => Math.hypot(...a);
export function unit(a) {const n=norm(a);if(!Number.isFinite(n)||n<1e-12)throw new Error('Invalid zero axis');return scale(a,1/n);}
export const identity = () => ({position:[0,0,0],quaternion:[0,0,0,1]});
export const qmul = (a,b) => [a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
export const qinv = (q) => [-q[0],-q[1],-q[2],q[3]];
export function qrotate(q,v) {const t=scale(cross(q.slice(0,3),v),2);return add(v,add(scale(t,q[3]),cross(q.slice(0,3),t)));}
export function rpy(r=[0,0,0]) {const [x,y,z]=r.map((v)=>v/2),c=[Math.cos(x),Math.cos(y),Math.cos(z)],s=[Math.sin(x),Math.sin(y),Math.sin(z)];return [s[0]*c[1]*c[2]-c[0]*s[1]*s[2],c[0]*s[1]*c[2]+s[0]*c[1]*s[2],c[0]*c[1]*s[2]-s[0]*s[1]*c[2],c[0]*c[1]*c[2]+s[0]*s[1]*s[2]];}
export const origin = (o={}) => ({position:[...(o.xyz??o.position??[0,0,0])],quaternion:[...(o.quaternion??rpy(o.rpy))]});
export const compose = (a,b) => ({position:add(a.position,qrotate(a.quaternion,b.position)),quaternion:qmul(a.quaternion,b.quaternion)});
export function inverse(a) {const q=qinv(a.quaternion);return {position:scale(qrotate(q,a.position),-1),quaternion:q};}
export const point = (a,v) => add(a.position,qrotate(a.quaternion,v));
export function align(from,to) {const a=unit(from),b=unit(to),d=dot(a,b);if(d<-.999999){let axis=cross(a,[1,0,0]);if(norm(axis)<1e-6)axis=cross(a,[0,1,0]);return [...unit(axis),0];}const q=[...cross(a,b),1+d];return scale(q,1/norm(q));}
export function rotationMatrix(q) {return [qrotate(q,[1,0,0]),qrotate(q,[0,1,0]),qrotate(q,[0,0,1])].map((_,r,a)=>a.map((c)=>c[r]));}
export function matrixQuaternion(m) {
  let x,y,z,w;const tr=m[0][0]+m[1][1]+m[2][2];
  if(tr>0){const s=Math.sqrt(tr+1)*2;w=s/4;x=(m[2][1]-m[1][2])/s;y=(m[0][2]-m[2][0])/s;z=(m[1][0]-m[0][1])/s;}
  else if(m[0][0]>m[1][1]&&m[0][0]>m[2][2]){const s=Math.sqrt(1+m[0][0]-m[1][1]-m[2][2])*2;w=(m[2][1]-m[1][2])/s;x=s/4;y=(m[0][1]+m[1][0])/s;z=(m[0][2]+m[2][0])/s;}
  else if(m[1][1]>m[2][2]){const s=Math.sqrt(1+m[1][1]-m[0][0]-m[2][2])*2;w=(m[0][2]-m[2][0])/s;x=(m[0][1]+m[1][0])/s;y=s/4;z=(m[1][2]+m[2][1])/s;}
  else {const s=Math.sqrt(1+m[2][2]-m[0][0]-m[1][1])*2;w=(m[1][0]-m[0][1])/s;x=(m[0][2]+m[2][0])/s;y=(m[1][2]+m[2][1])/s;z=s/4;}
  const q=[x,y,z,w];return scale(q,1/norm(q));
}
export const tensor = (v) => [[v.ixx,v.ixy,v.ixz],[v.ixy,v.iyy,v.iyz],[v.ixz,v.iyz,v.izz]];
export function rotateTensor(i,q) {const r=rotationMatrix(q);return r.map((row,a)=>r.map((_,b)=>row.reduce((sum,rv,k)=>sum+rv*i[k].reduce((s,iv,l)=>s+iv*r[b][l],0),0)));}
export function principalAxes(input) {
  const a=input.map((r)=>[...r]),v=[[1,0,0],[0,1,0],[0,0,1]];
  if(!a.flat().every(Number.isFinite))throw new Error('Missing or non-finite inertia tensor');
  const tolerance=1e-13*Math.max(...a.flat().map(Math.abs),1e-12);
  for(let n=0;n<40;n++){
    let p=0,q=1;for(const [i,j]of [[0,2],[1,2]])if(Math.abs(a[i][j])>Math.abs(a[p][q])){p=i;q=j;}
    if(Math.abs(a[p][q])<tolerance)break;
    const theta=.5*Math.atan2(2*a[p][q],a[q][q]-a[p][p]),c=Math.cos(theta),s=Math.sin(theta),ap=a[p][p],aq=a[q][q],apq=a[p][q];
    a[p][p]=c*c*ap-2*s*c*apq+s*s*aq;a[q][q]=s*s*ap+2*s*c*apq+c*c*aq;a[p][q]=a[q][p]=0;
    for(let k=0;k<3;k++)if(k!==p&&k!==q){const kp=a[k][p],kq=a[k][q];a[k][p]=a[p][k]=c*kp-s*kq;a[k][q]=a[q][k]=s*kp+c*kq;}
    for(let k=0;k<3;k++){const vp=v[k][p],vq=v[k][q];v[k][p]=c*vp-s*vq;v[k][q]=s*vp+c*vq;}
  }
  const moments=[a[0][0],a[1][1],a[2][2]];
  if(moments.some((x)=>x<=0))throw new Error('Inertia must be positive definite');
  if(Math.max(...moments)>moments.reduce((s,x)=>s+x,0)/2+1e-9)throw new Error('Inertia violates the physical triangle inequality');
  return {moments,quaternion:matrixQuaternion(v)};
}

// Merge fixed URDF clusters before building maximal-coordinate Bullet bodies.
// This preserves physical mass/tensor/collisions and allows inertial-less transform
// frames; no tiny substitute masses or generic robot dimensions are introduced.
export function compilePhysicalModel(model) {
  if(model.units?.length!=='m'||model.units?.mass!=='kg')throw new Error('Physical model must use metres and kilograms');
  const links=new Map(model.links.map((l)=>[l.name,l])),parent=new Map(),children=new Map(),zero=new Map();
  if(links.size!==model.links.length||!links.has(model.rootLink))throw new Error('Invalid physical link identity');
  for(const j of model.joints){if(!links.has(j.parent)||!links.has(j.child)||parent.has(j.child))throw new Error(`Invalid joint ${j.name}`);parent.set(j.child,j);if(!children.has(j.parent))children.set(j.parent,[]);children.get(j.parent).push(j);}
  function walk(name,t,seen=new Set()){if(seen.has(name))throw new Error('Cyclic robot tree');zero.set(name,t);seen.add(name);for(const j of children.get(name)??[])walk(j.child,compose(t,origin(j.origin)),new Set(seen));}
  walk(model.rootLink,identity());if(zero.size!==links.size)throw new Error('Disconnected physical robot tree');
  const rootFor=(name)=>{const j=parent.get(name);return j?.type==='fixed'?rootFor(j.parent):name;};
  const clusters=new Map();for(const link of links.values()){const id=rootFor(link.name);if(!clusters.has(id))clusters.set(id,{name:id,members:[],collisions:[]});const g=clusters.get(id),pose=compose(inverse(zero.get(id)),zero.get(link.name));g.members.push({link,pose});for(const c of link.collisions??[])g.collisions.push({...c,origin:compose(pose,origin(c.origin))});}
  const linkFrames=new Map();
  for(const g of clusters.values()){
    let mass=0,weighted=[0,0,0];const parts=[];
    for(const {link,pose}of g.members){
      const i=link.inertial;
      if(i===null||i===undefined){if((link.collisions??[]).length)throw new Error(`Missing inertia for colliding link ${link.name}`);continue;}
      if(!Number.isFinite(i.mass)||i.mass<0)throw new Error(`Invalid mass for ${link.name}`);
      if(i.mass===0)continue;
      const t=compose(pose,origin(i.origin)),physicalTensor=tensor(i.inertia??{});principalAxes(physicalTensor);
      parts.push({mass:i.mass,pose:t,inertia:rotateTensor(physicalTensor,t.quaternion)});mass+=i.mass;weighted=add(weighted,scale(t.position,i.mass));
    }
    if(mass<=0)throw new Error(`No documented dynamic mass in fixed cluster ${g.name}`);
    const com=scale(weighted,1/mass),combined=[[0,0,0],[0,0,0],[0,0,0]];
    for(const p of parts){const d=sub(p.pose.position,com);for(let r=0;r<3;r++)for(let c=0;c<3;c++)combined[r][c]+=p.inertia[r][c]+p.mass*((r===c?dot(d,d):0)-d[r]*d[c]);}
    const axes=principalAxes(combined);Object.assign(g,{mass,inertia:combined,principal:axes.moments,comFrame:{position:com,quaternion:axes.quaternion},zeroPose:zero.get(g.name)});
    for(const {link,pose}of g.members)linkFrames.set(link.name,{group:g.name,pose});
  }
  const joints=model.joints.filter((j)=>j.type!=='fixed').map((j)=>{
    if(!['revolute','continuous','prismatic'].includes(j.type))throw new Error(`Unsupported joint type ${j.type}: ${j.name}`);
    if(j.mimic)throw new Error(`Mimic joint requires an explicit transmission: ${j.name}`);
    return {...j,axis:unit(j.axis),parentGroup:rootFor(j.parent),childGroup:rootFor(j.child),worldZeroJoint:compose(zero.get(j.child),origin(j.childOrigin))};
  });
  return {clusters:[...clusters.values()],joints,linkFrames,rootLink:model.rootLink,source:model.source,id:model.id};
}
