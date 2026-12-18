// Two revolute joints about +Y. Positive display angles raise the links, so q is negative.
// Pinocchio returns signed torques. Static equilibrium only, no acceleration or friction.
export const presets=[{mass:.5,shoulder:0,elbow:0},{mass:2,shoulder:0,elbow:0},{mass:2,shoulder:45,elbow:75},{mass:2,shoulder:90,elbow:0}];
export function calculate(pin,params){
  const {mass,shoulder,elbow}=params;
  if(![mass,shoulder,elbow].every(Number.isFinite)||mass<0||mass>3||shoulder<0||shoulder>90||elbow<0||elbow>120)throw RangeError('Outside model');
  const owned=[];
  function keep(v){owned.push(v);return v;}
  try{
    const model=keep(new pin.Model());
    const pose=(x=0)=>keep(pin.SE3.fromXyzRpy(x,0,0,0,0,0));
    const joint=(parent,x,name)=>pin.addJoint(model,parent,keep(pin.JointModelRY()),pose(x),name);
    const add=(id,m,x,length)=>{
      const I=m*length*length/12;
      const body=keep(pin.Inertia.fromMassComInertia(m,new Float64Array([x,0,0]),new Float64Array([0,0,0,0,I,0,0,0,I])));
      pin.appendBodyToJoint(model,id,body,pose());
    };
    const j1=joint(0,0,'shoulder'),j2=joint(j1,.4,'elbow');
    add(j1,1,.2,.4);add(j2,.8,.15,.3);
    if(mass>0)add(j2,mass,.3,0);
    const data=keep(new pin.Data(model));
    const frames=Array.from({length:91},(_,i)=>{
      const start=shoulder>45?0:90;
      const a=(start+(shoulder-start)*i/90)*Math.PI/180,b=elbow*i/90*Math.PI/180;
      const tau=pin.computeGeneralizedGravity(model,data,new Float64Array([-a,-b]));
      return {a,b,tau:[tau[0],tau[1]]};
    });
    return {engine:'Pinocchio · pinocchio-js 1.4.0',params,frames,units:'a and b in radians, tau about +Y in N m, mass in kg'};
  }finally{for(const obj of owned.reverse())obj.delete();}
}
