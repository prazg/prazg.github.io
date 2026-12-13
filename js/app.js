/**
 * Interactive Controller for the Central Open-Science & Clinical AI Observatory
 * Dr Prajwal Ghimire (@prazg) — https://prazg.github.io/
 *
 * Features:
 * - Seamless Dark / Light Theme Toggle (WCAG 2.1 AA high-contrast tokens)
 * - Stereotactic Neural-Mesh Canvas Observatory (honors prefers-reduced-motion)
 * - "Find the Right Tool" 6-Goal Clinical & Research Workflow Router
 * - Instant 27-App Suite Search ('/' to focus, 'Escape' to clear) + Category & Runtime Filters
 * - Radiogenomics & Glioblastoma Frameworks + Nepal Multi-Hazard Observatory Renderers
 * - 1-Click Markdown / BibTeX / Plain-Text Suite Exporter & Local File Downloader
 */

import {
  CATEGORY_FILTERS,
  DOMAIN_ICONS,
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

const THEME_STORAGE_KEY = 'prazg-portal-theme';
const PUB_PAGE_SIZE = 12;

const PUB_CATEGORY_LABELS = Object.freeze({
  journal: 'Journal Article',
  preprint: 'Preprint',
  'book-chapter': 'Book Chapter / Ref',
  'abstract-letter': 'Abstract / Letter'
});

const state = {
  theme: 'dark',
  searchQuery: '',
  selectedCategory: 'all',
  selectedRuntime: 'all',
  activeWorkflowGoalId: null,
  exportFormat: 'markdown',
  pubSearch: '',
  pubCategory: 'all',
  pubYear: 'all',
  pubSort: 'newest',
  pubLimit: PUB_PAGE_SIZE
};

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getDomainIcon(iconId) {
  return DOMAIN_ICONS[iconId] || DOMAIN_ICONS['mri-calipers'];
}

function prefersReducedMotion() {
  return Boolean(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/* ==========================================================================
   Theme Management (Default Dark #070d18 + High-Contrast Ivory-Slate Light)
   ========================================================================== */
function getInitialTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Ignore storage access restrictions in private sandboxes
  }
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

function applyTheme(theme, redrawCanvasCallback) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', state.theme);

  const toggleBtn = document.getElementById('theme-toggle');
  const toggleLabel = document.getElementById('theme-toggle-label');
  const toggleIcon = document.getElementById('theme-toggle-icon');

  if (toggleBtn) {
    const isLight = state.theme === 'light';
    toggleBtn.setAttribute('aria-pressed', String(isLight));
    toggleBtn.setAttribute(
      'aria-label',
      isLight ? 'Switch to dark obsidian theme' : 'Switch to light ivory-slate theme'
    );
    if (toggleLabel) {
      toggleLabel.textContent = isLight ? 'Dark Theme' : 'Light Theme';
    }
    if (toggleIcon) {
      toggleIcon.innerHTML = isLight
        ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>`
        : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><line x1="12" y1="2" x2="12" y2="4.5"/><line x1="12" y1="19.5" x2="12" y2="22"/><line x1="4.9" y1="4.9" x2="6.7" y2="6.7"/><line x1="17.3" y1="17.3" x2="19.1" y2="19.1"/><line x1="2" y1="12" x2="4.5" y2="12"/><line x1="19.5" y1="12" x2="22" y2="12"/><line x1="4.9" y1="19.1" x2="6.7" y2="17.3"/><line x1="17.3" y1="6.7" x2="19.1" y2="4.9"/></svg>`;
    }
  }

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, state.theme);
  } catch {
    // Ignore storage write errors
  }

  if (typeof redrawCanvasCallback === 'function') {
    redrawCanvasCallback();
  }
}

/* ==========================================================================
   Workflow Goal Selector ("Find the Right Tool")
   ========================================================================== */
function renderWorkflowGoals() {
  const container = document.getElementById('workflow-grid');
  if (!container) return;

  const appById = new Map(NEURO_AI_APPS.map((app) => [app.id, app]));

  container.innerHTML = WORKFLOW_GOALS.map((goal) => {
    const isActive = state.activeWorkflowGoalId === goal.id;
    const recNames = goal.recommendedIds
      .map((id) => appById.get(id)?.name)
      .filter(Boolean)
      .join(' · ');

    return `
      <button
        type="button"
        class="workflow-card"
        data-workflow-id="${escapeHtml(goal.id)}"
        data-accent="${escapeHtml(goal.accent)}"
        aria-pressed="${String(isActive)}"
      >
        <div>
          <div class="workflow-card-top">
            <span class="workflow-icon-box">${getDomainIcon(goal.iconId)}</span>
            <span class="workflow-step">WORKFLOW ${escapeHtml(goal.step)}</span>
          </div>
          <h3 class="workflow-goal-title">${escapeHtml(goal.title)}</h3>
          <div class="workflow-domain-label">${escapeHtml(goal.domainLabel)}</div>
        </div>
        <div class="workflow-rec-footer">
          <span>${escapeHtml(recNames)}</span>
          <span aria-hidden="true">${isActive ? 'Active ✓' : 'Select →'}</span>
        </div>
      </button>
    `;
  }).join('');
}

function updateWorkflowBanner() {
  const banner = document.getElementById('workflow-recommendation-banner');
  const goalNameEl = document.getElementById('workflow-banner-goal-name');
  const tipEl = document.getElementById('workflow-banner-tip');
  const linksEl = document.getElementById('workflow-banner-links');

  if (!banner || !goalNameEl || !tipEl || !linksEl) return;

  const activeGoal = WORKFLOW_GOALS.find((g) => g.id === state.activeWorkflowGoalId);
  if (!activeGoal) {
    banner.hidden = true;
    return;
  }

  const appById = new Map(NEURO_AI_APPS.map((app) => [app.id, app]));
  goalNameEl.textContent = activeGoal.title;
  tipEl.textContent = activeGoal.workflowTip;

  linksEl.innerHTML = activeGoal.recommendedIds
    .map((id) => {
      const app = appById.get(id);
      if (!app) return '';
      return `
        <a
          href="${escapeHtml(app.liveUrl)}"
          class="btn-launch"
          target="_blank"
          rel="noopener noreferrer"
        >
          Launch ${escapeHtml(app.name)} <span aria-hidden="true">→</span>
        </a>
      `;
    })
    .join('');

  banner.hidden = false;
}

/* ==========================================================================
   27-App Suite Explorer: Filtering, Search & Rendering
   ========================================================================== */
function getCategoryCount(categoryId) {
  if (categoryId === 'all') return NEURO_AI_APPS.length;
  return NEURO_AI_APPS.filter((app) => app.categoryId === categoryId).length;
}

function getRuntimeCount(runtimeId) {
  if (runtimeId === 'all') return NEURO_AI_APPS.length;
  return NEURO_AI_APPS.filter((app) => app.runtimeGroup === runtimeId).length;
}

function renderFilterPills() {
  const categoryGroup = document.getElementById('category-filter-group');
  const runtimeGroup = document.getElementById('runtime-filter-group');

  if (categoryGroup) {
    categoryGroup.innerHTML = CATEGORY_FILTERS.map((cat) => {
      const isSelected = state.selectedCategory === cat.id;
      const count = getCategoryCount(cat.id);
      const countBadge =
        cat.id === 'all' ? '' : `<span class="filter-count">(${count})</span>`;
      return `
        <button
          type="button"
          class="filter-pill"
          data-category-filter="${escapeHtml(cat.id)}"
          aria-pressed="${String(isSelected)}"
        >
          <span>${escapeHtml(cat.label)}</span>
          ${countBadge}
        </button>
      `;
    }).join('');
  }

  if (runtimeGroup) {
    runtimeGroup.innerHTML = RUNTIME_FILTERS.map((rt) => {
      const isSelected = state.selectedRuntime === rt.id;
      const count = getRuntimeCount(rt.id);
      return `
        <button
          type="button"
          class="filter-pill"
          data-runtime-filter="${escapeHtml(rt.id)}"
          aria-pressed="${String(isSelected)}"
        >
          <span>${escapeHtml(rt.label)}</span>
          <span class="filter-count">(${count})</span>
        </button>
      `;
    }).join('');
  }
}

function filterNeuroApps() {
  const query = state.searchQuery.trim().toLowerCase();
  const activeGoal = WORKFLOW_GOALS.find((g) => g.id === state.activeWorkflowGoalId);
  const recommendedSet = activeGoal ? new Set(activeGoal.recommendedIds) : null;

  return NEURO_AI_APPS.filter((app) => {
    if (recommendedSet && !recommendedSet.has(app.id)) {
      return false;
    }
    if (state.selectedCategory !== 'all' && app.categoryId !== state.selectedCategory) {
      return false;
    }
    if (state.selectedRuntime !== 'all' && app.runtimeGroup !== state.selectedRuntime) {
      return false;
    }
    if (query) {
      const searchable = [
        app.name,
        app.category,
        app.privacyRuntime,
        app.summary,
        ...app.capabilities
      ]
        .join(' ')
        .toLowerCase();
      if (!searchable.includes(query)) {
        return false;
      }
    }
    return true;
  });
}

function hasAnyActiveFilter() {
  return (
    state.searchQuery.trim() !== '' ||
    state.selectedCategory !== 'all' ||
    state.selectedRuntime !== 'all' ||
    state.activeWorkflowGoalId !== null
  );
}

function renderAppsGrid() {
  const grid = document.getElementById('apps-grid');
  const emptyState = document.getElementById('apps-empty-state');
  const countEl = document.getElementById('suite-results-count');
  const clearSearchBtn = document.getElementById('clear-search-btn');
  const resetAllBtn = document.getElementById('reset-all-filters-btn');

  if (!grid) return;

  const filtered = filterNeuroApps();
  const activeGoal = WORKFLOW_GOALS.find((g) => g.id === state.activeWorkflowGoalId);
  const recommendedSet = activeGoal ? new Set(activeGoal.recommendedIds) : new Set();

  if (clearSearchBtn) {
    clearSearchBtn.hidden = state.searchQuery.trim().length === 0;
  }

  if (resetAllBtn) {
    resetAllBtn.hidden = !hasAnyActiveFilter();
  }

  if (countEl) {
    countEl.textContent =
      filtered.length === NEURO_AI_APPS.length
        ? `Showing all ${NEURO_AI_APPS.length} verified applications`
        : `Showing ${filtered.length} of ${NEURO_AI_APPS.length} applications`;
  }

  if (filtered.length === 0) {
    grid.innerHTML = '';
    if (emptyState) emptyState.hidden = false;
    return;
  }

  if (emptyState) emptyState.hidden = true;

  grid.innerHTML = filtered
    .map((app) => {
      const isRecommended = recommendedSet.has(app.id);
      const orderStr = String(app.order).padStart(2, '0');
      const recommendedBadge = isRecommended
        ? `<span class="recommended-pill">★ Recommended for Selected Goal</span>`
        : '';

      return `
        <article
          class="app-card ${isRecommended ? 'app-card--recommended' : ''}"
          id="app-${escapeHtml(app.id)}"
          data-accent="${escapeHtml(app.accent)}"
        >
          <div>
            <div class="app-card-header">
              <div class="app-identity">
                <span class="app-icon-frame">${getDomainIcon(app.iconId)}</span>
                <div>
                  <span class="app-order-kicker">APP ${escapeHtml(orderStr)} / CLINICAL &amp; AI SUITE</span>
                  <h3 class="app-title">${escapeHtml(app.name)}</h3>
                </div>
              </div>
            </div>

            <div class="app-badges">
              ${recommendedBadge}
              <span class="domain-badge" data-accent="${escapeHtml(app.accent)}">${escapeHtml(app.category)}</span>
              <span class="runtime-badge">${escapeHtml(app.privacyRuntime)}</span>
            </div>

            <p class="app-summary">${escapeHtml(app.summary)}</p>

            <ul class="capability-tags" aria-label="${escapeHtml(app.name)} key capabilities">
              ${app.capabilities
                .map((cap) => `<li class="capability-tag">${escapeHtml(cap)}</li>`)
                .join('')}
            </ul>
          </div>

          <div class="card-actions">
            <a
              href="${escapeHtml(app.liveUrl)}"
              class="btn-launch"
              target="_blank"
              rel="noopener noreferrer"
            >
              Launch Live App <span aria-hidden="true">→</span>
            </a>
            <a
              href="${escapeHtml(app.repoUrl)}"
              class="btn-repo"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub Repo
            </a>
          </div>
        </article>
      `;
    })
    .join('');
}

function resetAllFilters() {
  state.searchQuery = '';
  state.selectedCategory = 'all';
  state.selectedRuntime = 'all';
  state.activeWorkflowGoalId = null;

  const searchInput = document.getElementById('app-search');
  if (searchInput) {
    searchInput.value = '';
  }

  renderWorkflowGoals();
  updateWorkflowBanner();
  renderFilterPills();
  renderAppsGrid();
}

/* ==========================================================================
   Radiogenomics & Nepal Open-Science Renderers
   ========================================================================== */
function renderRadiogenomicsGrid() {
  const grid = document.getElementById('radiogenomics-grid');
  if (!grid) return;

  grid.innerHTML = RADIOGENOMICS_REPOS.map((repo) => {
    return `
      <article class="research-card" data-accent="${escapeHtml(repo.accent)}">
        <div>
          <div class="research-card-top">
            <span class="app-icon-frame">${getDomainIcon(repo.iconId)}</span>
            <div>
              <span class="domain-badge" data-accent="${escapeHtml(repo.accent)}">${escapeHtml(repo.domain)}</span>
            </div>
          </div>
          <h3 class="research-title" style="margin-bottom: 0.55rem;">${escapeHtml(repo.name)}</h3>
          <p class="app-summary">${escapeHtml(repo.summary)}</p>
          <ul class="capability-tags" aria-label="${escapeHtml(repo.name)} research keywords">
            ${repo.tags.map((t) => `<li class="capability-tag">${escapeHtml(t)}</li>`).join('')}
          </ul>
        </div>
        <div class="card-actions">
          <a
            href="${escapeHtml(repo.repoUrl)}"
            class="btn-repo"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub Repository <span aria-hidden="true">→</span>
          </a>
        </div>
      </article>
    `;
  }).join('');
}

function renderNepalGrid() {
  const grid = document.getElementById('nepal-grid');
  if (!grid) return;

  grid.innerHTML = NEPAL_PORTALS.map((portal) => {
    return `
      <article class="research-card" data-accent="${escapeHtml(portal.accent)}">
        <div>
          <div class="research-card-top">
            <span class="app-icon-frame">${getDomainIcon(portal.iconId)}</span>
            <div>
              <span class="domain-badge" data-accent="${escapeHtml(portal.accent)}">${escapeHtml(portal.domain)}</span>
            </div>
          </div>
          <h3 class="research-title" style="margin-bottom: 0.55rem;">${escapeHtml(portal.name)}</h3>
          <p class="app-summary">${escapeHtml(portal.summary)}</p>
          <ul class="capability-tags" aria-label="${escapeHtml(portal.name)} highlights">
            ${portal.tags.map((t) => `<li class="capability-tag">${escapeHtml(t)}</li>`).join('')}
          </ul>
        </div>
        <div class="card-actions">
          <a
            href="${escapeHtml(portal.liveUrl)}"
            class="btn-launch"
            target="_blank"
            rel="noopener noreferrer"
          >
            Launch Live Portal <span aria-hidden="true">→</span>
          </a>
          <a
            href="${escapeHtml(portal.repoUrl)}"
            class="btn-repo"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub Repo
          </a>
        </div>
      </article>
    `;
  }).join('');
}

/* ==========================================================================
   Section 04: Auto-Refreshed Research Publications & Preprints Explorer
   ========================================================================== */
function formatAuthorsHtml(authorsText) {
  const escaped = escapeHtml(authorsText || 'Prajwal Ghimire');
  return escaped.replace(
    /\b(Prajwal\s+Ghimire|P\.?\s*Ghimire|Ghimire,?\s*P\.?(?:\s*G\.)?|Ghimire\s+Prajwal)\b/gi,
    '<strong>$1</strong>'
  );
}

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

function renderPublicationsHeader() {
  const syncEl = document.getElementById('pub-sync-status');
  const metricsEl = document.getElementById('pub-metrics-grid');
  const meta = PUBLICATIONS_DATA?.metadata || {};
  const metrics = PUBLICATIONS_DATA?.metrics || {};

  if (syncEl) {
    const updated = meta.lastUpdatedDisplay || 'Recently';
    syncEl.textContent = `Synced ${updated} · Monthly Auto-Refresh · OpenAlex · arXiv · Europe PMC · ORCID`;
  }

  if (metricsEl) {
    const cards = [
      {
        accent: 'cyan',
        value: String(metrics.totalWorks || 0),
        label: 'Total Indexed Works',
        detail: `${metrics.journalArticles || 0} Journal Articles · ${metrics.yearSpan || '2012–2026'}`
      },
      {
        accent: 'amber',
        value: String(metrics.totalCitations || 0),
        label: 'Indexed Citations',
        detail: 'OpenAlex & Europe PMC (Monthly Sync)'
      },
      {
        accent: 'emerald',
        value: `${metrics.hIndex || 0} / ${metrics.i10Index || 0}`,
        label: 'h-index / i10-index',
        detail: 'Cross-Referenced Scholarly Impact'
      },
      {
        accent: 'rose',
        value: `${metrics.arxivWorks || 0} arXiv · ${metrics.openAccessCount || 0} OA`,
        label: 'arXiv & Open Access',
        detail: 'Direct PDF, DOI, Scholar & RG Links'
      }
    ];

    metricsEl.innerHTML = cards
      .map(
        (c) => `
          <div class="pub-metric-card" data-accent="${escapeHtml(c.accent)}">
            <div class="pub-metric-value">${escapeHtml(c.value)}</div>
            <div class="pub-metric-label">${escapeHtml(c.label)}</div>
            <div class="pub-metric-detail">${escapeHtml(c.detail)}</div>
          </div>
        `
      )
      .join('');
  }
}

function populatePublicationYears() {
  const select = document.getElementById('pub-year-select');
  if (!select) return;
  const years = PUBLICATIONS_DATA?.years || [];
  select.innerHTML =
    '<option value="all">All Years</option>' +
    years.map((y) => `<option value="${escapeHtml(String(y))}">${escapeHtml(String(y))}</option>`).join('');
}

function renderPublicationCategoryPills() {
  const group = document.getElementById('pub-category-group');
  if (!group) return;
  const counts = PUBLICATIONS_DATA?.counts || {};
  const filters = [
    { id: 'all', label: 'All Works', count: counts.all || 0 },
    { id: 'journal', label: 'Journal Articles', count: counts.journal || 0 },
    { id: 'arxiv', label: 'arXiv', count: counts.arxiv || 0 },
    { id: 'preprint', label: 'Preprints', count: counts.preprint || 0 },
    { id: 'abstract-letter', label: 'Abstracts & Letters', count: counts['abstract-letter'] || 0 },
    { id: 'book-chapter', label: 'Book Chapters & Ref', count: counts['book-chapter'] || 0 }
  ];

  group.innerHTML = filters
    .map((f) => {
      const active = state.pubCategory === f.id;
      return `
        <button
          type="button"
          class="filter-pill"
          data-pub-category="${escapeHtml(f.id)}"
          aria-pressed="${String(active)}"
        >
          <span>${escapeHtml(f.label)}</span>
          <span class="filter-count">(${escapeHtml(String(f.count))})</span>
        </button>
      `;
    })
    .join('');
}

function getFilteredPublications() {
  const all = PUBLICATIONS_DATA?.publications || [];
  const q = state.pubSearch.trim().toLowerCase();

  const filtered = all.filter((pub) => {
    if (state.pubCategory === 'arxiv') {
      if (!pub.arxivId) return false;
    } else if (state.pubCategory !== 'all' && pub.category !== state.pubCategory) {
      return false;
    }

    if (state.pubYear !== 'all' && String(pub.year) !== state.pubYear) {
      return false;
    }

    if (q) {
      const hay = [
        pub.title,
        pub.venue,
        pub.authors,
        String(pub.year || ''),
        pub.doi,
        pub.pmid,
        pub.arxivId,
        ...(pub.sources || [])
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  if (state.pubSort === 'cited') {
    sorted.sort((a, b) => (b.citations || 0) - (a.citations || 0) || (b.year || 0) - (a.year || 0));
  } else if (state.pubSort === 'oldest') {
    sorted.sort((a, b) => (a.year || 9999) - (b.year || 9999) || (b.citations || 0) - (a.citations || 0));
  } else {
    sorted.sort(
      (a, b) =>
        (b.year || 0) - (a.year || 0) ||
        String(b.date || '').localeCompare(String(a.date || '')) ||
        (b.citations || 0) - (a.citations || 0)
    );
  }
  return sorted;
}

function hasActivePubFilters() {
  return (
    state.pubSearch.trim() !== '' ||
    state.pubCategory !== 'all' ||
    state.pubYear !== 'all' ||
    state.pubSort !== 'newest'
  );
}

function renderPublicationsList() {
  const listEl = document.getElementById('publications-list');
  const emptyEl = document.getElementById('pub-empty-state');
  const countEl = document.getElementById('pub-results-count');
  const clearBtn = document.getElementById('pub-clear-search-btn');
  const resetBtn = document.getElementById('pub-reset-btn');
  const paginationEl = document.getElementById('pub-pagination');
  const loadMoreBtn = document.getElementById('pub-load-more-btn');
  const showAllBtn = document.getElementById('pub-show-all-btn');

  if (!listEl) return;

  const filtered = getFilteredPublications();
  const totalAll = (PUBLICATIONS_DATA?.publications || []).length;
  const visible = filtered.slice(0, state.pubLimit);

  if (clearBtn) clearBtn.hidden = state.pubSearch.trim().length === 0;
  if (resetBtn) resetBtn.hidden = !hasActivePubFilters();

  if (countEl) {
    countEl.textContent =
      filtered.length === totalAll
        ? `Showing ${visible.length} of ${totalAll} publications`
        : `Showing ${visible.length} of ${filtered.length} matching (${totalAll} total)`;
  }

  if (filtered.length === 0) {
    listEl.innerHTML = '';
    if (emptyEl) emptyEl.hidden = false;
    if (paginationEl) paginationEl.hidden = true;
    return;
  }

  if (emptyEl) emptyEl.hidden = true;

  listEl.innerHTML = visible
    .map((pub) => {
      const catLabel = PUB_CATEGORY_LABELS[pub.category] || 'Publication';
      const links = pub.links || {};
      const linkItems = [];

      if (links.doi) {
        linkItems.push(
          `<a class="pub-link-pill pub-link-pill--primary" href="${escapeHtml(links.doi)}" target="_blank" rel="noopener noreferrer">DOI <span aria-hidden="true">↗</span></a>`
        );
      }
      if (links.pubmed) {
        linkItems.push(
          `<a class="pub-link-pill" href="${escapeHtml(links.pubmed)}" target="_blank" rel="noopener noreferrer">PubMed <span aria-hidden="true">↗</span></a>`
        );
      }
      if (links.arxiv) {
        linkItems.push(
          `<a class="pub-link-pill pub-link-pill--primary" href="${escapeHtml(links.arxiv)}" target="_blank" rel="noopener noreferrer">arXiv <span aria-hidden="true">↗</span></a>`
        );
      }
      if (links.pdf) {
        linkItems.push(
          `<a class="pub-link-pill" href="${escapeHtml(links.pdf)}" target="_blank" rel="noopener noreferrer">PDF <span aria-hidden="true">↗</span></a>`
        );
      }
      if (links.googleScholar) {
        linkItems.push(
          `<a class="pub-link-pill" href="${escapeHtml(links.googleScholar)}" target="_blank" rel="noopener noreferrer">Google Scholar <span aria-hidden="true">↗</span></a>`
        );
      }
      if (links.researchGate) {
        const rgCls = pub.isResearchGateDoi ? 'pub-link-pill pub-link-pill--primary' : 'pub-link-pill';
        linkItems.push(
          `<a class="${rgCls}" href="${escapeHtml(links.researchGate)}" target="_blank" rel="noopener noreferrer">ResearchGate <span aria-hidden="true">↗</span></a>`
        );
      }
      linkItems.push(
        `<button type="button" class="pub-bibtex-btn" data-pub-bibtex="${escapeHtml(pub.id)}">Copy BibTeX</button>`
      );

      return `
        <article class="pub-card" data-category="${escapeHtml(pub.category)}">
          <div class="pub-meta-row">
            <span class="pub-year-badge">${escapeHtml(String(pub.year || '—'))}</span>
            <span class="runtime-badge">${escapeHtml(catLabel)}</span>
            <span class="pub-venue">${escapeHtml(pub.venue || '')}</span>
            ${pub.citations > 0 ? `<span class="pub-cite-badge">Cited by ${escapeHtml(String(pub.citations))}</span>` : ''}
            ${pub.isOpenAccess ? `<span class="pub-oa-badge">Open Access</span>` : ''}
            ${pub.arxivId && !String(pub.venue || '').toLowerCase().includes(pub.arxivId.toLowerCase()) ? `<span class="pub-arxiv-badge">arXiv:${escapeHtml(pub.arxivId)}</span>` : ''}
          </div>
          <h3 class="pub-title">
            <a href="${escapeHtml(links.primary || '#publications')}" target="_blank" rel="noopener noreferrer">${escapeHtml(pub.title)}</a>
          </h3>
          <p class="pub-authors">${formatAuthorsHtml(pub.authors)}</p>
          <div class="pub-links-row">${linkItems.join('')}</div>
        </article>
      `;
    })
    .join('');

  if (paginationEl) {
    const remaining = filtered.length - visible.length;
    if (remaining > 0) {
      paginationEl.hidden = false;
      if (loadMoreBtn) {
        loadMoreBtn.textContent = `Load More (${Math.min(20, remaining)} more)`;
      }
      if (showAllBtn) {
        showAllBtn.textContent = `Show All ${filtered.length}`;
      }
    } else {
      paginationEl.hidden = true;
    }
  }
}

function resetPublicationFilters() {
  state.pubSearch = '';
  state.pubCategory = 'all';
  state.pubYear = 'all';
  state.pubSort = 'newest';
  state.pubLimit = PUB_PAGE_SIZE;

  const searchInput = document.getElementById('pub-search');
  const yearSelect = document.getElementById('pub-year-select');
  const sortSelect = document.getElementById('pub-sort-select');
  if (searchInput) searchInput.value = '';
  if (yearSelect) yearSelect.value = 'all';
  if (sortSelect) sortSelect.value = 'newest';

  renderPublicationCategoryPills();
  renderPublicationsList();
}

/* ==========================================================================
   1-Click Suite Citation & Markdown Directory Exporter
   ========================================================================== */
function getExportPayload(format) {
  if (format === 'bibtex') {
    return {
      text: buildBibtexCitation(),
      filename: 'prazg-clinical-ai-observatory.bib',
      mime: 'application/x-bibtex;charset=utf-8'
    };
  }
  if (format === 'plain') {
    return {
      text: buildPlainTextCitation(),
      filename: 'prazg-clinical-ai-observatory-citation.txt',
      mime: 'text/plain;charset=utf-8'
    };
  }
  return {
    text: buildMarkdownDirectory(),
    filename: 'prazg-open-science-ai-directory.md',
    mime: 'text/markdown;charset=utf-8'
  };
}

function renderExporterPreview() {
  const previewEl = document.getElementById('export-code-preview');
  const tabpanelEl = document.getElementById('export-tabpanel');
  const copyBtnLabel = document.getElementById('copy-export-label');
  const payload = getExportPayload(state.exportFormat);

  if (previewEl) {
    previewEl.textContent = payload.text;
  }

  if (copyBtnLabel) {
    if (state.exportFormat === 'bibtex') {
      copyBtnLabel.textContent = 'Copy BibTeX';
    } else if (state.exportFormat === 'plain') {
      copyBtnLabel.textContent = 'Copy Reference';
    } else {
      copyBtnLabel.textContent = 'Copy Markdown Directory';
    }
  }

  const tabs = document.querySelectorAll('[data-export-format]');
  tabs.forEach((tab) => {
    const isSelected = tab.getAttribute('data-export-format') === state.exportFormat;
    tab.setAttribute('aria-selected', String(isSelected));
    tab.setAttribute('tabindex', isSelected ? '0' : '-1');
    if (isSelected && tabpanelEl && tab.id) {
      tabpanelEl.setAttribute('aria-labelledby', tab.id);
    }
  });
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to textarea selection
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/* ==========================================================================
   Stereotactic Neural-Mesh Header Canvas (Honoring prefers-reduced-motion)
   ========================================================================== */
function initStereotacticCanvas() {
  const canvas = document.getElementById('stereotactic-canvas');
  const telemetryEl = document.getElementById('mni-telemetry');
  const statusEl = document.getElementById('motion-status-label');
  if (!canvas) return () => {};

  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const nodePaletteDark = ['#38bdf8', '#10b981', '#f472b6', '#f59e0b'];
  const nodePaletteLight = ['#0369a1', '#047857', '#be185d', '#a1440b'];

  // Deterministic stereotactic seed nodes in normalized [-1, 1] space
  const nodes = Array.from({ length: 24 }, (_, idx) => {
    const goldenAngle = idx * 2.39996323;
    const radius = 0.22 + 0.66 * Math.sqrt((idx + 0.5) / 24);
    return {
      baseX: Math.cos(goldenAngle) * radius,
      baseY: Math.sin(goldenAngle) * radius * 0.78,
      phase: idx * 0.57,
      speed: 0.35 + (idx % 5) * 0.11,
      colorIndex: idx % 4,
      size: idx % 6 === 0 ? 3.4 : 2.3
    };
  });

  let width = 520;
  let height = 256;
  let pointerX = 0;
  let pointerY = 0;
  let hasPointer = false;
  let animFrameId = null;
  let isVisible = true;
  const motionMedia = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(280, Math.floor(rect.width || 520));
    height = Math.max(220, Math.floor(rect.height || 256));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawFrame(timestampMs) {
    const isLight = state.theme === 'light';
    const palette = isLight ? nodePaletteLight : nodePaletteDark;
    const ringStroke = isLight ? 'rgba(3, 105, 161, 0.20)' : 'rgba(56, 189, 248, 0.20)';
    const axisStroke = isLight ? 'rgba(71, 85, 105, 0.22)' : 'rgba(148, 163, 184, 0.16)';
    const arcStroke = isLight ? 'rgba(4, 120, 87, 0.55)' : 'rgba(16, 185, 129, 0.58)';

    ctx.clearRect(0, 0, width, height);

    const cx = width * 0.5;
    const cy = height * 0.52;
    const scale = Math.min(width, height) * 0.43;
    const t = prefersReducedMotion() ? 0 : timestampMs * 0.001;

    // 1. Stereotactic MNI-152 concentric coordinate rings & crosshairs
    ctx.save();
    ctx.strokeStyle = axisStroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - scale * 1.25, cy);
    ctx.lineTo(cx + scale * 1.25, cy);
    ctx.moveTo(cx, cy - scale * 0.98);
    ctx.lineTo(cx, cy + scale * 0.98);
    ctx.stroke();

    ctx.strokeStyle = ringStroke;
    [0.45, 0.78, 1.05].forEach((factor, i) => {
      ctx.beginPath();
      if (i === 1) {
        ctx.setLineDash([4, 4]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.ellipse(cx, cy, scale * factor * 1.12, scale * factor * 0.86, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // 2. Stereotactic corridor trajectory arc (entry -> deep target)
    const targetX = cx + (hasPointer ? pointerX * 22 : 14);
    const targetY = cy + (hasPointer ? pointerY * 16 : -8);
    const entryX = cx + scale * 0.84;
    const entryY = cy - scale * 0.72;

    ctx.strokeStyle = arcStroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(entryX, entryY);
    ctx.lineTo(targetX, targetY);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(targetX, targetY, 6.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 3. Compute node screen positions
    const projected = nodes.map((n) => {
      const driftX = Math.sin(t * n.speed + n.phase) * 0.045;
      const driftY = Math.cos(t * n.speed * 0.9 + n.phase) * 0.045;
      const parallaxX = hasPointer ? pointerX * 0.06 : 0;
      const parallaxY = hasPointer ? pointerY * 0.06 : 0;
      return {
        x: cx + (n.baseX + driftX + parallaxX) * scale * 1.15,
        y: cy + (n.baseY + driftY + parallaxY) * scale * 0.92,
        color: palette[n.colorIndex],
        size: n.size
      };
    });

    // 4. Connect nearby neural-mesh filaments
    const maxDist = scale * 0.72;
    ctx.lineWidth = 1;
    for (let i = 0; i < projected.length; i += 1) {
      for (let j = i + 1; j < projected.length; j += 1) {
        const dx = projected[i].x - projected[j].x;
        const dy = projected[i].y - projected[j].y;
        const dist = Math.hypot(dx, dy);
        if (dist < maxDist) {
          const alpha = (1 - dist / maxDist) * (isLight ? 0.28 : 0.34);
          ctx.strokeStyle = isLight
            ? `rgba(3, 105, 161, ${alpha.toFixed(3)})`
            : `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(projected[i].x, projected[i].y);
          ctx.lineTo(projected[j].x, projected[j].y);
          ctx.stroke();
        }
      }
    }

    // 5. Render stereotactic nodes
    for (const pt of projected) {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function stopLoop() {
    if (animFrameId !== null) {
      window.cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
  }

  function tick(now) {
    if (prefersReducedMotion() || !isVisible || document.hidden) {
      animFrameId = null;
      drawFrame(0);
      return;
    }
    drawFrame(now);
    animFrameId = window.requestAnimationFrame(tick);
  }

  function syncLoopState() {
    const reduced = prefersReducedMotion();
    if (statusEl) {
      statusEl.textContent = reduced ? 'Static Stereotactic Frame' : 'MNI-152 Neural Mesh';
    }
    stopLoop();
    if (reduced || !isVisible || document.hidden) {
      drawFrame(0);
    } else {
      animFrameId = window.requestAnimationFrame(tick);
    }
  }

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    hasPointer = true;

    if (telemetryEl) {
      const mniX = (pointerX * 42).toFixed(1);
      const mniY = (-pointerY * 54 - 12).toFixed(1);
      const mniZ = (28 - pointerY * 24).toFixed(1);
      const fmt = (v) => (Number(v) >= 0 ? `+${v}` : `${v}`);
      telemetryEl.textContent = `MNI152 · X:${fmt(mniX)} Y:${fmt(mniY)} Z:${fmt(mniZ)} mm`;
    }

    if (prefersReducedMotion()) {
      drawFrame(0);
    }
  });

  canvas.addEventListener('pointerleave', () => {
    hasPointer = false;
    if (telemetryEl) {
      telemetryEl.textContent = 'MNI152 · X:+14.2 Y:-22.8 Z:+38.5 mm';
    }
    if (prefersReducedMotion()) {
      drawFrame(0);
    }
  });

  window.addEventListener('resize', () => {
    resize();
    drawFrame(performance.now());
  });

  document.addEventListener('visibilitychange', syncLoopState);

  if (motionMedia && typeof motionMedia.addEventListener === 'function') {
    motionMedia.addEventListener('change', syncLoopState);
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          isVisible = entry.isIntersecting;
        }
        syncLoopState();
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);
  }

  resize();
  syncLoopState();

  return () => {
    drawFrame(performance.now());
  };
}

/* ==========================================================================
   Event Wiring & Initialization
   ========================================================================== */
function initPortal() {
  renderWorkflowGoals();
  updateWorkflowBanner();
  renderFilterPills();
  renderAppsGrid();
  renderRadiogenomicsGrid();
  renderPublicationsHeader();
  populatePublicationYears();
  renderPublicationCategoryPills();
  renderPublicationsList();
  renderNepalGrid();
  renderExporterPreview();

  const redrawCanvas = initStereotacticCanvas();
  applyTheme(getInitialTheme(), redrawCanvas);

  // Theme Toggle
  const themeToggleBtn = document.getElementById('theme-toggle');
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const nextTheme = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme(nextTheme, redrawCanvas);
    });
  }

  // Workflow Goal Click Delegation
  const workflowGrid = document.getElementById('workflow-grid');
  if (workflowGrid) {
    workflowGrid.addEventListener('click', (event) => {
      const card = event.target.closest('[data-workflow-id]');
      if (!card) return;
      const goalId = card.getAttribute('data-workflow-id');

      if (state.activeWorkflowGoalId === goalId) {
        state.activeWorkflowGoalId = null;
      } else {
        state.activeWorkflowGoalId = goalId;
        state.selectedCategory = 'all';
        state.selectedRuntime = 'all';
      }

      renderWorkflowGoals();
      updateWorkflowBanner();
      renderFilterPills();
      renderAppsGrid();

      if (state.activeWorkflowGoalId) {
        const suiteSection = document.getElementById('neuro-suite');
        if (suiteSection) {
          suiteSection.scrollIntoView({
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            block: 'start'
          });
        }
      }
    });
  }

  // Clear Workflow Recommendation Button
  const clearWorkflowBtn = document.getElementById('clear-workflow-btn');
  if (clearWorkflowBtn) {
    clearWorkflowBtn.addEventListener('click', () => {
      state.activeWorkflowGoalId = null;
      renderWorkflowGoals();
      updateWorkflowBanner();
      renderAppsGrid();
    });
  }

  // Search Input
  const searchInput = document.getElementById('app-search');
  if (searchInput) {
    searchInput.addEventListener('input', (event) => {
      state.searchQuery = event.target.value || '';
      renderAppsGrid();
    });
  }

  // Clear Search Button
  const clearSearchBtn = document.getElementById('clear-search-btn');
  if (clearSearchBtn && searchInput) {
    clearSearchBtn.addEventListener('click', () => {
      state.searchQuery = '';
      searchInput.value = '';
      renderAppsGrid();
      searchInput.focus();
    });
  }

  // Global Keyboard Shortcuts ('/' to focus search, 'Escape' to clear/close)
  const suiteDropdown = document.getElementById('suite-apps-dropdown');
  if (suiteDropdown) {
    document.addEventListener('click', (event) => {
      if (suiteDropdown.open && !suiteDropdown.contains(event.target)) {
        suiteDropdown.open = false;
      }
    });
  }

  document.addEventListener('keydown', (event) => {
    const activeTag = document.activeElement?.tagName;
    const isEditable =
      activeTag === 'INPUT' ||
      activeTag === 'TEXTAREA' ||
      activeTag === 'SELECT' ||
      document.activeElement?.isContentEditable;
    const pubSearchEl = document.getElementById('pub-search');
    const pubSectionEl = document.getElementById('publications');

    if (
      event.key === '/' &&
      !isEditable &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      const pubRect = pubSectionEl ? pubSectionEl.getBoundingClientRect() : null;
      const isViewingPubs =
        pubRect && pubRect.top < window.innerHeight * 0.65 && pubRect.bottom > 140;
      const targetInput = isViewingPubs && pubSearchEl ? pubSearchEl : searchInput;
      if (targetInput) {
        event.preventDefault();
        targetInput.focus();
        targetInput.select();
      }
      return;
    }

    if (event.key === 'Escape') {
      if (suiteDropdown && suiteDropdown.open) {
        suiteDropdown.open = false;
        return;
      }
      if (document.activeElement === pubSearchEl) {
        if (state.pubSearch !== '') {
          event.preventDefault();
          state.pubSearch = '';
          pubSearchEl.value = '';
          state.pubLimit = PUB_PAGE_SIZE;
          renderPublicationsList();
        } else {
          pubSearchEl.blur();
        }
        return;
      }
      if (document.activeElement === searchInput) {
        if (state.searchQuery !== '') {
          event.preventDefault();
          state.searchQuery = '';
          searchInput.value = '';
          renderAppsGrid();
        } else {
          searchInput.blur();
        }
        return;
      }
      let clearedAny = false;
      if (searchInput && state.searchQuery !== '') {
        state.searchQuery = '';
        searchInput.value = '';
        renderAppsGrid();
        clearedAny = true;
      }
      if (pubSearchEl && state.pubSearch !== '') {
        state.pubSearch = '';
        pubSearchEl.value = '';
        state.pubLimit = PUB_PAGE_SIZE;
        renderPublicationsList();
        clearedAny = true;
      }
      if (clearedAny) {
        event.preventDefault();
      }
    }
  });

  // Category Filter Pills
  const categoryGroup = document.getElementById('category-filter-group');
  if (categoryGroup) {
    categoryGroup.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-category-filter]');
      if (!btn) return;
      const catId = btn.getAttribute('data-category-filter') || 'all';
      state.selectedCategory =
        state.selectedCategory === catId && catId !== 'all' ? 'all' : catId;
      state.activeWorkflowGoalId = null;
      renderWorkflowGoals();
      updateWorkflowBanner();
      renderFilterPills();
      renderAppsGrid();
    });
  }

  // Runtime Filter Pills
  const runtimeGroup = document.getElementById('runtime-filter-group');
  if (runtimeGroup) {
    runtimeGroup.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-runtime-filter]');
      if (!btn) return;
      const rtId = btn.getAttribute('data-runtime-filter') || 'all';
      state.selectedRuntime =
        state.selectedRuntime === rtId && rtId !== 'all' ? 'all' : rtId;
      state.activeWorkflowGoalId = null;
      renderWorkflowGoals();
      updateWorkflowBanner();
      renderFilterPills();
      renderAppsGrid();
    });
  }

  // Reset All Filters Buttons
  const resetAllBtn = document.getElementById('reset-all-filters-btn');
  if (resetAllBtn) {
    resetAllBtn.addEventListener('click', resetAllFilters);
  }
  const emptyResetBtn = document.getElementById('empty-reset-btn');
  if (emptyResetBtn) {
    emptyResetBtn.addEventListener('click', resetAllFilters);
  }

  // Publications Explorer Event Wiring
  const pubSearchInput = document.getElementById('pub-search');
  if (pubSearchInput) {
    pubSearchInput.addEventListener('input', (event) => {
      state.pubSearch = event.target.value || '';
      state.pubLimit = PUB_PAGE_SIZE;
      renderPublicationsList();
    });
  }

  const pubClearSearchBtn = document.getElementById('pub-clear-search-btn');
  if (pubClearSearchBtn && pubSearchInput) {
    pubClearSearchBtn.addEventListener('click', () => {
      state.pubSearch = '';
      pubSearchInput.value = '';
      state.pubLimit = PUB_PAGE_SIZE;
      renderPublicationsList();
      pubSearchInput.focus();
    });
  }

  const pubYearSelect = document.getElementById('pub-year-select');
  if (pubYearSelect) {
    pubYearSelect.addEventListener('change', (event) => {
      state.pubYear = event.target.value || 'all';
      state.pubLimit = PUB_PAGE_SIZE;
      renderPublicationsList();
    });
  }

  const pubSortSelect = document.getElementById('pub-sort-select');
  if (pubSortSelect) {
    pubSortSelect.addEventListener('change', (event) => {
      state.pubSort = event.target.value || 'newest';
      state.pubLimit = PUB_PAGE_SIZE;
      renderPublicationsList();
    });
  }

  const pubCategoryGroup = document.getElementById('pub-category-group');
  if (pubCategoryGroup) {
    pubCategoryGroup.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-pub-category]');
      if (!btn) return;
      const cat = btn.getAttribute('data-pub-category') || 'all';
      state.pubCategory = state.pubCategory === cat && cat !== 'all' ? 'all' : cat;
      state.pubLimit = PUB_PAGE_SIZE;
      renderPublicationCategoryPills();
      renderPublicationsList();
    });
  }

  const pubResetBtn = document.getElementById('pub-reset-btn');
  if (pubResetBtn) {
    pubResetBtn.addEventListener('click', resetPublicationFilters);
  }

  const pubEmptyResetBtn = document.getElementById('pub-empty-reset-btn');
  if (pubEmptyResetBtn) {
    pubEmptyResetBtn.addEventListener('click', resetPublicationFilters);
  }

  const pubLoadMoreBtn = document.getElementById('pub-load-more-btn');
  if (pubLoadMoreBtn) {
    pubLoadMoreBtn.addEventListener('click', () => {
      state.pubLimit += 20;
      renderPublicationsList();
    });
  }

  const pubShowAllBtn = document.getElementById('pub-show-all-btn');
  if (pubShowAllBtn) {
    pubShowAllBtn.addEventListener('click', () => {
      state.pubLimit = (PUBLICATIONS_DATA?.publications || []).length + 100;
      renderPublicationsList();
    });
  }

  const pubListEl = document.getElementById('publications-list');
  if (pubListEl) {
    pubListEl.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-pub-bibtex]');
      if (!btn) return;
      const pubId = btn.getAttribute('data-pub-bibtex');
      const pub = (PUBLICATIONS_DATA?.publications || []).find((p) => p.id === pubId);
      if (!pub) return;
      const ok = await copyTextToClipboard(buildPaperBibtex(pub));
      btn.textContent = ok ? 'Copied ✓' : 'BibTeX Ready';
      window.setTimeout(() => {
        btn.textContent = 'Copy BibTeX';
      }, 1800);
    });
  }

  const pubExportBibBtn = document.getElementById('pub-export-bib-btn');
  if (pubExportBibBtn) {
    pubExportBibBtn.addEventListener('click', () => {
      const items = getFilteredPublications();
      const bibText = items.map(buildPaperBibtex).join('\n\n') + '\n';
      const blob = new Blob([bibText], { type: 'application/x-bibtex;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'prazg-publications.bib';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  // Exporter Format Tabs (Click + Left/Right Arrow Key Navigation)
  const exportTabsContainer = document.getElementById('export-tabs');
  if (exportTabsContainer) {
    exportTabsContainer.addEventListener('click', (event) => {
      const tab = event.target.closest('[data-export-format]');
      if (!tab) return;
      state.exportFormat = tab.getAttribute('data-export-format') || 'markdown';
      const statusEl = document.getElementById('copy-status');
      if (statusEl) statusEl.textContent = '';
      renderExporterPreview();
    });

    exportTabsContainer.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      const tabs = Array.from(exportTabsContainer.querySelectorAll('[data-export-format]'));
      if (tabs.length === 0) return;
      const currentIndex = tabs.findIndex(
        (t) => t.getAttribute('data-export-format') === state.exportFormat
      );
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      const nextIndex = (currentIndex + delta + tabs.length) % tabs.length;
      const nextTab = tabs[nextIndex];
      if (nextTab) {
        event.preventDefault();
        state.exportFormat = nextTab.getAttribute('data-export-format') || 'markdown';
        const statusEl = document.getElementById('copy-status');
        if (statusEl) statusEl.textContent = '';
        renderExporterPreview();
        nextTab.focus();
      }
    });
  }

  // 1-Click Copy Button
  const copyBtn = document.getElementById('copy-export-btn');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const payload = getExportPayload(state.exportFormat);
      const ok = await copyTextToClipboard(payload.text);
      const statusEl = document.getElementById('copy-status');
      if (statusEl) {
        statusEl.textContent = ok
          ? '✓ Copied to clipboard'
          : 'Select code below and press Ctrl+C / Cmd+C';
      }
    });
  }

  // Download Directory Button
  const downloadBtn = document.getElementById('download-export-btn');
  if (downloadBtn) {
    downloadBtn.addEventListener('click', () => {
      const payload = getExportPayload(state.exportFormat);
      const blob = new Blob([payload.text], { type: payload.mime });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = payload.filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      const statusEl = document.getElementById('copy-status');
      if (statusEl) {
        statusEl.textContent = `✓ Downloaded ${payload.filename}`;
      }
    });
  }

  initGlobalCommandPalette();
}

/* ==========================================================================
   Global Cross-Suite Command Palette (Ctrl+K / Cmd+K)
   Indexes all 27 Apps, 42 OpenNeuroScores Deep-Links, 8 Nepal Portals & 5 GBM Repos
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

function buildCommandIndex() {
  const items = [];
  for (const a of NEURO_AI_APPS) {
    items.push({
      title: a.name,
      sub: `${a.category || a.subtitle || ''} · ${a.privacyRuntime || a.runtimeLabel || ''}`,
      tag: 'App',
      url: a.liveUrl,
      haystack: `${a.name} ${a.category || a.subtitle || ''} ${a.privacyRuntime || ''} ${a.summary || a.description || ''} ${(a.capabilities || a.tags || []).join(' ')}`.toLowerCase()
    });
  }
  for (const [id, title, domain, kw] of CLINICAL_SCORE_SHORTCUTS) {
    items.push({
      title,
      sub: `OpenNeuroScores · ${domain}`,
      tag: 'Score',
      url: `https://prazg.github.io/open-neuroscores/?score=${encodeURIComponent(id)}`,
      haystack: `${id} ${title} ${domain} ${kw}`.toLowerCase()
    });
  }
  for (const n of NEPAL_PORTALS) {
    items.push({
      title: n.name,
      sub: `Nepal Open-Science · ${n.domain || n.subtitle || ''}`,
      tag: 'Nepal',
      url: n.liveUrl,
      haystack: `${n.name} ${n.domain || n.subtitle || ''} ${n.summary || n.description || ''} ${(n.tags || []).join(' ')}`.toLowerCase()
    });
  }
  for (const r of RADIOGENOMICS_REPOS) {
    items.push({
      title: r.name,
      sub: `GBM Radiogenomics · ${r.domain || r.subtitle || ''}`,
      tag: 'GBM Repo',
      url: r.repoUrl,
      haystack: `${r.name} ${r.domain || r.subtitle || ''} ${r.summary || r.description || ''} ${(r.tags || []).join(' ')}`.toLowerCase()
    });
  }
  return items;
}

function initGlobalCommandPalette() {
  const modal = document.getElementById('cmd-palette-modal');
  const trigger = document.getElementById('cmd-palette-trigger');
  const closeBtn = document.getElementById('cmd-palette-close');
  const input = document.getElementById('cmd-palette-input');
  const resultsEl = document.getElementById('cmd-palette-results');
  const metaEl = document.getElementById('cmd-palette-meta');
  if (!modal || !input || !resultsEl) return;

  const index = buildCommandIndex();
  let filtered = index.slice(0, 14);
  let activeIdx = 0;

  const renderResults = () => {
    const q = input.value.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/) : [];
    filtered = tokens.length
      ? index.filter((item) => tokens.every((t) => item.haystack.includes(t))).slice(0, 24)
      : index.slice(0, 14);
    activeIdx = Math.min(activeIdx, Math.max(0, filtered.length - 1));
    if (metaEl) {
      metaEl.textContent = q
        ? `${filtered.length} match(es) across 82 apps, clinical calculators & portals`
        : 'Showing featured apps — type any tool, tumor, or score name (e.g. IMPACT, DS-GPA, EVD, TLICS)';
    }
    resultsEl.textContent = '';
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'cmd-item-sub';
      empty.style.padding = '1rem 0.75rem';
      empty.textContent = 'No matching apps or scores found.';
      resultsEl.appendChild(empty);
      return;
    }
    filtered.forEach((item, i) => {
      const a = document.createElement('a');
      a.className = `cmd-item${i === activeIdx ? ' is-selected' : ''}`;
      a.href = item.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.setAttribute('role', 'option');
      a.setAttribute('aria-selected', String(i === activeIdx));

      const left = document.createElement('div');
      const titleDiv = document.createElement('div');
      titleDiv.className = 'cmd-item-title';
      titleDiv.textContent = item.title;
      const subDiv = document.createElement('div');
      subDiv.className = 'cmd-item-sub';
      subDiv.textContent = item.sub;
      left.append(titleDiv, subDiv);

      const tag = document.createElement('span');
      tag.className = 'cmd-item-tag';
      tag.textContent = item.tag;

      a.append(left, tag);
      a.addEventListener('mouseenter', () => {
        activeIdx = i;
        resultsEl.querySelectorAll('.cmd-item').forEach((el, idx) => {
          el.classList.toggle('is-selected', idx === activeIdx);
          el.setAttribute('aria-selected', String(idx === activeIdx));
        });
      });
      resultsEl.appendChild(a);
    });
  };

  const openPalette = () => {
    modal.hidden = false;
    input.value = '';
    activeIdx = 0;
    renderResults();
    window.setTimeout(() => input.focus(), 10);
  };

  const closePalette = () => {
    modal.hidden = true;
    trigger?.focus();
  };

  trigger?.addEventListener('click', openPalette);
  closeBtn?.addEventListener('click', closePalette);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closePalette();
  });

  input.addEventListener('input', () => {
    activeIdx = 0;
    renderResults();
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length) {
        activeIdx = (activeIdx + 1) % filtered.length;
        renderResults();
        resultsEl.children[activeIdx]?.scrollIntoView({ block: 'nearest' });
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length) {
        activeIdx = (activeIdx - 1 + filtered.length) % filtered.length;
        renderResults();
        resultsEl.children[activeIdx]?.scrollIntoView({ block: 'nearest' });
      }
    } else if (e.key === 'Enter' && filtered[activeIdx]) {
      e.preventDefault();
      window.open(filtered[activeIdx].url, '_blank', 'noopener,noreferrer');
      closePalette();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closePalette();
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (modal.hidden) openPalette();
      else closePalette();
    } else if (e.key === 'Escape' && !modal.hidden) {
      e.preventDefault();
      closePalette();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPortal);
} else {
  initPortal();
}
