"""Scripted robosuite Lift runs recorded for whyhumanoid Simulators.

Reproduce:
    python -m venv venv && . venv/bin/activate
    pip install "mujoco==3.3.0" "robosuite==1.5.2"
    MUJOCO_GL=disable python lift_scripted.py --out lift-runs.json

Each run uses robosuite's Lift task with the Panda arm, the default composite
controller (operational-space arm control, OSC_POSE, plus a simple gripper) at
20 Hz and a fixed horizon. The policy is a hand-written proportional script, not
a learned policy. Only the listed inputs change between runs: the reset seed,
passed to suite.make, which sets the randomised cube placement, and the grasp height offset.
"""
import argparse, json, platform, sys
import numpy as np
import mujoco
import robosuite as suite

PRESETS = [
    {"id": "seed-1-nominal", "seed": 1, "grasp_offset_m": 0.0},
    {"id": "seed-2-nominal", "seed": 2, "grasp_offset_m": 0.0},
    {"id": "seed-3-nominal", "seed": 3, "grasp_offset_m": 0.0},
    {"id": "seed-1-high-grasp", "seed": 1, "grasp_offset_m": 0.05},
    {"id": "seed-2-high-grasp", "seed": 2, "grasp_offset_m": 0.05},
    {"id": "seed-3-high-grasp", "seed": 3, "grasp_offset_m": 0.05},
]
HORIZON = 160
GAIN = 8.0  # proportional gain from position error (m) to normalised OSC delta


def phase_target(phase, cube, offset):
    above = cube + np.array([0.0, 0.0, 0.10])
    grasp = cube + np.array([0.0, 0.0, offset])
    if phase == "approach":
        return above, -1.0
    if phase == "descend":
        return grasp, -1.0
    if phase == "close":
        return grasp, 1.0
    return grasp + np.array([0.0, 0.0, 0.20]), 1.0


def run(preset):
    env = suite.make("Lift", robots="Panda", has_renderer=False, has_offscreen_renderer=False,
                     use_camera_obs=False, control_freq=20, horizon=HORIZON, reward_shaping=True,
                     seed=preset["seed"])
    obs = env.reset()
    cube0 = obs["cube_pos"].copy()
    phase, phase_steps, frames, success_step = "approach", 0, [], None
    for step in range(HORIZON):
        eef = obs["robot0_eef_pos"]
        target, grip = phase_target(phase, cube0, preset["grasp_offset_m"])
        error = target - eef
        action = np.zeros(env.action_dim)
        action[:3] = np.clip(GAIN * error, -1.0, 1.0)
        action[-1] = grip
        obs, reward, done, _ = env.step(action)
        phase_steps += 1
        if phase == "approach" and (np.linalg.norm(error) < 0.01 or phase_steps > 40):
            phase, phase_steps = "descend", 0
        elif phase == "descend" and (np.linalg.norm(error) < 0.008 or phase_steps > 40):
            phase, phase_steps = "close", 0
        elif phase == "close" and phase_steps >= 15:
            phase, phase_steps = "lift", 0
        ok = bool(env._check_success())
        if ok and success_step is None:
            success_step = step
        frames.append({
            "t": round((step + 1) / 20, 3),
            "phase": phase,
            "eef": [round(float(v), 4) for v in obs["robot0_eef_pos"]],
            "cube": [round(float(v), 4) for v in obs["cube_pos"]],
            "gripper": [round(float(v), 4) for v in obs["robot0_gripper_qpos"]],
            "reward": round(float(reward), 4),
            "success": ok,
        })
        if done:
            break
    table_z = float(env.model.mujoco_arena.table_offset[2])
    env.close()
    return {
        **preset,
        "initialCube": [round(float(v), 4) for v in cube0],
        "tableTopZ": round(table_z, 4),
        "steps": len(frames),
        "successStep": success_step,
        "succeeded": success_step is not None,
        "successAtEnd": frames[-1]["success"],
        "successFrames": sum(f["success"] for f in frames),
        "finalCubeLiftM": round(frames[-1]["cube"][2] - float(cube0[2]), 4),
        "frames": frames,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="lift-runs.json")
    args = parser.parse_args()
    runs = [run(p) for p in PRESETS]
    out = {
        "schemaVersion": 1,
        "producer": {"project": "robosuite", "version": suite.__version__, "physics": "MuJoCo",
                     "mujocoVersion": mujoco.__version__, "python": sys.version.split()[0],
                     "platform": f"{platform.system()} {platform.machine()}"},
        "task": "Lift", "robot": "Panda", "controller": "robosuite default Panda composite controller: OSC_POSE arm, simple gripper",
        "controlFrequencyHz": 20, "horizon": HORIZON,
        "policy": f"Hand-written proportional script, gain {GAIN}: approach 10 cm above the cube, descend to grasp height plus offset, close for 15 steps, lift 20 cm",
        "success": "robosuite Lift success check: cube height more than 4 cm above the table",
        "successFields": "successStep is the first step the check passed; successAtEnd is the check at the last step; successFrames counts steps where it passed",
        "runs": runs,
    }
    with open(args.out, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    for r in runs:
        print(r["id"], "succeeded" if r["succeeded"] else "failed", r["successStep"], r["finalCubeLiftM"])


if __name__ == "__main__":
    main()
