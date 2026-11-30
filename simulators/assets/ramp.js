export const timestep = 0.002;
export const steps = 600;
export const halfCubeSize = 0.06;

export function rampScene({ friction, angle }) {
  if (!Number.isFinite(friction) || friction < 0.01 || friction > 2
      || !Number.isInteger(angle) || angle < 5 || angle > 35) {
    throw new RangeError("Choose friction between 0.01 and 2 and an angle between 5° and 35°.");
  }
  const theta = angle * Math.PI / 180;
  const cosine = Math.cos(theta);
  const sine = Math.sin(theta);
  const position = [-0.9 * cosine + 0.112 * sine, 0, 1.1 + 0.9 * sine + 0.112 * cosine];
  const rotation = [Math.cos(theta / 2), 0, Math.sin(theta / 2), 0];
  const xml = `<mujoco model="why_humanoid_friction_threshold">
    <option timestep="${timestep}" gravity="0 0 -9.81" integrator="implicitfast"/>
    <default><geom condim="3" friction="${friction} 0 0"/></default>
    <worldbody>
      <geom type="box" size="1.5 0.4 0.05" pos="0 0 1.1" quat="${rotation.join(" ")}"/>
      <body name="cube" pos="${position.join(" ")}" quat="${rotation.join(" ")}">
        <freejoint/><geom type="box" size=".06 .06 .06" mass=".2"/>
      </body>
    </worldbody>
  </mujoco>`;
  return { xml, theta, cosine, sine, position };
}

export function startRamp(engine, parameters) {
  const scene = rampScene(parameters);
  const model = engine.MjModel.from_xml_string(scene.xml);
  let data;
  try {
    data = new engine.MjData(model);
    engine.mj_forward(model, data);
  } catch (error) {
    data?.delete();
    model.delete();
    throw error;
  }
  const record = {
    engine: { id: "mujoco", version: engine.mj_versionString(), runtime: "wasm-single-thread" },
    scene: "friction-threshold-v1",
    parameters,
    dt: timestep,
    requestedSteps: steps,
    units: { time: "s", position: "m", speed: "m/s" },
    xml: scene.xml,
    frames: [],
  };
  function sample() {
    const [x, y, z, w, qx, qy, qz] = data.qpos;
    const [vx, vy, vz] = data.qvel;
    const frame = {
      t: data.time,
      position: [x, y, z],
      quaternionXyzw: [qx, qy, qz, w],
      travel: (x - scene.position[0]) * scene.cosine - (z - scene.position[2]) * scene.sine,
      speed: Math.hypot(vx, vy, vz),
      contacts: data.ncon,
    };
    record.frames.push(frame);
    return frame;
  }
  sample();
  return {
    record,
    step() {
      engine.mj_step(model, data);
      return sample();
    },
    dispose() {
      data.delete();
      model.delete();
    },
  };
}
