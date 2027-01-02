// The claims, renewal and billing examples have different denominators.
// No value from this illustration feeds the five-segment market model.
(() => {
  'use strict';
  function annualLoss(lowerPct, mileage, severity) {
    if (![lowerPct,mileage,severity].every(Number.isFinite) || lowerPct<0 ||
        lowerPct>=100 || mileage<=0 || severity<=0) return null;
    const perMile=100-lowerPct;
    return {perMile,annual:perMile*mileage*severity,tie:100/(perMile*mileage)};
  }
  function renewal(cut, growth) {
    if (![cut,growth].every(Number.isFinite) || cut<0 || cut>=100 || growth< -100) return null;
    const volume=(100-cut)*(1+growth/100);
    return {volume, growthNeeded:100*cut/(100-cut)};
  }
  function bill(fixed,eligible,discount) {
    if (![fixed,eligible,discount].every(x=>Number.isFinite(x)&&x>=0&&x<=100)) return null;
    const metered=100-fixed;
    const saving=metered*(eligible/100)*(discount/100);
    return {saving,total:100-saving};
  }
  const format=(x,d=1)=>Number(x).toFixed(d);
  const label=x=>x>0 && x<.05?'<0.1':format(x);
  if (typeof document==='undefined') {
    globalThis.whyhumanoidAutonomy={annualLoss,renewal,bill,format,label};
    return;
  }
  const root=document.getElementById('motor-autonomy');
  if (!root) return;
  const field=id=>root.querySelector('#av-'+id);
  const write=(id,value)=>{field(id).textContent=value};
  const width=(id,ratio)=>field(id).querySelector('rect.mr-fill').setAttribute('width',String(100*ratio));
  function panel(id,update) {
    const form=field(id+'-inputs'), results=field(id+'-results');
    const inputs=[...form.querySelectorAll('input')];
    const select=form.querySelector('select');
    function refresh() {
      let valid=true;
      for(const f of inputs){
        const ok=f.validity.valid && Number.isFinite(f.valueAsNumber);
        f.setAttribute('aria-invalid',String(ok));
        valid=valid && ok;
      }
      field(id+'-error').hidden=valid;
      results.hidden=!valid;
      if(valid)update(...inputs.map(f=>f.valueAsNumber),select?.selectedOptions[0]);
    }
    form.addEventListener('input',refresh);
    if(select) select.addEventListener('change',refresh);
    field(id+'-reset').addEventListener('click',()=>{
      for(const f of inputs)f.value=f.defaultValue;
      if(select) select.selectedIndex=0;
      refresh();
    });
    refresh();
    form.hidden=false;
  }
  panel('premium',(growth,cut)=>{
    const x=renewal(cut,growth);
    write('book',label(x.volume));
    write('hurdle',label(x.growthNeeded)+'%');
    const gap=x.volume-100;
    write('change',Math.abs(gap)<1e-8?'unchanged':label(Math.abs(gap))+'% '+(gap>0?'higher':'lower'));
  });
  panel('risk',(mileage,severity,option)=>{
    const pd=annualLoss(Number(option.dataset.pd),mileage,severity);
    const bi=annualLoss(Number(option.dataset.bi),mileage,severity);
    const ceiling=Math.max(100,pd.annual,bi.annual);
    write('base-label',option.textContent);
    write('scale',label(ceiling));
    width('human-bar',100/ceiling);
    for(const [id,x] of [['pd',pd],['bi',bi]]){
      write(id+'-frequency',label(x.perMile));
      write(id+'-loss',label(x.annual));
      write(id+'-tie',format(x.tie,2)+'×');
      width(id+'-bar',x.annual/ceiling);
    }
  });
  panel('bill',(fixed,eligible)=>{
    const x=bill(fixed,eligible,50);
    write('bill-amount',label(x.total));
    write('saving',label(x.saving)+'%');
  });
})();
