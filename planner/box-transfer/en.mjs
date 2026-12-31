export const en = Object.freeze({
  "cases": [
    "Manual cart",
    "Direct route",
    "Detour",
    "Blocked path"
  ],
  "incomplete": "Incomplete scene",
  "range": "Input out of range",
  "cycleRange": "Each cycle must take 1 to 600 seconds.",
  "balance": "Unit balance error",
  "timeError": "Inconsistent station times",
  "rule": "Transfer rounded up to whole seconds. Synthetic arrival and incident rates.",
  "rangeInput": "Station offset or scenario out of range",
  "axes": "x across, y depth, z height. Metres and seconds.",
  "assumption": "Ideal suction grip, fixed orientation, known synthetic geometry",
  "baseline": "Reference",
  "manualStart": "Assumed manual transfer starts",
  "manualEnd": "Assumed transfer ends",
  "axis": "Only one axis may move at a time.",
  "reach": "Outside travel limits",
  "obstacle": "Obstacle in swept volume",
  "approach": "Approach",
  "grip": "Grip",
  "lift": "Lift",
  "clear": "Move clear",
  "carry": "Transfer",
  "align": "Align",
  "place": "Place",
  "release": "Release",
  "withdraw": "Withdraw",
  "exit": "Move away",
  "back": "Return",
  "centre": "Centre",
  "rejected": "Rejected",
  "noRoute": "No feasible route. Do not start.",
  "ok": "Feasible in model",
  "done": "Tool back home, box at B",
  "complete": "Cycle complete",
  "fallback": "WebGL 2 unavailable. The event list, comparison and JSON export still work.",
  "sim": " s simulated",
  "idle": "No motion",
  "duration": " s playback",
  "play": "Play",
  "pause": "Pause",
  "cycle": " s per cycle",
  "reject": "Motion rejected",
  "cart": "Manual cart",
  "detour": "The barrier blocks the direct path. Both detours take the same time. The model selects the front route.",
  "direct": "The direct route clears the barrier within the assumed travel limits.",
  "outOfReach": "Station B is outside the gantry’s travel limits. Move it back to +0.35 m or less.",
  "stay": "All three routes fail. The box stays at A.",
  "reference": "The cart stays still in this view. The assumed 18 seconds per box has no measured return time.",
  "distance": "A to B \u00b7 ",
  "size": " m \u00b7 Box 48 \u00d7 36 \u00d7 30 cm",
  "straight": "Straight",
  "front": "Front",
  "rear": "Rear",
  "none": "No robot",
  "assumed": "Assumed",
  "one": "1 box at B",
  "zero": "0 \u00b7 stopped"
})

// Compare accepted output over the same hour. A rejected path has no denominator.
export function compareOutput(manual, route) {
  if (route == null) return null
  return {
    belowManualPct: 100 * (manual - route) / manual,
    increaseToMatchPct: route > 0 ? 100 * (manual - route) / route : null
  }
}

export function outputText(name, good, gap) {
  if (!gap) return name + ' · Route rejected. No output estimate.'
  const start = name + ' · ' + good + ' good boxes/h'
  if (gap.belowManualPct === 0) return start + ', matching the cart.'
  return start + ', ' + Math.round(gap.belowManualPct) + '% below the cart.' +
    (gap.increaseToMatchPct == null ? '' : ' Matching the cart would require ' +
      Math.round(gap.increaseToMatchPct) + '% more good boxes per hour on this route.')
}
