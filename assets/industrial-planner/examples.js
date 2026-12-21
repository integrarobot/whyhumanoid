/* Two complete test plants. SYNTHETIC: every company, figure, source and date below is made up to exercise the tool.
   Nothing here describes a real plant, buyer, competitor, price or test result. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./text.js'), require('./model.js'));
  else root.IDPExamples = factory(root.IDPText, root.IDPModel);
})(typeof self !== 'undefined' ? self : this, function (Text, Models) {
  'use strict';
  function build(lang) {
  // Every text of an example is translated; codes (levels, statuses, dates) are not in the dictionary and stay as they are.
  var M = Models[lang], L = Text[lang], t = function (v) { return typeof v === 'string' && / |[A-ZÁÉÍÓÚ]/.test(v) ? L(v) : v; };
  var SRC = L('Dato sintético de ejemplo'), DAY = '2026-12-21', ISO = '2026-12-21T09:00:00.000Z';
  function opp(id, d) {
    var o = M.newOpportunity(t(d.title)), n = 0; o.id = id;
    ['subsystem', 'description', 'process', 'material', 'tolerances', 'qualification', 'investment_notes', 'analysis'].forEach(function (k) { o[k] = t(d[k]); });
    Object.keys(d.econ).forEach(function (k) { if (d.econ[k] !== null) o.econ[k] = { value: d.econ[k], basis: 'illustrative', source: SRC, date: DAY }; });
    o.volumes = d.volumes;
    var row = function (l, x) { Object.keys(x).forEach(function (k) { x[k] = t(x[k]); }); var r = M.newRow(l, x); r.id = id + '_' + l + '_' + (++n); if (l !== 'unknowns') { r.source = SRC; r.date = DAY; } o[l].push(r); };
    d.evidence.forEach(function (e) { row('evidence', { type: e[0][0] === 't' ? 'technical' : 'demand', level: e[0], nature: e[1], statement: e[2] }); });
    d.competitors.forEach(function (c) { row('competitors', { name: c[0], country: c[1], capability: c[2], customers: c[3], position: c[4] }); });
    d.buyers.forEach(function (b) { row('buyers', { name: b[0], role: b[1], reason: b[2], status: b[3], country: b[4] }); });
    d.unknowns.forEach(function (u) { row('unknowns', { question: u[0], impact: u[1], owner: u[2], due: u[3] }); });
    Object.keys(d.ratings).forEach(function (k) { o.ratings[k] = { score: d.ratings[k][0], rationale: t(d.ratings[k][1]) }; });
    Object.keys(d.test).forEach(function (k) { o.test[k] = t(d.test[k]); });
    return o;
  }
  function plant(id, d, opps) {
    var p = M.newProject(t(d.name), ISO); p.id = id; p.synthetic = true; p.plan_start = DAY; p.investment_ceiling = d.ceiling;
    M.PLANT.forEach(function (f) { if (d[f.id]) p.plant[f.id] = t(d[f.id]); }); p.opportunities = opps; return p;
  }
  function machining() {
    return plant('ejemplo-mecanizado', {
      name: 'Mecanizados Ejemplo (planta ficticia)', location: 'Ubicación ficticia', ceiling: 60000,
      activity: 'Ejes, casquillos y alojamientos en series cortas para maquinaria.', processes: 'Torneado CNC, fresado de 4 ejes, rectificado cilíndrico y brochado.',
      materials: 'Aceros aleados, inoxidable y aluminio 7075.', equipment: '4 tornos CNC, 2 centros de mecanizado, 1 rectificadora y 1 máquina de medición por coordenadas.',
      tolerances: 'IT6 en ejes rectificados e IT7 en alojamientos. Declaradas por la planta ficticia.', lots: 'Lotes de 50 a 500 piezas. Dos turnos.', certifications: 'ISO 9001 ficticia.',
      customers: 'Fabricantes de maquinaria.', restrictions: 'Tratamiento térmico subcontratado. Sin tallado de engranajes.', objective: 'Elegir la primera pieza que merece una muestra y una conversación con un comprador.'
    }, [
      opp('mec-eje', {
        title: 'Eje estriado para actuador rotativo', subsystem: 'Actuador de articulación', description: 'Eje de salida que transmite el par al reductor.', process: 'Torneado, brochado del estriado, tratamiento térmico y rectificado.', material: 'Acero 42CrMo4 templado y revenido.',
        tolerances: 'IT6 en asientos de rodamiento y concentricidad de 0,01 mm. Requisito supuesto, falta el plano.', qualification: 'Informe dimensional, dureza y ensayo de fatiga acordado con el comprador.', investment_notes: 'Brocha específica y útil de control del estriado. Sin máquina nueva.',
        analysis: 'El rectificado propio y los lotes cortos encajan con un comprador que busca una segunda fuente. El calibre del estriado se puede reutilizar en maquinaria.',
        econ: { price: 38, volume: 3000, lot: 100, buyer_tooling: 0, contract_months: 24, material: 6.5, cycle: 14, rate: 42, other_variable: 1.8, setup_hours: 3, yield: 96, available_hours: 1200, fixed_annual: 6000, capex: 0, tooling: 9000, qualification_cost: 14000, ramp_months: 6, horizon_years: 3 }, volumes: [500, 1500, 3000, 5000],
        evidence: [['t2', 'declared', 'La planta ficticia fabrica un eje rectificado similar para maquinaria.'], ['d2', 'declared', 'Un fabricante ficticio de actuadores confirma que busca una segunda fuente.']],
        competitors: [['Competidor ficticio A', 'País ficticio 1', 'Ejes estriados en series medias.', 'Sin clientes documentados.', 'Más volumen que la planta, menos flexible en lotes cortos.']],
        buyers: [['Actuadores Ficticios 1', 'Compras técnicas', 'Busca una segunda fuente para lotes de 100.', 'interested', 'País ficticio 1']],
        unknowns: [['¿Qué ensayo de fatiga exige el comprador?', 'Cambia el coste de homologación y el plazo.', 'Calidad', '2027-01-15']],
        ratings: { competition: [2, 'Lotes cortos y rectificado propio. El brochado lo ofrecen más talleres.'], transfer: [3, 'El mismo eje sirve en reductores y servomotores industriales.'] },
        test: { title: 'Fabricar y medir 10 ejes de muestra', hypothesis: 'La planta mantiene la concentricidad después del tratamiento térmico.', acceptance: '10 de 10 piezas dentro de plano.', stop: 'Dos piezas fuera después de corregir el proceso una vez.', max_cost: '3.500 EUR', owner: 'Ingeniería de procesos', due: '2027-01-29' }
      }),
      opp('mec-alojamiento', {
        title: 'Alojamiento de rodamientos cruzados', subsystem: 'Articulación de hombro', description: 'Pieza estructural que recibe el rodamiento y une dos eslabones.', process: 'Fresado de 4 ejes, acabado interior y anodizado subcontratado.', material: 'Aluminio 7075-T6.',
        tolerances: 'IT7 en el alojamiento y planitud de 0,02 mm. Requisito supuesto.', qualification: 'Informe dimensional y ensayo de montaje.', investment_notes: 'Utillaje de sujeción y sonda de medición en máquina.',
        analysis: 'La muestra ya está medida. El precio objetivo y las horas disponibles impiden avanzar hasta reducir el ciclo.',
        econ: { price: 24, volume: 2500, lot: 80, buyer_tooling: 0, contract_months: 12, material: 7.2, cycle: 18, rate: 42, other_variable: 1.2, setup_hours: 2.5, yield: 97, available_hours: 700, fixed_annual: 4000, capex: 18000, tooling: 6000, qualification_cost: 9000, ramp_months: 4, horizon_years: 3 }, volumes: [500, 1500, 2500],
        evidence: [['t3', 'observed', 'Muestra ficticia de 5 alojamientos medida dentro de tolerancia.'], ['d2', 'declared', 'Un integrador ficticio confirma la necesidad, con un precio objetivo bajo.']],
        competitors: [['Competidor ficticio B', 'País ficticio 2', 'Fresado de aluminio en 5 ejes con anodizado propio.', 'Sin clientes documentados.', 'Reduce amarres. La planta tendría más tiempo de ciclo.']],
        buyers: [['Robots Ficticios 2', 'Ingeniería de producto', 'Ha compartido un precio objetivo.', 'interested', 'País ficticio 2']],
        unknowns: [['¿Acepta el comprador un amarre adicional?', 'Permite reducir el tiempo de ciclo.', 'Oficina técnica', '2027-01-20']],
        ratings: { competition: [2, 'Muestra ya medida. La competencia con 5 ejes parte con menos ciclo.'], transfer: [4, 'Alojamientos similares en cobots, maquinaria y automatización.'] },
        test: { title: 'Medir el ciclo con un amarre menos', hypothesis: 'El ciclo puede bajar de 18 a 13 minutos.', acceptance: 'Ciclo de 13 minutos o menos en 20 piezas buenas.', stop: 'El ciclo sigue por encima de 15 minutos.', max_cost: '1.800 EUR', owner: 'Producción', due: '2027-02-05' }
      })
    ]);
  }
  function plastics() {
    return plant('ejemplo-plasticos', {
      name: 'Plásticos Ejemplo (planta ficticia)', location: 'Ubicación ficticia', ceiling: 45000,
      activity: 'Piezas técnicas inyectadas y sobremoldeadas para electrodoméstico.', processes: 'Inyección de termoplásticos, sobremoldeo y montaje sencillo.', materials: 'PA66 con fibra, PC/ABS y TPU.',
      equipment: '8 inyectoras de 50 a 250 toneladas y control dimensional.', tolerances: 'Hasta 0,05 mm en cotas funcionales. Declaradas por la planta ficticia.', lots: 'Lotes de 2.000 a 50.000 piezas. Tres turnos.', certifications: 'ISO 9001 ficticia.',
      customers: 'Fabricantes de electrodoméstico.', restrictions: 'Moldes fabricados fuera. Sin sala blanca.', objective: 'Decidir qué pieza justifica un molde y con qué condiciones.'
    }, [
      opp('pla-guia', {
        title: 'Guía de cables para articulación', subsystem: 'Cableado del brazo', description: 'Guía que protege el cable durante el giro.', process: 'Inyección con molde de 2 cavidades.', material: 'PA66 con 30 % de fibra de vidrio.',
        tolerances: '0,1 mm en los encajes. Requisito supuesto.', qualification: 'Informe dimensional y ensayo de flexión del cable.', investment_notes: 'Molde de 2 cavidades. Capacidad de inyección disponible.',
        analysis: 'Es la pieza con la señal comercial más firme. La propiedad del molde decide cuánto arriesga la planta.',
        econ: { price: 0.42, volume: 60000, lot: 5000, buyer_tooling: 0, contract_months: 36, material: 0.09, cycle: 0.25, rate: 30, other_variable: 0.03, setup_hours: 2, yield: 98, available_hours: 900, fixed_annual: 1500, capex: 0, tooling: 16000, qualification_cost: 5000, ramp_months: 4, horizon_years: 4 }, volumes: [20000, 60000, 120000],
        evidence: [['t3', 'observed', 'Muestra ficticia en molde prototipo medida dentro de tolerancia.'], ['d3', 'observed', 'Petición de oferta ficticia recibida con plano.']],
        competitors: [['Competidor ficticio C', 'País ficticio 3', 'Guías de catálogo para robots industriales.', 'Sin clientes documentados.', 'Tiene catálogo. La planta adapta la forma al cable del comprador.']],
        buyers: [['Cableados Ficticios 3', 'Compras', 'Ha enviado plano y volumen orientativo.', 'requested', 'País ficticio 3']],
        unknowns: [['¿Quién es propietario del molde?', 'Cambia la inversión y el riesgo de la planta.', 'Dirección comercial', '2027-01-14']],
        ratings: { competition: [2, 'Adaptación al cable del comprador frente a piezas de catálogo.'], transfer: [3, 'Uso posible en cobots y ejes lineales.'] },
        test: { title: 'Ensayar 20 guías en un brazo de prueba', hypothesis: 'La guía soporta el giro repetido sin dañar el cable.', acceptance: 'Sin daño visible ni corte eléctrico después de 100.000 ciclos.', stop: 'Fallo antes de 50.000 ciclos en dos muestras.', max_cost: '2.400 EUR', owner: 'Calidad', due: '2027-02-10' }
      }),
      opp('pla-yema', {
        title: 'Funda de yema de dedo', subsystem: 'Mano robótica', description: 'Superficie de contacto sustituible.', process: 'Sobremoldeo sobre inserto.', material: 'TPU, dureza por definir.',
        tolerances: 'Espesor y rugosidad sin definir por el comprador.', qualification: 'Desgaste, adherencia y resistencia a limpieza. Falta el protocolo.', investment_notes: 'Molde de sobremoldeo. Sin presupuesto.',
        analysis: 'Interesa por los recambios, pero sin dureza, espesor ni precio no se puede encargar un molde.',
        econ: { price: null, volume: 20000, lot: 2000, buyer_tooling: null, contract_months: null, material: 0.22, cycle: 0.8, rate: 30, other_variable: 0.08, setup_hours: 2.5, yield: 94, available_hours: 600, fixed_annual: 1200, capex: 0, tooling: null, qualification_cost: 7000, ramp_months: null, horizon_years: 4 }, volumes: [5000, 20000],
        evidence: [['t1', 'declared', 'La planta ficticia declara experiencia en sobremoldeo de TPU.'], ['d1', 'inference', 'Señal pública ficticia de interés por manos con piezas sustituibles.']],
        competitors: [], buyers: [['Manos Ficticias 4', 'Sin identificar', 'Podría necesitar recambios. Sin contacto.', 'possible', 'País ficticio 3']],
        unknowns: [['¿Qué dureza y espesor necesita la yema?', 'Define material y molde.', 'Oficina técnica', '2027-01-22'], ['¿Cuántos recambios consume una mano al año?', 'Define el volumen y el modelo de venta.', '', '']],
        ratings: { competition: [null, ''], transfer: [2, 'Posible uso en pinzas y ventosas.'] }, test: {}
      })
    ]);
  }
  return { all: function () { return [machining(), plastics()]; }, machining: machining, plastics: plastics };
  }
  return { en: build('en'), es: build('es') };
});
