(() => {
  const box=document.querySelector('#value-split');
  if(!box)return;
  const inputs=[...box.querySelectorAll('input')], out=box.querySelector('output');
  function recalc(){
    const numbers=inputs.map(i=>i.valueAsNumber);
    if(numbers.some(v=>!Number.isFinite(v)||v<0||v>1e12)||!numbers[0]){
      out.textContent='Enter one positive payment and all allocations, including any explicit zeros.';return;
    }
    const [payment,...costs]=numbers;
    const remainder=payment-costs.reduce((sum,c)=>sum+c,0);
    out.replaceChildren();
    [...costs,remainder].forEach((amount,i)=>{
      const p=document.createElement('p'), bar=document.createElement('meter');
      const name=i===costs.length?'Provider balance before other costs':inputs[i+1].labels[0].textContent;
      bar.max=payment;bar.value=Math.max(0,amount);bar.setAttribute('aria-label',name);
      p.textContent=name+' · '+amount.toLocaleString('en-US',{maximumFractionDigits:2})+' ('+(100*amount/payment).toFixed(1)+'%) ';
      if(amount>=0)p.append(bar);
      out.append(p);
    });
    if(remainder<0)out.append('Allocations exceed the payment. Check for double counting or a loss.');
  }
  box.querySelector('button').onclick=()=>{inputs.forEach((v,i)=>v.value=[100000,35000,12000,5000,18000,6000,4000][i]);recalc();};
  box.addEventListener('input',recalc);box.hidden=false;
})();
