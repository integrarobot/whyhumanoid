import {root,attach,fail} from '../browser-labs.js';
import {defaults,simulate,init} from './physics.js';
import {makeView} from './view.js';

// Keep the same Rapier calculation available on devices without WebGL2.
function side(canvas) {
  const ctx=canvas.getContext('2d');
  return {draw(f){
    canvas.width=2*canvas.clientWidth;canvas.height=2*canvas.clientHeight;
    const scale=Math.min(canvas.width/.44,canvas.height/.48);
    ctx.setTransform(scale,0,0,-scale,canvas.width/2,canvas.height*.87);
    ctx.fillStyle='#455260';ctx.fillRect(-1,-.05,2,.05);
    ctx.fillStyle='#697481';ctx.fillRect(-.15,.18,.3,.001);
    for(const j of [f.left,f.right]){
      ctx.fillStyle='#c9d2d7';ctx.fillRect(j.x-.009,j.y-.035,.018,.137);
    }
    ctx.fillStyle='#667788';ctx.fillRect(-.119,f.left.y+.1,.238,.055);
    ctx.translate(f.p.x,f.p.y);ctx.rotate(2*Math.atan2(f.q.z,f.q.w));
    ctx.fillStyle='#ffa724';ctx.fillRect(-.04,-.04,.08,.08);
    ctx.fillStyle='#994921';ctx.fillRect(-.04,.017,.08,.006);
  }};
}
async function start(){
  const version=await init();
  if(version!=='0.21.0')throw Error('Unexpected Rapier version');
  let canvas=root.querySelector('canvas'),view;
  try {view=makeView(canvas);}
  catch(error){console.warn("Using the side view.",error);const fresh=canvas.cloneNode();canvas.replaceWith(fresh);canvas=fresh;view=side(canvas);}
  const mm=n=>Math.max(0,n).toFixed(1)+' mm';
  attach({
    presets:[defaults,{...defaults,friction:.08},{...defaults,mass:2},{...defaults,offset:75}],
    calculate:simulate, fps:240, stride:1, units:i=>(i/240).toFixed(3)+' s',
    present:(f,r,i)=>({phase:i===720?(r.held?'Held':'Not held'):f.t<.2?'Ready':f.t<1?'Close':f.t<2.3?'Lift':'Hold',
      metric:mm(f.lift)+' · '+(f.contacts.filter(n=>n>.01).length)+'/2 contacts'}),
    summary:r=>(r.held?'Held':'Not held')+' · final lift '+mm(r.end)+' · peak '+mm(r.peak),
    draw:f=>view.draw(f),camera:view.camera??{views:['side'],hint:'Side projection · WebGL 2 unavailable',fit(){},preset(){}}
  });
}
start().catch(fail);
