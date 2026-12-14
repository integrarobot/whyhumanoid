import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
test('self-hosted OpenCV runtime is the reviewed version with no JavaScript eval wrappers',()=>{
 const base=new URL('../../assets/vendor/opencv/4.13.0/',import.meta.url),manifest=JSON.parse(readFileSync(new URL('manifest.json',base))),runtime=readFileSync(new URL('opencv.js',base));
 assert.equal(manifest.version,'4.13.0');assert.equal(createHash('sha256').update(runtime).digest('hex'),manifest.sha256);assert.equal(runtime.length,manifest.bytes);assert.ok(!runtime.includes(Buffer.from('new Function(')));assert.ok(!runtime.includes(Buffer.from('new_(Function,')));assert.ok(readFileSync(new URL('LICENSE.txt',base),'utf8').includes('Apache License'));
 const wasm=readFileSync(new URL('opencv.wasm',base));assert.equal(wasm.length,manifest.wasm_bytes);assert.equal(createHash('sha256').update(wasm).digest('hex'),manifest.wasm_sha256);
});
