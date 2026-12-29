// Palletizing flow model: a verbatim mirror of simulate() in palletizing-flow.js (WH-RAL-20261229). The lab script
// keeps its own copy because other generators read simulate() from that file's text; tools/test-robot-agent-lab-tasks.mjs
// fails if the two function texts differ or if either departs from the golden digest of the original. Illustrative process with invented timings: one loading
// position, one AMR, four boxes per pallet, 120 one-second steps (samples 0 to 120 s). No robot dynamics.
export const HORIZON_S = 120;
export const BOXES_PER_PALLET = 4;
const horizon = HORIZON_S;
// One position, one AMR. A picked-up pallet is replaced immediately by an empty one.
export function simulate(stackSec, moveSec) {
  let boxes=0, full=0, delivered=0, waiting=0, nextBox=stackSec, due=0, picked=0, arrive=0;
  const frames = [];
  for(let t=0;t<=horizon;t++) {
    if(arrive===t && arrive!==0){delivered++;arrive=0}
    if(due===t && due!==0)due=0;
    if(boxes<4 && nextBox===t){boxes++;if(boxes===4){full++;nextBox=Infinity}else{nextBox=t+stackSec}}
    if(boxes===4 && due===0){boxes=0;picked=t;due=t+moveSec;arrive=t+Math.ceil(.7*moveSec);nextBox=t+stackSec}
    const blocked=boxes===4;
    frames.push({t,boxes,full,delivered,waiting,blocked,phase:blocked?0:1-(nextBox-t)/stackSec,secondsPerBox:stackSec,transit:due!==0,loaded:arrive!==0,position:due?(arrive?(t-picked)/(arrive-picked):(due-t)/(moveSec-Math.ceil(.7*moveSec))):0});
    if(t<horizon&&blocked)waiting++;
  }
  return {frames, ...frames[horizon]};
}
