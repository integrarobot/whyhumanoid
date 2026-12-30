const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const validator = require('gltf-validator');
(async () => {
  for (const item of Object.values(require('./audit.json'))) {
    const b = fs.readFileSync(__dirname + '/../../simulators/assets/task-replay/cargo/' + item.glb);
    assert.equal(crypto.createHash('sha256').update(b).digest('hex'), item.sha256GLB);
    const report = await validator.validateBytes(new Uint8Array(b));
    assert.equal(report.issues.numErrors + report.issues.numWarnings, 0);
    const doc = JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
    assert.ok(doc.buffers.every(x => !x.uri) && !doc.images);
    const parts = doc.meshes[0].primitives;
    const pos = doc.accessors[parts[0].attributes.POSITION];
    assert.equal(pos.count, item.vertices);
    assert.equal(parts.reduce((n,p)=>n+doc.accessors[p.indices].count,0),item.triangles*3);
    item.xyzGLBmetres.forEach((size,i)=>assert.ok(Math.abs(pos.max[i]-pos.min[i]-size)<1e-6));
    console.log(item.glb,item.sha256GLB,item.triangles,'triangles, scale OK, 0 errors / warnings');
  }
})();
