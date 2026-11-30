#!/usr/bin/env python3
"""Package only complete, checked three-preset captures for the browser replay."""

import argparse
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PRESETS = {"010": 0.10, "025": 0.25, "060": 0.60}


def load_engine(engine):
    paths = {key: ROOT / engine / "traces" / f"friction-{key}.json" for key in PRESETS}
    if not all(path.is_file() and path.stat().st_size for path in paths.values()):
        return None
    runs = []
    for preset, friction in PRESETS.items():
        run = json.loads(paths[preset].read_text(encoding="utf-8"))
        assert run["engine"] == engine and run["version"] and run["backend"]
        assert run["scene"] == "contact-ramp" and run["dt"] == 0.002
        assert run["parameters"] == {"friction": friction, "angleDegrees": 20, "steps": 600}
        assert len(run["frames"]) == 121
        for index, frame in enumerate(run["frames"]):
            assert math.isclose(frame["t"], index * 0.01, abs_tol=1e-12)
            assert all(math.isfinite(frame[key]) for key in ("x", "y", "z"))
            assert math.isclose(math.hypot(*frame["orientationWxyz"]), 1, abs_tol=1e-4)
        assert math.isfinite(run["metrics"]["downslopeDisplacementM"])
        runs.append(run)
    distances = [run["metrics"]["downslopeDisplacementM"] for run in runs]
    assert distances[0] > distances[-1] + 0.10, f"{engine} did not respond clearly to friction: {distances}"
    print(f"{engine}: 363 checked frames, final distances {distances}")
    return runs


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--engines", nargs="+", choices=("genesis", "gazebo"), default=("genesis", "gazebo"))
engines = {engine: runs for engine in parser.parse_args().engines if (runs := load_engine(engine))}
if not engines:
    raise SystemExit("No validated engine traces")
payload = json.dumps({"schemaVersion": 1, "engines": engines}, allow_nan=False, separators=(",", ":"))
destination = ROOT.parent / "web" / "native" / "traces.json"
temporary = destination.with_suffix(".tmp")
temporary.write_text(payload + "\n", encoding="utf-8")
temporary.replace(destination)
