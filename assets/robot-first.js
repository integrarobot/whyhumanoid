(() => {
  const panel=document.querySelector('.rf-store');
  if(panel){
    const cards=[...panel.querySelectorAll('.rf-card')], filter=panel.querySelector('select'), next=panel.querySelector('.rf-more');
    // Nine cards first (a 3 x 3 grid on desktop), nine again after a filter change, then 24 more per click.
    const FIRST=9,STEP=24;
    let limit=FIRST;
    const draw=()=>{
      let n=0;
      for(const card of cards){
        const matches=filter.value==='all'||Number(card.dataset[filter.value])>0;
        card.hidden=!matches||++n>limit;
      }
      next.hidden=n<=limit;
      panel.querySelector('.rf-tally').textContent=Math.min(n,limit)+' of '+n+' models';
    };
    filter.onchange=()=>{limit=FIRST;draw()};
    next.onclick=()=>{const old=cards.filter(x=>x.hidden);limit+=STEP;draw();old.find(x=>!x.hidden)?.querySelector('a').focus()};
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
