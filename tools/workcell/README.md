# Humanoid workcell planner

Original connector-potting layout study for Why Humanoid?. Version 1.0.0, 14 December 2026.

The reference task loads five pin connectors into a locating nest, takes a syringe, illustrates potting, returns the syringe and unloads the nest. A generic humanoid uses its right arm for loading and its left arm for dispensing and unloading. The source concept is [Ihor Beaver's planner demonstration](https://x.com/ihorbeaver/status/2131880879719157930), supplied by Javier as a local video. This package contains newly authored geometry and logic, not the reference author's source, robot assets or video. Announced future open-source availability is not treated as an existing licence.

## Open in Blender

Open `humanoid-workcell.blend` in Blender 5.2.5 LTS or a compatible later version. Press play on the timeline. Markers name the five phases; cameras provide overview and detail views. The scene includes packed brand graphics and fonts. It has no rigid-body simulation, learned controller or robot connection. Feet remain fixed.

The baseline Blender scene and browser use the same motion samples from `workcell-core.mjs`. Blender interpolates the 12 Hz samples linearly. Browser motion evaluates the same analytic paths at display time. Coordinates are metres, Z up; the GLB deliberately preserves this convention.

The web GLB references `brand.png` alongside it, so the existing site security policy can load the original logo from the same origin. Keep both files together. The Blender scene packs its image and fonts independently.

## Rebuild a changed layout

Use the browser's **Export layout & motion** button. Its JSON already contains the samples needed by the Blender builder:

```sh
blender --background --python build-workcell.py -- --plan whyhumanoid-workcell-plan.json --out rebuilt --brand brand.png --fonts fonts --render
```

To regenerate samples from edited, bounded settings using Node.js:

```sh
node export-plan.mjs whyhumanoid-workcell-plan.json > regenerated-plan.json
```

Without a layout argument, `export-plan.mjs` generates the compact baseline. Rendering is optional. The complete reference sequence is 46 seconds of illustrative choreography, not a measured or estimated industrial cycle time. Epoxy filling is a visual cue; flow, dosage and curing are not computed.

## What is checked

Analytic inverse kinematics preserves two link lengths of 0.35 m and 0.34 m per arm. The reach report samples wrist targets at 12 Hz and reports the largest geometric target error. Fixture rectangles are checked for plan-view overlap and tabletop overhang. Inputs are bounded and strictly numeric. Imports use only validated settings; motion samples and reported checks are recalculated. Unreachable connectors remain in their source seats instead of teleporting to the destination.

The checks do not model joint limits, hand orientation limits, whole-body or obstacle collision, singularity margins, payload, torque, cable routing, perception, grasp, contact, balance, process tolerances or safety. No commercial robot or real-robot compatibility is claimed. A real cell needs a reviewed hardware model, tooling and process tests, control integration and a risk assessment.

## Web integration

Route: `/simulators/labs/humanoid-workcell/`. The parent Simulators page links the layout planner separately from its physical labs. Blender is the scene authoring tool; Three.js renders the GLB and the browser recomputes geometric paths locally. Layout edits are not uploaded or persisted. Existing site analytics follow the website's privacy policy.

The `src/` files in this archive reproduce the web module and page source. Three.js and its GLTF loader are reused from the site's existing MIT-licensed vendor distribution and are not bundled here. Font licences accompany the fonts. The Why Humanoid? logo is a brand asset, not a replacement robot identity or a third-party mark.
