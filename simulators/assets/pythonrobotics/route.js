export const presets=[{radius:1,gap:3,door:8},{radius:1,gap:3,door:12},{radius:2,gap:3,door:8}];
export function solve(params,planner){
  const {radius,gap,door}=params;
  if(![.5,1,1.5,2].includes(radius)||!Number.isInteger(gap)||gap<0||gap>7||!Number.isInteger(door)||door<4||door>12)throw RangeError('Outside grid');
  const walls=[];
  const low=door-Math.floor(gap/2);
  for(let x=0;x<=24;x++)for(let y=0;y<=16;y++){
    if(x===0||x===24||y===0||y===16||(x===12&&(y<low||y>=low+gap)))walls.push([x,y]);
  }
  const route=JSON.parse(planner(JSON.stringify([walls,radius])));
  const metres=route.reduce((d,[x,y],i)=>i?d+Math.hypot(x-route[i-1][0],y-route[i-1][1]):0,0);
  return {engine:'PythonRobotics A* · MicroPython',params,walls,metres,route,frames:route.length?route:[[3,8]]};
}
