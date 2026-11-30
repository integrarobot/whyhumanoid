#!/usr/bin/env python3
"""Record a fixed rigid-body contact experiment with the Newton XPBD solver."""

import argparse
import importlib.metadata
import json
import math
import os
from pathlib import Path
import platform
import tempfile

import warp as wp

wp.config.kernel_cache_dir = os.environ.get(
    "WH_NEWTON_CACHE_DIR", str(Path(tempfile.gettempdir()) / "whyhumanoid-newton")
)
wp.config.quiet = True

import newton


PRESETS = {"slick": 0.05, "low": 0.25, "medium": 0.55, "high": 1.00}
HALF_EXTENTS_M = (0.20, 0.14, 0.12)
START_M = (0.0, 0.0, 0.47)
START_VELOCITY_MPS = (2.5, 0.0, 0.0)
GRAVITY_MPS2 = -9.81
MASS_KG = 1.0
SAMPLE_HZ = 60
SUBSTEPS = 4
DURATION_S = 3
ITERATIONS = 8


def sample(time_s, state, contact_count):
    pose = state.body_q.numpy()[0]
    velocity = state.body_qd.numpy()[0]
    return {
        "timeS": round(time_s, 6),
        "positionM": [round(float(value), 7) for value in pose[:3]],
        "orientationXyzw": [round(float(value), 7) for value in pose[3:]],
        "linearVelocityMps": [round(float(value), 7) for value in velocity[:3]],
        "contacts": contact_count,
    }


def run(preset):
    friction = PRESETS[preset]
    builder = newton.ModelBuilder(up_axis=newton.Axis.Z, gravity=GRAVITY_MPS2)
    volume_m3 = math.prod(2 * extent for extent in HALF_EXTENTS_M)
    builder.add_ground_plane(cfg=newton.ModelBuilder.ShapeConfig(mu=friction))
    body = builder.add_body(
        xform=wp.transform(wp.vec3(*START_M), wp.quat_identity()),
        label="contact-block",
    )
    builder.add_shape_box(
        body,
        hx=HALF_EXTENTS_M[0],
        hy=HALF_EXTENTS_M[1],
        hz=HALF_EXTENTS_M[2],
        cfg=newton.ModelBuilder.ShapeConfig(density=MASS_KG / volume_m3, mu=friction),
    )
    model = builder.finalize(device="cpu")
    state, next_state = model.state(), model.state()
    state.body_qd.assign(
        wp.array([(*START_VELOCITY_MPS, 0, 0, 0)], dtype=wp.spatial_vector, device="cpu")
    )
    control = model.control()
    collision_pipeline = newton.CollisionPipeline(model)
    contacts = collision_pipeline.contacts()
    solver = newton.solvers.SolverXPBD(model, iterations=ITERATIONS)

    frames = [sample(0, state, 0)]
    for frame_number in range(1, SAMPLE_HZ * DURATION_S + 1):
        for _ in range(SUBSTEPS):
            state.clear_forces()
            collision_pipeline.collide(state, contacts)
            solver.step(state, next_state, control, contacts, 1 / (SAMPLE_HZ * SUBSTEPS))
            state, next_state = next_state, state
        frames.append(
            sample(frame_number / SAMPLE_HZ, state, int(contacts.rigid_contact_count.numpy()[0]))
        )

    first_contact = next((frame["timeS"] for frame in frames if frame["contacts"]), None)
    if first_contact is None:
        raise RuntimeError("Rigid-body contact never occurred")
    return {
        "id": preset,
        "friction": friction,
        "summary": {
            "firstSampleWithContactS": first_contact,
            "finalTravelM": frames[-1]["positionM"][0],
            "finalSpeedMps": round(math.hypot(*frames[-1]["linearVelocityMps"]), 7),
            "peakContactCount": max(frame["contacts"] for frame in frames),
        },
        "frames": frames,
    }


def capture(presets):
    with wp.ScopedDevice("cpu"):
        runs = [run(preset) for preset in presets]
    return {
        "schemaVersion": 1,
        "experiment": "contact-friction",
        "engine": {
            "id": "newton",
            "version": importlib.metadata.version("newton"),
            "warpVersion": importlib.metadata.version("warp-lang"),
            "solver": "XPBD",
            "device": "cpu",
            "platform": f"{platform.system()} {platform.machine()}",
        },
        "setup": {
            "upAxis": "z",
            "gravityMps2": GRAVITY_MPS2,
            "massKg": MASS_KG,
            "halfExtentsM": HALF_EXTENTS_M,
            "startPositionM": START_M,
            "startVelocityMps": START_VELOCITY_MPS,
            "sampleHz": SAMPLE_HZ,
            "substeps": SUBSTEPS,
            "durationS": DURATION_S,
            "solverIterations": ITERATIONS,
            "contacts": "Candidate rigid contacts at the start of the last substep before each frame sample.",
        },
        "runs": runs,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preset", choices=[*PRESETS, "all"], default="all")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    presets = PRESETS if args.preset == "all" else [args.preset]
    payload = json.dumps(capture(presets), allow_nan=False, separators=(",", ":")) + "\n"
    if args.output:
        args.output.write_text(payload, encoding="utf-8")
    else:
        print(payload, end="")


if __name__ == "__main__":
    main()
