(() => {
  const panel=document.querySelector('#commercial-alerts');
  if(!panel)return;
  const controls=panel.querySelector('[data-controls]'), q=controls.querySelector('input'), type=controls.querySelector('select');
  const status=panel.querySelector('[role=status]'), list=[...panel.querySelectorAll('[data-event]')];
  const group=panel.querySelector('.commercial-list');
  const key='whyhumanoid-commercial-v1';
  let saved=null;
  try {const x=JSON.parse(localStorage.getItem(key));if(x&&Array.isArray(x.ids)&&typeof x.q==='string'&&typeof x.kind==='string')saved=x;} catch {}
  if(saved){q.value=saved.q;type.value=saved.kind;}
  const matches=(a,query,kind)=>(!kind||a.dataset.kind===kind)&&a.dataset.party.toLowerCase().includes(query.trim().toLowerCase());
  function update(){
    let count=0,unseen=0;
    for(const a of list){
      a.hidden=!matches(a,q.value,type.value);
      if(!a.hidden) count++;
      const fresh=saved&&matches(a,saved.q,saved.kind)&&!saved.ids.includes(a.dataset.event);
      a.querySelector('mark').hidden=!fresh;
      if(fresh)unseen++;
    }
    status.textContent=count+' matching signals. '+(saved?unseen+' changes since you saved your alert for '+(saved.q||'all parties')+' · '+(saved.kind||'all signals')+'.':'No alert saved on this browser.');
  }
  controls.addEventListener('input',update);
  controls.querySelector('[data-save]').onclick=()=>{
    try{
      const data={q:q.value.trim(),kind:type.value,ids:list.map(a=>a.dataset.event)};
      localStorage.setItem(key,JSON.stringify(data));saved=data;update();
    }catch{status.textContent='Browser storage unavailable. Alert was not saved.';}
  };
  controls.querySelector('[data-clear]').onclick=()=>{
    try{localStorage.removeItem(key);saved=null;q.value='';type.value='';update();}catch{status.textContent='Browser storage unavailable.';}
  };
  controls.hidden=false;update();
  if(location.hash!=='#commercial-alerts'&&!saved)group.open=false;
  controls.addEventListener('input',()=>{group.open=true;});
  window.addEventListener('hashchange',()=>{if(location.hash==='#commercial-alerts')group.open=true;});
})();
