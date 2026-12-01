const responseMetrics = {
  tilt: { label: "Torso tilt (°)", ticks: [0, 60, 120, 180] },
  height: { label: "Torso height (m)", ticks: [0, 0.5, 1, 1.5] },
};

const forceMetric = { label: "Applied torso force (N)", ticks: [0, 200, 400] };

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawStrip(ctx, bounds, metric, xTicks, colors) {
  const { left, right, top, bottom } = bounds;
  const max = metric.ticks.at(-1);
  const y = (value) => bottom - (bottom - top) * value / max;

  ctx.save();
  ctx.fillStyle = colors.text;
  ctx.textAlign = "left";
  ctx.fillText(metric.label, left, top - 8);
  ctx.textAlign = "right";
  ctx.strokeStyle = colors.text;
  ctx.lineWidth = 1;

  for (const tick of metric.ticks) {
    const height = y(tick);
    ctx.globalAlpha = tick === 0 ? 0.36 : 0.18;
    line(ctx, left, height, right, height);
    ctx.globalAlpha = 0.8;
    ctx.fillText(String(tick), left - 8, height + 3);
  }

  ctx.globalAlpha = 0.14;
  for (const tick of xTicks) line(ctx, tick, top, tick, bottom);
  ctx.restore();
  return y;
}

function drawTrace(ctx, samples, x, y, metric, color, dash = []) {
  const first = samples[0];
  if (!first) return;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x(first.time), y(first[metric]));

  for (let index = 1; index < samples.length; index++) {
    const sample = samples[index];
    if (metric === "force") ctx.lineTo(x(sample.time), y(samples[index - 1].force));
    ctx.lineTo(x(sample.time), y(sample[metric]));
  }

  ctx.stroke();
  ctx.restore();
}

export function drawCalvinTelemetry(canvas, recordings, playhead, metric = "tilt") {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
  if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const styles = getComputedStyle(canvas);
  const colors = {
    text: styles.getPropertyValue("--bone").trim(),
    first: styles.getPropertyValue("--amber-hi").trim(),
    second: styles.getPropertyValue("--ok").trim(),
  };
  const font = styles.getPropertyValue("--f-mono").trim();
  ctx.font = `11px ${font}`;
  ctx.fillStyle = colors.text;
  ctx.textAlign = "center";

  const duration = Math.max(2, ...recordings.map(({ samples }) => samples.at(-1)?.time ?? 0));
  const left = 34;
  const right = width - 18;
  const forceArea = { left, right, top: 24, bottom: Math.round(height * 0.34) };
  const responseArea = { left, right, top: forceArea.bottom + 37, bottom: height - 27 };
  const x = (time) => left + (right - left) * time / duration;
  const times = Array.from({ length: 5 }, (_, step) => duration * step / 4);
  const xTicks = times.map(x);
  const response = responseMetrics[metric];

  const forceY = drawStrip(ctx, forceArea, forceMetric, xTicks, colors);
  const responseY = drawStrip(ctx, responseArea, response, xTicks, colors);
  for (const time of times) {
    const label = `${time.toFixed(1)}${time === duration ? " s" : ""}`;
    ctx.fillText(label, x(time), height - 9);
  }

  if (!recordings.length) return;

  if (Number.isFinite(playhead)) {
    const cursor = x(Math.max(0, Math.min(duration, playhead)));
    ctx.save();
    ctx.strokeStyle = colors.text;
    ctx.globalAlpha = 0.48;
    ctx.setLineDash([2, 4]);
    line(ctx, cursor, forceArea.top, cursor, responseArea.bottom);
    ctx.restore();
  }

  drawTrace(ctx, recordings[0].samples, x, forceY, "force", colors.text);
  drawTrace(ctx, recordings[0].samples, x, responseY, metric, colors.first);
  if (recordings[1]) drawTrace(ctx, recordings[1].samples, x, responseY, metric, colors.second, [6, 4]);
}
