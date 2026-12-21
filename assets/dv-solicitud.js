// Account-bound checkout and paid industrial brief. Existing pre-payment requests remain readable.
(() => {
  'use strict';
  const SERVICE = 'component-manufacturing-study';
  const root = document.getElementById('dv-request');
  if (!root) return;
  const $ = (id) => document.getElementById('dv-' + id);
  const form = $('form');
  const params = () => new URLSearchParams(location.hash.slice(1));
  let pending = params().get('login');
  let wanted = params().get('solicitud');
  const lead=$('lead'), result=$('result'), submit=lead.querySelector('button');
  if(!pending && !wanted && !params().get('pedido')){
    submit.disabled=false;
    lead.addEventListener('submit',async e=>{
      e.preventDefault();
      if(submit.disabled)return;
      const data=new FormData(lead);
      const fields=['person','email','company','tax','address','postcode','activity'].map(k=>String(data.get(k)||'').trim());
      const [name,email,company,tax,address,postcode,activity]=fields;
      const report=text=>{result.textContent=text; result.focus()};
      if(fields.some(v=>!v))return report('Indica la actividad de la empresa y completa los datos de contacto y facturación.');
      if(!/^(?:0[1-9]|[12]\d|3[0-46-79]|4\d|50)\d{3}$/.test(postcode))return report('Comprueba el código postal. El servicio está disponible para empresas de la Península y Baleares.');
      submit.disabled=true;
      result.textContent='Enviando la solicitud…';
      const response=await api('contact',{name,email,subject:'Solicitud de informe de diversificación industrial · '+company.slice(0,60),
        message:['Enviar el cuestionario por correo. Al recibir las respuestas, comenzar el informe y emitir la factura. Plazo máximo de entrega de 7 días desde la recepción del cuestionario cumplimentado.','Razón social: '+company,'NIF: '+tax,'Domicilio fiscal: '+address,'Código postal: '+postcode,'Pago por transferencia. 1.000 € más IVA.','Actividad de la empresa: '+activity].join('\n')});
      if(response.status===200 && response.data.ok===true){
        lead.hidden=true;
        document.querySelector('.dv-request-head h1').after($('inquiry'));
        report('Hemos recibido tu solicitud. Te enviaremos el cuestionario sobre la actividad de tu empresa a '+email+'.');
        window.scrollTo({top:0,behavior:'instant'});
      }else{
        submit.disabled=false;
        report(response.status===429?'Has alcanzado el límite de solicitudes. Inténtalo más tarde.':'No hemos podido confirmar el envío. Conservamos los datos en esta pantalla para que puedas volver a intentarlo.');
      }
    });
    return;
  }
  $('inquiry').hidden=true;
  root.hidden=false;
  document.querySelector('.dv-request-head').hidden=true;
  let current = null;
  let orderId = params().get('pedido');
  const orderPath = () => 'reports/orders/'+encodeURIComponent(orderId);
  function renderOrder(o) {
    if(o.service!==SERVICE || o.form_version!=='dv-paid.es.1') { say('Comprueba el enlace del pedido.'); return; }
    if(!o.paid_at){ say('El pago no se ha confirmado. Actualiza la página para volver a comprobarlo.'); return; }
    current = o; orderId=o.id;
    history.replaceState(null,'',location.pathname+'#pedido='+encodeURIComponent(o.id));
    const editable=o.status==='awaiting_questionnaire';
    fill(o.answers);
    for(const el of fields()) el.disabled=!editable;
    $('submit').hidden=$('save').hidden=!editable;
    form.hidden=false;
    say((editable?'Pago confirmado. Completa ya los datos de tu planta. ':'Cuestionario recibido. ')+'Fecha de entrega: '+new Date(o.due_at*1000).toLocaleString('es-ES',{timeZone:'Europe/Madrid'})+' (Madrid).');
    note('Pedido '+o.id);
  }
  if (pending) history.replaceState(null, '', location.pathname + (wanted ? '#solicitud=' + encodeURIComponent(wanted) : ''));
  const say = (text) => { $('status').textContent = text; };
  const note = (text) => { $('form-status').textContent = text; };
  async function api(path, body) {
    try {
      const r = await fetch('/v1/' + path, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store', headers: body === undefined ? {} : { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      return { status: r.status, data: await r.json().catch(() => ({})) };
    } catch { return { status: 0, data: {} }; }
  }
  const failure = (r) => r.status === 429 ? 'Demasiadas solicitudes. Inténtalo de nuevo más tarde.' : r.status === 503 ? 'Las solicitudes no están disponibles en este momento. Inténtalo más tarde.' : 'No hemos podido completar este paso. Inténtalo de nuevo o escribe a javier@integrarobot.com.';
  const PROBLEMS = { required: 'Este campo es obligatorio.', too_long: 'El texto es demasiado largo.', not_an_option: 'Elige una de las opciones.', not_a_web_address: 'Escribe una dirección web completa, que empiece por https://.', must_be_true: 'Marca la casilla para confirmar.', not_text: 'Revisa este campo.' };
  const STATUS = {
    draft: 'Borrador privado. Completa el formulario y envíalo para revisión. No se cobra nada.',
    submitted: 'Recibido. Revisaremos si la información es suficiente y te escribiremos por correo. No se ha cobrado nada ni ha empezado ningún plazo.',
    needs_information: 'Necesitamos más información. Revisa la nota, completa el formulario y vuelve a enviarlo.',
    approved: 'Tu información está aprobada. Te escribiremos por correo con los pasos para el pago cuando el pago en euros esté abierto.',
    rejected: 'Ahora mismo no podemos preparar este informe. Revisa el correo que te hemos enviado.',
    paid: 'Pago confirmado. Te enviaremos el informe por correo dentro del plazo acordado.',
  };
  const fields = () => [...form.querySelectorAll('[name]')];
  function read() {
    const answers = {};
    for (const el of fields()) {
      if (el.type === 'checkbox') { if (el.checked) answers[el.name] = true; }
      else if (el.value.trim()) answers[el.name] = el.value.trim();
    }
    return answers;
  }
  function fill(answers = {}) {
    for (const el of fields()) {
      if (el.type === 'checkbox') el.checked = answers[el.name] === true;
      else el.value = typeof answers[el.name] === 'string' ? answers[el.name] : '';
    }
  }
  function clearProblems() {
    for (const p of form.querySelectorAll('.dv-error')) { p.hidden = true; p.textContent = ''; }
    for (const el of fields()) el.removeAttribute('aria-invalid');
  }
  function showProblems(problems) {
    clearProblems();
    let first = null;
    for (const { field, problem } of problems || []) {
      const el = form.querySelector(`[name="${CSS.escape(field)}"]`), p = $(field + '-error');
      if (!el || !p) continue;
      el.setAttribute('aria-invalid', 'true');
      p.textContent = PROBLEMS[problem] || PROBLEMS.not_text; p.hidden = false;
      first ??= el;
    }
    first?.focus();
    note(first ? 'Revisa los campos marcados.' : 'Revisa el formulario.');
  }
  function render(request) {
    current = request;
    if (location.hash !== '#solicitud=' + request.id) history.replaceState(null, '', location.pathname + '#solicitud=' + encodeURIComponent(request.id));
    const editable = Boolean(request.editable);
    fill(request.answers);
    for (const el of fields()) el.disabled = !editable;
    $('submit').hidden = $('save').hidden = !editable;
    form.hidden = false;
    say(STATUS[request.status] || 'Estado de la solicitud: ' + request.status + '.');
    note(request.review_note ? 'Nota de la revisión: ' + request.review_note : 'Solicitud ' + request.id + ' · revisión ' + request.revision + '.');
  }
  async function load() {
    if(orderId) {
      const r=await api(orderPath()+'/reconcile',{});
      if(r.status===200 && r.data.order) renderOrder(r.data.order);
      else say('No hemos encontrado el pedido en esta cuenta. Comprueba el correo de compra.');
      return;
    }
    if (wanted) {
      const r = await api('reports/requests/' + encodeURIComponent(wanted));
      if (r.status === 200 && r.data.request) {
        if (!/\.es\.\d+$/.test(r.data.request.form_version || '')) { say('Esta solicitud se hizo en inglés. Ábrela en tu cuenta.'); $('account').innerHTML = '<a href="/app/#requests/' + encodeURIComponent(wanted) + '" hreflang="en">Abrir la solicitud en tu cuenta (en inglés)</a>'; return; }
        for(const group of form.querySelectorAll('fieldset')) if(group.querySelector('[name="experience"]')) group.remove();
        render(r.data.request); return;
      }
      if (r.status !== 404) { say(failure(r)); return; }
      wanted = null;
    }
    const r=await api('reports/orders');
    if(r.status!==200){say(failure(r));return}
    const open=r.data.orders.find(o=>o.service===SERVICE && o.currency==='EUR' && !o.request_id && o.status==='awaiting_questionnaire');
    if(open){ orderId=open.id; return load(); }
    say('No hay cuestionarios pendientes en esta cuenta.');
  }
  async function refresh() {
    root.setAttribute('aria-busy', 'true');
    for (const id of ['login', 'confirm', 'account', 'form', 'signout']) $(id).hidden = true;
    if (pending) { $('confirm').hidden = false; say('Pulsa para confirmar tu acceso.'); root.setAttribute('aria-busy', 'false'); return; }
    const me = await api('me');
    if (me.status === 401) { $('login').hidden = false; say('Entra con tu correo para abrir tu solicitud privada. No necesitas suscripción.'); }
    else if (me.status === 0 || me.status === 404) {
      // No server (offline, or a static copy for review): the questions stay readable, nothing can be sent.
      form.hidden = false; for (const el of fields()) el.disabled = true; $('submit').hidden = $('save').hidden = true;
      say('Ahora no podemos conectar con el servidor. Puedes leer las preguntas; para enviarlas, vuelve a intentarlo más tarde.');
    }
    else if (me.status !== 200) say(failure(me));
    else { $('account').hidden = $('signout').hidden = false; $('account').textContent = 'Has entrado como ' + me.data.email; await load(); }
    root.setAttribute('aria-busy', 'false');
  }
  async function busy(button, action) { button.disabled = true; try { await action(); } finally { button.disabled = false; } }
  $('login').addEventListener('submit', (e) => {
    e.preventDefault(); const b = $('login').querySelector('button');
    busy(b, async () => { const r = await api('auth/magic-link', { email: $('email').value, return_to: 'diversificacion-es' }); say(r.status === 202 ? 'Revisa tu correo: te hemos enviado el enlace de acceso. Funciona una vez y caduca en 15 minutos.' : failure(r)); });
  });
  $('confirm').addEventListener('click', () => busy($('confirm'), async () => {
    const r = await api('auth/redeem', { token: pending });
    if (r.status === 200) { pending = null; await refresh(); }
    else if ([400, 401].includes(r.status)) { pending = null; await refresh(); say('Este enlace ha caducado o ya se usó. Pide uno nuevo.'); }
    else say(failure(r));
  }));
  $('save').addEventListener('click', () => busy($('save'), async () => {
    if (!current) return;
    const r = await api((orderId?orderPath():'reports/requests/' + encodeURIComponent(current.id)) + '/draft', { answers: read() });
    if (r.status === 200 && r.data.saved) { clearProblems(); note('Borrador guardado.'); }
    else if (r.status === 200) showProblems(r.data.problems); else note(failure(r));
  }));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    busy($('submit'), async () => {
      if (!current) return;
      const r = await api((orderId?orderPath():'reports/requests/' + encodeURIComponent(current.id)) + '/submit', { answers: read() });
      if(orderId && r.status===200 && r.data.order){ clearProblems();renderOrder(r.data.order);return; }
      if (r.status === 200 && r.data.request) { clearProblems(); render(r.data.request); $('status').focus?.(); }
      else if (r.status === 422) showProblems(r.data.problems); else note(failure(r));
    });
  });
  $('signout').addEventListener('click', () => busy($('signout'), async () => {
    const r = await api('auth/logout', {}); if ([200, 401].includes(r.status)) { current = null; await refresh(); } else say(failure(r));
  }));
  addEventListener('hashchange', () => {
    const p = params(), token = p.get('login');
    if (token) { pending = token; wanted = p.get('solicitud') || wanted; history.replaceState(null, '', location.pathname); refresh(); }
  });
  refresh();
})();
