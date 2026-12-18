// Navigation pictograms (Javier, 1 Dec 2026): small original line icons for the Other Robots tasks and families and the
// home page's task and category directories. Inline SVG only: no remote asset, no dependency, no id inside (so a page
// can repeat an icon without duplicate DOM ids), currentColor strokes on one 48 x 48 grid, round caps.
//
// Each icon sits beside a visible text label and is decorative: aria-hidden="true" and focusable="false". An unknown
// id throws, so a new task, family or category cannot ship without its own icon. Family icons show a kind of machine,
// never a verified task, payload or hardware configuration.

const svg = (body, { size = 40, cls = '' } = {}) => `<svg class="nav-ico${cls ? ` ${cls}` : ''}" viewBox="0 0 48 48" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
const p = (d) => `<path d="${d}"/>`;
const c = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;

// Gear for Components: eight teeth around a ring, computed so the shape stays symmetric.
const gear = (() => {
  const teeth = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    const f = (r) => `${(24 + r * Math.cos(a)).toFixed(1)} ${(24 + r * Math.sin(a)).toFixed(1)}`;
    return `M${f(12)}L${f(17)}`;
  }).join('');
  return p(teeth) + c(24, 24, 12) + c(24, 24, 4.5);
})();

export const TASK_ICONS = Object.freeze({
  // Cart carrying a crate, with a direction arrow.
  transport: p('M4 10h5l5 22h22') + p('M16 13h13v13H16z') + p('M22.5 13v5') + c(17, 37, 3) + c(32, 37, 3) + p('M34 19h10M40 15l4 4-4 4'),
  // Robot arm on a base with an open gripper over a part.
  manipulate: p('M6 42h18M11 42v-5h10v5') + c(16, 33, 3) + p('M17.5 30.4L26 16.6') + c(28, 14, 3) + p('M31 14h7v6') + p('M34 24v-4h8v4M34 24v4M42 24v4') + p('M35 37h6v5h-6z'),
  // Floor scrubber: body, handle and brush.
  clean: p('M10 33V24a4 4 0 0 1 4-4h14a4 4 0 0 1 4 4v9z') + p('M30 20l9-12h5') + p('M6 33h30') + p('M9 33v6M15 33v6M21 33v6M27 33v6M33 33v6'),
  // Magnifier holding a gauge.
  inspect: c(20, 20, 13) + p('M29.5 29.5L42 42') + p('M12.5 24a7.5 7.5 0 0 1 15 0') + p('M20 24l4-5'),
  // Parcel heading to a door.
  deliver: p('M30 42V6h12v36') + c(34, 25, 0.8) + p('M6 27h16v15H6z') + p('M6 32h16M14 27v5') + p('M20 17h7M24 14l3 3-3 3') + p('M4 42h40'),
  // Open book: teach, research and prototype.
  learn: p('M24 13c-5-4-12-4-18-2v27c6-2 13-2 18 2 5-4 12-4 18-2V11c-6-2-13-2-18 2z') + p('M24 13v27') + p('M11 18h8M11 24h8M29 18h8M29 24h8'),
  // A person with two speech bubbles.
  interact: c(14, 21, 5) + p('M4 42c0-7 4-12 10-12s10 5 10 12') + p('M26 6h15a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-4 4v-4h-3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z') + p('M30 11h8M30 14h5') + p('M31 26h11a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2v4l-4-4h-5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z') + p('M34 30h5'),
  // Seedling and soil: agricultural crop care, not warehouse material handling.
  cultivate: p('M6 40h36M24 40V20') + p('M24 29C13 29 9 23 9 15c10 0 15 5 15 14M24 23C24 13 30 8 40 8c0 10-6 15-16 15'),
});

export const FAMILY_ICONS = Object.freeze({
  // Autonomous mobile robot carrying a pallet with two boxes.
  'transport-logistics': p('M12 18V8h11v10M25 18v-7h11v7') + p('M8 18h32M8 22h32M12 18v4M24 18v4M36 18v4') + p('M6 26h36v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z') + c(14, 40, 2.5) + c(34, 40, 2.5),
  // Fixed arm bolted to a base, beside a workcell guard.
  'arms-workcells': p('M4 42h24M9 42v-6h14v6') + c(16, 32, 3) + p('M17.6 29.4L27 15') + c(28.5, 12.5, 3) + p('M31.5 12.5H37M37 9v7') + p('M34 42V24M44 42V24M34 30h10M34 36h10'),
  // Wheeled base carrying an arm (moves, unlike the fixed arm).
  'mobile-manipulators': p('M6 30h28v8H6z') + c(12, 41.5, 2.5) + c(28, 41.5, 2.5) + c(14, 25, 3) + p('M16 22.8L25.5 13') + c(28, 11, 3) + p('M31 11h7M38 8v6') + p('M38 8l4-2M38 14l4 2'),
  // Service robot with a head and a tray held out.
  'service-robots': p('M17 5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H17a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z') + p('M21 10.5h.01M27 10.5h.01') + p('M17 19h14l3 19H14z') + p('M33 24h10M36 24v-4h4v4') + p('M10 42h28'),
  // Quadruped with a sensor head.
  'legged-inspection': p('M13 16h20a4 4 0 0 1 4 4v1a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4v-1a4 4 0 0 1 4-4z') + p('M37 18h4a2 2 0 0 1 2 2v1h-6') + p('M13 25l-3 8 3 8M19 25l-3 8 3 8M28 25l3 8-3 8M34 25l3 8-3 8') + p('M11 41h3M17 41h3M29 41h3M35 41h3'),
  // Drone with a parcel slung below.
  'drones-delivery': p('M6 18h36M2 13h10M36 13h10M7 13v5M41 13v5') + p('M18 18h12v6H18z') + p('M24 24v5') + p('M18 29h12v11H18z') + p('M18 33h12'),
  // ROV frame with thrusters, a camera and its tether, over water.
  'underwater-robots': p('M12 14h24a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V16a2 2 0 0 1 2-2z') + p('M38 18a4 4 0 0 1 0 8') + p('M4 18h6M4 26h6M20 10h8M24 10v4') + p('M15 14c-2-4 1-6-1-10') + p('M4 40c3-2 6-2 9 0s6 2 9 0 6-2 9 0 6 2 9 0'),
});

export const CATEGORY_ICONS = Object.freeze({
  // A humanoid figure.
  humanoids: c(24, 8, 4) + p('M18 15h12a2 2 0 0 1 2 2v12H16V17a2 2 0 0 1 2-2z') + p('M16 18l-5 12M32 18l5 12M20 29v14M28 29v14'),
  // A factory: where robots are deployed.
  deployments: p('M4 42V22l10 6v-6l10 6v-6l10 6V8h8v34z') + p('M10 35h5M20 35h5M30 35h4') + p('M2 42h44'),
  // A gear: the parts robots are built from.
  components: gear,
  // A network of providers.
  integrators: c(10, 12, 4) + c(38, 12, 4) + c(24, 38, 4) + c(24, 22, 3) + p('M13 14.5l8.5 5.5M35 14.5l-8.5 5.5M24 25v9M14 12h20M12.5 15.5l9.5 19M35.5 15.5l-9.5 19'),
  // Code brackets.
  software: p('M16 14L6 24l10 10M32 14l10 10-10 10M27 9l-6 30'),
  // A wireframe cube: simulated physics.
  simulators: p('M24 6l16 9v18l-16 9-16-9V15z') + p('M8 15l16 9 16-9M24 24v18'),
  // A data cylinder.
  datasets: p('M8 12c0-3 7-5 16-5s16 2 16 5-7 5-16 5-16-2-16-5z') + p('M8 12v24c0 3 7 5 16 5s16-2 16-5V12') + p('M8 24c0 3 7 5 16 5s16-2 16-5'),
  // A checklist on a clipboard: an evaluation protocol.
  benchmarks: p('M13 9h22v33H13z') + p('M19 6h10v5H19z') + p('M17 19l2 2 4-4M27 19h5M17 29l2 2 4-4M27 29h5'),
  // A rising line on axes.
  investment: p('M6 6v36h36') + p('M12 32l8-8 6 6 12-14') + p('M32 16h6v6'),
  // A boxy wheeled robot with an antenna: robots other than humanoids.
  'other-robots': c(24, 8, 2) + p('M24 10v5') + p('M12 15h24a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V17a2 2 0 0 1 2-2z') + c(18, 23, 2.5) + c(30, 23, 2.5) + p('M19 29h10') + c(16, 40, 3) + c(32, 40, 3),
  // A report page with text lines.
  reports: p('M12 5h18l8 8v30H12z') + p('M30 5v8h8') + p('M17 21h16M17 27h16M17 33h10'),
});

const pick = (table, kind) => (id, opts) => {
  if (!Object.prototype.hasOwnProperty.call(table, id)) throw new Error(`No ${kind} icon for "${id}": add one to tools/icons.mjs`);
  return svg(table[id], opts);
};
export const taskIcon = pick(TASK_ICONS, 'task');
export const familyIcon = pick(FAMILY_ICONS, 'family');
export const categoryIcon = pick(CATEGORY_ICONS, 'category');
