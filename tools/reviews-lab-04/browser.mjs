import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
export async function browser(mf,host,target,token){
 const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--disable-background-networking']})
 try{
 const ctx=await b.newContext({viewport:{width:1280,height:1100}})
 await ctx.addCookies([{name:'__Host-wh_session',value:token,url:host+'/',secure:true,httpOnly:true,sameSite:'Strict'}])
 let lost=true
 await ctx.route('**/*',async route=>{
  const req=route.request()
  if(req.url()===host+'/planner')return route.fulfill({contentType:'text/html',body:readFileSync('panel.html','utf8').replaceAll('CASE_BINDING',target)})
  if(req.url()!==host+'/planner/review')return route.abort()
  const headers=await req.allHeaders()
  const res=await mf.dispatchFetch(req.url(),{method:'POST',body:req.postData(),headers:{cookie:headers.cookie||'',origin:headers.origin,'content-type':headers['content-type']}})
  const body=await res.text()
  if(lost&&res.ok){lost=false;return route.abort()}
  return route.fulfill({status:res.status,contentType:'application/json',body})
 })
 const p=await ctx.newPage();p.setDefaultTimeout(4000);await p.goto(host+'/planner')
 for(const el of await p.locator('#dimensions select').all())await el.selectOption('4')
 await p.check('#identity');await p.check('#process');await p.check('#cohort')
 await p.click('#save');await p.waitForSelector('text=Unconfirmed');assert.equal(lost,false)
 await p.reload();await p.click('#retry');await p.waitForSelector('text=Current · pending')
 await p.screenshot({path:'desktop.png',fullPage:true})
 await p.setViewportSize({width:390,height:850});await p.click('#remove');await p.waitForSelector('text=Current · withdrawn')
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await p.screenshot({path:'mobile.png',fullPage:true})
 console.log('Browser session cookie → workerd: lost response, reload and receipt lookup, stale withdrawal, 1280/390 OK')
 }finally{await b.close()}
}
