/* Shared pure evidence logic. No data fetching, model ranking or inferred trial counts. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.WHBenchmarkEvidence=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function compare(a,b){
  if(!a||!b)return{status:'unavailable',label:'Choose two records',reasons:['Both source records are required.']};
  if(a.id===b.id)return{status:'same_record',label:'Same record',reasons:['Select a second observation.']};
  var required=['benchmark_id','benchmark_version','metric','unit','direction','environment','embodiment','task_scope','comparability_group'];
  var missing=required.filter(function(k){return !a[k]||!b[k];});if(missing.length)return{status:'unavailable',label:'Insufficient context',reasons:missing.map(function(k){return k.replace(/_/g,' ')+' is not recorded on both sides.';})};
  var incompatible=['benchmark_id','benchmark_version','metric','unit','direction','environment','embodiment','task_scope'].filter(function(k){return a[k]!==b[k];});
  if(incompatible.length)return{status:'incompatible',label:'Different evaluation scopes',reasons:incompatible.map(function(k){return k.replace(/_/g,' ')+': '+a[k]+' versus '+b[k];})};
  var changed=['comparability_group','track','model_configuration','conditions','training_data'].filter(function(k){return(a[k]||'')!==(b[k]||'');});
  if(changed.length)return{status:'context_only',label:'Context only: configuration differs',reasons:changed.map(function(k){return 'Different '+k.replace(/_/g,' ')+'.';})};
  return{status:'same_group',label:'Same recorded comparison group',reasons:['Same recorded protocol, task, metric, embodiment and conditions.','Comparison is of configured systems; it does not isolate a causal model effect or establish statistical significance.']};
 }
 function interval(r){
  if(!r||!Number.isInteger(r.n_evals)||r.n_evals!==10||!Number.isFinite(r.value))return null;
  var k;
  if(r.benchmark_id==='bm-aa-robotics-sim'&&r.metric==='Full successes'&&r.unit==='episodes')k=r.value;
  else if(r.benchmark_id==='bm-robochallenge-table30'&&r.metric==='Success rate'&&r.unit==='%'&&r.task_scope!=='30-task aggregate')k=r.value*r.n_evals/100;
  else return null;
  if(!Number.isInteger(k)||k<0||k>r.n_evals)return null;
  var z=1.959963984540054,n=r.n_evals,p=k/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;
  return{method:'Wilson 95% binomial reference',successes:k,trials:n,lower:Math.max(0,c-h),upper:Math.min(1,c+h),assumptions:'Reference under independent Bernoulli trials with a common success probability. Not a source-reported interval, deployment guarantee or correction for correlated scenes.'};
 }
 return{compare:compare,interval:interval};
});
