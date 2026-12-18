(() => {
  const es = document.documentElement.lang === 'es';
  const l = (a,b) => es ? a : b;
  const section = document.getElementById('payback');
  const values = [...section.querySelectorAll('input')];
  const output = section.querySelector('[role=status]');
  const currency = new Intl.NumberFormat(l('es-ES','en-IE'), {style:'currency',currency:'EUR',maximumFractionDigits:0});
  const years = new Intl.NumberFormat(l('es-ES','en-GB'), {maximumFractionDigits:2});
  function calculate() {
    const [cost,avoided,operation,target] = values.map(el=>Number(el.value));
    if (values.some(el=>!el.validity.valid) || !cost || !target || target>100) {
      output.textContent = l('Completa los cuatro campos. Indica una inversión positiva y un plazo de 1 a 100 años.', 'Complete all fields. Use a positive investment and a target of 1 to 100 years.');
      return;
    }
    const net = avoided-operation;
    const saved = currency.format(net);
    if (net<=0) {
      output.textContent = l('Ahorro anual neto de '+saved+'. La inversión no se recupera con estos gastos.', 'Net annual savings of '+saved+'. There is no payback with these costs.');
      return;
    }
    const time = cost/net<0.01 ? '<0.01' : years.format(cost/net);
    const limit = currency.format(net*target);
    output.textContent = l('Ahorrarías '+saved+' al año. Recuperarías la inversión en '+time+' años. Para cumplir el plazo, podrías invertir hasta '+limit+'.',
      'You would save '+saved+' a year. Simple payback is '+time+' years. Your target allows an investment of up to '+limit+'.');
  }
  section.addEventListener('input',calculate);
  section.querySelector('button').addEventListener('click',()=>{ for(const input of values) input.value=input.defaultValue; calculate(); });
  calculate();
  section.hidden = false;
  const form = document.getElementById('deployment-enquiry');
  const button = form.querySelector('button');
  const result = document.getElementById('enquiry-result');
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(button.disabled) return;
    const data = new FormData(form);
    const [name,email,company,country,task] = ['name','email','company','country','task'].map(k=>data.get(k).trim());
    if(!name || !company || !country || task.length<10) {
      result.textContent=l('Completa tus datos y describe la tarea con al menos diez caracteres.', 'Complete your details and describe your task in at least ten characters.');
      result.focus();
      return;
    }
    button.disabled=true;
    result.textContent=l('Enviando…','Sending…');
    try {
      const r = await fetch('/v1/contact',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
        body: JSON.stringify({name,email,subject:l('Consulta sobre informe de despliegue','Robot deployment report enquiry'),
          message:[l('Consulta previa en español','Pre-sale enquiry in English'),company,country,task].join('\n')})});
      if(r.status===200 && (await r.json()).ok===true) {
        form.reset();
        form.hidden=true;
        result.textContent=l('Consulta enviada. Te responderemos por correo. No se ha realizado ningún pedido.', 'Enquiry sent. We will reply by email. No order has been placed.');
      } else throw new Error('unconfirmed');
    } catch {
      result.textContent=l('No hemos podido confirmar el envío. Conservamos el texto en esta pantalla para que puedas volver a intentarlo.', 'We could not confirm delivery. Your text is still here so you can try again.');
      button.disabled=false;
    }
    result.focus();
  });
  form.hidden=false;
})();
