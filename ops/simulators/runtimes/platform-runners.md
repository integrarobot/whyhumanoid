# Native contact-ramp runners

Run these commands from the `runtimes` directory. Both runners accept `--friction` in [0.01, 2.0], `--angle` in [5, 35] degrees and `--steps` in [1, 2000]. Values describe two boxes with the same nominal friction. Both emit SI units, an initial frame, every fifth physics frame, and the terminal frame. Quaternions are scalar-first WXYZ. The clip time is simulation time. The experiment contains no independent floor, so the box enters free fall after leaving the ramp.

## Genesis World

Use Python 3.12 and install the listed dependencies into an isolated environment. Genesis exposes the native solver through Python. It compiles kernels during the first run and can reuse its local cache.

```sh
python3.12 -m venv .genesis-venv
.genesis-venv/bin/python -m pip install -r genesis/requirements.txt
.genesis-venv/bin/python genesis/run.py --friction 0.25 --output /tmp/genesis-ramp.json
```

## Gazebo Harmonic

The local Dockerfile uses Gazebo Sim 8 from the Open Source Robotics Foundation's Ubuntu Noble package repository and the DART physics plugin. The runner only needs read access to the experiment files and stdout. Pass the working directory read-only and disable networking during the run.

```sh
docker build -t whyhumanoid-gazebo-ramp:local -f gazebo/Dockerfile gazebo
docker run --rm --network none --volume "$PWD:/lab:ro" whyhumanoid-gazebo-ramp:local --friction 0.25 > /tmp/gazebo-ramp.json
```

## Hosted execution contract

Run each engine in its own bounded job. Use fixed world geometry and a short allowlist of numeric parameters. A gateway can return the runner's JSON to the web viewer after validating required fields, reported engine name and output size. A static site can also replay checked output files and label them as prior engine runs. In both paths, the browser draws coordinates from engine output.

## Observed results

Executed 2026-11-30 on Genesis World 1.4.6 using the CPU backend on macOS ARM64 with Python 3.12. Executed Gazebo Sim `8.15.0-1~noble` with the DART backend package `7.9.0-1~noble` in Ubuntu 24.04 Linux AMD64 inside Docker Desktop. Each native engine ran the 20° scene for 600 physics steps on each setting and produced 121 sampled poses per run.

| Nominal sliding friction | Genesis downslope travel | Gazebo downslope travel |
| --- | ---: | ---: |
| 0.10 | 1.75513 m | 1.75515 m |
| 0.25 | 0.75805 m | 0.75821 m |
| 0.60 | 0.00191 m | 0.00074 m |

`publish_native_traces.py` verifies the expected geometry parameters, finite positions, unit quaternions, frame count and time spacing, plus a clear response to friction. It writes the browser replay from `genesis/traces/` and `gazebo/traces/`. The results describe this specific drop-and-slide fixture. They do not establish relative accuracy, hardware transfer, throughput or runtime quality for other worlds.
