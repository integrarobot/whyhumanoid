// OpenCV visual recognition UI. Local pattern matching is separate from semantic AI interpretation.
(() => {
  'use strict';
  const VERSION = '4.13.0';
  const LIMITS = 'Visual pattern matching in selected, downscaled frames only. Changes in scale, viewpoint, lighting or occlusion may prevent a match. Similarity is not probability. One best candidate per frame, not an object count, cycle measurement or robot validation.';
  const workerUrl = new URL('planner-opencv-worker.js?v=1', document.currentScript.src).href;
  const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function run(frames, reference_index, region, threshold, signal) {
    return new Promise((resolve, reject) => {
      let worker, timer;
      const stop = () => { clearTimeout(timer); worker?.terminate(); signal?.removeEventListener('abort', abort); };
      const abort = () => { stop(); reject(Error('Comparison cancelled.')); };
      if (signal?.aborted) return abort();
      try {
        worker = new Worker(workerUrl);
        signal?.addEventListener('abort', abort, { once: true });
        worker.onmessage = ({ data }) => { stop(); data.ok ? resolve(data) : reject(Error(data.error)); };
        worker.onerror = e => { e.preventDefault(); stop(); reject(Error('OpenCV could not load. Check your connection or browser support; manual observations and OpenAI analysis remain available.')); };
        timer = setTimeout(() => { stop(); reject(Error('OpenCV took too long. Try a smaller reference or use manual observations.')); }, 30000);
        worker.postMessage({ frames, reference_index, region, threshold }, frames.map(f => f.pixels.buffer));
      } catch { stop(); reject(Error('This browser could not start OpenCV. Manual observations and OpenAI analysis remain available.')); }
    });
  }
  async function pixels(frame) {
    const img = new Image(); img.src = 'data:image/jpeg;base64,' + frame.jpeg;
    await img.decode();
    if (img.naturalWidth > 512 || img.naturalHeight > 512) throw Error('Use captured frames up to 512 pixels.');
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    return { width: c.width, height: c.height, pixels: g.getImageData(0, 0, c.width, c.height).data, time_s: frame.time_s };
  }
  function mount({ host, getFrames, getSource, alive, save }) {
    host.innerHTML = `<details id="pv-cv-details"><summary>Recognise a visual reference with OpenCV</summary><p><strong>OpenCV.js ${VERSION}</strong> · local image recognition by visual pattern matching. Mark a distinctive reference and find its closest visual match in your selected frames. OpenAI provides the separate contextual interpretation below.</p><p class="rel-note">Images stay on this device during OpenCV analysis. Only a result you choose to save is added privately to this case.</p><form id="pv-cv-form" class="pl-form"><label>Reference frame<select name="reference"><option value="">Capture a frame first</option></select></label><div><canvas id="pv-cv-reference" aria-label="Reference image; drag a rectangle or use the region fields below" style="display:block;max-width:100%;height:auto;touch-action:none;border:1px solid var(--line)"></canvas></div><p>Drag a rectangle, or enter its coordinates in sampled-image pixels. The selected rectangle is the visual reference.</p><div class="row">${[['x','Left'],['y','Top'],['width','Width'],['height','Height']].map(([k,l])=>`<label style="min-width:100px;flex:1">${l}<input name="${k}" type="number" min="${k==='width'||k==='height'?8:0}" step="1" required></label>`).join('')}</div><label>Name this reference<input name="label" maxlength="120" placeholder="For example: fixture marking" required></label><label>Minimum similarity (0.10 to 1.00)<input name="threshold" type="number" min="0.1" max="1" step="0.01" value="0.80" required></label><p class="rel-note">The reference name is your label. OpenCV finds a similar pattern; it does not infer an object class. Similarity is a correlation value, not confidence or probability.</p><button class="btn" type="submit">Find reference with OpenCV</button></form><p id="pv-cv-status" role="status" aria-live="polite">Capture frames to choose a reference.</p><div id="pv-cv-results"></div><p class="rel-note">${LIMITS}</p></details>`;
    const form = host.querySelector('form'), canvas = host.querySelector('canvas'), status = host.querySelector('#pv-cv-status'), results = host.querySelector('#pv-cv-results');
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--amber').trim() || '#F0A23B';
    const el = name => form.elements[name];
    let frames = [], selectedImage = null, controller = null, generation = 0, drag = null;
    const valid = () => alive() && host.isConnected;
    const region = () => Object.fromEntries(['x','y','width','height'].map(k => [k, Number(el(k).value)]));
    function invalidate() { generation++; controller?.abort(); controller = null; results.innerHTML = ''; form.querySelector('button').disabled = false; }
    function draw() {
      const g = canvas.getContext('2d'); g.clearRect(0,0,canvas.width,canvas.height);
      if (!selectedImage) return;
      g.drawImage(selectedImage,0,0); const r = region();
      if (Object.values(r).every(Number.isFinite)) { g.strokeStyle = accent; g.lineWidth = 2; g.strokeRect(r.x,r.y,r.width,r.height); }
    }
    async function select() {
      invalidate(); selectedImage = null;
      const i = Number(el('reference').value), f = frames[i], gen = generation;
      if (!f) { canvas.width=0; canvas.height=0; return; }
      const image = new Image(); image.src='data:image/jpeg;base64,'+f.jpeg;
      try { await image.decode(); } catch { if(valid())status.textContent='This frame could not be read.';return; }
      if(!valid() || gen!==generation)return;
      selectedImage=image;canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
      const r={x:Math.floor(canvas.width/4),y:Math.floor(canvas.height/4),width:Math.max(8,Math.floor(canvas.width/2)),height:Math.max(8,Math.floor(canvas.height/2))};
      for(const k in r)el(k).value=r[k];draw();status.textContent='Select a distinctive reference, give it a name and run OpenCV.';
    }
    el('reference').onchange=select;
    for (const k of ['x','y','width','height','label','threshold']) el(k).oninput=()=>{invalidate();draw();};
    const point=e=>{const b=canvas.getBoundingClientRect();return{x:Math.max(0,Math.min(canvas.width,Math.floor((e.clientX-b.left)*canvas.width/b.width))),y:Math.max(0,Math.min(canvas.height,Math.floor((e.clientY-b.top)*canvas.height/b.height)))};};
    canvas.onpointerdown=e=>{if(!selectedImage)return;invalidate();drag=point(e);canvas.setPointerCapture(e.pointerId);};
    canvas.onpointermove=e=>{if(!drag)return;const p=point(e),r={x:Math.min(drag.x,p.x),y:Math.min(drag.y,p.y),width:Math.abs(p.x-drag.x),height:Math.abs(p.y-drag.y)};for(const k in r)el(k).value=r[k];draw();};
    canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;};
    form.onsubmit=async e=>{
      e.preventDefault();if(!valid()||!getSource()||!frames.length||!selectedImage)return;
      invalidate();const gen=generation,source=getSource(),reference=Number(el('reference').value),r=region(),threshold=Number(el('threshold').value),label=el('label').value.trim(),selected=frames.map(f=>({...f}));
      if(!label)return;
      controller=new AbortController();const signal=controller.signal;form.querySelector('button').disabled=true;status.textContent='Loading OpenCV and comparing locally…';
      try {
        const decoded=await Promise.all(selected.map(pixels));
        if(!valid()||gen!==generation)return;
        const out=await run(decoded,reference,r,threshold,signal);
        if(!valid()||gen!==generation||getSource()?.id!==source.id)return;
        results.innerHTML=`<h5>OpenCV.js ${escape(out.version)} · ${escape(label)}</h5><p>One best candidate per sampled frame. In the reference image, the marked region and overlapping candidates are excluded: OpenCV searches for another occurrence.</p>`;
        for(const result of out.results){
          const f=selected[result.frame_index],article=document.createElement('article');article.className='panel';
          article.innerHTML=`<h5>Frame ${result.frame_index+1} · ${result.time_s.toFixed(2)} s${result.is_reference?' · reference region excluded':''}</h5><p>${result.searchable?`${result.matched?'Pattern match':'No match above threshold'} · similarity ${result.score.toFixed(3)} · threshold ${threshold.toFixed(2)}`:'No independent search area. Choose a smaller reference or another frame.'}</p><canvas style="display:block;max-width:100%;height:auto" aria-label="${result.matched?'Matching region outlined':'No matching region above threshold'}"></canvas><button type="button" class="btn ghost" ${result.searchable?'':'disabled'}>Save as proposed observation</button>`;
          results.append(article);const c=article.querySelector('canvas');c.width=result.width;c.height=result.height;
          const img=new Image();img.src='data:image/jpeg;base64,'+f.jpeg;await img.decode();
          if(!valid()||gen!==generation)return;
          const g=c.getContext('2d');g.drawImage(img,0,0);if(result.matched){g.strokeStyle=accent;g.lineWidth=3;g.strokeRect(result.box.x,result.box.y,result.box.width,result.box.height);}
          if(!result.searchable)continue;
          const recognition={technology:'OpenCV.js',version:out.version,algorithm:out.algorithm,processing:'local_browser',reference:{frame_index:reference,time_s:selected[reference].time_s,width:canvas.width,height:canvas.height,region:r,label},frame:{index:result.frame_index,time_s:result.time_s,width:result.width,height:result.height},threshold,score:result.score,matched:result.matched,is_reference:result.is_reference,box:result.box,source_sha256:source.data.sha256};
          const data={media_ref:source.id,title:`${label}: ${result.matched?'visual match':'no match'}`.slice(0,200),statement:`OpenCV found ${result.matched?'a candidate visual match':'no visual match above the chosen threshold'} for the user-labelled reference “${label}” at ${result.time_s.toFixed(2)} s. Similarity ${result.score.toFixed(3)}, threshold ${threshold.toFixed(2)}.${result.is_reference?' The original reference region and overlapping candidates were excluded.':''}`,type:'visible_action',basis:'computer_vision',status:'proposed',start_s:result.time_s,end_s:result.time_s,limitations:LIMITS,review_note:'',complete_accepted_cycle:false,model:`OpenCV.js ${out.version}`,recognition};
          const button=article.querySelector('button');button.onclick=async()=>{if(!valid()||gen!==generation||getSource()?.id!==source.id)return;button.disabled=true;const saved=await save(data);if(valid()&&gen===generation){button.disabled=Boolean(saved);if(saved)button.textContent='Saved as proposed observation';}};
        }
        status.textContent='OpenCV comparison complete. Review against the original before saving; nothing is saved automatically.';
      } catch(error) {if(valid()&&gen===generation)status.textContent=error.message;}
      finally {if(valid()&&gen===generation)form.querySelector('button').disabled=false;}
    };
    function refresh(){invalidate();frames=getFrames().map(f=>({...f}));el('reference').innerHTML=frames.length?frames.map((f,i)=>`<option value="${i}">Frame ${i+1} · ${f.time_s.toFixed(2)} s</option>`).join(''):'<option value="">Capture a frame first</option>';select();}
    refresh();
    return{refresh,destroy(){invalidate();host.innerHTML='';}};
  }
  window.WHOpenCV=Object.freeze({mount,run,version:VERSION});
})();
