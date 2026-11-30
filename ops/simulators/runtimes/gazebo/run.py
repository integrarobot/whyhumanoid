#!/usr/bin/env python3
"""Run the contact ramp using Gazebo Harmonic and DART without a GUI."""

import math
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ramp import CUBE_MASS, CUBE_SIZE, DT, GRAVITY, RAMP_CENTER, RAMP_SIZE, emit, frame, initial_state, options


def world_sdf(args, plugin):
    start, _ = initial_state(args.angle)
    angle = math.radians(args.angle)
    gravity = " ".join(map(str, GRAVITY))
    world = f"""<?xml version="1.0"?>
<sdf version="1.10">
  <world name="contact_ramp">
    <gravity>{gravity}</gravity>
    <physics name="contact" type="ignored">
      <max_step_size>{DT}</max_step_size>
      <real_time_factor>0</real_time_factor>
    </physics>
    <plugin filename="gz-sim-physics-system" name="gz::sim::systems::Physics">
      <engine><filename>{plugin}</filename></engine>
    </plugin>"""
    for name, center, size, fixed in (
        ("ramp", RAMP_CENTER, RAMP_SIZE, True),
        ("cube", start, (CUBE_SIZE,) * 3, False),
    ):
        x, y, z = center
        size_text = " ".join(map(str, size))
        mobility = "<static>true</static>" if fixed else ""
        moment = CUBE_MASS * CUBE_SIZE**2 / 6.0
        inertia = "" if fixed else f"""<inertial><mass>{CUBE_MASS}</mass><inertia>
          <ixx>{moment}</ixx><iyy>{moment}</iyy><izz>{moment}</izz>
        </inertia></inertial>"""
        world += f"""
    <model name="{name}">
      {mobility}
      <pose>{x} {y} {z} 0 {angle} 0</pose>
      <link name="body">
        {inertia}
        <collision name="body_collision">
          <geometry><box><size>{size_text}</size></box></geometry>
          <surface><friction><ode><mu>{args.friction}</mu><mu2>{args.friction}</mu2></ode></friction></surface>
        </collision>
      </link>
    </model>"""
    return world + "\n  </world>\n</sdf>\n"


def simulate(args):
    from gz.common5 import set_verbosity
    import gz.math7  # Registers the Pose3d type returned by the simulator.
    from gz.sim8 import Link, Model, TestFixture, World, world_entity

    set_verbosity(1)
    artifacts = subprocess.check_output(["dpkg-query", "-L", "libgz-physics7-dartsim"], text=True)
    plugin, = (path for path in artifacts.splitlines() if path.endswith("/libgz-physics7-dartsim-plugin.so.7")
               and "/engine-plugins/" in path and Path(path).is_file())
    start, orientation = initial_state(args.angle)
    frames = [frame(0, start, orientation)]

    def collect(info, ecm):
        if info.paused:
            return
        step = round(info.sim_time.total_seconds() / DT)
        if not 0 < step <= args.steps or (step % 5 and step != args.steps):
            return
        world = World(world_entity(ecm))
        model = Model(world.model_by_name(ecm, "cube"))
        pose = Link(model.canonical_link(ecm)).world_pose(ecm)
        if pose is None:
            raise RuntimeError("Gazebo did not report the cube's world pose")
        position = pose.pos()
        rotation = pose.rot()
        frames.append(frame(step, (position.x(), position.y(), position.z()),
                            (rotation.w(), rotation.x(), rotation.y(), rotation.z())))

    with TemporaryDirectory(prefix="wh-gazebo-") as temp:
        world_file = Path(temp) / "ramp.sdf"
        world_file.write_text(world_sdf(args, plugin), encoding="utf-8")
        fixture = TestFixture(str(world_file))
        fixture.on_post_update(collect)
        fixture.finalize()
        if not fixture.server().run(True, args.steps, False):
            raise RuntimeError("Gazebo did not finish the run")
    if frames[-1]["z"] == frames[0]["z"] and frames[-1]["x"] == frames[0]["x"]:
        raise RuntimeError("Gazebo's cube did not respond to gravity")
    return frames


if __name__ == "__main__":
    args = options(__doc__)
    version = subprocess.check_output(["dpkg-query", "-W", "-f=${Version}", "libgz-sim8"], text=True)
    emit(args, "gazebo", version, "Gazebo Harmonic / DART (CPU)", simulate(args))
