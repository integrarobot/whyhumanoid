#!/usr/bin/env python3
"""Package the verified RWM-U Lite float32 inference tensors and three recorded windows."""

import argparse
import ast
import csv
import hashlib
import json
from pathlib import Path
import subprocess

import torch

LITE_COMMIT = "13a798e9d35dabf12c0e6e02977b25ec64dfb2bd"
ALGORITHM_COMMIT = "18eebcdd7145284c8d5eed5d8ed1a4b96c649693"
CHECKPOINT_SHA256 = "2ac8686c8c7736287853c0fe1438c379320068adf97be71609b5f1afb52c6e5a"
CSV_SHA256 = "1b2e00b8a2bc10dc9b5f62840de72410adb448a57a9a2f6adbcd735be9e78921"
HISTORY = 32
FORECAST = 8
STATE_WIDTH = 45
ACTION_WIDTH = 12


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate_repository(repo, commit):
    found = subprocess.check_output(["git", "-C", str(repo), "rev-parse", "HEAD"], text=True).strip()
    if found != commit:
        raise ValueError(f"{repo}: expected {commit}, got {found}")


def pinned_text(repo, commit, file):
    return subprocess.check_output(["git", "-C", str(repo), "show", f"{commit}:{file}"], text=True)


def state_normalization(config_source):
    fields = {}
    for item in ast.walk(ast.parse(config_source)):
        if not isinstance(item, ast.AnnAssign) or not isinstance(item.target, ast.Name):
            continue
        if item.target.id in {"state_data_mean", "state_data_std"}:
            factory = next(kw.value for kw in item.value.keywords if kw.arg == "default_factory")
            fields[item.target.id] = ast.literal_eval(factory.body)
    return fields["state_data_mean"], fields["state_data_std"]


def prepare(lite, algorithm, output):
    validate_repository(lite, LITE_COMMIT)
    validate_repository(algorithm, ALGORITHM_COMMIT)
    checkpoint = lite / "assets/models/pretrain_rnn_ens.pt"
    data = lite / "assets/data/state_action_data_0.csv"
    if sha(checkpoint) != CHECKPOINT_SHA256 or sha(data) != CSV_SHA256:
        raise ValueError("Upstream checkpoint or dataset hash differs from the verified receipt")
    parameters = torch.load(checkpoint, map_location="cpu", weights_only=True)
    if parameters["iter"] != 5000 or len(parameters["system_dynamics_state_dict"]) != 106:
        raise ValueError("Unexpected checkpoint iteration or tensor count")
    mean, std = state_normalization(pinned_text(lite, LITE_COMMIT, "scripts/configs/anymal_d_flat_cfg.py"))
    with data.open(newline="") as source:
        rows = [list(map(float, row)) for row in csv.reader(source)]

    # Each excerpt stays within one recorded episode. Keep 45 state and 12 action values only.
    windows = []
    for row_index in (0, 2000, 6000):
        window = rows[row_index:row_index + HISTORY + FORECAST]
        if len(window) != HISTORY + FORECAST or any(row[-1] for row in window[:-1]):
            raise ValueError(f"History {row_index} crosses a recorded termination")
        windows.append({
            "rowIndex": row_index,
            "states": [row[:STATE_WIDTH] for row in window[:HISTORY]],
            "actions": [row[STATE_WIDTH:STATE_WIDTH + ACTION_WIDTH] for row in window[:-1]],
            "recordedVelocity": [row[:3] for row in window[HISTORY:]],
        })

    output.mkdir(parents=True, exist_ok=True)
    tensors = {}
    packed = output / "rwm-weights.bin"
    with packed.open("wb") as target:
        for name, tensor in sorted(parameters["system_dynamics_state_dict"].items()):
            if tensor.dtype != torch.float32 or not torch.isfinite(tensor).all():
                raise ValueError(f"Unexpected parameter tensor {name}")
            tensors[name] = {"offsetBytes": target.tell(), "shape": list(tensor.shape)}
            target.write(tensor.detach().contiguous().numpy().astype("<f4", copy=False).tobytes())

    description = {
        "liteCommit": LITE_COMMIT, "algorithmCommit": ALGORITHM_COMMIT,
        "checkpointSha256": CHECKPOINT_SHA256, "dataSha256": CSV_SHA256,
        "checkpointIteration": parameters["iter"], "tensorCount": len(tensors),
        "bytes": packed.stat().st_size, "sha256": sha(packed), "tensors": tensors,
        "historyLength": HISTORY, "forecastLength": FORECAST, "stateWidth": STATE_WIDTH,
        "actionWidth": ACTION_WIDTH, "stateMean": mean, "stateStd": std,
        "windows": windows,
    }
    (output / "rwm-inputs.json").write_text(json.dumps(description, separators=(",", ":"), allow_nan=False) + "\n")
    (output / "LICENSE-rwm-lite.txt").write_text(pinned_text(lite, LITE_COMMIT, "LICENCE"))
    (output / "LICENSE-rsl-rl.txt").write_text(pinned_text(algorithm, ALGORITHM_COMMIT, "LICENSE"))
    print(f"{description['tensorCount']} tensors, {description['bytes']} bytes, {len(windows)} episodes, {description['sha256']}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("lite", type=Path)
    parser.add_argument("algorithm", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    prepare(args.lite, args.algorithm, args.output)
