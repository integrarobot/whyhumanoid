// Reproduce the pinned OpenCV.js runtime with closure-based Embind wrappers.
// These four glue-only changes avoid JavaScript eval; OpenCV's embedded WASM is unchanged.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const dir = new URL('../assets/vendor/opencv/4.13.0/', import.meta.url);
const hash = data => createHash('sha256').update(data).digest('hex');
const wasmHash = text => hash(Buffer.from(/data:application\/octet-stream;base64,([A-Za-z0-9+/=]+)/.exec(text)[1], 'base64'));
const upstream = '63366510248adf3a7eddf3e793dd825404efb7df3749f4d6f8557c7fa4ca8aa0';
const replacements = [
  ['return new Function("body","return function "+name+"() {\\n"+\'    "use strict";\'+"    return body.apply(this, arguments);\\n"+"};\\n")(body)', 'var fn=function(){"use strict";return body.apply(this,arguments)};Object.defineProperty(fn,"name",{value:name});return fn'],
  ['return new Function("dynCall","rawFunction",body)(dynCall,rawFunction)', 'return function(){return dynCall.apply(null,[rawFunction].concat(Array.prototype.slice.call(arguments)))}'],
];
const invokers = [
  ['function craftInvokerFunction(', 'function heap32VectorToArray(', `function craftInvokerFunction(humanName,argTypes,classType,cppInvokerFunc,cppTargetFunc){
    var count=argTypes.length;if(count<2)throwBindingError("argTypes array size mismatch!");
    var method=argTypes[1]!==null&&classType!==null,stack=false;
    for(var i=1;i<count;i++)if(argTypes[i]!==null&&argTypes[i].destructorFunction===undefined){stack=true;break;}
    var fn=function(){
      if(arguments.length!==count-2)throwBindingError("function "+humanName+" called with "+arguments.length+" arguments, expected "+(count-2)+" args!");
      var destructors=stack?[]:null,wired=[],args=[cppTargetFunc],thisWired;
      if(method){thisWired=argTypes[1].toWireType(destructors,this);args.push(thisWired);}
      for(var j=0;j<count-2;j++){wired[j]=argTypes[j+2].toWireType(destructors,arguments[j]);args.push(wired[j]);}
      var rv=cppInvokerFunc.apply(null,args);
      if(stack)runDestructors(destructors);
      else for(var j=method?1:2;j<count;j++)if(argTypes[j].destructorFunction!==null)argTypes[j].destructorFunction(j===1?thisWired:wired[j-2]);
      if(argTypes[0].name!=="void")return argTypes[0].fromWireType(rv);
    };Object.defineProperty(fn,"name",{value:makeLegalFunctionName(humanName)});return fn;
  }`],
  ['function __emval_get_method_caller(', 'function __emval_get_property(', `function __emval_get_method_caller(argCount,argTypes){
    var types=__emval_lookupTypes(argCount,argTypes),retType=types[0];
    return __emval_addMethodCaller(function(handle,name,destructors,args){
      var values=[],offset=0;
      for(var i=1;i<argCount;i++){values.push(types[i].readValueFromPointer(args+offset));offset+=types[i].argPackAdvance;}
      var rv=handle[name].apply(handle,values);
      for(var i=1;i<argCount;i++)if(types[i].deleteObject)types[i].deleteObject(values[i-1]);
      if(!retType.isVoid)return retType.toWireType(destructors,rv);
    });
  }`],
];
if (process.argv.includes('--from')) {
  const data = readFileSync(process.argv[process.argv.indexOf('--from') + 1]);
  assert.equal(hash(data), upstream, 'Unreviewed upstream OpenCV bytes');
  let patched = data.toString('utf8');
  const embedded = /data:application\/octet-stream;base64,([A-Za-z0-9+/=]+)/.exec(patched);
  assert.ok(embedded && embedded[1].length > 1000000, 'Expected one embedded upstream WASM module');
  const wasm = Buffer.from(embedded[1], 'base64');
  assert.equal(hash(wasm), wasmHash(patched));
  patched = patched.replace(embedded[0], 'opencv.wasm');
  for (const [before, after] of replacements) {
    assert.equal(patched.split(before).length, 2, 'Glue replacement must match once');
    patched = patched.replace(before, after);
  }
  for (const [start, end, closure] of invokers) {
    assert.equal(patched.split(start).length, 2);
    const first = patched.indexOf(start), last = patched.indexOf(end, first);
    assert.ok(last > first);
    patched = patched.slice(0, first) + closure + patched.slice(last);
  }
  patched = patched.replace(/[ \t]+$/gm, '').trimEnd() + '\n';
  patched = '/* OpenCV.js 4.13.0, Apache-2.0. Modified by Integrarobot, 2026-12-14:\n * four Embind code-generation wrappers use closures; the unchanged WASM is a separate file.\n * Source, reproduction, hashes and notices: manifest.json, LICENSE.txt and NOTICE.txt alongside this file.\n */\n' + patched;
  assert.ok(!patched.includes('new Function('));
  assert.ok(!patched.includes('new_(Function,'));
  writeFileSync(new URL('opencv.js', dir), patched);
  writeFileSync(new URL('opencv.wasm', dir), wasm);
  writeFileSync(new URL('manifest.json', dir), JSON.stringify({
    technology: 'OpenCV.js', version: '4.13.0',
    source: 'https://docs.opencv.org/4.13.0/opencv.js',
    upstream_sha256: upstream, sha256: hash(patched), bytes: Buffer.byteLength(patched),
    wasm_sha256: hash(wasm), wasm_bytes: wasm.length,
    license: 'Apache-2.0', modifications: 'Four Embind JavaScript code-generation wrappers replaced with equivalent closures; trailing whitespace normalized. The embedded OpenCV WebAssembly is served as a separate, byte-identical opencv.wasm file.',
    reproduce: 'node tools/vendor-opencv.mjs --from <original opencv.js with upstream_sha256>',
  }, null, 2) + '\n');
}
const manifest = JSON.parse(readFileSync(new URL('manifest.json', dir)));
const deployed = readFileSync(new URL('opencv.js', dir));
assert.equal(hash(deployed), manifest.sha256);
assert.equal(deployed.length, manifest.bytes);
const wasm = readFileSync(new URL('opencv.wasm', dir));
assert.equal(hash(wasm), manifest.wasm_sha256);
assert.equal(wasm.length, manifest.wasm_bytes);
assert.ok(!deployed.includes(Buffer.from('new Function(')));
assert.ok(!deployed.includes(Buffer.from('new_(Function,')));
console.log(`Pinned OpenCV.js ${manifest.version}: ${manifest.sha256}`);
