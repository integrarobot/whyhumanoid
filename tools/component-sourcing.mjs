// Engineering questions, not evidence about the part. Render for every physical passport, including
// research designs. Never auto-select a supplier, infer an installed configuration or transmit a request.
import {supplierAnchor, PAGE} from './component-suppliers.mjs';
import {esc} from './component-manufacturing.mjs';

const questions = {
  actuator: 'Which torque can the joint sustain over our speed and load cycle? Request a temperature trace, the peak duration and the backlash test after cycling.',
  motor_drive: 'Which winding, feedback device, bus voltage and cooling arrangement were used? Ask for the continuous operating curve and the protection thresholds.',
  reducer: 'Which ratio, shaft fastening and lubricant apply? Request rated, acceleration and momentary limits separately, with the cycle used to estimate service life.',
  bearing: 'How do preload, housing fits and mounting torque change running accuracy? Ask for life under the combined radial, axial and moment loads.',
  screw: 'What are the critical speed and buckling load for the supported length? Check preload, lubrication interval and life at the intended reversal rate.',
  encoder: 'How much angle error remains after mounting? Request an error map over temperature and a timing diagram for the selected interface.',
  motion_controller: 'How many axes can run at the specified control rate? Ask for worst-case jitter and the response to a lost feedback signal.',
  tactile_sensor: 'Which output is measured directly? Request raw samples under a known load, drift after cycling and the procedure for replacing and recalibrating the contact surface.',
  tactile_hand: 'Which contacts are sensed independently? Request a grip and slip trace, the sampling delay and the procedure for replacing the sensing surface.',
  force_torque_sensor: 'Which calibration covers simultaneous loads on all six axes? Request the calibration matrix, cross-axis error and zero drift after warm-up.',
  dexterous_hand: 'Which joints can move independently under load? Ask for sustained fingertip force at a specified posture and cycles to first maintenance.',
  gripper: 'How does grip force change with finger length and stroke? Ask for a cycle test with the intended part, orientation and fingertip material.',
  ultrasonic_sensor: 'What are the blind zone, detection range, distance error and response time for our target materials, angles, occlusions and temperature range? Request timestamped coverage and accuracy trials plus interference tests with adjacent sensors; assess the sensor safety claim separately from validation of the integrated robot or cell.',
  vision_sensor: 'What accuracy, latency and dropped-frame rate can we expect at the required distance and lighting? Request raw frames with timestamps and calibration data.',
  compute_module: 'Which model, numerical precision and software stack were benchmarked? Request sustained latency and power after thermal stabilisation, including memory use.',
  power_battery: 'What operating limits apply at our current profile and temperature? Ask for the protection boundary, test conditions and derating curves for the selected revision.',
  material: 'Which grade and processing route produced the reported properties? Request a batch certificate and test direction, temperature and conditioning history.',
  thermal_material: 'How do bond-line thickness, pressure and thermal cycling affect resistance? Request measurements for the proposed interface stack.',
  connector: 'Which mating part, conductor size and termination tool are required? Check current derating and contact resistance after the intended number of cycles.',
  strain_sensor: 'What substrate and adhesive were used for calibration? Ask for hysteresis, temperature compensation and drift under repeated strain.',
  temperature_sensor: 'Which mounting and readout circuit were tested? Request the calibration curve, response time and self-heating error.',
  heater: 'How does the installed surface temperature vary with supply voltage and contact conditions? Ask for a thermal map and the protection method.',
  industrial_gateway: 'Which protocol versions and cycle times have been tested together? Request a recovery trace after a network interruption.',
  fluid_component: 'Which fluid, pressure, temperature and bend radius were tested together? Ask for leakage and fatigue results with the intended fittings.',
  structural_part: 'Which drawing revision, material and finishing route apply? Ask for first-article inspection of mounting datums and repeatability across batches.'
};

export function sourcingSection(r, suppliers) {
  const links = (suppliers?.suppliers || []).filter(s => s.component_ids.includes(r.component_id));
  const research = r.group === 'Research / open hardware';
  const review = questions[r.component_class];
  if (!review) throw Error('Missing component qualification questions for ' + r.component_class);
  return `<section class="pp-sec" id="sec-qualification"><h2>${research?'Reproduction checks':'Supplier checks'}</h2>
<p class="dim">Questions for ${esc(r.name)} before ${research?'building a prototype':'requesting a quote'}.</p>
<dl class="pp-kv"><dt>Engineering</dt><dd>${esc(review)}</dd>
<dt>${research?'Reproduction':'Production'}</dt><dd>${research?'Which design files, bill of materials, tools and licence apply to this revision? Ask which steps need specialist equipment and which results have been reproduced.':'Which plant will make and test this revision? Ask for the batch inspection record and outsourced steps. Request sample lead time, minimum order and monthly units available for your order.'}</dd></dl>
${links.map(s=>`<p><a href="${PAGE}#${esc(supplierAnchor(s))}">${esc(s.name)} · capabilities, projects and sources</a></p>`).join('')}
</section>`;
}

// Resolve each number from the published product, including unit and regime. Missing inputs remove the
// example rather than leaving a link to a product outside the current public projection.
export function jointComparisons(products, W) {
  const byId = new Map(products.map(r => [r.component_id, r]));
  function example(ids, title, figures, note) {
    const rows = ids.map(id => byId.get(id));
    if (rows.some(r => !r)) return '';
    const values = rows.map(r => {
      const specs = W.parseSpecs(r.technical_specifications);
      const fields = figures.map(([key, unit, regime]) => {
        const matches = specs.filter(s => s.metric === key && s.unit === unit &&
          (!regime || s.qualifier === regime) && s.source_url && s.locator && s.checked_at);
        return matches.length === 1 ? matches[0] : null;
      });
      if (fields.includes(null)) return '';
      return `<li><a href="${esc(W.pathOf(r.component_id))}">${esc(r.name.split(' (')[0])}</a> · ${fields.map(f => esc(f.value + ' ' + f.unit)).join(' / ')}</li>`;
    });
    if (values.includes('')) return '';
    return `<div><a href="/components/?cmp=${ids.join(',')}#compare">${esc(title)}</a><ul>${values.join('')}</ul><p>${esc(note)}</p></div>`;
  }
  const cards = [
    example(['CMP-RED-010','CMP-RED-025'], 'Rated torque, speed and mass',
      [['rated_torque','N·m','rated'],['rated_output_speed','rpm','rated'],['mass','kg']],
      'Check the duty cycle before comparing speed limits. The RV-N and RV-E reference speeds use different duty cycles.'),
    example(['CMP-DRV-017','CMP-DRV-003','CMP-DRV-018'], 'Stall torque and rated speed',
      [['continuous_stall_torque','N·m'],['rated_speed','rpm']],
      'Compare stack sizes within one frame. Stall torque applies at zero speed.'),
    example(['CMP-BRG-053','CMP-BRG-002'], 'Bore, outside diameter and width',
      [['inner_diameter','mm'],['outer_diameter','mm'],['width','mm']],
      'Check the housing and bolt pattern even if the bearing width stays the same.')
  ].filter(Boolean);
  return cards.length ? `<section class="cmf-examples" aria-label="Joint design comparisons">${cards.join('')}</section>` : '';
}
