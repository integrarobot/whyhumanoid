#!/usr/bin/env python3
"""Run the contact ramp using Genesis World's headless rigid solver."""

import contextlib
from importlib.metadata import version
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ramp import CUBE_MASS, CUBE_SIZE, DT, GRAVITY, RAMP_CENTER, RAMP_SIZE, emit, frame, initial_state, options


def simulate(args):
    import genesis as gs

    gs.init(backend=gs.cpu, seed=0, logging_level="error")
    scene = gs.Scene(
        sim_options=gs.options.SimOptions(dt=DT, gravity=GRAVITY, substeps=1),
        show_viewer=False,
    )
    start, orientation = initial_state(args.angle)
    scene.add_entity(
        gs.morphs.Box(pos=RAMP_CENTER, size=RAMP_SIZE, quat=orientation, fixed=True),
        material=gs.materials.Rigid(friction=args.friction),
    )
    cube = scene.add_entity(
        gs.morphs.Box(pos=start, size=(CUBE_SIZE,) * 3, quat=orientation),
        material=gs.materials.Rigid(rho=CUBE_MASS / CUBE_SIZE**3, friction=args.friction),
    )
    scene.build()

    frames = [frame(0, cube.get_pos().tolist(), cube.get_quat().tolist())]
    for step in range(1, args.steps + 1):
        scene.step()
        if step % 5 == 0 or step == args.steps:
            frames.append(frame(step, cube.get_pos().tolist(), cube.get_quat().tolist()))
    return frames


if __name__ == "__main__":
    args = options(__doc__)
    with contextlib.redirect_stdout(sys.stderr):
        frames = simulate(args)
    emit(args, "genesis", version("genesis-world"), "Genesis rigid solver / CPU", frames)
