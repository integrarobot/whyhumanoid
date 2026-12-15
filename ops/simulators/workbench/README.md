# Shared simulator workspace

Requested by Javier, 15 December 2026. Browser zoom: 100%. The G1 planner runs directly on `/simulators/`, before the actual Asimov lab. All existing catalogue entries and dedicated lab URLs remain available.

## Control contract

Every owned lab must register in `simulators/assets/simulator-workbench-profiles.js`. Dedicated lab generation uses `workbenchLabPages`; adding a page requires an adapter profile and tests. The adapter moves existing DOM controls, preserving their ids, listeners and engine selectors. A guard puts unmapped inputs into a More panel. No iframe, inline script, new CSP permission or physics substitution is involved.

The fixed shell contains camera controls, a scene, tabbed properties, transport and status. Common actions are Run/Pause, Step, Reset, playback rate and Export. A timeline is supplied when meaningful. Source actions remain connected but hidden behind their common equivalents. Unsupported controls are disabled and explained; a state forecast must never acquire pretend physical playback or 3D motion.

An optional `simulatorController` lives on the root, viewport or canvas. It supplies `ready` and `running` getters and applicable `play`, `pause`, `step`, `reset`, `setSpeed` and `getRecord` methods. Do not copy getter values into a static snapshot. A `simulatorCamera` supplies `fit`, `preset`, `getState`, optional `views` and `hint`. 2D charts expose pan/zoom and a Side projection only. Engine and recording adapters retain their documented step interval (Asimov: 20 ms, guided/physical tasks: 50 ms, others: one engine/solver/recorded step).

Mouse navigation: left drag orbit; Shift/right/middle drag pan; wheel zoom; two fingers pan/pinch; double-click fit. Flat projections use drag to pan. The palletizing flow lab uses the same shell with a 2D SVG process view, one-second model steps and explicitly invented timings; its default presentation advances one model second per 95 ms. Viewer-scoped shortcuts: Space Run/Pause, right arrow Step, R Reset, F Fit. Inputs and buttons retain normal keyboard operation. Tab controls use arrow keys/Home/End. Full screen expands the workspace within the browser viewport, with Escape, scroll locking and focus containment; it does not request an operating-system display change. An offscreen workspace pauses active playback.

Playback speed changes wall-clock scheduling only, never the source timestep, motor command magnitude, model dimensions, masses, limits, solver or trained policy. Native runtimes not hosted here keep their setup links and requirements. Recorded output remains recorded output; RWM remains a learned forecast. The catalogue review covers 21 profiles, not 21 executed native installations and not a market ranking.

## Layout acceptance

Desktop targets at 100%: 1280×720, 1366×768, 1440×900 and 1464×856 CSS pixels. The first workbench's bottom and every transport action must remain inside the visible window at initial load. Every primary input must be reachable through a tab without page scrolling. Long evidence, joint tables and files may scroll within their panel. Mobile layouts stack and allow page scrolling for legibility; use at least 34px tap targets.

## References and checks

- [MuJoCo viewer controls](https://mujoco.readthedocs.io/en/stable/programming/samples.html)
- [Isaac Sim interface](https://docs.isaacsim.omniverse.nvidia.com/latest/gui/reference_user_interface.html)
- [Gazebo Garden GUI](https://gazebosim.org/docs/garden/gui/)
- [CoppeliaSim execution and speed](https://manual.coppeliarobotics.com/simulation.html)

These references support common patterns, not identical shortcuts across products. See `catalogue-review-2026-12-15.json` for the full profile/source review.

Run `node --test tools/test-simulator-workbench.mjs tools/test-simulator-library.mjs tools/test-workcell.mjs tools/test-locomotion.mjs tools/test-locomotion-world.mjs`, `node tools/verify-locomotion.mjs`, the shared workbench browser verification, the page builder checks, public-data guard and CSP checks before publication. Verify all real local adapters, desktop bounds, keyboard/mouse, downloads and production independently of CI. Keep source mesh/policy receipts and all physical limitations intact.

The public physical lab uses `simulator-physical-lab.js` and `simulator-physical-viewport.js` as presentation adapters. The existing private Planner physical entrypoints, worker, engine assets and reviewed runtime identity remain unchanged. The public lab does not offer a live rate override; its fixed-step execution stays at the original rate.
