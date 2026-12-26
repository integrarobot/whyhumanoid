// Example loads for the conceptual task replay (26 Dec 2026). Synthetic examples only: never shown on a frozen report scene,
// no access to case records or to the validation model, nothing saved or sent. The GLB files are visual conversions of
// two NVIDIA SimReady packages (CC BY 4.0, pinned revision below; provenance in tools/simready/). Only geometry is used:
// the physical USD properties (mass, collision approximation, friction) are neither used nor validated here, and no
// Isaac simulation, grasp, collision, performance or safety result is implied.
import * as T from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/addons/GLTFLoader.js';

const revision = 'c87614185fef57102b9c9dc1d44b5fa7a2a5d844';
const packages = {box:'box_cube_a06', crate:'storage_crate_plasticBlack_a01'};
const assets = '/simulators/assets/task-replay/cargo/';

export function cargoUI(es) {
  const t = (a,b) => es ? a : b;
  return `<section data-cargo style="background:#152d3e;color:#f1f6fa;padding:14px;border-radius:10px 10px 0 0">
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <strong style="margin-right:auto">${t('Carga · ejemplo conceptual','Load · conceptual example')}</strong>
      <label>${t('Objeto','Object')} <select data-package style="font:inherit;color:#142638;background:#fff;padding:6px;border-radius:6px">
        <option value="">${t('Bloque','Block')}</option><option value="box">${t('Caja de cartón','Cardboard box')}</option>
        <option value="crate">${t('Contenedor','Plastic crate')}</option></select></label>
      <label><input type="checkbox" data-close disabled> ${t('Acercar','Close-up')}</label>
    </div>
    <div data-detail hidden>
      <p role="status" data-message style="margin:8px 0;color:#ffd68e"></p>
      <details><summary style="cursor:pointer">${t('Ajustar medidas exteriores (mm)','Set external dimensions (mm)')}</summary>
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin:10px 0">
        ${[t('Ancho','Width'),t('Fondo','Depth'),t('Alto','Height')].map(n=>`<label>${n} <input type="number" inputmode="numeric" data-mm min="50" max="1500" step="1" style="font:inherit;color:#142638;background:white;width:6em;padding:5px"></label>`).join('')}
        <button type="button" class="btn ghost" data-natural>${t('Original','Original')}</button></div>
        ${t('Solo cambia la apariencia. Las medidas locales se borran al cambiar de ejemplo, idioma o plano.','Appearance only. Local dimensions reset on example, language or layout changes.')}
      </details>
      <p data-physics style="margin:8px 0;font-size:14px">${t('Solo geometría visual. Las propiedades físicas de los originales USD (masa, colisiones, fricción) no se usan ni se validan aquí. Sin simulación en Isaac ni resultados de agarre, colisión, rendimiento o seguridad.','Visual geometry only. The physical properties of the USD originals (mass, collisions, friction) are not used or validated here. No Isaac simulation and no grasp, collision, performance or safety result.')}</p>
      <div style="margin-top:6px;font-size:14px">${t('Geometría adaptada de','Geometry adapted from')} <a style="color:#9fe4ff" data-source target="_blank" rel="noopener noreferrer">NVIDIA SimReady</a> · <a style="color:#9fe4ff" href="${assets}LICENSE.txt" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> · ${t('Materiales simplificados','Simplified materials')}</div>
    </div>
  </section>`;
}

export function installCargo(box, item, es, dispose, redraw) {
  const t = (a,b) => es ? a : b;
  const find = k => box.querySelector('[data-'+k+']');
  const select=find('package'), zoom=find('close'), detail=find('detail'), msg=find('message');
  const inputs=[...box.querySelectorAll('[data-mm]')];
  const group=new T.Group();
  item.parent.add(group);
  let model, extent, size, generation=0;
  function clear() {
    item.visible=true;
    if (model) {group.remove(model);dispose(model);}
    model=null;size=null;zoom.disabled=true;zoom.checked=false;
    delete detail.dataset.loaded;
    redraw();
  }
  function resize() {
    if (!model) return;
    const empty=inputs.every(n=>!n.value&&!n.validity.badInput);
    const valid=inputs.every(n=>n.value && n.validity.valid);
    const [x,z,y]=valid ? inputs.map(n=>n.valueAsNumber/1000) : [extent.x,extent.z,extent.y];
    size=new T.Vector3(x,y,z);
    model.scale.copy(size).divide(extent);
    const warning=empty ? t('Faltan medidas reales. Se muestra el original','No site measurements. Showing original')
      : valid ? t('Escala local sin verificar','Unverified local scale') : t('Introduce las tres medidas entre 50 y 1500 mm. Se muestra el original','Enter all three sizes from 50 to 1500 mm. Showing original');
    msg.textContent=warning+' · '+[x,z,y].map(v=>Math.round(v*1000)).join(' × ')+' mm. '+
      t('La comprobación del plano no incluye esta pieza. Prueba el agarre y la retención con la carga real antes de moverla.','Layout checks exclude this part. Test grip and retention with the actual load before moving it.');
    redraw();
  }
  function reset(){inputs.forEach(n=>{n.value='';});resize();}
  inputs.forEach(n=>n.addEventListener('input',resize));
  find('natural').onclick=reset;
  zoom.onchange=redraw;
  select.onchange=async()=>{
    const name=select.value, ticket=++generation;
    clear();reset();
    detail.hidden=!Object.hasOwn(packages,name);
    if(detail.hidden)return;
    find('source').href='https://huggingface.co/datasets/nvidia/simready-assets/tree/'+revision+'/'+packages[name];
    msg.textContent=t('Cargando geometría…','Loading geometry…');
    try {
      const {scene}=await new GLTFLoader().loadAsync(assets+name+'.glb');
      if(ticket!==generation){dispose(scene);return;}
      model=scene;
      extent=new T.Box3().setFromObject(model).getSize(new T.Vector3());
      if(!extent.toArray().every(n=>n>0&&Number.isFinite(n)))throw Error();
      group.add(model);
      item.visible=false;zoom.disabled=false;zoom.checked=true;
      [extent.x,extent.z,extent.y].forEach((n,i)=>{inputs[i].placeholder=String(Math.round(n*1000));});
      resize();detail.dataset.loaded=name;
    } catch {
      if(ticket!==generation)return;
      clear();msg.textContent=t('No se pudo cargar. Se conserva el bloque.','Load failed. Keeping the block.');
    }
  };
  return {
    destroy(){generation++;},
    pose(camera,p,carried,humanoid,azimuth,elevation){
      if(!model)return;
      const d=humanoid?0.31+size.x/2:0, yaw=humanoid?p.h:0;
      const x=p.x+d*Math.cos(yaw), z=p.z+d*Math.sin(yaw);
      const y=carried?(humanoid?0.90+Math.max(0,size.y/2-0.2):0.2+size.y/2):0.02+size.y/2;
      group.position.set(x,y,z);group.rotation.y=-yaw;
      if(!zoom.checked)return;
      const r=Math.max(humanoid?2.95:2.1,2.1*size.length())/Math.min(camera.aspect,1);
      const a=azimuth*Math.PI/180,e=elevation*Math.PI/180;
      const cx=(x+p.x)/2,cz=(z+p.z)/2,cy=humanoid?0.73:y;
      camera.position.set(cx+r*Math.cos(e)*Math.sin(a),cy+r*Math.sin(e),cz+r*Math.cos(e)*Math.cos(a));
      camera.lookAt(cx,cy,cz);
    }
  };
}
