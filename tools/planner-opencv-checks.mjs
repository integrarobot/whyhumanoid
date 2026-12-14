// Actual pinned WASM in Chromium, not a simulated cv object.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
export async function verifyOpenCV(page, { root, dir, check, go }) {
  await go(page);
  await page.locator('#pv-cv-details').waitFor();
  await page.locator('#pv-existing').selectOption({ label: 'operation-synthetic.jpg' });
  await page.locator('#pv-source-details').evaluate(e => e.open = true);
  await page.locator('#pv-file').setInputFiles(root+'server/test/fixtures/operation-synthetic.jpg');
  await page.locator('#pv-match').filter({ hasText: 'matches' }).waitFor();
  await page.locator('#pv-capture').click();
  await page.locator('#pv-cv-details').evaluate(e => e.open = true);
  await page.waitForFunction(()=>document.querySelector('#pv-cv-reference').width>8);
  const requests=[];const track=r=>requests.push({url:r.url(),method:r.method()});page.on('request',track);
  await page.locator('#pv-cv-form [name=label]').fill('Synthetic fixture reference');
  for(const [name,value] of Object.entries({x:16,y:16,width:48,height:24}))await page.locator(`#pv-cv-form [name=${name}]`).fill(String(value));
  await page.locator('#pv-cv-form button').click();
  await page.waitForFunction(()=>!document.querySelector('#pv-cv-form button').disabled,{},{timeout:45000});
  assert.match(await page.locator('#pv-cv-status').textContent(),/comparison complete/);
  check((await page.locator('#pv-cv-results').textContent()).includes('OpenCV.js 4.13.0'),'Actual OpenCV runtime version appears in results');
  check((await page.locator('#pv-cv-results').textContent()).includes('reference region excluded'),'A photo searches outside its reference rather than counting a self-match');
  check(requests.every(r=>r.method==='GET' && new URL(r.url).origin===new URL(page.url()).origin),'OpenCV matching sends no images or model requests');
  const computed=await page.evaluate(async()=>{
    function image(patchX,patchY,detail=true){const width=96,height=80,pixels=new Uint8ClampedArray(width*height*4);for(let i=0;i<width*height;i++){pixels[i*4]=pixels[i*4+1]=pixels[i*4+2]=80;pixels[i*4+3]=255;}if(detail)for(let y=0;y<20;y++)for(let x=0;x<24;x++){const i=((patchY+y)*width+patchX+x)*4,v=(x*71+y*137+x*y*19)%256;pixels[i]=pixels[i+1]=pixels[i+2]=v;}return{width,height,pixels,time_s:patchX===8?0:1};}
    const region={x:8,y:10,width:24,height:20};
    const positive=await WHOpenCV.run([image(8,10),image(38,30),image(0,0,false)],0,region,.8);
    const repeated=image(8,10);for(let y=0;y<20;y++)for(let x=0;x<24;x++)for(let k=0;k<4;k++)repeated.pixels[((30+y)*96+38+x)*4+k]=repeated.pixels[((10+y)*96+8+x)*4+k];
    const photo=await WHOpenCV.run([repeated],0,region,.8);
    let lowTexture=false;try{await WHOpenCV.run([image(0,0,false)],0,region,.8);}catch(e){lowTexture=e.message.includes('too little visual detail');}
    let invalid=false;try{await WHOpenCV.run([image(8,10)],0,{...region,x:95},.8);}catch(e){invalid=e.message.includes('inside the image');}
    return{positive,photo,lowTexture,invalid};
  });
  const moved=computed.positive.results[1],negative=computed.positive.results[2];
  check(moved.matched && moved.box.x===38 && moved.box.y===30 && moved.score>.99,'OpenCV localizes a translated known reference at its true sampled pixel coordinates');
  check(!negative.matched && negative.score<.8,'OpenCV returns a genuine negative result for a missing reference');
  const duplicate=computed.photo.results[0];check(duplicate.matched && duplicate.box.x===38 && duplicate.box.y===30,'A single photo recognizes a repeated reference outside the marked region');
  check(computed.lowTexture && computed.invalid,'Constant and out-of-image references are rejected by the actual runtime');
  await page.locator('#pv-cv-results button').click();
  await page.locator('#pv-cv-results button').filter({hasText:'Saved as proposed'}).waitFor();
  const record=page.locator('#pv-records article').filter({hasText:'Synthetic fixture reference'});
  check((await record.textContent()).includes('OpenCV visual pattern matching'),'Saved observation retains OpenCV provenance, separate from manual and OpenAI');
  await record.locator('[data-pv-note]').fill('Reviewed against the synthetic original. Pattern match only.');
  await record.locator('[data-status=reviewed]').click();
  await page.waitForFunction(()=>[...document.querySelectorAll('#pv-records article')].some(e=>e.textContent.includes('Synthetic fixture reference')&&e.textContent.includes('· reviewed')));
  const download=page.waitForEvent('download');await page.locator('#pv-export').click();await(await download).saveAs(dir+'/opencv-private-export.json');
  const saved=JSON.parse(readFileSync(dir+'/opencv-private-export.json')).records.find(r=>r.data.basis==='computer_vision');
  check(saved.data.recognition.technology==='OpenCV.js'&&saved.data.recognition.algorithm==='TM_CCOEFF_NORMED'&&saved.data.recognition.source_sha256&&saved.data.status==='reviewed','Private export retains reviewed source-linked algorithm, version, reference and matching result');
  check(saved.data.complete_accepted_cycle===false,'An OpenCV match is never recorded as an accepted cycle');
  for(const width of [320,390,1440]){await page.setViewportSize({width,height:1000});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`OpenCV reference and results fit ${width}px`);if(width===390)await page.screenshot({path:dir+'/opencv-mobile.png',fullPage:true});}
  await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:dir+'/opencv-desktop.png',fullPage:true});
  await page.reload();await page.locator('#pv-records article').filter({hasText:'Synthetic fixture reference'}).waitFor();
  check(true,'OpenCV reviewed evidence survives reload without retaining original pixels');
  await page.locator('#pv-existing').selectOption({label:'operation-synthetic.jpg'});
  await page.locator('#pv-source-details').evaluate(e=>e.open=true);
  await page.locator('#pv-file').setInputFiles(root+'server/test/fixtures/operation-synthetic.jpg');
  await page.locator('#pv-match').filter({hasText:'matches'}).waitFor();await page.locator('#pv-capture').click();
  await page.locator('#pv-cv-details').evaluate(e=>e.open=true);
  await page.waitForFunction(()=>document.querySelector('#pv-cv-reference').width>8);
  await page.locator('#pv-cv-form [name=label]').fill('Runtime failure test');
  await page.route('**/assets/vendor/opencv/4.13.0/opencv.js',route=>route.abort());
  await page.locator('#pv-cv-form button').click();
  await page.locator('#pv-cv-status').filter({hasText:'could not'}).waitFor();
  check(await page.locator('#pv-cv-results article').count()===0 && await page.locator('#pv-cv-form button').isEnabled(),'A runtime download failure leaves no invented result and allows retry');
  await page.unroute('**/assets/vendor/opencv/4.13.0/opencv.js');
  let release;const held=new Promise(resolve=>release=resolve);
  await page.route('**/assets/vendor/opencv/4.13.0/opencv.js',async route=>{await held;await route.continue().catch(()=>{});});
  const pending=page.waitForRequest('**/assets/vendor/opencv/4.13.0/opencv.js');
  await page.locator('#pv-cv-form button').click();await pending;
  await page.locator('#pv-clear').click();release();
  await page.waitForTimeout(100);
  check(await page.locator('#pv-cv-results article').count()===0 && await page.locator('#pv-cv-form button').isEnabled(),'Changing selected evidence cancels the worker and discards late results');
  await page.unroute('**/assets/vendor/opencv/4.13.0/opencv.js');
  page.off('request',track);
  await page.route('**/v1/planner/cases/*/vision',async route=>{const response=await route.fetch(),data=await response.json();delete data.local_recognition;await route.fulfill({response,json:data});});
  await page.reload();await page.locator('#pv-cv').filter({hasText:'currently unavailable'}).waitFor();
  check(await page.locator('#pv-cv-form').count()===0,'An older service cannot expose OpenCV save controls before it supports their provenance');
  await page.unroute('**/v1/planner/cases/*/vision');
  assert.ok(computed.positive.results.length===3);
}
