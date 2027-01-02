// Compare equivalent cover and dates. All costs in cents. Days without logs are unknown.
(() => {
  'use strict';
  const fields=['flat','base','day','logged','unknown'];
  const defaults={flat:65000,base:25000,day:500,logged:60,unknown:30};
  function bill(v){
    if(!fields.every(k=>Number.isSafeInteger(v[k]))||v.flat<=0||v.base<0||v.day<0||
       Math.max(v.flat,v.base)>1e8||v.day>1e6||v.logged<0||v.unknown<0||v.logged+v.unknown>365)return null;
    const {flat,base,day,logged,unknown}=v;
    const low=base+logged*day, high=low+unknown*day;
    // The first strictly more expensive whole day differs from an exact tie.
    const delta=flat-base;
    const tie=day>0&&delta>=0&&delta<=365*day&&delta%day===0 ? delta/day : null;
    const first=delta<0 ? 0 : day>0&&delta<365*day ? Math.floor(delta/day)+1 : null;
    const rows=[flat,low,high];
    const widths=rows.map(x=>Math.round(x/Math.max(...rows)*10000)/100);
    return {flat,low,high,tie,first,widths};
  }
  const usd=cents=>'$'+(cents/100).toLocaleString('en-US',{minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2});
  const days=n=>n+(n===1?' day':' days');
  function explain(v){
    const s=bill(v);
    if(!s)return null;
    const {flat,low,high,tie,first}=s;
    const crossover=v.day===0&&flat===v.base?'Both prices are equal at every usage level.':
      first===0?'The base alone exceeds the annual price.':
      (tie===null?'':'The prices match at '+days(tie)+'. ')+
      (first===null?'The usage bill never exceeds the flat price in this year.':
       'The flat price costs less at '+days(first)+' or more.');
    const headline=low<flat&&high>flat?'Missing days can reverse the result':
      low===flat&&high===flat?'Both options cost the same':
      high<flat?'Usage costs less':low>flat?'The flat price costs less':
      high===flat?'Usage costs the same or less':'The flat price costs the same or less';
    const compare=x=>x===flat?'the same as':usd(Math.abs(x-flat))+(x<flat?' less than':' more than');
    const words='At '+days(v.logged)+', you pay '+compare(low)+' the flat price.'+
      (v.unknown?' At '+days(v.logged+v.unknown)+', you pay '+compare(high)+' the flat price.':'');
    return {...s,headline,crossover,detail:words};
  }
  function exportRows(v){
    const s=bill(v);
    if(!s)throw Error('Check prices and days');
    const header='case,currency,days_in_year,flat_annual,base_annual,each_day,logged_days,unverified_days,charged_days,usage_annual,usage_minus_flat,within_input_range';
    const money=x=>(x/100).toFixed(2);
    return [header,...Array.from({length:366},(_,i)=>[
      'Illustration only','USD',365,money(v.flat),money(v.base),money(v.day),v.logged,v.unknown,i,
      money(v.base+i*v.day),money(v.base+i*v.day-v.flat),i>=v.logged&&i<=v.logged+v.unknown?'yes':'no'
    ].join(','))].join('\n')+'\n';
  }
  if(typeof document==='undefined'){
    globalThis.whyhumanoidUsage={bill,explain,fields,defaults,usd,days,exportRows};
    return;
  }
  const $=id=>document.getElementById('usage-'+id);
  if(!$('pricing'))return;
  function read(){
    const obj={};
    for(const k of fields){
      const el=$(k);
      const n=el.valueAsNumber;
      const ok=el.validity.valid&&Number.isFinite(n);
      el.setAttribute('aria-invalid',String(!ok));
      obj[k]=ok?(k==='logged'||k==='unknown'?n:Math.round(n*100)):NaN;
    }
    return obj;
  }
  function refresh(){
    const v=read(),s=explain(v);
    const overlap=Number.isFinite(v.logged+v.unknown)&&v.logged+v.unknown>365;
    if(overlap)for(const k of ['logged','unknown'])$(k).setAttribute('aria-invalid','true');
    $('bad').textContent=s?'':overlap?'The two day counts together cannot exceed 365.':
      'Enter all five values. Use whole days, amounts with at most two decimals and a positive annual price. Check the limits shown below.';
    $('result').hidden=!s;
    $('save').disabled=!s;
    if(!s)return;
    for(const k of ['headline','detail','crossover'])$(k).textContent=s[k];
    $('low-label').textContent=days(v.logged);
    $('high-label').textContent=days(v.logged+v.unknown);
    for(const [i,k] of ['flat','low','high'].entries()){
      $(k+'-amount').textContent=usd(s[k]);
      $(k+'-bar').setAttribute('width',s.widths[i]);
    }
    $('low-note').textContent=usd(v.base)+' + '+v.logged+' × '+usd(v.day);
    $('high-note').textContent=v.unknown?'Counting '+days(v.unknown)+' without logs':'No unverified days';
  }
  for(const k of fields)$(k).addEventListener('input',refresh);
  $('reset').addEventListener('click',()=>{
    for(const k of fields)$(k).value=defaults[k]/(k==='logged'||k==='unknown'?1:100);
    refresh();
  });
  $('save').addEventListener('click',()=>{
    const v=read();
    if(!bill(v)){refresh();return;}
    const url=URL.createObjectURL(new Blob([exportRows(v)],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');
    a.href=url;
    a.download='whyhumanoid-usage-scenario.csv';
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  });
  refresh();
})();
