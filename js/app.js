/**
 * Page controller for https://prazg.github.io/ (Dr Prajwal Ghimire, @prazg)
 * No dependencies. Facts live in portalData.js, presentation in presentation.js, markup in render.js.
 */

import {
  CATEGORY_FILTERS,
  NEPAL_PORTALS,
  NEURO_AI_APPS,
  RADIOGENOMICS_REPOS,
  RUNTIME_FILTERS,
  WORKFLOW_GOALS,
  buildBibtexCitation,
  buildMarkdownDirectory,
  buildPlainTextCitation
} from './portalData.js';
import { PUBLICATIONS_DATA } from './publicationsData.js';
import { APP_VIEWS, GOAL_LABELS, MODEL_FIGURE, NEPAL_VIEWS, SUPPORT, previewPath } from './presentation.js';
import { PUB_TYPES, appGroups, escapeHtml, icon, publicationRow, runtimeText } from './render.js';

const THEME_STORAGE_KEY = 'prazg-portal-theme';
const PUB_PAGE_SIZE = 12;
const NARROW = '(max-width: 60rem)';

const state = {
  theme: 'dark',
  search: '',
  category: 'all',
  runtime: 'all',
  goal: null,
  current: 'open-cranio-plan',
  exportFormat: 'plain',
  pubSearch: '',
  pubCategory: 'all',
  pubYear: 'all',
  pubSort: 'newest',
  pubLimit: PUB_PAGE_SIZE
};

const appById = new Map(NEURO_AI_APPS.map((app) => [app.id, app]));
const publications = PUBLICATIONS_DATA?.publications || [];
let stage = null;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const scrollBehavior = () => (reducedMotion() ? 'auto' : 'smooth');

/* Light: "dark" is the microscope's blue light, "light" is its white light
   ========================================================================== */
function applyTheme(theme, { from, save = true } = {}) {
  const next = theme === 'light' ? 'light' : 'dark';
  const commit = () => {
    state.theme = next;
    document.documentElement.setAttribute('data-theme', next);
    const isBlue = next === 'dark';
    document.getElementById('theme-toggle')?.setAttribute('aria-checked', String(isBlue));
    const label = document.getElementById('theme-toggle-label');
    if (label) label.textContent = isBlue ? 'Blue light' : 'White light';
    document.querySelectorAll('[data-light]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.light === next));
    });
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isBlue ? '#120c40' : '#f3f5fb');
    stage?.setLight(isBlue);
    updateCaption();
  };
  if (save) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage can be blocked. The choice then lasts for this visit only.
    }
  }
  if (from && document.startViewTransition && !reducedMotion() && next !== state.theme) {
    const box = from.getBoundingClientRect();
    const root = document.documentElement.style;
    root.setProperty('--light-x', `${box.left + box.width / 2}px`);
    root.setProperty('--light-y', `${box.top + box.height / 2}px`);
    document.startViewTransition(commit);
  } else {
    commit();
  }
}

/* The 3D stage and its landmarks
   ========================================================================== */
const stageView = { world: 'brain', selected: null };
let captionTouched = false;

function updateCaption() {
  const caption = document.getElementById('stage-caption');
  if (!caption || stageView.selected || document.querySelector('.no-stage')) return;
  if (stageView.world === 'nepal') {
    caption.textContent = 'Nepal, from the Terai plains to the Himalaya. Each point is an open-data portal.';
  } else if (state.theme === 'light') {
    caption.textContent = 'White light. The same tumour is still there, in the right frontal lobe, and its edge is much harder to see.';
  } else if (captionTouched) {
    caption.textContent = 'Blue light. With 5-ALA, glioblastoma glows pink while the brain around it stays blue.';
  } else {
    caption.textContent = 'Each point is a tool, placed near the anatomy it is for. The pink glow is a glioblastoma under blue light. Try white light.';
  }
}

function showStageCard(item) {
  const card = document.getElementById('stage-card');
  if (!card) return;
  stageView.selected = item;
  card.innerHTML = item
    ? `<div class="stage-info">
        <div>
          <h2>${escapeHtml(item.name)}</h2>
          <p>${escapeHtml(item.plain)}</p>
          <p class="stage-place">${escapeHtml(item.place)}</p>
        </div>
        <a class="btn btn-primary" aria-label="Open ${escapeHtml(item.name)}" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Open</a>
      </div>`
    : '<p id="stage-caption" class="stage-caption"></p>';
  if (!item) updateCaption();
}

async function initStage() {
  const canvas = document.getElementById('stage-canvas');
  const layer = document.getElementById('stage-landmarks');
  const poster = document.getElementById('stage-poster');
  if (!canvas || !layer) return;

  const off = NEURO_AI_APPS.filter((app) => !APP_VIEWS[app.id].mni);
  const items = [
    ...NEURO_AI_APPS.map((app) => {
      const view = APP_VIEWS[app.id];
      return {
        id: app.id, world: 'brain', name: app.name, plain: view.plain, url: app.liveUrl, accent: app.accent, mni: view.mni,
        ringAngle: view.mni ? undefined : ((off.indexOf(app) + 0.5) / off.length) * Math.PI * 2,
        place: view.mni ? `Placed at: ${view.place}` : 'Placed on the frame, as it is not tied to one region'
      };
    }),
    ...NEPAL_PORTALS.map((portal) => {
      const view = NEPAL_VIEWS[portal.id];
      return { id: portal.id, world: 'nepal', name: portal.name, plain: view.plain, url: portal.liveUrl, accent: portal.accent, geo: view.geo, place: `Placed at: ${view.place}` };
    })
  ];

  layer.innerHTML = items
    .map((item, i) => `<button type="button" class="landmark is-off" data-item="${i}" data-accent="${item.accent}" tabindex="-1" aria-pressed="false"><span class="landmark-dot" aria-hidden="true"></span><span class="landmark-name">${escapeHtml(item.name)}</span></button>`)
    .join('');
  const buttons = [...layer.children];

  const fail = () => {
    canvas.hidden = true;
    layer.hidden = true;
    document.querySelector('.stage-controls')?.setAttribute('hidden', '');
    const caption = document.getElementById('stage-caption');
    if (caption) caption.textContent = 'With 5-ALA, glioblastoma glows pink under blue light while the brain around it stays blue.';
    if (poster) poster.hidden = false;
    document.getElementById('hero')?.classList.add('no-stage');
  };
  try {
    stage = await createStageLazily({
      canvas,
      landmarks: items.map((item, i) => ({ ...item, el: buttons[i] })),
      reducedMotion,
      onReady: () => document.getElementById('hero')?.classList.add('stage-ready')
    });
  } catch (error) {
    console.warn('3D stage unavailable:', error);
  }
  if (!stage) {
    fail();
    return;
  }
  stage.setLight(state.theme === 'dark');

  const inWorld = () => buttons.filter((_, i) => items[i].world === stageView.world);
  const setTabStop = (button) => {
    buttons.forEach((b) => { b.tabIndex = b === button ? 0 : -1; });
  };
  setTabStop(inWorld()[0]);

  const select = (button) => {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    if (button) {
      setTabStop(button);
      showStageCard(items[Number(button.dataset.item)]);
      stage.face(button);
    } else {
      showStageCard(null);
      stage.release();
    }
  };

  layer.addEventListener('click', (event) => {
    const button = event.target.closest('.landmark');
    if (button) select(button.getAttribute('aria-pressed') === 'true' ? null : button);
  });
  layer.addEventListener('keydown', (event) => {
    const list = inWorld();
    const at = list.indexOf(document.activeElement);
    if (at < 0) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      const next = list[(at + step + list.length) % list.length];
      select(next);
      next.focus({ preventScroll: true });
    } else if (event.key === 'Escape') {
      select(null);
    }
  });

  const setWorld = (world) => {
    if (world === stageView.world) return;
    stageView.world = world;
    select(null);
    document.getElementById('hero')?.setAttribute('data-world', world);
    document.querySelectorAll('[data-world]').forEach((b) => {
      if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(b.dataset.world === world));
    });
    stage.setWorld(world);
    setTabStop(inWorld()[0]);
    updateCaption();
  };
  document.querySelectorAll('button[data-world]').forEach((b) => b.addEventListener('click', () => setWorld(b.dataset.world)));

  const pause = document.getElementById('stage-pause');
  if (reducedMotion()) pause?.setAttribute('hidden', '');
  pause?.addEventListener('click', () => {
    const paused = pause.getAttribute('aria-pressed') !== 'true';
    pause.setAttribute('aria-pressed', String(paused));
    pause.setAttribute('aria-label', paused ? 'Resume rotation' : 'Pause rotation');
    stage.setPlaying(!paused);
  });
}

async function createStageLazily(options) {
  const { createStage } = await import('./stage.js');
  return createStage(options);
}

/* Tools: goals, filters, worklist and viewer
   ========================================================================== */
function renderGoals() {
  const container = document.getElementById('workflow-grid');
  if (!container) return;
  container.innerHTML = WORKFLOW_GOALS.map((goal) => `
    <button type="button" class="goal" data-workflow-id="${escapeHtml(goal.id)}" data-accent="${escapeHtml(goal.accent)}" aria-pressed="${state.goal === goal.id}">
      ${icon(goal.iconId)}<span>${escapeHtml(GOAL_LABELS[goal.id])}</span>
    </button>`).join('');
}

function renderGoalNote() {
  const banner = document.getElementById('workflow-recommendation-banner');
  const tip = document.getElementById('workflow-banner-tip');
  const goal = WORKFLOW_GOALS.find((g) => g.id === state.goal);
  if (!banner || !tip) return;
  banner.hidden = !goal;
  tip.textContent = goal ? goal.workflowTip : '';
}

function fillSelects() {
  const count = (key, id) => (id === 'all' ? NEURO_AI_APPS.length : NEURO_AI_APPS.filter((a) => a[key] === id).length);
  const category = document.getElementById('category-select');
  const runtime = document.getElementById('runtime-select');
  if (category) {
    category.innerHTML = CATEGORY_FILTERS.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.id === 'all' ? 'All fields' : c.label)} (${count('categoryId', c.id)})</option>`).join('');
  }
  if (runtime) {
    const names = { all: 'Anywhere', 'browser-local': 'In your browser', 'gpu-portal': 'With your own GPU', 'registry-web': 'As an open registry' };
    runtime.innerHTML = RUNTIME_FILTERS.map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(names[r.id] || r.label)} (${count('runtimeGroup', r.id)})</option>`).join('');
  }
}

function filteredApps() {
  const words = state.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const goal = WORKFLOW_GOALS.find((g) => g.id === state.goal);
  return NEURO_AI_APPS.filter((app) => {
    if (goal && !goal.recommendedIds.includes(app.id)) return false;
    if (state.category !== 'all' && app.categoryId !== state.category) return false;
    if (state.runtime !== 'all' && app.runtimeGroup !== state.runtime) return false;
    if (!words.length) return true;
    const text = [app.name, app.category, app.privacyRuntime, app.summary, APP_VIEWS[app.id].plain, ...app.capabilities].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** The visible order of the list, which groups tools by field. */
function orderedApps() {
  const list = filteredApps();
  return CATEGORY_FILTERS.flatMap((cat) => list.filter((app) => app.categoryId === cat.id));
}

function renderApps() {
  const grid = document.getElementById('apps-grid');
  const empty = document.getElementById('apps-empty-state');
  const count = document.getElementById('suite-results-count');
  const reset = document.getElementById('reset-all-filters-btn');
  const viewer = document.getElementById('viewer');
  if (!grid || !viewer) return;
  const list = orderedApps();
  document.getElementById('viewer-slot')?.append(viewer);
  if (list.length && !list.some((app) => app.id === state.current)) state.current = list[0].id;
  grid.innerHTML = appGroups(list, CATEGORY_FILTERS, state.current);
  if (empty) empty.hidden = list.length > 0;
  if (count) count.textContent = list.length === NEURO_AI_APPS.length ? `${list.length} tools` : `${list.length} of ${NEURO_AI_APPS.length} tools`;
  if (reset) reset.hidden = !(state.search.trim() || state.category !== 'all' || state.runtime !== 'all' || state.goal);
  viewer.hidden = list.length === 0;
  if (list.length) renderViewer();
}

function placeViewer() {
  const viewer = document.getElementById('viewer');
  const slot = document.getElementById('viewer-slot');
  const row = document.getElementById(`app-${state.current}`);
  if (!viewer || !slot) return;
  if (window.matchMedia(NARROW).matches && row) row.append(viewer);
  else slot.append(viewer);
}

function renderViewer() {
  const app = appById.get(state.current);
  const list = orderedApps();
  if (!app) return;
  const set = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  document.querySelectorAll('#apps-grid .row').forEach((row) => {
    const on = row.id === `app-${app.id}`;
    row.classList.toggle('is-current', on);
    const link = row.querySelector('.row-main');
    if (on) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
  set('viewer-title', app.name);
  set('viewer-plain', APP_VIEWS[app.id].plain);
  set('viewer-count', `${list.indexOf(app) + 1} of ${list.length}`);
  set('viewer-summary', app.summary);
  set('viewer-runtime', `${runtimeText(app)}. ${app.privacyRuntime}.`);
  const caps = document.getElementById('viewer-caps');
  if (caps) caps.innerHTML = app.capabilities.map((c) => `<li>${escapeHtml(c)}</li>`).join('');
  const image = document.getElementById('viewer-img');
  if (image) image.src = previewPath(app.liveUrl);
  const links = { 'viewer-open': app.liveUrl, 'viewer-shot': app.liveUrl, 'viewer-repo': app.repoUrl };
  for (const [id, href] of Object.entries(links)) document.getElementById(id)?.setAttribute('href', href);
  document.getElementById('viewer')?.setAttribute('data-accent', app.accent);
  placeViewer();
}

function selectApp(id, { scroll = false, focus = false } = {}) {
  if (!appById.has(id)) return;
  state.current = id;
  if (!filteredApps().some((app) => app.id === id)) resetFilters();
  else renderViewer();
  const row = document.getElementById(`app-${id}`);
  if (scroll) row?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
  if (focus) row?.querySelector('.row-main')?.focus({ preventScroll: true });
}

function stepApp(delta) {
  const list = orderedApps();
  const at = list.findIndex((app) => app.id === state.current);
  if (!list.length) return;
  selectApp(list[(at + delta + list.length) % list.length].id);
  document.getElementById(`app-${state.current}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' });
}

function resetFilters() {
  Object.assign(state, { search: '', category: 'all', runtime: 'all', goal: null });
  const values = { 'app-search': '', 'category-select': 'all', 'runtime-select': 'all' };
  for (const [id, value] of Object.entries(values)) {
    const el = document.getElementById(id);
    if (el) el.value = value;
  }
  renderGoals();
  renderGoalNote();
  renderApps();
}

function initTools() {
  fillSelects();
  renderGoals();
  renderGoalNote();
  renderApps();

  document.getElementById('workflow-grid')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-workflow-id]');
    if (!button) return;
    const id = button.dataset.workflowId;
    state.goal = state.goal === id ? null : id;
    if (state.goal) state.current = WORKFLOW_GOALS.find((g) => g.id === id).recommendedIds[0];
    renderGoals();
    renderGoalNote();
    renderApps();
    document.querySelector(`[data-workflow-id="${id}"]`)?.focus({ preventScroll: true });
  });
  document.getElementById('clear-workflow-btn')?.addEventListener('click', resetFilters);
  document.getElementById('reset-all-filters-btn')?.addEventListener('click', resetFilters);
  document.getElementById('empty-reset-btn')?.addEventListener('click', resetFilters);
  document.getElementById('app-search')?.addEventListener('input', (event) => {
    state.search = event.target.value;
    renderApps();
  });
  document.getElementById('category-select')?.addEventListener('change', (event) => {
    state.category = event.target.value;
    renderApps();
  });
  document.getElementById('runtime-select')?.addEventListener('change', (event) => {
    state.runtime = event.target.value;
    renderApps();
  });

  // A plain click previews the tool here. Ctrl, Cmd, Shift or middle click still opens it in a new tab.
  const grid = document.getElementById('apps-grid');
  grid?.addEventListener('click', (event) => {
    const link = event.target.closest('.row-main');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    selectApp(link.dataset.app);
  });
  grid?.addEventListener('keydown', (event) => {
    const link = event.target.closest?.('.row-main');
    if (!link || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    event.preventDefault();
    stepApp(event.key === 'ArrowDown' ? 1 : -1);
    document.getElementById(`app-${state.current}`)?.querySelector('.row-main')?.focus({ preventScroll: true });
  });
  document.getElementById('viewer-prev')?.addEventListener('click', () => stepApp(-1));
  document.getElementById('viewer-next')?.addEventListener('click', () => stepApp(1));
  window.matchMedia(NARROW).addEventListener('change', placeViewer);

  const openFromHash = () => {
    const match = window.location.hash.match(/^#app-(.+)$/);
    if (match) selectApp(match[1], { scroll: true });
  };
  window.addEventListener('hashchange', openFromHash);
  openFromHash();
}

/* Figure: one dot per open model, one square per open dataset
   ========================================================================== */
function renderModelFigure() {
  const el = document.getElementById('kpi-grid');
  if (!el) return;
  const block = (title, groups, kind) => {
    const total = groups.reduce((sum, g) => sum + g.count, 0);
    return `<div class="unit-row"><p class="unit-total"><strong>${total}</strong> ${title}</p><ul class="unit-groups">${groups
      .map((g) => `<li style="--n:${g.count}"><a href="${escapeHtml(appById.get(g.app).liveUrl)}" target="_blank" rel="noopener noreferrer"><span class="units units-${kind}" aria-hidden="true">${'<i></i>'.repeat(g.count)}</span><span class="unit-label"><strong>${g.count}</strong> ${escapeHtml(g.label)}</span></a></li>`)
      .join('')}</ul></div>`;
  };
  el.innerHTML = block('foundation models', MODEL_FIGURE.models, 'dot') + block('datasets and benchmarks', MODEL_FIGURE.datasets, 'square');
}

/* Publications
   ========================================================================== */
function buildPaperBibtex(pub) {
  const firstWord = (pub.title || 'work')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .find((w) => w.length > 3) || 'paper';
  const citeKey = `ghimire${pub.year || 'nd'}_${firstWord}`;
  const entryType =
    pub.category === 'book-chapter'
      ? 'incollection'
      : pub.category === 'preprint'
        ? 'misc'
        : 'article';
  const venueField =
    pub.category === 'book-chapter'
      ? 'booktitle'
      : pub.category === 'preprint'
        ? 'howpublished'
        : 'journal';

  const bibAuthors =
    Array.isArray(pub.authorList) && pub.authorList.length > 0
      ? pub.authorList.join(' and ')
      : String(pub.authors || 'Ghimire, Prajwal')
          .replace(/,\s*…,\s*/g, ' and ')
          .replace(/,\s*et al\.?/gi, ' and others')
          .split(/\s*,\s*/)
          .filter(Boolean)
          .join(' and ');

  const fields = [
    `  author  = {${bibAuthors}}`,
    `  title   = {{${pub.title || ''}}}`,
    `  ${venueField} = {${pub.venue || ''}}`,
    `  year    = {${pub.year || ''}}`
  ];
  if (pub.doi) fields.push(`  doi     = {${pub.doi}}`);
  if (pub.arxivId) {
    fields.push(`  eprint  = {${pub.arxivId}}`);
    fields.push('  archivePrefix = {arXiv}');
  }
  if (pub.links?.primary) fields.push(`  url     = {${pub.links.primary}}`);

  return `@${entryType}{${citeKey},\n${fields.join(',\n')}\n}`;
}

function filteredPublications() {
  const words = state.pubSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = publications.filter((pub) => {
    if (state.pubCategory === 'arxiv' ? !pub.arxivId : state.pubCategory !== 'all' && pub.category !== state.pubCategory) return false;
    if (state.pubYear !== 'all' && String(pub.year) !== state.pubYear) return false;
    if (!words.length) return true;
    const text = [pub.title, pub.venue, pub.authors, ...(pub.authorList || []), pub.year, pub.doi, pub.pmid, pub.arxivId].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const cites = (p) => p.citations || 0;
  const year = (p) => p.year || 0;
  const sorters = {
    cited: (a, b) => cites(b) - cites(a) || year(b) - year(a),
    oldest: (a, b) => year(a) - year(b) || cites(b) - cites(a),
    newest: (a, b) => year(b) - year(a) || String(b.date || '').localeCompare(String(a.date || '')) || cites(b) - cites(a)
  };
  return list.sort(sorters[state.pubSort]);
}

function renderPublications() {
  const listEl = document.getElementById('publications-list');
  if (!listEl) return;
  const list = filteredPublications();
  const shown = list.slice(0, state.pubLimit);
  listEl.innerHTML = shown.map(publicationRow).join('');
  const show = (id, visible) => {
    const el = document.getElementById(id);
    if (el) el.hidden = !visible;
    return el;
  };
  show('pub-empty-state', list.length === 0);
  show('pub-pagination', list.length > shown.length);
  show('pub-reset-btn', Boolean(state.pubSearch.trim()) || state.pubCategory !== 'all' || state.pubYear !== 'all');
  const more = document.getElementById('pub-load-more-btn');
  if (more) more.textContent = `Show ${Math.min(20, list.length - shown.length)} more`;
  const all = document.getElementById('pub-show-all-btn');
  if (all) all.textContent = `Show all ${list.length}`;
  const count = document.getElementById('pub-results-count');
  if (count) count.textContent = shown.length === list.length ? `${list.length} works` : `${shown.length} of ${list.length} works`;
  document.querySelectorAll('#pub-chart [data-year]').forEach((el) => {
    el.classList.toggle('is-dim', state.pubYear !== 'all' && el.dataset.year !== state.pubYear);
    if (el.tagName === 'BUTTON') el.setAttribute('aria-pressed', String(el.dataset.year === state.pubYear));
  });
}

function setPublicationFilters(patch) {
  Object.assign(state, patch, { pubLimit: PUB_PAGE_SIZE });
  const fields = { 'pub-search': state.pubSearch, 'pub-category-select': state.pubCategory, 'pub-year-select': state.pubYear, 'pub-sort-select': state.pubSort };
  for (const [id, value] of Object.entries(fields)) {
    const el = document.getElementById(id);
    if (el && el.value !== value) el.value = value;
  }
  renderPublications();
}

/** One square per work, stacked by year. The year buttons filter the list, which holds the same data as text. */
function renderPublicationChart() {
  const el = document.getElementById('pub-chart');
  const legend = document.getElementById('pub-legend');
  if (!el) return;
  const years = publications.map((p) => p.year).filter(Boolean);
  const first = Math.min(...years);
  const last = Math.max(...years);
  const order = PUB_TYPES.map((t) => t.id);
  const columns = [];
  for (let year = first; year <= last; year += 1) {
    const works = publications
      .filter((p) => p.year === year)
      .sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || (b.citations || 0) - (a.citations || 0));
    columns.push(`<div class="pub-col"><div class="pub-cells" data-year="${year}">${works
      .map((p) => `<i data-type="${escapeHtml(p.category)}" data-pub="${escapeHtml(p.id)}"></i>`)
      .join('')}</div><button type="button" data-year="${year}" aria-pressed="false" ${works.length ? '' : 'disabled'} aria-label="${year}, ${works.length} works">${year}</button></div>`);
  }
  el.innerHTML = columns.join('');
  el.parentElement.scrollLeft = el.scrollWidth; // on a phone, start at the most recent years
  if (legend) {
    legend.innerHTML = PUB_TYPES.map((t) => {
      const n = publications.filter((p) => p.category === t.id).length;
      return `<li data-type="${t.id}"><i class="swatch" aria-hidden="true"></i>${escapeHtml(t.plural)}, ${n}</li>`;
    }).join('');
  }
  const note = document.getElementById('pub-chart-note');
  const book = publications.filter((p) => p.year === 2018 && /Case-Based Approach/i.test(p.venue)).length;
  if (note) note.textContent = `One square per work. Choose a year to list it below.${book ? ` In 2018, ${book} are chapters of one Springer textbook.` : ''}`;

  const tip = document.getElementById('pub-tooltip');
  el.addEventListener('pointermove', (event) => {
    const cell = event.target.closest('[data-pub]');
    if (!tip) return;
    if (!cell) {
      tip.hidden = true;
      return;
    }
    if (tip.dataset.for !== cell.dataset.pub) {
      const pub = publications.find((p) => p.id === cell.dataset.pub);
      tip.dataset.for = pub.id;
      tip.innerHTML = `<strong>${escapeHtml(pub.title)}</strong><span>${escapeHtml(pub.venue)}, ${pub.year}${pub.citations ? `. Cited ${pub.citations} times` : ''}</span>`;
    }
    tip.hidden = false;
    const width = tip.offsetWidth;
    tip.style.left = `${Math.max(8, Math.min(event.clientX + 14, window.innerWidth - width - 8))}px`;
    tip.style.top = `${event.clientY - tip.offsetHeight - 14}px`;
  });
  el.addEventListener('pointerleave', () => { if (tip) tip.hidden = true; });
  el.addEventListener('click', (event) => {
    const cell = event.target.closest('[data-pub]');
    const year = event.target.closest('[data-year]')?.dataset.year;
    if (cell) {
      const pub = publications.find((p) => p.id === cell.dataset.pub);
      setPublicationFilters({ pubSearch: pub.title, pubCategory: 'all', pubYear: 'all' });
    } else if (year) {
      setPublicationFilters({ pubYear: state.pubYear === year ? 'all' : year, pubSearch: '' });
    }
  });
}

function initPublications() {
  const { metadata = {}, metrics = {} } = PUBLICATIONS_DATA || {};
  const sync = document.getElementById('pub-sync-status');
  if (sync && metadata.lastUpdatedDisplay) {
    sync.textContent = `Refreshed every month from OpenAlex, arXiv, Europe PMC and ORCID. Last update: ${metadata.lastUpdatedDisplay}.`;
  }
  const facts = document.getElementById('pub-metrics-grid');
  if (facts) {
    facts.innerHTML = [
      ['Indexed works', metrics.totalWorks], ['Journal articles', metrics.journalArticles], ['Citations', metrics.totalCitations],
      ['h-index', metrics.hIndex], ['Open access', metrics.openAccessCount]
    ].map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value ?? '')}</dd></div>`).join('');
  }
  const category = document.getElementById('pub-category-select');
  if (category) {
    category.innerHTML = `<option value="all">All types</option>${PUB_TYPES.map((t) => `<option value="${t.id}">${escapeHtml(t.plural)}</option>`).join('')}<option value="arxiv">On arXiv</option>`;
  }
  const years = document.getElementById('pub-year-select');
  if (years) years.innerHTML = `<option value="all">All years</option>${(PUBLICATIONS_DATA?.years || []).map((y) => `<option value="${y}">${y}</option>`).join('')}`;

  renderPublicationChart();
  renderPublications();

  document.getElementById('pub-search')?.addEventListener('input', (e) => setPublicationFilters({ pubSearch: e.target.value }));
  document.getElementById('pub-category-select')?.addEventListener('change', (e) => setPublicationFilters({ pubCategory: e.target.value }));
  document.getElementById('pub-year-select')?.addEventListener('change', (e) => setPublicationFilters({ pubYear: e.target.value }));
  document.getElementById('pub-sort-select')?.addEventListener('change', (e) => setPublicationFilters({ pubSort: e.target.value }));
  const clear = () => setPublicationFilters({ pubSearch: '', pubCategory: 'all', pubYear: 'all' });
  document.getElementById('pub-reset-btn')?.addEventListener('click', clear);
  document.getElementById('pub-empty-reset-btn')?.addEventListener('click', clear);
  document.getElementById('pub-load-more-btn')?.addEventListener('click', () => { state.pubLimit += 20; renderPublications(); });
  document.getElementById('pub-show-all-btn')?.addEventListener('click', () => { state.pubLimit = publications.length; renderPublications(); });
  document.getElementById('pub-export-bib-btn')?.addEventListener('click', () => {
    saveFile(`${filteredPublications().map(buildPaperBibtex).join('\n\n')}\n`, 'prazg-publications.bib', 'application/x-bibtex;charset=utf-8');
  });
  document.getElementById('publications-list')?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-pub-bibtex]');
    const pub = button && publications.find((p) => p.id === button.dataset.pubBibtex);
    if (!pub) return;
    const ok = await copyText(buildPaperBibtex(pub));
    button.textContent = ok ? 'Copied BibTeX' : 'Copying was blocked';
    window.setTimeout(() => { button.textContent = 'Copy BibTeX'; }, 1800);
  });
}

/* Cite and share
   ========================================================================== */
const EXPORTS = {
  plain: () => ({ text: buildPlainTextCitation(), filename: 'prazg-reference.txt', mime: 'text/plain;charset=utf-8', noun: 'reference' }),
  bibtex: () => ({ text: buildBibtexCitation(), filename: 'prazg-clinical-ai-observatory.bib', mime: 'application/x-bibtex;charset=utf-8', noun: 'BibTeX' }),
  markdown: () => ({ text: buildMarkdownDirectory(), filename: 'prazg-open-science-ai-directory.md', mime: 'text/markdown;charset=utf-8', noun: 'directory' })
};

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;opacity:0';
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

function saveFile(text, filename, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderExport() {
  const item = EXPORTS[state.exportFormat]();
  const code = document.getElementById('export-code-preview');
  if (code) code.textContent = item.text;
  document.getElementById('export-tabpanel')?.setAttribute('aria-labelledby', `export-tab-${state.exportFormat}`);
  document.querySelectorAll('[data-export-format]').forEach((tab) => {
    const on = tab.dataset.exportFormat === state.exportFormat;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
  });
  const copy = document.getElementById('copy-export-btn');
  if (copy) copy.textContent = `Copy ${item.noun}`;
  const status = document.getElementById('copy-status');
  if (status) status.textContent = '';
}

function initExport() {
  renderExport();
  const tabs = document.getElementById('export-tabs');
  tabs?.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-export-format]');
    if (!tab) return;
    state.exportFormat = tab.dataset.exportFormat;
    renderExport();
  });
  tabs?.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const all = [...tabs.querySelectorAll('[data-export-format]')];
    const at = all.findIndex((t) => t.dataset.exportFormat === state.exportFormat);
    const next = all[(at + (event.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
    state.exportFormat = next.dataset.exportFormat;
    renderExport();
    next.focus();
  });
  const say = (text) => {
    const status = document.getElementById('copy-status');
    if (status) status.textContent = text;
  };
  document.getElementById('copy-export-btn')?.addEventListener('click', async () => {
    const item = EXPORTS[state.exportFormat]();
    say((await copyText(item.text)) ? `Copied ${item.noun}` : 'Copying was blocked. Select the text and copy it.');
  });
  document.getElementById('download-export-btn')?.addEventListener('click', () => {
    const item = EXPORTS[state.exportFormat]();
    saveFile(item.text, item.filename, item.mime);
    say(`Downloaded ${item.filename}`);
  });
}

/* Search everything (Ctrl+K or Cmd+K)
   ========================================================================== */
const CLINICAL_SCORE_SHORTCUTS = Object.freeze([
  ['gcs-p', 'GCS & GCS-Pupils (GCS-P)', 'Trauma & Neuro-ICU', 'glasgow coma pupils tbi'],
  ['marshall-ct', 'Marshall CT Classification', 'Trauma & Neuro-ICU', 'diffuse injury cisterns shift tbi'],
  ['rotterdam-ct', 'Rotterdam CT Score', 'Trauma & Neuro-ICU', 'tbi mortality cisterns edh tsah'],
  ['four-coma', 'FOUR Coma Score', 'Trauma & Neuro-ICU', 'wijdicks intubated brainstem'],
  ['impact-core', 'IMPACT Core TBI Model (0–15)', 'Trauma & Neuro-ICU', 'steyerberg 6-month mortality tbi'],
  ['denver-bcvi', 'Denver / Biffl BCVI Grade', 'Trauma & Neuro-ICU', 'carotid vertebral dissection trauma'],
  ['oslo-csdh', 'Oslo cSDH Recurrence Score', 'Trauma & Neuro-ICU', 'chronic subdural hematoma'],
  ['hunt-hess', 'Hunt & Hess SAH Grade', 'Cerebrovascular', 'aneurysmal subarachnoid hemorrhage'],
  ['wfns-sah', 'WFNS SAH Grade', 'Cerebrovascular', 'subarachnoid gcs motor deficit'],
  ['fisher-mfisher', 'Modified & Original Fisher Scale', 'Cerebrovascular', 'vasospasm dci sah ivh'],
  ['ich-score', 'ICH Score (Hemphill)', 'Cerebrovascular', 'intracerebral hemorrhage 30-day mortality'],
  ['func-score', 'FUNC Score (Rost)', 'Cerebrovascular', 'ich 90-day independence'],
  ['phases-aneurysm', 'PHASES Aneurysm Rupture Score', 'Cerebrovascular', 'greving 5-year unruptured'],
  ['sm-lawton-young', 'Spetzler-Martin & Lawton-Young AVM', 'Cerebrovascular', 'avm supplementary grading resection'],
  ['borden-cognard', 'Borden & Cognard dAVF Classification', 'Cerebrovascular', 'dural arteriovenous fistula cvd'],
  ['nihss', 'NIH Stroke Scale (NIHSS)', 'Neuro-IR & Stroke', 'acute ischemic stroke severity'],
  ['mrs', 'Modified Rankin Scale (mRS)', 'Neuro-IR & Stroke', 'functional disability outcome'],
  ['aspects', 'ASPECTS & pc-ASPECTS', 'Neuro-IR & Stroke', 'lvo ncct thrombectomy select2'],
  ['etici', 'eTICI Reperfusion Scale', 'Neuro-IR & Stroke', 'thrombectomy angio reperfusion'],
  ['abcd2', 'ABCD2 TIA Stroke Risk', 'Neuro-IR & Stroke', 'transient ischemic attack'],
  ['kps-ecog', 'KPS & ECOG Performance Status', 'Neuro-Oncology & SRS', 'karnofsky functional oncology'],
  ['rano-resect', 'RANO-Resect (Karschnia 2023)', 'Neuro-Oncology & SRS', 'supramaximal gbm extent resection'],
  ['ds-gpa', 'Molecular DS-GPA (Sperduto 2020)', 'Neuro-Oncology & SRS', 'brain metastases lung breast melanoma rcc gi'],
  ['rpa-glioma', 'RPA Class (Gaspar / Curran)', 'Neuro-Oncology & SRS', 'rtog brain met glioma'],
  ['simpson-grade', 'Simpson Meningioma Grade (I–V)', 'Neuro-Oncology & SRS', 'meningioma dural resection'],
  ['pollock-flickinger', 'Pollock-Flickinger Modified RBAS', 'Neuro-Oncology & SRS', 'avm radiosurgery gamma knife srs'],
  ['house-brackmann', 'House-Brackmann Facial Nerve (I–VI)', 'Skull-Base & CN', 'cn7 facial palsy vestibular schwannoma'],
  ['gardner-robertson', 'Gardner-Robertson Hearing (I–V)', 'Skull-Base & CN', 'pta sds hearing preservation'],
  ['koos-vs', 'Koos Vestibular Schwannoma Grade', 'Skull-Base & CN', 'acoustic neuroma cpa iac'],
  ['knosp-cavernous', 'Knosp Pituitary Cavernous Grade', 'Skull-Base & CN', 'ica tangent adenoma sellar'],
  ['keros-esposito', 'Keros Olfactory & Esposito CSF Leak', 'Skull-Base & CN', 'eea skull base cribiform'],
  ['asia-isncsci', 'ASIA / ISNCSCI Impairment Scale', 'Spine Surgery', 'spinal cord injury sensory motor'],
  ['mjoa-nurick', 'mJOA & Nurick Cervical Myelopathy', 'Spine Surgery', 'csm opll degenerative cervical'],
  ['tlics', 'TLICS Thoracolumbar Trauma Score', 'Spine Surgery', 'vaccaro plc burst fracture'],
  ['slic', 'SLIC Subaxial Cervical Trauma', 'Spine Surgery', 'cervical facet dislocation'],
  ['sins-bilsky', 'SINS Instability & Bilsky ESCC', 'Spine Surgery', 'spine metastases noms epidural'],
  ['srs-schwab', 'SRS-Schwab Sagittal Deformity', 'Spine Surgery', 'pi-ll sva pt osteotomy'],
  ['kulkarni-etvss', 'Kulkarni ETV Success Score (ETVSS)', 'Pediatric Neurosurgery', 'hydrocephalus endoscopy cpc'],
  ['evans-fohr', 'Evans Index & FOHR Ratio', 'Pediatric Neurosurgery', 'ventriculomegaly hydrocephalus nph'],
  ['rotterdam-pcms', 'Rotterdam pCMS Risk Model (0–145)', 'Pediatric Neurosurgery', 'cerebellar mutism posterior fossa medulloblastoma'],
  ['engel-ilae', 'Engel & ILAE Epilepsy Outcome', 'Functional & Epilepsy', 'seizure freedom surgery'],
  ['bni-facial', 'BNI Trigeminal Pain & Numbness', 'Functional & Epilepsy', 'trigeminal neuralgia mvd srs']
]);


function buildSearchIndex() {
  const text = (...parts) => parts.flat().filter(Boolean).join(' ').toLowerCase();
  const jump = (title, sub, target) => ({ title, sub, tag: 'Section', url: target, hay: text(title, sub) });
  return [
    ...NEURO_AI_APPS.map((a) => ({ title: a.name, sub: APP_VIEWS[a.id].plain, tag: 'Tool', url: a.liveUrl, hay: text(a.name, a.category, a.privacyRuntime, a.summary, APP_VIEWS[a.id].plain, a.capabilities) })),
    ...NEPAL_PORTALS.map((n) => ({ title: n.name, sub: NEPAL_VIEWS[n.id].plain, tag: 'Nepal', url: n.liveUrl, hay: text(n.name, n.domain, n.summary, n.tags, NEPAL_VIEWS[n.id].plain, 'nepal') })),
    ...RADIOGENOMICS_REPOS.map((r) => ({ title: r.name, sub: r.summary, tag: 'Code', url: r.repoUrl, hay: text(r.name, r.domain, r.summary, r.tags) })),
    ...CLINICAL_SCORE_SHORTCUTS.map(([id, title, domain, keywords]) => ({ title, sub: `${domain}, in OpenNeuroScores`, tag: 'Score', url: `https://prazg.github.io/open-neuroscores/?score=${encodeURIComponent(id)}`, hay: text(id, title, domain, keywords) })),
    jump('Tools', 'All 27 tools', '#neuro-suite'),
    jump('Research', 'Glioblastoma radiogenomics', '#radiogenomics'),
    jump('Publications', 'Papers, chapters, abstracts and preprints', '#publications'),
    jump('Nepal', 'Eight open portals', '#nepal-observatory'),
    jump('Cite or share', 'Reference, BibTeX or full directory', '#cite-export'),
    { title: 'Buy me a coffee', sub: 'Help keep the tools free', tag: 'Support', url: SUPPORT.coffee, hay: 'buy me a coffee support sponsor donate fund tip' }
  ];
}

function initSearch() {
  const modal = document.getElementById('cmd-palette-modal');
  const input = document.getElementById('cmd-palette-input');
  const results = document.getElementById('cmd-palette-results');
  const meta = document.getElementById('cmd-palette-meta');
  const trigger = document.getElementById('cmd-palette-trigger');
  if (!modal || !input || !results) return;
  if (/Mac|iPhone|iPad/.test(navigator.platform)) document.getElementById('cmd-key-hint').textContent = '⌘ K';

  const index = buildSearchIndex();
  let found = [];
  let at = 0;
  let returnTo = null;

  const mark = () => {
    [...results.children].forEach((el, i) => {
      el.setAttribute('aria-selected', String(i === at));
      if (i === at) el.scrollIntoView({ block: 'nearest' });
    });
    if (found.length) input.setAttribute('aria-activedescendant', `result-${at}`);
    else input.removeAttribute('aria-activedescendant');
  };
  const render = () => {
    const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const rank = (item) => {
      const title = item.title.toLowerCase();
      if (words.every((w) => title.startsWith(w))) return 0;
      return words.every((w) => title.includes(w)) ? 1 : 2;
    };
    found = words.length
      ? index.filter((item) => words.every((w) => item.hay.includes(w))).sort((a, b) => rank(a) - rank(b)).slice(0, 30)
      : [...index.slice(-6), ...index.slice(0, 10)];
    at = 0;
    if (meta) {
      meta.textContent = words.length
        ? found.length ? `${found.length} ${found.length === 1 ? 'result' : 'results'}` : 'Nothing found. Try a score name such as TLICS, or a field such as stroke.'
        : 'Search 35 portals, 42 clinical scores and the research code.';
    }
    results.innerHTML = found
      .map((item, i) => `<a id="result-${i}" class="result" role="option" aria-selected="false" tabindex="-1" href="${escapeHtml(item.url)}"${item.url.startsWith('#') ? '' : ' target="_blank" rel="noopener noreferrer"'}><span><strong>${escapeHtml(item.title)}</strong> <span>${escapeHtml(item.sub)}</span></span><em>${escapeHtml(item.tag)}</em></a>`)
      .join('');
    mark();
  };
  const open = () => {
    if (!modal.hidden) return;
    returnTo = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('is-locked');
    input.value = '';
    render();
    input.focus();
  };
  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('is-locked');
    returnTo?.focus?.({ preventScroll: true });
  };

  trigger?.addEventListener('click', open);
  document.getElementById('cmd-palette-close')?.addEventListener('click', close);
  input.addEventListener('input', render);
  modal.addEventListener('click', (event) => {
    if (event.target === modal || event.target.closest('.result')) close();
  });
  modal.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (found.length) at = (at + (event.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length;
      mark();
    } else if (event.key === 'Enter' && event.target === input) {
      event.preventDefault();
      results.children[at]?.click();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      (event.target === input ? document.getElementById('cmd-palette-close') : input)?.focus();
    }
  });
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (modal.hidden) open();
      else close();
    }
  });
}

/* Page
   ========================================================================== */
function initKeyboard() {
  document.addEventListener('keydown', (event) => {
    const active = document.activeElement;
    const typing = active && (/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) || active.isContentEditable);
    const box = document.getElementById('publications')?.getBoundingClientRect();
    if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const inPublications = box && box.top < window.innerHeight * 0.65 && box.bottom > 140;
      const field = document.getElementById(inPublications ? 'pub-search' : 'app-search');
      if (field) {
        event.preventDefault();
        field.focus();
        field.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
      }
    } else if (event.key === 'Escape' && (active?.id === 'app-search' || active?.id === 'pub-search')) {
      if (active.value) {
        event.preventDefault();
        active.value = '';
        active.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        active.blur();
      }
    }
  });
}

function initNav() {
  const links = [...document.querySelectorAll('.nav-links a')];
  const sections = links.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const link = links.find((a) => a.getAttribute('href') === `#${entry.target.id}`);
        if (entry.isIntersecting) link?.setAttribute('aria-current', 'true');
        else link?.removeAttribute('aria-current');
      }
    },
    { rootMargin: '-45% 0px -54% 0px' }
  );
  sections.forEach((s) => observer.observe(s));
}

function init() {
  applyTheme(document.documentElement.getAttribute('data-theme'), { save: false });
  document.getElementById('theme-toggle')?.addEventListener('click', (event) => {
    captionTouched = true;
    applyTheme(state.theme === 'dark' ? 'light' : 'dark', { from: event.currentTarget });
  });
  document.querySelectorAll('[data-light]').forEach((button) =>
    button.addEventListener('click', () => {
      captionTouched = true;
      if (stageView.selected) document.querySelector('.landmark[aria-pressed="true"]')?.click();
      applyTheme(button.dataset.light, { from: button });
    })
  );
  initNav();
  initTools();
  renderModelFigure();
  initPublications();
  initExport();
  initSearch();
  initKeyboard();
  initStage();
}

init();
