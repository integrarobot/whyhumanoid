import { attachFlatCamera } from "../../assets/simulator-camera-2d.js?v=3.0.0";

const find = (id) => document.getElementById(id);
const engine = find("engine");
const friction = find("friction");
const time = find("time");
const play = find("play");
const canvas = find("scene");
const context = canvas.getContext("2d");
const names = { genesis: "Genesis World", gazebo: "Gazebo Harmonic" };
let catalogue;
let trace;
let animation;
let playbackSpeed = 1;
const flatCamera=attachFlatCamera(canvas,draw);

function stop() {
  cancelAnimationFrame(animation);
  animation = undefined;
  play.textContent = "Play trace";
}

function draw() {
  if (!trace) return;
  const index = Number(time.value);
  const sample = trace.frames[index];
  const start = trace.frames[0];
  const angle = trace.parameters.angleDegrees;
  const cos = Math.cos(angle * Math.PI / 180);
  const sin = Math.sin(angle * Math.PI / 180);
  const distance = (sample.x - start.x) * cos - (sample.z - start.z) * sin;
  find("time-label").textContent = `${sample.t.toFixed(3)} s`;
  time.setAttribute("aria-valuetext", `${sample.t.toFixed(3)} seconds`);
  find("travel").textContent = `${distance.toFixed(3)} m`;
  find("height").textContent = `${sample.z.toFixed(3)} m`;
  find("angle").textContent = `${angle}°`;
  if (!context || !canvas.clientWidth) return;

  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  flatCamera.apply(context,width,height);
  const scale = Math.min((width - 44) / 4.4, (height - 52) / 2.6);
  const x = (meters) => width / 2 + meters * scale - 0.35 * scale;
  const z = (meters) => height / 2 - (meters - 1) * scale;

  context.strokeStyle = "#35332F";
  context.fillStyle = "#C3BEB6";
  context.font = "12px ui-monospace, monospace";
  context.textAlign = "center";
  const tickStep = width < 400 ? 1 : 0.5;
  for (let tick = -3 * tickStep; tick <= 2.5; tick += tickStep) {
    if (x(tick) < 12 || x(tick) > width - 30) continue;
    context.beginPath();
    context.moveTo(x(tick), 12);
    context.lineTo(x(tick), height - 30);
    context.stroke();
    context.fillText(String(tick), x(tick), height - 12);
  }
  context.fillText("m", width - 22, height - 12);
  for (let tick = 0; tick <= 2; tick += 0.5) {
    context.beginPath();
    context.moveTo(12, z(tick));
    context.lineTo(width - 12, z(tick));
    context.stroke();
  }

  context.beginPath();
  for (const [localX, localZ] of [[-1.5, -0.05], [1.5, -0.05], [1.5, 0.05], [-1.5, 0.05]]) {
    context.lineTo(x(localX * cos + localZ * sin), z(1.1 - localX * sin + localZ * cos));
  }
  context.closePath();
  context.fillStyle = "#554D44";
  context.strokeStyle = "#AAA49A";
  context.fill();
  context.stroke();

  context.beginPath();
  context.moveTo(x(start.x), z(start.z));
  for (const pose of trace.frames.slice(1, index + 1)) context.lineTo(x(pose.x), z(pose.z));
  context.strokeStyle = "#FFBA5E";
  context.lineWidth = 2;
  context.stroke();

  const [w, qx, qy, qz] = sample.orientationWxyz;
  const pitch = Math.asin(Math.max(-1, Math.min(1, 2 * (w * qy - qz * qx))));
  const half = 0.06 * scale;
  context.save();
  context.translate(x(sample.x), z(sample.z));
  context.rotate(pitch);
  context.fillStyle = "#EAE6DD";
  context.strokeStyle = "#EAE6DD";
  context.fillRect(-half, -half, 2 * half, 2 * half);
  context.strokeRect(-half, -half, 2 * half, 2 * half);
  context.restore();
}

function changeRun(index) {
  stop();
  trace = catalogue.engines[engine.value][Number(friction.value)];
  time.max = String(trace.frames.length - 1);
  time.value = String(Math.min(index, Number(time.max)));
  find("provenance").textContent = `${trace.backend} · Version ${trace.version} · ${trace.dt * 1000} ms physics step`;
  draw();
}

function changeEngine() {
  const previous = trace?.parameters.friction ?? 0.25;
  friction.replaceChildren();
  catalogue.engines[engine.value].forEach((run, index) => {
    friction.add(new Option(run.parameters.friction.toFixed(2), index, false, run.parameters.friction === previous));
  });
  changeRun(Number(time.value));
}

function togglePlayback() {
  if (animation !== undefined) { stop(); return; }
  if (Number(time.value) === Number(time.max)) time.value = "0";
  const offset = trace.frames[Number(time.value)].t;
  const began = performance.now();
  play.textContent = "Pause trace";
  function tick(now) {
    const elapsed = (now - began) / 1000 * playbackSpeed + offset;
    let index = Number(time.value);
    while (index + 1 < trace.frames.length && trace.frames[index + 1].t <= elapsed) index += 1;
    time.value = String(index);
    draw();
    if (index === trace.frames.length - 1) stop();
    else animation = requestAnimationFrame(tick);
  }
  animation = requestAnimationFrame(tick);
}

try {
  const response = await fetch("traces.json");
  if (!response.ok) throw new Error("Trace file is unavailable");
  catalogue = await response.json();
  const available = Object.keys(catalogue.engines);
  if (!available.length) throw new Error("No recorded runs");
  const requested = new URLSearchParams(location.search).get("engine");
  for (const id of available) engine.add(new Option(names[id], id, false, requested === id));
  changeEngine();
  engine.disabled = available.length < 2;
  [friction, time, play].forEach((control) => { control.disabled = false; });
  find("status").textContent = "Recorded engine output";
  find("download").hidden = false;
  engine.addEventListener("change", changeEngine);
  friction.addEventListener("change", () => changeRun(Number(time.value)));
  time.addEventListener("input", () => { stop(); draw(); });
  play.addEventListener("click", togglePlayback);
  canvas.simulatorController={get ready(){return Boolean(trace);},get running(){return animation!==undefined;},play(){if(animation===undefined)togglePlayback();},pause:stop,step(){stop();time.value=String(Math.min(Number(time.max),Number(time.value)+1));draw();},reset(){stop();time.value='0';draw();},setSpeed(value){const active=animation!==undefined;stop();playbackSpeed=value;if(active)togglePlayback();},getRecord:()=>({schemaVersion:1,mode:'Recorded engine output; no fresh physics',engine:engine.value,frame:Number(time.value),trace})};
  new ResizeObserver(draw).observe(canvas);
} catch (error) {
  find("status").textContent = "Recorded runs are temporarily unavailable. Please reload to try again.";
} finally {
  document.querySelector(".lab").setAttribute("aria-busy", "false");
}
