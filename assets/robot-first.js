(() => {
  const panel=document.querySelector('.rf-store');
  if(panel){
    const cards=[...panel.querySelectorAll('.rf-card')], filter=panel.querySelector('select'), next=panel.querySelector('.rf-more');
    let limit=8;
    const draw=()=>{
      let n=0;
      for(const card of cards){
        const matches=filter.value==='all'||Number(card.dataset[filter.value])>0;
        card.hidden=!matches||++n>limit;
      }
      next.hidden=n<=limit;
      panel.querySelector('.rf-tally').textContent=Math.min(n,limit)+' of '+n+' models';
    };
    filter.onchange=()=>{limit=8;draw()};
    next.onclick=()=>{const old=cards.filter(x=>x.hidden);limit+=24;draw();old.find(x=>!x.hidden)?.querySelector('a').focus()};
    filter.parentElement.hidden=false;
    draw();
  }
  const reveal=()=>{
    const el=document.getElementById(location.hash.slice(1));
    if(el?.closest('.rf-extras')){el.closest('.rf-extras').open=true;el.scrollIntoView()}
  };
  window.addEventListener('hashchange',reveal);
  reveal();
})();
