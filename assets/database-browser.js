// Database section (access matrix, 24 Nov 2026): the workbook tabs behind the categories; free tabs in full,
// Deployments, Components and the identity register of Deployments in every row at their public fields (data/preview);
// claim-to-evidence links and the tabs outside the offer are counted only.
// Each category has its own URL (#humanoids, #db-<tab>) that survives reloads and works with back/forward.
(function () {
  var DATA = JSON.parse(document.getElementById('data').textContent);
  var DB = DATA.database;
  var index = document.getElementById('db-index'), panel = document.getElementById('db-panel');
  if (!DB || !index || !panel) return;
  var byId = {}; DB.tabs.forEach(function (t) { byId[t.id] = t; });
  var N = (DATA.models || []).length;
  var cache = {}, current = null;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
  var label = function (k) { return k.replace(/_/g, ' '); };
  var link = function (u, text) { return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(text || u) + '</a>'; };
  var fmt = function (v) {
    if (v === null || v === undefined || v === '') return '<span class="lbl">·</span>';
    // A URL ends before trailing punctuation (".", ",", ";", ")" without "(") so the link opens the real page.
    return esc(v).replace(/https?:\/\/[^\s<]+/g, function (u) {
      var tail = '';
      for (var m; (m = u.match(/(&quot;|[.,;:!?\]]|\))$/)) && !(m[1] === ')' && u.indexOf('(') >= 0);) { tail = m[1] + tail; u = u.slice(0, -m[1].length); }
      return '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + '</a>' + tail;
    });
  };
  var day = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
  var exported = day(DB.snapshot);

  // Categories, grouped. Humanoids lives in its own section above.
  var DA = DATA.dataAtlas;
  var atlasTab = function (id) { return id === 'datasets' && !byId[id] && DA; };
  var entriesOf = function (t) { return t.canonical_entries != null ? t.canonical_entries : t.entries_total; };
  var rowsNote = function () { return ''; };
  index.innerHTML = '<div class="grp"><span class="lbl">Categories</span>' + DATA.categoryNavigation.map(function (c) {
    return '<a href="' + c.path + '">' + esc(c.label) + '<span class="n">' + c.count + '</span></a>';
  }).join('') + '</div>';

  var ex = document.getElementById('db-export'); if (ex && exported) ex.textContent = exported;

  // Humanoids: review dates from the records, export date from the snapshot.
  var hd = document.getElementById('h-dates'), ci = (DATA.cols || []).indexOf('Sources / checked');
  if (hd && ci >= 0) {
    var ds = DATA.models.map(function (m) { var v = String(m.f[ci] || '').match(/^(\d{4}-\d{2}-\d{2})/); return v && v[1]; }).filter(Boolean).sort();
    hd.textContent = (ds.length ? 'Records reviewed ' + day(ds[0]) + (ds[ds.length - 1] !== ds[0] ? ' to ' + day(ds[ds.length - 1]) : '') + ' · ' : '') + 'exported ' + day(DATA.snapshot) + ' (not a new check)';
  }

  // Traceability: which fields hold sources, fact dates and review dates in each tab.
  var TRACE = {
    deployments: { src: ['source_url'], title: 'source_title', by: 'source_publisher', fact: ['publication_date', 'observed_start', 'observed_end'], review: [] },
    'evidence-links': { src: ['source_url'], fact: ['source_publication_date', 'stage_at_source_date'], review: ['source_rechecked_at'] },
    entities: { src: ['reference_url'], review: ['reviewed_at'] },
    stocks: { src: ['url', 'finance_url'], fact: ['etf_as_of'], review: ['verified_at'] },
    'data-space': { src: ['source_url'] }
  };
  function trace(id, r) {
    var exported = day(byId[id].snapshot || DB.snapshot);
    var t = TRACE[id] || { src: byId[id].fields.filter(function (f) { return /(^|_)url$/.test(f); }) };
    var srcs = (t.src || []).filter(function (f) { return r[f]; }).map(function (f) {
      return (String(r[f]).match(/https?:\/\/[^\s|,;]+/g) || []).map(function (u) { return link(u, t.title && r[t.title] ? r[t.title] + (t.by && r[t.by] ? ' · ' + r[t.by] : '') : u); }).join(' ');
    }).filter(Boolean);
    var dates = function (fs) { return (fs || []).filter(function (f) { return r[f]; }).map(function (f) { return esc(label(f)) + ': ' + esc(r[f]); }).join(' · '); };
    var fact = dates(t.fact), rev = dates(t.review);
    return '<div class="trace"><span class="lbl">Sources and dates</span><ul>' +
      '<li>Source: ' + (srcs.length ? srcs.join(' ') : 'not documented') + '</li>' +
      (t.fact ? '<li>Fact date: ' + (fact || 'not available') + '</li>' : '') +
      '<li>Review date: ' + (rev || 'not documented') + '</li>' +
      '<li>Export date: ' + esc(exported) + ' (publication date; source review dates are separate)</li></ul></div>';
  }

  // Deployment status: only what the sheet's operational_status supports.
  var STATUS = [['op', 'In operation'], ['pilot', 'Pilot or trial'], ['ann', 'Announced'], ['unc', 'Unconfirmed']];
  function status(r) {
    var v = String(r.operational_status || '').toLowerCase();
    if (v === 'operational') return 'op';
    if (v === 'pilot' || v === 'testing') return 'pilot';
    if (v === 'planned') return 'ann';
    return 'unc';
  }
  var stLabel = function (k) { return STATUS.filter(function (s) { return s[0] === k; })[0][1]; };

  function load(id) {
    if (cache[id]) return Promise.resolve(cache[id]);
    return fetch('data/preview/' + id + '.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (t) { cache[id] = t; return t; });
  }
  function mark(id) {
    [].forEach.call(index.querySelectorAll('a'), function (a) { if (a.dataset.id === id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }
  // Record card ("View all data"): every declared field of the row, in full, grouped. Deployments is the main
  // section (Javier, 16 Nov 2026): its table shows what a business reader needs and the card shows all 47 fields.
  var GROUPS_DEP = [
    ['Record', ['record_id', 'claim_id', 'deployment_id']],
    ['Organization', ['organization_name', 'organization_id', 'organization_role', 'organization_country']],
    ['Robot', ['manufacturer', 'robot_model', 'robot_version']],
    ['Site and sector', ['site_name', 'city', 'region', 'country', 'sector', 'environment']],
    ['Relationship and status', ['operational_status', 'commercial_status', 'relationship_type', 'observed_start', 'observed_end']],
    ['Task', ['task_description', 'task_category', 'task_id', 'workflow_from', 'workflow_to', 'integration_dependencies']],
    ['Result or metric', ['metric_name', 'metric_operator', 'metric_value', 'metric_unit', 'metric_period']],
    ['Claim and evidence', ['claim_text', 'claim_type', 'evidence_level', 'confidence', 'verification_status']],
    ['Source', ['source_title', 'source_url', 'source_publisher', 'source_role', 'source_type', 'source_id', 'publication_date', 'accessed_at', 'language']],
    ['Notes and open questions', ['open_questions_notes']]
  ];
  // Each declared field appears exactly once: the groups first, then any field they do not name (a new sheet column).
  function groupsOf(meta) {
    var seen = {};
    var out = (meta.id === 'deployments' ? GROUPS_DEP : [['Fields', meta.fields]]).map(function (g) {
      var fs = g[1].filter(function (f) { return meta.fields.indexOf(f) >= 0 && !seen[f]; });
      fs.forEach(function (f) { seen[f] = 1; });
      return [g[0], fs];
    }).filter(function (g) { return g[1].length; });
    var rest = meta.fields.filter(function (f) { return !seen[f]; });
    if (rest.length) out.push(['Other fields', rest]);
    return out;
  }
  var nz = function (v) { return v !== null && v !== undefined && String(v).trim() !== ''; };
  var human = function (v) { return String(v).replace(/_/g, ' '); };
  var sub = function (s) { return s ? '<span class="sub">' + s + '</span>' : ''; };
  function metric(r) {
    if (!nz(r.metric_name)) return '';
    var op = nz(r.metric_operator) && r.metric_operator !== '=' ? r.metric_operator + ' ' : '';
    return esc(human(r.metric_name)) + ': ' + esc(op + (r.metric_value == null ? '' : r.metric_value) + (nz(r.metric_unit) ? ' ' + human(r.metric_unit) : '')) + sub(nz(r.metric_period) ? esc(human(r.metric_period)) : '');
  }
  // Deployments table: status, who, task, where, result and source. The card has everything else.
  // [header, cell, width class]. Minimum widths keep text from wrapping letter by letter when the table scrolls.
  var REVIEW_LBL = { customer_confirmed: 'Confirmed by the customer or operator', partner_reported: 'Reported by a partner', vendor_reported: 'Reported by the vendor', media_reported: 'Reported by the media', unresolved: 'Unresolved' };
  var DEP_COLS = [
    ['Organization and robot', function (r) { return esc(r.organization_name || '') + sub(esc([r.manufacturer, r.robot_model].filter(nz).join(' · '))); }, 'cw-m'],
    ['Task', function (r) { return esc(human(r.task_category && r.task_category !== 'unspecified' ? r.task_category : 'Task not specified in the sources')); }, 'cw-m'],
    ['Sector and country', function (r) { return esc(human(r.sector || '')) + sub(esc(r.country || '')); }, 'cw-m'],
    ['Reported by', function (r) { return esc(REVIEW_LBL[r.verification_status] || human(r.verification_status || 'Not recorded')); }, 'cw-m'],
    ['Source', function (r) {
      var u = String(r.source_url || '').match(/https?:\/\/[^\s|,;]+/);
      var who = esc(r.source_publisher || r.source_title || 'Source');
      return (u ? link(u[0], r.source_publisher || r.source_title || u[0]) : who + sub('No URL in the record')) + sub(nz(r.publication_date) ? 'Published ' + esc(r.publication_date) : 'Publication date not recorded');
    }, 'cw-m']
  ];

  var dlg = null, dlgMeta = null, dlgList = [], dlgPos = 0, opener = null;
  function closeDlg() {
    if (!dlg) return;
    if (typeof dlg.close === 'function') { try { dlg.close(); return; } catch (e) { /* fall through */ } }
    dlg.removeAttribute('open');
    dlg.dispatchEvent(new Event('close'));
  }
  function dialog() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.className = 'db-dlg';
    dlg.id = 'db-dlg';
    dlg.setAttribute('aria-labelledby', 'db-dlg-title');
    dlg.innerHTML = '<div class="db-dlg-head"><div class="db-dlg-id"><span class="lbl" id="db-dlg-kicker"></span><h4 id="db-dlg-title"></h4><p class="lbl" id="db-dlg-count"></p></div>' +
      '<button type="button" id="db-dlg-close">Close</button></div><div class="db-dlg-body" id="db-dlg-body"></div>' +
      '<div class="db-dlg-foot"><button type="button" id="db-dlg-prev">Previous record</button><span class="lbl" id="db-dlg-pos"></span><button type="button" id="db-dlg-next">Next record</button></div>';
    document.body.appendChild(dlg);
    dlg.querySelector('#db-dlg-close').addEventListener('click', closeDlg);
    dlg.querySelector('#db-dlg-prev').addEventListener('click', function () { fill(dlgPos - 1); });
    dlg.querySelector('#db-dlg-next').addEventListener('click', function () { fill(dlgPos + 1); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closeDlg(); });
    dlg.addEventListener('close', function () {
      if (dlg.open) return; // the close event is queued; a card reopened meanwhile keeps the page locked
      document.documentElement.classList.remove('dlg-open');
      if (opener && document.body.contains(opener)) opener.focus();
    });
    return dlg;
  }
  function fill(pos) {
    if (pos < 0 || pos >= dlgList.length) return;
    dlgPos = pos;
    var meta = dlgMeta, r = dlgList[pos], isDep = meta.id === 'deployments';
    var withData = meta.fields.filter(function (f) { return nz(r[f]); }).length;
    var paid = meta.fields.filter(function (f) { return !(f in r); }).length;
    var name = isDep ? [r.organization_name, [r.manufacturer, r.robot_model].filter(nz).join(' ')].filter(nz).join(' · ')
      : (meta.fields.filter(function (f) { return f !== 'list' && nz(r[f]); }).map(function (f) { return r[f]; })[0] || meta.title);
    dlg.querySelector('#db-dlg-kicker').textContent = meta.title + ' · record ' + r._row + (isDep && nz(r.record_id) ? ' · ' + r.record_id : '');
    dlg.querySelector('#db-dlg-title').textContent = name;
    dlg.querySelector('#db-dlg-count').textContent = meta.fields.length + ' fields · ' + withData + ' with data · ' + (meta.fields.length - withData - paid) + ' not documented' + (paid ? ' · ' + paid + ' with the subscription' : '');
    var body = dlg.querySelector('#db-dlg-body');
    body.innerHTML = (isDep ? '<p class="db-dlg-st"><span class="dst ' + status(r) + '">' + stLabel(status(r)) + '</span><span class="lbl">reported operational status: ' + esc(r.operational_status || 'empty') + '</span></p>' : '') +
      trace(meta.id, r) +
      groupsOf(meta).map(function (g) {
        return '<section class="db-sec"><h5 class="lbl">' + esc(g[0]) + '</h5><dl class="db-kv">' + g[1].map(function (k) {
          return '<dt>' + esc(label(k)) + '</dt>' + (nz(r[k]) ? '<dd data-f="' + esc(k) + '">' + fmt(r[k]) + '</dd>' : '<dd data-f="' + esc(k) + '" class="nil">' + (k in r ? 'Not documented' : meta.access === 'free' ? 'Free, in the next public export' : 'With the subscription') + '</dd>');
        }).join('') + '</dl></section>';
      }).join('');
    body.scrollTop = 0;
    dlg.querySelector('#db-dlg-pos').textContent = 'Record ' + (pos + 1) + ' of ' + dlgList.length + (dlgList.length !== cache[meta.id].rows.length ? ' shown' : '');
    dlg.querySelector('#db-dlg-prev').disabled = pos === 0;
    dlg.querySelector('#db-dlg-next').disabled = pos === dlgList.length - 1;
  }
  function openRecord(meta, list, pos, from) {
    dialog();
    dlgMeta = meta; dlgList = list; opener = from || null;
    fill(pos);
    if (!dlg.open) {
      if (typeof dlg.showModal === 'function') { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } } else dlg.setAttribute('open', '');
    }
    document.documentElement.classList.add('dlg-open');
    var x = dlg.querySelector('#db-dlg-close'); if (x && x.focus) x.focus();
  }

  function show(id) {
    if (id === 'deployments') { location.replace('/deployments/#cases'); return; }
    if (!byId[id] || byId[id].offer === false) return;
    var meta = byId[id] || DB.tabs[0];
    current = meta;
    mark(meta.id);
    if (dlg && dlg.open) closeDlg();
    var isDep = meta.id === 'deployments';
    var cols = isDep ? DEP_COLS : meta.fields.filter(function (f) { return f !== 'list'; }).slice(0, 4).map(function (f) { return [label(f), function (r) { return fmt(r[f]); }]; });
    var locked = Math.max(0, meta.entries_total - meta.preview_entries);
    var app = (DATA.access && DATA.access.app_url) || 'https://whyhumanoid.com/app/';
    // The paywall notice sits below the table, outside its horizontal scroll, so it always has the panel's width.
    var price = (DATA.access && DATA.access.price) || 'US$100 per year';
    var moreHtml = meta.public === 'summary' ? '<p><b>Every field</b> of these ' + meta.entries_total + ' entries comes with the subscription (complete Deployments, the Deployment Planner and authenticated agent access, ' + esc(price) + ', billed annually). Components is free in full.</p><a class="db-buy" href="/subscribe/">See the subscription</a>'
      : meta.public === 'none' ? '<p><b>' + meta.entries_total + ' entries</b> of ' + esc(meta.title) + ' are detail of Deployments and come with the data subscription (' + esc(price) + ').</p><a class="db-buy" href="/subscribe/">See the subscription</a>'
      : locked ? '<p><b>' + locked + (locked === 1 ? ' more entry</b> of ' : ' more entries</b> of ') + esc(meta.title) + ', with every field, ' + (locked === 1 ? 'comes' : 'come') + ' with the data subscription (' + esc(price) + ').</p><a class="db-buy" href="/subscribe/">See the subscription</a>' : '';
    panel.innerHTML =
      '<div class="db-panel-head"><div><h3 id="db-title">' + esc(meta.title) + '</h3><p>' + esc(meta.description || '') + '</p>' +
      '<p class="db-hint">' + (meta.public === 'all' ? 'Free in full: all ' + entriesOf(meta) + ' entries' + rowsNote(meta) + ', with every field.' : meta.public === 'basic_fields' ? 'Free: ' + (meta.public_fields || []).join(', ') + ' of all ' + meta.entries_total + ' entries, and every field of the first 10 records. The other fields are free too and arrive with the next public export.' : meta.public === 'summary' ? 'Free: every one of the ' + meta.entries_total + ' entries, with its ' + (meta.public_fields || []).length + ' public fields. <b>View all data</b> shows them and names the ' + (meta.fields.length - (meta.public_fields || []).length) + ' fields that come with the subscription.' : meta.public === 'none' ? 'Counted, not listed: claim-level detail of Deployments.' : '') + '</p>' +
      '<p class="lbl" id="db-count">' + (meta.public === 'none' ? meta.entries_total + ' entries with the subscription' : (meta.public === 'all' ? entriesOf(meta) : meta.preview_entries) + ' free entries') + '</p></div>' +
      '<label class="db-search"><span class="lbl">Search the free entries</span><br><input id="db-q" type="search" autocomplete="off" placeholder="Filter every field"></label></div>' +
      (isDep ? '<div class="db-status" id="db-status" role="group" aria-label="Filter deployments by status"></div>' : '') +
      '<div class="db-scroll"><table class="db-table' + (isDep ? ' dep' : '') + '"><thead><tr><th scope="col">Row</th>' + (isDep ? '<th scope="col" class="stc">Status</th>' : '') + '<th scope="col" class="opc">Record</th>' +
      cols.map(function (c) { return '<th scope="col">' + esc(c[0]) + '</th>'; }).join('') + (isDep ? '' : '<th scope="col">Source</th>') +
      '</tr></thead><tbody id="db-rows"><tr><td class="db-empty" colspan="12">Loading…</td></tr></tbody></table></div>' +
      (moreHtml ? '<div class="db-more" id="db-more" role="note">' + moreHtml + '</div>' : '');
    var body = document.getElementById('db-rows'), countLine = document.getElementById('db-count');
    var ncol = cols.length + 3;
    load(meta.id).then(function (tab) {
      if (current !== meta) return;
      var rows = tab.rows, q = '', st = 'all', shown = rows;
      var srcOf = function (r) {
        var t = TRACE[meta.id] || { src: meta.fields.filter(function (f) { return /(^|_)url$/.test(f); }) };
        for (var i = 0; i < (t.src || []).length; i++) { var u = String(r[t.src[i]] || '').match(/https?:\/\/[^\s|,;]+/); if (u) return link(u[0], new URL(u[0]).hostname.replace(/^www\./, '')); }
        return '<span class="lbl">not recorded</span>';
      };
      function render() {
        shown = rows.filter(function (r) {
          if (isDep && st !== 'all' && status(r) !== st) return false;
          return !q || Object.keys(r).some(function (k) { return k !== '_row' && String(r[k] == null ? '' : r[k]).toLowerCase().indexOf(q) >= 0; });
        });
        // Entries, not rows: a membership row (canonical: false) repeats an entry of another list.
        var ent = function (xs) { return xs.filter(function (r) { return r.canonical !== false; }).length; };
        countLine.textContent = (shown.length !== rows.length ? ent(shown) + ' of ' : '') + ent(rows) + (meta.public !== 'none' ? ' free entries' : ' preview entries · ' + meta.entries_total + ' with the subscription');
        body.innerHTML = (shown.length ? shown.map(function (r) {
          return '<tr class="r" data-i="' + rows.indexOf(r) + '"><td class="src">' + r._row + '</td>' +
            (isDep ? '<td class="stc"><span class="dst ' + status(r) + '">' + stLabel(status(r)) + '</span></td>' : '') +
            '<td class="opc"><button type="button" class="db-open" aria-haspopup="dialog" aria-label="View all data, row ' + r._row + '">View all data</button></td>' +
            cols.map(function (c) { return '<td data-label="' + esc(c[0]) + '"' + (c[2] ? ' class="' + c[2] + '"' : '') + '>' + (c[2] ? '<div>' + c[1](r) + '</div>' : c[1](r)) + '</td>'; }).join('') + (isDep ? '' : '<td data-label="Source">' + srcOf(r) + '</td>') + '</tr>';
        }).join('') : '<tr><td class="db-empty" colspan="' + ncol + '">No free entry matches.</td></tr>');
      }
      if (isDep) {
        var bar = document.getElementById('db-status');
        var n = function (k) { return rows.filter(function (r) { return k === 'all' || status(r) === k; }).length; };
        bar.innerHTML = [['all', 'All']].concat(STATUS).map(function (s) { return '<button type="button" data-st="' + s[0] + '" aria-pressed="' + (s[0] === 'all') + '">' + s[1] + ' ' + n(s[0]) + '</button>'; }).join('');
        bar.addEventListener('click', function (e) {
          var b = e.target.closest('button'); if (!b) return;
          st = b.dataset.st;
          [].forEach.call(bar.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
          render();
        });
      }
      // The button is the visible way in; a click anywhere else on the row opens the same card.
      body.addEventListener('click', function (e) {
        if (e.target.closest('a')) return;
        var tr = e.target.closest('tr.r'); if (!tr) return;
        var r = rows[+tr.dataset.i];
        openRecord(meta, shown, shown.indexOf(r), tr.querySelector('.db-open'));
      });
      document.getElementById('db-q').addEventListener('input', function (e) { q = e.target.value.toLowerCase(); render(); });
      render();
    }).catch(function () {
      if (current === meta) body.innerHTML = '<tr><td class="db-empty" colspan="' + ncol + '">This category could not be loaded. Reload the page to try again.</td></tr>';
    });
  }
  // Routing: #db-<tab> opens that category; reloads and back/forward restore it.
  function route(scroll) {
    var h = location.hash;
    // Components belongs to its own category. Keep old shared links useful.
    if (h === '#db-hardware' || h === '#db-component-software') { location.replace('/components/'); return; }
    if (h === '#db-datasets' && !byId.datasets && DA) { location.replace(DA.path); return; }
    if (h.indexOf('#db-') === 0 && byId[h.slice(4)]) {
      if (!current || current.id !== h.slice(4)) show(h.slice(4));
      if (scroll) document.getElementById('database').scrollIntoView();
    } else if (h === '#humanoids' || h === '#catalogue') {
      mark('humanoids');
    }
  }
  window.addEventListener('hashchange', function () { route(true); });
  index.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-id]');
    if (a && a.dataset.id !== 'humanoids' && location.hash === a.getAttribute('href')) { e.preventDefault(); document.getElementById('database').scrollIntoView(); }
  });
  route(location.hash.indexOf('#db-') === 0);
  window.WH_DB = { show: show, route: route, status: status };
})();
