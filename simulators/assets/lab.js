import { loadEngine } from "./engine-loader.js";
import { rampScene, startRamp, steps } from "./ramp.js";
import { createViewport } from "./viewport.js?v=3.0.0";
import { populateLibrary } from "./library.js";

const id = (value) => document.getElementById(value);
const friction = id("friction");
const angle = id("angle");
const runButton = id("run");
const pauseButton = id("pause");
const exportButton = id("export");
const resetButton = id("reset");
const chart = id("chart");
const presets = Object.freeze({ slide: [.25, 20], grip: [.7, 20], edge: [.36, 20] });
const presetButtons = [...document.querySelectorAll("[data-preset]")];
let runtime, simulation, record, previous, animation, paused = false;
let view;
let playbackSpeed=1,stepBudget=0;
try {
  view = createViewport(id("viewport"));
} catch (error) {
  id("viewport").textContent = "3D preview requires WebGL 2. You can still run the engine and inspect the telemetry.";
}

function parameters() {
  return { friction: Number(friction.value), angle: Number(angle.value) };
}

function displaySettings() {
  const settings = parameters();
  id("friction-value").textContent = settings.friction.toFixed(2);
  id("angle-value").textContent = `${settings.angle}°`;
  id("threshold").textContent = `Ideal sticking threshold μ ≈ ${Math.tan(settings.angle * Math.PI / 180).toFixed(2)}`;
  presetButtons.forEach((button) => {
    const [coefficient, degrees] = presets[button.dataset.preset];
    button.setAttribute("aria-pressed", String(settings.friction === coefficient && settings.angle === degrees));
  });
  if (!record) present();
}

function controls(active) {
  [friction, angle, ...presetButtons, runButton].forEach((control) => { control.disabled = active; });
  pauseButton.disabled = !active;
  resetButton.disabled = !record && !previous;
  exportButton.disabled = !record || active;
}

function drawChart() {
  const width = chart.clientWidth;
  const height = chart.clientHeight;
  if (!width || !height) return;
  const density = Math.min(window.devicePixelRatio || 1, 2);
  if (chart.width !== Math.round(width * density) || chart.height !== Math.round(height * density)) {
    chart.width = Math.round(width * density);
    chart.height = Math.round(height * density);
  }
  const context = chart.getContext("2d");
  context.setTransform(density, 0, 0, density, 0, 0);
  context.clearRect(0, 0, width, height);
  const left = 51, right = width - 11, top = 10, bottom = height - 22;
  const traces = [[previous, "#8CC7A1"], [record, "#FFBA5E"]];
  const max = Math.max(.05, ...traces.flatMap(([run]) => run?.frames.map((frame) => frame.travel) ?? []));
  context.font = '11px "JetBrains Mono", monospace';
  context.fillStyle = "#C3BEB6";
  context.strokeStyle = "#34332F";
  for (const share of [0, 0.5, 1]) {
    const y = bottom - (bottom - top) * share;
    context.beginPath(); context.moveTo(left, y); context.lineTo(right, y); context.stroke();
    context.fillText(`${(share * max).toFixed(2)} m`, 1, y + 4);
  }
  context.fillText("0 s", left, height - 5);
  context.fillText("1.2 s", right - 36, height - 5);
  for (const [run, color] of traces) {
    if (!run || run.frames.length < 2) continue;
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.beginPath();
    run.frames.forEach(({ t, travel }, index) => {
      const x = left + (right - left) * t / 1.2;
      const y = bottom - (bottom - top) * travel / max;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();
    context.lineWidth = 1;
  }
}

function showMetric(element, value, decimals, unit) {
  element.firstChild.nodeValue = `${value.toFixed(decimals)} `;
  element.querySelector("small").textContent = unit;
}

function present() {
  const frames = record?.frames ?? [];
  const frame = frames.at(-1);
  view?.update(rampScene(record?.parameters ?? parameters()), frames);
  showMetric(id("metric-time"), frame?.t ?? 0, 3, "s");
  showMetric(id("metric-distance"), frame?.travel ?? 0, 3, "m");
  showMetric(id("metric-speed"), frame?.speed ?? 0, 2, "m/s");
  id("metric-contacts").textContent = frame?.contacts ?? 0;
  drawChart();
}

function stop() {
  cancelAnimationFrame(animation);
  simulation?.dispose();
  simulation = undefined;
  paused = false;
  pauseButton.textContent = "Pause";
  controls(false);
}

function animate() {
  const frameCount = Math.min(Math.floor(stepBudget+=6*playbackSpeed), steps + 1 - record.frames.length);
  stepBudget-=Math.floor(stepBudget);
  for (let i = 0; i < frameCount; i++) simulation.step();
  present();
  if (record.frames.length > steps) {
    stop();
    id("run-state").textContent = "Run complete · 600 steps";
    return;
  }
  animation = requestAnimationFrame(animate);
}

runButton.addEventListener("click", async () => {
  controls(true);
  pauseButton.disabled = true;
  resetButton.disabled = true;
  id("run-error").hidden = true;
  id("run-state").textContent = "Preparing experiment";
  try {
    if (!runtime) {
      id("engine-status").textContent = "Loading MuJoCo WebAssembly";
      runtime = await loadEngine();
      id("engine-status").textContent = `MuJoCo ${runtime.mj_versionString()} · live in browser`;
    }
    simulation = startRamp(runtime, parameters());
    if (record?.frames.length > steps) previous = record;
    record = simulation.record;
    controls(true);
    id("run-state").textContent = "Running on your device";
    animation = requestAnimationFrame(animate);
  } catch (error) {
    stop();
    id("run-state").textContent = "Run interrupted";
    id("engine-status").textContent = "MuJoCo · run unavailable";
    id("run-error").textContent = error.message || "The simulation could not start.";
    id("run-error").hidden = false;
  }
});

pauseButton.addEventListener("click", () => {
  paused = !paused;
  if (paused) cancelAnimationFrame(animation);
  else animation = requestAnimationFrame(animate);
  pauseButton.textContent = paused ? "Resume" : "Pause";
  id("run-state").textContent = paused ? "Paused" : "Running on your device";
});

resetButton.addEventListener("click", () => {
  record = undefined;
  previous = undefined;
  stop();
  id("run-state").textContent = "Initial conditions";
  present();
});

exportButton.addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.download = "whyhumanoid-mujoco-friction.json";
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

for (const button of presetButtons) {
  button.addEventListener("click", () => {
    [friction.value, angle.value] = presets[button.dataset.preset];
    displaySettings();
  });
}
for (const input of [friction, angle]) input.addEventListener("input", displaySettings);
new ResizeObserver(drawChart).observe(chart);
displaySettings();
if (!id("engine-grid").hasChildNodes()) populateLibrary(id("engine-grid"));

id('viewport').simulatorController={get ready(){return !runButton.disabled||Boolean(simulation);},get running(){return Boolean(simulation)&&!paused;},play(){if(simulation&&paused)pauseButton.click();else runButton.click();},pause(){if(simulation&&!paused)pauseButton.click();},step(){if(!simulation)return;cancelAnimationFrame(animation);paused=true;simulation.step();present();pauseButton.textContent='Resume';id('run-state').textContent='Paused · advanced one 2 ms step';if(record.frames.length>steps)stop();},reset(){resetButton.click();},setSpeed(value){playbackSpeed=value;}};
