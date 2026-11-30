# Newton contact and friction experiment

The experiment uses the Newton `SolverXPBD` on one CPU. A 1 kg rigid box falls toward a flat floor at an initial horizontal speed of 2.5 m/s. The four presets assign the same coefficient to the box and the floor. The solver runs at 240 Hz with eight iterations. The output records one sample every four steps over three simulated seconds.

## Run

Use Python 3.12 and an isolated environment. The exact direct dependencies used for the reference capture are in `requirements.txt`.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python run_contact.py --output traces.json
.venv/bin/python run_contact.py --preset medium
```

The CPU JIT may take additional time to compile on its first run. Set `WH_NEWTON_CACHE_DIR` to a writable cache directory when the default temporary directory is unsuitable. Running without `--output` emits the requested capture as JSON.

## Recorded reference

The checked-in capture was generated on 2026-11-30 with Python 3.12.13, Newton 1.1.0, Warp 1.13.0 and NumPy 2.4.4 on a macOS Arm64 CPU. `traces.json` contains four trajectories of 181 samples each. SHA-256 `f0ed95d2f6fe627ad5e8bc488f5601656ff1f52e013a52f790728e07b7e1aa53`.

| Preset | Friction coefficient | Final travel at 3 s |
| --- | ---: | ---: |
| Slick | 0.05 | 5.3072 m |
| Low | 0.25 | 1.3565 m |
| Medium | 0.55 | 0.7665 m |
| High | 1.00 | 0.6689 m |

The contact count reports rigid-body contact candidates from the collision pipeline before the last solver substep. A nonzero count can precede geometric contact. Report the engine and solver versions alongside the measurements. This scene uses a controlled rigid-body setup and measures the modeled response to the friction settings. It provides no calibration against hardware or performance benchmark.

The JSON can drive recorded playback in a static webpage. Live execution requires launching the native runner for the selected preset on a host that supports Python and Warp CPU kernels.

## Internal HTTP service

Run `.venv/bin/python serve.py` with `WH_NEWTON_API_TOKEN` provisioned as a runtime secret. The service binds to loopback by default and listens only after completing a real startup run. For a Linux container, build from this directory using the provided Dockerfile and inject the secret at runtime. The container listens on port 8080 by default and honors the host's `PORT` setting.

| Operation | Response |
| --- | --- |
| `GET /healthz` | Startup readiness |
| `POST /v1/experiments/contact-friction/{preset}` | Fresh Newton trace for `slick`, `low`, `medium` or `high` |

Send `Authorization: Bearer <token>` from a same-origin server route. Keep the native service private and the token on the server. The run accepts an empty request and rejects other inputs, runs one simulation at a time, and limits each process to 30 seconds. A saturated runner returns 429. The startup process has a separate 120-second limit for CPU JIT compilation. On a public site, set an access and usage limit at the same-origin route before forwarding requests to the native service.

The HTTP flow was verified on macOS Arm64 and inside the Linux Arm64 container with 1 vCPU, 1 GiB of memory and external networking disabled. Both passed startup, a fresh 181-frame medium run, authentication, input rejection and the concurrent-request limit. The medium preset reproduced 0.7665073 m of travel on both hosts.

[Newton 1.1.0 source](https://github.com/newton-physics/newton/tree/v1.1.0) · [NVIDIA Newton step loop and CPU example](https://docs.nvidia.com/learning/physical-ai/getting-started-with-newton/latest/newton-fundamentals/core-concepts.html) · [Newton license](https://github.com/newton-physics/newton/blob/v1.1.0/LICENSE)
