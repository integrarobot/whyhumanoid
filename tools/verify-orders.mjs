#!/usr/bin/env node
// Real-browser regression of information-first company reports against staging-local.mjs.
// Local synthetic companies and signed simulated payments only. Legacy and thesis contracts are tested by server/test/orders.test.js.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const i=process.argv.indexOf('--base'), BASE=i<0?'http://localhost:8788':process.argv[i+1];
const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
let checks=0;
const check=(condition,message)=>{assert.ok(condition,message);checks++;};
async function signIn(context,email,destination='#reports') {
 const page=await context.newPage();await page.goto(BASE+'/app/'+destination);
 await page.fill('#email',email);await page.click('#signin-form button');
 const link=await (await fetch(BASE+'/dev/magic?email='+encodeURIComponent(email))).text();
 await page.goto('about:blank');await page.goto(link.trim().replace(/^https?:\/\/[^/]+/,BASE));await page.click('#confirm-login-btn');await page.waitForSelector('#who:not([hidden])');return page;
}
async function api(page,path,method='GET',body) {
 const token=await page.evaluate(()=>localStorage.getItem('wh_session'));
 const res=await fetch(BASE+path,{method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return {status:res.status,data:await res.json()};
}
try {
 const buyer=await browser.newContext({viewport:{width:1440,height:1000}}), ops=await browser.newContext();
 const page=await signIn(buyer,`intake-browser-${Date.now()}@example.com`),operator=await signIn(ops,'operator@example.com');
 const errors=[],requestIds=[];page.on('pageerror',e=>errors.push(e.message));
 for(const service of ['humanoid-adoption-assessment','component-manufacturing-study']) {
  await page.goto(BASE+'/app/#reports?service='+service);await page.waitForSelector('.intake-start');
  check(!(await page.$('.ord-buy')),'no pre-review company payment button');
  await page.click('.intake-start');await page.waitForSelector('#q-form');const id=page.url().split('#requests/')[1];
  check(Boolean(id),'private request created'); requestIds.push(id);
  await page.fill('#q-company_name','Example Intake Manufacturing');await page.click('#request-save-now');await page.waitForFunction(()=>document.querySelector('#request-save')?.textContent==='Draft saved.');
  await page.reload();await page.waitForSelector('#q-form');check(await page.inputValue('#q-company_name')==='Example Intake Manufacturing','draft survives reload');
  await page.click('#q-form button[type=submit]');await page.waitForSelector('#request-edit');check(!(await page.$('#request-submit')),'missing answers prevent submit');
  await page.click('#request-edit');await page.waitForSelector('#q-form');
  const form=(await api(page,'/v1/reports/questionnaire/'+service+'?intake=1')).data;
  for(const f of form.fields.filter(f=>f.required)) {
   if(f.kind==='ack') await page.check('#q-'+f.id);
   else if(f.kind==='select')await page.selectOption('#q-'+f.id,f.options[0][0]);
   else if(f.kind==='tasks')await page.fill('#q-'+f.id+'-0','Move totes at packing; 8 kg, variable throughput and exceptions.');
   else await page.fill('#q-'+f.id,f.unknown?'Unknown':'Synthetic browser answer for '+f.label);
  }
  for(const width of [320,390,1440]) {await page.setViewportSize({width,height:1000});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'form fits '+width+'px');}
  await page.click('#q-form button[type=submit]');await page.waitForSelector('#request-submit');await page.click('#request-submit');await page.waitForFunction(()=>document.querySelector('#db-panel')?.textContent.includes('Information submitted for our review.'));
  check((await api(page,'/v1/reports/orders','POST',{service,request_id:id})).status===409,'server refuses payment before approval');
  await operator.goto(BASE+'/app/#ops/requests/'+id);await operator.waitForSelector('[data-review=needs_information]');await operator.fill('#review-note','Please confirm the baseline period.');await operator.click('[data-review=needs_information]');await operator.waitForFunction(()=>document.querySelector('#db-panel')?.textContent.includes('needs information'));
  await page.reload();await page.waitForSelector('#q-form');check((await page.textContent('#db-panel')).includes('Please confirm the baseline period.'),'review note reaches company');
  await page.fill('#q-company_name','Example Intake Revised');await page.click('#q-form button[type=submit]');await page.waitForSelector('#request-submit');await page.click('#request-submit');await page.waitForFunction(()=>document.querySelector('#db-panel')?.textContent.includes('Information submitted for our review.'));
  await operator.reload();await operator.waitForSelector('#review-sufficient');await operator.check('#review-sufficient');await operator.click('[data-review=approve]');await operator.waitForFunction(()=>document.querySelector('#db-panel')?.textContent.includes('approved'));
  await page.reload();await page.waitForSelector('#request-pay');check(!(await page.$('#q-form')),'approved snapshot locked');
  await page.click('#request-pay');await page.waitForURL(/dev\/report-checkout/);await page.click('#pay');await page.waitForFunction(()=>document.querySelector('#db-panel')?.textContent.includes('24-hour delivery period started with confirmed payment'));
  const oid=page.url().split('#reports/')[1];const order=(await api(page,'/v1/reports/orders/'+oid)).data.order;
  check(order.status==='awaiting_report'&&order.due_at-order.paid_at===86400,'paid report has fixed payment-based 24h deadline');
  check(!(await page.$('#q-form')),'no second questionnaire after payment');
 }
 const mails=await(await fetch(BASE+'/dev/mails')).json();
 check(mails.filter(m=>m.to==='javier@integrarobot.com'&&m.subject.includes('Information to review')&&requestIds.some(id=>m.text.includes(id))).length===4,'both service revisions emailed in full to support');
 check(mails.filter(m=>m.subject.startsWith('Payment link ready')&&requestIds.some(id=>m.text.includes(id))).length===2,'payment invitations follow operator approval');
 check(!errors.length,'no browser exceptions: '+errors.join('; '));
 console.log(JSON.stringify({ok:true,checks,flow:'information -> email -> human review -> payment -> report',live_charges:0}));
} finally {await browser.close();}
