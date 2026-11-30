"""Shared geometry and result contract for the simulator contact experiment."""

import argparse
import json
import math
from pathlib import Path

DT = 0.002
GRAVITY = (0.0, 0.0, -9.81)
RAMP_SIZE = (3.0, 0.8, 0.1)
RAMP_CENTER = (0.0, 0.0, 1.1)
CUBE_SIZE = 0.12
CUBE_MASS = 0.2


def options(description):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--friction", type=float, default=0.25)
    parser.add_argument("--angle", type=float, default=20.0, help="Slope angle in degrees")
    parser.add_argument("--steps", type=int, default=600)
    parser.add_argument("--output", type=Path, help="Write JSON here instead of stdout")
    args = parser.parse_args()
    if not 0.01 <= args.friction <= 2.0:
        parser.error("friction must be between 0.01 and 2.0")
    if not 5.0 <= args.angle <= 35.0:
        parser.error("angle must be between 5 and 35 degrees")
    if not 1 <= args.steps <= 2000:
        parser.error("steps must be between 1 and 2000")
    return args


def initial_state(angle_degrees):
    angle = math.radians(angle_degrees)
    start_x = -0.9
    start_z = RAMP_SIZE[2] / 2.0 + CUBE_SIZE / 2.0 + 0.002
    return (
        (
            RAMP_CENTER[0] + start_x * math.cos(angle) + start_z * math.sin(angle),
            RAMP_CENTER[1],
            RAMP_CENTER[2] - start_x * math.sin(angle) + start_z * math.cos(angle),
        ),
        (math.cos(angle / 2.0), 0.0, math.sin(angle / 2.0), 0.0),
    )


def frame(step, position, quaternion):
    x, y, z = map(float, position)
    return {"t": step * DT, "x": x, "y": y, "z": z, "orientationWxyz": list(map(float, quaternion))}


def emit(args, engine, version, backend, frames):
    if frames[-1]["t"] != args.steps * DT:
        raise RuntimeError("Engine did not finish the requested steps")
    start = frames[0]
    end = frames[-1]
    angle = math.radians(args.angle)
    result = {
        "schemaVersion": 1,
        "engine": engine,
        "version": version,
        "backend": backend,
        "scene": "contact-ramp",
        "dt": DT,
        "parameters": {"friction": args.friction, "angleDegrees": args.angle, "steps": args.steps},
        "frames": frames,
        "metrics": {
            "downslopeDisplacementM": (end["x"] - start["x"]) * math.cos(angle)
            - (end["z"] - start["z"]) * math.sin(angle),
        },
    }
    payload = json.dumps(result, allow_nan=False) + "\n"
    if args.output:
        args.output.write_text(payload, encoding="utf-8")
    else:
        print(payload, end="")
