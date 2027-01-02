// Approved English interviews only. Drafts, correspondence and permissions stay outside Git.
import { readFileSync, statSync } from 'node:fs';
import { jsonLdScript, organizationRef, websiteRef, SITE_URL } from './structured-data.mjs';
import { madridToday } from './editorial-model.mjs';
import { checkPortrait } from './protagonistas-photo.mjs';
import { validateInterviews } from './protagonistas-model.mjs';

export const sectionPath = '/protagonistas/';
export const interviewPath = (row) => sectionPath + row.slug + '/';
const photoPath = (row) => '/assets/protagonistas/' + row.photo.file;
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = (r) => `<time datetime="${r.published}">${new Date(r.published).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })}</time>`;
const num = (n) => String(n).padStart(2, '0');
const portrait = (r, lazy = false) => `<img src="${photoPath(r)}" width="${r.photo.width}" height="${r.photo.height}" alt="${esc(r.photo.alt)}"${lazy ? ' loading="lazy"' : ''} decoding="async">`;
const byline = (r) => `<p class="pi-name"><strong>${esc(r.name)}</strong><span>${esc(r.role)}, ${esc(r.organisation)}</span></p>`;
const topics = (r) => `<p class="pi-meta">${esc(r.topic)} <span aria-hidden="true">/</span> ${when(r)}</p>`;
const sheet = (version) => `<link rel="stylesheet" href="/assets/protagonistas.css?v=${version('assets/protagonistas.css')}">`;
const intro = 'Meet the people who build robots and their components, integrate them, put them to work and train the next generation of engineers.';
export function interviews() {
  const rows = JSON.parse(readFileSync(new URL('../editorial/protagonistas.json', import.meta.url), 'utf8'));
  const path = file => new URL('../assets/protagonistas/' + file, import.meta.url);
  const approved = validateInterviews(rows, (file) => statSync(path(file), { throwIfNoEntry: false })?.isFile());
  const today = madridToday();
  for (const r of approved) {
    if (r.published > today) throw new Error('Future interviews must stay outside the public repository');
    checkPortrait(r.photo, readFileSync(path(r.photo.file)));
  }
  return approved;
}
export const interviewUrls = () => [sectionPath, ...interviews().map(interviewPath)];

export function latestInterview(version) {
  const r = interviews()[0];
  return `${sheet(version)}
<section class="pi-home" aria-labelledby="pi-home-title">
  ${portrait(r, true)}
  <div><p class="pi-meta"><a href="${sectionPath}">Industry Voices</a> <span aria-hidden="true">/</span> Robotics interviews</p>
  <h2 id="pi-home-title"><a href="${interviewPath(r)}">${esc(r.title)} <span aria-hidden="true">→</span></a></h2>
  <p>${esc(r.name)}, ${esc(r.organisation)}</p></div>
</section>`;
}

function cover(r, lazy) {
  return `<article class="pi-feature">
    ${portrait(r, lazy)}
    <div>${topics(r)}
      <h2><a href="${interviewPath(r)}">${esc(r.title)}</a></h2>
      ${byline(r)}
      <p class="pi-summary">${esc(r.summary)}</p>
      <a class="pi-go" href="${interviewPath(r)}">Read the interview with ${esc(r.name)} <span aria-hidden="true">→</span></a>
    </div>
  </article>`;
}

function interview(r) {
  const nav = r.questions.map((q, i) => `<li><a href="#question-${q.id}"><span>${num(i + 1)}</span>${esc(q.label)}</a></li>`).join('');
  const text = r.questions.map((q, i) => `<section class="pi-question" aria-labelledby="question-${q.id}">
      <h2 id="question-${q.id}" tabindex="-1"><span aria-hidden="true">${num(i + 1)}</span>${esc(q.question)}</h2>
      ${q.answer.map((p) => `<p>${esc(p)}</p>`).join('\n      ')}
    </section>`).join('\n    ');
  const links = r.links.map((x) => `<li><a href="${esc(x.url)}" rel="noopener noreferrer">${esc(x.label)}</a></li>`).join('');
  return `<article class="pi">
  <header class="pi-feature">
    <div>${topics(r)}
      <h1>${esc(r.title)}</h1>
      ${byline(r)}
      <p class="pi-summary">${esc(r.summary)}</p>
    </div>
    <figure>${portrait(r)}<figcaption>${esc(r.photo.credit)}</figcaption></figure>
  </header>
  <div class="pi-reading">
    <nav aria-label="Interview questions"><p class="pi-meta">In this interview</p><ol>${nav}</ol></nav>
    <div class="pi-text">
    ${text}
    <footer class="pi-context"><h2>About this interview</h2>
      <p>${esc(r.origin)}</p>
      ${links ? `<ul>${links}</ul>` : ''}
      <a class="pi-go" href="${sectionPath}">All interviews <span aria-hidden="true">→</span></a>
    </footer>
    </div>
  </div>
</article>`;
}

function articleData(r) {
  return jsonLdScript({
    '@context': 'https://schema.org', '@type': 'Article', genre: 'Interview',
    headline: r.title, description: r.summary, datePublished: r.published, inLanguage: 'en',
    url: SITE_URL + interviewPath(r), image: SITE_URL + photoPath(r),
    publisher: organizationRef(), isPartOf: websiteRef(),
    about: { '@type': 'Person', name: r.name, affiliation: { '@type': 'Organization', name: r.organisation } },
    ...(r.links.length ? { citation: r.links.map((x) => x.url) } : {}),
  });
}

export function interviewPages({ page, crumbs, assetVersion }) {
  const rows = interviews();
  const head = sheet(assetVersion) + '\n';
  const files = new Map();
  const index = `${crumbs([['/', 'whyhumanoid'], [null, 'Industry Voices']])}
<div class="pi">
  <header class="pi-title"><div><p class="kicker">Robotics interviews</p><h1>Industry Voices</h1></div>
    <p class="lede">${intro}</p>
  </header>
  ${rows.map((r, i) => cover(r, i > 0)).join('\n  ')}
  <aside class="pi-pitch"><h2>Who should we interview next?</h2>
    <p>Use “Industry Voices” as the subject. Tell us about a robot, the job it was meant to do and who saw what happened. We interview people by email and publish in English. Please share only public information. We ask for permission before quoting a reply or using a photo.</p>
    <a class="pi-go" href="/contact/">Suggest an interview <span aria-hidden="true">→</span></a>
  </aside>
</div>`;
  files.set('protagonistas/index.html', page({ title: 'Industry Voices · Robotics interviews · whyhumanoid', path: sectionPath, description: intro, head, body: index }));
  for (const r of rows) {
    const path = interviewPath(r);
    const trail = crumbs([['/', 'whyhumanoid'], [sectionPath, 'Industry Voices'], [null, r.name]]);
    files.set(path.slice(1) + 'index.html', page({
      title: `${r.name} · ${r.topic} · Industry Voices · whyhumanoid`,
      description: r.summary, path, type: 'article', head: head + articleData(r) + '\n',
      body: trail + '\n' + interview(r),
    }));
  }
  return files;
}
