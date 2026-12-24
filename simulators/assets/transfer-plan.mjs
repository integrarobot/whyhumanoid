// Distances in metres, time in illustrative playback seconds. Conservative swept rectangle.
export const example = {length:9,width:5,lane:2,from:1,to:7,obstacleX:4,obstacleZ:3.7,seconds:12};
export function plan(records = []) {
  const active = records.filter(r=>r.data.title==='Transfer v1' && r.status!=='replaced');
  if(active.length>1) throw Error('Keep only one current Transfer v1 assumption.');
  const d=active[0]?.data;
  const p=d ? JSON.parse(d.notes) : example;
  if(d && !d.source?.trim()) throw Error('Add a source and permission reference.');
  if(!p || Object.keys(p).length!==Object.keys(example).length ||
    Object.keys(example).some(k=>!Number.isFinite(p[k]) || p[k]<0 || p[k]>60) ||
    p.length<4 || p.width<3 || p.seconds<3 || p.from<0.6 || p.to-p.from<1 ||
    p.to+1.4>p.length || p.lane<0.6 || p.lane+0.6>p.width ||
    p.obstacleX<0.5 || p.obstacleZ<0.5 || p.obstacleX+0.5>p.length || p.obstacleZ+0.5>p.width)
    throw Error('Check dimensions, path and obstacle bounds.');
  const blocked=Math.abs(p.obstacleZ-p.lane)<=1.1 && p.obstacleX>=p.from-1.1 && p.obstacleX<=p.to+1.9;
  return {p,blocked,source:d?.source || 'Synthetic example · no site observations'};
}
