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
  if (!form) return;
  const button = form.querySelector('button');
  const result = document.getElementById('enquiry-result');
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(button.disabled) return;
    const data = new FormData(form);
    const fields = ['name','email','company','tax','address','postcode','activity'].map(k=>String(data.get(k)||'').trim());
    const [name,email,company,tax,address,postcode,activity] = fields;
    const task = String(data.get('task')||'').trim();
    if(fields.some(v=>!v) || !/^(?:0[1-9]|[12]\d|3[0-46-79]|4\d|50)\d{3}$/.test(postcode)) {
      result.textContent=l('Revisa los datos y el código postal. Si tu domicilio fiscal está fuera de la Península y Baleares, escríbenos desde Contacto.', 'Check your details and postcode. For other tax addresses please use the contact link above.');
      result.focus();
      return;
    }
    button.disabled=true;
    result.textContent=l('Enviando…','Sending…');
    try {
      const r = await fetch('/v1/contact',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
        body: JSON.stringify({name,email,subject:l('Solicitud de informe de despliegue · ES','Robot deployment report request · EN')+' · '+company.slice(0,60),
          message:[l('Enviar el cuestionario de despliegue en español.', 'Send the deployment questionnaire in English.'),
            'Al recibir el cuestionario cumplimentado, iniciar el informe y facturar 1.000 € más IVA por transferencia bancaria. Entrega en 7 días desde la recepción del cuestionario cumplimentado.',
            'Razón social: '+company,'NIF: '+tax,'Domicilio fiscal: '+address,'Código postal: '+postcode,
            'Actividad: '+activity,'Trabajo: '+task].join('\n')})});
      if(r.status===200 && (await r.json()).ok===true) {
        form.reset();
        form.hidden=true;
        result.textContent=l('Gracias por ponerte en contacto con nosotros. Revisaremos tu solicitud y te responderemos en breve. Te enviaremos el cuestionario en español a ', 'Thank you for contacting us. We will review your request and get back to you shortly. We will send the English questionnaire to ')+email+'.';
      } else throw new Error('unconfirmed');
    } catch {
      result.textContent=l('No hemos podido confirmar el envío. Conservamos el texto en esta pantalla para que puedas volver a intentarlo.', 'We could not confirm delivery. Your text is still here so you can try again.');
      button.disabled=false;
    }
    result.focus();
  });
  form.hidden=false;
})();
