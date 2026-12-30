// Cost of a Durable Object, R2 and Worker destination. Arithmetic only: it calls nothing.
// Published rates read on 25 Dec 2026; check them again before authorising anything:
//   developers.cloudflare.com/{workers/platform/pricing,durable-objects/platform/pricing,r2/pricing}/
import { pathToFileURL } from 'node:url';

export const PAID = { base: 5, requests: [10e6, 0.30], cpuMs: [30e6, 0.02], doRequests: [1e6, 0.15], doGBs: [400e3, 12.5], rowsWritten: [50e6, 1], classA: [1e6, 4.5], classB: [10e6, 0.36], r2GB: [10, 0.015] };
export const FREE = { requests: 100e3, doRequests: 100e3, doGBs: 13e3, rowsWritten: 100e3 }; // per day
const over = (used, [included, rate], unit = 1e6) => Math.max(0, used - included) / unit * rate;

// views: requests a month that reach the Worker. Each asks the Durable Object for the pointer and reads one object from
// R2: no cache is assumed, so this is an upper bound. doMs: time the object is awake per request (assumption).
export function month({ views, publications, changed, keptGB, cpuMs = 5, doMs = 20 }) {
  const usage = { requests: views, doRequests: views + publications * 10, doGBs: (views * doMs / 1000) * 0.128, rowsWritten: publications * 50,
    classA: publications * (changed + 1), classB: views + publications * changed, r2GB: keptGB, cpuMs: views * cpuMs };
  const cost = { base: PAID.base, requests: over(usage.requests, PAID.requests), cpuMs: over(usage.cpuMs, PAID.cpuMs), doRequests: over(usage.doRequests, PAID.doRequests),
    doGBs: over(usage.doGBs, PAID.doGBs), rowsWritten: over(usage.rowsWritten, PAID.rowsWritten), classA: over(usage.classA, PAID.classA), classB: over(usage.classB, PAID.classB), r2GB: over(usage.r2GB, PAID.r2GB, 1) };
  return { usage, cost, total: Object.values(cost).reduce((a, b) => a + b, 0) };
}
// The trial: 20 small files, 12 versions, 2,000 requests in one day.
export const TRIAL = { requests: 2000, doRequests: 2000, doGBs: 2000 * 0.1 * 0.128, rowsWritten: 2000, classA: 12 * 21, classB: 2000, r2GB: 0.01 };
export const trialFits = () => Object.entries(FREE).every(([k, limit]) => TRIAL[k] < limit * 0.05) && TRIAL.classA < 1e6 && TRIAL.classB < 10e6 && TRIAL.r2GB < 10;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('Trial below 5% of every daily free allowance:', trialFits());
  console.table([1e5, 1e6, 10e6].map((views) => { const r = month({ views, publications: 60, changed: 2000, keptGB: 25 }); return { views, 'USD a month': r.total.toFixed(2), ...Object.fromEntries(Object.entries(r.cost).map(([k, v]) => [k, v.toFixed(2)])) }; }));
}
