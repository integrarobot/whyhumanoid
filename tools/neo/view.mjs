import { organization, organizationRef, websiteRef } from '../structured-data.mjs';
import { assemble, escape as e, DATA, FEED, ROBOT, NEO, rss } from './model.mjs';

const date = value => new Date(value + 'T12:00:00Z').toLocaleDateString('en-GB', { year:'numeric', month:'short', day:'numeric', timeZone:'UTC' });
const out = (url, label, attrs='') => `<a href="${e(url)}" target="_blank" rel="noopener noreferrer"${attrs}>${e(label)} <span aria-hidden="true">↗</span></a>`;
const num = n => String(n).padStart(2, '0');
const usd = n => '$' + n.toLocaleString('en-US');
const stamp = value => `<time datetime="${value}">${date(value)}</time>`;
const eyebrow = label => `<span class="neo-k">${e(label)}</span>`;
const section = (id, index, topic, title, lead, content) => `
<section id="${id}" class="neo-part" aria-labelledby="heading-${id}">
  <div class="neo-title"><div>${eyebrow(num(index)+' / '+topic)}<h2 id="heading-${id}">${title}</h2></div><p>${lead}</p></div>
  ${content}
</section>`;
const credit = `<small class="neo-credit">Courtesy of 1X</small>`;
const play = `<svg aria-hidden="true" focusable="false" width="17" height="17" viewBox="0 0 20 20"><path d="M5 2L18 10 5 18Z" fill="currentColor"/></svg>`;
const chapterLinks = [['homes','Deliveries'],['story','Story'],['gallery','Photos'],['films','Videos'],['lab','Tasks'],['software','Technology'],['buyer','Buying'],['reports','Home reports'],['sources','Sources']];
const groups = { home:'NEO', gamma:'Gamma', beta:'Beta' };
const duration = sec => `${Math.floor(sec/60)}:${num(sec%60)}`;
const scope = `<p class="neo-fine">The YouTube player loads from youtube-nocookie.com only when you choose Play. Playback connects to YouTube. Instagram and X open on their own sites.</p>`;
function player(clip, label) {
  return `<a class="neo-play" href="${e(clip.url)}" data-film="${e(clip.id)}" data-title="${e(clip.title)}" aria-label="${e(label)} · ${e(clip.title)} · ${duration(clip.seconds)}" target="_blank" rel="noopener noreferrer">${play} ${e(label)} <span>${duration(clip.seconds)}</span></a>`;
}
const filters = (name, opts, label) => `<div class="neo-filters" role="group" aria-label="${e(label)}">${opts.map(([key,title],i)=>`<button type="button" data-${name}="${e(key)}" aria-pressed="${i===0}">${e(title)}</button>`).join('')}</div>`;
const photoURL = (p, sm=false) => '/assets/neo/press/'+p.id+(sm?'-sm':'')+'.jpg';
function gallery(d) {
  const { images } = d.media;
  const labels = [['all','All '+images.length], ...Object.entries(groups).map(([id,name]) => [id, name+' · '+images.filter(p=>p.generation===id).length])];
  return section('gallery',3,'Photographic archive','Three faces of <em>NEO</em>',`See how a black visor gave way to two eyes in a knitted face. These are studio images and staged scenes from the ${out(d.sources.press.url, '1X press kits')}. They illustrate design and give no evidence of autonomy.`,
  `<div class="neo-tools" data-enhance hidden>${filters('generation',labels,'Filter photos by generation')}<output id="neo-photo-count" aria-live="polite"></output></div>
  <div class="neo-pictures">${images.map((p,i)=>`
    <figure id="photo-${p.id}" data-photo="${p.generation}">
      <a href="${photoURL(p)}" aria-label="Enlarge ${e(groups[p.generation])} · ${e(p.caption)}">
        <img src="${photoURL(p,true)}" width="600" height="400" loading="lazy" decoding="async" alt="${e(p.caption)}">
        <span aria-hidden="true">${num(i+1)} / ${groups[p.generation]} <b>⤢</b></span>
      </a><figcaption>${e(p.caption)}${credit}</figcaption>
    </figure>`).join('')}</div>
  <button class="neo-more" data-more-photos type="button" hidden>Show more photographs</button>
  <dialog id="neo-lightbox" class="neo-dialog" aria-label="NEO photographs"><div class="neo-dialogbar"><span id="neo-photo-index"></span><button type="button" data-close>Close ×</button></div>
  <img alt="" id="neo-big"><div class="neo-dialogbar"><button type="button" data-prev aria-label="Previous photo">←</button><div aria-live="polite"><span id="neo-caption"></span>${credit}</div><button type="button" data-next aria-label="Next photo">→</button></div></dialog>`);
}

function archive(d) {
  const { videos, placements, posts } = d.media;
  const guide = d.media.viewing_guide.map(r=>({...r,clip:videos.find(v=>v.platform==='YouTube' && v.id===r.id)}));
  const runtime = duration(guide.reduce((sum,g)=>sum+g.clip.seconds,0));
  const collaborations = videos.filter(v=>v.collaboration).length;
  const channels = [['all','All '+placements], ...d.channels.map(c=>[c.platform,c.platform+' · '+videos.filter(v=>v.platform===c.platform).length])];
  const options = items => [...new Set(items)].map(x=>`<option>${e(x)}</option>`).join('');
  return section('films',4,'Video archive','Watch the <em>record</em>',`${placements} video appearances across ${posts} posts on 1X’s channels. Some films recur across platforms. The index includes ${collaborations} collaborations, earlier EVE work and company material for context.`,
  `<p class="neo-extra"><a href="#dar-sleeper">Also in the archive · ${d.staff_archive.videos.length} videos from 1X designer Dar Sleeper ↓</a></p>
  <details id="watch-guide"><summary>Three films to start with <span>${runtime}</span></summary>
    <p class="neo-fine">Three films by 1X. Each Play button connects to youtube-nocookie.com for that film.</p>
    <div class="neo-advice">${guide.map(({clip,question,prompt},i)=>`<div>${eyebrow(num(i+1)+' / '+clip.title)}
      <h3>${e(question)}</h3><p>${e(prompt)}</p>${player(clip,'Play')}</div>`).join('')}</div>
  </details>
  <div class="neo-tools" data-enhance hidden>${filters('channel',channels,'Filter videos by platform')}
    <div class="neo-query"><label><span>Find a film</span><input type="search" id="neo-q" placeholder="Hands, factory, Beta…" maxlength="80"></label>
    <label><span>Subject</span><select id="neo-topic"><option value="">All subjects</option>${options(videos.map(v=>v.topic).sort())}</select></label>
    <label><span>Year</span><select id="neo-year"><option value="">All years</option>${options(videos.map(v=>v.published.slice(0,4)))}</select></label></div>
  </div>
  <div class="neo-tools" data-enhance hidden><output id="neo-video-count" aria-live="polite"></output><button type="button" class="neo-reset" id="neo-reset">Clear filters</button></div>
  ${scope}
  <ol class="neo-films">${videos.map(v=>`
    <li data-platform="${v.platform}" data-year="${v.published.slice(0,4)}" data-topic="${e(v.topic)}" id="clip-${v.platform.toLowerCase()}-${v.id}${v.slide ? '-'+v.slide : ''}">
      <div class="neo-film-meta"><span>${v.platform}</span>${stamp(v.published)}</div>
      <div class="neo-film-name"><b>${e(v.title)}</b><small>${e(v.topic)} · @${e(v.author)}${v.collaboration ? ' · Collaboration' : ''}${v.slide ? ' · Slide '+v.slide : ''}</small></div>
      <div class="neo-actions">${v.platform==='YouTube' ? player(v, 'Play') : ''}${out(v.url,v.platform==='YouTube'?'Original':'Open on '+v.platform,` aria-label="${e(v.title)} on ${v.platform}${v.slide ? ', slide '+v.slide : ''}"`)}</div>
    </li>`).join('')}</ol>
  <p id="neo-no-films" hidden>No match. Try a different subject or clear the filters.</p>
  <button class="neo-more" data-more-videos type="button" hidden>Show more videos</button>
  <details><summary>What does this archive cover?</summary><p>${e(d.coverage)} A carousel can contain several videos. Each points to the relevant slide, though Instagram may open at the first one. “Context” includes corporate history, merchandise and EVE. Platform dates can differ by time zone.</p>
  <p>The <a href="https://www.1x.tech/press" target="_blank" rel="noopener noreferrer">1X press kits</a> also list separate footage for the media. On 30 December we found five Beta clips (shirt, coffee, wiping, watering and a teaser) and one Gamma film in the file lists. They sit outside the channel count. A file name alone cannot tell us whether it repeats a scene above.</p>
  <p>${d.channels.map(c=>out(c.url,c.platform)).join(' · ')} · ${out(d.channels[0].index,'Uploads playlist')} · ${out(d.channels[1].index,'Instagram grid')}</p></details>
  <dialog id="neo-player" class="neo-dialog" aria-labelledby="neo-film-title"><div class="neo-dialogbar"><span id="neo-film-title"></span><button type="button" data-close>Close ×</button></div>
  <div id="neo-screen"></div><p><a id="neo-original" target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a></p></dialog>`);
}

function teamArchive(d) {
  const { staff_archive:staff } = d;
  const receiptLink = id => {
    const receipt = d.evidence.recipient_reports.find(r=>r.related_staff_post_id===id);
    return receipt ? ` <a href="#${receipt.id}">Read the recipient’s account</a>` : '';
  };
  const list = staff.videos;
  const years = [...new Set(list.map(x=>x.published.slice(0,4)))];
  const spotlight = id => {
    const item = list.find(v=>v.id===id);
    return `<div>${eyebrow(item.topic+' / '+duration(item.seconds))}<h3>${e(item.title)}</h3><p>${e(item.note)}</p>${out(item.url,'Watch on X')}</div>`;
  };
  return `<aside class="neo-team" id="dar-sleeper" aria-labelledby="team-name">
    <div class="neo-title"><div>${eyebrow('Inside 1X · '+list.length+' videos on X')}<h2 id="team-name">The designer’s <em>diary</em></h2></div>
    <p>${out(staff.account,'Dar Sleeper')}, 1X’s chief designer, shares the work that goes into a polished launch, from motion tests to casting. His account is a company perspective. We keep it separate from 1X’s channels and recipient reports.</p></div>
    <div class="neo-advice">${['2138068306854809799','2010932042805199164','1983590777600029097'].map(spotlight).join('')}</div>
    <div class="neo-tools" data-enhance hidden>${filters('staff-year',[['all','All '+list.length], ...years.map(y=>[y,y])],'Filter Dar Sleeper videos by year')}
      <label class="neo-staff-find">Search Dar’s videos <input id="neo-staff-q" type="search" maxlength="80" placeholder="Laundry, stairs, Beta…"></label>
      <output id="neo-staff-count" aria-live="polite"></output></div>
    <ol class="neo-films neo-staff-films">${list.map(v=>`<li id="dar-${v.id}" data-staff="${v.published.slice(0,4)}">
      <div class="neo-film-meta"><span>${e(v.topic)} · ${duration(v.seconds)}</span>${stamp(v.published)}</div>
      <div class="neo-film-name"><b>${e(v.title)}</b><p>${e(v.note)}${receiptLink(v.id)}${v.id==='2050297095022866768'?' <a href="#clip-youtube-RhRGq1im_bM">Compare the YouTube cut</a>':''}</p></div>
      <div class="neo-actions">${out(v.url,'Open on X',` aria-label="${e(v.title)} on X"`)}</div>
    </li>`).join('')}</ol>
    <button class="neo-more" data-more-staff type="button" hidden>Show more from Dar</button>
    <p class="neo-fine">Selected original posts, including replies, dated in UTC. Durations are approximate. One scene can appear more than once. Compare the <a href="#dar-1904226390922420639">painting source</a> with the <a href="#dar-1905384219708473532">later treatment</a>.</p>
  </aside>`;
}

function homeReports(d, api) {
  const { evidence:{owner_reports:reports,reviewed_homes:homes,recipient_reports:receipts} } = d;
  return section('reports',8,'Field notes','Living with <em>NEO</em>',`A first impression is a starting point. At a week and a month we want to know whether the same job became easier, how much help it took and what changed after an update.`,`
  ${receipts.map(r=>`<div class="neo-receipt" id="${r.id}">
    <div>${eyebrow('Recipient account · '+(r.programme || r.relationship)+' · '+date(r.published))}
      <h3>${e(r.title)}</h3><p>${e(r.summary)}</p>
      ${r.control_claim ? `<p>Asked about remote control, the recipient described the action in this clip as ${e(r.control_claim.mode.replaceAll('_',' '))}. We could not verify that claim.</p>` : ''}
      <div class="neo-actions">${r.sources.map((k,i)=>out(d.sources[k].url,i?d.sources[k].title:(new URL(d.sources[k].url).hostname==='x.com'?'Original post on X':'Original post'),i===0?' class="neo-solid"':'')).join('')}</div>
    </div>
    <div>${eyebrow('What the posts leave open')}<p>${e(r.limits)}</p>
      ${r.related_staff_post_id?`<p>The <a href="#dar-${r.related_staff_post_id}">designer’s post</a> refers to the same robot. We count the recipient’s account once.</p>`:''}
      <p class="neo-fine">Reviewed ${stamp(r.reviewed)} · Control mode unverified</p>
    </div>
  </div>`).join('')}
  <div class="neo-columns"><div>
    <h3>${homes ? homes+' documented '+(homes===1?'home':'homes') : 'What happens a week later?'}</h3>
    ${reports.length ? reports.map(r=>`<div class="neo-report" id="${r.id}"><b>${e(r.task)}</b> · ${stamp(r.observed)}<p>${e(r.result)}</p>
    <p>${e(r.case_key)} · ${e(r.relationship)} · ${e(r.evidence.replaceAll('_',' '))} · ${e(r.control.replaceAll('_',' '))} · ${e(r.version || 'Version unknown')}</p>
    <p>${['attempts','completed','interventions','elapsed_minutes','human_minutes'].map(k=>k.replaceAll('_',' ')+' '+(r[k]??'unknown')).join(' · ')}</p>
    ${out(r.url, 'Original post')} · Published ${stamp(r.published)} · Reviewed ${stamp(r.reviewed)}</div>`).join('') : `<p>We have yet to document a household task by a recipient. A useful next test would be the same load of laundry on two different days. How many items made it into the basket, who helped and how long did it take?</p>`}
    <h3>What counts?</h3>
    <ol class="neo-steps"><li>Trace the original post to someone who received a unit. Identify loans, staff connections, developer access and sponsorship.</li><li>Record the version, task, human help, time, attempts, failures and interruptions. Leave unseen steps unknown.</li><li>Group repeat visits to the same home. Seek a second source before calling an account corroborated. Preserve corrections and review requests to remove material.</li></ol>
    <p class="neo-fine">We link to public evidence after review. We seek permission before reproducing household images. For corrections or removal, ${out('https://whyhumanoid.com/contact/', 'contact the editor')}.</p>
  </div>
  <div class="neo-intake">
    ${eyebrow('Contribute to this record')}<h3>Have you lived with NEO?</h3>
    <p>Send a public link or describe a single task. Please leave out private addresses, serial numbers, faces, children, account details and private footage.</p>
    <form id="contact-form" method="post" action="/contact/" data-endpoint="${e(api)}/v1/contact">
      <div class="neo-pair"><label>Name or alias<input name="name" maxlength="100" autocomplete="nickname" required></label><label>Reply email<input name="email" type="email" autocomplete="email" maxlength="254" required></label></div>
      <label>What are you sharing?<select name="subject" required>
        <option>NEO | A delivery or first week</option><option>NEO | A task or follow-up</option><option>NEO | Public link for review</option><option>NEO | A problem or service experience</option><option>NEO | Correction or removal request</option></select></label>
      <label>Message<textarea name="message" rows="5" minlength="10" maxlength="5000" required placeholder="Original public link, date, relationship to 1X, software version, task, result and human help."></textarea></label>
      <div class="neo-actions"><button type="button" id="neo-template" data-enhance hidden>Add task template</button></div>
      <div hidden aria-hidden="true"><label>Leave empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
      <p class="neo-fine">Your message goes privately to our editor for review and a possible reply. Sending does not publish it or grant rights to photographs. <a href="/privacy/">Privacy</a></p>
      <button id="contact-submit" type="submit" class="neo-solid" disabled>Send message</button>
      <p id="contact-status" role="status" aria-live="polite" tabindex="-1"></p>
    </form><noscript><p>Enable JavaScript to send your message or use <a href="/contact/">Contact</a>.</p></noscript>
  </div></div>`);
}

function article(d, api) {
  const { rollout:r, software:sw, specifications:spec, commercial:c, lab, timeline, media, sources } = d;
  const cite = ids => `<div class="neo-cites">${ids.map(k=>out(sources[k].url, sources[k].publisher+' · '+sources[k].title)).join('')}</div>`;
  const film = id => media.videos.find(v=>v.platform === 'YouTube' && v.id===id);
  const receipts = d.evidence.recipient_report_count;
  const demo = d.evidence.maker_demo, companion = sw.companion, faq = d.product_faq, pack = spec.battery_comparison;
  const dates = [...new Set(timeline.map(t=>t.date.slice(0,4)))];
  const photo = id => media.images.find(x=>x.id===id);
  const feature = (id, tag, body) => `<figure><a href="#photo-${id}"><img src="${photoURL(photo(id),true)}" loading="lazy" decoding="async" alt="${e(photo(id).caption)}" width="600" height="400"></a><figcaption>${credit}<h3>${tag}</h3><p>${body}</p></figcaption></figure>`;
  const months = Math.floor(c.ownership/c.subscription_per_month);
  const table = [
    ['Height and weight',`5 ft 6 in (about ${Math.round(spec.height_in*2.54)} cm) · ${spec.mass_lb} lb (about ${Math.round(spec.mass_lb*0.45359237)} kg)`],
    ['Lifting and carrying',`Lift ${spec.lift_lb} lb · carry ${spec.carry_lb} lb · arm payload ${spec.per_arm_lb} lb. These are different ratings. Ask for the reach, grip and duration for your task.`],
    ['Walking and running',`${spec.walking_m_s} m/s walking · ${spec.max_running_m_s} m/s maximum running speed. Neither measures how quickly NEO completes a chore.`],
    ['Battery',`1X lists ${spec.battery_Wh} Wh in the specifications and ${pack.faq_kWh} kWh (${pack.faq_Wh} Wh) in its running cost FAQ. The ${pack.difference_Wh} Wh gap is unexplained. Ask for a photo of the battery label on the unit offered to you.`,'neo-battery'],
    ['Runtime',`1X quotes ${spec.runtime_h} hours and ${spec.charge_minutes_per_hour_claimed} minutes of charging per hour of use. Ask how long it lasts on your particular task.`],
    ['Protection',`Body ${spec.ingress.body} · hands ${spec.ingress.hands}. The hand rating cannot be applied to the whole robot.`],
    ['Perception',spec.sensors.join(' · ')],
    ['Compute and radio',[spec.compute, ...spec.connectivity].join(' · ')],
  ];
  return `<article class="neo" id="neo">
  <header class="neo-hero">
    <div class="neo-intro"><p class="neo-k">1X / Robot biography · Updated ${stamp(d.updated)}</p>
      <h1>NEO <em>at home</em></h1>
      <p class="neo-lead">Who has one, what can it do on its own, and when might it reach your front door?</p>
      <p>1X says the first NEOs went to friends and family in the San Francisco Bay Area in December. One recipient has already given the robot a name. <a href="#receipt-carlton">Meet Carlton →</a></p>
      <div class="neo-actions"><a class="neo-solid" href="#homes">Follow deliveries ↓</a><a href="#buyer">Before you reserve →</a></div>
    </div>
    <div class="neo-portrait">
      <div class="neo-orbit" aria-hidden="true"></div>
      <img src="/assets/robots/1x-neo/neo-full-body.webp" alt="NEO standing upright in its grey knitted suit" width="291" height="971" fetchpriority="high">
      <div class="neo-scale" aria-hidden="true">168 cm</div>
      <p><span>NEO</span> 1X · Home Robot ${credit}</p>
    </div>
  </header>
  <nav class="neo-chapters" aria-label="In this story">${chapterLinks.map(([id,label],i)=>`<a href="#${id}"><span>${num(i+1)}</span> ${label}</a>`).join('')}</nav>
  <div class="neo-rail">
    <a href="#homes"><strong>${r.units_delivered===null?'Undisclosed':r.units_delivered}</strong><span>Units delivered</span></a>
    <a href="#reports"><strong>${receipts}</strong><span>First-hand recipient ${receipts===1?'account':'accounts'}</span></a>
    <a href="#gallery"><strong>${media.images.length}</strong><span>Press photographs</span></a>
    <a href="#films"><strong>${media.placements}</strong><span>1X channel appearances</span></a>
  </div>
  ${section('homes',1,'Delivery tracker','Who has <em>one?</em>',
    `1X says more than 10,000 people reserved a robot in the first five days. It has yet to say how many people have received one. We track the two events separately.`,
    `<ol class="neo-phases">${r.phases.map((p,i)=>`<li data-stage="${p.status}">${eyebrow(p.time)}<h3>${e(p.title)}</h3><p>${e(p.body)}</p></li>`).join('')}</ol>
    <div class="neo-split"><div><h3>Why your place in line can change</h3><p>Within each phase, 1X lists proximity to a working service centre first, followed by reservation priority (including Early Access) and eligibility. A low reservation number alone gives you no delivery date.</p>${cite(r.sources)}</div>
    <aside class="neo-watch">${eyebrow('From 1X · 29 Dec 2026')}<h3>The first handovers</h3><p>Watch delivery day through 1X’s lens, then see <a href="#receipt-carlton">what one recipient posted</a>.</p>
      <div class="neo-actions">${player(film('8HwGn8u5sww'),'Play on this page') } ${out(film('8HwGn8u5sww').url,'YouTube')}</div>
      <p class="neo-fine">Only Play loads the privacy-enhanced YouTube player.</p></aside></div>`)}
  ${section('story',2,'Biography','Before the <em>front door</em>',
    `An early robot cooked a steak under human control. Two years later 1X says NEO can plan a task on board. Here’s what happened in between.`,
    `<div class="neo-generations">
      ${feature('beta-still-01','Beta · 2024','A dark visor and contrasting panels. The home prototype steps away from EVE’s wheels.')}
      ${feature('gamma-profile','Gamma · 2025','A softer outline, a knit covering and a ring of light beside the head.')}
      ${feature('home-b-profile','NEO · 2025 to today','Two exposed camera eyes and a face covered in fabric. The commercial robot people could reserve.')}
    </div>
    <div class="neo-biography">${dates.map(year=>`<details${year===dates.at(-1)?' open':''} id="year-${year}"><summary>${year} <span>${e({'2023':'Halodi and the first funding round for NEO','2024':'Beta and a kitchen challenge','2025':'Gamma, Redwood and launch day','2026':'The factory, the hands and the first homes'}[year] || 'New developments')}</span></summary>
    ${timeline.filter(t=>t.date.startsWith(year)).map(t=>`<div class="neo-entry">${stamp(t.date)}<div><h3>${e(t.title)}</h3><p>${e(t.text)}</p>${cite(t.sources)}</div></div>`).join('')}</details>`).join('')}</div>`)}
  ${gallery(d)}
  ${archive(d)}
  ${teamArchive(d)}
  ${section('lab',5,'Evidence by task','A shirt and a <em>cereal box</em>',
    `Would you trust the same robot to steam your shirt and pour your breakfast? In January, 1X tested eight tasks on hardware. The difference between the two was 93 percentage points.`,
    `<div class="neo-columns">
      <figure class="neo-chart"><figcaption>${eyebrow('1X lab · '+date(lab.published))}<h3>Success by task</h3><p>${lab.attempts_per_task} attempts per task · % successful</p></figcaption>
        ${lab.tasks.map(t=>`<div><span>${e(t.task)}</span><meter min="0" max="100" value="${t.percent}" aria-label="${e(t.task)} success rate">${t.percent}%</meter><b>${t.percent}%</b></div>`).join('')}
        <p class="neo-fine">Whole percentages read from the maker’s chart. Its error bars represent one standard error. These trials predate the December release.</p>${cite(lab.sources)}
      </figure>
      <div><h3>What would count as a useful result?</h3>
        <p>For laundry, start with the basket as the household left it. Time the entire job, including sorting, retries, charging and putting things away. Count the minutes a person spends preparing the scene or rescuing the robot.</p>
        <p>An edited clip can show a grasp. It cannot tell us how often the grasp fails or whether a person had to finish the job. The January chart cannot predict the success rate of a December unit in a different kitchen.</p>
        <h3>Three ways to read a film</h3>
        <dl class="neo-dl"><div><dt>Teleoperated</dt><dd>A person directed Beta through the cooking challenge. ${out(sources.cook.url,'Production note')}</dd></div>
        <div><dt>Programmed</dt><dd>Waves, high fives and similar gestures can come from a built-in sequence. ${out(sources.product.url,'Release notes')}</dd></div>
        <div><dt>Autonomous attempt</dt><dd>Ask to see the command, full run, interventions and result. If the control mode is unclear, record it as unknown.</dd></div></dl>
      </div></div>
    <aside id="${demo.id}" class="neo-demo" aria-labelledby="neo-demo-title">
      <div>
        ${eyebrow('1X World Model Lab · '+date(demo.published))}
        <h3 id="neo-demo-title">${demo.panels} views. How many attempts?</h3>
        <p>${e(demo.visible)}</p>
        <div class="neo-actions">${out(sources[demo.source].url, 'Watch on X · '+duration(demo.seconds),' class="neo-solid"')}
          <a href="#dar-2137978118728241579">See Dar’s mapping video</a></div>
      </div>
      <div><p>${e(demo.claim)}</p><p>${e(demo.limit)}</p>
        ${cite(demo.sources.slice(1))}
      </div>
    </aside>`)}
  ${section('software',6,'Hardware and software','Who is <em>in control?</em>',
    `1X sold the idea of remote expert help in October 2025. In December 2026 it said it had removed Expert Mode from the core product. 1X describes autonomy as the default. Owners can still drive the robot.`,
    `<div class="neo-columns"><div>
       ${eyebrow('Release '+sw.release+' · '+date(sw.date))}<h3>What changed inside the head</h3>
       <p>1X says it stopped its vision-language-action programmes. A smaller version of the 1X World Model now runs on Thor inside NEO. It predicts how a scene might change and turns that prediction into motion, revisiting its plan four times a second.</p>
       <p>The delivery update says NEO can build a map, find objects, navigate and attempt a spoken request on board. Success varies with the job and the room. Older product copy still describes Redwood, so check the software actually installed.</p>
       ${cite(['launch','update','delivery'])}
       <h3>Getting to know the household</h3>
       <p>1X describes a robot that turns towards the person talking and remembers names and places. It puts the response time at ${companion.response_seconds_claimed.join(' to ')} seconds, down from ${companion.previous_response_seconds_claimed.join(' to ')}. These are the company’s figures for conversation. A physical task can take much longer.</p>
       <p>Owners can shape NEO’s tone with instructions. Gestures still come from a recorded library. 1X describes generating them to fit the conversation as future work.</p>
       ${cite(['update','product'])}
       <h3>Controls and the SDK</h3>
       <p>NEO OS ${e(sw.os)} supports local control by keyboard and gamepad, phone-based recovery and a Quest 3 interface for users. 1X also lists a software stop. An operator can drive a robot even when a remote expert service is absent.</p>
       <p>SDK ${e(sw.sdk)} lists ${sw.cpp_endpoints} C++ endpoints on ${e(sw.sdk_platform)}, including joint commands, camera streams, task dispatch and simulation. Confirm permissions and local access before allowing another application to control a unit.</p>
       ${cite(['product','compute'])}
     </div><div>
       ${eyebrow('1X · consumer specifications')}<h3>Under the knit</h3>
       <dl class="neo-dl">${table.map(([k,v,id])=>`<div${id?` id="${e(id)}"`:''}><dt>${e(k)}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>
       <h3>Which hands will arrive?</h3><p>The product sheet lists 22 degrees of freedom per hand. The V3 article counts 22 in the fingers and palm, plus three at the wrist. 1X says its fleet moved to V4. The comparable V4 figure and individual shipping configuration remain open.</p>
       <p>1X reports 230,480,697 tendon test cycles and a tenfold reliability improvement in 2026. A tendon on a test rig tells us little about the time between service calls in a household.</p>${cite(spec.sources)}
     </div></div>`)}
  ${section('buyer',7,'Buyer’s guide','Before you <em>reserve</em>',
    `Our view is to wait if you need reliable help with a particular chore. A reservation makes most sense for someone who accepts an uncertain date, early software and a limited service area.`,
    `<div class="neo-prices">
      <div>${eyebrow('Early Access · US')}<strong>${usd(c.ownership)}</strong><p>1X advertises a three-year warranty, premium support and priority delivery. Its FAQ says owners need no extra subscription.</p></div>
      <div>${eyebrow('Standard · US')}<strong>${usd(c.subscription_per_month)}<small> / month</small></strong><p>1X lists a starter package and standard delivery. At the end you can extend the subscription or return NEO. Check the term and return costs.</p></div>
      <div>${eyebrow('Reservation')}<strong>${usd(c.reservation)}</strong><p>Due at pre-order. The terms credit the deposit towards a purchase. The final price may change before acceptance.</p></div>
    </div>
    <div class="neo-split"><div><h3>Start the clock when the invitation is sent</h3>
      <p>The December letter describes the deposit as refundable until the robot is ready. The published terms specify a deadline of ${c.deposit_refund_days_after_invitation_sent} days after 1X sends the order invitation. After that, you may lose the deposit even if you never complete the order.</p>
      <p>The terms describe personal household use and restrict resale. Save the terms that apply when you sign up and ask 1X to confirm the applicable deadline. The company can cancel a pre-order and refund the deposit.</p>
      ${cite(c.sources)}
    </div>
    <div class="neo-cost">${eyebrow('Compare advertised prices')}<h3>What would ${months>36?'three years':'a subscription'} cost?</h3>
      <label data-enhance hidden for="neo-months">Months of subscription<input id="neo-months" type="range" min="1" max="60" step="1" value="36" data-rate="${c.subscription_per_month}" data-buy="${c.ownership}"></label>
      <output for="neo-months" id="neo-cost">36 months × ${usd(c.subscription_per_month)} = ${usd(36*c.subscription_per_month)}</output>
      <p id="neo-diff">${usd(c.ownership-36*c.subscription_per_month)} below the advertised purchase price.</p>
      <p class="neo-fine">At a constant rate, payments first exceed ${usd(c.ownership)} in month ${months+1}. This only compares payments. It ignores ownership value, different service levels, taxes, delivery, repairs and cancellation terms. The deposit is excluded.</p>
    </div></div>
    <div class="neo-advice">${d.decisions.map(item=>`<div><h3>${e(item.title)}</h3><p>${e(item.text)}</p>${cite(item.sources)}</div>`).join('')}</div>
    <details id="neo-cooking"><summary>Can I count on NEO to cook dinner?</summary>
      <p>1X says it initially restricts cooking. It suggests asking for recipes or help with the clean-up. The 2024 steak challenge featured a person operating NEO Beta remotely. That film gives you no way to judge whether a delivered unit can prepare dinner.</p>${cite(['product','cook'])}</details>
    <details id="neo-data-sharing"><summary>Privacy, cameras and visitors</summary>
      <p>The release notes describe on-device face recognition, voice enrolment and profile deletion. Conversation context can persist across restarts for up to ${companion.context_hours_up_to} hours. ${e(companion.corrections)} How long recordings are kept remains unclear.</p>
      <p>${e(faq.data_for_requests)} The FAQ also offers an opt-out for sharing data to improve NEO. Ask whether it covers live corrections, what visitors can decline and how you can check the setting on your unit.</p>${cite(['product','privacy','update'])}</details>
    <details id="neo-safe-use"><summary>Water, supervision and repairs</summary>
      <p>${e(faq.use)} The FAQ calls the hands waterproof and cautions against getting the rest of the robot wet.</p>
      <p>Ask for the operating manual for the delivered hardware. Confirm restrictions near stairs, pets, children, hot objects and water, and what happens during a fall or loss of connectivity. Request written instructions for emergency stopping, account revocation, secure updates, repairs and returns.</p>
      <p>The soft exterior, low-inertia tendons and software controls are design features described by 1X. A safe operating envelope for your particular home still needs to be established.</p>${cite(['product','support'])}</details>
    <details><summary>Can I get one outside California?</summary>
      <p>The launch discussed more markets in 2027. The newer delivery plan starts in the Bay Area and names Los Angeles next. Check the service area, taxes, local conformity documents, spare parts and warranty coverage before arranging delivery abroad.</p>${cite(['delivery','launch'])}</details>`)}
  ${homeReports(d,api)}
  ${section('sources',9,'Reading room','Follow the <em>evidence</em>',
    `We distinguish company statements, press access, lab tests and first-hand reports. Dates refer to publication unless we identify an event separately. A published clip does not establish who controlled the robot.`,
    `<div class="neo-columns"><div><h3>Beyond the launch films</h3><p>Watch the Wall Street Journal’s hands-on test and interview together. Both predate the change to Expert Mode. The New Frontier visit offers another look at the robot before deliveries. None of these visits counts as a customer handover.</p>${cite(['wsj','interview','access','wired'])}
    <p>We’re watching for updates from Carlton’s recipient, the next service centre, developer terms, a V4 specification and repeat tests after software updates.</p></div>
    <div><h3>Follow changes</h3>
      ${d.changes.slice(0,4).map(change=>`<p id="change-${e(change.id)}">${stamp(change.date)} · <a href="#${change.section}">${e(change.title)}</a></p><p>${e(change.text)}</p>`).join('')}
      <div class="neo-actions"><a class="neo-solid" href="${FEED}">RSS feed</a><a href="${DATA}">Public JSON for agents</a></div>
      <p class="neo-fine">The feed records editorial reviews. Data version ${e(d.schema_version)} includes dated sources and separate control modes. A null value means unknown. A zero report count only describes this record.</p>
    </div></div>
    <details id="references"><summary>Read all ${Object.keys(sources).length} sources</summary><ol class="neo-references">${Object.entries(sources).map(([k,s])=>`<li id="ref-${k}">${out(s.url,s.publisher+' · '+s.title)} <small>${s.published?stamp(s.published):'Checked '+date(s.checked)}</small></li>`).join('')}</ol></details>
    <p class="neo-fine">Published by whyhumanoid · ${stamp('2026-12-30')} · Last updated ${stamp(d.updated)}</p>
    <div class="neo-end"><a href="${ROBOT}">NEO specifications and suppliers →</a><a href="/companies/1x/">1X company profile →</a><a href="#neo">Back to top ↑</a></div>`)}
</article>`;
}

export function neoTeaser() {
  return `<section class="neo-teaser" id="neo-at-home"><h2><a href="${NEO}">NEO at home · Follow the first deliveries →</a></h2>
<p>On 29 December 2026, 1X reported its first handovers to friends and family in the Bay Area. It also said it had removed remote Expert Mode from the core product. Older catalogue references to Expert Mode and Redwood describe launch plans.</p>
<p class="key"><a href="${NEO}#buyer">Price and refund window</a> · <a href="${NEO}#gallery">Photos</a> · <a href="${NEO}#films">Video archive</a> · <a href="${NEO}#dar-sleeper">Dar Sleeper’s videos</a> · <a href="${NEO}#reports">Home reports</a> · <a href="${DATA}">Public JSON</a></p></section>`;
}

export function addNeo(files, {site, page, crumbs, version, api, jsonLdScript}) {
  const d = assemble(site);
  const title = '1X NEO at home: deliveries, price, photos and videos | whyhumanoid';
  const description = 'Follow 1X NEO from prototype to first homes. Check delivery eligibility, the $200 deposit, autonomy tests, software changes, photographs and the video archive.';
  const graph = {
    '@context':'https://schema.org','@type':'Article','@id':d.article+'#article',url:d.article,headline:'NEO at home',
    description,inLanguage:'en',datePublished:'2026-12-30',dateModified:d.updated,
    author:organizationRef(),publisher:organization(),isPartOf:websiteRef(),mainEntityOfPage:d.article,
    about:{'@type':'Thing',name:d.robot.model,url:d.robot.canonical},
    citation:Object.values(d.sources).map(s=>s.url),
    mentions:{'@type':'Dataset',name:'1X NEO rollout evidence',url:site+DATA,dateModified:d.updated,
      description:'Dated manufacturer claims, media references, recipient accounts and separate household observations.',
      distribution:{'@type':'DataDownload',encodingFormat:'application/json',contentUrl:site+DATA}},
  };
  files.set(NEO.slice(1)+'index.html',page({
    title,description,path:NEO,section:'humanoids',type:'article',
    head:`<link rel="stylesheet" href="/assets/neo.css?v=${version('assets/neo.css')}">
<link rel="alternate" type="application/rss+xml" href="${FEED}" title="NEO at home updates">
<link rel="alternate" type="application/json" href="${DATA}" title="NEO public data">
${jsonLdScript(graph)}\n`,
    body:crumbs([['/', 'whyhumanoid'], ['/humanoids/', 'Humanoids'], [ROBOT,'1X NEO'], [null,'NEO at home']])+'\n'+article(d,api).replace(/[ \t]+$/gm,''),
    tail:`<script defer src="/assets/neo.js?v=${version('assets/neo.js')}"></script>\n<script defer src="/assets/contact.js?v=${version('assets/contact.js')}"></script>`
  }));
  files.set(DATA.slice(1),JSON.stringify(d,null,2)+'\n');
  files.set(FEED.slice(1),rss(d));
}
