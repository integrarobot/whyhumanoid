import {root,attach,fail} from '../browser-labs.js';
import {presets,calculate} from './torque.js';

async function start(){
  const pin=await window.PinocchioModule({locateFile:()=>'/simulators/assets/vendor/pinocchio/pinocchio.wasm'});
  const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d');
  function draw({a,b},r){
    canvas.width=2*canvas.clientWidth;canvas.height=2*canvas.clientHeight;
    const s=Math.min(canvas.width/1.45,canvas.height/1.56);
    ctx.setTransform(s,0,0,-s,canvas.width/2-.20*s,canvas.height/2+.24*s);
    const line=(x,y,X,Y,w,color)=>{
      ctx.lineWidth=w;ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke();
    };
    const circle=(x,y,size,color)=>{ctx.beginPath();ctx.arc(x,y,size,0,2*Math.PI);ctx.fillStyle=color;ctx.fill()};
    for(let i=-12;i<=12;i++){
      line(i/10,-1,i/10,1.3,.002,'#27313a');line(-1,i/10,1.5,i/10,.002,'#27313a');
    }
    const x=.4*Math.cos(a),y=.4*Math.sin(a),X=x+.3*Math.cos(a+b),Y=y+.3*Math.sin(a+b);
    ctx.setLineDash([.017,.012]);line(0,0,.7,0,.003,'#d0d5da');line(X,Y,X,0,.003,'#e5ad55');ctx.setLineDash([]);
    line(0,-.20,0,0,.071,'#83919d');line(-.12,-.20,.12,-.20,.034,'#c9ced9');
    ctx.lineCap='round';
    for(const [x0,y0,x1,y1] of [[0,0,x,y],[x,y,X,Y]]){
      line(x0,y0,x1,y1,.072,'#596573');line(x0,y0,x1,y1,.049,'#dae1e7');line(x0,y0,x1,y1,.012,'#8e9da8');
    }
    for(const [u,v] of [[0,0],[x,y],[X,Y]]){
      circle(u,v,.054,'#222831');circle(u,v,.043,'#ffa827');circle(u,v,.023,'#535859');
    }
    const m=.04+.025*r.params.mass;
    if(r.params.mass){ctx.fillStyle='#ffae37';ctx.fillRect(X-m/2,Y-m/2,m,m);}
    ctx.scale(1,-1);ctx.font='bold 0.06px sans-serif';ctx.fillStyle='#ffd099';ctx.textAlign='center';
    ctx.fillText(r.params.mass+' kg',X,-Y-.085);
  }
  const numbers=f=>f.tau.map(t=>Math.abs(t).toFixed(2)).join(' / ')+' N·m';
  attach({presets,calculate:p=>calculate(pin,p),draw,stride:1,fps:30,units:i=>(i+1)+'/91',
    present:f=>({phase:'S / E',metric:numbers(f)}),summary:r=>'Shoulder / elbow · '+numbers(r.frames.at(-1)),
    camera:{views:['side'],hint:'S = shoulder · E = elbow · static gravity load',fit(){},preset(){}}});
}
start().catch(fail);
