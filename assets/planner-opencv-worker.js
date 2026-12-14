// Private pixels exist only in this short-lived worker. No network except the pinned local runtime.
'use strict';
self.onmessage = async ({ data }) => {
  try {
    const { frames, reference_index: ref, region, threshold } = data;
    if (!Array.isArray(frames) || !frames.length || frames.length > 4 || !Number.isInteger(ref) || !frames[ref] || !Number.isFinite(threshold) || threshold < .1 || threshold > 1) throw Error('Invalid matching inputs.');
    for (const f of frames) {
      if (!Number.isInteger(f.width) || !Number.isInteger(f.height) || f.width < 8 || f.height < 8 || f.width > 512 || f.height > 512 || !(f.pixels instanceof Uint8ClampedArray) || f.pixels.length !== f.width * f.height * 4) throw Error('Invalid sampled image.');
    }
    const r = region, rf = frames[ref];
    if (!r || !['x','y','width','height'].every(k => Number.isInteger(r[k])) || r.x < 0 || r.y < 0 || r.width < 8 || r.height < 8 || r.x + r.width > rf.width || r.y + r.height > rf.height) throw Error('Select a reference inside the image, at least 8 × 8 pixels.');
    self.Module = { locateFile: filename => new URL('vendor/opencv/4.13.0/' + filename, self.location.href).href };
    try { importScripts('vendor/opencv/4.13.0/opencv.js'); }
    catch { throw Error('OpenCV could not load. Check your connection and try again; manual observations remain available.'); }
    const started = Date.now();
    while (!self.cv?.Mat || typeof self.cv.getBuildInformation !== 'function') {
      if (Date.now() - started > 20000) throw Error('OpenCV could not start. Try again or use manual observations.');
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    const cv = self.cv, version = /General configuration for OpenCV\s+(\S+)/.exec(cv.getBuildInformation())?.[1];
    if (!version?.startsWith('4.13.0')) throw Error('The OpenCV runtime version could not be verified.');
    const allocated = [], keep = x => (allocated.push(x), x);
    try {
      const source = keep(cv.matFromImageData({ width: rf.width, height: rf.height, data: rf.pixels }));
      const gray = keep(new cv.Mat()); cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);
      const template = keep(gray.roi(new cv.Rect(r.x, r.y, r.width, r.height)));
      const mean = keep(new cv.Mat()), deviation = keep(new cv.Mat()); cv.meanStdDev(template, mean, deviation);
      if (!Number.isFinite(deviation.data64F[0]) || deviation.data64F[0] < 3) throw Error('This reference has too little visual detail. Select a region with a distinctive pattern or edges.');
      const results = frames.map((f, index) => {
        if (f.width < r.width || f.height < r.height) throw Error('The reference is larger than a selected frame.');
        const rgba = cv.matFromImageData({ width: f.width, height: f.height, data: f.pixels }), image = new cv.Mat(), scores = new cv.Mat();
        try {
          cv.cvtColor(rgba, image, cv.COLOR_RGBA2GRAY);
          cv.matchTemplate(image, template, scores, cv.TM_CCOEFF_NORMED);
          // A photo must be useful too: search outside the marked reference, never report its tautological self-match.
          if (index === ref) {
            for (let y = Math.max(0, r.y-r.height+1); y < Math.min(scores.rows, r.y+r.height); y++)
              for (let x = Math.max(0, r.x-r.width+1); x < Math.min(scores.cols, r.x+r.width); x++) scores.data32F[y*scores.cols+x] = -2;
          }
          const best = cv.minMaxLoc(scores), searchable = best.maxVal >= -1;
          if (!searchable) return { frame_index: index, time_s: f.time_s, width: f.width, height: f.height, score: null, matched: false, is_reference: index === ref, searchable: false, box: null };
          const score = Math.max(-1, Math.min(1, best.maxVal));
          if (!Number.isFinite(score)) throw Error('The image could not be compared.');
          return { frame_index: index, time_s: f.time_s, width: f.width, height: f.height, score, matched: score >= threshold, is_reference: index === ref, searchable: true, box: { x: best.maxLoc.x, y: best.maxLoc.y, width: r.width, height: r.height } };
        } finally { scores.delete(); image.delete(); rgba.delete(); }
      });
      self.postMessage({ ok: true, version, algorithm: 'TM_CCOEFF_NORMED', reference_index: ref, reference_region: r, threshold, results });
    } finally { allocated.reverse().forEach(x => x.delete()); }
  } catch (e) { self.postMessage({ ok: false, error: typeof e?.message === 'string' ? e.message : 'OpenCV could not complete this comparison.' }); }
};
