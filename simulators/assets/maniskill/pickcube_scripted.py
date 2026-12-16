"""Scripted ManiSkill PickCube runs recorded for whyhumanoid Simulators.

Reproduce (CPU, no NVIDIA GPU needed; SAPIEN still needs a Vulkan driver,
for example Mesa lavapipe on Linux):
    python3.11 -m venv venv && . venv/bin/activate
    pip install "mani_skill==3.0.1"
    python pickcube_scripted.py --out pickcube-runs.json

PickCube-v1 with the Panda arm, sim_backend physx_cpu, obs_mode state and
control_mode pd_ee_delta_pos. The policy is a hand-written proportional script,
not a learned policy. Only the reset seed (cube and goal placement) and the
grasp height offset change between runs. No ManiSkill asset is redistributed:
the output holds positions, gripper width and the task's own success flags.
"""
import argparse, json, platform, sys
import numpy as np
import gymnasium as gym
import mani_skill, mani_skill.envs  # noqa: F401  (registers the environments)
import sapien

PRESETS = [
    {"id": "seed-1-nominal", "seed": 1, "grasp_offset_m": 0.0},
    {"id": "seed-2-nominal", "seed": 2, "grasp_offset_m": 0.0},
    {"id": "seed-3-nominal", "seed": 3, "grasp_offset_m": 0.0},
    {"id": "seed-1-high-grasp", "seed": 1, "grasp_offset_m": 0.05},
    {"id": "seed-2-high-grasp", "seed": 2, "grasp_offset_m": 0.05},
    {"id": "seed-3-high-grasp", "seed": 3, "grasp_offset_m": 0.05},
]
HORIZON = 100
GAIN = 10.0


def vec(t):
    return [round(float(v), 4) for v in np.asarray(t).reshape(-1)[:3]]


def run(preset):
    env = gym.make("PickCube-v1", obs_mode="state", control_mode="pd_ee_delta_pos",
                   render_mode=None, sim_backend="physx_cpu", num_envs=1, max_episode_steps=HORIZON)
    env.reset(seed=preset["seed"])
    u = env.unwrapped
    cube0 = np.asarray(u.cube.pose.p).reshape(-1)[:3].copy()
    goal = np.asarray(u.goal_site.pose.p).reshape(-1)[:3].copy()
    phase, phase_steps, frames, success_step = "approach", 0, [], None
    for step in range(HORIZON):
        tcp = np.asarray(u.agent.tcp.pose.p).reshape(-1)[:3]
        grasp = cube0 + np.array([0, 0, preset["grasp_offset_m"]])
        target, grip = {"approach": (cube0 + np.array([0, 0, 0.08]), 1.0), "descend": (grasp, 1.0),
                        "close": (grasp, -1.0), "move": (goal, -1.0)}[phase]
        error = target - tcp
        action = np.concatenate([np.clip(GAIN * error, -1, 1), [grip]]).astype(np.float32)
        _, reward, _, _, info = env.step(action)
        phase_steps += 1
        if phase == "approach" and (np.linalg.norm(error) < 0.01 or phase_steps > 30):
            phase, phase_steps = "descend", 0
        elif phase == "descend" and (np.linalg.norm(error) < 0.006 or phase_steps > 30):
            phase, phase_steps = "close", 0
        elif phase == "close" and phase_steps >= 10:
            phase, phase_steps = "move", 0
        ok = bool(np.asarray(info["success"]).reshape(-1)[0])
        if ok and success_step is None:
            success_step = step
        frames.append({
            "t": round((step + 1) / u.control_freq, 3), "phase": phase,
            "eef": vec(u.agent.tcp.pose.p), "cube": vec(u.cube.pose.p),
            "gripper": [round(float(v), 4) for v in np.asarray(u.agent.robot.get_qpos()).reshape(-1)[-2:]],
            "reward": round(float(np.asarray(reward).reshape(-1)[0]), 4),
            "grasped": bool(np.asarray(info["is_grasped"]).reshape(-1)[0]),
            "success": ok,
        })
    env.close()
    return {**preset, "initialCube": vec(cube0), "goal": vec(goal), "tableTopZ": 0.0,
            "steps": len(frames), "successStep": success_step, "succeeded": success_step is not None,
            "successAtEnd": frames[-1]["success"], "successFrames": sum(f["success"] for f in frames),
            "goalAboveInitialCubeM": round(float(goal[2]) - float(cube0[2]), 4),
            "finalCubeLiftM": round(frames[-1]["cube"][2] - float(cube0[2]), 4), "frames": frames}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="pickcube-runs.json")
    args = parser.parse_args()
    runs = [run(p) for p in PRESETS]
    env = gym.make("PickCube-v1", obs_mode="state", control_mode="pd_ee_delta_pos", sim_backend="physx_cpu")
    freq = env.unwrapped.control_freq
    env.close()
    out = {
        "schemaVersion": 1,
        "producer": {"project": "ManiSkill", "version": mani_skill.__version__, "physics": "SAPIEN (PhysX CPU backend)",
                     "sapienVersion": sapien.__version__, "python": sys.version.split()[0],
                     "platform": f"{platform.system()} {platform.machine()}"},
        "task": "PickCube-v1", "robot": "Panda", "controller": "ManiSkill pd_ee_delta_pos (end-effector position deltas) and gripper",
        "controlFrequencyHz": freq, "horizon": HORIZON,
        "policy": f"Hand-written proportional script, gain {GAIN}: approach 8 cm above the cube, descend to grasp height plus offset, close for 10 steps, move to the goal",
        "success": "ManiSkill PickCube-v1 success: cube within 2.5 cm of the goal and the robot static. The goal height is sampled per seed, so a low goal needs only a small lift.",
        "successFields": "successStep is the first step the check passed; successAtEnd is the check at the last step; successFrames counts steps where it passed",
        "runs": runs,
    }
    with open(args.out, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    for r in runs:
        print(r["id"], "succeeded" if r["succeeded"] else "failed", r["successStep"], r["finalCubeLiftM"])


if __name__ == "__main__":
    main()
