import { attachFlatCamera } from "./simulator-camera-2d.js?v=3.0.0";
const lookup = (id) => document.getElementById(id);
const canvas = lookup("newton-view");
const loadButton = lookup("load-newton");
const scrub = lookup("newton-time");
const selector = lookup("newton-preset");
const play = lookup("newton-play");
const context = canvas.getContext("2d");
let trace, playing = false, animation, playbackSpeed=1;
const flatCamera=attachFlatCamera(canvas,draw);

function draw() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height || !context) return;
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  flatCamera.apply(context,width,height);

  const origin = 28, ground = height - 55, spacing = (width - 60) / 5.6;
  const x = (meters) => origin + meters * spacing;
  const z = (meters) => ground - meters * Math.min(230, spacing * 2.5);
  context.font = "12px monospace";
  for (let meter = 0; meter <= 5; meter++) {
    context.strokeStyle = "#35332F";
    context.beginPath();
    context.moveTo(x(meter), 35);
    context.lineTo(x(meter), ground + 8);
    context.stroke();
    context.fillStyle = "#C3BEB6";
    context.fillText(`${meter} m`, x(meter) - 9, ground + 26);
  }
  context.strokeStyle = "#AAA49A";
  context.beginPath(); context.moveTo(8, ground); context.lineTo(width - 8, ground); context.stroke();
  if (!trace) return;

  const run = trace.runs[Number(selector.value)];
  const frameIndex = Number(scrub.value);
  const frame = run.frames[frameIndex];
  const [positionX, , positionZ] = frame.positionM;

  context.strokeStyle = "#FFBA5E";
  context.beginPath();
  run.frames.slice(0, frameIndex + 1).forEach(({ positionM }, index) => {
    const horizontal = x(positionM[0]), vertical = z(positionM[2]);
    if (!index) context.moveTo(horizontal, vertical);
    else context.lineTo(horizontal, vertical);
  });
  context.stroke();
  context.fillStyle = "#EAE6DD";
  const [halfX, , halfZ] = trace.setup.halfExtentsM;
  const boxWidth = x(halfX) - x(0);
  const boxHeight = z(0) - z(halfZ);
  context.fillRect(x(positionX) - boxWidth, z(positionZ) - boxHeight, 2 * boxWidth, 2 * boxHeight);
  lookup("newton-time-value").textContent = `${frame.timeS.toFixed(3)} s`;
  lookup("newton-metrics").textContent = `Final travel ${run.summary.finalTravelM.toFixed(3)} m · final speed ${run.summary.finalSpeedMps.toFixed(3)} m/s.`;
}

function stop() {
  cancelAnimationFrame(animation);
  playing = false;
  play.textContent = "Play trace";
}

loadButton.addEventListener("click", async () => {
  loadButton.disabled = true;
  try {
    const response = await fetch(new URL("./newton-traces.json", import.meta.url));
    if (!response.ok) throw new Error("Failed to load Newton traces");
    trace = await response.json();
    trace.runs.forEach(({ id, friction }, index) => {
      selector.add(new Option(`${id[0].toUpperCase()}${id.slice(1)} · μ ${friction.toFixed(2)}`, index));
    });
    selector.value = "1";
    scrub.max = trace.runs[1].frames.length - 1;
    lookup("newton-controls").hidden = false;
    loadButton.hidden = true;
    lookup("newton-state").textContent = `Engine output · ${trace.engine.solver} · ${trace.engine.device}`;
    draw();

  } catch (error) {
    loadButton.disabled = false;
    lookup("newton-state").textContent = "Could not load Newton traces. Try again.";
  }
});

play.addEventListener("click", () => {
  if (playing) { stop(); return; }
  if (Number(scrub.value) >= Number(scrub.max)) scrub.value = 0;
  const initial = Number(scrub.value);
  const start = performance.now();
  playing = true;
  play.textContent = "Pause trace";
  function tick(now) {
    scrub.value = Math.min(Number(scrub.max), initial + Math.floor((now - start) * playbackSpeed * trace.setup.sampleHz / 1000));
    draw();
    if (Number(scrub.value) >= Number(scrub.max)) stop();
    else animation = requestAnimationFrame(tick);
  }
  animation = requestAnimationFrame(tick);
});
scrub.addEventListener("input", () => { stop(); draw(); });
selector.addEventListener("change", () => { stop(); scrub.value = 0; draw(); });
new ResizeObserver(draw).observe(canvas);
draw();

canvas.simulatorController={get ready(){return Boolean(trace);},get running(){return playing;},play(){if(!playing&&trace)play.click();},pause:stop,step(){if(!trace)return;stop();scrub.value=Math.min(Number(scrub.max),Number(scrub.value)+1);draw();},reset(){stop();scrub.value=0;draw();},setSpeed(value){const active=playing;stop();playbackSpeed=value;if(active)play.click();},getRecord:()=>({schemaVersion:1,mode:'Recorded Newton CPU output; no fresh physics',trace:trace?.runs[Number(selector.value)]})};
loadButton.disabled=false;loadButton.click();
