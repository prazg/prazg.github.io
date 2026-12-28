/**
 * HTML builders shared by the live page (js/app.js) and by scripts/render_static.mjs, which writes the same
 * markup into index.html so that every portal is listed and linked even when scripts do not run.
 */
import { DOMAIN_ICONS } from './portalData.js';
import { APP_VIEWS, NEPAL_VIEWS, RESEARCH_PATH, RUNTIME_LABELS, previewPath } from './presentation.js';

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const EXT = 'target="_blank" rel="noopener noreferrer"';
export const icon = (id) => DOMAIN_ICONS[id] || DOMAIN_ICONS['mri-calipers'];

export function appRow(app, isCurrent = false) {
  return `
    <li class="row${isCurrent ? ' is-current' : ''}" id="app-${escapeHtml(app.id)}" data-accent="${escapeHtml(app.accent)}">
      <a class="row-main" href="${escapeHtml(app.liveUrl)}" ${EXT} data-app="${escapeHtml(app.id)}"${isCurrent ? ' aria-current="true"' : ''}>
        <span class="row-icon">${icon(app.iconId)}</span>
        <span class="row-text"><strong>${escapeHtml(app.name)}</strong> <span>${escapeHtml(APP_VIEWS[app.id].plain)}</span></span>
      </a>
      <a class="row-repo" href="${escapeHtml(app.repoUrl)}" ${EXT} aria-label="${escapeHtml(app.name)} source code"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m8.5 7-5 5 5 5M15.500 7l5 5-5 5"/></svg></a>
    </li>`.replace('15.500', '15.5');
}

export function appGroups(apps, categories, currentId) {
  return categories
    .filter((cat) => cat.id !== 'all')
    .map((cat) => {
      const list = apps.filter((app) => app.categoryId === cat.id);
      if (!list.length) return '';
      return `
  <section class="row-group" aria-label="${escapeHtml(cat.label)}">
    <h3>${escapeHtml(cat.label)} <span>${list.length}</span></h3>
    <ul>${list.map((app) => appRow(app, app.id === currentId)).join('')}
    </ul>
  </section>`;
    })
    .join('');
}

export function runtimeText(app) {
  return RUNTIME_LABELS[app.runtimeGroup] || '';
}

const PATH_ART = {
  scan: '<svg viewBox="0 0 120 72" aria-hidden="true"><rect class="art-film" x="1" y="2" width="68" height="68" rx="2"/><g transform="translate(-25)"><path class="art-line" d="M60 9c13 0 20 11 20 27s-8 28-20 28-20-12-20-28S47 9 60 9Z"/><path class="art-line art-thin" d="M60 12v14M60 48v13M47 24c5 2 4 7 9 7M73 24c-5 2-4 7-9 7M46 44c5-1 6-6 11-5M74 44c-5-1-6-6-11-5"/><circle class="art-tumour" cx="70" cy="26" r="6"/></g></svg>',
  features: `<svg viewBox="0 0 120 72" aria-hidden="true">${Array.from({ length: 60 }, (_, i) => {
    const x = i % 12;
    const y = Math.floor(i / 12);
    const v = Math.abs(Math.sin(x * 1.7 + y * 2.9) * Math.cos(y * 1.3 - x * 0.6));
    return `<rect class="${v > 0.62 ? 'art-tumour' : 'art-cell'}" style="opacity:${(0.25 + 0.75 * v).toFixed(2)}" x="${2 + x * 9.8}" y="${9 + y * 11}" width="8.400" height="9.400"/>`;
  }).join('')}</svg>`.replaceAll('8.400', '8.4').replaceAll('9.400', '9.4'),
  immune: `<svg viewBox="0 0 120 72" aria-hidden="true">${Array.from({ length: 64 }, (_, i) => {
    const hot = i % 2 === 0;
    const a = Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1;
    const b = Math.abs(Math.sin(i * 12.9898) * 24634.6345) % 1;
    const r = Math.sqrt(a) * 29;
    const cx = (hot ? 32 : 84) + Math.cos(b * 6.283) * r * 1.02;
    const cy = 36 + Math.sin(b * 6.283) * r;
    return `<circle class="${hot ? 'art-tumour' : 'art-cell'}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(1.8 + a * b * 2.6).toFixed(1)}"/>`;
  }).join('')}<path class="art-line art-dash" d="M64 2C54 24 64 46 54 70"/></svg>`,
  patient: '<svg viewBox="0 0 120 72" aria-hidden="true"><path class="art-line" d="M8 60h104"/><path class="art-line art-thin" d="M8 44h104M8 28h104M8 12h104"/><path class="art-line art-strong" d="M10 48 28 40 46 45 64 30 82 33 108 15"/><circle class="art-tumour" cx="108" cy="15" r="4.500"/></svg>'.replace('4.500', '4.5')
};

export function researchPath(repos) {
  const byId = new Map(repos.map((r) => [r.id, r]));
  return RESEARCH_PATH.map((step) => `
  <li class="path-step">
    <div class="path-art">${PATH_ART[step.id]}</div>
    <h3>${escapeHtml(step.title)}</h3>
    <p>${escapeHtml(step.text)}</p>
    <ul class="path-repos">${step.repos.map((id) => {
      const repo = byId.get(id);
      return `
      <li><a href="${escapeHtml(repo.repoUrl)}" ${EXT}>${escapeHtml(repo.name)}</a> <span>${escapeHtml(repo.summary)}</span></li>`;
    }).join('')}
    </ul>
  </li>`).join('');
}

export function nepalCards(portals) {
  return portals.map((portal) => {
    const view = NEPAL_VIEWS[portal.id];
    return `
  <article class="portal${view.lead ? ' portal-lead' : ''}">
    <a class="portal-shot" href="${escapeHtml(portal.liveUrl)}" ${EXT} tabindex="-1" aria-hidden="true"><img src="${escapeHtml(previewPath(portal.liveUrl))}" alt="" width="1040" height="650" loading="lazy" decoding="async" /></a>
    <h3><a href="${escapeHtml(portal.liveUrl)}" ${EXT}>${escapeHtml(portal.name)}</a>${view.ne ? ` <span lang="ne">${view.ne}</span>` : ''}</h3>
    <p>${escapeHtml(view.plain)}</p>
    <a class="portal-repo" href="${escapeHtml(portal.repoUrl)}" ${EXT} aria-label="${escapeHtml(portal.name)} source code">Source code</a>
  </article>`;
  }).join('');
}

export function formatAuthors(text) {
  return escapeHtml(text || 'Prajwal Ghimire').replace(
    /\b(Prajwal\s+Ghimire|P\.?\s*Ghimire|Ghimire,?\s*P\.?(?:\s*G\.)?|Ghimire\s+Prajwal)\b/gi,
    '<strong>$1</strong>'
  );
}

export const PUB_TYPES = Object.freeze([
  { id: 'journal', label: 'Journal article', plural: 'Journal articles' },
  { id: 'book-chapter', label: 'Book chapter or reference', plural: 'Book chapters and references' },
  { id: 'abstract-letter', label: 'Abstract or letter', plural: 'Abstracts and letters' },
  { id: 'preprint', label: 'Preprint', plural: 'Preprints' }
]);

export function publicationRow(pub) {
  const links = pub.links || {};
  const type = PUB_TYPES.find((t) => t.id === pub.category);
  const facts = [type ? type.label : 'Publication'];
  if (pub.citations > 0) facts.push(`cited ${pub.citations} ${pub.citations === 1 ? 'time' : 'times'}`);
  if (pub.isOpenAccess) facts.push('open access');
  const out = [
    ['DOI', links.doi], ['PubMed', links.pubmed], [pub.arxivId ? `arXiv ${pub.arxivId}` : 'arXiv', links.arxiv],
    ['Full text', links.pdf], ['Scholar', links.googleScholar], ['ResearchGate', links.researchGate]
  ].filter(([, href]) => href);
  return `
  <article class="pub" data-type="${escapeHtml(pub.category)}">
    <p class="pub-year">${escapeHtml(pub.year || '')}</p>
    <div class="pub-main">
      <h3><a href="${escapeHtml(links.primary || '#publications')}" ${EXT}>${escapeHtml(pub.title)}</a></h3>
      <p class="pub-authors">${formatAuthors(pub.authors)}</p>
      <p class="pub-venue"><cite>${escapeHtml(pub.venue || '')}</cite> <span class="pub-facts"><i class="swatch" aria-hidden="true"></i>${escapeHtml(facts.join(', '))}</span></p>
      <p class="pub-links">${out.map(([label, href]) => `<a href="${escapeHtml(href)}" ${EXT}>${escapeHtml(label)}</a>`).join(' ')} <button type="button" class="btn-text" data-pub-bibtex="${escapeHtml(pub.id)}">Copy BibTeX</button></p>
    </div>
  </article>`;
}

const PEAKS = { Dhaulagiri: ['Dhaulagiri', '8,167 m'], Manaslu: ['Manaslu', '8,163 m'], Everest: ['Sagarmatha', '8,848.86 m'] };

/** The Himalaya from the south: the highest ground in four bands running parallel to the range. */
export function skylineSvg(data) {
  const W = 1440;
  const H = 300;
  const n = data.bands[0].length;
  const y = (m, band) => H - 14 - (m / 8848) * (232 - band * 4) - (3 - band) * 6;
  const paths = data.bands.map((band, b) => {
    const pts = band.map((m, i) => `${((i / (n - 1)) * W).toFixed(1)} ${y(m, b).toFixed(1)}`);
    return `<path class="ridge ridge-${b}" d="M0 ${H}L${pts.join('L')}L${W} ${H}Z"/>`;
  });
  const labels = Object.entries(PEAKS).map(([key, [name, height]]) => {
    const x = data.peaks[key] * W;
    const i = Math.round(data.peaks[key] * (n - 1));
    const top = Math.max(...data.bands.flatMap((band) => band.slice(Math.max(0, i - 4), i + 5)));
    const py = y(top, 0);
    return `<g class="peak" transform="translate(${x.toFixed(1)} ${py.toFixed(1)})"><path d="M0 -4V-22"/><text y="-42">${name}</text><text class="peak-height" y="-27">${height}</text></g>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMaxYMax slice" role="img" aria-label="The Himalayan skyline of Nepal seen from the south, drawn from elevation data"><defs><linearGradient id="alpenglow" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="68" y2="190"><stop class="glow-top" offset="0"/><stop class="glow-base" offset="1"/></linearGradient></defs>${paths.join('')}${labels.join('')}</svg>`;
}
