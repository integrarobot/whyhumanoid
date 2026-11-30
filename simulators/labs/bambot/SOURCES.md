# BamBot B0 drive lab

`bambot_v0_base.urdf` is the original visual and kinematic description from the Apache-2.0 BamBot project, maintained by timqian and contributors. Its mesh references resolve in the original project. This lab includes the source description and uses an independent primitive-geometry model for execution.

- [BamBot source description at eba23eb2f4db4e0761911f983cd1a9f72e247a7b](https://github.com/timqian/bambot/blob/eba23eb2f4db4e0761911f983cd1a9f72e247a7b/website/public/URDFs/bambot_v0_base.urdf)
- [BamBot Apache-2.0 license at the same commit](https://github.com/timqian/bambot/blob/eba23eb2f4db4e0761911f983cd1a9f72e247a7b/LICENSE)
- [Upstream robot configuration and simulator route](https://github.com/timqian/bambot/blob/eba23eb2f4db4e0761911f983cd1a9f72e247a7b/website/config/robotConfig.ts#L178)

`model.xml` preserves the original wheel mounting positions after a common origin translation and converts each URDF local axis to the chassis frame. The visual primitives, chassis constraints, speed controller, hypothetical masses and dimensions other than the mounting coordinates were added for this specific demonstration. The positive direction of each wheel follows the corresponding original joint axis. The wheel speed equation projects the commanded velocity at its mounting point onto the rolling direction and divides by the nominal lab radius. The model integrates an ideal planar chassis whose motion is directly controlled. It does not estimate wheel traction, material effects, or platform motor limits. No original STL meshes, photographs, or BamBot website runtime were copied.
