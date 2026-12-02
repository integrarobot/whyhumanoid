#!/usr/bin/env python3
"""Record the guided task laboratory's object experiments using native PyBullet.

No humanoid dynamics or learned policy is simulated. The reference geometry, masses,
trajectory and bounded Cartesian coupling are translated from task-lab-core.js.
Bullet-specific contact and joint-inertia differences are explicit in every record.
Run with an isolated Python environment containing pybullet==3.2.7.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
from importlib.metadata import version
import json
import math
from pathlib import Path
import platform
import sys

DT = 0.002
DEFAULTS = {"mass": 2.0, "friction": 0.6, "distance": 1.5, "offset": -0.35, "speed": 0.4, "grip": 90.0}
LIMITS = {"mass": (0.5, 12), "friction": (0.05, 1.5), "distance": (0.6, 3), "offset": (-0.6, 0.6), "speed": (0.15, 0.8), "grip": (30, 180)}
PHASES = {
    "transport": ["Plan route", "Prepare tow", "Take up load", "Walk and pull", "Settle and check"],
    "pickup": ["Locate target", "Approach", "Lower and reach", "Grip and lift", "Hold and check"],
}
REFERENCE = Path(__file__).resolve().parents[3] / "simulators/assets/task-lab-core.js"


def parameters(task: str, values: dict | None = None) -> dict:
    if task not in PHASES:
        raise ValueError("Unsupported task")
    result = {"task": task}
    for key, default in DEFAULTS.items():
        number = float((values or {}).get(key, default))
        low, high = LIMITS[key]
        if not math.isfinite(number) or not low <= number <= high:
            raise ValueError(f"Invalid {key}")
        result[key] = number
    return result


def clamp(value: float, low: float = 0.0, high: float = 1.0) -> float:
    return max(low, min(high, value))


def smooth(value: float) -> float:
    t = clamp(value)
    return t * t * (3 - 2 * t)


def mix(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def task_timing(p: dict) -> dict:
    walk = (p["distance"] if p["task"] == "transport" else max(0.15, p["distance"] - 0.35)) / p["speed"]
    bounds = ([0, 0.5, 1.1, 1.6, 1.6 + walk, 2.6 + walk] if p["task"] == "transport"
              else [0, 0.5, 0.5 + walk, 1.7 + walk, 3.3 + walk, 4.3 + walk])
    return {"bounds": bounds, "duration": bounds[-1], "walk": walk}


def task_pose(p: dict, seconds: float) -> dict:
    timing = task_timing(p)
    b = timing["bounds"]
    t = clamp(seconds, 0, timing["duration"])
    phase = next((i - 1 for i, end in enumerate(b) if i > 0 and t < end), 4)
    crouch = 0.0
    if p["task"] == "transport":
        x = p["distance"] * smooth((t - b[3]) / (b[4] - b[3]))
        hand = [x - mix(0, 0.23, smooth((t - b[1]) / 0.6)), mix(-0.32, p["offset"], smooth((t - b[1]) / 0.6)), 0.91]
        walking = b[3] < t < b[4]
    else:
        x = (p["distance"] - 0.35) * smooth((t - b[1]) / (b[2] - b[1]))
        down = smooth((t - b[2]) / (b[3] - b[2]))
        up = smooth((t - b[3] - 0.15) / (b[4] - b[3] - 0.15))
        crouch = down * (1 - up)
        reach = [p["distance"], p["offset"], mix(0.105, 0.96, up)]
        hand = [mix(x + 0.12, reach[0], down), mix(-0.32, reach[1], down), mix(0.91, reach[2], down)]
        walking = b[1] < t < b[2]
    return {"t": t, "phase": phase, "label": PHASES[p["task"]][phase], "position": [x, 0, 0],
            "crouch": crouch, "hand": hand, "walk": math.sin(t * p["speed"] * 13) * 0.28 if walking else 0,
            "coupled": t >= (b[2] if p["task"] == "transport" else b[3]), "complete": t >= timing["duration"]}


def coupling(p: dict, pose: dict, position: tuple, velocity: tuple, latched: bool) -> tuple[bool, list[float]]:
    desired = [pose["position"][0] - 0.58, p["offset"], 0.36] if p["task"] == "transport" else pose["hand"]
    error = [desired[i] - position[i] for i in range(3)]
    if pose["coupled"] and (p["task"] == "transport" or math.hypot(*error) < 0.16):
        latched = True
    if not latched:
        return False, [0.0, 0.0, 0.0]
    kp, kd = (100, 16) if p["task"] == "transport" else (220, 20)
    force = [kp * error[i] - kd * velocity[i] + (p["mass"] * 9.81 if i == 2 else 0) for i in range(3)]
    if p["task"] == "transport":
        force[2] = 0.0
    factor = min(1.0, p["grip"] / max(math.hypot(*force), 1e-8))
    return latched, [value * factor for value in force]


def geometry(p: dict) -> dict:
    return ({"baseHalfExtentsM": [0.14, 0.18, 0.28], "baseMassKg": p["mass"] - 0.12,
             "initialPositionM": [-0.58, p["offset"], 0.36], "wheelRadiusM": 0.06, "wheelHalfLengthM": 0.022,
             "wheelMassKg": 0.03, "wheelJointAxis": [0, 1, 0], "wheelJointDampingNms": 0.001,
             "wheelOffsetsM": [[x, y, -0.30] for x in [-0.11, 0.11] for y in [-0.15, 0.15]]}
            if p["task"] == "transport" else
            {"baseHalfExtentsM": [0.09, 0.09, 0.09], "baseMassKg": p["mass"],
             "initialPositionM": [p["distance"], p["offset"], 0.095], "wheelOffsetsM": []})


def create_scene(pb, p: dict) -> tuple[int, int, dict]:
    client = pb.connect(pb.DIRECT)
    if client < 0:
        raise RuntimeError("PyBullet DIRECT connection failed")
    pb.setGravity(0, 0, -9.81, physicsClientId=client)
    pb.setTimeStep(DT, physicsClientId=client)
    pb.setPhysicsEngineParameter(numSolverIterations=60, fixedTimeStep=DT, numSubSteps=0,
                                deterministicOverlappingPairs=1, physicsClientId=client)
    floor_shape = pb.createCollisionShape(pb.GEOM_PLANE, planeNormal=[0, 0, 1], physicsClientId=client)
    floor = pb.createMultiBody(baseMass=0, baseCollisionShapeIndex=floor_shape, physicsClientId=client)
    spec = geometry(p)
    box = pb.createCollisionShape(pb.GEOM_BOX, halfExtents=spec["baseHalfExtentsM"], physicsClientId=client)
    kwargs = {}
    if p["task"] == "transport":
        wheel = pb.createCollisionShape(pb.GEOM_CYLINDER, radius=0.06, height=0.044,
                                       collisionFrameOrientation=pb.getQuaternionFromEuler([math.pi / 2, 0, 0]), physicsClientId=client)
        kwargs = dict(linkMasses=[0.03] * 4, linkCollisionShapeIndices=[wheel] * 4,
                      linkVisualShapeIndices=[-1] * 4, linkPositions=spec["wheelOffsetsM"],
                      linkOrientations=[[0, 0, 0, 1]] * 4, linkInertialFramePositions=[[0, 0, 0]] * 4,
                      linkInertialFrameOrientations=[[0, 0, 0, 1]] * 4,
                      linkParentIndices=[0] * 4, linkJointTypes=[pb.JOINT_REVOLUTE] * 4,
                      linkJointAxis=[[0, 1, 0]] * 4)
    body = pb.createMultiBody(baseMass=spec["baseMassKg"], baseCollisionShapeIndex=box,
                              basePosition=spec["initialPositionM"], baseOrientation=[0, 0, 0, 1],
                              baseInertialFramePosition=[0, 0, 0], baseInertialFrameOrientation=[0, 0, 0, 1],
                              physicsClientId=client, **kwargs)
    # Bullet multiplies the two bodies' lateral friction values. sqrt(mu) on each
    # surface makes the pair's effective Coulomb coefficient equal to MuJoCo's mu.
    surface_friction = math.sqrt(p["friction"])
    for obj, links in [(floor, [-1]), (body, list(range(-1, pb.getNumJoints(body, physicsClientId=client))))]:
        for link in links:
            pb.changeDynamics(obj, link, lateralFriction=surface_friction, spinningFriction=0,
                              rollingFriction=0, restitution=0, linearDamping=0, angularDamping=0,
                              collisionMargin=0, physicsClientId=client)
    half = spec["baseHalfExtentsM"]
    m = spec["baseMassKg"]
    inertia = [m / 3 * (half[1] ** 2 + half[2] ** 2), m / 3 * (half[0] ** 2 + half[2] ** 2), m / 3 * (half[0] ** 2 + half[1] ** 2)]
    pb.changeDynamics(body, -1, localInertiaDiagonal=inertia, physicsClientId=client)
    for j in range(pb.getNumJoints(body, physicsClientId=client)):
        radial = 0.03 / 12 * (3 * 0.06 ** 2 + 0.044 ** 2)
        axial = 0.03 * 0.06 ** 2 / 2
        pb.changeDynamics(body, j, localInertiaDiagonal=[radial, axial, radial], jointDamping=0, physicsClientId=client)
        pb.setJointMotorControl2(body, j, pb.VELOCITY_CONTROL, targetVelocity=0, force=0, physicsClientId=client)
    pb.performCollisionDetection(physicsClientId=client)
    return client, body, spec


def record_run(task: str, heavy: bool = False) -> dict:
    # This recipe is itself named pybullet.py. Do not let its directory shadow
    # the installed extension when the recipe is launched as a script.
    original_path = sys.path[:]
    sys.path = [entry for entry in sys.path if Path(entry or ".").resolve() != Path(__file__).resolve().parent]
    try:
        import pybullet as pb
    finally:
        sys.path = original_path

    p = parameters(task, {"mass": 12, "grip": 30} if heavy else {})
    client, body, spec = create_scene(pb, p)
    native_model = {
        "linkMassesKg": [pb.getDynamicsInfo(body, i, physicsClientId=client)[0]
                         for i in range(-1, pb.getNumJoints(body, physicsClientId=client))],
        "baseCollisionDimensionsM": list(pb.getCollisionShapeData(body, -1, physicsClientId=client)[0][3]),
        "wheelJoints": [{"axis": list(pb.getJointInfo(body, i, physicsClientId=client)[13]),
                         "parentOriginM": list(pb.getJointInfo(body, i, physicsClientId=client)[14]),
                         "cylinderDimensions": list(pb.getCollisionShapeData(body, i, physicsClientId=client)[0][3]),
                         "collisionQuaternionXyzw": list(pb.getCollisionShapeData(body, i, physicsClientId=client)[0][6])}
                        for i in range(pb.getNumJoints(body, physicsClientId=client))],
    }
    if not math.isclose(sum(native_model["linkMassesKg"]), p["mass"], rel_tol=1e-12):
        pb.disconnect(physicsClientId=client)
        raise RuntimeError("Native model mass does not match the task input")
    frames = []
    coupled = False
    force = [0.0, 0.0, 0.0]

    def sample(step):
        position, quaternion = pb.getBasePositionAndOrientation(body, physicsClientId=client)
        velocity, _ = pb.getBaseVelocity(body, physicsClientId=client)
        values = [*position, *quaternion, *velocity, *force]
        if not all(math.isfinite(x) for x in values) or max(abs(x) for x in position) > 50:
            raise RuntimeError("Non-finite or unstable native task")
        return {"t": round(step * DT, 9), "position": list(position), "quaternionXyzw": list(quaternion),
                "wheelAngles": [pb.getJointState(body, j, physicsClientId=client)[0] for j in range(pb.getNumJoints(body, physicsClientId=client))],
                "speed": math.hypot(*velocity), "linearVelocity": list(velocity), "contacts": len(pb.getContactPoints(bodyA=body, physicsClientId=client)),
                "couplingForce": force.copy(), "forceN": math.hypot(*force), "coupled": coupled}

    try:
        frames.append(sample(0))
        for step in range(1, math.ceil(task_timing(p)["duration"] / DT) + 1):
            pose = task_pose(p, (step - 1) * DT)
            pos, _ = pb.getBasePositionAndOrientation(body, physicsClientId=client)
            velocity, _ = pb.getBaseVelocity(body, physicsClientId=client)
            coupled, force = coupling(p, pose, pos, velocity, coupled)
            pb.applyExternalForce(body, -1, forceObj=force, posObj=pos, flags=pb.WORLD_FRAME, physicsClientId=client)
            for j in range(pb.getNumJoints(body, physicsClientId=client)):
                speed = pb.getJointState(body, j, physicsClientId=client)[1]
                pb.setJointMotorControl2(body, j, pb.TORQUE_CONTROL, force=-0.001 * speed, physicsClientId=client)
            pb.stepSimulation(physicsClientId=client)
            frames.append(sample(step))
    finally:
        pb.disconnect(physicsClientId=client)
    return {
        "id": f"{task}-{'heavy-weak' if heavy else 'default'}",
        "label": "Heavy load / weak coupling" if heavy else "Default conditions",
        "schemaVersion": 1, "laboratoryVersion": "1.0.0", "scene": f"guided-{task}-v1",
        "recordedAt": datetime.now(timezone.utc).isoformat(),
        "engine": {"id": "pybullet", "name": "PyBullet / Bullet", "version": version("pybullet"),
                   "runtime": "Recorded native CPU run", "apiVersion": pb.getAPIVersion(),
                   "solver": "PyBullet default multibody dynamics and sequential-impulse constraints",
                   "device": "CPU", "platform": f"{platform.system()} {platform.machine()}", "pythonVersion": platform.python_version()},
        "parameters": p, "timestep": DT, "sampleInterval": DT,
        "reference": {"path": "simulators/assets/task-lab-core.js", "sha256": hashlib.sha256(REFERENCE.read_bytes()).hexdigest()},
        "recipe": {"path": "ops/simulators/tasks/pybullet.py", "sha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest()},
        "geometry": spec, "nativeModel": native_model,
        "contactSettings": {"effectivePairSlidingFriction": p["friction"], "perSurfaceBulletFriction": math.sqrt(p["friction"]),
                            "frictionCombination": "Product of the two surface coefficients", "rollingFriction": 0,
                            "spinningFriction": 0, "restitution": 0, "collisionMargin": 0, "solverIterations": 60},
        "method": {"robot": "Prescribed path and illustrative joint motion; no robot dynamics or balance controller.",
                   "transport": "Dynamic four-wheel suitcase; bounded compliant horizontal tow on its base centre of mass, without handle torque.",
                   "pickup": "Dynamic cube; bounded three-axis hand coupling, latched only after the guided hand is within 16 cm. No finger-contact model.",
                   "modelSelection": "Visual geometry only; identical demonstration dynamics for every selected appearance.",
                   "balance": "Illustrative support guide only; dynamic balance is not solved.",
                   "nativeDifferences": ["Same primitive dimensions, link masses, joint axes, path and force law as the reference; this is not a bit-identical model or solver.",
                                         "MuJoCo hinge armature 0.001 kg m^2 has no directly equivalent Bullet setting here and is omitted; viscous hinge damping 0.001 N m s is applied explicitly.",
                                         "Bullet contact ERP/CFM and constraint solving are not MuJoCo solref or implicitfast; solver iteration counts do not equate convergence.",
                                         "Bullet uses multiplied surface friction, so each surface receives sqrt(mu) to preserve the nominal pair coefficient.",
                                         "Contact counts are Bullet contact-manifold points, not MuJoCo's contact counter; counts cannot be ranked as quality."]},
        "units": {"time": "s", "position": "m", "force": "N", "speed": "m/s", "wheelAngles": "rad"},
        "summary": {"samples": len(frames), "durationS": frames[-1]["t"], "finalPositionM": frames[-1]["position"],
                    "peakForceN": max(f["forceN"] for f in frames), "everCoupled": any(f["coupled"] for f in frames),
                    "peakContactPoints": max(f["contacts"] for f in frames)},
        "frames": frames,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--pose-fixture", type=Path, help="Evaluate task_pose for a JSON array of {parameters,t}; no engine required")
    args = parser.parse_args()
    if args.pose_fixture:
        cases = json.loads(args.pose_fixture.read_text())
        print(json.dumps([task_pose(parameters(x["parameters"]["task"], x["parameters"]), x["t"]) for x in cases], allow_nan=False))
        return
    runs = [record_run(task, heavy) for task in PHASES for heavy in [False, True]]
    bundle = {"schemaVersion": 1, "recordedAt": datetime.now(timezone.utc).isoformat(),
              "engine": runs[0]["engine"], "runs": runs}
    payload = json.dumps(bundle, allow_nan=False, separators=(",", ":")) + "\n"
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(payload)
    else:
        print(payload, end="")
    for r in runs:
        print(json.dumps({"id": r["id"], **r["summary"]}), file=sys.stderr)


if __name__ == "__main__":
    main()
