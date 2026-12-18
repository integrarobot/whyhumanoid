// SI units. Dynamic jaws are driven horizontally with bounded force and guided vertically
// by independent PD servos. The cube has all six degrees of freedom, with no grasp joint.
import R from '../vendor/rapier/rapier.mjs';
export const dt = 1 / 240;
export const defaults = { mass: .5, friction: .65, force: 10, offset: 0 };
export const init = async () => { await R.init(); return R.version(); };
export function simulate(options = {}) {
  const params = { ...defaults, ...options };
  const { mass, friction, force, offset } = params;
  if (![mass,friction,force,offset].every(Number.isFinite) || mass < .1 || mass > 2 || friction < 0 || friction > 1 || force < 1 || force > 30 || offset < 0 || offset > 80) throw RangeError('Outside lab limits');
  const world = new R.World({ x:0, y:-9.81, z:0 });
  try {
    world.timestep = dt;
    world.numSolverIterations = 12;
    world.lengthUnit = .1;
    const box = (x,y,z) => R.ColliderDesc.cuboid(x,y,z).setRestitution(0);
    world.createCollider(box(2,.03,2).setTranslation(0,-.03,0).setFriction(.6));
    const cube = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,.04,0).setCanSleep(false));
    const block = world.createCollider(box(.04,.04,.04).setMass(mass).setFriction(friction),cube);
    const base = .045 + offset / 1000;
    const jaws = [-1,1].map(side => {
      const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(.092*side,base,0)
        .lockRotations().enabledTranslations(true,true,false).setGravityScale(0).setCanSleep(false));
      const pad = world.createCollider(box(.009,.035,.04).setMass(.3).setFriction(friction),b);
      return { b,pad,side };
    });
    const frames = [];
    const sample = t => {
      const p=cube.translation(), q=cube.rotation();
      const contacts = jaws.map(({pad})=>{
        let impulse=0;
        world.contactPair(block,pad,m=>{
          for(let i=0;i<m.numContacts();i++) impulse+=m.contactImpulse(i);
        });
        return impulse/dt;
      });
      frames.push({ t, p:{...p}, q:{...q}, left:{...jaws[0].b.translation()}, right:{...jaws[1].b.translation()},
        contacts, lift: (p.y-.04)*1000 });
    };
    sample(0);
    for(let i=1;i<=720;i++) {
      const t=i*dt, u=Math.min(1,Math.max(0,(t-1)/1.3));
      const target = base + .18*u*u*(3-2*u);
      for(const {b,side} of jaws) {
        const pos=b.translation(), vel=b.linvel();
        b.resetForces(true);
        // Limit approach speed before contact. At rest the closing force reaches the setting.
        const inward = Math.min(force, Math.max(-force, force+side*vel.x*Math.min(90,force/.12)));
        const fx = t < .2 ? 0 : -side * (side*pos.x <= .009 ? 0 : Math.min(inward,force*Math.min(1,(t-.2)/.4)));
        const fy = 9500*(target-pos.y)-84*vel.y;
        b.addForce({ x:fx, y:fy, z:0 },true);
      }
      world.step();
      sample(t);
    }
    const last=frames.at(-1), peak=Math.max(0,...frames.map(f=>f.lift));
    const held=frames.slice(-121).every(f=>f.lift>=160 && f.contacts.every(x=>x>.01));
    return {engine:'Rapier 3D '+R.version(), dt, params, frames, peak, end:last.lift, held};
  } finally { world.free(); }
}
