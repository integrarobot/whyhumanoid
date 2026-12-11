/* Progressive enhancement only: no data requests; all chart values and source links exist without JavaScript. */
(function () {
  'use strict';
  var root=document.getElementById('physical-ai-explorer');
  if(!root)return;
  var filter=root.querySelector('[data-bex-filter]');
  var select=root.querySelector('#bex-task');
  if(filter&&select){
    filter.hidden=false;
    select.addEventListener('change',function(){
      root.querySelectorAll('[data-bex-task]').forEach(function(point){
        point.classList.toggle('bex-dim',select.value!=='all'&&point.getAttribute('data-bex-task')!==select.value);
      });
    });
  }
  function openModel(){
    if(!/^#model-md_[a-z0-9_]+$/.test(location.hash))return;
    var el=document.getElementById(location.hash.slice(1));
    if(el&&el.tagName==='DETAILS')el.open=true;
  }
  window.addEventListener('hashchange',openModel);openModel();
}());
