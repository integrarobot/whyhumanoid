import {root,attach,fail} from '../browser-labs.js';
import {presets,solve} from './route.js';
import {loadMicroPython} from '../vendor/micropython/micropython.mjs';
async function start(){
  const mp=await loadMicroPython({heapSize:2*1024*1024,stdout:()=>{}});
  const response=await fetch(new URL('./astar.py',import.meta.url));
  if(!response.ok)throw Error('Missing planner');
  mp.runPython(await response.text());
  const planner=mp.globals.get('solve_lab');
  const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d');
  function draw([x,y],r,i){
    canvas.width=2*canvas.clientWidth;canvas.height=2*canvas.clientHeight;
    const s=Math.min(canvas.width/26,canvas.height/22);
    ctx.setTransform(s,0,0,-s,canvas.width/2-12*s,canvas.height/2+8*s);
    const circle=(a,b,rad,color)=>{ctx.beginPath();ctx.arc(a,b,rad,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();};
    ctx.lineWidth=.035;ctx.strokeStyle='#36414a';
    for(let a=0;a<24;a++)for(let b=0;b<16;b++)ctx.strokeRect(a,b,1,1);
    for(const [a,b] of r.walls){
      circle(a,b,r.params.radius,'#96b9d118');
      ctx.fillStyle=a===12?'#dde2e4':'#778895';
      ctx.fillRect(a-.28,b-.28,.56,.56);
    }
    ctx.lineWidth=.21;ctx.lineJoin='round';ctx.strokeStyle='#fea728';ctx.beginPath();
    r.route.slice(0,i+1).forEach(([a,b])=>ctx.lineTo(a,b));ctx.stroke();
    circle(x,y,r.params.radius,'#ffb54166');circle(x,y,.37,'#ffad31');
    for(const [a,letter] of [[3,'A'],[21,'B']]){
      circle(a,8,.27,letter==='A'?'#ffad31':'#7be2bd');ctx.save();ctx.translate(a,9.3);ctx.scale(1,-1);
      ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='bold 1.15px sans-serif';ctx.fillText(letter,0,0);ctx.restore();
    }
  }
  attach({presets,calculate:p=>solve(p,planner),draw,units:i=>'Node '+(i+1),stride:1,fps:7,
    present:(_,r,i)=>({phase:!r.route.length?'No route':i===r.route.length-1?'Arrived':'A* path',metric:'Radius '+r.params.radius+' m'}),
    summary:r=>r.route.length?r.metres.toFixed(2)+' m · '+r.route.length+' nodes':'No route · widen the opening or reduce the radius.',
    camera:{views:['top'],hint:'1 m grid · shaded zones show obstacle clearance',fit(){},preset(){}}});
}
start().catch(fail);
