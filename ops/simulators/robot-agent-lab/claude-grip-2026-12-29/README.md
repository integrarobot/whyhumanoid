# Claude on a new hidden grip case, 29 December 2026

One episode driven by Claude (Claude Code session, 29 December 2026) through the offline bridge, one observation at a time. Recorded as `model-live`, identity self-reported.

## Files

- `bridge-input.jsonl`: the five messages Claude sent, in order (start, three actions, finish).
- `bridge-output.jsonl`: the five bridge responses, in order. The first four carry no friction, seed or task id; the fifth is the finished episode with the reveal.
- `episode.json`: the episode the bridge wrote. The same file is `simulators/assets/robot-agent-lab/fixtures/grip-claude-bridge.json`, which the lab shows under Watch an agent.

## What happened

| Attempt | Force per jaw | Minimum lift, final 0.5 s | Peak lift | Verdict |
|---|---|---|---|---|
| 1 | 12 N | −0.069 mm | 0.000 mm | not held |
| 2 | 16 N | 168.936 mm | 168.948 mm | held |
| 3 | 15 N | −0.069 mm | 0.300 mm | not held |

Revealed at finish: friction 0.16 on the cube and both pads, seed 2772411265, mass 0.500 kg, offset 0 mm. Lowest successful force tried: 16 N. Wall time 44.1 s, including the time between messages; engine wall time 305 ms; 9 s simulated.

After the episode, and separately from it, a full 1 to 16 N sweep of the revealed case found that only 16 N holds. That sweep was not available during the episode.

## Reproduce

```
node --no-warnings tools/robot-agent-bridge.mjs verify ops/simulators/robot-agent-lab/claude-grip-2026-12-29/episode.json
node --no-warnings tools/robot-agent-lab.mjs sweep --mass 0.5 --friction 0.16 --offset 0
```

The first recomputes all three attempts with the pinned engine and compares measurements and verdicts. The second is the post-hoc sweep.

## Assistance and isolation limits

- Claude wrote the bridge, the task adapter and the friction sampler in the same session, so it knew the sampler's range (0.10 to 0.60) and the reference sweep (12 to 16 N hold at friction 0.23, mass 0.500 kg). Both shaped the first decision.
- During the episode Claude read only the latest bridge response after each message, and did not read the seed, the friction or a sweep. The bridge held them in process memory and printed them only at finish.
- Nothing enforced that separation. The process ran in the same container with the same permissions, so Claude could have read process state or recomputed the sampler. This episode is a self-reported local run, not an isolated or independently supervised evaluation.
- No prompt, reasoning, credential or personal data is recorded: only actions, observations, measurements, verdicts and timings. No model endpoint was called by the bridge; the decisions came from the session driving it.
- One case and one episode. It says nothing about how often this choice sequence works on other cases.
