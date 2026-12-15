// Side projections and charts use pan/zoom, without suggesting a physical 3D camera.
export function attachFlatCamera(canvas, redraw) {
  let scale=1, x=0, y=0;
  const pointers=new Map();
  function fit(){scale=1;x=0;y=0;redraw();}
  canvas.style.touchAction='none';
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',e=>{pointers.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{const p=pointers.get(e.pointerId);if(!p)return;const other=[...pointers.entries()].find(([id])=>id!==e.pointerId)?.[1];if(other){const a=Math.hypot(p[0]-other[0],p[1]-other[1]),b=Math.hypot(e.clientX-other[0],e.clientY-other[1]);if(a>0)scale=Math.max(.4,Math.min(8,scale*b/a));}else{x+=e.clientX-p[0];y+=e.clientY-p[1];}pointers.set(e.pointerId,[e.clientX,e.clientY]);redraw();});
  for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>pointers.delete(e.pointerId));
  canvas.addEventListener('wheel',e=>{e.preventDefault();scale=Math.max(.4,Math.min(8,scale*Math.exp(-Math.max(-600,Math.min(600,e.deltaY))*.001)));redraw();},{passive:false});
  canvas.addEventListener('dblclick',fit);
  const api={views:['side'],hint:'Drag: pan · Wheel/pinch: zoom · Double-click: fit',fit,preset:fit,getState:()=>({scale,x,y}),apply(context,w,h){context.translate(w/2+x,h/2+y);context.scale(scale,scale);context.translate(-w/2,-h/2);}};
  canvas.simulatorCamera=api;return api;
}
