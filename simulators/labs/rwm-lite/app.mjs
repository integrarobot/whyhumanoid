import { attachFlatCamera } from "../../assets/simulator-camera-2d.js?v=3.0.0";
import { fetchModel, rollout } from "./infer.mjs";

const find = (id) => document.getElementById(id);
const form = document.querySelector("form.controls");
const history = find("history");
const axis = find("axis");
const status = find("status");
const result = find("result");
const run = find("run");
const chart = find("chart");
const number = new Intl.NumberFormat("en", {maximumFractionDigits: 3, minimumFractionDigits: 3});
let model;
let forecast;
const flatCamera=attachFlatCamera(chart,()=>{if(forecast)show();});
chart.simulatorController={get ready(){return !run.disabled;},get running(){return run.disabled;},reset(){if(run.disabled)return;forecast=undefined;form.reset();result.hidden=true;chart.getContext('2d').clearRect(0,0,chart.width,chart.height);status.textContent='Choose a recorded history and run a forecast.';},getRecord:()=>forecast};

function renderTable(items, dimension) {
  find("rows").replaceChildren(...items.map((step) => {
    const row = document.createElement("tr");
    const ordinal = document.createElement("th");
    ordinal.scope = "row";
    ordinal.textContent = step.ahead;
    row.append(ordinal);
    for (const value of [
      step.predictedBodyLinearVelocityMps[dimension],
      step.recordedBodyLinearVelocityMps[dimension],
      step.epistemicNormalizedAggregate,
    ]) {
      const field = document.createElement("td");
      field.textContent = number.format(value);
      row.append(field);
    }
    return row;
  }));
}

function draw(items, dimension) {
  const box = chart.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const density = Math.min(2, window.devicePixelRatio || 1);
  chart.width = Math.round(box.width * density);
  chart.height = Math.round(box.height * density);
  const surface = chart.getContext("2d");
  surface.scale(density, density);
  const width = box.width, height = box.height;
  flatCamera.apply(surface,width,height);
  const originX = 44, right = 12, originY = 16, bottom = 26;
  const style = getComputedStyle(chart);
  const amber = style.getPropertyValue("--lab-amber") || "#ebbd7c";
  const muted = style.getPropertyValue("--lab-muted") || "#beb7ab";
  const line = style.getPropertyValue("--lab-line") || "#424248";
  const series = [
    {style: amber, values: items.map((item) => item.predictedBodyLinearVelocityMps[dimension]), dashed: false},
    {style: muted, values: items.map((item) => item.recordedBodyLinearVelocityMps[dimension]), dashed: true},
  ];
  const values = series.flatMap((entry) => entry.values);
  const min = Math.min(...values), max = Math.max(...values);
  const padding = Math.max(.02, (max - min) * .10);
  const low = min - padding, high = max + padding;
  const x = (ordinal) => originX + (width - originX - right) * ordinal / (items.length - 1);
  const y = (speed) => originY + (height - originY - bottom) * (high - speed) / (high - low);
  surface.font = "12px system-ui, sans-serif";
  surface.textAlign = "right";
  surface.fillStyle = muted;
  surface.strokeStyle = line;
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = low + (high - low) * tick / 4;
    const level = y(value);
    surface.fillText(value.toFixed(2), originX - 7, level + 4);
    surface.beginPath();
    surface.moveTo(originX, level);
    surface.lineTo(width - right, level);
    surface.stroke();
  }
  surface.textAlign = "center";
  items.forEach((item, index) => surface.fillText(item.ahead, x(index), height - 7));
  for (const target of series) {
    surface.strokeStyle = target.style;
    surface.lineWidth = 2;
    surface.setLineDash(target.dashed ? [5, 5] : []);
    surface.beginPath();
    target.values.forEach((value, index) => {
      if (index === 0) surface.moveTo(x(index), y(value));
      else surface.lineTo(x(index), y(value));
    });
    surface.stroke();
  }
}

function show() {
  const dimension = Number(axis.value);
  renderTable(forecast.frames, dimension);
  draw(forecast.frames, dimension);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  run.disabled = true;
  history.disabled = true;
  result.hidden = true;
  try {
    status.textContent = model ? "Running forecast…" : "Loading and checking the official checkpoint…";
    model ??= await fetchModel();
    status.textContent = "Running forecast…";
    await new Promise((resolve) => setTimeout(resolve, 0));
    const selected = Number(history.value);
    const start = performance.now();
    const frames = rollout(model, selected);
    const durationMs = Math.round(performance.now() - start);
    forecast = {rowIndex: selected, checkpointSha256: model.metadata.checkpointSha256, durationMs, frames};
    result.hidden = false;
    show();
    status.textContent = `Computed ${frames.length} forecast steps in ${durationMs} ms on this device.`;
  } catch (error) {
    status.textContent = error.message || "The forecast could not be completed.";
  } finally {
    run.disabled = false;
    history.disabled = false;
  }
});

history.addEventListener("change", () => {
  forecast = undefined;
  result.hidden = true;
  status.textContent = "Run a forecast for the selected history.";
});
axis.addEventListener("change", () => {
  if (forecast) show();
});
new ResizeObserver(() => {
  if (forecast) draw(forecast.frames, Number(axis.value));
}).observe(chart);

find("download").addEventListener("click", () => {
  if (!forecast) return;
  const link = document.createElement("a");
  link.download = `rwm-u-lite-history-${forecast.rowIndex + 1}.json`;
  link.href = URL.createObjectURL(new Blob([JSON.stringify(forecast, null, 2)], {type: "application/json"}));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 500);
});
