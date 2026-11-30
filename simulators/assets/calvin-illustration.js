import * as THREE from "./vendor/three/three.module.min.js";

// Front-panel outlines and pivots from explorerSvg in tools/components-view.mjs (PR #243).
// The shallow extrusion and the mapping to the example humanoid are presentation geometry.
const scale = 0.0039;
const panelAxes = new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0),
);
const colors = {
  shell: 0x343b40,
  module: 0x454a4d,
  joint: 0x2a2d30,
  sensor: 0xaf7136,
};
const lineColor = 0xb4a998;

function matrixAt(values, index, matrix) {
  const offset = index * 9;
  return matrix.set(
    values[offset], values[offset + 1], values[offset + 2], 0,
    values[offset + 3], values[offset + 4], values[offset + 5], 0,
    values[offset + 6], values[offset + 7], values[offset + 8], 0,
    0, 0, 0, 1,
  );
}

function pivotPosition([x, y]) {
  return new THREE.Vector3(0, (x - 120) * scale, (410 - y) * scale);
}

function polygon(points) {
  const [[x, y], ...tail] = points;
  return [["M", x, y], ...tail.map((point) => ["L", ...point])];
}

function roundedRect(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  return [
    ["M", x + r, y], ["L", x + width - r, y], ["Q", x + width, y, x + width, y + r],
    ["L", x + width, y + height - r], ["Q", x + width, y + height, x + width - r, y + height],
    ["L", x + r, y + height], ["Q", x, y + height, x, y + height - r],
    ["L", x, y + r], ["Q", x, y, x + r, y],
  ];
}

export function createCalvinIllustration(initial) {
  const model = new THREE.Group();
  const parts = [];
  const matrix = new THREE.Matrix4();
  const depthMaterials = Object.fromEntries(Object.entries(colors).map(([name, color]) => [
    name, new THREE.MeshStandardMaterial({ color, roughness: 0.66, metalness: 0.24 }),
  ]));
  const outlines = new THREE.LineBasicMaterial({ color: lineColor });
  const marked = new THREE.LineBasicMaterial({ color: 0xb8a789 });

  function part(name, pivot, parent) {
    const index = initial.geometry.find((geom) => geom.name === name).index;
    const node = new THREE.Group();
    node.position.copy(pivotPosition(pivot));
    if (parent) node.position.sub(pivotPosition(parent.pivot));
    (parent?.node ?? model).add(node);
    const item = {
      index, pivot, parent, node, change: new THREE.Quaternion(),
      inverse: new THREE.Quaternion().setFromRotationMatrix(matrixAt(initial.orientations, index, matrix)).invert(),
    };
    parts.push(item);
    return item;
  }

  function panel(item, commands, depth, treatment = "shell", face = 0) {
    const shape = new THREE.Shape();
    const [px, py] = item.pivot;
    for (const [command, x, y, toX, toY] of commands) {
      const px1 = (x - px) * scale, py1 = (py - y) * scale;
      if (command === "M") shape.moveTo(px1, py1);
      else if (command === "L") shape.lineTo(px1, py1);
      else shape.quadraticCurveTo(px1, py1, (toX - px) * scale, (py - toY) * scale);
    }
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
    geometry.translate(0, 0, face - depth / 2);
    geometry.applyMatrix4(panelAxes);
    const mesh = new THREE.Mesh(geometry, depthMaterials[treatment]);
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 26), outlines));
    item.node.add(mesh);
  }

  function accent(item, points, face) {
    const [px, py] = item.pivot;
    const geometry = new THREE.BufferGeometry().setFromPoints(points.map(([x, y]) =>
      new THREE.Vector3(face, (x - px) * scale, (py - y) * scale)));
    item.node.add(new THREE.LineSegments(geometry, marked));
  }

  function joint(item, radius, depth) {
    const r = radius * scale;
    const geometry = new THREE.CylinderGeometry(r, r, depth, 24);
    geometry.rotateZ(Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, depthMaterials.joint);
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 26), outlines));
    item.node.add(mesh);
  }

  const chest = part("torso", [120, 74]);
  panel(chest, [
    ["M", 48, 50], ["Q", 50, 32, 72, 30], ["L", 168, 30], ["Q", 190, 32, 192, 50],
    ["L", 190, 70], ["Q", 176, 80, 160, 80], ["L", 80, 80], ["Q", 64, 80, 50, 70],
  ], 0.15);
  panel(chest, [
    ["M", 76, 74], ["L", 164, 74], ["L", 166, 160], ["Q", 164, 182, 146, 186],
    ["L", 94, 186], ["Q", 76, 182, 74, 160],
  ], 0.15);
  panel(chest, roundedRect(94, 38, 52, 20, 8), 0.021, "sensor", 0.082);
  panel(chest, roundedRect(88, 86, 64, 44, 7), 0.018, "module", 0.081);
  panel(chest, roundedRect(90, 136, 60, 38, 6), 0.018, "module", 0.081);
  accent(chest, [[104, 48], [136, 48], [99, 99], [141, 99], [99, 108], [141, 108], [99, 117], [127, 117],
    ...[102, 115, 128, 141].flatMap((x) => [[x, 147], [x, 163]])], 0.094);

  const waist = part("waist_lower", [120, 184], chest);
  panel(waist, roundedRect(102, 184, 36, 16, 5), 0.12, "module");
  const pelvis = part("butt", [120, 202], waist);
  panel(pelvis, [["M", 78, 196], ["Q", 120, 184, 162, 196], ["L", 160, 214], ["Q", 120, 204, 80, 214]], 0.19);

  for (const side of ["right", "left"]) {
    const x = (px) => side === "right" ? px : 240 - px;
    const outline = (points) => polygon(points.map(([px, y]) => [x(px), y]));
    function limb(name, pivot, parent) {
      return part(name + "_" + side, [x(pivot[0]), pivot[1]], parent);
    }

    const arm = limb("upper_arm", [49, 62], chest);
    const forearm = limb("lower_arm", [49, 175], arm);
    const hand = limb("hand", [49, 282], forearm);
    joint(arm, 20, 0.16);
    panel(arm, outline([[36, 78], [62, 78], [59, 168], [39, 168]]), 0.11);
    accent(arm, [[x(49), 96], [x(49), 156]], 0.056);
    joint(forearm, 10, 0.113);
    panel(forearm, outline([[39, 182], [59, 182], [57, 282], [41, 282]]), 0.095);
    panel(hand, roundedRect(Math.min(x(37), x(61)), 284, 24, 34, 9), 0.1, "joint");

    const thigh = limb("thigh", [92, 212], pelvis);
    const shin = limb("shin", [92, 305], thigh);
    const foot = limb("foot1", [92, 392], shin);
    joint(thigh, 17, 0.17);
    panel(thigh, outline([[75, 222], [109, 222], [104, 296], [80, 296]]), 0.135);
    accent(thigh, [[x(92), 232], [x(92), 288]], 0.0685);
    joint(shin, 11, 0.126);
    panel(shin, outline([[86, 314], [98, 314], [97, 386], [87, 386]]), 0.1);
    joint(foot, 6, 0.105);
    panel(foot, outline([[70, 398], [112, 398], [116, 410], [68, 410]]), 0.2, "module", 0.043);
  }

  const initialOrigin = new THREE.Vector3().fromArray(initial.positions, chest.index * 3);
  const position = new THREE.Vector3();
  return {
    model,
    center(target) {
      return chest.node.localToWorld(target.set(0, 0, -0.55));
    },
    follow(positions, orientations) {
      for (const item of parts) {
        item.change.setFromRotationMatrix(matrixAt(orientations, item.index, matrix)).multiply(item.inverse);
        const relative = item.node.quaternion;
        if (item.parent) relative.copy(item.parent.change).invert().multiply(item.change);
        else relative.copy(item.change);
      }
      model.position.copy(position.fromArray(positions, chest.index * 3)).sub(initialOrigin);
    },
  };
}
