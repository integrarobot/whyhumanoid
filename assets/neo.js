// Progressive enhancement. All sources, clips, photographs and prices remain available without JavaScript.
(() => {
  const root = document.getElementById('neo');
  if (!root) return;
  const $ = sel => root.querySelector(sel);
  const all = sel => [...root.querySelectorAll(sel)];
  const listen = (node, event, fn) => node.addEventListener(event, fn);
  const show = (node, value) => { node.hidden = !value; };
  const ordinaryClick = ev => ev.button === 0 && !ev.altKey && !ev.ctrlKey && !ev.shiftKey && !ev.metaKey;
  function configureFilters(name, change) {
    const buttons = all('[data-' + name + ']');
    const select = key => {
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('data-'+name) === key)));
      change(key);
    };
    for (const b of buttons) listen(b, 'click', () => select(b.getAttribute('data-'+name)));
    return select;
  }
  function reveal(items, matches, count, more, output, noun) {
    const visible = new Set(matches.slice(0, count));
    items.forEach(item => show(item, visible.has(item)));
    output.textContent = visible.size + ' of ' + matches.length + ' ' + noun;
    show(more, matches.length > count);
  }

  const images = all('[data-photo]');
  const gallery = $('#neo-lightbox'), large = $('#neo-big'), morePhotos = $('[data-more-photos]');
  let photos = images, photoLimit = 6, current = 0, touchX;
  function updatePhotos() {
    reveal(images, photos, photoLimit, morePhotos, $('#neo-photo-count'), 'photos');
  }
  const pickPhotos = configureFilters('generation', key => {
    photos = images.filter(node => key === 'all' || node.dataset.photo === key);
    photoLimit = 6;
    updatePhotos();
  });
  listen(morePhotos,'click',() => {
    const next = photos[photoLimit];
    photoLimit += 6;
    updatePhotos();
    next?.querySelector('a').focus({preventScroll:true});
  });
  function slide(index) {
    current = (index + photos.length) % photos.length;
    const node = photos[current], image = node.querySelector('img');
    large.alt = image.alt;
    large.src = node.querySelector('a').href;
    $('#neo-photo-index').textContent = 'Photo ' + (current+1) + ' / ' + photos.length;
    $('#neo-caption').textContent = image.alt;
  }
  for (const node of images) listen(node.querySelector('a'),'click',ev => {
    if (!ordinaryClick(ev) || !gallery.showModal) return;
    ev.preventDefault();
    slide(photos.indexOf(node));
    gallery.showModal();
  });
  listen($('[data-prev]'),'click',()=>slide(current-1));
  listen($('[data-next]'),'click',()=>slide(current+1));
  listen(gallery,'keydown',ev => {
    if (ev.key === 'ArrowLeft') slide(current-1);
    if (ev.key === 'ArrowRight') slide(current+1);
  });
  listen(large,'touchstart',ev=>{ touchX=ev.touches[0].clientX; });
  listen(large,'touchend',ev=>{
    const distance = touchX - ev.changedTouches[0].clientX;
    if (Math.abs(distance)>55 && ev.changedTouches.length===1) slide(current+Math.sign(distance));
    touchX=undefined;
  });

  const videos = all('[data-platform]'), search = $('#neo-q'), topic = $('#neo-topic'), year = $('#neo-year');
  const moreFilms = $('[data-more-videos]');
  let platform = 'all', filmLimit = 9, matches = [];
  function updateFilms() {
    const words = search.value.toLowerCase().trim().split(/\s+/);
    matches = videos.filter(v => (platform === 'all' || v.dataset.platform === platform) &&
      (!topic.value || v.dataset.topic === topic.value) && (!year.value || v.dataset.year === year.value) &&
      words.every(word => (v.textContent + ' ' + v.dataset.year).toLowerCase().includes(word)));
    reveal(videos, matches, filmLimit, moreFilms, $('#neo-video-count'), 'appearances');
    show($('#neo-no-films'), !matches.length);
  }
  function resetPage() { filmLimit = 9; updateFilms(); }
  const pickChannel = configureFilters('channel',key => {platform=key;resetPage();});
  listen(search,'input', resetPage);
  [year,topic].forEach(field=>listen(field,'change',resetPage));
  listen(moreFilms,'click',() => {
    const next = matches[filmLimit];
    filmLimit += 12;
    updateFilms();
    next?.querySelector('a').focus({preventScroll:true});
  });
  function resetFilms() {
    search.value = topic.value = year.value = '';
    pickChannel('all');
  }
  listen($('#neo-reset'),'click',resetFilms);

  const staff = all('[data-staff]'), moreStaff = $('[data-more-staff]'), staffSearch = $('#neo-staff-q');
  let staffYear = 'all', staffLimit = 6, staffMatches = [];
  function updateStaff() {
    const words = staffSearch.value.toLowerCase().trim().split(/\s+/);
    staffMatches = staff.filter(v => (staffYear === 'all' || v.dataset.staff === staffYear) &&
      words.every(word => v.textContent.toLowerCase().includes(word)));
    reveal(staff, staffMatches, staffLimit, moreStaff, $('#neo-staff-count'), 'videos');
  }
  const pickYear = configureFilters('staff-year',key=>{staffYear=key;staffLimit=6;updateStaff();});
  listen(staffSearch,'input',()=>{staffLimit=6;updateStaff();});
  listen(moreStaff,'click',()=>{
    const next = staffMatches[staffLimit];
    staffLimit += 10;
    updateStaff();
    next?.querySelector('a').focus({preventScroll:true});
  });

  // The page never fetches a poster, script or iframe from any video platform on its own.
  const player = $('#neo-player'), screen = $('#neo-screen');
  for (const button of all('[data-film]')) listen(button, 'click', ev => {
    const {film,title} = button.dataset;
    if (!ordinaryClick(ev) || !player.showModal || !/^[a-zA-Z0-9_-]{11}$/.test(film)) return;
    ev.preventDefault();
    $('#neo-film-title').textContent = title;
    $('#neo-original').href = button.href;
    const frame = document.createElement('iframe');
    frame.title = title + ' on YouTube';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'origin';
    frame.src = 'https://www.youtube-nocookie.com/embed/' + film + '?autoplay=1&playsinline=1';
    screen.replaceChildren(frame);
    player.showModal();
  });
  listen(player,'close',()=>screen.replaceChildren());
  for (const dialog of [gallery,player]) {
    listen(dialog.querySelector('[data-close]'),'click',()=>dialog.close());
    listen(dialog,'click',ev=>{
      if (ev.target !== dialog) return;
      const r=dialog.getBoundingClientRect();
      if (ev.clientX<r.left || ev.clientX>r.right || ev.clientY<r.top || ev.clientY>r.bottom) dialog.close();
    });
  }

  const months = $('#neo-months');
  const price = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
  function cost() {
    const n=Number(months.value), fee=Number(months.dataset.rate), diff=n*fee-Number(months.dataset.buy);
    $('#neo-cost').textContent = n + (n===1?' month':' months') + ' × ' + price.format(fee) + ' = ' + price.format(n*fee);
    $('#neo-diff').textContent = diff ? price.format(Math.abs(diff)) + (diff>0?' above':' below') + ' the advertised purchase price.' : 'Equal to the advertised purchase price.';
  }
  listen(months,'input',cost);
  const template = 'Observation date and original public link:\nRelationship to 1X, loan or sponsorship:\nModel and software:\nTask and success criterion:\nControl mode (or unknown):\nCompleted / attempted:\nElapsed time, human time and interventions:\nOutcome, failures or follow-up:\nWhat may we quote or link to?';
  listen($('#neo-template'),'click',()=>{
    const field = $('#contact-form textarea');
    if (!field.value.includes('Observation date and original public link:')) {
      const proposed = (field.value ? field.value.trimEnd() + '\n\n' : '')+template;
      if (proposed.length <= field.maxLength) field.value = proposed;
    }
    field.focus();
  });
  function revealTarget() {
    const id = location.hash.slice(1);
    const target = id && document.getElementById(id);
    if (!target || !root.contains(target)) return;
    if (images.includes(target)) {
      pickPhotos('all');
      photoLimit = Math.ceil((images.indexOf(target)+1)/6)*6;
      updatePhotos();
    } else if (videos.includes(target)) {
      resetFilms();
      filmLimit = Math.max(9, videos.indexOf(target)+1);
      updateFilms();
    } else if (staff.includes(target)) {
      staffSearch.value='';
      pickYear('all');
      staffLimit = Math.max(6,staff.indexOf(target)+1);
      updateStaff();
    } else if (target.closest('details')) {
      target.closest('details').open = true;
    } else return;
    target.scrollIntoView({block:'start'});
  }
  all('[data-enhance]').forEach(node=>show(node,true));
  updatePhotos();
  updateFilms();
  updateStaff();
  cost();
  listen(window,'hashchange',revealTarget);
  revealTarget();
})();
