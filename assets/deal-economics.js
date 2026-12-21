// One year, one currency, accepted output only. No project data leaves this page.
(function () {
  const fields = [
    ['demand','Annual demand (tasks)',250000],['months','Active months',10],['days','Days per active month',25],['hours','Scheduled hours per day',10],['rate','Accepted tasks per scheduled hour, including downtime',100],
    ['avoid','Avoidable cost per accepted task',.50],['price','Service fee per accepted task',.32],['retained','Other retained cost per task',.06],['buyer','Buyer integration and fixed costs per year',24000],
    ['unit','Provider variable cost per task',.12],['fleet','Annual capital charge, insurance and financing',35000],['support','Annual field service, travel and parts',15000],['setup','First site engineering hours',200],['next','Repeat site engineering hours',100],['life','Engineering recovery period (years)',1],['wage','Engineering cost per hour',50],
    ['assists','Interventions per 1,000 accepted tasks',0],['minutes','Minutes per intervention',0],['remote','Support cost per hour',0],['peak','Peak concurrent operators required',0],
    ['cash','Upfront cash outlay before operations',50000],['delay','Operating months before first receipt',1],['deposit','Advance payment',0],['rights','Annual net data licence contribution, if authorised',12000]
  ];
  function model(x) {
    for(const [k] of fields) if(!Number.isFinite(x[k])||x[k]<0||x[k]>1e10)throw Error('Enter non-negative values up to 10 billion for every field.');
    if(!Number.isInteger(x.months)||!Number.isInteger(x.days)||!Number.isInteger(x.demand)||!x.months||x.months>12||x.days>31||x.hours>24||x.life<1||x.delay>x.months||!Number.isInteger(x.peak))throw Error('Use 1–12 active months, up to 31 days and 24 hours, at least one recovery year, whole operators and a delay within the active period.');
    const capacity=Math.floor(x.months*x.days*x.hours*x.rate), q=Math.floor(Math.min(capacity,x.demand));
    if(!Number.isSafeInteger(q)||!Number.isSafeInteger(capacity)||!q)throw Error('Use a positive, feasible number of whole tasks.');
    const assist=x.assists*x.minutes/60000*x.remote, variable=x.unit+assist;
    const fixed=x.fleet+x.support+x.setup*x.wage/x.life, repeat=fixed+(x.next-x.setup)*x.wage/x.life;
    const buyer=x.avoid-x.retained-x.price, provider=x.price-variable;
    const threshold=(m,c)=>m<0?null:c===0?0:m===0?null:Math.ceil(Number((c/m).toPrecision(14)));
    return {capacity,q,unmet:Math.ceil(x.demand)-q,saving:buyer*q-x.buyer,result:provider*q-fixed,repeat:provider*q-repeat,
      licensed:provider*q-fixed+x.rights,min:variable+fixed/q,max:x.avoid-x.retained-x.buyer/q,
      buyerBreak:threshold(buyer,x.buyer),providerBreak:threshold(provider,fixed),hours:q*x.assists*x.minutes/60000,
      cash:Math.max(0,x.cash-x.deposit+(q*variable+x.support)*x.delay/x.months)};
  }
  if(typeof module!=='undefined'){module.exports={fields,model};return;}
  const root=document.getElementById('deal-model');if(!root)return;
  function openModel(){if(location.hash==='#deal-model')root.open=true;}
  openModel();window.addEventListener('hashchange',openModel);
  const form=root.querySelector('form'), out=root.querySelector('output');
  const fmt=n=>n===null?'No viable volume':n.toLocaleString('en-US',{maximumFractionDigits:6});
  function render(){
    out.replaceChildren();
    try{
      const x=Object.fromEntries(fields.map(([k])=>[k,form.elements.namedItem(k).valueAsNumber]));
      const m=model(x);
      const lines=[
        ['Accepted tasks / capacity / unmet demand',[m.q,m.capacity,m.unmet].map(fmt).join(' / ')],
        ['Buyer annual savings',fmt(m.saving)],['Provider annual result before data',fmt(m.result)],
        ['Provider result at a comparable repeat site',fmt(m.repeat)],['Provider including data revenue at first site',fmt(m.licensed)],
        ['Minimum provider fee / maximum buyer fee before data',fmt(m.min)+' / '+fmt(m.max)],
        ['Pricing at this volume',m.min>m.max?'No common price covers both sides':'A shared break-even range exists'],
        ['Buyer / provider break-even tasks',fmt(m.buyerBreak)+' / '+fmt(m.providerBreak)],
        ['Support hours / peak staff assumption',fmt(m.hours)+' / '+fmt(x.peak)],['Estimated cash needed before first receipt',fmt(m.cash)]];
      for(const [label,value] of lines){const p=document.createElement('p');p.textContent=label+': '+value;out.append(p);}
    }catch(e){out.textContent=e.message;}
  }
  form.addEventListener('input',render);
  form.addEventListener('submit',e=>{e.preventDefault();render();});
  form.querySelector('button').onclick=()=>{for(const [k,,v] of fields)form.elements.namedItem(k).value=v;render();};
  form.onreset=()=>out.replaceChildren();
  form.hidden=false;
})();
