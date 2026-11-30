# Reachy 2 on Why Humanoid?

## Browser physics

Use the first-party Pollen Robotics MuJoCo assets at commit `bbf3e1c3dd3cc7a211887a3690686920260f2017`. The default `scenes/base_scene.xml` includes `assets/reachy2_asset.xml` and `objects/reachy2_body.xml`. Its 17 referenced OBJ files total 18,899,788 bytes before compression. Importing the whole repository would include roughly 320 MB of assets, most outside this scene. [Pinned repository](https://github.com/pollen-robotics/reachy2_mujoco_assets/tree/bbf3e1c3dd3cc7a211887a3690686920260f2017) · [Base scene](https://github.com/pollen-robotics/reachy2_mujoco_assets/blob/bbf3e1c3dd3cc7a211887a3690686920260f2017/scenes/base_scene.xml)

1. Package the three XML files and the 17 base-scene meshes. Preserve their relative directories and the upstream Apache-2.0 license. Record exact source paths and mark edits to any republished files. Keep the RoboCasa-derived kitchen and its third-party resources out of this package. [Pollen Robotics license](https://github.com/pollen-robotics/reachy2_mujoco_assets/blob/bbf3e1c3dd3cc7a211887a3690686920260f2017/LICENSE) · [Upstream credits](https://github.com/pollen-robotics/reachy2_mujoco_assets/tree/bbf3e1c3dd3cc7a211887a3690686920260f2017#credits)
2. The lab lazy-loads the same-origin `web/reachy/model/` package and verifies each XML and OBJ against `web/reachy/model-files.json`. It places files in the MuJoCo WASM filesystem using `FS.mkdirTree` and `FS.writeFile`, then calls `MjModel.from_xml_path("/reachy/scenes/base_scene.xml")`. The unmodified base scene compiled in MuJoCo 4.0.1 WASM with 136 bodies, 121 geoms, 17 meshes and 25 actuators.
3. Use two fixed head-yaw movements and a neutral reset. The MJCF already has the `neck_yaw` position actuator, with a joint range of ±1.57 rad. Targets of ±10° generated measured angles of +9.97148° and −9.97145° after 1,200 steps at 2 ms each in the Node WASM check. The local browser page plots the sampled error and displays the official model meshes. [Model actuators](https://github.com/pollen-robotics/reachy2_mujoco_assets/blob/bbf3e1c3dd3cc7a211887a3690686920260f2017/assets/reachy2_asset.xml#L167) · [Body and joint limits](https://github.com/pollen-robotics/reachy2_mujoco_assets/blob/bbf3e1c3dd3cc7a211887a3690686920260f2017/objects/reachy2_body.xml#L353)

This path runs Pollen's model in MuJoCo. Any claim about SDK, ROS 2, Gazebo or hardware behavior requires a test of that platform.

## Official native stack

Docker registry inspection found the same digest for `pollenrobotics/reachy2:1.7.5.9` and `:latest` on 2026-11-30. The public Linux AMD64 image is 4.19 GB. It was checked at the manifest level and remains untested locally. The core source repository is Apache-2.0. Use the official published image from its registry for execution and review individual notices before redistributing its layers. [Image and tags](https://hub.docker.com/r/pollenrobotics/reachy2/tags) · [Core source and license](https://github.com/pollen-robotics/reachy2_core)

```sh
docker run --rm --platform linux/amd64 -p 127.0.0.1:50051:50051 \
  docker.io/pollenrobotics/reachy2@sha256:d5dd5768120f3cf36a9f1b88e0a217e97c4384abb7535496a6cf68aefaf6dff9 \
  start_rviz:=true start_sdk_server:=true fake:=true orbbec:=false gazebo:=true
```

For hosted use, keep the SDK endpoint on a private network. Accept only fixed simulation presets. One candidate uses `head.turn_on()` followed by `head.goto([0, 10, yaw], duration=2.0, wait=True)`, where the application sets `yaw` to −10 or +10 degrees. Return joint telemetry and reset to neutral. The documented package offers Gazebo and an in-progress MuJoCo option. Pollen's guide lists camera access and WebRTC as unavailable in simulation, and its Docker README says the image's MuJoCo mode lacks mobile-base support. [Official image instructions](https://hub.docker.com/r/pollenrobotics/reachy2) · [Simulation limits](https://docs.pollen-robotics.com/developing-with-reachy-2/simulation/simulation-introduction/) · [SDK head commands](https://docs.pollen-robotics.com/developing-with-reachy-2/basics/5-control-head/)
