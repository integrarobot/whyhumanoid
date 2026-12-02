// Additional labs acquire their WebGL contexts only when a visitor opens them.
const details = document.querySelector('#humanoid')?.closest('.secondary-labs');
if (details) {
  let loading;
  const load = () => {
    if (!details.open || loading) return;
    loading = Promise.all([import('./lab.js'),import('./humanoid.js'),import('./newton-playback.js')]).catch(()=>{
      loading=null;
      const notice=document.createElement('p');notice.setAttribute('role','alert');
      notice.textContent='The additional experiments could not load. Close and reopen this section to try again.';
      details.append(notice);
    });
  };
  details.addEventListener('toggle',load);
  load();
}
