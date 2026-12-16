import { attachFlatCamera } from "../../assets/simulator-camera-2d.js?v=3.0.0";

// Recorded robosuite and ManiSkill runs (WH-SIMULATORS-ECOSYSTEM-20261216-01). Replay only: a choice selects another
// recording made by the published script; nothing is recomputed here.
const sources = {
  robosuite: { label: "robosuite · Lift (MuJoCo)", url: "/simulators/assets/robosuite/lift-runs.json" },
  maniskill: { label: "ManiSkill · PickCube (SAPIEN)", url: "/simulators/assets/maniskill/pickcube-runs.json" },
};
const find = (id) => document.getElementById(id);
const [producer, seed, grasp, time, play, canvas] = ["producer", "seed", "grasp", "time", "play", "scene"].map(find);
const context = canvas.getContext("2d");
const loaded = {};
let data, run, animation, playbackSpeed = 1;
const flatCamera = attachFlatCamera(canvas, draw);
const cm = (m) => `${(m * 100).toFixed(1)} cm`;
const phaseNames = { approach: "Approach", descend: "Descend", close: "Close gripper", lift: "Lift", move: "Carry to goal" };

function stop() {
  cancelAnimationFrame(animation);
  animation = undefined;
  play.textContent = "Play run";
}

function draw() {
  if (!run) return;
  const index = Number(time.value);
  const f = run.frames[index];
  const c0 = run.initialCube;
  const opening = f.gripper.reduce((sum, v) => sum + Math.abs(v), 0);
  find("time-label").textContent = `${f.t.toFixed(2)} s`;
  time.setAttribute("aria-valuetext", `${f.t.toFixed(2)} seconds, ${phaseNames[f.phase] ?? f.phase}`);
  find("phase").textContent = phaseNames[f.phase] ?? f.phase;
  find("lift").textContent = cm(f.cube[2] - c0[2]);
  find("opening").textContent = cm(opening);
  find("success").textContent = f.success ? "Passed" : (run.succeeded && index > run.successStep ? "Passed earlier" : "Not passed");
  if (!context || !canvas.clientWidth) return;
  const width = canvas.clientWidth, height = canvas.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  flatCamera.apply(context, width, height);
  const narrow = width < 560;
  const sideW = narrow ? width : width * 0.45;
  const sideH = narrow ? height * 0.5 : height;
  context.font = "12px ui-monospace, monospace";
  // Side view: horizontal distance from the cube's start (x) and height above it (z), in metres.
  const scale = Math.min((sideW - 40) / 0.5, (sideH - 40) / 0.4);
  const sx = (m) => 20 + (m + 0.25) * scale;
  const sz = (m) => sideH - 24 - (m + 0.05) * scale;
  context.strokeStyle = "#35332F";
  context.fillStyle = "#C3BEB6";
  context.beginPath(); context.moveTo(sx(-0.25), sz(-0.02)); context.lineTo(sx(0.25), sz(-0.02)); context.stroke();
  context.fillText(["Side view · metres from the cube's start", "Side view · metres from cube start", "Side view (m)"].find((t) => context.measureText(t).width <= sideW - 24) ?? "Side view (m)", 20, 16);
  context.beginPath();
  run.frames.slice(0, index + 1).forEach((p, i) => { const x = sx(p.eef[0] - c0[0]), z = sz(p.eef[2] - c0[2]); i ? context.lineTo(x, z) : context.moveTo(x, z); });
  context.strokeStyle = "#FFBA5E"; context.lineWidth = 2; context.stroke(); context.lineWidth = 1;
  const half = 0.02 * scale;
  context.fillStyle = "#EAE6DD";
  context.fillRect(sx(f.cube[0] - c0[0]) - half, sz(f.cube[2] - c0[2]) - half, 2 * half, 2 * half);
  const gx = sx(f.eef[0] - c0[0]), gz = sz(f.eef[2] - c0[2]), gap = Math.max(2, (opening / 2) * scale);
  context.strokeStyle = "#FFBA5E"; context.lineWidth = 3;
  context.beginPath(); context.moveTo(gx - gap, gz - 14); context.lineTo(gx - gap, gz + 4); context.moveTo(gx + gap, gz - 14); context.lineTo(gx + gap, gz + 4); context.moveTo(gx - gap, gz - 14); context.lineTo(gx + gap, gz - 14); context.stroke();
  context.lineWidth = 1;
  // Height chart: gripper and cube height above the cube's start over the whole run, with the current time.
  const ox = narrow ? 20 : sideW + 30, oy = narrow ? sideH + 10 : 10, cw = (narrow ? width : width - sideW) - 76, ch = (narrow ? height - sideH - 24 : height) - 40; // narrow: keep the legend above the view-control hint
  const last = run.frames.at(-1).t;
  const px = (t) => ox + (t / last) * cw;
  const py = (m) => oy + ch - ((m + 0.05) / 0.4) * ch;
  context.fillStyle = "#C3BEB6";
  // The longest caption that fits the chart's width; nothing is cut at phone widths.
  const caption = ["Height above the cube's start (m) over time (s)", "Height above cube start (m) vs time (s)", "Height (m) vs time (s)"].find((t) => context.measureText(t).width <= cw + 30) ?? "Height (m) vs time (s)";
  context.fillText(caption, ox, oy + 6);
  context.strokeStyle = "#35332F";
  for (const m of [0, 0.1, 0.2, 0.3]) { context.beginPath(); context.moveTo(ox, py(m)); context.lineTo(ox + cw, py(m)); context.stroke(); context.fillText(m.toFixed(1), ox + cw + 4, py(m) + 4); }
  for (const [key, colour] of [["eef", "#FFBA5E"], ["cube", "#EAE6DD"]]) {
    context.beginPath();
    run.frames.forEach((p, i) => { const x = px(p.t), y = py(p[key][2] - c0[2]); i ? context.lineTo(x, y) : context.moveTo(x, y); });
    context.strokeStyle = colour; context.stroke();
  }
  if (run.succeeded) { const s = run.frames[run.successStep]; context.fillStyle = "#7FD6A0"; context.beginPath(); context.arc(px(s.t), py(s.cube[2] - c0[2]), 4, 0, 2 * Math.PI); context.fill(); }
  context.strokeStyle = "#C3BEB6"; context.beginPath(); context.moveTo(px(f.t), oy + 10); context.lineTo(px(f.t), oy + ch); context.stroke();
  context.fillStyle = "#FFBA5E"; context.fillText("gripper", ox, oy + ch + 18);
  context.fillStyle = "#EAE6DD"; context.fillText("cube", ox + 70, oy + ch + 18);
  if (run.succeeded) { context.fillStyle = "#7FD6A0"; context.fillText("● success check", ox + 120, oy + ch + 18); }
}

function renderTable() {
  const rows = data.runs.map((r) => {
    const tr = document.createElement("tr");
    if (r === run) tr.setAttribute("aria-current", "true");
    for (const text of [`Seed ${r.seed}`, cm(r.grasp_offset_m), r.succeeded ? (r.successAtEnd ? "Passed, held to the end" : "Passed, then lost") : "Not passed", r.succeeded ? `${r.frames[r.successStep].t.toFixed(2)} s` : "—", cm(r.finalCubeLiftM)]) {
      const td = document.createElement("td"); td.textContent = text; tr.append(td);
    }
    return tr;
  });
  find("runs").replaceChildren(...rows);
}

function selectRun() {
  stop();
  if (!data) return;
  run = data.runs.find((r) => String(r.seed) === seed.value && String(r.grasp_offset_m) === grasp.value) ?? data.runs[0];
  time.max = String(run.frames.length - 1);
  time.value = "0";
  const p = data.producer;
  const engine = p.mujocoVersion ? `MuJoCo ${p.mujocoVersion}` : `SAPIEN ${p.sapienVersion}`;
  find("provenance").textContent = `${p.project} ${p.version} · ${data.task} · ${engine} (${p.physics}) · ${data.controller} · ${data.controlFrequencyHz} Hz · recorded on ${p.platform} CPU`;
  find("criterion").textContent = data.success;
  find("status").textContent = `Recorded output · ${run.succeeded ? (run.successAtEnd ? "this run passes the task's success check and still passes at the end" : "this run passes the task's success check, then loses it") : "this run never passes the task's success check"}`;
  renderTable();
  syncUrl();
  draw();
}

// Each load starts from an empty state: nothing from the previous framework can be shown, replayed, downloaded or
// recorded while another one loads or after it fails. A newer choice makes any older response irrelevant.
let loadToken = 0;
const dependent = [seed, grasp, time, play];

function clearState(message) {
  stop();
  data = undefined;
  run = undefined;
  dependent.forEach((c) => { c.disabled = true; });
  seed.replaceChildren();
  grasp.replaceChildren();
  time.max = "0";
  time.value = "0";
  time.removeAttribute("aria-valuetext");
  for (const id of ["provenance", "criterion"]) find(id).textContent = "";
  for (const id of ["phase", "lift", "opening", "success"]) find(id).textContent = "—";
  find("time-label").textContent = "0.00 s";
  find("runs").replaceChildren();
  find("download").hidden = true;
  find("download").removeAttribute("href");
  find("retry").hidden = true;
  if (context) { context.setTransform(1, 0, 0, 1, 0, 0); context.clearRect(0, 0, canvas.width, canvas.height); }
  find("status").textContent = message;
}

function syncUrl() {
  const url = new URL(location.href);
  url.searchParams.set("producer", producer.value);
  if (run) {
    url.searchParams.set("seed", String(run.seed));
    if (run.grasp_offset_m) url.searchParams.set("grasp", "high"); else url.searchParams.delete("grasp");
  }
  history.replaceState(null, "", url);
}

async function selectProducer(wanted = {}) {
  const token = ++loadToken;
  const id = producer.value;
  clearState("Loading recorded runs…");
  let loadedData = loaded[id];
  if (!loadedData) {
    try {
      const response = await fetch(sources[id].url);
      if (!response.ok) throw new Error(String(response.status));
      loadedData = await response.json();
      if (!Array.isArray(loadedData?.runs) || !loadedData.runs.length) throw new Error("no runs");
      loaded[id] = loadedData;
    } catch {
      if (token !== loadToken) return;
      clearState(`The ${sources[id].label} recordings are unavailable. Try again, choose the other framework, or use the download links below.`);
      find("retry").hidden = false;
      return;
    }
  }
  if (token !== loadToken) return;
  data = loadedData;
  seed.replaceChildren(...[...new Set(data.runs.map((r) => r.seed))].map((s) => new Option(`Seed ${s}`, String(s))));
  grasp.replaceChildren(...[...new Set(data.runs.map((r) => r.grasp_offset_m))].map((g) => new Option(g ? `${g * 100} cm too high` : "Nominal", String(g))));
  if (wanted.seed && [...seed.options].some((o) => o.value === wanted.seed)) seed.value = wanted.seed;
  if (wanted.grasp !== undefined && [...grasp.options].some((o) => o.value === wanted.grasp)) grasp.value = wanted.grasp;
  const download = find("download");
  download.href = sources[id].url;
  download.hidden = false;
  dependent.forEach((c) => { c.disabled = false; });
  selectRun();
}

function togglePlayback() {
  if (animation !== undefined) { stop(); return; }
  if (!run) return;
  if (Number(time.value) === Number(time.max)) time.value = "0";
  const offset = run.frames[Number(time.value)].t, began = performance.now();
  play.textContent = "Pause run";
  function tick(now) {
    const elapsed = (now - began) / 1000 * playbackSpeed + offset;
    let index = Number(time.value);
    if (!run) { stop(); return; }
    while (index + 1 < run.frames.length && run.frames[index + 1].t <= elapsed) index += 1;
    time.value = String(index);
    draw();
    if (index === run.frames.length - 1) stop();
    else animation = requestAnimationFrame(tick);
  }
  animation = requestAnimationFrame(tick);
}

const params = new URLSearchParams(location.search);
for (const [id, { label }] of Object.entries(sources)) producer.add(new Option(label, id, false, params.get("producer") === id));
const initial = { seed: params.get("seed") ?? undefined, grasp: params.get("grasp") === "high" ? "0.05" : undefined };
producer.disabled = false;
producer.addEventListener("change", () => { const keep = run ? { seed: String(run.seed), grasp: String(run.grasp_offset_m) } : {}; selectProducer(keep); });
seed.addEventListener("change", selectRun);
grasp.addEventListener("change", selectRun);
time.addEventListener("input", () => { stop(); draw(); });
play.addEventListener("click", togglePlayback);
find("retry").addEventListener("click", () => selectProducer(initial));
await selectProducer(initial);
canvas.simulatorController = {
  get ready() { return Boolean(run); }, get running() { return animation !== undefined; },
  play() { if (run && animation === undefined) togglePlayback(); }, pause: stop,
  step() { if (!run) return; stop(); time.value = String(Math.min(Number(time.max), Number(time.value) + 1)); draw(); },
  reset() { if (!run) return; stop(); time.value = "0"; draw(); },
  setSpeed(value) { const active = animation !== undefined; stop(); playbackSpeed = value; if (active) togglePlayback(); },
  getRecord: () => (run && data ? { schemaVersion: 1, mode: "Recorded engine output; no fresh physics", selectedProducer: producer.value, producer: data.producer, task: data.task, controller: data.controller, policy: data.policy, run: { id: run.id, seed: run.seed, grasp_offset_m: run.grasp_offset_m, succeeded: run.succeeded, successStep: run.successStep, successAtEnd: run.successAtEnd, successFrames: run.successFrames }, frame: Number(time.value), frames: run.frames } : null),
};
new ResizeObserver(draw).observe(canvas);
document.querySelector(".lab").setAttribute("aria-busy", "false");
