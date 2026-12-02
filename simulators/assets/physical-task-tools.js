import {solveSPD} from './physical-stable-pd.js';
const id=(e,m,type,name)=>e.mj_name2id(m,e.mjtObj[type].value,name);
const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]];
export const safeName=n=>{if(!/^[a-zA-Z0-9_-]+$/.test(n))throw Error('Unsupported source task frame name.');return n;};
export const bodyId=(e,m,n)=>{const b=id(e,m,'mjOBJ_BODY',n);if(b<0)throw Error(`Missing physical task body ${n}`);return b;};

// Both the contact vector and each entry are owning embind copies. Release both;
// repeatedly reading data.contact inside a loop copies the entire native vector.
export function readNativeContacts(model,data){
  const vector=data.contact,result=[];
  try{for(let i=0;i<data.ncon;i++){const c=vector.get(i);try{result.push({a:model.geom_bodyid[c.geom1],b:model.geom_bodyid[c.geom2],position:Array.from(c.pos)});}finally{c.delete();}}}finally{vector.delete();}
  return result;
}

export function taskXML(xml,{hand,task,exclusions=[],solref=[.015,1],palm=[0,0,0],handle=[0,0,.55],stiffness=80,damping=6,restLength=.5}={}){
  hand=safeName(hand);
  if(exclusions.length)xml=xml.replace('</mujoco>',`<contact>${exclusions.map(([a,b])=>`<exclude body1="${safeName(a)}" body2="${safeName(b)}"/>`).join('')}</contact></mujoco>`);
  if(task==='pickup')return xml.replace('</equality>',`<weld name="task_contact_grasp" body1="${hand}" body2="task_object" active="false" solref="${solref.join(' ')}"/></equality>`);
  const addSite=(body,site,pos)=>{const re=new RegExp(`(<body name="${body}"[^>]*>)`);if(!re.test(xml))throw Error(`Missing physical task attachment ${body}`);xml=xml.replace(re,`$1<site name="${site}" pos="${pos.join(' ')}" size=".008" rgba=".9 .7 .4 1"/>`);};
  addSite(hand,'task_palm',palm);addSite('task_object','task_handle',handle);
  if(![stiffness,damping,restLength].every(Number.isFinite)||stiffness<0||damping<0||restLength<0)throw Error('Invalid task handle parameters.');
  return xml.replace('</mujoco>',`<tendon><spatial name="task_handle_tendon" stiffness="${stiffness}" damping="${damping}" springlength="${restLength}" width=".006"><site site="task_palm"/><site site="task_handle"/></spatial></tendon></mujoco>`);
}

/** Coupling is enabled only after a real engine collision with the source hand.
 * It constrains the measured relative transform, never changes either body's pose.
 */
export function createContactGrip({engine:e,model:m,data:d,hand,object='task_object',window=[0,Infinity],maxForceN=80,acceptDescendants=false}={}){
  const h=bodyId(e,m,hand),o=bodyId(e,m,object),eq=id(e,m,'mjOBJ_EQUALITY','task_contact_grasp'),oj=id(e,m,'mjOBJ_JOINT','object_free');if(eq<0||oj<0)throw Error('The task grip constraint is missing.');
  const contactHandBodies=new Set([h]);if(acceptDescendants)for(let b=1;b<m.nbody;b++){let parent=b;while(parent>0){if(parent===h){contactHandBodies.add(b);break;}parent=m.body_parentid[parent];}}
  const stride=m.eq_data.length/m.neq,v=m.jnt_dofadr[oj],wrench=new e.DoubleBuffer(m.nv);let engaged=false,ever=false,at=null,maximum=0,maximumTorque=0,force=0,torque=0,point=null;
  return{
    before(){if(engaged||ever||d.time<window[0]||d.time>window[1])return;for(const {a,b,position:contactPoint} of readNativeContacts(m,d)){if(!((contactHandBodies.has(a)&&b===o)||(contactHandBodies.has(b)&&a===o)))continue;
        const hp=d.xpos.subarray(h*3,h*3+3),op=d.xpos.subarray(o*3,o*3+3),R=d.xmat.subarray(h*9,h*9+9),delta=op.map((x,j)=>x-hp[j]);
        for(let k=0;k<3;k++)m.eq_data[eq*stride+3+k]=R[k]*delta[0]+R[3+k]*delta[1]+R[6+k]*delta[2];
        const qh=Array.from(d.xquat.subarray(h*4,h*4+4)),qo=Array.from(d.xquat.subarray(o*4,o*4+4));m.eq_data.set(mul([qh[0],-qh[1],-qh[2],-qh[3]],qo),eq*stride+6);d.eq_active[eq]=1;engaged=true;ever=true;at=d.time;point=contactPoint;break;
      }},
    after(){force=0;torque=0;if(engaged){const lambda=new Float64Array(d.nefc);for(let i=0;i<d.nefc;i++)if(d.efc_type[i]===e.mjtConstraint.mjCNSTR_EQUALITY.value&&d.efc_id[i]===eq)lambda[i]=d.efc_force[i];e.mj_mulJacTVec(m,d,wrench,lambda);const generalized=wrench.GetView();force=Math.hypot(...generalized.subarray(v,v+3));torque=Math.hypot(...generalized.subarray(v+3,v+6));maximum=Math.max(maximum,force);maximumTorque=Math.max(maximumTorque,torque);if(force>maxForceN){d.eq_active[eq]=0;engaged=false;}}},
    get state(){return{engaged,contactAtS:at,contactPoint:point,forceN:force,torqueNm:torque,maximumForceN:maximum,maximumTorqueNm:maximumTorque};},
    release(){d.eq_active[eq]=0;engaged=false;ever=true;force=0;torque=0;},
    dispose(){wrench.delete();},
  };
}

export function createFootSupport({engine:e,model:m,data:d,feet}){
  const n=m.nv,jp=new e.DoubleBuffer(3*n),jr=new e.DoubleBuffer(3*n),points=feet.flatMap(foot=>foot.points.map(point=>({body:bodyId(e,m,foot.body),point}))),J=new Float64Array(points.length*3*n),gram=new Float64Array(36),rhs=new Float64Array(6),L=new Float64Array(36),dual=new Float64Array(6),forces=new Float64Array(points.length*3),result=new Float64Array(n);
  return{update(){for(const [i,p]of points.entries()){const R=d.xmat.subarray(p.body*9,p.body*9+9),t=d.xpos.subarray(p.body*3,p.body*3+3),world=p.point.map((_,k)=>t[k]+R[3*k]*p.point[0]+R[3*k+1]*p.point[1]+R[3*k+2]*p.point[2]);e.mj_jac(m,d,jp,jr,world,p.body);J.set(jp.GetView(),3*i*n);}
      gram.fill(0);for(let a=0;a<6;a++)for(let b=0;b<6;b++)for(let row=0;row<forces.length;row++)gram[a*6+b]+=J[row*n+a]*J[row*n+b];rhs.set(d.qfrc_bias.subarray(0,6));solveSPD(gram,rhs,6,L,dual);
      for(let row=0;row<forces.length;row++){forces[row]=0;for(let k=0;k<6;k++)forces[row]+=J[row*n+k]*dual[k];}
      result.set(d.qfrc_bias);for(let k=0;k<n;k++)for(let row=0;row<forces.length;row++)result[k]-=J[row*n+k]*forces[row];return result;
    },dispose(){jp.delete();jr.delete();}};
}
