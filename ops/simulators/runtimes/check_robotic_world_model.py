#!/usr/bin/env python3
"""Run the official RWM-U model on one registered ANYmal D history, using CPU PyTorch."""

import argparse
import csv
import hashlib
import json
from pathlib import Path
import subprocess
import sys

import torch


def local_revision(path):
    return subprocess.check_output(["git", "-C", str(path), "rev-parse", "HEAD"], text=True).strip()


def check(model_directory, library_directory):
    sys.path[:0] = [str(library_directory), str(model_directory / "scripts")]
    from configs.anymal_d_flat_cfg import AnymalDFlatConfig
    from rsl_rl.modules.system_dynamics import SystemDynamicsEnsemble

    config = AnymalDFlatConfig()
    architecture = config.model_architecture_config
    history = architecture.history_horizon
    forecast = architecture.forecast_horizon
    checkpoint = model_directory / architecture.resume_path
    data = model_directory / "assets/data/state_action_data_0.csv"
    state_dim = len(config.data_config.state_data_mean)
    action_dim = config.policy_architecture_config.action_dim
    mean = torch.tensor(config.data_config.state_data_mean)
    scale = torch.tensor(config.data_config.state_data_std)

    with data.open(newline="") as handle:
        rows = [list(map(float, row)) for row in csv.reader(handle)]
    window = history + forecast
    first = next(i for i in range(len(rows) - window + 1) if all(not r[-1] for r in rows[i:i + window - 1]))
    recorded = torch.tensor(rows[first:first + window], dtype=torch.float32)
    past = ((recorded[:history, :state_dim] - mean) / scale).unsqueeze(0)
    actions = recorded[:, state_dim:state_dim + action_dim].unsqueeze(0)
    actions = (actions - torch.tensor(config.data_config.action_data_mean)) / torch.tensor(config.data_config.action_data_std)

    torch.set_num_threads(1)
    model = SystemDynamicsEnsemble(
        state_dim, action_dim, architecture.extension_dim, architecture.contact_dim,
        architecture.termination_dim, "cpu", ensemble_size=architecture.ensemble_size,
        history_horizon=history, architecture_config=architecture.architecture_config,
    )
    weights = torch.load(checkpoint, map_location="cpu", weights_only=True)
    model.load_state_dict(weights["system_dynamics_state_dict"], strict=True)
    model.eval()
    model.reset()

    frames = []
    with torch.inference_mode():
        for index in range(history, window):
            action = actions[:, :index] if index == history else actions[:, index - 1:index]
            past, aleatoric, epistemic, _, contacts, termination = model(past, action)
            for prediction in (past, aleatoric, epistemic, contacts, termination):
                assert torch.isfinite(prediction).all()
            frames.append({
                "ahead": index - history + 1,
                "predictedBodyLinearVelocityMps": (past[0] * scale + mean)[:3].tolist(),
                "recordedBodyLinearVelocityMps": recorded[index, :3].tolist(),
                "aleatoricNormalizedAggregate": aleatoric.item(),
                "epistemicNormalizedAggregate": epistemic.item(),
                "predictedContacts": torch.sigmoid(contacts[0]).tolist(),
                "predictedTermination": torch.sigmoid(termination[0]).item(),
            })
            past = past.unsqueeze(1)
    return {
        "model": "RWM-U Lite pretrained ANYmal D",
        "device": "cpu",
        "torch": str(torch.__version__),
        "checkpointIteration": weights["iter"],
        "checkpointSha256": hashlib.sha256(checkpoint.read_bytes()).hexdigest(),
        "dataSha256": hashlib.sha256(data.read_bytes()).hexdigest(),
        "liteCommit": local_revision(model_directory),
        "algorithmCommit": local_revision(library_directory),
        "firstDataRowZeroBased": first,
        "warmupSteps": history,
        "actionCount": action_dim,
        "stateCount": state_dim,
        "ensembleSize": architecture.ensemble_size,
        "predictions": frames,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("lite_checkout", type=Path)
    parser.add_argument("algorithm_checkout", type=Path)
    args = parser.parse_args()
    print(json.dumps(check(args.lite_checkout.resolve(), args.algorithm_checkout.resolve()), indent=2, allow_nan=False))
